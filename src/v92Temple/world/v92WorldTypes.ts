export interface V92WalkableSurface {
  id: string;
  label: string;
  priority: number;
  kind: "road" | "stair" | "landing" | "stylobate" | "apron" | "platform" | "interior";
  /**
   * Returns exact ground Y if (x, z) lies inside this surface, otherwise null.
   */
  sampleY: (x: number, z: number) => number | null;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export interface V92CollisionBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  kind: "wall" | "guardrail" | "water" | "pillar" | "building" | "statue" | "altar" | "prop" | "door" | "tree";
  /** Optional static envelope covering full swing/motion range (used by spatial hash grid for dynamic doors). */
  sweepBounds?: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export interface V92PortalClearanceProbe {
  buildingId: string;
  label: string;
  x: number;
  z: number;
  expectedY: number;
  radiusM: number;
}

export interface V92HallLabelAnchor {
  id: string;
  name: string;
  subtitle?: string;
  x: number;
  y: number;
  z: number;
  maxDistM: number;
}

export interface V92ZoneNameBounds {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  priority: number;
}

export interface V92SeatSpot {
  id: string;
  kind: "kneel" | "sit";
  hallId: string;
  label: string;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
}

/**
 * Exact discrete step-top height for a stair flight running from (t=0 -> yFrom)
 * to (t=1 -> yTo) with `riserCount` equal risers. Matches rendered tread boxes
 * millimeter-for-millimeter so feet NEVER sink into stone risers or float.
 */
export function evaluateStairStepTopY(
  t: number,
  yFrom: number,
  yTo: number,
  riserCount: number,
): number {
  const count = Math.max(1, riserCount);
  const clamped = Math.max(0, Math.min(0.999999, t));
  const idx = Math.floor(clamped * count);
  const dy = yTo - yFrom;
  if (dy >= 0) {
    return yFrom + ((idx + 1) / count) * dy;
  }
  return yFrom + (idx / count) * dy;
}

/**
 * Helper to create an axis-aligned flat or sloped walkable surface.
 */
export function makeRectWalkable(params: {
  id: string;
  label: string;
  priority: number;
  kind: V92WalkableSurface["kind"];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yFn: (x: number, z: number) => number;
  pad?: number;
}): V92WalkableSurface {
  const pad = params.pad ?? 0.02;
  const { minX, maxX, minZ, maxZ, yFn } = params;
  return {
    id: params.id,
    label: params.label,
    priority: params.priority,
    kind: params.kind,
    bounds: {
      minX: minX - pad,
      maxX: maxX + pad,
      minZ: minZ - pad,
      maxZ: maxZ + pad,
    },
    sampleY: (x: number, z: number) => {
      if (x < minX - pad || x > maxX + pad || z < minZ - pad || z > maxZ + pad) {
        return null;
      }
      return yFn(
        Math.max(minX, Math.min(maxX, x)),
        Math.max(minZ, Math.min(maxZ, z)),
      );
    },
  };
}

/**
 * Helper to create an oriented rectangular walkable quad between (ax, ay, az)
 * and (bx, by, bz) with total width `widthM` and linear OR exact step-top elevation.
 */
export function makeOrientedWalkableQuad(params: {
  id: string;
  label: string;
  priority: number;
  kind: V92WalkableSurface["kind"];
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  widthM: number;
  endPadM?: number;
  sidePadM?: number;
  overrideY?: (t: number) => number;
}): V92WalkableSurface {
  const { ax, ay, az, bx, by, bz, widthM } = params;
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  const ux = len > 1e-6 ? dx / len : 0;
  const uz = len > 1e-6 ? dz / len : 1;
  const nx = -uz;
  const nz = ux;
  const hw = widthM * 0.5 + (params.sidePadM ?? 0.04);
  const endPad = params.endPadM ?? 0.03;

  const minX = Math.min(ax, bx) - hw - endPad;
  const maxX = Math.max(ax, bx) + hw + endPad;
  const minZ = Math.min(az, bz) - hw - endPad;
  const maxZ = Math.max(az, bz) + hw + endPad;

  return {
    id: params.id,
    label: params.label,
    priority: params.priority,
    kind: params.kind,
    bounds: { minX, maxX, minZ, maxZ },
    sampleY: (x: number, z: number) => {
      if (len <= 1e-6) return null;
      const rx = x - ax;
      const rz = z - az;
      const along = rx * ux + rz * uz;
      if (along < -endPad || along > len + endPad) return null;
      const across = rx * nx + rz * nz;
      if (Math.abs(across) > hw) return null;
      const t = Math.max(0, Math.min(1, along / len));
      if (params.overrideY) return params.overrideY(t);
      return ay + t * (by - ay);
    },
  };
}
