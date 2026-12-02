import type { SpatialSceneCollisionConfig } from "@/spatial/spatialCollisionConfig";
import type { SpatialCameraPoseSpec, SpatialPathNode } from "@/spatial/spatialSceneConfig";
import {
  AI_TEMPLE_CONNECTIONS,
  AI_TEMPLE_COORDS,
  AI_TEMPLE_EXPANSION_HOOKS,
  AI_TEMPLE_PATH_NODES,
  AI_TEMPLE_STANDALONE_V72_PATH_NODES,
  AI_TEMPLE_STANDALONE_V72_ZONES,
  AI_TEMPLE_ZONES,
  buildStandaloneMainHallCollisionConfig,
  buildV6TempleCollisionConfig,
  type AiTempleConnectionSpec,
  type AiTempleSceneExpansionHook,
  type AiTempleZoneSpec,
} from "@/aiTempleLab/aiTempleSpatialZones";
import { getRegistryEntryById } from "@/aiTempleLab/assets/aiTempleAssetRegistry";

import {
  AI_TEMPLE_DUAL_V73_PATH_NODES,
  AI_TEMPLE_DUAL_V73_ZONES,
  buildDualHallsV73CollisionConfig,
  GUANYIN_HALL_STATIC_PROXY_IDS,
  GUANYIN_HALL_V73_PLACEMENT,
} from "@/aiTempleLab/v73DualHallLayout";

export type AiTempleGlbModuleSpec = {
  id: string;
  label: string;
  url: string;
  position: [number, number, number];
  rotationYDeg: number;
  scale: number;
  isPlaceholderAsset: boolean;
  assetRole: "temporary-placeholder" | "external-ai-building";
  sourceNote: string;
};

export type AiTempleBuildingSlotId = "shanmen-gate" | "main-hall" | "guanyin-hall";

export type AiTempleBuildingSlotSpec = {
  slotId: AiTempleBuildingSlotId;
  label: string;
  role: "primary-building-slot" | "main-hall-slot" | "secondary-hall-slot";
  anchorPosition: [number, number, number];
  anchorRotationYDeg: number;
  targetFootprint: {
    width: number;
    height: number;
    depth: number;
  };
  doorwayClearance: {
    width: number;
    height: number;
    centerX: number;
    centerZ: number;
  };
  placeholderUrl: string | null;
  placeholderNote: string;
  collisionProxyIds: string[];
  requiredArchitecturalDetails: string[];
};

export type AiTempleLabSceneSpec = {
  id: string;
  title: string;
  subtitle: string;
  initialPose: SpatialCameraPoseSpec;
  cameraFov: number;
  defaultSpeed: number;
  minSpeed: number;
  maxSpeed: number;
  zones: AiTempleZoneSpec[];
  connections: AiTempleConnectionSpec[];
  expansionHooks: AiTempleSceneExpansionHook[];
  buildingSlots: AiTempleBuildingSlotSpec[];
  glbModules: AiTempleGlbModuleSpec[];
  pathNodes: SpatialPathNode[];
  collisionConfig: SpatialSceneCollisionConfig;
};

/** 兼容导出：东西回廊南段与北段立柱 Z 坐标 */
export const CLOISTER_COLUMN_ZS = [
  ...AI_TEMPLE_COORDS.cloisterSouthColumnZs,
  ...AI_TEMPLE_COORDS.cloisterNorthColumnZs,
] as const;

/** 院内点景石灯坐标（广场、前院与中庭） */
export const COURTYARD_LANTERN_POSITIONS: ReadonlyArray<[number, number, number]> = [
  ...AI_TEMPLE_COORDS.outerLanternPositions,
  ...AI_TEMPLE_COORDS.forecourtLanternPositions,
  AI_TEMPLE_COORDS.restLanternWestPos,
  AI_TEMPLE_COORDS.gardenLanternEastPos,
];

