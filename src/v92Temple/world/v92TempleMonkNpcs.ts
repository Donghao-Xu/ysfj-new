import * as THREE from "three";
import type { V92CollisionBox } from "./v92WorldTypes";
import type { V92OfferingStationSpec } from "./v92Interactions";

export interface V92TempleMonkNpcsHandle {
  group: THREE.Group;
  colliders: V92CollisionBox[];
  meditatingCount: number;
  courtyardCount: number;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface ExtraHallMonkAnchor {
  hallId: string;
  anchor: [number, number, number];
  rotYDeg: number;
  stylobateH: number;
}

interface PalettePreset {
  robeHex: number;
  sashHex: number;
  innerHex: number;
  skinHex: number;
}

const MONK_PALETTES: PalettePreset[] = [
  { robeHex: 0x6b6457, sashHex: 0xb86d2a, innerHex: 0xe6dccb, skinHex: 0xd8b18f },
  { robeHex: 0x5c6166, sashHex: 0xa65c29, innerHex: 0xe2dac9, skinHex: 0xd4aa87 },
  { robeHex: 0x73634e, sashHex: 0xc27c2e, innerHex: 0xe8dfd0, skinHex: 0xdcb694 },
  { robeHex: 0x5e584f, sashHex: 0x994a28, innerHex: 0xe1d8c6, skinHex: 0xd6ad8a },
];

type ChoreKind = "sweep" | "buckets" | "basket";

interface CourtyardMonkSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  hintY: number;
  yawRad: number;
  chore: ChoreKind;
  patrolRadius: number;
  speed: number;
  paletteIndex: number;
}

/**
 * Shared solid opaque PBR material pool so all temple monks share crisp materials
 * with zero translucency and minimal draw-state switches.
 */
function buildMonkMaterialSet(palette: PalettePreset, trackMat: <T extends THREE.Material>(m: T) => T) {
  return {
    robe: trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.robeHex,
        roughness: 0.88,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    ),
    sash: trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.sashHex,
        roughness: 0.74,
        metalness: 0.05,
        side: THREE.DoubleSide,
      }),
    ),
    inner: trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.innerHex,
        roughness: 0.86,
        metalness: 0.02,
      }),
    ),
    skin: trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.skinHex,
        roughness: 0.74,
        metalness: 0.02,
      }),
    ),
  };
}

/**
 * Adds a sculpted monk head with serene downcast eyes, eyebrows, nose, ears & 6 ordination marks.
 */
function buildMonkHead(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  skinMat: THREE.Material,
  featureMat: THREE.Material,
  closedEyes: boolean,
): THREE.Group {
  const hg = new THREE.Group();
  const headGeo = trackGeo(new THREE.SphereGeometry(0.102, 22, 16));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(0.88, 1.12, 0.95);
  hg.add(head);

  // Subtle nose bridge & tip
  const nose = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.0095, 0.024, 4, 8)), skinMat);
  nose.position.set(0, -0.009, 0.092);
  nose.rotation.x = -0.18;
  hg.add(nose);

  // Ears & gentle earlobes
  const earGeo = trackGeo(new THREE.SphereGeometry(0.021, 8, 8));
  for (const side of [-1, 1] as const) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.088, -0.012, -0.006);
    ear.scale.set(0.42, 1.44, 0.76);
    hg.add(ear);
  }

  // Serene brows & downcast eyes
  const browGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.006, 0.008));
  const eyeGeo = trackGeo(new THREE.BoxGeometry(0.030, closedEyes ? 0.0045 : 0.0065, 0.008));
  for (const side of [-1, 1] as const) {
    const brow = new THREE.Mesh(browGeo, featureMat);
    brow.position.set(side * 0.036, 0.032, 0.100);
    brow.rotation.y = side * -0.25;
    hg.add(brow);
    const eye = new THREE.Mesh(eyeGeo, featureMat);
    eye.position.set(side * 0.035, 0.010, 0.103);
    eye.rotation.y = side * -0.25;
    if (closedEyes) eye.rotation.z = side * -0.08;
    hg.add(eye);
  }

  // Gentle serene mouth line
  const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.0045, 0.008)), featureMat);
  mouth.position.set(0, -0.052, 0.098);
  hg.add(mouth);

  // Subtle 6 ordination marks (`戒疤`) on crown
  const markGeo = trackGeo(new THREE.SphereGeometry(0.004, 5, 5));
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const m = new THREE.Mesh(markGeo, featureMat);
      m.position.set(col * 0.017, 0.112 - row * 0.009, 0.055 + row * 0.016);
      hg.add(m);
    }
  }

  return hg;
}

/**
 * Builds a solid opaque meditating monk seated in full lotus posture (`结跏趺坐`)
 * on a round brocade prayer cushion (`蒲团`), hands resting calmly in Dhyana mudra (`禅定印`).
 */
