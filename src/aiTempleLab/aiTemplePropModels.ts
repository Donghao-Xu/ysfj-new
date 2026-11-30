import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";

function applyPlanarBoxUVs(
  geo: THREE.BufferGeometry,
  tileMeters = 1.5,
): THREE.BufferGeometry {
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
  return nonIdx;
}

function boxGeo(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  uvMeters = 1.5,
): THREE.BufferGeometry {
  const raw = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) raw.rotateX(rx);
  if (ry !== 0) raw.rotateY(ry);
  if (rz !== 0) raw.rotateZ(rz);
  raw.translate(x, y, z);
  const out = applyPlanarBoxUVs(raw, uvMeters);
  if (out !== raw) raw.dispose();
  return out;
}

function mergeGeosSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) {
    if (!geos.includes(g)) g.dispose();
  }
  return merged;
}

export type BuiltCompositeAssembly = {
  group: THREE.Group;
  shadowCasters: THREE.Object3D[];
  dispose: () => void;
};

/**
 * 构建「大雄宝殿」主殿建筑外壳（放入 main-hall 插槽内，支持整体替换或卸载）
 * 局部坐标原点对应世界 [0, 0.60, -23.6]：
 * - 前檐口 Z_local = +3.95（即世界 Z = -19.65）
 * - 正门敞开通道 X ∈ [-2.1, +2.1]，不封堵进入大殿内坛
 */
