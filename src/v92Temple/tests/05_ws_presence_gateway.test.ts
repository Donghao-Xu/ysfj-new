import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import { loadFrozenBundleFromDisk } from "../data/freezeDataNodeLoader";
import { createV92PresenceGateway } from "../network/v92PresenceGateway";
import type { V92ServerMessage } from "../presence/v92PresenceProtocol";

function connectWs(url: string): Promise<{
  ws: WebSocket;
  nextMessage: () => Promise<V92ServerMessage>;
  waitForClose: () => Promise<{ code: number; reason: string }>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue: V92ServerMessage[] = [];
    const waiters: Array<(msg: V92ServerMessage) => void> = [];
    let closedInfo: { code: number; reason: string } | null = null;
    const closeWaiters: Array<(info: { code: number; reason: string }) => void> =
      [];

    ws.on("message", (data) => {
      const parsed = JSON.parse(String(data)) as V92ServerMessage;
      const waiter = waiters.shift();
      if (waiter) waiter(parsed);
      else queue.push(parsed);
    });

    ws.on("close", (code, reasonBuf) => {
      closedInfo = { code, reason: reasonBuf.toString() };
      while (closeWaiters.length > 0) {
        closeWaiters.shift()!(closedInfo);
      }
    });

    ws.once("open", () => {
      resolve({
        ws,
        nextMessage: () => {
          const queued = queue.shift();
          if (queued) return Promise.resolve(queued);
          return new Promise((res) => waiters.push(res));
        },
        waitForClose: () => {
          if (closedInfo) return Promise.resolve(closedInfo);
          return new Promise((res) => closeWaiters.push(res));
        },
      });
    });

    ws.once("error", reject);
  });
}

test("WS Presence Gateway Suite: real /ws/v92-presence lifecycle, capacity rejection, disconnect cleanup, duplicate session takeover, and heartbeat timeout", async () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const gateway = await createV92PresenceGateway({
    bundle,
    heartbeatTimeoutMs: 140,
    sweepIntervalMs: 35,
  });

  const { port, host } = await gateway.startStandalone(0, "127.0.0.1");
  const wsUrl = `ws://${host}:${port}/ws/v92-presence`;

  try {
    // 1. Verify HTTP endpoints
    const healthRes = await fetch(`http://${host}:${port}/api/v92/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      wsPath: string;
      validationStatus: string;
      port3000MountStatus: string;
      redisProductionStatus: string;
    };
    assert.equal(healthJson.wsPath, "/ws/v92-presence");
    assert.equal(healthJson.validationStatus, "PASS");
    assert.equal(healthJson.redisProductionStatus, "PENDING");
    assert.match(healthJson.port3000MountStatus, /BLOCKED/);

    // 2. Non-v92 WS path rejected cleanly
    await assert.rejects(async () => {
      await connectWs(`ws://${host}:${port}/ws/v80-presence`);
    });

    // 3. Client A connects -> hello -> welcome -> enters #28S01 -> heartbeat
    const clientA = await connectWs(wsUrl);
    clientA.ws.send(
      JSON.stringify({ type: "hello", userId: "uA", sessionId: "sessA" }),
    );
    const welcomeA = await clientA.nextMessage();
    assert.equal(welcomeA.type, "welcome");

    clientA.ws.send(
      JSON.stringify({ type: "zone:enter", spaceId: "#28S01" }),
    );
    const enteredA = await clientA.nextMessage();
    assert.equal(enteredA.type, "zone:entered");
    if (enteredA.type === "zone:entered") {
      assert.equal(enteredA.result.occupancy, 1);
    }

    clientA.ws.send(JSON.stringify({ type: "heartbeat", sessionId: "sessA" }));
    const hbAck = await clientA.nextMessage();
    assert.equal(hbAck.type, "heartbeat:ack");

    // 4. Client B tries to enter occupied #28S01 -> zone:rejected (SOLO_OCCUPIED)
    const clientB = await connectWs(wsUrl);
    clientB.ws.send(
      JSON.stringify({ type: "hello", userId: "uB", sessionId: "sessB" }),
    );
    const welcomeB = await clientB.nextMessage();
    assert.equal(welcomeB.type, "welcome");

    clientB.ws.send(
      JSON.stringify({ type: "zone:enter", spaceId: "#28S01" }),
    );
    const rejectedB = await clientB.nextMessage();
    assert.equal(rejectedB.type, "zone:rejected");
    if (rejectedB.type === "zone:rejected") {
      assert.equal(rejectedB.result.code, "SOLO_OCCUPIED");
    }

    // 5. Client A disconnects -> #28S01 released -> Client B can now enter!
    clientA.ws.close();
    await clientA.waitForClose();
    await new Promise((r) => setTimeout(r, 30));

    clientB.ws.send(
      JSON.stringify({ type: "zone:enter", spaceId: "#28S01" }),
    );
    const enteredB = await clientB.nextMessage();
    assert.equal(enteredB.type, "zone:entered");

    // 6. Duplicate sessionId ("sessB") supersedes Client B cleanly
    const clientB2 = await connectWs(wsUrl);
    clientB2.ws.send(
      JSON.stringify({ type: "hello", userId: "uB", sessionId: "sessB" }),
    );
    const supersededMsg = await clientB.nextMessage();
    assert.equal(supersededMsg.type, "session:superseded");
    const closeInfoB = await clientB.waitForClose();
    assert.equal(closeInfoB.code, 4001);

    const welcomeB2 = await clientB2.nextMessage();
    assert.equal(welcomeB2.type, "welcome");

    // 7. Client B2 claims #28S02, stops sending heartbeats -> timeout closes socket & frees #28S02
    clientB2.ws.send(
      JSON.stringify({ type: "zone:enter", spaceId: "#28S02" }),
    );
    const enteredB2 = await clientB2.nextMessage();
    assert.equal(enteredB2.type, "zone:entered");

    // Trigger zone:warning on #28M-Group1 (wait: let's check snapshot:request works too)
    clientB2.ws.send(JSON.stringify({ type: "snapshot:request" }));
    const snapMsg = await clientB2.nextMessage();
    assert.equal(snapMsg.type, "snapshot");

    const timeoutClose = await clientB2.waitForClose();
    assert.equal(timeoutClose.code, 4002);
    await new Promise((r) => setTimeout(r, 40));

    const snapS02 = await gateway.capacityService.getSnapshot("#28S02");
    assert.equal(snapS02?.occupancy, 0);
  } finally {
    await gateway.close();
  }
});