/** 庭院古柏坐标 */
export const ANCIENT_TREE_POS: [number, number, number] = AI_TEMPLE_COORDS.ancientTreePos;

/** 前院青铜宝鼎香炉坐标 */
export const COURTYARD_CENSER_POS: [number, number, number] = AI_TEMPLE_COORDS.bronzeCenserPos;

const regShanmen = getRegistryEntryById("shanmen-gate");
const regMainHall = getRegistryEntryById("main-hall");
const regAncientTree = getRegistryEntryById("ancient-tree");
const regLantern = getRegistryEntryById("stone-lantern-plaza-w");

const MAIN_HALL_SLOT_SPEC: AiTempleBuildingSlotSpec = {
  slotId: "main-hall",
  label: "大雄宝殿高精度主殿替换插槽",
  role: "main-hall-slot",
  anchorPosition: [...(regMainHall?.anchorPosition ?? AI_TEMPLE_COORDS.mainHallAnchor)],
  anchorRotationYDeg: regMainHall?.rotationDeg[1] ?? 0,
  targetFootprint: {
    ...(regMainHall?.boundingBoxSize ?? { width: 13.6, height: 8.6, depth: 7.6 }),
  },
  doorwayClearance: {
    width: 4.2,
    height: 3.35,
    centerX: 0,
    centerZ: -20.22,
  },
  placeholderUrl: regMainHall?.filePath ?? null,
  placeholderNote:
    "V7.2 参数化实体结构基准：自带须弥台基、四级踏步、重檐歇山举折屋面、五开间前廊柱、室内承重金柱、抬梁桁檩、天花格栅与 12.24×6.58m 贯通内殿地面。",
  collisionProxyIds: [
    ...(regMainHall?.collisionProxyIds ?? [
      "ai-main-hall-wall-west",
      "ai-main-hall-wall-east",
      "ai-main-hall-front-wing-west",
      "ai-main-hall-front-wing-east",
      "ai-main-hall-back-wall",
    ]),
  ],
  requiredArchitecturalDetails: [
    "重檐歇山屋顶结构、举折曲面、筒瓦合批与正脊鸱吻",
    "须弥月台（Y=0.60m）与四级可踏行石阶（0.15m×0.45m）",
    "中央敞开中门（净宽 4.20m，净高 3.35m）",
    "前檐廊柱列（Z=-19.65）、前墙檐柱与室内承重金柱",
    "完整内殿空间（X∈[-6.09,+6.09], Z∈[-26.77,-20.22]）含抬梁构架、佛座、供案与长明灯台",
  ],
};

