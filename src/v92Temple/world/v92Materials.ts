import * as THREE from "three";
import {
  createV74MaterialPool,
  type V74MaterialPool,
} from "@/v74Temple/v74Materials";
import type { V80StatueMaterialPool } from "@/v80Statues/v80StatueMaterials";

export interface V92MaterialLibrary {
  terrain: THREE.MeshStandardMaterial;
  graniteImperial: THREE.MeshStandardMaterial;
  graniteFlagstone: THREE.MeshStandardMaterial;
  bluestone: THREE.MeshStandardMaterial;
  cloisterStone: THREE.MeshStandardMaterial;
  mountainGranite: THREE.MeshStandardMaterial;
  mountainEarth: THREE.MeshStandardMaterial;
  bambooMossStone: THREE.MeshStandardMaterial;
  courtyardPlaza: THREE.MeshStandardMaterial;
  whiteMarble: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  plasterWarm: THREE.MeshStandardMaterial;
  wallImperialRed: THREE.MeshStandardMaterial;
  wallOchreHall: THREE.MeshStandardMaterial;
  wallQuietStucco: THREE.MeshStandardMaterial;
  wallInteriorWarm: THREE.MeshStandardMaterial;
  windowBacking: THREE.MeshStandardMaterial;
  cinnabarWood: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
  goldRoofTile: THREE.MeshStandardMaterial;
  greyRoofTile: THREE.MeshStandardMaterial;
  gildedBronze: THREE.MeshStandardMaterial;
  stoneRailing: THREE.MeshStandardMaterial;
  waterSurface: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  pineTrunk: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshStandardMaterial;
  bambooFoliage: THREE.MeshStandardMaterial;
  rockStone: THREE.MeshStandardMaterial;
  boundaryWall: THREE.MeshStandardMaterial;
  // Inherited mature V7.4/V8.0 PBR slots
  jinzhuanFloor: THREE.MeshStandardMaterial;
  stairTread: THREE.MeshStandardMaterial;
  stairRiser: THREE.MeshStandardMaterial;
  bronzeBell: THREE.MeshStandardMaterial;
  lacquerDrum: THREE.MeshStandardMaterial;
  carvedDoor: THREE.MeshStandardMaterial;
  latticeWindow: THREE.MeshStandardMaterial;
  dougongTimber: THREE.MeshStandardMaterial;
  cushionFabric: THREE.MeshStandardMaterial;
  incenseGlow: THREE.MeshStandardMaterial;
  lotusPink: THREE.MeshStandardMaterial;
  lotusLeaf: THREE.MeshStandardMaterial;
  statues: V80StatueMaterialPool | null;
  v74Pool: V74MaterialPool | null;
  getPlaqueMaterial: (title: string) => THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawStoneGrid(
  ctx: CanvasRenderingContext2D,
  s: number,
  base: string,
  mortar: string,
  cols: number,
  rows: number,
  variance: number,
  seedOffset = 0,
  mossTint?: string,
) {
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, s, s);
  const cw = s / cols;
  const ch = s / rows;
  const gap = Math.max(2, s * 0.012);
  let seed = 1337 + seedOffset * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const baseCol = new THREE.Color(base);
  for (let r = 0; r < rows; r++) {
    const rowOff = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + rowOff;
      const y = r * ch;
      const d = (rand() - 0.5) * variance;
      const col = baseCol.clone().offsetHSL(0, 0, d);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x + gap, y + gap, cw - gap * 2, ch - gap * 2);
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.045)";
      ctx.fillRect(x + gap + rand() * cw * 0.4, y + gap + rand() * ch * 0.4, cw * 0.3, ch * 0.25);
    }
  }
  if (mossTint) {
    ctx.fillStyle = mossTint;
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, 3 + rand() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Traditional Han-Buddhist temple forecourt ordered brick-stone paving:
 * Balanced square/rectangular ashlar grid, crisp uniform mortar joints, subtle warm-cool
 * mineral stone patina, and soft double-course framing lines.
 */
function drawCourtyardPlazaStone(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#625e55"; // clean uniform recessed mortar joint
  ctx.fillRect(0, 0, s, s);
  const cols = 4;
  const rows = 4;
  const cw = s / cols;
  const ch = s / rows;
  const gap = 3.5;
  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = ["#9b9589", "#a39d90", "#918c81", "#98948b", "#aba496"];
  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offX;
      const y = r * ch;
      const baseHex = palette[Math.floor(rand() * palette.length)];
      const col = new THREE.Color(baseHex).offsetHSL(0, (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.045);
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(x + gap, y + gap, cw - gap * 2, ch - gap * 2);

      // Subtle bevel edge highlight on north/west edges for real chiselled stone relief
      ctx.fillStyle = "rgba(255,250,240,0.08)";
      ctx.fillRect(x + gap, y + gap, cw - gap * 2, 2);
      ctx.fillRect(x + gap, y + gap, 2, ch - gap * 2);
      ctx.fillStyle = "rgba(35,32,26,0.09)";
      ctx.fillRect(x + gap, y + ch - gap - 2, cw - gap * 2, 2);
      ctx.fillRect(x + cw - gap - 2, y + gap, 2, ch - gap * 2);
    }
  }
}

