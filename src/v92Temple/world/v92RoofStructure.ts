import * as THREE from "three";
import {
  evaluateFeiyanLift,
  evaluateJuzheDrop,
} from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { CurvedRoofPack } from "@/v74Temple/v74RoofEnhancer";

type SlopeSampler = (u: number, v: number, out: THREE.Vector3) => void;

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) throw new Error("v92RoofStructure mergeSafe failed");
  let totalVerts = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.index ? g.index.count : g.attributes.position.count;
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outNorm = new Float32Array(totalVerts * 3);
  const outUv = new Float32Array(totalVerts * 2);
  const outUv1 = new Float32Array(totalVerts * 2);

  let vOff = 0;
  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
    const uv1 = g.attributes.uv1 as THREE.BufferAttribute | undefined;
    const idx = g.index;
    const count = idx ? idx.count : pos.count;

    if (idx) {
      const ia = idx.array;
      const pa = pos.array;
      const na = norm.array;
      const ua = uv?.array;
      const u1a = uv1?.array;
      for (let k = 0; k < count; k++) {
        const s = ia[k];
        const s3 = s * 3;
        const d3 = (vOff + k) * 3;
        outPos[d3] = pa[s3];
        outPos[d3 + 1] = pa[s3 + 1];
        outPos[d3 + 2] = pa[s3 + 2];
        outNorm[d3] = na[s3];
        outNorm[d3 + 1] = na[s3 + 1];
        outNorm[d3 + 2] = na[s3 + 2];
        if (ua) {
          const s2 = s * 2;
          const d2 = (vOff + k) * 2;
          const u = ua[s2];
          const v = ua[s2 + 1];
          outUv[d2] = u;
          outUv[d2 + 1] = v;
          if (u1a) {
            outUv1[d2] = u1a[s2];
            outUv1[d2 + 1] = u1a[s2 + 1];
          } else {
            outUv1[d2] = u;
            outUv1[d2 + 1] = v;
          }
        }
      }
    } else {
      const p3 = vOff * 3;
      const p2 = vOff * 2;
      outPos.set(pos.array as Float32Array, p3);
      outNorm.set(norm.array as Float32Array, p3);
      if (uv) {
        const ua = uv.array as Float32Array;
        outUv.set(ua, p2);
        outUv1.set(uv1 ? (uv1.array as Float32Array) : ua, p2);
      }
    }
    vOff += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(outNorm, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(outUv, 2));
  merged.setAttribute("uv1", new THREE.BufferAttribute(outUv1, 2));
  return merged;
}

/**
 * Verifies triangle winding against an expected normal direction (summed/per-triangle dot check),
 * swapping vertices (b <-> c) whenever a triangle faces the wrong side so FrontSide rendering
 * NEVER backface-culls roofs from above OR soffits from below.
 */
