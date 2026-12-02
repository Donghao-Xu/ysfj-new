import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import type { BuiltCompositeAssembly } from "@/aiTempleLab/aiTemplePropModels";

function applyUVs(geo: THREE.BufferGeometry, tileMeters = 1.4): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.05, tileMeters);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (!nonIdx.attributes.uv1) {
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  }
  return nonIdx;
}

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
  uvMeters = 1.4,
): THREE.BufferGeometry {
  const raw = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) raw.rotateX(rx);
  if (ry !== 0) raw.rotateY(ry);
  if (rz !== 0) raw.rotateZ(rz);
  raw.translate(x, y, z);
  const out = applyUVs(raw, uvMeters);
  if (out !== raw) raw.dispose();
  return out;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) {
    if (!geos.includes(g)) g.dispose();
  }
  return merged;
}

function buildCurvedPineArchetype(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const barkParts: THREE.BufferGeometry[] = [];
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 1.0, 0.06),
    new THREE.Vector3(-0.14, 2.15, -0.05),
    new THREE.Vector3(0.08, 3.25, 0.04),
  ]);
  barkParts.push(applyUVs(new THREE.TubeGeometry(mainCurve, 10, 0.14, 7, false), 1.1));

  const limbs: Array<[number, number, number][]> = [
    [[0.08, 1.55, 0.04], [0.95, 2.05, 0.45]],
    [[-0.08, 2.0, -0.02], [-0.92, 2.45, -0.38]],
    [[0.02, 2.55, 0.02], [0.55, 3.05, -0.62]],
    [[0.06, 2.85, 0.03], [-0.35, 3.45, 0.55]],
  ];
  for (const pts of limbs) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    barkParts.push(applyUVs(new THREE.TubeGeometry(c, 5, 0.062, 6, false), 0.9));
  }
  const trunkGeo = mergeSafe(barkParts);

  const cardParts: THREE.BufferGeometry[] = [];
  const baseCard = new THREE.PlaneGeometry(1.35, 1.1);
  baseCard.translate(0, 0.35, 0);
  const dummy = new THREE.Object3D();
  const centers: Array<[number, number, number, number]> = [
    [0.92, 1.98, 0.42, 0.95],
    [-0.88, 2.38, -0.35, 0.95],
    [0.52, 2.98, -0.58, 0.88],
    [-0.32, 3.38, 0.52, 0.86],
    [0.08, 3.38, 0.04, 1.1],
  ];
  centers.forEach(([cx, cy, cz, sc], ci) => {
    for (let k = 0; k < 3; k++) {
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set((k - 1) * 0.24, ci * 1.18 + k * 1.04, k === 1 ? 0.16 : -0.16);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      const c = baseCard.clone();
      c.applyMatrix4(dummy.matrix);
      cardParts.push(c);
    }
  });
  baseCard.dispose();
  const crownGeo = mergeSafe(cardParts);

  return { trunkGeo, crownGeo };
}

/**
 * 构建 V6.2 寺院多层次环境与景观组件：
 * - 南广场两侧迎客松花坛与石望柱
 * - 前院古碑与佛顶尊胜经幢
 * - 中庭两侧翠竹石圃花坛（形成前院-配殿-中庭自然视线遮挡与空间层次）
 * - 墙角石缝苔草与外围山林松柏纵深群落
 */
