import * as THREE from "three";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import type { AiTempleBuildingSlotId } from "@/aiTempleLab/aiTempleSpatialConfig";
import { AI_TEMPLE_COORDS, type AiTempleZoneSpec } from "@/aiTempleLab/aiTempleSpatialZones";
import {
  buildGuanyinHallV73Spec,
  buildMainHallStandaloneV72Spec,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { TempleBuildingSpec } from "@/aiTempleLab/architecture/templeArchitectureTypes";
import type {
  CollisionProxy,
  GroundSurfaceZone,
  SpatialSceneCollisionConfig,
} from "@/spatial/spatialCollisionConfig";
import type { SpatialPathNode } from "@/spatial/spatialSceneConfig";

export type TempleMultiBuildingPlacement = {
  buildingId: string;
  slotId: AiTempleBuildingSlotId;
  spec: TempleBuildingSpec;
  anchorPosition: [number, number, number];
  anchorRotationYDeg: number;
  courtyardRelation: string;
};

export const MAIN_HALL_V73_PLACEMENT: TempleMultiBuildingPlacement = (() => {
  const spec = buildMainHallStandaloneV72Spec();
  return {
    buildingId: spec.id,
    slotId: "main-hall",
    spec,
    anchorPosition: [...spec.anchorPosition],
    anchorRotationYDeg: spec.anchorRotationYDeg,
    courtyardRelation: "中轴北端核心正殿，坐北朝南，接引东西礼敬主轴。",
  };
})();

export const GUANYIN_HALL_V73_PLACEMENT: TempleMultiBuildingPlacement = (() => {
  const anchorPosition: [number, number, number] = [19.5, 0, -14.5];
  const anchorRotationYDeg = -90;
  const spec = buildGuanyinHallV73Spec({
    anchorPosition,
    anchorRotationYDeg,
  });
  return {
    buildingId: spec.id,
    slotId: "guanyin-hall",
    spec,
    anchorPosition,
    anchorRotationYDeg,
    courtyardRelation: "东侧偏殿，坐东朝西面向中庭广场，通过青石东西支道与大雄宝殿广场相连。",
  };
})();

export const V73_DUAL_HALL_PLACEMENTS: readonly TempleMultiBuildingPlacement[] = [
  MAIN_HALL_V73_PLACEMENT,
  GUANYIN_HALL_V73_PLACEMENT,
];

/**
 * Matches Three.js Y-axis rotation convention `Euler(0, degToRad(yawDeg), 0)`.
 */
export function localToWorldXZ(
  lx: number,
  lz: number,
  placement: Pick<TempleMultiBuildingPlacement, "anchorPosition" | "anchorRotationYDeg">,
): [number, number] {
  const rad = (placement.anchorRotationYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    Number((placement.anchorPosition[0] + lx * cos + lz * sin).toFixed(4)),
    Number((placement.anchorPosition[2] - lx * sin + lz * cos).toFixed(4)),
  ];
}

export function localRectToWorldBounds(
  minLX: number,
  maxLX: number,
  minLZ: number,
  maxLZ: number,
  placement: Pick<TempleMultiBuildingPlacement, "anchorPosition" | "anchorRotationYDeg">,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const corners: Array<[number, number]> = [
    localToWorldXZ(minLX, minLZ, placement),
    localToWorldXZ(maxLX, minLZ, placement),
    localToWorldXZ(minLX, maxLZ, placement),
    localToWorldXZ(maxLX, maxLZ, placement),
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [wx, wz] of corners) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  return { minX, maxX, minZ, maxZ };
}

function localBoxProxy(
  id: string,
  label: string,
  category: "wall" | "building" | "pillar" | "obstacle" | "step",
  lx: number,
  ly: number,
  lz: number,
  size: [number, number, number],
  placement: Pick<TempleMultiBuildingPlacement, "anchorPosition" | "anchorRotationYDeg">,
): CollisionProxy {
  const [wx, wz] = localToWorldXZ(lx, lz, placement);
  return {
    id,
    label,
    kind: "box",
    category,
    center: [wx, Number((placement.anchorPosition[1] + ly).toFixed(4)), wz],
    size,
    rotationYDeg: placement.anchorRotationYDeg,
    isTestProxy: true,
  };
}

function localCylinderProxy(
  id: string,
  label: string,
  category: "pillar" | "obstacle",
  lx: number,
  lz: number,
  radius: number,
  minYOffset: number,
  maxYOffset: number,
  placement: Pick<TempleMultiBuildingPlacement, "anchorPosition" | "anchorRotationYDeg">,
): CollisionProxy {
  const [wx, wz] = localToWorldXZ(lx, lz, placement);
  return {
    id,
    label,
    kind: "cylinder",
    category,
    center: [wx, wz],
    radius,
    minY: placement.anchorPosition[1] + minYOffset,
    maxY: placement.anchorPosition[1] + maxYOffset,
    isTestProxy: true,
  };
}

function makePlanarBoxGeo(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  tileMeters = 1.2,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.translate(x, y, z);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.05, tileMeters);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = pos.getX(i) * inv;
      uvs[i * 2 + 1] = pos.getZ(i) * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = pos.getZ(i) * inv;
      uvs[i * 2 + 1] = pos.getY(i) * inv;
    } else {
      uvs[i * 2] = pos.getX(i) * inv;
      uvs[i * 2 + 1] = pos.getY(i) * inv;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  return geo;
}

