import {
  isPointInPolygonXZ,
  type V92ConstructionBundle,
} from "../data/errataDataLoader";
import type { MultiChunkGroundSampler } from "../terrain/MultiChunkGroundSampler";
import type { V92CollisionBox, V92WalkableSurface } from "./v92WorldTypes";

export interface V92GroundSample {
  y: number;
  source: "walkable" | "terrain" | "fallback";
  surfaceId?: string;
  surfaceKind?: V92WalkableSurface["kind"];
}

export interface V92NavEdge {
  roadId: string;
  toNodeId: string;
  costM: number;
  waypoints: [number, number, number][];
}

export interface V92WalkSystem {
  sampleGround: (x: number, z: number, refY?: number) => V92GroundSample;
  resolveCollision: (
    nextX: number,
    nextZ: number,
    footY: number,
    radiusM?: number,
    startX?: number,
    startZ?: number,
  ) => { x: number; z: number; blocked: boolean; hitId?: string };
  isPositionBlocked: (
    x: number,
    z: number,
    footY: number,
    radiusM?: number,
  ) => { blocked: boolean; hitId?: string };
  findRoute: (
    fromNodeId: string,
    toNodeId: string,
  ) => {
    found: boolean;
    roadIds: string[];
    points: [number, number, number][];
    totalLengthM: number;
  };
  nearestNodeId: (x: number, z: number) => string;
  activeNavRoadIds: string[];
  excludedNavRoadIds: string[];
  navNodeCount: number;
}

function polylineLength(pts: [number, number, number][]): number {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(
      pts[i + 1][0] - pts[i][0],
      pts[i + 1][1] - pts[i][1],
      pts[i + 1][2] - pts[i][2],
    );
  }
  return len;
}

