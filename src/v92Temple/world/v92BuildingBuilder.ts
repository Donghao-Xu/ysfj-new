import * as THREE from "three";
import {
  createEntasisColumnGeometry,
  createStoneZhuchuPlinthGeometry,
  createWangzhuNewelPostGeometry,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import {
  createCurvedCuanshanRoof,
  createOctagonalPagodaEaveTier,
  type CurvedRoofPack,
} from "@/v74Temple/v74RoofEnhancer";
import {
  createSolidCurvedDoubleEaveSkirt,
  createSolidCurvedXieshanRoof,
  type V93RoofStyle,
} from "./v92RoofStructure";
import {
  buildCantileveredBalconyDeck,
  buildCarvedStoneBalustradeRun,
  buildFourSidedDougongRing,
  buildRhythmicWallWindowBays,
  buildStoneArchPortalFrame,
  buildTailiangTrussFrames,
  buildXumizuoTrimAroundStylobate,
} from "./v93HanArchitectureParts";
import {
  V93_EXTRA_PAGODAS,
  V93_GATE24_Z,
  V93_GATE39_Z,
  V93_HALL32_X,
  V93_HALL32_Z,
  V93_MAIN_HALL_03_SPEC,
  V93_SUMMIT_CENTER_X,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_ELEVATION_Y,
  V93_SUMMIT_SOUTH_EDGE_Z,
} from "../data/v93ExpandedMasterplan";
import {
  buildV80StatueLOD,
  type V80StatueArchetypeId,
} from "@/v80Statues/v80TempleStatues";
import type { V80StatueMaterialPool } from "@/v80Statues/v80StatueMaterials";
import type { V92ConstructionBundle } from "../data/errataDataLoader";
import type { V92EntityRecord } from "../types/v92Types";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92OfferingStationSpec } from "./v92Interactions";
import { createCarvedLatticeDoorMaterials, type V92DoorSpec } from "./v92DoorSystem";
import {
  evaluateStairStepTopY,
  makeOrientedWalkableQuad,
  makeRectWalkable,
  type V92CollisionBox,
  type V92HallLabelAnchor,
  type V92PortalClearanceProbe,
  type V92SeatSpot,
  type V92WalkableSurface,
  type V92ZoneNameBounds,
} from "./v92WorldTypes";
import { V92_FEATURE_FLAGS } from "./v92FeatureFlags";
import { batchStaticMeshesByMaterial } from "./v92StaticBatcher";

export interface V92BuildingBuildResult {
  group: THREE.Group;
  builtEntityIds: string[];
  walkables: V92WalkableSurface[];
  colliders: V92CollisionBox[];
  doorSpecs: V92DoorSpec[];
  occluders: THREE.Object3D[];
  occluderBoxes: THREE.Box3[];
  portalProbes: V92PortalClearanceProbe[];
  offeringStations: V92OfferingStationSpec[];
  seatSpots: V92SeatSpot[];
  hallLabels: V92HallLabelAnchor[];
  zoneNames: V92ZoneNameBounds[];
  bellAssembly: {
    bellGroup: THREE.Group | null;
    strikerGroup: THREE.Group | null;
  };
  waterMesh: THREE.Mesh | null;
  lotusPads: THREE.Group | null;
  dispose: () => void;
}

interface PendingSeatSpot {
  parent: THREE.Object3D;
  lx: number;
  ly: number;
  lz: number;
  kind: "kneel" | "sit";
  hallId: string;
  label: string;
  localYawRad: number;
}
let activePendingSeats: PendingSeatSpot[] | null = null;

function createHallSutraPlaqueMaterial(
  title: string,
  lines: string[],
  bg: string,
): THREE.MeshStandardMaterial {
  let tex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#d9b45c";
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
      ctx.strokeStyle = "#f0cf7b";
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);
      ctx.fillStyle = "#f4d478";
      ctx.font = "bold 34px serif";
      ctx.textAlign = "center";
      ctx.fillText(title, canvas.width * 0.5, 68);
      ctx.font = "22px serif";
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, canvas.width * 0.5, 134 + idx * 48);
      });
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    }
  }
  return new THREE.MeshStandardMaterial({
    ...(tex ? { map: tex } : { color: bg }),
    roughness: 0.55,
    metalness: 0.16,
  });
}

/**
 * Reusable solemn Wenshu-inspired interior finishing suite:
 * dark stone baseboard, crimson dado, satin walnut wall paneling, gilded cornice molding,
 * vertical pilasters, optional crimson-gold brocade banners, gold calligraphy plaques,
 * twin warm brass sconces & soft non-shadow interior PointLight.
 */
function addWenshuInspiredInteriorFinishing(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  mats: V92MaterialLibrary,
  opts: {
    plaques?: Array<{ title: string; lines: string[]; bg: string }>;
    withBanners?: boolean;
    lightIntensity?: number;
    lightDist?: number;
    skipSouthWall?: boolean;
    skipWestWall?: boolean;
    skipEastWall?: boolean;
    skipNorthWall?: boolean;
    isCleanWashhouse?: boolean;
    extraDisposeFns?: Array<() => void>;
  } = {},
) {
  const halfW = bw * 0.5 - 0.34;
  const halfD = bd * 0.5 - 0.34;
  const dadoH = Math.min(1.15, wallH * 0.24);
  const topCorniceY = stH + wallH - 0.22;
  const trimMat = opts.isCleanWashhouse ? mats.darkCharcoalStone : mats.cinnabarWood;
  const panelMat = mats.darkTimber;
  const goldMat = mats.gildedBronze;

  // North back wall finishing
  if (!opts.skipNorthWall) {
    addBox(parent, geometries, bw - 0.72, 0.24, 0.08, 0, stH + 0.12, -halfD, mats.darkCharcoalStone);
    addBox(parent, geometries, bw - 0.72, dadoH, 0.06, 0, stH + 0.24 + dadoH * 0.5, -halfD + 0.01, trimMat);
    addBox(parent, geometries, bw - 0.72, 0.08, 0.11, 0, stH + 0.24 + dadoH, -halfD + 0.02, goldMat);
    addBox(parent, geometries, bw - 0.72, 0.14, 0.12, 0, topCorniceY, -halfD + 0.02, goldMat);
    // Vertical walnut pilasters framing rear wall bays
    const pilN = Math.max(2, Math.round(bw / 5.5));
    for (let i = 0; i <= pilN; i++) {
      const px = -(bw - 1.1) * 0.5 + (i / pilN) * (bw - 1.1);
      addBox(parent, geometries, 0.22, wallH - 0.32, 0.1, px, stH + wallH * 0.5, -halfD + 0.02, panelMat);
    }
  }

  // Precompute plaque dimensions & wall slots BEFORE placing sconces so sconces NEVER obstruct any calligraphy text!
  const plaqueList = opts.plaques ?? [];
  const hasPlaques = plaqueList.length > 0;
  const pw = Math.min(1.85, Math.max(1.25, bd * 0.16));
  const ph = Math.min(2.35, Math.max(1.55, wallH * 0.42));
  const py = Math.min(topCorniceY - 0.18 - ph * 0.5, stH + Math.min(3.35, dadoH + 0.45 + ph * 0.5));
  const zSlots = plaqueList.length >= 4 && bd >= 11 ? [-bd * 0.18, bd * 0.16] : [0];

  const maxSconceZ = halfD - 0.58;
  const sconceZs: number[] = [];
  if (!hasPlaques) {
    if (bd >= 12) sconceZs.push(-Math.min(maxSconceZ, bd * 0.24), Math.min(maxSconceZ, bd * 0.24));
    else sconceZs.push(0);
  } else if (zSlots.length === 1) {
    const flankZ = Math.min(maxSconceZ, Math.max(pw * 0.5 + 0.62, bd * 0.29));
    if (flankZ >= pw * 0.5 + 0.4) {
      sconceZs.push(-flankZ, flankZ);
    }
  } else {
    const candidates = [-Math.min(maxSconceZ, bd * 0.40), 0, Math.min(maxSconceZ, bd * 0.38)];
    for (const cz of candidates) {
      if (zSlots.every((pz) => Math.abs(cz - pz) >= pw * 0.5 + 0.42)) {
        sconceZs.push(cz);
      }
    }
  }

  // East & West side wall finishing (sealed tightly into North corners with vertical walnut corner posts so zero bright white slit or Z-fighting!)
  const sideSpan = Math.max(0.6, bd - 0.74);
  const sconceY = Math.min(topCorniceY - 0.52, stH + Math.min(3.3, wallH * 0.58));
  for (const side of [-1, 1] as const) {
    if ((side < 0 && opts.skipWestWall) || (side > 0 && opts.skipEastWall)) continue;
    const wx = side * halfW;
    const inward = -side;
    addBox(parent, geometries, 0.08, 0.24, sideSpan, wx, stH + 0.12, 0.02, mats.darkCharcoalStone);
    addBox(parent, geometries, 0.06, dadoH, sideSpan, wx + inward * 0.01, stH + 0.24 + dadoH * 0.5, 0.02, trimMat);
    addBox(parent, geometries, 0.11, 0.08, sideSpan, wx + inward * 0.02, stH + 0.24 + dadoH, 0.02, goldMat);
    addBox(parent, geometries, 0.12, 0.14, sideSpan, wx + inward * 0.02, topCorniceY, 0.02, goldMat);
    if (!opts.skipNorthWall) {
      // Corner trim post sealing the N-E / N-W junction cleanly with zero plaster slit
      addBox(parent, geometries, 0.2, wallH - 0.08, 0.2, wx + inward * 0.04, stH + wallH * 0.5, -halfD + 0.04, panelMat);
    }
    const pilZ = Math.max(2, Math.round(bd / 5.0));
    for (let i = 0; i <= pilZ; i++) {
      const pz = -(bd - 1.32) * 0.5 + (i / pilZ) * (bd - 1.32);
      addBox(parent, geometries, 0.1, wallH - 0.32, 0.22, wx + inward * 0.02, stH + wallH * 0.5, pz, panelMat);
    }
    // Warm brass wall sconces positioned strictly clear of all side-wall calligraphy plaques
    for (const sz of sconceZs) {
      addBox(parent, geometries, 0.1, 0.18, 0.1, wx + inward * 0.12, sconceY, sz, goldMat);
      addBox(parent, geometries, 0.18, 0.34, 0.18, wx + inward * 0.22, sconceY + 0.12, sz, mats.lanternGlow);
      addBox(parent, geometries, 0.22, 0.05, 0.22, wx + inward * 0.22, sconceY + 0.31, sz, panelMat);
    }
  }

  // Optional corner crown blocks on south interior frame
  if (!opts.skipSouthWall) {
    addBox(parent, geometries, bw - 0.72, 0.14, 0.12, 0, topCorniceY, halfD - 0.02, goldMat);
  }

  // Gold-framed calligraphy plaques along side walls (matching #05W 文殊殿!)
  if (hasPlaques) {
    let pIdx = 0;
    for (const side of [-1, 1] as const) {
      if ((side < 0 && opts.skipWestWall) || (side > 0 && opts.skipEastWall)) continue;
      for (const pz of zSlots) {
        if (pIdx >= plaqueList.length) break;
        const spec = plaqueList[pIdx++];
        const pMat = createHallSutraPlaqueMaterial(spec.title, spec.lines, spec.bg);
        if (opts.extraDisposeFns) {
          opts.extraDisposeFns.push(() => {
            pMat.map?.dispose();
            pMat.dispose();
          });
        }
        const inward = -side;
        addBox(parent, geometries, 0.08, ph + 0.18, pw + 0.18, side * halfW + inward * 0.07, py, pz, panelMat);
        const panelMesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), pMat);
        geometries.push(panelMesh.geometry);
        panelMesh.position.set(side * halfW + inward * 0.125, py, pz);
        panelMesh.rotation.y = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        parent.add(panelMesh);
      }
    }
  }

  // Optional hanging crimson-gold brocade banners (`宝幢`)
  if (opts.withBanners && bd >= 10 && bw >= 12) {
    const bH = Math.min(3.1, wallH * 0.48);
    const bY = stH + wallH - 0.65 - bH * 0.5;
    for (const side of [-1, 1] as const) {
      const bx = side * Math.min(bw * 0.34, bw * 0.5 - 1.9);
      const bz = -bd * 0.16;
      addBox(parent, geometries, 0.92, 0.1, 0.1, bx, bY + bH * 0.5 + 0.06, bz, goldMat);
      addBox(parent, geometries, 0.78, bH, 0.05, bx, bY, bz, mats.cinnabarWood);
      addBox(parent, geometries, 0.54, bH - 0.32, 0.07, bx, bY, bz, mats.wallImperialYellow);
      addBox(parent, geometries, 0.84, 0.14, 0.09, bx, bY - bH * 0.5 - 0.04, bz, goldMat);
    }
  }

  // Warm interior glow handled by emissive sconces + dynamic player-proximity hall light (avoids 20+ per-pixel PBR PointLights!)
}

/**
 * Museum-grade serene Chan Meditation Hall interior for `#28M 静修禅堂`,
 * modeled after `#05W 大文殊殿`'s satin-walnut craftsmanship and adapted for tranquil woodland retreat:
 * - Full floor-to-ceiling satin walnut paneling on ALL 4 walls with rosewood dado, gilded rails & crimson frieze
 * - Backlit key-fret lattice woodland windows symmetrically framing north & side bays
 * - 4 unobstructed gilded calligraphy Zen plaques with sconces placed strictly on separate pilasters
 * - Coffered dark-walnut ceiling with warm indirect amber cove uplights & central octagonal gilded caisson dome
 * - Curved walnut Zen screen + luminous circular golden Enso halo + double-lotus Sumeru throne elevating the meditation Buddha
 * - Crimson-and-gold offering altar table, twin standing gilded floor lanterns, wooden fish & singing bowl ritual stands
 * - Woven bamboo meditation mat runners beneath all 24 existing cushions (exact coordinates preserved!)
 * - Low side scroll/shoe credenzas kept below dado rail + corner indoor bamboo planters + muted hanging Chan banners
 */
function addMeditationHall28MInterior(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  doorW: number,
  doorH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
  extraDisposeFns: Array<() => void>,
) {
  const ceilY = stH + wallH - 0.12;
  const backPanelZ = -bd * 0.5 + 0.36;
  const frontPanelZ = bd * 0.5 - 0.34;
  const altarZ = -bd * 0.24;
  const tblZ = altarZ + 2.65;

  const walnutPanelMat = new THREE.MeshStandardMaterial({ color: 0x452816, roughness: 0.52, metalness: 0.05 });
  extraDisposeFns.push(() => walnutPanelMat.dispose());
  const walnutRichMat = mats.darkTimber;
  const rosewoodMat = mats.cinnabarWood;
  const goldMat = mats.gildedBronze;
  const coveWarmMat = mats.lanternGlow;
  const matRunnerMat = mats.wallOchreHall;
  const floorMat = mats.jinzhuanFloor;

  // 1) Burnished Jinzhuan floor + serene woven ochre meditation runners under cushion banks + central aisle carpet (strictly stacked w/ clear vertical separation!)
  addBox(parent, geometries, bw - 0.6, 0.04, bd - 0.6, 0, stH + 0.02, 0, floorMat, false, false);
  for (const side of [-1, 1] as const) {
    // Wide quiet bamboo-mat floor runner cleanly framing each 12-cushion meditation wing (top = stH + 0.072)
    addBox(parent, geometries, 9.8, 0.024, 11.4, side * 7.5, stH + 0.06, 0.2, matRunnerMat, false, false);
    addBox(parent, geometries, 10.0, 0.026, 0.18, side * 7.5, stH + 0.066, -5.58, walnutRichMat, false, false);
    addBox(parent, geometries, 10.0, 0.026, 0.18, side * 7.5, stH + 0.066, 5.98, walnutRichMat, false, false);
  }
  const aisleLen = Math.max(4.0, frontPanelZ - (tblZ + 0.9));
  const aisleCZ = (frontPanelZ + (tblZ + 0.9)) * 0.5;
  addBox(parent, geometries, 3.04, 0.02, aisleLen, 0, stH + 0.056, aisleCZ, goldMat, false, false);
  addBox(parent, geometries, 2.8, 0.022, aisleLen, 0, stH + 0.074, aisleCZ, rosewoodMat, false, false);

  // Helper: serene backlit key-fret lattice window letting gentle mountain light filter into the Chan hall
  const addZenLatticeWindow = (
    wx: number,
    wy: number,
    wz: number,
    axis: "Z" | "X",
    inDir: 1 | -1,
    wWin: number,
    hWin: number,
  ) => {
    if (axis === "Z") {
      addBox(parent, geometries, wWin, hWin, 0.06, wx, wy, wz + inDir * 0.06, mats.windowBacking, false, false);
      addBox(parent, geometries, wWin + 0.24, 0.14, 0.14, wx, wy + hWin * 0.5, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, wWin + 0.24, 0.14, 0.14, wx, wy - hWin * 0.5, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx - wWin * 0.5, wy, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + wWin * 0.5, wy, wz + inDir * 0.10, walnutRichMat, false, false);
      for (const mx of [-0.75, 0, 0.75]) {
        addBox(parent, geometries, 0.075, hWin, 0.1, wx + mx, wy, wz + inDir * 0.11, walnutRichMat, false, false);
      }
      for (const my of [-1.1, -0.36, 0.36, 1.1]) {
        addBox(parent, geometries, wWin, 0.075, 0.1, wx, wy + my, wz + inDir * 0.11, walnutRichMat, false, false);
      }
    } else {
      addBox(parent, geometries, 0.06, hWin, wWin, wx + inDir * 0.06, wy, wz, mats.windowBacking, false, false);
      addBox(parent, geometries, 0.14, 0.14, wWin + 0.24, wx + inDir * 0.10, wy + hWin * 0.5, wz, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, 0.14, wWin + 0.24, wx + inDir * 0.10, wy - hWin * 0.5, wz, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + inDir * 0.10, wy, wz - wWin * 0.5, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + inDir * 0.10, wy, wz + wWin * 0.5, walnutRichMat, false, false);
      for (const mz of [-0.75, 0, 0.75]) {
        addBox(parent, geometries, 0.1, hWin, 0.075, wx + inDir * 0.09, wy, wz + mz, walnutRichMat, false, false);
      }
      for (const my of [-1.1, -0.36, 0.36, 1.1]) {
        addBox(parent, geometries, 0.1, 0.075, wWin, wx + inDir * 0.09, wy + my, wz, walnutRichMat, false, false);
      }
    }
  };

  // 2) Full floor-to-ceiling satin walnut paneling across ALL 4 walls (zero bare white plaster!)
  addBox(parent, geometries, bw - 0.64, wallH, 0.22, 0, stH + wallH * 0.5, backPanelZ, walnutPanelMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.24, 0.34, 0, stH + 0.13, backPanelZ + 0.08, mats.darkCharcoalStone, false, false);
  addBox(parent, geometries, bw - 0.64, 1.24, 0.28, 0, stH + 0.68, backPanelZ + 0.06, rosewoodMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.09, 0.34, 0, stH + 1.32, backPanelZ + 0.08, goldMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.34, 0.38, 0, stH + wallH - 0.28, backPanelZ + 0.1, rosewoodMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.09, 0.4, 0, stH + wallH - 0.48, backPanelZ + 0.12, goldMat, false, false);
  for (const px of [-17.2, -12.0, -7.2, -4.4, 4.4, 7.2, 12.0, 17.2]) {
    addBox(parent, geometries, 0.28, wallH, 0.34, px, stH + wallH * 0.5, backPanelZ + 0.1, walnutRichMat, false, false);
  }
  for (const side of [-1, 1] as const) {
    for (const wx of [side * 9.6, side * 14.6]) {
      addZenLatticeWindow(wx, stH + 3.85, backPanelZ + 0.11, "Z", 1, 2.8, 3.3);
    }
  }

  // East & West walls: satin walnut paneling, backlit rear/front lattice windows, 4 completely unobstructed Zen plaques,
  // and antique-brass wall sconces mounted strictly on separate pilasters (>= 1.6m clear of every plaque!)
  const chanPlaques: Array<{ title: string; lines: string[]; bg: string }> = [
    { title: "禅修安心偈", lines: ["若人静坐一须臾", "胜造恒沙七宝塔", "万缘放下心如镜", "寂照澄明见本来"], bg: "#2b1615" },
    { title: "六祖坛经选", lines: ["菩提本无树", "明镜亦非台", "本来无一物", "何处惹尘埃"], bg: "#16243d" },
    { title: "止观法门", lines: ["制心一处无不办", "息虑澄怀照本源", "行也禅来坐也禅", "语默动静体安然"], bg: "#16243d" },
    { title: "静修堂规", lines: ["威仪寂静护道场", "摄心正念守息观", "不生妄想无挂碍", "清风明月伴禅床"], bg: "#2b1615" },
  ];
  const sidePlaqueZs = [-3.0, 3.0];
  const sidePilasterZs = [-9.0, -5.8, 0.0, 5.8, 9.0];
  const sideSconceZs = [-5.8, 0.0, 5.8];
  const sideWindowZs = [-7.4, 7.4];

  for (const side of [-1, 1] as const) {
    const wx = side * (bw * 0.5 - 0.34);
    const inDir = (side > 0 ? -1 : 1) as 1 | -1;
    addBox(parent, geometries, 0.14, wallH, bd - 0.52, wx + inDir * 0.02, stH + wallH * 0.5, 0, walnutPanelMat, false, false);
    addBox(parent, geometries, 0.24, 0.24, bd - 0.52, wx + inDir * 0.06, stH + 0.13, 0, mats.darkCharcoalStone, false, false);
    addBox(parent, geometries, 0.2, 1.24, bd - 0.52, wx + inDir * 0.05, stH + 0.68, 0, rosewoodMat, false, false);
    addBox(parent, geometries, 0.24, 0.09, bd - 0.52, wx + inDir * 0.07, stH + 1.32, 0, goldMat, false, false);
    addBox(parent, geometries, 0.26, 0.34, bd - 0.52, wx + inDir * 0.08, stH + wallH - 0.28, 0, rosewoodMat, false, false);
    addBox(parent, geometries, 0.28, 0.09, bd - 0.52, wx + inDir * 0.1, stH + wallH - 0.48, 0, goldMat, false, false);
    for (const pz of sidePilasterZs) {
      addBox(parent, geometries, 0.26, wallH, 0.32, wx + inDir * 0.09, stH + wallH * 0.5, pz, walnutRichMat, false, false);
    }
    for (const wz of sideWindowZs) {
      addZenLatticeWindow(wx + inDir * 0.09, stH + 3.85, wz, "X", inDir, 2.4, 3.2);
    }
    // Framed gilded Zen calligraphy plaques in clear center bays
    for (let pi = 0; pi < 2; pi++) {
      const pz = sidePlaqueZs[pi];
      const spec = chanPlaques[(side < 0 ? 0 : 2) + pi];
      const pMat = createHallSutraPlaqueMaterial(spec.title, spec.lines, spec.bg);
      extraDisposeFns.push(() => {
        pMat.map?.dispose();
        pMat.dispose();
      });
      addBox(parent, geometries, 0.1, 2.55, 2.15, wx + inDir * 0.14, stH + 3.95, pz, walnutRichMat, false, false);
      addBox(parent, geometries, 0.11, 2.42, 2.02, wx + inDir * 0.15, stH + 3.95, pz, goldMat, false, false);
      const pGeo = new THREE.PlaneGeometry(1.86, 2.26);
      geometries.push(pGeo);
      const pFace = new THREE.Mesh(pGeo, pMat);
      pFace.position.set(wx + inDir * 0.215, stH + 3.95, pz);
      pFace.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      parent.add(pFace);
    }
    // Warm brass sconces mounted strictly on separate pilasters (-5.8, 0, +5.8) clear of plaques (-3.0, +3.0)
    for (const sz of sideSconceZs) {
      addBox(parent, geometries, 0.12, 0.22, 0.18, wx + inDir * 0.24, stH + 3.55, sz, goldMat, false, false);
      const sGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.34, 8), coveWarmMat);
      geometries.push(sGlow.geometry);
      sGlow.position.set(wx + inDir * 0.29, stH + 3.8, sz);
      parent.add(sGlow);
      addBox(parent, geometries, 0.24, 0.05, 0.24, wx + inDir * 0.29, stH + 4.0, sz, walnutRichMat, false, false);
    }
    // Low walnut scroll & shoe credenzas kept strictly below dado rail so side plaques stay 100% readable!
    addBox(parent, geometries, 0.58, 0.78, 5.2, side * (bw * 0.5 - 0.96), stH + 0.39, 0, walnutRichMat, false, true);
    addBox(parent, geometries, 0.62, 0.06, 5.28, side * (bw * 0.5 - 0.96), stH + 0.81, 0, rosewoodMat, false, false);
    colliders.push(
      localBoxToWorldCollider(
        `COL_#28M_CRED_${side < 0 ? "W" : "E"}`,
        anchor,
        rotYDeg,
        side < 0 ? -bw * 0.5 + 0.64 : bw * 0.5 - 1.3,
        side < 0 ? -bw * 0.5 + 1.3 : bw * 0.5 - 0.64,
        -2.64,
        2.64,
        stH,
        stH + 0.95,
        "prop",
      ),
    );
  }

  // Inner south front wall walnut paneling flanking the open doorway + lintel header
  const fSegW = Math.max(2.0, (bw - doorW) * 0.5 - 0.42);
  for (const side of [-1, 1] as const) {
    const fx = side * (doorW * 0.5 + fSegW * 0.5 + 0.06);
    addBox(parent, geometries, fSegW, wallH, 0.14, fx, stH + wallH * 0.5, frontPanelZ - 0.02, walnutPanelMat, false, false);
    addBox(parent, geometries, fSegW, 0.24, 0.24, fx, stH + 0.13, frontPanelZ - 0.05, mats.darkCharcoalStone, false, false);
    addBox(parent, geometries, fSegW, 1.24, 0.2, fx, stH + 0.68, frontPanelZ - 0.04, rosewoodMat, false, false);
    addBox(parent, geometries, fSegW, 0.09, 0.24, fx, stH + 1.32, frontPanelZ - 0.06, goldMat, false, false);
    addBox(parent, geometries, fSegW, 0.34, 0.26, fx, stH + wallH - 0.28, frontPanelZ - 0.07, rosewoodMat, false, false);
    addBox(parent, geometries, fSegW, 0.09, 0.28, fx, stH + wallH - 0.48, frontPanelZ - 0.09, goldMat, false, false);
    for (const px of [side * 7.2, side * 13.6]) {
      addBox(parent, geometries, 0.28, wallH, 0.26, px, stH + wallH * 0.5, frontPanelZ - 0.06, walnutRichMat, false, false);
    }
  }
  if (wallH > doorH + 0.2) {
    const hH = wallH - doorH;
    addBox(parent, geometries, doorW + 0.24, hH, 0.16, 0, stH + doorH + hH * 0.5, frontPanelZ - 0.02, walnutPanelMat, false, false);
  }

  // 3) Coffered Dark-Walnut Ceiling, Tie Beams, Indirect Warm Cove Uplights & Octagonal Gilded Caisson Dome (`八角鎏金禅悦藻井`)
  addBox(parent, geometries, bw - 0.4, 0.24, bd - 0.4, 0, ceilY + 0.38, 0, walnutRichMat);
  addBox(parent, geometries, bw - 0.6, 0.14, bd - 0.6, 0, ceilY + 0.06, 0, mats.cofferedWoodCeiling);
  for (const bx of [-16.0, -9.25, -4.6, 4.6, 9.25, 16.0]) {
    addBox(parent, geometries, 0.4, 0.44, bd - 0.8, bx, ceilY - 0.18, 0, walnutRichMat);
    addBox(parent, geometries, 0.44, 0.07, bd - 0.8, bx, ceilY - 0.42, 0, goldMat);
  }
  for (const bz of [-6.8, -2.6, 3.0, 7.2]) {
    addBox(parent, geometries, bw - 0.8, 0.4, 0.38, 0, ceilY - 0.18, bz, walnutRichMat);
    if (bz === -2.6 || bz === 3.0) {
      addBox(parent, geometries, bw - 1.8, 0.08, 0.11, 0, ceilY - 0.06, bz + 0.23, coveWarmMat);
      addBox(parent, geometries, bw - 1.8, 0.08, 0.11, 0, ceilY - 0.06, bz - 0.23, coveWarmMat);
    }
  }
  const cOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.85, 0.28, 8), walnutRichMat);
  const cGoldRim = new THREE.Mesh(new THREE.TorusGeometry(3.32, 0.15, 10, 8), goldMat);
  const cInnerDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.0, 0.16, 24), mats.guanyinGoldDome);
  const cMidRing = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.1, 8, 24), goldMat);
  const cJewel = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), coveWarmMat);
  geometries.push(cOuter.geometry, cGoldRim.geometry, cInnerDisc.geometry, cMidRing.geometry, cJewel.geometry);
  cOuter.position.set(0, ceilY - 0.12, 0.2);
  cGoldRim.rotation.x = Math.PI * 0.5;
  cGoldRim.position.set(0, ceilY - 0.26, 0.2);
  cInnerDisc.position.set(0, ceilY - 0.2, 0.2);
  cMidRing.rotation.x = Math.PI * 0.5;
  cMidRing.position.set(0, ceilY - 0.3, 0.2);
  cJewel.position.set(0, ceilY - 0.36, 0.2);
  parent.add(cOuter, cGoldRim, cInnerDisc, cMidRing, cJewel);

  // 4) 4 Grand Sculpted Walnut-and-Bronze Nave Columns cleanly placed in the aisles (zero cushion/plaque blockage!)
  const colPositions: Array<[number, number]> = [
    [-9.25, -2.6], [9.25, -2.6],
    [-9.25, 3.0], [9.25, 3.0],
  ];
  for (const [cx, cz] of colPositions) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.34, 16), mats.whiteMarble);
    const collarB = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.26, 16), goldMat);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, wallH - 0.72, 16), walnutRichMat);
    const collarT = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.3, 16), goldMat);
    geometries.push(plinth.geometry, collarB.geometry, shaft.geometry, collarT.geometry);
    plinth.position.set(cx, stH + 0.17, cz);
    collarB.position.set(cx, stH + 0.47, cz);
    shaft.position.set(cx, stH + 0.34 + (wallH - 0.72) * 0.5, cz);
    collarT.position.set(cx, ceilY - 0.52, cz);
    parent.add(plinth, collarB, shaft, collarT);
    colliders.push(
      localBoxToWorldCollider(`COL_#28M_COL_${cx}_${cz}`, anchor, rotYDeg, cx - 0.42, cx + 0.42, cz - 0.42, cz + 0.42, stH, stH + wallH, "pillar"),
    );
  }

  // 5) Serene Curved Walnut Zen Screen + Luminous Circular Enso Golden Halo behind the meditation Buddha
  const screenZ = altarZ - 1.75;
  addBox(parent, geometries, 8.2, 0.36, 0.42, 0, stH + 0.18, screenZ, mats.darkCharcoalStone);
  addBox(parent, geometries, 7.6, 5.2, 0.22, 0, stH + 2.76, screenZ, walnutRichMat);
  for (const sx of [-3.7, -1.9, 1.9, 3.7]) {
    addBox(parent, geometries, 0.18, 5.36, 0.3, sx, stH + 2.84, screenZ + 0.04, rosewoodMat);
  }
  addBox(parent, geometries, 7.8, 0.2, 0.34, 0, stH + 5.44, screenZ + 0.04, goldMat);
  // Subtle recessed dark-lapis Zen backing inside center bay + glowing golden circular Enso halo ring
  addBox(parent, geometries, 3.6, 4.7, 0.08, 0, stH + 2.76, screenZ + 0.14, mats.guanyinCobaltBlue);
  const ensoHalo = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.11, 10, 40), coveWarmMat);
  const ensoRim = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.06, 8, 40), goldMat);
  const ensoInner = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.075, 8, 36), goldMat);
  geometries.push(ensoHalo.geometry, ensoRim.geometry, ensoInner.geometry);
  ensoHalo.position.set(0, stH + 3.45, screenZ + 0.28);
  ensoRim.position.set(0, stH + 3.45, screenZ + 0.24);
  ensoInner.position.set(0, stH + 3.55, screenZ + 0.3);
  parent.add(ensoHalo, ensoRim, ensoInner);

  // 6) Double-Lotus Sumeru Throne (`雕花双层仰覆莲须弥座`) elevating the meditation Buddha cleanly to stH + 1.05m
  addBox(parent, geometries, 4.4, 0.24, 3.0, 0, stH + 0.12, altarZ, walnutRichMat);
  addBox(parent, geometries, 4.25, 0.08, 2.85, 0, stH + 0.28, altarZ, goldMat);
  addBox(parent, geometries, 3.9, 0.48, 2.55, 0, stH + 0.56, altarZ, rosewoodMat);
  for (const fx of [-1.25, 0, 1.25]) {
    addBox(parent, geometries, 0.96, 0.32, 0.08, fx, stH + 0.56, altarZ + 1.3, goldMat);
    addBox(parent, geometries, 0.8, 0.2, 0.1, fx, stH + 0.56, altarZ + 1.31, walnutRichMat);
  }
  addBox(parent, geometries, 4.15, 0.1, 2.75, 0, stH + 0.85, altarZ, goldMat);
  const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.38, 0.22, 20), goldMat);
  geometries.push(lotusBase.geometry);
  lotusBase.position.set(0, stH + 0.96, altarZ);
  parent.add(lotusBase);

  // 7) Crimson-and-Gold Brocade Offering Altar (`庄严供桌`) + Tripod Censer, Candlesticks & Lotus Vases
  addBox(parent, geometries, 4.8, 0.9, 1.18, 0, stH + 0.45, tblZ, rosewoodMat, false, true);
  addBox(parent, geometries, 4.86, 0.46, 1.24, 0, stH + 0.68, tblZ, mats.wallImperialYellow);
  addBox(parent, geometries, 4.96, 0.08, 1.32, 0, stH + 0.94, tblZ, walnutRichMat);
  const topY = stH + 0.98;
  const cen = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.23, 0.36, 14), goldMat);
  const emb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), mats.incenseGlow);
  geometries.push(cen.geometry, emb.geometry);
  cen.position.set(0, topY + 0.18, tblZ);
  emb.position.set(0, topY + 0.36, tblZ);
  parent.add(cen, emb);
  for (const s of [-1, 1] as const) {
    addBox(parent, geometries, 0.11, 0.44, 0.11, s * 1.15, topY + 0.22, tblZ, goldMat);
    addBox(parent, geometries, 0.06, 0.16, 0.06, s * 1.15, topY + 0.52, tblZ, rosewoodMat);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), coveWarmMat);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.44, 10), goldMat);
    const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mats.lotusPink);
    geometries.push(fl.geometry, vase.geometry, blossom.geometry);
    fl.position.set(s * 1.15, topY + 0.66, tblZ);
    vase.position.set(s * 1.85, topY + 0.22, tblZ);
    blossom.position.set(s * 1.85, topY + 0.54, tblZ);
    parent.add(fl, vase, blossom);
  }
  colliders.push(
    localBoxToWorldCollider("COL_#28M_OFFER_TBL", anchor, rotYDeg, -2.5, 2.5, tblZ - 0.68, tblZ + 0.68, stH, stH + 1.25, "prop"),
  );

  // 8) Chan Meditation Ritual Instruments: Wooden Fish (`木鱼`) & Singing Bowl (`磬`) flanking the front bowing mat
  const standZ = tblZ + 1.55;
  addBox(parent, geometries, 0.54, 0.42, 0.54, -2.1, stH + 0.21, standZ, walnutRichMat);
  const muyu = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), rosewoodMat);
  muyu.scale.set(1.22, 0.85, 1.0);
  muyu.position.set(-2.1, stH + 0.56, standZ);
  addBox(parent, geometries, 0.54, 0.42, 0.54, 2.1, stH + 0.21, standZ, walnutRichMat);
  const qing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.22, 16), goldMat);
  qing.position.set(2.1, stH + 0.54, standZ);
  geometries.push(muyu.geometry, qing.geometry);
  parent.add(muyu, qing);

  // 9) Twin Standing Gilded Bronze Floor Lanterns (`立地宫灯`) + Hanging Silk Chan Banners (`禅幡`) + Corner Bamboo Planters
  for (const side of [-1, 1] as const) {
    const lx = side * 4.9;
    const lz = altarZ + 0.8;
    addBox(parent, geometries, 0.56, 0.2, 0.56, lx, stH + 0.1, lz, mats.whiteMarble);
    addBox(parent, geometries, 0.15, 1.85, 0.15, lx, stH + 1.05, lz, goldMat);
    addBox(parent, geometries, 0.48, 0.52, 0.48, lx, stH + 2.22, lz, coveWarmMat);
    addBox(parent, geometries, 0.58, 0.1, 0.58, lx, stH + 2.52, lz, walnutRichMat);
    colliders.push(
      localBoxToWorldCollider(`COL_#28M_LAMP_${side}`, anchor, rotYDeg, lx - 0.34, lx + 0.34, lz - 0.34, lz + 0.34, stH, stH + 2.6, "prop"),
    );

    // Subtle hanging crimson-and-saffron Chan banners flanking the inner sanctuary (far away from wall plaques!)
    for (const bz of [-2.6, 3.0]) {
      const bx = side * 4.55;
      addBox(parent, geometries, 0.08, 0.1, 0.78, bx, ceilY - 0.65, bz, goldMat);
      addBox(parent, geometries, 0.06, 2.9, 0.64, bx, ceilY - 2.15, bz, rosewoodMat);
      addBox(parent, geometries, 0.075, 2.52, 0.44, bx, ceilY - 2.15, bz, mats.wallImperialYellow);
      addBox(parent, geometries, 0.08, 0.14, 0.7, bx, ceilY - 3.62, bz, goldMat);
    }

    // Hanging soft lantern pendants above each meditation wing aisle
    for (const lzH of [-5.2, 0.2, 5.2]) {
      addBox(parent, geometries, 0.035, 1.05, 0.035, side * 9.25, ceilY - 0.68, lzH, walnutRichMat);
      addBox(parent, geometries, 0.56, 0.09, 0.56, side * 9.25, ceilY - 1.24, lzH, walnutRichMat);
      addBox(parent, geometries, 0.46, 0.58, 0.46, side * 9.25, ceilY - 1.56, lzH, coveWarmMat);
      addBox(parent, geometries, 0.54, 0.09, 0.54, side * 9.25, ceilY - 1.88, lzH, goldMat);
    }

    // Quiet indoor bamboo planters tucked softly into all 4 hall corners (layered organic bamboo sprays, NO cones!)
    for (const cz of [-bd * 0.5 + 1.55, bd * 0.5 - 1.55]) {
      const px = side * (bw * 0.5 - 1.65);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 0.52, 14), mats.bronzeBell);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 16), goldMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(px, stH + 0.52, cz);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12), mats.darkCharcoalStone);
      soil.position.set(px, stH + 0.49, cz);
      pot.position.set(px, stH + 0.26, cz);
      geometries.push(pot.geometry, rim.geometry, soil.geometry);
      parent.add(pot, rim, soil);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.25;
        const rOff = 0.08 + (k % 2) * 0.07;
        const dx = Math.cos(a) * rOff;
        const dz = Math.sin(a) * rOff;
        const hStem = 1.65 + (k % 3) * 0.34;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, hStem, 7), mats.bambooFoliage);
        stem.position.set(px + dx, stH + 0.5 + hStem * 0.5, cz + dz);
        stem.rotation.z = -dx * 0.55;
        stem.rotation.x = dz * 0.55;
        geometries.push(stem.geometry);
        parent.add(stem);
        // Layered fanned natural bamboo foliage tufts
        for (let li = 0; li < 4; li++) {
          const la = a + li * 1.55;
          const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 - li * 0.02, 1), mats.bambooFoliage);
          tuft.scale.set(1.45, 0.32, 0.85);
          tuft.rotation.set(0.25 - li * 0.14, la, (li % 2 === 0 ? 1 : -1) * 0.28);
          const ly = stH + 0.5 + hStem - 0.16 - li * 0.24;
          tuft.position.set(px + dx * 1.45 + Math.cos(la) * 0.18, ly, cz + dz * 1.45 + Math.sin(la) * 0.18);
          geometries.push(tuft.geometry);
          parent.add(tuft);
        }
      }
    }
  }
}

const GOLDEN_HALL_IDS = new Set([
  "#01", "#02", "#03", "#18", "#19", "#24", "#38", "#39",
]);

const SIDE_HALL_DEITIES: Record<
  string,
  {
    plaque: string;
    archetype: V80StatueArchetypeId;
    scale: number;
    hasOffering: boolean;
    initialDoorOpen: boolean;
  }
> = {
  "#04": { plaque: "观音殿", archetype: "guanyin-willow-vase", scale: 2.35, hasOffering: true, initialDoorOpen: true },
  "#05": { plaque: "地藏殿", archetype: "dizang-staff-pearl", scale: 2.35, hasOffering: true, initialDoorOpen: true },
  "#05W": { plaque: "大文殊殿", archetype: "manjusri-wisdom", scale: 2.38, hasOffering: true, initialDoorOpen: true },
  "#06": { plaque: "祖师殿", archetype: "bodhidharma-patriarch", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#07": { plaque: "伽蓝殿", archetype: "guangong-sangharama", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#08": { plaque: "药师殿", archetype: "bhaisajyaguru-medicine", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#09": { plaque: "普贤殿", archetype: "manjusri-wisdom", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#12": { plaque: "禅修堂", archetype: "chan-sandalwood-buddha", scale: 1.8, hasOffering: true, initialDoorOpen: true },
  "#14": { plaque: "罗汉堂", archetype: "arhat-dragon-tamer", scale: 1.75, hasOffering: false, initialDoorOpen: true },
  "#15": { plaque: "祖堂", archetype: "bodhidharma-patriarch", scale: 1.85, hasOffering: true, initialDoorOpen: true },
  "#18": { plaque: "法堂", archetype: "vairocana-dharmachakra", scale: 2.8, hasOffering: true, initialDoorOpen: true },
  "#19": { plaque: "藏经阁", archetype: "amitabha-welcoming", scale: 2.7, hasOffering: true, initialDoorOpen: true },
  "#28M": { plaque: "静修禅堂", archetype: "meditation-courtyard-buddha", scale: 2.25, hasOffering: true, initialDoorOpen: true },
};

function addBox(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true,
  occluders?: THREE.Object3D[],
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  if (occluders) occluders.push(mesh);
  return mesh;
}

function mountRoofPack(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  pack: CurvedRoofPack,
  tileMat: THREE.Material,
  soffitMat: THREE.Material,
  ridgeMat: THREE.Material,
  goldMat: THREE.Material,
  gableMat?: THREE.Material,
  occluders?: THREE.Object3D[],
) {
  geometries.push(pack.tileGeo, pack.soffitGeo, pack.ridgeGeo, pack.goldGeo);
  const tMesh = new THREE.Mesh(pack.tileGeo, tileMat);
  tMesh.castShadow = true;
  tMesh.receiveShadow = true;
  const sMesh = new THREE.Mesh(pack.soffitGeo, soffitMat);
  const rMesh = new THREE.Mesh(pack.ridgeGeo, ridgeMat);
  const gMesh = new THREE.Mesh(pack.goldGeo, goldMat);
  parent.add(tMesh, sMesh, rMesh, gMesh);
  if (occluders) occluders.push(tMesh);
  if (pack.gableGeo && gableMat) {
    geometries.push(pack.gableGeo);
    const gb = new THREE.Mesh(pack.gableGeo, gableMat);
    parent.add(gb);
    if (occluders) occluders.push(gb);
  }
}

/**
 * Rank-differentiated Han-Buddhist wall stucco selector so halls share a cohesive
 * traditional palette while expressing clear architectural hierarchy.
 */
function pickBuildingWallMat(entityId: string, mats: V92MaterialLibrary): THREE.MeshStandardMaterial {
  if (entityId === "#03") {
    return mats.wallImperialYellow;
  }
  if (["#01", "#02", "#05W", "#18", "#19"].includes(entityId)) {
    return mats.wallImperialRed;
  }
  if (["#04", "#05", "#06", "#07", "#08", "#09", "#12", "#13", "#14", "#15", "#24"].includes(entityId)) {
    return mats.wallOchreHall;
  }
  return mats.wallQuietStucco;
}

/**
 * Adds thin warm-ivory interior wall liners (`wallInteriorWarm`) on inner faces of
 * solid exterior walls, clearly distinguishing interior plaster from exterior facades
 * with zero Z-fighting.
 */
function addInteriorWallLiners(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  wallH: number,
  wallThick: number,
  baseY: number,
  mats: V92MaterialLibrary,
  zOffset = 0,
  includeFaces: { n?: boolean; s?: boolean; w?: boolean; e?: boolean } = { n: true, w: true, e: true },
) {
  const linerT = 0.04;
  const inset = wallThick * 0.5 + linerT * 0.5 + 0.04;
  const zN = zOffset - bd * 0.5 + inset;
  const zS = zOffset + bd * 0.5 - inset;
  const innerW = Math.max(0.4, bw - wallThick - 0.08);
  // Stop W/E liners strictly inside N/S inner faces (+0.006m gap) to eliminate ALL interior corner Z-fighting!
  const zStart = includeFaces.n ? zN + linerT * 0.5 + 0.006 : zOffset - bd * 0.5 + wallThick * 0.5 + 0.04;
  const zEnd = includeFaces.s ? zS - linerT * 0.5 - 0.006 : zOffset + bd * 0.5 - wallThick * 0.5 - 0.04;
  const innerD = Math.max(0.4, zEnd - zStart);
  const zMidWE = (zStart + zEnd) * 0.5;
  const h = Math.max(0.5, wallH - 0.08);
  const cy = baseY + wallH * 0.5;
  if (includeFaces.n) {
    addBox(parent, geometries, innerW, h, linerT, 0, cy, zN, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.s) {
    addBox(parent, geometries, innerW, h, linerT, 0, cy, zS, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.w) {
    addBox(parent, geometries, linerT, h, innerD, -bw * 0.5 + inset, cy, zMidWE, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.e) {
    addBox(parent, geometries, linerT, h, innerD, bw * 0.5 - inset, cy, zMidWE, mats.wallInteriorWarm, false, true);
  }
}

/**
 * Adds a real recessed timber-framed traditional lattice window (`槛窗`) on either Z-facing or X-facing walls:
 * dark-timber outer frame, projecting stone sill, warm dim amber interior backing (zero chalk-white slabs!),
 * and crisp vertical/horizontal mullion lattice bars.
 */
function addFramedLatticeWindow(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  h: number,
  depth: number,
  cx: number,
  cy: number,
  cz: number,
  axis: "Z" | "X",
  mats: V92MaterialLibrary,
  mullionCols = 4,
  mullionRows = 3,
) {
  const wg = new THREE.Group();
  wg.position.set(cx, cy, cz);
  if (axis === "X") wg.rotation.y = Math.PI * 0.5;
  parent.add(wg);

  const frameT = Math.max(0.08, Math.min(0.16, h * 0.065));
  const backD = depth + 0.20;
  const frameD = depth + 0.28;
  // Warm backlit translucent oiled rice-paper backing cleanly proud of wall & interior liners (zero Z-fighting!)
  addBox(wg, geometries, w - frameT * 1.4, h - frameT * 1.4, backD, 0, 0, 0, mats.windowBacking);
  // Outer dark-timber jambs, lintel & bottom sill rail
  addBox(wg, geometries, frameT, h, frameD, -w * 0.5 + frameT * 0.5, 0, 0, mats.darkTimber);
  addBox(wg, geometries, frameT, h, frameD, w * 0.5 - frameT * 0.5, 0, 0, mats.darkTimber);
  addBox(wg, geometries, w + 0.08, frameT, frameD + 0.04, 0, h * 0.5 - frameT * 0.5, 0, mats.darkTimber);
  addBox(wg, geometries, w + 0.16, frameT * 1.15, frameD + 0.12, 0, -h * 0.5 + frameT * 0.4, 0, mats.stoneRailing);

  // Inner dark-timber mullions cleanly proud of backing on BOTH exterior & interior faces
  const barT = 0.048;
  const innerW = w - frameT * 2;
  const innerH = h - frameT * 2;
  for (let c = 1; c < mullionCols; c++) {
    const mx = -innerW * 0.5 + (innerW * c) / mullionCols;
    addBox(wg, geometries, barT, innerH, depth + 0.32, mx, 0, 0, mats.darkTimber);
  }
  for (let r = 1; r < mullionRows; r++) {
    const my = -innerH * 0.5 + (innerH * r) / mullionRows;
    addBox(wg, geometries, innerW, barT, depth + 0.32, 0, my, 0, mats.darkTimber);
  }
}

/**
 * Sculpted circular carved-stone swirl/lotus medallion window (`圆形旋纹石花窗`)
 * matching the twin yellow-wing apertures in #03 大雄宝殿 reference photo.
 */
function addCircularStoneMedallionWindow(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  mats: V92MaterialLibrary,
  stoneMatOverride?: THREE.Material,
) {
  const stoneMat = stoneMatOverride ?? mats.stoneRailing;
  const grp = new THREE.Group();
  grp.position.set(cx, cy, cz);
  parent.add(grp);

  // Outer carved grey-stone beveled ring & inner stepped molding ring
  const outerRingGeo = new THREE.TorusGeometry(radius, radius * 0.145, 10, 28);
  const innerRingGeo = new THREE.TorusGeometry(radius * 0.78, radius * 0.055, 8, 24);
  const backDiscGeo = new THREE.CircleGeometry(radius * 0.84, 24);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.21, 0.24, 14);
  hubGeo.rotateX(Math.PI * 0.5);
  geometries.push(outerRingGeo, innerRingGeo, backDiscGeo, hubGeo);

  const outerRing = new THREE.Mesh(outerRingGeo, stoneMat);
  outerRing.position.z = 0.1;
  outerRing.castShadow = true;
  outerRing.receiveShadow = true;
  const innerRing = new THREE.Mesh(innerRingGeo, stoneMat);
  innerRing.position.z = 0.14;
  const backDisc = new THREE.Mesh(backDiscGeo, mats.windowBacking);
  backDisc.position.z = 0.05;
  const hub = new THREE.Mesh(hubGeo, stoneMat);
  hub.position.z = 0.14;
  grp.add(outerRing, innerRing, backDisc, hub);

  // 12 curved carved-stone radial pinwheel/swirl blades
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.quadraticCurveTo(radius * 0.24, radius * 0.28, radius * 0.11, radius * 0.74);
  bladeShape.lineTo(-radius * 0.04, radius * 0.74);
  bladeShape.quadraticCurveTo(radius * 0.06, radius * 0.3, -radius * 0.08, 0);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geometries.push(bladeGeo);
  for (let i = 0; i < 12; i++) {
    const blade = new THREE.Mesh(bladeGeo, stoneMat);
    blade.rotation.z = (i / 12) * Math.PI * 2;
    blade.position.z = 0.07;
    grp.add(blade);
  }
}

/**
 * Static deep-crimson `隔扇门` lattice screen panel cladding non-opening wall bays on #03
 * so all 5 central bays form one seamless crimson lattice arcade matching the reference photo.
 */
function addStaticCrimsonLatticeBay(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x0: number,
  x1: number,
  baseY: number,
  doorH: number,
  transomTopY: number,
  frontZ: number,
  mats: V92MaterialLibrary,
  panelCount: number,
  woodMatOverride?: THREE.Material,
) {
  const woodMat = woodMatOverride ?? mats.cinnabarWood;
  const totalW = x1 - x0;
  if (totalW < 0.4) return;
  const cx = (x0 + x1) * 0.5;
  const pw = totalW / panelCount;
  const wainscotH = doorH * 0.31;

  // Solid crimson base wall cladding backing the bay
  addBox(parent, geometries, totalW + 0.06, transomTopY - baseY, 0.12, cx, (baseY + transomTopY) * 0.5, frontZ, woodMat);

  for (let p = 0; p < panelCount; p++) {
    const px = x0 + (p + 0.5) * pw;
    // Vertical crimson stile
    addBox(parent, geometries, 0.095, doorH, 0.18, x0 + p * pw, baseY + doorH * 0.5, frontZ + 0.04, woodMat);

    // Lower solid crimson wainscot inset molding rectangle (`裙板`)
    const inW = Math.max(0.18, pw - 0.34);
    const inH = Math.max(0.3, wainscotH - 0.36);
    const wy = baseY + wainscotH * 0.5 + 0.03;
    addBox(parent, geometries, inW, 0.045, 0.06, px, wy + inH * 0.5, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, inW, 0.045, 0.06, px, wy - inH * 0.5, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, 0.045, inH, 0.06, px - inW * 0.5, wy, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, 0.045, inH, 0.06, px + inW * 0.5, wy, frontZ + 0.08, mats.darkTimber);

    // Waist band horizontal rail (`绦环板`)
    addBox(parent, geometries, pw - 0.04, 0.1, 0.16, px, baseY + wainscotH + 0.06, frontZ + 0.04, woodMat);
    addBox(parent, geometries, pw - 0.04, 0.1, 0.16, px, baseY + wainscotH + 0.28, frontZ + 0.04, woodMat);

    // Upper crimson lattice grille over warm translucent oiled paper (`格心`)
    const winBot = baseY + wainscotH + 0.33;
    const winH = Math.max(0.6, baseY + doorH - 0.16 - winBot);
    const winW = Math.max(0.24, pw - 0.18);
    addBox(parent, geometries, winW, winH, 0.06, px, winBot + winH * 0.5, frontZ + 0.05, mats.windowBacking);
    const vCols = Math.max(3, Math.round(winW / 0.2));
    for (let i = 1; i < vCols; i++) {
      addBox(parent, geometries, 0.036, winH, 0.09, px - winW * 0.5 + (i / vCols) * winW, winBot + winH * 0.5, frontZ + 0.075, woodMat);
    }
    const hRows = Math.max(6, Math.round(winH / 0.24));
    for (let j = 1; j < hRows; j++) {
      addBox(parent, geometries, winW, 0.036, 0.09, px, winBot + (j / hRows) * winH, frontZ + 0.075, woodMat);
    }
  }
  // Right end stile & horizontal door lintel beam
  addBox(parent, geometries, 0.095, doorH, 0.18, x1, baseY + doorH * 0.5, frontZ + 0.04, woodMat);
  addBox(parent, geometries, totalW + 0.12, 0.18, 0.22, cx, baseY + doorH + 0.04, frontZ + 0.05, woodMat);

  // Matching overhead lattice transom window band (`亮子/横披`)
  addLatticeTransomAboveDoor(parent, geometries, cx, totalW, baseY + doorH + 0.14, transomTopY, frontZ + 0.02, mats, woodMat);
}

/**
 * Matching overhead crimson lattice transom band (`亮子/横披`) directly above a doorway or static bay.
 */
function addLatticeTransomAboveDoor(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  cx: number,
  w: number,
  botY: number,
  topY: number,
  frontZ: number,
  mats: V92MaterialLibrary,
  woodMatOverride?: THREE.Material,
) {
  const woodMat = woodMatOverride ?? mats.cinnabarWood;
  const h = topY - botY;
  if (h < 0.35 || w < 0.4) return;
  const my = (botY + topY) * 0.5;
  addBox(parent, geometries, w - 0.14, h - 0.14, 0.06, cx, my, frontZ, mats.windowBacking);
  // Outer crimson transom frame
  addBox(parent, geometries, w, 0.1, 0.14, cx, topY - 0.05, frontZ + 0.03, woodMat);
  addBox(parent, geometries, w, 0.1, 0.14, cx, botY + 0.05, frontZ + 0.03, woodMat);
  addBox(parent, geometries, 0.1, h, 0.14, cx - w * 0.5 + 0.05, my, frontZ + 0.03, woodMat);
  addBox(parent, geometries, 0.1, h, 0.14, cx + w * 0.5 - 0.05, my, frontZ + 0.03, woodMat);
  const cols = Math.max(4, Math.round(w / 0.34));
  for (let i = 1; i < cols; i++) {
    addBox(parent, geometries, 0.038, h - 0.14, 0.09, cx - w * 0.5 + (i / cols) * w, my, frontZ + 0.045, woodMat);
  }
  const rows = Math.max(2, Math.round(h / 0.36));
  for (let j = 1; j < rows; j++) {
    addBox(parent, geometries, w - 0.14, 0.038, 0.09, cx, botY + (j / rows) * h, frontZ + 0.045, woodMat);
  }
}

/**
 * Lush glazed ceramic urn potted palm/cycad planter flanking #03 entrance stair & doors.
 */
function addPottedPalmPlanter(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  parent.add(grp);

  const potPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.42, 0.22),
    new THREE.Vector2(0.48, 0.54),
    new THREE.Vector2(0.42, 0.72),
    new THREE.Vector2(0.46, 0.8),
    new THREE.Vector2(0.36, 0.8),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 14);
  const soilGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12);
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.22, 0.35, 0.04, 1.05);
  frondShape.quadraticCurveTo(-0.18, 0.35, 0, 0);
  const frondGeo = new THREE.ExtrudeGeometry(frondShape, { depth: 0.025, bevelEnabled: false });
  geometries.push(potGeo, soilGeo, frondGeo);

  const pot = new THREE.Mesh(potGeo, mats.whiteMarble);
  pot.castShadow = true;
  pot.receiveShadow = true;
  const soil = new THREE.Mesh(soilGeo, mats.darkTimber);
  soil.position.y = 0.74;
  grp.add(pot, soil);

  for (let i = 0; i < 12; i++) {
    const tier = i < 7 ? 0 : 1;
    const f = new THREE.Mesh(frondGeo, mats.bambooFoliage);
    f.position.y = 0.76;
    f.rotation.order = "YXZ";
    f.rotation.y = (i / (tier === 0 ? 7 : 5)) * Math.PI * 2 + tier * 0.45;
    f.rotation.x = tier === 0 ? 0.92 : 0.48;
    const s = tier === 0 ? 1.05 : 0.8;
    f.scale.set(s, s, 1);
    grp.add(f);
  }
}

/** Celadon-glazed ceramic lotus water vat (`青瓷荷花缸`) flanking #03 entrance stair top. */
function addCeladonLotusVat(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  mats: V92MaterialLibrary,
  vatMat: THREE.Material,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  parent.add(grp);
  const vatPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.5, 0.34),
    new THREE.Vector2(0.52, 0.58),
    new THREE.Vector2(0.46, 0.72),
    new THREE.Vector2(0.54, 0.76),
    new THREE.Vector2(0.46, 0.78),
    new THREE.Vector2(0.4, 0.68),
  ];
  const vatGeo = new THREE.LatheGeometry(vatPts, 18);
  const waterGeo = new THREE.CircleGeometry(0.41, 16);
  const padGeo = new THREE.CircleGeometry(0.14, 12);
  const bloomGeo = new THREE.ConeGeometry(0.075, 0.12, 8);
  geometries.push(vatGeo, waterGeo, padGeo, bloomGeo);
  const vat = new THREE.Mesh(vatGeo, vatMat);
  vat.castShadow = true;
  vat.receiveShadow = true;
  const water = new THREE.Mesh(waterGeo, mats.waterSurface);
  water.rotation.x = -Math.PI * 0.5;
  water.position.y = 0.7;
  grp.add(vat, water);
  for (const [px, pz, r] of [[-0.14, 0.08, 0.9], [0.16, -0.06, 1.05], [0.02, 0.18, 0.72]] as const) {
    const pad = new THREE.Mesh(padGeo, mats.bambooFoliage);
    pad.rotation.x = -Math.PI * 0.5;
    pad.scale.setScalar(r);
    pad.position.set(px, 0.715, pz);
    grp.add(pad);
  }
  const bloom = new THREE.Mesh(bloomGeo, mats.lotusPink);
  bloom.rotation.x = Math.PI;
  bloom.position.set(0.04, 0.84, -0.05);
  grp.add(bloom);
}

/**
 * Slim temple-green flagpole flanking #03 outer yellow wing walls matching the reference photo.
 */
function addTempleGreenFlagpole(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  height: number,
  mats: V92MaterialLibrary,
  disposeFns?: Array<() => void>,
) {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x355c52,
    roughness: 0.48,
    metalness: 0.25,
  });
  disposeFns?.push(() => poleMat.dispose());
  const plinthGeo = new THREE.BoxGeometry(0.68, 0.56, 0.68);
  const shaftGeo = new THREE.CylinderGeometry(0.065, 0.135, height, 10);
  const finialGeo = new THREE.SphereGeometry(0.14, 10, 8);
  geometries.push(plinthGeo, shaftGeo, finialGeo);

  const plinth = new THREE.Mesh(plinthGeo, mats.whiteMarble);
  plinth.position.set(x, baseY + 0.28, z);
  const shaft = new THREE.Mesh(shaftGeo, poleMat);
  shaft.position.set(x, baseY + 0.56 + height * 0.5, z);
  shaft.castShadow = true;
  const finial = new THREE.Mesh(finialGeo, mats.gildedBronze);
  finial.position.set(x, baseY + 0.56 + height + 0.1, z);
  parent.add(plinth, shaft, finial);
}

/**
 * Red-and-gold flaming Dharma pearl roof finial (`赤红鎏金火焰宝珠`) crowning #01 山门殿's central ridge.
 */
function addFlamingPearlFinial(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  y: number,
  mats: V92MaterialLibrary,
  disposeFns?: Array<() => void>,
) {
  const grp = new THREE.Group();
  grp.position.set(0, y, 0);
  parent.add(grp);

  const redLacquer = new THREE.MeshStandardMaterial({
    color: 0xb81f1b,
    roughness: 0.34,
    metalness: 0.16,
  });
  disposeFns?.push(() => redLacquer.dispose());

  // Stepped white/gold lotus cradle seat on ridge
  const baseGeo = new THREE.CylinderGeometry(0.46, 0.62, 0.24, 12);
  const ringGeo = new THREE.TorusGeometry(0.42, 0.08, 10, 20);
  const coreGeo = new THREE.SphereGeometry(0.28, 16, 12);
  const flameShape = new THREE.Shape();
  flameShape.moveTo(0, 0.24);
  flameShape.quadraticCurveTo(0.44, 0.42, 0.56, 0.92);
  flameShape.quadraticCurveTo(0.26, 0.96, 0.18, 1.32);
  flameShape.lineTo(0, 1.62);
  flameShape.lineTo(-0.18, 1.32);
  flameShape.quadraticCurveTo(-0.26, 0.96, -0.56, 0.92);
  flameShape.quadraticCurveTo(-0.44, 0.42, 0, 0.24);
  flameShape.closePath();
  const flameGeo = new THREE.ExtrudeGeometry(flameShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  flameGeo.translate(0, -0.45, -0.06);
  const tongueGeo = new THREE.ConeGeometry(0.085, 0.42, 6);
  geometries.push(baseGeo, ringGeo, coreGeo, flameGeo, tongueGeo);

  const base = new THREE.Mesh(baseGeo, mats.gildedBronze);
  base.position.y = 0.12;
  grp.add(base);

  const flame = new THREE.Mesh(flameGeo, redLacquer);
  flame.position.y = 0.34;
  grp.add(flame);

  const ring = new THREE.Mesh(ringGeo, mats.gildedBronze);
  ring.position.set(0, 0.62, 0);
  grp.add(ring);

  const core = new THREE.Mesh(coreGeo, mats.whiteMarble);
  core.position.set(0, 0.62, 0);
  grp.add(core);

  // Radiating red flame tongues ringing the Dharma pearl
  for (let i = 0; i < 7; i++) {
    const ang = -1.2 + (i / 6) * 2.4;
    const t = new THREE.Mesh(tongueGeo, redLacquer);
    t.position.set(Math.sin(ang) * 0.68, 0.62 + Math.cos(ang) * 0.66, 0);
    t.rotation.z = -ang;
    grp.add(t);
  }
}

/**
 * Carved diagonal diamond wood lattice transom panel (`菱格花窗`) flanking #01's central doorway.
 */
function addDiamondLatticePanel(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  cx: number,
  cy: number,
  z: number,
  w: number,
  h: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(cx, cy, z);
  parent.add(grp);

  // Dark shadowy backing recess so carved diamond ribs read clearly from ground
  addBox(grp, geometries, w, h, 0.06, 0, 0, -0.02, mats.darkRecess);
  // Outer deep mahogany frame
  const ft = 0.12;
  addBox(grp, geometries, w + ft, ft, 0.16, 0, h * 0.5, 0.04, mats.darkTimber);
  addBox(grp, geometries, w + ft, ft, 0.16, 0, -h * 0.5, 0.04, mats.darkTimber);
  addBox(grp, geometries, ft, h + ft, 0.16, -w * 0.5, 0, 0.04, mats.darkTimber);
  addBox(grp, geometries, ft, h + ft, 0.16, w * 0.5, 0, 0.04, mats.darkTimber);
  // Inner crisp thin mullions & diagonal criss-cross diamond lattice bars
  const barLen = Math.hypot(w * 0.5, h * 0.34);
  const barGeo = new THREE.BoxGeometry(barLen, 0.055, 0.08);
  geometries.push(barGeo);
  for (let row = -1; row <= 1; row++) {
    const ry = row * (h * 0.28);
    const bar1 = new THREE.Mesh(barGeo, mats.darkTimber);
    bar1.position.set(0, ry, 0.055);
    bar1.rotation.z = Math.atan2(h * 0.34, w * 0.5);
    const bar2 = new THREE.Mesh(barGeo, mats.darkTimber);
    bar2.position.set(0, ry, 0.055);
    bar2.rotation.z = -Math.atan2(h * 0.34, w * 0.5);
    grp.add(bar1, bar2);
  }
  // Vertical center spine + horizontal tie bar
  addBox(grp, geometries, 0.06, h - ft, 0.08, 0, 0, 0.055, mats.darkTimber);
  addBox(grp, geometries, w - ft, 0.055, 0.08, 0, 0, 0.055, mats.darkTimber);
}

/**
 * Gold-trimmed mahogany decorative frieze panel mounted below #01's eaves above doorways & piers.
 */
function addMahoganyGoldFriezePanel(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  parent.add(grp);
  addBox(grp, geometries, w, h, 0.14, 0, 0, 0, mats.darkTimber);
  // Subtle recessed dark-lacquer panel back so gilt relief sits proud without Z-fighting
  addBox(grp, geometries, w - 0.18, h - 0.16, 0.04, 0, 0, 0.06, mats.darkTimber);
  const t = 0.055;
  addBox(grp, geometries, w - 0.12, t, 0.05, 0, h * 0.5 - 0.09, 0.082, mats.gildedBronze);
  addBox(grp, geometries, w - 0.12, t, 0.05, 0, -(h * 0.5 - 0.09), 0.082, mats.gildedBronze);
  addBox(grp, geometries, t, h - 0.14, 0.05, -(w * 0.5 - 0.09), 0, 0.082, mats.gildedBronze);
  addBox(grp, geometries, t, h - 0.14, 0.05, w * 0.5 - 0.09, 0, 0.082, mats.gildedBronze);
  // Secondary inner fine frame + horizontal scroll rail + central carved gilt rosette & flanking fretwork
  const innerW = Math.max(0.24, w - 0.34);
  const innerH = Math.max(0.18, h - 0.28);
  addBox(grp, geometries, innerW, 0.032, 0.042, 0, 0, 0.085, mats.gildedBronze);
  const rosetteR = Math.min(innerH * 0.42, 0.18);
  const rosetteGeo = new THREE.CylinderGeometry(rosetteR, rosetteR * 0.85, 0.05, 8);
  geometries.push(rosetteGeo);
  const rosette = new THREE.Mesh(rosetteGeo, mats.gildedBronze);
  rosette.rotation.x = Math.PI * 0.5;
  rosette.position.set(0, 0, 0.088);
  grp.add(rosette);
  if (w >= 2.2) {
    for (const sx of [-1, 1] as const) {
      const fx = sx * (innerW * 0.28);
      addBox(grp, geometries, innerW * 0.18, innerH * 0.52, 0.036, fx, 0, 0.084, mats.gildedBronze);
      addBox(grp, geometries, innerW * 0.12, innerH * 0.28, 0.042, fx, 0, 0.088, mats.darkTimber);
    }
  }
  for (const sx of [-1, 1] as const) {
    for (const sy of [-1, 1] as const) {
      addBox(grp, geometries, 0.11, 0.11, 0.056, sx * (w * 0.5 - 0.18), sy * (h * 0.5 - 0.16), 0.086, mats.gildedBronze);
    }
  }
}

/**
 * Golden carved corner wing plate (`鎏金翼角云龙饰片`) nestled beneath soaring upturned flying eaves.
 */
function addGildedCornerWingPlate(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  rotY: number,
  scale: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = rotY;
  grp.scale.setScalar(scale);
  parent.add(grp);
  addBox(grp, geometries, 1.15, 0.34, 0.16, 0, 0, 0, mats.gildedBronze);
  addBox(grp, geometries, 0.85, 0.22, 0.2, 0, -0.2, 0.02, mats.gildedBronze);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.gildedBronze);
  geometries.push(orb.geometry);
  orb.position.set(0.32, 0.02, 0.08);
  grp.add(orb);
}

/**
 * Sculpted traditional scroll-drum guardian stone (`抱鼓石`) flanking #01's main central portal.
 */
function addSculptedDrumStone(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  parent.add(grp);

  // Stepped carved granite pedestal
  addBox(grp, geometries, 0.94, 0.24, 1.28, 0, 0.12, 0, mats.stoneRailing, false, true);
  addBox(grp, geometries, 0.8, 0.14, 1.1, 0, 0.31, 0, mats.whiteMarble, false, true);
  addBox(grp, geometries, 0.72, 0.42, 0.96, 0, 0.59, -0.04, mats.stoneRailing, false, true);

  // Drum silhouette extruded sideways with front scroll curl
  const dShape = new THREE.Shape();
  dShape.moveTo(-0.46, 0.0);
  dShape.lineTo(0.46, 0.0);
  dShape.lineTo(0.46, 0.24);
  dShape.absarc(0.0, 0.42, 0.48, -0.2, Math.PI + 0.35, false);
  dShape.quadraticCurveTo(-0.56, 0.26, -0.46, 0.0);
  dShape.closePath();
  const drumGeo = new THREE.ExtrudeGeometry(dShape, {
    depth: 0.46,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  drumGeo.translate(0, 0, -0.23);
  drumGeo.rotateY(Math.PI * 0.5);
  geometries.push(drumGeo);
  const drum = new THREE.Mesh(drumGeo, mats.whiteMarble);
  drum.position.set(0, 0.78, 0.04);
  drum.castShadow = true;
  drum.receiveShadow = true;
  grp.add(drum);

  // Carved relief boss rosettes on both faces of the stone drum
  const bossGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.58, 14);
  bossGeo.rotateZ(Math.PI * 0.5);
  geometries.push(bossGeo);
  const boss = new THREE.Mesh(bossGeo, mats.stoneRailing);
  boss.position.set(0, 1.2, 0.04);
  grp.add(boss);
}

/**
 * Royal-blue lacquer vertical couplet board with gilded trim framing #01's side doorways.
 * Uses GATE_COUPLET:* materials so the existing 26 main-hall COUPLET:* count remains exact.
 */
function addGateBlueCoupletBoard(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  boardW: number,
  boardH: number,
  text: string,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY + boardH * 0.5, z);
  addBox(grp, geometries, boardW + 0.08, boardH + 0.1, 0.08, 0, 0, 0, mats.darkTimber);
  addBox(grp, geometries, boardW + 0.1, 0.055, 0.1, 0, boardH * 0.5 + 0.04, 0, mats.gildedBronze);
  addBox(grp, geometries, boardW + 0.1, 0.055, 0.1, 0, -(boardH * 0.5 + 0.04), 0, mats.gildedBronze);
  const faceGeo = new THREE.PlaneGeometry(boardW, boardH);
  geometries.push(faceGeo);
  const face = new THREE.Mesh(faceGeo, mats.getGateBlueCoupletMaterial(text));
  face.position.z = 0.052;
  grp.add(face);
  parent.add(grp);
}

/**
 * Warm glowing red palace lantern suspended inside each side doorway bay of #01 山门殿.
 */
function addHangingPalaceLantern(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  mats: V92MaterialLibrary,
  disposeFns?: Array<() => void>,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  parent.add(grp);

  const silkMat = new THREE.MeshStandardMaterial({
    color: 0xb92218,
    emissive: 0xff6b21,
    emissiveIntensity: 0.72,
    roughness: 0.48,
  });
  disposeFns?.push(() => silkMat.dispose());

  const cordGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6);
  const capGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.12, 10);
  const bodyGeo = new THREE.SphereGeometry(0.4, 14, 10);
  bodyGeo.scale(1.0, 1.18, 1.0);
  const tasselGeo = new THREE.ConeGeometry(0.08, 0.42, 8);
  geometries.push(cordGeo, capGeo, bodyGeo, tasselGeo);

  const cord = new THREE.Mesh(cordGeo, mats.darkTimber);
  cord.position.y = 0.92;
  const topCap = new THREE.Mesh(capGeo, mats.gildedBronze);
  topCap.position.y = 0.46;
  const botCap = new THREE.Mesh(capGeo, mats.gildedBronze);
  botCap.position.y = -0.46;
  const body = new THREE.Mesh(bodyGeo, silkMat);
  const tassel = new THREE.Mesh(tasselGeo, mats.gildedBronze);
  tassel.position.y = -0.74;
  tassel.rotation.x = Math.PI;
  grp.add(cord, topCap, botCap, body, tassel);
}

/**
 * Low grey-brick courtyard wing wall flanking #01 east/west with a hollow carved flower window & grey tile coping.
 */
function addWingBrickWallWithHollowWindow(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  startX: number,
  endX: number,
  z: number,
  baseY: number,
  mats: V92MaterialLibrary,
) {
  const len = Math.abs(endX - startX);
  const cx = (startX + endX) * 0.5;
  const wallH = 3.5;
  const thick = 0.52;
  const winW = 1.25;
  const winH = 1.25;
  const winBot = 1.35;
  const pierW = (len - winW) * 0.5;

  // Lower solid red-brick enclosure plinth (`红墙灰瓦`)
  addBox(parent, geometries, len, winBot, thick, cx, baseY + winBot * 0.5, z, mats.boundaryWall, true, true);
  // Left & right piers framing hollow window opening
  addBox(parent, geometries, pierW, winH, thick, cx - winW * 0.5 - pierW * 0.5, baseY + winBot + winH * 0.5, z, mats.boundaryWall, true, true);
  addBox(parent, geometries, pierW, winH, thick, cx + winW * 0.5 + pierW * 0.5, baseY + winBot + winH * 0.5, z, mats.boundaryWall, true, true);
  // Upper lintel strip
  const topH = wallH - winBot - winH;
  addBox(parent, geometries, len, topH, thick, cx, baseY + winBot + winH + topH * 0.5, z, mats.boundaryWall, true, true);

  // Carved stone lattice flower-window grille inside hollow opening
  const wy = baseY + winBot + winH * 0.5;
  addBox(parent, geometries, winW, 0.08, 0.24, cx, wy, z, mats.darkTimber);
  addBox(parent, geometries, 0.08, winH, 0.24, cx, wy, z, mats.darkTimber);
  for (const offset of [-0.32, 0.32]) {
    addBox(parent, geometries, winW, 0.06, 0.18, cx, wy + offset, z, mats.darkTimber);
    addBox(parent, geometries, 0.06, winH, 0.18, cx + offset, wy, z, mats.darkTimber);
  }

  // Pitched grey-tile wall coping ridge cap with upturned outer corner finial
  addBox(parent, geometries, len + 0.35, 0.22, thick + 0.52, cx, baseY + wallH + 0.11, z, mats.greyRoofTile, true, true);
  addBox(parent, geometries, len + 0.45, 0.16, 0.22, cx, baseY + wallH + 0.29, z, mats.darkTimber, true, true);
}

/**
 * Circular drum lattice window (`圆形格心窗`) matching #02 天王殿 reference photo:
 * thick carved stone/timber outer ring framing a dark shadowy recess & orthogonal square wood grid.
 */
function addCircularGridWindow(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  radius: number,
  rotY: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = rotY;
  parent.add(grp);

  // Warm backlit translucent oiled-paper recess disc cleanly proud of wall face
  const backGeo = new THREE.CircleGeometry(radius * 0.94, 24);
  geometries.push(backGeo);
  const back = new THREE.Mesh(backGeo, mats.windowBacking);
  back.position.z = 0.05;
  grp.add(back);

  // Outer carved grey-stone molding ring & inner dark-timber liner ring
  const outerRingGeo = new THREE.TorusGeometry(radius, 0.11, 10, 28);
  const innerRingGeo = new THREE.TorusGeometry(radius * 0.91, 0.055, 8, 28);
  geometries.push(outerRingGeo, innerRingGeo);
  const outerRing = new THREE.Mesh(outerRingGeo, mats.stoneRailing);
  outerRing.position.z = 0.08;
  outerRing.castShadow = true;
  outerRing.receiveShadow = true;
  const innerRing = new THREE.Mesh(innerRingGeo, mats.darkTimber);
  innerRing.position.z = 0.06;
  grp.add(outerRing, innerRing);

  // Orthogonal square-grid mullions trimmed cleanly to each circular chord length
  const step = radius * 0.34;
  for (let i = -2; i <= 2; i++) {
    const off = i * step;
    const chord = 2 * Math.sqrt(Math.max(0.01, (radius * 0.9) ** 2 - off * off));
    addBox(grp, geometries, chord, 0.042, 0.05, 0, off, 0.055, mats.darkTimber);
    addBox(grp, geometries, 0.042, chord, 0.05, off, 0, 0.055, mats.darkTimber);
  }
}

/**
 * Ornate sculpted openwork grey floral ridge (`镂空雕花花脊`) crowning #02 天王殿's slate-grey roof.
 */
function addOpenworkGreyRidge(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  ridgeSpanW: number,
  ridgeY: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(0, ridgeY + 0.1, 0);
  parent.add(grp);

  // Lower & upper carved slate-grey ridge rails creating hollow floral frieze band
  addBox(grp, geometries, ridgeSpanW, 0.24, 0.34, 0, 0.12, 0, mats.greyRoofTile);
  addBox(grp, geometries, ridgeSpanW + 0.2, 0.2, 0.3, 0, 0.72, 0, mats.greyRoofTile);
  // Repeating openwork scroll rings & vertical diamond spacers along the hollow ridge
  const count = Math.max(5, Math.floor(ridgeSpanW / 1.35));
  const ringGeo = new THREE.TorusGeometry(0.18, 0.045, 6, 12);
  geometries.push(ringGeo);
  for (let i = 0; i < count; i++) {
    const rx = -ridgeSpanW * 0.45 + (i / (count - 1)) * ridgeSpanW * 0.9;
    const r = new THREE.Mesh(ringGeo, mats.stoneRailing);
    r.position.set(rx, 0.42, 0);
    grp.add(r);
    if (i < count - 1) {
      addBox(grp, geometries, 0.08, 0.42, 0.18, rx + (ridgeSpanW * 0.9) / ((count - 1) * 2), 0.42, 0, mats.greyRoofTile);
    }
  }
}

/**
 * Sculpted white-marble sitting guardian stone lion (`汉白玉蹲坐石狮`) on lotus plinth pedestal.
 */
function addMarbleGuardianLion(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  rotY: number,
  mats: V92MaterialLibrary,
  lionMatOverride?: THREE.Material,
  plinthMatOverride?: THREE.Material,
) {
  const lionMat = lionMatOverride ?? mats.whiteMarble;
  const plinthMat = plinthMatOverride ?? mats.whiteMarble;
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  grp.rotation.y = rotY;
  parent.add(grp);

  // Rectangular stepped carved pedestal
  addBox(grp, geometries, 1.06, 0.22, 1.02, 0, 0.11, 0, mats.stoneRailing, false, true);
  addBox(grp, geometries, 0.9, 0.56, 0.86, 0, 0.5, 0, plinthMat, false, true);
  addBox(grp, geometries, 1.04, 0.14, 0.98, 0, 0.85, 0, plinthMat, false, true);

  // Sculpted sitting lion silhouette above pedestal top (y = 0.92)
  const lionY = 0.92;
  const haunchGeo = new THREE.SphereGeometry(0.32, 12, 10);
  haunchGeo.scale(1.0, 1.05, 1.25);
  const chestGeo = new THREE.SphereGeometry(0.28, 12, 10);
  chestGeo.scale(1.0, 1.25, 0.96);
  const legGeo = new THREE.CylinderGeometry(0.085, 0.1, 0.52, 8);
  const headGeo = new THREE.SphereGeometry(0.24, 14, 12);
  const maneGeo = new THREE.TorusGeometry(0.23, 0.08, 8, 14);
  const snoutGeo = new THREE.BoxGeometry(0.2, 0.14, 0.16);
  const tailGeo = new THREE.TorusGeometry(0.18, 0.045, 6, 10, Math.PI * 1.2);
  geometries.push(haunchGeo, chestGeo, legGeo, headGeo, maneGeo, snoutGeo, tailGeo);

  const haunch = new THREE.Mesh(haunchGeo, lionMat);
  haunch.position.set(0, lionY + 0.28, -0.1);
  haunch.castShadow = true;

  const chest = new THREE.Mesh(chestGeo, lionMat);
  chest.position.set(0, lionY + 0.62, 0.1);
  chest.castShadow = true;

  const legL = new THREE.Mesh(legGeo, lionMat);
  legL.position.set(-0.17, lionY + 0.26, 0.26);
  const legR = new THREE.Mesh(legGeo, lionMat);
  legR.position.set(0.17, lionY + 0.26, 0.26);

  const head = new THREE.Mesh(headGeo, lionMat);
  head.position.set(0, lionY + 0.98, 0.16);
  head.castShadow = true;

  const mane = new THREE.Mesh(maneGeo, lionMat);
  mane.position.set(0, lionY + 0.9, 0.12);
  mane.rotation.x = Math.PI * 0.42;

  const snout = new THREE.Mesh(snoutGeo, lionMat);
  snout.position.set(0, lionY + 0.93, 0.36);

  const tail = new THREE.Mesh(tailGeo, lionMat);
  tail.position.set(0, lionY + 0.46, -0.38);
  tail.rotation.y = Math.PI * 0.5;

  grp.add(haunch, chest, legL, legR, head, mane, snout, tail);
}

/**
 * Iconic crimson-and-gold lotus coffered ceiling (`朱红井格鎏金莲花藻井`) matching #02 天王殿 interior photo.
 */
function addRedGoldLotusCofferedCeiling(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  y: number,
  width: number,
  depth: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(0, y, 0);
  parent.add(grp);

  const cols = 5;
  const rows = 3;
  const cellW = width / cols;
  const cellD = depth / rows;

  // Pale teal-blue outer ceiling cove trim frame matching photo
  addBox(grp, geometries, width + 1.4, 0.16, 0.28, 0, -0.05, depth * 0.5 + 0.6, mats.xuanziFrieze);
  addBox(grp, geometries, width + 1.4, 0.16, 0.28, 0, -0.05, -(depth * 0.5 + 0.6), mats.xuanziFrieze);
  addBox(grp, geometries, 0.28, 0.16, depth + 1.4, -(width * 0.5 + 0.6), -0.05, 0, mats.xuanziFrieze);
  addBox(grp, geometries, 0.28, 0.16, depth + 1.4, width * 0.5 + 0.6, -0.05, 0, mats.xuanziFrieze);

  // Subtle warm white luminous outer ceiling cove strip
  addBox(grp, geometries, width + 0.9, 0.12, depth + 0.9, 0, 0.22, 0, mats.crystalChandelierGlow);

  // Deep crimson cross-grid coffer beams
  for (let c = 0; c <= cols; c++) {
    addBox(grp, geometries, 0.34, 0.42, depth + 0.34, -width * 0.5 + c * cellW, -0.1, 0, mats.cinnabarWood);
  }
  for (let r = 0; r <= rows; r++) {
    addBox(grp, geometries, width + 0.34, 0.42, 0.34, 0, -0.1, -depth * 0.5 + r * cellD, mats.cinnabarWood);
  }

  // Golden lotus medallion rosette centered inside every coffer square
  const medallionGeo = new THREE.CylinderGeometry(Math.min(cellW, cellD) * 0.28, Math.min(cellW, cellD) * 0.32, 0.08, 12);
  const rimGeo = new THREE.TorusGeometry(Math.min(cellW, cellD) * 0.3, 0.035, 6, 14);
  geometries.push(medallionGeo, rimGeo);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = -width * 0.5 + (c + 0.5) * cellW;
      const cz = -depth * 0.5 + (r + 0.5) * cellD;
      const isCenter = c === 2 && r === 1;
      addBox(grp, geometries, cellW - 0.32, 0.08, cellD - 0.32, cx, 0.1, cz, mats.cofferedWoodCeiling);
      const med = new THREE.Mesh(medallionGeo, mats.gildedBronze);
      med.position.set(cx, 0.04, cz);
      if (isCenter) med.scale.set(1.32, 1.2, 1.32);
      const ring = new THREE.Mesh(rimGeo, mats.gildedBronze);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, 0.01, cz);
      if (isCenter) ring.scale.set(1.32, 1.32, 1.0);
      grp.add(med, ring);
    }
  }
}

/**
 * Projecting front golden-tiled gable portico (`歇山山花抱厦`) with vivid vermilion triangular gable
 * board (`朱红山花`), cobalt-blue trefoil cloud pendant (`宝蓝悬鱼`), and gilded apex finial,
 * matching #04 观音殿 exterior reference photo.
 */
function addFrontRedGablePortico(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  eaveY: number,
  zCenter: number,
  width: number,
  depth: number,
  gableRise: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, eaveY, zCenter);
  parent.add(grp);

  const halfW = width * 0.5;
  const slopeLen = Math.hypot(halfW, gableRise);
  const slopeAng = Math.atan2(gableRise, halfW);

  // Two slightly swept golden glazed tile gable roof slopes + crimson fascia drip trim
  for (const side of [-1, 1] as const) {
    const roofGeo = new THREE.BoxGeometry(slopeLen + 0.55, 0.24, depth + 0.7);
    geometries.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, mats.goldRoofImperial);
    roof.position.set(side * (halfW * 0.5 + 0.08), gableRise * 0.5, 0.12);
    roof.rotation.z = -side * slopeAng;
    roof.castShadow = true;
    roof.receiveShadow = true;
    grp.add(roof);

    // Vivid crimson bargeboard trim tracing front sloped gable rake
    const trimGeo = new THREE.BoxGeometry(slopeLen + 0.65, 0.16, 0.22);
    geometries.push(trimGeo);
    const trim = new THREE.Mesh(trimGeo, mats.redLacquerLion);
    trim.position.set(side * (halfW * 0.5 + 0.08), gableRise * 0.5 - 0.1, depth * 0.5 + 0.48);
    trim.rotation.z = -side * slopeAng;
    grp.add(trim);
  }

  // Central golden ridge beam & gilded apex spire finial
  addBox(grp, geometries, 0.42, 0.34, depth + 0.85, 0, gableRise + 0.12, 0.12, mats.goldRoofImperial);
  const finialGeo = new THREE.ConeGeometry(0.18, 0.92, 8);
  geometries.push(finialGeo);
  const finial = new THREE.Mesh(finialGeo, mats.gildedBronze);
  finial.position.set(0, gableRise + 0.68, depth * 0.5 + 0.4);
  grp.add(finial);
  const orbGeo = new THREE.SphereGeometry(0.16, 10, 8);
  geometries.push(orbGeo);
  const orb = new THREE.Mesh(orbGeo, mats.gildedBronze);
  orb.position.set(0, gableRise + 0.34, depth * 0.5 + 0.4);
  grp.add(orb);

  // Vivid vermilion-red triangular gable board (`朱红山花`) facing outward (+Z)
  const triShape = new THREE.Shape();
  triShape.moveTo(-halfW + 0.28, -0.05);
  triShape.lineTo(halfW - 0.28, -0.05);
  triShape.lineTo(0, gableRise - 0.12);
  triShape.closePath();
  const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.28, bevelEnabled: false });
  triGeo.translate(0, 0, -0.14);
  geometries.push(triGeo);
  const triMesh = new THREE.Mesh(triGeo, mats.redLacquerLion);
  triMesh.position.set(0, 0, depth * 0.5 + 0.18);
  grp.add(triMesh);

  // Deep recessed timber gable backing sealing behind the red triangle
  const backGeo = new THREE.ExtrudeGeometry(triShape, { depth: depth * 0.72, bevelEnabled: false });
  backGeo.translate(0, 0, -depth * 0.36);
  geometries.push(backGeo);
  const backMesh = new THREE.Mesh(backGeo, mats.darkTimber);
  backMesh.position.set(0, 0, -0.2);
  grp.add(backMesh);

  // Iconic cobalt-blue trefoil cloud pendant (`宝蓝悬鱼`) centered in the red gable peak
  const pShape = new THREE.Shape();
  pShape.moveTo(0, -0.62);
  pShape.quadraticCurveTo(0.42, -0.34, 0.28, 0.04);
  pShape.quadraticCurveTo(0.48, 0.28, 0.22, 0.52);
  pShape.quadraticCurveTo(0, 0.68, -0.22, 0.52);
  pShape.quadraticCurveTo(-0.48, 0.28, -0.28, 0.04);
  pShape.quadraticCurveTo(-0.42, -0.34, 0, -0.62);
  const pGeo = new THREE.ExtrudeGeometry(pShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  geometries.push(pGeo);
  const pMesh = new THREE.Mesh(pGeo, mats.guanyinCobaltBlue);
  pMesh.position.set(0, gableRise * 0.54, depth * 0.5 + 0.32);
  grp.add(pMesh);
  // Tiny gilded boss dot on blue pendant
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mats.gildedBronze);
  geometries.push(boss.geometry);
  boss.position.set(0, gableRise * 0.54, depth * 0.5 + 0.49);
  grp.add(boss);

  // Horizontal golden & polychrome eave fascia bar across base of portico triangle
  addBox(grp, geometries, width + 0.5, 0.22, 0.34, 0, -0.1, depth * 0.5 + 0.26, mats.goldRoofImperial);
  addBox(grp, geometries, width - 0.1, 0.38, 0.3, 0, -0.38, depth * 0.5 + 0.18, mats.polychromeArchitrave);
}

/**
 * Grand rectangular bronze courtyard incense burner (`青铜方形歇山顶香炉`) matching #04 观音殿 exterior photo.
 */
function addBronzeRoofedIncenseBurner(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  parent.add(grp);

  // Grounded pale-grey stone plinth pad
  addBox(grp, geometries, 4.4, 0.18, 2.2, 0, 0.09, 0, mats.graniteFlagstone, false, true);

  // 4 sturdy bronze cabriole legs
  for (const lx of [-1.45, 1.45]) {
    for (const lz of [-0.62, 0.62]) {
      const legGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.56, 8);
      geometries.push(legGeo);
      const leg = new THREE.Mesh(legGeo, mats.bronzeBell);
      leg.position.set(lx, 0.46, lz);
      leg.castShadow = true;
      grp.add(leg);
    }
  }

  // Hollow 4-walled rectangular bronze ash trough (`中空敞口炉膛`) — open skyward so visitors see inside!
  const troughW = 3.25;
  const troughD = 1.42;
  const troughH = 0.72;
  const wallT = 0.11;
  const floorTopY = 0.82;
  // Solid bottom plate supporting ash bed
  addBox(grp, geometries, troughW, 0.12, troughD, 0, floorTopY - 0.06, 0, mats.bronzeBell, true, true);
  // Front & back outer walls
  for (const sz of [-1, 1] as const) {
    addBox(
      grp,
      geometries,
      troughW,
      troughH - 0.12,
      wallT,
      0,
      floorTopY + (troughH - 0.12) * 0.5,
      sz * (troughD * 0.5 - wallT * 0.5),
      mats.bronzeBell,
      true,
      true,
    );
  }
  // Left & right outer walls
  for (const sx of [-1, 1] as const) {
    addBox(
      grp,
      geometries,
      wallT,
      troughH - 0.12,
      troughD - wallT * 2,
      sx * (troughW * 0.5 - wallT * 0.5),
      floorTopY + (troughH - 0.12) * 0.5,
      0,
      mats.bronzeBell,
      true,
      true,
    );
  }
  // Darkened soot-patinated inner chamber liner so depth reads unmistakably hollow
  const innerSootMat = new THREE.MeshStandardMaterial({
    color: 0x26211d,
    roughness: 0.94,
    metalness: 0.12,
  });
  const ashBedMat = new THREE.MeshStandardMaterial({
    color: 0x9b968d,
    roughness: 0.96,
    metalness: 0.0,
  });
  const innerW = troughW - wallT * 2;
  const innerD = troughD - wallT * 2;
  const ashTopY = 0.98;
  // Recessed pale-grey incense ash bed deep inside the hollow chamber (0.54m BELOW the open top rim!)
  addBox(grp, geometries, innerW - 0.04, ashTopY - floorTopY, innerD - 0.04, 0, (ashTopY + floorTopY) * 0.5, 0, ashBedMat, false, true);
  // Subtle soot inner wall strips rising from ash bed to top lip
  const linerH = 1.42 - ashTopY;
  for (const sz of [-1, 1] as const) {
    addBox(grp, geometries, innerW - 0.01, linerH, 0.024, 0, ashTopY + linerH * 0.5, sz * (innerD * 0.5 - 0.012), innerSootMat);
  }
  for (const sx of [-1, 1] as const) {
    addBox(grp, geometries, 0.024, linerH, innerD - 0.048, sx * (innerW * 0.5 - 0.012), ashTopY + linerH * 0.5, 0, innerSootMat);
  }

  // Open 4-bar perimeter raised lip molding (`敞口炉沿`) leaving the 3.03×1.20m interior completely open
  const rimOuterW = 3.45;
  const rimOuterD = 1.62;
  const rimH = 0.12;
  const rimY = 1.48;
  const rimBarT = 0.21;
  for (const sz of [-1, 1] as const) {
    addBox(grp, geometries, rimOuterW, rimH, rimBarT, 0, rimY, sz * (rimOuterD * 0.5 - rimBarT * 0.5), mats.bronzeBell);
  }
  for (const sx of [-1, 1] as const) {
    addBox(grp, geometries, rimBarT, rimH, rimOuterD - rimBarT * 2, sx * (rimOuterW * 0.5 - rimBarT * 0.5), rimY, 0, mats.bronzeBell);
  }

  // Subtle recessed decorative relief plates along outer front & back trough faces
  for (const sz of [-0.73, 0.73]) {
    for (const sx of [-0.95, 0, 0.95]) {
      addBox(grp, geometries, 0.72, 0.42, 0.05, sx, 1.08, sz, mats.darkTimber);
    }
  }
  // Curved upright side handles (`朝天耳`) flanking each end
  for (const side of [-1, 1] as const) {
    addBox(grp, geometries, 0.14, 0.72, 0.16, side * 1.92, 1.28, 0, mats.bronzeBell);
    addBox(grp, geometries, 0.34, 0.14, 0.16, side * 1.78, 1.0, 0, mats.bronzeBell);
    addBox(grp, geometries, 0.34, 0.14, 0.16, side * 1.78, 1.56, 0, mats.bronzeBell);
  }
  // Starter burning incense sticks planted deep inside the recessed ash bed
  for (const ix of [-0.55, 0, 0.55]) {
    const shaftGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.58, 6);
    geometries.push(shaftGeo);
    const shaft = new THREE.Mesh(shaftGeo, mats.darkTimber);
    shaft.position.set(ix, ashTopY + 0.27, 0);
    grp.add(shaft);
    const emberGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.07, 6);
    geometries.push(emberGeo);
    const ember = new THREE.Mesh(emberGeo, mats.incenseGlow);
    ember.position.set(ix, ashTopY + 0.59, 0);
    grp.add(ember);
  }

  // 4 slender corner canopy posts supporting a miniature curved bronze xieshan roof
  for (const px of [-1.52, 1.52]) {
    for (const pz of [-0.66, 0.66]) {
      const postGeo = new THREE.CylinderGeometry(0.075, 0.085, 1.25, 8);
      geometries.push(postGeo);
      const post = new THREE.Mesh(postGeo, mats.bronzeBell);
      post.position.set(px, 2.08, pz);
      grp.add(post);
    }
  }
  // Ornate miniature bronze cornice & canopy roof + peak finial
  addBox(grp, geometries, 3.6, 0.16, 1.82, 0, 2.72, 0, mats.bronzeBell);
  for (const zSide of [-1, 1] as const) {
    const rSlopeGeo = new THREE.BoxGeometry(3.85, 0.12, 1.24);
    geometries.push(rSlopeGeo);
    const rSlope = new THREE.Mesh(rSlopeGeo, mats.bronzeBell);
    rSlope.position.set(0, 3.04, zSide * 0.48);
    rSlope.rotation.x = zSide * 0.52;
    grp.add(rSlope);
  }
  addBox(grp, geometries, 3.1, 0.18, 0.18, 0, 3.36, 0, mats.bronzeBell);
  const spireGeo = new THREE.ConeGeometry(0.11, 0.44, 6);
  geometries.push(spireGeo);
  const spire = new THREE.Mesh(spireGeo, mats.gildedBronze);
  spire.position.set(0, 3.62, 0);
  grp.add(spire);
}

interface GrandOfferingTableMats {
  rosewoodSatinMat: THREE.Material;
  walnutRichMat: THREE.Material;
  darkLacquerMat: THREE.Material;
  goldLeafMat: THREE.Material;
  altarValanceMat: THREE.Material;
  bronzeAntiqueMat: THREE.Material;
  burnerInscribedMat: THREE.Material;
  ashMat: THREE.Material;
  grainGoldMat: THREE.Material;
  flameGlowMat: THREE.Material;
  candleRedMat: THREE.Material;
  leafDarkMat: THREE.Material;
  leafMidMat: THREE.Material;
  pearlWhiteMat: THREE.Material;
  blossomPinkMat: THREE.Material;
  silverPewterMat: THREE.Material;
  melonMat: THREE.Material;
  waterMat: THREE.Material;
  orangeMat: THREE.Material;
  peachMat: THREE.Material;
}

/**
 * Shared museum-grade rosewood upturned-scroll offering table (`红木翘头雕花供案`)
 * matching #05W 大文殊殿: brocade valance, lidded tripod bronze cauldron,
 * gilt-inscribed lacquer burner, twin candlesticks, twin flared Gu vases w/ lilies,
 * and four silver-pewter stemmed fruit platters.
 */
function addGrandRosewoodOfferingTable(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  stH: number,
  tZ: number,
  hallId: string,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
  tMats: GrandOfferingTableMats,
) {
  const {
    rosewoodSatinMat,
    walnutRichMat,
    darkLacquerMat,
    goldLeafMat,
    altarValanceMat,
    bronzeAntiqueMat,
    burnerInscribedMat,
    ashMat,
    grainGoldMat,
    flameGlowMat,
    candleRedMat,
    leafDarkMat,
    leafMidMat,
    pearlWhiteMat,
    blossomPinkMat,
    silverPewterMat,
    melonMat,
    waterMat,
    orangeMat,
    peachMat,
  } = tMats;

  addBox(parent, geometries, 6.6, 0.13, 1.62, 0, stH + 1.04, tZ, rosewoodSatinMat);
  // Upturned carved cloud-scroll end flanges (`翘头`)
  for (const side of [-1, 1] as const) {
    addBox(parent, geometries, 0.24, 0.18, 1.66, side * 3.38, stH + 1.15, tZ, rosewoodSatinMat);
    addBox(parent, geometries, 0.1, 0.12, 1.68, side * 3.48, stH + 1.21, tZ, goldLeafMat);
  }
  // Recessed cabinet base + sturdy corner legs + brass corner mounts
  addBox(parent, geometries, 6.08, 0.9, 1.38, 0, stH + 0.52, tZ, walnutRichMat);
  addBox(parent, geometries, 6.24, 0.1, 1.5, 0, stH + 0.05, tZ, darkLacquerMat);
  for (const lx of [-2.95, 2.95]) {
    for (const lz of [-0.66, 0.66]) {
      addBox(parent, geometries, 0.22, 0.96, 0.22, lx, stH + 0.48, tZ + lz, rosewoodSatinMat);
      addBox(parent, geometries, 0.25, 0.1, 0.25, lx, stH + 0.92, tZ + lz, goldLeafMat);
      addBox(parent, geometries, 0.25, 0.08, 0.25, lx, stH + 0.09, tZ + lz, goldLeafMat);
    }
  }
  // Embroidered crimson-gold brocade front valance (`案围`)
  const valPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.78), altarValanceMat);
  geometries.push(valPlane.geometry);
  valPlane.position.set(0, stH + 0.58, tZ + 0.7);
  parent.add(valPlane);
  colliders.push(
    localBoxToWorldCollider(`COL_${hallId}_ALTAR_TABLE`, anchor, rotYDeg, -3.4, 3.4, tZ - 0.85, tZ + 0.85, stH, stH + 1.4, "prop"),
  );

  // Center antique bronze lidded tripod cauldron (`双耳三足宝盖铜香炉`)
  const cauldronPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0.04), new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.33, 0.34), new THREE.Vector2(0.24, 0.44), new THREE.Vector2(0.29, 0.48),
    new THREE.Vector2(0.24, 0.50), new THREE.Vector2(0.18, 0.62), new THREE.Vector2(0.06, 0.68),
    new THREE.Vector2(0, 0.74),
  ];
  const cauldronGeo = new THREE.LatheGeometry(cauldronPts, 20);
  const earGeo = new THREE.TorusGeometry(0.1, 0.024, 8, 16);
  const legGeo = new THREE.CylinderGeometry(0.042, 0.03, 0.18, 8);
  geometries.push(cauldronGeo, earGeo, legGeo);
  const cauldron = new THREE.Mesh(cauldronGeo, bronzeAntiqueMat);
  cauldron.position.set(0, stH + 1.24, tZ - 0.24);
  parent.add(cauldron);
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, bronzeAntiqueMat);
    ear.position.set(side * 0.33, stH + 1.56, tZ - 0.24);
    parent.add(ear);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
    const leg = new THREE.Mesh(legGeo, bronzeAntiqueMat);
    leg.position.set(Math.cos(a) * 0.2, stH + 1.19, tZ - 0.24 + Math.sin(a) * 0.2);
    parent.add(leg);
  }

  // Foreground black-lacquer gilt-inscribed round incense burner + ash mound + 3 glowing incense sticks
  const fgBurnerGeo = new THREE.CylinderGeometry(0.27, 0.24, 0.34, 20);
  const fgBandGeo = new THREE.CylinderGeometry(0.274, 0.256, 0.16, 20, 1, true);
  const fgRimGeo = new THREE.TorusGeometry(0.26, 0.026, 8, 20);
  const ashGeo = new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const stickGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6);
  const emberGeo = new THREE.SphereGeometry(0.018, 6, 6);
  geometries.push(fgBurnerGeo, fgBandGeo, fgRimGeo, ashGeo, stickGeo, emberGeo);
  const fgBurner = new THREE.Mesh(fgBurnerGeo, darkLacquerMat);
  fgBurner.position.set(0, stH + 1.27, tZ + 0.36);
  const fgBand = new THREE.Mesh(fgBandGeo, burnerInscribedMat);
  fgBand.position.set(0, stH + 1.27, tZ + 0.36);
  const fgRim = new THREE.Mesh(fgRimGeo, goldLeafMat);
  fgRim.rotation.x = Math.PI * 0.5;
  fgRim.position.set(0, stH + 1.44, tZ + 0.36);
  const ash = new THREE.Mesh(ashGeo, ashMat);
  ash.position.set(0, stH + 1.38, tZ + 0.36);
  ash.scale.set(1, 0.4, 1);
  parent.add(fgBurner, fgBand, fgRim, ash);
  for (const sx of [-0.07, 0, 0.07]) {
    const stick = new THREE.Mesh(stickGeo, grainGoldMat);
    stick.position.set(sx, stH + 1.62, tZ + 0.36);
    stick.rotation.z = -sx * 0.8;
    const ember = new THREE.Mesh(emberGeo, flameGlowMat);
    ember.position.set(sx * 1.35, stH + 1.83, tZ + 0.36);
    parent.add(stick, ember);
  }

  // Twin tall lathe-turned bronze candlesticks (`高足铜烛台`) w/ crimson pillar candles & warm glowing flames
  const csPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(0.18, 0.1),
    new THREE.Vector2(0.06, 0.2), new THREE.Vector2(0.09, 0.36), new THREE.Vector2(0.045, 0.54),
    new THREE.Vector2(0.17, 0.72), new THREE.Vector2(0.14, 0.78), new THREE.Vector2(0.04, 0.78),
  ];
  const csGeo = new THREE.LatheGeometry(csPts, 16);
  const cStickGeo = new THREE.CylinderGeometry(0.042, 0.044, 0.34, 10);
  const cFlameGeo = new THREE.ConeGeometry(0.036, 0.12, 8);
  geometries.push(csGeo, cStickGeo, cFlameGeo);

  // Twin tall flared bronze Gu vases (`大铜觚花瓶`) w/ curved arching palm/iris blades & multi-petal lotus/lily blooms!
  const vasePts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.15, 0.22),
    new THREE.Vector2(0.22, 0.44), new THREE.Vector2(0.14, 0.68), new THREE.Vector2(0.18, 0.9),
    new THREE.Vector2(0.32, 1.18), new THREE.Vector2(0.28, 1.18),
  ];
  const vaseGeo = new THREE.LatheGeometry(vasePts, 20);
  const irisLeafShape = new THREE.Shape();
  irisLeafShape.moveTo(-0.045, 0);
  irisLeafShape.quadraticCurveTo(-0.085, 0.46, 0, 0.96);
  irisLeafShape.quadraticCurveTo(0.085, 0.46, 0.045, 0);
  irisLeafShape.closePath();
  const irisLeafGeo = new THREE.ExtrudeGeometry(irisLeafShape, { depth: 0.015, bevelEnabled: false });
  const lilyPetalGeo = new THREE.SphereGeometry(0.068, 8, 6);
  const lilyCoreGeo = new THREE.SphereGeometry(0.032, 6, 6);
  geometries.push(vaseGeo, irisLeafGeo, lilyPetalGeo, lilyCoreGeo);

  const addLayeredBlossom = (bx: number, by: number, bz: number, mat: THREE.Material) => {
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const pet = new THREE.Mesh(lilyPetalGeo, mat);
      pet.scale.set(0.65, 1.35, 0.28);
      pet.position.set(bx + Math.cos(a) * 0.065, by + Math.sin(a) * 0.055, bz);
      pet.rotation.z = a - Math.PI * 0.5;
      parent.add(pet);
    }
    const core = new THREE.Mesh(lilyCoreGeo, grainGoldMat);
    core.position.set(bx, by, bz + 0.02);
    parent.add(core);
  };

  for (const side of [-1, 1] as const) {
    const cx = side * 0.92;
    const cs = new THREE.Mesh(csGeo, bronzeAntiqueMat);
    cs.position.set(cx, stH + 1.1, tZ - 0.16);
    const candle = new THREE.Mesh(cStickGeo, candleRedMat);
    candle.position.set(cx, stH + 2.02, tZ - 0.16);
    const flame = new THREE.Mesh(cFlameGeo, flameGlowMat);
    flame.position.set(cx, stH + 2.26, tZ - 0.16);
    parent.add(cs, candle, flame);

    const vx = side * 2.42;
    addBox(parent, geometries, 0.44, 0.08, 0.44, vx, stH + 1.14, tZ - 0.18, darkLacquerMat);
    const vase = new THREE.Mesh(vaseGeo, bronzeAntiqueMat);
    vase.position.set(vx, stH + 1.18, tZ - 0.18);
    parent.add(vase);
    for (let f = 0; f < 9; f++) {
      const fanAng = (f - 4) * 0.22;
      const leaf = new THREE.Mesh(irisLeafGeo, f % 2 === 0 ? leafDarkMat : leafMidMat);
      leaf.position.set(vx + (f - 4) * 0.025, stH + 2.3, tZ - 0.18 + (f % 2 === 0 ? 0.03 : -0.03));
      leaf.rotation.set((f % 2 === 0 ? 0.14 : -0.14), (f - 4) * 0.12, fanAng);
      leaf.scale.set(1, 0.86 + (4 - Math.abs(f - 4)) * 0.07, 1);
      parent.add(leaf);
    }
    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vx, stH + 2.32, tZ - 0.18),
      new THREE.Vector3(vx + side * 0.08, stH + 3.05, tZ - 0.14),
      new THREE.Vector3(vx + side * 0.28, stH + 3.44, tZ - 0.08),
    ]);
    const plumeGeo = new THREE.TubeGeometry(plumeCurve, 12, 0.026, 6, false);
    geometries.push(plumeGeo);
    parent.add(new THREE.Mesh(plumeGeo, grainGoldMat));
    for (const [bx, by, mat] of [
      [-0.18, 2.74, pearlWhiteMat], [0.16, 2.94, blossomPinkMat], [-0.04, 3.16, pearlWhiteMat],
      [0.1, 2.6, blossomPinkMat], [-0.02, 2.86, pearlWhiteMat],
    ] as Array<[number, number, THREE.Material]>) {
      addLayeredBlossom(vx + bx, stH + by, tZ - 0.08, mat);
    }
  }

  // Four silver-pewter lathe-turned stemmed fruit bowls (`高足银铜供果盘`: 哈密瓜 / 橘子山 / 寿桃山 / 西瓜)
  const bowlPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.06, 0.1),
    new THREE.Vector2(0.055, 0.22), new THREE.Vector2(0.28, 0.30), new THREE.Vector2(0.24, 0.32),
    new THREE.Vector2(0, 0.26),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlPts, 18);
  const fruitSmallGeo = new THREE.SphereGeometry(0.046, 10, 8);
  const fruitBigGeo = new THREE.SphereGeometry(0.105, 14, 12);
  geometries.push(bowlGeo, fruitSmallGeo, fruitBigGeo);
  const bowlSpecs: Array<[number, "melon" | "orange" | "peach" | "watermelon"]> = [
    [-2.02, "melon"], [-1.02, "orange"], [1.02, "peach"], [2.02, "watermelon"],
  ];
  for (const [bx, kind] of bowlSpecs) {
    const bz = tZ + 0.36;
    const bowl = new THREE.Mesh(bowlGeo, silverPewterMat);
    bowl.position.set(bx, stH + 1.1, bz);
    parent.add(bowl);
    if (kind === "melon" || kind === "watermelon") {
      const mMesh = new THREE.Mesh(fruitBigGeo, kind === "melon" ? melonMat : waterMat);
      mMesh.position.set(bx, stH + 1.51, bz);
      if (kind === "watermelon") mMesh.scale.set(0.95, 1.08, 0.95);
      parent.add(mMesh);
    } else {
      const fm = kind === "orange" ? orangeMat : peachMat;
      const pyramid: Array<[number, number, number]> = [
        [-0.1, 0, -0.06], [0.1, 0, -0.06], [0, 0, 0.1], [0.09, 0, 0.08], [-0.09, 0, 0.08],
        [-0.06, 0.1, 0.02], [0.06, 0.1, 0.02], [0, 0.1, -0.06], [0, 0.2, 0],
      ];
      for (const [fx, fy, fz] of pyramid) {
        const fr = new THREE.Mesh(fruitSmallGeo, fm);
        fr.position.set(bx + fx, stH + 1.44 + fy, bz + fz);
        parent.add(fr);
      }
    }
  }
}

/**
 * Rebuilds #04 观音殿 interior faithfully matching the attached reference photo:
 * - Warm glossy cream-beige stone floor
 * - 4 colossal deep-mahogany columns with tall embossed gold brass base collars
 * - Central golden concentric Thousand-Buddha dome caisson flanked by twin blue-sky cloud murals
 * - Cream-plaster & dark-red timber grid interior walls with twin flanking sanctuary doors
 * - Glowing square golden shrine backing, giant circular radiant flame-and-pearl halo mandorla
 * - Carved white-marble Sumeru altar table + #05W-style grand rosewood upturned-scroll offering table, twin attendants, colorful offerings
 * - Left vermilion floor drum & right drum frame / bronze singing bowl (`大磬`)
 * - Neat foreground rows of kneeling cushions leaving center walk lane completely open
 */
function addGuanyinInteriorPhotoRebuild(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
  disposeFns?: Array<() => void>,
) {
  const ceilY = stH + wallH - 0.12;
  const altarZ = -bd * 0.24; // -4.32m (aligns with world X=73.6 Guanyin collider probe!)
  const walnutMat = mats.cofferedWoodCeiling ?? mats.darkTimber;
  const lacquerMat = mats.cinnabarWood;
  const goldMat = mats.gildedBronze;
  const creamFloor = mats.guanyinCreamFloor;

  // 1. Burnished warm cream-limestone sanctuary floor + solemn crimson-gold brocade axial carpet runner (clean >=26mm vertical clearance, zero Z-fighting!)
  addBox(parent, geometries, bw - 0.52, 0.036, bd - 0.52, 0, stH + 0.018, 0, creamFloor, false, true);
  // Subtle recessed dark-bronze border inlay framing the sanctuary floor (bottom = stH + 0.046, top = stH + 0.068)
  for (const side of [-1, 1] as const) {
    addBox(parent, geometries, 0.18, 0.022, bd - 1.6, side * (bw * 0.5 - 1.15), stH + 0.057, 0, mats.darkTimber);
    addBox(parent, geometries, bw - 2.1, 0.022, 0.18, 0, stH + 0.057, side * (bd * 0.5 - 1.15), mats.darkTimber);
  }
  // Imperial burgundy-gold axial carpet runner from doorway straight to grand offering table (top = stH + 0.074; gilt trim top = stH + 0.088)
  const carpetStartZ = altarZ + 2.65 + 0.82;
  const carpetLen = bd * 0.5 - carpetStartZ - 0.4;
  const carpetCZ = carpetStartZ + carpetLen * 0.5;
  addBox(parent, geometries, 4.15, 0.024, carpetLen, 0, stH + 0.062, carpetCZ, mats.sutraRedBrick, false, true);
  for (const sx of [-1.96, 1.96]) {
    addBox(parent, geometries, 0.14, 0.026, carpetLen, sx, stH + 0.075, carpetCZ, goldMat);
  }
  addBox(parent, geometries, 3.6, 0.026, 0.14, 0, stH + 0.075, carpetStartZ + 0.07, goldMat);
  addBox(parent, geometries, 3.6, 0.026, 0.14, 0, stH + 0.075, bd * 0.5 - 0.48, goldMat);

  // 2. Floor-to-ceiling satin walnut wainscot paneling + cobalt-and-gold framed mural bays + hanging silk banners
  const nz = -bd * 0.5 + 0.34;
  for (const side of [-1, 1] as const) {
    const wx = side * (bw * 0.5 - 0.34);
    // Continuous carved stone baseboard & dark-walnut dado + lower wainscot backing
    addBox(parent, geometries, 0.12, 0.46, bd - 0.72, wx, stH + 0.23, 0, mats.darkTimber);
    addBox(parent, geometries, 0.1, wallH - 0.2, bd - 0.72, side * (bw * 0.5 - 0.28), stH + wallH * 0.5, 0, walnutMat);
    addBox(parent, geometries, 0.14, 1.18, bd - 0.72, wx, stH + 1.05, 0, mats.darkTimber);
    addBox(parent, geometries, 0.16, 0.1, bd - 0.72, wx, stH + 1.66, 0, goldMat);
    addBox(parent, geometries, 0.16, 0.42, bd - 0.72, wx, stH + wallH - 0.42, 0, lacquerMat);
    addBox(parent, geometries, 0.18, 0.08, bd - 0.72, wx, stH + wallH - 0.66, 0, goldMat);
    // Vertical walnut pilasters & cobalt-and-gold framed Guanyin lotus panels
    for (const rz of [-6.0, -2.0, 2.0, 6.0]) {
      addBox(parent, geometries, 0.2, wallH - 0.16, 0.3, wx, stH + wallH * 0.5, rz, lacquerMat);
      addBox(parent, geometries, 0.22, 0.12, 0.34, wx, stH + 1.68, rz, goldMat);
    }
    // Guanyin sutra calligraphy plaques (`普门品` / `大悲心陀罗尼偈` / `心经` / `观音灵感偈`) framed in gold along both side walls!
    const guanyinSutras: Array<{ title: string; lines: string[]; bg: string }> = [
      {
        title: "妙法莲华经·普门品",
        lines: ["若有无量百千万亿众生", "受诸苦恼闻观世音菩萨", "一心称名即时观其音声", "皆得解脱慈悲护一切"],
        bg: "#16243d",
      },
      {
        title: "般若波罗蜜多心经",
        lines: ["观自在菩萨行深般若时", "照见五蕴皆空度一切苦", "色即是空空即是色无碍", "远离颠倒梦想究竟涅槃"],
        bg: "#2b1615",
      },
      {
        title: "大悲心陀罗尼偈",
        lines: ["千手千眼无碍大悲心", "寻声救苦度尽诸有情", "南无大慈大悲观世音", "甘露遍洒清凉润十方"],
        bg: "#16243d",
      },
      {
        title: "观音菩萨灵感偈",
        lines: ["瓶中甘露常遍洒十方", "手内杨枝不计秋与春", "千处祈求千处皆相应", "苦海常作慈航度人舟"],
        bg: "#2b1615",
      },
    ];
    for (let mi = 0; mi < 3; mi++) {
      const mz = [-4.0, 0.0, 4.0][mi];
      addBox(parent, geometries, 0.08, 3.05, 2.95, side * (bw * 0.5 - 0.42), stH + 3.55, mz, goldMat);
      addBox(parent, geometries, 0.1, 2.75, 2.65, side * (bw * 0.5 - 0.44), stH + 3.55, mz, mats.guanyinCobaltBlue);
      if (mi === 1) {
        addBox(parent, geometries, 0.12, 1.85, 1.85, side * (bw * 0.5 - 0.46), stH + 3.55, mz, mats.guanyinSkyMural);
        const mGeo = new THREE.TorusGeometry(0.46, 0.045, 8, 20);
        geometries.push(mGeo);
        const med = new THREE.Mesh(mGeo, goldMat);
        med.rotation.y = Math.PI * 0.5;
        med.position.set(side * (bw * 0.5 - 0.52), stH + 3.55, mz);
        parent.add(med);
      } else {
        const sIdx = (side < 0 ? 0 : 2) + (mi === 0 ? 0 : 1);
        const spec = guanyinSutras[sIdx];
        const sMat = createHallSutraPlaqueMaterial(spec.title, spec.lines, spec.bg);
        const pGeo = new THREE.PlaneGeometry(2.42, 1.82);
        geometries.push(pGeo);
        const pMesh = new THREE.Mesh(pGeo, sMat);
        pMesh.position.set(side * (bw * 0.5 - 0.51), stH + 3.55, mz);
        pMesh.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        parent.add(pMesh);
      }
    }
    // Tall solemn hanging crimson-and-gold brocade banners (`宝幢`) flanking nave columns
    for (const bz of [-1.2, 1.8]) {
      const bx = side * 4.9;
      addBox(parent, geometries, 0.08, 0.1, 0.88, bx, ceilY - 0.65, bz, goldMat);
      addBox(parent, geometries, 0.06, 3.4, 0.72, bx, ceilY - 2.38, bz, mats.sutraRedBrick);
      addBox(parent, geometries, 0.075, 3.0, 0.52, bx, ceilY - 2.38, bz, mats.guanyinYellowDrape);
      addBox(parent, geometries, 0.08, 0.16, 0.78, bx, ceilY - 4.12, bz, goldMat);
    }
  }
  // North rear sanctuary wall: full dark-walnut paneling, gilded frieze & carved side doors
  addBox(parent, geometries, bw - 0.68, wallH - 0.18, 0.12, 0, stH + wallH * 0.5, nz - 0.06, walnutMat);
  addBox(parent, geometries, bw - 0.68, 0.48, 0.16, 0, stH + 0.24, nz, mats.darkTimber);
  addBox(parent, geometries, bw - 0.68, 0.1, 0.2, 0, stH + 1.66, nz, goldMat);
  addBox(parent, geometries, bw - 0.68, 0.44, 0.2, 0, stH + wallH - 0.42, nz, lacquerMat);
  addBox(parent, geometries, bw - 0.68, 0.09, 0.22, 0, stH + wallH - 0.66, nz, goldMat);
  for (const rx of [-12.0, -6.0, 6.0, 12.0]) {
    addBox(parent, geometries, 0.3, wallH - 0.14, 0.22, rx, stH + wallH * 0.5, nz, lacquerMat);
  }
  for (const side of [-1, 1] as const) {
    addBox(parent, geometries, 3.2, 4.3, 0.24, side * 9.6, stH + 2.15, nz + 0.08, mats.darkTimber);
    addBox(parent, geometries, 3.48, 0.18, 0.28, side * 9.6, stH + 4.32, nz + 0.1, goldMat);
    addBox(parent, geometries, 2.7, 3.8, 0.28, side * 9.6, stH + 2.05, nz + 0.09, mats.sutraRedBrick);
  }

  // 3. 4 Colossal deep-mahogany interior columns with sculpted marble plinths & embossed gold brass collars
  const colPositions: Array<[number, number]> = [
    [-5.8, 3.4], [5.8, 3.4],
    [-5.8, -4.4], [5.8, -4.4],
  ];
  const shaftGeo = new THREE.CylinderGeometry(0.42, 0.46, wallH - 0.1, 16);
  const basePlinthGeo = new THREE.CylinderGeometry(0.62, 0.66, 0.24, 16);
  const baseCollarGeo = new THREE.CylinderGeometry(0.51, 0.55, 0.92, 16);
  const topCollarGeo = new THREE.CylinderGeometry(0.48, 0.45, 0.32, 16);
  geometries.push(shaftGeo, basePlinthGeo, baseCollarGeo, topCollarGeo);
  for (const [cx, cz] of colPositions) {
    const shaft = new THREE.Mesh(shaftGeo, lacquerMat);
    shaft.position.set(cx, stH + wallH * 0.5, cz);
    const bp = new THREE.Mesh(basePlinthGeo, mats.whiteMarble);
    bp.position.set(cx, stH + 0.12, cz);
    const baseC = new THREE.Mesh(baseCollarGeo, goldMat);
    baseC.position.set(cx, stH + 0.7, cz);
    const topC = new THREE.Mesh(topCollarGeo, goldMat);
    topC.position.set(cx, stH + wallH - 0.48, cz);
    parent.add(shaft, bp, baseC, topC);
    colliders.push(
      localBoxToWorldCollider(`COL_#04_HERO_COL_${cx}_${cz}`, anchor, rotYDeg, cx - 0.56, cx + 0.56, cz - 0.56, cz + 0.56, stH, stH + wallH, "pillar"),
    );
  }

  // 4. Grand ceiling: sealed dark-timber cap, gold-trimmed tie-beams, multi-tier golden Thousand-Buddha lotus caisson & framed sky murals
  addBox(parent, geometries, bw - 0.4, 0.22, bd - 0.4, 0, ceilY + 0.95, 0, mats.darkTimber);
  addBox(parent, geometries, bw - 0.6, 0.18, bd - 0.6, 0, ceilY + 0.08, 0, walnutMat);
  for (const sx of [-4.4, 4.4, -10.8, 10.8]) {
    addBox(parent, geometries, 0.48, 0.44, bd - 0.8, sx, ceilY - 0.14, 0, lacquerMat);
    addBox(parent, geometries, 0.54, 0.08, bd - 0.8, sx, ceilY - 0.37, 0, goldMat);
  }
  for (const sz of [-5.2, 0.2, 5.2]) {
    addBox(parent, geometries, bw - 0.8, 0.38, 0.4, 0, ceilY - 0.14, sz, lacquerMat);
    addBox(parent, geometries, bw - 0.8, 0.07, 0.46, 0, ceilY - 0.35, sz, goldMat);
  }
  // Stepped octagonal gilded lotus caisson (`八角鎏金同心藻井穹顶`) + glowing central lotus jewel
  const domeDiscGeo = new THREE.CylinderGeometry(3.45, 3.68, 0.16, 28);
  const domeRimGeo = new THREE.TorusGeometry(3.64, 0.22, 10, 28);
  const domeMidGeo = new THREE.TorusGeometry(2.35, 0.13, 8, 24);
  const domeJewelGeo = new THREE.SphereGeometry(0.32, 14, 10);
  geometries.push(domeDiscGeo, domeRimGeo, domeMidGeo, domeJewelGeo);
  const domeDisc = new THREE.Mesh(domeDiscGeo, mats.guanyinGoldDome);
  domeDisc.position.set(0, ceilY - 0.06, 0.6);
  const domeRim = new THREE.Mesh(domeRimGeo, goldMat);
  domeRim.rotation.x = Math.PI * 0.5;
  domeRim.position.set(0, ceilY - 0.2, 0.6);
  const domeMid = new THREE.Mesh(domeMidGeo, mats.crystalChandelierGlow);
  domeMid.rotation.x = Math.PI * 0.5;
  domeMid.position.set(0, ceilY - 0.26, 0.6);
  const domeJewel = new THREE.Mesh(domeJewelGeo, mats.crystalChandelierGlow);
  domeJewel.position.set(0, ceilY - 0.32, 0.6);
  parent.add(domeDisc, domeRim, domeMid, domeJewel);

  // Twin flanking blue-sky cloud mural panels with ornate double gold rings
  const skyPanelGeo = new THREE.CylinderGeometry(2.85, 2.85, 0.12, 24);
  const skyTrimGeo = new THREE.TorusGeometry(2.88, 0.18, 8, 24);
  geometries.push(skyPanelGeo, skyTrimGeo);
  for (const side of [-1, 1] as const) {
    const skyDisc = new THREE.Mesh(skyPanelGeo, mats.guanyinSkyMural);
    skyDisc.scale.set(1.0, 1.0, 1.45);
    skyDisc.position.set(side * 7.6, ceilY - 0.04, 0.6);
    const skyRim = new THREE.Mesh(skyTrimGeo, goldMat);
    skyRim.rotation.x = Math.PI * 0.5;
    skyRim.scale.set(1.0, 1.45, 1.0);
    skyRim.position.set(side * 7.6, ceilY - 0.16, 0.6);
    parent.add(skyDisc, skyRim);
  }

  // Hanging warm palace lanterns flanking the axial walkway
  for (const side of [-1, 1] as const) {
    for (const lz of [1.8, 5.2]) {
      const lx = side * 3.85;
      addBox(parent, geometries, 0.04, 1.35, 0.04, lx, ceilY - 0.72, lz, mats.darkTimber);
      addBox(parent, geometries, 0.56, 0.09, 0.56, lx, ceilY - 1.4, lz, lacquerMat);
      addBox(parent, geometries, 0.44, 0.54, 0.44, lx, ceilY - 1.72, lz, mats.crystalChandelierGlow);
      addBox(parent, geometries, 0.52, 0.08, 0.52, lx, ceilY - 2.02, lz, goldMat);
    }
  }

  // 5. Carved rosewood-and-gold shrine arch (`观音宝龛`) + radiant layered lotus-flame halo mandorla
  const backZ = altarZ - 1.55;
  addBox(parent, geometries, 8.8, 8.9, 0.34, 0, stH + 4.45, backZ - 0.06, mats.darkTimber);
  addBox(parent, geometries, 8.2, 8.4, 0.28, 0, stH + 4.2, backZ, mats.goldRoofImperial);
  addBox(parent, geometries, 7.5, 7.7, 0.34, 0, stH + 4.2, backZ + 0.05, mats.guanyinCobaltBlue);
  // Carved horizontal gilded shrine cornice crowning the Bodhisattva niche
  addBox(parent, geometries, 9.5, 0.46, 0.95, 0, stH + 8.78, backZ + 0.22, lacquerMat);
  addBox(parent, geometries, 9.75, 0.14, 1.05, 0, stH + 9.06, backZ + 0.24, goldMat);
  for (const sx of [-4.25, 4.25]) {
    const spGeo = new THREE.CylinderGeometry(0.32, 0.35, 8.7, 14);
    geometries.push(spGeo);
    const sp = new THREE.Mesh(spGeo, lacquerMat);
    sp.position.set(sx, stH + 4.35, backZ + 0.3);
    parent.add(sp);
    addBox(parent, geometries, 0.84, 0.26, 0.84, sx, stH + 0.13, backZ + 0.3, mats.whiteMarble);
    const cBand = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14), goldMat);
    geometries.push(cBand.geometry);
    cBand.position.set(sx, stH + 7.9, backZ + 0.3);
    parent.add(cBand);
  }
  const haloCenterY = stH + 5.15;
  const haloZ = backZ + 0.32;
  const outerRingGeo = new THREE.TorusGeometry(2.85, 0.26, 10, 32);
  const innerDiscGeo = new THREE.CircleGeometry(2.74, 32);
  const midRingGeo = new THREE.TorusGeometry(2.05, 0.12, 8, 28);
  geometries.push(outerRingGeo, innerDiscGeo, midRingGeo);
  const outerRing = new THREE.Mesh(outerRingGeo, goldMat);
  outerRing.position.set(0, haloCenterY, haloZ);
  const innerDisc = new THREE.Mesh(innerDiscGeo, mats.goldRoofImperial);
  innerDisc.position.set(0, haloCenterY, haloZ - 0.05);
  const midRing = new THREE.Mesh(midRingGeo, goldMat);
  midRing.position.set(0, haloCenterY, haloZ + 0.06);
  parent.add(outerRing, innerDisc, midRing);
  const bulbGeo = new THREE.SphereGeometry(0.13, 10, 8);
  geometries.push(bulbGeo);
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    const bOut = new THREE.Mesh(bulbGeo, mats.crystalChandelierGlow);
    bOut.position.set(Math.cos(ang) * 2.45, haloCenterY + Math.sin(ang) * 2.45, haloZ + 0.14);
    parent.add(bOut);
  }
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const bIn = new THREE.Mesh(bulbGeo, mats.crystalChandelierGlow);
    bIn.position.set(Math.cos(ang) * 1.68, haloCenterY + Math.sin(ang) * 1.68, haloZ + 0.14);
    bIn.scale.setScalar(0.85);
    parent.add(bIn);
  }
  const flameGeo = new THREE.ConeGeometry(0.2, 0.56, 4);
  geometries.push(flameGeo);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const fl = new THREE.Mesh(flameGeo, goldMat);
    fl.position.set(Math.cos(ang) * 3.24, haloCenterY + Math.sin(ang) * 3.24, haloZ - 0.02);
    fl.rotation.z = ang - Math.PI * 0.5;
    parent.add(fl);
  }

  // 6. Solemn carved white-marble & rosewood Sumeru altar + brocade valance + refined Five Offerings (`五供`)
  addBox(parent, geometries, 9.1, 0.2, 2.48, 0, stH + 0.1, altarZ + 0.1, mats.graniteFlagstone);
  addBox(parent, geometries, 8.8, 1.18, 2.22, 0, stH + 0.59, altarZ + 0.1, mats.whiteMarble, true, true);
  addBox(parent, geometries, 9.24, 0.16, 2.56, 0, stH + 1.24, altarZ + 0.1, mats.whiteMarble);
  // Subtle recessed gilded band framing marble altar front
  addBox(parent, geometries, 8.3, 0.12, 0.08, 0, stH + 0.96, altarZ + 1.23, goldMat);
  // Grand Rosewood Upturned-Scroll Offering Table (`红木翘头雕花供案`) matching #05W 大文殊殿!
  const localTableMats: THREE.Material[] = [];
  const localTableTexs: THREE.Texture[] = [];
  const trackTMat = <T extends THREE.Material>(m: T): T => {
    localTableMats.push(m);
    return m;
  };
  const makeTTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture | null => {
    if (typeof document === "undefined") return null;
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    if (ctx) draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    localTableTexs.push(tex);
    return tex;
  };
  const valanceTex04 = makeTTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#7a1218";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e5b851";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#d9a23d";
    ctx.fillRect(0, h - 12, w, 12);
    ctx.strokeStyle = "#f2cd6d";
    ctx.lineWidth = 3;
    for (let cx = 64; cx < w; cx += 96) {
      ctx.beginPath(); ctx.arc(cx, h * 0.46, 26, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, h * 0.46, 12, 0, Math.PI * 2); ctx.stroke();
    }
  });
  const burnerTex04 = makeTTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#171311";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d8ad4c";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(w, 18); ctx.moveTo(0, h - 18); ctx.lineTo(w, h - 18); ctx.stroke();
    ctx.fillStyle = "#f0c966";
    ctx.font = "bold 44px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("南 无 大 悲 观 音", w * 0.5, h * 0.52);
  });
  const melonTex04 = makeTTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#c9d4b2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(155, 148, 118, 0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath(); ctx.moveTo(i * 18, 0); ctx.lineTo(i * 18 - 40, h); ctx.moveTo(i * 18, 0); ctx.lineTo(i * 18 + 40, h); ctx.stroke();
    }
  });
  const peachTex04 = makeTTex(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#e55d7c");
    g.addColorStop(0.55, "#f29ba9");
    g.addColorStop(1, "#f7e0cb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const waterTex04 = makeTTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#2d6840";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#9bc18e";
    ctx.lineWidth = 9;
    for (let x = 12; x < w; x += 28) {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const dx = Math.sin(y * 0.14 + x * 0.2) * 3;
        if (y === 0) ctx.moveTo(x + dx, y);
        else ctx.lineTo(x + dx, y);
      }
      ctx.stroke();
    }
  });
  addGrandRosewoodOfferingTable(parent, geometries, stH, altarZ + 2.65, "#04", anchor, rotYDeg, colliders, {
    rosewoodSatinMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x5e2714, roughness: 0.34, metalness: 0.08 })),
    walnutRichMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.54, metalness: 0.04 })),
    darkLacquerMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.26, metalness: 0.18 })),
    goldLeafMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.92 })),
    altarValanceMat: trackTMat(new THREE.MeshStandardMaterial({ ...(valanceTex04 ? { map: valanceTex04 } : { color: 0x7a1218 }), roughness: 0.72, metalness: 0.14 })),
    bronzeAntiqueMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.36, metalness: 0.84 })),
    burnerInscribedMat: trackTMat(new THREE.MeshStandardMaterial({ ...(burnerTex04 ? { map: burnerTex04 } : { color: 0x171311 }), roughness: 0.3, metalness: 0.55 })),
    ashMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xbfb8ae, roughness: 0.95 })),
    grainGoldMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xcfa54e, roughness: 0.68 })),
    flameGlowMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xfff2a8, emissive: 0xff8c1a, emissiveIntensity: 1.45, roughness: 0.2 })),
    candleRedMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x9f181c, roughness: 0.42 })),
    leafDarkMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x1d5228, roughness: 0.56 })),
    leafMidMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0x2f7438, roughness: 0.52 })),
    pearlWhiteMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xf8eff2, roughness: 0.52 })),
    blossomPinkMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xea86ab, roughness: 0.5 })),
    silverPewterMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xa6a8ab, roughness: 0.28, metalness: 0.88 })),
    melonMat: trackTMat(new THREE.MeshStandardMaterial({ ...(melonTex04 ? { map: melonTex04 } : { color: 0xc9d4b2 }), roughness: 0.68 })),
    waterMat: trackTMat(new THREE.MeshStandardMaterial({ ...(waterTex04 ? { map: waterTex04 } : { color: 0x2d6840 }), roughness: 0.45 })),
    orangeMat: trackTMat(new THREE.MeshStandardMaterial({ color: 0xed9116, roughness: 0.48 })),
    peachMat: trackTMat(new THREE.MeshStandardMaterial({ ...(peachTex04 ? { map: peachTex04 } : { color: 0xef8d9b }), roughness: 0.54 })),
  });
  if (disposeFns) {
    disposeFns.push(() => {
      localTableMats.forEach((m) => m.dispose());
      localTableTexs.forEach((t) => t.dispose());
    });
  }
  const budGeo = new THREE.SphereGeometry(0.1, 8, 8);
  geometries.push(budGeo);
  for (const side of [-1, 1] as const) {
    // Sculpted flanking fruit offerings on marble pedestals along main ledge
    addBox(parent, geometries, 0.54, 0.09, 0.54, side * 3.55, stH + 1.36, altarZ + 0.78, mats.whiteMarble);
    for (const [ox, oz] of [[-0.1, 0], [0.1, 0], [0, 0.1]]) {
      const fr = new THREE.Mesh(budGeo, mats.saffronAltarDrape);
      fr.scale.setScalar(0.88);
      fr.position.set(side * 3.55 + ox, stH + 1.48, altarZ + 0.78 + oz);
      parent.add(fr);
    }

    // Twin standing palace floor lanterns (`立式鎏金宫灯`) flanking the altar
    const fx = side * 5.2;
    const fz = altarZ + 1.3;
    addBox(parent, geometries, 0.58, 0.26, 0.58, fx, stH + 0.13, fz, mats.darkTimber);
    addBox(parent, geometries, 0.14, 2.05, 0.14, fx, stH + 1.28, fz, mats.darkTimber);
    addBox(parent, geometries, 0.52, 0.12, 0.52, fx, stH + 2.34, fz, goldMat);
    addBox(parent, geometries, 0.42, 0.58, 0.42, fx, stH + 2.68, fz, mats.crystalChandelierGlow);
    addBox(parent, geometries, 0.56, 0.14, 0.56, fx, stH + 3.02, fz, goldMat);

    // Refined sculpted flanking Bodhisattva attendants (`善财童子` & `龙女`) with lotus pedestals & halos!
    const ax = side * 2.55;
    const attBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.22, 14), goldMat);
    const attRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.55, 14), goldMat);
    const attHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), goldMat);
    const attHalo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 8, 18), mats.goldRoofImperial);
    geometries.push(attBase.geometry, attRobe.geometry, attHead.geometry, attHalo.geometry);
    attBase.position.set(ax, stH + 1.43, altarZ + 0.08);
    attRobe.position.set(ax, stH + 2.32, altarZ + 0.08);
    attHead.position.set(ax, stH + 3.26, altarZ + 0.08);
    attHalo.position.set(ax, stH + 3.28, altarZ - 0.14);
    parent.add(attBase, attRobe, attHead, attHalo);
  }
  colliders.push(
    localBoxToWorldCollider("COL_#04_ALTAR", anchor, rotYDeg, -4.55, 4.55, altarZ - 1.15, altarZ + 1.38, stH, stH + 2.4, "altar"),
  );

  // 7. Refined crimson tack-studded ceremonial barrel floor drum (`朱漆法鼓`) & gilded singing bowl (`大磬`)
  const dxL = -7.8;
  const dzL = -3.8;
  addBox(parent, geometries, 1.48, 0.14, 1.05, dxL, stH + 0.07, dzL, mats.whiteMarble);
  addBox(parent, geometries, 1.28, 0.96, 0.82, dxL, stH + 0.58, dzL, mats.darkTimber);
  const fDrumProf = [
    new THREE.Vector2(0.0, -0.38),
    new THREE.Vector2(0.62, -0.38),
    new THREE.Vector2(0.76, -0.18),
    new THREE.Vector2(0.8, 0.0),
    new THREE.Vector2(0.76, 0.18),
    new THREE.Vector2(0.62, 0.38),
    new THREE.Vector2(0.0, 0.38),
  ];
  const fDrumGeo = new THREE.LatheGeometry(fDrumProf, 24);
  const fDrumFaceGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.04, 24);
  geometries.push(fDrumGeo, fDrumFaceGeo);
  const lDrum = new THREE.Mesh(fDrumGeo, mats.redLacquerLion);
  lDrum.rotation.z = Math.PI * 0.5;
  lDrum.position.set(dxL, stH + 1.66, dzL);
  parent.add(lDrum);
  for (const sx of [-0.38, 0.38]) {
    const face = new THREE.Mesh(fDrumFaceGeo, mats.wallInteriorWarm);
    face.rotation.z = Math.PI * 0.5;
    face.position.set(dxL + sx, stH + 1.66, dzL);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.032, 8, 22), goldMat);
    geometries.push(hoop.geometry);
    hoop.rotation.y = Math.PI * 0.5;
    hoop.position.set(dxL + sx * 0.94, stH + 1.66, dzL);
    parent.add(face, hoop);
  }

  // Right bronze singing bowl (`大磬`) on sculpted red-gold lotus plinth
  addBox(parent, geometries, 1.08, 0.14, 1.08, 7.6, stH + 0.07, -2.6, mats.whiteMarble);
  addBox(parent, geometries, 0.92, 0.56, 0.92, 7.6, stH + 0.42, -2.6, lacquerMat);
  addBox(parent, geometries, 0.98, 0.07, 0.98, 7.6, stH + 0.72, -2.6, goldMat);
  const qingGeo = new THREE.CylinderGeometry(0.46, 0.32, 0.56, 20);
  const qingRim = new THREE.TorusGeometry(0.46, 0.03, 8, 22);
  geometries.push(qingGeo, qingRim);
  const qing = new THREE.Mesh(qingGeo, mats.bronzeBell);
  qing.position.set(7.6, stH + 1.02, -2.6);
  const qRim = new THREE.Mesh(qingRim, goldMat);
  qRim.rotation.x = Math.PI * 0.5;
  qRim.position.set(7.6, stH + 1.3, -2.6);
  parent.add(qing, qRim);

  // 8. Neat foreground & side rows of silk kneeling cushions leaving central brocade aisle completely clear!
  const cushions: Array<[number, number]> = [];
  for (const rz of [2.6, 4.4, 6.1]) {
    for (const rx of [-9.4, -7.8, -6.2, -3.2, 3.2, 6.2, 7.8, 9.4]) {
      cushions.push([rx, rz]);
    }
  }
  addPrayerCushions(parent, geometries, cushions, stH + 0.036, mats);

  // 9. Warm interior illumination handled by glowing lantern meshes + scene dynamic sanctuary PointLight
}

/**
 * Slender carved white-marble dragon-pillar courtyard lantern (`汉白玉蟠龙石灯柱`) matching #05 地藏殿 photo.
 */
function addCarvedLanternPillar(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  parent.add(grp);

  addBox(grp, geometries, 0.56, 0.22, 0.56, 0, 0.11, 0, mats.whiteMarble);
  const shaftGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.85, 8);
  const collarGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.16, 8);
  const capGeo = new THREE.ConeGeometry(0.38, 0.34, 6);
  geometries.push(shaftGeo, collarGeo, capGeo);

  const shaft = new THREE.Mesh(shaftGeo, mats.whiteMarble);
  shaft.position.set(0, 1.14, 0);
  const collar = new THREE.Mesh(collarGeo, mats.whiteMarble);
  collar.position.set(0, 2.08, 0);
  grp.add(shaft, collar);
  addBox(grp, geometries, 0.34, 0.36, 0.34, 0, 2.34, 0, mats.lanternGlow);
  const cap = new THREE.Mesh(capGeo, mats.whiteMarble);
  cap.position.set(0, 2.68, 0);
  grp.add(cap);
}

/**
 * Grand central two-tiered circular bronze pagoda cauldron burner (`双层攒尖顶大宝鼎香炉`) flanked by
 * twin smaller octagonal bronze incense braziers (`青铜小香亭`) matching #05 地藏殿 reference photo.
 */
function addDizangDoubleBronzeIncenseEnsemble(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  parent.add(grp);

  // Broad unified-stone plaza apron pad
  addBox(grp, geometries, 6.2, 0.14, 3.0, 0, 0.07, 0, mats.courtyardPlaza ?? mats.graniteFlagstone, false, true);

  // Center monumental dark-bronze cauldron burner + two-tier curved pagoda roof
  const bodyGeo = new THREE.SphereGeometry(0.95, 16, 12);
  const rimGeo = new THREE.CylinderGeometry(0.84, 0.9, 0.24, 16);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.56, 8);
  const colGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.05, 8);
  const roof1Geo = new THREE.ConeGeometry(1.42, 0.62, 12);
  const neckGeo = new THREE.CylinderGeometry(0.54, 0.58, 0.42, 12);
  const roof2Geo = new THREE.ConeGeometry(0.96, 0.58, 12);
  const finialGeo = new THREE.ConeGeometry(0.1, 0.42, 8);
  geometries.push(bodyGeo, rimGeo, legGeo, colGeo, roof1Geo, neckGeo, roof2Geo, finialGeo);

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
    const leg = new THREE.Mesh(legGeo, mats.bronzeBell);
    leg.position.set(Math.cos(ang) * 0.56, 0.36, Math.sin(ang) * 0.56);
    grp.add(leg);
  }
  const cauldron = new THREE.Mesh(bodyGeo, mats.bronzeBell);
  cauldron.scale.set(1.0, 0.72, 1.0);
  cauldron.position.set(0, 1.02, 0);
  const rim = new THREE.Mesh(rimGeo, mats.darkRecess);
  rim.position.set(0, 1.56, 0);
  grp.add(cauldron, rim);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const post = new THREE.Mesh(colGeo, mats.darkRecess);
    post.position.set(Math.cos(ang) * 0.74, 2.08, Math.sin(ang) * 0.74);
    grp.add(post);
  }
  const r1 = new THREE.Mesh(roof1Geo, mats.darkRecess);
  r1.position.set(0, 2.86, 0);
  const neck = new THREE.Mesh(neckGeo, mats.bronzeBell);
  neck.position.set(0, 3.16, 0);
  const r2 = new THREE.Mesh(roof2Geo, mats.darkRecess);
  r2.position.set(0, 3.6, 0);
  const fin = new THREE.Mesh(finialGeo, mats.bronzeBell);
  fin.position.set(0, 4.08, 0);
  grp.add(r1, neck, r2, fin);

  // Twin flanking smaller octagonal bronze incense braziers (`青铜小香亭`)
  const miniBodyGeo = new THREE.CylinderGeometry(0.42, 0.36, 0.72, 8);
  const miniRoofGeo = new THREE.ConeGeometry(0.76, 0.52, 8);
  const miniFinGeo = new THREE.ConeGeometry(0.08, 0.28, 6);
  geometries.push(miniBodyGeo, miniRoofGeo, miniFinGeo);
  for (const sx of [-2.1, 2.1]) {
    addBox(grp, geometries, 0.88, 0.24, 0.88, sx, 0.24, 0.35, mats.stoneRailing);
    const mb = new THREE.Mesh(miniBodyGeo, mats.darkRecess);
    mb.position.set(sx, 0.72, 0.35);
    const mr = new THREE.Mesh(miniRoofGeo, mats.darkRecess);
    mr.position.set(sx, 1.38, 0.35);
    const mf = new THREE.Mesh(miniFinGeo, mats.bronzeBell);
    mf.position.set(sx, 1.76, 0.35);
    grp.add(mb, mr, mf);
  }
}

/**
 * Rebuilds #05W 大文殊殿 interior as a solemn, refined Wutai-style sanctuary:
 * - Glossy Jinzhuan sanctuary floor w/ ceremonial burgundy-gold brocade aisle carpet
 * - Dark-walnut coffered ceiling w/ exposed rafters, warm amber cove uplights & octagonal gilded dragon caisson
 * - Full 4-wall walnut paneling, cool backlit geometric lattice windows, framed gold-calligraphy sutra wall panels
 * - Nave colonnade + twin altar pillars w/ marble drum plinths, gilded brass collars, corbels & black-gold couplets
 * - Multi-layered carved golden flame-scroll mandorla w/ radiating sunburst ribs & pearl halo + sculpted curved Ruyi
 * - Carved double-tier仰覆莲 lotus Sumeru throne + openwork dark-wood balustrade w/ gilded finials
 * - Detailed rosewood翘头 offering table w/ brocade valance & lathe-turned vessels (tripod censer, inscribed burner,
 *   lit candlesticks, 4 silver-pewter fruit bowls, flared Gu vases w/ lilies & foliage, twin magenta phalaenopsis orchids)
 * - Side chime cabinet (铜磬), crimson-draped blessing registration desk (功德簿), carved scripture tables & benches,
 *   hanging silk banners, hexagonal palace lanterns, standing nave lanterns & subtle warm sanctuary PointLights.
 */
function addGrandBodhisattvaSanctuaryInterior(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
  hallId: "#05W" | "#05" | "#09",
  disposeFns?: Array<() => void>,
) {
  const isDizang = hallId === "#05";
  const isPuxian = hallId === "#09";
  const altarZ = -bd * 0.24; // -4.32m
  const backPanelZ = altarZ - 1.55; // -5.87m
  const ceilY = stH + wallH - 0.14;
  const localMats: THREE.Material[] = [];
  const localTexs: THREE.Texture[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const makeTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  ): THREE.CanvasTexture | null => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    localTexs.push(tex);
    return tex;
  };

  // --- Shared refined PBR material palette (varied roughness/metalness, 100% disposed on teardown) ---
  const makeRepeatingTex = (
    w: number,
    h: number,
    rx: number,
    ry: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  ): THREE.CanvasTexture | null => {
    const t = makeTex(w, h, draw);
    if (t) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 4;
    }
    return t;
  };

  // Warm dark burnished Imperial Jinzhuan (`御窑金砖`) floor tile texture — eliminates cold speckled grey concrete!
  const jinzhuanTex = makeRepeatingTex(512, 512, 6, 4, (ctx, w, h) => {
    ctx.fillStyle = "#261d18"; // warm dark grout bed
    ctx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 4;
    const cw = w / cols;
    const ch = h / rows;
    const grout = 5;
    const shades = ["#382b23", "#32261f", "#3e3027", "#2f241d", "#3a2d24", "#352921"];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = c * cw + grout * 0.5;
        const sy = r * ch + grout * 0.5;
        ctx.fillStyle = shades[(r * 5 + c * 3) % shades.length];
        ctx.fillRect(sx, sy, cw - grout, ch - grout);
        // Subtle mineral sheen & hand-burnished tone gradient across each tile
        const g = ctx.createLinearGradient(sx, sy, sx + cw, sy + ch);
        g.addColorStop(0, "rgba(196, 152, 98, 0.08)");
        g.addColorStop(0.5, "rgba(24, 16, 12, 0.04)");
        g.addColorStop(1, "rgba(210, 170, 118, 0.06)");
        ctx.fillStyle = g;
        ctx.fillRect(sx, sy, cw - grout, ch - grout);
        // Crisp inner bevel highlight
        ctx.strokeStyle = "rgba(155, 118, 78, 0.14)";
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, cw - grout - 2, ch - grout - 2);
      }
    }
  });
  const jinzhuanFloorMat = trackMat(new THREE.MeshStandardMaterial({
    ...(jinzhuanTex ? { map: jinzhuanTex } : { color: 0x352921 }),
    roughness: 0.36, metalness: 0.1,
  }));

  // Crisp vertical-grain satin walnut wood panel texture (zero muddy bumps or blotches!)
  const walnutPanelTex = makeRepeatingTex(512, 512, 2, 1, (ctx, w, h) => {
    ctx.fillStyle = "#3c2214";
    ctx.fillRect(0, 0, w, h);
    // Fine vertical wood grain streaks
    for (let x = 0; x < w; x += 2) {
      const wave = Math.sin(x * 0.07) * 0.5 + Math.cos(x * 0.19) * 0.5;
      const alpha = 0.05 + (wave * 0.5 + 0.5) * 0.08;
      ctx.fillStyle = x % 4 === 0 ? `rgba(110, 62, 30, ${alpha})` : `rgba(22, 10, 5, ${alpha * 1.15})`;
      ctx.fillRect(x, 0, 2, h);
    }
    // Crisp recessed architectural wainscot framing rails
    const bayW = w / 2;
    for (let b = 0; b < 2; b++) {
      const x0 = b * bayW + 18;
      const bwP = bayW - 36;
      ctx.strokeStyle = "#241209";
      ctx.lineWidth = 8;
      ctx.strokeRect(x0, 22, bwP, h - 44);
      ctx.strokeStyle = "rgba(176, 114, 58, 0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 8, 30, bwP - 16, h - 60);
      // Inner recessed molding panel
      ctx.strokeStyle = "#2c170b";
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + 20, 44, bwP - 40, h - 88);
    }
  });
  const walnutPanelMat = trackMat(new THREE.MeshStandardMaterial({
    ...(walnutPanelTex ? { map: walnutPanelTex } : { color: 0x3f2414 }),
    roughness: 0.52, metalness: 0.05,
  }));

  const walnutRichMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.54, metalness: 0.04 }));
  const rosewoodSatinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5e2714, roughness: 0.34, metalness: 0.08 }));
  const darkLacquerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.26, metalness: 0.18 }));
  const bronzeAntiqueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.36, metalness: 0.84 }));
  const silverPewterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa6a8ab, roughness: 0.28, metalness: 0.88 }));
  const goldLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.92 }));
  const statueGoldMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf2c65c, emissive: 0x8f5d0f, emissiveIntensity: 0.22, roughness: 0.24, metalness: 0.9,
  }));
  const crownJewelBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4e8c, roughness: 0.22, metalness: 0.35 }));
  const statueHairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2838, roughness: 0.55, metalness: 0.12 }));
  const goldWarmGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffd578, emissive: 0xd98a1e, emissiveIntensity: 0.42, roughness: 0.3, metalness: 0.78,
  }));
  const coveWarmMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff0cc, emissive: 0xffb958, emissiveIntensity: 0.95, roughness: 0.4,
  }));
  const flameGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff2a8, emissive: 0xff8c1a, emissiveIntensity: 1.45, roughness: 0.2,
  }));
  const candleRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9f181c, roughness: 0.42 }));
  const deskCrimsonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8d151d, roughness: 0.76 }));
  const makeBannerMat = (bgHex: string, accentHex: string) => {
    const tex = makeTex(192, 640, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      // Woven vertical lotus & dharma-wheel medallions
      for (const cy of [120, 260, 400, 520]) {
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(w * 0.5, cy, 38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w * 0.5, cy, 18, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(w * 0.5 + Math.cos(a) * 18, cy + Math.sin(a) * 18);
          ctx.lineTo(w * 0.5 + Math.cos(a) * 38, cy + Math.sin(a) * 38);
          ctx.stroke();
        }
      }
    });
    return trackMat(new THREE.MeshStandardMaterial({
      ...(tex ? { map: tex } : { color: bgHex }),
      roughness: 0.72, metalness: 0.14, side: THREE.DoubleSide,
    }));
  };
  const bannerSaffronMat = makeBannerMat("#a86e18", "#f3cf6e");
  const bannerIndigoMat = makeBannerMat("#17294b", "#e7c160");
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d5228, roughness: 0.56 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7438, roughness: 0.52 }));
  const stemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x456b2e, roughness: 0.72 }));
  const orchidMagentaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc21e7f, roughness: 0.48 }));
  const orchidLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe665af, roughness: 0.48 }));
  const ceramicBowlMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4f1c1c, roughness: 0.26, metalness: 0.12 }));
  const ashMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbfb8ae, roughness: 0.95 }));
  const paperCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf2ead7, roughness: 0.85 }));
  const orangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xed9116, roughness: 0.48 }));
  const pearlWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8eff2, roughness: 0.52 }));
  const blossomPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xea86ab, roughness: 0.5 }));
  const grainGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcfa54e, roughness: 0.68 }));

  // Procedural carved golden mandorla flame-scroll relief texture
  const mandorlaTex = makeTex(512, 640, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 22, w * 0.5, h * 0.5, w * 0.62);
    grad.addColorStop(0, "#fff0a8");
    grad.addColorStop(0.28, "#f0bd48");
    grad.addColorStop(0.65, "#c98b1e");
    grad.addColorStop(1, "#8f5b0d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255, 240, 178, 0.55)";
    ctx.lineWidth = 3;
    // Concentric carved lotus-petal halo rings
    for (const r of [90, 128, 165, 204, 238]) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.48, r * 0.86, r * 1.12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Radiating flame scroll rays & stippled reliefs
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? "rgba(255,244,186,0.58)" : "rgba(110,64,8,0.42)";
      ctx.lineWidth = i % 2 === 0 ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + Math.cos(a) * 58, h * 0.48 + Math.sin(a) * 76);
      ctx.quadraticCurveTo(
        w * 0.5 + Math.cos(a + 0.14) * 145,
        h * 0.48 + Math.sin(a + 0.14) * 185,
        w * 0.5 + Math.cos(a) * 238,
        h * 0.48 + Math.sin(a) * 300,
      );
      ctx.stroke();
    }
    // Ornate carved lotus cloud scrolls around outer band
    ctx.strokeStyle = "rgba(92,50,6,0.48)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const sx = w * 0.5 + Math.cos(a) * 185;
      const sy = h * 0.48 + Math.sin(a) * 235;
      ctx.beginPath();
      ctx.arc(sx, sy, 16, 0, Math.PI * 1.65);
      ctx.stroke();
    }
  });
  const mandorlaReliefMat = trackMat(new THREE.MeshStandardMaterial({
    ...(mandorlaTex ? { map: mandorlaTex } : { color: 0xe2ae3c }),
    emissive: 0x995e10, emissiveIntensity: 0.24, roughness: 0.26, metalness: 0.86,
  }));

  // Procedural deep-burgundy brocade aisle carpet texture w/ gold key-fret border
  const carpetTex = makeTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5f1116";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d4a246";
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 4, w - 20, h - 8);
    ctx.strokeStyle = "#e8c46a";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 4, w - 48, h - 8);
    // Subtle repeating lotus medallion pattern along center aisle
    ctx.strokeStyle = "rgba(218, 168, 72, 0.34)";
    ctx.lineWidth = 3;
    for (let cy = 64; cy < h; cy += 128) {
      ctx.beginPath();
      ctx.arc(w * 0.5, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.5, cy, 18, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(w * 0.5 + Math.cos(a) * 26, cy + Math.sin(a) * 26, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  if (carpetTex) {
    carpetTex.wrapS = THREE.ClampToEdgeWrapping;
    carpetTex.wrapT = THREE.RepeatWrapping;
    carpetTex.repeat.set(1, 2.5);
  }
  const carpetMat = trackMat(new THREE.MeshStandardMaterial({
    ...(carpetTex ? { map: carpetTex } : { color: 0x5f1116 }),
    roughness: 0.88, metalness: 0.04,
  }));

  // Procedural crimson-gold brocade altar valance texture
  const valanceTex = makeTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#7a1218";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e5b851";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#d9a23d";
    ctx.fillRect(0, h - 12, w, 12);
    // Gold dharma medallions across the altar skirt
    ctx.strokeStyle = "#f2cd6d";
    ctx.lineWidth = 3;
    for (let cx = 64; cx < w; cx += 96) {
      ctx.beginPath();
      ctx.arc(cx, h * 0.46, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, h * 0.46, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  const altarValanceMat = trackMat(new THREE.MeshStandardMaterial({
    ...(valanceTex ? { map: valanceTex } : { color: 0x7a1218 }),
    roughness: 0.72, metalness: 0.14,
  }));

  // Procedural black-gold inscribed incense burner belly band
  const burnerTex = makeTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#171311";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d8ad4c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 18); ctx.lineTo(w, 18);
    ctx.moveTo(0, h - 18); ctx.lineTo(w, h - 18);
    ctx.stroke();
    ctx.fillStyle = "#f0c966";
    ctx.font = "bold 44px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isDizang ? "南 无 大 愿 地 藏" : isPuxian ? "南 无 大 行 普 贤" : "南 无 大 智 文 殊", w * 0.5, h * 0.52);
  });
  const burnerInscribedMat = trackMat(new THREE.MeshStandardMaterial({
    ...(burnerTex ? { map: burnerTex } : { color: 0x171311 }),
    roughness: 0.3, metalness: 0.55,
  }));

  // Procedural Sutra wall panel texture tailored per hall
  const makeSutraPlaqueMat = (title: string, lines: string[], bg: string) => {
    const tex = makeTex(256, 384, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#d9ae4e";
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = "#f0cf7b";
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, w - 44, h - 44);
      ctx.fillStyle = "#f4d478";
      ctx.font = "bold 34px serif";
      ctx.textAlign = "center";
      ctx.fillText(title, w * 0.5, 68);
      ctx.font = "22px serif";
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, w * 0.5, 134 + idx * 48);
      });
    });
    return trackMat(new THREE.MeshStandardMaterial({
      ...(tex ? { map: tex } : { color: bg }),
      roughness: 0.55, metalness: 0.16,
    }));
  };
  const sutraPlaqueMats = isDizang
    ? [
        makeSutraPlaqueMat("地藏本愿经", ["地狱不空誓不成", "众生度尽证菩提", "孝亲报恩行大愿", "慈光照破幽冥苦"], "#2b1615"),
        makeSutraPlaqueMat("大愿地藏偈", ["安忍不动如大地", "静虑深密似秘藏", "金锡振开烦恼关", "明珠照彻清凉路"], "#16243d"),
      ]
    : isPuxian
      ? [
          makeSutraPlaqueMat("普贤行愿品", ["一者礼敬诸佛", "二者称赞如来", "三者广修供养", "四者忏悔业障"], "#2b1615"),
          makeSutraPlaqueMat("十大愿王偈", ["愿海无边广利生", "大行普贤周法界", "虚空界尽愿无尽", "常随佛学证菩提"], "#16243d"),
        ]
      : [
          makeSutraPlaqueMat("般若波罗蜜", ["照见五蕴皆空", "度一切苦厄", "慧炬破暗冥", "智海纳百川"], "#2b1615"),
          makeSutraPlaqueMat("大智文殊偈", ["若人静坐一须臾", "胜造恒沙七宝塔", "宝塔毕竟化为尘", "一念净心成正觉"], "#16243d"),
        ];

  // Procedural fruit textures (netted honeydew, blushing peach, striped watermelon)
  const melonTex = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#c9d4b2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(155, 148, 118, 0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 18, 0); ctx.lineTo(i * 18 - 40, h);
      ctx.moveTo(i * 18, 0); ctx.lineTo(i * 18 + 40, h);
      ctx.stroke();
    }
  });
  const melonMat = trackMat(new THREE.MeshStandardMaterial({
    ...(melonTex ? { map: melonTex } : { color: 0xc9d4b2 }),
    roughness: 0.68,
  }));
  const peachTex = makeTex(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#e55d7c");
    g.addColorStop(0.55, "#f29ba9");
    g.addColorStop(1, "#f7e0cb");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const peachMat = trackMat(new THREE.MeshStandardMaterial({
    ...(peachTex ? { map: peachTex } : { color: 0xef8d9b }),
    roughness: 0.54,
  }));
  const waterTex = makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#2d6840";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#9bc18e";
    ctx.lineWidth = 9;
    for (let x = 12; x < w; x += 28) {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const dx = Math.sin(y * 0.14 + x * 0.2) * 3;
        if (y === 0) ctx.moveTo(x + dx, y);
        else ctx.lineTo(x + dx, y);
      }
      ctx.stroke();
    }
  });
  const waterMat = trackMat(new THREE.MeshStandardMaterial({
    ...(waterTex ? { map: waterTex } : { color: 0x2d6840 }),
    roughness: 0.45,
  }));

  // --- 1) Burnished Dark Imperial Jinzhuan Floor (`御窑金砖殿面`) + Ceremonial Burgundy Aisle Carpet (`御道法毯`) ---
  // receiveShadow=false prevents harsh diagonal outdoor 350m shadow-map beams from cutting across interior corners!
  addBox(parent, geometries, bw - 0.42, 0.04, bd - 0.42, 0, stH + 0.02, 0, jinzhuanFloorMat, false, false);
  // Responsive dimensions so compact #09 普贤殿 (21×13.5m) stays strictly inside its walls while #05/#05W (32×18m) stay grand
  const isCompact = bw < 26;
  const innerW = bw - 0.68;
  const innerD = bd - 0.68;
  const sideInnerD = Math.max(0.8, innerD - 0.56);
  const doorClearHalf = isPuxian ? 2.7 : isDizang ? 2.85 : 2.2;
  // Ceremonial carpet runner from offering table straight to inner door threshold (strictly +35mm clear above jinzhuanFloor!)
  const carpetStartZ = Math.max(altarZ + 2.0, -bd * 0.24 + 2.65 + 0.82);
  const carpetEndZ = bd * 0.5 - 0.36;
  const carpetLen = Math.max(2.4, carpetEndZ - carpetStartZ);
  addBox(parent, geometries, isCompact ? 2.8 : 3.4, 0.024, carpetLen, 0, stH + 0.064, (carpetStartZ + carpetEndZ) * 0.5, carpetMat, false, false);

  // Helper to place a crisp cool-daylight backlit key-fret lattice window cleanly on any inner wall
  const addSanctuaryLatticeWindow = (
    wx: number,
    wy: number,
    wz: number,
    axis: "Z" | "X",
    inDir: 1 | -1,
    wWin: number,
    hWin: number,
  ) => {
    if (axis === "Z") {
      addBox(parent, geometries, wWin, hWin, 0.06, wx, wy, wz + inDir * 0.06, mats.windowBacking, false, false);
      addBox(parent, geometries, wWin + 0.24, 0.14, 0.14, wx, wy + hWin * 0.5, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, wWin + 0.24, 0.14, 0.14, wx, wy - hWin * 0.5, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx - wWin * 0.5, wy, wz + inDir * 0.10, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + wWin * 0.5, wy, wz + inDir * 0.10, walnutRichMat, false, false);
      for (const mx of [-0.65, 0, 0.65]) {
        addBox(parent, geometries, 0.08, hWin, 0.1, wx + mx, wy, wz + inDir * 0.11, walnutRichMat, false, false);
      }
      for (const my of [-1.2, -0.4, 0.4, 1.2]) {
        addBox(parent, geometries, wWin, 0.08, 0.1, wx, wy + my, wz + inDir * 0.11, walnutRichMat, false, false);
      }
      for (const my of [-0.8, 0, 0.8]) {
        for (const mx of [-0.95, -0.32, 0.32, 0.95]) {
          addBox(parent, geometries, 0.05, 0.42, 0.09, wx + mx, wy + my, wz + inDir * 0.11, walnutRichMat, false, false);
        }
      }
    } else {
      addBox(parent, geometries, 0.06, hWin, wWin, wx + inDir * 0.06, wy, wz, mats.windowBacking, false, false);
      addBox(parent, geometries, 0.14, 0.14, wWin + 0.24, wx + inDir * 0.10, wy + hWin * 0.5, wz, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, 0.14, wWin + 0.24, wx + inDir * 0.10, wy - hWin * 0.5, wz, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + inDir * 0.10, wy, wz - wWin * 0.5, walnutRichMat, false, false);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + inDir * 0.10, wy, wz + wWin * 0.5, walnutRichMat, false, false);
      for (const mz of [-0.65, 0, 0.65]) {
        addBox(parent, geometries, 0.1, hWin, 0.08, wx + inDir * 0.11, wy, wz + mz, walnutRichMat, false, false);
      }
      for (const my of [-1.2, -0.4, 0.4, 1.2]) {
        addBox(parent, geometries, 0.1, 0.08, wWin, wx + inDir * 0.11, wy + my, wz, walnutRichMat, false, false);
      }
      for (const my of [-0.8, 0, 0.8]) {
        for (const mz of [-0.95, -0.32, 0.32, 0.95]) {
          addBox(parent, geometries, 0.09, 0.42, 0.05, wx + inDir * 0.11, wy + my, wz + mz, walnutRichMat, false, false);
        }
      }
    }
  };

  // --- 2) Full FLOOR-TO-CEILING 4-Wall Satin Walnut Sanctuary Architecture (ZERO bare white plaster!) ---
  // North rear walnut paneled wall framing the radiant golden mandorla
  addBox(parent, geometries, bw - 0.64, wallH, 0.24, 0, stH + wallH * 0.5, backPanelZ, walnutPanelMat, false, false);
  // Lower wainscoting dado molding, baseboard (`踢脚线`) & upper gilded cornice band along rear wall
  addBox(parent, geometries, bw - 0.64, 0.24, 0.38, 0, stH + 0.14, backPanelZ + 0.09, darkLacquerMat, false, false);
  addBox(parent, geometries, bw - 0.64, 1.32, 0.34, 0, stH + 0.66, backPanelZ + 0.08, rosewoodSatinMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.09, 0.38, 0, stH + 1.34, backPanelZ + 0.1, goldLeafMat, false, false);
  addBox(parent, geometries, bw - 0.64, 0.36, 0.42, 0, stH + wallH - 0.28, backPanelZ + 0.12, mats.cinnabarWood, false, false);
  addBox(parent, geometries, bw - 0.64, 0.09, 0.44, 0, stH + wallH - 0.49, backPanelZ + 0.14, goldLeafMat, false, false);
  const backPilasters = isCompact
    ? [-9.2, -6.4, -3.25, 3.25, 6.4, 9.2]
    : [-14.8, -10.0, -6.2, -3.25, 3.25, 6.2, 10.0, 14.8];
  for (const px of backPilasters) {
    addBox(parent, geometries, 0.28, wallH, 0.36, px, stH + wallH * 0.5, backPanelZ + 0.1, walnutRichMat, false, false);
  }
  // Cool-daylight backlit geometric lattice windows flanking the sanctuary rear wall
  for (const side of [-1, 1] as const) {
    const northWinXs = isCompact ? [side * 7.8] : [side * 8.1, side * 12.1];
    for (const wx of northWinXs) {
      addSanctuaryLatticeWindow(wx, stH + 3.85, backPanelZ + 0.11, "Z", 1, isCompact ? 1.9 : 2.6, isCompact ? 3.2 : 3.7);
    }
  }

  // East & West side walls: FULL FLOOR-TO-CEILING satin walnut paneling trimmed cleanly inside N/S faces (zero corner Z-fighting!)
  for (const side of [-1, 1] as const) {
    const wx = side * (bw * 0.5 - 0.34);
    const inDir = (side > 0 ? -1 : 1) as 1 | -1;
    // Full-height floor-to-ceiling satin walnut wall liner (seals white plaster & raw corner window!)
    addBox(parent, geometries, 0.14, wallH, sideInnerD, wx + inDir * 0.02, stH + wallH * 0.5, 0, walnutPanelMat, false, false);
    // Molded dark baseboard (`踢脚线`), rosewood dado rail & upper gilded cornice
    addBox(parent, geometries, 0.24, 0.24, sideInnerD, wx + inDir * 0.06, stH + 0.14, 0, darkLacquerMat, false, false);
    addBox(parent, geometries, 0.2, 1.32, sideInnerD, wx + inDir * 0.05, stH + 0.66, 0, rosewoodSatinMat, false, false);
    addBox(parent, geometries, 0.24, 0.09, sideInnerD, wx + inDir * 0.07, stH + 1.34, 0, goldLeafMat, false, false);
    addBox(parent, geometries, 0.26, 0.38, sideInnerD, wx + inDir * 0.08, stH + wallH - 0.32, 0, mats.cinnabarWood, false, false);
    addBox(parent, geometries, 0.28, 0.09, sideInnerD, wx + inDir * 0.1, stH + wallH - 0.52, 0, goldLeafMat, false, false);
    const sidePilasters = isCompact ? [-4.4, -1.5, 1.5, 4.4] : [-5.8, -1.5, 2.8, 7.0];
    for (const pz of sidePilasters) {
      addBox(parent, geometries, 0.28, wallH, 0.32, wx + inDir * 0.1, stH + wallH * 0.5, pz, walnutRichMat, false, false);
    }
    // Backlit lattice sanctuary windows in side bays + framed gold-calligraphy Wisdom Sutra plaques in center bays!
    addSanctuaryLatticeWindow(
      wx + inDir * 0.09,
      stH + 3.95,
      isCompact ? 2.95 : 4.9,
      "X",
      inDir,
      isCompact ? 1.9 : 2.6,
      isCompact ? 3.1 : 3.6,
    );
    const plaqueZs = isCompact ? [-2.95, 0.0] : [-3.65, 0.65];
    for (let i = 0; i < plaqueZs.length; i++) {
      const pz = plaqueZs[i];
      addBox(parent, geometries, 0.1, isCompact ? 2.6 : 3.05, isCompact ? 1.75 : 2.05, wx + inDir * 0.14, stH + 4.15, pz, goldLeafMat, false, false);
      const pFace = new THREE.Mesh(
        new THREE.PlaneGeometry(isCompact ? 1.58 : 1.88, isCompact ? 2.42 : 2.86),
        sutraPlaqueMats[i % sutraPlaqueMats.length],
      );
      geometries.push(pFace.geometry);
      pFace.position.set(wx + inDir * 0.21, stH + 4.15, pz);
      pFace.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      parent.add(pFace);
    }
    // Warm antique-brass sanctuary wall sconces mounted on pilasters
    const sconceZs = isCompact ? [-1.5, 1.5] : [-1.5, 2.8];
    for (const sz of sconceZs) {
      addBox(parent, geometries, 0.14, 0.22, 0.2, wx + inDir * 0.26, stH + 3.65, sz, bronzeAntiqueMat, false, false);
      const sGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.32, 8), coveWarmMat);
      geometries.push(sGlow.geometry);
      sGlow.position.set(wx + inDir * 0.31, stH + 3.88, sz);
      parent.add(sGlow);
    }
  }

  // Inner south front wall: FULL FLOOR-TO-CEILING satin walnut paneling strictly inside side walls & clear of doorway!
  const fz = bd * 0.5 - 0.34;
  for (const side of [-1, 1] as const) {
    const segW = Math.max(0.8, innerW * 0.5 - doorClearHalf);
    const fx = side * (doorClearHalf + segW * 0.5);
    addBox(parent, geometries, segW, wallH, 0.14, fx, stH + wallH * 0.5, fz - 0.02, walnutPanelMat, false, false);
    addBox(parent, geometries, segW, 0.24, 0.24, fx, stH + 0.14, fz - 0.05, darkLacquerMat, false, false);
    addBox(parent, geometries, segW, 1.32, 0.2, fx, stH + 0.66, fz - 0.04, rosewoodSatinMat, false, false);
    addBox(parent, geometries, segW, 0.09, 0.24, fx, stH + 1.34, fz - 0.06, goldLeafMat, false, false);
    addBox(parent, geometries, segW, 0.38, 0.26, fx, stH + wallH - 0.32, fz - 0.07, mats.cinnabarWood, false, false);
    addBox(parent, geometries, segW, 0.09, 0.28, fx, stH + wallH - 0.52, fz - 0.09, goldLeafMat, false, false);
    const southPilasters = isCompact ? [4.9, 7.6] : [4.5, 9.8];
    for (const spx of southPilasters) {
      if (spx > doorClearHalf + 0.3 && spx < innerW * 0.5 - 0.35) {
        addBox(parent, geometries, 0.32, wallH, 0.28, side * spx, stH + wallH * 0.5, fz - 0.06, walnutRichMat, false, false);
      }
    }
  }
  // Walnut header lintel framing above the open doorway
  const doorHeaderY = isCompact ? 4.6 : 5.4;
  addBox(
    parent,
    geometries,
    doorClearHalf * 2 + 0.2,
    Math.max(0.6, wallH - doorHeaderY),
    0.16,
    0,
    stH + doorHeaderY + Math.max(0.6, wallH - doorHeaderY) * 0.5,
    fz - 0.02,
    walnutPanelMat,
    false,
    false,
  );

  // --- 3) Coffered Dark-Walnut Ceiling, Exposed Rafters, Warm Cove Uplights & Octagonal Gilded Caisson ---
  addBox(parent, geometries, bw - 0.4, 0.22, bd - 0.4, 0, ceilY + 0.55, 0, walnutRichMat); // Sealed dark cap (zero sky leaks)
  addBox(parent, geometries, bw - 0.6, 0.14, bd - 0.6, 0, ceilY + 0.06, 0, mats.cofferedWoodCeiling);
  // Exposed dark-walnut main tie beams & warm amber cove uplight strips
  const beamXs = isCompact ? [-7.2, -4.0, 4.0, 7.2] : [-12.6, -9.8, -4.65, 4.65, 9.8, 12.6];
  for (const bx of beamXs) {
    addBox(parent, geometries, 0.42, 0.46, bd - 0.8, bx, ceilY - 0.18, 0, walnutRichMat);
    addBox(parent, geometries, 0.48, 0.07, bd - 0.8, bx, ceilY - 0.42, 0, goldLeafMat);
  }
  const beamZs = isCompact ? [-4.2, -1.2, 2.8, 5.1] : [-5.8, -1.47, 4.2, 7.2];
  for (const bz of beamZs) {
    addBox(parent, geometries, bw - 0.8, 0.44, 0.4, 0, ceilY - 0.18, bz, walnutRichMat);
    if (bz === beamZs[1] || bz === beamZs[2]) {
      // Soft amber indirect uplight cornice strips reflecting warm glow onto ceiling rafters (like reference photo!)
      addBox(parent, geometries, bw - 1.6, 0.08, 0.12, 0, ceilY - 0.06, bz + 0.24, coveWarmMat);
      addBox(parent, geometries, bw - 1.6, 0.08, 0.12, 0, ceilY - 0.06, bz - 0.24, coveWarmMat);
    }
  }
  // Fine transverse ceiling rafters behind the mandorla & across the central nave
  const rafterHalf = Math.floor(bw * 0.5 - 0.85);
  for (let rx = -rafterHalf; rx <= rafterHalf; rx += 1.0) {
    addBox(parent, geometries, 0.11, 0.18, bd - 1.2, rx, ceilY - 0.06, 0, rosewoodSatinMat);
  }
  // Grand Central Octagonal Gilded Caisson Dome (`八角鎏金盘龙藻井`)
  const caissonX = 0;
  const caissonZ = 1.1;
  const cOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.85, 0.28, 8), walnutRichMat);
  const cGoldRim = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.16, 10, 8), goldLeafMat);
  const cInnerDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.1, 0.16, 24), mats.guanyinGoldDome);
  const cMidRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.1, 8, 24), goldLeafMat);
  const cJewel = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), goldWarmGlowMat);
  geometries.push(cOuter.geometry, cGoldRim.geometry, cInnerDisc.geometry, cMidRing.geometry, cJewel.geometry);
  cOuter.position.set(caissonX, ceilY - 0.12, caissonZ);
  cGoldRim.rotation.x = Math.PI * 0.5;
  cGoldRim.position.set(caissonX, ceilY - 0.26, caissonZ);
  cInnerDisc.position.set(caissonX, ceilY - 0.2, caissonZ);
  cMidRing.rotation.x = Math.PI * 0.5;
  cMidRing.position.set(caissonX, ceilY - 0.3, caissonZ);
  cJewel.position.set(caissonX, ceilY - 0.36, caissonZ);
  parent.add(cOuter, cGoldRim, cInnerDisc, cMidRing, cJewel);

  // --- 4) Monumental Multi-Layer Golden Flame-Scroll Mandorla (`火焰莲花大背光`) ---
  const mandCenterY = stH + 5.15;
  const mandZ = altarZ - 0.96;
  const outerShape = new THREE.Shape();
  outerShape.moveTo(0, -3.55);
  outerShape.bezierCurveTo(2.45, -2.75, 3.18, -0.35, 2.42, 1.9);
  outerShape.bezierCurveTo(1.9, 3.22, 0.78, 3.88, 0, 4.18);
  outerShape.bezierCurveTo(-0.78, 3.88, -1.9, 3.22, -2.42, 1.9);
  outerShape.bezierCurveTo(-3.18, -0.35, -2.45, -2.75, 0, -3.55);
  const mandGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.22, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.1, bevelSegments: 3,
  });
  // Normalize UVs onto [0,1] for the procedural radial flame-scroll relief canvas texture
  const mPos = mandGeo.attributes.position;
  const mUv = mandGeo.attributes.uv;
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const y = mPos.getY(i);
    mUv.setXY(i, (x + 3.2) / 6.4, (y + 3.6) / 7.9);
  }
  mUv.needsUpdate = true;
  geometries.push(mandGeo);
  const mandMesh = new THREE.Mesh(mandGeo, mandorlaReliefMat);
  mandMesh.position.set(0, mandCenterY, mandZ);
  parent.add(mandMesh);

  // Scalloped golden outer flame-tongue rim & concentric carved halo rings + pearl-bead arc (`佛光珠圈`)
  const rimCurve = new THREE.TorusGeometry(2.68, 0.1, 8, 32);
  const innerRing1 = new THREE.TorusGeometry(1.88, 0.12, 10, 32);
  const innerRing2 = new THREE.TorusGeometry(1.18, 0.085, 8, 28);
  const pearlGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const spokeGeo = new THREE.BoxGeometry(0.05, 0.65, 0.05);
  geometries.push(rimCurve, innerRing1, innerRing2, pearlGeo, spokeGeo);
  const rOut = new THREE.Mesh(rimCurve, goldLeafMat);
  rOut.scale.set(0.95, 1.32, 1);
  rOut.position.set(0, mandCenterY + 0.18, mandZ + 0.26);
  const r1 = new THREE.Mesh(innerRing1, goldWarmGlowMat);
  r1.position.set(0, mandCenterY + 0.52, mandZ + 0.31);
  const r2 = new THREE.Mesh(innerRing2, goldLeafMat);
  r2.position.set(0, mandCenterY + 1.05, mandZ + 0.36);
  parent.add(rOut, r1, r2);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const pearl = new THREE.Mesh(pearlGeo, goldWarmGlowMat);
    pearl.position.set(Math.cos(a) * 1.56, mandCenterY + 0.62 + Math.sin(a) * 1.56, mandZ + 0.35);
    parent.add(pearl);
    const spoke = new THREE.Mesh(spokeGeo, goldLeafMat);
    spoke.position.set(Math.cos(a) * 1.48, mandCenterY + 1.05 + Math.sin(a) * 1.48, mandZ + 0.3);
    spoke.rotation.z = a - Math.PI * 0.5;
    parent.add(spoke);
  }

  // --- 5) Sculpted Double-Lotus Sumeru Throne (`雕花双层仰覆莲须弥座`) ---
  addBox(parent, geometries, 4.9, 0.28, 3.25, 0, stH + 0.14, altarZ, walnutRichMat);
  addBox(parent, geometries, 4.75, 0.08, 3.12, 0, stH + 0.3, altarZ, goldLeafMat);
  addBox(parent, geometries, 4.35, 0.58, 2.78, 0, stH + 0.63, altarZ, rosewoodSatinMat);
  // Gilded carved front waist panels framing the Sumeru pedestal
  for (const fx of [-1.45, 0, 1.45]) {
    addBox(parent, geometries, 1.15, 0.38, 0.08, fx, stH + 0.63, altarZ + 1.41, goldLeafMat);
    addBox(parent, geometries, 0.96, 0.24, 0.1, fx, stH + 0.63, altarZ + 1.42, walnutRichMat);
  }
  addBox(parent, geometries, 4.6, 0.1, 2.95, 0, stH + 0.96, altarZ, goldLeafMat);
  // Lathe-turned sculpted lotus throne core + 18 downward (`覆莲`) & 18 upward (`仰莲`) lotus petals!
  const thronePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.88, 0.0),
    new THREE.Vector2(1.62, 0.16),
    new THREE.Vector2(1.42, 0.28),
    new THREE.Vector2(1.78, 0.44),
    new THREE.Vector2(2.04, 0.56),
    new THREE.Vector2(1.94, 0.60),
    new THREE.Vector2(0.0, 0.60),
  ];
  const throneCoreGeo = new THREE.LatheGeometry(thronePts, 28);
  const petalShape = new THREE.Shape();
  petalShape.moveTo(-0.22, 0);
  petalShape.quadraticCurveTo(-0.28, 0.22, 0, 0.42);
  petalShape.quadraticCurveTo(0.28, 0.22, 0.22, 0);
  petalShape.closePath();
  const petalGeo = new THREE.ExtrudeGeometry(petalShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1 });
  geometries.push(throneCoreGeo, petalGeo);
  const throneCore = new THREE.Mesh(throneCoreGeo, goldLeafMat);
  throneCore.position.set(0, stH + 0.96, altarZ);
  parent.add(throneCore);
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const pUp = new THREE.Mesh(petalGeo, goldWarmGlowMat);
    pUp.position.set(Math.sin(ang) * 1.78, stH + 1.15, altarZ + Math.cos(ang) * 1.78);
    pUp.rotation.set(0.45, ang, 0);
    const pDn = new THREE.Mesh(petalGeo, goldLeafMat);
    pDn.position.set(Math.sin(ang) * 1.72, stH + 1.24, altarZ + Math.cos(ang) * 1.72);
    pDn.rotation.set(Math.PI - 0.55, ang, 0);
    parent.add(pUp, pDn);
  }

  // --- 5b) Sculpted Radiant PURE-GOLD Seated Bodhisattva (Manjushri or Dizang) ---
  const seatTopY = stH + 1.56;
  const statueGrp = new THREE.Group();
  statueGrp.name = isDizang ? "statue-#05-gold-dizang" : isPuxian ? "statue-#09-gold-puxian" : "statue-#05W-gold-manjushri";
  statueGrp.position.set(0, seatTopY, altarZ);
  parent.add(statueGrp);

  // Crossed royal lotus-posture draped lower robes & wide seated knees (`结跏趺坐`)
  const lapGeo = new THREE.SphereGeometry(1.0, 22, 14);
  const kneeGeo = new THREE.SphereGeometry(0.62, 16, 12);
  const robeFoldPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(1.42, 0.04), new THREE.Vector2(1.28, 0.36),
    new THREE.Vector2(0.92, 0.68), new THREE.Vector2(0.76, 1.05), new THREE.Vector2(0.68, 1.58),
    new THREE.Vector2(0.84, 2.02), new THREE.Vector2(0.74, 2.34), new THREE.Vector2(0.32, 2.48),
    new THREE.Vector2(0.24, 2.66), new THREE.Vector2(0.0, 2.66),
  ];
  const torsoGeo = new THREE.LatheGeometry(robeFoldPts, 28);
  const lapelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, 2.26, 0.48),
    new THREE.Vector3(-0.18, 1.62, 0.66),
    new THREE.Vector3(0.08, 1.24, 0.62),
    new THREE.Vector3(0.42, 1.88, 0.56),
  ]);
  const lapelGeo = new THREE.TubeGeometry(lapelCurve, 20, 0.085, 8, false);
  const neckCollarGeo = new THREE.TorusGeometry(0.46, 0.068, 10, 24, Math.PI);
  const pectoralPearlGeo = new THREE.SphereGeometry(0.065, 8, 6);
  const sleeveGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.12, 16);
  const handGeo = new THREE.SphereGeometry(0.145, 12, 10);
  const headGeo = new THREE.SphereGeometry(0.44, 22, 18);
  const hairCapGeo = new THREE.SphereGeometry(0.455, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const ushnishaGeo = new THREE.SphereGeometry(0.22, 14, 10);
  const earLobeGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.44, 10);
  const urnaGeo = new THREE.SphereGeometry(0.042, 8, 6);
  const crownLeafShape = new THREE.Shape();
  crownLeafShape.moveTo(-0.11, 0);
  crownLeafShape.quadraticCurveTo(-0.14, 0.24, 0, 0.44);
  crownLeafShape.quadraticCurveTo(0.14, 0.24, 0.11, 0);
  crownLeafShape.closePath();
  const crownLeafGeo = new THREE.ExtrudeGeometry(crownLeafShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 1 });
  const jewelGeo = new THREE.OctahedronGeometry(0.055, 0);
  geometries.push(
    lapGeo, kneeGeo, torsoGeo, lapelGeo, neckCollarGeo, pectoralPearlGeo, sleeveGeo, handGeo,
    headGeo, hairCapGeo, ushnishaGeo, earLobeGeo, urnaGeo, crownLeafGeo, jewelGeo,
  );

  // Seated lotus lap & draped knee folds flowing gracefully over top of Sumeru throne
  const lapMesh = new THREE.Mesh(lapGeo, statueGoldMat);
  lapMesh.scale.set(1.52, 0.44, 0.96);
  lapMesh.position.set(0, 0.34, 0.14);
  const drapeFront = new THREE.Mesh(kneeGeo, goldLeafMat);
  drapeFront.scale.set(1.45, 0.56, 0.48);
  drapeFront.position.set(0, 0.16, 0.92);
  statueGrp.add(lapMesh, drapeFront);
  for (const side of [-1, 1] as const) {
    const knee = new THREE.Mesh(kneeGeo, statueGoldMat);
    knee.scale.set(1.06, 0.62, 0.88);
    knee.position.set(side * 0.88, 0.44, 0.24);
    statueGrp.add(knee);
    // Flowing celestial silk scarf ribbons (`天衣飘带`) sweeping from shoulders onto the lotus petals
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.58, 2.28, 0.18),
      new THREE.Vector3(side * 1.18, 1.88, 0.06),
      new THREE.Vector3(side * 1.46, 1.15, 0.22),
      new THREE.Vector3(side * 1.38, 0.48, 0.52),
    ]);
    const scarfGeo = new THREE.TubeGeometry(scarfCurve, 18, 0.055, 8, false);
    geometries.push(scarfGeo);
    statueGrp.add(new THREE.Mesh(scarfGeo, goldWarmGlowMat));
  }

  // Broad draped torso & layered robe lapel fold
  const torso = new THREE.Mesh(torsoGeo, statueGoldMat);
  torso.scale.set(1.05, 1.0, 0.82);
  const lapel = new THREE.Mesh(lapelGeo, goldLeafMat);
  const neckCollar = new THREE.Mesh(neckCollarGeo, goldWarmGlowMat);
  neckCollar.rotation.set(Math.PI * 0.62, 0, Math.PI);
  neckCollar.position.set(0, 2.18, 0.28);
  statueGrp.add(torso, lapel, neckCollar);
  for (let i = 0; i < 7; i++) {
    const a = -0.9 + (i / 6) * 1.8;
    const pBead = new THREE.Mesh(pectoralPearlGeo, i === 3 ? crownJewelBlueMat : goldLeafMat);
    pBead.position.set(Math.sin(a) * 0.46, 2.02 - Math.cos(a) * 0.18, 0.52 + Math.cos(a) * 0.12);
    statueGrp.add(pBead);
  }

  // Wide monastic sleeves & serene mudra hands cradling the golden Ruyi scepter
  const armL = new THREE.Mesh(sleeveGeo, statueGoldMat);
  armL.position.set(-0.74, 1.72, 0.16);
  armL.rotation.set(0.32, 0, -0.34);
  const armR = new THREE.Mesh(sleeveGeo, statueGoldMat);
  armR.position.set(0.74, 1.72, 0.16);
  armR.rotation.set(0.32, 0, 0.34);
  const handL = new THREE.Mesh(handGeo, statueGoldMat);
  handL.position.set(-0.44, 1.38, 0.58);
  const handR = new THREE.Mesh(handGeo, statueGoldMat);
  handR.position.set(0.36, 1.86, 0.62);
  statueGrp.add(armL, armR, handL, handR);

  // Serene sculpted head, indigo-gold hair curls, elongated ears, white-pearl urna & 5-leaf Five-Buddha Crown (`五佛宝冠`)
  const head = new THREE.Mesh(headGeo, statueGoldMat);
  head.scale.set(0.94, 1.08, 0.94);
  head.position.set(0, 3.04, 0.04);
  const hairCap = new THREE.Mesh(hairCapGeo, statueHairMat);
  hairCap.scale.set(0.96, 1.04, 0.96);
  hairCap.position.set(0, 3.12, 0.02);
  const ushnisha = new THREE.Mesh(ushnishaGeo, statueHairMat);
  ushnisha.position.set(0, 3.6, 0.02);
  const urna = new THREE.Mesh(urnaGeo, pearlWhiteMat);
  urna.position.set(0, 3.14, 0.45);
  statueGrp.add(head, hairCap, ushnisha, urna);
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earLobeGeo, statueGoldMat);
    ear.position.set(side * 0.44, 2.86, 0.02);
    statueGrp.add(ear);
  }
  for (let i = 0; i < 5; i++) {
    const a = -0.82 + (i / 4) * 1.64;
    const leaf = new THREE.Mesh(crownLeafGeo, goldLeafMat);
    leaf.position.set(Math.sin(a) * 0.42, 3.36, Math.cos(a) * 0.42 + 0.04);
    leaf.rotation.y = a;
    leaf.scale.set(i === 2 ? 1.2 : 0.95, i === 2 ? 1.28 : 0.96, 1);
    const jewel = new THREE.Mesh(jewelGeo, i === 2 ? crownJewelBlueMat : goldWarmGlowMat);
    jewel.position.set(Math.sin(a) * 0.46, 3.55 + (i === 2 ? 0.08 : 0), Math.cos(a) * 0.46 + 0.04);
    statueGrp.add(leaf, jewel);
  }

  if (!isDizang) {
    // Sculpted S-curved Golden Ruyi Wisdom Scepter (`灵芝弯柄金如意`) resting across Manjushri's chest
    const ruyiCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, stH + 3.05, altarZ + 0.54),
      new THREE.Vector3(-0.18, stH + 3.42, altarZ + 0.64),
      new THREE.Vector3(0.28, stH + 3.92, altarZ + 0.68),
      new THREE.Vector3(0.7, stH + 4.38, altarZ + 0.64),
    ]);
    const ruyiGeo = new THREE.TubeGeometry(ruyiCurve, 22, 0.052, 10, false);
    const ruyiCloudGeo = new THREE.SphereGeometry(0.16, 14, 10);
    const tasselGeo = new THREE.ConeGeometry(0.058, 0.36, 10);
    geometries.push(ruyiGeo, ruyiCloudGeo, tasselGeo);
    const ruyiMesh = new THREE.Mesh(ruyiGeo, goldWarmGlowMat);
    const ruyiHead = new THREE.Mesh(ruyiCloudGeo, goldLeafMat);
    ruyiHead.position.set(0.74, stH + 4.41, altarZ + 0.64);
    ruyiHead.scale.set(1.38, 0.72, 0.62);
    const ruyiTassel = new THREE.Mesh(tasselGeo, deskCrimsonMat);
    ruyiTassel.position.set(-0.58, stH + 2.86, altarZ + 0.54);
    parent.add(ruyiMesh, ruyiHead, ruyiTassel);
  } else {
    // Luminous wishing pearl (`摩尼宝珠`) cradled in Dizang's left palm
    const pearlOrbGeo = new THREE.SphereGeometry(0.16, 18, 14);
    const pearlHaloGeo = new THREE.TorusGeometry(0.22, 0.022, 8, 24);
    const staffShaftGeo = new THREE.CylinderGeometry(0.042, 0.048, 3.85, 12);
    const staffCapGeo = new THREE.TorusGeometry(0.3, 0.036, 10, 26);
    const staffRingGeo = new THREE.TorusGeometry(0.075, 0.015, 8, 16);
    const staffSpireGeo = new THREE.ConeGeometry(0.095, 0.42, 10);
    geometries.push(pearlOrbGeo, pearlHaloGeo, staffShaftGeo, staffCapGeo, staffRingGeo, staffSpireGeo);

    const pearlOrb = new THREE.Mesh(pearlOrbGeo, coveWarmMat);
    pearlOrb.position.set(-0.44, seatTopY + 1.56, altarZ + 0.62);
    const pearlHalo = new THREE.Mesh(pearlHaloGeo, goldLeafMat);
    pearlHalo.position.set(-0.44, seatTopY + 1.56, altarZ + 0.62);
    parent.add(pearlOrb, pearlHalo);

    // Tall ornate gilded six-ring Khakkhara pewter staff (`六环金锡杖`) held vertically in right hand
    const sx = 0.56;
    const sz = altarZ + 0.64;
    const shaft = new THREE.Mesh(staffShaftGeo, goldLeafMat);
    shaft.position.set(sx, seatTopY + 1.98, sz);
    const capLoop = new THREE.Mesh(staffCapGeo, goldWarmGlowMat);
    capLoop.scale.set(0.86, 1.32, 1);
    capLoop.position.set(sx, seatTopY + 4.18, sz);
    const capSpire = new THREE.Mesh(staffSpireGeo, goldLeafMat);
    capSpire.position.set(sx, seatTopY + 4.76, sz);
    const capNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.2, 12), goldLeafMat);
    geometries.push(capNeck.geometry);
    capNeck.position.set(sx, seatTopY + 3.82, sz);
    parent.add(shaft, capLoop, capSpire, capNeck);
    for (const side of [-1, 1] as const) {
      for (const ry of [3.98, 4.18, 4.38]) {
        const ring = new THREE.Mesh(staffRingGeo, goldLeafMat);
        ring.position.set(sx + side * 0.24, seatTopY + ry, sz);
        ring.rotation.y = Math.PI * 0.5;
        parent.add(ring);
      }
    }
  }

  // --- 6) Grand Altar Pillars + Outer Nave Colonnade (`四根金柱 + 抱柱楹联`) ---
  const pColGeo = createEntasisColumnGeometry(0.3, wallH - 0.1, 0.92, 14);
  const collarGeo = new THREE.CylinderGeometry(0.36, 0.39, 0.52, 14);
  const topBandGeo = new THREE.CylinderGeometry(0.34, 0.32, 0.22, 14);
  const drumGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.24, 14);
  geometries.push(pColGeo, collarGeo, topBandGeo, drumGeo);
  const placeColumn = (id: string, cx: number, cz: number) => {
    const col = new THREE.Mesh(pColGeo, walnutRichMat);
    col.position.set(cx, stH, cz);
    const drum = new THREE.Mesh(drumGeo, mats.whiteMarble);
    drum.position.set(cx, stH + 0.12, cz);
    const baseC = new THREE.Mesh(collarGeo, bronzeAntiqueMat);
    baseC.position.set(cx, stH + 0.42, cz);
    const topC = new THREE.Mesh(topBandGeo, goldLeafMat);
    topC.position.set(cx, stH + wallH - 0.65, cz);
    parent.add(col, drum, baseC, topC);
    // Decorative timber bracket corbels (`雀替`) meeting the overhead tie beams
    addBox(parent, geometries, 1.35, 0.28, 0.22, cx, ceilY - 0.52, cz, rosewoodSatinMat);
    addBox(parent, geometries, 0.22, 0.28, 1.35, cx, ceilY - 0.52, cz, rosewoodSatinMat);
    colliders.push(
      localBoxToWorldCollider(id, anchor, rotYDeg, cx - 0.44, cx + 0.44, cz - 0.44, cz + 0.44, stH, stH + wallH, "pillar"),
    );
  };
  const pSpreadX = isCompact ? 3.85 : 4.65;
  const pZ = altarZ + (isCompact ? 2.35 : 2.85);
  const outerColX = isCompact ? 6.9 : 9.8;
  const outerColSouthZ = isCompact ? 3.1 : 4.2;
  for (const side of [-1, 1] as const) {
    placeColumn(`COL_${hallId}_ALTAR_P_${side}`, side * pSpreadX, pZ);
    placeColumn(`COL_${hallId}_NAVE_OUT_${side}_N`, side * outerColX, pZ);
    placeColumn(`COL_${hallId}_NAVE_OUT_${side}_S`, side * outerColX, outerColSouthZ);
  }
  if (!isDizang) {
    // Keep iconic black-lacquer gold-calligraphy vertical couplets unobstructed on twin altar pillars!
    addPillarCouplets(parent, geometries, "#05W_INNER", pSpreadX, stH + 1.05, 5.2, pZ + 0.34, mats);
  } else {
    // Black-lacquer gold-calligraphy vow scrolls on #05 altar pillars (kept separate from exterior couplet material prefix)
    const makeVowScrollMat = (chars: string) => {
      const tex = makeTex(128, 768, (ctx, w, h) => {
        ctx.fillStyle = "#16110e";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#dfb550";
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = "#f4d478";
        ctx.font = "bold 56px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = [...chars];
        const step = (h - 90) / arr.length;
        arr.forEach((ch, idx) => ctx.fillText(ch, w * 0.5, 45 + step * (idx + 0.5)));
      });
      return trackMat(new THREE.MeshStandardMaterial({
        ...(tex ? { map: tex } : { color: 0x16110e }),
        roughness: 0.42, metalness: 0.25,
      }));
    };
    const scrollPlaneGeo = new THREE.PlaneGeometry(0.56, 5.0);
    geometries.push(scrollPlaneGeo);
    const leftScroll = new THREE.Mesh(scrollPlaneGeo, makeVowScrollMat("地狱不空誓不成佛"));
    leftScroll.position.set(-pSpreadX, stH + 3.65, pZ + 0.35);
    const rightScroll = new THREE.Mesh(scrollPlaneGeo, makeVowScrollMat("众生度尽方证菩提"));
    rightScroll.position.set(pSpreadX, stH + 3.65, pZ + 0.35);
    parent.add(leftScroll, rightScroll);
  }

  // --- 7) Carved Dark-Wood Openwork Balustrade (`木雕回纹围栏`) w/ Gilded Lotus Finials ---
  const railZ = altarZ + 1.65;
  const finialGeo = new THREE.SphereGeometry(0.08, 10, 8);
  geometries.push(finialGeo);
  for (const side of [-1, 1] as const) {
    const rx0 = side * 1.5;
    const rx1 = side * 4.25;
    const rLen = Math.abs(rx1 - rx0);
    const rMidX = (rx0 + rx1) * 0.5;
    addBox(parent, geometries, rLen, 0.11, 0.15, rMidX, stH + 1.24, railZ, walnutRichMat);
    addBox(parent, geometries, rLen, 0.08, 0.12, rMidX, stH + 0.96, railZ, rosewoodSatinMat);
    addBox(parent, geometries, rLen, 0.12, 0.14, rMidX, stH + 0.38, railZ, walnutRichMat);
    for (let i = 0; i <= 5; i++) {
      const bx = rx0 + (rx1 - rx0) * (i / 5);
      const isPost = i === 0 || i === 5;
      addBox(parent, geometries, isPost ? 0.13 : 0.075, isPost ? 1.32 : 0.88, isPost ? 0.13 : 0.075, bx, stH + (isPost ? 0.66 : 0.8), railZ, walnutRichMat);
      if (isPost) {
        const fin = new THREE.Mesh(finialGeo, goldLeafMat);
        fin.position.set(bx, stH + 1.38, railZ);
        parent.add(fin);
      }
    }
  }

  // --- 8) Twin Lush Magenta Phalaenopsis Orchid Pots (`蝴蝶兰盆栽`) ---
  const petalOrchidGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const leafBladeGeo = new THREE.BoxGeometry(0.12, 0.03, 0.44);
  geometries.push(petalOrchidGeo, leafBladeGeo);
  for (const side of [-1, 1] as const) {
    const ox = side * 2.42;
    const oz = altarZ + 1.12;
    const potPts = [
      new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.28, 0.24),
      new THREE.Vector2(0.32, 0.36), new THREE.Vector2(0.27, 0.38), new THREE.Vector2(0, 0.32),
    ];
    const potGeo = new THREE.LatheGeometry(potPts, 16);
    geometries.push(potGeo);
    const potStand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.46, 12), walnutRichMat);
    geometries.push(potStand.geometry);
    potStand.position.set(ox, stH + 0.23, oz);
    const pot = new THREE.Mesh(potGeo, ceramicBowlMat);
    pot.position.set(ox, stH + 0.46, oz);
    parent.add(potStand, pot);
    // Arching basal glossy green leaves
    for (let l = 0; l < 6; l++) {
      const a = (l / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(leafBladeGeo, l % 2 === 0 ? leafDarkMat : leafMidMat);
      blade.position.set(ox + Math.sin(a) * 0.22, stH + 0.88, oz + Math.cos(a) * 0.22);
      blade.rotation.set(0.36, a, 0);
      parent.add(blade);
    }
    // Twin curved flowering spikes carrying magenta butterfly blossom clusters
    for (const sDir of [-1, 1] as const) {
      const spike = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ox + sDir * 0.08, stH + 0.82, oz),
        new THREE.Vector3(ox + sDir * 0.24, stH + 1.24, oz + 0.08),
        new THREE.Vector3(ox + sDir * 0.44, stH + 1.38, oz + 0.18),
      ]);
      const spikeGeo = new THREE.TubeGeometry(spike, 12, 0.018, 6, false);
      geometries.push(spikeGeo);
      parent.add(new THREE.Mesh(spikeGeo, stemMat));
      for (let b = 0; b < 5; b++) {
        const pt = spike.getPoint(0.32 + b * 0.16);
        const bm = b % 2 === 0 ? orchidMagentaMat : orchidLightMat;
        const fl = new THREE.Mesh(petalOrchidGeo, bm);
        fl.scale.set(1.25, 0.9, 0.35);
        fl.position.set(pt.x + (b % 2 === 0 ? 0.06 : -0.06), pt.y, pt.z + 0.04);
        fl.rotation.y = sDir * 0.35;
        parent.add(fl);
      }
    }
  }

  // --- 9) Rosewood Upturned-Scroll Offering Table (`红木翘头雕花供案`) w/ Brocade Valance ---
  const tZ = altarZ + 2.65; // -1.67m
  addGrandRosewoodOfferingTable(parent, geometries, stH, tZ, hallId, anchor, rotYDeg, colliders, {
    rosewoodSatinMat,
    walnutRichMat,
    darkLacquerMat,
    goldLeafMat,
    altarValanceMat,
    bronzeAntiqueMat,
    burnerInscribedMat,
    ashMat,
    grainGoldMat,
    flameGlowMat,
    candleRedMat,
    leafDarkMat,
    leafMidMat,
    pearlWhiteMat,
    blossomPinkMat,
    silverPewterMat,
    melonMat,
    waterMat,
    orangeMat,
    peachMat,
  });

  // --- 10) Flanking Ceremonial Sanctuary Furnishings (matching reference photo!) ---
  // Left foreground square chime/incense cabinet (`铜磬香柜`)
  const chX = isCompact ? -5.2 : -5.85;
  addBox(parent, geometries, 0.98, 0.94, 0.96, chX, stH + 0.47, tZ, walnutRichMat);
  addBox(parent, geometries, 1.06, 0.08, 1.04, chX, stH + 0.96, tZ, rosewoodSatinMat);
  addBox(parent, geometries, 0.38, 0.09, 0.38, chX, stH + 1.04, tZ, deskCrimsonMat);
  const chimeGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.2, 16, 1, true);
  geometries.push(chimeGeo);
  const chime = new THREE.Mesh(chimeGeo, bronzeAntiqueMat);
  chime.position.set(chX, stH + 1.18, tZ);
  parent.add(chime);
  colliders.push(
    localBoxToWorldCollider(`COL_${hallId}_CHIME_CAB`, anchor, rotYDeg, chX - 0.56, chX + 0.56, tZ - 0.55, tZ + 0.55, stH, stH + 1.25, "prop"),
  );

  // Right foreground crimson-draped blessing registration desk (`祈福登记桌` + `功德簿`)
  const rgX = isCompact ? 5.38 : 6.05;
  addBox(parent, geometries, 1.48, 0.88, 0.96, rgX, stH + 0.44, tZ, deskCrimsonMat);
  addBox(parent, geometries, 1.56, 0.06, 1.04, rgX, stH + 0.89, tZ, rosewoodSatinMat);
  addBox(parent, geometries, 0.64, 0.05, 0.44, rgX - 0.14, stH + 0.94, tZ + 0.08, paperCreamMat);
  addBox(parent, geometries, 0.2, 0.04, 0.12, rgX + 0.38, stH + 0.94, tZ - 0.12, darkLacquerMat);
  colliders.push(
    localBoxToWorldCollider(`COL_${hallId}_REG_DESK`, anchor, rotYDeg, rgX - 0.82, rgX + 0.82, tZ - 0.55, tZ + 0.55, stH, stH + 1.0, "prop"),
  );

  // East & West wing carved scripture chanting tables (`经案`), yellow sutra stacks & meditation benches (`禅凳`)
  const tableXs = isCompact ? bw * 0.5 - 1.45 : 13.5;
  const tableZs = isCompact ? [-1.6, 1.8] : [-1.2, 2.8];
  const tableLen = isCompact ? 2.2 : 2.8;
  for (const side of [-1, 1] as const) {
    for (const tz of tableZs) {
      const tx = side * tableXs;
      addBox(parent, geometries, 1.28, 0.78, tableLen, tx, stH + 0.39, tz, walnutRichMat);
      addBox(parent, geometries, 1.36, 0.07, tableLen + 0.1, tx, stH + 0.81, tz, rosewoodSatinMat);
      addBox(parent, geometries, 0.48, 0.12, 0.68, tx, stH + 0.9, tz - 0.55, bannerSaffronMat);
      addBox(parent, geometries, 0.48, 0.12, 0.68, tx, stH + 0.9, tz + 0.55, bannerSaffronMat);
      // Low matching bench beside table
      addBox(parent, geometries, 0.54, 0.42, tableLen - 0.35, tx - side * 1.12, stH + 0.21, tz, walnutRichMat);
      colliders.push(
        localBoxToWorldCollider(`COL_${hallId}_DESK_${side}_${tz}`, anchor, rotYDeg, tx - 0.76, tx + 0.76, tz - tableLen * 0.52, tz + tableLen * 0.52, stH, stH + 0.95, "prop"),
      );
    }
  }

  // --- 11) Hanging Embroidered Silk Banners (`幢幡`) + Palace Lanterns (`宫灯`) ---
  const bannerGeo = new THREE.PlaneGeometry(0.82, isCompact ? 3.0 : 3.6);
  const bannerTriGeo = new THREE.ConeGeometry(0.41, 0.55, 3);
  geometries.push(bannerGeo, bannerTriGeo);
  const bannerPairs: Array<[number, THREE.Material]> = isCompact
    ? [[-2.4, bannerSaffronMat], [1.2, bannerIndigoMat]]
    : [[-3.6, bannerSaffronMat], [1.6, bannerIndigoMat]];
  const bannerX = isCompact ? 5.25 : 7.25;
  for (const side of [-1, 1] as const) {
    for (const [bz, bMat] of bannerPairs) {
      const bx = side * bannerX;
      addBox(parent, geometries, 0.98, 0.14, 0.14, bx, ceilY - 0.48, bz, goldLeafMat);
      const bCloth = new THREE.Mesh(bannerGeo, bMat);
      bCloth.position.set(bx, ceilY - (isCompact ? 2.05 : 2.35), bz);
      const bTail = new THREE.Mesh(bannerTriGeo, goldLeafMat);
      bTail.rotation.x = Math.PI;
      bTail.position.set(bx, ceilY - (isCompact ? 3.8 : 4.4), bz);
      parent.add(bCloth, bTail);
    }
  }

  // 4 ornate hexagonal palace lanterns suspended high in flanking aisles (keeps both altar couplets & central statue unobstructed!)
  const hangLanternXs = isCompact ? [5.0, 7.6] : [6.4, 10.8];
  const hangLanternZ = isCompact ? 0.9 : 1.35;
  for (const side of [-1, 1] as const) {
    addHangingPalaceLantern(parent, geometries, side * hangLanternXs[0], ceilY - 2.35, hangLanternZ, mats, disposeFns);
    addHangingPalaceLantern(parent, geometries, side * hangLanternXs[1], ceilY - 2.35, hangLanternZ, mats, disposeFns);
  }
  // Twin tall standing wooden-frame floor palace lanterns flanking the inner doorway nave
  const floorLampX = isCompact ? 4.9 : 6.4;
  const floorLampZ = isCompact ? 4.35 : 5.65;
  for (const side of [-1, 1] as const) {
    const lx = side * floorLampX;
    const lz = floorLampZ;
    addBox(parent, geometries, 0.58, 0.18, 0.58, lx, stH + 0.09, lz, mats.whiteMarble);
    addBox(parent, geometries, 0.16, 1.72, 0.16, lx, stH + 1.02, lz, walnutRichMat);
    const lGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.62, 6), mats.lanternGlow);
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 6), rosewoodSatinMat);
    geometries.push(lGlow.geometry, lRoof.geometry);
    lGlow.position.set(lx, stH + 2.12, lz);
    lRoof.position.set(lx, stH + 2.54, lz);
    parent.add(lGlow, lRoof);
    colliders.push(
      localBoxToWorldCollider(`COL_${hallId}_FLOOR_LAMP_${side}`, anchor, rotYDeg, lx - 0.36, lx + 0.36, lz - 0.36, lz + 0.36, stH, stH + 2.7, "prop"),
    );
  }

  // --- 12) Paired Rows of Kneeling Prayer Cushions (leaves central offering station clear!) ---
  const cushionPositions: Array<[number, number]> = isCompact
    ? [
        [-2.75, 3.24], [-1.45, 3.24], [1.45, 3.24], [2.75, 3.24],
        [-2.75, 4.72], [-1.45, 4.72], [0, 4.72], [1.45, 4.72], [2.75, 4.72],
      ]
    : [
        [-3.1, 4.32], [-1.65, 4.32], [1.65, 4.32], [3.1, 4.32],
        [-3.1, 6.05], [-1.65, 6.05], [0, 6.05], [1.65, 6.05], [3.1, 6.05],
      ];
  addPrayerCushions(parent, geometries, cushionPositions, stH + 0.076, mats);

  // --- 13) Warm sanctuary glow supplied by glowing palace lanterns + dynamic scene PointLight (zero static light bloat!) ---

  if (disposeFns) {
    disposeFns.push(() => {
      localMats.forEach((m) => m.dispose());
      localTexs.forEach((t) => t.dispose());
    });
  }
}

/**
 * Museum-grade solemn Buddhist sanctuary interior tailored for side halls
 * (#06 祖师殿, #07 伽蓝殿, #08 药师殿, #09 普贤殿, #12 禅修堂, #14 罗汉堂, #15 祖堂),
 * matching the refined dignity of #05W 大文殊殿 & #04 观音殿:
 * - Burnished Imperial Jinzhuan tile floor + burgundy-gold brocade central aisle carpet
 * - Full floor-to-ceiling satin walnut paneling on ALL 4 walls (zero bare plaster inside!)
 * - Coffered dark-walnut ceiling w/ rafters, indirect warm amber cove uplights & octagonal gilded caisson dome
 * - Multi-layer golden flame-scroll mandorla + double-lotus Sumeru throne elevating the hall's statue
 * - Crimson-gold brocade offering altar w/ inscribed censer, candles, lotus vases, offerings & floor lanterns
 * - Hall-specific sacred furnishings + warm non-shadow sanctuary lighting!
 */
function addSolemnSideHallSanctuaryInterior(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  doorW: number,
  doorH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
  hallId: string,
  disposeFns?: Array<() => void>,
) {
  const altarZ = -bd * 0.24;
  const tblZ = altarZ + Math.min(2.6, Math.max(2.0, bd * 0.18));
  const backPanelZ = -bd * 0.5 + 0.34;
  const ceilY = stH + wallH - 0.14;
  const isEmerald = hallId === "#08";
  const isMeditation = hallId === "#12";
  const isAncestral = hallId === "#15" || hallId === "#06";
  const localMats: THREE.Material[] = [];
  const localTexs: THREE.Texture[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => { localMats.push(m); return m; };
  const makeTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture | null => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    if (ctx) draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    localTexs.push(t);
    return t;
  };
  const makeRepTex = (w: number, h: number, rx: number, ry: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const t = makeTex(w, h, draw);
    if (t) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; }
    return t;
  };

  // Burnished Imperial Jinzhuan tile floor (`御窑金砖`)
  const jzTex = makeRepTex(256, 256, 6, 4, (ctx, w, h) => {
    ctx.fillStyle = "#241b16"; ctx.fillRect(0, 0, w, h);
    const shades = ["#382b23", "#31251e", "#3d2f26", "#2e231c"];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = shades[(r * 3 + c) % 4];
        ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
        ctx.strokeStyle = "rgba(178,136,84,0.16)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * 64 + 3, r * 64 + 3, 58, 58);
      }
    }
  });
  const floorMat = trackMat(new THREE.MeshStandardMaterial({
    ...(jzTex ? { map: jzTex } : { color: 0x342820 }), roughness: 0.36, metalness: 0.1,
  }));

  // Satin vertical-grain walnut paneling
  const walTex = makeRepTex(256, 256, 2, 1, (ctx, w, h) => {
    ctx.fillStyle = "#3c2214"; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) {
      const a = 0.05 + (Math.sin(x * 0.11) * 0.5 + 0.5) * 0.08;
      ctx.fillStyle = x % 4 === 0 ? `rgba(116,66,32,${a})` : `rgba(20,10,5,${a * 1.1})`;
      ctx.fillRect(x, 0, 2, h);
    }
    for (let b = 0; b < 2; b++) {
      const x0 = b * 128 + 10;
      ctx.strokeStyle = "#221108"; ctx.lineWidth = 5; ctx.strokeRect(x0, 14, 108, h - 28);
      ctx.strokeStyle = "rgba(196,136,68,0.28)"; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 6, 20, 96, h - 40);
    }
  });
  const walnutPanelMat = trackMat(new THREE.MeshStandardMaterial({
    ...(walTex ? { map: walTex } : { color: 0x3c2214 }), roughness: 0.5, metalness: 0.05,
  }));
  const walnutRichMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x351e11, roughness: 0.52, metalness: 0.04 }));
  const rosewoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c2413, roughness: 0.34, metalness: 0.08 }));
  const darkLacquerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.28, metalness: 0.16 }));
  const goldLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.9 }));
  const goldWarmGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffd67a, emissive: isEmerald ? 0x2f9b86 : 0xd98a1e, emissiveIntensity: 0.38, roughness: 0.3, metalness: 0.72,
  }));
  const coveWarmMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff0cc, emissive: 0xffb858, emissiveIntensity: 0.9, roughness: 0.4,
  }));
  const flameGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff2a8, emissive: 0xff8c1a, emissiveIntensity: 1.4, roughness: 0.2,
  }));

  // Burgundy-gold brocade central aisle carpet
  const carpetTex = makeRepTex(192, 384, 1, 2.2, (ctx, w, h) => {
    ctx.fillStyle = isMeditation ? "#4a1f16" : "#5f1116";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d9a84a"; ctx.lineWidth = 9; ctx.strokeRect(7, 2, w - 14, h - 4);
    ctx.strokeStyle = "rgba(232,196,106,0.42)"; ctx.lineWidth = 2.5;
    for (let cy = 64; cy < h; cy += 128) {
      ctx.beginPath(); ctx.arc(w * 0.5, cy, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * 0.5, cy, 14, 0, Math.PI * 2); ctx.stroke();
    }
  });
  const carpetMat = trackMat(new THREE.MeshStandardMaterial({
    ...(carpetTex ? { map: carpetTex } : { color: 0x5f1116 }), roughness: 0.88, metalness: 0.04,
  }));

  // Carved radial flame-scroll mandorla relief
  const mandTex = makeTex(384, 480, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, 16, w * 0.5, h * 0.5, w * 0.6);
    if (isEmerald) {
      grad.addColorStop(0, "#d7fff6"); grad.addColorStop(0.28, "#38b3a0");
      grad.addColorStop(0.65, "#195e82"); grad.addColorStop(1, "#0f2e4e");
    } else {
      grad.addColorStop(0, "#fff0a8"); grad.addColorStop(0.3, "#f0bd48");
      grad.addColorStop(0.68, "#c8891c"); grad.addColorStop(1, "#87540c");
    }
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,244,186,0.52)"; ctx.lineWidth = 2.5;
    for (const r of [65, 96, 128, 160]) {
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.48, r * 0.85, r * 1.12, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + Math.cos(a) * 44, h * 0.48 + Math.sin(a) * 58);
      ctx.lineTo(w * 0.5 + Math.cos(a) * 168, h * 0.48 + Math.sin(a) * 212);
      ctx.stroke();
    }
  });
  const mandMat = trackMat(new THREE.MeshStandardMaterial({
    ...(mandTex ? { map: mandTex } : { color: isEmerald ? 0x2a8c84 : 0xe2ae3c }),
    emissive: isEmerald ? 0x165e64 : 0x995e10, emissiveIntensity: 0.28, roughness: 0.26, metalness: 0.82,
  }));

  // Crimson-gold brocade altar valance
  const valTex = makeTex(384, 96, (ctx, w, h) => {
    ctx.fillStyle = isEmerald ? "#173c5c" : "#7a1218";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e6b850"; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = "#d9a23d"; ctx.fillRect(0, h - 10, w, 10);
    for (let cx = 48; cx < w; cx += 72) {
      ctx.beginPath(); ctx.arc(cx, h * 0.46, 20, 0, Math.PI * 2); ctx.stroke();
    }
  });
  const valanceMat = trackMat(new THREE.MeshStandardMaterial({
    ...(valTex ? { map: valTex } : { color: 0x7a1218 }), roughness: 0.72, metalness: 0.14,
  }));

  // Lotus-wheel vertical silk banner texture
  const makeBannerMat = (bgHex: string, acHex: string) => {
    const tex = makeTex(128, 384, (ctx, w, h) => {
      ctx.fillStyle = bgHex; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = acHex; ctx.lineWidth = 7; ctx.strokeRect(6, 6, w - 12, h - 12);
      for (const cy of [74, 168, 262, 336]) {
        ctx.beginPath(); ctx.arc(w * 0.5, cy, 24, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(w * 0.5, cy, 10, 0, Math.PI * 2); ctx.stroke();
      }
    });
    return trackMat(new THREE.MeshStandardMaterial({
      ...(tex ? { map: tex } : { color: bgHex }), roughness: 0.72, metalness: 0.12, side: THREE.DoubleSide,
    }));
  };
  const bannerMat = makeBannerMat(
    isEmerald ? "#163b5c" : hallId === "#12" ? "#26314a" : "#8b191d",
    "#edc862",
  );
  const bannerGoldMat = makeBannerMat("#a56c16", "#f4d170");

  // 1) Burnished Jinzhuan floor & burgundy-gold central carpet (clean +38mm vertical clearance!)
  addBox(parent, geometries, bw - 0.56, 0.04, bd - 0.56, 0, stH + 0.022, 0, floorMat);
  const carpetLen = Math.max(3.6, (bd * 0.5 - 0.5) - (tblZ + 0.65));
  const carpetCZ = ((bd * 0.5 - 0.5) + (tblZ + 0.65)) * 0.5;
  addBox(parent, geometries, Math.min(3.6, doorW * 0.76), 0.025, carpetLen, 0, stH + 0.068, carpetCZ, carpetMat);

  // 2) Full floor-to-ceiling satin walnut paneling on ALL 4 walls (ZERO bare plaster inside!)
  // Rear wall (North)
  addBox(parent, geometries, bw - 0.6, wallH, 0.18, 0, stH + wallH * 0.5, backPanelZ, walnutPanelMat);
  addBox(parent, geometries, bw - 0.6, 0.22, 0.3, 0, stH + 0.13, backPanelZ + 0.07, darkLacquerMat);
  addBox(parent, geometries, bw - 0.6, 1.24, 0.26, 0, stH + 0.62, backPanelZ + 0.06, rosewoodMat);
  addBox(parent, geometries, bw - 0.6, 0.08, 0.3, 0, stH + 1.28, backPanelZ + 0.08, goldLeafMat);
  addBox(parent, geometries, bw - 0.6, 0.34, 0.34, 0, stH + wallH - 0.26, backPanelZ + 0.1, mats.cinnabarWood);
  addBox(parent, geometries, bw - 0.6, 0.08, 0.36, 0, stH + wallH - 0.45, backPanelZ + 0.12, goldLeafMat);
  // East & West side walls + pilasters + glowing wall sconces
  for (const side of [-1, 1] as const) {
    const wx = side * (bw * 0.5 - 0.34);
    const inDir = (side > 0 ? -1 : 1) as 1 | -1;
    addBox(parent, geometries, 0.14, wallH, bd - 0.56, wx + inDir * 0.02, stH + wallH * 0.5, 0, walnutPanelMat);
    addBox(parent, geometries, 0.22, 0.22, bd - 0.56, wx + inDir * 0.06, stH + 0.13, 0, darkLacquerMat);
    addBox(parent, geometries, 0.18, 1.24, bd - 0.56, wx + inDir * 0.05, stH + 0.62, 0, rosewoodMat);
    addBox(parent, geometries, 0.22, 0.08, bd - 0.56, wx + inDir * 0.07, stH + 1.28, 0, goldLeafMat);
    addBox(parent, geometries, 0.24, 0.34, bd - 0.56, wx + inDir * 0.08, stH + wallH - 0.26, 0, mats.cinnabarWood);
    addBox(parent, geometries, 0.26, 0.08, bd - 0.56, wx + inDir * 0.1, stH + wallH - 0.45, 0, goldLeafMat);
    for (const pz of [-bd * 0.32, 0, bd * 0.32]) {
      addBox(parent, geometries, 0.24, wallH, 0.28, wx + inDir * 0.09, stH + wallH * 0.5, pz, walnutRichMat);
    }
    for (const sz of [-bd * 0.18, bd * 0.18]) {
      addBox(parent, geometries, 0.12, 0.2, 0.18, wx + inDir * 0.22, stH + 3.2, sz, goldLeafMat);
      const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.3, 8), coveWarmMat);
      geometries.push(sg.geometry);
      sg.position.set(wx + inDir * 0.26, stH + 3.42, sz);
      parent.add(sg);
    }
  }
  // Inner front (South) wall panels flanking the wide 4-panel doorway + header lintel
  const fz = bd * 0.5 - 0.34;
  const fSegW = Math.max(0.8, (bw - doorW) * 0.5 - 0.38);
  for (const side of [-1, 1] as const) {
    const fx = side * (doorW * 0.5 + fSegW * 0.5 + 0.06);
    addBox(parent, geometries, fSegW, wallH, 0.14, fx, stH + wallH * 0.5, fz - 0.02, walnutPanelMat);
    addBox(parent, geometries, fSegW, 1.24, 0.18, fx, stH + 0.62, fz - 0.04, rosewoodMat);
    addBox(parent, geometries, fSegW, 0.08, 0.22, fx, stH + 1.28, fz - 0.06, goldLeafMat);
    addBox(parent, geometries, fSegW, 0.34, 0.24, fx, stH + wallH - 0.26, fz - 0.07, mats.cinnabarWood);
  }
  if (wallH > doorH + 0.2) {
    const hH = wallH - doorH;
    addBox(parent, geometries, doorW + 0.24, hH, 0.16, 0, stH + doorH + hH * 0.5, fz - 0.02, walnutPanelMat);
  }

  // 3) Coffered Dark-Walnut Ceiling, Warm Amber Cove Uplights & Octagonal Gilded Caisson Dome (`八角鎏金藻井`)
  addBox(parent, geometries, bw - 0.4, 0.2, bd - 0.4, 0, ceilY + 0.32, 0, walnutRichMat);
  addBox(parent, geometries, bw - 0.6, 0.12, bd - 0.6, 0, ceilY + 0.04, 0, mats.cofferedWoodCeiling);
  for (const bz of [-bd * 0.24, 0.0, bd * 0.24]) {
    addBox(parent, geometries, bw - 0.7, 0.36, 0.34, 0, ceilY - 0.16, bz, walnutRichMat);
    addBox(parent, geometries, bw - 0.7, 0.06, 0.38, 0, ceilY - 0.35, bz, goldLeafMat);
    if (bz === 0.0) {
      addBox(parent, geometries, bw - 1.2, 0.08, 0.1, 0, ceilY - 0.06, bz + 0.22, coveWarmMat);
      addBox(parent, geometries, bw - 1.2, 0.08, 0.1, 0, ceilY - 0.06, bz - 0.22, coveWarmMat);
    }
  }
  const cOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.05, 0.24, 8), walnutRichMat);
  const cGoldRim = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.13, 8, 8), goldLeafMat);
  const cInner = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.14, 20), isEmerald ? mandMat : mats.guanyinGoldDome);
  const cJewel = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), goldWarmGlowMat);
  geometries.push(cOuter.geometry, cGoldRim.geometry, cInner.geometry, cJewel.geometry);
  cOuter.position.set(0, ceilY - 0.12, 0.6);
  cGoldRim.rotation.x = Math.PI * 0.5; cGoldRim.position.set(0, ceilY - 0.24, 0.6);
  cInner.position.set(0, ceilY - 0.19, 0.6);
  cJewel.position.set(0, ceilY - 0.32, 0.6);
  parent.add(cOuter, cGoldRim, cInner, cJewel);

  // 4) Monumental Golden Flame-Scroll Mandorla (`火焰莲花大背光`) behind central statue
  const mandW = Math.min(3.0, bw * 0.14);
  const mandH = Math.min(3.2, wallH * 0.44);
  const mandY = stH + 1.05 + mandH * 0.72;
  const mandZ = altarZ - 1.05;
  const mShape = new THREE.Shape();
  mShape.moveTo(0, -mandH * 0.78);
  mShape.bezierCurveTo(mandW * 0.78, -mandH * 0.55, mandW, 0, mandW * 0.72, mandH * 0.52);
  mShape.bezierCurveTo(mandW * 0.45, mandH * 0.88, mandW * 0.18, mandH, 0, mandH * 1.06);
  mShape.bezierCurveTo(-mandW * 0.18, mandH, -mandW * 0.45, mandH * 0.88, -mandW * 0.72, mandH * 0.52);
  mShape.bezierCurveTo(-mandW, 0, -mandW * 0.78, -mandH * 0.55, 0, -mandH * 0.78);
  const mGeo = new THREE.ExtrudeGeometry(mShape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 });
  const mp = mGeo.attributes.position, mu = mGeo.attributes.uv;
  for (let i = 0; i < mp.count; i++) mu.setXY(i, (mp.getX(i) + mandW) / (mandW * 2), (mp.getY(i) + mandH * 0.8) / (mandH * 1.9));
  mu.needsUpdate = true;
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(mandW * 0.52, 0.08, 8, 24), goldWarmGlowMat);
  haloRing.position.set(0, mandY + mandH * 0.25, mandZ + 0.24);
  geometries.push(mGeo, haloRing.geometry);
  const mandMesh = new THREE.Mesh(mGeo, mandMat);
  mandMesh.position.set(0, mandY, mandZ);
  parent.add(mandMesh, haloRing);

  // 5) Sculpted Double-Lotus Sumeru Throne (`雕花双层仰覆莲须弥座`) elevating the hall's statue cleanly to stH + 1.05m!
  addBox(parent, geometries, 3.6, 0.24, 2.55, 0, stH + 0.12, altarZ, walnutRichMat);
  addBox(parent, geometries, 3.45, 0.07, 2.4, 0, stH + 0.27, altarZ, goldLeafMat);
  addBox(parent, geometries, 3.15, 0.48, 2.15, 0, stH + 0.54, altarZ, rosewoodMat);
  for (const fx of [-1.05, 0, 1.05]) {
    addBox(parent, geometries, 0.82, 0.3, 0.07, fx, stH + 0.54, altarZ + 1.09, goldLeafMat);
    addBox(parent, geometries, 0.66, 0.18, 0.09, fx, stH + 0.54, altarZ + 1.1, walnutRichMat);
  }
  addBox(parent, geometries, 3.35, 0.09, 2.3, 0, stH + 0.83, altarZ, goldLeafMat);
  const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.18, 0.22, 18), goldLeafMat);
  geometries.push(lotusBase.geometry);
  lotusBase.position.set(0, stH + 0.96, altarZ);
  parent.add(lotusBase);

  // 6) Crimson-and-Gold Brocade Offering Altar (`庄严供桌`) + Tripod Censer, Candlesticks, Lotus Vases & Fruit Platters
  const tblW = isAncestral ? 5.4 : 4.6;
  addBox(parent, geometries, tblW, 0.9, 1.16, 0, stH + 0.45, tblZ, rosewoodMat, false, true);
  addBox(parent, geometries, tblW + 0.06, 0.46, 1.22, 0, stH + 0.68, tblZ, valanceMat);
  addBox(parent, geometries, tblW + 0.14, 0.08, 1.3, 0, stH + 0.94, tblZ, walnutRichMat);
  const topY = stH + 0.98;
  const cen = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.34, 14), goldLeafMat);
  const emb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), mats.incenseGlow);
  geometries.push(cen.geometry, emb.geometry);
  cen.position.set(0, topY + 0.17, tblZ);
  emb.position.set(0, topY + 0.34, tblZ);
  parent.add(cen, emb);
  for (const s of [-1, 1] as const) {
    addBox(parent, geometries, 0.11, 0.42, 0.11, s * 1.15, topY + 0.21, tblZ, goldLeafMat);
    addBox(parent, geometries, 0.06, 0.16, 0.06, s * 1.15, topY + 0.5, tblZ, mats.cinnabarWood);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), flameGlowMat);
    geometries.push(fl.geometry);
    fl.position.set(s * 1.15, topY + 0.64, tblZ);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.42, 10), goldLeafMat);
    const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mats.lotusPink);
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.13, 10), mats.whiteMarble);
    geometries.push(vase.geometry, blossom.geometry, platter.geometry);
    vase.position.set(s * 1.85, topY + 0.21, tblZ);
    blossom.position.set(s * 1.85, topY + 0.52, tblZ);
    platter.position.set(s * 0.65, topY + 0.07, tblZ + 0.26);
    parent.add(fl, vase, blossom, platter);
  }
  colliders.push(
    localBoxToWorldCollider(`COL_${hallId}_OFFER_TBL`, anchor, rotYDeg, -tblW * 0.5, tblW * 0.5, tblZ - 0.65, tblZ + 0.65, stH, stH + 1.25, "prop"),
  );

  // 7) Twin Standing Gilded Bronze Floor Lanterns (`立地宫灯`) + Hanging Silk Banners (`幢幡`)
  for (const side of [-1, 1] as const) {
    const lx = side * Math.min(4.4, bw * 0.22);
    const lz = altarZ + 0.7;
    addBox(parent, geometries, 0.54, 0.2, 0.54, lx, stH + 0.1, lz, mats.whiteMarble);
    addBox(parent, geometries, 0.15, 1.8, 0.15, lx, stH + 1.02, lz, goldLeafMat);
    addBox(parent, geometries, 0.46, 0.5, 0.46, lx, stH + 2.15, lz, coveWarmMat);
    addBox(parent, geometries, 0.56, 0.1, 0.56, lx, stH + 2.45, lz, rosewoodMat);
    colliders.push(
      localBoxToWorldCollider(`COL_${hallId}_LAMP_${side}`, anchor, rotYDeg, lx - 0.34, lx + 0.34, lz - 0.34, lz + 0.34, stH, stH + 2.55, "prop"),
    );
    // Flowing lotus-wheel vertical hanging banners framing central shrine
    addBox(parent, geometries, 0.06, 2.85, 0.72, side * 3.55, stH + 3.85, tblZ - 0.55, hallId === "#09" ? bannerGoldMat : bannerMat);
    addBox(parent, geometries, 0.09, 0.14, 0.84, side * 3.55, stH + 5.32, tblZ - 0.55, goldLeafMat);
  }

  // 8) Hanging warm palace lanterns flanking the nave
  for (const side of [-1, 1] as const) {
    const hx = side * Math.min(4.2, bw * 0.22);
    const hz = bd * 0.18;
    addBox(parent, geometries, 0.04, 1.25, 0.04, hx, ceilY - 0.75, hz, walnutRichMat);
    addBox(parent, geometries, 0.52, 0.09, 0.52, hx, ceilY - 1.38, hz, rosewoodMat);
    addBox(parent, geometries, 0.42, 0.52, 0.42, hx, ceilY - 1.68, hz, coveWarmMat);
    addBox(parent, geometries, 0.5, 0.08, 0.5, hx, ceilY - 1.98, hz, goldLeafMat);
  }

  // 9) Hall-specific sacred furnishings preserving every hall's authentic Buddhist identity!
  const backZ = backPanelZ + 0.6;
  if (hallId === "#06") {
    for (const side of [-1, 1] as const) {
      for (const mz of [-3.2, 0.2, 3.4]) {
        addBox(parent, geometries, 0.12, 2.6, 1.85, side * (bw * 0.5 - 0.58), stH + 3.05, mz, goldLeafMat);
        addBox(parent, geometries, 0.14, 2.2, 1.5, side * (bw * 0.5 - 0.56), stH + 3.05, mz, mats.sutraRedBrick);
      }
      addBox(parent, geometries, 2.4, 1.15, 0.72, side * 5.2, stH + 0.58, backZ + 0.35, rosewoodMat);
      for (let ti = -2; ti <= 2; ti++) {
        addBox(parent, geometries, 0.22, 0.6, 0.08, side * 5.2 + ti * 0.4, stH + 1.48, backZ + 0.32, goldLeafMat);
      }
    }
    addPrayerCushions(parent, geometries, [[-2.4, 2.2], [-1.2, 2.2], [0, 2.2], [1.2, 2.2], [2.4, 2.2], [-1.8, 3.6], [0, 3.6], [1.8, 3.6]], stH + 0.06, mats);
  } else if (hallId === "#07") {
    for (const side of [-1, 1] as const) {
      const pGeo = createEntasisColumnGeometry(0.22, wallH - 0.36, 0.92, 12);
      geometries.push(pGeo);
      const col = new THREE.Mesh(pGeo, mats.goldenNicheColumn);
      col.position.set(side * 3.45, stH, tblZ - 0.85);
      parent.add(col);
      addBox(parent, geometries, 0.65, 0.85, 2.6, side * (bw * 0.5 - 1.05), stH + 0.42, 0.1, walnutRichMat);
      for (const sz of [-0.9, -0.3, 0.3, 0.9]) {
        addBox(parent, geometries, 0.06, 2.85, 0.06, side * (bw * 0.5 - 1.05), stH + 1.85, 0.1 + sz, goldLeafMat);
      }
    }
    addPrayerCushions(parent, geometries, [[-2.4, 2.2], [-1.2, 2.2], [0, 2.2], [1.2, 2.2], [2.4, 2.2], [-1.8, 3.6], [0, 3.6], [1.8, 3.6]], stH + 0.06, mats);
  } else if (hallId === "#08") {
    // Seven-Lamp Lotus Healing Stand (`七星药师灯`) + multi-drawer apothecary/scripture cabinets
    addBox(parent, geometries, 2.2, 0.84, 0.52, 0, stH + 0.42, tblZ + 1.2, walnutRichMat);
    for (let li = -3; li <= 3; li++) {
      const lh = 0.28 + (3 - Math.abs(li)) * 0.08;
      addBox(parent, geometries, 0.14, lh, 0.14, li * 0.29, stH + 0.84 + lh * 0.5, tblZ + 1.2, goldLeafMat);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), flameGlowMat);
      geometries.push(fl.geometry);
      fl.position.set(li * 0.29, stH + 0.84 + lh + 0.08, tblZ + 1.2);
      parent.add(fl);
    }
    colliders.push(
      localBoxToWorldCollider("COL_#08_7LAMPS", anchor, rotYDeg, -1.15, 1.15, tblZ + 0.9, tblZ + 1.5, stH, stH + 1.4, "prop"),
    );
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, 0.72, 2.9, 5.0, side * (bw * 0.5 - 0.95), stH + 1.45, -0.5, walnutRichMat);
      addBox(parent, geometries, 0.74, 2.5, 4.65, side * (bw * 0.5 - 0.95), stH + 1.45, -0.5, rosewoodMat);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          addBox(parent, geometries, 0.06, 0.1, 0.1, side * (bw * 0.5 - 1.33), stH + 0.72 + r * 0.55, -2.0 + c * 1.0, goldLeafMat);
        }
      }
    }
    addPrayerCushions(parent, geometries, [[-2.4, 2.9], [-1.2, 2.9], [0, 2.9], [1.2, 2.9], [2.4, 2.9], [-1.6, 4.2], [0, 4.2], [1.6, 4.2]], stH + 0.06, mats);
  } else if (hallId === "#09") {
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, 0.72, 2.8, 4.6, side * (bw * 0.5 - 0.95), stH + 1.4, -0.5, walnutRichMat);
      for (let sh = 0; sh < 3; sh++) {
        addBox(parent, geometries, 0.58, 0.08, 4.2, side * (bw * 0.5 - 1.0), stH + 0.74 + sh * 0.72, -0.5, rosewoodMat);
        addBox(parent, geometries, 0.42, 0.28, 3.6, side * (bw * 0.5 - 1.04), stH + 0.92 + sh * 0.72, -0.5, goldLeafMat);
      }
    }
    addPrayerCushions(parent, geometries, [[-2.4, 2.2], [-1.2, 2.2], [0, 2.2], [1.2, 2.2], [2.4, 2.2], [-1.8, 3.6], [0, 3.6], [1.8, 3.6]], stH + 0.06, mats);
  } else if (hallId === "#12") {
    for (const side of [-1, 1] as const) {
      const px = side * (bw * 0.5 - 2.05);
      addBox(parent, geometries, 2.2, 0.44, bd - 4.2, px, stH + 0.22, 0.15, walnutRichMat, false, true);
      addBox(parent, geometries, 2.28, 0.06, bd - 4.1, px, stH + 0.47, 0.15, mats.saffronAltarDrape);
      for (let cz = -2.8; cz <= 3.0; cz += 1.45) addPrayerCushions(parent, geometries, [[px, cz]], stH + 0.5, mats);
      colliders.push(
        localBoxToWorldCollider(`COL_#12_BENCH_${side}`, anchor, rotYDeg, px - 1.12, px + 1.12, -bd * 0.5 + 2.1, bd * 0.5 - 1.9, stH, stH + 0.6, "prop"),
      );
    }
    const muyu = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), rosewoodMat);
    muyu.scale.set(1.2, 0.85, 1.0); muyu.position.set(-0.92, topY + 0.15, tblZ + 0.22);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.14, 12), goldLeafMat);
    bowl.position.set(0.92, topY + 0.07, tblZ + 0.22);
    geometries.push(muyu.geometry, bowl.geometry);
    parent.add(muyu, bowl);
    addPrayerCushions(parent, geometries, [[-1.6, 1.5], [0, 1.5], [1.6, 1.5], [-1.6, 3.0], [0, 3.0], [1.6, 3.0]], stH + 0.06, mats);
  } else if (hallId === "#14") {
    for (const side of [-1, 1] as const) {
      const gx = side * (bw * 0.5 - 1.55);
      addBox(parent, geometries, 1.52, 0.68, bd - 3.0, gx, stH + 0.34, -0.4, mats.whiteMarble, false, true);
      addBox(parent, geometries, 1.6, 0.08, bd - 2.9, gx, stH + 0.72, -0.4, rosewoodMat);
      addBox(parent, geometries, 1.62, 0.06, bd - 2.86, gx, stH + 0.79, -0.4, goldLeafMat);
      colliders.push(
        localBoxToWorldCollider(`COL_#14_GALLERY_${side}`, anchor, rotYDeg, gx - 0.78, gx + 0.78, -bd * 0.5 + 1.1, bd * 0.5 - 1.9, stH, stH + 0.9, "altar"),
      );
      for (const az of [-3.6, -1.3, 1.0, 3.3]) {
        addBox(parent, geometries, 0.14, 2.5, 1.42, side * (bw * 0.5 - 0.78), stH + 2.05, az, goldLeafMat);
        addBox(parent, geometries, 0.16, 2.15, 1.12, side * (bw * 0.5 - 0.76), stH + 2.05, az, bannerMat);
      }
    }
    const arhatSet = ["arhat-long-brow", "arhat-stupa-bearer", "arhat-dragon-tamer"] as const;
    const arhatZs = [-3.6, -1.3, 1.0, 3.3];
    for (let i = 0; i < arhatZs.length; i++) {
      const az = arhatZs[i];
      addSacredStatueWithCollider(parent, geometries, arhatSet[i % 3], [-bw * 0.5 + 1.55, stH + 0.82, az], 1.12, mats, anchor, rotYDeg, `#14_WL${i}`, colliders, false, 0.4, Math.PI * 0.5);
      addSacredStatueWithCollider(parent, geometries, arhatSet[(i + 1) % 3], [bw * 0.5 - 1.55, stH + 0.82, az], 1.12, mats, anchor, rotYDeg, `#14_EL${i}`, colliders, false, 0.4, -Math.PI * 0.5);
    }
    addPrayerCushions(parent, geometries, [[-1.6, 2.2], [0, 2.2], [1.6, 2.2], [-1.6, 3.6], [0, 3.6], [1.6, 3.6]], stH + 0.06, mats);
  } else if (hallId === "#15") {
    addCalligraphyPlaque(parent, geometries, "祖德流芳", 3.4, 0.9, 0, stH + wallH - 0.92, bd * 0.5 - 0.62, Math.PI, mats);
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, 3.0, 2.35, 0.72, side * 4.9, stH + 1.18, backZ + 0.25, rosewoodMat);
      addBox(parent, geometries, 3.12, 0.16, 0.82, side * 4.9, stH + 2.4, backZ + 0.25, goldLeafMat);
      for (let row = 0; row < 2; row++) {
        for (let col = -3; col <= 3; col++) {
          addBox(parent, geometries, 0.22, 0.52, 0.08, side * 4.9 + col * 0.36, stH + 1.45 + row * 0.62, backZ + 0.64, goldLeafMat);
        }
      }
      for (const mz of [-2.4, 1.8]) {
        addBox(parent, geometries, 0.12, 2.6, 1.85, side * (bw * 0.5 - 0.58), stH + 3.1, mz, goldLeafMat);
        addBox(parent, geometries, 0.14, 2.2, 1.5, side * (bw * 0.5 - 0.56), stH + 3.1, mz, mats.sutraRedBrick);
      }
    }
    addPrayerCushions(parent, geometries, [[-2.4, 2.2], [-1.2, 2.2], [0, 2.2], [1.2, 2.2], [2.4, 2.2], [-1.8, 3.6], [0, 3.6], [1.8, 3.6]], stH + 0.06, mats);
  }

  // 10) Warm sanctuary glow supplied by glowing palace lanterns + dynamic scene PointLight

  if (disposeFns) {
    disposeFns.push(() => {
      localMats.forEach((m) => m.dispose());
      localTexs.forEach((t) => t.dispose());
    });
  }
}

/**
 * Rebuilds #05 地藏殿 interior faithfully matching the attached Jiuhua-style reference photo:
 * - Monumental bright vermilion-red interior columns rising to dark aged timber rafters
 * - Raised ornate golden lotus Sumeru shrine with openwork golden arch frame & suspended dragon-canopy umbrella
 * - Twin standing golden attendants flanking Dizang + twin vertical cream-gold pillar-scroll tablets
 * - Hanging carved hexagonal wooden palace lantern & embroidered crimson-gold valance (`万德庄严`)
 * - Stepped dark-lacquer east/west side gallery plinths lined with dense golden Bodhisattva/Arhat statues & silk streamer banners
 * - Foreground low dark-wood/iron barrier railing & side monastic chairs (leaving central walkway clear!)
 */
function addDizangInteriorPhotoRebuild(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
) {
  const altarZ = -bd * 0.24; // -4.32m (matches world probe X=-73.6!)

  // 1. Monumental bright vermilion-red interior columns framing the central sanctuary aisle
  const colPositions: Array<[number, number]> = [
    [-5.0, 2.8], [5.0, 2.8],
    [-5.0, -3.4], [5.0, -3.4],
  ];
  const colGeo = new THREE.CylinderGeometry(0.38, 0.42, wallH + 0.1, 14);
  const plinthGeo = new THREE.CylinderGeometry(0.5, 0.54, 0.34, 14);
  geometries.push(colGeo, plinthGeo);
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(colGeo, mats.redLacquerLion);
    col.position.set(cx, stH + wallH * 0.5, cz);
    const base = new THREE.Mesh(plinthGeo, mats.darkCharcoalStone);
    base.position.set(cx, stH + 0.17, cz);
    parent.add(col, base);
    colliders.push(
      localBoxToWorldCollider(`COL_#05_HERO_COL_${cx}_${cz}`, anchor, rotYDeg, cx - 0.5, cx + 0.5, cz - 0.5, cz + 0.5, stH, stH + wallH, "pillar"),
    );
  }

  // 2. Ornate central Dizang shrine: red-gold Sumeru pedestal, golden arched canopy frame, suspended gold dragon umbrella, twin attendants, vertical cream-gold tablets
  // Multi-tier red-gold Sumeru pedestal
  addBox(parent, geometries, 7.6, 1.15, 2.4, 0, stH + 0.575, altarZ + 0.15, mats.cinnabarWood, true, true);
  addBox(parent, geometries, 7.9, 0.18, 2.7, 0, stH + 1.24, altarZ + 0.15, mats.gildedBronze);
  // Rich red-and-gold candlelit offering altar directly before pedestal
  addBox(parent, geometries, 5.2, 0.96, 0.92, 0, stH + 0.48, altarZ + 1.85, mats.redLacquerLion);
  addBox(parent, geometries, 5.4, 0.1, 1.06, 0, stH + 0.98, altarZ + 1.85, mats.gildedBronze);
  addBox(parent, geometries, 0.72, 0.88, 0.08, 0, stH + 1.46, altarZ + 1.48, mats.gildedBronze); // warm golden altar portrait frame
  for (const cx of [-1.8, -1.1, 1.1, 1.8]) {
    const candleGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6);
    geometries.push(candleGeo);
    const c = new THREE.Mesh(candleGeo, mats.incenseGlow);
    c.position.set(cx, stH + 1.22, altarZ + 1.85);
    parent.add(c);
  }

  // Dark carved backing niche & golden openwork arched shrine frame (sized cleanly inside wallH=9.4m!)
  const nicheZ = altarZ - 1.55;
  addBox(parent, geometries, 8.2, 8.4, 0.24, 0, stH + 4.2, nicheZ, mats.darkTimber);
  addBox(parent, geometries, 7.2, 7.5, 0.28, 0, stH + 4.15, nicheZ + 0.06, mats.cinnabarWood);
  const archFrameGeo = new THREE.TorusGeometry(3.55, 0.22, 8, 26, Math.PI);
  geometries.push(archFrameGeo);
  const archFrame = new THREE.Mesh(archFrameGeo, mats.gildedBronze);
  archFrame.position.set(0, stH + 4.05, altarZ - 0.85);
  parent.add(archFrame);

  // Carved cylindrical gilded dragon-canopy umbrella (`鎏金华盖宝伞`) suspended cleanly above Dizang's 7.63m crown
  const canopyGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.72, 16);
  const canopyCapGeo = new THREE.ConeGeometry(1.22, 0.46, 16);
  geometries.push(canopyGeo, canopyCapGeo);
  const canopy = new THREE.Mesh(canopyGeo, mats.goldRoofImperial);
  canopy.position.set(0, stH + 7.65, altarZ + 0.05);
  const canopyCap = new THREE.Mesh(canopyCapGeo, mats.gildedBronze);
  canopyCap.position.set(0, stH + 8.22, altarZ + 0.05);
  parent.add(canopy, canopyCap);

  // Helper pool for museum-grade gilded temple sculptures (`鎏金佛像`):
  // preserves burnishedGilt robes/mandorlas, skinGold faces/hands & antiqueBronze recessed bases/accents
  const giltPool: V80StatueMaterialPool | null = mats.statues
    ? {
        ...mats.statues,
        kasayaCrimson: mats.statues.burnishedGilt,
        kasayaSaffron: mats.statues.burnishedGilt,
        carvedSandalwood: mats.statues.burnishedGilt,
        celadonJade: mats.statues.burnishedGilt,
        lapisBlue: mats.statues.burnishedGilt,
        armorSteel: mats.statues.antiqueBronze,
        whiteJade: mats.statues.skinGold,
        hairDark: mats.statues.antiqueBronze,
      }
    : null;

  const placeGildedSculpture = (
    arch: V80StatueArchetypeId,
    x: number,
    baseY: number,
    z: number,
    scale: number,
    rotY: number,
    label: string,
  ) => {
    if (!giltPool) return;
    const lod = buildV80StatueLOD({
      archetype: arch,
      pos: [0, 0, 0],
      rotY: 0,
      scale,
      mats: giltPool,
      castShadow: false,
      disposables: geometries,
      name: label,
    });
    const high = lod.levels[0].object;
    high.position.set(x, baseY + 0.025 * scale, z);
    high.rotation.y = rotY;
    parent.add(high);
  };

  // Twin sculpted standing golden attendants (`道明` / `闵公`) flanking Dizang on the 1.33m Sumeru pedestal top
  placeGildedSculpture("ananda-anjali", -2.15, stH + 1.33, altarZ + 0.05, 1.25, 0, "dizang-attendant-daoming");
  placeGildedSculpture("kasyapa-staff", 2.15, stH + 1.33, altarZ + 0.05, 1.25, 0, "dizang-attendant-mingong");

  // Twin tall vertical cream-gold carved pillar-scroll tablets flanking the front edge of the shrine
  for (const side of [-1, 1] as const) {
    addBox(parent, geometries, 0.48, 3.85, 0.14, side * 3.85, stH + 2.25, altarZ + 1.55, mats.wallInteriorWarm);
    addBox(parent, geometries, 0.56, 3.95, 0.1, side * 3.85, stH + 2.25, altarZ + 1.52, mats.gildedBronze);
  }
  colliders.push(
    localBoxToWorldCollider("COL_#05_ALTAR", anchor, rotYDeg, -4.1, 4.1, altarZ - 1.25, altarZ + 2.35, stH, stH + 2.5, "altar"),
  );

  // 3. Embroidered crimson-gold valance banner (`万德庄严`) draped high above the shrine bay
  const valGeo = new THREE.PlaneGeometry(7.8, 1.65);
  geometries.push(valGeo);
  const val = new THREE.Mesh(valGeo, mats.dizangValanceBanner);
  val.position.set(0, stH + 8.15, altarZ + 2.0);
  parent.add(val);

  // 4. Ornate hanging carved wooden hexagonal palace lantern suspended in front-left central bay
  const lanX = -2.8;
  const lanZ = 2.6;
  const lanY = stH + wallH - 2.35;
  addBox(parent, geometries, 0.1, 1.45, 0.1, lanX, lanY + 1.5, lanZ, mats.darkTimber);
  const lHexBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 1.45, 6), mats.darkTimber);
  const lHexGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 1.12, 6), mats.lanternGlow);
  const lHexRoof = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.58, 6), mats.cinnabarWood);
  const lHexBot = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.48, 6), mats.cinnabarWood);
  geometries.push(lHexBody.geometry, lHexGlow.geometry, lHexRoof.geometry, lHexBot.geometry);
  lHexBody.position.set(lanX, lanY, lanZ);
  lHexGlow.position.set(lanX, lanY, lanZ);
  lHexRoof.position.set(lanX, lanY + 0.96, lanZ);
  lHexBot.rotation.x = Math.PI;
  lHexBot.position.set(lanX, lanY - 0.92, lanZ);
  parent.add(lHexBody, lHexGlow, lHexRoof, lHexBot);

  // 5. Stepped east/west golden side gallery plinths lined with sculpted gilded Buddhas/Bodhisattvas & Arhats
  const seatedGalleryArchetypes: V80StatueArchetypeId[] = [
    "shakyamuni-abhaya",
    "bhaisajyaguru-medicine",
    "chan-sandalwood-buddha",
    "amitabha-welcoming",
    "vairocana-dharmachakra",
    "manjusri-wisdom",
  ];
  const standingArhatArchetypes: V80StatueArchetypeId[] = [
    "arhat-dragon-tamer",
    "arhat-long-brow",
    "arhat-stupa-bearer",
    "arhat-tiger-tamer",
    "arhat-sutra-reader",
    "arhat-alms-bowl",
  ];
  const galleryZs = [-5.2, -3.4, -1.6, 0.2, 2.0, 3.8];

  for (const side of [-1, 1] as const) {
    // Two-tier stepped dark-lacquer gallery platform
    const gx1 = side * (bw * 0.5 - 2.35);
    const gx2 = side * (bw * 0.5 - 1.15);
    addBox(parent, geometries, 1.35, 0.72, bd - 5.2, gx1, stH + 0.36, -0.8, mats.darkTimber, false, true);
    addBox(parent, geometries, 1.25, 1.48, bd - 5.2, gx2, stH + 0.74, -0.8, mats.darkTimber, false, true);

    const faceInwardRotY = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    for (let i = 0; i < galleryZs.length; i++) {
      const sz = galleryZs[i];
      const seatedArch = seatedGalleryArchetypes[(i + (side > 0 ? 0 : 3)) % seatedGalleryArchetypes.length];
      const arhatArch = standingArhatArchetypes[(i + (side > 0 ? 0 : 2)) % standingArhatArchetypes.length];
      // Lower inner tier (top = stH + 0.72): sculpted seated Buddhas/Bodhisattvas with lotus pedestals & mandorlas
      placeGildedSculpture(seatedArch, gx1, stH + 0.72, sz, 0.62, faceInwardRotY, `dizang-side-${side}-low-${i}`);
      // Upper outer tier (top = stH + 1.48): sculpted standing Arhats with varied staffs, stupas, scrolls & bowls
      placeGildedSculpture(arhatArch, gx2, stH + 1.48, sz, 0.9, faceInwardRotY, `dizang-side-${side}-high-${i}`);
    }

    // Tall hanging embroidered silk streamer banners flanking the side galleries
    for (const bz of [-2.4, 2.2]) {
      addBox(parent, geometries, 0.08, 3.25, 0.76, side * 9.8, stH + wallH - 2.1, bz, mats.saffronAltarDrape);
      addBox(parent, geometries, 0.12, 0.22, 0.88, side * 9.8, stH + wallH - 0.48, bz, mats.cinnabarWood);
    }
    colliders.push(
      localBoxToWorldCollider(`COL_#05_GALLERY_${side}`, anchor, rotYDeg, side > 0 ? bw * 0.5 - 3.1 : -bw * 0.5 + 0.45, side > 0 ? bw * 0.5 - 0.45 : -bw * 0.5 + 3.1, -bd * 0.5 + 1.8, bd * 0.5 - 2.6, stH, stH + 2.8, "altar"),
    );
  }

  // 6. Side foreground dark-wood barrier rail & monastic chairs (central walkway & offering station completely clear!)
  for (const side of [-1, 1] as const) {
    const rx0 = side * 3.15;
    const rx1 = side * 9.25;
    const rz = 5.45;
    addBox(parent, geometries, Math.abs(rx1 - rx0), 0.1, 0.12, (rx0 + rx1) * 0.5, stH + 0.96, rz, mats.darkTimber);
    addBox(parent, geometries, Math.abs(rx1 - rx0), 0.08, 0.1, (rx0 + rx1) * 0.5, stH + 0.38, rz, mats.darkTimber);
    for (let px = 3.2; px <= 9.2; px += 1.5) {
      addBox(parent, geometries, 0.08, 0.98, 0.08, side * px, stH + 0.49, rz, mats.darkTimber);
    }
  }
  addPrayerCushions(
    parent, geometries,
    [[-3.2, bd * 0.24], [-1.6, bd * 0.24], [0, bd * 0.24], [1.6, bd * 0.24], [3.2, bd * 0.24], [0, bd * 0.34]],
    stH, mats,
  );
}

/**
 * Red-painted bracketed eave drip fascia (`朱红滴水与彩绘檐口`) tracing #02 天王殿's slate-grey roof edge.
 */
function addEaveDripTrimZ(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  spanW: number,
  y: number,
  z: number,
  mats: V92MaterialLibrary,
) {
  addBox(parent, geometries, spanW, 0.14, 0.14, 0, y, z, mats.cinnabarWood);
  addBox(parent, geometries, spanW, 0.12, 0.16, 0, y - 0.16, z - Math.sign(z) * 0.12, mats.xuanziFrieze);
}

/**
 * Soaring ornate pointed flame-carved golden mandorla aureole (`鎏金火焰背光`) behind each of the 7 Buddhas in #03.
 */
function addGoldenFlameMandorla(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  baseY: number,
  z: number,
  width: number,
  height: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);
  parent.add(grp);

  // Outer carved golden flame-petal arch silhouette
  const outer = new THREE.Shape();
  outer.moveTo(-width * 0.46, 0);
  outer.quadraticCurveTo(-width * 0.56, height * 0.45, -width * 0.36, height * 0.78);
  outer.quadraticCurveTo(-width * 0.14, height * 0.94, 0, height);
  outer.quadraticCurveTo(width * 0.14, height * 0.94, width * 0.36, height * 0.78);
  outer.quadraticCurveTo(width * 0.56, height * 0.45, width * 0.46, 0);
  outer.closePath();

  const outerGeo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  outerGeo.translate(0, 0, -0.11);
  geometries.push(outerGeo);
  const outerMesh = new THREE.Mesh(outerGeo, mats.gildedBronze);
  grp.add(outerMesh);

  // Deep crimson recessed lacquer aureole center so gilded reliefs pop vividly
  const inner = new THREE.Shape();
  inner.moveTo(-width * 0.36, 0.24);
  inner.quadraticCurveTo(-width * 0.44, height * 0.44, -width * 0.28, height * 0.72);
  inner.quadraticCurveTo(-width * 0.1, height * 0.85, 0, height * 0.9);
  inner.quadraticCurveTo(width * 0.1, height * 0.85, width * 0.28, height * 0.72);
  inner.quadraticCurveTo(width * 0.44, height * 0.44, width * 0.36, 0.24);
  inner.closePath();
  const innerGeo = new THREE.ExtrudeGeometry(inner, { depth: 0.08, bevelEnabled: false });
  innerGeo.translate(0, 0, 0.1);
  geometries.push(innerGeo);
  grp.add(new THREE.Mesh(innerGeo, mats.cinnabarWood));

  // Inner concentric golden lotus halo rings behind Buddha's shoulders & head
  const haloGeo = new THREE.TorusGeometry(width * 0.24, 0.09, 8, 22);
  const bodyHaloGeo = new THREE.TorusGeometry(width * 0.31, 0.08, 8, 22);
  geometries.push(haloGeo, bodyHaloGeo);
  const headHalo = new THREE.Mesh(haloGeo, mats.gildedBronze);
  headHalo.position.set(0, height * 0.66, 0.22);
  const bodyHalo = new THREE.Mesh(bodyHaloGeo, mats.gildedBronze);
  bodyHalo.position.set(0, height * 0.38, 0.21);
  grp.add(headHalo, bodyHalo);
}

/**
 * Twin colossal golden niche-carved Thousand-Buddha columns (`千佛鎏金盘柱`) framing #03's center sanctuary.
 */
function addThousandBuddhaColumn(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  floorY: number,
  z: number,
  height: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, floorY, z);
  parent.add(grp);

  // Carved octagonal crimson-and-gold pedestal base
  const plinthGeo = new THREE.CylinderGeometry(1.06, 1.18, 0.56, 8);
  const collarGeo = new THREE.CylinderGeometry(0.84, 1.0, 0.36, 12);
  const shaftGeo = new THREE.CylinderGeometry(0.68, 0.72, height - 2.3, 20);
  // Flared gilded double-tier lotus capital meeting the crimson ceiling grid
  const capLowerGeo = new THREE.CylinderGeometry(1.08, 0.72, 0.72, 16);
  const capUpperGeo = new THREE.CylinderGeometry(1.36, 1.1, 0.68, 12);
  const ringGeo = new THREE.TorusGeometry(0.75, 0.08, 8, 20);
  geometries.push(plinthGeo, collarGeo, shaftGeo, capLowerGeo, capUpperGeo, ringGeo);

  const plinth = new THREE.Mesh(plinthGeo, mats.cinnabarWood);
  plinth.position.y = 0.28;
  const collar = new THREE.Mesh(collarGeo, mats.gildedBronze);
  collar.position.y = 0.74;
  const shaft = new THREE.Mesh(shaftGeo, mats.goldenNicheColumn);
  shaft.position.y = 0.92 + (height - 2.3) * 0.5;
  shaft.castShadow = true;
  const capLower = new THREE.Mesh(capLowerGeo, mats.gildedBronze);
  capLower.position.y = height - 1.04;
  const capUpper = new THREE.Mesh(capUpperGeo, mats.gildedBronze);
  capUpper.position.y = height - 0.34;
  const topRing = new THREE.Mesh(ringGeo, mats.gildedBronze);
  topRing.rotation.x = Math.PI * 0.5;
  topRing.position.y = height - 1.38;
  grp.add(plinth, collar, shaft, capLower, capUpper, topRing);
}

/**
 * Grand central faceted crystal lotus chandelier (`巨型鎏金水晶莲花吊灯`) suspended high over #03's nave.
 */
function addGrandCrystalChandelier(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  centerY: number,
  z: number,
  ceilingY: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(x, centerY, z);
  parent.add(grp);

  // Suspension rod up to coffered ceiling center
  const rodLen = Math.max(0.8, ceilingY - (centerY + 1.55));
  const rodGeo = new THREE.CylinderGeometry(0.11, 0.14, rodLen, 10);
  const topBowlGeo = new THREE.CylinderGeometry(2.65, 2.85, 0.52, 20);
  const midDomeGeo = new THREE.SphereGeometry(2.45, 20, 14, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  midDomeGeo.scale(1.0, 0.88, 1.0);
  const rimRingGeo = new THREE.TorusGeometry(2.9, 0.12, 10, 28);
  const dropFinialGeo = new THREE.ConeGeometry(0.45, 0.86, 12);
  const satOrbGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const armGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6);
  geometries.push(rodGeo, topBowlGeo, midDomeGeo, rimRingGeo, dropFinialGeo, satOrbGeo, armGeo);

  const rod = new THREE.Mesh(rodGeo, mats.gildedBronze);
  rod.position.y = 1.55 + rodLen * 0.5;
  const topBowl = new THREE.Mesh(topBowlGeo, mats.gildedBronze);
  topBowl.position.y = 1.3;
  const midDome = new THREE.Mesh(midDomeGeo, mats.crystalChandelierGlow);
  midDome.position.y = 1.1;
  const rimRing = new THREE.Mesh(rimRingGeo, mats.gildedBronze);
  rimRing.rotation.x = Math.PI * 0.5;
  rimRing.position.y = 1.04;
  const drop = new THREE.Mesh(dropFinialGeo, mats.crystalChandelierGlow);
  drop.rotation.x = Math.PI;
  drop.position.y = -1.28;
  grp.add(rod, topBowl, midDome, rimRing, drop);

  // Orbiting ring of 12 glowing crystal satellite lanterns
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const arm = new THREE.Mesh(armGeo, mats.gildedBronze);
    arm.position.set(Math.cos(ang) * 3.18, 0.72, Math.sin(ang) * 3.18);
    const orb = new THREE.Mesh(satOrbGeo, mats.crystalChandelierGlow);
    orb.position.set(Math.cos(ang) * 3.25, 0.25, Math.sin(ang) * 3.25);
    grp.add(arm, orb);
  }
}

/**
 * Saffron-yellow silk-draped ceremonial ritual table (`明黄幡帷经案`) & floral/candle tributes for #03 wings.
 */
function addSaffronRitualTable(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x: number,
  floorY: number,
  z: number,
  w: number,
  d: number,
  mats: V92MaterialLibrary,
) {
  const h = 0.96;
  addBox(parent, geometries, w, h, d, x, floorY + h * 0.5, z, mats.saffronAltarDrape, false, true);
  addBox(parent, geometries, w + 0.08, 0.09, d + 0.08, x, floorY + h + 0.04, z, mats.cinnabarWood);
  // Subtle floral offerings & gilded candle sticks atop each saffron table
  for (const dx of [-w * 0.34, 0, w * 0.34]) {
    const vaseGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.36, 8);
    const bloomGeo = new THREE.SphereGeometry(0.24, 8, 6);
    geometries.push(vaseGeo, bloomGeo);
    const vase = new THREE.Mesh(vaseGeo, mats.whiteMarble);
    vase.position.set(x + dx, floorY + h + 0.26, z);
    const bloom = new THREE.Mesh(bloomGeo, dx === 0 ? mats.gildedBronze : mats.lotusPink);
    bloom.position.set(x + dx, floorY + h + 0.56, z);
    parent.add(vase, bloom);
  }
}

/**
 * Adds a traditional sculpted Han-Buddhist stone bench (`抱鼓石凳`) grounded solidly at y=0:
 * thick beveled granite seat slab overhanging two curved drum-pier legs with flared base plinth feet.
 */
function addCarvedStoneBench(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bx: number,
  bz: number,
  rotY: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(bx, 0, bz);
  grp.rotation.y = rotY;
  parent.add(grp);

  const seatLen = 3.55;
  const seatD = 0.72;
  // Sculpted beveled granite top slab via ExtrudeGeometry
  const sShape = new THREE.Shape();
  sShape.moveTo(-seatLen * 0.5, -seatD * 0.5);
  sShape.lineTo(seatLen * 0.5, -seatD * 0.5);
  sShape.lineTo(seatLen * 0.5, seatD * 0.5);
  sShape.lineTo(-seatLen * 0.5, seatD * 0.5);
  sShape.closePath();
  const seatGeo = new THREE.ExtrudeGeometry(sShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  seatGeo.rotateX(Math.PI * 0.5);
  geometries.push(seatGeo);
  const seat = new THREE.Mesh(seatGeo, mats.stoneRailing);
  seat.position.y = 0.505;
  seat.receiveShadow = true;
  seat.castShadow = true;
  grp.add(seat);

  // Decorative recessed waist molding bar under seat
  addBox(grp, geometries, seatLen - 0.34, 0.055, seatD - 0.18, 0, 0.34, 0, mats.graniteFlagstone);

  // Two carved curved drum-pier stone legs (`抱鼓石墩`) grounded squarely at y=0.000
  const legShape = new THREE.Shape();
  legShape.moveTo(-0.34, 0.0);
  legShape.lineTo(0.34, 0.0);
  legShape.lineTo(0.34, 0.08);
  legShape.quadraticCurveTo(0.24, 0.14, 0.28, 0.24);
  legShape.quadraticCurveTo(0.22, 0.31, 0.26, 0.36);
  legShape.lineTo(-0.26, 0.36);
  legShape.quadraticCurveTo(-0.22, 0.31, -0.28, 0.24);
  legShape.quadraticCurveTo(-0.24, 0.14, -0.34, 0.08);
  legShape.closePath();
  const legGeo = new THREE.ExtrudeGeometry(legShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  legGeo.translate(0, 0, -0.14);
  legGeo.rotateY(Math.PI * 0.5);
  geometries.push(legGeo);

  for (const lx of [-1.18, 1.18]) {
    const leg = new THREE.Mesh(legGeo, mats.stoneRailing);
    leg.position.set(lx, 0, 0);
    leg.receiveShadow = true;
    leg.castShadow = true;
    grp.add(leg);
  }
}

function addLegacyCurvedHallRoof(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  width: number,
  depth: number,
  roofHeight: number,
  eaveBaseY: number,
  overhang: number,
  tileMat: THREE.Material,
  mats: V92MaterialLibrary,
  style: V93RoofStyle,
  doubleEave = false,
  occluders?: THREE.Object3D[],
  photoStyle03 = false,
  optsOrWoodOverride?: THREE.Material,
) {
  const goldMat = mats.gildedBronze;
  const ridgeMat = photoStyle03 ? tileMat : mats.darkTimber;
  const soffitMat = mats.darkTimber;
  const gableMat = mats.wallOchreHall;
  const maxSpan = Math.max(width, depth);
  const isGolden = tileMat === mats.goldRoofTile || tileMat === mats.goldRoofImperial;
  // Architectural hierarchy: thick monumental double-eave grand halls -> sturdy major golden halls -> refined side halls -> lighter cottages
  const thicknessM = doubleEave
    ? maxSpan >= 45
      ? 0.84
      : 0.66
    : isGolden || maxSpan >= 22
      ? 0.54
      : maxSpan >= 12
        ? 0.44
        : 0.36;

  if (doubleEave) {
    const skirtH = photoStyle03 ? roofHeight * 0.31 : roofHeight * 0.36;
    const upperEaveY = photoStyle03 ? eaveBaseY + roofHeight * 0.73 : eaveBaseY + roofHeight * 0.45;
    const lowerSpanX = width * 0.5 + overhang + (photoStyle03 ? 1.85 : 0.35);
    const lowerSpanZ = depth * 0.5 + overhang + (photoStyle03 ? 1.55 : 0.35);
    const skirt = createSolidCurvedDoubleEaveSkirt({
      inRx: width * (photoStyle03 ? 0.49 : 0.44),
      inRz: depth * (photoStyle03 ? 0.49 : 0.44),
      lowRx: lowerSpanX,
      lowRz: lowerSpanZ,
      lowEaveY: eaveBaseY,
      waistTopY: eaveBaseY + skirtH,
      thicknessM,
      juzheSag: photoStyle03 ? 0.38 : 0.36,
      lowerFeiyanLift: photoStyle03 ? 1.85 : Math.max(0.85, Math.min(1.65, maxSpan * 0.032)),
      tilePitchMeters: 0.56,
      withLowerBeasts: photoStyle03,
    });
    mountRoofPack(parent, geometries, skirt, tileMat, soffitMat, ridgeMat, goldMat, undefined, occluders);

    // HOLLOW 4-SIDED FRAMED UPPER GALLERY FRIEZE (`重檐额枋/隔扇`) sealing lower apron to upper eave:
    // Never cuts across the interior caisson (`藻井`) or Buddha mandorla!
    const waistW = width * (photoStyle03 ? 0.96 : 0.88);
    const waistD = depth * (photoStyle03 ? 0.96 : 0.86);
    const waistBotY = eaveBaseY + (photoStyle03 ? 0.1 : skirtH * 0.72);
    const waistTopY = upperEaveY - thicknessM * 0.35;
    const waistH = Math.max(1.2, waistTopY - waistBotY);
    const waistMidY = waistBotY + waistH * 0.5;
    const wt = 0.48;
    const waistMat = photoStyle03 ? (optsOrWoodOverride ?? mats.cinnabarWood) : mats.cinnabarWood;
    // Hollow perimeter walls (south, north, west, east) in deep cinnabar wood
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, waistD * 0.5, waistMat, false, true, occluders);
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, -waistD * 0.5, waistMat, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, -waistW * 0.5, waistMidY, 0, waistMat, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, waistW * 0.5, waistMidY, 0, waistMat, false, true, occluders);
    // Framed clerestory frieze panels & pilasters along north/south waist gallery
    for (const side of [-1, 1] as const) {
      const colsFB = Math.max(4, Math.min(9, Math.round(waistW / 5.4)));
      for (let i = 0; i <= colsFB; i++) {
        const px = -waistW * 0.5 + (waistW * i) / colsFB;
        addBox(parent, geometries, 0.26, waistH * 0.72, 0.62, px, waistBotY + waistH * 0.36, side * waistD * 0.5, photoStyle03 ? waistMat : mats.darkTimber);
        if (!photoStyle03 && i < colsFB) {
          const mx = px + (waistW / colsFB) * 0.5;
          const pw = waistW / colsFB - 0.65;
          if (pw > 1.0 && waistH > 1.1) {
            addBox(parent, geometries, pw, waistH * 0.44, 0.56, mx, waistBotY + waistH * 0.38, side * waistD * 0.5, mats.windowBacking);
          }
        }
      }
      // Corner & side pilasters
      const colsSide = Math.max(2, Math.min(5, Math.round(waistD / 5.6)));
      for (let i = 1; i < colsSide; i++) {
        const pz = -waistD * 0.5 + (waistD * i) / colsSide;
        addBox(parent, geometries, 0.62, waistH * 0.72, 0.26, side * waistW * 0.5, waistBotY + waistH * 0.36, pz, photoStyle03 ? waistMat : mats.darkTimber);
      }
    }

    // Single unified upper-eave 4-sided `斗拱` + frieze ring directly supporting the upper curved roof!
    buildFourSidedDougongRing(parent, geometries, waistW, waistD, waistTopY - 0.12, mats, {
      style: "double-ang",
      scale: photoStyle03 ? 1.24 : Math.max(0.75, Math.min(1.18, width / 38)),
      stepM: photoStyle03 ? 2.1 : 3.1,
      includeArchitrave: true,
      includeQueti: false,
      architraveMat: photoStyle03 ? waistMat : mats.xuanziFrieze,
      plateMat: photoStyle03 ? waistMat : undefined,
      bracketMat: photoStyle03 ? waistMat : undefined,
      includeGiltTrim: !photoStyle03,
    });
    const upSpanW = width * 0.94 + overhang * (photoStyle03 ? 1.9 : 1.45);
    const upSpanD = depth * 0.92 + overhang * (photoStyle03 ? 1.75 : 1.45);
    const upperStyle: V93RoofStyle = style === "wudian" ? "wudian" : style === "juanshan" ? "juanshan" : "xieshan";
    const upperRidgeY = photoStyle03 ? eaveBaseY + roofHeight * 1.40 : eaveBaseY + roofHeight;
    const upper = createSolidCurvedXieshanRoof({
      style: upperStyle,
      spanWidth: upSpanW,
      spanDepth: upSpanD,
      eaveY: upperEaveY,
      ridgeY: upperRidgeY,
      thicknessM: thicknessM * 0.94,
      feiyanLift: photoStyle03 ? 1.85 : Math.max(0.85, Math.min(1.65, maxSpan * 0.03)),
      juzheSag: 0.35,
      tilePitchMeters: 0.56,
      withChiwen: true,
      chiwenScale: photoStyle03 ? 2.45 : Math.min(1.85, Math.max(0.95, width / 23)),
    });
    mountRoofPack(parent, geometries, upper, tileMat, soffitMat, ridgeMat, goldMat, gableMat, occluders);
    if (photoStyle03) {
      // Iconic central golden flaming Dharma pearl jewel (`火焰摩尼宝珠`) crowning #03's main golden ridge!
      const pBaseGeo = new THREE.CylinderGeometry(0.46, 0.58, 0.38, 16);
      const pOrbGeo = new THREE.SphereGeometry(0.48, 16, 12);
      const pHaloGeo = new THREE.TorusGeometry(0.56, 0.085, 8, 24);
      const pSpireGeo = new THREE.ConeGeometry(0.24, 0.96, 12);
      geometries.push(pBaseGeo, pOrbGeo, pHaloGeo, pSpireGeo);
      const pY = upperRidgeY + 0.32;
      const pBase = new THREE.Mesh(pBaseGeo, goldMat);
      pBase.position.set(0, pY, 0);
      const pOrb = new THREE.Mesh(pOrbGeo, goldMat);
      pOrb.position.set(0, pY + 0.52, 0);
      const pHalo = new THREE.Mesh(pHaloGeo, goldMat);
      pHalo.position.set(0, pY + 0.52, 0);
      const pSpire = new THREE.Mesh(pSpireGeo, goldMat);
      pSpire.position.set(0, pY + 1.28, 0);
      parent.add(pBase, pOrb, pHalo, pSpire);
    }
  } else {
    const spW = width + overhang * 2.25;
    const spD = depth + overhang * 2.25;
    const pack = createSolidCurvedXieshanRoof({
      style,
      spanWidth: spW,
      spanDepth: spD,
      eaveY: eaveBaseY,
      ridgeY: eaveBaseY + roofHeight,
      thicknessM,
      feiyanLift:
        style === "xieshan"
          ? Math.max(0.55, Math.min(1.25, maxSpan * 0.029))
          : Math.max(0.36, Math.min(0.68, maxSpan * 0.024)),
      juzheSag: style === "xieshan" ? 0.34 : 0.3,
      tilePitchMeters: 0.56,
      withChiwen: true,
      chiwenScale: style === "xieshan" ? Math.min(1.5, Math.max(0.75, width / 23)) : 0.58,
    });
    mountRoofPack(parent, geometries, pack, tileMat, soffitMat, ridgeMat, goldMat, gableMat, occluders);
  }
}

function addCalligraphyPlaque(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  title: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  mats: V92MaterialLibrary,
  hangTiltOverride?: number,
  skipHangingRods = false,
) {
  const isGrand = w >= 6.0;
  const depth = isGrand ? 0.32 : w >= 3.5 ? 0.22 : 0.16;
  const framePadW = isGrand ? 0.66 : w >= 3.5 ? 0.36 : 0.24;
  const framePadH = isGrand ? 0.56 : w >= 3.5 ? 0.30 : 0.20;
  // Authentic traditional Han-Buddhist downward hanging angle (`斜挂匾额`): clearly legible from ground eye level
  const hangTiltX = hangTiltOverride ?? (isGrand ? 0.16 : 0.11);
  const frame = new THREE.Group();
  frame.position.set(x, y, z);
  frame.rotation.order = "YXZ";
  frame.rotation.y = rotY;
  frame.rotation.x = hangTiltX;

  // Heavy lacquered dark-timber backing board
  addBox(frame, geometries, w + framePadW, h + framePadH, depth, 0, 0, 0, mats.darkTimber, false, true);
  // Secondary inner stepped dark-lacquer lip for authentic layered board depth
  addBox(frame, geometries, w + framePadW * 0.42, h + framePadH * 0.42, depth + 0.036, 0, 0, 0.018, mats.darkTimber, false, true);

  // Subtle carved top lintel crest (`匾额顶眉`) & lower base molding bar
  const capH = isGrand ? 0.18 : 0.09;
  addBox(frame, geometries, w + framePadW + (isGrand ? 0.32 : 0.16), capH, depth + 0.12, 0, (h + framePadH) * 0.5 + capH * 0.45, 0.03, mats.darkTimber, false, true);
  addBox(frame, geometries, w + framePadW + (isGrand ? 0.28 : 0.12), capH * 0.42, depth + 0.15, 0, (h + framePadH) * 0.5 + capH * 0.08, 0.04, mats.gildedBronze);
  addBox(frame, geometries, w + framePadW + (isGrand ? 0.18 : 0.08), capH * 0.48, depth + 0.08, 0, -((h + framePadH) * 0.5 + capH * 0.22), 0.02, mats.darkTimber, false, true);

  // Multi-tiered gilded outer cornice molding rails (top, bottom, left, right)
  const trimT = isGrand ? 0.15 : w >= 3.5 ? 0.09 : 0.062;
  const trimZ = depth * 0.5 + 0.064;
  addBox(frame, geometries, w + framePadW * 0.78, trimT, 0.085, 0, h * 0.5 + trimT * 0.62, trimZ, mats.gildedBronze);
  addBox(frame, geometries, w + framePadW * 0.78, trimT, 0.085, 0, -(h * 0.5 + trimT * 0.62), trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.72, 0.085, -(w * 0.5 + trimT * 0.62), 0, trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.72, 0.085, w * 0.5 + trimT * 0.62, 0, trimZ, mats.gildedBronze);

  // Sculpted gilded corner cloud bosses (`四角卷云包角`) scaled proportionally on EVERY plaque
  const bossS = isGrand ? 0.38 : w >= 3.5 ? 0.22 : 0.15;
  for (const cx of [-1, 1] as const) {
    for (const cy of [-1, 1] as const) {
      addBox(
        frame,
        geometries,
        bossS,
        bossS,
        0.095,
        cx * (w * 0.5 + trimT * 0.82),
        cy * (h * 0.5 + trimT * 0.76),
        trimZ + 0.016,
        mats.gildedBronze,
      );
    }
  }

  // Real hanging structure (`悬挂铁环/吊杆`): dual bronze-iron brackets from top edge up to eave beam, plus lower rear stand-off pegs
  if (!skipHangingRods) {
    const rodSpreadX = w * 0.36;
    const rodLen = isGrand ? 1.15 : 0.65;
    const rodThick = isGrand ? 0.065 : 0.038;
    for (const side of [-1, 1] as const) {
      const rx = side * rodSpreadX;
      // Hanging lug ring clasp at top edge of plaque
      addBox(frame, geometries, rodThick * 1.9, rodThick * 2.2, rodThick * 1.6, rx, h * 0.5 + framePadH * 0.42, -depth * 0.25, mats.gildedBronze);
      // Angled suspension rod rising rearward toward eave/lintel beam
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(rodThick * 0.5, rodThick * 0.5, rodLen, 8),
        mats.darkTimber,
      );
      geometries.push(rod.geometry);
      rod.position.set(rx, h * 0.5 + framePadH * 0.4 + rodLen * 0.45, -depth * 0.38 - rodLen * 0.16);
      rod.rotation.x = -hangTiltX - 0.34;
      frame.add(rod);
      // Lower rear horizontal stand-off peg keeping the tilted bottom edge braced cleanly off the wall
      const pegLen = isGrand ? 0.46 : 0.28;
      addBox(frame, geometries, rodThick * 1.2, rodThick * 1.2, pegLen, rx, -(h * 0.38), -depth * 0.5 - pegLen * 0.42, mats.darkTimber);
    }
  }

  const faceGeo = new THREE.PlaneGeometry(w, h);
  geometries.push(faceGeo);
  const face = new THREE.Mesh(faceGeo, mats.getPlaqueMaterial(title, w / Math.max(0.1, h)));
  face.position.z = depth * 0.5 + 0.078;
  frame.add(face);
  parent.add(frame);
}

/** Authentic traditional Han-Buddhist vertical couplets (`抱柱楹联`) referenced from real temples. */
const HALL_COUPLETS: Record<string, [string, string]> = {
  "#01": ["净地何须扫", "空门不用关"],
  "#02": ["大肚能容容天下难容之事", "开口便笑笑世间可笑之人"],
  "#03": ["天上天下无如佛", "十方世界亦无比"],
  "#04": ["大慈大悲寻声救苦", "千处祈求千处应"],
  "#05": ["地狱不空誓不成佛", "众生度尽方证菩提"],
  "#05W": ["名山选佛场景绕清凉", "大乘开觉路道本鹫峰"],
  "#05W_INNER": ["慧炬常明乾坤朗照", "智镜高悬菩提增广"],
  "#06": ["一花开五叶", "结果自然成"],
  "#07": ["浩气凌云护法藏", "丹心贯日镇禅林"],
  "#08": ["琉璃光中消灾延寿", "净土界里离苦得乐"],
  "#09": ["大行无碍周法界", "普贤愿海度群迷"],
  "#14": ["法相庄严千古仰", "禅心寂静万缘空"],
  "#18": ["法鼓鸣时开慧眼", "狮子吼处破尘劳"],
  "#19": ["万卷贝叶藏智慧", "千年法乳润群生"],
  "#28M": ["静里乾坤大", "禅中日月长"],
};

function addPillarCouplets(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  entityId: string,
  halfSpreadX: number,
  baseY: number,
  boardH: number,
  frontZ: number,
  mats: V92MaterialLibrary,
  isGrand = false,
) {
  const pair = HALL_COUPLETS[entityId];
  if (!pair) return;
  const boardW = isGrand ? 0.56 : 0.36;
  const depth = isGrand ? 0.1 : 0.07;
  // Traditional Chinese couplet reading order: right (东/viewer's right, +X) = upper line (上联), left (-X) = lower line (下联)
  const sides: Array<[number, string]> = [
    [halfSpreadX, pair[0]],
    [-halfSpreadX, pair[1]],
  ];
  for (const [cx, text] of sides) {
    const grp = new THREE.Group();
    grp.position.set(cx, baseY + boardH * 0.5, frontZ);
    // Dark-lacquered slightly thick framed wooden couplet backing + gilded corner edge
    addBox(grp, geometries, boardW + 0.08, boardH + 0.1, depth, 0, 0, 0, mats.darkTimber);
    addBox(grp, geometries, boardW + 0.1, 0.06, depth + 0.02, 0, boardH * 0.5 + 0.04, 0, mats.gildedBronze);
    addBox(grp, geometries, boardW + 0.1, 0.06, depth + 0.02, 0, -(boardH * 0.5 + 0.04), 0, mats.gildedBronze);
    const faceGeo = new THREE.PlaneGeometry(boardW, boardH);
    geometries.push(faceGeo);
    const face = new THREE.Mesh(faceGeo, mats.getCoupletMaterial(text));
    face.position.z = depth * 0.5 + 0.042;
    grp.add(face);
    parent.add(grp);
  }
}

/**
 * Adds a carved stone exterior wall base dado (`勒脚石基`, N/W/E walls so doors stay clear)
 * and a unified Xuanzi polychrome architrave frieze band (`旋子彩绘额枋`) high beneath the eave dougong.
 */
function addExteriorStoneDadoAndFrieze(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  mats: V92MaterialLibrary,
  opts?: {
    zOffset?: number;
    wallThick?: number;
    dadoH?: number;
    friezeH?: number;
    skipDado?: boolean;
    skipNorthDado?: boolean;
    skipFrieze?: boolean;
    friezeTopDrop?: number;
  },
) {
  const zOff = opts?.zOffset ?? 0;
  const wt = opts?.wallThick ?? 0.56;
  const dadoH = opts?.dadoH ?? 0.58;
  const friezeH = opts?.friezeH ?? 0.44;
  if (!opts?.skipDado) {
    const dt = wt + 0.16;
    if (!opts?.skipNorthDado) {
      addBox(parent, geometries, bw + 0.24, dadoH, dt, 0, stH + dadoH * 0.5, zOff - bd * 0.5, mats.stoneRailing);
    }
    addBox(parent, geometries, dt, dadoH, bd + 0.24, -bw * 0.5, stH + dadoH * 0.5, zOff, mats.stoneRailing);
    addBox(parent, geometries, dt, dadoH, bd + 0.24, bw * 0.5, stH + dadoH * 0.5, zOff, mats.stoneRailing);
  }
  if (!opts?.skipFrieze && wallH >= 4.2) {
    const ft = wt + 0.12;
    const fy = stH + wallH - friezeH * 0.5 - (opts?.friezeTopDrop ?? 0.28);
    // Four-sided Xuanzi polychrome eave frieze band seated cleanly beneath wall-plate beam
    addBox(parent, geometries, bw + 0.18, friezeH, ft, 0, fy, zOff + bd * 0.5, mats.xuanziFrieze);
    addBox(parent, geometries, bw + 0.18, friezeH, ft, 0, fy, zOff - bd * 0.5, mats.xuanziFrieze);
    addBox(parent, geometries, ft, friezeH, bd + 0.18, -bw * 0.5, fy, zOff, mats.xuanziFrieze);
    addBox(parent, geometries, ft, friezeH, bd + 0.18, bw * 0.5, fy, zOff, mats.xuanziFrieze);
  }
}

function localBoxToWorldCollider(
  id: string,
  anchor: [number, number, number],
  rotYDeg: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  kind: V92CollisionBox["kind"],
): V92CollisionBox {
  const rad = THREE.MathUtils.degToRad(rotYDeg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const corners: Array<[number, number]> = [
    [minX, minZ],
    [maxX, minZ],
    [minX, maxZ],
    [maxX, maxZ],
  ];
  let wMinX = Infinity, wMaxX = -Infinity, wMinZ = Infinity, wMaxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = anchor[0] + lx * c + lz * s;
    const wz = anchor[2] - lx * s + lz * c;
    if (wx < wMinX) wMinX = wx;
    if (wx > wMaxX) wMaxX = wx;
    if (wz < wMinZ) wMinZ = wz;
    if (wz > wMaxZ) wMaxZ = wz;
  }
  return {
    id,
    minX: wMinX,
    maxX: wMaxX,
    minZ: wMinZ,
    maxZ: wMaxZ,
    minY: anchor[1] + minY,
    maxY: anchor[1] + maxY,
    kind,
  };
}

function localPtToWorld(
  anchor: [number, number, number],
  rotYDeg: number,
  lx: number,
  ly: number,
  lz: number,
): [number, number, number] {
  const rad = THREE.MathUtils.degToRad(rotYDeg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [anchor[0] + lx * c + lz * s, anchor[1] + ly, anchor[2] - lx * s + lz * c];
}

/**
 * Adds entasis crimson timber columns + stone drum plinths WITH real tight pillar colliders!
 */
function addEntasisPeristyle(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  d: number,
  h: number,
  baseY: number,
  mats: V92MaterialLibrary,
  radius = 0.26,
  skipCenterSouth = false,
  skipCenterNorth = false,
  pillarCollisionCtx?: {
    idPrefix: string;
    anchor: [number, number, number];
    rotYDeg: number;
    colliders: V92CollisionBox[];
  },
  skipCenterSouthHalfW = 2.8,
  offsetZ = 0,
  extraOpts?: {
    skipSouthZones?: Array<[number, number]>;
    skipNorthZones?: Array<[number, number]>;
    customFrontXs?: number[];
    baySpacingX?: number;
    columnMat?: THREE.Material;
  },
) {
  const plinthH = 0.32;
  const colGeo = createEntasisColumnGeometry(radius, Math.max(1.2, h - plinthH), 0.89, 10);
  const plinthGeo = createStoneZhuchuPlinthGeometry(radius, plinthH);
  geometries.push(colGeo, plinthGeo);

  const xOff = w * 0.5;
  const zOff = d * 0.5;
  // Wider authentic Tang/Song bay spacing (7.6m front/rear, 7.2m sides) opens facades & eliminates dense blocking columns!
  const spacingX = extraOpts?.baySpacingX ?? 7.6;
  const nX = Math.max(3, Math.round(w / spacingX) + 1);
  const inZones = (x: number, zones?: Array<[number, number]>) =>
    Boolean(zones?.some(([cx, hw]) => Math.abs(x - cx) < hw));

  const positions: Array<[number, number]> = [];
  if (extraOpts?.customFrontXs && extraOpts.customFrontXs.length > 0) {
    for (const x of extraOpts.customFrontXs) {
      positions.push([x, zOff + offsetZ]);
    }
    for (let i = 0; i < nX; i++) {
      const x = -xOff + (i / (nX - 1)) * w;
      if (skipCenterNorth && Math.abs(x) < 2.8) continue;
      if (inZones(x, extraOpts.skipNorthZones)) continue;
      positions.push([x, -zOff + offsetZ]);
    }
  } else {
    for (let i = 0; i < nX; i++) {
      const x = -xOff + (i / (nX - 1)) * w;
      if (!(skipCenterSouth && Math.abs(x) < skipCenterSouthHalfW) && !inZones(x, extraOpts?.skipSouthZones)) {
        positions.push([x, zOff + offsetZ]);
      }
      if (!(skipCenterNorth && Math.abs(x) < skipCenterSouthHalfW) && !inZones(x, extraOpts?.skipNorthZones)) {
        positions.push([x, -zOff + offsetZ]);
      }
    }
  }
  const nZ = Math.max(2, Math.round(d / 7.2));
  for (let i = 1; i < nZ; i++) {
    const z = -zOff + (i / nZ) * d + offsetZ;
    positions.push([-xOff, z], [xOff, z]);
  }

  const colInst = new THREE.InstancedMesh(colGeo, extraOpts?.columnMat ?? mats.cinnabarWood, positions.length);
  const plinthInst = new THREE.InstancedMesh(plinthGeo, mats.whiteMarble, positions.length);
  const dummy = new THREE.Object3D();
  positions.forEach(([x, z], idx) => {
    dummy.position.set(x, baseY, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    plinthInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, baseY + plinthH, z);
    dummy.updateMatrix();
    colInst.setMatrixAt(idx, dummy.matrix);

    if (pillarCollisionCtx) {
      const cr = radius * 1.15;
      pillarCollisionCtx.colliders.push(
        localBoxToWorldCollider(
          `COL_PILLAR_${pillarCollisionCtx.idPrefix}_${idx}`,
          pillarCollisionCtx.anchor,
          pillarCollisionCtx.rotYDeg,
          x - cr,
          x + cr,
          z - cr,
          z + cr,
          baseY,
          baseY + h,
          "pillar",
        ),
      );
    }
  });
  [colInst, plinthInst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
  });
}

/**
 * Adds interior golden columns (`金柱`) + overhead tie-beams (`梁架`) WITH real pillar colliders!
 */
function addInteriorColumnsAndBeams(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  colsXZ: Array<[number, number]>,
  spanW: number,
  baseY: number,
  colH: number,
  radius: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  idPrefix: string,
  colliders: V92CollisionBox[],
  centerGapHalfW = 0,
) {
  const plinthH = 0.28;
  const colGeo = createEntasisColumnGeometry(radius, Math.max(1.2, colH - plinthH), 0.9, 10);
  const plinthGeo = createStoneZhuchuPlinthGeometry(radius, plinthH);
  geometries.push(colGeo, plinthGeo);
  colsXZ.forEach(([lx, lz], idx) => {
    const p = new THREE.Mesh(plinthGeo, mats.whiteMarble);
    p.position.set(lx, baseY, lz);
    const c = new THREE.Mesh(colGeo, mats.cinnabarWood);
    c.position.set(lx, baseY + plinthH, lz);
    c.receiveShadow = true;
    parent.add(p, c);

    const cr = radius * 1.18;
    colliders.push(
      localBoxToWorldCollider(
        `COL_ICOL_${idPrefix}_${idx}`,
        anchor,
        rotYDeg,
        lx - cr,
        lx + cr,
        lz - cr,
        lz + cr,
        baseY,
        baseY + colH,
        "pillar",
      ),
    );
  });

  // Overhead horizontal timber beams connecting column bays; when centerGapHalfW > 0,
  // split beams cleanly into west/east side-aisle segments so the central nave & Buddha stay unobstructed.
  const zRows = [...new Set(colsXZ.map((p) => Number(p[1].toFixed(1))))];
  const halfSpan = spanW * 0.5 - 0.4;
  for (const rz of zRows) {
    if (centerGapHalfW > 0 && centerGapHalfW < halfSpan - 0.4) {
      const segW = halfSpan - centerGapHalfW;
      const segCX = centerGapHalfW + segW * 0.5;
      addBox(parent, geometries, segW, 0.34, 0.36, -segCX, baseY + colH - 0.18, rz, mats.darkTimber);
      addBox(parent, geometries, segW, 0.34, 0.36, segCX, baseY + colH - 0.18, rz, mats.darkTimber);
    } else {
      addBox(parent, geometries, spanW - 0.8, 0.34, 0.36, 0, baseY + colH - 0.18, rz, mats.darkTimber);
    }
  }
}

/**
 * Adds authentic exposed interior roof structure (`望板`/`檩`/`梁`/`椽`) and optional central caisson (`藻井`)
 * across halls so looking upward never reveals bare flat undersides or sky leaks.
 */
function addInteriorRoofStructure(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  stH: number,
  wallH: number,
  roofH: number,
  mats: V92MaterialLibrary,
  opts?: { withCaisson?: boolean; zOffset?: number; doubleEave?: boolean },
) {
  const zOff = opts?.zOffset ?? 0;
  const eaveY = stH + wallH;
  const innerW = opts?.doubleEave
    ? Math.max(2.0, Math.min(bw - 0.55, bw * 0.84))
    : Math.max(2.0, bw - 0.55);
  const innerD = opts?.doubleEave
    ? Math.max(2.0, Math.min(bd - 0.55, bd * 0.82))
    : Math.max(2.0, bd - 0.55);
  const maxRise = opts?.doubleEave ? 1.42 : 2.2;
  const riseH = Math.max(0.55, Math.min(roofH * 0.36, maxRise));
  const halfD = innerD * 0.5;
  const slopeLen = Math.hypot(halfD, riseH);
  const slopeAng = Math.atan2(riseH, halfD);

  // Thickened sloped underside timber sheathing (`望板`) sealing front & back interior planes against sky bleed
  for (const side of [-1, 1] as const) {
    const sheathGeo = new THREE.BoxGeometry(innerW + 0.2, 0.16, slopeLen + 0.36);
    geometries.push(sheathGeo);
    const sheath = new THREE.Mesh(sheathGeo, mats.darkTimber);
    sheath.position.set(0, eaveY + riseH * 0.5 - 0.04, zOff + side * halfD * 0.5);
    sheath.rotation.x = side * slopeAng;
    sheath.receiveShadow = true;
    parent.add(sheath);
  }

  // Central ridge beam (`脊檩`) & flanking purlins (`金檩`)
  addBox(parent, geometries, innerW, 0.24, 0.22, 0, eaveY + riseH - 0.14, zOff, mats.darkTimber);
  if (bd >= 7.0) {
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, innerW, 0.18, 0.18, 0, eaveY + riseH * 0.52 - 0.1, zOff + side * halfD * 0.5, mats.cinnabarWood);
    }
  }

  // Exposed interior rafters (`椽`) spanning ridge to eaves
  const rafterCount = Math.max(5, Math.min(13, Math.round(innerW / 2.2)));
  const rafterGeo = new THREE.BoxGeometry(0.11, 0.12, slopeLen + 0.08);
  geometries.push(rafterGeo);
  const rInst = new THREE.InstancedMesh(rafterGeo, mats.darkTimber, rafterCount * 2);
  const dummy = new THREE.Object3D();
  let ri = 0;
  for (let i = 0; i < rafterCount; i++) {
    const rx = -innerW * 0.46 + (i / (rafterCount - 1)) * (innerW * 0.92);
    for (const side of [-1, 1] as const) {
      dummy.position.set(rx, eaveY + riseH * 0.5 - 0.12, zOff + side * halfD * 0.5);
      dummy.rotation.set(side * slopeAng, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rInst.setMatrixAt(ri++, dummy.matrix);
    }
  }
  rInst.instanceMatrix.needsUpdate = true;
  rInst.computeBoundingSphere();
  parent.add(rInst);

  // Authentic stepped `抬梁式` interior timber truss frames (`五架梁/瓜柱/三架梁/脊瓜柱`) clear of statues!
  if (bw >= 12.0) {
    buildTailiangTrussFrames(parent, geometries, innerW, innerD, eaveY - 0.14, riseH, mats, { zOffset: zOff });
  }

  // Coffered gilt caisson (`藻井`) for major worship halls
  if (opts?.withCaisson && bw >= 14 && bd >= 10) {
    const cw = Math.min(7.2, bw * 0.32);
    const cd = Math.min(5.6, bd * 0.34);
    const cy = eaveY + riseH * 0.52;
    addBox(parent, geometries, cw, 0.18, 0.26, 0, cy, zOff + cd * 0.5, mats.gildedBronze);
    addBox(parent, geometries, cw, 0.18, 0.26, 0, cy, zOff - cd * 0.5, mats.gildedBronze);
    addBox(parent, geometries, 0.26, 0.18, cd, -cw * 0.5, cy, zOff, mats.gildedBronze);
    addBox(parent, geometries, 0.26, 0.18, cd, cw * 0.5, cy, zOff, mats.gildedBronze);
    addBox(parent, geometries, cw * 0.68, 0.14, cd * 0.68, 0, cy + 0.24, zOff, mats.darkTimber);
    const medGeo = new THREE.CylinderGeometry(Math.min(1.05, cw * 0.18), Math.min(1.25, cw * 0.22), 0.16, 8);
    geometries.push(medGeo);
    const med = new THREE.Mesh(medGeo, mats.gildedBronze);
    med.position.set(0, cy + 0.14, zOff);
    parent.add(med);
  }
}

function addEaveDougong(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  d: number,
  y: number,
  mats: V92MaterialLibrary,
  style: "single-tie" | "double-ang" = "single-tie",
  scale = 0.85,
  disposeFns?: Array<() => void>,
) {
  // Single unified 4-SIDED `斗拱` ring + painted `旋子彩绘额枋` + `普拍枋` + `挑檐桁` + `雀替` knee-braces!
  buildFourSidedDougongRing(parent, geometries, w, d, y, mats, {
    style,
    scale,
    stepM: Math.max(2.4, w / Math.min(11, Math.max(4, Math.round(w / 3.0)))),
    includeArchitrave: true,
    includeQueti: true,
    architraveMat: mats.xuanziFrieze,
    includeGiltTrim: true,
    disposeFns,
  });
}

/**
 * Adds a slotted wall along local X at `wallCenterZ` with exact doorway cutouts,
 * solid colliders, optional window lattice bays, AND registers real interactive double-leaf doors!
 */
function buildSlottedWallZ(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  wallCenterZ: number,
  wallWidth: number,
  wallHeight: number,
  wallThick: number,
  baseY: number,
  openings: Array<{
    cx: number;
    w: number;
    h: number;
    doorId?: string;
    doorLabel?: string;
    initialOpen?: boolean;
    swingDir?: 1 | -1;
    bifold?: boolean;
    sixPanel?: boolean;
    eightPanel?: boolean;
    bifoldTight?: boolean;
    flatFold?: boolean;
    style?: "grand" | "carved-lattice" | "imperial-blue-lattice" | "lattice" | "palace-lattice" | "panel";
    skipDoorFrame?: boolean;
  }>,
  wallMat: THREE.Material,
  frameMat: THREE.Material,
  worldAnchor: [number, number, number],
  rotYDeg: number,
  idPrefix: string,
  colliders: V92CollisionBox[],
  mats?: V92MaterialLibrary,
  doorSpecs?: V92DoorSpec[],
  buildingId?: string,
  occluders?: THREE.Object3D[],
) {
  const sorted = [...openings].sort((a, b) => a.cx - b.cx);
  let cursorX = -wallWidth * 0.5;
  const wallMaxX = wallWidth * 0.5;

  const pushSegment = (x0: number, x1: number, segIdx: number) => {
    const w = x1 - x0;
    if (w < 0.08) return;
    const cx = (x0 + x1) * 0.5;
    addBox(parent, geometries, w, wallHeight, wallThick, cx, baseY + wallHeight * 0.5, wallCenterZ, wallMat, true, true, occluders);
    // NOTE: Window bays are owned EXCLUSIVELY by buildRhythmicWallWindowBays() — zero hidden legacy windows injected here!
    void mats;
    colliders.push(
      localBoxToWorldCollider(
        `${idPrefix}_W${segIdx}`,
        worldAnchor,
        rotYDeg,
        x0,
        x1,
        wallCenterZ - wallThick * 0.52,
        wallCenterZ + wallThick * 0.52,
        baseY,
        baseY + wallHeight,
        "wall",
      ),
    );
  };

  sorted.forEach((op, idx) => {
    const opLeft = op.cx - op.w * 0.5;
    const opRight = op.cx + op.w * 0.5;
    pushSegment(cursorX, opLeft, idx);
    const lintelH = Math.max(0.32, wallHeight - op.h);
    addBox(parent, geometries, op.w, lintelH, wallThick, op.cx, baseY + op.h + lintelH * 0.5, wallCenterZ, wallMat, false, true, occluders);
    // Solid door jamb frames strictly outside clear opening (skipped when a stone arch portal replaces them)
    if (!op.skipDoorFrame) {
      addBox(parent, geometries, 0.2, op.h, wallThick + 0.14, opLeft - 0.08, baseY + op.h * 0.5, wallCenterZ, frameMat);
      addBox(parent, geometries, 0.2, op.h, wallThick + 0.14, opRight + 0.08, baseY + op.h * 0.5, wallCenterZ, frameMat);
      addBox(parent, geometries, op.w + 0.36, 0.24, wallThick + 0.18, op.cx, baseY + op.h + 0.11, wallCenterZ, frameMat);
    }

    // Register genuine hinged double-leaf interactive door!
    if (doorSpecs && op.doorId && buildingId) {
      const worldCenter = localPtToWorld(worldAnchor, rotYDeg, op.cx, baseY, wallCenterZ);
      const isNorthFace = wallCenterZ < 0;
      const doorRotY = isNorthFace ? rotYDeg + 180 : rotYDeg;
      doorSpecs.push({
        id: op.doorId,
        buildingId,
        label: op.doorLabel ?? `${buildingId} 门`,
        worldCenter,
        rotYDeg: doorRotY,
        widthM: op.w,
        heightM: op.h,
        thicknessM: 0.1,
        initialOpen: op.initialOpen ?? false,
        swingDir: op.swingDir ?? -1,
        bifold: op.bifold ?? false,
        sixPanel: op.sixPanel ?? false,
        eightPanel: op.eightPanel ?? false,
        bifoldTight: op.bifoldTight ?? false,
        flatFold: op.flatFold ?? false,
        style: op.style,
      });
    }
    cursorX = opRight;
  });
  pushSegment(cursorX, wallMaxX, sorted.length);
}

/**
 * Adds a vertical step flight along local Z with EXACT discrete step-top walkable surface.
 */
function addAxisStepsLocalZ(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  centerX: number,
  width: number,
  zFrom: number,
  yFrom: number,
  zTo: number,
  yTo: number,
  riserCount: number,
  mat: THREE.Material,
  walkables: V92WalkableSurface[],
  id: string,
  label: string,
  worldAnchor: [number, number, number],
  rotYDeg: number,
  priority = 8,
) {
  const dz = zTo - zFrom;
  const dy = yTo - yFrom;
  const count = Math.max(1, riserCount);
  const treadLen = Math.abs(dz) / count;
  const minY = Math.min(yFrom, yTo) - 0.38;

  for (let i = 0; i < count; i++) {
    const t0 = i / count;
    const t1 = (i + 1) / count;
    const zMid = zFrom + dz * ((t0 + t1) * 0.5);
    const topY = dy >= 0 ? yFrom + t1 * dy : yFrom + t0 * dy;
    const h = Math.max(0.12, topY - minY);
    addBox(parent, geometries, width, h, treadLen + 0.015, centerX, topY - h * 0.5, zMid, mat, false, true);
  }

  const pA = localPtToWorld(worldAnchor, rotYDeg, centerX - width * 0.5, 0, Math.min(zFrom, zTo));
  const pB = localPtToWorld(worldAnchor, rotYDeg, centerX + width * 0.5, 0, Math.max(zFrom, zTo));
  const minX = Math.min(pA[0], pB[0]);
  const maxX = Math.max(pA[0], pB[0]);
  const minZ = Math.min(pA[2], pB[2]);
  const maxZ = Math.max(pA[2], pB[2]);

  const wFrom = localPtToWorld(worldAnchor, rotYDeg, centerX, 0, zFrom);
  const wTo = localPtToWorld(worldAnchor, rotYDeg, centerX, 0, zTo);
  const ux = wTo[0] - wFrom[0];
  const uz = wTo[2] - wFrom[2];
  const lenSq = ux * ux + uz * uz;

  walkables.push(
    makeRectWalkable({
      id,
      label,
      priority,
      kind: "stair",
      minX,
      maxX,
      minZ,
      maxZ,
      yFn: (wx, wz) => {
        const t = lenSq > 1e-6 ? ((wx - wFrom[0]) * ux + (wz - wFrom[2]) * uz) / lenSq : 0;
        return worldAnchor[1] + evaluateStairStepTopY(t, yFrom, yTo, count);
      },
      pad: 0.05,
    }),
  );
}

/**
 * Adds a sculpted `buildV80StatueLOD` Buddhist statue seated on a Sumeru throne
 * WITH tight solid collision box!
 */
function addSacredStatueWithCollider(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  archetype: V80StatueArchetypeId,
  localPos: [number, number, number],
  scale: number,
  mats: V92MaterialLibrary,
  worldAnchor: [number, number, number],
  rotYDeg: number,
  idPrefix: string,
  colliders: V92CollisionBox[],
  includeThrone = true,
  throneH = 1.0,
  localRotY = 0,
) {
  const [lx, ly, lz] = localPos;
  let seatY = ly;
  const throneR = Math.max(0.75, 0.68 * scale);

  if (includeThrone) {
    addBox(parent, geometries, throneR * 2.1, throneH * 0.3, throneR * 1.6, lx, ly + throneH * 0.15, lz, mats.whiteMarble);
    addBox(parent, geometries, throneR * 1.75, throneH * 0.45, throneR * 1.32, lx, ly + throneH * 0.525, lz, mats.cinnabarWood);
    addBox(parent, geometries, throneR * 2.0, throneH * 0.25, throneR * 1.52, lx, ly + throneH * 0.875, lz, mats.gildedBronze);
    seatY = ly + throneH;
  }

  if (mats.statues) {
    const lod = buildV80StatueLOD({
      archetype,
      pos: [lx, seatY, lz],
      rotY: localRotY,
      scale,
      mats: mats.statues,
      castShadow: true,
      disposables: geometries,
      name: `statue-${idPrefix}`,
    });
    parent.add(lod);
  } else {
    addBox(parent, geometries, throneR * 1.1, scale * 1.8, throneR * 0.9, lx, seatY + scale * 0.9, lz, mats.gildedBronze);
  }

  colliders.push(
    localBoxToWorldCollider(
      `COL_STATUE_${idPrefix}`,
      worldAnchor,
      rotYDeg,
      lx - throneR * 0.96,
      lx + throneR * 0.96,
      lz - throneR * 0.74,
      lz + throneR * 0.74,
      ly,
      seatY + scale * 2.1,
      "statue",
    ),
  );
}

/**
 * Adds a row of red-ochre meditation prayer cushions (`蒲团`).
 */
function addPrayerCushions(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  coords: Array<[number, number]>,
  baseY: number,
  mats: V92MaterialLibrary,
  seatKind: "kneel" | "sit" = "kneel",
  seatLabel = "礼拜蒲团",
  localYawRad = 0,
) {
  if (coords.length === 0) return;
  const geo = new THREE.CylinderGeometry(0.46, 0.5, 0.12, 12);
  geometries.push(geo);
  coords.forEach(([x, z]) => {
    const c = new THREE.Mesh(geo, mats.cushionFabric);
    c.position.set(x, baseY + 0.06, z);
    c.receiveShadow = true;
    parent.add(c);
    if (activePendingSeats) {
      activePendingSeats.push({
        parent,
        lx: x,
        ly: baseY,
        lz: z,
        kind: seatKind,
        hallId: parent.name || "HALL",
        label: seatLabel,
        localYawRad,
      });
    }
  });
}

/**
 * Adds authentic low tea table + lamp + incense + meditation desk inside retreat cottages or halls.
 */
function addFunctionalInteriorProps(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  entityId: string,
  bw: number,
  bd: number,
  stH: number,
  mats: V92MaterialLibrary,
  anchor: [number, number, number],
  rotYDeg: number,
  colliders: V92CollisionBox[],
) {
  // Small local helpers for clean, consistent handcrafted monastic furnishings
  const addCyl = (
    rTop: number,
    rBot: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    segs = 8,
  ) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    parent.add(m);
  };
  const addPottedIndoorPlant = (x: number, z: number, scale = 1.0) => {
    // Glazed bronze tapered planter w/ rolled gilt rim, dark soil & graceful multi-stem bamboo sprays (NO ugly cones!)
    addCyl(0.3 * scale, 0.2 * scale, 0.4 * scale, x, stH + 0.2 * scale, z, mats.bronzeBell, 14);
    const rimGeo = new THREE.TorusGeometry(0.3 * scale, 0.028 * scale, 8, 16);
    rimGeo.rotateX(Math.PI * 0.5);
    geometries.push(rimGeo);
    const rim = new THREE.Mesh(rimGeo, mats.gildedBronze);
    rim.position.set(x, stH + 0.4 * scale, z);
    parent.add(rim);
    addCyl(0.26 * scale, 0.26 * scale, 0.05 * scale, x, stH + 0.37 * scale, z, mats.darkCharcoalStone, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const rOff = (0.06 + (i % 2) * 0.055) * scale;
      const dx = Math.cos(a) * rOff;
      const dz = Math.sin(a) * rOff;
      const stemH = (1.15 + (i % 3) * 0.24) * scale;
      const stemG = new THREE.CylinderGeometry(0.014 * scale, 0.021 * scale, stemH, 6);
      geometries.push(stemG);
      const stem = new THREE.Mesh(stemG, mats.bambooFoliage);
      stem.position.set(x + dx, stH + 0.38 * scale + stemH * 0.5, z + dz);
      stem.rotation.z = -dx * 0.48;
      stem.rotation.x = dz * 0.48;
      parent.add(stem);
      // Graceful layered fanned bamboo leaf tufts
      for (let li = 0; li < 3; li++) {
        const la = a + li * 2.05;
        const tGeo = new THREE.IcosahedronGeometry((0.18 - li * 0.02) * scale, 1);
        geometries.push(tGeo);
        const tuft = new THREE.Mesh(tGeo, mats.bambooFoliage);
        tuft.scale.set(1.45, 0.3, 0.85);
        tuft.rotation.set(0.24 - li * 0.12, la, (li % 2 === 0 ? 1 : -1) * 0.28);
        tuft.position.set(
          x + dx * 1.45 + Math.cos(la) * 0.14 * scale,
          stH + 0.38 * scale + stemH - (0.08 + li * 0.22) * scale,
          z + dz * 1.45 + Math.sin(la) * 0.14 * scale,
        );
        parent.add(tuft);
      }
    }
  };
  const addBookcase = (x: number, z: number, w: number, h: number, rotY = 0) => {
    // True hollow open-front wooden bookcase so colorful thread-bound sutras & tea caddies show crisply inside!
    const bg = new THREE.Group();
    bg.position.set(x, stH, z);
    bg.rotation.y = rotY;
    parent.add(bg);
    const depth = 0.42;
    // Thin back panel tucked flush at rear (-0.19) + sculpted side uprights + top cornice + bottom plinth
    addBox(bg, geometries, w, h, 0.04, 0, h * 0.5, -depth * 0.5 + 0.02, mats.darkTimber);
    addBox(bg, geometries, 0.07, h, depth, -w * 0.5 + 0.035, h * 0.5, 0, mats.darkTimber);
    addBox(bg, geometries, 0.07, h, depth, w * 0.5 - 0.035, h * 0.5, 0, mats.darkTimber);
    addBox(bg, geometries, w + 0.12, 0.09, depth + 0.08, 0, h - 0.045, 0.02, mats.darkTimber);
    addBox(bg, geometries, w + 0.06, 0.03, depth + 0.09, 0, h - 0.1, 0.03, mats.gildedBronze);
    addBox(bg, geometries, w + 0.04, 0.16, depth + 0.03, 0, 0.08, 0.01, mats.darkTimber);
    const shelves = Math.max(3, Math.floor(h / 0.56));
    const scrollMats = [mats.wallImperialYellow, mats.cinnabarWood, mats.xuanziFrieze, mats.gildedBronze, mats.plasterWarm];
    for (let s = 0; s < shelves; s++) {
      const sy = 0.24 + s * ((h - 0.42) / shelves);
      addBox(bg, geometries, w - 0.1, 0.045, depth - 0.02, 0, sy, 0, mats.darkTimber);
      const cols = Math.max(4, Math.floor((w - 0.26) / 0.28));
      for (let c = 0; c < cols; c++) {
        const bx = -(w - 0.38) * 0.5 + (c / Math.max(1, cols - 1)) * (w - 0.38);
        const bh = 0.22 + ((s * 7 + c * 3) % 3) * 0.05;
        if ((s + c) % 5 === 3) {
          // Occasional glazed porcelain jar / incense vessel breaking shelf rhythm naturally
          const jarGeo = new THREE.CylinderGeometry(0.065, 0.055, bh * 0.88, 10);
          geometries.push(jarGeo);
          const jar = new THREE.Mesh(jarGeo, s % 2 === 0 ? mats.whiteMarble : mats.bronzeBell);
          jar.position.set(bx, sy + 0.022 + bh * 0.44, 0.03);
          bg.add(jar);
        } else {
          // Visible stack of bound sutra scrolls protruding cleanly into the open front shelf bay
          addBox(bg, geometries, 0.14, bh, 0.26, bx, sy + 0.022 + bh * 0.5, 0.03, scrollMats[(s + c) % scrollMats.length]);
        }
      }
    }
  };
  const addLanternPair = (spreadX: number, y: number, z: number) => {
    for (const sx of [-spreadX, spreadX]) {
      addCyl(0.018, 0.018, 0.72, sx, y + 0.46, z, mats.darkTimber, 6);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mats.lanternGlow);
      geometries.push(bulb.geometry);
      bulb.scale.set(1.0, 1.24, 1.0);
      bulb.position.set(sx, y, z);
      parent.add(bulb);
      addCyl(0.14, 0.16, 0.06, sx, y + 0.3, z, mats.cinnabarWood, 10);
      addCyl(0.15, 0.13, 0.06, sx, y - 0.3, z, mats.gildedBronze, 10);
      addCyl(0.025, 0.045, 0.26, sx, y - 0.46, z, mats.cinnabarWood, 8);
    }
  };
  const addIncenseAndTeaSet = (cx: number, topY: number, cz: number) => {
    // Wooden tea tray + brass tripod incense burner + glowing paper lamp + ceramic teapot w/ spout & lid + two cups
    addBox(parent, geometries, 0.64, 0.028, 0.42, cx + 0.02, topY + 0.014, cz + 0.06, mats.cinnabarWood);
    addCyl(0.14, 0.1, 0.19, cx - 0.44, topY + 0.095, cz - 0.02, mats.gildedBronze, 12);
    addCyl(0.095, 0.105, 0.28, cx + 0.48, topY + 0.14, cz - 0.06, mats.lanternGlow, 10);
    addCyl(0.11, 0.11, 0.03, cx + 0.48, topY + 0.29, cz - 0.06, mats.darkTimber, 10);
    // Rounded teapot body + lid knob + spout + twin celadon teacups
    const potGeo = new THREE.SphereGeometry(0.085, 12, 10);
    potGeo.scale(1.0, 0.78, 1.0);
    geometries.push(potGeo);
    const pot = new THREE.Mesh(potGeo, mats.whiteMarble);
    pot.position.set(cx + 0.04, topY + 0.092, cz + 0.05);
    parent.add(pot);
    addCyl(0.018, 0.025, 0.035, cx + 0.04, topY + 0.17, cz + 0.05, mats.gildedBronze, 8);
    addCyl(0.014, 0.022, 0.08, cx + 0.13, topY + 0.1, cz + 0.05, mats.whiteMarble, 8);
    addCyl(0.036, 0.026, 0.055, cx - 0.12, topY + 0.056, cz + 0.13, mats.whiteMarble, 10);
    addCyl(0.036, 0.026, 0.055, cx + 0.2, topY + 0.056, cz + 0.13, mats.whiteMarble, 10);
  };
  const createInkScreenSilkMaterial = () => {
    const drawSilk = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      // Aged warm silk parchment ground
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, "#e6d4ab");
      g.addColorStop(0.55, "#d9c290");
      g.addColorStop(1.0, "#b99c68");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Warm soft golden sun/moon halo
      const sun = ctx.createRadialGradient(w * 0.62, h * 0.24, 6, w * 0.62, h * 0.24, 96);
      sun.addColorStop(0.0, "rgba(255,244,205,0.85)");
      sun.addColorStop(0.5, "rgba(232,188,104,0.28)");
      sun.addColorStop(1.0, "rgba(232,188,104,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      // Misty layered Chinese ink-wash mountain ranges (`水墨山水`)
      const layers = [
        { y: 0.48, amp: 120, color: "rgba(92,102,94,0.28)" },
        { y: 0.60, amp: 100, color: "rgba(62,72,66,0.42)" },
        { y: 0.72, amp: 85, color: "rgba(42,46,42,0.58)" },
      ];
      layers.forEach((L, idx) => {
        ctx.fillStyle = L.color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const t = x / w;
          const peak = Math.sin(t * Math.PI * (1.8 + idx * 0.7) + idx * 1.4) * L.amp * 0.55
            + Math.cos(t * Math.PI * 3.6 + idx * 2.1) * L.amp * 0.28;
          ctx.lineTo(x, h * L.y - Math.abs(peak));
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      });
      // Delicate antique silk gold border frame + subtle bamboo silhouette strokes
      ctx.strokeStyle = "#9b722a";
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.strokeStyle = "#61461d";
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, w - 60, h - 60);
      ctx.strokeStyle = "rgba(38,44,34,0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.9);
      ctx.quadraticCurveTo(w * 0.25, h * 0.62, w * 0.18, h * 0.36);
      ctx.stroke();
    };
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 768;
      const ctx = c.getContext("2d");
      if (ctx) {
        drawSilk(ctx, 512, 768);
        tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
      }
    }
    return new THREE.MeshStandardMaterial({
      ...(tex ? { map: tex } : { color: 0xd9c290 }),
      roughness: 0.68,
      metalness: 0.08,
    });
  };
  const addFoldingScreen = (cx: number, cz: number, totalW: number, h: number) => {
    const panels = 4;
    const pw = totalW / panels;
    const silkMat = createInkScreenSilkMaterial();
    for (let i = 0; i < panels; i++) {
      const px = cx - totalW * 0.5 + (i + 0.5) * pw;
      const pz = cz + (i % 2 === 0 ? 0.09 : -0.09);
      const rot = (i % 2 === 0 ? 0.08 : -0.08);
      const pg = new THREE.Group();
      pg.position.set(px, stH, pz);
      pg.rotation.y = rot;
      parent.add(pg);
      // Raised carved feet + dark walnut outer frame + gilded inner molding + ink-wash silk panel
      addBox(pg, geometries, pw - 0.02, 0.14, 0.18, 0, 0.07, 0, mats.darkTimber);
      addBox(pg, geometries, pw - 0.04, h - 0.08, 0.07, 0, 0.12 + (h - 0.08) * 0.5, 0, mats.darkTimber);
      addBox(pg, geometries, pw - 0.18, h - 0.38, 0.09, 0, 0.12 + (h - 0.08) * 0.5 + 0.02, 0, silkMat);
      addBox(pg, geometries, pw - 0.22, 0.05, 0.11, 0, h - 0.14, 0, mats.gildedBronze);
      addBox(pg, geometries, pw - 0.22, 0.05, 0.11, 0, 0.32, 0, mats.gildedBronze);
    }
  };
  const addMingTeaTable = (x: number, z: number, w: number, d: number, h: number) => {
    // Sculpted Ming-style legged tea table (`明式茶几`) replacing chunky dark bricks
    const tg = new THREE.Group();
    tg.position.set(x, stH, z);
    parent.add(tg);
    addBox(tg, geometries, w, 0.065, d, 0, h - 0.032, 0, mats.darkTimber);
    addBox(tg, geometries, w + 0.02, 0.02, d + 0.02, 0, h - 0.07, 0, mats.gildedBronze);
    addBox(tg, geometries, w - 0.12, 0.09, d - 0.12, 0, h - 0.12, 0, mats.cinnabarWood);
    const lx = w * 0.5 - 0.09;
    const lz = d * 0.5 - 0.09;
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        addBox(tg, geometries, 0.07, h - 0.08, 0.07, sx * lx, (h - 0.08) * 0.5, sz * lz, mats.darkTimber);
      }
      // Side stretchers
      addBox(tg, geometries, 0.045, 0.045, d - 0.2, sx * lx, h * 0.28, 0, mats.darkTimber);
    }
    addBox(tg, geometries, w - 0.2, 0.04, 0.045, 0, h * 0.28, 0, mats.darkTimber);
  };
  const addArmchair = (x: number, z: number, rotY = 0) => {
    // Sculpted Ming-style rosewood Zen armchair (`明式官帽禅椅`) w/ 4 slender legs, stretchers, curved yoke backrest & plush cushion
    const cg = new THREE.Group();
    cg.position.set(x, stH, z);
    cg.rotation.y = rotY;
    parent.add(cg);
    const seatY = 0.44;
    // 4 slender legs + horizontal perimeter stretchers
    for (const sx of [-0.29, 0.29]) {
      for (const sz of [-0.26, 0.26]) {
        addBox(cg, geometries, 0.055, seatY, 0.055, sx, seatY * 0.5, sz, mats.darkTimber);
      }
      addBox(cg, geometries, 0.04, 0.04, 0.52, sx, 0.16, 0, mats.darkTimber);
    }
    addBox(cg, geometries, 0.58, 0.04, 0.04, 0, 0.18, 0.26, mats.darkTimber);
    addBox(cg, geometries, 0.58, 0.04, 0.04, 0, 0.18, -0.26, mats.darkTimber);
    // Seat apron frame + plush crimson silk cushion w/ gilt corner piping
    addBox(cg, geometries, 0.66, 0.075, 0.6, 0, seatY, 0, mats.darkTimber);
    addBox(cg, geometries, 0.56, 0.075, 0.5, 0, seatY + 0.06, 0.01, mats.cushionFabric);
    // Tall graceful yoke-rail backrest w/ open side posts & carved rosewood central splat
    addBox(cg, geometries, 0.055, 0.58, 0.055, -0.29, seatY + 0.31, -0.26, mats.darkTimber);
    addBox(cg, geometries, 0.055, 0.58, 0.055, 0.29, seatY + 0.31, -0.26, mats.darkTimber);
    addBox(cg, geometries, 0.72, 0.065, 0.065, 0, seatY + 0.61, -0.26, mats.darkTimber);
    addBox(cg, geometries, 0.22, 0.5, 0.035, 0, seatY + 0.31, -0.26, mats.cinnabarWood);
    addBox(cg, geometries, 0.16, 0.04, 0.045, 0, seatY + 0.54, -0.26, mats.gildedBronze);
    // Open sculpted armrests supported by slim front posts
    for (const sx of [-0.29, 0.29]) {
      addBox(cg, geometries, 0.048, 0.24, 0.048, sx, seatY + 0.14, 0.22, mats.darkTimber);
      addBox(cg, geometries, 0.06, 0.045, 0.52, sx, seatY + 0.26, -0.02, mats.darkTimber);
    }
  };

  // #28S01..#28S10 静修精舍 (serene solo retreat cottages upgraded with Wenshu-inspired walnut trim & calligraphy!)
  if (entityId.startsWith("#28S")) {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 3.25, mats, {
      plaques: [
        { title: "静观自在", lines: ["心定神清气自和", "松风竹影伴禅灯", "独居一室忘尘喧", "静坐须臾悟本心"], bg: "#2b1615" },
        { title: "清净安心", lines: ["一炷清香净六尘", "万缘放下见天真", "林深雾散晨钟起", "自性光明处处春"], bg: "#16243d" },
      ],
      withBanners: false,
      lightIntensity: 1.4,
      lightDist: 10,
      skipSouthWall: true,
    });
    // Center low woven mat (bottom = stH + 0.054, top = stH + 0.078 — clear +42mm above base floor!) + refined meditation desk
    addBox(parent, geometries, Math.min(3.8, bw * 0.56), 0.024, 2.7, 0, stH + 0.066, -bd * 0.06, mats.wallOchreHall);
    addBox(parent, geometries, 2.2, 0.46, 0.96, 0, stH + 0.23, -bd * 0.18, mats.darkTimber);
    addBox(parent, geometries, 2.0, 0.05, 0.78, 0, stH + 0.48, -bd * 0.18, mats.cinnabarWood);
    addIncenseAndTeaSet(0, stH + 0.5, -bd * 0.18);
    addPrayerCushions(parent, geometries, [[0, 0.48]], stH + 0.078, mats, "sit", "静修蒲团");
    // Low wooden meditation cot along west wall w/ folded saffron blanket & bolster pillow
    addBox(parent, geometries, 1.25, 0.38, 2.4, -bw * 0.32, stH + 0.19, -bd * 0.1, mats.darkTimber);
    addBox(parent, geometries, 1.12, 0.12, 2.26, -bw * 0.32, stH + 0.44, -bd * 0.1, mats.cushionFabric);
    addBox(parent, geometries, 1.08, 0.12, 0.85, -bw * 0.32, stH + 0.53, -bd * 0.22, mats.wallImperialYellow);
    addCyl(0.14, 0.14, 0.72, -bw * 0.32, stH + 0.56, -bd * 0.1 - 0.88, mats.plasterWarm, 8);
    // Sutra bookshelf tucked cleanly on north-east wall (never blocking east `清净安心` plaque!)
    addBookcase(bw * 0.31, -bd * 0.42, 1.55, 1.9, 0);
    addPottedIndoorPlant(bw * 0.34, bd * 0.26, 0.9);
    addLanternPair(1.5, stH + 2.95, 0.1);
    addCalligraphyPlaque(parent, geometries, "静观自在", 2.0, 0.66, 0, stH + 2.15, -bd * 0.5 + 0.32, 0, mats);
    colliders.push(
      localBoxToWorldCollider(`COL_${entityId}_DESK`, anchor, rotYDeg, -1.12, 1.12, -bd * 0.18 - 0.5, -bd * 0.18 + 0.5, stH, stH + 0.9, "altar"),
      localBoxToWorldCollider(`COL_${entityId}_BED`, anchor, rotYDeg, -bw * 0.32 - 0.64, -bw * 0.32 + 0.64, -bd * 0.1 - 1.22, -bd * 0.1 + 1.22, stH, stH + 0.9, "prop"),
      localBoxToWorldCollider(`COL_${entityId}_CASE`, anchor, rotYDeg, bw * 0.31 - 0.8, bw * 0.31 + 0.8, -bd * 0.42 - 0.24, -bd * 0.42 + 0.24, stH, stH + 1.9, "prop"),
    );
    return;
  }

  // #16 五观堂 (monastery refectory dining hall upgraded with Wenshu-inspired walnut trim & plaques!)
  if (entityId === "#16") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.6, mats, {
      plaques: [
        { title: "食存五观", lines: ["计功多少量彼来处", "忖己德行全缺应供", "防心离过贪等为宗", "正事良药为疗形枯"], bg: "#2b1615" },
        { title: "供养感恩偈", lines: ["为成道业受此食", "念念感恩慈悲心", "勤修精进酬施主", "常怀惜福静心行"], bg: "#16243d" },
        { title: "堂规清净", lines: ["止语威仪食有节", "细嚼慢咽心安定", "碗盏整齐无喧哗", "饭食亦是道场行"], bg: "#16243d" },
        { title: "五观赞颂", lines: ["法轮常转食轮随", "一饭一粥皆佛恩", "净念相继无染著", "清风明月共僧餐"], bg: "#2b1615" },
      ],
      withBanners: true,
      lightIntensity: 2.2,
      skipSouthWall: true,
    });
    addBox(parent, geometries, bw - 2.0, 0.024, bd - 2.0, 0, stH + 0.066, 0, mats.wallOchreHall);
    // Raised Abbot's head dais & lectern centered along back wall
    addBox(parent, geometries, 5.8, 0.24, 2.6, 0, stH + 0.12, -bd * 0.34, mats.darkTimber);
    addBox(parent, geometries, 3.6, 0.9, 1.12, 0, stH + 0.69, -bd * 0.34, mats.cinnabarWood);
    addBox(parent, geometries, 3.4, 0.68, 0.06, 0, stH + 0.65, -bd * 0.34 + 0.58, mats.wallImperialYellow);
    addIncenseAndTeaSet(0, stH + 1.14, -bd * 0.34);
    addArmchair(0, -bd * 0.34 - 0.92, 0);
    // 6 long dining tables with red lacquer benches & neat ceramic rice bowls
    for (const rx of [-6.0, 0, 6.0]) {
      for (const rz of [-1.4, 2.4]) {
        addBox(parent, geometries, 4.2, 0.78, 1.08, rx, stH + 0.39, rz, mats.darkTimber);
        addBox(parent, geometries, 3.9, 0.42, 0.36, rx, stH + 0.21, rz + 0.88, mats.cinnabarWood);
        addBox(parent, geometries, 3.9, 0.42, 0.36, rx, stH + 0.21, rz - 0.88, mats.cinnabarWood);
        for (const bx of [-1.45, -0.48, 0.48, 1.45]) {
          addCyl(0.11, 0.08, 0.1, rx + bx, stH + 0.83, rz + 0.24, mats.whiteMarble, 8);
          addCyl(0.11, 0.08, 0.1, rx + bx, stH + 0.83, rz - 0.24, mats.whiteMarble, 8);
        }
        colliders.push(
          localBoxToWorldCollider(`COL_#16_T_${rx}_${rz}`, anchor, rotYDeg, rx - 2.12, rx + 2.12, rz - 0.56, rz + 0.56, stH, stH + 1.0, "prop"),
        );
      }
    }
    // Side tea urn cabinet + north-west storage shelf (kept clear of west wall calligraphy plaques!)
    addBookcase(-bw * 0.34, -bd * 0.44, 3.0, 2.1, 0);
    addBox(parent, geometries, 2.4, 0.85, 0.9, bw * 0.38, stH + 0.425, -bd * 0.1, mats.darkTimber);
    addCyl(0.32, 0.28, 0.56, bw * 0.38 - 0.5, stH + 1.13, -bd * 0.1, mats.bronzeBell, 10);
    addCyl(0.32, 0.28, 0.56, bw * 0.38 + 0.5, stH + 1.13, -bd * 0.1, mats.bronzeBell, 10);
    addLanternPair(5.5, stH + 3.45, 0.4);
    addCalligraphyPlaque(parent, geometries, "食存五观", 3.8, 1.0, 0, stH + 3.4, -bd * 0.5 + 0.34, 0, mats);
    return;
  }

  // #17 云水僧寮 (monks' dormitory upgraded with Wenshu-inspired walnut trim & plaques!)
  if (entityId === "#17") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.4, mats, {
      plaques: [
        { title: "安心处", lines: ["云水僧寮安心居", "晨钟暮鼓伴读经", "清净守心忘俗虑", "行住坐卧皆道场"], bg: "#2b1615" },
        { title: "僧寮清规", lines: ["淡泊明志惜物力", "整洁威仪如古寺", "夜深寂静息妄念", "早起精进礼三宝"], bg: "#16243d" },
      ],
      withBanners: false,
      lightIntensity: 1.9,
      skipSouthWall: true,
    });
    for (const bx of [-5.2, 5.2]) {
      for (const bz of [-3.2, 0.9]) {
        addBox(parent, geometries, 2.5, 0.44, 1.25, bx, stH + 0.22, bz, mats.darkTimber);
        addBox(parent, geometries, 2.35, 0.12, 1.12, bx, stH + 0.5, bz, mats.plasterWarm);
        // Folded saffron quilt + bolster pillow
        addBox(parent, geometries, 0.92, 0.14, 1.06, bx + (bx < 0 ? -0.62 : 0.62), stH + 0.62, bz, mats.wallImperialYellow);
        addCyl(0.14, 0.14, 0.72, bx + (bx < 0 ? 0.86 : -0.86), stH + 0.62, bz, mats.cushionFabric, 8);
        // Bedside locker chest
        addBox(parent, geometries, 0.68, 0.64, 0.62, bx + (bx < 0 ? 1.65 : -1.65), stH + 0.32, bz, mats.cinnabarWood);
        colliders.push(
          localBoxToWorldCollider(`COL_#17_B_${bx}_${bz}`, anchor, rotYDeg, bx - 1.28, bx + 1.28, bz - 0.65, bz + 0.65, stH, stH + 0.9, "prop"),
        );
      }
    }
    // Shared study table, cushions, back robe wardrobes & hanging lanterns
    addBox(parent, geometries, 2.6, 0.76, 1.2, 0, stH + 0.38, -0.8, mats.darkTimber);
    addIncenseAndTeaSet(0, stH + 0.76, -0.8);
    addPrayerCushions(parent, geometries, [[-1.0, 0.3], [1.0, 0.3]], stH, mats, "sit", "静修蒲团");
    addBookcase(-4.0, -bd * 0.44, 3.0, 2.45, 0);
    addBookcase(4.0, -bd * 0.44, 3.0, 2.45, 0);
    addLanternPair(3.6, stH + 3.25, -0.5);
    addCalligraphyPlaque(parent, geometries, "安心处", 3.0, 0.86, 0, stH + 3.25, -bd * 0.5 + 0.34, 0, mats);
    return;
  }

  // #20 方丈禅院 (Abbot's Residence / Zen Courtyard upgraded to Wenshu museum standard!)
  if (entityId === "#20") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.8, mats, {
      plaques: [
        { title: "明心见性", lines: ["本来无一物", "何处惹尘埃", "静水照秋月", "禅心自朗明"], bg: "#2b1615" },
        { title: "方丈禅规", lines: ["坐断十方三世心", "一言半句透玄机", "接引四方参禅客", "慈悲智慧两庄严"], bg: "#16243d" },
        { title: "祖师心印", lines: ["直指人心见本性", "不立文字契真如", "云卷云舒随缘度", "松涛声里证无生"], bg: "#16243d" },
        { title: "般若清风", lines: ["一室焚香千古意", "半窗修竹万年心", "茶烟轻飏禅意远", "清净无尘福慧生"], bg: "#2b1615" },
      ],
      withBanners: true,
      lightIntensity: 2.3,
      skipSouthWall: true,
    });
    addBox(parent, geometries, Math.min(8.8, bw * 0.56), 0.024, bd * 0.58, 0, stH + 0.066, -0.6, mats.cinnabarWood);
    addFoldingScreen(0, -bd * 0.34, 6.8, 2.8);
    // Elevated Abbot's dais + grand carved sandalwood chair + front tea/calligraphy desk w/ golden apron
    addBox(parent, geometries, 5.2, 0.26, 2.6, 0, stH + 0.13, -bd * 0.2, mats.darkTimber);
    addBox(parent, geometries, 5.3, 0.06, 2.7, 0, stH + 0.28, -bd * 0.2, mats.gildedBronze);
    addArmchair(0, -bd * 0.24, 0);
    addBox(parent, geometries, 4.2, 0.86, 1.22, 0, stH + 0.43, -bd * 0.05, mats.cinnabarWood);
    addBox(parent, geometries, 4.0, 0.62, 0.06, 0, stH + 0.42, -bd * 0.05 + 0.62, mats.wallImperialYellow);
    addIncenseAndTeaSet(0, stH + 0.86, -bd * 0.05);
    // Flanking guest reception chairs & side tea tables
    for (const side of [-1, 1] as const) {
      addArmchair(side * 4.6, -1.6, -side * Math.PI * 0.5);
      addArmchair(side * 4.6, 1.4, -side * Math.PI * 0.5);
      addBox(parent, geometries, 0.85, 0.62, 0.85, side * 4.6, stH + 0.31, -0.1, mats.darkTimber);
      addCyl(0.1, 0.12, 0.14, side * 4.6, stH + 0.69, -0.1, mats.whiteMarble, 8);
      addBookcase(side * 6.8, -bd * 0.44, 3.2, 2.35, 0);
      addPottedIndoorPlant(side * (bw * 0.36), bd * 0.26, 1.15);
    }
    addLanternPair(4.2, stH + 3.55, 0.2);
    addCalligraphyPlaque(parent, geometries, "明心见性", 3.8, 1.0, 0, stH + 3.95, -bd * 0.5 + 0.34, 0, mats);
    colliders.push(
      localBoxToWorldCollider("COL_#20_DESK", anchor, rotYDeg, -2.15, 2.15, -bd * 0.05 - 0.64, -bd * 0.05 + 0.64, stH, stH + 1.0, "prop"),
    );
    return;
  }

  // #21 戒堂 (Precepts / Vinaya Hall upgraded to Wenshu museum standard!)
  if (entityId === "#21") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.6, mats, {
      plaques: [
        { title: "严净毗尼", lines: ["戒为无上菩提本", "应当具足持净戒", "身口意业常清净", "法灯长明护圣教"], bg: "#2b1615" },
        { title: "菩萨戒颂", lines: ["诸恶莫作众善奉", "自净其意是佛教", "持戒如护眼中珠", "三业澄明证自在"], bg: "#16243d" },
        { title: "毗尼正范", lines: ["威仪具足堪为人", "精严律行如冰清", "一念谨护不放逸", "清凉法界永安宁"], bg: "#16243d" },
        { title: "律院庄严", lines: ["戒香薰修遍十方", "德泽流芳佑众生", "恪守佛制无懈怠", "正法久住耀千秋"], bg: "#2b1615" },
      ],
      withBanners: true,
      lightIntensity: 2.2,
      skipSouthWall: true,
    });
    // Stepped ordination dais + gilded canopy backdrop + offering table
    addBox(parent, geometries, 6.6, 0.44, 3.4, 0, stH + 0.22, -bd * 0.28, mats.darkTimber);
    addBox(parent, geometries, 5.2, 0.3, 2.6, 0, stH + 0.59, -bd * 0.28, mats.cinnabarWood);
    addBox(parent, geometries, 5.8, 2.2, 0.16, 0, stH + 1.75, -bd * 0.41, mats.darkTimber);
    addBox(parent, geometries, 5.0, 1.75, 0.2, 0, stH + 1.75, -bd * 0.4, mats.gildedBronze);
    addBox(parent, geometries, 4.0, 0.94, 1.18, 0, stH + 0.47, -bd * 0.08, mats.cinnabarWood);
    addBox(parent, geometries, 3.8, 0.68, 0.06, 0, stH + 0.45, -bd * 0.08 + 0.6, mats.wallImperialYellow);
    addIncenseAndTeaSet(0, stH + 0.94, -bd * 0.08);
    addArmchair(0, -bd * 0.3, 0);
    // Symmetrical rows of precept study desks & meditation/study cushions
    for (const side of [-1, 1] as const) {
      for (const rz of [1.2, 3.0]) {
        addBox(parent, geometries, 2.8, 0.56, 0.68, side * 3.4, stH + 0.28, rz, mats.darkTimber);
        addPrayerCushions(parent, geometries, [[side * 2.6, rz + 0.65], [side * 4.2, rz + 0.65]], stH, mats, "sit", "静修蒲团");
      }
      addBookcase(side * 5.6, -bd * 0.44, 2.8, 2.25, 0);
      addPottedIndoorPlant(side * (bw * 0.35), bd * 0.28, 1.05);
    }
    addLanternPair(3.4, stH + 3.45, 0.2);
    addCalligraphyPlaque(parent, geometries, "严净毗尼", 3.6, 0.95, 0, stH + 3.65, -bd * 0.5 + 0.34, 0, mats);
    colliders.push(
      localBoxToWorldCollider("COL_#21_ALTAR", anchor, rotYDeg, -2.05, 2.05, -bd * 0.08 - 0.62, -bd * 0.08 + 0.62, stH, stH + 1.1, "altar"),
    );
    return;
  }

  // #13 延寿客堂 (Guest Reception Hall upgraded with Wenshu-grade walnut trim, plaques, Ming furniture & ink-wash screen!)
  if (entityId === "#13") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.4, mats, {
      plaques: [
        { title: "宾至如归", lines: ["客来莫道山水远", "一盏清茗暖尘心", "禅堂静处闻钟磬", "福慧双修岁月长"], bg: "#2b1615" },
        { title: "延寿清风", lines: ["松柏常青凝瑞气", "祥云深处护道场", "和颜爱语接四众", "善缘广结证吉祥"], bg: "#16243d" },
        { title: "茶禅一味", lines: ["沸水浮瓯香气远", "静心相对话真如", "万般尘念随烟散", "清凉自在是归途"], bg: "#16243d" },
        { title: "福田广种", lines: ["慈悲喜舍常相伴", "宽厚谦和德自馨", "法雨均沾千方客", "古刹清音耀古今"], bg: "#2b1615" },
      ],
      withBanners: true,
      lightIntensity: 2.1,
      skipSouthWall: true,
    });
    // Serene woven ochre & gilt-bordered central aisle runner (cleanly raised >= +34mm / +51mm above base jinzhuanFloor — zero Z-fighting!)
    addBox(parent, geometries, 3.38, 0.02, bd * 0.68 + 0.16, 0, stH + 0.06, 0.2, mats.gildedBronze);
    addBox(parent, geometries, 3.2, 0.026, bd * 0.68, 0, stH + 0.074, 0.2, mats.wallOchreHall);
    addFoldingScreen(0, -bd * 0.34, 5.4, 2.45);
    addMingTeaTable(0, -bd * 0.14, 3.4, 1.08, 0.8);
    addIncenseAndTeaSet(0, stH + 0.8, -bd * 0.14);
    for (const side of [-1, 1] as const) {
      for (const rz of [-0.6, 1.6]) {
        addArmchair(side * 4.2, rz, -side * Math.PI * 0.5);
      }
      addMingTeaTable(side * 4.2, 0.5, 0.88, 0.88, 0.62);
      addCyl(0.085, 0.1, 0.14, side * 4.2, stH + 0.69, 0.5, mats.whiteMarble, 10);
      // Hollow sutra/tea cabinets tucked cleanly on north wall corners (never blocking east/west calligraphy plaques!)
      addBookcase(side * 6.0, -bd * 0.43, 2.8, 2.15, 0);
      addPottedIndoorPlant(side * (bw * 0.36), bd * 0.26, 1.05);
    }
    addLanternPair(3.8, stH + 3.4, 0.3);
    addCalligraphyPlaque(parent, geometries, "宾至如归", 3.4, 0.9, 0, stH + 3.55, -bd * 0.5 + 0.34, 0, mats);
    colliders.push(
      localBoxToWorldCollider("COL_#13_DESK", anchor, rotYDeg, -1.75, 1.75, -bd * 0.14 - 0.56, -bd * 0.14 + 0.56, stH, stH + 1.0, "prop"),
    );
    return;
  }

  // #15 祖堂 (Patriarchs' Ancestral Hall upgraded with Wenshu-grade walnut trim & ancestral plaques!)
  if (entityId === "#15") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.6, mats, {
      plaques: [
        { title: "祖德流芳", lines: ["法脉渊源千古耀", "祖师心印代代传", "饮水思源常礼敬", "正法久住利人天"], bg: "#2b1615" },
        { title: "慎终追远", lines: ["一灯能续千年暗", "万世德泽庇丛林", "虔诚缅怀诸先德", "精进不忘弘誓愿"], bg: "#16243d" },
        { title: "法乳长流", lines: ["禅灯朗朗照古今", "祖风淳厚护净戒", "慈悲广被无边际", "报恩济世显真如"], bg: "#16243d" },
        { title: "薪火相传", lines: ["迦叶拈花传妙法", "达摩西来指本心", "宗门历代皆龙象", "后学继志证菩提"], bg: "#2b1615" },
      ],
      withBanners: true,
      lightIntensity: 2.15,
      skipSouthWall: true,
    });
    // Solemn stepped ancestral shrine (`祖师牌位龛`) with 5 gilded memorial tablets
    addBox(parent, geometries, 7.2, 0.62, 1.8, 0, stH + 0.31, -bd * 0.32, mats.darkTimber);
    addBox(parent, geometries, 6.2, 0.44, 1.35, 0, stH + 0.84, -bd * 0.32, mats.cinnabarWood);
    for (const tx of [-2.0, -1.0, 0, 1.0, 2.0]) {
      addBox(parent, geometries, 0.44, 1.28, 0.24, tx, stH + 1.7, -bd * 0.34, mats.cinnabarWood);
      addBox(parent, geometries, 0.3, 1.04, 0.28, tx, stH + 1.72, -bd * 0.32, mats.gildedBronze);
    }
    // Long red-draped offering altar table + censer + flanking cushions & lanterns
    addBox(parent, geometries, 4.6, 0.92, 1.15, 0, stH + 0.46, -bd * 0.08, mats.cinnabarWood);
    addBox(parent, geometries, 4.4, 0.68, 0.06, 0, stH + 0.44, -bd * 0.08 + 0.58, mats.wallImperialYellow);
    addIncenseAndTeaSet(0, stH + 0.92, -bd * 0.08);
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, 0.58, 2.6, 0.12, side * 4.4, stH + 2.4, -bd * 0.3, mats.wallImperialYellow);
      addBox(parent, geometries, 0.42, 2.35, 0.16, side * 4.4, stH + 2.4, -bd * 0.3, mats.cinnabarWood);
      addPottedIndoorPlant(side * (bw * 0.36), bd * 0.24, 1.1);
    }
    addPrayerCushions(parent, geometries, [[-2.0, 1.8], [0, 1.8], [2.0, 1.8], [-2.0, 3.2], [0, 3.2], [2.0, 3.2]], stH, mats);
    addLanternPair(3.8, stH + 3.5, 0.0);
    addCalligraphyPlaque(parent, geometries, "祖德流芳", 3.6, 0.95, 0, stH + 3.55, -bd * 0.5 + 0.34, 0, mats);
    colliders.push(
      localBoxToWorldCollider("COL_#15_ALTAR", anchor, rotYDeg, -2.35, 2.35, -bd * 0.08 - 0.6, -bd * 0.08 + 0.6, stH, stH + 1.1, "altar"),
    );
    return;
  }

  // #23 莲池水榭 / #35 莲苑茶寮 (tea house tables upgraded with Wenshu-inspired walnut trim & zen tea plaques!)
  if (entityId === "#23" || entityId === "#35") {
    if (entityId === "#35") {
      addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 3.85, mats, {
        plaques: [
          { title: "禅茶一味", lines: ["吃茶去处见真如", "一盏清茗洗尘心", "松风煮雪声如涛", "藕花深处话清凉"], bg: "#2b1615" },
          { title: "清韵茶偈", lines: ["水静莲香自在开", "杯中明月照灵台", "静坐闲看云聚散", "半盏春风入禅怀"], bg: "#16243d" },
        ],
        withBanners: false,
        lightIntensity: 1.85,
        skipSouthWall: true,
      });
    }
    for (const [tx, tz] of [[-2.8, -1.0], [2.8, -1.0], [0, -2.4]] as Array<[number, number]>) {
      addBox(parent, geometries, 1.9, 0.56, 1.15, tx, stH + 0.28, tz, mats.darkTimber);
      addBox(parent, geometries, 1.75, 0.05, 1.0, tx, stH + 0.58, tz, mats.cinnabarWood);
      addIncenseAndTeaSet(tx, stH + 0.6, tz);
      addPrayerCushions(parent, geometries, [[tx - 1.0, tz], [tx + 1.0, tz]], stH, mats, "sit", "静修蒲团");
      colliders.push(
        localBoxToWorldCollider(`COL_${entityId}_TEA_${tx}_${tz}`, anchor, rotYDeg, tx - 0.96, tx + 0.96, tz - 0.6, tz + 0.6, stH, stH + 0.9, "prop"),
      );
    }
    if (entityId === "#35") {
      addBookcase(0, -bd * 0.42, 4.0, 2.5, 0);
      addPottedIndoorPlant(-bw * 0.36, bd * 0.22, 1.05);
      addPottedIndoorPlant(bw * 0.36, bd * 0.22, 1.05);
      addLanternPair(3.0, stH + 3.15, 0.0);
      addCalligraphyPlaque(parent, geometries, "清韵禅茶", 3.0, 0.84, 0, stH + 3.1, -bd * 0.5 + 0.32, 0, mats);
    }
    return;
  }

  // #22 大寮 (monastery kitchen upgraded with clean stone dado, walnut cornice & warm lighting!)
  if (entityId === "#22") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 4.2, mats, {
      plaques: [
        { title: "香积典范", lines: ["典座用心调五味", "净洁供养报四恩", "火候从容无焦躁", "米面菜蔬皆修行"], bg: "#2b1615" },
        { title: "惜福常净", lines: ["粒粒皆是信施恩", "水火清净厨中严", "少欲知足安僧众", "欢喜作务福德圆"], bg: "#16243d" },
      ],
      withBanners: false,
      lightIntensity: 1.9,
      isCleanWashhouse: true,
      skipSouthWall: true,
    });
    addBox(parent, geometries, bw * 0.68, 0.96, 1.38, 0, stH + 0.48, -bd * 0.28, mats.whiteMarble);
    for (const wx of [-2.8, 0, 2.8]) {
      addCyl(0.72, 0.68, 0.28, wx, stH + 1.1, -bd * 0.28, mats.darkCharcoalStone, 12);
      addCyl(0.56, 0.68, 0.26, wx, stH + 1.34, -bd * 0.28, mats.bronzeBell, 12);
    }
    // Side storage pantry racks w/ grain & pickle earthenware jars
    for (const side of [-1, 1] as const) {
      // Waist-high pantry shelves keeping east/west calligraphy plaques (`香积典范`/`惜福常净`) fully readable
      addBookcase(side * (bw * 0.4), -0.2, 3.6, 1.02, -side * Math.PI * 0.5);
      for (const jz of [1.8, 2.9]) {
        addCyl(0.32, 0.26, 0.68, side * (bw * 0.34), stH + 0.34, jz, mats.cinnabarWood, 10);
        addCyl(0.28, 0.28, 0.08, side * (bw * 0.34), stH + 0.7, jz, mats.darkTimber, 10);
      }
    }
    addBox(parent, geometries, 3.2, 0.78, 1.15, 0, stH + 0.39, 1.2, mats.darkTimber);
    addLanternPair(3.4, stH + 3.15, 0.1);
    colliders.push(
      localBoxToWorldCollider("COL_#22_CNTR", anchor, rotYDeg, -bw * 0.35, bw * 0.35, -bd * 0.28 - 0.7, -bd * 0.28 + 0.7, stH, stH + 1.4, "prop"),
    );
    return;
  }

  // #33 西苑净房 / #34 北苑东净房 (clean, dignified cedar-and-stone washhouse interiors — NO Buddha statues!)
  if (entityId === "#33" || entityId === "#34") {
    addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 3.6, mats, {
      withBanners: false,
      lightIntensity: 1.55,
      isCleanWashhouse: true,
      skipSouthWall: true,
    });
    for (const side of [-1, 1] as const) {
      // Neat carved wood privacy partition & white marble basin counter with brass washbasins
      addBox(parent, geometries, 0.12, 2.15, 2.0, side * (bw * 0.2), stH + 1.08, -bd * 0.24, mats.darkTimber);
      addBookcase(side * (bw * 0.38), bd * 0.04, 2.4, 2.15, -side * Math.PI * 0.5);
      addBox(parent, geometries, 2.2, 0.74, 0.86, side * (bw * 0.26), stH + 0.37, -bd * 0.3, mats.whiteMarble);
      addCyl(0.32, 0.24, 0.22, side * (bw * 0.26), stH + 0.85, -bd * 0.3, mats.bronzeBell, 12);
    }
    addPottedIndoorPlant(-bw * 0.34, bd * 0.26, 0.82);
    addPottedIndoorPlant(bw * 0.34, bd * 0.26, 0.82);
    addLanternPair(2.2, stH + 2.9, 0.0);
    addCalligraphyPlaque(parent, geometries, "清净庄严", 2.2, 0.62, 0, stH + 2.85, -bd * 0.5 + 0.32, 0, mats);
    return;
  }

  // Default richly furnished serene hall (#42, etc.) w/ Wenshu-inspired walnut trim!
  addWenshuInspiredInteriorFinishing(parent, geometries, bw, bd, stH, 3.6, mats, {
    plaques: [
      { title: "守护净土", lines: ["勤勉值守护伽蓝", "青灯古刹心常安", "林间巡护无懈怠", "清风明月伴禅门"], bg: "#2b1615" },
    ],
    withBanners: false,
    lightIntensity: 1.45,
    skipSouthWall: true,
  });
  const dw = Math.min(3.8, bw * 0.44);
  addMingTeaTable(0, -bd * 0.16, dw, 1.08, 0.8);
  addIncenseAndTeaSet(0, stH + 0.8, -bd * 0.16);
  addPrayerCushions(parent, geometries, [[-1.1, bd * 0.1], [0, bd * 0.1], [1.1, bd * 0.1]], stH, mats, "sit", "静修蒲团");
  for (const side of [-1, 1] as const) {
    if (bw >= 10) {
      addBookcase(side * (bw * 0.32), -bd * 0.42, 2.4, 2.05, 0);
      addPottedIndoorPlant(side * (bw * 0.32), bd * 0.22, 0.95);
    }
  }
  addLanternPair(Math.min(3.2, bw * 0.28), stH + 3.05, 0.0);
  colliders.push(
    localBoxToWorldCollider(`COL_${entityId}_DESK`, anchor, rotYDeg, -dw * 0.52, dw * 0.52, -bd * 0.16 - 0.56, -bd * 0.16 + 0.56, stH, stH + 1.0, "prop"),
  );
}

/**
 * Builds a SOLID CLOSED monumental memorial pagoda (`灵云塔林`) with ZERO doors,
 * ZERO interior rooms, and ZERO entrance steps. Supports 3 authentic Han-Buddhist
 * typologies: `"octagonal"`, `"square-tang"`, and `"stupa"` (`覆钵塔`).
 */
function buildClosedPagoda(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  id: string,
  anchor: [number, number, number],
  width: number,
  height: number,
  tiers: number,
  style: "octagonal" | "square-tang" | "stupa",
  tone: "stone" | "ochre" | "warm",
  mats: V92MaterialLibrary,
  colliders: V92CollisionBox[],
  occluders: THREE.Object3D[],
) {
  const [ax, ay, az] = anchor;
  const stH = Math.max(0.55, Math.min(1.15, width * 0.16));
  const stW = width + 1.15;
  // Authentic weathered Shaolin Pagoda Forest palette: aged terracotta-ochre brick, buff sandstone & blue-grey limestone!
  const bodyMat =
    tone === "stone"
      ? mats.wallGreyBrick
      : tone === "ochre"
      ? mats.sutraRedBrick
      : mats.wallOchreHall;
  const baseMat = tone === "stone" ? mats.rockStone : mats.graniteFlagstone;
  const eaveMat = mats.darkCharcoalStone;
  const trimMat = tone === "stone" ? mats.stoneRailing : mats.wallOchreHall;

  // Solid buried stone plinth so pagodas sit flush into sloped north terrain
  const plinthDrop = 1.65;
  const plinthFullH = stH + plinthDrop;

  if (style === "stupa") {
    addBox(parent, geometries, stW, plinthFullH, stW, 0, stH - plinthFullH * 0.5, 0, baseMat, false, true, occluders);
    addBox(parent, geometries, width * 0.9, 0.52, width * 0.9, 0, stH + 0.26, 0, trimMat, true, true, occluders);
    const bowlBaseY = stH + 0.52;
    const bowlH = height * 0.46;
    const bowlPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const r =
        t < 0.25
          ? width * (0.28 + t * 0.52)
          : width * (0.4 * Math.sin(Math.min(1, (t - 0.12) / 0.88) * Math.PI * 0.85) + 0.08 * (1 - t));
      bowlPts.push(new THREE.Vector2(Math.max(0.16, r), t * bowlH));
    }
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 16);
    geometries.push(bowlGeo);
    const bowl = new THREE.Mesh(bowlGeo, bodyMat);
    bowl.position.y = bowlBaseY; bowl.castShadow = true; bowl.receiveShadow = true;
    parent.add(bowl);
    occluders.push(bowl);
    const hY = bowlBaseY + bowlH;
    addBox(parent, geometries, width * 0.36, height * 0.07, width * 0.36, 0, hY + height * 0.035, 0, baseMat, true, true, occluders);
    const spireGeo = new THREE.ConeGeometry(width * 0.15, height * 0.26, 10);
    geometries.push(spireGeo);
    const spire = new THREE.Mesh(spireGeo, eaveMat);
    spire.position.y = hY + height * 0.2;
    parent.add(spire);
  } else if (style === "square-tang") {
    // Photo-faithful weathered square dense-eave brick pagoda (`方形叠涩密檐砖塔`)
    addBox(parent, geometries, stW, plinthFullH, stW, 0, stH - plinthFullH * 0.5, 0, baseMat, false, true, occluders);
    addBox(parent, geometries, stW * 0.9, 0.26, stW * 0.9, 0, stH + 0.13, 0, eaveMat, false, true);
    const shaftH = height * 0.34;
    const eaveZoneH = height * 0.5;
    const spireH = height * 0.14;
    const shaftY = stH + 0.26;
    // Tall ground-story brick shaft (`塔身`) w/ recessed carved stone epitaph plaque (`石刻塔铭`)
    addBox(parent, geometries, width * 0.92, shaftH, width * 0.92, 0, shaftY + shaftH * 0.5, 0, bodyMat, true, true, occluders);
    addBox(parent, geometries, width * 0.44, shaftH * 0.46, 0.1, 0, shaftY + shaftH * 0.52, width * 0.46 + 0.03, baseMat);
    addBox(parent, geometries, width * 0.34, shaftH * 0.36, 0.14, 0, shaftY + shaftH * 0.52, width * 0.46 + 0.05, mats.darkCharcoalStone);
    // Closely stacked corbeled dense eaves (`叠涩密檐`)
    const eStart = shaftY + shaftH;
    const stepH = eaveZoneH / tiers;
    for (let i = 0; i < tiers; i++) {
      const shrink = 1 - i * (0.48 / Math.max(1, tiers));
      const tw = width * 0.9 * shrink;
      const y0 = eStart + i * stepH;
      // Dark recessed brick shadow neck
      addBox(parent, geometries, tw * 0.92, stepH * 0.62, tw * 0.92, 0, y0 + stepH * 0.31, 0, bodyMat, true, true, occluders);
      // Corbeled flaring lower brick band + crisp weathered grey stone eave slab
      addBox(parent, geometries, tw * 1.16, stepH * 0.22, tw * 1.16, 0, y0 + stepH * 0.68, 0, trimMat, true, true);
      addBox(parent, geometries, tw * 1.3, stepH * 0.24, tw * 1.3, 0, y0 + stepH * 0.88, 0, eaveMat, true, true);
    }
    // Weathered stone lotus-bud / bottle finial (`石刻宝瓶塔刹`)
    const topY = eStart + eaveZoneH;
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.16, width * 0.22, spireH * 0.28, 8), baseMat);
    const fBud = new THREE.Mesh(new THREE.ConeGeometry(width * 0.11, spireH * 0.72, 8), eaveMat);
    geometries.push(fBase.geometry, fBud.geometry);
    fBase.position.y = topY + spireH * 0.14;
    fBud.position.y = topY + spireH * 0.64;
    parent.add(fBase, fBud);
  } else {
    // Photo-faithful weathered hexagonal/octagonal dense-eave brick-and-stone pagoda (`六角/八角密檐砖石塔`)
    const sides = tiers >= 7 ? 8 : 6;
    const baseGeo = new THREE.CylinderGeometry(stW * 0.52, stW * 0.58, plinthFullH, sides);
    const waistGeo = new THREE.CylinderGeometry(width * 0.48, width * 0.52, 0.34, sides);
    geometries.push(baseGeo, waistGeo);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = stH - plinthFullH * 0.5;
    baseMesh.receiveShadow = true;
    const waistMesh = new THREE.Mesh(waistGeo, eaveMat);
    waistMesh.position.y = stH + 0.17;
    parent.add(baseMesh, waistMesh);
    occluders.push(baseMesh);

    const shaftH = height * (tiers >= 7 ? 0.26 : 0.32);
    const eaveZoneH = height * (tiers >= 7 ? 0.56 : 0.5);
    const spireH = height * 0.13;
    const shaftY = stH + 0.34;
    const r0 = width * 0.46;
    const shaftGeo = new THREE.CylinderGeometry(r0 * 0.96, r0, shaftH, sides);
    geometries.push(shaftGeo);
    const shaft = new THREE.Mesh(shaftGeo, bodyMat);
    shaft.position.y = shaftY + shaftH * 0.5;
    shaft.castShadow = true; shaft.receiveShadow = true;
    parent.add(shaft);
    occluders.push(shaft);
    // Front stone epitaph tablet (`塔铭碑`) + blind arch niche
    addBox(parent, geometries, width * 0.32, shaftH * 0.5, 0.12, 0, shaftY + shaftH * 0.52, r0 * 0.88, baseMat);
    addBox(parent, geometries, width * 0.24, shaftH * 0.38, 0.16, 0, shaftY + shaftH * 0.52, r0 * 0.89, mats.darkCharcoalStone);

    const eStart = shaftY + shaftH;
    const stepH = eaveZoneH / tiers;
    for (let i = 0; i < tiers; i++) {
      const shrink = 1 - i * (0.48 / Math.max(1, tiers));
      const r = r0 * shrink;
      const y0 = eStart + i * stepH;
      const coreGeo = new THREE.CylinderGeometry(r * 0.9, r * 0.94, stepH * 0.68, sides);
      const flareGeo = new THREE.CylinderGeometry(r * 1.18, r * 1.0, stepH * 0.2, sides);
      const lipGeo = new THREE.CylinderGeometry(r * 1.24, r * 1.28, stepH * 0.22, sides);
      geometries.push(coreGeo, flareGeo, lipGeo);
      const core = new THREE.Mesh(coreGeo, bodyMat);
      core.position.y = y0 + stepH * 0.34;
      core.castShadow = true; core.receiveShadow = true;
      const flare = new THREE.Mesh(flareGeo, trimMat);
      flare.position.y = y0 + stepH * 0.72;
      const lip = new THREE.Mesh(lipGeo, eaveMat);
      lip.position.y = y0 + stepH * 0.9;
      parent.add(core, flare, lip);
    }

    const topY = eStart + eaveZoneH;
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.28, r0 * 0.38, spireH * 0.28, sides), baseMat);
    const fBud = new THREE.Mesh(new THREE.ConeGeometry(r0 * 0.18, spireH * 0.72, sides), eaveMat);
    geometries.push(fBase.geometry, fBud.geometry);
    fBase.position.y = topY + spireH * 0.14;
    fBud.position.y = topY + spireH * 0.64;
    parent.add(fBase, fBud);

    // Authentic Shaolin foreground grand 7-tier pagoda horseshoe grey-brick enclosure wall + incense altar & stele!
    if (tiers >= 7 && width >= 4.2) {
      const ew = stW * 0.76;
      const ez = stW * 0.72;
      const wallH = 1.05;
      addBox(parent, geometries, ew * 2, wallH, 0.34, 0, wallH * 0.5 - 0.15, -ez, mats.wallGreyBrick, false, true);
      addBox(parent, geometries, 0.34, wallH, ez * 2.1, -ew, wallH * 0.5 - 0.15, 0.1, mats.wallGreyBrick, false, true);
      addBox(parent, geometries, 0.34, wallH, ez * 2.1, ew, wallH * 0.5 - 0.15, 0.1, mats.wallGreyBrick, false, true);
      // Small carved stone incense altar & flanking memorial stele inside court
      addBox(parent, geometries, 1.35, 0.62, 0.72, 0, 0.31, stW * 0.68, baseMat);
      addBox(parent, geometries, 0.72, 1.65, 0.22, ew * 0.58, 0.82, stW * 0.68, mats.wallGreyBrick);
      addBox(parent, geometries, 0.86, 0.16, 0.32, ew * 0.58, 1.7, stW * 0.68, eaveMat);
    }
  }

  // Solid impenetrable collider wrapping the closed monument base
  const half = stW * 0.46;
  colliders.push({
    id: `COL_${id}_SOLID`,
    minX: ax - half,
    maxX: ax + half,
    minZ: az - half,
    maxZ: az + half,
    minY: ay - 1.5,
    maxY: ay + height + 1.0,
    kind: "wall",
  });
}

function buildPavilion(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  entity: V92EntityRecord,
  mats: V92MaterialLibrary,
  colliders: V92CollisionBox[],
  occluders: THREE.Object3D[],
) {
  const bw = entity.bodySize.width;
  const bd = entity.bodySize.depth;
  const bh = entity.bodySize.height;
  const stH = entity.stylobate?.height ?? 0.45;
  const stW = entity.stylobate?.width ?? bw + 1.6;
  const stD = entity.stylobate?.depth ?? bd + 1.6;

  addBox(parent, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
  const colH = (bh - stH) * 0.55;
  const isNorthTrailPavilion = entity.id === "#27" || entity.id === "#36";
  if (isNorthTrailPavilion) {
    // Place 4 exact symmetric corner entasis pillars matching all 4 corners of the curved cuanshan roof
    // so zero pillars are missing and all 4 cardinal sides (N/S/E/W) remain completely open!
    const radius = 0.21;
    const plinthH = 0.32;
    const xOff = bw * 0.42;
    const zOff = bd * 0.42;
    const colGeo = createEntasisColumnGeometry(radius, Math.max(1.2, colH - plinthH), 0.89, 10);
    const plinthGeo = createStoneZhuchuPlinthGeometry(radius, plinthH);
    geometries.push(colGeo, plinthGeo);
    const corners: Array<[number, number]> = [
      [-xOff, zOff],
      [xOff, zOff],
      [-xOff, -zOff],
      [xOff, -zOff],
    ];
    corners.forEach(([px, pz], idx) => {
      const pm = new THREE.Mesh(plinthGeo, mats.whiteMarble);
      pm.position.set(px, stH, pz);
      pm.receiveShadow = true;
      const cm = new THREE.Mesh(colGeo, mats.cinnabarWood);
      cm.position.set(px, stH + plinthH, pz);
      cm.receiveShadow = true;
      parent.add(pm, cm);
      const cr = radius * 1.15;
      colliders.push(
        localBoxToWorldCollider(
          `COL_PILLAR_${entity.id}_${idx}`,
          entity.anchor,
          entity.rotYDeg,
          px - cr,
          px + cr,
          pz - cr,
          pz + cr,
          stH,
          stH + colH,
          "pillar",
        ),
      );
    });
  } else {
    addEntasisPeristyle(
      parent,
      geometries,
      bw * 0.84,
      bd * 0.84,
      colH,
      stH,
      mats,
      0.2,
      false,
      false,
      {
        idPrefix: entity.id,
        anchor: entity.anchor,
        rotYDeg: entity.rotYDeg,
        colliders,
      },
    );
  }

  if (entity.id === "#30" || entity.id === "#31") {
    addBox(parent, geometries, 1.15, 2.35, 0.45, 0, stH + 1.25, 0, mats.rockStone, true);
    addBox(parent, geometries, 1.5, 0.42, 0.85, 0, stH + 0.21, 0, mats.whiteMarble);
  } else {
    addBox(parent, geometries, 1.2, 0.65, 1.2, 0, stH + 0.325, 0, mats.stoneRailing);
    // Flanking curved stone viewing benches inside #27 & #36 pavilions (interactive sit spots!)
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, 0.56, 0.44, 1.65, side * 1.48, stH + 0.22, 0, mats.stoneRailing);
      if (activePendingSeats) {
        activePendingSeats.push({
          parent,
          lx: side * 1.48,
          ly: stH,
          lz: 0,
          kind: "sit",
          hallId: entity.id,
          label: `${entity.name.replace(/（.*）/, "")}石凳`,
          localYawRad: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        });
      }
    }
  }

  const roof = createCurvedCuanshanRoof(
    bw * 0.5,
    bd * 0.5,
    stH + colH,
    (bh - stH) * 0.46,
    1.15,
    0.34,
    0.26,
  );
  mountRoofPack(parent, geometries, roof, mats.greyRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);

  const [ax, ay, az] = entity.anchor;
  colliders.push({
    id: `COL_${entity.id}_CENTER`,
    minX: ax - 0.85,
    maxX: ax + 0.85,
    minZ: az - 0.85,
    maxZ: az + 0.85,
    minY: ay,
    maxY: ay + bh,
    kind: "pillar",
  });
}

export function buildV92Buildings(
  bundle: V92ConstructionBundle,
  mats: V92MaterialLibrary,
): V92BuildingBuildResult {
  const group = new THREE.Group();
  group.name = "V92_Entities_54";

  const geometries: THREE.BufferGeometry[] = [];
  const extraDisposeFns: Array<() => void> = [];
  const walkables: V92WalkableSurface[] = [];
  const colliders: V92CollisionBox[] = [];
  const doorSpecs: V92DoorSpec[] = [];
  const occluders: THREE.Object3D[] = [];
  const portalProbes: V92PortalClearanceProbe[] = [];
  const offeringStations: V92OfferingStationSpec[] = [];
  const seatSpots: V92SeatSpot[] = [];
  const pendingSeats: PendingSeatSpot[] = [];
  activePendingSeats = pendingSeats;
  const hallLabels: V92HallLabelAnchor[] = [];
  const zoneNames: V92ZoneNameBounds[] = [];
  const builtEntityIds: string[] = [];
  let carvedDoorMats: ReturnType<typeof createCarvedLatticeDoorMaterials> | null = null;
  const getCarvedDoorMats = () => {
    if (!carvedDoorMats) {
      carvedDoorMats = createCarvedLatticeDoorMaterials();
      extraDisposeFns.push(() => carvedDoorMats?.dispose());
    }
    return carvedDoorMats;
  };
  const addCarvedLatticeBayScreen = (
    p: THREE.Object3D,
    geos: THREE.BufferGeometry[],
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
  ) => {
    const cm = getCarvedDoorMats();
    const panels = Math.max(1, Math.round(w / 1.35));
    const pw = w / panels;
    const wainH = h * 0.34;
    const waistH = 0.24;
    const latBot = wainH + waistH + 0.08;
    const latH = Math.max(0.5, h - latBot - 0.12);
    // Outer frame rails
    addBox(p, geos, w + 0.16, 0.14, 0.22, cx, baseY + h - 0.07, cz, cm.frameMat);
    addBox(p, geos, w + 0.16, 0.14, 0.22, cx, baseY + 0.07, cz, cm.frameMat);
    for (let i = 0; i <= panels; i++) {
      addBox(p, geos, 0.11, h, 0.22, cx - w * 0.5 + i * pw, baseY + h * 0.5, cz, cm.frameMat);
    }
    for (let i = 0; i < panels; i++) {
      const px = cx - w * 0.5 + (i + 0.5) * pw;
      const innerW = Math.max(0.24, pw - 0.14);
      addBox(p, geos, innerW, Math.max(0.32, wainH - 0.1), 0.12, px, baseY + wainH * 0.5 + 0.02, cz, cm.wainscotMat);
      addBox(p, geos, pw - 0.06, 0.1, 0.18, px, baseY + wainH + 0.02, cz, cm.frameMat);
      addBox(p, geos, innerW, waistH - 0.04, 0.12, px, baseY + wainH + waistH * 0.5 + 0.04, cz, cm.frameMat);
      addBox(p, geos, pw - 0.06, 0.1, 0.18, px, baseY + wainH + waistH + 0.06, cz, cm.frameMat);
      addBox(p, geos, innerW, latH, 0.1, px, baseY + latBot + latH * 0.5, cz, cm.windowLatticeMat);
    }
  };

  let waterMesh: THREE.Mesh | null = null;
  let lotusPads: THREE.Group | null = null;
  let bellGroup: THREE.Group | null = null;
  let strikerGroup: THREE.Group | null = null;

  for (const entity of bundle.entities) {
    const eGroup = new THREE.Group();
    eGroup.name = `ENTITY_${entity.id}`;
    const [ax, ay, az] = entity.anchor;
    eGroup.position.set(ax, ay, az);
    eGroup.rotation.y = THREE.MathUtils.degToRad(entity.rotYDeg);

    if (!["POND01", "PLAT01", "#38", "#40", "#41"].includes(entity.id)) {
      const cleanName = entity.name.replace(/（.*?）/g, "").trim();
      const isScaled03 = entity.id === "#03" && V92_FEATURE_FLAGS.enableMainHall03ScaleUp;
      hallLabels.push({
        id: entity.id,
        name: cleanName,
        x: ax,
        y:
          ay +
          (isScaled03
            ? V93_MAIN_HALL_03_SPEC.stH + V93_MAIN_HALL_03_SPEC.wallH + V93_MAIN_HALL_03_SPEC.roofH
            : entity.bodySize.height) +
          2.2,
        z: isScaled03 ? az - 2.1 : az,
        maxDistM: entity.id.startsWith("#28S") ? 45 : isScaled03 ? 135 : 95,
      });
    }

    // ------------------------------------------------------------
    // 1. POND01
    // ------------------------------------------------------------
    if (entity.id === "POND01") {
      const w = entity.bodySize.width;
      const d = entity.bodySize.depth;
      const innerW = w - 2.0;
      const innerD = d - 2.0;
      addBox(eGroup, geometries, w, 0.55, 1.0, 0, 0.08, d * 0.5 - 0.5, mats.stoneRailing);
      addBox(eGroup, geometries, w, 0.55, 1.0, 0, 0.08, -d * 0.5 + 0.5, mats.stoneRailing);
      addBox(eGroup, geometries, 1.0, 0.55, d - 2, -w * 0.5 + 0.5, 0.08, 0, mats.stoneRailing);
      addBox(eGroup, geometries, 1.0, 0.55, d - 2, w * 0.5 - 0.5, 0.08, 0, mats.stoneRailing);

      const waterGeo = new THREE.PlaneGeometry(innerW, innerD, 12, 16);
      waterGeo.rotateX(-Math.PI / 2);
      geometries.push(waterGeo);
      waterMesh = new THREE.Mesh(waterGeo, mats.waterSurface);
      waterMesh.position.y = -0.1;
      waterMesh.receiveShadow = true;
      eGroup.add(waterMesh);

      lotusPads = new THREE.Group();
      const padGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.05, 9);
      const flowerGeo = new THREE.ConeGeometry(0.28, 0.35, 6);
      geometries.push(padGeo, flowerGeo);
      let seed = 777;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 42; i++) {
        const px = (rand() - 0.5) * (innerW - 6);
        const pz = (rand() - 0.5) * (innerD - 8);
        const pad = new THREE.Mesh(padGeo, mats.lotusLeaf);
        const sc = 0.65 + rand() * 0.85;
        pad.scale.set(sc, 1, sc);
        pad.position.set(px, -0.06, pz);
        lotusPads.add(pad);
        if (i % 3 === 0) {
          const fl = new THREE.Mesh(flowerGeo, mats.lotusPink);
          fl.rotation.x = Math.PI;
          fl.position.set(px, 0.14, pz);
          lotusPads.add(fl);
        }
      }
      eGroup.add(lotusPads);

      colliders.push({
        id: "COL_POND01_WATER",
        minX: ax - innerW * 0.5,
        maxX: ax + innerW * 0.5,
        minZ: az - innerD * 0.5,
        maxZ: az + innerD * 0.5,
        minY: -2,
        maxY: 2.5,
        kind: "water",
      });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 2. PLAT01 + #29 -> SOARING CLOUD-SEA MEDITATION SANCTUARY (124.0m Cliff Peak!)
    // ------------------------------------------------------------
    if (entity.id === "PLAT01") {
      const w = entity.bodySize.width;
      const d = entity.bodySize.depth;
      // Monumental layered vertical cliff massif descending 124m beneath deck to the mountain foot!
      // Strict non-overlapping Y stack eliminates ALL Z-fighting across cliff mass, deck slab & lotus inlay.
      const skirtH = 124.0;
      addBox(eGroup, geometries, w + 0.8, skirtH, d + 0.8, 0, -0.58 - skirtH * 0.5, 0, mats.rockStone, false, true);
      // Carved stepped rocky cliff buttresses flanking west/south/east corners for dramatic vertical relief
      // (north face stays flush & clean for the embedded Cliffside Monk Rooms `崖壁僧房`!)
      for (const [bx, bz, bw, bd, bh] of [
        [-w * 0.5 - 1.2, -4.0, 3.6, 10.5, 96.0],
        [-w * 0.5 - 0.8, 8.2, 2.8, 7.2, 78.0],
        [w * 0.5 + 1.0, 2.0, 3.0, 12.0, 92.0],
        [10.2, d * 0.5 + 0.6, 8.6, 2.2, 64.0],
        [-10.4, d * 0.5 + 0.6, 8.2, 2.2, 64.0],
      ] as Array<[number, number, number, number, number]>) {
        addBox(eGroup, geometries, bw, bh, bd, bx, -2.4 - bh * 0.5, bz, mats.rockStone, false, true);
      }

      // Clean solid granite masonry foundation apron beneath PLAT01 south stair seam (zero floating overhang!)
      const stairLen = 8.0; // Z = -262.0 -> -270.0 (local +22.0 -> +14.0)
      const stairDrop = 3.4; // Y = 88.6 -> 92.0 (local -3.4 -> 0.0)
      const stairW = 7.2;
      const zStartLocal = d * 0.5 + stairLen; // +22.0 (world Z = -262.0)
      const zEndLocal = d * 0.5; // +14.0 (world Z = -270.0)

      // Solid deep masonry pedestal strictly BENEATH the 14 granite steps (Z_local = 14.0 -> 21.85, NEVER protruding across VR21!)
      addBox(eGroup, geometries, stairW + 0.8, 22.0, stairLen - 0.15, 0, -stairDrop - 11.12, d * 0.5 + stairLen * 0.5 - 0.08, mats.rockStone, false, true);
      // Compact flush granite landing threshold strictly at zStartLocal (+22.0, world Z = -262.0), flush with VR21 tread (+0.16m lift)
      addBox(eGroup, geometries, stairW + 0.4, 0.72, 1.35, 0, -stairDrop - 0.24, zStartLocal - 0.35, mats.graniteFlagstone, false, true);
      // Downward-sloped stone transition apron hugging VR21's exact arrival pitch (-262.0 -> -259.6, NEVER sticking up above the trail!)
      const apronLen = 2.8;
      const apronDrop = 2.15;
      const apronGeo = new THREE.BoxGeometry(stairW + 0.15, 0.48, Math.hypot(apronLen, apronDrop));
      geometries.push(apronGeo);
      const apron = new THREE.Mesh(apronGeo, mats.graniteFlagstone);
      apron.position.set(0, -stairDrop - apronDrop * 0.5 - 0.14, zStartLocal + apronLen * 0.5 - 0.05);
      apron.rotation.x = Math.atan2(apronDrop, apronLen);
      apron.receiveShadow = true;
      eGroup.add(apron);

      // 14 crisp solid granite stone steps climbing seamlessly from VR21 (-3.4m + 0.12m lift) up to PLAT01 deck (0.0m)
      const stepCount = 14;
      const stepD = stairLen / stepCount;
      const stepBaseY = -stairDrop + 0.12;
      const stepH = (0 - stepBaseY) / stepCount;
      for (let si = 0; si < stepCount; si++) {
        const syTop = stepBaseY + (si + 1) * stepH;
        const szCenter = zStartLocal - (si + 0.5) * stepD;
        const blockH = syTop - (-stairDrop - 0.32);
        addBox(
          eGroup,
          geometries,
          stairW,
          Math.max(0.28, blockH),
          stepD + 0.04,
          0,
          syTop - Math.max(0.28, blockH) * 0.5,
          szCenter,
          mats.graniteFlagstone,
          false,
          true,
        );
      }

      // Clean world-proportioned deck slab with zero Z-fighting against stone foundation
      const deckGeo = new THREE.BoxGeometry(w + 0.35, 0.58, d + 0.35);
      const deckUv = deckGeo.attributes.uv;
      const deckNorm = deckGeo.attributes.normal;
      for (let ui = 0; ui < deckUv.count; ui++) {
        if (Math.abs(deckNorm.getY(ui)) > 0.5) {
          deckUv.setXY(ui, deckUv.getX(ui) * ((w + 0.35) / 4.8), deckUv.getY(ui) * ((d + 0.35) / 4.8));
        } else {
          // Horizontal side band UVs match stone thickness so zero stretched horizontal stripes appear!
          deckUv.setXY(ui, deckUv.getX(ui) * 5.0, deckUv.getY(ui) * 0.16);
        }
      }
      deckUv.needsUpdate = true;
      geometries.push(deckGeo);
      const deckMesh = new THREE.Mesh(deckGeo, mats.courtyardPlaza);
      deckMesh.position.y = -0.29;
      deckMesh.receiveShadow = true;
      eGroup.add(deckMesh);

      const medGeo = new THREE.CylinderGeometry(5.6, 5.6, 0.032, 8);
      const innerMedGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.032, 16);
      geometries.push(medGeo, innerMedGeo);
      const med = new THREE.Mesh(medGeo, mats.bluestone);
      med.position.y = 0.016;
      med.receiveShadow = true;
      const innerMed = new THREE.Mesh(innerMedGeo, mats.graniteFlagstone);
      innerMed.position.y = 0.048;
      innerMed.receiveShadow = true;
      eGroup.add(med, innerMed);

      // Low meditation stone plinths + woven reed cushions facing the boundless north cloud sea & opposite cliff grottoes
      for (const [mx, mz] of [
        [-4.2, -5.8],
        [0.0, -7.2],
        [4.2, -5.8],
      ] as Array<[number, number]>) {
        addBox(eGroup, geometries, 1.55, 0.28, 1.55, mx, 0.14, mz, mats.stoneRailing, false, true);
        addPrayerCushions(eGroup, geometries, [[mx, mz]], 0.28, mats);
      }

      // Sculpted traditional stone benches (`抱鼓石凳`) grounded solidly around the panoramic terrace
      for (const [bx, bz, ry] of [
        [-11.8, -4.5, Math.PI * 0.5],
        [11.8, -4.5, -Math.PI * 0.5],
        [-7.8, -10.8, 0],
        [7.8, -10.8, 0],
      ] as Array<[number, number, number]>) {
        addCarvedStoneBench(eGroup, geometries, bx, bz, ry, mats);
      }

      // Solitary poetic twisted corner bonsai pine (`崖松`) in far NW corner — never blocks view!
      const bGroup = new THREE.Group();
      bGroup.position.set(-14.2, 0, -10.8);
      addBox(bGroup, geometries, 2.2, 0.65, 2.2, 0, 0.325, 0, mats.rockStone, true, true);
      const tGeo = new THREE.CylinderGeometry(0.14, 0.26, 2.4, 8);
      geometries.push(tGeo);
      const trunk = new THREE.Mesh(tGeo, mats.pineTrunk);
      trunk.position.set(0.35, 1.5, 0.2);
      trunk.rotation.z = -0.34;
      bGroup.add(trunk);
      const cGeo = new THREE.SphereGeometry(0.95, 10, 8);
      geometries.push(cGeo);
      for (const [cx, cy, cz, sx, sy, sz] of [
        [0.95, 2.55, 0.25, 1.45, 0.45, 1.15],
        [1.55, 2.25, -0.35, 1.1, 0.38, 0.9],
        [-0.25, 2.75, 0.55, 1.15, 0.42, 1.0],
      ] as Array<[number, number, number, number, number, number]>) {
        const pad = new THREE.Mesh(cGeo, mats.lotusLeaf);
        pad.position.set(cx, cy, cz);
        pad.scale.set(sx, sy, sz);
        bGroup.add(pad);
      }
      eGroup.add(bGroup);

      for (const [lx, lz] of [[-16, -12], [16, -12], [-16, 12], [16, 12]] as Array<[number, number]>) {
        addBox(eGroup, geometries, 0.65, 1.35, 0.65, lx, 0.675, lz, mats.stoneRailing);
        addBox(eGroup, geometries, 0.52, 0.52, 0.52, lx, 1.6, lz, mats.lanternGlow);
        addBox(eGroup, geometries, 0.92, 0.35, 0.92, lx, 2.02, lz, mats.stoneRailing);
      }

      const newelGeo = createWangzhuNewelPostGeometry(0.16, 1.15);
      geometries.push(newelGeo);
      const rH = 0.98;
      const addParapet = (bw: number, bd: number, bx: number, bz: number) => {
        addBox(eGroup, geometries, bw, rH, bd, bx, rH * 0.5, bz, mats.stoneRailing);
        colliders.push({
          id: `COL_PLAT01_${bx}_${bz}`,
          minX: ax + bx - bw * 0.5,
          maxX: ax + bx + bw * 0.5,
          minZ: az + bz - bd * 0.5,
          maxZ: az + bz + bd * 0.5,
          minY: ay - 0.5,
          maxY: ay + rH + 0.8,
          kind: "guardrail",
        });
      };
      addParapet(w, 0.38, 0, -d * 0.5 + 0.19);
      addParapet(0.38, d, -w * 0.5 + 0.19, 0);
      // Continuous closed east stone parapet — Cliffside Monk Rooms entrance moved strictly to the foot of the mountain (`山下`)!
      addParapet(0.38, d, w * 0.5 - 0.19, 0);

      const southSideLen = w * 0.5 - 3.6;
      addParapet(southSideLen, 0.38, -(3.6 + southSideLen * 0.5), d * 0.5 - 0.19);
      addParapet(southSideLen, 0.38, 3.6 + southSideLen * 0.5, d * 0.5 - 0.19);

      // Flanking sloped carved stone cheek walls (`垂带踏跺石栏`) guiding the eye cleanly from VR21 up onto PLAT01
      const cheekSlopeLen = Math.hypot(stairLen, stairDrop);
      const cheekPitch = Math.atan2(stairDrop, stairLen);
      for (const sgn of [-1, 1] as const) {
        const cx = sgn * (stairW * 0.5 + 0.24);
        const cheekGeo = new THREE.BoxGeometry(0.46, 1.05, cheekSlopeLen + 0.35);
        geometries.push(cheekGeo);
        const cheek = new THREE.Mesh(cheekGeo, mats.stoneRailing);
        cheek.position.set(cx, -stairDrop * 0.5 + 0.45, (zStartLocal + zEndLocal) * 0.5);
        cheek.rotation.x = cheekPitch;
        cheek.castShadow = true;
        cheek.receiveShadow = true;
        eGroup.add(cheek);

        // Top & bottom white marble wangzhu newel posts framing the arrival stair cleanly
        const topPost = new THREE.Mesh(newelGeo, mats.whiteMarble);
        topPost.position.set(cx, 0, zEndLocal - 0.19);
        const botPost = new THREE.Mesh(newelGeo, mats.whiteMarble);
        botPost.position.set(cx, -stairDrop, zStartLocal + 0.12);
        eGroup.add(topPost, botPost);

        colliders.push({
          id: `COL_PLAT01_STAIR_CHEEK_${sgn}`,
          minX: ax + cx - 0.28,
          maxX: ax + cx + 0.28,
          minZ: az + zEndLocal,
          maxZ: az + zStartLocal + 0.35,
          minY: ay - stairDrop - 0.6,
          maxY: ay + 1.4,
          kind: "guardrail",
        });
      }

      offeringStations.push({
        id: "STATION_SUMMIT",
        hallId: "#29",
        hallName: "云海观景台",
        kind: "summit-censer",
        standPos: [V93_SUMMIT_CENTER_X, V93_SUMMIT_ELEVATION_Y, V93_SUMMIT_CENTER_Z + 1.5],
        targetPos: [V93_SUMMIT_CENTER_X, V93_SUMMIT_ELEVATION_Y, V93_SUMMIT_CENTER_Z - 1.5],
        rotYDeg: 0,
        triggerRadiusM: 4.5,
      });

      walkables.push(
        makeRectWalkable({
          id: "WALK_PLAT01_DECK",
          label: "云海观景台顶面",
          priority: 5,
          kind: "platform",
          minX: ax - w * 0.5,
          maxX: ax + w * 0.5,
          minZ: az - d * 0.5,
          maxZ: az + d * 0.5,
          yFn: () => ay,
        }),
        makeOrientedWalkableQuad({
          id: "WALK_PLAT01_ARRIVAL_STAIR",
          label: "云海观景台石阶",
          priority: 7,
          kind: "stair",
          ax: ax,
          ay: ay - stairDrop,
          az: az + zStartLocal + 0.65,
          bx: ax,
          by: ay,
          bz: az + zEndLocal,
          widthM: stairW,
          endPadM: 0.35,
          sidePadM: 0.12,
        }),
      );
      portalProbes.push({
        buildingId: "PLAT01",
        label: "云海观景台南侧宽口",
        x: V93_SUMMIT_CENTER_X,
        z: V93_SUMMIT_SOUTH_EDGE_Z,
        expectedY: V93_SUMMIT_ELEVATION_Y,
        radiusM: 0.6,
      });
      hallLabels.push({
        id: "PLAT01",
        name: "云海观景台",
        x: V93_SUMMIT_CENTER_X,
        y: V93_SUMMIT_ELEVATION_Y + 3.6,
        z: V93_SUMMIT_CENTER_Z,
        maxDistM: 260,
      });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    if (entity.id === "#29") {
      eGroup.name = "ENTITY_#29_OPEN_VIEWING_TERRACE_MARKER";
      portalProbes.push({
        buildingId: "#29",
        label: "云海观景台中心区",
        x: V93_SUMMIT_CENTER_X,
        z: V93_SUMMIT_CENTER_Z + 3.5,
        expectedY: V93_SUMMIT_ELEVATION_Y,
        radiusM: 0.6,
      });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 3. #39 大型石牌坊（寺院围墙外入口标志）
    // ------------------------------------------------------------
    if (entity.id === "#39") {
      const pillarXs = [-8.4, -3.9, 3.9, 8.4];
      for (const px of pillarXs) {
        const isMain = Math.abs(px) < 5.0;
        const pH = isMain ? 10.6 : 8.6;
        // Carved抱鼓石 drum plinth bases + monolithic weathered white-marble stone piers
        addBox(eGroup, geometries, 1.38, 0.88, 2.35, px, 0.44, 0, mats.graniteFlagstone);
        addBox(eGroup, geometries, 1.08, 1.12, 1.88, px, 1.44, 0, mats.whiteMarble);
        addBox(eGroup, geometries, 0.82, pH, 0.82, px, pH * 0.5 + 0.5, 0, mats.whiteMarble, true);
        addBox(eGroup, geometries, 1.08, 0.34, 1.08, px, pH + 0.5, 0, mats.graniteFlagstone);
        colliders.push({
          id: `COL_#39_P_${px}`,
          minX: ax + px - 0.62,
          maxX: ax + px + 0.62,
          minZ: az - 0.9,
          maxZ: az + 0.9,
          minY: ay,
          maxY: ay + pH,
          kind: "pillar",
        });
      }
      // Carved marble lower & upper crossbeams spanning all 3 bays
      addBox(eGroup, geometries, 18.6, 0.86, 0.96, 0, 6.8, 0, mats.whiteMarble);
      addBox(eGroup, geometries, 18.8, 0.46, 1.12, 0, 7.65, 0, mats.graniteFlagstone);
      addBox(eGroup, geometries, 8.8, 0.92, 1.04, 0, 9.2, 0, mats.whiteMarble);
      addCalligraphyPlaque(eGroup, geometries, "云上梵境", 4.8, 1.24, 0, 8.15, 0.56, 0, mats);
      addCalligraphyPlaque(eGroup, geometries, "回头是岸", 4.8, 1.24, 0, 8.15, -0.56, Math.PI, mats);
      // Triple overhanging grey-slate carved stone pailou roofs (`三楼冲天石牌坊`)
      addLegacyCurvedHallRoof(eGroup, geometries, 8.6, 2.35, 2.65, 10.6, 1.15, mats.greyRoofTile, mats, "xieshan", false, occluders);
      const leftR = new THREE.Group();
      leftR.position.set(-6.15, 0, 0);
      addLegacyCurvedHallRoof(leftR, geometries, 5.2, 1.9, 1.9, 8.4, 0.95, mats.greyRoofTile, mats, "xieshan", false, occluders);
      eGroup.add(leftR);
      const rightR = new THREE.Group();
      rightR.position.set(6.15, 0, 0);
      addLegacyCurvedHallRoof(rightR, geometries, 5.2, 1.9, 1.9, 8.4, 0.95, mats.greyRoofTile, mats, "xieshan", false, occluders);
      eGroup.add(rightR);

      portalProbes.push({ buildingId: "#39", label: "南麓大型石牌坊中门", x: 0, z: V93_GATE39_Z, expectedY: 0, radiusM: 0.6 });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 4. #38 南山大照壁 (Wutai-style three-bay stepped carved brick & sandstone relief spirit wall)
    // ------------------------------------------------------------
    if (entity.id === "#38") {
      if (V92_FEATURE_FLAGS.showSouthScreenWall38) {
        const brickMat = mats.spiritWallBrick ?? mats.wallGreyBrick;
        const diamondMat = mats.spiritWallDiamond ?? mats.plasterWarm;
        const friezeMat = mats.spiritWallFrieze ?? mats.rockStone;
        const medCenterMat = mats.spiritWallMedallionCenter ?? mats.gildedBronze;
        const medSideMat = mats.spiritWallMedallionSide ?? mats.gildedBronze;
        const spandrelMat = mats.spiritWallSpandrel ?? mats.rockStone;
        const stoneTrim = mats.wallQuietStucco;
        const tileMat = mats.greyRoofTile;
        const ridgeMat = mats.darkCharcoalStone;

        // 1) Monumental carved Xumizuo stone base (`须弥座`, 17.8m wide x 2.5m deep x 1.05m high -> leaves 9m wide clear passages both sides!)
        addBox(eGroup, geometries, 17.8, 0.28, 2.5, 0, 0.14, 0, stoneTrim);
        addBox(eGroup, geometries, 17.3, 0.14, 2.24, 0, 0.35, 0, brickMat);
        addBox(eGroup, geometries, 16.9, 0.36, 1.98, 0, 0.60, 0, friezeMat);
        addBox(eGroup, geometries, 17.4, 0.14, 2.26, 0, 0.85, 0, stoneTrim);
        addBox(eGroup, geometries, 17.6, 0.16, 2.38, 0, 0.99, 0, diamondMat);
        // Sculpted corner guardian beasts (`角兽`) resting on outer base shoulders
        for (const sx of [-8.45, 8.45] as const) {
          for (const sz of [-0.95, 0.95] as const) {
            addBox(eGroup, geometries, 0.34, 0.32, 0.28, sx, 1.22, sz, diamondMat);
            const headGeo = new THREE.SphereGeometry(0.15, 8, 8);
            geometries.push(headGeo);
            const head = new THREE.Mesh(headGeo, diamondMat);
            head.position.set(sx, 1.46, sz * 1.05);
            eGroup.add(head);
          }
        }

        const baseY = 1.06;
        const baySpecs = [
          { cx: -5.7, w: 4.4, h: 4.0, pw: 3.1, ph: 2.3, medR: 0.56, medMat: medSideMat, brackets: 4 },
          { cx: 0.0, w: 7.0, h: 4.9, pw: 4.6, ph: 3.2, medR: 0.88, medMat: medCenterMat, brackets: 7 },
          { cx: 5.7, w: 4.4, h: 4.0, pw: 3.1, ph: 2.3, medR: 0.56, medMat: medSideMat, brackets: 4 },
        ];
        const wallD = 1.34;
        // Solid outer masonry piers framing the three stepped bays
        for (const [px, ph] of [[-8.2, 4.0], [-3.5, 4.9], [3.5, 4.9], [8.2, 4.0]] as Array<[number, number]>) {
          addBox(eGroup, geometries, 0.96, ph, wallD + 0.08, px, baseY + ph * 0.5, 0, brickMat, true, true, occluders);
        }

        const addCarvedRoofTier = (cx: number, w: number, eaveY: number, roofH: number, isCenter: boolean) => {
          // Generous eave overhang extending well beyond both outer brick piers (±8.68m) and inner piers (±3.98m)
          const roofCX = isCenter ? cx : cx + (cx < 0 ? -0.58 : 0.58);
          const rw = isCenter ? 9.1 : 6.32;
          const rd = wallD + (isCenter ? 1.88 : 1.56);
          const halfD = rd * 0.5;
          const slopeLen = Math.hypot(halfD, roofH);
          const tilt = Math.atan2(roofH, halfD);
          // Front & back sloped grey-tile roof planes (FrontSide opaque boxes)
          for (const dir of [-1, 1] as const) {
            const slope = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.16, slopeLen), tileMat);
            geometries.push(slope.geometry);
            slope.position.set(roofCX, eaveY + roofH * 0.5, dir * halfD * 0.5);
            slope.rotation.x = dir * tilt;
            eGroup.add(slope);
            // Round drip-tile eave fascia (`瓦当滴水檐`)
            addBox(eGroup, geometries, rw + 0.12, 0.15, 0.15, roofCX, eaveY + 0.02, dir * (halfD - 0.02), ridgeMat);
          }
          // Solid gable infill wedge behind slopes
          addBox(eGroup, geometries, Math.max(w, rw - 0.8), roofH * 0.72, wallD * 0.78, roofCX, eaveY + roofH * 0.36, 0, ridgeMat);
          // Sculpted horizontal main ridge beam (`正脊`)
          const ridgeY = eaveY + roofH + 0.14;
          addBox(eGroup, geometries, rw + 0.16, 0.32, 0.30, roofCX, ridgeY, 0, ridgeMat);
          addBox(eGroup, geometries, rw - 0.22, 0.12, 0.34, roofCX, ridgeY + 0.16, 0, friezeMat);
          // Curling dragon-tail `吻兽` end ornaments on ridge ends
          const chiwenSides: number[] = isCenter ? [-1, 1] : [cx < 0 ? -1 : 1];
          for (const s of chiwenSides) {
            const ox = roofCX + s * (rw * 0.5 - 0.18);
            addBox(eGroup, geometries, 0.28, 0.56, 0.32, ox, ridgeY + 0.34, 0, ridgeMat);
            const curlGeo = new THREE.TorusGeometry(0.18, 0.075, 6, 12, Math.PI * 1.45);
            geometries.push(curlGeo);
            const curl = new THREE.Mesh(curlGeo, ridgeMat);
            curl.position.set(ox - s * 0.04, ridgeY + 0.68, 0);
            curl.rotation.z = s > 0 ? -0.35 : Math.PI + 0.35;
            eGroup.add(curl);
          }
          // Central carved stupa finial (`宝刹`) crowning center ridge apex
          if (isCenter) {
            const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.28, 12), ridgeMat);
            const fm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.52, 12), diamondMat);
            const ft = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 10), ridgeMat);
            geometries.push(fb.geometry, fm.geometry, ft.geometry);
            fb.position.set(roofCX, ridgeY + 0.26, 0);
            fm.position.set(roofCX, ridgeY + 0.62, 0);
            ft.position.set(roofCX, ridgeY + 1.15, 0);
            eGroup.add(fb, fm, ft);
          }
        };

        for (const bay of baySpecs) {
          const isCenter = bay.cx === 0;
          // Core brick body of bay
          addBox(eGroup, geometries, bay.w, bay.h, wallD, bay.cx, baseY + bay.h * 0.5, 0, brickMat, true, true, occluders);
          // Carved frieze lintel band near top of bay (both faces)
          const friezeY = baseY + bay.h - 0.88;
          addBox(eGroup, geometries, bay.w + 0.04, 0.38, wallD + 0.14, bay.cx, friezeY, 0, friezeMat);
          // Stone cornice trim under dougong bracket band
          const brackBaseY = baseY + bay.h - 0.54;
          addBox(eGroup, geometries, bay.w + 0.16, 0.12, wallD + 0.28, bay.cx, brackBaseY - 0.04, 0, stoneTrim);

          // Both South (+1) and North (-1) faces carved identically!
          const panelCY = baseY + (bay.h - 1.1) * 0.5 + 0.08;
          for (const dir of [1, -1] as const) {
            const faceZ = dir * (wallD * 0.5 + 0.035);
            // Diagonal diamond-cut warm sandstone panel (`菱形斜砌浅石芯`)
            addBox(eGroup, geometries, bay.pw, bay.ph, 0.06, bay.cx, panelCY, faceZ, diamondMat);
            // Beveled border rails around diamond panel
            addBox(eGroup, geometries, bay.pw + 0.16, 0.10, 0.09, bay.cx, panelCY + bay.ph * 0.5 + 0.03, faceZ, stoneTrim);
            addBox(eGroup, geometries, bay.pw + 0.16, 0.10, 0.09, bay.cx, panelCY - bay.ph * 0.5 - 0.03, faceZ, stoneTrim);
            addBox(eGroup, geometries, 0.10, bay.ph + 0.16, 0.09, bay.cx - bay.pw * 0.5 - 0.03, panelCY, faceZ, stoneTrim);
            addBox(eGroup, geometries, 0.10, bay.ph + 0.16, 0.09, bay.cx + bay.pw * 0.5 + 0.03, panelCY, faceZ, stoneTrim);

            // 4 carved corner floral spandrel reliefs (`四角缠枝莲花角花`)
            const spSize = isCenter ? 0.58 : 0.42;
            for (const sx of [-1, 1] as const) {
              for (const sy of [-1, 1] as const) {
                const spGeo = new THREE.PlaneGeometry(spSize, spSize);
                geometries.push(spGeo);
                const sp = new THREE.Mesh(spGeo, spandrelMat);
                sp.position.set(
                  bay.cx + sx * (bay.pw * 0.5 - spSize * 0.5),
                  panelCY + sy * (bay.ph * 0.5 - spSize * 0.5),
                  faceZ + dir * 0.042,
                );
                // Orient triangle hypotenuse toward panel center
                sp.rotation.y = dir === 1 ? 0 : Math.PI;
                if (sx > 0 && sy > 0) sp.rotation.z = Math.PI * 0.5;
                else if (sx > 0 && sy < 0) sp.rotation.z = Math.PI;
                else if (sx < 0 && sy < 0) sp.rotation.z = -Math.PI * 0.5;
                eGroup.add(sp);
              }
            }

            // Recessed circular high-relief stone medallion (Bodhisattva center / coiled dragon sides)
            const ringGeo = new THREE.TorusGeometry(bay.medR + 0.04, 0.075, 10, 28);
            const discGeo = new THREE.CircleGeometry(bay.medR, 28);
            geometries.push(ringGeo, discGeo);
            const ring = new THREE.Mesh(ringGeo, stoneTrim);
            ring.position.set(bay.cx, panelCY, faceZ + dir * 0.075);
            const disc = new THREE.Mesh(discGeo, bay.medMat);
            disc.position.set(bay.cx, panelCY, faceZ + dir * 0.088);
            if (dir === -1) disc.rotation.y = Math.PI;
            eGroup.add(ring, disc);

            // Carved brick/stone dougong bracket sets (`砖雕仿木斗拱`) beneath overhanging eaves
            for (let b = 0; b < bay.brackets; b++) {
              const bx = bay.cx - bay.w * 0.42 + (bay.w * 0.84 * b) / Math.max(1, bay.brackets - 1);
              addBox(eGroup, geometries, 0.22, 0.30, 0.24, bx, brackBaseY + 0.16, dir * (wallD * 0.5 + 0.14), ridgeMat);
              addBox(eGroup, geometries, 0.38, 0.14, 0.38, bx, brackBaseY + 0.36, dir * (wallD * 0.5 + 0.20), stoneTrim);
              addBox(eGroup, geometries, 0.50, 0.12, 0.52, bx, brackBaseY + 0.48, dir * (wallD * 0.5 + 0.24), ridgeMat);
            }
          }

          // Stepped overhanging grey-tile flush-gable roof crowning each bay!
          addCarvedRoofTier(bay.cx, bay.w, baseY + bay.h + 0.02, isCenter ? 1.18 : 0.90, isCenter);
        }

        // Solid wall collider matching exact Xumizuo base (leaves spacious 9m open bypass walkways both west & east!)
        colliders.push({
          id: "COL_#38",
          minX: ax - 9.0,
          maxX: ax + 9.0,
          minZ: az - 1.3,
          maxZ: az + 1.3,
          minY: ay,
          maxY: ay + 7.2,
          kind: "wall",
        });
      }
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 5. #40, #41 经幢
    // ------------------------------------------------------------
    if (entity.id === "#40" || entity.id === "#41") {
      addBox(eGroup, geometries, 3.4, 0.6, 3.4, 0, 0.3, 0, mats.whiteMarble);
      const shaftGeo = new THREE.CylinderGeometry(0.68, 0.85, 7.2, 8);
      const capGeo = new THREE.ConeGeometry(1.15, 1.8, 8);
      geometries.push(shaftGeo, capGeo);
      const shaft = new THREE.Mesh(shaftGeo, mats.whiteMarble);
      shaft.position.y = 4.2;
      eGroup.add(shaft);
      const cap = new THREE.Mesh(capGeo, mats.stoneRailing);
      cap.position.y = 8.7;
      eGroup.add(cap);
      colliders.push({ id: `COL_${entity.id}`, minX: ax - 1.7, maxX: ax + 1.7, minZ: az - 1.7, maxZ: az + 1.7, minY: ay, maxY: ay + 9.6, kind: "pillar" });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 6. SOLID CLOSED MONUMENTAL PAGODAS (#25, #26, #37) — ZERO doors/entrances!
    // ------------------------------------------------------------
    if (entity.id === "#25" || entity.id === "#26" || entity.id === "#37") {
      buildClosedPagoda(
        eGroup,
        geometries,
        entity.id,
        entity.anchor,
        entity.bodySize.width,
        entity.bodySize.height,
        entity.id === "#25" ? 7 : 5,
        entity.id === "#25" ? "octagonal" : entity.id === "#26" ? "square-tang" : "octagonal",
        entity.id === "#26" ? "ochre" : "stone",
        mats,
        colliders,
        occluders,
      );
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 7. #10 鼓楼 & #11 钟楼 (HOLLOW ground chamber + hinged door + bell strike station!)
    // ------------------------------------------------------------
    if (entity.id === "#10" || entity.id === "#11") {
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const bh = entity.bodySize.height;
      const stH = entity.stylobate?.height ?? 1.2;
      const stW = entity.stylobate?.width ?? bw + 4;
      const stD = entity.stylobate?.depth ?? bd + 4;

      const isBellTower = entity.id === "#11";
      addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      buildXumizuoTrimAroundStylobate(eGroup, geometries, stW, stD, stH, mats);
      // Raised cleanly above stylobate (0.018m gap) to guarantee zero floor z-fighting flicker!
      addBox(eGroup, geometries, bw - 0.5, 0.04, bd - 0.5, 0, stH + 0.038, 0, mats.jinzhuanFloor);
      const lowerH = 5.2;
      const wallT = 0.5;
      const bellWallMat = pickBuildingWallMat(entity.id, mats);
      buildStoneArchPortalFrame(eGroup, geometries, 0, stH, bd * 0.5, 3.0, 3.8, wallT, mats);
      buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, lowerH, wallT, mats, { skipSouth: true, baySpacing: 4.5, mullionCols: 3, mullionRows: 2 });
      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, lowerH, wallT, stH,
        [{
          cx: 0,
          w: 3.0,
          h: 3.8,
          doorId: `DOOR_${entity.id}_S`,
          doorLabel: isBellTower ? "钟楼正门" : "鼓楼正门",
          initialOpen: true,
          swingDir: -1,
          style: "lattice",
          skipDoorFrame: true,
        }],
        bellWallMat, mats.cinnabarWood, entity.anchor, entity.rotYDeg,
        `${entity.id}_S`, colliders, mats, doorSpecs, entity.id, occluders,
      );
      addBox(eGroup, geometries, bw, lowerH, wallT, 0, stH + lowerH * 0.5, -bd * 0.5, bellWallMat, true, true, occluders);
      addBox(eGroup, geometries, wallT, lowerH, bd, -bw * 0.5, stH + lowerH * 0.5, 0, bellWallMat, true, true, occluders);
      addBox(eGroup, geometries, wallT, lowerH, bd, bw * 0.5, stH + lowerH * 0.5, 0, bellWallMat, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider(`COL_${entity.id}_N`, entity.anchor, entity.rotYDeg, -bw * 0.5, bw * 0.5, -bd * 0.5 - 0.3, -bd * 0.5 + 0.3, stH, stH + lowerH, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_W`, entity.anchor, entity.rotYDeg, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, stH, stH + lowerH, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_E`, entity.anchor, entity.rotYDeg, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, stH, stH + lowerH, "wall"),
      );

      // Rich, flicker-free pillar-free 1F sanctuary for BOTH #10 暮鼓楼 & #11 晨钟楼:
      // Ceiling joists stop cleanly WEST of the stairwell (X <= 2.95) & omit Z=-3.0 so NO overhead beam cuts across stairs!
      {
        const inW = bw - wallT - 0.36;
        const inD = bd - wallT - 0.36;
        addBox(eGroup, geometries, inW, 0.28, 0.12, 0, stH + 0.18, -inD * 0.5, mats.darkTimber);
        addBox(eGroup, geometries, 0.12, 0.28, inD, -inW * 0.5, stH + 0.18, 0, mats.darkTimber);
        addBox(eGroup, geometries, 0.12, 0.28, inD, inW * 0.5, stH + 0.18, 0, mats.darkTimber);
        // Shortened dark-timber ceiling joists strictly outside the east/north stairwell opening!
        const joistMinX = -inW * 0.5;
        const joistMaxX = 2.95;
        const joistW = joistMaxX - joistMinX;
        const joistCX = (joistMinX + joistMaxX) * 0.5;
        for (const gz of [0.0, 3.0]) {
          addBox(eGroup, geometries, joistW, 0.26, 0.28, joistCX, stH + lowerH - 0.22, gz, mats.darkTimber);
        }
        // Carved stone stele on west side + centered walnut incense blessing table & prayer cushion (no center pillar!)
        addBox(eGroup, geometries, 1.35, 0.36, 0.72, -3.55, stH + 0.22, -1.2, mats.whiteMarble);
        addBox(eGroup, geometries, 1.05, 2.35, 0.26, -3.55, stH + 1.56, -1.2, mats.darkCharcoalStone);
        addBox(eGroup, geometries, 1.18, 0.22, 0.34, -3.55, stH + 2.78, -1.2, mats.whiteMarble);
        addBox(eGroup, geometries, 2.4, 0.82, 1.0, 0, stH + 0.44, -2.0, mats.darkTimber, false, true);
        addBox(eGroup, geometries, 2.48, 0.08, 1.08, 0, stH + 0.86, -2.0, mats.cinnabarWood);
        const incGeo = new THREE.CylinderGeometry(0.24, 0.17, 0.3, 12);
        geometries.push(incGeo);
        const inc = new THREE.Mesh(incGeo, mats.gildedBronze);
        inc.position.set(0, stH + 1.04, -2.0);
        eGroup.add(inc);
        colliders.push(
          localBoxToWorldCollider(`COL_${entity.id}_1F_TABLE`, entity.anchor, entity.rotYDeg, -1.25, 1.25, -2.55, -1.45, stH, stH + 1.1, "prop"),
        );
        addPrayerCushions(eGroup, geometries, [[0, -0.55]], stH + 0.04, mats);
        addCalligraphyPlaque(eGroup, geometries, isBellTower ? "闻钟悟道" : "暮鼓醒世", 2.0, 0.65, -1.65, stH + 3.6, -bd * 0.5 + 0.42, 0, mats);
        addCalligraphyPlaque(eGroup, geometries, isBellTower ? "二楼钟阁 ↑" : "二楼鼓阁 ↑", 1.85, 0.56, bw * 0.5 - 0.42, stH + 3.25, 2.4, -Math.PI / 2, mats);
        for (const [lx, lz] of [[-2.4, 3.8], [2.4, 3.8], [0, 0.2]] as Array<[number, number]>) {
          const lb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mats.lanternGlow);
          geometries.push(lb.geometry);
          lb.scale.set(1, 1.25, 1);
          lb.position.set(lx, stH + 3.9, lz);
          eGroup.add(lb);
          addBox(eGroup, geometries, 0.04, 1.25, 0.04, lx, stH + 4.75, lz, mats.darkTimber);
        }
      }

      addCalligraphyPlaque(eGroup, geometries, isBellTower ? "晨钟楼" : "暮鼓楼", 2.8, 0.85, 0, stH + lowerH - 1.05, bd * 0.5 + 0.42, 0, mats);
      addExteriorStoneDadoAndFrieze(eGroup, geometries, bw, bd, stH, lowerH, mats, { wallThick: wallT, dadoH: 0.56, friezeH: 0.42, friezeTopDrop: 0.28 });

      const btRisers = Math.max(4, Math.round(stH / 0.16));
      const btRun = btRisers * 0.3;
      addAxisStepsLocalZ(
        eGroup, geometries, 0, 3.8, stD * 0.5 + btRun, 0, stD * 0.5, stH,
        btRisers, mats.stairTread, walkables,
        `WALK_STEPS_${entity.id}`, isBellTower ? "钟楼石阶" : "鼓楼石阶",
        entity.anchor, entity.rotYDeg, 8,
      );
      // Flanking white-marble stair cheek walls (`垂带石`) strictly outside walkable treads
      for (const side of [-1, 1] as const) {
        addBox(eGroup, geometries, 0.28, stH + 0.14, btRun + 0.18, side * (3.8 * 0.5 + 0.16), (stH + 0.14) * 0.5, stD * 0.5 + btRun * 0.5, mats.whiteMarble, false, true);
      }
      const tA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW * 0.505, 0, -stD * 0.505);
      const tB = localPtToWorld(entity.anchor, entity.rotYDeg, stW * 0.505, 0, stD * 0.505);
      walkables.push(
        makeRectWalkable({
          id: `WALK_INTERIOR_${entity.id}`,
          label: isBellTower ? "钟楼一楼" : "鼓楼室内",
          priority: 6,
          kind: "interior",
          minX: Math.min(tA[0], tB[0]),
          maxX: Math.max(tA[0], tB[0]),
          minZ: Math.min(tA[2], tB[2]),
          maxZ: Math.max(tA[2], tB[2]),
          yFn: () => ay + stH,
        }),
      );

      // Distinct twin-tower silhouettes:
      // #11 钟楼 (East): crisp white-marble corner buttresses + RIGHT-SIDE-UP octagonal upper bell chamber (`八角攒尖顶`)
      // #10 鼓楼 (West): battered crimson-stucco masonry bastion + WIDE SQUARE cantilevered upper drum loft (`重檐歇山`)
      if (isBellTower) {
        for (const sx of [-1, 1] as const) {
          for (const sz of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.95, lowerH + 0.35, 0.95, sx * (bw * 0.5 + 0.12), stH + (lowerH + 0.35) * 0.5, sz * (bd * 0.5 + 0.12), mats.whiteMarble);
          }
        }
      } else {
        // Exterior-only stone belt course (4 thin perimeter strips; never slice across interior stairwell!)
        const beltY = stH + lowerH * 0.62;
        const beltT = 0.24;
        addBox(eGroup, geometries, bw + 0.42, 0.32, beltT, 0, beltY, bd * 0.5 + 0.09, mats.stoneRailing);
        addBox(eGroup, geometries, bw + 0.42, 0.32, beltT, 0, beltY, -bd * 0.5 - 0.09, mats.stoneRailing);
        addBox(eGroup, geometries, beltT, 0.32, bd + 0.42, bw * 0.5 + 0.09, beltY, 0, mats.stoneRailing);
        addBox(eGroup, geometries, beltT, 0.32, bd + 0.42, -bw * 0.5 - 0.09, beltY, 0, mats.stoneRailing);
        for (const sx of [-1, 1] as const) {
          for (const sz of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.62, lowerH, 0.62, sx * (bw * 0.5 + 0.06), stH + lowerH * 0.5, sz * (bd * 0.5 + 0.06), mats.darkTimber);
          }
        }
      }

      const lowerSkirt = createSolidCurvedDoubleEaveSkirt({
        inRx: bw * 0.44,
        inRz: bd * 0.44,
        lowRx: bw * 0.5 + (isBellTower ? 1.55 : 1.75),
        lowRz: bd * 0.5 + (isBellTower ? 1.55 : 1.75),
        lowEaveY: stH + lowerH - 0.1,
        waistTopY: stH + lowerH + (isBellTower ? 0.92 : 1.3),
        lowerFeiyanLift: isBellTower ? 0.55 : 0.36,
      });
      mountRoofPack(
        eGroup, geometries, lowerSkirt,
        isBellTower ? mats.goldRoofTile : mats.greyRoofTile,
        mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders,
      );

      // Unified 2F elevation (7.25m) & open-air pavilion height (5.65m) for BOTH #10 暮鼓楼 & #11 晨钟楼!
      const upperY = stH + lowerH + 0.85; // 7.25m exact!
      const upperH = 5.65;
      const tid = entity.id;
      const tLabel = isBellTower ? "钟楼" : "鼓楼";

      {
        // ============================================================
        // SOLID WALKABLE U-SHAPED RED-TIMBER STAIRCASE (1F 1.2m -> 2F 7.25m)
        // Open-sky stairwell (ZERO overhead cross-beams or floor slabs slicing across stairs!)
        // ============================================================
        const midY = (stH + upperY) * 0.5; // 4.225m
        const stairW = 1.9;
        const nF1 = 18;
        // Flight 1 (East wall, heading north -Z: Z=+4.0 -> -2.4, X=4.1)
        for (let i = 0; i < nF1; i++) {
          const t0 = i / nF1;
          const t1 = (i + 1) / nF1;
          const z0 = 4.0 + t0 * (-2.4 - 4.0);
          const z1 = 4.0 + t1 * (-2.4 - 4.0);
          const stepY = stH + t1 * (midY - stH);
          const hUnder = stepY - stH;
          addBox(eGroup, geometries, stairW, hUnder, Math.abs(z1 - z0) + 0.03, 4.1, stH + hUnder * 0.5, (z0 + z1) * 0.5, mats.darkTimber, false, true);
          const pA = localPtToWorld(entity.anchor, entity.rotYDeg, 4.1 - stairW * 0.5, stepY, Math.min(z0, z1));
          const pB = localPtToWorld(entity.anchor, entity.rotYDeg, 4.1 + stairW * 0.5, stepY, Math.max(z0, z1));
          walkables.push(makeRectWalkable({
            id: `WALK_${tid}_STAIR_F1_${i}`,
            label: `${tLabel}东段楼梯`,
            priority: 9,
            kind: "stair",
            minX: Math.min(pA[0], pB[0]),
            maxX: Math.max(pA[0], pB[0]),
            minZ: Math.min(pA[2], pB[2]),
            maxZ: Math.max(pA[2], pB[2]),
            yFn: () => ay + stepY,
          }));
          if (stepY - stH > 0.65) {
            colliders.push(
              localBoxToWorldCollider(
                `COL_${tid}_STAIR_F1_UNDER_${i}`,
                entity.anchor,
                entity.rotYDeg,
                4.1 - stairW * 0.5,
                4.1 + stairW * 0.5,
                Math.min(z0, z1),
                Math.max(z0, z1),
                stH,
                stepY - 0.38,
                "wall",
              ),
            );
          }
        }
        const f1RailLen = Math.hypot(6.4, midY - stH);
        for (const rx of [3.16, 5.04]) {
          const f1Rail = addBox(eGroup, geometries, 0.1, 0.1, f1RailLen, rx, (stH + midY) * 0.5 + 0.88, 0.8, mats.cinnabarWood);
          f1Rail.rotation.x = Math.atan2(midY - stH, 6.4);
          for (let bi = 0; bi <= 6; bi++) {
            const t = bi / 6;
            const pz = 4.0 - t * 6.4;
            const py = stH + t * (midY - stH);
            addBox(eGroup, geometries, 0.08, 0.9, 0.08, rx, py + 0.45, pz, mats.cinnabarWood);
          }
        }
        colliders.push(
          localBoxToWorldCollider(`COL_${tid}_STAIR_F1_SIDE`, entity.anchor, entity.rotYDeg, 3.02, 3.16, -2.4, 3.85, stH, midY + 1.0, "guardrail"),
          localBoxToWorldCollider(`COL_${tid}_STAIR_F1_SIDE_R`, entity.anchor, entity.rotYDeg, 4.98, 5.14, -4.96, 4.02, stH, midY + 1.05, "guardrail"),
        );

        // Mid-Landing (NE corner: X∈[3.15, 5.15], Z∈[-5.1, -2.4], y = midY)
        addBox(eGroup, geometries, 2.0, midY - stH, 2.75, 4.15, stH + (midY - stH) * 0.5, -3.75, mats.darkTimber, false, true);
        const mlA = localPtToWorld(entity.anchor, entity.rotYDeg, 3.15, midY, -5.1);
        const mlB = localPtToWorld(entity.anchor, entity.rotYDeg, 5.15, midY, -2.4);
        walkables.push(makeRectWalkable({
          id: `WALK_${tid}_STAIR_MID`,
          label: `${tLabel}楼梯转角平台`,
          priority: 9,
          kind: "interior",
          minX: Math.min(mlA[0], mlB[0]),
          maxX: Math.max(mlA[0], mlB[0]),
          minZ: Math.min(mlA[2], mlB[2]),
          maxZ: Math.max(mlA[2], mlB[2]),
          yFn: () => ay + midY,
        }));
        // Outer continuous vermilion railings framing the NE mid-landing corner
        addBox(eGroup, geometries, 0.1, 0.1, 2.58, 5.04, midY + 0.88, -3.68, mats.cinnabarWood);
        addBox(eGroup, geometries, 1.9, 0.1, 0.1, 4.14, midY + 0.88, -4.94, mats.cinnabarWood);
        for (const [bx, bz] of [[5.04, -3.68], [5.04, -4.94], [4.14, -4.94], [3.2, -4.94]]) {
          addBox(eGroup, geometries, 0.08, 0.9, 0.08, bx, midY + 0.45, bz, mats.cinnabarWood);
        }
        colliders.push(
          localBoxToWorldCollider(`COL_${tid}_STAIR_MID_BODY`, entity.anchor, entity.rotYDeg, 3.15, 5.15, -5.1, -2.4, stH, midY - 0.1, "wall"),
          localBoxToWorldCollider(`COL_${tid}_STAIR_MID_GUARD_N`, entity.anchor, entity.rotYDeg, 3.12, 5.16, -5.06, -4.86, midY, midY + 1.05, "guardrail"),
        );

        // Flight 2 (North wall, heading west -X: X=+3.2 -> -3.2, Z=-4.0)
        const nF2 = 18;
        for (let i = 0; i < nF2; i++) {
          const t0 = i / nF2;
          const t1 = (i + 1) / nF2;
          const x0 = 3.2 + t0 * (-3.2 - 3.2);
          const x1 = 3.2 + t1 * (-3.2 - 3.2);
          const stepY = midY + t1 * (upperY - midY);
          const thickY = Math.max(0.28, (upperY - midY) / nF2 + 0.12);
          addBox(eGroup, geometries, Math.abs(x1 - x0) + 0.03, thickY, stairW, (x0 + x1) * 0.5, stepY - thickY * 0.5, -4.0, mats.darkTimber, false, true);
          const pA = localPtToWorld(entity.anchor, entity.rotYDeg, Math.min(x0, x1), stepY, -4.0 - stairW * 0.5);
          const pB = localPtToWorld(entity.anchor, entity.rotYDeg, Math.max(x0, x1), stepY, -4.0 + stairW * 0.5);
          walkables.push(makeRectWalkable({
            id: `WALK_${tid}_STAIR_F2_${i}`,
            label: `${tLabel}北段楼梯`,
            priority: 9,
            kind: "stair",
            minX: Math.min(pA[0], pB[0]),
            maxX: Math.max(pA[0], pB[0]),
            minZ: Math.min(pA[2], pB[2]),
            maxZ: Math.max(pA[2], pB[2]),
            yFn: () => ay + stepY,
          }));
        }
        const f2RailLen = Math.hypot(6.4, upperY - midY);
        for (const rz of [-3.06, -4.94]) {
          const f2Rail = addBox(eGroup, geometries, f2RailLen, 0.1, 0.1, 0, (midY + upperY) * 0.5 + 0.88, rz, mats.cinnabarWood);
          f2Rail.rotation.z = -Math.atan2(upperY - midY, 6.4);
          for (let bi = 0; bi <= 6; bi++) {
            const t = bi / 6;
            const px = 3.2 - t * 6.4;
            const py = midY + t * (upperY - midY);
            addBox(eGroup, geometries, 0.08, 0.9, 0.08, px, py + 0.45, rz, mats.cinnabarWood);
          }
        }
        colliders.push(
          localBoxToWorldCollider(`COL_${tid}_STAIR_F2_SIDE`, entity.anchor, entity.rotYDeg, -2.95, 3.2, -3.02, -2.88, midY, upperY - 0.02, "guardrail"),
          localBoxToWorldCollider(`COL_${tid}_STAIR_F2_SIDE_R`, entity.anchor, entity.rotYDeg, -3.25, 3.3, -5.06, -4.86, midY, upperY + 1.05, "guardrail"),
        );

        // ============================================================
        // 2F OPEN-SKY L-SHAPED GALLERY DECK (ZERO SLAB OVER FLIGHT 1 OR FLIGHT 2!)
        // ============================================================
        const deckSlabT = 0.28;
        // Main west/center slab: X∈[-5.3, 3.08], Z∈[-3.0, 5.3] (cleanly west of Flight 1!)
        addBox(eGroup, geometries, 8.38, deckSlabT, 8.3, -1.11, upperY - deckSlabT * 0.5, 1.15, mats.paleStoneFloor, false, true);
        // Narrow south-east strip behind Flight 1 entrance: X∈[3.08, 5.3], Z∈[4.05, 5.3]
        addBox(eGroup, geometries, 2.22, deckSlabT, 1.25, 4.19, upperY - deckSlabT * 0.5, 4.675, mats.paleStoneFloor, false, true);
        // West top-of-stair landing slab: X∈[-5.3, -3.1], Z∈[-5.3, -3.0]
        addBox(eGroup, geometries, 2.2, deckSlabT, 2.3, -4.2, upperY - deckSlabT * 0.5, -4.15, mats.paleStoneFloor, false, true);

        const regWalk = (id: string, label: string, x0: number, x1: number, z0: number, z1: number) => {
          const pA = localPtToWorld(entity.anchor, entity.rotYDeg, x0, upperY, z0);
          const pB = localPtToWorld(entity.anchor, entity.rotYDeg, x1, upperY, z1);
          walkables.push(makeRectWalkable({
            id,
            label,
            priority: 9,
            kind: "interior",
            minX: Math.min(pA[0], pB[0]),
            maxX: Math.max(pA[0], pB[0]),
            minZ: Math.min(pA[2], pB[2]),
            maxZ: Math.max(pA[2], pB[2]),
            yFn: () => ay + upperY,
          }));
        };
        regWalk(`WALK_${tid}_2F_MAIN_W`, `${tLabel}二楼${isBellTower ? "钟阁" : "鼓阁"}`, -5.25, 3.08, -3.0, 5.25);
        regWalk(`WALK_${tid}_2F_MAIN_SE`, `${tLabel}二楼东南廊`, 3.08, 5.25, 4.05, 5.25);
        regWalk(`WALK_${tid}_2F_LAND`, `${tLabel}二楼梯口`, -5.25, -3.1, -5.25, -3.0);

        // Red-lacquered L-shaped stairwell safety guardrails framing open cutout cleanly (zero overlap!)
        // South edge of Flight 2 cutout: Z = -3.02, X∈[-2.9, 3.06]
        addBox(eGroup, geometries, 5.96, 0.1, 0.12, 0.08, upperY + 0.96, -3.02, mats.cinnabarWood);
        addBox(eGroup, geometries, 5.96, 0.08, 0.1, 0.08, upperY + 0.18, -3.02, mats.cinnabarWood);
        for (let bx = -2.8; bx <= 3.0; bx += 0.65) {
          addBox(eGroup, geometries, 0.07, 0.96, 0.08, bx, upperY + 0.48, -3.02, mats.cinnabarWood);
        }
        // West edge of Flight 1 cutout: X = 3.08, Z∈[-3.0, 4.02]
        addBox(eGroup, geometries, 0.12, 0.1, 7.02, 3.08, upperY + 0.96, 0.51, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.1, 0.08, 7.02, 3.08, upperY + 0.18, 0.51, mats.cinnabarWood);
        for (let bz = -2.85; bz <= 4.0; bz += 0.68) {
          addBox(eGroup, geometries, 0.08, 0.96, 0.07, 3.08, upperY + 0.48, bz, mats.cinnabarWood);
        }
        // South lip of Flight 1 cutout: Z = 4.05, X∈[3.16, 5.15]
        addBox(eGroup, geometries, 1.99, 0.1, 0.12, 4.155, upperY + 0.96, 4.05, mats.cinnabarWood);
        addBox(eGroup, geometries, 1.99, 0.08, 0.1, 4.155, upperY + 0.18, 4.05, mats.cinnabarWood);
        for (let bx = 3.35; bx <= 5.05; bx += 0.56) {
          addBox(eGroup, geometries, 0.07, 0.96, 0.08, bx, upperY + 0.48, 4.05, mats.cinnabarWood);
        }
        colliders.push(
          localBoxToWorldCollider(`COL_${tid}_STAIRWELL_GUARD`, entity.anchor, entity.rotYDeg, -2.9, 3.04, -3.12, -2.9, upperY, upperY + 1.1, "guardrail"),
          localBoxToWorldCollider(`COL_${tid}_STAIRWELL_GUARD_W`, entity.anchor, entity.rotYDeg, 3.0, 3.16, -2.9, 4.0, upperY, upperY + 1.1, "guardrail"),
          localBoxToWorldCollider(`COL_${tid}_STAIRWELL_GUARD_SE`, entity.anchor, entity.rotYDeg, 3.18, 5.15, 3.97, 4.13, upperY, upperY + 1.1, "guardrail"),
        );

        // ============================================================
        // 2F OPEN-AIR PAVILION (`露天钟阁` / `露天鼓阁`, zero enclosing walls!)
        // ============================================================
        const chHalf = 5.25;
        const ceilTex2F = (() => {
          if (typeof document === "undefined") return null;
          const c = document.createElement("canvas");
          c.width = 256;
          c.height = 256;
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#192d38";
            ctx.fillRect(0, 0, 256, 256);
            ctx.strokeStyle = "#4c9691";
            ctx.lineWidth = 10;
            ctx.strokeRect(10, 10, 236, 236);
            ctx.strokeStyle = "#d9a949";
            ctx.lineWidth = 5;
            ctx.strokeRect(24, 24, 208, 208);
            ctx.fillStyle = "#b83b2a";
            ctx.beginPath(); ctx.arc(128, 128, 52, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#e6bc58";
            ctx.lineWidth = 6;
            ctx.stroke();
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              ctx.fillStyle = i % 2 === 0 ? "#52a38a" : "#e3ba59";
              ctx.beginPath(); ctx.arc(128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34, 13, 0, Math.PI * 2); ctx.fill();
            }
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(3, 3);
          return t;
        })();
        const ceil2FMat = new THREE.MeshStandardMaterial({
          ...(ceilTex2F ? { map: ceilTex2F } : { color: 0x192d38 }),
          roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide,
        });
        extraDisposeFns.push(() => { ceilTex2F?.dispose(); ceil2FMat.dispose(); });

        const perimRailH = 1.02;
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, chHalf * 2 + 0.16, 0.1, 0.14, 0, upperY + perimRailH, side * chHalf, mats.cinnabarWood);
          addBox(eGroup, geometries, chHalf * 2 + 0.16, 0.08, 0.12, 0, upperY + 0.2, side * chHalf, mats.cinnabarWood);
          addBox(eGroup, geometries, chHalf * 2 + 0.34, 0.48, 0.32, 0, upperY + upperH - 0.24, side * chHalf, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.14, 0.1, chHalf * 2 + 0.16, side * chHalf, upperY + perimRailH, 0, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.12, 0.08, chHalf * 2 + 0.16, side * chHalf, upperY + 0.2, 0, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.32, 0.48, chHalf * 2 + 0.34, side * chHalf, upperY + upperH - 0.24, 0, mats.cinnabarWood);
          for (let sp = -4.6; sp <= 4.61; sp += 0.92) {
            addBox(eGroup, geometries, 0.08, perimRailH - 0.1, 0.08, sp, upperY + perimRailH * 0.5, side * chHalf, mats.cinnabarWood);
            addBox(eGroup, geometries, 0.08, perimRailH - 0.1, 0.08, side * chHalf, upperY + perimRailH * 0.5, sp, mats.cinnabarWood);
          }
          colliders.push(
            localBoxToWorldCollider(`COL_${tid}_2F_RAIL_Z_${side}`, entity.anchor, entity.rotYDeg, -chHalf, chHalf, side * chHalf - 0.16, side * chHalf + 0.16, upperY, upperY + 1.08, "guardrail"),
            localBoxToWorldCollider(`COL_${tid}_2F_RAIL_X_${side}`, entity.anchor, entity.rotYDeg, side * chHalf - 0.16, side * chHalf + 0.16, -chHalf, chHalf, upperY, upperY + 1.08, "guardrail"),
          );
        }
        const p2Geo = createEntasisColumnGeometry(0.24, upperH, 0.92, 12);
        geometries.push(p2Geo);
        for (const [px, pz] of [[-chHalf, -chHalf], [chHalf, -chHalf], [-chHalf, chHalf], [chHalf, chHalf], [0, -chHalf], [0, chHalf], [-chHalf, 0], [chHalf, 0]]) {
          const col = new THREE.Mesh(p2Geo, mats.cinnabarWood);
          col.position.set(px, upperY, pz);
          eGroup.add(col);
          addBox(eGroup, geometries, 0.58, 0.16, 0.58, px, upperY + 0.08, pz, mats.whiteMarble);
        }
        // Polychrome floral ceiling + heavy vermilion crossbeam supporting the massive bell!
        const ceilPlane = new THREE.Mesh(new THREE.PlaneGeometry(chHalf * 2 + 0.2, chHalf * 2 + 0.2), ceil2FMat);
        geometries.push(ceilPlane.geometry);
        ceilPlane.rotation.x = Math.PI * 0.5;
        ceilPlane.position.y = upperY + upperH - 0.14;
        eGroup.add(ceilPlane);
        addBox(eGroup, geometries, chHalf * 2, 0.34, 0.38, 0, upperY + upperH - 0.34, 0, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.38, 0.34, chHalf * 2, 0, upperY + upperH - 0.34, 0, mats.cinnabarWood);
        // 4 vintage hanging green-brass dome pendant lamps matching 图二
        for (const [lx, lz] of [[-2.9, -2.1], [2.9, -2.1], [-2.9, 2.5], [2.9, 2.5]]) {
          addBox(eGroup, geometries, 0.03, 0.95, 0.03, lx, upperY + upperH - 0.62, lz, mats.darkTimber);
          const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.18, 12, 1, true), mats.darkCharcoalStone);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mats.lanternGlow);
          geometries.push(shade.geometry, bulb.geometry);
          shade.position.set(lx, upperY + upperH - 1.12, lz);
          bulb.position.set(lx, upperY + upperH - 1.2, lz);
          eGroup.add(shade, bulb);
        }

        // Circular vermilion carved wooden spindle balustrade (`朱红圆形旋木栏杆`) beneath the bell (图二!)
        const ringR = 1.98;
        const railH = 0.98;
        const topTorus = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.068, 8, 32), mats.cinnabarWood);
        const midTorus = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.048, 8, 32), mats.cinnabarWood);
        const botTorus = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.058, 8, 32), mats.cinnabarWood);
        topTorus.rotation.x = Math.PI * 0.5;
        midTorus.rotation.x = Math.PI * 0.5;
        botTorus.rotation.x = Math.PI * 0.5;
        topTorus.position.y = upperY + railH;
        midTorus.position.y = upperY + 0.18;
        botTorus.position.y = upperY + 0.04;
        geometries.push(topTorus.geometry, midTorus.geometry, botTorus.geometry);
        eGroup.add(topTorus, midTorus, botTorus);
        const spindleGeo = new THREE.CylinderGeometry(0.032, 0.038, railH - 0.16, 8);
        geometries.push(spindleGeo);
        for (let bi = 0; bi < 28; bi++) {
          const a = (bi / 28) * Math.PI * 2;
          const sp = new THREE.Mesh(spindleGeo, mats.cinnabarWood);
          sp.position.set(Math.cos(a) * ringR, upperY + railH * 0.52, Math.sin(a) * ringR);
          eGroup.add(sp);
        }
        colliders.push(
          localBoxToWorldCollider(`COL_${tid}_BELL_RING`, entity.anchor, entity.rotYDeg, -1.7, 1.7, -1.7, 1.7, upperY, upperY + 1.2, "guardrail"),
        );

      if (isBellTower) {

        // ============================================================
        // MASSIVE ANCIENT PATINATED BRONZE BELL (`青铜大梵钟`, 图二!)
        // ============================================================
        const bellPatinaTex = (() => {
          if (typeof document === "undefined") return null;
          const c = document.createElement("canvas");
          c.width = 512;
          c.height = 512;
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#5c5b4b";
            ctx.fillRect(0, 0, 512, 512);
            // Aged vertical rain streaks & verdigris bronze patina
            for (let x = 0; x < 512; x += 3) {
              ctx.fillStyle = x % 9 === 0 ? "rgba(95,108,90,0.22)" : "rgba(42,38,30,0.16)";
              ctx.fillRect(x, 0, 2, 512);
            }
            // Subtle raised hoop bands across the bell height
            for (const by of [95, 195, 310, 420]) {
              ctx.fillStyle = "#7a735c";
              ctx.fillRect(0, by, 512, 9);
              ctx.fillStyle = "#3f3b31";
              ctx.fillRect(0, by + 9, 512, 4);
            }
            // Vertical inscription panels & bold relief `壽` facing striker log
            ctx.strokeStyle = "#413d32";
            ctx.lineWidth = 3;
            for (let k = 0; k < 4; k++) {
              ctx.strokeRect(k * 128 + 16, 110, 96, 185);
            }
            ctx.fillStyle = "#918666";
            ctx.font = "bold 76px serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("壽", 256, 200);
            ctx.fillText("壽", 64, 200);
            // Lotus petal crown band near shoulder
            for (let i = 0; i < 16; i++) {
              ctx.strokeStyle = "#76705a";
              ctx.lineWidth = 4;
              ctx.beginPath(); ctx.arc(i * 32 + 16, 54, 15, 0, Math.PI); ctx.stroke();
            }
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })();
        const ancientBellMat = new THREE.MeshStandardMaterial({
          ...(bellPatinaTex ? { map: bellPatinaTex } : { color: 0x5c5b4b }),
          roughness: 0.52, metalness: 0.72, side: THREE.DoubleSide,
        });
        extraDisposeFns.push(() => { bellPatinaTex?.dispose(); ancientBellMat.dispose(); });

        // Sculpted curved bronze bell profile w/ authentic 8-petal scalloped lotus rim (`八瓣莲口波浪裙边`)!
        bellGroup = new THREE.Group();
        bellGroup.position.set(0, upperY + upperH - 0.5, 0);
        const bellProf = [
          new THREE.Vector2(0.28, 0.0),
          new THREE.Vector2(0.84, -0.18),
          new THREE.Vector2(1.06, -0.58),
          new THREE.Vector2(1.22, -1.35),
          new THREE.Vector2(1.36, -2.35),
          new THREE.Vector2(1.48, -3.28),
          new THREE.Vector2(1.56, -3.62),
        ];
        const bGeo = new THREE.LatheGeometry(bellProf, 48);
        const bPos = bGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < bPos.count; i++) {
          const y = bPos.getY(i);
          if (y < -3.05) {
            const x = bPos.getX(i), z = bPos.getZ(i);
            const ang = Math.atan2(z, x);
            const rimT = Math.min(1, (-3.05 - y) / 0.57);
            const wave = Math.sin(ang * 8) * 0.16 * rimT;
            bPos.setY(i, y + wave);
          }
        }
        bGeo.computeVertexNormals();
        geometries.push(bGeo);
        const bellMesh = new THREE.Mesh(bGeo, ancientBellMat);
        bellGroup.add(bellMesh);
        // Sculpted `蒲牢` hanging dragon loop & 4 circular strike bosses (`撞座`)
        const loopGeo = new THREE.TorusGeometry(0.32, 0.1, 8, 16, Math.PI);
        const bossGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.07, 14);
        bossGeo.rotateX(Math.PI * 0.5);
        geometries.push(loopGeo, bossGeo);
        const loop = new THREE.Mesh(loopGeo, ancientBellMat);
        loop.position.y = -0.02;
        bellGroup.add(loop);
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          const boss = new THREE.Mesh(bossGeo, ancientBellMat);
          boss.position.set(Math.sin(a) * 1.46, -2.98, Math.cos(a) * 1.46);
          boss.rotation.y = a;
          bellGroup.add(boss);
        }
        eGroup.add(bellGroup);

        // Stationary outer anchor holds striker log right beside bell rim so animation offsets cleanly around [0,0,0]!
        const strikerAnchor = new THREE.Group();
        strikerAnchor.position.set(0, upperY + 1.65, 2.35);
        eGroup.add(strikerAnchor);
        strikerGroup = new THREE.Group();
        strikerAnchor.add(strikerGroup);
        const logGeo = new THREE.CylinderGeometry(0.17, 0.18, 2.55, 14);
        logGeo.rotateX(Math.PI * 0.5);
        const hempMat = new THREE.MeshStandardMaterial({ color: 0xb09362, roughness: 0.92, metalness: 0.0 });
        const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xde231b, roughness: 0.52, metalness: 0.06 });
        const pullCordMat = new THREE.MeshStandardMaterial({ color: 0x1c797a, roughness: 0.85, metalness: 0.0 });
        extraDisposeFns.push(() => { hempMat.dispose(); ribbonMat.dispose(); pullCordMat.dispose(); });
        geometries.push(logGeo);
        const logMesh = new THREE.Mesh(logGeo, mats.pineTrunk);
        strikerGroup.add(logMesh);
        // Bright crimson ceremonial silk wraps & bow (`红绸`) tied at striking & pull ends (图二!)
        for (const rz of [-0.95, 0.85]) {
          const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.28, 14), ribbonMat);
          wrap.rotation.x = Math.PI * 0.5;
          wrap.position.z = rz;
          geometries.push(wrap.geometry);
          strikerGroup.add(wrap);
        }
        // Spiraling red silk sash along log + end cap knot
        const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), ribbonMat);
        endCap.scale.set(1, 1, 0.5);
        endCap.position.z = 1.24;
        geometries.push(endCap.geometry);
        strikerGroup.add(endCap);
        // Twin taut vertical hemp suspension ropes rising straight to ceiling beam hooks
        const ropeGeo = new THREE.CylinderGeometry(0.025, 0.025, 3.6, 6);
        geometries.push(ropeGeo);
        for (const rz of [-0.62, 0.82]) {
          const rope = new THREE.Mesh(ropeGeo, hempMat);
          rope.position.set(0, 1.8, rz);
          strikerGroup.add(rope);
        }
        // Curved teal-green pull cord dangling cleanly underneath striker log
        const cordCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, -0.14, -0.68),
          new THREE.Vector3(0, -0.92, 0.1),
          new THREE.Vector3(0, -0.14, 0.92),
        );
        const cordGeo = new THREE.TubeGeometry(cordCurve, 16, 0.024, 6, false);
        geometries.push(cordGeo);
        strikerGroup.add(new THREE.Mesh(cordGeo, pullCordMat));

        // Bell-ringing station moved RIGHT UP TO 2ND FLOOR directly beside the red-ribbon striker log!
        const standWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, upperY, 3.75);
        const targetWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, upperY, 1.9);
        offeringStations.push({
          id: "STATION_BELL",
          hallId: "#11",
          hallName: "晨钟楼二楼",
          kind: "bell",
          standPos: [standWorld[0], upperY, standWorld[2]],
          targetPos: [targetWorld[0], upperY, targetWorld[2]],
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.4,
        });

        // FIXED RIGHT-SIDE-UP soaring golden octagonal `八角攒尖顶` roof! (innerR=0.02 peak -> outerR=eave!)
        const balR = bw * 0.48;
        buildFourSidedDougongRing(eGroup, geometries, chHalf * 2, chHalf * 2, upperY + upperH - 0.12, mats, {
          style: "single-tie",
          scale: 0.72,
          stepM: 2.6,
          includeArchitrave: true,
          architraveMat: mats.xuanziFrieze,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        const bellCap = createOctagonalPagodaEaveTier(0.02, balR + 2.45, upperY + upperH - 0.05, 4.15, 0.62);
        mountRoofPack(eGroup, geometries, bellCap, mats.goldRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);
        // Gilded lotus spire finial crowning apex seamlessly
        const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.36, 12), mats.gildedBronze);
        const finialGeo = new THREE.ConeGeometry(0.28, 1.45, 10);
        geometries.push(finialBase.geometry, finialGeo);
        finialBase.position.y = upperY + upperH + 4.12;
        const finial = new THREE.Mesh(finialGeo, mats.gildedBronze);
        finial.position.y = upperY + upperH + 4.92;
        eGroup.add(finialBase, finial);
      } else {
        // #10 暮鼓楼 2F OPEN-AIR DRUM PAVILION (`露天鼓阁`):
        // Authentic Tang/Ming curved bulging barrel war drum (`朱漆大鼓`) w/ double brass tack rings, painted parchment heads,
        // four-pillar sculpted dark-timber curved saddle cradle (`雕花木鼓架`), turned mallets & kind: "drum" STATION_DRUM!
        const drumCenterY = upperY + 2.02;
        // Sculpted 4-pillar mahogany cradle resting on carved white-marble plinths
        for (const sx of [-1.18, 1.18]) {
          addBox(eGroup, geometries, 0.42, 0.16, 2.55, sx, upperY + 0.08, 0, mats.whiteMarble);
          for (const sz of [-0.95, 0.95]) {
            addBox(eGroup, geometries, 0.22, 1.48, 0.22, sx, upperY + 0.86, sz, mats.darkTimber);
            addBox(eGroup, geometries, 0.26, 0.08, 0.26, sx, upperY + 1.56, sz, mats.gildedBronze);
          }
          // Longitudinal rail & curved concave cradle saddle beam supporting the drum rim
          addBox(eGroup, geometries, 0.24, 0.2, 2.25, sx, upperY + 0.56, 0, mats.darkTimber);
          addBox(eGroup, geometries, 0.26, 0.22, 2.1, sx, upperY + 1.38, 0, mats.cinnabarWood);
          // Stepped inner curved chocks cupping the rounded drum belly
          for (const cz of [-0.62, 0.62]) {
            addBox(eGroup, geometries, 0.28, 0.34, 0.32, sx, upperY + 1.62, cz, mats.darkTimber);
          }
        }
        // Heavy cross tie-beams locking the drum cradle frame
        for (const sz of [-0.95, 0.95]) {
          addBox(eGroup, geometries, 2.58, 0.22, 0.22, 0, upperY + 0.56, sz, mats.darkTimber);
          addBox(eGroup, geometries, 2.48, 0.14, 0.16, 0, upperY + 1.05, sz, mats.cinnabarWood);
        }

        // Authentic curved barrel shell via LatheGeometry (ends 1.04m radius swelling smoothly to 1.36m belly, length 1.96m)
        const barrelProf = [
          new THREE.Vector2(0.98, -0.98),
          new THREE.Vector2(1.06, -0.95),
          new THREE.Vector2(1.22, -0.68),
          new THREE.Vector2(1.33, -0.34),
          new THREE.Vector2(1.37, 0.0),
          new THREE.Vector2(1.33, 0.34),
          new THREE.Vector2(1.22, 0.68),
          new THREE.Vector2(1.06, 0.95),
          new THREE.Vector2(0.98, 0.98),
        ];
        const drumBarrelGeo = new THREE.LatheGeometry(barrelProf, 36);
        const drumHeadGeo = new THREE.CircleGeometry(1.01, 32);
        const studGeo = new THREE.SphereGeometry(0.036, 6, 5);
        const ringGeo = new THREE.TorusGeometry(0.11, 0.022, 6, 12);
        const goldBandGeo = new THREE.TorusGeometry(1.365, 0.028, 8, 36);
        const headTex = (() => {
          if (typeof document === "undefined") return null;
          const c = document.createElement("canvas");
          c.width = 256;
          c.height = 256;
          const ctx = c.getContext("2d");
          if (ctx) {
            const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
            grad.addColorStop(0, "#ede0be");
            grad.addColorStop(0.7, "#dfc996");
            grad.addColorStop(1, "#c2a56c");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 256, 256);
            // Subtle aged crimson-and-gold outer lotus border
            ctx.strokeStyle = "#8a2920";
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(128, 128, 108, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = "#b88a34";
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(128, 128, 96, 0, Math.PI * 2); ctx.stroke();
            // Centered Buddhist dharma wheel / subtle crimson medallion
            ctx.fillStyle = "rgba(138,41,32,0.72)";
            ctx.beginPath(); ctx.arc(128, 128, 34, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#e3c068";
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.beginPath(); ctx.arc(128, 128, 14, 0, Math.PI * 2); ctx.stroke();
          }
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })();
        const headMat = new THREE.MeshStandardMaterial({
          ...(headTex ? { map: headTex } : { color: 0xdfc996 }),
          roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide,
        });
        extraDisposeFns.push(() => { headTex?.dispose(); headMat.dispose(); });
        geometries.push(drumBarrelGeo, drumHeadGeo, studGeo, ringGeo, goldBandGeo);

        const drumBarrel = new THREE.Mesh(drumBarrelGeo, mats.redLacquerLion);
        drumBarrel.rotation.z = Math.PI * 0.5;
        drumBarrel.position.set(0, drumCenterY, 0);
        eGroup.add(drumBarrel);
        // Subtle twin central gilded lacquer bands around bulging belly
        for (const bx of [-0.14, 0.14]) {
          const band = new THREE.Mesh(goldBandGeo, mats.gildedBronze);
          band.rotation.y = Math.PI * 0.5;
          band.position.set(bx, drumCenterY, 0);
          eGroup.add(band);
        }
        // Calfskin drumheads + double rings of gleaming brass tack studs (`鼓钉`, 20 per row x 2 rows per side!)
        for (const side of [-1, 1] as const) {
          const head = new THREE.Mesh(drumHeadGeo, headMat);
          head.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          head.position.set(side * 0.96, drumCenterY, 0);
          eGroup.add(head);
          for (const [rx, rad] of [[0.92, 1.07], [0.81, 1.15]] as Array<[number, number]>) {
            for (let si = 0; si < 20; si++) {
              const ang = (si / 20) * Math.PI * 2;
              const stud = new THREE.Mesh(studGeo, mats.gildedBronze);
              stud.position.set(side * rx, drumCenterY + Math.sin(ang) * rad, Math.cos(ang) * rad);
              eGroup.add(stud);
            }
          }
          // Twin heavy brass carrying rings on drum flanks
          for (const [sx, sz] of [[-0.42, side * 1.29], [0.42, side * 1.29]] as Array<[number, number]>) {
            const ring = new THREE.Mesh(ringGeo, mats.gildedBronze);
            ring.position.set(sx, drumCenterY - 0.18, sz);
            eGroup.add(ring);
          }
        }
        // Two sculpted turned lacquered drum mallets (`朱漆鼓槌`) with ivory felt heads resting neatly on front rack
        const malletShaftGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.72, 8);
        const malletHeadGeo = new THREE.SphereGeometry(0.072, 10, 8);
        geometries.push(malletShaftGeo, malletHeadGeo);
        for (const mx of [-0.32, 0.32]) {
          const ms = new THREE.Mesh(malletShaftGeo, mats.cinnabarWood);
          ms.rotation.x = Math.PI * 0.5;
          ms.rotation.z = mx < 0 ? 0.18 : -0.18;
          ms.position.set(mx, upperY + 1.16, 1.18);
          const mh = new THREE.Mesh(malletHeadGeo, mats.wallInteriorWarm);
          mh.position.set(mx * 0.85, upperY + 1.16, 1.5);
          eGroup.add(ms, mh);
        }
        // Drum-striking station on 2F directly beside the grand war drum (distinct kind: "drum"!)
        const drumStand = localPtToWorld(entity.anchor, entity.rotYDeg, 0, upperY, 3.75);
        const drumTarget = localPtToWorld(entity.anchor, entity.rotYDeg, 0, upperY, 1.9);
        offeringStations.push({
          id: "STATION_DRUM",
          hallId: "#10",
          hallName: "暮鼓楼二楼",
          kind: "drum",
          standPos: [drumStand[0], upperY, drumStand[2]],
          targetPos: [drumTarget[0], upperY, drumTarget[2]],
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.4,
        });
        // Distinctive wide square grey-tile xieshan roof crowning the open-air drum pavilion
        buildFourSidedDougongRing(eGroup, geometries, chHalf * 2, chHalf * 2, upperY + upperH - 0.12, mats, {
          style: "single-tie",
          scale: 0.72,
          stepM: 2.6,
          includeArchitrave: true,
          architraveMat: mats.xuanziFrieze,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        addLegacyCurvedHallRoof(eGroup, geometries, chHalf * 2 + 0.4, chHalf * 2 + 0.4, 3.95, upperY + upperH, 1.85, mats.greyRoofTile, mats, "xieshan", false, occluders);
      }
      } // end unified #10/#11 stair + 2F open-air pavilion block

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 8. Scenic Pavilions (#27, #30, #31, #36)
    // ------------------------------------------------------------
    if (entity.id === "#27" || entity.id === "#30" || entity.id === "#31" || entity.id === "#36") {
      const isNorthTrailPavilion = entity.id === "#27" || entity.id === "#36";
      const pavEntity = isNorthTrailPavilion ? { ...entity, rotYDeg: 0 } : entity;
      if (isNorthTrailPavilion) eGroup.rotation.y = 0;
      buildPavilion(eGroup, geometries, pavEntity, mats, colliders, occluders);
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 9. #01 山门殿 (Photo-matched stepped triple-bay slate-grey tile gatehouse)
    //    Higher central xieshan pavilion w/ red-gold flaming pearl finial, lower flanking wing roofs,
    //    blue-grey brick piers, crimson rectangular door frames, diamond lattice transom windows,
    //    ornate black-gold plaques (殿門山 / 便方 / 若般), 6 royal-blue gold couplets,
    //    sculpted scroll-drum stones, hanging palace lanterns, hollow brick wing walls & wide granite stairs.
    // ------------------------------------------------------------
    if (entity.id === "#01") {
      const stH = entity.stylobate?.height ?? 1.2;
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const stW = entity.stylobate?.width ?? bw + 4.0;
      const wingWallH = 6.55;
      const centralEaveY = stH + 9.2;
      const centralRoofH = 5.2;
      const wingEaveY = stH + wingWallH;
      const wingRoofH = 3.55;

      // Grey-granite stylobate base matching reference photo's solemn stepped stone terrace
      addBox(eGroup, geometries, stW, stH, bd, 0, stH * 0.5, 0, mats.graniteFlagstone, false, true);
      buildXumizuoTrimAroundStylobate(eGroup, geometries, stW, bd, stH, mats);
      addBox(eGroup, geometries, bw - 0.6, 0.036, bd - 0.6, 0, stH + 0.018, 0, mats.jinzhuanFloor);

      // Proud deep-crimson rectangular timber door frames (built once below — skip duplicate buildSlottedWallZ frames to prevent Z-fighting!)
      const sDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SW", doorLabel: "山门殿南西门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_SC", doorLabel: "山门殿南中门", initialOpen: true, swingDir: -1 as const, eightPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SE", doorLabel: "山门殿南东门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
      ];
      const nDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NW", doorLabel: "山门殿北西门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_NC", doorLabel: "山门殿北中门", initialOpen: true, swingDir: -1 as const, eightPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NE", doorLabel: "山门殿北东门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "palace-lattice" as const, skipDoorFrame: true },
      ];

      // Blue-grey temple brick masonry piers on all 4 facades
      const wallMat01 = mats.wallGreyBrick;
      buildSlottedWallZ(eGroup, geometries, bd * 0.5, bw, wingWallH, 0.58, stH, sDoors, wallMat01, mats.cinnabarWood, entity.anchor, entity.rotYDeg, "#01_S", colliders, mats, doorSpecs, "#01", occluders);
      buildSlottedWallZ(eGroup, geometries, -bd * 0.5, bw, wingWallH, 0.58, stH, nDoors, wallMat01, mats.cinnabarWood, entity.anchor, entity.rotYDeg, "#01_N", colliders, mats, doorSpecs, "#01", occluders);
      addBox(eGroup, geometries, 0.58, wingWallH, bd, -bw * 0.5, stH + wingWallH * 0.5, 0, wallMat01, true, true, occluders);
      addBox(eGroup, geometries, 0.58, wingWallH, bd, bw * 0.5, stH + wingWallH * 0.5, 0, wallMat01, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#01_W", entity.anchor, 0, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wingWallH + 1, "wall"),
        localBoxToWorldCollider("COL_#01_E", entity.anchor, 0, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wingWallH + 1, "wall"),
      );

      // Single crisp crimson portal jamb moldings & slightly raised threshold sills (zero Z-fighting!)
      for (const zSign of [-1, 1] as const) {
        const fz = zSign * bd * 0.5;
        for (const d of zSign === 1 ? sDoors : nDoors) {
          addBox(eGroup, geometries, d.w + 0.6, 0.34, 0.78, d.cx, stH + d.h + 0.17, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.3, d.h, 0.78, d.cx - d.w * 0.5 - 0.15, stH + d.h * 0.5, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.3, d.h, 0.78, d.cx + d.w * 0.5 + 0.15, stH + d.h * 0.5, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, d.w + 0.32, 0.06, 0.68, d.cx, stH + 0.03, fz, mats.cinnabarWood);
        }
      }

      // Elevated hollow central mahogany clerestory attic rising cleanly ABOVE wing wall top (zero coplanar flicker!)
      const centerW = 12.6;
      const atticBotY = stH + wingWallH + 0.008;
      const atticH = centralEaveY - atticBotY;
      const atticMidY = atticBotY + atticH * 0.5;
      addBox(eGroup, geometries, centerW, atticH, 0.56, 0, atticMidY, bd * 0.5, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, centerW, atticH, 0.56, 0, atticMidY, -bd * 0.5, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, 0.56, atticH, bd - 0.04, -centerW * 0.5, atticMidY, 0, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, 0.56, atticH, bd - 0.04, centerW * 0.5, atticMidY, 0, mats.darkTimber, false, true, occluders);

      // Flanking diagonal diamond carved wood lattice transom windows (`菱格花窗`) beside central doorway
      for (const sx of [-1, 1] as const) {
        addDiamondLatticePanel(eGroup, geometries, sx * 4.88, stH + 4.35, bd * 0.5 + 0.32, 1.55, 2.35, mats);
        addDiamondLatticePanel(eGroup, geometries, sx * 4.88, stH + 4.35, -bd * 0.5 - 0.32, 1.55, 2.35, mats);
        // Dark mahogany corner framing pier rising from stylobate to central eave beside diamond panels
        addBox(eGroup, geometries, 0.38, centralEaveY - stH, 0.38, sx * 6.08, stH + (centralEaveY - stH) * 0.5, bd * 0.5 + 0.24, mats.darkTimber);
        addBox(eGroup, geometries, 0.38, centralEaveY - stH, 0.38, sx * 6.08, stH + (centralEaveY - stH) * 0.5, -bd * 0.5 - 0.24, mats.darkTimber);
      }

      // Gold-trimmed dark mahogany decorative frieze panels under central & flanking eaves
      addMahoganyGoldFriezePanel(eGroup, geometries, 0, stH + 8.05, bd * 0.5 + 0.36, 5.2, 0.86, mats);
      addMahoganyGoldFriezePanel(eGroup, geometries, -4.88, stH + 6.0, bd * 0.5 + 0.35, 1.65, 0.62, mats);
      addMahoganyGoldFriezePanel(eGroup, geometries, 4.88, stH + 6.0, bd * 0.5 + 0.35, 1.65, 0.62, mats);
      addMahoganyGoldFriezePanel(eGroup, geometries, -8.6, stH + 5.95, bd * 0.5 + 0.34, 3.6, 0.56, mats);
      addMahoganyGoldFriezePanel(eGroup, geometries, 8.6, stH + 5.95, bd * 0.5 + 0.34, 3.6, 0.56, mats);

      addInteriorWallLiners(eGroup, geometries, bw, bd, wingWallH, 0.58, stH, mats, 0, { w: true, e: true });
      addInteriorColumnsAndBeams(eGroup, geometries, [[-5.6, 0], [5.6, 0]], bw, stH, wingWallH, 0.34, mats, entity.anchor, 0, "#01", colliders);
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wingWallH, wingRoofH, mats, { withCaisson: true, doubleEave: false });

      // Existing open-bay peristyle columns (all strictly outside [-10.9,-6.3], [-4.0,4.0], [6.3,10.9])
      addEntasisPeristyle(
        eGroup, geometries, bw + 1.2, bd + 1.2, wingWallH, stH, mats, 0.34, true, true,
        { idPrefix: "#01", anchor: entity.anchor, rotYDeg: 0, colliders },
        4.0, 0,
        { skipSouthZones: [[-8.6, 2.3], [8.6, 2.3]], skipNorthZones: [[-8.6, 2.3], [8.6, 2.3]], baySpacingX: 7.8 },
      );

      // Mahogany upper columns extending central front bay from wing wall up to tall central eave
      for (const sx of [-1, 1] as const) {
        const upH = centralEaveY - (stH + wingWallH);
        const capCol = new THREE.Mesh(createEntasisColumnGeometry(0.28, upH, 0.94, 10), mats.darkTimber);
        geometries.push(capCol.geometry);
        capCol.position.set(sx * 4.12, stH + wingWallH, bd * 0.5 + 0.6);
        eGroup.add(capCol);
        const capColN = new THREE.Mesh(createEntasisColumnGeometry(0.28, upH, 0.94, 10), mats.darkTimber);
        geometries.push(capColN.geometry);
        capColN.position.set(sx * 4.12, stH + wingWallH, -bd * 0.5 - 0.6);
        eGroup.add(capColN);
      }

      // 4-sided mahogany eave dougong rings under BOTH the higher central pavilion roof & lower wing eaves
      buildFourSidedDougongRing(eGroup, geometries, centerW, bd + 0.6, centralEaveY - 0.22, mats, {
        style: "double-ang",
        scale: 0.92,
        stepM: 2.3,
        includeArchitrave: true,
        architraveMat: mats.darkTimber,
        includeGiltTrim: true,
        disposeFns: extraDisposeFns,
      });
      for (const side of [-1, 1] as const) {
        const wingGrp = new THREE.Group();
        wingGrp.position.set(side * 13.4, 0, 0);
        eGroup.add(wingGrp);
        buildFourSidedDougongRing(wingGrp, geometries, 12.6, bd + 0.2, wingEaveY - 0.2, mats, {
          style: "single-tie",
          scale: 0.82,
          stepM: 2.5,
          includeArchitrave: true,
          architraveMat: mats.darkTimber,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
      }

      // Stepped triple-bay slate-grey tile `歇山` roofs matching reference photo:
      // 1) Central soaring elevated roof with upturned flying eaves, grey ridges & red-gold flaming pearl finial
      const centerSpanW = 17.6;
      const centerSpanD = bd + 5.2;
      const centerRoofPack = createSolidCurvedXieshanRoof({
        style: "xieshan",
        spanWidth: centerSpanW,
        spanDepth: centerSpanD,
        eaveY: centralEaveY,
        ridgeY: centralEaveY + centralRoofH,
        thicknessM: 0.58,
        feiyanLift: 2.02,
        juzheSag: 0.37,
        tilePitchMeters: 0.54,
        withChiwen: true,
        chiwenScale: 1.32,
      });
      mountRoofPack(eGroup, geometries, centerRoofPack, mats.greyRoofTile, mats.darkTimber, mats.greyRoofTile, mats.gildedBronze, mats.wallGreyBrick, occluders);
      addFlamingPearlFinial(eGroup, geometries, centralEaveY + centralRoofH + 0.16, mats, extraDisposeFns);
      // Gilded carved corner cloud-dragon wing plates beneath central flying eaves
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          addGildedCornerWingPlate(
            eGroup, geometries,
            sx * (centerSpanW * 0.5 - 1.55), centralEaveY + 0.62, sz * (centerSpanD * 0.5 - 0.95),
            sx * sz > 0 ? Math.PI * 0.25 : -Math.PI * 0.25,
            1.15, mats,
          );
        }
      }

      // 2) Lower left & right flanking slate-grey tile wing roofs stepping cleanly beneath central eaves
      const wingSpanW = 14.0;
      const wingSpanD = bd + 3.8;
      for (const side of [-1, 1] as const) {
        const wingRoofGrp = new THREE.Group();
        wingRoofGrp.position.set(side * 13.4, 0, 0);
        eGroup.add(wingRoofGrp);
        const wingRoofPack = createSolidCurvedXieshanRoof({
          style: "xieshan",
          spanWidth: wingSpanW,
          spanDepth: wingSpanD,
          eaveY: wingEaveY,
          ridgeY: wingEaveY + wingRoofH,
          thicknessM: 0.5,
          feiyanLift: 1.48,
          juzheSag: 0.35,
          tilePitchMeters: 0.54,
          withChiwen: true,
          chiwenScale: 0.96,
        });
        mountRoofPack(wingRoofGrp, geometries, wingRoofPack, mats.greyRoofTile, mats.darkTimber, mats.greyRoofTile, mats.gildedBronze, mats.wallGreyBrick, occluders);
        // Gilded corner wing plates on outer flanking flying eaves
        for (const sz of [-1, 1] as const) {
          addGildedCornerWingPlate(
            wingRoofGrp, geometries,
            side * (wingSpanW * 0.5 - 1.4), wingEaveY + 0.45, sz * (wingSpanD * 0.5 - 0.8),
            side * sz > 0 ? Math.PI * 0.25 : -Math.PI * 0.25,
            0.92, mats,
          );
        }
      }

      // Ornate black-lacquer gold-bordered RTL plaques: center (殿門山), left (便方), right (若般)
      addCalligraphyPlaque(eGroup, geometries, "山门殿", 5.4, 1.62, 0, stH + 6.72, bd * 0.5 + 0.62, 0, mats, 0.06);
      addCalligraphyPlaque(eGroup, geometries, "方便", 2.65, 0.96, -8.6, stH + 5.20, bd * 0.5 + 0.56, 0, mats, 0.05);
      addCalligraphyPlaque(eGroup, geometries, "般若", 2.65, 0.96, 8.6, stH + 5.20, bd * 0.5 + 0.56, 0, mats, 0.05);

      // 6 royal-blue lacquer gold-calligraphy vertical couplets:
      // Center pair keeps COUPLET:* naming (coupletNames.size === 26); 4 side boards use GATE_COUPLET:*
      addPillarCouplets(eGroup, geometries, "#01", 4.12, stH + 1.1, 3.8, bd * 0.5 + 0.99, mats);
      addGateBlueCoupletBoard(eGroup, geometries, -10.82, stH + 0.95, bd * 0.5 + 0.54, 0.36, 3.35, "门外尽劳人", mats);
      addGateBlueCoupletBoard(eGroup, geometries, -6.38, stH + 0.95, bd * 0.5 + 0.54, 0.36, 3.35, "山中藏古寺", mats);
      addGateBlueCoupletBoard(eGroup, geometries, 6.38, stH + 0.95, bd * 0.5 + 0.54, 0.36, 3.35, "晏坐般若场", mats);
      addGateBlueCoupletBoard(eGroup, geometries, 10.82, stH + 0.95, bd * 0.5 + 0.54, 0.36, 3.35, "直登菩提路", mats);

      // Warm glowing red palace lanterns hanging inside both flanking open bays
      addHangingPalaceLantern(eGroup, geometries, -8.6, stH + 3.55, bd * 0.5 - 0.55, mats, extraDisposeFns);
      addHangingPalaceLantern(eGroup, geometries, 8.6, stH + 3.55, bd * 0.5 - 0.55, mats, extraDisposeFns);

      // Sculpted scroll-drum guardian stones (`抱鼓石`) flanking the central doorway
      addSculptedDrumStone(eGroup, geometries, -3.35, stH, bd * 0.5 + 1.02, mats);
      addSculptedDrumStone(eGroup, geometries, 3.35, stH, bd * 0.5 + 1.02, mats);

      // Low flanking grey-brick wing walls with hollow flower windows extending subtly east & west
      addWingBrickWallWithHollowWindow(eGroup, geometries, -23.8, -20.0, bd * 0.5 - 0.25, stH, mats);
      addWingBrickWallWithHollowWindow(eGroup, geometries, 20.0, 23.8, bd * 0.5 - 0.25, stH, mats);

      walkables.push(
        makeRectWalkable({ id: "WALK_#01_STYLOBATE", label: "山门殿穿堂", priority: 6, kind: "interior", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5, maxZ: az + bd * 0.5, yFn: () => ay + stH }),
        // Keep side aprons strictly outside the 24.4m central stair openings so 1.2m flat apron never hijacks stair treads!
        makeRectWalkable({ id: "WALK_#01_S_APRON_W", label: "山门南廊西", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax - 12.2, minZ: az + bd * 0.5, maxZ: az + bd * 0.5 + 3.6, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_S_APRON_E", label: "山门南廊东", priority: 5, kind: "apron", minX: ax + 12.2, maxX: ax + stW * 0.5, minZ: az + bd * 0.5, maxZ: az + bd * 0.5 + 3.6, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_N_APRON_W", label: "山门北廊西", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax - 12.2, minZ: az - bd * 0.5 - 3.6, maxZ: az - bd * 0.5, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_N_APRON_E", label: "山门北廊东", priority: 5, kind: "apron", minX: ax + 12.2, maxX: ax + stW * 0.5, minZ: az - bd * 0.5 - 3.6, maxZ: az - bd * 0.5, yFn: () => ay + stH }),
      );
      // Full-width gentle grey granite steps (3.6m deep -> comfortable 18.4° slope!) spanning across all 3 bays (24.4m wide)
      addAxisStepsLocalZ(eGroup, geometries, 0, 24.4, bd * 0.5 + 3.6, 0, bd * 0.5, stH, 8, mats.stairTread, walkables, "WALK_#01_S_STEPS", "山门殿南阶", entity.anchor, 0, 8);
      addAxisStepsLocalZ(eGroup, geometries, 0, 24.4, -bd * 0.5, stH, -bd * 0.5 - 3.6, 0, 8, mats.stairTread, walkables, "WALK_#01_N_STEPS", "山门殿北阶", entity.anchor, 0, 8);
      portalProbes.push({ buildingId: "#01", label: "山门殿中门通道", x: 0, z: az, expectedY: 1.2, radiusM: 0.6 });
      zoneNames.push({ id: "Z-H01", name: "山门殿", minX: ax - bw * 0.5, maxX: ax + bw * 0.5, minZ: az - bd * 0.5 - 0.5, maxZ: az + bd * 0.5 + 0.5, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 10. #02 天王殿 (Photo-matched single-eave slate-grey curved tile roof w/ openwork floral ridge,
    //     vermilion-red walls + tall dark charcoal stone dado, circular grid lattice windows,
    //     crimson palace-lattice doors, ebony-gold 天王殿 plaque, black-gold couplets,
    //     marble sitting guardian lions, sloped stair cheek walls & potted fan palms)
    //     Note: projecting front `抱厦` removed per photo so plaque sits cleanly beneath main eave.
    // ------------------------------------------------------------
    if (entity.id === "#02") {
      const stH = entity.stylobate?.height ?? 1.0;
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const stW = entity.stylobate?.width ?? bw + 4.0;
      const wallH = 7.15;
      const roofH = Math.max(5.6, entity.bodySize.height - stH - wallH);

      // Aged weathered grey granite stylobate foundation + glossy pale-grey stone interior floor matching photo
      addBox(eGroup, geometries, stW, stH, bd + 1.4, 0, stH * 0.5, 0, mats.graniteFlagstone, false, true);
      buildXumizuoTrimAroundStylobate(eGroup, geometries, stW, bd + 1.4, stH, mats);
      addBox(eGroup, geometries, bw - 0.6, 0.036, bd - 0.6, 0, stH + 0.018, 0, mats.paleStoneFloor);

      // Continuous connected 3-bay photo-matched `石青六角菱花隔扇门` (22.2m total, kept OPEN via tight inward fold!)
      const sDoors = [
        { cx: -8.35, w: 5.5, h: 5.45, doorId: "DOOR_#02_SW", doorLabel: "天王殿南西门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
        { cx: 0, w: 9.4, h: 5.45, doorId: "DOOR_#02_SC", doorLabel: "天王殿南中门", initialOpen: true, swingDir: -1 as const, eightPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
        { cx: 8.35, w: 5.5, h: 5.45, doorId: "DOOR_#02_SE", doorLabel: "天王殿南东门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
      ];
      const nDoors = [
        { cx: -8.35, w: 5.5, h: 5.45, doorId: "DOOR_#02_NW", doorLabel: "天王殿北西门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
        { cx: 0, w: 9.4, h: 5.45, doorId: "DOOR_#02_NC", doorLabel: "天王殿北中门", initialOpen: true, swingDir: -1 as const, eightPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
        { cx: 8.35, w: 5.5, h: 5.45, doorId: "DOOR_#02_NE", doorLabel: "天王殿北东门", initialOpen: true, swingDir: -1 as const, sixPanel: true, flatFold: true, style: "imperial-blue-lattice" as const },
      ];
      // Golden imperial-yellow outer framing walls matching the reference photo!
      const wallMat02 = mats.wallImperialYellow;
      buildSlottedWallZ(eGroup, geometries, bd * 0.5, bw, wallH, 0.56, stH, sDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_S", colliders, mats, doorSpecs, "#02", occluders);
      buildSlottedWallZ(eGroup, geometries, -bd * 0.5, bw, wallH, 0.56, stH, nDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_N", colliders, mats, doorSpecs, "#02", occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#02_W", entity.anchor, 0, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
        localBoxToWorldCollider("COL_#02_E", entity.anchor, 0, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
      );

      // Blue-grey charcoal stone lower dado (`深青灰勒脚石基`) strictly along outer yellow piers & side walls
      const dadoH02 = 1.42;
      const dadoZ = bd * 0.5 + 0.04;
      const dadoSegs: Array<[number, number]> = [
        [-bw * 0.5, -11.2],
        [11.2, bw * 0.5],
      ];
      for (const [x0, x1] of dadoSegs) {
        addBox(eGroup, geometries, x1 - x0, dadoH02, 0.68, (x0 + x1) * 0.5, stH + dadoH02 * 0.5, dadoZ, mats.darkCharcoalStone, false, true);
        addBox(eGroup, geometries, x1 - x0, 0.09, 0.76, (x0 + x1) * 0.5, stH + dadoH02 + 0.045, dadoZ, mats.stoneRailing);
      }
      for (const side of [-1, 1] as const) {
        addBox(eGroup, geometries, 0.68, dadoH02, bd + 0.14, side * bw * 0.5, stH + dadoH02 * 0.5, 0, mats.darkCharcoalStone, false, true);
        addBox(eGroup, geometries, 0.76, 0.09, bd + 0.18, side * bw * 0.5, stH + dadoH02 + 0.045, 0, mats.stoneRailing);
      }

      // Twin vermilion lacquered round columns separating center bay from side bays + continuous Xuanzi polychrome frieze!
      const divColGeo = createEntasisColumnGeometry(0.32, wallH - 0.15, 0.92, 12);
      geometries.push(divColGeo);
      for (const zSign of [-1, 1] as const) {
        const fz = zSign * bd * 0.5;
        for (const px of [-11.35, -5.15, 5.15, 11.35]) {
          const col = new THREE.Mesh(divColGeo, mats.cinnabarWood);
          col.position.set(px, stH, fz + zSign * 0.24);
          eGroup.add(col);
          addBox(eGroup, geometries, 0.76, 0.28, 0.76, px, stH + 0.14, fz + zSign * 0.24, mats.whiteMarble);
        }
        // Continuous crimson lintel + vibrant Xuanzi polychrome band crowning all 3 connected bays
        addBox(eGroup, geometries, 23.0, 0.28, 0.74, 0, stH + 5.56, fz, mats.cinnabarWood);
        addBox(eGroup, geometries, 23.0, 1.15, 0.64, 0, stH + 6.32, fz + zSign * 0.06, mats.xuanziFrieze);
        addBox(eGroup, geometries, 22.8, 0.12, 0.68, 0, stH + 0.06, fz, mats.cinnabarWood);
      }

      // Circular drum grid lattice windows (`圆形格心窗`) on outer golden-yellow piers & side walls
      const winY02 = stH + 3.25;
      for (const wx of [-14.2, 14.2]) {
        addCircularGridWindow(eGroup, geometries, wx, winY02, bd * 0.5 + 0.28, 0.92, 0, mats);
      }
      for (const sx of [-1, 1] as const) {
        for (const wz of [-4.2, 4.2]) {
          addCircularGridWindow(eGroup, geometries, sx * (bw * 0.5 + 0.28), winY02, wz, 0.92, sx * Math.PI * 0.5, mats);
        }
      }

      // Full floor-to-ceiling satin walnut interior paneling + gold trim + scripture plaques + banners matching #05 文殊殿!
      const walnut02 = mats.cofferedWoodCeiling ?? mats.darkTimber;
      const gold02 = mats.gildedBronze;
      const lacq02 = mats.cinnabarWood;
      const kingSutras: Array<{ title: string; lines: string[]; bg: string }> = [
        { title: "兜率天宫弥勒赞", lines: ["大肚能容容天下难容事", "开口便笑笑世间可笑人", "慈颜常迎十方朝山客", "欢喜心生处处皆净土"], bg: "#2b1615" },
        { title: "韦陀菩萨护法偈", lines: ["金刚宝杵镇魔军威神", "三洲感应护正法久住", "精进守戒心净如琉璃", "慧光常照修行菩提路"], bg: "#16243d" },
        { title: "四大天王护国赞", lines: ["东方持国琵琶调风顺", "南方增长宝剑断无明", "西方广目龙绳护正见", "北方多闻宝伞覆众生"], bg: "#2b1615" },
        { title: "天王殿清净偈", lines: ["入得山门先看弥勒笑", "放下万缘方知佛法真", "风调雨顺国泰民安乐", "一念清净便登觉悟岸"], bg: "#16243d" },
      ];
      for (const side of [-1, 1] as const) {
        const ix = side * (bw * 0.5 - 0.36);
        const inDir = side > 0 ? -1 : 1;
        addBox(eGroup, geometries, 0.14, wallH - 0.2, bd - 0.6, ix, stH + wallH * 0.5, 0, walnut02);
        addBox(eGroup, geometries, 0.24, 0.24, bd - 0.6, ix + inDir * 0.05, stH + 0.14, 0, mats.darkTimber);
        addBox(eGroup, geometries, 0.2, 1.32, bd - 0.6, ix + inDir * 0.04, stH + 0.68, 0, lacq02);
        addBox(eGroup, geometries, 0.24, 0.09, bd - 0.6, ix + inDir * 0.06, stH + 1.36, 0, gold02);
        addBox(eGroup, geometries, 0.26, 0.38, bd - 0.6, ix + inDir * 0.07, stH + wallH - 0.32, 0, lacq02);
        addBox(eGroup, geometries, 0.28, 0.09, bd - 0.6, ix + inDir * 0.09, stH + wallH - 0.52, 0, gold02);
        for (const pz of [-5.8, 0, 5.8]) {
          addBox(eGroup, geometries, 0.28, wallH - 0.24, 0.42, ix + inDir * 0.1, stH + wallH * 0.5, pz, mats.darkTimber);
        }
        // Framed gold-calligraphy plaques on both side walls
        for (let pi = 0; pi < 2; pi++) {
          const pz = pi === 0 ? -2.9 : 2.9;
          addBox(eGroup, geometries, 0.1, 2.35, 3.05, ix + inDir * 0.12, stH + 4.45, pz, gold02);
          const spec = kingSutras[(side < 0 ? 0 : 2) + pi];
          const pGeo = new THREE.PlaneGeometry(2.82, 2.12);
          geometries.push(pGeo);
          const pFace = new THREE.Mesh(pGeo, createHallSutraPlaqueMaterial(spec.title, spec.lines, spec.bg));
          pFace.position.set(ix + inDir * 0.19, stH + 4.45, pz);
          pFace.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          eGroup.add(pFace);
        }
        // Hanging crimson-and-gold brocade banners (`宝幢`) flanking main nave columns
        for (const bz of [-2.4, 2.4]) {
          const bx = side * 6.45;
          addBox(eGroup, geometries, 0.08, 0.1, 0.82, bx, stH + wallH - 0.85, bz, gold02);
          addBox(eGroup, geometries, 0.06, 3.1, 0.66, bx, stH + wallH - 2.42, bz, mats.sutraRedBrick);
          addBox(eGroup, geometries, 0.075, 2.72, 0.46, bx, stH + wallH - 2.42, bz, mats.saffronAltarDrape);
          addBox(eGroup, geometries, 0.08, 0.15, 0.72, bx, stH + wallH - 4.0, bz, gold02);
        }
        // Antique-brass warm sconces mounted on side pilasters
        for (const sz of [-5.8, 0, 5.8]) {
          addBox(eGroup, geometries, 0.14, 0.22, 0.2, ix + inDir * 0.24, stH + 3.55, sz, gold02);
          const sGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.34, 8), mats.crystalChandelierGlow);
          geometries.push(sGlow.geometry);
          sGlow.position.set(ix + inDir * 0.29, stH + 3.78, sz);
          eGroup.add(sGlow);
        }
      }
      // Subtle teal-blue interior ceiling perimeter cove line + warm sanctuary light
      addBox(eGroup, geometries, bw - 1.2, 0.18, 0.2, 0, stH + wallH - 0.22, -bd * 0.5 + 0.5, mats.xuanziFrieze);
      addBox(eGroup, geometries, bw - 1.2, 0.18, 0.2, 0, stH + wallH - 0.22, bd * 0.5 - 0.5, mats.xuanziFrieze);
      // Warm sanctuary glow supplied by glowing palace lanterns + dynamic scene PointLight

      // Tall sculpted 3-bay carved wooden partition screen (`隔扇屏风`, 5.20m high)
      if (V92_FEATURE_FLAGS.showTianwangShrineScreen02) {
        const scZ = -0.05;
        const scW = 4.6;
        const scH = 5.2;
        addBox(eGroup, geometries, scW + 0.36, 0.3, 0.48, 0, stH + 0.15, scZ, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, scW + 0.22, 0.16, 0.38, 0, stH + 0.38, scZ, mats.darkTimber);
        addBox(eGroup, geometries, scW - 0.24, scH - 0.62, 0.2, 0, stH + 0.46 + (scH - 0.62) * 0.5, scZ, mats.darkTimber);
        for (const sx of [-scW * 0.5 + 0.11, -0.96, 0.96, scW * 0.5 - 0.11]) {
          addBox(eGroup, geometries, 0.19, scH - 0.46, 0.3, sx, stH + 0.46 + (scH - 0.46) * 0.5, scZ, lacq02);
        }
        addBox(eGroup, geometries, scW + 0.16, 0.14, 0.32, 0, stH + 1.05, scZ, mats.darkTimber);
        addBox(eGroup, geometries, scW + 0.2, 0.16, 0.34, 0, stH + 4.18, scZ, lacq02);
        addBox(eGroup, geometries, scW + 0.32, 0.22, 0.4, 0, stH + scH + 0.04, scZ, lacq02);
        addBox(eGroup, geometries, scW + 0.44, 0.11, 0.48, 0, stH + scH + 0.2, scZ, gold02);
        for (const face of [-1, 1] as const) {
          addBox(eGroup, geometries, 1.56, 2.75, 0.05, 0, stH + 2.6, scZ + face * 0.13, gold02);
          addBox(eGroup, geometries, 1.32, 2.48, 0.05, 0, stH + 2.6, scZ + face * 0.15, lacq02);
          for (const side of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.98, 2.55, 0.04, side * 1.58, stH + 2.6, scZ + face * 0.12, mats.wallOchreHall);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 3.88, scZ + face * 0.13, gold02);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 1.32, scZ + face * 0.13, gold02);
          }
          addBox(eGroup, geometries, scW - 0.36, 0.78, 0.04, 0, stH + 4.66, scZ + face * 0.12, mats.windowBacking);
          for (const bx of [-1.8, -1.35, -0.5, 0, 0.5, 1.35, 1.8]) {
            addBox(eGroup, geometries, 0.05, 0.78, 0.06, bx, stH + 4.66, scZ + face * 0.14, lacq02);
          }
        }
        colliders.push(localBoxToWorldCollider("COL_#02_SCREEN", entity.anchor, 0, -2.35, 2.35, -0.26, 0.16, stH, stH + scH + 0.25, "wall"));
      }

      // Sculpted Double-Lotus Sumeru Throne & Radiant Golden Halo Mandorla for Maitreya (`弥勒佛`) referencing #05 文殊殿!
      const mZ02 = 1.68;
      addBox(eGroup, geometries, 4.9, 0.28, 2.25, 0, stH + 0.14, mZ02, mats.darkTimber, false, true);
      addBox(eGroup, geometries, 4.75, 0.08, 2.15, 0, stH + 0.3, mZ02, gold02);
      addBox(eGroup, geometries, 4.35, 0.46, 1.92, 0, stH + 0.57, mZ02, lacq02);
      for (const fx of [-1.45, 0, 1.45]) {
        addBox(eGroup, geometries, 1.1, 0.3, 0.08, fx, stH + 0.57, mZ02 + 0.99, gold02);
      }
      addBox(eGroup, geometries, 4.6, 0.1, 2.08, 0, stH + 0.85, mZ02, gold02);
      const lotPts02 = [
        new THREE.Vector2(0, 0), new THREE.Vector2(1.58, 0), new THREE.Vector2(1.36, 0.14),
        new THREE.Vector2(1.22, 0.24), new THREE.Vector2(1.52, 0.38), new THREE.Vector2(1.72, 0.48), new THREE.Vector2(0, 0.48),
      ];
      const lotCore02 = new THREE.Mesh(new THREE.LatheGeometry(lotPts02, 24), gold02);
      geometries.push(lotCore02.geometry);
      lotCore02.position.set(0, stH + 0.9, mZ02);
      eGroup.add(lotCore02);
      const pSh02 = new THREE.Shape();
      pSh02.moveTo(-0.2, 0); pSh02.quadraticCurveTo(-0.26, 0.2, 0, 0.36); pSh02.quadraticCurveTo(0.26, 0.2, 0.2, 0); pSh02.closePath();
      const petGeo02 = new THREE.ExtrudeGeometry(pSh02, { depth: 0.05, bevelEnabled: false });
      geometries.push(petGeo02);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const pUp = new THREE.Mesh(petGeo02, mats.goldRoofImperial);
        pUp.position.set(Math.cos(ang) * 1.38, stH + 1.08, mZ02 + Math.sin(ang) * 1.05);
        pUp.rotation.y = -ang + Math.PI * 0.5;
        pUp.rotation.x = 0.26;
        eGroup.add(pUp);
      }
      // Radiant concentric golden halo mandorla behind Maitreya
      const hRing02 = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.14, 10, 28), gold02);
      const hDisc02 = new THREE.Mesh(new THREE.CircleGeometry(1.66, 28), mats.goldRoofImperial);
      const hBulbGeo02 = new THREE.SphereGeometry(0.085, 8, 6);
      geometries.push(hRing02.geometry, hDisc02.geometry, hBulbGeo02);
      hRing02.position.set(0, stH + 3.05, mZ02 - 1.12);
      hDisc02.position.set(0, stH + 3.05, mZ02 - 1.16);
      eGroup.add(hRing02, hDisc02);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const pb = new THREE.Mesh(hBulbGeo02, mats.crystalChandelierGlow);
        pb.position.set(Math.cos(a) * 1.44, stH + 3.05 + Math.sin(a) * 1.44, mZ02 - 1.08);
        eGroup.add(pb);
      }
      addSacredStatueWithCollider(eGroup, geometries, "maitreya-budai", [0, stH + 1.36, mZ02], 2.28, mats, entity.anchor, 0, "#02_MAITREYA", colliders, false, 0);

      // Upgraded Weituo (`韦陀菩萨`) on north side of partition screen with lotus plinth & golden halo
      const skandaGrp = new THREE.Group();
      skandaGrp.rotation.y = Math.PI;
      skandaGrp.position.set(0, 0, -1.75);
      eGroup.add(skandaGrp);
      const skHalo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 8, 24), gold02);
      geometries.push(skHalo.geometry);
      skHalo.position.set(0, stH + 2.85, -0.58);
      skandaGrp.add(skHalo);
      addSacredStatueWithCollider(skandaGrp, geometries, "skanda-guardian", [0, stH, 0], 1.95, mats, [ax, ay, az - 1.75], 180, "#02_SKANDA", colliders, true, 0.92);

      // Grand Enlarged Carved Red-Lacquer & Gold Offering Altar (`大红漆雕金五供案桌`, 5.4m wide × 1.45m deep!)
      const aZ02 = 3.92;
      addBox(eGroup, geometries, 5.4, 0.14, 1.45, 0, stH + 1.05, aZ02, lacq02, false, true);
      addBox(eGroup, geometries, 5.48, 0.06, 1.52, 0, stH + 1.15, aZ02, gold02);
      addBox(eGroup, geometries, 5.1, 0.96, 1.24, 0, stH + 0.5, aZ02, mats.saffronAltarDrape);
      addBox(eGroup, geometries, 4.92, 0.72, 1.28, 0, stH + 0.52, aZ02, mats.sutraRedBrick);
      for (const lx of [-2.45, 0, 2.45]) {
        addBox(eGroup, geometries, 0.16, 1.02, 1.36, lx, stH + 0.51, aZ02, mats.darkTimber);
      }
      // Five Offerings (`五供`): bronze tripod censer, candlesticks w/ flames, flared Gu vases w/ lotus stems & 4 fruit bowls!
      const cBowlGeo02 = new THREE.CylinderGeometry(0.32, 0.24, 0.36, 18);
      const cRimGeo02 = new THREE.TorusGeometry(0.31, 0.032, 8, 18);
      const cCandleGeo02 = new THREE.CylinderGeometry(0.048, 0.052, 0.58, 10);
      const cFlameGeo02 = new THREE.ConeGeometry(0.042, 0.14, 8);
      const vaseGeo02 = new THREE.CylinderGeometry(0.18, 0.14, 0.82, 14);
      const bloomGeo02 = new THREE.SphereGeometry(0.1, 10, 8);
      const bowlGeo02 = new THREE.CylinderGeometry(0.24, 0.12, 0.22, 14);
      geometries.push(cBowlGeo02, cRimGeo02, cCandleGeo02, cFlameGeo02, vaseGeo02, bloomGeo02, bowlGeo02);
      const censer02 = new THREE.Mesh(cBowlGeo02, mats.bronzeBell);
      censer02.position.set(0, stH + 1.36, aZ02);
      const censerRim02 = new THREE.Mesh(cRimGeo02, gold02);
      censerRim02.rotation.x = Math.PI * 0.5;
      censerRim02.position.set(0, stH + 1.54, aZ02);
      eGroup.add(censer02, censerRim02);
      for (const sx of [-0.08, 0, 0.08]) {
        addBox(eGroup, geometries, 0.018, 0.42, 0.018, sx, stH + 1.72, aZ02, mats.incenseGlow);
      }
      for (const side of [-1, 1] as const) {
        const cx = side * 0.96;
        const cStick = new THREE.Mesh(cCandleGeo02, mats.redLacquerLion);
        cStick.position.set(cx, stH + 1.47, aZ02);
        const cFlame = new THREE.Mesh(cFlameGeo02, mats.crystalChandelierGlow);
        cFlame.position.set(cx, stH + 1.83, aZ02);
        const vx = side * 2.15;
        const vase = new THREE.Mesh(vaseGeo02, mats.guanyinCobaltBlue);
        vase.position.set(vx, stH + 1.59, aZ02 - 0.08);
        const bloom = new THREE.Mesh(bloomGeo02, mats.saffronAltarDrape);
        bloom.position.set(vx, stH + 2.14, aZ02 - 0.08);
        eGroup.add(cStick, cFlame, vase, bloom);
        for (const fx of [side * 1.42, side * 1.82]) {
          const fb = new THREE.Mesh(bowlGeo02, gold02);
          fb.position.set(fx, stH + 1.29, aZ02 + 0.34);
          eGroup.add(fb);
          const fr = new THREE.Mesh(bloomGeo02, mats.sutraOrangeRoofTile);
          fr.position.set(fx, stH + 1.46, aZ02 + 0.34);
          eGroup.add(fr);
        }
      }
      colliders.push(
        localBoxToWorldCollider("COL_#02_ALTAR", entity.anchor, 0, -2.78, 2.78, aZ02 - 0.78, aZ02 + 0.78, stH, stH + 1.5, "altar"),
      );

      // Towering heroic-scale Four Heavenly Kings (`四大天王`, scale 2.65) on carved stone-and-gold Sumeru bases with gilded halos!
      const kings: Array<{ id: string; arch: V80StatueArchetypeId; x: number; z: number; ry: number }> = [
        { id: "K_PIPA", arch: "king-pipa", x: -12.6, z: 3.8, ry: Math.PI * 0.5 },
        { id: "K_SWORD", arch: "king-sword", x: -12.6, z: -3.8, ry: Math.PI * 0.5 },
        { id: "K_UMBRELLA", arch: "king-umbrella", x: 12.6, z: 3.8, ry: -Math.PI * 0.5 },
        { id: "K_DRAGON", arch: "king-dragon", x: 12.6, z: -3.8, ry: -Math.PI * 0.5 },
      ];
      const kHaloGeo = new THREE.TorusGeometry(1.12, 0.08, 8, 24);
      geometries.push(kHaloGeo);
      for (const k of kings) {
        addBox(eGroup, geometries, 2.9, 0.32, 2.9, k.x, stH + 0.16, k.z, mats.darkCharcoalStone, false, true);
        addBox(eGroup, geometries, 2.68, 0.08, 2.68, k.x, stH + 0.36, k.z, gold02);
        addBox(eGroup, geometries, 2.45, 0.42, 2.45, k.x, stH + 0.61, k.z, lacq02);
        addBox(eGroup, geometries, 2.62, 0.09, 2.62, k.x, stH + 0.86, k.z, gold02);
        const kh = new THREE.Mesh(kHaloGeo, gold02);
        kh.position.set(k.x + (k.x < 0 ? -0.68 : 0.68), stH + 3.65, k.z);
        kh.rotation.y = Math.PI * 0.5;
        eGroup.add(kh);
        addSacredStatueWithCollider(eGroup, geometries, k.arch, [k.x, stH + 0.9, k.z], 2.65, mats, entity.anchor, 0, `#02_${k.id}`, colliders, false, 0, k.ry);
      }

      // Grand outdoor bronze roofed incense burner (`青铜方形歇山顶大香炉`) in front of 天王殿!
      const burnerZ02 = bd * 0.5 + 8.5; // world Z = 113.0, clear 6m in front of steps & 23m from spirit screen!
      addBronzeRoofedIncenseBurner(eGroup, geometries, 0, 0, burnerZ02, mats);
      colliders.push(
        localBoxToWorldCollider("COL_#02_BURNER", entity.anchor, 0, -2.0, 2.0, burnerZ02 - 1.0, burnerZ02 + 1.0, 0, 3.8, "prop"),
      );
      offeringStations.push({
        id: "STATION_#02_BURNER",
        hallId: "#02",
        hallName: "天王殿前大香炉",
        kind: "summit-censer",
        standPos: [0, 0, az + burnerZ02 + 2.1],
        targetPos: [0, 1.2, az + burnerZ02],
        rotYDeg: 0,
        triggerRadiusM: 4.5,
      });

      // Glossy vermilion-red lacquer interior sitting guardian lions (`朱红漆坐镇石狮`) framing wide center opening
      addMarbleGuardianLion(eGroup, geometries, -5.25, stH, bd * 0.5 - 1.9, 0.0, mats, mats.redLacquerLion, mats.darkCharcoalStone);
      addMarbleGuardianLion(eGroup, geometries, 5.25, stH, bd * 0.5 - 1.9, 0.0, mats, mats.redLacquerLion, mats.darkCharcoalStone);

      addInteriorColumnsAndBeams(eGroup, geometries, [[-7.6, 2.5], [7.6, 2.5], [-7.6, -2.5], [7.6, -2.5]], bw, stH, wallH, 0.3, mats, entity.anchor, 0, "#02", colliders);
      // Iconic red-and-gold lotus coffered ceiling (`朱红井格鎏金莲花藻井`) centered over nave
      addRedGoldLotusCofferedCeiling(eGroup, geometries, stH + 6.72, 17.6, 11.4, mats);
      // Neat double-row silk prayer cushions (interactive for 跪拜!)
      addPrayerCushions(
        eGroup,
        geometries,
        [[-2.2, 5.6], [-1.1, 5.6], [0, 5.6], [1.1, 5.6], [2.2, 5.6], [-1.8, 7.0], [0, 7.0], [1.8, 7.0]],
        stH,
        mats,
        "kneel",
        "天王殿礼拜蒲团",
      );

      offeringStations.push({
        id: "STATION_#02",
        hallId: "#02",
        hallName: "天王殿",
        kind: "altar",
        standPos: [0, stH, az + 5.7],
        targetPos: [0, stH, az + aZ02],
        rotYDeg: 0,
        triggerRadiusM: 4.5,
      });

      addEntasisPeristyle(
        eGroup, geometries, bw + 1.0, bd + 1.0, wallH, stH, mats, 0.3, true, true,
        { idPrefix: "#02", anchor: entity.anchor, rotYDeg: 0, colliders },
        5.4, 0,
        {
          customFrontXs: [-17.5, -12.4, 12.4, 17.5],
          skipNorthZones: [[-8.35, 3.4], [0, 5.2], [8.35, 3.4]],
          baySpacingX: 7.6,
        },
      );
      buildFourSidedDougongRing(eGroup, geometries, bw, bd, stH + wallH - 0.2, mats, {
        style: "single-tie",
        scale: 0.9,
        stepM: 2.6,
        includeArchitrave: true,
        architraveMat: mats.xuanziFrieze,
        includeGiltTrim: false,
        disposeFns: extraDisposeFns,
      });

      // Red drip-tile & polychrome eave fascia tracing slate-grey roof edges
      addEaveDripTrimZ(eGroup, geometries, bw + 3.6, stH + wallH - 0.16, bd * 0.5 + 1.85, mats);
      addEaveDripTrimZ(eGroup, geometries, bw + 3.6, stH + wallH - 0.16, -(bd * 0.5 + 1.85), mats);

      // Aged matte ebony-gold RTL plaque (`殿 王 天`) flush under the deep eaves directly above central doorway
      addCalligraphyPlaque(eGroup, geometries, "天王殿", 4.6, 1.32, 0, stH + 5.95, bd * 0.5 + 0.66, 0, mats, 0.06);
      // Black-gold vertical couplet boards mounted cleanly on the twin vermilion columns separating center & side bays
      addPillarCouplets(eGroup, geometries, "#02", 5.15, stH + 0.95, 3.85, bd * 0.5 + 0.62, mats);

      // Single-eave slate-grey curved tile roof (`单檐青灰瓦歇山顶`) + sculpted openwork floral grey ridge
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 2.0, mats.greyRoofTile, mats, "xieshan", false, occluders);
      addOpenworkGreyRidge(eGroup, geometries, bw * 0.68, stH + wallH + roofH - 0.15, mats);

      // Twin sculpted white-marble sitting guardian stone lions flanking the wide continuous granite staircase
      addMarbleGuardianLion(eGroup, geometries, -12.35, 0, bd * 0.5 + 2.68, 0.0, mats);
      addMarbleGuardianLion(eGroup, geometries, 12.35, 0, bd * 0.5 + 2.68, 0.0, mats);

      // Sloped granite cheek walls (`垂带踏跺`) hugging the continuous 23m front staircase
      for (const sx of [-11.68, 11.68]) {
        const cheek = addBox(eGroup, geometries, 0.36, 0.62, 1.98, sx, 0.42, bd * 0.5 + 1.6, mats.stoneRailing, false, true);
        cheek.rotation.x = Math.atan2(1.0, 1.8);
      }

      // Twin lush potted fan palms flanking outer yellow wall piers beside continuous door screen
      addPottedPalmPlanter(eGroup, geometries, -12.8, stH, bd * 0.5 + 1.0, mats);
      addPottedPalmPlanter(eGroup, geometries, 12.8, stH, bd * 0.5 + 1.0, mats);

      walkables.push(
        makeRectWalkable({ id: "WALK_#02_INTERIOR_APRONS", label: "天王殿室内与前后廊", priority: 6, kind: "interior", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5 - 0.7, maxZ: az + bd * 0.5 + 0.7, yFn: () => 1.0 }),
      );
      // Grand continuous 23m wide 7-step staircases spanning seamlessly across all 3 connected bays!
      addAxisStepsLocalZ(eGroup, geometries, 0, 23.0, bd * 0.5 + 2.5, 0, bd * 0.5 + 0.7, 1.0, 7, mats.stairTread, walkables, "WALK_#02_S_STEPS", "天王殿南7级阶", entity.anchor, 0, 8);
      addAxisStepsLocalZ(eGroup, geometries, 0, 23.0, -(bd * 0.5 + 0.7), 1.0, -(bd * 0.5 + 2.5), 0, 7, mats.stairTread, walkables, "WALK_#02_N_STEPS", "天王殿北7级阶", entity.anchor, 0, 8);

      portalProbes.push(
        { buildingId: "#02", label: "天王殿南中门", x: 0, z: az + bd * 0.5, expectedY: 1.0, radiusM: 0.5 },
        { buildingId: "#02", label: "天王殿北中门", x: 0, z: az - bd * 0.5, expectedY: 1.0, radiusM: 0.5 },
        { buildingId: "#02", label: "天王殿南东侧门", x: 7.6, z: az + bd * 0.5, expectedY: 1.0, radiusM: 0.4 },
      );
      zoneNames.push({ id: "Z-H02", name: "天王殿", minX: ax - bw * 0.5, maxX: ax + bw * 0.5, minZ: az - bd * 0.5, maxZ: az + bd * 0.5, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 11. #03 大雄宝殿
    //     When V92_FEATURE_FLAGS.enableMainHall03ScaleUp === true:
    //     - Body: 50.0 × 29.0 × 40.568m => 58,823.6 m³ (3.000× frozen 19,608 m³ baseline!)
    //     - Stylobate: 50.6 × 33.4 × 1.8m (world X=[-25.3, +25.3], Z=[-37.3, -3.9])
    //       => 0.00 m² overlap with VR10 (Z=-3.9), VR12 (Z=-37.3, X=±25.35), #04/#05, #18!
    //     - Main Door: 15.6m (W) × 16.2m (H) (exact 3.000× frozen 5.2 × 5.4m!)
    //     - Recessed 12-step grand stair (16.8m wide) sits 100% inside stylobate so VR10 stays flat!
    // ------------------------------------------------------------
    if (entity.id === "#03") {
      if (V92_FEATURE_FLAGS.enableMainHall03ScaleUp) {
        const spec03 = V93_MAIN_HALL_03_SPEC;
        const stH = spec03.stH;
        const bw = spec03.bodyW; // 52.0m
        const bd = spec03.bodyD; // 30.0m
        const wallH = spec03.wallH; // 11.4m (dignified Tang/Ming proportion!)
        const roofH = spec03.roofH; // 10.6m => total 23.8m (W:H = 2.18:1!)
        const bodyCZ = spec03.bodyCZ; // -1.6 => world Z = [-36.6, -6.6]
        const styloW = spec03.styloW; // 56.0m
        const styloD = spec03.styloD; // 34.4m
        const southStyloZ = spec03.styloCZ + styloD * 0.5; // +16.3 => world Z = -3.7m
        const northStyloZ = spec03.styloCZ - styloD * 0.5; // -18.1 => world Z = -38.1m
        const stairBackZ = southStyloZ - 3.0; // +13.3 => 10 dignified granite risers × 0.30m tread inside terrace slot!
        const southWallZ = bodyCZ + bd * 0.5; // +13.4 => world Z = -6.6m
        const northWallZ = bodyCZ - bd * 0.5; // -16.6 => world Z = -36.6m
        const doorW = spec03.mainDoorW; // 7.6m (grand harmonized main door!)
        const doorH = spec03.mainDoorH; // 6.8m
        const stairHalfW = spec03.stairW * 0.5; // 9.2m (18.4m grand ceremonial stair!)

        // Molded 3-tier `须弥座` Sumeru plinth framing split marble stylobate with recessed 18.4m grand stair slot!
        // Dark weathered grey granite plinth base matching reference photo so bright white-marble balustrade pops!
        const mainDepth = stairBackZ - northStyloZ;
        const plinthH = Math.max(0.2, stH - 0.12);
        addBox(eGroup, geometries, styloW, plinthH, mainDepth, 0, plinthH * 0.5, (northStyloZ + stairBackZ) * 0.5, mats.graniteFlagstone, false, true);
        const flankW = (styloW - spec03.stairW) * 0.5;
        addBox(eGroup, geometries, flankW, plinthH, 3.0, -(stairHalfW + flankW * 0.5), plinthH * 0.5, stairBackZ + 1.5, mats.graniteFlagstone, false, true);
        addBox(eGroup, geometries, flankW, plinthH, 3.0, stairHalfW + flankW * 0.5, plinthH * 0.5, stairBackZ + 1.5, mats.graniteFlagstone, false, true);
        // Pale marble top terrace cap slab flush at exact stH (zero protrusion above interior floor!)
        addBox(eGroup, geometries, styloW + 0.12, 0.12, mainDepth + 0.08, 0, stH - 0.06, (northStyloZ + stairBackZ) * 0.5, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, flankW + 0.06, 0.12, 3.08, -(stairHalfW + flankW * 0.5), stH - 0.06, stairBackZ + 1.5, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, flankW + 0.06, 0.12, 3.08, stairHalfW + flankW * 0.5, stH - 0.06, stairBackZ + 1.5, mats.whiteMarble, false, true);
        buildXumizuoTrimAroundStylobate(eGroup, geometries, styloW, styloD, stH, mats, {
          zOffset: spec03.styloCZ,
          skipSouthRange: [-stairHalfW, stairHalfW],
        });
        // Glossy mirror-polished deep burgundy-brown interior floor cleanly 44mm above marble terrace
        addBox(eGroup, geometries, bw - 0.8, 0.044, bd - 0.8, 0, stH + 0.022, bodyCZ, mats.maroonPolishedFloor);

        // Grand white marble cheek walls (`垂带石`) flanking the 18.4m ceremonial stair + sculpted foot-of-stair newels
        // (Single unified wraparound carved stone balustrade + COL_#03_BAL_* created cleanly below — duplicate legacy rail removed!)
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.44, stH + 0.22, 3.16, side * (stairHalfW + 0.22), (stH + 0.22) * 0.5, (stairBackZ + southStyloZ) * 0.5, mats.whiteMarble, false, true);
        }
        const nwGeo = createWangzhuNewelPostGeometry(0.22, 1.44);
        geometries.push(nwGeo);
        for (const side of [-1, 1] as const) {
          const fn = new THREE.Mesh(nwGeo, mats.whiteMarble);
          fn.scale.set(0.95, 0.82, 0.95);
          fn.position.set(side * (stairHalfW + 0.22), 0, southStyloZ + 0.12);
          eGroup.add(fn);
        }

        // Reference-photo materials strictly isolated to #03 大雄宝殿:
        // rich deep imperial crimson lacquer, vibrant saffron stucco wings, luminous golden glazed roof tiles,
        // dark weathered carved stone medallion windows & pale celadon lotus water vats!
        const crimson03Mat = new THREE.MeshStandardMaterial({
          color: 0x9c1e1a,
          roughness: 0.52,
          metalness: 0.04,
        });
        const saffronWall03Mat = new THREE.MeshStandardMaterial({
          color: 0xe3b628,
          roughness: 0.88,
          metalness: 0.0,
        });
        const goldRoof03Mat = mats.goldRoofImperial.clone();
        goldRoof03Mat.color.setHex(0xffe9ad);
        goldRoof03Mat.emissive.setHex(0x4a2f04);
        goldRoof03Mat.emissiveIntensity = 0.14;
        goldRoof03Mat.roughness = 0.28;
        goldRoof03Mat.metalness = 0.14;
        const medallionStone03Mat = new THREE.MeshStandardMaterial({
          color: 0x5f635e,
          roughness: 0.82,
          metalness: 0.04,
        });
        const celadonVat03Mat = new THREE.MeshStandardMaterial({
          color: 0x87a896,
          roughness: 0.26,
          metalness: 0.08,
        });
        extraDisposeFns.push(() => {
          crimson03Mat.dispose();
          saffronWall03Mat.dispose();
          goldRoof03Mat.dispose();
          medallionStone03Mat.dispose();
          celadonVat03Mat.dispose();
        });

        // Photo-proportioned lower eave elevation (`stH + 10.45m` right above crimson lattice transoms & red dougong!)
        // Keeps structural wallH=14.6m & interior ceiling=14.85m sealed cleanly behind the crimson waist gallery!
        const lowerEave03H = 10.45;
        const lowerEave03Y = stH + lowerEave03H;
        const wallMat03 = saffronWall03Mat;
        buildSlottedWallZ(
          eGroup, geometries, southWallZ, bw, lowerEave03H, 0.9, stH,
          [
            { cx: -spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SW", doorLabel: "大雄宝殿南西门", initialOpen: true, swingDir: -1, sixPanel: true, flatFold: true, style: "palace-lattice" },
            { cx: 0, w: doorW, h: doorH, doorId: "DOOR_#03_SC", doorLabel: "大雄宝殿南正门", initialOpen: true, swingDir: -1, eightPanel: true, flatFold: true, style: "palace-lattice" },
            { cx: spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SE", doorLabel: "大雄宝殿南东门", initialOpen: true, swingDir: -1, sixPanel: true, flatFold: true, style: "palace-lattice" },
          ],
          wallMat03, crimson03Mat, entity.anchor, 0, "#03_S", colliders, mats, doorSpecs, "#03", occluders,
        );
        // Twin prominent dark-stone circular dharma-wheel swirl medallions centered on BOTH saffron-yellow wing walls
        for (const side of [-1, 1] as const) {
          addCircularStoneMedallionWindow(eGroup, geometries, side * 22.4, stH + 3.85, southWallZ + 0.43, 1.72, mats, medallionStone03Mat);
          // Warm dark-stone base dado plinth strip under each yellow wing wall matching photo
          addBox(eGroup, geometries, 7.2, 0.65, 0.14, side * 22.4, stH + 0.325, southWallZ + 0.44, mats.graniteFlagstone);
        }
        // Seamless deep crimson `隔扇门` lattice wall bays & matching overhead transoms (`亮子`) spanning [-18.8, +18.8]
        const transomTop03 = stH + 9.25;
        addStaticCrimsonLatticeBay(eGroup, geometries, -18.8, -16.2, stH, spec03.sideDoorH, transomTop03, southWallZ + 0.48, mats, 2, crimson03Mat);
        addStaticCrimsonLatticeBay(eGroup, geometries, -11.4, -3.8, stH, doorH, transomTop03, southWallZ + 0.48, mats, 4, crimson03Mat);
        addStaticCrimsonLatticeBay(eGroup, geometries, 3.8, 11.4, stH, doorH, transomTop03, southWallZ + 0.48, mats, 4, crimson03Mat);
        addStaticCrimsonLatticeBay(eGroup, geometries, 16.2, 18.8, stH, spec03.sideDoorH, transomTop03, southWallZ + 0.48, mats, 2, crimson03Mat);
        // Overhead crimson lattice transoms directly above all 3 functional doorways (clear opening untouched!)
        addLatticeTransomAboveDoor(eGroup, geometries, 0, doorW, stH + doorH + 0.18, transomTop03, southWallZ + 0.46, mats, crimson03Mat);
        addLatticeTransomAboveDoor(eGroup, geometries, -spec03.sideDoorCX, spec03.sideDoorW, stH + spec03.sideDoorH + 0.18, transomTop03, southWallZ + 0.46, mats, crimson03Mat);
        addLatticeTransomAboveDoor(eGroup, geometries, spec03.sideDoorCX, spec03.sideDoorW, stH + spec03.sideDoorH + 0.18, transomTop03, southWallZ + 0.46, mats, crimson03Mat);
        // Deep crimson header entablature band framing top of all 5 bays right beneath lower-eave red dougong
        addBox(eGroup, geometries, 37.8, 0.36, 0.24, 0, transomTop03 + 0.18, southWallZ + 0.49, crimson03Mat);

        buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, lowerEave03H, 0.9, mats, {
          zOffset: bodyCZ,
          skipSouth: true,
          skipSides: true,
          baySpacing: 6.4,
          mullionCols: 5,
          mullionRows: 3,
          winHeightRatio: 0.42,
        });
        addBox(eGroup, geometries, bw, lowerEave03H, 0.9, 0, stH + lowerEave03H * 0.5, northWallZ, wallMat03, true, true, occluders);
        addBox(eGroup, geometries, 0.9, lowerEave03H, bd, -bw * 0.5, stH + lowerEave03H * 0.5, bodyCZ, wallMat03, true, true, occluders);
        addBox(eGroup, geometries, 0.9, lowerEave03H, bd, bw * 0.5, stH + lowerEave03H * 0.5, bodyCZ, wallMat03, true, true, occluders);
        // Stone dado base course wrapping #03 exterior perimeter
        addBox(eGroup, geometries, bw + 0.3, 0.72, 1.06, 0, stH + 0.36, northWallZ, mats.stoneRailing);
        addBox(eGroup, geometries, 1.06, 0.72, bd + 0.3, -bw * 0.5, stH + 0.36, bodyCZ, mats.stoneRailing);
        addBox(eGroup, geometries, 1.06, 0.72, bd + 0.3, bw * 0.5, stH + 0.36, bodyCZ, mats.stoneRailing);
        colliders.push(
          localBoxToWorldCollider("COL_#03_N", entity.anchor, 0, -bw * 0.5, bw * 0.5, northWallZ - 0.5, northWallZ + 0.5, 0, stH + wallH, "wall"),
          localBoxToWorldCollider("COL_#03_W", entity.anchor, 0, -bw * 0.5 - 0.5, -bw * 0.5 + 0.5, northWallZ, southWallZ, 0, stH + wallH, "wall"),
          localBoxToWorldCollider("COL_#03_E", entity.anchor, 0, bw * 0.5 - 0.5, bw * 0.5 + 0.5, northWallZ, southWallZ, 0, stH + wallH, "wall"),
        );

        // Distinct warm-ivory interior wall liners across N/W/E walls strictly below lowerEave03H (zero roof poke-through!)
        addInteriorWallLiners(eGroup, geometries, bw, bd, lowerEave03H, 0.9, stH, mats, bodyCZ);
        addBox(eGroup, geometries, bw - 1.0, 2.2, 0.14, 0, stH + 1.1, northWallZ + 0.52, mats.cinnabarWood);
        addBox(eGroup, geometries, bw - 1.0, 0.18, 0.22, 0, stH + 2.24, northWallZ + 0.52, mats.gildedBronze);
        for (const side of [-1, 1] as const) {
          const wx = side * (bw * 0.5 - 0.52);
          const extX = side * (bw * 0.5);
          addBox(eGroup, geometries, 0.14, 2.2, bd - 1.0, wx, stH + 1.1, bodyCZ, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.22, 0.18, bd - 1.0, wx, stH + 2.24, bodyCZ, mats.gildedBronze);
          for (const pz of [-12.0, -5.6, 0.8, 7.2]) {
            const pilH = lowerEave03H - 2.2;
            addBox(eGroup, geometries, 0.24, pilH, 0.44, wx - side * 0.08, stH + 2.2 + pilH * 0.5, pz, mats.cinnabarWood);
          }
          for (const bz of [-8.8, -2.4, 4.0]) {
            // Interior gilded mural niche frame (stays strictly inside hall wall, zero outside protrusion!)
            addBox(eGroup, geometries, 0.12, 4.4, 4.6, wx - side * 0.42, stH + 5.1, bz, mats.wallOchreHall);
            addBox(eGroup, geometries, 0.16, 0.2, 4.86, wx - side * 0.44, stH + 7.3, bz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.16, 0.2, 4.86, wx - side * 0.44, stH + 2.9, bz, mats.gildedBronze);
            // Authentic framed multi-mullion clerestory lattice window tucked cleanly below the lower eave!
            addFramedLatticeWindow(eGroup, geometries, 4.2, 1.85, 0.92, extX, stH + 8.35, bz, "X", mats, 6, 3);
          }
          addBox(eGroup, geometries, 0.9, 1.05, 5.8, side * (bw * 0.5 - 1.05), stH + 0.525, -2.4, mats.darkTimber);
          addBox(eGroup, geometries, 1.0, 0.1, 6.0, side * (bw * 0.5 - 1.05), stH + 1.08, -2.4, mats.cinnabarWood);
          colliders.push(
            localBoxToWorldCollider(
              `COL_#03_SIDE_CONSOLE_${side < 0 ? "W" : "E"}`,
              entity.anchor, 0,
              side < 0 ? -bw * 0.5 + 0.5 : bw * 0.5 - 1.6,
              side < 0 ? -bw * 0.5 + 1.6 : bw * 0.5 - 0.5,
              -5.4, 0.6, stH, stH + 1.2, "prop",
            ),
          );
        }

        // Photo-matched #03 Grand Hall Interior (`七佛宝殿`):
        // - Twin colossal thousand-Buddha golden niche columns framing center sanctuary (clear of sightlines!)
        // - Full-hall crimson cross-grid coffered timber ceiling (`朱红井字梁格 + 暖木藻井`) raised safely above 14.02m ray target
        // - Vivid blue-green polychrome dougong bracket band across north & flank walls
        // - Grand central faceted crystal lotus chandelier (`巨型鎏金水晶莲花吊灯`) hung high above sightlines
        // - Continuous 46.4m crimson-and-gold carved Sumeru platform w/ 7 monumental seated golden Buddhas & flame mandorlas
        // - Dark ebony carved central offering table, saffron-draped side ritual tables & tiered floral tributes
        // - Foreground row of brown kneeling cushions + golden-satin central ceremonial bowing mat
        const ceilY = stH + 14.85; // safely clear of 14.02m mandorla apex ray!

        // 1) Vivid blue-green polychrome upper dougong bracket band across north sanctuary wall & flank walls
        const friezeY = stH + 11.75;
        addBox(eGroup, geometries, bw - 1.0, 0.34, 0.42, 0, friezeY - 0.3, northWallZ + 0.65, mats.cinnabarWood);
        for (let bx = -22.5; bx <= 22.5; bx += 3.0) {
          addBox(eGroup, geometries, 0.72, 0.88, 0.78, bx, friezeY + 0.32, northWallZ + 0.86, mats.xuanziFrieze);
          addBox(eGroup, geometries, 0.96, 0.36, 0.96, bx, friezeY + 0.88, northWallZ + 0.96, mats.xuanziFrieze);
        }
        for (const side of [-1, 1] as const) {
          const sx = side * (bw * 0.5 - 0.78);
          addBox(eGroup, geometries, 0.42, 0.34, bd - 1.0, sx, friezeY - 0.3, bodyCZ, mats.cinnabarWood);
          for (let bz = -13.5; bz <= 10.5; bz += 4.0) {
            addBox(eGroup, geometries, 0.78, 0.88, 0.72, sx - side * 0.14, friezeY + 0.32, bz, mats.xuanziFrieze);
          }
        }

        // 2) Full-hall crimson cross-grid coffered timber ceiling (`朱红井字梁格 + 暖木藻井天花`)
        addBox(eGroup, geometries, bw - 0.6, 0.28, bd - 0.6, 0, ceilY + 0.16, bodyCZ, mats.cofferedWoodCeiling);
        // Longitudinal N-S crimson beams
        for (const gx of [-20.0, -13.4, -6.7, 0.0, 6.7, 13.4, 20.0]) {
          addBox(eGroup, geometries, 0.56, 0.86, bd - 0.8, gx, ceilY - 0.32, bodyCZ, mats.cinnabarWood);
        }
        // Transverse E-W crimson beams
        for (const gz of [-12.0, -6.4, -0.8, 4.8, 10.2]) {
          addBox(eGroup, geometries, bw - 0.8, 0.86, 0.56, 0, ceilY - 0.32, gz, mats.cinnabarWood);
        }
        // Inner stepped golden coffer recessed lip molding around central nave ceiling bay
        addBox(eGroup, geometries, 19.6, 0.16, 0.24, 0, ceilY - 0.02, 5.2, mats.gildedBronze);
        addBox(eGroup, geometries, 19.6, 0.16, 0.24, 0, ceilY - 0.02, -6.8, mats.gildedBronze);

        // 3) Four colossal golden niche-carved Thousand-Buddha columns (`千佛鎏金盘柱`) at exact Imperial nave grid (±11.2, -1.8 & ±11.2, 5.4)
        const goldenColPositions: Array<[number, number]> = [
          [-11.2, -1.8], [11.2, -1.8],
          [-11.2, 5.4], [11.2, 5.4],
        ];
        goldenColPositions.forEach(([cx, cz], idx) => {
          addThousandBuddhaColumn(eGroup, geometries, cx, stH, cz, ceilY - stH - 0.45, mats);
          colliders.push(
            localBoxToWorldCollider(
              `COL_#03_GOLD_COL_${idx}`,
              entity.anchor, 0,
              cx - 0.82, cx + 0.82,
              cz - 0.82, cz + 0.82,
              stH, stH + wallH, "pillar",
            ),
          );
        });

        // 4) Grand central faceted crystal lotus chandelier hung high over nave (clear of ALL sightline rays!)
        addGrandCrystalChandelier(eGroup, geometries, 0, stH + wallH - 1.65, 2.0, ceilY, mats);

        // 5) Continuous 42.6m crimson-and-gold carved Sumeru pedestal platform (`朱红描金须弥座`) across north sanctuary
        // Leaves generous NW/NE corner circumambulation clearance (x=±22.5, z=-14.0) while covering z=-8.0 probe!
        const altarZ = -10.5;
        const altarW = 42.6;
        const altarD = 5.4;
        const altarH = 2.0;
        addBox(eGroup, geometries, altarW, 0.62, altarD + 0.24, 0, stH + 0.31, altarZ, mats.darkTimber, false, true);
        addBox(eGroup, geometries, altarW - 0.5, 0.86, altarD - 0.32, 0, stH + 1.05, altarZ, mats.cinnabarWood);
        for (let px = -18.0; px <= 18.0; px += 3.0) {
          addBox(eGroup, geometries, 2.25, 0.46, altarD - 0.16, px, stH + 1.05, altarZ, mats.gildedBronze);
        }
        addBox(eGroup, geometries, altarW - 0.12, 0.42, altarD, 0, stH + 1.69, altarZ, mats.cinnabarWood, false, true);
        addBox(eGroup, geometries, altarW + 0.1, 0.12, altarD + 0.18, 0, stH + 1.94, altarZ, mats.gildedBronze);
        colliders.push(
          localBoxToWorldCollider(
            "COL_#03_GRAND_ALTAR",
            entity.anchor, 0,
            -altarW * 0.5, altarW * 0.5,
            altarZ - altarD * 0.5, altarZ + altarD * 0.5,
            stH, stH + altarH,
            "altar",
          ),
        );

        // 6) Seven monumental seated golden Buddhas (`七佛宝殿`) + soaring golden flame mandorla aureoles!
        const sevenBuddhas: Array<{ id: string; arch: V80StatueArchetypeId; x: number; scale: number; mW: number; mH: number }> = [
          { id: "B1", arch: "shakyamuni-abhaya", x: -17.4, scale: 3.1, mW: 5.2, mH: 9.7 },
          { id: "B2", arch: "bhaisajyaguru-medicine", x: -11.6, scale: 3.1, mW: 5.2, mH: 9.7 },
          { id: "B3", arch: "vairocana-dharmachakra", x: -5.8, scale: 3.15, mW: 5.4, mH: 10.0 },
          { id: "BUDDHA", arch: "shakyamuni-abhaya", x: 0.0, scale: 3.55, mW: 6.0, mH: 10.9 },
          { id: "B5", arch: "vairocana-dharmachakra", x: 5.8, scale: 3.15, mW: 5.4, mH: 10.0 },
          { id: "B6", arch: "bhaisajyaguru-medicine", x: 11.6, scale: 3.1, mW: 5.2, mH: 9.7 },
          { id: "B7", arch: "chan-sandalwood-buddha", x: 17.4, scale: 3.1, mW: 5.2, mH: 9.7 },
        ];
        for (const b of sevenBuddhas) {
          addGoldenFlameMandorla(eGroup, geometries, b.x, stH + altarH - 0.1, altarZ - 2.35, b.mW, b.mH, mats);
          addSacredStatueWithCollider(
            eGroup, geometries, b.arch,
            [b.x, stH + altarH, altarZ - 0.25],
            b.scale, mats, entity.anchor, 0, `#03_${b.id}`,
            colliders, true, b.id === "BUDDHA" ? 1.35 : 1.0,
          );
        }

        // 7) Dark-ebony carved central ceremonial altar table & flanking saffron-draped ritual tables
        addBox(eGroup, geometries, 8.2, 1.02, 1.15, 0, stH + 0.51, -6.55, mats.darkTimber, false, true);
        addBox(eGroup, geometries, 8.36, 0.09, 1.28, 0, stH + 1.05, -6.55, mats.gildedBronze);
        for (const ox of [-2.8, -1.4, 0, 1.4, 2.8]) {
          addBox(eGroup, geometries, 0.92, 0.54, 0.08, ox, stH + 0.5, -5.94, mats.whiteMarble);
        }
        // Colorful floral clusters & tall lotus candle offerings flanking the dark central altar base
        const flowerPotGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.42, 10);
        const bouquetGeo = new THREE.SphereGeometry(0.56, 10, 8);
        geometries.push(flowerPotGeo, bouquetGeo);
        for (const fx of [-6.4, -4.9, 4.9, 6.4, -15.4, 15.4]) {
          const pot = new THREE.Mesh(flowerPotGeo, mats.gildedBronze);
          pot.position.set(fx, stH + 0.21, -6.65);
          const fl = new THREE.Mesh(bouquetGeo, Math.abs(fx) < 8 ? mats.lotusPink : mats.bambooFoliage);
          fl.position.set(fx, stH + 0.85, -6.65);
          eGroup.add(pot, fl);
        }

        // Flanking saffron-yellow draped ritual tables (`明黄幡帷经案`) along left & right sanctuary wings
        for (const sx of [-1, 1] as const) {
          addSaffronRitualTable(eGroup, geometries, sx * 12.6, stH, -3.5, 4.6, 1.05, mats);
          addSaffronRitualTable(eGroup, geometries, sx * 19.4, stH, -3.2, 4.8, 1.05, mats);
        }

        // 8) Foreground neat row of dark-brown kneeling cushions + golden-satin central bowing mat
        const brownCushionCoords: Array<[number, number]> = [];
        for (let cx = -6.8; cx <= 6.8; cx += 1.7) {
          brownCushionCoords.push([cx, 6.6]);
        }
        addPrayerCushions(eGroup, geometries, brownCushionCoords, stH, mats);
        // Featured golden-satin draped central bowing mat (`明黄锦缎拜垫`) right on imperial axis
        addBox(eGroup, geometries, 1.55, 0.22, 1.15, 0, stH + 0.11, 1.85, mats.saffronAltarDrape, false, true);
        addBox(eGroup, geometries, 1.25, 0.08, 0.88, 0, stH + 0.24, 1.85, mats.gildedBronze);

        offeringStations.push({
          id: "STATION_#03",
          hallId: "#03",
          hallName: "大雄宝殿",
          kind: "altar",
          standPos: [0, stH, az - 3.2],
          targetPos: [0, stH, az - 5.4],
          rotYDeg: 0,
          triggerRadiusM: 8.5,
        });

        // Open stately 6-pillar deep crimson front colonnade ([±26.4, ±18.8, ±7.6]):
        // terminates cleanly right beneath the lower-eave red architrave at lowerEave03H (10.45m)!
        addEntasisPeristyle(
          eGroup, geometries, bw + 0.8, bd + 0.8, lowerEave03H, stH, mats, 0.44, true, false,
          { idPrefix: "#03", anchor: entity.anchor, rotYDeg: 0, colliders },
          5.2,
          bodyCZ,
          { customFrontXs: [-26.4, -18.8, -7.6, 7.6, 18.8, 26.4], baySpacingX: 8.8, columnMat: crimson03Mat },
        );

        // Black-and-gold vertical pillar couplets (`抱柱楹联`) mounted cleanly on the two inner central-bay crimson columns (±7.6m)!
        addPillarCouplets(eGroup, geometries, "#03", 7.6, stH + 1.05, 5.1, southWallZ + 0.92, mats, true);

        // 4 potted lush green palm planters + twin celadon-glazed lotus water vats flanking the top of the marble steps
        addPottedPalmPlanter(eGroup, geometries, -6.35, stH, southWallZ + 1.2, mats);
        addPottedPalmPlanter(eGroup, geometries, 6.35, stH, southWallZ + 1.2, mats);
        addPottedPalmPlanter(eGroup, geometries, -10.3, stH, southStyloZ - 0.85, mats);
        addPottedPalmPlanter(eGroup, geometries, 10.3, stH, southStyloZ - 0.85, mats);
        addCeladonLotusVat(eGroup, geometries, -9.65, stH, stairBackZ + 0.45, mats, celadonVat03Mat);
        addCeladonLotusVat(eGroup, geometries, 9.65, stH, stairBackZ + 0.45, mats, celadonVat03Mat);
        // Twin slim temple-green flagpoles flanking the outer yellow wing walls
        addTempleGreenFlagpole(eGroup, geometries, -24.2, 0, southStyloZ + 0.72, 14.8, mats, extraDisposeFns);
        addTempleGreenFlagpole(eGroup, geometries, 24.2, 0, southStyloZ + 0.72, 14.8, mats, extraDisposeFns);

        // Solid thick double-eave IMPERIAL `重檐庑殿顶` matching reference photo:
        // all-crimson lower & upper dougong + architraves, wide golden lower skirt, crimson waist gallery,
        // huge black-and-gold `大雄寶殿` plaque centered between eaves, soaring golden upper roof & central Dharma pearl!
        const roofGrp = new THREE.Group();
        roofGrp.position.set(0, 0, bodyCZ);
        eGroup.add(roofGrp);
        buildFourSidedDougongRing(roofGrp, geometries, bw + 0.7, bd + 0.7, lowerEave03Y - 0.16, mats, {
          style: "double-ang",
          scale: 1.26,
          stepM: 2.25,
          includeArchitrave: true,
          includeQueti: true,
          architraveMat: crimson03Mat,
          plateMat: crimson03Mat,
          bracketMat: crimson03Mat,
          quetiMat: crimson03Mat,
          includeGiltTrim: false,
          disposeFns: extraDisposeFns,
        });
        addLegacyCurvedHallRoof(
          roofGrp, geometries, bw, bd, roofH, lowerEave03Y, spec03.eaveOverhang,
          goldRoof03Mat, mats, "wudian", true, occluders, true, crimson03Mat,
        );

        // Monumental obsidian-black & raised-gold traditional RTL plaque (`殿 寶 雄 大`) centered RIGHT BETWEEN lower & upper eaves!
        addCalligraphyPlaque(
          eGroup, geometries, "大雄宝殿", 10.2, 2.85,
          0, lowerEave03Y + roofH * 0.515, bodyCZ + bd * 0.48 + 0.62,
          0, mats, 0.08,
        );
        // Wraparound Imperial white-marble carved `望柱栏板` balustrades along South wings + West/East/North terrace!
        for (const side of [-1, 1] as const) {
          const xInner = side * (stairHalfW + 0.4);
          const xOuter = side * (styloW * 0.5 - 0.22);
          buildCarvedStoneBalustradeRun(eGroup, geometries, xInner, southStyloZ - 0.22, xOuter, southStyloZ - 0.22, stH, mats, 1.08, 3.0);
          buildCarvedStoneBalustradeRun(eGroup, geometries, xOuter, southStyloZ - 0.22, xOuter, northStyloZ + 0.22, stH, mats, 1.08, 3.4);
          colliders.push(
            localBoxToWorldCollider(`COL_#03_BAL_${side}`, entity.anchor, 0, Math.min(xInner, xOuter), Math.max(xInner, xOuter), southStyloZ - 0.45, southStyloZ + 0.05, stH, stH + 1.2, "guardrail"),
            localBoxToWorldCollider(`COL_#03_BAL_SIDE_${side}`, entity.anchor, 0, xOuter - 0.22, xOuter + 0.22, northStyloZ, southStyloZ, stH, stH + 1.2, "guardrail"),
          );
        }
        buildCarvedStoneBalustradeRun(eGroup, geometries, -(styloW * 0.5 - 0.22), northStyloZ + 0.22, styloW * 0.5 - 0.22, northStyloZ + 0.22, stH, mats, 1.08, 3.4);
        colliders.push(
          localBoxToWorldCollider("COL_#03_BAL_N", entity.anchor, 0, -styloW * 0.5, styloW * 0.5, northStyloZ - 0.05, northStyloZ + 0.45, stH, stH + 1.2, "guardrail"),
        );

        // Grand 18.4m wide 10-step ceremonial entrance stair (0.18m rise × 0.30m deep granite treads)
        // with flush walkable central carved Imperial `丹陛纹带` border runners!
        addAxisStepsLocalZ(
          eGroup, geometries, 0, spec03.stairW,
          southStyloZ, 0, stairBackZ, stH, 10,
          mats.stairTread, walkables,
          "WALK_#03_S_STEPS", "大雄宝殿丹墀石阶",
          entity.anchor, 0, 9,
        );
        // Subtle flush Imperial dragon-slab curb inlays flanking the central ceremonial walking lane
        for (const side of [-1, 1] as const) {
          const curbGeo = new THREE.BoxGeometry(0.18, 0.2, 3.35);
          geometries.push(curbGeo);
          const curb = new THREE.Mesh(curbGeo, mats.whiteMarble);
          curb.position.set(side * 2.1, stH * 0.5, (southStyloZ + stairBackZ) * 0.5);
          curb.rotation.x = Math.atan2(stH, southStyloZ - stairBackZ);
          eGroup.add(curb);
        }
        walkables.push(
          makeRectWalkable({ id: "WALK_#03_TERRACE_MAIN", label: "大雄宝殿月台与殿堂", priority: 6, kind: "interior", minX: ax - styloW * 0.5, maxX: ax + styloW * 0.5, minZ: az + northStyloZ, maxZ: az + stairBackZ, yFn: () => stH }),
          makeRectWalkable({ id: "WALK_#03_INTERIOR_FLOOR", label: "大雄宝殿金砖殿地", priority: 7, kind: "interior", minX: ax - (bw - 0.8) * 0.5, maxX: ax + (bw - 0.8) * 0.5, minZ: az + bodyCZ - (bd - 0.8) * 0.5, maxZ: az + bodyCZ + (bd - 0.8) * 0.5, yFn: () => stH + 0.006 }),
          makeRectWalkable({ id: "WALK_#03_TERRACE_FW", label: "大雄宝殿西前翼月台", priority: 6, kind: "stylobate", minX: ax - styloW * 0.5, maxX: ax - stairHalfW, minZ: az + stairBackZ, maxZ: az + southStyloZ, yFn: () => stH }),
          makeRectWalkable({ id: "WALK_#03_TERRACE_FE", label: "大雄宝殿东前翼月台", priority: 6, kind: "stylobate", minX: ax + stairHalfW, maxX: ax + styloW * 0.5, minZ: az + stairBackZ, maxZ: az + southStyloZ, yFn: () => stH }),
        );
        portalProbes.push({ buildingId: "#03", label: "大雄宝殿南正门", x: 0, z: az + southWallZ - 0.6, expectedY: stH, radiusM: 0.6 });
        zoneNames.push({ id: "Z-H03", name: "大雄宝殿", minX: ax - bw * 0.5, maxX: ax + bw * 0.5, minZ: az + northWallZ, maxZ: az + southWallZ, priority: 6 });

        group.add(eGroup);
        builtEntityIds.push(entity.id);
        continue;
      }

      // Original frozen V9.2 fallback when enableMainHall03ScaleUp === false
      const stH = 1.8, bw = 38, bd = 24, wallH = 8.4;
      addBox(eGroup, geometries, 44, stH, 30, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw - 0.6, 0.04, bd - 0.6, 0, stH + 0.02, 0, mats.jinzhuanFloor);

      addBox(eGroup, geometries, 18.2, 1.0, 0.35, -12.9, stH + 0.5, 14.8, mats.stoneRailing);
      addBox(eGroup, geometries, 18.2, 1.0, 0.35, 12.9, stH + 0.5, 14.8, mats.stoneRailing);
      colliders.push(
        localBoxToWorldCollider("COL_#03_RAIL_W", entity.anchor, 0, -22, -3.8, 14.6, 15.0, stH, stH + 1.2, "guardrail"),
        localBoxToWorldCollider("COL_#03_RAIL_E", entity.anchor, 0, 3.8, 22, 14.6, 15.0, stH, stH + 1.2, "guardrail"),
      );
      const nwGeo = createWangzhuNewelPostGeometry(0.16, 1.25);
      geometries.push(nwGeo);
      for (const nx of [-3.8, 3.8, -11, 11, -20, 20]) {
        const nw = new THREE.Mesh(nwGeo, mats.whiteMarble);
        nw.position.set(nx, stH, 14.8);
        eGroup.add(nw);
      }

      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, wallH, 0.65, stH,
        [
          { cx: -10, w: 2.8, h: 4.0, doorId: "DOOR_#03_SW", doorLabel: "大雄宝殿南西门", initialOpen: true },
          { cx: 0, w: 5.2, h: 5.4, doorId: "DOOR_#03_SC", doorLabel: "大雄宝殿南正门", initialOpen: true },
          { cx: 10, w: 2.8, h: 4.0, doorId: "DOOR_#03_SE", doorLabel: "大雄宝殿南东门", initialOpen: true },
        ],
        mats.plasterWall, mats.cinnabarWood, entity.anchor, 0, "#03_S", colliders, mats, doorSpecs, "#03", occluders,
      );
      addBox(eGroup, geometries, bw, wallH, 0.65, 0, stH + wallH * 0.5, -bd * 0.5, mats.plasterWall, true, true, occluders);
      addBox(eGroup, geometries, 0.65, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, mats.plasterWall, true, true, occluders);
      addBox(eGroup, geometries, 0.65, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, mats.plasterWall, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#03_N", entity.anchor, 0, -bw * 0.5, bw * 0.5, -bd * 0.5 - 0.35, -bd * 0.5 + 0.35, 0, 10.5, "wall"),
        localBoxToWorldCollider("COL_#03_W", entity.anchor, 0, -bw * 0.5 - 0.35, -bw * 0.5 + 0.35, -bd * 0.5, bd * 0.5, 0, 10.5, "wall"),
        localBoxToWorldCollider("COL_#03_E", entity.anchor, 0, bw * 0.5 - 0.35, bw * 0.5 + 0.35, -bd * 0.5, bd * 0.5, 0, 10.5, "wall"),
      );

      addInteriorColumnsAndBeams(
        eGroup, geometries,
        [[-10.5, 5.4], [10.5, 5.4], [-10.5, -1.6], [10.5, -1.6], [-10.5, -7.2], [10.5, -7.2]],
        bw, stH, wallH, 0.38, mats, entity.anchor, 0, "#03", colliders,
      );

      addBox(eGroup, geometries, 16.5, 0.55, 5.4, 0, stH + 0.275, -5.6, mats.whiteMarble);
      addBox(eGroup, geometries, 15.6, 0.35, 4.7, 0, stH + 0.725, -5.6, mats.cinnabarWood);
      colliders.push(
        localBoxToWorldCollider("COL_#03_GRAND_ALTAR", entity.anchor, 0, -8.3, 8.3, -8.4, -2.85, stH, stH + 2.2, "altar"),
      );

      addSacredStatueWithCollider(eGroup, geometries, "shakyamuni-abhaya", [0, stH + 0.9, -5.6], 3.85, mats, entity.anchor, 0, "#03_BUDDHA", colliders, true, 1.0);
      addSacredStatueWithCollider(eGroup, geometries, "ananda-anjali", [-5.2, stH + 0.9, -4.9], 2.55, mats, entity.anchor, 0, "#03_ANANDA", colliders, true, 0.6);
      addSacredStatueWithCollider(eGroup, geometries, "kasyapa-staff", [5.2, stH + 0.9, -4.9], 2.55, mats, entity.anchor, 0, "#03_KASYAPA", colliders, true, 0.6);

      for (const bx of [-7.4, 7.4]) {
        addBox(eGroup, geometries, 0.55, 5.2, 0.14, bx, stH + 4.4, 2.2, mats.gildedBronze);
        addBox(eGroup, geometries, 0.72, 0.22, 0.3, bx, stH + 7.1, 2.2, mats.cinnabarWood);
      }
      const cushionCoords: Array<[number, number]> = [];
      for (const cz of [4.2, 6.2, 8.2]) {
        for (const cx of [-4.2, -2.4, 0, 2.4, 4.2]) {
          cushionCoords.push([cx, cz]);
        }
      }
      addPrayerCushions(eGroup, geometries, cushionCoords, stH, mats);

      offeringStations.push({
        id: "STATION_#03",
        hallId: "#03",
        hallName: "大雄宝殿",
        kind: "altar",
        standPos: [0, stH, az + 2.2],
        targetPos: [0, stH, az + 0.2],
        rotYDeg: 0,
        triggerRadiusM: 5.2,
      });

      addEntasisPeristyle(eGroup, geometries, bw + 1.8, bd + 1.8, wallH, stH, mats, 0.34, true, false, { idPrefix: "#03", anchor: entity.anchor, rotYDeg: 0, colliders });
      addEaveDougong(eGroup, geometries, bw, bd, stH + wallH - 0.22, mats, "double-ang", 1.0, extraDisposeFns);
      addCalligraphyPlaque(eGroup, geometries, "大雄宝殿", 4.6, 1.45, 0, stH + 6.95, bd * 0.5 + 0.55, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, 11.4, stH + wallH, 3.0, mats.goldRoofTile, mats, "xieshan", true, occluders);

      addAxisStepsLocalZ(eGroup, geometries, 0, 7.2, 18.0, 0, 15.0, stH, 12, mats.stairTread, walkables, "WALK_#03_S_STEPS", "大雄宝殿丹墀石阶", entity.anchor, 0, 8);
      walkables.push(
        makeRectWalkable({ id: "WALK_#03_TERRACE", label: "大雄宝殿月台与殿堂", priority: 6, kind: "interior", minX: ax - 22, maxX: ax + 22, minZ: az - 15, maxZ: az + 15, yFn: () => stH }),
      );
      portalProbes.push({ buildingId: "#03", label: "大雄宝殿南正门", x: 0, z: -8.0, expectedY: 1.8, radiusM: 0.6 });
      zoneNames.push({ id: "Z-H03", name: "大雄宝殿", minX: ax - 19, maxX: ax + 19, minZ: az - 12, maxZ: az + 12, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 12. #24 后山门（慈云北门）EXACT errata T03 + T04 + 2 hinged doors
    // ------------------------------------------------------------
    if (entity.id === "#24") {
      const stTopLocal = 0.5, bw = 12, bd = 4, wallH = 5.75;
      const h24WallMat = pickBuildingWallMat("#24", mats);
      addBox(eGroup, geometries, 14, 0.9, 6, 0, stTopLocal - 0.45, 0, mats.whiteMarble, false, true);
      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, wallH, 0.45, stTopLocal,
        [{ cx: 0, w: 3.2, h: 3.6, doorId: "DOOR_#24_S", doorLabel: "后山门南门", initialOpen: true, swingDir: -1, sixPanel: true, flatFold: true, style: "lattice" }],
        h24WallMat, mats.cinnabarWood, entity.anchor, 0, "#24_S", colliders, mats, doorSpecs, "#24", occluders,
      );
      buildSlottedWallZ(
        eGroup, geometries, -bd * 0.5, bw, wallH, 0.45, stTopLocal,
        [{ cx: 0, w: 3.2, h: 3.6, doorId: "DOOR_#24_N", doorLabel: "后山门北门", initialOpen: true, swingDir: -1, sixPanel: true, flatFold: true, style: "lattice" }],
        h24WallMat, mats.cinnabarWood, entity.anchor, 0, "#24_N", colliders, mats, doorSpecs, "#24", occluders,
      );
      addBox(eGroup, geometries, 0.45, wallH, bd, -bw * 0.5, stTopLocal + wallH * 0.5, 0, h24WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.45, wallH, bd, bw * 0.5, stTopLocal + wallH * 0.5, 0, h24WallMat, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#24_W", entity.anchor, 0, -bw * 0.5 - 0.25, -bw * 0.5 + 0.25, -bd * 0.5, bd * 0.5, 0, 6.8, "wall"),
        localBoxToWorldCollider("COL_#24_E", entity.anchor, 0, bw * 0.5 - 0.25, bw * 0.5 + 0.25, -bd * 0.5, bd * 0.5, 0, 6.8, "wall"),
      );
      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.45, stTopLocal, mats, 0, { w: true, e: true });
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stTopLocal, wallH, 3.0, mats);
      addCalligraphyPlaque(eGroup, geometries, "慈云北门", 2.8, 0.88, 0, stTopLocal + 4.45, bd * 0.5 + 0.42, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, 3.0, stTopLocal + wallH, 1.15, mats.goldRoofTile, mats, "xieshan", false, occluders);

      walkables.push(
        makeRectWalkable({ id: "WALK_#24_INTERIOR", label: "后山门穿堂与前后缓坪", priority: 8, kind: "interior", minX: -1.9, maxX: 1.9, minZ: V93_GATE24_Z - 2.65, maxZ: V93_GATE24_Z + 2.7, yFn: () => 3.21 }),
        makeRectWalkable({ id: "WALK_#24_S_FORECOURT", label: "后山门南前坪(T04)", priority: 8, kind: "apron", minX: -1.9, maxX: 1.9, minZ: V93_GATE24_Z + 4.2, maxZ: V93_GATE24_Z + 5.5, yFn: () => 2.4 }),
        makeRectWalkable({ id: "WALK_#24_N_FLUSH_PAVING", label: "后山门北过渡铺装(T03)", priority: 9, kind: "apron", minX: -1.9, maxX: 1.9, minZ: V93_GATE24_Z - 3.25, maxZ: V93_GATE24_Z - 2.65, yFn: () => 3.082 }),
      );
      addAxisStepsLocalZ(eGroup, geometries, 0, 3.8, 2.7, 0.5, 4.2, -0.31, 6, mats.stairTread, walkables, "WALK_#24_S_STEPS", "后山门南6级阶(T04)", entity.anchor, 0, 9);
      addBox(eGroup, geometries, 3.8, 0.35, 1.3, 0, -0.31 - 0.175 + 0.02, 4.85, mats.graniteFlagstone, false, true);
      addBox(eGroup, geometries, 3.8, 0.5, 0.6, 0, 0.372 - 0.25, -2.95, mats.graniteFlagstone, false, true);

      portalProbes.push(
        { buildingId: "#24", label: "后山门南门", x: 0, z: V93_GATE24_Z + 2.0, expectedY: 3.21, radiusM: 0.5 },
        { buildingId: "#24", label: "后山门北门", x: 0, z: V93_GATE24_Z - 2.0, expectedY: 3.21, radiusM: 0.5 },
        { buildingId: "#24", label: "后山门北过渡铺装", x: 0, z: V93_GATE24_Z - 2.95, expectedY: 3.082, radiusM: 0.5 },
      );
      zoneNames.push({ id: "Z-H24", name: "后山门（慈云北门）", minX: ax - 6.5, maxX: ax + 6.5, minZ: az - 3.5, maxZ: az + 3.5, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 13. #32 南麓东净房 EXACT errata T05 + interactive hinged door
    // ------------------------------------------------------------
    if (entity.id === "#32") {
      eGroup.rotation.y = 0;
      const stH = 0.3;
      const h32WallMat = pickBuildingWallMat("#32", mats);
      addBox(eGroup, geometries, 7.4, stH, 5.8, 0, stH * 0.5, -1.8, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, 7.4, stH, 1.8, 0, stH * 0.5, 3.8, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, 7.1, stH, 1.8, 0.15, stH * 0.5, 2.0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, 0.3, 0.15, 1.8, -3.55, 0.075, 2.0, mats.stairTread, false, true);

      const wallH = 4.65;
      addBox(eGroup, geometries, 0.35, wallH, 8, 3, stH + wallH * 0.5, 0, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 6, wallH, 0.35, 0, stH + wallH * 0.5, -4, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 6, wallH, 0.35, 0, stH + wallH * 0.5, 4, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH, 5.1, -3, stH + wallH * 0.5, -1.45, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH, 1.1, -3, stH + wallH * 0.5, 3.45, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH - 3.0, 1.8, -3, stH + 3.0 + (wallH - 3.0) * 0.5, 2.0, h32WallMat, false, true, occluders);
      addInteriorWallLiners(eGroup, geometries, 6, 8, wallH, 0.35, stH, mats, 0, { n: true, s: true, e: true });
      addWenshuInspiredInteriorFinishing(eGroup, geometries, 6, 8, stH, wallH, mats, {
        withBanners: false,
        lightIntensity: 1.45,
        isCleanWashhouse: true,
        skipWestWall: true,
      });
      // Clean dignified stone washbasin counter, carved timber privacy screen & brass basin inside #32 东净房
      addBox(eGroup, geometries, 2.2, 0.76, 0.72, 1.45, stH + 0.38, -3.2, mats.whiteMarble);
      const basinGeo32 = new THREE.CylinderGeometry(0.28, 0.22, 0.2, 12);
      geometries.push(basinGeo32);
      const basinL = new THREE.Mesh(basinGeo32, mats.bronzeBell);
      basinL.position.set(0.95, stH + 0.86, -3.2);
      eGroup.add(basinL);
      const basinR = new THREE.Mesh(basinGeo32, mats.bronzeBell);
      basinR.position.set(1.95, stH + 0.86, -3.2);
      eGroup.add(basinR);
      addBox(eGroup, geometries, 2.4, 2.1, 0.1, 1.5, stH + 1.05, -0.6, mats.darkTimber);
      addBox(eGroup, geometries, 0.44, 3.0, 0.16, -3, stH + 1.5, 1.18, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.44, 3.0, 0.16, -3, stH + 1.5, 2.82, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.46, 0.2, 1.96, -3, stH + 3.08, 2.0, mats.cinnabarWood);
      addCalligraphyPlaque(eGroup, geometries, "东净房", 1.8, 0.58, -3.32, stH + 3.62, 2.0, -Math.PI * 0.5, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, 6.2, 8.2, 2.85, stH + wallH, 0.92, mats.greyRoofTile, mats, "xuanshan", false, occluders);

      const h32dx = V93_HALL32_X - 44.0;
      const h32dz = V93_HALL32_Z - 162.0;
      doorSpecs.push({
        id: "DOOR_#32_W",
        buildingId: "#32",
        label: "南麓东净房门",
        worldCenter: [41.0 + h32dx, stH, 164.0 + h32dz],
        rotYDeg: -90,
        widthM: 1.79,
        heightM: 2.99,
        thicknessM: 0.08,
        initialOpen: true,
        swingDir: -1,
        style: "panel",
      });

      colliders.push(
        { id: "COL_#32_E", minX: 46.8 + h32dx, maxX: 47.2 + h32dx, minZ: 158 + h32dz, maxZ: 166 + h32dz, minY: 0, maxY: 5.5, kind: "wall" },
        { id: "COL_#32_N", minX: 41 + h32dx, maxX: 47 + h32dx, minZ: 157.8 + h32dz, maxZ: 158.2 + h32dz, minY: 0, maxY: 5.5, kind: "wall" },
        { id: "COL_#32_S", minX: 41 + h32dx, maxX: 47 + h32dx, minZ: 165.8 + h32dz, maxZ: 166.2 + h32dz, minY: 0, maxY: 5.5, kind: "wall" },
        { id: "COL_#32_W_N", minX: 40.82 + h32dx, maxX: 41.18 + h32dx, minZ: 158 + h32dz, maxZ: 163.1 + h32dz, minY: 0, maxY: 5.5, kind: "wall" },
        { id: "COL_#32_W_S", minX: 40.82 + h32dx, maxX: 41.18 + h32dx, minZ: 164.9 + h32dz, maxZ: 166 + h32dz, minY: 0, maxY: 5.5, kind: "wall" },
      );

      walkables.push(
        makeRectWalkable({ id: "WALK_#32_W_STEPS", label: "南麓东净房内凹2级阶(T05)", priority: 9, kind: "stair", minX: 40.3 + h32dx, maxX: 40.6 + h32dx, minZ: 163.1 + h32dz, maxZ: 164.9 + h32dz, yFn: () => 0.15, pad: 0.03 }),
        makeRectWalkable({ id: "WALK_#32_INTERIOR_APRON", label: "南麓东净房室内", priority: 8, kind: "interior", minX: 40.6 + h32dx, maxX: 47.0 + h32dx, minZ: 158.0 + h32dz, maxZ: 166.0 + h32dz, yFn: () => 0.3 }),
      );
      portalProbes.push({ buildingId: "#32", label: "南麓东净房西门", x: 41.0 + h32dx, z: 164.0 + h32dz, expectedY: 0.3, radiusM: 0.45 });
      zoneNames.push({ id: "Z-H32", name: "南麓东净房", minX: 40.5 + h32dx, maxX: 47.5 + h32dx, minZ: 157.5 + h32dz, maxZ: 166.5 + h32dz, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 14. WALKABLE MAJOR SIDE & UPPER HALLS (#04..#09, #12, #14, #18, #19, #28M)
    //     ALL now have REAL hinged double doors, interior columns, bookshelves (#19),
    //     meditation cushions (#28M/#12), pillar colliders & occluder walls!
    // ------------------------------------------------------------
    const deitySpec = SIDE_HALL_DEITIES[entity.id];
    if (deitySpec) {
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const bh = entity.bodySize.height;
      const stH = entity.stylobate?.height ?? 0.6;
      const stW = entity.stylobate?.width ?? bw + 2.6;
      const stD = entity.stylobate?.depth ?? bd + 2.6;
      const isGolden = GOLDEN_HALL_IDS.has(entity.id);
      const isGuanyin04 = entity.id === "#04";
      const isDizang05 = entity.id === "#05";
      const isWenshu05W = entity.id === "#05W";
      const isTwoStorySutra = entity.id === "#19";
      const isFata18 = entity.id === "#18";
      const isHall0809 = entity.id === "#08" || entity.id === "#09";
      const isHall0607 = entity.id === "#06" || entity.id === "#07";
      const isHall12 = entity.id === "#12";
      const isHall28M = entity.id === "#28M";
      // Distinct per-hall architectural roof & eave hierarchy (NO MORE identical rectangular xieshan clones!)
      const hallRoofStyle: V93RoofStyle =
        isFata18
          ? "wudian"
          : entity.id === "#06"
            ? "yingshan"
            : entity.id === "#07"
              ? "xuanshan"
              : entity.id === "#12" || entity.id === "#28M"
                ? "juanshan"
                : "xieshan";
      const doubleEave = entity.id === "#04" || entity.id === "#05" || isWenshu05W || entity.id === "#09" || isFata18 || (bh >= 15.0 && !isTwoStorySutra);
      const roofH = isTwoStorySutra
        ? 4.6
        : isGuanyin04
          ? 8.2
          : isWenshu05W
            ? 7.8
            : isDizang05
              ? 7.2
              : isFata18
                ? 8.1
                : isHall28M
                  ? 6.6
                  : isHall0809
                    ? 6.55
                    : isHall0607
                      ? 6.25
                      : isHall12
                        ? 5.85
                        : Math.max(3.0, Math.min(9.2, (bh - stH) * (isGolden ? 0.51 : 0.47)));
      const wallH = isTwoStorySutra
        ? 10.2
        : isGuanyin04
          ? 9.6
          : isWenshu05W
            ? 9.5
            : isDizang05
              ? 9.4
              : isFata18
                ? 10.2
                : isHall28M
                  ? 8.0
                  : isHall0809
                    ? 7.8
                    : isHall0607
                      ? 7.3
                      : isHall12
                        ? 6.8
                        : Math.max(3.6, bh - stH - roofH);
      const sideWallMat = isGuanyin04
        ? mats.wallInteriorWarm
        : isWenshu05W
          ? mats.wallImperialRed
          : isDizang05
            ? mats.wallImperialYellow
            : pickBuildingWallMat(entity.id, mats);

      addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, isGuanyin04 || isDizang05 || isWenshu05W ? mats.graniteFlagstone : mats.whiteMarble, false, true);
      buildXumizuoTrimAroundStylobate(eGroup, geometries, stW, stD, stH, mats);
      if (!isGuanyin04 && !isWenshu05W && !isDizang05 && !isTwoStorySutra) {
        addBox(eGroup, geometries, bw - 0.5, 0.036, bd - 0.5, 0, stH + 0.018, 0, mats.jinzhuanFloor);
      }

      // #19 藏经阁 entrance widened ~2.53× (3.8m -> 9.6m); secondary side halls widened for spacious walkthroughs!
      const isSixPanelDoorHall = isGuanyin04 || isDizang05;
      const isFramedFrontTrio = isWenshu05W;
      const isPuxian09 = entity.id === "#09";
      const isSolemnSide = ["#06", "#07", "#08", "#12", "#14", "#15"].includes(entity.id);
      const doorW = isTwoStorySutra
        ? 9.6
        : isSixPanelDoorHall
          ? 5.4
          : isFramedFrontTrio
            ? Math.min(3.8, Math.max(2.6, bw * 0.2))
            : isSolemnSide
              ? Math.min(5.6, Math.max(4.8, bw * 0.26))
              : Math.min(5.2, Math.max(4.4, bw * 0.26));
      const doorH = isGuanyin04
        ? 5.6
        : isTwoStorySutra
          ? 5.4
          : isWenshu05W
            ? 5.4
            : isDizang05
              ? 5.2
              : isFata18
                ? 5.0
                : isHall0809 || isHall28M
                  ? 4.6
                  : isHall0607 || isHall12
                    ? 4.4
                    : Math.min(4.0, wallH * 0.72);
      const wallMat19 = isTwoStorySutra ? mats.wallInteriorWarm : sideWallMat;
      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, wallH, 0.48, stH,
        [{
          cx: 0,
          w: doorW,
          h: doorH,
          doorId: `DOOR_${entity.id}_S`,
          doorLabel: `${deitySpec.plaque}正门`,
          initialOpen: deitySpec.initialDoorOpen,
          swingDir: -1,
          bifold: false,
          sixPanel: !isTwoStorySutra,
          eightPanel: isTwoStorySutra,
          flatFold: true,
          style: "carved-lattice",
        }],
        isTwoStorySutra ? mats.sutraRedBrick : sideWallMat,
        isSixPanelDoorHall ? getCarvedDoorMats().frameMat : mats.cinnabarWood,
        entity.anchor, entity.rotYDeg,
        `${entity.id}_S`, colliders, mats, doorSpecs, entity.id, occluders,
      );
      if (!isTwoStorySutra) {
        const cmMatch = isSixPanelDoorHall ? getCarvedDoorMats() : null;
        buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, wallH, 0.48, mats, {
          southDoorHalfW: doorW * 0.5 + 0.85,
          skipSouth: isGuanyin04 || isDizang05 || isWenshu05W,
          baySpacing: entity.id === "#14" ? 4.2 : entity.id === "#05" ? 5.8 : 5.2,
          mullionCols: entity.id === "#05" ? 3 : 4,
          mullionRows: entity.id === "#05" ? 4 : 3,
          winHeightRatio: entity.id === "#05" ? 0.5 : 0.44,
          ...(cmMatch ? {
            frameMat: cmMatch.frameMat,
            backingMat: cmMatch.windowLatticeMat,
            sillMat: mats.whiteMarble,
            apronMat: cmMatch.wainscotMat,
          } : {}),
        });
      }
      addBox(eGroup, geometries, bw, wallH, 0.48, 0, stH + wallH * 0.5, -bd * 0.5, wallMat19, true, true, occluders);
      addBox(eGroup, geometries, 0.48, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, isTwoStorySutra ? mats.sutraRedBrick : sideWallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.48, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, isTwoStorySutra ? mats.sutraRedBrick : sideWallMat, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider(`COL_${entity.id}_N`, entity.anchor, entity.rotYDeg, -bw * 0.5, bw * 0.5, -bd * 0.5 - 0.3, -bd * 0.5 + 0.3, 0, wallH + 2, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_W`, entity.anchor, entity.rotYDeg, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, wallH + 2, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_E`, entity.anchor, entity.rotYDeg, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, wallH + 2, "wall"),
      );

      if (!isWenshu05W && !isDizang05 && !isPuxian09) {
        if (!isSolemnSide && !isHall28M) {
          addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.48, stH, mats);
        }
        addSacredStatueWithCollider(
          eGroup, geometries, deitySpec.archetype,
          [0, isGuanyin04 ? stH + 1.48 : isSolemnSide || isHall28M ? stH + 1.05 : stH, -bd * 0.24],
          isGuanyin04 ? 2.42 : deitySpec.scale,
          mats,
          entity.anchor, entity.rotYDeg, entity.id, colliders,
          !isGuanyin04 && !isSolemnSide && !isHall28M,
          isGuanyin04 || isSolemnSide || isHall28M ? 0 : 0.9,
        );
      } else {
        // #05W, #05 & #09 all use bespoke sculpted pure-gold Bodhisattvas inside addGrandBodhisattvaSanctuaryInterior; keep exact statue collider!
        const statueScale = isWenshu05W ? 2.38 : isPuxian09 ? 2.15 : 2.25;
        const throneR = Math.max(0.75, 0.68 * statueScale);
        colliders.push(
          localBoxToWorldCollider(
            `COL_STATUE_${entity.id}`,
            entity.anchor,
            entity.rotYDeg,
            -throneR * 0.96,
            throneR * 0.96,
            -bd * 0.24 - throneR * 0.74,
            -bd * 0.24 + throneR * 0.74,
            stH + 1.48,
            stH + 1.48 + statueScale * 2.1,
            "statue",
          ),
        );
      }

      if (entity.id === "#14") {
        addSacredStatueWithCollider(eGroup, geometries, "arhat-long-brow", [-4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A1", colliders, true, 0.65);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-stupa-bearer", [4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A2", colliders, true, 0.65);
      }

      // Shared museum-grade #19 藏经阁 materials (refined carved rosewood, woven brocade sutra fascicles, lotus coffered ceiling, warm mineral ochre 2F plaster)
      const makeSutra19Assets = () => {
        const makeTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, rx = 1, ry = 1) => {
          if (typeof document === "undefined") return null;
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          if (ctx) draw(ctx, w, h);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.wrapT = THREE.RepeatWrapping;
          t.repeat.set(rx, ry);
          t.anisotropy = 4;
          t.needsUpdate = true;
          extraDisposeFns.push(() => t.dispose());
          return t;
        };
        const rosewoodTex = makeTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = "#3f2216";
          ctx.fillRect(0, 0, w, h);
          for (let x = 0; x < w; x += 2) {
            ctx.fillStyle = x % 4 === 0 ? "rgba(96,54,32,0.20)" : "rgba(22,10,6,0.24)";
            ctx.fillRect(x, 0, 1.5, h);
          }
          ctx.strokeStyle = "rgba(18,8,4,0.22)";
          for (let i = 0; i < 40; i++) {
            const x0 = (i * 19) % w;
            ctx.beginPath();
            ctx.moveTo(x0, 0);
            ctx.bezierCurveTo(x0 + 6, h * 0.3, x0 - 6, h * 0.7, x0 + 2, h);
            ctx.stroke();
          }
        }, 1, 1);
        const rosewoodMat = new THREE.MeshStandardMaterial({
          map: rosewoodTex,
          color: rosewoodTex ? 0xffffff : 0x3f2216,
          roughness: 0.54,
          metalness: 0.08,
        });
        extraDisposeFns.push(() => rosewoodMat.dispose());

        // Woven silk brocade sutra slipcase textures (`织锦多卷经函`) with stacked fascicle seams, title slips & ivory toggles
        const makeBrocadeMat = (base: string, dark: string, goldTrim: string, slipCol: string) => {
          const bTex = makeTex(256, 128, (ctx, w, h) => {
            ctx.fillStyle = base;
            ctx.fillRect(0, 0, w, h);
            // Subtle woven diamond brocade sheen
            ctx.strokeStyle = goldTrim;
            ctx.globalAlpha = 0.22;
            ctx.lineWidth = 1.5;
            for (let x = -h; x < w + h; x += 18) {
              ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h, h); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.stroke();
            }
            ctx.globalAlpha = 1;
            // Stacked horizontal thread-bound fascicle seam lines
            for (let r = 1; r <= 3; r++) {
              const ry = (r / 4) * h;
              ctx.fillStyle = dark;
              ctx.fillRect(0, ry - 2, w, 4);
              ctx.fillStyle = "rgba(255,238,190,0.18)";
              ctx.fillRect(0, ry + 2, w, 1.5);
            }
            // Border fold piping
            ctx.strokeStyle = dark;
            ctx.lineWidth = 6;
            ctx.strokeRect(3, 3, w - 6, h - 6);
            // Paired vertical ivory clasp toggles (`骨别`) & white calligraphic title slip (`题签`)
            for (const cx of [w * 0.28, w * 0.72]) {
              ctx.fillStyle = "#5c1b14";
              ctx.fillRect(cx - 2, 8, 4, h - 16);
              ctx.fillStyle = "#f2e7cc";
              ctx.fillRect(cx - 5, h * 0.44, 10, 14);
            }
            ctx.fillStyle = slipCol;
            ctx.fillRect(w * 0.44, 14, w * 0.12, h - 28);
            ctx.strokeStyle = goldTrim;
            ctx.lineWidth = 2;
            ctx.strokeRect(w * 0.44, 14, w * 0.12, h - 28);
            // Tiny brushed pseudo-script strokes on slip
            ctx.fillStyle = "#2b1c14";
            for (let k = 0; k < 4; k++) {
              ctx.fillRect(w * 0.475, 24 + k * 20, w * 0.05, 8);
            }
          });
          const m = new THREE.MeshStandardMaterial({
            map: bTex,
            color: bTex ? 0xffffff : new THREE.Color(base),
            roughness: 0.68,
            metalness: 0.12,
          });
          extraDisposeFns.push(() => m.dispose());
          return m;
        };
        const brocaGoldMat = makeBrocadeMat("#c4963c", "#7a581c", "#f0d37c", "#f6ebd0");
        const brocaIndigoMat = makeBrocadeMat("#28466e", "#142640", "#d4af55", "#f2e6c8");
        const brocaCrimsonMat = makeBrocadeMat("#8a2820", "#4d120e", "#e0b65a", "#f5e8cc");

        // Shared lotus mandala coffered ceiling tile (`藻井莲花彩绘`) for BOTH 1F & 2F!
        const cofferTex = makeTex(512, 512, (ctx, w, h) => {
          ctx.fillStyle = "#1c3354";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#d9a944";
          ctx.lineWidth = 18;
          ctx.strokeRect(18, 18, 476, 476);
          ctx.fillStyle = "#1c6c56";
          ctx.fillRect(36, 36, 440, 440);
          ctx.strokeStyle = "#e6be60";
          ctx.lineWidth = 6;
          ctx.strokeRect(48, 48, 416, 416);
          ctx.fillStyle = "#7a231c";
          ctx.fillRect(68, 68, 376, 376);
          ctx.fillStyle = "#eedab0";
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4 + Math.PI / 8;
            const px = 256 + Math.cos(a) * 165;
            const py = 256 + Math.sin(a) * 165;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#c9962f";
          ctx.lineWidth = 8;
          ctx.stroke();
          ctx.fillStyle = "#e5b84b";
          for (const [dx, dy] of [[96, 96], [416, 96], [96, 416], [416, 416]]) {
            ctx.beginPath();
            ctx.arc(dx, dy, 16, 0, Math.PI * 2);
            ctx.fill();
          }
          for (let p = 0; p < 8; p++) {
            const ang = (p * Math.PI) / 4;
            ctx.save();
            ctx.translate(256, 256);
            ctx.rotate(ang);
            ctx.fillStyle = p % 2 === 0 ? "#c83828" : "#245c8a";
            ctx.beginPath();
            ctx.moveTo(0, -18);
            ctx.quadraticCurveTo(36, -68, 0, -126);
            ctx.quadraticCurveTo(-36, -68, 0, -18);
            ctx.fill();
            ctx.strokeStyle = "#e6bc55";
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = "#d9a22e";
          ctx.beginPath();
          ctx.arc(256, 256, 42, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#fff1b8";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.fillStyle = "#a8241c";
          ctx.beginPath();
          ctx.arc(256, 256, 18, 0, Math.PI * 2);
          ctx.fill();
        }, 1, 1);
        const makeCofferMat = (rx: number, ry: number) => {
          const t = cofferTex ? cofferTex.clone() : null;
          if (t) {
            t.repeat.set(rx, ry);
            t.needsUpdate = true;
            extraDisposeFns.push(() => t.dispose());
          }
          const m = new THREE.MeshStandardMaterial({
            map: t,
            color: 0xffffff,
            roughness: 0.62,
            metalness: 0.14,
            emissive: new THREE.Color("#2b1e0c"),
            emissiveIntensity: 0.36,
          });
          extraDisposeFns.push(() => m.dispose());
          return m;
        };

        // Warm aged antique mineral ochre-amber interior wall plaster (`做旧宣纸赭黄壁`) — NEVER stark white!
        const wallOchreTex = makeTex(512, 256, (ctx, w, h) => {
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0.0, "#c8ae82");
          grad.addColorStop(0.5, "#d8c298");
          grad.addColorStop(1.0, "#bfa477");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 420; i++) {
            const x = (i * 73) % w;
            const y = (i * 41) % h;
            ctx.fillStyle = i % 2 === 0 ? "rgba(120,86,44,0.06)" : "rgba(255,244,216,0.06)";
            ctx.fillRect(x, y, 22 + (i % 28), 6 + (i % 10));
          }
        }, 3, 1);
        const wallOchreMat = new THREE.MeshStandardMaterial({
          map: wallOchreTex,
          color: wallOchreTex ? 0xffffff : 0xd6bd92,
          roughness: 0.92,
          metalness: 0.0,
        });
        extraDisposeFns.push(() => wallOchreMat.dispose());

        const addCalligraphyScroll = (
          parent: THREE.Object3D,
          opts: {
            text: string;
            seal?: string;
            w: number;
            h: number;
            x: number;
            y: number;
            z: number;
            rotY: number;
            silkBg?: string;
            paperBg?: string;
            inkHex?: string;
            isCouplet?: boolean;
          },
        ) => {
          const { text, seal = "法宝", w, h, x, y, z, rotY, silkBg = "#8c6d42", paperBg = "#efe2c2", inkHex = "#24160e", isCouplet = false } = opts;
          const g = new THREE.Group();
          g.name = `SUTRA_SCROLL_${text.slice(0, 6)}`;
          g.position.set(x, y, z);
          g.rotation.y = rotY;
          parent.add(g);

          // Satin rosewood backing panel (very slim so flush against plaster)
          addBox(g, geometries, w + (isCouplet ? 0.08 : 0.14), h + (isCouplet ? 0.10 : 0.22), 0.032, 0, 0, 0, rosewoodMat);
          // Gilded top/bottom wooden scroll rollers (`天杆 / 地轴`) for hanging scrolls or brass trim frame for couplets
          if (isCouplet) {
            addBox(g, geometries, w + 0.10, 0.028, 0.044, 0, h * 0.5 + 0.05, 0.008, mats.gildedBronze);
            addBox(g, geometries, w + 0.10, 0.028, 0.044, 0, -h * 0.5 - 0.05, 0.008, mats.gildedBronze);
            addBox(g, geometries, 0.024, h + 0.10, 0.044, -w * 0.5 - 0.04, 0, 0.008, mats.gildedBronze);
            addBox(g, geometries, 0.024, h + 0.10, 0.044, w * 0.5 + 0.04, 0, 0.008, mats.gildedBronze);
          } else {
            const topRod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, w + 0.26, 8), rosewoodMat);
            topRod.rotation.z = Math.PI * 0.5;
            topRod.position.set(0, h * 0.5 + 0.11, 0.018);
            const botRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, w + 0.30, 8), rosewoodMat);
            botRod.rotation.z = Math.PI * 0.5;
            botRod.position.set(0, -h * 0.5 - 0.11, 0.018);
            geometries.push(topRod.geometry, botRod.geometry);
            g.add(topRod, botRod);
            for (const endX of [-(w * 0.5 + 0.155), w * 0.5 + 0.155]) {
              const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.045, 8), mats.gildedBronze);
              tip.rotation.z = Math.PI * 0.5;
              tip.position.set(endX, -h * 0.5 - 0.11, 0.018);
              geometries.push(tip.geometry);
              g.add(tip);
            }
          }

          let tex: THREE.CanvasTexture | null = null;
          if (typeof document !== "undefined") {
            const c = document.createElement("canvas");
            c.width = isCouplet ? 160 : 256;
            c.height = isCouplet ? 640 : 512;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.fillStyle = silkBg;
              ctx.fillRect(0, 0, c.width, c.height);
              const padX = isCouplet ? 14 : 26;
              const padY = isCouplet ? 22 : 42;
              ctx.fillStyle = paperBg;
              ctx.fillRect(padX, padY, c.width - padX * 2, c.height - padY * 2);
              ctx.strokeStyle = isCouplet ? "#d7aa4f" : "#6c4f28";
              ctx.lineWidth = isCouplet ? 4 : 3;
              ctx.strokeRect(padX + 4, padY + 4, c.width - padX * 2 - 8, c.height - padY * 2 - 8);
              // Subtle aged ink-wash mountains / paper mottling on non-couplet hanging scrolls
              if (!isCouplet) {
                ctx.fillStyle = "rgba(120, 96, 62, 0.07)";
                ctx.beginPath();
                ctx.arc(c.width * 0.5, c.height * 0.72, 68, Math.PI, 0);
                ctx.fill();
              }
              const chars = Array.from(text);
              ctx.fillStyle = inkHex;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              const usableH = c.height - padY * 2 - (isCouplet ? 64 : 96);
              const fontPx = Math.min(isCouplet ? 84 : 74, Math.floor(usableH / Math.max(1, chars.length)));
              ctx.font = `bold ${fontPx}px "Songti SC", "STSong", "Noto Serif SC", serif`;
              const stepY = usableH / Math.max(1, chars.length);
              chars.forEach((ch, idx) => {
                ctx.fillText(ch, c.width * 0.5, padY + 34 + (idx + 0.5) * stepY);
              });
              // Vermilion square seal stamp (`朱文闲章`)
              if (seal && !isCouplet) {
                ctx.strokeStyle = "#b13022";
                ctx.lineWidth = 3;
                ctx.strokeRect(c.width * 0.5 - 20, c.height - padY - 58, 40, 40);
                ctx.fillStyle = "#b13022";
                ctx.font = 'bold 16px "Songti SC", "STSong", serif';
                ctx.fillText(seal.slice(0, 1), c.width * 0.5, c.height - padY - 46);
                ctx.fillText(seal.slice(1, 2), c.width * 0.5, c.height - padY - 29);
              }
              tex = new THREE.CanvasTexture(c);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.needsUpdate = true;
              extraDisposeFns.push(() => tex?.dispose());
            }
          }
          const planeGeo = new THREE.PlaneGeometry(w, h);
          geometries.push(planeGeo);
          const mat = tex
            ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: isCouplet ? 0.14 : 0.02 })
            : mats.plasterWarm;
          if (tex) extraDisposeFns.push(() => (mat as THREE.MeshStandardMaterial).dispose());
          const face = new THREE.Mesh(planeGeo, mat);
          face.position.set(0, 0, 0.019);
          g.add(face);
        };

        // Authentic Ming-Qing Rosewood & Gilded-Bronze Rolling Library Ladder (`紫檀鎏金滑轨书梯`)
        const addRollingSutraLadder = (
          parent: THREE.Object3D,
          opts: {
            name: string;
            railCenterX: number;
            railCenterZ: number;
            railLength: number;
            railY: number;
            floorY: number;
            /** Direction (+X/-X/+Z/-Z) perpendicular OUT from the bookcase toward the aisle */
            outAxis: "+X" | "-X" | "+Z" | "-Z";
            /** Ladder position offset along the track rail from railCenter */
            parkOffset: number;
            ladderW: number;
            leanDist: number;
            steps: number;
            colId: string;
          },
        ) => {
          const { name, railCenterX, railCenterZ, railLength, railY, floorY, outAxis, parkOffset, ladderW, leanDist, steps, colId } = opts;
          const ladderH = Math.max(1.8, railY - floorY);
          const stileLen = Math.hypot(ladderH - 0.06, leanDist);
          const leanAngle = Math.atan2(leanDist, ladderH - 0.06);

          // Rotate group so local +Z points OUT into the room aisle, and local X runs ALONG the bookcase track rail!
          const rotY =
            outAxis === "+Z" ? 0
              : outAxis === "-Z" ? Math.PI
                : outAxis === "+X" ? Math.PI * 0.5
                  : -Math.PI * 0.5;

          const rg = new THREE.Group();
          rg.name = name;
          rg.position.set(railCenterX, floorY, railCenterZ);
          rg.rotation.y = rotY;
          parent.add(rg);

          // 1) Continuous horizontal gilded-bronze sliding track rail mounted on brass wall brackets
          const railMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, railLength, 12), mats.gildedBronze);
          railMesh.rotation.z = Math.PI * 0.5;
          railMesh.position.set(0, ladderH, 0);
          geometries.push(railMesh.geometry);
          rg.add(railMesh);
          const nBr = Math.max(4, Math.round(railLength / 2.2) + 1);
          for (let bi = 0; bi < nBr; bi++) {
            const bx = -railLength * 0.5 + (bi / (nBr - 1)) * railLength;
            addBox(rg, geometries, 0.045, 0.045, 0.16, bx, ladderH, -0.07, mats.gildedBronze);
            addBox(rg, geometries, 0.09, 0.11, 0.03, bx, ladderH, -0.15, mats.gildedBronze);
          }

          // 2) Leaning rolling ladder assembly positioned at parkOffset along the rail
          const lg = new THREE.Group();
          lg.position.set(parkOffset, 0, 0);
          rg.add(lg);

          const halfW = ladderW * 0.5;
          const midY = (ladderH - 0.06) * 0.5 + 0.03;
          const midZ = leanDist * 0.5;

          // Twin carved satin rosewood side rails (`梯柱`)
          for (const side of [-1, 1] as const) {
            const sx = side * halfW;
            const stile = addBox(lg, geometries, 0.056, stileLen, 0.115, sx, midY, midZ, rosewoodMat, true, true);
            stile.rotation.x = -leanAngle;
            // Subtle gilded decorative trim fillet along the front edge of each stile
            const trim = addBox(lg, geometries, 0.024, stileLen - 0.24, 0.018, sx, midY, midZ + 0.06, mats.gildedBronze);
            trim.rotation.x = -leanAngle;

            // Top gilded-bronze curved double-roller carriage wrapping cleanly onto the horizontal brass rail!
            addBox(lg, geometries, 0.072, 0.26, 0.052, sx, ladderH - 0.06, 0.02, mats.gildedBronze);
            addBox(lg, geometries, 0.072, 0.045, 0.10, sx, ladderH + 0.06, -0.01, mats.gildedBronze);
            const wheelGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.032, 12);
            wheelGeo.rotateZ(Math.PI * 0.5);
            geometries.push(wheelGeo);
            const upperRoller = new THREE.Mesh(wheelGeo, mats.gildedBronze);
            upperRoller.position.set(sx, ladderH + 0.038, 0.0);
            lg.add(upperRoller);

            // Grounded flared gilded-bronze floor caster wheel boot seated FLUSH on finished floor (`y = 0`)
            addBox(lg, geometries, 0.078, 0.11, 0.135, sx, 0.085, leanDist, mats.gildedBronze);
            const fWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.042, 12), mats.darkTimber);
            fWheel.rotation.z = Math.PI * 0.5;
            fWheel.position.set(sx, 0.055, leanDist + 0.02);
            geometries.push(fWheel.geometry);
            lg.add(fWheel);

            // Slim gilded-bronze assist grab handrail along lower/middle reach (`扶手`)
            if (ladderH >= 3.2) {
              const hrLen = Math.min(2.4, stileLen * 0.36);
              const hrBotT = 0.22;
              const hrMidT = hrBotT + (hrLen * 0.5) / stileLen;
              const hrY = 0.06 + hrMidT * (ladderH - 0.12);
              const hrZ = leanDist * (1 - hrMidT) + 0.14;
              const hrMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, hrLen, 8), mats.gildedBronze);
              hrMesh.position.set(sx + side * 0.042, hrY, hrZ);
              hrMesh.rotation.x = -leanAngle;
              geometries.push(hrMesh.geometry);
              lg.add(hrMesh);
              for (const dt of [-hrLen * 0.42, hrLen * 0.42]) {
                const ty = hrY + Math.cos(leanAngle) * dt;
                const tz = hrZ - Math.sin(leanAngle) * dt;
                addBox(lg, geometries, 0.022, 0.022, 0.12, sx + side * 0.026, ty, tz - 0.05, mats.gildedBronze);
              }
            }
          }

          // Horizontal mortised hardwood steps/treads (`防滑踏板`) with gilded front nosing strips
          for (let i = 1; i <= steps; i++) {
            const t = i / (steps + 1);
            const sy = 0.06 + t * (ladderH - 0.16);
            const sz = leanDist * (1 - t);
            addBox(lg, geometries, ladderW - 0.04, 0.036, 0.135, 0, sy, sz, rosewoodMat, false, true);
            addBox(lg, geometries, ladderW - 0.06, 0.016, 0.02, 0, sy + 0.012, sz + 0.068, mats.gildedBronze);
            // Thin under-step horizontal brass tie rod every 3rd step for true heirloom stability
            if (i % 3 === 0) {
              const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, ladderW + 0.03, 6), mats.gildedBronze);
              tie.rotation.z = Math.PI * 0.5;
              tie.position.set(0, sy - 0.032, sz - 0.02);
              geometries.push(tie.geometry);
              lg.add(tie);
            }
          }

          // World collider matching the parked ladder footprint (compact so aisle stays completely clear!)
          let cMinX = 0, cMaxX = 0, cMinZ = 0, cMaxZ = 0;
          if (outAxis === "+X") {
            cMinX = railCenterX; cMaxX = railCenterX + leanDist + 0.12;
            cMinZ = railCenterZ - parkOffset - halfW - 0.06; cMaxZ = railCenterZ - parkOffset + halfW + 0.06;
          } else if (outAxis === "-X") {
            cMinX = railCenterX - leanDist - 0.12; cMaxX = railCenterX;
            cMinZ = railCenterZ + parkOffset - halfW - 0.06; cMaxZ = railCenterZ + parkOffset + halfW + 0.06;
          } else if (outAxis === "+Z") {
            cMinX = railCenterX + parkOffset - halfW - 0.06; cMaxX = railCenterX + parkOffset + halfW + 0.06;
            cMinZ = railCenterZ; cMaxZ = railCenterZ + leanDist + 0.12;
          } else {
            cMinX = railCenterX - parkOffset - halfW - 0.06; cMaxX = railCenterX - parkOffset + halfW + 0.06;
            cMinZ = railCenterZ - leanDist - 0.12; cMaxZ = railCenterZ;
          }
          colliders.push(
            localBoxToWorldCollider(colId, entity.anchor, entity.rotYDeg, cMinX, cMaxX, cMinZ, cMaxZ, floorY, floorY + 2.4, "prop"),
          );
        };

        return { rosewoodMat, brocaGoldMat, brocaIndigoMat, brocaCrimsonMat, makeCofferMat, wallOchreMat, addCalligraphyScroll, addRollingSutraLadder };
      };
      const sutra19Assets = entity.id === "#19" ? makeSutra19Assets() : null;

      // Rich interior furnishings tailored to each hall's monastic purpose!
      if (entity.id === "#19") {
        // Photo-faithful #19 藏经阁 interior with refined rosewood & brocade cabinets!
        const sa = sutra19Assets!;
        addBox(eGroup, geometries, bw - 0.8, 0.038, bd - 0.8, 0, stH + 0.019, 0, mats.guanyinCreamFloor, false, true);
        // Vermilion ceiling rim border framed by teal/emerald Xuanzi band
        addBox(eGroup, geometries, bw - 0.9, 0.16, 0.72, 0, stH + wallH - 0.24, -bd * 0.5 + 0.6, mats.xuanziFrieze);
        addBox(eGroup, geometries, bw - 0.9, 0.16, 0.72, 0, stH + wallH - 0.24, bd * 0.5 - 0.6, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.72, 0.16, bd - 1.2, -bw * 0.5 + 0.6, stH + wallH - 0.24, 0, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.72, 0.16, bd - 1.2, bw * 0.5 - 0.6, stH + wallH - 0.24, 0, mats.xuanziFrieze);

        // ============================================================
        // 1F AUTHENTIC INTERIOR WALL DECORATION (`做旧赭黄灰泥 + 紫檀护墙裙板 + 壁柱 + 经训挂轴 + 楹联`)
        // Strictly 0.295m inward from wall centerline (0.055m clear of exterior red brick face -> ZERO Z-fighting!)
        // Keeps iconic red brick facade intact outside while completely finishing the interior!
        // ============================================================
        const ceil1FWallH = wallH + 1.55 + 0.48 - 0.46; // matches exact underside of 2F slab (ceil1FY - stH = 11.77m)
        const inOff1F = 0.30;
        const innerW1F = bw - inOff1F * 2;
        const innerD1F = bd - inOff1F * 2;
        // North, West, East warm mineral-ochre interior plaster wall liners rising cleanly all the way to 1F coffered ceiling
        addBox(eGroup, geometries, innerW1F, ceil1FWallH, 0.05, 0, stH + ceil1FWallH * 0.5, -bd * 0.5 + inOff1F, sa.wallOchreMat);
        addBox(eGroup, geometries, 0.05, ceil1FWallH, innerD1F, -bw * 0.5 + inOff1F, stH + ceil1FWallH * 0.5, 0, sa.wallOchreMat);
        addBox(eGroup, geometries, 0.05, ceil1FWallH, innerD1F, bw * 0.5 - inOff1F, stH + ceil1FWallH * 0.5, 0, sa.wallOchreMat);
        // South entrance interior wall liners flanking the wide 9.6m 8-panel doorway + header bay above doorway
        const sWing1FW = (innerW1F - doorW) * 0.5 - 0.04;
        for (const side of [-1, 1] as const) {
          const sxC = side * (doorW * 0.5 + 0.04 + sWing1FW * 0.5);
          // Warm antique ochre plaster panel
          addBox(eGroup, geometries, sWing1FW, ceil1FWallH, 0.05, sxC, stH + ceil1FWallH * 0.5, bd * 0.5 - inOff1F, sa.wallOchreMat);
          // Polychrome mandala wainscot dado (`护墙裙板`) + dark rosewood skirting + gilded waist rail
          addBox(eGroup, geometries, sWing1FW, 1.56, 0.05, sxC, stH + 0.78, bd * 0.5 - inOff1F - 0.06, mats.sutraDadoMandala);
          addBox(eGroup, geometries, sWing1FW, 0.22, 0.08, sxC, stH + 0.11, bd * 0.5 - inOff1F - 0.07, sa.rosewoodMat);
          addBox(eGroup, geometries, sWing1FW, 0.11, 0.09, sxC, stH + 1.62, bd * 0.5 - inOff1F - 0.07, sa.rosewoodMat);
          addBox(eGroup, geometries, sWing1FW, 0.035, 0.10, sxC, stH + 1.68, bd * 0.5 - inOff1F - 0.075, mats.gildedBronze);
          // Horizontal dark rosewood upper transom rail + Xuanzi frieze strip matching 1F ceiling height
          addBox(eGroup, geometries, sWing1FW, 0.14, 0.08, sxC, stH + 7.20, bd * 0.5 - inOff1F - 0.07, sa.rosewoodMat);
          addBox(eGroup, geometries, sWing1FW, 0.035, 0.09, sxC, stH + 7.12, bd * 0.5 - inOff1F - 0.075, mats.gildedBronze);
          // Vertical rosewood pilasters (`壁柱`) dividing the south wall into classical temple bays
          for (const px of [5.15, 9.65, 14.15, 18.25]) {
            addBox(eGroup, geometries, 0.18, ceil1FWallH - 0.25, 0.09, side * px, stH + ceil1FWallH * 0.5, bd * 0.5 - inOff1F - 0.07, sa.rosewoodMat);
            addBox(eGroup, geometries, 0.22, 0.08, 0.11, side * px, stH + 1.64, bd * 0.5 - inOff1F - 0.08, mats.gildedBronze);
          }
          // Authentic vertical antique gold-on-lacquer temple couplets (`楹联`) flanking the inside of the 8-panel door!
          sa.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "深入经藏" : "智慧如海",
            w: 0.44,
            h: 3.15,
            x: side * 5.65,
            y: stH + 3.65,
            z: bd * 0.5 - inOff1F - 0.09,
            rotY: Math.PI,
            silkBg: "#281611",
            paperBg: "#3d1812",
            inkHex: "#f5d784",
            isCouplet: true,
          });
          // Framed silk hanging calligraphy scrolls (`经训立轴`) across south interior bays!
          sa.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "戒定慧学" : "法轮常转",
            seal: "法印",
            w: 1.05,
            h: 2.55,
            x: side * 11.9,
            y: stH + 4.35,
            z: bd * 0.5 - inOff1F - 0.09,
            rotY: Math.PI,
          });
          sa.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "静虑澄心" : "无上甚深",
            seal: "梵音",
            w: 1.05,
            h: 2.55,
            x: side * 16.2,
            y: stH + 4.35,
            z: bd * 0.5 - inOff1F - 0.09,
            rotY: Math.PI,
          });
          // Upper clerestory decorative band above doorway / south wall bays
          addBox(eGroup, geometries, sWing1FW, 0.34, 0.07, sxC, stH + ceil1FWallH - 0.24, bd * 0.5 - inOff1F - 0.07, mats.xuanziFrieze);
        }
        // Header ochre plaster + frieze + interior plaque above the 9.6m 8-panel doorway
        addBox(eGroup, geometries, doorW + 0.16, ceil1FWallH - doorH, 0.05, 0, stH + doorH + (ceil1FWallH - doorH) * 0.5, bd * 0.5 - inOff1F, sa.wallOchreMat);
        addBox(eGroup, geometries, doorW + 0.24, 0.16, 0.10, 0, stH + doorH + 0.12, bd * 0.5 - inOff1F - 0.06, sa.rosewoodMat);
        addBox(eGroup, geometries, doorW + 0.24, 0.34, 0.07, 0, stH + ceil1FWallH - 0.24, bd * 0.5 - inOff1F - 0.07, mats.xuanziFrieze);
        addCalligraphyPlaque(eGroup, geometries, "般若舟航", 3.6, 0.88, 0, stH + 7.25, bd * 0.5 - inOff1F - 0.14, Math.PI, mats, 0, true);

        // Corner rosewood pilasters & upper-wall wainscoting/frieze framing N, W, E 1F walls above the tall cabinets
        for (const side of [-1, 1] as const) {
          // Corner posts sealing interior wall seams cleanly
          for (const sideZ of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.28, ceil1FWallH, 0.28, side * (bw * 0.5 - inOff1F - 0.08), stH + ceil1FWallH * 0.5, sideZ * (bd * 0.5 - inOff1F - 0.08), sa.rosewoodMat);
          }
          // East/West upper Xuanzi frieze & clerestory rosewood pilasters above side cabinets
          addBox(eGroup, geometries, 0.07, 0.34, innerD1F, side * (bw * 0.5 - inOff1F - 0.07), stH + ceil1FWallH - 0.24, 0, mats.xuanziFrieze);
          addBox(eGroup, geometries, 0.08, 1.56, 1.05, side * (bw * 0.5 - inOff1F - 0.06), stH + 0.78, bd * 0.5 - 0.90, mats.sutraDadoMandala);
          addBox(eGroup, geometries, 0.08, 1.56, 1.05, side * (bw * 0.5 - inOff1F - 0.06), stH + 0.78, -bd * 0.5 + 0.90, mats.sutraDadoMandala);
          for (const pz of [-5.2, -1.7, 1.7, 5.2]) {
            addBox(eGroup, geometries, 0.09, ceil1FWallH - 9.0, 0.18, side * (bw * 0.5 - inOff1F - 0.07), stH + 9.0 + (ceil1FWallH - 9.0) * 0.5, pz, sa.rosewoodMat);
          }
        }
        // North wall upper Xuanzi frieze, pilasters & grand gilded interior plaque above the Amitabha bookcase niche
        addBox(eGroup, geometries, innerW1F, 0.34, 0.07, 0, stH + ceil1FWallH - 0.24, -bd * 0.5 + inOff1F + 0.07, mats.xuanziFrieze);
        for (const px of [-14.0, -9.2, -3.5, 3.5, 9.2, 14.0]) {
          addBox(eGroup, geometries, 0.18, ceil1FWallH - 8.1, 0.09, px, stH + 8.1 + (ceil1FWallH - 8.1) * 0.5, -bd * 0.5 + inOff1F + 0.07, sa.rosewoodMat);
        }
        addCalligraphyPlaque(eGroup, geometries, "法海渊深", 4.2, 0.96, 0, stH + 9.65, -bd * 0.5 + inOff1F + 0.16, 0, mats, 0, true);

        const tmpMat = new THREE.Matrix4();
        const tmpQ = new THREE.Quaternion();
        const tmpQScroll = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI * 0.5));
        const tmpPos = new THREE.Vector3();
        const tmpScale = new THREE.Vector3();
        const boxSetMats: THREE.Matrix4[] = [];
        const labelMats: THREE.Matrix4[] = [];
        const bookMats: THREE.Matrix4[] = [];
        const scrollMats: THREE.Matrix4[] = [];
        const scrollRodMats: THREE.Matrix4[] = [];
        const bundleGoldMats: THREE.Matrix4[] = [];
        const bundleIndigoMats: THREE.Matrix4[] = [];
        const bundleCrimsonMats: THREE.Matrix4[] = [];

        // 1) North rear lapis-blue bookcase wall (`主尊紫檀蓝底经柜`) framing central Amitabha Buddha!
        const nWallZ = -bd * 0.5 + 0.78;
        const cabW = bw - 4.4;
        const cabH = 6.9;
        const nicheHalfW = 3.25;
        addBox(eGroup, geometries, nicheHalfW * 2, cabH, 0.16, 0, stH + cabH * 0.5, nWallZ - 0.26, mats.sutraLapisBack);
        addBox(eGroup, geometries, 0.26, cabH, 0.90, -nicheHalfW, stH + cabH * 0.5, nWallZ + 0.1, sa.rosewoodMat);
        addBox(eGroup, geometries, 0.26, cabH, 0.90, nicheHalfW, stH + cabH * 0.5, nWallZ + 0.1, sa.rosewoodMat);
        addBox(eGroup, geometries, 0.05, cabH, 0.06, -nicheHalfW + 0.14, stH + cabH * 0.5, nWallZ + 0.55, mats.gildedBronze);
        addBox(eGroup, geometries, 0.05, cabH, 0.06, nicheHalfW - 0.14, stH + cabH * 0.5, nWallZ + 0.55, mats.gildedBronze);
        const wingW = cabW * 0.5 - nicheHalfW;
        const rearLevels = [1.05, 2.25, 3.45, 4.65, 5.85];
        for (const side of [-1, 1] as const) {
          const wcx = side * (nicheHalfW + wingW * 0.5);
          addBox(eGroup, geometries, wingW, cabH, 0.14, wcx, stH + cabH * 0.5, nWallZ - 0.24, mats.sutraLapisBack);
          // Painted mandala dado plinth + gilded molding rails & brass cabinet pulls
          addBox(eGroup, geometries, wingW, 1.0, 0.76, wcx, stH + 0.5, nWallZ + 0.14, mats.sutraDadoMandala);
          addBox(eGroup, geometries, wingW + 0.06, 0.09, 0.84, wcx, stH + 1.02, nWallZ + 0.16, sa.rosewoodMat);
          addBox(eGroup, geometries, wingW + 0.06, 0.035, 0.86, wcx, stH + 1.07, nWallZ + 0.17, mats.gildedBronze);
          for (const sy of rearLevels) {
            addBox(eGroup, geometries, wingW, 0.075, 0.78, wcx, stH + sy, nWallZ + 0.09, sa.rosewoodMat);
            addBox(eGroup, geometries, wingW - 0.06, 0.025, 0.04, wcx, stH + sy, nWallZ + 0.48, mats.gildedBronze);
          }
          const cols = 6;
          const colW = wingW / cols;
          for (let c = 0; c <= cols; c++) {
            const dx = side * (nicheHalfW + c * colW);
            addBox(eGroup, geometries, 0.085, cabH - 1.0, 0.80, dx, stH + 1.0 + (cabH - 1.0) * 0.5, nWallZ + 0.09, sa.rosewoodMat);
            // Brass drawer pull rings across lower dado bays
            if (c < cols) {
              const pullX = side * (nicheHalfW + (c + 0.5) * colW);
              addBox(eGroup, geometries, 0.14, 0.14, 0.03, pullX, stH + 0.54, nWallZ + 0.53, mats.gildedBronze);
            }
          }
          // Fill every rear cubby tightly with alternating imperial-gold, indigo & crimson woven brocade sutra sets!
          for (let lv = 0; lv < rearLevels.length; lv++) {
            const rowBaseY = stH + rearLevels[lv] + 0.04;
            for (let c = 0; c < cols; c++) {
              const cellX0 = side * (nicheHalfW + c * colW + 0.22);
              const dirX = side;
              for (let vi = 0; vi < 5; vi++) {
                const bx = cellX0 + dirX * (vi * ((colW - 0.42) / 5));
                const bhBook = 0.74 + ((vi + lv + c) % 2) * 0.1;
                tmpPos.set(bx, rowBaseY + bhBook * 0.5, nWallZ + 0.16);
                tmpScale.set(0.20, bhBook, 0.40);
                tmpMat.compose(tmpPos, tmpQ, tmpScale);
                const pick = (lv + c + vi) % 3;
                if (pick === 0) boxSetMats.push(tmpMat.clone());
                else if (pick === 1) bookMats.push(tmpMat.clone());
                else bundleCrimsonMats.push(tmpMat.clone());
                if (vi % 2 === 0) {
                  tmpPos.set(bx, rowBaseY + bhBook * 0.62, nWallZ + 0.37);
                  tmpScale.set(0.045, 0.32, 0.015);
                  tmpMat.compose(tmpPos, tmpQ, tmpScale);
                  labelMats.push(tmpMat.clone());
                }
              }
            }
          }
        }
        // Ornate polychrome dragon & dharma-wheel cornice + carved gilded gallery rail crowning north bookcase wall!
        addBox(eGroup, geometries, cabW + 0.6, 1.35, 0.92, 0, stH + cabH + 0.675, nWallZ + 0.24, mats.sutraDragonCornice);
        addBox(eGroup, geometries, cabW + 0.88, 0.16, 1.12, 0, stH + cabH + 1.4, nWallZ + 0.3, mats.gildedBronze);
        colliders.push(
          localBoxToWorldCollider("COL_#19_REAR_CAB_W", entity.anchor, entity.rotYDeg, -cabW * 0.5, -nicheHalfW, nWallZ - 0.4, nWallZ + 0.5, stH, stH + cabH, "prop"),
          localBoxToWorldCollider("COL_#19_REAR_CAB_E", entity.anchor, entity.rotYDeg, nicheHalfW, cabW * 0.5, nWallZ - 0.4, nWallZ + 0.5, stH, stH + cabH, "prop"),
        );

        // 2) Long front offering table (`长案供桌`): crimson lower cloth + pleated saffron-gold valance + pale marble top
        const tblZ = -0.3;
        const tblW = 14.8;
        addBox(eGroup, geometries, tblW, 0.96, 1.55, 0, stH + 0.48, tblZ, mats.redLacquerLion, false, true);
        addBox(eGroup, geometries, tblW + 0.08, 0.42, 1.62, 0, stH + 1.02, tblZ, mats.guanyinYellowDrape);
        addBox(eGroup, geometries, tblW + 0.14, 0.14, 1.68, 0, stH + 1.24, tblZ, mats.dizangValanceBanner);
        addBox(eGroup, geometries, tblW + 0.22, 0.1, 1.76, 0, stH + 1.36, tblZ, mats.whiteMarble, false, true);
        colliders.push(
          localBoxToWorldCollider("COL_#19_LONG_TABLE", entity.anchor, entity.rotYDeg, -tblW * 0.5, tblW * 0.5, tblZ - 0.9, tblZ + 0.9, stH, stH + 1.45, "prop"),
        );

        // 3) East & West full-height Ming-Qing carved rosewood pigeonhole sutra walls (`明清紫檀千格经橱`)
        const sideWallX = bw * 0.5 - 0.72;
        const sCabD = bd - 2.6;
        const sDadoH = 1.65;
        const sGridH = 6.2;
        const sCols = 9;
        const sRows = 7;
        for (const side of [-1, 1] as const) {
          const wx = side * sideWallX;
          const inFace = -side;
          // Mandala painted dado plinth + gilded drawer pull plates + satin rosewood waist molding
          addBox(eGroup, geometries, 0.72, sDadoH, sCabD, wx, stH + sDadoH * 0.5, 0, mats.sutraDadoMandala);
          addBox(eGroup, geometries, 0.88, 0.14, sCabD + 0.18, wx, stH + sDadoH + 0.07, 0, sa.rosewoodMat);
          addBox(eGroup, geometries, 0.04, 0.04, sCabD + 0.20, wx + inFace * 0.44, stH + sDadoH + 0.14, 0, mats.gildedBronze);
          // Warm lapis-blue inner cabinet backing (richer & more authentic than flat dark slab!)
          addBox(eGroup, geometries, 0.08, sGridH, sCabD, wx + side * 0.30, stH + sDadoH + sGridH * 0.5, 0, mats.sutraLapisBack);
          // Refined rosewood dividers with gilded front shelf-edge beading (`鎏金书格边线`)
          for (let c = 0; c <= sCols; c++) {
            const cz = -sCabD * 0.5 + (c / sCols) * sCabD;
            addBox(eGroup, geometries, 0.68, sGridH, 0.072, wx, stH + sDadoH + sGridH * 0.5, cz, sa.rosewoodMat);
            if (c < sCols) {
              const pcz = -sCabD * 0.5 + ((c + 0.5) / sCols) * sCabD;
              addBox(eGroup, geometries, 0.03, 0.16, 0.16, wx + inFace * 0.37, stH + sDadoH * 0.55, pcz, mats.gildedBronze);
            }
          }
          for (let r = 0; r <= sRows; r++) {
            const ry = stH + sDadoH + 0.14 + (r / sRows) * (sGridH - 0.14);
            addBox(eGroup, geometries, 0.68, 0.06, sCabD, wx, ry, 0, sa.rosewoodMat);
            addBox(eGroup, geometries, 0.025, 0.028, sCabD - 0.08, wx + inFace * 0.35, ry, 0, mats.gildedBronze);
          }
          // Populate all cubbies with alternating woven brocade silk sutra fascicle sets (`织锦经函`) + rolled scrolls!
          const cellD = sCabD / sCols;
          const cellH = (sGridH - 0.14) / sRows;
          for (let r = 0; r < sRows; r++) {
            const cy = stH + sDadoH + 0.14 + (r + 0.36) * cellH;
            for (let c = 0; c < sCols; c++) {
              const cz = -sCabD * 0.5 + (c + 0.5) * cellD;
              const bx = wx + inFace * 0.06;
              tmpPos.set(bx, cy, cz);
              tmpScale.set(0.48, Math.min(0.48, cellH * 0.58), Math.min(0.96, cellD * 0.72));
              tmpMat.compose(tmpPos, tmpQ, tmpScale);
              const pal = (r * 3 + c) % 4;
              if (pal === 0 || pal === 2) bundleGoldMats.push(tmpMat.clone());
              else if (pal === 1) bundleIndigoMats.push(tmpMat.clone());
              else bundleCrimsonMats.push(tmpMat.clone());
              if ((r + c) % 3 === 0) {
                tmpPos.set(bx + inFace * 0.12, cy + cellH * 0.28, cz);
                tmpScale.set(0.06, 0.48, 0.06);
                tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                scrollMats.push(tmpMat.clone());
                tmpPos.set(bx + inFace * 0.28, cy + cellH * 0.28, cz);
                tmpScale.set(0.032, 0.055, 0.032);
                tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                scrollRodMats.push(tmpMat.clone());
              }
            }
          }
          addBox(eGroup, geometries, 0.96, 1.45, sCabD + 0.2, wx + inFace * 0.14, stH + sDadoH + sGridH + 0.78, 0, mats.sutraDragonCornice);
          addBox(eGroup, geometries, 1.12, 0.18, sCabD + 0.34, wx + inFace * 0.2, stH + sDadoH + sGridH + 1.56, 0, mats.gildedBronze);
          colliders.push(
            localBoxToWorldCollider(`COL_#19_SIDE_CAB_${side}`, entity.anchor, entity.rotYDeg, wx - 0.46, wx + 0.46, -sCabD * 0.5, sCabD * 0.5, stH, stH + sDadoH + sGridH, "prop"),
          );
        }

        const unitBox = new THREE.BoxGeometry(1, 1, 1);
        const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
        geometries.push(unitBox, unitCyl);
        const pushInst = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
          if (list.length === 0) return;
          const inst = new THREE.InstancedMesh(geo, mat, list.length);
          inst.name = name;
          list.forEach((m, idx) => inst.setMatrixAt(idx, m));
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          eGroup.add(inst);
        };
        pushInst("SUTRA_BOX_SETS", unitBox, sa.brocaGoldMat, boxSetMats);
        pushInst("SUTRA_TITLE_SLIPS", unitBox, mats.plasterWarm, labelMats);
        pushInst("SUTRA_VOLUMES", unitBox, sa.brocaIndigoMat, bookMats);
        pushInst("SUTRA_SCROLLS", unitCyl, mats.plasterWarm, scrollMats);
        pushInst("SUTRA_SCROLL_RODS", unitCyl, mats.gildedBronze, scrollRodMats);
        pushInst("SUTRA_GOLD_BROCADE", unitBox, sa.brocaGoldMat, bundleGoldMats);
        pushInst("SUTRA_INDIGO_BROCADE", unitBox, sa.brocaIndigoMat, bundleIndigoMats);
        pushInst("SUTRA_CRIMSON_BROCADE", unitBox, sa.brocaCrimsonMat, bundleCrimsonMats);

        // West carved reading table + grounded benches with authentic scripture-sorting props (east side open for 2F staircase!)
        {
          const tx = -11.4;
          const tz = 4.2;
          const tableTopY = stH + 0.81;
          addBox(eGroup, geometries, 3.0, 0.1, 1.0, tx, stH + 0.76, tz, mats.cinnabarWood, false, true);
          for (const lx of [-1.3, 1.3]) {
            for (const lz of [-0.36, 0.36]) {
              addBox(eGroup, geometries, 0.1, 0.74, 0.1, tx + lx, stH + 0.37, tz + lz, mats.darkTimber);
            }
          }
          // Open accordion-folded sutra manuscript (`经折装`) positioned right in front of the north-bench seated monk!
          addBox(eGroup, geometries, 0.68, 0.028, 0.42, tx, tableTopY + 0.014, tz - 0.16, mats.plasterWarm);
          addBox(eGroup, geometries, 0.72, 0.02, 0.45, tx, tableTopY + 0.01, tz - 0.16, mats.darkTimber);
          addBox(eGroup, geometries, 0.28, 0.032, 0.36, tx - 0.155, tableTopY + 0.016, tz - 0.16, mats.sutraGoldBundle);
          addBox(eGroup, geometries, 0.28, 0.032, 0.36, tx + 0.155, tableTopY + 0.016, tz - 0.16, mats.sutraGoldBundle);
          // Left stack of saffron silk-wrapped sutra bundles (`待整理经卷`)
          for (let si = 0; si < 3; si++) {
            addBox(eGroup, geometries, 0.56, 0.085, 0.38, tx - 0.86 + (si % 2) * 0.03, tableTopY + 0.042 + si * 0.086, tz + 0.06, si === 1 ? mats.saffronAltarDrape : mats.sutraGoldBundle);
            addBox(eGroup, geometries, 0.05, 0.09, 0.39, tx - 0.86 + (si % 2) * 0.03, tableTopY + 0.042 + si * 0.086, tz + 0.06, mats.redLacquerLion);
          }
          // Right neatly stacked blue-cover sutra booklet, rolled parchment scroll & gilt brass brush/incense cup
          addBox(eGroup, geometries, 0.48, 0.06, 0.34, tx + 0.82, tableTopY + 0.03, tz + 0.08, mats.sutraLapisBack);
          addBox(eGroup, geometries, 0.12, 0.062, 0.24, tx + 0.82, tableTopY + 0.031, tz + 0.08, mats.plasterWarm);
          const scrollMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 10), mats.plasterWarm);
          geometries.push(scrollMesh.geometry);
          scrollMesh.rotation.z = Math.PI * 0.5;
          scrollMesh.position.set(tx + 0.78, tableTopY + 0.036, tz - 0.24);
          eGroup.add(scrollMesh);
          const cupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.13, 10), mats.gildedBronze);
          geometries.push(cupMesh.geometry);
          cupMesh.position.set(tx + 1.18, tableTopY + 0.065, tz - 0.22);
          eGroup.add(cupMesh);
          // Grounded north & south benches (seat top EXACTLY stH + 0.475m)
          for (const bOff of [-0.84, 0.84]) {
            addBox(eGroup, geometries, 2.2, 0.07, 0.32, tx, stH + 0.44, tz + bOff, mats.darkTimber, false, true);
            for (const blx of [-0.92, 0.92]) {
              addBox(eGroup, geometries, 0.09, 0.41, 0.24, tx + blx, stH + 0.205, tz + bOff, mats.darkTimber);
            }
          }
          colliders.push(
            localBoxToWorldCollider("COL_#19_READTABLE_-1", entity.anchor, entity.rotYDeg, tx - 1.55, tx + 1.55, tz - 0.55, tz + 0.55, stH, stH + 0.9, "prop"),
          );
        }
        addPrayerCushions(eGroup, geometries, [[-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24]], stH, mats);

        // 4 lightweight gilded wooden shelf name plaques aligned with the Digital Sutra Library shelves
        const addShelfHeaderPlaque = (
          label: string,
          subtitle: string,
          px: number,
          py: number,
          pz: number,
          rotY: number,
          pw: number,
        ) => {
          const cv = typeof document !== "undefined" ? document.createElement("canvas") : null;
          let tex: THREE.CanvasTexture | null = null;
          if (cv) {
            cv.width = 512;
            cv.height = 128;
            const ctx = cv.getContext("2d");
            if (ctx) {
              ctx.fillStyle = "#261611";
              ctx.fillRect(0, 0, cv.width, cv.height);
              ctx.strokeStyle = "#d9ad54";
              ctx.lineWidth = 8;
              ctx.strokeRect(8, 8, cv.width - 16, cv.height - 16);
              ctx.strokeStyle = "#8a6220";
              ctx.lineWidth = 2;
              ctx.strokeRect(20, 20, cv.width - 40, cv.height - 40);
              ctx.fillStyle = "#f7dc94";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.font = 'bold 42px "Songti SC", "STSong", "Noto Serif SC", serif';
              ctx.fillText(label, cv.width * 0.5, 48);
              ctx.fillStyle = "#dfd0a9";
              ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
              ctx.fillText(subtitle, cv.width * 0.5, 92);
              tex = new THREE.CanvasTexture(cv);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.needsUpdate = true;
            }
          }
          const geo = new THREE.PlaneGeometry(pw, pw * 0.25);
          geometries.push(geo);
          const mat = tex
            ? new THREE.MeshBasicMaterial({ map: tex })
            : mats.gildedBronze;
          const plaque = new THREE.Mesh(geo, mat);
          plaque.name = `SUTRA_SHELF_PLAQUE_${label}`;
          plaque.position.set(px, py, pz);
          plaque.rotation.y = rotY;
          eGroup.add(plaque);
        };

        const rearPlaqueX = nicheHalfW + wingW * 0.5;
        addShelfHeaderPlaque("北壁西柜 · 般若", "心经 · 金刚经部", -rearPlaqueX, stH + 6.42, nWallZ + 0.54, 0, 3.4);
        addShelfHeaderPlaque("北壁东柜 · 法华", "法华 · 华严经部", rearPlaqueX, stH + 6.42, nWallZ + 0.54, 0, 3.4);
        addShelfHeaderPlaque("西壁经橱 · 净土", "弥陀 · 无量寿部", -sideWallX + 0.44, stH + 7.25, 0, Math.PI * 0.5, 3.4);
        addShelfHeaderPlaque("东壁经橱 · 禅律", "坛经 · 律论部", sideWallX - 0.44, stH + 7.25, 0, -Math.PI * 0.5, 3.4);

        // 1F Tall Ming-Qing Rosewood & Gilded-Bronze Rolling Library Ladder (`一楼西壁紫檀滑轨书梯`)
        // Tracks across entire west scripture wall (clear of monk reading table at x=-11.4, z=4.2 and plaque at z=0!)
        sa.addRollingSutraLadder(eGroup, {
          name: "SUTRA_1F_ROLLING_LADDER",
          railCenterX: -sideWallX + 0.46,
          railCenterZ: 0,
          railLength: sCabD - 0.6,
          railY: stH + 7.72,
          floorY: stH + 0.038,
          outAxis: "+X",
          parkOffset: 3.4, // maps to world local z = -3.4 (clear of center header plaque & west reading table!)
          ladderW: 0.62,
          leanDist: 1.56,
          steps: 20,
          colId: "COL_#19_1F_LADDER",
        });
      } else if (entity.id === "#18") {
        // Elevated Dharma Dais (`说法高座`) flanking Vairocana, gilt backdrop screen behind statue (z=-6.0),
        // lectern (`经案`) clear of offering table (+1.28), 18 listener cushions outside center lane & 4 silk banners
        addBox(eGroup, geometries, 6.4, 4.4, 0.22, 0, stH + 2.2, -6.1, mats.darkTimber);
        addBox(eGroup, geometries, 5.6, 3.6, 0.26, 0, stH + 2.2, -6.06, mats.gildedBronze);
        const daisZ = -2.4;
        addBox(eGroup, geometries, 7.2, 0.42, 3.0, 0, stH + 0.21, daisZ, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, 6.8, 0.08, 2.6, 0, stH + 0.46, daisZ, mats.cinnabarWood);
        // Sculpted flanking sermon lecterns (`经案`) leaving Vairocana & front offering aisle fully clear
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 1.8, 0.1, 0.78, side * 4.8, stH + 0.92, -1.2, mats.cinnabarWood);
          addBox(eGroup, geometries, 1.6, 0.86, 0.64, side * 4.8, stH + 0.43, -1.2, mats.darkTimber);
        }
        colliders.push(
          localBoxToWorldCollider("COL_#18_DAIS", entity.anchor, entity.rotYDeg, -3.65, 3.65, daisZ - 1.55, daisZ + 1.55, stH, stH + 1.2, "altar"),
        );
        // 18 symmetric listener cushions in 3 rows x 6 cols outside the central offering station
        const ftCushions: Array<[number, number]> = [];
        for (const rz of [1.6, 3.6, 5.6]) {
          for (const rx of [-9.5, -7.0, -4.5, 4.5, 7.0, 9.5]) {
            ftCushions.push([rx, rz]);
          }
        }
        addPrayerCushions(eGroup, geometries, ftCushions, stH, mats);
        // 4 tall side silk banners framing the sermon hall + Wenshu-inspired walnut trim & sutra plaques!
        addWenshuInspiredInteriorFinishing(eGroup, geometries, bw, bd, stH, wallH, mats, {
          plaques: [
            { title: "法堂演法偈", lines: ["法王法力超群生", "常以法音觉世间", "拈花微笑传心印", "广演妙法度人天"], bg: "#2b1615" },
            { title: "妙法莲华赞", lines: ["诸法从本来", "常自寂灭相", "佛子行道已", "来世得作佛"], bg: "#16243d" },
            { title: "法筵清净颂", lines: ["狮座高悬演大乘", "天花散落绕法台", "四众闻法生欢喜", "菩提种子满心田"], bg: "#16243d" },
            { title: "无上甚深法", lines: ["百千万劫难遭遇", "我今见闻得受持", "愿解如来真实义", "同登觉岸证菩提"], bg: "#2b1615" },
          ],
          withBanners: true,
          lightIntensity: 2.5,
          lightDist: 34,
          skipSouthWall: true,
          extraDisposeFns,
        });
        for (const side of [-1, 1] as const) {
          for (const bz of [-3.5, 2.5]) {
            addBox(eGroup, geometries, 0.12, 0.12, 1.35, side * 12.2, stH + 6.4, bz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.08, 3.8, 1.05, side * 12.2, stH + 4.4, bz, mats.cinnabarWood);
            addBox(eGroup, geometries, 0.1, 0.25, 1.15, side * 12.2, stH + 2.45, bz, mats.gildedBronze);
          }
        }
      } else if (entity.id === "#04") {
        // #04 观音殿: photo-faithful interior + #05W-style grand rosewood upturned-scroll offering table
        addGuanyinInteriorPhotoRebuild(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders, extraDisposeFns);
      } else if (entity.id === "#05") {
        // #05 地藏殿: solemn, refined walnut-and-gold sanctuary interior matching #05W 大文殊殿 with sculpted pure-gold Dizang Bodhisattva
        addGrandBodhisattvaSanctuaryInterior(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders, "#05", extraDisposeFns);
      } else if (entity.id === "#05W") {
        // #05W 大文殊殿: solemn, museum-grade sanctuary interior (coffered walnut ceiling, gilded octagonal caisson, carved flame mandorla, lotus Sumeru throne, full furnishings & warm lights)
        addGrandBodhisattvaSanctuaryInterior(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders, "#05W", extraDisposeFns);
      } else if (isPuxian09) {
        // #09 普贤殿: solemn, museum-grade walnut-and-gold sanctuary matching #05W 大文殊殿!
        addGrandBodhisattvaSanctuaryInterior(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders, "#09", extraDisposeFns);
      } else if (isSolemnSide) {
        // #06,#07,#08,#12,#14,#15: museum-grade solemn walnut/gold sanctuaries matching #05W 大文殊殿 & #04 观音殿!
        addSolemnSideHallSanctuaryInterior(
          eGroup, geometries, bw, bd, stH, wallH, doorW, doorH,
          mats, entity.anchor, entity.rotYDeg, colliders, entity.id, extraDisposeFns,
        );
      } else if (entity.id === "#28M") {
        // Serene grand Chan sanctuary matching #05W 大文殊殿 craftsmanship & quiet woodland retreat atmosphere
        addMeditationHall28MInterior(
          eGroup, geometries, bw, bd, stH, wallH, doorW, doorH,
          mats, entity.anchor, entity.rotYDeg, colliders, extraDisposeFns,
        );
        const rowZ = [-4.0, -1.2, 1.6, 4.4];
        const rowX = [-11, -7.5, -4, 4, 7.5, 11];
        const cPos: Array<[number, number]> = [];
        for (const rz of rowZ) for (const rx of rowX) cPos.push([rx, rz]);
        addPrayerCushions(eGroup, geometries, cPos, stH + 0.072, mats, "sit", "静修蒲团");
      } else {
        addPrayerCushions(eGroup, geometries, [[-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24]], stH, mats);
      }

      if (!isGuanyin04 && !isSolemnSide && !isHall28M) {
        if (isTwoStorySutra) {
          // #19 藏经阁: symmetric nave columns (`金柱`) extending ALL the way into the 1F lotus coffered ceiling (no floating stub!)
          const ceil1FY = stH + wallH + 1.55 + 0.48 - 0.46; // exact underside of 2F slab (floor2Y - slabThick = 12.77m)
          const colRadius19 = 0.3;
          const plinthH19 = 0.3;
          const colH19 = Math.max(1.2, ceil1FY - stH - plinthH19);
          const colGeo19 = createEntasisColumnGeometry(colRadius19, colH19, 0.9, 12);
          const plinthGeo19 = createStoneZhuchuPlinthGeometry(colRadius19, plinthH19);
          geometries.push(colGeo19, plinthGeo19);
          for (const [idx, [lx, lz]] of ([[-7.55, -2.4], [7.55, -2.4]] as Array<[number, number]>).entries()) {
            const pl = new THREE.Mesh(plinthGeo19, mats.whiteMarble);
            pl.position.set(lx, stH, lz);
            const co = new THREE.Mesh(colGeo19, mats.cinnabarWood);
            co.position.set(lx, stH + plinthH19, lz);
            co.receiveShadow = true;
            eGroup.add(pl, co);
            // Gilded bronze capital collar & carved bracket haunches (`柱头雀替`) tying cleanly into the 1F ceiling beam!
            addBox(eGroup, geometries, 0.78, 0.14, 0.78, lx, ceil1FY - 0.12, lz, mats.gildedBronze);
            addBox(eGroup, geometries, 1.38, 0.24, 0.28, lx, ceil1FY - 0.30, lz, mats.gildedBronze);
            const cr = colRadius19 * 1.28;
            colliders.push(
              localBoxToWorldCollider(`COL_ICOL_#19_${idx}`, entity.anchor, entity.rotYDeg, lx - cr, lx + cr, lz - cr, lz + cr, stH, ceil1FY, "pillar"),
            );
          }
          // Overhead horizontal vermilion tie-beam flush beneath the 1F coffered ceiling spanning west of the stairwell!
          const beamMinX19 = -bw * 0.5 + 0.4;
          const beamMaxX19 = 7.95;
          addBox(eGroup, geometries, beamMaxX19 - beamMinX19, 0.32, 0.36, (beamMinX19 + beamMaxX19) * 0.5, ceil1FY - 0.18, -2.4, mats.cinnabarWood);
          addBox(eGroup, geometries, beamMaxX19 - beamMinX19, 0.05, 0.40, (beamMinX19 + beamMaxX19) * 0.5, ceil1FY - 0.36, -2.4, mats.gildedBronze);
        } else if (bw >= 18 && !isDizang05 && !isWenshu05W && !isPuxian09) {
          addInteriorColumnsAndBeams(
            eGroup, geometries,
            [[-bw * 0.28, -bd * 0.12], [bw * 0.28, -bd * 0.12]],
            bw, stH, wallH, 0.26, mats, entity.anchor, entity.rotYDeg, entity.id, colliders,
          );
        }
        if (!isTwoStorySutra) {
          addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats, {
            withCaisson: entity.id === "#18",
            doubleEave,
          });
        }
      }

      if (deitySpec.hasOffering) {
        const tableLocalZ =
          isGuanyin04 || isWenshu05W || isDizang05 || isPuxian09 || isHall28M
            ? -bd * 0.24 + 2.65
            : bd * 0.08;
        const tableWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH, tableLocalZ);
        const standWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH, bd * 0.24);
        offeringStations.push({
          id: `STATION_${entity.id}`,
          hallId: entity.id,
          hallName: deitySpec.plaque,
          kind: entity.id === "#19" ? "sutra" : "altar",
          standPos: standWorld,
          targetPos: tableWorld,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: isGuanyin04 || isWenshu05W || isDizang05 || isPuxian09 || isHall28M ? 6.5 : 4.5,
        });
      }

      if (!isGuanyin04 && !isDizang05 && !isWenshu05W && !isTwoStorySutra) {
        addEntasisPeristyle(
          eGroup, geometries, bw + 0.9, bd + 0.9, wallH, stH, mats, 0.25, true, false,
          { idPrefix: entity.id, anchor: entity.anchor, rotYDeg: entity.rotYDeg, colliders },
          doorW * 0.5 + 1.6,
          0,
          { baySpacingX: 7.8 },
        );
        if (bw >= 18) addEaveDougong(eGroup, geometries, bw, bd, stH + wallH - 0.16, mats, doubleEave ? "double-ang" : "single-tie", 0.8, extraDisposeFns);
        addExteriorStoneDadoAndFrieze(eGroup, geometries, bw, bd, stH, wallH, mats, { wallThick: 0.56, dadoH: 0.56, friezeH: 0.44, skipFrieze: bw >= 18 });
        if (entity.id !== "#07" && entity.id !== "#18") {
          addPillarCouplets(eGroup, geometries, entity.id, doorW * 0.5 + 0.82, stH + 0.85, Math.min(3.5, Math.max(2.6, doorH * 0.76)), bd * 0.5 + 0.36, mats);
        }
        if (entity.id !== "#18") {
          const plaqueH = Math.min(1.05, Math.max(0.68, wallH * 0.18));
          const plaqueY = Math.min(stH + wallH - 1.2, stH + doorH + 0.62);
          addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, Math.min(4.6, doorW + 0.6), plaqueH, 0, plaqueY, bd * 0.5 + 0.46, 0, mats);
        }
      }

      // Authentic per-hall architectural silhouettes & structural attachments!
      if (isGuanyin04) {
        // #04 观音殿: PHOTO-FAITHFUL TRIPLE-TIER GOLDEN GLAZED XIESHAN ROOF (`三重檐琉璃金瓦歇山顶`)
        // + polychrome blue/red/white architraves + dark maroon colonnade + front red gable portico + vermilion RTL plaque + bronze roofed incense burner
        const colOutX = bw * 0.5 + 1.0;
        const colOutZ = bd * 0.5 + 1.0;
        const colGeo04 = createEntasisColumnGeometry(0.28, wallH - 0.08, 0.92, 12);
        geometries.push(colGeo04);
        // Pale-grey carved granite lower dado panels along recessed walls (skipping true 6-panel doorway!)
        const segW04 = (bw - doorW) * 0.5 - 0.12;
        const cm04 = getCarvedDoorMats();
        const addMatchingRedLatticeWindow = (wx: number, sillY: number, ww: number, wh: number, cols = 3) => {
          // Centered strictly on wall center (bd*0.5) so BOTH exterior (+0.24) AND interior (-0.24) faces have generous >= 5cm Z-clearance!
          const wz = bd * 0.5;
          const wainH = 0.72;
          const latH = Math.max(1.2, wh - wainH - 0.24);
          const fD = 0.70;
          // Luminous backlit translucent carved diamond-flower lattice (`三交六椀菱花透光窗`) matching the 6-panel door
          addBox(eGroup, geometries, ww - 0.2, latH, 0.58, wx, sillY + wainH + 0.1 + latH * 0.5, wz, cm04.windowLatticeMat);
          // Lower carved vermilion & gilded `团寿` wainscot panel right above the granite dado
          addBox(eGroup, geometries, ww - 0.2, wainH, 0.60, wx, sillY + wainH * 0.5 + 0.04, wz, cm04.wainscotMat);
          // Vermilion outer jambs, header, waist rail & intermediate mullions standing cleanly proud of pane on BOTH sides
          addBox(eGroup, geometries, 0.14, wh, fD, wx - ww * 0.5 + 0.07, sillY + wh * 0.5, wz, cm04.frameMat);
          addBox(eGroup, geometries, 0.14, wh, fD, wx + ww * 0.5 - 0.07, sillY + wh * 0.5, wz, cm04.frameMat);
          addBox(eGroup, geometries, ww + 0.16, 0.18, fD + 0.06, wx, sillY + wh - 0.08, wz, cm04.frameMat);
          addBox(eGroup, geometries, ww + 0.06, 0.11, fD + 0.04, wx, sillY + wainH + 0.06, wz, cm04.frameMat);
          addBox(eGroup, geometries, ww + 0.24, 0.14, fD + 0.12, wx, sillY + 0.04, wz, mats.whiteMarble);
          // Slim gilded waist bead matching the door's `绦环板` gold strip
          addBox(eGroup, geometries, ww - 0.16, 0.03, fD + 0.08, wx, sillY + wainH + 0.06, wz, mats.gildedBronze);
          const innerW = ww - 0.28;
          for (let c = 1; c < cols; c++) {
            addBox(eGroup, geometries, 0.08, latH + wainH + 0.12, fD + 0.02, wx - innerW * 0.5 + (innerW * c) / cols, sillY + (latH + wainH + 0.12) * 0.5, wz, cm04.frameMat);
          }
          addBox(eGroup, geometries, innerW, 0.06, fD + 0.01, wx, sillY + wainH + 0.1 + latH * 0.5, wz, cm04.frameMat);
        };
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, segW04, 1.38, 0.56, side * (doorW * 0.5 + segW04 * 0.5 + 0.06), stH + 0.69, bd * 0.5 + 0.05, mats.graniteFlagstone);
          // Matching carved vermilion `三交六椀菱花` lattice windows centered cleanly in BOTH flanking front bays (no fake static door panels beside the true 6-panel doorway!)
          addMatchingRedLatticeWindow(side * 6.35, stH + 1.38, 3.4, 4.18, 3);
          addMatchingRedLatticeWindow(side * 11.7, stH + 1.38, 3.1, 4.18, 3);
          // Carved panel inset bars along outer front dado
          for (let k = 0; k < 2; k++) {
            const px = side * (6.35 + k * 5.35);
            addBox(eGroup, geometries, 3.0, 0.88, 0.1, px, stH + 0.72, bd * 0.5 + 0.34, mats.stoneRailing);
          }
          // Dark maroon-red porch colonnade front & rear rows
          for (const px of [-14.2, -9.2, -3.5, 3.5, 9.2, 14.2]) {
            const col = new THREE.Mesh(colGeo04, mats.cinnabarWood);
            col.position.set(px, stH, side * colOutZ);
            eGroup.add(col);
            addBox(eGroup, geometries, 0.72, 0.24, 0.72, px, stH + 0.12, side * colOutZ, mats.graniteFlagstone);
          }
          // East / West flank porch columns
          for (const pz of [-5.8, -1.9, 1.9, 5.8]) {
            const col = new THREE.Mesh(colGeo04, mats.cinnabarWood);
            col.position.set(side * colOutX, stH, pz);
            eGroup.add(col);
            addBox(eGroup, geometries, 0.72, 0.24, 0.72, side * colOutX, stH + 0.12, pz, mats.graniteFlagstone);
          }
          // Continuous side stone dado along East/West walls
          addBox(eGroup, geometries, 0.56, 1.38, bd, side * (bw * 0.5 + 0.05), stH + 0.69, 0, mats.graniteFlagstone);
        }
        // North rear stone dado
        addBox(eGroup, geometries, bw, 1.38, 0.56, 0, stH + 0.69, -bd * 0.5 - 0.05, mats.graniteFlagstone);

        // TIER 1: Vivid blue/red/white polychrome architrave + dougong ring + broad wrapping golden glazed skirt eave
        const tier1EaveY = stH + wallH;
        buildFourSidedDougongRing(eGroup, geometries, bw + 1.85, bd + 1.85, tier1EaveY - 0.12, mats, {
          style: "double-ang",
          scale: 0.86,
          stepM: 2.8,
          includeArchitrave: true,
          architraveMat: mats.polychromeArchitrave,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        const tier1WaistTop = tier1EaveY + 1.92;
        const skirt1 = createSolidCurvedDoubleEaveSkirt({
          inRx: bw * 0.41,
          inRz: bd * 0.4,
          lowRx: bw * 0.5 + 2.5,
          lowRz: bd * 0.5 + 2.4,
          lowEaveY: tier1EaveY,
          waistTopY: tier1WaistTop,
          thicknessM: 0.54,
          juzheSag: 0.36,
          lowerFeiyanLift: 1.05,
        });
        mountRoofPack(eGroup, geometries, skirt1, mats.goldRoofImperial, mats.cinnabarWood, mats.goldRoofImperial, mats.gildedBronze, undefined, occluders);

        // TIER 2: Retracted middle gallery + polychrome frieze + dougong ring + middle golden glazed skirt
        const w2W = bw * 0.78;
        const w2D = bd * 0.74;
        const w2H = 1.68;
        const tier2EaveY = tier1WaistTop + w2H * 0.76;
        addBox(eGroup, geometries, w2W, w2H, w2D, 0, tier1WaistTop + w2H * 0.36, 0, mats.polychromeArchitrave, false, true, occluders);
        buildFourSidedDougongRing(eGroup, geometries, w2W, w2D, tier2EaveY - 0.1, mats, {
          style: "double-ang",
          scale: 0.78,
          stepM: 2.7,
          includeArchitrave: true,
          architraveMat: mats.polychromeArchitrave,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        const tier2WaistTop = tier2EaveY + 1.65;
        const skirt2 = createSolidCurvedDoubleEaveSkirt({
          inRx: w2W * 0.39,
          inRz: w2D * 0.38,
          lowRx: w2W * 0.5 + 2.15,
          lowRz: w2D * 0.5 + 2.05,
          lowEaveY: tier2EaveY,
          waistTopY: tier2WaistTop,
          thicknessM: 0.48,
          juzheSag: 0.34,
          lowerFeiyanLift: 0.92,
        });
        mountRoofPack(eGroup, geometries, skirt2, mats.goldRoofImperial, mats.cinnabarWood, mats.goldRoofImperial, mats.gildedBronze, undefined, occluders);

        // TIER 3: Upper retracted gallery + polychrome frieze + dougong ring + crowning golden glazed xieshan roof!
        const w3W = bw * 0.58;
        const w3D = bd * 0.55;
        const w3H = 1.56;
        const tier3EaveY = tier2WaistTop + w3H * 0.74;
        addBox(eGroup, geometries, w3W, w3H, w3D, 0, tier2WaistTop + w3H * 0.36, 0, mats.polychromeArchitrave, false, true, occluders);
        buildFourSidedDougongRing(eGroup, geometries, w3W, w3D, tier3EaveY - 0.1, mats, {
          style: "double-ang",
          scale: 0.72,
          stepM: 2.6,
          includeArchitrave: true,
          architraveMat: mats.polychromeArchitrave,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        const crownRoof = createSolidCurvedXieshanRoof({
          style: "xieshan",
          spanWidth: w3W + 3.9,
          spanDepth: w3D + 3.7,
          eaveY: tier3EaveY,
          ridgeY: tier3EaveY + 3.35,
          thicknessM: 0.46,
          feiyanLift: 0.95,
          juzheSag: 0.35,
          tilePitchMeters: 0.56,
          withChiwen: true,
          chiwenScale: 1.35,
        });
        mountRoofPack(eGroup, geometries, crownRoof, mats.goldRoofImperial, mats.cinnabarWood, mats.goldRoofImperial, mats.gildedBronze, mats.redLacquerLion, occluders);

        // Central front projecting red-gable portico (`歇山山花抱厦`) with cobalt-blue trefoil pendant
        addFrontRedGablePortico(eGroup, geometries, 0, tier1EaveY + 0.08, bd * 0.5 + 1.48, 12.6, 2.9, 2.25, mats);

        // Vermilion-red gold-bordered RTL plaque `殿 音 觀` suspended cleanly beneath the portico eave
        // + polychrome horizontal transom frieze bridging tall 5.6m entrance door up to plaque
        addBox(eGroup, geometries, bw * 0.86, 1.35, 0.34, 0, stH + doorH + 0.88, bd * 0.5 + 0.34, mats.polychromeArchitrave);
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 4.6, 1.32, 0, tier1EaveY - 1.48, bd * 0.5 + 1.46, 0, mats, 0.06);
        // Couple vertical couplets mounted cleanly on the outer porch flanking columns (unobstructed!)
        addPillarCouplets(eGroup, geometries, "#04", 3.5, stH + 1.05, 4.2, colOutZ + 0.34, mats);

        // Grand rectangular bronze courtyard incense burner placed generously far in front of steps (7.2m forecourt clearance!)
        const riserCount04 = Math.max(3, Math.round(stH / 0.16));
        const stairRun04 = Math.min(2.0, riserCount04 * 0.3);
        const burnerZ = stD * 0.5 + stairRun04 + 7.2;
        addBronzeRoofedIncenseBurner(eGroup, geometries, 0, 0, burnerZ, mats);
        colliders.push(
          localBoxToWorldCollider("COL_#04_BURNER", entity.anchor, entity.rotYDeg, -2.2, 2.2, burnerZ - 1.15, burnerZ + 1.15, 0, 3.8, "prop"),
        );
        const stand04 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, burnerZ + 2.2);
        const target04 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 1.2, burnerZ);
        offeringStations.push({
          id: "STATION_#04_BURNER",
          hallId: "#04",
          hallName: "观音殿前大香炉",
          kind: "summit-censer",
          standPos: stand04,
          targetPos: target04,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      } else if (isDizang05) {
        // #05 地藏殿: PHOTO-FAITHFUL GOLDEN-YELLOW DOUBLE-EAVE SLATE-GREY XIESHAN HALL (`地藏禅寺` reference photo!)
        const colGeo05 = createEntasisColumnGeometry(0.27, wallH - 0.08, 0.92, 12);
        geometries.push(colGeo05);

        // Tall slender bright vermilion-red facade pilasters/columns across golden-yellow front & sides
        for (const px of [-15.8, -10.2, -3.9, 3.9, 10.2, 15.8]) {
          for (const zSide of [-1, 1] as const) {
            const c = new THREE.Mesh(colGeo05, mats.redLacquerLion);
            c.position.set(px, stH, zSide * (bd * 0.5 + 0.28));
            eGroup.add(c);
          }
        }
        // Bright vermilion continuous eave lintel band hugging facade top
        addBox(eGroup, geometries, bw + 0.72, 0.42, 0.58, 0, stH + wallH - 0.22, bd * 0.5 + 0.26, mats.redLacquerLion);
        addBox(eGroup, geometries, bw + 0.72, 0.42, 0.58, 0, stH + wallH - 0.22, -bd * 0.5 - 0.26, mats.redLacquerLion);

        // Central segmental arched white-marble portal framing true 6-panel DOOR_#05_S (clean tympanum lattice, well clear of lower plaque!)
        const cm05 = getCarvedDoorMats();
        const cArchGeo = new THREE.TorusGeometry(doorW * 0.5 + 0.12, 0.22, 10, 28, Math.PI);
        const cTympGeo = new THREE.CircleGeometry(doorW * 0.5 + 0.08, 28, 0, Math.PI);
        geometries.push(cArchGeo, cTympGeo);
        const cArch = new THREE.Mesh(cArchGeo, mats.whiteMarble);
        cArch.scale.set(1, 0.48, 1);
        cArch.position.set(0, stH + doorH - 0.04, bd * 0.5 + 0.34);
        const cTymp = new THREE.Mesh(cTympGeo, cm05.windowLatticeMat);
        cTymp.scale.set(1, 0.48, 1);
        cTymp.position.set(0, stH + doorH - 0.04, bd * 0.5 + 0.30);
        eGroup.add(cArch, cTymp);
        // Vermilion horizontal transom beam tying the 6-panel door cleanly into the segmental marble arch
        addBox(eGroup, geometries, doorW + 0.44, 0.18, 0.38, 0, stH + doorH + 0.02, bd * 0.5 + 0.30, cm05.frameMat);
        addBox(eGroup, geometries, doorW + 0.24, 0.035, 0.42, 0, stH + doorH + 0.02, bd * 0.5 + 0.31, mats.gildedBronze);
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.4, doorH, 0.36, side * (doorW * 0.5 + 0.18), stH + doorH * 0.5, bd * 0.5 + 0.30, mats.whiteMarble);
        }

        // Twin matching carved vermilion arched side windows + outer matching circular `三交六椀菱花` medallion windows
        const sArchW = 2.8;
        const sArchBaseY = stH + 3.85;
        const sArchR = sArchW * 0.5;
        const sArchGeo = new THREE.TorusGeometry(sArchR, 0.16, 8, 22, Math.PI);
        const sRecessGeo = new THREE.CircleGeometry(sArchR - 0.04, 22, 0, Math.PI);
        const rOuterGeo = new THREE.TorusGeometry(1.04, 0.13, 10, 28);
        const rFrameGeo = new THREE.TorusGeometry(0.91, 0.07, 8, 28);
        const rGoldGeo = new THREE.TorusGeometry(0.84, 0.025, 6, 28);
        const rDiscGeo = new THREE.CircleGeometry(0.86, 24);
        geometries.push(sArchGeo, sRecessGeo, rOuterGeo, rFrameGeo, rGoldGeo, rDiscGeo);
        for (const side of [-1, 1] as const) {
          const ax = side * 7.05;
          const wz = bd * 0.5 + 0.30;
          // Lower carved vermilion & gilded `团寿` wainscot skirt + upper backlit translucent diamond-flower lattice bay
          const wainH05 = 1.08;
          const latH05 = sArchBaseY - (stH + wainH05);
          addBox(eGroup, geometries, sArchW - 0.24, wainH05, 0.18, ax, stH + wainH05 * 0.5, wz, cm05.wainscotMat);
          addBox(eGroup, geometries, sArchW - 0.24, latH05, 0.14, ax, stH + wainH05 + latH05 * 0.5, wz, cm05.windowLatticeMat);
          // Vermilion mullions dividing each side window cleanly into 3 matching slender panes
          for (const fx of [-sArchW / 6, sArchW / 6]) {
            addBox(eGroup, geometries, 0.08, sArchBaseY - stH, 0.26, ax + fx, stH + (sArchBaseY - stH) * 0.5, wz + 0.02, cm05.frameMat);
          }
          addBox(eGroup, geometries, sArchW, 0.11, 0.28, ax, stH + wainH05, wz + 0.02, cm05.frameMat);
          addBox(eGroup, geometries, sArchW - 0.1, 0.03, 0.30, ax, stH + wainH05, wz + 0.03, mats.gildedBronze);
          addBox(eGroup, geometries, sArchW, 0.12, 0.28, ax, sArchBaseY, wz + 0.02, cm05.frameMat);
          // White-marble arched surround + backlit translucent diamond-flower lattice fanlight
          const aFrame = new THREE.Mesh(sArchGeo, mats.whiteMarble);
          aFrame.position.set(ax, sArchBaseY, bd * 0.5 + 0.34);
          const aRec = new THREE.Mesh(sRecessGeo, cm05.windowLatticeMat);
          aRec.position.set(ax, sArchBaseY, bd * 0.5 + 0.31);
          eGroup.add(aFrame, aRec);
          addBox(eGroup, geometries, 0.26, sArchBaseY - stH, 0.32, ax - sArchR, stH + (sArchBaseY - stH) * 0.5, bd * 0.5 + 0.34, mats.whiteMarble);
          addBox(eGroup, geometries, 0.26, sArchBaseY - stH, 0.32, ax + sArchR, stH + (sArchBaseY - stH) * 0.5, bd * 0.5 + 0.34, mats.whiteMarble);

          // Twin matching backlit circular `三交六椀菱花` medallion windows on outer wing bays
          const rx = side * 13.0;
          const ry = stH + 3.45;
          const rDisc = new THREE.Mesh(rDiscGeo, cm05.windowLatticeMat);
          rDisc.position.set(rx, ry, bd * 0.5 + 0.30);
          const rOuter = new THREE.Mesh(rOuterGeo, mats.whiteMarble);
          rOuter.position.set(rx, ry, bd * 0.5 + 0.34);
          const rFrame = new THREE.Mesh(rFrameGeo, cm05.frameMat);
          rFrame.position.set(rx, ry, bd * 0.5 + 0.36);
          const rGold = new THREE.Mesh(rGoldGeo, mats.gildedBronze);
          rGold.position.set(rx, ry, bd * 0.5 + 0.37);
          eGroup.add(rDisc, rOuter, rFrame, rGold);
          addBox(eGroup, geometries, 0.06, 1.72, 0.14, rx, ry, bd * 0.5 + 0.33, cm05.frameMat);
          addBox(eGroup, geometries, 1.72, 0.06, 0.14, rx, ry, bd * 0.5 + 0.33, cm05.frameMat);
        }

        // Vertical flanking couplets mounted cleanly on the two center vermilion columns
        addPillarCouplets(eGroup, geometries, "#05", 3.9, stH + 0.95, 3.65, bd * 0.5 + 0.62, mats);

        // Lower carved pale marble relief plaque `殿 藏 地` centered above arched doorway
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 4.4, 1.38, 0, stH + wallH - 1.25, bd * 0.5 + 0.44, 0, mats, 0.04);

        // Dark slate-grey DOUBLE-EAVE curved xieshan roof (`重檐黑灰小青瓦歇山顶`) with crimson soffits & blue-grey lattice waist!
        const dEave1Y = stH + wallH;
        const dWaist1Top = dEave1Y + 1.65;
        const dSkirt = createSolidCurvedDoubleEaveSkirt({
          inRx: bw * 0.43,
          inRz: bd * 0.42,
          lowRx: bw * 0.5 + 2.25,
          lowRz: bd * 0.5 + 2.15,
          lowEaveY: dEave1Y,
          waistTopY: dWaist1Top,
          thicknessM: 0.52,
          juzheSag: 0.36,
          lowerFeiyanLift: 1.45,
        });
        mountRoofPack(eGroup, geometries, dSkirt, mats.greyRoofTile, mats.cinnabarWood, mats.greyRoofTile, mats.darkTimber, undefined, occluders);

        // Retracted upper clerestory gallery: crimson frame + blue-grey openwork lattice panels (`朱红框蓝灰花格`)
        const uw = bw * 0.8;
        const ud = bd * 0.74;
        const uh = 2.35;
        const uBotY = dWaist1Top - 0.12;
        const uMidY = uBotY + uh * 0.5;
        addBox(eGroup, geometries, uw, uh, ud, 0, uMidY, 0, mats.dizangClerestoryLattice, false, true, occluders);
        // Bright vermilion vertical pilasters & horizontal framing beams around upper lattice gallery
        for (const ux of [-uw * 0.5, -uw * 0.25, -2.55, 2.55, uw * 0.25, uw * 0.5]) {
          addBox(eGroup, geometries, 0.3, uh + 0.1, 0.32, ux, uMidY, ud * 0.5 + 0.08, mats.redLacquerLion);
          addBox(eGroup, geometries, 0.3, uh + 0.1, 0.32, ux, uMidY, -ud * 0.5 - 0.08, mats.redLacquerLion);
        }
        addBox(eGroup, geometries, uw + 0.4, 0.32, ud + 0.36, 0, uBotY + uh, 0, mats.redLacquerLion);
        addBox(eGroup, geometries, uw + 0.4, 0.28, ud + 0.36, 0, uBotY, 0, mats.redLacquerLion);

        // Upper black-lacquer gold-calligraphy plaque `殿 藏 地` centered on lattice clerestory!
        addBox(eGroup, geometries, 4.9, 1.56, 0.22, 0, uMidY + 0.08, ud * 0.5 + 0.22, mats.darkTimber);
        const upPlaqueGeo = new THREE.PlaneGeometry(4.56, 1.32);
        geometries.push(upPlaqueGeo);
        const upPlaque = new THREE.Mesh(upPlaqueGeo, mats.dizangUpperBlackPlaque);
        upPlaque.position.set(0, uMidY + 0.08, ud * 0.5 + 0.34);
        eGroup.add(upPlaque);

        // Upper crowning curved slate-grey xieshan roof w/ dramatic upturned flying eaves
        const dUpper = createSolidCurvedXieshanRoof({
          style: "xieshan",
          spanWidth: uw + 4.4,
          spanDepth: ud + 4.2,
          eaveY: uBotY + uh + 0.05,
          ridgeY: uBotY + uh + 3.45,
          thicknessM: 0.5,
          feiyanLift: 1.58,
          juzheSag: 0.36,
          tilePitchMeters: 0.54,
          withChiwen: true,
          chiwenScale: 1.45,
        });
        mountRoofPack(eGroup, geometries, dUpper, mats.greyRoofTile, mats.cinnabarWood, mats.greyRoofTile, mats.darkTimber, mats.redLacquerLion, occluders);

        // Front terrace white-marble carved stone balustrade (skipping center stair opening!) + 6 carved dragon-pillar lanterns
        const riserCount05 = Math.max(3, Math.round(stH / 0.16));
        const stairRun05 = Math.min(2.0, riserCount05 * 0.3);
        const stairW05 = doorW + 0.8;
        for (const side of [-1, 1] as const) {
          const xInner = side * (stairW05 * 0.5 + 0.55);
          const xOuter = side * (stW * 0.5 - 0.1);
          buildCarvedStoneBalustradeRun(
            eGroup, geometries,
            Math.min(xInner, xOuter), stD * 0.5 - 0.32,
            Math.max(xInner, xOuter), stD * 0.5 - 0.32,
            stH, mats, 1.05, 2.8,
          );
          for (const lx of [5.05, stW * 0.28, stW * 0.45]) {
            addCarvedLanternPillar(eGroup, geometries, side * lx, stH, stD * 0.5 - 0.32, mats);
          }
        }

        // Unified Tianwang-style bronze roofed courtyard incense burner (7.2m forecourt clearance!)
        const burnerZ05 = stD * 0.5 + stairRun05 + 7.2;
        addBronzeRoofedIncenseBurner(eGroup, geometries, 0, 0, burnerZ05, mats);
        colliders.push(
          localBoxToWorldCollider("COL_#05_BURNER", entity.anchor, entity.rotYDeg, -2.2, 2.2, burnerZ05 - 1.15, burnerZ05 + 1.15, 0, 3.8, "prop"),
        );
        const stand05 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, burnerZ05 + 2.2);
        const target05 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 1.2, burnerZ05);
        offeringStations.push({
          id: "STATION_#05_BURNER",
          hallId: "#05",
          hallName: "地藏殿前大香炉",
          kind: "summit-censer",
          standPos: stand05,
          targetPos: target05,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      } else if (isWenshu05W) {
        // #05W 大文殊殿: PHOTO-FAITHFUL WUTAI-STYLE DOUBLE-EAVE GREY-TILE XIESHAN HALL (`大文殊殿` reference photo!)
        const colGeoW = createEntasisColumnGeometry(0.3, wallH - 0.08, 0.92, 12);
        geometries.push(colGeoW);

        // Tall dark-black lacquer front colonnade columns + vermilion carved lattice screen bays
        for (const px of [-15.2, -9.8, -3.9, 3.9, 9.8, 15.2]) {
          const c = new THREE.Mesh(colGeoW, mats.darkTimber);
          c.position.set(px, stH, bd * 0.5 + 0.36);
          eGroup.add(c);
          addBox(eGroup, geometries, 0.72, 0.24, 0.72, px, stH + 0.12, bd * 0.5 + 0.36, mats.whiteMarble);
        }
        // Flanking tall vermilion-framed carved diamond-flower lattice screen bays (`三交六椀菱花隔扇窗门`)
        for (const side of [-1, 1] as const) {
          const bayX = side * 6.85;
          addCarvedLatticeBayScreen(eGroup, geometries, bayX, stH, bd * 0.5 + 0.28, 4.9, 5.2);
          // Outer bay carved diamond-flower lattice screen panel
          const obX = side * 12.5;
          addCarvedLatticeBayScreen(eGroup, geometries, obX, stH, bd * 0.5 + 0.28, 4.5, 5.05);
        }
        // Center open transom lattice right above open doorway matching carved vermilion diamond style
        addBox(eGroup, geometries, doorW, 1.42, 0.16, 0, stH + doorH - 0.1, bd * 0.5 + 0.28, getCarvedDoorMats().windowLatticeMat);
        addBox(eGroup, geometries, doorW + 0.28, 0.2, 0.24, 0, stH + doorH - 0.82, bd * 0.5 + 0.32, getCarvedDoorMats().frameMat);

        // Rich royal-blue & emerald Xuanzi painted architrave frieze band spanning lower eave!
        addBox(eGroup, geometries, bw + 0.9, 1.05, 0.52, 0, stH + wallH - 0.62, bd * 0.5 + 0.32, mats.polychromeArchitrave);
        addBox(eGroup, geometries, bw + 0.9, 1.05, 0.52, 0, stH + wallH - 0.62, -bd * 0.5 - 0.32, mats.polychromeArchitrave);
        addEaveDougong(eGroup, geometries, bw, bd, stH + wallH - 0.16, mats, "double-ang", 0.85, extraDisposeFns);

        // Iconic royal cobalt-blue & gold `大文殊殿` horizontal plaque centered prominently above doorway!
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 5.2, 1.72, 0, stH + wallH - 1.55, bd * 0.5 + 0.56, 0, mats, 0.05);
        // Black-lacquer vertical couplets on the two flanking center colonnade pillars
        addPillarCouplets(eGroup, geometries, "#05W", 3.9, stH + 1.0, 4.1, bd * 0.5 + 0.68, mats);

        // Twin iconic giant round glowing crimson palace lanterns (`大红灯笼`) suspended beneath lower eave!
        for (const side of [-1, 1] as const) {
          const lx = side * 6.9;
          const ly = stH + wallH - 2.35;
          const lz = bd * 0.5 + 1.85;
          const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), mats.darkTimber);
          const lanternBody = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), mats.redLacquerLion);
          lanternBody.scale.set(1.18, 0.84, 1.18);
          const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 12), mats.gildedBronze);
          const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.18, 12), mats.gildedBronze);
          const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.04, 0.62, 8), mats.gildedBronze);
          geometries.push(cord.geometry, lanternBody.geometry, topCap.geometry, botCap.geometry, tassel.geometry);
          cord.position.set(lx, ly + 1.1, lz);
          lanternBody.position.set(lx, ly, lz);
          topCap.position.set(lx, ly + 0.78, lz);
          botCap.position.set(lx, ly - 0.78, lz);
          tassel.position.set(lx, ly - 1.18, lz);
          eGroup.add(cord, lanternBody, topCap, botCap, tassel);
        }

        // Grey-tile curved DOUBLE-EAVE xieshan roof (`重檐歇山小青瓦顶`) with royal-blue/emerald clerestory!
        const wEave1Y = stH + wallH;
        const wWaist1Top = wEave1Y + 1.65;
        const wSkirt = createSolidCurvedDoubleEaveSkirt({
          inRx: bw * 0.43,
          inRz: bd * 0.42,
          lowRx: bw * 0.5 + 2.35,
          lowRz: bd * 0.5 + 2.25,
          lowEaveY: wEave1Y,
          waistTopY: wWaist1Top,
          thicknessM: 0.52,
          juzheSag: 0.36,
          lowerFeiyanLift: 1.48,
        });
        mountRoofPack(eGroup, geometries, wSkirt, mats.greyRoofTile, mats.cinnabarWood, mats.greyRoofTile, mats.darkTimber, undefined, occluders);

        // Retracted upper clerestory painted blue-green Xuanzi frieze gallery (`青绿旋子彩画上檐`)
        const uw = bw * 0.8;
        const ud = bd * 0.74;
        const uh = 2.25;
        const uBotY = wWaist1Top - 0.12;
        const uMidY = uBotY + uh * 0.5;
        addBox(eGroup, geometries, uw, uh, ud, 0, uMidY, 0, mats.polychromeArchitrave, false, true, occluders);
        addBox(eGroup, geometries, uw + 0.36, 0.32, ud + 0.36, 0, uBotY + uh, 0, mats.guanyinCobaltBlue);
        addBox(eGroup, geometries, uw + 0.36, 0.28, ud + 0.36, 0, uBotY, 0, mats.guanyinCobaltBlue);

        const wUpper = createSolidCurvedXieshanRoof({
          style: "xieshan",
          spanWidth: uw + 4.5,
          spanDepth: ud + 4.3,
          eaveY: uBotY + uh + 0.05,
          ridgeY: uBotY + uh + 3.55,
          thicknessM: 0.5,
          feiyanLift: 1.62,
          juzheSag: 0.36,
          tilePitchMeters: 0.54,
          withChiwen: true,
          chiwenScale: 1.48,
        });
        mountRoofPack(eGroup, geometries, wUpper, mats.greyRoofTile, mats.cinnabarWood, mats.greyRoofTile, mats.darkTimber, mats.gildedBronze, occluders);

        // Prominent crowning golden stupa/jewel roof finial (`金色喇嘛塔宝顶`) centered on main ridge!
        const finialBaseY = uBotY + uh + 3.72;
        addBox(eGroup, geometries, 1.55, 0.58, 1.05, 0, finialBaseY + 0.29, 0, mats.whiteMarble);
        const fTier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.65, 14), mats.gildedBronze);
        const fTier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 0.72, 14), mats.gildedBronze);
        const fSpire = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 12), mats.guanyinGoldDome);
        geometries.push(fTier1.geometry, fTier2.geometry, fSpire.geometry);
        fTier1.position.set(0, finialBaseY + 0.88, 0);
        fTier2.position.set(0, finialBaseY + 1.55, 0);
        fSpire.position.set(0, finialBaseY + 2.45, 0);
        eGroup.add(fTier1, fTier2, fSpire);

        // Front terrace carved white-marble balustrade (skipping center stair opening!) + dragon-pillar lanterns
        const stairW05W = doorW + 0.8;
        for (const side of [-1, 1] as const) {
          const xInner = side * (stairW05W * 0.5 + 0.55);
          const xOuter = side * (stW * 0.5 - 0.1);
          buildCarvedStoneBalustradeRun(
            eGroup, geometries,
            Math.min(xInner, xOuter), stD * 0.5 - 0.32,
            Math.max(xInner, xOuter), stD * 0.5 - 0.32,
            stH, mats, 1.05, 2.8,
          );
          for (const lx of [stairW05W * 0.5 + 0.72, stW * 0.28, stW * 0.45]) {
            addCarvedLanternPillar(eGroup, geometries, side * lx, stH, stD * 0.5 - 0.32, mats);
          }
        }

        // Unified Tianwang-style bronze roofed courtyard incense burner (generous 7.2m forecourt clearance!)
        const riserCount05W = Math.max(3, Math.round(stH / 0.16));
        const stairRun05W = Math.min(2.0, riserCount05W * 0.3);
        const burnerZ05W = stD * 0.5 + stairRun05W + 7.2;
        addBronzeRoofedIncenseBurner(eGroup, geometries, 0, 0, burnerZ05W, mats);
        colliders.push(
          localBoxToWorldCollider("COL_#05W_BURNER", entity.anchor, entity.rotYDeg, -2.2, 2.2, burnerZ05W - 1.15, burnerZ05W + 1.15, 0, 3.8, "prop"),
        );
        const stand05W = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, burnerZ05W + 2.2);
        const target05W = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 1.2, burnerZ05W);
        offeringStations.push({
          id: "STATION_#05W_BURNER",
          hallId: "#05W",
          hallName: "大文殊殿前大香炉",
          kind: "summit-censer",
          standPos: stand05W,
          targetPos: target05W,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      } else if (isTwoStorySutra) {
        // #19 藏经阁: PHOTO-FAITHFUL MINNAN TWO-STORY SUTRA PAVILION
        // Pale-cream square stone veranda columns + red-brick walls w/ stone dado & round wood windows
        // + hanging red lanterns + warm orange-gold glazed lower skirt w/ polychrome dragon frieze
        // + cantilevered vermilion balcony w/ slatted balustrade + vermilion 2nd floor w/ royal-blue/gold plaque & couplets
        // + warm orange-gold upper xieshan roof!
        const colOutX = bw * 0.5 + 1.2;
        const colOutZ = bd * 0.5 + 1.2;
        // 1) Pale cream lower stone dado across front/side ground-floor walls (skipping central doorway!)
        const segW19 = (bw - doorW) * 0.5 - 0.12;
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, segW19, 1.9, 0.62, side * (doorW * 0.5 + segW19 * 0.5 + 0.06), stH + 0.95, bd * 0.5 + 0.06, mats.guanyinCreamFloor);
          addBox(eGroup, geometries, 0.62, 1.9, bd, side * (bw * 0.5 + 0.06), stH + 0.95, 0, mats.guanyinCreamFloor);
          // Tall dark-redwood paneled side bays flanking central doorway + circular wood lattice round windows
          addBox(eGroup, geometries, 7.6, 5.2, 0.18, side * (doorW * 0.5 + 4.1), stH + 4.5, bd * 0.5 + 0.3, mats.darkTimber);
          addCircularGridWindow(eGroup, geometries, side * (doorW * 0.5 + 5.6), stH + 4.7, bd * 0.5 + 0.42, 1.18, 0, mats);
          // Dark-redwood outer door stiles & hanging red silk palace lanterns framing the widened 9.6m doorway
          for (const lx of [5.6, 10.6, 15.6]) {
            const lanX = side * lx;
            const lanZ = bd * 0.5 + 0.95;
            addBox(eGroup, geometries, 0.05, 1.15, 0.05, lanX, stH + wallH - 1.2, lanZ, mats.gildedBronze);
            const lanGeo = new THREE.SphereGeometry(0.46, 12, 10);
            lanGeo.scale(1.0, 0.78, 1.0);
            geometries.push(lanGeo);
            const lan = new THREE.Mesh(lanGeo, mats.redLacquerLion);
            lan.position.set(lanX, stH + wallH - 1.95, lanZ);
            eGroup.add(lan);
            addBox(eGroup, geometries, 0.22, 0.14, 0.22, lanX, stH + wallH - 2.34, lanZ, mats.gildedBronze);
          }
          // Cream square granite veranda colonnade (`花岗岩方柱`) with stone plinth bases
          // Front facade keeps only the two outer side columns for an unobstructed entrance view
          const frontCols = side > 0 ? [-18.4, 18.4] : [-18.4, -12.6, -7.2, -2.9, 2.9, 7.2, 12.6, 18.4];
          for (const px of frontCols) {
            addBox(eGroup, geometries, 0.76, 0.34, 0.76, px, stH + 0.17, side * colOutZ, mats.stairTread);
            addBox(eGroup, geometries, 0.52, wallH - 0.5, 0.52, px, stH + 0.34 + (wallH - 0.5) * 0.5, side * colOutZ, mats.guanyinCreamFloor, true, true);
            addBox(eGroup, geometries, 0.62, 0.22, 0.62, px, stH + wallH - 0.18, side * colOutZ, mats.cinnabarWood);
            colliders.push(
              localBoxToWorldCollider(`COL_#19_VER_${side}_${px}`, entity.anchor, entity.rotYDeg, px - 0.36, px + 0.36, side * colOutZ - 0.36, side * colOutZ + 0.36, stH, stH + wallH, "pillar"),
            );
          }
          for (const pz of [-4.2, 0, 4.2]) {
            addBox(eGroup, geometries, 0.76, 0.34, 0.76, side * colOutX, stH + 0.17, pz, mats.stairTread);
            addBox(eGroup, geometries, 0.52, wallH - 0.5, 0.52, side * colOutX, stH + 0.34 + (wallH - 0.5) * 0.5, pz, mats.guanyinCreamFloor, true, true);
            colliders.push(
              localBoxToWorldCollider(`COL_#19_VERS_${side}_${pz}`, entity.anchor, entity.rotYDeg, side * colOutX - 0.36, side * colOutX + 0.36, pz - 0.36, pz + 0.36, stH, stH + wallH, "pillar"),
            );
          }
          // Small potted green bonsai planters flanking widened 9.6m doorway
          for (const bx of [6.2, 11.2, 15.8]) {
            addPottedPalmPlanter(eGroup, geometries, side * bx, stH, stD * 0.5 - 0.55, mats);
          }
        }
        // Rich crimson veranda eaves beam & corbel brackets wrapping ground floor
        addEaveDougong(eGroup, geometries, bw + 1.6, bd + 1.6, stH + wallH - 0.18, mats, "double-ang", 0.92, extraDisposeFns);

        // 2) Lower sweeping warm orange-gold glazed roof skirt + polychrome dragon cut-porcelain ridge frieze!
        const skirtTopY = stH + wallH + 1.55;
        const lowerSkirt19 = createSolidCurvedDoubleEaveSkirt({
          inRx: bw * 0.42,
          inRz: bd * 0.42,
          lowRx: bw * 0.5 + 2.5,
          lowRz: bd * 0.5 + 2.4,
          lowEaveY: stH + wallH - 0.1,
          waistTopY: skirtTopY,
          lowerFeiyanLift: 0.95,
        });
        mountRoofPack(eGroup, geometries, lowerSkirt19, mats.sutraOrangeRoofTile, mats.cinnabarWood, mats.sutraDragonCornice, mats.gildedBronze, undefined, occluders);
        // Bright polychrome dragon frieze band running along lower roof front & back
        addBox(eGroup, geometries, bw + 0.8, 0.58, 0.24, 0, stH + wallH + 0.42, bd * 0.5 + 1.72, mats.sutraDragonCornice);
        addBox(eGroup, geometries, bw + 0.8, 0.58, 0.24, 0, stH + wallH + 0.42, -(bd * 0.5 + 1.72), mats.sutraDragonCornice);

        // 3) Cantilevered 2nd-floor vermilion balcony deck + vertical-slat wooden balustrade
        //    NOW OPEN & FULLY WALKABLE WITH 3-FLIGHT RED-TIMBER SWITCHBACK STAIRCASE!
        const balW = bw * 0.88;
        const balD = bd * 0.86;
        const balHalfX = (balW + 0.7) * 0.5; // 17.07
        const balHalfZ = (balD + 0.7) * 0.5; // 7.058
        const floor2Y = skirtTopY + 0.48; // 13.23m local (15.63m world)
        const floor2H = 4.25;
        const uW = bw * 0.78; // 29.64
        const uD = bd * 0.74; // 11.544
        const uHalfX = uW * 0.5; // 14.82
        const uHalfZ = uD * 0.5; // 5.772
        const slabThick = 0.46;

        // Open stairwell cutout on East wing: X∈[8.05, 12.22], Z∈[-3.30, 5.20]
        // East edge pulled inward to X=12.22 so Flight 1 below (maxY=5.08m, >7.6m headroom!) yields a wide walkable east gallery!
        // Solid 2F slabs strictly OUTSIDE the stairwell cutout (ZERO slab slicing through stairs!)
        const addFloorSlab2F = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material) => {
          const sx = x1 - x0;
          const sz = z1 - z0;
          if (sx <= 0.02 || sz <= 0.02) return;
          addBox(eGroup, geometries, sx, slabThick, sz, (x0 + x1) * 0.5, floor2Y - slabThick * 0.5, (z0 + z1) * 0.5, mat, true, true, occluders);
        };
        const regWalk2F = (id: string, label: string, x0: number, x1: number, z0: number, z1: number, yLocal = floor2Y, kind: "interior" | "stair" = "interior") => {
          const pA = localPtToWorld(entity.anchor, entity.rotYDeg, x0, yLocal, z0);
          const pB = localPtToWorld(entity.anchor, entity.rotYDeg, x1, yLocal, z1);
          walkables.push(makeRectWalkable({
            id,
            label,
            priority: 9,
            kind,
            minX: Math.min(pA[0], pB[0]),
            maxX: Math.max(pA[0], pB[0]),
            minZ: Math.min(pA[2], pB[2]),
            maxZ: Math.max(pA[2], pB[2]),
            yFn: () => ay + yLocal,
          }));
        };

        // Main West/Center indoor slab + warm cream stone floor overlay (ZERO slab over stairwell!)
        addFloorSlab2F(-uHalfX, 8.05, -uHalfZ, uHalfZ, mats.darkTimber);
        addBox(eGroup, geometries, 8.05 + uHalfX - 0.16, 0.04, uD - 0.16, (-uHalfX + 8.05) * 0.5, floor2Y + 0.02, 0, mats.guanyinCreamFloor, false, true);
        // Crimson-and-gold woven meditation carpet runner down the center of the 2F reading hall
        addBox(eGroup, geometries, 8.4, 0.024, 5.2, -3.8, floor2Y + 0.052, 0.8, mats.redLacquerLion, false, true);
        addBox(eGroup, geometries, 8.64, 0.018, 5.44, -3.8, floor2Y + 0.046, 0.8, mats.goldRoofTile, false, true);
        // North top-of-stair arrival landing slab
        addFloorSlab2F(8.05, uHalfX, -uHalfZ, -3.30, mats.darkTimber);
        addBox(eGroup, geometries, uHalfX - 8.05 - 0.1, 0.04, -3.30 + uHalfZ - 0.1, (8.05 + uHalfX) * 0.5, floor2Y + 0.02, (-uHalfZ - 3.30) * 0.5, mats.guanyinCreamFloor, false, true);
        // South rim strip & wide walkable east gallery slab (X∈[12.22, uHalfX], 1.64m clear aisle in front of east cabinet!)
        addFloorSlab2F(8.05, uHalfX, 5.20, uHalfZ, mats.darkTimber);
        addBox(eGroup, geometries, uHalfX - 8.05 - 0.1, 0.04, uHalfZ - 5.20 - 0.08, (8.05 + uHalfX) * 0.5, floor2Y + 0.02, (5.20 + uHalfZ) * 0.5, mats.guanyinCreamFloor, false, true);
        addFloorSlab2F(12.22, uHalfX, -3.30, 5.20, mats.darkTimber);
        addBox(eGroup, geometries, uHalfX - 12.22 - 0.08, 0.04, 8.50, (12.22 + uHalfX) * 0.5, floor2Y + 0.02, 0.95, mats.guanyinCreamFloor, false, true);
        // Walkable regions for 2F indoor hall & reclaimed east scripture gallery
        regWalk2F("WALK_#19_2F_MAIN", "藏经阁二楼珍本厅", -uHalfX + 0.36, 8.05, -uHalfZ + 0.36, uHalfZ - 0.36);
        regWalk2F("WALK_#19_2F_NORTH_LAND", "藏经阁二楼梯口", 8.05, uHalfX - 0.36, -uHalfZ + 0.36, -3.30);
        regWalk2F("WALK_#19_2F_EAST_GALLERY", "藏经阁二楼东廊经架", 12.22, uHalfX - 0.36, -uHalfZ + 0.36, uHalfZ - 0.36);

        // PERIMETER-ONLY cantilevered wrap-around balcony deck (`平座斗拱` + 4 outer strips + balustrades)
        // NEVER covers the indoor 2F floor or plugs the stairwell opening!
        buildFourSidedDougongRing(eGroup, geometries, balW + 0.7 - 1.1, balD + 0.7 - 1.1, floor2Y - 0.34, mats, {
          style: "single-tie",
          scale: 0.78,
          stepM: 2.8,
          includeArchitrave: false,
          disposeFns: extraDisposeFns,
        });
        const balDeckT = 0.42;
        const balRimY = floor2Y - balDeckT * 0.5;
        // 4 outer balcony walkway strips flush with floor2Y
        const addBalStrip = (x0: number, x1: number, z0: number, z1: number) => {
          const sx = x1 - x0;
          const sz = z1 - z0;
          addBox(eGroup, geometries, sx, balDeckT, sz, (x0 + x1) * 0.5, balRimY, (z0 + z1) * 0.5, mats.darkTimber, false, true);
          addBox(eGroup, geometries, sx, 0.04, sz, (x0 + x1) * 0.5, floor2Y + 0.02, (z0 + z1) * 0.5, mats.stairTread, false, true);
        };
        addBalStrip(-balHalfX, balHalfX, uHalfZ - 0.12, balHalfZ);
        addBalStrip(-balHalfX, balHalfX, -balHalfZ, -uHalfZ + 0.12);
        addBalStrip(-balHalfX, -uHalfX + 0.12, -uHalfZ + 0.12, uHalfZ - 0.12);
        addBalStrip(uHalfX - 0.12, balHalfX, -uHalfZ + 0.12, uHalfZ - 0.12);
        // Decorative vermilion outer fascia trim
        addBox(eGroup, geometries, balHalfX * 2 + 0.2, 0.16, 0.16, 0, floor2Y - 0.04, balHalfZ + 0.04, mats.cinnabarWood);
        addBox(eGroup, geometries, balHalfX * 2 + 0.2, 0.16, 0.16, 0, floor2Y - 0.04, -balHalfZ - 0.04, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.16, 0.16, balHalfZ * 2 + 0.2, -balHalfX - 0.04, floor2Y - 0.04, 0, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.16, 0.16, balHalfZ * 2 + 0.2, balHalfX + 0.04, floor2Y - 0.04, 0, mats.cinnabarWood);

        // Shared helper for crisp vermilion baluster railings (bottom curb + mid rail + top rail + spindles + end posts)
        const addBalusterRail = (x0: number, z0: number, x1: number, z1: number, baseY: number, railH = 1.02) => {
          const len = Math.hypot(x1 - x0, z1 - z0);
          if (len < 0.2) return;
          const rotY = -Math.atan2(z1 - z0, x1 - x0);
          const rg = new THREE.Group();
          rg.position.set((x0 + x1) * 0.5, baseY, (z0 + z1) * 0.5);
          rg.rotation.y = rotY;
          eGroup.add(rg);
          addBox(rg, geometries, len, 0.1, 0.13, 0, 0.05, 0, mats.darkTimber);
          addBox(rg, geometries, len, 0.09, 0.11, 0, railH * 0.52, 0, mats.cinnabarWood);
          addBox(rg, geometries, len, 0.11, 0.15, 0, railH, 0, mats.cinnabarWood);
          const spindles = Math.max(2, Math.round(len / 0.48));
          const sGeo = new THREE.BoxGeometry(0.065, railH - 0.06, 0.065);
          geometries.push(sGeo);
          const sInst = new THREE.InstancedMesh(sGeo, mats.cinnabarWood, spindles + 1);
          const dummy = new THREE.Object3D();
          for (let i = 0; i <= spindles; i++) {
            const sx = -len * 0.5 + (i / spindles) * len;
            const isEnd = i === 0 || i === spindles;
            dummy.position.set(sx, railH * 0.5, 0);
            dummy.scale.set(isEnd ? 1.85 : 1, isEnd ? 1.12 : 1, isEnd ? 1.85 : 1);
            dummy.updateMatrix();
            sInst.setMatrixAt(i, dummy.matrix);
          }
          sInst.instanceMatrix.needsUpdate = true;
          sInst.computeBoundingSphere();
          rg.add(sInst);
        };
        const bRailX = balHalfX - 0.14;
        const bRailZ = balHalfZ - 0.14;
        addBalusterRail(-bRailX, bRailZ, bRailX, bRailZ, floor2Y, 1.05);
        addBalusterRail(bRailX, -bRailZ, -bRailX, -bRailZ, floor2Y, 1.05);
        addBalusterRail(-bRailX, -bRailZ, -bRailX, bRailZ, floor2Y, 1.05);
        addBalusterRail(bRailX, bRailZ, bRailX, -bRailZ, floor2Y, 1.05);

        // Walkable wrap-around balcony strips (south, north, west, east)
        regWalk2F("WALK_#19_2F_BAL_S", "藏经阁二楼南廊观景台", -balHalfX + 0.22, balHalfX - 0.22, uHalfZ - 0.25, balHalfZ - 0.22);
        regWalk2F("WALK_#19_2F_BAL_N", "藏经阁二楼北廊", -balHalfX + 0.22, balHalfX - 0.22, -balHalfZ + 0.22, -uHalfZ + 0.25);
        regWalk2F("WALK_#19_2F_BAL_W", "藏经阁二楼西廊", -balHalfX + 0.22, -uHalfX + 0.25, -uHalfZ, uHalfZ);
        regWalk2F("WALK_#19_2F_BAL_E", "藏经阁二楼东廊", uHalfX - 0.25, balHalfX - 0.22, -uHalfZ, uHalfZ);
        // Balcony perimeter guardrail colliders (strictly scoped to floor2Y so 1F is unaffected!)
        colliders.push(
          localBoxToWorldCollider("COL_#19_2F_BAL_RAIL_S", entity.anchor, entity.rotYDeg, -balHalfX, balHalfX, balHalfZ - 0.18, balHalfZ + 0.12, floor2Y, floor2Y + 1.25, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_BAL_RAIL_N", entity.anchor, entity.rotYDeg, -balHalfX, balHalfX, -balHalfZ - 0.12, -balHalfZ + 0.18, floor2Y, floor2Y + 1.25, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_BAL_RAIL_W", entity.anchor, entity.rotYDeg, -balHalfX - 0.12, -balHalfX + 0.18, -balHalfZ, balHalfZ, floor2Y, floor2Y + 1.25, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_BAL_RAIL_E", entity.anchor, entity.rotYDeg, balHalfX - 0.18, balHalfX + 0.12, -balHalfZ, balHalfZ, floor2Y, floor2Y + 1.25, "guardrail"),
        );

        // ============================================================
        // #19 1F COFFERED LOTUS CEILING (`一楼彩绘藻井顶棚`)
        // Eliminates the bare raw dark slab underside visible in `image_0b06de7a.png`!
        // ============================================================
        const sa19 = sutra19Assets!;
        const ceil1FY = floor2Y - slabThick; // 12.77m exact underside of 2F slab
        const addCoffer1F = (x0: number, x1: number, z0: number, z1: number, rx: number, ry: number) => {
          const sx = x1 - x0;
          const sz = z1 - z0;
          if (sx <= 0.1 || sz <= 0.1) return;
          const g = new THREE.PlaneGeometry(sx - 0.04, sz - 0.04);
          geometries.push(g);
          const m = new THREE.Mesh(g, sa19.makeCofferMat(rx, ry));
          m.rotation.x = Math.PI * 0.5;
          m.position.set((x0 + x1) * 0.5, ceil1FY - 0.03, (z0 + z1) * 0.5);
          eGroup.add(m);
        };
        addCoffer1F(-uHalfX, 8.05, -uHalfZ, uHalfZ, 7, 4);
        addCoffer1F(8.05, uHalfX, -uHalfZ, -3.30, 2.2, 1);
        addCoffer1F(12.22, uHalfX, -3.30, 5.20, 1, 3);
        // Perimeter outer soffit panels sealing the space between 2F walls and 1F outer walls
        addCoffer1F(-bw * 0.5, -uHalfX, -bd * 0.5, bd * 0.5, 1.5, 5);
        addCoffer1F(uHalfX, bw * 0.5, -bd * 0.5, bd * 0.5, 1.5, 5);
        addCoffer1F(-uHalfX, uHalfX, uHalfZ, bd * 0.5, 8, 1);
        addCoffer1F(-uHalfX, uHalfX, -bd * 0.5, -uHalfZ, 8, 1);
        // Raised vermilion & gilded-edge beams dividing the 1F ceiling into crisp architectural bays
        for (const bx of [-11.8, -7.55, -2.5, 2.8, 7.55]) {
          addBox(eGroup, geometries, 0.24, 0.22, uD, bx, ceil1FY - 0.14, 0, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.28, 0.04, uD, bx, ceil1FY - 0.26, 0, mats.gildedBronze);
        }
        // 4 hanging gilded palace lanterns + warm balanced 1F ceiling illumination!
        for (const [lx, lz] of [[-10.2, 1.6], [-2.5, 2.2], [4.2, 2.2], [11.2, -4.4]] as Array<[number, number]>) {
          addBox(eGroup, geometries, 0.05, 0.85, 0.05, lx, ceil1FY - 0.44, lz, mats.gildedBronze);
          const lGeo = new THREE.CylinderGeometry(0.32, 0.26, 0.46, 8);
          geometries.push(lGeo);
          const lMesh = new THREE.Mesh(lGeo, mats.lanternGlow);
          lMesh.position.set(lx, ceil1FY - 1.02, lz);
          eGroup.add(lMesh);
          addBox(eGroup, geometries, 0.44, 0.06, 0.44, lx, ceil1FY - 0.78, lz, mats.gildedBronze);
          addBox(eGroup, geometries, 0.28, 0.06, 0.28, lx, ceil1FY - 1.28, lz, mats.redLacquerLion);
          const pL = new THREE.PointLight(0xffe2ab, 4.8, 28, 1.25);
          pL.position.set(lx, ceil1FY - 1.45, lz);
          eGroup.add(pL);
        }

        // ============================================================
        // AGED ANTIQUE WALNUT/CHESTNUT (`做旧古檀老木`) STAIRCASE MATERIAL
        // Rich weathered dark warm umber/walnut matching crimson brick & antique rosewood cabinets!
        // ============================================================
        const makeAgedWoodMat = (baseHex: string, streakDark: string, streakLight: string, repeatX: number, repeatY: number, roughness = 0.78) => {
          let tex: THREE.CanvasTexture | null = null;
          if (typeof document !== "undefined") {
            const c = document.createElement("canvas");
            c.width = 512;
            c.height = 512;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.fillStyle = baseHex;
              ctx.fillRect(0, 0, 512, 512);
              // Subtle aged center tread wear patina
              const wear = ctx.createRadialGradient(256, 256, 30, 256, 256, 280);
              wear.addColorStop(0.0, "rgba(155, 108, 66, 0.20)");
              wear.addColorStop(1.0, "rgba(28, 16, 8, 0.34)");
              ctx.fillStyle = wear;
              ctx.fillRect(0, 0, 512, 512);
              for (let i = 0; i < 210; i++) {
                const y = (i / 210) * 512;
                const amp = 1.4 + (i % 5) * 0.55;
                ctx.strokeStyle = i % 4 === 0 ? streakLight : streakDark;
                ctx.globalAlpha = i % 4 === 0 ? 0.24 : 0.32;
                ctx.lineWidth = 1.0 + (i % 4) * 0.75;
                ctx.beginPath();
                ctx.moveTo(0, y);
                for (let x = 0; x <= 512; x += 32) {
                  ctx.lineTo(x, y + Math.sin(x * 0.025 + i * 0.6) * amp);
                }
                ctx.stroke();
              }
              ctx.globalAlpha = 0.18;
              ctx.fillStyle = streakDark;
              for (let k = 0; k < 5; k++) {
                const kx = 70 + k * 95;
                const ky = 90 + ((k * 137) % 340);
                ctx.beginPath();
                ctx.ellipse(kx, ky, 15, 5, 0.08, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.globalAlpha = 1;
            }
            tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(repeatX, repeatY);
            tex.needsUpdate = true;
            extraDisposeFns.push(() => tex?.dispose());
          }
          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            color: tex ? 0xffffff : new THREE.Color(baseHex),
            roughness,
            metalness: 0.04,
          });
          extraDisposeFns.push(() => mat.dispose());
          return mat;
        };
        const naturalWoodMat = makeAgedWoodMat("#664228", "#341e11", "#855936", 1.5, 1.5, 0.78);
        const naturalWoodTrimMat = makeAgedWoodMat("#4c2f1b", "#26150b", "#6b4528", 2.0, 1.0, 0.74);

        // ============================================================
        // GRAND 3-FLIGHT SWITCHBACK NATURAL-WOOD STAIRCASE (1F stH -> 2F floor2Y)
        // Flight 1 (East X=12.4..14.2, Z=+3.3->-3.3): 1.00m -> 5.08m
        // Landing 1 (X=10.3..14.2, Z=-5.1..-3.3): 5.08m
        // Flight 2 (Mid X=10.3..12.1, Z=-3.3->+3.3): 5.08m -> 9.15m
        // Landing 2 (X=8.2..12.1, Z=+3.3..+5.1): 9.15m (cantilevered on underside corbels — zero floor posts!)
        // Flight 3 (West X=8.2..10.0, Z=+3.3->-3.3): 9.15m -> 13.23m (flush onto 2F North Floor!)
        // ============================================================
        const stRiseTotal = floor2Y - stH;
        const stY1 = stH + stRiseTotal / 3;
        const stY2 = stH + (stRiseTotal * 2) / 3;
        const stSteps = 22;
        const buildZFlight = (
          tag: string,
          label: string,
          x0: number,
          x1: number,
          zStart: number,
          zEnd: number,
          yStart: number,
          yEnd: number,
          solidBelowFloor: boolean,
        ) => {
          const fw = x1 - x0;
          const cx = (x0 + x1) * 0.5;
          const runLen = Math.abs(zEnd - zStart);
          const stepH = (yEnd - yStart) / stSteps;
          const exactTreadD = runLen / stSteps;
          const nosingThick = 0.055;
          for (let i = 0; i < stSteps; i++) {
            const t0 = i / stSteps;
            const t1 = (i + 1) / stSteps;
            const sz0 = zStart + t0 * (zEnd - zStart);
            const sz1 = zStart + t1 * (zEnd - zStart);
            const midZ = (sz0 + sz1) * 0.5;
            const stepY = yStart + t1 * (yEnd - yStart);
            // Non-overlapping exact riser/under-body width (fw - 0.14) cleanly inset inside flanking stringers (ZERO coplanar Z-fighting!)
            if (solidBelowFloor) {
              const hUnder = Math.max(0.08, stepY - nosingThick - stH);
              addBox(eGroup, geometries, fw - 0.12, hUnder, exactTreadD - 0.008, cx, stH + hUnder * 0.5, midZ, naturalWoodTrimMat, false, true);
              // Leave generous clearance below stepY (0.68m) so a 0.42m-radius climber NEVER hits an upper tread's under-wall!
              if (stepY - stH > 1.05) {
                colliders.push(
                  localBoxToWorldCollider(`COL_#19_${tag}_U_${i}`, entity.anchor, entity.rotYDeg, x0, x1, Math.min(sz0, sz1), Math.max(sz0, sz1), stH, stepY - 0.68, "wall"),
                );
              }
            } else {
              const bodyH = Math.max(0.18, stepH + 0.08);
              addBox(eGroup, geometries, fw - 0.14, bodyH, exactTreadD - 0.008, cx, stepY - nosingThick - bodyH * 0.5, midZ, naturalWoodTrimMat, false, true);
            }
            // Crisp distinct raw-wood tread plank cleanly on top of each riser (no overlap with adjacent steps!)
            addBox(eGroup, geometries, fw - 0.06, nosingThick, exactTreadD + 0.012, cx, stepY - nosingThick * 0.5, midZ, naturalWoodMat, false, true);
            regWalk2F(
              `WALK_#19_${tag}_${i}`,
              label,
              x0,
              x1,
              Math.min(sz0, sz1),
              Math.max(sz0, sz1),
              stepY,
              "stair",
            );
          }
          // Continuous tilted natural-wood flanking stringers (`斜梁`), handrails, mid-rails & balusters
          const railLen = Math.hypot(runLen, yEnd - yStart);
          const signZ = zEnd < zStart ? 1 : -1;
          const slopeAng = signZ * Math.atan2(yEnd - yStart, runLen);
          for (const side of [-1, 1] as const) {
            const sx = side < 0 ? x0 + 0.035 : x1 - 0.035;
            const stringer = addBox(eGroup, geometries, 0.075, 0.34, railLen + 0.04, sx, (yStart + yEnd) * 0.5 - 0.14, (zStart + zEnd) * 0.5, naturalWoodTrimMat, false, true);
            stringer.rotation.x = slopeAng;
            const rx = side < 0 ? x0 + 0.06 : x1 - 0.06;
            const rail = addBox(eGroup, geometries, 0.09, 0.1, railLen, rx, (yStart + yEnd) * 0.5 + 0.96, (zStart + zEnd) * 0.5, naturalWoodMat);
            rail.rotation.x = slopeAng;
            const midRail = addBox(eGroup, geometries, 0.065, 0.075, railLen, rx, (yStart + yEnd) * 0.5 + 0.52, (zStart + zEnd) * 0.5, naturalWoodTrimMat);
            midRail.rotation.x = slopeAng;
            for (let bi = 0; bi <= 10; bi++) {
              const t = bi / 10;
              const pz = zStart + t * (zEnd - zStart);
              const py = yStart + t * (yEnd - yStart);
              const isEnd = bi === 0 || bi === 10;
              addBox(eGroup, geometries, isEnd ? 0.11 : 0.062, 0.94, isEnd ? 0.11 : 0.062, rx, py + 0.47, pz, isEnd ? naturalWoodTrimMat : naturalWoodMat);
            }
          }
        };

        // Shared natural-wood baluster railing helper for Landings 1 & 2 (distinct from 2F vermilion hall rails)
        const addNaturalWoodRail = (x0: number, z0: number, x1: number, z1: number, baseY: number, railH = 1.0) => {
          const len = Math.hypot(x1 - x0, z1 - z0);
          if (len < 0.2) return;
          const rotY = -Math.atan2(z1 - z0, x1 - x0);
          const rg = new THREE.Group();
          rg.position.set((x0 + x1) * 0.5, baseY, (z0 + z1) * 0.5);
          rg.rotation.y = rotY;
          eGroup.add(rg);
          addBox(rg, geometries, len, 0.09, 0.12, 0, 0.045, 0, naturalWoodTrimMat);
          addBox(rg, geometries, len, 0.08, 0.10, 0, railH * 0.52, 0, naturalWoodTrimMat);
          addBox(rg, geometries, len, 0.105, 0.145, 0, railH, 0, naturalWoodMat);
          const spindles = Math.max(2, Math.round(len / 0.48));
          const sGeo = new THREE.BoxGeometry(0.062, railH - 0.06, 0.062);
          geometries.push(sGeo);
          const sInst = new THREE.InstancedMesh(sGeo, naturalWoodMat, spindles + 1);
          const dummy = new THREE.Object3D();
          for (let i = 0; i <= spindles; i++) {
            const sx = -len * 0.5 + (i / spindles) * len;
            const isEnd = i === 0 || i === spindles;
            dummy.position.set(sx, railH * 0.5, 0);
            dummy.scale.set(isEnd ? 1.85 : 1, isEnd ? 1.12 : 1, isEnd ? 1.85 : 1);
            dummy.updateMatrix();
            sInst.setMatrixAt(i, dummy.matrix);
          }
          sInst.instanceMatrix.needsUpdate = true;
          sInst.computeBoundingSphere();
          rg.add(sInst);
        };

        buildZFlight("ST1", "藏经阁东段登楼梯", 12.4, 14.2, 3.3, -3.3, stH, stY1, true);
        // Landing 1 (NE corner) — natural raw wood, inset 0.012m from flight seam to prevent Z-fighting!
        addBox(eGroup, geometries, 3.88, stY1 - stH - 0.06, 1.76, 12.25, stH + (stY1 - stH - 0.06) * 0.5, -4.21, naturalWoodTrimMat, false, true);
        addBox(eGroup, geometries, 3.92, 0.06, 1.80, 12.25, stY1 - 0.03, -4.21, naturalWoodMat, false, true);
        regWalk2F("WALK_#19_ST_LAND1", "藏经阁楼梯一层转台", 10.3, 14.2, -5.1, -3.3, stY1, "interior");
        addNaturalWoodRail(10.3, -5.04, 14.2, -5.04, stY1, 1.0);
        addNaturalWoodRail(14.14, -5.04, 14.14, -3.3, stY1, 1.0);
        addNaturalWoodRail(10.34, -5.04, 10.34, -3.3, stY1, 1.0);
        colliders.push(
          localBoxToWorldCollider("COL_#19_ST_LAND1_N", entity.anchor, entity.rotYDeg, 10.25, 14.25, -5.14, -4.96, stY1, stY1 + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_LAND1_E", entity.anchor, entity.rotYDeg, 14.08, 14.26, -5.14, -3.26, stY1, stY1 + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_LAND1_W", entity.anchor, entity.rotYDeg, 10.24, 10.42, -5.14, -3.26, stY1, stY1 + 1.15, "guardrail"),
        );

        buildZFlight("ST2", "藏经阁中段登楼梯", 10.3, 12.1, -3.3, 3.3, stY1, stY2, false);
        // Landing 2 (SE corner) — natural raw wood deck supported cleanly by high diagonal corbel braces (`斜撑牛腿`)
        // Zero blocking floor posts! Walking corridor beneath stays completely open & clear!
        addBox(eGroup, geometries, 3.88, 0.28, 1.76, 10.15, stY2 - 0.20, 4.21, naturalWoodTrimMat, false, true);
        addBox(eGroup, geometries, 3.92, 0.06, 1.80, 10.15, stY2 - 0.03, 4.21, naturalWoodMat, false, true);
        // Underside tie beam + high diagonal timber corbel struts tucked well above head height (y >= stY2 - 1.55 = 7.60m!)
        addBox(eGroup, geometries, 3.90, 0.24, 0.22, 10.15, stY2 - 0.44, 3.44, naturalWoodTrimMat, false, true);
        addBox(eGroup, geometries, 3.90, 0.22, 0.22, 10.15, stY2 - 0.44, 4.92, naturalWoodTrimMat, false, true);
        for (const sx of [8.38, 10.15, 11.92]) {
          const brace = addBox(eGroup, geometries, 0.16, 0.18, 1.98, sx, stY2 - 0.94, 4.16, naturalWoodTrimMat, false, true);
          brace.rotation.x = Math.atan2(1.20, 1.54);
        }
        regWalk2F("WALK_#19_ST_LAND2", "藏经阁楼梯二层转台", 8.2, 12.1, 3.3, 5.1, stY2, "interior");
        addNaturalWoodRail(8.2, 5.04, 12.1, 5.04, stY2, 1.0);
        addNaturalWoodRail(8.24, 3.3, 8.24, 5.04, stY2, 1.0);
        addNaturalWoodRail(12.06, 3.3, 12.06, 5.04, stY2, 1.0);
        colliders.push(
          localBoxToWorldCollider("COL_#19_ST_LAND2_S", entity.anchor, entity.rotYDeg, 8.15, 12.15, 4.96, 5.14, stY2, stY2 + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_LAND2_W", entity.anchor, entity.rotYDeg, 8.14, 8.32, 3.26, 5.14, stY2, stY2 + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_LAND2_E", entity.anchor, entity.rotYDeg, 11.98, 12.16, 3.26, 5.14, stY2, stY2 + 1.15, "guardrail"),
        );

        buildZFlight("ST3", "藏经阁西段登楼梯", 8.2, 10.0, 3.3, -3.3, stY2, floor2Y, false);

        // Flight side safety guardrails preventing accidental sideways step-offs
        colliders.push(
          localBoxToWorldCollider("COL_#19_ST_RAIL_W_OUT", entity.anchor, entity.rotYDeg, 8.02, 8.16, -3.26, 3.3, stY2, floor2Y + 1.05, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_RAIL_E_OUT", entity.anchor, entity.rotYDeg, 14.24, 14.4, -3.3, 3.3, stH, stY1 + 1.05, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_DIV_12", entity.anchor, entity.rotYDeg, 12.16, 12.34, -3.28, 3.28, stH, stY2 + 1.05, "guardrail"),
          localBoxToWorldCollider("COL_#19_ST_DIV_23", entity.anchor, entity.rotYDeg, 10.06, 10.24, -3.28, 3.28, stY1, floor2Y + 1.05, "guardrail"),
        );

        // 2F stairwell opening FULL safety balustrades (east edge pulled inward to X=12.22; Flight 3 top exit X∈[8.1, 10.1] at Z=-3.3 left wide open!)
        addBalusterRail(8.05, -3.3, 8.05, 5.2, floor2Y, 1.02);
        addBalusterRail(8.05, 5.2, 12.22, 5.2, floor2Y, 1.02);
        addBalusterRail(12.22, -3.3, 12.22, 5.2, floor2Y, 1.02);
        addBalusterRail(10.12, -3.3, 12.22, -3.3, floor2Y, 1.02);
        colliders.push(
          localBoxToWorldCollider("COL_#19_2F_WELL_W", entity.anchor, entity.rotYDeg, 7.96, 8.14, -3.3, 5.2, floor2Y, floor2Y + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_WELL_S", entity.anchor, entity.rotYDeg, 8.05, 12.22, 5.12, 5.28, floor2Y, floor2Y + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_WELL_E", entity.anchor, entity.rotYDeg, 12.14, 12.32, -3.3, 5.2, floor2Y, floor2Y + 1.15, "guardrail"),
          localBoxToWorldCollider("COL_#19_2F_WELL_NE", entity.anchor, entity.rotYDeg, 10.12, 12.22, -3.38, -3.22, floor2Y, floor2Y + 1.15, "guardrail"),
        );

        // Suspended mid-air `二楼藏经阁 ↑` plaque anchored cleanly straight up into the solid 2F east gallery slab (`ceil1FY = 12.77m`)!
        // ZERO orphan floating beam stick anywhere!
        const plaqueY19 = stH + 4.35; // 5.35m (4.01m clear headroom above 1F floor)
        const plaqueZ19 = 4.2;
        const plaqueW19 = 2.4;
        const plaqueH19 = 0.68;
        const rodTopY = ceil1FY; // directly anchored into the solid 2F east gallery floor slab!
        const rodBotY = plaqueY19 + plaqueH19 * 0.5;
        const rodH19 = rodTopY - rodBotY;
        const rodGeo19 = new THREE.CylinderGeometry(0.024, 0.024, rodH19, 10);
        geometries.push(rodGeo19);
        // Neat gilded top mounting rail flush along the plaque top frame
        addBox(eGroup, geometries, plaqueW19 + 0.08, 0.06, 0.12, 13.3, rodBotY + 0.02, plaqueZ19, mats.gildedBronze);
        for (const rxOff of [-0.85, 0.85]) {
          const rod = new THREE.Mesh(rodGeo19, mats.gildedBronze);
          rod.position.set(13.3 + rxOff, (rodTopY + rodBotY) * 0.5, plaqueZ19);
          eGroup.add(rod);
          // Ceiling escutcheon rosette + lower mounting collar
          addBox(eGroup, geometries, 0.18, 0.06, 0.18, 13.3 + rxOff, rodTopY - 0.03, plaqueZ19, mats.gildedBronze);
          addBox(eGroup, geometries, 0.11, 0.07, 0.11, 13.3 + rxOff, rodBotY + 0.04, plaqueZ19, mats.gildedBronze);
        }
        addCalligraphyPlaque(eGroup, geometries, "二楼藏经阁 ↑", plaqueW19, plaqueH19, 13.3, plaqueY19, plaqueZ19, 0, mats, 0, true);

        // 4) Hollow, walkable 2nd-floor pavilion: vermilion exterior + bright warm plaster & polychrome sanctuary interior!
        const wallT2F = 0.42;
        const balDoorW2F = 5.4;
        const balDoorH2F = 3.15;
        const balDoorHalfW2F = balDoorW2F * 0.5;
        addBox(eGroup, geometries, uW, floor2H, wallT2F, 0, floor2Y + floor2H * 0.5, -uHalfZ, mats.cinnabarWood, true, true, occluders);
        addBox(eGroup, geometries, wallT2F, floor2H, uD, -uHalfX, floor2Y + floor2H * 0.5, 0, mats.cinnabarWood, true, true, occluders);
        addBox(eGroup, geometries, wallT2F, floor2H, uD, uHalfX, floor2Y + floor2H * 0.5, 0, mats.cinnabarWood, true, true, occluders);
        colliders.push(
          localBoxToWorldCollider("COL_#19_2F_N", entity.anchor, entity.rotYDeg, -uHalfX, uHalfX, -uHalfZ - 0.25, -uHalfZ + 0.25, floor2Y, floor2Y + floor2H, "wall"),
          localBoxToWorldCollider("COL_#19_2F_W", entity.anchor, entity.rotYDeg, -uHalfX - 0.25, -uHalfX + 0.25, -uHalfZ, uHalfZ, floor2Y, floor2Y + floor2H, "wall"),
          localBoxToWorldCollider("COL_#19_2F_E", entity.anchor, entity.rotYDeg, uHalfX - 0.25, uHalfX + 0.25, -uHalfZ, uHalfZ, floor2Y, floor2Y + floor2H, "wall"),
        );
        // Slotted south wall with wide 6-panel inward flat-folding carved-lattice balcony door (`六联向内平折门`)!
        buildSlottedWallZ(
          eGroup, geometries, uHalfZ, uW, floor2H, wallT2F, floor2Y,
          [{
            cx: 0,
            w: balDoorW2F,
            h: balDoorH2F,
            doorId: "DOOR_#19_2F_S",
            doorLabel: "藏经阁二楼观景门",
            initialOpen: true,
            swingDir: -1,
            bifold: false,
            sixPanel: true,
            flatFold: true,
            style: "carved-lattice",
          }],
          mats.cinnabarWood,
          getCarvedDoorMats().frameMat,
          entity.anchor, entity.rotYDeg,
          "#19_2F_S", colliders, mats, doorSpecs, entity.id, occluders,
        );

        // Warm antique mineral ochre-amber interior wall liners (`做旧宣纸赭黄壁`) with strict >=0.05m layer spacing (ZERO Z-fighting!)
        const inOff = wallT2F * 0.5 + 0.07; // 0.28m from outer wall centerline (0.07m clear of wall inner face!)
        const inD2F = uD - wallT2F - 0.16;
        const inW2F = uW - wallT2F - 0.16;
        // North, West, East aged mineral-ochre plaster walls
        addBox(eGroup, geometries, inW2F, floor2H - 0.08, 0.05, 0, floor2Y + floor2H * 0.5, -uHalfZ + inOff, sa19.wallOchreMat);
        addBox(eGroup, geometries, 0.05, floor2H - 0.08, inD2F, -uHalfX + inOff, floor2Y + floor2H * 0.5, 0, sa19.wallOchreMat);
        addBox(eGroup, geometries, 0.05, floor2H - 0.08, inD2F, uHalfX - inOff, floor2Y + floor2H * 0.5, 0, sa19.wallOchreMat);
        // South interior warm ochre plaster panels flanking the 5.4m doorway (X∈[-2.7, +2.7])
        const sWingW2F = (inW2F - balDoorW2F) * 0.5 - 0.08;
        for (const side of [-1, 1] as const) {
          const sxCenter = side * (balDoorHalfW2F + 0.08 + sWingW2F * 0.5);
          addBox(eGroup, geometries, sWingW2F, floor2H - 0.08, 0.05, sxCenter, floor2Y + floor2H * 0.5, uHalfZ - inOff, sa19.wallOchreMat);
          addBox(eGroup, geometries, sWingW2F, 0.88, 0.05, sxCenter, floor2Y + 0.44, uHalfZ - inOff - 0.06, mats.sutraDadoMandala);
          addBox(eGroup, geometries, sWingW2F, 0.14, 0.08, sxCenter, floor2Y + 0.07, uHalfZ - inOff - 0.07, sa19.rosewoodMat);
          addBox(eGroup, geometries, sWingW2F, 0.08, 0.08, sxCenter, floor2Y + 0.92, uHalfZ - inOff - 0.065, sa19.rosewoodMat);
          addBox(eGroup, geometries, sWingW2F, 0.028, 0.09, sxCenter, floor2Y + 0.97, uHalfZ - inOff - 0.07, mats.gildedBronze);
          addBox(eGroup, geometries, sWingW2F, 0.11, 0.08, sxCenter, floor2Y + 3.48, uHalfZ - inOff - 0.07, sa19.rosewoodMat);
          addBox(eGroup, geometries, sWingW2F, 0.028, 0.09, sxCenter, floor2Y + 3.42, uHalfZ - inOff - 0.075, mats.gildedBronze);
          // Classical vertical rosewood pilasters (`壁柱`) dividing the upper ochre wall into calm bays
          for (const pxOff of [3.45, 7.6, 11.8]) {
            addBox(eGroup, geometries, 0.14, floor2H - 1.15, 0.065, side * pxOff, floor2Y + 0.96 + (floor2H - 1.15) * 0.5, uHalfZ - inOff - 0.065, sa19.rosewoodMat);
            addBox(eGroup, geometries, 0.18, 0.06, 0.085, side * pxOff, floor2Y + 0.95, uHalfZ - inOff - 0.075, mats.gildedBronze);
          }
          // Authentic vertical Buddhist couplets (`楹联`) flanking the inside of the 2F 6-panel balcony doorway
          sa19.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "万法唯心造" : "一灯破千年",
            w: 0.30,
            h: 2.10,
            x: side * 3.04,
            y: floor2Y + 2.22,
            z: uHalfZ - inOff - 0.09,
            rotY: Math.PI,
            silkBg: "#281611",
            paperBg: "#3d1812",
            inkHex: "#f5d784",
            isCouplet: true,
          });
        }
        // Header lintel liner above south 6-panel doorway + framed antique Buddhist calligraphy plaque
        addBox(eGroup, geometries, balDoorW2F, floor2H - balDoorH2F - 0.08, 0.05, 0, floor2Y + balDoorH2F + (floor2H - balDoorH2F) * 0.5, uHalfZ - inOff, sa19.wallOchreMat);
        addBox(eGroup, geometries, balDoorW2F + 0.16, 0.11, 0.09, 0, floor2Y + balDoorH2F + 0.08, uHalfZ - inOff - 0.06, sa19.rosewoodMat);
        addCalligraphyPlaque(eGroup, geometries, "法海澄明", 2.0, 0.56, -7.4, floor2Y + 3.45, uHalfZ - inOff - 0.09, Math.PI, mats, 0, true);
        addCalligraphyPlaque(eGroup, geometries, "梵音常宣", 2.0, 0.56, 7.4, floor2Y + 3.45, uHalfZ - inOff - 0.09, Math.PI, mats, 0, true);

        // Polychrome dado bands, carved rosewood skirting, gilded waist rails & upper transom rails on N/W/E walls
        addBox(eGroup, geometries, inW2F - 0.12, 0.88, 0.05, 0, floor2Y + 0.44, -uHalfZ + inOff + 0.06, mats.sutraDadoMandala);
        addBox(eGroup, geometries, inW2F - 0.12, 0.14, 0.08, 0, floor2Y + 0.07, -uHalfZ + inOff + 0.07, sa19.rosewoodMat);
        addBox(eGroup, geometries, inW2F - 0.12, 0.08, 0.08, 0, floor2Y + 0.92, -uHalfZ + inOff + 0.065, sa19.rosewoodMat);
        addBox(eGroup, geometries, inW2F - 0.12, 0.028, 0.09, 0, floor2Y + 0.97, -uHalfZ + inOff + 0.07, mats.gildedBronze);
        addBox(eGroup, geometries, inW2F - 0.12, 0.11, 0.08, 0, floor2Y + 3.48, -uHalfZ + inOff + 0.07, sa19.rosewoodMat);
        for (const side of [-1, 1] as const) {
          const wxDado = side * (uHalfX - inOff - 0.06);
          const wxRail = side * (uHalfX - inOff - 0.07);
          addBox(eGroup, geometries, 0.05, 0.88, inD2F - 0.12, wxDado, floor2Y + 0.44, 0, mats.sutraDadoMandala);
          addBox(eGroup, geometries, 0.08, 0.14, inD2F - 0.12, wxRail, floor2Y + 0.07, 0, sa19.rosewoodMat);
          addBox(eGroup, geometries, 0.08, 0.08, inD2F - 0.12, side * (uHalfX - inOff - 0.065), floor2Y + 0.92, 0, sa19.rosewoodMat);
          addBox(eGroup, geometries, 0.09, 0.028, inD2F - 0.12, wxRail, floor2Y + 0.97, 0, mats.gildedBronze);
          addBox(eGroup, geometries, 0.08, 0.11, inD2F - 0.12, wxRail, floor2Y + 3.48, 0, sa19.rosewoodMat);
          // Corner posts & East/West vertical rosewood pilasters (`壁柱`) framing window & cabinet bays
          for (const sideZ of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.22, floor2H - 0.08, 0.22, side * (uHalfX - inOff - 0.07), floor2Y + floor2H * 0.5, sideZ * (uHalfZ - inOff - 0.07), sa19.rosewoodMat);
          }
          for (const pz of [-4.52, 4.52]) {
            addBox(eGroup, geometries, 0.065, floor2H - 1.15, 0.14, side * (uHalfX - inOff - 0.065), floor2Y + 0.96 + (floor2H - 1.15) * 0.5, pz, sa19.rosewoodMat);
            addBox(eGroup, geometries, 0.085, 0.06, 0.18, side * (uHalfX - inOff - 0.075), floor2Y + 0.95, pz, mats.gildedBronze);
          }
          // Framed silk hanging scrolls (`立轴经训`) centered cleanly between pilasters & corner posts
          sa19.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "心如明镜" : "慈悲喜舍",
            seal: "法印",
            w: 0.48,
            h: 1.50,
            x: side * (uHalfX - inOff - 0.09),
            y: floor2Y + 2.24,
            z: 4.96,
            rotY: side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
          });
          sa19.addCalligraphyScroll(eGroup, {
            text: side < 0 ? "清净法身" : "法喜充满",
            seal: "禅心",
            w: 0.48,
            h: 1.50,
            x: side * (uHalfX - inOff - 0.09),
            y: floor2Y + 2.24,
            z: -4.96,
            rotY: side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
          });
        }
        // North wall pilasters framing cabinets & stairwell arrival
        for (const px of [-12.0, -7.8, 7.8, 12.0]) {
          addBox(eGroup, geometries, 0.14, floor2H - 1.15, 0.065, px, floor2Y + 0.96 + (floor2H - 1.15) * 0.5, -uHalfZ + inOff + 0.065, sa19.rosewoodMat);
          addBox(eGroup, geometries, 0.18, 0.06, 0.085, px, floor2Y + 0.95, -uHalfZ + inOff + 0.075, mats.gildedBronze);
        }
        // Silk scroll welcoming climbers on the 2F north arrival wall beside the stairwell!
        sa19.addCalligraphyScroll(eGroup, {
          text: "法宝庄严",
          seal: "藏经",
          w: 0.72,
          h: 1.72,
          x: 9.9,
          y: floor2Y + 2.26,
          z: -uHalfZ + inOff + 0.09,
          rotY: 0,
        });

        // Authentic 6-panel carved wooden lattice windows (`六联雕花木格窗`) matching the carved 6-panel door!
        const addSixPanelCarvedWindow = (
          cx: number,
          sillY: number,
          cz: number,
          w: number,
          h: number,
          axis: "Z" | "X",
        ) => {
          const cmWin = getCarvedDoorMats();
          const wg = new THREE.Group();
          wg.position.set(cx, sillY, cz);
          if (axis === "X") wg.rotation.y = Math.PI * 0.5;
          eGroup.add(wg);
          const panels = 6;
          const pw = w / panels;
          const wainH = h * 0.27;
          const waistH = 0.14;
          const latBot = wainH + waistH + 0.06;
          const latH = Math.max(0.45, h - latBot - 0.08);
          // Carved outer sill & head lintel
          addBox(wg, geometries, w + 0.22, 0.10, 0.16, 0, -0.02, 0, cmWin.frameMat);
          addBox(wg, geometries, w + 0.22, 0.11, 0.16, 0, h + 0.02, 0, cmWin.frameMat);
          // 7 slender vertical leaf divider mullions framing 6 equal carved leaves
          for (let i = 0; i <= panels; i++) {
            const isOuter = i === 0 || i === panels;
            addBox(wg, geometries, isOuter ? 0.095 : 0.058, h + 0.04, isOuter ? 0.14 : 0.11, -w * 0.5 + i * pw, h * 0.5, 0, cmWin.frameMat);
          }
          for (let i = 0; i < panels; i++) {
            const px = -w * 0.5 + (i + 0.5) * pw;
            const innerW = Math.max(0.14, pw - 0.072);
            // Lower medallion apron panel (`裙板`)
            addBox(wg, geometries, innerW, Math.max(0.18, wainH - 0.05), 0.075, px, wainH * 0.5 + 0.015, 0, cmWin.wainscotMat);
            // Middle waist rail (`绦环板`)
            addBox(wg, geometries, pw - 0.02, 0.06, 0.105, px, wainH + 0.02, 0, cmWin.frameMat);
            addBox(wg, geometries, innerW, waistH - 0.02, 0.075, px, wainH + waistH * 0.5 + 0.03, 0, cmWin.frameMat);
            addBox(wg, geometries, pw - 0.02, 0.06, 0.105, px, wainH + waistH + 0.04, 0, cmWin.frameMat);
            // Upper backlit carved diamond lattice panel (`三交六椀菱花隔心`)
            addBox(wg, geometries, innerW, latH, 0.055, px, latBot + latH * 0.5, 0, cmWin.windowLatticeMat);
          }
        };
        const winSill2F = floor2Y + 0.96;
        const winH2F = 2.16;
        for (const side of [-1, 1] as const) {
          for (const wx of [-uW * 0.34, -uW * 0.16, uW * 0.16, uW * 0.34]) {
            if (side < 0 && wx > -7.5 && wx < 7.0) continue; // keep clear behind north cabinets
            const bayW = Math.abs(wx) < uW * 0.2 ? 2.58 : 2.86;
            const wz = side * (uHalfZ - inOff - 0.11); // strictly 0.11m inward from plaster liner (ZERO Z-fighting!)
            addSixPanelCarvedWindow(wx, winSill2F, wz, bayW, winH2F, "Z");
          }
          for (const wz of [-uD * 0.28, uD * 0.28]) {
            if (Math.abs(wz) < 4.5) continue; // keep clear behind west & east wall scripture cabinets
            const wx = side * (uHalfX - inOff - 0.11);
            addSixPanelCarvedWindow(wx, winSill2F, wz, 2.52, winH2F, "X");
          }
        }
        // Emerald Xuanzi frieze band around ALL 4 2F interior ceiling edges matching 1F!
        addBox(eGroup, geometries, inW2F, 0.22, 0.42, 0, floor2Y + floor2H - 0.26, -uHalfZ + inOff + 0.18, mats.xuanziFrieze);
        addBox(eGroup, geometries, inW2F, 0.22, 0.42, 0, floor2Y + floor2H - 0.26, uHalfZ - inOff - 0.18, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.42, 0.22, inD2F, -uHalfX + inOff + 0.18, floor2Y + floor2H - 0.26, 0, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.42, 0.22, inD2F, uHalfX - inOff - 0.18, floor2Y + floor2H - 0.26, 0, mats.xuanziFrieze);

        // Reuse shared lotus mandala coffer CanvasTexture for 2F ceiling!
        const sutraCofferMat = sa19.makeCofferMat(9, 4);
        const ceilY2F = floor2Y + floor2H;
        // Solid outer backing slab prevents sky light leaks; lotus coffer plane faces cleanly downward inside room!
        addBox(eGroup, geometries, inW2F, 0.10, inD2F, 0, ceilY2F - 0.05, 0, mats.darkTimber);
        const cofferPlaneGeo = new THREE.PlaneGeometry(inW2F - 0.16, inD2F - 0.16);
        geometries.push(cofferPlaneGeo);
        const cofferPlane = new THREE.Mesh(cofferPlaneGeo, sutraCofferMat);
        cofferPlane.rotation.x = Math.PI * 0.5;
        cofferPlane.position.set(0, ceilY2F - 0.11, 0);
        eGroup.add(cofferPlane);
        // Primary vermilion beams with gilded lower trim fillets (`彩绘梁枋`)
        const primaryBeamXs = [-10.8, -7.2, -0.4, 3.8, 7.6, 11.2];
        for (const bx of primaryBeamXs) {
          addBox(eGroup, geometries, 0.24, 0.24, inD2F - 0.1, bx, ceilY2F - 0.23, 0, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.28, 0.04, inD2F - 0.1, bx, ceilY2F - 0.36, 0, mats.gildedBronze);
          // Carved corner bracket haunches (`雀替`) under beam ends
          for (const sideZ of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.20, 0.34, 0.56, bx, ceilY2F - 0.44, sideZ * (inD2F * 0.5 - 0.45), mats.gildedBronze);
          }
        }
        const gridZs = [-3.0, -0.8, 1.4, 3.6];
        for (const bz of gridZs) {
          addBox(eGroup, geometries, inW2F - 0.1, 0.16, 0.18, 0, ceilY2F - 0.20, bz, mats.darkTimber);
          addBox(eGroup, geometries, inW2F - 0.1, 0.035, 0.22, 0, ceilY2F - 0.29, bz, mats.gildedBronze);
        }
        // Central Octagonal Gilded Recessed Caisson (`中央八角金顶藻井`) centered over reading hall!
        const caiX = -3.8;
        const caiZ = 0.8;
        addBox(eGroup, geometries, 5.2, 0.18, 0.28, caiX, ceilY2F - 0.22, caiZ - 2.46, mats.cinnabarWood);
        addBox(eGroup, geometries, 5.2, 0.18, 0.28, caiX, ceilY2F - 0.22, caiZ + 2.46, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.28, 0.18, 5.2, caiX - 2.46, ceilY2F - 0.22, caiZ, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.28, 0.18, 5.2, caiX + 2.46, ceilY2F - 0.22, caiZ, mats.cinnabarWood);
        addBox(eGroup, geometries, 5.3, 0.04, 5.3, caiX, ceilY2F - 0.125, caiZ, mats.sutraLapisBack);
        for (const [rOut, rIn, ringY, rMat] of [
          [2.32, 1.98, ceilY2F - 0.30, mats.gildedBronze],
          [1.92, 1.56, ceilY2F - 0.24, mats.cinnabarWood],
          [1.48, 1.12, ceilY2F - 0.19, mats.gildedBronze],
        ] as Array<[number, number, number, THREE.Material]>) {
          const octShape = new THREE.Shape();
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4 + Math.PI / 8;
            const px = Math.cos(a) * rOut;
            const py = Math.sin(a) * rOut;
            if (k === 0) octShape.moveTo(px, py);
            else octShape.lineTo(px, py);
          }
          octShape.closePath();
          const hole = new THREE.Path();
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4 + Math.PI / 8;
            const px = Math.cos(a) * rIn;
            const py = Math.sin(a) * rIn;
            if (k === 0) hole.moveTo(px, py);
            else hole.lineTo(px, py);
          }
          hole.closePath();
          octShape.holes.push(hole);
          const ringGeo = new THREE.ExtrudeGeometry(octShape, { depth: 0.12, bevelEnabled: false });
          ringGeo.rotateX(Math.PI * 0.5);
          geometries.push(ringGeo);
          const ringMesh = new THREE.Mesh(ringGeo, rMat);
          ringMesh.position.set(caiX, ringY, caiZ);
          eGroup.add(ringMesh);
        }
        // Central glowing gilded dome rosette inside octagonal caisson
        const domeGeo = new THREE.CylinderGeometry(0.32, 1.06, 0.24, 16);
        geometries.push(domeGeo);
        const domeMesh = new THREE.Mesh(domeGeo, mats.goldRoofTile);
        domeMesh.position.set(caiX, ceilY2F - 0.24, caiZ);
        eGroup.add(domeMesh);
        // Grand hanging octagonal palace lantern chandelier (`八角宫灯吊坠`) suspended from caisson center
        addBox(eGroup, geometries, 0.06, 0.72, 0.06, caiX, ceilY2F - 0.58, caiZ, mats.gildedBronze);
        const grandLanGeo = new THREE.CylinderGeometry(0.46, 0.36, 0.62, 8);
        geometries.push(grandLanGeo);
        const grandLan = new THREE.Mesh(grandLanGeo, mats.lanternGlow);
        grandLan.position.set(caiX, ceilY2F - 1.15, caiZ);
        eGroup.add(grandLan);
        addBox(eGroup, geometries, 0.68, 0.08, 0.68, caiX, ceilY2F - 0.84, caiZ, mats.gildedBronze);
        addBox(eGroup, geometries, 0.44, 0.10, 0.44, caiX, ceilY2F - 1.48, caiZ, mats.redLacquerLion);
        addBox(eGroup, geometries, 0.12, 0.32, 0.12, caiX, ceilY2F - 1.66, caiZ, mats.gildedBronze);

        // Flanking glowing silk palace lanterns across reading hall & stairwell arrival
        for (const [lx, lz] of [[-9.2, -2.0], [1.8, -2.0], [-9.2, 2.6], [1.8, 2.6], [11.2, -4.3]] as Array<[number, number]>) {
          addBox(eGroup, geometries, 0.04, 0.42, 0.04, lx, ceilY2F - 0.32, lz, mats.gildedBronze);
          const lGeo = new THREE.SphereGeometry(0.24, 12, 10);
          lGeo.scale(1, 1.16, 1);
          geometries.push(lGeo);
          const lantern = new THREE.Mesh(lGeo, mats.lanternGlow);
          lantern.position.set(lx, ceilY2F - 0.68, lz);
          eGroup.add(lantern);
          addBox(eGroup, geometries, 0.18, 0.08, 0.18, lx, ceilY2F - 0.96, lz, mats.gildedBronze);
        }
        // Balanced warm temple lighting illuminating both the reading floor AND the gilded coffered lotus ceiling!
        const light2FPositions: Array<[number, number, number, number]> = [
          [-7.5, ceilY2F - 1.15, 0.4, 5.2],
          [-3.8, ceilY2F - 1.65, 0.8, 6.0],
          [0.6, ceilY2F - 1.15, 0.4, 4.8],
          [11.0, ceilY2F - 1.0, -4.2, 4.4],
          [13.0, ceilY2F - 1.15, 0.4, 4.4],
        ];
        for (const [lx, ly, lz, inten] of light2FPositions) {
          const pLight = new THREE.PointLight(0xffe5b8, inten, 28, 1.25);
          pLight.position.set(lx, ly, lz);
          eGroup.add(pLight);
        }

        // 2F Refined Ming-Qing Carved Rosewood Scripture Cabinets (`明清紫檀雕花经橱`) matching upgraded 1F craftsmanship!
        const addCabinet2F = (
          name: string,
          cx: number,
          cz: number,
          w: number,
          d: number,
          rotY: number,
          colId: string,
        ) => {
          const gCab = new THREE.Group();
          gCab.name = name;
          gCab.position.set(cx, floor2Y, cz);
          gCab.rotation.y = rotY;
          eGroup.add(gCab);
          // Mandala painted dado plinth + satin rosewood waist molding + brass drawer pulls
          addBox(gCab, geometries, w, 0.72, d + 0.06, 0, 0.36, 0.02, mats.sutraDadoMandala, false, true);
          addBox(gCab, geometries, w + 0.06, 0.07, d + 0.12, 0, 0.74, 0.03, sa19.rosewoodMat);
          addBox(gCab, geometries, w + 0.08, 0.025, 0.04, 0, 0.78, d * 0.5 + 0.07, mats.gildedBronze);
          // Thin rosewood rear panel + open-front lapis-blue inner cubby backing
          addBox(gCab, geometries, w, 2.46, 0.07, 0, 1.95, -d * 0.5 + 0.035, sa19.rosewoodMat, false, true);
          addBox(gCab, geometries, w - 0.18, 2.34, 0.04, 0, 1.95, -d * 0.5 + 0.095, mats.sutraLapisBack);
          const nCols = Math.max(4, Math.floor((w - 0.4) / 1.15));
          for (let ci = 0; ci <= nCols; ci++) {
            const dx = -w * 0.5 + 0.1 + (ci / nCols) * (w - 0.2);
            addBox(gCab, geometries, 0.068, 2.42, d + 0.02, dx, 1.95, 0.02, sa19.rosewoodMat);
            if (ci < nCols) {
              const px = -w * 0.5 + 0.1 + ((ci + 0.5) / nCols) * (w - 0.2);
              addBox(gCab, geometries, 0.12, 0.12, 0.025, px, 0.38, d * 0.5 + 0.06, mats.gildedBronze);
            }
          }
          for (const [li, ly] of ([0.78, 1.38, 1.98, 2.58]).entries()) {
            addBox(gCab, geometries, w - 0.14, 0.055, d + 0.02, 0, ly, 0.02, sa19.rosewoodMat);
            addBox(gCab, geometries, w - 0.14, 0.022, 0.03, 0, ly, d * 0.5 + 0.035, mats.gildedBronze);
            const nBundles = Math.max(3, Math.floor((w - 0.5) / 0.80));
            for (let bi = 0; bi < nBundles; bi++) {
              const bx = -((nBundles - 1) * 0.5) * 0.76 + bi * 0.76;
              const pal = (li + bi) % 3;
              const bMat = pal === 0 ? sa19.brocaGoldMat : pal === 1 ? sa19.brocaIndigoMat : sa19.brocaCrimsonMat;
              addBox(gCab, geometries, 0.58, 0.44, d * 0.68, bx, ly + 0.248, 0.08, bMat);
              if ((li + bi) % 3 === 0) {
                const sGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.42, 8);
                sGeo.rotateZ(Math.PI * 0.5);
                geometries.push(sGeo);
                const sm = new THREE.Mesh(sGeo, mats.plasterWarm);
                sm.position.set(bx, ly + 0.50, 0.14);
                gCab.add(sm);
              }
            }
          }
          // Polychrome dragon cornice + gilded cap molding
          addBox(gCab, geometries, w + 0.22, 0.38, d + 0.18, 0, 3.37, 0.06, mats.sutraDragonCornice);
          addBox(gCab, geometries, w + 0.32, 0.08, d + 0.26, 0, 3.6, 0.08, mats.gildedBronze);
          const halfX = Math.abs(Math.cos(rotY)) > 0.5 ? w * 0.5 : d * 0.5;
          const halfZ = Math.abs(Math.cos(rotY)) > 0.5 ? d * 0.5 : w * 0.5;
          colliders.push(
            localBoxToWorldCollider(colId, entity.anchor, entity.rotYDeg, cx - halfX, cx + halfX, cz - halfZ, cz + halfZ, floor2Y, floor2Y + 3.6, "prop"),
          );
        };
        addCabinet2F("SUTRA_2F_CAB_N", -3.2, -uHalfZ + 0.64, 8.6, 0.64, 0, "COL_#19_2F_CAB_N");
        addCabinet2F("SUTRA_2F_CAB_E", 4.1, -uHalfZ + 0.64, 5.2, 0.64, 0, "COL_#19_2F_CAB_E");
        addCabinet2F("SUTRA_2F_CAB_W", -uHalfX + 0.64, 0, 8.4, 0.64, Math.PI * 0.5, "COL_#19_2F_CAB_W");
        addCabinet2F("SUTRA_2F_CAB_E2", uHalfX - 0.64, 0, 8.4, 0.64, -Math.PI * 0.5, "COL_#19_2F_CAB_E2");

        // 2F shelf header plaques mounted flush above each cabinet cornice
        addCalligraphyPlaque(eGroup, geometries, "宗派典籍 · 天台华严", 3.4, 0.58, -3.2, floor2Y + 3.84, -uHalfZ + 0.38, 0, mats, 0, true);
        addCalligraphyPlaque(eGroup, geometries, "注疏史传 · 文化", 3.1, 0.58, 4.1, floor2Y + 3.84, -uHalfZ + 0.38, 0, mats, 0, true);
        addCalligraphyPlaque(eGroup, geometries, "历代祖师著述", 3.2, 0.58, -uHalfX + 0.38, floor2Y + 3.84, 0, Math.PI * 0.5, mats, 0, true);
        addCalligraphyPlaque(eGroup, geometries, "律藏 · 史传续编", 3.2, 0.58, uHalfX - 0.38, floor2Y + 3.84, 0, -Math.PI * 0.5, mats, 0, true);

        // 2F Ming-Qing Rosewood & Gilded-Bronze Rolling Library Ladder (`二楼北壁紫檀滑轨书梯`)
        // Tracks across SUTRA_2F_CAB_N (clear of reading tables at z=0.8 & cushions at z=-0.5!)
        sa19.addRollingSutraLadder(eGroup, {
          name: "SUTRA_2F_ROLLING_LADDER",
          railCenterX: -3.2,
          railCenterZ: -uHalfZ + 0.96 + 0.11,
          railLength: 8.3,
          railY: floor2Y + 3.12,
          floorY: floor2Y + 0.04,
          outAxis: "+Z",
          parkOffset: 1.4, // parks at x=-1.8 directly in front of the golden scripture bays!
          ladderW: 0.56,
          leanDist: 0.88,
          steps: 9,
          colId: "COL_#19_2F_LADDER",
        });

        // Two serene 2F carved reading / sutra-copying tables (`抄经案`) with open scrolls, incense & cushions
        for (const [tx, tz] of [[-7.2, 0.8], [-0.4, 0.8]] as const) {
          addBox(eGroup, geometries, 3.2, 0.1, 1.05, tx, floor2Y + 0.78, tz, mats.cinnabarWood, false, true);
          for (const lx of [-1.35, 1.35]) {
            for (const lz of [-0.38, 0.38]) {
              addBox(eGroup, geometries, 0.1, 0.76, 0.1, tx + lx, floor2Y + 0.38, tz + lz, mats.darkTimber);
            }
          }
          addBox(eGroup, geometries, 0.76, 0.06, 0.52, tx - 0.55, floor2Y + 0.86, tz, mats.plasterWarm);
          addBox(eGroup, geometries, 0.58, 0.06, 0.44, tx + 0.6, floor2Y + 0.86, tz, mats.sutraGoldBundle);
          const censerGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.16, 10);
          geometries.push(censerGeo);
          const censer = new THREE.Mesh(censerGeo, mats.gildedBronze);
          censer.position.set(tx, floor2Y + 0.91, tz - 0.25);
          eGroup.add(censer);
          colliders.push(
            localBoxToWorldCollider(`COL_#19_2F_TABLE_${tx}`, entity.anchor, entity.rotYDeg, tx - 1.65, tx + 1.65, tz - 0.58, tz + 0.58, floor2Y, floor2Y + 0.95, "prop"),
          );
        }
        addPrayerCushions(eGroup, geometries, [[-7.2, 2.0], [-0.4, 2.0], [-7.2, -0.5], [-0.4, -0.5]], floor2Y + 0.05, mats, "sit", "阅经蒲团");

        addEntasisPeristyle(
          eGroup, geometries, uW + 0.44, uD + 0.44, floor2H, floor2Y, mats, 0.24, true, false,
          { idPrefix: "#19_2F", anchor: entity.anchor, rotYDeg: entity.rotYDeg, colliders },
          3.2,
        );
        // Pale-gold woven diamond clerestory band high across 2nd-floor bays
        addBox(eGroup, geometries, uW + 0.08, 0.65, 0.14, 0, floor2Y + floor2H - 0.65, uD * 0.5 + 0.08, mats.goldRoofTile);
        addBox(eGroup, geometries, uW + 0.08, 0.65, 0.14, 0, floor2Y + floor2H - 0.65, -(uD * 0.5 + 0.08), mats.goldRoofTile);
        buildFourSidedDougongRing(eGroup, geometries, uW, uD, floor2Y + floor2H - 0.12, mats, {
          style: "double-ang",
          scale: 0.82,
          stepM: 2.8,
          architraveMat: mats.xuanziFrieze,
          includeGiltTrim: true,
          disposeFns: extraDisposeFns,
        });
        for (const side of [-1, 1] as const) {
          for (const wx of [-uW * 0.34, -uW * 0.16, uW * 0.16, uW * 0.34]) {
            const bayW = Math.abs(wx) < uW * 0.2 ? 2.58 : 2.86;
            addSixPanelCarvedWindow(wx, floor2Y + 0.96, side * (uD * 0.5 + 0.08), bayW, 2.16, "Z");
          }
          for (const wz of [-uD * 0.28, uD * 0.28]) {
            addSixPanelCarvedWindow(side * (uW * 0.5 + 0.08), floor2Y + 0.96, wz, 2.52, 2.16, "X");
          }
        }
        // Royal-blue & gold horizontal plaque (`閣 經 藏`) lifted cleanly above the south balcony doorway + vertical couplets flanking the 5.4m doorway!
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 5.2, 1.15, 0, floor2Y + 3.72, uD * 0.5 + 0.42, 0, mats, 0.06, true);
        addPillarCouplets(eGroup, geometries, "#19", 3.15, floor2Y + 1.18, 3.06, uD * 0.5 + 0.46, mats);

        // 5) Upper warm orange-gold glazed xieshan roof w/ Minnan upturned swallowtail corners!
        addLegacyCurvedHallRoof(eGroup, geometries, uW + 0.9, uD + 0.9, roofH, floor2Y + floor2H, 2.15, mats.sutraOrangeRoofTile, mats, "xieshan", false, occluders);
      } else {
        // Distinct roof tile color by hall archetype: #19/#08 emerald jade, #01/#02/#03/#04/#09/#18 golden imperial, #05/#06/#07/#12/#14/#28M quiet slate
        const hallRoofMat =
          entity.id === "#08"
            ? mats.greenRoofTile
            : entity.id === "#09" || entity.id === "#18"
              ? mats.goldRoofTile
              : mats.greyRoofTile;
        addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 1.6, hallRoofMat, mats, hallRoofStyle, doubleEave, occluders);
      }

      // Hall-specific exterior architectural signature elements differentiating paired & adjacent halls:
      if (entity.id === "#09") {
        // Grand outdoor bronze roofed incense burner in front of #09 普贤殿 (facing west toward VR11-E1 courtyard!)
        const riserCount09 = Math.max(3, Math.round(stH / 0.16));
        const stairRun09 = Math.min(2.0, riserCount09 * 0.3);
        const burnerZ09 = stD * 0.5 + stairRun09 + 6.5;
        addBronzeRoofedIncenseBurner(eGroup, geometries, 0, 0, burnerZ09, mats);
        colliders.push(
          localBoxToWorldCollider("COL_#09_BURNER", entity.anchor, entity.rotYDeg, -2.15, 2.15, burnerZ09 - 1.15, burnerZ09 + 1.15, 0, 3.6, "prop"),
        );
        const stand09 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, burnerZ09 + 2.2);
        const target09 = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 1.2, burnerZ09);
        offeringStations.push({
          id: "STATION_#09_BURNER",
          hallId: "#09",
          hallName: "普贤殿前大香炉",
          kind: "summit-censer",
          standPos: stand09,
          targetPos: target09,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      } else if (entity.id === "#08") {
        // #08 药师殿: raised emerald clerestory monitor lantern (`采光气楼`) seated cleanly above ridge
        const monBotY = stH + wallH + roofH * 0.62;
        const monEaveY = stH + wallH + roofH + 0.25;
        const monH = Math.max(1.4, monEaveY - monBotY);
        addBox(eGroup, geometries, bw * 0.44, monH - 0.14, 3.8, 0, monBotY + (monH - 0.14) * 0.5, 0, mats.windowBacking);
        addBox(eGroup, geometries, bw * 0.46, 0.24, 4.0, 0, monEaveY - 0.06, 0, mats.darkTimber);
        addLegacyCurvedHallRoof(eGroup, geometries, bw * 0.46, 4.0, 1.8, monEaveY, 0.55, mats.greenRoofTile, mats, "xuanshan", false, occluders);
      } else if (entity.id === "#14") {
        // #14 罗汉堂: raised central square daylight lantern pavilion (`中央攒尖采光天窗阁`) crowning hall cleanly ABOVE ridge
        const lanBotY = stH + wallH + roofH * 0.48;
        const lanEaveY = stH + wallH + roofH + 0.28;
        const lanH = Math.max(2.2, lanEaveY - lanBotY);
        const lanMidY = lanEaveY - 1.15;
        addBox(eGroup, geometries, 8.6, lanH, 8.6, 0, lanBotY + lanH * 0.5, 0, mats.wallOchreHall, true, true, occluders);
        for (const side of [-1, 1] as const) {
          addFramedLatticeWindow(eGroup, geometries, 4.8, 1.35, 0.24, 0, lanMidY, side * 4.34, "Z", mats, 5, 2);
          addFramedLatticeWindow(eGroup, geometries, 4.8, 1.35, 0.24, side * 4.34, lanMidY, 0, "X", mats, 5, 2);
        }
        const cap14 = createCurvedCuanshanRoof(4.8, 4.8, lanEaveY, 3.2, 1.35, 0.36, 0.26);
        mountRoofPack(eGroup, geometries, cap14, mats.greyRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);
      } else if (entity.id === "#18") {
        // #18 法堂: wide 3-bay projecting front lecture portico (`抱厦`) widened cleanly around 5.2m entrance
        const pW = 14.0;
        const pD = 1.65;
        const pOverhang = 0.34;
        const pColH = wallH * 0.78;
        const pBeamY = stH + pColH - 0.14;
        const pColGeo = createEntasisColumnGeometry(0.3, pColH, 0.9, 10);
        geometries.push(pColGeo);
        for (const px of [-6.35, -3.35, 3.35, 6.35]) {
          const pc = new THREE.Mesh(pColGeo, mats.cinnabarWood);
          pc.position.set(px, stH, bd * 0.5 + 1.95);
          eGroup.add(pc);
          addBox(eGroup, geometries, 0.78, 0.28, 0.78, px, stH + 0.14, bd * 0.5 + 1.95, mats.whiteMarble);
        }
        addBox(eGroup, geometries, pW, 0.38, 0.44, 0, pBeamY, bd * 0.5 + 1.95, mats.cinnabarWood);
        const ftPortico = new THREE.Group();
        ftPortico.position.set(0, 0, bd * 0.5 + pD * 0.5 + pOverhang * 1.125 + 0.08);
        eGroup.add(ftPortico);
        addLegacyCurvedHallRoof(ftPortico, geometries, pW + 0.2, pD, 0.85, stH + pColH + 0.02, pOverhang, mats.goldRoofTile, mats, "juanshan", false, occluders);
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 3.8, 1.16, 0, stH + 5.75, bd * 0.5 + 2.3, 0, mats);
        addPillarCouplets(eGroup, geometries, "#18", 3.35, stH + 0.95, 4.2, bd * 0.5 + 2.32, mats);
      } else if (entity.id === "#07") {
        // #07 伽蓝殿: bold cinnabar martial portal tie-beam widened cleanly around 5.2m entrance
        for (const sx of [-3.35, 3.35]) {
          addBox(eGroup, geometries, 0.42, wallH - 0.1, 0.42, sx, stH + wallH * 0.5, bd * 0.5 + 0.85, mats.cinnabarWood);
        }
        addBox(eGroup, geometries, 7.5, 0.48, 0.46, 0, stH + wallH - 0.42, bd * 0.5 + 0.85, mats.gildedBronze);
        addPillarCouplets(eGroup, geometries, "#07", 3.35, stH + 0.85, 3.05, bd * 0.5 + 1.12, mats);
      }

      // Project stairs cleanly OUTWARD from the stylobate edge (never buried inside whiteMarble!)
      const riserCount = Math.max(3, Math.round(stH / 0.16));
      const stairRun = Math.min(2.0, riserCount * 0.3);
      const stairW = doorW + 0.8;
      addAxisStepsLocalZ(
        eGroup, geometries, 0, stairW,
        stD * 0.5 + stairRun, 0, stD * 0.5, stH,
        riserCount, mats.stairTread, walkables,
        `WALK_STEPS_${entity.id}`, `${deitySpec.plaque}台阶`, entity.anchor, entity.rotYDeg, 8,
      );
      if (["#04", "#05", "#05W", "#18", "#19"].includes(entity.id)) {
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.32, stH + 0.16, stairRun + 0.22, side * (stairW * 0.5 + 0.18), (stH + 0.16) * 0.5, stD * 0.5 + stairRun * 0.5, mats.whiteMarble, false, true);
        }
      }
      const fA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW * 0.5, 0, -stD * 0.5);
      const fB = localPtToWorld(entity.anchor, entity.rotYDeg, stW * 0.5, 0, stD * 0.5);
      walkables.push(
        makeRectWalkable({
          id: `WALK_INTERIOR_${entity.id}`,
          label: `${deitySpec.plaque}室内`,
          priority: 6,
          kind: "interior",
          minX: Math.min(fA[0], fB[0]),
          maxX: Math.max(fA[0], fB[0]),
          minZ: Math.min(fA[2], fB[2]),
          maxZ: Math.max(fA[2], fB[2]),
          yFn: () => ay + stH,
        }),
      );
      const doorProbePt = localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH, bd * 0.5);
      portalProbes.push({
        buildingId: entity.id,
        label: `${deitySpec.plaque}正门`,
        x: doorProbePt[0],
        z: doorProbePt[2],
        expectedY: ay + stH,
        radiusM: 0.45,
      });
      zoneNames.push({
        id: `Z-${entity.id}`,
        name: deitySpec.plaque,
        minX: Math.min(fA[0], fB[0]) + 0.5,
        maxX: Math.max(fA[0], fB[0]) - 0.5,
        minZ: Math.min(fA[2], fB[2]) + 0.5,
        maxZ: Math.max(fA[2], fB[2]) - 0.5,
        priority: 6,
      });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // #23 莲池水榭: authentic OPEN-SIDED Jiangnan waterside pavilion (`临水敞轩卷棚水榭`), NOT a 4-walled temple box!
    if (entity.id === "#23") {
      const bw23 = entity.bodySize.width;
      const bd23 = entity.bodySize.depth;
      const bh23 = entity.bodySize.height;
      const stH23 = entity.stylobate?.height ?? 0.45;
      const stW23 = entity.stylobate?.width ?? bw23 + 2.4;
      const stD23 = entity.stylobate?.depth ?? bd23 + 2.4;
      const roofH23 = 3.1;
      const wallH23 = Math.max(3.6, bh23 - stH23 - roofH23);
      addBox(eGroup, geometries, stW23, stH23, stD23, 0, stH23 * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw23 - 0.2, 0.08, bd23 - 0.2, 0, stH23 + 0.04, 0, mats.darkTimber);
      // Stone support piers hugging the pond edge
      for (const sx of [-bw23 * 0.42, 0, bw23 * 0.42]) {
        for (const sz of [-bd23 * 0.42, bd23 * 0.42]) {
          addBox(eGroup, geometries, 0.72, stH23 + 0.6, 0.72, sx, stH23 * 0.5 - 0.28, sz, mats.mountainGranite);
        }
      }
      // Slender dark-timber open colonnade (NO enclosing side walls!)
      const colGeo23 = createEntasisColumnGeometry(0.18, wallH23, 0.9, 8);
      geometries.push(colGeo23);
      for (const px of [-bw23 * 0.44, -bw23 * 0.16, bw23 * 0.16, bw23 * 0.44]) {
        for (const pz of [-bd23 * 0.42, bd23 * 0.42]) {
          const col = new THREE.Mesh(colGeo23, mats.darkTimber);
          col.position.set(px, stH23 + 0.06, pz);
          eGroup.add(col);
        }
      }
      // Carved open vertical-spindle `美人靠` lakeside bench railings on west, east & north open water edges!
      const addMeirenkao = (x0: number, z0: number, x1: number, z1: number) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const rg = new THREE.Group();
        rg.position.set((x0 + x1) * 0.5, stH23 + 0.06, (z0 + z1) * 0.5);
        rg.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
        eGroup.add(rg);
        addBox(rg, geometries, len, 0.12, 0.46, 0, 0.42, 0, mats.cinnabarWood); // bench seat plank
        addBox(rg, geometries, len, 0.1, 0.14, 0, 0.92, 0, mats.cinnabarWood); // top backrest rail
        const count = Math.max(4, Math.round(len / 0.72));
        for (let i = 0; i <= count; i++) {
          addBox(rg, geometries, 0.07, 0.94, 0.09, -len * 0.5 + (i / count) * len, 0.47, 0, mats.cinnabarWood);
        }
      };
      addMeirenkao(-bw23 * 0.44, -bd23 * 0.42, bw23 * 0.44, -bd23 * 0.42);
      addMeirenkao(-bw23 * 0.44, -bd23 * 0.42, -bw23 * 0.44, bd23 * 0.42);
      addMeirenkao(bw23 * 0.44, -bd23 * 0.42, bw23 * 0.44, bd23 * 0.42);
      // Graceful low carved lattice moon-gate entry screen on south approach face keeping doorway open
      const dW23 = 3.2;
      addBox(eGroup, geometries, (bw23 - dW23) * 0.5 - 0.4, 0.14, 0.18, -(dW23 * 0.5 + (bw23 - dW23) * 0.25), stH23 + 1.0, bd23 * 0.42, mats.cinnabarWood);
      addBox(eGroup, geometries, (bw23 - dW23) * 0.5 - 0.4, 0.14, 0.18, dW23 * 0.5 + (bw23 - dW23) * 0.25, stH23 + 1.0, bd23 * 0.42, mats.cinnabarWood);
      addBox(eGroup, geometries, (bw23 - dW23) * 0.5 - 0.4, 0.45, 0.16, -(dW23 * 0.5 + (bw23 - dW23) * 0.25), stH23 + 0.28, bd23 * 0.42, mats.darkTimber);
      addBox(eGroup, geometries, (bw23 - dW23) * 0.5 - 0.4, 0.45, 0.16, dW23 * 0.5 + (bw23 - dW23) * 0.25, stH23 + 0.28, bd23 * 0.42, mats.darkTimber);
      // Perimeter top tie-beams (`额枋`) + corner `雀替` braces framing open lakeside bays!
      addBox(eGroup, geometries, bw23 - 0.4, 0.28, 0.34, 0, stH23 + wallH23 - 0.12, bd23 * 0.42, mats.darkTimber);
      addBox(eGroup, geometries, bw23 - 0.4, 0.28, 0.34, 0, stH23 + wallH23 - 0.12, -bd23 * 0.42, mats.darkTimber);
      addBox(eGroup, geometries, 0.34, 0.28, bd23 - 0.4, -bw23 * 0.44, stH23 + wallH23 - 0.12, 0, mats.darkTimber);
      addBox(eGroup, geometries, 0.34, 0.28, bd23 - 0.4, bw23 * 0.44, stH23 + wallH23 - 0.12, 0, mats.darkTimber);
      for (const qx of [-bw23 * 0.44, -bw23 * 0.16, bw23 * 0.16, bw23 * 0.44]) {
        addBox(eGroup, geometries, 0.65, 0.26, 0.14, qx, stH23 + wallH23 - 0.36, bd23 * 0.42, mats.gildedBronze);
      }
      doorSpecs.push({
        id: "DOOR_#23_S",
        buildingId: "#23",
        label: "莲池水榭正门",
        worldCenter: localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH23, bd23 * 0.42),
        rotYDeg: entity.rotYDeg,
        widthM: dW23,
        heightM: Math.min(3.1, wallH23 - 0.5),
        thicknessM: 0.08,
        initialOpen: true,
        swingDir: -1,
        style: "lattice",
      });
      // Tea table & 4 stools inside open pavilion overlooking lotus pond
      addBox(eGroup, geometries, 2.2, 0.72, 1.15, 0, stH23 + 0.4, 0, mats.darkTimber);
      for (const [sx, sz] of [[-1.55, 0], [1.55, 0], [0, -1.05], [0, 1.05]]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.46, 8), mats.whiteMarble);
        geometries.push(st.geometry);
        st.position.set(sx, stH23 + 0.28, sz);
        eGroup.add(st);
      }
      addCalligraphyPlaque(eGroup, geometries, "莲池水榭", 2.8, 0.84, 0, stH23 + wallH23 - 0.65, bd23 * 0.42 + 0.34, 0, mats);
      // Graceful curved ridgeless emerald-jade `卷棚顶` (`juanshan`) roof!
      addLegacyCurvedHallRoof(eGroup, geometries, bw23, bd23, roofH23, stH23 + wallH23, 1.55, mats.greenRoofTile, mats, "juanshan", false, occluders);
      addAxisStepsLocalZ(
        eGroup, geometries, 0, 3.6, stD23 * 0.5 + 1.0, 0, stD23 * 0.5, stH23,
        3, mats.stairTread, walkables, "WALK_STEPS_#23", "莲池水榭台阶", entity.anchor, entity.rotYDeg, 8,
      );
      const pA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW23 * 0.5, 0, -stD23 * 0.5);
      const pB = localPtToWorld(entity.anchor, entity.rotYDeg, stW23 * 0.5, 0, stD23 * 0.5);
      walkables.push(
        makeRectWalkable({
          id: "WALK_INTERIOR_#23", label: "莲池水榭室内", priority: 6, kind: "interior",
          minX: Math.min(pA[0], pB[0]), maxX: Math.max(pA[0], pB[0]),
          minZ: Math.min(pA[2], pB[2]), maxZ: Math.max(pA[2], pB[2]), yFn: () => ay + stH23,
        }),
      );
      colliders.push(
        localBoxToWorldCollider("COL_#23_N", entity.anchor, entity.rotYDeg, -bw23 * 0.46, bw23 * 0.46, -bd23 * 0.44, -bd23 * 0.38, stH23, stH23 + 1.0, "guardrail"),
        localBoxToWorldCollider("COL_#23_W", entity.anchor, entity.rotYDeg, -bw23 * 0.46, -bw23 * 0.4, -bd23 * 0.44, bd23 * 0.44, stH23, stH23 + 1.0, "guardrail"),
        localBoxToWorldCollider("COL_#23_E", entity.anchor, entity.rotYDeg, bw23 * 0.4, bw23 * 0.46, -bd23 * 0.44, bd23 * 0.44, stH23, stH23 + 1.0, "guardrail"),
      );
      zoneNames.push({
        id: "Z-#23", name: "莲池水榭",
        minX: Math.min(pA[0], pB[0]) + 0.3, maxX: Math.max(pA[0], pB[0]) - 0.3,
        minZ: Math.min(pA[2], pB[2]) + 0.3, maxZ: Math.max(pA[2], pB[2]) - 0.3, priority: 6,
      });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 15. ALL REMAINING BUILDINGS (#13,#15,#16,#17,#20,#21,#22,#33,#34,#35,#42,#28S01..S10)
    //     Roof types differentiated by function:
    //     - #16/#22 refectory & kitchen: `yingshan` (`硬山顶` with stepped fire-gable parapets)
    //     - #13/#17/#35 guest/monk quarters & tea house: `juanshan` (`卷棚顶` curved ridgeless roof)
    //     - #15/#20/#21/#28S cottages: `xuanshan` (`悬山顶`)
    // ------------------------------------------------------------
    const bw = entity.bodySize.width;
    const bd = entity.bodySize.depth;
    const bh = entity.bodySize.height;
    const stH = entity.stylobate?.height ?? 0.5;
    const stW = entity.stylobate?.width ?? bw + 2.2;
    const stD = entity.stylobate?.depth ?? bd + 2.2;
    const isGolden = GOLDEN_HALL_IDS.has(entity.id);
    const roofH = Math.max(2.0, Math.min(5.2, (bh - stH) * 0.44));
    const wallH = Math.max(3.8, bh - stH - roofH);
    const isCottage = entity.id.startsWith("#28S");
    const wallT = isCottage ? 0.28 : 0.4;
    const shortTitle = entity.name.replace(/（.*?）/g, "").trim();

    addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
    addBox(eGroup, geometries, bw - 0.35, 0.036, bd - 0.35, 0, stH + 0.018, 0, mats.jinzhuanFloor);

    // Widened inviting doorways across all dispersed courtyard halls & retreat cottages
    const doorW = isCottage
      ? Math.min(3.4, Math.max(2.9, bw * 0.38))
      : Math.min(5.8, Math.max(3.8, bw * 0.34));
    const doorH = Math.min(4.0, wallH * 0.82);
    const wMat = pickBuildingWallMat(entity.id, mats);
    buildSlottedWallZ(
      eGroup, geometries, bd * 0.5, bw, wallH, wallT, stH,
      [{
        cx: 0,
        w: doorW,
        h: doorH,
        doorId: `DOOR_${entity.id}_S`,
        doorLabel: `${shortTitle}正门`,
        initialOpen: true,
        swingDir: -1,
        bifold: false,
        sixPanel: doorW >= 2.6,
        flatFold: true,
        style: "carved-lattice",
      }],
      wMat,
      mats.cinnabarWood,
      entity.anchor,
      entity.rotYDeg,
      `${entity.id}_S`,
      colliders,
      mats,
      doorSpecs,
      entity.id,
      occluders,
    );
    // Solid opaque back, west, east walls + world-space colliders
    addBox(eGroup, geometries, bw, wallH, wallT, 0, stH + wallH * 0.5, -bd * 0.5, wMat, true, true, occluders);
    addBox(eGroup, geometries, wallT, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, wMat, true, true, occluders);
    addBox(eGroup, geometries, wallT, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, wMat, true, true, occluders);
    if (entity.id === "#35" || entity.id === "#42") {
      buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, wallH, wallT, mats, {
        southDoorHalfW: doorW * 0.5 + 0.65,
        baySpacing: 4.8,
        mullionCols: 3,
        mullionRows: 2,
        winHeightRatio: 0.42,
      });
    }
    colliders.push(
      localBoxToWorldCollider(`COL_${entity.id}_N`, entity.anchor, entity.rotYDeg, -bw * 0.5, bw * 0.5, -bd * 0.5 - wallT * 0.55, -bd * 0.5 + wallT * 0.55, stH, stH + wallH, "wall"),
      localBoxToWorldCollider(`COL_${entity.id}_W`, entity.anchor, entity.rotYDeg, -bw * 0.5 - wallT * 0.55, -bw * 0.5 + wallT * 0.55, -bd * 0.5, bd * 0.5, stH, stH + wallH, "wall"),
      localBoxToWorldCollider(`COL_${entity.id}_E`, entity.anchor, entity.rotYDeg, bw * 0.5 - wallT * 0.55, bw * 0.5 + wallT * 0.55, -bd * 0.5, bd * 0.5, stH, stH + wallH, "wall"),
    );

    // Distinct warm-ivory interior wall liners + functional furniture + exposed timber interior roof structure!
    addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, wallT, stH, mats);
    addFunctionalInteriorProps(eGroup, geometries, entity.id, bw, bd, stH, mats, entity.anchor, entity.rotYDeg, colliders);
    addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats);

    addBox(eGroup, geometries, bw + 0.35, 0.24, bd + 0.35, 0, stH + wallH - 0.12, 0, mats.darkTimber);
    if (!isCottage) {
      addExteriorStoneDadoAndFrieze(eGroup, geometries, bw, bd, stH, wallH, mats, { wallThick: wallT, dadoH: 0.46, friezeH: 0.34, friezeTopDrop: 0.26 });
    }
    addEntasisPeristyle(eGroup, geometries, bw + 0.65, bd + 0.65, wallH, stH, mats, isCottage ? 0.16 : 0.22, true, false, {
      idPrefix: entity.id,
      anchor: entity.anchor,
      rotYDeg: entity.rotYDeg,
      colliders,
    }, Math.max(2.8, doorW * 0.5 + 0.75));
    const secRoofMat = isGolden ? mats.goldRoofTile : mats.greyRoofTile;
    const secRoofStyle: V93RoofStyle =
      entity.id === "#16" || entity.id === "#22"
        ? "yingshan"
        : entity.id === "#13" || entity.id === "#17" || entity.id === "#35"
          ? "juanshan"
          : "xuanshan";
    addLegacyCurvedHallRoof(
      eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 1.25,
      secRoofMat, mats,
      secRoofStyle,
      false,
      occluders,
    );
    if (!isCottage && shortTitle.length <= 6) {
      addCalligraphyPlaque(eGroup, geometries, shortTitle, Math.min(2.8, bw * 0.42), 0.80, 0, Math.min(stH + wallH - 0.82, stH + doorH + 0.52), bd * 0.5 + 0.36, 0, mats);
    }

    const riserCount = Math.max(2, Math.round(stH / 0.16));
    const secStairRun = Math.min(1.8, riserCount * 0.3);
    addAxisStepsLocalZ(
      eGroup, geometries, 0, Math.min(bw - 0.8, doorW + 0.9),
      stD * 0.5 + secStairRun, 0, stD * 0.5, stH,
      riserCount, mats.stairTread, walkables,
      `WALK_STEPS_${entity.id}`, `${shortTitle}台阶`, entity.anchor, entity.rotYDeg, 8,
    );

    const fA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW * 0.5, 0, -stD * 0.5);
    const fB = localPtToWorld(entity.anchor, entity.rotYDeg, stW * 0.5, 0, stD * 0.5);
    walkables.push(
      makeRectWalkable({
        id: `WALK_INTERIOR_${entity.id}`,
        label: `${shortTitle}室内`,
        priority: 6,
        kind: "interior",
        minX: Math.min(fA[0], fB[0]),
        maxX: Math.max(fA[0], fB[0]),
        minZ: Math.min(fA[2], fB[2]),
        maxZ: Math.max(fA[2], fB[2]),
        yFn: () => ay + stH,
      }),
    );
    zoneNames.push({
      id: `Z-${entity.id}`,
      name: shortTitle,
      minX: Math.min(fA[0], fB[0]) + 0.3,
      maxX: Math.max(fA[0], fB[0]) - 0.3,
      minZ: Math.min(fA[2], fB[2]) + 0.3,
      maxZ: Math.max(fA[2], fB[2]) - 0.3,
      priority: 6,
    });

    group.add(eGroup);
    builtEntityIds.push(entity.id);
  }

  // Mount 8 extra varied closed memorial pagodas expanding the north Pagoda Forest (11 pagodas total!)
  for (const pg of V93_EXTRA_PAGODAS) {
    const pgGroup = new THREE.Group();
    pgGroup.name = `ENTITY_${pg.id}`;
    const py = bundle.getTerrainY(pg.x, pg.z);
    pgGroup.position.set(pg.x, py, pg.z);
    buildClosedPagoda(
      pgGroup,
      geometries,
      pg.id,
      [pg.x, py, pg.z],
      pg.width,
      pg.height,
      pg.tiers,
      pg.style,
      pg.tone,
      mats,
      colliders,
      occluders,
    );
    hallLabels.push({
      id: pg.id,
      name: pg.name,
      x: pg.x,
      y: py + pg.height + 1.4,
      z: pg.z,
      maxDistM: 70,
    });
    group.add(pgGroup);
    builtEntityIds.push(pg.id);
  }

  group.updateMatrixWorld(true);
  const tmpSeatVec = new THREE.Vector3();
  const tmpSeatDir = new THREE.Vector3();
  // Explicitly separate all seats into worship kneeling ("跪拜") in front of statues/altars vs meditation ("静修")!
  const WORSHIP_KNEEL_HALL_IDS = new Set([
    "ENTITY_#02",
    "ENTITY_#03",
    "ENTITY_#04",
    "ENTITY_#05",
    "ENTITY_#05W",
    "ENTITY_#06",
    "ENTITY_#07",
    "ENTITY_#08",
    "ENTITY_#09",
    "ENTITY_#14",
    "ENTITY_#15",
  ]);
  for (let i = 0; i < pendingSeats.length; i++) {
    const ps = pendingSeats[i];
    const isWorshipKneel = WORSHIP_KNEEL_HALL_IDS.has(ps.hallId);
    const finalKind: "kneel" | "sit" = isWorshipKneel ? "kneel" : "sit";
    const finalLabel = isWorshipKneel
      ? "礼拜蒲团"
      : ps.label.includes("石凳")
        ? ps.label
        : "静修蒲团";
    tmpSeatVec.set(ps.lx, ps.ly, ps.lz).applyMatrix4(ps.parent.matrixWorld);
    tmpSeatDir.set(-Math.sin(ps.localYawRad), 0, -Math.cos(ps.localYawRad)).transformDirection(ps.parent.matrixWorld);
    const yawDeg = THREE.MathUtils.radToDeg(Math.atan2(-tmpSeatDir.x, -tmpSeatDir.z));
    seatSpots.push({
      id: `SEAT_${i}_${finalKind}`,
      kind: finalKind,
      hallId: ps.hallId,
      label: finalLabel,
      x: Number(tmpSeatVec.x.toFixed(3)),
      y: Number(tmpSeatVec.y.toFixed(3)),
      z: Number(tmpSeatVec.z.toFixed(3)),
      yawDeg: Number(yawDeg.toFixed(1)),
    });
  }
  activePendingSeats = null;

  const occluderBoxes: THREE.Box3[] = [];
  for (let i = 0; i < occluders.length; i++) {
    const box = new THREE.Box3().setFromObject(occluders[i]);
    if (!box.isEmpty()) occluderBoxes.push(box);
  }

  const excludeAnimated = new Set<THREE.Object3D>();
  if (waterMesh) excludeAnimated.add(waterMesh);
  if (lotusPads) excludeAnimated.add(lotusPads);
  if (bellGroup) excludeAnimated.add(bellGroup);
  if (strikerGroup) excludeAnimated.add(strikerGroup);

  const buildingBatch = batchStaticMeshesByMaterial(
    group,
    excludeAnimated,
    "V92_BUILDINGS_BATCH",
  );

  return {
    group,
    builtEntityIds,
    walkables,
    colliders,
    doorSpecs,
    occluders,
    occluderBoxes,
    portalProbes,
    offeringStations,
    seatSpots,
    hallLabels,
    zoneNames,
    bellAssembly: { bellGroup, strikerGroup },
    waterMesh,
    lotusPads,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      buildingBatch.mergedGeometries.forEach((g) => g.dispose());
      extraDisposeFns.forEach((fn) => fn());
    },
  };
}
