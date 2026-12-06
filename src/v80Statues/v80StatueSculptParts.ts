import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
  V80StatueMaterialKey,
  V80StatueMaterialPool,
} from "@/v80Statues/v80StatueMaterials";

export type StatueBuckets = Partial<Record<V80StatueMaterialKey, THREE.BufferGeometry[]>>;

export function pushPart(
  buckets: StatueBuckets,
  key: V80StatueMaterialKey,
  geo: THREE.BufferGeometry,
): void {
  const arr = buckets[key] ?? [];
  arr.push(geo);
  buckets[key] = arr;
}

export function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
    throw new Error("v80StatueSculptParts mergeSafe failed");
  }
  return m;
}

export function commitBucketsToGroup(
  buckets: StatueBuckets,
  group: THREE.Group,
  mats: V80StatueMaterialPool,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  namePrefix: string,
): void {
  for (const [key, geos] of Object.entries(buckets) as Array<
    [V80StatueMaterialKey, THREE.BufferGeometry[] | undefined]
  >) {
    if (!geos || geos.length === 0) continue;
    const merged = mergeSafe(geos);
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = `${namePrefix}-${key}`;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function boxPart(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

/**
 * Multi-tier lotus Xumi seat with upright + inverted sculpted lotus petals and gilt collar
 */
export function addLayeredLotusPedestal(
  buckets: StatueBuckets,
  x: number,
  baseY: number,
  z: number,
  scale: number,
  petalMat: V80StatueMaterialKey = "burnishedGilt",
  baseMat: V80StatueMaterialKey = "antiqueBronze",
): void {
  const s = scale;
  const lathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.76 * s, 0),
      new THREE.Vector2(0.68 * s, 0.08 * s),
      new THREE.Vector2(0.48 * s, 0.16 * s),
      new THREE.Vector2(0.56 * s, 0.22 * s),
      new THREE.Vector2(0.72 * s, 0.31 * s),
      new THREE.Vector2(0.6 * s, 0.34 * s),
      new THREE.Vector2(0.01 * s, 0.34 * s),
    ],
    22,
  ).toNonIndexed();
  lathe.translate(x, baseY, z);
  pushPart(buckets, baseMat, lathe);

  // Gilded collar ring at top rim
  const collar = new THREE.TorusGeometry(0.64 * s, 0.025 * s, 8, 22)
    .toNonIndexed()
    .rotateX(Math.PI * 0.5)
    .translate(x, baseY + 0.33 * s, z);
  pushPart(buckets, "burnishedGilt", collar);

  // 16 Upright + 16 inverted lotus petals
  for (let p = 0; p < 16; p++) {
    const ang = (p / 16) * Math.PI * 2;
    const upPetal = new THREE.SphereGeometry(0.14 * s, 8, 6).toNonIndexed();
    upPetal.scale(0.68, 1.24, 0.36);
    upPetal.rotateX(0.32);
    upPetal.rotateY(ang);
    upPetal.translate(
      x + Math.sin(ang) * 0.65 * s,
      baseY + 0.24 * s,
      z + Math.cos(ang) * 0.65 * s,
    );
    pushPart(buckets, petalMat, upPetal);

    const dnAng = ang + Math.PI / 16;
    const dnPetal = new THREE.SphereGeometry(0.125 * s, 7, 5).toNonIndexed();
    dnPetal.scale(0.7, 1.0, 0.36);
    dnPetal.rotateX(-0.38);
    dnPetal.rotateY(dnAng);
    dnPetal.translate(
      x + Math.sin(dnAng) * 0.64 * s,
      baseY + 0.08 * s,
      z + Math.cos(dnAng) * 0.64 * s,
    );
    pushPart(buckets, petalMat, dnPetal);
  }
}

/**
 * Multi-material openwork mandorla (bronze/gilt dual rings + radial lotus rays + flame tongues)
 */
