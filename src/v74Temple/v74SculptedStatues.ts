import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { buildV80StatueLOD } from "@/v80Statues/v80TempleStatues";

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  if (!m) throw new Error("v74SculptedStatues mergeSafe failed");
  return m;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);
}

/**
 * 雕刻双层仰覆莲台（台座莲花基座，带16片立体雕刻仰莲瓣）
 */
function createSculptedLotusSeat(x: number, baseY: number, z: number, scale: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * scale, 0),
      new THREE.Vector2(0.72 * scale, 0),
      new THREE.Vector2(0.6 * scale, 0.08 * scale),
      new THREE.Vector2(0.5 * scale, 0.14 * scale),
      new THREE.Vector2(0.65 * scale, 0.24 * scale),
      new THREE.Vector2(0.74 * scale, 0.3 * scale),
      new THREE.Vector2(0.58 * scale, 0.33 * scale),
      new THREE.Vector2(0.01 * scale, 0.33 * scale),
    ],
    22,
  ).toNonIndexed();
  lathe.translate(x, baseY, z);
  parts.push(lathe);

  for (let p = 0; p < 16; p++) {
    const ang = (p / 16) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.14 * scale, 8, 6).toNonIndexed();
    petal.scale(0.66, 1.18, 0.36);
    petal.rotateX(0.32);
    petal.rotateY(ang);
    petal.translate(x + Math.sin(ang) * 0.65 * scale, baseY + 0.22 * scale, z + Math.cos(ang) * 0.65 * scale);
    parts.push(petal);
  }
  return mergeSafe(parts);
}

/**
 * 镂空火焰/莲瓣宝光背屏（透光镂空雕环 + 火焰纹尖舌 + 放射光线辐条，绝不使用厚实挡板圆饼）
 */
function createOpenworkMandorla(
  x: number,
  centerY: number,
  z: number,
  radiusX: number,
  radiusY: number,
  flameCount = 14,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Inner halo ring around head/shoulders
  const innerRing = new THREE.TorusGeometry(radiusX * 0.42, 0.026 * radiusX, 8, 24).toNonIndexed();
  innerRing.translate(x, centerY + radiusY * 0.28, z + 0.02);
  parts.push(innerRing);

  // Mid scrollwork ring
  const midRing = new THREE.TorusGeometry(radiusX * 0.72, 0.028 * radiusX, 8, 28).toNonIndexed();
  midRing.scale(1, radiusY / radiusX, 1);
  midRing.translate(x, centerY, z + 0.01);
  parts.push(midRing);

  // Outer carved rim
  const outerRing = new THREE.TorusGeometry(radiusX, 0.042 * radiusX, 10, 32).toNonIndexed();
  outerRing.scale(1, radiusY / radiusX, 1);
  outerRing.translate(x, centerY, z);
  parts.push(outerRing);

  // Delicate filigree radial spokes between inner & outer rings (leaving ample open gaps)
  const spokeCount = 12;
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const len = radiusX * 0.64;
    const spoke = new THREE.CylinderGeometry(0.012 * radiusX, 0.016 * radiusX, len, 6).toNonIndexed();
    spoke.rotateZ(ang - Math.PI * 0.5);
    spoke.scale(1, radiusY / radiusX, 1);
    spoke.translate(
      x + Math.cos(ang) * radiusX * 0.62,
      centerY + Math.sin(ang) * radiusY * 0.62,
      z + 0.005,
    );
    parts.push(spoke);
  }

  // Sculpted openwork flame tongues fanning along top and upper sides
  for (let i = 0; i < flameCount; i++) {
    const t = i / (flameCount - 1);
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.15, Math.PI * 1.15, t);
    const tipBoost = 1 + 0.14 * Math.sin(t * Math.PI);
    const fx = x + Math.cos(ang) * radiusX * 1.07;
    const fy = centerY + Math.sin(ang) * radiusY * 1.07;
    const flame = new THREE.ConeGeometry(0.068 * radiusX, 0.24 * radiusX * tipBoost, 5).toNonIndexed();
    flame.scale(0.85, 1.0, 0.45);
    flame.rotateZ(ang - Math.PI * 0.5 + Math.sin(i * 1.7) * 0.12);
    flame.translate(fx, fy, z);
    parts.push(flame);
  }

  return mergeSafe(parts);
}