function buildMeditatingMonk(
  palette: PalettePreset,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  shared: {
    featureMat: THREE.Material;
    goldMat: THREE.Material;
    beadMat: THREE.Material;
    cushionMat: THREE.Material;
    shadowMat: THREE.Material;
  },
): { root: THREE.Group; upperPivot: THREE.Group; headGroup: THREE.Group } {
  const mats = buildMonkMaterialSet(palette, trackMat);
  const root = new THREE.Group();

  // Subtle grounded contact shadow disc
  const shadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.44, 24)), shared.shadowMat);
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.004;
  root.add(shadow);

  // Sleek quilted silk meditation cushion (`蒲团`) proportioned naturally to offering tables
  const cushion = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.39, 0.10, 24)), shared.cushionMat);
  cushion.position.y = 0.05;
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  root.add(cushion);

  const cushionTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.355, 0.013, 8, 28)), shared.goldMat);
  cushionTrim.rotation.x = Math.PI * 0.5;
  cushionTrim.position.y = 0.095;
  root.add(cushionTrim);

  // Natural human seated figure (base seated crown ~1.08m above floor; scaled cleanly per hall via root.scale)
  const figure = new THREE.Group();
  figure.position.y = 0.092;
  figure.scale.setScalar(1.0);
  root.add(figure);

  // Crossed lotus-pose legs wrapped cleanly in pleated robe folds
  const lapBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.25, 0.33, 0.21, 20)), mats.robe);
  lapBase.position.set(0, 0.105, 0.03);
  lapBase.scale.set(1.12, 1.0, 0.88);
  figure.add(lapBase);

  const kneeGeo = trackGeo(new THREE.CapsuleGeometry(0.098, 0.19, 8, 12));
  for (const side of [-1, 1] as const) {
    const leg = new THREE.Mesh(kneeGeo, mats.robe);
    leg.position.set(side * 0.155, 0.11, 0.10);
    leg.rotation.set(0.16, side * 0.62, Math.PI * 0.5);
    figure.add(leg);
  }

  // Draped kasaya lap apron accent
  const lapTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.275, 0.018, 8, 24)), mats.sash);
  lapTrim.rotation.x = Math.PI * 0.5;
  lapTrim.position.set(0, 0.15, 0.03);
  lapTrim.scale.set(1.06, 0.84, 1.0);
  figure.add(lapTrim);

  // Upper torso pivot for gentle serene breathing
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.21, -0.02);
  figure.add(upperPivot);

  const torsoPts = [
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.205, 0.14),
    new THREE.Vector2(0.23, 0.30),
    new THREE.Vector2(0.245, 0.44),
    new THREE.Vector2(0.21, 0.52),
    new THREE.Vector2(0.13, 0.555),
    new THREE.Vector2(0.072, 0.575),
  ];
  const torso = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoPts, 24)), mats.robe);
  torso.scale.set(1.08, 1.0, 0.78);
  upperPivot.add(torso);

  // Crossed inner collar (`中单交领`)
  const collarL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.22, 0.025)), mats.inner);
  collarL.position.set(-0.042, 0.44, 0.155);
  collarL.rotation.set(-0.22, -0.25, -0.45);
  upperPivot.add(collarL);
  const collarR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.22, 0.025)), mats.sash);
  collarR.position.set(0.042, 0.44, 0.155);
  collarR.rotation.set(-0.22, 0.25, 0.45);
  upperPivot.add(collarR);

  // Diagonal saffron kasaya (`袈裟`) band across left shoulder + golden clasp ring
  const sashBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.225, 0.056, 8, 28)), mats.sash);
  sashBand.position.set(0, 0.32, 0.01);
  sashBand.rotation.set(0.18, 0.0, 0.76);
  sashBand.scale.set(1.02, 0.96, 0.84);
  upperPivot.add(sashBand);

  const clasp = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.034, 0.008, 8, 18)), shared.goldMat);
  clasp.position.set(-0.13, 0.42, 0.16);
  clasp.rotation.set(0.16, -0.48, 0);
  upperPivot.add(clasp);

  // 15-bead sandalwood mala draped calmly over chest
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 6));
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const ang = Math.PI * (0.1 + t * 0.8);
    const drop = Math.sin(ang);
    const isMother = i === 7;
    const bead = new THREE.Mesh(beadGeo, isMother ? shared.goldMat : shared.beadMat);
    bead.position.set(Math.cos(ang) * 0.125, 0.505 - drop * 0.185, 0.135 + drop * 0.05);
    if (isMother) bead.scale.setScalar(1.35);
    upperPivot.add(bead);
  }

  // Draped monastic arms resting softly forward with cupped hands in Dhyana mudra (`禅定印`)
  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 6, 10));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.062, 0.21, 6, 10));
  for (const side of [-1, 1] as const) {
    const upperArm = new THREE.Mesh(armGeo, mats.robe);
    upperArm.position.set(side * 0.25, 0.31, 0.04);
    upperArm.rotation.set(0.28, 0, side * 0.14);
    upperPivot.add(upperArm);

    const foreArm = new THREE.Mesh(forearmGeo, mats.robe);
    foreArm.position.set(side * 0.14, 0.10, 0.19);
    foreArm.rotation.set(1.18, side * -0.48, side * 0.85);
    upperPivot.add(foreArm);

    const cuff = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.056, 0.012, 8, 16)), mats.inner);
    cuff.position.set(side * 0.075, 0.065, 0.24);
    cuff.rotation.set(0.2, side * 0.9, 0.3);
    upperPivot.add(cuff);
  }
  const handL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 10, 8)), mats.skin);
  handL.scale.set(1.15, 0.55, 1.45);
  handL.position.set(-0.02, 0.045, 0.265);
  upperPivot.add(handL);
  const handR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 10, 8)), mats.skin);
  handR.scale.set(1.15, 0.55, 1.45);
  handR.position.set(0.02, 0.068, 0.268);
  upperPivot.add(handR);

  // Neck & calm sculpted monk head
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.068, 0.11, 14)), mats.skin);
  neck.position.set(0, 0.60, 0.01);
  upperPivot.add(neck);

  const headGroup = buildMonkHead(trackGeo, mats.skin, shared.featureMat, true);
  headGroup.position.set(0, 0.74, 0.02);
  upperPivot.add(headGroup);

  figure.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return { root, upperPivot, headGroup };
}

