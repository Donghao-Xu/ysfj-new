import * as THREE from "three";
import {
  buildAllTreeLodGeometries,
  createV74FoliageTextureSet,
  createV74TreeLodSpecies,
  injectWindSwayOnBeforeCompile,
  type V74TreeInstanceSpec,
  type V74TreeLodSpeciesHandle,
  type V74TreeSeasonKind,
} from "@/v74Temple/v74TreePrototypes";
import {
  buildHeightfieldChunkFromSampler,
  MultiChunkGroundSampler,
} from "../terrain/MultiChunkGroundSampler";
import {
  getEntityWorldFootprint,
  isPointInPolygonXZ,
  type V92ConstructionBundle,
} from "../data/errataDataLoader";
import {
  V93_EAST_SHIFT_M,
  V93_EXTRA_PAGODAS,
  V93_SUMMIT_CENTER_X,
  V93_SUMMIT_CENTER_Z,
  V93_SUMMIT_CLEAR_RADIUS_M,
  V93_SUMMIT_TREELINE_MAX_Y,
  V93_VR17E_EAST_EDGE_X,
  getSmoothedVr21Points,
} from "../data/v93ExpandedMasterplan";
import type { V92BoundaryVertex } from "../types/v92Types";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox, V92WalkableSurface } from "./v92WorldTypes";

export interface V92TerrainBuildResult {
  group: THREE.Group;
  sampler: MultiChunkGroundSampler;
  colliders: V92CollisionBox[];
  totalChunks: number;
  activeChunks: number;
  skirtChunks: number;
  boundaryWallLengthM: number;
  treeCount: number;
  updateLod: (camX: number, camY: number, camZ: number) => void;
  setSeasonState: (
    season: "spring" | "summer" | "autumn" | "winter",
    snowCover: number,
  ) => void;
  dispose: () => void;
}

const GRID_COLS = 6;
const GRID_ROWS = 8;
const WORLD_MIN_X = -460;
const WORLD_MAX_X = 390; // span 850 => 6 x 141.67m exact (covers V9.5 [-430, +356])
const WORLD_MIN_Z = -400;
const WORLD_MAX_Z = 280; // span 680 => 8 x 85.0m exact (covers V9.5 north peak [-372..+262])
const CHUNK_W = (WORLD_MAX_X - WORLD_MIN_X) / GRID_COLS;
const CHUNK_D = (WORLD_MAX_Z - WORLD_MIN_Z) / GRID_ROWS;

/**
 * Check if a chunk rectangle overlaps the 20-vertex boundary polygon.
 */
function chunkIntersectsBoundary(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  bundle: V92ConstructionBundle,
): boolean {
  const poly = bundle.boundaryVertices;
  const probes: Array<[number, number]> = [
    [minX, minZ],
    [maxX, minZ],
    [minX, maxZ],
    [maxX, maxZ],
    [(minX + maxX) / 2, (minZ + maxZ) / 2],
    [(minX + maxX) / 2, minZ],
    [(minX + maxX) / 2, maxZ],
    [minX, (minZ + maxZ) / 2],
    [maxX, (minZ + maxZ) / 2],
  ];
  for (const [x, z] of probes) {
    if (isPointInPolygonXZ(x, z, poly)) return true;
  }
  for (const v of poly) {
    if (v.x >= minX && v.x <= maxX && v.z >= minZ && v.z <= maxZ) return true;
  }
  return false;
}

function createSeasonalTerrainMap(
  variant: "autumn" | "winter",
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = variant === "winter" ? "#8a7959" : "#756a49";
  ctx.fillRect(0, 0, s, s);
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 600; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const r = 4 + rand() * 20;
    const shade = rand();
    if (variant === "winter") {
      ctx.fillStyle =
        shade > 0.65
          ? "rgba(166, 148, 114, 0.22)"
          : shade > 0.3
            ? "rgba(110, 96, 68, 0.24)"
            : "rgba(138, 130, 116, 0.18)";
    } else {
      ctx.fillStyle =
        shade > 0.65
          ? "rgba(156, 134, 78, 0.20)"
          : shade > 0.3
            ? "rgba(96, 86, 60, 0.22)"
            : "rgba(138, 122, 98, 0.16)";
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

interface TerrainChunkColorState {
  attr: THREE.BufferAttribute;
  base: Float32Array;
  kind: Uint8Array; // 0=forest, 1=valley, 2=outer, 3=pond, 4=highRockMixed
  rockMix: Float32Array;
}

function buildChunkMesh(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  segsX: number,
  segsZ: number,
  heightFn: (x: number, z: number) => number,
  bundle: V92ConstructionBundle,
  isActive: boolean,
  material: THREE.MeshStandardMaterial,
): { mesh: THREE.Mesh; colorState: TerrainChunkColorState } {
  const geo = new THREE.BufferGeometry();
  const cols = segsX + 1;
  const rows = segsZ + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const kind = new Uint8Array(vertCount);
  const rockMixArr = new Float32Array(vertCount);

  const colValley = new THREE.Color(0x83916d); // warm courtyard moss & earth
  const colForest = new THREE.Color(0x4a6341); // deep mountain forest floor
  const colTrailEdge = new THREE.Color(0x706c58); // natural earth/moss shoulder blend
  const colHighRock = new THREE.Color(0x8e8c81); // alpine granite strata
  const colPondBed = new THREE.Color(0x283834); // dark pond basin
  const colOuter = new THREE.Color(0x425641); // distant forest skirt
  const tmpCol = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const vz = r / segsZ;
    let z = minZ + vz * (maxZ - minZ);
    if (minZ < -145 && maxZ > -145 && Math.abs(z - -145) < (maxZ - minZ) / (segsZ * 1.8)) {
      z = -145;
    }
    for (let c = 0; c < cols; c++) {
      const vx = c / segsX;
      const x = minX + vx * (maxX - minX);
      const y = heightFn(x, z);
      const idx = r * cols + c;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = x * 0.04;
      uvs[idx * 2 + 1] = z * 0.04;

      const inside = isPointInPolygonXZ(x, z, bundle.boundaryVertices);
      let k = 0;
      let rm = 0;
      if (!isActive || !inside) {
        tmpCol.copy(colOuter);
        k = 2;
      } else if (y < -0.15) {
        tmpCol.copy(colPondBed);
        k = 3;
      } else if (y > 24.0) {
        const rockMix = Math.min(1, (y - 24.0) / 24.0);
        rm = 0.32 + rockMix * 0.62;
        tmpCol.copy(colForest).lerp(colHighRock, rm);
        k = 4;
      } else if (y > 9.0) {
        const rockMix = Math.min(1, (y - 9.0) / 15.0);
        rm = rockMix * 0.42;
        tmpCol.copy(colForest).lerp(colHighRock, rm);
        k = 4;
      } else if (x > -95 && x < 195 && z > -95 && z < 200) {
        tmpCol.copy(colValley);
        k = 1;
      } else {
        tmpCol.copy(colForest);
        k = 0;
      }
      // Subtle forest earth shoulder along winding VR21 ancient trail
      if (z >= -226 && z <= -144 && Math.abs(x) < 19) {
        tmpCol.lerp(colTrailEdge, 0.36);
      }
      // Subtle tint along V9.3 T06 stone bank transition at VR17E east edge
      if (z >= -92 && z <= -42 && x >= V93_VR17E_EAST_EDGE_X - 0.5 && x <= V93_VR17E_EAST_EDGE_X + 2.0) {
        tmpCol.lerp(colHighRock, 0.55);
        rm = Math.max(rm, 0.55);
      }

      kind[idx] = k;
      rockMixArr[idx] = rm;
      colors[idx * 3] = tmpCol.r;
      colors[idx * 3 + 1] = tmpCol.g;
      colors[idx * 3 + 2] = tmpCol.b;
    }
  }

  const indices = new Uint32Array(segsX * segsZ * 6);
  let ptr = 0;
  for (let r = 0; r < segsZ; r++) {
    for (let c = 0; c < segsX; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices[ptr++] = a;
      indices[ptr++] = d;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = d;
      indices[ptr++] = e;
    }
  }

  const colorAttr = new THREE.BufferAttribute(colors, 3);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute("color", colorAttr);
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return {
    mesh,
    colorState: {
      attr: colorAttr,
      base: new Float32Array(colors),
      kind,
      rockMix: rockMixArr,
    },
  };
}

/**
 * Exact minimum Euclidean distance from (x, z) to any edge of the perimeter wall polygon.
 * Used to guarantee every tree TRUNK (not just center point) clears wall thickness + pilasters.
 */
export function distToPolygonEdgeXZ(
  x: number,
  z: number,
  poly: V92BoundaryVertex[],
): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t =
      lenSq > 1e-6
        ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq))
        : 0;
    const d = Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

