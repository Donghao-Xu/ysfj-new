import * as THREE from "three";
import {
  createAiTempleMaterialPool,
  type AiTempleMaterialPool,
} from "@/aiTempleLab/aiTempleMaterials";

import {
  createV80StatueMaterialPool,
  type V80StatueMaterialPool,
} from "@/v80Statues/v80StatueMaterials";
import { injectV74SnowOnBeforeCompile } from "@/v74Temple/v74SnowShader";

export type V74MaterialPool = {
  base: AiTempleMaterialPool;
  statues: V80StatueMaterialPool;
  interiorGranite: THREE.MeshStandardMaterial;
  mountainRock: THREE.MeshStandardMaterial;
  mountainForestGround: THREE.MeshStandardMaterial;
  lotusWater: THREE.MeshStandardMaterial;
  lotusLeaf: THREE.MeshStandardMaterial;
  lotusPetal: THREE.MeshStandardMaterial;
  stoneParapet: THREE.MeshStandardMaterial;
  stairTread: THREE.MeshStandardMaterial;
  stairRiser: THREE.MeshStandardMaterial;
  stairCheek: THREE.MeshStandardMaterial;
  bronzeBell: THREE.MeshStandardMaterial;
  lacquerDrum: THREE.MeshStandardMaterial;
  earthTrail: THREE.MeshStandardMaterial;
  courtyardWallPlaster: THREE.MeshStandardMaterial;
  plaqueByText: Map<string, THREE.MeshStandardMaterial>;
  getPlaqueMaterial: (title: string) => THREE.MeshStandardMaterial;
  makeBuildingMaterialView: (plaqueTitle: string) => AiTempleMaterialPool;
  dispose: () => void;
};