function drawRoofTiles(
  ctx: CanvasRenderingContext2D,
  s: number,
  colorA: string,
  colorB: string,
  highlight: string,
) {
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, s, s);
  const cols = 12;
  const cw = s / cols;
  for (let i = 0; i < cols; i++) {
    const x = i * cw;
    const grad = ctx.createLinearGradient(x, 0, x + cw, 0);
    grad.addColorStop(0, colorB);
    grad.addColorStop(0.45, colorA);
    grad.addColorStop(0.7, highlight);
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, cw, s);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.34)";
  ctx.lineWidth = 3;
  for (let r = 0; r < 8; r++) {
    const y = (r / 8) * s;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s, y);
    ctx.stroke();
  }
}

/**
 * Natural compacted mountain earth trail (`通天云径`) texture:
 * Warm forest soil, subtle pebble speckles, fallen pine needles & organic damp moss variation.
 * Zero artificial brick grids or sharp rectangular joints.
 */
function drawMountainEarthTrail(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#6e5c45";
  ctx.fillRect(0, 0, s, s);
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Soft organic soil & humus patches
  for (let i = 0; i < 420; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 6 + rand() * 24;
    const p = rand();
    ctx.fillStyle =
      p > 0.72
        ? "rgba(136, 114, 82, 0.22)"
        : p > 0.42
          ? "rgba(82, 66, 48, 0.24)"
          : p > 0.16
            ? "rgba(96, 98, 66, 0.18)"
            : "rgba(154, 140, 116, 0.14)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Scattered tiny gravel pebbles
  for (let i = 0; i < 240; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const rw = 1.5 + rand() * 3.8;
    const rh = 1.2 + rand() * 2.8;
    ctx.fillStyle = rand() > 0.5 ? "rgba(158, 150, 134, 0.45)" : "rgba(92, 84, 72, 0.45)";
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rh, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle fallen pine needles
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 180; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const ang = rand() * Math.PI * 2;
    const len = 5 + rand() * 10;
    ctx.strokeStyle = rand() > 0.45 ? "rgba(118, 86, 48, 0.42)" : "rgba(86, 96, 54, 0.36)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
}

function drawTerrainNoise(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#5f7053";
  ctx.fillRect(0, 0, s, s);
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 600; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 4 + rand() * 20;
    const shade = rand();
    ctx.fillStyle =
      shade > 0.65
        ? "rgba(130, 146, 108, 0.20)"
        : shade > 0.3
          ? "rgba(74, 92, 62, 0.22)"
          : "rgba(128, 122, 108, 0.16)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPerimeterWallPlaster(ctx: CanvasRenderingContext2D, s: number) {
  // Clean, uniform traditional ochre-buff monastery enclosure wall stucco (zero large blotches/streaks)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
  baseGrad.addColorStop(0.0, "#c2b399");
  baseGrad.addColorStop(0.08, "#cbbca2");
  baseGrad.addColorStop(0.86, "#c7b89e");
  baseGrad.addColorStop(1.0, "#a89b84");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, s, s);

  let seed = 8842;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Fine subtle mineral stucco grain (1-2px sand speckle only — never cloud blobs!)
  for (let i = 0; i < 1600; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const sz = rand() > 0.7 ? 2 : 1;
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,248,236,0.06)" : "rgba(72,62,48,0.06)";
    ctx.fillRect(x, y, sz, sz);
  }
  // Faint regular horizontal masonry coursing hairline
  ctx.strokeStyle = "rgba(88, 76, 58, 0.045)";
  ctx.lineWidth = 1;
  for (let y = 32; y < s; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s, y);
    ctx.stroke();
  }
}

