import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  createEntasisColumnGeometry,
  createStoneZhuchuPlinthGeometry,
  createWangzhuNewelPostGeometry,
} from "@/aiTempleLab/architecture/templeStructuralParts";
import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import { findV74BuildingById } from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  createCurvedDoubleEaveSkirt,
  createCurvedXieshanRoof,
} from "@/v74Temple/v74RoofEnhancer";
import {
  buildUnifiedStairFlight,
  type XYZPoint,
} from "@/v74Temple/v74StairBuilder";

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getZ(i) * 0.7;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    } else {
      uv[i * 2] = pos.getX(i) * 0.7;
      uv[i * 2 + 1] = pos.getY(i) * 0.7;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      const uvArr = c.attributes.uv.array as Float32Array;
      c.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    }
    for (const attrName of Object.keys(c.attributes)) {
      if (
        attrName !== "position" &&
        attrName !== "normal" &&
        attrName !== "uv" &&
        attrName !== "uv1"
      ) {
        c.deleteAttribute(attrName);
      }
    }
    return c;
  });
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) {
    throw new Error("v82ShanmenBuilder mergeSafe failed");
  }
  return m;
}

function createBracketSet(x: number, y: number, z: number, scale = 1): THREE.BufferGeometry {
  return mergeSafe([
    box(0.46 * scale, 0.12 * scale, 0.36 * scale, x, y, z),
    box(0.66 * scale, 0.11 * scale, 0.46 * scale, x, y + 0.11 * scale, z),
    box(0.84 * scale, 0.11 * scale, 0.54 * scale, x, y + 0.22 * scale, z),
  ]);
}

function createPlaqueBoard(
  title: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotYRad: number,
  materials: V74MaterialPool,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotYRad;
  const frameGeo = box(w + 0.16, h + 0.14, 0.09, 0, 0, 0);
  const faceGeo = new THREE.BoxGeometry(w, h, 0.036).toNonIndexed();
  faceGeo.translate(0, 0, 0.045);
  disposables.push(frameGeo, faceGeo);
  g.add(
    new THREE.Mesh(frameGeo, materials.base.gildedGold),
    new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(title)),
  );
  return g;
}

/**
 * 构建 V8.2 恢弘重檐歇山三门大山门（#01）：
 * - 面宽 26.0m × 进深 7.6m × 通高 14.56m（0.76m 雕花须弥台基 + 13.80m 重檐屋脊）
 * - 细部平坐腰阁：朱红柱网 + 斗拱 + 直棂隔扇木格栏板 + 深木额枋（彻底替换粗糙黄体块）
 * - 三路花岗岩登阶（中阶 5.2m，东西侧阶各 3.2m）+ 抱鼓石 + “云上梵境”金边巨匾
 */
