import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Minimal FileReader polyfill for GLTFExporter binary (.glb) generation in Node 22
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class NodeFileReader {
    result = null;
    onloadend = null;
    onload = null;
    onerror = null;
    async readAsArrayBuffer(blob) {
      try {
        this.result = await blob.arrayBuffer();
        const ev = { target: this };
        this.onload?.(ev);
        this.onloadend?.(ev);
      } catch (err) {
        this.onerror?.(err);
      }
    }
  };
}

function createMaterialsPalette() {
  return {
    bluestone: new THREE.MeshStandardMaterial({ name: "mat_bluestone", color: 0x6f7378, roughness: 0.86 }),
    granite: new THREE.MeshStandardMaterial({ name: "mat_stone_granite", color: 0x8b8a84, roughness: 0.82 }),
    graniteTrim: new THREE.MeshStandardMaterial({ name: "mat_stone_granite_trim", color: 0x91908a, roughness: 0.78 }),
    brickBase: new THREE.MeshStandardMaterial({ name: "mat_brick_base", color: 0x4d5156, roughness: 0.88 }),
    timberCrimson: new THREE.MeshStandardMaterial({ name: "mat_timber_crimson", color: 0x5f2119, roughness: 0.62 }),
    timberDark: new THREE.MeshStandardMaterial({ name: "mat_timber_dark", color: 0x3b271e, roughness: 0.72 }),
    plasterOchre: new THREE.MeshStandardMaterial({ name: "mat_plaster_ochre", color: 0xb99d7c, roughness: 0.9 }),
    roofTileGrey: new THREE.MeshStandardMaterial({ name: "mat_roof_tile_grey", color: 0x3d434a, roughness: 0.58 }),
    ridgeTrim: new THREE.MeshStandardMaterial({ name: "mat_ridge_trim", color: 0x525961, roughness: 0.54 }),
    bronze: new THREE.MeshStandardMaterial({ name: "mat_bronze", color: 0x6b563a, roughness: 0.4, metalness: 0.82 }),
    gildedGold: new THREE.MeshStandardMaterial({ name: "mat_gilded_gold", color: 0xc9a04c, roughness: 0.3, metalness: 0.88 }),
    lanternGlow: new THREE.MeshStandardMaterial({
      name: "mat_lantern_warm",
      color: 0xffe0a3,
      emissive: 0xd98b34,
      emissiveIntensity: 1.0,
      roughness: 0.4,
    }),
    windowPaper: new THREE.MeshStandardMaterial({
      name: "mat_window_paper",
      color: 0xd7c7a5,
      emissive: 0x6b4c26,
      emissiveIntensity: 0.2,
      roughness: 0.88,
    }),
    plaqueFace: new THREE.MeshStandardMaterial({
      name: "mat_plaque_face",
      color: 0x221b16,
      roughness: 0.45,
      metalness: 0.25,
    }),
    bark: new THREE.MeshStandardMaterial({ name: "mat_cypress_bark", color: 0x4b3c30, roughness: 0.92 }),
    foliageCard: new THREE.MeshStandardMaterial({
      name: "mat_cypress_foliage_cards",
      color: 0x2e4a2b,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
  };
}

/**
 * Apply triplanar metric box-projected UVs so textures keep true real-world scale without stretching.
 */
function applyBoxUVs(geo, tileMeters = 1.6) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.05, tileMeters);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return nonIdx;
}

/**
 * Directional box UVs ensuring wood beams, vertical columns, and tiles orient grain naturally.
 * orient: "default" | "swap-uv" | "beam-x-crimson" | "beam-z-crimson" | "beam-y-dark"
 */
function applyDirectionalBoxUVs(geo, tileMeters = 1.6, orient = "default") {
  const nonIdx = applyBoxUVs(geo, tileMeters);
  if (orient !== "default") {
    const uv = nonIdx.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      if (orient === "swap-uv") {
        uv.setXY(i, v, u);
      }
    }
    uv.needsUpdate = true;
  }
  return nonIdx;
}

/**
 * Populate uv1 (TEXCOORD_1) mirroring uv for aoMap + subtle structural cavity AO in COLOR_0.
 */
function attachShanmenUv1AndAO(geo, aoBias = 1.0, isBrightTrim = false) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uv = nonIdx.attributes.uv;
  if (uv && !nonIdx.attributes.uv1) {
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv.array), 2));
  }
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let ao = aoBias;
    if (!isBrightTrim) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = norm.getY(i);

      // Soft ground-stylobate joint & base contact occlusion
      if (y >= 0.2 && y < 0.55) {
        ao *= 0.84 + 0.16 * Math.min(1, (y - 0.2) / 0.35);
      }
      // Under-eave overhang & Dougong pocket shadow gradient (y ~ 2.75 .. 3.85, sheltered under roof)
      if (y > 2.65 && y < 3.92 && Math.abs(z) < 2.25) {
        const overhangDepth = Math.max(0, 1 - Math.abs(z) / 2.25);
        const topPocket = Math.max(0, Math.min(1, (y - 2.65) / 1.15));
        const downFace = ny < -0.25 ? 0.88 : 1.0;
        ao *= (1.0 - 0.26 * overhangDepth * topPocket) * downFace;
      }
      // Subtle recessed window & central doorway jamb depth occlusion
      if (Math.abs(z) < 0.32 && y > 0.3 && y < 3.1 && Math.abs(x) < 4.7) {
        ao *= 0.91;
      }
    }
    const c = Math.max(0.56, Math.min(1.0, ao));
    colors[i * 3] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  nonIdx.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return nonIdx;
}

class ShanmenBucketBuilder {
  constructor(mats) {
    this.mats = mats;
    this.buckets = new Map();
  }

  add(matKey, geo, metricUvScale = 1.6, { preserveExistingUv = false, swapUv = false, aoBias = 1.0, isBrightTrim = false } = {}) {
    let prepared = preserveExistingUv
      ? (geo.index ? geo.toNonIndexed() : geo)
      : applyDirectionalBoxUVs(geo, metricUvScale, swapUv ? "swap-uv" : "default");
    if (swapUv && preserveExistingUv && prepared.attributes.uv) {
      const uv = prepared.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getY(i), uv.getX(i));
      }
      uv.needsUpdate = true;
    }
    prepared = attachShanmenUv1AndAO(prepared, aoBias, isBrightTrim);
    if (prepared !== geo) geo.dispose();
    if (!this.buckets.has(matKey)) {
      this.buckets.set(matKey, []);
    }
    this.buckets.get(matKey).push(prepared);
  }

  addBox(matKey, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uvScale = 1.6, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx !== 0) g.rotateX(rx);
    if (ry !== 0) g.rotateY(ry);
    if (rz !== 0) g.rotateZ(rz);
    g.translate(x, y, z);
    this.add(matKey, g, uvScale, opts);
  }

  /**
   * Cylindrical unwrap with smooth radial UVs (avoids 45-degree box-projection seams on temple columns).
   */
  addCyl(matKey, rt, rb, h, segs, x, y, z, rx = 0, ry = 0, rz = 0, uvScale = 1.4, opts = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    const uv = nonIdx.attributes.uv;
    const avgR = Math.max(0.05, (rt + rb) * 0.5);
    const circ = 2 * Math.PI * avgR;
    for (let i = 0; i < uv.count; i++) {
      const u = (uv.getX(i) * circ) / uvScale;
      const v = (uv.getY(i) * h) / uvScale;
      if (opts.swapUv) {
        uv.setXY(i, v, u);
      } else {
        uv.setXY(i, u, v);
      }
    }
    uv.needsUpdate = true;
    if (rx !== 0) nonIdx.rotateX(rx);
    if (ry !== 0) nonIdx.rotateY(ry);
    if (rz !== 0) nonIdx.rotateZ(rz);
    nonIdx.translate(x, y, z);
    nonIdx.computeVertexNormals();
    this.add(matKey, nonIdx, uvScale, { ...opts, preserveExistingUv: true, swapUv: false });
  }

  addSphere(matKey, r, ws, hs, x, y, z, sx = 1, sy = 1, sz = 1, opts = {}) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    g.translate(x, y, z);
    this.add(matKey, g, 0.8, opts);
  }

  buildInto(root, prefix) {
    for (const [matKey, geos] of this.buckets.entries()) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, this.mats[matKey]);
      mesh.name = `${prefix}_${matKey}`;
      root.add(mesh);
    }
  }
}