export function buildMainHallArchitectureShell(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly {
  const group = new THREE.Group();
  group.name = "main-hall-placeholder-shell";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const registerMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    cast = castShadow,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (cast) shadowCasters.push(mesh);
    disposables.push(geo);
    return mesh;
  };

  // 1. 主殿墙体（青砖下碱 + 赭红夯土墙身，留出中央 X∈[-2.1, +2.1] 通门）
  const brickGeos: THREE.BufferGeometry[] = [
    boxGeo(2.2, 0.72, 6.8, -5.72, 0.36, 0.0, 0, 0, 0, 1.3),
    boxGeo(2.2, 0.72, 6.8, 5.72, 0.36, 0.0, 0, 0, 0, 1.3),
    boxGeo(2.58, 0.72, 0.52, -3.38, 0.36, 3.38, 0, 0, 0, 1.3),
    boxGeo(2.58, 0.72, 0.52, 3.38, 0.36, 3.38, 0, 0, 0, 1.3),
    boxGeo(13.6, 0.72, 0.65, 0, 0.36, -3.08, 0, 0, 0, 1.4),
  ];
  registerMesh(mergeGeosSafe(brickGeos), materials.brickBase, "大雄宝殿青砖下碱");

  const wallGeos: THREE.BufferGeometry[] = [
    boxGeo(2.08, 3.5, 6.65, -5.72, 2.47, 0.0, 0, 0, 0, 1.9),
    boxGeo(2.08, 3.5, 6.65, 5.72, 2.47, 0.0, 0, 0, 0, 1.9),
    // 前立面左右次间粉墙
    boxGeo(2.48, 3.5, 0.44, -3.38, 2.47, 3.38, 0, 0, 0, 1.9),
    boxGeo(2.48, 3.5, 0.44, 3.38, 2.47, 3.38, 0, 0, 0, 1.9),
    // 中门上方楣墙
    boxGeo(4.36, 0.92, 0.46, 0, 3.76, 3.38, 0, 0, 0, 1.8),
    // 后殿实墙
    boxGeo(13.45, 3.5, 0.56, 0, 2.47, -3.08, 0, 0, 0, 2.0),
  ];
  registerMesh(mergeGeosSafe(wallGeos), materials.plasterOchre, "大雄宝殿外墙");

  // 2. 窗棂花窗透光贴纸（前次间左右窗格，严格位于墙外缘 Z_local=+3.605，避免与墙体共面闪烁）
  const winGeos: THREE.BufferGeometry[] = [
    boxGeo(1.45, 1.65, 0.03, -3.38, 2.25, 3.605, 0, 0, 0, 0.9),
    boxGeo(1.45, 1.65, 0.03, 3.38, 2.25, 3.605, 0, 0, 0, 0.9),
  ];
  registerMesh(mergeGeosSafe(winGeos), materials.windowPaper, "大雄宝殿次间格子窗", false);

  // 3. 朱红柱列（前廊四柱 + 殿角柱 + 敞开大门框 + 额枋 + 藻井横梁 + 雀替）
  const crimsonGeos: THREE.BufferGeometry[] = [
    // 前廊柱（Z_local = +3.95 -> Z = -19.65）
    ...([-6.3, -2.5, 2.5, 6.3] as const).map((x) => {
      const c = new THREE.CylinderGeometry(0.19, 0.22, 3.85, 14);
      c.translate(x, 2.15, 3.95);
      const uv = applyPlanarBoxUVs(c, 1.2);
      c.dispose();
      return uv;
    }),
    // 前廊梁下雀替托木
    ...([-6.3, -2.5, 2.5, 6.3] as const).flatMap((x) => [
      boxGeo(0.32, 0.22, 0.22, x - 0.34, 3.74, 3.95, 0, 0, 0, 0.7),
      boxGeo(0.32, 0.22, 0.22, x + 0.34, 3.74, 3.95, 0, 0, 0, 0.7),
    ]),
    // 门框左右抱框与上槛
    boxGeo(0.24, 3.35, 0.42, -2.14, 1.68, 3.38, 0, 0, 0, 1.0),
    boxGeo(0.24, 3.35, 0.42, 2.14, 1.68, 3.38, 0, 0, 0, 1.0),
    boxGeo(4.52, 0.28, 0.48, 0, 3.32, 3.38, 0, 0, 0, 1.2),
    // 敞开两扇朱红大门扇（向内敞开贴近门柱，保障 4.0m 净宽入殿无视觉穿模）
    boxGeo(0.1, 3.12, 1.48, -2.04, 1.56, 2.62, 0, 0.08, 0, 1.1),
    boxGeo(0.1, 3.12, 1.48, 2.04, 1.56, 2.62, 0, -0.08, 0, 1.1),
    // 前檐与后檐大额枋
    boxGeo(13.6, 0.36, 0.34, 0, 4.02, 3.95, 0, 0, 0, 1.4),
    boxGeo(13.6, 0.36, 0.34, 0, 4.02, 3.38, 0, 0, 0, 1.4),
    // 内殿穿插梁架（形成庄重殿宇顶棚空间感）
    boxGeo(0.28, 0.38, 6.8, -2.3, 4.05, 0.3, 0, 0, 0, 1.4),
    boxGeo(0.28, 0.38, 6.8, 2.3, 4.05, 0.3, 0, 0, 0, 1.4),
    boxGeo(9.4, 0.3, 0.28, 0, 4.2, -0.8, 0, 0, 0, 1.4),
    boxGeo(9.4, 0.3, 0.28, 0, 4.2, 1.6, 0, 0, 0, 1.4),
  ];
  registerMesh(mergeGeosSafe(crimsonGeos), materials.timberCrimson, "大雄宝殿朱红柱枋与门扇");

  // 4. 花岗岩柱础与门枕石、斗拱木架、镂空窗棂条、望板
  const stoneBaseGeos: THREE.BufferGeometry[] = [
    // 正门外缘小门枕石（X=±2.36 严密避开 X∈[-2.10,+2.10] 通行门洞）
    boxGeo(0.24, 0.44, 0.42, -2.36, 0.22, 3.72, 0, 0, 0, 0.8),
    boxGeo(0.24, 0.44, 0.42, 2.36, 0.22, 3.72, 0, 0, 0, 0.8),
  ];
  for (const x of [-6.3, -2.5, 2.5, 6.3] as const) {
    const drum = new THREE.CylinderGeometry(0.26, 0.3, 0.24, 14);
    drum.translate(x, 0.12, 3.95);
    const uv = applyPlanarBoxUVs(drum, 0.8);
    drum.dispose();
    stoneBaseGeos.push(uv);
  }
  registerMesh(mergeGeosSafe(stoneBaseGeos), materials.granite, "大雄宝殿柱础与门枕石");

  const darkWoodGeos: THREE.BufferGeometry[] = [
    // 镂空细格花窗外框与竖棂横格（严密突出于窗纸 Z=3.635，立体感分明且无闪烁）
    ...([-3.38, 3.38] as const).flatMap((wx) => [
      boxGeo(1.62, 0.09, 0.04, wx, 3.06, 3.635, 0, 0, 0, 0.7),
      boxGeo(1.62, 0.09, 0.04, wx, 1.44, 3.635, 0, 0, 0, 0.7),
      boxGeo(0.09, 1.7, 0.04, wx - 0.76, 2.25, 3.635, 0, 0, 0, 0.7),
      boxGeo(0.09, 1.7, 0.04, wx + 0.76, 2.25, 3.635, 0, 0, 0, 0.7),
      boxGeo(1.44, 0.04, 0.03, wx, 2.55, 3.635, 0, 0, 0, 0.6),
      boxGeo(1.44, 0.04, 0.03, wx, 1.95, 3.635, 0, 0, 0, 0.6),
      boxGeo(0.04, 1.58, 0.03, wx - 0.36, 2.25, 3.635, 0, 0, 0, 0.6),
      boxGeo(0.04, 1.58, 0.03, wx, 2.25, 3.635, 0, 0, 0, 0.6),
      boxGeo(0.04, 1.58, 0.03, wx + 0.36, 2.25, 3.635, 0, 0, 0, 0.6),
    ]),
    // 室内藻井天花望板
    boxGeo(9.6, 0.12, 6.6, 0, 4.42, 0.1, 0, 0, 0, 1.8),
  ];
  for (let ix = -5.8; ix <= 5.81; ix += 1.93) {
    darkWoodGeos.push(
      boxGeo(0.32, 0.26, 0.56, ix, 4.24, 3.98, 0, 0, 0, 0.6),
      boxGeo(0.42, 0.16, 0.68, ix, 4.38, 4.02, 0, 0, 0, 0.6),
    );
  }
  registerMesh(mergeGeosSafe(darkWoodGeos), materials.timberDark, "大雄宝殿斗拱窗棂与天花");

  // 5. 重檐歇山大屋顶（下檐 + 上层腰墙 + 上檐主屋坡）
  const roofGeos: THREE.BufferGeometry[] = [
    // 下檐四面坡（覆庇前廊及左右）
    boxGeo(15.2, 0.16, 2.8, 0, 4.68, 3.55, 0.28, 0, 0, 1.8),
    boxGeo(15.2, 0.16, 2.8, 0, 4.68, -2.9, -0.28, 0, 0, 1.8),
    boxGeo(2.6, 0.16, 8.8, -6.55, 4.68, 0.3, 0, 0, 0.28, 1.8),
    boxGeo(2.6, 0.16, 8.8, 6.55, 4.68, 0.3, 0, 0, -0.28, 1.8),
    // 上重歇山顶前后主坡
    boxGeo(12.2, 0.18, 4.3, 0, 6.62, 1.75, 0.42, 0, 0, 1.8),
    boxGeo(12.2, 0.18, 4.3, 0, 6.62, -1.55, -0.42, 0, 0, 1.8),
    // 歇山左右山坡
    boxGeo(2.5, 0.18, 5.6, -5.7, 6.32, 0.1, 0, 0, 0.42, 1.8),
    boxGeo(2.5, 0.18, 5.6, 5.7, 6.32, 0.1, 0, 0, -0.42, 1.8),
  ];
  registerMesh(mergeGeosSafe(roofGeos), materials.roofTileGrey, "大雄宝殿重檐歇山瓦顶");

  // 上下重檐间腰部红枋
  registerMesh(
    boxGeo(10.8, 0.92, 5.4, 0, 5.22, 0.1, 0, 0, 0, 1.6),
    materials.timberCrimson,
    "大雄宝殿重檐腰枋",
  );

  // 6. 正脊、垂脊、鸱吻兽、朱门鎏金门钉与金边匾额「大雄宝殿」
  const ridgeGeos: THREE.BufferGeometry[] = [
    boxGeo(8.8, 0.28, 0.3, 0, 7.56, 0.1, 0, 0, 0, 1.2),
    boxGeo(0.22, 0.2, 3.8, -4.4, 6.6, 1.85, 0.42, 0, 0, 1.0),
    boxGeo(0.22, 0.2, 3.8, 4.4, 6.6, 1.85, 0.42, 0, 0, 1.0),
    boxGeo(0.22, 0.2, 3.8, -4.4, 6.6, -1.65, -0.42, 0, 0, 1.0),
    boxGeo(0.22, 0.2, 3.8, 4.4, 6.6, -1.65, -0.42, 0, 0, 1.0),
    // 东西正脊鸱吻
    boxGeo(0.32, 0.56, 0.34, -4.35, 7.82, 0.1, 0, 0, 0.12, 0.6),
    boxGeo(0.32, 0.56, 0.34, 4.35, 7.82, 0.1, 0, 0, -0.12, 0.6),
  ];
  registerMesh(mergeGeosSafe(ridgeGeos), materials.ridgeTrim, "大雄宝殿正脊与鸱吻");

  const goldDetailGeos: THREE.BufferGeometry[] = [
    boxGeo(2.35, 0.72, 0.14, 0, 4.48, 4.18, -0.12, 0, 0, 0.9),
  ];
  for (const rowY of [1.2, 1.65, 2.1, 2.55]) {
    for (const dz of [-0.36, 0, 0.36]) {
      goldDetailGeos.push(
        boxGeo(0.04, 0.055, 0.055, -1.98, rowY, 2.62 + dz, 0, 0.08, 0, 0.4),
        boxGeo(0.04, 0.055, 0.055, 1.98, rowY, 2.62 + dz, 0, -0.08, 0, 0.4),
      );
    }
  }
  registerMesh(mergeGeosSafe(goldDetailGeos), materials.gildedGold, "大雄宝殿金边匾框与鎏金门钉");
  const plaqueBoard = boxGeo(2.12, 0.54, 0.15, 0, 4.48, 4.2, -0.12, 0, 0, 0.9);
  registerMesh(plaqueBoard, materials.plaqueFace, "大雄宝殿匾额");

  return {
    group,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建大雄宝殿内坛固定神圣法器与可走地面（与 main-hall 建筑插槽解耦，保障交互锚点与地面高度绝对一致）
 */
export function buildMainHallSanctuaryEnsemble(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & { walkableFloor: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = "main-hall-sanctuary-ensemble";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const register = (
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

  // 1. 内坛金砖石地面（Y_top = 0.62m）
  const interiorFloorGeo = boxGeo(
    9.3,
    0.04,
    6.2,
    0,
    AI_TEMPLE_COORDS.mainHallInteriorFloorY - 0.02,
    -23.2,
    0,
    0,
    0,
    1.8,
  );
  const walkableFloor = register(
    interiorFloorGeo,
    materials.walkwayStone,
    "大雄宝殿内坛金砖地面",
    false,
  );

  // 2. 须弥莲座佛像（位于 [0, 0.62, -25.1]）
  const [bx, by, bz] = AI_TEMPLE_COORDS.buddhaStatuePos;
  const throneGeos: THREE.BufferGeometry[] = [
    boxGeo(2.2, 0.42, 1.75, bx, by + 0.21, bz, 0, 0, 0, 1.0),
    boxGeo(1.75, 0.28, 1.4, bx, by + 0.56, bz, 0, 0, 0, 0.9),
    boxGeo(2.05, 0.14, 1.62, bx, by + 0.77, bz, 0, 0, 0, 0.9),
  ];
  register(mergeGeosSafe(throneGeos), materials.granite, "佛像须弥石座");

  // 莲瓣金座 + 庄严金佛身 + 宝光背屏
  const buddhaGeos: THREE.BufferGeometry[] = [];
  const lotusCup = new THREE.CylinderGeometry(0.68, 0.52, 0.24, 16);
  lotusCup.translate(bx, by + 0.96, bz);
  buddhaGeos.push(applyPlanarBoxUVs(lotusCup, 0.7));
  lotusCup.dispose();

  // 盘坐双膝基座
  const lap = new THREE.CylinderGeometry(0.54, 0.6, 0.34, 16);
  lap.scale(1.15, 1, 0.78);
  lap.translate(bx, by + 1.24, bz + 0.04);
  buddhaGeos.push(applyPlanarBoxUVs(lap, 0.8));
  lap.dispose();

  // 躯干与袈裟
  const torso = new THREE.CylinderGeometry(0.32, 0.44, 0.82, 14);
  torso.translate(bx, by + 1.72, bz);
  buddhaGeos.push(applyPlanarBoxUVs(torso, 0.8));
  torso.dispose();

  // 头部与肉髻
  const head = new THREE.SphereGeometry(0.23, 16, 12);
  head.translate(bx, by + 2.34, bz + 0.02);
  buddhaGeos.push(applyPlanarBoxUVs(head, 0.6));
  head.dispose();

  const ushnisha = new THREE.SphereGeometry(0.1, 12, 10);
  ushnisha.translate(bx, by + 2.57, bz);
  buddhaGeos.push(applyPlanarBoxUVs(ushnisha, 0.4));
  ushnisha.dispose();

  // 背后金色头光背屏
  const halo = new THREE.CylinderGeometry(0.95, 0.95, 0.08, 24);
  halo.rotateX(Math.PI * 0.5);
  halo.translate(bx, by + 2.05, bz - 0.38);
  buddhaGeos.push(applyPlanarBoxUVs(halo, 0.8));
  halo.dispose();

  register(mergeGeosSafe(buddhaGeos), materials.gildedGold, "释迦如来金身造像");

  // 3. 紫檀供案（位于 [0, 0.62, -23.15]，桌面顶面精确等于 Y = 1.50m）
  const [ax, ay, az] = AI_TEMPLE_COORDS.altarTablePos;
  const tableH = AI_TEMPLE_COORDS.altarTableTopY - ay; // 0.88m
  const altarGeos: THREE.BufferGeometry[] = [
    // 案面厚 0.08m -> 顶部 exact Y = ay + tableH = 1.50m
    boxGeo(3.0, 0.08, 0.82, ax, ay + tableH - 0.04, az, 0, 0, 0, 1.0),
    // 牙板围栏
    boxGeo(2.74, 0.14, 0.68, ax, ay + tableH - 0.15, az, 0, 0, 0, 0.9),
    // 四条案腿
    boxGeo(0.14, tableH - 0.08, 0.14, ax - 1.32, ay + (tableH - 0.08) * 0.5, az - 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax + 1.32, ay + (tableH - 0.08) * 0.5, az - 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax - 1.32, ay + (tableH - 0.08) * 0.5, az + 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax + 1.32, ay + (tableH - 0.08) * 0.5, az + 0.28, 0, 0, 0, 0.7),
    // 下层托枨
    boxGeo(2.65, 0.06, 0.56, ax, ay + 0.22, az, 0, 0, 0, 1.0),
  ];
  register(mergeGeosSafe(altarGeos), materials.timberDark, "大殿紫檀供案");

  // 供案前缘金边条饰（不超出桌面）
  register(
    boxGeo(2.86, 0.04, 0.04, ax, ay + tableH - 0.11, az + 0.37, 0, 0, 0, 0.6),
    materials.gildedGold,
    "供案金纹饰条",
  );

  // 4. 东西双立式长明灯台（西灯台 topY = 1.74m 用于点灯交互，东灯台对称置景）
  const standPositions: Array<[number, number, number]> = [
    AI_TEMPLE_COORDS.mainLampStandPos,
    AI_TEMPLE_COORDS.companionLampStandPos,
  ];
  for (let i = 0; i < standPositions.length; i++) {
    const [lx, ly, lz] = standPositions[i];
    const standH = AI_TEMPLE_COORDS.mainLampStandTopY - ly; // 1.12m
    const parts: THREE.BufferGeometry[] = [];
    const base = new THREE.CylinderGeometry(0.24, 0.3, 0.14, 12);
    base.translate(lx, ly + 0.07, lz);
    parts.push(applyPlanarBoxUVs(base, 0.6));
    base.dispose();

    const shaft = new THREE.CylinderGeometry(0.06, 0.085, standH - 0.22, 12);
    shaft.translate(lx, ly + 0.14 + (standH - 0.22) * 0.5, lz);
    parts.push(applyPlanarBoxUVs(shaft, 0.6));
    shaft.dispose();

    // 顶部承盘 topY exact = ly + standH = 1.74m
    const tray = new THREE.CylinderGeometry(0.22, 0.12, 0.08, 14);
    tray.translate(lx, ly + standH - 0.04, lz);
    parts.push(applyPlanarBoxUVs(tray, 0.5));
    tray.dispose();

    register(
      mergeGeosSafe(parts),
      materials.bronze,
      i === 0 ? "长明灯台（点灯交互位）" : "东侧长明灯台",
    );
  }

  // 5. 礼佛蒲团拜垫（位于 [0, 0.62, -21.75]，高度 0.06m）
  const [cx, cy, cz] = AI_TEMPLE_COORDS.worshipCushionPos;
  const cushionBase = new THREE.CylinderGeometry(0.39, 0.42, 0.06, 18);
  cushionBase.translate(cx, cy + 0.03, cz);
  const cushionUv = applyPlanarBoxUVs(cushionBase, 0.6);
  cushionBase.dispose();
  register(cushionUv, materials.timberCrimson, "礼佛蒲团", false);

  const cushionTrim = new THREE.TorusGeometry(0.39, 0.018, 8, 22);
  cushionTrim.rotateX(Math.PI * 0.5);
  cushionTrim.translate(cx, cy + 0.055, cz);
  const trimUv = applyPlanarBoxUVs(cushionTrim, 0.5);
  cushionTrim.dispose();
  register(trimUv, materials.gildedGold, "蒲团金边", false);

  // 6. V6.2 殿内法境丰富化：金漆雕背屏、东西经书供架、案前青铜双烛台、高悬绢丝宫灯
  const screenDarkGeos: THREE.BufferGeometry[] = [
    boxGeo(3.45, 2.95, 0.1, 0, by + 1.48, -25.92, 0, 0, 0, 1.4),
    boxGeo(3.65, 0.18, 0.14, 0, by + 2.98, -25.92, 0, 0, 0, 1.0),
  ];
  for (const sx of [-4.22, 4.22] as const) {
    screenDarkGeos.push(
      boxGeo(0.64, 0.07, 0.88, sx, by + 0.815, -25.15, 0, 0, 0, 0.9),
      boxGeo(0.08, 0.78, 0.08, sx - 0.24, by + 0.39, -25.51, 0, 0, 0, 0.7),
      boxGeo(0.08, 0.78, 0.08, sx + 0.24, by + 0.39, -25.51, 0, 0, 0, 0.7),
      boxGeo(0.08, 0.78, 0.08, sx - 0.24, by + 0.39, -24.79, 0, 0, 0, 0.7),
      boxGeo(0.08, 0.78, 0.08, sx + 0.24, by + 0.39, -24.79, 0, 0, 0, 0.7),
    );
  }
  const lanternSilkGeos: THREE.BufferGeometry[] = [];
  for (const lx of [-2.3, 2.3] as const) {
    for (const lz of [-22.0, -24.4] as const) {
      // 悬索与灯盖位于 Y=3.3~4.8m，远高于行人视线
      screenDarkGeos.push(
        boxGeo(0.025, 1.2, 0.025, lx, 4.18, lz, 0, 0, 0, 0.4),
        boxGeo(0.34, 0.07, 0.34, lx, 3.58, lz, 0, 0, 0, 0.6),
        boxGeo(0.32, 0.06, 0.32, lx, 3.12, lz, 0, 0, 0, 0.6),
      );
      const body = new THREE.CylinderGeometry(0.17, 0.15, 0.4, 12);
      body.translate(lx, 3.35, lz);
      lanternSilkGeos.push(applyPlanarBoxUVs(body, 0.7));
      body.dispose();
    }
  }
  register(mergeGeosSafe(screenDarkGeos), materials.timberDark, "大殿背屏外框经架与宫灯架");
  register(mergeGeosSafe(lanternSilkGeos), materials.lanternSilk, "大雄宝殿暖光绢丝宫灯", false);

  const screenGoldGeos: THREE.BufferGeometry[] = [
    boxGeo(2.96, 2.52, 0.04, 0, by + 1.48, -25.86, 0, 0, 0, 1.2),
    boxGeo(0.4, 0.14, 0.56, -4.22, by + 0.92, -25.15, 0, 0, 0, 0.6),
    boxGeo(0.4, 0.14, 0.56, 4.22, by + 0.92, -25.15, 0, 0, 0, 0.6),
  ];
  register(mergeGeosSafe(screenGoldGeos), materials.gildedGold, "大殿背屏金箔心板与经函");

  // 供案外侧对称铜烛台（位于 ax ± 1.24，远离正中及 ±0.58 净瓶供花区）
  const candlestickGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1.24, 1.24] as const) {
    const cBase = new THREE.CylinderGeometry(0.06, 0.08, 0.06, 10);
    cBase.translate(ax + sx, AI_TEMPLE_COORDS.altarTableTopY + 0.03, az);
    candlestickGeos.push(applyPlanarBoxUVs(cBase, 0.5));
    cBase.dispose();

    const cStem = new THREE.CylinderGeometry(0.02, 0.03, 0.2, 8);
    cStem.translate(ax + sx, AI_TEMPLE_COORDS.altarTableTopY + 0.16, az);
    candlestickGeos.push(applyPlanarBoxUVs(cStem, 0.5));
    cStem.dispose();
  }
  register(mergeGeosSafe(candlestickGeos), materials.bronze, "供案青铜双烛台");

  return {
    group,
    walkableFloor,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建东西配殿组合建筑（空腔围墙 + 敞开中门 + 可步入殿内石地与禅案/供台 + 开放外廊 + 悬山青瓦顶）
 */
export function buildSideHallAssembly(
  side: "west" | "east",
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & { walkableFloor: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = side === "west" ? "west-side-hall-assembly" : "east-side-hall-assembly";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const dir = side === "west" ? 1 : -1; // +1 points toward courtyard (+X) for west hall, -1 for east hall
  const frontWallX = dir === 1 ? -AI_TEMPLE_COORDS.sideHallFrontWallAbsX : AI_TEMPLE_COORDS.sideHallFrontWallAbsX; // ±9.80
  const backWallX = dir === 1 ? -AI_TEMPLE_COORDS.sideHallBackWallAbsX : AI_TEMPLE_COORDS.sideHallBackWallAbsX; // ±12.30
  const hallCenterX = (frontWallX + backWallX) * 0.5; // ±11.05
  const colX = dir === 1 ? -AI_TEMPLE_COORDS.sideHallVerandaColumnX : AI_TEMPLE_COORDS.sideHallVerandaColumnX; // ±8.05
  const zCenter = AI_TEMPLE_COORDS.sideHallZCenter; // -4.2
  const floorY = AI_TEMPLE_COORDS.sideHallFloorY; // 0.24

  const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = castShadow) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    if (cast) shadowCasters.push(m);
    disposables.push(geo);
    return m;
  };

  // 1. 配殿殿内可走青石地台（Y_top = 0.24m，于 |X|=9.66m 齐平外廊，内止于 |X|=12.14, Z∈[-7.25,-1.15] 不与墙砖下碱重叠）
  const interiorFloorCenterX = hallCenterX + dir * 0.15; // ±10.90 -> |X| ∈ [9.66, 12.14]
  const interiorFloorGeo = boxGeo(2.48, 0.24, 6.1, interiorFloorCenterX, floorY * 0.5, zCenter, 0, 0, 0, 1.5);
  const walkableFloor = addPart(
    interiorFloorGeo,
    materials.walkwayStone,
    side === "west" ? "西配殿内殿石地面" : "东配殿内殿石地面",
    false,
  );

  // 2. 空腔围墙下碱（青砖底座：后墙、南北山墙、前檐左右翼墙，留出 Z∈[-5.15, -3.25] 门洞）
  const plinthGeos: THREE.BufferGeometry[] = [
    boxGeo(0.32, 0.72, 6.8, backWallX, 0.36, zCenter, 0, 0, 0, 1.3),
    boxGeo(2.82, 0.72, 0.34, hallCenterX, 0.36, zCenter + 3.22, 0, 0, 0, 1.3),
    boxGeo(2.82, 0.72, 0.34, hallCenterX, 0.36, zCenter - 3.22, 0, 0, 0, 1.3),
    boxGeo(0.32, 0.72, 2.45, frontWallX, 0.36, zCenter + 2.175, 0, 0, 0, 1.3),
    boxGeo(0.32, 0.72, 2.45, frontWallX, 0.36, zCenter - 2.175, 0, 0, 0, 1.3),
  ];
  addPart(mergeGeosSafe(plinthGeos), materials.brickBase, "配殿空腔青砖下碱");

  // 3. 空腔夯土粉墙（含中门上方门楣墙 Y∈[2.52, 3.42]）
  const plasterGeos: THREE.BufferGeometry[] = [
    boxGeo(0.28, 2.7, 6.66, backWallX, 2.07, zCenter, 0, 0, 0, 1.8),
    boxGeo(2.68, 2.7, 0.28, hallCenterX, 2.07, zCenter + 3.22, 0, 0, 0, 1.8),
    boxGeo(2.68, 2.7, 0.28, hallCenterX, 2.07, zCenter - 3.22, 0, 0, 0, 1.8),
    boxGeo(0.28, 2.7, 2.38, frontWallX, 2.07, zCenter + 2.175, 0, 0, 0, 1.8),
    boxGeo(0.28, 2.7, 2.38, frontWallX, 2.07, zCenter - 2.175, 0, 0, 0, 1.8),
    // 门洞上方楣墙
    boxGeo(0.3, 0.9, 1.96, frontWallX, 2.97, zCenter, 0, 0, 0, 1.6),
  ];
  addPart(mergeGeosSafe(plasterGeos), materials.plasterOchre, "配殿空腔粉墙");

  // 4. 临庭院花窗（突出于前壁外沿 ±0.155m，避免共面闪烁）
  const winFrontX = frontWallX + dir * 0.155;
  addPart(
    mergeGeosSafe([
      boxGeo(0.025, 1.38, 1.25, winFrontX, 1.88, zCenter - 2.15, 0, 0, 0, 0.8),
      boxGeo(0.025, 1.38, 1.25, winFrontX, 1.88, zCenter + 2.15, 0, 0, 0, 0.8),
    ]),
    materials.windowPaper,
    "配殿花窗",
    false,
  );

  // 5. 前廊四柱、柱础与入口小门枕石、门框、敞开木门扇、雀替、室内横梁
  const stoneGeos: THREE.BufferGeometry[] = [
    // 入口门框外侧小门枕石（紧贴前墙面与门框，绝对不占用门洞）
    boxGeo(0.22, 0.3, 0.18, frontWallX + dir * 0.2, floorY + 0.15, zCenter - 1.06, 0, 0, 0, 0.7),
    boxGeo(0.22, 0.3, 0.18, frontWallX + dir * 0.2, floorY + 0.15, zCenter + 1.06, 0, 0, 0, 0.7),
  ];
  const timberCrimsonGeos: THREE.BufferGeometry[] = [
    // 前廊檐枋
    boxGeo(0.24, 0.28, 7.2, colX, 3.15, zCenter, 0, 0, 0, 1.2),
    // 门框左右抱框与上槛（净门宽 1.90m, 净高 2.24m）
    boxGeo(0.34, 2.28, 0.14, frontWallX, floorY + 1.14, zCenter - 0.98, 0, 0, 0, 1.0),
    boxGeo(0.34, 2.28, 0.14, frontWallX, floorY + 1.14, zCenter + 0.98, 0, 0, 0, 1.0),
    boxGeo(0.36, 0.16, 2.12, frontWallX, floorY + 2.24, zCenter, 0, 0, 0, 1.0),
    // 两扇向内敞开的朱红木门扇（收贴于门洞南北两侧，保留 1.65m 以上清晰通道）
    boxGeo(0.76, 2.12, 0.08, frontWallX - dir * 0.44, floorY + 1.06, zCenter - 0.92, 0, dir * 0.16, 0, 1.0),
    boxGeo(0.76, 2.12, 0.08, frontWallX - dir * 0.44, floorY + 1.06, zCenter + 0.92, 0, -dir * 0.16, 0, 1.0),
  ];

  for (const cz of AI_TEMPLE_COORDS.sideHallVerandaColumnZs) {
    const drum = new THREE.CylinderGeometry(0.2, 0.23, 0.16, 12);
    drum.translate(colX, 0.32, cz);
    stoneGeos.push(applyPlanarBoxUVs(drum, 0.7));
    drum.dispose();

    const shaft = new THREE.CylinderGeometry(0.14, 0.16, 2.68, 12);
    shaft.translate(colX, 0.4 + 1.34, cz);
    timberCrimsonGeos.push(applyPlanarBoxUVs(shaft, 1.0));
    shaft.dispose();

    // 贯穿外廊与内殿的横枋木梁 + 前廊柱头雀替
    timberCrimsonGeos.push(
      boxGeo(4.2, 0.2, 0.18, (backWallX + colX) * 0.5, 3.12, cz, 0, 0, 0, 1.0),
      boxGeo(0.16, 0.18, 0.24, colX, 2.94, cz - 0.24, 0, 0, 0, 0.6),
      boxGeo(0.16, 0.18, 0.24, colX, 2.94, cz + 0.24, 0, 0, 0, 0.6),
    );
  }
  addPart(mergeGeosSafe(stoneGeos), materials.granite, "配殿柱础与门枕石");
  addPart(mergeGeosSafe(timberCrimsonGeos), materials.timberCrimson, "配殿朱红廊柱门框与梁架");

  // 6. 殿内天花望板与镂空花窗木格、供案、背屏、角落差异化经案与殿内宫灯
  const altarX = dir === 1 ? -AI_TEMPLE_COORDS.sideHallAltarAbsX : AI_TEMPLE_COORDS.sideHallAltarAbsX;
  const cushionX = dir === 1 ? -AI_TEMPLE_COORDS.sideHallCushionAbsX : AI_TEMPLE_COORDS.sideHallCushionAbsX;
  const muntinX = frontWallX + dir * 0.178;

  const darkWoodGeos: THREE.BufferGeometry[] = [
    // 室内天花板
    boxGeo(2.45, 0.1, 6.4, hallCenterX, 3.36, zCenter, 0, 0, 0, 1.6),
    // 门楣竖匾框板
    boxGeo(0.06, 0.34, 1.08, frontWallX + dir * 0.175, floorY + 2.52, zCenter, 0, 0, 0, 0.8),
    // 镂空花窗木框与细格
    ...([-2.15, 2.15] as const).flatMap((offZ) => [
      boxGeo(0.035, 0.08, 1.36, muntinX, 2.57, zCenter + offZ, 0, 0, 0, 0.7),
      boxGeo(0.035, 0.08, 1.36, muntinX, 1.19, zCenter + offZ, 0, 0, 0, 0.7),
      boxGeo(0.035, 1.44, 0.08, muntinX, 1.88, zCenter + offZ - 0.64, 0, 0, 0, 0.7),
      boxGeo(0.035, 1.44, 0.08, muntinX, 1.88, zCenter + offZ + 0.64, 0, 0, 0, 0.7),
      boxGeo(0.025, 0.035, 1.24, muntinX, 2.1, zCenter + offZ, 0, 0, 0, 0.6),
      boxGeo(0.025, 0.035, 1.24, muntinX, 1.66, zCenter + offZ, 0, 0, 0, 0.6),
      boxGeo(0.025, 1.32, 0.035, muntinX, 1.88, zCenter + offZ - 0.3, 0, 0, 0, 0.6),
      boxGeo(0.025, 1.32, 0.035, muntinX, 1.88, zCenter + offZ + 0.3, 0, 0, 0, 0.6),
    ]),
    // 殿内紫檀供案（桌面高 Y = 0.24 + 0.84 = 1.08m）
    boxGeo(0.62, 0.07, 1.5, altarX, floorY + 0.805, zCenter, 0, 0, 0, 0.9),
    boxGeo(0.52, 0.1, 1.34, altarX, floorY + 0.72, zCenter, 0, 0, 0, 0.8),
    boxGeo(0.09, 0.77, 0.09, altarX - 0.22, floorY + 0.385, zCenter - 0.64, 0, 0, 0, 0.6),
    boxGeo(0.09, 0.77, 0.09, altarX + 0.22, floorY + 0.385, zCenter - 0.64, 0, 0, 0, 0.6),
    boxGeo(0.09, 0.77, 0.09, altarX - 0.22, floorY + 0.385, zCenter + 0.64, 0, 0, 0, 0.6),
    boxGeo(0.09, 0.77, 0.09, altarX + 0.22, floorY + 0.385, zCenter + 0.64, 0, 0, 0, 0.6),
    // 供案背后禅意屏风框
    boxGeo(0.06, 2.05, 1.64, altarX - dir * 0.34, floorY + 1.025, zCenter, 0, 0, 0, 1.1),
  ];

  // 东西配殿差异化角落小案（西：北角祖师经案；东：南角净瓶茶案）
  const standX = side === "west" ? -11.78 : 11.78;
  const standZ = side === "west" ? -6.55 : -1.85;
  darkWoodGeos.push(
    boxGeo(0.58, 0.06, 0.82, standX, floorY + 0.76, standZ, 0, 0, 0, 0.8),
    boxGeo(0.07, 0.73, 0.07, standX - 0.22, floorY + 0.365, standZ - 0.33, 0, 0, 0, 0.6),
    boxGeo(0.07, 0.73, 0.07, standX + 0.22, floorY + 0.365, standZ - 0.33, 0, 0, 0, 0.6),
    boxGeo(0.07, 0.73, 0.07, standX - 0.22, floorY + 0.365, standZ + 0.33, 0, 0, 0, 0.6),
    boxGeo(0.07, 0.73, 0.07, standX + 0.22, floorY + 0.365, standZ + 0.33, 0, 0, 0, 0.6),
  );

  // 殿内两盏悬垂绢丝宫灯（位于 Y=2.68m 高处，悬杆挂于天花）
  const sideLanternGeos: THREE.BufferGeometry[] = [];
  for (const lz of [zCenter - 1.55, zCenter + 1.55]) {
    darkWoodGeos.push(
      boxGeo(0.02, 0.56, 0.02, hallCenterX, 3.1, lz, 0, 0, 0, 0.4),
      boxGeo(0.24, 0.05, 0.24, hallCenterX, 2.84, lz, 0, 0, 0, 0.5),
      boxGeo(0.22, 0.05, 0.22, hallCenterX, 2.5, lz, 0, 0, 0, 0.5),
    );
    const lb = new THREE.CylinderGeometry(0.12, 0.1, 0.3, 12);
    lb.translate(hallCenterX, 2.67, lz);
    sideLanternGeos.push(applyPlanarBoxUVs(lb, 0.6));
    lb.dispose();
  }
  addPart(mergeGeosSafe(darkWoodGeos), materials.timberDark, "配殿内殿天花窗棂背屏与经案");
  addPart(mergeGeosSafe(sideLanternGeos), materials.lanternSilk, "配殿暖光绢丝宫灯", false);

  // 供案上金身莲台小型龛座、背屏金框、门匾金边、鎏金门钉
  const altarTopY = floorY + 0.84;
  const goldShrineGeos: THREE.BufferGeometry[] = [
    boxGeo(0.04, 0.38, 1.14, frontWallX + dir * 0.16, floorY + 2.52, zCenter, 0, 0, 0, 0.7),
    boxGeo(0.03, 1.75, 1.34, altarX - dir * 0.31, floorY + 1.05, zCenter, 0, 0, 0, 1.0),
  ];
  for (const rowY of [floorY + 0.72, floorY + 1.18, floorY + 1.64]) {
    goldShrineGeos.push(
      boxGeo(0.05, 0.045, 0.045, frontWallX - dir * 0.44, rowY, zCenter - 0.88, 0, dir * 0.16, 0, 0.4),
      boxGeo(0.05, 0.045, 0.045, frontWallX - dir * 0.44, rowY, zCenter + 0.88, 0, -dir * 0.16, 0, 0.4),
    );
  }
  if (side === "west") {
    goldShrineGeos.push(boxGeo(0.32, 0.1, 0.44, standX, floorY + 0.84, standZ, 0, 0, 0, 0.5));
  }
  const baseSeat = new THREE.CylinderGeometry(0.2, 0.24, 0.16, 12);
  baseSeat.translate(altarX - dir * 0.04, altarTopY + 0.08, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(baseSeat, 0.5));
  baseSeat.dispose();

  const figure = new THREE.CylinderGeometry(0.11, 0.15, 0.34, 12);
  figure.translate(altarX - dir * 0.04, altarTopY + 0.33, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(figure, 0.5));
  figure.dispose();

  const halo = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16);
  halo.rotateZ(Math.PI * 0.5);
  halo.translate(altarX - dir * 0.16, altarTopY + 0.42, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(halo, 0.5));
  halo.dispose();
  addPart(mergeGeosSafe(goldShrineGeos), materials.gildedGold, "配殿佛龛金像与金饰");

  // 供案前小铜香炉 + 东角铜花瓶 / 西角木鱼法器
  const bronzeGeos: THREE.BufferGeometry[] = [];
  const censerBowl = new THREE.CylinderGeometry(0.09, 0.07, 0.1, 12);
  censerBowl.translate(altarX + dir * 0.16, altarTopY + 0.05, zCenter);
  bronzeGeos.push(applyPlanarBoxUVs(censerBowl, 0.4));
  censerBowl.dispose();
  if (side === "east") {
    const cornerVase = new THREE.CylinderGeometry(0.06, 0.085, 0.26, 12);
    cornerVase.translate(standX, floorY + 0.92, standZ);
    bronzeGeos.push(applyPlanarBoxUVs(cornerVase, 0.4));
    cornerVase.dispose();
  }
  addPart(mergeGeosSafe(bronzeGeos), materials.bronze, "配殿铜香炉与陈设法器");

  // 殿内禅修蒲团拜垫
  const zafuGeo = new THREE.CylinderGeometry(0.32, 0.35, 0.06, 16);
  zafuGeo.translate(cushionX, floorY + 0.03, zCenter);
  addPart(applyPlanarBoxUVs(zafuGeo, 0.5), materials.timberCrimson, "配殿禅修蒲团", false);
  zafuGeo.dispose();

  // 7. 悬山双坡屋顶
  const ridgeX = (hallCenterX + colX) * 0.5 - dir * 0.45;
  const roofGeos: THREE.BufferGeometry[] = [
    boxGeo(3.2, 0.14, 7.9, ridgeX + dir * 1.4, 3.65, zCenter, 0, 0, dir * -0.34, 1.6),
    boxGeo(2.8, 0.14, 7.9, ridgeX - dir * 1.25, 3.72, zCenter, 0, 0, dir * 0.34, 1.6),
  ];
  addPart(mergeGeosSafe(roofGeos), materials.roofTileGrey, "配殿悬山灰瓦顶");
  addPart(boxGeo(0.18, 0.18, 7.95, ridgeX, 4.24, zCenter, 0, 0, 0, 1.1), materials.ridgeTrim, "配殿屋脊");

  return {
    group,
    walkableFloor,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建前院「鼓楼 / 钟楼」两层重檐亭楼
 */
export function buildBellDrumPavilionAssembly(
  kind: "drum" | "bell",
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly {
  const group = new THREE.Group();
  const [px, py, pz] =
    kind === "drum" ? AI_TEMPLE_COORDS.drumPavilionPos : AI_TEMPLE_COORDS.bellPavilionPos;
  group.name = kind === "drum" ? "forecourt-drum-pavilion" : "forecourt-bell-pavilion";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = castShadow) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    if (cast) shadowCasters.push(m);
    disposables.push(geo);
  };

  // 石砌台基 + 夯土底层底座
  add(boxGeo(2.26, 0.32, 2.26, px, py + 0.16, pz, 0, 0, 0, 1.2), materials.granite, "钟鼓楼石砌台基");
  add(boxGeo(1.96, 1.72, 1.96, px, py + 1.18, pz, 0, 0, 0, 1.5), materials.brickBase, "钟鼓楼青砖基座");

  // 四角朱柱 + 雀替托木 + 二层木构楼亭围栏
  const crimsonParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-0.82, 0.82]) {
      const col = new THREE.CylinderGeometry(0.11, 0.13, 3.3, 12);
      col.translate(px + sx, py + 2.0, pz + sz);
      crimsonParts.push(applyPlanarBoxUVs(col, 0.9));
      col.dispose();
    }
  }
  crimsonParts.push(
    boxGeo(1.9, 0.22, 1.9, px, py + 2.15, pz, 0, 0, 0, 1.0),
    boxGeo(1.75, 0.24, 1.75, px, py + 3.58, pz, 0, 0, 0, 1.0),
    boxGeo(1.72, 0.16, 0.08, px, py + 2.52, pz + 0.82, 0, 0, 0, 0.8),
    boxGeo(1.72, 0.16, 0.08, px, py + 2.52, pz - 0.82, 0, 0, 0, 0.8),
    boxGeo(0.08, 0.16, 1.72, px - 0.82, py + 2.52, pz, 0, 0, 0, 0.8),
    boxGeo(0.08, 0.16, 1.72, px + 0.82, py + 2.52, pz, 0, 0, 0, 0.8),
  );
  add(mergeGeosSafe(crimsonParts), materials.timberCrimson, "钟鼓楼朱柱木构与栏杆");

  // 前檐悬灯笼（丝绸暖灯）
  const lanternCap = boxGeo(0.22, 0.05, 0.22, px, py + 2.12, pz + 1.06, 0, 0, 0, 0.5);
  add(lanternCap, materials.timberDark, "钟鼓楼檐灯盖", false);
  const lanternSilk = new THREE.CylinderGeometry(0.11, 0.09, 0.26, 10);
  lanternSilk.translate(px, py + 1.96, pz + 1.06);
  add(applyPlanarBoxUVs(lanternSilk, 0.5), materials.lanternSilk, "钟鼓楼檐下宫灯", false);
  lanternSilk.dispose();

  // 内部可见法器：大红堂鼓 或 青铜梵钟
  if (kind === "drum") {
    const drum = new THREE.CylinderGeometry(0.46, 0.46, 0.72, 16);
    drum.rotateZ(Math.PI * 0.5);
    drum.translate(px, py + 2.86, pz);
    add(applyPlanarBoxUVs(drum, 0.7), materials.timberCrimson, "鼓楼大鼓");
    drum.dispose();
  } else {
    const bell = new THREE.CylinderGeometry(0.24, 0.42, 0.78, 16);
    bell.translate(px, py + 2.92, pz);
    add(applyPlanarBoxUVs(bell, 0.7), materials.bronze, "钟楼青铜梵钟");
    bell.dispose();
  }

  // 重檐四角攒尖屋顶 + 金色宝顶
  const lowerEave = new THREE.ConeGeometry(1.92, 0.62, 4);
  lowerEave.rotateY(Math.PI * 0.25);
  lowerEave.translate(px, py + 2.52, pz);
  const upperRoof = new THREE.ConeGeometry(1.72, 1.25, 4);
  upperRoof.rotateY(Math.PI * 0.25);
  upperRoof.translate(px, py + 4.35, pz);
  add(
    mergeGeosSafe([applyPlanarBoxUVs(lowerEave, 1.4), applyPlanarBoxUVs(upperRoof, 1.4)]),
    materials.roofTileGrey,
    "钟鼓楼重檐攒尖顶",
  );
  lowerEave.dispose();
  upperRoof.dispose();

  const finial = new THREE.CylinderGeometry(0.03, 0.14, 0.34, 10);
  finial.translate(px, py + 5.1, pz);
  add(applyPlanarBoxUVs(finial, 0.4), materials.gildedGold, "钟鼓楼金色宝顶");
  finial.dispose();

  return {
    group,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建「红木祈愿架」（位于古柏旁 [-2.85, 0, 2.35]，横梁下缘精确高度 topHookY = 1.48m）
 */
export function buildWishingRackAssembly(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly {
  const group = new THREE.Group();
  group.name = "forecourt-wishing-rack";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];
  const [rx, ry, rz] = AI_TEMPLE_COORDS.wishingRackPos;
  const hookY = AI_TEMPLE_COORDS.wishingRackHookTopY; // 1.48m

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    shadowCasters.push(m);
    disposables.push(geo);
  };

  // 石质抱鼓柱脚
  add(
    mergeGeosSafe([
      boxGeo(0.28, 0.16, 0.36, rx - 0.54, ry + 0.08, rz, 0, 0, 0, 0.6),
      boxGeo(0.28, 0.16, 0.36, rx + 0.54, ry + 0.08, rz, 0, 0, 0, 0.6),
    ]),
    materials.granite,
    "祈愿架青石柱脚",
  );

  // 双柱 + 上横梁（横梁下缘位于 y = 1.48m）+ 上额枋
  add(
    mergeGeosSafe([
      boxGeo(0.11, 1.72, 0.11, rx - 0.54, ry + 1.02, rz, 0, 0, 0, 0.8),
      boxGeo(0.11, 1.72, 0.11, rx + 0.54, ry + 1.02, rz, 0, 0, 0, 0.8),
      // 主挂牌横梁（中心 1.51m，厚 0.06m -> 下缘精确 1.48m）
      boxGeo(1.18, 0.06, 0.08, rx, hookY + 0.03, rz, 0, 0, 0, 0.9),
      // 顶枋
      boxGeo(1.32, 0.1, 0.12, rx, hookY + 0.38, rz, 0, 0, 0, 0.9),
    ]),
    materials.timberCrimson,
    "祈愿架红木框架",
  );

  // 顶部小青瓦挡雨檐
  add(
    mergeGeosSafe([
      boxGeo(1.48, 0.06, 0.38, rx, hookY + 0.48, rz + 0.12, 0.28, 0, 0, 1.0),
      boxGeo(1.48, 0.06, 0.38, rx, hookY + 0.48, rz - 0.12, -0.28, 0, 0, 1.0),
    ]),
    materials.roofTileGrey,
    "祈愿架小青瓦檐",
  );

  // 左右两侧两枚原有旧愿牌作为自然景物（中间区间留空给交互悬挂）
  for (const offsetX of [-0.38, 0.36]) {
    add(
      boxGeo(0.11, 0.24, 0.02, rx + offsetX, hookY - 0.18, rz, 0, 0.12, 0.03, 0.4),
      materials.timberDark,
      "祈愿架既有木牌",
    );
  }

  return {
    group,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建中庭竹石休憩庭院设施（石桌/石凳/太湖石/莲花水钵/石长凳）
 */
export function buildRestCourtyardPropsAssembly(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly {
  const group = new THREE.Group();
  group.name = "middle-rest-courtyard-props";
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    shadowCasters.push(m);
    disposables.push(geo);
  };

  // 1. 西庭八角青石茶桌与四张石鼓凳
  const [tx, ty, tz] = AI_TEMPLE_COORDS.restTablePos;
  const tableGeos: THREE.BufferGeometry[] = [];
  const top = new THREE.CylinderGeometry(0.58, 0.56, 0.09, 8);
  top.translate(tx, ty + 0.7, tz);
  tableGeos.push(applyPlanarBoxUVs(top, 0.8));
  top.dispose();

  const leg = new THREE.CylinderGeometry(0.2, 0.28, 0.66, 8);
  leg.translate(tx, ty + 0.33, tz);
  tableGeos.push(applyPlanarBoxUVs(leg, 0.7));
  leg.dispose();

  for (const [sx, sz] of [
    [-0.9, 0],
    [0.9, 0],
    [0, -0.9],
    [0, 0.9],
  ]) {
    const stool = new THREE.CylinderGeometry(0.21, 0.19, 0.42, 10);
    stool.translate(tx + sx, ty + 0.21, tz + sz);
    tableGeos.push(applyPlanarBoxUVs(stool, 0.6));
    stool.dispose();
  }
  add(mergeGeosSafe(tableGeos), materials.granite, "西庭八角青石茶桌与石凳");

  // 2. 东西两侧太湖石景（组合异形山石）
  const rockGeos: THREE.BufferGeometry[] = [];
  for (const [rx, ry, rz] of [
    AI_TEMPLE_COORDS.restRockWestPos,
    AI_TEMPLE_COORDS.restRockEastPos,
  ]) {
    const rBase = new THREE.DodecahedronGeometry(0.65, 1);
    rBase.scale(1.15, 0.78, 0.95);
    rBase.translate(rx, ry + 0.42, rz);
    rockGeos.push(applyPlanarBoxUVs(rBase, 1.0));
    rBase.dispose();

    const rPeak = new THREE.DodecahedronGeometry(0.45, 1);
    rPeak.scale(0.82, 1.45, 0.76);
    rPeak.rotateZ(0.18);
    rPeak.translate(rx + 0.18, ry + 1.08, rz - 0.1);
    rockGeos.push(applyPlanarBoxUVs(rPeak, 1.0));
    rPeak.dispose();
  }
  add(mergeGeosSafe(rockGeos), materials.bluestone, "东西庭院太湖石景");

  // 3. 东庭莲花水钵与石长凳
  const [lx, ly, lz] = AI_TEMPLE_COORDS.lotusPoolEastPos;
  const poolGeos: THREE.BufferGeometry[] = [
    // 四边围框
    boxGeo(2.38, 0.36, 0.2, lx, ly + 0.18, lz - 0.82, 0, 0, 0, 1.0),
    boxGeo(2.38, 0.36, 0.2, lx, ly + 0.18, lz + 0.82, 0, 0, 0, 1.0),
    boxGeo(0.2, 0.36, 1.44, lx - 1.09, ly + 0.18, lz, 0, 0, 0, 1.0),
    boxGeo(0.2, 0.36, 1.44, lx + 1.09, ly + 0.18, lz, 0, 0, 0, 1.0),
    // 池底
    boxGeo(2.05, 0.08, 1.5, lx, ly + 0.04, lz, 0, 0, 0, 1.2),
  ];
  // 东庭歇脚石凳
  const [bx, by, bz] = AI_TEMPLE_COORDS.gardenBenchEastPos;
  poolGeos.push(
    boxGeo(1.48, 0.09, 0.48, bx, by + 0.42, bz, 0, 0, 0, 1.0),
    boxGeo(0.18, 0.38, 0.36, bx - 0.5, by + 0.19, bz, 0, 0, 0, 0.8),
    boxGeo(0.18, 0.38, 0.36, bx + 0.5, by + 0.19, bz, 0, 0, 0, 0.8),
  );
  add(mergeGeosSafe(poolGeos), materials.granite, "东庭莲花水钵与石长凳");

  // 水面（静水光泽材质）
  const waterGeo = boxGeo(1.98, 0.03, 1.44, lx, ly + 0.25, lz, 0, 0, 0, 1.2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2f433d,
    roughness: 0.12,
    metalness: 0.25,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.receiveShadow = true;
  waterMesh.name = "东庭水钵镜面";
  group.add(waterMesh);
  disposables.push(waterGeo);

  // 水面铜莲花装饰
  const lotusGeo = new THREE.CylinderGeometry(0.18, 0.08, 0.12, 10);
  lotusGeo.translate(lx, ly + 0.31, lz);
  add(applyPlanarBoxUVs(lotusGeo, 0.4), materials.bronze, "水钵铜莲花");
  lotusGeo.dispose();

  return {
    group,
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
      waterMat.dispose();
    },
  };
}

/**
 * 交互道具 1：燃亮酥油莲花长明灯（局部底面精确贴合 y=0，安放至灯台 topY=1.74m）
 */
export function createButterLampProp(): {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
  pointLight: THREE.PointLight;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "ritual-butter-lamp";

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc99c43,
    roughness: 0.32,
    metalness: 0.82,
  });
  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xf0d68a,
    roughness: 0.55,
    metalness: 0.02,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffd275,
  });

  // 底座与莲瓣盏身（minY = 0）
  const baseGeo = new THREE.CylinderGeometry(0.085, 0.105, 0.06, 14);
  baseGeo.translate(0, 0.03, 0);
  const stemGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.08, 12);
  stemGeo.translate(0, 0.1, 0);
  const bowlGeo = new THREE.CylinderGeometry(0.12, 0.065, 0.08, 16);
  bowlGeo.translate(0, 0.17, 0);
  const oilGeo = new THREE.CylinderGeometry(0.102, 0.102, 0.02, 14);
  oilGeo.translate(0, 0.205, 0);
  const flameGeo = new THREE.ConeGeometry(0.026, 0.09, 10);
  flameGeo.translate(0, 0.26, 0);

  const baseMesh = new THREE.Mesh(baseGeo, brassMat);
  const stemMesh = new THREE.Mesh(stemGeo, brassMat);
  const bowlMesh = new THREE.Mesh(bowlGeo, brassMat);
  const oilMesh = new THREE.Mesh(oilGeo, waxMat);
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  baseMesh.castShadow = true;
  bowlMesh.castShadow = true;

  const pointLight = new THREE.PointLight(0xffb454, 1.85, 7.5, 1.7);
  pointLight.position.set(0, 0.33, 0);

  group.add(baseMesh, stemMesh, bowlMesh, oilMesh, flameMesh, pointLight);

  return {
    group,
    flameMesh,
    pointLight,
    dispose: () => {
      baseGeo.dispose();
      stemGeo.dispose();
      bowlGeo.dispose();
      oilGeo.dispose();
      flameGeo.dispose();
      brassMat.dispose();
      waxMat.dispose();
      flameMat.dispose();
    },
  };
}

