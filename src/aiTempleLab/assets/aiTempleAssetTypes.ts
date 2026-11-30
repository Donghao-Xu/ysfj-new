import type {
  BuildingAssetBounds,
  BuildingAssetInspection,
  BuildingSlotTransform,
} from "@/aiTempleLab/aiTempleBuildingSlotManager";

export type AssetMajorCategory =
  | "main-building"
  | "structural-component"
  | "cloister-connector"
  | "environment"
  | (string & {});

export type MainBuildingSubcategory =
  | "shanmen"
  | "main-hall"
  | "west-side-hall"
  | "east-side-hall"
  | "bell-pavilion"
  | "drum-pavilion"
  | "other-hall"
  | (string & {});

export type StructuralComponentSubcategory =
  | "roof"
  | "ridge"
  | "tile"
  | "dougong"
  | "beam-frame"
  | "column"
  | "column-plinth"
  | "door-frame"
  | "door-leaf"
  | "window-lattice"
  | "wall"
  | "cornice"
  | "stylobate"
  | "steps"
  | "threshold"
  | (string & {});

export type CloisterConnectorSubcategory =
  | "south-cloister"
  | "north-cloister"
  | "west-cloister"
  | "east-cloister"
  | "corner-cloister"
  | "corridor-bridge"
  | "linking-corridor"
  | "transition-passage"
  | (string & {});

export type EnvironmentAssetSubcategory =
  | "pine-tree"
  | "bamboo"
  | "shrub"
  | "flowering-tree"
  | "stone-landscape"
  | "stone-lantern"
  | "stone-stele"
  | "sutra-pillar"
  | "incense-censer"
  | "courtyard-fixture"
  | (string & {});

export type AssetSubcategory =
  | MainBuildingSubcategory
  | StructuralComponentSubcategory
  | CloisterConnectorSubcategory
  | EnvironmentAssetSubcategory;

export type AssetFormat = "glb" | "gltf" | "procedural";

export type AssetOriginConvention =
  | "bottom-center"
  | "anchor-relative"
  | "world-origin";

export type AssetSourceNature =
  | "placeholder-glb"
  | "procedural-baseline"
  | "procedural-fallback"
  | "external-real-glb";

export type AssetVisualSourceMode =
  | "glb"
  | "procedural-fallback"
  | "external-override"
  | "simulated-error-fallback";

export type AssetLoadStatus =
  | "pending"
  | "loading"
  | "loaded"
  | "fallback"
  | "unloaded"
  | "error";

export type AssetMaterialHealth = "healthy" | "warnings" | "issues";

export type AssetMaterialDiagnostic = {
  meshCount: number;
  materialCount: number;
  textureCount: number;
  textureChannels: string[];
  missingTextureChannels: string[];
  materialsWithoutAlbedoMap: string[];
  blackOrOverdarkMaterials: string[];
  highGlossReflectanceMaterials: string[];
  brokenTransparencyMaterials: string[];
  overallHealth: AssetMaterialHealth;
  warnings: string[];
};

export type AssetNormalizationReport = {
  unit: "m";
  rawSize: { width: number; height: number; depth: number };
  rawBoundsMin: [number, number, number];
  rawBoundsMax: [number, number, number];
  rawCenter: [number, number, number];
  worldSize: { width: number; height: number; depth: number };
  worldMinY: number;
  anchorY: number;
  groundingDeltaY: number;
  originOffsetXZ: [number, number];
  footprintRatio: {
    widthRatio: number;
    heightRatio: number;
    depthRatio: number;
  };
  isFloating: boolean;
  isSinking: boolean;
  hasScaleMismatch: boolean;
  warnings: string[];
};

export type TempleAssetRegistryEntry = {
  id: string;
  name: string;
  category: AssetMajorCategory;
  subcategory: AssetSubcategory;
  filePath: string | null;
  format: AssetFormat;
  scale: number;
  rotationDeg: [number, number, number];
  positionOffset: [number, number, number];
  anchorPosition: [number, number, number];
  originConvention: AssetOriginConvention;
  boundingBoxSize: { width: number; height: number; depth: number };
  loadStatus: AssetLoadStatus;
  enabled: boolean;
  fallbackToProcedural: boolean;
  replaceable: boolean;
  slotId?: string;
  requiresIndependentMaterials: boolean;
  requiresIndependentCollider: boolean;
  collisionProxyIds: string[];
  assetVersion: string;
  sourceNature: AssetSourceNature;
  rolloutPhase: number;
  description: string;
};

export type TempleAssetRuntimeDiagnostics = {
  id: string;
  name: string;
  category: AssetMajorCategory;
  subcategory: AssetSubcategory;
  assetVersion: string;
  rolloutPhase: number;
  activeFilePath: string | null;
  activeFormat: AssetFormat;
  activeSourceNature: AssetSourceNature;
  activeSourceLabel: string;
  visualSourceMode: AssetVisualSourceMode;
  loadStatus: AssetLoadStatus;
  isFallbackActive: boolean;
  isPlaceholderAsset: boolean;
  replaceable: boolean;
  slotId?: string;
  reusedFromCache: boolean;
  triangles: number;
  scale: number;
  rotationDeg: [number, number, number];
  positionOffset: [number, number, number];
  boundingBoxSize: { width: number; height: number; depth: number };
  rawBounds: BuildingAssetBounds;
  worldBounds: BuildingAssetBounds;
  transform: BuildingSlotTransform;
  inspection: BuildingAssetInspection;
  materialDiagnostic: AssetMaterialDiagnostic;
  normalizationReport: AssetNormalizationReport;
  requiresIndependentMaterials: boolean;
  requiresIndependentCollider: boolean;
  collisionProxyIds: string[];
  errorMessage: string | null;
  description: string;
};

export type TempleAssetRolloutPhase = {
  phase: number;
  title: string;
  targetAssetIds: string[];
  status: "verified-pipeline" | "scaffolded" | "planned";
  notes: string;
};

export type AssetLoaderCacheStats = {
  cachedUrlCount: number;
  inFlightCount: number;
  totalLoadRequests: number;
  cacheHits: number;
  dedupedInFlightHits: number;
  fallbackActivations: number;
};