function createSculptedHeadAndEars(
  x: number,
  headCenterY: number,
  z: number,
  scale: number,
  style: "buddha" | "crown" | "helmet" | "monk",
): THREE.BufferGeometry {
  const s = scale;
  const parts: THREE.BufferGeometry[] = [];

  // Contoured neck + oval face
  const neck = new THREE.CylinderGeometry(0.088 * s, 0.105 * s, 0.12 * s, 12).toNonIndexed();
  neck.translate(x, headCenterY - 0.16 * s, z);
  parts.push(neck);

  const head = new THREE.SphereGeometry(0.185 * s, 18, 14).toNonIndexed();
  head.scale(0.92, 1.08, 0.94);
  head.translate(x, headCenterY, z + 0.02 * s);
  parts.push(head);

  // Elongated auspicious earlobes
  for (const sx of [-1, 1] as const) {
    const ear = new THREE.SphereGeometry(0.045 * s, 8, 6).toNonIndexed();
    ear.scale(0.45, 2.2, 0.65);
    ear.translate(x + sx * 0.175 * s, headCenterY - 0.03 * s, z + 0.01 * s);
    parts.push(ear);
  }

  // Brow urna dot
  const urna = new THREE.SphereGeometry(0.018 * s, 8, 6).toNonIndexed();
  urna.translate(x, headCenterY + 0.04 * s, z + 0.185 * s);
  parts.push(urna);

  if (style === "buddha") {
    // Layered cranial hair cap + prominent ushnisha dome
    const hair = new THREE.SphereGeometry(0.178 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).toNonIndexed();
    hair.translate(x, headCenterY + 0.03 * s, z + 0.01 * s);
    const ush = new THREE.SphereGeometry(0.095 * s, 12, 10).toNonIndexed();
    ush.scale(1, 0.92, 1);
    ush.translate(x, headCenterY + 0.225 * s, z + 0.01 * s);
    parts.push(hair, ush);
  } else if (style === "crown") {
    // Five-leaf Bodhisattva floral Baoguan crown
    const band = new THREE.CylinderGeometry(0.165 * s, 0.155 * s, 0.06 * s, 14).toNonIndexed();
    band.translate(x, headCenterY + 0.145 * s, z + 0.02 * s);
    parts.push(band);
    for (let l = -2; l <= 2; l++) {
      const ang = l * 0.42;
      const leaf = new THREE.ConeGeometry(0.055 * s, (0.21 - Math.abs(l) * 0.025) * s, 5).toNonIndexed();
      leaf.scale(1, 1, 0.35);
      leaf.rotateY(-ang);
      leaf.translate(
        x + Math.sin(ang) * 0.155 * s,
        headCenterY + (0.23 - Math.abs(l) * 0.015) * s,
        z + 0.02 * s + Math.cos(ang) * 0.155 * s,
      );
      parts.push(leaf);
    }
    const chignon = new THREE.SphereGeometry(0.085 * s, 10, 8).toNonIndexed();
    chignon.translate(x, headCenterY + 0.24 * s, z - 0.01 * s);
    parts.push(chignon);
  } else if (style === "helmet") {
    const helm = new THREE.CylinderGeometry(0.14 * s, 0.195 * s, 0.18 * s, 12).toNonIndexed();
    helm.translate(x, headCenterY + 0.16 * s, z + 0.01 * s);
    const crest = new THREE.ConeGeometry(0.055 * s, 0.18 * s, 6).toNonIndexed();
    crest.translate(x, headCenterY + 0.31 * s, z + 0.01 * s);
    parts.push(helm, crest);
    for (const sx of [-1, 1] as const) {
      const wing = new THREE.BoxGeometry(0.12 * s, 0.09 * s, 0.025 * s).toNonIndexed();
      wing.rotateZ(sx * 0.45);
      wing.translate(x + sx * 0.21 * s, headCenterY + 0.16 * s, z);
      parts.push(wing);
    }
  }
  return mergeSafe(parts);
}

/**
 * 1. 雕刻多部件贴金 Seated Buddha（#03 释迦牟尼 / #08 药师佛 / #06 祖师 / #16 主尊等）
 */
