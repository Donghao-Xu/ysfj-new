import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  V74_BUILDINGS,
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  V74_R21_PAVILION_SPUR,
  V74_ROADS,
} from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { sampleV74SteppedCorridorY } from "@/v74Temple/v74StairBuilder";

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hashSeed(i: number, j: number): number {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function distToSegmentXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return Math.hypot(px - ax, pz - az);
  const t = clamp01(((px - ax) * dx + (pz - az) * dz) / lenSq);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

/**
 * 连续山地与台地地形高程函数（沿 SL-04、R21 九十二级通天云径、R19、R20 及 R01 自动切削平滑路堑，
 * 保证道路及石阶表面永远清晰高于路基而不被山体吞没，同时保留外围山脊自然起伏）。
 */
export function getV74TerrainY(x: number, z: number): number {
  let baseY = 0.0;

  // 1. South approach drop Z > 74 -> -1.68 at Z=88
  if (z > 74.0) {
    const dropA = smoothstep(74.0, 82.0, z) * 1.2;
    const dropB = smoothstep(82.0, 89.0, z) * 0.48;
    baseY = -(dropA + dropB);
  }

  // 2. East lotus garden depression & waterside deck
  if (x >= 17.5 && x <= 25.4 && z >= -33.4 && z <= -25.6) {
    const pondMask =
      (1 - smoothstep(2.4, 3.6, Math.abs(x - 21.5))) *
      (1 - smoothstep(2.4, 3.6, Math.abs(z + 29.5)));
    baseY = Math.min(baseY, -0.46 * pondMask);
  } else if (x >= 24.8 && x <= 34.5 && z >= -34.5 && z <= -24.5) {
    const deckMask =
      smoothstep(24.4, 25.8, x) *
      (1 - smoothstep(3.6, 5.2, Math.abs(z + 29.5)));
    baseY = Math.max(baseY, 0.56 * deckMask);
  }

  // 3. Upper Dharma Terrace (Z07): Y = +1.20m for Z in [-55.8, -37.0]
  if (z < -33.0 && z >= -57.5) {
    const riseNorth = smoothstep(-33.2, -37.2, z);
    const eastSlope = x > 21.0 ? smoothstep(21.0, 29.0, x) : 0;
    const westRidge = x < -26.0 ? smoothstep(-26.0, -35.0, x) * 1.6 : 0;
    baseY = Math.max(baseY, 1.18 * riseNorth * (1 - 0.35 * eastSlope) + westRidge);
  }

  // 4. Rear Gate & SL-04 plateau: Z in [-68.5, -55.5] climbs 1.20 -> 4.20m
  if (z < -55.0 && z >= -68.5) {
    const tSL = smoothstep(-55.0, -68.0, z);
    baseY = 1.18 + tSL * 3.0;
  }

  // 5. Pagoda plateau & Rear Pavilions: Z in [-85.5, -68.0]
  if (z < -68.0 && z >= -86.0) {
    baseY = 4.18;
    const wMask = smoothstep(-10.0, -21.0, x) * smoothstep(-73.0, -83.0, z);
    const eMask = smoothstep(10.0, 19.0, x) * smoothstep(-73.0, -81.0, z);
    baseY += wMask * 1.8 + eMask * 1.2;
  }

  // 6. Cloud Switchback & Summit (Z < -84.5): mountain ridge spine climbs 4.20 -> 23.15m under [-10, -178], dropping away on N/W/E into abyss
  if (z < -84.5) {
    // Approximate ridge spine center X(z) following switchback [0,-84]->[-6,-98]->[14,-116]->[-14,-138]->[10,-156]->[-10,-172]->[-10,-178]
    const ridgeCenterX =
      z > -116
        ? THREE.MathUtils.lerp(-3.0, 10.0, smoothstep(-85, -116, z)) * 0.45
        : z > -156
          ? Math.sin((z + 116) * 0.085) * 6.0 - 2.0
          : THREE.MathUtils.lerp(-2.0, -10.0, smoothstep(-156, -176, z));
    const ridgeDist = Math.abs(x - ridgeCenterX);
    const spineMask = 1 - smoothstep(10.0, 32.0, ridgeDist);

    const tCloud = smoothstep(-84.5, -174.0, z);
    const spineY = 4.18 + tCloud * 18.95;
    const valleySlopeY = 4.18 + smoothstep(-84.5, -125.0, z) * 6.8 + Math.sin(x * 0.07 + z * 0.05) * 1.4;
    baseY = THREE.MathUtils.lerp(valleySlopeY, spineY, spineMask);

    if (x < -14 && z > -94) {
      const wPad = smoothstep(-14, -20, x) * (1 - smoothstep(-89, -94, z));
      baseY = THREE.MathUtils.lerp(baseY, 5.96, wPad);
    }
    if (z <= -166.0) {
      const dPlat = Math.hypot((x + 10.0) / 8.8, (z + 178.0) / 7.8);
      const platMask = 1 - smoothstep(0.82, 1.55, dPlat);
      const abyssY = 8.4 + Math.sin(x * 0.06) * Math.cos(z * 0.055) * 2.2;
      baseY = THREE.MathUtils.lerp(Math.min(baseY, abyssY + (1 - smoothstep(-172, -196, z)) * 5.0), 23.15, platMask);
    }
  }

  // 7. Outer mountain flank framing (strictly capped <= 18.6m so all surrounding ridges lie below +24m Cloud Summit)
  const outX = Math.max(0, Math.abs(x) - 36.5);
  const outZSouth = Math.max(0, z - 91.0);
  const outZNorth = Math.max(0, -184.5 - z);
  const outerDist = Math.hypot(outX, outZSouth + outZNorth);

  if (outerDist > 0.1) {
    const ridgeWave =
      Math.sin(x * 0.052 + 0.4) * Math.cos(z * 0.044 - 0.3) * 2.8 +
      Math.sin(x * 0.11 - z * 0.085) * 1.2;
    const flankBoost = smoothstep(0.5, 44.0, outerDist) * 7.8;
    if (z > 82 && Math.abs(x) < 28) {
      baseY -= smoothstep(82, 120, z) * 1.8;
    } else {
      const outerCapMask = smoothstep(4.0, 26.0, outerDist);
      const added = baseY + flankBoost + smoothstep(2.0, 20.0, outerDist) * ridgeWave;
      const horizonRoll = 12.2 + ridgeWave * 0.95;
      baseY = THREE.MathUtils.lerp(added, Math.min(18.2, horizonRoll), outerCapMask * 0.72);
    }
  }

  // Enforce strict horizon height ceiling <= 18.8m anywhere outside immediate summit peak & upper R21 spine
  const distSummitPeak = Math.hypot(x + 10.0, z + 178.0);
  const nearSummitZone = distSummitPeak < 24.0 || (z < -128 && z >= -176 && Math.abs(x) < 18.0);
  if (!nearSummitZone && baseY > 18.6) {
    baseY = 18.6 - (baseY - 18.6) * 0.15;
  }

  // 8. Mountain road corridor grading via V74_ROAD_STAIR_MASTER SSOT (-0.26m below treads/landings/ramps)
  const cor = sampleV74SteppedCorridorY(x, z);
  if (cor) {
    const subgradeHalfW = cor.halfWidth + 1.45;
    const shoulderEdge = cor.dist - subgradeHalfW;
    const w = 1 - smoothstep(0.0, 2.0, shoulderEdge);
    if (w > 0.001) {
      baseY = THREE.MathUtils.lerp(baseY, cor.targetY - 0.26, w);
    }
  }

  return Number(baseY.toFixed(3));
}

function isPointClearOfArchitectureAndRoads(
  x: number,
  z: number,
  buildingMargin = 2.2,
  roadMargin = 1.65,
): boolean {
  for (const b of V74_BUILDINGS) {
    const bx0 = b.worldBox3.min[0] - buildingMargin;
    const bx1 = b.worldBox3.max[0] + buildingMargin;
    const bz0 = b.worldBox3.min[2] - buildingMargin;
    const bz1 = b.worldBox3.max[2] + buildingMargin;
    if (x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1) {
      return false;
    }
  }

  if (
    x >= V74_CLOUD_PLATFORM.bounds.minX - buildingMargin &&
    x <= V74_CLOUD_PLATFORM.bounds.maxX + buildingMargin &&
    z >= V74_CLOUD_PLATFORM.bounds.minZ - buildingMargin &&
    z <= V74_CLOUD_PLATFORM.bounds.maxZ + buildingMargin
  ) {
    return false;
  }
  if (
    x >= V74_LOTUS_POND.bounds.minX - 1.4 &&
    x <= V74_LOTUS_POND.bounds.maxX + 1.4 &&
    z >= V74_LOTUS_POND.bounds.minZ - 1.4 &&
    z <= V74_LOTUS_POND.bounds.maxZ + 1.4
  ) {
    return false;
  }

  for (const r of V74_ROADS) {
    const clearHalf = r.width * 0.5 + roadMargin;
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const a = r.waypoints[i];
      const b = r.waypoints[i + 1];
      if (distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) < clearHalf) {
        return false;
      }
    }
  }
  for (let i = 0; i < V74_R21_PAVILION_SPUR.waypoints.length - 1; i++) {
    const a = V74_R21_PAVILION_SPUR.waypoints[i];
    const b = V74_R21_PAVILION_SPUR.waypoints[i + 1];
    if (
      distToSegmentXZ(x, z, a[0], a[2], b[0], b[2]) <
      V74_R21_PAVILION_SPUR.width * 0.5 + roadMargin
    ) {
      return false;
    }
  }

  return true;
}