class MaterialBucketBuilder {
  constructor(mats) {
    this.mats = mats;
    this.buckets = new Map();
  }

  add(matKey, geo, metricUvScale = 1.6, preserveOrOpts = false) {
    const preserveExistingUv =
      typeof preserveOrOpts === "boolean"
        ? preserveOrOpts
        : Boolean(preserveOrOpts?.preserveExistingUv);
    const prepared = preserveExistingUv
      ? geo.index
        ? geo.toNonIndexed()
        : geo
      : applyBoxUVs(geo, metricUvScale);
    if (prepared !== geo) geo.dispose();
    if (!prepared.attributes.normal) prepared.computeVertexNormals();
    if (!this.buckets.has(matKey)) {
      this.buckets.set(matKey, []);
    }
    this.buckets.get(matKey).push(prepared);
  }

  addBox(matKey, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uvScale = 1.6) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx !== 0) g.rotateX(rx);
    if (ry !== 0) g.rotateY(ry);
    if (rz !== 0) g.rotateZ(rz);
    g.translate(x, y, z);
    this.add(matKey, g, uvScale);
  }

  addCyl(matKey, rt, rb, h, segs, x, y, z, rx = 0, ry = 0, rz = 0, uvScale = 1.4) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    if (rx !== 0) g.rotateX(rx);
    if (ry !== 0) g.rotateY(ry);
    if (rz !== 0) g.rotateZ(rz);
    g.translate(x, y, z);
    this.add(matKey, g, uvScale, false);
  }

  addSphere(matKey, r, ws, hs, x, y, z, sx = 1, sy = 1, sz = 1) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    g.translate(x, y, z);
    this.add(matKey, g, 0.8);
  }

  buildInto(root, prefix) {
    for (const [matKey, geos] of this.buckets.entries()) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      const mesh = new THREE.Mesh(merged, this.mats[matKey]);
      mesh.name = `${prefix}_${matKey}`;
      root.add(mesh);
    }
  }
}

/**
 * 雕刻莲瓣鼓形柱础 + 收分朱漆木柱 (Shanmen supports graniteTrim separation & cylindrical UV)
 */
function addColumnWithCarvedPlinth(b, x, baseY, z, height, radius, useTrimMat = false) {
  const plinthMat = useTrimMat ? "graniteTrim" : "granite";
  // Square stone plinth pad (櫍)
  b.addBox(plinthMat, radius * 3.1, 0.06, radius * 3.1, x, baseY + 0.03, z, 0, 0, 0, 0.9, { aoBias: 0.86 });

  // Turned lotus-drum stone base (覆盆莲瓣柱础)
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 1.5, 0),
    new THREE.Vector2(radius * 1.5, 0.038),
    new THREE.Vector2(radius * 1.38, 0.082),
    new THREE.Vector2(radius * 1.24, 0.122),
    new THREE.Vector2(radius * 1.05, 0.145),
    new THREE.Vector2(0, 0.145),
  ];
  const drumGeo = new THREE.LatheGeometry(pts, 20);
  drumGeo.translate(x, baseY + 0.06, z);
  b.add(plinthMat, drumGeo, 0.85, { aoBias: 0.9 });

  // Tapered timber column shaft (收分柱身) - vertical grain wraps continuously around cylinder
  const plinthTotal = 0.205;
  const colH = Math.max(0.2, height - plinthTotal);
  b.addCyl("timberCrimson", radius * 0.91, radius, colH, 22, x, baseY + plinthTotal + colH * 0.5, z, 0, 0, 0, 1.35);

  // Upper collar ring (柱头箍)
  b.addCyl("timberDark", radius * 0.99, radius * 0.99, 0.065, 20, x, baseY + height - 0.04, z, 0, 0, 0, 0.9, { swapUv: true });
}

/**
 * 多层传统斗拱组合（坐斗 + 泥道拱 + 华拱 + 交互斗 + 瓜子拱 + 散斗 + 令拱）
 */
function addDougongSet(b, x, y, z, scale = 1.0) {
  const s = scale;
  // 坐斗 (Bearing block - horizontal grain)
  b.addBox("timberDark", 0.29 * s, 0.11 * s, 0.29 * s, x, y + 0.055 * s, z, 0, 0, 0, 0.8, { aoBias: 0.88 });
  // 第一跳横拱 (泥道拱 - horizontal X crimson grain)
  b.addBox("timberCrimson", 0.56 * s, 0.095 * s, 0.16 * s, x, y + 0.145 * s, z, 0, 0, 0, 0.8, { swapUv: true, aoBias: 0.9 });
  // 纵向华拱 (向外挑出 - horizontal Z grain)
  b.addBox("timberDark", 0.15 * s, 0.105 * s, 0.54 * s, x, y + 0.155 * s, z, 0, 0, 0, 0.8, { aoBias: 0.88 });
  // 左右交互小斗
  for (const sx of [-1, 1]) {
    b.addBox("timberDark", 0.11 * s, 0.08 * s, 0.12 * s, x + sx * 0.21 * s, y + 0.22 * s, z, 0, 0, 0, 0.8, { aoBias: 0.86 });
  }
  // 前后散斗与第二跳瓜子拱/令拱
  for (const sz of [-1, 1]) {
    b.addBox("timberDark", 0.12 * s, 0.08 * s, 0.12 * s, x, y + 0.22 * s, z + sz * 0.21 * s, 0, 0, 0, 0.8, { aoBias: 0.86 });
  }
  b.addBox("timberCrimson", 0.72 * s, 0.095 * s, 0.18 * s, x, y + 0.285 * s, z, 0, 0, 0, 0.8, { swapUv: true, aoBias: 0.9 });
  b.addBox("timberDark", 0.16 * s, 0.095 * s, 0.72 * s, x, y + 0.295 * s, z, 0, 0, 0, 0.8, { aoBias: 0.88 });
  // 顶层挑檐令拱
  b.addBox("timberCrimson", 0.84 * s, 0.08 * s, 0.16 * s, x, y + 0.365 * s, z, 0, 0, 0, 0.8, { swapUv: true, aoBias: 0.92 });
}

/**
 * 梁下雀替（Spandrel carved bracket）
 */
function addQuetiBracket(b, x, y, z, sideSign, axis = "x") {
  if (axis === "x") {
    b.addBox("timberDark", 0.38, 0.15, 0.12, x + sideSign * 0.19, y - 0.075, z, 0, 0, sideSign * 0.24, 0.8, { aoBias: 0.86 });
  } else {
    b.addBox("timberDark", 0.12, 0.15, 0.38, x, y - 0.075, z + sideSign * 0.19, -sideSign * 0.24, 0, 0, 0.8, { aoBias: 0.86 });
  }
}