export const AI_TEMPLE_LAB_SCENE_SPEC: AiTempleLabSceneSpec = {
  id: "ai-temple-complex-v6-3",
  title: "云上梵境 V7.0 · 真实寺院建筑生成与沉浸式空间系统",
  subtitle:
    "清代官式大木作与抬梁举折引擎 · 多通道 PBR/AO 材质 · 筒瓦合批与 LOD 漫游体系",
  initialPose: {
    position: [0, 1.62, 15.2],
    yawDeg: 0,
    pitchDeg: -1.5,
  },
  cameraFov: 60,
  defaultSpeed: 2.2,
  minSpeed: 0.6,
  maxSpeed: 5.0,
  zones: AI_TEMPLE_ZONES,
  connections: AI_TEMPLE_CONNECTIONS,
  expansionHooks: AI_TEMPLE_EXPANSION_HOOKS,
  buildingSlots: [
    {
      slotId: "shanmen-gate",
      label: "山门高精度建筑替换插槽",
      role: "primary-building-slot",
      anchorPosition: [...(regShanmen?.anchorPosition ?? AI_TEMPLE_COORDS.shanmenAnchor)],
      anchorRotationYDeg: regShanmen?.rotationDeg[1] ?? 0,
      targetFootprint: {
        ...(regShanmen?.boundingBoxSize ?? { width: 12.1, height: 6.4, depth: 5.0 }),
      },
      doorwayClearance: {
        width: 2.76,
        height: 3.1,
        centerX: 0,
        centerZ: 7.5,
      },
      placeholderUrl: regShanmen?.filePath ?? "/models/ai-temple-lab/shanmen-gate.glb",
      placeholderNote:
        "第一阶段接入验证资产：默认加载套件占位资产 shanmen-gate.glb + AI PBR 皮肤，支持一键切换「程序化回退基准」、「失败自动回退验证」或替换为外部扫描/AI 高精 GLB。",
      collisionProxyIds: [
        ...(regShanmen?.collisionProxyIds ?? ["ai-shanmen-wing-west", "ai-shanmen-wing-east"]),
      ],
      requiredArchitecturalDetails: [
        "真实屋顶曲面与举折曲线",
        "立体筒瓦/板瓦及正脊吻兽",
        "精细斗拱、昂翘与木构梁架",
        "柱列、门框与木门扇",
        "石质须弥台基与踏跺接口",
        "完整 PBR 材质与嵌入式/外置贴图",
        "与 X∈[-1.38,+1.38] 门洞及两侧墙体碰撞代理对齐",
      ],
    },
    MAIN_HALL_SLOT_SPEC,
  ],
  glbModules: [
    {
      id: "shanmen-gate",
      label: "山门建筑插槽（占位 GLB + V5.2 AI 皮肤）",
      url: regShanmen?.filePath ?? "/models/ai-temple-lab/shanmen-gate.glb",
      position: [...(regShanmen?.anchorPosition ?? AI_TEMPLE_COORDS.shanmenAnchor)],
      rotationYDeg: regShanmen?.rotationDeg[1] ?? 0,
      scale: regShanmen?.scale ?? 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote:
        "山门建筑替换插槽：保留 V5.2 AI 实景 PBR 皮肤、程序化回退及外部 GLB 热替换能力",
    },
    {
      id: "ancient-tree",
      label: "前院百年古柏（程序化 GLB）",
      url: regAncientTree?.filePath ?? "/models/ai-temple-lab/ancient-tree.glb",
      position: [...(regAncientTree?.anchorPosition ?? AI_TEMPLE_COORDS.ancientTreePos)],
      rotationYDeg: regAncientTree?.rotationDeg[1] ?? 18,
      scale: regAncientTree?.scale ?? 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "前院西侧古柏点景，毗邻红木祈愿架",
    },
    {
      id: "stone-lantern-plaza-w",
      label: "山门外西石灯（复用 GLB）",
      url: regLantern?.filePath ?? "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.outerLanternPositions[0]],
      rotationYDeg: 0,
      scale: 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb + 14.5m LOD 切换",
    },
    {
      id: "stone-lantern-plaza-e",
      label: "山门外东石灯（复用 GLB）",
      url: "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.outerLanternPositions[1]],
      rotationYDeg: 180,
      scale: 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb + 14.5m LOD 切换",
    },
    {
      id: "stone-lantern-forecourt-w",
      label: "前院西侧石灯（复用 GLB）",
      url: "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.forecourtLanternPositions[0]],
      rotationYDeg: 0,
      scale: 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb",
    },
    {
      id: "stone-lantern-forecourt-e",
      label: "前院东侧石灯（复用 GLB）",
      url: "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.forecourtLanternPositions[1]],
      rotationYDeg: 180,
      scale: 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb",
    },
    {
      id: "stone-lantern-garden-w",
      label: "中庭西石灯（复用 GLB）",
      url: "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.restLanternWestPos],
      rotationYDeg: 45,
      scale: 0.95,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb",
    },
    {
      id: "stone-lantern-garden-e",
      label: "中庭东莲灯石幢（复用 GLB）",
      url: "/models/ai-temple-lab/stone-lantern.glb",
      position: [...AI_TEMPLE_COORDS.gardenLanternEastPos],
      rotationYDeg: -90,
      scale: 0.95,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "复用 stone-lantern.glb",
    },
    {
      id: "bronze-censer",
      label: "前院三足青铜宝鼎香炉（程序化 GLB）",
      url: "/models/ai-temple-lab/bronze-censer.glb",
      position: [...AI_TEMPLE_COORDS.bronzeCenserPos],
      rotationYDeg: 0,
      scale: 1,
      isPlaceholderAsset: true,
      assetRole: "temporary-placeholder",
      sourceNote: "前院上香仪式 3D 锚点载体",
    },
  ],
  pathNodes: AI_TEMPLE_PATH_NODES,
  collisionConfig: buildV6TempleCollisionConfig(),
};