export function buildTempleEnvironmentEnrichments(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & { customDepthMaterials: THREE.Material[] } {
  const group = new THREE.Group();
  group.name = "ai-temple-environment-enrichments-v62";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];
  const customDepthMaterials: THREE.Material[] = [];

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    cast = castShadow,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    if (cast) shadowCasters.push(m);
    disposables.push(geo);
    return m;
  };

  // 1. 花坛石框与松石基底：南广场东西迎客松花坛 + 中庭东西翠竹石圃 + 南入口石望柱
  const graniteGeos: THREE.BufferGeometry[] = [];
  const soilGeos: THREE.BufferGeometry[] = [];

  // 南广场东西迎客松石花坛 (X=±6.4, Z=13.6, w=2.4, d=2.0)
  for (const [px, pz] of AI_TEMPLE_COORDS.southPlazaPlanterPositions) {
    const hw = 1.2;
    const hd = 1.0;
    graniteGeos.push(
      box(2.4, 0.28, 0.16, px, 0.14, pz - hd + 0.08, 0, 0, 0, 1.0),
      box(2.4, 0.28, 0.16, px, 0.14, pz + hd - 0.08, 0, 0, 0, 1.0),
      box(0.16, 0.28, 1.68, px - hw + 0.08, 0.14, pz, 0, 0, 0, 1.0),
      box(0.16, 0.28, 1.68, px + hw - 0.08, 0.14, pz, 0, 0, 0, 1.0),
    );
    soilGeos.push(box(2.06, 0.2, 1.66, px, 0.1, pz, 0, 0, 0, 1.3));
  }

  // 南入口双石望柱 (X=±2.45, Z=18.8)
  for (const sx of [-2.45, 2.45]) {
    graniteGeos.push(
      box(0.54, 0.18, 0.54, sx, 0.09, 18.8, 0, 0, 0, 0.8),
      box(0.32, 1.48, 0.32, sx, 0.92, 18.8, 0, 0, 0, 0.9),
      box(0.42, 0.14, 0.42, sx, 1.73, 18.8, 0, 0, 0, 0.7),
      box(0.24, 0.24, 0.24, sx, 1.92, 18.8, 0, Math.PI * 0.25, 0, 0.6),
    );
  }

  // 中庭两侧翠竹石圃 (X=±6.6, Z=-9.15, w=1.6, d=1.2)
  for (const [bx, bz] of AI_TEMPLE_COORDS.bambooPlanterPositions) {
    graniteGeos.push(
      box(1.6, 0.24, 0.14, bx, 0.12, bz - 0.53, 0, 0, 0, 0.9),
      box(1.6, 0.24, 0.14, bx, 0.12, bz + 0.53, 0, 0, 0, 0.9),
      box(0.14, 0.24, 0.92, bx - 0.73, 0.12, bz, 0, 0, 0, 0.9),
      box(0.14, 0.24, 0.92, bx + 0.73, 0.12, bz, 0, 0, 0, 0.9),
    );
    soilGeos.push(box(1.3, 0.17, 0.9, bx, 0.085, bz, 0, 0, 0, 1.2));
  }

  // 前院西侧重修古刹石碑 ([-5.6, 0, -1.65])
  const [stx, , stz] = AI_TEMPLE_COORDS.forecourtStelePos;
  graniteGeos.push(
    box(1.16, 0.24, 0.76, stx, 0.12, stz, 0, 0, 0, 0.9),
    box(0.86, 0.16, 0.52, stx, 0.32, stz, 0, 0, 0, 0.8),
    box(0.68, 1.56, 0.2, stx, 1.18, stz, 0, 0, 0, 1.0),
    box(0.82, 0.26, 0.3, stx, 2.08, stz, 0, 0, 0, 0.8),
  );

  // 前院东侧八角经幢 ([5.6, 0, -1.65])
  const [jtx, , jtz] = AI_TEMPLE_COORDS.forecourtSutraPillarPos;
  const octBase = new THREE.CylinderGeometry(0.46, 0.54, 0.26, 8);
  octBase.translate(jtx, 0.13, jtz);
  graniteGeos.push(applyUVs(octBase, 0.8));
  octBase.dispose();
  const octShaft = new THREE.CylinderGeometry(0.22, 0.25, 1.58, 8);
  octShaft.translate(jtx, 1.05, jtz);
  graniteGeos.push(applyUVs(octShaft, 0.9));
  octShaft.dispose();
  const octCanopy = new THREE.CylinderGeometry(0.42, 0.48, 0.22, 8);
  octCanopy.translate(jtx, 1.94, jtz);
  graniteGeos.push(applyUVs(octCanopy, 0.8));
  octCanopy.dispose();
  const octFinial = new THREE.ConeGeometry(0.24, 0.42, 8);
  octFinial.translate(jtx, 2.26, jtz);
  graniteGeos.push(applyUVs(octFinial, 0.7));
  octFinial.dispose();

  addMesh(mergeSafe(graniteGeos), materials.granite, "寺院新增石花坛望柱古碑与经幢");
  addMesh(mergeSafe(soilGeos), materials.planterSoil, "花坛深褐培土层", false);

  // 南广场花坛点景山石
  const planterRockGeos: THREE.BufferGeometry[] = [];
  for (const [px, pz] of AI_TEMPLE_COORDS.southPlazaPlanterPositions) {
    const s = px < 0 ? 1 : -1;
    const r = new THREE.DodecahedronGeometry(0.38, 1);
    r.scale(1.2, 0.78, 0.9);
    r.translate(px + s * 0.48, 0.34, pz + 0.18);
    planterRockGeos.push(applyUVs(r, 0.9));
    r.dispose();
  }
  addMesh(mergeSafe(planterRockGeos), materials.bluestone, "南广场花坛景石");

  // 2. 南广场迎客松与外围山林多层松群（InstancedMesh + Alpha-Tested 针叶团簇）
  const pineArchetype = buildCurvedPineArchetype();
  const pineSpots: Array<[number, number, number, number, number]> = [
    // 南广场两侧花坛迎客松 (座落于 Y=0.18 培土上)
    [AI_TEMPLE_COORDS.southPlazaPlanterPositions[0][0] - 0.2, 0.18, AI_TEMPLE_COORDS.southPlazaPlanterPositions[0][1] - 0.1, 0.98, 0.35],
    [AI_TEMPLE_COORDS.southPlazaPlanterPositions[1][0] + 0.2, 0.18, AI_TEMPLE_COORDS.southPlazaPlanterPositions[1][1] - 0.1, 0.96, 2.75],
    // 院墙外中景纵深山松 (座落于外围地面 Y=-0.05)
    [-15.0, -0.05, 11.8, 1.24, 0.6],
    [15.2, -0.05, 11.4, 1.2, 2.2],
    [-15.2, -0.05, -6.5, 1.28, 1.2],
    [15.2, -0.05, -6.2, 1.26, 3.8],
    [-14.8, -0.05, -18.0, 1.32, 0.9],
    [14.8, -0.05, -18.2, 1.3, 4.1],
    [-21.0, -0.05, 4.0, 1.38, 1.9],
    [21.2, -0.05, 3.5, 1.35, 0.3],
    [-21.5, -0.05, -14.5, 1.44, 2.7],
    [21.6, -0.05, -14.8, 1.4, 4.9],
    [-14.2, -0.05, -32.2, 1.48, 1.4],
    [14.2, -0.05, -32.5, 1.46, 3.3],
  ];

  const pineTrunkInst = new THREE.InstancedMesh(
    pineArchetype.trunkGeo,
    materials.cypressBark,
    pineSpots.length,
  );
  const pineCrownInst = new THREE.InstancedMesh(
    pineArchetype.crownGeo,
    materials.pineNeedleCard,
    pineSpots.length,
  );
  const pineDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: materials.pineNeedleCard.map,
    alphaTest: 0.42,
  });
  pineCrownInst.customDepthMaterial = pineDepthMat;
  customDepthMaterials.push(pineDepthMat);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  pineSpots.forEach(([x, y, z, sc, rotY], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    pineTrunkInst.setMatrixAt(idx, dummy.matrix);
    pineCrownInst.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.31 + (idx % 3) * 0.012, 0.14, 0.8 + (idx % 4) * 0.05);
    pineCrownInst.setColorAt(idx, tint);
  });
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineCrownInst.instanceMatrix.needsUpdate = true;
  if (pineCrownInst.instanceColor) pineCrownInst.instanceColor.needsUpdate = true;
  pineTrunkInst.computeBoundingSphere();
  pineCrownInst.computeBoundingSphere();
  pineTrunkInst.castShadow = castShadow;
  pineCrownInst.castShadow = castShadow;
  pineCrownInst.receiveShadow = true;
  group.add(pineTrunkInst, pineCrownInst);
  shadowCasters.push(pineTrunkInst, pineCrownInst);
  disposables.push(pineArchetype.trunkGeo, pineArchetype.crownGeo);

  // 3. 中庭石圃翠竹群落（单竹竿+多层舒展竹叶卡 InstancedMesh）
  const culmGeo = new THREE.CylinderGeometry(0.028, 0.036, 3.1, 7);
  culmGeo.translate(0, 1.55, 0);
  const bambooLeafParts: THREE.BufferGeometry[] = [];
  const leafCard = new THREE.PlaneGeometry(0.85, 0.85);
  for (const [lx, ly, lz, ry, rx] of [
    [0.14, 1.95, 0.08, 0.2, 0.18],
    [-0.16, 2.35, -0.08, 1.8, -0.15],
    [0.08, 2.75, -0.14, 3.1, 0.22],
    [-0.08, 3.08, 0.12, 4.4, -0.18],
  ]) {
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(rx, ry, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    const lc = leafCard.clone();
    lc.applyMatrix4(dummy.matrix);
    bambooLeafParts.push(lc);
  }
  leafCard.dispose();
  const bambooCanopyGeo = mergeSafe(bambooLeafParts);

  const bambooOffsets: Array<[number, number, number, number]> = [
    [-0.45, -0.22, 0.92, 0.04],
    [-0.18, 0.18, 1.05, -0.03],
    [0.08, -0.15, 1.12, 0.05],
    [0.34, 0.2, 0.96, -0.04],
    [0.48, -0.18, 0.88, 0.03],
    [-0.32, 0.05, 1.02, -0.02],
    [0.2, 0.02, 1.08, 0.02],
  ];
  const bambooInstances: Array<[number, number, number, number, number]> = [];
  for (const [px, pz] of AI_TEMPLE_COORDS.bambooPlanterPositions) {
    bambooOffsets.forEach(([ox, oz, sc, tilt], oi) => {
      bambooInstances.push([px + ox, 0.16, pz + oz, sc, tilt + (oi % 3) * 0.4]);
    });
  }

  const culmInst = new THREE.InstancedMesh(culmGeo, materials.bambooCulm, bambooInstances.length);
  const bambooLeafInst = new THREE.InstancedMesh(
    bambooCanopyGeo,
    materials.bambooLeafCard,
    bambooInstances.length,
  );
  const bambooDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: materials.bambooLeafCard.map,
    alphaTest: 0.4,
  });
  bambooLeafInst.customDepthMaterial = bambooDepthMat;
  customDepthMaterials.push(bambooDepthMat);

  bambooInstances.forEach(([bx, by, bz, sc, rot], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set((idx % 2 === 0 ? 1 : -1) * 0.04, rot * 2.1, (idx % 3 - 1) * 0.035);
    dummy.scale.set(1, sc, 1);
    dummy.updateMatrix();
    culmInst.setMatrixAt(idx, dummy.matrix);
    bambooLeafInst.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.25 + (idx % 3) * 0.015, 0.15, 0.82 + (idx % 4) * 0.05);
    bambooLeafInst.setColorAt(idx, tint);
  });
  culmInst.instanceMatrix.needsUpdate = true;
  bambooLeafInst.instanceMatrix.needsUpdate = true;
  if (bambooLeafInst.instanceColor) bambooLeafInst.instanceColor.needsUpdate = true;
  culmInst.computeBoundingSphere();
  bambooLeafInst.computeBoundingSphere();
  culmInst.castShadow = castShadow;
  bambooLeafInst.castShadow = castShadow;
  bambooLeafInst.receiveShadow = true;
  group.add(culmInst, bambooLeafInst);
  shadowCasters.push(culmInst, bambooLeafInst);
  disposables.push(culmGeo, bambooCanopyGeo);

  // 4. 墙脚石隙与景石周边苔草丛 (InstancedMesh, 不阻挡任何通道)
  const grassQuadA = new THREE.PlaneGeometry(0.48, 0.36);
  grassQuadA.translate(0, 0.17, 0);
  const grassQuadB = grassQuadA.clone();
  grassQuadB.rotateY(Math.PI * 0.5);
  const grassGeo = mergeSafe([grassQuadA, grassQuadB]);

  const grassSpots: Array<[number, number, number]> = [
    [-12.0, -2.0, 1.0],
    [-12.0, -11.2, 1.1],
    [-12.0, -16.8, 1.0],
    [12.0, -2.0, 1.0],
    [12.0, -11.2, 1.1],
    [12.0, -16.8, 1.0],
    [-8.1, -13.3, 1.05],
    [8.2, -13.3, 1.05],
    [-4.8, 1.2, 0.95],
    [5.8, -12.3, 0.9],
    [-7.1, 12.8, 1.0],
    [7.1, 12.8, 1.0],
  ];
  const grassInst = new THREE.InstancedMesh(
    grassGeo,
    materials.courtyardGrassCard,
    grassSpots.length,
  );
  grassSpots.forEach(([gx, gz, sc], idx) => {
    dummy.position.set(gx, 0.02, gz);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.26, 0.14, 0.8 + (idx % 3) * 0.07);
    grassInst.setColorAt(idx, tint);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);
  disposables.push(grassGeo);

  return {
    group,
    shadowCasters,
    customDepthMaterials,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const m of customDepthMaterials) m.dispose();
    },
  };
}
