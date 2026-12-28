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
  roadPathStone?: THREE.MeshStandardMaterial;
  roadPathImperial?: THREE.MeshStandardMaterial;
  roadPathMountain?: THREE.MeshStandardMaterial;
  whiteMarble: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  plasterWarm: THREE.MeshStandardMaterial;
  wallImperialRed: THREE.MeshStandardMaterial;
  wallImperialYellow: THREE.MeshStandardMaterial;
  wallGreyBrick: THREE.MeshStandardMaterial;
  darkCharcoalStone: THREE.MeshStandardMaterial;
  wallOchreHall: THREE.MeshStandardMaterial;
  wallQuietStucco: THREE.MeshStandardMaterial;
  wallInteriorWarm: THREE.MeshStandardMaterial;
  windowBacking: THREE.MeshStandardMaterial;
  darkRecess: THREE.MeshStandardMaterial;
  goldenNicheColumn: THREE.MeshStandardMaterial;
  cofferedWoodCeiling: THREE.MeshStandardMaterial;
  maroonPolishedFloor: THREE.MeshStandardMaterial;
  saffronAltarDrape: THREE.MeshStandardMaterial;
  crystalChandelierGlow: THREE.MeshStandardMaterial;
  paleStoneFloor: THREE.MeshStandardMaterial;
  redLacquerLion: THREE.MeshStandardMaterial;
  polychromeArchitrave: THREE.MeshStandardMaterial;
  guanyinCobaltBlue: THREE.MeshStandardMaterial;
  guanyinGoldDome: THREE.MeshStandardMaterial;
  guanyinSkyMural: THREE.MeshStandardMaterial;
  guanyinCreamFloor: THREE.MeshStandardMaterial;
  guanyinYellowDrape: THREE.MeshStandardMaterial;
  dizangClerestoryLattice: THREE.MeshStandardMaterial;
  dizangUpperBlackPlaque: THREE.MeshStandardMaterial;
  dizangValanceBanner: THREE.MeshStandardMaterial;
  sutraOrangeRoofTile: THREE.MeshStandardMaterial;
  sutraRedBrick: THREE.MeshStandardMaterial;
  sutraLapisBack: THREE.MeshStandardMaterial;
  sutraDadoMandala: THREE.MeshStandardMaterial;
  sutraDragonCornice: THREE.MeshStandardMaterial;
  sutraGoldBundle: THREE.MeshStandardMaterial;
  cinnabarWood: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
  goldRoofTile: THREE.MeshStandardMaterial;
  goldRoofImperial: THREE.MeshStandardMaterial;
  greenRoofTile: THREE.MeshStandardMaterial;
  greyRoofTile: THREE.MeshStandardMaterial;
  xuanziFrieze: THREE.MeshStandardMaterial;
  spiritWallBrick?: THREE.MeshStandardMaterial;
  spiritWallDiamond?: THREE.MeshStandardMaterial;
  spiritWallFrieze?: THREE.MeshStandardMaterial;
  spiritWallMedallionCenter?: THREE.MeshStandardMaterial;
  spiritWallMedallionSide?: THREE.MeshStandardMaterial;
  spiritWallSpandrel?: THREE.MeshStandardMaterial;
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
  getCoupletMaterial: (text: string) => THREE.MeshStandardMaterial;
  getGateBlueCoupletMaterial: (text: string) => THREE.MeshStandardMaterial;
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
 * Traditional Han-Buddhist temple plaza paving matching reference photo:
 * Crisp running-bond (工字错缝) rectangular warm/cool light-gray ashlar granite slabs,
 * distinct dark charcoal recessed mortar joints, fine crystalline salt-and-pepper grain,
 * and subtle bevelled stone edges.
 */
function drawCourtyardPlazaStone(ctx: CanvasRenderingContext2D, s: number) {
  // Deep dark charcoal mortar joints for crisp rhythmic grid readability
  ctx.fillStyle = "#2b2926";
  ctx.fillRect(0, 0, s, s);

  const cols = 4;
  const rows = 8; // 2:1 elongated rectangular running-bond granite slabs
  const cw = s / cols;
  const ch = s / rows;
  const gapX = Math.max(3, Math.round(s * 0.0042));
  const gapY = Math.max(3, Math.round(s * 0.0052));
  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = [
    "#9c9a95",
    "#a4a29c",
    "#918f8a",
    "#99958e",
    "#aba8a1",
    "#8b8984",
    "#9f9d99",
    "#94928e",
  ];
  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offX;
      const y = r * ch;
      const baseHex = palette[Math.floor(rand() * palette.length)];
      const col = new THREE.Color(baseHex).offsetHSL(
        (rand() - 0.5) * 0.01,
        (rand() - 0.5) * 0.018,
        (rand() - 0.5) * 0.05,
      );
      const sx = x + gapX;
      const sy = y + gapY;
      const sw = cw - gapX * 2;
      const sh = ch - gapY * 2;
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(sx, sy, sw, sh);

      // Subtle internal flame-finished / dressed granite tonal wash
      const g = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      g.addColorStop(0, "rgba(255,254,250,0.06)");
      g.addColorStop(0.55, "rgba(0,0,0,0.0)");
      g.addColorStop(1, "rgba(28,26,24,0.08)");
      ctx.fillStyle = g;
      ctx.fillRect(sx, sy, sw, sh);

      // Fine bush-hammered salt-and-pepper granite grain
      for (let i = 0; i < 42; i++) {
        const px = sx + rand() * sw;
        const py = sy + rand() * sh;
        const pw = 1.5 + rand() * 3.0;
        const ph = 1.2 + rand() * 2.2;
        ctx.fillStyle =
          rand() > 0.48
            ? `rgba(240,238,232,${(0.05 + rand() * 0.09).toFixed(3)})`
            : `rgba(42,40,37,${(0.06 + rand() * 0.1).toFixed(3)})`;
        ctx.fillRect(px, py, pw, ph);
      }

      // Crisp chiselled chamfer edge highlight & recessed shadow
      ctx.fillStyle = "rgba(255,252,245,0.11)";
      ctx.fillRect(sx, sy, sw, 2);
      ctx.fillRect(sx, sy, 2, sh);
      ctx.fillStyle = "rgba(24,22,20,0.16)";
      ctx.fillRect(sx, sy + sh - 2, sw, 2);
      ctx.fillRect(sx + sw - 2, sy, 2, sh);
    }
  }
}

function drawCourtyardPlazaBump(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#181818"; // deeply recessed mortar seams
  ctx.fillRect(0, 0, s, s);
  const cols = 4;
  const rows = 8;
  const cw = s / cols;
  const ch = s / rows;
  const gapX = Math.max(3, Math.round(s * 0.0042));
  const gapY = Math.max(3, Math.round(s * 0.0052));
  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const sx = c * cw + offX + gapX;
      const sy = r * ch + gapY;
      const sw = cw - gapX * 2;
      const sh = ch - gapY * 2;
      const v = Math.floor(205 + (rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(sx, sy, sw, sh);
      for (let i = 0; i < 28; i++) {
        const pv = Math.floor(185 + rand() * 52);
        ctx.fillStyle = `rgba(${pv},${pv},${pv},0.45)`;
        ctx.fillRect(sx + rand() * sw, sy + rand() * sh, 2 + rand() * 3, 2 + rand() * 3);
      }
    }
  }
}

/**
 * Traditional Han-Buddhist monastery stone pathway matching reference photo:
 * Outer smooth dressed granite curb bands (`压边长条石`), smooth central spine runner
 * (`中轴平条石`), and two flanking bays of staggered weathered rectangular flagstones
 * (`两侧横铺错缝石板`) with crisp dark recessed mortar seams & occasional warm stone slabs.
 */
function drawTempleRoadStone(
  ctx: CanvasRenderingContext2D,
  s: number,
  variant: "standard" | "imperial" | "mountain" = "standard",
) {
  // Deep charcoal recessed stone joints
  ctx.fillStyle = "#2d2c26";
  ctx.fillRect(0, 0, s, s);

  let seed = variant === "imperial" ? 2109 : variant === "mountain" ? 4413 : 5827;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const paintStoneSlab = (
    x: number,
    y: number,
    w: number,
    h: number,
    baseHex: string,
    grainAmt: number,
    isSmoothBand: boolean,
  ) => {
    const col = new THREE.Color(baseHex).offsetHSL(
      (rand() - 0.5) * 0.012,
      (rand() - 0.5) * 0.025,
      (rand() - 0.5) * (isSmoothBand ? 0.032 : 0.065),
    );
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(x, y, w, h);

    // Subtle worn sheen / weathering across stone slab
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "rgba(255,253,245,0.06)");
    g.addColorStop(0.5, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(26,24,20,0.11)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Granite / dressed-stone pitting & mineral flecks
    const count = Math.round(grainAmt * ((w * h) / (s * s)) * 2200);
    for (let i = 0; i < count; i++) {
      const px = x + rand() * w;
      const py = y + rand() * h;
      const pw = 1.4 + rand() * 3.6;
      const ph = 1.2 + rand() * 2.6;
      ctx.fillStyle =
        rand() > 0.5
          ? `rgba(232,229,220,${(0.05 + rand() * 0.08).toFixed(3)})`
          : `rgba(38,36,30,${(0.07 + rand() * 0.11).toFixed(3)})`;
      ctx.fillRect(px, py, pw, ph);
    }

    // Subtle darker worn border seam bevel
    ctx.fillStyle = "rgba(255,252,244,0.09)";
    ctx.fillRect(x, y, w, 2);
    ctx.fillRect(x, y, 2, h);
    ctx.fillStyle = "rgba(24,23,19,0.19)";
    ctx.fillRect(x, y + h - 2.5, w, 2.5);
    ctx.fillRect(x + w - 2.5, y, 2.5, h);
  };

  // Band proportions across U (road width): left curb | left bay | center spine | right bay | right curb
  const curbW = variant === "imperial" ? s * 0.085 : s * 0.095;
  const spineW = variant === "imperial" ? s * 0.16 : s * 0.125;
  const spineX = (s - spineW) * 0.5;
  const leftBayX = curbW;
  const leftBayW = spineX - curbW;
  const rightBayX = spineX + spineW;
  const rightBayW = s - curbW - rightBayX;
  const seam = Math.max(8, Math.round(s * 0.0115));

  const curbColor = variant === "imperial" ? "#9d9b95" : variant === "mountain" ? "#84827c" : "#8f8e88";
  const spineColor = variant === "imperial" ? "#a6a49d" : variant === "mountain" ? "#8d8b85" : "#979690";

  // 1. Left & right continuous dressed granite curbs (`压边长条石`)
  const curbSegs = 2;
  for (let i = 0; i < curbSegs; i++) {
    const segH = s / curbSegs;
    const cy = i * segH;
    paintStoneSlab(seam * 0.5, cy + seam * 0.5, curbW - seam, segH - seam, curbColor, 0.75, true);
    paintStoneSlab(
      s - curbW + seam * 0.5,
      ((cy + segH * 0.35) % s) + seam * 0.5,
      curbW - seam,
      segH - seam,
      curbColor,
      0.75,
      true,
    );
    // Wrapped duplicate for seamless vertical repeat on right curb
    if ((cy + segH * 0.35) % s > segH) {
      paintStoneSlab(
        s - curbW + seam * 0.5,
        ((cy + segH * 0.35) % s) - s + seam * 0.5,
        curbW - seam,
        segH - seam,
        curbColor,
        0.75,
        true,
      );
    }
  }

  // 2. Central smooth dressed granite spine band (`中轴平条石`)
  const spineSegs = 2;
  for (let i = 0; i < spineSegs; i++) {
    const segH = s / spineSegs;
    const sy = i * segH;
    paintStoneSlab(
      spineX + seam * 0.5,
      sy + seam * 0.5,
      spineW - seam,
      segH - seam,
      spineColor,
      0.65,
      true,
    );
  }

  // 3. Flanking bays: staggered rectangular weathered flagstones (with rare warm sandstone accents!)
  const bayPalette =
    variant === "imperial"
      ? ["#8f8e88", "#807f79", "#98968f", "#7a7973", "#a28d73"]
      : variant === "mountain"
        ? ["#7a7872", "#6c6a64", "#84817a", "#66645e", "#8f7d69"]
        : ["#83827d", "#74736e", "#8d8c86", "#6f6e68", "#7b7973", "#9b856a"];

  const fillBay = (bx: number, bw: number, rows: number) => {
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      // Split each row into 2 staggered transverse rectangular slabs (sometimes 1 broad slab, sometimes 2 asymmetric)
      const splitRatio = rand() < 0.2 ? 1.0 : r % 2 === 0 ? 0.34 + rand() * 0.18 : 0.52 + rand() * 0.18;
      if (splitRatio >= 0.99) {
        const hex = bayPalette[Math.floor(rand() * (bayPalette.length - 1))];
        paintStoneSlab(bx + seam * 0.5, y + seam * 0.5, bw - seam, rh - seam, hex, 1.05, false);
      } else {
        const w1 = bw * splitRatio;
        const w2 = bw - w1;
        const hex1 =
          rand() < 0.14
            ? bayPalette[bayPalette.length - 1]
            : bayPalette[Math.floor(rand() * (bayPalette.length - 1))];
        const hex2 = bayPalette[Math.floor(rand() * (bayPalette.length - 1))];
        paintStoneSlab(bx + seam * 0.5, y + seam * 0.5, w1 - seam, rh - seam, hex1, 1.1, false);
        paintStoneSlab(bx + w1 + seam * 0.5, y + seam * 0.5, w2 - seam, rh - seam, hex2, 1.1, false);
      }
    }
  };
  fillBay(leftBayX, leftBayW, 8);
  fillBay(rightBayX, rightBayW, 8);

  // Subtle damp edge darkening immediately beside outer curbs & spine seams
  const leftEdge = ctx.createLinearGradient(0, 0, curbW * 1.4, 0);
  leftEdge.addColorStop(0, "rgba(38,40,32,0.22)");
  leftEdge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, curbW * 1.4, s);

  const rightEdge = ctx.createLinearGradient(s, 0, s - curbW * 1.4, 0);
  rightEdge.addColorStop(0, "rgba(38,40,32,0.22)");
  rightEdge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = rightEdge;
  ctx.fillRect(s - curbW * 1.4, 0, curbW * 1.4, s);
}

