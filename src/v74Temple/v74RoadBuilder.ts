import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { V74_ROADS } from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  V74_ROAD_STAIR_MASTER,
  buildMiteredLandingPolygon,
  buildSegmentedHandrail,
  buildSlopedRampDeckAndCurbs,
  buildUnifiedStairFlight,
} from "@/v74Temple/v74StairBuilder";
import { injectV74SnowOnBeforeCompile } from "@/v74Temple/v74SnowShader";

function applyPlanarUVs(geo: THREE.BufferGeometry, tileMeters = 1.6): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.1, tileMeters);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * inv;
      uv[i * 2 + 1] = pos.getZ(i) * inv;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * inv;
      uv[i * 2 + 1] = pos.getY(i) * inv;
    } else {
      uv[i * 2] = pos.getX(i) * inv;
      uv[i * 2 + 1] = pos.getY(i) * inv;
    }
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return nonIdx;
}

/**
 * Generates ONE continuous mitered ribbon mesh for an entire polyline without segment overlap
 * or overlapping corner cylinders — 100% immune to coplanar self-Z-fighting at bends!
 */
function buildContinuousRibbonGeometry(
  rawPoints: ReadonlyArray<readonly [number, number, number]>,
  width: number,
  topOffsetY: number,
  thickness = 0.018,
): THREE.BufferGeometry {
  // Deduplicate near-identical consecutive points
  const pts: Array<[number, number, number]> = [];
  for (const p of rawPoints) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[2] - prev[2]) > 0.02) {
      pts.push([p[0], p[1], p[2]]);
    }
  }
  if (pts.length < 2) {
    const p = pts[0] ?? [0, 0, 0];
    return applyPlanarUVs(
      new THREE.BoxGeometry(width, thickness, width).translate(
        p[0],
        p[1] + topOffsetY - thickness * 0.5,
        p[2],
      ),
    );
  }

  const halfW = width * 0.5;
  const leftTop: THREE.Vector3[] = [];
  const rightTop: THREE.Vector3[] = [];
  const leftBot: THREE.Vector3[] = [];
  const rightBot: THREE.Vector3[] = [];

  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    let tx = 0;
    let tz = 0;

    if (i === 0) {
      tx = pts[1][0] - cur[0];
      tz = pts[1][2] - cur[2];
    } else if (i === pts.length - 1) {
      tx = cur[0] - pts[i - 1][0];
      tz = cur[2] - pts[i - 1][2];
    } else {
      const dx0 = cur[0] - pts[i - 1][0];
      const dz0 = cur[2] - pts[i - 1][2];
      const l0 = Math.hypot(dx0, dz0) || 1;
      const dx1 = pts[i + 1][0] - cur[0];
      const dz1 = pts[i + 1][2] - cur[2];
      const l1 = Math.hypot(dx1, dz1) || 1;
      const nx0 = dz0 / l0;
      const nz0 = -dx0 / l0;
      const nx1 = dz1 / l1;
      const nz1 = -dx1 / l1;
      let mx = nx0 + nx1;
      let mz = nz0 + nz1;
      const mLen = Math.hypot(mx, mz);
      if (mLen < 1e-4) {
        mx = nx0;
        mz = nz0;
      } else {
        mx /= mLen;
        mz /= mLen;
      }
      // Project miter onto normal
      const dot = mx * nx0 + mz * nz0;
      const miterScale = dot > 0.35 ? Math.min(1.85, 1 / dot) : 1.0;
      const topY = cur[1] + topOffsetY;
      const botY = topY - thickness;
      leftTop.push(new THREE.Vector3(cur[0] + mx * halfW * miterScale, topY, cur[2] + mz * halfW * miterScale));
      rightTop.push(new THREE.Vector3(cur[0] - mx * halfW * miterScale, topY, cur[2] - mz * halfW * miterScale));
      leftBot.push(new THREE.Vector3(cur[0] + mx * halfW * miterScale, botY, cur[2] + mz * halfW * miterScale));
      rightBot.push(new THREE.Vector3(cur[0] - mx * halfW * miterScale, botY, cur[2] - mz * halfW * miterScale));
      continue;
    }

    const tLen = Math.hypot(tx, tz) || 1;
    const nx = tz / tLen;
    const nz = -tx / tLen;
    const topY = cur[1] + topOffsetY;
    const botY = topY - thickness;
    leftTop.push(new THREE.Vector3(cur[0] + nx * halfW, topY, cur[2] + nz * halfW));
    rightTop.push(new THREE.Vector3(cur[0] - nx * halfW, topY, cur[2] - nz * halfW));
    leftBot.push(new THREE.Vector3(cur[0] + nx * halfW, botY, cur[2] + nz * halfW));
    rightBot.push(new THREE.Vector3(cur[0] - nx * halfW, botY, cur[2] - nz * halfW));
  }

  const positions: number[] = [];
  const pushOrientedQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    expectedNormal: THREE.Vector3,
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    if (ab.cross(ac).dot(expectedNormal) >= 0) {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    } else {
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      positions.push(a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
  };

  const nUp = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    // Top face guaranteed +Y upward normal
    pushOrientedQuad(leftTop[i], rightTop[i], rightTop[i + 1], leftTop[i + 1], nUp);

    const nLeft = new THREE.Vector3(
      leftTop[i].x - rightTop[i].x,
      0,
      leftTop[i].z - rightTop[i].z,
    ).normalize();
    const nRight = nLeft.clone().negate();
    pushOrientedQuad(leftTop[i], leftBot[i], leftBot[i + 1], leftTop[i + 1], nLeft);
    pushOrientedQuad(rightTop[i], rightTop[i + 1], rightBot[i + 1], rightBot[i], nRight);
  }
  const nStart = new THREE.Vector3(pts[0][0] - pts[1][0], 0, pts[0][2] - pts[1][2]).normalize();
  pushOrientedQuad(leftTop[0], rightTop[0], rightBot[0], leftBot[0], nStart);
  const last = pts.length - 1;
  const nEnd = new THREE.Vector3(pts[last][0] - pts[last - 1][0], 0, pts[last][2] - pts[last - 1][2]).normalize();
  pushOrientedQuad(rightTop[last], leftTop[last], leftBot[last], rightBot[last], nEnd);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return applyPlanarUVs(g, 1.5);
}

