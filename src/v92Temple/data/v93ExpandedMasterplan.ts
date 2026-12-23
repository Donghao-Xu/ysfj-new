import type { V92BoundaryVertex, V92EntityRecord } from "../types/v92Types";
import type { V92ErrataRoadRecord } from "./errataDataLoader";

/**
 * V9.3 Expanded Masterplan Overlay (`V92-EXPANDED-MASTERPLAN-AND-ARCHITECTURAL-PROPORTION-REVISION`)
 *
 * Authorized independent revision layered IN MEMORY over immutable V9.2 frozen files
 * and v9.2-errata-r1-20261219. Old frozen files are NEVER overwritten or deleted.
 *
 * V9.4 Site-Wide Spacing Expansion:
 * - Every hall keeps its full monumental footprint while expanding ALL inter-hall eave gaps
 *   across the entire temple to ~16m–46m+ with wide, straight, unobstructed avenues.
 * - Upper north terrace (Y=2.4m) deepened in memory from 43m -> 84m (Z in [-138, -54]) so
 *   #03 <-> #18 (22.9m), #18 <-> #19 (20.4m), and #19 <-> #24 (19.5m) breathe generously.
 * - Side courtyard avenues shifted out (VR10/VR12 @ ±55m, VR11 @ ±78m, VR16W/VR17E @ ±132m)
 *   and flanking halls (#04/#05 @ ±86m, #14/#15 @ ±54m, #12/#13 @ ±102m) spread widely.
 */

export const V93_MASTERPLAN_VERSION = "V9.4-Spacious-Masterplan-20261223";

export const V93_EAST_SHIFT_M = 80; // East pond & retreat wing cleanly east of VR17E @ +132m
export const V93_NORTH_SHIFT_M = -46; // Upper north terrace deepened -46m -> Pagoda forest & VR21 shift north -46m
export const V93_AXIS_SIDE_ROAD_X = 55.0; // VR10/VR12 N-S avenues flanking #03 (eX=±28.9) & #04/#05 (burner @ ±66.2)
export const V93_COURTYARD_AVENUE_X = 78.0; // VR11 N-S avenues dead-center between ±54 & ±102 halls
export const V93_VR17E_X = 132.0;
export const V93_VR17E_HALF_W = 2.75; // 5.5m wide fire lane => [129.25, 134.75]
export const V93_VR17E_EAST_EDGE_X = V93_VR17E_X + V93_VR17E_HALF_W; // 134.75
export const V93_VR16W_X = -132.0;

export const V93_POND01_CENTER_X = 105 + V93_EAST_SHIFT_M; // 185.0
export const V93_POND01_CENTER_Z = -52;

// Upper terrace & Pagoda slope boundaries (in-memory overlay aligned with V93_NORTH_SHIFT_M)
export const V93_TERRACE_SLOPE_SOUTH_Z = -42.0;
export const V93_TERRACE_SLOPE_NORTH_Z = -54.0; // gentle 12m slope 0 -> 2.4m (20%)
export const V93_UPPER_TERRACE_NORTH_Z = -138.0; // flat Y=2.4m terrace Z in [-138, -54] (84m deep!)
export const V93_PAGODA_SLOPE_NORTH_Z = -191.0; // exact 53m slope 2.4 -> 5.686m (6.2%)

// Key South & Central Z anchors referenced by road/terrain/building/UI builders
export const V93_GATE39_Z = 214.0;
export const V93_HALL01_Z = 164.0; // stylo [155.0, 173.0]
export const V93_WALL38_Z = 136.0; // forecourt screen wall
export const V93_HALL02_Z = 95.0; // stylo [84.0, 106.0]
export const V93_HALL18_Z = -70.8; // Y=2.4m
export const V93_HALL19_Z = -110.9; // Y=2.4m
export const V93_GATE24_Z = -97.0 + V93_NORTH_SHIFT_M; // -143.0 (Y=2.71m)
export const V93_HALL32_X = 54.0;
export const V93_HALL32_Z = 200.0; // door west at X=51.0, Z=202.0; VR02-REST ends at X=50.3, Z=202.0

/**
 * Soaring Cloud Peak Summit (`云海观景台`) & Winding Ancient Trail (`通天云径`) specs.
 */
export const V93_SUMMIT_CENTER_X = 0;
export const V93_SUMMIT_CENTER_Z = -238 + V93_NORTH_SHIFT_M; // -284
export const V93_SUMMIT_ELEVATION_Y = 58.0;
export const V93_SUMMIT_WIDTH_M = 36.0;
export const V93_SUMMIT_DEPTH_M = 28.0;
export const V93_SUMMIT_SOUTH_EDGE_Z = V93_SUMMIT_CENTER_Z + V93_SUMMIT_DEPTH_M * 0.5; // -270.0
export const V93_SUMMIT_TREELINE_MAX_Y = 36.0;
export const V93_SUMMIT_CLEAR_RADIUS_M = 38.0;

