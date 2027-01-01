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

export const V93_MASTERPLAN_VERSION = "V9.5-WestExpanded-Connected-20261223";

export const V93_EAST_SHIFT_M = 116; // East pond & retreat wing cleanly east of VR17E @ +168m
export const V93_NORTH_SHIFT_M = -46; // Upper north terrace deepened -46m -> Pagoda forest & VR21 shift north -46m
export const V93_AXIS_SIDE_ROAD_X = 64.0; // VR10/VR12 N-S avenues flanking #03 (eX=±28.9) & #04/#05 (burner @ ±84.2)
export const V93_COURTYARD_AVENUE_X = 94.0; // VR11 N-S avenues dead-center between ±66 & ±124 halls
export const V93_VR17E_X = 168.0;
export const V93_VR17E_HALF_W = 2.75; // 5.5m wide fire lane => [165.25, 170.75]
export const V93_VR17E_EAST_EDGE_X = V93_VR17E_X + V93_VR17E_HALF_W; // 170.75
export const V93_VR16W_X = -168.0;

export const V93_POND01_CENTER_X = 105 + V93_EAST_SHIFT_M; // 221.0
export const V93_POND01_CENTER_Z = -52;

// Upper terrace & Pagoda slope boundaries (in-memory overlay aligned with V93_NORTH_SHIFT_M)
export const V93_TERRACE_SLOPE_SOUTH_Z = -42.0;
export const V93_TERRACE_SLOPE_NORTH_Z = -54.0; // gentle 12m slope 0 -> 2.4m (20%)
export const V93_UPPER_TERRACE_NORTH_Z = -138.0; // flat Y=2.4m terrace Z in [-138, -54] (84m deep!)
export const V93_PAGODA_SLOPE_NORTH_Z = -191.0; // exact 53m slope 2.4 -> 5.686m (6.2%)

// Key South & Central Z anchors referenced by road/terrain/building/UI builders
export const V93_GATE39_Z = 252.0;
export const V93_HALL01_Z = 170.0; // stylo [161.0, 179.0]
export const V93_WALL38_Z = 136.0; // forecourt screen wall (hidden)
export const V93_HALL02_Z = 95.0; // stylo [84.0, 106.0]
export const V93_HALL18_Z = -70.8; // Y=2.4m
export const V93_HALL19_Z = -110.9; // Y=2.4m
export const V93_GATE24_Z = -97.0 + V93_NORTH_SHIFT_M; // -143.0 (Y=2.71m)
export const V93_HALL32_X = 80.0;
export const V93_HALL32_Z = 200.0; // door west at X=77.0, Z=202.0; VR02-REST ends at X=76.3, Z=202.0

/**
 * Soaring Cloud Peak Summit (`云海观景台`) & Winding Ancient Trail (`通天云径`) specs.
 */
export const V93_SUMMIT_CENTER_X = 0;
export const V93_SUMMIT_CENTER_Z = -238 + V93_NORTH_SHIFT_M; // -284
export const V93_SUMMIT_ELEVATION_Y = 124.0;
export const V93_SUMMIT_WIDTH_M = 36.0;
export const V93_SUMMIT_DEPTH_M = 28.0;
export const V93_SUMMIT_SOUTH_EDGE_Z = V93_SUMMIT_CENTER_Z + V93_SUMMIT_DEPTH_M * 0.5; // -270.0
export const V93_SUMMIT_TREELINE_MAX_Y = 58.0;
export const V93_SUMMIT_CLEAR_RADIUS_M = 44.0;

/**
 * Natural winding ancient mountain switchback trail (`通天云径`), climbing smoothly to the 124m Cloud Sea Peak:
 * 15 wide S-curve control points keep trail grade manageable while arriving flush at PLAT01 south edge (Z=-270.0).
 */
export const V93_SUMMIT_STAIR_SOUTH_Z = V93_SUMMIT_SOUTH_EDGE_Z + 8.0; // -262.0
export const V93_SUMMIT_STAIR_BOTTOM_Y = 120.6;
export const V93_SUMMIT_STAIR_WIDTH_M = 7.2;

