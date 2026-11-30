import * as THREE from "three";
import shanmenCrimsonTimberUrl from "@/assets/images/shanmen_crimson_timber_1795984083173.jpg";
import shanmenDarkTimberUrl from "@/assets/images/shanmen_dark_timber_1795984084773.jpg";
import shanmenGreyTilesUrl from "@/assets/images/shanmen_grey_tiles_1795984084796.jpg";
import shanmenOchrePlasterUrl from "@/assets/images/shanmen_ochre_plaster_1795984085191.jpg";
import shanmenQingBrickUrl from "@/assets/images/shanmen_qing_brick_1795984085721.jpg";
import shanmenGraniteStoneUrl from "@/assets/images/shanmen_granite_stone_1795984085729.jpg";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";

export type ShanmenSkinMode = "ai-photo" | "procedural";

export type ShanmenAiSkinTextureInfo = {
  materialKey: string;
  label: string;
  albedoResolution: string;
  pbrMapsResolution: string;
  channels: string[];
  sourceAsset: string;
};

export type ShanmenAiSkinPool = {
  bluestone: THREE.MeshStandardMaterial;
  granite: THREE.MeshStandardMaterial;
  graniteTrim: THREE.MeshStandardMaterial;
  brickBase: THREE.MeshStandardMaterial;
  timberCrimson: THREE.MeshStandardMaterial;
  timberDark: THREE.MeshStandardMaterial;
  plasterOchre: THREE.MeshStandardMaterial;
  roofTileGrey: THREE.MeshStandardMaterial;
  ridgeTrim: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  gildedGold: THREE.MeshStandardMaterial;
  windowPaper: THREE.MeshStandardMaterial;
  plaqueFace: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  textureInfos: ShanmenAiSkinTextureInfo[];
  estimatedVramMb: number;
  dispose: () => void;
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("2D canvas context unavailable for AI Shanmen PBR processing");
  }
  return [canvas, ctx];
}

function loadHtmlImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("纹理加载已取消"));
      return;
    }
    const img = new Image();
    img.decoding = "async";
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(new Error("纹理加载已取消"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    img.onload = () => {
      cleanup();
      resolve(img);
    };
    img.onerror = () => {
      cleanup();
      reject(new Error(`加载山门实景纹理失败: ${url}`));
    };
    img.src = url;
  });
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  aoChannel = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(16, maxAnisotropy));
  if (!isColor && aoChannel !== 0) {
    tex.channel = aoChannel;
  }
  tex.needsUpdate = true;
  return tex;
}

type DeriveOptions = {
  albedoSize: number;
  detailSize: number;
  maxAnisotropy: number;
  normalStrength: number;
  roughMin: number;
  roughMax: number;
  invertRoughnessFromHeight?: boolean;
  aoStrength: number;
  flattenHorizontalVignette?: boolean;
  albedoGain?: number;
  albedoLift?: number;
  cropRegion?: { sx: number; sy: number; sw: number; sh: number; mirrorBlend?: boolean };
  desaturateTint?: [number, number, number, number]; // r, g, b, mixAmt
};

/**
 * 从 AI 生成实景摄影平面图自动派生对齐的 4 通道 PBR 贴图：
 * 1. Albedo (SRGBColorSpace, 去暗角与高光压缩)
 * 2. Normal Map (NoColorSpace, 周期 Wrapping 3x3 Sobel)
 * 3. Roughness Map (NoColorSpace, 物理标定粗糙度区间)
 * 4. AO Map (NoColorSpace, TEXCOORD_1 / uv1 缝隙环境光遮蔽)
 */
