import * as THREE from "three";

export type AiTempleMaterialPool = {
  bluestone: THREE.MeshStandardMaterial;
  walkwayStone: THREE.MeshStandardMaterial;
  granite: THREE.MeshStandardMaterial;
  stairStone: THREE.MeshStandardMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  brickBase: THREE.MeshStandardMaterial;
  timberCrimson: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  plasterOchre: THREE.MeshStandardMaterial;
  roofTileGrey: THREE.MeshStandardMaterial;
  ridgeTrim: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  gildedGold: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  windowPaper: THREE.MeshStandardMaterial;
  plaqueFace: THREE.MeshStandardMaterial;
  mainHallPlaqueFace: THREE.MeshStandardMaterial;
  guanyinPlaqueFace: THREE.MeshStandardMaterial;
  outerGround: THREE.MeshStandardMaterial;
  distantMountain: THREE.MeshStandardMaterial;
  cypressBark: THREE.MeshStandardMaterial;
  cypressFoliageCard: THREE.MeshStandardMaterial;
  courtyardGrassCard: THREE.MeshStandardMaterial;
  bambooCulm: THREE.MeshStandardMaterial;
  bambooLeafCard: THREE.MeshStandardMaterial;
  pineNeedleCard: THREE.MeshStandardMaterial;
  planterSoil: THREE.MeshStandardMaterial;
  lanternSilk: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
};

