/**
 * 云上梵境 V7.4 全寺空间规划与施工单一数据源 (SSOT)
 * 严格对齐 docs/v74-master-plan/V74_FINAL_BASELINE.json
 * 不修改任何 V7.2 / V7.3 已冻结文件，#03 与 #04 仅作只读坐标与包络参照。
 */

export type V74ZoneId =
  | "Z01-ENTRY-APPROACH"
  | "Z02-SHANMEN-FORECOURT"
  | "Z03-TIANWANG-HALL"
  | "Z04-MIDDLE-COURTYARD-WINGS"
  | "Z05-CORE-TRIPLE-HALLS"
  | "Z06-LOTUS-EAST-GARDEN"
  | "Z07-UPPER-DHARMA-TERRACE"
  | "Z08-REAR-GATE-PAGODA"
  | "Z09-REAR-PAVILIONS-TRAILS"
  | "Z10-CLOUD-PATH-SUMMIT"
  | "Z11-MEDITATION-COMPLEX";

export type V74ZoneSpec = {
  id: V74ZoneId;
  name: string;
  boundsXZ: { minX: number; maxX: number; minZ: number; maxZ: number };
  elevationRangeY: [number, number];
  description: string;
};

export type V74BuildingId =
  | "#01"
  | "#02"
  | "#03"
  | "#04"
  | "#05"
  | "#06"
  | "#07"
  | "#08"
  | "#10"
  | "#11"
  | "#12"
  | "#13"
  | "#14"
  | "#15"
  | "#16"
  | "#17"
  | "#18"
  | "#19"
  | "#20"
  | "#21"
  | "#22"
  | "#23"
  | "#24"
  | "#25"
  | "#26"
  | "#27"
  | "#28";

export type V74BuildingStatus = "FROZEN" | "APPROVED" | "V74_ACTIVE";

export type V74BuildingRecord = {
  id: V74BuildingId;
  name: string;
  plaqueTitle: string;
  zoneId: V74ZoneId;
  status: V74BuildingStatus;
  anchor: [number, number, number];
  rotYDeg: number;
  bodySize: { width: number; depth: number; height: number };
  stylobate: {
    height: number;
    width: number;
    depth: number;
    apronFront: number;
    apronBack: number;
    apronSide: number;
  };
  worldBox3: { min: [number, number, number]; max: [number, number, number] };
  interiorWalkable: {
    boundsWorld: { minX: number; maxX: number; minZ: number; maxZ: number };
    floorY: number;
  } | null;
  category:
    | "frozen-main-hall"
    | "frozen-guanyin-hall"
    | "shanmen"
    | "tianwang"
    | "dizang"
    | "side-hall"
    | "spirit-screen"
    | "bell-drum-tower"
    | "stele-pavilion"
    | "upper-library"
    | "waterside-pavilion"
    | "pagoda"
    | "mountain-pavilion"
    | "rear-gate"
    | "meditation-compound";
  note: string;
};

export type V74JunctionNode = {
  id: string;
  pos: [number, number, number];
  label: string;
};

export type V74RoadStepMeta = {
  count: number;
  riserM: number;
  treadM: number;
  note?: string;
};

export type V74RoadRecord = {
  id: string;
  name: string;
  zoneId: V74ZoneId;
  waypoints: Array<[number, number, number]>;
  width: number;
  capsuleNetClear: number;
  surfaceMaterial:
    | "granite-imperial"
    | "granite-flagstone"
    | "bluestone"
    | "cloister-stone"
    | "mountain-granite"
    | "bamboo-moss-stone"
    | "earth-stone-edge";
  steps: V74RoadStepMeta | null;
  connectsBuildings: V74BuildingId[];
  connectsNodes: string[];
  hasCornerArcs?: boolean;
};

export const V74_WALKER_SPEC = {
  shape: "capsule" as const,
  radius: 0.3,
  diameter: 0.6,
  height: 1.72,
  eyeHeight: 1.62,
  stepOffset: 0.28,
  maxSlideIterations: 4,
  substepMaxDistRatio: 0.35,
  strollSpeedMetersPerSec: 2.6,
  sprintMultiplier: 1.65,
} as const;

export const V74_INITIAL_SPAWN = {
  position: [0.0, 1.62, 76.0] as [number, number, number],
  yawDeg: 0.0,
  pitchDeg: -1.0,
};

export const V74_WORLD_BOUNDS = {
  minX: -54.0,
  maxX: 128.0,
  minY: -3.0,
  maxY: 56.0,
  minZ: -236.0,
  maxZ: 91.0,
} as const;

export const V74_ZONES: readonly V74ZoneSpec[] = [
  {
    id: "Z01-ENTRY-APPROACH",
    name: "南麓入山与开阔御道入口区",
    boundsXZ: { minX: -18.0, maxX: 18.0, minZ: 51.0, maxZ: 90.0 },
    elevationRangeY: [-1.68, 0.0],
    description: "南麓八级登阶石道、开阔直轴御道、对称双翼万佛琉璃屏与东西御碑亭",
  },
  {
    id: "Z02-SHANMEN-FORECOURT",
    name: "山门及钟鼓楼前院区",
    boundsXZ: { minX: -36.0, maxX: 36.0, minZ: 30.0, maxZ: 51.0 },
    elevationRangeY: [0.0, 0.36],
    description: "山门殿中门穿行、东西鼓楼与钟楼、前院御道",
  },
  {
    id: "Z03-TIANWANG-HALL",
    name: "天王殿中轴殿区",
    boundsXZ: { minX: -14.0, maxX: 14.0, minZ: 17.5, maxZ: 30.5 },
    elevationRangeY: [0.0, 0.42],
    description: "弥勒前供与韦驮后护岛式穿殿通道（双侧2.02m净宽旁路）",
  },
  {
    id: "Z04-MIDDLE-COURTYARD-WINGS",
    name: "中庭及东西配殿外院区",
    boundsXZ: { minX: -38.0, maxX: 36.0, minZ: -8.5, maxZ: 29.0 },
    elevationRangeY: [0.0, 0.36],
    description: "祖师殿、伽蓝殿、药师殿、禅修堂、五观堂、客堂、罗汉堂与云水客寮",
  },
  {
    id: "Z05-CORE-TRIPLE-HALLS",
    name: "核心三殿区（大雄宝殿·观音殿·地藏殿）",
    boundsXZ: { minX: -30.0, maxX: 28.0, minZ: -30.5, maxZ: -8.0 },
    elevationRangeY: [0.0, 0.62],
    description: "V7.2大雄宝殿、V7.3观音殿（东）、V7.4地藏殿（西）品字布局",
  },
  {
    id: "Z06-LOTUS-EAST-GARDEN",
    name: "东北莲池水榭静境区",
    boundsXZ: { minX: 18.0, maxX: 36.0, minZ: -36.0, maxZ: -24.0 },
    elevationRangeY: [0.0, 0.9],
    description: "东北放生莲池与临水木构莲池水榭",
  },
  {
    id: "Z07-UPPER-DHARMA-TERRACE",
    name: "北上院法堂藏经与方丈戒堂区",
    boundsXZ: { minX: -30.0, maxX: 28.0, minZ: -57.0, maxZ: -34.0 },
    elevationRangeY: [1.2, 1.65],
    description: "Y=+1.20m 台地：重楼藏经阁、东方丈室与西戒堂",
  },
  {
    id: "Z08-REAR-GATE-PAGODA",
    name: "后山门与灵云宝塔区",
    boundsXZ: { minX: -14.0, maxX: 14.0, minZ: -86.0, maxZ: -57.0 },
    elevationRangeY: [1.8, 4.8],
    description: "后山门、SL-04二十级山阶、七层灵云宝塔与圆角环道",
  },
  {
    id: "Z09-REAR-PAVILIONS-TRAILS",
    name: "后山东西观景亭与林间步道区",
    boundsXZ: { minX: -36.0, maxX: 34.0, minZ: -96.0, maxZ: -68.0 },
    elevationRangeY: [4.2, 6.3],
    description: "松风亭（西苍松坪）与竹影静修亭（东翠竹岭）",
  },
  {
    id: "Z10-CLOUD-PATH-SUMMIT",
    name: "通天云径与云海静修台区",
    boundsXZ: { minX: -34.0, maxX: 30.0, minZ: -228.0, maxZ: -84.0 },
    elevationRangeY: [4.2, 38.0],
    description: "148级七折古林通天石阶与缓坡山道穿越云层直抵 Y=+38.00m 扩建云海静修台",
  },
  {
    id: "Z11-MEDITATION-COMPLEX",
    name: "东麓静修院专修区",
    boundsXZ: { minX: 37.5, maxX: 122.0, minZ: -18.0, maxZ: 48.0 },
    elevationRangeY: [0.0, 0.62],
    description: "经东禅门 R23 四级石阶步入独立东方木构静修院（大禅堂 + 4间共修室 + 10座林间独栋静修精舍）",
  },
];