/**
 * 真实「举折」凹曲传统屋顶构建器（带翼角飞檐起翘、实景筒瓦垄、圆形瓦当、外露圆椽飞椽、搏风板悬鱼、正脊螭吻）
 */
function buildCurvedChineseRoof(b, { width, depth, eaveY, ridgeHeight, tileSpacing = 0.28, gableRecess = true }) {
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const xSegs = 28;
  const zSegs = 14;

  // Juzhe concave height curve + graceful flying-eaves wing lift near outer X & Z corners
  const evalRoofSurface = (x, absZ) => {
    const tZ = Math.max(0, Math.min(1, (halfD - absZ) / halfD)); // 0 at eave, 1 at ridge
    const juzhe = Math.pow(tZ, 1.48) * ridgeHeight;
    const xRatio = Math.max(0, (Math.abs(x) - halfW * 0.52) / (halfW * 0.48));
    const eaveRatio = Math.max(0, 1 - tZ * 1.15);
    const cornerLift = Math.pow(xRatio, 2.0) * Math.pow(eaveRatio, 1.45) * 0.34;
    return eaveY + juzhe + cornerLift;
  };

  // 1. Curved upper roof tile shell & dark wooden underside sheathing (望板)
  const buildShell = (thicknessOffset, matKey, uvScale) => {
    for (const side of [-1, 1]) {
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let iz = 0; iz <= zSegs; iz++) {
        const tZ = iz / zSegs;
        const absZ = halfD * (1 - tZ);
        const z = side * absZ;
        for (let ix = 0; ix <= xSegs; ix++) {
          const tX = ix / xSegs;
          const x = -halfW + tX * width;
          const y = evalRoofSurface(x, absZ) + thicknessOffset;
          positions.push(x, y, z);
          uvs.push(x / uvScale, (halfD - absZ) / uvScale);
        }
      }

      const stride = xSegs + 1;
      for (let iz = 0; iz < zSegs; iz++) {
        for (let ix = 0; ix < xSegs; ix++) {
          const a = iz * stride + ix;
          const bIdx = a + 1;
          const c = (iz + 1) * stride + ix;
          const d = c + 1;
          if (side > 0) {
            indices.push(a, c, bIdx, bIdx, c, d);
          } else {
            indices.push(a, bIdx, c, bIdx, d, c);
          }
        }
      }

      // Flip underside faces when sheathing
      if (thicknessOffset < 0) {
        for (let k = 0; k < indices.length; k += 3) {
          const tmp = indices[k + 1];
          indices[k + 1] = indices[k + 2];
          indices[k + 2] = tmp;
        }
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      b.add(matKey, g, uvScale, true);
    }
  };

  buildShell(-0.045, "timberDark", 1.2); // Under-eave wood sheathing (望板)
  buildShell(0.03, "roofTileGrey", 2.7); // Main curved roof deck (~10 AI tile columns per 2.7m -> aligns 1:1 with 0.27m ribs)

  // 2. Curved barrel-tile ribs (筒瓦垄) + circular Wadang caps (瓦当) + triangular Dishui drip tiles (滴水)
  const tileCols = Math.max(16, Math.round(width / tileSpacing));
  for (const side of [-1, 1]) {
    for (let ic = 0; ic <= tileCols; ic++) {
      const tx = -halfW + 0.08 + (ic / tileCols) * (width - 0.16);
      const pts = [];
      const ribSegs = 8;
      for (let s = 0; s <= ribSegs; s++) {
        const tz = s / ribSegs;
        const absZ = halfD * (1 - tz) + (s === 0 ? 0.06 : 0);
        const y = evalRoofSurface(tx, Math.min(halfD, absZ)) + 0.072;
        pts.push(new THREE.Vector3(tx, y, side * absZ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const ribGeo = new THREE.TubeGeometry(curve, 8, 0.042, 6, false);
      // Re-orient TubeGeometry UVs so v runs along the roof slope (matching AI tile photo) and u wraps circumference
      const rUv = ribGeo.attributes.uv;
      if (rUv) {
        for (let k = 0; k < rUv.count; k++) {
          const alongSlope = rUv.getX(k);
          const around = rUv.getY(k);
          rUv.setXY(k, around * 0.24, alongSlope * 1.15);
        }
        rUv.needsUpdate = true;
      }
      b.add("roofTileGrey", ribGeo, 1.2, { preserveExistingUv: true });

      // Circular Wadang cap at eave tip (瓦当)
      const tipY = evalRoofSurface(tx, halfD) + 0.07;
      b.addCyl(
        "ridgeTrim",
        0.054,
        0.054,
        0.04,
        10,
        tx,
        tipY,
        side * (halfD + 0.065),
        Math.PI * 0.5,
        0,
        0,
        0.4,
      );

      // Triangular Dishui drip-tile lip between barrel tile ribs (滴水瓦)
      if (ic < tileCols) {
        const midTx = tx + (width - 0.16) / (tileCols * 2);
        const dripY = evalRoofSurface(midTx, halfD) + 0.015;
        b.addBox(
          "ridgeTrim",
          0.14,
          0.028,
          0.09,
          midTx,
          dripY,
          side * (halfD + 0.055),
          side * 0.35,
          0,
          0,
          0.45,
        );
      }
    }
  }

  // 3. Dual-layer eaves rafters (圆檐椽 + 上层方飞椽) + upper eave purlins (挑檐桁)
  const rafterCols = Math.max(14, Math.round(width / 0.34));
  for (const side of [-1, 1]) {
    for (let ir = 0; ir <= rafterCols; ir++) {
      const rx = -halfW + 0.22 + (ir / rafterCols) * (width - 0.44);
      const zOuter = halfD - 0.02;
      const zInner = halfD * 0.48;
      const yOuter = evalRoofSurface(rx, zOuter) - 0.085;
      const yInner = evalRoofSurface(rx, zInner) - 0.085;
      const dx = 0;
      const dy = yInner - yOuter;
      const dz = (zInner - zOuter) * side;
      const len = Math.hypot(dx, dy, dz);
      const angleX = Math.atan2(dy, Math.abs(dz)) * -side;
      b.addCyl(
        "timberDark",
        0.036,
        0.036,
        len,
        6,
        rx,
        (yOuter + yInner) * 0.5,
        side * (zOuter + zInner) * 0.5,
        Math.PI * 0.5 + angleX,
        0,
        0,
        0.9,
        { swapUv: true, aoBias: 0.85 },
      );

      // Upper square flying rafter (飞椽) projecting out under eave tip
      const flyOuterZ = halfD + 0.03;
      const flyInnerZ = halfD * 0.78;
      const flyYOut = evalRoofSurface(rx, halfD) - 0.038;
      const flyYIn = evalRoofSurface(rx, flyInnerZ) - 0.042;
      const flyAngle = Math.atan2(flyYIn - flyYOut, flyOuterZ - flyInnerZ) * -side;
      b.addBox(
        "timberDark",
        0.048,
        0.048,
        Math.hypot(flyOuterZ - flyInnerZ, flyYIn - flyYOut),
        rx,
        (flyYOut + flyYIn) * 0.5,
        side * (flyOuterZ + flyInnerZ) * 0.5,
        flyAngle,
        0,
        0,
        0.75,
        { aoBias: 0.9 },
      );
    }
    // Eave purlin (挑檐桁 - horizontal crimson beam along X)
    const purlinY = evalRoofSurface(0, halfD * 0.72) - 0.13;
    b.addCyl(
      "timberCrimson",
      0.085,
      0.085,
      width - 0.28,
      12,
      0,
      purlinY,
      side * (halfD * 0.72),
      0,
      0,
      Math.PI * 0.5,
      1.2,
      { aoBias: 0.88 },
    );
  }

  // 4. Curved corner ridges (垂脊) + upturned corner eaves beams (角梁)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const rx = sx * (halfW - 0.06);
      const pts = [];
      for (let s = 0; s <= 7; s++) {
        const tz = s / 7;
        const absZ = halfD * (1 - tz) + (s === 0 ? 0.08 : 0);
        const y = evalRoofSurface(rx, Math.min(halfD, absZ)) + 0.12;
        pts.push(new THREE.Vector3(rx, y, sz * absZ));
      }
      const ridgeCurve = new THREE.CatmullRomCurve3(pts);
      b.add("ridgeTrim", new THREE.TubeGeometry(ridgeCurve, 10, 0.084, 6, false), 1.0, { preserveExistingUv: true });

      // Corner ridge tip ornament (脊兽简塑)
      const tipY = evalRoofSurface(rx, halfD) + 0.2;
      b.addBox("ridgeTrim", 0.16, 0.19, 0.2, rx, tipY, sz * (halfD + 0.05), sz * 0.2, 0, -sx * 0.2, 0.6);
    }
  }

  // 5. Gable wall pediment & carved bargeboard + hanging fish ornament (山墙山花 + 搏风板 + 悬鱼)
  if (gableRecess) {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfD * 0.88, 0);
    for (let s = 1; s <= 8; s++) {
      const z = -halfD * 0.88 + (s / 8) * (halfD * 1.76);
      gableShape.lineTo(z, evalRoofSurface(halfW * 0.84, Math.abs(z)) - eaveY);
    }
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
    gableGeo.rotateY(Math.PI * 0.5);
    for (const sx of [-1, 1]) {
      const gClone = gableGeo.clone();
      gClone.translate(sx * (halfW - 0.48) - (sx > 0 ? 0.2 : 0), eaveY, 0);
      b.add("plasterOchre", gClone, 1.6);

      // Hanging pendant ornament (悬鱼) at gable apex
      b.addCyl("timberCrimson", 0.04, 0.14, 0.45, 6, sx * (halfW - 0.28), eaveY + ridgeHeight - 0.36, 0, 0, 0, 0, 0.6);
    }
    gableGeo.dispose();
  }

  // 6. Main spine ridge + sculptural Chiwen dragon-fish finials (正脊与螭吻 + 中央宝顶)
  const ridgeY = eaveY + ridgeHeight + 0.12;
  b.addBox("ridgeTrim", width + 0.18, 0.24, 0.24, 0, ridgeY, 0, 0, 0, 0, 1.2);
  b.addBox("ridgeTrim", width + 0.08, 0.095, 0.31, 0, ridgeY + 0.145, 0, 0, 0, 0, 1.2);
  // Central ridge finial (宝瓶顶)
  b.addCyl("ridgeTrim", 0.07, 0.12, 0.22, 10, 0, ridgeY + 0.28, 0, 0, 0, 0, 0.6);
  b.addSphere("gildedGold", 0.065, 10, 8, 0, ridgeY + 0.44, 0, 0.9, 1.25, 0.9, { isBrightTrim: true });
  for (const sx of [-1, 1]) {
    const cx = sx * (halfW + 0.03);
    b.addBox("ridgeTrim", 0.25, 0.44, 0.26, cx, ridgeY + 0.23, 0, 0, 0, -sx * 0.12, 0.7);
    b.addBox("ridgeTrim", 0.17, 0.28, 0.18, cx + sx * 0.09, ridgeY + 0.48, 0, 0, 0, sx * 0.18, 0.7);
    b.addBox("ridgeTrim", 0.11, 0.18, 0.12, cx + sx * 0.15, ridgeY + 0.63, 0, 0, 0, sx * 0.26, 0.7);
  }
}

