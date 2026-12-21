import type { V92BoundaryVertex, V92EntityRecord } from "../types/v92Types";
import type { V92ErrataRoadRecord } from "./errataDataLoader";

/**
 * V9.3 Expanded Masterplan Overlay (`V92-EXPANDED-MASTERPLAN-AND-ARCHITECTURAL-PROPORTION-REVISION`)
 *
 * Authorized independent revision layered IN MEMORY over immutable V9.2 frozen files
 * and v9.2-errata-r1-20261219. Old frozen files are NEVER overwritten or deleted.
 *
 * Key upgrades:
 * 1. Real east-west map expansion (~140,000㎡ -> ~196,000㎡+, core east-west widened ±56m..±92m,
 *    east lotus pond & retreat courtyard shifted +28m east, west outer wing expanded -29m west).
 * 2. Dignified architectural proportions:
 *    - #03 大雄宝殿: lowered total height (40.57m -> 23.8m) while widening slightly to 52×30m
 *      with harmonized doors (main 7.2×6.8m bifold, side 4.2×5.4m).
 *    - #01 山门殿: expanded to 40×16×14.8m (stylobate 44×18m).
 *    - #02 天王殿: expanded to 34×19×14.2m (stylobate 38×22m).
 *    - #04 观音殿 & #05 地藏殿: expanded substantially to 30×17×13.8m (approaching #01 scale!),
 *      shifted outward to X=±62m for generous 27.5m body-to-body / 23.3m eave-to-eave clear gaps.
 *    - Side & upper halls (#06-#09, #12-#15, #18-#19) broadened proportionally.
 * 3. Realigned roads & fire lanes (VR16W @ X=-92, VR17E @ X=+90, VR10 @ Z=-1.0, VR12 @ Z=-41.5,
 *    plus generous side spurs & pond/retreat routes) with zero overlaps.
 */

export const V93_MASTERPLAN_VERSION = "V9.3-Expanded-20261220";

export const V93_EAST_SHIFT_M = 28; // East pond & retreat wing shift
export const V93_VR17E_X = 90.0;
export const V93_VR17E_HALF_W = 2.75; // 5.5m wide fire lane => [87.25, 92.75]
export const V93_VR17E_EAST_EDGE_X = V93_VR17E_X + V93_VR17E_HALF_W; // 92.75
export const V93_VR16W_X = -92.0;

export const V93_POND01_CENTER_X = 105 + V93_EAST_SHIFT_M; // 133.0
export const V93_POND01_CENTER_Z = -52;

/**
 * Soaring Cloud Peak Summit (`云海观景台`) & Winding Ancient Trail (`通天云径`) specs.
 * Peak sits cleanly above surrounding treeline (treeline stops at Y=36m / R=38m from summit),
 * surrounded by a dense multi-tier cloud sea drifting at Y=34..45m.
 */
export const V93_SUMMIT_CENTER_X = 0;
export const V93_SUMMIT_CENTER_Z = -238;
export const V93_SUMMIT_ELEVATION_Y = 58.0;
export const V93_SUMMIT_WIDTH_M = 36.0;
export const V93_SUMMIT_DEPTH_M = 28.0;
export const V93_SUMMIT_SOUTH_EDGE_Z = V93_SUMMIT_CENTER_Z + V93_SUMMIT_DEPTH_M * 0.5; // -224.0
export const V93_SUMMIT_TREELINE_MAX_Y = 36.0;
export const V93_SUMMIT_CLEAR_RADIUS_M = 38.0;

/**
 * Natural winding ancient mountain switchback trail (`通天云径`):
 * Wide organic S-curves across X in [-18m, +18m] give gentle hikeable mountain grades
 * (~21°–26° instead of jagged 36°–52° cliff walls!) from Y=5.686m to Y=58.0m peak!
 */