/**
 * V7.2 单体佛寺建筑空间验证场景配置（仅大雄宝殿单体 + 户外石坪广场 + 四级石阶 + 完整内殿空间）
 */
export const AI_TEMPLE_STANDALONE_V72_SCENE_SPEC: AiTempleLabSceneSpec = {
  id: "v72-single-main-hall",
  title: "云上梵境 V7.2 · 大雄宝殿单体真实结构与连续漫游验证",
  subtitle:
    "单体建筑参数化协调 · 须弥台基与四级踏步 · 室内金柱抬梁与内外一体连续漫游",
  initialPose: {
    position: [0, 1.62, -9.2],
    yawDeg: 0,
    pitchDeg: 4.5,
  },
  cameraFov: 60,
  defaultSpeed: 2.2,
  minSpeed: 0.6,
  maxSpeed: 5.0,
  zones: AI_TEMPLE_STANDALONE_V72_ZONES,
  connections: [
    {
      id: "v72-plaza-to-stairs",
      fromZoneId: "zone-v72-outer-plaza",
      toZoneId: "zone-v72-stairs",
      passageType: "staircase",
      minClearWidthMeters: 4.8,
    },
    {
      id: "v72-stairs-to-terrace",
      fromZoneId: "zone-v72-stairs",
      toZoneId: "zone-main-terrace",
      passageType: "staircase",
      minClearWidthMeters: 4.8,
    },
    {
      id: "v72-terrace-to-interior",
      fromZoneId: "zone-main-terrace",
      toZoneId: "zone-main-hall-interior",
      passageType: "gate",
      minClearWidthMeters: 4.2,
    },
  ],
  expansionHooks: [],
  buildingSlots: [
    {
      ...MAIN_HALL_SLOT_SPEC,
      anchorPosition: [0, 0, AI_TEMPLE_COORDS.mainHallAnchor[2]],
      targetFootprint: { width: 17.6, height: 8.35, depth: 12.0 },
    },
  ],
  glbModules: [],
  pathNodes: AI_TEMPLE_STANDALONE_V72_PATH_NODES,
  collisionConfig: buildStandaloneMainHallCollisionConfig(),
};

export const GUANYIN_HALL_SLOT_SPEC: AiTempleBuildingSlotSpec = {
  slotId: "guanyin-hall",
  label: "观音殿独立三开间建筑插槽",
  role: "secondary-hall-slot",
  anchorPosition: [...GUANYIN_HALL_V73_PLACEMENT.anchorPosition],
  anchorRotationYDeg: GUANYIN_HALL_V73_PLACEMENT.anchorRotationYDeg,
  targetFootprint: { width: 12.4, height: 6.6, depth: 11.2 },
  doorwayClearance: {
    width: 2.6,
    height: 2.85,
    centerX: 16.3,
    centerZ: -14.5,
  },
  placeholderUrl: null,
  placeholderNote:
    "V7.3 观音殿独立参数化引擎（3开间单檐歇山 · 0.42m 台基与三级石阶 · 深 1.40m 前廊 · 独立朝向 -90° 面向中轴广场），支持替换为外部 GLB。",
  collisionProxyIds: [...GUANYIN_HALL_STATIC_PROXY_IDS],
  requiredArchitecturalDetails: [
    "单檐歇山屋顶、举折曲面、筒瓦合批与正脊宝顶",
    "0.42m 花岗岩台基与 3 级可踏石阶（0.14m×0.42m）",
    "中央敞开中门（净宽 2.60m，净高 2.85m）与「观音宝殿」漆金匾额",
    "1.40m 敞开前廊柱列、前后雕花格窗与室内双金柱抬梁木构",
    "独立观音立像、莲座、紫檀供案与 9.44×6.04m 可行走内殿",
  ],
};

