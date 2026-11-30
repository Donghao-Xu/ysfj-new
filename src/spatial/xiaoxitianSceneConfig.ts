import type { SpatialSceneSpec } from "@/spatial/spatialSceneConfig";

/**
 * 山西隰县小西天（千佛庵）大雄宝殿真实 3D Gaussian Splatting (3DGS) 空间资产配置
 *
 * 资产来源与协议声明：
 * - 原始项目：FUNES.WORLD 3DGS Cultural Heritage Collection (https://funes.world/datasets/3dgs-cultural-heritage)
 * - 原始页面：https://funes.world/apps/the-hanging-sculptures-of-the-xiaoxitian
 * - 模型页面：https://funes.world/entities/xiaoxitian-thousand-buddha-nunnery-in-linfen/models/v9x3ajvo9d2nre56p4bmkcrl
 * - 原始文件：https://cdn.funes.world/xiaoxintian_final_65k_bab2c8c9bb.sog
 * - 镜像文件：https://huggingface.co/datasets/FUNESWORLD/3dgs-cultural-heritage/resolve/main/scenes/the-hanging-sculptures-of-the-xiaoxitian.sog
 * - 采集与制作：Huan Xu, Yixuan Xie（FUNES.WORLD Project，发布于 2025-12-06）
 * - 授权协议：CC BY-NC 4.0（署名-非商业性使用，仅用于云上梵境真实空间漫游技术验证）
 * - 本地托管路径：/public/splats/temple/xiaoxitian.sog（84,112,629 字节 ≈ 80.2 MB，5,987,837 个高斯点，.sog v2 格式）
 *
 * 坐标系与初始位姿说明：
 * - modelTransform 来自 FUNES 官方场景配置，将原始点云正确摆正至 Y 轴向上、右手坐标系。
 * - 经对 xiaoxitian.sog 抽样点云分布验证：大雄宝殿主悬塑墙与主佛龛沿 X∈[-15, 22]、Z∈[-12, -4.5] 展开，
 *   主尊释迦牟尼佛与中央悬塑群焦点位于 [3.124, 3.0, -5.262]，殿内开放观察走廊位于 Z∈[-3.8, +3.4]。
 * - 当前碰撞系统使用人工标定的“初步边界 + 主供案前缘 + 殿柱”代理体（isTestProxyConfig: true），
 *   用于防止穿出殿墙或直接穿入主佛台，尚未从点云自动抽取真实三角网格碰撞。
 */

export const XIAOXITIAN_METADATA = {
  assetName: "The Hanging Sculptures of the Xiaoxitian（山西隰县小西天大雄宝殿悬塑）",
  localPath: "/splats/temple/xiaoxitian.chunks.json",
  lodBalancedManifestPath: "/splats/temple/xiaoxitian-lod-balanced.chunks.json",
  lodLiteManifestPath: "/splats/temple/xiaoxitian-lod-lite.chunks.json",
  chunkSummary:
    "原始 80.2 MB .sog（11 分片）+ 离线预构建 Spark tiny_lod .spz 分级资产（平衡版 27.7 MB / 流畅版 11.0 MB）",
  format: ".sog（原始 599 万点） / .spz（分级 LoD 170 万·69 万点）",
  fileSizeBytes: 84_112_629,
  fileSizeLabel: "80.2 MB",
  splatCount: 5_987_837,
  balancedSplatCount: 1_703_936,
  liteSplatCount: 688_128,
  creators: "Huan Xu, Yixuan Xie（FUNES.WORLD Project）",
  publishedDate: "2025-12-06",
  licenseName: "CC BY-NC 4.0（署名-非商业性使用）",
  licenseUrl: "https://creativecommons.org/licenses/by-nc/4.0/",
  datasetPageUrl: "https://funes.world/datasets/3dgs-cultural-heritage",
  viewerPageUrl: "https://funes.world/apps/the-hanging-sculptures-of-the-xiaoxitian",
  cdnDownloadUrl: "https://cdn.funes.world/xiaoxintian_final_65k_bab2c8c9bb.sog",
  huggingfaceMirrorUrl:
    "https://huggingface.co/datasets/FUNESWORLD/3dgs-cultural-heritage/resolve/main/scenes/the-hanging-sculptures-of-the-xiaoxitian.sog",
} as const;

