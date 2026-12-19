import assert from "node:assert/strict";
import test from "node:test";
import { loadFrozenBundleFromDisk } from "../data/freezeDataNodeLoader";
import { validateFrozenBundle } from "../validation/freezeValidator";

test("Freeze Data Suite: loads authoritative V9.2-Freeze-Baseline-r1 and passes all SHA-256 & Option A checks", () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const report = validateFrozenBundle(bundle);

  assert.equal(report.baselineVersion, "V9.2-Freeze-Baseline-r1");
  assert.equal(report.overallStatus, "PASS");
  assert.equal(report.blockers.length, 0);

  assert.equal(report.summary.boundaryVertices, 20);
  assert.equal(report.summary.boundaryAreaSqm, 140000);
  assert.equal(report.summary.rectangularZones, 9);
  assert.equal(report.summary.totalZones, 10);
  assert.equal(report.summary.entityCount, 54);
  assert.equal(report.summary.roadCount, 61);

  // #28M Option A assertions
  assert.equal(report.summary.b28mOption, "OPTION_A");
  assert.equal(report.summary.b28mMainSeats, 128);
  assert.equal(report.summary.b28mTotalSeats, 138);

  // Capacity rules assertions: A + B = 10,555 simultaneous; Part C (488 batch / 1,592 daily) excluded from A+B
  assert.equal(report.summary.partAIndoorCapacity, 3658);
  assert.equal(report.summary.partBOutdoorCapacity, 6897);
  assert.equal(report.summary.simultaneousWorshipStayTotal, 10555);
  assert.equal(report.summary.partCBatchCapacity, 488);
  assert.equal(report.summary.partCDailyTurnover, 1592);
  assert.equal(report.summary.excludedServiceSlots, 154);
  assert.equal(report.summary.upstreamManifestPlusPartCBatchRef, 11043);
  assert.equal(report.summary.v92Z09WarnThreshold, 258);
  assert.equal(report.summary.v92Z09HardCap, 287);

  // PENDING items honestly preserved
  const pendingCheck = report.checks.find(
    (c) => c.code === "CHK-PENDING-PRESERVED",
  );
  assert.equal(pendingCheck?.status, "PENDING");
  assert.equal(report.summary.pendingEntitiesCount, 54);
  assert.equal(report.summary.pendingRoadsCount, 61);
});

test("Freeze Data Suite: explicitly rejects #28M Option B (44x24m / 154 seats) with BLOCKED without auto-correcting", () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const mutated = structuredClone(bundle);
  const b28m = mutated.entities.entities.find((e) => e.id === "#28M");
  assert.ok(b28m, "#28M must exist");

  b28m.bodySize.width = 44.0;
  b28m.bodySize.depth = 24.0;
  mutated.manifest.chosenB28MOption.option = "OPTION_B";
  mutated.manifest.chosenB28MOption.meditationCompoundTotalSeats = 154;

  const report = validateFrozenBundle(mutated);
  assert.equal(report.overallStatus, "BLOCKED");
  const b28Check = report.checks.find((c) => c.code === "CHK-B28M-OPTION-A");
  assert.equal(b28Check?.status, "BLOCKED");
  assert.match(b28Check?.detail ?? "", /44×24m/);
});

test("Freeze Data Suite: detects SHA-256 mismatch and non-visitor inclusion conflicts", () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const mutated = structuredClone(bundle);
  mutated.rawChecksumsSha256!["03_ENTITIES.json"] = "0".repeat(64);
  mutated.capacityInputs.partA_nonVisitorServiceSupport[0].countedInVisitorCapacity =
    true;

  const report = validateFrozenBundle(mutated);
  assert.equal(report.overallStatus, "BLOCKED");
  assert.equal(
    report.checks.find((c) => c.code === "CHK-DATASET-SHA256")?.status,
    "BLOCKED",
  );
  assert.equal(
    report.checks.find((c) => c.code === "CHK-CAPACITY-05-06")?.status,
    "BLOCKED",
  );
});