export const V93_VR21_WAYPOINTS: Array<{
  pos: [number, number, number];
  kind: "trail" | "steps";
  steps?: number;
  widthM: number;
}> = [
  { pos: [0.0, 5.686, -145.9], kind: "trail", widthM: 3.4 },
  { pos: [-10.5, 9.8, -153.0], kind: "trail", widthM: 3.3 },
  { pos: [-18.5, 14.2, -160.5], kind: "trail", widthM: 3.2 },
  { pos: [-10.0, 19.6, -168.5], kind: "trail", widthM: 3.2 },
  { pos: [8.5, 25.4, -176.5], kind: "trail", widthM: 3.2 },
  { pos: [18.5, 31.2, -184.5], kind: "trail", widthM: 3.1 },
  { pos: [10.0, 36.8, -192.5], kind: "trail", widthM: 3.1 },
  { pos: [-9.0, 42.6, -200.5], kind: "trail", widthM: 3.1 },
  { pos: [-16.0, 48.0, -208.5], kind: "trail", widthM: 3.1 },
  { pos: [-6.0, 53.2, -216.5], kind: "trail", widthM: 3.2 },
  { pos: [0.0, 58.0, -224.0], kind: "trail", widthM: 3.4 },
];

export interface V93SmoothedTrailPoint {
  x: number;
  y: number;
  z: number;
  widthM: number;
  s: number; // cumulative arc length from start
}

let cachedSmoothedVr21: V93SmoothedTrailPoint[] | null = null;

/**
 * Generates a single continuous Catmull-Rom sampled centerline for VR21 (通天云径)
 * with strictly monotonic gentle elevation progression and pinned exact endpoints.
 * Shared identically by terrain ridge sculpting, trail ribbon rendering, collision quads, and tests.
 */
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

  // First pass: dense XZ curve + width, then compute exact horizontal arc length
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
  // Pin exact start & end anchors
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

  // Smooth constant-grade elevation eased gently near entry & summit threshold
  // (smoothstep slope stays very natural with zero sudden kinks or cliff steps!)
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
 * 8 additional organically clustered closed monumental pagodas expanding the north Pagoda Forest
 * alongside #25 (7-tier main), #26 (5-tier east), #37 (5-tier west) => 11 varied pagodas total!
 * All pagodas are solid sealed memorial structures with ZERO doors/entrances.
 */
export const V93_EXTRA_PAGODAS: readonly V93ExtraPagodaSpec[] = [
  { id: "PG_E1", name: "灵岩砖塔", x: 19.0, z: -118.0, width: 4.8, height: 15.2, tiers: 5, style: "square-tang", tone: "ochre" },
  { id: "PG_W1", name: "静月石塔", x: -19.5, z: -119.5, width: 4.6, height: 13.8, tiers: 5, style: "octagonal", tone: "stone" },
  { id: "PG_E2", name: "慈云覆钵塔", x: 46.5, z: -128.5, width: 5.2, height: 11.4, tiers: 3, style: "stupa", tone: "warm" },
  { id: "PG_W2", name: "妙法覆钵塔", x: -46.5, z: -127.0, width: 5.0, height: 10.6, tiers: 3, style: "stupa", tone: "warm" },
  { id: "PG_NE", name: "普慧七级塔", x: 24.5, z: -136.5, width: 5.6, height: 21.0, tiers: 7, style: "octagonal", tone: "ochre" },
  { id: "PG_NW", name: "清凉五级塔", x: -24.5, z: -137.0, width: 5.1, height: 16.5, tiers: 5, style: "square-tang", tone: "stone" },
  { id: "PG_E3", name: "松涛小塔", x: 56.5, z: -116.5, width: 3.8, height: 9.2, tiers: 3, style: "octagonal", tone: "stone" },
  { id: "PG_W3", name: "竹韵小塔", x: -57.5, z: -117.5, width: 4.0, height: 9.8, tiers: 3, style: "square-tang", tone: "ochre" },
];

/**
 * Main Hall #03 unified structural specification (read by both building builder & tests).
 * Round 3 (`V93-CURRENT-VISUAL-AND-WALKABILITY-CRITICAL-FIX`):
 * Disciplined height reduction (30.8m -> 26.8m total: wallH 13.2m, roofH 11.8m) by recessing
 * the stepped Imperial caisson (`藻井`) inside the hollow upper roof cavity while keeping zero
 * horizontal tie-beams across the central nave and 100% unobstructed view of Buddha's 14.02m apex!
 */