// Fast deterministic integer hash (avoids Math.sin overhead across 512x512/1024x1024 grids)
function hash2(ix: number, iy: number, seed: number): number {
  let n =
    (Math.imul(ix, 374761393) +
      Math.imul(iy, 668265263) +
      Math.imul(seed, 1442695041)) |
    0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoisePeriodic(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const px0 = ((x0 % periodX) + periodX) % periodX;
  const py0 = ((y0 % periodY) + periodY) % periodY;
  const px1 = (px0 + 1) % periodX;
  const py1 = (py0 + 1) % periodY;

  const a = hash2(px0, py0, seed);
  const b = hash2(px1, py0, seed);
  const c = hash2(px0, py1, seed);
  const d = hash2(px1, py1, seed);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum +=
      amp *
      smoothNoisePeriodic(u * freq, v * freq, freq, freq, seed + o * 37);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function createCanvas(
  w: number,
  h = w,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for procedural textures");
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
  clampEdge = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(16, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * 从连续高度场直接派生切线空间法线贴图（确保颗粒、砖缝、木纹与瓦楞在掠射角下具有真实立体凹凸）
 */
function buildNormalCanvasFromHeight(
  heightField: Float32Array,
  size: number,
  strength: number,
  wrap = true,
): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = wrap ? (y - 1 + size) % size : Math.max(0, y - 1);
    const yp = wrap ? (y + 1) % size : Math.min(size - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const xm = wrap ? (x - 1 + size) % size : Math.max(0, x - 1);
      const xp = wrap ? (x + 1) % size : Math.min(size - 1, x + 1);

      const tl = heightField[ym * size + xm];
      const tc = heightField[ym * size + x];
      const tr = heightField[ym * size + xp];
      const ml = heightField[y * size + xm];
      const mr = heightField[y * size + xp];
      const bl = heightField[yp * size + xm];
      const bc = heightField[yp * size + x];
      const br = heightField[yp * size + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 从连续高度场派生间隙环境光遮蔽贴图 (AO Map, NoColorSpace, uv1)
 * 突出青砖灰缝、木纹裂隙、瓦垄沟壑与石板嵌缝的自遮蔽暗角
 */
function buildAoCanvasFromHeight(
  heightField: Float32Array,
  size: number,
  minAo = 0.42,
  wrap = true,
): HTMLCanvasElement {
  const aoSize = Math.min(256, size);
  const step = size / aoSize;
  const [canvas, ctx] = createCanvas(aoSize);
  const img = ctx.createImageData(aoSize, aoSize);
  const data = img.data;

  for (let ay = 0; ay < aoSize; ay++) {
    const y = Math.min(size - 1, Math.floor(ay * step));
    const ym = wrap ? (y - 2 + size) % size : Math.max(0, y - 2);
    const yp = wrap ? (y + 2) % size : Math.min(size - 1, y + 2);
    for (let ax = 0; ax < aoSize; ax++) {
      const x = Math.min(size - 1, Math.floor(ax * step));
      const xm = wrap ? (x - 2 + size) % size : Math.max(0, x - 2);
      const xp = wrap ? (x + 2) % size : Math.min(size - 1, x + 2);

      const center = heightField[y * size + x];
      const avg =
        (heightField[ym * size + x] +
          heightField[yp * size + x] +
          heightField[y * size + xm] +
          heightField[y * size + xp]) *
        0.25;
      // Cavity darkness when center sits lower than surrounding relief + direct height weighting
      const cavity = Math.max(0, avg - center) * 1.65;
      const ao = Math.max(minAo, Math.min(1.0, 0.58 + center * 0.44 - cavity));
      const b = clampByte(ao * 255);
      const idx = (ay * aoSize + ax) * 4;
      data[idx] = b;
      data[idx + 1] = b;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 1. 青石板 / 御道条石 PBR 贴图组（Albedo + Normal + Roughness）
 */
function buildFlagstonePbrMaps({
  size,
  cols,
  rows,
  gapPx,
  mossAmount,
  warmPalette,
  repeat,
  normalStrength,
  maxAnisotropy,
  seedOffset,
}: {
  size: number;
  cols: number;
  rows: number;
  gapPx: number;
  mossAmount: number;
  warmPalette: boolean;
  repeat: number;
  normalStrength: number;
  maxAnisotropy: number;
  seedOffset: number;
}) {
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cellW = size / cols;
  const cellH = size / rows;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const r = Math.floor(y / cellH);
    const localY = y - r * cellH;
    const rowShift = (r % 2) * 0.5 + (hash2(r, 9, seedOffset) - 0.5) * 0.14;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const shiftedX = (x + rowShift * cellW + size) % size;
      const c = Math.floor(shiftedX / cellW);
      const localX = shiftedX - c * cellW;

      const idx = y * size + x;
      const pIdx = idx * 4;

      // Natural stone edge wobble using FBM
      const edgeNoise = (fbmPeriodic(u, v, 24, 3, seedOffset + 5) - 0.5) * 2.6;
      const distX = Math.min(localX, cellW - localX) + edgeNoise;
      const distY = Math.min(localY, cellH - localY) + edgeNoise;
      const edgeDist = Math.min(distX, distY);

      const grain = fbmPeriodic(u, v, 14, 4, seedOffset + 19);
      const micro = fbmPeriodic(u, v, 48, 2, seedOffset + 73);
      const mossField = fbmPeriodic(u, v, 10, 3, seedOffset + 109);

      const slabHash1 = hash2(c, r, seedOffset + 11);
      const slabHash2 = hash2(c + 3, r + 7, seedOffset + 23);

      const bevelMask = Math.max(0, Math.min(1, (edgeDist - gapPx * 0.5) / 5.5));
      const inGap = edgeDist <= gapPx * 0.55;

      // Height for Sobel NormalMap
      const hVal = inGap
        ? 0.08 + micro * 0.08
        : 0.45 + bevelMask * 0.4 + (grain - 0.5) * 0.14 + (micro - 0.5) * 0.07;
      height[idx] = hVal;

      let rCol: number;
      let gCol: number;
      let bCol: number;
      let roughVal: number;

      if (inGap) {
        const isMoss = mossField > 0.52 - mossAmount * 0.25;
        if (isMoss) {
          rCol = 54 + micro * 22;
          gCol = 69 + micro * 26;
          bCol = 42 + micro * 15;
        } else {
          rCol = 50 + micro * 16;
          gCol = 48 + micro * 15;
          bCol = 44 + micro * 14;
        }
        roughVal = 0.94;
      } else {
        // Individual stone hue & tone variation (cool slate vs warm buff sandstone)
        const baseL =
          (warmPalette ? 116 : 98) +
          (slabHash1 - 0.5) * 26 +
          (grain - 0.5) * 28 +
          (micro - 0.5) * 14;
        const warmShift =
          (slabHash2 - 0.45) * (warmPalette ? 16 : 10) +
          (grain - 0.5) * 8;
        const coolShift = (0.5 - slabHash2) * 8;

        rCol = baseL + warmShift;
        gCol = baseL + warmShift * 0.55 + 1;
        bCol = baseL + coolShift + (warmPalette ? -4 : 5);

        // Chipped bevel darkening & subtle moss encroachment near joints
        const edgeDarken = 0.72 + bevelMask * 0.28;
        rCol *= edgeDarken;
        gCol *= edgeDarken;
        bCol *= edgeDarken;

        if (bevelMask < 0.75 && mossField > 0.64 - mossAmount * 0.2) {
          const mMix = (1 - bevelMask) * 0.55;
          rCol = rCol * (1 - mMix) + 60 * mMix;
          gCol = gCol * (1 - mMix) + 78 * mMix;
          bCol = bCol * (1 - mMix) + 46 * mMix;
        }

        // Foot-worn center polish vs rough edge stone
        roughVal =
          (warmPalette ? 0.54 : 0.64) +
          (1 - bevelMask) * 0.24 +
          (micro - 0.5) * 0.16;
      }

      albedoImg.data[pIdx] = clampByte(rCol);
      albedoImg.data[pIdx + 1] = clampByte(gCol);
      albedoImg.data[pIdx + 2] = clampByte(bCol);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte(Math.max(0.32, Math.min(0.98, roughVal)) * 255);
      roughImg.data[pIdx] = rb;
      roughImg.data[pIdx + 1] = rb;
      roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }

  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, normalStrength, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.4, true);
  const aoMap = finalizeTexture(aoCanvas, repeat, repeat, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, repeat, repeat, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, repeat, repeat, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, repeat, repeat, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 2. 凿面花岗岩 / 须弥座青白石 PBR 贴图组
 */
function buildGranitePbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const macro = fbmPeriodic(u, v, 8, 3, 211);
      const mid = fbmPeriodic(u, v, 24, 3, 251);
      const grain = hash2(x, y, 307);
      // Chisel diagonal tooth marks
      const chisel = Math.sin((u * 40 + v * 12 + mid * 1.8) * Math.PI * 2) * 0.5 + 0.5;

      height[idx] = 0.5 + (macro - 0.5) * 0.25 + (mid - 0.5) * 0.25 + (chisel - 0.5) * 0.1 + (grain - 0.5) * 0.14;

      const speck = grain > 0.86 ? 24 : grain < 0.15 ? -26 : (grain - 0.5) * 14;
      const base = 142 + (macro - 0.5) * 26 + (mid - 0.5) * 18 + speck;
      albedoImg.data[pIdx] = clampByte(base + 3);
      albedoImg.data[pIdx + 1] = clampByte(base + 1);
      albedoImg.data[pIdx + 2] = clampByte(base - 4);
      albedoImg.data[pIdx + 3] = 255;

      const rough = clampByte((0.72 + (1 - mid) * 0.18 + (grain - 0.5) * 0.1) * 255);
      roughImg.data[pIdx] = rough;
      roughImg.data[pIdx + 1] = rough;
      roughImg.data[pIdx + 2] = rough;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.2, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.52, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 2b. 大雄宝殿室内「御窑金砖」地面 PBR 贴图组（深青灰微泛暖泽、严丝合缝方砖与温润微光）
 */
function buildInteriorGoldBrickPbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const tiles = 3;
  const cell = size / tiles;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const tr = Math.floor(y / cell);
    const ly = y - tr * cell;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const tc = Math.floor(x / cell);
      const lx = x - tc * cell;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const grain = fbmPeriodic(u, v, 14, 3, 353);
      const polish = fbmPeriodic(u, v, 6, 2, 379);
      const tileTone = hash2(tc, tr, 389);

      const edgeDist = Math.min(lx, cell - lx, ly, cell - ly);
      const inJoint = edgeDist <= 1.9;
      const bevel = Math.min(1, Math.max(0, (edgeDist - 1.9) / 2.6));

      if (inJoint) {
        height[idx] = 0.16;
        albedoImg.data[pIdx] = 36;
        albedoImg.data[pIdx + 1] = 34;
        albedoImg.data[pIdx + 2] = 32;
        albedoImg.data[pIdx + 3] = 255;
        roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = 225;
        roughImg.data[pIdx + 3] = 255;
      } else {
        height[idx] = 0.58 + bevel * 0.3 + (grain - 0.5) * 0.08;
        const base =
          58 + (tileTone - 0.5) * 14 + (grain - 0.5) * 12 + (polish - 0.5) * 10;
        const warmTint = (tileTone - 0.35) * 8;
        albedoImg.data[pIdx] = clampByte((base + warmTint + 5) * (0.82 + bevel * 0.18));
        albedoImg.data[pIdx + 1] = clampByte((base + warmTint * 0.55 + 2) * (0.82 + bevel * 0.18));
        albedoImg.data[pIdx + 2] = clampByte((base - 1) * (0.82 + bevel * 0.18));
        albedoImg.data[pIdx + 3] = 255;

        const rVal = 0.38 + (1 - polish) * 0.16 + (1 - bevel) * 0.18;
        const rb = clampByte(Math.max(0.28, Math.min(0.85, rVal)) * 255);
        roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
        roughImg.data[pIdx + 3] = 255;
      }
    }
  }

  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.55, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.48, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 2c. 殿前踏步斧剁防滑条石 PBR 贴图组（横向防滑斩斧纹，与须弥月台与青石地面清晰区分）
 */
function buildStairTreadStonePbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const groove = Math.sin(v * Math.PI * 2 * 18) * 0.5 + 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const grain = fbmPeriodic(u, v, 18, 3, 461);
      const speck = hash2(x, y, 479);

      height[idx] = 0.45 + groove * 0.34 + (grain - 0.5) * 0.16;
      const base = 128 + groove * 16 + (grain - 0.5) * 20 + (speck - 0.5) * 14;
      albedoImg.data[pIdx] = clampByte(base + 5);
      albedoImg.data[pIdx + 1] = clampByte(base + 2);
      albedoImg.data[pIdx + 2] = clampByte(base - 4);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte((0.72 + (1 - groove) * 0.16) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }

  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.4, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.5, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 3. 传统青砖下碱墙基 PBR 贴图组
 */
function buildBrickBasePbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cols = 4;
  const rows = 10;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const r = Math.floor(y / cellH);
    const ly = y - r * cellH;
    const shift = (r % 2) * (cellW * 0.5);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const sx = (x + shift) % size;
      const c = Math.floor(sx / cellW);
      const lx = sx - c * cellW;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const n1 = fbmPeriodic(u, v, 16, 3, 401);
      const edgeDist = Math.min(lx, cellW - lx, ly, cellH - ly) + (n1 - 0.5) * 1.4;
      const inMortar = edgeDist <= 2.4;
      const brickTone = hash2(c, r, 419);

      if (inMortar) {
        height[idx] = 0.12 + n1 * 0.08;
        const mVal = 128 + (n1 - 0.5) * 26;
        albedoImg.data[pIdx] = clampByte(mVal + 2);
        albedoImg.data[pIdx + 1] = clampByte(mVal);
        albedoImg.data[pIdx + 2] = clampByte(mVal - 6);
        albedoImg.data[pIdx + 3] = 255;
        roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = 240;
        roughImg.data[pIdx + 3] = 255;
      } else {
        const bevel = Math.min(1, (edgeDist - 2.4) / 3.0);
        height[idx] = 0.52 + bevel * 0.35 + (n1 - 0.5) * 0.14;
        const kilnL = 72 + (brickTone - 0.5) * 22 + (n1 - 0.5) * 20;
        albedoImg.data[pIdx] = clampByte(kilnL + 2);
        albedoImg.data[pIdx + 1] = clampByte(kilnL + 3);
        albedoImg.data[pIdx + 2] = clampByte(kilnL + 6);
        albedoImg.data[pIdx + 3] = 255;
        const rb = clampByte((0.76 + (1 - bevel) * 0.16) * 255);
        roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
        roughImg.data[pIdx + 3] = 255;
      }
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 3.0, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.36, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 4. 寺院风化木纹（朱漆 / 深胡桃木）PBR 贴图组
 */
function buildTimberPbrMaps({
  isCrimson,
  maxAnisotropy,
}: {
  isCrimson: boolean;
  maxAnisotropy: number;
}) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const seed = isCrimson ? 503 : 607;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const warp = fbmPeriodic(u, v, 6, 3, seed);
      const fiber = fbmPeriodic((u + warp * 0.08) % 1, v * 0.25, 48, 3, seed + 17);
      const ring = Math.sin((u * 18 + warp * 2.6) * Math.PI * 2) * 0.5 + 0.5;
      const crackNoise = fbmPeriodic(u, v * 0.35, 32, 2, seed + 41);
      const weathering = fbmPeriodic(u, v, 8, 3, seed + 89);

      const crack = crackNoise < 0.22 ? (0.22 - crackNoise) / 0.22 : 0;
      height[idx] = 0.55 + (fiber - 0.5) * 0.22 + (ring - 0.5) * 0.14 - crack * 0.45;

      let r: number;
      let g: number;
      let b: number;
      let rough: number;

      if (isCrimson) {
        // Aged crimson temple lacquer with subtle sun-fading and weathered wood peeking through splits
        const patina = Math.max(0, weathering - 0.56) * 1.4 + crack * 0.8;
        const grainShade = (fiber - 0.5) * 24 + (ring - 0.5) * 14;
        r = 104 + grainShade - patina * 34;
        g = 34 + grainShade * 0.45 + patina * 8;
        b = 27 + grainShade * 0.35 + patina * 6;
        rough = 0.46 + patina * 0.34 + (1 - fiber) * 0.12;
      } else {
        // Aged dark structural hardwood (chuanzi, dougong, lattice)
        const grainShade = (fiber - 0.5) * 22 + (ring - 0.5) * 14 - crack * 26;
        r = 68 + grainShade;
        g = 46 + grainShade * 0.72;
        b = 34 + grainShade * 0.55;
        rough = 0.58 + crack * 0.28 + (1 - fiber) * 0.14;
      }

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte(Math.max(0.35, Math.min(0.95, rough)) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 2.4, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.44, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 5. 夯土粉墙风化质感贴图（含雨水垂痕与墙脚返潮）
 */
function buildPlasterPbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size; // v=0 top, v=1 bottom
    const bottomDamp = Math.max(0, (v - 0.68) / 0.32);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const macro = fbmPeriodic(u, v, 5, 3, 701);
      const sand = fbmPeriodic(u, v, 36, 3, 733);
      const streak = fbmPeriodic(u, v * 0.25, 18, 2, 757);
      const dampNoise = fbmPeriodic(u, v, 10, 3, 773);

      height[idx] = 0.5 + (macro - 0.5) * 0.25 + (sand - 0.5) * 0.22;

      const rainDark = Math.max(0, streak - 0.54) * 28 * (1 - v * 0.4);
      const damp = Math.max(0, bottomDamp * (0.65 + dampNoise * 0.65));

      let r = 186 + (macro - 0.5) * 24 + (sand - 0.5) * 14 - rainDark;
      let g = 164 + (macro - 0.5) * 22 + (sand - 0.5) * 12 - rainDark;
      let b = 136 + (macro - 0.5) * 18 + (sand - 0.5) * 10 - rainDark * 0.9;

      // Mossy damp patina near lower plinth
      r = r * (1 - damp * 0.42) + 74 * (damp * 0.42);
      g = g * (1 - damp * 0.36) + 79 * (damp * 0.36);
      b = b * (1 - damp * 0.44) + 58 * (damp * 0.44);

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte((0.86 + (1 - sand) * 0.1) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }

  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.8, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.58, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 6. 青灰筒瓦/板瓦重叠瓦面 PBR 贴图组
 */
function buildRoofTilePbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  const cols = 8;
  const rows = 10;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowIdx = Math.floor(v * rows);
    const rowFrac = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colIdx = Math.floor(u * cols);
      const colFrac = (u * cols) % 1;
      const idx = y * size + x;
      const pIdx = idx * 4;

      const clay = fbmPeriodic(u, v, 20, 3, 811);
      const moss = fbmPeriodic(u, v, 12, 3, 839);
      const tileTone = hash2(colIdx, rowIdx, 863);

      // Half-cylinder barrel ridge vs curved pan valley
      const arch = Math.cos((colFrac - 0.5) * Math.PI * 2) * 0.5 + 0.5;
      const lapShadow = rowFrac < 0.14 ? rowFrac / 0.14 : 1.0;

      height[idx] = arch * 0.65 + (1 - rowFrac) * 0.25 + (clay - 0.5) * 0.12;

      const base =
        (60 + arch * 26 + (tileTone - 0.5) * 14 + (clay - 0.5) * 16) *
        (0.68 + lapShadow * 0.32);

      let r = base - 2;
      let g = base + 2;
      let b = base + 7;

      // Subtle dry lichen / moss in trough & lap seam
      if (arch < 0.45 && moss > 0.58) {
        const m = (0.45 - arch) * 0.65;
        r = r * (1 - m) + 74 * m;
        g = g * (1 - m) + 86 * m;
        b = b * (1 - m) + 56 * m;
      }

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      const rough = clampByte((0.5 + (1 - arch) * 0.28 + (clay - 0.5) * 0.14) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rough;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 3.2, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.34, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 7. 古铜包浆与氧化铜锈贴图
 */
function buildBronzePbrMaps(maxAnisotropy: number) {
  const size = 256;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const pat = fbmPeriodic(u, v, 10, 3, 911);
      const fine = fbmPeriodic(u, v, 32, 2, 937);
      height[idx] = 0.5 + (pat - 0.5) * 0.22 + (fine - 0.5) * 0.14;

      const verdigris = Math.max(0, pat - 0.64) * 1.8;
      const r = 104 + (fine - 0.5) * 22 - verdigris * 24;
      const g = 82 + (fine - 0.5) * 18 + verdigris * 28;
      const b = 52 + (fine - 0.5) * 14 + verdigris * 26;

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte((0.28 + verdigris * 0.45 + (1 - fine) * 0.14) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.6, true);
  const aoCanvas = buildAoCanvasFromHeight(height, size, 0.5, true);
  const aoMap = finalizeTexture(aoCanvas, 1, 1, false, maxAnisotropy);
  aoMap.channel = 1;

  return {
    map: finalizeTexture(albedoCanvas, 1, 1, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 1, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 1, false, maxAnisotropy),
    aoMap,
  };
}

/**
 * 8. 千年古柏深沟裂纹树皮贴图
 */
function buildCypressBarkPbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;

      // Spiraling twisted cypress bark ridges
      const twistU = (u + v * 0.32) % 1;
      const warp = fbmPeriodic(u, v, 8, 3, 1009);
      const furrow = fbmPeriodic((twistU + warp * 0.06) % 1, v * 0.3, 28, 4, 1031);
      const ridge = Math.pow(Math.max(0, Math.min(1, furrow * 1.25 - 0.12)), 1.4);
      const lichen = fbmPeriodic(u, v, 14, 2, 1069);

      height[idx] = ridge * 0.85 + (warp - 0.5) * 0.15;

      let r = 46 + ridge * 58 + (warp - 0.5) * 14;
      let g = 37 + ridge * 46 + (warp - 0.5) * 12;
      let b = 29 + ridge * 36 + (warp - 0.5) * 10;

      if (ridge < 0.35 && lichen > 0.56) {
        const m = 0.45;
        r = r * (1 - m) + 64 * m;
        g = g * (1 - m) + 78 * m;
        b = b * (1 - m) + 52 * m;
      }

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      const rb = clampByte((0.86 + (1 - ridge) * 0.12) * 255);
      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = rb;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 3.6, true);

  return {
    map: finalizeTexture(albedoCanvas, 1, 2, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 1, 2, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 1, 2, false, maxAnisotropy),
  };
}

/**
 * 9. 羽状古柏针叶植物卡贴图（Alpha-Tested 植物枝叶团簇，彻底消除球体/圆锥游戏感）
 */
function buildCypressFoliageCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const drawSpray = (
    cx: number,
    cy: number,
    angle: number,
    len: number,
    depth: number,
    seed: number,
  ) => {
    const ex = cx + Math.cos(angle) * len;
    const ey = cy + Math.sin(angle) * len;

    // Inner woody twig
    ctx.strokeStyle = depth === 0 ? "#433325" : "#4b3e28";
    ctx.lineWidth = Math.max(1.5, 4.5 - depth * 1.1);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Scale-like cypress foliage plumes along branch
    const steps = depth === 0 ? 12 : 8;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = cx + (ex - cx) * t;
      const py = cy + (ey - cy) * t;
      const side = i % 2 === 0 ? 1 : -1;
      const n = hash2(i, depth, seed);

      const leafAng = angle + side * (0.45 + n * 0.45);
      const leafLen = (18 + n * 16) * (1 - depth * 0.22);
      const lx = px + Math.cos(leafAng) * leafLen;
      const ly = py + Math.sin(leafAng) * leafLen;

      const shade = hash2(i + 3, seed, 99);
      ctx.strokeStyle =
        shade > 0.65
          ? "#46643a"
          : shade > 0.3
            ? "#344f2d"
            : "#243922";
      ctx.lineWidth = 4.2 - depth * 0.7;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      // Fine needlelets
      for (let k = -2; k <= 2; k++) {
        const subAng = leafAng + k * 0.24;
        const subLen = leafLen * (0.48 + hash2(k + 5, i, seed) * 0.32);
        ctx.strokeStyle = k === 0 ? "#4e6d41" : "#2c4427";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(
          px + (lx - px) * 0.45,
          py + (ly - py) * 0.45,
        );
        ctx.lineTo(
          px + (lx - px) * 0.45 + Math.cos(subAng) * subLen,
          py + (ly - py) * 0.45 + Math.sin(subAng) * subLen,
        );
        ctx.stroke();
      }
    }

    if (depth < 2) {
      const branches = depth === 0 ? 5 : 3;
      for (let b = 0; b < branches; b++) {
        const bt = 0.25 + (b / branches) * 0.65;
        const bx = cx + (ex - cx) * bt;
        const by = cy + (ey - cy) * bt;
        const side = b % 2 === 0 ? 1 : -1;
        const spread = 0.48 + hash2(b, depth, seed + 7) * 0.38;
        drawSpray(
          bx,
          by,
          angle + side * spread,
          len * (0.58 - depth * 0.08),
          depth + 1,
          seed + b * 19 + 5,
        );
      }
    }
  };

  // Three overlapping organic cypress sprays anchored near bottom-center
  drawSpray(size * 0.5, size * 0.94, -Math.PI * 0.5, size * 0.68, 0, 11);
  drawSpray(size * 0.46, size * 0.92, -Math.PI * 0.67, size * 0.58, 0, 37);
  drawSpray(size * 0.54, size * 0.92, -Math.PI * 0.33, size * 0.58, 0, 71);

  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy, true);
}

/**
 * 10. 墙根石缝苔草贴图
 */
function buildGrassTuftTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 48; i++) {
    const n1 = hash2(i, 1, 13);
    const n2 = hash2(i, 2, 29);
    const sx = size * (0.18 + n1 * 0.64);
    const sy = size * 0.98;
    const tipX = sx + (n2 - 0.5) * 72;
    const tipY = size * (0.22 + hash2(i, 3, 47) * 0.42);
    const ctrlX = (sx + tipX) * 0.5 + (n1 - 0.5) * 18;
    const ctrlY = (sy + tipY) * 0.52;

    const grad = ctx.createLinearGradient(sx, sy, tipX, tipY);
    grad.addColorStop(0, "#2f3d23");
    grad.addColorStop(0.65, n2 > 0.45 ? "#4a5c33" : "#5e683a");
    grad.addColorStop(1, "#7b7849");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.4 + n1 * 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy, true);
}

/**
 * 10b. 寺院竹竿节理贴图（青竹分段竹节）
 */
function buildBambooCulmTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Periodic node band every 0.33 along V
    const nodeDist = Math.abs(((v * 3) % 1) - 0.5);
    const isNode = nodeDist < 0.032 ? 1 - nodeDist / 0.032 : 0;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const streak = fbmPeriodic(u, v * 0.25, 18, 2, 1301);
      const r = 74 + (streak - 0.5) * 18 - isNode * 22;
      const g = 96 + (streak - 0.5) * 20 - isNode * 24;
      const b = 58 + (streak - 0.5) * 12 - isNode * 16;
      const idx = (y * w + x) * 4;
      img.data[idx] = clampByte(r);
      img.data[idx + 1] = clampByte(g);
      img.data[idx + 2] = clampByte(b);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, 1, 2, true, maxAnisotropy);
}