/**
 * Builds a realistic adult-proportioned monk seated on a 0.475m bench in front of a 0.81m reading desk
 * (`坐案理经僧`), hands resting naturally over the tabletop organizing open sutra manuscripts & scrolls.
 */
function buildReadingMonk(
  palette: PalettePreset,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  shared: {
    featureMat: THREE.Material;
    goldMat: THREE.Material;
    beadMat: THREE.Material;
    shadowMat: THREE.Material;
  },
): {
  root: THREE.Group;
  upperPivot: THREE.Group;
  headGroup: THREE.Group;
  sortHandPivot: THREE.Group;
} {
  const mats = buildMonkMaterialSet(palette, trackMat);
  const root = new THREE.Group();

  // Subtle contact shadows beneath feet
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.18, 16));
  for (const side of [-1, 1] as const) {
    const sh = new THREE.Mesh(shadowGeo, shared.shadowMat);
    sh.rotation.x = -Math.PI * 0.5;
    sh.position.set(side * 0.13, 0.004, 0.41);
    root.add(sh);
  }

  // Cloth monk shoes & vertical lower legs (`小腿`), feet flat on floor (y=0), knees tucked under 0.71m table edge
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.075, 0.22));
  const calfGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.06, 0.39, 12));
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.088, 0.32, 6, 12));
  for (const side of [-1, 1] as const) {
    const shoe = new THREE.Mesh(shoeGeo, mats.inner);
    shoe.position.set(side * 0.13, 0.038, 0.44);
    root.add(shoe);

    const calf = new THREE.Mesh(calfGeo, mats.robe);
    calf.position.set(side * 0.13, 0.255, 0.39);
    calf.rotation.x = -0.05;
    root.add(calf);

    // Thighs rest flush atop 0.475m bench seat stretching forward toward desk
    const thigh = new THREE.Mesh(thighGeo, mats.robe);
    thigh.position.set(side * 0.125, 0.505, 0.20);
    thigh.rotation.x = Math.PI * 0.5;
    root.add(thigh);
  }

  // Flowing seated robe skirt draped naturally across bench seat & back edge
  const seatWrap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.14, 0.36)), mats.robe);
  seatWrap.position.set(0, 0.535, 0.04);
  root.add(seatWrap);
  const backSkirt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.22, 0.12)), mats.robe);
  backSkirt.position.set(0, 0.40, -0.11);
  root.add(backSkirt);

  // Upper torso pivot sitting upright on bench (shoulders ~1.08m, crown ~1.43m — true seated adult ratio!)
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.56, -0.02);
  upperPivot.rotation.x = 0.14;
  root.add(upperPivot);

  const torsoPts = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.195, 0.16),
    new THREE.Vector2(0.22, 0.34),
    new THREE.Vector2(0.24, 0.48),
    new THREE.Vector2(0.205, 0.55),
    new THREE.Vector2(0.125, 0.59),
    new THREE.Vector2(0.068, 0.61),
  ];
  const torso = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoPts, 24)), mats.robe);
  torso.scale.set(1.12, 1.0, 0.80);
  upperPivot.add(torso);

  // Crossed inner collar (`中单交领`) + saffron kasaya (`袈裟`) + clasp ring
  const collarL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.22, 0.025)), mats.inner);
  collarL.position.set(-0.042, 0.47, 0.155);
  collarL.rotation.set(-0.22, -0.25, -0.45);
  upperPivot.add(collarL);
  const collarR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.22, 0.025)), mats.sash);
  collarR.position.set(0.042, 0.47, 0.155);
  collarR.rotation.set(-0.22, 0.25, 0.45);
  upperPivot.add(collarR);

  const sashBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.052, 8, 28)), mats.sash);
  sashBand.position.set(0, 0.34, 0.01);
  sashBand.rotation.set(0.18, 0.0, 0.76);
  sashBand.scale.set(1.04, 0.96, 0.84);
  upperPivot.add(sashBand);

  const clasp = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.032, 0.008, 8, 18)), shared.goldMat);
  clasp.position.set(-0.135, 0.45, 0.16);
  clasp.rotation.set(0.16, -0.48, 0);
  upperPivot.add(clasp);

  // Draped mala beads
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.012, 8, 6));
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const ang = Math.PI * (0.1 + t * 0.8);
    const drop = Math.sin(ang);
    const bead = new THREE.Mesh(beadGeo, i === 7 ? shared.goldMat : shared.beadMat);
    bead.position.set(Math.cos(ang) * 0.12, 0.53 - drop * 0.18, 0.135 + drop * 0.05);
    upperPivot.add(bead);
  }

  // Left arm & steadying hand resting cleanly on the left margin of the open sutra (world y=0.855, z=3.998)
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.24, 6, 10));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.056, 0.26, 6, 10));
  const leftUpper = new THREE.Mesh(upperArmGeo, mats.robe);
  leftUpper.position.set(-0.245, 0.43, 0.12);
  leftUpper.rotation.set(-0.98, 0.08, -0.14);
  upperPivot.add(leftUpper);

  const leftFore = new THREE.Mesh(forearmGeo, mats.robe);
  leftFore.position.set(-0.195, 0.39, 0.42);
  leftFore.rotation.set(1.52, -0.18, -0.14);
  upperPivot.add(leftFore);

  const leftHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), mats.skin);
  leftHand.scale.set(0.95, 0.45, 1.38);
  leftHand.position.set(-0.155, 0.384, 0.60);
  upperPivot.add(leftHand);

  // Right arm & animated sorting hand reaching gently across the open sutra booklet
  const rightUpper = new THREE.Mesh(upperArmGeo, mats.robe);
  rightUpper.position.set(0.245, 0.43, 0.12);
  rightUpper.rotation.set(-0.98, -0.08, 0.14);
  upperPivot.add(rightUpper);

  const sortHandPivot = new THREE.Group();
  sortHandPivot.position.set(0.21, 0.39, 0.24);
  upperPivot.add(sortHandPivot);

  const rightFore = new THREE.Mesh(forearmGeo, mats.robe);
  rightFore.position.set(-0.045, 0.0, 0.18);
  rightFore.rotation.set(1.52, 0.20, 0.14);
  sortHandPivot.add(rightFore);

  const rightHand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.044, 10, 8)), mats.skin);
  rightHand.scale.set(0.95, 0.45, 1.38);
  rightHand.position.set(-0.085, -0.006, 0.37);
  sortHandPivot.add(rightHand);

  // Neck & calm sculpted monk head tilted gently downward reading the sutra
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.07, 0.12, 14)), mats.skin);
  neck.position.set(0, 0.635, 0.015);
  upperPivot.add(neck);

  const headGroup = buildMonkHead(trackGeo, mats.skin, shared.featureMat, true);
  headGroup.position.set(0, 0.775, 0.03);
  headGroup.rotation.x = 0.24;
  upperPivot.add(headGroup);

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && obj !== root) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return { root, upperPivot, headGroup, sortHandPivot };
}

