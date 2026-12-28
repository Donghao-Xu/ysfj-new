import * as THREE from "three";
import type { V92MaterialLibrary } from "./v92Materials";

export type V92OfferingKind = "incense" | "flowers" | "lamp";

export interface V92IncenseRig {
  /** Camera-space viewmodel group (attach directly to PerspectiveCamera). */
  group: THREE.Group;
  /** Starts the serene 2.8s 4-stage 3-stick incense offering ritual. */
  startOffering: (onPlantInCenser: () => void) => void;
  /** Starts any of the 3 offering rituals ("incense" | "flowers" | "lamp") with matching sculpted hands & prop. */
  startRitual: (kind: V92OfferingKind, onComplete: () => void) => void;
  /** True while any offering animation is currently playing. */
  isActive: () => boolean;
  /** Per-frame update (dt in seconds). Returns gentle camera reverent pitch/dip offsets. */
  update: (dt: number) => { dipY: number; pitch: number };
  /** Immediate cancel (e.g., on teleport or entering overview mode). */
  cancel: () => void;
  dispose: () => void;
}

interface FingerRig {
  base: THREE.Group;
  mid: THREE.Group;
  dist: THREE.Group;
  restBaseX: number;
  restBaseZ: number;
}

interface HandRig {
  root: THREE.Group;
  fingers: FingerRig[];
  thumbBase: THREE.Group;
  thumbDist: THREE.Group;
  side: -1 | 1;
}

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a smooth single-cupped curved lotus petal geometry pointing along +Y, curving slightly inward. */
function buildLotusPetalGeo(length: number, width: number, cupDepth: number): THREE.BufferGeometry {
  const segU = 10;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = base, 1 = pointed tip
    // Classic graceful lotus petal width silhouette: narrow stem base, broad belly, crisp soft point
    const halfW = width * 0.5 * Math.sin(Math.pow(v, 0.72) * Math.PI) * (1 - 0.14 * v * v);
    const y = v * length;
    // Gentle outward-then-upward arch along petal spine
    const spineZ = Math.sin(v * Math.PI) * cupDepth * 0.65 - v * v * cupDepth * 0.45;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0..1 across width
      const s = u * 2 - 1; // -1..1
      const x = s * halfW;
      // Lateral transverse cupping so petal cradles the center softly
      const cup = (1 - s * s) * cupDepth * Math.sin(v * Math.PI);
      const z = spineZ - cup;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a flared draped sleeve lathe with subtle longitudinal cloth folds. */
function buildDrapedSleeveGeo(
  rWrist: number,
  rElbow: number,
  length: number,
  foldAmp: number,
): THREE.BufferGeometry {
  const segR = 24;
  const segY = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const t = iy / segY; // 0 = cuff opening, 1 = deep forearm toward body
    const y = -t * length;
    const baseR = THREE.MathUtils.lerp(rWrist, rElbow, Math.pow(t, 0.85)) + Math.sin(t * Math.PI) * 0.008;
    // Slight natural cloth droop near the wrist mouth (-Z / -Y gravity bias)
    const droop = (1 - t * 0.65) * 0.012;
    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const ang = u * Math.PI * 2;
      const folds =
        (Math.sin(ang * 5 + 0.4) * 0.55 + Math.cos(ang * 9 - 0.8) * 0.35 + Math.sin(ang * 3) * 0.2) *
        foldAmp *
        (0.45 + 0.55 * (1 - t));
      const r = baseR + folds;
      positions.push(Math.cos(ang) * r, y - Math.sin(ang) * droop * 0.25, Math.sin(ang) * r * 1.12);
      uvs.push(u, t);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * (segR + 1) + ir;
      const b = a + 1;
      const c = a + (segR + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * First-person anatomically sculpted paired monastic hands supporting all THREE sacred rituals:
 *   - "incense" (`上香礼敬`): 3 strictly parallel sandalwood incense sticks w/ glowing embers & smoke wisps
 *   - "flowers" (`献花供佛`): sculpted 14-petal pink-and-cream lotus blossom w/ curved stem & cupped leaf
 *   - "lamp"    (`燃灯供明`): carved antique-brass lotus butter lamp w/ molten oil pool & flickering flame
 *
 * Anatomy highlights: procedural warm skin texture w/ subtle palm lines & knuckle blush, contoured
 * palm (thenar + hypothenar muscle pads + metacarpal bridge), 3-segment articulated tapered fingers
 * with rounded knuckles and delicate pale fingernails, 2-segment opposable thumb, slender wrist
 * wearing a 14-bead sandalwood mala bracelet (`佛珠手串`), crisp layered white inner cuff, and
 * draped flared woven monastic robe sleeves.
 */
export function createV92IncenseRig(mats: V92MaterialLibrary): V92IncenseRig {
  const group = new THREE.Group();
  group.name = "V92_FP_Incense_Rig";
  group.visible = false;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = (t: THREE.CanvasTexture | null): THREE.CanvasTexture | null => {
    if (t) textures.push(t);
    return t;
  };

  // --- Procedural realistic organic textures ---
  const skinTex = trackTex(
    makeCanvasTexture(512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0.0, "#e5bfa0");
      grad.addColorStop(0.45, "#dbb08e");
      grad.addColorStop(1.0, "#c89774");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle soft warm knuckle / fingertip blush patches
      for (const [bx, by, br, alpha] of [
        [0.25, 0.22, 0.18, 0.16],
        [0.52, 0.18, 0.2, 0.14],
        [0.74, 0.34, 0.18, 0.12],
        [0.36, 0.72, 0.22, 0.14],
      ] as const) {
        const rg = ctx.createRadialGradient(w * bx, h * by, 4, w * bx, h * by, w * br);
        rg.addColorStop(0, `rgba(196,112,86,${alpha})`);
        rg.addColorStop(1, "rgba(196,112,86,0)");
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }

      // Soft delicate palm creases (subtle warm sienna)
      ctx.strokeStyle = "rgba(142,88,60,0.22)";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w * 0.18, h * 0.38);
      ctx.quadraticCurveTo(w * 0.48, h * 0.42, w * 0.8, h * 0.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h * 0.56);
      ctx.quadraticCurveTo(w * 0.46, h * 0.52, w * 0.72, h * 0.64);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.44);
      ctx.quadraticCurveTo(w * 0.4, h * 0.66, w * 0.34, h * 0.86);
      ctx.stroke();

      // Very fine skin micro-grain (deterministic pseudo-random so no Math.random artifacts)
      for (let i = 0; i < 650; i++) {
        const px = ((i * 73) % 499) / 499 * w;
        const py = ((i * 151) % 491) / 491 * h;
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,236,220,0.08)" : "rgba(130,82,54,0.06)";
        ctx.fillRect(px, py, 2, 2);
      }
    }),
  );

  const sleeveTex = trackTex(
    makeCanvasTexture(512, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0.0, "#5c3f28");
      g.addColorStop(0.25, "#745236");
      g.addColorStop(0.55, "#5e412a");
      g.addColorStop(0.8, "#725034");
      g.addColorStop(1.0, "#5c3f28");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Subtle woven linen cross-hatch
      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? "rgba(255,232,200,0.045)" : "rgba(28,18,10,0.06)";
        ctx.fillRect(0, y, w, 1.5);
      }
      for (let x = 0; x < w; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? "rgba(255,232,200,0.035)" : "rgba(28,18,10,0.05)";
        ctx.fillRect(x, 0, 1.5, h);
      }
    }),
  );

  const cuffTex = trackTex(
    makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#e6dcc7";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 5) {
        ctx.fillStyle = y % 10 === 0 ? "rgba(180,165,138,0.16)" : "rgba(255,255,255,0.22)";
        ctx.fillRect(0, y, w, 1.5);
      }
      // Subtle stitched gold-tan border hem near cuff lip
      ctx.strokeStyle = "#b59668";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.14);
      ctx.lineTo(w, h * 0.14);
      ctx.stroke();
    }),
  );

  const lotusPetalTex = trackTex(
    makeCanvasTexture(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0.0, "#fbf1e4");
      g.addColorStop(0.32, "#f9dfe0");
      g.addColorStop(0.72, "#eeb3c0");
      g.addColorStop(1.0, "#d77c96");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(196,96,126,0.22)";
      ctx.lineWidth = 1.6;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h);
        ctx.quadraticCurveTo(w * (0.5 + i * 0.08), h * 0.52, w * (0.5 + i * 0.045), h * 0.04);
        ctx.stroke();
      }
    }),
  );
  if (lotusPetalTex) {
    lotusPetalTex.wrapS = THREE.ClampToEdgeWrapping;
    lotusPetalTex.wrapT = THREE.ClampToEdgeWrapping;
  }

  // --- Tracked materials ---
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinTex ? 0xffffff : 0xdcb28f,
      ...(skinTex ? { map: skinTex } : {}),
      roughness: 0.62,
      metalness: 0.01,
    }),
  );
  const nailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4dfd4,
      roughness: 0.28,
      metalness: 0.03,
    }),
  );
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: sleeveTex ? 0xffffff : 0x6b4d33,
      ...(sleeveTex ? { map: sleeveTex } : {}),
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const innerCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: cuffTex ? 0xffffff : 0xe4dac4,
      ...(cuffTex ? { map: cuffTex } : {}),
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const malaBeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e3a1f,
      roughness: 0.34,
      metalness: 0.06,
    }),
  );
  const malaGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc99c42,
      roughness: 0.28,
      metalness: 0.82,
    }),
  );
  const tasselSilkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c2824,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );

  // Incense materials
  const stickBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9d6d40,
      roughness: 0.76,
      metalness: 0.0,
    }),
  );
  const ashTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9d4cc,
      roughness: 0.92,
    }),
  );
  const emberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6e24,
      emissive: 0xff5a14,
      emissiveIntensity: 2.4,
      roughness: 0.35,
    }),
  );
  const smokeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4f0e8,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );

  // Lotus flower materials
  const lotusPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: lotusPetalTex ? 0xffffff : 0xf0b5c0,
      ...(lotusPetalTex ? { map: lotusPetalTex, emissiveMap: lotusPetalTex } : {}),
      emissive: 0xe69aae,
      emissiveIntensity: 0.14,
      roughness: 0.44,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const lotusInnerPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbeae6,
      emissive: 0xf2c2c6,
      emissiveIntensity: 0.18,
      roughness: 0.4,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const lotusStemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x456e38,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const lotusLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6633,
      roughness: 0.62,
      metalness: 0.03,
      side: THREE.DoubleSide,
    }),
  );
  const lotusPodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdba938,
      emissive: 0xb07c1c,
      emissiveIntensity: 0.15,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );

  // Butter lamp materials
  const antiqueBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc89a42,
      roughness: 0.26,
      metalness: 0.88,
    }),
  );
  const gheeOilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffc85e,
      emissive: 0xff9e2c,
      emissiveIntensity: 0.68,
      roughness: 0.18,
      metalness: 0.05,
    }),
  );
  const wickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b2016,
      roughness: 0.9,
    }),
  );
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff9b28,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff5cb,
    }),
  );
  const flameHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc062,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  // Inner pivot translated & tilted calmly across the 4 ritual stages
  const handsPivot = new THREE.Group();
  handsPivot.name = "Offering_Hands_Pivot";
  group.add(handsPivot);

  // --- Shared sculpted hand geometries ---
  const palmCoreGeo = trackGeo(new THREE.SphereGeometry(0.044, 18, 14));
  const thenarGeo = trackGeo(new THREE.SphereGeometry(0.025, 14, 12));
  const hypothenarGeo = trackGeo(new THREE.SphereGeometry(0.021, 14, 12));
  const knuckleRidgeGeo = trackGeo(new THREE.CapsuleGeometry(0.011, 0.044, 6, 12));
  const jointGeo = trackGeo(new THREE.SphereGeometry(1, 10, 8));
  const phalanxGeo = trackGeo(new THREE.CylinderGeometry(0.84, 1.0, 1, 10));
  const tipGeo = trackGeo(new THREE.SphereGeometry(1, 10, 8));
  const nailGeo = trackGeo(new THREE.SphereGeometry(1, 8, 6));
  const wristGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.024, 0.0),
        new THREE.Vector2(0.026, 0.022),
        new THREE.Vector2(0.029, 0.056),
        new THREE.Vector2(0.033, 0.095),
      ],
      16,
    ),
  );
  const malaBeadGeo = trackGeo(new THREE.SphereGeometry(0.0056, 10, 8));
  const guruBeadGeo = trackGeo(new THREE.SphereGeometry(0.0072, 10, 8));
  const tasselGeo = trackGeo(new THREE.ConeGeometry(0.0046, 0.022, 8));
  const innerCuffGeo = trackGeo(buildDrapedSleeveGeo(0.038, 0.044, 0.058, 0.0018));
  const robeSleeveGeo = trackGeo(buildDrapedSleeveGeo(0.054, 0.088, 0.28, 0.0055));

  const buildSculptedHand = (side: -1 | 1): HandRig => {
    // side = -1 -> viewer left hand, side = +1 -> viewer right hand
    const root = new THREE.Group();
    root.name = side === -1 ? "Monastic_Hand_Left" : "Monastic_Hand_Right";
    handsPivot.add(root);

    // 1. Contoured anatomical palm (flattened along X so palms face inward cleanly)
    const palmCore = new THREE.Mesh(palmCoreGeo, skinMat);
    palmCore.scale.set(0.34, 1.08, 0.84);
    palmCore.position.set(0, 0.0, 0);
    root.add(palmCore);

    // Soft rounded thenar muscle pad at thumb base (viewer-facing +Z inner-lower edge)
    const thenar = new THREE.Mesh(thenarGeo, skinMat);
    thenar.scale.set(0.62, 1.18, 0.86);
    thenar.position.set(-side * 0.005, -0.016, 0.022);
    root.add(thenar);

    // Soft rounded hypothenar muscle ridge along pinky (-Z) palm border
    const hypo = new THREE.Mesh(hypothenarGeo, skinMat);
    hypo.scale.set(0.56, 1.32, 0.72);
    hypo.position.set(-side * 0.003, -0.012, -0.023);
    root.add(hypo);

    // Metacarpal knuckle arch crowning the palm
    const ridge = new THREE.Mesh(knuckleRidgeGeo, skinMat);
    ridge.rotation.x = Math.PI * 0.5;
    ridge.scale.set(0.95, 1.0, 1.02);
    ridge.position.set(0.001 * side, 0.04, 0.0);
    root.add(ridge);

    // 2. Four articulated 3-segment tapered fingers (index at +Z -> pinky at -Z)
    const fingerSpecs = [
      { z: 0.024, y: 0.041, r: 0.0076, l1: 0.032, l2: 0.022, l3: 0.017, splay: 0.05 }, // Index
      { z: 0.008, y: 0.045, r: 0.0079, l1: 0.036, l2: 0.024, l3: 0.018, splay: 0.0 },  // Middle
      { z: -0.008, y: 0.043, r: 0.0074, l1: 0.033, l2: 0.022, l3: 0.017, splay: -0.04 }, // Ring
      { z: -0.023, y: 0.037, r: 0.0063, l1: 0.025, l2: 0.017, l3: 0.014, splay: -0.09 }, // Pinky
    ];

    const fingers: FingerRig[] = fingerSpecs.map((spec) => {
      const base = new THREE.Group();
      base.position.set(0, spec.y, spec.z);
      base.rotation.x = spec.splay;
      root.add(base);

      // MCP knuckle sphere
      const k1 = new THREE.Mesh(jointGeo, skinMat);
      k1.scale.setScalar(spec.r * 1.06);
      base.add(k1);

      // Proximal phalanx
      const p1 = new THREE.Mesh(phalanxGeo, skinMat);
      p1.scale.set(spec.r, spec.l1, spec.r);
      p1.position.y = spec.l1 * 0.5;
      base.add(p1);

      // Middle phalanx pivot
      const mid = new THREE.Group();
      mid.position.y = spec.l1;
      base.add(mid);

      const r2 = spec.r * 0.85;
      const k2 = new THREE.Mesh(jointGeo, skinMat);
      k2.scale.setScalar(r2 * 1.02);
      mid.add(k2);

      const p2 = new THREE.Mesh(phalanxGeo, skinMat);
      p2.scale.set(r2, spec.l2, r2);
      p2.position.y = spec.l2 * 0.5;
      mid.add(p2);

      // Distal phalanx pivot
      const dist = new THREE.Group();
      dist.position.y = spec.l2;
      mid.add(dist);

      const r3 = r2 * 0.85;
      const k3 = new THREE.Mesh(jointGeo, skinMat);
      k3.scale.setScalar(r3 * 1.0);
      dist.add(k3);

      const p3 = new THREE.Mesh(phalanxGeo, skinMat);
      p3.scale.set(r3, spec.l3, r3);
      p3.position.y = spec.l3 * 0.5;
      dist.add(p3);

      // Soft rounded fingertip pad
      const tip = new THREE.Mesh(tipGeo, skinMat);
      tip.scale.set(r3 * 0.86, r3 * 1.08, r3 * 0.86);
      tip.position.y = spec.l3;
      dist.add(tip);

      // Delicate pale fingernail plate on dorsal (+side * X) face
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.scale.set(r3 * 0.22, r3 * 0.92, r3 * 0.68);
      nail.position.set(side * r3 * 0.72, spec.l3 * 0.72, 0);
      dist.add(nail);

      return { base, mid, dist, restBaseX: spec.splay, restBaseZ: side * 0.1 };
    });

    // 3. Opposable 2-segment sculpted thumb on near (+Z) edge
    const thumbBase = new THREE.Group();
    thumbBase.position.set(-side * 0.008, -0.006, 0.032);
    root.add(thumbBase);

    const tk1 = new THREE.Mesh(jointGeo, skinMat);
    tk1.scale.setScalar(0.0102);
    thumbBase.add(tk1);

    const tp1 = new THREE.Mesh(phalanxGeo, skinMat);
    tp1.scale.set(0.0094, 0.028, 0.0094);
    tp1.position.y = 0.014;
    thumbBase.add(tp1);

    const thumbDist = new THREE.Group();
    thumbDist.position.y = 0.028;
    thumbBase.add(thumbDist);

    const tk2 = new THREE.Mesh(jointGeo, skinMat);
    tk2.scale.setScalar(0.0084);
    thumbDist.add(tk2);

    const tp2 = new THREE.Mesh(phalanxGeo, skinMat);
    tp2.scale.set(0.0082, 0.022, 0.0082);
    tp2.position.y = 0.011;
    thumbDist.add(tp2);

    const tTip = new THREE.Mesh(tipGeo, skinMat);
    tTip.scale.set(0.0072, 0.0086, 0.0072);
    tTip.position.y = 0.022;
    thumbDist.add(tTip);

    const tNail = new THREE.Mesh(nailGeo, nailMat);
    tNail.scale.set(0.0022, 0.0082, 0.0058);
    tNail.position.set(side * 0.0062, 0.016, 0);
    thumbDist.add(tNail);

    // 4. Sculpted slender wrist + mala bracelet (on left wrist) + layered white cuff + wide monastic sleeve
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.008, -0.044, 0.004);
    armPivot.rotation.set(-0.78, 0, side * 0.34);
    root.add(armPivot);

    const wrist = new THREE.Mesh(wristGeo, skinMat);
    wrist.rotation.x = Math.PI;
    wrist.scale.set(0.84, 1.0, 1.12);
    wrist.position.y = 0.008;
    armPivot.add(wrist);

    // 14-bead sandalwood mala bracelet (`佛珠手串`) circling left wrist
    if (side === -1) {
      const malaRing = new THREE.Group();
      malaRing.position.set(0, -0.024, 0);
      armPivot.add(malaRing);
      const beadCount = 14;
      for (let i = 0; i < beadCount; i++) {
        const a = (i / beadCount) * Math.PI * 2;
        const bead = new THREE.Mesh(i === 0 ? guruBeadGeo : malaBeadGeo, i === 0 ? malaGoldMat : malaBeadMat);
        bead.position.set(Math.cos(a) * 0.0265, 0, Math.sin(a) * 0.033);
        malaRing.add(bead);
      }
      const tassel = new THREE.Mesh(tasselGeo, tasselSilkMat);
      tassel.position.set(0.031, -0.012, 0.0);
      tassel.rotation.z = 0.25;
      malaRing.add(tassel);
    }

    const innerCuff = new THREE.Mesh(innerCuffGeo, innerCuffMat);
    innerCuff.position.y = -0.042;
    armPivot.add(innerCuff);

    const robeSleeve = new THREE.Mesh(robeSleeveGeo, sleeveMat);
    robeSleeve.position.y = -0.058;
    armPivot.add(robeSleeve);

    return { root, fingers, thumbBase, thumbDist, side };
  };

  const leftHand = buildSculptedHand(-1);
  const rightHand = buildSculptedHand(1);
  const hands = [leftHand, rightHand];

  // --- Pose articulation helper for the 3 offerings ---
  const applyHandPose = (kind: V92OfferingKind) => {
    for (const h of hands) {
      const s = h.side;
      if (kind === "incense") {
        // Palms reverently joined cradling the 3 strictly parallel incense stems
        h.root.position.set(s * 0.036, -0.024, 0.0);
        h.root.rotation.set(0.04, s * 0.06, s * 0.14);
        h.fingers.forEach((f, idx) => {
          f.base.rotation.z = s * (0.08 + idx * 0.01);
          f.mid.rotation.z = s * 0.14;
          f.dist.rotation.z = s * 0.12;
        });
        h.thumbBase.rotation.set(-0.28, -s * 0.22, s * 0.22);
        h.thumbDist.rotation.set(-0.1, 0, s * 0.16);
      } else if (kind === "flowers") {
        // Tender open cupped lotus chalice cradling stem & leaf base so blossom shines unobstructed
        h.root.position.set(s * 0.052, -0.058, 0.018);
        h.root.rotation.set(-0.24, s * 0.34, s * 0.62);
        h.fingers.forEach((f, idx) => {
          f.base.rotation.z = s * (0.24 + idx * 0.02);
          f.mid.rotation.z = s * 0.32;
          f.dist.rotation.z = s * 0.24;
        });
        h.thumbBase.rotation.set(-0.42, -s * 0.32, s * 0.12);
        h.thumbDist.rotation.set(-0.14, 0, s * 0.22);
      } else {
        // Calm respectful cradle around the antique-brass butter lamp foot
        h.root.position.set(s * 0.066, -0.046, 0.014);
        h.root.rotation.set(-0.16, s * 0.28, s * 0.42);
        h.fingers.forEach((f, idx) => {
          f.base.rotation.z = s * (0.18 + idx * 0.015);
          f.mid.rotation.z = s * 0.26;
          f.dist.rotation.z = s * 0.22;
        });
        h.thumbBase.rotation.set(-0.32, -s * 0.28, s * 0.18);
        h.thumbDist.rotation.set(-0.12, 0, s * 0.18);
      }
    }
  };

  // =========================================================================
  // 1. INCENSE GROUP (`上香礼敬`): 3 strictly parallel sandalwood sticks
  // =========================================================================
  const incenseGroup = new THREE.Group();
  incenseGroup.name = "Three_Parallel_Incense_Sticks";
  incenseGroup.position.set(0, 0.058, -0.004);
  handsPivot.add(incenseGroup);

  const stickGeo = trackGeo(new THREE.CylinderGeometry(0.0036, 0.0034, 0.34, 10));
  const stickBaseGeo = trackGeo(new THREE.CylinderGeometry(0.0026, 0.0024, 0.075, 10));
  const ashGeo = trackGeo(new THREE.CylinderGeometry(0.0038, 0.0037, 0.026, 10));
  const emberGeo = trackGeo(new THREE.SphereGeometry(0.0048, 10, 8));
  const wispGeo = trackGeo(new THREE.SphereGeometry(0.014, 8, 6));

  const wisps: Array<{ mesh: THREE.Mesh; phase: number; baseX: number }> = [];
  const stickSpacingM = 0.017;
  for (let i = 0; i < 3; i++) {
    const sx = (i - 1) * stickSpacingM;
    const one = new THREE.Group();
    one.position.set(sx, 0, 0);
    one.rotation.z = -(i - 1) * 0.006;
    incenseGroup.add(one);

    const root = new THREE.Mesh(stickBaseGeo, mats.cinnabarWood);
    root.position.y = -0.088;
    one.add(root);

    const body = new THREE.Mesh(stickGeo, stickBodyMat);
    body.position.y = 0.115;
    one.add(body);

    const ash = new THREE.Mesh(ashGeo, ashTipMat);
    ash.position.y = 0.295;
    one.add(ash);

    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.y = 0.312;
    one.add(ember);

    for (let wi = 0; wi < 2; wi++) {
      const w = new THREE.Mesh(wispGeo, smokeMat);
      w.position.set(sx, 0.34, 0);
      incenseGroup.add(w);
      wisps.push({ mesh: w, phase: (i * 0.33 + wi * 0.5) % 1, baseX: sx });
    }
  }

  // =========================================================================
  // 2. FLOWERS GROUP (`献花供佛`): Sculpted 14-petal pink & cream lotus blossom
  // =========================================================================
  const flowersGroup = new THREE.Group();
  flowersGroup.name = "Offering_Lotus_Blossom";
  flowersGroup.position.set(0, -0.012, -0.006);
  flowersGroup.visible = false;
  handsPivot.add(flowersGroup);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.095, 0.012),
    new THREE.Vector3(-0.006, 0.0, 0.002),
    new THREE.Vector3(0.004, 0.092, -0.006),
    new THREE.Vector3(0.0, 0.165, -0.01),
  ]);
  const stemGeo = trackGeo(new THREE.TubeGeometry(stemCurve, 18, 0.0056, 8, false));
  const stemMesh = new THREE.Mesh(stemGeo, lotusStemMat);
  flowersGroup.add(stemMesh);

  // Cupped scalloped emerald lotus leaf collar under the blossom
  const leafGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.004, 0.0),
        new THREE.Vector2(0.036, 0.006),
        new THREE.Vector2(0.072, 0.022),
        new THREE.Vector2(0.096, 0.028),
      ],
      20,
    ),
  );
  const leafMesh = new THREE.Mesh(leafGeo, lotusLeafMat);
  leafMesh.position.set(0, 0.118, -0.008);
  leafMesh.rotation.x = 0.22;
  flowersGroup.add(leafMesh);

  // Small delicate bud leaf peeking at the side
  const sideLeafGeo = trackGeo(buildLotusPetalGeo(0.068, 0.038, 0.01));
  const sideLeaf = new THREE.Mesh(sideLeafGeo, lotusLeafMat);
  sideLeaf.position.set(-0.004, 0.062, 0.002);
  sideLeaf.rotation.set(0.28, -0.3, 0.92);
  flowersGroup.add(sideLeaf);

  // Blossom crown angled subtly toward viewer for immediate visual beauty
  const bloomGroup = new THREE.Group();
  bloomGroup.position.set(0, 0.168, -0.01);
  bloomGroup.rotation.x = 0.36;
  flowersGroup.add(bloomGroup);

  const podGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.01, 0.024, 14));
  const pod = new THREE.Mesh(podGeo, lotusPodMat);
  pod.position.y = 0.014;
  bloomGroup.add(pod);

  const stamenGeo = trackGeo(new THREE.SphereGeometry(0.0028, 6, 6));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const dot = new THREE.Mesh(stamenGeo, gheeOilMat);
    dot.position.set(Math.cos(a) * 0.023, 0.027, Math.sin(a) * 0.023);
    bloomGroup.add(dot);
  }

  const innerPetalGeo = trackGeo(buildLotusPetalGeo(0.072, 0.038, 0.014));
  const outerPetalGeo = trackGeo(buildLotusPetalGeo(0.088, 0.048, 0.016));

  // 6 upright cupped pearl-cream inner petals
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pPivot = new THREE.Group();
    pPivot.rotation.y = a;
    const petal = new THREE.Mesh(innerPetalGeo, lotusInnerPetalMat);
    petal.position.set(0, 0.006, 0.016);
    petal.rotation.x = 0.44;
    pPivot.add(petal);
    bloomGroup.add(pPivot);
  }
  // 8 gently opened pink-tipped outer petals staggered cleanly
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.22;
    const pPivot = new THREE.Group();
    pPivot.rotation.y = a;
    const petal = new THREE.Mesh(outerPetalGeo, lotusPetalMat);
    petal.position.set(0, 0.002, 0.021);
    petal.rotation.x = 0.92;
    pPivot.add(petal);
    bloomGroup.add(pPivot);
  }

  // =========================================================================
  // 3. LAMP GROUP (`燃灯供明`): Carved antique-brass lotus butter lamp
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.name = "Offering_Lotus_Butter_Lamp";
  lampGroup.position.set(0, -0.056, -0.012);
  lampGroup.visible = false;
  handsPivot.add(lampGroup);

  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.044, 0.0),
    new THREE.Vector2(0.046, 0.012),
    new THREE.Vector2(0.026, 0.024),
    new THREE.Vector2(0.015, 0.046),
    new THREE.Vector2(0.018, 0.072),
    new THREE.Vector2(0.036, 0.092),
    new THREE.Vector2(0.062, 0.124),
    new THREE.Vector2(0.069, 0.146),
    new THREE.Vector2(0.063, 0.148),
    new THREE.Vector2(0.052, 0.128),
    new THREE.Vector2(0.02, 0.118),
    new THREE.Vector2(0.0, 0.118),
  ];
  const cupGeo = trackGeo(new THREE.LatheGeometry(cupProfile, 28));
  const cupMesh = new THREE.Mesh(cupGeo, antiqueBrassMat);
  lampGroup.add(cupMesh);

  // Sculpted brass lotus petals embracing the outside of the butter lamp bowl
  const brassPetalGeo = trackGeo(buildLotusPetalGeo(0.054, 0.032, 0.008));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pPivot = new THREE.Group();
    pPivot.rotation.y = a;
    const bp = new THREE.Mesh(brassPetalGeo, antiqueBrassMat);
    bp.position.set(0, 0.092, 0.043);
    bp.rotation.x = 0.56;
    pPivot.add(bp);
    lampGroup.add(pPivot);
  }

  // Molten golden ghee oil surface + wick + teardrop flickering flame
  const oilGeo = trackGeo(new THREE.CircleGeometry(0.056, 22));
  const oilMesh = new THREE.Mesh(oilGeo, gheeOilMat);
  oilMesh.rotation.x = -Math.PI * 0.5;
  oilMesh.position.y = 0.136;
  lampGroup.add(oilMesh);

  const wickGeo = trackGeo(new THREE.CylinderGeometry(0.0024, 0.0028, 0.018, 6));
  const wickMesh = new THREE.Mesh(wickGeo, wickMat);
  wickMesh.position.y = 0.143;
  lampGroup.add(wickMesh);

  const flameProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0095, 0.008),
    new THREE.Vector2(0.011, 0.019),
    new THREE.Vector2(0.0068, 0.034),
    new THREE.Vector2(0.002, 0.048),
    new THREE.Vector2(0.0, 0.056),
  ];
  const flameOuterGeo = trackGeo(new THREE.LatheGeometry(flameProfile, 14));
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.146;
  lampGroup.add(flameGroup);

  const flameOuter = new THREE.Mesh(flameOuterGeo, flameOuterMat);
  flameGroup.add(flameOuter);

  const flameCore = new THREE.Mesh(flameOuterGeo, flameCoreMat);
  flameCore.scale.set(0.55, 0.62, 0.55);
  flameCore.position.y = 0.004;
  flameGroup.add(flameCore);

  const haloGeo = trackGeo(new THREE.SphereGeometry(0.048, 12, 10));
  const flameHalo = new THREE.Mesh(haloGeo, flameHaloMat);
  flameHalo.position.y = 0.022;
  flameGroup.add(flameHalo);

  // --- Animation state ---
  let active = false;
  let activeKind: V92OfferingKind = "incense";
  let timer = 0;
  let completed = false;
  let completeCb: (() => void) | null = null;
  let elapsed = 0;

  const durationFor = (kind: V92OfferingKind) =>
    kind === "incense" ? 2.8 : kind === "lamp" ? 2.7 : 2.6;

  const smooth = (t: number) => t * t * (3 - 2 * t);

  const startRitual = (kind: V92OfferingKind, onComplete: () => void) => {
    active = true;
    activeKind = kind;
    timer = 0;
    completed = false;
    completeCb = onComplete;
    group.visible = true;
    incenseGroup.visible = kind === "incense";
    flowersGroup.visible = kind === "flowers";
    lampGroup.visible = kind === "lamp";
    applyHandPose(kind);
  };

  const startOffering = (onPlantInCenser: () => void) => {
    startRitual("incense", onPlantInCenser);
  };

  const cancel = () => {
    active = false;
    timer = 0;
    completed = false;
    completeCb = null;
    group.visible = false;
    incenseGroup.visible = false;
    flowersGroup.visible = false;
    lampGroup.visible = false;
  };

  const update = (dt: number): { dipY: number; pitch: number } => {
    elapsed += dt;
    if (!active) return { dipY: 0, pitch: 0 };

    const dur = durationFor(activeKind);
    timer += dt;
    const p = Math.min(1, timer / dur);

    let px = 0;
    let py = -0.34;
    let pz = -0.46;
    let rx = 0.14;
    let rz = 0;
    let dipY = 0;
    let pitch = 0;

    if (activeKind === "incense") {
      if (p < 0.22) {
        const k = smooth(p / 0.22);
        py = THREE.MathUtils.lerp(-0.48, -0.22, k);
        pz = THREE.MathUtils.lerp(-0.4, -0.48, k);
        rx = THREE.MathUtils.lerp(0.32, 0.16, k);
        dipY = -0.02 * k;
      } else if (p < 0.52) {
        const k = smooth((p - 0.22) / 0.3);
        py = THREE.MathUtils.lerp(-0.22, -0.08, k);
        pz = THREE.MathUtils.lerp(-0.48, -0.44, k);
        rx = THREE.MathUtils.lerp(0.16, 0.26, k);
        dipY = -0.02 - 0.05 * Math.sin(k * Math.PI);
        pitch = -0.06 * Math.sin(k * Math.PI);
      } else if (p < 0.78) {
        const k = (p - 0.52) / 0.26;
        const bow = Math.sin(k * Math.PI);
        py = -0.08 - 0.06 * bow;
        pz = -0.44 - 0.04 * bow;
        rx = 0.26 + 0.16 * bow;
        dipY = -0.14 * bow;
        pitch = -0.16 * bow;
      } else {
        const k = smooth((p - 0.78) / 0.22);
        if (!completed && p >= 0.82) {
          completed = true;
          incenseGroup.visible = false;
          completeCb?.();
        }
        py = THREE.MathUtils.lerp(-0.08, -0.36, k);
        pz = THREE.MathUtils.lerp(-0.44, -0.66, Math.sin(k * Math.PI * 0.65));
        rx = THREE.MathUtils.lerp(0.26, 0.44, k);
        dipY = -0.06 * (1 - k);
        pitch = -0.08 * (1 - k);
      }

      // Delicate rising wisps off the 3 glowing ember tips
      for (const w of wisps) {
        const cyc = (elapsed * 0.55 + w.phase) % 1;
        w.mesh.position.set(
          w.baseX + Math.sin(elapsed * 2.1 + w.phase * 6.28) * 0.012,
          0.33 + cyc * 0.16,
          -0.012 * cyc,
        );
        const s = 0.45 + cyc * 1.15;
        w.mesh.scale.set(s, s * 1.1, s);
      }
    } else if (activeKind === "flowers") {
      if (p < 0.25) {
        const k = smooth(p / 0.25);
        py = THREE.MathUtils.lerp(-0.46, -0.2, k);
        pz = THREE.MathUtils.lerp(-0.42, -0.48, k);
        rx = THREE.MathUtils.lerp(0.28, 0.12, k);
        dipY = -0.02 * k;
      } else if (p < 0.56) {
        const k = smooth((p - 0.25) / 0.31);
        py = THREE.MathUtils.lerp(-0.2, -0.1, k);
        pz = THREE.MathUtils.lerp(-0.48, -0.44, k);
        rx = THREE.MathUtils.lerp(0.12, 0.2, k);
        rz = Math.sin(k * Math.PI) * 0.025;
        pitch = -0.08 * Math.sin(k * Math.PI);
        dipY = -0.04 * Math.sin(k * Math.PI);
      } else if (p < 0.8) {
        const k = smooth((p - 0.56) / 0.24);
        py = THREE.MathUtils.lerp(-0.1, -0.15, k);
        pz = THREE.MathUtils.lerp(-0.44, -0.62, k);
        rx = THREE.MathUtils.lerp(0.2, 0.32, k);
        pitch = -0.1 * Math.sin(k * Math.PI);
        dipY = -0.09 * Math.sin(k * Math.PI);
      } else {
        const k = smooth((p - 0.8) / 0.2);
        if (!completed && p >= 0.8) {
          completed = true;
          flowersGroup.visible = false;
          completeCb?.();
        }
        py = THREE.MathUtils.lerp(-0.15, -0.42, k);
        pz = THREE.MathUtils.lerp(-0.62, -0.44, k);
        rx = THREE.MathUtils.lerp(0.32, 0.42, k);
        dipY = -0.04 * (1 - k);
      }
      // Subtle living blossom sway
      bloomGroup.rotation.z = Math.sin(elapsed * 2.4) * 0.03;
    } else {
      // "lamp" (`燃灯供明`) — steady reverent hands keeping flame upright & bright
      if (p < 0.26) {
        const k = smooth(p / 0.26);
        py = THREE.MathUtils.lerp(-0.46, -0.18, k);
        pz = THREE.MathUtils.lerp(-0.42, -0.47, k);
        rx = THREE.MathUtils.lerp(0.18, 0.04, k);
      } else if (p < 0.58) {
        const k = smooth((p - 0.26) / 0.32);
        py = THREE.MathUtils.lerp(-0.18, -0.11, k);
        pz = THREE.MathUtils.lerp(-0.47, -0.43, k);
        rx = THREE.MathUtils.lerp(0.04, 0.08, k);
        pitch = -0.06 * Math.sin(k * Math.PI);
        dipY = -0.03 * Math.sin(k * Math.PI);
      } else if (p < 0.8) {
        const k = smooth((p - 0.58) / 0.22);
        py = THREE.MathUtils.lerp(-0.11, -0.16, k);
        pz = THREE.MathUtils.lerp(-0.43, -0.62, k);
        rx = THREE.MathUtils.lerp(0.08, 0.14, k);
        pitch = -0.09 * Math.sin(k * Math.PI);
        dipY = -0.08 * Math.sin(k * Math.PI);
      } else {
        const k = smooth((p - 0.8) / 0.2);
        if (!completed && p >= 0.8) {
          completed = true;
          lampGroup.visible = false;
          completeCb?.();
        }
        py = THREE.MathUtils.lerp(-0.16, -0.42, k);
        pz = THREE.MathUtils.lerp(-0.62, -0.44, k);
        rx = THREE.MathUtils.lerp(0.14, 0.3, k);
      }
      // Organic warm butter-lamp flame flicker keeping flame vertical
      const f1 = Math.sin(elapsed * 11.4) * 0.07 + Math.sin(elapsed * 19.2) * 0.04;
      flameGroup.scale.set(1 + f1 * 0.4, 1 + f1 * 1.15, 1 + f1 * 0.4);
      flameGroup.rotation.z = Math.sin(elapsed * 6.5) * 0.055;
      flameHalo.scale.setScalar(1 + f1 * 0.65);
    }

    handsPivot.position.set(px, py, pz);
    handsPivot.rotation.set(rx, 0, rz);

    if (p >= 1) {
      cancel();
    }
    return { dipY, pitch };
  };

  const dispose = () => {
    cancel();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    startOffering,
    startRitual,
    isActive: () => active,
    update,
    cancel,
    dispose,
  };
}