/**
 * 10c. 翠竹舒展叶片贴图（Alpha-Tested 尖叶竹枝团簇）
 */
function buildBambooLeafCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const drawLeaf = (ox: number, oy: number, ang: number, len: number, wid: number, tone: string) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.35, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.35, wid, 0, 0);
    ctx.fill();
    ctx.restore();
  };

  for (let b = 0; b < 5; b++) {
    const bx = size * (0.25 + b * 0.125);
    const by = size * (0.76 - (b % 2) * 0.12);
    const stemAng = -Math.PI * 0.5 + (b - 2) * 0.28;
    const ex = bx + Math.cos(stemAng) * 76;
    const ey = by + Math.sin(stemAng) * 76;
    ctx.strokeStyle = "#4c623a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    for (let k = 0; k < 6; k++) {
      const t = 0.25 + k * 0.14;
      const lx = bx + (ex - bx) * t;
      const ly = by + (ey - by) * t;
      const side = k % 2 === 0 ? 1 : -1;
      const n = hash2(b, k, 409);
      const tone = n > 0.62 ? "#597344" : n > 0.28 ? "#455d35" : "#344a29";
      drawLeaf(lx, ly, stemAng + side * (0.55 + n * 0.35), 42 + n * 24, 6.2 + n * 2.2, tone);
    }
  }

  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy, true);
}

