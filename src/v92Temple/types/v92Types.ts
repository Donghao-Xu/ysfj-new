export type V92ValidationSeverity = "PASS" | "BLOCKED" | "PENDING";

export interface V92BoundaryVertex {
  id: string;
  x: number;
  z: number;
  note?: string;
}

export interface V92TerrainSegment {
  name: string;
  xRange: [number, number];
  zMin: number;
  zMax: number;
  slopeZPct: number;
  yAtZMax: number;
  yAtZMin: number;
}

export interface V92MasterBoundaryDataset {
  version: string;
  documentId: string;
  unit: string;
  coordinateSystem: {
    eastPositive: string;
    upPositive: string;
    southPositive: string;
    northPositive: string;
    origin: [number, number, number];
  };
  targetAreaSqm: number;
  vertexCount: number;
  polygonType: string;
  verticesXZ: V92BoundaryVertex[];
  exactTheoreticalV06X: number;
  numericalVerification: {
    shoelaceRawFloatWith4DecV06Sqm: number;
    shoelaceRounded2DecSqm: number;
    shoelaceWithExactV06Sqm: number;
    roundingResidualSqm: number;
    relativeErrorPct: number;
    perimeterM: number;
    selfIntersections: number;
    collinearVertices: number;
  };
  terrainModel: {
    description: string;
    segments: V92TerrainSegment[];
    cloudSummitPlatformOverride: {
      platformId: string;
      xRange: [number, number];
      zRange: [number, number];
      elevationY: number;
    };
  };
}

export interface V92RectangularZone {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  widthM: number;
  depthM: number;
  areaSqm: number;
  elevationRangeY: [number, number];
  function: string;
}

export interface V92ZonesDataset {
  version: string;
  documentId: string;
  totalPlannedZones: number;
  rectangularZoneCount: number;
  rectangularCornerCount: number;
  complementZoneCount: number;
  rectangularZones: V92RectangularZone[];
  complementZone: {
    id: string;
    name: string;
    definition: string;
    rectUnionAreaSqm: number;
    complementAreaSqm: number;
    complementAreaRoundedSqm: number;
    elevationRangeY: [number, number];
    function: string;
  };
}

export interface V92EntityRecord {
  id: string;
  name: string;
  zoneId: string;
  entityClass: string;
  historicalIdMap?: string;
  anchor: [number, number, number];
  rotYDeg: number;
  bodySize: { width: number; depth: number; height: number };
  stylobate?: {
    width: number;
    depth: number;
    height: number;
    apronFront?: number;
    apronBack?: number;
    apronSide?: number;
  };
  eaveOverhangM?: number;
  porchApronM?: number;
  interiorClearAreaSqm: number;
  terrainY: number;
  subRoomBreakdownSqm?: {
    wallThicknessM: number;
    interiorBoxDimsM: [number, number];
    mainZenHallSqm: number;
    groupRooms4TotalSqm: number;
    corridorLobbyPartitionsSqm: number;
    totalVerifiedSqm: number;
    note?: string;
  };
  status: string;
}

export interface V92EntitiesDataset {
  version: string;
  documentId: string;
  totalEntities: number;
  entities: V92EntityRecord[];
}

export interface V92RoadRecord {
  id: string;
  name: string;
  category: string;
  zoneId: string;
  startNodeId: string;
  endNodeId: string;
  waypoints: [number, number, number][];
  widthM: number;
  stepCount: number;
  landingCount: number;
  guardrailHeightM: number;
  passThroughPortals: string[];
  connectedBuildings: string[];
  surface: string;
  status: string;
}

export interface V92RoadsDataset {
  version: string;
  documentId: string;
  totalRoads: number;
  roadTaxonomyCategories: string[];
  bfsStartNodeId: string;
  bfsStartPos: [number, number, number];
  roads: V92RoadRecord[];
}

export interface V92CapacityInputsDataset {
  version: string;
  documentId: string;
  targets: {
    dailyNormalTarget: number;
    peakSimultaneousTarget: number;
  };
  partA_visitorIndoorHalls: Array<{
    id: string;
    name: string;
    group: string;
    netAreaSqm: number;
    sqmPerPerson: number;
    capacity: number;
    activity: string;
  }>;
  partA_nonVisitorServiceSupport: Array<{
    id: string;
    name: string;
    category: string;
    netAreaSqm: number;
    serviceSlots: number;
    countedInVisitorCapacity: boolean;
    note: string;
  }>;
  partB_outdoorStayPlazas: Array<{
    id: string;
    zoneId: string;
    name: string;
    zoneGrossSqm: number;
    deductBuildingsSqm: number;
    deductWaterSqm: number;
    deductRoadsSqm: number;
    deductSlopeNonStayableSqm?: number;
    sqmPerPerson: number;
    activity: string;
  }>;
  partC_rotationalTurnoverFacilities: Array<{
    id: string;
    name: string;
    seatsPerBatch: number;
    turnoversPerDay: number;
    dailyTurnoverCapacity: number;
    note: string;
  }>;
}

