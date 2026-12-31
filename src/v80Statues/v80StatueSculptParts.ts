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
 * Multi-tier lotus Xumi seat with upright + inverted sculpted lotus petals, inner tier & beaded gilt collars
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
      new THREE.Vector2(0.80 * s, 0),
      new THREE.Vector2(0.76 * s, 0.045 * s),
      new THREE.Vector2(0.68 * s, 0.09 * s),
      new THREE.Vector2(0.50 * s, 0.145 * s),
      new THREE.Vector2(0.45 * s, 0.175 * s),
      new THREE.Vector2(0.50 * s, 0.205 * s),
      new THREE.Vector2(0.64 * s, 0.255 * s),
      new THREE.Vector2(0.74 * s, 0.315 * s),
      new THREE.Vector2(0.62 * s, 0.345 * s),
      new THREE.Vector2(0.01 * s, 0.345 * s),
    ],
    28,
  ).toNonIndexed();
  lathe.translate(x, baseY, z);
  pushPart(buckets, baseMat, lathe);

  // Gilded collar ring at top rim + molded Sumeru waist ring
  const collar = new THREE.TorusGeometry(0.66 * s, 0.024 * s, 8, 28)
    .toNonIndexed()
    .rotateX(Math.PI * 0.5)
    .translate(x, baseY + 0.335 * s, z);
  pushPart(buckets, "burnishedGilt", collar);

  const waistRing = new THREE.TorusGeometry(0.465 * s, 0.018 * s, 8, 24)
    .toNonIndexed()
    .rotateX(Math.PI * 0.5)
    .translate(x, baseY + 0.175 * s, z);
  pushPart(buckets, "burnishedGilt", waistRing);

  // Beaded gilt pearl ring (连珠纹) framing the top lotus rim
  for (let b = 0; b < 24; b++) {
    const ba = (b / 24) * Math.PI * 2;
    const bead = new THREE.SphereGeometry(0.018 * s, 6, 5).toNonIndexed();
    bead.translate(
      x + Math.sin(ba) * 0.685 * s,
      baseY + 0.332 * s,
      z + Math.cos(ba) * 0.685 * s,
    );
    pushPart(buckets, petalMat, bead);
  }

  // 18 Upright + 18 inverted outer sculpted lotus petals + 18 offset inner upper petals
  for (let p = 0; p < 18; p++) {
    const ang = (p / 18) * Math.PI * 2;
    const upPetal = new THREE.SphereGeometry(0.135 * s, 9, 7).toNonIndexed();
    upPetal.scale(0.62, 1.32, 0.34);
    upPetal.rotateX(0.36);
    upPetal.rotateY(ang);
    upPetal.translate(
      x + Math.sin(ang) * 0.67 * s,
      baseY + 0.255 * s,
      z + Math.cos(ang) * 0.67 * s,
    );
    pushPart(buckets, petalMat, upPetal);

    const innerAng = ang + Math.PI / 18;
    const innerPetal = new THREE.SphereGeometry(0.11 * s, 8, 6).toNonIndexed();
    innerPetal.scale(0.58, 1.15, 0.28);
    innerPetal.rotateX(0.24);
    innerPetal.rotateY(innerAng);
    innerPetal.translate(
      x + Math.sin(innerAng) * 0.62 * s,
      baseY + 0.285 * s,
      z + Math.cos(innerAng) * 0.62 * s,
    );
    pushPart(buckets, "burnishedGilt", innerPetal);

    const dnAng = ang + Math.PI / 18;
    const dnPetal = new THREE.SphereGeometry(0.125 * s, 8, 6).toNonIndexed();
    dnPetal.scale(0.66, 1.05, 0.34);
    dnPetal.rotateX(-0.4);
    dnPetal.rotateY(dnAng);
    dnPetal.translate(
      x + Math.sin(dnAng) * 0.66 * s,
      baseY + 0.08 * s,
      z + Math.cos(dnAng) * 0.66 * s,
    );
    pushPart(buckets, petalMat, dnPetal);
  }
}