/**
 * 10d. 迎客松针簇枝叶贴图（Alpha-Tested 深沉松针团簇）
 */
function buildPineNeedleCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.clearRect(0, 0, size, size);

  const tufts: Array<[number, number, number]> = [
    [128, 175, 44],
    [82, 138, 38],
    [172, 136, 38],
    [118, 102, 42],
    [152, 92, 34],
  ];

  tufts.forEach(([cx, cy, r], ti) => {
    for (let i = 0; i < 34; i++) {
      const a = -Math.PI + (i / 33) * Math.PI * 1.15 + (hash2(ti, i, 701) - 0.5) * 0.2;
      const len = r * (0.68 + hash2(i, ti, 719) * 0.45);
      const shade = hash2(ti + 2, i, 733);
      ctx.strokeStyle = shade > 0.65 ? "#385233" : shade > 0.3 ? "#2b4227" : "#1e311c";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    }
  });

  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy, true);
}

/**
 * 11. 古刹漆金匾额贴图
 */
function buildPlaqueTexture(
  maxAnisotropy: number,
  inscription = "禅 林 古 刹",
) {
  const w = 1024;
  const h = 320;
  const [canvas, ctx] = createCanvas(w, h);

  // Dark lacquered board background with subtle grain
  ctx.fillStyle = "#191512";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) {
    const n = hash2(1, y, 71);
    ctx.fillStyle = `rgba(48, 34, 24, ${0.12 + n * 0.14})`;
    ctx.fillRect(0, y, w, 2);
  }

  // Outer & inner carved gilt border
  ctx.strokeStyle = "#b58b42";
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = "#6e5123";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Corner motif brackets
  for (const [cx, cy] of [
    [46, 46],
    [w - 46, 46],
    [46, h - 46],
    [w - 46, h - 46],
  ]) {
    ctx.fillStyle = "#c89c4d";
    ctx.fillRect(cx - 8, cy - 8, 16, 16);
  }

  // Traditional calligraphy inscription
  ctx.fillStyle = "#d9af5f";
  ctx.font = 'bold 138px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.fillText(inscription, w * 0.5, h * 0.52);

  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy, true);
}