/**
 * 构建观音殿内殿圣境陈设（均使用建筑局部坐标并整体挂入建筑安置变换下）：
 * 汉白玉莲台 + 贴金观自在菩萨立像与背光 + 雕花木屏 + 紫檀供案 + 青瓷净瓶/铜炉 + 礼敬蒲团
 */
export function buildGuanyinHallSanctuaryEnsemble(
  placement: TempleMultiBuildingPlacement,
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): {
  group: THREE.Group;
  walkableFloor: THREE.Mesh;
  shadowCasters: THREE.Object3D[];
  dispose: () => void;
} {
  const { spec } = placement;
  const group = new THREE.Group();
  group.name = "guanyin-hall-sanctuary-ensemble";
  group.position.set(...placement.anchorPosition);
  group.rotation.y = THREE.MathUtils.degToRad(placement.anchorRotationYDeg);

  const floorY = spec.stylobateHeight + spec.interior.floorTopOffsetY; // 0.44m
  const disposables: THREE.BufferGeometry[] = [];
  const shadowCasters: THREE.Object3D[] = [];

  const register = (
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

  // Fallback interior walkable floor (hidden when parametric hall is mounted)
  const fallbackGeo = makePlanarBoxGeo(
    spec.interior.clearWidth,
    0.04,
    spec.interior.clearDepth,
    0,
    floorY - 0.02,
    -0.02,
    1.6,
  );
  const walkableFloor = register(
    fallbackGeo,
    materials.interiorFloor,
    "观音殿内殿金砖地面（回退代理）",
    false,
  );
  walkableFloor.visible = false;

  // 1. Stone lotus pedestal (local [0, floorY, -2.05])
  const pedestalParts: THREE.BufferGeometry[] = [
    makePlanarBoxGeo(1.74, 0.16, 1.38, 0, floorY + 0.08, -2.05, 0.9),
    makePlanarBoxGeo(1.5, 0.22, 1.18, 0, floorY + 0.27, -2.05, 0.9),
    makePlanarBoxGeo(1.28, 0.24, 0.96, 0, floorY + 0.5, -2.05, 0.8),
    makePlanarBoxGeo(1.56, 0.12, 1.24, 0, floorY + 0.68, -2.05, 0.85),
  ];
  for (const part of pedestalParts) {
    register(part, materials.granite, "观音宝座须弥莲台");
  }

  // 2. Gilded standing Guanyin statue + lotus base + leaf-shaped mandorla halo (distinct from seated Buddha)
  const statueParts: THREE.BufferGeometry[] = [];
  const lotusGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.56, 0),
      new THREE.Vector2(0.46, 0.08),
      new THREE.Vector2(0.58, 0.18),
      new THREE.Vector2(0.42, 0.24),
      new THREE.Vector2(0.01, 0.24),
    ],
    20,
  ).toNonIndexed();
  lotusGeo.translate(0, floorY + 0.74, -2.05);
  statueParts.push(lotusGeo);

  const robeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.38, 0),
      new THREE.Vector2(0.31, 0.45),
      new THREE.Vector2(0.24, 0.92),
      new THREE.Vector2(0.28, 1.18),
      new THREE.Vector2(0.22, 1.32),
      new THREE.Vector2(0.11, 1.4),
      new THREE.Vector2(0.01, 1.4),
    ],
    18,
  ).toNonIndexed();
  robeGeo.scale(1.02, 1.0, 0.78);
  robeGeo.translate(0, floorY + 0.98, -2.05);
  statueParts.push(robeGeo);

  // Arms holding willow/vase pose
  const leftArm = new THREE.CylinderGeometry(0.062, 0.072, 0.44, 10).toNonIndexed();
  leftArm.rotateZ(0.28);
  leftArm.rotateX(0.32);
  leftArm.translate(-0.27, floorY + 1.98, -1.94);
  statueParts.push(leftArm);

  const rightArm = new THREE.CylinderGeometry(0.062, 0.072, 0.42, 10).toNonIndexed();
  rightArm.rotateZ(-0.22);
  rightArm.rotateX(0.42);
  rightArm.translate(0.26, floorY + 2.02, -1.92);
  statueParts.push(rightArm);

  // Head & tall Baoguan floral crown
  const headGeo = new THREE.SphereGeometry(0.165, 16, 12).toNonIndexed();
  headGeo.scale(0.92, 1.08, 0.94);
  headGeo.translate(0, floorY + 2.52, -2.03);
  statueParts.push(headGeo);

  const crownGeo = new THREE.CylinderGeometry(0.12, 0.145, 0.2, 12).toNonIndexed();
  crownGeo.translate(0, floorY + 2.72, -2.03);
  statueParts.push(crownGeo);

  // Boat-shaped aureole backing halo
  const haloRing = new THREE.TorusGeometry(0.76, 0.04, 10, 28).toNonIndexed();
  haloRing.scale(0.88, 1.32, 1);
  haloRing.translate(0, floorY + 2.1, -2.36);
  statueParts.push(haloRing);

  const haloDisc = new THREE.CylinderGeometry(0.72, 0.72, 0.04, 24).toNonIndexed();
  haloDisc.rotateX(Math.PI * 0.5);
  haloDisc.scale(0.86, 1.28, 1);
  haloDisc.translate(0, floorY + 2.1, -2.38);
  statueParts.push(haloDisc);

  for (let i = 0; i < statueParts.length; i++) {
    register(statueParts[i], materials.gildedGold, `观音圣像构件-${i}`);
  }

  // 3. Carved backing screen behind statue (local [0, floorY, -2.68])
  register(
    makePlanarBoxGeo(2.85, 2.55, 0.1, 0, floorY + 1.28, -2.68, 1.3),
    materials.timberDark,
    "观音殿背屏木框",
  );
  register(
    makePlanarBoxGeo(2.38, 2.12, 0.04, 0, floorY + 1.28, -2.62, 1.1),
    materials.gildedGold,
    "观音殿背屏金箔心板",
    false,
  );

  // 4. Altar table flush on interior floor (local [0, floorY, -0.65], height 0.84m)
  const tableH = 0.84;
  const altarParts = [
    makePlanarBoxGeo(2.24, 0.07, 0.72, 0, floorY + tableH - 0.035, -0.65, 1.0),
    makePlanarBoxGeo(2.02, 0.12, 0.58, 0, floorY + tableH - 0.13, -0.65, 0.9),
    makePlanarBoxGeo(0.11, tableH - 0.07, 0.11, -0.96, floorY + (tableH - 0.07) * 0.5, -0.88, 0.7),
    makePlanarBoxGeo(0.11, tableH - 0.07, 0.11, 0.96, floorY + (tableH - 0.07) * 0.5, -0.88, 0.7),
    makePlanarBoxGeo(0.11, tableH - 0.07, 0.11, -0.96, floorY + (tableH - 0.07) * 0.5, -0.42, 0.7),
    makePlanarBoxGeo(0.11, tableH - 0.07, 0.11, 0.96, floorY + (tableH - 0.07) * 0.5, -0.42, 0.7),
  ];
  for (let i = 0; i < altarParts.length; i++) {
    register(altarParts[i], materials.timberDark, `观音殿供案-${i}`);
  }

  // Incense censer & twin lotus vases atop altar table (y = floorY + tableH)
  const altarTopY = floorY + tableH;
  const censerGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.22, 12).toNonIndexed();
  censerGeo.translate(0, altarTopY + 0.11, -0.65);
  register(censerGeo, materials.bronze, "观音殿案头铜炉");

  for (const sx of [-0.68, 0.68] as const) {
    const vaseGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.24, 10).toNonIndexed();
    vaseGeo.translate(sx, altarTopY + 0.12, -0.65);
    register(vaseGeo, materials.gildedGold, `观音殿净瓶-${sx > 0 ? "e" : "w"}`);
  }

  // 5. Worship cushion (local [0, floorY, 0.55])
  const cushionGeo = new THREE.CylinderGeometry(0.36, 0.39, 0.06, 16).toNonIndexed();
  cushionGeo.translate(0, floorY + 0.03, 0.55);
  register(cushionGeo, materials.timberCrimson, "观音殿拜垫", false);

  // 6. Soft warm interior sanctuary point light (no redundant shadow map overhead)
  const interiorLight = new THREE.PointLight(0xffdfb6, 1.9, 10.5, 1.45);
  interiorLight.position.set(0, floorY + 2.65, -0.75);
  interiorLight.castShadow = false;
  group.add(interiorLight);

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
 * V7.3 双建筑空间分区定义：
 * 严格按「内殿 -> 台阶 -> 月台/台基 -> 连通广场」从内向外排序，确保位置标签与地面反馈准确。
 */
