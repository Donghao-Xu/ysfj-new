import type * as THREE from "three";

export type QingRoofStyle =
  | "wudian"
  | "xieshan"
  | "xuanshan"
  | "yingshan"
  | "cuanshan";

export type DougongTierStyle = "single-tie" | "double-ang";

export type TempleDoorwaySpec = {
  id: string;
  /** Local wall side: +Z front, -Z back, +X east, -X west */
  face: "+Z" | "-Z" | "+X" | "-X";
  /** Offset along the wall tangent axis (X for ±Z walls, Z for ±X walls) */
  offsetAlongWall: number;
  /** Clear walkable opening width in meters */
  clearWidth: number;
  /** Clear height in meters */
  clearHeight: number;
  /** Low walkable threshold height (<= 0.10m so walker stepOffset crosses smoothly) */
  thresholdHeight: number;
  /** Open door leaves folded inside/aside */
  hasOpenLeaves: boolean;
  /** Decorative gilt studs on door leaves */
  hasGiltStuds: boolean;
  /** Stone pillow blocks flanking doorway outside clear span */
  hasStonePillows: boolean;
  /** Inscribed header plaque above doorway */
  hasPlaque?: boolean;
};

export type TempleWindowSpec = {
  id: string;
  face: "+Z" | "-Z" | "+X" | "-X";
  offsetAlongWall: number;
  sillElevation: number;
  width: number;
  height: number;
  cols: number;
  rows: number;
};

export type TempleDoubleEaveSpec = {
  /** Height of lower eave beam soffit above building baseY */
  lowerEaveHeight: number;
  /** Horizontal reach of lower apron roof outside upper core */
  lowerOverhang: number;
  /** Lower slope drop height */
  lowerDropHeight: number;
  /** Corner upturned flying eave lift on lower apron */
  lowerFeiyanLift: number;
  /** Waist band height between lower roof and upper eave */
  waistHeight: number;
  /** Waist wall inset from lower body footprint */
  waistInset: number;
};

export type TempleDougongConfig = {
  enabled: boolean;
  style: DougongTierStyle;
  /** Nominal height of dougong zone */
  tierHeight: number;
  /** Spacing of inter-column (pinglei) bracket sets */
  interColumnSpacing: number;
  /** Include 45-degree canted corner (zhuanjiao) sets */
  includeCornerSets: boolean;
  /** Scale multiplier */
  scale: number;
};

export type TempleInteriorSpec = {
  /** Local clear interior walkable bounds relative to building anchor */
  clearWidth: number;
  clearDepth: number;
  /** Interior clear vertical height from interior floor to tie beam / ceiling soffit */
  clearHeight?: number;
  floorTopOffsetY: number;
  /** Expose authentic Qing tailiang timber trusses, purlins & rafters overhead */
  exposedTrusses: boolean;
  /** Number of interior cross-frame bays */
  trussBayCount: number;
};

export type TempleStairSpec = {
  id: string;
  face: "+Z" | "-Z" | "+X" | "-X";
  offsetAlongWall: number;
  width: number;
  stepCount: number;
  totalRise: number;
  totalRun: number;
  hasCheekWalls: boolean;
};