/**
 * 12. 茜纱窗格透光桑皮纸贴图
 */
function buildWindowPaperTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const fib = fbmPeriodic(x / size, y / size, 20, 3, 1213);
      const fine = hash2(x, y, 1237);
      const val = 198 + (fib - 0.5) * 26 + (fine - 0.5) * 14;
      img.data[idx] = clampByte(val + 14);
      img.data[idx + 1] = clampByte(val + 2);
      img.data[idx + 2] = clampByte(val - 22);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, 1, 1, true, maxAnisotropy);
}

/**
 * 13. 外围天然土石落叶地基贴图
 */
function buildOuterEarthPbrMaps(maxAnisotropy: number) {
  const size = 512;
  const [albedoCanvas, actx] = createCanvas(size);
  const [roughCanvas, rctx] = createCanvas(size);
  const albedoImg = actx.createImageData(size, size);
  const roughImg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const m1 = fbmPeriodic(u, v, 8, 4, 1301);
      const m2 = fbmPeriodic(u, v, 32, 3, 1327);
      height[idx] = m1 * 0.65 + m2 * 0.35;

      const moss = Math.max(0, m1 - 0.48) * 1.7;
      const r = 74 + (m2 - 0.5) * 24 - moss * 14;
      const g = 69 + (m2 - 0.5) * 20 + moss * 14;
      const b = 52 + (m2 - 0.5) * 16 - moss * 8;

      albedoImg.data[pIdx] = clampByte(r);
      albedoImg.data[pIdx + 1] = clampByte(g);
      albedoImg.data[pIdx + 2] = clampByte(b);
      albedoImg.data[pIdx + 3] = 255;

      roughImg.data[pIdx] = roughImg.data[pIdx + 1] = roughImg.data[pIdx + 2] = 242;
      roughImg.data[pIdx + 3] = 255;
    }
  }
  actx.putImageData(albedoImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(height, size, 1.8, true);

  return {
    map: finalizeTexture(albedoCanvas, 12, 12, true, maxAnisotropy),
    normalMap: finalizeTexture(normalCanvas, 12, 12, false, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, 12, 12, false, maxAnisotropy),
  };
}

