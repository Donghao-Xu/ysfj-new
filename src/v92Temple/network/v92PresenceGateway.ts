import crypto from "node:crypto";
import http, { type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import {
  V92_AUTHORITATIVE_BASELINE_VERSION,
  V92_PHASE3A_VERSION,
  V92_ROUTE_ISOLATION_SPEC,
} from "../config/v92FreezeConfig";
import { loadFrozenBundleIsomorphic } from "../data/freezeDataLoader";
import {
  CapacityGovernanceService,
  type V92GovernanceOptions,
} from "../capacity/CapacityGovernanceService";
import type { V92LoadedBundle } from "../types/v92Types";
import { validateFrozenBundle } from "../validation/freezeValidator";
import type {
  V92ClientMessage,
  V92ServerMessage,
} from "../presence/v92PresenceProtocol";

interface ConnectedClientSession {
  connectionId: string;
  userId: string;
  sessionId: string;
  ws: WebSocket;
  lastHeartbeatMs: number;
  authenticated: boolean;
}

export interface V92GatewayOptions {
  bundle?: V92LoadedBundle;
  governanceOptions?: V92GovernanceOptions;
  heartbeatTimeoutMs?: number;
  sweepIntervalMs?: number;
}

export interface V92PresenceGatewayInstance {
  readonly wsPath: string;
  readonly router: express.Router;
  readonly wss: WebSocketServer;
  readonly capacityService: CapacityGovernanceService;
  handleUpgrade: (
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => boolean;
  attachToHttpServer: (httpServer: http.Server) => void;
  startStandalone: (
    port?: number,
    host?: string,
  ) => Promise<{ port: number; host: string; httpServer: http.Server }>;
  getActiveSessionCount: () => number;
  close: () => Promise<void>;
}

function safeSend(ws: WebSocket, payload: V92ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export async function createV92PresenceGateway(
  options: V92GatewayOptions = {},
): Promise<V92PresenceGatewayInstance> {
  const bundle = options.bundle ?? loadFrozenBundleIsomorphic();
  const validationReport = validateFrozenBundle(bundle);
  const capacityService =
    await CapacityGovernanceService.createFromFrozenBundle(
      bundle,
      options.governanceOptions,
    );

  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 15_000;
  const sweepIntervalMs = options.sweepIntervalMs ?? 5_000;
  const wsPath = V92_ROUTE_ISOLATION_SPEC.wsPath;

  const connectionsById = new Map<string, ConnectedClientSession>();
  const sessionToConnectionId = new Map<string, string>();
  const wss = new WebSocketServer({ noServer: true });
  let standaloneServer: http.Server | null = null;

  const cleanupConnection = async (connectionId: string) => {
    const existing = connectionsById.get(connectionId);
    if (!existing) return;
    connectionsById.delete(connectionId);
    if (
      existing.sessionId &&
      sessionToConnectionId.get(existing.sessionId) === connectionId
    ) {
      sessionToConnectionId.delete(existing.sessionId);
    }
    await capacityService.releaseConnection(connectionId, Date.now());
  };

  wss.on("connection", (ws: WebSocket) => {
    const connectionId = `v92-conn-${crypto.randomUUID()}`;
    const connState: ConnectedClientSession = {
      connectionId,
      userId: "",
      sessionId: "",
      ws,
      lastHeartbeatMs: Date.now(),
      authenticated: false,
    };
    connectionsById.set(connectionId, connState);

    ws.on("message", async (rawData) => {
      let msg: V92ClientMessage;
      try {
        msg = JSON.parse(String(rawData)) as V92ClientMessage;
      } catch {
        safeSend(ws, {
          type: "error",
          code: "INVALID_JSON",
          detail: "消息格式必须为合法 JSON",
        });
        return;
      }

      const nowMs = Date.now();
      connState.lastHeartbeatMs = nowMs;

      if (msg.type === "hello") {
        const userId = String(msg.userId ?? "").trim();
        const sessionId = String(msg.sessionId ?? "").trim();
        if (!userId || !sessionId) {
          safeSend(ws, {
            type: "error",
            code: "INVALID_HELLO_IDENTITY",
            detail: "hello 必须提供非空 userId 与 sessionId",
          });
          return;
        }

        // Handle duplicate sessionId deterministically: supersede older connection
        const previousConnId = sessionToConnectionId.get(sessionId);
        if (previousConnId && previousConnId !== connectionId) {
          const prevSession = connectionsById.get(previousConnId);
          if (prevSession) {
            safeSend(prevSession.ws, {
              type: "session:superseded",
              sessionId,
              newConnectionId: connectionId,
              detail: "同一 sessionId 建立新连接，旧连接已被原子接管并关闭",
            });
            await cleanupConnection(previousConnId);
            try {
              prevSession.ws.close(4001, "SESSION_SUPERSEDED");
            } catch {
              // ignore
            }
          }
        }

        connState.userId = userId;
        connState.sessionId = sessionId;
        connState.authenticated = true;
        sessionToConnectionId.set(sessionId, connectionId);

        if (msg.zoneId) {
          const enterRes = await capacityService.enterSpace({
            spaceId: msg.zoneId,
            userId,
            sessionId,
            connectionId,
            nowMs,
          });
          if (!enterRes.allowed) {
            safeSend(ws, { type: "zone:rejected", result: enterRes });
          } else {
            safeSend(ws, { type: "zone:entered", result: enterRes });
          }
        }

        const snapshots = await capacityService.getAllSnapshots();
        safeSend(ws, {
          type: "welcome",
          connectionId,
          userId,
          sessionId,
          protocolVersion: "v92-presence-r1",
          serverTimeMs: nowMs,
          activeSessionsCount: sessionToConnectionId.size,
          capacitySnapshots: snapshots,
        });
        return;
      }

      if (!connState.authenticated) {
        safeSend(ws, {
          type: "error",
          code: "HELLO_REQUIRED",
          detail: "请先发送 hello 声明 userId 与 sessionId",
        });
        return;
      }

      if (msg.type === "heartbeat") {
        safeSend(ws, {
          type: "heartbeat:ack",
          connectionId,
          serverTimeMs: nowMs,
        });
        return;
      }

      if (msg.type === "snapshot:request") {
        const capacitySnapshots = await capacityService.getAllSnapshots();
        safeSend(ws, {
          type: "snapshot",
          activeSessionsCount: sessionToConnectionId.size,
          capacitySnapshots,
        });
        return;
      }

      if (msg.type === "zone:enter") {
        const result = await capacityService.enterSpace({
          spaceId: msg.spaceId,
          userId: connState.userId,
          sessionId: connState.sessionId,
          connectionId,
          nowMs,
        });
        if (!result.allowed) {
          safeSend(ws, { type: "zone:rejected", result });
          return;
        }
        safeSend(ws, { type: "zone:entered", result });
        if (result.warningActive && result.warnThreshold < result.hardCap) {
          safeSend(ws, {
            type: "zone:warning",
            spaceId: result.spaceId,
            occupancy: result.occupancy,
            warnThreshold: result.warnThreshold,
            hardCap: result.hardCap,
            detail: `区域 ${result.spaceId} 达到预警阈值 (${result.occupancy}/${result.warnThreshold}, 硬上限 ${result.hardCap})`,
          });
        }
        return;
      }

      if (msg.type === "zone:leave") {
        const result = await capacityService.leaveSpace({
          spaceId: msg.spaceId,
          userId: connState.userId,
          sessionId: connState.sessionId,
          connectionId,
          nowMs,
        });
        safeSend(ws, { type: "zone:left", result });
        return;
      }

      if (msg.type === "solo:renew") {
        const renewed = await capacityService.renewLease({
          spaceId: msg.spaceId,
          userId: connState.userId,
          sessionId: connState.sessionId,
          connectionId,
          nowMs,
        });
        safeSend(ws, {
          type: "solo:renewed",
          spaceId: msg.spaceId,
          ok: renewed.ok,
          expiresAtMs: renewed.expiresAtMs,
          reason: renewed.reason,
        });
        return;
      }

      safeSend(ws, {
        type: "error",
        code: "UNKNOWN_MESSAGE_TYPE",
        detail: `未知消息类型: ${String((msg as { type?: string }).type)}`,
      });
    });

    ws.on("close", () => {
      void cleanupConnection(connectionId);
    });
    ws.on("error", () => {
      void cleanupConnection(connectionId);
    });
  });

  const sweepTimer = setInterval(() => {
    const nowMs = Date.now();
    void capacityService.sweepExpired(nowMs);
    for (const [connectionId, sess] of connectionsById.entries()) {
      if (nowMs - sess.lastHeartbeatMs > heartbeatTimeoutMs) {
        void cleanupConnection(connectionId).then(() => {
          try {
            sess.ws.close(4002, "HEARTBEAT_TIMEOUT");
          } catch {
            // ignore
          }
        });
      }
    }
  }, sweepIntervalMs);
  sweepTimer.unref?.();

  const router = express.Router();
  router.get("/api/v92/health", async (_req, res) => {
    const snapshots = await capacityService.getAllSnapshots();
    res.json({
      service: "v92-presence-gateway",
      phase3aVersion: V92_PHASE3A_VERSION,
      baselineVersion: V92_AUTHORITATIVE_BASELINE_VERSION,
      validationStatus: validationReport.overallStatus,
      wsPath,
      capacityBackend: capacityService.store.backendKind,
      redisProductionStatus: "PENDING",
      port3000MountStatus: "BLOCKED_BY_SERVER_TS_FREEZE_UPGRADE_GUARD",
      activeSessionsCount: sessionToConnectionId.size,
      activeConnectionsCount: connectionsById.size,
      spacesMonitored: snapshots.length,
    });
  });

  router.get("/api/v92/baseline", (_req, res) => {
    res.json(validationReport);
  });

  router.get("/api/v92/capacity", async (_req, res) => {
    const snapshots = await capacityService.getAllSnapshots();
    res.json({
      backend: capacityService.store.backendKind,
      snapshots,
    });
  });

  const handleUpgrade = (
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): boolean => {
    const pathname = (req.url ?? "/").split("?")[0];
    if (pathname !== wsPath) {
      return false;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
    return true;
  };

  const attachToHttpServer = (httpServer: http.Server) => {
    httpServer.on("upgrade", (req, socket, head) => {
      const handled = handleUpgrade(req, socket, head);
      if (!handled) {
        socket.destroy();
      }
    });
  };

  const startStandalone = async (port = 0, host = "127.0.0.1") => {
    const app = express();
    app.use(router);
    const server = http.createServer(app);
    attachToHttpServer(server);
    await new Promise<void>((resolve) => {
      server.listen(port, host, () => resolve());
    });
    standaloneServer = server;
    const addr = server.address();
    const boundPort =
      typeof addr === "object" && addr !== null ? addr.port : port;
    return { port: boundPort, host, httpServer: server };
  };

  const close = async () => {
    clearInterval(sweepTimer);
    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // ignore
      }
    }
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    if (standaloneServer) {
      const srv = standaloneServer;
      standaloneServer = null;
      await new Promise<void>((resolve) => {
        srv.close(() => resolve());
      });
    }
  };

  return {
    wsPath,
    router,
    wss,
    capacityService,
    handleUpgrade,
    attachToHttpServer,
    startStandalone,
    getActiveSessionCount: () => sessionToConnectionId.size,
    close,
  };
}