function drawTempleRoadBump(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#1a1a1a"; // deep joints
  ctx.fillRect(0, 0, s, s);
  const curbW = s * 0.095;
  const spineW = s * 0.125;
  const spineX = (s - spineW) * 0.5;
  const seam = Math.max(8, Math.round(s * 0.0115));
  ctx.fillStyle = "#d8d8d8";
  ctx.fillRect(seam * 0.5, seam * 0.5, curbW - seam, s * 0.5 - seam);
  ctx.fillRect(seam * 0.5, s * 0.5 + seam * 0.5, curbW - seam, s * 0.5 - seam);
  ctx.fillRect(s - curbW + seam * 0.5, seam * 0.5, curbW - seam, s * 0.5 - seam);
  ctx.fillRect(s - curbW + seam * 0.5, s * 0.5 + seam * 0.5, curbW - seam, s * 0.5 - seam);
  ctx.fillRect(spineX + seam * 0.5, seam * 0.5, spineW - seam, s * 0.5 - seam);
  ctx.fillRect(spineX + seam * 0.5, s * 0.5 + seam * 0.5, spineW - seam, s * 0.5 - seam);

  let seed = 5827;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const fillBayBump = (bx: number, bw: number, rows: number) => {
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const splitRatio = rand() < 0.2 ? 1.0 : r % 2 === 0 ? 0.34 + rand() * 0.18 : 0.52 + rand() * 0.18;
      if (splitRatio >= 0.99) {
        const v = Math.floor(195 + rand() * 35);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(bx + seam * 0.5, y + seam * 0.5, bw - seam, rh - seam);
      } else {
        const w1 = bw * splitRatio;
        const w2 = bw - w1;
        const v1 = Math.floor(190 + rand() * 40);
        const v2 = Math.floor(190 + rand() * 40);
        ctx.fillStyle = `rgb(${v1},${v1},${v1})`;
        ctx.fillRect(bx + seam * 0.5, y + seam * 0.5, w1 - seam, rh - seam);
        ctx.fillStyle = `rgb(${v2},${v2},${v2})`;
        ctx.fillRect(bx + w1 + seam * 0.5, y + seam * 0.5, w2 - seam, rh - seam);
      }
    }
  };
  fillBayBump(curbW, spineX - curbW, 8);
  fillBayBump(spineX + spineW, s - curbW - (spineX + spineW), 8);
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
 * Ancient forest flagstone mountain trail (`通天云径`) matching reference photo:
 * Rich dark reddish-brown mountain forest humus & damp mossy crevices tightly fitted
 * with irregular organic warm purplish-taupe / weathered sandstone stepping slabs.
 */
function drawMountainEarthTrail(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#48382e"; // dark damp mountain humus base between slabs
  ctx.fillRect(0, 0, s, s);
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Organic forest humus, fallen leaf loam & subtle damp shaded moss in crevices
  for (let i = 0; i < 420; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 8 + rand() * 26;
    const p = rand();
    ctx.fillStyle =
      p > 0.72
        ? "rgba(96, 68, 52, 0.28)"
        : p > 0.44
          ? "rgba(52, 42, 34, 0.30)"
          : p > 0.22
            ? "rgba(74, 86, 48, 0.24)"
            : "rgba(110, 86, 70, 0.18)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tightly fitted organic polygonal warm reddish-grey / taupe mountain flagstones
  const slabPalette = ["#8d7b74", "#96847a", "#7c6d67", "#877a72", "#9e8d82", "#726660", "#8e8078"];
  const rows = 5;
  const rh = s / rows;
  for (let r = 0; r < rows; r++) {
    const cols = rand() > 0.4 ? 2 : 3;
    let curX = (r % 2) * 18;
    for (let c = 0; c < cols; c++) {
      const targetW = s / cols;
      const cx = curX + targetW * 0.5;
      const cy = r * rh + rh * 0.5;
      curX += targetW;
      const hw = targetW * (0.42 + rand() * 0.04);
      const hh = rh * (0.39 + rand() * 0.05);
      const pts: Array<[number, number]> = [
        [cx - hw * (0.88 + rand() * 0.16), cy - hh * (0.68 + rand() * 0.26)],
        [cx - hw * (0.2 + rand() * 0.25), cy - hh * (0.88 + rand() * 0.14)],
        [cx + hw * (0.4 + rand() * 0.28), cy - hh * (0.8 + rand() * 0.2)],
        [cx + hw * (0.86 + rand() * 0.15), cy - hh * (0.3 + rand() * 0.35)],
        [cx + hw * (0.84 + rand() * 0.16), cy + hh * (0.5 + rand() * 0.32)],
        [cx + hw * (0.22 + rand() * 0.3), cy + hh * (0.84 + rand() * 0.15)],
        [cx - hw * (0.42 + rand() * 0.25), cy + hh * (0.8 + rand() * 0.18)],
        [cx - hw * (0.88 + rand() * 0.14), cy + hh * (0.38 + rand() * 0.3)],
      ];
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();

      // Dark outer crevice shadow
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(30, 26, 20, 0.55)";
      ctx.stroke();

      const col = new THREE.Color(slabPalette[Math.floor(rand() * slabPalette.length)]).offsetHSL(
        (rand() - 0.5) * 0.015,
        (rand() - 0.5) * 0.03,
        (rand() - 0.5) * 0.06,
      );
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fill();

      // Soft weathered grain on slab face
      ctx.save();
      ctx.clip();
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(230,218,208,0.08)" : "rgba(42,34,30,0.12)";
        ctx.fillRect(cx - hw + rand() * hw * 2, cy - hh + rand() * hh * 2, 3 + rand() * 14, 2 + rand() * 6);
      }
      ctx.restore();
    }
  }

  // Scattered tiny fallen needles & soil grit in crevices
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 160; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const ang = rand() * Math.PI * 2;
    const len = 5 + rand() * 11;
    ctx.strokeStyle = rand() > 0.45 ? "rgba(104, 72, 46, 0.42)" : "rgba(68, 80, 42, 0.42)";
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
  // Authentic weathered Chinese mountain-monastery red brick enclosure wall (`红墙灰瓦` - running-bond terracotta brick)
  // Pale weathered lime mortar bed showing cleanly between bricks
  ctx.fillStyle = "#b9ac9b";
  ctx.fillRect(0, 0, s, s);

  let seed = 8842;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Running-bond brick grid: 12 cols × 28 courses per tile (at repeat 2×1 on ~8×3m wall segments -> crisp readable red brick)
  const rows = 28;
  const cols = 12;
  const cellW = s / cols;
  const cellH = s / rows;
  const mortarX = Math.max(1.8, cellW * 0.068);
  const mortarY = Math.max(1.8, cellH * 0.145);

  const brickPalette = [
    [164, 68, 49], // sunlit terracotta vermilion
    [152, 58, 41], // classic monastery red brick
    [176, 79, 57], // warm fired brick red
    [138, 50, 36], // deeper weathered crimson-brick
    [159, 64, 46], // mid clay red
    [122, 46, 34], // kiln-darkened accent brick
    [168, 86, 62], // slightly sun-bleached dusty ochre-red
    [144, 56, 40], // balanced aged red
  ];

  // Subtle vertical mortar discoloration variance
  for (let i = 0; i < 650; i++) {
    const x = rand() * s;
    const y = rand() * s;
    ctx.fillStyle = rand() > 0.5 ? "rgba(74, 58, 46, 0.18)" : "rgba(225, 214, 198, 0.18)";
    ctx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 4);
  }

  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 1 ? cellW * 0.5 : 0;
    const y = r * cellH + mortarY * 0.5;
    const bh = cellH - mortarY;
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offsetX + mortarX * 0.5;
      const bw = cellW - mortarX;
      const pick = brickPalette[Math.floor(rand() * brickPalette.length)];
      const shift = Math.floor((rand() - 0.5) * 24);
      const rr = Math.max(70, Math.min(206, pick[0] + shift));
      const gg = Math.max(26, Math.min(126, pick[1] + Math.floor(shift * 0.52)));
      const bb = Math.max(20, Math.min(102, pick[2] + Math.floor(shift * 0.42)));

      // Soft bottom contact shadow inside mortar bed
      ctx.fillStyle = "rgba(52, 24, 18, 0.32)";
      ctx.fillRect(x + 0.5, y + bh - 0.5, bw, 1.8);

      // Brick face fill with slight kiln-fired tonal gradient
      const bg = ctx.createLinearGradient(x, y, x, y + bh);
      bg.addColorStop(0, `rgb(${Math.min(220, rr + 12)},${Math.min(140, gg + 7)},${Math.min(115, bb + 5)})`);
      bg.addColorStop(0.55, `rgb(${rr},${gg},${bb})`);
      bg.addColorStop(1, `rgb(${Math.max(52, rr - 16)},${Math.max(18, gg - 9)},${Math.max(14, bb - 7)})`);
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, bw, bh);

      // Occasional subtle dark edge chip or kiln scorch
      if (rand() < 0.24) {
        ctx.fillStyle = "rgba(44, 18, 12, 0.26)";
        ctx.fillRect(x + rand() * (bw * 0.55), y + rand() * (bh * 0.4), 3 + rand() * 8, 2 + rand() * 5);
      }
      // Faint sun-warmed face highlight
      if (rand() < 0.35) {
        ctx.fillStyle = "rgba(218, 146, 118, 0.14)";
        ctx.fillRect(x + 1, y + 0.6, bw * (0.45 + rand() * 0.4), Math.max(1.2, bh * 0.28));
      }
    }
  }

  // Authentic white mineral efflorescence (`返碱`) salt blooms & pale vertical patches matching reference photo
  for (let i = 0; i < 6; i++) {
    const px = (i === 0 ? 0.18 : rand()) * s;
    const py = s * (0.14 + rand() * 0.62);
    const rx = 18 + rand() * 34;
    const ry = 28 + rand() * 76;
    const g = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, "rgba(236, 229, 218, 0.34)");
    g.addColorStop(0.45, "rgba(228, 218, 204, 0.16)");
    g.addColorStop(1, "rgba(228, 218, 204, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(px - rx, py - ry, rx * 2, ry * 2);
  }
  for (let i = 0; i < 420; i++) {
    const fx = rand() * s;
    const fy = rand() * s;
    // Concentrate specks near left weathered zone & upper middle like photo
    const cluster = Math.exp(-Math.pow((fx / s - 0.19) * 5.2, 2)) + 0.32;
    if (rand() > Math.min(1, cluster)) continue;
    ctx.fillStyle = `rgba(240, 234, 224, ${0.14 + rand() * 0.28})`;
    ctx.fillRect(fx, fy, 1.5 + rand() * 4.5, 1.2 + rand() * 3.5);
  }

  // Fine mineral terracotta grain across bricks & mortar
  for (let i = 0; i < 4200; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const sz = rand() > 0.8 ? 2 : 1;
    ctx.fillStyle = rand() > 0.45 ? "rgba(42, 16, 12, 0.11)" : "rgba(234, 188, 164, 0.08)";
    ctx.fillRect(x, y, sz, sz);
  }

  // Subtle rainwater shadow directly beneath the dark grey tile coping (`灰瓦压顶阴影`)
  const topShadow = ctx.createLinearGradient(0, 0, 0, s * 0.14);
  topShadow.addColorStop(0.0, "rgba(32, 16, 12, 0.56)");
  topShadow.addColorStop(0.45, "rgba(46, 22, 16, 0.24)");
  topShadow.addColorStop(1.0, "rgba(46, 22, 16, 0.0)");
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, s, s * 0.14);

  // Soft vertical rainwater drip streaks descending from coping eaves
  for (let i = 0; i < 26; i++) {
    const sx = rand() * s;
    const sw = 2 + rand() * 7;
    const sh = 38 + rand() * 145;
    const sg = ctx.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, "rgba(38, 20, 14, 0.26)");
    sg.addColorStop(0.55, "rgba(48, 24, 16, 0.08)");
    sg.addColorStop(1, "rgba(48, 24, 16, 0.0)");
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 0, sw, sh);
  }

  // Warm dusty sandy-ochre lower foot weathering & subtle dampness along the stone plinth
  const botDust = ctx.createLinearGradient(0, s * 0.82, 0, s);
  botDust.addColorStop(0.0, "rgba(148, 124, 92, 0.0)");
  botDust.addColorStop(0.55, "rgba(136, 112, 82, 0.28)");
  botDust.addColorStop(1.0, "rgba(92, 76, 56, 0.52)");
  ctx.fillStyle = botDust;
  ctx.fillRect(0, s * 0.82, s, s * 0.18);
}

