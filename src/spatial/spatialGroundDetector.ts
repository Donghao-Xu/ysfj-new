import * as THREE from "three";
import type {
  GroundDetectionMode,
  SpatialGroundConfig,
} from "@/spatial/spatialCollisionConfig";

export type GroundDetectionResult = {
  /** Final smoothed walker feet Y position */
  groundY: number;
  /** Raw target ground elevation prior to step smoothing */
  targetGroundY: number;
  configuredMode: GroundDetectionMode;
  effectiveModeLabel: string;
  surfaceLabel: string;
  grounded: boolean;
  isFallSafe: boolean;
  raycastHit: boolean;
};

const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3(0, -1, 0);
const _raycaster = new THREE.Raycaster();
const _faceNormal = new THREE.Vector3();
const _instanceMatrix = new THREE.Matrix4();
const _combinedMatrix = new THREE.Matrix4();

function getHitWorldNormalY(hit: THREE.Intersection): number {
  if (!hit.face) return 1;
  _faceNormal.copy(hit.face.normal);
  const instMesh = hit.object as THREE.InstancedMesh;
  if (instMesh.isInstancedMesh && typeof hit.instanceId === "number") {
    instMesh.getMatrixAt(hit.instanceId, _instanceMatrix);
    _combinedMatrix.multiplyMatrices(hit.object.matrixWorld, _instanceMatrix);
    _faceNormal.transformDirection(_combinedMatrix);
  } else {
    _faceNormal.transformDirection(hit.object.matrixWorld);
  }
  return _faceNormal.y;
}

/**
 * 独立地面检测模块（SpatialGroundDetector）：
 * - 明确区分 fixed-test-ground / configured-surface / real-mesh-raycast 三种工作模式
 * - 若 real-mesh-raycast 尚未接入真实可碰撞地面 Mesh，会自动诚实降级为配置地面并标注状态，绝不伪装真实网格射线检测
 * - 带有平滑台阶高度过渡、法线/步高过滤与防坠落钳位，确保人物行走不飘浮、不穿地、不误吸附门楣栏杆
 */
export class SpatialGroundDetector {
  private readonly config: SpatialGroundConfig;
  private floorMeshes: THREE.Object3D[] = [];

  constructor(config: SpatialGroundConfig) {
    this.config = config;
  }

  public setFloorMeshes(meshes: THREE.Object3D[]) {
    this.floorMeshes = meshes;
  }

  public sampleConfiguredElevation(x: number, z: number): {
    targetY: number;
    surfaceLabel: string;
  } {
    if (
      this.config.mode === "fixed-test-ground" ||
      this.config.surfaces.length === 0
    ) {
      return {
        targetY: this.config.baseGroundY,
        surfaceLabel: "固定测试基准地面",
      };
    }

    let bestY = this.config.baseGroundY;
    let bestLabel = "默认基准地面";
    let matchedAny = false;

    for (const s of this.config.surfaces) {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        const dx = x - (s.refX ?? (s.minX + s.maxX) * 0.5);
        const dz = z - (s.refZ ?? (s.minZ + s.maxZ) * 0.5);
        const y =
          s.elevationY + (s.slopeX ?? 0) * dx + (s.slopeZ ?? 0) * dz;
        if (!matchedAny || y > bestY) {
          matchedAny = true;
          bestY = y;
          bestLabel = s.label;
        }
      }
    }

    return {
      targetY: bestY,
      surfaceLabel: bestLabel,
    };
  }

  public detectGround({
    x,
    z,
    currentFeetY,
    stepOffset,
    dtSec,
    minY,
    maxY,
    immediateSnap = false,
  }: {
    x: number;
    z: number;
    currentFeetY: number;
    stepOffset: number;
    dtSec: number;
    minY: number;
    maxY: number;
    immediateSnap?: boolean;
  }): GroundDetectionResult {
    let targetY = this.config.baseGroundY;
    let surfaceLabel = "固定测试地面";
    let effectiveModeLabel = "fixed-test-ground（固定测试高度）";
    let raycastHit = false;

    if (this.config.mode === "real-mesh-raycast") {
      if (this.config.hasRealFloorMeshes && this.floorMeshes.length > 0) {
        const maxReach = immediateSnap
          ? Math.max(stepOffset, 0.35) + 0.55
          : Math.max(stepOffset, 0.28) + 0.1;
        _rayOrigin.set(x, currentFeetY + Math.max(stepOffset, 0.35) + 0.6, z);
        _raycaster.set(_rayOrigin, _rayDir);
        _raycaster.near = 0;
        _raycaster.far = 6.0;
        const hits = _raycaster.intersectObjects(this.floorMeshes, true);
        const maxAllowedY = currentFeetY + maxReach;
        const validHit = hits.find((h) => {
          if (!Number.isFinite(h.point.y) || h.point.y > maxAllowedY) {
            return false;
          }
          return getHitWorldNormalY(h) >= 0.38;
        });

        if (validHit) {
          targetY = validHit.point.y;
          surfaceLabel = validHit.object.name || "真实地面网格";
          effectiveModeLabel = "real-mesh-raycast（Mesh 射线检测）";
          raycastHit = true;
        } else {
          const fallback = this.sampleConfiguredElevation(x, z);
          targetY = fallback.targetY;
          surfaceLabel = `${fallback.surfaceLabel}（射线未命中回退）`;
          effectiveModeLabel = "configured-surface（射线未命中回退）";
        }
      } else {
        const fallback = this.sampleConfiguredElevation(x, z);
        targetY = fallback.targetY;
        surfaceLabel = `${fallback.surfaceLabel}（尚无真实地面 Mesh）`;
        effectiveModeLabel = "configured-surface（尚未接入真实地面 Mesh）";
      }
    } else if (this.config.mode === "configured-surface") {
      const configured = this.sampleConfiguredElevation(x, z);
      targetY = configured.targetY;
      surfaceLabel = configured.surfaceLabel;
      effectiveModeLabel = "configured-surface（配置式多区地面/台阶）";
    }

    if (!Number.isFinite(targetY)) {
      targetY = this.config.baseGroundY;
    }

    const clampedTargetY = Math.max(minY, Math.min(maxY, targetY));

    let smoothedY = clampedTargetY;
    if (!immediateSnap) {
      const delta = clampedTargetY - currentFeetY;
      // Enforce smooth transition so steps do not pop abruptly
      const alpha = 1 - Math.exp(-Math.max(4, this.config.stepSmoothing) * Math.max(0.001, dtSec));
      if (Math.abs(delta) < 0.0005) {
        smoothedY = clampedTargetY;
      } else {
        smoothedY = currentFeetY + delta * alpha;
      }
    }

    smoothedY = Math.max(minY, Math.min(maxY, smoothedY));

    return {
      groundY: smoothedY,
      targetGroundY: clampedTargetY,
      configuredMode: this.config.mode,
      effectiveModeLabel,
      surfaceLabel,
      grounded: Math.abs(smoothedY - clampedTargetY) < 0.08,
      isFallSafe: smoothedY >= minY - 1e-4 && Number.isFinite(smoothedY),
      raycastHit,
    };
  }
}