export const AI_TEMPLE_DUAL_V73_ZONES: AiTempleZoneSpec[] = (() => {
  const gInterior = localRectToWorldBounds(-4.72, 4.72, -3.02, 3.02, GUANYIN_HALL_V73_PLACEMENT);
  const gStairs = localRectToWorldBounds(-1.75, 1.75, 5.95, 7.32, GUANYIN_HALL_V73_PLACEMENT);
  const gTerrace = localRectToWorldBounds(-6.2, 6.2, -3.9, 6.0, GUANYIN_HALL_V73_PLACEMENT);

  return [
    {
      id: "zone-main-hall-interior",
      label: "大雄宝殿 · 殿内圣境",
      kind: "main-hall-interior",
      bounds: { minX: -6.12, maxX: 6.12, minZ: -26.91, maxZ: -20.33 },
      baseElevationY: AI_TEMPLE_COORDS.mainHallInteriorFloorY,
      description: "庄严宏阔 · 重檐大殿与五开间抬梁藻井",
    },
    {
      id: "zone-guanyin-hall-interior",
      label: "观音殿 · 殿内静境",
      kind: "main-hall-interior",
      bounds: gInterior,
      baseElevationY: 0.44,
      description: "清净慈悲 · 三开间单檐歇山与净瓶莲台",
    },
    {
      id: "zone-v72-stairs",
      label: "大雄宝殿丹陛石阶",
      kind: "forecourt",
      bounds: { minX: -2.55, maxX: 2.55, minZ: -17.42, maxZ: -15.55 },
      baseElevationY: 0.3,
      description: "花岗岩四级踏步 · 外广场与须弥月台之阶梯连接",
    },
    {
      id: "zone-v73-guanyin-stairs",
      label: "观音殿花岗岩三阶",
      kind: "forecourt",
      bounds: gStairs,
      baseElevationY: 0.28,
      description: "三踏御阶 · 广场青石支道升入观音殿前廊台基",
    },
    {
      id: "zone-main-terrace",
      label: "大雄宝殿须弥月台",
      kind: "main-terrace",
      bounds: { minX: -8.8, maxX: 8.8, minZ: -27.6, maxZ: -17.4 },
      baseElevationY: AI_TEMPLE_COORDS.mainTerraceElevationY,
      description: "大殿环殿月台 · 望柱石栏与前檐廊柱列",
    },
    {
      id: "zone-v73-guanyin-terrace",
      label: "观音殿台基前廊",
      kind: "main-terrace",
      bounds: gTerrace,
      baseElevationY: 0.42,
      description: "单檐歇山深前廊 · 俯瞰中庭青石广场",
    },
    {
      id: "zone-v73-central-courtyard",
      label: "双殿连通青石广场",
      kind: "front-plaza",
      bounds: { minX: -14.2, maxX: 25.2, minZ: -30.4, maxZ: -3.8 },
      baseElevationY: 0,
      description: "V7.3 双建筑体系开阔中轴广场 · 贯通大雄宝殿与观音殿",
    },
  ];
})();

