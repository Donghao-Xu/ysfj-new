import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import {
  GUANYIN_HALL_V73_PLACEMENT,
  localRectToWorldBounds,
  localToWorldXZ,
} from "@/aiTempleLab/v73DualHallLayout";
import type {
  CollisionProxy,
  GroundSurfaceZone,
  SpatialSceneCollisionConfig,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";
import {
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  V74_WALKER_SPEC,
  V74_WORLD_BOUNDS,
  findV74BuildingById,
  v74LocalRectToWorldBounds,
  v74LocalToWorldXZ,
  type V74BuildingId,
} from "@/v74Temple/v74BaselineData";
import {
  V74_WING_HALL_OPTIONS,
  buildV74DizangHallSpec,
  buildV74WingHallSpec,
  type V74WingHallId,
} from "@/v74Temple/v74BuildingSpecs";
import { buildV74ForestCollisionProxies } from "@/v74Temple/v74ForestBuilder";
import { buildV74RoadStairCollisionData } from "@/v74Temple/v74StairBuilder";
import { getV74TerrainY } from "@/v74Temple/v74TerrainBuilder";
import { buildV80EntranceCollisionProxies } from "@/v80Entrance/v80EntranceRedesign";
import { buildV80MeditationCollisionData } from "@/v80Meditation/v80MeditationCompound";
import {
  V80_PRAYER_PAVILION_SURFACE,
  buildV80PrayerPavilionCollisionProxies,
} from "@/v80Wishes/v80PrayerPavilion";

function v74LocalBoxProxy(
  id: string,
  label: string,
  category: "wall" | "building" | "pillar" | "obstacle" | "step",
  lx: number,
  ly: number,
  lz: number,
  size: [number, number, number],
  anchor: readonly [number, number, number],
  rotYDeg: number,
): CollisionProxy {
  const [wx, wz] = v74LocalToWorldXZ(lx, lz, anchor, rotYDeg);
  return {
    id,
    label,
    kind: "box",
    category,
    center: [wx, Number((anchor[1] + ly).toFixed(4)), wz],
    size,
    rotationYDeg: rotYDeg,
    isTestProxy: false,
  };
}

function v74LocalCylinderProxy(
  id: string,
  label: string,
  category: "pillar" | "obstacle",
  lx: number,
  lz: number,
  radius: number,
  minYOffset: number,
  maxYOffset: number,
  anchor: readonly [number, number, number],
  rotYDeg: number,
): CollisionProxy {
  const [wx, wz] = v74LocalToWorldXZ(lx, lz, anchor, rotYDeg);
  return {
    id,
    label,
    kind: "cylinder",
    category,
    center: [wx, wz],
    radius,
    minY: anchor[1] + minYOffset,
    maxY: anchor[1] + maxYOffset,
    isTestProxy: false,
  };
}

function addHallEnclosureProxies(
  proxies: CollisionProxy[],
  buildingId: V74BuildingId,
  name: string,
  anchor: readonly [number, number, number],
  rotYDeg: number,
  spanWidth: number,
  spanDepth: number,
  porchDepth: number,
  stylobateH: number,
  apronFront: number,
  apronSide: number,
  apronBack: number,
  doorWidth: number,
  stairWidth: number,
  stairRun: number,
  options?: {
    hasAltar?: boolean;
    jinzhuXs?: number[];
    porchXs?: number[];
    skipFrontRails?: boolean;
    statueZ?: number;
    altarZ?: number;
  },
) {
  const halfW = spanWidth * 0.5;
  const halfD = spanDepth * 0.5;
  const styloW = spanWidth + apronSide * 2;
  const styloD = spanDepth + apronFront + apronBack;
  const styloCenterZ = (apronFront - apronBack) * 0.5;
  const styloFrontZ = halfD + apronFront;
  const styloBackZ = -halfD - apronBack;
  const styloHalfW = styloW * 0.5;
  const openHalf = stairWidth * 0.5 + 0.3;

  // Stair cheek walls
  proxies.push(
    v74LocalBoxProxy(`${buildingId}-cheek-l`, `${name}石阶垂带`, "wall", -(stairWidth * 0.5 + 0.16), stylobateH * 0.7, styloFrontZ + stairRun * 0.5, [0.28, stylobateH + 0.3, stairRun + 0.08], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-cheek-r`, `${name}石阶垂带`, "wall", stairWidth * 0.5 + 0.16, stylobateH * 0.7, styloFrontZ + stairRun * 0.5, [0.28, stylobateH + 0.3, stairRun + 0.08], anchor, rotYDeg),
  );

  // Balustrades
  if (!options?.skipFrontRails) {
    const railSegW = Math.max(0.35, styloHalfW - openHalf - 0.14);
    const railCx = openHalf + railSegW * 0.5;
    proxies.push(
      v74LocalBoxProxy(`${buildingId}-rail-fl`, `${name}台基护栏`, "wall", -railCx, stylobateH + 0.35, styloFrontZ - 0.12, [railSegW, 0.9, 0.24], anchor, rotYDeg),
      v74LocalBoxProxy(`${buildingId}-rail-fr`, `${name}台基护栏`, "wall", railCx, stylobateH + 0.35, styloFrontZ - 0.12, [railSegW, 0.9, 0.24], anchor, rotYDeg),
    );
  }
  proxies.push(
    v74LocalBoxProxy(`${buildingId}-rail-sl`, `${name}台基侧栏`, "wall", -(styloHalfW - 0.11), stylobateH + 0.35, styloCenterZ, [0.24, 0.9, styloD], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-rail-sr`, `${name}台基侧栏`, "wall", styloHalfW - 0.11, stylobateH + 0.35, styloCenterZ, [0.24, 0.9, styloD], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-rail-back`, `${name}台基后栏`, "wall", 0, stylobateH + 0.35, styloBackZ + 0.11, [styloW - 0.2, 0.9, 0.24], anchor, rotYDeg),
  );

  // Enclosure walls (leaving doorWidth clear centered at X_local=0, Z_local=+halfD)
  const wingW = Math.max(0.4, halfW - doorWidth * 0.5);
  const wingCx = doorWidth * 0.5 + wingW * 0.5;
  proxies.push(
    v74LocalBoxProxy(`${buildingId}-wall-l`, `${name}左山墙`, "building", -halfW, stylobateH + 2.1, 0, [0.38, 4.2, spanDepth + 0.36], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-wall-r`, `${name}右山墙`, "building", halfW, stylobateH + 2.1, 0, [0.38, 4.2, spanDepth + 0.36], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-wall-fl`, `${name}前槛墙`, "building", -wingCx, stylobateH + 2.1, halfD, [wingW, 4.2, 0.38], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-wall-fr`, `${name}前槛墙`, "building", wingCx, stylobateH + 2.1, halfD, [wingW, 4.2, 0.38], anchor, rotYDeg),
    v74LocalBoxProxy(`${buildingId}-wall-back`, `${name}后实墙`, "building", 0, stylobateH + 2.1, -halfD, [spanWidth + 0.38, 4.2, 0.38], anchor, rotYDeg),
  );

  // Front porch & Jinzhu columns
  if (porchDepth > 0.1 && options?.porchXs) {
    for (const px of options.porchXs) {
      proxies.push(
        v74LocalCylinderProxy(`${buildingId}-pcol-${px}`, `${name}前廊柱`, "pillar", px, halfD + porchDepth, 0.19, stylobateH, stylobateH + 4.4, anchor, rotYDeg),
      );
    }
  }
  if (options?.jinzhuXs) {
    for (const jx of options.jinzhuXs) {
      proxies.push(
        v74LocalCylinderProxy(`${buildingId}-jcol-${jx}`, `${name}室内金柱`, "pillar", jx, 0, 0.2, stylobateH, stylobateH + 4.4, anchor, rotYDeg),
      );
    }
  }

  // Interior statue throne & altar table
  if (options?.hasAltar !== false) {
    const sZ = options?.statueZ ?? -halfD + 1.15;
    const aZ = options?.altarZ ?? -0.62;
    proxies.push(
      v74LocalCylinderProxy(`${buildingId}-statue`, `${name}佛像莲台`, "obstacle", 0, sZ, 0.85, stylobateH, stylobateH + 3.0, anchor, rotYDeg),
      v74LocalBoxProxy(`${buildingId}-altar`, `${name}供案`, "obstacle", 0, stylobateH + 0.45, aZ, [2.28, 0.86, 0.72], anchor, rotYDeg),
    );
  }
}

/**
 * 构建 V7.4 全寺碰撞体、多区域平滑可行走空间及后山梯级回退高程表
 */
export function buildV74CollisionConfig(): SpatialSceneCollisionConfig {
  const proxies: CollisionProxy[] = [];

  // ============================================================================
  // 1. FROZEN V7.2 #03 大雄宝殿碰撞代理（100% 沿用已验证坐标）
  // ============================================================================
  proxies.push(
    { id: "v72-stair-cheek-west", label: "大雄宝殿丹陛西侧垂带", kind: "box", category: "wall", center: [-2.55, 0.45, -16.5], size: [0.3, 0.9, 1.86], isTestProxy: false },
    { id: "v72-stair-cheek-east", label: "大雄宝殿丹陛东侧垂带", kind: "box", category: "wall", center: [2.55, 0.45, -16.5], size: [0.3, 0.9, 1.86], isTestProxy: false },
    { id: "v72-terrace-rail-front-west", label: "月台前缘西段护栏", kind: "box", category: "wall", center: [-5.75, 0.9, -17.52], size: [6.1, 1.2, 0.24], isTestProxy: false },
    { id: "v72-terrace-rail-front-east", label: "月台前缘东段护栏", kind: "box", category: "wall", center: [5.75, 0.9, -17.52], size: [6.1, 1.2, 0.24], isTestProxy: false },
    { id: "v72-terrace-rail-side-west", label: "月台西侧护栏", kind: "box", category: "wall", center: [-8.72, 0.9, -22.5], size: [0.24, 1.2, 10.0], isTestProxy: false },
    { id: "v72-terrace-rail-side-east", label: "月台东侧护栏", kind: "box", category: "wall", center: [8.72, 0.9, -22.5], size: [0.24, 1.2, 10.0], isTestProxy: false },
    { id: "v72-terrace-rail-back", label: "月台后缘护栏", kind: "box", category: "wall", center: [0, 0.9, -27.5], size: [17.4, 1.2, 0.24], isTestProxy: false },
    { id: "ai-main-hall-wall-west", label: "大雄宝殿西山墙", kind: "box", category: "building", center: [-6.3, 2.7, -23.6], size: [0.42, 4.2, 7.16], isTestProxy: false },
    { id: "ai-main-hall-wall-east", label: "大雄宝殿东山墙", kind: "box", category: "building", center: [6.3, 2.7, -23.6], size: [0.42, 4.2, 7.16], isTestProxy: false },
    { id: "ai-main-hall-front-wing-west", label: "大雄宝殿前檐西隔扇墙", kind: "box", category: "building", center: [-4.2, 2.7, -20.22], size: [4.2, 4.2, 0.42], isTestProxy: false },
    { id: "ai-main-hall-front-wing-east", label: "大雄宝殿前檐东隔扇墙", kind: "box", category: "building", center: [4.2, 2.7, -20.22], size: [4.2, 4.2, 0.42], isTestProxy: false },
    { id: "ai-main-hall-back-wall", label: "大雄宝殿后殿实墙", kind: "box", category: "building", center: [0, 2.7, -26.98], size: [13.02, 4.2, 0.42], isTestProxy: false },
    { id: "ai-main-hall-buddha-throne", label: "大雄宝殿佛像莲花须弥座", kind: "cylinder", category: "obstacle", center: [AI_TEMPLE_COORDS.buddhaStatuePos[0], AI_TEMPLE_COORDS.buddhaStatuePos[2]], radius: 1.05, minY: 0.6, maxY: 4.5, isTestProxy: false },
    { id: "ai-main-hall-altar-table", label: "大雄宝殿紫檀供案", kind: "box", category: "obstacle", center: [AI_TEMPLE_COORDS.altarTablePos[0], 1.06, AI_TEMPLE_COORDS.altarTablePos[2]], size: [3.04, 0.88, 0.84], isTestProxy: false },
    { id: "ai-main-hall-lamp-stand-west", label: "大殿长明灯台", kind: "cylinder", category: "obstacle", center: [AI_TEMPLE_COORDS.mainLampStandPos[0], AI_TEMPLE_COORDS.mainLampStandPos[2]], radius: 0.34, minY: 0.6, maxY: 2.2, isTestProxy: false },
    { id: "ai-main-hall-lamp-stand-east", label: "大殿东灯台", kind: "cylinder", category: "obstacle", center: [AI_TEMPLE_COORDS.companionLampStandPos[0], AI_TEMPLE_COORDS.companionLampStandPos[2]], radius: 0.34, minY: 0.6, maxY: 2.2, isTestProxy: false },
  );
  for (const px of [-6.3, -2.5, 2.5, 6.3]) {
    proxies.push({ id: `ai-main-hall-porch-col-${px}`, label: "大雄宝殿前廊红柱", kind: "cylinder", category: "pillar", center: [px, -19.65], radius: 0.24, minY: 0.6, maxY: 4.8, isTestProxy: false });
  }
  for (const jx of [-4.4, 4.4]) {
    proxies.push({ id: `ai-main-hall-jinzhu-col-${jx}`, label: "大雄宝殿室内金柱", kind: "cylinder", category: "pillar", center: [jx, -23.6], radius: 0.24, minY: 0.6, maxY: 4.8, isTestProxy: false });
  }

  // ============================================================================
  // 2. FROZEN V7.3 #04 观音殿碰撞代理
  // ============================================================================
  {
    const gp = GUANYIN_HALL_V73_PLACEMENT;
    addHallEnclosureProxies(
      proxies,
      "#04",
      "观音殿",
      gp.anchorPosition,
      gp.anchorRotationYDeg,
      gp.spec.spanWidth,
      gp.spec.spanDepth,
      gp.spec.porchDepth ?? 1.4,
      gp.spec.stylobateHeight,
      2.8,
      1.3,
      0.7,
      2.6,
      3.4,
      1.26,
      {
        porchXs: [-4.9, -2.1, 2.1, 4.9],
        jinzhuXs: [-2.1, 2.1],
      },
    );
  }

  // ============================================================================
  // 3. #01 山门 + #02 天王殿 + #05 地藏殿 + #06..#27 建筑代理
  // ============================================================================
  // #01 V8.2 恢弘重檐歇山大山门 [0, 0, 46.0]: 26.0m×7.6m, stylo 28.4m×8.4m Y=0.76m, 3 N/S portals (center [-2.4, 2.4], sides [-9.4, -6.4] & [6.4, 9.4])
  proxies.push(
    { id: "#01-wall-w", label: "山门西山墙", kind: "box", category: "building", center: [-13.0, 3.5, 46.0], size: [0.48, 5.5, 8.08], isTestProxy: false },
    { id: "#01-wall-e", label: "山门东山墙", kind: "box", category: "building", center: [13.0, 3.5, 46.0], size: [0.48, 5.5, 8.08], isTestProxy: false },
    { id: "#01-pier-sw1", label: "山门南壁西段", kind: "box", category: "building", center: [-11.2, 3.5, 49.8], size: [3.6, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-sw2", label: "山门南壁左中隔墙", kind: "box", category: "building", center: [-4.4, 3.5, 49.8], size: [4.0, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-se2", label: "山门南壁右中隔墙", kind: "box", category: "building", center: [4.4, 3.5, 49.8], size: [4.0, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-se1", label: "山门南壁东段", kind: "box", category: "building", center: [11.2, 3.5, 49.8], size: [3.6, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-nw1", label: "山门北壁西段", kind: "box", category: "building", center: [-11.2, 3.5, 42.2], size: [3.6, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-nw2", label: "山门北壁左中隔墙", kind: "box", category: "building", center: [-4.4, 3.5, 42.2], size: [4.0, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-ne2", label: "山门北壁右中隔墙", kind: "box", category: "building", center: [4.4, 3.5, 42.2], size: [4.0, 5.5, 0.48], isTestProxy: false },
    { id: "#01-pier-ne1", label: "山门北壁东段", kind: "box", category: "building", center: [11.2, 3.5, 42.2], size: [3.6, 5.5, 0.48], isTestProxy: false },
    { id: "#01-jinzhu-w", label: "山门西金柱", kind: "cylinder", category: "pillar", center: [-4.8, 46.0], radius: 0.26, minY: 0.76, maxY: 6.1, isTestProxy: false },
    { id: "#01-jinzhu-e", label: "山门东金柱", kind: "cylinder", category: "pillar", center: [4.8, 46.0], radius: 0.26, minY: 0.76, maxY: 6.1, isTestProxy: false },
    // Stylobate rails leaving 3 N/S stair flights open
    { id: "#01-rail-sw1", label: "山门南台基西段栏", kind: "box", category: "wall", center: [-11.9, 1.06, 50.06], size: [4.08, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-sw2", label: "山门南台基左中栏", kind: "box", category: "wall", center: [-4.45, 1.06, 50.06], size: [2.98, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-se2", label: "山门南台基右中栏", kind: "box", category: "wall", center: [4.45, 1.06, 50.06], size: [2.98, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-se1", label: "山门南台基东段栏", kind: "box", category: "wall", center: [11.9, 1.06, 50.06], size: [4.08, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-nw1", label: "山门北台基西段栏", kind: "box", category: "wall", center: [-11.9, 1.06, 41.94], size: [4.08, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-nw2", label: "山门北台基左中栏", kind: "box", category: "wall", center: [-4.45, 1.06, 41.94], size: [2.98, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-ne2", label: "山门北台基右中栏", kind: "box", category: "wall", center: [4.45, 1.06, 41.94], size: [2.98, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-ne1", label: "山门北台基东段栏", kind: "box", category: "wall", center: [11.9, 1.06, 41.94], size: [4.08, 0.9, 0.24], isTestProxy: false },
    { id: "#01-rail-ws", label: "山门西台基南段栏", kind: "box", category: "wall", center: [-14.08, 1.06, 48.18], size: [0.24, 0.9, 3.5], isTestProxy: false },
    { id: "#01-rail-wn", label: "山门西台基北段栏", kind: "box", category: "wall", center: [-14.08, 1.06, 43.82], size: [0.24, 0.9, 3.5], isTestProxy: false },
    { id: "#01-rail-es", label: "山门东台基南段栏", kind: "box", category: "wall", center: [14.08, 1.06, 48.18], size: [0.24, 0.9, 3.5], isTestProxy: false },
    { id: "#01-rail-en", label: "山门东台基北段栏", kind: "box", category: "wall", center: [14.08, 1.06, 43.82], size: [0.24, 0.9, 3.5], isTestProxy: false },
    // Stair cheeks flanking all 3 N/S stair flights (Z: 50.2..51.5 & 40.5..41.8)
    { id: "#01-cheek-scw", label: "山门南中阶西垂带", kind: "box", category: "wall", center: [-2.72, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-sce", label: "山门南中阶东垂带", kind: "box", category: "wall", center: [2.72, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-sww", label: "山门南西阶西垂带", kind: "box", category: "wall", center: [-9.62, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-swe", label: "山门南西阶东垂带", kind: "box", category: "wall", center: [-6.18, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-sew", label: "山门南东阶西垂带", kind: "box", category: "wall", center: [6.18, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-see", label: "山门南东阶东垂带", kind: "box", category: "wall", center: [9.62, 0.54, 50.85], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-ncw", label: "山门北中阶西垂带", kind: "box", category: "wall", center: [-2.72, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-nce", label: "山门北中阶东垂带", kind: "box", category: "wall", center: [2.72, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-nww", label: "山门北西阶西垂带", kind: "box", category: "wall", center: [-9.62, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-nwe", label: "山门北西阶东垂带", kind: "box", category: "wall", center: [-6.18, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-new", label: "山门北东阶西垂带", kind: "box", category: "wall", center: [6.18, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
    { id: "#01-cheek-nee", label: "山门北东阶东垂带", kind: "box", category: "wall", center: [9.62, 0.54, 41.15], size: [0.24, 0.95, 1.32], isTestProxy: false },
  );

  // #02 V8.2.1 扩建天王殿 [0, 0, 24.0]: 18.8m×11.2m, 3 N/S doors (center [-1.9, 1.9], sides [-7.75, -5.85] & [5.85, 7.75]), Jinzhu X=±4.0
  proxies.push(
    { id: "#02-wall-w", label: "天王殿西山墙", kind: "box", category: "building", center: [-9.4, 2.7, 24.0], size: [0.4, 4.5, 11.2], isTestProxy: false },
    { id: "#02-wall-e", label: "天王殿东山墙", kind: "box", category: "building", center: [9.4, 2.7, 24.0], size: [0.4, 4.5, 11.2], isTestProxy: false },
    { id: "#02-pier-sw1", label: "天王殿南隔墙西段", kind: "box", category: "building", center: [-8.575, 2.7, 29.6], size: [1.65, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-sw2", label: "天王殿南隔墙左中柱间", kind: "box", category: "building", center: [-3.875, 2.7, 29.6], size: [3.95, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-se2", label: "天王殿南隔墙右中柱间", kind: "box", category: "building", center: [3.875, 2.7, 29.6], size: [3.95, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-se1", label: "天王殿南隔墙东段", kind: "box", category: "building", center: [8.575, 2.7, 29.6], size: [1.65, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-nw1", label: "天王殿北隔墙西段", kind: "box", category: "building", center: [-8.575, 2.7, 18.4], size: [1.65, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-nw2", label: "天王殿北隔墙左中柱间", kind: "box", category: "building", center: [-3.875, 2.7, 18.4], size: [3.95, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-ne2", label: "天王殿北隔墙右中柱间", kind: "box", category: "building", center: [3.875, 2.7, 18.4], size: [3.95, 4.5, 0.4], isTestProxy: false },
    { id: "#02-pier-ne1", label: "天王殿北隔墙东段", kind: "box", category: "building", center: [8.575, 2.7, 18.4], size: [1.65, 4.5, 0.4], isTestProxy: false },
    // Central Maitreya/Skanda Shrine Island [2.80, 3.20, 1.80]
    { id: "#02-shrine-island", label: "天王殿中央弥勒韦驮佛龛", kind: "box", category: "obstacle", center: [0, 1.8, 24.0], size: [2.76, 3.2, 1.76], isTestProxy: false },
    { id: "#02-offering-table", label: "天王殿弥勒供案", kind: "box", category: "obstacle", center: [0, 0.85, 25.65], size: [1.5, 0.84, 0.5], isTestProxy: false },
    { id: "#02-jinzhu-w", label: "天王殿西金柱", kind: "cylinder", category: "pillar", center: [-4.0, 24.0], radius: 0.21, minY: 0.44, maxY: 5.1, isTestProxy: false },
    { id: "#02-jinzhu-e", label: "天王殿东金柱", kind: "cylinder", category: "pillar", center: [4.0, 24.0], radius: 0.21, minY: 0.44, maxY: 5.1, isTestProxy: false },
    // Four Heavenly Kings pedestals (shifted out to X=±8.35m, Z=24.0±2.1m)
    { id: "#02-king-sw", label: "天王殿西南天王座", kind: "box", category: "obstacle", center: [-8.35, 1.4, 26.1], size: [0.9, 2.4, 1.25], isTestProxy: false },
    { id: "#02-king-nw", label: "天王殿西北天王座", kind: "box", category: "obstacle", center: [-8.35, 1.4, 21.9], size: [0.9, 2.4, 1.25], isTestProxy: false },
    { id: "#02-king-se", label: "天王殿东南天王座", kind: "box", category: "obstacle", center: [8.35, 1.4, 26.1], size: [0.9, 2.4, 1.25], isTestProxy: false },
    { id: "#02-king-ne", label: "天王殿东北天王座", kind: "box", category: "obstacle", center: [8.35, 1.4, 21.9], size: [0.9, 2.4, 1.25], isTestProxy: false },
    // Stylobate rails (leaving 4.8m stairs open)
    { id: "#02-rail-sw", label: "天王殿南台基西栏", kind: "box", category: "wall", center: [-6.4, 0.75, 30.13], size: [7.6, 0.9, 0.24], isTestProxy: false },
    { id: "#02-rail-se", label: "天王殿南台基东栏", kind: "box", category: "wall", center: [6.4, 0.75, 30.13], size: [7.6, 0.9, 0.24], isTestProxy: false },
    { id: "#02-rail-nw", label: "天王殿北台基西栏", kind: "box", category: "wall", center: [-6.4, 0.75, 17.87], size: [7.6, 0.9, 0.24], isTestProxy: false },
    { id: "#02-rail-ne", label: "天王殿北台基东栏", kind: "box", category: "wall", center: [6.4, 0.75, 17.87], size: [7.6, 0.9, 0.24], isTestProxy: false },
    { id: "#02-rail-w", label: "天王殿西侧台基栏", kind: "box", category: "wall", center: [-10.28, 0.75, 24.0], size: [0.24, 0.9, 12.26], isTestProxy: false },
    { id: "#02-rail-e", label: "天王殿东侧台基栏", kind: "box", category: "wall", center: [10.28, 0.75, 24.0], size: [0.24, 0.9, 12.26], isTestProxy: false },
    { id: "#02-cheek-sw", label: "天王殿南阶西垂带", kind: "box", category: "wall", center: [-2.54, 0.37, 30.775], size: [0.24, 0.7, 1.1], isTestProxy: false },
    { id: "#02-cheek-se", label: "天王殿南阶东垂带", kind: "box", category: "wall", center: [2.54, 0.37, 30.775], size: [0.24, 0.7, 1.1], isTestProxy: false },
    { id: "#02-cheek-nw", label: "天王殿北阶西垂带", kind: "box", category: "wall", center: [-2.54, 0.37, 17.225], size: [0.24, 0.7, 1.1], isTestProxy: false },
    { id: "#02-cheek-ne", label: "天王殿北阶东垂带", kind: "box", category: "wall", center: [2.54, 0.37, 17.225], size: [0.24, 0.7, 1.1], isTestProxy: false },
  );

  // #05 地藏殿
  {
    const dSpec = buildV74DizangHallSpec();
    addHallEnclosureProxies(
      proxies,
      "#05",
      "地藏殿",
      dSpec.anchorPosition,
      dSpec.anchorRotationYDeg,
      dSpec.spanWidth,
      dSpec.spanDepth,
      dSpec.porchDepth ?? 1.4,
      dSpec.stylobateHeight,
      2.3,
      1.3,
      0.7,
      3.0,
      3.8,
      1.26,
      {
        porchXs: [-6.3, -2.5, 2.5, 6.3],
        jinzhuXs: [-3.2, 3.2],
        statueZ: -2.95,
        altarZ: -1.45,
      },
    );
  }

  // #06-#08, #13-#17, #21-#23 (using SSOT V74_WING_HALL_OPTIONS)
  const wingIds = Object.keys(V74_WING_HALL_OPTIONS) as V74WingHallId[];
  for (const id of wingIds) {
    const opts = V74_WING_HALL_OPTIONS[id];
    const rec = findV74BuildingById(id);
    const sp = buildV74WingHallSpec(id, opts);
    const isDeepWing =
      id === "#08" ||
      id === "#13" ||
      id === "#15" ||
      id === "#17" ||
      id === "#21" ||
      id === "#22" ||
      id === "#16";
    addHallEnclosureProxies(
      proxies,
      id,
      rec.name,
      rec.anchor,
      rec.rotYDeg,
      rec.bodySize.width,
      rec.bodySize.depth,
      opts.porchDepth,
      rec.stylobate.height,
      rec.stylobate.apronFront,
      rec.stylobate.apronSide,
      rec.stylobate.apronBack,
      opts.doorClearWidth,
      opts.stairWidth,
      opts.stairRun,
      {
        porchXs: [
          -sp.spanWidth * 0.5,
          -(opts.doorClearWidth * 0.5 + 0.5),
          opts.doorClearWidth * 0.5 + 0.5,
          sp.spanWidth * 0.5,
        ],
        jinzhuXs: sp.interiorColumns?.map((c) => c[0]),
        hasAltar: id !== "#14" && id !== "#23",
        statueZ: isDeepWing ? -2.95 : -2.65,
        altarZ: isDeepWing ? -1.45 : -1.25,
      },
    );

    if (id === "#14") {
      for (const tx of [-4.85, -2.15, 2.15, 4.85]) {
        proxies.push(
          v74LocalBoxProxy(
            `#14-table-${tx}`,
            "五观堂斋桌",
            "obstacle",
            tx,
            rec.stylobate.height + 0.43,
            0,
            [1.46, 0.85, 5.2],
            rec.anchor,
            rec.rotYDeg,
          ),
        );
      }
    } else if (id === "#16") {
      for (const ax of [-5.35, 5.35]) {
        for (const az of [-2.45, -0.25, 1.95]) {
          proxies.push(
            v74LocalBoxProxy(
              `#16-arhat-${ax}-${az}`,
              "罗汉堂尊像座",
              "obstacle",
              ax,
              rec.stylobate.height + 1.0,
              az,
              [0.78, 2.0, 0.78],
              rec.anchor,
              rec.rotYDeg,
            ),
          );
        }
      }
    }
  }

  // #20 藏经阁 [0, 1.2, -46.2] (17.0m×11.0m, six sutra bookcases, Merit Steles)
  {
    const rec = findV74BuildingById("#20");
    addHallEnclosureProxies(
      proxies,
      "#20",
      rec.name,
      rec.anchor,
      rec.rotYDeg,
      17.0,
      11.0,
      1.2,
      0.45,
      1.5,
      0.9,
      0.8,
      3.6,
      4.2,
      1.26,
      {
        porchXs: [-8.5, -2.9, 2.9, 8.5],
        statueZ: -3.55,
        altarZ: -1.85,
      },
    );
    for (const sx of [-7.15, 7.15]) {
      for (const sz of [-2.6, 0.8]) {
        proxies.push(
          v74LocalBoxProxy(
            `#20-bookcase-${sx}-${sz}`,
            "藏经阁经柜",
            "obstacle",
            sx,
            1.9,
            sz,
            [0.7, 2.9, 2.18],
            rec.anchor,
            rec.rotYDeg,
          ),
        );
      }
    }
    for (const bx of [-4.2, 4.2]) {
      proxies.push(
        v74LocalBoxProxy(
          `#20-bookcase-back-${bx}`,
          "藏经阁北经柜",
          "obstacle",
          bx,
          1.9,
          -4.55,
          [2.18, 2.9, 0.7],
          rec.anchor,
          rec.rotYDeg,
        ),
      );
    }
    for (const mx of [-15.6, 15.2]) {
      proxies.push({
        id: `upper-merit-stele-${mx}`,
        label: "北上院功德碑",
        kind: "box",
        category: "obstacle",
        center: [mx, 2.2, -52.0],
        size: [1.1, 2.6, 0.6],
        isTestProxy: false,
      });
    }
  }

  // V8.0 Open Gate Entrance: #09 Paifang removed, #10 refactored into symmetric off-axis wing screens + flanking stone lanterns
  proxies.push(...buildV80EntranceCollisionProxies());

  // #11 鼓楼（保持实体台体） & #12 东钟楼（开放首层大钟厅，可步入至撞木旁真实敲钟）
  {
    const bellRec = findV74BuildingById("#12");
    const bellAnchor = bellRec.anchor;
    const bellRot = bellRec.rotYDeg;
    proxies.push(
      { id: "#11-drum-tower-solid", label: "鼓楼台体", kind: "box", category: "building", center: [-9.2, 3.6, 36.5], size: [4.2, 7.2, 4.2], isTestProxy: false },
      v74LocalCylinderProxy("#12-col-sw", "钟楼西南角柱", "pillar", -1.62, 1.62, 0.22, 0.36, 3.5, bellAnchor, bellRot),
      v74LocalCylinderProxy("#12-col-se", "钟楼东南角柱", "pillar", 1.62, 1.62, 0.22, 0.36, 3.5, bellAnchor, bellRot),
      v74LocalCylinderProxy("#12-col-nw", "钟楼西北角柱", "pillar", -1.62, -1.62, 0.22, 0.36, 3.5, bellAnchor, bellRot),
      v74LocalCylinderProxy("#12-col-ne", "钟楼东北角柱", "pillar", 1.62, -1.62, 0.22, 0.36, 3.5, bellAnchor, bellRot),
      // Corner railings on N/S/E leaving West entrance (Z_local=+2.1, X_local in [-1.15, +1.15]) open
      v74LocalBoxProxy("#12-rail-back", "钟楼东缘石栏", "wall", 0, 0.78, -1.96, [3.9, 0.85, 0.22], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-rail-n", "钟楼北缘石栏", "wall", -1.96, 0.78, 0, [0.22, 0.85, 3.9], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-rail-s", "钟楼南缘石栏", "wall", 1.96, 0.78, 0, [0.22, 0.85, 3.9], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-rail-wl", "钟楼西口北侧栏", "wall", -1.62, 0.78, 1.96, [0.68, 0.85, 0.22], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-rail-wr", "钟楼西口南侧栏", "wall", 1.62, 0.78, 1.96, [0.68, 0.85, 0.22], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-cheek-n", "钟楼石阶北垂带", "wall", -1.26, 0.24, 2.52, [0.22, 0.56, 0.92], bellAnchor, bellRot),
      v74LocalBoxProxy("#12-cheek-s", "钟楼石阶南垂带", "wall", 1.26, 0.24, 2.52, [0.22, 0.56, 0.92], bellAnchor, bellRot),
      // Central suspended Great Temple Bell collision volume (walk-around clear)
      v74LocalCylinderProxy("#12-great-bell", "东钟楼青铜大钟", "obstacle", 0, -0.1, 0.62, 0.36, 3.3, bellAnchor, bellRot),
    );
  }

  // #18 东碑亭, #19 西碑亭, #25 松风亭, #26 竹影亭 (4 corner pillars + stair cheeks + stele/benches)
  for (const pavId of ["#18", "#19", "#25", "#26"] as const) {
    const rec = findV74BuildingById(pavId);
    const cOff = rec.bodySize.width * 0.5 - 0.16;
    for (const cx of [-cOff, cOff]) {
      for (const cz of [-cOff, cOff]) {
        proxies.push(v74LocalCylinderProxy(`${pavId}-col-${cx}-${cz}`, `${rec.name}亭柱`, "pillar", cx, cz, 0.22, rec.stylobate.height, rec.stylobate.height + 3.2, rec.anchor, rec.rotYDeg));
      }
    }
    const isStele = pavId === "#18" || pavId === "#19";
    const totalRun = isStele ? 1.05 : 0.76;
    const styloHalf = rec.stylobate.width * 0.5;
    proxies.push(
      v74LocalBoxProxy(`${pavId}-cheek-l`, `${rec.name}石阶垂带`, "wall", -1.11, rec.stylobate.height * 0.55, styloHalf + totalRun * 0.5, [0.22, rec.stylobate.height + 0.25, totalRun + 0.04], rec.anchor, rec.rotYDeg),
      v74LocalBoxProxy(`${pavId}-cheek-r`, `${rec.name}石阶垂带`, "wall", 1.11, rec.stylobate.height * 0.55, styloHalf + totalRun * 0.5, [0.22, rec.stylobate.height + 0.25, totalRun + 0.04], rec.anchor, rec.rotYDeg),
    );
    if (isStele) {
      proxies.push(v74LocalBoxProxy(`${pavId}-stele`, `${rec.name}碑石`, "obstacle", 0, rec.stylobate.height + 1.1, 0, [1.15, 2.2, 0.72], rec.anchor, rec.rotYDeg));
    }
  }

  // #24 灵云宝塔 [0, 4.2, -76.0] (V8.2 扩建 6.4m×6.4m 1F · 2.3m 南门贯通)
  {
    const pagAnchor: [number, number, number] = [0, 4.2, -76.0];
    proxies.push(
      v74LocalBoxProxy("#24-wall-n", "灵云宝塔北壁", "building", 0, 2.4, -2.95, [6.4, 3.6, 0.5], pagAnchor, 0),
      v74LocalBoxProxy("#24-wall-w", "灵云宝塔西壁", "building", -2.95, 2.4, 0, [0.5, 3.6, 5.9], pagAnchor, 0),
      v74LocalBoxProxy("#24-wall-e", "灵云宝塔东壁", "building", 2.95, 2.4, 0, [0.5, 3.6, 5.9], pagAnchor, 0),
      v74LocalBoxProxy("#24-wall-sw", "灵云宝塔南左壁", "building", -2.175, 2.4, 2.95, [2.05, 3.6, 0.5], pagAnchor, 0),
      v74LocalBoxProxy("#24-wall-se", "灵云宝塔南右壁", "building", 2.175, 2.4, 2.95, [2.05, 3.6, 0.5], pagAnchor, 0),
      v74LocalCylinderProxy("#24-statue", "灵云塔心佛座", "obstacle", 0, -1.75, 0.85, 0.6, 3.2, pagAnchor, 0),
      v74LocalBoxProxy("#24-rail-sw", "灵云塔台基南西栏", "wall", -2.955, 0.9, 4.28, [2.46, 1.0, 0.24], pagAnchor, 0),
      v74LocalBoxProxy("#24-rail-se", "灵云塔台基南东栏", "wall", 2.955, 0.9, 4.28, [2.46, 1.0, 0.24], pagAnchor, 0),
      v74LocalBoxProxy("#24-cheek-l", "灵云塔石阶西垂带", "wall", -1.52, 0.45, 5.05, [0.24, 0.9, 1.32], pagAnchor, 0),
      v74LocalBoxProxy("#24-cheek-r", "灵云塔石阶东垂带", "wall", 1.52, 0.45, 5.05, [0.24, 0.9, 1.32], pagAnchor, 0),
      v74LocalBoxProxy("#24-rail-n", "灵云塔台基北栏", "wall", 0, 0.9, -4.28, [8.6, 1.0, 0.24], pagAnchor, 0),
      v74LocalBoxProxy("#24-rail-w", "灵云塔台基西栏", "wall", -4.28, 0.9, 0, [0.24, 1.0, 8.6], pagAnchor, 0),
      v74LocalBoxProxy("#24-rail-e", "灵云塔台基东栏", "wall", 4.28, 0.9, 0, [0.24, 1.0, 8.6], pagAnchor, 0),
    );
  }

  // #27 后山门 [0, 1.8, -59.5] (leaving 2.80m center open)
  proxies.push(
    { id: "#27-wing-w", label: "后山门西翼墙", kind: "box", category: "building", center: [-2.4, 3.4, -59.5], size: [2.0, 3.2, 2.4], isTestProxy: false },
    { id: "#27-wing-e", label: "后山门东翼墙", kind: "box", category: "building", center: [2.4, 3.4, -59.5], size: [2.0, 3.2, 2.4], isTestProxy: false },
  );

  // PLAT-CLOUD-01 云海静修台护栏、观海静修亭四柱、观云石凳与佛香鼎 [-8, 38, -214] (24m x 18m, 南口4.4m贯通)
  {
    const cp = V74_CLOUD_PLATFORM.anchor;
    const halfW = V74_CLOUD_PLATFORM.width * 0.5;
    const halfD = V74_CLOUD_PLATFORM.depth * 0.5;
    const railX = halfW - 0.14;
    const railZ = halfD - 0.14;
    const southSegW = railX - 2.2;
    const southSegCx = 2.2 + southSegW * 0.5;
    const pavZ = -4.2;
    const pavHalfX = 3.15;
    const pavHalfZ = 2.35;
    proxies.push(
      v74LocalBoxProxy("plat-rail-n", "云海台北护栏", "wall", 0, 0.58, -railZ, [V74_CLOUD_PLATFORM.width, 1.2, 0.3], cp, 0),
      v74LocalBoxProxy("plat-rail-w", "云海台西护栏", "wall", -railX, 0.58, 0, [0.3, 1.2, V74_CLOUD_PLATFORM.depth], cp, 0),
      v74LocalBoxProxy("plat-rail-e", "云海台东护栏", "wall", railX, 0.58, 0, [0.3, 1.2, V74_CLOUD_PLATFORM.depth], cp, 0),
      v74LocalBoxProxy("plat-rail-sw", "云海台南西护栏", "wall", -southSegCx, 0.58, railZ, [southSegW + 0.2, 1.2, 0.3], cp, 0),
      v74LocalBoxProxy("plat-rail-se", "云海台南东护栏", "wall", southSegCx, 0.58, railZ, [southSegW + 0.2, 1.2, 0.3], cp, 0),
      v74LocalCylinderProxy("plat-censer", "云海台铜香鼎", "obstacle", 0, pavZ, 0.62, 0, 1.3, cp, 0),
      v74LocalCylinderProxy("plat-pav-col-nw", "观海静修亭西北柱", "pillar", -pavHalfX, pavZ - pavHalfZ, 0.21, 0, 3.8, cp, 0),
      v74LocalCylinderProxy("plat-pav-col-ne", "观海静修亭东北柱", "pillar", pavHalfX, pavZ - pavHalfZ, 0.21, 0, 3.8, cp, 0),
      v74LocalCylinderProxy("plat-pav-col-sw", "观海静修亭西南柱", "pillar", -pavHalfX, pavZ + pavHalfZ, 0.21, 0, 3.8, cp, 0),
      v74LocalCylinderProxy("plat-pav-col-se", "观海静修亭东南柱", "pillar", pavHalfX, pavZ + pavHalfZ, 0.21, 0, 3.8, cp, 0),
      v74LocalBoxProxy("plat-bench-w1", "云海台西侧南石凳", "obstacle", -10.1, 0.25, 2.2, [0.6, 0.55, 2.18], cp, 0),
      v74LocalBoxProxy("plat-bench-w2", "云海台西侧北石凳", "obstacle", -10.1, 0.25, -2.2, [0.6, 0.55, 2.18], cp, 0),
      v74LocalBoxProxy("plat-bench-e1", "云海台东侧南石凳", "obstacle", 10.1, 0.25, 2.2, [0.6, 0.55, 2.18], cp, 0),
      v74LocalBoxProxy("plat-bench-e2", "云海台东侧北石凳", "obstacle", 10.1, 0.25, -2.2, [0.6, 0.55, 2.18], cp, 0),
    );
  }

  // POND-LOTUS-01 stone rim (split N/S leaving R12-LP arched bridge Z in [-30.65, -28.35] open) & courtyard censers & outer walls
  proxies.push(
    { id: "pond-lotus-rim-n", label: "东北放生莲池北石栏", kind: "box", category: "obstacle", center: [V74_LOTUS_POND.anchor[0] - 0.15, 0.3, -31.65], size: [5.9, 1.4, 2.0], isTestProxy: false },
    { id: "pond-lotus-rim-s", label: "东北放生莲池南石栏", kind: "box", category: "obstacle", center: [V74_LOTUS_POND.anchor[0] - 0.15, 0.3, -27.35], size: [5.9, 1.4, 2.0], isTestProxy: false },
    { id: "pond-bridge-rail-n", label: "莲池拱桥北木栏", kind: "box", category: "wall", center: [21.5, 0.9, -30.58], size: [6.8, 1.1, 0.18], isTestProxy: false },
    { id: "pond-bridge-rail-s", label: "莲池拱桥南木栏", kind: "box", category: "wall", center: [21.5, 0.9, -28.42], size: [6.8, 1.1, 0.18], isTestProxy: false },
    { id: "courtyard-censer-w", label: "前院西青铜宝鼎", kind: "cylinder", category: "obstacle", center: [-5.2, -10.8], radius: 0.65, minY: 0, maxY: 1.6, isTestProxy: false },
    { id: "courtyard-censer-e", label: "前院东青铜宝鼎", kind: "cylinder", category: "obstacle", center: [5.2, -10.8], radius: 0.65, minY: 0, maxY: 1.6, isTestProxy: false },
    { id: "forecourt-sutra-pillar-w", label: "前院西石刻经幢", kind: "cylinder", category: "obstacle", center: [-16.4, 42.6], radius: 0.48, minY: 0, maxY: 2.6, isTestProxy: false },
    { id: "forecourt-sutra-pillar-e", label: "前院东石刻经幢", kind: "cylinder", category: "obstacle", center: [16.4, 42.6], radius: 0.48, minY: 0, maxY: 2.6, isTestProxy: false },
    { id: "monastery-wall-sw", label: "寺院南垣西墙", kind: "box", category: "exterior-wall", center: [-24.79, 1.35, 46.0], size: [23.58, 2.7, 0.44], isTestProxy: false },
    { id: "monastery-wall-se", label: "寺院南垣东墙", kind: "box", category: "exterior-wall", center: [24.6, 1.35, 46.0], size: [23.2, 2.7, 0.44], isTestProxy: false },
    { id: "monastery-wall-w", label: "寺院西围垣", kind: "box", category: "exterior-wall", center: [-36.8, 1.35, 6.5], size: [0.44, 2.7, 79.4], isTestProxy: false },
    { id: "monastery-wall-e-s", label: "寺院东围垣南段", kind: "box", category: "exterior-wall", center: [36.2, 1.35, 29.9], size: [0.44, 2.7, 32.6], isTestProxy: false },
    { id: "monastery-wall-e-n", label: "寺院东围垣北段", kind: "box", category: "exterior-wall", center: [36.2, 1.35, -11.4], size: [0.44, 2.7, 43.6], isTestProxy: false },
    { id: "m28-r23-cheek-n", label: "东禅门石阶北垂带", kind: "box", category: "wall", center: [38.8, 0.35, 10.48], size: [2.1, 0.9, 0.28], isTestProxy: false },
    { id: "m28-r23-cheek-s", label: "东禅门石阶南垂带", kind: "box", category: "wall", center: [38.8, 0.35, 13.52], size: [2.1, 0.9, 0.28], isTestProxy: false },
  );

  // Courtyard stone lanterns (12 instances matching v74BuildingBuilder lanternPositions)
  const courtyardLanternCoords: ReadonlyArray<[number, number, number]> = [
    [-2.4, 0, 71.0],
    [2.4, 0, 71.0],
    [-4.35, 0, 39.5],
    [4.35, 0, 39.5],
    [-2.8, 0, 12.0],
    [2.8, 0, 12.0],
    [-2.8, 0, -9.5],
    [2.8, 0, -9.5],
    [-2.8, 1.2, -39.0],
    [2.8, 1.2, -39.0],
    [-1.9, 4.2, -70.0],
    [1.9, 4.2, -70.0],
  ];
  courtyardLanternCoords.forEach(([lx, ly, lz], idx) => {
    proxies.push({
      id: `courtyard-stone-lantern-${idx}`,
      label: "寺院中轴石灯笼",
      kind: "cylinder",
      category: "obstacle",
      center: [lx, lz],
      radius: 0.28,
      minY: ly,
      maxY: ly + 1.9,
      isTestProxy: false,
    });
  });

  const meditationCol = buildV80MeditationCollisionData();
  proxies.push(...meditationCol.proxies);

  const roadStairCol = buildV74RoadStairCollisionData();
  proxies.push(...roadStairCol.cheekProxies);
  proxies.push(...buildV74ForestCollisionProxies(getV74TerrainY));

  // ============================================================================
  // 4. Multi-region Overlapping WalkableArea (union of courtyards + SSOT road/stair polygons)
  // Overlapping by >= 1.0m guarantees smooth transitions with capsuleRadius = 0.30m!
  // ============================================================================
  const regions: WalkableAreaRegion[] = [
    { id: "walk-entry-approach", label: "南麓入山阶道", kind: "stone-path", shape: "rect", minX: -2.2, maxX: 2.2, minZ: 72.5, maxZ: 89.2 },
    { id: "walk-entry-plaza", label: "南麓开阔御道与碑亭广场", kind: "courtyard", shape: "rect", minX: -14.5, maxX: 14.5, minZ: 50.0, maxZ: 76.0 },
    { id: "walk-shanmen-forecourt", label: "山门及钟鼓楼前院广场", kind: "courtyard", shape: "rect", minX: -35.8, maxX: 36.2, minZ: -34.2, maxZ: 51.8 },
    { id: "walk-upper-dharma-terrace", label: "北上院藏经阁及方丈戒堂台地", kind: "courtyard", shape: "rect", minX: -26.5, maxX: 24.5, minZ: -56.6, maxZ: -32.8 },
    { id: "walk-rear-gate-through", label: "后山门穿堂门洞", kind: "stone-path", shape: "rect", minX: -1.8, maxX: 1.8, minZ: -62.2, maxZ: -57.0 },
    { id: "walk-pagoda-plateau", label: "灵云宝塔圆角环道广场", kind: "courtyard", shape: "rect", minX: -10.5, maxX: 10.5, minZ: -86.2, maxZ: -66.8 },
    { id: "walk-west-pine-pavilion", label: "西山松风亭台地", kind: "courtyard", shape: "rect", minX: -30.5, maxX: -19.5, minZ: -93.2, maxZ: -81.0 },
    { id: "walk-east-bamboo-pavilion", label: "东山竹影亭台地", kind: "courtyard", shape: "rect", minX: 17.5, maxX: 29.5, minZ: -89.8, maxZ: -76.0 },
    { id: "walk-cloud-summit", label: "云海静修台", kind: "courtyard", shape: "rect", minX: -19.8, maxX: 3.8, minZ: -222.8, maxZ: -204.2 },
    ...meditationCol.walkableRegions,
    ...roadStairCol.walkableRegions,
  ];

  // ============================================================================
  // 5. Ground Fallback Surface Zones (strictly inner -> stair -> terrace -> outer)
  // Note: SpatialGroundDetector uses real-mesh-raycast primarily on all floor/road meshes,
  // and these zones act as accurate fallback across every hall, stair & plateau.
  // ============================================================================
  const surfaces: GroundSurfaceZone[] = [];

  // Frozen #03 Main Hall interior + stairs + terrace
  surfaces.push(
    { id: "fb-03-interior", label: "大雄宝殿内殿金砖地面", minX: -6.12, maxX: 6.12, minZ: -26.91, maxZ: -20.33, elevationY: 0.62 },
    { id: "fb-03-step-1", label: "大雄宝殿石阶第1级", minX: -2.4, maxX: 2.4, minZ: -16.05, maxZ: -15.6, elevationY: 0.15 },
    { id: "fb-03-step-2", label: "大雄宝殿石阶第2级", minX: -2.4, maxX: 2.4, minZ: -16.5, maxZ: -16.05, elevationY: 0.3 },
    { id: "fb-03-step-3", label: "大雄宝殿石阶第3级", minX: -2.4, maxX: 2.4, minZ: -16.95, maxZ: -16.5, elevationY: 0.45 },
    { id: "fb-03-step-4", label: "大雄宝殿石阶第4级", minX: -2.4, maxX: 2.4, minZ: -17.4, maxZ: -16.95, elevationY: 0.6 },
    { id: "fb-03-terrace", label: "大雄宝殿须弥月台", minX: -8.8, maxX: 8.8, minZ: -27.6, maxZ: -17.4, elevationY: 0.6 },
  );

  // Frozen #04 Guanyin Hall
  {
    const gp = GUANYIN_HALL_V73_PLACEMENT;
    const gInt = localRectToWorldBounds(-4.72, 4.72, -3.02, 3.02, gp);
    const gTer = localRectToWorldBounds(-6.2, 6.2, -3.9, 6.0, gp);
    surfaces.push(
      { id: "fb-04-int", label: "观音殿内殿金砖地面", ...gInt, elevationY: 0.44 },
      { id: "fb-04-ter", label: "观音殿花岗岩台基", ...gTer, elevationY: 0.42 },
    );
  }

  // #01 山门, #02 天王殿, #05 地藏殿, #20 藏经阁, #24 灵云塔, #27 后山门, PLAT-CLOUD-01
  surfaces.push(
    { id: "fb-01-int", label: "山门殿内金砖地面", minX: -12.5, maxX: 12.5, minZ: 42.65, maxZ: 49.35, elevationY: 0.78 },
    { id: "fb-01-stylo", label: "山门须弥台基", minX: -14.2, maxX: 14.2, minZ: 41.8, maxZ: 50.2, elevationY: 0.76 },
    { id: "fb-01-step-s1", label: "山门南阶第1级", minX: -9.5, maxX: 9.5, minZ: 51.175, maxZ: 51.5, elevationY: 0.19 },
    { id: "fb-01-step-s2", label: "山门南阶第2级", minX: -9.5, maxX: 9.5, minZ: 50.85, maxZ: 51.175, elevationY: 0.38 },
    { id: "fb-01-step-s3", label: "山门南阶第3级", minX: -9.5, maxX: 9.5, minZ: 50.525, maxZ: 50.85, elevationY: 0.57 },
    { id: "fb-01-step-s4", label: "山门南阶第4级", minX: -9.5, maxX: 9.5, minZ: 50.2, maxZ: 50.525, elevationY: 0.76 },
    { id: "fb-01-step-n1", label: "山门北阶第1级", minX: -9.5, maxX: 9.5, minZ: 40.5, maxZ: 40.825, elevationY: 0.19 },
    { id: "fb-01-step-n2", label: "山门北阶第2级", minX: -9.5, maxX: 9.5, minZ: 40.825, maxZ: 41.15, elevationY: 0.38 },
    { id: "fb-01-step-n3", label: "山门北阶第3级", minX: -9.5, maxX: 9.5, minZ: 41.15, maxZ: 41.475, elevationY: 0.57 },
    { id: "fb-01-step-n4", label: "山门北阶第4级", minX: -9.5, maxX: 9.5, minZ: 41.475, maxZ: 41.8, elevationY: 0.76 },
    { id: "fb-02-int", label: "天王殿内殿金砖地面", minX: -9.2, maxX: 9.2, minZ: 18.6, maxZ: 29.4, elevationY: 0.46 },
    { id: "fb-02-stylo", label: "天王殿台基", minX: -10.4, maxX: 10.4, minZ: 17.75, maxZ: 30.25, elevationY: 0.44 },
  );

  for (const id of ["#05", "#06", "#07", "#08", "#12", "#13", "#14", "#15", "#16", "#17", "#20", "#21", "#22", "#23", "#24", "#25", "#26", "#27"] as const) {
    const rec = findV74BuildingById(id);
    if (rec.interiorWalkable) {
      surfaces.push({
        id: `fb-${id}-int`,
        label: `${rec.name}内部地面`,
        ...rec.interiorWalkable.boundsWorld,
        elevationY: rec.interiorWalkable.floorY,
      });
    }
    const tb = v74LocalRectToWorldBounds(
      -rec.stylobate.width * 0.5,
      rec.stylobate.width * 0.5,
      -(rec.bodySize.depth * 0.5 + rec.stylobate.apronBack),
      rec.bodySize.depth * 0.5 + rec.stylobate.apronFront,
      rec.anchor,
      rec.rotYDeg,
    );
    surfaces.push({
      id: `fb-${id}-ter`,
      label: `${rec.name}台基`,
      ...tb,
      elevationY: Number((rec.anchor[1] + rec.stylobate.height).toFixed(3)),
    });
  }

  // Summit, Stairs & Rear Mountain Zone Surfaces (specific steps/landings first, broad plateaus second)
  proxies.push(...buildV80PrayerPavilionCollisionProxies());
  surfaces.push(
    ...meditationCol.groundSurfaces,
    ...roadStairCol.groundSurfaces,
    V80_PRAYER_PAVILION_SURFACE,
    { id: "fb-plat-cloud", label: "云海静修台", ...V74_CLOUD_PLATFORM.bounds, elevationY: V74_CLOUD_PLATFORM.elevationY },
    { id: "fb-pagoda-plateau", label: "灵云宝塔台地", minX: -11.5, maxX: 11.5, minZ: -85.5, maxZ: -68.0, elevationY: 4.2 },
    { id: "fb-upper-dharma", label: "北上院台地", minX: -26.5, maxX: 24.5, minZ: -56.2, maxZ: -37.2, elevationY: 1.2 },
    { id: "fb-pond-bridge", label: "莲池木构拱桥", minX: 18.1, maxX: 24.9, minZ: -30.5, maxZ: -28.5, elevationY: 0.72 },
    { id: "fb-waterside-deck", label: "莲池水榭石台", minX: 24.7, maxX: 33.4, minZ: -34.6, maxZ: -25.1, elevationY: 0.6 },
    { id: "fb-main-courtyard", label: "寺院主中庭广场", minX: -36.0, maxX: 37.8, minZ: -34.0, maxZ: 74.5, elevationY: 0.0 },
  );

  // Confirm reference count unused lint safety
  void localToWorldXZ;

  return {
    isTestProxyConfig: false,
    proxyNotice:
      "云上梵境 V8.2 全寺真实三维碰撞代理与地面射线检测配置（含 26m 恢弘山门、全寺人尺扩建殿堂、#28 静修院林间精舍与闭环幽径及沿途古木树干）。",
    walker: {
      shape: V74_WALKER_SPEC.shape,
      radius: V74_WALKER_SPEC.radius,
      height: V74_WALKER_SPEC.height,
      eyeHeight: V74_WALKER_SPEC.eyeHeight,
      stepOffset: V74_WALKER_SPEC.stepOffset,
      maxSlideIterations: V74_WALKER_SPEC.maxSlideIterations,
      substepMaxDistRatio: V74_WALKER_SPEC.substepMaxDistRatio,
    },
    walkableArea: {
      outerBounds: {
        minX: V74_WORLD_BOUNDS.minX,
        maxX: V74_WORLD_BOUNDS.maxX,
        minY: V74_WORLD_BOUNDS.minY,
        maxY: V74_WORLD_BOUNDS.maxY,
        minZ: V74_WORLD_BOUNDS.minZ,
        maxZ: V74_WORLD_BOUNDS.maxZ,
      },
      regions,
    },
    ground: {
      mode: "real-mesh-raycast",
      baseGroundY: 0.0,
      stepSmoothing: 14,
      hasRealFloorMeshes: true,
      surfaces,
    },
    proxies,
  };
}