export function createSculptedSeatedBuddha(options: {
  x: number;
  baseY: number;
  z: number;
  scale?: number;
  pose?: "meditation" | "blessing" | "medicine";
  style?: "buddha" | "monk";
  withMandorla?: boolean;
}): THREE.BufferGeometry {
  const { x, baseY, z, scale = 1, pose = "blessing", style = "buddha", withMandorla = true } = options;
  const s = scale;
  const parts: THREE.BufferGeometry[] = [];

  parts.push(createSculptedLotusSeat(x, baseY, z, s));
  const seatTopY = baseY + 0.32 * s;

  // Cross-legged draped lap with layered robe hem
  const lap = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.62 * s, 0),
      new THREE.Vector2(0.64 * s, 0.14 * s),
      new THREE.Vector2(0.52 * s, 0.33 * s),
      new THREE.Vector2(0.32 * s, 0.38 * s),
      new THREE.Vector2(0.01 * s, 0.38 * s),
    ],
    22,
  ).toNonIndexed();
  lap.scale(1.16, 1, 0.8);
  lap.translate(x, seatTopY - 0.02 * s, z + 0.04 * s);
  parts.push(lap);

  // Draped kasaya robe folds cascading in front of lotus seat
  const cascade = new THREE.BoxGeometry(0.68 * s, 0.22 * s, 0.12 * s).toNonIndexed();
  cascade.rotateX(-0.22);
  cascade.translate(x, seatTopY + 0.04 * s, z + 0.44 * s);
  parts.push(cascade);

  // Contoured torso + broad monastic shoulders + diagonal kasaya strap
  const torso = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.39 * s, 0),
      new THREE.Vector2(0.33 * s, 0.26 * s),
      new THREE.Vector2(0.32 * s, 0.54 * s),
      new THREE.Vector2(0.41 * s, 0.74 * s),
      new THREE.Vector2(0.32 * s, 0.86 * s),
      new THREE.Vector2(0.14 * s, 0.92 * s),
      new THREE.Vector2(0.01 * s, 0.92 * s),
    ],
    20,
  ).toNonIndexed();
  torso.scale(1.06, 1, 0.74);
  torso.translate(x, seatTopY + 0.28 * s, z);
  parts.push(torso);

  const sash = new THREE.TorusGeometry(0.35 * s, 0.032 * s, 8, 20).toNonIndexed();
  sash.scale(1.05, 1.32, 0.65);
  sash.rotateZ(0.65);
  sash.translate(x, seatTopY + 0.72 * s, z + 0.04 * s);
  parts.push(sash);

  // Articulated upper arms, elbow joints, sleeve cuffs, forearms & sculpted mudra hands
  for (const sx of [-1, 1] as const) {
    const shoulder = new THREE.SphereGeometry(0.115 * s, 10, 8).toNonIndexed();
    shoulder.translate(x + sx * 0.36 * s, seatTopY + 0.98 * s, z);
    const upperArm = new THREE.CylinderGeometry(0.08 * s, 0.092 * s, 0.4 * s, 10).toNonIndexed();
    upperArm.rotateZ(sx * 0.22);
    upperArm.translate(x + sx * 0.41 * s, seatTopY + 0.77 * s, z + 0.02 * s);
    const elbow = new THREE.SphereGeometry(0.092 * s, 10, 8).toNonIndexed();
    elbow.translate(x + sx * 0.44 * s, seatTopY + 0.58 * s, z + 0.04 * s);
    parts.push(shoulder, upperArm, elbow);
  }

  if (pose === "blessing") {
    // Right forearm raised in Abhaya fearlessness mudra with draped sleeve & sculpted palm/fingers
    const rFore = new THREE.CylinderGeometry(0.068 * s, 0.086 * s, 0.34 * s, 10).toNonIndexed();
    rFore.rotateX(0.48);
    rFore.rotateZ(0.24);
    rFore.translate(x - 0.39 * s, seatTopY + 0.72 * s, z + 0.14 * s);
    const rCuff = new THREE.CylinderGeometry(0.088 * s, 0.125 * s, 0.18 * s, 10).toNonIndexed();
    rCuff.rotateX(0.32);
    rCuff.translate(x - 0.41 * s, seatTopY + 0.62 * s, z + 0.11 * s);
    const rWrist = new THREE.SphereGeometry(0.056 * s, 8, 6).toNonIndexed();
    rWrist.translate(x - 0.34 * s, seatTopY + 0.85 * s, z + 0.22 * s);
    const rPalm = new THREE.SphereGeometry(0.068 * s, 10, 8).toNonIndexed();
    rPalm.scale(0.68, 1.38, 0.38);
    rPalm.rotateX(-0.08);
    rPalm.translate(x - 0.33 * s, seatTopY + 0.94 * s, z + 0.24 * s);
    const rThumb = new THREE.CapsuleGeometry(0.016 * s, 0.045 * s, 4, 6).toNonIndexed();
    rThumb.rotateZ(-0.45);
    rThumb.translate(x - 0.28 * s, seatTopY + 0.93 * s, z + 0.25 * s);

    // Left forearm & cupped palm resting on lap/knee
    const lFore = new THREE.CylinderGeometry(0.066 * s, 0.084 * s, 0.36 * s, 10).toNonIndexed();
    lFore.rotateZ(-0.92);
    lFore.rotateY(-0.42);
    lFore.translate(x + 0.28 * s, seatTopY + 0.54 * s, z + 0.18 * s);
    const lPalm = new THREE.SphereGeometry(0.062 * s, 10, 8).toNonIndexed();
    lPalm.scale(1.15, 0.38, 1.05);
    lPalm.translate(x + 0.12 * s, seatTopY + 0.48 * s, z + 0.28 * s);
    parts.push(rFore, rCuff, rWrist, rPalm, rThumb, lFore, lPalm);
  } else {
    // Meditation or medicine bowl resting cleanly in cupped lap hands
    for (const sx of [-1, 1] as const) {
      const fore = new THREE.CylinderGeometry(0.066 * s, 0.084 * s, 0.36 * s, 10).toNonIndexed();
      fore.rotateZ(sx * 0.9);
      fore.rotateY(-sx * 0.38);
      fore.translate(x + sx * 0.26 * s, seatTopY + 0.54 * s, z + 0.19 * s);
      const palm = new THREE.SphereGeometry(0.062 * s, 10, 8).toNonIndexed();
      palm.scale(1.15, 0.36, 1.05);
      palm.translate(x + sx * 0.08 * s, seatTopY + 0.5 * s, z + 0.28 * s);
      parts.push(fore, palm);
    }
    if (pose === "medicine") {
      const bowl = new THREE.SphereGeometry(0.11 * s, 12, 8).toNonIndexed();
      bowl.scale(1.15, 0.75, 1.15);
      bowl.translate(x, seatTopY + 0.62 * s, z + 0.28 * s);
      parts.push(bowl);
    }
  }

  parts.push(createSculptedHeadAndEars(x, seatTopY + 1.38 * s, z, s, style));

  if (withMandorla) {
    parts.push(createOpenworkMandorla(x, seatTopY + 0.96 * s, z - 0.38 * s, 0.96 * s, 1.12 * s, 15));
  }

  return mergeSafe(parts);
}