/**
 * 1. 传统三开间山门 (须弥座石基、门钉大门板、铺首衔环、抱鼓石、镂空槛窗、古刹匾额、三级斗拱与举折曲线屋顶)
 * 保持 shanmen_stylobate 顶面精确 y=0.24 与门洞 |X| <= 1.38m 净空不变
 */
function buildShanmenGateModel(mats) {
  const root = new THREE.Group();
  root.name = "shanmen_gate_kit";

  // Keep walkable central stylobate platform exact (|X| <= 1.87m, top at y = 0.24) abutting wing granite plinths edge-to-edge with zero coplanar overlap
  const rawStylo = applyBoxUVs(new THREE.BoxGeometry(3.74, 0.24, 3.6), 1.8);
  const styloGeo = attachShanmenUv1AndAO(rawStylo, 1.0, false);
  if (styloGeo !== rawStylo) rawStylo.dispose();
  const styloMesh = new THREE.Mesh(styloGeo, mats.bluestone);
  styloMesh.position.set(0, 0.12, 0);
  styloMesh.name = "shanmen_stylobate";
  root.add(styloMesh);

  const b = new ShanmenBucketBuilder(mats);

  // Molded stone stylobate courses confined to left/right wings (|X| >= 1.87) so central steps & doorway remain flush and clean
  for (const side of [-1, 1]) {
    b.addBox("granite", 3.51, 0.064, 3.76, side * 3.625, 0.032, 0, 0, 0, 0, 1.5, { aoBias: 0.85 });
    b.addBox("granite", 3.47, 0.055, 3.68, side * 3.605, 0.2125, 0, 0, 0, 0, 1.5, { aoBias: 0.94 });
    b.addBox("graniteTrim", 3.55, 0.08, 3.64, side * 3.55, 0.12, 0, 0, 0, 0, 1.2, { aoBias: 0.84 });
  }

  const baseY = 0.24;
  const colH = 3.15;
  const colXs = [-4.8, -1.55, 1.55, 4.8];
  const colZs = [-1.25, 1.25];

  for (const cx of colXs) {
    for (const cz of colZs) {
      addColumnWithCarvedPlinth(b, cx, baseY, cz, colH, 0.168, true);
    }
  }

  // Left & right bays: Qing brick plinth + granite belt course + ochre plaster + recessed carved lattice windows
  for (const side of [-1, 1]) {
    const bx = side * 3.18;
    // Lower Qing-brick wainscot (青砖下碱 - horizontal mortar courses)
    b.addBox("brickBase", 3.08, 0.92, 0.38, bx, baseY + 0.46, 0, 0, 0, 0, 1.45, { aoBias: 0.94 });
    b.addBox("granite", 3.14, 0.075, 0.44, bx, baseY + 0.94, 0, 0, 0, 0, 1.3);
    // Plaster wall above
    b.addBox("plasterOchre", 3.04, 1.85, 0.3, bx, baseY + 1.9, 0, 0, 0, 0, 2.0, { aoBias: 0.95 });

    // Carved lattice window (槛窗：外框 + 桑皮纸内衬 + 横竖直棂与回纹格栅)
    const winY = baseY + 1.82;
    b.addBox("timberDark", 1.54, 1.18, 0.36, bx, winY, 0, 0, 0, 0, 1.0, { aoBias: 0.92 });
    b.addBox("windowPaper", 1.32, 0.96, 0.12, bx, winY, 0, 0, 0, 0, 0.9, { isBrightTrim: true });
    for (const fz of [-0.155, 0.155]) {
      for (let mx = -0.52; mx <= 0.53; mx += 0.26) {
        b.addBox("timberDark", 0.036, 0.98, 0.042, bx + mx, winY, fz, 0, 0, 0, 0.6, { swapUv: true });
      }
      for (const my of [-0.32, 0, 0.32]) {
        b.addBox("timberDark", 1.34, 0.038, 0.042, bx, winY + my, fz, 0, 0, 0, 0.6);
      }
    }

    // Side gable walls (山墙：青砖下碱 + 夯土粉墙)
    b.addBox("brickBase", 0.34, 0.92, 2.52, side * 4.8, baseY + 0.46, 0, 0, 0, 0, 1.45, { aoBias: 0.94 });
    b.addBox("plasterOchre", 0.28, colH - 0.98, 2.48, side * 4.8, baseY + 0.92 + (colH - 0.98) * 0.5, 0, 0, 0, 0, 2.0, { aoBias: 0.95 });
  }

  // Central doorway frame, lintel, gilded plaque & open heavy crimson doors with brass studs & Pushou knockers
  const doorH = 2.68;
  // Upper lintel + door pins (门额与门簪) - longitudinal crimson wood grain along X!
  b.addBox("timberCrimson", 3.14, 0.34, 0.42, 0, baseY + colH - 0.22, 0, 0, 0, 0, 1.2, { swapUv: true });
  b.addBox("timberDark", 2.88, 0.14, 0.46, 0, baseY + doorH + 0.05, 0, 0, 0, 0, 1.0);
  for (const px of [-0.85, -0.28, 0.28, 0.85]) {
    b.addCyl("timberCrimson", 0.075, 0.065, 0.14, 6, px, baseY + doorH + 0.05, 0.26, Math.PI * 0.5, 0, 0, 0.5);
  }

  // Carved Stone Drum Door-Piers (抱鼓石：须弥座 + 鼓身 + 螺旋石枕) tucked at inner jambs (|x| >= 1.36)
  for (const side of [-1, 1]) {
    const gx = side * 1.44;
    b.addBox("graniteTrim", 0.27, 0.14, 0.52, gx, baseY + 0.07, 0.14, 0, 0, 0, 0.8, { aoBias: 0.86 });
    b.addBox("graniteTrim", 0.24, 0.11, 0.44, gx, baseY + 0.195, 0.15, 0, 0, 0, 0.8, { aoBias: 0.9 });
    b.addCyl("graniteTrim", 0.21, 0.21, 0.15, 18, gx, baseY + 0.41, 0.22, 0, 0, Math.PI * 0.5, 0.75, { aoBias: 0.94 });
    b.addCyl("graniteTrim", 0.13, 0.15, 0.17, 14, gx, baseY + 0.34, -0.02, 0, 0, Math.PI * 0.5, 0.65, { aoBias: 0.9 });

    // Open heavy wooden door leaf folded inward along side jambs (passes stay >2.45m clear!)
    const leafCenterX = side * 1.32;
    const leafCenterZ = -0.46;
    const leafAng = side * -0.1;
    // Vertical door planks (门心板 - vertical crimson grain)
    b.addBox("timberCrimson", 0.085, doorH - 0.12, 0.92, leafCenterX, baseY + doorH * 0.5, leafCenterZ, 0, leafAng, 0, 1.15);
    // Vertical door stiles (边挺)
    for (const szOff of [-0.46, 0.46]) {
      b.addBox("timberDark", 0.105, doorH - 0.04, 0.08, leafCenterX, baseY + doorH * 0.5, leafCenterZ + szOff, 0, leafAng, 0, 0.85, { swapUv: true });
    }
    // Horizontal door rails (抹头与腰枋)
    b.addBox("timberDark", 0.11, 0.14, 1.04, leafCenterX, baseY + 0.22, leafCenterZ, 0, leafAng, 0, 0.85);
    b.addBox("timberDark", 0.105, 0.09, 1.04, leafCenterX, baseY + 0.82, leafCenterZ, 0, leafAng, 0, 0.85);
    b.addBox("timberDark", 0.11, 0.12, 1.04, leafCenterX, baseY + doorH - 0.18, leafCenterZ, 0, leafAng, 0, 0.85);

    // 4x5 Gilded brass door studs (鎏金门钉) facing inner walkway
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        const sy = baseY + 0.96 + r * 0.31;
        const sz = leafCenterZ - 0.31 + c * 0.205;
        const sx = leafCenterX - side * 0.055;
        b.addSphere("gildedGold", 0.028, 8, 6, sx, sy, sz, 0.65, 1, 1, { isBrightTrim: true });
      }
    }
    // Bronze Pushou plate + ring knocker (铺首衔环)
    b.addCyl("bronze", 0.082, 0.082, 0.032, 8, leafCenterX - side * 0.054, baseY + 1.32, leafCenterZ + 0.18, 0, 0, Math.PI * 0.5, 0.4, { isBrightTrim: true });
    const ringGeo = new THREE.TorusGeometry(0.068, 0.012, 8, 16);
    ringGeo.rotateY(Math.PI * 0.5);
    ringGeo.translate(leafCenterX - side * 0.072, baseY + 1.24, leafCenterZ + 0.18);
    b.add("bronze", ringGeo, 0.4, { isBrightTrim: true });
  }

  // Carved Lacquer & Gilded Calligraphy Plaque (「禅林古刹」匾额)
  b.addBox("timberDark", 2.08, 0.66, 0.12, 0, baseY + colH - 0.22, 1.38, -0.09, 0, 0, 0.9);
  b.addBox("gildedGold", 1.98, 0.58, 0.13, 0, baseY + colH - 0.22, 1.385, -0.09, 0, 0, 0.8, { isBrightTrim: true });
  const plaqueGeo = new THREE.PlaneGeometry(1.88, 0.5);
  plaqueGeo.rotateX(-0.09);
  plaqueGeo.translate(0, baseY + colH - 0.22, 1.456);
  b.add("plaqueFace", plaqueGeo, 1, { preserveExistingUv: true, isBrightTrim: true });

  // Tie beams (檐枋 + 平板枋), spandrel brackets (雀替) & multi-tier Dougong clusters (斗拱)
  for (const cz of colZs) {
    // Longitudinal horizontal crimson tie beam along X (swapUv so vertical crimson grain flows horizontally!)
    b.addBox("timberCrimson", 9.95, 0.24, 0.22, 0, baseY + colH - 0.12, cz, 0, 0, 0, 1.4, { swapUv: true, aoBias: 0.9 });
    // Horizontal dark Pingbanfang (平板枋)
    b.addBox("timberDark", 10.12, 0.14, 0.18, 0, baseY + colH + 0.04, cz, 0, 0, 0, 1.4, { aoBias: 0.88 });
    for (const cx of colXs) {
      addDougongSet(b, cx, baseY + colH + 0.08, cz, 0.95);
    }
    for (const mx of [-3.18, 0, 3.18]) {
      addDougongSet(b, mx, baseY + colH + 0.08, cz, 0.82);
    }
    addQuetiBracket(b, -1.55, baseY + colH - 0.22, cz, 1, "x");
    addQuetiBracket(b, 1.55, baseY + colH - 0.22, cz, -1, "x");
  }

  // Curved Juzhe Roof
  buildCurvedChineseRoof(b, {
    width: 11.7,
    depth: 4.7,
    eaveY: baseY + colH + 0.36,
    ridgeHeight: 1.88,
    tileSpacing: 0.27,
    gableRecess: true,
  });

  // Subtle corner eave bronze wind-bells (四角檐角风铎)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bx = sx * 5.65;
      const bz = sz * 2.26;
      const by = baseY + colH + 0.56;
      b.addCyl("bronze", 0.012, 0.012, 0.14, 6, bx, by - 0.07, bz, 0, 0, 0, 0.4, { isBrightTrim: true });
      b.addCyl("bronze", 0.032, 0.058, 0.12, 10, bx, by - 0.19, bz, 0, 0, 0, 0.5, { isBrightTrim: true });
    }
  }

  b.buildInto(root, "shanmen");
  return root;
}

