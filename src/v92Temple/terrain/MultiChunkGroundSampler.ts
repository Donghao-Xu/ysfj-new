import type {
  GroundChunkBounds,
  GroundChunkDefinition,
  GroundOverlapPolicy,
  GroundSampleResult,
  V92TerrainSegment,
} from "../types/v92Types";

export interface ChunkRegistrationResult {
  accepted: boolean;
  chunkId: string;
  reason?: string;
}

export interface MultiChunkSamplerOptions {
  overlapPolicy?: GroundOverlapPolicy;
  seamToleranceM?: number;
}

/**
 * Analytical reference ground height from 01_MASTER_BOUNDARY.json terrainModel.
 * Used for Phase 3A prototype test-chunk generation and verification.
 */
export function evaluateFrozenTerrainReferenceY(
  x: number,
  z: number,
  segments: V92TerrainSegment[],
  plat01?: {
    xRange: [number, number];
    zRange: [number, number];
    elevationY: number;
  },
): number {
  if (
    plat01 &&
    x >= plat01.xRange[0] &&
    x <= plat01.xRange[1] &&
    z >= plat01.zRange[0] &&
    z <= plat01.zRange[1]
  ) {
    return plat01.elevationY;
  }

  for (const seg of segments) {
    if (
      x >= seg.xRange[0] &&
      x <= seg.xRange[1] &&
      z >= seg.zMin &&
      z <= seg.zMax
    ) {
      const spanZ = seg.zMax - seg.zMin;
      if (spanZ <= 0) return seg.yAtZMax;
      const t = (seg.zMax - z) / spanZ;
      return seg.yAtZMax + t * (seg.yAtZMin - seg.yAtZMax);
    }
  }

  // Fallback piecewise continuation if outside segment box
  if (z >= -42) return 0.0;
  if (z >= -92) {
    if (x >= 65) return 0.0;
    if (z >= -49) return (( -42 - z ) / 7) * 2.4;
    return 2.4;
  }
  if (z >= -145) {
    return 2.4 + (-92 - z) * 0.062;
  }
  return 5.686 + (-145 - z) * (19.014 / 155);
}

export function buildHeightfieldChunkFromSampler(params: {
  chunkId: string;
  bounds: GroundChunkBounds;
  cols: number;
  rows: number;
  heightFn: (x: number, z: number) => number;
  priority?: number;
  walkable?: boolean;
  label?: string;
}): GroundChunkDefinition {
  const { chunkId, bounds, cols, rows, heightFn, priority, walkable, label } =
    params;
  const heights = new Float32Array(cols * rows);
  const dx = (bounds.maxX - bounds.minX) / (cols - 1);
  const dz = (bounds.maxZ - bounds.minZ) / (rows - 1);

  for (let r = 0; r < rows; r += 1) {
    const z = bounds.minZ + r * dz;
    for (let c = 0; c < cols; c += 1) {
      const x = bounds.minX + c * dx;
      heights[r * cols + c] = heightFn(x, z);
    }
  }

  return {
    chunkId,
    bounds,
    gridSize: { cols, rows },
    heights,
    priority,
    walkable,
    label,
  };
}

function isValidBounds(bounds: GroundChunkBounds): boolean {
  return (
    Number.isFinite(bounds.minX) &&
    Number.isFinite(bounds.maxX) &&
    Number.isFinite(bounds.minZ) &&
    Number.isFinite(bounds.maxZ) &&
    bounds.maxX > bounds.minX &&
    bounds.maxZ > bounds.minZ
  );
}

/**
 * Independent Phase 3A MultiChunkGroundSampler prototype.
 * Does NOT import or depend on src/spatial/spatialGroundDetector.ts.
 * Never fabricates y=0 on missing chunks, invalid chunk grids, or invalid inputs.
 */
export class MultiChunkGroundSampler {
  private readonly chunks = new Map<string, GroundChunkDefinition>();
  private readonly overlapPolicy: GroundOverlapPolicy;
  private readonly seamToleranceM: number;

  constructor(options: MultiChunkSamplerOptions = {}) {
    this.overlapPolicy =
      options.overlapPolicy ?? "highest-priority-then-elevation";
    this.seamToleranceM = options.seamToleranceM ?? 1e-4;
  }