/**
 * 2. 雕刻观自在菩萨立像（#04 观音殿专用：仰覆莲座 + 飘逸天衣垂裙 + 净瓶杨柳 + 五叶花冠 + 镂空舟形背光）
 */
export function createSculptedGuanyin(x: number, baseY: number, z: number, scale = 1): THREE.BufferGeometry {
  const s = scale;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(createSculptedLotusSeat(x, baseY, z, s * 0.85));
  const standY = baseY + 0.28 * s;

  const gown = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.4 * s, 0),
      new THREE.Vector2(0.32 * s, 0.45 * s),
      new THREE.Vector2(0.24 * s, 0.94 * s),
      new THREE.Vector2(0.28 * s, 1.2 * s),
      new THREE.Vector2(0.22 * s, 1.35 * s),
      new THREE.Vector2(0.1 * s, 1.43 * s),
      new THREE.Vector2(0.01 * s, 1.43 * s),
    ],
    22,
  ).toNonIndexed();
  gown.scale(1.04, 1, 0.76);
  gown.translate(x, standY, z);
  parts.push(gown);

  // Flowing celestial scarf ribbons draping down both sides
  for (const sx of [-1, 1] as const) {
    const ribbon = new THREE.CylinderGeometry(0.032 * s, 0.048 * s, 1.15 * s, 8).toNonIndexed();
    ribbon.rotateZ(sx * 0.14);
    ribbon.translate(x + sx * 0.34 * s, standY + 0.72 * s, z + 0.04 * s);
    parts.push(ribbon);
  }

  // Shoulders, left arm cradling Jade Vase (净瓶) & right arm holding Willow Sprig
  for (const sx of [-1, 1] as const) {
    const sh = new THREE.SphereGeometry(0.078 * s, 8, 6).toNonIndexed();
    sh.translate(x + sx * 0.24 * s, standY + 1.24 * s, z);
    parts.push(sh);
  }
  const lArm = new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.42 * s, 10).toNonIndexed();
  lArm.rotateZ(0.26);
  lArm.rotateX(0.36);
  lArm.translate(x - 0.24 * s, standY + 1.04 * s, z + 0.1 * s);
  const lHand = new THREE.SphereGeometry(0.052 * s, 8, 6).toNonIndexed();
  lHand.translate(x - 0.21 * s, standY + 0.94 * s, z + 0.22 * s);
  const vase = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.008 * s, 0),
      new THREE.Vector2(0.055 * s, 0),
      new THREE.Vector2(0.072 * s, 0.07 * s),
      new THREE.Vector2(0.03 * s, 0.14 * s),
      new THREE.Vector2(0.042 * s, 0.19 * s),
    ],
    12,
  ).toNonIndexed();
  vase.translate(x - 0.21 * s, standY + 0.95 * s, z + 0.23 * s);

  const rArm = new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.42 * s, 10).toNonIndexed();
  rArm.rotateZ(-0.22);
  rArm.rotateX(0.45);
  rArm.translate(x + 0.24 * s, standY + 1.08 * s, z + 0.11 * s);
  const rHand = new THREE.SphereGeometry(0.052 * s, 8, 6).toNonIndexed();
  rHand.translate(x + 0.25 * s, standY + 1.13 * s, z + 0.23 * s);
  const willow = new THREE.CylinderGeometry(0.012 * s, 0.016 * s, 0.34 * s, 6).toNonIndexed();
  willow.rotateZ(-0.3);
  willow.translate(x + 0.28 * s, standY + 1.24 * s, z + 0.24 * s);

  parts.push(lArm, lHand, vase, rArm, rHand, willow);
  parts.push(createSculptedHeadAndEars(x, standY + 1.56 * s, z, s * 0.92, "crown"));
  parts.push(createOpenworkMandorla(x, standY + 1.12 * s, z - 0.34 * s, 0.78 * s, 1.16 * s, 15));

  return mergeSafe(parts);
}