/**
 * Uniform, dignified traditional Han-Buddhist lime plaster (`庙墙`):
 * Even matte mineral hue with fine sand grain and subtle base plinth darkening —
 * ZERO large cloud blotches, marble veins, or harsh vertical drip streaks!
 */
function drawTemplePlasterStucco(
  ctx: CanvasRenderingContext2D,
  s: number,
  topHex: string,
  midHex: string,
  botHex: string,
  seedOffset: number,
) {
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.08, midHex);
  grad.addColorStop(0.88, midHex);
  grad.addColorStop(1.0, botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  let seed = 4101 + seedOffset * 313;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Fine subtle stucco sand grain (1-2px micro-speckles for matte plaster feel, never blotchy marble!)
  for (let i = 0; i < 1800; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const sz = rand() > 0.72 ? 2 : 1;
    ctx.fillStyle =
      rand() > 0.5 ? "rgba(255,246,232,0.045)" : "rgba(38,28,22,0.045)";
    ctx.fillRect(x, y, sz, sz);
  }
  // Very faint calm horizontal lime-brick coursing hairline so broad walls stay architectural
  ctx.strokeStyle = "rgba(48, 34, 24, 0.032)";
  ctx.lineWidth = 1;
  for (let y = 32; y < s; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s, y);
    ctx.stroke();
  }
}

/**
 * Warm dimmed aged amber-parchment lattice window backing (`窗棂内衬`):
 * Eliminates harsh chalk-white glowing boxes on exterior walls while keeping warm interior depth.
 */
function drawWindowPaperBacking(ctx: CanvasRenderingContext2D, s: number) {
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0.0, "#4e3924");
  g.addColorStop(0.45, "#6b4f32");
  g.addColorStop(1.0, "#493521");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  let seed = 6611;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(218,176,108,0.08)" : "rgba(26,18,10,0.12)";
    ctx.fillRect(rand() * s, rand() * s, 8 + rand() * 20, 2 + rand() * 5);
  }
}

/**
 * Inherit mature V7.4/V8.0 PBR material pool + golden calligraphy plaque
 * generator + sculpted statue material pool while providing V9.2 semantic keys.
 */
