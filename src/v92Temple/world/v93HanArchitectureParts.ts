import * as THREE from "three";
import {
  buildDougongSystem,
  createWangzhuNewelPostGeometry,
  type DougongPlacement,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import type { V92MaterialLibrary } from "./v92Materials";

function addPartBox(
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
  const g = new THREE.BoxGeometry(w, h, d);
  geometries.push(g);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  if (occluders) occluders.push(m);
  return m;
}

/**
 * Molded 3-tier Han-Buddhist Sumeru terrace plinth (`须弥座`):
 * 1. Flared granite base course (`圭脚 / 下坊`)
 * 2. Recessed dark-stone waist panel (`束腰`) with rhythmic carved vertical divider piers (`间柱`)
 * 3. Overhanging beveled marble top coping lip (`上坊 / 压面石`)
 *
 * Replaces plain rectangular platform boxes with authentic temple foundation profiles.
 */
export function buildXumizuoTrimAroundStylobate(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  stW: number,
  stD: number,
  stH: number,
  mats: V92MaterialLibrary,
  opts?: {
    zOffset?: number;
    skipSouthRange?: [number, number]; // [minX, maxX] slot kept open for recessed stair
    skipNorthRange?: [number, number];
  },
) {
  if (stH < 0.45) return;
  const zOff = opts?.zOffset ?? 0;
  const baseH = Math.min(0.28, stH * 0.24);
  const lipH = Math.min(0.24, stH * 0.2);
  const waistH = Math.max(0.18, stH - baseH - lipH);
  const waistY = baseH + waistH * 0.5;
  const trimD = 0.22;
  const footOut = 0.24;
  const lipOut = 0.16;

  // Build straight run helper splitting around an optional recessed stair slot
  const addSegmentedRunZ = (
    z: number,
    zSign: 1 | -1,
    skip?: [number, number],
  ) => {
    const segs: Array<[number, number]> = skip
      ? [
          [-stW * 0.5, skip[0]],
          [skip[1], stW * 0.5],
        ]
      : [[-stW * 0.5, stW * 0.5]];
    for (const [x0, x1] of segs) {
      const len = x1 - x0;
      if (len < 0.5) continue;
      const cx = (x0 + x1) * 0.5;
      addPartBox(parent, geometries, len + footOut * 2, baseH, trimD + footOut, cx, baseH * 0.5, z + zSign * (footOut * 0.42), mats.graniteFlagstone);
      addPartBox(parent, geometries, len, waistH, 0.08, cx, waistY, z + zSign * 0.02, mats.stoneRailing);
      addPartBox(parent, geometries, len + lipOut * 2, lipH, trimD + lipOut, cx, stH - lipH * 0.5, z + zSign * (lipOut * 0.4), mats.whiteMarble);
      // Rhythmic carved divider piers (`间柱`) inside the recessed Sumeru waist
      const piers = Math.max(2, Math.round(len / 3.4));
      const pGeo = new THREE.BoxGeometry(0.18, waistH + 0.02, 0.16);
      geometries.push(pGeo);
      const pInst = new THREE.InstancedMesh(pGeo, mats.whiteMarble, piers + 1);
      const dummy = new THREE.Object3D();
      for (let i = 0; i <= piers; i++) {
        const px = THREE.MathUtils.lerp(x0 + 0.25, x1 - 0.25, i / piers);
        dummy.position.set(px, waistY, z + zSign * 0.07);
        dummy.updateMatrix();
        pInst.setMatrixAt(i, dummy.matrix);
      }
      pInst.instanceMatrix.needsUpdate = true;
      pInst.computeBoundingSphere();
      parent.add(pInst);
    }
  };

  addSegmentedRunZ(zOff + stD * 0.5, 1, opts?.skipSouthRange);
  addSegmentedRunZ(zOff - stD * 0.5, -1, opts?.skipNorthRange);

  // West & East molded sides
  for (const xSign of [-1, 1] as const) {
    const x = xSign * stW * 0.5;
    addPartBox(parent, geometries, trimD + footOut, baseH, stD + footOut * 2, x + xSign * (footOut * 0.42), baseH * 0.5, zOff, mats.graniteFlagstone);
    addPartBox(parent, geometries, 0.08, waistH, stD, x + xSign * 0.02, waistY, zOff, mats.stoneRailing);
    addPartBox(parent, geometries, trimD + lipOut, lipH, stD + lipOut * 2, x + xSign * (lipOut * 0.4), stH - lipH * 0.5, zOff, mats.whiteMarble);
    const piers = Math.max(2, Math.round(stD / 3.6));
    const pGeo = new THREE.BoxGeometry(0.16, waistH + 0.02, 0.18);
    geometries.push(pGeo);
    const pInst = new THREE.InstancedMesh(pGeo, mats.whiteMarble, piers + 1);
    const dummy = new THREE.Object3D();
    for (let i = 0; i <= piers; i++) {
      const pz = zOff + THREE.MathUtils.lerp(-stD * 0.48, stD * 0.48, i / piers);
      dummy.position.set(x + xSign * 0.07, waistY, pz);
      dummy.updateMatrix();
      pInst.setMatrixAt(i, dummy.matrix);
    }
    pInst.instanceMatrix.needsUpdate = true;
    pInst.computeBoundingSphere();
    parent.add(pInst);
  }
}

/**
 * Adds a sculpted white-marble `望柱栏板` balustrade run with carved panel bays,
 * recessed base curb (`地栿`), molded handrail coping (`寻杖`), and lotus-capped newel posts.
 */
export function buildCarvedStoneBalustradeRun(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  baseY: number,
  mats: V92MaterialLibrary,
  height = 1.08,
  postSpacing = 2.8,
) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.8) return;
  const rotY = -Math.atan2(dz, dx);
  const grp = new THREE.Group();
  grp.position.set((x0 + x1) * 0.5, baseY, (z0 + z1) * 0.5);
  grp.rotation.y = rotY;
  parent.add(grp);

  // Molded lower curb (`地栿`) + recessed solid stone panel (`栏板`) + beveled top coping (`寻杖`)
  addPartBox(grp, geometries, len, 0.16, 0.3, 0, 0.08, 0, mats.graniteFlagstone);
  addPartBox(grp, geometries, len - 0.16, height - 0.34, 0.16, 0, 0.16 + (height - 0.34) * 0.5, 0, mats.whiteMarble);
  addPartBox(grp, geometries, len + 0.12, 0.15, 0.34, 0, height - 0.075, 0, mats.stoneRailing);

  const count = Math.max(2, Math.round(len / postSpacing));
  const nwGeo = createWangzhuNewelPostGeometry(0.13, height + 0.24);
  geometries.push(nwGeo);
  for (let i = 0; i <= count; i++) {
    const px = -len * 0.5 + (i / count) * len;
    const nw = new THREE.Mesh(nwGeo, mats.whiteMarble);
    nw.position.set(px, 0, 0);
    grp.add(nw);
    // Decorative recessed border frame inside each marble bay panel
    if (i < count) {
      const bayCX = px + len / count * 0.5;
      const bayW = Math.max(0.3, len / count - 0.65);
      addPartBox(grp, geometries, bayW, 0.09, 0.2, bayCX, height * 0.52, 0, mats.stoneRailing);
    }
  }
}