/**
 * 3. 雕刻地藏王菩萨坐像（#05 地藏殿：毗卢五佛宝冠 + 锡杖九环 + 摩尼宝珠 + 镂空火焰背光）
 */
export function createSculptedDizang(x: number, baseY: number, z: number, scale = 1): THREE.BufferGeometry {
  const s = scale;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(createSculptedLotusSeat(x, baseY, z, s * 0.88));
  const seatTopY = baseY + 0.29 * s;

  const lap = new THREE.CylinderGeometry(0.44 * s, 0.54 * s, 0.34 * s, 18).toNonIndexed();
  lap.scale(1.15, 1, 0.78);
  lap.translate(x, seatTopY + 0.15 * s, z + 0.04 * s);
  parts.push(lap);

  const torso = new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 0.74 * s, 16).toNonIndexed();
  torso.scale(1.06, 1, 0.74);
  torso.translate(x, seatTopY + 0.64 * s, z);
  parts.push(torso);

  // Shoulders + articulated arms holding Khakkhara staff & Cintamani pearl
  for (const sx of [-1, 1] as const) {
    const sh = new THREE.SphereGeometry(0.088 * s, 8, 6).toNonIndexed();
    sh.translate(x + sx * 0.27 * s, seatTopY + 0.94 * s, z);
    parts.push(sh);
  }
  const rArm = new THREE.CylinderGeometry(0.062 * s, 0.074 * s, 0.42 * s, 10).toNonIndexed();
  rArm.rotateZ(-0.42);
  rArm.rotateX(0.32);
  rArm.translate(x + 0.36 * s, seatTopY + 0.78 * s, z + 0.12 * s);
  const rHand = new THREE.SphereGeometry(0.058 * s, 8, 6).toNonIndexed();
  rHand.translate(x + 0.47 * s, seatTopY + 0.72 * s, z + 0.22 * s);
  const staff = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 1.9 * s, 8).toNonIndexed();
  staff.translate(x + 0.48 * s, seatTopY + 0.88 * s, z + 0.24 * s);
  const staffHead = new THREE.TorusGeometry(0.09 * s, 0.018 * s, 8, 16).toNonIndexed();
  staffHead.translate(x + 0.48 * s, seatTopY + 1.85 * s, z + 0.24 * s);

  const lArm = new THREE.CylinderGeometry(0.062 * s, 0.074 * s, 0.38 * s, 10).toNonIndexed();
  lArm.rotateZ(0.42);
  lArm.rotateX(0.45);
  lArm.translate(x - 0.28 * s, seatTopY + 0.76 * s, z + 0.14 * s);
  const lHand = new THREE.SphereGeometry(0.056 * s, 8, 6).toNonIndexed();
  lHand.translate(x - 0.24 * s, seatTopY + 0.76 * s, z + 0.26 * s);
  const pearl = new THREE.SphereGeometry(0.075 * s, 12, 10).toNonIndexed();
  pearl.translate(x - 0.24 * s, seatTopY + 0.84 * s, z + 0.28 * s);

  parts.push(rArm, rHand, staff, staffHead, lArm, lHand, pearl);
  parts.push(createSculptedHeadAndEars(x, seatTopY + 1.2 * s, z, s * 0.9, "crown"));
  parts.push(createOpenworkMandorla(x, seatTopY + 0.88 * s, z - 0.34 * s, 0.84 * s, 1.0 * s, 14));

  return mergeSafe(parts);
}