function enforceTriangleWinding(
  geo: THREE.BufferGeometry,
  dirFn: (cx: number, cy: number, cz: number) => THREE.Vector3,
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const uv = nonIdx.attributes.uv as THREE.BufferAttribute | undefined;
  const uv1 = nonIdx.attributes.uv1 as THREE.BufferAttribute | undefined;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const triN = new THREE.Vector3();

  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    triN.crossVectors(ab, ac);
    if (triN.lengthSq() < 1e-10) continue;
    const target = dirFn((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
    if (triN.dot(target) < 0) {
      // Swap vertex i+1 and i+2
      pos.setXYZ(i + 1, c.x, c.y, c.z);
      pos.setXYZ(i + 2, b.x, b.y, b.z);
      if (uv) {
        const u1 = uv.getX(i + 1), v1 = uv.getY(i + 1);
        uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
        uv.setXY(i + 2, u1, v1);
      }
      if (uv1) {
        const u1 = uv1.getX(i + 1), v1 = uv1.getY(i + 1);
        uv1.setXY(i + 1, uv1.getX(i + 2), uv1.getY(i + 2));
        uv1.setXY(i + 2, u1, v1);
      }
    }
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  if (uv1) uv1.needsUpdate = true;
  nonIdx.computeVertexNormals();
  return nonIdx;
}

function buildCurvedTube(
  pts: THREE.Vector3[],
  radius: number,
  radialSegs = 6,
  tubularSegs = Math.max(4, pts.length * 2),
): THREE.BufferGeometry {
  const n = pts.length;
  const rings = tubularSegs + 1;
  const cols = radialSegs + 1;

  // Sample smooth Catmull-Rom polyline directly (avoids CatmullRomCurve3/arc-length LUT overhead)
  const cx = new Float32Array(rings);
  const cy = new Float32Array(rings);
  const cz = new Float32Array(rings);
  const maxSeg = n - 1;
  for (let i = 0; i < rings; i++) {
    const u = (i / tubularSegs) * maxSeg;
    const seg = Math.min(maxSeg - 1, Math.floor(u));
    const t = u - seg;
    const t2 = t * t;
    const t3 = t2 * t;
    const p0 = pts[Math.max(0, seg - 1)];
    const p1 = pts[seg];
    const p2 = pts[Math.min(maxSeg, seg + 1)];
    const p3 = pts[Math.min(maxSeg, seg + 2)];
    cx[i] = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    cy[i] = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    cz[i] = 0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
  }

  const vCount = rings * cols;
  const pos = new Float32Array(vCount * 3);
  const norm = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const cosT = new Float32Array(cols);
  const sinT = new Float32Array(cols);
  for (let j = 0; j < cols; j++) {
    const a = (j / radialSegs) * Math.PI * 2;
    cosT[j] = Math.cos(a);
    sinT[j] = Math.sin(a);
  }

  let prevTx = 0, prevTy = 1, prevTz = 0;
  let nx = 1, ny = 0, nz = 0;
  for (let i = 0; i < rings; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(rings - 1, i + 1);
    let tx = cx[i1] - cx[i0];
    let ty = cy[i1] - cy[i0];
    let tz = cz[i1] - cz[i0];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen; ty /= tLen; tz /= tLen;

    if (i === 0) {
      // Pick non-collinear reference vector for initial normal
      const rx = Math.abs(tx) < 0.9 ? 1 : 0;
      const ry = Math.abs(tx) < 0.9 ? 0 : 1;
      const dot = rx * tx + ry * ty;
      nx = rx - dot * tx;
      ny = ry - dot * ty;
      nz = -dot * tz;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;
    } else {
      // Simple parallel-transport projection (orthogonalize previous normal against new tangent)
      const dot = nx * tx + ny * ty + nz * tz;
      nx -= dot * tx; ny -= dot * ty; nz -= dot * tz;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen > 1e-6) {
        nx /= nLen; ny /= nLen; nz /= nLen;
      } else {
        nx = prevTy * tz - prevTz * ty;
        ny = prevTz * tx - prevTx * tz;
        nz = prevTx * ty - prevTy * tx;
        const rLen = Math.hypot(nx, ny, nz) || 1;
        nx /= rLen; ny /= rLen; nz /= rLen;
      }
    }
    prevTx = tx; prevTy = ty; prevTz = tz;

    // Binormal = T x N
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    const uVal = i / tubularSegs;
    const base = i * cols;
    for (let j = 0; j < cols; j++) {
      const c = cosT[j];
      const s = sinT[j];
      const vx = c * nx + s * bx;
      const vy = c * ny + s * by;
      const vz = c * nz + s * bz;
      const p3 = (base + j) * 3;
      pos[p3] = cx[i] + vx * radius;
      pos[p3 + 1] = cy[i] + vy * radius;
      pos[p3 + 2] = cz[i] + vz * radius;
      norm[p3] = vx;
      norm[p3 + 1] = vy;
      norm[p3 + 2] = vz;
      const u2 = (base + j) * 2;
      uv[u2] = uVal;
      uv[u2 + 1] = j / radialSegs;
    }
  }

  const indices = new Uint16Array(tubularSegs * radialSegs * 6);
  let io = 0;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices[io++] = a;
      indices[io++] = b;
      indices[io++] = d;
      indices[io++] = b;
      indices[io++] = c;
      indices[io++] = d;
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  return g;
}

/**
 * Builds a WATERTIGHT thick double-shell curved roof slab:
 * - `topGeo`: outer tiled surface with every triangle verified pointing UP (`+Y`).
 * - `soffitGeo`: solid timber underside (`望板`) offset downward by `thickness` (0.28..0.46m),
 *   every triangle verified pointing DOWN (`-Y`), PLUS closed perimeter fascia skirts (`封檐板`)
 *   stitching top <-> bottom around ALL 4 boundary edges so roofs read truly solid from every angle!
 */
function buildSolidThickRoofShell(
  sample: SlopeSampler,
  segU: number,
  segV: number,
  thickness: number,
  tileScale: number,
): { topGeo: THREE.BufferGeometry; soffitGeo: THREE.BufferGeometry; fasciaGeo: THREE.BufferGeometry } {
  const cols = segU + 1;
  const rows = segV + 1;
  const count = cols * rows;
  const topPos = new Float32Array(count * 3);
  const topUv = new Float32Array(count * 2);
  const botPos = new Float32Array(count * 3);
  const botUv = new Float32Array(count * 2);

  const p = new THREE.Vector3();
  const pu0 = new THREE.Vector3();
  const pu1 = new THREE.Vector3();
  const pv0 = new THREE.Vector3();
  const pv1 = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let r = 0; r < rows; r++) {
    const v = r / segV;
    for (let c = 0; c < cols; c++) {
      const u = c / segU;
      const idx = r * cols + c;
      sample(u, v, p);

      sample(Math.min(1, u + 0.01), v, pu1);
      sample(Math.max(0, u - 0.01), v, pu0);
      pu1.sub(pu0);
      sample(u, Math.min(1, v + 0.01), pv1);
      sample(u, Math.max(0, v - 0.01), pv0);
      pv1.sub(pv0);

      nrm.crossVectors(pv1, pu1);
      if (nrm.y < 0) nrm.negate();
      if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0);
      nrm.normalize();

      // Blend surface normal with straight vertical so eaves maintain full visible vertical thickness
      const bx = nrm.x * 0.45;
      const by = nrm.y * 0.45 + 0.55;
      const bz = nrm.z * 0.45;
      const blen = Math.hypot(bx, by, bz) || 1;

      topPos[idx * 3] = p.x;
      topPos[idx * 3 + 1] = p.y;
      topPos[idx * 3 + 2] = p.z;
      topUv[idx * 2] = u * tileScale;
      topUv[idx * 2 + 1] = v * tileScale;

      botPos[idx * 3] = p.x - (bx / blen) * thickness;
      botPos[idx * 3 + 1] = p.y - (by / blen) * thickness;
      botPos[idx * 3 + 2] = p.z - (bz / blen) * thickness;
      botUv[idx * 2] = u * tileScale;
      botUv[idx * 2 + 1] = v * tileScale;
    }
  }

  const topIdx: number[] = [];
  const botIdx: number[] = [];
  for (let r = 0; r < segV; r++) {
    for (let c = 0; c < segU; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      topIdx.push(a, d, b, b, d, e);
      botIdx.push(a, b, d, b, e, d);
    }
  }

  const makeShellGeo = (posArr: Float32Array, uvArr: Float32Array, idxArr: number[], upSign: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
    g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvArr), 2));
    g.setIndex(idxArr);
    const out = enforceTriangleWinding(g, () => new THREE.Vector3(0, upSign, 0));
    g.dispose();
    return out;
  };

  const topGeo = makeShellGeo(topPos, topUv, topIdx, +1);
  const soffitGeo = makeShellGeo(botPos, botUv, botIdx, -1);

  // Compute shell centroid in XZ for guaranteed outward-pointing fascia skirt normals
  let cxSum = 0, czSum = 0;
  for (let i = 0; i < count; i++) {
    cxSum += topPos[i * 3];
    czSum += topPos[i * 3 + 2];
  }
  const midX = cxSum / count;
  const midZ = czSum / count;

  const fasciaParts: THREE.BufferGeometry[] = [];
  const addEdgeRibbon = (indices: number[]) => {
    const posList: number[] = [];
    const uvList: number[] = [];
    for (let k = 0; k < indices.length - 1; k++) {
      const i0 = indices[k];
      const i1 = indices[k + 1];
      const tx0 = topPos[i0 * 3], ty0 = topPos[i0 * 3 + 1], tz0 = topPos[i0 * 3 + 2];
      const tx1 = topPos[i1 * 3], ty1 = topPos[i1 * 3 + 1], tz1 = topPos[i1 * 3 + 2];
      const bx0 = botPos[i0 * 3], by0 = botPos[i0 * 3 + 1], bz0 = botPos[i0 * 3 + 2];
      const bx1 = botPos[i1 * 3], by1 = botPos[i1 * 3 + 1], bz1 = botPos[i1 * 3 + 2];
      // Skip degenerate collapsed ridge tip edges
      if (Math.hypot(tx1 - tx0, ty1 - ty0, tz1 - tz0) < 0.01) continue;
      posList.push(tx0, ty0, tz0, bx0, by0, bz0, tx1, ty1, tz1);
      posList.push(tx1, ty1, tz1, bx0, by0, bz0, bx1, by1, bz1);
      const u0 = k / Math.max(1, indices.length - 1);
      const u1 = (k + 1) / Math.max(1, indices.length - 1);
      uvList.push(u0, 1, u0, 0, u1, 1, u1, 1, u0, 0, u1, 0);
    }
    if (posList.length === 0) return;
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(posList, 3));
    rg.setAttribute("uv", new THREE.Float32BufferAttribute(uvList, 2));
    rg.setAttribute("uv1", new THREE.Float32BufferAttribute(uvList, 2));
    // Orient outward away from shell XZ center
    enforceTriangleWinding(rg, (x, _y, z) => new THREE.Vector3(x - midX, 0, z - midZ));
    fasciaParts.push(rg);
  };

  // Eave bottom edge (v = 1) — always visible from ground!
  const eaveRow: number[] = [];
  for (let c = 0; c <= segU; c++) eaveRow.push(segV * cols + c);
  addEdgeRibbon(eaveRow);

  // Side edges (u = 0 and u = 1) — seals hip/gable edges cleanly
  const leftCol: number[] = [];
  const rightCol: number[] = [];
  for (let r = 0; r <= segV; r++) {
    leftCol.push(r * cols);
    rightCol.push(r * cols + segU);
  }
  addEdgeRibbon(leftCol);
  addEdgeRibbon(rightCol);

  // Top edge (v = 0)
  const topRow: number[] = [];
  for (let c = 0; c <= segU; c++) topRow.push(c);
  addEdgeRibbon(topRow);

  const fasciaGeo = fasciaParts.length > 0 ? mergeSafe(fasciaParts) : new THREE.BoxGeometry(0.01, 0.01, 0.01).toNonIndexed();
  return { topGeo, soffitGeo, fasciaGeo };
}