export const V93_VR21_WAYPOINTS: Array<{
  pos: [number, number, number];
  kind: "trail" | "steps";
  steps?: number;
  widthM: number;
}> = [
  { pos: [0.0, 5.686, -145.9 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.8 },
  { pos: [-8.5, 13.3, -150.8 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.6 },
  { pos: [-15.5, 21.4, -156.2 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.6 },
  { pos: [-8.0, 29.7, -161.6 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [7.5, 38.7, -166.8 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [15.5, 47.7, -172.4 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [8.0, 56.7, -177.8 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [-7.5, 65.7, -183.2 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [-15.0, 74.7, -188.6 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [-7.0, 83.7, -193.8 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.5 },
  { pos: [6.0, 92.7, -198.8 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.6 },
  { pos: [9.5, 101.0, -203.6 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 3.8 },
  { pos: [3.0, 110.2, -208.0 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 4.4 },
  { pos: [0.0, 117.6, -212.0 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 5.9 },
  { pos: [0.0, V93_SUMMIT_STAIR_BOTTOM_Y, -216.0 + V93_NORTH_SHIFT_M], kind: "trail", widthM: 7.2 },
];

export interface V93SmoothedTrailPoint {
  x: number;
  y: number;
  z: number;
  widthM: number;
  s: number;
}

let cachedSmoothedVr21: V93SmoothedTrailPoint[] | null = null;

export function getSmoothedVr21Points(samples = 96): readonly V93SmoothedTrailPoint[] {
  if (samples === 96 && cachedSmoothedVr21) return cachedSmoothedVr21;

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
 * 58 organically clustered weathered brick & stone dense-eave memorial pagodas spanning west, east,
 * and the sloped north hillside terrace alongside #25/#26/#37 => 61 pagodas total (Shaolin Pagoda Forest scale!).
 * Every pagoda keeps generous walking clearance from roads VR15N (-143), VR19/W (-185), VR20M (-196),
 * loops VR19-LOOPW/E, and central summit climb VR21 (|x| < 30 for z < -196).
 */
export const V93_EXTRA_PAGODAS: readonly V93ExtraPagodaSpec[] = (() => {
  const list: V93ExtraPagodaSpec[] = [
    // Inner pair flanking #25 inside loops (verified clear of VR19-LOOPW/E)
    { id: "PG_E1", name: "灵岩砖塔", x: 20.5, z: -165.5, width: 3.4, height: 11.4, tiers: 5, style: "square-tang", tone: "ochre" },
    { id: "PG_W1", name: "静月石塔", x: -20.5, z: -165.5, width: 3.4, height: 11.2, tiers: 5, style: "octagonal", tone: "stone" },
    { id: "PG_E2", name: "慈云七级塔", x: 25.5, z: -175.0, width: 3.8, height: 14.2, tiers: 7, style: "octagonal", tone: "warm" },
    { id: "PG_W2", name: "妙法七级塔", x: -25.5, z: -175.0, width: 3.8, height: 13.8, tiers: 7, style: "octagonal", tone: "stone" },
    // Mid-east & mid-west clusters framing #26 (52,-174) & #37 (-52,-174)
    { id: "PG_NE", name: "普慧七级塔", x: 66.0, z: -173.5, width: 4.4, height: 16.5, tiers: 7, style: "octagonal", tone: "stone" },
    { id: "PG_NW", name: "清凉七级塔", x: -66.0, z: -173.5, width: 4.4, height: 16.2, tiers: 7, style: "octagonal", tone: "ochre" },
    { id: "PG_E3", name: "松涛小塔", x: 75.5, z: -158.0, width: 2.8, height: 7.8, tiers: 3, style: "octagonal", tone: "stone" },
    { id: "PG_W3", name: "竹韵小塔", x: -75.5, z: -158.0, width: 2.8, height: 8.0, tiers: 3, style: "square-tang", tone: "ochre" },
  ];

  // Organic deterministic clusters filling west/east plains (Z: -179..-152) and north hillside (Z: -224..-204)
  const addCluster = (
    prefix: string,
    xs: number[],
    zs: number[],
    seedBase: number,
  ) => {
    let idx = 0;
    for (let zi = 0; zi < zs.length; zi++) {
      for (let xi = 0; xi < xs.length; xi++) {
        const h = Math.sin((xi + 1) * 12.9898 + (zi + 1) * 78.233 + seedBase) * 43758.5453;
        const r = h - Math.floor(h);
        const h2 = Math.sin((xi + 3) * 39.346 + (zi + 2) * 11.135 + seedBase) * 24634.6345;
        const r2 = h2 - Math.floor(h2);
        const x = xs[xi] + (r - 0.5) * 2.4;
        const z = zs[zi] + (r2 - 0.5) * 2.0;
        // Skip close proximity to #26 (52,-174), #37 (-52,-174), #42 (86,-158), existing named pagodas & loops
        if (Math.hypot(Math.abs(x) - 52, z + 174) < 8.5) continue;
        if (Math.hypot(Math.abs(x) - 66, z + 173.5) < 7.5) continue;
        if (x > 78.2 && x < 93.8 && z > -164.5 && z < -151.5) continue;
        // Clear the wooded Cliffside Monk Rooms entrance pailou & trail corridor around (76, -206)
        if (x > 63.0 && x < 89.0 && z > -226.0 && z < -193.0) continue;
        const tiers = r > 0.78 ? 7 : r > 0.34 ? 5 : 3;
        const style: V93ExtraPagodaSpec["style"] =
          tiers === 7 ? "octagonal" : r2 > 0.48 ? "octagonal" : "square-tang";
        const tone: V93ExtraPagodaSpec["tone"] =
          r2 < 0.36 ? "stone" : r2 < 0.72 ? "ochre" : "warm";
        const width = tiers === 7 ? 3.5 + r2 * 0.6 : tiers === 5 ? 2.7 + r * 0.65 : 2.1 + r2 * 0.55;
        const height = tiers === 7 ? 12.6 + r * 2.6 : tiers === 5 ? 8.8 + r2 * 2.1 : 5.6 + r * 1.6;
        idx += 1;
        list.push({
          id: `${prefix}${idx}`,
          name: tiers === 7 ? "古刹祖师塔" : tiers === 5 ? "密檐砖石塔" : "高僧墓塔",
          x: Number(x.toFixed(1)),
          z: Number(z.toFixed(1)),
          width: Number(width.toFixed(2)),
          height: Number(height.toFixed(2)),
          tiers,
          style,
          tone,
        });
      }
    }
  };

  // West lower pagoda grove (clear of VR15N -143, VR19W -185, VR19-LOOPW -42)
  addCluster("PG_LW", [-134, -121, -108, -95, -83, -71, -60], [-154, -166, -177], 11.3);
  // East lower pagoda grove (clear of VR15N -143, VR19 -185, VR19-LOOPE +42)
  addCluster("PG_LE", [60, 71, 83, 95, 108, 121, 134], [-154, -166, -177], 23.7);
  // North hillside terrace rising behind VR20M (-196), clear of VR21 (|x| < 32)
  addCluster("PG_NWH", [-112, -96, -80, -64, -48], [-207, -219], 37.9);
  addCluster("PG_NEH", [48, 64, 80, 96, 112], [-207, -219], 51.1);

  return list;
})();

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
  coreOutdoorPlazasSqm: 16200,
  majorHallsNetIndoorSqm: 4450,
  westLivingCourtyardSqm: 11200,
  eastRetreatCourtyardSqm: 10800,
  notes: "V9.5 west-expanded masterplan pushes west courtyard & outer halls boldly westward (-430m), balances #20/#21 across west/east upper terraces, widens all tight eave gaps (>=20m), and connects every hall spur and road junction into one continuous paved network.",
} as const;

export const V93_BOUNDARY_VERTICES: V92BoundaryVertex[] = [
  { id: "B01", x: -135, z: -372 },
  { id: "B02", x: 135, z: -372 },
  { id: "B03", x: 184, z: -286 },
  { id: "B04", x: 256, z: -214 },
  { id: "B05", x: 332, z: -158 },
  { id: "B06", x: 344, z: -92 },
  { id: "B07", x: 356, z: -10 },
  { id: "B08", x: 342, z: 80 },
  { id: "B09", x: 326, z: 152 },
  { id: "B10", x: 214, z: 178 },
  { id: "B11", x: 194, z: 220 },
  { id: "B12", x: -194, z: 220 },
  { id: "B13", x: -214, z: 178 },
  { id: "B14", x: -410, z: 148 },
  { id: "B15", x: -368, z: 58 },
  { id: "B16", x: -430, z: -24 },
  { id: "B17", x: -368, z: -112 },
  { id: "B18", x: -386, z: -192 },
  { id: "B19", x: -224, z: -268 },
  { id: "B20", x: -176, z: -318 },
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
  "#25": { anchor: [0, 4.62, -128.0 + V93_NORTH_SHIFT_M] },

  // === Flanking Main Halls (#04/#05) — wide 59m clear X-gap from #03! ===
  "#04": {
    anchor: [104.0, 0, -16.0],
    bodySize: { width: 32.0, depth: 18.0, height: 18.7 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },
  "#05": {
    anchor: [-104.0, 2.4, -76.0],
    bodySize: { width: 32.0, depth: 18.0, height: 17.5 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },

  // === Middle & Forecourt Courtyard Halls (Wide E-W & N-S Avenues!) ===
  "#06": {
    anchor: [-66.0, 0, 78.0],
    bodySize: { width: 23.0, depth: 14.5, height: 14.2 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#07": {
    anchor: [66.0, 0, 78.0],
    bodySize: { width: 23.0, depth: 14.5, height: 14.2 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#08": {
    anchor: [-124.0, 0, 78.0],
    bodySize: { width: 21.0, depth: 13.5, height: 15.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#09": {
    anchor: [124.0, 0, 78.0],
    bodySize: { width: 21.0, depth: 13.5, height: 15.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#10": { anchor: [-94.0, 0, 134.0] },
  "#11": { anchor: [94.0, 0, 134.0] },
  "#12": {
    anchor: [-124.0, 0, 30.0],
    bodySize: { width: 19.0, depth: 12.5, height: 13.2 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#13": {
    anchor: [124.0, 0, 30.0],
    bodySize: { width: 19.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#14": {
    anchor: [-66.0, 0, 30.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#15": {
    anchor: [66.0, 0, 30.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },

  // === Western Bamboo Living Courtyard (shifted boldly west of VR16W @ -168m!) ===
  "#16": {
    anchor: [-222.0, 0, -24.0],
    rotYDeg: 90,
    bodySize: { width: 25.0, depth: 16.5, height: 12.4 },
    stylobate: { width: 28.0, depth: 19.4, height: 0.65 },
    eaveOverhangM: 1.3,
  },
  "#17": {
    anchor: [-222.0, 0, 32.0],
    rotYDeg: 90,
    bodySize: { width: 20.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 22.4, depth: 14.9, height: 0.55 },
    eaveOverhangM: 1.2,
  },
  // === Upper West Monastic Compound (`西上院·方丈戒院`, both facing EAST +X toward VR16W & temple core!) ===
  "#20": {
    anchor: [-212.0, 2.4, -76.0],
    rotYDeg: 90,
    bodySize: { width: 20.0, depth: 13.5, height: 11.2 },
    stylobate: { width: 22.6, depth: 16.0, height: 0.6 },
    eaveOverhangM: 1.2,
  },
  "#21": {
    anchor: [-212.0, 2.4, -112.0],
    rotYDeg: 90,
    bodySize: { width: 17.0, depth: 12.5, height: 10.6 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.6 },
    eaveOverhangM: 1.15,
  },
  "#22": {
    anchor: [-276.0, 0, -24.0],
    rotYDeg: 90,
    bodySize: { width: 17.0, depth: 12.5, height: 9.8 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.5 },
    eaveOverhangM: 1.15,
  },

  // === South & North Ancillary Landmarks (wide clearance & dignified human-scale heights!) ===
  "#30": { anchor: [48.0, 0, 196.0], bodySize: { width: 5.2, depth: 5.2, height: 7.6 } },
  "#31": { anchor: [-48.0, 0, 196.0], bodySize: { width: 5.2, depth: 5.2, height: 7.6 } },
  "#32": {
    anchor: [V93_HALL32_X, 0, V93_HALL32_Z],
    bodySize: { width: 8.0, depth: 6.0, height: 8.0 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.3 },
    eaveOverhangM: 1.0,
  },
  "#33": {
    anchor: [-222.0, 0, 78.0],
    rotYDeg: 90,
    bodySize: { width: 10.0, depth: 6.2, height: 8.2 },
    stylobate: { width: 11.4, depth: 7.6, height: 0.45 },
    eaveOverhangM: 1.05,
  },
  "#40": { anchor: [54.0, 0, 146.0] },
  "#41": { anchor: [-54.0, 0, 146.0] },

  // === Pagoda Forest Flanks (spread generously wider!) ===
  "#26": { anchor: [52.0, 4.62, -128.0 + V93_NORTH_SHIFT_M] },
  "#27": { anchor: [106.0, 5.56, -144.0 + V93_NORTH_SHIFT_M], bodySize: { width: 5.4, depth: 5.4, height: 7.4 } },
  "#36": { anchor: [-106.0, 5.56, -144.0 + V93_NORTH_SHIFT_M], bodySize: { width: 5.4, depth: 5.4, height: 7.4 } },
  "#37": { anchor: [-52.0, 4.62, -128.0 + V93_NORTH_SHIFT_M] },
  "#42": {
    anchor: [86.0, 3.45, -112.0 + V93_NORTH_SHIFT_M],
    bodySize: { width: 9.0, depth: 6.0, height: 8.2 },
    stylobate: { width: 10.4, depth: 7.4, height: 0.45 },
    eaveOverhangM: 1.05,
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

  // === East Retreat Courtyard & Lotus Pond (+116m East Shift; wide clearance around #28S03/#34/#35!) ===
  "POND01": { anchor: [V93_POND01_CENTER_X, 0, V93_POND01_CENTER_Z] },
  "#23": {
    anchor: [76 + V93_EAST_SHIFT_M, 0, -52.0],
    bodySize: { width: 15.0, depth: 9.0, height: 9.0 },
    stylobate: { width: 17.4, depth: 11.4, height: 0.45 },
    eaveOverhangM: 1.25,
  },
  "#34": {
    anchor: [148 + V93_EAST_SHIFT_M, 0, -36.0],
    bodySize: { width: 10.0, depth: 6.2, height: 8.2 },
    stylobate: { width: 11.4, depth: 7.6, height: 0.45 },
    eaveOverhangM: 1.05,
  },
  "#35": {
    anchor: [148 + V93_EAST_SHIFT_M, 0, -72.0],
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
  "#28S01": { anchor: [76 + V93_EAST_SHIFT_M, 0, -12.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S02": { anchor: [76 + V93_EAST_SHIFT_M, 0, 98.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S03": { anchor: [130 + V93_EAST_SHIFT_M, 0, -8.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S04": { anchor: [130 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S05": { anchor: [130 + V93_EAST_SHIFT_M, 0, 56.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S06": { anchor: [130 + V93_EAST_SHIFT_M, 0, 92.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S07": { anchor: [168 + V93_EAST_SHIFT_M, 0, -8.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S08": { anchor: [168 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S09": { anchor: [168 + V93_EAST_SHIFT_M, 0, 56.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S10": { anchor: [168 + V93_EAST_SHIFT_M, 0, 92.0], bodySize: { width: 8.0, depth: 6.6, height: 8.4 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
};

export function applyV93EntityOverrides(base: V92EntityRecord[]): V92EntityRecord[] {
  const mapped = base.map((e) => {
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
  // Add #05W 文殊殿（西配主殿） at #05's former spot directly opposite #04 观音殿 across #03 大雄宝殿
  if (!mapped.some((e) => e.id === "#05W")) {
    const base05 = base.find((e) => e.id === "#05");
    mapped.push({
      ...(base05 ?? mapped[0]),
      id: "#05W",
      name: "文殊殿（西配主殿）",
      zoneId: "V92-Z04",
      entityClass: "solid-building",
      historicalIdMap: "用户新增：原#05位设立文殊殿（智慧、般若），原#05地藏殿北移至上院西侧",
      anchor: [-104.0, 0, -16.0],
      rotYDeg: 90,
      bodySize: { width: 32.0, depth: 18.0, height: 18.2 },
      stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
      eaveOverhangM: 1.65,
      porchApronM: 2,
      interiorClearAreaSqm: 280,
      terrainY: 0,
      status: "PENDING",
    });
  }
  return mapped;
}

const sx = V93_AXIS_SIDE_ROAD_X; // 64.0
const ax = V93_COURTYARD_AVENUE_X; // 94.0
const ns = V93_NORTH_SHIFT_M; // -46
const ex = V93_EAST_SHIFT_M; // 116

const ROAD_WAYPOINT_OVERRIDES: Record<string, { waypoints: [number, number, number][]; widthM?: number }> = {
  // South imperial axis & forecourt spurs (zero gaps to VR16W/VR17E/#30/#31/#32!)
  "VR01": { widthM: 8.0, waypoints: [[0, 0, 290], [0, 0, 252], [0, 0, 220], [0, 0, 196]] },
  "VR02": { widthM: 8.0, waypoints: [[0, 0, 196], [0, 0, 179]] },
  "VR02-W": { widthM: 4.0, waypoints: [[0, 0, 202.0], [-48.0, 0, 202.0], [-48.0, 0, 205.0]] },
  "VR02-E": { widthM: 4.0, waypoints: [[0, 0, 202.0], [18.0, 0, 202.0]] },
  "VR02-REST": { widthM: 3.4, waypoints: [[18, 0, 202], [76.3, 0, 202]] },
  "VR04": { widthM: 5.4, waypoints: [[0, 0, 161.0], [0, 0, 144.0]] },
  // Wide 5.0m bypass walkways around #38 carved spirit wall (leaving spacious 9m clear corridors on both sides!)
  "VR05-W": { widthM: 5.0, waypoints: [[0, 0, 144.0], [-18.0, 0, 144.0], [-18.0, 0, 134.0]] },
  "VR05-E": { widthM: 5.0, waypoints: [[0, 0, 144.0], [18.0, 0, 144.0], [18.0, 0, 134.0]] },

  // Bell/Drum plaza cross routes (aligned to #10/#11 @ ±94, 134, meeting front stairs cleanly at ±83.1!)
  "VR06-W": { widthM: 4.4, waypoints: [[-18.0, 0, 134], [-54, 0, 134], [-78.0, 0, 134]] },
  "VR06-E": { widthM: 4.4, waypoints: [[18.0, 0, 134], [54, 0, 134], [78.0, 0, 134]] },
  "VR07": { widthM: 5.0, waypoints: [[0, 0, 132.5], [0, 0, 106.0]] },
  "VR08": { widthM: 6.4, waypoints: [[0, 0, 84.0], [0, 0, 32.0], [0, 0, -2.0]] },

  // Middle courtyard east-west avenue (centered dead-between Z=30 & Z=78!)
  "VR09-W": { widthM: 4.6, waypoints: [[0, 0, 54.0], [-ax, 0, 54.0], [V93_VR16W_X, 0, 54.0]] },
  "VR09-E": { widthM: 4.6, waypoints: [[0, 0, 54.0], [ax, 0, 54.0]] },

  // #03 Forecourt (VR10) & North Processional (VR12) flanking #03 & ±104m #04/#05
  "VR10-W": { widthM: 4.6, waypoints: [[0, 0, -0.5], [-sx, 0, -0.5], [-sx, 0, -16.0]] },
  "VR10-E": { widthM: 4.6, waypoints: [[0, 0, -0.5], [sx, 0, -0.5], [sx, 0, -16.0]] },
  "VR12-W": { widthM: 4.4, waypoints: [[-sx, 0, -16.0], [-sx, 0.3, -43.5], [0, 0.3, -43.5]] },
  "VR12-E": { widthM: 4.4, waypoints: [[sx, 0, -16.0], [sx, 0.3, -43.5], [0, 0.3, -43.5]] },

  // Straight north-south side courtyard avenues (clean T-junctions at ±78, 134 clear of #10/#11 towers!)
  "VR11-W1": { widthM: 4.2, waypoints: [[-78.0, 0, 134], [-78.0, 0, 108], [-ax, 0, 108], [-ax, 0, 78], [-ax, 0, 54.0]] },
  "VR11-W2": { widthM: 4.2, waypoints: [[-ax, 0, 54.0], [-ax, 0, 30], [-ax, 0, 7], [-sx, 0, 7], [-sx, 0, -0.5]] },
  "VR11-E1": { widthM: 4.2, waypoints: [[78.0, 0, 134], [78.0, 0, 108], [ax, 0, 108], [ax, 0, 78], [ax, 0, 54.0]] },
  "VR11-E2": { widthM: 4.2, waypoints: [[ax, 0, 54.0], [ax, 0, 30], [ax, 0, 7], [sx, 0, 7], [sx, 0, -0.5]] },
  "VR11-RESTW": { widthM: 3.6, waypoints: [[V93_VR16W_X, 0, 78.0], [-196.0, 0, 78.0], [-217.4, 0, 78.0]] },

  // Upper terrace links (clear of widened #18 @ -70.8 & #19 @ -110.9, flush with #24 @ -138.8!)
  "VR13": { widthM: 5.8, waypoints: [[0, 0.3, -43.5], [0, 0.7, -45.5], [0, 2.4, -55.5]] },
  "VR14-W": { widthM: 3.2, waypoints: [[0, 2.4, -55.5], [-38, 2.4, -55.5], [-38, 2.4, -76.0], [-38, 2.4, -138.8], [0, 2.4, -138.8]] },
  "VR14-E": { widthM: 3.2, waypoints: [[0, 2.4, -55.5], [38, 2.4, -55.5], [38, 2.4, -89.0], [38, 2.4, -138.8], [0, 2.4, -138.8]] },
  "VR15N": { widthM: 5.5, waypoints: [[V93_VR16W_X, 2.71, V93_GATE24_Z], [-24, 2.71, V93_GATE24_Z], [24, 2.71, V93_GATE24_Z], [V93_VR17E_X, 2.71, V93_GATE24_Z]] },

  // Expanded East & West Fire Lanes (`VR16W` @ -168, `VR17E` @ +168) — exact terrain slope [-42.. -54]!
  "VR16W": {
    widthM: 5.5,
    waypoints: [
      [-48.0, 0, 205],
      [V93_VR16W_X, 0, 205],
      [V93_VR16W_X, 0, -42],
      [V93_VR16W_X, 2.4, -54],
      [V93_VR16W_X, 2.4, -138],
      [V93_VR16W_X, 2.71, V93_GATE24_Z],
    ],
  },
  "VR17E": {
    widthM: 5.5,
    waypoints: [
      [18, 0, 196],
      [18, 0, 210],
      [V93_VR17E_X, 0, 210],
      [V93_VR17E_X, 0, -42],
      [V93_VR17E_X, 2.4, -54],
      [V93_VR17E_X, 2.4, -138],
      [V93_VR17E_X, 2.71, V93_GATE24_Z],
    ],
  },

  // East Pond & Retreat Courtyard (+116m East Shift; zero duplicate road corridors!)
  "VR18-POND": {
    waypoints: [
      [sx, 0, -36.5],
      [68 + ex, 0, -36.5],
      [68 + ex, 0, -52],
      [68 + ex, 0, -89.5],
    ],
  },
  "VR18-TEA": {
    waypoints: [
      [68 + ex, 0, -89.5],
      [138 + ex, 0, -89.5],
      [138 + ex, 0, -72],
      [138 + ex, 0, -36],
      [144 + ex, 0, -36],
    ],
  },
  "VR16-MAIN": {
    widthM: 4.2,
    waypoints: [
      [ax, 0, 54.0],
      [V93_VR17E_X, 0, 54.0],
    ],
  },
  "VR16-COURTYARD": {
    widthM: 2.2,
    waypoints: [
      [112 + ex, 0, -1.9],
      [109.5 + ex, 0, 12.5],
      [112 + ex, 0, 28.2],
      [114.2 + ex, 0, 44.5],
      [112 + ex, 0, 62.1],
      [109.5 + ex, 0, 80.5],
      [112 + ex, 0, 98.1],
    ],
  },
  "VR16-B15": {
    widthM: 2.4,
    waypoints: [[179.0, 0, 44.0], [179.0, 0, -1.9], [112 + ex, 0, -1.9]],
  },
  "VR16-B16": {
    widthM: 2.4,
    waypoints: [[179.0, 0, 44.0], [179.0, 0, 104.0], [112 + ex, 0, 104.0], [112 + ex, 0, 98.1]],
  },
  "VR16-B17": {
    widthM: 2.2,
    waypoints: [[112 + ex, 0, -1.9], [121 + ex, 0, 1.4], [130 + ex, 0, -1.9]],
  },
  "VR17-B31": {
    widthM: 2.2,
    waypoints: [[112 + ex, 0, 28.2], [121 + ex, 0, 31.6], [130 + ex, 0, 28.2]],
  },
  "VR17-B34": {
    widthM: 2.2,
    waypoints: [[112 + ex, 0, 62.1], [121 + ex, 0, 65.5], [130 + ex, 0, 62.1]],
  },
  "VR17-B35": {
    widthM: 2.2,
    waypoints: [[112 + ex, 0, 98.1], [121 + ex, 0, 101.4], [130 + ex, 0, 98.1]],
  },
  "VR17-B36": {
    widthM: 2.2,
    waypoints: [
      [130 + ex, 0, -1.9],
      [139.5 + ex, 0, 3.6],
      [148 + ex, 0, 1.2],
      [158.5 + ex, 0, 3.6],
      [168 + ex, 0, -1.9],
    ],
  },
  "VR17-B37": {
    widthM: 2.2,
    waypoints: [
      [130 + ex, 0, 28.2],
      [139.5 + ex, 0, 33.8],
      [148 + ex, 0, 31.2],
      [158.5 + ex, 0, 33.8],
      [168 + ex, 0, 28.2],
    ],
  },
  "VR17-B38": {
    widthM: 2.2,
    waypoints: [
      [130 + ex, 0, 62.1],
      [139.5 + ex, 0, 67.8],
      [148 + ex, 0, 65.2],
      [158.5 + ex, 0, 67.8],
      [168 + ex, 0, 62.1],
    ],
  },
  "VR17-B39": {
    widthM: 2.2,
    waypoints: [
      [130 + ex, 0, 98.1],
      [139.5 + ex, 0, 103.6],
      [148 + ex, 0, 101.2],
      [158.5 + ex, 0, 103.6],
      [168 + ex, 0, 98.1],
    ],
  },

  // Pagoda forest loops (shifted north -46m and out to ±168m!) — exact terrain heights throughout
  "VR19-GATE": { widthM: 3.8, waypoints: [[0, 2.4, -138.8], [0, 3.082, -146.25], [0, 3.392, -154.0]] },
  "VR19-LOOPE": { widthM: 2.6, waypoints: [[0, 3.392, -154.0], [34, 3.516, -156.0], [42, 4.508, -172.0], [30, 5.252, -184.0], [0, 5.314, -185.0]] },
  "VR19-LOOPW": { widthM: 2.6, waypoints: [[0, 3.392, -154.0], [-34, 3.516, -156.0], [-42, 4.508, -172.0], [-30, 5.252, -184.0], [0, 5.314, -185.0]] },
  "VR19": { widthM: 2.6, waypoints: [[0, 5.314, -185.0], [106, 5.314, -185.0], [V93_VR17E_X, 5.314, -185.0]] },
  "VR19W": { widthM: 2.6, waypoints: [[0, 5.314, -185.0], [-106, 5.314, -185.0], [V93_VR16W_X, 5.314, -185.0]] },
  "VR20R1-S1": { waypoints: [[V93_VR17E_X, 2.4, -138.0], [V93_VR17E_X, 3.02, -148.0]] },
  "VR20R1-S2": { waypoints: [[V93_VR17E_X, 3.02, -148.0], [V93_VR17E_X, 3.64, -158.0]] },
  "VR20R1-S3": { waypoints: [[V93_VR17E_X, 3.64, -158.0], [V93_VR17E_X, 4.26, -168.0]] },
  "VR20R1-S4": { waypoints: [[V93_VR17E_X, 4.26, -168.0], [V93_VR17E_X, 4.88, -178.0]] },
  "VR20R1-S5": { waypoints: [[V93_VR17E_X, 4.88, -178.0], [V93_VR17E_X, 5.314, -185.0]] },
  "VR20M": {
    waypoints: [
      [V93_VR17E_X, 5.314, -185.0],
      [106.0, 5.314, -185.0],
      [0, 5.314, -185.0],
    ],
  },
  "VR20R2-S6": { waypoints: [[V93_VR16W_X, 2.4, -138.0], [V93_VR16W_X, 3.02, -148.0]] },
  "VR20R2-S7": { waypoints: [[V93_VR16W_X, 3.02, -148.0], [V93_VR16W_X, 3.64, -158.0]] },
  "VR20R2-S8": { waypoints: [[V93_VR16W_X, 3.64, -158.0], [V93_VR16W_X, 4.26, -168.0]] },
  "VR20R2-S9": { waypoints: [[V93_VR16W_X, 4.26, -168.0], [V93_VR16W_X, 4.88, -178.0]] },
  "VR20R2-S10": { waypoints: [[V93_VR16W_X, 4.88, -178.0], [V93_VR16W_X, 5.314, -185.0]] },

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
