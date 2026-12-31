import roadsErrataJson from "../../../docs/v9.2-new-masterplan/v9.2-errata-r1-20261219/03_ROADS_ERRATA_OVERLAY.json";
import portalsErrataJson from "../../../docs/v9.2-new-masterplan/v9.2-errata-r1-20261219/04_ENTITIES_PORTALS_OVERLAY.json";
import { loadFrozenBundleIsomorphic } from "./freezeDataLoader";
import { evaluateFrozenTerrainReferenceY } from "../terrain/MultiChunkGroundSampler";
import {
  applyV93EntityOverrides,
  applyV93RoadOverrides,
  V93_BOUNDARY_VERTICES,
  V93_MASTERPLAN_VERSION,
  V93_PAGODA_SLOPE_NORTH_Z,
  V93_POND01_CENTER_X,
  V93_POND01_CENTER_Z,
  V93_SUMMIT_CENTER_X,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_DEPTH_M,
  V93_SUMMIT_ELEVATION_Y,
  V93_SUMMIT_SOUTH_EDGE_Z,
  V93_SUMMIT_STAIR_BOTTOM_Y,
  V93_SUMMIT_WIDTH_M,
  V93_TERRACE_SLOPE_NORTH_Z,
  V93_TERRACE_SLOPE_SOUTH_Z,
  V93_UPPER_TERRACE_NORTH_Z,
  V93_VR17E_EAST_EDGE_X,
  getSmoothedVr21Points,
} from "./v93ExpandedMasterplan";
import type {
  V92BoundaryVertex,
  V92EntityRecord,
  V92LoadedBundle,
  V92RoadRecord,
  V92TerrainSegment,
} from "../types/v92Types";

export interface V92ErrataRoadRecord extends V92RoadRecord {
  capType?: "FLAT_BUTT" | "ROUND" | string;
  renderPavingFrom?: [number, number, number];
  pavingTrimEnd?: [number, number, number];
  sharedCorridorNote?: string;
  southEdgeSkirtNote?: string;
  generateMesh?: boolean;
  generateCollider?: boolean;
  includeInNavGraph?: boolean;
  bypassRoute?: string[];
  errataRef?: string;
  junctionNodes?: Array<{
    nodeId: string;
    pos: [number, number, number];
    connectsTo: string[];
    sharedSurfaceSqm?: number;
  }>;
  terrainTransitionSpec?: {
    eastEdgeX: number;
    blendRangeX: [number, number];
    guardrailZRange: [number, number];
    guardrailHeightM: number;
    treatment: string;
  };
}

export interface V92PortalDoorSpec {
  side: "south" | "north" | "east" | "west";
  x: number;
  z: number;
  widthM: number;
  heightM: number;
  sillY: number;
  type: string;
}

export interface V92EntityPortalOverlay {
  name: string;
  status: string;
  errataRef?: string;
  doors: V92PortalDoorSpec[];
  steps?: {
    symmetricNorthSouth?: boolean;
    riserCount: number;
    riserHeightM: number | string;
    treadCount: number;
    treadDepthM: number;
    flatApronRemainingM: number;
    ownedByBuildingModel?: boolean;
  };
  southSteps?: {
    errataRef?: string;
    riserCount: number;
    riserHeightM: number;
    treadCount: number;
    treadDepthM: number;
    widthM: number;
    xRange: [number, number];
    zRange: [number, number];
    yFrom: number;
    yTo: number;
    flatApronRemainingM: number;
    forecourtPavingZRange?: [number, number];
    approachFlatZRange?: [number, number];
    plat01OpeningWidthM?: number;
    unifiedSurfaceWithVR14?: boolean;
  };
  northSteps?: {
    errataRef?: string;
    riserCount: number;
    riserHeightM: number;
    riserZ: number;
    widthM: number;
    xRange: [number, number];
    yFrom: number;
    yTo: number;
    flatApronRemainingM: number;
    transitionPavingZRange: [number, number];
    transitionPavingY: number;
    mergedWithVR15NSouthEdge?: boolean;
    artificialMicroOffsetM?: number;
    localTerrainSkirtSupportM?: number;
  };
  westSteps?: {
    recessedInsideStylobate?: boolean;
    riserCount: number;
    riserHeightM: number;
    treadCount: number;
    treadDepthM: number;
    widthM: number;
    zRange: [number, number];
    xRange: [number, number];
    yFrom: number;
    yTo: number;
    flatApronRemainingM: number;
    connectedRoadEndX?: number;
    connectedRoadCapType?: string;
  };
  interiorClearanceCheck: string;
}