function mergeWithNormalsAndUV(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      c.setAttribute(
        "uv1",
        new THREE.BufferAttribute(new Float32Array(c.attributes.uv.array as Float32Array), 2),
      );
    }
    for (const k of Object.keys(c.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv" && k !== "uv1") {
        c.deleteAttribute(k);
      }
    }
    return c;
  });
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) {
    throw new Error("mergeWithNormalsAndUV failed");
  }
  return m;
}

export type BuiltV74Terrain = {
  group: THREE.Group;
  walkableMeshes: THREE.Object3D[];
  cloudSeaMeshes: THREE.Mesh[];
  updateCloudShaderTime: (elapsedSec: number, dense: boolean, tintHex: number) => void;
  treeCount: number;
  bambooCount: number;
  rockCount: number;
  dispose: () => void;
};

/**
 * 构建 V7.4 全寺连续山地地形、分级台地护坡、东北放生莲池、
 * 多树种生态松柏银杏、多层翠竹、天然山石群及动态着色器低空云海
 */
export function buildV74TerrainAndNature(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV74Terrain {
  const group = new THREE.Group();
  group.name = "v74-terrain-and-mountain-nature";
  const disposables: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const cloudSeaMeshes: THREE.Mesh[] = [];

  // 1. High-resolution subdivided continuous mountain heightfield mesh
  const segX = 160;
  const segZ = 210;
  const spanX = 320;
  const spanZ = 420;
  const centerX = 0;
  const centerZ = -55; // covers Z in [-265, +155], X in [-160, +160]

  const terrainGeo = new THREE.PlaneGeometry(spanX, spanZ, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(centerX, 0, centerZ);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const uvAttr = terrainGeo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let vy = getV74TerrainY(vx, vz);

    // Depress terrain safely below paved courtyard pads, terraces & stepped gates
    const inCoreCourtyard = Math.abs(vx) < 35.5 && vz > -56.5 && vz < 74.5;
    if (inCoreCourtyard) {
      vy -= 0.085;
    } else if (vz <= -56.5 && vz >= -184.5 && Math.abs(vx) < 32) {
      vy -= 0.08;
    }
    if (Math.abs(vx) <= 5.0 && vz >= -61.8 && vz <= -57.2) {
      vy = Math.min(vy, 1.72);
    }
    if (Math.abs(vx) <= 11.5 && vz >= -84.5 && vz <= -67.5) {
      vy = Math.min(vy, 4.02);
    }
    if (vx >= -29.2 && vx <= -18.8 && vz >= -91.2 && vz <= -80.8) {
      vy = Math.min(vy, 5.76);
    }
    if (vx >= 16.8 && vx <= 27.2 && vz >= -87.2 && vz <= -76.8) {
      vy = Math.min(vy, 5.16);
    }

    posAttr.setY(i, vy);
    uvAttr.setXY(i, vx * 0.12, vz * 0.12);

    const mossMix = clamp01(1 - vy / 16.0);
    const distEdge = Math.max(0, Math.abs(vx) - 34) / 40;
    const microVar = (hashSeed(Math.round(vx * 2), Math.round(vz * 2)) - 0.5) * 0.08;
    const r = 0.53 + (1 - mossMix) * 0.17 - distEdge * 0.06 + microVar;
    const g = 0.61 + mossMix * 0.09 - distEdge * 0.04 + microVar * 0.7;
    const b = 0.45 + (1 - mossMix) * 0.18 + microVar * 0.4;
    colors[i * 3] = clamp01(r);
    colors[i * 3 + 1] = clamp01(g);
    colors[i * 3 + 2] = clamp01(b);
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvAttr.array), 2));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMesh = new THREE.Mesh(terrainGeo, materials.mountainForestGround);
  terrainMesh.name = "v74-mountain-terrain-heightfield";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);
  walkableMeshes.push(terrainMesh);

  // 2. Terraced courtyard bluestone base pads (top exactly at 0.00 / 1.20 / 4.20 / 6.00 / 5.40 / 0.60, non-overlapping!)
  const courtPads: Array<{
    name: string;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    mat: THREE.Material;
    walkable?: boolean;
  }> = [
    {
      name: "z01-entry-plaza-pad",
      x: 0,
      y: -0.025,
      z: 62.5,
      w: 28.0,
      h: 0.05,
      d: 24.0,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z02-z05-main-courtyard-pad",
      x: -1.2,
      y: -0.025,
      z: 8.5,
      w: 44.5,
      h: 0.05,
      d: 84.0,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z07-upper-dharma-terrace-deck",
      x: -1.0,
      y: 1.15,
      z: -46.8,
      w: 50.0,
      h: 0.1,
      d: 19.2,
      mat: materials.base.bluestone,
      walkable: true,
    },
    {
      name: "z07-retaining-wall-west",
      x: -14.35,
      y: 0.6,
      z: -37.0,
      w: 24.0,
      h: 1.24,
      d: 0.65,
      mat: materials.base.granite,
    },
    {
      name: "z07-retaining-wall-east",
      x: 13.95,
      y: 0.6,
      z: -37.0,
      w: 23.2,
      h: 1.24,
      d: 0.65,
      mat: materials.base.granite,
    },
    {
      name: "z08-rear-gate-retaining-w",
      x: -7.1,
      y: 1.5,
      z: -57.2,
      w: 10.8,
      h: 0.68,
      d: 0.6,
      mat: materials.base.granite,
    },
    {
      name: "z08-rear-gate-retaining-e",
      x: 7.1,
      y: 1.5,
      z: -57.2,
      w: 10.8,
      h: 0.68,
      d: 0.6,
      mat: materials.base.granite,
    },
    {
      name: "z08-pagoda-plateau-pad",
      x: 0,
      y: 4.14,
      z: -75.9,
      w: 22.0,
      h: 0.12,
      d: 16.0,
      mat: materials.base.walkwayStone,
      walkable: true,
    },
    {
      name: "z09-west-pavilion-terrace",
      x: -24.0,
      y: 5.93,
      z: -86.0,
      w: 9.2,
      h: 0.14,
      d: 9.2,
      mat: materials.base.granite,
      walkable: true,
    },
    {
      name: "z09-east-pavilion-terrace",
      x: 22.0,
      y: 5.33,
      z: -82.0,
      w: 9.2,
      h: 0.14,
      d: 9.2,
      mat: materials.base.granite,
      walkable: true,
    },
    {
      name: "z06-waterside-stone-deck",
      x: 29.0,
      y: 0.54,
      z: -29.8,
      w: 8.6,
      h: 0.12,
      d: 9.4,
      mat: materials.base.granite,
      walkable: true,
    },
  ];

  for (const pad of courtPads) {
    const g = new THREE.BoxGeometry(pad.w, pad.h, pad.d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(
        k,
        uv.getX(k) * Math.max(1, pad.w / 2.4),
        uv.getY(k) * Math.max(1, pad.d / 2.4),
      );
    }
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv.array), 2));
    disposables.push(g);
    const m = new THREE.Mesh(g, pad.mat);
    m.name = pad.name;
    m.position.set(pad.x, pad.y, pad.z);
    m.receiveShadow = true;
    m.castShadow = castShadow && pad.h > 0.4;
    group.add(m);
    if (pad.walkable) {
      walkableMeshes.push(m);
    }
  }

  // 3. Perimeter Monastery Enclosure Walls
  const wallSegments: Array<{
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    name: string;
  }> = [
    { name: "monastery-wall-south-west", x: -20.5, y: 1.35, z: 46.0, w: 30.2, h: 2.7, d: 0.42 },
    { name: "monastery-wall-south-east", x: 19.8, y: 1.35, z: 46.0, w: 28.8, h: 2.7, d: 0.42 },
    { name: "monastery-wall-west-lower", x: -36.8, y: 1.35, z: 6.5, w: 0.44, h: 2.7, d: 79.4 },
    { name: "monastery-wall-east-lower", x: 36.2, y: 1.35, z: 6.5, w: 0.44, h: 2.7, d: 79.4 },
  ];
  const wallBodyGeos: THREE.BufferGeometry[] = [];
  const wallCapGeos: THREE.BufferGeometry[] = [];
  for (const wSeg of wallSegments) {
    const body = new THREE.BoxGeometry(wSeg.w, wSeg.h, wSeg.d);
    body.translate(wSeg.x, wSeg.y, wSeg.z);
    wallBodyGeos.push(body.toNonIndexed());
    body.dispose();

    const cap = new THREE.BoxGeometry(wSeg.w + 0.18, 0.22, wSeg.d + 0.24);
    cap.translate(wSeg.x, wSeg.y + wSeg.h * 0.5 + 0.11, wSeg.z);
    wallCapGeos.push(cap.toNonIndexed());
    cap.dispose();
  }
  const mergedWallBody = mergeGeometries(wallBodyGeos, false);
  const mergedWallCap = mergeGeometries(wallCapGeos, false);
  for (const g of wallBodyGeos) g.dispose();
  for (const g of wallCapGeos) g.dispose();
  disposables.push(mergedWallBody, mergedWallCap);

  const wallBodyMesh = new THREE.Mesh(mergedWallBody, materials.base.plasterOchre);
  wallBodyMesh.name = "v74-monastery-enclosure-walls";
  wallBodyMesh.castShadow = castShadow;
  wallBodyMesh.receiveShadow = true;
  group.add(wallBodyMesh);

  const wallCapMesh = new THREE.Mesh(mergedWallCap, materials.base.roofTileGrey);
  wallCapMesh.name = "v74-monastery-enclosure-wall-caps";
  wallCapMesh.castShadow = castShadow;
  wallCapMesh.receiveShadow = true;
  group.add(wallCapMesh);

  // 4. Northeast Lotus Pond (POND-LOTUS-01 at [21.5, -0.35, -29.5]) with rich lotus pads, blossoms & coping
  const pondGroup = new THREE.Group();
  pondGroup.name = "POND-LOTUS-01";
  const pondCx = V74_LOTUS_POND.anchor[0];
  const pondCz = V74_LOTUS_POND.anchor[2];
  const pondWaterGeo = new THREE.PlaneGeometry(5.8, 5.8, 6, 6);
  pondWaterGeo.rotateX(-Math.PI / 2);
  disposables.push(pondWaterGeo);
  const pondWater = new THREE.Mesh(pondWaterGeo, materials.lotusWater);
  pondWater.name = "pond-lotus-water";
  pondWater.position.set(pondCx, V74_LOTUS_POND.waterY, pondCz);
  pondWater.receiveShadow = true;
  pondGroup.add(pondWater);

  // Pond stone bed floor beneath water so water shows depth
  const pondFloorGeo = new THREE.BoxGeometry(5.8, 0.1, 5.8);
  disposables.push(pondFloorGeo);
  const pondFloor = new THREE.Mesh(pondFloorGeo, materials.base.bluestone);
  pondFloor.position.set(pondCx, -0.45, pondCz);
  pondGroup.add(pondFloor);

  // Coping rim around pond (leaving bridge corridor Z in [-30.65, -28.35] smoothly joined at W & E edges)
  const copingSpecs: Array<[number, number, number, number]> = [
    [pondCx, pondCz - 3.05, 6.4, 0.34],
    [pondCx, pondCz + 3.05, 6.4, 0.34],
    [pondCx - 3.05, pondCz - 2.05, 0.34, 1.9],
    [pondCx - 3.05, pondCz + 2.05, 0.34, 1.9],
    [pondCx + 3.05, pondCz - 2.05, 0.34, 1.9],
    [pondCx + 3.05, pondCz + 2.05, 0.34, 1.9],
  ];
  const copingGeos: THREE.BufferGeometry[] = copingSpecs.map(([cx, cz, cw, cd]) => {
    const g = new THREE.BoxGeometry(cw, 0.42, cd).toNonIndexed();
    g.translate(cx, 0.04, cz);
    return g;
  });
  const mergedCoping = mergeGeometries(copingGeos, false);
  for (const g of copingGeos) g.dispose();
  disposables.push(mergedCoping);
  const copingMesh = new THREE.Mesh(mergedCoping, materials.base.granite);
  copingMesh.name = "pond-lotus-stone-rim";
  copingMesh.castShadow = castShadow;
  copingMesh.receiveShadow = true;
  pondGroup.add(copingMesh);

  // Lotus pads & layered multi-petal blossoms (placed clear of the bridge footprint Z in [-30.5, -28.5])
  const padGeo = new THREE.CircleGeometry(0.28, 14);
  padGeo.rotateX(-Math.PI / 2);
  disposables.push(padGeo);
  const padLocations: Array<[number, number, number]> = [
    [19.6, -27.4, 0.95],
    [20.4, -28.0, 1.15],
    [21.6, -27.3, 0.9],
    [22.9, -27.8, 1.1],
    [23.5, -27.2, 0.85],
    [19.8, -31.2, 1.15],
    [20.9, -31.8, 0.92],
    [22.4, -31.4, 1.05],
    [23.4, -31.0, 1.2],
    [21.4, -30.9, 0.88],
  ];
  const padInst = new THREE.InstancedMesh(padGeo, materials.lotusLeaf, padLocations.length);
  padInst.name = "pond-lotus-pads";
  const dummy = new THREE.Object3D();

  // Multi-petal cupped lotus blossom geometry
  const blossomParts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 6; p++) {
    const ang = (p / 6) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.055, 6, 5).toNonIndexed();
    petal.scale(0.7, 1.4, 0.35);
    petal.rotateX(0.5);
    petal.rotateY(ang);
    petal.translate(Math.sin(ang) * 0.055, 0.05, Math.cos(ang) * 0.055);
    blossomParts.push(petal);
  }
  const lotusBloomGeo = mergeWithNormalsAndUV(blossomParts);
  disposables.push(lotusBloomGeo);
  const bloomInst = new THREE.InstancedMesh(lotusBloomGeo, materials.lotusPetal, 6);
  bloomInst.name = "pond-lotus-blossoms";

  for (let i = 0; i < padLocations.length; i++) {
    const [lx, lz, sc] = padLocations[i];
    dummy.position.set(lx, V74_LOTUS_POND.waterY + 0.012, lz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);
    if (i < 6) {
      dummy.position.set(lx + 0.05, V74_LOTUS_POND.waterY + 0.02, lz);
      dummy.scale.set(1.15, 1.15, 1.15);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(i, dummy.matrix);
    }
  }
  padInst.instanceMatrix.needsUpdate = true;
  bloomInst.instanceMatrix.needsUpdate = true;
  padInst.computeBoundingSphere();
  bloomInst.computeBoundingSphere();
  pondGroup.add(padInst, bloomInst);
  group.add(pondGroup);

  // 5. Multi-Species Ecological Forest:
  //    - Species A: Gnarled Mountain Pines (迎客松/古松) with layered horizontal needle pads
  //    - Species B: Tall Mountain Cypresses (苍翠古柏) with rich textured crowns
  //    - Species C: Courtyard Golden-Green Ginkgo / Bodhi Trees (银杏/菩提)
  const pineList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  const cypressList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];
  const ginkgoList: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];

  // Curated courtyard trees (ginkgos & sculpted welcoming pines, strictly clear of #05 & all roads)
  const curatedCourtyardPlacements: Array<{ x: number; z: number; sc: number; kind: "ginkgo" | "pine" | "cypress" }> = [
    { x: -7.8, z: 59.5, sc: 0.96, kind: "pine" },
    { x: 7.8, z: 59.5, sc: 0.98, kind: "pine" },
    { x: -16.2, z: 49.5, sc: 1.04, kind: "ginkgo" },
    { x: 16.2, z: 49.5, sc: 1.02, kind: "ginkgo" },
    { x: -17.2, z: 26.5, sc: 0.95, kind: "cypress" },
    { x: 16.0, z: 26.5, sc: 0.96, kind: "cypress" },
    { x: -16.6, z: -4.2, sc: 0.94, kind: "ginkgo" },
    { x: 15.8, z: -4.2, sc: 0.96, kind: "ginkgo" },
    { x: -7.4, z: -30.2, sc: 0.94, kind: "pine" },
    { x: 7.4, z: -30.2, sc: 0.94, kind: "pine" },
    { x: -16.8, z: -51.5, sc: 1.02, kind: "ginkgo" },
    { x: 16.5, z: -51.5, sc: 1.02, kind: "ginkgo" },
    { x: -12.2, z: -71.5, sc: 1.04, kind: "pine" },
    { x: 12.2, z: -71.5, sc: 1.04, kind: "pine" },
    { x: -21.2, z: -77.5, sc: 1.1, kind: "pine" },
    { x: -28.5, z: -83.5, sc: 1.16, kind: "pine" },
  ];

  for (const item of curatedCourtyardPlacements) {
    if (isPointClearOfArchitectureAndRoads(item.x, item.z, 2.0, 1.55)) {
      const rec = {
        x: item.x,
        y: getV74TerrainY(item.x, item.z),
        z: item.z,
        scale: item.sc,
        rot: item.x * 0.7 + item.z,
        tint: hashSeed(Math.round(item.x * 10), Math.round(item.z * 10)),
      };
      if (item.kind === "ginkgo") ginkgoList.push(rec);
      else if (item.kind === "pine") pineList.push(rec);
      else cypressList.push(rec);
    }
  }

  // Deterministic mountain ring forest outside monastery & along rear mountain slopes
  for (let gx = -110; gx <= 110; gx += 7.2) {
    for (let gz = -205; gz <= 108; gz += 7.2) {
      const rx = gx + (hashSeed(gx, gz) - 0.5) * 4.2;
      const rz = gz + (hashSeed(gz, gx + 19) - 0.5) * 4.2;
      const insideInnerFlat = Math.abs(rx) < 35.5 && rz > -56.0 && rz < 76.0;
      if (insideInnerFlat) continue;
      // Reserve East Bamboo Zone
      if (rx >= 11 && rx <= 33 && rz >= -86 && rz <= -32) continue;
      if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.7, 1.95)) continue;
      if (rz >= 74 && rz <= 96 && Math.abs(rx) < 4.5) continue;
      // Keep cloud summit pinnacle & panoramic cliff rim clear of tall trees blocking the view
      if (Math.hypot(rx + 10.0, rz + 178.0) < 18.0) continue;

      const ty = getV74TerrainY(rx, rz);
      if (ty > 19.2) continue;
      const seed = hashSeed(gx + 5, gz + 11);
      const scale = 0.86 + seed * 0.78;
      const rec = {
        x: Number(rx.toFixed(2)),
        y: ty,
        z: Number(rz.toFixed(2)),
        scale: Number(scale.toFixed(2)),
        rot: hashSeed(gx + 13, gz + 23) * Math.PI * 2,
        tint: hashSeed(gx + 29, gz + 37),
      };
      if (seed < 0.46) {
        pineList.push(rec);
      } else if (seed < 0.88) {
        cypressList.push(rec);
      } else {
        ginkgoList.push(rec);
      }
    }
  }

  // Build Species A: Gnarled Mountain Pine (leaning curved multi-branch trunk + broad tiered needle clouds)
  const pineTrunkParts: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.14, 0.23, 2.2, 7).rotateZ(0.1).translate(0.1, 1.1, 0),
    new THREE.CylinderGeometry(0.09, 0.14, 1.9, 7).rotateZ(-0.18).translate(0.02, 2.9, 0.04),
    new THREE.CylinderGeometry(0.05, 0.08, 1.35, 6).rotateZ(0.82).translate(-0.55, 2.85, 0.08),
    new THREE.CylinderGeometry(0.045, 0.075, 1.25, 6).rotateZ(-0.76).translate(0.55, 3.25, -0.1),
  ];
  const pineTrunkGeo = mergeWithNormalsAndUV(pineTrunkParts);
  disposables.push(pineTrunkGeo);

  const pinePadSpecs: Array<[number, number, number, number, number]> = [
    [-0.9, 3.2, 0.18, 1.15, 0.48],
    [0.88, 3.65, -0.16, 1.22, 0.52],
    [0.05, 4.35, 0.05, 1.48, 0.58],
    [-0.38, 4.9, -0.25, 0.95, 0.44],
    [0.32, 5.15, 0.22, 0.92, 0.42],
  ];
  const pineCrownParts = pinePadSpecs.map(([px, py, pz, rx, ry]) => {
    const pad = new THREE.DodecahedronGeometry(rx, 1);
    pad.scale(1.0, ry / rx, 0.92);
    pad.translate(px, py, pz);
    return pad;
  });
  const pineCrownGeo = mergeWithNormalsAndUV(pineCrownParts);
  disposables.push(pineCrownGeo);

  const pineNeedleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
  });
  ownedMaterials.push(pineNeedleMat);

  // Build Species B: Tall Mountain Cypress (columnar tiered organic silhouette)
  const cypressTrunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 3.4, 7).translate(0, 1.7, 0);
  disposables.push(cypressTrunkGeo);
  const cyCrownParts: THREE.BufferGeometry[] = [];
  for (let tier = 0; tier < 5; tier++) {
    const r = 1.18 - tier * 0.18;
    const lobe = new THREE.DodecahedronGeometry(r, 1);
    lobe.scale(1.0, 1.12, 1.0);
    lobe.rotateY(tier * 0.7);
    lobe.translate(0, 2.35 + tier * 0.85, 0);
    cyCrownParts.push(lobe);
  }
  const cypressCrownGeo = mergeWithNormalsAndUV(cyCrownParts);
  disposables.push(cypressCrownGeo);

  const cypressFoliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
  });
  ownedMaterials.push(cypressFoliageMat);

  // Build Species C: Courtyard Golden-Green Ginkgo (light grey bark + airy multi-lobe golden-chartreuse crown)
  const ginkgoTrunkParts: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.12, 0.2, 2.4, 7).translate(0, 1.2, 0),
    new THREE.CylinderGeometry(0.055, 0.085, 1.2, 6).rotateZ(0.45).translate(-0.35, 2.65, 0.1),
    new THREE.CylinderGeometry(0.055, 0.085, 1.2, 6).rotateZ(-0.42).translate(0.35, 2.65, -0.1),
  ];
  const ginkgoTrunkGeo = mergeWithNormalsAndUV(ginkgoTrunkParts);
  const ginkgoBarkMat = new THREE.MeshStandardMaterial({
    color: 0x7b7467,
    roughness: 0.88,
  });
  const ginkgoLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.02,
  });
  const ginkgoCrownParts = [
    new THREE.DodecahedronGeometry(1.18, 1).translate(0, 3.85, 0),
    new THREE.DodecahedronGeometry(0.92, 1).translate(-0.75, 3.35, 0.35),
    new THREE.DodecahedronGeometry(0.95, 1).translate(0.72, 3.45, -0.3),
    new THREE.DodecahedronGeometry(0.84, 1).translate(0.15, 3.35, 0.78),
    new THREE.DodecahedronGeometry(0.82, 1).translate(-0.2, 4.4, -0.18),
  ];
  const ginkgoCrownGeo = mergeWithNormalsAndUV(ginkgoCrownParts);
  disposables.push(ginkgoTrunkGeo, ginkgoCrownGeo);
  ownedMaterials.push(ginkgoBarkMat, ginkgoLeafMat);

  const populateTreeSpecies = (
    items: typeof pineList,
    trunkGeo: THREE.BufferGeometry,
    trunkMat: THREE.Material,
    crownGeo: THREE.BufferGeometry,
    crownMat: THREE.Material,
    prefix: string,
    colorFn: (tint: number, target: THREE.Color) => void,
  ) => {
    if (items.length === 0) return;
    const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, items.length);
    tInst.name = `${prefix}-trunks`;
    tInst.castShadow = castShadow;
    tInst.receiveShadow = true;

    const cInst = new THREE.InstancedMesh(crownGeo, crownMat, items.length);
    cInst.name = `${prefix}-crowns`;
    cInst.castShadow = castShadow;
    cInst.receiveShadow = true;

    const col = new THREE.Color();
    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      dummy.position.set(t.x, t.y - 0.08, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      cInst.setMatrixAt(i, dummy.matrix);
      colorFn(t.tint, col);
      cInst.setColorAt(i, col);
    }
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    tInst.computeBoundingSphere();
    cInst.computeBoundingSphere();
    group.add(tInst, cInst);
  };

  populateTreeSpecies(
    pineList,
    pineTrunkGeo,
    materials.base.cypressBark,
    pineCrownGeo,
    pineNeedleMat,
    "v74-forest-pine",
    (t, col) => col.setRGB(0.16 + t * 0.07, 0.31 + t * 0.09, 0.18 + t * 0.05),
  );
  populateTreeSpecies(
    cypressList,
    cypressTrunkGeo,
    materials.base.cypressBark,
    cypressCrownGeo,
    cypressFoliageMat,
    "v74-forest-cypress",
    (t, col) => col.setRGB(0.14 + t * 0.05, 0.28 + t * 0.08, 0.21 + t * 0.05),
  );
  populateTreeSpecies(
    ginkgoList,
    ginkgoTrunkGeo,
    ginkgoBarkMat,
    ginkgoCrownGeo,
    ginkgoLeafMat,
    "v74-courtyard-ginkgo",
    (t, col) => col.setRGB(0.56 + t * 0.18, 0.58 + t * 0.14, 0.18 + t * 0.08),
  );

  const totalTreeCount = pineList.length + cypressList.length + ginkgoList.length;

  // 6. Layered Multi-Culm East Bamboo Grove
  const bambooPositions: Array<{ x: number; y: number; z: number; h: number; tilt: number; rot: number; tint: number }> = [];
  for (let bx = 12.2; bx <= 34.0; bx += 2.15) {
    for (let bz = -87.0; bz <= -24.0; bz += 2.2) {
      const rx = bx + (hashSeed(bx * 10, bz * 10) - 0.5) * 1.4;
      const rz = bz + (hashSeed(bz * 10, bx * 10 + 7) - 0.5) * 1.4;
      if (!isPointClearOfArchitectureAndRoads(rx, rz, 1.75, 1.35)) continue;
      if (hashSeed(Math.round(rx * 7), Math.round(rz * 7)) > 0.68) continue;
      bambooPositions.push({
        x: Number(rx.toFixed(2)),
        y: getV74TerrainY(rx, rz),
        z: Number(rz.toFixed(2)),
        h: 0.8 + hashSeed(Math.round(rx * 13), Math.round(rz * 17)) * 0.58,
        tilt: (hashSeed(Math.round(rx * 5), Math.round(rz * 3)) - 0.5) * 0.12,
        rot: hashSeed(Math.round(rx * 9), Math.round(rz * 11)) * Math.PI * 2,
        tint: hashSeed(Math.round(rx * 19), Math.round(rz * 23)),
      });
    }
  }

  // 3 splayed bamboo stalks per clump + 4 airy foliage canopies
  const culmCluster = mergeWithNormalsAndUV([
    new THREE.CylinderGeometry(0.036, 0.052, 5.2, 6).translate(0, 2.6, 0),
    new THREE.CylinderGeometry(0.032, 0.048, 4.8, 6).rotateZ(0.06).translate(-0.14, 2.4, 0.1),
    new THREE.CylinderGeometry(0.03, 0.044, 4.5, 6).rotateX(-0.06).translate(0.12, 2.25, -0.12),
  ]);
  const leafSprayCluster = mergeWithNormalsAndUV([
    new THREE.DodecahedronGeometry(0.68, 0).scale(1.15, 0.52, 1.05).translate(0, 4.9, 0),
    new THREE.DodecahedronGeometry(0.58, 0).scale(1.1, 0.48, 0.95).translate(-0.24, 4.35, 0.18),
    new THREE.DodecahedronGeometry(0.54, 0).scale(1.1, 0.48, 0.95).translate(0.24, 3.95, -0.18),
    new THREE.DodecahedronGeometry(0.46, 0).scale(1.05, 0.46, 0.9).translate(0.08, 3.45, 0.2),
  ]);
  disposables.push(culmCluster, leafSprayCluster);

  const bambooGreenMat = new THREE.MeshStandardMaterial({
    color: 0x4f7e42,
    roughness: 0.68,
    metalness: 0.04,
  });
  const bambooLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });
  ownedMaterials.push(bambooGreenMat, bambooLeafMat);

  const culmInst = new THREE.InstancedMesh(culmCluster, bambooGreenMat, Math.max(1, bambooPositions.length));
  culmInst.name = "v74-east-bamboo-culms";
  culmInst.castShadow = castShadow;
  const bLeafInst = new THREE.InstancedMesh(leafSprayCluster, bambooLeafMat, Math.max(1, bambooPositions.length));
  bLeafInst.name = "v74-east-bamboo-leaves";
  bLeafInst.castShadow = castShadow;

  const bCol = new THREE.Color();
  for (let i = 0; i < bambooPositions.length; i++) {
    const bp = bambooPositions[i];
    dummy.position.set(bp.x, bp.y - 0.05, bp.z);
    dummy.rotation.set(bp.tilt, bp.rot, bp.tilt * 0.6);
    dummy.scale.set(1, bp.h, 1);
    dummy.updateMatrix();
    culmInst.setMatrixAt(i, dummy.matrix);
    bLeafInst.setMatrixAt(i, dummy.matrix);
    bCol.setRGB(0.2 + bp.tint * 0.1, 0.42 + bp.tint * 0.14, 0.16 + bp.tint * 0.06);
    bLeafInst.setColorAt(i, bCol);
  }
  culmInst.instanceMatrix.needsUpdate = true;
  bLeafInst.instanceMatrix.needsUpdate = true;
  if (bLeafInst.instanceColor) bLeafInst.instanceColor.needsUpdate = true;
  culmInst.computeBoundingSphere();
  bLeafInst.computeBoundingSphere();
  group.add(culmInst, bLeafInst);

  // 7. Layered Scenic Mountain Rock Clusters (InstancedMesh)
  const rockClusterGeo = mergeWithNormalsAndUV([
    new THREE.DodecahedronGeometry(0.95, 1).scale(1.3, 0.76, 1.05).translate(0, 0.35, 0),
    new THREE.DodecahedronGeometry(0.62, 1).scale(0.95, 1.15, 0.85).rotateZ(0.24).translate(0.55, 0.52, -0.25),
    new THREE.DodecahedronGeometry(0.52, 0).scale(1.15, 0.62, 0.92).rotateY(0.7).translate(-0.62, 0.22, 0.32),
  ]);
  disposables.push(rockClusterGeo);
  const rockCoords: Array<{ x: number; z: number; s: number; r: number }> = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const rad = i % 3 === 0 ? 43 + (i % 5) * 3.8 : i % 2 === 0 ? 37.5 : 29.0;
    const rx = Math.cos(angle) * rad * 0.92;
    const rz = -42 + Math.sin(angle) * 86;
    if (!isPointClearOfArchitectureAndRoads(rx, rz, 2.0, 1.6)) continue;
    rockCoords.push({ x: rx, z: rz, s: 0.65 + (i % 4) * 0.42, r: i * 0.95 });
  }
  const rockInst = new THREE.InstancedMesh(rockClusterGeo, materials.mountainRock, Math.max(1, rockCoords.length));
  rockInst.name = "v74-scenic-mountain-rocks";
  rockInst.receiveShadow = true;
  rockInst.castShadow = castShadow;
  for (let i = 0; i < rockCoords.length; i++) {
    const rk = rockCoords[i];
    const ry = getV74TerrainY(rk.x, rk.z);
    dummy.position.set(rk.x, ry - 0.1 * rk.s, rk.z);
    dummy.rotation.set(0.08, rk.r, 0.05);
    dummy.scale.setScalar(rk.s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 8. Layered Distant Mountain Silhouette Horizon Rings (strictly <= +19.4m so summit at +24m enjoys an open 360° horizon)
  const distantRingGeo = new THREE.CylinderGeometry(285, 340, 22, 64, 1, true);
  const ringPos = distantRingGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ringPos.count; i++) {
    const py = ringPos.getY(i);
    if (py > 0) {
      const ang = Math.atan2(ringPos.getZ(i), ringPos.getX(i));
      const peakMod =
        Math.sin(ang * 7) * 1.9 +
        Math.cos(ang * 13 + 0.8) * 1.1 +
        Math.sin(ang * 23) * 0.4;
      ringPos.setY(i, py + peakMod);
    }
  }
  distantRingGeo.computeVertexNormals();
  disposables.push(distantRingGeo);
  const distantRingMat = new THREE.MeshStandardMaterial({
    color: 0x627786,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  ownedMaterials.push(distantRingMat);
  const distantRing = new THREE.Mesh(distantRingGeo, distantRingMat);
  distantRing.name = "v74-distant-mountain-ring";
  distantRing.position.set(0, 5.0, -75);
  group.add(distantRing);

  // 9. Seamless 360° Multi-Layer Sea of Clouds (world-space fbm ShaderMaterial annular discs, below +24m summit, never occluding lower courtyards)
  const cloudShaderUniforms = {
    uTime: { value: 0 },
    uDensity: { value: 0.54 },
    uCloudTint: { value: new THREE.Color(0xf6f8fb) },
  };

  const cloudLayers: Array<{ y: number; scaleFreq: number; speedX: number; speedZ: number; alphaMul: number; rInner: number; rOuter: number }> = [
    { y: 12.6, scaleFreq: 0.018, speedX: 0.011, speedZ: -0.006, alphaMul: 0.86, rInner: 14, rOuter: 350 },
    { y: 16.0, scaleFreq: 0.023, speedX: 0.016, speedZ: 0.008, alphaMul: 0.72, rInner: 14, rOuter: 345 },
    { y: 19.3, scaleFreq: 0.031, speedX: 0.021, speedZ: -0.009, alphaMul: 0.56, rInner: 16, rOuter: 335 },
  ];

  for (let i = 0; i < cloudLayers.length; i++) {
    const layer = cloudLayers[i];
    const cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: cloudShaderUniforms.uTime,
        uDensity: cloudShaderUniforms.uDensity,
        uCloudTint: cloudShaderUniforms.uCloudTint,
        uFreq: { value: layer.scaleFreq },
        uSpeed: { value: new THREE.Vector2(layer.speedX, layer.speedZ) },
        uLayerAlpha: { value: layer.alphaMul },
        uPhase: { value: i * 17.3 },
      },
      vertexShader: `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uDensity;
        uniform vec3 uCloudTint;
        uniform float uFreq;
        uniform vec2 uSpeed;
        uniform float uLayerAlpha;
        uniform float uPhase;
        varying vec2 vWorldXZ;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int k = 0; k < 5; k++) {
            v += amp * noise2(p);
            p = p * 2.03 + vec2(13.1, 7.7);
            amp *= 0.5;
          }
          return v;
        }
        void main() {
          // Keep central monastery courtyard sky completely clear overhead
          float dxCourt = max(0.0, abs(vWorldXZ.x) - 38.0);
          float dzCourt = 0.0;
          if (vWorldXZ.y > 96.0) dzCourt = vWorldXZ.y - 96.0;
          else if (vWorldXZ.y < -82.0) dzCourt = -82.0 - vWorldXZ.y;
          float courtClearDist = length(vec2(dxCourt, dzCourt));
          float courtMask = smoothstep(2.0, 22.0, courtClearDist);

          // Soft cutout around immediate summit cliff plinth [-10, -178]
          float distSummit = length(vWorldXZ - vec2(-10.0, -178.0));
          float summitMask = smoothstep(8.0, 20.0, distSummit);

          // Smooth outer horizon fade toward distant mountain ring
          float distOrigin = length(vWorldXZ - vec2(-10.0, -135.0));
          float horizonFade = 1.0 - smoothstep(225.0, 340.0, distOrigin);

          vec2 flowPos = vWorldXZ * uFreq + uSpeed * uTime + vec2(uPhase, -uPhase * 0.7);
          float baseN = fbm(flowPos);
          float detailN = fbm(flowPos * 2.1 - uSpeed * (uTime * 0.65));
          float wisp = smoothstep(0.30, 0.78, mix(baseN, detailN, 0.36));

          float alpha = courtMask * summitMask * horizonFade * wisp * uDensity * uLayerAlpha;
          if (alpha < 0.012) discard;

          vec3 shadowCol = uCloudTint * 0.80;
          vec3 crestCol = uCloudTint * 1.08;
          vec3 col = mix(shadowCol, crestCol, smoothstep(0.32, 0.85, baseN));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
        }
      `,
    });
    ownedMaterials.push(cloudMat);

    const cloudGeo = new THREE.RingGeometry(layer.rInner, layer.rOuter, 96, 8);
    cloudGeo.rotateX(-Math.PI / 2);
    disposables.push(cloudGeo);

    const cm = new THREE.Mesh(cloudGeo, cloudMat);
    cm.name = `v74-sea-of-clouds-bank-${i}`;
    cm.position.set(-10.0, layer.y, -135.0);
    cm.userData.baseX = -10.0;
    cm.userData.baseY = layer.y;
    cm.userData.phase = i;
    group.add(cm);
    cloudSeaMeshes.push(cm);
  }

  return {
    group,
    walkableMeshes,
    cloudSeaMeshes,
    updateCloudShaderTime: (elapsedSec, dense, tintHex) => {
      cloudShaderUniforms.uTime.value = elapsedSec;
      cloudShaderUniforms.uDensity.value = dense ? 0.84 : 0.56;
      cloudShaderUniforms.uCloudTint.value.setHex(tintHex);
    },
    treeCount: totalTreeCount,
    bambooCount: bambooPositions.length,
    rockCount: rockCoords.length,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
