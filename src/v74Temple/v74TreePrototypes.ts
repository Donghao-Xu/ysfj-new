import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const V74_WIND_UNIFORMS = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 0.25 },
};

export function injectWindSwayOnBeforeCompile(
  material: THREE.Material,
  amplitude = 0.16,
  tag = "foliage",
): void {
  material.customProgramCacheKey = () => `v74-wind-${tag}-${amplitude.toFixed(2)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = V74_WIND_UNIFORMS.uWindTime;
    shader.uniforms.uWindStrength = V74_WIND_UNIFORMS.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uWindTime;
uniform float uWindStrength;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  vec2 vInstXZ = vec2(0.0);
  #ifdef USE_INSTANCING
    vInstXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  #endif
  float heightWeight = clamp(position.y / 6.0, 0.0, 1.0);
  float gustPhase = uWindTime * (1.25 + uWindStrength * 2.2) + vInstXZ.x * 0.17 + vInstXZ.y * 0.13 + position.y * 0.42;
  float gustAmp = ${amplitude.toFixed(3)} * (0.28 + uWindStrength * 1.45) * heightWeight;
  transformed.x += sin(gustPhase) * gustAmp;
  transformed.z += cos(gustPhase * 0.83 + 0.9) * gustAmp * 0.72;
}`,
      );
  };
  material.needsUpdate = true;
}

export type V74TreeLodTierGeos = {
  trunk0: THREE.BufferGeometry;
  crown0: THREE.BufferGeometry;
  trunk1: THREE.BufferGeometry;
  crown1: THREE.BufferGeometry;
  trunk2: THREE.BufferGeometry;
  crown2: THREE.BufferGeometry;
  winterCrown0?: THREE.BufferGeometry;
  winterCrown1?: THREE.BufferGeometry;
  winterCrown2?: THREE.BufferGeometry;
};

export type V74TreeInstanceSpec = {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  tint: number;
};

export type V74TreeSeasonKind = "evergreen" | "deciduous" | "bamboo" | "shrub";

export type V74TreeLodSpeciesHandle = {
  group: THREE.Group;
  update: (camX: number, camY: number, camZ: number, lodEnabled: boolean) => boolean;
  setSeasonState: (season: "spring" | "summer" | "autumn" | "winter", snowCover: number) => void;
  setWarmupMode: (active: boolean) => void;
  getCounts: () => { lod0: number; lod1: number; lod2: number };
};

function hashSeed(i: number, j: number): number {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function mergeTreeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      c.setAttribute(
        "uv1",
        new THREE.BufferAttribute(new Float32Array(c.attributes.uv.array as Float32Array), 2),
      );
    }
    for (const k of Object.keys(c.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv" && k !== "uv1") {
        c.deleteAttribute(k);
      }
    }
    return c;
  });
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) {
    throw new Error("v74TreePrototypes mergeTreeGeometries failed");
  }
  return m;
}

/**
 * Builds a single bowed / arched botanical sprig quad (2x2 subdivided slightly domed card)
 * so foliage cards catch sunlight from multiple angles without looking like flat cardboard.
 */
function makeArchedSprigQuad(
  w: number,
  h: number,
  droop: number,
  segs = 2,
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, segs, segs);
  if (segs > 1 && droop > 0.001) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const nx = px / (w * 0.5 || 1);
      const ny = py / (h * 0.5 || 1);
      const radial = Math.min(1, nx * nx * 0.65 + ny * ny * 0.65);
      pos.setZ(i, -radial * droop);
    }
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Creates a volumetric 3D foliage bough cluster out of intersecting angled sprig cards
 * (one tilted canopy disc + crossed vertical/oblique planes) so crowns look lush from every camera angle.
 */
function makeSprigCluster(
  cx: number,
  cy: number,
  cz: number,
  radiusXZ: number,
  heightY: number,
  yaw: number,
  droop = 0.22,
  dense = true,
): THREE.BufferGeometry[] {
  const cards: THREE.BufferGeometry[] = [];
  const segs = dense ? 2 : 1;

  // 1. Horizontal/slightly tilted bough plane
  const flat = makeArchedSprigQuad(radiusXZ * 2.05, radiusXZ * 1.95, radiusXZ * droop, segs);
  flat.rotateX(-Math.PI * 0.5 + 0.08);
  flat.rotateY(yaw);
  flat.translate(cx, cy + heightY * 0.08, cz);
  cards.push(flat);

  // 2. Crossed vertical/oblique planes for full 3D silhouette
  const tilts = dense ? [0, Math.PI / 3, (Math.PI * 2) / 3] : [0, Math.PI * 0.5];
  for (let i = 0; i < tilts.length; i++) {
    const c = makeArchedSprigQuad(radiusXZ * 1.85, heightY * 1.65, radiusXZ * droop * 0.7, segs);
    c.rotateX((i % 2 === 0 ? 1 : -1) * 0.18);
    c.rotateY(yaw + tilts[i]);
    c.translate(cx, cy, cz);
    cards.push(c);
  }

  return cards;
}