/**
 * Natural winding ancient mountain switchback trail (`通天云径`), shifted north by V93_NORTH_SHIFT_M:
 */
export const V93_VR21_WAYPOINTS: Array<{
  pos: [number, number, number];
  kind: "trail" | "steps";
  steps?: number;
  widthM: number;
}> = [
  { pos: [0.0, 5.686, -145.9 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.4 },
  { pos: [-10.5, 9.8, -153.0 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.3 },
  { pos: [-18.5, 14.2, -160.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.2 },
  { pos: [-10.0, 19.6, -168.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.2 },
  { pos: [8.5, 25.4, -176.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.2 },
  { pos: [18.5, 31.2, -184.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.1 },
  { pos: [10.0, 36.8, -192.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.1 },
  { pos: [-9.0, 42.6, -200.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.1 },
  { pos: [-16.0, 48.0, -208.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.1 },
  { pos: [-6.0, 53.2, -216.5 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.2 },
  { pos: [0.0, 58.0, -224.0 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.4 },
];

export interface V93SmoothedTrailPoint {
  x: number;
  y: number;
  z: number;
  widthM: number;
  s: number;
}

let cachedSmoothedVr21: V93SmoothedTrailPoint[] | null = null;

export function getSmoothedVr21Points(samples = 72): readonly V93SmoothedTrailPoint[] {
  if (samples === 72 && cachedSmoothedVr21) return cachedSmoothedVr21;

  const ctrl = V93_VR21_WAYPOINTS;
  const n = ctrl.length;
  const catmull1D = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  };

  const raw: Array<{ x: number; z: number; widthM: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const u = (i / samples) * (n - 1);
    const seg = Math.min(n - 2, Math.floor(u));
    const t = u - seg;
    const i0 = Math.max(0, seg - 1);
    const i1 = seg;
    const i2 = seg + 1;
    const i3 = Math.min(n - 1, seg + 2);
    const x = catmull1D(ctrl[i0].pos[0], ctrl[i1].pos[0], ctrl[i2].pos[0], ctrl[i3].pos[0], t);
    const z = catmull1D(ctrl[i0].pos[2], ctrl[i1].pos[2], ctrl[i2].pos[2], ctrl[i3].pos[2], t);
    const widthM = ctrl[i1].widthM + (ctrl[i2].widthM - ctrl[i1].widthM) * t;
    raw.push({ x, z, widthM });
  }
  raw[0].x = ctrl[0].pos[0];
  raw[0].z = ctrl[0].pos[2];
  raw[raw.length - 1].x = ctrl[n - 1].pos[0];
  raw[raw.length - 1].z = ctrl[n - 1].pos[2];

  const arcLen: number[] = [0];
  for (let i = 1; i < raw.length; i++) {
    arcLen.push(arcLen[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z));
  }
  const totalLen = Math.max(1e-4, arcLen[arcLen.length - 1]);
  const startY = ctrl[0].pos[1];
  const endY = ctrl[n - 1].pos[1];

  const easeProfile = (u: number) => {
    const gentle = u * u * (3 - 2 * u);
    return u * 0.78 + gentle * 0.22;
  };

  const out: V93SmoothedTrailPoint[] = raw.map((pt, i) => {
    const u = arcLen[i] / totalLen;
    return {
      x: pt.x,
      y: startY + (endY - startY) * easeProfile(u),
      z: pt.z,
      widthM: pt.widthM,
      s: arcLen[i],
    };
  });
  out[0].y = startY;
  out[out.length - 1].y = endY;

  if (samples === 72) cachedSmoothedVr21 = out;
  return out;
}

export interface V93ExtraPagodaSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  height: number;
  tiers: number;
  style: "octagonal" | "square-tang" | "stupa";
  tone: "stone" | "ochre" | "warm";
}

/**
 * 8 additional organically clustered closed monumental pagodas spread wider across the north Pagoda Forest
 * alongside #25 (7-tier main), #26 (5-tier east), #37 (5-tier west) => 11 varied pagodas total!
 */
export const V93_EXTRA_PAGODAS: readonly V93ExtraPagodaSpec[] = [
  { id: "PG_E1", name: "灵岩砖塔", x: 24.0, z: -162.0, width: 4.8, height: 15.2, tiers: 5, style: "square-tang", tone: "ochre" },
  { id: "PG_W1", name: "静月石塔", x: -24.5, z: -163.5, width: 4.6, height: 13.8, tiers: 5, style: "octagonal", tone: "stone" },
  { id: "PG_E2", name: "慈云覆钵塔", x: 56.5, z: -175.5, width: 5.2, height: 11.4, tiers: 3, style: "stupa", tone: "warm" },
  { id: "PG_W2", name: "妙法覆钵塔", x: -56.5, z: -174.0, width: 5.0, height: 10.6, tiers: 3, style: "stupa", tone: "warm" },
  { id: "PG_NE", name: "普慧七级塔", x: 30.5, z: -183.5, width: 5.6, height: 21.0, tiers: 7, style: "octagonal", tone: "ochre" },
  { id: "PG_NW", name: "清凉五级塔", x: -30.5, z: -184.0, width: 5.1, height: 16.5, tiers: 5, style: "square-tang", tone: "stone" },
  { id: "PG_E3", name: "松涛小塔", x: 70.5, z: -160.5, width: 3.8, height: 9.2, tiers: 3, style: "octagonal", tone: "stone" },
  { id: "PG_W3", name: "竹韵小塔", x: -71.5, z: -161.5, width: 4.0, height: 9.8, tiers: 3, style: "square-tang", tone: "ochre" },
];

export const V93_MAIN_HALL_03_SPEC = {
  bodyW: 52.0,
  bodyD: 30.0,
  bodyCZ: -1.6,
  styloW: 56.0,
  styloD: 34.4,
  styloCZ: -0.9,
  stH: 1.8,
  wallH: 14.6,
  roofH: 10.6,
  eaveOverhang: 2.9,
  mainDoorW: 7.6,
  mainDoorH: 6.8,
  sideDoorW: 4.8,
  sideDoorH: 5.8,
  sideDoorCX: 13.8,
  stairW: 18.4,
} as const;

export const V93_CAPACITY_AUDIT = {
  oldBaselineAreaSqm: 140000,
  dailyTargetVisitors: 3000,
  peakFestivalVisitors: 5000,
  coreOutdoorPlazasSqm: 14800,
  majorHallsNetIndoorSqm: 4450,
  westLivingCourtyardSqm: 7400,
  eastRetreatCourtyardSqm: 8600,
  notes: "V9.4 site-wide expansion separates every hall by >=16–46m eave-to-eave with straight 4–5.8m stone avenues and generous courtyards.",
} as const;

export const V93_BOUNDARY_VERTICES: V92BoundaryVertex[] = [
  { id: "B01", x: -115, z: -372 },
  { id: "B02", x: 115, z: -372 },
  { id: "B03", x: 152, z: -286 },
  { id: "B04", x: 214, z: -214 },
  { id: "B05", x: 286, z: -158 },
  { id: "B06", x: 298, z: -92 },
  { id: "B07", x: 312, z: -10 },
  { id: "B08", x: 298, z: 80 },
  { id: "B09", x: 284, z: 146 },
  { id: "B10", x: 176, z: 170 },
  { id: "B11", x: 158, z: 254 },
  { id: "B12", x: -158, z: 254 },
  { id: "B13", x: -168, z: 170 },
  { id: "B14", x: -340, z: 142 },
  { id: "B15", x: -278, z: 58 },
  { id: "B16", x: -336, z: -22 },
  { id: "B17", x: -278, z: -108 },
  { id: "B18", x: -302, z: -188 },
  { id: "B19", x: -176, z: -268 },
  { id: "B20", x: -146, z: -318 },
];

export function computePolygonAreaSqm(verts: V92BoundaryVertex[]): number {
  let sum = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) * 0.5;
}

interface EntityOverride {
  anchor?: [number, number, number];
  rotYDeg?: number;
  bodySize?: { width: number; depth: number; height: number };
  stylobate?: { width: number; depth: number; height: number };
  eaveOverhangM?: number;
}

const ENTITY_OVERRIDES: Record<string, EntityOverride> = {
  // === Central Axis (Generous N-S Spacing!) ===
  "#39": { anchor: [0, 0, V93_GATE39_Z] },
  "#01": {
    anchor: [0, 0, V93_HALL01_Z],
    bodySize: { width: 40.0, depth: 16.0, height: 14.8 },
    stylobate: { width: 44.0, depth: 18.0, height: 1.2 },
    eaveOverhangM: 2.2,
  },
  "#38": { anchor: [0, 0, V93_WALL38_Z] },
  "#02": {
    anchor: [0, 0, V93_HALL02_Z],
    bodySize: { width: 34.0, depth: 19.0, height: 14.2 },
    stylobate: { width: 38.0, depth: 22.0, height: 1.0 },
    eaveOverhangM: 2.0,
  },
  "#03": {
    bodySize: {
      width: V93_MAIN_HALL_03_SPEC.bodyW,
      depth: V93_MAIN_HALL_03_SPEC.bodyD,
      height:
        V93_MAIN_HALL_03_SPEC.stH +
        V93_MAIN_HALL_03_SPEC.wallH +
        V93_MAIN_HALL_03_SPEC.roofH,
    },
    stylobate: {
      width: V93_MAIN_HALL_03_SPEC.styloW,
      depth: V93_MAIN_HALL_03_SPEC.styloD,
      height: V93_MAIN_HALL_03_SPEC.stH,
    },
    eaveOverhangM: V93_MAIN_HALL_03_SPEC.eaveOverhang,
  },
  "#18": {
    anchor: [0, 2.4, V93_HALL18_Z],
    bodySize: { width: 36.0, depth: 16.5, height: 19.2 },
    stylobate: { width: 40.0, depth: 19.0, height: 0.9 },
    eaveOverhangM: 1.8,
  },
  "#19": {
    anchor: [0, 2.4, V93_HALL19_Z],
    bodySize: { width: 38.0, depth: 15.6, height: 21.88 },
    stylobate: { width: 42.0, depth: 18.0, height: 1.0 },
    eaveOverhangM: 1.9,
  },
  "#24": { anchor: [0, 2.71, V93_GATE24_Z] },
  "#25": { anchor: [0, 4.38, -124.0 + V93_NORTH_SHIFT_M] },

  // === Flanking Main Halls (#04/#05) — 46.5m clear X-gap from #03! ===
  "#04": {
    anchor: [86.0, 0, -16.0],
    bodySize: { width: 32.0, depth: 18.0, height: 18.7 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },
  "#05": {
    anchor: [-86.0, 0, -16.0],
    bodySize: { width: 32.0, depth: 18.0, height: 17.5 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },

  // === Middle & Forecourt Courtyard Halls (Wide E-W & N-S Avenues!) ===
  "#06": {
    anchor: [-54.0, 0, 78.0],
    bodySize: { width: 23.0, depth: 14.5, height: 14.2 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#07": {
    anchor: [54.0, 0, 78.0],
    bodySize: { width: 23.0, depth: 14.5, height: 14.2 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#08": {
    anchor: [-102.0, 0, 78.0],
    bodySize: { width: 21.0, depth: 13.5, height: 15.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#09": {
    anchor: [102.0, 0, 78.0],
    bodySize: { width: 21.0, depth: 13.5, height: 15.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#10": { anchor: [-78.0, 0, 134.0] },
  "#11": { anchor: [78.0, 0, 134.0] },
  "#12": {
    anchor: [-102.0, 0, 30.0],
    bodySize: { width: 19.0, depth: 12.5, height: 13.2 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#13": {
    anchor: [102.0, 0, 30.0],
    bodySize: { width: 19.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#14": {
    anchor: [-54.0, 0, 30.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#15": {
    anchor: [54.0, 0, 30.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },

  // === Western Bamboo Living Courtyard (west of VR16W @ -132m!) ===
  "#16": {
    anchor: [-178.0, 0, -24.0],
    rotYDeg: 90,
    bodySize: { width: 25.0, depth: 16.5, height: 12.4 },
    stylobate: { width: 28.0, depth: 19.4, height: 0.65 },
    eaveOverhangM: 1.3,
  },
  "#17": {
    anchor: [-178.0, 0, 28.0],
    rotYDeg: 90,
    bodySize: { width: 20.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 22.4, depth: 14.9, height: 0.55 },
    eaveOverhangM: 1.2,
  },
  "#20": {
    anchor: [92.0, 2.4, -68.0],
    bodySize: { width: 20.0, depth: 13.5, height: 11.2 },
    stylobate: { width: 22.6, depth: 16.0, height: 0.6 },
    eaveOverhangM: 1.2,
  },
  "#21": {
    anchor: [92.0, 2.4, -112.0],
    bodySize: { width: 17.0, depth: 12.5, height: 10.6 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.6 },
    eaveOverhangM: 1.15,
  },
  "#22": {
    anchor: [-222.0, 0, -24.0],
    rotYDeg: 90,
    bodySize: { width: 17.0, depth: 12.5, height: 9.8 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.5 },
    eaveOverhangM: 1.15,
  },

  // === South & North Ancillary Landmarks ===
  "#30": { anchor: [34.0, 0, 192.0] },
  "#31": { anchor: [-34.0, 0, 192.0] },
  "#32": {
    anchor: [V93_HALL32_X, 0, V93_HALL32_Z],
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.3 },
    eaveOverhangM: 0.95,
  },
  "#33": {
    anchor: [-178.0, 0, 68.0],
    rotYDeg: 90,
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.35 },
    eaveOverhangM: 0.95,
  },
  "#40": { anchor: [42.0, 0, 148.0] },
  "#41": { anchor: [-42.0, 0, 148.0] },

  // === Pagoda Forest Flanks (shifted north -46m and spread wider!) ===
  "#26": { anchor: [40.0, 4.38, -124.0 + V93_NORTH_SHIFT_M] },
  "#27": { anchor: [78.0, 5.13, -138.0 + V93_NORTH_SHIFT_M] },
  "#36": { anchor: [-78.0, 5.13, -138.0 + V93_NORTH_SHIFT_M] },
  "#37": { anchor: [-40.0, 4.38, -124.0 + V93_NORTH_SHIFT_M] },
  "#42": {
    anchor: [62.0, 3.27, -110.0 + V93_NORTH_SHIFT_M],
    bodySize: { width: 7.0, depth: 5.5, height: 6.2 },
    stylobate: { width: 8.4, depth: 6.9, height: 0.4 },
    eaveOverhangM: 1.0,
  },

  // === Soaring Cloud Peak Viewing Sanctuary (`PLAT01` @ Y=58.0m) ===
  "PLAT01": {
    anchor: [V93_SUMMIT_CENTER_X, V93_SUMMIT_ELEVATION_Y, V93_SUMMIT_CENTER_Z],
    bodySize: { width: V93_SUMMIT_WIDTH_M, depth: V93_SUMMIT_DEPTH_M, height: 2.4 },
    stylobate: { width: V93_SUMMIT_WIDTH_M, depth: V93_SUMMIT_DEPTH_M, height: 2.4 },
  },
  "#29": {
    anchor: [V93_SUMMIT_CENTER_X, V93_SUMMIT_ELEVATION_Y, V93_SUMMIT_CENTER_Z],
  },

  // === East Retreat Courtyard & Lotus Pond (+80m East Shift; generous spacing around #28M!) ===
  "POND01": { anchor: [V93_POND01_CENTER_X, 0, V93_POND01_CENTER_Z] },
  "#23": {
    anchor: [76 + V93_EAST_SHIFT_M, 0, -52.0],
    bodySize: { width: 15.0, depth: 9.0, height: 9.0 },
    stylobate: { width: 17.4, depth: 11.4, height: 0.45 },
    eaveOverhangM: 1.25,
  },
  "#34": {
    anchor: [138 + V93_EAST_SHIFT_M, 0, -24.0],
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.35 },
    eaveOverhangM: 0.95,
  },
  "#35": {
    anchor: [138 + V93_EAST_SHIFT_M, 0, -56.0],
    bodySize: { width: 15.0, depth: 10.5, height: 8.6 },
    stylobate: { width: 17.4, depth: 12.9, height: 0.45 },
    eaveOverhangM: 1.15,
  },
  "#28M": {
    anchor: [84 + V93_EAST_SHIFT_M, 0, 44.0],
    bodySize: { width: 40.0, depth: 22.0, height: 15.4 },
    stylobate: { width: 43.2, depth: 25.2, height: 0.8 },
    eaveOverhangM: 1.75,
  },
  "#28S01": { anchor: [76 + V93_EAST_SHIFT_M, 0, -8.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S02": { anchor: [76 + V93_EAST_SHIFT_M, 0, 92.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S03": { anchor: [126 + V93_EAST_SHIFT_M, 0, -8.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S04": { anchor: [126 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S05": { anchor: [126 + V93_EAST_SHIFT_M, 0, 56.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S06": { anchor: [126 + V93_EAST_SHIFT_M, 0, 92.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S07": { anchor: [160 + V93_EAST_SHIFT_M, 0, -8.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S08": { anchor: [160 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S09": { anchor: [160 + V93_EAST_SHIFT_M, 0, 56.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S10": { anchor: [160 + V93_EAST_SHIFT_M, 0, 92.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
};

export function applyV93EntityOverrides(base: V92EntityRecord[]): V92EntityRecord[] {
  return base.map((e) => {
    const ov = ENTITY_OVERRIDES[e.id];
    if (!ov) return e;
    return {
      ...e,
      anchor: ov.anchor ?? e.anchor,
      rotYDeg: ov.rotYDeg ?? e.rotYDeg,
      bodySize: ov.bodySize ?? e.bodySize,
      stylobate: ov.stylobate ?? e.stylobate,
      eaveOverhangM: ov.eaveOverhangM ?? e.eaveOverhangM,
    };
  });
}

const sx = V93_AXIS_SIDE_ROAD_X; // 55.0
const ax = V93_COURTYARD_AVENUE_X; // 78.0
const ns = V93_NORTH_SHIFT_M; // -46
const ex = V93_EAST_SHIFT_M; // 80

const ROAD_WAYPOINT_OVERRIDES: Record<string, { waypoints: [number, number, number][]; widthM?: number }> = {
  // South imperial axis & forecourt spurs
  "VR01": { widthM: 6.0, waypoints: [[0, 0, 236], [0, 0, 214], [0, 0, 196]] },
  "VR02": { widthM: 8.0, waypoints: [[0, 0, 196], [0, 0, 173]] },
  "VR02-W": { waypoints: [[0, 0, 196], [-30.0, 0, 192]] },
  "VR02-E": { waypoints: [[0, 0, 196], [30.0, 0, 192]] },
  "VR02-REST": { waypoints: [[18, 0, 202], [50.3, 0, 202]] },
  "VR04": { widthM: 5.4, waypoints: [[0, 0, 155.0], [0, 0, 137.3]] },
  "VR05-W": { widthM: 3.4, waypoints: [[0, 0, 137.3], [-14.8, 0, 137.3], [-14.8, 0, 134.7], [0, 0, 134.7]] },
  "VR05-E": { widthM: 3.4, waypoints: [[0, 0, 137.3], [14.8, 0, 137.3], [14.8, 0, 134.7], [0, 0, 134.7]] },

  // Bell/Drum plaza cross routes (aligned to #10/#11 @ ±78, 134!)
  "VR06-W": { widthM: 4.4, waypoints: [[0, 0, 134.7], [-28, 0, 134], [-58, 0, 134], [-69.5, 0, 134]] },
  "VR06-E": { widthM: 4.4, waypoints: [[0, 0, 134.7], [28, 0, 134], [58, 0, 134], [69.5, 0, 134]] },
  "VR07": { widthM: 5.0, waypoints: [[0, 0, 134.7], [0, 0, 106.0]] },
  "VR08": { widthM: 6.4, waypoints: [[0, 0, 84.0], [0, 0, 32.0], [0, 0, -2.0]] },

  // Middle courtyard east-west avenue (centered dead-between Z=30 & Z=78!)
  "VR09-W": { widthM: 4.6, waypoints: [[0, 0, 54.0], [-ax, 0, 54.0]] },
  "VR09-E": { widthM: 4.6, waypoints: [[0, 0, 54.0], [ax, 0, 54.0]] },

  // #03 Forecourt (VR10) & North Processional (VR12) flanking #03 & ±86m #04/#05!
  "VR10-W": { widthM: 4.6, waypoints: [[0, 0, -0.5], [-sx, 0, -0.5], [-sx, 0, -16.0]] },
  "VR10-E": { widthM: 4.6, waypoints: [[0, 0, -0.5], [sx, 0, -0.5], [sx, 0, -16.0]] },
  "VR12-W": { widthM: 4.4, waypoints: [[-sx, 0, -16.0], [-sx, 0, -43.5], [0, 0, -43.5]] },
  "VR12-E": { widthM: 4.4, waypoints: [[sx, 0, -16.0], [sx, 0, -43.5], [0, 0, -43.5]] },

  // Straight north-south side courtyard avenues (X=±78m dead-center between ±54 & ±102 halls!)
  "VR11-W1": { widthM: 4.2, waypoints: [[-69.5, 0, 134], [-ax, 0, 108], [-ax, 0, 78], [-ax, 0, 54.0]] },
  "VR11-W2": { widthM: 4.2, waypoints: [[-ax, 0, 54.0], [-ax, 0, 30], [-ax, 0, 7], [-sx, 0, 7], [-sx, 0, -16.0]] },
  "VR11-E1": { widthM: 4.2, waypoints: [[69.5, 0, 134], [ax, 0, 108], [ax, 0, 78], [ax, 0, 54.0]] },
  "VR11-E2": { widthM: 4.2, waypoints: [[ax, 0, 54.0], [ax, 0, 30], [ax, 0, 7], [sx, 0, 7], [sx, 0, -16.0]] },
  "VR11-RESTW": { widthM: 3.6, waypoints: [[V93_VR16W_X, 0, 68.0], [-156.0, 0, 68.0], [-173.4, 0, 68.0]] },

  // Upper terrace links (clear of widened #18 @ -70.8 & #19 @ -110.9, flush with #24 @ -138.8!)
  "VR13": { widthM: 5.8, waypoints: [[0, 0, -43.5], [0, 0, -45.5], [0, 2.4, -55.5]] },
  "VR14-W": { widthM: 3.2, waypoints: [[0, 2.4, -55.5], [-38, 2.4, -55.5], [-38, 2.4, -89.0], [-38, 2.4, -138.8], [0, 2.4, -138.8]] },
  "VR14-E": { widthM: 3.2, waypoints: [[0, 2.4, -55.5], [38, 2.4, -55.5], [38, 2.4, -89.0], [38, 2.4, -138.8], [0, 2.4, -138.8]] },
  "VR15N": { widthM: 5.5, waypoints: [[V93_VR16W_X, 2.71, V93_GATE24_Z], [-24, 2.71, V93_GATE24_Z], [24, 2.71, V93_GATE24_Z], [V93_VR17E_X, 2.71, V93_GATE24_Z]] },

  // Expanded East & West Fire Lanes (`VR16W` @ -132, `VR17E` @ +132)
  "VR16W": {
    widthM: 5.5,
    waypoints: [
      [-28.8, 0, 196],
      [-28.8, 0, 205],
      [V93_VR16W_X, 0, 205],
      [V93_VR16W_X, 0, -12],
      [V93_VR16W_X, 1.4, -50],
      [V93_VR16W_X, 2.4, -138],
      [-24, 2.71, V93_GATE24_Z],
    ],
  },
  "VR17E": {
    widthM: 5.5,
    waypoints: [
      [18, 0, 196],
      [18, 0, 210],
      [V93_VR17E_X, 0, 210],
      [V93_VR17E_X, 0, -29],
      [V93_VR17E_X, 0, -32],
      [V93_VR17E_X, 2.4, -76],
      [V93_VR17E_X, 2.4, -138],
      [24, 2.71, V93_GATE24_Z],
    ],
  },

  // East Pond & Retreat Courtyard (+80m East Shift)
  "VR18-POND": {
    waypoints: [
      [sx, 0, -16],
      [sx, 0, -36.5],
      [68 + ex, 0, -36.5],
      [68 + ex, 0, -52],
      [68 + ex, 0, -89.5],
    ],
  },
  "VR18-TEA": {
    waypoints: [
      [68 + ex, 0, -89.5],
      [129 + ex, 0, -89.5],
      [129 + ex, 0, -56],
      [129 + ex, 0, -24],
      [134 + ex, 0, -24],
    ],
  },
  "VR16-MAIN": {
    widthM: 4.2,
    waypoints: [
      [ax, 0, 54.0],
      [68 + ex, 0, 54.0],
      [68 + ex, 0, 44],
      [72 + ex, 0, 44],
    ],
  },
  "VR16-COURTYARD": { waypoints: [[112 + ex, 0, 10], [112 + ex, 0, 74]] },
  "VR16-B15": { waypoints: [[72 + ex, 0, 44], [68 + ex, 0, 12], [76 + ex, 0, 2], [112 + ex, 0, 10]] },
  "VR16-B16": { waypoints: [[72 + ex, 0, 44], [68 + ex, 0, 74], [76 + ex, 0, 82], [112 + ex, 0, 74]] },
  "VR16-B17": { waypoints: [[112 + ex, 0, 10], [112 + ex, 0, -8], [121.5 + ex, 0, -8]] },
  "VR17-B31": { waypoints: [[112 + ex, 0, 10], [112 + ex, 0, 22], [121.5 + ex, 0, 22]] },
  "VR17-B34": { waypoints: [[112 + ex, 0, 74], [112 + ex, 0, 56], [121.5 + ex, 0, 56]] },
  "VR17-B35": { waypoints: [[112 + ex, 0, 74], [112 + ex, 0, 92], [121.5 + ex, 0, 92]] },
  "VR17-B36": { waypoints: [[112 + ex, 0, 10], [142 + ex, 0, 10], [142 + ex, 0, -8], [155.5 + ex, 0, -8]] },
  "VR17-B37": { waypoints: [[112 + ex, 0, 10], [142 + ex, 0, 10], [142 + ex, 0, 22], [155.5 + ex, 0, 22]] },
  "VR17-B38": { waypoints: [[112 + ex, 0, 74], [142 + ex, 0, 74], [142 + ex, 0, 56], [155.5 + ex, 0, 56]] },
  "VR17-B39": { waypoints: [[112 + ex, 0, 74], [142 + ex, 0, 74], [142 + ex, 0, 92], [155.5 + ex, 0, 92]] },

  // Pagoda forest loops (shifted north -46m and out to ±132m!)
  "VR19-GATE": { widthM: 3.8, waypoints: [[0, 2.4, -138.8], [0, 3.082, -146.25], [0, 3.392, -154.0]] },
  "VR19-LOOPE": { widthM: 2.6, waypoints: [[0, 3.392, -154.0], [34, 4.0, -156.0], [42, 4.5, -172.0], [30, 5.1, -184.0], [0, 5.314, -185.0]] },
  "VR19-LOOPW": { widthM: 2.6, waypoints: [[0, 3.392, -154.0], [-34, 4.0, -156.0], [-42, 4.5, -172.0], [-30, 5.1, -184.0], [0, 5.314, -185.0]] },
  "VR19": { waypoints: [[0, 3.8, -139 + ns], [62, 4.3, -139 + ns], [74, 4.8, -145 + ns], [78, 5.2, -155 + ns], [V93_VR17E_X, 5.2, -148 + ns], [V93_VR17E_X, 5.2, -144.5 + ns]] },
  "VR19W": { waypoints: [[0, 3.8, -139 + ns], [-62, 4.3, -139 + ns], [-74, 4.8, -145 + ns], [-78, 5.2, -155 + ns], [V93_VR16W_X, 5.2, -145 + ns]] },
  "VR20R1-S1": { waypoints: [[V93_VR17E_X, 2.7, -92 + ns], [V93_VR17E_X, 3.1, -102 + ns]] },
  "VR20R1-S2": { waypoints: [[V93_VR17E_X, 3.1, -102 + ns], [V93_VR17E_X, 3.6, -112 + ns]] },
  "VR20R1-S3": { waypoints: [[V93_VR17E_X, 3.6, -112 + ns], [V93_VR17E_X, 4.1, -122 + ns]] },
  "VR20R1-S4": { waypoints: [[V93_VR17E_X, 4.1, -122 + ns], [V93_VR17E_X, 4.6, -132 + ns]] },
  "VR20R1-S5": { waypoints: [[V93_VR17E_X, 4.6, -132 + ns], [V93_VR17E_X, 5.2, -144.5 + ns]] },
  "VR20M": { waypoints: [[V93_VR17E_X, 5.2, -144.5 + ns], [V93_VR17E_X, 5.5, -148 + ns], [0, 5.686, -145.9 + ns]] },
  "VR20R2-S6": { waypoints: [[V93_VR16W_X, 2.7, -92 + ns], [V93_VR16W_X, 3.1, -102 + ns]] },
  "VR20R2-S7": { waypoints: [[V93_VR16W_X, 3.1, -102 + ns], [V93_VR16W_X, 3.6, -112 + ns]] },
  "VR20R2-S8": { waypoints: [[V93_VR16W_X, 3.6, -112 + ns], [V93_VR16W_X, 4.1, -122 + ns]] },
  "VR20R2-S9": { waypoints: [[V93_VR16W_X, 4.1, -122 + ns], [V93_VR16W_X, 4.6, -132 + ns]] },
  "VR20R2-S10": { waypoints: [[V93_VR16W_X, 4.6, -132 + ns], [V93_VR16W_X, 5.2, -145 + ns]] },

  // Winding Natural Ancient Mountain Trail (`通天云径`) ascending to soaring 58m summit peak!
  "VR21": {
    widthM: 3.2,
    waypoints: getSmoothedVr21Points().map((p) => [p.x, p.y, p.z] as [number, number, number]),
  },
};

export function applyV93RoadOverrides(base: V92ErrataRoadRecord[]): V92ErrataRoadRecord[] {
  return base.map((r) => {
    const ov = ROAD_WAYPOINT_OVERRIDES[r.id];
    if (!ov) return r;
    const next: V92ErrataRoadRecord = {
      ...r,
      waypoints: ov.waypoints,
      widthM: ov.widthM ?? r.widthM,
    };
    if (r.id === "VR18-POND" && r.junctionNodes) {
      next.junctionNodes = r.junctionNodes.map((jn) =>
        jn.nodeId === "N-VR17E-POND-CROSS"
          ? { ...jn, pos: [V93_VR17E_X, 0, -36.5] }
          : jn,
      );
    }
    if (r.id === "VR17E" && r.terrainTransitionSpec) {
      next.terrainTransitionSpec = {
        ...r.terrainTransitionSpec,
        eastEdgeX: V93_VR17E_EAST_EDGE_X,
        blendRangeX: [V93_VR17E_EAST_EDGE_X, V93_VR17E_EAST_EDGE_X + 1.5],
        guardrailZRange: [V93_UPPER_TERRACE_NORTH_Z, V93_TERRACE_SLOPE_SOUTH_Z],
      };
    }
    return next;
  });
}
