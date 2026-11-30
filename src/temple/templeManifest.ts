export type SpatialMediaClassification =
  | "ai-concept"
  | "photo"
  | "panorama"
  | "video"
  | "photogrammetry-mesh"
  | "gaussian-splatting-3dgs"
  | "manual-collision-proxy";

export type TempleZoneType =
  | "outer-gate-approach"
  | "shanmen-gate"
  | "inner-stone-path"
  | "front-courtyard"
  | "covered-corridor"
  | "daxiong-forecourt"
  | "daxiong-exterior"
  | "daxiong-entrance"
  | "daxiong-interior"
  | "side-courtyard";

export type TempleAssetLoadState =
  | "awaiting-real-scan"
  | "probing"
  | "local-imported"
  | "verified-hosted"
  | "validation-failed";

export type TempleZoneMetadata = {
  id: string;
  orderIndex: number;
  name: string;
  zoneType: TempleZoneType;
  phase: "phase-1-priority" | "phase-2-expansion";
  /** 严格区分素材类别，绝不以照片/全景/AI概念图冒充 3DGS */
  requiredAssetClassification: "gaussian-splatting-3dgs";
  collisionProxyClassification: "manual-collision-proxy";
  expectedLocalPath: string;
  recommendedFormat: "spz" | "sog" | "ply";
  assetStatus: TempleAssetLoadState;
  sourceOrigin: string;
  license: string;
  reconstructionMethod: string;
  assetVersion: string;
  /** 世界坐标基准：1 单位 = 1 米，中轴线 X=0，向北推进为 -Z，前院基准地坪 Y=0 */
  worldOriginOffset: [number, number, number];
  defaultSpawnPose: {
    position: [number, number, number];
    yawDeg: number;
    pitchDeg: number;
  };
  architecturalScaleNote: string;
  mobileBudget: {
    maxFileSizeMb: number;
    targetMaxSplats: number;
    recommendedPixelRatioCap: number;
  };
  connectedZoneIds: string[];
};

export type TempleSceneManifest = {
  manifestVersion: string;
  templeId: string;
  templeName: string;
  architecturalStyle: string;
  coordinateConvention: string;
  hasRealTempleSplatAssets: boolean;
  missingAssetsSummary: string[];
  zones: TempleZoneMetadata[];
};

export const MATERIAL_CLASSIFICATION_LABELS: Record<
  SpatialMediaClassification,
  { label: string; allowedRole: string; forbiddenSubstitution: string }
> = {
  "ai-concept": {
    label: "AI 生成概念图",
    allowedRole: "仅用于前期建筑形制参考与色彩氛围规划",
    forbiddenSubstitution: "严禁放大缩小、拼接或当作真实空间扫描场景",
  },
  photo: {
    label: "普通摄影照片",
    allowedRole: "建筑材质细节参考或重建原始输入帧",
    forbiddenSubstitution: "严禁通过透视拉伸模拟三维步行",
  },
  panorama: {
    label: "全景照片（360°）",
    allowedRole: "定点环视参考",
    forbiddenSubstitution: "严禁冒充可自由前后移动、具有真实视差的 3DGS",
  },
  video: {
    label: "现场实拍连续视频",
    allowedRole: "摄影测量与 3DGS 重建的原始输入源",
    forbiddenSubstitution: "不得误认为浏览器可直接把原始视频自动变成 3DGS",
  },
  "photogrammetry-mesh": {
    label: "摄影测量网格模型",
    allowedRole: "高精度辅助碰撞参考或实景网格对比",
    forbiddenSubstitution: "若未经过实拍重建与光影烘焙，不得冒充游戏化简模",
  },
  "gaussian-splatting-3dgs": {
    label: "3D Gaussian Splatting 重建模型",
    allowedRole: "唯一用于正式连续自由漫游的真实空间视觉资产",
    forbiddenSubstitution: "需经真实场景采集与外部重建导出（.spz/.sog/.ply）",
  },
  "manual-collision-proxy": {
    label: "手工配置空间碰撞代理",
    allowedRole: "不可见的墙柱/台阶/边界物理阻挡与防穿透层",
    forbiddenSubstitution: "绝不替代真实 3DGS 视觉渲染画面",
  },
};