export function addOpenworkMandorla(
  buckets: StatueBuckets,
  x: number,
  centerY: number,
  z: number,
  radiusX: number,
  radiusY: number,
  flameCount = 15,
  ringMat: V80StatueMaterialKey = "burnishedGilt",
  flameMat: V80StatueMaterialKey = "antiqueBronze",
): void {
  const innerRing = new THREE.TorusGeometry(radiusX * 0.41, 0.028 * radiusX, 8, 24)
    .toNonIndexed()
    .translate(x, centerY + radiusY * 0.3, z + 0.025);
  pushPart(buckets, ringMat, innerRing);

  const midRing = new THREE.TorusGeometry(radiusX * 0.72, 0.026 * radiusX, 8, 28).toNonIndexed();
  midRing.scale(1, radiusY / radiusX, 1);
  midRing.translate(x, centerY, z + 0.012);
  pushPart(buckets, ringMat, midRing);

  const outerRing = new THREE.TorusGeometry(radiusX, 0.042 * radiusX, 10, 32).toNonIndexed();
  outerRing.scale(1, radiusY / radiusX, 1);
  outerRing.translate(x, centerY, z);
  pushPart(buckets, flameMat, outerRing);

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const spoke = new THREE.CylinderGeometry(0.011 * radiusX, 0.015 * radiusX, radiusX * 0.62, 6).toNonIndexed();
    spoke.rotateZ(ang - Math.PI * 0.5);
    spoke.scale(1, radiusY / radiusX, 1);
    spoke.translate(
      x + Math.cos(ang) * radiusX * 0.62,
      centerY + Math.sin(ang) * radiusY * 0.62,
      z + 0.006,
    );
    pushPart(buckets, ringMat, spoke);
  }

  for (let i = 0; i < flameCount; i++) {
    const t = i / Math.max(1, flameCount - 1);
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.16, Math.PI * 1.16, t);
    const tipBoost = 1 + 0.16 * Math.sin(t * Math.PI);
    const flame = new THREE.ConeGeometry(0.068 * radiusX, 0.25 * radiusX * tipBoost, 5).toNonIndexed();
    flame.scale(0.84, 1.0, 0.42);
    flame.rotateZ(ang - Math.PI * 0.5 + Math.sin(i * 1.7) * 0.12);
    flame.translate(
      x + Math.cos(ang) * radiusX * 1.07,
      centerY + Math.sin(ang) * radiusY * 1.07,
      z,
    );
    pushPart(buckets, i % 2 === 0 ? ringMat : flameMat, flame);
  }
}

export type V80HeadDressStyle =
  | "buddha"
  | "five-buddha-crown"
  | "amitabha-crown"
  | "helmet"
  | "monk"
  | "bearded-patriarch"
  | "bearded-general";

/**
 * Contoured serene face with sculpted brow ridge, closed eyelids, nose bridge, lips, earlobes, urna & hair/crown
 */
