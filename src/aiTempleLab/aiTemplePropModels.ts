import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import { buildTempleBuildingFromSpec } from "@/aiTempleLab/architecture/templeBuildingAssembler";
import {
  buildPavilionV7Spec,
  buildSideHallV7Spec,
  MAIN_HALL_V7_SPEC,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type {
  BuiltTempleArchitectureStats,
  TempleBuildingSpec,
} from "@/aiTempleLab/architecture/templeArchitectureTypes";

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
  if (!nonIdx.attributes.uv1) {
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  }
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
  lodNodes?: THREE.LOD[];
  stats?: BuiltTempleArchitectureStats;
  dispose: () => void;
};

/**
 * 构建 V7.0「大雄宝殿」主殿建筑外壳（放入 main-hall 插槽内，支持整体替换或卸载）
 * - 基于真实清代重檐歇山五开间大殿规范 `MAIN_HALL_V7_SPEC` 生成：
 *   举折曲线屋面 + 翼角飞檐起翘 + 实例化筒瓦/瓦当/滴水 + LOD30m 切换 + 抬梁式内构梁架 + 斗拱集群 + 梭柱/柱础
 * - 局部坐标原点对应世界 [0, 0.60, -23.6]，正门净宽 X ∈ [-2.1, +2.1] 敞开通达大殿内坛
 */
export function buildMainHallArchitectureShell(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
  spec: TempleBuildingSpec = MAIN_HALL_V7_SPEC,
): BuiltCompositeAssembly & {
  lodNodes: THREE.LOD[];
  walkableFloors: THREE.Object3D[];
  stats: BuiltTempleArchitectureStats;
} {
  const built = buildTempleBuildingFromSpec(spec, materials, castShadow);
  // Reset group transform so wrapper in aiTempleArchitecture slot manager owns anchor placement
  built.group.position.set(0, 0, 0);
  built.group.rotation.set(0, 0, 0);
  built.group.name = `${spec.id}-shell`;

  return {
    group: built.group,
    shadowCasters: built.shadowCasters,
    lodNodes: built.lodNodes,
    walkableFloors: built.walkableFloors,
    stats: built.stats,
    dispose: built.dispose,
  };
}

/**
 * 构建大雄宝殿内坛固定神圣法器与可走地面（与 main-hall 建筑插槽解耦，保障交互锚点与地面高度绝对一致）
 */