/**
 * Builds a solid opaque standing courtyard monk (`执役僧`) performing daily monastic chores:
 * - `"sweep"`: holding a bamboo broom (`竹扫帚`) sweeping back and forth across flagstones
 * - `"buckets"`: carrying twin wooden water buckets on a curved bamboo shoulder pole (`扁担水桶`)
 * - `"basket"`: tending the plaza with a woven bamboo leaf basket (`竹筐`) and wooden rake/broom
 */
function buildWorkingMonk(
  palette: PalettePreset,
  chore: ChoreKind,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  shared: {
    featureMat: THREE.Material;
    goldMat: THREE.Material;
    beadMat: THREE.Material;
    woodMat: THREE.Material;
    bambooMat: THREE.Material;
    bristleMat: THREE.Material;
    shadowMat: THREE.Material;
  },
): {
  root: THREE.Group;
  upperPivot: THREE.Group;
  headGroup: THREE.Group;
  toolGroup: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
} {
  const mats = buildMonkMaterialSet(palette, trackMat);
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.46, 20)), shared.shadowMat);
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = 0.005;
  root.add(shadow);

  const figure = new THREE.Group();
  figure.scale.setScalar(1.12);
  root.add(figure);

  // Lower monastic work pants / leggings & cloth shoes peeking beneath ankle-length robe
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.24, 6, 10));
  const legL = new THREE.Mesh(legGeo, mats.robe);
  legL.position.set(-0.095, 0.16, 0.0);
  const legR = new THREE.Mesh(legGeo, mats.robe);
  legR.position.set(0.095, 0.16, 0.0);
  const shoeGeo = trackGeo(new THREE.CapsuleGeometry(0.042, 0.08, 6, 10));
  const shoeL = new THREE.Mesh(shoeGeo, shared.featureMat);
  shoeL.rotation.x = Math.PI * 0.5;
  shoeL.scale.set(1.05, 1.0, 0.65);
  shoeL.position.set(0, -0.14, 0.05);
  legL.add(shoeL);
  const shoeR = new THREE.Mesh(shoeGeo, shared.featureMat);
  shoeR.rotation.x = Math.PI * 0.5;
  shoeR.scale.set(1.05, 1.0, 0.65);
  shoeR.position.set(0, -0.14, 0.05);
  legR.add(shoeR);
  figure.add(legL, legR);

  // Slightly shorter practical work robe (`短打海青`)
  const robeProfile = [
    new THREE.Vector2(0.01, 0.22),
    new THREE.Vector2(0.285, 0.24),
    new THREE.Vector2(0.255, 0.52),
    new THREE.Vector2(0.22, 0.78),
    new THREE.Vector2(0.195, 0.96),
  ];
  const robeLower = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(robeProfile, 24)), mats.robe);
  robeLower.scale.set(1.05, 1.0, 0.86);
  figure.add(robeLower);

  // Waist cloth sash
  const belt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.20, 0.025, 8, 24)), mats.sash);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.96;
  belt.scale.set(1.05, 0.82, 1.0);
  figure.add(belt);

  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.96, 0);
  figure.add(upperPivot);

  const torsoPts = [
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.205, 0.14),
    new THREE.Vector2(0.23, 0.28),
    new THREE.Vector2(0.245, 0.41),
    new THREE.Vector2(0.21, 0.49),
    new THREE.Vector2(0.135, 0.52),
    new THREE.Vector2(0.072, 0.54),
  ];
  const torso = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoPts, 24)), mats.robe);
  torso.scale.set(1.06, 1.0, 0.78);
  upperPivot.add(torso);

  // Crossed collar & modest saffron work-sash
  const collarL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.21, 0.022)), mats.inner);
  collarL.position.set(-0.04, 0.41, 0.155);
  collarL.rotation.set(-0.22, -0.22, -0.44);
  const collarR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.21, 0.022)), mats.sash);
  collarR.position.set(0.04, 0.41, 0.155);
  collarR.rotation.set(-0.22, 0.22, 0.44);
  upperPivot.add(collarL, collarR);

  // Head & neck
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.068, 0.11, 14)), mats.skin);
  neck.position.set(0, 0.57, 0.01);
  upperPivot.add(neck);
  const headGroup = buildMonkHead(trackGeo, mats.skin, shared.featureMat, false);
  headGroup.position.set(0, 0.71, 0.02);
  upperPivot.add(headGroup);

  const toolGroup = new THREE.Group();
  upperPivot.add(toolGroup);

  // Arms & chore tools
  const sleeveGeo = trackGeo(new THREE.CapsuleGeometry(0.062, 0.34, 6, 10));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.038, 8, 8));

  if (chore === "sweep") {
    // Forward-angled arms gripping a long bamboo courtyard broom (`竹扫帚`)
    const armL = new THREE.Mesh(sleeveGeo, mats.robe);
    armL.position.set(-0.21, 0.24, 0.18);
    armL.rotation.set(0.95, 0.26, 0.28);
    const armR = new THREE.Mesh(sleeveGeo, mats.robe);
    armR.position.set(0.20, 0.18, 0.22);
    armR.rotation.set(0.86, -0.34, -0.26);
    upperPivot.add(armL, armR);

    const hL = new THREE.Mesh(handGeo, mats.skin);
    hL.position.set(-0.06, 0.12, 0.35);
    const hR = new THREE.Mesh(handGeo, mats.skin);
    hR.position.set(0.04, 0.01, 0.37);
    toolGroup.add(hL, hR);

    // Long bamboo handle reaching cleanly down to flagstone ground
    const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.020, 1.52, 8)), shared.bambooMat);
    handle.position.set(0.06, -0.34, 0.45);
    handle.rotation.set(0.42, 0.0, -0.24);
    toolGroup.add(handle);

    // Bound fan of broom twigs brushing the floor
    const brushTie = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.056, 0.12, 8)), shared.woodMat);
    brushTie.position.set(0.20, -0.82, 0.65);
    brushTie.rotation.set(0.42, 0, -0.24);
    toolGroup.add(brushTie);

    const bristles = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.20, 0.40, 10)), shared.bristleMat);
    bristles.scale.set(1.22, 1.0, 0.34);
    bristles.position.set(0.25, -0.96, 0.72);
    bristles.rotation.set(0.42, 0.0, -0.24);
    toolGroup.add(bristles);
  } else if (chore === "buckets") {
    // Raised shoulder-pole carry arms + curved bamboo pole + twin wooden buckets (`扁担挑水`)
    const armL = new THREE.Mesh(sleeveGeo, mats.robe);
    armL.position.set(-0.27, 0.32, 0.04);
    armL.rotation.set(0.24, 0, 0.32);
    const armR = new THREE.Mesh(sleeveGeo, mats.robe);
    armR.position.set(0.27, 0.32, 0.04);
    armR.rotation.set(0.24, 0, -0.32);
    upperPivot.add(armL, armR);

    const pole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.036, 0.055)), shared.bambooMat);
    pole.position.set(0, 0.46, 0.0);
    toolGroup.add(pole);

    const ropeGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 6));
    const bucketGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.13, 0.28, 12));
    const hoopGeo = trackGeo(new THREE.TorusGeometry(0.15, 0.011, 6, 16));
    for (const side of [-1, 1] as const) {
      const bx = side * 0.76;
      const rope = new THREE.Mesh(ropeGeo, shared.bristleMat);
      rope.position.set(bx, 0.17, 0);
      const bucket = new THREE.Mesh(bucketGeo, shared.woodMat);
      bucket.position.set(bx, -0.14, 0);
      const hoop = new THREE.Mesh(hoopGeo, shared.featureMat);
      hoop.rotation.x = Math.PI * 0.5;
      hoop.position.set(bx, -0.06, 0);
      toolGroup.add(rope, bucket, hoop);
    }
  } else {
    // Leaf-tending monk holding a woven bamboo basket (`竹筐`) on left hip & wooden rake in right hand
    const armL = new THREE.Mesh(sleeveGeo, mats.robe);
    armL.position.set(-0.24, 0.22, 0.12);
    armL.rotation.set(0.55, 0.2, 0.28);
    const armR = new THREE.Mesh(sleeveGeo, mats.robe);
    armR.position.set(0.24, 0.22, 0.14);
    armR.rotation.set(0.65, -0.2, -0.22);
    upperPivot.add(armL, armR);

    const basket = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.17, 0.30, 14)), shared.bambooMat);
    basket.position.set(-0.34, 0.04, 0.16);
    const basketRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.018, 6, 18)), shared.woodMat);
    basketRim.rotation.x = Math.PI * 0.5;
    basketRim.position.set(-0.34, 0.19, 0.16);
    toolGroup.add(basket, basketRim);

    const rakeHandle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.018, 1.48, 8)), shared.woodMat);
    rakeHandle.position.set(0.32, -0.28, 0.32);
    rakeHandle.rotation.set(0.22, 0, -0.14);
    const rakeHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.06, 0.06)), shared.bambooMat);
    rakeHead.position.set(0.42, -0.94, 0.48);
    toolGroup.add(rakeHandle, rakeHead);
  }

  figure.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  return { root, upperPivot, headGroup, toolGroup, legL, legR };
}