export function addContouredHead(
  buckets: StatueBuckets,
  x: number,
  headCenterY: number,
  z: number,
  scale: number,
  style: V80HeadDressStyle,
  skinMat: V80StatueMaterialKey = "skinGold",
  hairMat: V80StatueMaterialKey = "hairDark",
  crownMat: V80StatueMaterialKey = "burnishedGilt",
): void {
  const s = scale;
  const neck = new THREE.CylinderGeometry(0.088 * s, 0.105 * s, 0.13 * s, 12).toNonIndexed();
  neck.translate(x, headCenterY - 0.16 * s, z);
  pushPart(buckets, skinMat, neck);

  // Subtle neck triple beauty lines (三道纹)
  for (let n = 0; n < 2; n++) {
    const fold = new THREE.TorusGeometry(0.095 * s, 0.008 * s, 5, 14)
      .toNonIndexed()
      .rotateX(Math.PI * 0.5)
      .translate(x, headCenterY - (0.14 + n * 0.03) * s, z + 0.01 * s);
    pushPart(buckets, skinMat, fold);
  }

  const head = new THREE.SphereGeometry(0.185 * s, 18, 14).toNonIndexed();
  head.scale(0.92, 1.09, 0.94);
  head.translate(x, headCenterY, z + 0.02 * s);
  pushPart(buckets, skinMat, head);

  // Nose bridge + nostrils
  const nose = new THREE.CylinderGeometry(0.014 * s, 0.025 * s, 0.085 * s, 6).toNonIndexed();
  nose.rotateX(-0.22);
  nose.translate(x, headCenterY - 0.012 * s, z + 0.186 * s);
  pushPart(buckets, skinMat, nose);

  // Serene curved upper/lower lips
  const lips = new THREE.SphereGeometry(0.036 * s, 8, 6).toNonIndexed();
  lips.scale(1.18, 0.38, 0.5);
  lips.translate(x, headCenterY - 0.078 * s, z + 0.172 * s);
  pushPart(buckets, style === "bearded-general" ? "kasayaCrimson" : skinMat, lips);

  // Contemplative arched brow ridges & half-closed eyelids
  for (const sx of [-1, 1] as const) {
    const brow = new THREE.TorusGeometry(0.038 * s, 0.0075 * s, 5, 10, Math.PI * 0.72).toNonIndexed();
    brow.rotateZ(sx * 0.18);
    brow.translate(x + sx * 0.056 * s, headCenterY + 0.022 * s, z + 0.168 * s);
    pushPart(buckets, style === "helmet" || style === "bearded-general" ? "hairDark" : skinMat, brow);

    const eyelid = new THREE.SphereGeometry(0.026 * s, 8, 6).toNonIndexed();
    eyelid.scale(1.2, 0.42, 0.55);
    eyelid.translate(x + sx * 0.055 * s, headCenterY + 0.016 * s, z + 0.174 * s);
    pushPart(buckets, skinMat, eyelid);

    // Elongated auspicious earlobes
    const ear = new THREE.SphereGeometry(0.044 * s, 8, 6).toNonIndexed();
    ear.scale(0.45, 2.25, 0.65);
    ear.translate(x + sx * 0.174 * s, headCenterY - 0.03 * s, z + 0.01 * s);
    pushPart(buckets, skinMat, ear);
  }

  // Urna jewel (白毫相)
  if (style !== "helmet" && style !== "bearded-general") {
    const urna = new THREE.SphereGeometry(0.017 * s, 8, 6).toNonIndexed();
    urna.translate(x, headCenterY + 0.048 * s, z + 0.186 * s);
    pushPart(buckets, "cintamaniGlow", urna);
  }

  if (style === "buddha") {
    // Cranial cap + spiral conch curls in rings + ushnisha + finial pearl
    const hairCap = new THREE.SphereGeometry(0.178 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54).toNonIndexed();
    hairCap.translate(x, headCenterY + 0.035 * s, z + 0.01 * s);
    const ush = new THREE.SphereGeometry(0.095 * s, 12, 10).toNonIndexed();
    ush.scale(1, 0.94, 1);
    ush.translate(x, headCenterY + 0.225 * s, z + 0.01 * s);
    pushPart(buckets, hairMat, hairCap);
    pushPart(buckets, hairMat, ush);

    for (let ring = 0; ring < 3; ring++) {
      const rRing = (0.165 - ring * 0.042) * s;
      const yRing = headCenterY + (0.09 + ring * 0.055) * s;
      const cnt = 12 - ring * 2;
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2;
        const curl = new THREE.SphereGeometry(0.025 * s, 6, 5).toNonIndexed();
        curl.translate(
          x + Math.sin(a) * rRing,
          yRing,
          z + 0.01 * s + Math.cos(a) * rRing,
        );
        pushPart(buckets, hairMat, curl);
      }
    }
    const jewel = new THREE.SphereGeometry(0.03 * s, 8, 6).toNonIndexed();
    jewel.translate(x, headCenterY + 0.305 * s, z + 0.01 * s);
    pushPart(buckets, "cintamaniGlow", jewel);
  } else if (style === "five-buddha-crown" || style === "amitabha-crown") {
    const chignon = new THREE.SphereGeometry(0.11 * s, 12, 10).toNonIndexed();
    chignon.scale(0.95, 1.35, 0.95);
    chignon.translate(x, headCenterY + 0.22 * s, z - 0.01 * s);
    pushPart(buckets, hairMat, chignon);

    const band = new THREE.CylinderGeometry(0.166 * s, 0.156 * s, 0.058 * s, 16).toNonIndexed();
    band.translate(x, headCenterY + 0.145 * s, z + 0.02 * s);
    pushPart(buckets, crownMat, band);

    for (let l = -2; l <= 2; l++) {
      const ang = l * 0.42;
      const leaf = new THREE.ConeGeometry(0.052 * s, (0.21 - Math.abs(l) * 0.022) * s, 5).toNonIndexed();
      leaf.scale(1, 1, 0.34);
      leaf.rotateY(-ang);
      leaf.translate(
        x + Math.sin(ang) * 0.16 * s,
        headCenterY + (0.24 - Math.abs(l) * 0.015) * s,
        z + 0.02 * s + Math.cos(ang) * 0.16 * s,
      );
      pushPart(buckets, crownMat, leaf);

      if (l === 0 && style === "amitabha-crown") {
        // Seated miniature Amitabha jewel emblem on front leaf
        const emblem = new THREE.SphereGeometry(0.026 * s, 8, 6).toNonIndexed();
        emblem.translate(x, headCenterY + 0.23 * s, z + 0.19 * s);
        pushPart(buckets, "cintamaniGlow", emblem);
      }
    }
    for (const sx of [-1, 1] as const) {
      const tassel = new THREE.CylinderGeometry(0.016 * s, 0.022 * s, 0.18 * s, 6).toNonIndexed();
      tassel.rotateZ(sx * 0.16);
      tassel.translate(x + sx * 0.185 * s, headCenterY + 0.04 * s, z + 0.01 * s);
      pushPart(buckets, crownMat, tassel);
    }
  } else if (style === "helmet") {
    const helm = new THREE.CylinderGeometry(0.14 * s, 0.195 * s, 0.18 * s, 12).toNonIndexed();
    helm.translate(x, headCenterY + 0.16 * s, z + 0.01 * s);
    const crest = new THREE.ConeGeometry(0.055 * s, 0.19 * s, 6).toNonIndexed();
    crest.translate(x, headCenterY + 0.32 * s, z + 0.01 * s);
    pushPart(buckets, crownMat, helm);
    pushPart(buckets, "burnishedGilt", crest);
    for (const sx of [-1, 1] as const) {
      const wing = boxPart(0.12 * s, 0.095 * s, 0.025 * s, x + sx * 0.21 * s, headCenterY + 0.16 * s, z, 0, 0, sx * 0.45);
      pushPart(buckets, crownMat, wing);
    }
  } else if (style === "bearded-patriarch") {
    const beard = new THREE.ConeGeometry(0.12 * s, 0.22 * s, 10).toNonIndexed();
    beard.rotateX(Math.PI);
    beard.scale(0.95, 1.0, 0.65);
    beard.translate(x, headCenterY - 0.15 * s, z + 0.12 * s);
    pushPart(buckets, "hairDark", beard);
  } else if (style === "bearded-general") {
    // Guan Gong official scholar/warrior headdress + famous flowing five-strand beard
    const cap = new THREE.CylinderGeometry(0.155 * s, 0.175 * s, 0.17 * s, 12).toNonIndexed();
    cap.translate(x, headCenterY + 0.155 * s, z + 0.01 * s);
    pushPart(buckets, "kasayaCrimson", cap);
    const crownBand = new THREE.TorusGeometry(0.17 * s, 0.02 * s, 6, 16)
      .toNonIndexed()
      .rotateX(Math.PI * 0.5)
      .translate(x, headCenterY + 0.095 * s, z + 0.01 * s);
    pushPart(buckets, "burnishedGilt", crownBand);

    for (let strand = -2; strand <= 2; strand++) {
      const beard = new THREE.CylinderGeometry(0.018 * s, 0.008 * s, 0.34 * s, 6).toNonIndexed();
      beard.rotateZ(strand * 0.06);
      beard.translate(x + strand * 0.028 * s, headCenterY - 0.22 * s, z + 0.155 * s);
      pushPart(buckets, "hairDark", beard);
    }
  }
}