export function buildV92Terrain(
  bundle: V92ConstructionBundle,
  mats: V92MaterialLibrary,
  roadWalkables?: V92WalkableSurface[],
): V92TerrainBuildResult {
  const group = new THREE.Group();
  group.name = "V92_Terrain_48Chunks";
  const geometries: THREE.BufferGeometry[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const colliders: V92CollisionBox[] = [];
  const treeLodHandles: V74TreeLodSpeciesHandle[] = [];
  const chunkColorStates: TerrainChunkColorState[] = [];
  const baseTerrainMap = mats.terrain.map;
  let autumnTerrainMap: THREE.CanvasTexture | null = null;
  let winterTerrainMap: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const maxAniso = Math.max(2, mats.terrain.map?.anisotropy ?? 4);
    autumnTerrainMap = createSeasonalTerrainMap("autumn", maxAniso);
    winterTerrainMap = createSeasonalTerrainMap("winter", maxAniso);
    ownedTextures.push(autumnTerrainMap, winterTerrainMap);
  }

  const sampler = new MultiChunkGroundSampler({
    overlapPolicy: "highest-priority-then-elevation",
    seamToleranceM: 1e-3,
  });

  const heightFn = bundle.getTerrainY;
  let activeChunks = 0;
  let skirtChunks = 0;
  const roadMargin = 4.5;
  const eligibleRoadWalkables = (roadWalkables ?? []).filter((surf) => {
    const isVr13 = surf.id.startsWith("WALK_VR13_") || surf.id.startsWith("WALK_CAP_VR13_");
    const isCap = surf.id.startsWith("WALK_CAP_") && !surf.id.startsWith("WALK_CAP_VR21");
    if (surf.kind !== "road" && surf.kind !== "apron" && !isVr13 && !isCap) return false;
    if (surf.id.startsWith("WALK_VR21")) return false;
    return true;
  });

  for (let row = 0; row < GRID_ROWS; row++) {
    const minZ = WORLD_MIN_Z + row * CHUNK_D;
    const maxZ = minZ + CHUNK_D;
    for (let col = 0; col < GRID_COLS; col++) {
      const minX = WORLD_MIN_X + col * CHUNK_W;
      const maxX = minX + CHUNK_W;
      const isActive = chunkIntersectsBoundary(minX, maxX, minZ, maxZ, bundle);
      if (isActive) activeChunks += 1;
      else skirtChunks += 1;

      const chunkId = `V92-C-${row}-${col}`;
      const isVr21RidgeChunk = minZ < -140 && maxZ > -360 && minX < 92 && maxX > -65;
      const segsX = isVr21RidgeChunk ? 40 : isActive ? 20 : 8;
      const segsZ = isVr21RidgeChunk ? 36 : isActive ? 18 : 8;

      const { mesh, colorState } = buildChunkMesh(
        minX,
        maxX,
        minZ,
        maxZ,
        segsX,
        segsZ,
        heightFn,
        bundle,
        isActive,
        mats.terrain,
      );
      chunkColorStates.push(colorState);
      mesh.name = chunkId;
      if (isActive && eligibleRoadWalkables.length > 0) {
        const chunkSurfs = eligibleRoadWalkables.filter((surf) => {
          const b = surf.bounds;
          return (
            b.maxX + roadMargin >= minX &&
            b.minX - roadMargin <= maxX &&
            b.maxZ + roadMargin >= minZ &&
            b.minZ - roadMargin <= maxZ
          );
        });
        if (chunkSurfs.length > 0) {
          const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
          let touched = false;
          for (let vi = 0; vi < pos.count; vi++) {
            const vx = pos.getX(vi);
            const vy = pos.getY(vi);
            const vz = pos.getZ(vi);
            if (vy < -0.15) continue; // Keep pond bed untouched
            let minDepress = vy;
            for (let si = 0; si < chunkSurfs.length; si++) {
              const surf = chunkSurfs[si];
              const b = surf.bounds;
              if (
                vx < b.minX - roadMargin ||
                vx > b.maxX + roadMargin ||
                vz < b.minZ - roadMargin ||
                vz > b.maxZ + roadMargin
              ) {
                continue;
              }
              const padX = Math.min(0.45, (b.maxX - b.minX) * 0.45);
              const padZ = Math.min(0.45, (b.maxZ - b.minZ) * 0.45);
              const cx = Math.max(b.minX + padX, Math.min(b.maxX - padX, vx));
              const cz = Math.max(b.minZ + padZ, Math.min(b.maxZ - padZ, vz));
              const sy = surf.sampleY(cx, cz);
              if (sy === null) continue;
              if (vy >= sy - 0.45 && vy <= sy + 2.2) {
                const target = sy - 0.34;
                if (target < minDepress) minDepress = target;
              }
            }
            if (minDepress < vy) {
              pos.setY(vi, minDepress);
              touched = true;
            }
          }
          if (touched) {
            pos.needsUpdate = true;
            mesh.geometry.computeVertexNormals();
          }
        }
      }
      group.add(mesh);
      geometries.push(mesh.geometry);

      sampler.registerChunk(
        buildHeightfieldChunkFromSampler({
          chunkId,
          bounds: { minX, maxX, minZ, maxZ },
          cols: isActive ? 19 : 9,
          rows: isActive ? 17 : 9,
          heightFn,
          priority: 1,
          walkable: true,
          label: isActive ? "有效分区地形块" : "外围山林延续裙边块",
        }),
      );
    }
  }

  // Register high-priority PLAT01 flat override chunk (Y = 28.20m)
  const plat = bundle.plat01Override;
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "V92-CHUNK-PLAT01-OVERRIDE",
      bounds: {
        minX: plat.xRange[0],
        maxX: plat.xRange[1],
        minZ: plat.zRange[0],
        maxZ: plat.zRange[1],
      },
      cols: 10,
      rows: 10,
      heightFn: () => plat.elevationY,
      priority: 10,
      walkable: true,
      label: "PLAT01 云海观景台顶面覆写块",
    }),
  );

  // Authentic layered Han-Buddhist perimeter enclosure wall (`界墙`) along the 20-vertex boundary polygon:
  // Deep buried granite plinth + textured warm ochre stucco body + dark slate overhanging tile coping & ridge
  // + corner & interval pilasters + CONTINUOUS overlapping solid colliders (zero gaps / zero pass-through!)
  let boundaryWallLengthM = 0;
  const poly = bundle.boundaryVertices;
  const wallBodyH = 1.95;
  const wallT = 0.62;
  const wallGroup = new THREE.Group();
  wallGroup.name = "V92_Perimeter_Wall";

  const baseMats: THREE.Matrix4[] = [];
  const bodyMats: THREE.Matrix4[] = [];
  const capMats: THREE.Matrix4[] = [];
  const ridgeMats: THREE.Matrix4[] = [];
  const pillarMats: THREE.Matrix4[] = [];
  const pillarCapMats: THREE.Matrix4[] = [];

  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    boundaryWallLengthM += len;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    quat.setFromAxisAngle(upVec, yaw);

    // Open grand south entrance gate portal (x in [-7.62, 7.62]) flush with masonry piers (zero overlap/Z-fighting)
    const isSouthMainWall = Math.abs(a.z - 220) < 0.5 && Math.abs(b.z - 220) < 0.5 && a.x * b.x < 0;
    const subEdges: Array<[number, number, number, number]> = isSouthMainWall
      ? [
          [a.x, a.z, a.x > 0 ? 7.62 : -7.62, 220],
          [b.x > 0 ? 7.62 : -7.62, 220, b.x, b.z],
        ]
      : [[a.x, a.z, b.x, b.z]];

    for (const [ex0, ez0, ex1, ez1] of subEdges) {
      const subLen = Math.hypot(ex1 - ex0, ez1 - ez0);
      const segSteps = Math.max(1, Math.ceil(subLen / 6.0));
      for (let s = 0; s < segSteps; s++) {
        const t0 = s / segSteps;
        const t1 = (s + 1) / segSteps;
        const x0 = ex0 + (ex1 - ex0) * t0;
        const z0 = ez0 + (ez1 - ez0) * t0;
        const x1 = ex0 + (ex1 - ex0) * t1;
        const z1 = ez0 + (ez1 - ez0) * t1;
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        const slen = subLen / segSteps + 0.24;

        const y0 = heightFn(x0, z0);
        const y1 = heightFn(x1, z1);
        const ym = heightFn(mx, mz);
        const minY = Math.min(y0, y1, ym);
        const maxY = Math.max(y0, y1, ym);

        // Deep granite foundation plinth extending 2.2m below lowest terrain point
        const plinthTop = maxY + 0.48;
        const plinthBot = minY - 2.2;
        const plinthH = Math.max(0.8, plinthTop - plinthBot);
        pos.set(mx, plinthBot + plinthH * 0.5, mz);
        scale.set(wallT + 0.22, plinthH, slen);
        mat4.compose(pos, quat, scale);
        baseMats.push(mat4.clone());

        // Aged weathered ochre-ash masonry wall body
        const bodyTop = plinthTop + wallBodyH;
        pos.set(mx, plinthTop + wallBodyH * 0.5 - 0.04, mz);
        scale.set(wallT, wallBodyH + 0.08, slen);
        mat4.compose(pos, quat, scale);
        bodyMats.push(mat4.clone());

        // Overhanging dark slate tile coping eave + raised central ridge strip
        pos.set(mx, bodyTop + 0.11, mz);
        scale.set(wallT + 0.48, 0.24, slen + 0.06);
        mat4.compose(pos, quat, scale);
        capMats.push(mat4.clone());

        pos.set(mx, bodyTop + 0.3, mz);
        scale.set(0.28, 0.18, slen + 0.06);
        mat4.compose(pos, quat, scale);
        ridgeMats.push(mat4.clone());

        // Corner & ~12m interval brick/stone pilasters for traditional temple enclosure rhythm
        if (s === 0 || s % 2 === 0 || s === segSteps - 1) {
          const px = s === segSteps - 1 ? x1 : x0;
          const pz = s === segSteps - 1 ? z1 : z0;
          const py = heightFn(px, pz);
          const pTop = Math.max(py, bodyTop) + 0.42;
          const pBot = minY - 2.2;
          const pH = Math.max(1.2, pTop - pBot);
          pos.set(px, pBot + pH * 0.5, pz);
          scale.set(wallT + 0.34, pH, wallT + 0.34);
          mat4.compose(pos, quat, scale);
          pillarMats.push(mat4.clone());

          pos.set(px, pTop + 0.1, pz);
          scale.set(wallT + 0.56, 0.24, wallT + 0.56);
          mat4.compose(pos, quat, scale);
          pillarCapMats.push(mat4.clone());
        }
      }

      // Continuous overlapping axis-aligned wall colliders hugging even diagonal edges tightly
      const isDiagonal = Math.abs(ex1 - ex0) > 0.5 && Math.abs(ez1 - ez0) > 0.5;
      const colSteps = Math.max(1, Math.ceil(subLen / (isDiagonal ? 1.4 : 8.0)));
      const colPadXZ = isDiagonal ? 0.85 : 0.48;
      for (let c = 0; c < colSteps; c++) {
        const t0 = c / colSteps;
        const t1 = (c + 1) / colSteps;
        const cx0 = ex0 + (ex1 - ex0) * t0;
        const cz0 = ez0 + (ez1 - ez0) * t0;
        const cx1 = ex0 + (ex1 - ex0) * t1;
        const cz1 = ez0 + (ez1 - ez0) * t1;
        const minY = Math.min(heightFn(cx0, cz0), heightFn(cx1, cz1)) - 2.5;
        const maxY = Math.max(heightFn(cx0, cz0), heightFn(cx1, cz1)) + wallBodyH + 3.2;
        colliders.push({
          id: `COL_PERIM_WALL_${i}_${c}_${Math.round(ex0)}`,
          minX: Math.min(cx0, cx1) - colPadXZ,
          maxX: Math.max(cx0, cx1) + colPadXZ,
          minZ: Math.min(cz0, cz1) - colPadXZ,
          maxZ: Math.max(cz0, cz1) + colPadXZ,
          minY,
          maxY,
          kind: "wall",
        });
      }
    }
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(unitBoxGeo);
  const addWallLayer = (
    name: string,
    matrices: THREE.Matrix4[],
    mat: THREE.Material,
    cast = false,
  ) => {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(unitBoxGeo, mat, matrices.length);
    inst.name = name;
    inst.receiveShadow = true;
    inst.castShadow = cast;
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    wallGroup.add(inst);
  };
  addWallLayer("V92_Wall_GranitePlinth", baseMats, mats.wallGreyBrick);
  addWallLayer("V92_Wall_StuccoBody", bodyMats, mats.boundaryWall);
  addWallLayer("V92_Wall_TileCoping", capMats, mats.greyRoofTile);
  addWallLayer("V92_Wall_TileRidge", ridgeMats, mats.greyRoofTile);
  addWallLayer("V92_Wall_Pilasters", pillarMats, mats.boundaryWall);
  addWallLayer("V92_Wall_PilasterCaps", pillarCapMats, mats.greyRoofTile);

  // Grand traditional Monastery Main Gate (`寺院大门`) set into the south perimeter wall opening at (0, 220)
  // Step 4 of canonical entrance sequence: 1) outer road -> 2) stone pailou -> 3) entrance plaza -> 4) wall & main gate -> 5) #01 山门殿!
  const mainGateG = new THREE.Group();
  mainGateG.name = "GATE_SOUTH_MAIN";
  mainGateG.position.set(0, heightFn(0, 220), 220);
  const addMgBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    mainGateG.add(m);
  };
  // Heavy weathered masonry piers framing the wide 10.6m main carriageway opening & flanking crimson gate pillars
  // Strictly non-overlapping vertical & depth tiers to prevent any coplanar Z-fighting flicker
  for (const sgn of [-1, 1] as const) {
    // Unified grey-brick foundation plinth matching perimeter wall base height (0.48m, buried 0.4m below grade)
    addMgBox(2.44, 0.88, 2.44, sgn * 6.5, 0.04, 0, mats.wallGreyBrick);
    // Main red-brick masonry pier seated cleanly atop plinth (y: 0.48 -> 5.06, d: 2.20)
    addMgBox(2.2, 4.58, 2.2, sgn * 6.5, 2.77, 0, mats.boundaryWall);
    // Flanking crimson timber pillar seated strictly inside pier face (y: 0.0 -> 5.04, d: 0.56)
    addMgBox(0.56, 5.04, 0.56, sgn * 5.12, 2.52, 0, mats.cinnabarWood);
    // Subtle dark-bronze door frame plinth collars seated on unified grey brick
    addMgBox(0.68, 0.48, 0.68, sgn * 5.12, 0.24, 0, mats.wallGreyBrick);
    // Open crimson wooden double-gate leaves folded welcomingly inward (offset clear of pillar face)
    addMgBox(0.18, 4.26, 2.1, sgn * 4.76, 2.18, -1.32, mats.cinnabarWood);
    colliders.push({
      id: `COL_MAIN_GATE_PIER_${sgn}`,
      minX: sgn * 6.5 - 1.25,
      maxX: sgn * 6.5 + 1.25,
      minZ: 220 - 1.2,
      maxZ: 220 + 1.2,
      minY: -1.0,
      maxY: 6.5,
      kind: "wall",
    });
  }
  // Stacked non-overlapping timber crossbeam lintel (y: 5.06 -> 5.68, d: 2.42) & cinnabar cornice beam (y: 5.68 -> 6.02, d: 2.76)
  addMgBox(15.6, 0.62, 2.42, 0, 5.37, 0, mats.darkTimber);
  addMgBox(16.6, 0.34, 2.76, 0, 5.85, 0, mats.cinnabarWood);
  // Recessed dark timber gable infill strictly behind overhanging roof eaves (y: 6.02 -> 6.82, d: 1.92)
  addMgBox(15.8, 0.80, 1.92, 0, 6.42, 0, mats.darkTimber);
  // Clean non-intersecting double-slope grey slate tiled roof (`黛瓦寺院大门`) meeting cleanly inside ridge beam
  const mgHalfSpan = 1.56;
  const mgRise = 0.96;
  const mgTilt = Math.atan2(mgRise, mgHalfSpan);
  const mgSlopeLen = Math.hypot(mgHalfSpan, mgRise) + 0.16;
  const mgRoofSlope = new THREE.BoxGeometry(18.6, 0.24, mgSlopeLen);
  geometries.push(mgRoofSlope);
  const mgS = new THREE.Mesh(mgRoofSlope, mats.greyRoofTile);
  mgS.position.set(0, 6.14 + mgRise * 0.5, mgHalfSpan * 0.5 + 0.14);
  mgS.rotation.x = mgTilt;
  mgS.castShadow = true;
  mgS.receiveShadow = true;
  mainGateG.add(mgS);
  const mgN = new THREE.Mesh(mgRoofSlope, mats.greyRoofTile);
  mgN.position.set(0, 6.14 + mgRise * 0.5, -(mgHalfSpan * 0.5 + 0.14));
  mgN.rotation.x = -mgTilt;
  mgN.castShadow = true;
  mgN.receiveShadow = true;
  mainGateG.add(mgN);
  // Continuous ridge cap strictly covering the top seam (y: 6.94 -> 7.36) + end ridge ornaments
  addMgBox(18.9, 0.42, 0.58, 0, 7.15, 0, mats.greyRoofTile);
  addMgBox(18.5, 0.18, 0.34, 0, 7.45, 0, mats.darkCharcoalStone);
  for (const sgn of [-1, 1] as const) {
    addMgBox(0.32, 0.42, 0.44, sgn * 9.25, 7.50, 0, mats.darkCharcoalStone);
  }
  // Subtle unified grey-brick flanking shoulder aprons keeping pier foot aligned cleanly with perimeter wall base
  for (const sgn of [-1, 1] as const) {
    addMgBox(0.92, 0.48, 0.88, sgn * 6.5, 0.24, 1.56, mats.wallGreyBrick);
    const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.30, 14);
    geometries.push(drumGeo);
    const drum = new THREE.Mesh(drumGeo, mats.whiteMarble);
    drum.position.set(sgn * 6.5, 0.76, 1.56);
    drum.rotation.z = Math.PI * 0.5;
    drum.castShadow = true;
    drum.receiveShadow = true;
    mainGateG.add(drum);
  }
  wallGroup.add(mainGateG);
  group.add(wallGroup);

  // Dedicated Secluded East Retreat Forest Enclosure Wall (`静修院林围墙`) with ONLY ONE small gate (`静修院门`)
  // Encloses #28M + #28S01–#28S10 inside x in [175, 306], z in [-24, 114]; single 4.0m gate at (175, 44) on SPUR_#28M!
  const retWallGroup = new THREE.Group();
  retWallGroup.name = "V92_Retreat_Enclosure_Wall";
  const retMinX = 175.0;
  const retMaxX = 306.0;
  const retMinZ = -24.0;
  const retMaxZ = 114.0;
  const retGateZ = 44.0;
  const retGateHalfW = 2.05; // 4.1m clear doorway matching SPUR_#28M
  const retWallH = 2.65;
  const retWallT = 0.56;
  const retSegments: Array<[number, number, number, number]> = [
    [retMinX, retMinZ, retMaxX, retMinZ], // North wall separating lotus pond courtyard
    [retMaxX, retMinZ, retMaxX, retMaxZ], // East rear woodland wall
    [retMaxX, retMaxZ, retMinX, retMaxZ], // South enclosure wall
    [retMinX, retMaxZ, retMinX, retGateZ + retGateHalfW], // West wall south wing
    [retMinX, retGateZ - retGateHalfW, retMinX, retMinZ], // West wall north wing
  ];
  const rBaseMats: THREE.Matrix4[] = [];
  const rBodyMats: THREE.Matrix4[] = [];
  const rCapMats: THREE.Matrix4[] = [];
  const rRidgeMats: THREE.Matrix4[] = [];
  const rPillarMats: THREE.Matrix4[] = [];
  const rPillarCapMats: THREE.Matrix4[] = [];
  retSegments.forEach(([ax, az, bx, bz], segIdx) => {
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    quat.setFromAxisAngle(upVec, yaw);
    const steps = Math.max(1, Math.ceil(len / 8.0));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const slen = len / steps + 0.16;
      const minY = Math.min(heightFn(x0, z0), heightFn(x1, z1), heightFn(mx, mz));
      const maxY = Math.max(heightFn(x0, z0), heightFn(x1, z1), heightFn(mx, mz));
      const plinthTop = maxY + 0.45;
      const plinthBot = minY - 1.6;
      const plinthH = Math.max(0.75, plinthTop - plinthBot);
      pos.set(mx, plinthBot + plinthH * 0.5, mz);
      scale.set(retWallT + 0.2, plinthH, slen);
      mat4.compose(pos, quat, scale);
      rBaseMats.push(mat4.clone());

      const bodyTop = plinthTop + retWallH;
      pos.set(mx, plinthTop + retWallH * 0.5 - 0.04, mz);
      scale.set(retWallT, retWallH + 0.08, slen);
      mat4.compose(pos, quat, scale);
      rBodyMats.push(mat4.clone());

      pos.set(mx, bodyTop + 0.11, mz);
      scale.set(retWallT + 0.44, 0.22, slen + 0.08);
      mat4.compose(pos, quat, scale);
      rCapMats.push(mat4.clone());

      pos.set(mx, bodyTop + 0.28, mz);
      scale.set(0.24, 0.16, slen + 0.08);
      mat4.compose(pos, quat, scale);
      rRidgeMats.push(mat4.clone());

      if (s === 0 || s % 2 === 0 || s === steps - 1) {
        const px = s === steps - 1 ? x1 : x0;
        const pz = s === steps - 1 ? z1 : z0;
        const pTop = bodyTop + 0.36;
        const pH = Math.max(1.2, pTop - plinthBot);
        pos.set(px, plinthBot + pH * 0.5, pz);
        scale.set(retWallT + 0.32, pH, retWallT + 0.32);
        mat4.compose(pos, quat, scale);
        rPillarMats.push(mat4.clone());

        pos.set(px, pTop + 0.1, pz);
        scale.set(retWallT + 0.52, 0.22, retWallT + 0.52);
        mat4.compose(pos, quat, scale);
        rPillarCapMats.push(mat4.clone());
      }
    }
    const cMinY = Math.min(heightFn(ax, az), heightFn(bx, bz)) - 2.0;
    const cMaxY = Math.max(heightFn(ax, az), heightFn(bx, bz)) + retWallH + 3.0;
    colliders.push({
      id: `COL_RETREAT_WALL_${segIdx}`,
      minX: Math.min(ax, bx) - 0.38,
      maxX: Math.max(ax, bx) + 0.38,
      minZ: Math.min(az, bz) - 0.38,
      maxZ: Math.max(az, bz) + 0.38,
      minY: cMinY,
      maxY: cMaxY,
      kind: "wall",
    });
  });
  const addRetWallLayer = (name: string, matrices: THREE.Matrix4[], mat: THREE.Material) => {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(unitBoxGeo, mat, matrices.length);
    inst.name = name;
    inst.receiveShadow = true;
    inst.castShadow = false;
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    retWallGroup.add(inst);
  };
  addRetWallLayer("V92_RetreatWall_Plinth", rBaseMats, mats.wallGreyBrick);
  addRetWallLayer("V92_RetreatWall_Body", rBodyMats, mats.boundaryWall);
  addRetWallLayer("V92_RetreatWall_Coping", rCapMats, mats.greyRoofTile);
  addRetWallLayer("V92_RetreatWall_Ridge", rRidgeMats, mats.greyRoofTile);
  addRetWallLayer("V92_RetreatWall_Pilasters", rPillarMats, mats.boundaryWall);
  addRetWallLayer("V92_RetreatWall_PilasterCaps", rPillarCapMats, mats.greyRoofTile);

  // Single traditional small garden gatehouse (`静修院门`) at (175.0, 44.0) opening onto SPUR_#28M
  const gateG = new THREE.Group();
  gateG.name = "GATE_RETREAT_FOREST";
  const gateBaseY = heightFn(retMinX, retGateZ);
  gateG.position.set(retMinX, gateBaseY, retGateZ);
  const addGateBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geometries.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    gateG.add(mesh);
  };
  // Heavy masonry piers flanking the 4.1m entry + timber posts + cross lintel
  for (const sgn of [-1, 1] as const) {
    addGateBox(0.95, 3.6, 0.72, 0, 1.8, sgn * (retGateHalfW + 0.36), mats.boundaryWall);
    addGateBox(1.06, 0.48, 0.84, 0, 0.24, sgn * (retGateHalfW + 0.36), mats.wallGreyBrick);
    addGateBox(0.32, 3.5, 0.32, 0, 1.75, sgn * retGateHalfW, mats.cinnabarWood);
  }
  addGateBox(0.76, 0.56, retGateHalfW * 2 + 1.5, 0, 3.45, 0, mats.darkTimber);
  addGateBox(0.84, 0.24, retGateHalfW * 2 + 1.9, 0, 3.82, 0, mats.cinnabarWood);
  // Modest overhanging pitched grey-slate gatehouse roof (`黛瓦小院门`)
  const roofLower = new THREE.BoxGeometry(1.75, 0.24, retGateHalfW * 2 + 3.2);
  geometries.push(roofLower);
  const rSlopeW = new THREE.Mesh(roofLower, mats.greyRoofTile);
  rSlopeW.position.set(-0.78, 4.24, 0);
  rSlopeW.rotation.z = 0.34;
  rSlopeW.castShadow = true;
  gateG.add(rSlopeW);
  const rSlopeE = new THREE.Mesh(roofLower, mats.greyRoofTile);
  rSlopeE.position.set(0.78, 4.24, 0);
  rSlopeE.rotation.z = -0.34;
  rSlopeE.castShadow = true;
  gateG.add(rSlopeE);
  addGateBox(0.38, 0.34, retGateHalfW * 2 + 3.35, 0, 4.62, 0, mats.greyRoofTile);
  // Framed gold-on-black plaques with matched aspect ratio on both west (entry) and east (exit) faces
  const retPlaqueMat = mats.getPlaqueMaterial("静修院林", 1.96 / 0.66);
  const retPlaqueGeo = new THREE.PlaneGeometry(1.96, 0.66);
  geometries.push(retPlaqueGeo);
  for (const side of [-1, 1] as const) {
    addGateBox(0.10, 0.78, 2.08, side * 0.44, 3.46, 0, mats.darkTimber);
    addGateBox(0.05, 0.74, 2.02, side * 0.485, 3.46, 0, mats.gildedBronze);
    const pq = new THREE.Mesh(retPlaqueGeo, retPlaqueMat);
    pq.position.set(side * 0.52, 3.46, 0);
    pq.rotation.y = side * Math.PI * 0.5;
    gateG.add(pq);
  }
  retWallGroup.add(gateG);
  group.add(retWallGroup);

  // Extended distant mountain peak silhouettes rising through the cloud sea (远山若隐若现)
  const skirtGeo = new THREE.RingGeometry(340, 760, 64, 5);
  skirtGeo.rotateX(-Math.PI / 2);
  const sp = skirtGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const z = sp.getZ(i);
    const dist = Math.hypot(x, z);
    const t = Math.max(0, (dist - 340) / 420);
    const ridge =
      Math.sin(x * 0.013) * Math.cos(z * 0.012) * 24 +
      Math.sin(x * 0.027 + z * 0.019) * 12;
    const northLift = z < 0 ? (-z / 760) * 58 : 0;
    const peakA = Math.exp(-(((x + 210) / 95) ** 2 + ((z + 440) / 95) ** 2)) * 54;
    const peakB = Math.exp(-(((x - 240) / 105) ** 2 + ((z + 470) / 100) ** 2)) * 62;
    const peakC = Math.exp(-(((x - 10) / 120) ** 2 + ((z + 590) / 105) ** 2)) * 78;
    const peakD = Math.exp(-(((x + 410) / 110) ** 2 + ((z + 180) / 100) ** 2)) * 46;
    const peakE = Math.exp(-(((x - 420) / 110) ** 2 + ((z + 190) / 100) ** 2)) * 48;
    sp.setY(i, -2.0 + t * (26 + ridge) + northLift + peakA + peakB + peakC + peakD + peakE);
  }
  skirtGeo.computeVertexNormals();
  geometries.push(skirtGeo);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x4b6052,
    roughness: 0.98,
    metalness: 0.0,
  });
  ownedMaterials.push(skirtMat);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.name = "V92_Distant_Mountain_Horizon";
  group.add(skirtMesh);

  // ------------------------------------------------------------------
  // INHERITED MATURE V7.4/V8.1.2 BOTANICAL FOREST, BAMBOO GROVES & TRAIL
  // (Real multi-branch trunks + alpha-cutout needle/leaf sprig cards + wind sway + 3-tier LOD!)
  // ------------------------------------------------------------------
  const footprints = bundle.entities.map(getEntityWorldFootprint);
  let seed = 92026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const makeSpec = (x: number, y: number, z: number, sc: number, tilt = 0.03): V74TreeInstanceSpec => ({
    x,
    y: y - 0.1,
    z,
    rotX: (rand() - 0.5) * tilt,
    rotY: rand() * Math.PI * 2,
    rotZ: (rand() - 0.5) * tilt,
    scaleX: sc * (0.94 + rand() * 0.12),
    scaleY: sc * (0.94 + rand() * 0.14),
    scaleZ: sc * (0.94 + rand() * 0.12),
    tint: rand(),
  });

  const mountainPines: V74TreeInstanceSpec[] = [];
  const alpineFirs: V74TreeInstanceSpec[] = [];
  const courtyardPines: V74TreeInstanceSpec[] = [];
  const courtyardGinkgos: V74TreeInstanceSpec[] = [];
  const courtyardCypresses: V74TreeInstanceSpec[] = [];
  const bambooClumps: V74TreeInstanceSpec[] = [];
  const understoryShrubs: V74TreeInstanceSpec[] = [];
  const trailRockSpots: Array<{ x: number; y: number; z: number; s: number }> = [];

  // Wall half-thickness including diagonal colliders & pilasters (max 0.85m), plus 1.4m visual breathing room
  const WALL_CLEAR_PAD_M = 2.25;
  const isClearOfPerimeterWall = (x: number, z: number, trunkRadius = 0.45): boolean => {
    if (!isPointInPolygonXZ(x, z, poly)) return false;
    return distToPolygonEdgeXZ(x, z, poly) >= trunkRadius + WALL_CLEAR_PAD_M;
  };

  // Enforce soaring open cloud-sea summit horizon: zero trees/shrubs above treeline or within summit radius
  const isBelowSummitTreeline = (x: number, z: number): boolean => {
    if (Math.hypot(x - V93_SUMMIT_CENTER_X, z - V93_SUMMIT_CENTER_Z) < V93_SUMMIT_CLEAR_RADIUS_M) {
      return false;
    }
    return heightFn(x, z) <= V93_SUMMIT_TREELINE_MAX_Y;
  };

  const isClearOfExtraPagodas = (x: number, z: number, pad = 2.2): boolean => {
    for (const pg of V93_EXTRA_PAGODAS) {
      const half = pg.width * 0.5 + pad;
      if (Math.abs(x - pg.x) <= half && Math.abs(z - pg.z) <= half) {
        return false;
      }
    }
    return true;
  };

  // Explicit exclusion boxes matching V9.5 paved courtyards, plazas, wishing pavilion, building entrance spurs
  // (including #05 地藏殿 front approach, #18/#19/#20/#21 upper terrace corridors, & west-expanded halls!)
  const ex = V93_EAST_SHIFT_M;
  const plazaAndCorridorExclusions: Array<[number, number, number, number]> = [
    [-11.5, 11.5, 230.5, 245.5], // WALK_ENTRY_PLAZA
    [-33.5, 33.5, -5.0, 23.5], // WALK_MAIN_COURTYARD
    [-37.5, 37.5, 26.5, 83.5], // WALK_MID_COURTYARD
    [-172.0, 172.0, -147.0, -139.0], // VR15N north fire lane corridor
    [60.0, 72.0 + ex, -44.5, -32.5], // VR18-POND + Wishing Pavilion walkway
    // Entrance spurs & ceremonial forecourts
    [62.0, 88.5, -21.5, -10.5], // #04 观音殿 front approach + burner
    [-88.5, -62.0, -21.5, -10.5], // #05W 文殊殿 front approach + lanterns
    [-94.0, -37.0, -83.5, -68.5], // #05 地藏殿 (forward at former #20 west upper terrace row) front approach + burner court
    [-55.0, -32.0, 74.0, 82.0], // #06 祖师殿 front approach
    [32.0, 55.0, 74.0, 82.0], // #07 伽蓝殿 front approach
    [-114.0, -92.0, 74.0, 82.0], // #08 药师殿 front approach
    [92.0, 114.0, 74.0, 82.0], // #09 普贤殿 front approach
    [-90.0, -76.0, 129.0, 139.0], // #10 鼓楼 front approach
    [76.0, 90.0, 129.0, 139.0], // #11 钟楼 front approach
    [-22.0, 22.0, 128.0, 148.0], // #38 照壁 forecourt plaza & wide side bypass walkways
    [-81.0, -75.0, 105.0, 136.0], // VR11-W1 corridor north of #10
    [75.0, 81.0, 105.0, 136.0], // VR11-E1 corridor north of #11
    [-115.0, -92.0, 26.5, 33.5], // #12 禅修堂 front approach
    [92.0, 115.0, 26.5, 33.5], // #13 延寿客堂 front approach
    [-56.5, -32.0, 26.5, 33.5], // #14 罗汉堂 front approach
    [32.0, 56.5, 26.5, 33.5], // #15 祖堂 front approach
    [-41.0, 41.0, -63.5, -54.0], // #18 法堂 front landing + E/W arms
    [-41.0, 41.0, -104.5, -92.5], // #19 藏经阁 front landing + E/W arms
    [-170.0, -35.0, -102.0, -94.5], // west upper terrace E-W promenade (north of #05, aligned to SPUR_#19_W)
    [-68.0, -60.0, -101.0, -72.0], // SPUR_#05_CONN_N linking #05 front approach to SPUR_#20_EW
    [35.0, 170.0, -72.0, -65.0], // east upper terrace E-W promenade
    [-207.0, -165.0, -80.5, -71.5], // #20 方丈禅院 east door spur & ramp to VR16W
    [-207.0, -165.0, -116.5, -107.5], // #21 戒堂 east door spur & ramp to VR16W
    [-202.0, -194.0, -116.0, -72.0], // WEST_UPPER_SPINE connecting #20 & #21
    [63.0 + ex, 74.0 + ex, 40.5, 47.5], // #28M 静修主禅堂 front approach
    [189.0, 195.0, -9.0, 4.0], // SPUR_#28S01
    [182.0, 195.0, 72.5, 107.0], // SPUR_#28S02_W + IN
    [251.5, 261.5, -39.0, -33.0], // SPUR_#34
    [251.5, 258.5, -75.0, -69.0], // SPUR_#35
    [83.5, 88.5, -155.5, -141.5], // SPUR_#42
    [-199.8, -192.2, -28.5, 82.5], // WEST_SPINE full paved street
    [-217.0, -165.0, -27.5, -20.5], // WEST_CONN_16
    [-218.0, -165.0, 28.5, 35.5], // WEST_CONN_17
    [-221.0, -165.0, 74.5, 81.5], // WEST_CONN_33
    [-263.5, -193.0, -9.5, -2.5], // WEST_CONN_22_EW behind #16
    [-263.5, -256.5, -27.5, -2.5], // WEST_CONN_22_NS
    [-272.0, -256.0, -27.5, -20.5], // WEST_CONN_22_IN
    [70.0 + ex, 114.0 + ex, 68.0, 80.0], // VR16-B16 cottage connector (dynamic)
    // Cliffside Monk Rooms mountain-foot (`山下`) approach trail, full foot plaza, 南禅房, 北禅房 & 示范石窟
    [70.0, 82.0, -252.0, -184.0],
    [48.0, 84.0, -348.0, -248.0],
    [-58.0, 64.0, -352.0, -296.0],
  ];

  // Exact bounds of ALL rendered roads, spurs, junctions, turn caps, plazas & stairs (except VR21 which uses centerline dist)
  const activeRoadWalkBoxes: Array<[number, number, number, number]> = (roadWalkables ?? [])
    .filter((w) => !w.id.includes("VR21"))
    .map((w) => [w.bounds.minX, w.bounds.maxX, w.bounds.minZ, w.bounds.maxZ]);

  const vr21CenterPts = getSmoothedVr21Points();
  const vr21SegCount = Math.max(0, vr21CenterPts.length - 1);
  const vr21Segs = new Float64Array(vr21SegCount * 7);
  for (let j = 0; j < vr21SegCount; j++) {
    const p0 = vr21CenterPts[j];
    const p1 = vr21CenterPts[j + 1];
    const ddx = p1.x - p0.x;
    const ddz = p1.z - p0.z;
    const lsq = ddx * ddx + ddz * ddz;
    const o = j * 7;
    vr21Segs[o] = p0.x;
    vr21Segs[o + 1] = p0.z;
    vr21Segs[o + 2] = ddx;
    vr21Segs[o + 3] = ddz;
    vr21Segs[o + 4] = lsq > 1e-4 ? 1 / lsq : 0;
    vr21Segs[o + 5] = (p0.widthM + p1.widthM) * 0.25;
    vr21Segs[o + 6] = Math.min(p0.x, p1.x) - 10;
  }
  const distToVr21Centerline = (x: number, z: number): number => {
    let minD = Infinity;
    for (let o = 0; o < vr21Segs.length; o += 7) {
      const ax = vr21Segs[o];
      const az = vr21Segs[o + 1];
      const dx = vr21Segs[o + 2];
      const dz = vr21Segs[o + 3];
      const invLsq = vr21Segs[o + 4];
      const t = invLsq > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) * invLsq)) : 0;
      const ex = x - (ax + t * dx);
      const ez = z - (az + t * dz);
      const d = Math.sqrt(ex * ex + ez * ez) - vr21Segs[o + 5];
      if (d < minD) minD = d;
    }
    return minD;
  };

  // Pre-flattened active road segments for fast O(N) early-exit distance check (zero Math.hypot/object walks)
  const flatRoadSegsList: number[] = [];
  for (const r of bundle.activeRoads) {
    const hw = r.widthM * 0.5;
    const wps = r.waypoints;
    for (let i = 0; i < wps.length - 1; i++) {
      const ax = wps[i][0];
      const az = wps[i][2];
      const bx = wps[i + 1][0];
      const bz = wps[i + 1][2];
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      flatRoadSegsList.push(
        ax,
        az,
        dx,
        dz,
        lenSq > 1e-6 ? 1 / lenSq : 0,
        hw,
        Math.min(ax, bx) - hw,
        Math.max(ax, bx) + hw,
        Math.min(az, bz) - hw,
        Math.max(az, bz) + hw,
      );
    }
  }
  const flatRoadSegs = new Float64Array(flatRoadSegsList);
  const isTooCloseToActiveRoads = (x: number, z: number, pad: number): boolean => {
    for (let o = 0; o < flatRoadSegs.length; o += 10) {
      if (
        x < flatRoadSegs[o + 6] - pad ||
        x > flatRoadSegs[o + 7] + pad ||
        z < flatRoadSegs[o + 8] - pad ||
        z > flatRoadSegs[o + 9] + pad
      ) {
        continue;
      }
      const ax = flatRoadSegs[o];
      const az = flatRoadSegs[o + 1];
      const dx = flatRoadSegs[o + 2];
      const dz = flatRoadSegs[o + 3];
      const invLsq = flatRoadSegs[o + 4];
      const hw = flatRoadSegs[o + 5];
      const t = invLsq > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) * invLsq)) : 0;
      const ex = x - (ax + t * dx);
      const ez = z - (az + t * dz);
      const limit = hw + pad;
      if (ex * ex + ez * ez < limit * limit) return true;
    }
    return false;
  };

  const hitsAnyWalkSurface = (x: number, z: number, pad: number): boolean => {
    for (let i = 0; i < plazaAndCorridorExclusions.length; i++) {
      const box = plazaAndCorridorExclusions[i];
      if (x >= box[0] - pad && x <= box[1] + pad && z >= box[2] - pad && z <= box[3] + pad) {
        return true;
      }
    }
    for (let i = 0; i < activeRoadWalkBoxes.length; i++) {
      const box = activeRoadWalkBoxes[i];
      if (x >= box[0] - pad && x <= box[1] + pad && z >= box[2] - pad && z <= box[3] + pad) {
        return true;
      }
    }
    return false;
  };

  const isSpotClear = (
    x: number,
    z: number,
    bldgPad = 3.2,
    roadPad = 2.6,
    trunkRadius = 0.45,
  ): boolean => {
    if (!isClearOfExtraPagodas(x, z, Math.max(2.0, bldgPad * 0.85))) return false;
    if (hitsAnyWalkSurface(x, z, Math.max(trunkRadius + 0.85, roadPad * 0.72))) return false;
    for (let i = 0; i < footprints.length; i++) {
      const fp = footprints[i];
      if (
        x >= fp.stMinX - bldgPad &&
        x <= fp.stMaxX + bldgPad &&
        z >= fp.stMinZ - bldgPad &&
        z <= fp.stMaxZ + bldgPad
      ) {
        return false;
      }
    }
    if (!isClearOfPerimeterWall(x, z, trunkRadius)) return false;
    if (!isBelowSummitTreeline(x, z)) return false;
    if (isTooCloseToActiveRoads(x, z, roadPad)) return false;
    if (distToVr21Centerline(x, z) < Math.max(trunkRadius + 0.9, roadPad * 0.8)) return false;
    return true;
  };

  // Expanded curated majestic ancient courtyard ginkgos, welcoming pines & cypresses flanking plazas, corners & halls
  const curatedCourt: Array<[number, number, number, "pine" | "ginkgo" | "cypress"]> = [
    // South welcome forecourt & mountain gate
    [-16, 184, 1.18, "pine"], [16, 184, 1.22, "pine"],
    [-26, 174, 1.12, "cypress"], [26, 174, 1.15, "cypress"],
    [-18, 162, 1.26, "pine"], [18, 162, 1.28, "pine"],
    [-40, 152, 1.16, "ginkgo"], [40, 152, 1.18, "ginkgo"],
    [-22, 138, 1.22, "cypress"], [22, 138, 1.22, "cypress"],
    [-44, 128, 1.14, "pine"], [44, 128, 1.14, "pine"],
    // Bell & Drum forecourt flanking ancient trees
    [-20, 96, 1.28, "ginkgo"], [20, 96, 1.3, "ginkgo"],
    [-46, 92, 1.16, "pine"], [46, 92, 1.16, "pine"],
    // Tianwang middle courtyard outer flanks (clear of WALK_MID_COURTYARD [-30..30, 22.5..62])
    [-34.5, 58, 1.32, "ginkgo"], [34.5, 58, 1.34, "ginkgo"],
    [-34.5, 34, 1.22, "cypress"], [34.5, 34, 1.24, "cypress"],
    // Mahavira (#03) grand brick-stone plaza flanks (keeps 64m forecourt & 52m hall facade wide open!)
    [-36, 14, 1.36, "ginkgo"], [36, 14, 1.38, "ginkgo"],
    [-38, 4, 1.24, "pine"], [38, 4, 1.26, "pine"],
    [-46, -28, 1.2, "cypress"], [46, -28, 1.2, "cypress"],
    // Upper Dharma Hall & Sutra Library terrace
    [-26, -46, 1.3, "ginkgo"], [26, -46, 1.32, "ginkgo"],
    [-44, -56, 1.18, "pine"], [44, -56, 1.18, "pine"],
    [-26, -74, 1.26, "pine"], [26, -74, 1.28, "pine"],
    [-44, -86, 1.2, "cypress"], [44, -86, 1.2, "cypress"],
    // Pagoda Forest & VR21 Cloud Trail gateway
    [-18, -110, 1.24, "cypress"], [18, -110, 1.24, "cypress"],
    [-34, -124, 1.32, "pine"], [34, -124, 1.34, "pine"],
    [-12, -138, 1.28, "pine"], [12, -138, 1.3, "pine"],
    [-24, -142, 1.22, "ginkgo"], [24, -142, 1.22, "ginkgo"],
    // Retreat Courtyard & Lotus Pond framing specimens (shifted +28m east, clear of VR16-B16!)
    [82 + V93_EAST_SHIFT_M, 56, 1.22, "ginkgo"], [82 + V93_EAST_SHIFT_M, 22, 1.18, "pine"],
    [76 + V93_EAST_SHIFT_M, -18, 1.24, "ginkgo"], [104 + V93_EAST_SHIFT_M, -22, 1.22, "pine"],
  ];
  for (const [x, z, sc, kind] of curatedCourt) {
    if (!isSpotClear(x, z, 2.0, 1.4, 0.55)) continue;
    const y = heightFn(x, z);
    if (y < -0.1) continue;
    const spec = makeSpec(x, y, z, sc, 0.018);
    if (kind === "pine") courtyardPines.push(spec);
    else if (kind === "ginkgo") courtyardGinkgos.push(spec);
    else courtyardCypresses.push(spec);
    colliders.push({
      id: `COL_TREE_COURT_${x}_${z}`,
      minX: x - 0.38,
      maxX: x + 0.38,
      minZ: z - 0.38,
      maxZ: z + 0.38,
      minY: y,
      maxY: y + 4.8,
      kind: "tree",
    });
  }

  // Dedicated non-uniform continuous roadside shade trees & low shrubs along active walkways
  const roadsideCandidateIds = new Set([
    "VR01", "VR02", "VR02-REST", "VR04", "VR07", "VR10", "VR12", "VR14-W", "VR14-E",
    "VR17E", "VR18-POND", "VR19-GATE",
  ]);
  for (const road of bundle.activeRoads) {
    if (!roadsideCandidateIds.has(road.id) && road.category !== "fire-lane") continue;
    const hw = road.widthM * 0.5;
    for (let i = 0; i < road.waypoints.length - 1; i++) {
      const a = road.waypoints[i];
      const b = road.waypoints[i + 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 4) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const spacing = 7.5 + rand() * 3.5;
      const steps = Math.max(1, Math.floor(len / spacing));
      for (let k = 0; k < steps; k++) {
        const t = Math.min(0.95, Math.max(0.05, (k + 0.25 + rand() * 0.5) / steps));
        const cx = a[0] + dx * t;
        const cz = a[2] + dz * t;
        for (const side of [-1, 1] as const) {
          if (rand() < 0.28) continue; // natural irregular canopy rhythm
          const off = hw + 2.4 + rand() * 2.2;
          const tx = cx + nx * side * off;
          const tz = cz + nz * side * off;
          // Keep central imperial axis sightline unobstructed
          if (Math.abs(tx) < 11 && tz > -140 && tz < 195) continue;
          if (!isSpotClear(tx, tz, 2.8, hw + 1.55, 0.5)) continue;
          const ty = heightFn(tx, tz);
          if (ty < -0.1) continue;
          const pick = rand();
          if (tx > 64 + V93_EAST_SHIFT_M && tz > -90 && tz < 85 && pick < 0.42) {
            bambooClumps.push(makeSpec(tx, ty, tz, 0.95 + rand() * 0.42, 0.04));
          } else if (pick < 0.38) {
            courtyardGinkgos.push(makeSpec(tx, ty, tz, 0.92 + rand() * 0.34, 0.02));
          } else if (pick < 0.72) {
            mountainPines.push(makeSpec(tx, ty, tz, 0.64 + rand() * 0.3, 0.025));
          } else {
            courtyardCypresses.push(makeSpec(tx, ty, tz, 0.88 + rand() * 0.32, 0.02));
          }
          // Paired low roadside shrub
          if (rand() > 0.42) {
            const sx = cx + nx * side * (hw + 1.2 + rand() * 1.1);
            const sz = cz + nz * side * (hw + 1.2 + rand() * 1.1);
            if (isSpotClear(sx, sz, 1.4, 0.85, 0.35)) {
              understoryShrubs.push(makeSpec(sx, heightFn(sx, sz), sz, 0.78 + rand() * 0.42, 0.04));
            }
          }
          // Trunk collider on larger roadside trees
          if (rand() > 0.3) {
            colliders.push({
              id: `COL_TREE_RD_${road.id}_${i}_${k}_${side}`,
              minX: tx - 0.32,
              maxX: tx + 0.32,
              minZ: tz - 0.32,
              maxZ: tz + 0.32,
              minY: ty,
              maxY: ty + 4.4,
              kind: "tree",
            });
          }
        }
      }
    }
  }

  // Lush layered mountain forest & bamboo pockets across entire V9.3 183,395㎡ site
  for (let i = 0; i < 5600 && (mountainPines.length + alpineFirs.length + bambooClumps.length) < 1160; i++) {
    const x = WORLD_MIN_X + 16 + rand() * (WORLD_MAX_X - WORLD_MIN_X - 32);
    const z = WORLD_MIN_Z + 16 + rand() * (WORLD_MAX_Z - WORLD_MIN_Z - 32);
    if (Math.abs(x) < 12 && z > -142 && z < 205) continue;
    // Keep #03 grand brick-stone plaza clean of random forest scatter
    if (Math.abs(x) < 34 && z > -4 && z < 23) continue;
    if (!isSpotClear(x, z, 2.8, 2.2, 0.5)) continue;
    const y = heightFn(x, z);
    if (y < -0.1) continue;

    // Lush bamboo groves framing #28 静修院 cottages & POND01 lotus valley (+28m east shift)
    const inBambooZone =
      x > 62 + V93_EAST_SHIFT_M &&
      x < 165 + V93_EAST_SHIFT_M &&
      z > -98 &&
      z < 92 &&
      y < 6.5;
    if (inBambooZone && rand() > 0.28) {
      bambooClumps.push(makeSpec(x, y, z, 0.92 + rand() * 0.48, 0.05));
      if (rand() > 0.35) {
        const sx = x + (rand() - 0.5) * 3.0;
        const sz = z + (rand() - 0.5) * 3.0;
        if (isSpotClear(sx, sz, 1.8, 1.35, 0.45)) {
          understoryShrubs.push(makeSpec(sx, y, sz, 0.8 + rand() * 0.5, 0.04));
        }
      }
    } else if (y > 7.5 || z < -128) {
      if (rand() > 0.42) alpineFirs.push(makeSpec(x, y, z, 0.68 + rand() * 0.44, 0.025));
      else mountainPines.push(makeSpec(x, y, z, 0.64 + rand() * 0.42, 0.03));
      if (rand() > 0.4) {
        const sx = x + (rand() - 0.5) * 2.6;
        const sz = z + (rand() - 0.5) * 2.6;
        if (isSpotClear(sx, sz, 1.8, 1.35, 0.45)) {
          understoryShrubs.push(makeSpec(sx, y, sz, 0.82 + rand() * 0.5, 0.04));
        }
      }
    } else {
      const r = rand();
      if (r < 0.54) mountainPines.push(makeSpec(x, y, z, 0.58 + rand() * 0.36, 0.025));
      else if (r < 0.8) courtyardCypresses.push(makeSpec(x, y, z, 0.85 + rand() * 0.38, 0.02));
      else courtyardGinkgos.push(makeSpec(x, y, z, 0.84 + rand() * 0.38, 0.02));
    }
  }

  // Dense 3-tier mountain forest lining the curving VR21 ancient trail BELOW treeline (Y <= 36m),
  // opening cleanly into bare rocky ridge & cloud-sea panorama near the 58m summit peak!
  const vr21Trail = bundle.activeRoads.find((r) => r.id === "VR21");
  if (vr21Trail) {
    const trailPts = getSmoothedVr21Points().map((p) => [p.x, p.y, p.z] as [number, number, number]);
    const tooCloseToTrail = (tx: number, tz: number, minDist: number) => {
      for (let j = 0; j < trailPts.length - 1; j++) {
        const p0 = trailPts[j];
        const p1 = trailPts[j + 1];
        const ddx = p1[0] - p0[0];
        const ddz = p1[2] - p0[2];
        const lsq = ddx * ddx + ddz * ddz;
        const tt = lsq > 1e-4 ? Math.max(0, Math.min(1, ((tx - p0[0]) * ddx + (tz - p0[2]) * ddz) / lsq)) : 0;
        if (Math.hypot(tx - (p0[0] + tt * ddx), tz - (p0[2] + tt * ddz)) < minDist) return true;
      }
      return false;
    };

    for (let i = 0; i < trailPts.length - 1; i++) {
      const a = trailPts[i];
      const b = trailPts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 0.35) continue;
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const count = 1;

      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const cx = a[0] + dx * t;
        const cz = a[2] + dz * t;
        const cy = a[1] + (b[1] - a[1]) * t;

        for (const side of [-1, 1] as const) {
          // Tier 1: mossy boulders along full ridge; ferns/shrubs only below treeline!
          const shDist = 2.0 + rand() * 0.85;
          const sx = cx + nx * side * shDist;
          const sz = cz + nz * side * shDist;
          if (sz >= -222.5 && !tooCloseToTrail(sx, sz, 1.85) && isClearOfPerimeterWall(sx, sz, 0.35)) {
            if (cy <= V93_SUMMIT_TREELINE_MAX_Y && isBelowSummitTreeline(sx, sz)) {
              understoryShrubs.push(makeSpec(sx, cy - 0.14, sz, 0.96 + rand() * 0.58, 0.05));
            }
            trailRockSpots.push({
              x: cx + nx * side * (1.88 + rand() * 0.45),
              y: cy - 0.44,
              z: cz + nz * side * (1.88 + rand() * 0.45),
              s: 0.55 + rand() * 0.58,
            });
          }

          // Tier 2: cathedral pines & firs lining the winding trail BELOW treeline (Y <= 36m)
          const trDist = 3.6 + rand() * 2.5;
          const tx = cx + nx * side * trDist;
          const tz = cz + nz * side * trDist;
          if (
            Math.hypot(tx - 0, tz + 145.9) >= 5.0 &&
            !tooCloseToTrail(tx, tz, 3.35) &&
            isClearOfPerimeterWall(tx, tz, 0.5) &&
            isBelowSummitTreeline(tx, tz) &&
            isClearOfExtraPagodas(tx, tz, 2.0) &&
            cy <= V93_SUMMIT_TREELINE_MAX_Y
          ) {
            const terrY = heightFn(tx, tz);
            const ty = Math.min(cy - 1.0, terrY + 0.18);
            const trunkBoost = Math.max(1.0, Math.min(1.35, (cy - ty) / 14.0));
            if (rand() > 0.42) {
              mountainPines.push(makeSpec(tx, ty, tz, (0.82 + rand() * 0.42) * trunkBoost, 0.02));
            } else {
              alpineFirs.push(makeSpec(tx, ty, tz, (0.78 + rand() * 0.44) * trunkBoost, 0.02));
            }
            colliders.push({
              id: `COL_TREE_VR21_${i}_${k}_${side}`,
              minX: tx - 0.34,
              maxX: tx + 0.34,
              minZ: tz - 0.34,
              maxZ: tz + 0.34,
              minY: ty,
              maxY: cy + 4.5,
              kind: "tree",
            });
          }

          // Tier 3: deep surrounding valley conifers below treeline (leaves upper peak soaring into clouds)
          const farDist = 7.2 + rand() * 9.0;
          const fx = cx + nx * side * farDist;
          const fz = cz + nz * side * farDist;
          if (
            fz >= -214 &&
            !tooCloseToTrail(fx, fz, 4.0) &&
            isClearOfPerimeterWall(fx, fz, 0.55) &&
            isBelowSummitTreeline(fx, fz) &&
            isClearOfExtraPagodas(fx, fz, 2.0)
          ) {
            const fy = heightFn(fx, fz);
            if (rand() > 0.35) {
              alpineFirs.push(makeSpec(fx, fy, fz, 0.88 + rand() * 0.55, 0.02));
            } else {
              mountainPines.push(makeSpec(fx, fy, fz, 0.82 + rand() * 0.48, 0.025));
            }
          }
        }
      }
    }
  }

  // Ancient landmark heritage trees (`古松`/`古银杏`, 1.48–1.72×) framing core forecourts & Western Courtyard
  const heritageSpots: Array<{ x: number; z: number; kind: "ginkgo" | "pine"; s: number }> = [
    { x: -25.0, z: 108.0, kind: "ginkgo", s: 1.56 },
    { x: 25.0, z: 108.0, kind: "ginkgo", s: 1.54 },
    { x: -35.5, z: 48.0, kind: "pine", s: 1.62 },
    { x: 35.5, z: 48.0, kind: "pine", s: 1.6 },
    { x: -102.5, z: -3.0, kind: "ginkgo", s: 1.64 },
    { x: -102.5, z: 30.0, kind: "pine", s: 1.58 },
    { x: -148.0, z: 2.0, kind: "pine", s: 1.52 },
  ];
  for (const hs of heritageSpots) {
    if (!isSpotClear(hs.x, hs.z, 2.4, 2.6, 0.9)) continue;
    const hy = heightFn(hs.x, hs.z);
    if (hs.kind === "ginkgo") {
      courtyardGinkgos.push(makeSpec(hs.x, hy, hs.z, hs.s, 0.015));
    } else {
      courtyardPines.push(makeSpec(hs.x, hy, hs.z, hs.s, 0.015));
    }
    colliders.push({
      id: `COL_HERITAGE_${Math.round(hs.x)}_${Math.round(hs.z)}`,
      minX: hs.x - 0.52,
      maxX: hs.x + 0.52,
      minZ: hs.z - 0.52,
      maxZ: hs.z + 0.52,
      minY: hy,
      maxY: hy + 6.5,
      kind: "tree",
    });
  }

  // Serene bamboo screen pockets framing the dispersed Western Living Courtyard (#16, #17, #22, #33)
  for (const bx of [-182, -196, -220, -248, -286, -320]) {
    for (const bz of [-42, -4, 34, 68]) {
      const rx = bx + (rand() - 0.5) * 3.5;
      const rz = bz + (rand() - 0.5) * 3.5;
      if (isSpotClear(rx, rz, 2.2, 2.2, 0.8)) {
        bambooClumps.push(makeSpec(rx, heightFn(rx, rz), rz, 0.98 + rand() * 0.44, 0.05));
      }
    }
  }

  // Deep Secluded East Retreat Forest (`静修院林`): lush multi-tier bamboo, pines, cypresses, firs, ginkgos & shrubs
  // enveloping #28M and every #28S01–#28S10 cottage so each hut sits deep in woods with sightlines fully screened!
  const retreatCottages = bundle.entities.filter((e) => e.id.startsWith("#28S"));
  const retreatHall = bundle.entities.find((e) => e.id === "#28M");
  const isRetreatSpotClear = (
    x: number,
    z: number,
    bldgPad: number,
    roadClearM: number,
    minTreeSpacingM: number,
    existing: V74TreeInstanceSpec[],
  ): boolean => {
    if (!isClearOfPerimeterWall(x, z, 0.55)) return false;
    if (!isBelowSummitTreeline(x, z)) return false;
    for (const fp of footprints) {
      if (
        x >= fp.stMinX - bldgPad &&
        x <= fp.stMaxX + bldgPad &&
        z >= fp.stMinZ - bldgPad &&
        z <= fp.stMaxZ + bldgPad
      ) {
        return false;
      }
    }
    if (isTooCloseToActiveRoads(x, z, roadClearM)) return false;
    // Keep #28M main front approach apron clear
    if (x >= 63.0 + ex - 1.5 && x <= 74.0 + ex + 1.5 && z >= 40.0 && z <= 48.0) return false;
    // Keep SPUR_#28S01 and SPUR_#28S02 door spurs clear
    if (x >= 189.0 && x <= 195.0 && z >= -9.0 && z <= 4.0) return false;
    if (x >= 182.0 && x <= 195.0 && z >= 72.5 && z <= 107.0) return false;
    // Keep SPUR_EAST_COTTAGE_MID corridor clear
    if (x >= 261.2 && x <= 266.8 && z >= -2.5 && z <= 103.5) return false;
    // Keep trunks cleanly off the secluded retreat enclosure wall (x=175/306, z=-24/114)
    if (Math.abs(x - 175.0) < 2.2 && z >= -26 && z <= 116) return false;
    if (Math.abs(x - 306.0) < 2.2 && z >= -26 && z <= 116) return false;
    if (Math.abs(z + 24.0) < 2.2 && x >= 173 && x <= 308) return false;
    if (Math.abs(z - 114.0) < 2.2 && x >= 173 && x <= 308) return false;
    // Prevent trunk crowding within the dense retreat woodland
    const spSq = minTreeSpacingM * minTreeSpacingM;
    for (let i = existing.length - 1; i >= Math.max(0, existing.length - 1200); i--) {
      const dx = existing[i].x - x;
      const dz = existing[i].z - z;
      if (dx * dx + dz * dz < spSq) return false;
    }
    return true;
  };
  const allRetreatPlaced: V74TreeInstanceSpec[] = [];
  const plantRetreatFlora = (
    x: number,
    z: number,
    preferTallScreen: boolean,
    roadClearM: number,
    bldgPad: number,
    minSpacing: number,
    addCollider = false,
    compact = true,
  ) => {
    if (!isRetreatSpotClear(x, z, bldgPad, roadClearM, minSpacing, allRetreatPlaced)) return false;
    const y = heightFn(x, z);
    if (y < -0.1) return false;
    const r = rand();
    let spec: V74TreeInstanceSpec;
    if (compact) {
      // Compact, slender, ultra-dense woodland trees & emerald bamboo (`树不在高、粗，在数量和密度`)
      if (r < 0.38) {
        spec = makeSpec(x, y, z, 0.62 + rand() * 0.42, 0.055);
        bambooClumps.push(spec);
      } else if (r < 0.62) {
        spec = makeSpec(x, y, z, 0.56 + rand() * 0.32, 0.028);
        courtyardCypresses.push(spec);
      } else if (r < 0.82) {
        spec = makeSpec(x, y, z, 0.46 + rand() * 0.28, 0.026);
        mountainPines.push(spec);
      } else if (r < 0.92) {
        spec = makeSpec(x, y, z, 0.52 + rand() * 0.28, 0.022);
        courtyardGinkgos.push(spec);
      } else {
        spec = makeSpec(x, y, z, 0.48 + rand() * 0.28, 0.022);
        alpineFirs.push(spec);
      }
    } else if (preferTallScreen) {
      if (r < 0.34) {
        spec = makeSpec(x, y, z, 1.05 + rand() * 0.35, 0.05);
        bambooClumps.push(spec);
      } else if (r < 0.60) {
        spec = makeSpec(x, y, z, 0.88 + rand() * 0.32, 0.025);
        courtyardCypresses.push(spec);
      } else if (r < 0.84) {
        spec = makeSpec(x, y, z, 0.78 + rand() * 0.30, 0.025);
        mountainPines.push(spec);
      } else if (r < 0.94) {
        spec = makeSpec(x, y, z, 0.84 + rand() * 0.28, 0.02);
        courtyardGinkgos.push(spec);
      } else {
        spec = makeSpec(x, y, z, 0.80 + rand() * 0.30, 0.02);
        alpineFirs.push(spec);
      }
    } else {
      if (r < 0.42) {
        spec = makeSpec(x, y, z, 0.72 + rand() * 0.38, 0.05);
        bambooClumps.push(spec);
      } else if (r < 0.68) {
        spec = makeSpec(x, y, z, 0.58 + rand() * 0.32, 0.025);
        mountainPines.push(spec);
      } else if (r < 0.86) {
        spec = makeSpec(x, y, z, 0.64 + rand() * 0.30, 0.02);
        courtyardCypresses.push(spec);
      } else {
        spec = makeSpec(x, y, z, 0.66 + rand() * 0.28, 0.02);
        courtyardGinkgos.push(spec);
      }
    }
    allRetreatPlaced.push(spec);
    if (addCollider) {
      colliders.push({
        id: `COL_RETREAT_${Math.round(x * 10)}_${Math.round(z * 10)}`,
        minX: x - 0.32,
        maxX: x + 0.32,
        minZ: z - 0.32,
        maxZ: z + 0.32,
        minY: y,
        maxY: y + 4.8,
        kind: "tree",
      });
    }
    // Companion understory fern/shrub sealing eye-level gaps beneath slender tree crowns
    if (rand() > 0.16) {
      const sa = rand() * Math.PI * 2;
      const sx = x + Math.cos(sa) * (0.95 + rand() * 1.25);
      const sz = z + Math.sin(sa) * (0.95 + rand() * 1.25);
      if (
        !isTooCloseToActiveRoads(sx, sz, 0.92) &&
        isRetreatSpotClear(sx, sz, 0.75, 0.92, 0.0, [])
      ) {
        understoryShrubs.push(makeSpec(sx, heightFn(sx, sz), sz, 0.72 + rand() * 0.52, 0.045));
      }
    }
    return true;
  };

  // Layer 1: Dense multi-row privacy curtains directly around EVERY #28S cottage (all sides except south door!)
  for (const cot of retreatCottages) {
    const [cx, , cz] = cot.anchor;
    // Inner dense ring (5.6–7.4m) — compact bamboo & cypress immediately wrapping each hut
    for (let k = 0; k < 20; k++) {
      const ang = (k / 20) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const rx = cx + Math.cos(ang) * (5.6 + rand() * 1.9);
      const rz = cz + Math.sin(ang) * (5.2 + rand() * 1.8);
      if (rz > cz + 2.8 && Math.abs(rx - cx) < 2.5) continue;
      plantRetreatFlora(rx, rz, true, 1.62, 1.0, 1.78, k % 5 === 0, true);
    }
    // Outer lush canopy ring (8.4–13.8m) — dense slender pines, firs, cypresses & bamboo closing sightlines
    for (let k = 0; k < 26; k++) {
      const ang = (k / 26) * Math.PI * 2 + 0.14 + (rand() - 0.5) * 0.16;
      const rx = cx + Math.cos(ang) * (8.4 + rand() * 5.2);
      const rz = cz + Math.sin(ang) * (8.0 + rand() * 5.0);
      if (rz > cz + 3.0 && Math.abs(rx - cx) < 2.2) continue;
      plantRetreatFlora(rx, rz, true, 1.65, 1.25, 1.88, k % 6 === 0, true);
    }
  }

  // Layer 2: Explicit sightline-blocking forest belts between EVERY pair of adjacent retreat cottages & #28M!
  const sightlinePairs: Array<[number, number, number, number]> = retreatCottages.flatMap((a, idx) => {
    const list: Array<[number, number, number, number]> = [];
    for (let j = idx + 1; j < retreatCottages.length; j++) {
      const b = retreatCottages[j];
      const d = Math.hypot(a.anchor[0] - b.anchor[0], a.anchor[2] - b.anchor[2]);
      if (d <= 62) list.push([a.anchor[0], a.anchor[2], b.anchor[0], b.anchor[2]]);
    }
    if (retreatHall) {
      const dm = Math.hypot(a.anchor[0] - retreatHall.anchor[0], a.anchor[2] - retreatHall.anchor[2]);
      if (dm <= 72) list.push([a.anchor[0], a.anchor[2], retreatHall.anchor[0], retreatHall.anchor[2]]);
    }
    return list;
  });
  for (const [ax, az, bx, bz] of sightlinePairs) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 12) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const steps = Math.max(3, Math.floor(len / 5.2));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const mx = ax + dx * t;
      const mz = az + dz * t;
      for (const lat of [-4.6, -2.3, 0, 2.3, 4.6]) {
        const px = mx + nx * lat + (rand() - 0.5) * 1.5;
        const pz = mz + nz * lat + (rand() - 0.5) * 1.5;
        plantRetreatFlora(px, pz, true, 1.65, 1.35, 1.95, Math.abs(lat) < 0.5 && rand() > 0.72, true);
      }
    }
  }

  // Layer 3: Ultra-dense slender retreat garden infill (`静修院林` walled interior x=177..304, z=-22..112)
  for (let gx = 177.2; gx <= 303.8; gx += 2.6) {
    for (let gz = -21.8; gz <= 111.8; gz += 2.6) {
      const rx = gx + (rand() - 0.5) * 1.9;
      const rz = gz + (rand() - 0.5) * 1.9;
      plantRetreatFlora(rx, rz, false, 1.48, 0.95, 1.52, rand() > 0.91, true);
    }
  }
  // Outer wooded east slope backing behind the retreat wall (`x=309..356`)
  for (let gx = 309; gx <= 356; gx += 6.2) {
    for (let gz = -28; gz <= 134; gz += 6.2) {
      const rx = gx + (rand() - 0.5) * 4.0;
      const rz = gz + (rand() - 0.5) * 4.0;
      plantRetreatFlora(rx, rz, true, 1.8, 2.0, 3.4, false, false);
    }
  }

  // Layer 4: Dense double-sided woodland & bamboo framing BOTH sides of EVERY winding path (`曲径两旁`)
  const retreatPathSegments: Array<{ ax: number; az: number; bx: number; bz: number; hw: number }> = [];
  for (const r of bundle.activeRoads) {
    const hw = Math.max(1.0, r.widthM * 0.5);
    for (let i = 0; i < r.waypoints.length - 1; i++) {
      const ax = r.waypoints[i][0];
      const az = r.waypoints[i][2];
      const bx = r.waypoints[i + 1][0];
      const bz = r.waypoints[i + 1][2];
      if (
        Math.max(ax, bx) >= 174 &&
        Math.min(ax, bx) <= 307 &&
        Math.max(az, bz) >= -25 &&
        Math.min(az, bz) <= 115
      ) {
        retreatPathSegments.push({ ax, az, bx, bz, hw });
      }
    }
  }
  // Include SPUR_EAST_COTTAGE_MID north-south footpath
  retreatPathSegments.push({ ax: 264.0, az: -1.0, bx: 264.0, bz: 102.0, hw: 1.15 });

  for (const seg of retreatPathSegments) {
    const dx = seg.bx - seg.ax;
    const dz = seg.bz - seg.az;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) continue;
    const nx = -dz / len;
    const nz = dx / len;
    const stepCount = Math.max(1, Math.floor(len / 1.35));
    for (let s = 0; s <= stepCount; s++) {
      const t = (s + (rand() - 0.5) * 0.35) / Math.max(1, stepCount);
      if (t < 0 || t > 1) continue;
      const cx = seg.ax + dx * t;
      const cz = seg.az + dz * t;
      if (cx < 177.2 || cx > 303.8 || cz < -21.8 || cz > 111.8) continue;
      for (const side of [-1, 1] as const) {
        // Immediate lush border along winding path edge: bamboo clumps & low ferns/shrubs (safely past sweepClear!)
        const innerLat = seg.hw + 1.18 + rand() * 0.38;
        const ix = cx + nx * side * innerLat;
        const iz = cz + nz * side * innerLat;
        if (
          isRetreatSpotClear(ix, iz, 0.85, 1.14, 1.15, allRetreatPlaced)
        ) {
          const iy = heightFn(ix, iz);
          if (iy >= -0.1) {
            if (rand() < 0.58) {
              const bSpec = makeSpec(ix, iy, iz, 0.58 + rand() * 0.36, 0.055);
              bambooClumps.push(bSpec);
              allRetreatPlaced.push(bSpec);
            } else {
              understoryShrubs.push(makeSpec(ix, iy, iz, 0.72 + rand() * 0.50, 0.045));
            }
          }
        }
        // Dense main pathside band of slender pines, cypresses, ginkgos & firs right beside the path (`hw + 1.56..2.68m`)
        const midLat = seg.hw + 1.56 + rand() * 1.1;
        const mx = cx + nx * side * midLat;
        const mz = cz + nz * side * midLat;
        plantRetreatFlora(mx, mz, false, 1.48, 0.9, 1.38, s % 6 === 0 && side === 1, true);
        // Staggered second backing row closing every visual gap along the curved corridor (`hw + 2.75..4.45m`)
        const outLat = seg.hw + 2.75 + rand() * 1.7;
        const ox = cx + nx * side * outLat;
        const oz = cz + nz * side * outLat;
        plantRetreatFlora(ox, oz, false, 1.55, 1.05, 1.48, false, true);
      }
    }
  }

  // Grounded mossy granite boulders & rocky outcrops along VR21 embankment shoulders
  if (trailRockSpots.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(0.68, 1);
    geometries.push(rockGeo);
    const rockInst = new THREE.InstancedMesh(rockGeo, mats.rockStone, trailRockSpots.length);
    const rDummy = new THREE.Object3D();
    trailRockSpots.forEach((rk, i) => {
      rDummy.position.set(rk.x, rk.y + rk.s * 0.12, rk.z);
      rDummy.rotation.set(rand() * 0.35, rand() * Math.PI * 2, rand() * 0.35);
      rDummy.scale.set(rk.s * 1.45, rk.s * 0.78, rk.s * 1.18);
      rDummy.updateMatrix();
      rockInst.setMatrixAt(i, rDummy.matrix);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);
  }

  // Final global road/plaza/doorway safety sweep over ALL 7 botanical arrays & tree colliders:
  // Guarantees ZERO trunks, roots, shrubs, bamboo, or low canopies intrude into any road/spur/plaza/stair on reload!
  const sweepClear = (list: V74TreeInstanceSpec[], minRoadClearM: number, minWalkBoxPadM: number) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const sp = list[i];
      if (
        hitsAnyWalkSurface(sp.x, sp.z, minWalkBoxPadM) ||
        isTooCloseToActiveRoads(sp.x, sp.z, minRoadClearM) ||
        distToVr21Centerline(sp.x, sp.z) < minWalkBoxPadM
      ) {
        list.splice(i, 1);
      }
    }
  };
  sweepClear(mountainPines, 1.55, 1.45);
  sweepClear(alpineFirs, 1.55, 1.45);
  sweepClear(courtyardPines, 1.4, 1.35);
  sweepClear(courtyardGinkgos, 1.4, 1.35);
  sweepClear(courtyardCypresses, 1.35, 1.3);
  sweepClear(bambooClumps, 1.15, 1.05);
  sweepClear(understoryShrubs, 0.85, 0.72);
  for (let i = colliders.length - 1; i >= 0; i--) {
    const c = colliders[i];
    if (c.kind !== "tree") continue;
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    if (hitsAnyWalkSurface(cx, cz, 1.25) || distToVr21Centerline(cx, cz) < 1.25) {
      colliders.splice(i, 1);
    }
  }

  const totalTreeCount =
    mountainPines.length +
    alpineFirs.length +
    courtyardPines.length +
    courtyardGinkgos.length +
    courtyardCypresses.length +
    bambooClumps.length +
    understoryShrubs.length;

  // Browser: mount genuine mature V7.4/V8.1.2 botanical LOD foliage species with wind sway!
  let bambooCulmMatRef: THREE.MeshStandardMaterial | null = null;
  // Headless Node tests (no document canvas): safely skip texture drawing.
  if (typeof document !== "undefined") {
    const maxAniso = Math.max(2, mats.terrain.map?.anisotropy ?? 4);
    const foliageTex = createV74FoliageTextureSet(maxAniso, ownedTextures);
    const treeLodGeos = buildAllTreeLodGeometries();

    const makeAlphaPair = (
      tex: THREE.CanvasTexture,
      roughness: number,
      windAmp: number,
      tag: string,
    ) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness,
        metalness: 0.02,
      });
      const depthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: tex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
      });
      injectWindSwayOnBeforeCompile(mat, windAmp, tag);
      injectWindSwayOnBeforeCompile(depthMat, windAmp, `${tag}-d`);
      ownedMaterials.push(mat, depthMat);
      return { mat, depthMat };
    };

    const pinePair = makeAlphaPair(foliageTex.pineNeedle, 0.86, 0.14, "v92-pine");
    const firPair = makeAlphaPair(foliageTex.firSprig, 0.88, 0.13, "v92-fir");
    const cypressPair = makeAlphaPair(foliageTex.cypressFan, 0.86, 0.12, "v92-cypress");
    const ginkgoPair = makeAlphaPair(foliageTex.ginkgoLeaf, 0.78, 0.18, "v92-ginkgo");
    const bambooPair = makeAlphaPair(foliageTex.bambooLeaf, 0.78, 0.24, "v92-bamboo");
    const shrubPair = makeAlphaPair(foliageTex.shrubFern, 0.84, 0.12, "v92-shrub");

    const barkMat =
      mats.v74Pool?.base.cypressBark ??
      mats.pineTrunk;
    const ginkgoBarkMat = new THREE.MeshStandardMaterial({
      color: 0x8b8376,
      map: foliageTex.ginkgoBark,
      roughness: 0.88,
    });
    const bambooCulmMat = new THREE.MeshStandardMaterial({
      color: 0x4f7e42,
      roughness: 0.68,
      metalness: 0.04,
    });
    bambooCulmMatRef = bambooCulmMat;
    injectWindSwayOnBeforeCompile(bambooCulmMat, 0.14, "v92-bamboo-culm");
    ownedMaterials.push(ginkgoBarkMat, bambooCulmMat);

    const mountSpecies = (
      specs: V74TreeInstanceSpec[],
      geos: (typeof treeLodGeos)["mountainPine"],
      trunkMat: THREE.Material,
      pair: { mat: THREE.Material; depthMat: THREE.Material },
      prefix: string,
      colorFn: (tint: number, target: THREE.Color) => void,
      seasonKind: V74TreeSeasonKind,
      castShadow = false,
    ) => {
      if (specs.length === 0) return;
      const handle = createV74TreeLodSpecies(
        specs,
        geos,
        trunkMat,
        pair.mat,
        pair.depthMat,
        (sp, col) => colorFn(sp.tint, col),
        prefix,
        castShadow,
        geometries,
        seasonKind,
      );
      group.add(handle.group);
      treeLodHandles.push(handle);
    };

    mountSpecies(
      mountainPines,
      treeLodGeos.mountainPine,
      barkMat,
      pinePair,
      "v92-mtn-pine",
      (t, col) => col.setRGB(0.24 + t * 0.08, 0.39 + t * 0.1, 0.23 + t * 0.05),
      "evergreen",
    );
    mountSpecies(
      alpineFirs,
      treeLodGeos.alpineFir,
      barkMat,
      firPair,
      "v92-alpine-fir",
      (t, col) => col.setRGB(0.2 + t * 0.07, 0.34 + t * 0.09, 0.24 + t * 0.05),
      "evergreen",
    );
    mountSpecies(
      courtyardPines,
      treeLodGeos.courtyardPine,
      barkMat,
      pinePair,
      "v92-court-pine",
      (t, col) => col.setRGB(0.25 + t * 0.08, 0.4 + t * 0.1, 0.23 + t * 0.06),
      "evergreen",
      false,
    );
    mountSpecies(
      courtyardCypresses,
      treeLodGeos.courtyardCypress,
      barkMat,
      cypressPair,
      "v92-court-cypress",
      (t, col) => col.setRGB(0.22 + t * 0.08, 0.38 + t * 0.1, 0.25 + t * 0.06),
      "evergreen",
      false,
    );
    mountSpecies(
      courtyardGinkgos,
      treeLodGeos.courtyardGinkgo,
      ginkgoBarkMat,
      ginkgoPair,
      "v92-court-ginkgo",
      (t, col) => col.setRGB(0.56 + t * 0.16, 0.54 + t * 0.12, 0.21 + t * 0.06),
      "deciduous",
      false,
    );
    mountSpecies(
      bambooClumps,
      treeLodGeos.bambooClump,
      bambooCulmMat,
      bambooPair,
      "v92-east-bamboo",
      (t, col) => col.setRGB(0.32 + t * 0.08, 0.52 + t * 0.11, 0.28 + t * 0.06),
      "bamboo",
    );
    mountSpecies(
      understoryShrubs,
      treeLodGeos.understoryShrub,
      barkMat,
      shrubPair,
      "v92-trail-shrub",
      (t, col) => col.setRGB(0.26 + t * 0.09, 0.42 + t * 0.12, 0.22 + t * 0.06),
      "shrub",
    );
  }

  // Pre-seed initial LOD buckets once at startup so frame 1 doesn't render uninitialized/empty canopies
  let lastLodX = Infinity;
  let lastLodY = Infinity;
  let lastLodZ = Infinity;
  let lastCamX = 0;
  let lastCamY = 2;
  let lastCamZ = 188;
  const updateLod = (camX: number, camY: number, camZ: number) => {
    lastCamX = camX;
    lastCamY = camY;
    lastCamZ = camZ;
    const dx = camX - lastLodX;
    const dy = camY - lastLodY;
    const dz = camZ - lastLodZ;
    if (dx * dx + dy * dy + dz * dz < 2.25) return; // skip when camera moved < 1.5m
    lastLodX = camX;
    lastLodY = camY;
    lastLodZ = camZ;
    for (let i = 0; i < treeLodHandles.length; i++) {
      if (treeLodHandles[i].update(camX, camY, camZ, true)) {
        // Frozen v74TreePrototypes only sets instanceColor.needsUpdate on frame 1 or season change;
        // force upload after LOD bucket repacking so newly near trees/shrubs never read stale [0,0,0] black!
        treeLodHandles[i].group.traverse((obj) => {
          const im = obj as THREE.InstancedMesh;
          if (im.isInstancedMesh && im.instanceColor && im.count > 0) {
            im.instanceColor.needsUpdate = true;
          }
        });
      }
    }
  };
  updateLod(0, 2, 188);

  const colWinterValley = new THREE.Color(0x9b865c);
  const colWinterForest = new THREE.Color(0x7a6948);
  const colWinterOuter = new THREE.Color(0x6d5f46);
  const colWinterRock = new THREE.Color(0x928e85);
  const colWinterPond = new THREE.Color(0x3a4347);
  const colAutumnValley = new THREE.Color(0x9c8956);
  const colAutumnForest = new THREE.Color(0x6e6343);
  const colAutumnOuter = new THREE.Color(0x61573b);
  const colSnowTint = new THREE.Color(0xdde6f0);
  const tmpTerrainCol = new THREE.Color();

  let lastSeasonKey = "summer|0.00";
  const setSeasonState = (
    season: "spring" | "summer" | "autumn" | "winter",
    snowCover: number,
  ) => {
    const quantizedSnow = Math.round(Math.max(0, Math.min(1, snowCover)) * 20) / 20;
    const key = `${season}|${quantizedSnow.toFixed(2)}`;
    if (key === lastSeasonKey) return;
    lastSeasonKey = key;

    // 1. Update shared terrain material map (swap to dry ochre-brown winter earth/grass texture)
    const desiredMap =
      season === "winter" && winterTerrainMap
        ? winterTerrainMap
        : season === "autumn" && autumnTerrainMap
          ? autumnTerrainMap
          : baseTerrainMap;
    if (mats.terrain.map !== desiredMap) {
      mats.terrain.map = desiredMap;
      mats.terrain.needsUpdate = true;
    }
    mats.terrain.color.setHex(0xffffff);

    // 2. Update all 48 terrain chunk vertex colors so ground, mountain walls, and slopes match season
    const snowMix = season === "winter" ? Math.min(0.62, quantizedSnow * 0.62) : 0;
    for (let ci = 0; ci < chunkColorStates.length; ci++) {
      const cs = chunkColorStates[ci];
      const arr = cs.attr.array as Float32Array;
      const base = cs.base;
      const kind = cs.kind;
      const rockMix = cs.rockMix;
      for (let vi = 0; vi < kind.length; vi++) {
        const o = vi * 3;
        const k = kind[vi];
        if (season === "summer") {
          arr[o] = base[o];
          arr[o + 1] = base[o + 1];
          arr[o + 2] = base[o + 2];
        } else if (season === "spring") {
          if (k === 3) {
            arr[o] = base[o];
            arr[o + 1] = base[o + 1];
            arr[o + 2] = base[o + 2];
          } else {
            const rm = rockMix[vi];
            const boost = 1 - rm;
            arr[o] = base[o] * (1 - boost * 0.05);
            arr[o + 1] = Math.min(1, base[o + 1] * (1 + boost * 0.07));
            arr[o + 2] = base[o + 2] * (1 - boost * 0.08);
          }
        } else if (season === "autumn") {
          if (k === 3) {
            tmpTerrainCol.setRGB(base[o], base[o + 1], base[o + 2]);
          } else if (k === 1) {
            tmpTerrainCol.copy(colAutumnValley);
          } else if (k === 2) {
            tmpTerrainCol.copy(colAutumnOuter);
          } else if (k === 4) {
            tmpTerrainCol.copy(colAutumnForest).lerp(colWinterRock, rockMix[vi]);
          } else {
            tmpTerrainCol.copy(colAutumnForest);
          }
          arr[o] = tmpTerrainCol.r;
          arr[o + 1] = tmpTerrainCol.g;
          arr[o + 2] = tmpTerrainCol.b;
        } else {
          // Winter: all mossy/green ground, hillsides, and mountain walls turn withered dry yellow-brown + light frost
          if (k === 3) {
            tmpTerrainCol.copy(colWinterPond);
          } else {
            if (k === 1) tmpTerrainCol.copy(colWinterValley);
            else if (k === 2) tmpTerrainCol.copy(colWinterOuter);
            else if (k === 4) tmpTerrainCol.copy(colWinterForest).lerp(colWinterRock, rockMix[vi]);
            else tmpTerrainCol.copy(colWinterForest);
            if (snowMix > 0.005) {
              tmpTerrainCol.lerp(colSnowTint, snowMix);
            }
          }
          arr[o] = tmpTerrainCol.r;
          arr[o + 1] = tmpTerrainCol.g;
          arr[o + 2] = tmpTerrainCol.b;
        }
      }
      cs.attr.needsUpdate = true;
    }

    // 3. Propagate to all LOD tree species and bamboo culms
    for (let i = 0; i < treeLodHandles.length; i++) {
      treeLodHandles[i].setSeasonState(season, quantizedSnow);
    }
    if (bambooCulmMatRef) {
      if (season === "spring") bambooCulmMatRef.color.setHex(0x5a8d46);
      else if (season === "summer") bambooCulmMatRef.color.setHex(0x4f7e42);
      else if (season === "autumn") bambooCulmMatRef.color.setHex(0x8d8944);
      else bambooCulmMatRef.color.setHex(0x9a8448);
    }
    // Force immediate repacking & instanceColor upload without waiting for player movement
    lastLodX = Infinity;
    lastLodY = Infinity;
    lastLodZ = Infinity;
    updateLod(lastCamX, lastCamY, lastCamZ);
  };

  return {
    group,
    sampler,
    colliders,
    totalChunks: GRID_COLS * GRID_ROWS,
    activeChunks,
    skirtChunks,
    boundaryWallLengthM,
    treeCount: totalTreeCount,
    updateLod,
    setSeasonState,
    dispose: () => {
      if (mats.terrain.map !== baseTerrainMap) {
        mats.terrain.map = baseTerrainMap;
        mats.terrain.needsUpdate = true;
      }
      geometries.forEach((g) => g.dispose());
      ownedTextures.forEach((t) => t.dispose());
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
}