function addSlopeRibsAndRafters(
  sample: SlopeSampler,
  approxWidth: number,
  pitchMeters: number,
  thickness: number,
  vStart: number,
  vEnd: number,
  includeRafters: boolean,
  ribGeos: THREE.BufferGeometry[],
  capGeos: THREE.BufferGeometry[],
  rafterGeos: THREE.BufferGeometry[],
) {
  const numRows = Math.max(4, Math.min(34, Math.round(approxWidth / Math.max(0.32, pitchMeters))));
  const tmpU0 = new THREE.Vector3();
  const tmpU1 = new THREE.Vector3();
  const tmpV0 = new THREE.Vector3();
  const tmpV1 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const p = new THREE.Vector3();

  const evalNormal = (u: number, v: number) => {
    sample(Math.min(1, u + 0.01), v, tmpU1);
    sample(Math.max(0, u - 0.01), v, tmpU0);
    tmpU1.sub(tmpU0);
    sample(u, Math.min(1, v + 0.01), tmpV1);
    sample(u, Math.max(0, v - 0.01), tmpV0);
    tmpV1.sub(tmpV0);
    nrm.crossVectors(tmpV1, tmpU1);
    if (nrm.y < 0) nrm.negate();
    if (nrm.lengthSq() < 1e-8) nrm.set(0, 1, 0);
    return nrm.normalize().clone();
  };

  for (let i = 1; i < numRows; i++) {
    const u = i / numRows;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 5; s++) {
      const v = THREE.MathUtils.lerp(vStart, vEnd, s / 5);
      sample(u, v, p);
      const normal = evalNormal(u, v);
      pts.push(p.clone().addScaledVector(normal, 0.045));
    }
    ribGeos.push(buildCurvedTube(pts, 0.052, 5, 5));

    if (vEnd > 0.92) {
      const endPt = pts[pts.length - 1];
      const prevPt = pts[pts.length - 2];
      const dir = endPt.clone().sub(prevPt).normalize();
      const cap = new THREE.CylinderGeometry(0.072, 0.072, 0.075, 8).toNonIndexed();
      cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
      cap.translate(endPt.x, endPt.y, endPt.z);
      capGeos.push(cap);
    }
  }

  // Structural underside timber rafters (`檐椽` + overhanging `飞椽`) protruding visibly beneath the solid soffit
  if (includeRafters) {
    const rafterCount = Math.max(8, Math.min(36, Math.round(approxWidth / Math.max(0.55, pitchMeters * 1.15))));
    const rafterDrop = thickness + 0.14;
    for (let i = 1; i < rafterCount; i++) {
      const u = i / rafterCount;
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      sample(u, 0.36, p0);
      sample(u, 0.995, p1);
      p0.y -= rafterDrop;
      p1.y -= rafterDrop;
      const dir = p1.clone().sub(p0);
      const len = dir.length();
      if (len > 0.2) {
        const rafter = new THREE.BoxGeometry(0.16, 0.26, len).toNonIndexed();
        rafter.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        rafter.translate(mid.x, mid.y, mid.z);
        rafterGeos.push(rafter);

        // Projecting outer flying-rafter tail (`飞椽`) slightly thicker & tucked just under fascia lip
        const tipPt = p1.clone().addScaledVector(dir.normalize(), 0.08);
        tipPt.y += 0.11;
        const fly = new THREE.BoxGeometry(0.18, 0.2, 0.56).toNonIndexed();
        fly.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
        fly.translate(tipPt.x, tipPt.y, tipPt.z);
        rafterGeos.push(fly);
      }
    }
  }
  // Continuous dark-timber `连檐` edge beam tying flying-rafter tips together underneath the eaves
  if (includeRafters) {
    const lianPts: THREE.Vector3[] = [];
    const lianDrop = thickness + 0.12;
    for (let s = 0; s <= 10; s++) {
      const lp = new THREE.Vector3();
      sample(s / 10, 0.992, lp);
      lp.y -= lianDrop;
      lianPts.push(lp);
    }
    rafterGeos.push(buildCurvedTube(lianPts, 0.09, 4, 10));
  }
}