export const V74_BUILDINGS: readonly V74BuildingRecord[] = [
  {
    id: "#01",
    name: "山门",
    plaqueTitle: "云上梵境",
    zoneId: "Z02-SHANMEN-FORECOURT",
    status: "APPROVED",
    anchor: [0.0, 0.0, 46.0],
    rotYDeg: 0,
    bodySize: { width: 21.2, depth: 6.4, height: 12.05 },
    stylobate: { height: 0.72, width: 23.4, depth: 8.0, apronFront: 0.8, apronBack: 0.8, apronSide: 1.1 },
    worldBox3: { min: [-11.7, 0.0, 40.5], max: [11.7, 12.77, 51.5] },
    interiorWalkable: { boundsWorld: { minX: -10.4, maxX: 10.4, minZ: 43.0, maxZ: 49.0 }, floorY: 0.74 },
    category: "shanmen",
    note: "V8.1.1 恢弘重檐歇山三门大山门：21.2m面宽×6.4m进深×12.05m总高，0.72m须弥台基+南北三组四级石阶，中门4.20m+左右边门2.30m贯通",
  },
  {
    id: "#02",
    name: "天王殿",
    plaqueTitle: "天王宝殿",
    zoneId: "Z03-TIANWANG-HALL",
    status: "APPROVED",
    anchor: [0.0, 0.0, 24.0],
    rotYDeg: 0,
    bodySize: { width: 14.0, depth: 8.0, height: 7.38 },
    stylobate: { height: 0.42, width: 16.0, depth: 10.0, apronFront: 1.0, apronBack: 1.0, apronSide: 1.0 },
    worldBox3: { min: [-8.2, 0.0, 18.8], max: [8.2, 7.8, 29.2] },
    interiorWalkable: { boundsWorld: { minX: -6.82, maxX: 6.82, minZ: 20.18, maxZ: 27.82 }, floorY: 0.44 },
    category: "tianwang",
    note: "DEC-01：bayWidths=[3.4,7.2,3.4]，X=±3.6m 金柱，中央弥勒韦驮背龛岛绕行净宽 2.02m",
  },
  {
    id: "#03",
    name: "大雄宝殿",
    plaqueTitle: "大雄宝殿",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    status: "FROZEN",
    anchor: [0.0, 0.0, -23.6],
    rotYDeg: 0,
    bodySize: { width: 12.6, depth: 6.76, height: 7.75 },
    stylobate: { height: 0.6, width: 17.6, depth: 10.2, apronFront: 2.82, apronBack: 0.62, apronSide: 2.5 },
    worldBox3: { min: [-8.8, 0.0, -28.46], max: [8.8, 8.35, -15.6] },
    interiorWalkable: { boundsWorld: { minX: -6.09, maxX: 6.09, minZ: -26.77, maxZ: -20.22 }, floorY: 0.62 },
    category: "frozen-main-hall",
    note: "V7.2 冻结建筑（只读复用 buildMainHallStandaloneV72Spec & buildMainHallSanctuaryEnsemble）",
  },
  {
    id: "#04",
    name: "观音殿",
    plaqueTitle: "观音宝殿",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    status: "FROZEN",
    anchor: [19.5, 0.0, -14.5],
    rotYDeg: -90,
    bodySize: { width: 9.8, depth: 6.4, height: 6.18 },
    stylobate: { height: 0.42, width: 12.4, depth: 9.9, apronFront: 2.8, apronBack: 0.7, apronSide: 1.3 },
    worldBox3: { min: [12.24, 0.0, -20.7], max: [23.88, 6.6, -8.3] },
    interiorWalkable: { boundsWorld: { minX: 16.48, maxX: 22.52, minZ: -19.22, maxZ: -9.78 }, floorY: 0.44 },
    category: "frozen-guanyin-hall",
    note: "V7.3 冻结建筑（只读复用 GUANYIN_HALL_V73_PLACEMENT & buildGuanyinHallSanctuaryEnsemble）",
  },
  {
    id: "#05",
    name: "地藏殿",
    plaqueTitle: "地藏殿",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    status: "APPROVED",
    anchor: [-21.5, 0.0, -14.5],
    rotYDeg: 90,
    bodySize: { width: 9.8, depth: 6.4, height: 6.18 },
    stylobate: { height: 0.42, width: 12.4, depth: 9.9, apronFront: 2.8, apronBack: 0.7, apronSide: 1.3 },
    worldBox3: { min: [-25.88, 0.0, -20.7], max: [-14.24, 6.6, -8.3] },
    interiorWalkable: { boundsWorld: { minX: -24.52, maxX: -18.48, minZ: -19.22, maxZ: -9.78 }, floorY: 0.44 },
    category: "dizang",
    note: "西移至 [-21.5,0,-14.5] rotY=+90°，独立“地藏殿”匾额与地藏王菩萨内坛",
  },
  {
    id: "#06",
    name: "祖师殿（西配殿）",
    plaqueTitle: "祖师殿",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [-14.5, 0.0, 3.0],
    rotYDeg: 90,
    bodySize: { width: 9.0, depth: 5.4, height: 5.24 },
    stylobate: { height: 0.36, width: 10.8, depth: 7.6, apronFront: 1.7, apronBack: 0.5, apronSide: 0.9 },
    worldBox3: { min: [-18.16, 0.0, -2.46], max: [-9.64, 5.6, 8.46] },
    interiorWalkable: { boundsWorld: { minX: -17.02, maxX: -11.98, minZ: -1.32, maxZ: 7.32 }, floorY: 0.38 },
    category: "side-hall",
    note: "中庭西配殿，朝东开廊，奉禅宗达摩祖师",
  },
  {
    id: "#07",
    name: "伽蓝殿（东配殿）",
    plaqueTitle: "伽蓝殿",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [13.5, 0.0, 3.0],
    rotYDeg: -90,
    bodySize: { width: 9.0, depth: 5.4, height: 5.24 },
    stylobate: { height: 0.36, width: 10.8, depth: 7.6, apronFront: 1.7, apronBack: 0.5, apronSide: 0.9 },
    worldBox3: { min: [8.64, 0.0, -2.46], max: [17.16, 5.6, 8.46] },
    interiorWalkable: { boundsWorld: { minX: 10.98, maxX: 16.02, minZ: -1.32, maxZ: 7.32 }, floorY: 0.38 },
    category: "side-hall",
    note: "中庭东配殿，朝西开廊，奉护法伽蓝圣像",
  },
  {
    id: "#08",
    name: "药师殿",
    plaqueTitle: "药师宝殿",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [-28.5, 0.0, 3.0],
    rotYDeg: 90,
    bodySize: { width: 10.2, depth: 6.0, height: 5.64 },
    stylobate: { height: 0.36, width: 11.8, depth: 8.2, apronFront: 1.7, apronBack: 0.5, apronSide: 0.8 },
    worldBox3: { min: [-32.6, 0.0, -3.2], max: [-23.1, 6.0, 9.2] },
    interiorWalkable: { boundsWorld: { minX: -31.32, maxX: -25.68, minZ: -1.92, maxZ: 7.92 }, floorY: 0.38 },
    category: "side-hall",
    note: "西厢北主殿，面向 R10-W 西漫步道，奉东方药师琉璃光如来",
  },
  {
    id: "#10",
    name: "万佛琉璃双翼照壁",
    plaqueTitle: "万佛琉璃",
    zoneId: "Z01-ENTRY-APPROACH",
    status: "V74_ACTIVE",
    anchor: [0.0, 0.0, 60.5],
    rotYDeg: 0,
    bodySize: { width: 12.8, depth: 2.2, height: 3.92 },
    stylobate: { height: 0.34, width: 13.0, depth: 2.4, apronFront: 0.15, apronBack: 0.15, apronSide: 0.1 },
    worldBox3: { min: [-6.6, 0.0, 59.2], max: [6.6, 4.0, 61.8] },
    interiorWalkable: null,
    category: "spirit-screen",
    note: "V8.0 移除 #09 牌坊并把 #10 照壁重构为 X=±4.8m、Z=60.5m 对称斜向双翼琉璃屏，让开中轴视域直望山门宝殿",
  },
  {
    id: "#11",
    name: "鼓楼",
    plaqueTitle: "暮鼓楼",
    zoneId: "Z02-SHANMEN-FORECOURT",
    status: "V74_ACTIVE",
    anchor: [-9.2, 0.0, 36.5],
    rotYDeg: 90,
    bodySize: { width: 3.2, depth: 3.2, height: 6.84 },
    stylobate: { height: 0.36, width: 4.2, depth: 4.2, apronFront: 0.5, apronBack: 0.5, apronSide: 0.5 },
    worldBox3: { min: [-11.5, 0.0, 34.2], max: [-6.9, 7.2, 38.8] },
    interiorWalkable: null,
    category: "bell-drum-tower",
    note: "重檐四角攒尖两层鼓楼，内悬朱红大鼓，四周环台道 R06-LoopW",
  },
  {
    id: "#12",
    name: "钟楼",
    plaqueTitle: "晨钟楼",
    zoneId: "Z02-SHANMEN-FORECOURT",
    status: "V74_ACTIVE",
    anchor: [9.2, 0.0, 36.5],
    rotYDeg: -90,
    bodySize: { width: 3.2, depth: 3.2, height: 6.84 },
    stylobate: { height: 0.36, width: 4.2, depth: 4.2, apronFront: 0.5, apronBack: 0.5, apronSide: 0.5 },
    worldBox3: { min: [6.9, 0.0, 34.2], max: [11.5, 7.2, 38.8] },
    interiorWalkable: { boundsWorld: { minX: 7.25, maxX: 11.15, minZ: 34.55, maxZ: 38.45 }, floorY: 0.36 },
    category: "bell-drum-tower",
    note: "重檐四角攒尖两层钟楼，首层设步入式青铜大钟与撞木敲钟处，四周环台道 R06-LoopE",
  },
  {
    id: "#13",
    name: "禅修堂",
    plaqueTitle: "禅修堂",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [-28.5, 0.0, 20.0],
    rotYDeg: 90,
    bodySize: { width: 10.0, depth: 5.8, height: 5.04 },
    stylobate: { height: 0.36, width: 11.4, depth: 7.9, apronFront: 1.6, apronBack: 0.5, apronSide: 0.7 },
    worldBox3: { min: [-32.4, 0.0, 14.0], max: [-23.4, 5.4, 26.0] },
    interiorWalkable: { boundsWorld: { minX: -31.22, maxX: -25.78, minZ: 15.18, maxZ: 24.82 }, floorY: 0.38 },
    category: "side-hall",
    note: "西厢中进禅修止观堂，内设双排禅修蒲团与茶几",
  },
  {
    id: "#14",
    name: "五观堂（斋堂）",
    plaqueTitle: "五观堂",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [-28.5, 0.0, 36.5],
    rotYDeg: 90,
    bodySize: { width: 12.0, depth: 6.2, height: 5.24 },
    stylobate: { height: 0.36, width: 13.4, depth: 8.3, apronFront: 1.6, apronBack: 0.5, apronSide: 0.7 },
    worldBox3: { min: [-32.6, 0.0, 29.5], max: [-23.2, 5.6, 43.5] },
    interiorWalkable: { boundsWorld: { minX: -31.42, maxX: -25.58, minZ: 30.68, maxZ: 42.32 }, floorY: 0.38 },
    category: "side-hall",
    note: "西厢南进素斋五观堂，内设原木斋桌条凳",
  },
  {
    id: "#15",
    name: "客堂（延寿堂）",
    plaqueTitle: "延寿客堂",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [26.5, 0.0, 3.0],
    rotYDeg: -90,
    bodySize: { width: 9.6, depth: 5.6, height: 5.24 },
    stylobate: { height: 0.36, width: 11.0, depth: 7.7, apronFront: 1.6, apronBack: 0.5, apronSide: 0.7 },
    worldBox3: { min: [21.5, 0.0, -2.8], max: [30.3, 5.6, 8.8] },
    interiorWalkable: { boundsWorld: { minX: 23.88, maxX: 29.12, minZ: -1.62, maxZ: 7.62 }, floorY: 0.38 },
    category: "side-hall",
    note: "东厢北进客堂，迎候参礼香客",
  },
  {
    id: "#16",
    name: "罗汉堂",
    plaqueTitle: "罗汉宝殿",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [26.5, 0.0, 20.0],
    rotYDeg: -90,
    bodySize: { width: 10.8, depth: 6.0, height: 5.44 },
    stylobate: { height: 0.36, width: 12.2, depth: 8.1, apronFront: 1.6, apronBack: 0.5, apronSide: 0.7 },
    worldBox3: { min: [21.3, 0.0, 13.6], max: [30.5, 5.8, 26.4] },
    interiorWalkable: { boundsWorld: { minX: 23.68, maxX: 29.32, minZ: 14.78, maxZ: 25.22 }, floorY: 0.38 },
    category: "side-hall",
    note: "东厢中进罗汉堂，内环壁陈设金身阿罗汉莲座",
  },
  {
    id: "#17",
    name: "云水客寮",
    plaqueTitle: "云水客寮",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    status: "V74_ACTIVE",
    anchor: [26.5, 0.0, 36.5],
    rotYDeg: -90,
    bodySize: { width: 10.8, depth: 5.6, height: 4.84 },
    stylobate: { height: 0.36, width: 12.2, depth: 7.6, apronFront: 1.5, apronBack: 0.5, apronSide: 0.7 },
    worldBox3: { min: [21.7, 0.0, 30.2], max: [30.2, 5.2, 42.8] },
    interiorWalkable: { boundsWorld: { minX: 23.88, maxX: 29.12, minZ: 31.28, maxZ: 41.72 }, floorY: 0.38 },
    category: "side-hall",
    note: "东厢南进云水僧寮，对望晨钟楼",
  },
  {
    id: "#18",
    name: "东碑亭（御碑亭）",
    plaqueTitle: "御碑亭",
    zoneId: "Z01-ENTRY-APPROACH",
    status: "V74_ACTIVE",
    anchor: [11.5, 0.0, 56.5],
    rotYDeg: -90,
    bodySize: { width: 3.6, depth: 3.6, height: 5.04 },
    stylobate: { height: 0.36, width: 4.4, depth: 4.4, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [9.0, 0.0, 54.0], max: [14.0, 5.4, 59.0] },
    interiorWalkable: { boundsWorld: { minX: 9.8, maxX: 13.2, minZ: 54.8, maxZ: 58.2 }, floorY: 0.36 },
    category: "stele-pavilion",
    note: "四角攒尖开放碑亭，内立驮龙御碑",
  },
  {
    id: "#19",
    name: "西碑亭（功德接引亭）",
    plaqueTitle: "功德亭",
    zoneId: "Z01-ENTRY-APPROACH",
    status: "V74_ACTIVE",
    anchor: [-11.5, 0.0, 56.5],
    rotYDeg: 90,
    bodySize: { width: 3.6, depth: 3.6, height: 5.04 },
    stylobate: { height: 0.36, width: 4.4, depth: 4.4, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [-14.0, 0.0, 54.0], max: [-9.0, 5.4, 59.0] },
    interiorWalkable: { boundsWorld: { minX: -13.2, maxX: -9.8, minZ: 54.8, maxZ: 58.2 }, floorY: 0.36 },
    category: "stele-pavilion",
    note: "四角攒尖开放接引亭，内立功德记碑与石座",
  },
  {
    id: "#20",
    name: "藏经阁（法堂重楼）",
    plaqueTitle: "藏经宝阁",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    status: "V74_ACTIVE",
    anchor: [0.0, 1.2, -45.5],
    rotYDeg: 0,
    bodySize: { width: 14.4, depth: 8.2, height: 10.75 },
    stylobate: { height: 0.45, width: 16.4, depth: 11.0, apronFront: 2.0, apronBack: 0.8, apronSide: 1.0 },
    worldBox3: { min: [-8.6, 1.2, -51.6], max: [8.6, 12.4, -39.4] },
    interiorWalkable: { boundsWorld: { minX: -7.0, maxX: 7.0, minZ: -49.4, maxZ: -41.6 }, floorY: 1.67 },
    category: "upper-library",
    note: "立于 Y=+1.20m 北上院台地，重檐歇山两层法堂经阁，内置龙藏经柜与说法法座",
  },
  {
    id: "#21",
    name: "方丈室",
    plaqueTitle: "方丈禅院",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    status: "V74_ACTIVE",
    anchor: [19.5, 1.2, -43.5],
    rotYDeg: -90,
    bodySize: { width: 10.0, depth: 6.0, height: 5.44 },
    stylobate: { height: 0.36, width: 11.6, depth: 8.2, apronFront: 1.7, apronBack: 0.5, apronSide: 0.8 },
    worldBox3: { min: [14.2, 1.2, -49.6], max: [23.6, 7.0, -37.4] },
    interiorWalkable: { boundsWorld: { minX: 16.68, maxX: 22.32, minZ: -48.32, maxZ: -38.68 }, floorY: 1.58 },
    category: "side-hall",
    note: "立于 Y=+1.20m 东上院台地，单檐悬山雅室，内设法床茶案",
  },
  {
    id: "#22",
    name: "戒堂（念佛堂）",
    plaqueTitle: "清净戒堂",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    status: "V74_ACTIVE",
    anchor: [-21.5, 1.2, -43.5],
    rotYDeg: 90,
    bodySize: { width: 10.0, depth: 6.0, height: 5.44 },
    stylobate: { height: 0.36, width: 11.6, depth: 8.2, apronFront: 1.7, apronBack: 0.5, apronSide: 0.8 },
    worldBox3: { min: [-25.6, 1.2, -49.6], max: [-16.2, 7.0, -37.4] },
    interiorWalkable: { boundsWorld: { minX: -24.32, maxX: -18.68, minZ: -48.32, maxZ: -38.68 }, floorY: 1.58 },
    category: "side-hall",
    note: "立于 Y=+1.20m 西上院台地，内供阿弥陀佛立像与传戒法座",
  },
  {
    id: "#23",
    name: "莲池水榭",
    plaqueTitle: "莲池水榭",
    zoneId: "Z06-LOTUS-EAST-GARDEN",
    status: "V74_ACTIVE",
    anchor: [29.0, 0.6, -29.5],
    rotYDeg: -90,
    bodySize: { width: 6.4, depth: 4.2, height: 4.3 },
    stylobate: { height: 0.3, width: 7.6, depth: 5.8, apronFront: 1.2, apronBack: 0.4, apronSide: 0.6 },
    worldBox3: { min: [25.25, 0.6, -33.55], max: [31.95, 5.2, -25.45] },
    interiorWalkable: { boundsWorld: { minX: 27.1, maxX: 30.9, minZ: -32.4, maxZ: -26.6 }, floorY: 0.9 },
    category: "waterside-pavilion",
    note: "东临放生莲池 POND-LOTUS-01，西向临水凭栏",
  },
  {
    id: "#24",
    name: "灵云宝塔",
    plaqueTitle: "灵云宝塔",
    zoneId: "Z08-REAR-GATE-PAGODA",
    status: "V74_ACTIVE",
    anchor: [0.0, 4.2, -76.0],
    rotYDeg: 0,
    bodySize: { width: 5.4, depth: 5.4, height: 18.0 },
    stylobate: { height: 0.6, width: 8.0, depth: 8.0, apronFront: 1.3, apronBack: 1.3, apronSide: 1.3 },
    worldBox3: { min: [-4.0, 4.2, -80.0], max: [4.0, 22.8, -72.0] },
    interiorWalkable: { boundsWorld: { minX: -1.6, maxX: 1.6, minZ: -77.6, maxZ: -74.4 }, floorY: 4.8 },
    category: "pagoda",
    note: "七层八角/方心重檐灵云宝塔，外围 R18 圆角绕塔环道 (B1–B8)",
  },
  {
    id: "#25",
    name: "西侧后山观景亭（松风亭）",
    plaqueTitle: "松风亭",
    zoneId: "Z09-REAR-PAVILIONS-TRAILS",
    status: "APPROVED",
    anchor: [-24.0, 6.0, -86.0],
    rotYDeg: 45,
    bodySize: { width: 3.8, depth: 3.8, height: 4.5 },
    stylobate: { height: 0.3, width: 4.6, depth: 4.6, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [-27.68, 6.0, -89.68], max: [-20.32, 10.8, -82.32] },
    interiorWalkable: { boundsWorld: { minX: -25.6, maxX: -22.4, minZ: -87.6, maxZ: -84.4 }, floorY: 6.3 },
    category: "mountain-pavilion",
    note: "立于西峰松林台地 Y=+6.00m，可向东南俯瞰灵云塔与寺院重檐殿群",
  },
  {
    id: "#26",
    name: "东侧后山观景亭（竹影静修亭）",
    plaqueTitle: "竹影亭",
    zoneId: "Z09-REAR-PAVILIONS-TRAILS",
    status: "APPROVED",
    anchor: [22.0, 5.4, -82.0],
    rotYDeg: -45,
    bodySize: { width: 3.8, depth: 3.8, height: 4.5 },
    stylobate: { height: 0.3, width: 4.6, depth: 4.6, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [18.32, 5.4, -85.68], max: [25.68, 10.2, -78.32] },
    interiorWalkable: { boundsWorld: { minX: 20.4, maxX: 23.6, minZ: -83.6, maxZ: -80.4 }, floorY: 5.7 },
    category: "mountain-pavilion",
    note: "立于东侧翠竹坪 Y=+5.40m，南通莲池水榭竹径 R19-EB",
  },
  {
    id: "#27",
    name: "北侧 / 后山门",
    plaqueTitle: "慈云北门",
    zoneId: "Z08-REAR-GATE-PAGODA",
    status: "APPROVED",
    anchor: [0.0, 1.8, -59.5],
    rotYDeg: 0,
    bodySize: { width: 6.8, depth: 2.4, height: 4.36 },
    stylobate: { height: 0.24, width: 7.6, depth: 3.2, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [-4.2, 1.8, -61.5], max: [4.2, 6.4, -57.5] },
    interiorWalkable: { boundsWorld: { minX: -1.4, maxX: 1.4, minZ: -61.1, maxZ: -57.9 }, floorY: 2.04 },
    category: "rear-gate",
    note: "贯通北上院 PC0 与后山 SL-04 石阶，净门洞宽 2.80m",
  },
  {
    id: "#28",
    name: "静修院（大禅堂·共修与个人静修区）",
    plaqueTitle: "静修禅院",
    zoneId: "Z11-MEDITATION-COMPLEX",
    status: "V74_ACTIVE",
    anchor: [56.0, 0.6, 12.0],
    rotYDeg: -90,
    bodySize: { width: 32.0, depth: 40.2, height: 5.8 },
    stylobate: { height: 0.6, width: 32.4, depth: 41.1, apronFront: 0.4, apronBack: 0.4, apronSide: 0.4 },
    worldBox3: { min: [39.8, 0.0, -8.5], max: [72.2, 6.8, 32.6] },
    interiorWalkable: { boundsWorld: { minX: 40.0, maxX: 72.0, minZ: -7.9, maxZ: 32.2 }, floorY: 0.62 },
    category: "meditation-compound",
    note: "V8.0 新增 1,280m² 独立木构静修组团：迎静门厅 + 枯山水庭院 + 大禅堂(144m²) + 4共修静室 + 10个人静修室",
  },
];