export const AI_TEMPLE_DUAL_V73_PATH_NODES: SpatialPathNode[] = (() => {
  const [gFootX, gFootZ] = localToWorldXZ(0, 7.9, GUANYIN_HALL_V73_PLACEMENT);
  const [gPorchX, gPorchZ] = localToWorldXZ(0, 4.4, GUANYIN_HALL_V73_PLACEMENT);
  const [gIntX, gIntZ] = localToWorldXZ(0, 1.35, GUANYIN_HALL_V73_PLACEMENT);

  return [
    {
      id: "v73-plaza-overview",
      label: "双殿全景广场",
      role: "entrance",
      position: [-1.8, 1.62, -6.2],
      yawDeg: -24,
      pitchDeg: 3.5,
      connectedIds: ["v73-main-stair-foot", "v73-guanyin-stair-foot"],
    },
    {
      id: "v73-main-stair-foot",
      label: "大雄宝殿石阶前",
      role: "waypoint",
      position: [0, 1.62, -14.6],
      yawDeg: 0,
      pitchDeg: 4,
      connectedIds: ["v73-plaza-overview", "v73-main-interior"],
    },
    {
      id: "v73-main-interior",
      label: "大雄宝殿殿内",
      role: "focal",
      position: [0, 2.24, -21.25],
      yawDeg: 0,
      pitchDeg: 5,
      connectedIds: ["v73-main-stair-foot", "v73-guanyin-stair-foot"],
    },
    {
      id: "v73-guanyin-stair-foot",
      label: "观音殿石阶前",
      role: "waypoint",
      position: [gFootX, 1.62, gFootZ],
      yawDeg: 90,
      pitchDeg: 4,
      connectedIds: ["v73-plaza-overview", "v73-guanyin-porch"],
    },
    {
      id: "v73-guanyin-porch",
      label: "观音殿前廊台基",
      role: "waypoint",
      position: [gPorchX, 2.04, gPorchZ],
      yawDeg: 90,
      pitchDeg: 2.5,
      connectedIds: ["v73-guanyin-stair-foot", "v73-guanyin-interior"],
    },
    {
      id: "v73-guanyin-interior",
      label: "观音殿殿内",
      role: "focal",
      position: [gIntX, 2.06, gIntZ],
      yawDeg: 90,
      pitchDeg: 4.5,
      connectedIds: ["v73-guanyin-porch"],
    },
  ];
})();