const COURTYARD_MONK_SPECS: CourtyardMonkSpec[] = [
  { id: "MONK_YD_S1", label: "南山广场扫地僧", x: -11.0, z: 200.0, hintY: 0, yawRad: 0.6, chore: "sweep", patrolRadius: 2.0, speed: 0.32, paletteIndex: 0 },
  { id: "MONK_YD_S2", label: "南山广场挑水僧", x: 12.5, z: 196.0, hintY: 0, yawRad: -1.1, chore: "buckets", patrolRadius: 3.4, speed: 0.44, paletteIndex: 1 },
  { id: "MONK_YD_F1", label: "山门前院扫地僧", x: -13.5, z: 149.0, hintY: 0, yawRad: 0.9, chore: "sweep", patrolRadius: 2.2, speed: 0.28, paletteIndex: 2 },
  { id: "MONK_YD_F2", label: "钟鼓坪洒扫僧", x: 14.0, z: 146.0, hintY: 0, yawRad: -2.2, chore: "basket", patrolRadius: 2.4, speed: 0.34, paletteIndex: 3 },
  { id: "MONK_YD_T1", label: "天王殿前院扫地僧", x: -12.5, z: 119.0, hintY: 0, yawRad: 0.35, chore: "sweep", patrolRadius: 1.9, speed: 0.30, paletteIndex: 1 },
  { id: "MONK_YD_M1", label: "大雄广场东劳作僧", x: 17.5, z: 54.0, hintY: 0, yawRad: -1.8, chore: "basket", patrolRadius: 2.6, speed: 0.35, paletteIndex: 0 },
  { id: "MONK_YD_M2", label: "大雄广场西扫地僧", x: -17.5, z: 50.0, hintY: 0, yawRad: 1.4, chore: "sweep", patrolRadius: 2.2, speed: 0.30, paletteIndex: 3 },
  { id: "MONK_YD_U1", label: "上院法堂前坪扫地僧", x: -12.0, z: -58.0, hintY: 2.4, yawRad: 0.5, chore: "sweep", patrolRadius: 1.8, speed: 0.28, paletteIndex: 2 },
];

