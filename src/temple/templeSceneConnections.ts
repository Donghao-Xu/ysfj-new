export type TempleConnectionMode =
  | "continuous-same-splat"
  | "overlapping-3dgs-corridor"
  | "requires-overlap-rescan";

export type TempleSceneConnection = {
  id: string;
  fromZoneId: string;
  toZoneId: string;
  label: string;
  mode: TempleConnectionMode;
  /** 两个区域在世界坐标系下的公共重叠衔接区间（用于验证位置、地面高度与视野朝向一致性） */
  overlapCorridorWorld: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    groundY: number;
  };
  /** 建议过渡入口目标位姿（保持统一世界坐标系，禁止靠图片缩放切换） */
  alignedEntryPose: {
    position: [number, number, number];
    yawDeg: number;
    pitchDeg: number;
  };
  elevationMatchCheck: string;
  sightlineAlignmentNote: string;
  seamlessLimitationNote: string;
};

/**
 * 寺院空间连接系统（SceneConnections）：
 * - 第一阶段优先实现「山门外 -> 山门 -> 山门内石路 -> 前院 -> 回廊 -> 大雄宝殿前庭」连续路线
 * - 明确记录分段 3DGS 资产间的重叠衔接区与高程一致校验，不以二维淡入淡出冒充连续空间
 */