/**
 * Multi-material openwork mandorla (bronze/gilt dual rings + pearl bead ring + radial lotus rays + flame tongues)
 */
export function addOpenworkMandorla(
  buckets: StatueBuckets,
  x: number,
  centerY: number,
  z: number,
  radiusX: number,
  radiusY: number,
  flameCount = 19,
  ringMat: V80StatueMaterialKey = "burnishedGilt",
  flameMat: V80StatueMaterialKey = "antiqueBronze",
): void {
  const innerRing = new THREE.TorusGeometry(radiusX * 0.41, 0.026 * radiusX, 10, 32)
    .toNonIndexed()
    .translate(x, centerY + radiusY * 0.3, z + 0.025);
  pushPart(buckets, ringMat, innerRing);

  // Subtle pearl halo beads ringing the head nimbus (`头光连珠`)
  for (let b = 0; b < 20; b++) {
    const ba = (b / 20) * Math.PI * 2;
    const bead = new THREE.SphereGeometry(0.017 * radiusX, 6, 5).toNonIndexed();
    bead.translate(
      x + Math.cos(ba) * radiusX * 0.41,
      centerY + radiusY * 0.3 + Math.sin(ba) * radiusX * 0.41,
      z + 0.044,
    );
    pushPart(buckets, "cintamaniGlow", bead);
  }

  const midRing = new THREE.TorusGeometry(radiusX * 0.72, 0.025 * radiusX, 10, 36).toNonIndexed();
  midRing.scale(1, radiusY / radiusX, 1);
  midRing.translate(x, centerY, z + 0.012);
  pushPart(buckets, ringMat, midRing);

  const outerRing = new THREE.TorusGeometry(radiusX, 0.04 * radiusX, 12, 40).toNonIndexed();
  outerRing.scale(1, radiusY / radiusX, 1);
  outerRing.translate(x, centerY, z);
  pushPart(buckets, flameMat, outerRing);

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const spoke = new THREE.CylinderGeometry(0.01 * radiusX, 0.015 * radiusX, radiusX * 0.62, 6).toNonIndexed();
    spoke.rotateZ(ang - Math.PI * 0.5);
    spoke.scale(1, radiusY / radiusX, 1);
    spoke.translate(
      x + Math.cos(ang) * radiusX * 0.62,
      centerY + Math.sin(ang) * radiusY * 0.62,
      z + 0.006,
    );
    pushPart(buckets, ringMat, spoke);
  }

  const actualFlames = Math.max(flameCount, 17);
  for (let i = 0; i < actualFlames; i++) {
    const t = i / Math.max(1, actualFlames - 1);
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.16, Math.PI * 1.16, t);
    const tipBoost = 1 + 0.2 * Math.sin(t * Math.PI);
    const flame = new THREE.ConeGeometry(0.06 * radiusX, 0.26 * radiusX * tipBoost, 6).toNonIndexed();
    flame.scale(0.8, 1.0, 0.4);
    flame.rotateZ(ang - Math.PI * 0.5 + Math.sin(i * 1.65) * 0.14);
    flame.translate(
      x + Math.cos(ang) * radiusX * 1.065,
      centerY + Math.sin(ang) * radiusY * 1.065,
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
 * Contoured serene face with sculpted brow ridge, half-closed eyelids & lash curve, nose bridge + nostrils,
 * bow-shaped lips, outer ear helix + elongated earlobes, urna & 4-ring spiral curls / crown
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
  const neck = new THREE.CylinderGeometry(0.086 * s, 0.108 * s, 0.14 * s, 16).toNonIndexed();
  neck.translate(x, headCenterY - 0.162 * s, z);
  pushPart(buckets, skinMat, neck);

  // Auspicious triple beauty neck folds (三道纹)
  for (let n = 0; n < 3; n++) {
    const fold = new THREE.TorusGeometry((0.092 + n * 0.005) * s, 0.007 * s, 5, 18)
      .toNonIndexed()
      .rotateX(Math.PI * 0.5)
      .translate(x, headCenterY - (0.128 + n * 0.028) * s, z + 0.012 * s);
    pushPart(buckets, skinMat, fold);
  }

  // Higher-segment serene ovoid cranium
  const head = new THREE.SphereGeometry(0.184 * s, 24, 18).toNonIndexed();
  head.scale(0.91, 1.09, 0.94);
  head.translate(x, headCenterY, z + 0.02 * s);
  pushPart(buckets, skinMat, head);

  // Softly rounded chin fullness & sculpted cheekbones
  const chin = new THREE.SphereGeometry(0.072 * s, 12, 10).toNonIndexed();
  chin.scale(1.06, 0.72, 0.88);
  chin.translate(x, headCenterY - 0.132 * s, z + 0.105 * s);
  pushPart(buckets, skinMat, chin);

  for (const sx of [-1, 1] as const) {
    const cheek = new THREE.SphereGeometry(0.068 * s, 10, 8).toNonIndexed();
    cheek.scale(0.95, 0.82, 0.72);
    cheek.translate(x + sx * 0.078 * s, headCenterY - 0.036 * s, z + 0.132 * s);
    pushPart(buckets, skinMat, cheek);
  }

  // Refined straight nose bridge + gentle nose tip + nostrils (鼻梁与鼻翼)
  const nose = new THREE.CylinderGeometry(0.012 * s, 0.022 * s, 0.088 * s, 8).toNonIndexed();
  nose.rotateX(-0.2);
  nose.translate(x, headCenterY - 0.006 * s, z + 0.186 * s);
  pushPart(buckets, skinMat, nose);

  const noseTip = new THREE.SphereGeometry(0.018 * s, 8, 6).toNonIndexed();
  noseTip.scale(1.1, 0.78, 0.92);
  noseTip.translate(x, headCenterY - 0.044 * s, z + 0.194 * s);
  pushPart(buckets, skinMat, noseTip);

  for (const sx of [-1, 1] as const) {
    const nostril = new THREE.SphereGeometry(0.012 * s, 7, 6).toNonIndexed();
    nostril.scale(1.1, 0.72, 0.9);
    nostril.translate(x + sx * 0.018 * s, headCenterY - 0.048 * s, z + 0.182 * s);
    pushPart(buckets, skinMat, nostril);
  }

  // Gentle serene bow-shaped upper & lower lips with faint smile curve
  const upperLip = new THREE.TorusGeometry(0.028 * s, 0.0075 * s, 6, 12, Math.PI * 0.82).toNonIndexed();
  upperLip.rotateZ(Math.PI + Math.PI * 0.09);
  upperLip.translate(x, headCenterY - 0.068 * s, z + 0.175 * s);
  pushPart(buckets, style === "bearded-general" ? "kasayaCrimson" : skinMat, upperLip);

  const lowerLip = new THREE.SphereGeometry(0.03 * s, 10, 7).toNonIndexed();
  lowerLip.scale(1.18, 0.36, 0.56);
  lowerLip.translate(x, headCenterY - 0.086 * s, z + 0.171 * s);
  pushPart(buckets, style === "bearded-general" ? "kasayaCrimson" : skinMat, lowerLip);

  // Contemplative willow-leaf brow ridges, half-closed eyelids & subtle dark downcast lash lines
  const isFierce = style === "helmet" || style === "bearded-general";
  for (const sx of [-1, 1] as const) {
    const brow = new THREE.TorusGeometry(0.041 * s, isFierce ? 0.009 * s : 0.0068 * s, 6, 14, Math.PI * 0.78).toNonIndexed();
    brow.rotateZ(Math.PI * 0.11 + sx * (isFierce ? 0.26 : -0.05));
    brow.translate(x + sx * 0.056 * s, headCenterY + 0.028 * s, z + 0.166 * s);
    pushPart(buckets, isFierce ? "hairDark" : hairMat, brow);

    const eyelid = new THREE.SphereGeometry(0.029 * s, 10, 7).toNonIndexed();
    eyelid.scale(1.22, 0.44, 0.58);
    eyelid.translate(x + sx * 0.055 * s, headCenterY + 0.014 * s, z + 0.173 * s);
    pushPart(buckets, skinMat, eyelid);

    // Subtle crisp dark closed-eye lash curve conveying serene downcast compassion
    const lash = new THREE.TorusGeometry(0.024 * s, 0.0042 * s, 5, 10, Math.PI * 0.85).toNonIndexed();
    lash.rotateZ(Math.PI * 1.075);
    lash.translate(x + sx * 0.055 * s, headCenterY + 0.015 * s, z + 0.184 * s);
    pushPart(buckets, "hairDark", lash);

    // Sculpted outer ear helix + long auspicious earlobe (`长耳垂`)
    const earRim = new THREE.TorusGeometry(0.042 * s, 0.011 * s, 6, 12, Math.PI * 1.4).toNonIndexed();
    earRim.rotateY(sx * Math.PI * 0.5);
    earRim.translate(x + sx * 0.168 * s, headCenterY - 0.004 * s, z + 0.01 * s);
    pushPart(buckets, skinMat, earRim);

    const earLobe = new THREE.SphereGeometry(0.036 * s, 9, 7).toNonIndexed();
    earLobe.scale(0.46, 1.95, 0.68);
    earLobe.translate(x + sx * 0.172 * s, headCenterY - 0.068 * s, z + 0.01 * s);
    pushPart(buckets, skinMat, earLobe);
  }

  // Urna jewel (白毫相)
  if (!isFierce) {
    const urna = new THREE.SphereGeometry(0.016 * s, 10, 8).toNonIndexed();
    urna.translate(x, headCenterY + 0.05 * s, z + 0.188 * s);
    pushPart(buckets, "cintamaniGlow", urna);
  }

  if (style === "buddha") {
    // Cranial cap + forehead hairline band + 4 dense spiral conch curl rings + ushnisha + lotus finial pearl
    const hairCap = new THREE.SphereGeometry(0.178 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54).toNonIndexed();
    hairCap.translate(x, headCenterY + 0.036 * s, z + 0.01 * s);
    const hairline = new THREE.TorusGeometry(0.172 * s, 0.012 * s, 6, 26)
      .toNonIndexed()
      .rotateX(Math.PI * 0.52)
      .translate(x, headCenterY + 0.088 * s, z + 0.012 * s);
    const ush = new THREE.SphereGeometry(0.096 * s, 16, 12).toNonIndexed();
    ush.scale(1, 0.94, 1);
    ush.translate(x, headCenterY + 0.228 * s, z + 0.01 * s);
    pushPart(buckets, hairMat, hairCap);
    pushPart(buckets, hairMat, hairline);
    pushPart(buckets, hairMat, ush);

    for (let ring = 0; ring < 4; ring++) {
      const rRing = (0.168 - ring * 0.035) * s;
      const yRing = headCenterY + (0.092 + ring * 0.044) * s;
      const cnt = 15 - ring * 2;
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + (ring % 2) * (Math.PI / cnt);
        const curl = new THREE.SphereGeometry(0.023 * s, 7, 5).toNonIndexed();
        curl.translate(
          x + Math.sin(a) * rRing,
          yRing,
          z + 0.01 * s + Math.cos(a) * rRing,
        );
        pushPart(buckets, hairMat, curl);
      }
    }
    const jewel = new THREE.SphereGeometry(0.031 * s, 10, 8).toNonIndexed();
    jewel.translate(x, headCenterY + 0.308 * s, z + 0.01 * s);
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
