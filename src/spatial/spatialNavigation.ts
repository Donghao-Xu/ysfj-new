import {
  SpatialCollisionSystem,
  type CollisionStepReport,
} from "@/spatial/spatialCollisionSystem";
import type {
  SpatialCameraPoseSpec,
  SpatialPathNode,
} from "@/spatial/spatialSceneConfig";

export type SpatialCameraPose = {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  pitchDeg: number;
};

export type SpatialMovementInput = {
  forward: number; // -1..1
  right: number; // -1..1
  up: number; // -1..1
  sprint: boolean;
};

export type NavigationStepResult = {
  pose: SpatialCameraPose;
  moved: boolean;
  clampedByBounds: boolean;
  blockedByZoneLabel: string | null;
  collisionReport: CollisionStepReport;
};

export function createPoseFromSpec(
  spec: SpatialCameraPoseSpec,
): SpatialCameraPose {
  return {
    x: spec.position[0],
    y: spec.position[1],
    z: spec.position[2],
    yawDeg: spec.yawDeg,
    pitchDeg: spec.pitchDeg,
  };
}

export function clampPitchDeg(pitchDeg: number, minDeg = -72, maxDeg = 72): number {
  return Math.max(minDeg, Math.min(maxDeg, pitchDeg));
}

export function normalizeYawDeg(yawDeg: number): number {
  let y = yawDeg % 360;
  if (y > 180) y -= 360;
  if (y < -180) y += 360;
  return y;
}

/**
 * 帧率无关的自然起步/停止输入缓动：
 * - 起步柔和渐入（避免机械跳动）
 * - 松键后快速干脆收止（无滑冰感或车辆惯性）
 * - 始终经由 SpatialCollisionSystem 执行连续碰撞，确保缓动不穿墙
 */
export function smoothMovementInput(
  current: SpatialMovementInput,
  target: SpatialMovementInput,
  dtSec: number,
  out: SpatialMovementInput,
): SpatialMovementInput {
  const dt = Math.max(0, Math.min(dtSec, 0.1));
  const easeAxis = (cur: number, tgt: number): number => {
    const accelerating = Math.abs(tgt) >= Math.abs(cur) && Math.abs(tgt) > 0.01;
    const rate = accelerating ? 13.5 : 18.0;
    const alpha = 1 - Math.exp(-rate * dt);
    const next = cur + (tgt - cur) * alpha;
    if (Math.abs(tgt) < 0.01 && Math.abs(next) < 0.015) {
      return 0;
    }
    return Math.max(-1, Math.min(1, next));
  };

  out.forward = easeAxis(current.forward, target.forward);
  out.right = easeAxis(current.right, target.right);
  out.up = easeAxis(current.up, target.up);
  out.sprint = target.sprint;
  return out;
}

/**
 * 帧率无关的视角阻尼平滑（消除高 DPI 鼠标/触控板微跳动，停止拖动后立即稳停）：
 */
export function smoothLookAngles(
  currentYawDeg: number,
  currentPitchDeg: number,
  targetYawDeg: number,
  targetPitchDeg: number,
  dtSec: number,
): { yawDeg: number; pitchDeg: number } {
  const dt = Math.max(0, Math.min(dtSec, 0.1));
  const alpha = 1 - Math.exp(-26.0 * dt);
  const deltaYaw = normalizeYawDeg(targetYawDeg - currentYawDeg);
  const deltaPitch = targetPitchDeg - currentPitchDeg;

  const yawDeg =
    Math.abs(deltaYaw) < 0.01
      ? normalizeYawDeg(targetYawDeg)
      : normalizeYawDeg(currentYawDeg + deltaYaw * alpha);
  const pitchDeg =
    Math.abs(deltaPitch) < 0.01
      ? targetPitchDeg
      : currentPitchDeg + deltaPitch * alpha;

  return { yawDeg, pitchDeg };
}

/**
 * 空间导航控制器（与视觉渲染层完全分离）：
 * - 基于朝向角在水平面计算前后/左右步行向量
 * - 委托 SpatialCollisionSystem 执行：
 *   1. 行走胶囊体连续子步长扫描（防止高速穿透）
 *   2. 3D 代理体碰撞检测与切向平滑滑动（墙体/圆柱/胶囊体/斜墙）
 *   3. 空间可走区域与外边界限位
 *   4. 地面高度检测与防坠落防飘浮同步
 * - Q/E 仅提供受限微调视角偏移（[-0.2, +0.45]m），始终保持地面脚部同步约束
 */