export interface V92CapacityCsvRow {
  part: string;
  group: string;
  id: string;
  name: string;
  grossOrNetAreaSqm: number;
  deductionsSqm: number;
  effectiveAreaSqm: number;
  densitySqmPerPerson: number;
  simultaneousCapacity: number;
  turnoversPerDay: number;
  dailyEnvelopeCapacity: number;
  includedInVisitorWorshipSum: string;
  note: string;
}

export interface V92FreezeManifest {
  baselineVersion: string;
  freezeTimestamp: string;
  freezeDirectory: string;
  authoritativeSourceDirectory: string;
  chosenB28MOption: {
    option: string;
    decision: string;
    rejectedProposal: string;
    bodyDimsM: [number, number, number];
    stylobateDimsM: [number, number, number];
    wallThicknessM: number;
    interiorNetAreaSqm: number;
    mainZenHallSqm: number;
    mainZenHallSeats: number;
    groupRooms4Sqm: number;
    groupRooms4Seats: number;
    corridorLobbyWallsSqm: number;
    mainCompoundSeats: number;
    soloCottagesCount: number;
    soloCottagesSeats: number;
    meditationCompoundTotalSeats: number;
  };
  capacityGovernanceTargets: {
    dailySimultaneousTarget: number;
    peakSimultaneousTarget: number;
    partA_indoorSimultaneous: number;
    partB_outdoorSimultaneous: number;
    partC_rotationalBatchSimultaneous: number;
    partC_rotationalDailyTurnover: number;
    nonVisitorServiceExcludedSlots: number;
    simultaneousNonOverlappingTotal: number;
  };
  authoritativeDatasetChecksumsSha256: Record<string, string>;
}

export interface V92LoadedBundle {
  manifest: V92FreezeManifest;
  masterBoundary: V92MasterBoundaryDataset;
  zones: V92ZonesDataset;
  entities: V92EntitiesDataset;
  roads: V92RoadsDataset;
  capacityInputs: V92CapacityInputsDataset;
  capacityCsvRows?: V92CapacityCsvRow[];
  rawChecksumsSha256?: Record<string, string>;
}

export interface V92ValidationCheckItem {
  code: string;
  title: string;
  status: V92ValidationSeverity;
  detail: string;
  sourceFile: string;
}

export interface V92ValidationReport {
  baselineVersion: string;
  validatedAt: string;
  overallStatus: "PASS" | "BLOCKED";
  summary: {
    boundaryVertices: number;
    boundaryAreaSqm: number;
    rectangularZones: number;
    totalZones: number;
    entityCount: number;
    roadCount: number;
    b28mOption: string;
    b28mMainSeats: number;
    b28mTotalSeats: number;
    partAIndoorCapacity: number;
    partBOutdoorCapacity: number;
    simultaneousWorshipStayTotal: number;
    partCBatchCapacity: number;
    partCDailyTurnover: number;
    excludedServiceSlots: number;
    upstreamManifestPlusPartCBatchRef: number;
    v92Z09HardCap: number;
    v92Z09WarnThreshold: number;
    pendingEntitiesCount: number;
    pendingRoadsCount: number;
  };
  checks: V92ValidationCheckItem[];
  blockers: string[];
  pendingItems: string[];
}

export interface GroundChunkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GroundChunkDefinition {
  chunkId: string;
  bounds: GroundChunkBounds;
  gridSize: {
    cols: number;
    rows: number;
  };
  heights: Float32Array | number[];
  priority?: number;
  walkable?: boolean;
  label?: string;
}

export type GroundSampleFailureReason =
  | "NON_FINITE_COORDINATES"
  | "NO_CHUNKS_REGISTERED"
  | "MISSING_CHUNK_AT_COORDINATE"
  | "INVALID_CHUNK_DATA"
  | "NON_WALKABLE_CHUNK";

export type GroundOverlapPolicy =
  | "highest-priority-then-elevation"
  | "strict-reject-overlap";

export interface GroundSampleSuccess {
  valid: true;
  x: number;
  z: number;
  elevationY: number;
  normal: [number, number, number];
  slopeDeg: number;
  slopePct: number;
  chunkId: string;
  matchedChunkIds: string[];
  overlapDetected: boolean;
  seamDeltaM: number;
  isBoundaryEdge: boolean;
}

export interface GroundSampleFailure {
  valid: false;
  x: number;
  z: number;
  reason: GroundSampleFailureReason;
  detail: string;
  matchedChunkIds?: string[];
}

export type GroundSampleResult = GroundSampleSuccess | GroundSampleFailure;