export interface V92ConstructionBundle {
  frozen: V92LoadedBundle;
  boundaryVertices: V92BoundaryVertex[];
  terrainSegments: V92TerrainSegment[];
  plat01Override: {
    platformId: string;
    xRange: [number, number];
    zRange: [number, number];
    elevationY: number;
  };
  entities: V92EntityRecord[];
  entityPortals: Record<string, V92EntityPortalOverlay>;
  allRoads: V92ErrataRoadRecord[];
  activeRoads: V92ErrataRoadRecord[];
  deprecatedRoads: V92ErrataRoadRecord[];
  errataVersion: string;
  getTerrainY: (x: number, z: number) => number;
  getRawTerrainYNoPondNoPlat: (x: number, z: number) => number;
}

/**
 * Ray-casting point-in-polygon test against the 20-vertex V9.2 master boundary.
 */
export function isPointInPolygonXZ(
  x: number,
  z: number,
  poly: V92BoundaryVertex[],
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Computes the continuous V9.2/V9.3 ground height with Phase 3B errata T06:
 * - Smooth linear vertex blend on X in [VR17E_EAST_EDGE_X, VR17E_EAST_EDGE_X+1.5]
 *   for Z in [-92, -42] (no harsh vertical step where VR17E meets the east lotus valley).
 * - Exact Z = -145 inflection at Y = 5.686m.
 * - Optional POND01 depression inside open water (38x66m centered at [133, -52] in V9.3).
 */
export function createV92TerrainHeightFn(
  segments: V92TerrainSegment[],
  plat01Override: {
    xRange: [number, number];
    zRange: [number, number];
    elevationY: number;
  },
  options?: { includePondBasin?: boolean; includePlat01?: boolean },
): (x: number, z: number) => number {
  const includePond = options?.includePondBasin ?? true;
  const includePlat = options?.includePlat01 ?? false;

  // Pond01 open water: V9.3 shifted +28m east => [133, 0, -52], netOpenWaterDimsM=[38, 66]
  const pondCx = V93_POND01_CENTER_X;
  const pondCz = V93_POND01_CENTER_Z;
  const pondHx = 19;
  const pondHz = 33;
  const t06X0 = V93_VR17E_EAST_EDGE_X;
  const t06X1 = t06X0 + 1.5;

  return (x: number, z: number): number => {
    if (
      includePlat &&
      x >= plat01Override.xRange[0] &&
      x <= plat01Override.xRange[1] &&
      z >= plat01Override.zRange[0] &&
      z <= plat01Override.zRange[1]
    ) {
      return plat01Override.elevationY;
    }

    let y = evaluateFrozenTerrainReferenceY(x, z, segments);

    // T06: Smooth transition band east of VR17E between north terrace and east valley
    if (z >= V93_UPPER_TERRACE_NORTH_Z && z <= V93_TERRACE_SLOPE_SOUTH_Z && x >= t06X0 && x <= t06X1) {
      const westY = evaluateFrozenTerrainReferenceY(t06X0 - 0.05, z, segments);
      const t = (x - t06X0) / 1.5;
      const s = t * t * (3 - 2 * t);
      y = westY * (1 - s);
    }

    // Sculpt dramatic soaring cloud peak massif north of V93_PAGODA_SLOPE_NORTH_Z rising up to Y=58m
    // while keeping surrounding flanks dramatically lower so clouds wrap the peak below eye level!
    if (z < V93_PAGODA_SLOPE_NORTH_Z) {
      const baseNorthY = y;
      // Sculpt dramatic soaring cloud peak massif rising up to Y=92m with a sheer cliff face for embedded monk rooms
      const dxp = x - V93_SUMMIT_CENTER_X;
      const dzp = z - V93_SUMMIT_CENTER_Z;
      const rPeak = Math.hypot(dxp * 0.96, dzp * 0.84);
      const summitCap = V93_SUMMIT_ELEVATION_Y - 0.22;
      const peakShape = Math.exp(-(rPeak * rPeak) / (76 * 76));
      const peakY = Math.max(baseNorthY, 5.5 + (summitCap - 5.5) * peakShape);

      // Gentle ridge shoulder supporting the curving 15-waypoint VR21 switchback trail without abrupt cliff walls
      const smoothedTrail = getSmoothedVr21Points(192);
      let bestDistSq = Infinity;
      let bestSegY = y;
      for (let i = 0; i < smoothedTrail.length - 1; i++) {
        const a = smoothedTrail[i];
        const b = smoothedTrail[i + 1];
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const abLenSq = abx * abx + abz * abz;
        const t =
          abLenSq > 1e-6
            ? Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / abLenSq))
            : 0;
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSegY = a.y + (b.y - a.y) * t;
        }
      }
      const bestDist = Math.sqrt(bestDistSq);

      const ridgeBlend = Math.min(1, (V93_PAGODA_SLOPE_NORTH_Z - z) / 22);
      const trailShoulder = Math.exp(-(bestDist * bestDist) / (26 * 26)) * ridgeBlend;
      const shoulderTarget = bestSegY - 1.1;

      let naturalPeak = Math.max(baseNorthY, peakY, baseNorthY * (1 - trailShoulder) + shoulderTarget * trailShoulder);

      // Subtle rocky mountain ridge undulation away from the flat summit deck and trail bed
      if (rPeak > 24 && bestDist > 14) {
        const und =
          Math.sin(x * 0.08 + z * 0.05) * 2.4 + Math.cos(x * 0.045 - z * 0.07) * 1.8;
        naturalPeak += und * Math.min(1, (rPeak - 24) / 30) * Math.min(1, (bestDist - 14) / 10);
      }

      // Fade north of V93_PAGODA_SLOPE_NORTH_Z smoothly so inflection stays glued at 5.686m
      const northFade = Math.min(1, (V93_PAGODA_SLOPE_NORTH_Z - z) / 12);
      y = baseNorthY * (1 - northFade) + naturalPeak * northFade;
      // Cap outer valley flanks gracefully so cloud sea @ Y=74..98m wraps dramatically around the 124m cliff peak
      if (rPeak > 82 && y > 68) {
        y = 68 + (y - 68) * 0.22;
      }

      // Carve a deep, clean mountain bed strictly BELOW the entire winding VR21 switchback trail
      // so zero coarse terrain triangles ever poke through or Z-fight against any curve!
      const strictlyInsideSummit =
        z < V93_SUMMIT_SOUTH_EDGE_Z - 1.2 &&
        Math.abs(x - V93_SUMMIT_CENTER_X) <= V93_SUMMIT_WIDTH_M * 0.5 + 0.5;
      if (
        !strictlyInsideSummit &&
        z >= V93_SUMMIT_SOUTH_EDGE_Z - 2.0 &&
        Math.abs(x) <= 36
      ) {
        if (bestDist < 19.0) {
          const rawT = Math.max(0, Math.min(1, (bestDist - 5.2) / (19.0 - 5.2)));
          const smoothW = 1 - rawT * rawT * (3 - 2 * rawT);
          const entryFade = Math.min(1, (V93_PAGODA_SLOPE_NORTH_Z - z) / 2.2);
          const w = smoothW * entryFade;
          const targetBedY = bestSegY - 1.25;
          y = y * (1 - w) + targetBedY * w;
        }
      }
      // Deep clean pocket directly beneath the straight stone arrival stair & extended landing (Z in [-270.8, -258.5], |X| <= 11)
      if (z <= V93_SUMMIT_SOUTH_EDGE_Z + 12.0 && z >= V93_SUMMIT_SOUTH_EDGE_Z - 1.5 && Math.abs(x) <= 11.0) {
        const axFade = 1 - Math.max(0, Math.min(1, (Math.abs(x) - 5.6) / 5.4));
        const stairT = Math.max(0, Math.min(1, (V93_SUMMIT_SOUTH_EDGE_Z + 12.0 - z) / 12.0));
        const stairY =
          V93_SUMMIT_STAIR_BOTTOM_Y +
          Math.min(1, Math.max(0, (V93_SUMMIT_SOUTH_EDGE_Z + 8.0 - z) / 8.0)) * 3.4;
        const pocketCap = stairY - 1.6;
        if (y > pocketCap) {
          const sW = axFade * (stairT * stairT * (3 - 2 * stairT));
          y = y * (1 - sW) + pocketCap * sW;
        }
      }
      // Crisp drop-off directly NORTH of PLAT01's sheer cliff wall (Z <= -298.5) down to the flat 山下 basin (5.72m)
      // so the embedded Cliffside Monk Rooms (`崖壁僧房`) carved into PLAT01's own north cliff face are fully clear!
      if (z < -296.5 && z > -360.0 && Math.abs(x) < 78) {
        const gx = 1 - Math.max(0, Math.min(1, (Math.abs(x) - 48) / 30));
        const gz = z > -300.0 ? (-296.5 - z) / 3.5 : z < -348.0 ? Math.max(0, (z - -360.0) / 12.0) : 1.0;
        const basinW = gx * (gz * gz * (3 - 2 * gz));
        const basinFloor = 5.72;
        if (y > basinFloor) {
          y = y * (1 - basinW) + basinFloor * basinW;
        }
      }
      // Low scenic eastern valley foothill corridor (`山下`) leading from Pagoda Forest (X=76, Z=-185, Y=5.3)
      // north to the Cliffside Monk Rooms mountain-foot entrance plaza (X=54, Z=-329, Y=6.0)!
      if (z <= -184 && z >= -348 && x >= 34 && x <= 106) {
        const pathT = Math.max(0, Math.min(1, (-184 - z) / 145));
        const pathCx = z > -245 ? 76 : z > -312 ? 76 - ((-245 - z) / 67) * 22 : 54;
        const dPath = Math.abs(x - pathCx);
        if (dPath < 22) {
          const pw = 1 - Math.max(0, Math.min(1, (dPath - 5.5) / 16.5));
          const smoothPw = pw * pw * (3 - 2 * pw);
          const northIn = Math.min(1, (-184 - z) / 6.0);
          const pathTargetY = 5.3 + pathT * 0.7;
          const blend = smoothPw * northIn;
          y = y * (1 - blend) + (pathTargetY - 0.18) * blend;
        }
      }
      // Flat mountain-foot entrance plaza basin right beneath PLAT01's sheer north cliff wall (X in [-48, 68], Z in [-348, -299])
      if (z <= -298.5 && z >= -348 && x >= -50 && x <= 70) {
        const pzFade = Math.min(1, (z - -348) / 4.5) * Math.min(1, (-298.5 - z) / 2.5);
        const pxFade = Math.min(1, (x - -50) / 10) * Math.min(1, (70 - x) / 10);
        const plazaW = Math.max(0, Math.min(1, pzFade * pxFade));
        y = y * (1 - plazaW) + 5.75 * plazaW;
      }
      // Deep excavated floor pocket strictly beneath `示范石窟 · 云栖禅房` (world X in [24..40], Z in [-306..-290])
      // — completely east of PLAT01 deck (X in [-18..+18]) — so ZERO dark green grass terrain slices through the room!
      if (x >= 23.0 && x <= 41.0 && z >= -307.0 && z <= -289.0) {
        const dxFade = Math.min(1, (x - 23.0) / 3.5) * Math.min(1, (41.0 - x) / 3.5);
        const dzFade = Math.min(1, (z - -307.0) / 2.5) * Math.min(1, (-289.0 - z) / 3.5);
        const caveW = Math.max(0, Math.min(1, dxFade * dzFade));
        const smoothCaveW = caveW * caveW * (3 - 2 * caveW);
        if (y > 5.65) {
          y = y * (1 - smoothCaveW) + 5.65 * smoothCaveW;
        }
      }
    }

    // Subtle VR15N south edge terrain skirt support (T03 / AP04: 0.1705m lift north of #24)
    if (x >= -13.5 && x <= 13.5 && z >= -146.25 && z <= -145.0) {
      const distSouth = z - -146.25;
      const t = Math.max(0, Math.min(1, distSouth / 1.25));
      const supportY = 3.082 * (1 - t) + y * t;
      if (supportY > y) y = supportY;
    }

    // Carve POND01 basin smoothly inside open water area
    if (includePond) {
      const dx = Math.abs(x - pondCx);
      const dz = Math.abs(z - pondCz);
      if (dx <= pondHx && dz <= pondHz) {
        const edgeDist = Math.min(pondHx - dx, pondHz - dz);
        const depthFactor = Math.min(1, edgeDist / 1.8);
        y = -1.2 * depthFactor;
      }
    }

    return y;
  };
}