export type TempleBuildingSpec = {
  id: string;
  name: string;
  role: "shanmen" | "main-hall" | "guanyin-hall" | "side-hall" | "pavilion" | "cloister";
  /** World anchor [x, y, z] where y = building local base plane */
  anchorPosition: [number, number, number];
  anchorRotationYDeg: number;
  /** Column grid span width (X) & depth (Z) between outer wall/eave column axes */
  spanWidth: number;
  spanDepth: number;
  /** Individual bay widths summing to spanWidth */
  bayWidths: number[];
  /** Individual depth bay spans summing to spanDepth */
  bayDepths: number[];
  /** Porch overhang depth if building has open front veranda outside enclosed wall */
  porchDepth?: number;
  /** Front porch face direction in local coords */
  porchFace?: "+Z" | "+X" | "-X";
  /** Stylobate height above base plane (0 if external terrace already supplies it) */
  stylobateHeight: number;
  /** Optional stylobate terrace aprons beyond main wall axes (in meters) */
  stylobateApronFront?: number;
  stylobateApronSide?: number;
  stylobateApronBack?: number;
  /** Structural masonry/timber enclosure wall thickness in meters */
  wallThickness?: number;
  /** Interior structural stone/gold-brick floor slab thickness in meters */
  floorThickness?: number;
  /** Column shaft base radius & height from plinth top to beam soffit */
  columnRadiusBase: number;
  /** Top-to-base radius ratio for Qing shoufen entasis (typically 0.88~0.92) */
  columnTopRatio: number;
  columnPlinthHeight: number;
  eaveHeight: number;
  ridgeHeight: number;
  /** Roof geometric style */
  roofStyle: QingRoofStyle;
  /** Roof overhang past outer column line */
  eaveOverhang: number;
  /** Juzhe (举折) sag curve factor (0.18 = subtle, 0.34 = deep authentic sag) */
  juzheSag: number;
  /** Corner upturned flying eave (飞檐起翘) lift in meters */
  feiyanLift: number;
  /** Roof tile rib lateral pitch spacing in meters */
  tilePitchMeters: number;
  /** Optional double-eave specification (重檐) */
  doubleEave?: TempleDoubleEaveSpec;
  /** Dougong bracket settings */
  dougong: TempleDougongConfig;
  /** Doors, windows, stairs */
  doorways: TempleDoorwaySpec[];
  windows: TempleWindowSpec[];
  stairs: TempleStairSpec[];
  /** Interior structure & clear dimensions */
  interior: TempleInteriorSpec;
  /** Material skin overrides (defaults to standard temple pool) */
  shanmenNodeNames?: boolean;
  /** Plaque inscription variant for multi-hall architectures */
  plaqueInscription?: "shanmen" | "main-hall" | "guanyin-hall";
  /** Optional custom stylobate terrace mesh name */
  stylobateLabel?: string;
  /** Optional custom interior walkable floor mesh name */
  interiorFloorLabel?: string;
  /** Optional interior Jinzhu column local [x, z] coordinates */
  interiorColumns?: Array<[number, number]>;
};

export type BuiltTempleArchitectureStats = {
  buildingId: string;
  roofStyle: QingRoofStyle;
  isDoubleEave: boolean;
  columnCount: number;
  dougongCount: number;
  rafterCount: number;
  tileInstanceCount: number;
  lodCount: number;
  totalTrianglesEstimate: number;
};

export type BuiltTempleAssembly = {
  group: THREE.Group;
  walkableFloors: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  shadowCasters: THREE.Object3D[];
  stats: BuiltTempleArchitectureStats;
  dispose: () => void;
};

export type DerivedDoorwayClearance = {
  id: string;
  worldCenter: [number, number, number];
  clearWidth: number;
  clearHeight: number;
  passable: boolean;
};

export type SpecValidationCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type ParametricDimensionBreakdown = {
  spanWidth: number;
  spanDepth: number;
  porchDepth: number;
  stylobateHeight: number;
  eaveHeight: number;
  ridgeHeight: number;
  totalHeight: number;
  wallThickness: number;
  floorThickness: number;
  columnDiameterBase: number;
  columnHeight: number;
  eaveOverhang: number;
  roofSlopeDeg: number;
  interiorClearWidth: number;
  interiorClearDepth: number;
  interiorClearHeight: number;
  doorwayWidth: number;
  doorwayHeight: number;
  stairCount: number;
  stairStepRise: number;
  stairStepRun: number;
};

export type SpecValidationSummary = {
  valid: boolean;
  warnings: string[];
  checks: SpecValidationCheck[];
  dimensions: ParametricDimensionBreakdown;
  doorways: DerivedDoorwayClearance[];
  footprintBounds: {
    width: number;
    depth: number;
    totalHeight: number;
  };
};