  public registerChunk(chunk: GroundChunkDefinition): ChunkRegistrationResult {
    if (!chunk || typeof chunk.chunkId !== "string" || !chunk.chunkId.trim()) {
      return {
        accepted: false,
        chunkId: String(chunk?.chunkId ?? ""),
        reason: "INVALID_CHUNK_ID",
      };
    }
    if (!chunk.bounds || !isValidBounds(chunk.bounds)) {
      return {
        accepted: false,
        chunkId: chunk.chunkId,
        reason: "INVALID_CHUNK_BOUNDS",
      };
    }
    if (
      !chunk.gridSize ||
      !Number.isInteger(chunk.gridSize.cols) ||
      !Number.isInteger(chunk.gridSize.rows) ||
      chunk.gridSize.cols < 2 ||
      chunk.gridSize.rows < 2
    ) {
      return {
        accepted: false,
        chunkId: chunk.chunkId,
        reason: "INVALID_GRID_DIMENSIONS",
      };
    }
    const expectedLen = chunk.gridSize.cols * chunk.gridSize.rows;
    if (!chunk.heights || chunk.heights.length !== expectedLen) {
      return {
        accepted: false,
        chunkId: chunk.chunkId,
        reason: `INVALID_HEIGHT_ARRAY_LENGTH:${chunk.heights?.length ?? 0}!=${expectedLen}`,
      };
    }
    for (let i = 0; i < expectedLen; i += 1) {
      if (!Number.isFinite(chunk.heights[i])) {
        return {
          accepted: false,
          chunkId: chunk.chunkId,
          reason: `NON_FINITE_HEIGHT_AT_INDEX:${i}`,
        };
      }
    }

    this.chunks.set(chunk.chunkId, {
      ...chunk,
      priority: chunk.priority ?? 0,
      walkable: chunk.walkable ?? true,
    });

    return { accepted: true, chunkId: chunk.chunkId };
  }

  public unregisterChunk(chunkId: string): boolean {
    return this.chunks.delete(chunkId);
  }

  public clear(): void {
    this.chunks.clear();
  }

  public listChunks(): GroundChunkDefinition[] {
    return Array.from(this.chunks.values());
  }

  private sampleSingleChunk(
    chunk: GroundChunkDefinition,
    x: number,
    z: number,
  ): {
    elevationY: number;
    normal: [number, number, number];
    slopeDeg: number;
    slopePct: number;
    isBoundaryEdge: boolean;
  } | null {
    const { minX, maxX, minZ, maxZ } = chunk.bounds;
    const { cols, rows } = chunk.gridSize;
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;

    const uRaw = ((x - minX) / spanX) * (cols - 1);
    const vRaw = ((z - minZ) / spanZ) * (rows - 1);

    const u = Math.min(Math.max(uRaw, 0), cols - 1);
    const v = Math.min(Math.max(vRaw, 0), rows - 1);

    const c0 = Math.min(Math.floor(u), cols - 2);
    const r0 = Math.min(Math.floor(v), rows - 2);
    const c1 = c0 + 1;
    const r1 = r0 + 1;

    const tx = u - c0;
    const tz = v - r0;

    const h00 = chunk.heights[r0 * cols + c0];
    const h10 = chunk.heights[r0 * cols + c1];
    const h01 = chunk.heights[r1 * cols + c0];
    const h11 = chunk.heights[r1 * cols + c1];

    if (
      !Number.isFinite(h00) ||
      !Number.isFinite(h10) ||
      !Number.isFinite(h01) ||
      !Number.isFinite(h11)
    ) {
      return null;
    }

    const elevationY =
      (1 - tx) * (1 - tz) * h00 +
      tx * (1 - tz) * h10 +
      (1 - tx) * tz * h01 +
      tx * tz * h11;

    const cellDx = spanX / (cols - 1);
    const cellDz = spanZ / (rows - 1);

    const dydx = ((1 - tz) * (h10 - h00) + tz * (h11 - h01)) / cellDx;
    const dydz = ((1 - tx) * (h01 - h00) + tx * (h11 - h10)) / cellDz;

    // Surface tangent vectors: (1, dydx, 0) and (0, dydz, 1) -> upward normal (-dydx, 1, -dydz)
    const nxRaw = -dydx;
    const nyRaw = 1;
    const nzRaw = -dydz;
    const normLen = Math.hypot(nxRaw, nyRaw, nzRaw);
    const normal: [number, number, number] = [
      nxRaw / normLen,
      nyRaw / normLen,
      nzRaw / normLen,
    ];

    const gradHoriz = Math.hypot(dydx, dydz);
    const slopePct = gradHoriz * 100;
    const slopeDeg = (Math.atan(gradHoriz) * 180) / Math.PI;

    const eps = 1e-6;
    const isBoundaryEdge =
      Math.abs(x - minX) <= eps ||
      Math.abs(x - maxX) <= eps ||
      Math.abs(z - minZ) <= eps ||
      Math.abs(z - maxZ) <= eps;

    return {
      elevationY,
      normal,
      slopeDeg,
      slopePct,
      isBoundaryEdge,
    };
  }

