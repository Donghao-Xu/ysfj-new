import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CollisionProxy } from "@/spatial/spatialCollisionConfig";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { createCurvedXieshanRoof } from "@/v74Temple/v74RoofEnhancer";
import { V74_WIND_UNIFORMS } from "@/v74Temple/v74TreePrototypes";
import {
  V80_MAX_PRAYER_RACK_SLOTS,
  type V80PrayerWishItem,
  type V80WishCategory,
} from "@/v80Wishes/v80WishTypes";

export const V80_PRAYER_PAVILION_ANCHOR: readonly [number, number, number] = [13.2, 0.0, 25.5];
export const V80_PRAYER_PAVILION_ROT_Y = -Math.PI * 0.5;

export const V80_PRAYER_PAVILION_SURFACE = {
  id: "fb-prayer-pavilion",
  label: "祈愿长廊花岗岩台基",
  minX: 12.0,
  maxX: 14.4,
  minZ: 23.7,
  maxZ: 27.3,
  elevationY: 0.22,
} as const;

export type BuiltV80PrayerPavilion = {
  group: THREE.Group;
  walkableFloorMeshes: THREE.Mesh[];
  refreshPlaques: (wishes: readonly V80PrayerWishItem[]) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
};

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getZ(i) * 0.7;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    } else {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      const uvArr = c.attributes.uv.array as Float32Array;
      c.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    }
    return c;
  });
  const merged = mergeGeometries(norm, false);
  for (const n of norm) n.dispose();
  return merged ?? new THREE.BufferGeometry();
}

function createNotchedEmaPlaqueGeometry(): THREE.BufferGeometry {
  // Pentagonal temple ema prayer plaque silhouette: 0.12m wide x 0.23m tall
  const shape = new THREE.Shape();
  shape.moveTo(-0.06, -0.17);
  shape.lineTo(0.06, -0.17);
  shape.lineTo(0.06, -0.02);
  shape.lineTo(0.0, 0.035);
  shape.lineTo(-0.06, -0.02);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  geo.translate(0, -0.075, -0.009);
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();

  // Normalize planar UVs to [0..1] over the plaque front/back faces
  const pos = nonIdx.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 0.064) / 0.128;
    const v = (pos.getY(i) + 0.25) / 0.215;
    uv[i * 2] = Math.max(0, Math.min(1, u));
    uv[i * 2 + 1] = Math.max(0, Math.min(1, v));
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return nonIdx;
}

function createWoodPlaqueTexture(disposables: Array<{ dispose: () => void }>): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#e8d2ab";
  ctx.fillRect(0, 0, 128, 256);

  // Fine vertical cypress/hinoki woodgrain striations
  for (let i = 0; i < 42; i++) {
    const x = ((i * 29) % 128);
    ctx.fillStyle = i % 2 === 0 ? "rgba(155, 112, 62, 0.12)" : "rgba(255, 244, 218, 0.10)";
    ctx.fillRect(x, 0, 2 + (i % 3), 256);
  }

  // Subtle cinnabar temple stamp & border lines
  ctx.strokeStyle = "#a43828";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 14, 108, 228);

  // Small vermilion seal stamp near bottom
  ctx.fillStyle = "#b33a28";
  ctx.fillRect(46, 196, 36, 32);
  ctx.fillStyle = "#f2dec0";
  ctx.font = 'bold 14px "Noto Serif SC", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("祈愿", 64, 212);

  // Top drilled hole accent
  ctx.fillStyle = "#3a2515";
  ctx.beginPath();
  ctx.arc(64, 34, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

function createPavilionPlaque(
  title: string,
  materials: V74MaterialPool,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const frameGeo = box(1.38, 0.42, 0.08, 0, 0, 0);
  const faceGeo = new THREE.PlaneGeometry(1.22, 0.3);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#1a130e";
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#d9b46c";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = "#f2cb79";
    ctx.font = 'bold 64px "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.46,
    metalness: 0.2,
  });
  disposables.push(frameGeo, faceGeo, tex, mat);
  g.add(new THREE.Mesh(frameGeo, materials.base.timberDark));
  const face = new THREE.Mesh(faceGeo, mat);
  face.position.z = 0.044;
  g.add(face);
  return g;
}