export function mountV82MonumentalShanmen({
  smGroup,
  smSpec,
  materials,
  castShadow,
  rawDisposables,
  walkableFloorMeshes,
}: {
  smGroup: THREE.Group;
  smSpec: TempleBuildingSpec;
  materials: V74MaterialPool;
  castShadow: boolean;
  rawDisposables: THREE.BufferGeometry[];
  walkableFloorMeshes: THREE.Object3D[];
}): void {
  const rec = findV74BuildingById("#01");

  const registerMesh = (
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    shadow = castShadow,
    walkable = false,
  ) => {
    rawDisposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    if (walkable) {
      m.userData.isWalkableFloor = true;
      walkableFloorMeshes.push(m);
    }
    return m;
  };

  // 1. Strip single-eave assembler crown & gables so the Double-Eave Xieshan crown mounts cleanly
  for (const stripName of [`${smSpec.id}-curved-roof`, `${smSpec.id}-shanhua-gables`]) {
    const target = smGroup.getObjectByName(stripName);
    if (target) {
      target.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
        }
      });
      target.parent?.remove(target);
    }
  }
  const smDarkMesh = smGroup.getObjectByName(`${smSpec.id}-timber-dark`) as THREE.Mesh | undefined;
  if (smDarkMesh && smDarkMesh.geometry) {
    const src = smDarkMesh.geometry.index ? smDarkMesh.geometry.toNonIndexed() : smDarkMesh.geometry;
    const pos = src.attributes.position as THREE.BufferAttribute;
    const nrm = src.attributes.normal as THREE.BufferAttribute | undefined;
    const uv = src.attributes.uv as THREE.BufferAttribute | undefined;
    const uv1 = src.attributes.uv1 as THREE.BufferAttribute | undefined;
    const col = src.attributes.color as THREE.BufferAttribute | undefined;
    const outPos: number[] = [];
    const outNrm: number[] = [];
    const outUv: number[] = [];
    const outUv1: number[] = [];
    const outCol: number[] = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      if (cy > 5.72) continue;
      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        outPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
        if (nrm) outNrm.push(nrm.getX(idx), nrm.getY(idx), nrm.getZ(idx));
        if (uv) outUv.push(uv.getX(idx), uv.getY(idx));
        if (uv1) outUv1.push(uv1.getX(idx), uv1.getY(idx));
        else if (uv) outUv1.push(uv.getX(idx), uv.getY(idx));
        if (col) outCol.push(col.getX(idx), col.getY(idx), col.getZ(idx));
      }
    }
    const nextDark = new THREE.BufferGeometry();
    nextDark.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
    if (outNrm.length > 0) nextDark.setAttribute("normal", new THREE.Float32BufferAttribute(outNrm, 3));
    else nextDark.computeVertexNormals();
    if (outUv.length > 0) nextDark.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
    if (outUv1.length > 0) nextDark.setAttribute("uv1", new THREE.Float32BufferAttribute(outUv1, 2));
    if (outCol.length > 0) nextDark.setAttribute("color", new THREE.Float32BufferAttribute(outCol, 3));
    rawDisposables.push(nextDark);
    smDarkMesh.geometry.dispose();
    smDarkMesh.geometry = nextDark;
  }

  // 2. Double-Eave Crown (local Y=0 => world Y=0.76m)
  const smDoubleEave = new THREE.Group();
  smDoubleEave.name = "v82-01-shanmen-double-eave-crown";

  const lowerSkirt = createCurvedDoubleEaveSkirt({
    inRx: 10.6,
    inRz: 2.8,
    lowRx: 15.1,
    lowRz: 5.5,
    lowEaveY: 5.75,
    waistTopY: 6.72,
    juzheSag: 0.3,
    lowerFeiyanLift: 0.48,
    tilePitchMeters: 0.34,
  });
  registerMesh(smDoubleEave, lowerSkirt.tileGeo, materials.base.roofTileGrey, "sm-lower-eave-tiles");
  registerMesh(smDoubleEave, lowerSkirt.soffitGeo, materials.base.timberDark, "sm-lower-eave-soffit");
  registerMesh(smDoubleEave, lowerSkirt.ridgeGeo, materials.base.ridgeTrim, "sm-lower-eave-ridges");
  registerMesh(smDoubleEave, lowerSkirt.goldGeo, materials.base.gildedGold, "sm-lower-eave-bells", false);

  // 3. Articulated Upper Waist Gallery (Y_local 5.95..8.44): stone/dark core + veranda balustrade + recessed lattice grilles + crimson colonnade & dougong
  const waistCoreDark: THREE.BufferGeometry[] = [
    // Sealed interior dark core & lower waist sill plinth
    box(20.9, 2.38, 5.26, 0, 7.22, 0),
    // Pingzuo waist stone sill & overhanging dark cornice frieze sealing into upper roof soffit
    box(21.48, 0.24, 0.24, 0, 8.38, 2.74),
    box(21.48, 0.24, 0.24, 0, 8.38, -2.74),
    box(0.24, 0.24, 5.24, -10.62, 8.38, 0),
    box(0.24, 0.24, 5.24, 10.62, 8.38, 0),
  ];

  // Articulated lattice grille bays along Front/Back (X: [-10.6, -5.3, 0, 5.3, 10.6]) & Gable Sides (Z: [-2.76, 0, 2.76])
  const waistCrimson: THREE.BufferGeometry[] = [];
  const frontXs = [-10.6, -5.3, 0, 5.3, 10.6];
  for (const wz of [-2.76, 2.76]) {
    for (const wx of frontXs) {
      waistCrimson.push(new THREE.CylinderGeometry(0.155, 0.175, 2.18, 10).toNonIndexed().translate(wx, 7.06, wz));
      waistCrimson.push(createBracketSet(wx, 8.06, wz, 0.84));
      // Waist veranda balustrade post
      waistCrimson.push(box(0.14, 0.56, 0.14, wx, 6.96, wz > 0 ? wz + 0.12 : wz - 0.12));
    }
    for (let b = 0; b < frontXs.length - 1; b++) {
      const x0 = frontXs[b];
      const x1 = frontXs[b + 1];
      const cx = (x0 + x1) * 0.5;
      const clearSpan = x1 - x0 - 0.34;
      const railZ = wz > 0 ? wz + 0.12 : wz - 0.12;
      // Waist veranda hand-rail & sill rail
      waistCrimson.push(
        box(clearSpan, 0.09, 0.11, cx, 7.2, railZ),
        box(clearSpan, 0.16, 0.14, cx, 6.76, railZ),
      );
      // 4 vertical balusters per bay
      for (let k = 1; k <= 4; k++) {
        const bx = THREE.MathUtils.lerp(x0 + 0.2, x1 - 0.2, k / 5);
        waistCrimson.push(box(0.08, 0.4, 0.08, bx, 7.0, railZ));
      }
      // Upper lattice transom frame & 8 dark timber vertical mullions over dark recessed panel
      waistCrimson.push(box(clearSpan, 0.12, 0.18, cx, 7.98, wz));
      for (let m = 0; m < 8; m++) {
        const mx = THREE.MathUtils.lerp(x0 + 0.36, x1 - 0.36, m / 7);
        waistCoreDark.push(box(0.055, 1.24, 0.08, mx, 7.36, wz > 0 ? wz - 0.04 : wz + 0.04));
      }
      waistCoreDark.push(
        box(clearSpan, 0.07, 0.1, cx, 7.34, wz > 0 ? wz - 0.04 : wz + 0.04),
        box(clearSpan, 0.07, 0.1, cx, 7.82, wz > 0 ? wz - 0.04 : wz + 0.04),
      );
    }
  }
  const sideZs = [-2.76, 0, 2.76];
  for (const wx of [-10.6, 10.6]) {
    waistCrimson.push(new THREE.CylinderGeometry(0.155, 0.175, 2.18, 10).toNonIndexed().translate(wx, 7.06, 0));
    waistCrimson.push(createBracketSet(wx, 8.06, 0, 0.84));
    waistCrimson.push(box(0.14, 0.56, 0.14, wx > 0 ? wx + 0.12 : wx - 0.12, 6.96, 0));
    for (let b = 0; b < sideZs.length - 1; b++) {
      const z0 = sideZs[b];
      const z1 = sideZs[b + 1];
      const cz = (z0 + z1) * 0.5;
      const clearSpan = z1 - z0 - 0.34;
      const railX = wx > 0 ? wx + 0.12 : wx - 0.12;
      waistCrimson.push(
        box(0.11, 0.09, clearSpan, railX, 7.2, cz),
        box(0.14, 0.16, clearSpan, railX, 6.76, cz),
      );
      for (let k = 1; k <= 3; k++) {
        const bz = THREE.MathUtils.lerp(z0 + 0.22, z1 - 0.22, k / 4);
        waistCrimson.push(box(0.08, 0.4, 0.08, railX, 7.0, bz));
      }
      for (let m = 0; m < 5; m++) {
        const mz = THREE.MathUtils.lerp(z0 + 0.3, z1 - 0.3, m / 4);
        waistCoreDark.push(box(0.08, 1.24, 0.055, wx > 0 ? wx - 0.04 : wx + 0.04, 7.36, mz));
      }
    }
  }
  // Waist architrave ring beams
  waistCrimson.push(
    box(21.52, 0.24, 0.24, 0, 8.2, 2.76),
    box(21.52, 0.24, 0.24, 0, 8.2, -2.76),
    box(0.24, 0.24, 5.28, -10.6, 8.2, 0),
    box(0.24, 0.24, 5.28, 10.6, 8.2, 0),
  );

  // Subtle recessed ochre plaster shadow-box band behind the waist colonnade for contrast
  registerMesh(smDoubleEave, box(20.6, 1.9, 5.04, 0, 7.24, 0), materials.base.plasterOchre, "sm-waist-gallery-plaster-core");
  registerMesh(smDoubleEave, mergeSafe(waistCoreDark), materials.base.timberDark, "sm-waist-gallery-lattice-frieze");
  registerMesh(smDoubleEave, mergeSafe(waistCrimson), materials.base.timberCrimson, "sm-waist-gallery-timber");

  // 4. Monumental Upper Xieshan Roof (total ridge = 0.76 + 13.80 = 14.56m)
  const upperRoof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 24.4,
    spanDepth: 8.6,
    eaveY: 8.42,
    ridgeY: 13.8,
    feiyanLift: 0.64,
    juzheSag: 0.38,
    tilePitchMeters: 0.34,
    withChiwen: true,
    chiwenScale: 1.42,
  });
  registerMesh(smDoubleEave, upperRoof.tileGeo, materials.base.roofTileGrey, "sm-upper-roof-tiles");
  registerMesh(smDoubleEave, upperRoof.soffitGeo, materials.base.timberDark, "sm-upper-roof-soffit");
  registerMesh(smDoubleEave, upperRoof.ridgeGeo, materials.base.ridgeTrim, "sm-upper-roof-ridges");
  if (upperRoof.gableGeo) {
    registerMesh(smDoubleEave, upperRoof.gableGeo, materials.base.plasterOchre, "sm-upper-roof-gables");
  }
  registerMesh(smDoubleEave, upperRoof.goldGeo, materials.base.gildedGold, "sm-upper-roof-gold", false);

  // Grand entrance signboards mounted cleanly in front of south portal architrave (Z=4.14) & upper waist gallery (Z=2.96)
  smDoubleEave.add(createPlaqueBoard("云上梵境", 2.95, 0.84, 0, 4.92, 4.14, 0, materials, rawDisposables));
  smDoubleEave.add(createPlaqueBoard("三门初地", 3.4, 0.92, 0, 7.42, 2.96, 0, materials, rawDisposables));
  smGroup.add(smDoubleEave);

  // 5. Monumental Xumi Stylobate, 3-Lane Granite Stairs, Balustrades, Carved Gate-Drums (抱鼓石) & Jinzhu Columns
  const smStylo = new THREE.Group();
  smStylo.name = "building-#01-stylobate-and-stairs";
  smStylo.position.set(rec.anchor[0], 0, rec.anchor[2]);
  registerMesh(smStylo, box(28.4, 0.76, 8.4, 0, 0.38, 0), materials.base.granite, "sm-stylobate", castShadow, true);
  registerMesh(smStylo, box(25.0, 0.04, 6.7, 0, 0.76, 0), materials.base.interiorFloor, "sm-interior-floor", false, true);

  const flights: Array<{ tag: string; cx: number; width: number }> = [
    { tag: "center", cx: 0, width: 5.2 },
    { tag: "west", cx: -7.9, width: 3.2 },
    { tag: "east", cx: 7.9, width: 3.2 },
  ];
  for (const dir of [1, -1] as const) {
    for (const fl of flights) {
      const built = buildUnifiedStairFlight({
        id: `sm-stair-${dir > 0 ? "south" : "north"}-${fl.tag}`,
        label: `山门${dir > 0 ? "南" : "北"}阶-${fl.tag}`,
        start: [fl.cx, 0.042, dir * 5.5] as XYZPoint,
        end: [fl.cx, 0.76, dir * 4.2] as XYZPoint,
        width: fl.width,
        stepCount: 4,
        topBias: 0,
        withCheeks: true,
        cheekWidth: 0.24,
        cheekAboveTread: 0.14,
        skirtDepth: 0.38,
        withEndPiers: false,
      });
      if (built.treadGeos.length > 0) {
        registerMesh(smStylo, mergeSafe(built.treadGeos), materials.stairTread, `sm-stair-${dir > 0 ? "s" : "n"}-${fl.tag}-treads`, castShadow, true);
      }
      if (built.riserGeos.length > 0) {
        registerMesh(smStylo, mergeSafe(built.riserGeos), materials.stairRiser, `sm-stair-${dir > 0 ? "s" : "n"}-${fl.tag}-risers`);
      }
      const cheeks = [...built.cheekGeos, ...built.pierGeos];
      if (cheeks.length > 0) {
        registerMesh(smStylo, mergeSafe(cheeks), materials.stairCheek, `sm-stair-${dir > 0 ? "s" : "n"}-${fl.tag}-cheeks`);
      }
    }
  }

  // Stylobate Wangzhu balustrades trimmed strictly between stairways & enclosure wall junctions
  const rails: THREE.BufferGeometry[] = [];
  const frontRailSpans: Array<[number, number]> = [
    [-13.94, -9.86],
    [-5.94, -2.96],
    [2.96, 5.94],
    [9.86, 13.94],
  ];
  const postProto = createWangzhuNewelPostGeometry(0.13, 0.72);
  for (const dir of [1, -1] as const) {
    for (const [x0, x1] of frontRailSpans) {
      const len = x1 - x0;
      const cx = (x0 + x1) * 0.5;
      rails.push(box(len, 0.44, 0.18, cx, 1.03, dir * 4.06));
    }
    for (const px of [-14.08, -9.72, -6.08, -2.82, 2.82, 6.08, 9.72, 14.08]) {
      rails.push(postProto.clone().translate(px, 0.76, dir * 4.06));
    }
    // Side stylobate rails trimmed around Z=0 enclosure wall junction (Z in [-0.42, +0.42])
    rails.push(box(0.18, 0.44, 3.5, dir * 14.08, 1.03, -2.18));
    rails.push(box(0.18, 0.44, 3.5, dir * 14.08, 1.03, 2.18));
    rails.push(postProto.clone().translate(dir * 14.08, 0.76, -0.46));
    rails.push(postProto.clone().translate(dir * 14.08, 0.76, 0.46));
  }
  postProto.dispose();

  // Carved stone gate-drum piers (抱鼓石) flanking all 6 portal jambs outside open door leaf clearances
  const drumPierBaseY = 0.76;
  for (const zSign of [-1, 1] as const) {
    const zBase = zSign * 4.04;
    for (const dx of [-2.76, 2.76, -6.14, -9.66, 6.14, 9.66]) {
      const isCenter = Math.abs(dx) < 3.0;
      const sc = isCenter ? 1.05 : 0.84;
      rails.push(
        box(0.26 * sc, 0.28 * sc, 0.48 * sc, dx, drumPierBaseY + 0.14 * sc, zBase),
        new THREE.CylinderGeometry(0.19 * sc, 0.19 * sc, 0.2 * sc, 14)
          .toNonIndexed()
          .rotateZ(Math.PI * 0.5)
          .translate(dx, drumPierBaseY + 0.4 * sc, zBase),
      );
    }
  }
  registerMesh(smStylo, mergeSafe(rails), materials.base.granite, "sm-balustrades-and-drums");

  // Interior twin crimson Jinzhu columns (clear of center 4.8m & side 3.0m portals)
  const plinth = createStoneZhuchuPlinthGeometry(0.25, 0.24);
  const shaft = createEntasisColumnGeometry(0.25, 4.95, 0.89, 12);
  for (const jx of [-4.8, 4.8]) {
    registerMesh(smStylo, plinth.clone().translate(jx, 0.76, 0), materials.base.granite, `sm-jinzhu-plinth-${jx}`);
    registerMesh(smStylo, shaft.clone().translate(jx, 1.0, 0), materials.base.timberCrimson, `sm-jinzhu-shaft-${jx}`);
  }
  plinth.dispose();
  shaft.dispose();

  smGroup.parent?.add(smStylo);
}