function drawPerimeterWallBump(ctx: CanvasRenderingContext2D, s: number) {
  // Recessed mortar lines (dark) and raised terracotta brick faces (bright) for crisp raking sunlight
  ctx.fillStyle = "#363636";
  ctx.fillRect(0, 0, s, s);
  let seed = 8842;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const rows = 28;
  const cols = 12;
  const cellW = s / cols;
  const cellH = s / rows;
  const mortarX = Math.max(1.8, cellW * 0.068);
  const mortarY = Math.max(1.8, cellH * 0.145);
  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 1 ? cellW * 0.5 : 0;
    const y = r * cellH + mortarY * 0.5;
    const bh = cellH - mortarY;
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offsetX + mortarX * 0.5;
      const bw = cellW - mortarX;
      const v = Math.floor(195 + (rand() - 0.5) * 46);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, bw, bh);
    }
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
 * Weathered Jiangnan traditional blue-grey ashlar brick masonry (`青砖墙`)
 * matching the reference #01 山门殿 masonry piers and flanking wing walls.
 */
function drawGreyTempleBrick(ctx: CanvasRenderingContext2D, s: number) {
  ctx.fillStyle = "#5f625d";
  ctx.fillRect(0, 0, s, s);
  const cols = 4;
  const rows = 10;
  const cw = s / cols;
  const ch = s / rows;
  const gap = 2.2;
  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = ["#80837d", "#898c85", "#767a74", "#8e9089", "#7c7f7a"];
  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offX;
      const y = r * ch;
      const base = new THREE.Color(palette[Math.floor(rand() * palette.length)]);
      base.offsetHSL(0, (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06);
      ctx.fillStyle = `#${base.getHexString()}`;
      ctx.fillRect(x + gap, y + gap, cw - gap * 2, ch - gap * 2);
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,250,0.045)" : "rgba(20,24,20,0.055)";
      ctx.fillRect(x + gap, y + gap, cw - gap * 2, 2);
    }
  }
}

/**
 * Warm dimmed aged amber-parchment lattice window backing (`窗棂内衬`):
 * Eliminates harsh chalk-white glowing boxes on exterior walls while keeping warm interior depth.
 */
function drawWindowPaperBacking(ctx: CanvasRenderingContext2D, s: number) {
  // Warm translucent oiled mulberry paper (`透光宣纸窗棂`): sunlit honey-cream center glowing softly through delicate perimeter shade
  const baseGrad = ctx.createLinearGradient(0, 0, 0, s);
  baseGrad.addColorStop(0.0, "#b99156");
  baseGrad.addColorStop(0.28, "#e2c48a");
  baseGrad.addColorStop(0.62, "#f0d8a6");
  baseGrad.addColorStop(1.0, "#b48a4f");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, s, s);

  // Soft interior candle/skylight halo suggesting real sanctuary depth behind translucent paper
  const glow = ctx.createRadialGradient(s * 0.5, s * 0.46, s * 0.06, s * 0.5, s * 0.48, s * 0.56);
  glow.addColorStop(0.0, "rgba(255, 246, 214, 0.52)");
  glow.addColorStop(0.45, "rgba(248, 214, 146, 0.24)");
  glow.addColorStop(1.0, "rgba(96, 62, 28, 0.30)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s, s);

  // Faint silhouetted interior horizontal transom bars for authentic layered depth from outside
  ctx.fillStyle = "rgba(88, 56, 28, 0.14)";
  ctx.fillRect(0, s * 0.32, s, s * 0.025);
  ctx.fillRect(0, s * 0.68, s, s * 0.025);
  ctx.fillRect(s * 0.49, 0, s * 0.02, s);

  // Subtle handmade mulberry paper fibers & oiled sheen variation
  let seed = 6611;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = rand() > 0.46 ? "rgba(255,248,228,0.14)" : "rgba(130,88,42,0.09)";
    ctx.fillRect(rand() * s, rand() * s, 6 + rand() * 24, 1 + rand() * 3.5);
  }
}

/**
 * Traditional Han-Buddhist Xuanzi polychrome eave architrave frieze (`旋子彩绘额枋`):
 * Mineral blue-green ground, vermilion/ochre border lines, gilded lotus-scroll medallions (`旋花`).
 */
