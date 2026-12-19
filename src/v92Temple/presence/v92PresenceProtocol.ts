import type {
  CapacityAttemptResult,
  CapacityLeaveResult,
  SpaceOccupancySnapshot,
} from "../capacity/CapacityStore";

export type V92ClientMessage =
  | {
      type: "hello";
      userId: string;
      sessionId: string;
      zoneId?: string;
    }
  | {
      type: "heartbeat";
      sessionId: string;
    }
  | {
      type: "zone:enter";
      spaceId: string;
    }
  | {
      type: "zone:leave";
      spaceId: string;
    }
  | {
      type: "solo:renew";
      spaceId: string;
    }
  | {
      type: "snapshot:request";
    };

export type V92ServerMessage =
  | {
      type: "welcome";
      connectionId: string;
      userId: string;
      sessionId: string;
      protocolVersion: "v92-presence-r1";
      serverTimeMs: number;
      activeSessionsCount: number;
      capacitySnapshots: SpaceOccupancySnapshot[];
    }
  | {
      type: "heartbeat:ack";
      connectionId: string;
      serverTimeMs: number;
    }
  | {
      type: "zone:entered";
      result: CapacityAttemptResult;
    }
  | {
      type: "zone:warning";
      spaceId: string;
      occupancy: number;
      warnThreshold: number;
      hardCap: number;
      detail: string;
    }
  | {
      type: "zone:rejected";
      result: CapacityAttemptResult;
    }
  | {
      type: "zone:left";
      result: CapacityLeaveResult;
    }
  | {
      type: "solo:renewed";
      spaceId: string;
      ok: boolean;
      expiresAtMs?: number;
      reason?: string;
    }
  | {
      type: "snapshot";
      activeSessionsCount: number;
      capacitySnapshots: SpaceOccupancySnapshot[];
    }
  | {
      type: "session:superseded";
      sessionId: string;
      newConnectionId: string;
      detail: string;
    }
  | {
      type: "error";
      code: string;
      detail: string;
    };
