export const V92_PHASE3A_VERSION = "V9.2-Phase3A-r1";

export const V92_AUTHORITATIVE_BASELINE_VERSION = "V9.2-Freeze-Baseline-r1";

export const V92_AUTHORITATIVE_FREEZE_DIR =
  "docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735";

export const V92_AUTHORITATIVE_PHASE2_DIR =
  "docs/v9.2-new-masterplan/review-round-02-20261217-0709";

export const V92_FROZEN_DATASET_SHA256: Record<string, string> = {
  "01_MASTER_BOUNDARY.json":
    "1eb2ebca9193f0cacf57b417a61252443c56586edeca76579ac0620ee6d607c4",
  "02_ZONES.json":
    "daa5f7ffcc633846a8b1e2cae54d176a28b7269ad3c607c298c5ccf14066c30a",
  "03_ENTITIES.json":
    "e9b6ac204940f7d37f05001bc831788783937a5a0f997e06a4fadb2349e14b6d",
  "04_ROADS.json":
    "41570e75759c79467278c915784a1181496c3089ee1c9204a290cb2dac7e4014",
  "05_CAPACITY_INPUTS.json":
    "336286ebc02387cbe541114feef37a9ae00a2199491641e1114b13de31c976e5",
  "06_CAPACITY_RESULTS.csv":
    "6297303c5f7d8a4e04a9e82441490f7ac72ca70dd47ae3ef4807256e1a313a50",
};

export const V92_B28M_OPTION_A_SPEC = {
  entityId: "#28M",
  chosenOption: "OPTION_A",
  rejectedOptionLabel: "44x24m_154_seats_NOT_APPROVED",
  bodyWidthM: 40.0,
  bodyDepthM: 22.0,
  bodyHeightM: 7.6,
  stylobateWidthM: 42.0,
  stylobateDepthM: 24.0,
  stylobateHeightM: 0.6,
  wallThicknessM: 0.6,
  interiorNetAreaSqm: 807.04,
  mainZenHallSqm: 440.0,
  mainZenHallSeats: 88,
  groupRooms4Sqm: 256.0,
  groupRooms4Seats: 40,
  corridorLobbyWallsSqm: 111.04,
  mainCompoundSeats: 128,
  soloCottagesCount: 10,
  soloCottagesSeats: 10,
  meditationCompoundTotalSeats: 138,
  rejectedBodyWidthM: 44.0,
  rejectedBodyDepthM: 24.0,
  rejectedTotalSeats: 154,
} as const;

export const V92_CAPACITY_GOVERNANCE_CONSTANTS = {
  dailySimultaneousTarget: 3000,
  peakSimultaneousTarget: 5000,
  partAIndoorTotal: 3658,
  partACore17: 3149,
  partASecondary12: 371,
  partAMeditation28: 138,
  partBOutdoorTotal: 6897,
  // Authoritative simultaneous in-temple worship/stay capacity = Part A (3,658) + Part B (6,897) = 10,555.
  // Part C (488 single-batch / 1,592 daily turnover) is rotational catering/tea ONLY and MUST NOT be added to A+B.
  simultaneousABTotal: 10555,
  partCRotationalBatchTotal: 488,
  partCRotationalDailyTurnover: 1592,
  nonVisitorServiceExcludedSlots: 154,
  // Upstream frozen 00_FREEZE_BASELINE_MANIFEST.json / 06_CAPACITY_RESULTS.csv SUMMARY row equals A+B+C_batch (11,043).
  // Kept strictly as read-only cross-check reference; never treated as A+B simultaneous capacity.
  upstreamCombinedWithPartCBatchRef: 11043,
  // V92-Z09 Summit Zone: #29 云巅佛阁 (43) + PLAT01 V92-P09 (244) = 287 hard cap; 90% = 258 warning
  v92Z09ZoneId: "V92-Z09",
  v92Z09Building29Cap: 43,
  v92Z09Plat01Cap: 244,
  v92Z09HardCap: 287,
  v92Z09WarnThreshold: 258,
  soloCottageDefaultTtlMs: 22_000,
} as const;

export const V92_ROUTE_ISOLATION_SPEC = {
  testRoutePath: "/v92-temple",
  wsPath: "/ws/v92-presence",
  legacyPreservedRoutes: [
    "/",
    "/worlds",
    "/worlds/buddhist",
    "/worlds/daoist",
    "/spatial-lab",
    "/temple-spatial",
    "/temple-lab",
    "/ai-temple-lab",
    "/v74-temple",
    "/v80-temple",
  ],
  legacyServerWsPath: "/ws/v80-presence",
} as const;