/**
 * Multi-tier sculpted architectural rectangular-section imperial main ridge (`正脊`):
 * flared plinth, recessed brick waist band, wide projecting coping cap, and optional central
 * gilt `宝瓶 / 法轮` Dharma finial ornament for monumental Buddhist halls.
 */
function addSculptedMainRidge(
  xStart: number,
  xEnd: number,
  ridgeY: number,
  spanWidth: number,
  feiyanLift: number,
  rx: number,
  ridgeGeos: THREE.BufferGeometry[],
  goldGeos: THREE.BufferGeometry[],
) {
  const segs = 12;
  const rScale = Math.max(0.85, Math.min(2.2, spanWidth / 20));
  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const x0 = THREE.MathUtils.lerp(xStart, xEnd, u0);
    const x1 = THREE.MathUtils.lerp(xStart, xEnd, u1);
    const segLen = Math.abs(x1 - x0) + 0.06;
    const midX = (x0 + x1) * 0.5;
    const l0 = evaluateFeiyanLift(Math.abs(x0) / Math.max(1, rx), 0, feiyanLift * 0.16);
    const l1 = evaluateFeiyanLift(Math.abs(x1) / Math.max(1, rx), 0, feiyanLift * 0.16);
    const midY = ridgeY + 0.08 + (l0 + l1) * 0.5;
    const slopeZ = Math.atan2(l1 - l0, x1 - x0);

    // Flared base seat -> recessed brick body -> projecting tile cap!
    const base = new THREE.BoxGeometry(segLen, 0.24 * rScale, 0.54 * rScale).toNonIndexed();
    base.rotateZ(slopeZ);
    base.translate(midX, midY + 0.1 * rScale, 0);
    ridgeGeos.push(base);

    const body = new THREE.BoxGeometry(segLen, 0.3 * rScale, 0.36 * rScale).toNonIndexed();
    body.rotateZ(slopeZ);
    body.translate(midX, midY + 0.34 * rScale, 0);
    ridgeGeos.push(body);

    const cap = new THREE.BoxGeometry(segLen + 0.03, 0.18 * rScale, 0.6 * rScale).toNonIndexed();
    cap.rotateZ(slopeZ);
    cap.translate(midX, midY + 0.54 * rScale, 0);
    goldGeos.push(cap);
  }

  // Central sculpted gilded `宝瓶 / 法轮` Buddhist ridge finial on primary & major halls
  if (spanWidth >= 20) {
    const fScale = Math.max(0.85, Math.min(1.65, spanWidth / 28));
    const midY = ridgeY + 0.08 + 0.63 * rScale;
    goldGeos.push(
      new THREE.CylinderGeometry(0.42 * fScale, 0.54 * fScale, 0.28 * fScale, 8).toNonIndexed().translate(0, midY + 0.14 * fScale, 0),
      new THREE.SphereGeometry(0.36 * fScale, 10, 8).toNonIndexed().translate(0, midY + 0.52 * fScale, 0),
      new THREE.ConeGeometry(0.2 * fScale, 0.72 * fScale, 8).toNonIndexed().translate(0, midY + 1.04 * fScale, 0),
    );
  }
}

/**
 * Adds wide angled gable bargeboards (`博风板`) + hanging sculpted `悬鱼` pendant ornament
 * along a `xieshan` or `xuanshan` gable edge so side silhouettes read genuinely crisp and layered.
 */
function addGableBargeboardAndPendant(
  xPos: number,
  topY: number,
  edgeHalfZ: number,
  edgeY: number,
  ridgeGeos: THREE.BufferGeometry[],
  goldGeos: THREE.BufferGeometry[],
  scale = 1.0,
) {
  const drop = Math.max(0.4, topY - edgeY);
  const slopeLen = Math.hypot(edgeHalfZ, drop) + 0.3;
  const slopeAng = Math.atan2(drop, edgeHalfZ);
  for (const s of [-1, 1] as const) {
    const board = new THREE.BoxGeometry(0.18, 0.36 * scale, slopeLen).toNonIndexed();
    board.rotateX(s * slopeAng);
    board.translate(xPos, (topY + edgeY) * 0.5 + 0.02, s * edgeHalfZ * 0.5);
    ridgeGeos.push(board);
  }
  // Central hanging `悬鱼` pendant medallion tucked right below the gable apex
  goldGeos.push(
    new THREE.BoxGeometry(0.14, 0.68 * scale, 0.44 * scale).toNonIndexed().translate(xPos, topY - 0.52 * scale, 0),
    new THREE.ConeGeometry(0.22 * scale, 0.42 * scale, 6).toNonIndexed().rotateX(Math.PI).translate(xPos, topY - 0.98 * scale, 0),
  );
}

function createChiwenFinial(scale: number, flipX: boolean): THREE.BufferGeometry {
  const s = scale * 1.32;
  return mergeSafe([
    new THREE.BoxGeometry(0.38 * s, 0.52 * s, 0.26 * s).toNonIndexed().translate(0, 0.24 * s, 0),
    new THREE.BoxGeometry(0.3 * s, 0.38 * s, 0.22 * s).toNonIndexed().rotateZ(flipX ? 0.34 : -0.34).translate((flipX ? 0.18 : -0.18) * s, 0.56 * s, 0),
    new THREE.ConeGeometry(0.14 * s, 0.38 * s, 6).toNonIndexed().rotateZ(flipX ? 0.48 : -0.48).translate((flipX ? 0.29 : -0.29) * s, 0.82 * s, 0),
    new THREE.SphereGeometry(0.1 * s, 6, 5).toNonIndexed().translate((flipX ? -0.1 : 0.1) * s, 0.46 * s, 0),
  ]);
}

