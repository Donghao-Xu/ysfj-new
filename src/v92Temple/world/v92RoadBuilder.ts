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
  V93_EAST_SHIFT_M,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_DEPTH_M,
  V93_SUMMIT_ELEVATION_Y,
  V93_SUMMIT_SOUTH_EDGE_Z,
  V93_SUMMIT_WIDTH_M,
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
function roadLayerLiftY(road: V92ErrataRoadRecord, roadIdx: number): number {
  const jitter = (roadIdx % 7) * 0.0007;
  if (road.category === "imperial-axis") return 0.056 + jitter;
  if (road.id === "VR17E") return 0.048;
  if (road.category === "fire-lane") return 0.044 + jitter;
  if (road.id === "VR02-REST") return 0.036;
  if (road.category === "courtyard-cross") return 0.038 + jitter;
  if (road.category === "garden-waterfront") return 0.031 + jitter;
  return 0.025 + jitter;
}

/**
 * Computes rendered segments for a road record while enforcing all approved
 * errata rules (shared corridors, trimmed ends, and portal ownership).
 */
function resolveRenderedSegments(road: V92ErrataRoadRecord): RoadSegmentSpec[] {
  const wp = road.waypoints;
  if (wp.length < 2) return [];

  // VR02-REST: shared X=18.0 corridor owned by VR17E; render ONLY from X=20.75 to X=40.30
  if (road.id === "VR02-REST") {
    return [
      { ax: 20.75, ay: 0, az: 164, bx: 40.3, by: 0, bz: 164, forcePriority: 3 },
    ];
  }

  // VR18-POND: split across V9.3 VR17E corridor (X in [87.25, 92.75]) at Z=-35.5 (clears #04 north edge -32.0!)
  if (road.id === "VR18-POND") {
    const px = 68 + V93_EAST_SHIFT_M;
    return [
      { ax: 40.0, ay: 0, az: -14, bx: 40.0, by: 0, bz: -35.5 },
      { ax: 40.0, ay: 0, az: -35.5, bx: V93_VR17E_X - 2.75, by: 0, bz: -35.5 },
      { ax: V93_VR17E_EAST_EDGE_X, ay: 0, az: -35.5, bx: px, by: 0, bz: -35.5 },
      { ax: px, ay: 0, az: -35.5, bx: px, by: 0, bz: -52 },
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
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: -1.9, by: 2.4, bz: -92.8 });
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
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: 1.9, by: 2.4, bz: -92.8 });
      } else {
        segs.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2] });
      }
    }
    return segs;
  }

  // VR19-GATE: #24 owns Z in [-100.25, -91.5]; render only north apron from Z=-100.25 to Z=-108
  if (road.id === "VR19-GATE") {
    return [
      { ax: 0, ay: 3.082, az: -100.25, bx: 0, by: 3.392, bz: -108, forcePriority: 3 },
    ];
  }

  // VR07: #02 owns expanded stylobate Z in [63, 85] + symmetric 7-riser stairs
  if (road.id === "VR07") {
    return [{ ax: 0, ay: 0, az: 108.7, bx: 0, by: 0, bz: 85.0 }];
  }

  // VR04: #01 owns stylobate Z in [117, 135]
  if (road.id === "VR04") {
    return [{ ax: 0, ay: 0, az: 117.0, bx: 0, by: 0, bz: 111.3 }];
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

  // VR13: grand central stairway from V9.3 VR12 (Z=-41.5) to upper terrace (Y=2.4, Z=-49.5)
  if (road.id === "VR13") {
    return [
      { ax: 0, ay: 0, az: -41.5, bx: 0, by: 0, bz: -43.5 },
      { ax: 0, ay: 0, az: -43.5, bx: 0, by: 2.4, bz: -49.5, steps: 16, forcePriority: 4 },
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
  const uScale = Math.max(0.5, widthM * repeatPerMeter);
  const vScale = Math.max(0.5, fullLen * repeatPerMeter);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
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
    const midOff = hw + 0.85;
    const botOff = hw + 2.35;

    const treadY = p.y + layerY;
    const lmX = p.x - nx * midOff;
    const lmZ = p.z - nz * midOff;
    const rmX = p.x + nx * midOff;
    const rmZ = p.z + nz * midOff;
    const lbX = p.x - nx * botOff;
    const lbZ = p.z - nz * botOff;
    const rbX = p.x + nx * botOff;
    const rbZ = p.z + nz * botOff;

    const lmY = Math.min(treadY - 0.14, heightFn(lmX, lmZ) + 0.06);
    const rmY = Math.min(treadY - 0.14, heightFn(rmX, rmZ) + 0.06);
    const lbY = Math.min(treadY - 1.45, heightFn(lbX, lbZ) - 1.6);
    const rbY = Math.min(treadY - 1.45, heightFn(rbX, rbZ) - 1.6);

    const vCoord = p.s * 0.28;
    // Continuous earth tread strip (2 verts per station)
    topPos.push(
      p.x - nx * hw, treadY, p.z - nz * hw,
      p.x + nx * hw, treadY, p.z + nz * hw,
    );
    topUv.push(0, vCoord, 1, vCoord);

    // Soft sloped earthen embankment shoulders wrapping cleanly into terrain (4 verts on each side)
    skirtPos.push(
      lbX, lbY, lbZ,
      lmX, lmY, lmZ,
      p.x - nx * hw, treadY - 0.005, p.z - nz * hw,
      p.x + nx * hw, treadY - 0.005, p.z + nz * hw,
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

  const treadMesh = new THREE.Mesh(treadGeo, earthMat);
  treadMesh.name = "VR21_Continuous_Trail_Tread";
  treadMesh.receiveShadow = true;
  treadMesh.castShadow = false;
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

    // Broad, flat, hand-dressed organic mountain slate slabs laid in continuous natural rhythm
    // (solidly embedded in earth tread, zero scattered debris look, zero floating/gaps)
    const stepSpacing = 1.04;
    const count = Math.max(1, Math.floor(hLen / stepSpacing));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const stagger = (i % 2 === 0 ? -1 : 1) * (0.03 + rand() * 0.06);
      const lat = stagger * Math.min(0.85, Math.max(0.22, w - 1.8));
      const sx = seg.ax + dx * t + nx * lat;
      const sy = seg.ay + dy * t + layerY - 0.034;
      const sz = seg.az + dz * t + nz * lat;
      // Broad natural slate slabs: ~1.65-2.25m wide x 0.88-1.18m deep
      const sW = 1.65 + rand() * 0.6;
      const sD = 0.88 + rand() * 0.3;
      const sH = 0.9 + rand() * 0.25;
      euler.set(pitch, yaw + (rand() - 0.5) * 0.1, 0, "YXZ");
      q.setFromEuler(euler);
      pos.set(sx, sy, sz);
      scale.set(sW, sH, sD);
      m4.compose(pos, q, scale);
      stoneMatrices.push(m4.clone());
    }

    // Occasional irregular mossy boulders deeply seated into terrain well outside walkable shoulders
    if (segIdx % 2 === 0) {
      const bCount = Math.max(1, Math.round(hLen / 5.2));
      for (let i = 0; i < bCount; i++) {
        const t = (i + 0.15 + rand() * 0.7) / bCount;
        const side = rand() < 0.5 ? -1 : 1;
        const offset = w * 0.5 + 1.15 + rand() * 1.0;
        const bx = seg.ax + dx * t + nx * side * offset;
        const bz = seg.az + dz * t + nz * side * offset;
        const by = Math.min(seg.ay + dy * t - 0.18, heightFn(bx, bz) - 0.14);
        euler.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
        q.setFromEuler(euler);
        pos.set(bx, by, bz);
        scale.set(0.45 + rand() * 0.65, 0.34 + rand() * 0.42, 0.42 + rand() * 0.58);
        m4.compose(pos, q, scale);
        boulderMatrices.push(m4.clone());
      }
    }
  });

  if (stoneMatrices.length > 0) {
    // Organic irregular 8-point hand-dressed mountain slate slab extruded with soft top bevels
    const slabShape = new THREE.Shape();
    slabShape.moveTo(-0.48, -0.34);
    slabShape.lineTo(-0.18, -0.46);
    slabShape.lineTo(0.28, -0.43);
    slabShape.lineTo(0.5, -0.22);
    slabShape.lineTo(0.47, 0.24);
    slabShape.lineTo(0.22, 0.45);
    slabShape.lineTo(-0.24, 0.44);
    slabShape.lineTo(-0.5, 0.2);
    slabShape.closePath();
    const stoneGeo = new THREE.ExtrudeGeometry(slabShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    stoneGeo.rotateX(Math.PI * 0.5);
    stoneGeo.translate(0, 0.055, 0);
    geometries.push(stoneGeo);
    const stones = new THREE.InstancedMesh(stoneGeo, mats.mountainGranite, stoneMatrices.length);
    stones.name = "VR21_Natural_Flagstones";
    stones.receiveShadow = true;
    stoneMatrices.forEach((m, idx) => stones.setMatrixAt(idx, m));
    stones.instanceMatrix.needsUpdate = true;
    stones.computeBoundingSphere();
    parent.add(stones);
  }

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
      const useSteps = (seg.steps ?? 0) > 0 && dy > 0.08;
      const segW = seg.widthM ?? road.widthM;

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
          road.id === "VR15N" ? 0.34 : road.id === "VR17E" ? 0.42 : dy > 0.1 ? 0.3 : 0.18;
        const slab = createRoadSlabMesh(
          seg.ax,
          seg.ay,
          seg.az,
          seg.bx,
          seg.by,
          seg.bz,
          segW,
          thickness,
          layerY,
          mat,
          0.25,
        );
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
      const walkableAy = useSteps ? seg.ay : seg.ay + layerY;
      const walkableBy = useSteps ? seg.by : seg.by + layerY;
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
          endPadM: isFlatButt || road.id === "VR21" ? 0.02 : 0.14,
          sidePadM: road.id === "VR21" ? 0.08 : 0.12,
          overrideY: useSteps
            ? (t) => evaluateStairStepTopY(t, seg.ay, seg.by, seg.steps!)
            : undefined,
        }),
      );

      // Subtle turn cap strictly offset slightly below road layer to avoid Z-fighting (skip VR21 continuous ribbon!)
      if (!isFlatButt && road.id !== "VR21" && idx < segs.length - 1 && !useSteps) {
        const capW = segW;
        const half = capW * 0.5;
        const capGeo = new THREE.BoxGeometry(capW, 0.18, capW);
        const cap = new THREE.Mesh(capGeo, mat);
        const capTopY = seg.by + (layerY - 0.002);
        cap.position.set(seg.bx, capTopY - 0.09, seg.bz);
        cap.receiveShadow = true;
        roadGroup.add(cap);
        geometries.push(capGeo);
        walkables.push(
          makeRectWalkable({
            id: `WALK_CAP_${road.id}_${idx}`,
            label: `${road.name} 转角`,
            priority: prio - 0.1,
            kind: "road",
            minX: seg.bx - half,
            maxX: seg.bx + half,
            minZ: seg.bz - half,
            maxZ: seg.bz + half,
            yFn: () => capTopY,
            pad: 0.08,
          }),
        );
      }
    });

    // Special errata T01/T06: V9.3 VR17E east fall-protection guardrail along Z in [-92, -42]
    if (road.id === "VR17E") {
      const gx = V93_VR17E_EAST_EDGE_X;
      const yAtZ = (z: number) => {
        if (z >= -32) return 0;
        if (z <= -72) return 2.4;
        return ((-32 - z) / 40) * 2.4;
      };
      for (const [za, zb] of [[-42, -72], [-72, -92]] as Array<[number, number]>) {
        guardrailSegments += buildRailSide(
          gx + 0.02, yAtZ(za), za, gx + 0.02, yAtZ(zb), zb,
          0, 1.15, mats.stoneRailing, roadGroup, geometries,
        );
      }
      const curbGeo = new THREE.BoxGeometry(0.45, 2.8, 50.0);
      const curbMesh = new THREE.Mesh(curbGeo, mats.rockStone);
      curbMesh.position.set(gx + 0.05, 0.95, -67);
      curbMesh.receiveShadow = true;
      roadGroup.add(curbMesh);
      geometries.push(curbGeo);

      colliders.push({
        id: "COL_VR17E_EAST_GUARDRAIL",
        minX: gx - 0.18,
        maxX: gx + 0.28,
        minZ: -92,
        maxZ: -42,
        minY: -0.5,
        maxY: 4.5,
        kind: "guardrail",
      });
    }

    // Special errata T03: subtle granite skirt under VR15N south edge at Z=-100.25
    if (road.id === "VR15N") {
      const skirtGeo = new THREE.BoxGeometry(24, 0.42, 0.45);
      const skirt = new THREE.Mesh(skirtGeo, mats.mountainGranite);
      skirt.position.set(0, 3.082 - 0.21, -100.28);
      skirt.receiveShadow = true;
      roadGroup.add(skirt);
      geometries.push(skirtGeo);
    }

    // Render VR21 as one continuous terrain-hugging dirt trail ribbon + organic stones/boulders
    if (road.id === "VR21") {
      buildVr21ContinuousTrailMesh(
        getSmoothedVr21Points(),
        layerY,
        bundle.getTerrainY,
        mats.mountainEarth,
        mats.rockStone,
        roadGroup,
        geometries,
      );
      addVr21NaturalTrailDressings(segs, layerY, bundle.getTerrainY, mats, roadGroup, geometries);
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
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const geo = new THREE.BoxGeometry(w, 0.16, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w / tileMeters), uv.getY(i) * (d / tileMeters));
    }
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((minX + maxX) * 0.5, y + liftY - 0.08, (minZ + maxZ) * 0.5);
    mesh.receiveShadow = true;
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

  addPlazaApron("WALK_ENTRY_PLAZA", "南山迎宾广场", -10, 10, 189, 200, 0, 0.014, mats.graniteFlagstone);

  // Redesigned #03 Forecourt Plaza (`大雄宝殿丹墀广场`):
  // Ordered traditional Han-Buddhist coursed brick-stone grid + raised stone border curbs + imperial central runner strip!
  addTiledPlazaApron("WALK_MAIN_COURTYARD", "大雄宝殿丹墀广场", -32, 32, -3.7, 22.0, 0, 0.016, mats.courtyardPlaza, 4.8, 1.2);
  // Central imperial processional stone runner strip linking VR08 directly to #03's 11.2m grand stair
  addTiledPlazaApron("WALK_MAIN_IMPERIAL_STRIP", "大雄宝殿御道石带", -4.4, 4.4, -3.7, 22.0, 0, 0.022, mats.graniteImperial, 3.6, 1.4);
  // Crisp stone border curbing framing east, west & south forecourt edges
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

  addTiledPlazaApron("WALK_MID_COURTYARD", "中庭钟鼓礼佛坪", -30, 30, 22.5, 62, 0, 0.012, mats.courtyardPlaza, 5.2, 1.0);
  // VR21 terminates cleanly flush at PLAT01 south threshold (Z=-224.0, Y=58.0) with NO earth patch on marble!

  // Clean bluestone entrance spur walkways linking expanded V9.3 side halls directly to courtyard roads
  const ex = V93_EAST_SHIFT_M;
  const sideSpurs: Array<[string, string, number, number, number, number, number]> = [
    ["SPUR_#04", "观音殿步阶引道", 40.0, 51.2, -15.6, -12.4, 0],
    ["SPUR_#05", "地藏殿步阶引道", -51.2, -40.0, -15.6, -12.4, 0],
    ["SPUR_#06", "祖师殿步阶引道", -37.5, -24.0, 50.4, 53.6, 0],
    ["SPUR_#07", "伽蓝殿步阶引道", 24.0, 37.5, 50.4, 53.6, 0],
    ["SPUR_#08", "药师殿步阶引道", -64.0, -59.0, 50.4, 53.6, 0],
    ["SPUR_#09", "普贤殿步阶引道", 59.0, 64.0, 50.4, 53.6, 0],
    ["SPUR_#10", "鼓楼入口引道", -45.4, -34.0, 100.4, 103.6, 0],
    ["SPUR_#11", "钟楼入口引道", 34.0, 45.4, 100.4, 103.6, 0],
    ["SPUR_#12", "禅修堂步阶引道", -64.7, -59.0, 19.6, 22.4, 0],
    ["SPUR_#14", "罗汉堂步阶引道", -38.4, -28.0, 19.6, 22.4, 0],
    ["SPUR_#18", "法堂丹墀前坪", -14, 14, -51.2, -49.3, 2.4],
    ["SPUR_#19", "藏经阁前坪引道", -14, 14, -72.5, -69.6, 2.4],
    ["SPUR_#28M", "静修院主禅堂引道", 64.5 + ex, 72.5 + ex, 36.2, 39.8, 0],
    // Western Courtyard (`西苑禅居·五观院`) continuous unified-palette roads & connectors
    ["WEST_SPINE", "西苑纵轴石板长街", -116.3, -111.7, -23.0, 47.0, 0],
    ["WEST_CONN_16", "五观堂东阶连道", -121.6, -92.0, -22.2, -17.8, 0],
    ["WEST_CONN_17", "云水僧寮东阶连道", -123.9, -92.0, 12.0, 16.0, 0],
    ["WEST_CONN_22_EW", "西苑大寮南连道", -151.0, -114.0, -6.2, -2.2, 0],
    ["WEST_CONN_22_NS", "大寮后院转角步道", -151.0, -147.0, -22.0, -2.2, 0],
    ["WEST_CONN_22_IN", "大寮东阶连道", -156.2, -147.0, -22.0, -18.0, 0],
    ["SPUR_#33", "西苑净房东阶连道", -128.0, -126.0, 42.2, 45.8, 0],
  ];
  for (const [id, label, minX, maxX, minZ, maxZ, y] of sideSpurs) {
    addPlazaApron(id, label, minX, maxX, minZ, maxZ, y, 0.019, mats.bluestone, 2.5);
  }

  // Seamless stone intersection & corner junction pads for V9.3 coordinates
  const vx = V93_VR17E_X;
  const junctionPads: Array<[string, string, number, number, number, number, number, number, THREE.MeshStandardMaterial]> = [
    ["JUNC_VR02_REST", "南院东折道口", 17.5, 22.0, 161.2, 166.8, 0, 0.032, mats.graniteFlagstone],
    ["JUNC_VR17E_VR18", "放生池东步道口", vx - 3.6, vx + 3.8, -38.7, -32.3, 0, 0.032, mats.graniteFlagstone],
    ["JUNC_VR18_CORNER1", "放生池北拐角坪", 37.5, 42.5, -38.0, -33.0, 0, 0.028, mats.bluestone],
    ["JUNC_VR18_CORNER2", "莲池东拐角坪", 65.2 + ex, 70.8 + ex, -38.1, -32.9, 0, 0.028, mats.bluestone],
    ["JUNC_VR10_E", "大雄前坪东道口", vx - 3.6, vx + 3.6, -5.2, 0.8, 0, 0.032, mats.graniteFlagstone],
    ["JUNC_VR12_E", "大雄后坪东道口", vx - 3.6, vx + 3.6, -44.0, -38.5, 0, 0.032, mats.graniteFlagstone],
    ["JUNC_VR21_BOT", "通天云径南入口石坪", -4.2, 4.2, -148.0, -144.2, 5.8, 0.026, mats.graniteFlagstone],
  ];
  for (const [id, label, minX, maxX, minZ, maxZ, y, lift, mat] of junctionPads) {
    addPlazaApron(id, label, minX, maxX, minZ, maxZ, y, lift, mat, 2.2);
  }

  // Named courtyard & road zones for live first-person location display (V9.3 bounds)
  zoneNames.push(
    { id: "Z-ENTRY", name: "南山迎宾广场", minX: -24, maxX: 24, minZ: 170, maxZ: 205, priority: 1 },
    { id: "Z-FORECOURT", name: "山门前院（钟鼓坪）", minX: -66, maxX: 66, minZ: 88, maxZ: 148, priority: 1 },
    { id: "Z-MIDCOURT", name: "天王殿中庭", minX: -84, maxX: 84, minZ: 17, maxZ: 64, priority: 1 },
    { id: "Z-MAINCOURT", name: "大雄宝殿丹墀广场", minX: -72, maxX: 72, minZ: -40, maxZ: 22, priority: 2 },
    { id: "Z-UPPER", name: "法堂藏经上院台地", minX: -84, maxX: 84, minZ: -95, maxZ: -42, priority: 2 },
    { id: "Z-PAGODA", name: "灵云塔林", minX: -68, maxX: 68, minZ: -145, maxZ: -100, priority: 2 },
    { id: "Z-WESTCOURT", name: "西苑禅居·五观院", minX: -178, maxX: -96, minZ: -38, maxZ: 56, priority: 2 },
    { id: "Z-POND", name: "东北放生大莲池 · 莲苑", minX: 65 + ex, maxX: 148 + ex, minZ: -92, maxZ: -16, priority: 2 },
    { id: "Z-MEDITATE", name: "东麓静修禅院", minX: 66 + ex, maxX: 152 + ex, minZ: -10, maxZ: 84, priority: 2 },
    { id: "Z-VR17E", name: "东坡环山步道（VR17E）", minX: vx - 3.5, maxX: vx + 3.5, minZ: -95, maxZ: 170, priority: 3 },
    { id: "Z-VR21", name: "通天云径 · 盘山古道", minX: -20, maxX: 20, minZ: V93_SUMMIT_SOUTH_EDGE_Z - 0.5, maxZ: -145, priority: 3 },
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
    [-4.2, 0, 186], [4.2, 0, 186],
    [-4.2, 0, 152], [4.2, 0, 152],
    [-4.2, 0, 102], [4.2, 0, 102],
    [-4.2, 0, 56], [4.2, 0, 56],
    [-4.2, 0, 30], [4.2, 0, 30],
    [-4.2, 0, 10], [4.2, 0, 10],
    [-3.4, 2.4, -50], [3.4, 2.4, -50],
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