function hash2D(x: number, y: number, seed: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(u: number, v: number, freq: number, seed: number): number {
  const gx = u * freq;
  const gy = v * freq;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (n: number) => ((n % freq) + freq) % freq;
  const v00 = hash2D(wrap(x0), wrap(y0), seed);
  const v10 = hash2D(wrap(x0 + 1), wrap(y0), seed);
  const v01 = hash2D(wrap(x0), wrap(y0 + 1), seed);
  const v11 = hash2D(wrap(x0 + 1), wrap(y0 + 1), seed);
  const ix0 = v00 + (v10 - v00) * sx;
  const ix1 = v01 + (v11 - v01) * sx;
  return ix0 + (ix1 - ix0) * sy;
}

/**
 * 合成高保真手工锤面花岗岩阶石 PBR 贴图组（绝对零周期性高频正弦条纹，彻底杜绝摩尔纹与斑马线）
 */
function createCleanGraniteStairMaterials(
  maxAnisotropy: number,
  ownedTextures: THREE.Texture[],
  ownedMaterials: THREE.Material[],
): {
  stairTread: THREE.MeshStandardMaterial;
  stairRiser: THREE.MeshStandardMaterial;
  stairCheek: THREE.MeshStandardMaterial;
} {
  const buildStoneMaps = (
    variant: "tread" | "riser" | "cheek",
    baseRgb: [number, number, number],
    speckleAmp: number,
    roughBase: number,
  ) => {
    const size = 512;
    const heights = new Float32Array(size * size);
    const colorCanvas = document.createElement("canvas");
    const normalCanvas = document.createElement("canvas");
    const roughCanvas = document.createElement("canvas");
    const aoCanvas = document.createElement("canvas");
    colorCanvas.width = normalCanvas.width = roughCanvas.width = aoCanvas.width = size;
    colorCanvas.height = normalCanvas.height = roughCanvas.height = aoCanvas.height = size;

    const cCtx = colorCanvas.getContext("2d")!;
    const nCtx = normalCanvas.getContext("2d")!;
    const rCtx = roughCanvas.getContext("2d")!;
    const aCtx = aoCanvas.getContext("2d")!;
    const cImg = cCtx.createImageData(size, size);
    const nImg = nCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const aImg = aCtx.createImageData(size, size);

    const seedOffset = variant === "tread" ? 11 : variant === "riser" ? 47 : 83;
    const jointCols = variant === "tread" ? 2 : variant === "cheek" ? 1 : 2;
    const jointRows = variant === "tread" ? 2 : 1;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;
        // Multi-octave natural isotropic mineral granite grain (never periodic stripes!)
        const macro = valueNoise2D(u, v, 6, seedOffset) * 0.55;
        const mid = valueNoise2D(u, v, 18, seedOffset + 7) * 0.28;
        const fine = valueNoise2D(u, v, 54, seedOffset + 19) * 0.17;
        const mineral = hash2D(x, y, seedOffset + 31);
        const mica = mineral > 0.87 ? -0.14 : mineral < 0.08 ? 0.09 : (mineral - 0.5) * 0.06;

        // Subtle ashlar stone slab seams (broad soft bevels, zero sharp grid flicker)
        let seamDip = 0;
        for (let jc = 1; jc <= jointCols; jc++) {
          const du = Math.abs(u - jc / jointCols);
          const wrapDu = Math.min(du, 1 - du);
          if (wrapDu < 0.008) seamDip = Math.max(seamDip, (1 - wrapDu / 0.008) * 0.28);
        }
        if (jointRows > 1) {
          for (let jr = 1; jr <= jointRows; jr++) {
            const dv = Math.abs(v - jr / jointRows);
            const wrapDv = Math.min(dv, 1 - dv);
            if (wrapDv < 0.008) seamDip = Math.max(seamDip, (1 - wrapDv / 0.008) * 0.24);
          }
        }

        const hVal = macro + mid + fine + mica * 0.4 - seamDip;
        heights[idx] = hVal;

        const shade = 1 + (hVal - 0.52) * speckleAmp - seamDip * 0.45;
        const rCol = Math.max(0, Math.min(255, Math.round(baseRgb[0] * shade)));
        const gCol = Math.max(0, Math.min(255, Math.round(baseRgb[1] * shade)));
        const bCol = Math.max(0, Math.min(255, Math.round(baseRgb[2] * shade)));

        const p = idx * 4;
        cImg.data[p] = rCol;
        cImg.data[p + 1] = gCol;
        cImg.data[p + 2] = bCol;
        cImg.data[p + 3] = 255;

        const rVal = Math.max(
          90,
          Math.min(248, Math.round((roughBase + (0.5 - fine) * 0.12 + seamDip * 0.2) * 255)),
        );
        rImg.data[p] = rVal;
        rImg.data[p + 1] = rVal;
        rImg.data[p + 2] = rVal;
        rImg.data[p + 3] = 255;

        const aoVal = Math.max(150, Math.min(255, Math.round((1 - seamDip * 0.65) * 255)));
        aImg.data[p] = aoVal;
        aImg.data[p + 1] = aoVal;
        aImg.data[p + 2] = aoVal;
        aImg.data[p + 3] = 255;
      }
    }

    const strength = variant === "tread" ? 1.85 : 1.5;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
        const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;
        const inv = 1 / Math.hypot(dX, dY, 1);
        const nx = -dX * inv;
        const ny = -dY * inv;
        const nz = 1 * inv;
        const p = (y * size + x) * 4;
        nImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
        nImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        nImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nImg.data[p + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    aCtx.putImageData(aImg, 0, 0);

    const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, maxAnisotropy);
      tex.needsUpdate = true;
      ownedTextures.push(tex);
      return tex;
    };

    return {
      map: wrap(colorCanvas, true),
      normalMap: wrap(normalCanvas, false),
      roughnessMap: wrap(roughCanvas, false),
      aoMap: wrap(aoCanvas, false),
    };
  };

  const treadMaps = buildStoneMaps("tread", [186, 181, 171], 0.24, 0.78);
  const riserMaps = buildStoneMaps("riser", [156, 152, 144], 0.26, 0.86);
  const cheekMaps = buildStoneMaps("cheek", [198, 193, 184], 0.22, 0.76);

  const stairTread = new THREE.MeshStandardMaterial({
    name: "v74_mat_stair_tread_clean",
    map: treadMaps.map,
    normalMap: treadMaps.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: treadMaps.roughnessMap,
    aoMap: treadMaps.aoMap,
    aoMapIntensity: 0.42,
    roughness: 0.84,
    metalness: 0.03,
  });
  stairTread.envMapIntensity = 0.72;

  const stairRiser = new THREE.MeshStandardMaterial({
    name: "v74_mat_stair_riser_clean",
    map: riserMaps.map,
    normalMap: riserMaps.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: riserMaps.roughnessMap,
    aoMap: riserMaps.aoMap,
    aoMapIntensity: 0.48,
    roughness: 0.88,
    metalness: 0.03,
  });
  stairRiser.envMapIntensity = 0.68;

  const stairCheek = new THREE.MeshStandardMaterial({
    name: "v74_mat_stair_cheek_granite",
    map: cheekMaps.map,
    normalMap: cheekMaps.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: cheekMaps.roughnessMap,
    aoMap: cheekMaps.aoMap,
    aoMapIntensity: 0.4,
    roughness: 0.78,
    metalness: 0.04,
  });
  stairCheek.envMapIntensity = 0.76;

  ownedMaterials.push(stairTread, stairRiser, stairCheek);
  return { stairTread, stairRiser, stairCheek };
}

function createCustomPlaqueTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for V7.4 plaque texture");
  }

  // Deep lacquer background with subtle wood grain warmth
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, "#1d1410");
  bg.addColorStop(0.5, "#2b1c15");
  bg.addColorStop(1, "#18100c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Double gilt border frame
  ctx.strokeStyle = "#d9b35e";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.strokeStyle = "#8a6627";
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);

  // Corner cloud-knot squares
  ctx.fillStyle = "#d9b35e";
  const corners: Array<[number, number]> = [
    [22, 22],
    [canvas.width - 36, 22],
    [22, canvas.height - 36],
    [canvas.width - 36, canvas.height - 36],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, 14, 14);
  }

  // Traditional centered gilt calligraphy inscription
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = title.length >= 5 ? 56 : title.length === 4 ? 68 : 80;
  ctx.font = `700 ${fontSize}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;

  // Soft gold shadow emboss
  ctx.fillStyle = "rgba(80, 50, 10, 0.72)";
  ctx.fillText(title, canvas.width * 0.5 + 2, canvas.height * 0.52 + 3);

  const goldGrad = ctx.createLinearGradient(0, 48, 0, canvas.height - 48);
  goldGrad.addColorStop(0, "#f5db8b");
  goldGrad.addColorStop(0.5, "#e0b34c");
  goldGrad.addColorStop(1, "#c8962e");
  ctx.fillStyle = goldGrad;
  ctx.fillText(title, canvas.width * 0.5, canvas.height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 创建 V7.4 全寺共享 PBR 材质池：
 * - 只读复用水墨青砖、红柱、灰瓦、花岗岩等既有核心材质池，零改动冻结模块
 * - 新增无条纹摩尔纹的手工锤面花岗岩阶石材质（stairTread / stairRiser / stairCheek）
 * - 新增各殿定制金字匾额贴图（含“地藏宝殿”“天王宝殿”“藏经宝阁”等）、山岩、林地、莲池水体与法鼓铜钟材质
 */
export function createV74MaterialPool(maxAnisotropy = 8): V74MaterialPool {
  const base = createAiTempleMaterialPool(maxAnisotropy);
  const statues = createV80StatueMaterialPool();
  const ownedTextures: THREE.Texture[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const plaqueByText = new Map<string, THREE.MeshStandardMaterial>();

  // Snow-free indoor granite clone for statue thrones & sanctuary pedestals
  const interiorGranite = base.granite.clone();
  interiorGranite.name = "v74_mat_interior_granite";
  ownedMaterials.push(interiorGranite);

  const { stairTread, stairRiser, stairCheek } = createCleanGraniteStairMaterials(
    maxAnisotropy,
    ownedTextures,
    ownedMaterials,
  );

  const mountainRock = new THREE.MeshStandardMaterial({
    color: 0x5c605a,
    roughness: 0.92,
    metalness: 0.04,
    vertexColors: false,
  });
  mountainRock.envMapIntensity = 0.65;

  const mountainForestGround = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: base.outerGround.map,
    normalMap: base.outerGround.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: base.outerGround.roughnessMap,
    roughness: 0.95,
    metalness: 0.02,
    vertexColors: true,
  });
  mountainForestGround.envMapIntensity = 0.55;

  const lotusWater = new THREE.MeshStandardMaterial({
    color: 0x26544e,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 1.45,
  });

  const lotusLeaf = new THREE.MeshStandardMaterial({
    color: 0x3b6e3c,
    roughness: 0.68,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const lotusPetal = new THREE.MeshStandardMaterial({
    color: 0xeeb4c2,
    roughness: 0.42,
    metalness: 0.02,
  });

  const stoneParapet = new THREE.MeshStandardMaterial({
    color: 0xd0ccc2,
    map: stairCheek.map,
    normalMap: stairCheek.normalMap,
    roughness: 0.78,
    metalness: 0.04,
  });

  const bronzeBell = new THREE.MeshStandardMaterial({
    color: 0x554837,
    roughness: 0.36,
    metalness: 0.82,
  });

  const lacquerDrum = new THREE.MeshStandardMaterial({
    color: 0x8b231b,
    roughness: 0.42,
    metalness: 0.1,
  });

  // Warm weathered mountain gravel-stone trail map (avoid dark outerGround multiplication on R20)
  const earthTrailCanvas = document.createElement("canvas");
  earthTrailCanvas.width = 256;
  earthTrailCanvas.height = 256;
  const eCtx = earthTrailCanvas.getContext("2d")!;
  const eImg = eCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    for (let x = 0; x < 256; x++) {
      const u = x / 256;
      const macro = valueNoise2D(u, v, 5, 101) * 0.52;
      const mid = valueNoise2D(u, v, 16, 113) * 0.3;
      const fine = valueNoise2D(u, v, 44, 127) * 0.18;
      const grain = (hash2D(x, y, 139) - 0.5) * 0.1;
      const shade = 0.86 + (macro + mid + fine + grain) * 0.28;
      const p = (y * 256 + x) * 4;
      eImg.data[p] = Math.max(0, Math.min(255, Math.round(166 * shade)));
      eImg.data[p + 1] = Math.max(0, Math.min(255, Math.round(154 * shade)));
      eImg.data[p + 2] = Math.max(0, Math.min(255, Math.round(135 * shade)));
      eImg.data[p + 3] = 255;
    }
  }
  eCtx.putImageData(eImg, 0, 0);
  const earthTrailMap = new THREE.CanvasTexture(earthTrailCanvas);
  earthTrailMap.wrapS = THREE.RepeatWrapping;
  earthTrailMap.wrapT = THREE.RepeatWrapping;
  earthTrailMap.colorSpace = THREE.SRGBColorSpace;
  earthTrailMap.generateMipmaps = true;
  earthTrailMap.minFilter = THREE.LinearMipmapLinearFilter;
  earthTrailMap.magFilter = THREE.LinearFilter;
  earthTrailMap.anisotropy = Math.min(8, maxAnisotropy);
  earthTrailMap.needsUpdate = true;
  ownedTextures.push(earthTrailMap);

  const earthTrail = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: earthTrailMap,
    normalMap: stairTread.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.92,
    metalness: 0.02,
  });
  earthTrail.envMapIntensity = 0.65;

  // Weathered traditional Chinese mineral ash-white lime plaster for perimeter & #28 courtyard walls
  const wallSize = 256;
  const wallHeights = new Float32Array(wallSize * wallSize);
  const wColorCanvas = document.createElement("canvas");
  const wNormalCanvas = document.createElement("canvas");
  const wRoughCanvas = document.createElement("canvas");
  wColorCanvas.width = wNormalCanvas.width = wRoughCanvas.width = wallSize;
  wColorCanvas.height = wNormalCanvas.height = wRoughCanvas.height = wallSize;
  const wcCtx = wColorCanvas.getContext("2d")!;
  const wnCtx = wNormalCanvas.getContext("2d")!;
  const wrCtx = wRoughCanvas.getContext("2d")!;
  const wcImg = wcCtx.createImageData(wallSize, wallSize);
  const wnImg = wnCtx.createImageData(wallSize, wallSize);
  const wrImg = wrCtx.createImageData(wallSize, wallSize);

  for (let y = 0; y < wallSize; y++) {
    const v = y / wallSize;
    for (let x = 0; x < wallSize; x++) {
      const u = x / wallSize;
      const idx = y * wallSize + x;
      const macro = valueNoise2D(u, v, 5, 211) * 0.52;
      const mid = valueNoise2D(u, v, 15, 223) * 0.3;
      const fine = valueNoise2D(u, v, 42, 239) * 0.18;
      const trowel = (hash2D(x, y, 251) - 0.5) * 0.08;
      const hVal = macro + mid + fine + trowel;
      wallHeights[idx] = hVal;

      const dampBand = Math.max(0, 1 - v * 2.4) * 0.05;
      const shade = 0.91 + (hVal - 0.5) * 0.16 - dampBand;
      const p = idx * 4;
      wcImg.data[p] = Math.max(0, Math.min(255, Math.round(224 * shade)));
      wcImg.data[p + 1] = Math.max(0, Math.min(255, Math.round(220 * shade)));
      wcImg.data[p + 2] = Math.max(0, Math.min(255, Math.round(211 * shade)));
      wcImg.data[p + 3] = 255;

      const rByte = Math.max(165, Math.min(248, Math.round((0.86 + (0.5 - fine) * 0.14) * 255)));
      wrImg.data[p] = rByte;
      wrImg.data[p + 1] = rByte;
      wrImg.data[p + 2] = rByte;
      wrImg.data[p + 3] = 255;
    }
  }
  for (let y = 0; y < wallSize; y++) {
    const ym = (y - 1 + wallSize) % wallSize;
    const yp = (y + 1) % wallSize;
    for (let x = 0; x < wallSize; x++) {
      const xm = (x - 1 + wallSize) % wallSize;
      const xp = (x + 1) % wallSize;
      const dX = (wallHeights[y * wallSize + xp] - wallHeights[y * wallSize + xm]) * 1.15;
      const dY = (wallHeights[yp * wallSize + x] - wallHeights[ym * wallSize + x]) * 1.15;
      const inv = 1 / Math.hypot(dX, dY, 1);
      const p = (y * wallSize + x) * 4;
      wnImg.data[p] = Math.round(((-dX * inv) * 0.5 + 0.5) * 255);
      wnImg.data[p + 1] = Math.round(((-dY * inv) * 0.5 + 0.5) * 255);
      wnImg.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      wnImg.data[p + 3] = 255;
    }
  }
  wcCtx.putImageData(wcImg, 0, 0);
  wnCtx.putImageData(wnImg, 0, 0);
  wrCtx.putImageData(wrImg, 0, 0);
  const wrapWallTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    ownedTextures.push(tex);
    return tex;
  };
  const courtyardWallPlaster = new THREE.MeshStandardMaterial({
    name: "v74_mat_courtyard_wall_plaster",
    color: 0xffffff,
    map: wrapWallTex(wColorCanvas, true),
    normalMap: wrapWallTex(wNormalCanvas, false),
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: wrapWallTex(wRoughCanvas, false),
    roughness: 0.9,
    metalness: 0.02,
  });
  courtyardWallPlaster.envMapIntensity = 0.62;

  // Directional world-normal snow accumulation on OUTDOOR surfaces only (indoors/altars/statues/plaques/water excluded)
  injectV74SnowOnBeforeCompile(base.bluestone, { tag: "bluestone", checkShelter: true, maxCover: 0.9 });
  injectV74SnowOnBeforeCompile(base.walkwayStone, { tag: "walkway", checkShelter: true, maxCover: 0.9 });
  injectV74SnowOnBeforeCompile(base.granite, { tag: "granite", checkShelter: true, maxCover: 0.88 });
  injectV74SnowOnBeforeCompile(base.stairStone, { tag: "stairstone", checkShelter: true, maxCover: 0.88 });
  injectV74SnowOnBeforeCompile(base.roofTileGrey, { tag: "rooftile", normalMin: 0.24, normalMax: 0.78, maxCover: 0.95 });
  injectV74SnowOnBeforeCompile(base.ridgeTrim, { tag: "ridgetrim", normalMin: 0.24, normalMax: 0.78, maxCover: 0.92 });
  injectV74SnowOnBeforeCompile(base.outerGround, { tag: "outerground", maxCover: 0.94 });
  injectV74SnowOnBeforeCompile(base.cypressBark, { tag: "cypressbark", normalMin: 0.42, normalMax: 0.88, maxCover: 0.65 });
  injectV74SnowOnBeforeCompile(stairTread, { tag: "stairtread", checkShelter: true, maxCover: 0.88 });
  injectV74SnowOnBeforeCompile(stairRiser, { tag: "stairriser", checkShelter: true, normalMin: 0.45, normalMax: 0.9, maxCover: 0.42 });
  injectV74SnowOnBeforeCompile(stairCheek, { tag: "staircheek", checkShelter: true, maxCover: 0.88 });
  injectV74SnowOnBeforeCompile(stoneParapet, { tag: "parapet", checkShelter: true, maxCover: 0.88 });
  injectV74SnowOnBeforeCompile(mountainRock, { tag: "mtnrock", normalMin: 0.28, normalMax: 0.8, maxCover: 0.94 });
  injectV74SnowOnBeforeCompile(mountainForestGround, { tag: "mtnground", normalMin: 0.28, normalMax: 0.82, maxCover: 0.95 });
  injectV74SnowOnBeforeCompile(earthTrail, { tag: "earthtrail", maxCover: 0.9 });
  injectV74SnowOnBeforeCompile(courtyardWallPlaster, { tag: "courtyard-wall-plaster", normalMin: 0.3, normalMax: 0.85, maxCover: 0.72 });

  ownedMaterials.push(
    mountainRock,
    mountainForestGround,
    lotusWater,
    lotusLeaf,
    lotusPetal,
    stoneParapet,
    bronzeBell,
    lacquerDrum,
    earthTrail,
    courtyardWallPlaster,
  );

  const getPlaqueMaterial = (title: string): THREE.MeshStandardMaterial => {
    const cached = plaqueByText.get(title);
    if (cached) return cached;
    const tex = createCustomPlaqueTexture(title);
    ownedTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.34,
      metalness: 0.38,
      emissive: 0x261a08,
      emissiveIntensity: 0.25,
    });
    ownedMaterials.push(mat);
    plaqueByText.set(title, mat);
    return mat;
  };

  const makeBuildingMaterialView = (plaqueTitle: string): AiTempleMaterialPool => {
    const customPlaque = getPlaqueMaterial(plaqueTitle);
    return {
      ...base,
      stairStone: stairTread,
      plaqueFace: customPlaque,
      // Keep base.dispose untouched; scene orchestrator owns base disposal
      dispose: () => {},
    };
  };

  return {
    base,
    statues,
    interiorGranite,
    mountainRock,
    mountainForestGround,
    lotusWater,
    lotusLeaf,
    lotusPetal,
    stoneParapet,
    stairTread,
    stairRiser,
    stairCheek,
    bronzeBell,
    lacquerDrum,
    earthTrail,
    courtyardWallPlaster,
    plaqueByText,
    getPlaqueMaterial,
    makeBuildingMaterialView,
    dispose: () => {
      for (const t of ownedTextures) t.dispose();
      for (const m of ownedMaterials) m.dispose();
      statues.dispose();
      base.dispose();
    },
  };
}