export function stepSpatialNavigation({
  current,
  input,
  dtSec,
  speedMetersPerSec,
  collisionSystem,
  verticalTrimOffset = 0,
}: {
  current: SpatialCameraPose;
  input: SpatialMovementInput;
  dtSec: number;
  speedMetersPerSec: number;
  collisionSystem: SpatialCollisionSystem;
  verticalTrimOffset?: number;
}): NavigationStepResult & { nextVerticalTrimOffset: number } {
  const f = Math.max(-1, Math.min(1, input.forward));
  const r = Math.max(-1, Math.min(1, input.right));
  const u = Math.max(-1, Math.min(1, input.up));

  const nextTrim = Math.max(
    -0.2,
    Math.min(0.45, verticalTrimOffset + u * Math.min(dtSec, 0.1) * 0.7),
  );

  // Three.js camera looks down -Z when yaw = 0; positive yaw rotates left (+CCW around +Y)
  const yawRad = (current.yawDeg * Math.PI) / 180;
  const fwdX = -Math.sin(yawRad);
  const fwdZ = -Math.cos(yawRad);
  const rightX = Math.cos(yawRad);
  const rightZ = -Math.sin(yawRad);

  let moveX = fwdX * f + rightX * r;
  let moveZ = fwdZ * f + rightZ * r;
  const horizLen = Math.hypot(moveX, moveZ);
  if (horizLen > 1) {
    moveX /= horizLen;
    moveZ /= horizLen;
  }

  const speed = speedMetersPerSec * (input.sprint ? 1.55 : 1.0);
  const stepDist = speed * Math.min(dtSec, 0.1);

  const deltaX = moveX * stepDist;
  const deltaZ = moveZ * stepDist;

  const collisionReport = collisionSystem.stepMovement({
    currentEyeX: current.x,
    currentEyeY: current.y,
    currentEyeZ: current.z,
    deltaX,
    deltaZ,
    dtSec,
    verticalTrimOffset: nextTrim,
  });

  const [nx, ny, nz] = collisionReport.eyePosition;
  const nonBoundaryHit = collisionReport.contacts.find(
    (c) => c.kind !== "walkable-boundary",
  );

  return {
    pose: {
      x: nx,
      y: ny,
      z: nz,
      yawDeg: current.yawDeg,
      pitchDeg: current.pitchDeg,
    },
    moved:
      collisionReport.moved ||
      Math.abs(nextTrim - verticalTrimOffset) > 1e-5,
    clampedByBounds: collisionReport.hitWalkableBoundary,
    blockedByZoneLabel: nonBoundaryHit ? nonBoundaryHit.label : null,
    collisionReport,
    nextVerticalTrimOffset: nextTrim,
  };
}

export function getNearestPathNodeId(
  pose: SpatialCameraPose,
  nodes: SpatialPathNode[],
): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const n of nodes) {
    const d = Math.hypot(
      pose.x - n.position[0],
      pose.y - n.position[1],
      pose.z - n.position[2],
    );
    if (d < bestDist) {
      bestDist = d;
      bestId = n.id;
    }
  }
  return bestId;
}

export function interpolatePose(
  from: SpatialCameraPose,
  to: SpatialPathNode,
  alpha: number,
): SpatialCameraPose {
  const t = Math.max(0, Math.min(1, alpha));
  const smooth = t * t * (3 - 2 * t);

  let deltaYaw = normalizeYawDeg(to.yawDeg - from.yawDeg);
  if (deltaYaw > 180) deltaYaw -= 360;
  if (deltaYaw < -180) deltaYaw += 360;

  return {
    x: from.x + (to.position[0] - from.x) * smooth,
    y: from.y + (to.position[1] - from.y) * smooth,
    z: from.z + (to.position[2] - from.z) * smooth,
    yawDeg: normalizeYawDeg(from.yawDeg + deltaYaw * smooth),
    pitchDeg: clampPitchDeg(from.pitchDeg + (to.pitchDeg - from.pitchDeg) * smooth),
  };
}