/**
 * Full 4-SIDED structural `斗拱` + `普拍枋` + `额枋` + `挑檐桁` timber entablature ring!
 * Connects peristyle column capitals continuously around South, North, West, AND East faces
 * (and upper eaves of double-eave halls!) with carved `雀替` knee-brace spandrels!
 */
export function buildFourSidedDougongRing(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  d: number,
  eaveY: number,
  mats: V92MaterialLibrary,
  opts?: {
    zOffset?: number;
    style?: "single-tie" | "double-ang";
    scale?: number;
    stepM?: number;
    includeArchitrave?: boolean;
    includeQueti?: boolean;
    architraveMat?: THREE.Material;
    plateMat?: THREE.Material;
    bracketMat?: THREE.Material;
    quetiMat?: THREE.Material;
    includeGiltTrim?: boolean;
    disposeFns?: Array<() => void>;
  },
) {
  const zOff = opts?.zOffset ?? 0;
  const style = opts?.style ?? "single-tie";
  const scale = opts?.scale ?? 0.9;
  const stepM = Math.max(2.2, opts?.stepM ?? 2.9);

  if (opts?.includeArchitrave !== false) {
    // ONE unified non-overlapping entablature stack:
    //   `额枋` (painted Xuanzi architrave face) -> `普拍枋` (dark-timber plate directly on top) -> `斗拱` -> `挑檐桁`
    const archH = Math.max(0.36, 0.46 * scale);
    const plateH = Math.max(0.11, 0.14 * scale);
    const beamT = Math.max(0.42, 0.54 * scale);
    const eavePurlinOut = Math.max(0.48, 0.64 * scale);
    const archMat = opts?.architraveMat ?? mats.xuanziFrieze;
    const plateCY = eaveY - plateH * 0.5;
    const archCY = eaveY - plateH - archH * 0.5;
    const giltH = 0.08;
    const giltCY = eaveY - plateH - archH - giltH * 0.5;

    const plateMat = opts?.plateMat ?? mats.darkTimber;
    for (const zSign of [-1, 1] as const) {
      const bz = zOff + zSign * (d * 0.5 + 0.08);
      addPartBox(parent, geometries, w + 0.85, archH, beamT, 0, archCY, bz, archMat);
      if (opts?.includeGiltTrim) {
        addPartBox(parent, geometries, w + 0.9, giltH, beamT + 0.06, 0, giltCY, bz, mats.gildedBronze);
      }
      addPartBox(parent, geometries, w + 1.15, plateH, beamT + 0.24, 0, plateCY, bz, plateMat);
      addPartBox(parent, geometries, w + 1.85, 0.22 * scale, 0.24 * scale, 0, eaveY + 0.34 * scale, zOff + zSign * (d * 0.5 + eavePurlinOut), plateMat);
    }
    for (const xSign of [-1, 1] as const) {
      const bx = xSign * (w * 0.5 + 0.08);
      addPartBox(parent, geometries, beamT, archH, d + 0.85, bx, archCY, zOff, archMat);
      if (opts?.includeGiltTrim) {
        addPartBox(parent, geometries, beamT + 0.06, giltH, d + 0.9, bx, giltCY, zOff, mats.gildedBronze);
      }
      addPartBox(parent, geometries, beamT + 0.24, plateH, d + 1.15, bx, plateCY, zOff, plateMat);
      addPartBox(parent, geometries, 0.24 * scale, 0.22 * scale, d + 1.85, xSign * (w * 0.5 + eavePurlinOut), eaveY + 0.34 * scale, zOff, plateMat);
    }
  }

  // Real 4-sided `斗拱` placements including 45° corner brackets (`转角科`)!
  const placements: DougongPlacement[] = [];
  const countX = Math.max(3, Math.floor(w / stepM) + 1);
  for (let i = 0; i < countX; i++) {
    const x = -w * 0.48 + (i / (countX - 1)) * (w * 0.96);
    const isCorner = i === 0 || i === countX - 1;
    placements.push({ position: [x, eaveY, zOff + d * 0.5 + 0.16], yawRad: 0, isCorner });
    placements.push({ position: [x, eaveY, zOff - d * 0.5 - 0.16], yawRad: Math.PI, isCorner });
  }
  const countZ = Math.max(2, Math.floor(d / stepM));
  for (let j = 1; j < countZ; j++) {
    const z = zOff - d * 0.48 + (j / countZ) * (d * 0.96);
    placements.push({ position: [w * 0.5 + 0.16, eaveY, z], yawRad: Math.PI * 0.5, isCorner: false });
    placements.push({ position: [-w * 0.5 - 0.16, eaveY, z], yawRad: -Math.PI * 0.5, isCorner: false });
  }

  const built = buildDougongSystem({
    placements,
    style,
    scale,
    material: opts?.bracketMat ?? mats.dougongTimber,
    castShadow: false,
    nodeName: "v93-dougong-4sided",
  });
  parent.add(built.group);
  if (opts?.disposeFns) opts.disposeFns.push(built.dispose);

  // Subtle sculpted gilded/cinnabar `雀替` knee-braces tucking under front & side architraves
  if (opts?.includeQueti && w >= 12) {
    const qLen = Math.min(1.15, 0.92 * scale);
    const qH = Math.min(0.46, 0.38 * scale);
    const qGeo = new THREE.BoxGeometry(qLen, qH, 0.18);
    geometries.push(qGeo);
    const qCount = Math.max(2, Math.min(6, Math.round(w / 7.5)));
    const qPlaces: Array<[number, number, number]> = [];
    for (let i = 0; i < qCount; i++) {
      const qx = -w * 0.42 + (qCount === 1 ? 0 : (i / (qCount - 1)) * (w * 0.84));
      qPlaces.push([qx, zOff + d * 0.5 + 0.12, 0]);
      qPlaces.push([qx, zOff - d * 0.5 - 0.12, 0]);
    }
    const qInst = new THREE.InstancedMesh(qGeo, opts?.quetiMat ?? mats.gildedBronze, qPlaces.length);
    const dummy = new THREE.Object3D();
    const archBottom =
      eaveY -
      Math.max(0.11, 0.14 * scale) -
      Math.max(0.36, 0.46 * scale) -
      (opts?.includeGiltTrim ? 0.08 : 0);
    qPlaces.forEach(([x, z, ry], idx) => {
      dummy.position.set(x, archBottom - qH * 0.5, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      qInst.setMatrixAt(idx, dummy.matrix);
    });
    qInst.instanceMatrix.needsUpdate = true;
    qInst.computeBoundingSphere();
    parent.add(qInst);
  }
}

/**
 * Adds rhythmic recessed traditional `槛窗` bay windows along East/West/North/South walls
 * (framed dark-timber jambs, projecting stone sill, warm dim amber parchment backing, crisp mullions,
 * AND projecting dark-timber `隔扇裙板` waist panel!) so facades have rich 3D depth instead of flat boxes.
 */
export function buildRhythmicWallWindowBays(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  w: number,
  d: number,
  stH: number,
  wallH: number,
  wallThick: number,
  mats: V92MaterialLibrary,
  opts?: {
    zOffset?: number;
    southDoorHalfW?: number;
    southExtraDoorCenters?: number[];
    skipSouth?: boolean;
    skipNorth?: boolean;
    skipSides?: boolean;
    winHeightRatio?: number;
    baySpacing?: number;
    mullionCols?: number;
    mullionRows?: number;
    frontOnlyFlanks?: boolean;
    frameMat?: THREE.Material;
    backingMat?: THREE.Material;
    sillMat?: THREE.Material;
    apronMat?: THREE.Material;
  },
) {
  const zOff = opts?.zOffset ?? 0;
  const winH = Math.min(wallH * (opts?.winHeightRatio ?? 0.44), 3.35);
  const sillY = stH + Math.max(1.05, Math.min(1.65, wallH * 0.24));
  const winCY = sillY + winH * 0.5;
  const cols = opts?.mullionCols ?? 4;
  const rows = opts?.mullionRows ?? 3;
  const spacing = opts?.baySpacing ?? 5.4;
  const frameMat = opts?.frameMat ?? mats.darkTimber;
  const backingMat = opts?.backingMat ?? mats.windowBacking;
  const sillMat = opts?.sillMat ?? mats.stoneRailing;
  const apronMat = opts?.apronMat ?? mats.cinnabarWood;

  const drawWindow = (cx: number, cy: number, cz: number, ww: number, axis: "Z" | "X") => {
    const grp = new THREE.Group();
    grp.position.set(cx, cy, cz);
    if (axis === "X") grp.rotation.y = Math.PI * 0.5;
    parent.add(grp);

    // Clear BOTH exterior wall face (+0.0m) AND addInteriorWallLiners inner face (+0.08m) with generous depth margin!
    const backD = wallThick + 0.22;
    const fD = wallThick + 0.30;
    const fT = Math.max(0.09, Math.min(0.14, winH * 0.055));
    // Warm backlit translucent backing (or matching translucent carved diamond-flower lattice panel)
    addPartBox(grp, geometries, ww - fT * 1.4, winH - fT * 1.4, backD, 0, 0, 0, backingMat);
    // Outer frame jambs, lintel & overhanging granite/marble sill
    addPartBox(grp, geometries, fT, winH, fD, -ww * 0.5 + fT * 0.5, 0, 0, frameMat);
    addPartBox(grp, geometries, fT, winH, fD, ww * 0.5 - fT * 0.5, 0, 0, frameMat);
    addPartBox(grp, geometries, ww + 0.12, fT * 1.1, fD + 0.08, 0, winH * 0.5 - fT * 0.45, 0, frameMat);
    addPartBox(grp, geometries, ww + 0.26, fT * 1.25, fD + 0.18, 0, -winH * 0.5 + fT * 0.35, 0, sillMat);
    // Lower carved apron panel (`裙板`) linking sill down toward stone dado
    const apronH = Math.max(0.45, sillY - stH - 0.56);
    if (apronH > 0.3) {
      addPartBox(grp, geometries, ww - 0.12, apronH, wallThick + 0.20, 0, -winH * 0.5 - apronH * 0.5, 0, apronMat);
    }
    // Crisp mullions standing cleanly proud of backing on BOTH exterior & interior faces
    const innerW = ww - fT * 2;
    const innerH = winH - fT * 2;
    for (let c = 1; c < cols; c++) {
      addPartBox(grp, geometries, 0.055, innerH, fD + 0.04, -innerW * 0.5 + (innerW * c) / cols, 0, 0, frameMat);
    }
    for (let r = 1; r < rows; r++) {
      addPartBox(grp, geometries, innerW, 0.05, fD + 0.04, 0, -innerH * 0.5 + (innerH * r) / rows, 0, frameMat);
    }
  };

  // South flanking windows (carefully avoiding doorway openings + couplets!)
  if (!opts?.skipSouth && w >= 12) {
    const clearCenters = [
      { cx: 0, hw: (opts?.southDoorHalfW ?? 2.4) + 1.85 },
      ...(opts?.southExtraDoorCenters ?? []).map((cx) => ({ cx, hw: 3.1 })),
    ];
    const nS = Math.max(2, Math.floor((w - 3.6) / spacing));
    const winW = Math.min(3.4, Math.max(1.85, (w - 4.0) / nS - 1.55));
    for (let i = 0; i < nS; i++) {
      const wx = -w * 0.5 + 2.2 + ((i + 0.5) / nS) * (w - 4.4);
      const blocked = clearCenters.some((c) => Math.abs(wx - c.cx) < c.hw + winW * 0.5);
      if (!blocked) drawWindow(wx, winCY, zOff + d * 0.5, winW, "Z");
    }
  }

  if (opts?.frontOnlyFlanks) return;

  // North rear facade rhythmic windows
  if (!opts?.skipNorth && w >= 10) {
    const nN = Math.max(2, Math.min(6, Math.floor((w - 3.4) / (spacing * 1.15))));
    const winW = Math.min(3.2, Math.max(1.8, (w - 3.6) / nN - 1.65));
    for (let i = 0; i < nN; i++) {
      const wx = -w * 0.5 + 2.0 + ((i + 0.5) / nN) * (w - 4.0);
      drawWindow(wx, winCY, zOff - d * 0.5, winW, "Z");
    }
  }

  // East & West side facade rhythmic windows
  if (!opts?.skipSides && d >= 9) {
    const nZ = Math.max(2, Math.min(5, Math.floor((d - 2.6) / (spacing * 1.05))));
    const winW = Math.min(3.0, Math.max(1.7, (d - 2.8) / nZ - 1.45));
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < nZ; i++) {
        const wz = zOff - d * 0.5 + 1.6 + ((i + 0.5) / nZ) * (d - 3.2);
        drawWindow(side * w * 0.5, winCY, wz, winW, "X");
      }
    }
  }
}

