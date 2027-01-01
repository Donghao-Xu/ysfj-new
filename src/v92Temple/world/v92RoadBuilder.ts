import * as THREE from "three";
import type {
  V92ConstructionBundle,
  V92ErrataRoadRecord,
} from "../data/errataDataLoader";
import type { V92MaterialLibrary } from "./v92Materials";
import {
  evaluateStairStepTopY,
  makeOrientedWalkableQuad,
  makeRectWalkable,
  type V92CollisionBox,
  type V92WalkableSurface,
  type V92ZoneNameBounds,
} from "./v92WorldTypes";
import {
  V93_AXIS_SIDE_ROAD_X,
  V93_EAST_SHIFT_M,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_DEPTH_M,
  V93_SUMMIT_ELEVATION_Y,
  V93_SUMMIT_SOUTH_EDGE_Z,
  V93_SUMMIT_WIDTH_M,
  V93_VR16W_X,
  V93_VR17E_EAST_EDGE_X,
  V93_VR17E_X,
  getSmoothedVr21Points,
  type V93SmoothedTrailPoint,
} from "../data/v93ExpandedMasterplan";
import { batchStaticMeshesByMaterial } from "./v92StaticBatcher";

export interface V92RoadBuildResult {
  group: THREE.Group;
  builtRoadIds: string[];
  skippedRoadIds: string[];
  walkables: V92WalkableSurface[];
  colliders: V92CollisionBox[];
  zoneNames: V92ZoneNameBounds[];
  stairStepCount: number;
  guardrailSegments: number;
  dispose: () => void;
}

interface RoadSegmentSpec {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  steps?: number;
  widthM?: number;
  forcePriority?: number;
}

function pickRoadMaterial(
  surface: string,
  mats: V92MaterialLibrary,
): THREE.MeshStandardMaterial {
  // Unify EVERY formal temple road (except VR21 通天云径) to the user's reference 3-band weathered flagstone road!
  if (mats.roadPathStone) return mats.roadPathStone;
  switch (surface) {
    case "granite-imperial":
      return mats.graniteImperial;
    case "granite-flagstone":
      return mats.graniteFlagstone;
    case "bluestone":
      return mats.bluestone;
    case "cloister-stone":
      return mats.cloisterStone;
    case "bamboo-moss-stone":
      return mats.bambooMossStone;
    case "mountain-granite":
      return mats.mountainGranite;
    default:
      return mats.graniteFlagstone;
  }
}

/**
 * Deterministic vertical micro-layer offset by road hierarchy so intersecting
 * or abutting paving slabs NEVER share coplanar Y (eliminates Z-fighting!).
 */
function roadLayerLiftY(road: V92ErrataRoadRecord, _roadIdx: number): number {
  if (road.category === "imperial-axis") return 0.096;
  if (road.id === "VR17E") return 0.078;
  if (road.category === "fire-lane") return 0.060;
  if (road.id === "VR02-REST") return 0.042;
  if (road.category === "courtyard-cross") return 0.042;
  if (road.category === "garden-waterfront") return 0.024;
  return 0.024;
}

/**
 * Computes rendered segments for a road record while enforcing all approved
 * errata rules (shared corridors, trimmed ends, and portal ownership).
 */
function resolveRenderedSegments(road: V92ErrataRoadRecord): RoadSegmentSpec[] {
  const wp = road.waypoints;
  if (wp.length < 2) return [];

  // VR02-REST: continues seamlessly from VR02-E (4.0m wide) past #30 east stele pavilion straight to #32 west door!
  if (road.id === "VR02-REST") {
    return [
      { ax: 17.8, ay: 0, az: 202, bx: 76.3, by: 0, bz: 202, widthM: 4.0, forcePriority: 3 },
    ];
  }

  // VR17E: eliminate redundant parallel south road (x=18..71, z=210) & orphan north stub (x=18, z=196..210).
  // Branches cleanly southward from VR02-REST at x=71.0 (just west of #32) to skirt #32, with flush 90° corners!
  if (road.id === "VR17E") {
    return [
      { ax: 71.0, ay: 0, az: 202, bx: 71.0, by: 0, bz: 212.75, widthM: 4.0, forcePriority: 4 },
      { ax: 69.0, ay: 0, az: 210, bx: 170.75, by: 0, bz: 210, forcePriority: 4 },
      { ax: 168, ay: 0, az: 212.75, bx: 168, by: 0, bz: -42, forcePriority: 4 },
      { ax: 168, ay: 0, az: -42, bx: 168, by: 2.4, bz: -54, forcePriority: 4 },
      { ax: 168, ay: 2.4, az: -54, bx: 168, by: 2.4, bz: -138, forcePriority: 4 },
      { ax: 168, ay: 2.4, az: -138, bx: 168, by: 2.71, bz: -143, forcePriority: 4 },
    ];
  }

  // VR18-POND: split across V9.5 VR17E corridor at Z=-36.5 (clears #04 north edge & duplicate VR12-E segment!)
  if (road.id === "VR18-POND") {
    const px = 68 + V93_EAST_SHIFT_M;
    return [
      { ax: V93_AXIS_SIDE_ROAD_X, ay: 0, az: -36.5, bx: V93_VR17E_X - 2.75, by: 0, bz: -36.5 },
      { ax: V93_VR17E_EAST_EDGE_X, ay: 0, az: -36.5, bx: px, by: 0, bz: -36.5 },
      { ax: px, ay: 0, az: -36.5, bx: px, by: 0, bz: -52 },
      { ax: px, ay: 0, az: -52, bx: px, by: 0, bz: -89.5 },
    ];
  }

  // VR14-W / VR14-E: trim ends strictly at X=±1.90 so #24 south stair/forecourt owns X[-1.9,1.9]
  if (road.id === "VR14-W") {
    const segs: RoadSegmentSpec[] = [];
    for (let i = 0; i < wp.length - 1; i++) {
      const a = wp[i];
      const b = wp[i + 1];
      if (i === wp.length - 2) {
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: -1.9, by: 2.4, bz: -138.8 });
      } else {
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2] });
      }
    }
    return segs;
  }
  if (road.id === "VR14-E") {
    const segs: RoadSegmentSpec[] = [];
    for (let i = 0; i < wp.length - 1; i++) {
      const a = wp[i];
      const b = wp[i + 1];
      if (i === wp.length - 2) {
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: 1.9, by: 2.4, bz: -138.8 });
      } else {
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2] });
      }
    }
    return segs;
  }

  // VR19-GATE: #24 owns Z in [-146.25, -137.5]; render only north apron from Z=-146.25 to Z=-154
  if (road.id === "VR19-GATE") {
    return [
      { ax: 0, ay: 3.082, az: -146.25, bx: 0, by: 3.392, bz: -154.0, forcePriority: 3 },
    ];
  }

  // VR07: #02 owns stylobate Z in [84, 106]; ends cleanly at rear edge of #38 plaza (Z=132.5)
  if (road.id === "VR07") {
    return [{ ax: 0, ay: 0, az: 132.5, bx: 0, by: 0, bz: 106.0 }];
  }

  // VR04: #01 owns stylobate Z in [161, 179]; ends cleanly at south edge of #38 forecourt (Z=144.0)
  if (road.id === "VR04") {
    return [{ ax: 0, ay: 0, az: 161.0, bx: 0, by: 0, bz: 144.0 }];
  }

  // VR21: natural meandering mountain earth trail (`通天云径`) — rendered via continuous ribbon mesh
  if (road.id === "VR21") {
    const pts = getSmoothedVr21Points();
    const segs: RoadSegmentSpec[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      segs.push({
        ax: a.x,
        ay: a.y,
        az: a.z,
        bx: b.x,
        by: b.y,
        bz: b.z,
        steps: 0,
        widthM: (a.widthM + b.widthM) * 0.5,
        forcePriority: 5,
      });
    }
    return segs;
  }

  // VR13: grand central stairway from VR12 (Y=0.3, Z=-43.5) up exact slope to upper terrace (Y=2.4, Z=-55.5)
  if (road.id === "VR13") {
    return [
      { ax: 0, ay: 0.3, az: -43.5, bx: 0, by: 0.7, bz: -45.5 },
      { ax: 0, ay: 0.7, az: -45.5, bx: 0, by: 2.4, bz: -55.5, steps: 16, forcePriority: 4 },
    ];
  }

  const segs: RoadSegmentSpec[] = [];
  let slopedTotal = 0;
  for (let i = 0; i < wp.length - 1; i++) {
    const dy = Math.abs(wp[i + 1][1] - wp[i][1]);
    if (dy > 0.05) slopedTotal += dy;
  }
  for (let i = 0; i < wp.length - 1; i++) {
    const a = wp[i];
    const b = wp[i + 1];
    const dy = Math.abs(b[1] - a[1]);
    const steps =
      road.stepCount > 0 && dy > 0.05 && slopedTotal > 0
        ? Math.max(1, Math.round((dy / slopedTotal) * road.stepCount))
        : 0;
    segs.push({
      ax: a[0],
      ay: a[1],
      az: a[2],
      bx: b[0],
      by: b[1],
      bz: b[2],
      steps,
      forcePriority: road.id === "VR17E" ? 4 : undefined,
    });
  }
  return segs;
}