export function createV92TempleMonkNpcs(
  offeringStations: V92OfferingStationSpec[],
  sampleGroundY: (x: number, z: number, hintY: number) => number,
  extraHalls: ExtraHallMonkAnchor[] = [],
): V92TempleMonkNpcsHandle {
  const group = new THREE.Group();
  group.name = "V93_Temple_Monk_NPCs";
  const colliders: V92CollisionBox[] = [];

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const shared = {
    featureMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x2f251f, roughness: 0.86, metalness: 0.02 })),
    goldMat: trackMat(new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: 0.42, metalness: 0.42 })),
    beadMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x734224, roughness: 0.46, metalness: 0.08 })),
    cushionMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x8d2b22, roughness: 0.85, metalness: 0.02 })),
    woodMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x6f4a2a, roughness: 0.82, metalness: 0.04 })),
    bambooMat: trackMat(new THREE.MeshStandardMaterial({ color: 0xc29e5e, roughness: 0.78, metalness: 0.02 })),
    bristleMat: trackMat(new THREE.MeshStandardMaterial({ color: 0x9f7e49, roughness: 0.94, metalness: 0.0 })),
    shadowMat: trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x1e1812,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  };

  interface AnimatedMeditator {
    upperPivot: THREE.Group;
    headGroup: THREE.Group;
    phase: number;
  }
  interface AnimatedWorker {
    root: THREE.Group;
    upperPivot: THREE.Group;
    headGroup: THREE.Group;
    toolGroup: THREE.Group;
    legL: THREE.Mesh;
    legR: THREE.Mesh;
    spec: CourtyardMonkSpec;
    baseY: number;
    phase: number;
  }

  const meditators: AnimatedMeditator[] = [];
  const readers: Array<{
    upperPivot: THREE.Group;
    headGroup: THREE.Group;
    sortHandPivot: THREE.Group;
    phase: number;
  }> = [];
  const workers: AnimatedWorker[] = [];
  const placedHallIds = new Set<string>();

  const placeHallMeditator = (
    hallId: string,
    standPos: [number, number, number],
    targetPos: [number, number, number],
    idx: number,
  ) => {
    if (placedHallIds.has(hallId)) return;
    placedHallIds.add(hallId);

    // Direction from stand position toward the Buddha statue / altar
    const dx = targetPos[0] - standPos[0];
    const dz = targetPos[2] - standPos[2];
    const len = Math.hypot(dx, dz) || 1;
    const fwdX = dx / len;
    const fwdZ = dz / len;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Place farther back & to the side away from the offering table on their own tranquil meditation mat
    const sideSign = idx % 2 === 0 ? 1 : -1;
    const sideOffset =
      hallId === "#03"
        ? 6.2
        : hallId === "#02"
          ? 4.4
          : hallId === "#04" || hallId === "#05" || hallId === "#05W" || hallId === "#28M"
            ? 4.6
            : 3.3;
    const fwdOffset =
      hallId === "#03"
        ? -3.2
        : hallId === "#02" || hallId === "#04" || hallId === "#05" || hallId === "#05W" || hallId === "#28M"
          ? -2.2
          : -1.65;

    let mx = standPos[0] + rightX * sideOffset * sideSign + fwdX * fwdOffset;
    let mz = standPos[2] + rightZ * sideOffset * sideSign + fwdZ * fwdOffset;
    const my = standPos[1];
    let monkRotY = Math.atan2(targetPos[0] - mx, targetPos[2] - mz);

    // #19 藏经阁: seat a realistically proportioned monk ON the north bench of the west reading table
    // (left side when entering main door!) organizing open sutras & scrolls directly on the 0.81m tabletop.
    if (hallId === "#19") {
      mx = standPos[0] - 11.4;
      mz = standPos[2] + (4.2 - 0.84 - 15.6 * 0.24);
      const palette = MONK_PALETTES[idx % MONK_PALETTES.length];
      const builtRead = buildReadingMonk(palette, trackGeo, trackMat, shared);
      builtRead.root.name = "MONK_READING_#19";
      builtRead.root.position.set(mx, my, mz);
      builtRead.root.rotation.y = 0; // face +Z across the reading table toward incoming visitors
      group.add(builtRead.root);
      colliders.push({
        id: "COL_MONK_#19",
        minX: mx - 0.34,
        maxX: mx + 0.34,
        minZ: mz - 0.32,
        maxZ: mz + 0.32,
        minY: my,
        maxY: my + 1.44,
        kind: "prop",
      });
      readers.push({
        upperPivot: builtRead.upperPivot,
        headGroup: builtRead.headGroup,
        sortHandPivot: builtRead.sortHandPivot,
        phase: idx * 0.91,
      });
      return;
    }

    const palette = MONK_PALETTES[idx % MONK_PALETTES.length];
    const built = buildMeditatingMonk(palette, trackGeo, trackMat, shared);
    // Natural human scale matching the resized offering tables & courtyard working monks
    const hallScale =
      hallId === "#03"
        ? 1.08
        : hallId === "#02" || hallId === "#04" || hallId === "#05" || hallId === "#05W"
          ? 1.04
          : 0.98;
    built.root.scale.setScalar(hallScale);
    built.root.name = `MONK_MEDITATE_${hallId}`;
    built.root.position.set(mx, my, mz);
    // Face directly toward the Buddha altar / statue
    built.root.rotation.y = monkRotY;
    group.add(built.root);

    const colHalf = 0.42 * hallScale;
    colliders.push({
      id: `COL_MONK_${hallId}`,
      minX: mx - colHalf,
      maxX: mx + colHalf,
      minZ: mz - colHalf,
      maxZ: mz + colHalf,
      minY: my,
      maxY: my + 1.25 * hallScale,
      kind: "prop",
    });

    meditators.push({
      upperPivot: built.upperPivot,
      headGroup: built.headGroup,
      phase: idx * 1.13,
    });
  };

  // 1) One meditating monk inside every main hall that has an altar or scripture sanctuary
  let hallIdx = 0;
  for (const st of offeringStations) {
    if (st.id.endsWith("_BURNER") || st.kind === "bell" || st.kind === "drum" || st.kind === "summit-censer") {
      continue;
    }
    placeHallMeditator(st.hallId, st.standPos, st.targetPos, hallIdx++);
  }

  // Also include halls without offering stations (e.g. #14 罗汉堂)
  for (const ex of extraHalls) {
    const rad = (ex.rotYDeg * Math.PI) / 180;
    const sinR = Math.sin(rad);
    const cosR = Math.cos(rad);
    // Hall forward faces +Z locally; altar sits toward -Z
    const standPos: [number, number, number] = [
      ex.anchor[0] + sinR * 2.2,
      ex.anchor[1] + ex.stylobateH,
      ex.anchor[2] + cosR * 2.2,
    ];
    const targetPos: [number, number, number] = [
      ex.anchor[0] - sinR * 2.0,
      ex.anchor[1] + ex.stylobateH,
      ex.anchor[2] - cosR * 2.0,
    ];
    placeHallMeditator(ex.hallId, standPos, targetPos, hallIdx++);
  }

  // 2) Sweeping & working courtyard monks (`大院扫地劳作僧`)
  COURTYARD_MONK_SPECS.forEach((spec, idx) => {
    const palette = MONK_PALETTES[spec.paletteIndex % MONK_PALETTES.length];
    const built = buildWorkingMonk(palette, spec.chore, trackGeo, trackMat, shared);
    built.root.name = spec.id;
    const y0 = sampleGroundY(spec.x, spec.z, spec.hintY);
    built.root.position.set(spec.x, y0, spec.z);
    built.root.rotation.y = spec.yawRad;
    group.add(built.root);

    workers.push({
      root: built.root,
      upperPivot: built.upperPivot,
      headGroup: built.headGroup,
      toolGroup: built.toolGroup,
      legL: built.legL,
      legR: built.legR,
      spec,
      baseY: y0,
      phase: idx * 1.37,
    });
  });

  let elapsed = 0;

  const update = (dt: number) => {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    elapsed += safeDt;

    // Gentle living breathing for all hall meditating monks
    for (let i = 0; i < meditators.length; i++) {
      const m = meditators[i];
      const b = Math.sin(elapsed * 1.05 + m.phase);
      m.upperPivot.position.y = 0.21 + b * 0.008;
      m.upperPivot.rotation.x = 0.015 * Math.sin(elapsed * 0.65 + m.phase);
      m.headGroup.rotation.x = 0.03 + 0.018 * Math.sin(elapsed * 0.55 + m.phase + 0.6);
    }

    // Calm scripture-organizing motion for the #19 reading desk monk
    for (let i = 0; i < readers.length; i++) {
      const r = readers[i];
      const b = Math.sin(elapsed * 0.95 + r.phase);
      r.upperPivot.position.y = 0.56 + b * 0.006;
      r.upperPivot.rotation.x = 0.14 + Math.sin(elapsed * 0.55 + r.phase) * 0.02;
      r.headGroup.rotation.x = 0.24 + Math.sin(elapsed * 0.48 + r.phase + 0.4) * 0.035;
      r.headGroup.rotation.y = Math.sin(elapsed * 0.36 + r.phase) * 0.11;
      r.sortHandPivot.rotation.y = Math.sin(elapsed * 0.92 + r.phase) * 0.13;
      r.sortHandPivot.rotation.x = Math.sin(elapsed * 1.4 + r.phase) * 0.04;
    }

    // Gentle chore loops for courtyard sweeping/carrying monks
    for (let i = 0; i < workers.length; i++) {
      const w = workers[i];
      const s = w.spec;
      const t = elapsed * s.speed + w.phase;
      if (s.chore === "sweep") {
        // Slow curved patrol while sweeping broom gracefully side-to-side
        const px = s.x + Math.sin(t * 0.55) * s.patrolRadius;
        const pz = s.z + Math.cos(t * 0.55) * (s.patrolRadius * 0.45);
        const dirX = Math.cos(t * 0.55) * s.patrolRadius;
        const dirZ = -Math.sin(t * 0.55) * (s.patrolRadius * 0.45);
        w.root.position.set(px, sampleGroundY(px, pz, w.baseY), pz);
        w.root.rotation.y = Math.atan2(dirX, dirZ);

        const sweep = Math.sin(elapsed * 2.4 + w.phase);
        w.toolGroup.rotation.y = sweep * 0.34;
        w.toolGroup.position.x = sweep * 0.05;
        w.upperPivot.rotation.y = sweep * 0.14;
        w.upperPivot.rotation.x = 0.10 + Math.abs(sweep) * 0.03;
        w.headGroup.rotation.x = 0.16;
        const step = Math.sin(elapsed * 1.45 + w.phase);
        w.legL.rotation.x = step * 0.14;
        w.legR.rotation.x = -step * 0.14;
      } else if (s.chore === "buckets") {
        // Calm figure-oval walk carrying shoulder-pole water buckets
        const px = s.x + Math.cos(t * 0.48) * s.patrolRadius;
        const pz = s.z + Math.sin(t * 0.48) * (s.patrolRadius * 0.65);
        const dirX = -Math.sin(t * 0.48) * s.patrolRadius;
        const dirZ = Math.cos(t * 0.48) * (s.patrolRadius * 0.65);
        w.root.position.set(px, sampleGroundY(px, pz, w.baseY), pz);
        w.root.rotation.y = Math.atan2(dirX, dirZ);

        const stride = Math.sin(elapsed * 3.1 + w.phase);
        w.legL.rotation.x = stride * 0.24;
        w.legR.rotation.x = -stride * 0.24;
        w.upperPivot.position.y = 0.96 + Math.abs(stride) * 0.018;
        w.toolGroup.rotation.z = stride * 0.032;
        w.headGroup.rotation.x = 0.04;
      } else {
        // Tending leaves with bamboo basket & gentle rake stroke
        const px = s.x + Math.sin(t * 0.42) * s.patrolRadius;
        const pz = s.z + Math.cos(t * 0.42) * (s.patrolRadius * 0.55);
        const dirX = Math.cos(t * 0.42) * s.patrolRadius;
        const dirZ = -Math.sin(t * 0.42) * (s.patrolRadius * 0.55);
        w.root.position.set(px, sampleGroundY(px, pz, w.baseY), pz);
        w.root.rotation.y = Math.atan2(dirX, dirZ);

        const rake = Math.sin(elapsed * 2.0 + w.phase);
        w.toolGroup.rotation.x = rake * 0.09;
        w.upperPivot.rotation.x = 0.08 + rake * 0.03;
        w.headGroup.rotation.x = 0.12;
        const stride = Math.sin(elapsed * 1.6 + w.phase);
        w.legL.rotation.x = stride * 0.16;
        w.legR.rotation.x = -stride * 0.16;
      }
    }
  };

  return {
    group,
    colliders,
    meditatingCount: meditators.length,
    courtyardCount: workers.length,
    update,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };
}