/**
 * Adds a sculpted radiating stone arched portal surround (`券门石拱框`) around an open doorway
 * for Shanmen Gate (#01) and Bell/Drum Tower masonry bastions (#10/#11).
 */
export function buildStoneArchPortalFrame(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  cx: number,
  baseY: number,
  cz: number,
  openingW: number,
  openingH: number,
  depth: number,
  mats: V92MaterialLibrary,
) {
  const grp = new THREE.Group();
  grp.position.set(cx, baseY, cz);
  parent.add(grp);

  const halfW = openingW * 0.5;
  const springY = Math.max(1.6, openingH - halfW * 0.58);
  const archR = halfW + 0.24;
  // Side stone jamb pilasters framing the opening
  for (const s of [-1, 1] as const) {
    addPartBox(grp, geometries, 0.42, springY, depth + 0.22, s * (halfW + 0.21), springY * 0.5, 0, mats.whiteMarble);
    addPartBox(grp, geometries, 0.58, 0.34, depth + 0.34, s * (halfW + 0.21), 0.17, 0, mats.graniteFlagstone);
    addPartBox(grp, geometries, 0.54, 0.22, depth + 0.3, s * (halfW + 0.21), springY, 0, mats.stoneRailing);
  }
  // Radiating voussoir stone arch ring crowning the opening
  const archShape = new THREE.Shape();
  archShape.absarc(0, 0, archR + 0.38, 0, Math.PI, false);
  archShape.lineTo(-archR + 0.2, 0);
  archShape.absarc(0, 0, Math.max(0.4, archR - 0.18), Math.PI, 0, true);
  archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: depth + 0.28,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  archGeo.translate(0, 0, -(depth + 0.28) * 0.5);
  archGeo.scale(1, 0.62, 1);
  geometries.push(archGeo);
  const archMesh = new THREE.Mesh(archGeo, mats.whiteMarble);
  archMesh.position.y = springY;
  archMesh.receiveShadow = true;
  grp.add(archMesh);
  // Central keystone boss (`拱心石`)
  addPartBox(grp, geometries, 0.52, 0.62, depth + 0.42, 0, springY + (archR + 0.28) * 0.62, 0, mats.graniteFlagstone);
}