const CATEGORY_TINT: Record<V80WishCategory, number> = {
  安康: 0xe6c792,
  静心: 0xdecb9f,
  祈福: 0xebb972,
  学业: 0xdcd3ae,
  合家: 0xebc188,
};

export function buildV80PrayerPavilion(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV80PrayerPavilion {
  const disposables: Array<{ dispose: () => void }> = [];
  const walkableFloorMeshes: THREE.Mesh[] = [];
  const group = new THREE.Group();
  group.name = "v80-prayer-pavilion";
  group.position.set(...V80_PRAYER_PAVILION_ANCHOR);
  group.rotation.y = V80_PRAYER_PAVILION_ROT_Y;

  // Local coordinate space: X width = 3.6m (along world Z), Z depth = 2.4m (facing +Z local = -X world west)
  const deckGeo = box(3.6, 0.22, 2.4, 0, 0.11, 0);
  disposables.push(deckGeo);
  const deckMesh = new THREE.Mesh(deckGeo, materials.base.granite);
  deckMesh.name = "prayer-pavilion-granite-deck";
  deckMesh.receiveShadow = true;
  deckMesh.userData.isWalkableFloor = true;
  group.add(deckMesh);
  walkableFloorMeshes.push(deckMesh);

  const plinthGeoParts: THREE.BufferGeometry[] = [];
  const columnGeoParts: THREE.BufferGeometry[] = [];
  const baseY = 0.22;
  const beamY = baseY + 2.75;
  for (const cx of [-1.42, 1.42]) {
    for (const cz of [-0.88, 0.88]) {
      plinthGeoParts.push(box(0.36, 0.1, 0.36, cx, baseY + 0.05, cz));
      columnGeoParts.push(
        new THREE.CylinderGeometry(0.11, 0.125, 2.65, 10)
          .toNonIndexed()
          .translate(cx, baseY + 0.1 + 1.325, cz),
      );
    }
  }
  // Eaves beams
  columnGeoParts.push(
    box(3.1, 0.18, 0.18, 0, beamY, 0.88),
    box(3.1, 0.18, 0.18, 0, beamY, -0.88),
    box(0.18, 0.18, 1.94, -1.42, beamY, 0),
    box(0.18, 0.18, 1.94, 1.42, beamY, 0),
  );

  const plinthMerged = mergeSafe(plinthGeoParts);
  const colMerged = mergeSafe(columnGeoParts);
  disposables.push(plinthMerged, colMerged);

  const plinthMesh = new THREE.Mesh(plinthMerged, materials.base.granite);
  plinthMesh.castShadow = castShadow;
  plinthMesh.receiveShadow = true;
  const colMesh = new THREE.Mesh(colMerged, materials.base.timberCrimson);
  colMesh.castShadow = castShadow;
  colMesh.receiveShadow = true;
  group.add(plinthMesh, colMesh);

  const roof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 3.35,
    spanDepth: 2.18,
    eaveY: beamY + 0.08,
    ridgeY: beamY + 1.12,
    feiyanLift: 0.22,
    juzheSag: 0.16,
    withChiwen: true,
    chiwenScale: 0.5,
  });
  disposables.push(roof.tileGeo, roof.soffitGeo, roof.ridgeGeo, roof.goldGeo);
  if (roof.gableGeo) disposables.push(roof.gableGeo);

  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
  };
  addMesh(roof.tileGeo, materials.base.roofTileGrey, "prayer-pavilion-roof-tiles");
  addMesh(roof.soffitGeo, materials.base.timberDark, "prayer-pavilion-soffit");
  addMesh(roof.ridgeGeo, materials.base.ridgeTrim, "prayer-pavilion-ridge");
  if (roof.gableGeo) addMesh(roof.gableGeo, materials.base.plasterOchre, "prayer-pavilion-gable");
  addMesh(roof.goldGeo, materials.base.gildedGold, "prayer-pavilion-chiwen");

  const plaque = createPavilionPlaque("祈愿长廊", materials, disposables);
  plaque.position.set(0, beamY - 0.02, 1.0);
  group.add(plaque);

  // 2-tier carved wooden prayer rack centered in pavilion (Z_local = 0) with ridge cap & braces
  const rackTimberGeo = mergeSafe([
    box(0.11, 2.08, 0.14, -1.16, baseY + 1.04, 0),
    box(0.11, 2.08, 0.14, 1.16, baseY + 1.04, 0),
    box(0.32, 0.16, 0.44, -1.16, baseY + 0.08, 0),
    box(0.32, 0.16, 0.44, 1.16, baseY + 0.08, 0),
    box(2.48, 0.12, 0.16, 0, baseY + 2.04, 0),
    box(2.64, 0.08, 0.28, 0, baseY + 2.13, 0),
    box(2.42, 0.06, 0.16, 0, baseY + 2.19, 0),
    box(2.34, 0.07, 0.08, 0, baseY + 1.72, 0),
    box(2.34, 0.07, 0.08, 0, baseY + 1.12, 0),
    box(2.34, 0.08, 0.1, 0, baseY + 0.44, 0),
  ]);
  disposables.push(rackTimberGeo);
  addMesh(rackTimberGeo, materials.base.timberDark, "prayer-pavilion-rack-frame");

  const hookGeos: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) {
    const barY = baseY + (row === 0 ? 1.67 : 1.07);
    for (let col = 0; col < 12; col++) {
      const hx = -0.99 + col * 0.18;
      hookGeos.push(box(0.02, 0.04, 0.04, hx, barY, 0));
    }
  }
  const hooksMerged = mergeSafe(hookGeos);
  disposables.push(hooksMerged);
  addMesh(hooksMerged, materials.base.gildedGold, "prayer-pavilion-brass-hooks");

  // Dynamic instanced notched wooden plaques (max 24 slots) + crimson hanging cords & knots
  const plaqueGeo = createNotchedEmaPlaqueGeometry();
  const plaqueTex = createWoodPlaqueTexture(disposables);
  const plaqueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plaqueTex ?? undefined,
    roughness: 0.56,
    metalness: 0.06,
  });
  const cordGeo = mergeSafe([
    new THREE.CylinderGeometry(0.0055, 0.0055, 0.085, 6).toNonIndexed().translate(0, -0.042, 0),
    new THREE.SphereGeometry(0.011, 6, 5).toNonIndexed().translate(0, -0.08, 0),
  ]);
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xb02e24,
    roughness: 0.62,
    metalness: 0.05,
  });
  disposables.push(plaqueGeo, plaqueMat, cordGeo, cordMat);

  const plaqueInst = new THREE.InstancedMesh(plaqueGeo, plaqueMat, V80_MAX_PRAYER_RACK_SLOTS);
  plaqueInst.name = "prayer-pavilion-hanging-plaques";
  plaqueInst.castShadow = castShadow;
  plaqueInst.count = 0;

  const cordInst = new THREE.InstancedMesh(cordGeo, cordMat, V80_MAX_PRAYER_RACK_SLOTS);
  cordInst.name = "prayer-pavilion-hanging-cords";
  cordInst.count = 0;
  group.add(plaqueInst, cordInst);

  type ActiveSlot = { x: number; y: number; phase: number; color: number };
  let activeSlots: ActiveSlot[] = [];
  const dummy = new THREE.Object3D();
  const colorBuf = new THREE.Color();

  const applySlotTransforms = (elapsedSec: number) => {
    const windAmp = 0.036 + V74_WIND_UNIFORMS.uWindStrength.value * 0.125;
    for (let i = 0; i < activeSlots.length; i++) {
      const s = activeSlots[i];
      const swayX = Math.sin(elapsedSec * 1.45 + s.phase) * windAmp;
      const swayZ = Math.cos(elapsedSec * 1.15 + s.phase * 1.3) * windAmp * 0.45;
      dummy.position.set(s.x, s.y, 0);
      dummy.rotation.set(swayX, 0, swayZ);
      dummy.updateMatrix();
      plaqueInst.setMatrixAt(i, dummy.matrix);
      cordInst.setMatrixAt(i, dummy.matrix);
    }
    if (activeSlots.length > 0) {
      plaqueInst.instanceMatrix.needsUpdate = true;
      cordInst.instanceMatrix.needsUpdate = true;
    }
  };

  const refreshPlaques = (wishes: readonly V80PrayerWishItem[]) => {
    const usedSlots = new Set<number>();
    const nextSlots: ActiveSlot[] = [];
    for (const w of wishes) {
      if (nextSlots.length >= V80_MAX_PRAYER_RACK_SLOTS) break;
      let idx = Math.max(0, Math.min(V80_MAX_PRAYER_RACK_SLOTS - 1, w.slotIndex | 0));
      while (usedSlots.has(idx) && usedSlots.size < V80_MAX_PRAYER_RACK_SLOTS) {
        idx = (idx + 1) % V80_MAX_PRAYER_RACK_SLOTS;
      }
      usedSlots.add(idx);
      const row = Math.floor(idx / 12);
      const col = idx % 12;
      const x = -0.99 + col * 0.18;
      const y = baseY + (row === 0 ? 1.65 : 1.05);
      nextSlots.push({
        x,
        y,
        phase: idx * 0.72,
        color: CATEGORY_TINT[w.category] ?? 0xe2c086,
      });
    }

    activeSlots = nextSlots;
    plaqueInst.count = nextSlots.length;
    cordInst.count = nextSlots.length;
    for (let i = 0; i < nextSlots.length; i++) {
      colorBuf.setHex(nextSlots[i].color);
      plaqueInst.setColorAt(i, colorBuf);
    }
    if (plaqueInst.instanceColor) plaqueInst.instanceColor.needsUpdate = true;
    applySlotTransforms(0);
  };

  let lastUpdateSec = -10;
  const update = (elapsedSec: number) => {
    if (activeSlots.length === 0) return;
    if (elapsedSec - lastUpdateSec < 0.05) return;
    lastUpdateSec = elapsedSec;
    applySlotTransforms(elapsedSec);
  };

  return {
    group,
    walkableFloorMeshes,
    refreshPlaques,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildV80PrayerPavilionCollisionProxies(): CollisionProxy[] {
  const [ax, ay, az] = V80_PRAYER_PAVILION_ANCHOR;
  // Local rotY = -PI/2 maps local (lx, lz) -> world (-lz, +lx)
  const colPositions: Array<[number, number, string]> = [
    [-0.88, -1.42, "nw"],
    [0.88, -1.42, "ne"],
    [-0.88, 1.42, "sw"],
    [0.88, 1.42, "se"],
  ];
  const proxies: CollisionProxy[] = colPositions.map(([wxOff, wzOff, tag]) => ({
    id: `prayer-pav-col-${tag}`,
    label: "祈愿长廊廊柱",
    kind: "cylinder",
    category: "pillar",
    center: [ax + wxOff, az + wzOff],
    radius: 0.16,
    minY: ay + 0.22,
    maxY: ay + 3.2,
    isTestProxy: false,
  }));
  // Central wooden prayer rack obstacle along world Z (depth 2.4m in Z, 0.34m in X)
  proxies.push({
    id: "prayer-pav-rack",
    label: "祈愿牌木架",
    kind: "box",
    category: "obstacle",
    center: [ax, ay + 1.25, az],
    size: [0.36, 2.2, 2.46],
    isTestProxy: false,
  });
  return proxies;
}