function makeLimbSegment(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  rTop: number,
  rBot: number,
  radialSegs: number,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const len = Math.max(0.18, dir.length());
  dir.normalize();
  const seg = new THREE.CylinderGeometry(rTop, rBot, len, radialSegs);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  seg.applyQuaternion(q);
  seg.translate((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  return seg;
}

/**
 * Builds a realistic multi-tier bare winter branch skeleton for deciduous trees
 * whose primary limbs physically sprout from the trunk fork/bough origin so no branches float in mid-air.
 */
function makeBareBranchCrown(
  limbs: ReadonlyArray<readonly [number, number, number, number, number]>,
  twigRings: number,
  baseThick: number,
  radialSegs: number,
  forkY: number,
  stemBias = 0.14,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  limbs.forEach(([px, py, pz, r, h], idx) => {
    const startX = px * stemBias;
    const startY = forkY;
    const startZ = pz * stemBias;
    const tipX = px * 0.94;
    const tipY = py + Math.min(0.28, h * 0.14);
    const tipZ = pz * 0.94;

    parts.push(
      makeLimbSegment(
        startX,
        startY,
        startZ,
        tipX,
        tipY,
        tipZ,
        baseThick * 0.3,
        baseThick * 0.82,
        radialSegs,
      ),
    );

    const tiltYaw = Math.atan2(px, pz);
    for (let t = 0; t < twigRings; t++) {
      const frac = t === 0 ? 0.62 : t === 1 ? 0.82 : 0.95;
      const sx = THREE.MathUtils.lerp(startX, tipX, frac);
      const sy = THREE.MathUtils.lerp(startY, tipY, frac);
      const sz = THREE.MathUtils.lerp(startZ, tipZ, frac);
      const subAng = tiltYaw + (t - (twigRings - 1) * 0.5) * 0.92 + idx * 0.41;
      const subLen = Math.max(0.45, r * (0.48 - t * 0.05));
      const ex = sx + Math.sin(subAng) * subLen * 0.82;
      const ey = sy + subLen * (0.48 + (t % 2) * 0.16);
      const ez = sz + Math.cos(subAng) * subLen * 0.82;

      parts.push(
        makeLimbSegment(
          sx,
          sy,
          sz,
          ex,
          ey,
          ez,
          baseThick * 0.12,
          baseThick * 0.34,
          Math.max(4, radialSegs - 1),
        ),
      );
    }
  });
  return mergeTreeGeometries(parts);
}

/**
 * Generates crisp procedural 512x512 alpha-cutout botanical foliage textures
 * (pine needles, fir sprays, cypress scale fans, ginkgo fan leaves, bamboo leaves, and forest ferns).
 */
export function createV74FoliageTextureSet(
  maxAnisotropy: number,
  ownedTextures: THREE.Texture[],
): {
  pineNeedle: THREE.CanvasTexture;
  firSprig: THREE.CanvasTexture;
  cypressFan: THREE.CanvasTexture;
  ginkgoLeaf: THREE.CanvasTexture;
  broadleaf: THREE.CanvasTexture;
  bambooLeaf: THREE.CanvasTexture;
  shrubFern: THREE.CanvasTexture;
  ginkgoBark: THREE.CanvasTexture;
} {
  const wrapTex = (canvas: HTMLCanvasElement, repeat = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    ownedTextures.push(tex);
    return tex;
  };

  // 1. Pine Needle Fascicle Bough (针叶苍松枝簇)
  const makePineTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    // Woody radiating twigs from center
    ctx.strokeStyle = "#4d3826";
    ctx.lineCap = "round";
    for (let b = 0; b < 9; b++) {
      const ang = (b / 9) * Math.PI * 2 + (hashSeed(b, 3) - 0.5) * 0.3;
      const len = 135 + hashSeed(b, 9) * 55;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(ang) * len, 256 + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Radiating needle tufts in layered depth (dark inner -> sunlit emerald tips)
    for (let i = 0; i < 420; i++) {
      const rNorm = Math.pow(hashSeed(i, 17), 0.72);
      const ang = hashSeed(i, 31) * Math.PI * 2;
      const dist = 26 + rNorm * 165;
      const bx = 256 + Math.cos(ang) * dist;
      const by = 256 + Math.sin(ang) * dist;

      const shade = hashSeed(i, 53);
      const rCol = Math.round(132 + shade * 68 + rNorm * 28);
      const gCol = Math.round(170 + shade * 55 + rNorm * 25);
      const bCol = Math.round(118 + shade * 42);
      ctx.strokeStyle = `rgb(${rCol},${gCol},${bCol})`;
      ctx.lineWidth = 2.4;

      const fanCount = 6;
      for (let n = 0; n < fanCount; n++) {
        const na = ang + (n - (fanCount - 1) * 0.5) * 0.24 + (hashSeed(i + n, 7) - 0.5) * 0.12;
        const nLen = 28 + hashSeed(i, n + 11) * 26;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(na) * nLen, by + Math.sin(na) * nLen);
        ctx.stroke();
      }
    }
    return wrapTex(c);
  };

  // 2. Alpine Fir / Cryptomeria Feathery Spray (云杉/柳杉羽状枝条)
  const makeFirTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    // 7 radiating feathery branchlets
    for (let b = 0; b < 8; b++) {
      const baseAng = (b / 8) * Math.PI * 2 + 0.2;
      const bLen = 175 + hashSeed(b, 41) * 42;
      ctx.strokeStyle = "#483628";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(baseAng) * bLen, 256 + Math.sin(baseAng) * bLen);
      ctx.stroke();

      for (let step = 0.14; step <= 1.0; step += 0.042) {
        const sx = 256 + Math.cos(baseAng) * (bLen * step);
        const sy = 256 + Math.sin(baseAng) * (bLen * step);
        const sideW = (1 - step * 0.55) * 52;
        for (const side of [-1, 1] as const) {
          const nAng = baseAng + side * (0.65 + hashSeed(Math.round(step * 100), b) * 0.25);
          const shade = hashSeed(Math.round(step * 90), b * 7 + (side > 0 ? 1 : 2));
          ctx.strokeStyle = `rgb(${Math.round(115 + shade * 68)}, ${Math.round(168 + shade * 62)}, ${Math.round(122 + shade * 45)})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(nAng) * sideW, sy + Math.sin(nAng) * sideW);
          ctx.stroke();
        }
      }
    }
    return wrapTex(c);
  };

  // 3. Ancient Cypress Lace Fan Sprig (古柏鳞叶云片)
  const makeCypressTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    for (let i = 0; i < 320; i++) {
      const rNorm = Math.pow(hashSeed(i, 61), 0.78);
      const ang = hashSeed(i, 67) * Math.PI * 2;
      const dist = 16 + rNorm * 180;
      const px = 256 + Math.cos(ang) * dist;
      const py = 256 + Math.sin(ang) * dist;
      const shade = hashSeed(i, 73);
      ctx.fillStyle = `rgb(${Math.round(126 + shade * 62)}, ${Math.round(176 + shade * 55)}, ${Math.round(132 + shade * 48)})`;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + (shade - 0.5) * 0.6);
      const rw = 16 + shade * 14;
      const rh = 7 + shade * 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return wrapTex(c);
  };

  // 4. Courtyard Ginkgo Fan-Leaf Cluster (银杏扇叶)
  const makeGinkgoTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    // Slender stems
    ctx.strokeStyle = "#6e5c3f";
    ctx.lineWidth = 3;
    for (let b = 0; b < 7; b++) {
      const a = (b / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(a) * 168, 256 + Math.sin(a) * 168);
      ctx.stroke();
    }

    // Distinct bi-lobed ginkgo fan leaves
    for (let i = 0; i < 165; i++) {
      const rNorm = Math.pow(hashSeed(i, 81), 0.72);
      const ang = hashSeed(i, 89) * Math.PI * 2;
      const dist = 24 + rNorm * 176;
      const px = 256 + Math.cos(ang) * dist;
      const py = 256 + Math.sin(ang) * dist;
      const shade = hashSeed(i, 97);
      const size = 21 + shade * 15;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + Math.PI * 0.5 + (shade - 0.5) * 0.8);
      ctx.fillStyle = `rgb(${Math.round(188 + shade * 60)}, ${Math.round(202 + shade * 46)}, ${Math.round(92 + shade * 55)})`;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.55);
      ctx.quadraticCurveTo(-size * 0.95, -size * 0.25, -size * 0.14, -size * 0.72);
      ctx.lineTo(0, -size * 0.42);
      ctx.lineTo(size * 0.14, -size * 0.72);
      ctx.quadraticCurveTo(size * 0.95, -size * 0.25, 0, size * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return wrapTex(c);
  };

  // 5. Bamboo Lance-Leaf Spray (翠竹修叶)
  const makeBambooTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    for (let i = 0; i < 130; i++) {
      const rNorm = Math.pow(hashSeed(i, 103), 0.76);
      const ang = hashSeed(i, 109) * Math.PI * 2;
      const dist = 16 + rNorm * 165;
      const px = 256 + Math.cos(ang) * dist;
      const py = 256 + Math.sin(ang) * dist;
      const shade = hashSeed(i, 113);
      const len = 36 + shade * 28;
      const wid = 7 + shade * 4;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + 0.35 + (shade - 0.5) * 0.55);
      ctx.fillStyle = `rgb(${Math.round(128 + shade * 58)}, ${Math.round(182 + shade * 56)}, ${Math.round(94 + shade * 42)})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    return wrapTex(c);
  };

  // 6. Mountain Understory Fern & Broadleaf Shrub (山林蕨类灌木)
  const makeShrubTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    for (let frond = 0; frond < 12; frond++) {
      const ang = (frond / 12) * Math.PI * 2 + (hashSeed(frond, 127) - 0.5) * 0.25;
      const fLen = 175 + hashSeed(frond, 131) * 45;
      ctx.strokeStyle = "#4d6134";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(ang) * fLen, 256 + Math.sin(ang) * fLen);
      ctx.stroke();

      for (let t = 0.16; t <= 0.96; t += 0.065) {
        const px = 256 + Math.cos(ang) * fLen * t;
        const py = 256 + Math.sin(ang) * fLen * t;
        const leafL = (1 - t * 0.62) * 44;
        for (const side of [-1, 1] as const) {
          const shade = hashSeed(Math.round(t * 100), frond * 3 + side);
          ctx.fillStyle = `rgb(${Math.round(126 + shade * 64)}, ${Math.round(184 + shade * 52)}, ${Math.round(108 + shade * 44)})`;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang + side * 0.85);
          ctx.beginPath();
          ctx.ellipse(leafL * 0.5, 0, leafL * 0.5, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    return wrapTex(c);
  };

  // 7. Furrowed Silver-Grey Ginkgo Bark Texture
  const makeGinkgoBarkTex = () => {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#7a7367";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const x = hashSeed(i, 151) * s;
      const y = hashSeed(i, 157) * s;
      const h = 24 + hashSeed(i, 163) * 55;
      const shade = hashSeed(i, 167);
      ctx.fillStyle = shade > 0.5 ? "rgba(155,148,136,0.34)" : "rgba(74,69,61,0.38)";
      ctx.fillRect(x, y, 3 + shade * 4, h);
    }
    return wrapTex(c, true);
  };

  // 8. Ancient Broadleaf / Camphor & Banyan Spray (古樟/古榕茂叶枝簇)
  const makeBroadleafTex = () => {
    const s = 512;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, s, s);

    ctx.strokeStyle = "#4c3b29";
    ctx.lineCap = "round";
    for (let b = 0; b < 8; b++) {
      const ang = (b / 8) * Math.PI * 2 + (hashSeed(b, 181) - 0.5) * 0.25;
      const len = 148 + hashSeed(b, 191) * 44;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(ang) * len, 256 + Math.sin(ang) * len);
      ctx.stroke();
    }

    for (let i = 0; i < 230; i++) {
      const rNorm = Math.pow(hashSeed(i, 197), 0.72);
      const ang = hashSeed(i, 211) * Math.PI * 2;
      const dist = 18 + rNorm * 184;
      const px = 256 + Math.cos(ang) * dist;
      const py = 256 + Math.sin(ang) * dist;
      const shade = hashSeed(i, 223);
      const lLen = 19 + shade * 16;
      const lWid = 9 + shade * 6.5;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + (shade - 0.5) * 0.85);
      ctx.fillStyle = `rgb(${Math.round(108 + shade * 62)}, ${Math.round(166 + shade * 58)}, ${Math.round(88 + shade * 42)})`;
      ctx.beginPath();
      ctx.moveTo(-lLen * 0.48, 0);
      ctx.quadraticCurveTo(0, -lWid, lLen * 0.55, 0);
      ctx.quadraticCurveTo(0, lWid, -lLen * 0.48, 0);
      ctx.fill();
      ctx.restore();
    }
    return wrapTex(c);
  };

  return {
    pineNeedle: makePineTex(),
    firSprig: makeFirTex(),
    cypressFan: makeCypressTex(),
    ginkgoLeaf: makeGinkgoTex(),
    broadleaf: makeBroadleafTex(),
    bambooLeaf: makeBambooTex(),
    shrubFern: makeShrubTex(),
    ginkgoBark: makeGinkgoBarkTex(),
  };
}