export const V74_CLOUD_PLATFORM = {
  id: "PLAT-CLOUD-01",
  name: "云海静修台",
  zoneId: "Z10-CLOUD-PATH-SUMMIT" as V74ZoneId,
  anchor: [-8.0, 38.0, -214.0] as [number, number, number],
  width: 24.0,
  depth: 18.0,
  parapetHeight: 1.08,
  elevationY: 38.0,
  bounds: { minX: -20.0, maxX: 4.0, minZ: -223.0, maxZ: -205.0 },
};

export const V74_LOTUS_POND = {
  id: "POND-LOTUS-01",
  name: "东北放生莲池",
  zoneId: "Z06-LOTUS-EAST-GARDEN" as V74ZoneId,
  anchor: [21.5, -0.35, -29.5] as [number, number, number],
  waterY: -0.04,
  bounds: { minX: 18.5, maxX: 24.5, minZ: -32.5, maxZ: -26.5 },
};

export const V74_JUNCTIONS: readonly V74JunctionNode[] = [
  { id: "J-SOUTH-FOOT", pos: [0.0, -1.68, 88.0], label: "南麓入山起点" },
  { id: "J-SPAWN", pos: [0.0, 0.0, 74.0], label: "开阔迎宾石坪（直望山门大殿）" },
  { id: "J-PLAZA-S", pos: [0.0, 0.0, 60.5], label: "迎宾广场南分流点" },
  { id: "J-PLAZA-N", pos: [0.0, 0.0, 52.5], label: "迎宾广场北汇合点" },
  { id: "J-FORE-MID", pos: [0.0, 0.0, 36.5], label: "前院钟鼓楼十字枢纽" },
  { id: "J-MID-CROSS", pos: [0.0, 0.0, -5.2], label: "中庭东西横贯枢纽（Z=-5.20）" },
  { id: "J-AXIS-CORE", pos: [0.0, 0.0, -14.5], label: "核心三殿中轴分流枢纽" },
  { id: "PC1", pos: [-11.5, 0.0, -14.5], label: "地藏殿阶前西三路融合节点 (PC1)" },
  { id: "J-EAST-CORE", pos: [10.52, 0.0, -14.5], label: "观音殿支道与东绕殿转角枢纽" },
  { id: "J-REAR-CROSS", pos: [0.0, 0.0, -32.0], label: "大雄宝殿北后横道中枢" },
  { id: "J-UPPER-S", pos: [0.0, 1.2, -37.2], label: "北上院台地起点" },
  { id: "PC0", pos: [0.0, 1.2, -55.0], label: "藏经阁北侧后山门汇合节点 (PC0)" },
  { id: "J-PAGODA-S", pos: [0.0, 4.2, -68.0], label: "灵云宝塔环道南节点 (B1-B8 起点)" },
  { id: "J-PAGODA-N", pos: [0.0, 4.2, -84.0], label: "灵云宝塔环道北节点（通天云径起点）" },
];

