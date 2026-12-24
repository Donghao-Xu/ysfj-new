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
  "#05W": { plaque: "大文殊殿", archetype: "manjusri-wisdom", scale: 2.38, hasOffering: true, initialDoorOpen: true },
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
  const frameD = depth + 0.18;
  // Warm dimmed aged parchment backing proud of wall plane (35mm clear on both faces, zero Z-fighting!)
  addBox(wg, geometries, w - frameT * 1.4, h - frameT * 1.4, depth + 0.07, 0, 0, 0, mats.windowBacking);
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
    addBox(wg, geometries, barT, innerH, depth + 0.12, mx, 0, 0, mats.darkTimber);
  }
  for (let r = 1; r < mullionRows; r++) {
    const my = -innerH * 0.5 + (innerH * r) / mullionRows;
    addBox(wg, geometries, innerW, barT, depth + 0.12, 0, my, 0, mats.darkTimber);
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
) {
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

  const outerRing = new THREE.Mesh(outerRingGeo, mats.stoneRailing);
  outerRing.position.z = 0.1;
  outerRing.castShadow = true;
  outerRing.receiveShadow = true;
  const innerRing = new THREE.Mesh(innerRingGeo, mats.stoneRailing);
  innerRing.position.z = 0.14;
  const backDisc = new THREE.Mesh(backDiscGeo, mats.darkRecess);
  backDisc.position.z = 0.04;
  const hub = new THREE.Mesh(hubGeo, mats.stoneRailing);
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
    const blade = new THREE.Mesh(bladeGeo, mats.stoneRailing);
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
) {
  const totalW = x1 - x0;
  if (totalW < 0.4) return;
  const cx = (x0 + x1) * 0.5;
  const pw = totalW / panelCount;
  const wainscotH = doorH * 0.31;

  // Solid crimson base wall cladding backing the bay
  addBox(parent, geometries, totalW + 0.06, transomTopY - baseY, 0.12, cx, (baseY + transomTopY) * 0.5, frontZ, mats.cinnabarWood);

  for (let p = 0; p < panelCount; p++) {
    const px = x0 + (p + 0.5) * pw;
    // Vertical crimson stile
    addBox(parent, geometries, 0.095, doorH, 0.18, x0 + p * pw, baseY + doorH * 0.5, frontZ + 0.04, mats.cinnabarWood);

    // Lower solid crimson wainscot inset molding rectangle (`裙板`)
    const inW = Math.max(0.18, pw - 0.34);
    const inH = Math.max(0.3, wainscotH - 0.36);
    const wy = baseY + wainscotH * 0.5 + 0.03;
    addBox(parent, geometries, inW, 0.045, 0.06, px, wy + inH * 0.5, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, inW, 0.045, 0.06, px, wy - inH * 0.5, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, 0.045, inH, 0.06, px - inW * 0.5, wy, frontZ + 0.08, mats.darkTimber);
    addBox(parent, geometries, 0.045, inH, 0.06, px + inW * 0.5, wy, frontZ + 0.08, mats.darkTimber);

    // Waist band horizontal rail (`绦环板`)
    addBox(parent, geometries, pw - 0.04, 0.1, 0.16, px, baseY + wainscotH + 0.06, frontZ + 0.04, mats.cinnabarWood);
    addBox(parent, geometries, pw - 0.04, 0.1, 0.16, px, baseY + wainscotH + 0.28, frontZ + 0.04, mats.cinnabarWood);

    // Upper crimson lattice grille over dark shadowy interior recess (`格心`)
    const winBot = baseY + wainscotH + 0.33;
    const winH = Math.max(0.6, baseY + doorH - 0.16 - winBot);
    const winW = Math.max(0.24, pw - 0.18);
    addBox(parent, geometries, winW, winH, 0.06, px, winBot + winH * 0.5, frontZ + 0.05, mats.darkRecess);
    const vCols = Math.max(3, Math.round(winW / 0.2));
    for (let i = 1; i < vCols; i++) {
      addBox(parent, geometries, 0.036, winH, 0.09, px - winW * 0.5 + (i / vCols) * winW, winBot + winH * 0.5, frontZ + 0.075, mats.cinnabarWood);
    }
    const hRows = Math.max(6, Math.round(winH / 0.24));
    for (let j = 1; j < hRows; j++) {
      addBox(parent, geometries, winW, 0.036, 0.09, px, winBot + (j / hRows) * winH, frontZ + 0.075, mats.cinnabarWood);
    }
  }
  // Right end stile & horizontal door lintel beam
  addBox(parent, geometries, 0.095, doorH, 0.18, x1, baseY + doorH * 0.5, frontZ + 0.04, mats.cinnabarWood);
  addBox(parent, geometries, totalW + 0.12, 0.18, 0.22, cx, baseY + doorH + 0.04, frontZ + 0.05, mats.cinnabarWood);

  // Matching overhead lattice transom window band (`亮子/横披`)
  addLatticeTransomAboveDoor(parent, geometries, cx, totalW, baseY + doorH + 0.14, transomTopY, frontZ + 0.02, mats);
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
) {
  const h = topY - botY;
  if (h < 0.35 || w < 0.4) return;
  const my = (botY + topY) * 0.5;
  addBox(parent, geometries, w - 0.14, h - 0.14, 0.06, cx, my, frontZ, mats.darkRecess);
  // Outer crimson transom frame
  addBox(parent, geometries, w, 0.1, 0.14, cx, topY - 0.05, frontZ + 0.03, mats.cinnabarWood);
  addBox(parent, geometries, w, 0.1, 0.14, cx, botY + 0.05, frontZ + 0.03, mats.cinnabarWood);
  addBox(parent, geometries, 0.1, h, 0.14, cx - w * 0.5 + 0.05, my, frontZ + 0.03, mats.cinnabarWood);
  addBox(parent, geometries, 0.1, h, 0.14, cx + w * 0.5 - 0.05, my, frontZ + 0.03, mats.cinnabarWood);
  const cols = Math.max(4, Math.round(w / 0.34));
  for (let i = 1; i < cols; i++) {
    addBox(parent, geometries, 0.038, h - 0.14, 0.09, cx - w * 0.5 + (i / cols) * w, my, frontZ + 0.045, mats.cinnabarWood);
  }
  const rows = Math.max(2, Math.round(h / 0.36));
  for (let j = 1; j < rows; j++) {
    addBox(parent, geometries, w - 0.14, 0.038, 0.09, cx, botY + (j / rows) * h, frontZ + 0.045, mats.cinnabarWood);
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
  const t = 0.05;
  addBox(grp, geometries, w - 0.16, t, 0.05, 0, h * 0.5 - 0.1, 0.075, mats.gildedBronze);
  addBox(grp, geometries, w - 0.16, t, 0.05, 0, -(h * 0.5 - 0.1), 0.075, mats.gildedBronze);
  addBox(grp, geometries, t, h - 0.16, 0.05, -(w * 0.5 - 0.1), 0, 0.075, mats.gildedBronze);
  addBox(grp, geometries, t, h - 0.16, 0.05, w * 0.5 - 0.1, 0, 0.075, mats.gildedBronze);
  // Subtle inner scroll accent corners
  for (const sx of [-1, 1] as const) {
    addBox(grp, geometries, 0.14, 0.14, 0.055, sx * (w * 0.5 - 0.22), 0, 0.078, mats.gildedBronze);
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

  // Lower solid grey brick plinth
  addBox(parent, geometries, len, winBot, thick, cx, baseY + winBot * 0.5, z, mats.wallGreyBrick, true, true);
  // Left & right piers framing hollow window opening
  addBox(parent, geometries, pierW, winH, thick, cx - winW * 0.5 - pierW * 0.5, baseY + winBot + winH * 0.5, z, mats.wallGreyBrick, true, true);
  addBox(parent, geometries, pierW, winH, thick, cx + winW * 0.5 + pierW * 0.5, baseY + winBot + winH * 0.5, z, mats.wallGreyBrick, true, true);
  // Upper lintel strip
  const topH = wallH - winBot - winH;
  addBox(parent, geometries, len, topH, thick, cx, baseY + winBot + winH + topH * 0.5, z, mats.wallGreyBrick, true, true);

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

  // Dark shadowy interior recess disc
  const backGeo = new THREE.CircleGeometry(radius * 0.94, 24);
  geometries.push(backGeo);
  const back = new THREE.Mesh(backGeo, mats.darkRecess);
  back.position.z = 0.01;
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

  // Paneled rectangular bronze ash trough + raised lip molding
  addBox(grp, geometries, 3.25, 0.72, 1.42, 0, 1.06, 0, mats.bronzeBell, true, true);
  addBox(grp, geometries, 3.45, 0.14, 1.62, 0, 1.45, 0, mats.bronzeBell);
  // Subtle recessed decorative trim plates along front & back trough faces
  for (const sz of [-0.73, 0.73]) {
    for (const sx of [-0.95, 0, 0.95]) {
      addBox(grp, geometries, 0.72, 0.42, 0.06, sx, 1.06, sz, mats.darkTimber);
    }
  }
  // Curved upright side handles (`朝天耳`) flanking each end
  for (const side of [-1, 1] as const) {
    addBox(grp, geometries, 0.14, 0.72, 0.16, side * 1.92, 1.28, 0, mats.bronzeBell);
    addBox(grp, geometries, 0.34, 0.14, 0.16, side * 1.78, 1.0, 0, mats.bronzeBell);
    addBox(grp, geometries, 0.34, 0.14, 0.16, side * 1.78, 1.56, 0, mats.bronzeBell);
  }
  // Glowing incense stick embers inside the ash trough
  for (const ix of [-0.55, 0, 0.55]) {
    const emberGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.32, 6);
    geometries.push(emberGeo);
    const ember = new THREE.Mesh(emberGeo, mats.incenseGlow);
    ember.position.set(ix, 1.66, 0);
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

/**
 * Rebuilds #04 观音殿 interior faithfully matching the attached reference photo:
 * - Warm glossy cream-beige stone floor
 * - 4 colossal deep-mahogany columns with tall embossed gold brass base collars
 * - Central golden concentric Thousand-Buddha dome caisson flanked by twin blue-sky cloud murals
 * - Cream-plaster & dark-red timber grid interior walls with twin flanking sanctuary doors
 * - Glowing square golden shrine backing, giant circular radiant flame-and-pearl halo mandorla
 * - Carved white-marble Sumeru altar table with bright yellow pleated drape, twin attendants, colorful offerings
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
) {
  const ceilY = stH + wallH - 0.12;
  const altarZ = -bd * 0.24; // -4.32m (aligns with world X=73.6 Guanyin collider probe!)

  // 1. Glossy warm cream-beige limestone floor overlay (36mm proud of stylobate, zero Z-fighting!)
  addBox(parent, geometries, bw - 0.52, 0.036, bd - 0.52, 0, stH + 0.018, 0, mats.guanyinCreamFloor, false, true);

  // 2. Interior cream plaster walls framed by horizontal & vertical vermilion timber beams
  for (const side of [-1, 1] as const) {
    // East / West side walls (`x = ±(bw*0.5 - 0.34)`)
    const wx = side * (bw * 0.5 - 0.34);
    for (const ry of [1.25, 2.75, 4.25, 5.55]) {
      addBox(parent, geometries, 0.16, 0.28, bd - 0.6, wx, stH + ry, 0, mats.cinnabarWood);
    }
    for (const rz of [-6.0, -2.0, 2.0, 6.0]) {
      addBox(parent, geometries, 0.18, wallH - 0.1, 0.28, wx, stH + wallH * 0.5, rz, mats.cinnabarWood);
    }
  }
  // North rear sanctuary wall timber grid + twin dark-timber side sanctuary doors
  const nz = -bd * 0.5 + 0.34;
  for (const ry of [1.25, 2.75, 4.25, 5.55]) {
    addBox(parent, geometries, bw - 0.6, 0.28, 0.16, 0, stH + ry, nz, mats.cinnabarWood);
  }
  for (const rx of [-12.0, -6.0, 6.0, 12.0]) {
    addBox(parent, geometries, 0.28, wallH - 0.1, 0.18, rx, stH + wallH * 0.5, nz, mats.cinnabarWood);
  }
  for (const side of [-1, 1] as const) {
    addBox(parent, geometries, 3.2, 4.2, 0.22, side * 9.6, stH + 2.1, nz + 0.08, mats.darkTimber);
    addBox(parent, geometries, 3.44, 0.2, 0.28, side * 9.6, stH + 4.26, nz + 0.1, mats.cinnabarWood);
  }

  // 3. 4 Colossal deep-mahogany interior columns with tall embossed gold brass base collars
  const colPositions: Array<[number, number]> = [
    [-5.8, 3.4], [5.8, 3.4],
    [-5.8, -4.4], [5.8, -4.4],
  ];
  const shaftGeo = new THREE.CylinderGeometry(0.42, 0.46, wallH - 0.1, 16);
  const baseCollarGeo = new THREE.CylinderGeometry(0.51, 0.54, 0.96, 16);
  const topCollarGeo = new THREE.CylinderGeometry(0.46, 0.45, 0.26, 16);
  geometries.push(shaftGeo, baseCollarGeo, topCollarGeo);
  for (const [cx, cz] of colPositions) {
    const shaft = new THREE.Mesh(shaftGeo, mats.cinnabarWood);
    shaft.position.set(cx, stH + wallH * 0.5, cz);
    const baseC = new THREE.Mesh(baseCollarGeo, mats.gildedBronze);
    baseC.position.set(cx, stH + 0.48, cz);
    const topC = new THREE.Mesh(topCollarGeo, mats.gildedBronze);
    topC.position.set(cx, stH + wallH - 0.45, cz);
    parent.add(shaft, baseC, topC);
    colliders.push(
      localBoxToWorldCollider(`COL_#04_HERO_COL_${cx}_${cz}`, anchor, rotYDeg, cx - 0.54, cx + 0.54, cz - 0.54, cz + 0.54, stH, stH + wallH, "pillar"),
    );
  }

  // 4. Iconic ceiling: dark crimson framing + central golden concentric dome caisson + twin blue-sky cloud murals
  // Sealed dark-timber ceiling cap above recessed caisson cavity (zero sky leaks!)
  addBox(parent, geometries, bw - 0.4, 0.22, bd - 0.4, 0, ceilY + 0.95, 0, mats.darkTimber);
  // Warm cream outer coffer deck slabs
  addBox(parent, geometries, bw - 0.6, 0.18, bd - 0.6, 0, ceilY + 0.08, 0, mats.wallInteriorWarm);
  // Crimson soffit longitudinal tie-beams flanking the central golden dome
  for (const sx of [-4.4, 4.4, -10.8, 10.8]) {
    addBox(parent, geometries, 0.46, 0.42, bd - 0.8, sx, ceilY - 0.14, 0, mats.cinnabarWood);
    addBox(parent, geometries, 0.52, 0.08, bd - 0.8, sx, ceilY - 0.36, 0, mats.gildedBronze);
  }
  for (const sz of [-5.2, 0.2, 5.2]) {
    addBox(parent, geometries, bw - 0.8, 0.36, 0.38, 0, ceilY - 0.14, sz, mats.cinnabarWood);
  }
  // Central golden concentric Thousand-Buddha dome caisson (`金色同心圆藻井穹顶`)
  const domeDiscGeo = new THREE.CylinderGeometry(3.45, 3.65, 0.14, 28);
  const domeRimGeo = new THREE.TorusGeometry(3.62, 0.22, 10, 28);
  geometries.push(domeDiscGeo, domeRimGeo);
  const domeDisc = new THREE.Mesh(domeDiscGeo, mats.guanyinGoldDome);
  domeDisc.position.set(0, ceilY - 0.06, 0.6);
  const domeRim = new THREE.Mesh(domeRimGeo, mats.gildedBronze);
  domeRim.rotation.x = Math.PI * 0.5;
  domeRim.position.set(0, ceilY - 0.18, 0.6);
  parent.add(domeDisc, domeRim);

  // Twin flanking blue-sky cloud mural ceiling panels (`蓝天白云飞天壁画穹顶`)
  const skyPanelGeo = new THREE.CylinderGeometry(2.85, 2.85, 0.12, 24);
  const skyTrimGeo = new THREE.TorusGeometry(2.88, 0.16, 8, 24);
  geometries.push(skyPanelGeo, skyTrimGeo);
  for (const side of [-1, 1] as const) {
    const skyDisc = new THREE.Mesh(skyPanelGeo, mats.guanyinSkyMural);
    skyDisc.scale.set(1.0, 1.0, 1.45);
    skyDisc.position.set(side * 7.6, ceilY - 0.04, 0.6);
    const skyRim = new THREE.Mesh(skyTrimGeo, mats.gildedBronze);
    skyRim.rotation.x = Math.PI * 0.5;
    skyRim.scale.set(1.0, 1.45, 1.0);
    skyRim.position.set(side * 7.6, ceilY - 0.15, 0.6);
    parent.add(skyDisc, skyRim);
  }

  // 5. Glowing golden square shrine backing + giant circular radiant flame-and-pearl halo mandorla
  const backZ = altarZ - 1.55;
  // Square golden shrine recess panel (scaled generously for full 6.82m standing Guanyin!)
  addBox(parent, geometries, 8.2, 8.4, 0.28, 0, stH + 4.2, backZ, mats.goldRoofImperial);
  addBox(parent, geometries, 7.5, 7.7, 0.34, 0, stH + 4.2, backZ + 0.05, mats.gildedBronze);
  // Subtle dark-red shrine pillars framing the radiant panel
  for (const sx of [-4.25, 4.25]) {
    const spGeo = new THREE.CylinderGeometry(0.32, 0.34, 8.5, 12);
    geometries.push(spGeo);
    const sp = new THREE.Mesh(spGeo, mats.cinnabarWood);
    sp.position.set(sx, stH + 4.25, backZ + 0.28);
    parent.add(sp);
  }
  // Colossal circular radiant golden flame mandorla behind standing Guanyin (tops cleanly below 10.02m beam!)
  const haloCenterY = stH + 5.15;
  const haloZ = backZ + 0.32;
  const outerRingGeo = new THREE.TorusGeometry(2.85, 0.26, 10, 32);
  const innerDiscGeo = new THREE.CircleGeometry(2.74, 32);
  const midRingGeo = new THREE.TorusGeometry(2.05, 0.12, 8, 28);
  geometries.push(outerRingGeo, innerDiscGeo, midRingGeo);
  const outerRing = new THREE.Mesh(outerRingGeo, mats.gildedBronze);
  outerRing.position.set(0, haloCenterY, haloZ);
  const innerDisc = new THREE.Mesh(innerDiscGeo, mats.goldRoofImperial);
  innerDisc.position.set(0, haloCenterY, haloZ - 0.05);
  const midRing = new THREE.Mesh(midRingGeo, mats.gildedBronze);
  midRing.position.set(0, haloCenterY, haloZ + 0.06);
  parent.add(outerRing, innerDisc, midRing);
  // Double ring of luminous pearl-medallion bulbs (`佛光珠圈`)
  const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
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
  // Sculpted radial golden flame tips flaring around outer halo edge
  const flameGeo = new THREE.ConeGeometry(0.22, 0.58, 4);
  geometries.push(flameGeo);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const fl = new THREE.Mesh(flameGeo, mats.gildedBronze);
    fl.position.set(Math.cos(ang) * 3.24, haloCenterY + Math.sin(ang) * 3.24, haloZ - 0.02);
    fl.rotation.z = ang - Math.PI * 0.5;
    parent.add(fl);
  }

  // 6. Carved white-marble Sumeru altar table + golden-yellow pleated front drape + colorful offerings
  addBox(parent, geometries, 8.8, 1.18, 2.2, 0, stH + 0.59, altarZ + 0.1, mats.whiteMarble, true, true);
  addBox(parent, geometries, 9.2, 0.18, 2.52, 0, stH + 1.24, altarZ + 0.1, mats.whiteMarble);
  addBox(parent, geometries, 9.1, 0.2, 2.46, 0, stH + 0.1, altarZ + 0.1, mats.graniteFlagstone);
  // Bright golden-yellow pleated embroidered front altar table drape (`明黄绣幔`)
  addBox(parent, geometries, 4.9, 1.05, 0.72, 0, stH + 0.525, altarZ + 1.48, mats.guanyinYellowDrape);
  addBox(parent, geometries, 5.05, 0.08, 0.86, 0, stH + 1.08, altarZ + 1.48, mats.whiteMarble);
  // Central bronze incense pot on yellow altar ledge
  const potGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.34, 12);
  geometries.push(potGeo);
  const pot = new THREE.Mesh(potGeo, mats.bronzeBell);
  pot.position.set(0, stH + 1.29, altarZ + 1.48);
  parent.add(pot);
  // Twin slender gilded standing attendants flanking Guanyin
  const attBodyGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.35, 10);
  const attHeadGeo = new THREE.SphereGeometry(0.16, 10, 8);
  geometries.push(attBodyGeo, attHeadGeo);
  for (const side of [-1, 1] as const) {
    const ab = new THREE.Mesh(attBodyGeo, mats.gildedBronze);
    ab.position.set(side * 2.35, stH + 1.98, altarZ + 0.05);
    const ah = new THREE.Mesh(attHeadGeo, mats.gildedBronze);
    ah.position.set(side * 2.35, stH + 2.8, altarZ + 0.05);
    parent.add(ab, ah);
  }
  // Colorful conical floral/pagoda offerings lining marble altar ledge (matching photo!)
  const coneGeo = new THREE.ConeGeometry(0.16, 0.62, 8);
  geometries.push(coneGeo);
  const coneMats = [mats.lotusPink, mats.guanyinCobaltBlue, mats.saffronAltarDrape, mats.redLacquerLion, mats.lotusLeaf];
  [-3.6, -2.9, -2.2, -1.5, 1.5, 2.2, 2.9, 3.6].forEach((ox, idx) => {
    const cm = coneMats[idx % coneMats.length];
    const cone = new THREE.Mesh(coneGeo, cm);
    cone.position.set(ox, stH + 1.62, altarZ + 0.72);
    parent.add(cone);
  });
  colliders.push(
    localBoxToWorldCollider("COL_#04_ALTAR", anchor, rotYDeg, -4.55, 4.55, altarZ - 1.15, altarZ + 1.85, stH, stH + 2.4, "altar"),
  );

  // 7. Left ceremonial red lacquer floor drum (`红漆立鼓`) & Right horizontal drum stand + large bronze singing bowl (`大磬`)
  // Left upright drum
  const dxL = -7.8;
  const dzL = -3.8;
  addBox(parent, geometries, 1.35, 1.1, 0.9, dxL, stH + 0.55, dzL, mats.cinnabarWood);
  const drumGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.68, 18);
  const drumFaceGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.72, 18);
  geometries.push(drumGeo, drumFaceGeo);
  const lDrum = new THREE.Mesh(drumGeo, mats.redLacquerLion);
  lDrum.rotation.z = Math.PI * 0.5;
  lDrum.position.set(dxL, stH + 1.72, dzL);
  const lFace = new THREE.Mesh(drumFaceGeo, mats.wallInteriorWarm);
  lFace.rotation.z = Math.PI * 0.5;
  lFace.position.set(dxL, stH + 1.72, dzL);
  parent.add(lDrum, lFace);

  // Right resting horizontal drum stand + bronze singing bowl (`大磬`)
  const dxR = 7.8;
  const dzR = -3.8;
  addBox(parent, geometries, 1.8, 0.16, 1.0, dxR, stH + 1.15, dzR, mats.cinnabarWood);
  for (const lx of [-0.72, 0.72]) {
    addBox(parent, geometries, 0.14, 1.15, 0.14, dxR + lx, stH + 0.575, dzR, mats.darkTimber);
  }
  const rDrum = new THREE.Mesh(drumGeo, mats.redLacquerLion);
  rDrum.rotation.z = Math.PI * 0.5;
  rDrum.scale.setScalar(0.78);
  rDrum.position.set(dxR, stH + 0.68, dzR + 0.85);
  parent.add(rDrum);
  // Bronze singing bowl (`大磬`) on low red-gold plinth
  addBox(parent, geometries, 0.96, 0.52, 0.96, 7.2, stH + 0.26, -1.2, mats.cinnabarWood);
  const qingGeo = new THREE.CylinderGeometry(0.46, 0.34, 0.58, 16);
  geometries.push(qingGeo);
  const qing = new THREE.Mesh(qingGeo, mats.darkRecess);
  qing.position.set(7.2, stH + 0.81, -1.2);
  parent.add(qing);

  // 8. Neat foreground & side rows of warm brown meditation kneeling cushions (central walkway clear!)
  const cushions: Array<[number, number]> = [];
  for (const rz of [2.6, 4.4, 6.1]) {
    for (const rx of [-9.4, -7.8, -6.2, -3.2, 3.2, 6.2, 7.8, 9.4]) {
      cushions.push([rx, rz]);
    }
  }
  addPrayerCushions(parent, geometries, cushions, stH, mats);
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

  // Broad granite plaza apron pad
  addBox(grp, geometries, 6.2, 0.14, 3.0, 0, 0.07, 0, mats.graniteFlagstone, false, true);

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
function addWenshuInteriorPhotoRebuild(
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
  const walnutRichMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.56, metalness: 0.04 }));
  const rosewoodSatinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c2614, roughness: 0.34, metalness: 0.08 }));
  const darkLacquerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.28, metalness: 0.18 }));
  const bronzeAntiqueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.36, metalness: 0.84 }));
  const silverPewterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa6a8ab, roughness: 0.28, metalness: 0.88 }));
  const goldLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.24, metalness: 0.92 }));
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
  const bannerSaffronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbd8120, roughness: 0.74, side: THREE.DoubleSide }));
  const bannerIndigoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a2e54, roughness: 0.78, side: THREE.DoubleSide }));
  const leafDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f5429, roughness: 0.62 }));
  const leafMidMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x307036, roughness: 0.58 }));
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
    ctx.fillText("南 无 大 智 文 殊", w * 0.5, h * 0.52);
  });
  const burnerInscribedMat = trackMat(new THREE.MeshStandardMaterial({
    ...(burnerTex ? { map: burnerTex } : { color: 0x171311 }),
    roughness: 0.3, metalness: 0.55,
  }));

  // Procedural Wisdom Sutra wall panel texture (`般若智慧` / `清凉妙境`)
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
      ctx.font = "bold 36px serif";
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
  const sutraPlaqueMats = [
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

  // --- 1) Sanctuary Floor Overlay (`金砖殿面`) + Ceremonial Burgundy Aisle Carpet (`御道法毯`) ---
  addBox(parent, geometries, bw - 0.56, 0.034, bd - 0.56, 0, stH + 0.017, 0, mats.jinzhuanFloor, false, true);
  // Ceremonial carpet runner from doorway straight to front offering zone (offset 18mm above Jinzhuan, zero Z-fighting!)
  addBox(parent, geometries, 3.2, 0.022, 9.6, 0, stH + 0.045, 3.7, carpetMat, false, true);

  // --- 2) Full 4-Wall Rich Walnut Sanctuary Architecture + Cool Backlit Lattice Windows + Sutra Plaques ---
  // North rear walnut paneled wall framing the radiant golden mandorla
  addBox(parent, geometries, bw - 0.9, wallH - 0.08, 0.24, 0, stH + wallH * 0.5, backPanelZ, walnutRichMat);
  // Lower wainscoting dado molding & upper gilded cornice band along rear wall
  addBox(parent, geometries, bw - 0.9, 1.32, 0.34, 0, stH + 0.66, backPanelZ + 0.08, rosewoodSatinMat);
  addBox(parent, geometries, bw - 0.9, 0.09, 0.38, 0, stH + 1.34, backPanelZ + 0.1, goldLeafMat);
  addBox(parent, geometries, bw - 0.9, 0.36, 0.42, 0, stH + wallH - 0.28, backPanelZ + 0.12, mats.cinnabarWood);
  addBox(parent, geometries, bw - 0.9, 0.09, 0.44, 0, stH + wallH - 0.49, backPanelZ + 0.14, goldLeafMat);
  for (const px of [-14.2, -10.0, -6.2, -3.25, 3.25, 6.2, 10.0, 14.2]) {
    addBox(parent, geometries, 0.28, wallH - 0.1, 0.36, px, stH + wallH * 0.5, backPanelZ + 0.1, walnutRichMat);
  }
  // 4 Cool-daylight backlit geometric lattice windows flanking the sanctuary rear wall
  for (const side of [-1, 1] as const) {
    for (const wx of [side * 8.1, side * 12.1]) {
      const wWin = 2.6;
      const hWin = 3.7;
      const wy = stH + 3.85;
      addBox(parent, geometries, wWin, hWin, 0.06, wx, wy, backPanelZ + 0.15, mats.windowBacking);
      // Crisp outer frame + vertical/horizontal + stepped key-fret mullions
      addBox(parent, geometries, wWin + 0.22, 0.14, 0.14, wx, wy + hWin * 0.5, backPanelZ + 0.19, walnutRichMat);
      addBox(parent, geometries, wWin + 0.22, 0.14, 0.14, wx, wy - hWin * 0.5, backPanelZ + 0.19, walnutRichMat);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx - wWin * 0.5, wy, backPanelZ + 0.19, walnutRichMat);
      addBox(parent, geometries, 0.14, hWin + 0.1, 0.14, wx + wWin * 0.5, wy, backPanelZ + 0.19, walnutRichMat);
      for (const mx of [-0.65, 0, 0.65]) {
        addBox(parent, geometries, 0.08, hWin, 0.1, wx + mx, wy, backPanelZ + 0.2, walnutRichMat);
      }
      for (const my of [-1.2, -0.4, 0.4, 1.2]) {
        addBox(parent, geometries, wWin, 0.08, 0.1, wx, wy + my, backPanelZ + 0.2, walnutRichMat);
      }
      // Intricate offset cross bars echoing the reference photo's rectangular fretwork
      for (const my of [-0.8, 0, 0.8]) {
        for (const mx of [-0.95, -0.32, 0.32, 0.95]) {
          addBox(parent, geometries, 0.05, 0.42, 0.09, wx + mx, wy + my, backPanelZ + 0.2, walnutRichMat);
        }
      }
    }
  }

  // East & West side walnut paneling, wainscoting, pilasters, framed wisdom sutra plaques & clerestory trim
  for (const side of [-1, 1] as const) {
    const wx = side * (bw * 0.5 - 0.34);
    const inDir = -side;
    addBox(parent, geometries, 0.18, 1.32, bd - 0.6, wx, stH + 0.66, 0, walnutRichMat);
    addBox(parent, geometries, 0.22, 0.09, bd - 0.6, wx + inDir * 0.04, stH + 1.34, 0, goldLeafMat);
    addBox(parent, geometries, 0.24, 0.38, bd - 0.6, wx + inDir * 0.06, stH + wallH - 0.32, 0, mats.cinnabarWood);
    addBox(parent, geometries, 0.26, 0.09, bd - 0.6, wx + inDir * 0.08, stH + wallH - 0.52, 0, goldLeafMat);
    for (const pz of [-5.8, -1.5, 2.8, 7.0]) {
      addBox(parent, geometries, 0.28, wallH - 0.1, 0.32, wx + inDir * 0.06, stH + wallH * 0.5, pz, walnutRichMat);
    }
    // Framed gold-on-crimson/indigo Wisdom Sutra wall plaques on side bays
    for (let i = 0; i < 2; i++) {
      const pz = i === 0 ? -3.65 : 0.65;
      addBox(parent, geometries, 0.1, 3.05, 2.05, wx + inDir * 0.12, stH + 4.35, pz, goldLeafMat);
      const pFace = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 2.86), sutraPlaqueMats[i % sutraPlaqueMats.length]);
      geometries.push(pFace.geometry);
      pFace.position.set(wx + inDir * 0.19, stH + 4.35, pz);
      pFace.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      parent.add(pFace);
    }
  }

  // Inner south front wall flanking wainscoting & corner pilasters (keeps doorway completely clear!)
  const fz = bd * 0.5 - 0.34;
  for (const side of [-1, 1] as const) {
    const segW = 10.6;
    const fx = side * (4.8 + segW * 0.5);
    addBox(parent, geometries, segW, 1.3, 0.2, fx, stH + 0.65, fz, walnutRichMat);
    addBox(parent, geometries, segW, 0.08, 0.24, fx, stH + 1.32, fz - 0.02, goldLeafMat);
    addBox(parent, geometries, 0.32, wallH - 0.1, 0.28, side * 4.5, stH + wallH * 0.5, fz - 0.04, walnutRichMat);
    addBox(parent, geometries, 0.32, wallH - 0.1, 0.28, side * 9.8, stH + wallH * 0.5, fz - 0.04, walnutRichMat);
  }

  // --- 3) Coffered Dark-Walnut Ceiling, Exposed Rafters, Warm Cove Uplights & Octagonal Gilded Caisson ---
  addBox(parent, geometries, bw - 0.4, 0.22, bd - 0.4, 0, ceilY + 0.55, 0, walnutRichMat); // Sealed dark cap (zero sky leaks)
  addBox(parent, geometries, bw - 0.6, 0.14, bd - 0.6, 0, ceilY + 0.06, 0, mats.cofferedWoodCeiling);
  // Exposed dark-walnut main tie beams & warm amber cove uplight strips
  for (const bx of [-12.6, -9.8, -4.65, 4.65, 9.8, 12.6]) {
    addBox(parent, geometries, 0.42, 0.46, bd - 0.8, bx, ceilY - 0.18, 0, walnutRichMat);
    addBox(parent, geometries, 0.48, 0.07, bd - 0.8, bx, ceilY - 0.42, 0, goldLeafMat);
  }
  for (const bz of [-5.8, -1.47, 4.2, 7.2]) {
    addBox(parent, geometries, bw - 0.8, 0.44, 0.4, 0, ceilY - 0.18, bz, walnutRichMat);
    if (bz === -1.47 || bz === 4.2) {
      // Soft amber indirect uplight cornice strips reflecting warm glow onto ceiling rafters (like reference photo!)
      addBox(parent, geometries, bw - 1.6, 0.08, 0.12, 0, ceilY - 0.06, bz + 0.24, coveWarmMat);
      addBox(parent, geometries, bw - 1.6, 0.08, 0.12, 0, ceilY - 0.06, bz - 0.24, coveWarmMat);
    }
  }
  // Fine transverse ceiling rafters behind the mandorla & across the central nave
  for (let rx = -14; rx <= 14; rx += 1.0) {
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

  // Sculpted S-curved Golden Ruyi Wisdom Scepter (`灵芝弯柄金如意`) resting across Manjushri's chest
  const ruyiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, stH + 3.05, altarZ + 0.54),
    new THREE.Vector3(-0.18, stH + 3.42, altarZ + 0.62),
    new THREE.Vector3(0.26, stH + 3.92, altarZ + 0.65),
    new THREE.Vector3(0.68, stH + 4.35, altarZ + 0.62),
  ]);
  const ruyiGeo = new THREE.TubeGeometry(ruyiCurve, 20, 0.048, 8, false);
  const ruyiCloudGeo = new THREE.SphereGeometry(0.15, 12, 10);
  const tasselGeo = new THREE.ConeGeometry(0.055, 0.34, 8);
  geometries.push(ruyiGeo, ruyiCloudGeo, tasselGeo);
  const ruyiMesh = new THREE.Mesh(ruyiGeo, goldWarmGlowMat);
  const ruyiHead = new THREE.Mesh(ruyiCloudGeo, goldLeafMat);
  ruyiHead.position.set(0.72, stH + 4.38, altarZ + 0.63);
  ruyiHead.scale.set(1.35, 0.72, 0.62);
  const ruyiTassel = new THREE.Mesh(tasselGeo, deskCrimsonMat);
  ruyiTassel.position.set(-0.58, stH + 2.86, altarZ + 0.54);
  parent.add(ruyiMesh, ruyiHead, ruyiTassel);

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
  const pSpreadX = 4.65;
  const pZ = altarZ + 2.85; // -1.47m
  for (const side of [-1, 1] as const) {
    placeColumn(`COL_#05W_ALTAR_P_${side}`, side * pSpreadX, pZ);
    placeColumn(`COL_#05W_NAVE_OUT_${side}_N`, side * 9.8, pZ);
    placeColumn(`COL_#05W_NAVE_OUT_${side}_S`, side * 9.8, 4.2);
  }
  // Keep iconic black-lacquer gold-calligraphy vertical couplets unobstructed on twin altar pillars!
  addPillarCouplets(parent, geometries, "#05W_INNER", pSpreadX, stH + 1.05, 5.2, pZ + 0.34, mats);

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
    localBoxToWorldCollider("COL_#05W_ALTAR_TABLE", anchor, rotYDeg, -3.4, 3.4, tZ - 0.85, tZ + 0.85, stH, stH + 1.4, "prop"),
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

  // Twin tall flared bronze Gu vases (`大铜觚花瓶`) w/ fanned fronds, arched grain stalks & pink/white blooms
  const vasePts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.15, 0.22),
    new THREE.Vector2(0.22, 0.44), new THREE.Vector2(0.14, 0.68), new THREE.Vector2(0.18, 0.9),
    new THREE.Vector2(0.32, 1.18), new THREE.Vector2(0.28, 1.18),
  ];
  const vaseGeo = new THREE.LatheGeometry(vasePts, 20);
  const frondGeo = new THREE.ConeGeometry(0.17, 0.78, 5);
  const blossomGeo = new THREE.SphereGeometry(0.11, 8, 8);
  geometries.push(vaseGeo, frondGeo, blossomGeo);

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
    for (let f = 0; f < 7; f++) {
      const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? leafDarkMat : leafMidMat);
      frond.position.set(vx + (f - 3) * 0.09, stH + 2.66 + (f % 2) * 0.12, tZ - 0.18 + (f % 2 === 0 ? 0.07 : -0.07));
      frond.rotation.z = (f - 3) * 0.19;
      parent.add(frond);
    }
    // Tall graceful golden amaranth plume arching gently over each vase
    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vx, stH + 2.32, tZ - 0.18),
      new THREE.Vector3(vx + side * 0.08, stH + 3.05, tZ - 0.14),
      new THREE.Vector3(vx + side * 0.28, stH + 3.42, tZ - 0.08),
    ]);
    const plumeGeo = new THREE.TubeGeometry(plumeCurve, 12, 0.032, 6, false);
    geometries.push(plumeGeo);
    parent.add(new THREE.Mesh(plumeGeo, grainGoldMat));
    for (const [bx, by, mat] of [
      [-0.14, 2.78, pearlWhiteMat], [0.12, 2.98, blossomPinkMat], [-0.04, 3.16, pearlWhiteMat],
      [0.08, 2.62, blossomPinkMat], [0, 2.86, pearlWhiteMat],
    ] as Array<[number, number, THREE.Material]>) {
      const fl = new THREE.Mesh(blossomGeo, mat);
      fl.position.set(vx + bx, stH + by, tZ - 0.1);
      parent.add(fl);
    }
  }

  // Four silver-pewter lathe-turned stemmed fruit bowls (`高足银铜供果盘`: 哈密瓜 / 橘子山 / 寿桃山 / 西瓜)
  const bowlPts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.06, 0.1),
    new THREE.Vector2(0.055, 0.22), new THREE.Vector2(0.28, 0.30), new THREE.Vector2(0.24, 0.32),
    new THREE.Vector2(0, 0.26),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlPts, 18);
  const fruitSmallGeo = new THREE.SphereGeometry(0.072, 10, 8);
  const fruitBigGeo = new THREE.SphereGeometry(0.165, 14, 12);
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

  // --- 10) Flanking Ceremonial Sanctuary Furnishings (matching reference photo!) ---
  // Left foreground square chime/incense cabinet (`铜磬香柜`)
  const chX = -5.85;
  addBox(parent, geometries, 0.98, 0.94, 0.96, chX, stH + 0.47, tZ, walnutRichMat);
  addBox(parent, geometries, 1.06, 0.08, 1.04, chX, stH + 0.96, tZ, rosewoodSatinMat);
  addBox(parent, geometries, 0.38, 0.09, 0.38, chX, stH + 1.04, tZ, deskCrimsonMat);
  const chimeGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.2, 16, 1, true);
  geometries.push(chimeGeo);
  const chime = new THREE.Mesh(chimeGeo, bronzeAntiqueMat);
  chime.position.set(chX, stH + 1.18, tZ);
  parent.add(chime);
  colliders.push(
    localBoxToWorldCollider("COL_#05W_CHIME_CAB", anchor, rotYDeg, chX - 0.56, chX + 0.56, tZ - 0.55, tZ + 0.55, stH, stH + 1.25, "prop"),
  );

  // Right foreground crimson-draped blessing registration desk (`祈福登记桌` + `功德簿`)
  const rgX = 6.05;
  addBox(parent, geometries, 1.48, 0.88, 0.96, rgX, stH + 0.44, tZ, deskCrimsonMat);
  addBox(parent, geometries, 1.56, 0.06, 1.04, rgX, stH + 0.89, tZ, rosewoodSatinMat);
  addBox(parent, geometries, 0.64, 0.05, 0.44, rgX - 0.14, stH + 0.94, tZ + 0.08, paperCreamMat);
  addBox(parent, geometries, 0.2, 0.04, 0.12, rgX + 0.38, stH + 0.94, tZ - 0.12, darkLacquerMat);
  colliders.push(
    localBoxToWorldCollider("COL_#05W_REG_DESK", anchor, rotYDeg, rgX - 0.82, rgX + 0.82, tZ - 0.55, tZ + 0.55, stH, stH + 1.0, "prop"),
  );

  // East & West wing carved scripture chanting tables (`经案`), yellow sutra stacks & meditation benches (`禅凳`)
  for (const side of [-1, 1] as const) {
    for (const tz of [-1.2, 2.8]) {
      const tx = side * 13.5;
      addBox(parent, geometries, 1.42, 0.78, 2.8, tx, stH + 0.39, tz, walnutRichMat);
      addBox(parent, geometries, 1.5, 0.07, 2.9, tx, stH + 0.81, tz, rosewoodSatinMat);
      addBox(parent, geometries, 0.52, 0.12, 0.76, tx, stH + 0.9, tz - 0.65, bannerSaffronMat);
      addBox(parent, geometries, 0.52, 0.12, 0.76, tx, stH + 0.9, tz + 0.65, bannerSaffronMat);
      // Low matching bench beside table
      addBox(parent, geometries, 0.56, 0.42, 2.4, tx - side * 1.18, stH + 0.21, tz, walnutRichMat);
      colliders.push(
        localBoxToWorldCollider(`COL_#05W_DESK_${side}_${tz}`, anchor, rotYDeg, tx - 0.82, tx + 0.82, tz - 1.5, tz + 1.5, stH, stH + 0.95, "prop"),
      );
    }
  }

  // --- 11) Hanging Embroidered Silk Banners (`幢幡`) + Palace Lanterns (`宫灯`) ---
  const bannerGeo = new THREE.PlaneGeometry(0.82, 3.6);
  const bannerTriGeo = new THREE.ConeGeometry(0.41, 0.55, 3);
  geometries.push(bannerGeo, bannerTriGeo);
  for (const side of [-1, 1] as const) {
    for (const [bz, bMat] of [[-3.6, bannerSaffronMat], [1.6, bannerIndigoMat]] as Array<[number, THREE.Material]>) {
      const bx = side * 7.25;
      addBox(parent, geometries, 0.98, 0.14, 0.14, bx, ceilY - 0.48, bz, goldLeafMat);
      const bCloth = new THREE.Mesh(bannerGeo, bMat);
      bCloth.position.set(bx, ceilY - 2.35, bz);
      const bTail = new THREE.Mesh(bannerTriGeo, goldLeafMat);
      bTail.rotation.x = Math.PI;
      bTail.position.set(bx, ceilY - 4.4, bz);
      parent.add(bCloth, bTail);
    }
  }

  // 4 ornate hexagonal palace lanterns suspended high in flanking aisles (keeps both altar couplets & central statue unobstructed!)
  for (const side of [-1, 1] as const) {
    addHangingPalaceLantern(parent, geometries, side * 6.4, ceilY - 2.65, 1.35, mats, disposeFns);
    addHangingPalaceLantern(parent, geometries, side * 10.8, ceilY - 2.65, 1.35, mats, disposeFns);
  }
  // Twin tall standing wooden-frame floor palace lanterns flanking the inner doorway nave
  for (const side of [-1, 1] as const) {
    const lx = side * 6.4;
    const lz = 5.65;
    addBox(parent, geometries, 0.58, 0.18, 0.58, lx, stH + 0.09, lz, mats.whiteMarble);
    addBox(parent, geometries, 0.16, 1.72, 0.16, lx, stH + 1.02, lz, walnutRichMat);
    const lGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.62, 6), mats.lanternGlow);
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 6), rosewoodSatinMat);
    geometries.push(lGlow.geometry, lRoof.geometry);
    lGlow.position.set(lx, stH + 2.12, lz);
    lRoof.position.set(lx, stH + 2.54, lz);
    parent.add(lGlow, lRoof);
    colliders.push(
      localBoxToWorldCollider(`COL_#05W_FLOOR_LAMP_${side}`, anchor, rotYDeg, lx - 0.36, lx + 0.36, lz - 0.36, lz + 0.36, stH, stH + 2.7, "prop"),
    );
  }

  // --- 12) Paired Rows of Kneeling Prayer Cushions (leaves STATION_#05W at local (0, +4.32) clear!) ---
  addPrayerCushions(
    parent,
    geometries,
    [
      [-3.1, 4.32], [-1.65, 4.32], [1.65, 4.32], [3.1, 4.32],
      [-3.1, 6.05], [-1.65, 6.05], [0, 6.05], [1.65, 6.05], [3.1, 6.05],
    ],
    stH + 0.056,
    mats,
  );

  // --- 13) Subtle Warm Non-Shadow Sanctuary Lighting (3 lightweight PointLights!) ---
  const altarKeyLight = new THREE.PointLight(0xffcb78, 3.8, 19, 1.32);
  altarKeyLight.position.set(0, stH + 5.65, altarZ + 3.4);
  const naveFillL = new THREE.PointLight(0xffb964, 2.0, 17, 1.38);
  naveFillL.position.set(-8.0, stH + 5.1, 1.6);
  const naveFillR = new THREE.PointLight(0xffb964, 2.0, 17, 1.38);
  naveFillR.position.set(8.0, stH + 5.1, 1.6);
  parent.add(altarKeyLight, naveFillL, naveFillR);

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
    const skirtH = photoStyle03 ? roofHeight * 0.23 : roofHeight * 0.36;
    const upperEaveY = photoStyle03 ? eaveBaseY + roofHeight * 0.55 : eaveBaseY + roofHeight * 0.45;
    const lowerSpanX = width * 0.5 + overhang + (photoStyle03 ? 0.95 : 0.35);
    const lowerSpanZ = depth * 0.5 + overhang + (photoStyle03 ? 0.95 : 0.35);
    const skirt = createSolidCurvedDoubleEaveSkirt({
      inRx: width * (photoStyle03 ? 0.45 : 0.44),
      inRz: depth * (photoStyle03 ? 0.45 : 0.44),
      lowRx: lowerSpanX,
      lowRz: lowerSpanZ,
      lowEaveY: eaveBaseY,
      waistTopY: eaveBaseY + skirtH,
      thicknessM,
      juzheSag: 0.36,
      lowerFeiyanLift: Math.max(0.85, Math.min(1.65, maxSpan * 0.032)),
      tilePitchMeters: 0.56,
      withLowerBeasts: photoStyle03,
    });
    mountRoofPack(parent, geometries, skirt, tileMat, soffitMat, ridgeMat, goldMat, undefined, occluders);

    // HOLLOW 4-SIDED FRAMED UPPER GALLERY FRIEZE (`重檐额枋/隔扇`) sealing lower apron to upper eave:
    // Never cuts across the interior caisson (`藻井`) or Buddha mandorla!
    const waistW = width * (photoStyle03 ? 0.9 : 0.88);
    const waistD = depth * (photoStyle03 ? 0.9 : 0.86);
    const waistBotY = eaveBaseY + skirtH * (photoStyle03 ? 0.78 : 0.72);
    const waistTopY = upperEaveY - thicknessM * 0.35;
    const waistH = Math.max(1.2, waistTopY - waistBotY);
    const waistMidY = waistBotY + waistH * 0.5;
    const wt = 0.48;
    // Hollow perimeter walls (south, north, west, east) in deep cinnabar wood
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, waistD * 0.5, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, waistW, waistH, wt, 0, waistMidY, -waistD * 0.5, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, -waistW * 0.5, waistMidY, 0, mats.cinnabarWood, false, true, occluders);
    addBox(parent, geometries, wt, waistH, waistD, waistW * 0.5, waistMidY, 0, mats.cinnabarWood, false, true, occluders);
    // Framed clerestory frieze panels & pilasters along north/south waist gallery
    // (Single unified upper entablature owned by buildFourSidedDougongRing below — ZERO duplicate frieze/cap boxes!)
    for (const side of [-1, 1] as const) {
      const colsFB = Math.max(4, Math.min(9, Math.round(waistW / 5.4)));
      for (let i = 0; i <= colsFB; i++) {
        const px = -waistW * 0.5 + (waistW * i) / colsFB;
        addBox(parent, geometries, 0.26, waistH * 0.72, 0.62, px, waistBotY + waistH * 0.36, side * waistD * 0.5, photoStyle03 ? mats.cinnabarWood : mats.darkTimber);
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
        addBox(parent, geometries, 0.62, waistH * 0.72, 0.26, side * waistW * 0.5, waistBotY + waistH * 0.36, pz, photoStyle03 ? mats.cinnabarWood : mats.darkTimber);
      }
    }

    // Single unified upper-eave 4-sided `斗拱` + frieze ring directly supporting the upper curved roof!
    buildFourSidedDougongRing(parent, geometries, waistW, waistD, waistTopY - 0.12, mats, {
      style: "double-ang",
      scale: Math.max(0.75, Math.min(1.18, width / 38)),
      stepM: photoStyle03 ? 2.4 : 3.1,
      includeArchitrave: true,
      includeQueti: false,
      architraveMat: photoStyle03 ? mats.cinnabarWood : mats.xuanziFrieze,
      includeGiltTrim: true,
    });
    const upSpanW = width * 0.94 + overhang * 1.45;
    const upSpanD = depth * 0.92 + overhang * 1.45;
    const upperStyle: V93RoofStyle = style === "wudian" ? "wudian" : style === "juanshan" ? "juanshan" : "xieshan";
    const upper = createSolidCurvedXieshanRoof({
      style: upperStyle,
      spanWidth: upSpanW,
      spanDepth: upSpanD,
      eaveY: upperEaveY,
      ridgeY: eaveBaseY + roofHeight,
      thicknessM: thicknessM * 0.94,
      feiyanLift: Math.max(0.85, Math.min(1.65, maxSpan * 0.03)),
      juzheSag: 0.35,
      tilePitchMeters: 0.56,
      withChiwen: true,
      chiwenScale: photoStyle03 ? 2.25 : Math.min(1.85, Math.max(0.95, width / 23)),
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
  hangTiltOverride?: number,
) {
  const isGrand = w >= 6.0;
  const depth = isGrand ? 0.3 : 0.18;
  const framePadW = isGrand ? 0.62 : 0.28;
  const framePadH = isGrand ? 0.52 : 0.24;
  // Authentic traditional Han-Buddhist downward hanging angle (`斜挂匾额`): clearly legible from ground eye level
  const hangTiltX = hangTiltOverride ?? (isGrand ? 0.18 : 0.12);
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
  const trimZ = depth * 0.5 + 0.056;
  addBox(frame, geometries, w + framePadW * 0.74, trimT, 0.08, 0, h * 0.5 + trimT * 0.68, trimZ, mats.gildedBronze);
  addBox(frame, geometries, w + framePadW * 0.74, trimT, 0.08, 0, -(h * 0.5 + trimT * 0.68), trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.7, 0.08, -(w * 0.5 + trimT * 0.68), 0, trimZ, mats.gildedBronze);
  addBox(frame, geometries, trimT, h + framePadH * 0.7, 0.08, w * 0.5 + trimT * 0.68, 0, trimZ, mats.gildedBronze);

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
  face.position.z = depth * 0.5 + 0.068;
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
    style?: "grand" | "lattice" | "palace-lattice" | "panel";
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

      portalProbes.push({ buildingId: "#39", label: "南麓迎宾牌坊中门", x: 0, z: V93_GATE39_Z, expectedY: 0, radiusM: 0.6 });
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
      buildXumizuoTrimAroundStylobate(eGroup, geometries, stW, stD, stH, mats);
      addBox(eGroup, geometries, bw - 0.5, 0.036, bd - 0.5, 0, stH + 0.018, 0, mats.jinzhuanFloor);
      const lowerH = bh * 0.42;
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
          doorLabel: entity.id === "#11" ? "钟楼正门" : "鼓楼正门",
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
      // Ground-floor interior warm limewash liners, shrine table, ceiling joists & prayer cushion
      addInteriorWallLiners(eGroup, geometries, bw, bd, lowerH, wallT, stH, mats);
      addBox(eGroup, geometries, bw - 0.9, 0.22, bd - 0.9, 0, stH + lowerH - 0.12, 0, mats.darkTimber);
      addFunctionalInteriorProps(eGroup, geometries, entity.id, bw, bd, stH, mats, entity.anchor, entity.rotYDeg, colliders);
      addCalligraphyPlaque(eGroup, geometries, entity.id === "#11" ? "晨钟楼" : "暮鼓楼", 2.8, 0.85, 0, stH + lowerH - 1.1, bd * 0.5 + 0.38, 0, mats);
      addExteriorStoneDadoAndFrieze(eGroup, geometries, bw, bd, stH, lowerH, mats, { wallThick: wallT, dadoH: 0.56, friezeH: 0.42, friezeTopDrop: 0.28 });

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
      const tA = localPtToWorld(entity.anchor, entity.rotYDeg, -stW * 0.505, 0, -stD * 0.505);
      const tB = localPtToWorld(entity.anchor, entity.rotYDeg, stW * 0.505, 0, stD * 0.505);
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

      const isBellTower = entity.id === "#11";
      // Distinct twin-tower silhouettes:
      // #11 钟楼 (East): crisp white-marble battered stone bastion + OPEN OCTAGONAL upper bell belfry (`八角攒尖`)
      // #10 鼓楼 (West): battered crimson-stucco masonry bastion + WIDE SQUARE cantilevered upper drum loft (`重檐歇山`)
      if (isBellTower) {
        // White-marble stepped corner buttresses distinguishing the stone bell bastion
        for (const sx of [-1, 1] as const) {
          for (const sz of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.95, lowerH + 0.35, 0.95, sx * (bw * 0.5 + 0.12), stH + (lowerH + 0.35) * 0.5, sz * (bd * 0.5 + 0.12), mats.whiteMarble);
          }
        }
      } else {
        // Bold horizontal white-marble belt course + corner dark-timber bracing on the drum bastion
        addBox(eGroup, geometries, bw + 0.42, 0.32, bd + 0.42, 0, stH + lowerH * 0.62, 0, mats.stoneRailing);
        for (const sx of [-1, 1] as const) {
          for (const sz of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.62, lowerH, 0.62, sx * (bw * 0.5 + 0.06), stH + lowerH * 0.5, sz * (bd * 0.5 + 0.06), mats.darkTimber);
          }
        }
      }

      const lowerSkirt = createSolidCurvedDoubleEaveSkirt({
        inRx: bw * 0.45,
        inRz: bd * 0.45,
        lowRx: bw * 0.5 + (isBellTower ? 1.35 : 1.75),
        lowRz: bd * 0.5 + (isBellTower ? 1.35 : 1.75),
        lowEaveY: stH + lowerH - 0.1,
        waistTopY: stH + lowerH + 1.3,
        lowerFeiyanLift: isBellTower ? 0.58 : 0.36,
      });
      mountRoofPack(
        eGroup, geometries, lowerSkirt,
        isBellTower ? mats.goldRoofTile : mats.greyRoofTile,
        mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders,
      );

      // Sealed masonry/timber drum-loft neck rising above lower skirt so `平座斗拱` clears roof tiles cleanly
      const neckBaseY = stH + lowerH + 1.18;
      const upperY = isBellTower ? stH + lowerH + 1.25 : stH + lowerH + 1.82;
      if (!isBellTower) {
        addBox(eGroup, geometries, bw * 0.78, upperY - neckBaseY + 0.2, bd * 0.78, 0, (neckBaseY + upperY) * 0.5 - 0.05, 0, mats.wallImperialRed, true, true, occluders);
      }
      const upperH = isBellTower ? bh * 0.34 : bh * 0.27;

      if (isBellTower) {
        // Octagonal timber bell pavilion + cantilevered `平座斗拱` bracket deck + carved baluster ring
        const octR = bw * 0.36;
        const balR = bw * 0.43;
        const colGeo = createEntasisColumnGeometry(0.19, upperH, 0.9, 10);
        geometries.push(colGeo);
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const col = new THREE.Mesh(colGeo, mats.cinnabarWood);
          col.position.set(Math.cos(ang) * octR, upperY, Math.sin(ang) * octR);
          eGroup.add(col);
          // Balustrade rail with vertical balusters connecting adjacent octagon corners
          const ang2 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
          const x1 = Math.cos(ang) * balR, z1 = Math.sin(ang) * balR;
          const x2 = Math.cos(ang2) * balR, z2 = Math.sin(ang2) * balR;
          const segLen = Math.hypot(x2 - x1, z2 - z1);
          const rg = new THREE.Group();
          rg.position.set((x1 + x2) * 0.5, upperY + 0.14, (z1 + z2) * 0.5);
          rg.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
          eGroup.add(rg);
          addBox(rg, geometries, segLen, 0.12, 0.16, 0, 0.85, 0, mats.cinnabarWood);
          addBox(rg, geometries, segLen, 0.1, 0.12, 0, 0.44, 0, mats.cinnabarWood);
          for (let bi = 0; bi <= 4; bi++) {
            addBox(rg, geometries, bi === 0 || bi === 4 ? 0.16 : 0.08, 0.9, 0.12, -segLen * 0.5 + (bi / 4) * segLen, 0.45, 0, mats.cinnabarWood);
          }
          // Upper eaves tie-beam ring connecting octagonal column tops
          const tx1 = Math.cos(ang) * octR, tz1 = Math.sin(ang) * octR;
          const tx2 = Math.cos(ang2) * octR, tz2 = Math.sin(ang2) * octR;
          const tLen = Math.hypot(tx2 - tx1, tz2 - tz1);
          const tb = new THREE.Mesh(new THREE.BoxGeometry(tLen + 0.18, 0.34, 0.28), mats.darkTimber);
          geometries.push(tb.geometry);
          tb.position.set((tx1 + tx2) * 0.5, upperY + upperH - 0.18, (tz1 + tz2) * 0.5);
          tb.rotation.y = -Math.atan2(tz2 - tz1, tx2 - tx1);
          eGroup.add(tb);
        }
        // Octagonal platform slab under bell belfry supported by stone/timber corbel blocks
        const deckGeo = new THREE.CylinderGeometry(balR + 0.22, balR + 0.1, 0.34, 8);
        deckGeo.rotateY(Math.PI / 8);
        geometries.push(deckGeo);
        const deck = new THREE.Mesh(deckGeo, mats.darkTimber);
        deck.position.y = upperY + 0.04;
        eGroup.add(deck);

        bellGroup = new THREE.Group();
        bellGroup.position.set(0, upperY + upperH - 0.35, 0);
        const bGeo = new THREE.CylinderGeometry(0.92, 1.38, 2.35, 16);
        geometries.push(bGeo);
        const bell = new THREE.Mesh(bGeo, mats.bronzeBell);
        bell.position.y = -1.3;
        bellGroup.add(bell);
        eGroup.add(bellGroup);

        strikerGroup = new THREE.Group();
        strikerGroup.position.set(0, upperY + 1.15, 2.25);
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

        const bellCap = createOctagonalPagodaEaveTier(balR + 1.15, 0.02, upperY + upperH - 0.1, 3.6, 0.55);
        mountRoofPack(eGroup, geometries, bellCap, mats.goldRoofTile, mats.darkTimber, mats.darkTimber, mats.gildedBronze, undefined, occluders);
        // Gilded lotus finial crowning octagonal bell tower
        const finialGeo = new THREE.ConeGeometry(0.26, 1.35, 8);
        geometries.push(finialGeo);
        const finial = new THREE.Mesh(finialGeo, mats.gildedBronze);
        finial.position.y = upperY + upperH + 4.15;
        eGroup.add(finial);
      } else {
        // Wide square cantilevered drum loft with `平座斗拱` bracket ring, carved balusters & 4-sided eave dougong!
        const loftW = bw * 0.84;
        const loftD = bd * 0.84;
        buildCantileveredBalconyDeck(eGroup, geometries, loftW + 0.9, loftD + 0.9, upperY + 0.06, mats, {
          railH: 0.92,
          railMat: mats.darkTimber,
          bracketScale: 0.68,
          disposeFns: extraDisposeFns,
        });
        addEntasisPeristyle(eGroup, geometries, loftW, loftD, upperH, upperY, mats, 0.24);
        buildFourSidedDougongRing(eGroup, geometries, loftW, loftD, upperY + upperH - 0.14, mats, {
          style: "single-tie",
          scale: 0.72,
          stepM: 2.8,
          disposeFns: extraDisposeFns,
        });
        // Heavy timber drum cradle + horizontal crimson war drum
        for (const dx of [-1.0, 1.0]) {
          addBox(eGroup, geometries, 0.24, 1.75, 2.2, dx, upperY + 0.95, 0, mats.darkTimber);
        }
        const dGeo = new THREE.CylinderGeometry(1.42, 1.42, 2.1, 16);
        geometries.push(dGeo);
        const drum = new THREE.Mesh(dGeo, mats.lacquerDrum);
        drum.rotation.z = Math.PI / 2;
        drum.position.y = upperY + upperH * 0.52;
        eGroup.add(drum);

        addLegacyCurvedHallRoof(eGroup, geometries, loftW + 0.4, loftD + 0.4, 3.85, upperY + upperH, 1.55, mats.greyRoofTile, mats, "xieshan", false, occluders);
      }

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

      // Proud deep-crimson rectangular timber door frames (stone arches completely removed!)
      const sDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SW", doorLabel: "山门殿南西门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_SC", doorLabel: "山门殿南中门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_SE", doorLabel: "山门殿南东门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
      ];
      const nDoors = [
        { cx: -8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NW", doorLabel: "山门殿北西门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
        { cx: 0, w: 5.6, h: 5.4, doorId: "DOOR_#01_NC", doorLabel: "山门殿北中门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
        { cx: 8.6, w: 3.4, h: 4.4, doorId: "DOOR_#01_NE", doorLabel: "山门殿北东门", initialOpen: true, style: "palace-lattice" as const, skipDoorFrame: false },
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

      // Extra bold crimson portal inner jamb moldings & threshold sills on south & north faces
      for (const zSign of [-1, 1] as const) {
        const fz = zSign * bd * 0.5;
        for (const d of zSign === 1 ? sDoors : nDoors) {
          addBox(eGroup, geometries, d.w + 0.56, 0.34, 0.78, d.cx, stH + d.h + 0.16, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.3, d.h + 0.1, 0.78, d.cx - d.w * 0.5 - 0.15, stH + d.h * 0.5, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, 0.3, d.h + 0.1, 0.78, d.cx + d.w * 0.5 + 0.15, stH + d.h * 0.5, fz, mats.cinnabarWood);
          addBox(eGroup, geometries, d.w + 0.4, 0.14, 0.72, d.cx, stH + 0.07, fz, mats.cinnabarWood);
        }
      }

      // Elevated hollow central mahogany clerestory attic rising from wing wall top to central high eave
      const centerW = 12.6;
      const atticBotY = stH + wingWallH - 0.15;
      const atticH = centralEaveY - atticBotY;
      const atticMidY = atticBotY + atticH * 0.5;
      addBox(eGroup, geometries, centerW, atticH, 0.56, 0, atticMidY, bd * 0.5, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, centerW, atticH, 0.56, 0, atticMidY, -bd * 0.5, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, 0.56, atticH, bd, -centerW * 0.5, atticMidY, 0, mats.darkTimber, false, true, occluders);
      addBox(eGroup, geometries, 0.56, atticH, bd, centerW * 0.5, atticMidY, 0, mats.darkTimber, false, true, occluders);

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
      addCalligraphyPlaque(eGroup, geometries, "山门殿", 5.2, 1.42, 0, stH + 6.65, bd * 0.5 + 0.62, 0, mats, 0.06);
      addCalligraphyPlaque(eGroup, geometries, "方便", 2.8, 0.84, -8.6, stH + 5.18, bd * 0.5 + 0.56, 0, mats, 0.05);
      addCalligraphyPlaque(eGroup, geometries, "般若", 2.8, 0.84, 8.6, stH + 5.18, bd * 0.5 + 0.56, 0, mats, 0.05);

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
        makeRectWalkable({ id: "WALK_#01_S_APRON", label: "山门南廊", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az + bd * 0.5, maxZ: az + bd * 0.5 + 2.0, yFn: () => ay + stH }),
        makeRectWalkable({ id: "WALK_#01_N_APRON", label: "山门北廊", priority: 5, kind: "apron", minX: ax - stW * 0.5, maxX: ax + stW * 0.5, minZ: az - bd * 0.5 - 2.0, maxZ: az - bd * 0.5, yFn: () => ay + stH }),
      );
      // Full-width grey granite steps spanning across all 3 bays (24.4m wide)
      addAxisStepsLocalZ(eGroup, geometries, 0, 24.4, bd * 0.5 + 2.0, 0, bd * 0.5, stH, 8, mats.stairTread, walkables, "WALK_#01_S_STEPS", "山门殿南阶", entity.anchor, 0, 8);
      addAxisStepsLocalZ(eGroup, geometries, 0, 24.4, -bd * 0.5, stH, -bd * 0.5 - 2.0, 0, 8, mats.stairTread, walkables, "WALK_#01_N_STEPS", "山门殿北阶", entity.anchor, 0, 8);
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

      // Crimson palace-lattice `格扇门` doors (tall upper dark grid + crimson stiles/rails, all 6 passable)
      const sDoors = [
        { cx: -7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_SW", doorLabel: "天王殿南西门", initialOpen: true, style: "palace-lattice" as const },
        { cx: 0, w: 5.0, h: 5.0, doorId: "DOOR_#02_SC", doorLabel: "天王殿南中门", initialOpen: true, style: "palace-lattice" as const },
        { cx: 7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_SE", doorLabel: "天王殿南东门", initialOpen: true, style: "palace-lattice" as const },
      ];
      const nDoors = [
        { cx: -7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_NW", doorLabel: "天王殿北西门", initialOpen: true, style: "palace-lattice" as const },
        { cx: 0, w: 5.0, h: 5.0, doorId: "DOOR_#02_NC", doorLabel: "天王殿北中门", initialOpen: true, style: "palace-lattice" as const },
        { cx: 7.6, w: 3.2, h: 4.2, doorId: "DOOR_#02_NE", doorLabel: "天王殿北东门", initialOpen: true, style: "palace-lattice" as const },
      ];
      // Weathered vermilion-red temple walls matching reference photo
      const wallMat02 = mats.wallImperialRed;
      buildSlottedWallZ(eGroup, geometries, bd * 0.5, bw, wallH, 0.56, stH, sDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_S", colliders, mats, doorSpecs, "#02", occluders);
      buildSlottedWallZ(eGroup, geometries, -bd * 0.5, bw, wallH, 0.56, stH, nDoors, wallMat02, mats.cinnabarWood, entity.anchor, 0, "#02_N", colliders, mats, doorSpecs, "#02", occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, -bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      addBox(eGroup, geometries, 0.56, wallH, bd, bw * 0.5, stH + wallH * 0.5, 0, wallMat02, true, true, occluders);
      colliders.push(
        localBoxToWorldCollider("COL_#02_W", entity.anchor, 0, -bw * 0.5 - 0.3, -bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
        localBoxToWorldCollider("COL_#02_E", entity.anchor, 0, bw * 0.5 - 0.3, bw * 0.5 + 0.3, -bd * 0.5, bd * 0.5, 0, stH + wallH + 1, "wall"),
      );

      // Tall dark charcoal-grey stone lower dado (`深青灰勒脚石基`, 1.42m high) on south/west/east walls
      // Strictly segmented between door openings so every doorway remains completely unobstructed!
      const dadoH02 = 1.42;
      const dadoZ = bd * 0.5 + 0.04;
      const dadoSegs: Array<[number, number]> = [
        [-bw * 0.5, -9.35],
        [-5.85, -2.68],
        [2.68, 5.85],
        [9.35, bw * 0.5],
      ];
      for (const [x0, x1] of dadoSegs) {
        addBox(eGroup, geometries, x1 - x0, dadoH02, 0.68, (x0 + x1) * 0.5, stH + dadoH02 * 0.5, dadoZ, mats.darkCharcoalStone, false, true);
        // Subtle light-grey carved granite cap molding crowning charcoal stone dado
        addBox(eGroup, geometries, x1 - x0, 0.09, 0.76, (x0 + x1) * 0.5, stH + dadoH02 + 0.045, dadoZ, mats.stoneRailing);
      }
      for (const side of [-1, 1] as const) {
        addBox(eGroup, geometries, 0.68, dadoH02, bd + 0.14, side * bw * 0.5, stH + dadoH02 * 0.5, 0, mats.darkCharcoalStone, false, true);
        addBox(eGroup, geometries, 0.76, 0.09, bd + 0.18, side * bw * 0.5, stH + dadoH02 + 0.045, 0, mats.stoneRailing);
      }

      // Proud crimson rectangular central portal molding + small brushed-bronze side notice plaques
      for (const zSign of [-1, 1] as const) {
        const fz = zSign * bd * 0.5;
        addBox(eGroup, geometries, 5.56, 0.3, 0.74, 0, stH + 5.14, fz, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.28, 5.12, 0.74, -2.64, stH + 2.56, fz, mats.cinnabarWood);
        addBox(eGroup, geometries, 0.28, 5.12, 0.74, 2.64, stH + 2.56, fz, mats.cinnabarWood);
        addBox(eGroup, geometries, 5.4, 0.12, 0.68, 0, stH + 0.06, fz, mats.cinnabarWood);
      }
      addBox(eGroup, geometries, 0.62, 0.44, 0.04, -2.96, stH + 2.08, bd * 0.5 + 0.36, mats.gildedBronze);
      addBox(eGroup, geometries, 0.62, 0.44, 0.04, 2.96, stH + 2.08, bd * 0.5 + 0.36, mats.gildedBronze);

      // Authentic circular drum grid lattice windows (`圆形格心窗`) flanking doors on south & side facades
      const winY02 = stH + 3.25;
      for (const wx of [-12.6, -4.45, 4.45, 12.6]) {
        addCircularGridWindow(eGroup, geometries, wx, winY02, bd * 0.5 + 0.28, 0.92, 0, mats);
      }
      for (const sx of [-1, 1] as const) {
        for (const wz of [-4.2, 4.2]) {
          addCircularGridWindow(eGroup, geometries, sx * (bw * 0.5 + 0.28), winY02, wz, 0.92, sx * Math.PI * 0.5, mats);
        }
      }

      // Pale-grey dressed granite interior wall panels & architectural stone corner pilasters matching photo
      for (const side of [-1, 1] as const) {
        addBox(eGroup, geometries, 0.14, wallH - 0.2, bd - 0.6, side * (bw * 0.5 - 0.36), stH + wallH * 0.5, 0, mats.graniteFlagstone);
        // Subtle tall pale-stone interior frame piers flanking side aisles
        for (const pz of [-5.8, 0, 5.8]) {
          addBox(eGroup, geometries, 0.32, wallH - 0.4, 0.68, side * (bw * 0.5 - 0.48), stH + wallH * 0.5, pz, mats.stoneRailing);
        }
      }
      // Subtle teal-blue interior ceiling perimeter cove line
      addBox(eGroup, geometries, bw - 1.2, 0.18, 0.2, 0, stH + wallH - 0.22, -bd * 0.5 + 0.5, mats.xuanziFrieze);
      addBox(eGroup, geometries, bw - 1.2, 0.18, 0.2, 0, stH + wallH - 0.22, bd * 0.5 - 0.5, mats.xuanziFrieze);

      // Tall sculpted 3-bay carved wooden partition screen (`隔扇屏风`, 5.20m high inside 6.8m hall)
      // separating back-to-back Maitreya (+1.65) & Skanda (-1.75) with >5.2m wide walking aisles!
      if (V92_FEATURE_FLAGS.showTianwangShrineScreen02) {
        const scZ = -0.05;
        const scW = 4.6;
        const scH = 5.2;
        addBox(eGroup, geometries, scW + 0.36, 0.3, 0.48, 0, stH + 0.15, scZ, mats.whiteMarble, false, true);
        addBox(eGroup, geometries, scW + 0.22, 0.16, 0.38, 0, stH + 0.38, scZ, mats.darkTimber);
        addBox(eGroup, geometries, scW - 0.24, scH - 0.62, 0.2, 0, stH + 0.46 + (scH - 0.62) * 0.5, scZ, mats.darkTimber);
        for (const sx of [-scW * 0.5 + 0.11, -0.96, 0.96, scW * 0.5 - 0.11]) {
          addBox(eGroup, geometries, 0.19, scH - 0.46, 0.3, sx, stH + 0.46 + (scH - 0.46) * 0.5, scZ, mats.cinnabarWood);
        }
        addBox(eGroup, geometries, scW + 0.16, 0.14, 0.32, 0, stH + 1.05, scZ, mats.darkTimber);
        addBox(eGroup, geometries, scW + 0.2, 0.16, 0.34, 0, stH + 4.18, scZ, mats.cinnabarWood);
        addBox(eGroup, geometries, scW + 0.32, 0.22, 0.4, 0, stH + scH + 0.04, scZ, mats.cinnabarWood);
        addBox(eGroup, geometries, scW + 0.44, 0.11, 0.48, 0, stH + scH + 0.2, scZ, mats.gildedBronze);
        for (const face of [-1, 1] as const) {
          addBox(eGroup, geometries, 1.56, 2.75, 0.05, 0, stH + 2.6, scZ + face * 0.13, mats.gildedBronze);
          addBox(eGroup, geometries, 1.32, 2.48, 0.05, 0, stH + 2.6, scZ + face * 0.15, mats.cinnabarWood);
          for (const side of [-1, 1] as const) {
            addBox(eGroup, geometries, 0.98, 2.55, 0.04, side * 1.58, stH + 2.6, scZ + face * 0.12, mats.wallOchreHall);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 3.88, scZ + face * 0.13, mats.gildedBronze);
            addBox(eGroup, geometries, 1.08, 0.09, 0.06, side * 1.58, stH + 1.32, scZ + face * 0.13, mats.gildedBronze);
          }
          addBox(eGroup, geometries, scW - 0.36, 0.78, 0.04, 0, stH + 4.66, scZ + face * 0.12, mats.windowBacking);
          for (const bx of [-1.8, -1.35, -0.5, 0, 0.5, 1.35, 1.8]) {
            addBox(eGroup, geometries, 0.05, 0.78, 0.06, bx, stH + 4.66, scZ + face * 0.14, mats.cinnabarWood);
          }
        }
        colliders.push(localBoxToWorldCollider("COL_#02_SCREEN", entity.anchor, 0, -2.35, 2.35, -0.26, 0.16, stH, stH + scH + 0.25, "wall"));
      }

      // Dark-grey carved granite Sumeru pedestal under Maitreya + gilded canopy frame matching photo
      addBox(eGroup, geometries, 4.4, 0.78, 1.9, 0, stH + 0.39, 1.65, mats.darkCharcoalStone, false, true);
      addBox(eGroup, geometries, 4.6, 0.12, 2.08, 0, stH + 0.82, 1.65, mats.stoneRailing);
      addSacredStatueWithCollider(eGroup, geometries, "maitreya-budai", [0, stH + 0.84, 1.65], 2.05, mats, entity.anchor, 0, "#02_MAITREYA", colliders, true, 0.9);
      const skandaGrp = new THREE.Group();
      skandaGrp.rotation.y = Math.PI;
      skandaGrp.position.set(0, 0, -1.75);
      eGroup.add(skandaGrp);
      addSacredStatueWithCollider(skandaGrp, geometries, "skanda-guardian", [0, stH, 0], 1.75, mats, [ax, ay, az - 1.75], 180, "#02_SKANDA", colliders, true, 0.85);

      // Towering heroic-scale Four Heavenly Kings (`四大天王`, scale 2.48) framing the pale-stone nave!
      const kings: Array<{ id: string; arch: V80StatueArchetypeId; x: number; z: number; ry: number }> = [
        { id: "K_PIPA", arch: "king-pipa", x: -12.6, z: 3.8, ry: Math.PI * 0.5 },
        { id: "K_SWORD", arch: "king-sword", x: -12.6, z: -3.8, ry: Math.PI * 0.5 },
        { id: "K_UMBRELLA", arch: "king-umbrella", x: 12.6, z: 3.8, ry: -Math.PI * 0.5 },
        { id: "K_DRAGON", arch: "king-dragon", x: 12.6, z: -3.8, ry: -Math.PI * 0.5 },
      ];
      for (const k of kings) {
        addBox(eGroup, geometries, 2.4, 0.48, 2.4, k.x, stH + 0.24, k.z, mats.darkCharcoalStone, false, true);
        addSacredStatueWithCollider(eGroup, geometries, k.arch, [k.x, stH + 0.48, k.z], 2.48, mats, entity.anchor, 0, `#02_${k.id}`, colliders, true, 0.9, k.ry);
      }

      // Glossy vermilion-red lacquer interior sitting guardian lions (`朱红漆坐镇石狮`) on dark charcoal plinths
      addMarbleGuardianLion(eGroup, geometries, -4.35, stH, bd * 0.5 - 1.75, 0.0, mats, mats.redLacquerLion, mats.darkCharcoalStone);
      addMarbleGuardianLion(eGroup, geometries, 4.35, stH, bd * 0.5 - 1.75, 0.0, mats, mats.redLacquerLion, mats.darkCharcoalStone);

      addInteriorColumnsAndBeams(eGroup, geometries, [[-7.6, 2.5], [7.6, 2.5], [-7.6, -2.5], [7.6, -2.5]], bw, stH, wallH, 0.3, mats, entity.anchor, 0, "#02", colliders);
      // Iconic red-and-gold lotus coffered ceiling (`朱红井格鎏金莲花藻井`) centered over nave
      addRedGoldLotusCofferedCeiling(eGroup, geometries, stH + 6.72, 17.6, 11.4, mats);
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
      addCalligraphyPlaque(eGroup, geometries, "天王殿", 4.2, 0.96, 0, stH + 5.85, bd * 0.5 + 0.56, 0, mats, 0.06);
      // Black-gold vertical couplet boards flanking central crimson doorway
      addPillarCouplets(eGroup, geometries, "#02", 3.05, stH + 0.95, 3.65, bd * 0.5 + 0.58, mats);

      // Single-eave slate-grey curved tile roof (`单檐青灰瓦歇山顶`) + sculpted openwork floral grey ridge
      addLegacyCurvedHallRoof(eGroup, geometries, bw, bd, roofH, stH + wallH, entity.eaveOverhangM ?? 2.0, mats.greyRoofTile, mats, "xieshan", false, occluders);
      addOpenworkGreyRidge(eGroup, geometries, bw * 0.68, stH + wallH + roofH - 0.15, mats);

      // Twin sculpted white-marble sitting guardian stone lions flanking the central granite stairs
      addMarbleGuardianLion(eGroup, geometries, -3.72, 0, bd * 0.5 + 2.68, 0.0, mats);
      addMarbleGuardianLion(eGroup, geometries, 3.72, 0, bd * 0.5 + 2.68, 0.0, mats);

      // Sloped granite cheek walls (`垂带踏跺`) hugging the 7-step central staircase
      for (const sx of [-3.08, 3.08]) {
        const cheek = addBox(eGroup, geometries, 0.36, 0.62, 1.98, sx, 0.42, bd * 0.5 + 1.6, mats.stoneRailing, false, true);
        cheek.rotation.x = Math.atan2(1.0, 1.8);
      }

      // Twin lush potted fan palms flanking entrance beside circular windows matching reference photo
      addPottedPalmPlanter(eGroup, geometries, -3.95, stH, bd * 0.5 + 1.0, mats);
      addPottedPalmPlanter(eGroup, geometries, 3.95, stH, bd * 0.5 + 1.0, mats);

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

        // Reference-photo facade: saffron-yellow stucco walls (`wallImperialYellow`), twin circular carved-stone swirl medallions
        // flanking BOTH yellow wings, and 5 seamless central bays of crimson `隔扇门` lattice doors + matching overhead lattice transoms!
        const wallMat03 = pickBuildingWallMat("#03", mats);
        buildSlottedWallZ(
          eGroup, geometries, southWallZ, bw, wallH, 0.9, stH,
          [
            { cx: -spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SW", doorLabel: "大雄宝殿南西门", initialOpen: true, style: "palace-lattice" },
            { cx: 0, w: doorW, h: doorH, doorId: "DOOR_#03_SC", doorLabel: "大雄宝殿南正门", initialOpen: true, bifold: true, style: "palace-lattice" },
            { cx: spec03.sideDoorCX, w: spec03.sideDoorW, h: spec03.sideDoorH, doorId: "DOOR_#03_SE", doorLabel: "大雄宝殿南东门", initialOpen: true, style: "palace-lattice" },
          ],
          wallMat03, mats.cinnabarWood, entity.anchor, 0, "#03_S", colliders, mats, doorSpecs, "#03", occluders,
        );
        // Twin prominent carved-stone circular swirl flower medallions centered on BOTH saffron-yellow wing walls
        for (const side of [-1, 1] as const) {
          addCircularStoneMedallionWindow(eGroup, geometries, side * 22.4, stH + 4.35, southWallZ + 0.43, 1.66, mats);
          // Warm dark-stone base dado plinth strip under each yellow wing wall matching photo
          addBox(eGroup, geometries, 7.2, 0.65, 0.14, side * 22.4, stH + 0.325, southWallZ + 0.44, mats.graniteFlagstone);
        }
        // Seamless crimson `隔扇门` lattice wall bays & matching overhead transoms (`亮子`) spanning [-18.8, +18.8]
        const transomTop03 = stH + 10.65;
        addStaticCrimsonLatticeBay(eGroup, geometries, -18.8, -16.2, stH, spec03.sideDoorH, transomTop03, southWallZ + 0.48, mats, 2);
        addStaticCrimsonLatticeBay(eGroup, geometries, -11.4, -3.8, stH, doorH, transomTop03, southWallZ + 0.48, mats, 4);
        addStaticCrimsonLatticeBay(eGroup, geometries, 3.8, 11.4, stH, doorH, transomTop03, southWallZ + 0.48, mats, 4);
        addStaticCrimsonLatticeBay(eGroup, geometries, 16.2, 18.8, stH, spec03.sideDoorH, transomTop03, southWallZ + 0.48, mats, 2);
        // Overhead crimson lattice transoms directly above all 3 functional doorways (clear opening untouched!)
        addLatticeTransomAboveDoor(eGroup, geometries, 0, doorW, stH + doorH + 0.18, transomTop03, southWallZ + 0.46, mats);
        addLatticeTransomAboveDoor(eGroup, geometries, -spec03.sideDoorCX, spec03.sideDoorW, stH + spec03.sideDoorH + 0.18, transomTop03, southWallZ + 0.46, mats);
        addLatticeTransomAboveDoor(eGroup, geometries, spec03.sideDoorCX, spec03.sideDoorW, stH + spec03.sideDoorH + 0.18, transomTop03, southWallZ + 0.46, mats);
        // Crimson header entablature band framing top of all 5 bays right beneath lower-eave dougong
        addBox(eGroup, geometries, 37.8, 0.36, 0.24, 0, transomTop03 + 0.18, southWallZ + 0.49, mats.cinnabarWood);

        buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, wallH, 0.9, mats, {
          zOffset: bodyCZ,
          skipSouth: true,
          skipSides: true,
          baySpacing: 6.4,
          mullionCols: 5,
          mullionRows: 3,
          winHeightRatio: 0.34,
        });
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

        // Open stately 6-pillar front colonnade ([±26.4, ±18.8, ±7.6]): 15.2m wide unobstructed central bay
        // and wide clear bays framing both 4.8m flanking doors at ±13.8!
        addEntasisPeristyle(
          eGroup, geometries, bw + 0.8, bd + 0.8, wallH, stH, mats, 0.44, true, false,
          { idPrefix: "#03", anchor: entity.anchor, rotYDeg: 0, colliders },
          5.2,
          bodyCZ,
          { customFrontXs: [-26.4, -18.8, -7.6, 7.6, 18.8, 26.4], baySpacingX: 8.8 },
        );

        // Black-and-gold vertical pillar couplets (`抱柱楹联`) mounted cleanly on the two inner central-bay crimson columns (±7.6m)!
        addPillarCouplets(eGroup, geometries, "#03", 7.6, stH + 1.05, 5.1, southWallZ + 0.92, mats, true);

        // 4 potted lush green palm planters flanking entrance stair corners & central door bay matching reference photo
        addPottedPalmPlanter(eGroup, geometries, -6.35, stH, southWallZ + 1.2, mats);
        addPottedPalmPlanter(eGroup, geometries, 6.35, stH, southWallZ + 1.2, mats);
        addPottedPalmPlanter(eGroup, geometries, -10.3, stH, southStyloZ - 0.85, mats);
        addPottedPalmPlanter(eGroup, geometries, 10.3, stH, southStyloZ - 0.85, mats);
        // Twin slim temple-green flagpoles flanking the outer yellow wing walls
        addTempleGreenFlagpole(eGroup, geometries, -24.2, 0, southStyloZ + 0.72, 14.8, mats, extraDisposeFns);
        addTempleGreenFlagpole(eGroup, geometries, 24.2, 0, southStyloZ + 0.72, 14.8, mats, extraDisposeFns);

        // Solid thick double-eave IMPERIAL `重檐庑殿顶` with radiant yellow glazed tiles, yellow ridges, lower hip beasts & dense crimson dougong!
        const roofGrp = new THREE.Group();
        roofGrp.position.set(0, 0, bodyCZ);
        eGroup.add(roofGrp);
        addEaveDougong(roofGrp, geometries, bw, bd, stH + wallH - 0.25, mats, "double-ang", 1.25, extraDisposeFns);
        addLegacyCurvedHallRoof(roofGrp, geometries, bw, bd, roofH, stH + wallH, spec03.eaveOverhang, mats.goldRoofImperial, mats, "wudian", true, occluders, true);

        // Monumental obsidian-black & raised-gold traditional RTL plaque (`殿 寶 雄 大`) centered BETWEEN lower & upper eaves matching photo!
        addCalligraphyPlaque(eGroup, geometries, "大雄宝殿", 8.8, 1.92, 0, stH + wallH + 3.45, bodyCZ + bd * 0.45 + 0.86, 0, mats, 0.04);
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
      addBox(eGroup, geometries, 0.44, 3.0, 0.16, -3, stH + 1.5, 1.18, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.44, 3.0, 0.16, -3, stH + 1.5, 2.82, mats.cinnabarWood);
      addBox(eGroup, geometries, 0.46, 0.2, 1.96, -3, stH + 3.08, 2.0, mats.cinnabarWood);
      addCalligraphyPlaque(eGroup, geometries, "东净房", 1.8, 0.52, -3.32, stH + 3.62, 2.0, -Math.PI * 0.5, mats);
      addLegacyCurvedHallRoof(eGroup, geometries, 6.2, 8.2, 2.85, stH + wallH, 0.92, mats.greyRoofTile, mats, "xuanshan", false, occluders);

      const h32dx = V93_HALL32_X - 44.0;
      const h32dz = V93_HALL32_Z - 162.0;
      doorSpecs.push({
        id: "DOOR_#32_W",
        buildingId: "#32",
        label: "南麓东净房门",
        worldCenter: [41.0 + h32dx, stH, 164.0 + h32dz],
        rotYDeg: -90,
        widthM: 1.72,
        heightM: 2.96,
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
      if (!isGuanyin04 && !isTwoStorySutra) {
        addBox(eGroup, geometries, bw - 0.5, 0.036, bd - 0.5, 0, stH + 0.018, 0, mats.jinzhuanFloor);
      }

      const doorW = Math.min(3.8, Math.max(2.6, bw * 0.2));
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
          style: "lattice",
        }],
        isTwoStorySutra ? mats.sutraRedBrick : sideWallMat, mats.cinnabarWood, entity.anchor, entity.rotYDeg,
        `${entity.id}_S`, colliders, mats, doorSpecs, entity.id, occluders,
      );
      if (!isTwoStorySutra) {
        buildRhythmicWallWindowBays(eGroup, geometries, bw, bd, stH, wallH, 0.48, mats, {
          southDoorHalfW: doorW * 0.5 + 0.85,
          skipSouth: isDizang05 || isWenshu05W,
          baySpacing: entity.id === "#14" ? 4.2 : entity.id === "#05" ? 5.8 : 5.2,
          mullionCols: entity.id === "#05" ? 3 : 4,
          mullionRows: entity.id === "#05" ? 4 : 3,
          winHeightRatio: entity.id === "#05" ? 0.5 : 0.44,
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

      addInteriorWallLiners(eGroup, geometries, bw, bd, wallH, 0.48, stH, mats);
      addSacredStatueWithCollider(
        eGroup, geometries, deitySpec.archetype,
        [0, isGuanyin04 || isDizang05 || isWenshu05W ? stH + 1.48 : stH, -bd * 0.24],
        isGuanyin04 ? 2.42 : isWenshu05W ? 2.38 : isDizang05 ? 2.25 : deitySpec.scale,
        mats,
        entity.anchor, entity.rotYDeg, entity.id, colliders,
        !(isGuanyin04 || isDizang05 || isWenshu05W),
        isGuanyin04 || isDizang05 || isWenshu05W ? 0 : 0.9,
      );

      if (entity.id === "#14") {
        addSacredStatueWithCollider(eGroup, geometries, "arhat-long-brow", [-4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A1", colliders, true, 0.65);
        addSacredStatueWithCollider(eGroup, geometries, "arhat-stupa-bearer", [4.2, stH, -1.8], 1.45, mats, entity.anchor, entity.rotYDeg, "#14_A2", colliders, true, 0.65);
      }

      // Rich interior furnishings tailored to each hall's monastic purpose!
      if (entity.id === "#19") {
        // Photo-faithful #19 藏经阁 interior:
        // - Pale whitewashed upper walls, warm ochre stone tile floor, vermilion ceiling w/ emerald key-fret edge
        // - Full-width north dark-wood bookcase w/ lapis-blue cubby backing, central blue Buddha niche & dragon cornice
        // - Long front offering table draped in deep crimson cloth + pleated saffron-gold valance + pale marble top
        // - East & west floor-to-ceiling pigeonhole sutra walls w/ polychrome mandala dado, dragon cornice & yellow bundles
        addBox(eGroup, geometries, bw - 0.8, 0.038, bd - 0.8, 0, stH + 0.019, 0, mats.guanyinCreamFloor, false, true);
        // Vermilion ceiling rim border framed by teal/emerald Xuanzi band
        addBox(eGroup, geometries, bw - 0.9, 0.16, 0.72, 0, stH + wallH - 0.24, -bd * 0.5 + 0.6, mats.xuanziFrieze);
        addBox(eGroup, geometries, bw - 0.9, 0.16, 0.72, 0, stH + wallH - 0.24, bd * 0.5 - 0.6, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.72, 0.16, bd - 1.2, -bw * 0.5 + 0.6, stH + wallH - 0.24, 0, mats.xuanziFrieze);
        addBox(eGroup, geometries, 0.72, 0.16, bd - 1.2, bw * 0.5 - 0.6, stH + wallH - 0.24, 0, mats.xuanziFrieze);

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
        const bundleMats: THREE.Matrix4[] = [];
        const ribbonMats: THREE.Matrix4[] = [];

        // 1) North rear lapis-blue bookcase wall (`主尊蓝底经柜`) framing central Amitabha Buddha!
        const nWallZ = -bd * 0.5 + 0.78;
        const cabW = bw - 4.4;
        const cabH = 6.9;
        const nicheHalfW = 3.25;
        // Central deep lapis-blue recessed shrine niche cleanly behind Amitabha
        addBox(eGroup, geometries, nicheHalfW * 2, cabH, 0.16, 0, stH + cabH * 0.5, nWallZ - 0.26, mats.sutraLapisBack);
        addBox(eGroup, geometries, 0.24, cabH, 0.88, -nicheHalfW, stH + cabH * 0.5, nWallZ + 0.1, mats.darkTimber);
        addBox(eGroup, geometries, 0.24, cabH, 0.88, nicheHalfW, stH + cabH * 0.5, nWallZ + 0.1, mats.darkTimber);
        // Left & right full-width lapis-blue cubby bookcases
        const wingW = cabW * 0.5 - nicheHalfW;
        const rearLevels = [1.05, 2.25, 3.45, 4.65, 5.85];
        for (const side of [-1, 1] as const) {
          const wcx = side * (nicheHalfW + wingW * 0.5);
          addBox(eGroup, geometries, wingW, cabH, 0.14, wcx, stH + cabH * 0.5, nWallZ - 0.24, mats.sutraLapisBack);
          // Orange/blue painted dado base matching photo lower left cabinet trim (pushed cleanly forward of lapis backing)
          addBox(eGroup, geometries, wingW, 1.0, 0.76, wcx, stH + 0.5, nWallZ + 0.14, mats.sutraDadoMandala);
          for (const sy of rearLevels) {
            addBox(eGroup, geometries, wingW, 0.08, 0.76, wcx, stH + sy, nWallZ + 0.08, mats.darkTimber);
          }
          const cols = 6;
          const colW = wingW / cols;
          for (let c = 0; c <= cols; c++) {
            const dx = side * (nicheHalfW + c * colW);
            addBox(eGroup, geometries, 0.09, cabH - 1.0, 0.78, dx, stH + 1.0 + (cabH - 1.0) * 0.5, nWallZ + 0.08, mats.darkTimber);
          }
          // Fill every rear cubby tightly with warm golden-ochre bound sutras!
          for (let lv = 0; lv < rearLevels.length; lv++) {
            const rowBaseY = stH + rearLevels[lv] + 0.04;
            for (let c = 0; c < cols; c++) {
              const cellX0 = side * (nicheHalfW + c * colW + 0.18);
              const dirX = side;
              for (let vi = 0; vi < 6; vi++) {
                const bx = cellX0 + dirX * (vi * ((colW - 0.36) / 6));
                const bhBook = 0.76 + ((vi + lv + c) % 2) * 0.1;
                tmpPos.set(bx, rowBaseY + bhBook * 0.5, nWallZ + 0.16);
                tmpScale.set(0.16, bhBook, 0.36);
                tmpMat.compose(tmpPos, tmpQ, tmpScale);
                if ((lv + c) % 2 === 0) boxSetMats.push(tmpMat.clone());
                else bookMats.push(tmpMat.clone());
                if (vi % 2 === 0) {
                  tmpPos.set(bx, rowBaseY + bhBook * 0.62, nWallZ + 0.35);
                  tmpScale.set(0.05, 0.34, 0.02);
                  tmpMat.compose(tmpPos, tmpQ, tmpScale);
                  labelMats.push(tmpMat.clone());
                }
              }
            }
          }
        }
        // Ornate polychrome dragon & dharma-wheel cornice crowning ENTIRE north bookcase wall!
        addBox(eGroup, geometries, cabW + 0.6, 1.35, 0.92, 0, stH + cabH + 0.675, nWallZ + 0.24, mats.sutraDragonCornice);
        addBox(eGroup, geometries, cabW + 0.85, 0.2, 1.12, 0, stH + cabH + 1.4, nWallZ + 0.3, mats.gildedBronze);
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

        // 3) East & West full-height pigeonhole sutra walls (`东西整壁千格经橱`)
        const sideWallX = bw * 0.5 - 0.72;
        const sCabD = bd - 2.6;
        const sDadoH = 1.65;
        const sGridH = 6.2;
        const sCols = 9;
        const sRows = 7;
        for (const side of [-1, 1] as const) {
          const wx = side * sideWallX;
          const inFace = -side;
          // Polychrome orange/blue/gold lotus-mandala painted dado plinth
          addBox(eGroup, geometries, 0.72, sDadoH, sCabD, wx, stH + sDadoH * 0.5, 0, mats.sutraDadoMandala);
          addBox(eGroup, geometries, 0.84, 0.14, sCabD + 0.16, wx, stH + sDadoH + 0.07, 0, mats.darkTimber);
          // Dark timber backing panel
          addBox(eGroup, geometries, 0.1, sGridH, sCabD, wx + side * 0.3, stH + sDadoH + sGridH * 0.5, 0, mats.darkTimber);
          // Lattice dividers (columns + rows)
          for (let c = 0; c <= sCols; c++) {
            const cz = -sCabD * 0.5 + (c / sCols) * sCabD;
            addBox(eGroup, geometries, 0.66, sGridH, 0.07, wx, stH + sDadoH + sGridH * 0.5, cz, mats.darkTimber);
          }
          for (let r = 0; r <= sRows; r++) {
            const ry = stH + sDadoH + 0.14 + (r / sRows) * (sGridH - 0.14);
            addBox(eGroup, geometries, 0.66, 0.06, sCabD, wx, ry, 0, mats.darkTimber);
          }
          // Populate all pigeonholes with yellow silk-wrapped sutra bundles (`明黄锦缎包经卷`) + red ribbons + scrolls!
          const cellD = sCabD / sCols;
          const cellH = (sGridH - 0.14) / sRows;
          for (let r = 0; r < sRows; r++) {
            const cy = stH + sDadoH + 0.14 + (r + 0.34) * cellH;
            for (let c = 0; c < sCols; c++) {
              const cz = -sCabD * 0.5 + (c + 0.5) * cellD;
              const bx = wx + inFace * 0.08;
              // Saffron silk sutra bundle
              tmpPos.set(bx, cy, cz);
              tmpScale.set(0.46, Math.min(0.44, cellH * 0.52), Math.min(0.86, cellD * 0.66));
              tmpMat.compose(tmpPos, tmpQ, tmpScale);
              bundleMats.push(tmpMat.clone());
              // Crimson hanging silk tag ribbon peeking out into the aisle
              tmpPos.set(bx + inFace * 0.25, cy - 0.08, cz + ((r + c) % 3 - 1) * 0.14);
              tmpScale.set(0.03, 0.34, 0.07);
              tmpMat.compose(tmpPos, tmpQ, tmpScale);
              ribbonMats.push(tmpMat.clone());
              // Rolled scroll tucked beside occasional cells
              if ((r + c) % 4 === 0) {
                tmpPos.set(bx + inFace * 0.12, cy + cellH * 0.28, cz);
                tmpScale.set(0.065, 0.42, 0.065);
                tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                scrollMats.push(tmpMat.clone());
                tmpPos.set(bx + inFace * 0.26, cy + cellH * 0.28, cz);
                tmpScale.set(0.035, 0.06, 0.035);
                tmpMat.compose(tmpPos, tmpQScroll, tmpScale);
                scrollRodMats.push(tmpMat.clone());
              }
            }
          }
          // Matching polychrome carved dragon cornice crowning each side wall cabinet!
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
        pushInst("SUTRA_BOX_SETS", unitBox, mats.goldRoofTile, boxSetMats);
        pushInst("SUTRA_TITLE_SLIPS", unitBox, mats.plasterWarm, labelMats);
        pushInst("SUTRA_VOLUMES", unitBox, mats.saffronAltarDrape, bookMats);
        pushInst("SUTRA_SCROLLS", unitCyl, mats.plasterWarm, scrollMats);
        pushInst("SUTRA_SCROLL_RODS", unitCyl, mats.gildedBronze, scrollRodMats);
        pushInst("SUTRA_YELLOW_BUNDLES", unitBox, mats.sutraGoldBundle, bundleMats);
        pushInst("SUTRA_RIBBON_TAGS", unitBox, mats.redLacquerLion, ribbonMats);

        // Two low carved reading tables + benches flanking the south bays (clear of central offering lane!)
        for (const side of [-1, 1] as const) {
          const tx = side * 11.4;
          const tz = 4.2;
          addBox(eGroup, geometries, 3.0, 0.1, 1.0, tx, stH + 0.76, tz, mats.cinnabarWood, false, true);
          for (const lx of [-1.3, 1.3]) {
            for (const lz of [-0.36, 0.36]) {
              addBox(eGroup, geometries, 0.1, 0.74, 0.1, tx + lx, stH + 0.37, tz + lz, mats.darkTimber);
            }
          }
          addBox(eGroup, geometries, 0.72, 0.08, 0.52, tx - 0.5, stH + 0.85, tz, mats.plasterWarm);
          for (const bOff of [-0.84, 0.84]) {
            addBox(eGroup, geometries, 2.2, 0.07, 0.32, tx, stH + 0.44, tz + bOff, mats.darkTimber);
          }
          colliders.push(
            localBoxToWorldCollider(`COL_#19_READTABLE_${side}`, entity.anchor, entity.rotYDeg, tx - 1.55, tx + 1.55, tz - 0.55, tz + 0.55, stH, stH + 0.9, "prop"),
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
      } else if (entity.id === "#04") {
        // #04 观音殿: photo-faithful interior (golden concentric dome caisson, sky murals, glowing circular halo, marble altar, red drum, cushions)
        addGuanyinInteriorPhotoRebuild(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders);
      } else if (entity.id === "#05") {
        // #05 地藏殿: photo-faithful Jiuhua-style interior (vermilion columns, golden canopy shrine, twin attendants, side golden statue galleries, hanging palace lantern, valance banner)
        addDizangInteriorPhotoRebuild(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders);
      } else if (entity.id === "#05W") {
        // #05W 大文殊殿: solemn, museum-grade sanctuary interior (coffered walnut ceiling, gilded octagonal caisson, carved flame mandorla, lotus Sumeru throne, full furnishings & warm lights)
        addWenshuInteriorPhotoRebuild(eGroup, geometries, bw, bd, stH, wallH, mats, entity.anchor, entity.rotYDeg, colliders, extraDisposeFns);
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

      if (!isGuanyin04) {
        if (bw >= 18 && !isDizang05 && !isWenshu05W) {
          addInteriorColumnsAndBeams(
            eGroup, geometries,
            [[-bw * 0.28, -bd * 0.12], [bw * 0.28, -bd * 0.12]],
            bw, stH, wallH, 0.26, mats, entity.anchor, entity.rotYDeg, entity.id, colliders,
          );
        }
        addInteriorRoofStructure(eGroup, geometries, bw, bd, stH, wallH, roofH, mats, {
          withCaisson: entity.id === "#18" || entity.id === "#19" || entity.id === "#28M",
          doubleEave,
        });
      }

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
        // Pale-grey carved granite lower dado panels along recessed walls (skipping front doorway!)
        const segW04 = (bw - doorW) * 0.5 - 0.12;
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, segW04, 1.38, 0.56, side * (doorW * 0.5 + segW04 * 0.5 + 0.06), stH + 0.69, bd * 0.5 + 0.05, mats.graniteFlagstone);
          // Carved panel inset bars along front dado
          for (let k = 0; k < 3; k++) {
            const px = side * (doorW * 0.5 + 2.2 + k * 4.4);
            addBox(eGroup, geometries, 3.2, 0.88, 0.1, px, stH + 0.72, bd * 0.5 + 0.34, mats.stoneRailing);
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
          localBoxToWorldCollider("COL_#04_BURNER", entity.anchor, entity.rotYDeg, -2.25, 2.25, burnerZ - 1.15, burnerZ + 1.15, 0, 3.6, "prop"),
        );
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

        // Central arched white-marble portal framing DOOR_#05_S (clean arch above doorway lintel)
        const cArchGeo = new THREE.TorusGeometry(doorW * 0.5 + 0.08, 0.24, 10, 20, Math.PI);
        geometries.push(cArchGeo);
        const cArch = new THREE.Mesh(cArchGeo, mats.whiteMarble);
        cArch.position.set(0, stH + doorH - 0.2, bd * 0.5 + 0.28);
        eGroup.add(cArch);
        for (const side of [-1, 1] as const) {
          addBox(eGroup, geometries, 0.42, doorH - 0.15, 0.34, side * (doorW * 0.5 + 0.16), stH + (doorH - 0.15) * 0.5, bd * 0.5 + 0.28, mats.whiteMarble);
        }

        // Twin smaller flanking white-marble arched side portal bays + dark shadowy recesses
        const sArchGeo = new THREE.TorusGeometry(1.18, 0.18, 8, 16, Math.PI);
        const sRecessGeo = new THREE.CircleGeometry(1.08, 16, 0, Math.PI);
        geometries.push(sArchGeo, sRecessGeo);
        for (const side of [-1, 1] as const) {
          const ax = side * 7.15;
          const aFrame = new THREE.Mesh(sArchGeo, mats.whiteMarble);
          aFrame.position.set(ax, stH + 2.35, bd * 0.5 + 0.28);
          const aRec = new THREE.Mesh(sRecessGeo, mats.darkRecess);
          aRec.position.set(ax, stH + 2.35, bd * 0.5 + 0.27);
          eGroup.add(aFrame, aRec);
          addBox(eGroup, geometries, 2.15, 2.35, 0.14, ax, stH + 1.175, bd * 0.5 + 0.27, mats.darkRecess);
          addBox(eGroup, geometries, 0.28, 2.35, 0.28, ax - 1.16, stH + 1.175, bd * 0.5 + 0.28, mats.whiteMarble);
          addBox(eGroup, geometries, 0.28, 2.35, 0.28, ax + 1.16, stH + 1.175, bd * 0.5 + 0.28, mats.whiteMarble);

          // Twin small circular peep windows on the outer golden-yellow wing bays
          addCircularGridWindow(eGroup, geometries, side * 12.9, stH + 3.15, bd * 0.5 + 0.26, 0.72, 0, mats);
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
          for (const lx of [stairW05 * 0.5 + 0.72, stW * 0.28, stW * 0.45]) {
            addCarvedLanternPillar(eGroup, geometries, side * lx, stH, stD * 0.5 - 0.32, mats);
          }
        }

        // Grand central two-tiered dark-bronze cauldron burner flanked by twin octagonal incense braziers (7.2m forecourt clearance!)
        const burnerZ05 = stD * 0.5 + stairRun05 + 7.2;
        addDizangDoubleBronzeIncenseEnsemble(eGroup, geometries, 0, 0, burnerZ05, mats);
        colliders.push(
          localBoxToWorldCollider("COL_#05_BURNER", entity.anchor, entity.rotYDeg, -3.1, 3.1, burnerZ05 - 1.5, burnerZ05 + 1.5, 0, 4.2, "prop"),
        );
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
        // Flanking tall vermilion-framed openwork lattice screen bays (`雕花隔扇窗门`)
        for (const side of [-1, 1] as const) {
          const bayX = side * 6.85;
          addBox(eGroup, geometries, 4.9, 5.2, 0.18, bayX, stH + 2.6, bd * 0.5 + 0.28, mats.dizangClerestoryLattice);
          addBox(eGroup, geometries, 5.1, 0.24, 0.24, bayX, stH + 5.2, bd * 0.5 + 0.3, mats.redLacquerLion);
          addBox(eGroup, geometries, 5.1, 1.45, 0.24, bayX, stH + 0.725, bd * 0.5 + 0.32, mats.redLacquerLion);
          for (const mx of [-2.4, -0.8, 0.8, 2.4]) {
            addBox(eGroup, geometries, 0.14, 5.2, 0.26, bayX + mx, stH + 2.6, bd * 0.5 + 0.32, mats.redLacquerLion);
          }
          // Outer bay carved lattice window panel
          const obX = side * 12.5;
          addBox(eGroup, geometries, 4.5, 4.8, 0.18, obX, stH + 2.75, bd * 0.5 + 0.28, mats.dizangClerestoryLattice);
          addBox(eGroup, geometries, 4.7, 1.45, 0.24, obX, stH + 0.725, bd * 0.5 + 0.32, mats.redLacquerLion);
          for (const mx of [-2.2, 0, 2.2]) {
            addBox(eGroup, geometries, 0.14, 4.8, 0.26, obX + mx, stH + 2.75, bd * 0.5 + 0.32, mats.redLacquerLion);
          }
        }
        // Center open transom lattice right above open doorway (`大文殊殿` reference photo!)
        addBox(eGroup, geometries, doorW, 1.42, 0.16, 0, stH + doorH - 0.1, bd * 0.5 + 0.28, mats.dizangClerestoryLattice);
        addBox(eGroup, geometries, doorW + 0.28, 0.2, 0.24, 0, stH + doorH - 0.82, bd * 0.5 + 0.32, mats.redLacquerLion);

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
          // Dark-redwood outer door stiles & hanging red silk palace lanterns under veranda eaves
          for (const lx of [3.2, 9.6, 15.6]) {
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
          const frontCols = [-18.4, -12.6, -7.2, -2.9, 2.9, 7.2, 12.6, 18.4];
          for (const px of frontCols) {
            addBox(eGroup, geometries, 0.76, 0.34, 0.76, px, stH + 0.17, side * colOutZ, mats.stairTread);
            addBox(eGroup, geometries, 0.52, wallH - 0.5, 0.52, px, stH + 0.34 + (wallH - 0.5) * 0.5, side * colOutZ, mats.guanyinCreamFloor, true, true);
            addBox(eGroup, geometries, 0.62, 0.22, 0.62, px, stH + wallH - 0.18, side * colOutZ, mats.cinnabarWood);
          }
          for (const pz of [-4.2, 0, 4.2]) {
            addBox(eGroup, geometries, 0.76, 0.34, 0.76, side * colOutX, stH + 0.17, pz, mats.stairTread);
            addBox(eGroup, geometries, 0.52, wallH - 0.5, 0.52, side * colOutX, stH + 0.34 + (wallH - 0.5) * 0.5, pz, mats.guanyinCreamFloor, true, true);
          }
          // Small potted green bonsai planters along front terrace matching photo
          for (const bx of [5.1, 10.6, 15.8]) {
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
        const balW = bw * 0.88;
        const balD = bd * 0.86;
        const floor2Y = skirtTopY + 0.48;
        const floor2H = 4.25;
        addBox(eGroup, geometries, bw * 0.82, floor2Y - skirtTopY + 0.34, bd * 0.8, 0, (skirtTopY + floor2Y) * 0.5 - 0.1, 0, mats.cinnabarWood, true, true, occluders);
        buildCantileveredBalconyDeck(eGroup, geometries, balW + 0.7, balD + 0.7, floor2Y, mats, {
          railH: 1.05,
          railMat: mats.cinnabarWood,
          bracketScale: 0.78,
          disposeFns: extraDisposeFns,
        });

        // 4) Recessed vermilion-red wooden 2nd-floor pavilion w/ tall shutters, pale-gold clerestory transom & polychrome frieze
        const uW = bw * 0.78;
        const uD = bd * 0.74;
        addBox(eGroup, geometries, uW, floor2H, uD, 0, floor2Y + floor2H * 0.5, 0, mats.cinnabarWood, true, true, occluders);
        addEntasisPeristyle(eGroup, geometries, uW + 0.44, uD + 0.44, floor2H, floor2Y, mats, 0.24);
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
          for (const wx of [-uW * 0.34, -uW * 0.14, uW * 0.14, uW * 0.34]) {
            addFramedLatticeWindow(eGroup, geometries, 3.2, 2.35, 0.26, wx, floor2Y + 1.85, side * (uD * 0.5 + 0.08), "Z", mats, 4, 4);
          }
          for (const wz of [-uD * 0.28, uD * 0.28]) {
            addFramedLatticeWindow(eGroup, geometries, 2.6, 2.35, 0.26, side * (uW * 0.5 + 0.08), floor2Y + 1.85, wz, "X", mats, 3, 4);
          }
        }
        // Royal-blue & gold horizontal plaque (`閣 經 藏`) + flanking royal-blue & gold vertical couplets on 2nd-floor front!
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 5.2, 1.48, 0, floor2Y + 2.68, uD * 0.5 + 0.42, 0, mats, 0.08);
        addPillarCouplets(eGroup, geometries, "#19", 3.15, floor2Y + 1.18, 2.08, uD * 0.5 + 0.46, mats);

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
      if (entity.id === "#08") {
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
        // #18 法堂: wide 3-bay projecting front lecture portico (`抱厦`) seated strictly OUTSIDE south wall & BELOW lower eave
        const pW = 13.4;
        const pD = 1.65;
        const pOverhang = 0.34;
        const pColH = wallH * 0.78;
        const pBeamY = stH + pColH - 0.14;
        const pColGeo = createEntasisColumnGeometry(0.3, pColH, 0.9, 10);
        geometries.push(pColGeo);
        for (const px of [-6.0, -2.55, 2.55, 6.0]) {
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
        addCalligraphyPlaque(eGroup, geometries, deitySpec.plaque, 4.2, 0.88, 0, stH + 5.75, bd * 0.5 + 2.3, 0, mats);
        addPillarCouplets(eGroup, geometries, "#18", 2.55, stH + 0.95, 4.2, bd * 0.5 + 2.32, mats);
      } else if (entity.id === "#07") {
        // #07 伽蓝殿: bold cinnabar martial portal tie-beam flanking the entrance bay
        for (const sx of [-2.85, 2.85]) {
          addBox(eGroup, geometries, 0.42, wallH - 0.1, 0.42, sx, stH + wallH * 0.5, bd * 0.5 + 0.85, mats.cinnabarWood);
        }
        addBox(eGroup, geometries, 6.5, 0.48, 0.46, 0, stH + wallH - 0.42, bd * 0.5 + 0.85, mats.gildedBronze);
        addPillarCouplets(eGroup, geometries, "#07", 2.85, stH + 0.85, 3.05, bd * 0.5 + 1.12, mats);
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
      addCalligraphyPlaque(eGroup, geometries, "莲池水榭", 2.8, 0.68, 0, stH23 + wallH23 - 0.65, bd23 * 0.42 + 0.34, 0, mats);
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
    });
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