/**
 * 2. 北侧五脊传统小侧殿 (须弥石台基 + 两侧石雕栏杆 + 四扇隔扇门 + 多级斗拱 + 举折曲线屋顶)
 */
function buildSideHallModel(mats) {
  const root = new THREE.Group();
  root.name = "side_hall_kit";

  // Keep walkable stylobate separate for ground raycast (top at y = 0.36)
  const styloGeo = applyBoxUVs(new THREE.BoxGeometry(9.4, 0.36, 4.6), 1.6);
  const styloMesh = new THREE.Mesh(styloGeo, mats.bluestone);
  styloMesh.position.set(0, 0.18, 0);
  styloMesh.name = "hall_stylobate";
  root.add(styloMesh);

  const b = new MaterialBucketBuilder(mats);

  // Molded stylobate courses (须弥座分层线脚)
  b.addBox("granite", 9.6, 0.08, 4.8, 0, 0.04, 0, 0, 0, 0, 1.4);
  b.addBox("brickBase", 9.48, 0.18, 4.68, 0, 0.17, 0, 0, 0, 0, 1.4);
  b.addBox("granite", 9.52, 0.08, 4.72, 0, 0.32, 0, 0, 0, 0, 1.4);

  const baseY = 0.36;
  const colH = 3.28;
  const frontXs = [-4.2, -1.6, 1.6, 4.2];
  for (const cx of frontXs) {
    addColumnWithCarvedPlinth(b, cx, baseY, 1.85, colH, 0.16);
    addColumnWithCarvedPlinth(b, cx, baseY, 0.55, colH, 0.16);
    addColumnWithCarvedPlinth(b, cx, baseY, -1.85, colH, 0.16);
  }

  // Front stone veranda balustrades flanking the central 4.3m stair opening (keeps |x| < 2.15m 100% open)
  for (const side of [-1, 1]) {
    for (const px of [side * 2.24, side * 3.4, side * 4.55]) {
      b.addBox("granite", 0.16, 0.72, 0.16, px, baseY + 0.36, 2.18, 0, 0, 0, 0.7);
      b.addSphere("granite", 0.095, 10, 8, px, baseY + 0.78, 2.18, 0.9, 1.15, 0.9);
    }
    // Rail top & carved panels
    const panelMidX = side * 3.4;
    b.addBox("granite", 2.32, 0.1, 0.12, panelMidX, baseY + 0.62, 2.18, 0, 0, 0, 0.9);
    b.addBox("granite", 2.32, 0.36, 0.08, panelMidX, baseY + 0.32, 2.18, 0, 0, 0, 0.9);
    b.addBox("granite", 2.32, 0.09, 0.14, panelMidX, baseY + 0.05, 2.18, 0, 0, 0, 0.9);
  }

  // Enclosed hall masonry lower base + ochre walls
  b.addBox("brickBase", 8.54, 0.78, 2.48, 0, baseY + 0.39, -0.65, 0, 0, 0, 1.4);
  b.addBox("granite", 8.6, 0.08, 2.54, 0, baseY + 0.8, -0.65, 0, 0, 0, 1.4);
  b.addBox("plasterOchre", 8.38, 2.48, 2.34, 0, baseY + 0.8 + 1.24, -0.65, 0, 0, 0, 1.8);

  // Carved 4-leaf lattice Geshan doors (三开间四扇隔扇门) on front facade (z = +0.55)
  for (const dx of [-2.88, 0, 2.88]) {
    const bayW = dx === 0 ? 2.65 : 2.15;
    const leafW = bayW / 4;
    // Door sill & lintel
    b.addBox("timberDark", bayW + 0.16, 0.12, 0.22, dx, baseY + 0.06, 0.56, 0, 0, 0, 0.9);
    b.addBox("timberDark", bayW + 0.16, 0.14, 0.22, dx, baseY + 2.46, 0.56, 0, 0, 0, 0.9);
    b.addBox("windowPaper", bayW, 1.38, 0.08, dx, baseY + 1.65, 0.52, 0, 0, 0, 0.9);

    for (let li = 0; li < 4; li++) {
      const lx = dx - bayW * 0.5 + (li + 0.5) * leafW;
      // Outer leaf stiles & carved lower skirt panel (裙板)
      b.addBox("timberCrimson", leafW - 0.025, 0.82, 0.09, lx, baseY + 0.5, 0.56, 0, 0, 0, 0.9);
      b.addBox("timberDark", leafW - 0.07, 0.62, 0.11, lx, baseY + 0.5, 0.57, 0, 0, 0, 0.8);
      // Middle waist panel (绦环板)
      b.addBox("timberCrimson", leafW - 0.03, 0.22, 0.1, lx, baseY + 0.96, 0.56, 0, 0, 0, 0.8);
      // Upper lattice stiles & rails
      b.addBox("timberDark", 0.04, 1.36, 0.09, lx - leafW * 0.44, baseY + 1.72, 0.57, 0, 0, 0, 0.7);
      b.addBox("timberDark", 0.04, 1.36, 0.09, lx + leafW * 0.44, baseY + 1.72, 0.57, 0, 0, 0, 0.7);
      for (const my of [1.14, 1.48, 1.82, 2.16, 2.38]) {
        b.addBox("timberDark", leafW - 0.03, 0.035, 0.08, lx, baseY + my, 0.58, 0, 0, 0, 0.6);
      }
      for (const mx of [-leafW * 0.15, leafW * 0.15]) {
        b.addBox("timberDark", 0.03, 1.24, 0.07, lx + mx, baseY + 1.76, 0.58, 0, 0, 0, 0.6);
      }
      if (li === 1 || li === 2) {
        b.addSphere("gildedGold", 0.026, 8, 6, lx + (li === 1 ? leafW * 0.28 : -leafW * 0.28), baseY + 0.96, 0.62);
      }
    }
  }

  // Eave tie beams, front veranda Queti brackets, and multi-tier Dougong sets
  for (const cz of [1.85, 0.55, -1.85]) {
    b.addBox("timberCrimson", 8.95, 0.24, 0.22, 0, baseY + colH - 0.12, cz, 0, 0, 0, 1.4);
  }
  for (const cx of frontXs) {
    addDougongSet(b, cx, baseY + colH + 0.04, 1.85, 0.95);
    addDougongSet(b, cx, baseY + colH + 0.04, -1.85, 0.9);
    // Front veranda connecting tie-beams (抱头梁)
    b.addBox("timberCrimson", 0.2, 0.24, 1.35, cx, baseY + colH - 0.12, 1.2, 0, 0, 0, 1.2);
    addQuetiBracket(b, cx, baseY + colH - 0.22, 1.85, -1, "z");
  }
  for (const mx of [-2.9, 0, 2.9]) {
    addDougongSet(b, mx, baseY + colH + 0.04, 1.85, 0.8);
    addDougongSet(b, mx, baseY + colH + 0.04, -1.85, 0.8);
  }

  // Curved Juzhe Roof
  buildCurvedChineseRoof(b, {
    width: 10.7,
    depth: 5.7,
    eaveY: baseY + colH + 0.34,
    ridgeHeight: 2.18,
    tileSpacing: 0.27,
    gableRecess: true,
  });

  b.buildInto(root, "side_hall");
  return root;
}

