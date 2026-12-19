import assert from "node:assert/strict";
import test from "node:test";
import { loadFrozenBundleFromDisk } from "../data/freezeDataNodeLoader";
import {
  CapacityGovernanceService,
  getAuthoritativeCapacityBreakdown,
} from "../capacity/CapacityGovernanceService";
import { RedisCapacityStorePendingStub } from "../capacity/RedisCapacityStoreDesign";

test("Capacity Control Suite: authoritative breakdown enforces A+B=10,555 simultaneous and excludes Part C (488/1592) & non-visitor (154)", () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const breakdown = getAuthoritativeCapacityBreakdown(bundle);
  assert.equal(breakdown.partAIndoor, 3658);
  assert.equal(breakdown.partBOutdoor, 6897);
  assert.equal(breakdown.simultaneousABTotal, 10555);
  assert.equal(breakdown.partCRotationalBatchExcludedFromAB, 488);
  assert.equal(breakdown.partCDailyTurnover, 1592);
  assert.equal(breakdown.excludedNonVisitorSlots, 154);
  assert.equal(breakdown.dailyTarget, 3000);
  assert.equal(breakdown.peakTarget, 5000);
});

test("Capacity Control Suite: V92-Z09 enforces 258 warning vs 287 hard cap cleanly", async () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const svc = await CapacityGovernanceService.createFromFrozenBundle(bundle);

  const z09Config = svc
    .getConfiguredSpaces()
    .find((s) => s.spaceId === "V92-Z09");
  assert.equal(z09Config?.warnThreshold, 258);
  assert.equal(z09Config?.hardCap, 287);

  // Fill up to 257 -> NORMAL
  for (let i = 1; i <= 257; i += 1) {
    const r = await svc.enterSpace({
      spaceId: "V92-Z09",
      userId: `u-${i}`,
      sessionId: `s-${i}`,
      connectionId: `c-${i}`,
    });
    assert.equal(r.allowed, true);
    assert.equal(r.warningActive, false);
    assert.equal(r.level, "NORMAL");
  }

  // 258th triggers WARNING but is still ALLOWED
  const r258 = await svc.enterSpace({
    spaceId: "V92-Z09",
    userId: "u-258",
    sessionId: "s-258",
    connectionId: "c-258",
  });
  assert.equal(r258.allowed, true);
  assert.equal(r258.code, "ENTERED_WITH_WARNING");
  assert.equal(r258.warningActive, true);
  assert.equal(r258.level, "WARNING");
  assert.equal(r258.occupancy, 258);

  // Fill 259..287
  for (let i = 259; i <= 287; i += 1) {
    const r = await svc.enterSpace({
      spaceId: "V92-Z09",
      userId: `u-${i}`,
      sessionId: `s-${i}`,
      connectionId: `c-${i}`,
    });
    assert.equal(r.allowed, true);
    assert.equal(r.warningActive, true);
  }

  // 288th must be REJECTED
  const r288 = await svc.enterSpace({
    spaceId: "V92-Z09",
    userId: "u-288",
    sessionId: "s-288",
    connectionId: "c-288",
  });
  assert.equal(r288.allowed, false);
  assert.equal(r288.code, "CAPACITY_FULL");
  assert.equal(r288.occupancy, 287);
  assert.equal(r288.level, "FULL");

  // Leaving by one visitor releases capacity for 288th
  const left = await svc.leaveSpace({
    spaceId: "V92-Z09",
    userId: "u-1",
    sessionId: "s-1",
    connectionId: "c-1",
  });
  assert.equal(left.ok, true);
  assert.equal(left.occupancy, 286);

  const retry288 = await svc.enterSpace({
    spaceId: "V92-Z09",
    userId: "u-288",
    sessionId: "s-288",
    connectionId: "c-288",
  });
  assert.equal(retry288.allowed, true);
  assert.equal(retry288.occupancy, 287);
});

test("Capacity Control Suite: idempotent enter/leave, disconnect cleanup, TTL expiration, and parallel concurrency lock", async () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const svc = await CapacityGovernanceService.createFromFrozenBundle(bundle, {
    soloTtlMs: 1000,
  });

  // 1. Idempotent repeat enter & repeat leave on #28M-Group1 (cap 10)
  const e1 = await svc.enterSpace({
    spaceId: "#28M-Group1",
    userId: "u1",
    sessionId: "s1",
    connectionId: "c1",
    nowMs: 1000,
  });
  const e1Dup = await svc.enterSpace({
    spaceId: "#28M-Group1",
    userId: "u1",
    sessionId: "s1",
    connectionId: "c1",
    nowMs: 1010,
  });
  assert.equal(e1.allowed, true);
  assert.equal(e1Dup.allowed, true);
  assert.equal(e1Dup.idempotent, true);
  assert.equal(e1Dup.code, "ALREADY_PRESENT");
  assert.equal(e1Dup.occupancy, 1);

  const l1 = await svc.leaveSpace({
    spaceId: "#28M-Group1",
    userId: "u1",
    sessionId: "s1",
    connectionId: "c1",
  });
  const l1Dup = await svc.leaveSpace({
    spaceId: "#28M-Group1",
    userId: "u1",
    sessionId: "s1",
    connectionId: "c1",
  });
  assert.equal(l1.code, "LEFT");
  assert.equal(l1.occupancy, 0);
  assert.equal(l1Dup.idempotent, true);
  assert.equal(l1Dup.code, "NOT_PRESENT");
  assert.equal(l1Dup.occupancy, 0);

  // 2. Disconnect release across multiple spaces
  await svc.enterSpace({
    spaceId: "#03",
    userId: "u2",
    sessionId: "s2",
    connectionId: "conn-multi",
  });
  await svc.enterSpace({
    spaceId: "#28M-MainHall",
    userId: "u2",
    sessionId: "s2",
    connectionId: "conn-multi",
  });
  const released = await svc.releaseConnection("conn-multi");
  assert.equal(released.releasedSpaces.length, 2);
  assert.equal((await svc.getSnapshot("#03"))?.occupancy, 0);
  assert.equal((await svc.getSnapshot("#28M-MainHall"))?.occupancy, 0);

  // 3. Concurrent contention on #28S01 (cap = 1) -> exactly 1 winner, 24 rejected
  const results = await Promise.all(
    Array.from({ length: 25 }, (_, i) =>
      svc.enterSpace({
        spaceId: "#28S01",
        userId: `race-u-${i}`,
        sessionId: `race-s-${i}`,
        connectionId: `race-c-${i}`,
        nowMs: 5000,
      }),
    ),
  );
  const winners = results.filter((r) => r.allowed);
  const losers = results.filter((r) => !r.allowed);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 24);
  assert.equal(losers[0].code, "SOLO_OCCUPIED");

  // 4. TTL expiration releases #28S01
  const swept = await svc.sweepExpired(6005);
  assert.equal(swept.released.length, 1);
  assert.equal(swept.released[0].spaceId, "#28S01");
  assert.equal((await svc.getSnapshot("#28S01"))?.occupancy, 0);
});

test("Capacity Control Suite: Redis placeholder honestly marks PENDING rather than faking Redis", async () => {
  const redisStub = new RedisCapacityStorePendingStub();
  assert.equal(redisStub.status, "PENDING");
  await assert.rejects(() => redisStub.getAllSnapshots(), /PENDING_REDIS/);
});
