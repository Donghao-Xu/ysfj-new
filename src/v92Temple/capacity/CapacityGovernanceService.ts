import { V92_CAPACITY_GOVERNANCE_CONSTANTS } from "../config/v92FreezeConfig";
import type { V92LoadedBundle } from "../types/v92Types";
import type {
  CapacityAttemptResult,
  CapacityIdentity,
  CapacityLeaveResult,
  CapacityStore,
  SpaceCapConfig,
  SpaceOccupancySnapshot,
} from "./CapacityStore";
import { InMemoryAtomicCapacityStore } from "./InMemoryAtomicCapacityStore";

export interface V92GovernanceOptions {
  store?: CapacityStore;
  soloTtlMs?: number;
  dailyMode?: "daily-3000" | "peak-5000";
  customOverrides?: Partial<Record<string, Partial<SpaceCapConfig>>>;
}

export function buildFrozenSpaceConfigs(
  bundle: V92LoadedBundle,
  options: Omit<V92GovernanceOptions, "store"> = {},
): SpaceCapConfig[] {
  const soloTtlMs =
    options.soloTtlMs ??
    V92_CAPACITY_GOVERNANCE_CONSTANTS.soloCottageDefaultTtlMs;

  const dailyTarget = bundle.capacityInputs.targets.dailyNormalTarget;
  const peakTarget = bundle.capacityInputs.targets.peakSimultaneousTarget;
  const globalCap =
    options.dailyMode === "daily-3000" ? dailyTarget : peakTarget;
  const globalWarn =
    options.dailyMode === "daily-3000"
      ? Math.floor(dailyTarget * 0.9)
      : dailyTarget;

  const b29Cap =
    bundle.capacityInputs.partA_visitorIndoorHalls.find((h) => h.id === "#29")
      ?.capacity ?? V92_CAPACITY_GOVERNANCE_CONSTANTS.v92Z09Building29Cap;

  const p09 = bundle.capacityInputs.partB_outdoorStayPlazas.find(
    (p) => p.zoneId === "V92-Z09" || p.id === "V92-P09",
  );
  const p09Cap = p09
    ? Math.floor(
        (p09.zoneGrossSqm -
          p09.deductBuildingsSqm -
          p09.deductWaterSqm -
          p09.deductRoadsSqm -
          (p09.deductSlopeNonStayableSqm ?? 0)) /
          p09.sqmPerPerson,
      )
    : V92_CAPACITY_GOVERNANCE_CONSTANTS.v92Z09Plat01Cap;

  const z09HardCap = b29Cap + p09Cap;
  const z09WarnThreshold = Math.floor(z09HardCap * 0.9);

  const b03Cap =
    bundle.capacityInputs.partA_visitorIndoorHalls.find((h) => h.id === "#03")
      ?.capacity ?? 620;
  const b28MainCap =
    bundle.capacityInputs.partA_visitorIndoorHalls.find(
      (h) => h.id === "#28M-MainHall",
    )?.capacity ?? 88;

  const configs: SpaceCapConfig[] = [
    {
      spaceId: "V92-TEMPLE-GLOBAL",
      label: "云上梵境全寺同时在场总限流",
      kind: "temple-global",
      hardCap: globalCap,
      warnThreshold: globalWarn,
    },
    {
      spaceId: "V92-Z09",
      label: "云海静修台圣巅区 (#29 + PLAT01)",
      kind: "zone",
      hardCap: z09HardCap,
      warnThreshold: z09WarnThreshold,
    },
    {
      spaceId: "#03",
      label: "大雄宝殿室内共修限流",
      kind: "hall",
      hardCap: b03Cap,
      warnThreshold: Math.floor(b03Cap * 0.9),
    },
    {
      spaceId: "#28M-MainHall",
      label: "静修主院·大禅堂",
      kind: "hall",
      hardCap: b28MainCap,
      warnThreshold: Math.floor(b28MainCap * 0.9),
    },
    ...[1, 2, 3, 4].map((idx) => ({
      spaceId: `#28M-Group${idx}`,
      label: `静修主院·共修室 ${idx}`,
      kind: "room" as const,
      hardCap: 10,
      warnThreshold: 9,
    })),
    ...Array.from({ length: 10 }, (_, idx) => {
      const id = `#28S${String(idx + 1).padStart(2, "0")}`;
      return {
        spaceId: id,
        label: `林间独栋静修精舍 ${String(idx + 1).padStart(2, "0")}`,
        kind: "solo-cottage" as const,
        hardCap: 1,
        warnThreshold: 1,
        exclusiveSolo: true,
        ttlMs: soloTtlMs,
      };
    }),
  ];

  if (options.customOverrides) {
    return configs.map((cfg) => {
      const ov = options.customOverrides?.[cfg.spaceId];
      return ov ? { ...cfg, ...ov } : cfg;
    });
  }
  return configs;
}

