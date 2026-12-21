import * as THREE from "three";
import {
  buildDougongSystem,
  createEntasisColumnGeometry,
  createStoneZhuchuPlinthGeometry,
  createWangzhuNewelPostGeometry,
  type DougongPlacement,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import {
  createCurvedCuanshanRoof,
  createOctagonalPagodaEaveTier,
  type CurvedRoofPack,
} from "@/v74Temple/v74RoofEnhancer";
import {
  createSolidCurvedDoubleEaveSkirt,
  createSolidCurvedXieshanRoof,
} from "./v92RoofStructure";
import {
  V93_EXTRA_PAGODAS,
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
import type { V92ConstructionBundle } from "../data/errataDataLoader";
import type { V92EntityRecord } from "../types/v92Types";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92OfferingStationSpec } from "./v92Interactions";
import type { V92DoorSpec } from "./v92DoorSystem";
import {
  evaluateStairStepTopY,
  makeRectWalkable,
  type V92CollisionBox,
  type V92HallLabelAnchor,
  type V92PortalClearanceProbe,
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
  "#06": { plaque: "祖师殿", archetype: "bodhidharma-patriarch", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#07": { plaque: "伽蓝殿", archetype: "guangong-sangharama", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#08": { plaque: "药师殿", archetype: "bhaisajyaguru-medicine", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#09": { plaque: "普贤殿", archetype: "manjusri-wisdom", scale: 1.95, hasOffering: true, initialDoorOpen: true },
  "#12": { plaque: "禅修堂", archetype: "chan-sandalwood-buddha", scale: 1.8, hasOffering: true, initialDoorOpen: true },
  "#14": { plaque: "罗汉堂", archetype: "arhat-dragon-tamer", scale: 1.75, hasOffering: false, initialDoorOpen: true },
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
  if (["#01", "#02", "#03", "#18", "#19"].includes(entityId)) {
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
  const inset = wallThick * 0.5 + linerT * 0.5 + 0.015;
  const innerW = Math.max(0.4, bw - wallThick - 0.08);
  const innerD = Math.max(0.4, bd - wallThick - 0.08);
  const h = Math.max(0.5, wallH - 0.08);
  const cy = baseY + wallH * 0.5;
  if (includeFaces.n) {
    addBox(parent, geometries, innerW, h, linerT, 0, cy, zOffset - bd * 0.5 + inset, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.s) {
    addBox(parent, geometries, innerW, h, linerT, 0, cy, zOffset + bd * 0.5 - inset, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.w) {
    addBox(parent, geometries, linerT, h, innerD, -bw * 0.5 + inset, cy, zOffset, mats.wallInteriorWarm, false, true);
  }
  if (includeFaces.e) {
    addBox(parent, geometries, linerT, h, innerD, bw * 0.5 - inset, cy, zOffset, mats.wallInteriorWarm, false, true);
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
  const frameD = depth + 0.1;
  // Warm dimmed aged parchment backing recessed flush inside wall plane
  addBox(wg, geometries, w - frameT * 1.4, h - frameT * 1.4, depth - 0.02, 0, 0, 0, mats.windowBacking);
  // Outer dark-timber jambs, lintel & bottom sill rail
  addBox(wg, geometries, frameT, h, frameD, -w * 0.5 + frameT * 0.5, 0, 0, mats.darkTimber);
  addBox(wg, geometries, frameT, h, frameD, w * 0.5 - frameT * 0.5, 0, 0, mats.darkTimber);
  addBox(wg, geometries, w + 0.08, frameT, frameD + 0.04, 0, h * 0.5 - frameT * 0.5, 0, mats.darkTimber);
  addBox(wg, geometries, w + 0.16, frameT * 1.15, frameD + 0.12, 0, -h * 0.5 + frameT * 0.4, 0, mats.stoneRailing);

  // Inner dark-timber mullions on BOTH exterior & interior faces for crisp contrast against red/ochre/grey walls
  const barT = 0.048;
  const innerW = w - frameT * 2;
  const innerH = h - frameT * 2;
  for (let c = 1; c < mullionCols; c++) {
    const mx = -innerW * 0.5 + (innerW * c) / mullionCols;
    addBox(wg, geometries, barT, innerH, depth + 0.06, mx, 0, 0, mats.darkTimber);
  }
  for (let r = 1; r < mullionRows; r++) {
    const my = -innerH * 0.5 + (innerH * r) / mullionRows;
    addBox(wg, geometries, innerW, barT, depth + 0.06, 0, my, 0, mats.darkTimber);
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
  style: "xieshan" | "xuanshan",
  doubleEave = false,
  occluders?: THREE.Object3D[],
) {
  const ridgeMat = mats.darkTimber;
  const soffitMat = mats.darkTimber;
  const goldMat = mats.gildedBronze;
  const gableMat = mats.wallOchreHall;
  const maxSpan = Math.max(width, depth);
  const isGolden = tileMat === mats.goldRoofTile;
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
    const skirtH = roofHeight * 0.36;
    const upperEaveY = eaveBaseY + roofHeight * 0.45;
    const lowerSpanX = width * 0.5 + overhang + 0.35;
    const lowerSpanZ = depth * 0.5 + overhang + 0.35;
    const skirt = createSolidCurvedDoubleEaveSkirt({
      inRx: width * 0.44,
      inRz: depth * 0.44,
      lowRx: lowerSpanX,
      lowRz: lowerSpanZ,
      lowEaveY: eaveBaseY,
      waistTopY: eaveBaseY + skirtH,
      thicknessM,
      juzheSag: 0.36,
      lowerFeiyanLift: Math.max(0.85, Math.min(1.65, maxSpan * 0.032)),
      tilePitchMeters: 0.56,
    });
    mountRoofPack(parent, geometries, skirt, tileMat, soffitMat, ridgeMat, goldMat, undefined, occluders);

    // HOLLOW 4-SIDED FRAMED UPPER GALLERY FRIEZE (`重檐额枋/隔扇`) sealing lower apron to upper eave:
    // Never cuts across the interior caisson (`藻井`) or Buddha mandorla!
    const waistW = width * 0.88;
    const waistD = depth * 0.86;
    const waistBotY = eaveBaseY + skirtH * 0.72;
    const waistTopY = upperEaveY - thicknessM * 0.35;
    const waistH = Math.max(1.2, waistTopY - waistBotY);
    const waistMidY = waistBotY + waistH * 0.5;
    const wt = 0.48;
    // Hollow perimeter walls (south, north, west, east) in deep cinnabar wood
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, waistD * 0.5, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, -waistD * 0.5, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, -waistW * 0.5, waistMidY, 0, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, waistW * 0.5, waistMidY, 0, mats.cinnabarWood, false, true, occluders);
    // Bold dark-timber lower sill & upper architrave frieze band + gilt accent trim
    for (const side of [-1, 1] as const) {
      addBox(parent, geometries, waistW + 0.5, 0.28, 0.68, 0, waistTopY - 0.14, side * waistD * 0.5, mats.darkTimber);
      addBox(parent, geometries, waistW + 0.44, 0.16, 0.66, 0, waistTopY - 0.4, side * waistD * 0.5, mats.gildedBronze);
      addBox(parent, geometries, 0.68, 0.28, waistD + 0.5, side * waistW * 0.5, waistTopY - 0.14, 0, mats.darkTimber);
      addBox(parent, geometries, 0.66, 0.16, waistD + 0.44, side * waistW * 0.5, waistTopY - 0.4, 0, mats.gildedBronze);

      // Framed clerestory frieze panels & pilasters along north/south waist gallery
      const colsFB = Math.max(4, Math.min(9, Math.round(waistW / 5.4)));
      for (let i = 0; i <= colsFB; i++) {
        const px = -waistW * 0.5 + (waistW * i) / colsFB;
        addBox(parent, geometries, 0.26, waistH + 0.08, 0.62, px, waistMidY, side * waistD * 0.5, mats.darkTimber);
        if (i < colsFB) {
          const mx = px + (waistW / colsFB) * 0.5;
          const pw = waistW / colsFB - 0.65;
          if (pw > 1.0 && waistH > 1.1) {
            addBox(parent, geometries, pw, waistH * 0.52, 0.56, mx, waistMidY - 0.05, side * waistD * 0.5, mats.windowBacking);
          }
        }
      }
      // Corner & side pilasters
      const colsSide = Math.max(2, Math.min(5, Math.round(waistD / 5.6)));
      for (let i = 1; i < colsSide; i++) {
        const pz = -waistD * 0.5 + (waistD * i) / colsSide;
        addBox(parent, geometries, 0.62, waistH + 0.08, 0.26, side * waistW * 0.5, waistMidY, pz, mats.darkTimber);
      }
    }

    const upSpanW = width * 0.94 + overhang * 1.45;
    const upSpanD = depth * 0.92 + overhang * 1.45;
    const upper = createSolidCurvedXieshanRoof({
      style: "xieshan",
      spanWidth: upSpanW,
      spanDepth: upSpanD,
      eaveY: upperEaveY,
      ridgeY: eaveBaseY + roofHeight,
      thicknessM: thicknessM * 0.94,
      feiyanLift: Math.max(0.85, Math.min(1.65, maxSpan * 0.03)),
      juzheSag: 0.35,
      tilePitchMeters: 0.56,
      withChiwen: true,
      chiwenScale: Math.min(1.85, Math.max(0.95, width / 23)),
    });
    mountRoofPack(parent, geometries, upper, tileMat, soffitMat, ridgeMat, goldMat, gableMat, occluders);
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
) {
  const isGrand = w >= 6.0;
  const depth = isGrand ? 0.3 : 0.18;
  const framePadW = isGrand ? 0.62 : 0.28;
  const framePadH = isGrand ? 0.52 : 0.24;
  // Authentic traditional Han-Buddhist downward hanging angle (`斜挂匾额`): clearly legible from ground eye level
  const hangTiltX = isGrand ? 0.18 : 0.12;
  const frame = new THREE.Group();
  frame.position.set(x, y, z);
  frame.rotation.order = "YXZ";
  frame.rotation.y = rotY;
  frame.rotation.x = hangTiltX;

  // Heavy lacquered dark-timber backing board
  addBox(frame, geometries, w + framePadW, h + framePadH, depth, 0, 0, 0, mats.darkTimber, false, true);
  // Secondary inner stepped dark-lacquer lip for authentic layered board depth
  addBox(frame, geometries, w + framePadW * 0.34, h + framePadH * 0.34, depth + 0.03, 0, 0, 0.015, mats.darkTimber, false, true);

  // Gilded outer cornice molding rails (top, bottom, left, right)
  const trimT = isGrand ? 0.14 : 0.075;
  const trimZ = depth * 0.5 + 0.032;
  addBox(frame, geometries, w + framePadW * 0.74, trimT, 0.068, 0, h * 0.5 + trimT * 0.68, trimZ, mats.gildedBronze);
  addBox(frame, geometries, w + framePadW * 0.74, trimT, 0.068, 0, -(h * 0.5 + trimT * 0.68), trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.7, 0.068, -(w * 0.5 + trimT * 0.68), 0, trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.7, 0.068, w * 0.5 + trimT * 0.68, 0, trimZ, mats.gildedBronze);

  // Four gilded corner cloud bosses on grand plaques
  if (isGrand) {
    for (const cx of [-1, 1] as const) {
      for (const cy of [-1, 1] as const) {
        addBox(frame, geometries, 0.36, 0.36, 0.09, cx * (w * 0.5 + 0.17), cy * (h * 0.5 + 0.15), trimZ + 0.02, mats.gildedBronze);
      }
    }
  }

  // Real hanging structure (`悬挂铁环/吊杆`): dual bronze-iron brackets from top edge up to eave beam, plus lower rear stand-off pegs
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

  const faceGeo = new THREE.PlaneGeometry(w, h);
  geometries.push(faceGeo);
  const face = new THREE.Mesh(faceGeo, mats.getPlaqueMaterial(title));
  face.position.z = depth * 0.5 + 0.035;
  frame.add(face);
  parent.add(frame);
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
      if (!(skipCenterNorth && Math.abs(x) < 2.8) && !inZones(x, extraOpts?.skipNorthZones)) {
        positions.push([x, -zOff + offsetZ]);
      }
    }
  }
  const nZ = Math.max(2, Math.round(d / 7.2));
  for (let i = 1; i < nZ; i++) {
    const z = -zOff + (i / nZ) * d + offsetZ;
    positions.push([-xOff, z], [xOff, z]);
  }

  const colInst = new THREE.InstancedMesh(colGeo, mats.cinnabarWood, positions.length);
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
  opts?: { withCaisson?: boolean; zOffset?: number },
) {
  const zOff = opts?.zOffset ?? 0;
  const eaveY = stH + wallH;
  const innerW = Math.max(2.0, bw - 0.55);
  const innerD = Math.max(2.0, bd - 0.55);
  const riseH = Math.max(0.55, Math.min(roofH * 0.36, 2.2));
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

  // Subtle decorative transverse tie-beams (`抬梁`) on wider halls (seated high at eave top, clear of statues!)
  if (bw >= 12.0) {
    const beamXs = bw >= 24 ? [-bw * 0.3, -bw * 0.12, bw * 0.12, bw * 0.3] : [-bw * 0.24, bw * 0.24];
    for (const bx of beamXs) {
      addBox(parent, geometries, 0.22, 0.26, innerD * 0.94, bx, eaveY - 0.1, zOff, mats.cinnabarWood);
    }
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
  w: number,
  d: number,
  y: number,
  mats: V92MaterialLibrary,
  style: "single-tie" | "double-ang" = "single-tie",
  scale = 0.85,
  disposeFns?: Array<() => void>,
) {
  const placements: DougongPlacement[] = [];
  const stepX = Math.max(2.6, w / Math.min(9, Math.max(4, Math.round(w / 3.2))));
  const countX = Math.max(3, Math.floor(w / stepX) + 1);
  for (let i = 0; i < countX; i++) {
    const x = -w * 0.46 + (i / (countX - 1)) * (w * 0.92);
    const isCorner = i === 0 || i === countX - 1;
    placements.push({ position: [x, y, d * 0.5 + 0.12], yawRad: 0, isCorner });
    placements.push({ position: [x, y, -d * 0.5 - 0.12], yawRad: Math.PI, isCorner });
  }
  const built = buildDougongSystem({
    placements,
    style,
    scale,
    material: mats.dougongTimber,
    castShadow: false,
    nodeName: "dougong-band",
  });
  parent.add(built.group);
  if (disposeFns) disposeFns.push(built.dispose);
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
    style?: "grand" | "lattice" | "panel";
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
    if (mats && w >= 3.4 && wallCenterZ > 0) {
      addFramedLatticeWindow(
        parent,
        geometries,
        Math.min(2.6, w * 0.48),
        Math.min(2.2, wallHeight * 0.44),
        wallThick,
        cx,
        baseY + wallHeight * 0.5,
        wallCenterZ,
        "Z",
        mats,
        4,
        3,
      );
    }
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
    // Solid door jamb frames strictly outside clear opening
    addBox(parent, geometries, 0.2, op.h, wallThick + 0.14, opLeft - 0.08, baseY + op.h * 0.5, wallCenterZ, frameMat);
    addBox(parent, geometries, 0.2, op.h, wallThick + 0.14, opRight + 0.08, baseY + op.h * 0.5, wallCenterZ, frameMat);
    addBox(parent, geometries, op.w + 0.36, 0.24, wallThick + 0.18, op.cx, baseY + op.h + 0.11, wallCenterZ, frameMat);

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
        widthM: op.w - 0.04,
        heightM: op.h - 0.04,
        thicknessM: 0.1,
        initialOpen: op.initialOpen ?? false,
        swingDir: op.swingDir ?? -1,
        bifold: op.bifold ?? false,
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
) {
  if (coords.length === 0) return;
  const geo = new THREE.CylinderGeometry(0.46, 0.5, 0.12, 12);
  geometries.push(geo);
  coords.forEach(([x, z]) => {
    const c = new THREE.Mesh(geo, mats.cushionFabric);
    c.position.set(x, baseY + 0.06, z);
    c.receiveShadow = true;
    parent.add(c);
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
  // #28S01..#28S10 静修精舍 (cozy serene solo retreat cottages!)
  if (entityId.startsWith("#28S")) {
    addBox(parent, geometries, 1.8, 0.42, 0.88, 0, stH + 0.21, -bd * 0.16, mats.darkTimber);
    addBox(parent, geometries, 0.24, 0.22, 0.24, -0.58, stH + 0.53, -bd * 0.16, mats.bronzeBell);
    addBox(parent, geometries, 0.22, 0.34, 0.22, 0.6, stH + 0.59, -bd * 0.16, mats.lanternGlow);
    addPrayerCushions(parent, geometries, [[0, stH === 0 ? 0.4 : 0.45]], stH, mats);
    // Low wooden meditation cot along west wall + small scroll screen at north wall
    addBox(parent, geometries, 1.1, 0.36, 2.2, -bw * 0.31, stH + 0.18, -bd * 0.14, mats.darkTimber);
    addBox(parent, geometries, 1.0, 0.1, 2.08, -bw * 0.31, stH + 0.41, -bd * 0.14, mats.cushionFabric);
    addCalligraphyPlaque(parent, geometries, "静观自在", 1.8, 0.62, 0, stH + 1.85, -bd * 0.5 + 0.28, 0, mats);
    colliders.push(
      localBoxToWorldCollider(`COL_${entityId}_DESK`, anchor, rotYDeg, -0.92, 0.92, -bd * 0.16 - 0.45, -bd * 0.16 + 0.45, stH, stH + 0.9, "altar"),
      localBoxToWorldCollider(`COL_${entityId}_BED`, anchor, rotYDeg, -bw * 0.31 - 0.56, -bw * 0.31 + 0.56, -bd * 0.14 - 1.12, -bd * 0.14 + 1.12, stH, stH + 0.9, "prop"),
    );
    return;
  }

  // #16 五观堂 (refectory dining rows)
  if (entityId === "#16") {
    for (const rx of [-5.2, 0, 5.2]) {
      for (const rz of [-2.8, 1.2]) {
        addBox(parent, geometries, 3.6, 0.78, 1.0, rx, stH + 0.39, rz, mats.darkTimber);
        addBox(parent, geometries, 3.4, 0.42, 0.36, rx, stH + 0.21, rz + 0.85, mats.cinnabarWood);
        addBox(parent, geometries, 3.4, 0.42, 0.36, rx, stH + 0.21, rz - 0.85, mats.cinnabarWood);
        colliders.push(
          localBoxToWorldCollider(`COL_#16_T_${rx}_${rz}`, anchor, rotYDeg, rx - 1.8, rx + 1.8, rz - 0.52, rz + 0.52, stH, stH + 1.0, "prop"),
        );
      }
    }
    return;
  }

  // #17 云水僧寮 (monk beds & lockers)
  if (entityId === "#17") {
    for (const bx of [-4.6, 4.6]) {
      for (const bz of [-3.0, 0.8]) {
        addBox(parent, geometries, 2.2, 0.44, 1.15, bx, stH + 0.22, bz, mats.darkTimber);
        addBox(parent, geometries, 2.05, 0.12, 1.02, bx, stH + 0.5, bz, mats.plasterWarm);
        colliders.push(
          localBoxToWorldCollider(`COL_#17_B_${bx}_${bz}`, anchor, rotYDeg, bx - 1.12, bx + 1.12, bz - 0.6, bz + 0.6, stH, stH + 0.9, "prop"),
        );
      }
    }
    return;
  }

  // #23 莲池水榭 / #35 莲苑茶寮 (tea house tables overlooking the lotus pond!)
  if (entityId === "#23" || entityId === "#35") {
    for (const [tx, tz] of [[-2.8, -1.0], [2.8, -1.0], [0, -2.4]] as Array<[number, number]>) {
      addBox(parent, geometries, 1.65, 0.56, 1.05, tx, stH + 0.28, tz, mats.darkTimber);
      addBox(parent, geometries, 0.2, 0.22, 0.2, tx, stH + 0.67, tz, mats.bronzeBell);
      addPrayerCushions(parent, geometries, [[tx - 0.9, tz], [tx + 0.9, tz]], stH, mats);
      colliders.push(
        localBoxToWorldCollider(`COL_${entityId}_TEA_${tx}_${tz}`, anchor, rotYDeg, tx - 0.85, tx + 0.85, tz - 0.55, tz + 0.55, stH, stH + 0.9, "prop"),
      );
    }
    return;
  }

  // #22 大寮 (kitchen counter & timber shelves)
  if (entityId === "#22") {
    addBox(parent, geometries, bw * 0.68, 0.96, 1.35, 0, stH + 0.48, -bd * 0.28, mats.whiteMarble);
    addBox(parent, geometries, 0.9, 0.3, 0.9, -2.2, stH + 1.11, -bd * 0.28, mats.bronzeBell);
    addBox(parent, geometries, 0.9, 0.3, 0.9, 2.2, stH + 1.11, -bd * 0.28, mats.bronzeBell);
    colliders.push(
      localBoxToWorldCollider(`COL_#22_CNTR`, anchor, rotYDeg, -bw * 0.35, bw * 0.35, -bd * 0.28 - 0.7, -bd * 0.28 + 0.7, stH, stH + 1.4, "prop"),
    );
    return;
  }

  // Default serene hall furnishings (#13 客堂, #15 祖堂, #20 方丈禅院, #21 戒堂, #33/#34/#42)
  addBox(parent, geometries, Math.min(3.4, bw * 0.42), 0.78, 1.0, 0, stH + 0.39, -bd * 0.16, mats.darkTimber);
  addBox(parent, geometries, 0.3, 0.36, 0.3, -0.9, stH + 0.96, -bd * 0.16, mats.lanternGlow);
  addBox(parent, geometries, 0.3, 0.3, 0.3, 0.9, stH + 0.93, -bd * 0.16, mats.bronzeBell);
  addPrayerCushions(parent, geometries, [[-1.1, bd * 0.1], [0, bd * 0.1], [1.1, bd * 0.1]], stH, mats);
  colliders.push(
    localBoxToWorldCollider(`COL_${entityId}_DESK`, anchor, rotYDeg, -Math.min(1.75, bw * 0.22), Math.min(1.75, bw * 0.22), -bd * 0.16 - 0.52, -bd * 0.16 + 0.52, stH, stH + 1.0, "prop"),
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
  const stH = Math.max(0.85, Math.min(1.35, width * 0.18));
  const stW = width + 1.8;
  const bodyMat =
    tone === "stone"
      ? mats.rockStone
      : tone === "ochre"
      ? mats.plasterWarm
      : mats.plasterWall;
  const trimMat = tone === "stone" ? mats.whiteMarble : mats.darkTimber;

  // Solid buried stone plinth so pagodas sit flush into sloped north terrain
  const plinthDrop = 1.6;
  const plinthFullH = stH + plinthDrop;

  if (style === "stupa") {
    // 1. White-warm rounded-bowl stupa (`覆钵塔`): stepped base -> lotus waist -> bulbous bowl -> harmika -> 13-ring spire
    addBox(parent, geometries, stW, plinthFullH, stW, 0, stH - plinthFullH * 0.5, 0, mats.whiteMarble, false, true, occluders);
    addBox(parent, geometries, width * 0.92, 0.72, width * 0.92, 0, stH + 0.36, 0, mats.whiteMarble, true, true, occluders);
    addBox(parent, geometries, width * 0.8, 0.42, width * 0.8, 0, stH + 0.93, 0, mats.gildedBronze, false, true);

    const bowlBaseY = stH + 1.14;
    const bowlH = height * 0.46;
    const bowlPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const r =
        t < 0.25
          ? width * (0.28 + t * 0.56)
          : width * (0.42 * Math.sin(Math.min(1, (t - 0.12) / 0.88) * Math.PI * 0.85) + 0.08 * (1 - t));
      bowlPts.push(new THREE.Vector2(Math.max(0.18, r), t * bowlH));
    }
    const bowlGeo = new THREE.LatheGeometry(bowlPts, 20);
    geometries.push(bowlGeo);
    const bowl = new THREE.Mesh(bowlGeo, bodyMat);
    bowl.position.y = bowlBaseY;
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    parent.add(bowl);
    occluders.push(bowl);

    // Recessed blind arch niche (`假门盲券`) on south face of stupa base
    addBox(parent, geometries, width * 0.34, width * 0.38, 0.12, 0, bowlBaseY + bowlH * 0.26, width * 0.37, mats.darkTimber);
    addBox(parent, geometries, width * 0.26, width * 0.3, 0.16, 0, bowlBaseY + bowlH * 0.25, width * 0.38, mats.gildedBronze);

    // Harmika (`须弥方座`) + tapering `十三天` rings + gilded jewel finial
    const hY = bowlBaseY + bowlH;
    addBox(parent, geometries, width * 0.38, height * 0.08, width * 0.38, 0, hY + height * 0.04, 0, mats.whiteMarble, true, true, occluders);
    const spireBaseY = hY + height * 0.08;
    const spireH = height - (spireBaseY - stH);
    const coneGeo = new THREE.ConeGeometry(width * 0.18, spireH * 0.72, 12);
    geometries.push(coneGeo);
    const cone = new THREE.Mesh(coneGeo, mats.gildedBronze);
    cone.position.y = spireBaseY + spireH * 0.36;
    parent.add(cone);

    for (let k = 0; k < 5; k++) {
      const f = k / 5;
      const ringGeo = new THREE.CylinderGeometry(width * (0.19 - f * 0.1), width * (0.21 - f * 0.1), 0.14, 12);
      geometries.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, mats.gildedBronze);
      ring.position.y = spireBaseY + spireH * (0.12 + f * 0.56);
      parent.add(ring);
    }
    const jewelGeo = new THREE.SphereGeometry(width * 0.065, 10, 8);
    geometries.push(jewelGeo);
    const jewel = new THREE.Mesh(jewelGeo, mats.gildedBronze);
    jewel.position.y = spireBaseY + spireH * 0.8;
    parent.add(jewel);
  } else if (style === "square-tang") {
    // 2. Solid square Tang-style masonry pagoda (`方形密檐砖塔`) with blind arches & brick cornices
    addBox(parent, geometries, stW, plinthFullH, stW, 0, stH - plinthFullH * 0.5, 0, mats.whiteMarble, false, true, occluders);
    const spireH = height * 0.17;
    const bodyTotalH = height - stH - spireH;
    const tierH = bodyTotalH / tiers;

    for (let i = 0; i < tiers; i++) {
      const shrink = 1 - i * (0.44 / tiers);
      const tw = width * shrink;
      const y0 = stH + i * tierH;
      const coreH = i === 0 ? tierH * 1.02 : tierH * 0.88;
      addBox(parent, geometries, tw, coreH, tw, 0, y0 + coreH * 0.5, 0, i % 2 === 0 ? bodyMat : mats.plasterWall, true, true, occluders);

      // Blind carved stone arch niches (`假门盲券`) on cardinal faces (closed solid masonry!)
      const nicheW = tw * 0.28;
      const nicheH = coreH * 0.58;
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) / 2;
        const off = tw * 0.5 + 0.03;
        const nx = Math.sin(ang) * off;
        const nz = Math.cos(ang) * off;
        const nGeo = new THREE.BoxGeometry(nicheW, nicheH, 0.12);
        geometries.push(nGeo);
        const niche = new THREE.Mesh(nGeo, mats.darkTimber);
        niche.position.set(nx, y0 + nicheH * 0.52, nz);
        niche.rotation.y = ang;
        parent.add(niche);
      }

      // Layered stepped brick cornice eave (`叠涩砖檐`)
      const eaveH = Math.max(0.24, tierH * 0.14);
      addBox(parent, geometries, tw * 1.24, eaveH, tw * 1.24, 0, y0 + coreH - eaveH * 0.15, 0, trimMat, true, true, occluders);
      addBox(parent, geometries, tw * 1.38, eaveH * 0.72, tw * 1.38, 0, y0 + coreH + eaveH * 0.36, 0, mats.greyRoofTile, true, true, occluders);
    }

    const spireBaseY = stH + bodyTotalH;
    const spireGeo = new THREE.ConeGeometry(width * 0.09, spireH, 4);
    geometries.push(spireGeo);
    const spire = new THREE.Mesh(spireGeo, mats.gildedBronze);
    spire.position.y = spireBaseY + spireH * 0.5;
    spire.rotation.y = Math.PI * 0.25;
    parent.add(spire);
  } else {
    // 3. Solid closed octagonal pagoda (`八角密檐塔`) with recessed blind arch niches & upturned eaves
    const baseGeo = new THREE.CylinderGeometry(stW * 0.5, stW * 0.56, plinthFullH, 8);
    geometries.push(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, mats.whiteMarble);
    baseMesh.position.y = stH - plinthFullH * 0.5;
    baseMesh.receiveShadow = true;
    parent.add(baseMesh);
    occluders.push(baseMesh);

    const spireH = height * 0.16;
    const bodyTotalH = height - stH - spireH;
    const tierH = bodyTotalH / tiers;

    for (let i = 0; i < tiers; i++) {
      const shrink = 1 - i * (0.48 / tiers);
      const r = width * 0.48 * shrink;
      const y0 = stH + i * tierH;

      const coreGeo = new THREE.CylinderGeometry(r * 0.94, r, tierH * 0.92, 8);
      geometries.push(coreGeo);
      const core = new THREE.Mesh(coreGeo, i % 2 === 0 ? bodyMat : mats.plasterWarm);
      core.position.y = y0 + tierH * 0.46;
      core.castShadow = true;
      core.receiveShadow = true;
      parent.add(core);
      occluders.push(core);

      // Blind arch relief panels (`假门盲券`) on cardinal faces — ZERO real openings or doors!
      if (i <= 2) {
        for (let f = 0; f < 4; f++) {
          const ang = (f * Math.PI) / 2;
          const nw = r * 0.5;
          const nh = tierH * (i === 0 ? 0.58 : 0.44);
          const nGeo = new THREE.BoxGeometry(nw, nh, 0.12);
          geometries.push(nGeo);
          const niche = new THREE.Mesh(nGeo, mats.darkTimber);
          niche.position.set(Math.sin(ang) * (r * 0.92), y0 + nh * 0.55, Math.cos(ang) * (r * 0.92));
          niche.rotation.y = ang;
          parent.add(niche);
        }
      }

      const eaveTier = createOctagonalPagodaEaveTier(r * 0.85, r * 1.56, y0 + tierH * 0.72, tierH * 0.34, 0.28 * shrink);
      mountRoofPack(parent, geometries, eaveTier, mats.greyRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);
    }

    const spireBaseY = stH + bodyTotalH;
    const spireGeo = new THREE.ConeGeometry(width * 0.08, spireH, 8);
    geometries.push(spireGeo);
    const spire = new THREE.Mesh(spireGeo, mats.gildedBronze);
    spire.position.y = spireBaseY + spireH * 0.5;
    parent.add(spire);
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
  addEntasisPeristyle(parent, geometries, bw * 0.84, bd * 0.84, colH, stH, mats, 0.2, false, false, {
    idPrefix: entity.id,
    anchor: entity.anchor,
    rotYDeg: entity.rotYDeg,
    colliders,
  });

  if (entity.id === "#30" || entity.id === "#31") {
    addBox(parent, geometries, 1.15, 2.35, 0.45, 0, stH + 1.25, 0, mats.rockStone, true);
    addBox(parent, geometries, 1.5, 0.42, 0.85, 0, stH + 0.21, 0, mats.whiteMarble);
  } else {
    addBox(parent, geometries, 1.2, 0.65, 1.2, 0, stH + 0.325, 0, mats.stoneRailing);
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
  const hallLabels: V92HallLabelAnchor[] = [];
  const zoneNames: V92ZoneNameBounds[] = [];
  const builtEntityIds: string[] = [];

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
    // 2. PLAT01 + #29 -> SOARING CLOUD-SEA MEDITATION SANCTUARY (58.0m Peak!)
    // ------------------------------------------------------------
    if (entity.id === "PLAT01") {
      const w = entity.bodySize.width;
      const d = entity.bodySize.depth;
      // Non-overlapping vertical stack eliminates ALL Z-fighting across cliff skirt, unified terrace paving & subtle lotus medallion!
      // Skirt: [-8.000, -0.550], Unified stone cap: [-0.550, 0.000], Subtle outer ring: [0.000, 0.016], Inner inlay: [0.016, 0.032]
      const skirtH = 7.45;
      addBox(eGroup, geometries, w, skirtH, d, 0, -0.55 - skirtH * 0.5, 0, mats.rockStone, false, true);
      const deckGeo = new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35);
      const deckUv = deckGeo.attributes.uv;
      for (let ui = 0; ui < deckUv.count; ui++) {
        deckUv.setXY(ui, deckUv.getX(ui) * ((w + 0.35) / 4.2), deckUv.getY(ui) * ((d + 0.35) / 4.2));
      }
      deckUv.needsUpdate = true;
      geometries.push(deckGeo);
      const deckMesh = new THREE.Mesh(deckGeo, mats.courtyardPlaza);
      deckMesh.position.y = -0.275;
      deckMesh.receiveShadow = true;
      eGroup.add(deckMesh);

      const medGeo = new THREE.CylinderGeometry(5.6, 5.6, 0.016, 8);
      const innerMedGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.016, 16);
      geometries.push(medGeo, innerMedGeo);
      const med = new THREE.Mesh(medGeo, mats.bluestone);
      med.position.y = 0.008;
      med.receiveShadow = true;
      const innerMed = new THREE.Mesh(innerMedGeo, mats.graniteFlagstone);
      innerMed.position.y = 0.024;
      innerMed.receiveShadow = true;
      eGroup.add(med, innerMed);

      // Low meditation stone plinths + woven reed cushions facing the boundless north cloud sea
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
      addParapet(0.38, d, w * 0.5 - 0.19, 0);
      const southSideLen = w * 0.5 - 3.6;
      addParapet(southSideLen, 0.38, -(3.6 + southSideLen * 0.5), d * 0.5 - 0.19);
      addParapet(southSideLen, 0.38, 3.6 + southSideLen * 0.5, d * 0.5 - 0.19);

      for (const px of [-3.6, 3.6]) {
        const post = new THREE.Mesh(newelGeo, mats.whiteMarble);
        post.position.set(px, 0, d * 0.5 - 0.19);
        eGroup.add(post);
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
    // 3. #39 南麓迎宾牌坊
    // ------------------------------------------------------------
    if (entity.id === "#39") {
      const pillarXs = [-6.2, -2.8, 2.8, 6.2];
      for (const px of pillarXs) {
        addBox(eGroup, geometries, 0.9, 0.75, 1.7, px, 0.375, 0, mats.whiteMarble);
        addBox(eGroup, geometries, 0.64, 8.6, 0.64, px, 4.75, 0, mats.cinnabarWood, true);
        colliders.push({
          id: `COL_#39_P_${px}`,
          minX: ax + px - 0.48,
          maxX: ax + px + 0.48,
          minZ: az - 0.7,
          maxZ: az + 0.7,
          minY: ay,
          maxY: ay + 9.0,
          kind: "pillar",
        });
      }
      addBox(eGroup, geometries, 14.4, 0.68, 0.78, 0, 5.9, 0, mats.cinnabarWood);
      addCalligraphyPlaque(eGroup, geometries, "云上梵境", 4.4, 1.12, 0, 6.84, 0.36, 0, mats);
      addCalligraphyPlaque(eGroup, geometries, "回头是岸", 4.4, 1.12, 0, 6.84, -0.36, Math.PI, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, 5.8, 1.9, 2.2, 8.6, 1.0, mats.goldRoofTile, mats, "xieshan", false, occluders);
      const leftR = new THREE.Group();
      leftR.position.set(-4.5, 0, 0);
      addLegacyCurvedHallRoof(leftR, geometries, 3.6, 1.6, 1.6, 7.0, 0.85, mats.goldRoofTile, mats, "xieshan", false, occluders);
      eGroup.add(leftR);
      const rightR = new THREE.Group();
      rightR.position.set(4.5, 0, 0);
      addLegacyCurvedHallRoof(rightR, geometries, 3.6, 1.6, 1.6, 7.0, 0.85, mats.goldRoofTile, mats, "xieshan", false, occluders);
      eGroup.add(rightR);

      portalProbes.push({ buildingId: "#39", label: "南麓迎宾牌坊中门", x: 0, z: 178, expectedY: 0, radiusM: 0.6 });
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 4. #38 南山大照壁 (temporarily hidden via V92_FEATURE_FLAGS.showSouthScreenWall38)
    // ------------------------------------------------------------
    if (entity.id === "#38") {
      if (V92_FEATURE_FLAGS.showSouthScreenWall38) {
        addBox(eGroup, geometries, 28, 0.6, 2.6, 0, 0.3, 0, mats.whiteMarble);
        addBox(eGroup, geometries, 26, 4.9, 1.4, 0, 3.05, 0, mats.plasterWarm, true, true, occluders);
        addBox(eGroup, geometries, 12, 2.6, 1.56, 0, 3.1, 0, mats.cinnabarWood);
        addCalligraphyPlaque(eGroup, geometries, "南无阿弥陀佛", 8.2, 1.6, 0, 3.15, 0.82, 0, mats);
        addLegacyCurvedHallRoof(eGroup, geometries, 26.2, 1.6, 1.45, 5.4, 0.75, mats.goldRoofTile, mats, "xieshan", false, occluders);
        colliders.push({ id: "COL_#38", minX: ax - 14, maxX: ax + 14, minZ: az - 1.3, maxZ: az + 1.3, minY: ay, maxY: ay + 6.8, kind: "wall" });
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

      addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw - 0.5, 0.006, bd - 0.5, 0, stH + 0.003, 0, mats.jinzhuanFloor);
      const lowerH = bh * 0.42;
      const wallT = 0.5;
      const bellWallMat = pickBuildingWallMat(entity.id, mats);
      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, lowerH, wallT, stH,
        [{
          cx: 0,
          w: 3.0,
          h: 3.8,
          doorId: `DOOR_${entity.id}_S`,
          doorLabel: entity.id === "#11" ? "钟楼正门" : "鼓楼正门",
          initialOpen: true,
          swingDir: -1,
          style: "lattice",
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
      // Ground-floor interior warm limewash liners, shrine table, ceiling joists & prayer cushion
      addInteriorWallLiners(eGroup, geometries, bw, bd, lowerH, wallT, stH, mats);
      addBox(eGroup, geometries, bw - 0.4, 0.22, bd - 0.4, 0, stH + lowerH - 0.12, 0, mats.darkTimber);
      addFunctionalInteriorProps(eGroup, geometries, entity.id, bw, bd, stH, mats, entity.anchor, entity.rotYDeg, colliders);
      addCalligraphyPlaque(eGroup, geometries, entity.id === "#11" ? "晨钟楼" : "暮鼓楼", 2.8, 0.85, 0, stH + lowerH - 1.1, bd * 0.5 + 0.38, 0, mats);

      const btRisers = Math.max(4, Math.round(stH / 0.16));
      const btRun = btRisers * 0.3;
      addAxisStepsLocalZ(
        eGroup, geometries, 0, 3.8, stD * 0.5 + btRun, 0, stD * 0.5, stH,
        btRisers, mats.stairTread, walkables,
        `WALK_STEPS_${entity.id}`, entity.id === "#11" ? "钟楼石阶" : "鼓楼石阶",
        entity.anchor, entity.rotYDeg, 8,
      );
      // Flanking white-marble stair cheek walls (`垂带石`) strictly outside walkable treads
      for (const side of [-1, 1] as const) {
        addBox(eGroup, geometries, 0.28, stH + 0.14, btRun + 0.18, side * (3.8 * 0.5 + 0.16), (stH + 0.14) * 0.5, stD * 0.5 + btRun * 0.5, mats.whiteMarble, false, true);
      }
      const tA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW * 0.48, 0, -stD * 0.48);
      const tB = localPtToWorld(entity.anchor, entity.rotYDeg, stW * 0.48, 0, stD * 0.48);
      walkables.push(
        makeRectWalkable({
          id: `WALK_INTERIOR_${entity.id}`,
          label: entity.id === "#11" ? "钟楼室内" : "鼓楼室内",
          priority: 6,
          kind: "interior",
          minX: Math.min(tA[0], tB[0]),
          maxX: Math.max(tA[0], tB[0]),
          minZ: Math.min(tA[2], tB[2]),
          maxZ: Math.max(tA[2], tB[2]),
          yFn: () => ay + stH,
        }),
      );

      const lowerSkirt = createSolidCurvedDoubleEaveSkirt({
        inRx: bw * 0.45,
        inRz: bd * 0.45,
        lowRx: bw * 0.5 + 1.5,
        lowRz: bd * 0.5 + 1.5,
        lowEaveY: stH + lowerH - 0.1,
        waistTopY: stH + lowerH + 1.3,
        lowerFeiyanLift: 0.36,
      });
      mountRoofPack(eGroup, geometries, lowerSkirt, mats.goldRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);

      const upperY = stH + lowerH + 1.25;
      const upperH = bh * 0.28;
      addEntasisPeristyle(eGroup, geometries, bw * 0.72, bd * 0.72, upperH, upperY, mats, 0.22);

      if (entity.id === "#11") {
        bellGroup = new THREE.Group();
        bellGroup.position.set(0, upperY + upperH - 0.4, 0);
        const bGeo = new THREE.CylinderGeometry(0.9, 1.32, 2.2, 16);
        geometries.push(bGeo);
        const bell = new THREE.Mesh(bGeo, mats.bronzeBell);
        bell.position.y = -1.25;
        bellGroup.add(bell);
        eGroup.add(bellGroup);

        strikerGroup = new THREE.Group();
        strikerGroup.position.set(0, upperY + 1.1, 2.2);
        const logGeo = new THREE.CylinderGeometry(0.14, 0.16, 2.6, 10);
        logGeo.rotateX(Math.PI / 2);
        geometries.push(logGeo);
        const logMesh = new THREE.Mesh(logGeo, mats.darkTimber);
        strikerGroup.add(logMesh);
        eGroup.add(strikerGroup);

        const standWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, bd * 0.5 + 3.2);
        const targetWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, 0, bd * 0.5 + 1.2);
        offeringStations.push({
          id: "STATION_BELL",
          hallId: "#11",
          hallName: "钟楼",
          kind: "bell",
          standPos: [standWorld[0], 0, standWorld[2]],
          targetPos: [targetWorld[0], 0, targetWorld[2]],
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      } else {
        const dGeo = new THREE.CylinderGeometry(1.3, 1.3, 1.8, 16);
        geometries.push(dGeo);
        const drum = new THREE.Mesh(dGeo, mats.lacquerDrum);
        drum.rotation.z = Math.PI / 2;
        drum.position.y = upperY + upperH * 0.48;
        eGroup.add(drum);
      }

      const topRoof = createCurvedCuanshanRoof(bw * 0.4, bd * 0.4, upperY + upperH, 3.8, 1.9, 0.42, 0.28);
      mountRoofPack(eGroup, geometries, topRoof, mats.goldRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 8. Scenic Pavilions (#27, #30, #31, #36)
    // ------------------------------------------------------------
    if (entity.id === "#27" || entity.id === "#30" || entity.id === "#31" || entity.id === "#36") {
      buildPavilion(eGroup, geometries, entity, mats, colliders, occluders);
      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 9. #01 山门殿 (V9.3 expanded 40×16×14.8m, 6 real hinged doors + interior columns)
    // ------------------------------------------------------------
    if (entity.id === "#01") {
      const stH = entity.stylobate?.height ?? 1.2;
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const stW = entity.stylobate?.width ?? bw + 4.0;
      const wallH = 7.65;
      const roofH = Math.max(5.8, entity.bodySize.height - stH - wallH);
      addBox(eGroup, geometries, stW, stH, bd, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw - 0.6, 0.006, bd - 0.6, 0, stH + 0.003, 0, mats.jinzhuanFloor);
      const sDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SW", doorLabel: "山门殿南西门", initialOpen: true, style: "grand" as const },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_SC", doorLabel: "山门殿南中门", initialOpen: true, style: "grand" as const },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SE", doorLabel: "山门殿南东门", initialOpen: true, style: "grand" as const },
      ];
      const nDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NW", doorLabel: "山门殿北西门", initialOpen: true, style: "grand" as const },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_NC", doorLabel: "山门殿北中门", initialOpen: true, style: "grand" as const },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NE", doorLabel: "山门殿北东门", initialOpen: true, style: "grand" as const },
      ];
      const wallMat01 = pickBuildingWallMat("#01", mats);
      buildSlottedWallZ(eGroup, geometries, bd * 0.5, bw, wallH, 0.58, stH, sDoors, wallMat01, mats.cinnabarWood, entity.anchor, entity.rotYDeg, "#01_S", colliders, mats, doorSpecs, "#01", occluders);
      buildSlottedWallZ(eGroup, geometries, -bd * 0.5, bw, wallH, 0.58, stH, nDoors, wallMat01, mats.cinnabarWood, entity.anchor, entity.rotYDeg, "#01_N", colliders, mats, doorSpecs, "#01", occluders);
      addBox(eGroup, geometries, 0.58, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, wallMat01, true, true, occluders);
      addBox(eGroup, geometries, 0.58, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, wallMat01, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#01_W", entity.anchor, 0, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
        localBoxToWorldCollider("COL_#01_E", entity.anchor, 0, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
      );
      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.58, stH, mats, 0, { w: true, e: true });
      addInteriorColumnsAndBeams(eGroup, geometries, [[-5.6, 0], [5.6, 0]], bw, stH, wallH, 0.34, mats, entity.anchor, 0, "#01", colliders);
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats, { withCaisson: true });
      addEntasisPeristyle(
        eGroup, geometries, bw + 1.2, bd + 1.2, wallH, stH, mats, 0.34, true, true,
        { idPrefix: "#01", anchor: entity.anchor, rotYDeg: 0, colliders },
        4.0, 0,
        { skipSouthZones: [[-8.6, 2.3], [8.6, 2.3]], skipNorthZones: [[-8.6, 2.3], [8.6, 2.3]], baySpacingX: 7.8 },
      );
      addEaveDougong(eGroup, bw, bd, stH + wallH - 0.2, mats, "double-ang", 0.96, extraDisposeFns);
      addCalligraphyPlaque(eGroup, geometries, "山门殿", 5.2, 1.24, 0, stH + 6.1, bd * 0.5 + 0.52, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 2.2, mats.goldRoofTile, mats, "xieshan", true, occluders);

      walkables.push(
        makeRectWalkable({ id: "WALK_#01_STYLOBATE", label: "山门殿穿堂", priority: 6, kind: "interior", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5, maxZ: az + bd * 0.5, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_S_APRON", label: "山门南廊", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az + bd * 0.5, maxZ: az + bd * 0.5 + 2.0, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_N_APRON", label: "山门北廊", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5 - 2.0, maxZ: az - bd * 0.5, yFn: () => ay + stH }),
      );
      addAxisStepsLocalZ(eGroup, geometries, 0, 6.4, bd * 0.5 + 2.0, 0, bd * 0.5, stH, 8, mats.stairTread, walkables, "WALK_#01_S_STEPS", "山门殿南阶", entity.anchor, 0, 8);
      addAxisStepsLocalZ(eGroup, geometries, 0, 6.4, -bd * 0.5, stH, -bd * 0.5 - 2.0, 0, 8, mats.stairTread, walkables, "WALK_#01_N_STEPS", "山门殿北阶", entity.anchor, 0, 8);
      portalProbes.push({ buildingId: "#01", label: "山门殿中门通道", x: 0, z: 126, expectedY: 1.2, radiusM: 0.6 });
      zoneNames.push({ id: "Z-H01", name: "山门殿", minX: ax - bw * 0.5, maxX: ax + bw * 0.5, minZ: az - bd * 0.5 - 0.5, maxZ: az + bd * 0.5 + 0.5, priority: 6 });

      group.add(eGroup);
      builtEntityIds.push(entity.id);
      continue;
    }

    // ------------------------------------------------------------
    // 10. #02 天王殿 (V9.3 expanded 34×19×14.2m, Maitreya + Skanda + 4 Heavenly Kings)
    // ------------------------------------------------------------
    if (entity.id === "#02") {
      const stH = entity.stylobate?.height ?? 1.0;
      const bw = entity.bodySize.width;
      const bd = entity.bodySize.depth;
      const stW = entity.stylobate?.width ?? bw + 4.0;
      const wallH = 7.15;
      const roofH = Math.max(5.6, entity.bodySize.height - stH - wallH);
      addBox(eGroup, geometries, stW, stH, bd + 1.4, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw - 0.6, 0.006, bd - 0.6, 0, stH + 0.003, 0, mats.jinzhuanFloor);
      const sDoors = [
        { cx: -7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_SW", doorLabel: "天王殿南西门", initialOpen: true, style: "lattice" as const },
        { cx: 0, w: 5.0, h: 5.0, doorId: "DOOR_#02_SC", doorLabel: "天王殿南中门", initialOpen: true, style: "grand" as const },
        { cx: 7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_SE", doorLabel: "天王殿南东门", initialOpen: true, style: "lattice" as const },
      ];
      const nDoors = [
        { cx: -7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_NW", doorLabel: "天王殿北西门", initialOpen: true, style: "lattice" as const },
        { cx: 0, w: 5.0, h: 5.0, doorId: "DOOR_#02_NC", doorLabel: "天王殿北中门", initialOpen: true, style: "grand" as const },
        { cx: 7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_NE", doorLabel: "天王殿北东门", initialOpen: true, style: "lattice" as const },
      ];
      const wallMat02 = pickBuildingWallMat("#02", mats);
      buildSlottedWallZ(eGroup, geometries, bd * 0.5, bw, wallH, 0.56, stH, sDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_S", colliders, mats, doorSpecs, "#02", occluders);
      buildSlottedWallZ(eGroup, geometries, -bd * 0.5, bw, wallH, 0.56, stH, nDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_N", colliders, mats, doorSpecs, "#02", occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#02_W", entity.anchor, 0, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
        localBoxToWorldCollider("COL_#02_E", entity.anchor, 0, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
      );

      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.56, stH, mats, 0, { w: true, e: true });

      // Tall sculpted 3-bay carved wooden partition screen (`隔扇屏风`, 5.20m high inside 6.8m hall)
      // separating back-to-back Maitreya (+1.65) & Skanda (-1.75) with >5.2m wide walking aisles!
      if (V92_FEATURE_FLAGS.showTianwangShrineScreen02) {
        const scZ = -0.05;
        const scW = 4.6;
        const scH = 5.2;
        // Stepped marble & dark-timber base plinth
        addBox(eGroup, geometries, scW + 0.36, 0.3, 0.48, 0, stH + 0.15, scZ, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, scW + 0.22, 0.16, 0.38, 0, stH + 0.38, scZ, mats.darkTimber);
        // Core solid partition board
        addBox(eGroup, geometries, scW - 0.24, scH - 0.62, 0.2, 0, stH + 0.46 + (scH - 0.62) * 0.5, scZ, mats.darkTimber);
        // 4 vertical crimson stiles framing 3 tall bays
        for (const sx of [-scW * 0.5 + 0.11, -0.96, 0.96, scW * 0.5 - 0.11]) {
          addBox(eGroup, geometries, 0.19, scH - 0.46, 0.3, sx, stH + 0.46 + (scH - 0.46) * 0.5, scZ, mats.cinnabarWood);
        }
        // Horizontal dado rail, mid lintel & upper cornice crown
        addBox(eGroup, geometries, scW + 0.16, 0.14, 0.32, 0, stH + 1.05, scZ, mats.darkTimber);
        addBox(eGroup, geometries, scW + 0.2, 0.16, 0.34, 0, stH + 4.18, scZ, mats.cinnabarWood);
        addBox(eGroup, geometries, scW + 0.32, 0.22, 0.4, 0, stH + scH + 0.04, scZ, mats.cinnabarWood);
        addBox(eGroup, geometries, scW + 0.44, 0.11, 0.48, 0, stH + scH + 0.2, scZ, mats.gildedBronze);
        // Carved relief panels & gilt lotus borders on BOTH faces (facing Maitreya & Skanda)
        for (const face of [-1, 1] as const) {
          addBox(eGroup, geometries, 1.56, 2.75, 0.05, 0, stH + 2.6, scZ + face * 0.13, mats.gildedBronze);
          addBox(eGroup, geometries, 1.32, 2.48, 0.05, 0, stH + 2.6, scZ + face * 0.15, mats.cinnabarWood);
          for (const side of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.98, 2.55, 0.04, side * 1.58, stH + 2.6, scZ + face * 0.12, mats.wallOchreHall);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 3.88, scZ + face * 0.13, mats.gildedBronze);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 1.32, scZ + face * 0.13, mats.gildedBronze);
          }
          // Framed upper lattice transom band (`格心`) using warm amber backing & vertical timber bars
          addBox(eGroup, geometries, scW - 0.36, 0.78, 0.04, 0, stH + 4.66, scZ + face * 0.12, mats.windowBacking);
          for (const bx of [-1.8, -1.35, -0.5, 0, 0.5, 1.35, 1.8]) {
            addBox(eGroup, geometries, 0.05, 0.78, 0.06, bx, stH + 4.66, scZ + face * 0.14, mats.cinnabarWood);
          }
        }
        colliders.push(localBoxToWorldCollider("COL_#02_SCREEN", entity.anchor, 0, -2.35, 2.35, -0.26, 0.16, stH, stH + scH + 0.25, "wall"));
      }

      addSacredStatueWithCollider(eGroup, geometries, "maitreya-budai", [0, stH, 1.65], 1.85, mats, entity.anchor, 0, "#02_MAITREYA", colliders, true, 0.9);
      const skandaGrp = new THREE.Group();
      skandaGrp.rotation.y = Math.PI;
      skandaGrp.position.set(0, 0, -1.75);
      eGroup.add(skandaGrp);
      addSacredStatueWithCollider(skandaGrp, geometries, "skanda-guardian", [0, stH, 0], 1.75, mats, [ax, ay, az - 1.75], 180, "#02_SKANDA", colliders, true, 0.85);

      const kings: Array<{ id: string; arch: V80StatueArchetypeId; x: number; z: number; ry: number }> = [
        { id: "K_PIPA", arch: "king-pipa", x: -13.2, z: 3.8, ry: Math.PI * 0.5 },
        { id: "K_SWORD", arch: "king-sword", x: -13.2, z: -3.8, ry: Math.PI * 0.5 },
        { id: "K_UMBRELLA", arch: "king-umbrella", x: 13.2, z: 3.8, ry: -Math.PI * 0.5 },
        { id: "K_DRAGON", arch: "king-dragon", x: 13.2, z: -3.8, ry: -Math.PI * 0.5 },
      ];
      for (const k of kings) {
        addSacredStatueWithCollider(eGroup, geometries, k.arch, [k.x, stH, k.z], 1.95, mats, entity.anchor, 0, `#02_${k.id}`, colliders, true, 0.8, k.ry);
      }

      addInteriorColumnsAndBeams(eGroup, geometries, [[-7.6, 2.5], [7.6, 2.5], [-7.6, -2.5], [7.6, -2.5]], bw, stH, wallH, 0.3, mats, entity.anchor, 0, "#02", colliders);
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats, { withCaisson: true });
      addPrayerCushions(eGroup, geometries, [[-1.6, 5.8], [0, 5.8], [1.6, 5.8]], stH, mats);

      offeringStations.push({
        id: "STATION_#02",
        hallId: "#02",
        hallName: "天王殿",
        kind: "altar",
        standPos: [0, stH, az + 5.7],
        targetPos: [0, stH, az + 4.3],
        rotYDeg: 0,
        triggerRadiusM: 4.5,
      });

      addEntasisPeristyle(
        eGroup, geometries, bw + 1.0, bd + 1.0, wallH, stH, mats, 0.3, true, true,
        { idPrefix: "#02", anchor: entity.anchor, rotYDeg: 0, colliders },
        3.8, 0,
        { skipSouthZones: [[-7.6, 2.2], [7.6, 2.2]], skipNorthZones: [[-7.6, 2.2], [7.6, 2.2]], baySpacingX: 7.6 },
      );
      addEaveDougong(eGroup, bw, bd, stH + wallH - 0.18, mats, "single-tie", 0.9, extraDisposeFns);
      addCalligraphyPlaque(eGroup, geometries, "天王殿", 4.8, 1.16, 0, stH + 5.82, bd * 0.5 + 0.5, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 2.0, mats.goldRoofTile, mats, "xieshan", false, occluders);

      walkables.push(
        makeRectWalkable({ id: "WALK_#02_INTERIOR_APRONS", label: "天王殿室内与前后廊", priority: 6, kind: "interior", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5 - 0.7, maxZ: az + bd * 0.5 + 0.7, yFn: () => 1.0 }),
      );
      addAxisStepsLocalZ(eGroup, geometries, 0, 5.8, bd * 0.5 + 2.5, 0, bd * 0.5 + 0.7, 1.0, 7, mats.stairTread, walkables, "WALK_#02_S_STEPS", "天王殿南7级阶", entity.anchor, 0, 8);
      addAxisStepsLocalZ(eGroup, geometries, 0, 5.8, -(bd * 0.5 + 0.7), 1.0, -(bd * 0.5 + 2.5), 0, 7, mats.stairTread, walkables, "WALK_#02_N_STEPS", "天王殿北7级阶", entity.anchor, 0, 8);
      for (const sx of [-7.6, 7.6]) {
        addAxisStepsLocalZ(eGroup, geometries, sx, 3.4, bd * 0.5 + 2.5, 0, bd * 0.5 + 0.7, 1.0, 7, mats.stairTread, walkables, `WALK_#02_S_STEPS_${sx}`, "天王殿侧南阶", entity.anchor, 0, 8);
        addAxisStepsLocalZ(eGroup, geometries, sx, 3.4, -(bd * 0.5 + 0.7), 1.0, -(bd * 0.5 + 2.5), 0, 7, mats.stairTread, walkables, `WALK_#02_N_STEPS_${sx}`, "天王殿侧北阶", entity.anchor, 0, 8);
      }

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

        // Split marble stylobate with recessed 18.4m grand stair slot flush with plaza
        const mainDepth = stairBackZ - northStyloZ;
        addBox(eGroup, geometries, styloW, stH, mainDepth, 0, stH * 0.5, (northStyloZ + stairBackZ) * 0.5, mats.whiteMarble, false, true);
        const flankW = (styloW - spec03.stairW) * 0.5;
        addBox(eGroup, geometries, flankW, stH, 3.0, -(stairHalfW + flankW * 0.5), stH * 0.5, stairBackZ + 1.5, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, flankW, stH, 3.0, stairHalfW + flankW * 0.5, stH * 0.5, stairBackZ + 1.5, mats.whiteMarble, false, true);
        // Polished imperial golden-brick interior floor (flush 6mm lift)
        addBox(eGroup, geometries, bw - 0.8, 0.006, bd - 0.8, 0, stH + 0.003, bodyCZ, mats.jinzhuanFloor);

        // Grand white marble cheek walls (`垂带石`) flanking the 18.4m ceremonial stair + south terrace balustrades
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.44, stH + 0.22, 3.16, side * (stairHalfW + 0.22), (stH + 0.22) * 0.5, (stairBackZ + southStyloZ) * 0.5, mats.whiteMarble, false, true);
        }
        addBox(eGroup, geometries, flankW - 0.4, 1.05, 0.36, -(stairHalfW + flankW * 0.5 + 0.15), stH + 0.525, southStyloZ - 0.2, mats.stoneRailing);
        addBox(eGroup, geometries, flankW - 0.4, 1.05, 0.36, stairHalfW + flankW * 0.5 + 0.15, stH + 0.525, southStyloZ - 0.2, mats.stoneRailing);
        colliders.push(
          localBoxToWorldCollider("COL_#03_RAIL_W", entity.anchor, 0, -styloW * 0.5, -stairHalfW - 0.15, southStyloZ - 0.45, southStyloZ + 0.05, stH, stH + 1.25, "guardrail"),
          localBoxToWorldCollider("COL_#03_RAIL_E", entity.anchor, 0, stairHalfW + 0.15, styloW * 0.5, southStyloZ - 0.45, southStyloZ + 0.05, stH, stH + 1.25, "guardrail"),
        );
        const nwGeo = createWangzhuNewelPostGeometry(0.22, 1.44);
        geometries.push(nwGeo);
        for (const nx of [-stairHalfW - 0.22, stairHalfW + 0.22, -16.5, 16.5, -22.0, 22.0, -27.4, 27.4]) {
          const nw = new THREE.Mesh(nwGeo, mats.whiteMarble);
          nw.position.set(nx, stH, southStyloZ - 0.2);
          eGroup.add(nw);
        }
        // Subtle carved foot-of-stair sculpted stone newels flanking lower entrance
        for (const side of [-1, 1] as const) {
          const fn = new THREE.Mesh(nwGeo, mats.whiteMarble);
          fn.scale.set(0.95, 0.82, 0.95);
          fn.position.set(side * (stairHalfW + 0.22), 0, southStyloZ + 0.12);
          eGroup.add(fn);
        }

        // Slotted south wall with grand imperial red stucco & harmonized 7.2×7.6m bi-fold main door!
        const wallMat03 = pickBuildingWallMat("#03", mats);
        buildSlottedWallZ(
          eGroup, geometries, southWallZ, bw, wallH, 0.9, stH,
          [
            { cx: -spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SW", doorLabel: "大雄宝殿南西门", initialOpen: true, style: "grand" },
            { cx: 0, w: doorW, h: doorH, doorId: "DOOR_#03_SC", doorLabel: "大雄宝殿南正门", initialOpen: true, bifold: true, style: "grand" },
            { cx: spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SE", doorLabel: "大雄宝殿南东门", initialOpen: true, style: "grand" },
          ],
          wallMat03, mats.cinnabarWood, entity.anchor, 0, "#03_S", colliders, mats, doorSpecs, "#03", occluders,
        );
        addBox(eGroup, geometries, bw, wallH, 0.9, 0, stH + wallH * 0.5, northWallZ, wallMat03, true, true, occluders);
        addBox(eGroup, geometries, 0.9, wallH, bd, -bw * 0.5, stH + wallH * 0.5, bodyCZ, wallMat03, true, true, occluders);
        addBox(eGroup, geometries, 0.9, wallH, bd, bw * 0.5, stH + wallH * 0.5, bodyCZ, wallMat03, true, true, occluders);
        // Stone dado base course wrapping #03 exterior perimeter
        addBox(eGroup, geometries, bw + 0.3, 0.72, 1.06, 0, stH + 0.36, northWallZ, mats.stoneRailing);
        addBox(eGroup, geometries, 1.06, 0.72, bd + 0.3, -bw * 0.5, stH + 0.36, bodyCZ, mats.stoneRailing);
        addBox(eGroup, geometries, 1.06, 0.72, bd + 0.3, bw * 0.5, stH + 0.36, bodyCZ, mats.stoneRailing);
        colliders.push(
          localBoxToWorldCollider("COL_#03_N", entity.anchor, 0, -bw * 0.5, bw * 0.5, northWallZ - 0.5, northWallZ + 0.5, 0, stH + wallH, "wall"),
          localBoxToWorldCollider("COL_#03_W", entity.anchor, 0, -bw * 0.5 - 0.5, -bw * 0.5 + 0.5, northWallZ, southWallZ, 0, stH + wallH, "wall"),
          localBoxToWorldCollider("COL_#03_E", entity.anchor, 0, bw * 0.5 - 0.5, bw * 0.5 + 0.5, northWallZ, southWallZ, 0, stH + wallH, "wall"),
        );

        // Distinct warm-ivory interior wall liners across N/W/E walls + wainscot, pilasters, recessed mural frames & framed clerestory windows (wallH = 13.2m)
        addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.9, stH, mats, bodyCZ);
        addBox(eGroup, geometries, bw - 1.0, 2.2, 0.14, 0, stH + 1.1, northWallZ + 0.52, mats.cinnabarWood);
        addBox(eGroup, geometries, bw - 1.0, 0.18, 0.22, 0, stH + 2.24, northWallZ + 0.52, mats.gildedBronze);
        for (const side of [-1, 1] as const) {
          const wx = side * (bw * 0.5 - 0.52);
          const extX = side * (bw * 0.5);
          addBox(eGroup, geometries, 0.14, 2.2, bd - 1.0, wx, stH + 1.1, bodyCZ, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.22, 0.18, bd - 1.0, wx, stH + 2.24, bodyCZ, mats.gildedBronze);
          for (const pz of [-12.0, -5.6, 0.8, 7.2]) {
            addBox(eGroup, geometries, 0.24, wallH - 2.4, 0.44, wx - side * 0.08, stH + 2.2 + (wallH - 2.4) * 0.5, pz, mats.cinnabarWood);
          }
          for (const bz of [-8.8, -2.4, 4.0]) {
            // Interior gilded mural niche frame (stays strictly inside hall wall, zero outside protrusion!)
            addBox(eGroup, geometries, 0.12, 4.4, 4.6, wx - side * 0.42, stH + 5.1, bz, mats.wallOchreHall);
            addBox(eGroup, geometries, 0.16, 0.2, 4.86, wx - side * 0.44, stH + 7.3, bz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.16, 0.2, 4.86, wx - side * 0.44, stH + 2.9, bz, mats.gildedBronze);
            // Authentic framed multi-mullion clerestory lattice window piercing wall cleanly on BOTH sides!
            addFramedLatticeWindow(eGroup, geometries, 4.2, 2.0, 0.92, extX, stH + 10.2, bz, "X", mats, 6, 3);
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

        // Authentic imperial 12-golden-column grid across 51.1×29.1m raised harmoniously to wallH=15.2m!
        const colPositions: Array<[number, number]> = [
          [-11.2, 5.4], [11.2, 5.4], [-18.2, 5.4], [18.2, 5.4],
          [-11.2, -1.8], [11.2, -1.8], [-18.2, -1.8], [18.2, -1.8],
          [-11.2, -9.2], [11.2, -9.2], [-18.2, -9.2], [18.2, -9.2],
        ];
        addInteriorColumnsAndBeams(
          eGroup, geometries, colPositions, bw, stH, wallH, 0.62, mats, entity.anchor, 0, "#03", colliders, 11.2,
        );
        for (const [cx, cz] of colPositions) {
          addBox(eGroup, geometries, 1.38, 0.24, 1.38, cx, stH + 1.0, cz, mats.gildedBronze);
          addBox(eGroup, geometries, 1.36, 0.22, 1.36, cx, stH + wallH - 2.2, cz, mats.gildedBronze);
          const dirToCenter = cx < 0 ? 1 : -1;
          addBox(eGroup, geometries, 1.85, 0.64, 0.44, cx + dirToCenter * 1.15, stH + wallH - 2.6, cz, mats.dougongTimber);
        }
        // Split transverse tie-beams to OUTER AISLES ONLY ([-25.4..-11.2] & [+11.2..+25.4])
        // ZERO horizontal beams ever cross the central nave!
        const sideBeamY = stH + wallH - 1.85; // stH + 13.35m (far out to sides!)
        for (const rz of [5.4, -1.8, -9.2]) {
          for (const side of [-1, 1] as const) {
            addBox(eGroup, geometries, 14.2, 0.72, 0.6, side * 18.3, sideBeamY, rz, mats.cinnabarWood);
            addBox(eGroup, geometries, 14.2, 0.18, 0.64, side * 18.3, sideBeamY - 0.42, rz, mats.gildedBronze);
            addBox(eGroup, geometries, 1.4, 0.74, 0.66, side * 11.2, stH + wallH - 0.55, rz, mats.darkTimber);
            addBox(eGroup, geometries, 0.74, 1.35, 0.74, side * 11.2, stH + wallH - 1.2, rz, mats.cinnabarWood);
          }
        }
        for (const bx of [-18.2, -11.2, 11.2, 18.2]) {
          addBox(eGroup, geometries, 0.58, 0.66, bd - 1.2, bx, sideBeamY, bodyCZ, mats.darkTimber);
          addBox(eGroup, geometries, 0.46, 0.16, bd - 1.2, bx, sideBeamY - 0.4, bodyCZ, mats.gildedBronze);
        }

        // Side-aisle coffered ceiling + stepped Imperial `藻井` tucked inside upper roof void above Buddha's 14.02m mandorla apex!
        // Tiers: 14.45m (bottom 14.24m, >0.22m above flame tip, >4.50m above head) -> 15.45m -> 16.35m (inside 25.0m ridge!)
        const sideCeilY = stH + wallH - 0.55; // stH + 12.65m
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 14.4, 0.3, bd - 1.0, side * 18.4, sideCeilY, bodyCZ, mats.darkTimber);
          for (const tz of [-11.8, -6.2, -0.6, 5.0, 10.2]) {
            addBox(eGroup, geometries, 14.2, 0.16, 0.24, side * 18.4, sideCeilY - 0.2, tz, mats.gildedBronze);
          }
        }
        const zjCZ = -2.8;
        const zjBaseY = stH + 14.45;
        // Short north/south ceiling aprons flanking the wide-open central nave (never close to Buddha!)
        addBox(eGroup, geometries, 22.8, 0.3, 4.0, 0, zjBaseY - 0.05, 11.3, mats.darkTimber);
        addBox(eGroup, geometries, 22.8, 0.3, 3.2, 0, zjBaseY - 0.05, -14.9, mats.darkTimber);
        // Tier 1 sculpted cinnabar caisson frame (z = -11.4 .. +5.8, outer side of Buddha!)
        addBox(eGroup, geometries, 21.6, 0.42, 1.1, 0, zjBaseY + 0.3, zjCZ + 8.6, mats.cinnabarWood);
        addBox(eGroup, geometries, 21.6, 0.42, 1.1, 0, zjBaseY + 0.3, zjCZ - 8.6, mats.cinnabarWood);
        addBox(eGroup, geometries, 1.2, 0.42, 18.2, -10.2, zjBaseY + 0.3, zjCZ, mats.cinnabarWood);
        addBox(eGroup, geometries, 1.2, 0.42, 18.2, 10.2, zjBaseY + 0.3, zjCZ, mats.cinnabarWood);
        // Tier 2 gilded octagon/coffer collar
        addBox(eGroup, geometries, 18.2, 0.38, 0.95, 0, zjBaseY + 1.0, zjCZ + 7.2, mats.gildedBronze);
        addBox(eGroup, geometries, 18.2, 0.38, 0.95, 0, zjBaseY + 1.0, zjCZ - 7.2, mats.gildedBronze);
        addBox(eGroup, geometries, 0.95, 0.38, 15.2, -8.6, zjBaseY + 1.0, zjCZ, mats.gildedBronze);
        addBox(eGroup, geometries, 0.95, 0.38, 15.2, 8.6, zjBaseY + 1.0, zjCZ, mats.gildedBronze);
        // Tier 3 soaring vaulted dark-timber dome & glowing lotus pearl
        addBox(eGroup, geometries, 17.6, 0.3, 14.8, 0, zjBaseY + 1.9, zjCZ, mats.darkTimber);
        const rosetteGeo = new THREE.CylinderGeometry(3.4, 4.0, 0.34, 12);
        const pearlGeo = new THREE.SphereGeometry(0.58, 12, 10);
        geometries.push(rosetteGeo, pearlGeo);
        const rosette = new THREE.Mesh(rosetteGeo, mats.gildedBronze);
        rosette.position.set(0, zjBaseY + 1.72, zjCZ);
        const pearl = new THREE.Mesh(pearlGeo, mats.incenseGlow);
        pearl.position.set(0, zjBaseY + 1.3, zjCZ);
        eGroup.add(rosette, pearl);

        // Monumental 3-tier Sumeru Altar (`19.6×6.2×2.0m`, exact parity!)
        const altarZ = -10.5;
        const altarW = 19.6;
        const altarD = 6.2;
        const altarH = 2.0;
        addBox(eGroup, geometries, altarW, 0.85, altarD, 0, stH + 0.425, altarZ, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, altarW - 0.85, 0.65, altarD - 0.75, 0, stH + 1.175, altarZ, mats.cinnabarWood);
        for (const px of [-7.5, -5.0, -2.5, 0, 2.5, 5.0, 7.5]) {
          addBox(eGroup, geometries, 1.85, 0.38, altarD - 0.62, px, stH + 1.175, altarZ, mats.gildedBronze);
        }
        addBox(eGroup, geometries, altarW - 0.25, 0.5, altarD - 0.15, 0, stH + 1.75, altarZ, mats.cinnabarWood, false, true);
        addBox(eGroup, geometries, altarW - 0.05, 0.1, altarD + 0.02, 0, stH + 1.98, altarZ, mats.gildedBronze);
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

        // Proportionally scaled gilded backdrop screen (10.8m tall, top at stH+12.8m framing Buddha halo cleanly!)
        const screenZ = altarZ - altarD * 0.5 + 0.35;
        addBox(eGroup, geometries, 17.6, 10.6, 0.42, 0, stH + altarH + 5.3, screenZ, mats.darkTimber);
        addBox(eGroup, geometries, 18.2, 0.42, 0.66, 0, stH + altarH + 10.75, screenZ, mats.gildedBronze);
        addBox(eGroup, geometries, 17.2, 9.8, 0.46, 0, stH + altarH + 5.2, screenZ + 0.04, mats.cinnabarWood);
        const haloRingGeo = new THREE.TorusGeometry(4.0, 0.26, 10, 28, Math.PI * 1.35);
        const haloDiskGeo = new THREE.CircleGeometry(3.85, 28);
        geometries.push(haloRingGeo, haloDiskGeo);
        const haloRing = new THREE.Mesh(haloRingGeo, mats.gildedBronze);
        haloRing.position.set(0, stH + altarH + 5.8, screenZ + 0.34);
        haloRing.rotation.z = -Math.PI * 0.175;
        const haloDisk = new THREE.Mesh(haloDiskGeo, mats.gildedBronze);
        haloDisk.position.set(0, stH + altarH + 5.8, screenZ + 0.3);
        eGroup.add(haloRing, haloDisk);
        for (const sx of [-6.3, 6.3]) {
          addBox(eGroup, geometries, 3.6, 6.8, 0.14, sx, stH + altarH + 3.5, screenZ + 0.28, mats.gildedBronze);
          addBox(eGroup, geometries, 3.1, 6.2, 0.16, sx, stH + altarH + 3.5, screenZ + 0.3, mats.darkTimber);
        }

        // Proportioned Shakyamuni Buddha (4.5×, head 9.74m / mandorla apex 14.02m above floor) + Ananda & Kasyapa (3.1×)
        addSacredStatueWithCollider(eGroup, geometries, "shakyamuni-abhaya", [0, stH + altarH, altarZ - 0.15], 4.5, mats, entity.anchor, 0, "#03_BUDDHA", colliders, true, 1.35);
        addSacredStatueWithCollider(eGroup, geometries, "ananda-anjali", [-6.3, stH + altarH, altarZ + 0.75], 3.1, mats, entity.anchor, 0, "#03_ANANDA", colliders, true, 0.85);
        addSacredStatueWithCollider(eGroup, geometries, "kasyapa-staff", [6.3, stH + altarH, altarZ + 0.75], 3.1, mats, entity.anchor, 0, "#03_KASYAPA", colliders, true, 0.85);

        // Hanging silk banners & 8 octagonal palace lanterns scaled cleanly to side-aisle beams (stH+11.35m)
        const bannerBodyGeo = new THREE.CylinderGeometry(0.28, 0.25, 4.4, 12);
        const bannerCapGeo = new THREE.CylinderGeometry(0.42, 0.35, 0.44, 12);
        const bannerTasselGeo = new THREE.ConeGeometry(0.16, 0.7, 8);
        geometries.push(bannerBodyGeo, bannerCapGeo, bannerTasselGeo);
        for (const bz of [5.4, 1.8, -1.8, -5.6]) {
          for (const bx of [-10.35, 10.35]) {
            const cap = new THREE.Mesh(bannerCapGeo, mats.gildedBronze);
            cap.position.set(bx, stH + 10.6, bz);
            const body = new THREE.Mesh(bannerBodyGeo, mats.cinnabarWood);
            body.position.set(bx, stH + 8.3, bz);
            const ring = new THREE.Mesh(bannerCapGeo, mats.gildedBronze);
            ring.scale.set(0.86, 0.32, 0.86);
            ring.position.set(bx, stH + 6.1, bz);
            const tassel = new THREE.Mesh(bannerTasselGeo, mats.gildedBronze);
            tassel.rotation.x = Math.PI;
            tassel.position.set(bx, stH + 5.6, bz);
            eGroup.add(cap, body, ring, tassel);
          }
        }
        const lanternBodyGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.2, 8);
        const lanternCapGeo = new THREE.ConeGeometry(0.78, 0.46, 8);
        geometries.push(lanternBodyGeo, lanternCapGeo);
        for (const [lx, lz] of [
          [-10.35, 8.8], [10.35, 8.8],
          [-14.8, 2.0], [14.8, 2.0],
          [-14.8, -5.6], [14.8, -5.6],
          [-10.35, -7.2], [10.35, -7.2],
        ] as Array<[number, number]>) {
          addBox(eGroup, geometries, 0.08, 4.4, 0.08, lx, stH + 9.2, lz, mats.darkTimber);
          const lBody = new THREE.Mesh(lanternBodyGeo, mats.lanternGlow);
          lBody.position.set(lx, stH + 6.5, lz);
          const lTop = new THREE.Mesh(lanternCapGeo, mats.gildedBronze);
          lTop.position.set(lx, stH + 7.33, lz);
          const lBot = new THREE.Mesh(lanternCapGeo, mats.gildedBronze);
          lBot.rotation.x = Math.PI;
          lBot.position.set(lx, stH + 5.7, lz);
          eGroup.add(lBody, lTop, lBot);
        }

        // Twin grand bronze floor incense urns flanking outer entrance bays
        const entryUrnBaseGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.6, 8);
        const entryUrnBowlGeo = new THREE.CylinderGeometry(0.58, 0.42, 0.9, 12);
        geometries.push(entryUrnBaseGeo, entryUrnBowlGeo);
        for (const sx of [-13.6, 13.6]) {
          const eb = new THREE.Mesh(entryUrnBaseGeo, mats.whiteMarble);
          eb.position.set(sx, stH + 0.3, 10.6);
          const eu = new THREE.Mesh(entryUrnBowlGeo, mats.bronzeBell);
          eu.position.set(sx, stH + 1.05, 10.6);
          eGroup.add(eb, eu);
          colliders.push(
            localBoxToWorldCollider(
              `COL_#03_ENTRY_URN_${sx < 0 ? "W" : "E"}`,
              entity.anchor, 0, sx - 0.72, sx + 0.72, 9.88, 11.32, stH, stH + 1.6, "prop",
            ),
          );
        }

        // 40 wing chanting cushions with wide central imperial aisle
        const cushionCoords: Array<[number, number]> = [];
        for (const cz of [-2.8, -0.9, 1.0, 2.9]) {
          for (const cx of [-9.6, -7.8, -6.0, -4.2, -2.5, 2.5, 4.2, 6.0, 7.8, 9.6]) {
            cushionCoords.push([cx, cz]);
          }
        }
        addPrayerCushions(eGroup, geometries, cushionCoords, stH, mats);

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

        // Open stately 6-pillar front colonnade ([±26.4, ±18.8, ±7.6]): 15.2m wide unobstructed central bay
        // and wide clear bays framing both 4.8m flanking doors at ±13.8!
        addEntasisPeristyle(
          eGroup, geometries, bw + 0.8, bd + 0.8, wallH, stH, mats, 0.44, true, false,
          { idPrefix: "#03", anchor: entity.anchor, rotYDeg: 0, colliders },
          5.2,
          bodyCZ,
          { customFrontXs: [-26.4, -18.8, -7.6, 7.6, 18.8, 26.4], baySpacingX: 8.8 },
        );

        // Monumental gilded carved plaque centered cleanly under lower eave above 7.6×6.8m main door!
        addCalligraphyPlaque(eGroup, geometries, "大雄宝殿", 10.6, 2.45, 0, stH + 8.95, southWallZ + 0.78, 0, mats);

        // Solid thick double-eave curved roof (`重檐歇山大殿`) with hollow gallery frieze & deep curved eaves!
        const roofGrp = new THREE.Group();
        roofGrp.position.set(0, 0, bodyCZ);
        eGroup.add(roofGrp);
        addEaveDougong(roofGrp, bw, bd, stH + wallH - 0.25, mats, "double-ang", 1.25, extraDisposeFns);
        addLegacyCurvedHallRoof(roofGrp, geometries, bw, bd, roofH, stH + wallH, spec03.eaveOverhang, mats.goldRoofTile, mats, "xieshan", true, occluders);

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
      addBox(eGroup, geometries, bw - 0.6, 0.006, bd - 0.6, 0, stH + 0.003, 0, mats.jinzhuanFloor);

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
      addEaveDougong(eGroup, bw, bd, stH + wallH - 0.22, mats, "double-ang", 1.0, extraDisposeFns);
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
      const stTopLocal = 0.5, bw = 12, bd = 4, wallH = 4.6;
      const h24WallMat = pickBuildingWallMat("#24", mats);
      addBox(eGroup, geometries, 14, 0.9, 6, 0, stTopLocal - 0.45, 0, mats.whiteMarble, false, true);
      buildSlottedWallZ(
        eGroup, geometries, bd * 0.5, bw, wallH, 0.45, stTopLocal,
        [{ cx: 0, w: 3.2, h: 3.6, doorId: "DOOR_#24_S", doorLabel: "后山门南门", initialOpen: true, style: "lattice" }],
        h24WallMat, mats.cinnabarWood, entity.anchor, 0, "#24_S", colliders, mats, doorSpecs, "#24", occluders,
      );
      buildSlottedWallZ(
        eGroup, geometries, -bd * 0.5, bw, wallH, 0.45, stTopLocal,
        [{ cx: 0, w: 3.2, h: 3.6, doorId: "DOOR_#24_N", doorLabel: "后山门北门", initialOpen: true, style: "lattice" }],
        h24WallMat, mats.cinnabarWood, entity.anchor, 0, "#24_N", colliders, mats, doorSpecs, "#24", occluders,
      );
      addBox(eGroup, geometries, 0.45, wallH, bd, -bw * 0.5, stTopLocal + wallH * 0.5, 0, h24WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.45, wallH, bd, bw * 0.5, stTopLocal + wallH * 0.5, 0, h24WallMat, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#24_W", entity.anchor, 0, -bw * 0.5 - 0.25, -bw * 0.5 + 0.25, -bd * 0.5, bd * 0.5, 0, 6, "wall"),
        localBoxToWorldCollider("COL_#24_E", entity.anchor, 0, bw * 0.5 - 0.25, bw * 0.5 + 0.25, -bd * 0.5, bd * 0.5, 0, 6, "wall"),
      );
      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.45, stTopLocal, mats, 0, { w: true, e: true });
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stTopLocal, wallH, 3.0, mats);
      addCalligraphyPlaque(eGroup, geometries, "慈云北门", 2.8, 0.88, 0, stTopLocal + 4.15, bd * 0.5 + 0.36, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, 3.0, stTopLocal + wallH, 1.4, mats.goldRoofTile, mats, "xieshan", false, occluders);

      walkables.push(
        makeRectWalkable({ id: "WALK_#24_INTERIOR", label: "后山门穿堂与前后缓坪", priority: 8, kind: "interior", minX: -1.9, maxX: 1.9, minZ: -99.65, maxZ: -94.3, yFn: () => 3.21 }),
        makeRectWalkable({ id: "WALK_#24_S_FORECOURT", label: "后山门南前坪(T04)", priority: 8, kind: "apron", minX: -1.9, maxX: 1.9, minZ: -92.8, maxZ: -91.5, yFn: () => 2.4 }),
        makeRectWalkable({ id: "WALK_#24_N_FLUSH_PAVING", label: "后山门北过渡铺装(T03)", priority: 9, kind: "apron", minX: -1.9, maxX: 1.9, minZ: -100.25, maxZ: -99.65, yFn: () => 3.082 }),
      );
      addAxisStepsLocalZ(eGroup, geometries, 0, 3.8, 2.7, 0.5, 4.2, -0.31, 6, mats.stairTread, walkables, "WALK_#24_S_STEPS", "后山门南6级阶(T04)", entity.anchor, 0, 9);
      addBox(eGroup, geometries, 3.8, 0.35, 1.3, 0, -0.31 - 0.175 + 0.02, 4.85, mats.graniteFlagstone, false, true);
      addBox(eGroup, geometries, 3.8, 0.5, 0.6, 0, 0.372 - 0.25, -2.95, mats.graniteFlagstone, false, true);

      portalProbes.push(
        { buildingId: "#24", label: "后山门南门", x: 0, z: -95, expectedY: 3.21, radiusM: 0.5 },
        { buildingId: "#24", label: "后山门北门", x: 0, z: -99, expectedY: 3.21, radiusM: 0.5 },
        { buildingId: "#24", label: "后山门北过渡铺装", x: 0, z: -99.95, expectedY: 3.082, radiusM: 0.5 },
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

      const wallH = 3.55;
      addBox(eGroup, geometries, 0.35, wallH, 8, 3, stH + wallH * 0.5, 0, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 6, wallH, 0.35, 0, stH + wallH * 0.5, -4, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 6, wallH, 0.35, 0, stH + wallH * 0.5, 4, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH, 5.1, -3, stH + wallH * 0.5, -1.45, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH, 1.1, -3, stH + wallH * 0.5, 3.45, h32WallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.35, wallH - 2.4, 1.8, -3, stH + 2.4 + (wallH - 2.4) * 0.5, 2.0, h32WallMat, false, true, occluders);
      addInteriorWallLiners(eGroup, geometries, 6, 8, wallH, 0.35, stH, mats, 0, { n: true, s: true, e: true });
      addBox(eGroup, geometries, 0.44, 2.4, 0.16, -3, stH + 1.2, 1.18, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.44, 2.4, 0.16, -3, stH + 1.2, 2.82, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.46, 0.2, 1.96, -3, stH + 2.48, 2.0, mats.cinnabarWood);
      addCalligraphyPlaque(eGroup, geometries, "东净房", 1.65, 0.44, -3.32, stH + 2.75, 2.0, -Math.PI * 0.5, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, 6.2, 8.2, 1.55, stH + wallH, 0.72, mats.greyRoofTile, mats, "xuanshan", false, occluders);

      doorSpecs.push({
        id: "DOOR_#32_W",
        buildingId: "#32",
        label: "南麓东净房门",
        worldCenter: [41.0, stH, 164.0],
        rotYDeg: -90,
        widthM: 1.72,
        heightM: 2.36,
        thicknessM: 0.08,
        initialOpen: true,
        swingDir: -1,
        style: "panel",
      });

      colliders.push(
        { id: "COL_#32_E", minX: 46.8, maxX: 47.2, minZ: 158, maxZ: 166, minY: 0, maxY: 4, kind: "wall" },
        { id: "COL_#32_N", minX: 41, maxX: 47, minZ: 157.8, maxZ: 158.2, minY: 0, maxY: 4, kind: "wall" },
        { id: "COL_#32_S", minX: 41, maxX: 47, minZ: 165.8, maxZ: 166.2, minY: 0, maxY: 4, kind: "wall" },
        { id: "COL_#32_W_N", minX: 40.82, maxX: 41.18, minZ: 158, maxZ: 163.1, minY: 0, maxY: 4, kind: "wall" },
        { id: "COL_#32_W_S", minX: 40.82, maxX: 41.18, minZ: 164.9, maxZ: 166, minY: 0, maxY: 4, kind: "wall" },
      );

      walkables.push(
        makeRectWalkable({ id: "WALK_#32_W_STEPS", label: "南麓东净房内凹2级阶(T05)", priority: 9, kind: "stair", minX: 40.3, maxX: 40.6, minZ: 163.1, maxZ: 164.9, yFn: () => 0.15, pad: 0.03 }),
        makeRectWalkable({ id: "WALK_#32_INTERIOR_APRON", label: "南麓东净房室内", priority: 8, kind: "interior", minX: 40.6, maxX: 47.0, minZ: 158.0, maxZ: 166.0, yFn: () => 0.3 }),
      );
      portalProbes.push({ buildingId: "#32", label: "南麓东净房西门", x: 41.0, z: 164.0, expectedY: 0.3, radiusM: 0.45 });
      zoneNames.push({ id: "Z-H32", name: "南麓东净房", minX: 40.5, maxX: 47.5, minZ: 157.5, maxZ: 166.5, priority: 6 });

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
      const doubleEave = bh >= 15.0;
      const roofH = Math.max(3.0, Math.min(9.2, (bh - stH) * (isGolden ? 0.51 : 0.48)));
      const wallH = Math.max(3.6, bh - stH - roofH);
      const sideWallMat = pickBuildingWallMat(entity.id, mats);

      addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
      addBox(eGroup, geometries, bw - 0.5, 0.006, bd - 0.5, 0, stH + 0.003, 0, mats.jinzhuanFloor);

      const doorW = Math.min(3.8, Math.max(2.6, bw * 0.2));
      const doorH = Math.min(4.0, wallH * 0.72);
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
          style: "lattice",
        }],
        sideWallMat, mats.cinnabarWood, entity.anchor, entity.rotYDeg,
        `${entity.id}_S`, colliders, mats, doorSpecs, entity.id, occluders,
      );
      addBox(eGroup, geometries, bw, wallH, 0.48, 0, stH + wallH * 0.5, -bd * 0.5, sideWallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.48, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, sideWallMat, true, true, occluders);
      addBox(eGroup, geometries, 0.48, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, sideWallMat, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider(`COL_${entity.id}_N`, entity.anchor, entity.rotYDeg, -bw * 0.5, bw * 0.5, -bd * 0.5 - 0.3, -bd * 0.5 + 0.3, 0, wallH + 2, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_W`, entity.anchor, entity.rotYDeg, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, wallH + 2, "wall"),
        localBoxToWorldCollider(`COL_${entity.id}_E`, entity.anchor, entity.rotYDeg, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, wallH + 2, "wall"),
      );

      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.48, stH, mats);
      addSacredStatueWithCollider(
        eGroup, geometries, deitySpec.archetype,
        [0, stH, -bd * 0.24], deitySpec.scale, mats,
        entity.anchor, entity.rotYDeg, entity.id, colliders, true, 0.9,
      );

      if (entity.id === "#14") {
        addSacredStatueWithCollider(eGroup, geometries, "arhat-long-brow", [-4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A1", colliders, true, 0.65);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-stupa-bearer", [4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A2", colliders, true, 0.65);
      }

      // Rich interior furnishings tailored to each hall's monastic purpose!
      if (entity.id === "#19") {
        // Layered carved timber sutra bookshelves (`万卷经架`) filled with boxed sutra sets (`函套`),
        // thread-bound volumes (`线装书`), cream title labels (`题签`), and rolled scrolls (`卷轴`).
        const shelfXs = [6.5, 10.5, 14.0];
        const shelfH = 3.85;
        const shelfD = 5.2;
        const shelfW = 0.64;
        const shelfZ = -1.2;
        const shelfLevels = [0.42, 1.12, 1.82, 2.52, 3.22];
        const boxSetMats: THREE.Matrix4[] = [];
        const labelMats: THREE.Matrix4[] = [];
        const bookMats: THREE.Matrix4[] = [];
        const scrollMats: THREE.Matrix4[] = [];
        const scrollRodMats: THREE.Matrix4[] = [];
        const tmpMat = new THREE.Matrix4();
        const tmpQ = new THREE.Quaternion();
        const tmpQScroll = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 0.5, 0, 0));
        const tmpPos = new THREE.Vector3();
        const tmpScale = new THREE.Vector3();

        for (const side of [-1, 1] as const) {
          for (const bx of shelfXs) {
            const sx = side * bx;
            // Base kick plinth & top cornice header
            addBox(eGroup, geometries, shelfW + 0.08, 0.22, shelfD + 0.08, sx, stH + 0.11, shelfZ, mats.darkTimber);
            addBox(eGroup, geometries, shelfW + 0.14, 0.2, shelfD + 0.14, sx, stH + shelfH - 0.1, shelfZ, mats.cinnabarWood);
            // Thin solid center backing spine so books read crisp from both aisles
            addBox(eGroup, geometries, 0.05, shelfH - 0.36, shelfD - 0.12, sx, stH + shelfH * 0.5, shelfZ, mats.darkTimber);
            // 4 vertical bay dividers
            for (const dz of [-2.52, -0.84, 0.84, 2.52]) {
              addBox(eGroup, geometries, shelfW, shelfH - 0.32, 0.1, sx, stH + shelfH * 0.5, shelfZ + dz, mats.darkTimber);
            }
            // 5 horizontal plank shelves
            for (const sy of shelfLevels) {
              addBox(eGroup, geometries, shelfW, 0.07, shelfD - 0.04, sx, stH + sy, shelfZ, mats.cinnabarWood);
            }

            // Populate every bay on both inward/outward faces with authentic sutras!
            for (const face of [-1, 1] as const) {
              const fOffX = sx + face * 0.16;
              for (let lv = 0; lv < shelfLevels.length; lv++) {
                const baseY = stH + shelfLevels[lv] + 0.035;
                for (let bay = 0; bay < 3; bay++) {
                  const bayStartZ = shelfZ - 2.38 + bay * 1.68;
                  const mode = (lv + bay + (side > 0 ? 1 : 0)) % 3;
                  if (mode === 0) {
                    // Stacked cloth-wrapped sutra box sets (`函套`) with cream `题签` slips
                    for (let bi = 0; bi < 4; bi++) {
                      const bz = bayStartZ + 0.18 + bi * 0.36;
                      const bhSet = 0.32 + ((bi + lv) % 2) * 0.07;
                      tmpPos.set(fOffX, baseY + bhSet * 0.5, bz);
                      tmpScale.set(0.24, bhSet, 0.28);
                      tmpMat.compose(tmpPos, tmpQ, tmpScale);
                      boxSetMats.push(tmpMat.clone());
                      // Front cream title slip
                      tmpPos.set(fOffX + face * 0.128, baseY + bhSet * 0.58, bz);
                      tmpScale.set(0.015, bhSet * 0.58, 0.07);
                      tmpMat.compose(tmpPos, tmpQ, tmpScale);
                      labelMats.push(tmpMat.clone());
                    }
                  } else if (mode === 1) {
                    // Dense rows of vertical thread-bound volumes (`线装书`)
                    for (let vi = 0; vi < 8; vi++) {
                      const vz = bayStartZ + 0.08 + vi * 0.18;
                      const vhBook = 0.34 + ((vi * 3 + lv) % 4) * 0.03;
                      tmpPos.set(fOffX, baseY + vhBook * 0.5, vz);
                      tmpScale.set(0.22, vhBook, 0.12);
                      tmpMat.compose(tmpPos, tmpQ, tmpScale);
                      bookMats.push(tmpMat.clone());
                      if (vi % 2 === 0) {
                        tmpPos.set(fOffX + face * 0.118, baseY + vhBook * 0.62, vz);
                        tmpScale.set(0.014, vhBook * 0.44, 0.045);
                        tmpMat.compose(tmpPos, tmpQ, tmpScale);
                        labelMats.push(tmpMat.clone());
                      }
                    }
                  } else {
                    // Stacked rolled silk sutra scrolls (`卷轴`) with gilded end-caps
                    for (let sr = 0; sr < 2; sr++) {
                      for (let sc = 0; sc < 3; sc++) {
                        const sz = bayStartZ + 0.26 + sc * 0.46;
                        const syRoll = baseY + 0.07 + sr * 0.12;
                        tmpPos.set(fOffX, syRoll, sz);
                        tmpScale.set(0.06, 0.36, 0.06);
                        tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                        scrollMats.push(tmpMat.clone());
                        tmpPos.set(fOffX + face * 0.145, syRoll, sz);
                        tmpScale.set(0.032, 0.06, 0.032);
                        tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                        scrollRodMats.push(tmpMat.clone());
                      }
                    }
                  }
                }
              }
            }

            colliders.push(
              localBoxToWorldCollider(`COL_#19_SHELF_${side}_${bx}`, entity.anchor, entity.rotYDeg, sx - 0.36, sx + 0.36, shelfZ - shelfD * 0.5 - 0.05, shelfZ + shelfD * 0.5 + 0.05, stH, stH + shelfH, "prop"),
            );
          }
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
        pushInst("SUTRA_BOX_SETS", unitBox, mats.carvedDoor, boxSetMats);
        pushInst("SUTRA_TITLE_SLIPS", unitBox, mats.plasterWarm, labelMats);
        pushInst("SUTRA_VOLUMES", unitBox, mats.cinnabarWood, bookMats);
        pushInst("SUTRA_SCROLLS", unitCyl, mats.plasterWarm, scrollMats);
        pushInst("SUTRA_SCROLL_RODS", unitCyl, mats.gildedBronze, scrollRodMats);

        // Two carved reading tables + four monastic benches in the south bays for sutra study
        for (const side of [-1, 1] as const) {
          const tx = side * 6.8;
          const tz = 3.8;
          addBox(eGroup, geometries, 3.2, 0.1, 1.05, tx, stH + 0.76, tz, mats.cinnabarWood, false, true);
          for (const lx of [-1.4, 1.4]) {
            for (const lz of [-0.38, 0.38]) {
              addBox(eGroup, geometries, 0.1, 0.74, 0.1, tx + lx, stH + 0.37, tz + lz, mats.darkTimber);
            }
          }
          addBox(eGroup, geometries, 0.75, 0.08, 0.55, tx - 0.55, stH + 0.85, tz, mats.plasterWarm);
          addBox(eGroup, geometries, 0.48, 0.12, 0.36, tx + 0.65, stH + 0.87, tz, mats.carvedDoor);
          for (const bOff of [-0.88, 0.88]) {
            addBox(eGroup, geometries, 2.4, 0.07, 0.34, tx, stH + 0.44, tz + bOff, mats.darkTimber);
            addBox(eGroup, geometries, 0.09, 0.42, 0.28, tx - 0.95, stH + 0.21, tz + bOff, mats.darkTimber);
            addBox(eGroup, geometries, 0.09, 0.42, 0.28, tx + 0.95, stH + 0.21, tz + bOff, mats.darkTimber);
          }
          colliders.push(
            localBoxToWorldCollider(`COL_#19_READTABLE_${side}`, entity.anchor, entity.rotYDeg, tx - 1.65, tx + 1.65, tz - 0.6, tz + 0.6, stH, stH + 0.9, "prop"),
          );
        }
        addPrayerCushions(eGroup, geometries, [[-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24]], stH, mats);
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
        // 4 tall side silk banners framing the sermon hall
        for (const side of [-1, 1] as const) {
          for (const bz of [-3.5, 2.5]) {
            addBox(eGroup, geometries, 0.12, 0.12, 1.35, side * 12.2, stH + 6.4, bz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.08, 3.8, 1.05, side * 12.2, stH + 4.4, bz, mats.cinnabarWood);
            addBox(eGroup, geometries, 0.1, 0.25, 1.15, side * 12.2, stH + 2.45, bz, mats.gildedBronze);
          }
        }
      } else if (entity.id === "#04" || entity.id === "#05") {
        // Twin gilt standing lotus lamps, side incense stands, and 6 kneeling cushions for main flanking halls
        for (const side of [-1, 1] as const) {
          const lx = side * 5.6;
          const lz = -1.6;
          addBox(eGroup, geometries, 0.72, 0.22, 0.72, lx, stH + 0.11, lz, mats.whiteMarble);
          addBox(eGroup, geometries, 0.18, 2.15, 0.18, lx, stH + 1.28, lz, mats.gildedBronze);
          addBox(eGroup, geometries, 0.56, 0.48, 0.56, lx, stH + 2.58, lz, mats.lanternGlow);
          addBox(eGroup, geometries, 0.74, 0.16, 0.74, lx, stH + 2.9, lz, mats.gildedBronze);
          // Side offering/incense stand
          const ix = side * 8.6;
          const iz = -2.2;
          addBox(eGroup, geometries, 1.4, 0.96, 0.78, ix, stH + 0.48, iz, mats.cinnabarWood);
          addBox(eGroup, geometries, 1.5, 0.08, 0.86, ix, stH + 0.98, iz, mats.gildedBronze);
          colliders.push(
            localBoxToWorldCollider(`COL_${entity.id}_LAMP_${side}`, entity.anchor, entity.rotYDeg, lx - 0.4, lx + 0.4, lz - 0.4, lz + 0.4, stH, stH + 3.0, "prop"),
          );
        }
        addPrayerCushions(
          eGroup, geometries,
          [[-3.2, bd * 0.24], [-1.6, bd * 0.24], [0, bd * 0.24], [1.6, bd * 0.24], [3.2, bd * 0.24], [0, bd * 0.34]],
          stH, mats,
        );
        // Distinct framed wall murals & dado molding matching Guanyin (ochre/ivory lotus) vs Dizang (dark lacquer/bronze)
        const muralAccent = entity.id === "#04" ? mats.wallOchreHall : mats.cinnabarWood;
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.14, 1.35, bd - 1.2, side * (bw * 0.5 - 0.55), stH + 0.68, 0, mats.darkTimber);
          for (const mz of [-4.5, 0.5, 5.5]) {
            addBox(eGroup, geometries, 0.1, 2.8, 3.2, side * (bw * 0.5 - 0.52), stH + 3.4, mz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.12, 2.45, 2.85, side * (bw * 0.5 - 0.5), stH + 3.4, mz, muralAccent);
          }
        }
      } else if (entity.id === "#06" || entity.id === "#07") {
        // #06 祖师殿 (patriarch portrait niches) / #07 伽蓝殿 (martial guardian banners & braziers)
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.14, 1.25, bd - 1.2, side * (bw * 0.5 - 0.55), stH + 0.62, 0, mats.darkTimber);
          for (const mz of [-3.2, 2.0]) {
            addBox(eGroup, geometries, 0.1, 2.6, 2.4, side * (bw * 0.5 - 0.52), stH + 3.1, mz, mats.gildedBronze);
            addBox(eGroup, geometries, 0.12, 2.25, 2.05, side * (bw * 0.5 - 0.5), stH + 3.1, mz, entity.id === "#06" ? mats.plasterWarm : mats.cinnabarWood);
          }
          const lx = side * 4.8;
          addBox(eGroup, geometries, 0.56, 0.2, 0.56, lx, stH + 0.1, -1.4, mats.whiteMarble);
          addBox(eGroup, geometries, 0.16, 1.75, 0.16, lx, stH + 1.0, -1.4, mats.bronzeBell);
          addBox(eGroup, geometries, 0.46, 0.42, 0.46, lx, stH + 2.05, -1.4, mats.lanternGlow);
          colliders.push(
            localBoxToWorldCollider(`COL_${entity.id}_LAMP_${side}`, entity.anchor, entity.rotYDeg, lx - 0.35, lx + 0.35, -1.75, -1.05, stH, stH + 2.3, "prop"),
          );
        }
        addPrayerCushions(eGroup, geometries, [[-3.0, bd * 0.24], [-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24], [3.0, bd * 0.24]], stH, mats);
      } else if (entity.id === "#08" || entity.id === "#09") {
        // #08 药师殿 (apothecary herb cabinets & amber lamps) / #09 普贤殿 (chanting lecterns & gilt side banners)
        for (const side of [-1, 1] as const) {
          if (entity.id === "#08") {
            addBox(eGroup, geometries, 0.68, 2.8, 4.4, side * (bw * 0.5 - 0.85), stH + 1.4, -1.0, mats.darkTimber);
            addBox(eGroup, geometries, 0.72, 2.4, 4.0, side * (bw * 0.5 - 0.85), stH + 1.4, -1.0, mats.cinnabarWood);
          } else {
            addBox(eGroup, geometries, 1.6, 0.1, 0.75, side * 4.8, stH + 0.88, -0.8, mats.cinnabarWood);
            addBox(eGroup, geometries, 1.45, 0.82, 0.62, side * 4.8, stH + 0.41, -0.8, mats.darkTimber);
            addBox(eGroup, geometries, 0.08, 2.8, 0.9, side * 6.8, stH + 3.8, -1.6, mats.gildedBronze);
          }
          addBox(eGroup, geometries, 0.48, 0.18, 0.48, side * 4.2, stH + 0.09, -2.6, mats.whiteMarble);
          addBox(eGroup, geometries, 0.34, 1.4, 0.34, side * 4.2, stH + 0.86, -2.6, mats.lanternGlow);
          colliders.push(
            localBoxToWorldCollider(`COL_${entity.id}_SIDE_${side}`, entity.anchor, entity.rotYDeg, side * 4.2 - 0.3, side * 4.2 + 0.3, -2.9, -2.3, stH, stH + 1.7, "prop"),
          );
        }
        addPrayerCushions(eGroup, geometries, [[-3.0, bd * 0.24], [-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24], [3.0, bd * 0.24]], stH, mats);
      } else if (entity.id === "#14") {
        // #14 罗汉堂: stepped perimeter gallery plinths & 4 extra seated arhats flanking the walls
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 1.4, 0.65, bd - 3.6, side * (bw * 0.5 - 1.35), stH + 0.325, -0.5, mats.whiteMarble, false, true);
          addBox(eGroup, geometries, 1.46, 0.08, bd - 3.5, side * (bw * 0.5 - 1.35), stH + 0.68, -0.5, mats.cinnabarWood);
          colliders.push(
            localBoxToWorldCollider(`COL_#14_GALLERY_${side}`, entity.anchor, entity.rotYDeg, side * (bw * 0.5 - 1.35) - 0.72, side * (bw * 0.5 - 1.35) + 0.72, -bd * 0.5 + 1.3, bd * 0.5 - 2.3, stH, stH + 0.8, "altar"),
          );
        }
        addSacredStatueWithCollider(eGroup, geometries, "arhat-long-brow", [-bw * 0.5 + 1.35, stH + 0.72, -2.2], 1.15, mats, entity.anchor, entity.rotYDeg, "#14_WL1", colliders, false, 0.45, Math.PI * 0.5);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-stupa-bearer", [bw * 0.5 - 1.35, stH + 0.72, -2.2], 1.15, mats, entity.anchor, entity.rotYDeg, "#14_EL1", colliders, false, 0.45, -Math.PI * 0.5);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-dragon-tamer", [-bw * 0.5 + 1.35, stH + 0.72, 1.8], 1.15, mats, entity.anchor, entity.rotYDeg, "#14_WL2", colliders, false, 0.45, Math.PI * 0.5);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-long-brow", [bw * 0.5 - 1.35, stH + 0.72, 1.8], 1.15, mats, entity.anchor, entity.rotYDeg, "#14_EL2", colliders, false, 0.45, -Math.PI * 0.5);
        addPrayerCushions(eGroup, geometries, [[-1.6, bd * 0.24], [0, bd * 0.24], [1.6, bd * 0.24]], stH, mats);
      } else if (entity.id === "#28M" || entity.id === "#12") {
        // Serene grand Chan Hall (#28M raised master seat, robe/tea cabinets, hanging lanterns & 24 cushions; #12 calligraphy scrolls & 12 cushions)
        const isGrandChan = entity.id === "#28M";
        const rowZ = isGrandChan ? [-4.0, -1.2, 1.6, 4.4] : [-1.2, 1.2, 3.2];
        const rowX = isGrandChan ? [-11, -7.5, -4, 4, 7.5, 11] : [-4.2, -2.1, 2.1, 4.2];
        const cPos: Array<[number, number]> = [];
        for (const rz of rowZ) for (const rx of rowX) cPos.push([rx, rz]);
        addPrayerCushions(eGroup, geometries, cPos, stH, mats);
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.14, 1.2, bd - 1.6, side * (bw * 0.5 - 0.55), stH + 0.6, 0, mats.darkTimber);
          if (isGrandChan) {
            // Side robe/cushion cabinets & warm hanging paper lanterns
            addBox(eGroup, geometries, 0.72, 2.2, 5.2, side * (bw * 0.5 - 1.0), stH + 1.1, 0, mats.darkTimber);
            for (const lz of [-5.2, 0, 5.2]) {
              addBox(eGroup, geometries, 0.6, 0.78, 0.6, side * 11.8, stH + wallH - 2.0, lz, mats.lanternGlow);
              addBox(eGroup, geometries, 0.66, 0.1, 0.66, side * 11.8, stH + wallH - 1.56, lz, mats.darkTimber);
            }
          } else {
            addBox(eGroup, geometries, 0.1, 2.2, 1.6, side * (bw * 0.5 - 0.52), stH + 3.0, 0, mats.plasterWarm);
          }
        }
        if (isGrandChan) {
          // Elevated Chan Master backing screen framing meditation Buddha
          addBox(eGroup, geometries, 7.6, 4.2, 0.22, 0, stH + 2.1, -bd * 0.5 + 1.6, mats.darkTimber);
          addBox(eGroup, geometries, 6.8, 3.6, 0.25, 0, stH + 2.1, -bd * 0.5 + 1.64, mats.wallOchreHall);
        }
      } else {
        addPrayerCushions(eGroup, geometries, [[-1.5, bd * 0.24], [0, bd * 0.24], [1.5, bd * 0.24]], stH, mats);
      }

      if (bw >= 18) {
        addInteriorColumnsAndBeams(
          eGroup, geometries,
          [[-bw * 0.28, -bd * 0.12], [bw * 0.28, -bd * 0.12]],
          bw, stH, wallH, 0.26, mats, entity.anchor, entity.rotYDeg, entity.id, colliders,
        );
      }
      addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats, {
        withCaisson: entity.id === "#04" || entity.id === "#05" || entity.id === "#18" || entity.id === "#19" || entity.id === "#28M",
      });

      if (deitySpec.hasOffering) {
        const tableWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH, bd * 0.08);
        const standWorld = localPtToWorld(entity.anchor, entity.rotYDeg, 0, stH, bd * 0.24);
        offeringStations.push({
          id: `STATION_${entity.id}`,
          hallId: entity.id,
          hallName: deitySpec.plaque,
          kind: entity.id === "#19" ? "sutra" : "altar",
          standPos: standWorld,
          targetPos: tableWorld,
          rotYDeg: entity.rotYDeg,
          triggerRadiusM: 4.5,
        });
      }

      addEntasisPeristyle(
        eGroup, geometries, bw + 0.9, bd + 0.9, wallH, stH, mats, 0.25, true, false,
        { idPrefix: entity.id, anchor: entity.anchor, rotYDeg: entity.rotYDeg, colliders },
        doorW * 0.5 + 1.6,
        0,
        { baySpacingX: 7.8 },
      );
      if (bw >= 18) addEaveDougong(eGroup, bw, bd, stH + wallH - 0.16, mats, doubleEave ? "double-ang" : "single-tie", 0.8, extraDisposeFns);
      const plaqueH = Math.min(1.05, Math.max(0.68, wallH * 0.18));
      const plaqueY = Math.min(stH + wallH - 1.2, stH + doorH + 0.62);
      addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, Math.min(4.6, doorW + 0.6), plaqueH, 0, plaqueY, bd * 0.5 + 0.46, 0, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 1.6, isGolden ? mats.goldRoofTile : mats.greyRoofTile, mats, "xieshan", doubleEave, occluders);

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
      if (["#04", "#05", "#18", "#19"].includes(entity.id)) {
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

    // ------------------------------------------------------------
    // 15. ALL REMAINING BUILDINGS (#13,#15,#16,#17,#20,#21,#22,#23,#33,#34,#35,#42,#28S01..S10)
    //     Upgraded from solid sealed boxes to REAL HOLLOW ENTERABLE BUILDINGS with:
    //     - Slotted front walls + world colliders
    //     - REAL interactive double-leaf hinged doors (start closed, [O] opens!)
    //     - Interior floor + purpose-matched furniture (desk/bed/tea table/cushions/hearth)
    //     - Curved Chinese roofs, entasis columns, stone plinths & pillar colliders!
    // ------------------------------------------------------------
    const bw = entity.bodySize.width;
    const bd = entity.bodySize.depth;
    const bh = entity.bodySize.height;
    const stH = entity.stylobate?.height ?? 0.5;
    const stW = entity.stylobate?.width ?? bw + 2.2;
    const stD = entity.stylobate?.depth ?? bd + 2.2;
    const isGolden = GOLDEN_HALL_IDS.has(entity.id);
    const roofH = Math.max(2.0, Math.min(5.2, (bh - stH) * 0.44));
    const wallH = Math.max(2.5, bh - stH - roofH);
    const isCottage = entity.id.startsWith("#28S");
    const wallT = isCottage ? 0.28 : 0.4;
    const shortTitle = entity.name.replace(/（.*?）/g, "").trim();

    addBox(eGroup, geometries, stW, stH, stD, 0, stH * 0.5, 0, mats.whiteMarble, false, true);
    addBox(eGroup, geometries, bw - 0.35, 0.006, bd - 0.35, 0, stH + 0.003, 0, mats.jinzhuanFloor);

    const doorW = Math.min(3.2, Math.max(1.85, bw * 0.28));
    const doorH = Math.min(3.2, wallH * 0.78);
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
        style: isCottage ? "panel" : "lattice",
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
    colliders.push(
      localBoxToWorldCollider(`COL_${entity.id}_N`, entity.anchor, entity.rotYDeg, -bw * 0.5, bw * 0.5, -bd * 0.5 - wallT * 0.55, -bd * 0.5 + wallT * 0.55, stH, stH + wallH, "wall"),
      localBoxToWorldCollider(`COL_${entity.id}_W`, entity.anchor, entity.rotYDeg, -bw * 0.5 - wallT * 0.55, -bw * 0.5 + wallT * 0.55, -bd * 0.5, bd * 0.5, stH, stH + wallH, "wall"),
      localBoxToWorldCollider(`COL_${entity.id}_E`, entity.anchor, entity.rotYDeg, bw * 0.5 - wallT * 0.55, bw * 0.5 + wallT * 0.55, -bd * 0.5, bd * 0.5, stH, stH + wallH, "wall"),
    );

    // Distinct warm-ivory interior wall liners + functional furniture + exposed timber interior roof structure!
    addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, wallT, stH, mats);
    addFunctionalInteriorProps(eGroup, geometries, entity.id, bw, bd, stH, mats, entity.anchor, entity.rotYDeg, colliders);
    addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats);

    addBox(eGroup, geometries, bw + 0.35, 0.32, bd + 0.35, 0, stH + wallH - 0.12, 0, mats.darkTimber);
    addEntasisPeristyle(eGroup, geometries, bw + 0.65, bd + 0.65, wallH, stH, mats, isCottage ? 0.16 : 0.22, true, false, {
      idPrefix: entity.id,
      anchor: entity.anchor,
      rotYDeg: entity.rotYDeg,
      colliders,
    });
    addLegacyCurvedHallRoof(
      eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 1.25,
      isGolden ? mats.goldRoofTile : mats.greyRoofTile, mats,
      isCottage ? "xuanshan" : "xieshan",
      false,
      occluders,
    );
    if (!isCottage && shortTitle.length <= 6) {
      addCalligraphyPlaque(eGroup, geometries, shortTitle, Math.min(2.8, bw * 0.42), 0.68, 0, Math.min(stH + wallH - 0.82, stH + doorH + 0.52), bd * 0.5 + 0.36, 0, mats);
    }

    const riserCount = Math.max(2, Math.round(stH / 0.16));
    const secStairRun = Math.min(1.8, riserCount * 0.3);
    addAxisStepsLocalZ(
      eGroup, geometries, 0, Math.min(3.4, doorW + 0.7),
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
