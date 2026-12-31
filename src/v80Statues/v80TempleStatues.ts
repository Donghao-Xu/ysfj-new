import * as THREE from "three";
import type { V80StatueMaterialKey, V80StatueMaterialPool } from "@/v80Statues/v80StatueMaterials";
import {
  addArticulatedHand,
  addContouredHead,
  addLayeredLotusPedestal,
  addOpenworkMandorla,
  boxPart,
  commitBucketsToGroup,
  pushPart,
  type MudraKind,
  type StatueBuckets,
  type V80HeadDressStyle,
} from "@/v80Statues/v80StatueSculptParts";

export type V80StatueArchetypeId =
  | "shakyamuni-abhaya"
  | "ananda-anjali"
  | "kasyapa-staff"
  | "maitreya-budai"
  | "skanda-guardian"
  | "king-pipa"
  | "king-sword"
  | "king-dragon"
  | "king-umbrella"
  | "guanyin-willow-vase"
  | "dizang-staff-pearl"
  | "bodhidharma-patriarch"
  | "guangong-sangharama"
  | "bhaisajyaguru-medicine"
  | "chan-sandalwood-buddha"
  | "amitabha-welcoming"
  | "vairocana-dharmachakra"
  | "manjusri-wisdom"
  | "pagoda-five-wisdom"
  | "meditation-courtyard-buddha"
  | "arhat-dragon-tamer"
  | "arhat-long-brow"
  | "arhat-stupa-bearer"
  | "arhat-tiger-tamer"
  | "arhat-sutra-reader"
  | "arhat-alms-bowl";

function wrapStatueWithLod(
  highGroup: THREE.Group,
  pos: [number, number, number],
  scale: number,
  mats: V80StatueMaterialPool,
  disposables: THREE.BufferGeometry[],
  name: string,
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.name = name;
  lod.position.set(...pos);

  const lowGroup = new THREE.Group();
  lowGroup.name = `${name}-lod-far`;

  // Multi-part recognizable low-poly statue silhouette (pedestal + draped robe + torso + head + mandorla ring)
  const pedGeo = new THREE.CylinderGeometry(0.54 * scale, 0.68 * scale, 0.34 * scale, 10).toNonIndexed();
  pedGeo.translate(0, 0.17 * scale, 0);
  const lapGeo = new THREE.CylinderGeometry(0.42 * scale, 0.58 * scale, 0.42 * scale, 10).toNonIndexed();
  lapGeo.scale(1.12, 1, 0.82);
  lapGeo.translate(0, 0.52 * scale, 0.03 * scale);
  const torsoGeo = new THREE.CylinderGeometry(0.28 * scale, 0.36 * scale, 0.62 * scale, 10).toNonIndexed();
  torsoGeo.scale(1.06, 1, 0.76);
  torsoGeo.translate(0, 1.02 * scale, 0);
  const headGeo = new THREE.SphereGeometry(0.19 * scale, 8, 6).toNonIndexed();
  headGeo.translate(0, 1.54 * scale, 0.02 * scale);
  const haloGeo = new THREE.TorusGeometry(0.84 * scale, 0.045 * scale, 6, 18).toNonIndexed();
  haloGeo.scale(1, 1.18, 1);
  haloGeo.translate(0, 1.24 * scale, -0.34 * scale);

  disposables.push(pedGeo, lapGeo, torsoGeo, headGeo, haloGeo);

  const pedMesh = new THREE.Mesh(pedGeo, mats.antiqueBronze);
  const lapMesh = new THREE.Mesh(lapGeo, mats.kasayaCrimson);
  const torsoMesh = new THREE.Mesh(torsoGeo, mats.kasayaCrimson);
  const headMesh = new THREE.Mesh(headGeo, mats.burnishedGilt);
  const haloMesh = new THREE.Mesh(haloGeo, mats.burnishedGilt);
  for (const m of [pedMesh, lapMesh, torsoMesh, headMesh, haloMesh]) {
    m.castShadow = false;
    m.receiveShadow = true;
    lowGroup.add(m);
  }

  lod.addLevel(highGroup, 0);
  lod.addLevel(lowGroup, 48);
  return lod;
}

