import * as THREE from "three";
import type { CliffRoomRecord, MeritTreeRecord } from "../merit/v92MeritTypes";
import {
  makeOrientedWalkableQuad,
  makeRectWalkable,
  type V92CollisionBox,
  type V92WalkableSurface,
} from "./v92WorldTypes";

// Monumental sheer north cliff wall of 云海观景台 (PLAT01 @ Y=124m, Z=-270..-298)!
// Cave rooms (`崖壁僧房`) are carved INTO this exact cliff face at Y=6m (demo cave) and Y=44..56.6m (16 grottoes),
// tucked 63m+ below the summit deck and BELOW the 74..98m swirling cloud sea so zero rooms are visible from above.
// Its refined wooded entrance pailou (`四柱三间三楼石牌坊`) stands at the forest edge of Pagoda Forest (`山下`, X=76, Z=-206).
export const CLIFF_CORRIDOR_CENTER_X = 0.0;
export const CLIFF_CORRIDOR_CENTER_Y = 0.0;
export const CLIFF_CORRIDOR_CENTER_Z = -305.0;
export const CLIFF_PAILOU_X = 76.0;
export const CLIFF_PAILOU_Z = -206.0;
export const CLIFF_PAILOU_Y = 5.42;
export const CLIFF_FOOT_PLAZA_Y = 6.0;
export const CLIFF_SLOTS_PER_FLOOR = 8;
export const CLIFF_BAY_WIDTH = 4.6;
export const CLIFF_FLOOR_HEIGHT = 4.2;

export const MERIT_FOREST_CENTER_X = 190;
export const MERIT_FOREST_CENTER_Z = 150;

export type CliffDoorAccessState = "unowned" | "owner" | "invited" | "locked";

export interface NearbyCliffDoor {
  doorId: string;
  doorNumber: number;
  floor: number;
  isOpen: boolean;
  access: CliffDoorAccessState;
  record: CliffRoomRecord | null;
  distanceM: number;
}

export interface CliffDoorAuthContext {
  uid?: string | null;
  acceptedDoorIds?: Set<string>;
}

export interface V92MeritWorldHandle {
  group: THREE.Group;
  walkables: V92WalkableSurface[];
  colliders: V92CollisionBox[];
  syncCliffRooms: (rooms: CliffRoomRecord[]) => void;
  syncForestTrees: (trees: MeritTreeRecord[]) => void;
  enforceDoorAccess: (authCtx?: CliffDoorAuthContext) => void;
  toggleDoor: (
    doorId: string,
    authCtx?: CliffDoorAuthContext,
  ) => { ok: boolean; isOpen: boolean; label: string; reason?: string };
  findNearestCliffDoor: (
    x: number,
    y: number,
    z: number,
    authCtx?: CliffDoorAuthContext,
  ) => NearbyCliffDoor | null;
  getCliffDoorTeleport: (doorNumber: number) => { x: number; z: number; yawDeg: number };
  update: (dt: number, camX: number, camZ: number) => void;
  dispose: () => void;
}

// --- Deterministic PRNG for procedural aged rock & flagstone textures ---
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates weathered irregular mossy polygonal flagstones (albedo + bump) for the winding trail &山下 plaza.
 */