export const TEMPLE_V4_CONNECTIONS: TempleSceneConnection[] = [
  {
    id: "conn-approach-to-shanmen",
    fromZoneId: "zone-01-outer-approach",
    toZoneId: "zone-02-shanmen",
    label: "山门外入口 → 山门台阶",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -1.6,
      maxX: 1.6,
      minZ: 14.2,
      maxZ: 16.0,
      groundY: 0.0,
    },
    alignedEntryPose: { position: [0, 1.85, 14.8], yawDeg: 0, pitchDeg: -2 },
    elevationMatchCheck: "入口石阶起阶 Y=0.00m 对接山门台明 Y=+0.30m（两级各 0.15m）",
    sightlineAlignmentNote: "中轴朝北（yaw=0°），正视山门中门与门内青石路透视线对齐",
    seamlessLimitationNote:
      "若山门内外分开重建，采集时必须包含门前 2 米公共石阶重叠画面；最优方案是将 01-03 合并为单次连续 3DGS。",
  },
  {
    id: "conn-shanmen-to-stone-path",
    fromZoneId: "zone-02-shanmen",
    toZoneId: "zone-03-stone-path",
    label: "山门过厅 → 山门内青石路",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -1.4,
      maxX: 1.4,
      minZ: 8.5,
      maxZ: 10.6,
      groundY: 0.0,
    },
    alignedEntryPose: { position: [0, 1.55, 8.8], yawDeg: 0, pitchDeg: -3 },
    elevationMatchCheck: "山门内下阶 +0.30m 平顺回落至内石路 Y=0.00m",
    sightlineAlignmentNote: "沿石路中线（X=0）向北望向前院古树与殿顶轮廓",
    seamlessLimitationNote:
      "穿过门洞时需注意室外强光与门洞阴影的曝光一致性，建议拍摄阶段锁定曝光。",
  },
  {
    id: "conn-path-to-courtyard",
    fromZoneId: "zone-03-stone-path",
    toZoneId: "zone-04-front-courtyard",
    label: "山门内石路 → 前院开阔庭区",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -2.0,
      maxX: 2.0,
      minZ: 0.8,
      maxZ: 2.6,
      groundY: 0.0,
    },
    alignedEntryPose: { position: [0, 1.55, 1.2], yawDeg: 0, pitchDeg: -2 },
    elevationMatchCheck: "青石路与前院地坪保持同高程 Y=0.00m，无地面断裂",
    sightlineAlignmentNote: "视野由窄路向两侧庭院展开，左右可达东西回廊入口",
    seamlessLimitationNote:
      "石路与前院连续性极高，建议尽量使用同一套室外 3DGS 文件承载以消除边界切换。",
  },
  {
    id: "conn-courtyard-to-corridor",
    fromZoneId: "zone-04-front-courtyard",
    toZoneId: "zone-05-corridor",
    label: "前院西侧 → 西回廊",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -5.8,
      maxX: -3.6,
      minZ: -1.2,
      maxZ: 1.4,
      groundY: 0.15,
    },
    alignedEntryPose: { position: [-5.5, 1.7, 0.5], yawDeg: 0, pitchDeg: -2 },
    elevationMatchCheck: "前院 Y=0.00m 踏上回廊石台边 Y=+0.15m（在 stepOffset 0.24m 内）",
    sightlineAlignmentNote: "面向廊道纵深（yaw=0°），柱列与廊内木构透视保持平行",
    seamlessLimitationNote:
      "回廊柱间采光比院内偏暗约 1–2 EV，分开重建时需对齐白平衡并保留前院入口段重叠帧。",
  },
  {
    id: "conn-courtyard-to-forecourt",
    fromZoneId: "zone-04-front-courtyard",
    toZoneId: "zone-06-daxiong-forecourt",
    label: "前院 → 大雄宝殿前庭",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -3.0,
      maxX: 3.0,
      minZ: -7.8,
      maxZ: -5.8,
      groundY: 0.0,
    },
    alignedEntryPose: { position: [0, 1.55, -7.2], yawDeg: 0, pitchDeg: -1 },
    elevationMatchCheck: "前院地面 Y=0.00m 连续延伸至大殿月台石阶前",
    sightlineAlignmentNote: "正视大雄宝殿重檐庑殿/歇山正面全景",
    seamlessLimitationNote:
      "一阶段重点终点区域，若独立加载需确保月台下沿坐标误差小于 ±0.05m。",
  },
  {
    id: "conn-corridor-to-forecourt",
    fromZoneId: "zone-05-corridor",
    toZoneId: "zone-06-daxiong-forecourt",
    label: "回廊北端 → 大雄宝殿前庭",
    mode: "overlapping-3dgs-corridor",
    overlapCorridorWorld: {
      minX: -5.8,
      maxX: -3.4,
      minZ: -9.5,
      maxZ: -7.5,
      groundY: 0.0,
    },
    alignedEntryPose: { position: [-4.2, 1.55, -8.4], yawDeg: -65, pitchDeg: -1 },
    elevationMatchCheck: "回廊廊基 +0.15m 步下回到前庭广场 Y=0.00m",
    sightlineAlignmentNote: "自回廊出口向东偏北转入大雄宝殿前庭开阔视角",
    seamlessLimitationNote:
      "转角处柱距与视角切换变化较大，建议拍摄回廊尽头时绕外缘多拍 3–4 圈。",
  },
  {
    id: "conn-forecourt-to-daxiong-ext",
    fromZoneId: "zone-06-daxiong-forecourt",
    toZoneId: "zone-07-daxiong-exterior",
    label: "大殿前庭 → 大雄宝殿月台外部（二期扩展）",
    mode: "requires-overlap-rescan",
    overlapCorridorWorld: {
      minX: -2.4,
      maxX: 2.4,
      minZ: -13.2,
      maxZ: -11.4,
      groundY: 0.45,
    },
    alignedEntryPose: { position: [0, 2.0, -12.6], yawDeg: 0, pitchDeg: 2 },
    elevationMatchCheck: "经三级石阶（每级 +0.15m）由 Y=0.00m 升至月台 Y=+0.45m",
    sightlineAlignmentNote: "靠近大殿前檐柱列与正门匾额",
    seamlessLimitationNote: "二期扩展区：待获取大雄宝殿月台及室内真实扫描素材后联调衔接。",
  },
  {
    id: "conn-daxiong-ext-to-entrance",
    fromZoneId: "zone-07-daxiong-exterior",
    toZoneId: "zone-08-daxiong-entrance",
    label: "大雄宝殿月台 → 殿门入口（二期扩展）",
    mode: "requires-overlap-rescan",
    overlapCorridorWorld: {
      minX: -1.5,
      maxX: 1.5,
      minZ: -17.2,
      maxZ: -16.0,
      groundY: 0.75,
    },
    alignedEntryPose: { position: [0, 2.3, -16.8], yawDeg: 0, pitchDeg: -2 },
    elevationMatchCheck: "踏上大殿槛前石阶升至室内基准 Y=+0.75m",
    sightlineAlignmentNote: "穿过木质殿门框向内望见佛台轮廓",
    seamlessLimitationNote: "二期扩展区：室内外光差极大，需 HDR 包围或分段校准后再连入。",
  },
  {
    id: "conn-daxiong-entrance-to-interior",
    fromZoneId: "zone-08-daxiong-entrance",
    toZoneId: "zone-09-daxiong-interior",
    label: "大雄宝殿入口 → 殿内礼佛空间（二期扩展）",
    mode: "requires-overlap-rescan",
    overlapCorridorWorld: {
      minX: -1.5,
      maxX: 1.5,
      minZ: -19.8,
      maxZ: -18.2,
      groundY: 0.75,
    },
    alignedEntryPose: { position: [0, 2.3, -19.2], yawDeg: 0, pitchDeg: 3 },
    elevationMatchCheck: "殿内保持平整石砖地坪 Y=+0.75m",
    sightlineAlignmentNote: "正视主尊圣像、供桌与拜垫空间比例",
    seamlessLimitationNote: "二期扩展区：进入此步方可对接圣像与供桌固定碰撞体。",
  },
];

export function getConnectionsForZone(zoneId: string): {
  outgoing: TempleSceneConnection[];
  incoming: TempleSceneConnection[];
} {
  return {
    outgoing: TEMPLE_V4_CONNECTIONS.filter((c) => c.fromZoneId === zoneId),
    incoming: TEMPLE_V4_CONNECTIONS.filter((c) => c.toZoneId === zoneId),
  };
}