/**
 * 3. 庭院千年古柏 (弯曲扭结树干 + 盘根 + 分层侧枝 + 交叉羽毛柏叶卡，彻底告别低模几何球)
 */
function buildAncientTreeModel(mats) {
  const root = new THREE.Group();
  root.name = "ancient_cypress_kit";
  const b = new MaterialBucketBuilder(mats);

  // Buttress roots flaring cleanly into soil (y=0)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + (i % 2) * 0.22;
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.14, 0.72, Math.sin(ang) * 0.14),
      new THREE.Vector3(Math.cos(ang) * 0.38, 0.24, Math.sin(ang) * 0.38),
      new THREE.Vector3(Math.cos(ang) * 0.72, 0.04, Math.sin(ang) * 0.72),
    ]);
    b.add("bark", new THREE.TubeGeometry(rCurve, 7, 0.13, 7, false), 1.0, true);
  }

  // Gnarled twisted primary trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.05, 0),
    new THREE.Vector3(0.14, 1.15, 0.08),
    new THREE.Vector3(-0.1, 2.35, -0.06),
    new THREE.Vector3(0.1, 3.65, 0.05),
    new THREE.Vector3(0.02, 5.05, 0.0),
  ]);
  b.add("bark", new THREE.TubeGeometry(trunkCurve, 18, 0.26, 11, false), 1.4, true);

  // Major crooked limbs + secondary branches + canopy spray anchor points
  const limbDefs = [
    { pts: [[0.06, 2.15, 0.04], [0.85, 2.78, 0.62], [1.65, 3.22, 0.95], [2.15, 3.45, 1.15]], r: 0.12 },
    { pts: [[-0.04, 2.5, -0.02], [-0.95, 3.15, -0.58], [-1.78, 3.55, -0.95], [-2.25, 3.78, -1.12]], r: 0.12 },
    { pts: [[0.04, 3.05, 0.02], [-0.82, 3.75, 0.84], [-1.52, 4.18, 1.32], [-1.95, 4.42, 1.56]], r: 0.105 },
    { pts: [[0.06, 3.48, 0.0], [0.86, 4.22, -0.78], [1.55, 4.65, -1.18], [1.95, 4.88, -1.38]], r: 0.1 },
    { pts: [[0.04, 3.88, 0.04], [0.15, 4.55, 1.12], [0.22, 4.95, 1.65]], r: 0.095 },
    { pts: [[-0.02, 4.1, -0.04], [-0.24, 4.78, -1.08], [-0.36, 5.18, -1.55]], r: 0.09 },
    { pts: [[0.02, 4.3, 0.02], [0.06, 5.15, 0.28], [0.08, 5.88, 0.12]], r: 0.1 },
  ];

  const sprayAnchors = [];
  for (let lIdx = 0; lIdx < limbDefs.length; lIdx++) {
    const def = limbDefs[lIdx];
    const vecPts = def.pts.map((p) => new THREE.Vector3(...p));
    const c = new THREE.CatmullRomCurve3(vecPts);
    b.add("bark", new THREE.TubeGeometry(c, 10, def.r, 8, false), 1.2, true);

    // Secondary twigs & foliage anchors along outer half of each limb
    for (let s = 0; s < 5; s++) {
      const t = 0.45 + (s / 4) * 0.55;
      const anchor = c.getPoint(t);
      sprayAnchors.push({ pos: anchor, scale: 1.05 - t * 0.22, seed: lIdx * 17 + s });
      if (s > 0 && s < 4) {
        const side = s % 2 === 0 ? 1 : -1;
        const twigEnd = new THREE.Vector3(
          anchor.x + side * 0.55,
          anchor.y + 0.34,
          anchor.z + (s % 3 === 0 ? 0.48 : -0.42),
        );
        const tc = new THREE.CatmullRomCurve3([anchor, twigEnd]);
        b.add("bark", new THREE.TubeGeometry(tc, 4, 0.045, 5, false), 1.0, true);
        sprayAnchors.push({ pos: twigEnd, scale: 0.92, seed: lIdx * 31 + s + 9 });
      }
    }
  }
  // Crown apex anchors
  sprayAnchors.push(
    { pos: new THREE.Vector3(0.05, 5.55, 0.08), scale: 1.25, seed: 201 },
    { pos: new THREE.Vector3(-0.42, 5.35, 0.32), scale: 1.1, seed: 202 },
    { pos: new THREE.Vector3(0.45, 5.42, -0.28), scale: 1.1, seed: 203 },
    { pos: new THREE.Vector3(0.0, 6.08, 0.0), scale: 0.95, seed: 204 },
  );

  // Build layered crossed botanical foliage cards around each branch anchor (no spheres/icosahedrons!)
  const dummy = new THREE.Object3D();
  const baseQuad = new THREE.PlaneGeometry(1.15, 1.15);
  baseQuad.translate(0, 0.38, 0);

  for (const anchor of sprayAnchors) {
    for (let k = 0; k < 5; k++) {
      const s = anchor.seed * 13 + k * 7;
      const yaw = ((s * 53) % 360) * (Math.PI / 180);
      const pitch = -0.35 + ((s % 11) / 11) * 0.72;
      const roll = -0.28 + ((s % 7) / 7) * 0.56;
      const radOffset = 0.24 * (k > 0 ? 1 : 0);

      dummy.position.set(
        anchor.pos.x + Math.cos(yaw) * radOffset,
        anchor.pos.y + (k % 2 === 0 ? 0.08 : -0.1),
        anchor.pos.z + Math.sin(yaw) * radOffset,
      );
      dummy.rotation.set(pitch, yaw, roll);
      const sc = anchor.scale * (0.82 + (k % 3) * 0.16);
      dummy.scale.set(sc, sc * 0.85, sc);
      dummy.updateMatrix();

      const card = baseQuad.clone();
      card.applyMatrix4(dummy.matrix);
      b.add("foliageCard", card, 1, true);
    }
  }
  baseQuad.dispose();

  b.buildInto(root, "ancient_tree");
  return root;
}