/**
 * 14. 建筑与古树接地软环境遮蔽渐变贴图
 */
function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = createCanvas(size);
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, "rgba(18, 16, 14, 0.55)");
  grad.addColorStop(0.55, "rgba(20, 18, 15, 0.25)");
  grad.addColorStop(1, "rgba(20, 18, 15, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 创建 V5.1 高精度多通道 PBR 物理材质池（全部程序化生成：Albedo + Normal + Roughness）
 */
export function createAiTempleMaterialPool(
  maxAnisotropy: number,
): AiTempleMaterialPool {
  const bluestoneMaps = buildFlagstonePbrMaps({
    size: 1024,
    cols: 5,
    rows: 8,
    gapPx: 5,
    mossAmount: 0.72,
    warmPalette: false,
    repeat: 1,
    normalStrength: 2.6,
    maxAnisotropy,
    seedOffset: 17,
  });

  const walkwayMaps = buildFlagstonePbrMaps({
    size: 1024,
    cols: 3,
    rows: 6,
    gapPx: 3.5,
    mossAmount: 0.28,
    warmPalette: true,
    repeat: 1,
    normalStrength: 2.2,
    maxAnisotropy,
    seedOffset: 97,
  });

  const graniteMaps = buildGranitePbrMaps(maxAnisotropy);
  const stairStoneMaps = buildStairTreadStonePbrMaps(maxAnisotropy);
  const interiorFloorMaps = buildInteriorGoldBrickPbrMaps(maxAnisotropy);
  const brickMaps = buildBrickBasePbrMaps(maxAnisotropy);
  const timberCrimsonMaps = buildTimberPbrMaps({ isCrimson: true, maxAnisotropy });
  const timberDarkMaps = buildTimberPbrMaps({ isCrimson: false, maxAnisotropy });
  const plasterMaps = buildPlasterPbrMaps(maxAnisotropy);
  const roofMaps = buildRoofTilePbrMaps(maxAnisotropy);
  const bronzeMaps = buildBronzePbrMaps(maxAnisotropy);
  const barkMaps = buildCypressBarkPbrMaps(maxAnisotropy);
  const foliageTex = buildCypressFoliageCardTexture(maxAnisotropy);
  const grassTex = buildGrassTuftTexture(maxAnisotropy);
  const plaqueTex = buildPlaqueTexture(maxAnisotropy, "禅 林 古 刹");
  const mainHallPlaqueTex = buildPlaqueTexture(maxAnisotropy, "大 雄 宝 殿");
  const guanyinPlaqueTex = buildPlaqueTexture(maxAnisotropy, "观 音 宝 殿");
  const paperTex = buildWindowPaperTexture(maxAnisotropy);
  const outerEarthMaps = buildOuterEarthPbrMaps(maxAnisotropy);
  const bambooCulmTex = buildBambooCulmTexture(maxAnisotropy);
  const bambooLeafTex = buildBambooLeafCardTexture(maxAnisotropy);
  const pineNeedleTex = buildPineNeedleCardTexture(maxAnisotropy);
  const contactTex = buildContactShadowTexture();

  const bluestone = new THREE.MeshStandardMaterial({
    name: "mat_bluestone",
    color: 0xffffff,
    map: bluestoneMaps.map,
    normalMap: bluestoneMaps.normalMap,
    normalScale: new THREE.Vector2(1.08, 1.08),
    roughnessMap: bluestoneMaps.roughnessMap,
    aoMap: bluestoneMaps.aoMap,
    aoMapIntensity: 0.65,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.68,
  });

  const walkwayStone = new THREE.MeshStandardMaterial({
    name: "mat_walkway_stone",
    color: 0xffffff,
    map: walkwayMaps.map,
    normalMap: walkwayMaps.normalMap,
    normalScale: new THREE.Vector2(0.98, 0.98),
    roughnessMap: walkwayMaps.roughnessMap,
    aoMap: walkwayMaps.aoMap,
    aoMapIntensity: 0.6,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.74,
  });

  const granite = new THREE.MeshStandardMaterial({
    name: "mat_stone_granite",
    color: 0xffffff,
    map: graniteMaps.map,
    normalMap: graniteMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: graniteMaps.roughnessMap,
    aoMap: graniteMaps.aoMap,
    aoMapIntensity: 0.55,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.68,
  });

  const stairStone = new THREE.MeshStandardMaterial({
    name: "mat_stair_tread_stone",
    color: 0xffffff,
    map: stairStoneMaps.map,
    normalMap: stairStoneMaps.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: stairStoneMaps.roughnessMap,
    aoMap: stairStoneMaps.aoMap,
    aoMapIntensity: 0.6,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.64,
  });

  const interiorFloor = new THREE.MeshStandardMaterial({
    name: "mat_interior_gold_brick",
    color: 0xffffff,
    map: interiorFloorMaps.map,
    normalMap: interiorFloorMaps.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: interiorFloorMaps.roughnessMap,
    aoMap: interiorFloorMaps.aoMap,
    aoMapIntensity: 0.62,
    roughness: 0.92,
    metalness: 0.06,
    envMapIntensity: 0.92,
  });

  const brickBase = new THREE.MeshStandardMaterial({
    name: "mat_brick_base",
    color: 0xffffff,
    map: brickMaps.map,
    normalMap: brickMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: brickMaps.roughnessMap,
    aoMap: brickMaps.aoMap,
    aoMapIntensity: 0.72,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.58,
  });

  const timberCrimson = new THREE.MeshStandardMaterial({
    name: "mat_timber_crimson",
    color: 0xffffff,
    map: timberCrimsonMaps.map,
    normalMap: timberCrimsonMaps.normalMap,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: timberCrimsonMaps.roughnessMap,
    aoMap: timberCrimsonMaps.aoMap,
    aoMapIntensity: 0.62,
    roughness: 0.92,
    metalness: 0.05,
    envMapIntensity: 0.78,
  });

  const timberDark = new THREE.MeshStandardMaterial({
    name: "mat_timber_dark",
    color: 0xffffff,
    map: timberDarkMaps.map,
    normalMap: timberDarkMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: timberDarkMaps.roughnessMap,
    aoMap: timberDarkMaps.aoMap,
    aoMapIntensity: 0.68,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.68,
  });

  const plasterOchre = new THREE.MeshStandardMaterial({
    name: "mat_plaster_ochre",
    color: 0xffffff,
    map: plasterMaps.map,
    normalMap: plasterMaps.normalMap,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughnessMap: plasterMaps.roughnessMap,
    aoMap: plasterMaps.aoMap,
    aoMapIntensity: 0.52,
    roughness: 1.0,
    metalness: 0.01,
    envMapIntensity: 0.55,
  });

  const roofTileGrey = new THREE.MeshStandardMaterial({
    name: "mat_roof_tile_grey",
    color: 0xffffff,
    map: roofMaps.map,
    normalMap: roofMaps.normalMap,
    normalScale: new THREE.Vector2(1.22, 1.22),
    roughnessMap: roofMaps.roughnessMap,
    aoMap: roofMaps.aoMap,
    aoMapIntensity: 0.75,
    roughness: 0.94,
    metalness: 0.09,
    envMapIntensity: 0.85,
  });

  const ridgeTrim = new THREE.MeshStandardMaterial({
    name: "mat_ridge_trim",
    color: 0xd0d4da,
    map: roofMaps.map,
    normalMap: roofMaps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: roofMaps.roughnessMap,
    aoMap: roofMaps.aoMap,
    aoMapIntensity: 0.65,
    roughness: 0.86,
    metalness: 0.11,
    envMapIntensity: 0.82,
  });

  const bronze = new THREE.MeshStandardMaterial({
    name: "mat_bronze",
    color: 0xffffff,
    map: bronzeMaps.map,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughnessMap: bronzeMaps.roughnessMap,
    aoMap: bronzeMaps.aoMap,
    aoMapIntensity: 0.6,
    roughness: 1.0,
    metalness: 0.82,
    envMapIntensity: 1.08,
  });

  const gildedGold = new THREE.MeshStandardMaterial({
    name: "mat_gilded_gold",
    color: 0xc9a04c,
    normalMap: bronzeMaps.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.3,
    metalness: 0.88,
    envMapIntensity: 1.15,
  });

  const lanternGlow = new THREE.MeshStandardMaterial({
    name: "mat_lantern_warm",
    color: 0xffe2ab,
    emissive: 0xdf8f32,
    emissiveIntensity: 1.25,
    roughness: 0.42,
    metalness: 0.0,
  });

  const windowPaper = new THREE.MeshStandardMaterial({
    name: "mat_window_paper",
    color: 0xffffff,
    map: paperTex,
    emissive: 0x6b4c26,
    emissiveIntensity: 0.22,
    roughness: 0.88,
    metalness: 0.0,
  });

  const plaqueFace = new THREE.MeshStandardMaterial({
    name: "mat_plaque_face",
    color: 0xffffff,
    map: plaqueTex,
    roughness: 0.45,
    metalness: 0.28,
    envMapIntensity: 0.9,
  });

  const mainHallPlaqueFace = new THREE.MeshStandardMaterial({
    name: "mat_main_hall_plaque_face",
    color: 0xffffff,
    map: mainHallPlaqueTex,
    roughness: 0.45,
    metalness: 0.28,
    envMapIntensity: 0.9,
  });

  const guanyinPlaqueFace = new THREE.MeshStandardMaterial({
    name: "mat_guanyin_hall_plaque_face",
    color: 0xffffff,
    map: guanyinPlaqueTex,
    roughness: 0.45,
    metalness: 0.28,
    envMapIntensity: 0.9,
  });

  const outerGround = new THREE.MeshStandardMaterial({
    name: "mat_outer_earth",
    color: 0xffffff,
    map: outerEarthMaps.map,
    normalMap: outerEarthMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: outerEarthMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  const distantMountain = new THREE.MeshStandardMaterial({
    name: "mat_distant_mountain",
    color: 0x5c6a71,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.3,
  });

  const cypressBark = new THREE.MeshStandardMaterial({
    name: "mat_cypress_bark",
    color: 0xffffff,
    map: barkMaps.map,
    normalMap: barkMaps.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: barkMaps.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.5,
  });

  const cypressFoliageCard = new THREE.MeshStandardMaterial({
    name: "mat_cypress_foliage_cards",
    color: 0xffffff,
    map: foliageTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.55,
  });

  const courtyardGrassCard = new THREE.MeshStandardMaterial({
    name: "mat_courtyard_grass_cards",
    color: 0xffffff,
    map: grassTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.45,
  });

  const bambooCulm = new THREE.MeshStandardMaterial({
    name: "mat_bamboo_culm",
    color: 0xffffff,
    map: bambooCulmTex,
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.6,
  });

  const bambooLeafCard = new THREE.MeshStandardMaterial({
    name: "mat_bamboo_leaf_cards",
    color: 0xffffff,
    map: bambooLeafTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.5,
  });

  const pineNeedleCard = new THREE.MeshStandardMaterial({
    name: "mat_pine_needle_cards",
    color: 0xffffff,
    map: pineNeedleTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.5,
  });

  const planterSoil = new THREE.MeshStandardMaterial({
    name: "mat_planter_soil",
    color: 0x4b4236,
    map: outerEarthMaps.map,
    normalMap: outerEarthMaps.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  const lanternSilk = new THREE.MeshStandardMaterial({
    name: "mat_lantern_silk",
    color: 0xe6c894,
    emissive: 0xc2772a,
    emissiveIntensity: 0.55,
    roughness: 0.65,
    metalness: 0.0,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    name: "mat_contact_shadow",
    map: contactTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const textures = [
    bluestoneMaps.map,
    bluestoneMaps.normalMap,
    bluestoneMaps.roughnessMap,
    bluestoneMaps.aoMap,
    walkwayMaps.map,
    walkwayMaps.normalMap,
    walkwayMaps.roughnessMap,
    walkwayMaps.aoMap,
    graniteMaps.map,
    graniteMaps.normalMap,
    graniteMaps.roughnessMap,
    graniteMaps.aoMap,
    stairStoneMaps.map,
    stairStoneMaps.normalMap,
    stairStoneMaps.roughnessMap,
    stairStoneMaps.aoMap,
    interiorFloorMaps.map,
    interiorFloorMaps.normalMap,
    interiorFloorMaps.roughnessMap,
    interiorFloorMaps.aoMap,
    brickMaps.map,
    brickMaps.normalMap,
    brickMaps.roughnessMap,
    brickMaps.aoMap,
    timberCrimsonMaps.map,
    timberCrimsonMaps.normalMap,
    timberCrimsonMaps.roughnessMap,
    timberCrimsonMaps.aoMap,
    timberDarkMaps.map,
    timberDarkMaps.normalMap,
    timberDarkMaps.roughnessMap,
    timberDarkMaps.aoMap,
    plasterMaps.map,
    plasterMaps.normalMap,
    plasterMaps.roughnessMap,
    plasterMaps.aoMap,
    roofMaps.map,
    roofMaps.normalMap,
    roofMaps.roughnessMap,
    roofMaps.aoMap,
    bronzeMaps.map,
    bronzeMaps.normalMap,
    bronzeMaps.roughnessMap,
    bronzeMaps.aoMap,
    barkMaps.map,
    barkMaps.normalMap,
    barkMaps.roughnessMap,
    foliageTex,
    grassTex,
    plaqueTex,
    mainHallPlaqueTex,
    guanyinPlaqueTex,
    paperTex,
    outerEarthMaps.map,
    outerEarthMaps.normalMap,
    outerEarthMaps.roughnessMap,
    bambooCulmTex,
    bambooLeafTex,
    pineNeedleTex,
    contactTex,
  ];

  const materials = [
    bluestone,
    walkwayStone,
    granite,
    stairStone,
    interiorFloor,
    brickBase,
    timberCrimson,
    timberDark,
    plasterOchre,
    roofTileGrey,
    ridgeTrim,
    bronze,
    gildedGold,
    lanternGlow,
    windowPaper,
    plaqueFace,
    mainHallPlaqueFace,
    guanyinPlaqueFace,
    outerGround,
    distantMountain,
    cypressBark,
    cypressFoliageCard,
    courtyardGrassCard,
    bambooCulm,
    bambooLeafCard,
    pineNeedleCard,
    planterSoil,
    lanternSilk,
    contactShadow,
  ];

  return {
    bluestone,
    walkwayStone,
    granite,
    stairStone,
    interiorFloor,
    brickBase,
    timberCrimson,
    timberDark,
    plasterOchre,
    roofTileGrey,
    ridgeTrim,
    bronze,
    gildedGold,
    lanternGlow,
    windowPaper,
    plaqueFace,
    mainHallPlaqueFace,
    guanyinPlaqueFace,
    outerGround,
    distantMountain,
    cypressBark,
    cypressFoliageCard,
    courtyardGrassCard,
    bambooCulm,
    bambooLeafCard,
    pineNeedleCard,
    planterSoil,
    lanternSilk,
    contactShadow,
    textures,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}

/**
 * 将加载的 GLB 模块内部按材质名统一映射至多通道 PBR 材质池
 */
export function bindSharedMaterialsToGlb(
  root: THREE.Object3D,
  pool: AiTempleMaterialPool,
  castShadow: boolean,
) {
  const mapByName: Record<string, THREE.Material> = {
    mat_bluestone: pool.bluestone,
    mat_walkway_stone: pool.walkwayStone,
    mat_stone_granite: pool.granite,
    mat_stone_granite_trim: pool.granite,
    mat_stair_tread_stone: pool.stairStone,
    mat_interior_gold_brick: pool.interiorFloor,
    mat_brick_base: pool.brickBase,
    mat_timber_crimson: pool.timberCrimson,
    mat_timber_dark: pool.timberDark,
    mat_plaster_ochre: pool.plasterOchre,
    mat_roof_tile_grey: pool.roofTileGrey,
    mat_ridge_trim: pool.ridgeTrim,
    mat_bronze: pool.bronze,
    mat_gilded_gold: pool.gildedGold,
    mat_lantern_warm: pool.lanternGlow,
    mat_window_paper: pool.windowPaper,
    mat_plaque_face: pool.plaqueFace,
    mat_main_hall_plaque_face: pool.mainHallPlaqueFace,
    mat_guanyin_hall_plaque_face: pool.guanyinPlaqueFace,
    mat_cypress_bark: pool.cypressBark,
    mat_cypress_foliage_cards: pool.cypressFoliageCard,
    mat_cypress_foliage_deep: pool.cypressFoliageCard,
    mat_cypress_foliage_mid: pool.cypressFoliageCard,
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;

    // Ensure uv1 exists whenever uv exists so height-derived aoMap (channel=1) samples cleanly
    if (mesh.geometry && mesh.geometry.attributes.uv && !mesh.geometry.attributes.uv1) {
      const uvAttr = mesh.geometry.attributes.uv;
      mesh.geometry.setAttribute(
        "uv1",
        new THREE.BufferAttribute(new Float32Array(uvAttr.array as ArrayLike<number>), 2),
      );
    }

    const curMat = mesh.material;
    if (Array.isArray(curMat)) {
      mesh.material = curMat.map((m) => mapByName[m.name] ?? m);
    } else if (curMat && mapByName[curMat.name]) {
      const replacement = mapByName[curMat.name];
      if (replacement !== curMat) {
        curMat.dispose();
        mesh.material = replacement;
      }
      // Foliage cards don't cast blocky shadow quads, or keep alphaTest shadow via customDepthMaterial if needed;
      // keeping foliage castShadow=castShadow works nicely because alphaTest cuts out shadows only if customDepthMaterial exists;
      // to prevent square card shadows, disable castShadow on alphaTest foliage cards while trunk casts true shadow!
      if (replacement === pool.cypressFoliageCard) {
        mesh.castShadow = false;
      }
    } else if (curMat && (curMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const std = curMat as THREE.MeshStandardMaterial;
      std.envMapIntensity = 0.85;
    }
  });
}