export const TEMPLE_V4_MANIFEST: TempleSceneManifest = {
  manifestVersion: "4.0.0-alpha",
  templeId: "yunshang-temple-01",
  templeName: "云上梵境 · 第一座传统山林佛寺数字空间规划",
  architecturalStyle: "传统中式木构佛寺（灰瓦、深褐木柱、青石板路径、自然院落采光）",
  coordinateConvention:
    "右手坐标系 Y-up（1 单位 = 1 米）：东西轴为 X，高程为 Y（前院基准地面 Y=0.00m），沿中轴线由南山门向北大雄宝殿推进为 -Z。",
  hasRealTempleSplatAssets: false,
  missingAssetsSummary: [
    "尚缺真实寺院现场拍摄的多视角照片或缓慢环绕实拍视频源素材。",
    "尚缺经外部 3DGS 重建工具（如 Postshot / Nerfstudio / Brush / LichtFeld）训练并导出的真实寺院 .spz / .sog / .ply 点云资产。",
    "当前 public/splats/ 下仅有 MIT 开源测试资产 fireplace.spz（室内壁炉测试场景），未包含真实寺院建筑扫描，绝不用其冒充佛寺。",
  ],
  zones: [
    {
      id: "zone-01-outer-approach",
      orderIndex: 1,
      name: "01. 山门外入口",
      zoneType: "outer-gate-approach",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/01_outer_approach.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：真实寺院山门外石阶与林荫入口实拍重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "手机/相机实拍 -> SfM 位姿求解 -> 3DGS 训练 -> SPZ 压缩导出",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0, 18],
      defaultSpawnPose: { position: [0, 1.55, 22.5], yawDeg: 0, pitchDeg: -2 },
      architecturalScaleNote: "外侧石路宽约 3.2m，微缓坡接山门前石阶（每级高约 0.14m）",
      mobileBudget: {
        maxFileSizeMb: 12,
        targetMaxSplats: 900000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-02-shanmen"],
    },
    {
      id: "zone-02-shanmen",
      orderIndex: 2,
      name: "02. 山门",
      zoneType: "shanmen-gate",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/02_shanmen.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：真实三开间或单开间传统木构山门内外穿行扫描",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "含门外、门槛、门柱与门内回望重叠帧的连续环绕拍摄重建",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0.3, 12],
      defaultSpawnPose: { position: [0, 1.85, 14.8], yawDeg: 0, pitchDeg: -2 },
      architecturalScaleNote: "中门净宽约 2.6m，木柱直径约 0.42m，石质台明高 +0.30m",
      mobileBudget: {
        maxFileSizeMb: 14,
        targetMaxSplats: 1000000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-01-outer-approach", "zone-03-stone-path"],
    },
    {
      id: "zone-03-stone-path",
      orderIndex: 3,
      name: "03. 山门内石路",
      zoneType: "inner-stone-path",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/03_inner_stone_path.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：山门内青石板甬道与两侧古树/草木实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "沿甬道双侧往返拍摄（含路面斜向下视帧与中景树冠帧）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0, 5],
      defaultSpawnPose: { position: [0, 1.55, 8.8], yawDeg: 0, pitchDeg: -3 },
      architecturalScaleNote: "青石板主路宽 2.6m，两侧缓坡植栽自然收边，无悬浮石块",
      mobileBudget: {
        maxFileSizeMb: 15,
        targetMaxSplats: 1100000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-02-shanmen", "zone-04-front-courtyard"],
    },
    {
      id: "zone-04-front-courtyard",
      orderIndex: 4,
      name: "04. 前院",
      zoneType: "front-courtyard",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/04_front_courtyard.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：寺院前院空地、香鼎、树影与左右配殿立面实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "庭院网格化多圈拍摄，保持自然天光均匀（避免强逆光过曝）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0, -3],
      defaultSpawnPose: { position: [0, 1.55, 1.2], yawDeg: 0, pitchDeg: -2 },
      architecturalScaleNote: "开阔前院跨度约 14m × 10m，基准地坪 Y=0.00m",
      mobileBudget: {
        maxFileSizeMb: 18,
        targetMaxSplats: 1200000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: [
        "zone-03-stone-path",
        "zone-05-corridor",
        "zone-06-daxiong-forecourt",
      ],
    },
    {
      id: "zone-05-corridor",
      orderIndex: 5,
      name: "05. 回廊",
      zoneType: "covered-corridor",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/05_corridor.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：东/西庑木构回廊、檐柱列与转角实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "回廊中轴慢速双程走拍 + 转角处 90° 弧线多角度补拍",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [-5.5, 0.15, -4],
      defaultSpawnPose: { position: [-5.5, 1.7, 0.5], yawDeg: 0, pitchDeg: -2 },
      architecturalScaleNote: "回廊净宽 2.2m，木柱柱距 3.2m，柱径约 0.34m，廊基高 +0.15m",
      mobileBudget: {
        maxFileSizeMb: 14,
        targetMaxSplats: 1000000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: [
        "zone-04-front-courtyard",
        "zone-06-daxiong-forecourt",
        "zone-10-side-courtyard",
      ],
    },
    {
      id: "zone-06-daxiong-forecourt",
      orderIndex: 6,
      name: "06. 大雄宝殿前庭",
      zoneType: "daxiong-forecourt",
      phase: "phase-1-priority",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/06_daxiong_forecourt.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：大雄宝殿前月台石阶、香炉庭区与大殿正面远中景扫描",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "前庭广场及月台石阶多高度环拍，与大殿外部入口共享重叠定位区域",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0, -10],
      defaultSpawnPose: { position: [0, 1.55, -7.2], yawDeg: 0, pitchDeg: -1 },
      architecturalScaleNote: "月台前置广场地坪 Y=0.00m，三级石阶总抬升 +0.45m（每级 0.15m）",
      mobileBudget: {
        maxFileSizeMb: 16,
        targetMaxSplats: 1200000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: [
        "zone-04-front-courtyard",
        "zone-05-corridor",
        "zone-07-daxiong-exterior",
      ],
    },
    {
      id: "zone-07-daxiong-exterior",
      orderIndex: 7,
      name: "07. 大雄宝殿外部",
      zoneType: "daxiong-exterior",
      phase: "phase-2-expansion",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/07_daxiong_exterior.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：大雄宝殿月台、前檐柱廊与屋檐立面实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "月台环绕走拍（二期扩展）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0.45, -15],
      defaultSpawnPose: { position: [0, 2.0, -12.6], yawDeg: 0, pitchDeg: 2 },
      architecturalScaleNote: "月台台基高 +0.45m，檐廊深 2.4m，檐柱柱径约 0.46m",
      mobileBudget: {
        maxFileSizeMb: 16,
        targetMaxSplats: 1200000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-06-daxiong-forecourt", "zone-08-daxiong-entrance"],
    },
    {
      id: "zone-08-daxiong-entrance",
      orderIndex: 8,
      name: "08. 大雄宝殿入口",
      zoneType: "daxiong-entrance",
      phase: "phase-2-expansion",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/08_daxiong_entrance.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：大殿门槛内外过渡（需开启自动曝光锁定以平衡内外光比）",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "内外连续慢穿拍摄 + 室内外亮度分段对齐（二期扩展）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0.75, -18],
      defaultSpawnPose: { position: [0, 2.3, -16.8], yawDeg: 0, pitchDeg: -2 },
      architecturalScaleNote: "门槛与殿内地面高 +0.75m，门洞净宽 2.8m",
      mobileBudget: {
        maxFileSizeMb: 12,
        targetMaxSplats: 950000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-07-daxiong-exterior", "zone-09-daxiong-interior"],
    },
    {
      id: "zone-09-daxiong-interior",
      orderIndex: 9,
      name: "09. 大雄宝殿内部",
      zoneType: "daxiong-interior",
      phase: "phase-2-expansion",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/09_daxiong_interior.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：大殿内金柱、佛像主尊、供桌、拜垫与自然采光实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "殿内多机位低 ISO 慢速拍摄，确保佛像与供桌无遮挡空洞（二期扩展）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [0, 0.75, -23],
      defaultSpawnPose: { position: [0, 2.3, -19.2], yawDeg: 0, pitchDeg: 3 },
      architecturalScaleNote: "殿内地面 +0.75m，佛台及供桌按实际扫描尺度设立碰撞禁入区",
      mobileBudget: {
        maxFileSizeMb: 18,
        targetMaxSplats: 1200000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-08-daxiong-entrance"],
    },
    {
      id: "zone-10-side-courtyard",
      orderIndex: 10,
      name: "10. 侧院及连接路径",
      zoneType: "side-courtyard",
      phase: "phase-2-expansion",
      requiredAssetClassification: "gaussian-splatting-3dgs",
      collisionProxyClassification: "manual-collision-proxy",
      expectedLocalPath: "/splats/temple/10_side_courtyard.spz",
      recommendedFormat: "spz",
      assetStatus: "awaiting-real-scan",
      sourceOrigin: "待接入：回廊侧门通往静修禅院竹林与石径实景重建",
      license: "待绑定真实采集授权记录",
      reconstructionMethod: "经回廊侧门延伸至侧院小径的连续拍摄（二期扩展）",
      assetVersion: "0.0.0-awaiting",
      worldOriginOffset: [-9.5, 0.0, -4],
      defaultSpawnPose: { position: [-8.2, 1.55, -4], yawDeg: 90, pitchDeg: -2 },
      architecturalScaleNote: "侧院石径宽 1.6m，竹林植栽边缘配置柔和碰撞边界",
      mobileBudget: {
        maxFileSizeMb: 14,
        targetMaxSplats: 1000000,
        recommendedPixelRatioCap: 1.5,
      },
      connectedZoneIds: ["zone-05-corridor"],
    },
  ],
};