function createRoadSlabMesh(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  widthM: number,
  thicknessM: number,
  yLiftM: number,
  material: THREE.MeshStandardMaterial,
  repeatPerMeter = 0.25,
): THREE.Mesh {
  const dx = bx - ax;
  const dz = bz - az;
  const dy = by - ay;
  const horizLen = Math.hypot(dx, dz);
  const fullLen = Math.hypot(horizLen, dy);

  const geo = new THREE.BoxGeometry(widthM, thicknessM, fullLen);
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  const uScale = Math.max(0.5, widthM * repeatPerMeter);
  const vScale = Math.max(0.5, fullLen * repeatPerMeter);
  const roadTileLenM = 4.2;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(norm.getY(i)) > 0.5) {
      // Top/bottom road face: keep U strictly [0, 1] across width so outer curbs & center spine stay centered!
      uv.setXY(i, uv.getX(i), uv.getY(i) * Math.max(0.5, fullLen / roadTileLenM));
    } else {
      uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
    }
  }
  uv.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(
    (ax + bx) * 0.5,
    (ay + by) * 0.5 + yLiftM - thicknessM * 0.5,
    (az + bz) * 0.5,
  );
  mesh.rotation.order = "YXZ";
  mesh.rotation.y = Math.atan2(dx, dz);
  mesh.rotation.x = -Math.atan2(dy, horizLen);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Adds a stone staircase along A -> B whose visual step tops match
 * `evaluateStairStepTopY(t, ay, by, steps)` millimeter-for-millimeter.
 */
function buildStairFlight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  widthM: number,
  steps: number,
  treadMat: THREE.MeshStandardMaterial,
  parent: THREE.Group,
  geometries: THREE.BufferGeometry[],
) {
  const count = Math.max(1, steps);
  const dx = bx - ax;
  const dz = bz - az;
  const dy = by - ay;
  const horizLen = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const treadD = horizLen / count;
  const riserH = Math.abs(dy) / count;
  const baseMinY = Math.min(ay, by) - 0.42;

  const stepGeo = new THREE.BoxGeometry(widthM, 1, treadD + 0.015);
  geometries.push(stepGeo);
  const inst = new THREE.InstancedMesh(stepGeo, treadMat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const t0 = i / count;
    const t1 = (i + 1) / count;
    const tm = (t0 + t1) * 0.5;
    // Exact step-top height identical to evaluateStairStepTopY!
    const topY = dy >= 0 ? ay + t1 * dy : ay + t0 * dy;
    const h = Math.max(riserH + 0.08, topY - baseMinY);
    dummy.position.set(ax + dx * tm, topY - h * 0.5, az + dz * tm);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.receiveShadow = true;
  inst.castShadow = false;
  parent.add(inst);
}

/**
 * Builds a SINGLE CONTINUOUS watertight terrain-hugging ribbon mesh for VR21 (通天云径):
 * - Smooth curved top dirt tread following the exact Catmull-Rom centerline (zero breaks or wedge gaps!)
 * - Soft beveled earth/moss shoulders sloping organically down 2.2m beneath the mountain terrain surface
 *   so zero floating underside gaps or sharp rectangular curbs appear from any angle.
 */
function buildVr21ContinuousTrailMesh(
  pts: readonly V93SmoothedTrailPoint[],
  layerY: number,
  heightFn: (x: number, z: number) => number,
  earthMat: THREE.MeshStandardMaterial,
  rockMat: THREE.MeshStandardMaterial,
  parent: THREE.Group,
  geometries: THREE.BufferGeometry[],
) {
  const n = pts.length;
  if (n < 2) return;

  // Cross-section profile: 6 vertices per station across trail & soft earthen shoulders:
  // 0: left buried skirt bottom, 1: left mid slope shoulder, 2: left tread edge,
  // 3: right tread edge, 4: right mid slope shoulder, 5: right buried skirt bottom
  const cols = 6;
  const topPos: number[] = [];
  const topUv: number[] = [];
  const topIdx: number[] = [];
  const skirtPos: number[] = [];
  const skirtUv: number[] = [];
  const skirtIdx: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tlen = Math.hypot(tx, tz) || 1;
    tx /= tlen;
    tz /= tlen;
    const nx = -tz;
    const nz = tx;

    const hw = p.widthM * 0.5;
    // Keep tread cleanly flush across the final arrival seam onto PLAT01 (no drooping gap!)
    const midOff = hw + 0.85;
    const botOff = hw + 2.45;

    const treadY = p.y + layerY;
    const lmX = p.x - nx * midOff;
    const lmZ = p.z - nz * midOff;
    const rmX = p.x + nx * midOff;
    const rmZ = p.z + nz * midOff;
    const lbX = p.x - nx * botOff;
    const lbZ = p.z - nz * botOff;
    const rbX = p.x + nx * botOff;
    const rbZ = p.z + nz * botOff;

    const lmY = Math.min(treadY - 0.28, heightFn(lmX, lmZ) - 0.16);
    const rmY = Math.min(treadY - 0.28, heightFn(rmX, rmZ) - 0.16);
    const lbY = Math.min(treadY - 4.2, heightFn(lbX, lbZ) - 4.2);
    const rbY = Math.min(treadY - 4.2, heightFn(rbX, rbZ) - 4.2);

    const vCoord = p.s * 0.58;
    // Continuous stone-and-earth tread strip (2 verts per station)
    topPos.push(
      p.x - nx * hw, treadY, p.z - nz * hw,
      p.x + nx * hw, treadY, p.z + nz * hw,
    );
    topUv.push(0, vCoord, 1.45, vCoord);

    // Soft sloped earthen embankment shoulders wrapping deeply into steep cliff terrain (zero Z-fighting!)
    skirtPos.push(
      lbX, lbY, lbZ,
      lmX, lmY, lmZ,
      p.x - nx * (hw + 0.04), treadY - 0.12, p.z - nz * (hw + 0.04),
      p.x + nx * (hw + 0.04), treadY - 0.12, p.z + nz * (hw + 0.04),
      rmX, rmY, rmZ,
      rbX, rbY, rbZ,
    );
    skirtUv.push(
      0, vCoord,
      0.35, vCoord,
      0.65, vCoord,
      0.65, vCoord,
      0.35, vCoord,
      0, vCoord,
    );
  }

  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    topIdx.push(a, c, b, b, c, d);

    const s0 = i * cols;
    const s1 = (i + 1) * cols;
    // Left bank quads (0-1, 1-2)
    skirtIdx.push(s0 + 0, s1 + 0, s0 + 1, s0 + 1, s1 + 0, s1 + 1);
    skirtIdx.push(s0 + 1, s1 + 1, s0 + 2, s0 + 2, s1 + 1, s1 + 2);
    // Right bank quads (3-4, 4-5)
    skirtIdx.push(s0 + 3, s1 + 3, s0 + 4, s0 + 4, s1 + 3, s1 + 4);
    skirtIdx.push(s0 + 4, s1 + 4, s0 + 5, s0 + 5, s1 + 4, s1 + 5);
  }

  const treadGeo = new THREE.BufferGeometry();
  treadGeo.setAttribute("position", new THREE.Float32BufferAttribute(topPos, 3));
  treadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(topUv, 2));
  treadGeo.setIndex(topIdx);
  treadGeo.computeVertexNormals();
  // Ensure every tread normal points upward (+Y)
  const tNorm = treadGeo.attributes.normal as THREE.BufferAttribute;
  let nySum = 0;
  for (let i = 0; i < tNorm.count; i++) nySum += tNorm.getY(i);
  if (nySum < 0) {
    const idx = treadGeo.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const tmp = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, tmp);
    }
    idx.needsUpdate = true;
    treadGeo.computeVertexNormals();
  }
  treadGeo.computeBoundingSphere();
  geometries.push(treadGeo);

  earthMat.polygonOffset = true;
  earthMat.polygonOffsetFactor = -2;
  earthMat.polygonOffsetUnits = -2;
  const treadMesh = new THREE.Mesh(treadGeo, earthMat);
  treadMesh.name = "VR21_Continuous_Trail_Tread";
  treadMesh.receiveShadow = true;
  treadMesh.castShadow = false;
  treadMesh.renderOrder = 2;
  parent.add(treadMesh);

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setAttribute("uv", new THREE.Float32BufferAttribute(skirtUv, 2));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  // Orient skirt outward/upward
  const sNorm = skirtGeo.attributes.normal as THREE.BufferAttribute;
  let snySum = 0;
  for (let i = 0; i < sNorm.count; i++) snySum += sNorm.getY(i);
  if (snySum < 0) {
    const idx = skirtGeo.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const tmp = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, tmp);
    }
    idx.needsUpdate = true;
    skirtGeo.computeVertexNormals();
  }
  skirtGeo.computeBoundingSphere();
  geometries.push(skirtGeo);

  const skirtMesh = new THREE.Mesh(skirtGeo, rockMat);
  skirtMesh.name = "VR21_Continuous_Trail_Shoulders";
  skirtMesh.receiveShadow = true;
  skirtMesh.castShadow = false;
  parent.add(skirtMesh);
}

