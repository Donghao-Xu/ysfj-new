import * as THREE from "three";
import type {
  BuildingAssetBounds,
  BuildingSlotTransform,
} from "@/aiTempleLab/aiTempleBuildingSlotManager";
import type { AiTempleBuildingSlotId } from "@/aiTempleLab/aiTempleSpatialConfig";
import type {
  BoxCollisionProxy,
  CollisionProxy,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";

export type ExternalSlotInteriorStatus =
  | "baseline-sanctuary"
  | "open-interior"
  | "open-pass-through"
  | "closed-exterior"
  | "unloaded";

export type ExternalSlotAdaptationReport = {
  slotId: AiTempleBuildingSlotId;
  interiorStatus: ExternalSlotInteriorStatus;
  hasStairs: boolean;
  stairMinY: number | null;
  stairMaxY: number | null;
  detectedFloorY: number | null;
  doorwayDetected: boolean;
  doorwayWidthMeters: number | null;
  walkableProxyTriangles: number;
  generatedColliderCount: number;
  suppressedColliderIds: string[];
  suppressedOriginalSanctuary: boolean;
  summary: string;
  warnings: string[];
};

export type AdaptedSlotResult = {
  walkableMesh: THREE.Mesh | null;
  dynamicProxies: CollisionProxy[];
  suppressedProxyIds: string[];
  dynamicWalkableRegions: WalkableAreaRegion[];
  report: ExternalSlotAdaptationReport;
  dispose: () => void;
};

export const MAIN_HALL_STATIC_PROXY_IDS: readonly string[] = [
  "ai-main-hall-wall-west",
  "ai-main-hall-wall-east",
  "ai-main-hall-front-wing-west",
  "ai-main-hall-front-wing-east",
  "ai-main-hall-back-wall",
  "ai-main-hall-buddha-throne",
  "ai-main-hall-altar-table",
  "ai-main-hall-lamp-stand-west",
  "ai-main-hall-lamp-stand-east",
  "ai-mainhall-west-scripture-stand",
  "ai-mainhall-east-scripture-stand",
  "ai-main-hall-porch-col--6.3",
  "ai-main-hall-porch-col--2.5",
  "ai-main-hall-porch-col-2.5",
  "ai-main-hall-porch-col-6.3",
];

export const MAIN_TERRACE_FRONT_RAIL_IDS: readonly string[] = [
  "ai-terrace-cheek-west",
  "ai-terrace-cheek-east",
  "ai-terrace-rail-front-west",
  "ai-terrace-rail-front-east",
  "ai-terrace-rail-side-west",
  "ai-terrace-rail-side-east",
];

export const SHANMEN_STATIC_PROXY_IDS: readonly string[] = [
  "ai-shanmen-wing-west",
  "ai-shanmen-wing-east",
];

export const GUANYIN_HALL_STATIC_PROXY_IDS: readonly string[] = [
  "v73-guanyin-wall-left",
  "v73-guanyin-wall-right",
  "v73-guanyin-front-wing-left",
  "v73-guanyin-front-wing-right",
  "v73-guanyin-back-wall",
  "v73-guanyin-statue-throne",
  "v73-guanyin-altar-table",
  "v73-guanyin-porch-col--4.9",
  "v73-guanyin-porch-col--2.1",
  "v73-guanyin-porch-col-2.1",
  "v73-guanyin-porch-col-4.9",
  "v73-guanyin-front-col--2.1",
  "v73-guanyin-front-col-2.1",
  "v73-guanyin-jinzhu-col--2.1",
  "v73-guanyin-jinzhu-col-2.1",
];

function pointToSegmentDistSq2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq <= 1e-12) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function pointToTriangleDistSq2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
): number {
  const s1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
  const s2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
  const s3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
  const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  if (!(hasNeg && hasPos)) return 0;

  const d1 = pointToSegmentDistSq2D(px, pz, ax, az, bx, bz);
  const d2 = pointToSegmentDistSq2D(px, pz, bx, bz, cx, cz);
  const d3 = pointToSegmentDistSq2D(px, pz, cx, cz, ax, az);
  return Math.min(d1, d2, d3);
}

function addFloorLayer(layers: number[], y: number) {
  for (let i = 0; i < layers.length; i++) {
    if (Math.abs(layers[i] - y) <= 0.2) {
      if (y > layers[i]) layers[i] = y;
      return;
    }
  }
  if (layers.length < 6) {
    layers.push(y);
  }
}

function isDoubleSidedMesh(mesh: THREE.Mesh): boolean {
  const mats = Array.isArray(mesh.material)
    ? mesh.material
    : mesh.material
      ? [mesh.material]
      : [];
  for (const m of mats) {
    if (m && m.side === THREE.DoubleSide) return true;
  }
  return false;
}