function drawXuanziFrieze(ctx: CanvasRenderingContext2D, s: number) {
  // Deep mineral azurite-malachite base ground
  ctx.fillStyle = "#1d464d";
  ctx.fillRect(0, 0, s, s);
  // Top & bottom vermilion/ochre & gold framing bands
  ctx.fillStyle = "#7a2c22";
  ctx.fillRect(0, 0, s, s * 0.14);
  ctx.fillRect(0, s * 0.86, s, s * 0.14);
  ctx.fillStyle = "#c89d42";
  ctx.fillRect(0, s * 0.14, s, s * 0.05);
  ctx.fillRect(0, s * 0.81, s, s * 0.05);
  // Central malachite jade horizontal band
  ctx.fillStyle = "#265d4f";
  ctx.fillRect(0, s * 0.24, s, s * 0.52);

  // Rhythmic Xuanzi lotus medallions (`旋花`) along the beam
  const count = 4;
  const step = s / count;
  for (let i = 0; i < count; i++) {
    const cx = (i + 0.5) * step;
    const cy = s * 0.5;
    const r = s * 0.21;
    // Outer white-gold ring
    ctx.strokeStyle = "#d9be78";
    ctx.lineWidth = Math.max(2, s * 0.015);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    // Swirling lotus petals
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      ctx.fillStyle = p % 2 === 0 ? "#c89d42" : "#3a7d6a";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gilded floral heart
    ctx.fillStyle = "#dfb353";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    // Flanking divider brackets
    ctx.strokeStyle = "#c89d42";
    ctx.lineWidth = Math.max(1.5, s * 0.012);
    const dx = i * step;
    ctx.beginPath();
    ctx.moveTo(dx, s * 0.22);
    ctx.lineTo(dx, s * 0.78);
    ctx.stroke();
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
  const goldRoofImperialTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawRoofTiles(c, s, "#d99e1a", "#8e5c0a", "#f2c94c"), 4, 2, maxAnisotropy),
  );
  const greenRoofTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawRoofTiles(c, s, "#235c47", "#143628", "#3a8569"), 4, 2, maxAnisotropy),
  );
  const greyRoofTex = trackTex(
    makeCanvasTexture(256, (c, s) => drawRoofTiles(c, s, "#454c52", "#262b2f", "#606870"), 4, 2, maxAnisotropy),
  );
  const xuanziFriezeTex = trackTex(
    makeCanvasTexture(512, drawXuanziFrieze, 3, 1, maxAnisotropy),
  );
  const perimeterWallTex = trackTex(
    makeCanvasTexture(512, drawPerimeterWallPlaster, 2, 1, maxAnisotropy),
  );
  const perimeterWallBumpTex = trackTex(
    makeCanvasTexture(512, drawPerimeterWallBump, 2, 1, maxAnisotropy),
  );
  perimeterWallBumpTex.colorSpace = THREE.NoColorSpace;
  const courtyardPlazaTex = trackTex(
    makeCanvasTexture(1024, drawCourtyardPlazaStone, 1, 1, maxAnisotropy),
  );
  const courtyardPlazaBumpTex = trackTex(
    makeCanvasTexture(1024, drawCourtyardPlazaBump, 1, 1, maxAnisotropy),
  );
  courtyardPlazaBumpTex.colorSpace = THREE.NoColorSpace;
  const roadPathStoneTex = trackTex(
    makeCanvasTexture(1024, (c, s) => drawTempleRoadStone(c, s, "standard"), 1, 1, maxAnisotropy),
  );
  const roadPathImperialTex = trackTex(
    makeCanvasTexture(1024, (c, s) => drawTempleRoadStone(c, s, "imperial"), 1, 1, maxAnisotropy),
  );
  const roadPathMountainTex = trackTex(
    makeCanvasTexture(1024, (c, s) => drawTempleRoadStone(c, s, "mountain"), 1, 1, maxAnisotropy),
  );
  const roadPathBumpTex = trackTex(
    makeCanvasTexture(1024, drawTempleRoadBump, 1, 1, maxAnisotropy),
  );
  roadPathBumpTex.colorSpace = THREE.NoColorSpace;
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
  const imperialYellowTex = trackTex(
    makeCanvasTexture(
      256,
      (c, s) => drawTemplePlasterStucco(c, s, "#cfaa2e", "#ddb838", "#bc9826", 5),
      2,
      1,
      maxAnisotropy,
    ),
  );
  const greyBrickTex = trackTex(
    makeCanvasTexture(256, drawGreyTempleBrick, 2, 2, maxAnisotropy),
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
      color: 0xd6cec5,
      roughness: 0.94,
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
      bumpMap: courtyardPlazaBumpTex,
      bumpScale: 0.032,
      color: 0xe6e4df,
      roughness: 0.87,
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
  courtyardPlaza.envMapIntensity = 0.48;

  // Dedicated 3-band formal temple pathway materials (curbs + staggered weathered flagstones + center spine)
  const roadPathStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadPathStoneTex,
      bumpMap: roadPathBumpTex,
      bumpScale: 0.048,
      color: 0xd0cec8,
      roughness: 0.88,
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
  roadPathStone.envMapIntensity = 0.45;
  const roadPathImperial = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadPathImperialTex,
      bumpMap: roadPathBumpTex,
      bumpScale: 0.046,
      color: 0xd6d4cd,
      roughness: 0.86,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  roadPathImperial.envMapIntensity = 0.48;
  const roadPathMountain = trackMat(
    new THREE.MeshStandardMaterial({
      map: roadPathMountainTex,
      bumpMap: roadPathBumpTex,
      bumpScale: 0.048,
      color: 0xcfcac1,
      roughness: 0.89,
      metalness: 0.01,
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
  roadPathMountain.envMapIntensity = 0.46;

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

  const wallImperialYellow = trackMat(
    new THREE.MeshStandardMaterial({
      map: imperialYellowTex,
      color: 0xffffff,
      roughness: 0.91,
      metalness: 0.0,
    }),
  );
  wallImperialYellow.envMapIntensity = 0.4;

  const wallGreyBrick = trackMat(
    new THREE.MeshStandardMaterial({
      map: greyBrickTex,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  wallGreyBrick.envMapIntensity = 0.42;

  const charcoalStoneTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#3a3a37";
      ctx.fillRect(0, 0, s, s);
      const rng = (i: number) => Math.sin(i * 91.7 + 14.3) * 0.5 + 0.5;
      const rows = 4;
      const rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const offset = (r % 2) * 128;
        for (let c = -1; c < 3; c++) {
          const x0 = c * 256 + offset;
          const v = 50 + Math.floor(rng(r * 13 + c * 7) * 20);
          ctx.fillStyle = `rgb(${v},${v},${v - 3})`;
          ctx.fillRect(x0 + 3, y0 + 3, 250, rowH - 6);
          // Subtle aged stone mottling
          for (let k = 0; k < 28; k++) {
            const dx = x0 + 6 + rng(r * 31 + c * 17 + k) * 240;
            const dy = y0 + 6 + rng(r * 47 + c * 23 + k * 2) * (rowH - 12);
            const dv = 40 + Math.floor(rng(k * 9 + r) * 32);
            ctx.fillStyle = `rgba(${dv},${dv},${dv - 2},0.35)`;
            ctx.fillRect(dx, dy, 12 + rng(k) * 18, 6 + rng(k + 3) * 10);
          }
        }
        ctx.fillStyle = "rgba(22,22,20,0.68)";
        ctx.fillRect(0, y0, s, 4);
      }
      // Subtle vertical mortar seams
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const offset = (r % 2) * 128;
        ctx.fillStyle = "rgba(22,22,20,0.62)";
        for (let c = 0; c < 3; c++) {
          ctx.fillRect((c * 256 + offset) % s, y0, 4, rowH);
        }
      }
    },
    3,
    1,
    maxAnisotropy,
  );
  trackTex(charcoalStoneTex);

  const darkCharcoalStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: charcoalStoneTex,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.03,
    }),
  );
  darkCharcoalStone.envMapIntensity = 0.36;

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

  // Translucent warm backlit rice-paper window backing (opaque FrontSide w/ soft glowing emissiveMap + sky gleam)
  const windowBacking = trackMat(
    new THREE.MeshStandardMaterial({
      map: windowBackTex,
      emissive: 0xffd28c,
      emissiveMap: windowBackTex,
      emissiveIntensity: 0.48,
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.04,
    }),
  );
  windowBacking.envMapIntensity = 0.65;

  // Deep shadowy temple interior backing for crimson `隔扇门` lattice grilles & circular stone medallions
  const darkRecess = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16110e,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  darkRecess.envMapIntensity = 0.1;

  // Repeating golden relief mini-Buddha / lotus lattice texture for #03 twin colossal columns (`千佛鎏金盘柱`)
  const goldenNicheTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#b88a28";
      ctx.fillRect(0, 0, s, s);
      const cols = 8;
      const rows = 10;
      const cw = s / cols;
      const ch = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * ch;
          // Recessed golden niche frame
          ctx.fillStyle = "#7a5412";
          ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
          // Warm gold inner arch highlight
          ctx.fillStyle = "#e6be58";
          ctx.beginPath();
          ctx.arc(x + cw * 0.5, y + ch * 0.44, cw * 0.28, Math.PI, 0);
          ctx.lineTo(x + cw * 0.78, y + ch - 6);
          ctx.lineTo(x + cw * 0.22, y + ch - 6);
          ctx.closePath();
          ctx.fill();
          // Tiny relief seated figure silhouette inside each golden niche
          ctx.fillStyle = "#fff1b8";
          ctx.beginPath();
          ctx.arc(x + cw * 0.5, y + ch * 0.42, cw * 0.13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(x + cw * 0.34, y + ch * 0.54, cw * 0.32, ch * 0.26);
          // Raised gold horizontal & vertical bead borders
          ctx.strokeStyle = "#f2d274";
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
        }
      }
    },
    3,
    4,
    maxAnisotropy,
  );
  trackTex(goldenNicheTex);
  const goldenNicheColumn = trackMat(
    new THREE.MeshStandardMaterial({
      map: goldenNicheTex,
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.72,
    }),
  );
  goldenNicheColumn.envMapIntensity = 0.85;

  // Warm golden-oak recessed wood panel texture for #03 coffered ceiling bays
  const cofferWoodTex = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = "#a88351";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        const y = (i / 42) * s;
        ctx.fillStyle = i % 2 === 0 ? "rgba(128,92,48,0.22)" : "rgba(218,186,128,0.18)";
        ctx.fillRect(0, y, s, 4 + (i % 3));
      }
      ctx.strokeStyle = "rgba(82,56,28,0.45)";
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, s - 16, s - 16);
    },
    2,
    2,
    maxAnisotropy,
  );
  trackTex(cofferWoodTex);
  const cofferedWoodCeiling = trackMat(
    new THREE.MeshStandardMaterial({
      map: cofferWoodTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  // Mirror-polished deep burgundy-brown floor matching #03 interior photo
  const maroonFloorTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#52322d";
      ctx.fillRect(0, 0, s, s);
      const step = 128;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const jitter = Math.sin(r * 19 + c * 31) * 7;
          ctx.fillStyle = `rgb(${84 + jitter},${52 + jitter * 0.6},${46 + jitter * 0.5})`;
          ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
        }
      }
      ctx.strokeStyle = "rgba(38,22,20,0.48)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
    },
    8,
    5,
    maxAnisotropy,
  );
  trackTex(maroonFloorTex);
  const maroonPolishedFloor = trackMat(
    new THREE.MeshStandardMaterial({
      map: maroonFloorTex,
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.14,
    }),
  );
  maroonPolishedFloor.envMapIntensity = 0.72;

  // Pleated saffron-yellow brocade drape for #03 side offering tables (`明黄幡帷经案`)
  const saffronDrapeTex = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = "#e3a622";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, "rgba(130,78,6,0.34)");
        g.addColorStop(0.5, "rgba(255,224,118,0.28)");
        g.addColorStop(1, "rgba(130,78,6,0.34)");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, s);
      }
      ctx.fillStyle = "#b8241d";
      ctx.fillRect(0, 0, s, 26);
      ctx.fillStyle = "#f4cb54";
      ctx.fillRect(0, 26, s, 8);
    },
    3,
    1,
    maxAnisotropy,
  );
  trackTex(saffronDrapeTex);
  const saffronAltarDrape = trackMat(
    new THREE.MeshStandardMaterial({
      map: saffronDrapeTex,
      color: 0xffffff,
      roughness: 0.76,
      metalness: 0.08,
    }),
  );

  // Warm radiant golden-champagne faceted crystal dome for #03 centerpiece chandelier
  const crystalChandelierGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff1c9,
      emissive: new THREE.Color(0xffcc68),
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.25,
    }),
  );

  // Polished pale-grey stone floor matching #02 天王殿 interior photo
  const paleStoneFloorTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#b5b7b5";
      ctx.fillRect(0, 0, s, s);
      const step = 128;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const jitter = Math.sin(r * 23 + c * 17) * 8;
          const v = Math.floor(178 + jitter);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 1})`;
          ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
        }
      }
      ctx.strokeStyle = "rgba(95,98,96,0.42)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
    },
    7,
    4,
    maxAnisotropy,
  );
  trackTex(paleStoneFloorTex);
  const paleStoneFloor = trackMat(
    new THREE.MeshStandardMaterial({
      map: paleStoneFloorTex,
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.12,
    }),
  );
  paleStoneFloor.envMapIntensity = 0.68;

  // Glossy vermilion-red lacquer material for #02 天王殿 interior sitting guardian lions
  const redLacquerLion = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb81d22,
      roughness: 0.26,
      metalness: 0.16,
    }),
  );
  redLacquerLion.envMapIntensity = 0.65;

  // Vivid Imperial blue/red/white/emerald painted beam architrave (`蓝红白彩绘额枋`) for #04 观音殿 exterior
  const polychromeArchTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      // Crisp imperial cobalt-blue base ground
      ctx.fillStyle = "#163d86";
      ctx.fillRect(0, 0, s, s);
      // Top & bottom vermilion & gold framing rails
      ctx.fillStyle = "#a61e1a";
      ctx.fillRect(0, 0, s, 28);
      ctx.fillRect(0, s - 28, s, 28);
      ctx.fillStyle = "#e8bc48";
      ctx.fillRect(0, 28, s, 10);
      ctx.fillRect(0, s - 38, s, 10);
      // Crisp white inner band panels with green/blue/red scroll medallions
      const panelW = s / 2;
      for (let p = 0; p < 2; p++) {
        const px = p * panelW;
        // White-ivory scroll frame inset
        ctx.fillStyle = "#ece9df";
        ctx.fillRect(px + 20, 56, panelW - 40, s - 112);
        // Emerald-green horizontal middle band
        ctx.fillStyle = "#1e7a56";
        ctx.fillRect(px + 26, 78, panelW - 52, s - 156);
        // Cobalt blue heart lozenge
        ctx.fillStyle = "#1646a0";
        ctx.fillRect(px + 42, 92, panelW - 84, s - 184);
        // Radiant lotus scroll rosettes in white/gold/red
        const cx = px + panelW * 0.5;
        const cy = s * 0.5;
        ctx.strokeStyle = "#f4f2ec";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, 46, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          ctx.fillStyle = k % 2 === 0 ? "#c62822" : "#e8bd4a";
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * 28, cy + Math.sin(ang) * 28, 12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#f8f4e8";
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        // Red vertical beam cap divider with gold dot trim
        ctx.fillStyle = "#9c1e1a";
        ctx.fillRect(px, 38, 16, s - 76);
        ctx.fillStyle = "#efd062";
        ctx.fillRect(px + 4, 48, 8, s - 96);
      }
    },
    3,
    1,
    maxAnisotropy,
  );
  trackTex(polychromeArchTex);
  const polychromeArchitrave = trackMat(
    new THREE.MeshStandardMaterial({
      map: polychromeArchTex,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );
  polychromeArchitrave.envMapIntensity = 0.45;

  // Vibrant cobalt-blue lacquer for #04 观音殿 front gable trefoil pendant (`宝蓝悬鱼`)
  const guanyinCobaltBlue = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1652c4,
      roughness: 0.34,
      metalness: 0.14,
    }),
  );
  guanyinCobaltBlue.envMapIntensity = 0.6;

  // Concentric golden Thousand-Buddha caisson dome texture (`金色同心圆藻井穹顶`) for #04 interior
  const guanyinGoldDomeTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      const cx = s * 0.5;
      const cy = s * 0.5;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, s * 0.5);
      grad.addColorStop(0.0, "#fff4b0");
      grad.addColorStop(0.28, "#f5cf52");
      grad.addColorStop(0.75, "#d8a020");
      grad.addColorStop(1.0, "#9e6b0c");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Concentric rings of tiny arched golden Buddha/lotus niches
      const rings = [0.14, 0.24, 0.34, 0.43, 0.49];
      rings.forEach((rn, rIdx) => {
        const rad = s * rn;
        ctx.strokeStyle = "#8a5a0c";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        const cnt = 12 + rIdx * 8;
        for (let i = 0; i < cnt; i++) {
          const ang = (i / cnt) * Math.PI * 2;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          ctx.fillStyle = i % 2 === 0 ? "#fff3b8" : "#e8b638";
          ctx.beginPath();
          ctx.arc(px, py, 7 - rIdx * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    },
    1,
    1,
    maxAnisotropy,
  );
  trackTex(guanyinGoldDomeTex);
  const guanyinGoldDome = trackMat(
    new THREE.MeshStandardMaterial({
      map: guanyinGoldDomeTex,
      color: 0xffffff,
      emissive: new THREE.Color(0x8a5e10),
      emissiveIntensity: 0.48,
      roughness: 0.28,
      metalness: 0.56,
    }),
  );

  // Serene blue-sky cumulus cloud mural (`蓝天白云飞天壁画穹顶`) for #04 interior flanking vaults
  const guanyinSkyMuralTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, 20, s * 0.5, s * 0.5, s * 0.65);
      grad.addColorStop(0.0, "#75c6f2");
      grad.addColorStop(0.55, "#2f94d6");
      grad.addColorStop(1.0, "#1d6ea8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Soft luminous white cloud banks
      const clouds: Array<[number, number, number, number]> = [
        [120, 140, 110, 44], [210, 120, 95, 38], [360, 170, 125, 48],
        [150, 340, 130, 50], [320, 360, 115, 42], [255, 250, 88, 30],
        [430, 290, 90, 38], [80, 250, 80, 34],
      ];
      for (const [cx, cy, rx, ry] of clouds) {
        const cg = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy, rx);
        cg.addColorStop(0.0, "rgba(255,255,255,0.92)");
        cg.addColorStop(0.55, "rgba(232,245,255,0.58)");
        cg.addColorStop(1.0, "rgba(200,232,255,0.0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle golden ribbon/apsara floral accents drifting in the clouds
      ctx.strokeStyle = "rgba(248, 212, 112, 0.7)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(110, 210);
      ctx.quadraticCurveTo(185, 165, 245, 225);
      ctx.moveTo(295, 305);
      ctx.quadraticCurveTo(360, 250, 425, 315);
      ctx.stroke();
    },
    1,
    1,
    maxAnisotropy,
  );
  trackTex(guanyinSkyMuralTex);
  const guanyinSkyMural = trackMat(
    new THREE.MeshStandardMaterial({
      map: guanyinSkyMuralTex,
      color: 0xffffff,
      emissive: new THREE.Color(0x1f5b8a),
      emissiveIntensity: 0.42,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );

  // Glossy warm cream-beige limestone floor (`米黄光面石砖`) matching #04 interior photo
  const guanyinCreamFloorTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#dfd2b8";
      ctx.fillRect(0, 0, s, s);
      const step = 128;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const jitter = Math.sin(r * 13 + c * 29) * 7;
          ctx.fillStyle = `rgb(${222 + jitter},${208 + jitter},${182 + jitter * 0.8})`;
          ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
        }
      }
      ctx.strokeStyle = "rgba(150,132,102,0.36)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
    },
    7,
    5,
    maxAnisotropy,
  );
  trackTex(guanyinCreamFloorTex);
  const guanyinCreamFloor = trackMat(
    new THREE.MeshStandardMaterial({
      map: guanyinCreamFloorTex,
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.12,
    }),
  );
  guanyinCreamFloor.envMapIntensity = 0.72;

  // Bright golden-yellow pleated altar drape (`明黄绣幔`) matching #04 interior photo
  const guanyinYellowDrapeTex = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = "#ebc628";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 14) {
        const g = ctx.createLinearGradient(x, 0, x + 14, 0);
        g.addColorStop(0, "rgba(148,108,8,0.34)");
        g.addColorStop(0.5, "rgba(255,244,142,0.32)");
        g.addColorStop(1, "rgba(148,108,8,0.34)");
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 14, s);
      }
      ctx.fillStyle = "#d99d12";
      ctx.fillRect(0, 0, s, 20);
      ctx.fillRect(0, s - 16, s, 16);
      // Central embroidered lotus emblem box
      ctx.fillStyle = "#fff8e8";
      ctx.fillRect(s * 0.42, 42, s * 0.16, s * 0.56);
      ctx.strokeStyle = "#b8241d";
      ctx.lineWidth = 4;
      ctx.strokeRect(s * 0.42, 42, s * 0.16, s * 0.56);
    },
    1,
    1,
    maxAnisotropy,
  );
  trackTex(guanyinYellowDrapeTex);
  const guanyinYellowDrape = trackMat(
    new THREE.MeshStandardMaterial({
      map: guanyinYellowDrapeTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );

  // Dark blue-grey Huizhou/Jiangnan openwork diamond-lattice clerestory panel (`朱红框蓝灰花格重檐窗`) for #05 地藏殿
  const dizangLatticeTex = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = "#2b3042";
      ctx.fillRect(0, 0, s, s);
      // Traditional crisp pale slate-blue interlocking geometric lattice grid
      ctx.strokeStyle = "#6c7696";
      ctx.lineWidth = 4;
      const step = 32;
      for (let x = 0; x <= s; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      for (let y = 0; y <= s; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
      }
      // Alternating inner diamond highlights
      ctx.strokeStyle = "#919bb8";
      ctx.lineWidth = 2.5;
      for (let r = 0; r < s / step; r++) {
        for (let c = 0; c < s / step; c++) {
          const cx = c * step + step * 0.5;
          const cy = r * step + step * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 10);
          ctx.lineTo(cx + 10, cy);
          ctx.lineTo(cx, cy + 10);
          ctx.lineTo(cx - 10, cy);
          ctx.closePath();
          ctx.stroke();
        }
      }
      // Vermilion vertical mullion frame dividers
      ctx.strokeStyle = "#a6221c";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, s - 10, s - 10);
    },
    4,
    1,
    maxAnisotropy,
  );
  trackTex(dizangLatticeTex);
  const dizangClerestoryLattice = trackMat(
    new THREE.MeshStandardMaterial({
      map: dizangLatticeTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );

  // Upper clerestory black-lacquer gold-calligraphy plaque (`殿 藏 地`) matching #05 地藏殿 photo
  const dizangUpperPlaqueTex = makeCanvasTexture(
    1024,
    (ctx, s) => {
      // CanvasTexture uses 1024x1024 square — draw plaque band centered vertically across canvas
      const w = s;
      const h = Math.floor(s * 0.36);
      const y0 = Math.floor((s - h) * 0.5);
      ctx.fillStyle = "#141416";
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = "#9c7c38";
      ctx.lineWidth = 14;
      ctx.strokeRect(20, y0 + 14, w - 40, h - 28);
      ctx.fillStyle = "#e8c456";
      ctx.font = `700 186px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const chars = ["殿", "藏", "地"];
      chars.forEach((glyph, idx) => {
        ctx.fillText(glyph, 240 + idx * 272, s * 0.52);
      });
    },
    1,
    1,
    maxAnisotropy,
  );
  trackTex(dizangUpperPlaqueTex);
  const dizangUpperBlackPlaque = trackMat(
    new THREE.MeshStandardMaterial({
      map: dizangUpperPlaqueTex,
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.22,
      emissive: new THREE.Color(0x1f1808),
      emissiveIntensity: 0.12,
    }),
  );

  // Deep crimson gold-embroidered hanging ceremonial valance (`万德庄严`) matching #05 interior photo
  const dizangValanceTex = makeCanvasTexture(
    1024,
    (ctx, s) => {
      const h = Math.floor(s * 0.28);
      const y0 = Math.floor((s - h) * 0.5);
      ctx.fillStyle = "#5c1412";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#7a1b17";
      ctx.fillRect(0, y0, s, h);
      ctx.strokeStyle = "#d9ad3c";
      ctx.lineWidth = 10;
      ctx.strokeRect(18, y0 + 18, s - 36, h - 36);
      // Lower gold fringe stripe
      ctx.fillStyle = "#e0b649";
      ctx.fillRect(0, y0 + h - 22, s, 16);
      // Right-to-left embroidered gold calligraphy: 嚴 莊 德 萬
      ctx.fillStyle = "#f2c852";
      ctx.font = `700 128px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const chars = ["嚴", "莊", "德", "萬"];
      chars.forEach((glyph, idx) => {
        ctx.fillText(glyph, 176 + idx * 224, s * 0.49);
      });
    },
    1,
    1,
    maxAnisotropy,
  );
  trackTex(dizangValanceTex);
  const dizangValanceBanner = trackMat(
    new THREE.MeshStandardMaterial({
      map: dizangValanceTex,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );

  // #19 藏经阁 photo-faithful Minnan exterior + polychrome interior materials
  const sutraOrangeTileTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#c96820";
      ctx.fillRect(0, 0, s, s);
      const cols = 16;
      const cw = s / cols;
      for (let i = 0; i < cols; i++) {
        const g = ctx.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
        g.addColorStop(0.0, "#96420e");
        g.addColorStop(0.28, "#de7b28");
        g.addColorStop(0.55, "#ee9a36");
        g.addColorStop(0.85, "#b95614");
        g.addColorStop(1.0, "#7f3409");
        ctx.fillStyle = g;
        ctx.fillRect(i * cw, 0, cw, s);
      }
      ctx.strokeStyle = "rgba(80,28,4,0.42)";
      ctx.lineWidth = 2;
      for (let y = 0; y < s; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
      }
    },
    3,
    2,
    maxAnisotropy,
  );
  trackTex(sutraOrangeTileTex);
  const sutraOrangeRoofTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: sutraOrangeTileTex,
      color: 0xf4a046,
      roughness: 0.34,
      metalness: 0.18,
    }),
  );

  const sutraBrickTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#c9b39d";
      ctx.fillRect(0, 0, s, s);
      const rows = 16;
      const cols = 6;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const shade = ((r * 7 + c * 13) & 7) * 5;
          ctx.fillStyle = `rgb(${168 + shade}, ${76 + Math.floor(shade * 0.5)}, ${48 + Math.floor(shade * 0.35)})`;
          ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
        }
      }
    },
    3,
    2,
    maxAnisotropy,
  );
  trackTex(sutraBrickTex);
  const sutraRedBrick = trackMat(
    new THREE.MeshStandardMaterial({
      map: sutraBrickTex,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const sutraLapisBack = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x163984,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );

  const sutraDadoTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      // Vibrant orange/gold ground with blue-and-red lotus mandala panels matching #19 interior photo
      ctx.fillStyle = "#d96d22";
      ctx.fillRect(0, 0, s, s);
      // Top & bottom lotus-petal cyan/crimson border bands
      ctx.fillStyle = "#175e8c";
      ctx.fillRect(0, 0, s, 44);
      ctx.fillRect(0, s - 44, s, 44);
      ctx.fillStyle = "#f2c64b";
      for (let x = 16; x < s; x += 32) {
        ctx.beginPath();
        ctx.arc(x, 22, 8, 0, Math.PI * 2);
        ctx.arc(x, s - 22, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Two framed floral mandala medallions
      for (const cx of [s * 0.25, s * 0.75]) {
        ctx.strokeStyle = "#f2cb58";
        ctx.lineWidth = 10;
        ctx.strokeRect(cx - 102, 68, 204, s - 136);
        ctx.fillStyle = "#1d4f8a";
        ctx.beginPath();
        ctx.arc(cx, s * 0.5, 86, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#c93b22";
        ctx.beginPath();
        ctx.arc(cx, s * 0.5, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f2cc5a";
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 70, s * 0.5 + Math.sin(a) * 70, 12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cx, s * 0.5, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    3,
    1,
    maxAnisotropy,
  );
  trackTex(sutraDadoTex);
  const sutraDadoMandala = trackMat(
    new THREE.MeshStandardMaterial({
      map: sutraDadoTex,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );

  const sutraDragonTex = makeCanvasTexture(
    512,
    (ctx, s) => {
      // Rich blue/crimson/emerald/gold carved dragon & dharma-wheel cornice frieze
      ctx.fillStyle = "#183e82";
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = "#b52b22";
      ctx.fillRect(0, s * 0.62, s, s * 0.38);
      ctx.fillStyle = "#267d57";
      ctx.fillRect(0, 0, s, s * 0.16);
      // Central golden dharma wheel flanked by sinuous golden dragons
      ctx.strokeStyle = "#f3cc54";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.38, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#f3cc54";
      ctx.beginPath();
      ctx.arc(s * 0.5, s * 0.38, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e8a832";
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(22, s * 0.42);
      ctx.bezierCurveTo(s * 0.16, s * 0.18, s * 0.28, s * 0.58, s * 0.4, s * 0.34);
      ctx.moveTo(s - 22, s * 0.42);
      ctx.bezierCurveTo(s * 0.84, s * 0.18, s * 0.72, s * 0.58, s * 0.6, s * 0.34);
      ctx.stroke();
      // Lower bright framed cloud medallions
      for (let x = 28; x < s; x += 96) {
        ctx.fillStyle = "#1e5c8e";
        ctx.fillRect(x, s * 0.68, 68, s * 0.24);
        ctx.strokeStyle = "#f2cb58";
        ctx.lineWidth = 4;
        ctx.strokeRect(x, s * 0.68, 68, s * 0.24);
        ctx.fillStyle = "#f2cb58";
        ctx.beginPath();
        ctx.arc(x + 34, s * 0.8, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    3,
    1,
    maxAnisotropy,
  );
  trackTex(sutraDragonTex);
  const sutraDragonCornice = trackMat(
    new THREE.MeshStandardMaterial({
      map: sutraDragonTex,
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.14,
    }),
  );

  const sutraGoldBundle = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab935,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );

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
    wallImperialYellow,
    wallOchreHall,
    wallGreyBrick,
    darkCharcoalStone,
    wallQuietStucco,
    wallInteriorWarm,
    windowBacking,
    darkRecess,
    goldenNicheColumn,
    cofferedWoodCeiling,
    maroonPolishedFloor,
    saffronAltarDrape,
    paleStoneFloor,
    redLacquerLion,
    polychromeArchitrave,
    guanyinCobaltBlue,
    guanyinGoldDome,
    guanyinSkyMural,
    guanyinCreamFloor,
    guanyinYellowDrape,
    dizangClerestoryLattice,
    dizangUpperBlackPlaque,
    dizangValanceBanner,
    sutraOrangeRoofTile,
    sutraRedBrick,
    sutraLapisBack,
    sutraDadoMandala,
    sutraDragonCornice,
    sutraGoldBundle,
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

  // Radiant imperial yellow glazed roof tile matching reference #03 大雄宝殿
  const goldRoofImperial = trackMat(
    new THREE.MeshStandardMaterial({
      map: goldRoofImperialTex,
      color: 0xf4cf58,
      roughness: 0.38,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
  );
  goldRoofImperial.envMapIntensity = 0.68;

  // Traditional emerald-jade glazed tile (`翠绿琉璃瓦`, used on Sutra Library #19 & Lotus Pavilion #23)
  const greenRoofTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: greenRoofTex,
      color: 0xbfe0d2,
      roughness: 0.44,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  greenRoofTile.envMapIntensity = 0.58;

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

  // Opaque Xuanzi polychrome eave architrave frieze (`旋子彩绘额枋`)
  const xuanziFrieze = trackMat(
    new THREE.MeshStandardMaterial({
      map: xuanziFriezeTex,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.06,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    }),
  );
  xuanziFrieze.envMapIntensity = 0.42;

  // Cached vertical couplet board materials (`抱柱楹联`) — royal-blue lacquer & gold for #01 山门殿 matching reference photo!
  const coupletCache = new Map<string, THREE.MeshStandardMaterial>();
  const buildCoupletMat = (text: string, matName: string, royalBlue: boolean): THREE.MeshStandardMaterial => {
    const cw = 128;
    const ch = 640;
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = royalBlue ? "#13357a" : "#1a1310";
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = royalBlue ? "#e0b649" : "#cfa041";
      ctx.lineWidth = royalBlue ? 8 : 6;
      ctx.strokeRect(8, 8, cw - 16, ch - 16);
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, cw - 32, ch - 32);
      const chars = Array.from(text);
      const topPad = 42;
      const botPad = 42;
      const stepY = (ch - topPad - botPad) / Math.max(1, chars.length);
      const fontSize = Math.min(54, Math.max(28, Math.floor(stepY * 0.82)));
      ctx.fillStyle = royalBlue ? "#f2cc62" : "#e6bf5e";
      ctx.font = `700 ${fontSize}px "Noto Serif SC","Songti SC","SimSun",serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chars.forEach((chStr, idx) => {
        ctx.fillText(chStr, cw * 0.5, topPad + (idx + 0.5) * stepY);
      });
    }
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, maxAnisotropy);
    tex.needsUpdate = true;
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: royalBlue ? 0.36 : 0.42,
        metalness: royalBlue ? 0.2 : 0.16,
      }),
    );
    mat.name = matName;
    return mat;
  };
  const getCoupletMaterial = (text: string): THREE.MeshStandardMaterial => {
    const existing = coupletCache.get(text);
    if (existing) return existing;
    const isRoyalBlue =
      text === "净地何须扫" ||
      text === "空门不用关" ||
      text === "万卷贝叶藏智慧" ||
      text === "千年法乳润群生";
    const mat = buildCoupletMat(text, `COUPLET:${text}`, isRoyalBlue);
    coupletCache.set(text, mat);
    return mat;
  };
  const gateBlueCoupletCache = new Map<string, THREE.MeshStandardMaterial>();
  const getGateBlueCoupletMaterial = (text: string): THREE.MeshStandardMaterial => {
    const existing = gateBlueCoupletCache.get(text);
    if (existing) return existing;
    const mat = buildCoupletMat(text, `GATE_COUPLET:${text}`, true);
    gateBlueCoupletCache.set(text, mat);
    return mat;
  };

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
  // Authentic weathered Chinese monastery red-brick wall topped with grey slate tiles (`红墙灰瓦`)
  const boundaryWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: perimeterWallTex,
      bumpMap: perimeterWallBumpTex,
      bumpScale: 0.028,
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    }),
  );
  boundaryWall.envMapIntensity = 0.24;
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

  // ------------------------------------------------------------------
  // Carved Wutai-Mountain style brick/stone Spirit Wall (`#38 照壁`)
  // ------------------------------------------------------------------
  const makeSpiritCanvas = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeatX = 1, repeatY = 1) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    draw(ctx);
    const tex = trackTex(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    return tex;
  };
  const makeSpiritMat = (map: THREE.Texture, roughness = 0.88, bumpScale = 0.0) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map,
        bumpMap: bumpScale > 0 ? map : undefined,
        bumpScale,
        roughness,
        metalness: 0.02,
        transparent: false,
        opacity: 1.0,
        depthWrite: true,
        depthTest: true,
        side: THREE.FrontSide,
      }),
    );

  // 1) Aged buff-grey fine masonry brickwork
  const spiritBrickTex = makeSpiritCanvas(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = "#b5a489";
      ctx.fillRect(0, 0, 256, 256);
      const rows = 16;
      const rh = 256 / rows;
      const bw = 64;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let x = -bw; x < 256 + bw; x += bw) {
          const jitter = Math.sin(r * 13.7 + x * 0.23) * 9;
          const R = Math.round(188 + jitter);
          const G = Math.round(170 + jitter * 0.9);
          const B = Math.round(142 + jitter * 0.7);
          ctx.fillStyle = `rgb(${R},${G},${B})`;
          ctx.fillRect(x + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
        }
      }
      ctx.fillStyle = "rgba(82,66,48,0.12)";
      for (let i = 0; i < 650; i++) {
        ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 2);
      }
    },
    2,
    2,
  );
  const spiritWallBrick = makeSpiritMat(spiritBrickTex, 0.92, 0.045);

  // 2) Warm cream-sandstone diagonal diamond-cut ashlar panel (`菱形斜砌浅石芯`)
  const spiritDiamondTex = makeSpiritCanvas(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = "#cfc0a4";
      ctx.fillRect(0, 0, 256, 256);
      const step = 64;
      for (let y = -step; y < 256 + step; y += step) {
        for (let x = -step; x < 256 + step; x += step) {
          const cx = x + step * 0.5;
          const cy = y + step * 0.5;
          const tone = Math.sin(x * 0.19 + y * 0.31) * 7;
          ctx.fillStyle = `rgb(${Math.round(218 + tone)},${Math.round(205 + tone)},${Math.round(180 + tone)})`;
          ctx.beginPath();
          ctx.moveTo(cx, cy - step * 0.48);
          ctx.lineTo(cx + step * 0.48, cy);
          ctx.lineTo(cx, cy + step * 0.48);
          ctx.lineTo(cx - step * 0.48, cy);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(115,96,70,0.42)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    },
    1.5,
    1.1,
  );
  const spiritWallDiamond = makeSpiritMat(spiritDiamondTex, 0.86, 0.03);

  // 3) Carved floral-scroll & lotus-petal frieze (`缠枝莲花石雕纹`)
  const spiritFriezeTex = makeSpiritCanvas(
    512,
    128,
    (ctx) => {
      ctx.fillStyle = "#5c4a35";
      ctx.fillRect(0, 0, 512, 128);
      // Top & bottom molded border rails
      ctx.fillStyle = "#cbb898";
      ctx.fillRect(0, 0, 512, 16);
      ctx.fillRect(0, 112, 512, 16);
      ctx.strokeStyle = "#8a7152";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 18, 512, 92);
      // Repeating sculpted scrolling lotus motifs
      for (let i = 0; i < 8; i++) {
        const cx = 32 + i * 64;
        const cy = 64;
        // Shadow recess
        ctx.fillStyle = "#3f3222";
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fill();
        // Scrolling vines
        ctx.strokeStyle = "#c9b186";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(cx - 18, cy + 8, 16, -Math.PI * 0.7, Math.PI * 0.45);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 18, cy - 8, 16, Math.PI * 0.3, Math.PI * 1.45);
        ctx.stroke();
        // Central carved rosette petals
        ctx.fillStyle = "#ddc89f";
        for (let p = 0; p < 6; p++) {
          const a = (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 8, 5, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#b99a64";
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    2,
    1,
  );
  const spiritWallFrieze = makeSpiritMat(spiritFriezeTex, 0.85, 0.065);

  // 4) Central circular high-relief medallion: haloed Bodhisattva on lotus + attendants & scrolling clouds
  const spiritMedallionCenterTex = makeSpiritCanvas(
    512,
    512,
    (ctx) => {
      const cx = 256;
      const cy = 256;
      ctx.fillStyle = "#4b3b27";
      ctx.fillRect(0, 0, 512, 512);
      // Recessed warm sandstone medallion bowl
      const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
      bg.addColorStop(0, "#7f6644");
      bg.addColorStop(0.75, "#59452c");
      bg.addColorStop(1, "#3a2d1d");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 245, 0, Math.PI * 2);
      ctx.fill();

      // Swirling auspicious clouds & carved halo ring
      ctx.strokeStyle = "#d9be8d";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 186, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#c8a974";
      ctx.lineWidth = 5;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rx = cx + Math.cos(a) * 165;
        const ry = cy + Math.sin(a) * 165;
        ctx.fillStyle = i % 2 === 0 ? "#dec493" : "#bc9d66";
        ctx.beginPath();
        ctx.arc(rx, ry, 20 + (i % 3) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lotus pedestal
      ctx.fillStyle = "#e0c89a";
      for (let p = -3; p <= 3; p++) {
        ctx.beginPath();
        ctx.ellipse(cx + p * 22, cy + 124 - Math.abs(p) * 5, 16, 26, p * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      // Central Bodhisattva halo & silhouette in crisp ochre relief
      ctx.fillStyle = "#e7d2a7";
      ctx.beginPath();
      ctx.arc(cx, cy - 72, 64, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c3a16a";
      ctx.beginPath();
      ctx.arc(cx, cy - 72, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e6cfa1";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 70, 26, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy - 92);
      ctx.lineTo(cx, cy - 126);
      ctx.lineTo(cx + 28, cy - 92);
      ctx.closePath();
      ctx.fill();
      // Draped robe & flowing celestial ribbons
      ctx.fillStyle = "#e2ca9b";
      ctx.beginPath();
      ctx.moveTo(cx - 38, cy - 30);
      ctx.quadraticCurveTo(cx - 56, cy + 50, cx - 64, cy + 114);
      ctx.lineTo(cx + 64, cy + 114);
      ctx.quadraticCurveTo(cx + 56, cy + 50, cx + 38, cy - 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#8a6d43";
      ctx.lineWidth = 4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 16, cy - 18);
        ctx.quadraticCurveTo(cx + s * 42, cy + 40, cx + s * 30, cy + 106);
        ctx.stroke();
        // Flanking attendant figures
        ctx.fillStyle = "#d9be8d";
        ctx.beginPath();
        ctx.arc(cx + s * 102, cy + 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx + s * 102, cy + 56, 20, 40, s * -0.1, 0, Math.PI * 2);
        ctx.fill();
        // Flowing ribbons
        ctx.strokeStyle = "#dfc696";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx + s * 44, cy - 28);
        ctx.bezierCurveTo(cx + s * 120, cy - 88, cx + s * 145, cy - 12, cx + s * 130, cy + 72);
        ctx.stroke();
      }
      // Subtle bevel ring around perimeter
      ctx.strokeStyle = "#d8c6a6";
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(cx, cy, 240, 0, Math.PI * 2);
      ctx.stroke();
    },
    1,
    1,
  );
  const spiritWallMedallionCenter = makeSpiritMat(spiritMedallionCenterTex, 0.84, 0.08);

  // 5) Side circular high-relief medallion: coiled auspicious dragon & cloud scrolls
  const spiritMedallionSideTex = makeSpiritCanvas(
    384,
    384,
    (ctx) => {
      const cx = 192;
      const cy = 192;
      ctx.fillStyle = "#4b3b27";
      ctx.fillRect(0, 0, 384, 384);
      const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 180);
      bg.addColorStop(0, "#7c6340");
      bg.addColorStop(1, "#3a2d1d");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 184, 0, Math.PI * 2);
      ctx.fill();
      // Swirling dragon body
      ctx.strokeStyle = "#e1c797";
      ctx.lineWidth = 22;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0.4, Math.PI * 1.9);
      ctx.stroke();
      ctx.strokeStyle = "#b8965d";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0.4, Math.PI * 1.9);
      ctx.stroke();
      // Cloud whorls & glowing pearl
      ctx.fillStyle = "#ead6ad";
      ctx.beginPath();
      ctx.arc(cx + 12, cy - 8, 22, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? "#dac090" : "#c19f67";
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 134, cy + Math.sin(a) * 134, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      // Dragon head
      ctx.fillStyle = "#e5cd9f";
      ctx.beginPath();
      ctx.ellipse(cx + 58, cy - 72, 28, 20, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // Rim bezel
      ctx.strokeStyle = "#d8c6a6";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 180, 0, Math.PI * 2);
      ctx.stroke();
    },
    1,
    1,
  );
  const spiritWallMedallionSide = makeSpiritMat(spiritMedallionSideTex, 0.84, 0.08);

  // 6) Carved floral corner spandrel panel (`四角缠枝莲花角花`)
  const spiritSpandrelTex = makeSpiritCanvas(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#d5c5a8";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#52402b";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(124, 0);
      ctx.lineTo(0, 124);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#e0c89a";
      ctx.beginPath();
      ctx.arc(36, 36, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(74, 18, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(18, 74, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#c9af7d";
      ctx.lineWidth = 6;
      ctx.strokeRect(2, 2, 120, 120);
    },
    1,
    1,
  );
  const spiritWallSpandrel = makeSpiritMat(spiritSpandrelTex, 0.85, 0.055);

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
    roadPathStone,
    roadPathImperial,
    roadPathMountain,
    whiteMarble,
    plasterWall,
    plasterWarm,
    wallImperialRed,
    wallImperialYellow,
    wallGreyBrick,
    darkCharcoalStone,
    wallOchreHall,
    wallQuietStucco,
    wallInteriorWarm,
    windowBacking,
    darkRecess,
    goldenNicheColumn,
    cofferedWoodCeiling,
    maroonPolishedFloor,
    saffronAltarDrape,
    crystalChandelierGlow,
    paleStoneFloor,
    redLacquerLion,
    polychromeArchitrave,
    guanyinCobaltBlue,
    guanyinGoldDome,
    guanyinSkyMural,
    guanyinCreamFloor,
    guanyinYellowDrape,
    dizangClerestoryLattice,
    dizangUpperBlackPlaque,
    dizangValanceBanner,
    sutraOrangeRoofTile,
    sutraRedBrick,
    sutraLapisBack,
    sutraDadoMandala,
    sutraDragonCornice,
    sutraGoldBundle,
    cinnabarWood,
    darkTimber,
    goldRoofTile,
    goldRoofImperial,
    greenRoofTile,
    greyRoofTile,
    xuanziFrieze,
    spiritWallBrick,
    spiritWallDiamond,
    spiritWallFrieze,
    spiritWallMedallionCenter,
    spiritWallMedallionSide,
    spiritWallSpandrel,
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
    getPlaqueMaterial: (title: string) => {
      if (title === "藏经阁") {
        const key = "PLAQUE:藏经阁";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 360;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#163372";
          ctx.fillRect(0, 0, cw, ch);
          // Ornate pale-gold carved outer frame matching #19 reference photo
          ctx.strokeStyle = "#e6bf4d";
          ctx.lineWidth = 18;
          ctx.strokeRect(10, 10, cw - 20, ch - 20);
          ctx.strokeStyle = "#f7d972";
          ctx.lineWidth = 4;
          ctx.strokeRect(30, 30, cw - 60, ch - 60);
          // Corner floral bosses
          ctx.fillStyle = "#e6bf4d";
          for (const bx of [26, cw - 26]) {
            for (const by of [26, ch - 26]) {
              ctx.beginPath();
              ctx.arc(bx, by, 12, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          // Traditional right-to-left royal blue & gold inscription: 閣 經 藏
          const chars = ["閣", "經", "藏"];
          ctx.fillStyle = "#f6d25d";
          ctx.shadowColor = "rgba(0,0,0,0.5)";
          ctx.shadowBlur = 4;
          ctx.font = `700 186px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, 224 + idx * 288, ch * 0.52);
          });
          ctx.shadowBlur = 0;
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.3,
            metalness: 0.24,
            emissive: new THREE.Color(0x0c1b3e),
            emissiveIntensity: 0.14,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "大雄宝殿") {
        const key = "PLAQUE:大雄宝殿";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 320;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#110f0d";
          ctx.fillRect(0, 0, cw, ch);
          // Rich obsidian-lacquer double gold framing lines matching photo
          ctx.strokeStyle = "#e3b843";
          ctx.lineWidth = 10;
          ctx.strokeRect(10, 10, cw - 20, ch - 20);
          ctx.lineWidth = 3;
          ctx.strokeRect(24, 24, cw - 48, ch - 48);
          // Traditional right-to-left inscription: 殿 寶 雄 大
          const chars = ["殿", "寶", "雄", "大"];
          ctx.fillStyle = "#f2c84b";
          ctx.shadowColor = "rgba(0,0,0,0.6)";
          ctx.shadowBlur = 4;
          ctx.font = `700 184px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const startX = 162;
          const stepX = 236;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
          // Subtle vertical gold seal & signature mark along left edge
          ctx.fillStyle = "#d9ad3b";
          ctx.fillRect(46, 112, 22, 22);
          ctx.fillRect(46, 146, 22, 22);
          ctx.font = `600 22px "Noto Serif SC","Songti SC",serif`;
          ctx.fillText("雲", 57, 198);
          ctx.fillText("境", 57, 224);
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.28,
            metalness: 0.22,
            emissive: new THREE.Color(0x221704),
            emissiveIntensity: 0.16,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "山门殿" || title === "方便" || title === "般若") {
        const key = `PLAQUE:${title}`;
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const isMain = title === "山门殿";
        const cw = isMain ? 1024 : 512;
        const ch = isMain ? 384 : 200;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Deep ebony-lacquer center enclosed in wide ornate carved gold floral scroll frame matching reference photo
          ctx.fillStyle = "#17110b";
          ctx.fillRect(0, 0, cw, ch);
          const pad = isMain ? 38 : 22;
          ctx.fillStyle = "#d9a932";
          ctx.fillRect(0, 0, cw, pad);
          ctx.fillRect(0, ch - pad, cw, pad);
          ctx.fillRect(0, 0, pad, ch);
          ctx.fillRect(cw - pad, 0, pad, ch);
          // Carved relief scroll notches inside the gold border
          ctx.fillStyle = "#7a5310";
          const step = isMain ? 34 : 20;
          for (let sx = pad * 0.4; sx < cw - pad * 0.4; sx += step) {
            ctx.beginPath();
            ctx.arc(sx, pad * 0.5, isMain ? 5 : 3, 0, Math.PI * 2);
            ctx.arc(sx, ch - pad * 0.5, isMain ? 5 : 3, 0, Math.PI * 2);
            ctx.fill();
          }
          for (let sy = pad * 0.4; sy < ch - pad * 0.4; sy += step) {
            ctx.beginPath();
            ctx.arc(pad * 0.5, sy, isMain ? 5 : 3, 0, Math.PI * 2);
            ctx.arc(cw - pad * 0.5, sy, isMain ? 5 : 3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = "#f2cf62";
          ctx.lineWidth = isMain ? 5 : 3;
          ctx.strokeRect(pad + 6, pad + 6, cw - (pad + 6) * 2, ch - (pad + 6) * 2);

          // Traditional right-to-left gold calligraphy matching photo: 殿 門 山 / 便 方 / 若 般
          const chars = isMain ? ["殿", "門", "山"] : title === "方便" ? ["便", "方"] : ["若", "般"];
          ctx.fillStyle = "#f2c84d";
          ctx.shadowColor = "rgba(0,0,0,0.65)";
          ctx.shadowBlur = 4;
          ctx.font = `700 ${isMain ? 196 : 112}px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const spanX = cw - pad * 2 - (isMain ? 160 : 90);
          const startX = (cw - spanX) * 0.5 + (isMain ? 48 : 26);
          const stepX = chars.length > 1 ? (spanX - (isMain ? 60 : 30)) / (chars.length - 1) : 0;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
          // Small left-edge vertical gold signature & seal matching photo
          ctx.fillStyle = "#dfb23d";
          ctx.font = `600 ${isMain ? 24 : 14}px "Noto Serif SC","Songti SC",serif`;
          ctx.fillText("雲", pad + (isMain ? 28 : 16), ch * 0.42);
          ctx.fillText("境", pad + (isMain ? 28 : 16), ch * 0.56);
          ctx.fillRect(pad + (isMain ? 19 : 11), ch * 0.65, isMain ? 18 : 10, isMain ? 18 : 10);
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.3,
            metalness: 0.28,
            emissive: new THREE.Color(0x241806),
            emissiveIntensity: 0.16,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "天王殿") {
        const key = "PLAQUE:天王殿";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 300;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Aged matte ebony-black lacquer plaque matching reference photo
          ctx.fillStyle = "#161513";
          ctx.fillRect(0, 0, cw, ch);
          ctx.strokeStyle = "#5c4d2e";
          ctx.lineWidth = 8;
          ctx.strokeRect(10, 10, cw - 20, ch - 20);
          // Traditional right-to-left antique gold calligraphy: 殿 王 天
          const chars = ["殿", "王", "天"];
          ctx.fillStyle = "#c9ab63";
          ctx.shadowColor = "rgba(0,0,0,0.65)";
          ctx.shadowBlur = 4;
          ctx.font = `700 170px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const startX = 220;
          const stepX = 292;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.42,
            metalness: 0.16,
            emissive: new THREE.Color(0x161208),
            emissiveIntensity: 0.1,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "观音殿") {
        const key = "PLAQUE:观音殿";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 320;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Deep vermilion-red lacquer plaque framed in ornate gold border matching #04 exterior photo
          ctx.fillStyle = "#9c1b16";
          ctx.fillRect(0, 0, cw, ch);
          ctx.strokeStyle = "#e6bc45";
          ctx.lineWidth = 18;
          ctx.strokeRect(10, 10, cw - 20, ch - 20);
          ctx.strokeStyle = "#f7d96c";
          ctx.lineWidth = 4;
          ctx.strokeRect(28, 28, cw - 56, ch - 56);
          // Traditional right-to-left gold calligraphy: 殿 音 觀
          const chars = ["殿", "音", "觀"];
          ctx.fillStyle = "#f4cb4c";
          ctx.shadowColor = "rgba(0,0,0,0.52)";
          ctx.shadowBlur = 5;
          ctx.font = `700 184px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const startX = 224;
          const stepX = 288;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.3,
            metalness: 0.24,
            emissive: new THREE.Color(0x2e0b05),
            emissiveIntensity: 0.14,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "大文殊殿" || title === "文殊殿") {
        const key = "PLAQUE:大文殊殿";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 360;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Deep royal cobalt-blue lacquer plaque framed in gilded dragon/key-fret border matching reference photo
          const bg = ctx.createLinearGradient(0, 0, 0, ch);
          bg.addColorStop(0, "#1d448a");
          bg.addColorStop(0.5, "#153672");
          bg.addColorStop(1, "#0f2857");
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, cw, ch);

          ctx.strokeStyle = "#d9b24c";
          ctx.lineWidth = 24;
          ctx.strokeRect(12, 12, cw - 24, ch - 24);
          ctx.strokeStyle = "#f2d272";
          ctx.lineWidth = 5;
          ctx.strokeRect(36, 36, cw - 72, ch - 72);
          // Traditional key-fret corner ornaments
          ctx.fillStyle = "#d9b24c";
          for (const [bx, by] of [[44, 44], [cw - 44, 44], [44, ch - 44], [cw - 44, ch - 44]]) {
            ctx.fillRect(bx - 12, by - 12, 24, 24);
          }

          // Right-to-left gilded calligraphy: 殿 殊 文 大
          const chars = ["殿", "殊", "文", "大"];
          ctx.fillStyle = "#f4cf60";
          ctx.shadowColor = "rgba(40,26,4,0.55)";
          ctx.shadowBlur = 6;
          ctx.font = `700 176px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const startX = 190;
          const stepX = 216;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.34,
            metalness: 0.24,
            emissive: new THREE.Color(0x0b1a3d),
            emissiveIntensity: 0.14,
          }),
        );
        mat.name = key;
        return mat;
      }
      if (title === "地藏殿") {
        const key = "PLAQUE:地藏殿";
        const cached = ownMats.find((m) => m.name === key) as THREE.MeshStandardMaterial | undefined;
        if (cached) return cached;
        const cw = 1024;
        const ch = 320;
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Pale carved marble-white relief plaque with gilded RTL calligraphy matching #05 地藏殿 photo
          ctx.fillStyle = "#e5e3da";
          ctx.fillRect(0, 0, cw, ch);
          ctx.strokeStyle = "#8a8e8a";
          ctx.lineWidth = 22;
          ctx.strokeRect(11, 11, cw - 22, ch - 22);
          ctx.strokeStyle = "#c9b372";
          ctx.lineWidth = 5;
          ctx.strokeRect(32, 32, cw - 64, ch - 64);
          // Subtle carved corner bosses
          ctx.fillStyle = "#a5a7a0";
          for (const [bx, by] of [[32, 32], [cw - 32, 32], [32, ch - 32], [cw - 32, ch - 32]]) {
            ctx.beginPath();
            ctx.arc(bx, by, 14, 0, Math.PI * 2);
            ctx.fill();
          }
          // Traditional right-to-left gilded calligraphy: 殿 藏 地
          const chars = ["殿", "藏", "地"];
          ctx.fillStyle = "#c49c2f";
          ctx.shadowColor = "rgba(60,48,18,0.35)";
          ctx.shadowBlur = 4;
          ctx.font = `700 184px "Noto Serif SC","Songti SC","Kaiti SC","SimSun",serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const startX = 224;
          const stepX = 288;
          chars.forEach((glyph, idx) => {
            ctx.fillText(glyph, startX + idx * stepX, ch * 0.52);
          });
          ctx.shadowBlur = 0;
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAnisotropy);
        tex.needsUpdate = true;
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.42,
            metalness: 0.16,
            emissive: new THREE.Color(0x1f190a),
            emissiveIntensity: 0.08,
          }),
        );
        mat.name = key;
        return mat;
      }
      return v74Pool.getPlaqueMaterial(title);
    },
    getCoupletMaterial,
    getGateBlueCoupletMaterial,
    textures,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      ownMats.forEach((m) => m.dispose());
      v74Pool.dispose();
    },
  };
}