export type MudraKind =
  | "abhaya"
  | "varada"
  | "dhyana"
  | "bhumisparsha"
  | "dharmachakra"
  | "anjali"
  | "cupped";

/**
 * Five-finger articulated Buddha/Bodhisattva hand
 */
export function addArticulatedHand(
  buckets: StatueBuckets,
  x: number,
  y: number,
  z: number,
  scale: number,
  mudra: MudraKind,
  side: "left" | "right",
  skinMat: V80StatueMaterialKey = "skinGold",
): void {
  const s = scale;
  const dir = side === "right" ? -1 : 1; // in model space facing +Z, right arm sits at -X

  if (mudra === "anjali") {
    const palm = new THREE.SphereGeometry(0.048 * s, 8, 6).toNonIndexed();
    palm.scale(0.36, 1.35, 0.85);
    palm.rotateX(-0.18);
    palm.translate(x + dir * 0.018 * s, y, z);
    pushPart(buckets, skinMat, palm);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.CapsuleGeometry(0.008 * s, 0.042 * s, 3, 5).toNonIndexed();
      fin.rotateX(-0.16);
      fin.translate(x + dir * 0.016 * s, y + 0.075 * s, z + (-0.018 + f * 0.013) * s);
      pushPart(buckets, skinMat, fin);
    }
    return;
  }

  if (mudra === "dhyana" || mudra === "cupped") {
    const palm = new THREE.SphereGeometry(0.056 * s, 9, 7).toNonIndexed();
    palm.scale(1.15, 0.36, 1.05);
    palm.translate(x, y, z);
    pushPart(buckets, skinMat, palm);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.CapsuleGeometry(0.009 * s, 0.04 * s, 3, 5).toNonIndexed();
      fin.rotateZ(dir * 1.45);
      fin.translate(x - dir * 0.055 * s, y + 0.005 * s, z + (-0.024 + f * 0.016) * s);
      pushPart(buckets, skinMat, fin);
    }
    return;
  }

  const isDown = mudra === "varada" || mudra === "bhumisparsha";
  const palm = new THREE.SphereGeometry(0.058 * s, 9, 7).toNonIndexed();
  palm.scale(0.68, 1.35, 0.36);
  palm.rotateX(isDown ? 0.16 : -0.1);
  palm.translate(x, y, z);
  pushPart(buckets, skinMat, palm);

  // Thumb + 4 individually spread articulated fingers
  const thumb = new THREE.CapsuleGeometry(0.012 * s, 0.038 * s, 3, 5).toNonIndexed();
  thumb.rotateZ(dir * (isDown ? 0.55 : -0.48));
  thumb.translate(x - dir * 0.044 * s, y + (isDown ? 0.02 : -0.01) * s, z + 0.012 * s);
  pushPart(buckets, skinMat, thumb);

  for (let f = 0; f < 4; f++) {
    const fx = (-0.026 + f * 0.017) * s;
    const len = (f === 1 || f === 2 ? 0.055 : 0.046) * s;
    const fin = new THREE.CapsuleGeometry(0.0095 * s, len, 3, 5).toNonIndexed();
    if (mudra === "dharmachakra" && f === 0) {
      fin.rotateX(0.45);
    }
    fin.translate(x + fx, y + (isDown ? -0.075 : 0.082) * s, z + 0.006 * s);
    pushPart(buckets, skinMat, fin);
  }
}