/**
 * Scatters irregular flat stepping flagstones embedded into the VR21 mountain dirt trail
 * and occasional mossy natural boulders along outer flanks (never blocking the walking lane).
 */
function addVr21NaturalTrailDressings(
  segs: RoadSegmentSpec[],
  layerY: number,
  heightFn: (x: number, z: number) => number,
  mats: V92MaterialLibrary,
  parent: THREE.Group,
  geometries: THREE.BufferGeometry[],
) {
  const stoneMatrices: THREE.Matrix4[] = [];
  const boulderMatrices: THREE.Matrix4[] = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();

  // Deterministic pseudo-random helper so headless tests & client builds stay identical
  let seed = 93021;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  segs.forEach((seg, segIdx) => {
    const dx = seg.bx - seg.ax;
    const dy = seg.by - seg.ay;
    const dz = seg.bz - seg.az;
    const hLen = Math.hypot(dx, dz);
    if (hLen < 0.8) return;
    const nx = -dz / hLen;
    const nz = dx / hLen;
    const pitch = -Math.atan2(dy, hLen);
    const yaw = Math.atan2(dx, dz);
    const w = seg.widthM ?? 3.0;

    // Tightly fitted broad irregular ancient mountain slate/sandstone slabs (matching `通天云径` reference photo)
    const stepSpacing = 0.94;
    const count = Math.max(1, Math.floor(hLen / stepSpacing));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const stagger = (i % 2 === 0 ? -1 : 1) * (0.04 + rand() * 0.08);
      const lat = stagger * Math.min(0.65, Math.max(0.18, w - 2.1));
      const sx = seg.ax + dx * t + nx * lat;
      const sy = seg.ay + dy * t + layerY - 0.032;
      const sz = seg.az + dz * t + nz * lat;
      // Broad hand-dressed polygonal flagstones spanning most of the tread
      const sW = Math.min(w * 0.92, 1.9 + rand() * 0.72);
      const sD = 0.92 + rand() * 0.28;
      const sH = 0.9 + rand() * 0.22;
      euler.set(pitch, yaw + (rand() - 0.5) * 0.14, 0, "YXZ");
      q.setFromEuler(euler);
      pos.set(sx, sy, sz);
      scale.set(sW, sH, sD);
      m4.compose(pos, q, scale);
      stoneMatrices.push(m4.clone());
    }

    // Occasional irregular mossy boulders deeply seated along outer shoulder (natural stacked edge!)
    if (segIdx % 2 === 0) {
      const bCount = Math.max(1, Math.round(hLen / 3.8));
      for (let i = 0; i < bCount; i++) {
        const t = (i + 0.15 + rand() * 0.7) / bCount;
        const side = rand() < 0.72 ? 1 : -1;
        const offset = w * 0.5 + 0.85 + rand() * 0.85;
        const bx = seg.ax + dx * t + nx * side * offset;
        const bz = seg.az + dz * t + nz * side * offset;
        const by = Math.min(seg.ay + dy * t - 0.14, heightFn(bx, bz) - 0.08);
        euler.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
        q.setFromEuler(euler);
        pos.set(bx, by, bz);
        scale.set(0.42 + rand() * 0.58, 0.30 + rand() * 0.34, 0.42 + rand() * 0.55);
        m4.compose(pos, q, scale);
        boulderMatrices.push(m4.clone());
      }
    }
  });

  // Removed brick-patterned polygonal overlay slabs on VR21 per user request;
  // keep the underlying natural stone-and-earth trail ribbon (`VR21_Continuous_Trail_Tread`) cleanly visible.
  void stoneMatrices;

  if (boulderMatrices.length > 0) {
    const boulderGeo = new THREE.DodecahedronGeometry(0.85, 1);
    geometries.push(boulderGeo);
    const boulders = new THREE.InstancedMesh(boulderGeo, mats.rockStone, boulderMatrices.length);
    boulders.name = "VR21_Shoulder_Boulders";
    boulders.receiveShadow = true;
    boulderMatrices.forEach((m, idx) => boulders.setMatrixAt(idx, m));
    boulders.instanceMatrix.needsUpdate = true;
    boulders.computeBoundingSphere();
    parent.add(boulders);
  }
}

