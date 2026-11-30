import type { SpatialSceneCollisionConfig } from "@/spatial/spatialCollisionConfig";
import type { TempleZoneType } from "@/temple/templeManifest";

const BASE_TEMPLE_WALKER = {
  shape: "capsule" as const,
  radius: 0.28,
  height: 1.72,
  eyeHeight: 1.55,
  stepOffset: 0.22,
  maxSlideIterations: 4,
  substepMaxDistRatio: 0.35,
};

/**
 * 第一套寺院空间碰撞代理与可走区域配置工厂（CollisionConfig + WalkableAreas + GroundConfig）：
 * - 依据传统中式寺院标准建筑尺度（柱径、门宽、回廊柱距、青石板路宽、三级石阶）预配
 * - 明确标注 isTestProxyConfig: true，待真实寺院 3DGS 导入后，必须使用「碰撞调试模式」对照点云实体逐根微调对齐
 */
export function createTempleZoneCollisionConfig(
  zoneType: TempleZoneType,
): SpatialSceneCollisionConfig {
  switch (zoneType) {
    case "outer-gate-approach":
    case "shanmen-gate":
      return {
        isTestProxyConfig: true,
        proxyNotice:
          "【山门区域碰撞模板】按传统三开间山门中门净宽 2.6m、木柱径 0.42m、台明 +0.30m 预设；导入真实 3DGS 后须开启碰撞调试对齐门柱与墙面。",
        walker: BASE_TEMPLE_WALKER,
        walkableArea: {
          outerBounds: {
            minX: -6.5,
            maxX: 6.5,
            minY: -0.3,
            maxY: 4.5,
            minZ: 8.5,
            maxZ: 24.0,
          },
          regions: [
            {
              id: "shanmen-south-plaza",
              label: "山门外入口石道",
              kind: "stone-path",
              shape: "rect",
              minX: -2.4,
              maxX: 2.4,
              minZ: 14.5,
              maxZ: 23.6,
            },
            {
              id: "shanmen-center-gate-passage",
              label: "山门中门穿行通道",
              kind: "gate-passage",
              shape: "rect",
              minX: -1.35,
              maxX: 1.35,
              minZ: 10.4,
              maxZ: 15.8,
            },
            {
              id: "shanmen-north-inner-path",
              label: "山门内接青石甬道",
              kind: "stone-path",
              shape: "rect",
              minX: -1.8,
              maxX: 1.8,
              minZ: 8.6,
              maxZ: 11.6,
            },
          ],
        },
        ground: {
          mode: "configured-surface",
          baseGroundY: 0.0,
          stepSmoothing: 10,
          hasRealFloorMeshes: false,
          surfaces: [
            {
              id: "shanmen-south-step-1",
              label: "山门南侧第一级石阶 (+0.15m)",
              minX: -2.0,
              maxX: 2.0,
              minZ: 14.5,
              maxZ: 15.3,
              elevationY: 0.15,
            },
            {
              id: "shanmen-plinth",
              label: "山门台明地面 (+0.30m)",
              minX: -4.5,
              maxX: 4.5,
              minZ: 11.2,
              maxZ: 14.5,
              elevationY: 0.3,
            },
            {
              id: "shanmen-north-step-1",
              label: "山门北侧下阶 (+0.15m)",
              minX: -2.0,
              maxX: 2.0,
              minZ: 10.4,
              maxZ: 11.2,
              elevationY: 0.15,
            },
          ],
        },
        proxies: [
          {
            id: "shanmen-west-wall",
            label: "山门西侧实墙代理",
            kind: "box",
            category: "wall",
            center: [-3.4, 1.8, 12.8],
            size: [4.0, 3.6, 1.4],
            isTestProxy: true,
          },
          {
            id: "shanmen-east-wall",
            label: "山门东侧实墙代理",
            kind: "box",
            category: "wall",
            center: [3.4, 1.8, 12.8],
            size: [4.0, 3.6, 1.4],
            isTestProxy: true,
          },
          {
            id: "shanmen-pillar-sw",
            label: "山门西南檐柱代理",
            kind: "cylinder",
            category: "pillar",
            center: [-1.42, 14.1],
            radius: 0.22,
            minY: 0,
            maxY: 4.0,
            isTestProxy: true,
          },
          {
            id: "shanmen-pillar-se",
            label: "山门东南檐柱代理",
            kind: "cylinder",
            category: "pillar",
            center: [1.42, 14.1],
            radius: 0.22,
            minY: 0,
            maxY: 4.0,
            isTestProxy: true,
          },
          {
            id: "shanmen-pillar-nw",
            label: "山门西北内柱代理",
            kind: "cylinder",
            category: "pillar",
            center: [-1.42, 11.5],
            radius: 0.22,
            minY: 0,
            maxY: 4.0,
            isTestProxy: true,
          },
          {
            id: "shanmen-pillar-ne",
            label: "山门东北内柱代理",
            kind: "cylinder",
            category: "pillar",
            center: [1.42, 11.5],
            radius: 0.22,
            minY: 0,
            maxY: 4.0,
            isTestProxy: true,
          },
        ],
      };

    case "inner-stone-path":
      return {
        isTestProxyConfig: true,
        proxyNotice:
          "【山门内石路碰撞模板】按 2.6m 宽青石板中轴甬道与两侧古树边界预设，导入真实 3DGS 后可校准树干位置。",
        walker: BASE_TEMPLE_WALKER,
        walkableArea: {
          outerBounds: {
            minX: -4.2,
            maxX: 4.2,
            minY: -0.3,
            maxY: 4.0,
            minZ: 0.5,
            maxZ: 10.6,
          },
          regions: [
            {
              id: "inner-central-stone-path",
              label: "山门内青石甬道",
              kind: "stone-path",
              shape: "rect",
              minX: -1.8,
              maxX: 1.8,
              minZ: 0.6,
              maxZ: 10.5,
            },
          ],
        },
        ground: {
          mode: "fixed-test-ground",
          baseGroundY: 0.0,
          stepSmoothing: 10,
          hasRealFloorMeshes: false,
          surfaces: [],
        },
        proxies: [
          {
            id: "path-tree-left",
            label: "甬道左侧古柏树干代理",
            kind: "cylinder",
            category: "obstacle",
            center: [-1.55, 5.2],
            radius: 0.34,
            minY: 0,
            maxY: 4.5,
            isTestProxy: true,
          },
          {
            id: "path-tree-right",
            label: "甬道右侧古松树干代理",
            kind: "cylinder",
            category: "obstacle",
            center: [1.58, 4.1],
            radius: 0.34,
            minY: 0,
            maxY: 4.5,
            isTestProxy: true,
          },
        ],
      };

    case "covered-corridor":
      return {
        isTestProxyConfig: true,
        proxyNotice:
          "【回廊碰撞模板】按净宽 2.2m、柱距 3.2m 传统木构回廊预设，含外侧墙面与廊柱阵列，防止穿柱穿墙。",
        walker: BASE_TEMPLE_WALKER,
        walkableArea: {
          outerBounds: {
            minX: -7.4,
            maxX: -3.2,
            minY: -0.3,
            maxY: 4.2,
            minZ: -9.8,
            maxZ: 1.8,
          },
          regions: [
            {
              id: "west-corridor-walkway",
              label: "西侧回廊通行长廊",
              kind: "corridor",
              shape: "rect",
              minX: -6.9,
              maxX: -4.1,
              minZ: -9.6,
              maxZ: 1.5,
            },
          ],
        },
        ground: {
          mode: "configured-surface",
          baseGroundY: 0.15,
          stepSmoothing: 10,
          hasRealFloorMeshes: false,
          surfaces: [],
        },
        proxies: [
          {
            id: "corridor-outer-west-wall",
            label: "回廊外侧围墙代理",
            kind: "box",
            category: "exterior-wall",
            center: [-7.1, 1.8, -4.0],
            size: [0.45, 3.6, 11.4],
            isTestProxy: true,
          },
          {
            id: "corridor-pillar-01",
            label: "回廊檐柱 #1",
            kind: "cylinder",
            category: "pillar",
            center: [-4.35, 0.8],
            radius: 0.19,
            minY: 0,
            maxY: 3.6,
            isTestProxy: true,
          },
          {
            id: "corridor-pillar-02",
            label: "回廊檐柱 #2",
            kind: "cylinder",
            category: "pillar",
            center: [-4.35, -2.4],
            radius: 0.19,
            minY: 0,
            maxY: 3.6,
            isTestProxy: true,
          },
          {
            id: "corridor-pillar-03",
            label: "回廊檐柱 #3",
            kind: "cylinder",
            category: "pillar",
            center: [-4.35, -5.6],
            radius: 0.19,
            minY: 0,
            maxY: 3.6,
            isTestProxy: true,
          },
          {
            id: "corridor-pillar-04",
            label: "回廊檐柱 #4",
            kind: "cylinder",
            category: "pillar",
            center: [-4.35, -8.8],
            radius: 0.19,
            minY: 0,
            maxY: 3.6,
            isTestProxy: true,
          },
        ],
      };

    case "front-courtyard":
    case "daxiong-forecourt":
      return {
        isTestProxyConfig: true,
        proxyNotice:
          "【前院与大雄宝殿前庭碰撞模板】含庭院广场、宝鼎香炉圆形障碍及大殿月台三级石阶（每级 +0.15m），接入真实扫描后核对月台边缘即可。",
        walker: BASE_TEMPLE_WALKER,
        walkableArea: {
          outerBounds: {
            minX: -7.5,
            maxX: 7.5,
            minY: -0.3,
            maxY: 4.5,
            minZ: -13.5,
            maxZ: 2.5,
          },
          regions: [
            {
              id: "temple-front-courtyard-zone",
              label: "寺院前院广场",
              kind: "courtyard",
              shape: "rect",
              minX: -6.2,
              maxX: 6.2,
              minZ: -5.8,
              maxZ: 2.2,
            },
            {
              id: "daxiong-forecourt-plaza",
              label: "大雄宝殿前庭月台下广场",
              kind: "hall-plaza",
              shape: "rect",
              minX: -7.0,
              maxX: 7.0,
              minZ: -13.2,
              maxZ: -5.5,
            },
          ],
        },
        ground: {
          mode: "configured-surface",
          baseGroundY: 0.0,
          stepSmoothing: 10,
          hasRealFloorMeshes: false,
          surfaces: [
            {
              id: "daxiong-stair-step-1",
              label: "大殿月台一级石阶 (+0.15m)",
              minX: -2.4,
              maxX: 2.4,
              minZ: -11.4,
              maxZ: -10.8,
              elevationY: 0.15,
            },
            {
              id: "daxiong-stair-step-2",
              label: "大殿月台二级石阶 (+0.30m)",
              minX: -2.4,
              maxX: 2.4,
              minZ: -12.0,
              maxZ: -11.4,
              elevationY: 0.3,
            },
            {
              id: "daxiong-terrace-top",
              label: "大殿月台平台 (+0.45m)",
              minX: -5.5,
              maxX: 5.5,
              minZ: -13.3,
              maxZ: -12.0,
              elevationY: 0.45,
            },
          ],
        },
        proxies: [
          {
            id: "courtyard-incense-cauldron",
            label: "前庭青铜宝鼎香炉障碍代理",
            kind: "cylinder",
            category: "obstacle",
            center: [0, -8.8],
            radius: 0.72,
            minY: 0,
            maxY: 1.9,
            isTestProxy: true,
          },
          {
            id: "daxiong-terrace-balustrade-west",
            label: "月台西侧石栏墙代理",
            kind: "box",
            category: "wall",
            center: [-4.2, 0.9, -11.4],
            size: [3.4, 1.3, 0.45],
            isTestProxy: true,
          },
          {
            id: "daxiong-terrace-balustrade-east",
            label: "月台东侧石栏墙代理",
            kind: "box",
            category: "wall",
            center: [4.2, 0.9, -11.4],
            size: [3.4, 1.3, 0.45],
            isTestProxy: true,
          },
          {
            id: "daxiong-front-hall-solid",
            label: "大雄宝殿北侧实墙预留阻挡体（二期入口衔接处）",
            kind: "box",
            category: "hall-solid",
            center: [0, 2.2, -13.45],
            size: [12.0, 4.2, 0.5],
            isTestProxy: true,
          },
        ],
      };

    case "daxiong-exterior":
    case "daxiong-entrance":
    case "daxiong-interior":
    case "side-courtyard":
    default:
      return {
        isTestProxyConfig: true,
        proxyNotice:
          "【二期扩展区域预设碰撞模板】待二期获取真实建筑内部/月台 3DGS 扫描后进行坐标与柱网实测校准。",
        walker: BASE_TEMPLE_WALKER,
        walkableArea: {
          outerBounds: {
            minX: -8.0,
            maxX: 8.0,
            minY: -0.3,
            maxY: 5.0,
            minZ: -26.0,
            maxZ: -2.0,
          },
          regions: [],
        },
        ground: {
          mode: "configured-surface",
          baseGroundY:
            zoneType === "daxiong-interior" || zoneType === "daxiong-entrance"
              ? 0.75
              : zoneType === "daxiong-exterior"
                ? 0.45
                : 0.0,
          stepSmoothing: 10,
          hasRealFloorMeshes: false,
          surfaces: [],
        },
        proxies:
          zoneType === "daxiong-interior"
            ? [
                {
                  id: "daxiong-altar-solid",
                  label: "大殿供桌障碍代理（二期预留）",
                  kind: "box",
                  category: "obstacle",
                  center: [0, 1.3, -22.8],
                  size: [3.2, 1.2, 1.0],
                  isTestProxy: true,
                },
                {
                  id: "daxiong-buddha-pedestal-solid",
                  label: "大殿须弥座佛台代理（二期预留）",
                  kind: "box",
                  category: "hall-solid",
                  center: [0, 2.2, -24.5],
                  size: [4.6, 3.2, 1.8],
                  isTestProxy: true,
                },
              ]
            : [],
      };
  }
}
