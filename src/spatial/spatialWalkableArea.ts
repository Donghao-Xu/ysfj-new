import type {
  SpatialWalkableAreaConfig,
  WalkableAreaPolygonRegion,
  WalkableAreaRectRegion,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";

export type WalkableAreaResolveResult = {
  x: number;
  z: number;
  clampedByOuterBounds: boolean;
  clampedByRegion: boolean;
  activeRegionLabel: string | null;
  /** Inward push normal in XZ if clamped */
  normalX: number;
  normalZ: number;
};

export type WalkableBoundarySegment = {
  label: string;
  kind: WalkableAreaRegion["kind"] | "outer-bounds";
  points: [number, number][];
};

function pointInPolygon(x: number, z: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const zi = pts[i][1];
    const xj = pts[j][0];
    const zj = pts[j][1];
    const intersect =
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { x: number; z: number; distSq: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = 0;
  if (lenSq > 1e-12) {
    t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  }
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return { x: cx, z: cz, distSq: dx * dx + dz * dz };
}

function resolveInsideRect(
  x: number,
  z: number,
  rect: WalkableAreaRectRegion,
  pad: number,
): { inside: boolean; cx: number; cz: number; distSq: number } {
  const minX = Math.min(rect.minX + pad, (rect.minX + rect.maxX) * 0.5);
  const maxX = Math.max(rect.maxX - pad, (rect.minX + rect.maxX) * 0.5);
  const minZ = Math.min(rect.minZ + pad, (rect.minZ + rect.maxZ) * 0.5);
  const maxZ = Math.max(rect.maxZ - pad, (rect.minZ + rect.maxZ) * 0.5);

  const cx = Math.max(minX, Math.min(maxX, x));
  const cz = Math.max(minZ, Math.min(maxZ, z));
  const inside = x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  const dx = x - cx;
  const dz = z - cz;
  return { inside, cx, cz, distSq: dx * dx + dz * dz };
}

function resolveInsidePolygon(
  x: number,
  z: number,
  poly: WalkableAreaPolygonRegion,
  pad: number,
): { inside: boolean; cx: number; cz: number; distSq: number } {
  const pts = poly.points;
  if (pts.length < 3) {
    return { inside: false, cx: x, cz: z, distSq: Infinity };
  }
  const insideRaw = pointInPolygon(x, z, pts);
  let bestX = x;
  let bestZ = z;
  let bestDistSq = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const hit = closestPointOnSegment2D(x, z, a[0], a[1], b[0], b[1]);
    if (hit.distSq < bestDistSq) {
      bestDistSq = hit.distSq;
      bestX = hit.x;
      bestZ = hit.z;
    }
  }

  if (insideRaw) {
    if (pad > 0 && bestDistSq < pad * pad) {
      const dist = Math.sqrt(bestDistSq);
      if (dist > 1e-6) {
        const nx = (x - bestX) / dist;
        const nz = (z - bestZ) / dist;
        return {
          inside: false,
          cx: bestX + nx * pad,
          cz: bestZ + nz * pad,
          distSq: (pad - dist) * (pad - dist),
        };
      }
    }
    return { inside: true, cx: x, cz: z, distSq: 0 };
  }

  // Outside polygon: pull toward boundary + slight inward bias if needed
  const dist = Math.sqrt(bestDistSq);
  if (dist > 1e-6 && pad > 0) {
    const inX = (bestX - x) / dist;
    const inZ = (bestZ - z) / dist;
    const candX = bestX + inX * Math.min(pad, 0.04);
    const candZ = bestZ + inZ * Math.min(pad, 0.04);
    if (pointInPolygon(candX, candZ, pts)) {
      return { inside: false, cx: candX, cz: candZ, distSq: bestDistSq };
    }
  }
  return { inside: false, cx: bestX, cz: bestZ, distSq: bestDistSq };
}

/**
 * 空间可行走区域与外边界管理系统（SpatialWalkableArea）：
 * - 统一管理空间最大外包边界（outerBounds）与多区域可行走子区（石板路/庭院/廊道/山门通道等）
 * - 支持多区域并集通行与边界平滑限位，不发生瞬间弹飞或跳转
 */
export class SpatialWalkableArea {
  private readonly config: SpatialWalkableAreaConfig;
  private dynamicRegionsBySlot = new Map<string, WalkableAreaRegion[]>();
  private allRegions: WalkableAreaRegion[];

  constructor(config: SpatialWalkableAreaConfig) {
    this.config = config;
    this.allRegions = [...config.regions];
  }

  public getOuterBounds() {
    return this.config.outerBounds;
  }

  public getRegions() {
    return this.allRegions;
  }

  public setDynamicRegions(
    slotId: string,
    regions: WalkableAreaRegion[] | null,
  ) {
    if (!regions || regions.length === 0) {
      this.dynamicRegionsBySlot.delete(slotId);
    } else {
      this.dynamicRegionsBySlot.set(slotId, [...regions]);
    }
    const merged: WalkableAreaRegion[] = [...this.config.regions];
    for (const list of this.dynamicRegionsBySlot.values()) {
      merged.push(...list);
    }
    this.allRegions = merged;
  }

  public resolveHorizontalPosition(
    x: number,
    z: number,
    capsuleRadius: number,
  ): WalkableAreaResolveResult {
    const ob = this.config.outerBounds;
    const minX = Math.min(ob.minX + capsuleRadius, (ob.minX + ob.maxX) * 0.5);
    const maxX = Math.max(ob.maxX - capsuleRadius, (ob.minX + ob.maxX) * 0.5);
    const minZ = Math.min(ob.minZ + capsuleRadius, (ob.minZ + ob.maxZ) * 0.5);
    const maxZ = Math.max(ob.maxZ - capsuleRadius, (ob.minZ + ob.maxZ) * 0.5);

    let nextX = x;
    let nextZ = z;
    let clampedByOuterBounds = false;
    let normalX = 0;
    let normalZ = 0;

    if (nextX < minX) {
      nextX = minX;
      clampedByOuterBounds = true;
      normalX += 1;
    } else if (nextX > maxX) {
      nextX = maxX;
      clampedByOuterBounds = true;
      normalX -= 1;
    }

    if (nextZ < minZ) {
      nextZ = minZ;
      clampedByOuterBounds = true;
      normalZ += 1;
    } else if (nextZ > maxZ) {
      nextZ = maxZ;
      clampedByOuterBounds = true;
      normalZ -= 1;
    }

    let clampedByRegion = false;
    let activeRegionLabel: string | null = null;
    const regions = this.allRegions;

    if (regions.length > 0) {
      let insideAny = false;
      let bestDistSq = Infinity;
      let bestX = nextX;
      let bestZ = nextZ;
      let bestLabel: string | null = null;

      for (const region of regions) {
        const res =
          region.shape === "rect"
            ? resolveInsideRect(nextX, nextZ, region, capsuleRadius)
            : resolveInsidePolygon(nextX, nextZ, region, capsuleRadius);

        if (res.inside) {
          insideAny = true;
          activeRegionLabel = region.label;
          break;
        }

        if (res.distSq < bestDistSq) {
          bestDistSq = res.distSq;
          bestX = res.cx;
          bestZ = res.cz;
          bestLabel = region.label;
        }
      }

      if (!insideAny) {
        const dx = bestX - nextX;
        const dz = bestZ - nextZ;
        const d = Math.hypot(dx, dz);
        if (d > 1e-6) {
          normalX += dx / d;
          normalZ += dz / d;
        }
        nextX = Math.max(minX, Math.min(maxX, bestX));
        nextZ = Math.max(minZ, Math.min(maxZ, bestZ));
        clampedByRegion = true;
        activeRegionLabel = bestLabel;
      }
    }

    const nLen = Math.hypot(normalX, normalZ);
    if (nLen > 1e-6) {
      normalX /= nLen;
      normalZ /= nLen;
    }

    return {
      x: nextX,
      z: nextZ,
      clampedByOuterBounds,
      clampedByRegion,
      activeRegionLabel,
      normalX,
      normalZ,
    };
  }

  public getBoundarySegments(): WalkableBoundarySegment[] {
    const ob = this.config.outerBounds;
    const segments: WalkableBoundarySegment[] = [
      {
        label: "空间外边界",
        kind: "outer-bounds",
        points: [
          [ob.minX, ob.minZ],
          [ob.maxX, ob.minZ],
          [ob.maxX, ob.maxZ],
          [ob.minX, ob.maxZ],
        ],
      },
    ];

    for (const region of this.allRegions) {
      if (region.shape === "rect") {
        segments.push({
          label: region.label,
          kind: region.kind,
          points: [
            [region.minX, region.minZ],
            [region.maxX, region.minZ],
            [region.maxX, region.maxZ],
            [region.minX, region.maxZ],
          ],
        });
      } else if (region.points.length >= 3) {
        segments.push({
          label: region.label,
          kind: region.kind,
          points: region.points,
        });
      }
    }
    return segments;
  }
}
