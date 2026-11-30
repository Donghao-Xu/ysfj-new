import type { SpatialBoundingBox } from "@/spatial/spatialSceneConfig";

export type GroundDetectionMode =
  | "fixed-test-ground"
  | "configured-surface"
  | "real-mesh-raycast";

export type CollisionProxyCategory =
  | "wall"
  | "exterior-wall"
  | "building"
  | "hall-solid"
  | "pillar"
  | "step"
  | "obstacle"
  | "closed-boundary";

export type BoxCollisionProxy = {
  id: string;
  label: string;
  kind: "box";
  category: CollisionProxyCategory;
  /** World-space center [x, y, z] */
  center: [number, number, number];
  /** Full extents [widthX, heightY, depthZ] */
  size: [number, number, number];
  /** Optional yaw rotation around Y axis in degrees */
  rotationYDeg?: number;
  isTestProxy: boolean;
  note?: string;
};

export type CylinderCollisionProxy = {
  id: string;
  label: string;
  kind: "cylinder";
  category: CollisionProxyCategory;
  /** World-space XZ center [x, z] */
  center: [number, number];
  radius: number;
  minY: number;
  maxY: number;
  isTestProxy: boolean;
  note?: string;
};

export type CapsuleCollisionProxy = {
  id: string;
  label: string;
  kind: "capsule";
  category: CollisionProxyCategory;
  start: [number, number, number];
  end: [number, number, number];
  radius: number;
  isTestProxy: boolean;
  note?: string;
};

export type PlaneCollisionProxy = {
  id: string;
  label: string;
  kind: "plane";
  category: CollisionProxyCategory;
  point: [number, number, number];
  normal: [number, number, number];
  halfWidth?: number;
  halfHeight?: number;
  isTestProxy: boolean;
  note?: string;
};

export type CollisionProxy =
  | BoxCollisionProxy
  | CylinderCollisionProxy
  | CapsuleCollisionProxy
  | PlaneCollisionProxy;

export type WalkableAreaRegionKind =
  | "open-zone"
  | "stone-path"
  | "courtyard"
  | "corridor"
  | "gate-passage"
  | "hall-plaza";

export type WalkableAreaRectRegion = {
  id: string;
  label: string;
  kind: WalkableAreaRegionKind;
  shape: "rect";
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export type WalkableAreaPolygonRegion = {
  id: string;
  label: string;
  kind: WalkableAreaRegionKind;
  shape: "polygon";
  /** Clockwise or counter-clockwise XZ vertices [[x, z], ...] */
  points: [number, number][];
};

export type WalkableAreaRegion =
  | WalkableAreaRectRegion
  | WalkableAreaPolygonRegion;

export type SpatialWalkableAreaConfig = {
  outerBounds: SpatialBoundingBox;
  /** Optional sub-zones defining stone paths, courtyards, corridors, gate passages, etc. */
  regions: WalkableAreaRegion[];
};

export type GroundSurfaceZone = {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  elevationY: number;
  slopeX?: number;
  slopeZ?: number;
  refX?: number;
  refZ?: number;
};

export type SpatialGroundConfig = {
  mode: GroundDetectionMode;
  baseGroundY: number;
  /** Smooth height transition speed (units/sec factor) */
  stepSmoothing: number;
  /** Configured ramps, steps, or courtyard platforms */
  surfaces: GroundSurfaceZone[];
  /** Explicit honesty flag: true only when real floor mesh geometry exists for Raycaster */
  hasRealFloorMeshes: boolean;
};

export type WalkerColliderSpec = {
  shape: "capsule";
  radius: number;
  height: number;
  /** Camera eye offset above walker feetY */
  eyeHeight: number;
  /** Max step height the walker can smoothly ascend without horizontal blocking */
  stepOffset: number;
  /** Max tangent-slide iterations per substep */
  maxSlideIterations: number;
  /** Max substep distance as fraction of capsule radius to prevent tunneling */
  substepMaxDistRatio: number;
};

export type SpatialSceneCollisionConfig = {
  /** Explicitly marks simplified test proxy layouts vs real extracted temple mesh colliders */
  isTestProxyConfig: boolean;
  proxyNotice: string;
  walker: WalkerColliderSpec;
  proxies: CollisionProxy[];
  walkableArea: SpatialWalkableAreaConfig;
  ground: SpatialGroundConfig;
};