/**
 * 灵云宝塔圆角方形环道 B1–B8（半径 R = 2.5m）离散点生成器
 */
function buildR18RoundedArcPoints(side: "west" | "east"): Array<[number, number, number]> {
  const y = 4.2;
  const r = 2.5;
  const segmentsPerArc = 6;
  const pts: Array<[number, number, number]> = [[0, y, -68.0]];

  if (side === "west") {
    pts.push([-5.5, y, -68.0]);
    // SW arc: center [-5.5, -70.5], angle from +PI/2 (S edge at -68) to +PI (W edge at -8)
    for (let i = 1; i <= segmentsPerArc; i++) {
      const a = Math.PI * 0.5 + (i / segmentsPerArc) * (Math.PI * 0.5);
      pts.push([
        Number((-5.5 + Math.cos(a) * r).toFixed(3)),
        y,
        Number((-70.5 + Math.sin(a) * r).toFixed(3)),
      ]);
    }
    // NW straight then arc: center [-5.5, -81.5], angle from PI to 1.5*PI
    pts.push([-8.0, y, -81.5]);
    for (let i = 1; i <= segmentsPerArc; i++) {
      const a = Math.PI + (i / segmentsPerArc) * (Math.PI * 0.5);
      pts.push([
        Number((-5.5 + Math.cos(a) * r).toFixed(3)),
        y,
        Number((-81.5 + Math.sin(a) * r).toFixed(3)),
      ]);
    }
    pts.push([0, y, -84.0]);
  } else {
    pts.push([5.5, y, -68.0]);
    // SE arc: center [5.5, -70.5], angle from +PI/2 to 0
    for (let i = 1; i <= segmentsPerArc; i++) {
      const a = Math.PI * 0.5 - (i / segmentsPerArc) * (Math.PI * 0.5);
      pts.push([
        Number((5.5 + Math.cos(a) * r).toFixed(3)),
        y,
        Number((-70.5 + Math.sin(a) * r).toFixed(3)),
      ]);
    }
    // NE straight then arc: center [5.5, -81.5], angle from 0 to -PI/2
    pts.push([8.0, y, -81.5]);
    for (let i = 1; i <= segmentsPerArc; i++) {
      const a = -(i / segmentsPerArc) * (Math.PI * 0.5);
      pts.push([
        Number((5.5 + Math.cos(a) * r).toFixed(3)),
        y,
        Number((-81.5 + Math.sin(a) * r).toFixed(3)),
      ]);
    }
    pts.push([0, y, -84.0]);
  }

  return pts;
}