  public sampleAt(x: number, z: number): GroundSampleResult {
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return {
        valid: false,
        x,
        z,
        reason: "NON_FINITE_COORDINATES",
        detail: `坐标非法 (x=${String(x)}, z=${String(z)})，拒绝伪造 y=0`,
      };
    }

    if (this.chunks.size === 0) {
      return {
        valid: false,
        x,
        z,
        reason: "NO_CHUNKS_REGISTERED",
        detail: "未注册任何地形块，拒绝伪造 y=0",
      };
    }

    const candidates: GroundChunkDefinition[] = [];
    for (const chunk of this.chunks.values()) {
      if (
        x >= chunk.bounds.minX &&
        x <= chunk.bounds.maxX &&
        z >= chunk.bounds.minZ &&
        z <= chunk.bounds.maxZ
      ) {
        candidates.push(chunk);
      }
    }

    if (candidates.length === 0) {
      return {
        valid: false,
        x,
        z,
        reason: "MISSING_CHUNK_AT_COORDINATE",
        detail: `坐标 (${x}, ${z}) 未落入任何已注册地形块范围，拒绝伪造 y=0`,
      };
    }

    const walkableCandidates = candidates.filter((c) => c.walkable !== false);
    if (walkableCandidates.length === 0) {
      return {
        valid: false,
        x,
        z,
        reason: "NON_WALKABLE_CHUNK",
        detail: `坐标 (${x}, ${z}) 所在地形块全部标记为不可通行`,
        matchedChunkIds: candidates.map((c) => c.chunkId),
      };
    }

    const evaluated = walkableCandidates
      .map((chunk) => ({
        chunk,
        sample: this.sampleSingleChunk(chunk, x, z),
      }))
      .filter(
        (
          item,
        ): item is {
          chunk: GroundChunkDefinition;
          sample: NonNullable<ReturnType<MultiChunkGroundSampler["sampleSingleChunk"]>>;
        } => item.sample !== null,
      );

    if (evaluated.length === 0) {
      return {
        valid: false,
        x,
        z,
        reason: "INVALID_CHUNK_DATA",
        detail: `坐标 (${x}, ${z}) 命中地形块但高程网格数据异常`,
        matchedChunkIds: walkableCandidates.map((c) => c.chunkId),
      };
    }

    let minY = Infinity;
    let maxY = -Infinity;
    for (const item of evaluated) {
      if (item.sample.elevationY < minY) minY = item.sample.elevationY;
      if (item.sample.elevationY > maxY) maxY = item.sample.elevationY;
    }
    const seamDeltaM = evaluated.length > 1 ? maxY - minY : 0;

    // Overlap check when overlapPolicy is strict-reject-overlap and chunks disagree beyond seamToleranceM
    if (
      this.overlapPolicy === "strict-reject-overlap" &&
      evaluated.length > 1 &&
      seamDeltaM > this.seamToleranceM
    ) {
      return {
        valid: false,
        x,
        z,
        reason: "INVALID_CHUNK_DATA",
        detail: `严格防重叠模式下检测到冲突重叠块 (delta=${seamDeltaM.toFixed(4)}m)`,
        matchedChunkIds: evaluated.map((e) => e.chunk.chunkId),
      };
    }

    // Deterministic arbitration: priority descending -> elevation descending -> chunkId lexical ascending
    evaluated.sort((a, b) => {
      const pDiff = (b.chunk.priority ?? 0) - (a.chunk.priority ?? 0);
      if (pDiff !== 0) return pDiff;
      const yDiff = b.sample.elevationY - a.sample.elevationY;
      if (Math.abs(yDiff) > 1e-9) return yDiff;
      return a.chunk.chunkId.localeCompare(b.chunk.chunkId);
    });

    const chosen = evaluated[0];
    return {
      valid: true,
      x,
      z,
      elevationY: chosen.sample.elevationY,
      normal: chosen.sample.normal,
      slopeDeg: chosen.sample.slopeDeg,
      slopePct: chosen.sample.slopePct,
      chunkId: chosen.chunk.chunkId,
      matchedChunkIds: evaluated.map((e) => e.chunk.chunkId),
      overlapDetected: evaluated.length > 1,
      seamDeltaM,
      isBoundaryEdge: chosen.sample.isBoundaryEdge,
    };
  }
}