export function createV92WalkSystem(
  bundle: V92ConstructionBundle,
  terrainSampler: MultiChunkGroundSampler,
  walkables: V92WalkableSurface[],
  colliders: V92CollisionBox[],
): V92WalkSystem {
  const COL_CELL_SIZE = 8;
  const WALK_CELL_SIZE = 12;
  const invColCell = 1 / COL_CELL_SIZE;
  const invWalkCell = 1 / WALK_CELL_SIZE;
  const hashCell = (gx: number, gz: number): number => ((gx + 2048) << 12) | ((gz + 2048) & 0xfff);

  // Build 2D spatial hash grid for walkable surfaces (each bucket pre-sorted descending by priority)
  const walkableGrid = new Map<number, V92WalkableSurface[]>();
  for (let i = 0; i < walkables.length; i++) {
    const w = walkables[i];
    const b = w.bounds;
    const x0 = Math.floor(b.minX * invWalkCell);
    const x1 = Math.floor(b.maxX * invWalkCell);
    const z0 = Math.floor(b.minZ * invWalkCell);
    const z1 = Math.floor(b.maxZ * invWalkCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = hashCell(gx, gz);
        let bucket = walkableGrid.get(key);
        if (!bucket) {
          bucket = [];
          walkableGrid.set(key, bucket);
        }
        bucket.push(w);
      }
    }
  }
  for (const bucket of walkableGrid.values()) {
    bucket.sort((a, b) => b.priority - a.priority);
  }

  // Build 2D spatial hash grid for static + dynamic-door colliders (doors bucketed by full sweepBounds)
  const colliderGrid = new Map<number, number[]>();
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const env = c.sweepBounds ?? c;
    const x0 = Math.floor((env.minX - 0.6) * invColCell);
    const x1 = Math.floor((env.maxX + 0.6) * invColCell);
    const z0 = Math.floor((env.minZ - 0.6) * invColCell);
    const z1 = Math.floor((env.maxZ + 0.6) * invColCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = hashCell(gx, gz);
        let bucket = colliderGrid.get(key);
        if (!bucket) {
          bucket = [];
          colliderGrid.set(key, bucket);
        }
        bucket.push(i);
      }
    }
  }

  // Reusable zero-GC stamp & candidate scratch buffers
  const colStamp = new Int32Array(colliders.length);
  let curStamp = 0;
  const candidateIdx: number[] = [];

  const gatherCandidates = (x: number, z: number, radiusM: number) => {
    curStamp++;
    if (curStamp >= 0x3fffffff) {
      colStamp.fill(0);
      curStamp = 1;
    }
    candidateIdx.length = 0;
    const x0 = Math.floor((x - radiusM) * invColCell);
    const x1 = Math.floor((x + radiusM) * invColCell);
    const z0 = Math.floor((z - radiusM) * invColCell);
    const z1 = Math.floor((z + radiusM) * invColCell);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = colliderGrid.get(hashCell(gx, gz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          if (colStamp[idx] !== curStamp) {
            colStamp[idx] = curStamp;
            candidateIdx.push(idx);
          }
        }
      }
    }
  };

  // Precompute a conservative boundary bbox for fast exterior rejection (and skip edge polygon test only inside verified core)
  let polyMinX = Infinity, polyMaxX = -Infinity, polyMinZ = Infinity, polyMaxZ = -Infinity;
  for (const v of bundle.boundaryVertices) {
    if (v.x < polyMinX) polyMinX = v.x;
    if (v.x > polyMaxX) polyMaxX = v.x;
    if (v.z < polyMinZ) polyMinZ = v.z;
    if (v.z > polyMaxZ) polyMaxZ = v.z;
  }
  const isInsideBoundary = (x: number, z: number): boolean => {
    // Allow walking along the outer south approach road, #39 stone pailou (z=252) & wide entrance plaza (z=220..252)
    if (Math.abs(x) <= 28 && z >= 218 && z <= 294) return true;
    if (x < polyMinX || x > polyMaxX || z < polyMinZ || z > polyMaxZ) return false;
    return isPointInPolygonXZ(x, z, bundle.boundaryVertices);
  };

  const sampleGround = (x: number, z: number, refY?: number): V92GroundSample => {
    const bucket = walkableGrid.get(hashCell(Math.floor(x * invWalkCell), Math.floor(z * invWalkCell)));
    if (bucket) {
      let bestY: number | null = null;
      let bestPriority = -Infinity;
      let bestSurface: V92WalkableSurface | null = null;

      if (refY !== undefined) {
        // Allow stairs slightly higher reach (refY + 1.25) so fast/diagonal approaches never drop beneath steep stairs,
        // while keeping multi-story upper floors (4m+) cleanly isolated!
        for (let i = 0; i < bucket.length; i++) {
          const w = bucket[i];
          const b = w.bounds;
          if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
          const y = w.sampleY(x, z);
          const maxReachY =
            w.kind === "stair"
              ? refY + 1.25
              : w.kind === "interior" || w.kind === "apron"
                ? refY + 0.85
                : refY + 0.65;
          if (y === null || y > maxReachY) continue;
          if (bestY === null || y > bestY + 0.02 || (Math.abs(y - bestY) <= 0.02 && w.priority > bestPriority)) {
            bestY = y;
            bestPriority = w.priority;
            bestSurface = w;
          }
        }
      } else {
        for (let i = 0; i < bucket.length; i++) {
          const w = bucket[i];
          if (w.priority < bestPriority) break;
          const b = w.bounds;
          if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
          const y = w.sampleY(x, z);
          if (y === null) continue;
          if (bestY === null || w.priority > bestPriority || y > bestY) {
            bestY = y;
            bestPriority = w.priority;
            bestSurface = w;
          }
        }
      }

      if (bestY !== null && bestSurface) {
        return {
          y: bestY,
          source: "walkable",
          surfaceId: bestSurface.id,
          surfaceKind: bestSurface.kind,
        };
      }
    }

    const res = terrainSampler.sampleAt(x, z);
    if (res.valid) {
      return { y: res.elevationY, source: "terrain", surfaceId: res.chunkId };
    }
    return { y: bundle.getTerrainY(x, z), source: "fallback" };
  };

  const isPositionBlocked = (
    x: number,
    z: number,
    footY: number,
    radiusM = 0.42,
  ): { blocked: boolean; hitId?: string } => {
    if (!isInsideBoundary(x, z)) {
      return { blocked: true, hitId: "BOUNDARY_REDLINE" };
    }
    gatherCandidates(x, z, radiusM);
    const rSq = radiusM * radiusM;
    for (let i = 0; i < candidateIdx.length; i++) {
      const c = colliders[candidateIdx[i]];
      if (footY + 1.55 < c.minY || footY > c.maxY - 0.1) continue;
      const cx = x < c.minX ? c.minX : x > c.maxX ? c.maxX : x;
      const cz = z < c.minZ ? c.minZ : z > c.maxZ ? c.maxZ : z;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < rSq) {
        return { blocked: true, hitId: c.id };
      }
    }
    return { blocked: false };
  };

  const pushOutOnce = (
    rx: number,
    rz: number,
    footY: number,
    radiusM: number,
  ): { x: number; z: number; blocked: boolean; hitId?: string } => {
    let blocked = false;
    let hitId: string | undefined;
    const rSq = radiusM * radiusM;
    gatherCandidates(rx, rz, radiusM + 0.55);
    if (candidateIdx.length === 0) {
      return { x: rx, z: rz, blocked: false };
    }
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (let i = 0; i < candidateIdx.length; i++) {
        const c = colliders[candidateIdx[i]];
        if (footY + 1.55 < c.minY || footY > c.maxY - 0.1) continue;
        const cx = rx < c.minX ? c.minX : rx > c.maxX ? c.maxX : rx;
        const cz = rz < c.minZ ? c.minZ : rz > c.maxZ ? c.maxZ : rz;
        const dx = rx - cx;
        const dz = rz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < rSq) {
          blocked = true;
          hitId = c.id;
          moved = true;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radiusM - dist + 1e-4;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            const toLeft = rx - c.minX;
            const toRight = c.maxX - rx;
            const toTop = rz - c.minZ;
            const toBot = c.maxZ - rz;
            const m = Math.min(toLeft, toRight, toTop, toBot);
            if (m === toLeft) rx = c.minX - radiusM - 1e-4;
            else if (m === toRight) rx = c.maxX + radiusM + 1e-4;
            else if (m === toTop) rz = c.minZ - radiusM - 1e-4;
            else rz = c.maxZ + radiusM + 1e-4;
          }
        }
      }
      if (!moved) break;
    }
    return { x: rx, z: rz, blocked, hitId };
  };

  const resolveCollision = (
    nextX: number,
    nextZ: number,
    footY: number,
    radiusM = 0.42,
    startX?: number,
    startZ?: number,
  ): { x: number; z: number; blocked: boolean; hitId?: string } => {
    // Swept sub-stepping (every 0.14m) prevents high-speed tunneling through thin walls or closed doors
    if (startX !== undefined && startZ !== undefined) {
      const totalDist = Math.hypot(nextX - startX, nextZ - startZ);
      const steps = Math.max(1, Math.ceil(totalDist / 0.14));
      const stepX = (nextX - startX) / steps;
      const stepZ = (nextZ - startZ) / steps;
      let curX = startX;
      let curZ = startZ;
      let anyBlocked = false;
      let lastHit: string | undefined;
      const maxPushStep = totalDist / steps + 0.08;
      for (let i = 1; i <= steps; i++) {
        const tx = curX + stepX;
        const tz = curZ + stepZ;
        if (!isInsideBoundary(tx, tz)) {
          anyBlocked = true;
          lastHit = "BOUNDARY_REDLINE";
          break;
        }
        const pushed = pushOutOnce(tx, tz, footY, radiusM);
        if (pushed.blocked) {
          if (!isInsideBoundary(pushed.x, pushed.z)) {
            anyBlocked = true;
            lastHit = "BOUNDARY_REDLINE";
            break;
          }
          anyBlocked = true;
          lastHit = pushed.hitId;
          // Reject any sub-step push that flips across the obstacle center (anti-tunneling)
          if (Math.hypot(pushed.x - curX, pushed.z - curZ) > maxPushStep) {
            break;
          }
        }
        curX = pushed.x;
        curZ = pushed.z;
      }
      return { x: curX, z: curZ, blocked: anyBlocked, hitId: lastHit };
    }

    const direct = isPositionBlocked(nextX, nextZ, footY, radiusM);
    if (!direct.blocked) {
      return { x: nextX, z: nextZ, blocked: false };
    }
    const pushed = pushOutOnce(nextX, nextZ, footY, radiusM);
    if (!isInsideBoundary(pushed.x, pushed.z)) {
      return { x: nextX, z: nextZ, blocked: true, hitId: "BOUNDARY_REDLINE" };
    }
    return { x: pushed.x, z: pushed.z, blocked: true, hitId: pushed.hitId ?? direct.hitId };
  };

  // Build undirected 60-road navigation graph (strictly excluding deprecated VR18-LINK)
  const adjacency = new Map<string, V92NavEdge[]>();
  const nodePos = new Map<string, [number, number, number]>();
  const activeNavRoadIds: string[] = [];
  const excludedNavRoadIds: string[] = [];

  const ensureNode = (id: string, pos: [number, number, number]) => {
    if (!adjacency.has(id)) adjacency.set(id, []);
    if (!nodePos.has(id)) nodePos.set(id, pos);
  };

  const addUndirectedEdge = (
    aId: string,
    bId: string,
    roadId: string,
    pts: [number, number, number][],
  ) => {
    if (pts.length < 2) return;
    ensureNode(aId, pts[0]);
    ensureNode(bId, pts[pts.length - 1]);
    const cost = polylineLength(pts);
    adjacency.get(aId)!.push({ roadId, toNodeId: bId, costM: cost, waypoints: pts });
    adjacency
      .get(bId)!
      .push({ roadId, toNodeId: aId, costM: cost, waypoints: [...pts].reverse() });
  };

  for (const r of bundle.allRoads) {
    if (r.status === "DEPRECATED_MERGED_TO_BYPASS" || r.includeInNavGraph === false) {
      excludedNavRoadIds.push(r.id);
      continue;
    }
    activeNavRoadIds.push(r.id);
    addUndirectedEdge(r.startNodeId, r.endNodeId, r.id, r.waypoints);

    // Wire errata junction nodes explicitly so VR02-REST and VR18-POND route through VR17E
    if (r.junctionNodes) {
      for (const jn of r.junctionNodes) {
        ensureNode(jn.nodeId, jn.pos);
        // Connect junction node to road's start/end nodes
        addUndirectedEdge(jn.nodeId, r.startNodeId, r.id, [jn.pos, r.waypoints[0]]);
        addUndirectedEdge(jn.nodeId, r.endNodeId, r.id, [
          jn.pos,
          r.waypoints[r.waypoints.length - 1],
        ]);
      }
    }
  }

  // Ensure VR17E×VR18-POND intersection is traversable in both directions (V9.5 coords)
  if (nodePos.has("N-VR17E-POND-CROSS")) {
    const pCross = nodePos.get("N-VR17E-POND-CROSS")!;
    if (nodePos.has("N-TRIPLE-E")) {
      addUndirectedEdge("N-TRIPLE-E", "N-VR17E-POND-CROSS", "VR18-POND", [
        nodePos.get("N-TRIPLE-E")!,
        [64.0, 0, -36.5],
        pCross,
      ]);
    }
    if (nodePos.has("N-LOTUS-NW")) {
      addUndirectedEdge("N-VR17E-POND-CROSS", "N-LOTUS-NW", "VR18-POND", [
        pCross,
        [184.0, 0, -36.5],
        [184.0, 0, -52],
        nodePos.get("N-LOTUS-NW")!,
      ]);
    }
  }

  const findRoute = (fromNodeId: string, toNodeId: string) => {
    if (!adjacency.has(fromNodeId) || !adjacency.has(toNodeId)) {
      return { found: false, roadIds: [], points: [], totalLengthM: 0 };
    }
    if (fromNodeId === toNodeId) {
      return {
        found: true,
        roadIds: [],
        points: [nodePos.get(fromNodeId)!],
        totalLengthM: 0,
      };
    }
    // Simple Dijkstra
    const dist = new Map<string, number>();
    const prev = new Map<string, { node: string; edge: V92NavEdge }>();
    const visited = new Set<string>();
    dist.set(fromNodeId, 0);

    while (true) {
      let cur: string | null = null;
      let curD = Infinity;
      for (const [nid, d] of dist) {
        if (!visited.has(nid) && d < curD) {
          cur = nid;
          curD = d;
        }
      }
      if (!cur || cur === toNodeId) break;
      visited.add(cur);

      for (const e of adjacency.get(cur) ?? []) {
        const nd = curD + e.costM;
        if (nd < (dist.get(e.toNodeId) ?? Infinity)) {
          dist.set(e.toNodeId, nd);
          prev.set(e.toNodeId, { node: cur, edge: e });
        }
      }
    }

    if (!prev.has(toNodeId)) {
      return { found: false, roadIds: [], points: [], totalLengthM: 0 };
    }
    const edges: V92NavEdge[] = [];
    let step = toNodeId;
    while (step !== fromNodeId) {
      const p = prev.get(step)!;
      edges.push(p.edge);
      step = p.node;
    }
    edges.reverse();
    const roadIds = [...new Set(edges.map((e) => e.roadId))];
    const points: [number, number, number][] = [];
    for (const e of edges) {
      for (let i = 0; i < e.waypoints.length; i++) {
        const pt = e.waypoints[i];
        const last = points[points.length - 1];
        if (!last || Math.hypot(pt[0] - last[0], pt[2] - last[2]) > 0.05) {
          points.push(pt);
        }
      }
    }
    return {
      found: true,
      roadIds,
      points,
      totalLengthM: dist.get(toNodeId) ?? 0,
    };
  };

  const nearestNodeId = (x: number, z: number): string => {
    let best = "";
    let bestD = Infinity;
    for (const [id, p] of nodePos) {
      const d = Math.hypot(x - p[0], z - p[2]);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  };

  return {
    sampleGround,
    resolveCollision,
    isPositionBlocked,
    findRoute,
    nearestNodeId,
    activeNavRoadIds,
    excludedNavRoadIds,
    navNodeCount: adjacency.size,
  };
}