/**
 * 4. 雕刻弥勒佛（#02 天王殿南向：布袋和尚宽衣袒腹笑容坐像）
 */
export function createSculptedMaitreya(x: number, baseY: number, z: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(box(1.18, 0.24, 0.72, x, baseY + 0.12, z));

  const belly = new THREE.SphereGeometry(0.44, 18, 14).toNonIndexed();
  belly.scale(1.12, 0.96, 0.92);
  belly.translate(x, baseY + 0.56, z + 0.04);

  const chest = new THREE.CylinderGeometry(0.28, 0.4, 0.36, 16).toNonIndexed();
  chest.scale(1.08, 1, 0.82);
  chest.translate(x, baseY + 0.88, z);

  for (const sx of [-1, 1] as const) {
    const knee = new THREE.SphereGeometry(0.22, 12, 10).toNonIndexed();
    knee.scale(1.15, 0.75, 1.1);
    knee.translate(x + sx * 0.38, baseY + 0.36, z + 0.18);
    const arm = new THREE.CylinderGeometry(0.075, 0.085, 0.42, 10).toNonIndexed();
    arm.rotateZ(sx * 0.35);
    arm.rotateX(0.32);
    arm.translate(x + sx * 0.42, baseY + 0.68, z + 0.12);
    parts.push(knee, arm);
  }
  const mala = new THREE.TorusGeometry(0.22, 0.022, 6, 16).toNonIndexed();
  mala.rotateX(0.65);
  mala.translate(x, baseY + 0.74, z + 0.34);

  parts.push(belly, chest, mala);
  parts.push(createSculptedHeadAndEars(x, baseY + 1.18, z + 0.04, 0.92, "monk"));
  parts.push(createOpenworkMandorla(x, baseY + 0.84, z - 0.32, 0.76, 0.86, 12));
  return mergeSafe(parts);
}

/**
 * 5. 雕刻韦驮尊天菩萨（#02 天王殿北向护法：金甲披风立像 + 降魔杵）
 */
export function createSculptedSkanda(x: number, baseY: number, z: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(createSculptedLotusSeat(x, baseY, z, 0.62));
  const y0 = baseY + 0.21;

  const skirt = new THREE.CylinderGeometry(0.2, 0.32, 0.68, 12).toNonIndexed();
  skirt.translate(x, y0 + 0.34, z);
  const cuirass = new THREE.CylinderGeometry(0.26, 0.2, 0.48, 12).toNonIndexed();
  cuirass.scale(1.08, 1, 0.78);
  cuirass.translate(x, y0 + 0.88, z);

  for (const sx of [-1, 1] as const) {
    const pauldron = new THREE.SphereGeometry(0.11, 10, 8).toNonIndexed();
    pauldron.scale(1.2, 0.75, 0.95);
    pauldron.translate(x + sx * 0.29, y0 + 1.06, z);
    const arm = new THREE.CylinderGeometry(0.055, 0.065, 0.38, 8).toNonIndexed();
    arm.rotateZ(-sx * 0.48);
    arm.rotateX(-0.28);
    arm.translate(x + sx * 0.16, y0 + 0.88, z - 0.16);
    parts.push(pauldron, arm);
  }
  const pestle = new THREE.CylinderGeometry(0.02 * 1, 0.02 * 1, 0.72, 8).toNonIndexed();
  pestle.rotateZ(Math.PI * 0.5);
  pestle.translate(x, y0 + 0.86, z - 0.22);

  parts.push(skirt, cuirass, pestle);
  parts.push(createSculptedHeadAndEars(x, y0 + 1.28, z, 0.78, "helmet").rotateY(Math.PI));
  return mergeSafe(parts);
}

/**
 * 6. 雕刻四大天王护法像（风调雨顺四宝各异：琵琶/宝剑/金蛇宝珠/宝幢慧伞）
 */