function makeAgedIrregularFlagstoneMaps(
  size: number,
  seed: number,
  repeatX: number,
  repeatY: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rand = mulberry32(seed);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bctx = b.getContext("2d")!;

  // Damp mossy earth mortar base between irregular slabs
  ctx.fillStyle = "#3f4638";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#222222";
  bctx.fillRect(0, 0, size, size);

  // Subtle earth/moss noise in mortar seams
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 8;
    ctx.fillStyle = rand() > 0.45 ? "rgba(62, 82, 46, 0.36)" : "rgba(50, 44, 34, 0.34)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tileable Voronoi irregular granite stone slabs
  const cols = 6;
  const rows = 6;
  const sites: Array<{ x: number; y: number; tone: number; warm: number; moss: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      sites.push({
        x: ((col + 0.16 + rand() * 0.68) / cols) * size,
        y: ((r + 0.16 + rand() * 0.68) / rows) * size,
        tone: 112 + rand() * 44,
        warm: (rand() - 0.42) * 16,
        moss: rand(),
      });
    }
  }

  const img = ctx.getImageData(0, 0, size, size);
  const bimg = bctx.getImageData(0, 0, size, size);
  const d = img.data;
  const bd = bimg.data;

  // Evaluate nearest & second-nearest site (wrap-around for seamless tiling!)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let d1 = 1e9;
      let d2 = 1e9;
      let best = sites[0];
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        let dx = Math.abs(px - s.x);
        let dy = Math.abs(py - s.y);
        if (dx > size * 0.5) dx = size - dx;
        if (dy > size * 0.5) dy = size - dy;
        const dist = Math.hypot(dx, dy);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          best = s;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
      const edge = d2 - d1;
      const idx = (py * size + px) * 4;
      const grain = Math.sin(px * 0.19 + py * 0.13) * 4.5 + Math.cos(px * 0.07 - py * 0.23) * 5.0;
      const speckle = ((Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1) * 10 - 5;

      const jointW = 5.4;
      if (edge < jointW) {
        // Dark weathered mossy joint
        const t = edge / jointW;
        const mossHint = best.moss > 0.45 ? 1 : 0;
        d[idx] = Math.round(56 + mossHint * 4 + t * 24 + speckle * 0.5);
        d[idx + 1] = Math.round(62 + mossHint * 14 + t * 22 + speckle * 0.5);
        d[idx + 2] = Math.round(48 + t * 18 + speckle * 0.4);
        d[idx + 3] = 255;
        const bh = Math.round(32 + t * 48);
        bd[idx] = bd[idx + 1] = bd[idx + 2] = bh;
        bd[idx + 3] = 255;
      } else {
        // Rounded weathered granite slab edge bevel + patina
        const bevel = Math.min(1, (edge - jointW) / 8.0);
        const shade = 0.80 + bevel * 0.20;
        let rr = (best.tone + best.warm + grain + speckle) * shade;
        let gg = (best.tone + best.warm * 0.45 + grain + speckle) * shade;
        let bb = (best.tone - best.warm * 0.55 + grain + speckle) * shade;
        // Subtle creeping moss stain near damp edges
        if (edge < jointW + 10 && best.moss > 0.55) {
          const mt = (1 - (edge - jointW) / 10) * 0.34;
          rr = rr * (1 - mt) + 64 * mt;
          gg = gg * (1 - mt) + 84 * mt;
          bb = bb * (1 - mt) + 48 * mt;
        }
        d[idx] = Math.max(0, Math.min(255, Math.round(rr)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(gg)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(bb)));
        d[idx + 3] = 255;
        const bh = Math.max(0, Math.min(255, Math.round(135 + bevel * 88 + grain * 1.4 + speckle)));
        bd[idx] = bd[idx + 1] = bd[idx + 2] = bh;
        bd[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Generates seamless organic weathered alpine granite rock texture matching PLAT01 mats.rockStone (#75736b).
 * Uses soft blotchy multi-scale mineral grain & curved fracture hints (zero concrete formwork stripes!).
 */
function makeCliffRockMaps(size = 256, seed = 4207): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rand = mulberry32(seed);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bctx = b.getContext("2d")!;

  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);
  const d = img.data;
  const bd = bimg.data;

  // Periodic multi-frequency granite mineral noise around exact mats.rockStone RGB (117, 115, 107)
  const p = (Math.PI * 2) / size;
  const ph1 = rand() * Math.PI * 2;
  const ph2 = rand() * Math.PI * 2;
  const ph3 = rand() * Math.PI * 2;
  for (let py = 0; py < size; py++) {
    const ty = py * p;
    for (let px = 0; px < size; px++) {
      const tx = px * p;
      const n1 = Math.sin(tx * 2 + ph1 + Math.cos(ty * 2 + ph2) * 0.65) * 0.5;
      const n2 = Math.cos(tx * 5 - ty * 3 + ph2) * 0.28 + Math.sin(ty * 6 + tx * 2 + ph3) * 0.22;
      const n3 = Math.sin(tx * 13 + ty * 11 + ph3) * 0.14;
      const grain = (((Math.sin(px * 12.9898 + py * 78.233 + seed) * 43758.5453) % 1) + 1) % 1 - 0.5;
      // Subtle organic crack darkening along wavy low-frequency contours
      const warp = Math.sin(tx * 2 + ty + ph1) * 0.45 + Math.cos(tx * 3 - ty * 2 + ph3) * 0.35;
      const crack = Math.max(0, 1 - Math.abs(warp) * 8.5) * 0.18;
      // Gentle patchy olive-moss weathering pockets
      const mossPatch = Math.max(0, Math.sin(tx * 2 - ty * 2 + ph2) * Math.cos(ty * 3 + ph1) - 0.45) * 0.35;

      const delta = (n1 * 12 + n2 * 9 + n3 * 6 + grain * 10) - crack * 26;
      const rr = Math.max(0, Math.min(255, Math.round(117 + delta - mossPatch * 22)));
      const gg = Math.max(0, Math.min(255, Math.round(115 + delta + mossPatch * 8)));
      const bb = Math.max(0, Math.min(255, Math.round(107 + delta - mossPatch * 26)));

      const idx = (py * size + px) * 4;
      d[idx] = rr;
      d[idx + 1] = gg;
      d[idx + 2] = bb;
      d[idx + 3] = 255;

      const bh = Math.max(0, Math.min(255, Math.round(128 + delta * 2.1 - crack * 60)));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = bh;
      bd[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  // Soft feathered organic lichen/rock dappling circles (no sharp edges or straight lines!)
  for (let i = 0; i < 64; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 34;
    const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone = rand();
    if (tone < 0.38) {
      gr.addColorStop(0, "rgba(92, 90, 83, 0.20)");
      gr.addColorStop(1, "rgba(92, 90, 83, 0)");
    } else if (tone < 0.72) {
      gr.addColorStop(0, "rgba(134, 131, 121, 0.16)");
      gr.addColorStop(1, "rgba(134, 131, 121, 0)");
    } else {
      gr.addColorStop(0, "rgba(74, 88, 62, 0.15)");
      gr.addColorStop(1, "rgba(74, 88, 62, 0)");
    }
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.6, 1.6);
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.6, 1.6);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function makeNameplateTexture(
  topText: string,
  bottomText: string,
  material: "wood" | "bronze" | "stone",
  agedFactor: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  if (material === "bronze") {
    ctx.fillStyle = agedFactor > 0.5 ? "#4a493b" : "#5d4627";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = agedFactor > 0.5 ? "#8b8f74" : "#d8b263";
  } else if (material === "wood") {
    ctx.fillStyle = agedFactor > 0.5 ? "#493c31" : "#52321e";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = agedFactor > 0.5 ? "#9c8f7d" : "#cfa867";
  } else {
    ctx.fillStyle = "#393d3c";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "#7a807e";
  }

  ctx.lineWidth = 5;
  ctx.strokeRect(7, 7, 242, 114);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, 228, 100);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = material === "stone" ? "#b7bfbd" : "#f7ebd1";
  ctx.font = "bold 30px serif";
  ctx.fillText(topText.slice(0, 10), 128, 48);

  if (bottomText) {
    ctx.fillStyle = material === "bronze" ? "#edd289" : "#d9be8d";
    ctx.font = "21px serif";
    ctx.fillText(bottomText.slice(0, 12), 128, 88);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(title: string, subtitle?: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = subtitle ? 200 : 180;
  const ctx = canvas.getContext("2d")!;
  // Rich deep obsidian-black temple lacquer plaque with embossed antique double gold frame
  ctx.fillStyle = "#16110e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#e0b354";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.strokeStyle = "#f5dc94";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(23, 23, canvas.width - 46, canvas.height - 46);
  // Subtle classical corner cloud-scroll accents
  ctx.fillStyle = "#e0b354";
  for (const [cx, cy] of [
    [34, 34],
    [canvas.width - 34, 34],
    [34, canvas.height - 34],
    [canvas.width - 34, canvas.height - 34],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fce7b0";
  const maxTitleW = canvas.width - 116; // generous breathing padding inside inner gold border!
  const maxSubW = canvas.width - 128;
  if (subtitle) {
    let titlePx = 74;
    ctx.font = `bold ${titlePx}px serif`;
    while (ctx.measureText(title).width > maxTitleW && titlePx > 34) {
      titlePx -= 4;
      ctx.font = `bold ${titlePx}px serif`;
    }
    ctx.fillText(title, canvas.width * 0.5, 84);
    ctx.fillStyle = "#dcc287";
    let subPx = 28;
    ctx.font = `${subPx}px serif`;
    while (ctx.measureText(subtitle).width > maxSubW && subPx > 16) {
      subPx -= 2;
      ctx.font = `${subPx}px serif`;
    }
    ctx.fillText(subtitle, canvas.width * 0.5, 146);
  } else {
    let titlePx = 88;
    ctx.font = `bold ${titlePx}px serif`;
    while (ctx.measureText(title).width > maxTitleW && titlePx > 36) {
      titlePx -= 4;
      ctx.font = `bold ${titlePx}px serif`;
    }
    ctx.fillText(title, canvas.width * 0.5, canvas.height * 0.52);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeLatticeWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 86, 8, 64, 80, 96);
  grad.addColorStop(0, "#ffe8a8");
  grad.addColorStop(0.55, "#dfa047");
  grad.addColorStop(1, "#6b3e19");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = "#2c1b10";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 152);
  ctx.lineWidth = 4;
  for (const x of [34, 64, 94]) {
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, 154);
    ctx.stroke();
  }
  for (const y of [40, 80, 120]) {
    ctx.beginPath();
    ctx.moveTo(6, y);
    ctx.lineTo(122, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface DoorNode {
  doorId: string;
  doorNumber: number;
  floor: number;
  slot: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  pivot: THREE.Group;
  leafMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  plateTex: THREE.CanvasTexture;
  lampMat: THREE.MeshStandardMaterial;
  collider: V92CollisionBox;
  targetOpen: boolean;
  openProgress: number;
  record: CliffRoomRecord | null;
}

export function buildV92MeritWorld(getTerrainY: (x: number, z: number) => number): V92MeritWorldHandle {
  const group = new THREE.Group();
  group.name = "V93_MERIT_WORLD";
  const walkables: V92WalkableSurface[] = [];
  const colliders: V92CollisionBox[] = [];

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  // --- Procedural Textured Materials (Granite Cliff, Irregular Aged Flagstones, Timber, Bronze) ---
  const cliffMaps = makeCliffRockMaps(512, 4207);
  track(cliffMaps.map);
  track(cliffMaps.bumpMap);

  const plazaMaps = makeAgedIrregularFlagstoneMaps(512, 9103, 5.2, 2.8);
  track(plazaMaps.map);
  track(plazaMaps.bumpMap);

  const pathMaps = makeAgedIrregularFlagstoneMaps(512, 3319, 1.0, 1.0);
  track(pathMaps.map);
  track(pathMaps.bumpMap);

  // Strictly unified native alpine granite matching PLAT01 mats.rockStone (#75736b) — zero color seam!
  const cliffStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cliffMaps.map,
      bumpMap: cliffMaps.bumpMap,
      bumpScale: 0.14,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  cliffStoneMat.envMapIntensity = 0.22;
  const cliffDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1efe9,
      map: cliffMaps.map,
      bumpMap: cliffMaps.bumpMap,
      bumpScale: 0.16,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  cliffDarkMat.envMapIntensity = 0.22;
  const cliffLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cliffMaps.map,
      bumpMap: cliffMaps.bumpMap,
      bumpScale: 0.12,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  cliffLightMat.envMapIntensity = 0.22;
  const caveRecessMat = track(new THREE.MeshStandardMaterial({ color: 0x45443f, roughness: 0.97, metalness: 0.0 }));
  // Cave room facades share the EXACT native cliff rock material so rooms appear carved straight out of the mountain!
  const cellWallMat = cliffStoneMat;
  const plankWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x5d3e28, roughness: 0.89, metalness: 0.04 }));
  const darkBeamMat = track(new THREE.MeshStandardMaterial({ color: 0x312116, roughness: 0.84, metalness: 0.05 }));
  const eaveTileMat = track(new THREE.MeshStandardMaterial({ color: 0x3b3f43, roughness: 0.84, metalness: 0.09 }));
  const whiteMarbleMat = track(new THREE.MeshStandardMaterial({ color: 0xcfc9bd, roughness: 0.80, metalness: 0.04 }));
  const graniteTrimMat = track(new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: 0.86, metalness: 0.04 }));
  const mossMat = track(new THREE.MeshStandardMaterial({ color: 0x39502d, roughness: 0.96, metalness: 0.0 }));
  const pineBarkMat = track(new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.93 }));
  const pineNeedleMat = track(new THREE.MeshStandardMaterial({ color: 0x2a4526, roughness: 0.89 }));
  const cypressNeedleMat = track(new THREE.MeshStandardMaterial({ color: 0x32502f, roughness: 0.90 }));
  const caveFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa59f94,
      map: plazaMaps.map,
      bumpMap: plazaMaps.bumpMap,
      bumpScale: 0.16,
      roughness: 0.92,
    }),
  );
  const footPlazaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9c3b6,
      map: plazaMaps.map,
      bumpMap: plazaMaps.bumpMap,
      bumpScale: 0.24,
      roughness: 0.90,
    }),
  );
  const cushionMat = track(new THREE.MeshStandardMaterial({ color: 0x8f382b, roughness: 0.9 }));
  const reedMat = track(new THREE.MeshStandardMaterial({ color: 0xa88f5c, roughness: 0.94 }));
  const gildedMat = track(new THREE.MeshStandardMaterial({ color: 0xd9ae4c, roughness: 0.34, metalness: 0.72 }));
  const ceramicMat = track(new THREE.MeshStandardMaterial({ color: 0x8fb0a1, roughness: 0.28, metalness: 0.08 }));
  const stonePadMat = track(new THREE.MeshStandardMaterial({ color: 0x918e85, roughness: 0.89 }));
  const lanternGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xffb347,
      emissiveIntensity: 1.25,
      roughness: 0.38,
    }),
  );
  const latticeTex = track(makeLatticeWindowTexture());
  const latticeMat = track(
    new THREE.MeshStandardMaterial({
      map: latticeTex,
      emissive: 0xffb857,
      emissiveMap: latticeTex,
      emissiveIntensity: 1.05,
      roughness: 0.48,
    }),
  );

  // =========================================================================
  // 1. PLAT01'S SHEER NORTH CLIFF & CAVE-CARVED MONASTIC RETREAT (`崖壁僧房`)
  //    rotation.y = Math.PI -> local (lx, ly, lz) maps to world (-lx, ly, -305.0 - lz) facing NORTH (-Z)!
  //    Zero Z-fighting: EVERY overlapping rock layer has a distinct Z front face (>= 0.55m step!)
  // =========================================================================
  const ox = CLIFF_CORRIDOR_CENTER_X; // 0.0
  const oy = CLIFF_CORRIDOR_CENTER_Y; // 0.0
  const oz = CLIFF_CORRIDOR_CENTER_Z; // -305.0
  const toWorldX = (lx: number) => ox - lx;
  const toWorldZ = (lz: number) => oz - lz;

  const cliffGroup = new THREE.Group();
  cliffGroup.name = "CLIFFSIDE_RETREAT_CORRIDOR";
  cliffGroup.position.set(ox, oy, oz);
  cliffGroup.rotation.y = Math.PI;
  group.add(cliffGroup);

  const addLocalBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = false,
  ) => {
    const g = track(new THREE.BoxGeometry(w, h, d));
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    cliffGroup.add(m);
    return m;
  };

  // Central rock core fusing seamlessly into PLAT01's 124m massif (local Z=-6..-26 -> world Z=-299..-279)
  // Strictly capped at Y=123.2m beneath PLAT01's 124.0m viewing deck!
  addLocalBox(42.0, 123.2, 20.0, 0.0, 61.6, -16.0, cliffStoneMat, true);
  // Broad lower flanking mountain shoulders descending cleanly BELOW the 74..98m cloud sea!
  // East shoulder leaves a deep 11.6m carved pocket at Y=0..10.6 for `示范石窟 · 云栖禅房`!
  addLocalBox(34.0, 57.4, 20.0, -37.0, 39.3, -16.0, cliffDarkMat, true); // Y[10.6..68.0] solid rock above demo cave
  addLocalBox(34.0, 10.6, 13.0, -37.0, 5.3, -19.5, cliffDarkMat, true); // Z[-13.0..-26.0] solid rock behind 11.6m demo cave
  addLocalBox(16.0, 10.6, 6.8, -46.0, 5.3, -9.6, cliffDarkMat, true); // left of demo cave pocket
  addLocalBox(42.0, 68.0, 20.0, 41.0, 34.0, -16.0, cliffDarkMat, true); // extended west shoulder behind 2-tier corridor

  // Deterministic organic sculpted granite boulder geometries — eliminates rigid concrete-block look!
  const makeOrganicCragGeo = (seed: number, detail = 2) => {
    const geo = new THREE.IcosahedronGeometry(1.0, detail);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const disp =
        1.0 +
        Math.sin(v.x * 2.7 + seed * 1.3) * 0.16 +
        Math.cos(v.y * 3.4 - seed * 0.7) * 0.14 +
        Math.sin(v.z * 2.9 + v.x * 1.8 + seed) * 0.12;
      v.multiplyScalar(disp);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return track(geo);
  };
  const cragGeos = [makeOrganicCragGeo(11, 2), makeOrganicCragGeo(27, 2), makeOrganicCragGeo(43, 2)];

  const addOrganicCrag = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    mat: THREE.Material,
    geoIdx = 0,
  ) => {
    const m = new THREE.Mesh(cragGeos[geoIdx % cragGeos.length], mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set((geoIdx % 2) * 0.18, rotY, ((geoIdx + 1) % 3 - 1) * 0.12);
    m.receiveShadow = true;
    cliffGroup.add(m);
    return m;
  };

  // Recessed smooth granite backing behind cave chambers (frontZ <= -4.55 -> ZERO interior clip!)
  const rockBackings: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [32.0, 74.0, 4.0, -8.0, 84.5, -5.8, cliffStoneMat],
    [32.0, 74.0, 4.0, 18.0, 84.5, -6.1, cliffDarkMat],
    [28.0, 40.0, 2.8, -11.0, 20.0, -6.1, cliffStoneMat], // frontZ -4.7
    [42.0, 40.0, 2.8, 22.0, 20.0, -6.3, cliffDarkMat], // frontZ -4.9
    [24.0, 24.0, 2.8, -36.0, 28.0, -6.4, cliffLightMat], // frontZ -5.0 (above demo cave)
    // Solid carved cliff face bases anchoring verandas & flanking the demo cave doorway
    [28.0, 12.2, 5.2, -13.0, 11.9, -3.5, cliffStoneMat],
    [40.0, 7.6, 5.0, 21.5, 9.6, -3.4, cliffDarkMat],
    [6.4, 10.6, 5.4, -39.4, 5.3, -3.4, cliffStoneMat],
    [6.4, 10.6, 5.4, -24.6, 5.3, -3.4, cliffDarkMat],
  ];
  for (const [w, h, d, x, y, z, mat] of rockBackings) {
    addLocalBox(w, h, d, x, y, z, mat, false);
  }

  // Sculpted natural granite crag formations draping over every backing edge, brow & flank!
  // Zero 90° flat concrete block silhouettes — blends organically straight into PLAT01's rock mountain!
  const cragSpecs: Array<[number, number, number, number, number, number, number, THREE.Material, number]> = [
    // Towering sculpted upper mountain face below 124m viewing deck
    [-18.0, 74.0, -4.8, 16.0, 24.0, 8.2, 0.2, cliffStoneMat, 0],
    [4.0, 82.0, -4.6, 17.5, 28.0, 8.0, -0.3, cliffDarkMat, 1],
    [26.0, 70.0, -5.0, 16.0, 22.0, 7.8, 0.4, cliffStoneMat, 2],
    [-34.0, 56.0, -4.8, 14.0, 19.0, 7.5, -0.25, cliffStoneMat, 1],
    [44.0, 52.0, -4.8, 13.5, 20.0, 7.2, 0.35, cliffDarkMat, 0],
    // Natural rocky overhangs cradling the 4-tier Left Pyramid (`Y = 36..44m`)
    [-32.0, 41.2, -2.0, 9.5, 5.6, 5.8, 0.3, cliffDarkMat, 0],
    [-21.0, 41.8, -1.8, 10.2, 6.2, 6.0, -0.2, cliffStoneMat, 1],
    [-9.5, 43.2, -2.2, 9.4, 6.4, 5.6, 0.45, cliffDarkMat, 2],
    // Natural jagged rock brow overhanging the sweeping Right Wing 2-tier corridor (`Y = 24..34m`)
    [6.5, 28.4, -1.8, 9.2, 5.4, 5.6, 0.15, cliffStoneMat, 2],
    [17.5, 29.0, -1.6, 11.4, 5.8, 6.0, -0.35, cliffDarkMat, 0],
    [29.5, 28.6, -1.8, 10.8, 5.5, 5.8, 0.28, cliffStoneMat, 1],
    [40.5, 26.8, -2.2, 8.8, 6.2, 5.6, -0.2, cliffDarkMat, 2],
    [22.5, 36.2, -3.4, 14.0, 7.2, 6.2, 0.1, cliffLightMat, 1],
    // Dramatic flanking crag ribs hugging both ends of the monastery galleries
    [-44.5, 24.0, -2.8, 8.6, 18.0, 6.5, 0.5, cliffDarkMat, 0],
    [-41.5, 35.0, -3.0, 7.8, 10.0, 5.8, -0.3, cliffStoneMat, 2],
    [45.5, 20.0, -2.8, 9.2, 16.5, 6.4, -0.4, cliffDarkMat, 1],
    // Organic boulders sculpted directly over `示范石窟` (`Y = 10.8..17.2m`) & supporting lower verandas
    [-32.0, 14.0, -2.2, 11.5, 3.8, 4.6, 0.12, cliffDarkMat, 1],
    [-38.8, 12.6, -1.8, 4.8, 3.4, 3.8, -0.3, cliffStoneMat, 0],
    [-25.2, 12.2, -1.8, 4.6, 3.2, 3.6, 0.4, cliffDarkMat, 2],
    [-16.0, 10.5, -1.6, 7.2, 4.8, 4.2, 0.22, cliffStoneMat, 0],
    [-5.0, 9.8, -1.6, 6.5, 4.5, 4.0, -0.18, cliffDarkMat, 2],
    [18.0, 8.8, -1.6, 8.2, 3.8, 4.0, 0.3, cliffStoneMat, 1],
    [32.5, 8.6, -1.6, 8.8, 3.9, 4.1, -0.25, cliffDarkMat, 0],
  ];
  for (const [x, y, z, sx, sy, sz, ry, mat, gi] of cragSpecs) {
    addOrganicCrag(x, y, z, sx, sy, sz, ry, mat, gi);
  }

  // Natural mossy rock tufts seated directly ON TOP of sculpted granite crags (never floating!)
  const addMossCluster = (x: number, y: number, z: number, scale: number) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    const geo = track(new THREE.DodecahedronGeometry(0.95, 1));
    for (const [dx, dy, dz, sx, sy, sz] of [
      [0, 0, 0, 1.55, 0.42, 0.92],
      [-0.95, -0.08, 0.12, 1.05, 0.34, 0.72],
      [1.0, -0.06, 0.1, 1.15, 0.36, 0.76],
    ] as Array<[number, number, number, number, number, number]>) {
      const m = new THREE.Mesh(geo, mossMat);
      m.position.set(dx * scale, dy * scale, dz * scale);
      m.scale.set(sx * scale, sy * scale, sz * scale);
      cg.add(m);
    }
    cliffGroup.add(cg);
  };
  addMossCluster(-31.0, 44.6, -0.6, 1.8);
  addMossCluster(-20.0, 45.6, -0.5, 1.7);
  addMossCluster(-9.5, 47.0, -0.9, 1.5);
  addMossCluster(8.0, 31.8, -0.4, 1.8);
  addMossCluster(19.0, 32.4, -0.4, 2.0);
  addMossCluster(31.0, 32.0, -0.5, 1.8);
  addMossCluster(-31.5, 16.9, -0.8, 1.5);
  addMossCluster(-15.5, 14.4, -0.4, 1.2);

  // Grounded natural gnarled cliff pines seated solidly inside mossy rock outcrops (zero toy pancakes!)
  const buildCliffPine = (px: number, py: number, pz: number, lean: number, scale: number) => {
    const pg = new THREE.Group();
    pg.position.set(px, py - 0.35, pz);
    pg.scale.setScalar(scale);
    const trunkLow = new THREE.Mesh(track(new THREE.CylinderGeometry(0.20, 0.34, 2.8, 7)), pineBarkMat);
    trunkLow.rotation.z = lean * 0.75;
    trunkLow.rotation.x = 0.12;
    trunkLow.position.set(-Math.sin(lean) * 0.45, 1.25, 0.16);
    const trunkTop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.21, 2.9, 7)), pineBarkMat);
    trunkTop.rotation.z = lean * 1.15;
    trunkTop.rotation.x = 0.22;
    trunkTop.position.set(-Math.sin(lean) * 1.55, 3.25, 0.62);
    pg.add(trunkLow, trunkTop);

    const boughGeo = track(new THREE.DodecahedronGeometry(0.88, 1));
    for (const [cx, cy, cz, sx, sy, sz, rz] of [
      [-Math.sin(lean) * 2.2, 4.3, 0.95, 1.45, 0.56, 1.15, 0.12],
      [-Math.sin(lean) * 2.8, 3.6, 1.35, 1.25, 0.48, 1.0, -0.15],
      [-Math.sin(lean) * 1.3, 4.75, 0.55, 1.2, 0.52, 1.02, 0.08],
      [-Math.sin(lean) * 2.1 + 0.7, 3.9, 0.85, 1.05, 0.44, 0.92, 0.2],
      [-Math.sin(lean) * 1.7 - 0.6, 4.05, 0.65, 1.02, 0.42, 0.88, -0.18],
    ] as Array<[number, number, number, number, number, number, number]>) {
      const pad = new THREE.Mesh(boughGeo, pineNeedleMat);
      pad.position.set(cx, cy, cz);
      pad.scale.set(sx, sy, sz);
      pad.rotation.z = rz;
      pg.add(pad);
    }
    cliffGroup.add(pg);
  };
  // Dramatic gnarled pines anchored directly onto sculpted granite brows
  buildCliffPine(-40.5, 41.2, -1.6, -0.22, 1.65);
  buildCliffPine(-24.5, 43.4, -1.2, 0.26, 1.55);
  buildCliffPine(-9.5, 45.2, -1.5, -0.24, 1.6);
  buildCliffPine(6.5, 31.2, -0.9, 0.30, 1.75);
  buildCliffPine(24.0, 38.6, -1.9, -0.22, 1.6);
  buildCliffPine(41.0, 30.2, -1.6, -0.18, 1.5);
  // Iconic leaning foreground crag pine rising right beside the bottom of the diagonal staircase!
  buildCliffPine(15.5, 6.0, 5.2, 0.34, 1.75);
  buildCliffPine(26.5, 6.0, 5.6, -0.24, 1.55);

  // Subtle carved wooden signboard tucked on solid cliff rock between `示范石窟` and the central stair base
  const cliffBrowSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.4, 1.92)),
    track(new THREE.MeshStandardMaterial({ map: track(makeSignTexture("崖壁僧房", "凿崖成洞 · 临渊栖云")), roughness: 0.85 })),
  );
  cliffBrowSign.position.set(-14.5, 11.4, -0.62);
  cliffGroup.add(cliffBrowSign);

  // Helper: lush multi-tier standing forest tree for the wooded stone path & pailou grove
  const buildForestTree = (
    x: number,
    y: number,
    z: number,
    scale: number,
    kind: "pine" | "cypress",
  ) => {
    const tg = new THREE.Group();
    tg.position.set(x, y - 0.12, z);
    tg.scale.setScalar(scale);
    const trunk = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.34, kind === "cypress" ? 3.8 : 4.2, 7)),
      pineBarkMat,
    );
    trunk.position.y = kind === "cypress" ? 1.9 : 2.1;
    trunk.castShadow = true;
    tg.add(trunk);
    const leafMat = kind === "cypress" ? cypressNeedleMat : pineNeedleMat;
    if (kind === "cypress") {
      for (const [cy, r, h] of [
        [3.6, 1.85, 3.4],
        [5.3, 1.45, 3.0],
        [6.8, 1.0, 2.4],
      ] as Array<[number, number, number]>) {
        const cone = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 8)), leafMat);
        cone.position.y = cy;
        cone.castShadow = true;
        tg.add(cone);
      }
    } else {
      const padGeo = track(new THREE.SphereGeometry(1.45, 9, 7));
      for (const [dx, dy, dz, sx, sy, sz] of [
        [0, 4.6, 0, 1.8, 0.62, 1.7],
        [0.9, 3.9, 0.5, 1.25, 0.48, 1.15],
        [-0.85, 4.1, -0.45, 1.35, 0.52, 1.2],
        [0.1, 5.4, -0.15, 1.2, 0.52, 1.1],
      ] as Array<[number, number, number, number, number, number]>) {
        const m = new THREE.Mesh(padGeo, leafMat);
        m.position.set(dx, dy, dz);
        m.scale.set(sx, sy, sz);
        m.castShadow = true;
        tg.add(m);
      }
    }
    group.add(tg);
  };

  // =========================================================================
  // 2. SCENIC AGED FLAGSTONE PATH (`石板小路`) + LUSH FOREST LINING BOTH SIDES (Fig. 1)
  // =========================================================================
  const approachPts: Array<[number, number, number]> = [
    [76.0, 5.32, -185.0],
    [76.0, 5.42, -206.0], // Passes directly under the refined wooded pailou!
    [76.0, 5.50, -226.0],
    [76.0, 5.62, -248.0],
    [68.0, 5.76, -278.0],
    [54.0, 5.90, -306.0],
    [54.0, CLIFF_FOOT_PLAZA_Y, -318.0],
  ];
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0x6f6b61, roughness: 0.94 }));
  const pathRand = mulberry32(88721);

  for (let i = 0; i < approachPts.length - 1; i++) {
    const [ax, ay, az] = approachPts[i];
    const [bx, by, bz] = approachPts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const segLen = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(-dy, segLen);

    // Clone texture repeat per segment length so stone slabs stay crisp & naturally scaled
    const segMap = pathMaps.map.clone();
    segMap.repeat.set(1.35, Math.max(1.0, segLen / 4.2));
    segMap.needsUpdate = true;
    track(segMap);
    const segBump = pathMaps.bumpMap.clone();
    segBump.repeat.set(1.35, Math.max(1.0, segLen / 4.2));
    segBump.needsUpdate = true;
    track(segBump);
    const segMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc2bcb0,
        map: segMap,
        bumpMap: segBump,
        bumpScale: 0.25,
        roughness: 0.92,
      }),
    );

    const roadMesh = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.34, segLen + 1.1)), segMat);
    roadMesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5 - 0.14, (az + bz) * 0.5);
    roadMesh.rotation.order = "YXZ";
    roadMesh.rotation.y = yaw;
    roadMesh.rotation.x = pitch;
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // Irregular weathered curb stones & dense flanking pine/cypress grove along BOTH sides of the path!
    const nx = -dz / Math.max(0.01, segLen);
    const nz = dx / Math.max(0.01, segLen);
    const curbCount = Math.max(2, Math.floor(segLen / 3.4));
    for (let k = 0; k <= curbCount; k++) {
      const t = k / Math.max(1, curbCount);
      const px = ax + dx * t;
      const py = ay + dy * t;
      const pz = az + dz * t;
      for (const side of [-1, 1] as const) {
        // Low irregular weathered stepping curb boulder
        if (pathRand() > 0.35) {
          const cx = px + nx * side * (2.25 + pathRand() * 0.35);
          const cz = pz + nz * side * (2.25 + pathRand() * 0.35);
          const cs = 0.28 + pathRand() * 0.24;
          const curb = new THREE.Mesh(track(new THREE.DodecahedronGeometry(cs, 0)), curbMat);
          curb.scale.set(1.2, 0.48, 1.45);
          curb.position.set(cx, py - 0.04, cz);
          curb.rotation.y = pathRand() * Math.PI;
          group.add(curb);
        }
      }
    }

    // Lush flanking tree avenue keeping generous clear width (offset 4.6m..10.5m from centerline)
    const treePairs = Math.max(2, Math.floor(segLen / 7.5));
    for (let k = 0; k <= treePairs; k++) {
      const t = (k + 0.15 + pathRand() * 0.55) / (treePairs + 0.8);
      if (t > 0.98) continue;
      const px = ax + dx * t;
      const pz = az + dz * t;
      // Avoid encroaching inside the pagoda near X=82..94, Z=-188..-200 or directly on the pailou bay
      for (const side of [-1, 1] as const) {
        for (let row = 0; row < 2; row++) {
          const off = (row === 0 ? 4.8 : 8.4) + pathRand() * 2.2;
          const tx = px + nx * side * off;
          const tz = pz + nz * side * off;
          // Clear pagoda footprint east of entrance & clear open foot plaza north of Z=-323
          if (tz > -200 && tx > 80.5) continue;
          if (tz < -321) continue;
          if (Math.abs(tx - CLIFF_PAILOU_X) < 7.2 && Math.abs(tz - CLIFF_PAILOU_Z) < 3.4) continue;
          const ty = getTerrainY(tx, tz);
          if (ty > 24.0) continue;
          const sc = 0.85 + pathRand() * 0.62;
          buildForestTree(tx, Math.max(pySafe(ty), 5.0), tz, sc, pathRand() > 0.44 ? "pine" : "cypress");
        }
      }
    }

    walkables.push(
      makeOrientedWalkableQuad({
        id: `WALK_CLIFF_APPROACH_${i}`,
        label: "崖壁僧房石板小路",
        priority: 4,
        kind: "road",
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        widthM: 4.4,
        endPadM: 0.65,
        sidePadM: 0.25,
      }),
    );
  }
  function pySafe(val: number) {
    return Number.isFinite(val) ? val : 5.5;
  }

  // Framing ancient pines & cypresses enveloping the wooded entrance pailou (`在树木丛中`, Fig. 2!)
  for (const [tx, tz, sc, kind] of [
    [CLIFF_PAILOU_X - 9.2, CLIFF_PAILOU_Z + 2.8, 1.32, "pine"],
    [CLIFF_PAILOU_X + 9.2, CLIFF_PAILOU_Z + 2.6, 1.28, "pine"],
    [CLIFF_PAILOU_X - 11.4, CLIFF_PAILOU_Z - 3.6, 1.42, "cypress"],
    [CLIFF_PAILOU_X + 11.4, CLIFF_PAILOU_Z - 3.2, 1.36, "cypress"],
    [CLIFF_PAILOU_X - 8.4, CLIFF_PAILOU_Z - 6.8, 1.18, "pine"],
    [CLIFF_PAILOU_X + 8.6, CLIFF_PAILOU_Z - 6.4, 1.22, "pine"],
  ] as Array<[number, number, number, "pine" | "cypress"]>) {
    buildForestTree(tx, Math.max(getTerrainY(tx, tz), 5.2), tz, sc, kind);
  }

  // =========================================================================
  // 3. REFINED WOODED ENTRANCE PAILOU (`四柱三间三楼歇山飞檐石牌坊`, echoes #39!) (Fig. 2)
  // =========================================================================
  const pailou = new THREE.Group();
  pailou.name = "CLIFFSIDE_WOODED_PAILOU";
  pailou.position.set(CLIFF_PAILOU_X, CLIFF_PAILOU_Y, CLIFF_PAILOU_Z);

  const addPailouBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    pailou.add(m);
    return m;
  };

  // Helper: elegant double-slope pitched grey-slate pailou roof with upturned flying corner eaves & ridge cap
  const addPailouRoof = (spanW: number, spanD: number, baseY: number, ridgeH: number, centerX = 0) => {
    const halfD = spanD * 0.5;
    const tilt = Math.atan2(ridgeH, halfD);
    const slopeLen = Math.hypot(halfD, ridgeH) + 0.22;
    const slopeGeo = track(new THREE.BoxGeometry(spanW, 0.18, slopeLen));
    for (const side of [-1, 1] as const) {
      const s = new THREE.Mesh(slopeGeo, eaveTileMat);
      s.position.set(centerX, baseY + ridgeH * 0.5, side * (halfD * 0.5 + 0.04));
      s.rotation.x = side * tilt;
      s.castShadow = true;
      s.receiveShadow = true;
      pailou.add(s);
    }
    // Central carved tile ridge beam + upturned end chiwen finials (`鸱吻`)
    addPailouBox(spanW + 0.26, 0.28, 0.36, centerX, baseY + ridgeH + 0.08, 0, eaveTileMat);
    for (const sx of [-1, 1] as const) {
      addPailouBox(0.28, 0.42, 0.34, centerX + sx * (spanW * 0.5 + 0.08), baseY + ridgeH + 0.26, 0, graniteTrimMat);
    }
    // Upturned flying eave tips (`飞檐翘角`) at all 4 corners
    const tipGeo = track(new THREE.BoxGeometry(0.46, 0.12, 0.46));
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const tip = new THREE.Mesh(tipGeo, eaveTileMat);
        tip.position.set(centerX + sx * (spanW * 0.5 + 0.14), baseY + 0.14, sz * (halfD + 0.14));
        tip.rotation.z = sx * -0.32;
        tip.rotation.x = sz * 0.32;
        pailou.add(tip);
      }
    }
  };

  // 4 pale weathered marble columns with carved `抱鼓石` drum-stone plinth bases (central bay 5.7m clear!)
  const drumGeo = track(new THREE.CylinderGeometry(0.38, 0.38, 0.36, 14));
  drumGeo.rotateZ(Math.PI * 0.5);
  for (const px of [-5.8, -2.85, 2.85, 5.8]) {
    const isMain = Math.abs(px) < 4.0;
    const pH = isMain ? 7.4 : 5.7;
    // Stepped granite pedestal + marble neck + paired carved `抱鼓石` flanking drums
    addPailouBox(1.06, 0.52, 1.85, px, 0.26, 0, graniteTrimMat);
    addPailouBox(0.84, 0.44, 1.48, px, 0.74, 0, whiteMarbleMat);
    for (const sz of [-0.58, 0.58]) {
      const dr = new THREE.Mesh(drumGeo, whiteMarbleMat);
      dr.position.set(px, 0.90, sz);
      dr.castShadow = true;
      pailou.add(dr);
    }
    // Tall classical column shaft + capital collar
    addPailouBox(0.56, pH, 0.56, px, pH * 0.5 + 0.5, 0, whiteMarbleMat);
    addPailouBox(0.76, 0.24, 0.76, px, pH + 0.48, 0, graniteTrimMat);
    colliders.push({
      id: `COL_CLIFF_PAILOU_${px}`,
      minX: CLIFF_PAILOU_X + px - 0.52,
      maxX: CLIFF_PAILOU_X + px + 0.52,
      minZ: CLIFF_PAILOU_Z - 0.85,
      maxZ: CLIFF_PAILOU_Z + 0.85,
      minY: CLIFF_PAILOU_Y,
      maxY: CLIFF_PAILOU_Y + pH,
      kind: "pillar",
    });
  }

  // Carved horizontal beams (`额枋`), ornate dark-timber bracket friezes (`斗拱花板`), & side `雀替` brackets
  addPailouBox(12.8, 0.56, 0.68, 0, 4.78, 0, whiteMarbleMat);
  addPailouBox(13.0, 0.30, 0.82, 0, 5.22, 0, graniteTrimMat);
  addPailouBox(6.4, 0.68, 0.72, 0, 6.26, 0, whiteMarbleMat);
  addPailouBox(6.6, 0.34, 0.92, 0, 6.76, 0, darkBeamMat);
  // Decorative side bay timber brackets & gilded cornice trim
  for (const sx of [-1, 1] as const) {
    addPailouBox(2.4, 0.36, 0.50, sx * 4.32, 4.35, 0, darkBeamMat);
    addPailouBox(0.28, 0.22, 0.66, sx * 3.16, 4.18, 0, gildedMat, false);
    addPailouBox(0.28, 0.22, 0.66, sx * 5.48, 4.18, 0, gildedMat, false);
    // Warm hanging palace lantern under each side bay
    addPailouBox(0.06, 0.48, 0.06, sx * 4.32, 3.92, 0, darkBeamMat, false);
    const lan = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.20, 0.46, 8)), lanternGlowMat);
    lan.position.set(sx * 4.32, 3.55, 0);
    pailou.add(lan);
  }

  // Double-sided high-contrast gold-on-obsidian lacquer plaques (`崖壁僧房` south, `归云石窟` north)
  // Exact 3.2:1 aspect ratio matching the 640x200 canvas texture (zero stretched letters!)
  const frontPlaqueMat = track(
    new THREE.MeshStandardMaterial({
      map: track(makeSignTexture("崖壁僧房", "林幽石古 · 由此入山")),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const backPlaqueMat = track(
    new THREE.MeshStandardMaterial({
      map: track(makeSignTexture("归云石窟", "尘嚣渐远 · 心灯长明")),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const pPlaneGeo = track(new THREE.PlaneGeometry(3.84, 1.20));
  const fPlaque = new THREE.Mesh(pPlaneGeo, frontPlaqueMat);
  fPlaque.position.set(0, 5.84, 0.42);
  const bPlaque = new THREE.Mesh(pPlaneGeo, backPlaqueMat);
  bPlaque.position.set(0, 5.84, -0.42);
  bPlaque.rotation.y = Math.PI;
  pailou.add(fPlaque, bPlaque);
  addPailouBox(4.06, 1.38, 0.14, 0, 5.84, 0.33, darkBeamMat, false);
  addPailouBox(4.06, 1.38, 0.14, 0, 5.84, -0.33, darkBeamMat, false);
  // Subtle gilded lotus cornice band framing the plaque crown
  addPailouBox(4.24, 0.10, 0.22, 0, 6.56, 0.34, gildedMat, false);
  addPailouBox(4.24, 0.10, 0.22, 0, 6.56, -0.34, gildedMat, false);

  // Triple stepped curved grey-slate pailou roofs (`三楼歇山飞檐顶`), cleanly separated from central columns!
  addPailouRoof(7.4, 2.30, 6.95, 1.18, 0);
  addPailouRoof(3.55, 1.68, 5.46, 0.82, -4.52);
  addPailouRoof(3.55, 1.68, 5.46, 0.82, 4.52);

  // Paired weathered granite guardian stone lanterns flanking the pailou entry
  for (const sx of [-1, 1] as const) {
    addPailouBox(0.68, 0.35, 0.68, sx * 7.1, 0.175, 1.4, graniteTrimMat);
    addPailouBox(0.36, 1.15, 0.36, sx * 7.1, 0.92, 1.4, graniteTrimMat);
    addPailouBox(0.46, 0.44, 0.46, sx * 7.1, 1.72, 1.4, lanternGlowMat, false);
    addPailouBox(0.86, 0.24, 0.86, sx * 7.1, 2.06, 1.4, graniteTrimMat);
  }
  group.add(pailou);

  // =========================================================================
  // 4. AGED IRREGULAR FLAGSTONE FOOT PLAZA (`山下广场做旧不规则石板`) (Fig. 3)
  //    Spans directly north of PLAT01's sheer north cliff wall (world X=-48..58, Z=-333..-305)!
  // =========================================================================
  const footPlaza = new THREE.Mesh(track(new THREE.BoxGeometry(106.0, 0.68, 28.0)), footPlazaMat);
  footPlaza.position.set(5.0, CLIFF_FOOT_PLAZA_Y - 0.34, -319.0);
  footPlaza.receiveShadow = true;
  group.add(footPlaza);
  // Subtle aged granite border curbing stones along north outer edge of foot plaza
  for (let bx = -44; bx <= 54; bx += 4.2) {
    const curb = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.42, 0)), curbMat);
    curb.scale.set(1.6, 0.55, 0.9);
    curb.position.set(bx, CLIFF_FOOT_PLAZA_Y - 0.05, -332.9);
    curb.rotation.y = ((bx * 7) % 10) * 0.2;
    group.add(curb);
  }
  // Weathered stone temple lanterns grounding the foot plaza in front of the cave cliff
  for (const [lx, lz] of [
    [25.5, -314.0],
    [12.0, -316.0],
    [-4.5, -316.0],
    [-22.0, -316.0],
    [50.5, -318.0],
    [56.5, -318.0],
  ] as Array<[number, number]>) {
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 1.18, 0.62)), stonePadMat);
    base.position.set(lx, CLIFF_FOOT_PLAZA_Y + 0.59, lz);
    const glow = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.44, 0.46)), lanternGlowMat);
    glow.position.set(lx, CLIFF_FOOT_PLAZA_Y + 1.4, lz);
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.24, 0.84)), graniteTrimMat);
    cap.position.set(lx, CLIFF_FOOT_PLAZA_Y + 1.74, lz);
    group.add(base, glow, cap);
  }
  walkables.push(
    makeRectWalkable({
      id: "WALK_CLIFF_FOOT_PLAZA",
      label: "崖壁僧房山下石板广场",
      priority: 5,
      kind: "platform",
      minX: -48.0,
      maxX: 58.0,
      minZ: -333.0,
      maxZ: -305.0,
      yFn: () => CLIFF_FOOT_PLAZA_Y,
    }),
  );

  // =========================================================================
  // 5. WALKABLE DEEP FURNISHED DEMONSTRATION ROCK-CUT CAVE ROOM (`示范石窟 · 云栖禅房`)
  //    Inspired directly by `#28S01..#28S10 静修精舍`: 9.4m deep carved granite chamber!
  //    Local X = -32.0 -> World X = +32.0 (right facing visitors arriving from the east stone path!)
  // =========================================================================
  const makePoemPlaqueTexture = (title: string, lines: string[], bgHex: string) => {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 460;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#d9ad58";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
    ctx.strokeStyle = "#f2d88e";
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, c.width - 40, c.height - 40);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fce7b0";
    ctx.font = "bold 40px serif";
    ctx.fillText(title, c.width * 0.5, 68);
    ctx.strokeStyle = "#c99b44";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, 104);
    ctx.lineTo(c.width - 64, 104);
    ctx.stroke();
    ctx.fillStyle = "#f0dfb6";
    ctx.font = "28px serif";
    lines.forEach((line, idx) => {
      ctx.fillText(line, c.width * 0.5, 166 + idx * 66);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return track(tex);
  };

  const cinnabarMat = track(new THREE.MeshStandardMaterial({ color: 0x7c291e, roughness: 0.62, metalness: 0.06 }));
  const saffronMat = track(new THREE.MeshStandardMaterial({ color: 0xc9922c, roughness: 0.88 }));
  const bambooMat = track(new THREE.MeshStandardMaterial({ color: 0x456b34, roughness: 0.86 }));

  const demoX = -32.0;
  const demoY = CLIFF_FOOT_PLAZA_Y; // 6.0
  const demoW = 8.4;
  const demoD = 11.6; // Deepened 11.6m hollowed granite chamber (Z = -0.75 -> -12.35)!
  const demoH = 4.05;
  const demoMidZ = -6.55;
  const demoBackZ = -12.35;

  // Hollowed rock-cut cave interior shell sharing native granite cliff color (`caveRecessMat` / `cellWallMat`)
  addLocalBox(demoW + 0.4, 0.28, demoD + 0.9, demoX, demoY - 0.14, demoMidZ - 0.05, caveFloorMat); // flush aged flagstone floor
  addLocalBox(demoW + 0.5, 0.36, demoD + 1.0, demoX, demoY + demoH + 0.18, demoMidZ, caveRecessMat); // rugged rock ceiling
  addLocalBox(demoW + 0.5, demoH + 0.4, 0.42, demoX, demoY + demoH * 0.5, demoBackZ - 0.16, caveRecessMat); // deep back rock wall
  addLocalBox(0.36, demoH + 0.4, demoD + 0.8, demoX - demoW * 0.5 - 0.14, demoY + demoH * 0.5, demoMidZ, caveRecessMat);
  addLocalBox(0.36, demoH + 0.4, demoD + 0.8, demoX + demoW * 0.5 + 0.14, demoY + demoH * 0.5, demoMidZ, caveRecessMat);

  // Retreat-style dark walnut wainscoting dado (`木质护墙裙`), wall pilasters & ceiling crossbeams
  for (const sx of [-1, 1] as const) {
    const wx = demoX + sx * (demoW * 0.5 - 0.04);
    addLocalBox(0.08, 1.02, demoD - 0.2, wx, demoY + 0.51, demoMidZ, plankWoodMat);
    addLocalBox(0.12, 0.10, demoD - 0.2, wx, demoY + 1.04, demoMidZ, darkBeamMat);
    for (const pz of [-2.2, -5.2, -8.2, -11.4]) {
      addLocalBox(0.14, demoH, 0.16, wx, demoY + demoH * 0.5, pz, darkBeamMat);
    }
  }
  addLocalBox(demoW - 0.1, 1.02, 0.08, demoX, demoY + 0.51, demoBackZ + 0.08, plankWoodMat);
  addLocalBox(demoW - 0.1, 0.10, 0.12, demoX, demoY + 1.04, demoBackZ + 0.10, darkBeamMat);
  for (const bz of [-2.6, -5.6, -8.6, -11.2]) {
    addLocalBox(demoW + 0.1, 0.22, 0.22, demoX, demoY + demoH - 0.12, bz, darkBeamMat);
  }

  // Front native rock facade piers tightly overlapping dark timber door jambs (eliminates 31.5cm side gaps!)
  addLocalBox(3.24, demoH, 0.42, demoX - 2.81, demoY + demoH * 0.5, -0.75, cellWallMat);
  addLocalBox(3.24, demoH, 0.42, demoX + 2.81, demoY + demoH * 0.5, -0.75, cellWallMat);
  addLocalBox(2.90, 1.18, 0.42, demoX, demoY + 3.48, -0.75, cellWallMat); // seamless doorway lintel header
  addLocalBox(0.22, 2.98, 0.50, demoX - 1.24, demoY + 1.49, -0.75, darkBeamMat);
  addLocalBox(0.22, 2.98, 0.50, demoX + 1.24, demoY + 1.49, -0.75, darkBeamMat);
  addLocalBox(2.80, 0.22, 0.52, demoX, demoY + 2.94, -0.75, darkBeamMat);
  addLocalBox(2.68, 0.09, 0.46, demoX, demoY + 0.045, -0.75, graniteTrimMat); // flush stone threshold

  // Protective dark-grey clay-tile lean-to eave tucked cleanly under the projecting cliff rock overhang!
  const demoEave = addLocalBox(demoW + 1.8, 0.20, 2.8, demoX, demoY + 4.30, 0.55, eaveTileMat, true);
  demoEave.rotation.x = 0.28;
  addLocalBox(demoW + 1.8, 0.16, 0.18, demoX, demoY + 3.86, 1.78, darkBeamMat);
  // Refined signboard above doorway — auto-fitted text inside double gold frame (exact 3.2:1 aspect!)
  const demoSign = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.44, 1.08)),
    track(new THREE.MeshStandardMaterial({ map: track(makeSignTexture("示范石窟 · 云栖", "静修格局 · 可步入参观")), roughness: 0.88 })),
  );
  demoSign.position.set(demoX, demoY + 3.55, -0.49);
  cliffGroup.add(demoSign);

  // SINGLE warm glowing rice-paper lattice window on the right side (left wall kept as solid natural rock!)
  const winX = demoX + 2.82;
  const singleWin = new THREE.Mesh(track(new THREE.PlaneGeometry(1.42, 1.58)), latticeMat);
  singleWin.position.set(winX, demoY + 1.76, -0.51);
  cliffGroup.add(singleWin);
  addLocalBox(1.62, 0.12, 0.22, winX, demoY + 0.96, -0.54, darkBeamMat);
  addLocalBox(1.62, 0.12, 0.22, winX, demoY + 2.56, -0.54, darkBeamMat);

  // Subtle weathered hanging stone lantern beside solid left facade rock for poetic balance
  addLocalBox(0.06, 0.36, 0.06, demoX - 2.35, demoY + 2.66, -0.35, darkBeamMat);
  const entryLantern = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.13, 0.36, 8)), lanternGlowMat);
  entryLantern.position.set(demoX - 2.35, demoY + 2.34, -0.35);
  cliffGroup.add(entryLantern);

  // Open double carved plank doors (swung welcomingly inward — clear 2.3m entry!)
  for (const sx of [-1, 1] as const) {
    const leaf = new THREE.Mesh(track(new THREE.BoxGeometry(1.14, 2.80, 0.08)), plankWoodMat);
    leaf.position.set(demoX + sx * 1.12, demoY + 1.40, -1.42);
    leaf.rotation.y = sx * -Math.PI * 0.48;
    cliffGroup.add(leaf);
  }

  // --- Full `#28S 静修精舍` Interior Furnishings across the full 11.6m depth ---
  // 1) Broad woven straw floor meditation mat (`草席`, 4.6m x 6.4m)
  addLocalBox(4.6, 0.035, 6.4, demoX, demoY + 0.035, -7.2, reedMat);

  // 2) Refined low wooden meditation desk (`案几`) with cinnabar lacquer top, incense burner, tea set, sutra & oil lamp
  addLocalBox(2.4, 0.48, 1.02, demoX, demoY + 0.26, -8.35, darkBeamMat, true);
  addLocalBox(2.22, 0.055, 0.84, demoX, demoY + 0.525, -8.35, cinnabarMat);
  const deskCenser = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.09, 0.14, 12)), gildedMat);
  deskCenser.position.set(demoX, demoY + 0.62, -8.35);
  const teapot = new THREE.Mesh(track(new THREE.SphereGeometry(0.12, 10, 8)), ceramicMat);
  teapot.position.set(demoX - 0.62, demoY + 0.66, -8.33);
  cliffGroup.add(deskCenser, teapot);
  for (const dx of [-0.42, -0.82]) {
    const cup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.038, 0.085, 8)), ceramicMat);
    cup.position.set(demoX + dx, demoY + 0.59, -8.19);
    cliffGroup.add(cup);
  }
  const sutraScroll = addLocalBox(0.52, 0.035, 0.72, demoX + 0.62, demoY + 0.565, -8.37, whiteMarbleMat);
  sutraScroll.rotation.y = -0.18;
  const oilLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 8, 8)), lanternGlowMat);
  oilLamp.position.set(demoX + 0.92, demoY + 0.65, -8.17);
  cliffGroup.add(oilLamp);

  // 3) Centered round crimson meditation cushion (`静修蒲团`) facing the desk & Buddha niche
  const demoCushion = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.49, 0.15, 16)), cushionMat);
  demoCushion.position.set(demoX, demoY + 0.125, -7.1);
  cliffGroup.add(demoCushion);

  // 4) Low wooden meditation cot (`禅榻`) along west wall w/ crimson mattress, folded saffron blanket & bolster pillow
  addLocalBox(1.42, 0.42, 2.85, demoX - 3.05, demoY + 0.21, -7.4, darkBeamMat, true);
  addLocalBox(1.28, 0.14, 2.68, demoX - 3.05, demoY + 0.49, -7.4, cushionMat);
  addLocalBox(1.22, 0.14, 0.98, demoX - 3.05, demoY + 0.61, -7.92, saffronMat);
  const bolster = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.78, 10)), reedMat);
  bolster.rotation.z = Math.PI * 0.5;
  bolster.position.set(demoX - 3.05, demoY + 0.68, -8.46);
  cliffGroup.add(bolster);

  // 5) Tall carved wooden sutra bookcase (`经架`) against north-east deep wall lined with silk sutra volumes
  addLocalBox(1.85, 2.15, 0.44, demoX + 2.85, demoY + 1.075, -11.75, darkBeamMat, true);
  for (const sy of [0.58, 1.08, 1.58]) {
    addLocalBox(1.68, 0.05, 0.38, demoX + 2.85, demoY + sy, -11.73, plankWoodMat);
    for (let k = 0; k < 5; k++) {
      const bookMat = k % 2 === 0 ? saffronMat : cinnabarMat;
      addLocalBox(0.22, 0.30, 0.24, demoX + 2.24 + k * 0.29, demoY + sy + 0.18, -11.71, bookMat);
    }
  }

  // 6) Potted indoor zen bamboo planter (`翠竹盆景`) near east doorway
  const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.24, 0.48, 10)), ceramicMat);
  pot.position.set(demoX + 3.05, demoY + 0.24, -2.75);
  cliffGroup.add(pot);
  for (const [bx, bz, bh] of [[-0.08, 0.04, 1.55], [0.09, -0.05, 1.78], [0.02, 0.08, 1.38]] as Array<[number, number, number]>) {
    const stalk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.036, bh, 6)), bambooMat);
    stalk.position.set(demoX + 3.05 + bx, demoY + 0.46 + bh * 0.5, -2.75 + bz);
    const tuft = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 7, 6)), bambooMat);
    tuft.scale.set(1.2, 0.65, 1.2);
    tuft.position.set(demoX + 3.05 + bx, demoY + 0.46 + bh, -2.75 + bz);
    cliffGroup.add(stalk, tuft);
  }

  // 7) Hanging calligraphy poem plaques matching `#28S01 静修精舍` on east & west cave walls!
  const westPoem = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.18, 1.68)),
    track(
      new THREE.MeshStandardMaterial({
        map: makePoemPlaqueTexture("静观自在", ["心定神清气自和", "松风竹影伴禅灯", "独居一室忘尘喧", "静坐须臾悟本心"], "#2b1615"),
        roughness: 0.85,
      }),
    ),
  );
  westPoem.position.set(demoX - demoW * 0.5 + 0.14, demoY + 2.22, -5.8);
  westPoem.rotation.y = Math.PI * 0.5;
  cliffGroup.add(westPoem);

  const eastPoem = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.18, 1.68)),
    track(
      new THREE.MeshStandardMaterial({
        map: makePoemPlaqueTexture("清净安心", ["一炷清香净六尘", "万缘放下见天真", "林深雾散晨钟起", "自性光明处处春"], "#16243d"),
        roughness: 0.85,
      }),
    ),
  );
  eastPoem.position.set(demoX + demoW * 0.5 - 0.14, demoY + 2.22, -7.2);
  eastPoem.rotation.y = -Math.PI * 0.5;
  cliffGroup.add(eastPoem);

  // 8) Recessed back-wall stone Buddha niche (`石龛`) w/ seamless seated golden Buddha, glowing halo & top plaque
  addLocalBox(2.4, 2.25, 0.42, demoX, demoY + 1.56, demoBackZ + 0.34, graniteTrimMat);
  const halo = new THREE.Mesh(track(new THREE.CircleGeometry(0.72, 20)), lanternGlowMat);
  halo.position.set(demoX, demoY + 1.66, demoBackZ + 0.58);
  cliffGroup.add(halo);
  const lotusBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.54, 0.24, 14)), gildedMat);
  lotusBase.position.set(demoX, demoY + 0.92, demoBackZ + 0.72);
  const buddhaLap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.35, 0.39, 0.16, 14)), gildedMat);
  buddhaLap.position.set(demoX, demoY + 1.11, demoBackZ + 0.72);
  const buddhaTorso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.28, 0.44, 12)), gildedMat);
  buddhaTorso.position.set(demoX, demoY + 1.38, demoBackZ + 0.72);
  const buddhaShoulders = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), gildedMat);
  buddhaShoulders.scale.set(1.22, 0.62, 0.78);
  buddhaShoulders.position.set(demoX, demoY + 1.57, demoBackZ + 0.72);
  const buddhaNeck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.105, 0.14, 10)), gildedMat);
  buddhaNeck.position.set(demoX, demoY + 1.68, demoBackZ + 0.72);
  const buddhaHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), gildedMat);
  buddhaHead.position.set(demoX, demoY + 1.84, demoBackZ + 0.72);
  const buddhaCrown = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 10, 8)), gildedMat);
  buddhaCrown.position.set(demoX, demoY + 2.01, demoBackZ + 0.72);
  cliffGroup.add(lotusBase, buddhaLap, buddhaTorso, buddhaShoulders, buddhaNeck, buddhaHead, buddhaCrown);

  const innerPlaque = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.56, 0.72)),
    track(new THREE.MeshStandardMaterial({ map: track(makeSignTexture("静观自在")), roughness: 0.88 })),
  );
  innerPlaque.position.set(demoX, demoY + 3.22, demoBackZ + 0.22);
  cliffGroup.add(innerPlaque);

  // 9) Trio of hanging warm silk palace lanterns + warm interior point lights lighting the full 11.6m depth!
  for (const lz of [-3.6, -7.2, -10.2]) {
    addLocalBox(0.05, 0.65, 0.05, demoX, demoY + demoH - 0.55, lz, darkBeamMat);
    const lGlow = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.20, 0.48, 10)), lanternGlowMat);
    lGlow.position.set(demoX, demoY + demoH - 1.04, lz);
    cliffGroup.add(lGlow);
    const pt = new THREE.PointLight(0xffb862, 2.5, 18, 1.35);
    pt.position.set(demoX, demoY + 2.55, lz);
    cliffGroup.add(pt);
  }

  // Register walkable interior floor all the way to the deep carved back wall (`local Z = -11.85`)
  const demoMinX = Math.min(toWorldX(demoX - demoW * 0.5 + 0.25), toWorldX(demoX + demoW * 0.5 - 0.25));
  const demoMaxX = Math.max(toWorldX(demoX - demoW * 0.5 + 0.25), toWorldX(demoX + demoW * 0.5 - 0.25));
  const demoMinZ = Math.min(toWorldZ(-11.85), toWorldZ(-0.2));
  const demoMaxZ = Math.max(toWorldZ(-11.85), toWorldZ(-0.2));
  walkables.push(
    makeRectWalkable({
      id: "WALK_CLIFF_DEMO_ROOM",
      label: "示范石窟 · 云栖禅房",
      priority: 7,
      kind: "interior",
      minX: demoMinX,
      maxX: demoMaxX,
      minZ: demoMinZ,
      maxZ: demoMaxZ,
      yFn: () => demoY + 0.04,
    }),
  );

  // =========================================================================
  // 6. CLIFFSIDE MONASTERY — REFERENCE PAINTING LAYOUT
  //    Facing SOUTH from `山下` plaza (LEFT = -localX, RIGHT = +localX):
  //    • LEFT WING: 4-tier stepped cave pyramid (7 -> 6 -> 5 -> 4 bays, Y=18.0..31.2m)
  //    • CENTER SPINE: single dramatic straight diagonal wooden staircase rising
  //      continuously up-left from `山下` (Y=6.0m) straight to Tier 1 (Y=31.2m)
  //    • RIGHT WING: sweeping 2-tier horizontal cliffside corridor (8 bays x 2, Y=13.2 & 18.0m)
  //    • LOWER COURTYARD (BOTTOM-LEFT): double-eave grey-tile halls (`迎云寮` & `栖云阁`)
  //      with twisted bonsai pines, warm stone lanterns & low brick walls.
  //    Strictly BELOW the 74..98m cloud sea (roof crown ~35.5m) -> ZERO visibility from 124m deck!
  // =========================================================================
  const postGeo = track(new THREE.BoxGeometry(0.14, 1.08, 0.14));
  const stairPostGeo = track(new THREE.BoxGeometry(0.11, 1.06, 0.11));
  const planterPotGeo = track(new THREE.CylinderGeometry(0.26, 0.19, 0.34, 8));
  const planterFoliageGeo = track(new THREE.DodecahedronGeometry(0.32, 0));
  const wallLanternGeo = track(new THREE.CylinderGeometry(0.14, 0.12, 0.30, 8));
  const mossDrapeGeo = track(new THREE.DodecahedronGeometry(0.55, 0));

  const makeVerticalPlaqueTex = (text: string) => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 192;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#4d3522";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#b8904a";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
    ctx.fillStyle = "#f2dfb0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 28px serif";
    const chars = Array.from(text).slice(0, 4);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, c.width * 0.5, 34 + idx * 42);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return track(tex);
  };
  const verticalPlaqueTitles = [
    "听云斋", "松涛居", "静心堂", "栖霞窟", "枕石轩", "明心洞", "清净寮", "归云庵",
    "漱玉斋", "问禅房", "空山居", "浮生歇", "观自在", "般若窟", "竹露堂", "慈云居",
  ];
  const verticalPlaqueMats = verticalPlaqueTitles.map((t) =>
    track(new THREE.MeshStandardMaterial({ map: makeVerticalPlaqueTex(t), roughness: 0.86 })),
  );
  const vertPlaqueGeo = track(new THREE.PlaneGeometry(0.38, 1.12));

  const addVerandaDeck = (
    id: string,
    x0: number,
    x1: number,
    fy: number,
    walkD = 2.65,
    railingFront = true,
    railingLeft = false,
    railingRight = false,
    addProps = true,
  ) => {
    const w = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    addLocalBox(w, 0.28, walkD, cx, fy - 0.14, walkD * 0.5, plankWoodMat, true);
    addLocalBox(w, 0.24, 0.26, cx, fy - 0.38, walkD - 0.25, darkBeamMat);

    // Traditional cantilevered diagonal timber strut braces anchoring veranda firmly into cliff face
    const braceCount = Math.max(2, Math.round(w / 4.2) + 1);
    for (let i = 0; i < braceCount; i++) {
      const bx = x0 + 0.55 + (i / Math.max(1, braceCount - 1)) * (w - 1.1);
      const brace = new THREE.Mesh(track(new THREE.BoxGeometry(0.19, 3.6, 0.19)), darkBeamMat);
      brace.position.set(bx, fy - 1.65, walkD * 0.42);
      brace.rotation.x = 0.72;
      cliffGroup.add(brace);
    }

    if (railingFront) {
      addLocalBox(w, 0.10, 0.12, cx, fy + 1.02, walkD - 0.12, darkBeamMat);
      addLocalBox(w, 0.08, 0.08, cx, fy + 0.52, walkD - 0.12, darkBeamMat);
      const numPosts = Math.max(2, Math.round(w / 2.2));
      for (let i = 0; i <= numPosts; i++) {
        const px = x0 + (i / numPosts) * w;
        const p = new THREE.Mesh(postGeo, darkBeamMat);
        p.position.set(px, fy + 0.54, walkD - 0.12);
        cliffGroup.add(p);
      }
      colliders.push({
        id: `COL_CLIFF_RAIL_${id}`,
        minX: Math.min(toWorldX(x0), toWorldX(x1)),
        maxX: Math.max(toWorldX(x0), toWorldX(x1)),
        minZ: Math.min(toWorldZ(walkD - 0.28), toWorldZ(walkD + 0.08)),
        maxZ: Math.max(toWorldZ(walkD - 0.28), toWorldZ(walkD + 0.08)),
        minY: oy + fy - 0.4,
        maxY: oy + fy + 1.6,
        kind: "guardrail",
      });
    }
    if (railingLeft) {
      addLocalBox(0.12, 0.10, walkD, x0 + 0.08, fy + 1.02, walkD * 0.5, darkBeamMat);
      colliders.push({
        id: `COL_CLIFF_RAIL_L_${id}`,
        minX: Math.min(toWorldX(x0 - 0.08), toWorldX(x0 + 0.22)),
        maxX: Math.max(toWorldX(x0 - 0.08), toWorldX(x0 + 0.22)),
        minZ: Math.min(toWorldZ(0), toWorldZ(walkD)),
        maxZ: Math.max(toWorldZ(0), toWorldZ(walkD)),
        minY: oy + fy - 0.4,
        maxY: oy + fy + 1.6,
        kind: "guardrail",
      });
    }
    if (railingRight) {
      addLocalBox(0.12, 0.10, walkD, x1 - 0.08, fy + 1.02, walkD * 0.5, darkBeamMat);
      colliders.push({
        id: `COL_CLIFF_RAIL_R_${id}`,
        minX: Math.min(toWorldX(x1 - 0.22), toWorldX(x1 + 0.08)),
        maxX: Math.max(toWorldX(x1 - 0.22), toWorldX(x1 + 0.08)),
        minZ: Math.min(toWorldZ(0), toWorldZ(walkD)),
        maxZ: Math.max(toWorldZ(0), toWorldZ(walkD)),
        minY: oy + fy - 0.4,
        maxY: oy + fy + 1.6,
        kind: "guardrail",
      });
    }

    // Subtle potted greenery accenting veranda railings like the painting
    if (addProps && w > 8.0) {
      for (let px = x0 + 2.6; px < x1 - 2.0; px += 6.8) {
        const potMesh = new THREE.Mesh(planterPotGeo, ceramicMat);
        potMesh.position.set(px, fy + 0.17, walkD - 0.62);
        const foliage = new THREE.Mesh(planterFoliageGeo, bambooMat);
        foliage.scale.set(1.15, 0.9, 1.15);
        foliage.position.set(px, fy + 0.56, walkD - 0.62);
        cliffGroup.add(potMesh, foliage);
      }
    }

    walkables.push(
      makeRectWalkable({
        id: `WALK_CLIFF_${id}`,
        label: `崖壁僧房 · ${id}`,
        priority: 6,
        kind: "platform",
        minX: Math.min(toWorldX(x0 - 0.15), toWorldX(x1 + 0.15)),
        maxX: Math.max(toWorldX(x0 - 0.15), toWorldX(x1 + 0.15)),
        minZ: Math.min(toWorldZ(-0.15), toWorldZ(walkD - 0.12)),
        maxZ: Math.max(toWorldZ(-0.15), toWorldZ(walkD - 0.12)),
        yFn: () => oy + fy,
      }),
    );
  };

  const addExteriorStair = (
    id: string,
    xStart: number,
    yStart: number,
    xEnd: number,
    yEnd: number,
    zCenter = 2.6,
    stairW = 2.2,
    addLanterns = true,
  ) => {
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(12, Math.round(len / 0.58));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sx = xStart + dx * t;
      const sy = yStart + dy * t;
      addLocalBox(Math.abs(dx) / steps + 0.16, 0.16, stairW, sx, sy - 0.08, zCenter, plankWoodMat, false);
    }
    const angleZ = Math.atan2(dy, dx);
    // Double dark timber stringers & double handrails on BOTH sides of the spine!
    for (const sz of [zCenter - stairW * 0.48, zCenter + stairW * 0.48]) {
      const stringer = new THREE.Mesh(track(new THREE.BoxGeometry(len + 0.25, 0.30, 0.16)), darkBeamMat);
      stringer.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 - 0.18, sz);
      stringer.rotation.z = angleZ;
      cliffGroup.add(stringer);
      const railTop = new THREE.Mesh(track(new THREE.BoxGeometry(len + 0.18, 0.10, 0.11)), darkBeamMat);
      railTop.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 + 0.96, sz);
      railTop.rotation.z = angleZ;
      const railMid = new THREE.Mesh(track(new THREE.BoxGeometry(len + 0.18, 0.07, 0.08)), darkBeamMat);
      railMid.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 + 0.48, sz);
      railMid.rotation.z = angleZ;
      cliffGroup.add(railTop, railMid);
      // Vertical timber balusters along the inclined stair flight
      const posts = Math.max(3, Math.round(len / 2.3));
      for (let k = 0; k <= posts; k++) {
        const pt = k / posts;
        const p = new THREE.Mesh(stairPostGeo, darkBeamMat);
        p.position.set(xStart + dx * pt, yStart + dy * pt + 0.50, sz);
        cliffGroup.add(p);
      }
    }
    if (addLanterns) {
      const lan = new THREE.Mesh(wallLanternGeo, lanternGlowMat);
      lan.position.set(xStart + dx * 0.5, yStart + dy * 0.5 + 1.24, zCenter + stairW * 0.48);
      cliffGroup.add(lan);
    }

    walkables.push(
      makeOrientedWalkableQuad({
        id: `WALK_CLIFF_STAIR_${id}`,
        label: "崖壁斜向木栈梯",
        priority: 7,
        kind: "stair",
        ax: toWorldX(xStart),
        ay: oy + yStart,
        az: toWorldZ(zCenter),
        bx: toWorldX(xEnd),
        by: oy + yEnd,
        bz: toWorldZ(zCenter),
        widthM: stairW + 0.3,
        endPadM: 0.45,
        sidePadM: 0.25,
      }),
    );
  };

  // --- Shared helper: draping mossy eaves & continuous grey-slate tiled corridor roof ---
  const addGalleryRoof = (x0: number, x1: number, fy: number, mossSeed: number) => {
    const w = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    addLocalBox(w + 1.8, 0.92, 2.8, cx, fy + 3.92, -0.65, cliffDarkMat);
    const eave = addLocalBox(w + 1.4, 0.18, 2.65, cx, fy + 3.44, 0.86, eaveTileMat, true);
    eave.rotation.x = 0.28;
    addLocalBox(w + 1.5, 0.16, 0.20, cx, fy + 3.78, -0.35, graniteTrimMat); // crisp grey ridge beam
    addLocalBox(w + 1.4, 0.14, 0.16, cx, fy + 3.06, 2.04, darkBeamMat); // exposed dark wood fascia
    // Subtle dark-green trailing moss tufts hugging the tiled roof eaves (matching reference!)
    const mossRand = mulberry32(mossSeed);
    for (let mx = x0 + 1.6; mx < x1 - 1.2; mx += 3.8 + mossRand() * 2.4) {
      const m = new THREE.Mesh(mossDrapeGeo, mossMat);
      m.position.set(mx, fy + 3.38 + (mossRand() - 0.5) * 0.12, 1.38 + mossRand() * 0.42);
      m.scale.set(1.35 + mossRand() * 0.9, 0.42 + mossRand() * 0.22, 0.78 + mossRand() * 0.25);
      cliffGroup.add(m);
    }
  };

  // --- Shared helper: render a single cliffside cave bay (interactive door or scenic wing room) ---
  const benchGeo = track(new THREE.BoxGeometry(1.15, 0.24, 0.72));
  const leafGeo = track(new THREE.BoxGeometry(1.18, 2.34, 0.09));
  const plateGeo = track(new THREE.PlaneGeometry(1.24, 0.58));
  const winGeo = track(new THREE.PlaneGeometry(0.98, 1.22));
  const lampGeo = track(new THREE.SphereGeometry(0.15, 8, 8));
  const staticDoorLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x513825, roughness: 0.86 }));
  const doorNodes: DoorNode[] = [];
  let scenicBayIdx = 0;

  const addCliffBay = (
    bayW: number,
    localX: number,
    fy: number,
    isLeftEdge: boolean,
    isRightEdge: boolean,
    doorSpec?: { floor: number; slot: number; doorNumber: number },
  ) => {
    const lit = scenicBayIdx % 2 === 0 || Boolean(doorSpec);
    const localIdx = scenicBayIdx++;
    // Granite pilasters unifying carved rooms seamlessly into the native grey cliff color
    if (isLeftEdge) {
      addLocalBox(0.50, 3.65, 1.65, localX - bayW * 0.5, fy + 1.82, -0.45, cliffDarkMat);
    }
    addLocalBox(0.46, 3.65, 1.62, localX + bayW * 0.5, fy + 1.82, -0.45, isRightEdge ? cliffDarkMat : cliffStoneMat);

    // Recessed granite cave front wall (exact same hue as surrounding mountain!)
    addLocalBox(bayW - 0.44, 3.30, 0.36, localX, fy + 1.65, -0.78, cellWallMat);

    // Warm glowing lattice window (alternating warm candle glow & calm dusk slate)
    const winMat = lit ? latticeMat : darkBeamMat;
    const win = new THREE.Mesh(winGeo, winMat);
    win.position.set(localX + Math.min(1.04, bayW * 0.24), fy + 1.72, -0.57);
    cliffGroup.add(win);

    // Hanging vertical dark-wood calligraphy plaque beside door/window
    const vp = new THREE.Mesh(vertPlaqueGeo, verticalPlaqueMats[localIdx % verticalPlaqueMats.length]);
    vp.position.set(localX + Math.min(1.72, bayW * 0.40), fy + 1.98, -0.55);
    cliffGroup.add(vp);

    // Occasional warm glowing wall lantern suspended beneath the roof eave
    if (localIdx % 2 === 0) {
      const wl = new THREE.Mesh(wallLanternGeo, lanternGlowMat);
      wl.position.set(localX - bayW * 0.42, fy + 2.52, -0.20);
      cliffGroup.add(wl);
    }

    if (doorSpec) {
      const doorId = `cliff_${String(doorSpec.doorNumber).padStart(3, "0")}`;
      // Full carved inner rock chamber behind every interactive Firestore door!
      addLocalBox(3.45, 3.10, 0.22, localX, fy + 1.55, -4.4, caveRecessMat);
      addLocalBox(3.45, 0.22, 3.8, localX, fy + 0.02, -2.6, caveFloorMat);
      addLocalBox(3.45, 0.22, 3.8, localX, fy + 3.05, -2.6, caveRecessMat);
      addLocalBox(0.24, 3.10, 3.8, localX - 1.68, fy + 1.55, -2.6, caveRecessMat);
      addLocalBox(0.24, 3.10, 3.8, localX + 1.68, fy + 1.55, -2.6, caveRecessMat);

      const cushion = new THREE.Mesh(benchGeo, cushionMat);
      cushion.position.set(localX - 0.45, fy + 0.24, -2.4);
      cliffGroup.add(cushion);

      const lampMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffdf9a,
          emissive: 0xffb347,
          emissiveIntensity: 0.65,
          roughness: 0.4,
        }),
      );
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(localX - 0.45, fy + 2.45, -2.05);
      cliffGroup.add(lamp);

      const pivot = new THREE.Group();
      pivot.position.set(localX - 1.06, fy + 1.24, -0.56);
      const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x4f3827, roughness: 0.85 }));
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(0.59, 0, 0);
      pivot.add(leaf);
      cliffGroup.add(pivot);

      const plateTex = track(makeNameplateTexture(`#${String(doorSpec.doorNumber).padStart(3, "0")}`, "待开凿石窟", "stone", 0));
      const plateMat = track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.68 }));
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(localX - 0.46, fy + 2.82, -0.54);
      cliffGroup.add(plate);

      const doorWorldX = toWorldX(localX - 0.46);
      const doorWorldY = oy + fy;
      const doorWorldZ = toWorldZ(-0.56);
      // Dynamic physical barrier preventing unauthorized visitors from walking through closed cliff rooms
      const doorCollider: V92CollisionBox = {
        id: `COL_CLIFF_DOOR_${doorId}`,
        minX: doorWorldX - 1.65,
        maxX: doorWorldX + 1.65,
        minZ: doorWorldZ - 0.55,
        maxZ: doorWorldZ + 0.55,
        minY: doorWorldY,
        maxY: doorWorldY + 3.2,
        kind: "door",
        sweepBounds: {
          minX: doorWorldX - 1.65,
          maxX: doorWorldX + 1.65,
          minZ: doorWorldZ - 0.55,
          maxZ: doorWorldZ + 0.55,
        },
      };
      colliders.push(doorCollider);

      doorNodes.push({
        doorId,
        doorNumber: doorSpec.doorNumber,
        floor: doorSpec.floor,
        slot: doorSpec.slot,
        worldX: doorWorldX,
        worldY: doorWorldY,
        worldZ: toWorldZ(-0.3),
        pivot,
        leafMat,
        plateMat,
        plateTex,
        lampMat,
        collider: doorCollider,
        targetOpen: false,
        openProgress: 0,
        record: null,
      });
    } else {
      // Static carved dark-wood door matching interactive rooms seamlessly
      const sLeaf = new THREE.Mesh(leafGeo, staticDoorLeafMat);
      sLeaf.position.set(localX - 0.46, fy + 1.24, -0.56);
      cliffGroup.add(sLeaf);
      addLocalBox(1.36, 0.14, 0.14, localX - 0.46, fy + 2.48, -0.56, darkBeamMat);
    }
  };

  // --- ELEVATION SYSTEM (strictly BELOW Y=74..98m cloud sea!) ---
  const rightLowY = 13.2; // Right Wing Lower Gallery
  const t4Y = 18.0; // Left Pyramid Bottom Tier (Tier 4) AND Right Wing Upper Gallery!
  const t3Y = 22.4; // Left Pyramid Tier 3
  const t2Y = 26.8; // Left Pyramid Tier 2
  const t1Y = 31.2; // Left Pyramid Top Crown (Tier 1) — roof top ~35.5m!

  // --- CENTRAL STRAIGHT DIAGONAL WOODEN STAIRCASE SPINE (exact match to painting!) ---
  addVerandaDeck("BASE_LAND", 9.6, 15.6, 6.0, 5.2, true, false, true, false);
  // Short grounded stone entry steps onto BASE_LAND from foot plaza
  addExteriorStair("ENTRY", 14.5, 6.0, 12.2, 6.2, 3.9, 2.2, false);
  // Flight 1: dramatic straight climb up-left from `山下` courtyard straight to Right Wing Lower landing!
  addExteriorStair("SPINE_1", 11.8, 6.0, 3.2, rightLowY, 3.9, 2.3, true);
  // Junction landing connecting Flight 1, Flight 2, AND Right Wing Lower Gallery (`Y = 13.2m`)
  addVerandaDeck("MID_R", 0.2, 4.8, rightLowY, 5.2, true, true, false, false);
  // Flight 2: straight climb continuing up-left to the central junction (`Y = 18.0m`)
  addExteriorStair("SPINE_2", 2.2, rightLowY, -2.4, t4Y, 3.55, 2.2, true);
  // Bridge landing linking Left Pyramid Tier 4 AND Right Wing Upper Gallery seamlessly at `Y = 18.0m`!
  addVerandaDeck("MID_U", -4.2, 2.8, t4Y, 4.65, true, false, false, false);
  // Flights 3–5: straight diagonal spine hugging the east stepped flank of the 4-tier pyramid!
  addExteriorStair("SPINE_3", -3.2, t4Y, -7.2, t3Y, 3.12, 2.05, true);
  addExteriorStair("SPINE_4", -7.2, t3Y, -11.2, t2Y, 3.12, 2.05, true);
  addExteriorStair("SPINE_5", -11.2, t2Y, -15.2, t1Y, 3.12, 2.05, true);

  // --- LEFT WING: 4-TIER STEPPED CAVE PYRAMID (7 -> 6 -> 5 -> 4 bays = 22 bays, 16 interactive doors!) ---
  const leftPyramidTiers: Array<{
    id: string;
    floor: number;
    fy: number;
    x0: number;
    bayW: number;
    count: number;
    doorStart?: number;
    doorCount?: number;
    doorOffset?: number;
  }> = [
    { id: "TIER4", floor: 4, fy: t4Y, x0: -35.8, bayW: 4.6, count: 7, doorStart: 12, doorCount: 5, doorOffset: 2 },
    { id: "TIER3", floor: 3, fy: t3Y, x0: -34.2, bayW: 4.4, count: 6, doorStart: 8, doorCount: 4, doorOffset: 1 },
    { id: "TIER2", floor: 2, fy: t2Y, x0: -32.8, bayW: 4.2, count: 5, doorStart: 4, doorCount: 4, doorOffset: 1 },
    { id: "TIER1", floor: 1, fy: t1Y, x0: -31.6, bayW: 4.0, count: 4, doorStart: 1, doorCount: 3, doorOffset: 0 },
  ];

  for (let ti = 0; ti < leftPyramidTiers.length; ti++) {
    const t = leftPyramidTiers[ti];
    const tierW = t.count * t.bayW;
    const x1 = t.x0 + tierW;
    addVerandaDeck(t.id, t.x0 - 1.4, x1 + 2.2, t.fy, 2.65, true, true, false, true);
    addGalleryRoof(t.x0 - 0.6, x1 + 0.6, t.fy, 510 + ti * 31);
    for (let s = 0; s < t.count; s++) {
      const localX = t.x0 + (s + 0.5) * t.bayW;
      const dStart = t.doorStart ?? 0;
      const dOff = t.doorOffset ?? 0;
      const dCnt = t.doorCount ?? 0;
      const hasDoor = dCnt > 0 && s >= dOff && s < dOff + dCnt;
      addCliffBay(
        t.bayW,
        localX,
        t.fy,
        s === 0,
        s === t.count - 1,
        hasDoor ? { floor: t.floor, slot: s - dOff, doorNumber: dStart + (s - dOff) } : undefined,
      );
    }
  }

  // --- RIGHT WING: SWEEPING 2-TIER HORIZONTAL CLIFFSIDE CORRIDOR (8 bays x 2 tiers!) ---
  const rwX0 = 2.0;
  const rwBayW = 4.4;
  const rwCount = 8;
  const rwX1 = rwX0 + rwBayW * rwCount; // +37.2

  addVerandaDeck("RW_LOWER", rwX0 - 0.6, rwX1 + 2.0, rightLowY, 2.65, true, false, true, true);
  addGalleryRoof(rwX0 - 0.6, rwX1 + 0.8, rightLowY, 801);
  for (let s = 0; s < rwCount; s++) {
    addCliffBay(rwBayW, rwX0 + (s + 0.5) * rwBayW, rightLowY, s === 0, s === rwCount - 1);
  }

  addVerandaDeck("RW_UPPER", rwX0 - 0.6, rwX1 + 1.2, t4Y, 2.65, true, false, true, true);
  addGalleryRoof(rwX0 - 0.8, rwX1 + 1.0, t4Y, 919);
  for (let s = 0; s < rwCount; s++) {
    addCliffBay(rwBayW, rwX0 + (s + 0.5) * rwBayW, t4Y, s === 0, s === rwCount - 1);
  }

  // --- LOWER COURTYARD BUILDINGS (`崖下古寺建筑群` — BOTTOM-LEFT IN REFERENCE PAINTING!) ---
  // Traditional Han-Buddhist double-eave grey-slate tiled pavilions with upturned flying eaves!
  const addTraditionalPavilion = (
    id: string,
    cx: number,
    baseY: number,
    cz: number,
    width: number,
    depth: number,
    yaw: number,
    doubleEave: boolean,
  ) => {
    const pv = new THREE.Group();
    pv.name = `CLIFF_COURTYARD_${id}`;
    pv.position.set(cx, baseY, cz);
    pv.rotation.y = yaw;

    const addPvBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cs = false) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = cs;
      m.receiveShadow = true;
      pv.add(m);
      return m;
    };

    const addSlopedRoof = (rw: number, rd: number, ry: number, pitch: number, ridge = false) => {
      const halfD = rd * 0.52;
      const slopeLen = halfD / Math.cos(pitch);
      const lift = halfD * Math.tan(pitch);
      const front = addPvBox(rw, 0.18, slopeLen, 0, ry + lift * 0.5, halfD * 0.5, eaveTileMat, true);
      front.rotation.x = pitch;
      const back = addPvBox(rw, 0.18, slopeLen, 0, ry + lift * 0.5, -halfD * 0.5, eaveTileMat, true);
      back.rotation.x = -pitch;
      // Dark upturned flying-eave corner finials
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const tip = addPvBox(0.95, 0.16, 0.95, sx * (rw * 0.5 - 0.1), ry + 0.18, sz * (rd * 0.5 - 0.1), darkBeamMat);
          tip.rotation.set(sz * -0.22, 0, sx * 0.22);
        }
      }
      if (ridge) {
        addPvBox(rw * 0.96, 0.28, 0.34, 0, ry + lift + 0.08, 0, graniteTrimMat);
        for (const sx of [-1, 1] as const) {
          addPvBox(0.32, 0.52, 0.32, sx * (rw * 0.45), ry + lift + 0.24, 0, graniteTrimMat);
        }
      }
    };

    // Stepped stone foundation plinth
    const plinthH = 0.72;
    addPvBox(width + 1.2, plinthH, depth + 1.2, 0, plinthH * 0.5, 0, graniteTrimMat, true);

    // Lower hall timber walls, dark walnut corner columns & warm glowing lattice windows/doors
    const wallH = 3.25;
    addPvBox(width - 0.3, wallH, depth - 0.3, 0, plinthH + wallH * 0.5, 0, plankWoodMat, true);
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        addPvBox(0.34, wallH + 0.2, 0.34, sx * (width * 0.48), plinthH + wallH * 0.5, sz * (depth * 0.48), darkBeamMat);
      }
    }
    // Glowing front/back lattice bays + warm corner hanging lanterns
    for (const fz of [-1, 1] as const) {
      const bayCount = Math.max(2, Math.floor(width / 3.0));
      for (let bi = 0; bi < bayCount; bi++) {
        const bx = -width * 0.34 + (bayCount > 1 ? (bi / (bayCount - 1)) * width * 0.68 : 0);
        addPvBox(1.55, 2.05, 0.08, bx, plinthH + 1.38, fz * (depth * 0.48 + 0.02), latticeMat);
      }
    }
    for (const sx of [-1, 1] as const) {
      const lan = new THREE.Mesh(wallLanternGeo, lanternGlowMat);
      lan.position.set(sx * (width * 0.42), plinthH + 2.65, depth * 0.56 + 0.2);
      pv.add(lan);
    }

    // Lower skirt eave
    const lowerEaveY = plinthH + wallH;
    addSlopedRoof(width + 2.6, depth + 2.6, lowerEaveY - 0.12, 0.34, !doubleEave);

    // Upper clerestory + sweeping double-eave flying grey-slate roof!
    if (doubleEave) {
      const upH = 1.65;
      addPvBox(width * 0.72, upH, depth * 0.68, 0, lowerEaveY + upH * 0.5 + 0.25, 0, darkBeamMat, true);
      addPvBox(width * 0.52, 0.72, depth * 0.70, 0, lowerEaveY + 1.15, 0, latticeMat);
      addSlopedRoof(width * 0.92 + 1.8, depth * 0.88 + 1.8, lowerEaveY + upH + 0.22, 0.42, true);
    }

    // Warm interior courtyard ambient spill light
    const pLight = new THREE.PointLight(0xffb45c, 2.2, 16, 1.4);
    pLight.position.set(0, plinthH + 2.0, depth * 0.5 + 1.4);
    pv.add(pLight);

    cliffGroup.add(pv);

    // Solid axis-aligned collider matching pavilion footprint
    const hw = width * 0.55;
    const hd = depth * 0.55;
    colliders.push({
      id: `COL_CLIFF_COURTYARD_${id}`,
      minX: Math.min(toWorldX(cx - hw), toWorldX(cx + hw)),
      maxX: Math.max(toWorldX(cx - hw), toWorldX(cx + hw)),
      minZ: Math.min(toWorldZ(cz - hd), toWorldZ(cz + hd)),
      maxZ: Math.max(toWorldZ(cz - hd), toWorldZ(cz + hd)),
      minY: oy + baseY,
      maxY: oy + baseY + 8.5,
      kind: "wall",
    });
  };

  // Helper: twisted sculptural courtyard bonsai pine (`盆景迎客松`) in stone planter
  const addCourtyardBonsaiPine = (px: number, py: number, pz: number, lean: number, scale: number) => {
    const bp = new THREE.Group();
    bp.position.set(px, py, pz);
    bp.scale.setScalar(scale);
    const planter = new THREE.Mesh(track(new THREE.CylinderGeometry(1.05, 0.92, 0.55, 8)), graniteTrimMat);
    planter.position.y = 0.275;
    bp.add(planter);
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.26, 2.9, 7)), pineBarkMat);
    trunk.rotation.z = lean;
    trunk.position.set(-Math.sin(lean) * 0.65, 1.65, 0);
    bp.add(trunk);
    const padGeo = track(new THREE.SphereGeometry(0.95, 9, 7));
    for (const [dx, dy, dz, sx, sy, sz] of [
      [-Math.sin(lean) * 1.2, 2.85, 0.2, 1.45, 0.36, 1.1],
      [-Math.sin(lean) * 1.7, 2.25, -0.35, 1.15, 0.34, 0.92],
      [-Math.sin(lean) * 0.5, 3.25, -0.15, 1.05, 0.32, 0.88],
    ] as Array<[number, number, number, number, number, number]>) {
      const pad = new THREE.Mesh(padGeo, pineNeedleMat);
      pad.position.set(dx, dy, dz);
      pad.scale.set(sx, sy, sz);
      bp.add(pad);
    }
    cliffGroup.add(bp);
  };

  // 1) Raised terrace & mid-ground pavilion `栖云阁` tucked right beneath the east flank of Left Tier 4!
  addLocalBox(12.2, 1.4, 8.8, -44.5, CLIFF_FOOT_PLAZA_Y + 0.7, 5.8, graniteTrimMat, true);
  // Terrace low stone balustrade railing overlooking the courtyard plaza
  addLocalBox(12.2, 0.78, 0.24, -44.5, CLIFF_FOOT_PLAZA_Y + 1.78, 10.05, graniteTrimMat);
  addTraditionalPavilion("XIYUNGE", -44.5, CLIFF_FOOT_PLAZA_Y + 1.4, 5.4, 8.8, 6.0, 0.14, false);

  // 2) Foreground grand double-eave grey-slate hall `迎云寮` framing the bottom-left corner of the courtyard!
  // Leaves a wide 11m+ clear arrival walkway between `迎云寮` (Z=16.6..25) and `栖云阁` (Z=2..10)!
  addTraditionalPavilion("YINGYUNLIAO", -36.5, CLIFF_FOOT_PLAZA_Y, 21.0, 11.4, 7.6, 0.24, true);

  // Low grey-brick courtyard walls framing the south/west edge of the foreground hall (clear of walkway!)
  addLocalBox(8.6, 1.65, 0.55, -24.5, CLIFF_FOOT_PLAZA_Y + 0.82, 23.2, graniteTrimMat, true);
  addLocalBox(8.8, 0.22, 0.76, -24.5, CLIFF_FOOT_PLAZA_Y + 1.72, 23.2, eaveTileMat);

  // Sculpted courtyard bonsai pines (`迎客松`) grounding the pavilions (matching reference painting!)
  addCourtyardBonsaiPine(-29.2, CLIFF_FOOT_PLAZA_Y, 19.6, 0.28, 1.05);
  addCourtyardBonsaiPine(-44.8, CLIFF_FOOT_PLAZA_Y, 19.8, -0.24, 1.12);
  addCourtyardBonsaiPine(-37.8, CLIFF_FOOT_PLAZA_Y, 10.6, 0.22, 0.96);

  // =========================================================================
  // 7. MERIT FOREST (功德林 — flat sunlit terrace at 190, 0, 150)
  // =========================================================================
  const forestGroup = new THREE.Group();
  forestGroup.name = "MERIT_FOREST_TERRACE";
  const baseForestY = getTerrainY(MERIT_FOREST_CENTER_X, MERIT_FOREST_CENTER_Z);
  forestGroup.position.set(MERIT_FOREST_CENTER_X, baseForestY, MERIT_FOREST_CENTER_Z);
  group.add(forestGroup);

  const forestPadGeo = track(new THREE.BoxGeometry(34, 0.14, 24));
  const forestPad = new THREE.Mesh(forestPadGeo, stonePadMat);
  forestPad.position.set(0, 0.02, 0);
  forestGroup.add(forestPad);

  const fPostGeo = track(new THREE.BoxGeometry(0.28, 3.8, 0.28));
  const fPostL = new THREE.Mesh(fPostGeo, darkBeamMat);
  fPostL.position.set(-2.6, 1.9, 10.6);
  const fPostR = new THREE.Mesh(fPostGeo, darkBeamMat);
  fPostR.position.set(2.6, 1.9, 10.6);
  const fSignGeo = track(new THREE.PlaneGeometry(5.2, 1.6));
  const fSignTex = track(makeSignTexture("功德林", "第十二阶种下首树 · 每五千点再添新枝"));
  const fSignMat = track(new THREE.MeshStandardMaterial({ map: fSignTex, roughness: 0.6 }));
  const fSign = new THREE.Mesh(fSignGeo, fSignMat);
  fSign.position.set(0, 3.35, 10.6);
  forestGroup.add(fPostL, fPostR, fSign);

  const MAX_TREES = 24;
  const trunkGeo = track(new THREE.CylinderGeometry(0.2, 0.34, 3.2, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c402d, roughness: 0.92 }));
  const crownConeGeo = track(new THREE.ConeGeometry(1.75, 4.2, 8));
  const ginkgoLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x8ea044, roughness: 0.85 }));
  const tabletGeo = track(new THREE.PlaneGeometry(1.15, 0.58));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
  const crownInst = new THREE.InstancedMesh(crownConeGeo, ginkgoLeafMat, MAX_TREES);
  forestGroup.add(trunkInst, crownInst);

  const treeLabelGroup = new THREE.Group();
  forestGroup.add(treeLabelGroup);
  let treeLabelTexes: THREE.CanvasTexture[] = [];
  let treeLabelMats: THREE.MeshStandardMaterial[] = [];

  const getTreePos = (slotIndex: number): [number, number] => {
    const col = slotIndex % 6;
    const row = Math.floor(slotIndex / 6);
    return [-11.5 + col * 4.6, -7.2 + row * 4.6];
  };

  const dummy = new THREE.Object3D();
  const syncForestTrees = (trees: MeritTreeRecord[]) => {
    treeLabelTexes.forEach((t) => t.dispose());
    treeLabelMats.forEach((m) => m.dispose());
    treeLabelTexes = [];
    treeLabelMats = [];
    treeLabelGroup.clear();

    const count = Math.min(MAX_TREES, Math.max(6, trees.length));
    for (let i = 0; i < count; i++) {
      const [tx, tz] = getTreePos(i);
      const userTree = trees[i];
      const scale = userTree ? Math.min(1.32, 0.92 + userTree.annualRings * 0.08) : 0.82 + (i % 3) * 0.1;

      dummy.position.set(tx, 1.6 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 4.2 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);

      if (userTree) {
        const ringNote = userTree.annualRings > 0 ? ` · 年轮${userTree.annualRings}` : "";
        const tex = makeNameplateTexture(
          userTree.ownerName,
          `${userTree.plantedDate || "功德植树"}${ringNote}`,
          "wood",
          0,
        );
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
        const tablet = new THREE.Mesh(tabletGeo, mat);
        tablet.position.set(tx, 0.9, tz + 0.85);
        treeLabelGroup.add(tablet);
        treeLabelTexes.push(tex);
        treeLabelMats.push(mat);
      }
    }
    trunkInst.count = count;
    crownInst.count = count;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
  };
  syncForestTrees([]);

  const syncCliffRooms = (rooms: CliffRoomRecord[]) => {
    const byNum = new Map<number, CliffRoomRecord>();
    for (const r of rooms) byNum.set(r.doorNumber, r);

    for (const node of doorNodes) {
      const rec = byNum.get(node.doorNumber) ?? null;
      node.record = rec;
      const prevTex = node.plateTex;
      if (rec) {
        const idleDays = Math.max(0, (Date.now() - rec.lastEnteredAtMs) / 86400000);
        const agedFactor = Math.min(1, idleDays / 180);
        node.plateTex = makeNameplateTexture(
          rec.ownerName,
          rec.titleDisplay || `门牌 #${String(rec.doorNumber).padStart(3, "0")}`,
          rec.material,
          agedFactor,
        );
        node.leafMat.color.setHex(rec.material === "bronze" ? 0x6b5632 : 0x6c462b);
        node.lampMat.emissiveIntensity = rec.material === "bronze" ? 1.35 : 1.05;
      } else {
        node.plateTex = makeNameplateTexture(
          `#${String(node.doorNumber).padStart(3, "0")}`,
          "待开凿石窟",
          "stone",
          0,
        );
        node.leafMat.color.setHex(0x4b3b2f);
        node.lampMat.emissiveIntensity = 0.25;
      }
      node.plateMat.map = node.plateTex;
      node.plateMat.needsUpdate = true;
      prevTex.dispose();
    }
  };

  const getDoorAccessState = (node: DoorNode, authCtx?: CliffDoorAuthContext): CliffDoorAccessState => {
    if (!node.record) return "unowned";
    const uid = authCtx?.uid || "";
    if (uid && node.record.ownerUid === uid) return "owner";
    if (uid && authCtx?.acceptedDoorIds?.has(node.doorId)) return "invited";
    return "locked";
  };

  const syncColliderForDoor = (node: DoorNode) => {
    if (node.targetOpen) {
      node.collider.minY = -999;
      node.collider.maxY = -998;
    } else {
      node.collider.minY = node.worldY;
      node.collider.maxY = node.worldY + 3.2;
    }
  };

  const enforceDoorAccess = (authCtx?: CliffDoorAuthContext) => {
    for (const node of doorNodes) {
      const access = getDoorAccessState(node, authCtx);
      if (node.targetOpen && access !== "owner" && access !== "invited") {
        node.targetOpen = false;
        syncColliderForDoor(node);
      }
    }
  };

  const toggleDoor = (doorId: string, authCtx?: CliffDoorAuthContext) => {
    const node = doorNodes.find((d) => d.doorId === doorId);
    if (!node) return { ok: false, isOpen: false, label: doorId, reason: "未找到对应崖壁僧房。" };
    const label = node.record
      ? `${node.record.ownerName}的崖壁僧房 #${String(node.doorNumber).padStart(3, "0")}`
      : `崖壁石窟 #${String(node.doorNumber).padStart(3, "0")}`;
    const access = getDoorAccessState(node, authCtx);
    if (access === "unowned") {
      node.targetOpen = false;
      syncColliderForDoor(node);
      return {
        ok: false,
        isOpen: false,
        label,
        reason: "此石窟尚未开辟，仅限达到第 9 阶的修行者付费申请开辟为私有领地。",
      };
    }
    if (access === "locked") {
      node.targetOpen = false;
      syncColliderForDoor(node);
      return {
        ok: false,
        isOpen: false,
        label,
        reason: `「${label}」为私有静修领地，未经房间主人邀请并接受邀请，禁止进入。`,
      };
    }
    node.targetOpen = !node.targetOpen;
    syncColliderForDoor(node);
    return { ok: true, isOpen: node.targetOpen, label };
  };

  const findNearestCliffDoor = (
    x: number,
    y: number,
    z: number,
    authCtx?: CliffDoorAuthContext,
  ): NearbyCliffDoor | null => {
    let best: DoorNode | null = null;
    let bestDist = 4.4;
    for (const node of doorNodes) {
      if (Math.abs(node.worldY - y) > 2.8) continue;
      const d = Math.hypot(node.worldX - x, node.worldZ - z);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    if (!best) return null;
    return {
      doorId: best.doorId,
      doorNumber: best.doorNumber,
      floor: best.floor,
      isOpen: best.targetOpen,
      access: getDoorAccessState(best, authCtx),
      record: best.record,
      distanceM: bestDist,
    };
  };

  const getCliffDoorTeleport = (doorNumber: number) => {
    const node = doorNodes.find((d) => d.doorNumber === doorNumber) ?? doorNodes[0];
    return {
      x: node.worldX,
      z: node.worldZ - 2.35,
      yawDeg: 180,
    };
  };

  const update = (dt: number, camX: number, camZ: number) => {
    const cliffDist = Math.hypot(camX - ox, camZ - oz);
    cliffGroup.visible = cliffDist < 540;
    const forestDist = Math.hypot(camX - MERIT_FOREST_CENTER_X, camZ - MERIT_FOREST_CENTER_Z);
    forestGroup.visible = forestDist < 320;

    for (const node of doorNodes) {
      const target = node.targetOpen ? 1 : 0;
      if (Math.abs(node.openProgress - target) > 0.002) {
        node.openProgress += (target - node.openProgress) * Math.min(1, dt * 6);
        node.pivot.rotation.y = node.openProgress * (Math.PI * 0.48);
      }
    }
  };

  const dispose = () => {
    doorNodes.forEach((n) => n.plateTex.dispose());
    treeLabelTexes.forEach((t) => t.dispose());
    treeLabelMats.forEach((m) => m.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    walkables,
    colliders,
    syncCliffRooms,
    syncForestTrees,
    enforceDoorAccess,
    toggleDoor,
    findNearestCliffDoor,
    getCliffDoorTeleport,
    update,
    dispose,
  };
}