export function buildMainHallSanctuaryEnsemble(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & {
  walkableFloor: THREE.Mesh;
  setFallbackFloorVisible: (visible: boolean) => void;
} {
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

  // 1. 回退内坛金砖地面（仅在主殿插槽被卸载或外部替换时显示，避免与主殿自带完整室内地面重合闪烁）
  const interiorFloorGeo = boxGeo(
    12.24,
    0.04,
    6.58,
    0,
    AI_TEMPLE_COORDS.mainHallInteriorFloorY - 0.02,
    -23.62,
    0,
    0,
    0,
    1.6,
  );
  const walkableFloor = register(
    interiorFloorGeo,
    materials.interiorFloor,
    "大雄宝殿内坛金砖地面（回退代理）",
    false,
  );
  walkableFloor.visible = false;

  // 2. 须弥莲座佛像（位于 [0, 0.62, -25.1] · V7.0 多层车削须弥座与莲瓣金座）
  const [bx, by, bz] = AI_TEMPLE_COORDS.buddhaStatuePos;
  const throneGeos: THREE.BufferGeometry[] = [
    boxGeo(2.28, 0.18, 1.82, bx, by + 0.09, bz, 0, 0, 0, 1.0),
    boxGeo(2.04, 0.24, 1.62, bx, by + 0.3, bz, 0, 0, 0, 0.95),
    // 须弥束腰
    boxGeo(1.72, 0.28, 1.36, bx, by + 0.56, bz, 0, 0, 0, 0.85),
    // 上枋叠涩挑檐
    boxGeo(1.94, 0.08, 1.54, bx, by + 0.74, bz, 0, 0, 0, 0.85),
    boxGeo(2.12, 0.1, 1.68, bx, by + 0.83, bz, 0, 0, 0, 0.9),
  ];
  register(mergeGeosSafe(throneGeos), materials.granite, "佛像须弥石座");

  // 仰覆双层莲瓣金座 + 螺髻垂袍释迦如来金身 + 双重宝光背屏
  const buddhaGeos: THREE.BufferGeometry[] = [];
  const lotusProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.72, 0),
    new THREE.Vector2(0.62, 0.07),
    new THREE.Vector2(0.52, 0.13),
    new THREE.Vector2(0.66, 0.22),
    new THREE.Vector2(0.74, 0.28),
    new THREE.Vector2(0.58, 0.31),
    new THREE.Vector2(0.01, 0.31),
  ];
  const lotusLathe = new THREE.LatheGeometry(lotusProfile, 20);
  lotusLathe.translate(bx, by + 0.88, bz);
  buddhaGeos.push(applyPlanarBoxUVs(lotusLathe, 0.7));
  lotusLathe.dispose();

  // 莲台四周立体仰莲瓣环
  for (let p = 0; p < 16; p++) {
    const ang = (p / 16) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.14, 8, 6);
    petal.scale(0.65, 1.15, 0.35);
    petal.rotateX(0.32);
    petal.rotateY(ang);
    petal.translate(
      bx + Math.sin(ang) * 0.66,
      by + 1.1,
      bz + Math.cos(ang) * 0.66,
    );
    buddhaGeos.push(applyPlanarBoxUVs(petal, 0.4));
    petal.dispose();
  }

  // 结跏趺坐双膝与垂袍褶皱
  const lapProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.64, 0),
    new THREE.Vector2(0.66, 0.14),
    new THREE.Vector2(0.54, 0.34),
    new THREE.Vector2(0.34, 0.4),
    new THREE.Vector2(0.01, 0.4),
  ];
  const lap = new THREE.LatheGeometry(lapProfile, 20);
  lap.scale(1.16, 1.0, 0.8);
  lap.translate(bx, by + 1.16, bz + 0.04);
  buddhaGeos.push(applyPlanarBoxUVs(lap, 0.8));
  lap.dispose();

  // 车削躯干与通肩袈裟轮廓
  const torsoProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.42, 0),
    new THREE.Vector2(0.36, 0.25),
    new THREE.Vector2(0.34, 0.52),
    new THREE.Vector2(0.42, 0.72),
    new THREE.Vector2(0.35, 0.84),
    new THREE.Vector2(0.16, 0.92),
    new THREE.Vector2(0.01, 0.92),
  ];
  const torso = new THREE.LatheGeometry(torsoProfile, 18);
  torso.scale(1.06, 1.0, 0.74);
  torso.translate(bx, by + 1.46, bz);
  buddhaGeos.push(applyPlanarBoxUVs(torso, 0.8));
  torso.dispose();

  // 垂臂施定印/触地印轮廓
  for (const side of [-1, 1] as const) {
    const arm = new THREE.CylinderGeometry(0.085, 0.095, 0.52, 10);
    arm.rotateZ(side * 0.26);
    arm.rotateX(0.24);
    arm.translate(bx + side * 0.38, by + 1.72, bz + 0.11);
    buddhaGeos.push(applyPlanarBoxUVs(arm, 0.5));
    arm.dispose();
  }

  // 佛首与肉髻螺发
  const head = new THREE.SphereGeometry(0.225, 18, 14);
  head.scale(0.95, 1.08, 0.96);
  head.translate(bx, by + 2.52, bz + 0.03);
  buddhaGeos.push(applyPlanarBoxUVs(head, 0.6));
  head.dispose();

  const ushnisha = new THREE.SphereGeometry(0.105, 12, 10);
  ushnisha.translate(bx, by + 2.75, bz + 0.01);
  buddhaGeos.push(applyPlanarBoxUVs(ushnisha, 0.4));
  ushnisha.dispose();

  // 双重宝光背屏（头光圆盘 + 外圈浮雕环）
  const halo = new THREE.CylinderGeometry(0.96, 0.96, 0.07, 28);
  halo.rotateX(Math.PI * 0.5);
  halo.translate(bx, by + 2.18, bz - 0.38);
  buddhaGeos.push(applyPlanarBoxUVs(halo, 0.8));
  halo.dispose();

  const haloRim = new THREE.TorusGeometry(0.98, 0.045, 10, 32);
  haloRim.translate(bx, by + 2.18, bz - 0.35);
  buddhaGeos.push(applyPlanarBoxUVs(haloRim, 0.6));
  haloRim.dispose();

  register(mergeGeosSafe(buddhaGeos), materials.gildedGold, "释迦如来金身造像");

  // 3. 紫檀供案（位于 [0, 0.62, -23.15]，桌面顶面精确等于 Y = 1.50m）
  const [ax, ay, az] = AI_TEMPLE_COORDS.altarTablePos;
  const tableH = AI_TEMPLE_COORDS.altarTableTopY - ay; // 0.88m
  const altarGeos: THREE.BufferGeometry[] = [
    // 案面厚 0.08m -> 顶部 exact Y = ay + tableH = 1.50m
    boxGeo(3.04, 0.08, 0.84, ax, ay + tableH - 0.04, az, 0, 0, 0, 1.0),
    // 镂雕束腰牙板围栏
    boxGeo(2.76, 0.14, 0.68, ax, ay + tableH - 0.15, az, 0, 0, 0, 0.9),
    // 四条案腿与内翻马蹄足
    boxGeo(0.14, tableH - 0.08, 0.14, ax - 1.32, ay + (tableH - 0.08) * 0.5, az - 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax + 1.32, ay + (tableH - 0.08) * 0.5, az - 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax - 1.32, ay + (tableH - 0.08) * 0.5, az + 0.28, 0, 0, 0, 0.7),
    boxGeo(0.14, tableH - 0.08, 0.14, ax + 1.32, ay + (tableH - 0.08) * 0.5, az + 0.28, 0, 0, 0, 0.7),
    // 下层罗锅枨与矮老花牙
    boxGeo(2.68, 0.06, 0.56, ax, ay + 0.22, az, 0, 0, 0, 1.0),
    boxGeo(0.08, 0.42, 0.08, ax - 0.72, ay + 0.44, az + 0.26, 0, 0, 0, 0.6),
    boxGeo(0.08, 0.42, 0.08, ax + 0.72, ay + 0.44, az + 0.26, 0, 0, 0, 0.6),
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
    setFallbackFloorVisible: (visible: boolean) => {
      walkableFloor.visible = visible;
    },
    shadowCasters,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建 V7.0 东西配殿组合建筑（由 V7.0 参数化悬山建筑引擎生成真实屋面、斗拱、柱础、棂窗 + 殿内禅案/供台/宫灯法境）
 */
export function buildSideHallAssembly(
  side: "west" | "east",
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & {
  walkableFloor: THREE.Object3D;
  lodNodes: THREE.LOD[];
  stats: BuiltTempleArchitectureStats;
} {
  const group = new THREE.Group();
  group.name = side === "west" ? "west-side-hall-assembly" : "east-side-hall-assembly";
  const disposables: THREE.BufferGeometry[] = [];

  const archBuilt = buildTempleBuildingFromSpec(
    buildSideHallV7Spec(side),
    materials,
    castShadow,
  );
  group.add(archBuilt.group);

  const shadowCasters: THREE.Object3D[] = [...archBuilt.shadowCasters];
  const walkableFloor = archBuilt.walkableFloors[0];

  const dir = side === "west" ? 1 : -1;
  const frontWallX =
    dir === 1
      ? -AI_TEMPLE_COORDS.sideHallFrontWallAbsX
      : AI_TEMPLE_COORDS.sideHallFrontWallAbsX;
  const backWallX =
    dir === 1
      ? -AI_TEMPLE_COORDS.sideHallBackWallAbsX
      : AI_TEMPLE_COORDS.sideHallBackWallAbsX;
  const hallCenterX = (frontWallX + backWallX) * 0.5;
  const zCenter = AI_TEMPLE_COORDS.sideHallZCenter;
  const floorY = AI_TEMPLE_COORDS.sideHallFloorY;

  const addPart = (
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

  // 殿内紫檀供案、背屏、角落差异化经案与殿内悬垂宫灯（建筑壳体与屋面已由 V7.0 建筑引擎生成）
  const altarX =
    dir === 1
      ? -AI_TEMPLE_COORDS.sideHallAltarAbsX
      : AI_TEMPLE_COORDS.sideHallAltarAbsX;
  const cushionX =
    dir === 1
      ? -AI_TEMPLE_COORDS.sideHallCushionAbsX
      : AI_TEMPLE_COORDS.sideHallCushionAbsX;

  const darkWoodGeos: THREE.BufferGeometry[] = [
    // 门楣竖匾框板
    boxGeo(0.06, 0.34, 1.08, frontWallX + dir * 0.175, floorY + 2.52, zCenter, 0, 0, 0, 0.8),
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

  // 殿内两盏悬垂绢丝宫灯（位于 Y=2.67m 高处，悬杆挂于屋架横梁）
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
  addPart(mergeGeosSafe(darkWoodGeos), materials.timberDark, "配殿内殿供案背屏经案与灯架");
  addPart(mergeGeosSafe(sideLanternGeos), materials.lanternSilk, "配殿暖光绢丝宫灯", false);

  // 供案上车削金身莲台小型龛座、背屏金箔、门匾金边
  const altarTopY = floorY + 0.84;
  const goldShrineGeos: THREE.BufferGeometry[] = [
    boxGeo(0.04, 0.38, 1.14, frontWallX + dir * 0.16, floorY + 2.52, zCenter, 0, 0, 0, 0.7),
    boxGeo(0.03, 1.75, 1.34, altarX - dir * 0.31, floorY + 1.05, zCenter, 0, 0, 0, 1.0),
  ];
  if (side === "west") {
    goldShrineGeos.push(boxGeo(0.32, 0.1, 0.44, standX, floorY + 0.84, standZ, 0, 0, 0, 0.5));
  }
  const sideLotus = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.19, 0.08),
      new THREE.Vector2(0.23, 0.16),
      new THREE.Vector2(0.01, 0.16),
    ],
    14,
  );
  sideLotus.translate(altarX - dir * 0.04, altarTopY, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(sideLotus, 0.5));
  sideLotus.dispose();

  const figure = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.14, 0.18),
      new THREE.Vector2(0.11, 0.32),
      new THREE.Vector2(0.09, 0.44),
      new THREE.Vector2(0.01, 0.46),
    ],
    14,
  );
  figure.translate(altarX - dir * 0.04, altarTopY + 0.15, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(figure, 0.5));
  figure.dispose();

  const halo = new THREE.CylinderGeometry(0.25, 0.25, 0.035, 18);
  halo.rotateZ(Math.PI * 0.5);
  halo.translate(altarX - dir * 0.16, altarTopY + 0.44, zCenter);
  goldShrineGeos.push(applyPlanarBoxUVs(halo, 0.5));
  halo.dispose();
  addPart(mergeGeosSafe(goldShrineGeos), materials.gildedGold, "配殿佛龛金像与金饰");

  // 供案前小铜香炉 + 东角铜花瓶
  const bronzeGeos: THREE.BufferGeometry[] = [];
  const censerBowl = new THREE.CylinderGeometry(0.09, 0.07, 0.1, 12);
  censerBowl.translate(altarX + dir * 0.16, altarTopY + 0.05, zCenter);
  bronzeGeos.push(applyPlanarBoxUVs(censerBowl, 0.4));
  censerBowl.dispose();
  if (side === "east") {
    const cornerVase = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.07, 0),
        new THREE.Vector2(0.09, 0.1),
        new THREE.Vector2(0.045, 0.2),
        new THREE.Vector2(0.068, 0.27),
      ],
      14,
    );
    cornerVase.translate(standX, floorY + 0.79, standZ);
    bronzeGeos.push(applyPlanarBoxUVs(cornerVase, 0.4));
    cornerVase.dispose();
  }
  addPart(mergeGeosSafe(bronzeGeos), materials.bronze, "配殿铜香炉与陈设法器");

  // 殿内禅修蒲团拜垫
  const zafuGeo = new THREE.CylinderGeometry(0.32, 0.35, 0.06, 16);
  zafuGeo.translate(cushionX, floorY + 0.03, zCenter);
  addPart(applyPlanarBoxUVs(zafuGeo, 0.5), materials.timberCrimson, "配殿禅修蒲团", false);
  zafuGeo.dispose();

  return {
    group,
    walkableFloor,
    shadowCasters,
    lodNodes: archBuilt.lodNodes,
    stats: archBuilt.stats,
    dispose: () => {
      archBuilt.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建 V7.0 前院「鼓楼 / 钟楼」两层重檐四角攒尖楼阁
 */
export function buildBellDrumPavilionAssembly(
  kind: "drum" | "bell",
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & {
  lodNodes: THREE.LOD[];
  stats: BuiltTempleArchitectureStats;
} {
  const group = new THREE.Group();
  const [px, py, pz] =
    kind === "drum" ? AI_TEMPLE_COORDS.drumPavilionPos : AI_TEMPLE_COORDS.bellPavilionPos;
  group.name = kind === "drum" ? "forecourt-drum-pavilion" : "forecourt-bell-pavilion";
  const disposables: THREE.BufferGeometry[] = [];

  const archBuilt = buildTempleBuildingFromSpec(
    buildPavilionV7Spec(kind),
    materials,
    castShadow,
  );
  group.add(archBuilt.group);
  const shadowCasters: THREE.Object3D[] = [...archBuilt.shadowCasters];

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = castShadow) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    if (cast) shadowCasters.push(m);
    disposables.push(geo);
  };

  // 前檐悬灯笼（丝绸暖灯）
  const lanternCap = boxGeo(0.22, 0.05, 0.22, px, py + 2.12, pz + 1.06, 0, 0, 0, 0.5);
  add(lanternCap, materials.timberDark, "钟鼓楼檐灯盖", false);
  const lanternSilk = new THREE.CylinderGeometry(0.11, 0.09, 0.26, 10);
  lanternSilk.translate(px, py + 1.96, pz + 1.06);
  add(applyPlanarBoxUVs(lanternSilk, 0.5), materials.lanternSilk, "钟鼓楼檐下宫灯", false);
  lanternSilk.dispose();

  // 二层开放楼亭内部法器：车削大红堂鼓 或 车削青铜梵钟
  if (kind === "drum") {
    const drumBarrel = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.36),
        new THREE.Vector2(0.38, -0.36),
        new THREE.Vector2(0.49, -0.14),
        new THREE.Vector2(0.51, 0),
        new THREE.Vector2(0.49, 0.14),
        new THREE.Vector2(0.38, 0.36),
        new THREE.Vector2(0.01, 0.36),
      ],
      18,
    );
    drumBarrel.rotateZ(Math.PI * 0.5);
    drumBarrel.translate(px, py + 2.88, pz);
    add(applyPlanarBoxUVs(drumBarrel, 0.7), materials.timberCrimson, "鼓楼堂鼓");
    drumBarrel.dispose();

    // 鼓架托座
    add(
      mergeGeosSafe([
        boxGeo(0.68, 0.1, 0.14, px, py + 2.38, pz - 0.26, 0, 0, 0, 0.5),
        boxGeo(0.68, 0.1, 0.14, px, py + 2.38, pz + 0.26, 0, 0, 0, 0.5),
        boxGeo(0.1, 0.32, 0.1, px - 0.22, py + 2.52, pz - 0.22, 0, 0, 0, 0.5),
        boxGeo(0.1, 0.32, 0.1, px + 0.22, py + 2.52, pz + 0.22, 0, 0, 0, 0.5),
      ]),
      materials.timberDark,
      "鼓楼鼓架",
    );
  } else {
    const bellBody = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.44, 0),
        new THREE.Vector2(0.39, 0.16),
        new THREE.Vector2(0.33, 0.42),
        new THREE.Vector2(0.28, 0.64),
        new THREE.Vector2(0.22, 0.76),
        new THREE.Vector2(0.08, 0.8),
        new THREE.Vector2(0.01, 0.82),
      ],
      18,
    );
    bellBody.translate(px, py + 2.56, pz);
    add(applyPlanarBoxUVs(bellBody, 0.7), materials.bronze, "钟楼青铜梵钟");
    bellBody.dispose();
  }

  return {
    group,
    shadowCasters,
    lodNodes: archBuilt.lodNodes,
    stats: archBuilt.stats,
    dispose: () => {
      archBuilt.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 构建 V7.0「红木祈愿架」（位于古柏旁 [-2.85, 0, 2.35]，横梁下缘精确高度 topHookY = 1.48m）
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
      boxGeo(0.28, 0.16, 0.38, rx - 0.54, ry + 0.08, rz, 0, 0, 0, 0.6),
      boxGeo(0.28, 0.16, 0.38, rx + 0.54, ry + 0.08, rz, 0, 0, 0, 0.6),
    ]),
    materials.granite,
    "祈愿架青石柱脚",
  );

  // 圆柱双立柱 + 雀替 + 上横梁（横梁下缘精确 1.48m）+ 上额枋
  const colL = new THREE.CylinderGeometry(0.052, 0.06, 1.72, 12);
  colL.translate(rx - 0.54, ry + 1.02, rz);
  const colR = new THREE.CylinderGeometry(0.052, 0.06, 1.72, 12);
  colR.translate(rx + 0.54, ry + 1.02, rz);
  add(
    mergeGeosSafe([
      applyPlanarBoxUVs(colL, 0.7),
      applyPlanarBoxUVs(colR, 0.7),
      // 主挂牌横梁（中心 1.51m，厚 0.06m -> 下缘精确 1.48m）
      boxGeo(1.2, 0.06, 0.08, rx, hookY + 0.03, rz, 0, 0, 0, 0.9),
      // 顶枋与花牙托木
      boxGeo(1.36, 0.1, 0.12, rx, hookY + 0.38, rz, 0, 0, 0, 0.9),
      boxGeo(0.18, 0.12, 0.08, rx - 0.42, hookY + 0.3, rz, 0, 0, 0, 0.6),
      boxGeo(0.18, 0.12, 0.08, rx + 0.42, hookY + 0.3, rz, 0, 0, 0, 0.6),
    ]),
    materials.timberCrimson,
    "祈愿架红木框架",
  );
  colL.dispose();
  colR.dispose();

  // 顶部举折微弧小青瓦挡雨檐 + 屋脊瓦垄
  const tileGeos: THREE.BufferGeometry[] = [
    boxGeo(1.52, 0.045, 0.42, rx, hookY + 0.49, rz + 0.14, 0.3, 0, 0, 1.0),
    boxGeo(1.52, 0.045, 0.42, rx, hookY + 0.49, rz - 0.14, -0.3, 0, 0, 1.0),
  ];
  for (let i = -3; i <= 3; i++) {
    const barrel = new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6);
    barrel.rotateX(Math.PI * 0.5 + 0.3);
    barrel.translate(rx + i * 0.22, hookY + 0.515, rz + 0.14);
    tileGeos.push(applyPlanarBoxUVs(barrel, 0.5));
    barrel.dispose();

    const barrelBack = new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6);
    barrelBack.rotateX(Math.PI * 0.5 - 0.3);
    barrelBack.translate(rx + i * 0.22, hookY + 0.515, rz - 0.14);
    tileGeos.push(applyPlanarBoxUVs(barrelBack, 0.5));
    barrelBack.dispose();
  }
  add(mergeGeosSafe(tileGeos), materials.roofTileGrey, "祈愿架小青瓦檐");
  add(boxGeo(1.56, 0.07, 0.08, rx, hookY + 0.57, rz, 0, 0, 0, 0.7), materials.ridgeTrim, "祈愿架脊线");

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