function buildRailSide(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  sideOffsetM: number,
  heightM: number,
  material: THREE.MeshStandardMaterial,
  parent: THREE.Group,
  geometries: THREE.BufferGeometry[],
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const dy = by - ay;
  const horizLen = Math.hypot(dx, dz);
  if (horizLen < 0.3) return 0;

  const ux = dx / horizLen;
  const uz = dz / horizLen;
  const nx = -uz;
  const nz = ux;
  const pAx = ax + nx * sideOffsetM;
  const pAz = az + nz * sideOffsetM;
  const pBx = bx + nx * sideOffsetM;
  const pBz = bz + nz * sideOffsetM;

  const fullLen = Math.hypot(horizLen, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, horizLen);

  const topGeo = new THREE.BoxGeometry(0.16, 0.14, fullLen);
  const midGeo = new THREE.BoxGeometry(0.11, 0.1, fullLen);
  geometries.push(topGeo, midGeo);

  const topRail = new THREE.Mesh(topGeo, material);
  topRail.position.set((pAx + pBx) * 0.5, (ay + by) * 0.5 + heightM - 0.07, (pAz + pBz) * 0.5);
  topRail.rotation.order = "YXZ";
  topRail.rotation.y = yaw;
  topRail.rotation.x = pitch;
  parent.add(topRail);

  const midRail = new THREE.Mesh(midGeo, material);
  midRail.position.set((pAx + pBx) * 0.5, (ay + by) * 0.5 + heightM * 0.52, (pAz + pBz) * 0.5);
  midRail.rotation.order = "YXZ";
  midRail.rotation.y = yaw;
  midRail.rotation.x = pitch;
  parent.add(midRail);

  const postCount = Math.max(2, Math.floor(horizLen / 2.8) + 1);
  const postGeo = new THREE.BoxGeometry(0.22, heightM + 0.18, 0.22);
  geometries.push(postGeo);
  const posts = new THREE.InstancedMesh(postGeo, material, postCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1);
    dummy.position.set(
      pAx + (pBx - pAx) * t,
      ay + (by - ay) * t + (heightM + 0.18) * 0.5 - 0.06,
      pAz + (pBz - pAz) * t,
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
  posts.computeBoundingSphere();
  parent.add(posts);

  return 1;
}

export function buildV92Roads(
  bundle: V92ConstructionBundle,
  mats: V92MaterialLibrary,
): V92RoadBuildResult {
  const group = new THREE.Group();
  group.name = "V92_Roads_60Active";

  const geometries: THREE.BufferGeometry[] = [];
  const walkables: V92WalkableSurface[] = [];
  const colliders: V92CollisionBox[] = [];
  const zoneNames: V92ZoneNameBounds[] = [];
  const builtRoadIds: string[] = [];
  const skippedRoadIds: string[] = bundle.deprecatedRoads.map((r) => r.id);

  let stairStepCount = 0;
  let guardrailSegments = 0;

  bundle.activeRoads.forEach((road, roadIdx) => {
    // VR20M merged cleanly into VR19 centerline so only one promenade runs past #27 pavilion (zero duplicate road / Z-fighting!)
    if (road.id === "VR20M") {
      builtRoadIds.push(road.id);
      return;
    }
    const segs = resolveRenderedSegments(road);
    if (segs.length === 0) {
      skippedRoadIds.push(road.id);
      return;
    }

    const roadGroup = new THREE.Group();
    roadGroup.name = `ROAD_${road.id}`;
    const mat =
      road.id === "VR21"
        ? mats.mountainEarth // natural meandering mountain earth trail
        : pickRoadMaterial(road.surface, mats);
    const layerY = roadLayerLiftY(road, roadIdx);
    const basePriority = road.id === "VR17E" ? 4 : road.category === "cloud-summit-stair" ? 5 : 2;
    const isFlatButt = road.capType === "FLAT_BUTT";
    // Approved safety update: REMOVE ALL non-safety decorative road guardrails that lacked colliders!
    // Only VR17E east embankment guardrail (with solid COL_VR17E_EAST_GUARDRAIL) & PLAT01 cliff parapet remain.
    const buildRoadRails = false;

    segs.forEach((seg, idx) => {
      const segLen = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az);
      if (segLen < 0.05) return;

      const prio = seg.forcePriority ?? basePriority;
      const dy = Math.abs(seg.by - seg.ay);
      const grade = segLen > 0.01 ? dy / segLen : 0;
      // Only genuinely steep stairways (e.g. VR13 at 20% grade) use stepped treads; gentle paths stay smooth weathered flagstones!
      const useSteps = (seg.steps ?? 0) > 0 && dy > 0.25 && grade >= 0.09;
      const segW = seg.widthM ?? road.widthM;

      const isNS = Math.abs(seg.bz - seg.az) >= Math.abs(seg.bx - seg.ax);
      const segLayerY = road.id === "VR21" || useSteps ? layerY : layerY + (isNS ? 0.018 : 0);

      if (useSteps) {
        const stairMat = mats.stairTread;
        buildStairFlight(
          seg.ax,
          seg.ay,
          seg.az,
          seg.bx,
          seg.by,
          seg.bz,
          segW,
          seg.steps!,
          stairMat,
          roadGroup,
          geometries,
        );
        stairStepCount += seg.steps!;
      } else if (road.id !== "VR21") {
        const thickness =
          road.id === "VR15N" ? 0.85 : road.id === "VR17E" ? 0.88 : dy > 0.08 ? 0.78 : 0.34;
        const slab = createRoadSlabMesh(
          seg.ax,
          seg.ay,
          seg.az,
          seg.bx,
          seg.by,
          seg.bz,
          segW,
          thickness,
          segLayerY,
          mat,
          0.25,
        );
        const wId = `WALK_${road.id}_${idx}`;
        slab.userData.roadWalkId = wId;
        slab.userData.roadLiftPrio =
          road.category === "imperial-axis"
            ? 100
            : road.id === "VR17E"
              ? 90
              : road.category === "fire-lane"
                ? 80
                : isNS
                  ? 70
                  : 60;
        slab.userData.roadBaseY = seg.ay;
        slab.userData.roadCurLift = segLayerY;
        roadGroup.add(slab);
        geometries.push(slab.geometry);
      }

      if (buildRoadRails) {
        const off = segW * 0.5 + 0.06;
        guardrailSegments += buildRailSide(
          seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz,
          off, road.guardrailHeightM, mats.stoneRailing, roadGroup, geometries,
        );
        guardrailSegments += buildRailSide(
          seg.ax, seg.ay, seg.az, seg.bx, seg.by, seg.bz,
          -off, road.guardrailHeightM, mats.stoneRailing, roadGroup, geometries,
        );
      }

      // Register EXACT walkable surface (discrete step-top height for stairs, exact visual top for slabs!)
      const walkableAy = useSteps ? seg.ay : seg.ay + segLayerY;
      const walkableBy = useSteps ? seg.by : seg.by + segLayerY;
      walkables.push(
        makeOrientedWalkableQuad({
          id: `WALK_${road.id}_${idx}`,
          label: road.name,
          priority: prio,
          kind: useSteps ? "stair" : "road",
          ax: seg.ax,
          ay: walkableAy,
          az: seg.az,
          bx: seg.bx,
          by: walkableBy,
          bz: seg.bz,
          widthM: segW,
          endPadM: isFlatButt ? 0.02 : road.id === "VR21" ? 0.24 : 0.14,
          sidePadM: road.id === "VR21" ? 0.24 : 0.12,
          overrideY: useSteps
            ? (t) => evaluateStairStepTopY(t, seg.ay, seg.by, seg.steps!)
            : undefined,
        }),
      );

      // Smooth color-matched circular stone joint cap closing diagonal bends flush with zero protruding square corners!
      if (!isFlatButt && road.id !== "VR21" && idx < segs.length - 1 && !useSteps) {
        const nextSeg = segs[idx + 1];
        const nextW = nextSeg.widthM ?? road.widthM;
        const capR = Math.min(segW, nextW) * 0.496;
        const capH = 0.34;
        const capGeo = new THREE.CylinderGeometry(capR, capR, capH, 24);
        const capUv = capGeo.attributes.uv;
        const capNorm = capGeo.attributes.normal;
        const capPos = capGeo.attributes.position;
        for (let ci = 0; ci < capUv.count; ci++) {
          if (Math.abs(capNorm.getY(ci)) > 0.5) {
            // Map top/bottom disc UVs strictly inside the neutral interior flagstone band (avoiding outer dark curb stripes!)
            const nu = (capPos.getX(ci) / Math.max(0.01, capR)) * 0.22 + 0.5;
            const nv = (capPos.getZ(ci) / Math.max(0.01, capR)) * 0.25 + 0.5;
            capUv.setXY(ci, nu, nv);
          } else {
            capUv.setXY(ci, capUv.getX(ci) * 1.2, capUv.getY(ci) * 0.2);
          }
        }
        capUv.needsUpdate = true;
        const cap = new THREE.Mesh(capGeo, mat);
        const capLift = layerY - 0.016;
        const capTopY = seg.by + capLift;
        const capWalkId = `WALK_CAP_${road.id}_${idx}`;
        cap.position.set(seg.bx, capTopY - capH * 0.5, seg.bz);
        cap.receiveShadow = true;
        cap.userData.roadWalkId = capWalkId;
        cap.userData.roadLiftPrio = 10;
        cap.userData.roadBaseY = seg.by;
        cap.userData.roadCurLift = capLift;
        cap.userData.isRoadTurnCap = true;
        roadGroup.add(cap);
        geometries.push(capGeo);
        walkables.push(
          makeRectWalkable({
            id: capWalkId,
            label: `${road.name} 转角`,
            priority: prio - 0.1,
            kind: "road",
            minX: seg.bx - capR,
            maxX: seg.bx + capR,
            minZ: seg.bz - capR,
            maxZ: seg.bz + capR,
            yFn: () => capTopY,
            pad: 0.08,
          }),
        );
      }
    });

    // Special errata T01/T06: V9.4 VR17E east fall-protection guardrail along Z in [-138, -42]
    if (road.id === "VR17E") {
      const gx = V93_VR17E_EAST_EDGE_X;
      const yAtZ = (z: number) => {
        if (z >= -32) return 0;
        if (z <= -76) return 2.4;
        return ((-32 - z) / 44) * 2.4;
      };
      for (const [za, zb] of [[-42, -76], [-76, -138]] as Array<[number, number]>) {
        guardrailSegments += buildRailSide(
          gx + 0.02, yAtZ(za), za, gx + 0.02, yAtZ(zb), zb,
          0, 1.15, mats.stoneRailing, roadGroup, geometries,
        );
      }
      const curbGeo = new THREE.BoxGeometry(0.45, 2.8, 96.0);
      const curbMesh = new THREE.Mesh(curbGeo, mats.rockStone);
      curbMesh.position.set(gx + 0.05, 0.95, -90);
      curbMesh.receiveShadow = true;
      roadGroup.add(curbMesh);
      geometries.push(curbGeo);

      colliders.push({
        id: "COL_VR17E_EAST_GUARDRAIL",
        minX: gx - 0.18,
        maxX: gx + 0.28,
        minZ: -138,
        maxZ: -42,
        minY: -0.5,
        maxY: 4.5,
        kind: "guardrail",
      });
    }

    // Special errata T03: subtle granite skirt under VR15N south edge at Z=-146.25
    if (road.id === "VR15N") {
      const skirtGeo = new THREE.BoxGeometry(24, 0.42, 0.45);
      const skirt = new THREE.Mesh(skirtGeo, mats.mountainGranite);
      skirt.position.set(0, 3.082 - 0.21, -146.28);
      skirt.receiveShadow = true;
      roadGroup.add(skirt);
      geometries.push(skirtGeo);
    }

    // Render VR21 as one continuous terrain-hugging trail ribbon + impassable stone guardrails on BOTH sides
    if (road.id === "VR21") {
      const vr21Pts = getSmoothedVr21Points(192);
      const vr21Lift = Math.max(layerY, 0.16);
      buildVr21ContinuousTrailMesh(
        vr21Pts,
        vr21Lift,
        bundle.getTerrainY,
        mats.mountainEarth,
        mats.rockStone,
        roadGroup,
        geometries,
      );
      addVr21NaturalTrailDressings(segs, vr21Lift, bundle.getTerrainY, mats, roadGroup, geometries);

      // Continuous weathered stone-post & double-rail guardrails along BOTH sides of VR21 (`通天云径`)
      // with compact overlapping impassable colliders so visitors CANNOT pass through or fall off!
      const railH = 1.05;
      const postGeo = new THREE.BoxGeometry(0.24, railH + 0.28, 0.24);
      const capGeo = new THREE.BoxGeometry(0.30, 0.10, 0.30);
      const railTopGeo = new THREE.BoxGeometry(0.14, 0.13, 1.0);
      const railMidGeo = new THREE.BoxGeometry(0.10, 0.09, 1.0);
      geometries.push(postGeo, capGeo, railTopGeo, railMidGeo);

      const postMats: THREE.Matrix4[] = [];
      const capMats: THREE.Matrix4[] = [];
      const topRailMats: THREE.Matrix4[] = [];
      const midRailMats: THREE.Matrix4[] = [];
      const dummy = new THREE.Object3D();

      const normals = vr21Pts.map((pt, i) => {
        const prev = vr21Pts[Math.max(0, i - 1)];
        const next = vr21Pts[Math.min(vr21Pts.length - 1, i + 1)];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        return { nx: -tz / len, nz: tx / len };
      });

      const stepStride = 2; // span every ~2 smoothed stations (~2.2m) for silky curve-hugging rails
      let lastPostS = -10;
      for (let i = 0; i < vr21Pts.length - stepStride; i += stepStride) {
        const a = vr21Pts[i];
        const b = vr21Pts[Math.min(vr21Pts.length - 1, i + stepStride)];
        const na = normals[i];
        const nb = normals[Math.min(vr21Pts.length - 1, i + stepStride)];

        const placePost = a.s - lastPostS >= 3.2 || i === 0;
        if (placePost) lastPostS = a.s;

        for (const side of [-1, 1] as const) {
          const offA = a.widthM * 0.5 + 0.08;
          const offB = b.widthM * 0.5 + 0.08;
          const ax = a.x + na.nx * side * offA;
          const az = a.z + na.nz * side * offA;
          const ay = a.y + vr21Lift;
          const bx = b.x + nb.nx * side * offB;
          const bz = b.z + nb.nz * side * offB;
          const by = b.y + vr21Lift;

          const sdx = bx - ax;
          const sdy = by - ay;
          const sdz = bz - az;
          const hLen = Math.hypot(sdx, sdz);
          const fLen = Math.hypot(hLen, sdy);
          if (fLen < 0.05) continue;
          const yaw = Math.atan2(sdx, sdz);
          const pitch = -Math.atan2(sdy, Math.max(0.01, hLen));

          if (placePost) {
            dummy.position.set(ax, ay + railH * 0.5 - 0.06, az);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            postMats.push(dummy.matrix.clone());

            dummy.position.set(ax, ay + railH + 0.09, az);
            dummy.updateMatrix();
            capMats.push(dummy.matrix.clone());
          }

          // Top & mid rails connecting station i -> i+stepStride cleanly along curve pitch
          dummy.position.set((ax + bx) * 0.5, (ay + by) * 0.5 + railH - 0.08, (az + bz) * 0.5);
          dummy.rotation.order = "YXZ";
          dummy.rotation.set(pitch, yaw, 0);
          dummy.scale.set(1, 1, fLen + 0.14);
          dummy.updateMatrix();
          topRailMats.push(dummy.matrix.clone());

          dummy.position.set((ax + bx) * 0.5, (ay + by) * 0.5 + railH * 0.50, (az + bz) * 0.5);
          dummy.scale.set(1, 1, fLen + 0.14);
          dummy.updateMatrix();
          midRailMats.push(dummy.matrix.clone());

          // Compact overlapping impassable collision boxes along every curved guardrail segment
          const colSteps = Math.max(1, Math.ceil(hLen / 0.85));
          for (let c = 0; c <= colSteps; c++) {
            const t = c / colSteps;
            const cx = ax + sdx * t;
            const cz = az + sdz * t;
            const cy = ay + sdy * t;
            colliders.push({
              id: `COL_VR21_RAIL_${side > 0 ? "R" : "L"}_${i}_${c}`,
              minX: cx - 0.24,
              maxX: cx + 0.24,
              minZ: cz - 0.24,
              maxZ: cz + 0.24,
              minY: cy - 0.6,
              maxY: cy + railH + 1.1,
              kind: "guardrail",
            });
          }
          guardrailSegments += 1;
        }
      }

      if (postMats.length > 0) {
        const postInst = new THREE.InstancedMesh(postGeo, mats.stoneRailing, postMats.length);
        const capInst = new THREE.InstancedMesh(capGeo, mats.graniteFlagstone, capMats.length);
        const topInst = new THREE.InstancedMesh(railTopGeo, mats.stoneRailing, topRailMats.length);
        const midInst = new THREE.InstancedMesh(railMidGeo, mats.stoneRailing, midRailMats.length);
        postMats.forEach((m, k) => postInst.setMatrixAt(k, m));
        capMats.forEach((m, k) => capInst.setMatrixAt(k, m));
        topRailMats.forEach((m, k) => topInst.setMatrixAt(k, m));
        midRailMats.forEach((m, k) => midInst.setMatrixAt(k, m));
        postInst.instanceMatrix.needsUpdate = true;
        capInst.instanceMatrix.needsUpdate = true;
        topInst.instanceMatrix.needsUpdate = true;
        midInst.instanceMatrix.needsUpdate = true;
        postInst.computeBoundingSphere();
        capInst.computeBoundingSphere();
        topInst.computeBoundingSphere();
        midInst.computeBoundingSphere();
        roadGroup.add(postInst, capInst, topInst, midInst);
      }
    }

    group.add(roadGroup);
    builtRoadIds.push(road.id);
  });

  // Non-overlapping plaza aprons (strictly BELOW imperial/cross road Y to prevent Z-fighting!)
  const addPlazaApron = (
    id: string,
    label: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    y: number,
    liftY: number,
    mat: THREE.MeshStandardMaterial,
    prio = 1,
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const geo = new THREE.BoxGeometry(w, 0.14, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((minX + maxX) * 0.5, y + liftY - 0.07, (minZ + maxZ) * 0.5);
    mesh.receiveShadow = true;
    mesh.userData.roadWalkId = id;
    mesh.userData.roadLiftPrio = 40;
    mesh.userData.roadBaseY = y;
    mesh.userData.roadCurLift = liftY;
    group.add(mesh);
    geometries.push(geo);
    walkables.push(
      makeRectWalkable({
        id,
        label,
        priority: prio,
        kind: "apron",
        minX,
        maxX,
        minZ,
        maxZ,
        yFn: () => y + liftY,
      }),
    );
  };

  const addTiledPlazaApron = (
    id: string,
    label: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    y: number,
    liftY: number,
    mat: THREE.MeshStandardMaterial,
    tileMeters = 4.0,
    prio = 1,
    fitWidthU = false,
    thicknessM = 0.16,
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const geo = new THREE.BoxGeometry(w, thicknessM, d);
    const uv = geo.attributes.uv;
    const norm = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      if (fitWidthU && Math.abs(norm.getY(i)) > 0.5) {
        uv.setXY(i, uv.getX(i), uv.getY(i) * Math.max(0.5, d / tileMeters));
      } else {
        uv.setXY(i, uv.getX(i) * (w / tileMeters), uv.getY(i) * (d / tileMeters));
      }
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((minX + maxX) * 0.5, y + liftY - thicknessM * 0.5, (minZ + maxZ) * 0.5);
    mesh.receiveShadow = true;
    mesh.userData.roadWalkId = id;
    mesh.userData.roadLiftPrio = id === "WALK_MAIN_IMPERIAL_STRIP" ? 95 : 20;
    mesh.userData.roadBaseY = y;
    mesh.userData.roadCurLift = liftY;
    group.add(mesh);
    geometries.push(geo);
    walkables.push(
      makeRectWalkable({
        id,
        label,
        priority: prio,
        kind: "apron",
        minX,
        maxX,
        minZ,
        maxZ,
        yFn: () => y + liftY,
      }),
    );
  };

  addTiledPlazaApron("WALK_ENTRY_PLAZA", "南山迎宾广场", -10, 10, 232, 244, 0, 0.032, mats.courtyardPlaza, 3.6, 1.0);

  // Redesigned #03 Forecourt Plaza (`大雄宝殿丹墀广场`) — running-bond rectangular granite slabs matching reference photo!
  addTiledPlazaApron("WALK_MAIN_COURTYARD", "大雄宝殿丹墀广场", -32, 32, -3.7, 22.0, 0, 0.030, mats.courtyardPlaza, 3.8, 1.2);
  addTiledPlazaApron(
    "WALK_MAIN_IMPERIAL_STRIP",
    "大雄宝殿御道石带",
    -4.4,
    4.4,
    -3.7,
    22.0,
    0,
    0.056,
    mats.roadPathStone ?? mats.graniteImperial,
    4.2,
    1.4,
    true,
  );
  for (const [cx, cz, cw, cd] of [
    [-32.15, 9.15, 0.35, 25.8],
    [32.15, 9.15, 0.35, 25.8],
    [-18.3, 22.15, 27.6, 0.35],
    [18.3, 22.15, 27.6, 0.35],
  ] as Array<[number, number, number, number]>) {
    const cg = new THREE.BoxGeometry(cw, 0.14, cd);
    const cm = new THREE.Mesh(cg, mats.whiteMarble);
    cm.position.set(cx, 0.04, cz);
    cm.receiveShadow = true;
    group.add(cm);
    geometries.push(cg);
  }

  addTiledPlazaApron("WALK_MID_COURTYARD", "中庭钟鼓礼佛坪", -36, 36, 28.0, 82.0, 0, 0.022, mats.courtyardPlaza, 3.8, 1.0);

  // V9.5: 100%-connected bluestone entrance spur walkways linking EVERY hall directly to courtyard avenues!
  const ex = V93_EAST_SHIFT_M;
  const vx = V93_VR17E_X;
  const wx = V93_VR16W_X;
  const sideSpurs: Array<[string, string, number, number, number, number, number]> = [
    // Flanking Main Halls (#04 观音殿 / #05W 文殊殿 / relocated rear #05 地藏殿)
    ["SPUR_#04", "观音殿步阶引道", 64.0, 92.2, -17.8, -14.2, 0],
    ["SPUR_#05W", "文殊殿步阶引道", -92.2, -64.0, -17.8, -14.2, 0],
    ["SPUR_#05W_COURT", "文殊殿香炉前坪", -92.2, -78.5, -21.4, -10.6, 0],
    ["SPUR_#05", "地藏殿步阶引道", -92.2, -38.0, -78.0, -74.0, 2.4],
    ["SPUR_#05_COURT", "地藏殿香炉前坪", -92.2, -78.5, -81.4, -70.6, 2.4],
    ["SPUR_#05_CONN_N", "地藏殿北连横街步道", -65.8, -62.2, -99.9, -74.0, 2.4],
    // Middle Courtyard Halls (#06/#07/#08/#09)
    ["SPUR_#06", "祖师殿步阶引道", -56.8, -34.0, 76.2, 79.8, 0],
    ["SPUR_#07", "伽蓝殿步阶引道", 34.0, 56.8, 76.2, 79.8, 0],
    ["SPUR_#08", "药师殿步阶引道", -115.4, -94.0, 76.2, 79.8, 0],
    ["SPUR_#09", "普贤殿步阶引道", 94.0, 115.4, 76.2, 79.8, 0],
    // Bell & Drum Towers (#10/#11) + Forecourt Pavilions (#30/#31/#40/#41)
    ["SPUR_#10", "鼓楼入口引道", -83.2, -77.5, 131.6, 136.4, 0],
    ["SPUR_#11", "钟楼入口引道", 77.5, 83.2, 131.6, 136.4, 0],
    ["SPUR_#40", "东前苑香房引道", 52.2, 55.8, 134.0, 144.5, 0],
    ["SPUR_#41", "西前苑香房引道", -55.8, -52.2, 134.0, 144.5, 0],
    ["SPUR_#30", "东迎宾亭引道", 46.2, 49.8, 199.0, 202.2, 0],
    ["SPUR_#31", "西迎宾亭引道", -49.8, -46.2, 199.0, 205.0, 0],
    // #27 and #36 spurs use sloped stone ramps below to climb smoothly from VR19/VR19W (y=5.42) to stylobates (y=6.01)!
    // Side Cloister Halls (#12/#13/#14/#15)
    ["SPUR_#12", "禅修堂步阶引道", -116.2, -94.0, 28.4, 31.6, 0],
    ["SPUR_#13", "延寿客堂步阶引道", 94.0, 116.2, 28.4, 31.6, 0],
    ["SPUR_#14", "罗汉堂步阶引道", -57.9, -34.0, 28.4, 31.6, 0],
    ["SPUR_#15", "祖堂步阶引道", 34.0, 57.9, 28.4, 31.6, 0],
    // Full E-W processional flat sections matching exact Z=-43.5 terrain height (Y=0.30)!
    ["SPUR_VR12_W", "北侧西横街连道", -153.25, -64.0, -45.7, -41.3, 0.3],
    ["SPUR_VR12_E", "北侧东横街连道", 64.0, 155.25, -45.7, -41.3, 0.3],
    // Upper Terrace (#18/#19) + Relocated West Upper Cloister (#20 方丈禅院 / #21 戒堂, both facing east!)
    ["SPUR_#18", "法堂丹墀前坪", -14, 14, -62.2, -55.5, 2.4],
    ["SPUR_#18_W", "法堂西廊连道", -39.6, -13.5, -60.5, -57.1, 2.4],
    ["SPUR_#18_E", "法堂东廊连道", 13.5, 39.6, -60.5, -57.1, 2.4],
    ["SPUR_#19", "藏经阁前坪引道", -14, 14, -103.5, -94.0, 2.4],
    ["SPUR_#19_W", "藏经阁西廊连道", -39.6, -13.5, -99.8, -96.2, 2.4],
    ["SPUR_#19_E", "藏经阁东廊连道", 13.5, 39.6, -99.8, -96.2, 2.4],
    ["SPUR_#20_EW", "西上院横街大道", -153.25, -36.5, -99.9, -96.1, 2.4],
    ["SPUR_#21_EW", "东上院横街大道", 36.5, 155.25, -70.4, -66.6, 2.4],
    ["WEST_UPPER_SPINE", "方丈戒院纵轴步道", -199.8, -196.2, -114.0, -74.0, 2.4],
    ["SPUR_#20_DOOR", "方丈禅院正门引道", -204.2, -196.2, -77.9, -74.1, 2.4],
    ["SPUR_#21_DOOR", "戒堂正门引道", -204.6, -196.2, -113.9, -110.1, 2.4],
    ["SPUR_#20_WEST_LINK", "方丈禅院东连大道", -199.8, -182.0, -77.9, -74.1, 2.4],
    ["SPUR_#21_WEST_LINK", "戒堂东连大道", -199.8, -182.0, -113.9, -110.1, 2.4],
    // East Pond Pavilion, Tea Houses & Retreat Main Hall + Cottages
    ["SPUR_#23", "莲池水榭滨水引道", 198.6, 201.4, -89.5, -50.2, 0],
    ["SPUR_#34", "莲苑亭阁西阶连道", 253.0, 260.1, -37.8, -34.2, 0],
    ["SPUR_#35", "莲苑茶寮西阶连道", 253.0, 257.2, -73.8, -70.2, 0],
    ["SPUR_#28M", "静修院主禅堂正门大道", 170.75, 185.95, 41.7, 46.3, 0],
    ["SPUR_#28S01", "静修精舍一号南门连道", 190.5, 193.5, -7.1, -1.9, 0],
    ["SPUR_#28S03", "静修精舍三号南门连道", 244.4, 247.6, -4.1, -0.8, 0],
    ["SPUR_#28S04", "静修精舍四号南门连道", 244.4, 247.6, 25.9, 29.3, 0],
    ["SPUR_#28S05", "静修精舍五号南门连道", 244.4, 247.6, 59.9, 63.2, 0],
    ["SPUR_#28S06", "静修精舍六号南门连道", 244.4, 247.6, 95.9, 99.2, 0],
    ["SPUR_#28S07", "静修精舍七号南门连道", 282.4, 285.6, -4.1, -0.8, 0],
    ["SPUR_#28S08", "静修精舍八号南门连道", 282.4, 285.6, 25.9, 29.3, 0],
    ["SPUR_#28S09", "静修精舍九号南门连道", 282.4, 285.6, 59.9, 63.2, 0],
    ["SPUR_#28S10", "静修精舍十号南门连道", 282.4, 285.6, 95.9, 99.2, 0],
    ["SPUR_#01_S_APRON", "山门殿南阶广坪", -13.2, 13.2, 181.4, 185.4, 0],
    ["SPUR_#01_N_APRON", "山门殿北阶广坪", -13.2, 13.2, 154.6, 158.6, 0],
    ["SPUR_#02_S_APRON", "天王殿南阶广坪", -12.6, 12.6, 106.8, 110.2, 0],
    ["SPUR_#02_N_APRON", "天王殿北阶广坪", -12.6, 12.6, 79.8, 83.2, 0],
    ["SPUR_EAST_COTTAGE_MID", "静修精舍中庭连廊", 262.9, 265.1, 1.2, 101.2, 0],
    // Western Courtyard (`西苑禅居·五观院` shifted boldly west!)
    ["WEST_SPINE", "西苑纵轴石板长街", -198.3, -193.7, -27.0, 81.0, 0],
    ["WEST_CONN_16", "五观堂东阶连道", -213.6, wx, -26.2, -21.8, 0],
    ["WEST_CONN_17", "云水僧寮东阶连道", -215.9, wx, 30.0, 34.0, 0],
    ["WEST_CONN_22_EW", "西苑大寮南连道", -262.0, -196.0, -8.2, -4.2, 0],
    ["WEST_CONN_22_NS", "大寮后院转角步道", -262.0, -258.0, -26.0, -4.2, 0],
    ["WEST_CONN_22_IN", "大寮东阶连道", -269.8, -258.0, -26.0, -22.0, 0],
    ["SPUR_#33", "西苑净房东阶连道", -219.0, -216.0, 76.2, 79.8, 0],
    // Spacious #38 carved spirit wall forecourt, generous 9m side passages & rear cross-link
    ["SPUR_#38_AXIS", "山门照壁前坪", -20.5, 20.5, 129.5, 146.5, 0],
    // Spacious outer gathering plaza between #39 stone pailou (z=252) and temple wall main gate (z=220)
    ["SPUR_OUTER_ENTRANCE_PLAZA", "寺院入口集散广场", -26.0, 26.0, 220.0, 252.0, 0],
  ];
  const spurLiftOverrides: Record<string, number> = {
    WEST_SPINE: 0.036,
    WEST_CONN_16: 0.041,
    WEST_CONN_17: 0.041,
    WEST_CONN_22_EW: 0.041,
    WEST_CONN_22_NS: 0.046,
    WEST_CONN_22_IN: 0.051,
    "SPUR_#05W_COURT": 0.031,
    "SPUR_#05_COURT": 0.031,
    "SPUR_#05_CONN_N": 0.036,
    "SPUR_#20_EW": 0.036,
    "SPUR_#21_EW": 0.036,
    WEST_UPPER_SPINE: 0.036,
    "SPUR_#20_DOOR": 0.041,
    "SPUR_#21_DOOR": 0.041,
    "SPUR_#20_WEST_LINK": 0.041,
    "SPUR_#21_WEST_LINK": 0.041,
    "SPUR_#28S02_W": 0.036,
    "SPUR_#28S02_IN": 0.041,
    "SPUR_#18": 0.041,
    "SPUR_#18_W": 0.036,
    "SPUR_#18_E": 0.036,
    "SPUR_#19": 0.041,
    "SPUR_#19_W": 0.036,
    "SPUR_#19_E": 0.036,
    "SPUR_#30": 0.036,
    "SPUR_#38_AXIS": 0.031,
    SPUR_OUTER_ENTRANCE_PLAZA: 0.026,
    SPUR_VR12_W: 0.036,
    SPUR_VR12_E: 0.036,
    SPUR_EAST_COTTAGE_MID: 0.036,
    "SPUR_#28S03": 0.034,
    "SPUR_#28S04": 0.034,
    "SPUR_#28S05": 0.034,
    "SPUR_#28S06": 0.034,
    "SPUR_#28S07": 0.034,
    "SPUR_#28S08": 0.034,
    "SPUR_#28S09": 0.034,
    "SPUR_#28S10": 0.034,
    "SPUR_#01_S_APRON": 0.029,
    "SPUR_#01_N_APRON": 0.029,
    "SPUR_#02_S_APRON": 0.029,
    "SPUR_#02_N_APRON": 0.029,
  };
  const unifiedRoadMat = mats.roadPathStone ?? mats.bluestone;
  const broadApronSpurs = new Set([
    "SPUR_#18", "SPUR_#19", "SPUR_#38_AXIS", "SPUR_#05W_COURT", "SPUR_#05_COURT", "SPUR_OUTER_ENTRANCE_PLAZA",
    "SPUR_#01_S_APRON", "SPUR_#01_N_APRON", "SPUR_#02_S_APRON", "SPUR_#02_N_APRON",
  ]);
  const addUnifiedRoadSpur = (
    id: string,
    label: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    y: number,
    liftY: number,
    prio = 2.5,
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const isEW = w >= d;
    const ax = isEW ? minX : (minX + maxX) * 0.5;
    const bx = isEW ? maxX : (minX + maxX) * 0.5;
    const az = isEW ? (minZ + maxZ) * 0.5 : minZ;
    const bz = isEW ? (minZ + maxZ) * 0.5 : maxZ;
    const widthM = isEW ? d : w;
    const spurThick = y > 0.1 ? 0.85 : 0.14;
    const mesh = createRoadSlabMesh(ax, y, az, bx, y, bz, widthM, spurThick, liftY, unifiedRoadMat);
    mesh.userData.roadWalkId = id;
    mesh.userData.roadLiftPrio = 40;
    mesh.userData.roadBaseY = y;
    mesh.userData.roadCurLift = liftY;
    group.add(mesh);
    geometries.push(mesh.geometry);
    walkables.push(
      makeRectWalkable({
        id,
        label,
        priority: prio,
        kind: "apron",
        minX,
        maxX,
        minZ,
        maxZ,
        yFn: () => y + liftY,
      }),
    );
  };
  for (const [id, label, minX, maxX, minZ, maxZ, y] of sideSpurs) {
    const lift = spurLiftOverrides[id] ?? 0.032;
    if (broadApronSpurs.has(id)) {
      addTiledPlazaApron(id, label, minX, maxX, minZ, maxZ, y, lift, mats.courtyardPlaza, 3.8, 2.5);
    } else {
      addUnifiedRoadSpur(id, label, minX, maxX, minZ, maxZ, y, lift, 2.5);
    }
  }

  // Smooth sloped stone ramp connectors where flat spurs meet sloped VR16W/VR17E/Pagoda Forest (#42)
  const addSlopedSpurRamp = (
    id: string,
    label: string,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    widthM: number,
    mat: THREE.MeshStandardMaterial,
    prio = 3.2,
  ) => {
    const lift = 0.044;
    const mesh = createRoadSlabMesh(ax, ay, az, bx, by, bz, widthM, 0.78, lift, mat);
    group.add(mesh);
    geometries.push(mesh.geometry);
    walkables.push(
      makeOrientedWalkableQuad({
        id,
        label,
        priority: prio,
        kind: "road",
        ax,
        ay: ay + lift,
        az,
        bx,
        by: by + lift,
        bz,
        widthM,
      }),
    );
  };
  // Exact terrain slope along VR16W/VR17E (flat 0 for z >= -42, linear ramp [-42..-54] -> flat 2.4 for z <= -54)
  const vr16yAtZ = (z: number) => (z >= -42 ? 0 : z <= -54 ? 2.4 : ((-42 - z) / 12) * 2.4);
  const vr17yAtZ = (z: number) => (z >= -42 ? 0 : z <= -54 ? 2.4 : ((-42 - z) / 12) * 2.4);
  addSlopedSpurRamp("RAMP_VR12_W", "北侧西横街缓坡连道", -168.0, vr16yAtZ(-43.5), -43.5, -153.25, 0.3, -43.5, 4.4, unifiedRoadMat);
  addSlopedSpurRamp("RAMP_VR12_E", "北侧东横街缓坡连道", 155.25, 0.3, -43.5, 168.0, vr17yAtZ(-43.5), -43.5, 4.4, unifiedRoadMat);
  addSlopedSpurRamp("RAMP_#20_EW", "西上院横街缓坡连道", -168.0, vr16yAtZ(-98.0), -98.0, -153.25, 2.4, -98.0, 3.8, unifiedRoadMat);
  addSlopedSpurRamp("RAMP_#21_EW", "东上院横街缓坡连道", 155.25, 2.4, -68.5, 168.0, vr17yAtZ(-68.5), -68.5, 3.8, unifiedRoadMat);
  addSlopedSpurRamp("RAMP_#20_LINK_VR16", "方丈禅院西环道缓坡", -182.0, 2.4, -76.0, -168.0, vr16yAtZ(-76.0), -76.0, 3.8, unifiedRoadMat);
  addSlopedSpurRamp("RAMP_#21_LINK_VR16", "戒堂西环道缓坡", -182.0, 2.4, -112.0, -168.0, vr16yAtZ(-112.0), -112.0, 3.8, unifiedRoadMat);
  addSlopedSpurRamp("SPUR_#42", "塔林值房石阶连道", 86.0, 2.71, -143.0, 86.0, 3.45, -154.1, 3.0, unifiedRoadMat);
  // Seamless stone approach connecting VR19 hub (Y=5.314, Z=-185) straight up to JUNC_VR21_BOT / VR21 start (treadY=5.846, Z=-191.9)!
  addSlopedSpurRamp("RAMP_VR19_VR21", "塔林北连云径石道", 0, 5.312, -185.0, 0, 5.802, -191.9, 3.8, unifiedRoadMat, 3.6);
  // Seamless sloped stone ramps from unified VR19/VR19W (Y=5.314, Z=-185.0) straight up onto #27 & #36 pavilion stylobates (Y=6.01, Z=-186.5)!
  addSlopedSpurRamp("SPUR_#27", "东山竹影亭石坡引道", 106.0, 5.314, -185.0, 106.0, 6.01, -186.5, 3.2, unifiedRoadMat, 3.6);
  addSlopedSpurRamp("SPUR_#36", "西山松风亭石坡引道", -106.0, 5.314, -185.0, -106.0, 6.01, -186.5, 3.2, unifiedRoadMat, 3.6);

  // Seamless stone intersection & corner junction pads — elevated pads use thick grounded masonry foundations (zero floating slabs!)
  const junctionPads: Array<[string, string, number, number, number, number, number, number, THREE.MeshStandardMaterial, number]> = [
    ["JUNC_VR02W_VR16W", "南院西折道口", -50.2, -45.8, 200.0, 207.2, 0, 0.024, mats.courtyardPlaza, 0.16],
    ["JUNC_VR17E_VR18", "放生池东步道口", vx - 3.2, vx + 3.2, -39.2, -33.8, 0, 0.024, mats.courtyardPlaza, 0.16],
    ["JUNC_VR18_CORNER1", "放生池北拐角坪", 61.8, 66.2, -38.7, -34.3, 0, 0.024, mats.courtyardPlaza, 0.16],
    ["JUNC_VR18_CORNER2", "莲池东拐角坪", 65.8 + ex, 70.2 + ex, -38.7, -34.3, 0, 0.024, mats.courtyardPlaza, 0.16],
    ["JUNC_VR19_CENTER", "塔林北道交汇坪", -2.4, 2.4, -186.6, -183.4, 5.314, 0.042, mats.courtyardPlaza, 1.2],
    ["JUNC_VR19_E", "塔林东北转角坪", 165.4, 170.6, -186.8, -183.2, 5.314, 0.042, mats.courtyardPlaza, 1.2],
    ["JUNC_VR19_W", "塔林西北转角坪", -170.6, -165.4, -186.8, -183.2, 5.314, 0.042, mats.courtyardPlaza, 1.2],
    ["JUNC_VR21_BOT", "通天云径南入口石坪", -2.0, 2.0, -192.4, -190.2, 5.804, 0.042, mats.courtyardPlaza, 1.6],
  ];
  // Enable polygonOffset on shared paving materials to eliminate distant Z-fighting at slab edges
  if (mats.roadPathStone) {
    mats.roadPathStone.polygonOffset = true;
    mats.roadPathStone.polygonOffsetFactor = -1;
    mats.roadPathStone.polygonOffsetUnits = -1;
  }
  mats.courtyardPlaza.polygonOffset = true;
  mats.courtyardPlaza.polygonOffsetFactor = 1;
  mats.courtyardPlaza.polygonOffsetUnits = 1;
  for (const [id, label, minX, maxX, minZ, maxZ, y, lift, mat, thick] of junctionPads) {
    addTiledPlazaApron(id, label, minX, maxX, minZ, maxZ, y, lift, mat, 3.8, 2.2, false, thick);
  }
  void addPlazaApron;

  // Named courtyard & road zones for live first-person location display (V9.5 bounds)
  zoneNames.push(
    { id: "Z-ENTRY", name: "南山迎宾广场", minX: -32, maxX: 32, minZ: 210, maxZ: 252, priority: 1 },
    { id: "Z-FORECOURT", name: "山门前院（钟鼓坪）", minX: -108, maxX: 108, minZ: 112, maxZ: 192, priority: 1 },
    { id: "Z-MIDCOURT", name: "天王殿中庭", minX: -136, maxX: 136, minZ: 20, maxZ: 88, priority: 1 },
    { id: "Z-MAINCOURT", name: "大雄宝殿丹墀广场", minX: -106, maxX: 106, minZ: -40, maxZ: 22, priority: 2 },
    { id: "Z-UPPER", name: "法堂藏经上院台地", minX: -124, maxX: 124, minZ: -138, maxZ: -54, priority: 2 },
    { id: "Z-PAGODA", name: "灵云塔林", minX: -116, maxX: 116, minZ: -194, maxZ: -146, priority: 2 },
    { id: "Z-WESTCOURT", name: "西苑禅居·五观院", minX: -288, maxX: -162, minZ: -38, maxZ: 86, priority: 2 },
    { id: "Z-POND", name: "东北放生大莲池 · 莲苑", minX: 65 + ex, maxX: 158 + ex, minZ: -92, maxZ: -20, priority: 2 },
    { id: "Z-MEDITATE", name: "东麓静修禅院", minX: 66 + ex, maxX: 174 + ex, minZ: -16, maxZ: 106, priority: 2 },
    { id: "Z-VR17E", name: "东坡环山步道（VR17E）", minX: vx - 3.5, maxX: vx + 3.5, minZ: -138, maxZ: 210, priority: 3 },
    { id: "Z-VR21", name: "通天云径 · 盘山古道", minX: -20, maxX: 20, minZ: V93_SUMMIT_SOUTH_EDGE_Z - 0.5, maxZ: -191, priority: 3 },
    {
      id: "Z-PLAT01",
      name: "云海观景台",
      minX: -V93_SUMMIT_WIDTH_M * 0.5 - 0.5,
      maxX: V93_SUMMIT_WIDTH_M * 0.5 + 0.5,
      minZ: V93_SUMMIT_CENTER_Z - V93_SUMMIT_DEPTH_M * 0.5 - 0.5,
      maxZ: V93_SUMMIT_CENTER_Z + V93_SUMMIT_DEPTH_M * 0.5 + 0.5,
      priority: 4,
    },
  );

  // Stone palace lanterns flanking the imperial axis
  const lanternCoords: Array<[number, number, number]> = [
    [-4.2, 0, 196], [4.2, 0, 196],
    [-4.2, 0, 148], [4.2, 0, 148],
    [-4.2, 0, 118], [4.2, 0, 118],
    [-4.2, 0, 68], [4.2, 0, 68],
    [-4.2, 0, 38], [4.2, 0, 38],
    [-4.2, 0, 12], [4.2, 0, 12],
    [-3.4, 2.4, -57], [3.4, 2.4, -57],
  ];
  const lBaseGeo = new THREE.CylinderGeometry(0.28, 0.36, 0.9, 6);
  const lLampGeo = new THREE.BoxGeometry(0.42, 0.48, 0.42);
  const lRoofGeo = new THREE.ConeGeometry(0.55, 0.38, 6);
  geometries.push(lBaseGeo, lLampGeo, lRoofGeo);
  const bases = new THREE.InstancedMesh(lBaseGeo, mats.stoneRailing, lanternCoords.length);
  const lamps = new THREE.InstancedMesh(lLampGeo, mats.lanternGlow, lanternCoords.length);
  const roofs = new THREE.InstancedMesh(lRoofGeo, mats.stoneRailing, lanternCoords.length);
  const dummy = new THREE.Object3D();
  lanternCoords.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.45, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bases.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 1.14, z);
    dummy.updateMatrix();
    lamps.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 1.56, z);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
  });
  [bases, lamps, roofs].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    group.add(m);
  });

  // Deterministic tight XZ-overlap Y-layer solver:
  // keeps ALL overlapping flat road/spur/apron/cap slabs separated by >= 16mm (eliminates distant Z-fighting!)
  // while remaining visually flush within [0.024, 0.132] — turn caps stay strictly UNDERNEATH connected roads!
  {
    const LIFT_SLOTS = [0.024, 0.042, 0.060, 0.078, 0.096, 0.114, 0.132];
    const MIN_SEP = 0.016;
    const walkableById = new Map<string, V92WalkableSurface>();
    for (const w of walkables) walkableById.set(w.id, w);

    type FlatSlabItem = {
      mesh: THREE.Mesh;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      baseY: number;
      curLift: number;
      prio: number;
      isCap: boolean;
    };
    const flatSlabs: FlatSlabItem[] = [];
    const tmpBox = new THREE.Box3();
    group.updateMatrixWorld(true);
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (obj.name.startsWith("VR21_")) return;
      if (Math.abs(obj.rotation.x) > 0.01 || Math.abs(obj.rotation.z) > 0.01) return;
      if (typeof obj.userData.roadBaseY !== "number") return;
      tmpBox.setFromObject(obj);
      const h = tmpBox.max.y - tmpBox.min.y;
      if (h > 0.55 || h < 0.04) return;
      flatSlabs.push({
        mesh: obj,
        minX: tmpBox.min.x,
        maxX: tmpBox.max.x,
        minZ: tmpBox.min.z,
        maxZ: tmpBox.max.z,
        baseY: obj.userData.roadBaseY as number,
        curLift: obj.userData.roadCurLift as number,
        prio: (obj.userData.roadLiftPrio as number) ?? 50,
        isCap: Boolean(obj.userData.isRoadTurnCap),
      });
    });

    // Place highest-priority roads first so imperial axis keeps top layer, aprons/turn-caps step strictly underneath
    flatSlabs.sort((a, b) => b.prio - a.prio || (b.maxX - b.minX) * (b.maxZ - b.minZ) - (a.maxX - a.minX) * (a.maxZ - a.minZ));
    const placed: FlatSlabItem[] = [];
    for (const item of flatSlabs) {
      const conflicts = placed.filter(
        (p) =>
          Math.abs(p.baseY - item.baseY) < 0.14 &&
          Math.min(p.maxX, item.maxX) - Math.max(p.minX, item.minX) > 0.02 &&
          Math.min(p.maxZ, item.maxZ) - Math.max(p.minZ, item.minZ) > 0.02,
      );
      const hasConflict = conflicts.some((p) => Math.abs(p.curLift - item.curLift) < MIN_SEP);
      const capMustStayBelow =
        item.isCap && conflicts.some((p) => item.curLift >= p.curLift - 0.012);
      if (hasConflict || capMustStayBelow) {
        let bestSlot = item.curLift;
        if (item.isCap && conflicts.length > 0) {
          // Turn caps MUST stay tucked cleanly underneath the lowest road slab they join!
          bestSlot = Math.min(...conflicts.map((p) => p.curLift)) - 0.016;
        } else {
          let bestDist = Infinity;
          for (const slot of LIFT_SLOTS) {
            const free = conflicts.every((p) => Math.abs(p.curLift - slot) >= MIN_SEP);
            if (free) {
              const d = Math.abs(slot - item.curLift);
              if (d < bestDist) {
                bestDist = d;
                bestSlot = slot;
              }
            }
          }
          if (bestDist === Infinity) {
            const minUsed = Math.min(...conflicts.map((p) => p.curLift));
            bestSlot = minUsed - 0.016;
          }
        }
        const deltaY = bestSlot - item.curLift;
        if (Math.abs(deltaY) > 1e-5) {
          item.mesh.position.y += deltaY;
          item.curLift = bestSlot;
          const wId = item.mesh.userData.roadWalkId as string | undefined;
          const wRef = wId ? walkableById.get(wId) : undefined;
          if (wRef) {
            const origSample = wRef.sampleY;
            wRef.sampleY = (x: number, z: number) => {
              const sy = origSample(x, z);
              return sy === null ? null : sy + deltaY;
            };
          }
        }
      }
      placed.push(item);
    }
  }

  const roadBatch = batchStaticMeshesByMaterial(group, new Set(), "V92_ROADS_BATCH");

  return {
    group,
    builtRoadIds,
    skippedRoadIds,
    walkables,
    colliders,
    zoneNames,
    stairStepCount,
    guardrailSegments,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      roadBatch.mergedGeometries.forEach((g) => g.dispose());
    },
  };
}
