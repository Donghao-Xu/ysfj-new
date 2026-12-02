import type {
  BoxCollisionProxy,
  CapsuleCollisionProxy,
  CollisionProxy,
  CollisionProxyCategory,
  CylinderCollisionProxy,
  PlaneCollisionProxy,
  SpatialSceneCollisionConfig,
  WalkerColliderSpec,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";
import {
  SpatialGroundDetector,
  type GroundDetectionResult,
} from "@/spatial/spatialGroundDetector";
import { SpatialWalkableArea } from "@/spatial/spatialWalkableArea";

export type CollisionContactInfo = {
  id: string;
  label: string;
  kind: CollisionProxy["kind"] | "walkable-boundary";
  category: CollisionProxyCategory | "boundary";
  normal: [number, number, number];
  penetration: number;
};

export type CollisionStepReport = {
  /** Walker feet world position */
  feetPosition: [number, number, number];
  /** Camera eye world position (synced to walker collider) */
  eyePosition: [number, number, number];
  moved: boolean;
  isColliding: boolean;
  slideActive: boolean;
  contactCount: number;
  contacts: CollisionContactInfo[];
  hitWalkableBoundary: boolean;
  boundaryNotice: string | null;
  substepsUsed: number;
  ground: GroundDetectionResult;
  intendedMoveVec: [number, number, number];
  actualMoveVec: [number, number, number];
  primaryNormal: [number, number, number] | null;
};

type RawHit = {
  id: string;
  label: string;
  kind: CollisionProxy["kind"];
  category: CollisionProxyCategory;
  nx: number;
  ny: number;
  nz: number;
  penetration: number;
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Closest points between two 3D line segments P1-Q1 and P2-Q2 (Ericson, Real-Time Collision Detection).
 */
function closestPointsBetweenSegments(
  p1x: number,
  p1y: number,
  p1z: number,
  q1x: number,
  q1y: number,
  q1z: number,
  p2x: number,
  p2y: number,
  p2z: number,
  q2x: number,
  q2y: number,
  q2z: number,
) {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const rz = p1z - p2z;

  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;

  let s = 0;
  let t = 0;
  const EPS = 1e-8;

  if (a <= EPS && e <= EPS) {
    s = 0;
    t = 0;
  } else if (a <= EPS) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }

  const c1x = p1x + d1x * s;
  const c1y = p1y + d1y * s;
  const c1z = p1z + d1z * s;
  const c2x = p2x + d2x * t;
  const c2y = p2y + d2y * t;
  const c2z = p2z + d2z * t;

  return { c1x, c1y, c1z, c2x, c2y, c2z };
}

function testCapsuleVsBox(
  x: number,
  feetY: number,
  z: number,
  walker: WalkerColliderSpec,
  box: BoxCollisionProxy,
): RawHit | null {
  const halfX = box.size[0] * 0.5;
  const halfY = box.size[1] * 0.5;
  const halfZ = box.size[2] * 0.5;
  const boxTopWorldY = box.center[1] + halfY;
  const boxBottomWorldY = box.center[1] - halfY;

  // Climbable low steps should lift walker smoothly via ground detector rather than blocking horizontally
  if (
    box.category === "step" &&
    boxTopWorldY - feetY <= walker.stepOffset + 0.02 &&
    boxTopWorldY >= feetY - 0.15
  ) {
    return null;
  }

  // Transform capsule segment into box-local coordinates (Y-axis yaw rotation)
  const relX = x - box.center[0];
  const relZ = z - box.center[2];
  const yawRad = ((box.rotationYDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);

  // Inverse rotate by -yawRad
  const lx = relX * cos - relZ * sin;
  const lz = relX * sin + relZ * cos;

  const capSegBottomY = feetY + walker.radius;
  const capSegTopY = Math.max(capSegBottomY, feetY + walker.height - walker.radius);

  // Closest Y on vertical capsule segment to box vertical span [boxBottomWorldY, boxTopWorldY]
  let sampleWorldY: number;
  if (capSegTopY < boxBottomWorldY) {
    sampleWorldY = capSegTopY;
  } else if (capSegBottomY > boxTopWorldY) {
    sampleWorldY = capSegBottomY;
  } else {
    const overlapMin = Math.max(capSegBottomY, boxBottomWorldY);
    const overlapMax = Math.min(capSegTopY, boxTopWorldY);
    sampleWorldY = (overlapMin + overlapMax) * 0.5;
  }

  const ly = sampleWorldY - box.center[1];
  const cx = clamp(lx, -halfX, halfX);
  const cy = clamp(ly, -halfY, halfY);
  const cz = clamp(lz, -halfZ, halfZ);

  const dx = lx - cx;
  const dy = ly - cy;
  const dz = lz - cz;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq >= walker.radius * walker.radius) {
    return null;
  }

  let lnx = 0;
  let lny = 0;
  let lnz = 0;
  let penetration = 0;

  if (distSq > 1e-10) {
    const dist = Math.sqrt(distSq);
    lnx = dx / dist;
    lny = dy / dist;
    lnz = dz / dist;
    penetration = walker.radius - dist;
  } else {
    // Capsule center inside box: push out along nearest horizontal face
    const dPosX = halfX - lx;
    const dNegX = lx + halfX;
    const dPosZ = halfZ - lz;
    const dNegZ = lz + halfZ;
    const minFace = Math.min(dPosX, dNegX, dPosZ, dNegZ);
    if (minFace === dPosX) {
      lnx = 1;
      penetration = dPosX + walker.radius;
    } else if (minFace === dNegX) {
      lnx = -1;
      penetration = dNegX + walker.radius;
    } else if (minFace === dPosZ) {
      lnz = 1;
      penetration = dPosZ + walker.radius;
    } else {
      lnz = -1;
      penetration = dNegZ + walker.radius;
    }
  }

  // Rotate local normal back to world space (+yawRad)
  const wnx = lnx * cos + lnz * sin;
  const wnz = -lnx * sin + lnz * cos;
  const nLen = Math.hypot(wnx, lny, wnz) || 1;

  return {
    id: box.id,
    label: box.label,
    kind: "box",
    category: box.category,
    nx: wnx / nLen,
    ny: lny / nLen,
    nz: wnz / nLen,
    penetration,
  };
}

function testCapsuleVsCylinder(
  x: number,
  feetY: number,
  z: number,
  walker: WalkerColliderSpec,
  cyl: CylinderCollisionProxy,
  fallbackDirX: number,
  fallbackDirZ: number,
): RawHit | null {
  const walkerTopY = feetY + walker.height;
  if (walkerTopY <= cyl.minY || feetY >= cyl.maxY) {
    return null;
  }

  if (
    cyl.category === "step" &&
    cyl.maxY - feetY <= walker.stepOffset + 0.02
  ) {
    return null;
  }

  const capSegBottomY = feetY + walker.radius;
  const capSegTopY = Math.max(capSegBottomY, walkerTopY - walker.radius);
  let sampleY: number;
  if (capSegTopY < cyl.minY) sampleY = capSegTopY;
  else if (capSegBottomY > cyl.maxY) sampleY = capSegBottomY;
  else sampleY = (Math.max(capSegBottomY, cyl.minY) + Math.min(capSegTopY, cyl.maxY)) * 0.5;

  const clampedCylY = clamp(sampleY, cyl.minY, cyl.maxY);
  const dy = sampleY - clampedCylY;

  const dx = x - cyl.center[0];
  const dz = z - cyl.center[1];
  const radialDist = Math.hypot(dx, dz);
  const rSum = walker.radius + cyl.radius;

  if (Math.abs(dy) < 1e-5) {
    if (radialDist >= rSum) return null;
    let nx = 0;
    let nz = 1;
    if (radialDist > 1e-6) {
      nx = dx / radialDist;
      nz = dz / radialDist;
    } else {
      const fLen = Math.hypot(fallbackDirX, fallbackDirZ);
      if (fLen > 1e-5) {
        nx = -fallbackDirX / fLen;
        nz = -fallbackDirZ / fLen;
      }
    }
    return {
      id: cyl.id,
      label: cyl.label,
      kind: "cylinder",
      category: cyl.category,
      nx,
      ny: 0,
      nz,
      penetration: rSum - radialDist,
    };
  }

  // Vertical end-cap edge check
  const clampedR = Math.min(radialDist, cyl.radius);
  const edgeX =
    radialDist > 1e-6 ? cyl.center[0] + (dx / radialDist) * clampedR : cyl.center[0];
  const edgeZ =
    radialDist > 1e-6 ? cyl.center[1] + (dz / radialDist) * clampedR : cyl.center[1];
  const vx = x - edgeX;
  const vz = z - edgeZ;
  const distSq = vx * vx + dy * dy + vz * vz;
  if (distSq >= walker.radius * walker.radius) return null;
  const dist = Math.sqrt(distSq) || 1e-6;
  return {
    id: cyl.id,
    label: cyl.label,
    kind: "cylinder",
    category: cyl.category,
    nx: vx / dist,
    ny: dy / dist,
    nz: vz / dist,
    penetration: walker.radius - dist,
  };
}

function testCapsuleVsCapsuleProxy(
  x: number,
  feetY: number,
  z: number,
  walker: WalkerColliderSpec,
  proxy: CapsuleCollisionProxy,
): RawHit | null {
  const segBottomY = feetY + walker.radius;
  const segTopY = Math.max(segBottomY, feetY + walker.height - walker.radius);

  const { c1x, c1y, c1z, c2x, c2y, c2z } = closestPointsBetweenSegments(
    x,
    segBottomY,
    z,
    x,
    segTopY,
    z,
    proxy.start[0],
    proxy.start[1],
    proxy.start[2],
    proxy.end[0],
    proxy.end[1],
    proxy.end[2],
  );

  const dx = c1x - c2x;
  const dy = c1y - c2y;
  const dz = c1z - c2z;
  const distSq = dx * dx + dy * dy + dz * dz;
  const rSum = walker.radius + proxy.radius;
  if (distSq >= rSum * rSum) return null;

  const dist = Math.sqrt(distSq);
  if (dist > 1e-6) {
    return {
      id: proxy.id,
      label: proxy.label,
      kind: "capsule",
      category: proxy.category,
      nx: dx / dist,
      ny: dy / dist,
      nz: dz / dist,
      penetration: rSum - dist,
    };
  }

  return {
    id: proxy.id,
    label: proxy.label,
    kind: "capsule",
    category: proxy.category,
    nx: 0,
    ny: 0,
    nz: 1,
    penetration: rSum,
  };
}

function testCapsuleVsPlane(
  x: number,
  feetY: number,
  z: number,
  walker: WalkerColliderSpec,
  plane: PlaneCollisionProxy,
): RawHit | null {
  const nLen = Math.hypot(plane.normal[0], plane.normal[1], plane.normal[2]);
  if (nLen < 1e-6) return null;
  const nx = plane.normal[0] / nLen;
  const ny = plane.normal[1] / nLen;
  const nz = plane.normal[2] / nLen;

  const midY = feetY + walker.height * 0.5;
  const rx = x - plane.point[0];
  const ry = midY - plane.point[1];
  const rz = z - plane.point[2];

  // Optional planar bounds check
  if (typeof plane.halfWidth === "number") {
    const tangentX = -nz;
    const tangentZ = nx;
    const tLen = Math.hypot(tangentX, tangentZ) || 1;
    const along = Math.abs((rx * tangentX + rz * tangentZ) / tLen);
    if (along > plane.halfWidth + walker.radius) return null;
  }
  if (typeof plane.halfHeight === "number") {
    if (Math.abs(ry) > plane.halfHeight + walker.height * 0.5) return null;
  }

  const signedDist = rx * nx + ry * ny + rz * nz;
  if (signedDist >= walker.radius || signedDist < -walker.radius * 3) {
    return null;
  }

  return {
    id: plane.id,
    label: plane.label,
    kind: "plane",
    category: plane.category,
    nx,
    ny,
    nz,
    penetration: walker.radius - signedDist,
  };
}

/**
 * 真实空间 3D 连续碰撞系统（SpatialCollisionSystem）：
 * - 行走胶囊体碰撞（radius + height + eyeHeight）
 * - 子步长连续扫描（Swept Sub-stepping），彻底杜绝高速移动穿透墙体或柱子
 * - 接触法线分离 + 切向滑动（Tangent Sliding），支持墙面斜向贴墙滑行、圆柱体平滑绕行与多障碍拐角防卡死
 * - 融合空间可走区域（SpatialWalkableArea）与地面高度检测（SpatialGroundDetector）
 */
export type SlotCollisionOverride = {
  suppressedProxyIds?: string[];
  dynamicProxies?: CollisionProxy[];
  dynamicWalkableRegions?: WalkableAreaRegion[];
};

export class SpatialCollisionSystem {
  private readonly config: SpatialSceneCollisionConfig;
  private readonly walkableArea: SpatialWalkableArea;
  private readonly groundDetector: SpatialGroundDetector;
  private suppressedProxyIdsBySlot = new Map<string, string[]>();
  private dynamicProxiesBySlot = new Map<string, CollisionProxy[]>();
  private activeProxies: CollisionProxy[];

  constructor(config: SpatialSceneCollisionConfig) {
    this.config = config;
    this.walkableArea = new SpatialWalkableArea(config.walkableArea);
    this.groundDetector = new SpatialGroundDetector(config.ground);
    this.activeProxies = [...config.proxies];
  }

  public getConfig(): SpatialSceneCollisionConfig {
    return this.config;
  }

  public getWalkableArea(): SpatialWalkableArea {
    return this.walkableArea;
  }

  public getGroundDetector(): SpatialGroundDetector {
    return this.groundDetector;
  }

  public getActiveProxies(): CollisionProxy[] {
    return this.activeProxies;
  }

  public setSlotCollisionOverride(
    slotId: string,
    override: SlotCollisionOverride | null,
  ) {
    if (!override) {
      this.suppressedProxyIdsBySlot.delete(slotId);
      this.dynamicProxiesBySlot.delete(slotId);
      this.walkableArea.setDynamicRegions(slotId, null);
    } else {
      if (override.suppressedProxyIds && override.suppressedProxyIds.length > 0) {
        this.suppressedProxyIdsBySlot.set(slotId, [...override.suppressedProxyIds]);
      } else {
        this.suppressedProxyIdsBySlot.delete(slotId);
      }

      if (override.dynamicProxies && override.dynamicProxies.length > 0) {
        this.dynamicProxiesBySlot.set(slotId, [...override.dynamicProxies]);
      } else {
        this.dynamicProxiesBySlot.delete(slotId);
      }

      this.walkableArea.setDynamicRegions(
        slotId,
        override.dynamicWalkableRegions ?? null,
      );
    }

    const suppressed = new Set<string>();
    for (const ids of this.suppressedProxyIdsBySlot.values()) {
      for (const id of ids) suppressed.add(id);
    }

    const merged: CollisionProxy[] = [];
    for (const proxy of this.config.proxies) {
      if (!suppressed.has(proxy.id)) {
        merged.push(proxy);
      }
    }
    for (const list of this.dynamicProxiesBySlot.values()) {
      merged.push(...list);
    }
    this.activeProxies = merged;
  }

  public eyeYToFeetY(eyeY: number): number {
    return eyeY - this.config.walker.eyeHeight;
  }

  public feetYToEyeY(feetY: number): number {
    return feetY + this.config.walker.eyeHeight;
  }

  public createInitialStateReport(eyeX: number, eyeY: number, eyeZ: number): CollisionStepReport {
    const walker = this.config.walker;
    const ob = this.config.walkableArea.outerBounds;
    const areaRes = this.walkableArea.resolveHorizontalPosition(
      eyeX,
      eyeZ,
      walker.radius,
    );
    const ground = this.groundDetector.detectGround({
      x: areaRes.x,
      z: areaRes.z,
      currentFeetY: this.eyeYToFeetY(eyeY),
      stepOffset: walker.stepOffset,
      dtSec: 0.016,
      minY: ob.minY,
      maxY: ob.maxY,
      immediateSnap: true,
    });
    const feetY = ground.groundY;
    const syncedEyeY = this.feetYToEyeY(feetY);

    return {
      feetPosition: [areaRes.x, feetY, areaRes.z],
      eyePosition: [areaRes.x, syncedEyeY, areaRes.z],
      moved: false,
      isColliding: false,
      slideActive: false,
      contactCount: 0,
      contacts: [],
      hitWalkableBoundary: false,
      boundaryNotice: null,
      substepsUsed: 0,
      ground,
      intendedMoveVec: [0, 0, 0],
      actualMoveVec: [0, 0, 0],
      primaryNormal: null,
    };
  }

  private evaluateSingleProxy(
    x: number,
    feetY: number,
    z: number,
    proxy: CollisionProxy,
    dirX: number,
    dirZ: number,
  ): RawHit | null {
    switch (proxy.kind) {
      case "box":
        return testCapsuleVsBox(x, feetY, z, this.config.walker, proxy);
      case "cylinder":
        return testCapsuleVsCylinder(
          x,
          feetY,
          z,
          this.config.walker,
          proxy,
          dirX,
          dirZ,
        );
      case "capsule":
        return testCapsuleVsCapsuleProxy(x, feetY, z, this.config.walker, proxy);
      case "plane":
        return testCapsuleVsPlane(x, feetY, z, this.config.walker, proxy);
    }
  }

  public stepMovement({
    currentEyeX,
    currentEyeY,
    currentEyeZ,
    deltaX,
    deltaZ,
    dtSec,
    verticalTrimOffset = 0,
  }: {
    currentEyeX: number;
    currentEyeY: number;
    currentEyeZ: number;
    deltaX: number;
    deltaZ: number;
    dtSec: number;
    /** Optional small head-height adjustment while staying grounded */
    verticalTrimOffset?: number;
  }): CollisionStepReport {
    const walker = this.config.walker;
    const ob = this.config.walkableArea.outerBounds;
    const startFeetY = this.groundDetector.detectGround({
      x: currentEyeX,
      z: currentEyeZ,
      currentFeetY: this.eyeYToFeetY(currentEyeY - verticalTrimOffset),
      stepOffset: walker.stepOffset,
      dtSec,
      minY: ob.minY,
      maxY: ob.maxY,
    }).groundY;

    const intendedDist = Math.hypot(deltaX, deltaZ);
    const maxSubstepDist = Math.max(
      0.02,
      walker.radius * Math.max(0.15, walker.substepMaxDistRatio),
    );
    const numSubsteps =
      intendedDist > 1e-6
        ? Math.max(1, Math.min(32, Math.ceil(intendedDist / maxSubstepDist)))
        : 1;

    let x = currentEyeX;
    let z = currentEyeZ;
    let feetY = startFeetY;

    const subDx = deltaX / numSubsteps;
    const subDz = deltaZ / numSubsteps;

    const contactMap = new Map<string, CollisionContactInfo>();
    let hitWalkableBoundary = false;
    let primaryNormal: [number, number, number] | null = null;
    let totalContacts = 0;

    for (let step = 0; step < numSubsteps; step++) {
      let remX = subDx;
      let remZ = subDz;
      const seenNormalsX: number[] = [];
      const seenNormalsZ: number[] = [];

      const maxIters = Math.max(1, walker.maxSlideIterations);
      for (let iter = 0; iter < maxIters; iter++) {
        x += remX;
        z += remZ;
        remX = 0;
        remZ = 0;

        // 1. Resolve all active 3D geometry collision proxies
        let strongestHit: RawHit | null = null;
        for (const proxy of this.activeProxies) {
          const hit = this.evaluateSingleProxy(
            x,
            feetY,
            z,
            proxy,
            subDx,
            subDz,
          );
          if (!hit) continue;

          totalContacts += 1;
          contactMap.set(hit.id, {
            id: hit.id,
            label: hit.label,
            kind: hit.kind,
            category: hit.category,
            normal: [hit.nx, hit.ny, hit.nz],
            penetration: hit.penetration,
          });

          // Horizontal push-out & slide projection
          const horizNLen = Math.hypot(hit.nx, hit.nz);
          if (horizNLen > 1e-5) {
            const hnx = hit.nx / horizNLen;
            const hnz = hit.nz / horizNLen;
            const push = hit.penetration + 0.0005;
            x += hnx * push;
            z += hnz * push;

            seenNormalsX.push(hnx);
            seenNormalsZ.push(hnz);

            if (!strongestHit || hit.penetration > strongestHit.penetration) {
              strongestHit = hit;
            }
          }
        }

        // 2. Enforce walkable area & spatial bounds
        const areaRes = this.walkableArea.resolveHorizontalPosition(
          x,
          z,
          walker.radius,
        );
        if (areaRes.clampedByOuterBounds || areaRes.clampedByRegion) {
          hitWalkableBoundary = true;
          x = areaRes.x;
          z = areaRes.z;
          const bLabel = areaRes.clampedByRegion
            ? `可行走区域边界（${areaRes.activeRegionLabel ?? "限定区域"}）`
            : "当前测试空间外边界";
          contactMap.set("__walkable_boundary__", {
            id: "__walkable_boundary__",
            label: bLabel,
            kind: "walkable-boundary",
            category: "boundary",
            normal: [areaRes.normalX, 0, areaRes.normalZ],
            penetration: 0,
          });
          if (Math.hypot(areaRes.normalX, areaRes.normalZ) > 1e-5) {
            seenNormalsX.push(areaRes.normalX);
            seenNormalsZ.push(areaRes.normalZ);
            if (!primaryNormal) {
              primaryNormal = [areaRes.normalX, 0, areaRes.normalZ];
            }
          }
        }

        if (strongestHit) {
          primaryNormal = [strongestHit.nx, strongestHit.ny, strongestHit.nz];
        }

        // 3. On first iteration, compute remaining tangent slide if blocked partway
        if (iter === 0 && seenNormalsX.length > 0 && intendedDist > 1e-6) {
          // Remaining velocity component along active obstacle tangents
          let slideX = subDx;
          let slideZ = subDz;

          for (let k = 0; k < seenNormalsX.length; k++) {
            const nx = seenNormalsX[k];
            const nz = seenNormalsZ[k];
            const dot = slideX * nx + slideZ * nz;
            if (dot < 0) {
              slideX -= dot * nx;
              slideZ -= dot * nz;
            }
          }

          // Corner stability: if multiple distinct normals oppose each other cleanly, stop jitter
          if (seenNormalsX.length >= 2) {
            for (let k = 0; k < seenNormalsX.length; k++) {
              const dotCheck = slideX * seenNormalsX[k] + slideZ * seenNormalsZ[k];
              if (dotCheck < -1e-4) {
                slideX = 0;
                slideZ = 0;
                break;
              }
            }
          }

          const slideLen = Math.hypot(slideX, slideZ);
          if (slideLen > 1e-5) {
            // Apply damped tangential compensation relative to remaining distance
            const moveSoFarX = x - (currentEyeX + step * subDx);
            const moveSoFarZ = z - (currentEyeZ + step * subDz);
            const remFactor = clamp(
              1 - Math.hypot(moveSoFarX, moveSoFarZ) / Math.max(1e-5, Math.hypot(subDx, subDz)),
              0,
              0.85,
            );
            remX = slideX * remFactor;
            remZ = slideZ * remFactor;
          } else {
            break;
          }
        } else if (seenNormalsX.length === 0) {
          break;
        }
      }

      // Final outer-bounds safety guarantee per substep
      const finalArea = this.walkableArea.resolveHorizontalPosition(
        x,
        z,
        walker.radius,
      );
      if (finalArea.clampedByOuterBounds || finalArea.clampedByRegion) {
        hitWalkableBoundary = true;
        x = finalArea.x;
        z = finalArea.z;
      }

      // Update ground detection smoothly along substep
      const subGround = this.groundDetector.detectGround({
        x,
        z,
        currentFeetY: feetY,
        stepOffset: walker.stepOffset,
        dtSec: dtSec / numSubsteps,
        minY: ob.minY,
        maxY: ob.maxY,
      });
      feetY = subGround.groundY;
    }

    const finalGround = this.groundDetector.detectGround({
      x,
      z,
      currentFeetY: feetY,
      stepOffset: walker.stepOffset,
      dtSec,
      minY: ob.minY,
      maxY: ob.maxY,
    });
    feetY = finalGround.groundY;

    const finalEyeY = clamp(
      this.feetYToEyeY(feetY) + verticalTrimOffset,
      ob.minY + walker.eyeHeight * 0.5,
      ob.maxY,
    );

    const actualDx = x - currentEyeX;
    const actualDy = finalEyeY - currentEyeY;
    const actualDz = z - currentEyeZ;
    const actualHorizDist = Math.hypot(actualDx, actualDz);

    const contacts = Array.from(contactMap.values());
    const isColliding = contacts.length > 0;
    const slideActive =
      isColliding && intendedDist > 1e-5 && actualHorizDist > 1e-4;

    let boundaryNotice: string | null = null;
    if (contacts.length > 0) {
      const nonBoundary = contacts.find((c) => c.kind !== "walkable-boundary");
      if (nonBoundary) {
        boundaryNotice = slideActive
          ? `贴近「${nonBoundary.label}」平滑滑行绕过`
          : `已受「${nonBoundary.label}」碰撞阻挡`;
      } else {
        boundaryNotice = contacts[0].label;
      }
    }

    return {
      feetPosition: [x, feetY, z],
      eyePosition: [x, finalEyeY, z],
      moved:
        Math.abs(actualDx) > 1e-5 ||
        Math.abs(actualDy) > 1e-5 ||
        Math.abs(actualDz) > 1e-5,
      isColliding,
      slideActive,
      contactCount: Math.max(contacts.length, totalContacts > 0 ? contacts.length : 0),
      contacts,
      hitWalkableBoundary,
      boundaryNotice,
      substepsUsed: numSubsteps,
      ground: finalGround,
      intendedMoveVec: [deltaX, 0, deltaZ],
      actualMoveVec: [actualDx, actualDy, actualDz],
      primaryNormal,
    };
  }
}