export const V93_MAIN_HALL_03_SPEC = {
  bodyW: 52.0,
  bodyD: 30.0,
  bodyCZ: -1.6, // world Z center = -21.6 => body Z = [-36.6, -6.6]
  styloW: 56.0,
  styloD: 34.4,
  styloCZ: -0.9, // world Z center = -20.9 => stylo Z = [-38.1, -3.7]
  stH: 1.8,
  wallH: 12.2,
  roofH: 10.2, // total = 24.2m (lowered 2.6m more from 26.8m, W:H = 2.15:1 Tang/Song majesty; clears 14.02m apex!)
  eaveOverhang: 2.9,
  mainDoorW: 7.6,
  mainDoorH: 6.8,
  sideDoorW: 4.8, // harmonized main/side ratio = 1.58
  sideDoorH: 5.8,
  sideDoorCX: 13.8, // centered cleanly inside the widened open flanking colonnade bay!
  stairW: 18.4, // grand ceremonial stone stair with marble cheek walls & walkable dragon center strip
} as const;

export const V93_CAPACITY_AUDIT = {
  oldBaselineAreaSqm: 140000,
  dailyTargetVisitors: 3000,
  peakFestivalVisitors: 5000,
  coreOutdoorPlazasSqm: 9800,
  majorHallsNetIndoorSqm: 4450,
  westLivingCourtyardSqm: 5600,
  eastRetreatCourtyardSqm: 6200,
  notes: "Daily 3,000 & peak 5,000 targets preserved with wider E-W egress lanes (5.5m fire lanes VR16W/VR17E) and dispersed western living courtyard.",
} as const;