/**
 * 4. 传统六角莲花石灯笼 (仰覆莲座 + 八角柱竿 + 镂空火袋 + 六角翘檐笠顶)
 */
function buildStoneLanternModel(mats) {
  const root = new THREE.Group();
  root.name = "stone_lantern_kit";
  const b = new MaterialBucketBuilder(mats);

  // Carved lotus pedestal profile via LatheGeometry
  const basePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.48, 0),
    new THREE.Vector2(0.48, 0.1),
    new THREE.Vector2(0.4, 0.16),
    new THREE.Vector2(0.38, 0.22),
    new THREE.Vector2(0.24, 0.3),
    new THREE.Vector2(0.18, 0.36),
    new THREE.Vector2(0, 0.36),
  ];
  b.add("granite", new THREE.LatheGeometry(basePts, 6), 0.7);

  // Octagonal carved shaft with mid-ring band
  b.addCyl("granite", 0.135, 0.165, 0.86, 8, 0, 0.79, 0, 0, 0, 0, 0.7);
  b.addCyl("granite", 0.175, 0.175, 0.06, 8, 0, 0.78, 0, 0, 0, 0, 0.6);

  // Lotus flame-box tray (中台仰莲座)
  const midPts = [
    new THREE.Vector2(0, 1.2),
    new THREE.Vector2(0.18, 1.2),
    new THREE.Vector2(0.28, 1.28),
    new THREE.Vector2(0.35, 1.36),
    new THREE.Vector2(0.33, 1.4),
    new THREE.Vector2(0, 1.4),
  ];
  b.add("granite", new THREE.LatheGeometry(midPts, 6), 0.7);

  // Warm lantern chamber core + 6 carved stone mullions & lattice bars
  b.addCyl("lanternGlow", 0.13, 0.13, 0.34, 6, 0, 1.58, 0, 0, 0, 0, 0.5);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    b.addBox("granite", 0.052, 0.38, 0.052, Math.cos(ang) * 0.22, 1.59, Math.sin(ang) * 0.22, 0, -ang, 0, 0.5);
  }
  b.addCyl("granite", 0.27, 0.27, 0.04, 6, 0, 1.77, 0, 0, 0, 0, 0.6);

  // Curved upturned hexagonal pagoda roof cap + corner ribs + lotus-bud finial (笠顶与宝珠)
  const hoodPts = [
    new THREE.Vector2(0.49, 1.78),
    new THREE.Vector2(0.44, 1.81),
    new THREE.Vector2(0.31, 1.88),
    new THREE.Vector2(0.16, 1.98),
    new THREE.Vector2(0.08, 2.05),
    new THREE.Vector2(0, 2.05),
  ];
  b.add("roofTileGrey", new THREE.LatheGeometry(hoodPts, 6), 0.8);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const rc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.12, 2.01, Math.sin(ang) * 0.12),
      new THREE.Vector3(Math.cos(ang) * 0.32, 1.89, Math.sin(ang) * 0.32),
      new THREE.Vector3(Math.cos(ang) * 0.5, 1.81, Math.sin(ang) * 0.5),
    ]);
    b.add("ridgeTrim", new THREE.TubeGeometry(rc, 6, 0.022, 5, false), 0.5, true);
  }
  b.addCyl("granite", 0.09, 0.12, 0.05, 8, 0, 2.075, 0, 0, 0, 0, 0.5);
  b.addSphere("granite", 0.075, 10, 8, 0, 2.15, 0, 0.9, 1.25, 0.9);

  b.buildInto(root, "stone_lantern");
  return root;
}