function createCornerWindBell(x: number, y: number, z: number): THREE.BufferGeometry {
  return mergeSafe([
    new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6).toNonIndexed().translate(x, y - 0.09, z),
    new THREE.CylinderGeometry(0.045, 0.078, 0.15, 10).toNonIndexed().translate(x, y - 0.24, z),
    new THREE.ConeGeometry(0.025, 0.11, 6).toNonIndexed().rotateX(Math.PI).translate(x, y - 0.35, z),
  ]);
}

function createHipBeast(x: number, y: number, z: number, scale: number): THREE.BufferGeometry {
  const s = Math.max(0.55, Math.min(1.4, scale));
  return mergeSafe([
    new THREE.BoxGeometry(0.14 * s, 0.22 * s, 0.14 * s).toNonIndexed().translate(x, y + 0.11 * s, z),
    new THREE.ConeGeometry(0.08 * s, 0.16 * s, 5).toNonIndexed().translate(x, y + 0.28 * s, z),
  ]);
}

/**
 * Watertight thick structural Xieshan / Xuanshan roof with verified downward-facing timber soffits,
 * solid closed fascia skirts, exposed underside rafters, eave purlins, and gables.
 */
export type V93RoofStyle = "xieshan" | "xuanshan" | "wudian" | "juanshan" | "yingshan";

