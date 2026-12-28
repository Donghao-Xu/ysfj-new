import * as THREE from "three";

export interface V92BatchResult {
  mergedCount: number;
  drawCallsBefore: number;
  drawCallsAfter: number;
  mergedGeometries: THREE.BufferGeometry[];
}

/**
 * Safely merges static Mesh children inside `root` grouped by material + shadow flags.
 * - Preserves InstancedMesh and any subtree contained in `excludeRoots`.
 * - Preserves plaques, unique materials, textures, and exact world transforms.
 * - Single-pass direct Float32Array merge (zero toNonIndexed/clone/mergeGeometries overhead).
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
  const normalMat = new THREE.Matrix3();
  let mergedCount = 0;
  let drawCallsRemoved = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) continue;

    // Collect valid meshes and compute exact merged vertex count in one pass
    const validMeshes: THREE.Mesh[] = [];
    let totalVerts = 0;
    let totalIndices = 0;
    let allIndexed = true;
    for (const m of bucket.meshes) {
      const geo = m.geometry;
      const posAttr = geo?.attributes?.position;
      if (!posAttr || posAttr.count === 0) continue;
      if (!geo.attributes.normal) {
        geo.computeVertexNormals();
      }
      validMeshes.push(m);
      if (geo.index && geo.index.count > 0) {
        totalVerts += posAttr.count;
        totalIndices += geo.index.count;
      } else {
        allIndexed = false;
        totalVerts += posAttr.count;
      }
    }
    if (validMeshes.length < 2) continue;

    // When every mesh in the bucket is indexed, preserve indexing (dramatically fewer vertices & RAM!)
    const merged = new THREE.BufferGeometry();
    if (allIndexed) {
      const outPos = new Float32Array(totalVerts * 3);
      const outNorm = new Float32Array(totalVerts * 3);
      const outUv = new Float32Array(totalVerts * 2);
      const outIdx =
        totalVerts > 65535
          ? new Uint32Array(totalIndices)
          : new Uint16Array(totalIndices);

      let vOff = 0;
      let iOff = 0;
      for (let mi = 0; mi < validMeshes.length; mi++) {
        const m = validMeshes[mi];
        const geo = m.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const norm = geo.attributes.normal as THREE.BufferAttribute;
        const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
        const idx = geo.index!;
        const vCount = pos.count;

        tmpMat.multiplyMatrices(invRoot, m.matrixWorld);
        const te = tmpMat.elements;
        normalMat.getNormalMatrix(tmpMat);
        const ne = normalMat.elements;

        const pa = pos.array as Float32Array;
        const na = norm.array as Float32Array;
        const ua = uv ? (uv.array as Float32Array) : null;
        const e0 = te[0], e1 = te[1], e2 = te[2], e4 = te[4], e5 = te[5], e6 = te[6];
        const e8 = te[8], e9 = te[9], e10 = te[10], e12 = te[12], e13 = te[13], e14 = te[14];
        const n0 = ne[0], n1 = ne[1], n2 = ne[2], n3 = ne[3], n4 = ne[4], n5 = ne[5];
        const n6 = ne[6], n7 = ne[7], n8 = ne[8];

        for (let k = 0; k < vCount; k++) {
          const k3 = k * 3;
          const x = pa[k3];
          const y = pa[k3 + 1];
          const z = pa[k3 + 2];
          const p3 = vOff * 3 + k3;
          outPos[p3] = e0 * x + e4 * y + e8 * z + e12;
          outPos[p3 + 1] = e1 * x + e5 * y + e9 * z + e13;
          outPos[p3 + 2] = e2 * x + e6 * y + e10 * z + e14;

          const nx = na[k3];
          const ny = na[k3 + 1];
          const nz = na[k3 + 2];
          let rnx = n0 * nx + n3 * ny + n6 * nz;
          let rny = n1 * nx + n4 * ny + n7 * nz;
          let rnz = n2 * nx + n5 * ny + n8 * nz;
          const nLenSq = rnx * rnx + rny * rny + rnz * rnz;
          if (nLenSq > 1e-16 && Math.abs(nLenSq - 1) > 1e-4) {
            const invL = 1 / Math.sqrt(nLenSq);
            rnx *= invL;
            rny *= invL;
            rnz *= invL;
          }
          outNorm[p3] = rnx;
          outNorm[p3 + 1] = rny;
          outNorm[p3 + 2] = rnz;

          if (ua) {
            const k2 = k * 2;
            const u2 = vOff * 2 + k2;
            outUv[u2] = ua[k2];
            outUv[u2 + 1] = ua[k2 + 1];
          }
        }

        const idxArr = idx.array;
        const iCount = idx.count;
        for (let k = 0; k < iCount; k++) {
          outIdx[iOff + k] = idxArr[k] + vOff;
        }
        vOff += vCount;
        iOff += iCount;
      }

      merged.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(outNorm, 3));
      merged.setAttribute("uv", new THREE.BufferAttribute(outUv, 2));
      merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
    } else {
      // Mixed or non-indexed bucket: expand directly into a single flat triangle stream
      let expandedVerts = 0;
      for (const m of validMeshes) {
        const geo = m.geometry;
        expandedVerts += geo.index ? geo.index.count : geo.attributes.position.count;
      }
      const outPos = new Float32Array(expandedVerts * 3);
      const outNorm = new Float32Array(expandedVerts * 3);
      const outUv = new Float32Array(expandedVerts * 2);

      let vOff = 0;
      for (let mi = 0; mi < validMeshes.length; mi++) {
        const m = validMeshes[mi];
        const geo = m.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const norm = geo.attributes.normal as THREE.BufferAttribute;
        const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
        const idx = geo.index;
        const count = idx ? idx.count : pos.count;

        tmpMat.multiplyMatrices(invRoot, m.matrixWorld);
        const te = tmpMat.elements;
        normalMat.getNormalMatrix(tmpMat);
        const ne = normalMat.elements;

        const pa = pos.array as Float32Array;
        const na = norm.array as Float32Array;
        const ua = uv ? (uv.array as Float32Array) : null;
        const ia = idx ? idx.array : null;
        const e0 = te[0], e1 = te[1], e2 = te[2], e4 = te[4], e5 = te[5], e6 = te[6];
        const e8 = te[8], e9 = te[9], e10 = te[10], e12 = te[12], e13 = te[13], e14 = te[14];
        const n0 = ne[0], n1 = ne[1], n2 = ne[2], n3 = ne[3], n4 = ne[4], n5 = ne[5];
        const n6 = ne[6], n7 = ne[7], n8 = ne[8];

        for (let k = 0; k < count; k++) {
          const srcIdx = ia ? ia[k] : k;
          const s3 = srcIdx * 3;
          const x = pa[s3];
          const y = pa[s3 + 1];
          const z = pa[s3 + 2];
          const p3 = (vOff + k) * 3;
          outPos[p3] = e0 * x + e4 * y + e8 * z + e12;
          outPos[p3 + 1] = e1 * x + e5 * y + e9 * z + e13;
          outPos[p3 + 2] = e2 * x + e6 * y + e10 * z + e14;

          const nx = na[s3];
          const ny = na[s3 + 1];
          const nz = na[s3 + 2];
          let rnx = n0 * nx + n3 * ny + n6 * nz;
          let rny = n1 * nx + n4 * ny + n7 * nz;
          let rnz = n2 * nx + n5 * ny + n8 * nz;
          const nLenSq = rnx * rnx + rny * rny + rnz * rnz;
          if (nLenSq > 1e-16 && Math.abs(nLenSq - 1) > 1e-4) {
            const invL = 1 / Math.sqrt(nLenSq);
            rnx *= invL;
            rny *= invL;
            rnz *= invL;
          }
          outNorm[p3] = rnx;
          outNorm[p3 + 1] = rny;
          outNorm[p3 + 2] = rnz;

          if (ua) {
            const s2 = srcIdx * 2;
            const u2 = (vOff + k) * 2;
            outUv[u2] = ua[s2];
            outUv[u2 + 1] = ua[s2 + 1];
          }
        }
        vOff += count;
      }

      merged.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
      merged.setAttribute("normal", new THREE.BufferAttribute(outNorm, 3));
      merged.setAttribute("uv", new THREE.BufferAttribute(outUv, 2));
    }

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
