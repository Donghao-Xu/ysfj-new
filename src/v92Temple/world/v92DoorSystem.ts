import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox } from "./v92WorldTypes";

export interface V92DoorSpec {
  id: string;
  buildingId: string;
  label: string;
  /** World-space doorway center at sill (bottom of door) */
  worldCenter: [number, number, number];
  /** Building local rotation around Y (degrees), where +Z is doorway outward face */
  rotYDeg: number;
  widthM: number;
  heightM: number;
  thicknessM?: number;
  initialOpen?: boolean;
  /** Swing inward into building (-1) or outward (+1). Default inward (-1). */
  swingDir?: 1 | -1;
  /** Bi-fold accordion 4-leaf door (folds compactly back against inner wall pier when open). */
  bifold?: boolean;
  /** Architectural hierarchy door style: grand studded, traditional framed lattice (`隔扇门`), crimson palace lattice (`红漆格扇门`), or lighter wood panel. */
  style?: "grand" | "lattice" | "palace-lattice" | "panel";
}

export interface V92DoorState {
  spec: V92DoorSpec;
  isOpen: boolean;
  /** 0 = closed, 1 = fully swung open */
  openAmount: number;
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  leftFoldPivot?: THREE.Group;
  rightFoldPivot?: THREE.Group;
  leftCollider: V92CollisionBox;
  rightCollider: V92CollisionBox;
  /** World-space doorway normal (+Z rotated by rotYDeg) */
  normalX: number;
  normalZ: number;
}

export interface V92NearbyDoor {
  door: V92DoorState;
  distanceM: number;
}

export interface V92DoorSystem {
  group: THREE.Group;
  doors: V92DoorState[];
  colliders: V92CollisionBox[];
  findNearest: (x: number, y: number, z: number, maxDistM?: number) => V92NearbyDoor | null;
  toggleDoor: (doorId: string) => { ok: boolean; isOpen: boolean; label: string };
  setDoorOpen: (doorId: string, open: boolean) => boolean;
  openAll: (open: boolean) => void;
  update: (dt: number) => void;
  isAnimating: () => boolean;
  dispose: () => void;
}

const MAX_SWING_RAD = THREE.MathUtils.degToRad(86);