/**
 * 5. 新增：庭院三足青铜宝鼎香炉 (石雕须弥座 + 三足 + 鼎腹双耳 + 镂空宝顶盖)
 */
function buildBronzeCenserModel(mats) {
  const root = new THREE.Group();
  root.name = "bronze_censer_kit";
  const b = new MaterialBucketBuilder(mats);

  // Carved octagonal Sumeru stone pedestal (y = 0 .. 0.68)
  const pedPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.56, 0),
    new THREE.Vector2(0.56, 0.12),
    new THREE.Vector2(0.48, 0.18),
    new THREE.Vector2(0.36, 0.24),
    new THREE.Vector2(0.36, 0.44),
    new THREE.Vector2(0.48, 0.52),
    new THREE.Vector2(0.52, 0.62),
    new THREE.Vector2(0.5, 0.68),
    new THREE.Vector2(0, 0.68),
  ];
  b.add("granite", new THREE.LatheGeometry(pedPts, 8), 0.8);

  // Three curved bronze tripod legs
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const legC = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.25, 0.68, Math.sin(ang) * 0.25),
      new THREE.Vector3(Math.cos(ang) * 0.3, 0.84, Math.sin(ang) * 0.3),
      new THREE.Vector3(Math.cos(ang) * 0.24, 1.0, Math.sin(ang) * 0.24),
    ]);
    b.add("bronze", new THREE.TubeGeometry(legC, 8, 0.055, 8, false), 0.6, true);
  }

  // Round bronze cauldron body + collar bands
  const bodyPts = [
    new THREE.Vector2(0, 0.94),
    new THREE.Vector2(0.24, 0.96),
    new THREE.Vector2(0.36, 1.1),
    new THREE.Vector2(0.35, 1.24),
    new THREE.Vector2(0.28, 1.33),
    new THREE.Vector2(0.33, 1.38),
    new THREE.Vector2(0.27, 1.39),
    new THREE.Vector2(0, 1.32),
  ];
  b.add("bronze", new THREE.LatheGeometry(bodyPts, 20), 0.8);

  // Two arched upright ear handles (冲天双耳)
  for (const sx of [-1, 1]) {
    const earC = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.32, 1.24, 0),
      new THREE.Vector3(sx * 0.44, 1.36, 0),
      new THREE.Vector3(sx * 0.38, 1.54, 0),
      new THREE.Vector3(sx * 0.29, 1.44, 0),
    ]);
    b.add("bronze", new THREE.TubeGeometry(earC, 10, 0.032, 7, false), 0.5, true);
  }

  // Pierced bronze cover dome + gilded lotus finial
  const lidPts = [
    new THREE.Vector2(0.29, 1.39),
    new THREE.Vector2(0.26, 1.48),
    new THREE.Vector2(0.16, 1.62),
    new THREE.Vector2(0.06, 1.72),
    new THREE.Vector2(0, 1.72),
  ];
  b.add("bronze", new THREE.LatheGeometry(lidPts, 16), 0.7);
  b.addSphere("gildedGold", 0.055, 10, 8, 0, 1.77, 0, 0.85, 1.35, 0.85);
  // Subtle warm incense ember hint inside collar
  b.addCyl("lanternGlow", 0.22, 0.22, 0.02, 12, 0, 1.34, 0, 0, 0, 0, 0.4);

  b.buildInto(root, "bronze_censer");
  return root;
}

async function exportGlb(object3D, outPath) {
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      object3D,
      (res) => resolve(res),
      (err) => reject(err),
      { binary: true },
    );
  });
  const buf = Buffer.from(arrayBuffer);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);

  const magic = buf.subarray(0, 4).toString("ascii");
  if (magic !== "glTF") {
    throw new Error(`Invalid GLB magic header for ${outPath}: ${magic}`);
  }
  let triCount = 0;
  let meshCount = 0;
  object3D.traverse((c) => {
    if (c.isMesh) {
      meshCount += 1;
      const geo = c.geometry;
      triCount += geo.index
        ? geo.index.count / 3
        : geo.attributes.position.count / 3;
    }
  });
  console.log(
    `Exported ${outPath} -> ${(buf.byteLength / 1024).toFixed(1)} KB, ${Math.round(triCount)} triangles, ${meshCount} draw-meshes, magic=${magic}`,
  );
}

async function main() {
  const mats = createMaterialsPalette();
  const outDir = path.resolve("public/models/ai-temple-lab");
  const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7);

  if (!onlyArg || onlyArg === "shanmen") {
    await exportGlb(buildShanmenGateModel(mats), path.join(outDir, "shanmen-gate.glb"));
  }
  if (!onlyArg || onlyArg === "side-hall") {
    await exportGlb(buildSideHallModel(mats), path.join(outDir, "side-hall.glb"));
  }
  if (!onlyArg || onlyArg === "ancient-tree") {
    await exportGlb(buildAncientTreeModel(mats), path.join(outDir, "ancient-tree.glb"));
  }
  if (!onlyArg || onlyArg === "stone-lantern") {
    await exportGlb(buildStoneLanternModel(mats), path.join(outDir, "stone-lantern.glb"));
  }
  if (!onlyArg || onlyArg === "bronze-censer") {
    await exportGlb(buildBronzeCenserModel(mats), path.join(outDir, "bronze-censer.glb"));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
