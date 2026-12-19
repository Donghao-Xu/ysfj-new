export type CapacitySpaceKind =
  | "temple-global"
  | "zone"
  | "hall"
  | "room"
  | "solo-cottage";

export type CapacityLevelState = "NORMAL" | "WARNING" | "FULL";

export interface SpaceCapConfig {
  spaceId: string;
  label: string;
  kind: CapacitySpaceKind;
  hardCap: number;
  warnThreshold: number;
  exclusiveSolo?: boolean;
  ttlMs?: number;
}

export interface CapacityIdentity {
  spaceId: string;
  userId: string;
  sessionId: string;
  connectionId: string;
  nowMs?: number;
}

export interface CapacityAttemptResult {
  allowed: boolean;
  idempotent: boolean;
  code:
    | "ENTERED"
    | "ENTERED_WITH_WARNING"
    | "ALREADY_PRESENT"
    | "CAPACITY_FULL"
    | "SOLO_OCCUPIED"
    | "UNKNOWN_SPACE"
    | "INVALID_IDENTITY";
  spaceId: string;
  occupancy: number;
  hardCap: number;
  warnThreshold: number;
  warningActive: boolean;
  level: CapacityLevelState;
  holderSessionId?: string;
  expiresAtMs?: number;
}

export interface CapacityLeaveResult {
  ok: boolean;
  idempotent: boolean;
  code: "LEFT" | "NOT_PRESENT" | "UNKNOWN_SPACE" | "INVALID_IDENTITY";
  spaceId: string;
  occupancy: number;
  hardCap: number;
  warnThreshold: number;
  level: CapacityLevelState;
}

export interface SpaceOccupancySnapshot {
  spaceId: string;
  label: string;
  kind: CapacitySpaceKind;
  occupancy: number;
  hardCap: number;
  warnThreshold: number;
  exclusiveSolo: boolean;
  warningActive: boolean;
  level: CapacityLevelState;
  activeSessionIds: string[];
}

export interface CapacityStore {
  readonly backendKind: "memory-atomic" | "redis-pending-stub";
  registerSpace(config: SpaceCapConfig): Promise<void>;
  enterSpace(input: CapacityIdentity): Promise<CapacityAttemptResult>;
  leaveSpace(input: CapacityIdentity): Promise<CapacityLeaveResult>;
  renewLease(
    input: CapacityIdentity,
  ): Promise<{ ok: boolean; expiresAtMs?: number; reason?: string }>;
  releaseConnection(
    connectionId: string,
    nowMs?: number,
  ): Promise<{ releasedSpaces: string[] }>;
  sweepExpired(
    nowMs?: number,
  ): Promise<{ released: Array<{ spaceId: string; sessionId: string }> }>;
  getSpaceSnapshot(spaceId: string): Promise<SpaceOccupancySnapshot | null>;
  getAllSnapshots(): Promise<SpaceOccupancySnapshot[]>;
}