export function createSculptedHeavenlyKing(
  x: number,
  baseY: number,
  z: number,
  facingRotY: number,
  attribute: "pipa" | "sword" | "dragon" | "umbrella",
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lower = new THREE.CylinderGeometry(0.24, 0.36, 0.78, 12).toNonIndexed();
  lower.translate(0, 0.39, 0);
  const torso = new THREE.CylinderGeometry(0.3, 0.24, 0.62, 12).toNonIndexed();
  torso.scale(1.08, 1, 0.78);
  torso.translate(0, 1.04, 0);

  for (const sx of [-1, 1] as const) {
    const pld = new THREE.SphereGeometry(0.125, 10, 8).toNonIndexed();
    pld.translate(sx * 0.33, 1.26, 0);
    const arm = new THREE.CylinderGeometry(0.065, 0.075, 0.46, 8).toNonIndexed();
    arm.rotateZ(sx * 0.28);
    arm.rotateX(0.35);
    arm.translate(sx * 0.36, 1.02, 0.14);
    parts.push(pld, arm);
  }

  if (attribute === "pipa") {
    const lute = new THREE.SphereGeometry(0.15, 10, 8).toNonIndexed();
    lute.scale(0.9, 1.5, 0.45);
    lute.rotateZ(0.35);
    lute.translate(0.08, 0.98, 0.24);
    parts.push(lute);
  } else if (attribute === "sword") {
    const blade = box(0.05, 1.12, 0.025, 0.32, 1.15, 0.22);
    parts.push(blade);
  } else if (attribute === "dragon") {
    const pearl = new THREE.SphereGeometry(0.08, 10, 8).toNonIndexed();
    pearl.translate(-0.25, 1.08, 0.26);
    const ring = new THREE.TorusGeometry(0.14, 0.028, 8, 14).toNonIndexed();
    ring.translate(0.28, 1.04, 0.24);
    parts.push(pearl, ring);
  } else {
    const pole = new THREE.CylinderGeometry(0.024, 0.024, 1.48, 8).toNonIndexed();
    pole.translate(0.34, 0.88, 0.2);
    const canopy = new THREE.ConeGeometry(0.24, 0.18, 8).toNonIndexed();
    canopy.translate(0.34, 1.62, 0.2);
    parts.push(pole, canopy);
  }

  parts.push(createSculptedHeadAndEars(0, 1.52, 0, 0.88, "helmet"));
  const merged = mergeSafe(parts);
  merged.rotateY(facingRotY);
  merged.translate(x, baseY, z);
  return merged;
}

/**
 * 7. 雕刻尊者/胁侍/罗汉立像（阿难、迦叶胁侍及罗汉堂十八罗汉）
 */
export function createSculptedDisciple(
  x: number,
  baseY: number,
  z: number,
  scale = 0.82,
  facingRotY = 0,
): THREE.BufferGeometry {
  const s = scale;
  const parts: THREE.BufferGeometry[] = [];
  const lotus = createSculptedLotusSeat(0, 0, 0, s * 0.62);
  const robe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.3 * s, 0),
      new THREE.Vector2(0.24 * s, 0.55 * s),
      new THREE.Vector2(0.25 * s, 1.05 * s),
      new THREE.Vector2(0.18 * s, 1.18 * s),
      new THREE.Vector2(0.01 * s, 1.18 * s),
    ],
    14,
  ).toNonIndexed();
  robe.translate(0, 0.21 * s, 0);

  // Articulated shoulders, draped monastic sleeves, forearms & joined Anjali (合十) prayer palms
  for (const sx of [-1, 1] as const) {
    const sh = new THREE.SphereGeometry(0.072 * s, 8, 6).toNonIndexed();
    sh.translate(sx * 0.2 * s, 1.18 * s, 0);
    const upper = new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.28 * s, 8).toNonIndexed();
    upper.rotateZ(sx * 0.16);
    upper.translate(sx * 0.22 * s, 1.04 * s, 0.03 * s);
    const sleeve = new THREE.SphereGeometry(0.072 * s, 8, 6).toNonIndexed();
    sleeve.scale(1.0, 1.25, 0.9);
    sleeve.translate(sx * 0.22 * s, 0.9 * s, 0.08 * s);
    const fore = new THREE.CylinderGeometry(0.044 * s, 0.056 * s, 0.26 * s, 8).toNonIndexed();
    fore.rotateZ(sx * 0.95);
    fore.rotateY(-sx * 0.52);
    fore.translate(sx * 0.11 * s, 0.97 * s, 0.16 * s);
    parts.push(sh, upper, sleeve, fore);
  }
  const anjaliPalms = new THREE.SphereGeometry(0.058 * s, 10, 8).toNonIndexed();
  anjaliPalms.scale(0.42, 1.32, 0.85);
  anjaliPalms.rotateX(-0.18);
  anjaliPalms.translate(0, 1.06 * s, 0.24 * s);
  parts.push(anjaliPalms);

  parts.push(lotus, robe, createSculptedHeadAndEars(0, 1.52 * s, 0, s * 0.74, "monk"));
  const merged = mergeSafe(parts);
  merged.rotateY(facingRotY);
  merged.translate(x, baseY, z);
  return merged;
}

