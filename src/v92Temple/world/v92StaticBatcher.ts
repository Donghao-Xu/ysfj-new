import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface V92BatchResult {
  mergedCount: number;
  drawCallsBefore: number;
  drawCallsAfter: number;
  mergedGeometries: THREE.BufferGeometry[];
}

function normalizeForMerge(
  src: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
): THREE.BufferGeometry | null {
  if (!src.attributes.position || src.attributes.position.count === 0) return null;
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.applyMatrix4(worldMatrix);
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep strictly matching core attributes so mergeGeometries never fails on heterogeneous inputs
  for (const key of Object.keys(g.attributes)) {
    if (key !== "position" && key !== "normal" && key !== "uv") {
      g.deleteAttribute(key);
    }
  }
  // Ensure Float32Array backing for position/normal/uv
  for (const key of ["position", "normal", "uv"] as const) {
    const attr = g.attributes[key] as THREE.BufferAttribute;
    if (!(attr.array instanceof Float32Array)) {
      g.setAttribute(key, new THREE.BufferAttribute(new Float32Array(attr.array), attr.itemSize));
    }
  }
  return g;
}

/**
 * Safely merges static Mesh children inside `root` grouped by material + shadow flags.
 * - Preserves InstancedMesh and any subtree contained in `excludeRoots`.
 * - Preserves plaques, unique materials, textures, and exact world transforms.
 * - Dramatically reduces WebGL draw calls without hiding or removing a single polygon.
 */
export function batchStaticMeshesByMaterial(
  root: THREE.Group,
  excludeRoots: ReadonlySet<THREE.Object3D> = new Set(),
  label = "V92_BATCH",
): V92BatchResult {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (excludeRoots.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();
  let totalMeshesBefore = 0;

  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) return;
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (Array.isArray(mesh.material)) return;
    if (isExcluded(mesh)) return;
    totalMeshesBefore++;

    const mat = mesh.material;
    const key = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(mesh);
  });

  const batchGroup = new THREE.Group();
  batchGroup.name = label;
  const mergedGeometries: THREE.BufferGeometry[] = [];
  const tmpMat = new THREE.Matrix4();
  let mergedCount = 0;
  let drawCallsRemoved = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    const validMeshes: THREE.Mesh[] = [];
    for (const m of bucket.meshes) {
      tmpMat.multiplyMatrices(invRoot, m.matrixWorld);
      const norm = normalizeForMerge(m.geometry, tmpMat);
      if (norm) {
        geos.push(norm);
        validMeshes.push(m);
      }
    }
    if (geos.length < 2) {
      geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    mergedGeometries.push(merged);

    const batchedMesh = new THREE.Mesh(merged, bucket.material);
    batchedMesh.castShadow = bucket.castShadow;
    batchedMesh.receiveShadow = bucket.receiveShadow;
    batchedMesh.name = `${label}_${mergedGeometries.length}`;
    batchGroup.add(batchedMesh);

    for (const m of validMeshes) {
      m.parent?.remove(m);
    }
    mergedCount += validMeshes.length;
    drawCallsRemoved += validMeshes.length - 1;
  }

  if (batchGroup.children.length > 0) {
    root.add(batchGroup);
  }

  return {
    mergedCount,
    drawCallsBefore: totalMeshesBefore,
    drawCallsAfter: totalMeshesBefore - drawCallsRemoved,
    mergedGeometries,
  };
}