function deriveAlignedPbrFromImage(
  img: HTMLImageElement,
  opts: DeriveOptions,
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
} {
  const aSize = opts.albedoSize;
  const dSize = opts.detailSize;

  const [albedoCanvas, actx] = createCanvas(aSize);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  if (opts.cropRegion) {
    const { sx, sy, sw, sh, mirrorBlend } = opts.cropRegion;
    if (mirrorBlend) {
      // Draw a seamless 2x2 mirrored tile from a clean stone patch to avoid block mortar lines
      const half = aSize / 2;
      actx.save();
      actx.drawImage(img, sx * srcW, sy * srcH, sw * srcW, sh * srcH, 0, 0, half, half);
      actx.translate(aSize, 0);
      actx.scale(-1, 1);
      actx.drawImage(img, sx * srcW, sy * srcH, sw * srcW, sh * srcH, 0, 0, half, half);
      actx.restore();
      actx.save();
      actx.translate(0, aSize);
      actx.scale(1, -1);
      actx.drawImage(albedoCanvas, 0, 0, aSize, half, 0, 0, aSize, half);
      actx.restore();
    } else {
      actx.drawImage(
        img,
        sx * srcW,
        sy * srcH,
        sw * srcW,
        sh * srcH,
        0,
        0,
        aSize,
        aSize,
      );
    }
  } else {
    actx.drawImage(img, 0, 0, aSize, aSize);
  }

  const albedoImg = actx.getImageData(0, 0, aSize, aSize);
  const aData = albedoImg.data;

  // Optional horizontal de-lighting pass (removes cylindrical column darkening near left/right borders)
  if (opts.flattenHorizontalVignette) {
    const colMean = new Float32Array(aSize);
    let globalMean = 0;
    for (let x = 0; x < aSize; x++) {
      let sum = 0;
      for (let y = 0; y < aSize; y++) {
        const idx = (y * aSize + x) * 4;
        sum += (0.299 * aData[idx] + 0.587 * aData[idx + 1] + 0.114 * aData[idx + 2]) / 255;
      }
      colMean[x] = sum / aSize;
      globalMean += colMean[x];
    }
    globalMean /= aSize;
    // Smooth column gains over a 25px window so wood grain stays crisp while shading flattens
    const smoothedGain = new Float32Array(aSize);
    const radius = Math.max(4, Math.round(aSize * 0.03));
    for (let x = 0; x < aSize; x++) {
      let acc = 0;
      let cnt = 0;
      for (let k = -radius; k <= radius; k++) {
        const kx = Math.min(aSize - 1, Math.max(0, x + k));
        acc += colMean[kx];
        cnt++;
      }
      const localAvg = Math.max(0.08, acc / cnt);
      smoothedGain[x] = Math.min(1.55, Math.max(0.75, globalMean / localAvg));
    }
    for (let y = 0; y < aSize; y++) {
      for (let x = 0; x < aSize; x++) {
        const g = smoothedGain[x];
        const idx = (y * aSize + x) * 4;
        aData[idx] = clampByte(aData[idx] * g);
        aData[idx + 1] = clampByte(aData[idx + 1] * g);
        aData[idx + 2] = clampByte(aData[idx + 2] * g);
      }
    }
  }

  // Optional subtle albedo lift/tint calibration (prevents clipped highlights or overly dark crevices)
  const gain = opts.albedoGain ?? 1.0;
  const lift = opts.albedoLift ?? 0.0;
  const tint = opts.desaturateTint;
  if (gain !== 1.0 || lift !== 0.0 || tint) {
    for (let i = 0; i < aData.length; i += 4) {
      let r = aData[i] * gain + lift * 255;
      let g = aData[i + 1] * gain + lift * 255;
      let b = aData[i + 2] * gain + lift * 255;
      if (tint) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const t = tint[3];
        const tr = (lum * tint[0]) / 128;
        const tg = (lum * tint[1]) / 128;
        const tb = (lum * tint[2]) / 128;
        r = r * (1 - t) + tr * t;
        g = g * (1 - t) + tg * t;
        b = b * (1 - t) + tb * t;
      }
      aData[i] = clampByte(r);
      aData[i + 1] = clampByte(g);
      aData[i + 2] = clampByte(b);
    }
  }
  actx.putImageData(albedoImg, 0, 0);

  // Sample down/exact to detailSize for Normal, Roughness & AO maps
  const [detailSrcCanvas, dsctx] = createCanvas(dSize);
  dsctx.drawImage(albedoCanvas, 0, 0, dSize, dSize);
  const dPixels = dsctx.getImageData(0, 0, dSize, dSize).data;

  const lumField = new Float32Array(dSize * dSize);
  let lumMin = 1;
  let lumMax = 0;
  for (let i = 0; i < dSize * dSize; i++) {
    const p = i * 4;
    const l = (0.299 * dPixels[p] + 0.587 * dPixels[p + 1] + 0.114 * dPixels[p + 2]) / 255;
    lumField[i] = l;
    if (l < lumMin) lumMin = l;
    if (l > lumMax) lumMax = l;
  }
  const lumSpan = Math.max(0.08, lumMax - lumMin);

  const [normCanvas, nctx] = createCanvas(dSize);
  const [roughCanvas, rctx] = createCanvas(dSize);
  const [aoCanvas, aoctx] = createCanvas(dSize);
  const normImg = nctx.createImageData(dSize, dSize);
  const roughImg = rctx.createImageData(dSize, dSize);
  const aoImg = aoctx.createImageData(dSize, dSize);
  const nData = normImg.data;
  const rData = roughImg.data;
  const aoData = aoImg.data;

  for (let y = 0; y < dSize; y++) {
    const ym = (y - 1 + dSize) % dSize;
    const yp = (y + 1) % dSize;
    for (let x = 0; x < dSize; x++) {
      const xm = (x - 1 + dSize) % dSize;
      const xp = (x + 1) % dSize;
      const idx = y * dSize + x;
      const p = idx * 4;

      const tl = lumField[ym * dSize + xm];
      const tc = lumField[ym * dSize + x];
      const tr = lumField[ym * dSize + xp];
      const ml = lumField[y * dSize + xm];
      const mr = lumField[y * dSize + xp];
      const bl = lumField[yp * dSize + xm];
      const bc = lumField[yp * dSize + x];
      const br = lumField[yp * dSize + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * opts.normalStrength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * opts.normalStrength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      nData[p] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      nData[p + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      nData[p + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      nData[p + 3] = 255;

      // Normalized relative height [0..1]
      const relH = clamp01((lumField[idx] - lumMin) / lumSpan);
      const roughT = opts.invertRoughnessFromHeight ? relH : 1 - relH;
      const roughVal = opts.roughMin + roughT * (opts.roughMax - opts.roughMin);
      const rByte = clampByte(roughVal * 255);
      rData[p] = rByte;
      rData[p + 1] = rByte;
      rData[p + 2] = rByte;
      rData[p + 3] = 255;

      // Cavity AO softly attenuates darker seams/grooves/cracks
      const aoVal = clamp01(1.0 - (1.0 - relH) * opts.aoStrength);
      const aoByte = clampByte(aoVal * 255);
      aoData[p] = aoByte;
      aoData[p + 1] = aoByte;
      aoData[p + 2] = aoByte;
      aoData[p + 3] = 255;
    }
  }

  nctx.putImageData(normImg, 0, 0);
  rctx.putImageData(roughImg, 0, 0);
  aoctx.putImageData(aoImg, 0, 0);

  return {
    map: finalizeTexture(albedoCanvas, true, opts.maxAnisotropy, 0),
    normalMap: finalizeTexture(normCanvas, false, opts.maxAnisotropy, 0),
    roughnessMap: finalizeTexture(roughCanvas, false, opts.maxAnisotropy, 0),
    aoMap: finalizeTexture(aoCanvas, false, opts.maxAnisotropy, 1),
  };
}

/**
 * 异步构建山门 AI 实景皮肤 PBR 材质池（基于 generate_image 真实摄影质感贴图 + 4通道对齐派生）
 */
export async function createShanmenAiSkinPool({
  basePool,
  maxAnisotropy,
  signal,
}: {
  basePool: AiTempleMaterialPool;
  maxAnisotropy: number;
  signal?: AbortSignal;
}): Promise<ShanmenAiSkinPool> {
  const [
    crimsonImg,
    darkTimberImg,
    greyTileImg,
    ochrePlasterImg,
    qingBrickImg,
    graniteImg,
  ] = await Promise.all([
    loadHtmlImage(shanmenCrimsonTimberUrl, signal),
    loadHtmlImage(shanmenDarkTimberUrl, signal),
    loadHtmlImage(shanmenGreyTilesUrl, signal),
    loadHtmlImage(shanmenOchrePlasterUrl, signal),
    loadHtmlImage(shanmenQingBrickUrl, signal),
    loadHtmlImage(shanmenGraniteStoneUrl, signal),
  ]);

  if (signal?.aborted) {
    throw new Error("山门 AI 实景皮肤加载已取消");
  }

  const crimsonMaps = deriveAlignedPbrFromImage(crimsonImg, {
    albedoSize: 1024,
    detailSize: 512,
    maxAnisotropy,
    normalStrength: 0.95,
    roughMin: 0.48,
    roughMax: 0.84,
    aoStrength: 0.36,
    flattenHorizontalVignette: true,
    albedoGain: 1.04,
    albedoLift: 0.015,
  });

  const darkTimberMaps = deriveAlignedPbrFromImage(darkTimberImg, {
    albedoSize: 1024,
    detailSize: 512,
    maxAnisotropy,
    normalStrength: 1.05,
    roughMin: 0.62,
    roughMax: 0.88,
    aoStrength: 0.38,
    albedoGain: 1.18,
    albedoLift: 0.025,
  });

  const roofTileMaps = deriveAlignedPbrFromImage(greyTileImg, {
    albedoSize: 1024,
    detailSize: 768,
    maxAnisotropy,
    normalStrength: 1.35,
    roughMin: 0.56,
    roughMax: 0.86,
    aoStrength: 0.44,
    albedoGain: 1.05,
    albedoLift: 0.02,
  });

  const plasterMaps = deriveAlignedPbrFromImage(ochrePlasterImg, {
    albedoSize: 1024,
    detailSize: 512,
    maxAnisotropy,
    normalStrength: 0.72,
    roughMin: 0.84,
    roughMax: 0.96,
    aoStrength: 0.25,
    albedoGain: 0.96,
    albedoLift: 0.02,
  });

  const brickMaps = deriveAlignedPbrFromImage(qingBrickImg, {
    albedoSize: 1024,
    detailSize: 768,
    maxAnisotropy,
    normalStrength: 1.3,
    roughMin: 0.76,
    roughMax: 0.94,
    invertRoughnessFromHeight: true,
    aoStrength: 0.42,
    albedoGain: 1.04,
    albedoLift: 0.01,
  });

  const graniteMaps = deriveAlignedPbrFromImage(graniteImg, {
    albedoSize: 1024,
    detailSize: 768,
    maxAnisotropy,
    normalStrength: 1.22,
    roughMin: 0.66,
    roughMax: 0.91,
    aoStrength: 0.4,
    albedoGain: 1.02,
    albedoLift: 0.01,
  });

  // Seamless chiseled granite crystal patch (no mortar seams) for round lotus drum plinths & Baogushi
  const graniteTrimMaps = deriveAlignedPbrFromImage(graniteImg, {
    albedoSize: 512,
    detailSize: 512,
    maxAnisotropy,
    normalStrength: 0.92,
    roughMin: 0.62,
    roughMax: 0.84,
    aoStrength: 0.22,
    cropRegion: { sx: 0.39, sy: 0.25, sw: 0.21, sh: 0.22, mirrorBlend: true },
    albedoGain: 1.04,
    albedoLift: 0.02,
  });

  // Fine kiln clay ridge-tile patch derived from the grey brick center grain for Wadang/Dishui/Chiwen
  const ridgeTrimMaps = deriveAlignedPbrFromImage(greyTileImg, {
    albedoSize: 512,
    detailSize: 512,
    maxAnisotropy,
    normalStrength: 0.85,
    roughMin: 0.58,
    roughMax: 0.82,
    aoStrength: 0.28,
    cropRegion: { sx: 0.42, sy: 0.16, sw: 0.09, sh: 0.28, mirrorBlend: true },
    desaturateTint: [132, 138, 144, 0.35],
    albedoGain: 1.08,
    albedoLift: 0.02,
  });

  const timberCrimson = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_timber_crimson",
    color: 0xffffff,
    map: crimsonMaps.map,
    normalMap: crimsonMaps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: crimsonMaps.roughnessMap,
    roughness: 1.0,
    aoMap: crimsonMaps.aoMap,
    aoMapIntensity: 0.68,
    metalness: 0.03,
    envMapIntensity: 0.52,
    vertexColors: true,
  });

  const timberDark = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_timber_dark",
    color: 0xffffff,
    map: darkTimberMaps.map,
    normalMap: darkTimberMaps.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: darkTimberMaps.roughnessMap,
    roughness: 1.0,
    aoMap: darkTimberMaps.aoMap,
    aoMapIntensity: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.44,
    vertexColors: true,
  });

  const roofTileGrey = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_roof_tile_grey",
    color: 0xffffff,
    map: roofTileMaps.map,
    normalMap: roofTileMaps.normalMap,
    normalScale: new THREE.Vector2(1.18, 1.18),
    roughnessMap: roofTileMaps.roughnessMap,
    roughness: 1.0,
    aoMap: roofTileMaps.aoMap,
    aoMapIntensity: 0.75,
    metalness: 0.04,
    envMapIntensity: 0.56,
    vertexColors: true,
  });

  const ridgeTrim = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_ridge_trim",
    color: 0xffffff,
    map: ridgeTrimMaps.map,
    normalMap: ridgeTrimMaps.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: ridgeTrimMaps.roughnessMap,
    roughness: 1.0,
    aoMap: ridgeTrimMaps.aoMap,
    aoMapIntensity: 0.62,
    metalness: 0.05,
    envMapIntensity: 0.55,
    vertexColors: true,
  });

  const plasterOchre = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_plaster_ochre",
    color: 0xffffff,
    map: plasterMaps.map,
    normalMap: plasterMaps.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: plasterMaps.roughnessMap,
    roughness: 1.0,
    aoMap: plasterMaps.aoMap,
    aoMapIntensity: 0.58,
    metalness: 0.0,
    envMapIntensity: 0.36,
    vertexColors: true,
  });

  const brickBase = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_brick_base",
    color: 0xffffff,
    map: brickMaps.map,
    normalMap: brickMaps.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: brickMaps.roughnessMap,
    roughness: 1.0,
    aoMap: brickMaps.aoMap,
    aoMapIntensity: 0.72,
    metalness: 0.01,
    envMapIntensity: 0.4,
    vertexColors: true,
  });

  const granite = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_granite",
    color: 0xffffff,
    map: graniteMaps.map,
    normalMap: graniteMaps.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: graniteMaps.roughnessMap,
    roughness: 1.0,
    aoMap: graniteMaps.aoMap,
    aoMapIntensity: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.46,
    vertexColors: true,
  });

  const graniteTrim = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_granite_trim",
    color: 0xffffff,
    map: graniteTrimMaps.map,
    normalMap: graniteTrimMaps.normalMap,
    normalScale: new THREE.Vector2(0.86, 0.86),
    roughnessMap: graniteTrimMaps.roughnessMap,
    roughness: 1.0,
    aoMap: graniteTrimMaps.aoMap,
    aoMapIntensity: 0.56,
    metalness: 0.02,
    envMapIntensity: 0.48,
    vertexColors: true,
  });

  // Stylobate bluestone floor reuses the chiseled stone photo at calibrated stone-gray tone
  const bluestone = new THREE.MeshStandardMaterial({
    name: "shanmen_ai_bluestone",
    color: 0xe6eaee,
    map: graniteMaps.map,
    normalMap: graniteMaps.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: graniteMaps.roughnessMap,
    roughness: 1.0,
    aoMap: graniteMaps.aoMap,
    aoMapIntensity: 0.65,
    metalness: 0.02,
    envMapIntensity: 0.48,
    vertexColors: true,
  });

  const textures = [
    crimsonMaps.map,
    crimsonMaps.normalMap,
    crimsonMaps.roughnessMap,
    crimsonMaps.aoMap,
    darkTimberMaps.map,
    darkTimberMaps.normalMap,
    darkTimberMaps.roughnessMap,
    darkTimberMaps.aoMap,
    roofTileMaps.map,
    roofTileMaps.normalMap,
    roofTileMaps.roughnessMap,
    roofTileMaps.aoMap,
    ridgeTrimMaps.map,
    ridgeTrimMaps.normalMap,
    ridgeTrimMaps.roughnessMap,
    ridgeTrimMaps.aoMap,
    plasterMaps.map,
    plasterMaps.normalMap,
    plasterMaps.roughnessMap,
    plasterMaps.aoMap,
    brickMaps.map,
    brickMaps.normalMap,
    brickMaps.roughnessMap,
    brickMaps.aoMap,
    graniteMaps.map,
    graniteMaps.normalMap,
    graniteMaps.roughnessMap,
    graniteMaps.aoMap,
    graniteTrimMaps.map,
    graniteTrimMaps.normalMap,
    graniteTrimMaps.roughnessMap,
    graniteTrimMaps.aoMap,
  ];

  const ownMaterials = [
    bluestone,
    granite,
    graniteTrim,
    brickBase,
    timberCrimson,
    timberDark,
    plasterOchre,
    roofTileGrey,
    ridgeTrim,
  ];

  const textureInfos: ShanmenAiSkinTextureInfo[] = [
    {
      materialKey: "timberCrimson",
      label: "红木柱 / 朱漆梁额门心板",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "512×512",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 老朱漆木纹",
    },
    {
      materialKey: "timberDark",
      label: "深色木梁架 / 斗拱 / 门框窗棂",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "512×512",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 老楠木结构木纹",
    },
    {
      materialKey: "roofTileGrey",
      label: "屋顶青灰筒瓦 / 板瓦",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "768×768",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 古建青灰筒瓦",
    },
    {
      materialKey: "ridgeTrim",
      label: "正脊 / 垂脊 / 瓦当滴水 / 螭吻",
      albedoResolution: "512×512",
      pbrMapsResolution: "512×512",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景派生 · 青灰窑烧脊瓦肌理",
    },
    {
      materialKey: "plasterOchre",
      label: "山门夯土抹灰粉墙 / 山花",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "512×512",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 赭石古刹夯土石灰墙",
    },
    {
      materialKey: "brickBase",
      label: "山门青砖下碱墙基",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "768×768",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 古建青砖灰缝砌体",
    },
    {
      materialKey: "granite",
      label: "须弥座条石 / 山门南北石阶",
      albedoResolution: "1024×1024",
      pbrMapsResolution: "768×768",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景纹理 · 手工錾花岗岩青石",
    },
    {
      materialKey: "graniteTrim",
      label: "鼓形柱础 / 雕刻抱鼓石",
      albedoResolution: "512×512",
      pbrMapsResolution: "512×512",
      channels: ["Albedo(sRGB)", "Normal", "Roughness", "AO(uv1)", "VertexAO"],
      sourceAsset: "AI实景派生 · 无缝錾凿花岗岩精料",
    },
  ];

  // Rough RGBA GPU memory estimate (including ~1.33x mipmap chain overhead)
  const totalBytes = textures.reduce((acc, tex) => {
    const imgEl = tex.image as HTMLCanvasElement | undefined;
    const w = imgEl?.width ?? 512;
    const h = imgEl?.height ?? 512;
    return acc + w * h * 4 * 1.33;
  }, 0);

  return {
    bluestone,
    granite,
    graniteTrim,
    brickBase,
    timberCrimson,
    timberDark,
    plasterOchre,
    roofTileGrey,
    ridgeTrim,
    bronze: basePool.bronze,
    gildedGold: basePool.gildedGold,
    windowPaper: basePool.windowPaper,
    plaqueFace: basePool.plaqueFace,
    textures,
    textureInfos,
    estimatedVramMb: Number((totalBytes / (1024 * 1024)).toFixed(1)),
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of ownMaterials) mat.dispose();
    },
  };
}