/**
 * V7.3 多建筑组合空间验证场景配置：
 * - 完整保留 V7.2 大雄宝殿冻结基准（坐北朝南，重檐歇山五开间）
 * - 组合接入独立规格的观音殿（坐东朝西 -90°，单檐歇山三开间，含独立内殿、台基、三级石阶与圣像供案）
 */
export const AI_TEMPLE_DUAL_V73_SCENE_SPEC: AiTempleLabSceneSpec = {
  id: "v73-dual-halls",
  title: "云上梵境 V7.3 · 多建筑生成体系与双殿空间组合验证",
  subtitle:
    "大雄宝殿 V7.2（五开间重檐歇山） × 观音殿 V7.3（三开间单檐歇山 -90°朝向） · 统一广场无缝连贯漫游",
  initialPose: {
    position: [-1.8, 1.62, -6.2],
    yawDeg: -24,
    pitchDeg: 3.5,
  },
  cameraFov: 60,
  defaultSpeed: 2.2,
  minSpeed: 0.6,
  maxSpeed: 5.0,
  zones: AI_TEMPLE_DUAL_V73_ZONES,
  connections: [
    {
      id: "v73-plaza-to-main-stairs",
      fromZoneId: "zone-v73-central-courtyard",
      toZoneId: "zone-v72-stairs",
      passageType: "staircase",
      minClearWidthMeters: 4.8,
    },
    {
      id: "v73-main-stairs-to-terrace",
      fromZoneId: "zone-v72-stairs",
      toZoneId: "zone-main-terrace",
      passageType: "staircase",
      minClearWidthMeters: 4.8,
    },
    {
      id: "v73-main-terrace-to-interior",
      fromZoneId: "zone-main-terrace",
      toZoneId: "zone-main-hall-interior",
      passageType: "gate",
      minClearWidthMeters: 4.2,
    },
    {
      id: "v73-plaza-to-guanyin-stairs",
      fromZoneId: "zone-v73-central-courtyard",
      toZoneId: "zone-v73-guanyin-stairs",
      passageType: "staircase",
      minClearWidthMeters: 3.4,
    },
    {
      id: "v73-guanyin-stairs-to-terrace",
      fromZoneId: "zone-v73-guanyin-stairs",
      toZoneId: "zone-v73-guanyin-terrace",
      passageType: "staircase",
      minClearWidthMeters: 3.4,
    },
    {
      id: "v73-guanyin-terrace-to-interior",
      fromZoneId: "zone-v73-guanyin-terrace",
      toZoneId: "zone-guanyin-hall-interior",
      passageType: "gate",
      minClearWidthMeters: 2.6,
    },
  ],
  expansionHooks: [],
  buildingSlots: [
    {
      ...MAIN_HALL_SLOT_SPEC,
      anchorPosition: [0, 0, AI_TEMPLE_COORDS.mainHallAnchor[2]],
      targetFootprint: { width: 17.6, height: 8.35, depth: 12.0 },
    },
    GUANYIN_HALL_SLOT_SPEC,
  ],
  glbModules: [],
  pathNodes: AI_TEMPLE_DUAL_V73_PATH_NODES,
  collisionConfig: buildDualHallsV73CollisionConfig(),
};