function addDrapedSeatedBody(
  buckets: StatueBuckets,
  s: number,
  seatTopY: number,
  robeMat: V80StatueMaterialKey,
  trimMat: V80StatueMaterialKey,
  skinMat: V80StatueMaterialKey,
  withDiagonalStrap = true,
): void {
  const lap = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.62 * s, 0),
      new THREE.Vector2(0.64 * s, 0.14 * s),
      new THREE.Vector2(0.52 * s, 0.33 * s),
      new THREE.Vector2(0.32 * s, 0.38 * s),
      new THREE.Vector2(0.01 * s, 0.38 * s),
    ],
    28,
  ).toNonIndexed();
  lap.scale(1.16, 1, 0.8);
  lap.translate(0, seatTopY - 0.02 * s, 0.04 * s);
  pushPart(buckets, robeMat, lap);

  // Sculpted crossed lotus-position knees (`结跏趺坐`) with upturned sole hints
  for (const sx of [-1, 1] as const) {
    const knee = new THREE.SphereGeometry(0.22 * s, 14, 10).toNonIndexed();
    knee.scale(1.22, 0.72, 1.05);
    knee.translate(sx * 0.37 * s, seatTopY + 0.14 * s, 0.16 * s);
    pushPart(buckets, robeMat, knee);

    const shin = new THREE.CapsuleGeometry(0.115 * s, 0.32 * s, 6, 12).toNonIndexed();
    shin.rotateZ(Math.PI * 0.48 * sx);
    shin.rotateY(sx * -0.22);
    shin.translate(sx * 0.16 * s, seatTopY + 0.11 * s, 0.29 * s);
    pushPart(buckets, robeMat, shin);
  }

  // Soft curved cascading robe folds draping naturally over the lotus pedestal front
  for (let i = -2; i <= 2; i++) {
    const fx = i * 0.135;
    const drop = 0.26 - Math.abs(i) * 0.025;
    const fold = new THREE.TorusGeometry((0.12 - Math.abs(i) * 0.008) * s, 0.028 * s, 8, 16, Math.PI * 0.92).toNonIndexed();
    fold.rotateX(Math.PI * 0.32);
    fold.rotateZ(Math.PI + i * 0.04);
    fold.translate(fx * s, seatTopY + 0.06 * s - Math.abs(i) * 0.015 * s, (0.43 - Math.abs(i) * 0.022) * s);
    pushPart(buckets, robeMat, fold);

    const rib = new THREE.CapsuleGeometry(0.024 * s, drop * s, 5, 8).toNonIndexed();
    rib.rotateX(-0.28);
    rib.rotateZ(i * 0.05);
    rib.translate(fx * s, seatTopY + 0.01 * s, (0.44 - Math.abs(i) * 0.02) * s);
    pushPart(buckets, robeMat, rib);
  }
  // Curved gilded hem ribbon following the front apron drape
  const hem = new THREE.TorusGeometry(0.42 * s, 0.022 * s, 7, 22, Math.PI * 0.72).toNonIndexed();
  hem.rotateX(Math.PI * 0.46);
  hem.rotateZ(Math.PI * 1.14);
  hem.translate(0, seatTopY - 0.105 * s, 0.32 * s);
  pushPart(buckets, trimMat, hem);

  // Sculpted torso (smooth waist, broad dignified shoulders, exposed golden chest + draped kasaya sash)
  const torso = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01 * s, 0),
      new THREE.Vector2(0.39 * s, 0),
      new THREE.Vector2(0.34 * s, 0.18 * s),
      new THREE.Vector2(0.315 * s, 0.34 * s),
      new THREE.Vector2(0.33 * s, 0.56 * s),
      new THREE.Vector2(0.415 * s, 0.74 * s),
      new THREE.Vector2(0.34 * s, 0.86 * s),
      new THREE.Vector2(0.14 * s, 0.92 * s),
      new THREE.Vector2(0.01 * s, 0.92 * s),
    ],
    28,
  ).toNonIndexed();
  torso.scale(1.07, 1, 0.74);
  torso.translate(0, seatTopY + 0.28 * s, 0);
  pushPart(buckets, robeMat, torso);

  for (const sx of [-1, 1] as const) {
    const shoulderCap = new THREE.SphereGeometry(0.165 * s, 12, 10).toNonIndexed();
    shoulderCap.scale(1.05, 0.82, 0.92);
    shoulderCap.translate(sx * 0.335 * s, seatTopY + 0.99 * s, 0.01 * s);
    pushPart(buckets, robeMat, shoulderCap);
  }

  if (withDiagonalStrap) {
    const sash = new THREE.TorusGeometry(0.365 * s, 0.036 * s, 10, 28).toNonIndexed();
    sash.scale(1.05, 1.32, 0.68);
    sash.rotateZ(0.66);
    sash.translate(0, seatTopY + 0.72 * s, 0.048 * s);
    pushPart(buckets, trimMat, sash);

    // Subtle concentric chest drapery folds echoing Gandhara/Tang carving
    const innerSash = new THREE.TorusGeometry(0.315 * s, 0.016 * s, 7, 22, Math.PI * 1.1).toNonIndexed();
    innerSash.rotateZ(Math.PI * 0.98);
    innerSash.translate(0.02 * s, seatTopY + 0.89 * s, 0.145 * s);
    pushPart(buckets, trimMat, innerSash);

    // Smooth exposed golden chest & subtle sternum contour between kasaya folds
    const chest = new THREE.SphereGeometry(0.18 * s, 14, 10).toNonIndexed();
    chest.scale(0.92, 1.15, 0.56);
    chest.translate(0.045 * s, seatTopY + 0.925 * s, 0.175 * s);
    pushPart(buckets, skinMat, chest);
  }
}

function addSeatedArmsAndMudra(
  buckets: StatueBuckets,
  s: number,
  seatTopY: number,
  pose: "abhaya-varada" | "abhaya-dhyana" | "dhyana" | "dharmachakra" | "wisdom-fist",
  robeMat: V80StatueMaterialKey,
  skinMat: V80StatueMaterialKey,
): void {
  for (const sx of [-1, 1] as const) {
    const sh = new THREE.SphereGeometry(0.115 * s, 10, 8).toNonIndexed();
    sh.translate(sx * 0.36 * s, seatTopY + 0.98 * s, 0);
    const upper = new THREE.CylinderGeometry(0.08 * s, 0.092 * s, 0.4 * s, 10).toNonIndexed();
    upper.rotateZ(sx * 0.22);
    upper.translate(sx * 0.41 * s, seatTopY + 0.77 * s, 0.02 * s);
    const elbow = new THREE.SphereGeometry(0.092 * s, 10, 8).toNonIndexed();
    elbow.translate(sx * 0.44 * s, seatTopY + 0.58 * s, 0.04 * s);
    pushPart(buckets, robeMat, sh);
    pushPart(buckets, robeMat, upper);
    pushPart(buckets, robeMat, elbow);
  }

  if (pose === "abhaya-varada" || pose === "abhaya-dhyana") {
    const rFore = new THREE.CylinderGeometry(0.068 * s, 0.086 * s, 0.34 * s, 10).toNonIndexed();
    rFore.rotateX(0.48);
    rFore.rotateZ(0.24);
    rFore.translate(-0.39 * s, seatTopY + 0.72 * s, 0.14 * s);
    const rCuff = new THREE.CylinderGeometry(0.088 * s, 0.125 * s, 0.18 * s, 10).toNonIndexed();
    rCuff.rotateX(0.32);
    rCuff.translate(-0.41 * s, seatTopY + 0.62 * s, 0.11 * s);
    pushPart(buckets, robeMat, rFore);
    pushPart(buckets, robeMat, rCuff);
    addArticulatedHand(buckets, -0.33 * s, seatTopY + 0.92 * s, 0.24 * s, s, "abhaya", "right", skinMat);

    const lFore = new THREE.CylinderGeometry(0.066 * s, 0.084 * s, 0.36 * s, 10).toNonIndexed();
    lFore.rotateZ(-0.92);
    lFore.rotateY(-0.42);
    lFore.translate(0.28 * s, seatTopY + 0.54 * s, 0.18 * s);
    pushPart(buckets, robeMat, lFore);
    addArticulatedHand(
      buckets,
      pose === "abhaya-varada" ? 0.16 * s : 0.12 * s,
      seatTopY + 0.49 * s,
      0.28 * s,
      s,
      pose === "abhaya-varada" ? "varada" : "dhyana",
      "left",
      skinMat,
    );
  } else if (pose === "dharmachakra" || pose === "wisdom-fist") {
    for (const sx of [-1, 1] as const) {
      const fore = new THREE.CylinderGeometry(0.066 * s, 0.082 * s, 0.36 * s, 10).toNonIndexed();
      fore.rotateZ(sx * 0.68);
      fore.rotateX(0.55);
      fore.translate(sx * 0.25 * s, seatTopY + 0.68 * s, 0.18 * s);
      pushPart(buckets, robeMat, fore);
      addArticulatedHand(
        buckets,
        sx * 0.09 * s,
        seatTopY + (pose === "wisdom-fist" && sx === -1 ? 0.84 : 0.78) * s,
        0.29 * s,
        s,
        pose === "dharmachakra" ? "dharmachakra" : "anjali",
        sx < 0 ? "right" : "left",
        skinMat,
      );
    }
  } else {
    for (const sx of [-1, 1] as const) {
      const fore = new THREE.CylinderGeometry(0.066 * s, 0.084 * s, 0.36 * s, 10).toNonIndexed();
      fore.rotateZ(sx * 0.9);
      fore.rotateY(-sx * 0.38);
      fore.translate(sx * 0.26 * s, seatTopY + 0.54 * s, 0.19 * s);
      pushPart(buckets, robeMat, fore);
      addArticulatedHand(buckets, sx * 0.08 * s, seatTopY + 0.5 * s, 0.28 * s, s, "dhyana", sx < 0 ? "right" : "left", skinMat);
    }
  }
}