/**
 * 交互道具 2：青瓷净瓶供莲（局部底面精确贴合 y=0，置放于供案 topY=1.50m）
 */
export function createFlowerOfferingProp(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "ritual-flower-vase";

  const vaseMat = new THREE.MeshStandardMaterial({
    color: 0x7d9e90,
    roughness: 0.22,
    metalness: 0.06,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x3b633c,
    roughness: 0.72,
    metalness: 0.02,
  });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xe69aae,
    roughness: 0.45,
    metalness: 0.02,
  });
  const stamenMat = new THREE.MeshStandardMaterial({
    color: 0xe8be54,
    roughness: 0.4,
    metalness: 0.1,
  });

  // 瓶体轮廓 LatheGeometry（minY = 0）
  const vasePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.11, 0.1),
    new THREE.Vector2(0.095, 0.19),
    new THREE.Vector2(0.042, 0.27),
    new THREE.Vector2(0.056, 0.33),
    new THREE.Vector2(0.04, 0.33),
  ];
  const vaseGeo = new THREE.LatheGeometry(vasePts, 18);
  const vaseMesh = new THREE.Mesh(vaseGeo, vaseMat);
  vaseMesh.castShadow = true;
  group.add(vaseMesh);

  const extraGeos: THREE.BufferGeometry[] = [vaseGeo];
  const flowerOffsets: Array<[number, number, number, number]> = [
    [0, 0.49, 0, 1.0],
    [-0.08, 0.43, 0.05, 0.82],
    [0.08, 0.44, -0.04, 0.84],
  ];

  for (const [fx, fy, fz, sc] of flowerOffsets) {
    const stemGeo = new THREE.CylinderGeometry(0.009, 0.011, fy - 0.28, 8);
    stemGeo.translate(fx * 0.5, 0.28 + (fy - 0.28) * 0.5, fz * 0.5);
    const stemMesh = new THREE.Mesh(stemGeo, stemMat);
    group.add(stemMesh);
    extraGeos.push(stemGeo);

    // 6片莲瓣
    for (let p = 0; p < 6; p++) {
      const ang = (p / 6) * Math.PI * 2;
      const pGeo = new THREE.ConeGeometry(0.024 * sc, 0.075 * sc, 6);
      pGeo.scale(1, 1, 0.55);
      pGeo.rotateX(0.65);
      pGeo.rotateY(ang);
      pGeo.translate(fx + Math.sin(ang) * 0.022 * sc, fy, fz + Math.cos(ang) * 0.022 * sc);
      const pMesh = new THREE.Mesh(pGeo, petalMat);
      pMesh.castShadow = true;
      group.add(pMesh);
      extraGeos.push(pGeo);
    }

    const centerGeo = new THREE.SphereGeometry(0.022 * sc, 10, 8);
    centerGeo.translate(fx, fy + 0.015 * sc, fz);
    group.add(new THREE.Mesh(centerGeo, stamenMat));
    extraGeos.push(centerGeo);
  }

  return {
    group,
    dispose: () => {
      for (const g of extraGeos) g.dispose();
      vaseMat.dispose();
      stemMat.dispose();
      petalMat.dispose();
      stamenMat.dispose();
    },
  };
}