/**
 * Adds a cantilevered `平座斗拱` balcony bracket ring + thick timber platform + carved vertical baluster railing
 * supporting upper stories of towers (#10/#11) and 2-story sutra pavilion (#19).
 */
export function buildCantileveredBalconyDeck(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  deckW: number,
  deckD: number,
  deckY: number,
  mats: V92MaterialLibrary,
  opts?: { railH?: number; railMat?: THREE.Material; bracketScale?: number; disposeFns?: Array<() => void> },
) {
  const railH = opts?.railH ?? 0.96;
  const railMat = opts?.railMat ?? mats.cinnabarWood;
  const bScale = opts?.bracketScale ?? 0.72;

  // Under-deck cantilevered bracket ring (`平座斗拱`)
  buildFourSidedDougongRing(parent, geometries, deckW - 1.1, deckD - 1.1, deckY - 0.34, mats, {
    style: "single-tie",
    scale: bScale,
    stepM: 2.8,
    includeArchitrave: false,
    disposeFns: opts?.disposeFns,
  });
  // Solid dark-timber balcony platform deck + projecting stone/timber fascia lip
  addPartBox(parent, geometries, deckW, 0.28, deckD, 0, deckY, 0, mats.darkTimber, false, true);
  addPartBox(parent, geometries, deckW + 0.22, 0.14, deckD + 0.22, 0, deckY + 0.12, 0, mats.cinnabarWood);

  // Carved rhythmic baluster railings around ALL 4 sides (top rail + bottom rail + vertical spindles + corner posts!)
  const addRailSide = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const rotY = -Math.atan2(z1 - z0, x1 - x0);
    const rg = new THREE.Group();
    rg.position.set((x0 + x1) * 0.5, deckY + 0.14, (z0 + z1) * 0.5);
    rg.rotation.y = rotY;
    parent.add(rg);
    addPartBox(rg, geometries, len, 0.12, 0.16, 0, 0.08, 0, mats.darkTimber);
    addPartBox(rg, geometries, len, 0.12, 0.18, 0, railH, 0, railMat);
    addPartBox(rg, geometries, len, 0.1, 0.12, 0, railH * 0.54, 0, railMat);
    const spindles = Math.max(4, Math.round(len / 0.85));
    const sGeo = new THREE.BoxGeometry(0.08, railH - 0.12, 0.08);
    geometries.push(sGeo);
    const sInst = new THREE.InstancedMesh(sGeo, railMat, spindles + 1);
    const dummy = new THREE.Object3D();
    for (let i = 0; i <= spindles; i++) {
      const sx = -len * 0.5 + (i / spindles) * len;
      dummy.position.set(sx, railH * 0.5, 0);
      dummy.scale.set(i === 0 || i === spindles ? 2.1 : 1, i === 0 || i === spindles ? 1.15 : 1, i === 0 || i === spindles ? 2.1 : 1);
      dummy.updateMatrix();
      sInst.setMatrixAt(i, dummy.matrix);
    }
    sInst.instanceMatrix.needsUpdate = true;
    sInst.computeBoundingSphere();
    rg.add(sInst);
  };
  const hx = deckW * 0.5 - 0.14;
  const hz = deckD * 0.5 - 0.14;
  addRailSide(-hx, hz, hx, hz);
  addRailSide(hx, -hz, -hx, -hz);
  addRailSide(-hx, -hz, -hx, hz);
  addRailSide(hx, hz, hx, -hz);
}