/**
 * 在内存中升级冻结 #03 大雄宝殿释迦牟尼金身（保留原始石座/供案/蒲团/灯台，更换V8.0多材质多部件雕刻主尊+镂空火焰背光+阿难迦叶尊者）
 */
export function upgradeFrozenMainHallSanctuary(
  sanctuaryGroup: THREE.Group,
  materials: V74MaterialPool,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  lodNodes?: THREE.LOD[],
): void {
  const oldStatue = sanctuaryGroup.getObjectByName("释迦如来金身造像");
  if (oldStatue instanceof THREE.Mesh) {
    oldStatue.geometry.dispose();
    sanctuaryGroup.remove(oldStatue);
  }

  // Exact world coordinates matching AI_TEMPLE_COORDS.buddhaStatuePos: [0, 0.62, -25.15]
  const buddhaLod = buildV80StatueLOD({
    archetype: "shakyamuni-abhaya",
    pos: [0, 1.5, -25.15],
    scale: 1.18,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "释迦如来金身造像（V8.0多材质精雕）",
  });
  sanctuaryGroup.add(buddhaLod);
  lodNodes?.push(buddhaLod);

  // Flanking sculpted Ananda (youthful, Anjali palms) & Kasyapa (elder ascetic, ringed staff)
  const discipleStone = mergeSafe([
    box(0.76, 0.44, 0.76, -1.65, 0.84, -25.15),
    box(0.76, 0.44, 0.76, 1.65, 0.84, -25.15),
  ]);
  disposables.push(discipleStone);

  const discPedMesh = new THREE.Mesh(discipleStone, materials.interiorGranite);
  discPedMesh.name = "大雄宝殿胁侍石座";
  discPedMesh.castShadow = castShadow;
  discPedMesh.receiveShadow = true;
  sanctuaryGroup.add(discPedMesh);

  const anandaLod = buildV80StatueLOD({
    archetype: "ananda-anjali",
    pos: [-1.65, 1.06, -25.15],
    rotY: 0.14,
    scale: 0.86,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "大雄宝殿阿难尊者像",
  });
  const kasyapaLod = buildV80StatueLOD({
    archetype: "kasyapa-staff",
    pos: [1.65, 1.06, -25.15],
    rotY: -0.14,
    scale: 0.86,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "大雄宝殿迦叶尊者像",
  });
  sanctuaryGroup.add(anandaLod, kasyapaLod);
  lodNodes?.push(anandaLod, kasyapaLod);

  const warmSanctuaryLight = new THREE.PointLight(0xffdfb4, 2.35, 14, 1.35);
  warmSanctuaryLight.position.set(0, 3.65, -23.1);
  warmSanctuaryLight.castShadow = false;
  sanctuaryGroup.add(warmSanctuaryLight);
}

/**
 * 在内存中升级冻结 #04 观音殿观自在菩萨立像（保留原始石座/供案/拜垫，更换V8.0多材质雕刻立像+青玉净瓶杨柳+莲瓣背光）
 */
export function upgradeFrozenGuanyinSanctuary(
  sanctuaryGroup: THREE.Group,
  materials: V74MaterialPool,
  castShadow: boolean,
  disposables: THREE.BufferGeometry[],
  lodNodes?: THREE.LOD[],
): void {
  const oldMeshes: THREE.Mesh[] = [];
  sanctuaryGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name.startsWith("观音圣像构件-")) {
      oldMeshes.push(obj);
    }
  });
  for (const m of oldMeshes) {
    m.geometry.dispose();
    m.parent?.remove(m);
  }

  // Pedestal top in Guanyin Hall local coordinates = floorY (0.44) + 0.74 = 1.18m, Z = -2.05
  const gyLod = buildV80StatueLOD({
    archetype: "guanyin-willow-vase",
    pos: [0, 1.18, -2.05],
    scale: 1.06,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "观自在菩萨立像（V8.0多材质精雕）",
  });
  sanctuaryGroup.add(gyLod);
  lodNodes?.push(gyLod);
}