/**
 * 交互道具 3：三柱清香 + 轻烟袅袅（局部底面精确贴合 y=0，插入宝鼎香炉口内）
 */
export function createIncenseOfferingProp(): {
  group: THREE.Group;
  wisps: THREE.Mesh[];
  emberMeshes: THREE.Mesh[];
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "ritual-incense-bundle";

  const stickMat = new THREE.MeshStandardMaterial({
    color: 0x8f6b47,
    roughness: 0.78,
  });
  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
  });
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xe6e8eb,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const stickGeo = new THREE.CylinderGeometry(0.007, 0.008, 0.34, 8);
  stickGeo.translate(0, 0.17, 0);
  const emberGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const wispGeo = new THREE.SphereGeometry(0.032, 8, 8);

  const offsets: Array<[number, number, number]> = [
    [0, 0, 0],
    [-0.045, 0.02, -0.04],
    [0.045, -0.02, 0.04],
  ];
  const emberMeshes: THREE.Mesh[] = [];
  const wisps: THREE.Mesh[] = [];

  offsets.forEach(([ox, oz, tilt], idx) => {
    const holder = new THREE.Group();
    holder.position.set(ox, 0, oz);
    holder.rotation.z = tilt;

    const stick = new THREE.Mesh(stickGeo, stickMat);
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.set(0, 0.342, 0);
    holder.add(stick, ember);
    emberMeshes.push(ember);
    group.add(holder);

    for (let w = 0; w < 3; w++) {
      const wisp = new THREE.Mesh(wispGeo, wispMat);
      wisp.position.set(ox, 0.38 + w * 0.16, oz);
      wisp.userData.phase = idx * 1.4 + w * 0.9;
      wisp.userData.baseX = ox;
      wisp.userData.baseZ = oz;
      group.add(wisp);
      wisps.push(wisp);
    }
  });

  return {
    group,
    wisps,
    emberMeshes,
    dispose: () => {
      stickGeo.dispose();
      emberGeo.dispose();
      wispGeo.dispose();
      stickMat.dispose();
      emberMat.dispose();
      wispMat.dispose();
    },
  };
}