export function createV92MaterialLibrary(
  maxAnisotropy: number,
): V92MaterialLibrary {
  const textures: THREE.Texture[] = [];
  const ownMats: THREE.Material[] = [];
  const trackTex = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownMats.push(m);
    return m;
  };

  // Reuse mature legacy V7.4 material pool directly (normal/roughness/AO granite, carved doors, plaques, statues)
  const v74Pool = createV74MaterialPool(maxAnisotropy);

  const terrainTex = trackTex(makeCanvasTexture(256, drawTerrainNoise, 2, 2, maxAnisotropy));
  // Unified harmonious warm-grey weathered granite palette across ALL formal temple roads & plazas!
  // Zero green moss blotches, zero blue-green shift, zero jarring yellow/grey patchwork seams.
  const impTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawStoneGrid(c, s, "#b8b2a6", "#757067", 2, 4, 0.045, 1), 1, 1, maxAnisotropy),
  );
  const flagTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawStoneGrid(c, s, "#aba59a", "#6d6860", 3, 4, 0.05, 2), 1, 1, maxAnisotropy),
  );
  const blueTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawStoneGrid(c, s, "#a39e94", "#69645c", 3, 4, 0.05, 3), 1, 1, maxAnisotropy),
  );
  const mossTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawStoneGrid(c, s, "#a29d93", "#69655c", 3, 4, 0.055, 4),
      1,
      1,
      maxAnisotropy,
    ),
  );
  const mtnTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawStoneGrid(c, s, "#a09a8f", "#67625a", 2, 4, 0.06, 5), 1, 1, maxAnisotropy),
  );
  const mountainEarthTex = trackTex(
    makeCanvasTexture(512, drawMountainEarthTrail, 1, 1, maxAnisotropy),
  );
  const goldRoofTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawRoofTiles(c, s, "#aa7826", "#58380e", "#cca048"), 4, 2, maxAnisotropy),
  );
  const greyRoofTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawRoofTiles(c, s, "#454c52", "#262b2f", "#606870"), 4, 2, maxAnisotropy),
  );
  const perimeterWallTex = trackTex(
    makeCanvasTexture(256, drawPerimeterWallPlaster, 2, 1, maxAnisotropy),
  );
  const courtyardPlazaTex = trackTex(
    makeCanvasTexture(512, drawCourtyardPlazaStone, 1, 1, maxAnisotropy),
  );
  const imperialRedTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawTemplePlasterStucco(c, s, "#8a3226", "#953729", "#7d2c21", 1),
      2,
      1,
      maxAnisotropy,
    ),
  );
  const ochreHallTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawTemplePlasterStucco(c, s, "#b09064", "#b99a6d", "#9f8259", 2),
      2,
      1,
      maxAnisotropy,
    ),
  );
  const quietStuccoTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawTemplePlasterStucco(c, s, "#aea69b", "#b8b0a5", "#9d968c", 3),
      2,
      1,
      maxAnisotropy,
    ),
  );
  const interiorWarmTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawTemplePlasterStucco(c, s, "#dfd8ca", "#e6dfd1", "#d4ccbc", 4),
      2,
      1,
      maxAnisotropy,
    ),
  );
  const windowBackTex = trackTex(
    makeCanvasTexture(256, drawWindowPaperBacking, 1, 1, maxAnisotropy),
  );

  const terrain = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  // Unified muted warm-grey granite stone palette across ALL formal temple roads & plazas (zero green/yellow/blue shifts!)
  const graniteImperial = trackMat(
    new THREE.MeshStandardMaterial({
      map: impTex,
      color: 0xd8d3c9,
      roughness: 0.85,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  graniteImperial.envMapIntensity = 0.52;
  const graniteFlagstone = trackMat(
    new THREE.MeshStandardMaterial({
      map: flagTex,
      color: 0xd4cfc5,
      roughness: 0.87,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  graniteFlagstone.envMapIntensity = 0.5;
  const bluestone = trackMat(
    new THREE.MeshStandardMaterial({
      map: blueTex,
      color: 0xd2cdc3,
      roughness: 0.87,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  bluestone.envMapIntensity = 0.5;
  const cloisterStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: blueTex,
      color: 0xd3cec4,
      roughness: 0.87,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  cloisterStone.envMapIntensity = 0.5;
  const mountainGranite = trackMat(
    new THREE.MeshStandardMaterial({
      map: mtnTex,
      color: 0xd0cbc1,
      roughness: 0.89,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mountainGranite.envMapIntensity = 0.48;
  const mountainEarth = trackMat(
    new THREE.MeshStandardMaterial({
      map: mountainEarthTex,
      color: 0xbda98c,
      roughness: 0.96,
      metalness: 0.0,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mountainEarth.envMapIntensity = 0.35;
  const bambooMossStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: mossTex,
      color: 0xd1ccc2,
      roughness: 0.88,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  bambooMossStone.envMapIntensity = 0.48;
  const courtyardPlaza = trackMat(
    new THREE.MeshStandardMaterial({
      map: courtyardPlazaTex,
      color: 0xd4cfc5,
      roughness: 0.86,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  courtyardPlaza.envMapIntensity = 0.5;

  // Clone & refine mature V7.4 PBR architectural materials for dignified weathered Han-Buddhist hues
  const whiteMarble = trackMat(v74Pool.base.granite.clone());
  whiteMarble.color.setHex(0xd4cfc6);
  whiteMarble.roughness = 0.86;
  whiteMarble.metalness = 0.02;
  whiteMarble.envMapIntensity = 0.52;

  // Warm muted traditional ochre-earth monastery plaster (zero chalky blowout under bright sun)
  const plasterWall = trackMat(v74Pool.base.plasterOchre.clone());
  plasterWall.color.setHex(0xd6b085);
  plasterWall.roughness = 0.93;
  plasterWall.metalness = 0.0;
  plasterWall.envMapIntensity = 0.42;

  // Muted warm lime-ash secondary & courtyard plaster
  const plasterWarm = trackMat(v74Pool.courtyardWallPlaster.clone());
  plasterWarm.color.setHex(0xd2c6b2);
  plasterWarm.roughness = 0.93;
  plasterWarm.metalness = 0.0;
  plasterWarm.envMapIntensity = 0.4;

  // Dignified deep iron-oxide aged cinnabar timber lacquer
  const cinnabarWood = trackMat(v74Pool.base.timberCrimson.clone());
  cinnabarWood.color.setHex(0xe8d0c8);
  cinnabarWood.roughness = 0.68;
  cinnabarWood.metalness = 0.04;
  cinnabarWood.envMapIntensity = 0.48;

  // Rich aged walnut-umber dark structural timber
  const darkTimber = trackMat(v74Pool.base.timberDark.clone());
  darkTimber.color.setHex(0xd6cabd);
  darkTimber.roughness = 0.76;
  darkTimber.metalness = 0.03;
  darkTimber.envMapIntensity = 0.44;

  const jinzhuanFloor = v74Pool.interiorGranite;
  const stairTread = v74Pool.stairTread;
  const stairRiser = v74Pool.stairRiser;
  const stoneRailing = trackMat(v74Pool.stoneParapet.clone());
  stoneRailing.color.setHex(0xc8c2b8);
  stoneRailing.roughness = 0.88;
  stoneRailing.envMapIntensity = 0.48;

  // Rank-differentiated textured Han-Buddhist wall plasters (zero chalky blowout, zero flat plastic look!)
  const wallImperialRed = trackMat(
    new THREE.MeshStandardMaterial({
      map: imperialRedTex,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  wallImperialRed.envMapIntensity = 0.42;

  const wallOchreHall = trackMat(
    new THREE.MeshStandardMaterial({
      map: ochreHallTex,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  wallOchreHall.envMapIntensity = 0.42;

  const wallQuietStucco = trackMat(
    new THREE.MeshStandardMaterial({
      map: quietStuccoTex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  wallQuietStucco.envMapIntensity = 0.38;

  // Dedicated warm ivory-cream interior hall wall limewash (distinct from exterior red/ochre/grey!)
  const wallInteriorWarm = trackMat(
    new THREE.MeshStandardMaterial({
      map: interiorWarmTex,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  wallInteriorWarm.envMapIntensity = 0.42;

  // Dim warm amber aged window backing (replaces glaring white unframed windowPaper slab!)
  const windowBacking = trackMat(
    new THREE.MeshStandardMaterial({
      map: windowBackTex,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  windowBacking.envMapIntensity = 0.25;

  const bronzeBell = v74Pool.bronzeBell;
  const lacquerDrum = v74Pool.lacquerDrum;
  const carvedDoor = cinnabarWood;
  const latticeWindow = windowBacking;
  const dougongTimber = darkTimber;
  const waterSurface = v74Pool.lotusWater;
  const lotusLeaf = v74Pool.lotusLeaf;
  const lotusPink = v74Pool.lotusPetal;

  // Guarantee zero accidental transparency, depth-write loss, or inverted culling on solid architecture
  const opaqueArchMats = [
    whiteMarble,
    plasterWall,
    plasterWarm,
    wallImperialRed,
    wallOchreHall,
    wallQuietStucco,
    wallInteriorWarm,
    windowBacking,
    cinnabarWood,
    darkTimber,
    jinzhuanFloor,
    stairTread,
    stairRiser,
    stoneRailing,
    bronzeBell,
    lacquerDrum,
    carvedDoor,
    latticeWindow,
    dougongTimber,
  ];
  for (const m of opaqueArchMats) {
    m.transparent = false;
    m.opacity = 1.0;
    m.depthWrite = true;
    m.depthTest = true;
    m.side = THREE.FrontSide;
    m.needsUpdate = true;
  }

  // Weathered imperial glazed ochre-gold tile (no metallic plastic sheen!)
  const goldRoofTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: goldRoofTex,
      color: 0xd4b67c,
      roughness: 0.46,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  goldRoofTile.envMapIntensity = 0.62;

  // Traditional matte slate-grey cylindrical roof tile
  const greyRoofTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: greyRoofTex,
      color: 0x7a838a,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  greyRoofTile.envMapIntensity = 0.5;

  const gildedBronze = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc99638,
      roughness: 0.28,
      metalness: 0.82,
    }),
  );
  const lanternGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd890,
      emissive: new THREE.Color(0xff9a2e),
      emissiveIntensity: 1.5,
      roughness: 0.35,
      metalness: 0.0,
    }),
  );
  const pineTrunk = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x523e2c,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const pineFoliage = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x365237,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const bambooFoliage = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x527240,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  const rockStone = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x75736b,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  // Textured weathered Han-Buddhist monastery enclosure wall (opaque FrontSide)
  const boundaryWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: perimeterWallTex,
      color: 0xd8cab2,
      roughness: 0.94,
      metalness: 0.0,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    }),
  );
  boundaryWall.envMapIntensity = 0.4;
  const cushionFabric = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x82241b,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const incenseGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff7b2c,
      emissive: new THREE.Color(0xff5a12),
      emissiveIntensity: 2.2,
      roughness: 0.4,
    }),
  );

  return {
    terrain,
    graniteImperial,
    graniteFlagstone,
    bluestone,
    cloisterStone,
    mountainGranite,
    mountainEarth,
    bambooMossStone,
    courtyardPlaza,
    whiteMarble,
    plasterWall,
    plasterWarm,
    wallImperialRed,
    wallOchreHall,
    wallQuietStucco,
    wallInteriorWarm,
    windowBacking,
    cinnabarWood,
    darkTimber,
    goldRoofTile,
    greyRoofTile,
    gildedBronze,
    stoneRailing,
    waterSurface,
    lanternGlow,
    pineTrunk,
    pineFoliage,
    bambooFoliage,
    rockStone,
    boundaryWall,
    jinzhuanFloor,
    stairTread,
    stairRiser,
    bronzeBell,
    lacquerDrum,
    carvedDoor,
    latticeWindow,
    dougongTimber,
    cushionFabric,
    incenseGlow,
    lotusPink,
    lotusLeaf,
    statues: v74Pool.statues,
    v74Pool,
    getPlaqueMaterial: (title: string) => v74Pool.getPlaqueMaterial(title),
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      ownMats.forEach((m) => m.dispose());
      v74Pool.dispose();
    },
  };
}