export class CapacityGovernanceService {
  public readonly store: CapacityStore;
  private readonly initializedConfigs = new Map<string, SpaceCapConfig>();

  private constructor(store: CapacityStore, configs: SpaceCapConfig[]) {
    this.store = store;
    for (const c of configs) {
      this.initializedConfigs.set(c.spaceId, c);
    }
  }

  public static async createFromFrozenBundle(
    bundle: V92LoadedBundle,
    options: V92GovernanceOptions = {},
  ): Promise<CapacityGovernanceService> {
    const store = options.store ?? new InMemoryAtomicCapacityStore();
    const configs = buildFrozenSpaceConfigs(bundle, options);
    for (const cfg of configs) {
      await store.registerSpace(cfg);
    }
    return new CapacityGovernanceService(store, configs);
  }

  public getConfiguredSpaces(): SpaceCapConfig[] {
    return Array.from(this.initializedConfigs.values());
  }

  public enterSpace(input: CapacityIdentity): Promise<CapacityAttemptResult> {
    return this.store.enterSpace(input);
  }

  public leaveSpace(input: CapacityIdentity): Promise<CapacityLeaveResult> {
    return this.store.leaveSpace(input);
  }

  public renewLease(
    input: CapacityIdentity,
  ): Promise<{ ok: boolean; expiresAtMs?: number; reason?: string }> {
    return this.store.renewLease(input);
  }

  public releaseConnection(
    connectionId: string,
    nowMs?: number,
  ): Promise<{ releasedSpaces: string[] }> {
    return this.store.releaseConnection(connectionId, nowMs);
  }

  public sweepExpired(
    nowMs?: number,
  ): Promise<{ released: Array<{ spaceId: string; sessionId: string }> }> {
    return this.store.sweepExpired(nowMs);
  }

  public getSnapshot(spaceId: string): Promise<SpaceOccupancySnapshot | null> {
    return this.store.getSpaceSnapshot(spaceId);
  }

  public getAllSnapshots(): Promise<SpaceOccupancySnapshot[]> {
    return this.store.getAllSnapshots();
  }
}

export function getAuthoritativeCapacityBreakdown(bundle: V92LoadedBundle) {
  const cap = bundle.capacityInputs;
  const partAIndoor = cap.partA_visitorIndoorHalls.reduce(
    (sum, item) => sum + item.capacity,
    0,
  );
  const partBOutdoor = cap.partB_outdoorStayPlazas.reduce((sum, plaza) => {
    const effective =
      plaza.zoneGrossSqm -
      plaza.deductBuildingsSqm -
      plaza.deductWaterSqm -
      plaza.deductRoadsSqm -
      (plaza.deductSlopeNonStayableSqm ?? 0);
    return sum + Math.floor(effective / plaza.sqmPerPerson);
  }, 0);
  const partCRotationalBatchExcludedFromAB =
    cap.partC_rotationalTurnoverFacilities.reduce(
      (sum, item) => sum + item.seatsPerBatch,
      0,
    );
  const partCDailyTurnover = cap.partC_rotationalTurnoverFacilities.reduce(
    (sum, item) => sum + item.dailyTurnoverCapacity,
    0,
  );
  const excludedNonVisitorSlots = cap.partA_nonVisitorServiceSupport.reduce(
    (sum, item) =>
      sum + (item.countedInVisitorCapacity === false ? item.serviceSlots : 0),
    0,
  );

  return {
    partAIndoor,
    partBOutdoor,
    simultaneousABTotal: partAIndoor + partBOutdoor,
    partCRotationalBatchExcludedFromAB,
    partCDailyTurnover,
    excludedNonVisitorSlots,
    dailyTarget: cap.targets.dailyNormalTarget,
    peakTarget: cap.targets.peakSimultaneousTarget,
  };
}