/**
 * 交互道具 4：朱漆金边祈愿木牌（顶部挂绳枢轴精确 y=0，挂载至祈愿架横梁 hookY=1.48m）
 */
export function createWishingPlaqueProp(slotIndex = 0): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = `ritual-wishing-plaque-${slotIndex}`;

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x9b241d,
    roughness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa73726,
    roughness: 0.5,
    metalness: 0.05,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9b363,
    roughness: 0.32,
    metalness: 0.65,
  });

  // 挂绳 y: 0 -> -0.07
  const cordGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.075, 6);
  cordGeo.translate(0, -0.038, 0);
  // 木牌主身 y: -0.07 -> -0.27
  const boardGeo = new THREE.BoxGeometry(0.115, 0.2, 0.018);
  boardGeo.translate(0, -0.17, 0);
  // 牌顶金帽
  const capGeo = new THREE.BoxGeometry(0.125, 0.022, 0.024);
  capGeo.translate(0, -0.075, 0);
  // 下垂流苏 y: -0.27 -> -0.35
  const tasselGeo = new THREE.ConeGeometry(0.014, 0.085, 8);
  tasselGeo.translate(0, -0.312, 0);

  const cord = new THREE.Mesh(cordGeo, cordMat);
  const board = new THREE.Mesh(boardGeo, woodMat);
  const cap = new THREE.Mesh(capGeo, goldMat);
  const tassel = new THREE.Mesh(tasselGeo, cordMat);
  board.castShadow = true;

  group.add(cord, board, cap, tassel);

  return {
    group,
    dispose: () => {
      cordGeo.dispose();
      boardGeo.dispose();
      capGeo.dispose();
      tasselGeo.dispose();
      cordMat.dispose();
      woodMat.dispose();
      goldMat.dispose();
    },
  };
}
