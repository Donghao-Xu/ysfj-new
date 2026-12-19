import type {
  CapacityAttemptResult,
  CapacityIdentity,
  CapacityLeaveResult,
  CapacityLevelState,
  CapacityStore,
  SpaceCapConfig,
  SpaceOccupancySnapshot,
} from "./CapacityStore";

interface SeatLease {
  userId: string;
  sessionId: string;
  connectionId: string;
  enteredAtMs: number;
  expiresAtMs: number | null;
}

export class InMemoryAtomicCapacityStore implements CapacityStore {
  public readonly backendKind = "memory-atomic" as const;
  private readonly configs = new Map<string, SpaceCapConfig>();
  private readonly spaceSeats = new Map<string, Map<string, SeatLease>>();
  private readonly connectionSpaces = new Map<string, Set<string>>();
  private readonly sessionSpaces = new Map<string, Set<string>>();
  private lockQueue: Promise<unknown> = Promise.resolve();

  private runSerialized<T>(fn: () => T): Promise<T> {
    const next = this.lockQueue.then(fn, fn);
    this.lockQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private computeLevel(
    occupancy: number,
    config: SpaceCapConfig,
  ): CapacityLevelState {
    if (occupancy >= config.hardCap) return "FULL";
    if (occupancy >= config.warnThreshold) return "WARNING";
    return "NORMAL";
  }

  private pruneExpiredInSpace(spaceId: string, nowMs: number): void {
    const seats = this.spaceSeats.get(spaceId);
    if (!seats) return;
    for (const [sessionId, lease] of seats.entries()) {
      if (lease.expiresAtMs !== null && nowMs >= lease.expiresAtMs) {
        seats.delete(sessionId);
        this.connectionSpaces.get(lease.connectionId)?.delete(spaceId);
        this.sessionSpaces.get(sessionId)?.delete(spaceId);
      }
    }
  }

  private validateIdentity(input: CapacityIdentity): boolean {
    return Boolean(
      input &&
        typeof input.spaceId === "string" &&
        input.spaceId.trim() &&
        typeof input.userId === "string" &&
        input.userId.trim() &&
        typeof input.sessionId === "string" &&
        input.sessionId.trim() &&
        typeof input.connectionId === "string" &&
        input.connectionId.trim(),
    );
  }

  public async registerSpace(config: SpaceCapConfig): Promise<void> {
    await this.runSerialized(() => {
      if (!config.spaceId.trim()) {
        throw new Error("Invalid spaceId");
      }
      if (config.hardCap < 1 || config.warnThreshold < 0) {
        throw new Error(`Invalid cap values for ${config.spaceId}`);
      }
      this.configs.set(config.spaceId, { ...config });
      if (!this.spaceSeats.has(config.spaceId)) {
        this.spaceSeats.set(config.spaceId, new Map());
      }
    });
  }

  public async enterSpace(
    input: CapacityIdentity,
  ): Promise<CapacityAttemptResult> {
    return this.runSerialized(() => {
      if (!this.validateIdentity(input)) {
        return {
          allowed: false,
          idempotent: false,
          code: "INVALID_IDENTITY",
          spaceId: input?.spaceId ?? "",
          occupancy: 0,
          hardCap: 0,
          warnThreshold: 0,
          warningActive: false,
          level: "NORMAL",
        };
      }

      const nowMs = input.nowMs ?? Date.now();
      const config = this.configs.get(input.spaceId);
      if (!config) {
        return {
          allowed: false,
          idempotent: false,
          code: "UNKNOWN_SPACE",
          spaceId: input.spaceId,
          occupancy: 0,
          hardCap: 0,
          warnThreshold: 0,
          warningActive: false,
          level: "NORMAL",
        };
      }

      this.pruneExpiredInSpace(input.spaceId, nowMs);
      const seats = this.spaceSeats.get(input.spaceId)!;

      // Idempotent repeat enter for the same sessionId
      const existing = seats.get(input.sessionId);
      if (existing) {
        if (existing.connectionId !== input.connectionId) {
          this.connectionSpaces
            .get(existing.connectionId)
            ?.delete(input.spaceId);
          existing.connectionId = input.connectionId;
        }
        existing.userId = input.userId;
        existing.expiresAtMs = config.ttlMs ? nowMs + config.ttlMs : null;

        if (!this.connectionSpaces.has(input.connectionId)) {
          this.connectionSpaces.set(input.connectionId, new Set());
        }
        this.connectionSpaces.get(input.connectionId)!.add(input.spaceId);

        const occ = seats.size;
        const level = this.computeLevel(occ, config);
        return {
          allowed: true,
          idempotent: true,
          code: "ALREADY_PRESENT",
          spaceId: input.spaceId,
          occupancy: occ,
          hardCap: config.hardCap,
          warnThreshold: config.warnThreshold,
          warningActive: occ >= config.warnThreshold,
          level,
          expiresAtMs: existing.expiresAtMs ?? undefined,
        };
      }

      // Check hard cap BEFORE adding seat
      if (seats.size >= config.hardCap) {
        const occ = seats.size;
        const firstHolder = seats.keys().next().value as string | undefined;
        return {
          allowed: false,
          idempotent: false,
          code: config.exclusiveSolo ? "SOLO_OCCUPIED" : "CAPACITY_FULL",
          spaceId: input.spaceId,
          occupancy: occ,
          hardCap: config.hardCap,
          warnThreshold: config.warnThreshold,
          warningActive: true,
          level: "FULL",
          holderSessionId: config.exclusiveSolo ? firstHolder : undefined,
        };
      }

      const expiresAtMs = config.ttlMs ? nowMs + config.ttlMs : null;
      seats.set(input.sessionId, {
        userId: input.userId,
        sessionId: input.sessionId,
        connectionId: input.connectionId,
        enteredAtMs: nowMs,
        expiresAtMs,
      });

      if (!this.connectionSpaces.has(input.connectionId)) {
        this.connectionSpaces.set(input.connectionId, new Set());
      }
      this.connectionSpaces.get(input.connectionId)!.add(input.spaceId);

      if (!this.sessionSpaces.has(input.sessionId)) {
        this.sessionSpaces.set(input.sessionId, new Set());
      }
      this.sessionSpaces.get(input.sessionId)!.add(input.spaceId);

      const occ = seats.size;
      const level = this.computeLevel(occ, config);
      const warningActive = occ >= config.warnThreshold;
      return {
        allowed: true,
        idempotent: false,
        code: warningActive ? "ENTERED_WITH_WARNING" : "ENTERED",
        spaceId: input.spaceId,
        occupancy: occ,
        hardCap: config.hardCap,
        warnThreshold: config.warnThreshold,
        warningActive,
        level,
        expiresAtMs: expiresAtMs ?? undefined,
      };
    });
  }

  public async leaveSpace(
    input: CapacityIdentity,
  ): Promise<CapacityLeaveResult> {
    return this.runSerialized(() => {
      if (!this.validateIdentity(input)) {
        return {
          ok: false,
          idempotent: false,
          code: "INVALID_IDENTITY",
          spaceId: input?.spaceId ?? "",
          occupancy: 0,
          hardCap: 0,
          warnThreshold: 0,
          level: "NORMAL",
        };
      }
      const config = this.configs.get(input.spaceId);
      if (!config) {
        return {
          ok: false,
          idempotent: false,
          code: "UNKNOWN_SPACE",
          spaceId: input.spaceId,
          occupancy: 0,
          hardCap: 0,
          warnThreshold: 0,
          level: "NORMAL",
        };
      }
      const nowMs = input.nowMs ?? Date.now();
      this.pruneExpiredInSpace(input.spaceId, nowMs);

      const seats = this.spaceSeats.get(input.spaceId)!;
      const existing = seats.get(input.sessionId);
      if (!existing) {
        const occ = seats.size;
        return {
          ok: true,
          idempotent: true,
          code: "NOT_PRESENT",
          spaceId: input.spaceId,
          occupancy: occ,
          hardCap: config.hardCap,
          warnThreshold: config.warnThreshold,
          level: this.computeLevel(occ, config),
        };
      }

      seats.delete(input.sessionId);
      this.connectionSpaces.get(existing.connectionId)?.delete(input.spaceId);
      this.connectionSpaces.get(input.connectionId)?.delete(input.spaceId);
      this.sessionSpaces.get(input.sessionId)?.delete(input.spaceId);

      const occ = seats.size;
      return {
        ok: true,
        idempotent: false,
        code: "LEFT",
        spaceId: input.spaceId,
        occupancy: occ,
        hardCap: config.hardCap,
        warnThreshold: config.warnThreshold,
        level: this.computeLevel(occ, config),
      };
    });
  }

  public async renewLease(
    input: CapacityIdentity,
  ): Promise<{ ok: boolean; expiresAtMs?: number; reason?: string }> {
    return this.runSerialized(() => {
      const config = this.configs.get(input.spaceId);
      if (!config) return { ok: false, reason: "UNKNOWN_SPACE" };
      const nowMs = input.nowMs ?? Date.now();
      this.pruneExpiredInSpace(input.spaceId, nowMs);
      const seats = this.spaceSeats.get(input.spaceId)!;
      const existing = seats.get(input.sessionId);
      if (!existing) return { ok: false, reason: "NOT_PRESENT" };
      if (existing.connectionId !== input.connectionId) {
        return { ok: false, reason: "CONNECTION_MISMATCH" };
      }
      existing.expiresAtMs = config.ttlMs ? nowMs + config.ttlMs : null;
      return { ok: true, expiresAtMs: existing.expiresAtMs ?? undefined };
    });
  }

  public async releaseConnection(
    connectionId: string,
    nowMs: number = Date.now(),
  ): Promise<{ releasedSpaces: string[] }> {
    return this.runSerialized(() => {
      const releasedSpaces: string[] = [];
      const spaceSet = this.connectionSpaces.get(connectionId);
      if (!spaceSet) return { releasedSpaces };

      for (const spaceId of Array.from(spaceSet)) {
        this.pruneExpiredInSpace(spaceId, nowMs);
        const seats = this.spaceSeats.get(spaceId);
        if (!seats) continue;
        for (const [sessionId, lease] of seats.entries()) {
          if (lease.connectionId === connectionId) {
            seats.delete(sessionId);
            this.sessionSpaces.get(sessionId)?.delete(spaceId);
            releasedSpaces.push(spaceId);
          }
        }
      }
      this.connectionSpaces.delete(connectionId);
      return { releasedSpaces };
    });
  }

  public async sweepExpired(
    nowMs: number = Date.now(),
  ): Promise<{ released: Array<{ spaceId: string; sessionId: string }> }> {
    return this.runSerialized(() => {
      const released: Array<{ spaceId: string; sessionId: string }> = [];
      for (const [spaceId, seats] of this.spaceSeats.entries()) {
        for (const [sessionId, lease] of seats.entries()) {
          if (lease.expiresAtMs !== null && nowMs >= lease.expiresAtMs) {
            seats.delete(sessionId);
            this.connectionSpaces.get(lease.connectionId)?.delete(spaceId);
            this.sessionSpaces.get(sessionId)?.delete(spaceId);
            released.push({ spaceId, sessionId });
          }
        }
      }
      return { released };
    });
  }

  public async getSpaceSnapshot(
    spaceId: string,
  ): Promise<SpaceOccupancySnapshot | null> {
    return this.runSerialized(() => {
      const config = this.configs.get(spaceId);
      if (!config) return null;
      this.pruneExpiredInSpace(spaceId, Date.now());
      const seats = this.spaceSeats.get(spaceId)!;
      const occ = seats.size;
      return {
        spaceId: config.spaceId,
        label: config.label,
        kind: config.kind,
        occupancy: occ,
        hardCap: config.hardCap,
        warnThreshold: config.warnThreshold,
        exclusiveSolo: Boolean(config.exclusiveSolo),
        warningActive: occ >= config.warnThreshold,
        level: this.computeLevel(occ, config),
        activeSessionIds: Array.from(seats.keys()),
      };
    });
  }

  public async getAllSnapshots(): Promise<SpaceOccupancySnapshot[]> {
    return this.runSerialized(() => {
      const nowMs = Date.now();
      const result: SpaceOccupancySnapshot[] = [];
      for (const config of this.configs.values()) {
        this.pruneExpiredInSpace(config.spaceId, nowMs);
        const seats = this.spaceSeats.get(config.spaceId)!;
        const occ = seats.size;
        result.push({
          spaceId: config.spaceId,
          label: config.label,
          kind: config.kind,
          occupancy: occ,
          hardCap: config.hardCap,
          warnThreshold: config.warnThreshold,
          exclusiveSolo: Boolean(config.exclusiveSolo),
          warningActive: occ >= config.warnThreshold,
          level: this.computeLevel(occ, config),
          activeSessionIds: Array.from(seats.keys()),
        });
      }
      return result;
    });
  }
}