export function buildV80StatueLOD(options: {
  archetype: V80StatueArchetypeId;
  pos: [number, number, number];
  rotY?: number;
  scale?: number;
  mats: V80StatueMaterialPool;
  castShadow: boolean;
  disposables: THREE.BufferGeometry[];
  name?: string;
}): THREE.LOD {
  const {
    archetype,
    pos,
    rotY = 0,
    scale = 1,
    mats,
    castShadow,
    disposables,
    name = `v80-statue-${archetype}`,
  } = options;
  const s = scale;
  const buckets: StatueBuckets = {};

  if (archetype === "shakyamuni-abhaya") {
    addLayeredLotusPedestal(buckets, 0, 0, 0, s, "burnishedGilt", "antiqueBronze");
    const seatTopY = 0.34 * s;
    addDrapedSeatedBody(buckets, s, seatTopY, "kasayaCrimson", "burnishedGilt", "skinGold");
    addSeatedArmsAndMudra(buckets, s, seatTopY, "abhaya-dhyana", "kasayaCrimson", "skinGold");
    addContouredHead(buckets, 0, seatTopY + 1.38 * s, 0, s, "buddha", "skinGold", "hairDark");
    addOpenworkMandorla(buckets, 0, seatTopY + 0.96 * s, -0.38 * s, 0.98 * s, 1.15 * s, 15, "burnishedGilt", "antiqueBronze");
  } else if (archetype === "chan-sandalwood-buddha" || archetype === "meditation-courtyard-buddha") {
    const isSandal = archetype === "chan-sandalwood-buddha";
    addLayeredLotusPedestal(
      buckets,
      0,
      0,
      0,
      s,
      isSandal ? "carvedSandalwood" : "whiteJade",
      "carvedSandalwood",
    );
    const seatTopY = 0.34 * s;
    addDrapedSeatedBody(
      buckets,
      s,
      seatTopY,
      "carvedSandalwood",
      "burnishedGilt",
      isSandal ? "carvedSandalwood" : "whiteJade",
    );
    addSeatedArmsAndMudra(
      buckets,
      s,
      seatTopY,
      "dhyana",
      "carvedSandalwood",
      isSandal ? "carvedSandalwood" : "whiteJade",
    );
    addContouredHead(
      buckets,
      0,
      seatTopY + 1.36 * s,
      0,
      s,
      "buddha",
      isSandal ? "carvedSandalwood" : "whiteJade",
      "carvedSandalwood",
    );
    addOpenworkMandorla(buckets, 0, seatTopY + 0.92 * s, -0.35 * s, 0.86 * s, 0.96 * s, 9, "carvedSandalwood", "burnishedGilt");
  } else if (archetype === "bhaisajyaguru-medicine") {
    addLayeredLotusPedestal(buckets, 0, 0, 0, s, "burnishedGilt", "lapisBlue");
    const seatTopY = 0.34 * s;
    addDrapedSeatedBody(buckets, s, seatTopY, "kasayaCrimson", "burnishedGilt", "skinGold");
    addSeatedArmsAndMudra(buckets, s, seatTopY, "dhyana", "kasayaCrimson", "skinGold");
    const bowl = new THREE.SphereGeometry(0.125 * s, 14, 10).toNonIndexed();
    bowl.scale(1.15, 0.78, 1.15);
    bowl.translate(0, seatTopY + 0.62 * s, 0.28 * s);
    pushPart(buckets, "lapisBlue", bowl);
    const elixir = new THREE.SphereGeometry(0.055 * s, 10, 8).toNonIndexed();
    elixir.translate(0, seatTopY + 0.72 * s, 0.28 * s);
    pushPart(buckets, "cintamaniGlow", elixir);
    addContouredHead(buckets, 0, seatTopY + 1.36 * s, 0, s, "buddha", "skinGold", "lapisBlue");
    addOpenworkMandorla(buckets, 0, seatTopY + 0.94 * s, -0.36 * s, 0.9 * s, 1.06 * s, 13, "lapisBlue", "burnishedGilt");
  } else if (archetype === "vairocana-dharmachakra" || archetype === "pagoda-five-wisdom") {
    const isPagoda = archetype === "pagoda-five-wisdom";
    addLayeredLotusPedestal(buckets, 0, 0, 0, s, "burnishedGilt", "antiqueBronze");
    const seatTopY = 0.34 * s;
    addDrapedSeatedBody(buckets, s, seatTopY, "kasayaSaffron", "burnishedGilt", "skinGold");
    addSeatedArmsAndMudra(
      buckets,
      s,
      seatTopY,
      isPagoda ? "wisdom-fist" : "dharmachakra",
      "kasayaSaffron",
      "skinGold",
    );
    // Miniature Dharma Wheel emblem on chest for Vairocana
    const wheel = new THREE.TorusGeometry(0.08 * s, 0.012 * s, 6, 16)
      .toNonIndexed()
      .translate(0, seatTopY + 0.78 * s, 0.33 * s);
    pushPart(buckets, "burnishedGilt", wheel);
    addContouredHead(buckets, 0, seatTopY + 1.38 * s, 0, s, "five-buddha-crown", "skinGold", "hairDark", "burnishedGilt");
    addOpenworkMandorla(buckets, 0, seatTopY + 0.96 * s, -0.36 * s, 0.94 * s, 1.12 * s, 15, "burnishedGilt", "kasayaCrimson");
  } else if (archetype === "dizang-staff-pearl") {
    addLayeredLotusPedestal(buckets, 0, 0, 0, s * 0.9, "burnishedGilt", "antiqueBronze");
    const seatTopY = 0.31 * s;
    addDrapedSeatedBody(buckets, s * 0.92, seatTopY, "kasayaCrimson", "burnishedGilt", "skinGold");
    for (const sx of [-1, 1] as const) {
      const sh = new THREE.SphereGeometry(0.095 * s, 8, 6).toNonIndexed();
      sh.translate(sx * 0.29 * s, seatTopY + 0.94 * s, 0);
      pushPart(buckets, "kasayaCrimson", sh);
    }
    const rArm = new THREE.CylinderGeometry(0.062 * s, 0.074 * s, 0.42 * s, 10).toNonIndexed();
    rArm.rotateZ(-0.42);
    rArm.rotateX(0.32);
    rArm.translate(0.36 * s, seatTopY + 0.78 * s, 0.12 * s);
    pushPart(buckets, "kasayaCrimson", rArm);
    addArticulatedHand(buckets, 0.47 * s, seatTopY + 0.72 * s, 0.22 * s, s, "abhaya", "left", "skinGold");

    // Nine-ringed Khakkhara staff (九环锡杖)
    const staff = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 1.92 * s, 8).toNonIndexed();
    staff.translate(0.48 * s, seatTopY + 0.88 * s, 0.24 * s);
    const staffLoop = new THREE.TorusGeometry(0.095 * s, 0.018 * s, 8, 16).toNonIndexed();
    staffLoop.translate(0.48 * s, seatTopY + 1.88 * s, 0.24 * s);
    pushPart(buckets, "antiqueBronze", staff);
    pushPart(buckets, "burnishedGilt", staffLoop);
    for (let r = 0; r < 6; r++) {
      const ring = new THREE.TorusGeometry(0.025 * s, 0.006 * s, 5, 10)
        .toNonIndexed()
        .translate((0.42 + (r % 2) * 0.12) * s, seatTopY + (1.84 + Math.floor(r / 2) * 0.04) * s, 0.24 * s);
      pushPart(buckets, "burnishedGilt", ring);
    }

    const lArm = new THREE.CylinderGeometry(0.062 * s, 0.074 * s, 0.38 * s, 10).toNonIndexed();
    lArm.rotateZ(0.42);
    lArm.rotateX(0.45);
    lArm.translate(-0.28 * s, seatTopY + 0.76 * s, 0.14 * s);
    pushPart(buckets, "kasayaCrimson", lArm);
    addArticulatedHand(buckets, -0.24 * s, seatTopY + 0.76 * s, 0.26 * s, s, "cupped", "right", "skinGold");
    const pearl = new THREE.SphereGeometry(0.078 * s, 12, 10).toNonIndexed();
    pearl.translate(-0.24 * s, seatTopY + 0.85 * s, 0.28 * s);
    pushPart(buckets, "cintamaniGlow", pearl);

    addContouredHead(buckets, 0, seatTopY + 1.24 * s, 0, s * 0.92, "five-buddha-crown", "skinGold", "hairDark", "burnishedGilt");
    addOpenworkMandorla(buckets, 0, seatTopY + 0.88 * s, -0.34 * s, 0.86 * s, 1.02 * s, 14, "burnishedGilt", "antiqueBronze");
  } else if (archetype === "guanyin-willow-vase" || archetype === "amitabha-welcoming" || archetype === "manjusri-wisdom") {
    const isGuanyin = archetype === "guanyin-willow-vase";
    const isManjusri = archetype === "manjusri-wisdom";
    addLayeredLotusPedestal(buckets, 0, 0, 0, s * 0.86, isGuanyin ? "whiteJade" : "burnishedGilt", "antiqueBronze");
    const standY = 0.29 * s;
    const gownMat: V80StatueMaterialKey = isGuanyin ? "whiteJade" : isManjusri ? "kasayaSaffron" : "kasayaCrimson";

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
    gown.translate(0, standY, 0);
    pushPart(buckets, gownMat, gown);

    for (const sx of [-1, 1] as const) {
      const ribbon = new THREE.CylinderGeometry(0.03 * s, 0.046 * s, 1.16 * s, 8).toNonIndexed();
      ribbon.rotateZ(sx * 0.14);
      ribbon.translate(sx * 0.34 * s, standY + 0.72 * s, 0.04 * s);
      pushPart(buckets, isGuanyin ? "celadonJade" : "burnishedGilt", ribbon);

      const sh = new THREE.SphereGeometry(0.078 * s, 8, 6).toNonIndexed();
      sh.translate(sx * 0.24 * s, standY + 1.24 * s, 0);
      pushPart(buckets, gownMat, sh);
    }

    const rArm = new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.42 * s, 10).toNonIndexed();
    rArm.rotateZ(0.26);
    rArm.rotateX(0.36);
    rArm.translate(-0.24 * s, standY + 1.04 * s, 0.1 * s);
    const lArm = new THREE.CylinderGeometry(0.056 * s, 0.068 * s, 0.42 * s, 10).toNonIndexed();
    lArm.rotateZ(-0.22);
    lArm.rotateX(0.45);
    lArm.translate(0.24 * s, standY + 1.08 * s, 0.11 * s);
    pushPart(buckets, gownMat, rArm);
    pushPart(buckets, gownMat, lArm);

    if (isGuanyin) {
      addArticulatedHand(buckets, -0.21 * s, standY + 0.94 * s, 0.22 * s, s * 0.9, "cupped", "right", "skinGold");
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
      vase.translate(-0.21 * s, standY + 0.95 * s, 0.23 * s);
      pushPart(buckets, "celadonJade", vase);

      addArticulatedHand(buckets, 0.25 * s, standY + 1.13 * s, 0.23 * s, s * 0.9, "abhaya", "left", "skinGold");
      const willow = new THREE.CylinderGeometry(0.01 * s, 0.015 * s, 0.36 * s, 6).toNonIndexed();
      willow.rotateZ(-0.32);
      willow.translate(0.29 * s, standY + 1.25 * s, 0.24 * s);
      pushPart(buckets, "willowGreen", willow);
    } else if (isManjusri) {
      // Wisdom Sword in right hand + Sutra Scroll on lotus stem at left
      addArticulatedHand(buckets, -0.25 * s, standY + 1.14 * s, 0.22 * s, s * 0.9, "abhaya", "right", "skinGold");
      const sword = boxPart(0.042 * s, 0.76 * s, 0.02 * s, -0.28 * s, standY + 1.48 * s, 0.23 * s, 0, 0, -0.14);
      pushPart(buckets, "armorSteel", sword);
      const hilt = boxPart(0.14 * s, 0.035 * s, 0.035 * s, -0.25 * s, standY + 1.14 * s, 0.23 * s);
      pushPart(buckets, "burnishedGilt", hilt);

      addArticulatedHand(buckets, 0.23 * s, standY + 1.06 * s, 0.22 * s, s * 0.9, "cupped", "left", "skinGold");
      const scroll = new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.26 * s, 8).toNonIndexed();
      scroll.rotateZ(Math.PI * 0.5);
      scroll.translate(0.24 * s, standY + 1.12 * s, 0.25 * s);
      pushPart(buckets, "kasayaCrimson", scroll);
    } else {
      // Standing Amitabha: Varada guiding hand down + lotus throne in left hand
      addArticulatedHand(buckets, -0.25 * s, standY + 0.88 * s, 0.24 * s, s * 0.9, "varada", "right", "skinGold");
      addArticulatedHand(buckets, 0.21 * s, standY + 1.04 * s, 0.24 * s, s * 0.9, "cupped", "left", "skinGold");
      const miniLotus = new THREE.SphereGeometry(0.072 * s, 10, 6).toNonIndexed();
      miniLotus.scale(1.1, 0.55, 1.1);
      miniLotus.translate(0.21 * s, standY + 1.08 * s, 0.24 * s);
      pushPart(buckets, "burnishedGilt", miniLotus);
    }

    addContouredHead(
      buckets,
      0,
      standY + 1.56 * s,
      0,
      s * 0.92,
      isGuanyin ? "amitabha-crown" : isManjusri ? "five-buddha-crown" : "buddha",
      "skinGold",
      "hairDark",
      "burnishedGilt",
    );
    addOpenworkMandorla(
      buckets,
      0,
      standY + 1.12 * s,
      -0.34 * s,
      0.8 * s,
      1.18 * s,
      15,
      isGuanyin ? "celadonJade" : "burnishedGilt",
      "burnishedGilt",
    );
  } else if (archetype === "maitreya-budai") {
    // Laughing pot-bellied Maitreya seated on wide carved throne with bare belly, mala beads & cloth sack
    pushPart(buckets, "carvedSandalwood", boxPart(1.24 * s, 0.24 * s, 0.78 * s, 0, 0.12 * s, 0));
    const belly = new THREE.SphereGeometry(0.44 * s, 18, 14).toNonIndexed();
    belly.scale(1.14, 0.96, 0.94);
    belly.translate(0, 0.56 * s, 0.05 * s);
    pushPart(buckets, "skinGold", belly);

    const chestRobe = new THREE.CylinderGeometry(0.28 * s, 0.42 * s, 0.36 * s, 16).toNonIndexed();
    chestRobe.scale(1.16, 1, 0.85);
    chestRobe.translate(0, 0.88 * s, -0.04 * s);
    pushPart(buckets, "kasayaCrimson", chestRobe);

    // Cloth sack (布袋) beside right knee
    const sack = new THREE.SphereGeometry(0.22 * s, 12, 10).toNonIndexed();
    sack.scale(1.05, 0.92, 0.95);
    sack.translate(-0.52 * s, 0.38 * s, 0.14 * s);
    pushPart(buckets, "kasayaSaffron", sack);

    for (const sx of [-1, 1] as const) {
      const knee = new THREE.SphereGeometry(0.22 * s, 12, 10).toNonIndexed();
      knee.scale(1.15, 0.75, 1.1);
      knee.translate(sx * 0.38 * s, 0.36 * s, 0.18 * s);
      const arm = new THREE.CylinderGeometry(0.075 * s, 0.085 * s, 0.42 * s, 10).toNonIndexed();
      arm.rotateZ(sx * 0.35);
      arm.rotateX(0.32);
      arm.translate(sx * 0.42 * s, 0.68 * s, 0.12 * s);
      pushPart(buckets, "kasayaCrimson", knee);
      pushPart(buckets, "skinGold", arm);
    }

    // 108-bead mala necklace (individually beaded torus)
    for (let b = 0; b < 18; b++) {
      const a = (b / 18) * Math.PI * 2;
      const bead = new THREE.SphereGeometry(0.024 * s, 6, 5).toNonIndexed();
      bead.translate(Math.sin(a) * 0.22 * s, 0.74 * s - Math.cos(a) * 0.18 * s, 0.25 * s + Math.cos(a) * 0.14 * s);
      pushPart(buckets, "carvedSandalwood", bead);
    }

    addContouredHead(buckets, 0, 1.18 * s, 0.04 * s, 0.94 * s, "monk", "skinGold", "hairDark");
    addOpenworkMandorla(buckets, 0, 0.84 * s, -0.32 * s, 0.78 * s, 0.88 * s, 12, "burnishedGilt", "antiqueBronze");
  } else if (archetype === "skanda-guardian") {
    addLayeredLotusPedestal(buckets, 0, 0, 0, 0.64 * s, "burnishedGilt", "armorSteel");
    const y0 = 0.22 * s;
    const skirt = new THREE.CylinderGeometry(0.2 * s, 0.32 * s, 0.68 * s, 12).toNonIndexed();
    skirt.translate(0, y0 + 0.34 * s, 0);
    const cuirass = new THREE.CylinderGeometry(0.26 * s, 0.2 * s, 0.48 * s, 12).toNonIndexed();
    cuirass.scale(1.08, 1, 0.78);
    cuirass.translate(0, y0 + 0.88 * s, 0);
    pushPart(buckets, "kasayaCrimson", skirt);
    pushPart(buckets, "armorSteel", cuirass);

    for (const sx of [-1, 1] as const) {
      const pauldron = new THREE.SphereGeometry(0.11 * s, 10, 8).toNonIndexed();
      pauldron.scale(1.2, 0.75, 0.95);
      pauldron.translate(sx * 0.29 * s, y0 + 1.06 * s, 0);
      const arm = new THREE.CylinderGeometry(0.055 * s, 0.065 * s, 0.38 * s, 8).toNonIndexed();
      arm.rotateZ(sx * 0.48);
      arm.rotateX(0.28);
      arm.translate(sx * 0.16 * s, y0 + 0.88 * s, 0.16 * s);
      pushPart(buckets, "burnishedGilt", pauldron);
      pushPart(buckets, "armorSteel", arm);
      addArticulatedHand(buckets, sx * 0.03 * s, y0 + 0.89 * s, 0.21 * s, s * 0.85, "anjali", sx < 0 ? "right" : "left", "skinGold");
    }
    // Authentic horizontal Vajra Pestle (降魔杵) cradled across Skanda's joined forearms
    const pestleShaft = new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.72 * s, 8).toNonIndexed();
    pestleShaft.rotateZ(Math.PI * 0.5);
    pestleShaft.translate(0, y0 + 0.86 * s, 0.22 * s);
    const pestleGrip = new THREE.SphereGeometry(0.042 * s, 8, 6).toNonIndexed();
    pestleGrip.scale(1.4, 0.85, 0.85);
    pestleGrip.translate(0, y0 + 0.86 * s, 0.22 * s);
    pushPart(buckets, "burnishedGilt", pestleShaft);
    pushPart(buckets, "burnishedGilt", pestleGrip);
    for (const sx of [-1, 1] as const) {
      const tip = new THREE.ConeGeometry(0.036 * s, 0.14 * s, 6).toNonIndexed();
      tip.rotateZ(-sx * Math.PI * 0.5);
      tip.translate(sx * 0.42 * s, y0 + 0.86 * s, 0.22 * s);
      pushPart(buckets, "burnishedGilt", tip);
    }
    addContouredHead(buckets, 0, y0 + 1.28 * s, 0, 0.78 * s, "helmet", "skinGold", "hairDark", "armorSteel");
  } else if (
    archetype === "king-pipa" ||
    archetype === "king-sword" ||
    archetype === "king-dragon" ||
    archetype === "king-umbrella"
  ) {
    const lower = new THREE.CylinderGeometry(0.24 * s, 0.36 * s, 0.78 * s, 12).toNonIndexed();
    lower.translate(0, 0.39 * s, 0);
    const torso = new THREE.CylinderGeometry(0.3 * s, 0.24 * s, 0.62 * s, 12).toNonIndexed();
    torso.scale(1.08, 1, 0.78);
    torso.translate(0, 1.04 * s, 0);
    pushPart(buckets, "kasayaCrimson", lower);
    pushPart(buckets, "armorSteel", torso);

    for (const sx of [-1, 1] as const) {
      const pld = new THREE.SphereGeometry(0.125 * s, 10, 8).toNonIndexed();
      pld.translate(sx * 0.33 * s, 1.26 * s, 0);
      const arm = new THREE.CylinderGeometry(0.065 * s, 0.075 * s, 0.46 * s, 8).toNonIndexed();
      arm.rotateZ(sx * 0.28);
      arm.rotateX(0.35);
      arm.translate(sx * 0.36 * s, 1.02 * s, 0.14 * s);
      pushPart(buckets, "burnishedGilt", pld);
      pushPart(buckets, "armorSteel", arm);
    }

    if (archetype === "king-pipa") {
      const lute = new THREE.SphereGeometry(0.16 * s, 10, 8).toNonIndexed();
      lute.scale(0.9, 1.55, 0.44);
      lute.rotateZ(0.38);
      lute.translate(0.06 * s, 0.98 * s, 0.24 * s);
      const neck = new THREE.CylinderGeometry(0.025 * s, 0.03 * s, 0.44 * s, 6).toNonIndexed();
      neck.rotateZ(0.38);
      neck.translate(-0.08 * s, 1.25 * s, 0.25 * s);
      pushPart(buckets, "carvedSandalwood", lute);
      pushPart(buckets, "burnishedGilt", neck);
    } else if (archetype === "king-sword") {
      pushPart(buckets, "armorSteel", boxPart(0.055 * s, 1.18 * s, 0.025 * s, -0.32 * s, 1.16 * s, 0.22 * s));
      pushPart(buckets, "burnishedGilt", boxPart(0.18 * s, 0.045 * s, 0.05 * s, -0.32 * s, 0.85 * s, 0.22 * s));
    } else if (archetype === "king-dragon") {
      const pearl = new THREE.SphereGeometry(0.085 * s, 10, 8).toNonIndexed();
      pearl.translate(-0.26 * s, 1.08 * s, 0.26 * s);
      const dragon = new THREE.TorusGeometry(0.15 * s, 0.03 * s, 8, 16).toNonIndexed();
      dragon.translate(0.3 * s, 1.06 * s, 0.24 * s);
      pushPart(buckets, "cintamaniGlow", pearl);
      pushPart(buckets, "celadonJade", dragon);
    } else {
      const pole = new THREE.CylinderGeometry(0.024 * s, 0.024 * s, 1.52 * s, 8).toNonIndexed();
      pole.translate(0.34 * s, 0.9 * s, 0.2 * s);
      const canopy = new THREE.ConeGeometry(0.26 * s, 0.2 * s, 8).toNonIndexed();
      canopy.translate(0.34 * s, 1.66 * s, 0.2 * s);
      pushPart(buckets, "antiqueBronze", pole);
      pushPart(buckets, "burnishedGilt", canopy);
    }
    addContouredHead(buckets, 0, 1.52 * s, 0, 0.88 * s, "helmet", "skinGold", "hairDark", "armorSteel");
  } else if (archetype === "bodhidharma-patriarch") {
    // Hooded crimson cloak draped over Bodhidharma's head & bearded contemplative meditation pose
    addLayeredLotusPedestal(buckets, 0, 0, 0, s * 0.9, "carvedSandalwood", "antiqueBronze");
    const seatTopY = 0.31 * s;
    addDrapedSeatedBody(buckets, s * 0.92, seatTopY, "kasayaCrimson", "kasayaSaffron", "skinGold", false);
    addSeatedArmsAndMudra(buckets, s * 0.92, seatTopY, "dhyana", "kasayaCrimson", "skinGold");
    const hood = new THREE.SphereGeometry(0.24 * s, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68).toNonIndexed();
    hood.rotateX(-0.35);
    hood.translate(0, seatTopY + 1.24 * s, -0.02 * s);
    pushPart(buckets, "kasayaCrimson", hood);
    addContouredHead(buckets, 0, seatTopY + 1.22 * s, 0.02 * s, s * 0.9, "bearded-patriarch", "skinGold", "hairDark");
    addOpenworkMandorla(buckets, 0, seatTopY + 0.86 * s, -0.34 * s, 0.78 * s, 0.9 * s, 10, "carvedSandalwood", "antiqueBronze");
  } else if (archetype === "guangong-sangharama") {
    // Seated Sangharama / Guan Gong in crimson & steel battle armor, five-strand beard, upright Crescent Blade
    pushPart(buckets, "antiqueBronze", boxPart(1.22 * s, 0.32 * s, 0.86 * s, 0, 0.16 * s, 0));
    const robe = new THREE.CylinderGeometry(0.32 * s, 0.44 * s, 0.96 * s, 14).toNonIndexed();
    robe.scale(1.12, 1, 0.78);
    robe.translate(0, 0.8 * s, 0);
    pushPart(buckets, "kasayaCrimson", robe);
    const chestArmor = new THREE.CylinderGeometry(0.28 * s, 0.26 * s, 0.48 * s, 12).toNonIndexed();
    chestArmor.scale(1.1, 1, 0.8);
    chestArmor.translate(0, 1.04 * s, 0.03 * s);
    pushPart(buckets, "armorSteel", chestArmor);

    for (const sx of [-1, 1] as const) {
      const pld = new THREE.SphereGeometry(0.115 * s, 8, 6).toNonIndexed();
      pld.translate(sx * 0.34 * s, 1.24 * s, 0);
      const arm = new THREE.CylinderGeometry(0.065 * s, 0.075 * s, 0.42 * s, 8).toNonIndexed();
      arm.rotateZ(sx * 0.32);
      arm.rotateX(0.35);
      arm.translate(sx * 0.35 * s, 0.96 * s, 0.12 * s);
      pushPart(buckets, "burnishedGilt", pld);
      pushPart(buckets, "kasayaCrimson", arm);
    }
    // Upright Green Dragon Crescent Blade (青龙偃月刀) at right hand side
    const pole = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 1.72 * s, 8).toNonIndexed();
    pole.translate(-0.46 * s, 1.02 * s, 0.22 * s);
    const blade = boxPart(0.11 * s, 0.48 * s, 0.022 * s, -0.46 * s, 1.98 * s, 0.22 * s, 0, 0, -0.1);
    pushPart(buckets, "antiqueBronze", pole);
    pushPart(buckets, "armorSteel", blade);
    // Left hand holding Spring & Autumn Annals scroll (春秋书卷)
    const scroll = boxPart(0.18 * s, 0.22 * s, 0.05 * s, 0.28 * s, 0.96 * s, 0.26 * s, 0.2, -0.3, 0);
    pushPart(buckets, "whiteJade", scroll);

    addContouredHead(buckets, 0, 1.48 * s, 0, 0.9 * s, "bearded-general", "skinGold", "hairDark");
    addOpenworkMandorla(buckets, 0, 1.12 * s, -0.34 * s, 0.84 * s, 1.0 * s, 12, "burnishedGilt", "armorSteel");
  } else {
    // 6 genuinely distinct individualized Arhats + Ananda & Kasyapa standing disciples
    const lotus = addLayeredLotusPedestal;
    lotus(buckets, 0, 0, 0, s * 0.62, "burnishedGilt", "antiqueBronze");
    const y0 = 0.21 * s;
    const isElder = archetype === "kasyapa-staff" || archetype === "arhat-long-brow";
    const robeMat: V80StatueMaterialKey =
      archetype === "ananda-anjali" || archetype === "arhat-sutra-reader"
        ? "kasayaSaffron"
        : archetype === "arhat-tiger-tamer" || archetype === "arhat-dragon-tamer"
          ? "kasayaCrimson"
          : "antiqueBronze";
    const trimMat: V80StatueMaterialKey = "burnishedGilt";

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
    robe.translate(0, y0, 0);
    pushPart(buckets, robeMat, robe);

    const sash = new THREE.TorusGeometry(0.22 * s, 0.024 * s, 6, 16)
      .toNonIndexed()
      .rotateZ(0.55)
      .translate(0, y0 + 0.88 * s, 0.05 * s);
    pushPart(buckets, trimMat, sash);

    for (const sx of [-1, 1] as const) {
      const sh = new THREE.SphereGeometry(0.072 * s, 8, 6).toNonIndexed();
      sh.translate(sx * 0.2 * s, y0 + 0.97 * s, 0);
      pushPart(buckets, robeMat, sh);
    }

    if (archetype === "ananda-anjali") {
      for (const sx of [-1, 1] as const) {
        const fore = new THREE.CylinderGeometry(0.044 * s, 0.056 * s, 0.28 * s, 8).toNonIndexed();
        fore.rotateZ(sx * 0.95);
        fore.rotateY(-sx * 0.52);
        fore.translate(sx * 0.11 * s, y0 + 0.78 * s, 0.16 * s);
        pushPart(buckets, robeMat, fore);
        addArticulatedHand(buckets, sx * 0.01 * s, y0 + 0.85 * s, 0.24 * s, s * 0.85, "anjali", sx < 0 ? "right" : "left", "skinGold");
      }
    } else if (archetype === "kasyapa-staff" || archetype === "arhat-long-brow") {
      // Holding tall ringed monk's staff
      const staff = new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 1.56 * s, 7).toNonIndexed();
      staff.translate(-0.28 * s, y0 + 0.78 * s, 0.18 * s);
      const topRing = new THREE.TorusGeometry(0.065 * s, 0.012 * s, 6, 12)
        .toNonIndexed()
        .translate(-0.28 * s, y0 + 1.58 * s, 0.18 * s);
      pushPart(buckets, "carvedSandalwood", staff);
      pushPart(buckets, "burnishedGilt", topRing);
      addArticulatedHand(buckets, -0.26 * s, y0 + 0.76 * s, 0.19 * s, s * 0.85, "abhaya", "right", "skinGold");
      addArticulatedHand(buckets, 0.18 * s, y0 + 0.74 * s, 0.2 * s, s * 0.85, "dhyana", "left", "skinGold");
    } else if (archetype === "arhat-dragon-tamer") {
      // Arm raised with radiant pearl + small emerald dragon ring
      addArticulatedHand(buckets, -0.26 * s, y0 + 1.15 * s, 0.2 * s, s * 0.85, "abhaya", "right", "skinGold");
      const pearl = new THREE.SphereGeometry(0.06 * s, 8, 6).toNonIndexed();
      pearl.translate(-0.26 * s, y0 + 1.24 * s, 0.21 * s);
      const dragonRing = new THREE.TorusGeometry(0.11 * s, 0.022 * s, 6, 12)
        .toNonIndexed()
        .translate(0.24 * s, y0 + 0.82 * s, 0.2 * s);
      pushPart(buckets, "cintamaniGlow", pearl);
      pushPart(buckets, "celadonJade", dragonRing);
    } else if (archetype === "arhat-stupa-bearer") {
      // Holding miniature golden stupa tower on raised left palm
      addArticulatedHand(buckets, 0.22 * s, y0 + 0.88 * s, 0.22 * s, s * 0.85, "cupped", "left", "skinGold");
      const stupa = new THREE.ConeGeometry(0.085 * s, 0.28 * s, 6).toNonIndexed();
      stupa.translate(0.22 * s, y0 + 1.04 * s, 0.22 * s);
      pushPart(buckets, "burnishedGilt", stupa);
      addArticulatedHand(buckets, -0.2 * s, y0 + 0.78 * s, 0.22 * s, s * 0.85, "varada", "right", "skinGold");
    } else if (archetype === "arhat-sutra-reader") {
      const openScroll = boxPart(0.32 * s, 0.18 * s, 0.03 * s, 0, y0 + 0.84 * s, 0.25 * s, -0.35, 0, 0);
      pushPart(buckets, "whiteJade", openScroll);
      addArticulatedHand(buckets, -0.18 * s, y0 + 0.82 * s, 0.24 * s, s * 0.85, "cupped", "right", "skinGold");
      addArticulatedHand(buckets, 0.18 * s, y0 + 0.82 * s, 0.24 * s, s * 0.85, "cupped", "left", "skinGold");
    } else {
      // Tiger tamer / Alms bowl
      const bowl = new THREE.SphereGeometry(0.095 * s, 10, 6).toNonIndexed();
      bowl.scale(1.15, 0.72, 1.15);
      bowl.translate(0, y0 + 0.78 * s, 0.24 * s);
      pushPart(buckets, "antiqueBronze", bowl);
      addArticulatedHand(buckets, -0.14 * s, y0 + 0.76 * s, 0.23 * s, s * 0.85, "cupped", "right", "skinGold");
      addArticulatedHand(buckets, 0.14 * s, y0 + 0.76 * s, 0.23 * s, s * 0.85, "cupped", "left", "skinGold");
    }

    const headStyle: V80HeadDressStyle = isElder ? "bearded-patriarch" : "monk";
    addContouredHead(buckets, 0, y0 + 1.32 * s, 0, s * 0.74, headStyle, "skinGold", "hairDark");

    if (archetype === "arhat-long-brow") {
      // Sculpted trailing white eyebrows hanging down shoulders
      for (const sx of [-1, 1] as const) {
        const longBrow = new THREE.CylinderGeometry(0.012 * s, 0.008 * s, 0.34 * s, 5).toNonIndexed();
        longBrow.rotateZ(sx * 0.15);
        longBrow.translate(sx * 0.08 * s, y0 + 1.18 * s, 0.13 * s);
        pushPart(buckets, "whiteJade", longBrow);
      }
    }
  }

  const highGroup = new THREE.Group();
  highGroup.name = `${name}-high`;
  commitBucketsToGroup(buckets, highGroup, mats, castShadow, disposables, name);

  const lod = wrapStatueWithLod(highGroup, pos, s, mats, disposables, name);
  lod.rotation.y = rotY;
  return lod;
}