function computeLeafCollider(
  out: V92CollisionBox,
  hingeX: number,
  hingeZ: number,
  baseY: number,
  heightM: number,
  leafW: number,
  leafThick: number,
  worldAngleRad: number,
) {
  // Leaf extends along local +X from 0..leafW in hinge space, thickness along local Z
  const c = Math.cos(worldAngleRad);
  const s = Math.sin(worldAngleRad);
  const ht = leafThick * 0.5 + 0.02;
  const corners: Array<[number, number]> = [
    [0, -ht],
    [leafW, -ht],
    [0, ht],
    [leafW, ht],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of corners) {
    const wx = hingeX + lx * c + lz * s;
    const wz = hingeZ - lx * s + lz * c;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  out.minX = minX;
  out.maxX = maxX;
  out.minZ = minZ;
  out.maxZ = maxZ;
  out.minY = baseY;
  out.maxY = baseY + heightM;
}

/**
 * Syncs both hinged leaf pivots AND their live collision boxes for exact door physics:
 * - Closed (openAmount = 0): solid colliders span the entire doorway opening.
 * - Open   (openAmount = 1): normal doors swing 86° flush against inner jambs;
 *   bi-fold grand hall doors fold compactly flush against the interior wall piers,
 *   leaving the full clear width & panoramic nave sightline completely unobstructed.
 */
function applyDoorTransform(door: V92DoorState) {
  const { spec, openAmount, leftPivot, rightPivot, leftFoldPivot, rightFoldPivot, leftCollider, rightCollider } = door;
  const rad = THREE.MathUtils.degToRad(spec.rotYDeg);
  const leafW = spec.widthM * 0.5 - 0.015;
  const thick = spec.thicknessM ?? 0.1;
  const swingDir = spec.swingDir ?? -1; // default: swing inward into room (-Z local)

  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const [cx, cy, cz] = spec.worldCenter;
  const halfW = spec.widthM * 0.5;
  const leftHingeX = cx - halfW * c;
  const leftHingeZ = cz + halfW * s;
  const rightHingeX = cx + halfW * c;
  const rightHingeZ = cz - halfW * s;

  if (spec.bifold && leftFoldPivot && rightFoldPivot) {
    // Bi-fold 4-leaf `隔扇大门`:
    // Closed (0): flat across full opening at angle 0 / PI.
    // Open   (1): outer panel swings 168° back against interior masonry pier; inner panel folds back -168° beside it.
    const panelW = leafW * 0.5;
    const outerSwing = openAmount * THREE.MathUtils.degToRad(168);
    const innerSwing = openAmount * THREE.MathUtils.degToRad(168);

    const leftOuterAngle = swingDir < 0 ? outerSwing : -outerSwing;
    const rightOuterAngle = swingDir < 0 ? Math.PI - outerSwing : Math.PI + outerSwing;
    leftPivot.rotation.y = leftOuterAngle;
    rightPivot.rotation.y = rightOuterAngle;
    leftFoldPivot.rotation.y = swingDir < 0 ? -innerSwing : innerSwing;
    rightFoldPivot.rotation.y = swingDir < 0 ? innerSwing : -innerSwing;

    // Bounding box covering BOTH outer & inner folded panels accurately
    const computeBifoldBox = (
      out: V92CollisionBox,
      hx: number,
      hz: number,
      outerAng: number,
      relInnerAng: number,
    ) => {
      const oc = Math.cos(outerAng), os = Math.sin(outerAng);
      const midX = hx + panelW * oc;
      const midZ = hz - panelW * os;
      const ic = Math.cos(outerAng + relInnerAng), is = Math.sin(outerAng + relInnerAng);
      const tipX = midX + panelW * ic;
      const tipZ = midZ - panelW * is;
      const pad = thick * 0.5 + 0.08;
      out.minX = Math.min(hx, midX, tipX) - pad;
      out.maxX = Math.max(hx, midX, tipX) + pad;
      out.minZ = Math.min(hz, midZ, tipZ) - pad;
      out.maxZ = Math.max(hz, midZ, tipZ) + pad;
      out.minY = cy;
      out.maxY = cy + spec.heightM;
    };
    computeBifoldBox(leftCollider, leftHingeX, leftHingeZ, rad + leftOuterAngle, leftFoldPivot.rotation.y);
    computeBifoldBox(rightCollider, rightHingeX, rightHingeZ, rad + rightOuterAngle, rightFoldPivot.rotation.y);
    return;
  }

  const swing = openAmount * MAX_SWING_RAD;
  const leftLocalAngle = swingDir < 0 ? swing : -swing;
  const rightLocalAngle = swingDir < 0 ? Math.PI - swing : Math.PI + swing;

  leftPivot.rotation.y = leftLocalAngle;
  rightPivot.rotation.y = rightLocalAngle;

  computeLeafCollider(
    leftCollider,
    leftHingeX,
    leftHingeZ,
    cy,
    spec.heightM,
    leafW,
    thick,
    rad + leftLocalAngle,
  );
  computeLeafCollider(
    rightCollider,
    rightHingeX,
    rightHingeZ,
    cy,
    spec.heightM,
    leafW,
    thick,
    rad + rightLocalAngle,
  );
}

/**
 * Builds an authentic double-leaf Chinese temple hinged door system with gilt studs,
 * bronze ring knockers, outer-edge hinges, smooth spring motion, and live collider sync.
 */
export function createV92DoorSystem(
  specs: V92DoorSpec[],
  mats: V92MaterialLibrary,
): V92DoorSystem {
  const group = new THREE.Group();
  group.name = "V92_Interactive_Doors";

  const geometries: THREE.BufferGeometry[] = [];
  const doors: V92DoorState[] = [];
  const colliders: V92CollisionBox[] = [];

  const studGeo = new THREE.SphereGeometry(0.042, 6, 4);
  const ringGeo = new THREE.TorusGeometry(0.095, 0.016, 5, 10);
  const plateGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.026, 10);
  plateGeo.rotateX(Math.PI / 2);
  geometries.push(studGeo, ringGeo, plateGeo);

  const pushBakedGeo = (
    target: THREE.BufferGeometry[],
    src: THREE.BufferGeometry,
    tx: number,
    ty: number,
    tz: number,
  ) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.translate(tx, ty, tz);
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== "position" && key !== "normal" && key !== "uv") g.deleteAttribute(key);
    }
    target.push(g);
  };

  for (const spec of specs) {
    const rad = THREE.MathUtils.degToRad(spec.rotYDeg);
    const doorRoot = new THREE.Group();
    doorRoot.name = `DOOR_${spec.id}`;
    doorRoot.position.set(...spec.worldCenter);
    doorRoot.rotation.y = rad;

    const style: "grand" | "lattice" | "palace-lattice" | "panel" =
      spec.style ?? (spec.widthM >= 4.2 ? "grand" : spec.widthM >= 2.3 ? "lattice" : "panel");
    const fullLeafW = Math.max(0.45, spec.widthM * 0.5 - 0.015);
    const leafW = spec.bifold ? fullLeafW * 0.5 : fullLeafW;
    const leafH = Math.max(1.8, spec.heightM - 0.04);
    const thick = spec.thicknessM ?? (style === "grand" ? 0.16 : style === "palace-lattice" ? 0.1 : style === "lattice" ? 0.08 : 0.065);

    // Distinct door silhouette & craftsmanship per architectural rank:
    // - "grand": monumental thick cinnabar doors with heavy dark trim, brass ring knockers & gilt stud rows
    // - "palace-lattice": tall crimson-lacquered temple `隔扇门` matching #03 reference photo (crimson stiles/rails/grid + dark recess + recessed lower wainscot)
    // - "lattice": refined traditional Han-Buddhist `隔扇门` (lower solid carved wainscot + upper warm translucent lattice mullion grid)
    // - "panel": lighter domestic timber framed paneled door for meditation cottages & utility halls
    const panelParts: THREE.BufferGeometry[] = [];
    const trimParts: THREE.BufferGeometry[] = [];
    const latticeParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];

    const trimGeoH = new THREE.BoxGeometry(leafW, style === "grand" ? 0.14 : style === "palace-lattice" ? 0.11 : 0.08, thick + 0.04);
    trimGeoH.translate(leafW * 0.5, 0, 0);
    const trimGeoV = new THREE.BoxGeometry(style === "grand" ? 0.11 : style === "palace-lattice" ? 0.095 : 0.07, leafH, thick + 0.04);
    trimGeoV.translate(0, leafH * 0.5, 0);

    pushBakedGeo(trimParts, trimGeoH, 0, style === "palace-lattice" ? 0.055 : 0.07, 0);
    pushBakedGeo(trimParts, trimGeoH, 0, leafH - (style === "palace-lattice" ? 0.055 : 0.07), 0);
    pushBakedGeo(trimParts, trimGeoV, leafW - 0.05, 0, 0);
    pushBakedGeo(trimParts, trimGeoV, 0.05, 0, 0);

    if (style === "grand") {
      const solidGeo = new THREE.BoxGeometry(leafW, leafH, thick);
      solidGeo.translate(leafW * 0.5, leafH * 0.5, 0);
      pushBakedGeo(panelParts, solidGeo, 0, 0, 0);
      solidGeo.dispose();
      pushBakedGeo(trimParts, trimGeoH, 0, leafH * 0.42, 0);
      // Traditional gilded corner & hinge straps reinforcing thick temple doors
      const strapGeo = new THREE.BoxGeometry(Math.min(0.42, leafW * 0.28), 0.12, thick + 0.05);
      for (const sy of [0.22, leafH * 0.42, leafH - 0.22]) {
        pushBakedGeo(goldParts, strapGeo, Math.min(0.21, leafW * 0.14), sy, 0);
      }
      strapGeo.dispose();

      const knockerX = Math.max(0.24, leafW - 0.28);
      const knockerY = Math.min(1.56, leafH * 0.42);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, knockerX, knockerY, side * (thick * 0.5 + 0.016));
        pushBakedGeo(goldParts, ringGeo, knockerX, knockerY - 0.065, side * (thick * 0.5 + 0.032));
      }
      const cols = Math.min(5, Math.max(3, Math.floor(leafW / 0.34)));
      const rows = Math.min(7, Math.max(5, Math.floor((leafH - 0.9) / 0.44)));
      for (let r = 0; r < rows; r++) {
        const sy = 0.65 + (r / Math.max(1, rows - 1)) * (leafH - 1.15);
        for (let c = 0; c < cols; c++) {
          const sx = 0.2 + (c / Math.max(1, cols - 1)) * (leafW - 0.4);
          pushBakedGeo(goldParts, studGeo, sx, sy, thick * 0.5 + 0.02);
          pushBakedGeo(goldParts, studGeo, sx, sy, -(thick * 0.5 + 0.02));
        }
      }
    } else if (style === "palace-lattice") {
      // Authentic crimson `红漆格扇门` matching #03 大雄宝殿 reference photo:
      // Lower solid crimson wainscot panel (`裙板`) with raised double molding rectangle (0..31% height)
      const wainscotH = leafH * 0.31;
      const wainscotGeo = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.1), wainscotH, thick * 0.88);
      wainscotGeo.translate(leafW * 0.5, wainscotH * 0.5 + 0.03, 0);
      pushBakedGeo(panelParts, wainscotGeo, 0, 0, 0);
      wainscotGeo.dispose();
      // Decorative inset molding bars inside lower wainscot panel
      const insetW = Math.max(0.16, leafW - 0.34);
      const insetH = Math.max(0.28, wainscotH - 0.36);
      const insetTop = wainscotH * 0.5 + 0.03 + insetH * 0.5;
      const insetBot = wainscotH * 0.5 + 0.03 - insetH * 0.5;
      const mBarH = new THREE.BoxGeometry(insetW, 0.045, thick + 0.055);
      const mBarV = new THREE.BoxGeometry(0.045, insetH, thick + 0.055);
      pushBakedGeo(trimParts, mBarH, leafW * 0.5, insetTop, 0);
      pushBakedGeo(trimParts, mBarH, leafW * 0.5, insetBot, 0);
      pushBakedGeo(trimParts, mBarV, leafW * 0.5 - insetW * 0.5, wainscotH * 0.5 + 0.03, 0);
      pushBakedGeo(trimParts, mBarV, leafW * 0.5 + insetW * 0.5, wainscotH * 0.5 + 0.03, 0);
      mBarH.dispose();
      mBarV.dispose();

      // Narrow waist band (`绦环板`) between wainscot and upper lattice grille
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.04, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.24, 0);
      const waistFill = new THREE.BoxGeometry(Math.max(0.2, leafW - 0.12), 0.18, thick * 0.8);
      waistFill.translate(leafW * 0.5, wainscotH + 0.14, 0);
      pushBakedGeo(panelParts, waistFill, 0, 0, 0);
      waistFill.dispose();

      // Upper 64% fine dense crimson square lattice grid (`格心`) backed by shadowy dark interior recess
      const winBottom = wainscotH + 0.28;
      const winH = Math.max(0.8, leafH - winBottom - 0.1);
      const winW = Math.max(0.28, leafW - 0.16);
      const recessGeo = new THREE.BoxGeometry(winW, winH, thick * 0.36);
      recessGeo.translate(leafW * 0.5, winBottom + winH * 0.5, 0);
      pushBakedGeo(latticeParts, recessGeo, 0, 0, 0);
      recessGeo.dispose();

      const vBarGeo = new THREE.BoxGeometry(0.034, winH, thick * 0.96);
      vBarGeo.translate(0, winBottom + winH * 0.5, 0);
      const hBarGeo = new THREE.BoxGeometry(winW, 0.034, thick * 0.96);
      hBarGeo.translate(leafW * 0.5, 0, 0);
      const vCols = Math.max(4, Math.round(winW / 0.18));
      for (let i = 1; i < vCols; i++) {
        pushBakedGeo(trimParts, vBarGeo, 0.08 + (i / vCols) * winW, 0, 0);
      }
      const hRows = Math.max(8, Math.round(winH / 0.22));
      for (let j = 1; j < hRows; j++) {
        pushBakedGeo(trimParts, hBarGeo, 0, winBottom + (j / hRows) * winH, 0);
      }
      vBarGeo.dispose();
      hBarGeo.dispose();

      // Slim brass vertical pull rings on inner stile edge
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = wainscotH + 0.14;
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.012));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.045, side * (thick * 0.5 + 0.024));
      }
    } else if (style === "lattice") {
      // Lower solid lacquered wainscot (`裙板`) up to 38% height + recessed decorative rail
      const wainscotH = leafH * 0.38;
      const wainscotGeo = new THREE.BoxGeometry(leafW - 0.06, wainscotH, thick * 0.86);
      wainscotGeo.translate(leafW * 0.5, wainscotH * 0.5, 0);
      pushBakedGeo(panelParts, wainscotGeo, 0, 0, 0);
      wainscotGeo.dispose();

      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH, 0);
      pushBakedGeo(trimParts, trimGeoH, 0, wainscotH + 0.18, 0); // waist band (`绦环板`)

      // Upper traditional lattice window glazing (`格心窗棂`)
      const winBottom = wainscotH + 0.22;
      const winH = Math.max(0.45, leafH - winBottom - 0.09);
      const winW = Math.max(0.24, leafW - 0.14);
      const glassGeo = new THREE.BoxGeometry(winW, winH, thick * 0.42);
      glassGeo.translate(leafW * 0.5, winBottom + winH * 0.5, 0);
      pushBakedGeo(latticeParts, glassGeo, 0, 0, 0);
      glassGeo.dispose();

      // Delicate vertical & horizontal timber mullions framing the upper lattice
      const vBarGeo = new THREE.BoxGeometry(0.032, winH, thick * 0.9);
      vBarGeo.translate(0, winBottom + winH * 0.5, 0);
      const hBarGeo = new THREE.BoxGeometry(winW, 0.032, thick * 0.9);
      hBarGeo.translate(leafW * 0.5, 0, 0);
      const vCols = Math.max(2, Math.round(winW / 0.28));
      for (let i = 1; i < vCols; i++) {
        pushBakedGeo(trimParts, vBarGeo, 0.07 + (i / vCols) * winW, 0, 0);
      }
      const hRows = Math.max(3, Math.round(winH / 0.34));
      for (let j = 1; j < hRows; j++) {
        pushBakedGeo(trimParts, hBarGeo, 0, winBottom + (j / hRows) * winH, 0);
      }
      vBarGeo.dispose();
      hBarGeo.dispose();

      // Slender brass ring pull handle on stile
      const pullX = Math.max(0.16, leafW - 0.15);
      const pullY = Math.min(1.25, wainscotH + 0.09);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.012));
        pushBakedGeo(goldParts, ringGeo, pullX, pullY - 0.04, side * (thick * 0.5 + 0.02));
      }
    } else {
      // Lightweight domestic framed panel door (slender warm wood panel + center rail + small brass pull)
      const pGeo = new THREE.BoxGeometry(leafW - 0.06, leafH - 0.06, thick * 0.78);
      pGeo.translate(leafW * 0.5, leafH * 0.5, 0);
      pushBakedGeo(panelParts, pGeo, 0, 0, 0);
      pGeo.dispose();
      pushBakedGeo(trimParts, trimGeoH, 0, leafH * 0.45, 0);
      const pullX = Math.max(0.14, leafW - 0.14);
      const pullY = Math.min(1.18, leafH * 0.45);
      for (const side of [-1, 1] as const) {
        pushBakedGeo(goldParts, plateGeo, pullX, pullY, side * (thick * 0.5 + 0.01));
      }
    }
    trimGeoH.dispose();
    trimGeoV.dispose();

    const mergedPanelGeo = mergeGeometries(panelParts, false)!;
    const mergedTrimGeo = mergeGeometries(trimParts, false)!;
    const mergedGoldGeo = mergeGeometries(goldParts, false)!;
    const mergedLatticeGeo = latticeParts.length > 0 ? mergeGeometries(latticeParts, false)! : null;
    panelParts.forEach((g) => g.dispose());
    trimParts.forEach((g) => g.dispose());
    goldParts.forEach((g) => g.dispose());
    latticeParts.forEach((g) => g.dispose());
    geometries.push(mergedPanelGeo, mergedTrimGeo, mergedGoldGeo);
    if (mergedLatticeGeo) geometries.push(mergedLatticeGeo);

    const panelMat = style === "panel" ? mats.plasterWarm : mats.cinnabarWood;
    const trimMat = style === "palace-lattice" ? mats.cinnabarWood : mats.darkTimber;
    const latticeMat = style === "palace-lattice" ? mats.darkRecess : mats.latticeWindow;
    const populateLeaf = (pivot: THREE.Group) => {
      const panel = new THREE.Mesh(mergedPanelGeo, panelMat);
      panel.castShadow = true;
      panel.receiveShadow = true;
      const trim = new THREE.Mesh(mergedTrimGeo, trimMat);
      trim.receiveShadow = true;
      const hardware = new THREE.Mesh(mergedGoldGeo, mats.gildedBronze);
      pivot.add(panel, trim, hardware);
      if (mergedLatticeGeo) {
        const lattice = new THREE.Mesh(mergedLatticeGeo, latticeMat);
        pivot.add(lattice);
      }
    };

    const leftPivot = new THREE.Group();
    leftPivot.name = `DOOR_L_${spec.id}`;
    leftPivot.position.set(-spec.widthM * 0.5, 0, 0);
    populateLeaf(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.name = `DOOR_R_${spec.id}`;
    rightPivot.position.set(spec.widthM * 0.5, 0, 0);
    populateLeaf(rightPivot);

    let leftFoldPivot: THREE.Group | undefined;
    let rightFoldPivot: THREE.Group | undefined;
    if (spec.bifold) {
      leftFoldPivot = new THREE.Group();
      leftFoldPivot.name = `DOOR_LF_${spec.id}`;
      leftFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(leftFoldPivot);
      leftPivot.add(leftFoldPivot);

      rightFoldPivot = new THREE.Group();
      rightFoldPivot.name = `DOOR_RF_${spec.id}`;
      rightFoldPivot.position.set(leafW, 0, 0);
      populateLeaf(rightFoldPivot);
      rightPivot.add(rightFoldPivot);
    }

    doorRoot.add(leftPivot, rightPivot);
    group.add(doorRoot);

    const sweepPad = spec.bifold ? spec.widthM * 0.78 + 0.35 : spec.widthM * 0.55 + 0.25;
    const sweepBounds = {
      minX: spec.worldCenter[0] - sweepPad,
      maxX: spec.worldCenter[0] + sweepPad,
      minZ: spec.worldCenter[2] - sweepPad,
      maxZ: spec.worldCenter[2] + sweepPad,
    };
    const leftCollider: V92CollisionBox = {
      id: `COL_DOOR_L_${spec.id}`,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      minY: spec.worldCenter[1],
      maxY: spec.worldCenter[1] + spec.heightM,
      kind: "door",
      sweepBounds,
    };
    const rightCollider: V92CollisionBox = {
      id: `COL_DOOR_R_${spec.id}`,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      minY: spec.worldCenter[1],
      maxY: spec.worldCenter[1] + spec.heightM,
      kind: "door",
      sweepBounds,
    };
    colliders.push(leftCollider, rightCollider);

    const initOpen = Boolean(spec.initialOpen);
    const state: V92DoorState = {
      spec,
      isOpen: initOpen,
      openAmount: initOpen ? 1 : 0,
      leftPivot,
      rightPivot,
      leftFoldPivot,
      rightFoldPivot,
      leftCollider,
      rightCollider,
      normalX: Math.sin(rad),
      normalZ: Math.cos(rad),
    };
    applyDoorTransform(state);
    doors.push(state);
  }

  const byId = new Map<string, V92DoorState>();
  doors.forEach((d) => byId.set(d.spec.id, d));
  let animating = false;

  const findNearest = (
    x: number,
    y: number,
    z: number,
    maxDistM = 4.6,
  ): V92NearbyDoor | null => {
    let bestDoor: V92DoorState | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const wc = d.spec.worldCenter;
      const dy = y - wc[1];
      if (dy < -2.4 || dy > 2.4) continue;
      const dx = x - wc[0];
      const dz = z - wc[2];
      const reach = Math.max(maxDistM, d.spec.widthM * 0.72 + 2.0);
      const distSq = dx * dx + dz * dz;
      if (distSq <= reach * reach && distSq < bestDistSq) {
        bestDistSq = distSq;
        bestDoor = d;
      }
    }
    return bestDoor ? { door: bestDoor, distanceM: Math.sqrt(bestDistSq) } : null;
  };

  const toggleDoor = (doorId: string) => {
    const d = byId.get(doorId);
    if (!d) return { ok: false, isOpen: false, label: "" };
    d.isOpen = !d.isOpen;
    animating = true;
    return { ok: true, isOpen: d.isOpen, label: d.spec.label };
  };

  const setDoorOpen = (doorId: string, open: boolean) => {
    const d = byId.get(doorId);
    if (!d) return false;
    d.isOpen = open;
    animating = true;
    return true;
  };

  const openAll = (open: boolean) => {
    for (const d of doors) {
      d.isOpen = open;
      d.openAmount = open ? 1 : 0;
      applyDoorTransform(d);
    }
    animating = false;
  };

  const update = (dt: number) => {
    if (!animating) return;
    const step = Math.min(1, Math.max(0.01, dt * 3.8));
    let anyMoving = false;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const target = d.isOpen ? 1 : 0;
      const diff = target - d.openAmount;
      if (Math.abs(diff) > 0.001) {
        d.openAmount += diff * step;
        if (Math.abs(target - d.openAmount) < 0.008) {
          d.openAmount = target;
        } else {
          anyMoving = true;
        }
        applyDoorTransform(d);
      }
    }
    animating = anyMoving;
  };

  return {
    group,
    doors,
    colliders,
    findNearest,
    toggleDoor,
    setDoorOpen,
    openAll,
    update,
    isAnimating: () => animating,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