/**
 * 全部 40 条道路完整基线定义（包含主轴、旁路、连廊、后山台阶、B1-B8圆弧环道及92级通天云径）
 */
export const V74_ROADS: readonly V74RoadRecord[] = [
  {
    id: "R01",
    name: "南麓入山步道与石阶",
    zoneId: "Z01-ENTRY-APPROACH",
    waypoints: [[0.0, -1.68, 88.0], [0.0, 0.0, 74.0]],
    width: 3.2,
    capsuleNetClear: 2.6,
    surfaceMaterial: "granite-flagstone",
    steps: { count: 8, riserM: 0.15, treadM: 0.45 },
    connectsBuildings: [],
    connectsNodes: ["J-SOUTH-FOOT", "J-SPAWN"],
  },
  {
    id: "R02",
    name: "南门开阔直轴御道",
    zoneId: "Z01-ENTRY-APPROACH",
    waypoints: [[0.0, 0.0, 74.0], [0.0, 0.0, 51.5]],
    width: 3.6,
    capsuleNetClear: 2.8,
    surfaceMaterial: "granite-imperial",
    steps: null,
    connectsBuildings: ["#01", "#10"],
    connectsNodes: ["J-SPAWN", "J-PLAZA-S", "J-PLAZA-N"],
  },
  {
    id: "R03-WS",
    name: "西碑亭接驳支路",
    zoneId: "Z01-ENTRY-APPROACH",
    waypoints: [[0.0, 0.0, 56.5], [-8.25, 0.0, 56.5]],
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#19"],
    connectsNodes: ["J-PLAZA-S", "J-PLAZA-N"],
  },
  {
    id: "R03-ES",
    name: "东碑亭接驳支路",
    zoneId: "Z01-ENTRY-APPROACH",
    waypoints: [[0.0, 0.0, 56.5], [8.25, 0.0, 56.5]],
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#18"],
    connectsNodes: ["J-PLAZA-S", "J-PLAZA-N"],
  },
  {
    id: "R04",
    name: "山门轴线穿堂道",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[0.0, 0.0, 51.5], [0.0, 0.0, 39.0]],
    width: 5.2,
    capsuleNetClear: 3.8,
    surfaceMaterial: "granite-flagstone",
    steps: { count: 4, riserM: 0.18, treadM: 0.375 },
    connectsBuildings: ["#01"],
    connectsNodes: ["J-PLAZA-N", "J-FORE-MID"],
  },
  {
    id: "R05",
    name: "前院御道（山门北至天王殿前）",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[0.0, 0.0, 39.0], [0.0, 0.0, 30.26]],
    width: 2.6,
    capsuleNetClear: 2.0,
    surfaceMaterial: "granite-imperial",
    steps: null,
    connectsBuildings: ["#01", "#02"],
    connectsNodes: ["J-FORE-MID"],
  },
  {
    id: "R06-W",
    name: "前院西横道（绕鼓楼接斋堂）",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[0.0, 0.0, 36.5], [-5.5, 0.0, 36.5], [-5.5, 0.0, 32.4], [-12.9, 0.0, 32.4], [-12.9, 0.0, 36.5], [-22.72, 0.0, 36.5]],
    width: 3.2,
    capsuleNetClear: 2.6,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#11", "#14"],
    connectsNodes: ["J-FORE-MID"],
  },
  {
    id: "R06-E",
    name: "前院东横道（绕钟楼接云水客寮）",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[0.0, 0.0, 36.5], [5.5, 0.0, 36.5], [5.5, 0.0, 32.4], [12.9, 0.0, 32.4], [12.9, 0.0, 36.5], [21.12, 0.0, 36.5]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#12", "#17"],
    connectsNodes: ["J-FORE-MID"],
  },
  {
    id: "R06-LoopW",
    name: "鼓楼四围环台道",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[-5.5, 0.0, 36.5], [-5.5, 0.0, 39.6], [-12.9, 0.0, 39.6], [-12.9, 0.0, 32.4], [-5.5, 0.0, 32.4], [-5.5, 0.0, 36.5]],
    width: 1.8,
    capsuleNetClear: 1.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#11"],
    connectsNodes: ["J-FORE-MID"],
  },
  {
    id: "R06-LoopE",
    name: "钟楼四围环台道",
    zoneId: "Z02-SHANMEN-FORECOURT",
    waypoints: [[5.5, 0.0, 36.5], [5.5, 0.0, 39.6], [12.9, 0.0, 39.6], [12.9, 0.0, 32.4], [5.5, 0.0, 32.4], [5.5, 0.0, 36.5]],
    width: 1.8,
    capsuleNetClear: 1.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#12"],
    connectsNodes: ["J-FORE-MID"],
  },
  {
    id: "R07",
    name: "穿天王殿中轴及双侧绕龛通道",
    zoneId: "Z03-TIANWANG-HALL",
    waypoints: [[0.0, 0.0, 30.26], [0.0, 0.0, 17.74]],
    width: 2.02,
    capsuleNetClear: 1.42,
    surfaceMaterial: "granite-imperial",
    steps: { count: 6, riserM: 0.14, treadM: 0.42 },
    connectsBuildings: ["#02"],
    connectsNodes: ["J-FORE-MID", "J-MID-CROSS"],
  },
  {
    id: "R08",
    name: "中庭中轴御道（天王殿至大雄宝殿丹陛）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [[0.0, 0.0, 17.74], [0.0, 0.0, -15.6]],
    width: 3.6,
    capsuleNetClear: 3.0,
    surfaceMaterial: "granite-imperial",
    steps: null,
    connectsBuildings: ["#02", "#03"],
    connectsNodes: ["J-MID-CROSS", "J-AXIS-CORE"],
  },
  {
    id: "R09",
    name: "中庭东西横贯大道（Z=-5.20）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [[-20.8, 0.0, -5.2], [19.2, 0.0, -5.2]],
    width: 3.0,
    capsuleNetClear: 2.4,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#08", "#15"],
    connectsNodes: ["J-MID-CROSS"],
  },
  {
    id: "R09-N",
    name: "中庭南横道（Z=+14.5）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [[-20.8, 0.0, 14.5], [19.2, 0.0, 14.5]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#13", "#16"],
    connectsNodes: ["J-MID-CROSS"],
  },
  {
    id: "R10-W",
    name: "西侧宽裕漫步与禅院纵轴道",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [
      [-20.8, 0.0, 36.5],
      [-20.8, 0.0, 20.0],
      [-20.8, 0.0, 3.0],
      [-20.8, 0.0, -5.2],
      [-11.5, 0.0, -5.2],
      [-11.5, 0.0, -14.5],
    ],
    width: 3.4,
    capsuleNetClear: 2.8,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#14", "#13", "#08", "#05"],
    connectsNodes: ["J-FORE-MID", "J-MID-CROSS", "PC1"],
  },
  {
    id: "R10-MW",
    name: "西内廊通道（祖师殿前至地藏殿 PC1）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [[-7.6, 0.0, 14.5], [-7.6, 0.0, 3.0], [-7.6, 0.0, -5.2], [-11.5, 0.0, -5.2], [-11.5, 0.0, -14.5]],
    width: 2.6,
    capsuleNetClear: 2.0,
    surfaceMaterial: "cloister-stone",
    steps: null,
    connectsBuildings: ["#06", "#05"],
    connectsNodes: ["J-MID-CROSS", "PC1"],
  },
  {
    id: "R10-E",
    name: "东侧客堂厢房纵轴道",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [
      [19.2, 0.0, 36.5],
      [19.2, 0.0, 20.0],
      [19.2, 0.0, 3.0],
      [19.2, 0.0, -5.2],
      [10.52, 0.0, -5.2],
      [10.52, 0.0, -14.5],
    ],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#17", "#16", "#15", "#04"],
    connectsNodes: ["J-FORE-MID", "J-MID-CROSS", "J-EAST-CORE"],
  },
  {
    id: "R10-ME",
    name: "东内廊通道（伽蓝殿前至观音殿支道）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [[6.7, 0.0, 14.5], [6.7, 0.0, 3.0], [6.7, 0.0, -5.2], [10.52, 0.0, -5.2], [10.52, 0.0, -14.5]],
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "cloister-stone",
    steps: null,
    connectsBuildings: ["#07", "#04"],
    connectsNodes: ["J-MID-CROSS", "J-EAST-CORE"],
  },
  {
    id: "R11-E",
    name: "观音殿东西青石支道（继承 V7.3）",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    waypoints: [[2.4, 0.0, -14.5], [12.24, 0.0, -14.5]],
    width: 3.4,
    capsuleNetClear: 2.8,
    surfaceMaterial: "granite-flagstone",
    steps: null,
    connectsBuildings: ["#03", "#04"],
    connectsNodes: ["J-AXIS-CORE", "J-EAST-CORE"],
  },
  {
    id: "R11-W",
    name: "地藏殿东西青石支道及 PC1 融合坪",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    waypoints: [[-2.4, 0.0, -14.5], [-14.24, 0.0, -14.5]],
    width: 3.8,
    capsuleNetClear: 3.2,
    surfaceMaterial: "granite-flagstone",
    steps: null,
    connectsBuildings: ["#03", "#05"],
    connectsNodes: ["J-AXIS-CORE", "PC1"],
  },
  {
    id: "R12-W",
    name: "大雄宝殿西侧绕殿通道（PC1 至北后横道）",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    waypoints: [[-11.5, 0.0, -14.5], [-11.5, 0.0, -32.0]],
    width: 3.0,
    capsuleNetClear: 2.4,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#03", "#05"],
    connectsNodes: ["PC1", "J-REAR-CROSS"],
  },
  {
    id: "R12-E",
    name: "大雄宝殿东侧绕殿通道（J-EAST-CORE 至北后横道）",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    waypoints: [[10.52, 0.0, -14.5], [10.52, 0.0, -32.0]],
    width: 2.6,
    capsuleNetClear: 2.0,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#03", "#04"],
    connectsNodes: ["J-EAST-CORE", "J-REAR-CROSS"],
  },
  {
    id: "R12-LP",
    name: "东北莲池水榭连道",
    zoneId: "Z06-LOTUS-EAST-GARDEN",
    waypoints: [[10.52, 0.0, -32.0], [16.5, 0.0, -32.0], [16.5, 0.6, -29.5], [24.9, 0.6, -29.5]],
    width: 2.2,
    capsuleNetClear: 1.6,
    surfaceMaterial: "bluestone",
    steps: { count: 4, riserM: 0.15, treadM: 0.4 },
    connectsBuildings: ["#23"],
    connectsNodes: ["J-REAR-CROSS"],
  },
  {
    id: "R13",
    name: "大雄宝殿北后东西贯通横道",
    zoneId: "Z05-CORE-TRIPLE-HALLS",
    waypoints: [[-11.5, 0.0, -32.0], [10.52, 0.0, -32.0]],
    width: 3.2,
    capsuleNetClear: 2.6,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#03"],
    connectsNodes: ["J-REAR-CROSS", "PC1", "J-EAST-CORE"],
  },
  {
    id: "R14",
    name: "北上院台地登临阶道（接藏经阁）",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    waypoints: [[0.0, 0.0, -32.0], [0.0, 1.2, -38.14]],
    width: 4.2,
    capsuleNetClear: 3.6,
    surfaceMaterial: "granite-imperial",
    steps: { count: 8, riserM: 0.15, treadM: 0.4 },
    connectsBuildings: ["#20"],
    connectsNodes: ["J-REAR-CROSS", "J-UPPER-S"],
  },
  {
    id: "R15-W",
    name: "北上院西通戒堂横道",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    waypoints: [[0.0, 1.2, -37.2], [-12.0, 1.2, -37.2], [-12.0, 1.2, -43.5], [-15.72, 1.2, -43.5]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#20", "#22"],
    connectsNodes: ["J-UPPER-S"],
  },
  {
    id: "R15-E",
    name: "北上院东通方丈室横道",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    waypoints: [[0.0, 1.2, -37.2], [11.5, 1.2, -37.2], [11.5, 1.2, -43.5], [13.72, 1.2, -43.5]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#20", "#21"],
    connectsNodes: ["J-UPPER-S"],
  },
  {
    id: "R16-W",
    name: "藏经阁西绕往后山门通道",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    waypoints: [[-12.0, 1.2, -43.5], [-12.0, 1.2, -55.0], [0.0, 1.2, -55.0]],
    width: 2.6,
    capsuleNetClear: 2.0,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#20", "#22", "#27"],
    connectsNodes: ["J-UPPER-S", "PC0"],
  },
  {
    id: "R16-E",
    name: "藏经阁东绕往后山门通道",
    zoneId: "Z07-UPPER-DHARMA-TERRACE",
    waypoints: [[11.5, 1.2, -43.5], [11.5, 1.2, -55.0], [0.0, 1.2, -55.0]],
    width: 2.6,
    capsuleNetClear: 2.0,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: ["#20", "#21", "#27"],
    connectsNodes: ["J-UPPER-S", "PC0"],
  },
  {
    id: "SL-04",
    name: "后山门登灵云宝塔石阶（SL-04）",
    zoneId: "Z08-REAR-GATE-PAGODA",
    waypoints: [[0.0, 1.2, -55.0], [0.0, 4.2, -68.0]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "mountain-granite",
    steps: {
      count: 20,
      riserM: 0.15,
      treadM: 0.38,
      note: "南4级 1.20->1.80m 过 #27 后山门，北两段各8级+歇脚坪升至 4.20m 灵云宝塔环道",
    },
    connectsBuildings: ["#27", "#24"],
    connectsNodes: ["PC0", "J-PAGODA-S"],
  },
  {
    id: "R18-W",
    name: "灵云宝塔方形圆角西环道（B1-B8-B7-B6）",
    zoneId: "Z08-REAR-GATE-PAGODA",
    waypoints: buildR18RoundedArcPoints("west"),
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "granite-flagstone",
    steps: null,
    connectsBuildings: ["#24"],
    connectsNodes: ["J-PAGODA-S", "J-PAGODA-N"],
    hasCornerArcs: true,
  },
  {
    id: "R18-E",
    name: "灵云宝塔方形圆角东环道（B2-B3-B4-B5）",
    zoneId: "Z08-REAR-GATE-PAGODA",
    waypoints: buildR18RoundedArcPoints("east"),
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "granite-flagstone",
    steps: null,
    connectsBuildings: ["#24"],
    connectsNodes: ["J-PAGODA-S", "J-PAGODA-N"],
    hasCornerArcs: true,
  },
  {
    id: "R19-W",
    name: "西山松径（灵云塔至西观景亭 #25）",
    zoneId: "Z09-REAR-PAVILIONS-TRAILS",
    waypoints: [[-8.0, 4.2, -76.0], [-14.5, 4.8, -79.0], [-18.5, 5.4, -81.0], [-20.32, 6.0, -82.32]],
    width: 2.0,
    capsuleNetClear: 1.4,
    surfaceMaterial: "mountain-granite",
    steps: { count: 12, riserM: 0.15, treadM: 0.4 },
    connectsBuildings: ["#24", "#25"],
    connectsNodes: ["J-PAGODA-S"],
  },
  {
    id: "R19-E",
    name: "东山竹径（灵云塔至东观景亭 #26）",
    zoneId: "Z09-REAR-PAVILIONS-TRAILS",
    waypoints: [[8.0, 4.2, -76.0], [14.5, 4.8, -77.5], [18.32, 5.4, -78.32]],
    width: 2.0,
    capsuleNetClear: 1.4,
    surfaceMaterial: "bamboo-moss-stone",
    steps: { count: 8, riserM: 0.15, treadM: 0.4 },
    connectsBuildings: ["#24", "#26"],
    connectsNodes: ["J-PAGODA-S"],
  },
  {
    id: "R19-EB",
    name: "竹径下接莲池水榭小路",
    zoneId: "Z09-REAR-PAVILIONS-TRAILS",
    waypoints: [[22.0, 5.4, -77.5], [26.0, 3.6, -64.0], [27.5, 2.0, -48.0], [24.9, 0.6, -34.8], [24.9, 0.6, -29.5]],
    width: 2.0,
    capsuleNetClear: 1.4,
    surfaceMaterial: "bamboo-moss-stone",
    steps: { count: 32, riserM: 0.15, treadM: 0.4 },
    connectsBuildings: ["#26", "#23"],
    connectsNodes: ["J-REAR-CROSS"],
  },
  {
    id: "R20",
    name: "外围环山林荫巡道（西/北/东闭合外环）",
    zoneId: "Z04-MIDDLE-COURTYARD-WINGS",
    waypoints: [
      [-20.8, 0.0, 37.8],
      [-20.8, 0.0, 44.55],
      [-35.0, 0.0, 44.55],
      [-35.0, 0.0, -14.5],
      [-32.0, 3.0, -64.0],
      [-29.5, 6.0, -86.0],
      [-29.5, 6.0, -92.0],
      [-24.0, 6.0, -92.0],
      [0.0, 6.0, -93.0],
      [22.0, 5.4, -88.5],
      [27.3, 5.4, -88.5],
      [27.3, 5.4, -82.0],
      [34.5, 0.0, -29.5],
      [34.5, 0.0, 44.55],
      [19.2, 0.0, 44.55],
      [19.2, 0.0, 37.8],
    ],
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "earth-stone-edge",
    steps: { count: 40, riserM: 0.15, treadM: 0.42 },
    connectsBuildings: ["#14", "#13", "#08", "#05", "#22", "#25", "#26", "#23", "#15", "#16", "#17"],
    connectsNodes: ["J-FORE-MID", "J-PAGODA-N"],
  },
  {
    id: "R21",
    name: "通天云径（灵云宝塔至云海静修台）",
    zoneId: "Z10-CLOUD-PATH-SUMMIT",
    waypoints: [
      [0.0, 4.242, -84.0],
      [-6.0, 7.202, -98.0],
      [18.0, 11.722, -118.0],
      [-18.0, 17.654, -138.0],
      [18.0, 23.586, -158.0],
      [-18.0, 29.222, -176.0],
      [14.0, 34.162, -191.0],
      [-8.0, 38.0, -205.0],
    ],
    width: 2.4,
    capsuleNetClear: 1.8,
    surfaceMaterial: "mountain-granite",
    steps: {
      count: 148,
      riserM: 0.148,
      treadM: 0.48,
      note: "148 级 0.148m 花岗岩山阶与六段缓坡林道（~10.3%坡度）七折穿越参天古林与云雾直抵 Y=+38.00m",
    },
    connectsBuildings: ["#24", "#25"],
    connectsNodes: ["J-PAGODA-N"],
  },
  {
    id: "R22",
    name: "云海静修台台顶环行区",
    zoneId: "Z10-CLOUD-PATH-SUMMIT",
    waypoints: [[-8.0, 38.0, -205.0], [-8.0, 38.0, -223.0]],
    width: 24.0,
    capsuleNetClear: 22.8,
    surfaceMaterial: "bluestone",
    steps: null,
    connectsBuildings: [],
    connectsNodes: ["J-PAGODA-N"],
  },
  {
    id: "R23-MEDITATION",
    name: "东禅门至静修院引道石阶",
    zoneId: "Z11-MEDITATION-COMPLEX",
    waypoints: [[34.5, 0.0, 12.0], [40.0, 0.6, 12.0]],
    width: 2.8,
    capsuleNetClear: 2.2,
    surfaceMaterial: "granite-flagstone",
    steps: { count: 4, riserM: 0.15, treadM: 0.5 },
    connectsBuildings: ["#15", "#16", "#28"],
    connectsNodes: ["J-MID-CROSS"],
  },
];

/**
 * R21 通天云径往西接松风亭 #25 的支道（从折返首平台 [-6.0, 7.202, -98.0] 至 [-24.0, 6.0, -89.8]）
 */
export const V74_R21_PAVILION_SPUR: {
  id: string;
  waypoints: Array<[number, number, number]>;
  width: number;
} = {
  id: "R21-SPUR-25",
  waypoints: [[-6.0, 7.202, -98.0], [-16.0, 6.601, -94.0], [-24.0, 6.0, -89.8]],
  width: 2.0,
};

/**
 * 建筑局部坐标转世界坐标（匹配 Three.js Euler(0, yawDeg, 0)）
 */
export function v74LocalToWorldXZ(
  lx: number,
  lz: number,
  anchor: readonly [number, number, number],
  rotYDeg: number,
): [number, number] {
  const rad = (rotYDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    Number((anchor[0] + lx * cos + lz * sin).toFixed(4)),
    Number((anchor[2] - lx * sin + lz * cos).toFixed(4)),
  ];
}

export function v74LocalRectToWorldBounds(
  minLX: number,
  maxLX: number,
  minLZ: number,
  maxLZ: number,
  anchor: readonly [number, number, number],
  rotYDeg: number,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const corners: Array<[number, number]> = [
    v74LocalToWorldXZ(minLX, minLZ, anchor, rotYDeg),
    v74LocalToWorldXZ(maxLX, minLZ, anchor, rotYDeg),
    v74LocalToWorldXZ(minLX, maxLZ, anchor, rotYDeg),
    v74LocalToWorldXZ(maxLX, maxLZ, anchor, rotYDeg),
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

export function findV74BuildingById(id: V74BuildingId): V74BuildingRecord {
  const rec = V74_BUILDINGS.find((b) => b.id === id);
  if (!rec) {
    throw new Error(`Missing V7.4 building baseline record: ${id}`);
  }
  return rec;
}

export function findV74ZoneForPoint(x: number, y: number, z: number): V74ZoneSpec {
  // Check innermost / highest priority zones cleanly by Z/Y match
  if (x >= 37.5 && x <= 74.0 && z >= -9.5 && z <= 34.0) {
    return V74_ZONES.find((zn) => zn.id === "Z11-MEDITATION-COMPLEX")!;
  }
  for (const b of V74_BUILDINGS) {
    if (b.interiorWalkable) {
      const iw = b.interiorWalkable.boundsWorld;
      if (x >= iw.minX && x <= iw.maxX && z >= iw.minZ && z <= iw.maxZ && Math.abs(y - b.interiorWalkable.floorY) < 1.2) {
        return V74_ZONES.find((zn) => zn.id === b.zoneId)!;
      }
    }
  }
  if (z <= -84) {
    return V74_ZONES.find((zn) => zn.id === "Z10-CLOUD-PATH-SUMMIT")!;
  }
  for (const zn of V74_ZONES) {
    const { minX, maxX, minZ, maxZ } = zn.boundsXZ;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      return zn;
    }
  }
  return V74_ZONES[0];
}

export function findNearestBuildingAtPoint(
  x: number,
  y: number,
  z: number,
): { building: V74BuildingRecord; isInside: boolean; distanceMeters: number } | null {
  if (
    x >= V74_CLOUD_PLATFORM.bounds.minX &&
    x <= V74_CLOUD_PLATFORM.bounds.maxX &&
    z >= V74_CLOUD_PLATFORM.bounds.minZ &&
    z <= V74_CLOUD_PLATFORM.bounds.maxZ
  ) {
    return null;
  }

  let best: { building: V74BuildingRecord; isInside: boolean; distanceMeters: number } | null = null;
  for (const b of V74_BUILDINGS) {
    if (b.interiorWalkable) {
      const iw = b.interiorWalkable.boundsWorld;
      if (
        x >= iw.minX &&
        x <= iw.maxX &&
        z >= iw.minZ &&
        z <= iw.maxZ &&
        Math.abs(y - b.interiorWalkable.floorY) < 1.35
      ) {
        return { building: b, isInside: true, distanceMeters: 0 };
      }
    }
    const d = Math.hypot(x - b.anchor[0], z - b.anchor[2]);
    if (!best || d < best.distanceMeters) {
      best = { building: b, isInside: false, distanceMeters: d };
    }
  }
  return best;
}