/**
 * Loads the immutable frozen Phase 2 bundle, applies approved v9.2-errata-r1-20261219,
 * and layers the authorized V9.3 Expanded Masterplan overlay in memory without
 * touching any historical frozen file.
 */
export function loadV92ConstructionBundle(): V92ConstructionBundle {
  const frozen = loadFrozenBundleIsomorphic();
  const splitEastX = V93_VR17E_EAST_EDGE_X;
  const segments: V92TerrainSegment[] = [
    { name: "南门至三殿平坪（Z >= -42）", xRange: [-480, 480], zMin: V93_TERRACE_SLOPE_SOUTH_Z, zMax: 290, slopeZPct: 0, yAtZMax: 0, yAtZMin: 0 },
    { name: "东北莲池静修谷地（X >= VR17E）", xRange: [splitEastX, 480], zMin: V93_UPPER_TERRACE_NORTH_Z, zMax: V93_TERRACE_SLOPE_SOUTH_Z, slopeZPct: 0, yAtZMax: 0, yAtZMin: 0 },
    { name: "北上院台地南坡阶过渡带", xRange: [-480, splitEastX], zMin: V93_TERRACE_SLOPE_NORTH_Z, zMax: V93_TERRACE_SLOPE_SOUTH_Z, slopeZPct: 20.0, yAtZMax: 0, yAtZMin: 2.4 },
    { name: "北上院法堂藏经平台（扩展84m深）", xRange: [-480, splitEastX], zMin: V93_UPPER_TERRACE_NORTH_Z, zMax: V93_TERRACE_SLOPE_NORTH_Z, slopeZPct: 0, yAtZMax: 2.4, yAtZMin: 2.4 },
    { name: "后山塔林缓坡林带（6.20%基准坡率）", xRange: [-480, 480], zMin: V93_PAGODA_SLOPE_NORTH_Z, zMax: V93_UPPER_TERRACE_NORTH_Z, slopeZPct: 6.2, yAtZMax: 2.4, yAtZMin: 5.686 },
    { name: "高海拔陡坡云径山体", xRange: [-480, 480], zMin: -420, zMax: V93_PAGODA_SLOPE_NORTH_Z, slopeZPct: 12.266667, yAtZMax: 5.686, yAtZMin: 24.7 },
  ];
  const basePlat = frozen.masterBoundary.terrainModel.cloudSummitPlatformOverride;
  const plat01Override = {
    platformId: basePlat.platformId,
    xRange: [
      V93_SUMMIT_CENTER_X - V93_SUMMIT_WIDTH_M * 0.5,
      V93_SUMMIT_CENTER_X + V93_SUMMIT_WIDTH_M * 0.5,
    ] as [number, number],
    zRange: [
      V93_SUMMIT_CENTER_Z - V93_SUMMIT_DEPTH_M * 0.5,
      V93_SUMMIT_CENTER_Z + V93_SUMMIT_DEPTH_M * 0.5,
    ] as [number, number],
    elevationY: V93_SUMMIT_ELEVATION_Y,
  };

  const errataRoadsRaw = (
    roadsErrataJson as unknown as {
      errataMeta: { errataVersion: string };
      roads: V92ErrataRoadRecord[];
    }
  ).roads;
  const allRoads = applyV93RoadOverrides(errataRoadsRaw);
  const activeRoads = allRoads.filter(
    (r) => r.status !== "DEPRECATED_MERGED_TO_BYPASS" && r.generateMesh !== false,
  );
  const deprecatedRoads = allRoads.filter(
    (r) => r.status === "DEPRECATED_MERGED_TO_BYPASS" || r.generateMesh === false,
  );

  const entityPortals = (
    portalsErrataJson as unknown as {
      entityPortals: Record<string, V92EntityPortalOverlay>;
    }
  ).entityPortals;

  const entities = applyV93EntityOverrides(frozen.entities.entities);

  return {
    frozen,
    boundaryVertices: V93_BOUNDARY_VERTICES,
    terrainSegments: segments,
    plat01Override,
    entities,
    entityPortals,
    allRoads,
    activeRoads,
    deprecatedRoads,
    errataVersion: V93_MASTERPLAN_VERSION,
    getTerrainY: createV92TerrainHeightFn(segments, plat01Override, {
      includePondBasin: true,
      includePlat01: false,
    }),
    getRawTerrainYNoPondNoPlat: createV92TerrainHeightFn(
      segments,
      plat01Override,
      { includePondBasin: false, includePlat01: false },
    ),
  };
}