export const V93_BOUNDARY_VERTICES: V92BoundaryVertex[] = [
  { id: "B01", x: -92, z: -320 },
  { id: "B02", x: 92, z: -320 },
  { id: "B03", x: 118, z: -240 },
  { id: "B04", x: 156, z: -178 },
  { id: "B05", x: 218, z: -135 },
  { id: "B06", x: 232, z: -85 },
  { id: "B07", x: 246, z: -10 },
  { id: "B08", x: 232, z: 65 },
  { id: "B09", x: 218, z: 118 },
  { id: "B10", x: 126, z: 134 },
  { id: "B11", x: 116, z: 214 },
  { id: "B12", x: -116, z: 214 },
  { id: "B13", x: -126, z: 134 },
  { id: "B14", x: -288, z: 115 },
  { id: "B15", x: -222, z: 48 },
  { id: "B16", x: -278, z: -20 },
  { id: "B17", x: -222, z: -92 },
  { id: "B18", x: -246, z: -155 },
  { id: "B19", x: -136, z: -222 },
  { id: "B20", x: -118, z: -270 },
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
  // === Central Axis (Dignified Proportions) ===
  "#01": {
    bodySize: { width: 40.0, depth: 16.0, height: 14.8 },
    stylobate: { width: 44.0, depth: 18.0, height: 1.2 },
    eaveOverhangM: 2.2,
  },
  "#02": {
    bodySize: { width: 34.0, depth: 19.0, height: 14.2 },
    stylobate: { width: 38.0, depth: 22.0, height: 1.0 },
    eaveOverhangM: 2.0,
  },
  "#03": {
    // Keep entity record synced with V9.3 rendered proportions (old frozen JSON remains untouched!)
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
    anchor: [0, 2.4, -60.5],
    bodySize: { width: 36.0, depth: 16.5, height: 15.2 },
    stylobate: { width: 40.0, depth: 19.0, height: 0.9 },
    eaveOverhangM: 1.8,
  },
  "#19": {
    anchor: [0, 2.4, -82.6],
    bodySize: { width: 38.0, depth: 15.6, height: 17.0 },
    stylobate: { width: 42.0, depth: 18.0, height: 1.0 },
    eaveOverhangM: 1.9,
  },

  // === Flanking Main Halls (#04/#05) — expanded further toward #01 grand scale! ===
  "#04": {
    anchor: [63.5, 0, -14.0],
    bodySize: { width: 32.0, depth: 18.0, height: 14.4 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },
  "#05": {
    anchor: [-63.5, 0, -14.0],
    bodySize: { width: 32.0, depth: 18.0, height: 14.4 },
    stylobate: { width: 36.0, depth: 21.6, height: 0.9 },
    eaveOverhangM: 1.65,
  },

  // === Middle & Forecourt Courtyard Halls (Expanded Spacing & Taller Dignified Proportions) ===
  "#06": {
    anchor: [-46.0, 0, 52.0],
    bodySize: { width: 23.0, depth: 14.5, height: 12.6 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#07": {
    anchor: [46.0, 0, 52.0],
    bodySize: { width: 23.0, depth: 14.5, height: 12.6 },
    stylobate: { width: 26.0, depth: 17.5, height: 0.65 },
    eaveOverhangM: 1.35,
  },
  "#08": {
    anchor: [-72.0, 0, 52.0],
    bodySize: { width: 21.0, depth: 13.5, height: 12.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#09": {
    anchor: [72.0, 0, 52.0],
    bodySize: { width: 21.0, depth: 13.5, height: 12.0 },
    stylobate: { width: 24.0, depth: 16.5, height: 0.65 },
    eaveOverhangM: 1.25,
  },
  "#10": { anchor: [-56.0, 0, 102.0] },
  "#11": { anchor: [56.0, 0, 102.0] },
  "#12": {
    anchor: [-72.0, 0, 21.0],
    bodySize: { width: 19.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#13": {
    anchor: [72.0, 0, 21.0],
    bodySize: { width: 19.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 21.6, depth: 15.1, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#14": {
    anchor: [-46.0, 0, 21.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },
  "#15": {
    anchor: [46.0, 0, 21.0],
    bodySize: { width: 20.0, depth: 13.0, height: 11.6 },
    stylobate: { width: 22.6, depth: 15.6, height: 0.55 },
    eaveOverhangM: 1.15,
  },

  // === Western Bamboo Living Courtyard (`西苑禅居·五观院`, C-class dispersed west of VR16W!) ===
  "#16": {
    anchor: [-132.0, 0, -20.0],
    rotYDeg: 90,
    bodySize: { width: 25.0, depth: 16.5, height: 12.4 },
    stylobate: { width: 28.0, depth: 19.4, height: 0.65 },
    eaveOverhangM: 1.3,
  },
  "#17": {
    anchor: [-132.0, 0, 14.0],
    rotYDeg: 90,
    bodySize: { width: 20.0, depth: 12.5, height: 11.0 },
    stylobate: { width: 22.4, depth: 14.9, height: 0.55 },
    eaveOverhangM: 1.2,
  },
  "#20": {
    anchor: [64.0, 2.4, -59.0],
    bodySize: { width: 20.0, depth: 13.5, height: 11.2 },
    stylobate: { width: 22.6, depth: 16.0, height: 0.6 },
    eaveOverhangM: 1.2,
  },
  "#21": {
    anchor: [64.0, 2.4, -87.0],
    bodySize: { width: 17.0, depth: 12.5, height: 10.6 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.6 },
    eaveOverhangM: 1.15,
  },
  "#22": {
    anchor: [-164.0, 0, -20.0],
    rotYDeg: 90,
    bodySize: { width: 17.0, depth: 12.5, height: 9.8 },
    stylobate: { width: 19.4, depth: 14.9, height: 0.5 },
    eaveOverhangM: 1.15,
  },

  // === South & North Ancillary Landmarks ===
  "#30": { anchor: [32.0, 0, 158.0] },
  "#31": { anchor: [-32.0, 0, 158.0] },
  "#32": {
    anchor: [44.0, 0, 162.0], // keep T05 exact recessed step alignment on VR02-REST
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.3 },
    eaveOverhangM: 0.95,
  },
  "#33": {
    anchor: [-132.0, 0, 44.0],
    rotYDeg: 90,
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.35 },
    eaveOverhangM: 0.95,
  },
  "#40": { anchor: [30.0, 0, 114.0] },
  "#41": { anchor: [-30.0, 0, 114.0] },

  // === Pagoda Forest Flanks ===
  "#26": { anchor: [32.0, 4.38, -124.0] },
  "#27": { anchor: [64.0, 5.13, -136.0] },
  "#36": { anchor: [-64.0, 5.13, -136.0] },
  "#37": { anchor: [-32.0, 4.38, -124.0] },
  "#42": {
    anchor: [46.0, 3.27, -106.0],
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

  // === East Retreat Courtyard & Lotus Pond (+28m East Shift; #28M & #28S raised for airy interiors!) ===
  "POND01": { anchor: [V93_POND01_CENTER_X, 0, V93_POND01_CENTER_Z] },
  "#23": {
    anchor: [76 + V93_EAST_SHIFT_M, 0, -52.0],
    bodySize: { width: 15.0, depth: 9.0, height: 9.0 },
    stylobate: { width: 17.4, depth: 11.4, height: 0.45 },
    eaveOverhangM: 1.25,
  },
  "#34": {
    anchor: [135.5 + V93_EAST_SHIFT_M, 0, -24.0],
    bodySize: { width: 8.0, depth: 6.0, height: 5.4 },
    stylobate: { width: 9.4, depth: 7.4, height: 0.35 },
    eaveOverhangM: 0.95,
  },
  "#35": {
    anchor: [135.5 + V93_EAST_SHIFT_M, 0, -56.0],
    bodySize: { width: 15.0, depth: 10.5, height: 8.6 },
    stylobate: { width: 17.4, depth: 12.9, height: 0.45 },
    eaveOverhangM: 1.15,
  },
  "#28M": {
    anchor: [84 + V93_EAST_SHIFT_M, 0, 38.0],
    bodySize: { width: 40.0, depth: 22.0, height: 13.2 },
    stylobate: { width: 43.2, depth: 25.2, height: 0.8 },
    eaveOverhangM: 1.75,
  },
  "#28S01": { anchor: [76 + V93_EAST_SHIFT_M, 0, -4.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S02": { anchor: [76 + V93_EAST_SHIFT_M, 0, 76.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S03": { anchor: [112 + V93_EAST_SHIFT_M, 0, -4.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S04": { anchor: [112 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S05": { anchor: [112 + V93_EAST_SHIFT_M, 0, 48.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S06": { anchor: [112 + V93_EAST_SHIFT_M, 0, 76.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S07": { anchor: [142 + V93_EAST_SHIFT_M, 0, -4.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S08": { anchor: [142 + V93_EAST_SHIFT_M, 0, 22.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S09": { anchor: [142 + V93_EAST_SHIFT_M, 0, 48.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
  "#28S10": { anchor: [142 + V93_EAST_SHIFT_M, 0, 76.0], bodySize: { width: 8.0, depth: 6.6, height: 6.8 }, stylobate: { width: 9.6, depth: 8.2, height: 0.45 }, eaveOverhangM: 1.05 },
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

const ROAD_WAYPOINT_OVERRIDES: Record<string, { waypoints: [number, number, number][]; widthM?: number }> = {
  // South forecourt spurs (keep VR02-REST aligned to #32 at X=40.3!)
  "VR02-W": { waypoints: [[0, 0, 158], [-28.8, 0, 158]] },
  "VR02-E": { waypoints: [[0, 0, 158], [28.8, 0, 158]] },
  "VR02-REST": { waypoints: [[18, 0, 164], [40.3, 0, 164]] },

  // Bell/Drum plaza cross routes
  "VR06-W": { waypoints: [[0, 0, 108.7], [-20, 0, 107], [-32, 0, 107], [-40, 0, 102], [-47.5, 0, 102]] },
  "VR06-E": { waypoints: [[0, 0, 108.7], [20, 0, 107], [32, 0, 107], [40, 0, 102], [47.5, 0, 102]] },

  // Middle courtyard east-west avenue (between #14/#15 and #06/#07)
  "VR09-W": { waypoints: [[0, 0, 33], [-60, 0, 33]] },
  "VR09-E": { waypoints: [[0, 0, 33], [60, 0, 33]] },

  // #03 Forecourt (VR10) & North Processional (VR12) flanking widened 52×30m #03 & ±62m #04/#05!
  "VR10-W": { widthM: 4.2, waypoints: [[0, 0, -1.0], [-40.0, 0, -1.0], [-40.0, 0, -14.0]] },
  "VR10-E": { widthM: 4.2, waypoints: [[0, 0, -1.0], [40.0, 0, -1.0], [40.0, 0, -14.0]] },
  "VR12-W": { widthM: 3.8, waypoints: [[-40.0, 0, -14.0], [-40.0, 0, -41.5], [0, 0, -41.5]] },
  "VR12-E": { widthM: 3.8, waypoints: [[40.0, 0, -14.0], [40.0, 0, -41.5], [0, 0, -41.5]] },

  // North-south side courtyard corridors (X=±60m sits cleanly between inner ±46m & outer ±72m halls!)
  "VR11-W1": { waypoints: [[-47.5, 0, 102], [-60.0, 0, 74], [-60.0, 0, 46], [-60.0, 0, 33]] },
  "VR11-W2": { waypoints: [[-60.0, 0, 33], [-60.0, 0, 21], [-60.0, 0, 6], [-40.0, 0, 6], [-40.0, 0, -14.0]] },
  "VR11-E1": { waypoints: [[47.5, 0, 102], [60.0, 0, 74], [60.0, 0, 46], [60.0, 0, 33]] },
  "VR11-E2": { waypoints: [[60.0, 0, 33], [60.0, 0, 21], [60.0, 0, 6], [40.0, 0, 6], [40.0, 0, -14.0]] },
  "VR11-RESTW": { waypoints: [[-92.0, 0, 44.0], [-114.0, 0, 44.0], [-127.4, 0, 44.0]] },

  // Upper terrace links (clear of widened #18/#19 & flush with #24 at Z=-92.8!)
  "VR13": { widthM: 5.8, waypoints: [[0, 0, -41.5], [0, 0, -43.5], [0, 2.4, -49.5]] },
  "VR14-W": { waypoints: [[0, 2.4, -49.5], [-32, 2.4, -49.5], [-32, 2.4, -60], [-32, 2.4, -71.5], [-24, 2.4, -71.5], [-24, 2.4, -92.8], [0, 2.4, -92.8]] },
  "VR14-E": { waypoints: [[0, 2.4, -49.5], [32, 2.4, -49.5], [32, 2.4, -60], [32, 2.4, -82], [32, 2.4, -92.8], [0, 2.4, -92.8]] },

  // Expanded East & West Fire Lanes (`VR16W` @ -92, `VR17E` @ +90)
  "VR16W": {
    widthM: 5.5,
    waypoints: [
      [-28.8, 0, 158],
      [-28.8, 0, 165],
      [V93_VR16W_X, 0, 165],
      [V93_VR16W_X, 0, -12],
      [V93_VR16W_X, 1.4, -52],
      [V93_VR16W_X, 2.4, -95],
      [-24, 2.71, -97],
    ],
  },
  "VR17E": {
    widthM: 5.5,
    waypoints: [
      [18, 0, 158],
      [18, 0, 170],
      [V93_VR17E_X, 0, 170],
      [V93_VR17E_X, 0, -29],
      [V93_VR17E_X, 0, -32],
      [V93_VR17E_X, 2.4, -72],
      [V93_VR17E_X, 2.4, -95],
      [24, 2.71, -97],
    ],
  },

  // East Pond & Retreat Courtyard (+28m East Shift; Z=-35.5 clears expanded #04 north stylobate at -32.0!)
  "VR18-POND": {
    waypoints: [
      [40.0, 0, -14],
      [40.0, 0, -35.5],
      [68 + V93_EAST_SHIFT_M, 0, -35.5],
      [68 + V93_EAST_SHIFT_M, 0, -52],
      [68 + V93_EAST_SHIFT_M, 0, -89.5],
    ],
  },
  "VR18-TEA": {
    waypoints: [
      [68 + V93_EAST_SHIFT_M, 0, -89.5],
      [127.8 + V93_EAST_SHIFT_M, 0, -89.5],
      [127.8 + V93_EAST_SHIFT_M, 0, -56],
      [127.8 + V93_EAST_SHIFT_M, 0, -24],
      [131.8 + V93_EAST_SHIFT_M, 0, -24],
    ],
  },
  "VR16-MAIN": {
    waypoints: [
      [60.0, 0, 33],
      [68 + V93_EAST_SHIFT_M, 0, 33],
      [68 + V93_EAST_SHIFT_M, 0, 38],
      [72 + V93_EAST_SHIFT_M, 0, 38],
    ],
  },
  "VR16-COURTYARD": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 12], [102 + V93_EAST_SHIFT_M, 0, 64]] },
  "VR16-B15": { waypoints: [[72 + V93_EAST_SHIFT_M, 0, 38], [68 + V93_EAST_SHIFT_M, 0, 12], [76 + V93_EAST_SHIFT_M, 0, 2], [102 + V93_EAST_SHIFT_M, 0, 12]] },
  "VR16-B16": { waypoints: [[72 + V93_EAST_SHIFT_M, 0, 38], [68 + V93_EAST_SHIFT_M, 0, 64], [76 + V93_EAST_SHIFT_M, 0, 70], [102 + V93_EAST_SHIFT_M, 0, 64]] },
  "VR16-B17": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 12], [102 + V93_EAST_SHIFT_M, 0, -4], [107.7 + V93_EAST_SHIFT_M, 0, -4]] },
  "VR17-B31": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 12], [102 + V93_EAST_SHIFT_M, 0, 22], [107.7 + V93_EAST_SHIFT_M, 0, 22]] },
  "VR17-B34": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 64], [102 + V93_EAST_SHIFT_M, 0, 48], [107.7 + V93_EAST_SHIFT_M, 0, 48]] },
  "VR17-B35": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 64], [102 + V93_EAST_SHIFT_M, 0, 76], [107.7 + V93_EAST_SHIFT_M, 0, 76]] },
  "VR17-B36": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 12], [127 + V93_EAST_SHIFT_M, 0, 12], [127 + V93_EAST_SHIFT_M, 0, -4], [137.7 + V93_EAST_SHIFT_M, 0, -4]] },
  "VR17-B37": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 12], [127 + V93_EAST_SHIFT_M, 0, 12], [127 + V93_EAST_SHIFT_M, 0, 22], [137.7 + V93_EAST_SHIFT_M, 0, 22]] },
  "VR17-B38": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 64], [127 + V93_EAST_SHIFT_M, 0, 64], [127 + V93_EAST_SHIFT_M, 0, 48], [137.7 + V93_EAST_SHIFT_M, 0, 48]] },
  "VR17-B39": { waypoints: [[102 + V93_EAST_SHIFT_M, 0, 64], [127 + V93_EAST_SHIFT_M, 0, 64], [127 + V93_EAST_SHIFT_M, 0, 76], [137.7 + V93_EAST_SHIFT_M, 0, 76]] },

  // Pagoda forest outer loops (shifted outward to ±104m)
  "VR19": { waypoints: [[0, 3.8, -139], [52, 4.3, -139], [60, 4.8, -145], [64, 5.2, -155], [104, 5.2, -148], [104, 5.2, -144.5]] },
  "VR19W": { waypoints: [[0, 3.8, -139], [-52, 4.3, -139], [-60, 4.8, -145], [-64, 5.2, -155], [-104, 5.2, -145]] },
  "VR20R1-S1": { waypoints: [[104, 2.7, -92], [104, 3.1, -102]] },
  "VR20R1-S2": { waypoints: [[104, 3.1, -102], [104, 3.6, -112]] },
  "VR20R1-S3": { waypoints: [[104, 3.6, -112], [104, 4.1, -122]] },
  "VR20R1-S4": { waypoints: [[104, 4.1, -122], [104, 4.6, -132]] },
  "VR20R1-S5": { waypoints: [[104, 4.6, -132], [104, 5.2, -144.5]] },
  "VR20M": { waypoints: [[104, 5.2, -144.5], [104, 5.5, -148], [0, 5.686, -145.9]] },
  "VR20R2-S6": { waypoints: [[-104, 2.7, -92], [-104, 3.1, -102]] },
  "VR20R2-S7": { waypoints: [[-104, 3.1, -102], [-104, 3.6, -112]] },
  "VR20R2-S8": { waypoints: [[-104, 3.6, -112], [-104, 4.1, -122]] },
  "VR20R2-S9": { waypoints: [[-104, 4.1, -122], [-104, 4.6, -132]] },
  "VR20R2-S10": { waypoints: [[-104, 4.6, -132], [-104, 5.2, -145]] },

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
          ? { ...jn, pos: [V93_VR17E_X, 0, -35.5] }
          : jn,
      );
    }
    if (r.id === "VR17E" && r.terrainTransitionSpec) {
      next.terrainTransitionSpec = {
        ...r.terrainTransitionSpec,
        eastEdgeX: V93_VR17E_EAST_EDGE_X,
        blendRangeX: [V93_VR17E_EAST_EDGE_X, V93_VR17E_EAST_EDGE_X + 1.5],
      };
    }
    return next;
  });
}