function forEachMeshTriangleWorld(
  mesh: THREE.Mesh,
  fn: (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ) => void,
) {
  const geo = mesh.geometry;
  if (!geo) return;
  const pos = geo.attributes.position;
  if (!pos) return;
  const index = geo.index;
  const inst = mesh as THREE.InstancedMesh;
  const count = inst.isInstancedMesh ? inst.count : 1;

  const mWorld = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();

  for (let instIdx = 0; instIdx < count; instIdx++) {
    if (inst.isInstancedMesh) {
      inst.getMatrixAt(instIdx, instMat);
      mWorld.multiplyMatrices(mesh.matrixWorld, instMat);
    } else {
      mWorld.copy(mesh.matrixWorld);
    }

    const e = mWorld.elements;
    const flipped = mWorld.determinant() < 0;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    const stride = triCount > 360000 ? Math.ceil(triCount / 360000) : 1;

    for (let t = 0; t < triCount; t += stride) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + (flipped ? 2 : 1)) : t * 3 + (flipped ? 2 : 1);
      const i2 = index ? index.getX(t * 3 + (flipped ? 1 : 2)) : t * 3 + (flipped ? 1 : 2);

      const x0 = pos.getX(i0);
      const y0 = pos.getY(i0);
      const z0 = pos.getZ(i0);
      const ax = e[0] * x0 + e[4] * y0 + e[8] * z0 + e[12];
      const ay = e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13];
      const az = e[2] * x0 + e[6] * y0 + e[10] * z0 + e[14];

      const x1 = pos.getX(i1);
      const y1 = pos.getY(i1);
      const z1 = pos.getZ(i1);
      const bx = e[0] * x1 + e[4] * y1 + e[8] * z1 + e[12];
      const by = e[1] * x1 + e[5] * y1 + e[9] * z1 + e[13];
      const bz = e[2] * x1 + e[6] * y1 + e[10] * z1 + e[14];

      const x2 = pos.getX(i2);
      const y2 = pos.getY(i2);
      const z2 = pos.getZ(i2);
      const cx = e[0] * x2 + e[4] * y2 + e[8] * z2 + e[12];
      const cy = e[1] * x2 + e[5] * y2 + e[9] * z2 + e[13];
      const cz = e[2] * x2 + e[6] * y2 + e[10] * z2 + e[14];

      fn(ax, ay, az, bx, by, bz, cx, cy, cz);
    }
  }
}

function boxesOverlapXZ(
  ax: number,
  az: number,
  aw: number,
  ad: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  return (
    ax + aw * 0.5 >= minX &&
    ax - aw * 0.5 <= maxX &&
    az + ad * 0.5 >= minZ &&
    az - ad * 0.5 <= maxZ
  );
}

/**
 * 为已挂载的外部 GLB 建筑自动分析几何拓扑与楼梯/门洞/内殿结构：
 * 1. 自动识别与连接外部模型楼梯与台基，构建平滑可通行斜面网格代理（支持高台阶与连续上下）
 * 2. 自动识别开放室内（open-interior）、穿堂通道（open-pass-through）或闭合外观体（closed-exterior）
 * 3. 动态屏蔽原插槽旧建筑与原大殿内坛碰撞代理，并生成贴合外部模型实际门洞/墙体/柱列的方向包围盒代理
 */
