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
type CachedFloorEntry = {
  obj: THREE.Object3D;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

type TerrainHeightfieldGrid = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  segX: number;
  segZ: number;
  geometry: THREE.BufferGeometry;
};

const _boundsBox = new THREE.Box3();

export class SpatialGroundDetector {
  private readonly config: SpatialGroundConfig;
  private floorMeshes: THREE.Object3D[] = [];
  private archFloorEntries: CachedFloorEntry[] = [];
  private terrainGrid: TerrainHeightfieldGrid | null = null;
  private terrainMeshName = "山体地形网格";
  private readonly candidateMeshes: THREE.Object3D[] = [];

  constructor(config: SpatialGroundConfig) {
    this.config = config;
  }

  public setFloorMeshes(meshes: THREE.Object3D[]) {
    this.floorMeshes = meshes;
    this.archFloorEntries = [];
    this.terrainGrid = null;

    for (const obj of meshes) {
      const hf = obj.userData?.heightfieldGrid as TerrainHeightfieldGrid | undefined;
      if (hf && hf.geometry?.attributes?.position) {
        this.terrainGrid = hf;
        this.terrainMeshName = obj.name || "v74-mountain-terrain-heightfield";
        continue;
      }
      obj.updateWorldMatrix(true, true);
      _boundsBox.setFromObject(obj);
      if (!_boundsBox.isEmpty()) {
        this.archFloorEntries.push({
          obj,
          minX: _boundsBox.min.x - 0.08,
          maxX: _boundsBox.max.x + 0.08,
          minZ: _boundsBox.min.z - 0.08,
          maxZ: _boundsBox.max.z + 0.08,
        });
      } else {
        this.archFloorEntries.push({
          obj,
          minX: -Infinity,
          maxX: Infinity,
          minZ: -Infinity,
          maxZ: Infinity,
        });
      }
    }
  }

  private sampleTerrainGridExact(
    x: number,
    z: number,
  ): { y: number; normalY: number; label: string } | null {
    const g = this.terrainGrid;
    if (!g) return null;
    if (x < g.minX || x > g.maxX || z < g.minZ || z > g.maxZ) return null;

    const u = ((x - g.minX) / (g.maxX - g.minX)) * g.segX;
    const v = ((z - g.minZ) / (g.maxZ - g.minZ)) * g.segZ;
    const ix = Math.max(0, Math.min(g.segX - 1, Math.floor(u)));
    const iz = Math.max(0, Math.min(g.segZ - 1, Math.floor(v)));
    const fx = u - ix;
    const fz = v - iz;

    const cols = g.segX + 1;
    const pos = g.geometry.attributes.position as THREE.BufferAttribute;
    const i00 = iz * cols + ix;
    const i10 = iz * cols + ix + 1;
    const i01 = (iz + 1) * cols + ix;
    const i11 = (iz + 1) * cols + ix + 1;

    const y00 = pos.getY(i00);
    const y10 = pos.getY(i10);
    const y01 = pos.getY(i01);
    const y11 = pos.getY(i11);

    // Match PlaneGeometry (rotated -PI/2 around X) triangle diagonal split: fx + fz <= 1
    let y: number;
    let dx: number;
    let dz: number;
    const cellW = (g.maxX - g.minX) / g.segX;
    const cellD = (g.maxZ - g.minZ) / g.segZ;

    if (fx + fz <= 1) {
      y = y00 + fx * (y10 - y00) + fz * (y01 - y00);
      dx = (y10 - y00) / cellW;
      dz = (y01 - y00) / cellD;
    } else {
      y = y11 + (1 - fx) * (y01 - y11) + (1 - fz) * (y10 - y11);
      dx = (y11 - y01) / cellW;
      dz = (y11 - y10) / cellD;
    }
    const normalY = 1 / Math.hypot(dx, 1, dz);
    return { y, normalY, label: this.terrainMeshName };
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
        const maxAllowedY = currentFeetY + maxReach;

        this.candidateMeshes.length = 0;
        for (let i = 0; i < this.archFloorEntries.length; i++) {
          const e = this.archFloorEntries[i];
          if (x >= e.minX && x <= e.maxX && z >= e.minZ && z <= e.maxZ) {
            this.candidateMeshes.push(e.obj);
          }
        }

        let bestArchY = -Infinity;
        let bestArchLabel = "";
        if (this.candidateMeshes.length > 0) {
          _rayOrigin.set(x, currentFeetY + Math.max(stepOffset, 0.35) + 0.6, z);
          _raycaster.set(_rayOrigin, _rayDir);
          _raycaster.near = 0;
          _raycaster.far = 6.0;
          const hits = _raycaster.intersectObjects(this.candidateMeshes, true);
          for (let i = 0; i < hits.length; i++) {
            const h = hits[i];
            if (!Number.isFinite(h.point.y) || h.point.y > maxAllowedY) continue;
            if (getHitWorldNormalY(h) >= 0.38) {
              bestArchY = h.point.y;
              bestArchLabel = h.object.name || "真实地面网格";
              break;
            }
          }
        }

        const terrainHit = this.sampleTerrainGridExact(x, z);
        const validTerrain =
          terrainHit &&
          terrainHit.y <= maxAllowedY &&
          terrainHit.y >= currentFeetY - 5.4 &&
          terrainHit.normalY >= 0.38
            ? terrainHit
            : null;

        if (bestArchY > -Infinity && (!validTerrain || bestArchY >= validTerrain.y - 0.02)) {
          targetY = bestArchY;
          surfaceLabel = bestArchLabel;
          effectiveModeLabel = "real-mesh-raycast（Mesh 射线检测）";
          raycastHit = true;
        } else if (validTerrain) {
          targetY = validTerrain.y;
          surfaceLabel = validTerrain.label;
          effectiveModeLabel = "real-mesh-raycast（Mesh 地形检测）";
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
