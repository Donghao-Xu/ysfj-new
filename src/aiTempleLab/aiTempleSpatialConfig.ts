import type { SpatialSceneCollisionConfig } from "@/spatial/spatialCollisionConfig";
import type { SpatialCameraPoseSpec, SpatialPathNode } from "@/spatial/spatialSceneConfig";
import {
  AI_TEMPLE_CONNECTIONS,
  AI_TEMPLE_COORDS,
  AI_TEMPLE_EXPANSION_HOOKS,
  AI_TEMPLE_PATH_NODES,
  AI_TEMPLE_ZONES,
  buildV6TempleCollisionConfig,
  type AiTempleConnectionSpec,
  type AiTempleSceneExpansionHook,
  type AiTempleZoneSpec,
} from "@/aiTempleLab/aiTempleSpatialZones";
import { getRegistryEntryById } from "@/aiTempleLab/assets/aiTempleAssetRegistry";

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

export type AiTempleBuildingSlotId = "shanmen-gate" | "main-hall";

export type AiTempleBuildingSlotSpec = {
  slotId: AiTempleBuildingSlotId;
  label: string;
  role: "primary-building-slot" | "main-hall-slot";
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
const regCenser = getRegistryEntryById("bronze-censer");

export const AI_TEMPLE_LAB_SCENE_SPEC: AiTempleLabSceneSpec = {
  id: "ai-temple-complex-v6-3",
  title: "云上梵境 V6.3 · 真实寺院建筑资产接入与替换架构实验室",
  subtitle:
    "标准化 3D 资产注册表 · 山门 GLB/回退双轨验证 · 材质贴图审计与 6 阶段全院替换架构",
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
    {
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
        height: 3.4,
        centerX: 0,
        centerZ: -20.2,
      },
      placeholderUrl: regMainHall?.filePath ?? null,
      placeholderNote:
        "第四阶段替换目标：当前为分部件组合大雄宝殿基准架构（可穿门入殿，内坛地面、佛像、供案与长明灯台解耦独立），支持随时替换外部高精度主殿 GLB。",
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
        "重檐歇山或庑殿屋顶结构与正脊鸱吻",
        "须弥月台（Y=0.60m）与中央敞开中门（净宽 >= 4.0m）",
        "前檐廊柱列（Z≈-19.65）与雕花格扇",
        "完整内殿空间（X∈[-4.6,+4.6], Z∈[-26.2,-20.2]）预留供案与佛座空间",
      ],
    },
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