/**
 * Adds authentic exposed Tang/Ming `抬梁式` stepped timber truss frames inside halls:
 * tiered beams (`七架梁` -> `瓜柱` queen posts -> `五架梁` -> `三架梁` -> `脊瓜柱` -> `脊檩` & `金檩`)
 * giving true architectural vertical rhythm when looking upward inside worship halls.
 */
export function buildTailiangTrussFrames(
  parent: THREE.Object3D,
  geometries: THREE.BufferGeometry[],
  bw: number,
  bd: number,
  eaveY: number,
  riseH: number,
  mats: V92MaterialLibrary,
  opts?: { zOffset?: number; skipCenterFrames?: boolean },
) {
  const zOff = opts?.zOffset ?? 0;
  if (bd < 8.5 || bw < 11) return;
  const frameCount = bw >= 28 ? 4 : bw >= 18 ? 3 : 2;
  const beamXPositions: number[] = [];
  for (let i = 0; i < frameCount; i++) {
    const frac = (i + 0.5) / frameCount;
    const fx = -bw * 0.36 + frac * (bw * 0.72);
    if (opts?.skipCenterFrames && Math.abs(fx) < 6.5) continue;
    beamXPositions.push(fx);
  }

  for (const fx of beamXPositions) {
    // 1. Lowest main transverse beam (`五架梁 / 抱头梁`)
    addPartBox(parent, geometries, 0.3, 0.36, bd * 0.88, fx, eaveY + 0.08, zOff, mats.cinnabarWood);
    // 2. Pair of `瓜柱` queen posts rising to upper collar beam (`三架梁`)
    const upperY = eaveY + riseH * 0.48;
    for (const s of [-1, 1] as const) {
      addPartBox(parent, geometries, 0.24, upperY - eaveY, 0.24, fx, (eaveY + upperY) * 0.5, zOff + s * bd * 0.24, mats.darkTimber);
      addPartBox(parent, geometries, 0.36, 0.14, 0.42, fx, eaveY + 0.32, zOff + s * bd * 0.24, mats.gildedBronze);
    }
    // 3. Upper stepped collar beam (`三架梁`)
    addPartBox(parent, geometries, 0.26, 0.3, bd * 0.54, fx, upperY, zOff, mats.cinnabarWood);
    // 4. Central `脊瓜柱` king-post supporting ridge purlin (`脊檩`)
    const peakY = eaveY + riseH - 0.12;
    addPartBox(parent, geometries, 0.22, Math.max(0.28, peakY - upperY), 0.22, fx, (upperY + peakY) * 0.5, zOff, mats.darkTimber);
  }
}
