import type { TempleZoneMetadata } from "@/temple/templeManifest";

export type TempleCoordinateTransform = {
  zoneId: string;
  /** 世界平移偏置 [x, y, z]（米） */
  worldPosition: [number, number, number];
  /** OpenCV(+Y down/+Z forward) -> Three.js(+Y up/-Z forward) 标准四元数及额外偏航对齐 */
  quaternion: [number, number, number, number];
  /** 与真实尺度校准的比例因子（通常 1.0，需通过已知门宽或石阶高度尺校准） */
  scale: number;
  /** 已知校准参考基准，如“山门中门净宽 2.60m” */
  calibrationReference: string;
};

/**
 * 统一寺院世界坐标系约定：
 * - 右手坐标系 Y-up，1 单位 = 1.0 米
 * - 寺院南北中轴线 X = 0.00m
 * - 前院青石基准地坪 Y = 0.00m
 * - 南侧山门外（入口）为 +Z，向北大雄宝殿推进为 -Z
 */
export const TEMPLE_WORLD_DATUM = {
  unitLabel: "1 unit = 1.0 meter (Real-world metric scale)",
  courtyardGroundY: 0.0,
  centralAxisX: 0.0,
  northWalkDirection: [0, 0, -1] as [number, number, number],
  humanEyeHeightMeters: 1.55,
};

/**
 * 计算将本地采集的 3DGS 模型对齐到寺院统一世界坐标系的 Transform
 * （围绕 Y 轴追加 yawOffsetDeg 旋转并保留 OpenCV -> Three.js 翻转基础）
 */
export function buildAlignedSplatTransform(
  zone: TempleZoneMetadata,
  yawCorrectionDeg = 0,
  scaleCorrection = 1,
): TempleCoordinateTransform {
  const halfRad = ((yawCorrectionDeg * Math.PI) / 180) * 0.5;
  // Base OpenCV->Three.js flip qBase = (1, 0, 0, 0) i.e. 180 deg around X.
  // Pre-multiplying by Y rotation qY = (0, sin(h), 0, cos(h)):
  // q = qY * qBase = (cos(h), 0, -sin(h), 0)
  const qx = Math.cos(halfRad);
  const qy = 0;
  const qz = -Math.sin(halfRad);
  const qw = 0;

  return {
    zoneId: zone.id,
    worldPosition: [...zone.worldOriginOffset],
    quaternion: [qx, qy, qz, qw],
    scale: scaleCorrection,
    calibrationReference: zone.architecturalScaleNote,
  };
}

export function localToTempleWorld(
  localPos: [number, number, number],
  zoneOrigin: [number, number, number],
): [number, number, number] {
  return [
    localPos[0] + zoneOrigin[0],
    localPos[1] + zoneOrigin[1],
    localPos[2] + zoneOrigin[2],
  ];
}

export function templeWorldToLocal(
  worldPos: [number, number, number],
  zoneOrigin: [number, number, number],
): [number, number, number] {
  return [
    worldPos[0] - zoneOrigin[0],
    worldPos[1] - zoneOrigin[1],
    worldPos[2] - zoneOrigin[2],
  ];
}
