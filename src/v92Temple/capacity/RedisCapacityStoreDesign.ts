import type {
  CapacityAttemptResult,
  CapacityIdentity,
  CapacityLeaveResult,
  CapacityStore,
  SpaceCapConfig,
  SpaceOccupancySnapshot,
} from "./CapacityStore";

/**
 * Atomic Redis Lua scripts prepared for future Phase 3B+ infrastructure provisioning.
 * Currently PENDING because no Redis client package or Redis server is provisioned in Phase 3A.
 */
export const V92_REDIS_LUA_SPEC = {
  status: "PENDING_REDIS_PROVISIONING" as const,
  keySchema: {
    spaceSetKey: "v92:cap:space:{spaceId}:sessions",
    spaceLeaseHashKey: "v92:cap:space:{spaceId}:leases",
    connSetKey: "v92:cap:conn:{connectionId}:spaces",
  },
  enterSpaceLua: `
-- KEYS[1] = spaceSetKey, KEYS[2] = spaceLeaseHashKey, KEYS[3] = connSetKey
-- ARGV[1] = sessionId, ARGV[2] = hardCap, ARGV[3] = warnThreshold, ARGV[4] = ttlMs, ARGV[5] = nowMs, ARGV[6] = connectionId, ARGV[7] = spaceId
if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then
  redis.call('HSET', KEYS[2], ARGV[1], ARGV[6] .. ':' .. ARGV[5])
  redis.call('SADD', KEYS[3], ARGV[7])
  local cnt = redis.call('SCARD', KEYS[1])
  return {1, 1, cnt}
end
local current = redis.call('SCARD', KEYS[1])
local hardCap = tonumber(ARGV[2])
if current >= hardCap then
  return {0, 0, current}
end
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('HSET', KEYS[2], ARGV[1], ARGV[6] .. ':' .. ARGV[5])
redis.call('SADD', KEYS[3], ARGV[7])
if tonumber(ARGV[4]) > 0 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[4]))
end
return {1, 0, current + 1}
`.trim(),
} as const;

export class RedisCapacityStorePendingStub implements CapacityStore {
  public readonly backendKind = "redis-pending-stub" as const;
  public readonly status = "PENDING" as const;
  public readonly reason =
    "Phase 3A 未安装 ioredis/redis 且未部署运行中 Redis 实例，真实 Redis 持久化限流处于 PENDING 状态";

  private failNotProvisioned(): never {
    throw new Error(`[PENDING_REDIS] ${this.reason}`);
  }

  public async registerSpace(_config: SpaceCapConfig): Promise<void> {
    this.failNotProvisioned();
  }
  public async enterSpace(
    _input: CapacityIdentity,
  ): Promise<CapacityAttemptResult> {
    this.failNotProvisioned();
  }
  public async leaveSpace(
    _input: CapacityIdentity,
  ): Promise<CapacityLeaveResult> {
    this.failNotProvisioned();
  }
  public async renewLease(
    _input: CapacityIdentity,
  ): Promise<{ ok: boolean; expiresAtMs?: number; reason?: string }> {
    this.failNotProvisioned();
  }
  public async releaseConnection(
    _connectionId: string,
  ): Promise<{ releasedSpaces: string[] }> {
    this.failNotProvisioned();
  }
  public async sweepExpired(): Promise<{
    released: Array<{ spaceId: string; sessionId: string }>;
  }> {
    this.failNotProvisioned();
  }
  public async getSpaceSnapshot(
    _spaceId: string,
  ): Promise<SpaceOccupancySnapshot | null> {
    this.failNotProvisioned();
  }
  public async getAllSnapshots(): Promise<SpaceOccupancySnapshot[]> {
    this.failNotProvisioned();
  }
}