/**
 * Compute world-space footprint box (axis-aligned for 0/90/-90 deg buildings).
 */
export function getEntityWorldFootprint(entity: V92EntityRecord) {
  const isRotated90 = Math.abs(Math.abs(entity.rotYDeg) - 90) < 1;
  const bodyW = isRotated90 ? entity.bodySize.depth : entity.bodySize.width;
  const bodyD = isRotated90 ? entity.bodySize.width : entity.bodySize.depth;
  const st = entity.stylobate;
  const stW = st ? (isRotated90 ? st.depth : st.width) : bodyW;
  const stD = st ? (isRotated90 ? st.width : st.depth) : bodyD;
  const stH = st?.height ?? 0;
  const [ax, ay, az] = entity.anchor;
  return {
    cx: ax,
    cy: ay,
    cz: az,
    stTopY: ay + stH,
    stH,
    bodyMinX: ax - bodyW / 2,
    bodyMaxX: ax + bodyW / 2,
    bodyMinZ: az - bodyD / 2,
    bodyMaxZ: az + bodyD / 2,
    stMinX: ax - stW / 2,
    stMaxX: ax + stW / 2,
    stMinZ: az - stD / 2,
    stMaxZ: az + stD / 2,
    bodyW,
    bodyD,
    stW,
    stD,
  };
}