function buildLotusPondBridge({
  curbGeos,
  woodGeos,
  stairTreadGeos,
}: {
  curbGeos: THREE.BufferGeometry[];
  woodGeos: THREE.BufferGeometry[];
  stairTreadGeos: THREE.BufferGeometry[];
}) {
  // Arched stone-and-timber footbridge spanning POND-LOTUS-01 along R12-LP:
  // X = 18.1 -> 21.5 (apex Y = 0.84m) -> 24.9 at Z = -29.5, clear width = 2.0m
  const segCount = 8;
  const x0 = 18.1;
  const x1 = 24.9;
  const zc = -29.5;
  const bridgeWidth = 2.15;

  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const xm0 = THREE.MathUtils.lerp(x0, x1, t0);
    const xm1 = THREE.MathUtils.lerp(x0, x1, t1);
    const y0 = 0.62 + Math.sin(t0 * Math.PI) * 0.24;
    const y1 = 0.62 + Math.sin(t1 * Math.PI) * 0.24;
    const segLen = Math.hypot(xm1 - xm0, y1 - y0);
    const roll = Math.atan2(y1 - y0, xm1 - xm0);
    const mx = (xm0 + xm1) * 0.5;
    const my = (y0 + y1) * 0.5;

    // Trim plank slightly (segLen - 0.004) to prevent Z-fighting at arch plank seams
    const plank = new THREE.BoxGeometry(Math.max(0.1, segLen - 0.004), 0.14, bridgeWidth);
    plank.rotateZ(roll);
    plank.translate(mx, my - 0.07, zc);
    stairTreadGeos.push(applyPlanarUVs(plank, 1.0));

    // Carved vertical bridge posts (avoid overlapping adjacent rails)
    for (const sideZ of [-1, 1] as const) {
      const rz = zc + sideZ * (bridgeWidth * 0.5 - 0.06);
      const post = new THREE.BoxGeometry(0.11, 0.84, 0.11);
      post.translate(xm0, y0 + 0.42, rz);
      woodGeos.push(applyPlanarUVs(post, 0.7));
      if (i === segCount - 1) {
        const endPost = new THREE.BoxGeometry(0.11, 0.84, 0.11);
        endPost.translate(xm1, y1 + 0.42, rz);
        woodGeos.push(applyPlanarUVs(endPost, 0.7));
      }
    }
  }

  // Smooth continuous arched handrails via TubeGeometry (zero segmented box overlap corners)
  for (const sideZ of [-1, 1] as const) {
    const rz = zc + sideZ * (bridgeWidth * 0.5 - 0.06);
    for (const hOff of [0.76, 0.38]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        pts.push(
          new THREE.Vector3(
            THREE.MathUtils.lerp(x0, x1, t),
            0.62 + Math.sin(t * Math.PI) * 0.24 + hOff,
            rz,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.TubeGeometry(curve, 16, hOff > 0.5 ? 0.044 : 0.032, 6, false).toNonIndexed();
      woodGeos.push(applyPlanarUVs(tube, 0.8));
    }
  }

  // Stone abutments at X = 18.1 and X = 24.9
  for (const ax of [18.05, 24.95]) {
    const ab = new THREE.BoxGeometry(0.45, 0.72, bridgeWidth + 0.25);
    ab.translate(ax, 0.26, zc);
    curbGeos.push(applyPlanarUVs(ab, 1.0));
  }
}

export type BuiltV74RoadNetwork = {
  group: THREE.Group;
  walkableRoadMeshes: THREE.Object3D[];
  builtRoadIds: string[];
  r21TotalSteps: number;
  sl04TotalSteps: number;
  dispose: () => void;
};

export const V74_MOUNTAIN_LANTERN_POSITIONS: ReadonlyArray<readonly [number, number, number]> = [
  [-1.92, 3.12, -64.05],
  [1.92, 3.12, -64.05],
  [-3.45, 7.202, -98.2],
  [20.6, 11.722, -118.0],
  [-20.6, 17.654, -138.0],
  [20.6, 23.586, -158.0],
  [-20.6, 29.222, -176.0],
  [16.6, 34.162, -191.0],
  [-10.65, 38.0, -205.55],
  [-5.35, 38.0, -205.55],
  [-16.2, 6.601, -91.75],
];

/**
 * 构建 V7.4 全寺 40 条零闪烁连续道路网络：
 * - 单一连续斜接带状网格（消除分段盒重影与共面重叠）
 * - 严格高程分层（御道/主道 +0.052m、花岗石阶 +0.042m、南北青石道 +0.024m、东西横道 +0.032m、外环/廊道 +0.018m）
 * - 完整 148 级通天云径实体石阶 + 歇脚坪 + 护石边沿 + 山道木护栏与石灯
 * - 东北莲池拱桥（R12-LP 跨 POND-LOTUS-01 通向 #23 水榭）
 */
export function buildV74RoadNetwork(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV74RoadNetwork {
  const group = new THREE.Group();
  group.name = "v74-road-network-40";
  const disposables: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const walkableRoadMeshes: THREE.Object3D[] = [];
  const builtRoadIds: string[] = [];

  const imperialGeos: THREE.BufferGeometry[] = [];
  const flagstoneGeos: THREE.BufferGeometry[] = [];
  const bluestoneNSGeos: THREE.BufferGeometry[] = [];
  const bluestoneEWGeos: THREE.BufferGeometry[] = [];
  const cloisterGeos: THREE.BufferGeometry[] = [];
  const earthTrailGeos: THREE.BufferGeometry[] = [];
  const stairTreadGeos: THREE.BufferGeometry[] = [];
  const stairRiserGeos: THREE.BufferGeometry[] = [];
  const stairCheekGeos: THREE.BufferGeometry[] = [];
  const handrailWoodGeos: THREE.BufferGeometry[] = [];

  // Strict non-coplanar Y hierarchy (all safely above base courtyard pads at +0.000m)
  const Y_TIER_CLOISTER = 0.018;
  const Y_TIER_BLUESTONE_NS = 0.024;
  const Y_TIER_BLUESTONE_EW = 0.032;
  const Y_TIER_FLAGSTONE = 0.042;
  const Y_TIER_IMPERIAL = 0.052;

  let r21TotalSteps = 0;
  let sl04TotalSteps = 0;

  // 1. Build ALL unified road stair flights, mitered curbed landings, ribbons & handrails from SSOT master
  for (const fl of V74_ROAD_STAIR_MASTER.flights) {
    const built = buildUnifiedStairFlight({
      id: fl.id,
      label: fl.label,
      start: fl.start,
      end: fl.end,
      width: fl.width,
      stepCount: fl.stepCount,
      topBias: fl.topBias,
      withCheeks: true,
      cheekWidth: fl.cheekWidth,
      cheekAboveTread: fl.cheekAboveTread,
      skirtDepth: 0.38,
      withEndPiers: false,
    });
    stairTreadGeos.push(...built.treadGeos);
    stairRiserGeos.push(...built.riserGeos);
    stairCheekGeos.push(...built.cheekGeos, ...built.pierGeos);
    if (fl.roadId === "R21") r21TotalSteps += fl.stepCount;
    if (fl.roadId === "SL-04") sl04TotalSteps += fl.stepCount;
  }

  for (const land of V74_ROAD_STAIR_MASTER.landings) {
    const hints = [land.entryNormalHint, land.exitNormalHint, land.spurNormalHint].filter(
      (h): h is [number, number] => Boolean(h),
    );
    const builtLand = buildMiteredLandingPolygon({
      id: land.id,
      label: land.label,
      points: land.points,
      topY: land.topY,
      thickness: 0.36,
      curbWidth: land.curbWidth,
      curbHeight: land.curbHeight,
      curbEdgeFilter: (_mid, nOut) => {
        if (land.openAllEdges) return false;
        for (const h of hints) {
          if (nOut[0] * h[0] + nOut[1] * h[1] > 0.94) return false;
        }
        return true;
      },
    });
    flagstoneGeos.push(builtLand.topGeo);
    stairRiserGeos.push(builtLand.baseSkirtGeo);
    stairCheekGeos.push(...builtLand.curbGeos);
  }

  for (const rp of V74_ROAD_STAIR_MASTER.ramps) {
    const builtRamp = buildSlopedRampDeckAndCurbs(rp);
    flagstoneGeos.push(builtRamp.deckGeo);
    stairRiserGeos.push(builtRamp.skirtGeo);
    stairCheekGeos.push(...builtRamp.curbGeos);
  }

  for (const rb of V74_ROAD_STAIR_MASTER.ribbons) {
    const g = buildContinuousRibbonGeometry(rb.points, rb.width, rb.topOffsetY, rb.thickness ?? 0.08);
    if (rb.roadId === "R20") {
      earthTrailGeos.push(g);
    } else if (rb.roadId === "R14") {
      imperialGeos.push(g);
    } else if (rb.roadId === "R19-EB") {
      bluestoneNSGeos.push(g);
    } else {
      flagstoneGeos.push(g);
    }
  }

  const placedHandrailPostKeys = new Set<string>();
  for (const seg of V74_ROAD_STAIR_MASTER.handrailSegments) {
    buildSegmentedHandrail(
      seg.start,
      seg.end,
      seg.offsetSide,
      seg.topBias,
      handrailWoodGeos,
      stairCheekGeos,
      placedHandrailPostKeys,
    );
  }

  // 2. Build remaining flat/courtyard/bridge segments from V74_ROADS (zero collinear overlaps!)
  const masterHandledIds = new Set(["R01", "R14", "SL-04", "R21", "R19-W", "R19-E", "R19-EB", "R20"]);
  for (const r of V74_ROADS) {
    builtRoadIds.push(r.id);

    if (masterHandledIds.has(r.id)) {
      continue;
    }

    if (r.id === "R02") {
      imperialGeos.push(
        buildContinuousRibbonGeometry([[0, 0, 74.0], [0, 0, 53.5]], r.width, Y_TIER_IMPERIAL),
        buildContinuousRibbonGeometry([[0, 0, 53.5], [0, 0, 51.5]], 5.2, Y_TIER_IMPERIAL),
      );
      flagstoneGeos.push(
        buildContinuousRibbonGeometry([[-7.9, 0, 51.5], [-7.9, 0, 56.5]], 3.2, Y_TIER_FLAGSTONE),
        buildContinuousRibbonGeometry([[7.9, 0, 51.5], [7.9, 0, 56.5]], 3.2, Y_TIER_FLAGSTONE),
      );
      continue;
    }

    if (r.id === "R05-W" || r.id === "R05-E") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_BLUESTONE_NS),
      );
      continue;
    }

    if (r.id === "R04") {
      // Exact abutting joints matching #01 north (Z=40.5) stairs & forecourt #10 plaza split (Z=38.2) -> zero Z-fighting
      flagstoneGeos.push(
        buildContinuousRibbonGeometry([[0, 0, 40.5], [0, 0, 38.2]], 5.2, Y_TIER_FLAGSTONE),
        buildContinuousRibbonGeometry([[-7.9, 0, 40.5], [-7.9, 0, 39.6]], 3.2, Y_TIER_FLAGSTONE),
        buildContinuousRibbonGeometry([[7.9, 0, 40.5], [7.9, 0, 39.6]], 3.2, Y_TIER_FLAGSTONE),
      );
      continue;
    }

    if (r.id === "R05") {
      imperialGeos.push(
        buildContinuousRibbonGeometry([[0, 0, 33.6], [0, 0, 31.3]], r.width, Y_TIER_IMPERIAL),
        buildContinuousRibbonGeometry([[0, 0, 31.3], [0, 0, 30.1]], 5.28, Y_TIER_IMPERIAL),
      );
      continue;
    }

    if (r.id === "R07") {
      continue;
    }

    if (r.id === "R08") {
      imperialGeos.push(
        buildContinuousRibbonGeometry([[0, 0, 17.9], [0, 0, 16.7]], 5.28, Y_TIER_IMPERIAL),
        buildContinuousRibbonGeometry([[0, 0, 16.7], [0, 0, -12.6]], r.width, Y_TIER_IMPERIAL),
        buildContinuousRibbonGeometry([[0, 0, -12.6], [0, 0, -15.66]], 5.4, Y_TIER_IMPERIAL),
      );
      continue;
    }

    if (r.id === "R11-W") {
      flagstoneGeos.push(
        buildContinuousRibbonGeometry([[-2.7, 0, -14.5], [-13.5, 0, -14.5]], r.width, Y_TIER_FLAGSTONE),
        buildContinuousRibbonGeometry([[-13.5, 0, -14.5], [-14.64, 0, -14.5]], 4.28, Y_TIER_FLAGSTONE),
      );
      continue;
    }

    if (r.id === "R11-E") {
      flagstoneGeos.push(
        buildContinuousRibbonGeometry([[2.7, 0, -14.5], [11.5, 0, -14.5]], r.width, Y_TIER_FLAGSTONE),
        buildContinuousRibbonGeometry([[11.5, 0, -14.5], [12.3, 0, -14.5]], 3.9, Y_TIER_FLAGSTONE),
      );
      continue;
    }

    if (r.id === "R12-LP") {
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry(
          [[11.62, 0, -32.0], [16.5, 0, -32.0], [16.5, 0, -29.5]],
          r.width,
          Y_TIER_BLUESTONE_EW,
        ),
      );
      buildLotusPondBridge({
        curbGeos: stairCheekGeos,
        woodGeos: handrailWoodGeos,
        stairTreadGeos,
      });
      continue;
    }

    // Visual overlap elimination for loop / branch junctions (zero Z-fighting!)
    if (r.id === "R06-LoopW") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry(
          [[-5.5, 0, 37.6], [-5.5, 0, 39.6], [-12.9, 0, 39.6], [-12.9, 0, 37.6]],
          r.width,
          Y_TIER_BLUESTONE_NS,
        ),
      );
      continue;
    }
    if (r.id === "R06-LoopE") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry(
          [[5.5, 0, 37.6], [5.5, 0, 39.6], [12.9, 0, 39.6], [12.9, 0, 37.6]],
          r.width,
          Y_TIER_BLUESTONE_NS,
        ),
      );
      continue;
    }
    if (r.id === "R10-MW") {
      cloisterGeos.push(
        buildContinuousRibbonGeometry([[-6.5, 0, 13.4], [-6.5, 0, -4.1]], r.width, Y_TIER_CLOISTER),
      );
      continue;
    }
    if (r.id === "R10-ME") {
      cloisterGeos.push(
        buildContinuousRibbonGeometry([[5.6, 0, 13.4], [5.6, 0, -4.1]], r.width, Y_TIER_CLOISTER),
      );
      continue;
    }
    if (r.id === "R03-WS" || r.id === "R03-ES") {
      const sign = r.id === "R03-WS" ? -1 : 1;
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry([[sign * 1.9, 0, 56.5], [sign * 8.31, 0, 56.5]], 2.44, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R18-W" || r.id === "R18-E") {
      flagstoneGeos.push(buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_FLAGSTONE));
      continue;
    }
    if (r.id === "R16-W") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry([[-12.0, 1.2, -44.54], [-12.0, 1.2, -55.0], [-1.64, 1.2, -55.0]], r.width, Y_TIER_BLUESTONE_NS),
      );
      continue;
    }
    if (r.id === "R16-E") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry([[11.5, 1.2, -44.54], [11.5, 1.2, -55.0], [1.64, 1.2, -55.0]], r.width, Y_TIER_BLUESTONE_NS),
      );
      continue;
    }
    if (r.id === "R15-W") {
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry(
          [[-2.24, 1.2, -38.36], [-12.0, 1.2, -38.36], [-12.0, 1.2, -43.5], [-14.8, 1.2, -43.5]],
          2.08,
          Y_TIER_BLUESTONE_EW,
        ),
        buildContinuousRibbonGeometry([[-14.8, 1.2, -43.5], [-15.64, 1.2, -43.5]], 3.28, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R15-E") {
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry(
          [[2.24, 1.2, -38.36], [11.5, 1.2, -38.36], [11.5, 1.2, -43.5], [12.9, 1.2, -43.5]],
          2.08,
          Y_TIER_BLUESTONE_EW,
        ),
        buildContinuousRibbonGeometry([[12.9, 1.2, -43.5], [14.04, 1.2, -43.5]], 3.28, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R06-W") {
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry([[-4.95, 0, 36.5], [-5.5, 0, 36.5], [-5.5, 0, 32.4], [-12.9, 0, 32.4], [-12.9, 0, 36.5], [-21.4, 0, 36.5]], r.width, Y_TIER_BLUESTONE_EW),
        buildContinuousRibbonGeometry([[-21.4, 0, 36.5], [-22.64, 0, 36.5]], 3.48, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R06-E") {
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry([[4.95, 0, 36.5], [5.5, 0, 36.5], [5.5, 0, 32.4], [12.9, 0, 32.4], [12.9, 0, 36.5], [20.5, 0, 36.5]], r.width, Y_TIER_BLUESTONE_EW),
        buildContinuousRibbonGeometry([[20.5, 0, 36.5], [21.44, 0, 36.5]], 3.08, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R10-W") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry([[-20.8, 0, 35.4], [-20.8, 0, 20.0], [-20.8, 0, 3.0], [-20.8, 0, -5.2]], r.width, Y_TIER_BLUESTONE_NS),
        buildContinuousRibbonGeometry([[-11.5, 0, -6.3], [-11.5, 0, -13.4]], r.width, Y_TIER_BLUESTONE_NS),
      );
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry([[-22.4, 0, 20.0], [-22.64, 0, 20.0]], 3.28, Y_TIER_BLUESTONE_EW),
        buildContinuousRibbonGeometry([[-22.4, 0, 3.0], [-22.64, 0, 3.0]], 3.48, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R10-E") {
      bluestoneNSGeos.push(
        buildContinuousRibbonGeometry([[19.2, 0, 35.4], [19.2, 0, 20.0], [19.2, 0, 3.0], [19.2, 0, -5.2]], r.width, Y_TIER_BLUESTONE_NS),
        buildContinuousRibbonGeometry([[10.52, 0, -6.3], [10.52, 0, -13.4]], r.width, Y_TIER_BLUESTONE_NS),
      );
      bluestoneEWGeos.push(
        buildContinuousRibbonGeometry([[20.55, 0, 20.0], [21.14, 0, 20.0]], 3.48, Y_TIER_BLUESTONE_EW),
        buildContinuousRibbonGeometry([[20.55, 0, 3.0], [21.24, 0, 3.0]], 3.28, Y_TIER_BLUESTONE_EW),
        buildContinuousRibbonGeometry([[20.3, 0, 12.0], [34.5, 0, 12.0]], 2.8, Y_TIER_BLUESTONE_EW),
      );
      continue;
    }
    if (r.id === "R23-MEDITATION") {
      flagstoneGeos.push(
        buildContinuousRibbonGeometry([[34.5, 0, 12.0], [37.8, 0, 12.0]], 2.8, Y_TIER_FLAGSTONE),
      );
      const r23Built = buildUnifiedStairFlight({
        id: "R23-MEDITATION-stairs",
        label: "东禅门至静修院石阶",
        start: [37.8, Y_TIER_FLAGSTONE, 12.0],
        end: [39.8, 0.6, 12.0],
        width: 2.8,
        stepCount: 4,
        topBias: 0.0,
        withCheeks: true,
        cheekWidth: 0.24,
        cheekAboveTread: 0.14,
        skirtDepth: 0.4,
        withEndPiers: false,
      });
      stairTreadGeos.push(...r23Built.treadGeos);
      stairRiserGeos.push(...r23Built.riserGeos);
      stairCheekGeos.push(...r23Built.cheekGeos, ...r23Built.pierGeos);
      continue;
    }
    if (r.id === "R22") {
      continue;
    }

    const isEW =
      r.id === "R09" ||
      r.id === "R09-N" ||
      r.id === "R13";

    if (r.surfaceMaterial === "granite-imperial") {
      imperialGeos.push(buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_IMPERIAL));
    } else if (r.surfaceMaterial === "granite-flagstone" || r.surfaceMaterial === "mountain-granite") {
      flagstoneGeos.push(buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_FLAGSTONE));
    } else if (isEW) {
      bluestoneEWGeos.push(buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_BLUESTONE_EW));
    } else {
      bluestoneNSGeos.push(buildContinuousRibbonGeometry(r.waypoints, r.width, Y_TIER_BLUESTONE_NS));
    }
  }

  // Mountain stone trail lanterns placed strictly outside curbed landings & stairs
  const trailLanternGeos: THREE.BufferGeometry[] = [];
  const lanternGlowGeos: THREE.BufferGeometry[] = [];
  for (const [lx, ly, lz] of V74_MOUNTAIN_LANTERN_POSITIONS) {
    trailLanternGeos.push(
      applyPlanarUVs(new THREE.BoxGeometry(0.46, 1.04, 0.46).translate(lx, ly - 0.34, lz)),
      applyPlanarUVs(new THREE.CylinderGeometry(0.1, 0.13, 0.95, 8).translate(lx, ly + 0.62, lz)),
      applyPlanarUVs(
        new THREE.ConeGeometry(0.42, 0.28, 4).rotateY(Math.PI * 0.25).translate(lx, ly + 1.48, lz),
      ),
    );
    lanternGlowGeos.push(
      applyPlanarUVs(new THREE.BoxGeometry(0.28, 0.26, 0.28).translate(lx, ly + 1.22, lz)),
    );
  }

  const makeRoadMat = (
    src: THREE.MeshStandardMaterial,
    snowTag: string,
    maxCover = 0.9,
  ) => {
    const m = src.clone();
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    injectV74SnowOnBeforeCompile(m, {
      tag: snowTag,
      checkShelter: true,
      maxCover,
    });
    ownedMaterials.push(m);
    return m;
  };

  const roadImperialMat = makeRoadMat(materials.base.walkwayStone, "road-imperial", 0.88);
  const roadFlagstoneMat = makeRoadMat(materials.base.walkwayStone, "road-flagstone", 0.9);
  const roadBluestoneMat = makeRoadMat(materials.base.bluestone, "road-bluestone", 0.9);
  const roadEarthMat = makeRoadMat(materials.earthTrail, "road-earth", 0.92);

  const commitBucket = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    walkable = true,
  ) => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = !walkable && castShadow;
    group.add(mesh);
    if (walkable) {
      mesh.userData.isWalkableFloor = true;
      walkableRoadMeshes.push(mesh);
    }
  };

  commitBucket(imperialGeos, roadImperialMat, "v74-roads-imperial-axis", true);
  commitBucket(flagstoneGeos, roadFlagstoneMat, "v74-roads-granite-flagstones", true);
  commitBucket(bluestoneEWGeos, roadBluestoneMat, "v74-roads-bluestone-ew", true);
  commitBucket(bluestoneNSGeos, roadBluestoneMat, "v74-roads-bluestone-ns", true);
  commitBucket(cloisterGeos, roadBluestoneMat, "v74-roads-cloister-stone", true);
  commitBucket(earthTrailGeos, roadEarthMat, "v74-roads-mountain-loop", true);
  commitBucket(stairTreadGeos, materials.stairTread, "v74-roads-stair-treads", true);
  commitBucket(stairRiserGeos, materials.stairRiser, "v74-roads-stair-risers", false);
  commitBucket(
    [...stairCheekGeos, ...trailLanternGeos],
    materials.stairCheek,
    "v74-roads-stair-cheeks-curbs",
    false,
  );
  commitBucket(handrailWoodGeos, materials.base.timberCrimson, "v74-roads-mountain-handrails", false);
  commitBucket(lanternGlowGeos, materials.base.lanternSilk, "v74-roads-trail-lantern-glow", false);

  return {
    group,
    walkableRoadMeshes,
    builtRoadIds,
    r21TotalSteps,
    sl04TotalSteps,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