export const XIAOXITIAN_TEMPLE_SCENE_SPEC: SpatialSceneSpec = {
  id: "xiaoxitian-daxiong-funes",
  title: "山西隰县小西天 · 大雄宝殿悬塑（真实 3DGS 空间）",
  subtitle:
    "真实文化遗产三维高斯泼溅实景重建 · 分级 LoD 与动态稳帧漫游架构",
  traditionScope: "buddhist",
  asset: {
    url: XIAOXITIAN_METADATA.huggingfaceMirrorUrl,
    chunkedManifestUrl: XIAOXITIAN_METADATA.localPath,
    fallbackUrls: [XIAOXITIAN_METADATA.huggingfaceMirrorUrl],
    format: "sog",
    approxSizeLabel: XIAOXITIAN_METADATA.fileSizeLabel,
    isLocalAsset: true,
    isTempleScan: true,
    sourceOrigin: `${XIAOXITIAN_METADATA.cdnDownloadUrl}（源自 ${XIAOXITIAN_METADATA.datasetPageUrl}）`,
    license: `${XIAOXITIAN_METADATA.licenseName} · ${XIAOXITIAN_METADATA.creators}`,
    attributionNote:
      "本场景直接基于 FUNES.WORLD 实地采集的真实小西天大雄宝殿 3DGS 数据（原始 5,987,837 点 .sog 无损保留；并离线预构建 Spark tiny_lod 树切割分级 .spz 衍生资产：平衡版 1,703,936 点 / 流畅版 688,128 点），未使用任何 AI 图片、全景贴图或游戏低模替代。",
    // 完整保留原始 .sog 中的 SH3 视角光泽与材质高光过渡
    maxSh: 3,
    lodTiers: {
      lite: {
        tier: "lite",
        label: "流畅版 LoD（68.8 万点 · 11.0 MB .spz）",
        url: XIAOXITIAN_METADATA.lodLiteManifestPath,
        chunkedManifestUrl: XIAOXITIAN_METADATA.lodLiteManifestPath,
        format: "spz",
        approxSizeLabel: "11.0 MB",
        splatCount: XIAOXITIAN_METADATA.liteSplatCount,
        maxSh: 1,
        lodNote:
          "离线预构建 Spark tiny_lod 合并层级（688,128 点，较原始 599 万点削减 88.5% 渲染与排序负载，移动端与核显首选）",
      },
      balanced: {
        tier: "balanced",
        label: "平衡版 LoD（170.4 万点 · 27.7 MB .spz）",
        url: XIAOXITIAN_METADATA.lodBalancedManifestPath,
        chunkedManifestUrl: XIAOXITIAN_METADATA.lodBalancedManifestPath,
        format: "spz",
        approxSizeLabel: "27.7 MB",
        splatCount: XIAOXITIAN_METADATA.balancedSplatCount,
        maxSh: 1,
        lodNote:
          "离线预构建 Spark tiny_lod 合并层级（1,703,936 点，较原始 599 万点削减 71.5% 点云与排序回读开销，兼顾悬塑结构与流畅度）",
      },
      high: {
        tier: "high",
        label: "高质量原档（598.8 万点 · 80.2 MB .sog）",
        url: XIAOXITIAN_METADATA.huggingfaceMirrorUrl,
        chunkedManifestUrl: XIAOXITIAN_METADATA.localPath,
        fallbackUrls: [XIAOXITIAN_METADATA.huggingfaceMirrorUrl],
        format: "sog",
        approxSizeLabel: "80.2 MB",
        splatCount: XIAOXITIAN_METADATA.splatCount,
        maxSh: 3,
        lodNote:
          "原始全量无损 .sog（5,987,837 点，SH3 全阶视角光泽）+ 移动期动态分辨率/排序解耦调优",
      },
    },
  },
  transform: {
    quaternion: [
      0.39385747912640967,
      0.007077166503180985,
      0.919127481891798,
      -0.005556247089415545,
    ],
    position: [
      3.8234713368547038,
      6.34602424677694,
      9.090564203201794,
    ],
    scale: 0.9998425676156153,
  },
  navigation: {
    // 起点位于大雄宝殿东侧内廊入口安全空旷区，真实成年人站立平视高度 1.62m，朝向主殿悬塑中心 [3.124, 3.2, -5.262]
    initialPose: {
      position: [11.8, 1.62, 1.4],
      yawDeg: 52.5,
      pitchDeg: 8.2,
    },
    cameraFov: 60,
    defaultSpeed: 1.8,
    minSpeed: 0.6,
    maxSpeed: 3.8,
    walkableBounds: {
      minX: -15.5,
      maxX: 22.5,
      minY: -0.5,
      maxY: 6.0,
      minZ: -4.6,
      maxZ: 4.2,
    },
    restrictedZones: [
      {
        id: "xiaoxitian-main-altar-zone",
        label: "主尊供案与悬塑正龛止步区",
        minX: 0.4,
        maxX: 5.8,
        minZ: -4.6,
        maxZ: -2.95,
      },
    ],
    pathNodes: [
      {
        id: "xiaoxitian-east-entry",
        label: "东侧入殿视角",
        role: "entrance",
        position: [11.8, 1.62, 1.4],
        yawDeg: 52.5,
        pitchDeg: 8.2,
        connectedIds: ["xiaoxitian-center-axis"],
      },
      {
        id: "xiaoxitian-center-axis",
        label: "大殿中轴平视",
        role: "waypoint",
        position: [3.12, 1.62, 1.8],
        yawDeg: 0,
        pitchDeg: 13.0,
        connectedIds: [
          "xiaoxitian-east-entry",
          "xiaoxitian-altar-front",
          "xiaoxitian-west-bay",
        ],
      },
      {
        id: "xiaoxitian-altar-front",
        label: "主龛悬塑近瞻",
        role: "focal",
        position: [3.12, 1.62, -2.0],
        yawDeg: 0,
        pitchDeg: 20.5,
        connectedIds: ["xiaoxitian-center-axis"],
      },
      {
        id: "xiaoxitian-west-bay",
        label: "西侧回望全景",
        role: "waypoint",
        position: [-6.8, 1.62, 1.0],
        yawDeg: -57.8,
        pitchDeg: 9.5,
        connectedIds: ["xiaoxitian-center-axis"],
      },
    ],
    entranceNodeId: "xiaoxitian-east-entry",
    exitNodeId: "xiaoxitian-east-entry",
    collisionImplementation: "capsule-swept-proxy-collision",
    collisionConfig: {
      isTestProxyConfig: true,
      proxyNotice:
        "当前接入大雄宝殿四周殿墙边界、中央主供案前缘阻挡与两侧殿柱标定代理体，支持连续胶囊体碰撞止步与切向滑动；尚无由 3DGS 点云自动抽取的细粒度三角网格碰撞。",
      walker: {
        shape: "capsule",
        radius: 0.35,
        height: 1.68,
        eyeHeight: 1.62,
        stepOffset: 0.28,
        maxSlideIterations: 4,
        substepMaxDistRatio: 0.35,
      },
      walkableArea: {
        outerBounds: {
          minX: -15.5,
          maxX: 22.5,
          minY: -0.5,
          maxY: 6.0,
          minZ: -4.6,
          maxZ: 4.2,
        },
        regions: [
          {
            id: "xiaoxitian-hall-interior",
            label: "大雄宝殿五开间殿内漫游廊区",
            kind: "hall-plaza",
            shape: "rect",
            minX: -14.8,
            maxX: 21.8,
            minZ: -4.2,
            maxZ: 3.6,
          },
        ],
      },
      ground: {
        mode: "configured-surface",
        baseGroundY: 0.0,
        stepSmoothing: 10,
        hasRealFloorMeshes: false,
        surfaces: [],
      },
      proxies: [
        {
          id: "xiaoxitian-north-shrine-facade",
          label: "北侧悬塑主墙与佛龛立面代理",
          kind: "box",
          category: "wall",
          center: [3.2, 2.2, -4.95],
          size: [39.0, 6.0, 1.1],
          isTestProxy: true,
          note: "防止穿入北侧悬塑壁面与后檐结构",
        },
        {
          id: "xiaoxitian-east-wall",
          label: "东侧山墙悬塑边界代理",
          kind: "box",
          category: "exterior-wall",
          center: [22.9, 2.2, -0.3],
          size: [1.2, 6.0, 9.6],
          isTestProxy: true,
          note: "防止穿出东侧山墙",
        },
        {
          id: "xiaoxitian-west-wall",
          label: "西侧山墙悬塑边界代理",
          kind: "box",
          category: "exterior-wall",
          center: [-16.1, 2.2, -0.3],
          size: [1.2, 6.0, 9.6],
          isTestProxy: true,
          note: "防止穿出西侧山墙",
        },
        {
          id: "xiaoxitian-south-screen",
          label: "南侧殿门槛外边界代理",
          kind: "box",
          category: "exterior-wall",
          center: [3.2, 2.2, 4.35],
          size: [39.0, 6.0, 1.0],
          isTestProxy: true,
          note: "限制于大雄宝殿室内已完整采集范围",
        },
        {
          id: "xiaoxitian-central-altar-guard",
          label: "中央供桌与主佛台止步代理",
          kind: "box",
          category: "obstacle",
          center: [3.12, 1.1, -3.55],
          size: [5.4, 2.4, 1.1],
          isTestProxy: true,
          note: "保持瞻仰距离，支持沿左右侧向平滑绕行",
        },
        {
          id: "xiaoxitian-pillar-west-outer",
          label: "西侧次间金柱代理",
          kind: "cylinder",
          category: "pillar",
          center: [-8.2, -3.65],
          radius: 0.42,
          minY: -0.2,
          maxY: 4.5,
          isTestProxy: true,
        },
        {
          id: "xiaoxitian-pillar-west-inner",
          label: "西侧明间金柱代理",
          kind: "cylinder",
          category: "pillar",
          center: [-1.8, -3.65],
          radius: 0.42,
          minY: -0.2,
          maxY: 4.5,
          isTestProxy: true,
        },
        {
          id: "xiaoxitian-pillar-east-inner",
          label: "东侧明间金柱代理",
          kind: "cylinder",
          category: "pillar",
          center: [8.2, -3.65],
          radius: 0.42,
          minY: -0.2,
          maxY: 4.5,
          isTestProxy: true,
        },
        {
          id: "xiaoxitian-pillar-east-outer",
          label: "东侧次间金柱代理",
          kind: "cylinder",
          category: "pillar",
          center: [15.8, -3.65],
          radius: 0.42,
          minY: -0.2,
          maxY: 4.5,
          isTestProxy: true,
        },
      ],
    },
  },
  interactiveAnchors: [],
};
