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
      // Sculpted peak Gaussian massif centered at (V93_SUMMIT_CENTER_X, V93_SUMMIT_CENTER_Z)
      // Slightly broadened summit cap ensures seamless ground contact up to Z=-224.0 (Y=58.0)!
      const dxp = x - V93_SUMMIT_CENTER_X;
      const dzp = z - V93_SUMMIT_CENTER_Z;
      const rPeak = Math.hypot(dxp * 1.08, dzp * 0.88);
      const summitCap = V93_SUMMIT_ELEVATION_Y - 0.14;
      const peakShape = Math.exp(-(rPeak * rPeak) / (60 * 60));
      const peakY = Math.max(baseNorthY, 5.5 + (summitCap - 5.5) * peakShape);

      // Gentle ridge shoulder supporting the curving VR21 switchback trail without cliff walls
      const smoothedTrail = getSmoothedVr21Points();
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
      const trailShoulder = Math.exp(-(bestDist * bestDist) / (28 * 28)) * ridgeBlend;
      const shoulderTarget = bestSegY - 0.28;

      let naturalPeak = Math.max(baseNorthY, peakY, baseNorthY * (1 - trailShoulder) + shoulderTarget * trailShoulder);

      // Subtle rocky mountain ridge undulation away from the flat summit deck and trail bed
      if (rPeak > 20 && bestDist > 12) {
        const und =
          Math.sin(x * 0.08 + z * 0.05) * 1.9 + Math.cos(x * 0.045 - z * 0.07) * 1.4;
        naturalPeak += und * Math.min(1, (rPeak - 20) / 30) * Math.min(1, (bestDist - 12) / 10);
      }

      // Fade north of V93_PAGODA_SLOPE_NORTH_Z smoothly so inflection stays glued at 5.686m
      const northFade = Math.min(1, (V93_PAGODA_SLOPE_NORTH_Z - z) / 12);
      y = baseNorthY * (1 - northFade) + naturalPeak * northFade;
      // Cap outer valley flanks gracefully so cloud sea @ Y=34..45m frames distant ridges dramatically
      if (rPeak > 68 && y > 34) {
        y = 34 + (y - 34) * 0.25;
      }

      // Carve a smooth natural mountain bed flush underneath the FULL winding VR21 switchback trail
      // INCLUDING cleanly meeting the PLAT01 south threshold at Y=58.0!
      const strictlyInsideSummit =
        z < V93_SUMMIT_SOUTH_EDGE_Z - 1.2 &&
        Math.abs(x - V93_SUMMIT_CENTER_X) <= V93_SUMMIT_WIDTH_M * 0.5 + 0.5;
      if (
        !strictlyInsideSummit &&
        z >= V93_SUMMIT_SOUTH_EDGE_Z - 2.0 &&
        Math.abs(x) <= 34
      ) {
        if (bestDist < 13.0) {
          const rawT = Math.max(0, Math.min(1, (bestDist - 2.5) / (13.0 - 2.5)));
          const smoothW = 1 - rawT * rawT * (3 - 2 * rawT);
          const entryFade = Math.min(1, (V93_PAGODA_SLOPE_NORTH_Z - z) / 2.2);
          const w = smoothW * entryFade;
          const targetBedY = bestSegY - 0.14;
          y = y * (1 - w) + targetBedY * w;
        }
      }
      // Guarantee smooth abutment directly beneath PLAT01 south entrance pad (Z=[-226..-224], X=[-18..+18])
      if (z <= V93_SUMMIT_SOUTH_EDGE_Z + 0.4 && z >= V93_SUMMIT_SOUTH_EDGE_Z - 4.0 && Math.abs(x) <= V93_SUMMIT_WIDTH_M * 0.5 + 2.0) {
        const edgeMix = Math.max(0, Math.min(1, (Math.abs(x) - 16.0) / 4.0));
        const zMix = Math.max(0, Math.min(1, (V93_SUMMIT_SOUTH_EDGE_Z + 0.4 - z) / 2.4));
        const supportW = (1 - edgeMix) * zMix;
        const targetCap = V93_SUMMIT_ELEVATION_Y - 0.16;
        if (y < targetCap) {
          y = y * (1 - supportW) + targetCap * supportW;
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
    { name: "南门至三殿平坪（Z >= -42）", xRange: [-380, 380], zMin: V93_TERRACE_SLOPE_SOUTH_Z, zMax: 280, slopeZPct: 0, yAtZMax: 0, yAtZMin: 0 },
    { name: "东北莲池静修谷地（X >= VR17E）", xRange: [splitEastX, 380], zMin: V93_UPPER_TERRACE_NORTH_Z, zMax: V93_TERRACE_SLOPE_SOUTH_Z, slopeZPct: 0, yAtZMax: 0, yAtZMin: 0 },
    { name: "北上院台地南坡阶过渡带", xRange: [-380, splitEastX], zMin: V93_TERRACE_SLOPE_NORTH_Z, zMax: V93_TERRACE_SLOPE_SOUTH_Z, slopeZPct: 20.0, yAtZMax: 0, yAtZMin: 2.4 },
    { name: "北上院法堂藏经平台（扩展84m深）", xRange: [-380, splitEastX], zMin: V93_UPPER_TERRACE_NORTH_Z, zMax: V93_TERRACE_SLOPE_NORTH_Z, slopeZPct: 0, yAtZMax: 2.4, yAtZMin: 2.4 },
    { name: "后山塔林缓坡林带（6.20%基准坡率）", xRange: [-380, 380], zMin: V93_PAGODA_SLOPE_NORTH_Z, zMax: V93_UPPER_TERRACE_NORTH_Z, slopeZPct: 6.2, yAtZMax: 2.4, yAtZMin: 5.686 },
    { name: "高海拔陡坡云径山体", xRange: [-380, 380], zMin: -390, zMax: V93_PAGODA_SLOPE_NORTH_Z, slopeZPct: 12.266667, yAtZMax: 5.686, yAtZMin: 24.7 },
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