/**
 * Builds 3-tier LOD Trunk + Volumetric Alpha-Cutout Foliage Sprig Geometries
 * for all mountain & courtyard tree species.
 */
export function buildAllTreeLodGeometries(): {
  mountainPine: V74TreeLodTierGeos;
  alpineFir: V74TreeLodTierGeos;
  mountainCypress: V74TreeLodTierGeos;
  ancientBroadleaf: V74TreeLodTierGeos;
  dwarfPine: V74TreeLodTierGeos;
  courtyardPine: V74TreeLodTierGeos;
  courtyardCypress: V74TreeLodTierGeos;
  courtyardGinkgo: V74TreeLodTierGeos;
  bambooClump: V74TreeLodTierGeos;
  understoryShrub: V74TreeLodTierGeos;
  millenniaGinkgo: V74TreeLodTierGeos;
  millenniaPine: V74TreeLodTierGeos;
  millenniaCypress: V74TreeLodTierGeos;
} {
  // 1. Towering Ancient Mountain Pine (18.6m base height, deep slope-anchored root flare)
  const mountainPine = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.32, 0.58, 5.6, 8).rotateZ(0.04).translate(0.08, 2.4, 0),
      new THREE.CylinderGeometry(0.22, 0.33, 5.6, 8).rotateZ(-0.07).translate(-0.02, 7.8, 0.05),
      new THREE.CylinderGeometry(0.14, 0.22, 5.4, 7).rotateZ(0.05).translate(0.04, 12.9, -0.04),
      new THREE.CylinderGeometry(0.14, 0.28, 2.1, 6).rotateZ(0.45).translate(-0.36, 0.55, 0.14),
      new THREE.CylinderGeometry(0.14, 0.28, 2.1, 6).rotateZ(-0.42).translate(0.38, 0.55, -0.14),
      new THREE.CylinderGeometry(0.12, 0.24, 1.9, 6).rotateX(0.42).translate(0.1, 0.45, 0.36),
      new THREE.CylinderGeometry(0.08, 0.15, 4.4, 6).rotateZ(0.95).translate(-1.85, 10.6, 0.25),
      new THREE.CylinderGeometry(0.08, 0.15, 4.6, 6).rotateZ(-0.92).translate(1.95, 12.2, -0.22),
      new THREE.CylinderGeometry(0.07, 0.13, 3.8, 6).rotateX(0.88).translate(0.25, 14.0, 1.65),
      new THREE.CylinderGeometry(0.07, 0.13, 3.6, 6).rotateX(-0.9).translate(-0.22, 14.8, -1.55),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.22, 0.54, 10.6, 6).translate(0, 4.9, 0),
      new THREE.CylinderGeometry(0.12, 0.22, 5.8, 5).translate(0.04, 12.6, 0),
      new THREE.CylinderGeometry(0.08, 0.14, 4.1, 5).rotateZ(0.95).translate(-1.8, 10.8, 0.2),
      new THREE.CylinderGeometry(0.08, 0.14, 4.2, 5).rotateZ(-0.92).translate(1.85, 12.2, -0.2),
    ]);
    const trunk2 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.16, 0.5, 15.6, 5).translate(0, 7.4, 0),
    ]);

    const pads: Array<[number, number, number, number, number]> = [
      [-3.1, 11.4, 0.4, 2.75, 1.35],
      [3.2, 13.0, -0.35, 2.85, 1.4],
      [0.35, 14.8, 2.65, 2.55, 1.25],
      [-0.3, 15.5, -2.55, 2.45, 1.2],
      [-1.4, 15.8, 0.55, 2.6, 1.3],
      [1.45, 16.4, -0.4, 2.65, 1.3],
      [0.0, 17.5, 0.0, 3.05, 1.45],
      [-0.65, 18.0, -0.5, 2.15, 1.1],
      [0.55, 18.2, 0.45, 2.05, 1.05],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    pads.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 0.82, 0.16, true));
      if (idx < 7) {
        c1.push(...makeSprigCluster(px, py, pz, r * 1.08, h * 1.08, idx * 0.9, 0.12, false));
      }
    });
    const c2 = [
      ...makeSprigCluster(0, 14.8, 0, 5.2, 4.4, 0.4, 0.06, false),
    ];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 2. Towering Alpine Fir / Cryptomeria (19.8m base height, deep root flare)
  const alpineFir = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.26, 0.55, 9.0, 8).translate(0, 4.1, 0),
      new THREE.CylinderGeometry(0.11, 0.26, 9.2, 7).translate(0, 13.1, 0),
      new THREE.CylinderGeometry(0.12, 0.26, 2.2, 6).rotateZ(0.38).translate(-0.32, 0.62, 0.1),
      new THREE.CylinderGeometry(0.12, 0.26, 2.2, 6).rotateX(-0.38).translate(0.1, 0.62, -0.32),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.12, 0.52, 17.9, 6).translate(0, 8.55, 0),
    ]);
    const trunk2 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.11, 0.48, 17.4, 5).translate(0, 8.3, 0),
    ]);

    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    for (let tier = 0; tier < 9; tier++) {
      const t = tier / 8;
      const tierY = 6.2 + tier * 1.48;
      const rad = THREE.MathUtils.lerp(3.15, 0.85, Math.pow(t, 0.86));
      if (tier >= 7) {
        c0.push(...makeSprigCluster(0, tierY + 0.35, 0, rad * 1.15, 1.6, tier * 0.7, 0.2, true));
      } else {
        for (let b = 0; b < 4; b++) {
          const ang = (b / 4) * Math.PI * 2 + tier * 0.55;
          c0.push(
            ...makeSprigCluster(
              Math.cos(ang) * rad * 0.48,
              tierY,
              Math.sin(ang) * rad * 0.48,
              rad * 0.68,
              1.15,
              ang,
              0.24,
              false,
            ),
          );
        }
      }
      if (tier % 2 === 0) {
        c1.push(...makeSprigCluster(0, tierY, 0, rad * 1.08, 1.85, tier * 0.6, 0.16, false));
      }
    }
    const c2 = [
      ...makeSprigCluster(0, 12.2, 0, 3.2, 11.8, 0.2, 0.08, false),
    ];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 3. Ancient Mountain Cypress (17.2m base height)
  const mountainCypress = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.24, 0.48, 7.6, 8).translate(0, 3.8, 0),
      new THREE.CylinderGeometry(0.12, 0.24, 7.2, 7).rotateZ(0.12).translate(-0.42, 10.6, 0.08),
      new THREE.CylinderGeometry(0.1, 0.2, 6.2, 7).rotateZ(-0.22).translate(0.68, 9.8, -0.14),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.14, 0.45, 14.2, 6).translate(0, 7.1, 0),
    ]);
    const trunk2 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.12, 0.42, 13.8, 5).translate(0, 6.9, 0),
    ]);

    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    for (let tier = 0; tier < 7; tier++) {
      const r = 2.55 - tier * 0.24;
      const px = tier % 2 === 0 ? -0.25 : 0.35;
      const py = 6.2 + tier * 1.52;
      const pz = tier % 3 === 0 ? 0.2 : -0.18;
      c0.push(...makeSprigCluster(px, py, pz, r, 1.85, tier * 0.85, 0.18, true));
      if (tier % 2 === 0) {
        c1.push(...makeSprigCluster(px, py, pz, r * 1.1, 2.2, tier * 0.85, 0.14, false));
      }
    }
    const c2 = [
      ...makeSprigCluster(0, 11.2, 0, 2.8, 9.8, 0.4, 0.08, false),
    ];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 4. Subalpine Dwarf Krummholz Pine (3.4m base height)
  const dwarfPine = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.08, 0.17, 1.65, 6).rotateZ(0.28).translate(-0.2, 0.8, 0),
      new THREE.CylinderGeometry(0.05, 0.09, 1.35, 6).rotateZ(-0.45).translate(0.28, 1.65, 0.08),
    ]);
    const trunk1 = trunk0.clone();
    const trunk2 = new THREE.CylinderGeometry(0.07, 0.15, 2.0, 5).translate(0, 1.0, 0);
    const c0 = [
      ...makeSprigCluster(-0.35, 2.05, 0, 1.15, 0.72, 0.2, 0.18, true),
      ...makeSprigCluster(0.55, 2.35, 0.14, 0.98, 0.65, 1.3, 0.18, true),
      ...makeSprigCluster(0.05, 2.75, -0.12, 0.88, 0.65, 2.1, 0.18, true),
    ];
    const c1 = [
      ...makeSprigCluster(0.1, 2.25, 0.05, 1.45, 0.95, 0.5, 0.14, false),
    ];
    const c2 = [
      ...makeSprigCluster(0.05, 2.2, 0, 1.5, 1.1, 0.5, 0.06, false),
    ];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 5. Courtyard Welcoming Pine (迎客松, ~5.5m base height)
  const courtyardPine = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.14, 0.23, 2.2, 7).rotateZ(0.1).translate(0.1, 1.1, 0),
      new THREE.CylinderGeometry(0.09, 0.14, 1.9, 7).rotateZ(-0.18).translate(0.02, 2.9, 0.04),
      new THREE.CylinderGeometry(0.05, 0.08, 1.35, 6).rotateZ(0.82).translate(-0.55, 2.85, 0.08),
      new THREE.CylinderGeometry(0.045, 0.075, 1.25, 6).rotateZ(-0.76).translate(0.55, 3.25, -0.1),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.11, 0.22, 3.6, 6).translate(0, 1.8, 0),
    ]);
    const trunk2 = new THREE.CylinderGeometry(0.1, 0.2, 3.5, 5).translate(0, 1.75, 0);
    const pads: Array<[number, number, number, number, number]> = [
      [-0.95, 3.2, 0.18, 1.28, 0.7],
      [0.92, 3.65, -0.16, 1.34, 0.75],
      [0.05, 4.35, 0.05, 1.62, 0.85],
      [-0.38, 4.9, -0.25, 1.08, 0.65],
      [0.32, 5.15, 0.22, 1.05, 0.62],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    pads.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 0.9, 0.16, true));
      if (idx < 3) c1.push(...makeSprigCluster(px, py, pz, r * 1.1, h * 1.1, idx * 0.9, 0.12, false));
    });
    const c2 = [...makeSprigCluster(0, 4.1, 0, 2.1, 2.0, 0.3, 0.06, false)];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 6. Courtyard Tall Cypress (苍翠古柏, ~6.4m base height)
  const courtyardCypress = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.11, 0.22, 4.2, 7).translate(0, 2.1, 0),
      new THREE.CylinderGeometry(0.06, 0.1, 1.4, 6).rotateZ(0.28).translate(-0.22, 4.2, 0.08),
    ]);
    const trunk1 = new THREE.CylinderGeometry(0.1, 0.21, 4.2, 6).translate(0, 2.1, 0);
    const trunk2 = new THREE.CylinderGeometry(0.09, 0.19, 4.0, 5).translate(0, 2.0, 0);
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    for (let tier = 0; tier < 5; tier++) {
      const r = 1.32 - tier * 0.18;
      const py = 2.4 + tier * 0.88;
      c0.push(...makeSprigCluster(0, py, 0, r, 1.1, tier * 0.7, 0.18, true));
      if (tier % 2 === 0) c1.push(...makeSprigCluster(0, py, 0, r * 1.1, 1.35, tier * 0.7, 0.12, false));
    }
    const c2 = [...makeSprigCluster(0, 4.1, 0, 1.5, 4.0, 0.4, 0.06, false)];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 7. Courtyard Ginkgo (金叶银杏, ~5.3m base height)
  const courtyardGinkgo = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.12, 0.2, 2.4, 7).translate(0, 1.2, 0),
      new THREE.CylinderGeometry(0.055, 0.085, 1.35, 6).rotateZ(0.45).translate(-0.35, 2.65, 0.1),
      new THREE.CylinderGeometry(0.055, 0.085, 1.35, 6).rotateZ(-0.42).translate(0.35, 2.65, -0.1),
      new THREE.CylinderGeometry(0.045, 0.075, 1.2, 6).rotateX(0.4).translate(0.05, 2.7, 0.35),
    ]);
    const trunk1 = new THREE.CylinderGeometry(0.1, 0.19, 2.8, 6).translate(0, 1.4, 0);
    const trunk2 = new THREE.CylinderGeometry(0.09, 0.18, 2.7, 5).translate(0, 1.35, 0);
    const lobes: Array<[number, number, number, number, number]> = [
      [0, 3.85, 0, 1.42, 1.25],
      [-0.82, 3.35, 0.35, 1.12, 0.98],
      [0.78, 3.45, -0.3, 1.15, 1.02],
      [0.15, 3.35, 0.82, 1.05, 0.95],
      [-0.2, 4.45, -0.18, 1.02, 0.92],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    lobes.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 1.1, 0.16, true));
      if (idx < 3) c1.push(...makeSprigCluster(px, py, pz, r * 1.15, h * 1.15, idx * 1.1, 0.12, false));
    });
    const c2 = [...makeSprigCluster(0, 3.7, 0, 2.0, 2.2, 0.5, 0.06, false)];
    const winterCrown0 = makeBareBranchCrown(lobes, 3, 0.085, 5, 2.25, 0.15);
    const winterCrown1 = makeBareBranchCrown(lobes.slice(0, 3), 2, 0.075, 4, 2.35, 0.12);
    const winterCrown2 = makeBareBranchCrown(lobes.slice(0, 2), 1, 0.07, 4, 2.3, 0.1);
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
      winterCrown0,
      winterCrown1,
      winterCrown2,
    };
  })();

  // 8. East Bamboo Clump (翠竹丛, ~5.3m base height)
  const bambooClump = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.036, 0.052, 5.2, 6).translate(0, 2.6, 0),
      new THREE.CylinderGeometry(0.032, 0.048, 4.8, 6).rotateZ(0.06).translate(-0.14, 2.4, 0.1),
      new THREE.CylinderGeometry(0.03, 0.044, 4.5, 6).rotateX(-0.06).translate(0.12, 2.25, -0.12),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.034, 0.05, 5.0, 5).translate(0, 2.5, 0),
      new THREE.CylinderGeometry(0.03, 0.045, 4.5, 5).rotateZ(0.06).translate(-0.12, 2.25, 0.1),
    ]);
    const trunk2 = new THREE.CylinderGeometry(0.04, 0.055, 4.8, 4).translate(0, 2.4, 0);
    const c0 = [
      ...makeSprigCluster(0, 4.85, 0, 0.92, 0.72, 0.2, 0.18, true),
      ...makeSprigCluster(-0.24, 4.35, 0.18, 0.82, 0.68, 1.1, 0.18, false),
      ...makeSprigCluster(0.24, 3.95, -0.18, 0.78, 0.65, 2.2, 0.18, false),
      ...makeSprigCluster(0.08, 3.45, 0.2, 0.7, 0.6, 3.1, 0.18, false),
    ];
    const c1 = [
      ...makeSprigCluster(0, 4.4, 0, 1.05, 1.3, 0.5, 0.12, false),
    ];
    const c2 = [
      ...makeSprigCluster(0, 4.3, 0, 1.1, 1.4, 0.5, 0.06, false),
    ];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 9. Understory Forest Ferns & Mossy Woodland Shrubs (enriched fuller fronds)
  const understoryShrub = (() => {
    const trunk0 = new THREE.CylinderGeometry(0.04, 0.06, 0.34, 5).translate(0, 0.06, 0);
    const trunk1 = trunk0.clone();
    const trunk2 = trunk0.clone();
    const c0 = [
      ...makeSprigCluster(0, 0.44, 0, 0.92, 0.65, 0.4, 0.28, true),
      ...makeSprigCluster(0.32, 0.36, -0.18, 0.68, 0.52, 1.6, 0.25, false),
      ...makeSprigCluster(-0.28, 0.34, 0.22, 0.62, 0.48, 2.7, 0.26, false),
    ];
    const c1 = [...makeSprigCluster(0, 0.4, 0, 0.94, 0.62, 0.4, 0.2, false)];
    const c2 = [...makeSprigCluster(0, 0.38, 0, 0.94, 0.58, 0.4, 0.1, false)];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 10. Ancient Broadleaf / Camphor & Banyan Giant (古樟/古榕, ~16.4m base height, gnarled buttresses & spreading crown)
  const ancientBroadleaf = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.38, 0.72, 4.8, 9).rotateZ(0.05).translate(0.06, 1.95, 0),
      new THREE.CylinderGeometry(0.26, 0.42, 4.4, 8).rotateZ(-0.09).translate(-0.08, 6.2, 0.06),
      // Gnarled buttress roots extending -0.45m below origin for slope security
      new THREE.CylinderGeometry(0.16, 0.34, 2.6, 6).rotateZ(0.48).translate(-0.48, 0.45, 0.16),
      new THREE.CylinderGeometry(0.16, 0.34, 2.6, 6).rotateZ(-0.44).translate(0.48, 0.45, -0.14),
      new THREE.CylinderGeometry(0.15, 0.32, 2.5, 6).rotateX(0.46).translate(0.14, 0.42, 0.46),
      new THREE.CylinderGeometry(0.14, 0.3, 2.4, 6).rotateX(-0.44).translate(-0.14, 0.42, -0.44),
      // Wide spreading limbs
      new THREE.CylinderGeometry(0.12, 0.24, 5.2, 7).rotateZ(0.74).translate(-1.95, 8.8, 0.35),
      new THREE.CylinderGeometry(0.12, 0.24, 5.4, 7).rotateZ(-0.72).translate(2.05, 9.2, -0.32),
      new THREE.CylinderGeometry(0.11, 0.22, 4.8, 7).rotateX(0.68).translate(0.28, 9.4, 1.85),
      new THREE.CylinderGeometry(0.1, 0.2, 4.6, 7).rotateX(-0.7).translate(-0.3, 9.6, -1.78),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.28, 0.66, 8.8, 6).translate(0, 3.9, 0),
      new THREE.CylinderGeometry(0.12, 0.22, 4.6, 5).rotateZ(0.75).translate(-1.7, 8.6, 0.2),
      new THREE.CylinderGeometry(0.12, 0.22, 4.6, 5).rotateZ(-0.72).translate(1.8, 8.9, -0.2),
    ]);
    const trunk2 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.24, 0.6, 9.2, 5).translate(0, 4.1, 0),
    ]);

    const canopyPuffs: Array<[number, number, number, number, number]> = [
      [-3.5, 10.6, 0.55, 3.2, 2.1],
      [3.65, 11.1, -0.45, 3.3, 2.15],
      [0.45, 11.4, 3.35, 3.05, 2.05],
      [-0.45, 11.6, -3.25, 2.95, 2.0],
      [-1.7, 13.0, 1.35, 3.1, 2.2],
      [1.8, 13.3, -1.25, 3.05, 2.2],
      [0.0, 14.5, 0.0, 3.65, 2.45],
      [-0.85, 15.2, -0.65, 2.55, 1.85],
      [0.75, 15.4, 0.6, 2.45, 1.8],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    canopyPuffs.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 0.78, 0.2, true));
      if (idx < 7) {
        c1.push(...makeSprigCluster(px, py, pz, r * 1.1, h * 1.1, idx * 0.85, 0.14, false));
      }
    });
    const c2 = [...makeSprigCluster(0, 12.2, 0, 5.8, 5.2, 0.3, 0.08, false)];
    const winterCrown0 = makeBareBranchCrown(canopyPuffs, 3, 0.24, 5, 8.15, 0.16);
    const winterCrown1 = makeBareBranchCrown(canopyPuffs.slice(0, 5), 2, 0.21, 4, 8.0, 0.14);
    const winterCrown2 = makeBareBranchCrown(canopyPuffs.slice(0, 3), 1, 0.18, 4, 8.2, 0.08);
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
      winterCrown0,
      winterCrown1,
      winterCrown2,
    };
  })();

  // 11. Landmark Millennia Ginkgo (千年古银杏, ~17.5m base height, gnarled buttresses, massive limbs, winter bare skeleton)
  const millenniaGinkgo = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.46, 0.88, 5.2, 10).rotateZ(0.04).translate(0.04, 2.2, 0),
      new THREE.CylinderGeometry(0.32, 0.48, 4.8, 9).rotateZ(-0.07).translate(-0.06, 6.8, 0.04),
      new THREE.CylinderGeometry(0.18, 0.42, 3.1, 7).rotateZ(0.54).translate(-0.66, 0.55, 0.22),
      new THREE.CylinderGeometry(0.18, 0.42, 3.1, 7).rotateZ(-0.5).translate(0.66, 0.55, -0.2),
      new THREE.CylinderGeometry(0.17, 0.38, 2.9, 7).rotateX(0.52).translate(0.2, 0.5, 0.62),
      new THREE.CylinderGeometry(0.17, 0.38, 2.9, 7).rotateX(-0.5).translate(-0.2, 0.5, -0.6),
      new THREE.CylinderGeometry(0.14, 0.28, 5.8, 7).rotateZ(0.76).translate(-2.2, 9.2, 0.42),
      new THREE.CylinderGeometry(0.14, 0.28, 5.8, 7).rotateZ(-0.74).translate(2.3, 9.5, -0.36),
      new THREE.CylinderGeometry(0.12, 0.24, 5.2, 7).rotateX(0.7).translate(0.32, 9.8, 2.05),
      new THREE.CylinderGeometry(0.12, 0.24, 5.0, 7).rotateX(-0.72).translate(-0.34, 10.0, -1.95),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.34, 0.82, 9.2, 6).translate(0, 4.1, 0),
      new THREE.CylinderGeometry(0.14, 0.26, 4.8, 5).rotateZ(0.76).translate(-1.9, 9.0, 0.24),
      new THREE.CylinderGeometry(0.14, 0.26, 4.8, 5).rotateZ(-0.74).translate(2.0, 9.2, -0.24),
    ]);
    const trunk2 = new THREE.CylinderGeometry(0.3, 0.75, 9.6, 5).translate(0, 4.3, 0);

    const lobes: Array<[number, number, number, number, number]> = [
      [-3.9, 11.0, 0.65, 3.4, 2.2],
      [4.0, 11.4, -0.55, 3.5, 2.25],
      [0.55, 11.8, 3.6, 3.2, 2.1],
      [-0.55, 12.0, -3.5, 3.1, 2.05],
      [-1.9, 13.6, 1.5, 3.3, 2.3],
      [2.0, 13.9, -1.4, 3.25, 2.25],
      [0.0, 15.2, 0.0, 3.9, 2.55],
      [-1.1, 16.0, -0.8, 2.8, 1.95],
      [0.95, 16.2, 0.75, 2.7, 1.9],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    lobes.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 0.82, 0.18, true));
      if (idx < 7) c1.push(...makeSprigCluster(px, py, pz, r * 1.1, h * 1.1, idx * 0.85, 0.14, false));
    });
    const c2 = [...makeSprigCluster(0, 13.0, 0, 6.1, 5.6, 0.35, 0.08, false)];
    const winterCrown0 = makeBareBranchCrown(lobes, 3, 0.26, 5, 8.75, 0.16);
    const winterCrown1 = makeBareBranchCrown(lobes.slice(0, 5), 2, 0.22, 4, 8.45, 0.14);
    const winterCrown2 = makeBareBranchCrown(lobes.slice(0, 3), 1, 0.19, 4, 8.7, 0.08);
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
      winterCrown0,
      winterCrown1,
      winterCrown2,
    };
  })();

  // 12. Landmark Millennia Twisted Pine (千年古松, ~16.2m gnarled asymmetrical cliff pine)
  const millenniaPine = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.4, 0.78, 5.4, 9).rotateZ(0.14).translate(-0.28, 2.3, 0),
      new THREE.CylinderGeometry(0.26, 0.42, 5.8, 8).rotateZ(-0.2).translate(0.18, 7.2, 0.12),
      new THREE.CylinderGeometry(0.16, 0.36, 2.8, 6).rotateZ(0.52).translate(-0.74, 0.46, 0.18),
      new THREE.CylinderGeometry(0.16, 0.36, 2.8, 6).rotateZ(-0.48).translate(0.44, 0.46, -0.2),
      new THREE.CylinderGeometry(0.13, 0.25, 6.2, 7).rotateZ(0.96).translate(-2.4, 8.2, 0.4),
      new THREE.CylinderGeometry(0.12, 0.22, 5.4, 7).rotateZ(-0.88).translate(2.2, 9.6, -0.4),
      new THREE.CylinderGeometry(0.11, 0.2, 4.4, 6).rotateX(0.84).translate(0.4, 10.6, 1.8),
    ]);
    const trunk1 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.28, 0.72, 10.2, 6).translate(0, 4.6, 0),
      new THREE.CylinderGeometry(0.12, 0.22, 5.2, 5).rotateZ(0.92).translate(-2.1, 8.2, 0.3),
    ]);
    const trunk2 = new THREE.CylinderGeometry(0.24, 0.66, 10.4, 5).translate(0, 4.7, 0);
    const pads: Array<[number, number, number, number, number]> = [
      [-4.2, 8.8, 0.55, 3.1, 1.45],
      [3.9, 10.4, -0.55, 2.95, 1.4],
      [0.65, 11.4, 3.0, 2.8, 1.35],
      [-1.4, 12.6, -1.6, 3.2, 1.55],
      [1.2, 13.8, 0.9, 2.95, 1.45],
      [-0.2, 15.0, -0.1, 3.1, 1.55],
    ];
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    pads.forEach(([px, py, pz, r, h], idx) => {
      c0.push(...makeSprigCluster(px, py, pz, r, h, idx * 0.95, 0.16, true));
      if (idx < 4) c1.push(...makeSprigCluster(px, py, pz, r * 1.12, h * 1.12, idx * 0.95, 0.12, false));
    });
    const c2 = [...makeSprigCluster(0, 12.2, 0, 5.6, 4.8, 0.4, 0.08, false)];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  // 13. Landmark Millennia Temple Cypress (千年古柏, ~17.8m columnar fluted trunk & layered cloud crown)
  const millenniaCypress = (() => {
    const trunk0 = mergeTreeGeometries([
      new THREE.CylinderGeometry(0.36, 0.82, 8.4, 10).translate(0, 3.8, 0),
      new THREE.CylinderGeometry(0.18, 0.36, 7.6, 8).rotateZ(0.08).translate(-0.22, 10.8, 0.1),
      new THREE.CylinderGeometry(0.16, 0.36, 2.7, 6).rotateZ(0.46).translate(-0.62, 0.45, 0.2),
      new THREE.CylinderGeometry(0.16, 0.36, 2.7, 6).rotateZ(-0.46).translate(0.62, 0.45, -0.2),
      new THREE.CylinderGeometry(0.11, 0.2, 3.8, 6).rotateZ(0.62).translate(-1.35, 7.8, 0.2),
      new THREE.CylinderGeometry(0.11, 0.2, 3.8, 6).rotateZ(-0.62).translate(1.35, 8.6, -0.2),
    ]);
    const trunk1 = new THREE.CylinderGeometry(0.24, 0.76, 14.5, 6).translate(0, 6.8, 0);
    const trunk2 = new THREE.CylinderGeometry(0.2, 0.68, 14.2, 5).translate(0, 6.7, 0);
    const c0: THREE.BufferGeometry[] = [];
    const c1: THREE.BufferGeometry[] = [];
    for (let tier = 0; tier < 7; tier++) {
      const r = 3.1 - tier * 0.28;
      const py = 6.8 + tier * 1.55;
      const ox = tier % 2 === 0 ? -0.3 : 0.32;
      c0.push(...makeSprigCluster(ox, py, 0, r, 1.9, tier * 0.85, 0.18, true));
      if (tier % 2 === 0) c1.push(...makeSprigCluster(ox, py, 0, r * 1.1, 2.25, tier * 0.85, 0.14, false));
    }
    const c2 = [...makeSprigCluster(0, 11.8, 0, 3.3, 9.6, 0.4, 0.08, false)];
    return {
      trunk0,
      crown0: mergeTreeGeometries(c0),
      trunk1,
      crown1: mergeTreeGeometries(c1),
      trunk2,
      crown2: mergeTreeGeometries(c2),
    };
  })();

  return {
    mountainPine,
    alpineFir,
    mountainCypress,
    ancientBroadleaf,
    dwarfPine,
    courtyardPine,
    courtyardCypress,
    courtyardGinkgo,
    bambooClump,
    understoryShrub,
    millenniaGinkgo,
    millenniaPine,
    millenniaCypress,
  };
}