export function adaptExternalBuildingSlot({
  slotId,
  modelRoot,
  wrapperGroup,
  anchorPosition,
  anchorRotationYDeg,
  transform,
  worldBounds,
  allSceneProxies,
  hideOriginalSanctuary = true,
}: {
  slotId: AiTempleBuildingSlotId;
  modelRoot: THREE.Object3D;
  wrapperGroup: THREE.Group;
  anchorPosition: [number, number, number];
  anchorRotationYDeg: number;
  transform: BuildingSlotTransform;
  worldBounds: BuildingAssetBounds;
  allSceneProxies: readonly CollisionProxy[];
  hideOriginalSanctuary?: boolean;
}): AdaptedSlotResult {
  wrapperGroup.updateMatrixWorld(true);
  modelRoot.updateMatrixWorld(true);

  const wx = wrapperGroup.position.x;
  const wz = wrapperGroup.position.z;
  const totalYawDeg = anchorRotationYDeg + transform.rotationYDeg;
  const yawRad = THREE.MathUtils.degToRad(totalYawDeg);
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);

  const worldToSlotX = (x: number, z: number) => (x - wx) * cos - (z - wz) * sin;
  const worldToSlotZ = (x: number, z: number) => (x - wx) * sin + (z - wz) * cos;
  const slotToWorldX = (lx: number, lz: number) => wx + lx * cos + lz * sin;
  const slotToWorldZ = (lx: number, lz: number) => wz - lx * sin + lz * cos;

  const meshes: THREE.Mesh[] = [];
  let minLX = Infinity;
  let maxLX = -Infinity;
  let minLZ = Infinity;
  let maxLZ = -Infinity;
  let minWorldX = Infinity;
  let maxWorldX = -Infinity;
  let minWorldZ = Infinity;
  let maxWorldZ = -Infinity;

  modelRoot.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position) return;
    meshes.push(m);
  });

  for (const m of meshes) {
    forEachMeshTriangleWorld(m, (ax, _ay, az, bx, _by, bz, cx, _cy, cz) => {
      const lax = worldToSlotX(ax, az);
      const laz = worldToSlotZ(ax, az);
      const lbx = worldToSlotX(bx, bz);
      const lbz = worldToSlotZ(bx, bz);
      const lcx = worldToSlotX(cx, cz);
      const lcz = worldToSlotZ(cx, cz);

      if (lax < minLX) minLX = lax;
      if (lax > maxLX) maxLX = lax;
      if (lbx < minLX) minLX = lbx;
      if (lbx > maxLX) maxLX = lbx;
      if (lcx < minLX) minLX = lcx;
      if (lcx > maxLX) maxLX = lcx;

      if (laz < minLZ) minLZ = laz;
      if (laz > maxLZ) maxLZ = laz;
      if (lbz < minLZ) minLZ = lbz;
      if (lbz > maxLZ) maxLZ = lbz;
      if (lcz < minLZ) minLZ = lcz;
      if (lcz > maxLZ) maxLZ = lcz;

      if (ax < minWorldX) minWorldX = ax;
      if (ax > maxWorldX) maxWorldX = ax;
      if (bx < minWorldX) minWorldX = bx;
      if (bx > maxWorldX) maxWorldX = bx;
      if (cx < minWorldX) minWorldX = cx;
      if (cx > maxWorldX) maxWorldX = cx;

      if (az < minWorldZ) minWorldZ = az;
      if (az > maxWorldZ) maxWorldZ = az;
      if (bz < minWorldZ) minWorldZ = bz;
      if (bz > maxWorldZ) maxWorldZ = bz;
      if (cz < minWorldZ) minWorldZ = cz;
      if (cz > maxWorldZ) maxWorldZ = cz;
    });
  }

  const suppressedProxyIds: string[] = [];
  if (slotId === "main-hall") {
    suppressedProxyIds.push(...MAIN_HALL_STATIC_PROXY_IDS);
    if (Number.isFinite(minWorldX) && Number.isFinite(maxWorldZ)) {
      for (const p of allSceneProxies) {
        if (
          p.kind === "box" &&
          MAIN_TERRACE_FRONT_RAIL_IDS.includes(p.id) &&
          boxesOverlapXZ(
            p.center[0],
            p.center[2],
            p.size[0],
            p.size[2],
            minWorldX - 0.4,
            maxWorldX + 0.4,
            minWorldZ - 0.3,
            maxWorldZ + 0.45,
          )
        ) {
          suppressedProxyIds.push(p.id);
        }
      }
    }
  } else if (slotId === "shanmen-gate") {
    suppressedProxyIds.push(...SHANMEN_STATIC_PROXY_IDS);
  } else if (slotId === "guanyin-hall") {
    suppressedProxyIds.push(...GUANYIN_HALL_STATIC_PROXY_IDS);
  }

  if (
    meshes.length === 0 ||
    !Number.isFinite(minLX) ||
    !Number.isFinite(minLZ)
  ) {
    return {
      walkableMesh: null,
      dynamicProxies: [],
      suppressedProxyIds,
      dynamicWalkableRegions: [],
      report: {
        slotId,
        interiorStatus: "closed-exterior",
        hasStairs: false,
        stairMinY: null,
        stairMaxY: null,
        detectedFloorY: null,
        doorwayDetected: false,
        doorwayWidthMeters: null,
        walkableProxyTriangles: 0,
        generatedColliderCount: 0,
        suppressedColliderIds: suppressedProxyIds,
        suppressedOriginalSanctuary: slotId === "main-hall" && hideOriginalSanctuary,
        summary: "未检测到可用几何网格，已屏蔽旧版内构代理。",
        warnings: ["外部模型未包含有效三角形网格，无法提取楼梯与门洞结构。"],
      },
      dispose: () => {},
    };
  }

  const pad = 0.72;
  const gMinX = minLX - pad;
  const gMaxX = maxLX + pad;
  const gMinZ = minLZ - pad;
  const gMaxZ = maxLZ + pad;
  const rawSpanX = Math.max(0.5, maxLX - minLX);
  const rawSpanZ = Math.max(0.5, maxLZ - minLZ);
  const gridSpanX = gMaxX - gMinX;
  const gridSpanZ = gMaxZ - gMinZ;

  const cellSize = Math.max(0.18, Math.sqrt((gridSpanX * gridSpanZ) / 8500));
  const nx = Math.max(6, Math.ceil(gridSpanX / cellSize));
  const nz = Math.max(6, Math.ceil(gridSpanZ / cellSize));
  const totalCells = nx * nz;

  const cellLayers: Array<number[] | null> = new Array(totalCells).fill(null);
  const ceilDownHeights: Array<number[] | null> = new Array(totalCells).fill(null);
  const hasGeoInCell = new Uint8Array(totalCells);
  const hasRoofAbove = new Uint8Array(totalCells);

  const approachY = anchorPosition[1];
  const maxFloorCutoffY = Math.min(
    worldBounds.minY + 3.2,
    Math.max(worldBounds.minY + 1.35, worldBounds.minY + worldBounds.height * 0.48),
  );

  // Pass 1: Rasterize upward floor candidates, ceilings, and footprint presence
  for (const m of meshes) {
    const doubleSided = isDoubleSidedMesh(m);
    let upCount = 0;
    const downFloorCandidates: Array<[number, number]> = [];

    forEachMeshTriangleWorld(m, (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      const lax = worldToSlotX(ax, az);
      const laz = worldToSlotZ(ax, az);
      const lbx = worldToSlotX(bx, bz);
      const lbz = worldToSlotZ(bx, bz);
      const lcx = worldToSlotX(cx, cz);
      const lcz = worldToSlotZ(cx, cz);

      const abx = lbx - lax;
      const aby = by - ay;
      const abz = lbz - laz;
      const acx = lcx - lax;
      const acy = cy - ay;
      const acz = lcz - laz;

      const nxVec = aby * acz - abz * acy;
      const nyVec = abz * acx - abx * acz;
      const nzVec = abx * acy - aby * acx;
      const nLen = Math.hypot(nxVec, nyVec, nzVec);
      if (nLen < 1e-8) return;
      const ny = nyVec / nLen;

      const tMinX = Math.min(lax, lbx, lcx);
      const tMaxX = Math.max(lax, lbx, lcx);
      const tMinZ = Math.min(laz, lbz, lcz);
      const tMaxZ = Math.max(laz, lbz, lcz);
      const tMaxY = Math.max(ay, by, cy);

      const ix0 = Math.max(0, Math.floor((tMinX - gMinX - 0.04) / cellSize));
      const ix1 = Math.min(nx - 1, Math.floor((tMaxX - gMinX + 0.04) / cellSize));
      const iz0 = Math.max(0, Math.floor((tMinZ - gMinZ - 0.04) / cellSize));
      const iz1 = Math.min(nz - 1, Math.floor((tMaxZ - gMinZ + 0.04) / cellSize));

      const det2D = (lbx - lax) * (lcz - laz) - (lcx - lax) * (lbz - laz);
      const isUpFloor = ny >= 0.46;
      const isDownCeil = ny <= -0.5;
      const edgeMargin = cellSize * 0.35;

      if (isUpFloor) upCount += 1;

      for (let iz = iz0; iz <= iz1; iz++) {
        const czPos = gMinZ + (iz + 0.5) * cellSize;
        for (let ix = ix0; ix <= ix1; ix++) {
          const cxPos = gMinX + (ix + 0.5) * cellSize;
          const idx = iz * nx + ix;

          if (
            pointToTriangleDistSq2D(
              cxPos,
              czPos,
              lax,
              laz,
              lbx,
              lbz,
              lcx,
              lcz,
            ) <= edgeMargin * edgeMargin
          ) {
            hasGeoInCell[idx] = 1;
            if (tMaxY >= approachY + 1.65) {
              hasRoofAbove[idx] = 1;
            }

            if (isUpFloor || (doubleSided && isDownCeil)) {
              let interpY = (ay + by + cy) / 3;
              if (Math.abs(det2D) > 1e-7) {
                const w0 =
                  ((lbx - cxPos) * (lcz - czPos) - (lcx - cxPos) * (lbz - czPos)) /
                  det2D;
                const w1 =
                  ((lcx - cxPos) * (laz - czPos) - (lax - cxPos) * (lcz - czPos)) /
                  det2D;
                const w2 = 1 - w0 - w1;
                const cw0 = Math.max(0, Math.min(1, w0));
                const cw1 = Math.max(0, Math.min(1, w1));
                const cw2 = Math.max(0, Math.min(1, w2));
                const sum = cw0 + cw1 + cw2 || 1;
                interpY = (ay * cw0 + by * cw1 + cy * cw2) / sum;
              }

              if (interpY <= maxFloorCutoffY && interpY >= Math.min(approachY, worldBounds.minY) - 0.15) {
                if (isUpFloor) {
                  let list = cellLayers[idx];
                  if (!list) {
                    list = [];
                    cellLayers[idx] = list;
                  }
                  addFloorLayer(list, interpY);
                } else {
                  downFloorCandidates.push([idx, interpY]);
                }
              }
            }

            if (isDownCeil && !doubleSided) {
              let list = ceilDownHeights[idx];
              if (!list) {
                list = [];
                ceilDownHeights[idx] = list;
              }
              addFloorLayer(list, (ay + by + cy) / 3);
            }
          }
        }
      }
    });

    if (upCount === 0 && doubleSided && downFloorCandidates.length > 0) {
      for (const [idx, yVal] of downFloorCandidates) {
        let list = cellLayers[idx];
        if (!list) {
          list = [];
          cellLayers[idx] = list;
        }
        addFloorLayer(list, yVal);
      }
    }
  }

  // Filter out floor layers blocked by low downward ceiling (< 1.15m clearance)
  const validLayers: Array<number[] | null> = new Array(totalCells).fill(null);
  for (let i = 0; i < totalCells; i++) {
    const layers = cellLayers[i];
    if (!layers) continue;
    const ceils = ceilDownHeights[i];
    const kept: number[] = [];
    for (const fy of layers) {
      let lowCeil = false;
      if (ceils) {
        for (const cy of ceils) {
          if (cy > fy + 0.06 && cy < fy + 1.15) {
            lowCeil = true;
            break;
          }
        }
      }
      if (!lowCeil) kept.push(fy);
    }
    if (kept.length > 0) {
      kept.sort((a, b) => a - b);
      validLayers[i] = kept;
    }
  }

  // Pass 2: Flood-fill reachable floor & stair surfaces starting from perimeter ground ring
  const reachableY = new Float64Array(totalCells);
  reachableY.fill(Number.NaN);
  const bridgedCell = new Uint8Array(totalCells);

  const isExteriorCell = (ix: number, iz: number) => {
    const cxPos = gMinX + (ix + 0.5) * cellSize;
    const czPos = gMinZ + (iz + 0.5) * cellSize;
    return (
      cxPos < minLX - 0.04 ||
      cxPos > maxLX + 0.04 ||
      czPos < minLZ - 0.04 ||
      czPos > maxLZ + 0.04
    );
  };

  const bfsQueue: number[] = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (isExteriorCell(ix, iz)) {
        const layers = validLayers[idx];
        let seedVal = approachY;
        if (layers) {
          for (const ly of layers) {
            if (Math.abs(ly - approachY) <= 0.35 && ly > seedVal) {
              seedVal = ly;
            }
          }
        }
        reachableY[idx] = seedVal;
        bfsQueue.push(idx);
      }
    }
  }

  const dirs8: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  let head = 0;
  while (head < bfsQueue.length) {
    const curIdx = bfsQueue[head++];
    const curY = reachableY[curIdx];
    const ix = curIdx % nx;
    const iz = Math.floor(curIdx / nx);

    for (const [dx, dz] of dirs8) {
      const nxIdxX = ix + dx;
      const nxIdxZ = iz + dz;
      if (nxIdxX < 0 || nxIdxX >= nx || nxIdxZ < 0 || nxIdxZ >= nz) continue;
      const nIdx = nxIdxZ * nx + nxIdxX;
      if (Number.isFinite(reachableY[nIdx])) continue;

      const layers = validLayers[nIdx];
      if (layers) {
        let bestNext = Number.NaN;
        let bestDiff = Infinity;
        for (const cand of layers) {
          const rise = cand - curY;
          if (rise <= 0.54 && -rise <= 0.68) {
            const d = Math.abs(rise);
            if (d < bestDiff) {
              bestDiff = d;
              bestNext = cand;
            }
          }
        }
        if (Number.isFinite(bestNext)) {
          reachableY[nIdx] = bestNext;
          bfsQueue.push(nIdx);
        }
      } else if (Math.abs(dx) + Math.abs(dz) === 1) {
        // Bridge 1-cell gap between open-riser stair treads or narrow seams
        const farX = nxIdxX + dx;
        const farZ = nxIdxZ + dz;
        if (farX < 0 || farX >= nx || farZ < 0 || farZ >= nz) continue;
        const farIdx = farZ * nx + farX;
        const farLayers = validLayers[farIdx];
        if (farLayers) {
          for (const farY of farLayers) {
            const rise = farY - curY;
            if (rise <= 0.56 && -rise <= 0.68) {
              reachableY[nIdx] = (curY + farY) * 0.5;
              bridgedCell[nIdx] = 1;
              bfsQueue.push(nIdx);
              if (!Number.isFinite(reachableY[farIdx])) {
                reachableY[farIdx] = farY;
                bfsQueue.push(farIdx);
              }
              break;
            }
          }
        }
      }
    }
  }

  // Pass 3: Wall & obstacle occupancy detection relative to each cell's reachable height
  const wallOccupied = new Uint8Array(totalCells);
  const wallDistThresholdSq = (cellSize * 0.45) * (cellSize * 0.45);

  for (const m of meshes) {
    forEachMeshTriangleWorld(m, (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      const lax = worldToSlotX(ax, az);
      const laz = worldToSlotZ(ax, az);
      const lbx = worldToSlotX(bx, bz);
      const lbz = worldToSlotZ(bx, bz);
      const lcx = worldToSlotX(cx, cz);
      const lcz = worldToSlotZ(cx, cz);

      const abx = lbx - lax;
      const aby = by - ay;
      const abz = lbz - laz;
      const acx = lcx - lax;
      const acy = cy - ay;
      const acz = lcz - laz;

      const nxVec = aby * acz - abz * acy;
      const nyVec = abz * acx - abx * acz;
      const nzVec = abx * acy - aby * acx;
      const nLen = Math.hypot(nxVec, nyVec, nzVec);
      if (nLen < 1e-8) return;
      const absNy = Math.abs(nyVec / nLen);
      if (absNy >= 0.78) return;

      const triMinY = Math.min(ay, by, cy);
      const triMaxY = Math.max(ay, by, cy);
      const tMinX = Math.min(lax, lbx, lcx);
      const tMaxX = Math.max(lax, lbx, lcx);
      const tMinZ = Math.min(laz, lbz, lcz);
      const tMaxZ = Math.max(laz, lbz, lcz);

      const ix0 = Math.max(0, Math.floor((tMinX - gMinX - cellSize * 0.45) / cellSize));
      const ix1 = Math.min(nx - 1, Math.floor((tMaxX - gMinX + cellSize * 0.45) / cellSize));
      const iz0 = Math.max(0, Math.floor((tMinZ - gMinZ - cellSize * 0.45) / cellSize));
      const iz1 = Math.min(nz - 1, Math.floor((tMaxZ - gMinZ + cellSize * 0.45) / cellSize));

      for (let iz = iz0; iz <= iz1; iz++) {
        const czPos = gMinZ + (iz + 0.5) * cellSize;
        for (let ix = ix0; ix <= ix1; ix++) {
          const idx = iz * nx + ix;
          if (wallOccupied[idx]) continue;
          const refY = Number.isFinite(reachableY[idx]) ? reachableY[idx] : approachY;
          if (triMaxY < refY + 0.5 || triMinY > refY + 1.56) continue;

          const cxPos = gMinX + (ix + 0.5) * cellSize;
          if (
            pointToTriangleDistSq2D(
              cxPos,
              czPos,
              lax,
              laz,
              lbx,
              lbz,
              lcx,
              lcz,
            ) <= wallDistThresholdSq
          ) {
            wallOccupied[idx] = 1;
          }
        }
      }
    });
  }

  // Pass 4: Navigability BFS from exterior South approach to detect doorway & open interior
  const navVisited = new Uint8Array(totalCells);
  const navQueue: number[] = [];

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (wallOccupied[idx]) continue;
      if (isExteriorCell(ix, iz)) {
        const czPos = gMinZ + (iz + 0.5) * cellSize;
        // Prefer starting from south front or flanking exterior approach
        if (czPos >= maxLZ - 0.02 || ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1) {
          navVisited[idx] = 1;
          navQueue.push(idx);
        }
      }
    }
  }

  const getNavElevation = (idx: number): number | null => {
    if (Number.isFinite(reachableY[idx])) return reachableY[idx];
    // Open ground-level hollow pavilion / gate resting directly on terrace/courtyard
    if (!wallOccupied[idx] && validLayers[idx] === null) return approachY;
    return null;
  };

  const dirs4: ReadonlyArray<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let navHead = 0;
  while (navHead < navQueue.length) {
    const curIdx = navQueue[navHead++];
    const curY = getNavElevation(curIdx);
    if (curY === null) continue;

    const ix = curIdx % nx;
    const iz = Math.floor(curIdx / nx);

    for (const [dx, dz] of dirs4) {
      const nix = ix + dx;
      const niz = iz + dz;
      if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
      const nIdx = niz * nx + nix;
      if (navVisited[nIdx] || wallOccupied[nIdx]) continue;
      const nextY = getNavElevation(nIdx);
      if (nextY === null) continue;
      if (nextY - curY <= 0.54 && curY - nextY <= 0.68) {
        navVisited[nIdx] = 1;
        navQueue.push(nIdx);
      }
    }
  }

  // Evaluate interior core reachability & doorway opening
  const coreMinX = minLX + rawSpanX * 0.2;
  const coreMaxX = maxLX - rawSpanX * 0.2;
  const coreMinZ = minLZ + rawSpanZ * 0.16;
  const coreMaxZ = maxLZ - rawSpanZ * 0.3;

  let coreReachedCells = 0;
  let coreCenterReached = false;
  let interiorFloorSum = 0;
  let interiorFloorCount = 0;
  let northThroughCells = 0;

  for (let iz = 0; iz < nz; iz++) {
    const czPos = gMinZ + (iz + 0.5) * cellSize;
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!navVisited[idx]) continue;
      const cxPos = gMinX + (ix + 0.5) * cellSize;
      if (
        cxPos >= coreMinX &&
        cxPos <= coreMaxX &&
        czPos >= coreMinZ &&
        czPos <= coreMaxZ
      ) {
        if (hasGeoInCell[idx] || hasRoofAbove[idx] || validLayers[idx] !== null) {
          coreReachedCells += 1;
          if (Math.abs(cxPos - (minLX + maxLX) * 0.5) <= rawSpanX * 0.18) {
            coreCenterReached = true;
          }
          if (Number.isFinite(reachableY[idx])) {
            interiorFloorSum += reachableY[idx];
            interiorFloorCount += 1;
          }
        }
      }

      if (
        cxPos >= minLX + rawSpanX * 0.15 &&
        cxPos <= maxLX - rawSpanX * 0.15 &&
        czPos <= minLZ + Math.min(0.45, rawSpanZ * 0.12) &&
        czPos >= minLZ - 0.15
      ) {
        northThroughCells += 1;
      }
    }
  }

  // Measure widest front doorway opening across central front facade Z band
  const doorwayBandZMin = maxLZ - rawSpanZ * 0.42;
  const doorwayBandZMax = maxLZ - rawSpanZ * 0.16;
  let bestOpeningCols = 0;
  for (let iz = 0; iz < nz; iz++) {
    const czPos = gMinZ + (iz + 0.5) * cellSize;
    if (czPos < doorwayBandZMin || czPos > doorwayBandZMax) continue;
    let run = 0;
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      const cxPos = gMinX + (ix + 0.5) * cellSize;
      if (cxPos < minLX + rawSpanX * 0.08 || cxPos > maxLX - rawSpanX * 0.08) {
        run = 0;
        continue;
      }
      if (navVisited[idx] && !wallOccupied[idx]) {
        run += 1;
        if (run > bestOpeningCols) bestOpeningCols = run;
      } else {
        run = 0;
      }
    }
  }

  const doorwayWidthMeters =
    bestOpeningCols > 0 ? Number((bestOpeningCols * cellSize).toFixed(2)) : null;
  const doorwayDetected =
    doorwayWidthMeters !== null && doorwayWidthMeters >= 0.64 && coreReachedCells >= 4;

  let interiorStatus: ExternalSlotInteriorStatus;
  if (slotId === "shanmen-gate" && northThroughCells >= 2 && coreReachedCells >= 3) {
    interiorStatus = "open-pass-through";
  } else if (coreReachedCells >= 6 && (coreCenterReached || doorwayDetected)) {
    interiorStatus = "open-interior";
  } else {
    interiorStatus = "closed-exterior";
  }

  // If closed-exterior, solidify unreached interior building footprint so walker cannot clip inside hollow shell
  const solidCoreOccupied = new Uint8Array(totalCells);
  if (interiorStatus === "closed-exterior") {
    for (let iz = 0; iz < nz; iz++) {
      const czPos = gMinZ + (iz + 0.5) * cellSize;
      if (czPos < minLZ + 0.12 || czPos > maxLZ - 0.12) continue;
      for (let ix = 0; ix < nx; ix++) {
        const cxPos = gMinX + (ix + 0.5) * cellSize;
        if (cxPos < minLX + 0.12 || cxPos > maxLX - 0.12) continue;
        const idx = iz * nx + ix;
        if (!navVisited[idx]) {
          solidCoreOccupied[idx] = 1;
          reachableY[idx] = Number.NaN;
        }
      }
    }
  }

  // Pass 5: Smooth continuous stair ramp + walkable surface proxy mesh
  const proxyMask = new Uint8Array(totalCells);
  let hasStairs = false;
  let stairMinY = Infinity;
  let stairMaxY = -Infinity;

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!Number.isFinite(reachableY[idx])) continue;
      const yVal = reachableY[idx];
      const insideRaw =
        !isExteriorCell(ix, iz) && (hasGeoInCell[idx] === 1 || bridgedCell[idx] === 1);
      const elevated = yVal > approachY + 0.018;

      if (elevated || (insideRaw && validLayers[idx] !== null)) {
        proxyMask[idx] = 1;
      }
    }
  }

  // Include 1-cell approach skirt touching any elevated proxy cell so stair entry transitions cleanly
  const initialMask = new Uint8Array(proxyMask);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!initialMask[idx]) continue;
      if (reachableY[idx] <= approachY + 0.018) continue;
      for (const [dx, dz] of dirs8) {
        const nix = ix + dx;
        const niz = iz + dz;
        if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
        const nIdx = niz * nx + nix;
        if (Number.isFinite(reachableY[nIdx])) {
          proxyMask[nIdx] = 1;
        }
      }
    }
  }

  // Identify stair transition cells (non-flat slope or stepped cells) and smooth them into ramps
  const isStairCell = new Uint8Array(totalCells);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!proxyMask[idx]) continue;
      const h = reachableY[idx];
      for (const [dx, dz] of dirs8) {
        const nix = ix + dx;
        const niz = iz + dz;
        if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
        const nIdx = niz * nx + nix;
        if (!proxyMask[nIdx]) continue;
        const diff = Math.abs(reachableY[nIdx] - h);
        if (diff > 0.032 && diff <= 0.58) {
          isStairCell[idx] = 1;
          hasStairs = true;
          if (h < stairMinY) stairMinY = h;
          if (h > stairMaxY) stairMaxY = h;
          if (reachableY[nIdx] < stairMinY) stairMinY = reachableY[nIdx];
          if (reachableY[nIdx] > stairMaxY) stairMaxY = reachableY[nIdx];
        }
      }
    }
  }

  const smoothedY = new Float64Array(reachableY);
  const nextSmoothed = new Float64Array(reachableY);
  // Expand smoothing zone by 1 neighbor along stair cells so bottom & top transitions bevel cleanly
  const smoothMask = new Uint8Array(isStairCell);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!isStairCell[idx]) continue;
      for (const [dx, dz] of dirs4) {
        const nix = ix + dx;
        const niz = iz + dz;
        if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
        const nIdx = niz * nx + nix;
        if (
          proxyMask[nIdx] &&
          Math.abs(reachableY[nIdx] - reachableY[idx]) <= 0.58 &&
          reachableY[nIdx] > approachY + 0.018
        ) {
          smoothMask[nIdx] = 1;
        }
      }
    }
  }

  for (let iter = 0; iter < 5; iter++) {
    nextSmoothed.set(smoothedY);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const idx = iz * nx + ix;
        if (!smoothMask[idx]) continue;
        const h = smoothedY[idx];
        let sum = h;
        let cnt = 1;
        for (const [dx, dz] of dirs4) {
          const nix = ix + dx;
          const niz = iz + dz;
          if (nix < 0 || nix >= nx || niz < 0 || niz >= nz) continue;
          const nIdx = niz * nx + nix;
          if (!proxyMask[nIdx]) continue;
          const nh = smoothedY[nIdx];
          if (Math.abs(nh - h) <= 0.58) {
            sum += nh;
            cnt += 1;
          }
        }
        nextSmoothed[idx] = sum / cnt;
      }
    }
    smoothedY.set(nextSmoothed);
  }

  // Build indexed BufferGeometry for walkable ramps & raised floors
  const positions: number[] = [];
  const indices: number[] = [];
  const vertIndexGrid = new Int32Array(totalCells);
  vertIndexGrid.fill(-1);

  for (let iz = 0; iz < nz; iz++) {
    const czPos = gMinZ + (iz + 0.5) * cellSize;
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      if (!proxyMask[idx] || !Number.isFinite(smoothedY[idx])) continue;
      const cxPos = gMinX + (ix + 0.5) * cellSize;
      vertIndexGrid[idx] = positions.length / 3;
      positions.push(cxPos, smoothedY[idx], czPos);
    }
  }

  const tryPushTri = (a: number, b: number, c: number, hA: number, hB: number, hC: number) => {
    const maxH = Math.max(hA, hB, hC);
    const minH = Math.min(hA, hB, hC);
    if (maxH - minH > 0.62) return;
    indices.push(a, b, c);
  };

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const i00 = iz * nx + ix;
      const i10 = iz * nx + (ix + 1);
      const i01 = (iz + 1) * nx + ix;
      const i11 = (iz + 1) * nx + (ix + 1);

      const v00 = vertIndexGrid[i00];
      const v10 = vertIndexGrid[i10];
      const v01 = vertIndexGrid[i01];
      const v11 = vertIndexGrid[i11];

      // Winding (CCW when viewed from +Y): (0,0) -> (0,1) -> (1,1) and (0,0) -> (1,1) -> (1,0)
      if (v00 >= 0 && v01 >= 0 && v11 >= 0) {
        tryPushTri(v00, v01, v11, smoothedY[i00], smoothedY[i01], smoothedY[i11]);
      }
      if (v00 >= 0 && v11 >= 0 && v10 >= 0) {
        tryPushTri(v00, v11, v10, smoothedY[i00], smoothedY[i11], smoothedY[i10]);
      }
      if (v00 < 0 && v10 >= 0 && v01 >= 0 && v11 >= 0) {
        tryPushTri(v10, v01, v11, smoothedY[i10], smoothedY[i01], smoothedY[i11]);
      }
      if (v11 < 0 && v00 >= 0 && v01 >= 0 && v10 >= 0) {
        tryPushTri(v00, v01, v10, smoothedY[i00], smoothedY[i01], smoothedY[i10]);
      }
    }
  }

  let walkableMesh: THREE.Mesh | null = null;
  let walkableProxyGeo: THREE.BufferGeometry | null = null;
  let walkableProxyMat: THREE.MeshBasicMaterial | null = null;
  const walkableProxyTriangles = Math.floor(indices.length / 3);

  if (walkableProxyTriangles > 0) {
    walkableProxyGeo = new THREE.BufferGeometry();
    walkableProxyGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    walkableProxyGeo.setIndex(indices);
    walkableProxyGeo.computeVertexNormals();
    walkableProxyMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.FrontSide,
    });
    walkableMesh = new THREE.Mesh(walkableProxyGeo, walkableProxyMat);
    walkableMesh.name = `外部建筑可走台阶与地面代理(${slotId})`;
    walkableMesh.visible = false;
    walkableMesh.userData.isWalkableProxy = true;
    walkableMesh.position.set(wx, 0, wz);
    walkableMesh.rotation.set(0, yawRad, 0);
    walkableMesh.updateMatrixWorld(true);
  }

  // Pass 6: Greedy 2D rectangle merging for dynamic wall / closed-shell BoxCollisionProxy[]
  const combinedBlocked = new Uint8Array(totalCells);
  for (let iz = 0; iz < nz; iz++) {
    const czPos = gMinZ + (iz + 0.5) * cellSize;
    for (let ix = 0; ix < nx; ix++) {
      const cxPos = gMinX + (ix + 0.5) * cellSize;
      if (
        cxPos < minLX - 0.1 ||
        cxPos > maxLX + 0.1 ||
        czPos < minLZ - 0.1 ||
        czPos > maxLZ + 0.1
      ) {
        continue;
      }
      const idx = iz * nx + ix;
      if (wallOccupied[idx] || solidCoreOccupied[idx]) {
        combinedBlocked[idx] = 1;
      }
    }
  }

  const visitedRect = new Uint8Array(totalCells);
  const dynamicProxies: CollisionProxy[] = [];
  let rectIdx = 0;

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const startIdx = iz * nx + ix;
      if (!combinedBlocked[startIdx] || visitedRect[startIdx]) continue;

      let wCells = 1;
      while (
        ix + wCells < nx &&
        combinedBlocked[iz * nx + ix + wCells] &&
        !visitedRect[iz * nx + ix + wCells] &&
        solidCoreOccupied[iz * nx + ix + wCells] === solidCoreOccupied[startIdx]
      ) {
        wCells += 1;
      }

      let hCells = 1;
      outer: while (iz + hCells < nz) {
        for (let dx = 0; dx < wCells; dx++) {
          const checkIdx = (iz + hCells) * nx + (ix + dx);
          if (
            !combinedBlocked[checkIdx] ||
            visitedRect[checkIdx] ||
            solidCoreOccupied[checkIdx] !== solidCoreOccupied[startIdx]
          ) {
            break outer;
          }
        }
        hCells += 1;
      }

      let rectMinRefY = Infinity;
      let rectMaxRefY = -Infinity;
      for (let dz = 0; dz < hCells; dz++) {
        for (let dx = 0; dx < wCells; dx++) {
          const cIdx = (iz + dz) * nx + (ix + dx);
          visitedRect[cIdx] = 1;
          const ry = Number.isFinite(reachableY[cIdx]) ? reachableY[cIdx] : approachY;
          if (ry < rectMinRefY) rectMinRefY = ry;
          if (ry > rectMaxRefY) rectMaxRefY = ry;
        }
      }

      const localCX = gMinX + (ix + wCells * 0.5) * cellSize;
      const localCZ = gMinZ + (iz + hCells * 0.5) * cellSize;
      const sizeX = Math.max(0.18, wCells * cellSize);
      const sizeZ = Math.max(0.18, hCells * cellSize);
      const boxMinY = (Number.isFinite(rectMinRefY) ? rectMinRefY : approachY) - 0.15;
      const boxMaxY = Math.max(
        (Number.isFinite(rectMaxRefY) ? rectMaxRefY : approachY) + 2.5,
        worldBounds.minY + Math.min(3.6, Math.max(2.6, worldBounds.height * 0.5)),
      );
      const sizeY = Math.max(1.8, boxMaxY - boxMinY);
      const isSolidCore = solidCoreOccupied[startIdx] === 1;

      const proxy: BoxCollisionProxy = {
        id: `ext-${slotId}-collider-${rectIdx++}`,
        label: isSolidCore
          ? "外部闭合建筑实体（无内部空间）"
          : slotId === "shanmen-gate"
            ? "外部山门墙柱边界"
            : slotId === "guanyin-hall"
              ? "外部观音殿墙体与构件"
              : "外部主殿墙体与构件",
        kind: "box",
        category: isSolidCore ? "hall-solid" : "building",
        center: [
          slotToWorldX(localCX, localCZ),
          boxMinY + sizeY * 0.5,
          slotToWorldZ(localCX, localCZ),
        ],
        size: [sizeX, sizeY, sizeZ],
        rotationYDeg: totalYawDeg,
        isTestProxy: true,
      };
      dynamicProxies.push(proxy);
    }
  }

  // Widen Shanmen walkable passage region dynamically if external gate spans wider than baseline
  const dynamicWalkableRegions: WalkableAreaRegion[] = [];
  if (
    slotId === "shanmen-gate" &&
    Number.isFinite(minWorldX) &&
    Number.isFinite(maxWorldX)
  ) {
    dynamicWalkableRegions.push({
      id: "ext-shanmen-dynamic-passage",
      label: "外部山门动态通道",
      kind: "gate-passage",
      shape: "rect",
      minX: Math.max(-12.2, minWorldX - 0.45),
      maxX: Math.min(12.2, maxWorldX + 0.45),
      minZ: 4.5,
      maxZ: 10.2,
    });
  }

  const detectedFloorY =
    interiorFloorCount > 0
      ? Number((interiorFloorSum / interiorFloorCount).toFixed(3))
      : hasStairs && Number.isFinite(stairMaxY)
        ? Number(stairMaxY.toFixed(3))
        : Number(approachY.toFixed(3));

  const warnings: string[] = [];
  if (interiorStatus === "closed-exterior") {
    warnings.push(
      "未检测到可步入的真实门洞与内部地面（已保留外部台阶/廊台可通行，并阻挡穿入闭合外壳）。",
    );
  }
  if (!hasStairs && worldBounds.minY < approachY - 0.1) {
    warnings.push("外部模型底部低于插槽基准地面，建议微调 Y 偏移或开启自动落地。");
  }

  const stairPart = hasStairs
    ? `检测到台阶（${stairMinY.toFixed(2)}m → ${stairMaxY.toFixed(2)}m），已生成连续斜坡通行代理`
    : "未检测到高差台阶，贴地直连通行";
  const interiorPart =
    interiorStatus === "open-interior"
      ? `检测到可进入内部空间${doorwayWidthMeters ? `（门洞净宽≈${doorwayWidthMeters}m）` : ""}，原殿内景已隐藏`
      : interiorStatus === "open-pass-through"
        ? `检测到可穿行门洞通道${doorwayWidthMeters ? `（净宽≈${doorwayWidthMeters}m）` : ""}`
        : "闭合外观模型（无内部空间），已隐藏原殿内景并阻止穿模";

  return {
    walkableMesh,
    dynamicProxies,
    suppressedProxyIds,
    dynamicWalkableRegions,
    report: {
      slotId,
      interiorStatus,
      hasStairs,
      stairMinY: hasStairs && Number.isFinite(stairMinY) ? Number(stairMinY.toFixed(3)) : null,
      stairMaxY: hasStairs && Number.isFinite(stairMaxY) ? Number(stairMaxY.toFixed(3)) : null,
      detectedFloorY,
      doorwayDetected,
      doorwayWidthMeters,
      walkableProxyTriangles,
      generatedColliderCount: dynamicProxies.length,
      suppressedColliderIds: suppressedProxyIds,
      suppressedOriginalSanctuary: slotId === "main-hall" && hideOriginalSanctuary,
      summary: `${stairPart}；${interiorPart}。`,
      warnings,
    },
    dispose: () => {
      walkableProxyGeo?.dispose();
      walkableProxyMat?.dispose();
    },
  };
}