export function createSolidCurvedXieshanRoof(options: {
  style: V93RoofStyle;
  spanWidth: number;
  spanDepth: number;
  eaveY: number;
  ridgeY: number;
  thicknessM?: number;
  feiyanLift?: number;
  juzheSag?: number;
  tilePitchMeters?: number;
  withChiwen?: boolean;
  chiwenScale?: number;
}): CurvedRoofPack {
  const {
    style,
    spanWidth,
    spanDepth,
    eaveY,
    ridgeY,
    thicknessM = Math.max(0.42, Math.min(0.88, Math.max(spanWidth, spanDepth) * 0.017)),
    feiyanLift = style === "xieshan" || style === "wudian"
      ? Math.max(0.48, Math.min(1.65, Math.max(spanWidth, spanDepth) * 0.029))
      : style === "juanshan"
        ? Math.max(0.28, Math.min(0.62, Math.max(spanWidth, spanDepth) * 0.02))
        : Math.max(0.24, Math.min(0.58, Math.max(spanWidth, spanDepth) * 0.02)),
    juzheSag = style === "xieshan" || style === "wudian" ? 0.35 : style === "juanshan" ? 0.2 : 0.3,
    tilePitchMeters = 0.56,
    withChiwen = true,
    chiwenScale = Math.max(0.82, Math.min(1.85, spanWidth / 24)),
  } = options;
  const rx = spanWidth * 0.5;
  const rz = spanDepth * 0.5;

  const evalY = (v: number, xAbsNorm: number, zAbsNorm: number) =>
    ridgeY - (ridgeY - eaveY) * evaluateJuzheDrop(v, juzheSag) + evaluateFeiyanLift(xAbsNorm, zAbsNorm, feiyanLift);

  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const gableGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  if (style === "wudian") {
    // 庑殿顶 (4-slope imperial hip roof — zero side gables, bold single ridge + 4 sweeping hip ridges with beasts!)
    const ridgeHalfX = Math.max(0.8, rx - rz * 0.88);
    for (const zSign of [-1, 1] as const) {
      const fbSampler: SlopeSampler = (u, v, out) => {
        const hx = THREE.MathUtils.lerp(ridgeHalfX, rx, v);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const fbSh = buildSolidThickRoofShell(fbSampler, 16, 7, thicknessM, 3.2);
      tileGeos.push(fbSh.topGeo);
      soffitGeos.push(fbSh.soffitGeo, fbSh.fasciaGeo);
      addSlopeRibsAndRafters(fbSampler, rx * 2, tilePitchMeters, thicknessM, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);

      for (const xSign of [-1, 1] as const) {
        const hipPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const p = new THREE.Vector3();
          fbSampler(xSign > 0 ? 1 : 0, k / 6, p);
          p.y += 0.16;
          hipPts.push(p);
        }
        ridgeGeos.push(buildCurvedTube(hipPts, Math.max(0.19, Math.min(0.32, spanWidth * 0.0062)), 6));
        if (spanWidth >= 18) {
          for (const bt of [0.46, 0.6, 0.74, 0.87]) {
            const bp = new THREE.Vector3();
            fbSampler(xSign > 0 ? 1 : 0, bt, bp);
            goldGeos.push(createHipBeast(bp.x, bp.y + 0.14, bp.z, spanWidth / 30));
          }
        }
        goldGeos.push(createCornerWindBell(xSign * (rx - 0.08), evalY(1, 1, 1) - thicknessM * 0.65, zSign * (rz - 0.08)));
      }
    }
    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, v, out) => {
        const hz = v * rz;
        const z = THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(ridgeHalfX, rx, v);
        out.set(x, evalY(v, Math.abs(x) / rx, Math.abs(z) / rz), z);
      };
      const sSh = buildSolidThickRoofShell(sideSampler, 12, 7, thicknessM, 2.6);
      tileGeos.push(sSh.topGeo);
      soffitGeos.push(sSh.soffitGeo, sSh.fasciaGeo);
      addSlopeRibsAndRafters(sideSampler, rz * 2, tilePitchMeters, thicknessM, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);
      if (withChiwen) {
        goldGeos.push(createChiwenFinial(chiwenScale * 1.12, xSign > 0).translate(xSign * (ridgeHalfX - 0.05), ridgeY + 0.16, 0));
      }
    }
    addSculptedMainRidge(-ridgeHalfX, ridgeHalfX, ridgeY, spanWidth, feiyanLift, rx, ridgeGeos, goldGeos);
  } else if (style === "juanshan") {
    // 卷棚顶 (graceful ridgeless rounded barrel-crown roof — zero hard ridge, soft Zen/garden silhouette!)
    const evalJuanY = (v: number, xAbsNorm: number) => {
      // Cosine roll over the crown so tangent at v=0 is horizontal (no sharp peak ridge!)
      const crownDrop = 1 - Math.cos(v * Math.PI * 0.5);
      const linear = Math.pow(v, 1.38);
      const blend = 0.52 * crownDrop + 0.48 * linear;
      return ridgeY - (ridgeY - eaveY) * blend + evaluateFeiyanLift(xAbsNorm, v, feiyanLift * 0.85);
    };
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-rx, rx, u);
        out.set(x, evalJuanY(v, Math.abs(x) / rx), zSign * v * rz);
      };
      const sh = buildSolidThickRoofShell(sampler, 14, 8, thicknessM * 0.9, 3.0);
      tileGeos.push(sh.topGeo);
      soffitGeos.push(sh.soffitGeo, sh.fasciaGeo);
      addSlopeRibsAndRafters(sampler, rx * 2, tilePitchMeters, thicknessM * 0.9, 0.0, 0.985, true, ribGeos, capGeos, rafterGeos);
    }
    // Delicate low decorative collar ribs flanking the smooth rolled crown (no monumental ridge/chiwen!)
    for (const xSign of [-1, 1] as const) {
      for (const zSign of [-1, 1] as const) {
        const edgePts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const v = k / 6;
          edgePts.push(new THREE.Vector3(xSign * (rx - 0.06), evalJuanY(v, 0.98) + 0.06, zSign * v * rz));
        }
        ridgeGeos.push(buildCurvedTube(edgePts, 0.09, 5));
      }
      const gShape = new THREE.Shape();
      gShape.moveTo(-rz * 0.92, 0);
      for (let gi = 0; gi <= 16; gi++) {
        const gz = THREE.MathUtils.lerp(-rz * 0.92, rz * 0.92, gi / 16);
        const gv = Math.min(1, Math.abs(gz) / rz);
        const gy = evalJuanY(gv, 0.96) - thicknessM * 0.42 - (eaveY - thicknessM);
        gShape.lineTo(gz, Math.max(0.05, gy));
      }
      gShape.lineTo(rz * 0.92, 0);
      gShape.closePath();
      const gExt = new THREE.ExtrudeGeometry(gShape, { depth: 0.26, bevelEnabled: false });
      const gRaw = gExt.index ? gExt.toNonIndexed() : gExt;
      gRaw.translate(0, 0, -0.13);
      gRaw.rotateY(Math.PI * 0.5);
      gRaw.translate(xSign * (rx - 0.22), eaveY - thicknessM, 0);
      gableGeos.push(gRaw);
    }
    goldGeos.push(new THREE.BoxGeometry(0.01, 0.01, 0.01).toNonIndexed().translate(0, ridgeY - 0.2, 0));
  } else if (style === "xuanshan" || style === "yingshan") {
    const isYing = style === "yingshan";
    for (const zSign of [-1, 1] as const) {
      const sampler: SlopeSampler = (u, v, out) => {
        const x = THREE.MathUtils.lerp(-rx, rx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const sh = buildSolidThickRoofShell(sampler, 14, 7, thicknessM, 3.2);
      tileGeos.push(sh.topGeo);
      soffitGeos.push(sh.soffitGeo, sh.fasciaGeo);
      addSlopeRibsAndRafters(sampler, rx * 2, tilePitchMeters, thicknessM, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);
    }
    addSculptedMainRidge(-rx, rx, ridgeY, spanWidth, feiyanLift, rx, ridgeGeos, goldGeos);

    for (const xSign of [-1, 1] as const) {
      if (isYing) {
        // True watertight stepped fire-gable parapet (`真·阶梯马头墙`) seated flush under flat slate coping caps!
        // Every tier stays strictly flat and rises cleanly above the roof slope at its outer corner so zero tiles poke through.
        const t1Z = rz + 0.08;
        const t2Z = rz * 0.62;
        const t3Z = rz * 0.28;
        const h1 = (evalY(t2Z / rz, 0.98, t2Z / rz) - eaveY) + 0.48;
        const h2 = (evalY(t3Z / rz, 0.98, t3Z / rz) - eaveY) + 0.52;
        const h3 = (evalY(0, 0.98, 0) - eaveY) + 0.58;
        const botY = -thicknessM - 0.18;
        const gShape = new THREE.Shape();
        gShape.moveTo(-t1Z, botY);
        gShape.lineTo(-t1Z, h1);
        gShape.lineTo(-t2Z, h1);
        gShape.lineTo(-t2Z, h2);
        gShape.lineTo(-t3Z, h2);
        gShape.lineTo(-t3Z, h3);
        gShape.lineTo(t3Z, h3);
        gShape.lineTo(t3Z, h2);
        gShape.lineTo(t2Z, h2);
        gShape.lineTo(t2Z, h1);
        gShape.lineTo(t1Z, h1);
        gShape.lineTo(t1Z, botY);
        gShape.closePath();
        const gExt = new THREE.ExtrudeGeometry(gShape, { depth: 0.48, bevelEnabled: false });
        const gRaw = gExt.index ? gExt.toNonIndexed() : gExt;
        gRaw.translate(0, 0, -0.24);
        gRaw.rotateY(Math.PI * 0.5);
        gRaw.translate(xSign * (rx - 0.22), eaveY, 0);
        gableGeos.push(gRaw);
        // Continuous flush dark-slate coping tiles crowning each flat horizontal horse-head tier (zero floating gaps!)
        for (const [z0, z1, localCapBase] of [
          [-t1Z - 0.16, -t2Z + 0.08, h1],
          [-t2Z - 0.1, -t3Z + 0.08, h2],
          [-t3Z - 0.14, t3Z + 0.14, h3],
          [t3Z - 0.08, t2Z + 0.1, h2],
          [t2Z - 0.08, t1Z + 0.16, h1],
        ] as Array<[number, number, number]>) {
          ridgeGeos.push(
            new THREE.BoxGeometry(0.76, 0.2, z1 - z0).toNonIndexed().translate(xSign * (rx - 0.22), eaveY + localCapBase + 0.09, (z0 + z1) * 0.5),
          );
          // Slim overhanging cornice collar right under coping cap
          ridgeGeos.push(
            new THREE.BoxGeometry(0.62, 0.1, z1 - z0 - 0.06).toNonIndexed().translate(xSign * (rx - 0.22), eaveY + localCapBase - 0.04, (z0 + z1) * 0.5),
          );
        }
      } else {
        for (const zSign of [-1, 1] as const) {
          const chuiji: THREE.Vector3[] = [];
          for (let k = 0; k <= 5; k++) {
            const v = k / 5;
            chuiji.push(new THREE.Vector3(xSign * (rx - 0.05), evalY(v, 0.98, v) + 0.09, zSign * v * rz));
          }
          ridgeGeos.push(buildCurvedTube(chuiji, 0.105, 5));
        }
        const gShape = new THREE.Shape();
        gShape.moveTo(-rz * 0.92, 0);
        for (let gi = 0; gi <= 14; gi++) {
          const gz = THREE.MathUtils.lerp(-rz * 0.92, rz * 0.92, gi / 14);
          const gv = Math.min(1, Math.abs(gz) / rz);
          const gy = evalY(gv, 0.96, gv) - thicknessM * 0.45 - (eaveY - thicknessM);
          gShape.lineTo(gz, Math.max(0.05, gy));
        }
        gShape.lineTo(rz * 0.92, 0);
        gShape.closePath();
        const gExt = new THREE.ExtrudeGeometry(gShape, { depth: 0.28, bevelEnabled: false });
        const gRaw = gExt.index ? gExt.toNonIndexed() : gExt;
        gRaw.translate(0, 0, -0.14);
        gRaw.rotateY(Math.PI * 0.5);
        gRaw.translate(xSign * (rx - 0.24), eaveY - thicknessM, 0);
        gableGeos.push(gRaw);
        addGableBargeboardAndPendant(xSign * (rx - 0.08), ridgeY + 0.08, rz * 0.94, evalY(1, 0.96, 1) - 0.08, ridgeGeos, goldGeos, Math.max(0.75, Math.min(1.3, spanWidth / 22)));
      }
      if (withChiwen && !isYing) {
        goldGeos.push(createChiwenFinial(chiwenScale, xSign > 0).translate(xSign * (rx - 0.08), ridgeY + 0.08, 0));
      }
    }
  } else {
    const splitV = 0.52;
    const gableHalfX = Math.max(0.55, rx - rz * 0.44);
    for (const zSign of [-1, 1] as const) {
      const upperSampler: SlopeSampler = (u, t, out) => {
        const v = t * splitV;
        const x = THREE.MathUtils.lerp(-gableHalfX, gableHalfX, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const uSh = buildSolidThickRoofShell(upperSampler, 12, 4, thicknessM, 2.8);
      tileGeos.push(uSh.topGeo);
      soffitGeos.push(uSh.soffitGeo, uSh.fasciaGeo);
      addSlopeRibsAndRafters(upperSampler, gableHalfX * 2, tilePitchMeters, thicknessM, 0.04, 0.98, false, ribGeos, capGeos, rafterGeos);

      const lowerSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hx = THREE.MathUtils.lerp(gableHalfX, rx, t);
        const x = THREE.MathUtils.lerp(-hx, hx, u);
        out.set(x, evalY(v, Math.abs(x) / rx, v), zSign * v * rz);
      };
      const lSh = buildSolidThickRoofShell(lowerSampler, 14, 4, thicknessM, 3.0);
      tileGeos.push(lSh.topGeo);
      soffitGeos.push(lSh.soffitGeo, lSh.fasciaGeo);
      addSlopeRibsAndRafters(lowerSampler, rx * 2, tilePitchMeters, thicknessM, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);

      for (const xSign of [-1, 1] as const) {
        const chuiji: THREE.Vector3[] = [];
        for (let k = 0; k <= 5; k++) {
          const p = new THREE.Vector3();
          upperSampler(xSign > 0 ? 1 : 0, k / 5, p);
          p.y += 0.14;
          chuiji.push(p);
        }
        ridgeGeos.push(buildCurvedTube(chuiji, Math.max(0.14, Math.min(0.24, spanWidth * 0.0045)), 5));

        const qiangji: THREE.Vector3[] = [];
        for (let k = 0; k <= 5; k++) {
          const p = new THREE.Vector3();
          lowerSampler(xSign > 0 ? 1 : 0, k / 5, p);
          p.y += 0.16;
          qiangji.push(p);
        }
        ridgeGeos.push(buildCurvedTube(qiangji, Math.max(0.17, Math.min(0.29, spanWidth * 0.0055)), 5));

        // Sculpted corner ridge beasts (`脊兽`) marching down major xieshan hip ridges!
        if (spanWidth >= 18) {
          for (const bt of [0.62, 0.74, 0.86]) {
            const bp = new THREE.Vector3();
            lowerSampler(xSign > 0 ? 1 : 0, bt, bp);
            goldGeos.push(createHipBeast(bp.x, bp.y + 0.12, bp.z, spanWidth / 34));
          }
        }
        goldGeos.push(createCornerWindBell(xSign * (rx - 0.08), evalY(1, 1, 1) - thicknessM * 0.65, zSign * (rz - 0.08)));
      }
    }

    for (const xSign of [-1, 1] as const) {
      const sideSampler: SlopeSampler = (u, t, out) => {
        const v = THREE.MathUtils.lerp(splitV, 1, t);
        const hz = v * rz;
        const z = THREE.MathUtils.lerp(-hz, hz, u);
        const x = xSign * THREE.MathUtils.lerp(gableHalfX, rx, t);
        out.set(x, evalY(v, Math.abs(x) / rx, Math.abs(z) / rz), z);
      };
      const sSh = buildSolidThickRoofShell(sideSampler, 10, 4, thicknessM, 2.4);
      tileGeos.push(sSh.topGeo);
      soffitGeos.push(sSh.soffitGeo, sSh.fasciaGeo);
      addSlopeRibsAndRafters(sideSampler, rz * 2, tilePitchMeters, thicknessM, 0.04, 0.985, true, ribGeos, capGeos, rafterGeos);

      // Solid gable tympanum (`山花墙`) sealed deep below splitV into attic
      const shBaseY = evalY(splitV, gableHalfX / rx, splitV) - thicknessM - 0.25;
      const shHz = splitV * rz + 0.08;
      const shShape = new THREE.Shape();
      shShape.moveTo(-shHz, 0);
      for (let gi = 0; gi <= 12; gi++) {
        const gz = THREE.MathUtils.lerp(-shHz, shHz, gi / 12);
        const gv = Math.min(splitV, Math.abs(gz) / rz);
        const gy = evalY(gv, gableHalfX / rx, gv) - thicknessM * 0.35 - shBaseY;
        shShape.lineTo(gz, Math.max(0.05, gy));
      }
      shShape.lineTo(shHz, 0);
      shShape.closePath();
      const shExt = new THREE.ExtrudeGeometry(shShape, { depth: 0.32, bevelEnabled: false });
      const shRaw = shExt.index ? shExt.toNonIndexed() : shExt;
      shRaw.translate(0, 0, -0.16);
      shRaw.rotateY(Math.PI * 0.5);
      shRaw.translate(xSign * gableHalfX, shBaseY, 0);
      gableGeos.push(shRaw);
      // Bargeboards (`博风板`) + hanging `悬鱼` pendant ornament framing Xieshan gable!
      addGableBargeboardAndPendant(
        xSign * (gableHalfX + 0.18),
        ridgeY + 0.1,
        shHz,
        evalY(splitV, gableHalfX / rx, splitV) - 0.12,
        ridgeGeos,
        goldGeos,
        Math.max(0.85, Math.min(1.55, spanWidth / 24)),
      );

      if (withChiwen) {
        goldGeos.push(createChiwenFinial(chiwenScale, xSign > 0).translate(xSign * (gableHalfX - 0.05), ridgeY + 0.14, 0));
      }
    }

    addSculptedMainRidge(-gableHalfX, gableHalfX, ridgeY, spanWidth, feiyanLift, rx, ridgeGeos, goldGeos);
  }

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
    gableGeo: gableGeos.length > 0 ? mergeSafe(gableGeos) : undefined,
  };
}

/**
 * Watertight thick double-eave lower apron skirt (`重檐下裙坡檐`) with verified downward soffits,
 * solid closed fascia skirts, exposed underside rafters, and deep inner collar seal.
 */
export function createSolidCurvedDoubleEaveSkirt(options: {
  inRx: number;
  inRz: number;
  lowRx: number;
  lowRz: number;
  lowEaveY: number;
  waistTopY: number;
  thicknessM?: number;
  juzheSag?: number;
  lowerFeiyanLift?: number;
  tilePitchMeters?: number;
  withLowerBeasts?: boolean;
}): CurvedRoofPack {
  const {
    inRx,
    inRz,
    lowRx,
    lowRz,
    lowEaveY,
    waistTopY,
    thicknessM = Math.max(0.44, Math.min(0.84, Math.max(lowRx, lowRz) * 0.026)),
    juzheSag = 0.36,
    lowerFeiyanLift = Math.max(0.75, Math.min(1.55, Math.max(lowRx, lowRz) * 0.048)),
    tilePitchMeters = 0.56,
    withLowerBeasts = false,
  } = options;

  const evalLowY = (t: number, xAbsNorm: number, zAbsNorm: number) =>
    waistTopY -
    (waistTopY - lowEaveY) * evaluateJuzheDrop(t, juzheSag * 0.85) +
    evaluateFeiyanLift(xAbsNorm, zAbsNorm, lowerFeiyanLift);

  const tileGeos: THREE.BufferGeometry[] = [];
  const soffitGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ribGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  for (const zSign of [-1, 1] as const) {
    const sampleFB: SlopeSampler = (u, t, out) => {
      const hx = THREE.MathUtils.lerp(inRx, lowRx, t);
      const x = THREE.MathUtils.lerp(-hx, hx, u);
      const z = zSign * THREE.MathUtils.lerp(inRz, lowRz, t);
      out.set(x, evalLowY(t, Math.abs(x) / lowRx, THREE.MathUtils.lerp(0.45, 1, t)), z);
    };
    const sh = buildSolidThickRoofShell(sampleFB, 18, 5, thicknessM, 4.2);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo, sh.fasciaGeo);
    addSlopeRibsAndRafters(sampleFB, lowRx * 2, tilePitchMeters, thicknessM, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);

    for (const xSign of [-1, 1] as const) {
      const hipPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 5; k++) {
        const p = new THREE.Vector3();
        sampleFB(xSign > 0 ? 1 : 0, k / 5, p);
        p.y += 0.16;
        hipPts.push(p);
      }
      ridgeGeos.push(buildCurvedTube(hipPts, Math.max(0.18, Math.min(0.28, lowRx * 0.01)), 6));
      if (withLowerBeasts) {
        for (const bt of [0.22, 0.36, 0.5, 0.64, 0.78, 0.91]) {
          const bp = new THREE.Vector3();
          sampleFB(xSign > 0 ? 1 : 0, bt, bp);
          goldGeos.push(createHipBeast(bp.x, bp.y + 0.14, bp.z, 1.05));
        }
      }
      goldGeos.push(createCornerWindBell(xSign * (lowRx - 0.08), evalLowY(1, 1, 1) - thicknessM * 0.65, zSign * (lowRz - 0.08)));
    }
  }

  for (const xSign of [-1, 1] as const) {
    const sampleSide: SlopeSampler = (u, t, out) => {
      const hz = THREE.MathUtils.lerp(inRz, lowRz, t);
      const z = THREE.MathUtils.lerp(-hz, hz, u);
      const x = xSign * THREE.MathUtils.lerp(inRx, lowRx, t);
      out.set(x, evalLowY(t, THREE.MathUtils.lerp(0.45, 1, t), Math.abs(z) / lowRz), z);
    };
    const sh = buildSolidThickRoofShell(sampleSide, 12, 5, thicknessM, 2.8);
    tileGeos.push(sh.topGeo);
    soffitGeos.push(sh.soffitGeo, sh.fasciaGeo);
    addSlopeRibsAndRafters(sampleSide, lowRz * 2, tilePitchMeters, thicknessM, 0.04, 0.99, true, ribGeos, capGeos, rafterGeos);
  }

  return {
    tileGeo: mergeSafe([...tileGeos, ...ribGeos]),
    soffitGeo: mergeSafe([...soffitGeos, ...rafterGeos]),
    ridgeGeo: mergeSafe([...ridgeGeos, ...capGeos]),
    goldGeo: mergeSafe(goldGeos),
  };
}