/**
 * Instanced 3-Tier Distance LOD Manager (`near <= 48m`, `mid 48..125m`, `far > 125m`)
 * using zero-GC prepacked Float32Array matrix/color buffers so hundreds of realistic trees
 * render with minimal draw calls and dynamic shadow-casting cutoff.
 */
export function createV74TreeLodSpecies(
  items: V74TreeInstanceSpec[],
  geos: V74TreeLodTierGeos,
  trunkMat: THREE.Material,
  crownMat: THREE.Material,
  crownDepthMat: THREE.Material,
  colorFn: (item: V74TreeInstanceSpec, target: THREE.Color) => void,
  namePrefix: string,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  seasonKind: V74TreeSeasonKind = "evergreen",
): V74TreeLodSpeciesHandle {
  disposables.push(
    geos.trunk0,
    geos.crown0,
    geos.trunk1,
    geos.crown1,
    geos.trunk2,
    geos.crown2,
  );
  if (geos.winterCrown0) disposables.push(geos.winterCrown0);
  if (geos.winterCrown1) disposables.push(geos.winterCrown1);
  if (geos.winterCrown2) disposables.push(geos.winterCrown2);

  const group = new THREE.Group();
  group.name = `${namePrefix}-lod-group`;
  const count = items.length;
  if (count === 0) {
    return {
      group,
      update: () => false,
      setSeasonState: () => {},
      setWarmupMode: () => {},
      getCounts: () => ({ lod0: 0, lod1: 0, lod2: 0 }),
    };
  }

  const packedMatrices = new Float32Array(count * 16);
  const baseColors = new Float32Array(count * 3);
  const packedColors = new Float32Array(count * 3);
  const posXYZ = new Float32Array(count * 3);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rotX, it.rotY, it.rotZ);
    dummy.scale.set(it.scaleX, it.scaleY, it.scaleZ);
    dummy.updateMatrix();
    packedMatrices.set(dummy.matrix.elements, i * 16);
    posXYZ[i * 3] = it.x;
    posXYZ[i * 3 + 1] = it.y;
    posXYZ[i * 3 + 2] = it.z;

    colorFn(it, col);
    baseColors[i * 3] = col.r;
    baseColors[i * 3 + 1] = col.g;
    baseColors[i * 3 + 2] = col.b;
    packedColors[i * 3] = col.r;
    packedColors[i * 3 + 1] = col.g;
    packedColors[i * 3 + 2] = col.b;
  }

  const makeTierPair = (
    tGeo: THREE.BufferGeometry,
    cGeo: THREE.BufferGeometry,
    tier: 0 | 1 | 2,
    tierCastShadow: boolean,
  ) => {
    const tInst = new THREE.InstancedMesh(tGeo, trunkMat, count);
    tInst.name = `${namePrefix}-lod${tier}-trunks`;
    tInst.castShadow = tierCastShadow;
    tInst.receiveShadow = true;
    tInst.frustumCulled = false;
    tInst.count = 0;

    const cInst = new THREE.InstancedMesh(cGeo, crownMat, count);
    cInst.name = `${namePrefix}-lod${tier}-crowns`;
    cInst.castShadow = tierCastShadow;
    cInst.receiveShadow = true;
    cInst.frustumCulled = false;
    cInst.customDepthMaterial = crownDepthMat;
    cInst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    cInst.count = 0;

    group.add(tInst, cInst);
    return { tInst, cInst };
  };

  const b0 = makeTierPair(geos.trunk0, geos.crown0, 0, castShadow);
  const b1 = makeTierPair(geos.trunk1, geos.crown1, 1, castShadow);
  const b2 = makeTierPair(geos.trunk2, geos.crown2, 2, false);

  b0.tInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  b0.cInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  b1.tInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  b1.cInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  b2.tInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  b2.cInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Stagger rebuild thresholds per species so LOD buckets never rebuild all at once on the same frame
  let nameHash = 0;
  for (let i = 0; i < namePrefix.length; i++) {
    nameHash = (nameHash * 31 + namePrefix.charCodeAt(i)) | 0;
  }
  const staggerBucket = Math.abs(nameHash) % 7;
  const moveThresholdSq = 20.0 + staggerBucket * 2.5;

  let initialized = false;
  let colorsDirty = true;
  let lastLodEnabled = true;
  let lastCamX = Infinity;
  let lastCamY = Infinity;
  let lastCamZ = Infinity;
  let c0 = 0;
  let c1 = 0;
  let c2 = 0;

  const update = (camX: number, camY: number, camZ: number, lodEnabled: boolean): boolean => {
    const dxCam = camX - lastCamX;
    const dyCam = camY - lastCamY;
    const dzCam = camZ - lastCamZ;
    const camMovedSq = dxCam * dxCam + dyCam * dyCam + dzCam * dzCam;

    if (
      initialized &&
      !colorsDirty &&
      lodEnabled === lastLodEnabled &&
      (!lodEnabled || camMovedSq < moveThresholdSq)
    ) {
      return false;
    }

    const needColorUpload = colorsDirty || !initialized;
    initialized = true;
    colorsDirty = false;
    lastLodEnabled = lodEnabled;
    lastCamX = camX;
    lastCamY = camY;
    lastCamZ = camZ;

    const m0 = b0.tInst.instanceMatrix.array as Float32Array;
    const cm0 = b0.cInst.instanceMatrix.array as Float32Array;
    const col0 = b0.cInst.instanceColor!.array as Float32Array;

    const m1 = b1.tInst.instanceMatrix.array as Float32Array;
    const cm1 = b1.cInst.instanceMatrix.array as Float32Array;
    const col1 = b1.cInst.instanceColor!.array as Float32Array;

    const m2 = b2.tInst.instanceMatrix.array as Float32Array;
    const cm2 = b2.cInst.instanceMatrix.array as Float32Array;
    const col2 = b2.cInst.instanceColor!.array as Float32Array;

    c0 = 0;
    c1 = 0;
    c2 = 0;

    const nearSq = 40 * 40;
    const midSq = 105 * 105;

    for (let i = 0; i < count; i++) {
      let tier = 0;
      if (lodEnabled) {
        const dx = posXYZ[i * 3] - camX;
        const dy = posXYZ[i * 3 + 1] - camY;
        const dz = posXYZ[i * 3 + 2] - camZ;
        const dSq = dx * dx + dy * dy * 0.35 + dz * dz;
        if (dSq > midSq) tier = 2;
        else if (dSq > nearSq) tier = 1;
      }

      const mOff = i * 16;
      const cOff = i * 3;
      if (tier === 0) {
        const dM = c0 * 16;
        const dC = c0 * 3;
        for (let k = 0; k < 16; k++) {
          const val = packedMatrices[mOff + k];
          m0[dM + k] = val;
          cm0[dM + k] = val;
        }
        col0[dC] = packedColors[cOff];
        col0[dC + 1] = packedColors[cOff + 1];
        col0[dC + 2] = packedColors[cOff + 2];
        c0++;
      } else if (tier === 1) {
        const dM = c1 * 16;
        const dC = c1 * 3;
        for (let k = 0; k < 16; k++) {
          const val = packedMatrices[mOff + k];
          m1[dM + k] = val;
          cm1[dM + k] = val;
        }
        col1[dC] = packedColors[cOff];
        col1[dC + 1] = packedColors[cOff + 1];
        col1[dC + 2] = packedColors[cOff + 2];
        c1++;
      } else {
        const dM = c2 * 16;
        const dC = c2 * 3;
        for (let k = 0; k < 16; k++) {
          const val = packedMatrices[mOff + k];
          m2[dM + k] = val;
          cm2[dM + k] = val;
        }
        col2[dC] = packedColors[cOff];
        col2[dC + 1] = packedColors[cOff + 1];
        col2[dC + 2] = packedColors[cOff + 2];
        c2++;
      }
    }

    b0.tInst.count = c0;
    b0.cInst.count = c0;
    if (c0 > 0) {
      b0.tInst.instanceMatrix.needsUpdate = true;
      b0.cInst.instanceMatrix.needsUpdate = true;
      if (needColorUpload) b0.cInst.instanceColor!.needsUpdate = true;
    }

    b1.tInst.count = c1;
    b1.cInst.count = c1;
    if (c1 > 0) {
      b1.tInst.instanceMatrix.needsUpdate = true;
      b1.cInst.instanceMatrix.needsUpdate = true;
      if (needColorUpload) b1.cInst.instanceColor!.needsUpdate = true;
    }

    b2.tInst.count = c2;
    b2.cInst.count = c2;
    if (c2 > 0) {
      b2.tInst.instanceMatrix.needsUpdate = true;
      b2.cInst.instanceMatrix.needsUpdate = true;
      if (needColorUpload) b2.cInst.instanceColor!.needsUpdate = true;
    }
    return true;
  };

  let winterBareActive = false;
  const applyCrownVisualMode = (useWinterBare: boolean) => {
    winterBareActive = useWinterBare && Boolean(geos.winterCrown0);
    if (winterBareActive) {
      b0.cInst.geometry = geos.winterCrown0!;
      b1.cInst.geometry = geos.winterCrown1 ?? geos.winterCrown0!;
      b2.cInst.geometry = geos.winterCrown2 ?? geos.winterCrown1 ?? geos.winterCrown0!;
      b0.cInst.material = trunkMat;
      b1.cInst.material = trunkMat;
      b2.cInst.material = trunkMat;
      b0.cInst.customDepthMaterial = undefined as unknown as THREE.Material;
      b1.cInst.customDepthMaterial = undefined as unknown as THREE.Material;
      b2.cInst.customDepthMaterial = undefined as unknown as THREE.Material;
    } else {
      b0.cInst.geometry = geos.crown0;
      b1.cInst.geometry = geos.crown1;
      b2.cInst.geometry = geos.crown2;
      b0.cInst.material = crownMat;
      b1.cInst.material = crownMat;
      b2.cInst.material = crownMat;
      b0.cInst.customDepthMaterial = crownDepthMat;
      b1.cInst.customDepthMaterial = crownDepthMat;
      b2.cInst.customDepthMaterial = crownDepthMat;
    }
  };

  let currentSeasonKey = "summer|0.00";
  const setSeasonState = (
    season: "spring" | "summer" | "autumn" | "winter",
    snowCover: number,
  ) => {
    const quantizedSnow = Math.round(Math.max(0, Math.min(1, snowCover)) * 20) / 20;
    const key = `${season}|${quantizedSnow.toFixed(2)}`;
    if (key === currentSeasonKey) return;
    currentSeasonKey = key;

    const useBareBranches = seasonKind === "deciduous" && season === "winter" && Boolean(geos.winterCrown0);
    applyCrownVisualMode(useBareBranches);

    for (let i = 0; i < count; i++) {
      let r = baseColors[i * 3];
      let g = baseColors[i * 3 + 1];
      let b = baseColors[i * 3 + 2];

      if (seasonKind === "deciduous") {
        const isGinkgoLike = r > 0.5;
        if (useBareBranches) {
          const v = 0.84 + hashSeed(i, 79) * 0.22;
          r = v;
          g = v * 0.96;
          b = v * 0.92;
        } else if (season === "spring") {
          if (isGinkgoLike) {
            r = 0.46 + (r - 0.5) * 0.4;
            g = Math.min(1, 0.7 + g * 0.14);
            b = 0.24 + b * 0.2;
          } else {
            r = r * 0.82 + 0.09;
            g = Math.min(1, g * 1.15 + 0.06);
            b = b * 0.92;
          }
        } else if (season === "summer") {
          if (isGinkgoLike) {
            r = r * 0.58;
            g = Math.min(1, g * 0.94);
            b = b * 0.88;
          } else {
            r = r * 0.82;
            g = Math.min(1, g * 1.0);
            b = b * 0.92;
          }
        } else if (season === "autumn") {
          if (isGinkgoLike) {
            r = Math.min(1, r * 1.18 + 0.14);
            g = Math.min(1, g * 0.96 + 0.02);
            b = b * 0.34;
          } else {
            const huePick = hashSeed(i, 43);
            if (huePick < 0.38) {
              r = 0.78 + huePick * 0.2;
              g = 0.36 + huePick * 0.25;
              b = 0.14;
            } else if (huePick < 0.74) {
              r = 0.76 + (huePick - 0.38) * 0.3;
              g = 0.58 + (huePick - 0.38) * 0.2;
              b = 0.16;
            } else {
              r = 0.56;
              g = 0.44;
              b = 0.24;
            }
          }
        } else {
          r = 0.62;
          g = 0.56;
          b = 0.5;
        }
      } else if (seasonKind === "bamboo") {
        if (season === "spring") {
          r *= 0.92;
          g = Math.min(1, g * 1.14);
          b *= 0.92;
        } else if (season === "autumn") {
          r = Math.min(1, r * 2.1 + 0.12);
          g = g * 0.78;
          b = b * 0.48;
        } else if (season === "winter") {
          const dry = 0.88 + hashSeed(i, 67) * 0.24;
          r = Math.min(1, 0.92 * dry);
          g = Math.min(1, 0.34 * dry);
          b = Math.min(1, 0.12 * dry);
        }
      } else if (seasonKind === "shrub") {
        if (season === "spring") {
          r *= 0.94;
          g = Math.min(1, g * 1.16);
        } else if (season === "autumn") {
          r = Math.min(1, 0.88);
          g = g * 0.62;
          b = b * 0.34;
        } else if (season === "winter") {
          const w = hashSeed(i, 91);
          r = 0.72 + w * 0.22;
          g = 0.24 + w * 0.08;
          b = 0.09 + w * 0.04;
        }
      } else {
        // Conifers (pine / fir / cypress): textures are strongly green-dominant (G ≈ 1.5–1.9x R in linear space),
        // so winter/autumn must raise R strongly over G to render truly yellowed/withered foliage.
        if (season === "spring") {
          g = Math.min(1, g * 1.07);
        } else if (season === "autumn") {
          const a = hashSeed(i, 37);
          r = Math.min(1, 0.56 + a * 0.34);
          g = Math.min(1, 0.36 - a * 0.05);
          b = 0.15 + a * 0.04;
        } else if (season === "winter") {
          const v = hashSeed(i, 53);
          if (v < 0.48) {
            // Dry yellowed golden needles
            r = 0.90 + v * 0.18;
            g = 0.33 + v * 0.08;
            b = 0.11 + v * 0.04;
          } else if (v < 0.84) {
            // Withered tawny-brown ochre
            r = 0.78 + (v - 0.48) * 0.32;
            g = 0.24 + (v - 0.48) * 0.08;
            b = 0.09 + (v - 0.48) * 0.03;
          } else {
            // Dry muted straw-olive
            r = 0.66;
            g = 0.29;
            b = 0.12;
          }
        }
      }

      if (season === "winter" && snowCover > 0.05 && !useBareBranches) {
        const frost = Math.min(0.18, snowCover * 0.18);
        r = r * (1 - frost) + 0.78 * frost;
        g = g * (1 - frost) + 0.74 * frost;
        b = b * (1 - frost) + 0.68 * frost;
      }

      packedColors[i * 3] = Math.max(0, Math.min(1, r));
      packedColors[i * 3 + 1] = Math.max(0, Math.min(1, g));
      packedColors[i * 3 + 2] = Math.max(0, Math.min(1, b));
    }

    colorsDirty = true;
    initialized = false;
  };

  let savedWarmup: { c0: number; c1: number; c2: number } | null = null;
  const setWarmupMode = (active: boolean) => {
    if (active) {
      savedWarmup = { c0: b0.tInst.count, c1: b1.tInst.count, c2: b2.tInst.count };
      for (const pair of [b0, b1, b2]) {
        pair.tInst.count = Math.min(1, count);
        pair.cInst.count = Math.min(1, count);
      }
    } else if (savedWarmup) {
      b0.tInst.count = savedWarmup.c0;
      b0.cInst.count = savedWarmup.c0;
      b1.tInst.count = savedWarmup.c1;
      b1.cInst.count = savedWarmup.c1;
      b2.tInst.count = savedWarmup.c2;
      b2.cInst.count = savedWarmup.c2;
      savedWarmup = null;
    }
  };

  // Seed initial LOD0 state centered at South Gate spawn so first frame has full geometry ready before updateFrame runs
  update(0, 1.65, 68, true);

  return {
    group,
    update,
    setSeasonState,
    setWarmupMode,
    getCounts: () => ({ lod0: c0, lod1: c1, lod2: c2 }),
  };
}