function ensureGeometrySupportsSkin(geometry: THREE.BufferGeometry | undefined) {
  if (!geometry) return;
  const pos = geometry.attributes.position;
  if (!pos) return;
  if (!geometry.attributes.uv1 && geometry.attributes.uv) {
    geometry.setAttribute(
      "uv1",
      new THREE.BufferAttribute(new Float32Array(geometry.attributes.uv.array), 2),
    );
  }
  if (!geometry.attributes.color) {
    const colors = new Float32Array(pos.count * 3);
    colors.fill(0.96);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
}

/**
 * 将山门 AI 实景 PBR 材质池或原始程序化基准材质池绑定到山门插槽根节点与山门南北石阶
 */
export function applyShanmenSkinToObjects({
  shanmenRoot,
  shanmenStepMeshes,
  mode,
  aiSkinPool,
  basePool,
  castShadow,
}: {
  shanmenRoot: THREE.Object3D | null;
  shanmenStepMeshes: THREE.Object3D[];
  mode: ShanmenSkinMode;
  aiSkinPool: ShanmenAiSkinPool | null;
  basePool: AiTempleMaterialPool;
  castShadow: boolean;
}) {
  const activeAi = mode === "ai-photo" && aiSkinPool !== null;
  const mapByMatName: Record<string, THREE.Material> = activeAi
    ? {
        mat_bluestone: aiSkinPool.bluestone,
        mat_stone_granite: aiSkinPool.granite,
        mat_stone_granite_trim: aiSkinPool.graniteTrim,
        mat_brick_base: aiSkinPool.brickBase,
        mat_timber_crimson: aiSkinPool.timberCrimson,
        mat_timber_dark: aiSkinPool.timberDark,
        mat_plaster_ochre: aiSkinPool.plasterOchre,
        mat_roof_tile_grey: aiSkinPool.roofTileGrey,
        mat_ridge_trim: aiSkinPool.ridgeTrim,
        mat_bronze: aiSkinPool.bronze,
        mat_gilded_gold: aiSkinPool.gildedGold,
        mat_window_paper: aiSkinPool.windowPaper,
        mat_plaque_face: aiSkinPool.plaqueFace,
      }
    : {
        mat_bluestone: basePool.bluestone,
        mat_stone_granite: basePool.granite,
        mat_stone_granite_trim: basePool.granite,
        mat_brick_base: basePool.brickBase,
        mat_timber_crimson: basePool.timberCrimson,
        mat_timber_dark: basePool.timberDark,
        mat_plaster_ochre: basePool.plasterOchre,
        mat_roof_tile_grey: basePool.roofTileGrey,
        mat_ridge_trim: basePool.ridgeTrim,
        mat_bronze: basePool.bronze,
        mat_gilded_gold: basePool.gildedGold,
        mat_window_paper: basePool.windowPaper,
        mat_plaque_face: basePool.plaqueFace,
      };

  const mapByNodeName: Record<string, THREE.Material> = activeAi
    ? {
        shanmen_stylobate: aiSkinPool.bluestone,
        shanmen_granite: aiSkinPool.granite,
        shanmen_graniteTrim: aiSkinPool.graniteTrim,
        shanmen_brickBase: aiSkinPool.brickBase,
        shanmen_timberCrimson: aiSkinPool.timberCrimson,
        shanmen_timberDark: aiSkinPool.timberDark,
        shanmen_plasterOchre: aiSkinPool.plasterOchre,
        shanmen_roofTileGrey: aiSkinPool.roofTileGrey,
        shanmen_ridgeTrim: aiSkinPool.ridgeTrim,
        shanmen_bronze: aiSkinPool.bronze,
        shanmen_gildedGold: aiSkinPool.gildedGold,
        shanmen_windowPaper: aiSkinPool.windowPaper,
        shanmen_plaqueFace: aiSkinPool.plaqueFace,
      }
    : {
        shanmen_stylobate: basePool.bluestone,
        shanmen_granite: basePool.granite,
        shanmen_graniteTrim: basePool.granite,
        shanmen_brickBase: basePool.brickBase,
        shanmen_timberCrimson: basePool.timberCrimson,
        shanmen_timberDark: basePool.timberDark,
        shanmen_plasterOchre: basePool.plasterOchre,
        shanmen_roofTileGrey: basePool.roofTileGrey,
        shanmen_ridgeTrim: basePool.ridgeTrim,
        shanmen_bronze: basePool.bronze,
        shanmen_gildedGold: basePool.gildedGold,
        shanmen_windowPaper: basePool.windowPaper,
        shanmen_plaqueFace: basePool.plaqueFace,
      };

  if (shanmenRoot) {
    shanmenRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      ensureGeometrySupportsSkin(mesh.geometry);

      const byNode = mapByNodeName[mesh.name];
      if (byNode) {
        mesh.material = byNode;
        return;
      }
      const curMat = mesh.material;
      if (Array.isArray(curMat)) {
        mesh.material = curMat.map((m) => mapByMatName[m.name] ?? m);
      } else if (curMat && mapByMatName[curMat.name]) {
        mesh.material = mapByMatName[curMat.name];
      }
    });
  }

  const stepMat = activeAi ? aiSkinPool.granite : basePool.granite;
  for (const stepObj of shanmenStepMeshes) {
    const m = stepObj as THREE.Mesh;
    if (m.isMesh) {
      ensureGeometrySupportsSkin(m.geometry);
      m.material = stepMat;
    }
  }
}