export const GUANYIN_HALL_STATIC_PROXY_IDS: readonly string[] = [
  "v73-guanyin-wall-left",
  "v73-guanyin-wall-right",
  "v73-guanyin-front-wing-left",
  "v73-guanyin-front-wing-right",
  "v73-guanyin-back-wall",
  "v73-guanyin-statue-throne",
  "v73-guanyin-altar-table",
  "v73-guanyin-porch-col--4.9",
  "v73-guanyin-porch-col--2.1",
  "v73-guanyin-porch-col-2.1",
  "v73-guanyin-porch-col-4.9",
  "v73-guanyin-front-col--2.1",
  "v73-guanyin-front-col-2.1",
  "v73-guanyin-jinzhu-col--2.1",
  "v73-guanyin-jinzhu-col-2.1",
];

/**
 * 构建 V7.3 双建筑体系碰撞与地面配置：
 * - 完整保留 V7.2 大雄宝殿所有台基、栏杆、墙体、柱网、法器碰撞体与 4 级踏步回退面
 * - 根据 GUANYIN_HALL_V73_PLACEMENT 坐标/朝向变换动态派生观音殿全部台基栏杆、三级石阶、围护墙体、柱列与佛坛碰撞代理
 */
export function buildDualHallsV73CollisionConfig(): SpatialSceneCollisionConfig {
  const gp = GUANYIN_HALL_V73_PLACEMENT;
  const gSpec = gp.spec;
  const baseHalfW = gSpec.spanWidth * 0.5; // 4.9
  const baseHalfD = gSpec.spanDepth * 0.5; // 3.2
  const porchZ = gSpec.porchDepth ?? 1.4; // 1.4
  const frontApron = gSpec.stylobateApronFront ?? 2.8;
  const sideApron = gSpec.stylobateApronSide ?? 1.3;
  const backApron = gSpec.stylobateApronBack ?? 0.7;
  const styloW = gSpec.spanWidth + sideApron * 2; // 12.4
  const styloD = gSpec.spanDepth + frontApron + backApron; // 9.9
  const styloCenterZ = (frontApron - backApron) * 0.5; // 1.05
  const styloFrontZ = baseHalfD + frontApron; // 6.00
  const styloBackZ = -baseHalfD - backApron; // -3.90
  const styloHalfW = styloW * 0.5; // 6.20
  const openingHalfW = 1.7 + 0.3; // 2.00

  const proxies: CollisionProxy[] = [
    // ================= 1. 冻结基准：V7.2 大雄宝殿（完全不改动） =================
    {
      id: "v72-stair-cheek-west",
      label: "大雄宝殿丹陛西侧垂带",
      kind: "box",
      category: "wall",
      center: [-2.55, 0.45, -16.5],
      size: [0.3, 0.9, 1.86],
      isTestProxy: true,
    },
    {
      id: "v72-stair-cheek-east",
      label: "大雄宝殿丹陛东侧垂带",
      kind: "box",
      category: "wall",
      center: [2.55, 0.45, -16.5],
      size: [0.3, 0.9, 1.86],
      isTestProxy: true,
    },
    {
      id: "v72-terrace-rail-front-west",
      label: "月台前缘西段护栏",
      kind: "box",
      category: "wall",
      center: [-5.75, 0.9, -17.52],
      size: [6.1, 1.2, 0.24],
      isTestProxy: true,
    },
    {
      id: "v72-terrace-rail-front-east",
      label: "月台前缘东段护栏",
      kind: "box",
      category: "wall",
      center: [5.75, 0.9, -17.52],
      size: [6.1, 1.2, 0.24],
      isTestProxy: true,
    },
    {
      id: "v72-terrace-rail-side-west",
      label: "月台西侧护栏",
      kind: "box",
      category: "wall",
      center: [-8.72, 0.9, -22.5],
      size: [0.24, 1.2, 10.0],
      isTestProxy: true,
    },
    {
      id: "v72-terrace-rail-side-east",
      label: "月台东侧护栏",
      kind: "box",
      category: "wall",
      center: [8.72, 0.9, -22.5],
      size: [0.24, 1.2, 10.0],
      isTestProxy: true,
    },
    {
      id: "v72-terrace-rail-back",
      label: "月台后缘护栏",
      kind: "box",
      category: "wall",
      center: [0, 0.9, -27.5],
      size: [17.4, 1.2, 0.24],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-wall-west",
      label: "大雄宝殿西山墙",
      kind: "box",
      category: "building",
      center: [-6.3, 2.7, -23.6],
      size: [0.42, 4.2, 7.16],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-wall-east",
      label: "大雄宝殿东山墙",
      kind: "box",
      category: "building",
      center: [6.3, 2.7, -23.6],
      size: [0.42, 4.2, 7.16],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-front-wing-west",
      label: "大雄宝殿前檐西隔扇墙",
      kind: "box",
      category: "building",
      center: [-4.2, 2.7, -20.22],
      size: [4.2, 4.2, 0.42],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-front-wing-east",
      label: "大雄宝殿前檐东隔扇墙",
      kind: "box",
      category: "building",
      center: [4.2, 2.7, -20.22],
      size: [4.2, 4.2, 0.42],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-back-wall",
      label: "大雄宝殿后殿实墙",
      kind: "box",
      category: "building",
      center: [0, 2.7, -26.98],
      size: [13.02, 4.2, 0.42],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-buddha-throne",
      label: "大雄宝殿佛像莲花须弥座",
      kind: "cylinder",
      category: "obstacle",
      center: [AI_TEMPLE_COORDS.buddhaStatuePos[0], AI_TEMPLE_COORDS.buddhaStatuePos[2]],
      radius: 1.05,
      minY: 0.6,
      maxY: 4.5,
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-altar-table",
      label: "大雄宝殿紫檀供案",
      kind: "box",
      category: "obstacle",
      center: [AI_TEMPLE_COORDS.altarTablePos[0], 1.06, AI_TEMPLE_COORDS.altarTablePos[2]],
      size: [3.04, 0.88, 0.84],
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-lamp-stand-west",
      label: "大殿长明灯台（点灯位）",
      kind: "cylinder",
      category: "obstacle",
      center: [AI_TEMPLE_COORDS.mainLampStandPos[0], AI_TEMPLE_COORDS.mainLampStandPos[2]],
      radius: 0.34,
      minY: 0.6,
      maxY: 2.2,
      isTestProxy: true,
    },
    {
      id: "ai-main-hall-lamp-stand-east",
      label: "大殿东侧对称灯台",
      kind: "cylinder",
      category: "obstacle",
      center: [AI_TEMPLE_COORDS.companionLampStandPos[0], AI_TEMPLE_COORDS.companionLampStandPos[2]],
      radius: 0.34,
      minY: 0.6,
      maxY: 2.2,
      isTestProxy: true,
    },
    {
      id: "ai-mainhall-west-scripture-stand",
      label: "大雄宝殿西角经书供架",
      kind: "box",
      category: "obstacle",
      center: [-4.22, 1.05, -25.15],
      size: [0.68, 1.1, 0.92],
      isTestProxy: true,
    },
    {
      id: "ai-mainhall-east-scripture-stand",
      label: "大雄宝殿东角经书供架",
      kind: "box",
      category: "obstacle",
      center: [4.22, 1.05, -25.15],
      size: [0.68, 1.1, 0.92],
      isTestProxy: true,
    },
  ];

  for (const px of [-6.3, -2.5, 2.5, 6.3] as const) {
    proxies.push({
      id: `ai-main-hall-porch-col-${px}`,
      label: "大雄宝殿前廊红柱",
      kind: "cylinder",
      category: "pillar",
      center: [px, -19.65],
      radius: 0.24,
      minY: 0.6,
      maxY: 4.8,
      isTestProxy: true,
    });
  }
  for (const fwx of [-4.4, -2.5, 2.5, 4.4] as const) {
    proxies.push({
      id: `ai-main-hall-front-col-${fwx}`,
      label: "大雄宝殿前墙檐柱",
      kind: "cylinder",
      category: "pillar",
      center: [fwx, -20.22],
      radius: 0.24,
      minY: 0.6,
      maxY: 4.8,
      isTestProxy: true,
    });
  }
  for (const jx of [-4.4, 4.4] as const) {
    proxies.push({
      id: `ai-main-hall-jinzhu-col-${jx}`,
      label: "大雄宝殿室内承重金柱",
      kind: "cylinder",
      category: "pillar",
      center: [jx, -23.6],
      radius: 0.24,
      minY: 0.6,
      maxY: 4.8,
      isTestProxy: true,
    });
  }

  // ================= 2. V7.3 观音殿碰撞代理（局部坐标按 placement 旋转至世界系） =================
  const frontRailSegW = styloHalfW - openingHalfW - 0.18;
  const frontRailCx = openingHalfW + frontRailSegW * 0.5;
  proxies.push(
    localBoxProxy("v73-guanyin-stair-cheek-left", "观音殿石阶垂带石", "wall", -1.85, 0.34, styloFrontZ + 0.63, [0.3, 0.68, 1.32], gp),
    localBoxProxy("v73-guanyin-stair-cheek-right", "观音殿石阶垂带石", "wall", 1.85, 0.34, styloFrontZ + 0.63, [0.3, 0.68, 1.32], gp),
    localBoxProxy("v73-guanyin-rail-front-left", "观音殿台基前护栏", "wall", -frontRailCx, 0.72, styloFrontZ - 0.12, [frontRailSegW, 1.0, 0.24], gp),
    localBoxProxy("v73-guanyin-rail-front-right", "观音殿台基前护栏", "wall", frontRailCx, 0.72, styloFrontZ - 0.12, [frontRailSegW, 1.0, 0.24], gp),
    localBoxProxy("v73-guanyin-rail-side-left", "观音殿台基侧护栏", "wall", -(styloHalfW - 0.11), 0.72, styloCenterZ, [0.24, 1.0, styloD], gp),
    localBoxProxy("v73-guanyin-rail-side-right", "观音殿台基侧护栏", "wall", styloHalfW - 0.11, 0.72, styloCenterZ, [0.24, 1.0, styloD], gp),
    localBoxProxy("v73-guanyin-rail-back", "观音殿台基后护栏", "wall", 0, 0.72, styloBackZ + 0.11, [styloW - 0.2, 1.0, 0.24], gp),

    localBoxProxy("v73-guanyin-wall-left", "观音殿山墙", "building", -baseHalfW, 2.2, 0, [0.38, 3.6, gSpec.spanDepth + 0.38], gp),
    localBoxProxy("v73-guanyin-wall-right", "观音殿山墙", "building", baseHalfW, 2.2, 0, [0.38, 3.6, gSpec.spanDepth + 0.38], gp),
    localBoxProxy("v73-guanyin-front-wing-left", "观音殿前槛墙（留中门净宽 2.6m）", "building", -3.1, 2.2, baseHalfD, [3.6, 3.6, 0.38], gp),
    localBoxProxy("v73-guanyin-front-wing-right", "观音殿前槛墙（留中门净宽 2.6m）", "building", 3.1, 2.2, baseHalfD, [3.6, 3.6, 0.38], gp),
    localBoxProxy("v73-guanyin-back-wall", "观音殿后实墙", "building", 0, 2.2, -baseHalfD, [gSpec.spanWidth + 0.38, 3.6, 0.38], gp),

    localCylinderProxy("v73-guanyin-statue-throne", "观音殿莲台圣像", "obstacle", 0, -2.05, 0.92, 0.42, 3.6, gp),
    localBoxProxy("v73-guanyin-altar-table", "观音殿紫檀供案", "obstacle", 0, 0.86, -0.65, [2.24, 0.84, 0.72], gp),
  );

  for (const px of [-4.9, -2.1, 2.1, 4.9] as const) {
    proxies.push(
      localCylinderProxy(`v73-guanyin-porch-col-${px}`, "观音殿前廊红柱", "pillar", px, baseHalfD + porchZ, 0.21, 0.42, 4.1, gp),
    );
  }
  for (const fwx of [-2.1, 2.1] as const) {
    proxies.push(
      localCylinderProxy(`v73-guanyin-front-col-${fwx}`, "观音殿前墙金柱", "pillar", fwx, baseHalfD, 0.21, 0.42, 4.1, gp),
      localCylinderProxy(`v73-guanyin-jinzhu-col-${fwx}`, "观音殿室内金柱", "pillar", fwx, 0, 0.21, 0.42, 4.1, gp),
    );
  }

  // Fallback surfaces ordered STRICTLY inner -> stair -> terrace -> outer plaza
  const gInteriorBounds = localRectToWorldBounds(-4.72, 4.72, -3.02, 3.02, gp);
  const gTerraceBounds = localRectToWorldBounds(-styloHalfW, styloHalfW, styloBackZ, styloFrontZ, gp);
  const guanyinStairSurfaces: GroundSurfaceZone[] = [0, 1, 2].map((si) => {
    const stepRun = 1.26 / 3;
    const distFromEdge = (2 - si + 0.5) * stepRun;
    const centerLZ = styloFrontZ + distFromEdge;
    const b = localRectToWorldBounds(-1.7, 1.7, centerLZ - stepRun * 0.5, centerLZ + stepRun * 0.5, gp);
    return {
      id: `fallback-v73-guanyin-step-${si + 1}`,
      label: `观音殿石阶第${si + 1}级`,
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      elevationY: Number(((si + 1) * 0.14).toFixed(3)),
    };
  });

  return {
    isTestProxyConfig: true,
    proxyNotice:
      "V7.3 双建筑体系碰撞与地面代理（大雄宝殿 V7.2 冻结基准 + 观音殿独立规格参数变换生成），均启用实时地面射线检测与台阶连续攀爬。",
    walker: {
      shape: "capsule",
      radius: 0.3,
      height: 1.72,
      eyeHeight: 1.62,
      stepOffset: 0.28,
      maxSlideIterations: 4,
      substepMaxDistRatio: 0.35,
    },
    walkableArea: {
      outerBounds: {
        minX: -13.5,
        maxX: 24.5,
        minY: -0.4,
        maxY: 6.5,
        minZ: -29.2,
        maxZ: -4.2,
      },
      regions: [
        {
          id: "v73-dual-plaza",
          label: "双殿连通青石广场与环殿步道",
          kind: "courtyard",
          shape: "rect",
          minX: -13.5,
          maxX: 24.5,
          minZ: -29.2,
          maxZ: -4.2,
        },
      ],
    },
    ground: {
      mode: "real-mesh-raycast",
      baseGroundY: 0.0,
      stepSmoothing: 12,
      hasRealFloorMeshes: true,
      surfaces: [
        {
          id: "fallback-main-hall-interior",
          label: "大雄宝殿内殿金砖地面",
          minX: -6.12,
          maxX: 6.12,
          minZ: -26.91,
          maxZ: -20.33,
          elevationY: 0.62,
        },
        {
          id: "fallback-v73-guanyin-interior",
          label: "观音殿内殿金砖地面",
          minX: gInteriorBounds.minX,
          maxX: gInteriorBounds.maxX,
          minZ: gInteriorBounds.minZ,
          maxZ: gInteriorBounds.maxZ,
          elevationY: 0.44,
        },
        {
          id: "fallback-v72-step-1",
          label: "大雄宝殿石阶第1级",
          minX: -2.4,
          maxX: 2.4,
          minZ: -16.05,
          maxZ: -15.6,
          elevationY: 0.15,
        },
        {
          id: "fallback-v72-step-2",
          label: "大雄宝殿石阶第2级",
          minX: -2.4,
          maxX: 2.4,
          minZ: -16.5,
          maxZ: -16.05,
          elevationY: 0.3,
        },
        {
          id: "fallback-v72-step-3",
          label: "大雄宝殿石阶第3级",
          minX: -2.4,
          maxX: 2.4,
          minZ: -16.95,
          maxZ: -16.5,
          elevationY: 0.45,
        },
        {
          id: "fallback-v72-step-4",
          label: "大雄宝殿石阶第4级",
          minX: -2.4,
          maxX: 2.4,
          minZ: -17.4,
          maxZ: -16.95,
          elevationY: 0.6,
        },
        ...guanyinStairSurfaces,
        {
          id: "fallback-main-terrace",
          label: "大雄宝殿须弥月台",
          minX: -8.8,
          maxX: 8.8,
          minZ: -27.6,
          maxZ: -17.4,
          elevationY: 0.6,
        },
        {
          id: "fallback-v73-guanyin-terrace",
          label: "观音殿花岗岩台基",
          minX: gTerraceBounds.minX,
          maxX: gTerraceBounds.maxX,
          minZ: gTerraceBounds.minZ,
          maxZ: gTerraceBounds.maxZ,
          elevationY: 0.42,
        },
        {
          id: "fallback-v73-plaza",
          label: "双殿连通青石广场",
          minX: -14.2,
          maxX: 25.2,
          minZ: -30.4,
          maxZ: -3.8,
          elevationY: 0.0,
        },
      ],
    },
    proxies,
  };
}
