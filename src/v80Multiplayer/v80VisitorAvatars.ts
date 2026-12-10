import * as THREE from "three";
import type {
  V80AvatarPreset,
  V80Posture,
  V80VisitorState,
} from "@/v80Multiplayer/v80PresenceTypes";

interface AvatarPalette {
  outerRobe: THREE.MeshStandardMaterial;
  innerTunic: THREE.MeshStandardMaterial;
  shawlTrim: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  beads: THREE.MeshStandardMaterial;
  shoes: THREE.MeshStandardMaterial;
}

interface AvatarSharedAssets {
  palettes: Record<V80AvatarPreset, AvatarPalette>;
  disposables: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
  torsoGeo: THREE.BufferGeometry;
  shawlGeo: THREE.BufferGeometry;
  beadsGeo: THREE.BufferGeometry;
  waistSashGeo: THREE.BufferGeometry;
  robeApronGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  hairCapGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  cuffGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  handGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  shinGeo: THREE.BufferGeometry;
  footGeo: THREE.BufferGeometry;
  satchelGeo: THREE.BufferGeometry;
  lowBodyGeo: THREE.BufferGeometry;
  lowHeadGeo: THREE.BufferGeometry;
  miniLampGeo: THREE.BufferGeometry;
  miniFlameGeo: THREE.BufferGeometry;
  miniIncenseGeo: THREE.BufferGeometry;
  miniLotusGeo: THREE.BufferGeometry;
  propGoldMat: THREE.MeshStandardMaterial;
  propFlameMat: THREE.MeshBasicMaterial;
  propIncenseMat: THREE.MeshStandardMaterial;
  propLotusMat: THREE.MeshStandardMaterial;
}

function createAvatarSharedAssets(): AvatarSharedAssets {
  const disposables: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const makePal = (
    robeHex: number,
    tunicHex: number,
    trimHex: number,
    skinHex = 0xdcb99b,
  ): AvatarPalette => {
    const outerRobe = new THREE.MeshStandardMaterial({
      color: robeHex,
      roughness: 0.84,
      metalness: 0.04,
    });
    const innerTunic = new THREE.MeshStandardMaterial({
      color: tunicHex,
      roughness: 0.78,
      metalness: 0.05,
    });
    const shawlTrim = new THREE.MeshStandardMaterial({
      color: trimHex,
      roughness: 0.62,
      metalness: 0.08,
    });
    const skin = new THREE.MeshStandardMaterial({
      color: skinHex,
      roughness: 0.66,
      metalness: 0.02,
    });
    const beads = new THREE.MeshStandardMaterial({
      color: 0x4b2f1d,
      roughness: 0.36,
      metalness: 0.14,
    });
    const shoes = new THREE.MeshStandardMaterial({
      color: 0x2a2420,
      roughness: 0.86,
      metalness: 0.04,
    });
    ownedMaterials.push(outerRobe, innerTunic, shawlTrim, skin, beads, shoes);
    return { outerRobe, innerTunic, shawlTrim, skin, beads, shoes };
  };

  const palettes: Record<V80AvatarPreset, AvatarPalette> = {
    "lay-robe": makePal(0x3f4c59, 0xe8dfd0, 0x8f7a56),
    "monastic-amber": makePal(0x7b4c28, 0xc78936, 0x9b6424),
    "monastic-grey": makePal(0x5b6064, 0x3f4346, 0x857c6a),
    "mountain-pilgrim": makePal(0x475948, 0xd8cdb8, 0x8c5533),
  };

  const propGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad4c,
    roughness: 0.35,
    metalness: 0.65,
  });
  const propFlameMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const propIncenseMat = new THREE.MeshStandardMaterial({
    color: 0x8d4222,
    roughness: 0.72,
  });
  const propLotusMat = new THREE.MeshStandardMaterial({
    color: 0xf4c8d4,
    roughness: 0.44,
    emissive: 0x3b1822,
    emissiveIntensity: 0.2,
  });
  ownedMaterials.push(propGoldMat, propFlameMat, propIncenseMat, propLotusMat);

  // Articulated proportions: feet at Y = 0, pelvis at Y = 0.78, shoulders at Y = 1.29, head center at Y = 1.49
  const torsoGeo = new THREE.CylinderGeometry(0.155, 0.185, 0.56, 12);
  torsoGeo.translate(0, 0.28, 0);

  const shawlGeo = new THREE.TorusGeometry(0.162, 0.036, 8, 16);
  shawlGeo.rotateX(Math.PI * 0.5);
  shawlGeo.translate(0, 0.525, 0);

  const beadsGeo = new THREE.TorusGeometry(0.122, 0.014, 6, 14);
  beadsGeo.rotateX(Math.PI * 0.42);
  beadsGeo.translate(0, 0.47, -0.045);

  const waistSashGeo = new THREE.CylinderGeometry(0.194, 0.205, 0.1, 12);
  waistSashGeo.translate(0, 0.03, 0);

  const robeApronGeo = new THREE.CylinderGeometry(0.19, 0.285, 0.46, 12, 1, true);
  robeApronGeo.translate(0, -0.21, 0);

  const headGeo = new THREE.SphereGeometry(0.124, 14, 12);
  headGeo.translate(0, 0.13, 0);

  const hairCapGeo = new THREE.SphereGeometry(0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hairCapGeo.translate(0, 0.135, 0.01);

  const upperArmGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.25, 8);
  upperArmGeo.translate(0, -0.125, 0);

  const cuffGeo = new THREE.CylinderGeometry(0.062, 0.072, 0.08, 8);
  cuffGeo.translate(0, -0.19, 0);

  const forearmGeo = new THREE.CylinderGeometry(0.038, 0.046, 0.22, 8);
  forearmGeo.translate(0, -0.11, 0);

  const handGeo = new THREE.SphereGeometry(0.038, 8, 6);
  handGeo.scale(0.75, 1.18, 0.95);
  handGeo.translate(0, -0.23, -0.01);

  const thighGeo = new THREE.CylinderGeometry(0.078, 0.064, 0.39, 9);
  thighGeo.translate(0, -0.195, 0);

  const shinGeo = new THREE.CylinderGeometry(0.058, 0.044, 0.39, 9);
  shinGeo.translate(0, -0.195, 0);

  const footGeo = new THREE.BoxGeometry(0.085, 0.055, 0.175);
  footGeo.translate(0, -0.025, -0.04);

  // Pilgrim pack worn on back (+Z since forward is -Z)
  const satchelGeo = new THREE.BoxGeometry(0.18, 0.24, 0.1);
  satchelGeo.translate(0, 0.28, 0.17);

  // Low-detail silhouette LOD (>34m)
  const lowBodyGeo = new THREE.CylinderGeometry(0.17, 0.26, 1.32, 8);
  lowBodyGeo.translate(0, 0.66, 0);
  const lowHeadGeo = new THREE.SphereGeometry(0.125, 8, 6);
  lowHeadGeo.translate(0, 1.46, 0);

  // Small ritual handheld offering props
  const miniLampGeo = new THREE.CylinderGeometry(0.052, 0.03, 0.04, 10);
  const miniFlameGeo = new THREE.ConeGeometry(0.014, 0.042, 7);
  const miniIncenseGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.19, 6);
  const miniLotusGeo = new THREE.SphereGeometry(0.042, 8, 6);
  miniLotusGeo.scale(1.0, 0.72, 1.0);

  disposables.push(
    torsoGeo,
    shawlGeo,
    beadsGeo,
    waistSashGeo,
    robeApronGeo,
    headGeo,
    hairCapGeo,
    upperArmGeo,
    cuffGeo,
    forearmGeo,
    handGeo,
    thighGeo,
    shinGeo,
    footGeo,
    satchelGeo,
    lowBodyGeo,
    lowHeadGeo,
    miniLampGeo,
    miniFlameGeo,
    miniIncenseGeo,
    miniLotusGeo,
  );

  return {
    palettes,
    disposables,
    ownedMaterials,
    torsoGeo,
    shawlGeo,
    beadsGeo,
    waistSashGeo,
    robeApronGeo,
    headGeo,
    hairCapGeo,
    upperArmGeo,
    cuffGeo,
    forearmGeo,
    handGeo,
    thighGeo,
    shinGeo,
    footGeo,
    satchelGeo,
    lowBodyGeo,
    lowHeadGeo,
    miniLampGeo,
    miniFlameGeo,
    miniIncenseGeo,
    miniLotusGeo,
    propGoldMat,
    propFlameMat,
    propIncenseMat,
    propLotusMat,
  };
}

interface ArticulatedJoints {
  highBodyPivot: THREE.Group;
  pelvisGroup: THREE.Group;
  robeApronMesh: THREE.Mesh;
  torsoGroup: THREE.Group;
  torsoVisualGroup: THREE.Group;
  headGroup: THREE.Group;
  leftUpperArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightUpperArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftThighPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  leftFootMesh: THREE.Mesh;
  rightThighPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  rightFootMesh: THREE.Mesh;
  lowBodyMesh: THREE.Mesh;
  lowHeadMesh: THREE.Mesh;
  handPropLamp: THREE.Group;
  handPropIncense: THREE.Group;
  handPropLotus: THREE.Group;
  sitBlend: number;
}

function buildArticulatedHierarchy(
  assets: AvatarSharedAssets,
  preset: V80AvatarPreset,
  castShadow: boolean,
  includeLowLod: boolean,
): { root: THREE.Object3D; lod: THREE.LOD | null; joints: ArticulatedJoints } {
  const pal = assets.palettes[preset] ?? assets.palettes["lay-robe"];
  const hiGroup = new THREE.Group();
  const highBodyPivot = new THREE.Group();
  hiGroup.add(highBodyPivot);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.78, 0);
  highBodyPivot.add(pelvisGroup);

  const waistSash = new THREE.Mesh(assets.waistSashGeo, pal.shawlTrim);
  pelvisGroup.add(waistSash);

  const robeApronMesh = new THREE.Mesh(assets.robeApronGeo, pal.outerRobe);
  robeApronMesh.castShadow = castShadow;
  robeApronMesh.receiveShadow = true;
  pelvisGroup.add(robeApronMesh);

  // Articulated legs under pelvis
  const makeLeg = (sideX: number) => {
    const thighPivot = new THREE.Group();
    thighPivot.rotation.order = "YXZ";
    thighPivot.position.set(sideX, -0.02, 0);
    const thighMesh = new THREE.Mesh(assets.thighGeo, pal.outerRobe);
    thighMesh.castShadow = castShadow;
    thighPivot.add(thighMesh);

    const shinPivot = new THREE.Group();
    shinPivot.rotation.order = "XYZ";
    shinPivot.position.set(0, -0.38, 0);
    const shinMesh = new THREE.Mesh(assets.shinGeo, pal.outerRobe);
    shinMesh.castShadow = castShadow;
    const footMesh = new THREE.Mesh(assets.footGeo, pal.shoes);
    footMesh.position.set(0, -0.38, 0);
    footMesh.castShadow = castShadow;
    shinPivot.add(shinMesh, footMesh);

    thighPivot.add(shinPivot);
    pelvisGroup.add(thighPivot);
    return { thighPivot, shinPivot, footMesh };
  };

  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);

  // Upper body attached to pelvis
  const torsoGroup = new THREE.Group();
  torsoGroup.rotation.order = "YXZ";
  torsoGroup.position.set(0, 0.04, 0);
  pelvisGroup.add(torsoGroup);

  const torsoVisualGroup = new THREE.Group();
  torsoGroup.add(torsoVisualGroup);

  const torsoMesh = new THREE.Mesh(assets.torsoGeo, pal.innerTunic);
  torsoMesh.castShadow = castShadow;
  const shawlMesh = new THREE.Mesh(assets.shawlGeo, pal.shawlTrim);
  const beadsMesh = new THREE.Mesh(assets.beadsGeo, pal.beads);
  torsoVisualGroup.add(torsoMesh, shawlMesh, beadsMesh);

  if (preset === "mountain-pilgrim") {
    const satchel = new THREE.Mesh(assets.satchelGeo, pal.shawlTrim);
    torsoVisualGroup.add(satchel);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.55, 0);
  const headMesh = new THREE.Mesh(assets.headGeo, pal.skin);
  headMesh.castShadow = castShadow;
  const hairCap = new THREE.Mesh(assets.hairCapGeo, pal.shoes);
  headGroup.add(headMesh, hairCap);
  torsoGroup.add(headGroup);

  const makeArm = (sideX: number) => {
    const upperPivot = new THREE.Group();
    upperPivot.rotation.order = "YXZ";
    upperPivot.position.set(sideX, 0.5, 0);
    const upperMesh = new THREE.Mesh(assets.upperArmGeo, pal.outerRobe);
    upperMesh.castShadow = castShadow;
    const cuffMesh = new THREE.Mesh(assets.cuffGeo, pal.innerTunic);
    upperPivot.add(upperMesh, cuffMesh);

    const forearmPivot = new THREE.Group();
    forearmPivot.rotation.order = "XYZ";
    forearmPivot.position.set(0, -0.23, 0);
    const forearmMesh = new THREE.Mesh(assets.forearmGeo, pal.outerRobe);
    forearmMesh.castShadow = castShadow;
    const handMesh = new THREE.Mesh(assets.handGeo, pal.skin);
    handMesh.castShadow = castShadow;
    forearmPivot.add(forearmMesh, handMesh);
    upperPivot.add(forearmPivot);
    torsoGroup.add(upperPivot);
    return { upperPivot, forearmPivot };
  };

  const leftArm = makeArm(-0.195);
  const rightArm = makeArm(0.195);

  // Small ritual handheld props held between palms during offering actions
  const handPropLamp = new THREE.Group();
  const lpBase = new THREE.Mesh(assets.miniLampGeo, assets.propGoldMat);
  const lpFlame = new THREE.Mesh(assets.miniFlameGeo, assets.propFlameMat);
  lpFlame.position.y = 0.032;
  handPropLamp.add(lpBase, lpFlame);
  handPropLamp.position.set(0, 0.42, -0.36);
  handPropLamp.visible = false;
  torsoGroup.add(handPropLamp);

  const handPropIncense = new THREE.Group();
  for (const ix of [-0.012, 0, 0.012]) {
    const st = new THREE.Mesh(assets.miniIncenseGeo, assets.propIncenseMat);
    st.position.set(ix, 0.06, 0);
    st.rotation.z = ix * 1.4;
    handPropIncense.add(st);
  }
  handPropIncense.position.set(0, 0.46, -0.32);
  handPropIncense.rotation.x = 0.35;
  handPropIncense.visible = false;
  torsoGroup.add(handPropIncense);

  const handPropLotus = new THREE.Group();
  const ltStem = new THREE.Mesh(assets.miniIncenseGeo, assets.propIncenseMat);
  ltStem.rotation.x = 0.4;
  const ltHead = new THREE.Mesh(assets.miniLotusGeo, assets.propLotusMat);
  ltHead.position.set(0, 0.08, -0.04);
  handPropLotus.add(ltStem, ltHead);
  handPropLotus.position.set(0, 0.42, -0.34);
  handPropLotus.visible = false;
  torsoGroup.add(handPropLotus);

  let lod: THREE.LOD | null = null;
  const lowBodyMesh = new THREE.Mesh(assets.lowBodyGeo, pal.outerRobe);
  const lowHeadMesh = new THREE.Mesh(assets.lowHeadGeo, pal.skin);

  if (includeLowLod) {
    lod = new THREE.LOD();
    const loGroup = new THREE.Group();
    loGroup.add(lowBodyMesh, lowHeadMesh);
    lod.addLevel(hiGroup, 0);
    lod.addLevel(loGroup, 34);
  }

  return {
    root: lod ?? hiGroup,
    lod,
    joints: {
      highBodyPivot,
      pelvisGroup,
      robeApronMesh,
      torsoGroup,
      torsoVisualGroup,
      headGroup,
      leftUpperArmPivot: leftArm.upperPivot,
      leftForearmPivot: leftArm.forearmPivot,
      rightUpperArmPivot: rightArm.upperPivot,
      rightForearmPivot: rightArm.forearmPivot,
      leftThighPivot: leftLeg.thighPivot,
      leftShinPivot: leftLeg.shinPivot,
      leftFootMesh: leftLeg.footMesh,
      rightThighPivot: rightLeg.thighPivot,
      rightShinPivot: rightLeg.shinPivot,
      rightFootMesh: rightLeg.footMesh,
      lowBodyMesh,
      lowHeadMesh,
      handPropLamp,
      handPropIncense,
      handPropLotus,
      sitBlend: 0,
    },
  };
}

function solveArticulatedPosture(
  j: ArticulatedJoints,
  posture: V80Posture,
  speed: number,
  dtSec: number,
  elapsedSec: number,
  phaseOffset: number,
  ritualProgress = 1.0,
): void {
  const t = elapsedSec * 5.6 + phaseOffset;
  const p = THREE.MathUtils.clamp(ritualProgress, 0, 1);
  const smoothSegment = (x: number, a: number, b: number) => {
    const u = THREE.MathUtils.clamp((x - a) / Math.max(1e-4, b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };

  // Target seated blend [0 = standing, 1 = seated cross-legged]
  let targetSit = j.sitBlend;
  if (posture === "meditate") {
    targetSit = 1;
  } else if (posture === "sitting_down") {
    targetSit = 1;
  } else if (posture === "standing_up") {
    targetSit = 0;
  } else {
    targetSit = 0;
  }

  const sitRate =
    posture === "sitting_down" || posture === "standing_up" ? 4.4 : 8.5;
  j.sitBlend = THREE.MathUtils.damp(j.sitBlend, targetSit, sitRate, dtSec);
  const s = j.sitBlend;

  // Standing / walking kinematics
  let standPelvisY = 0.78;
  let torsoPitch = 0;
  let headPitch = 0;
  let lUpperX = 0.04;
  let lUpperY = 0;
  let lUpperZ = -0.05;
  let lForeX = 0.14;
  let lForeZ = 0;
  let rUpperX = 0.04;
  let rUpperY = 0;
  let rUpperZ = 0.05;
  let rForeX = 0.14;
  let rForeZ = 0;
  let lThighX = 0;
  let lShinX = 0;
  let rThighX = 0;
  let rShinX = 0;

  j.handPropLamp.visible = posture === "lamp" && p < 0.62;
  j.handPropIncense.visible = posture === "incense" && p < 0.62;
  j.handPropLotus.visible = posture === "flowers" && p < 0.62;

  if (posture === "bow") {
    // Stage 1: join palms at chest -> Stage 2: deep waist bow -> Stage 3: hold -> Stage 4: rise smoothly
    const join = smoothSegment(p, 0, 0.22);
    const bowIn = smoothSegment(p, 0.2, 0.52);
    const riseOut = smoothSegment(p, 0.72, 1.0);
    const bowAmt = bowIn * (1 - riseOut);
    const palmAmt = join * (1 - smoothSegment(p, 0.84, 1.0));
    torsoPitch = -0.56 * bowAmt;
    headPitch = -0.22 * bowAmt;
    lUpperX = THREE.MathUtils.lerp(0.04, 0.78, palmAmt) + 0.08 * bowAmt;
    lUpperY = -0.36 * palmAmt;
    lUpperZ = THREE.MathUtils.lerp(-0.05, -0.12, palmAmt);
    lForeX = THREE.MathUtils.lerp(0.14, 1.28, palmAmt);
    lForeZ = 0.58 * palmAmt;
    rUpperX = lUpperX;
    rUpperY = 0.36 * palmAmt;
    rUpperZ = -lUpperZ;
    rForeX = lForeX;
    rForeZ = -0.58 * palmAmt;
    lThighX = 0.08 * bowAmt;
    lShinX = -0.14 * bowAmt;
    rThighX = 0.08 * bowAmt;
    rShinX = -0.14 * bowAmt;
  } else if (posture === "lamp") {
    // Stage 1: cup lotus lamp to chest -> Stage 2: extend forward to altar -> Stage 3: retract hands cleanly
    const liftIn = smoothSegment(p, 0, 0.28);
    const extend = smoothSegment(p, 0.26, 0.58) * (1 - smoothSegment(p, 0.62, 0.92));
    const settleOut = smoothSegment(p, 0.64, 1.0);
    const holdAmt = liftIn * (1 - settleOut);
    torsoPitch = -0.16 * extend - 0.04 * holdAmt;
    headPitch = -0.08 * (extend + holdAmt * 0.5);
    lUpperX = THREE.MathUtils.lerp(0.04, 0.86, holdAmt) + 0.34 * extend;
    lUpperY = -0.24 * holdAmt;
    lUpperZ = THREE.MathUtils.lerp(-0.05, -0.08, holdAmt);
    lForeX = THREE.MathUtils.lerp(0.14, 0.78, holdAmt) - 0.26 * extend;
    lForeZ = 0.38 * holdAmt;
    rUpperX = lUpperX;
    rUpperY = 0.24 * holdAmt;
    rUpperZ = -lUpperZ;
    rForeX = lForeX;
    rForeZ = -0.38 * holdAmt;
  } else if (posture === "incense") {
    // Stage 1: raise three incense sticks to brow -> Stage 2: incline forward to plant sticks -> Stage 3: retract
    const browIn = smoothSegment(p, 0, 0.3) * (1 - smoothSegment(p, 0.64, 1.0));
    const plant = smoothSegment(p, 0.28, 0.58) * (1 - smoothSegment(p, 0.6, 0.94));
    torsoPitch = -0.22 * plant - 0.06 * browIn;
    headPitch = -0.14 * browIn;
    lUpperX = THREE.MathUtils.lerp(0.04, 1.38, browIn) - 0.24 * plant;
    lUpperY = -0.28 * browIn;
    lUpperZ = THREE.MathUtils.lerp(-0.05, -0.1, browIn);
    lForeX = THREE.MathUtils.lerp(0.14, 1.12, browIn) - 0.38 * plant;
    lForeZ = 0.48 * browIn;
    rUpperX = lUpperX;
    rUpperY = 0.28 * browIn;
    rUpperZ = -lUpperZ;
    rForeX = lForeX;
    rForeZ = -0.48 * browIn;
  } else if (posture === "flowers") {
    // Stage 1: hold celadon vase/lotus with both palms -> Stage 2: place gently onto altar -> Stage 3: retract
    const cupIn = smoothSegment(p, 0, 0.3) * (1 - smoothSegment(p, 0.64, 1.0));
    const place = smoothSegment(p, 0.28, 0.6) * (1 - smoothSegment(p, 0.62, 0.94));
    torsoPitch = -0.18 * place - 0.05 * cupIn;
    headPitch = -0.1 * cupIn;
    lUpperX = THREE.MathUtils.lerp(0.04, 0.88, cupIn) + 0.28 * place;
    lUpperY = -0.25 * cupIn;
    lUpperZ = THREE.MathUtils.lerp(-0.05, -0.08, cupIn);
    lForeX = THREE.MathUtils.lerp(0.14, 0.82, cupIn) - 0.28 * place;
    lForeZ = 0.4 * cupIn;
    rUpperX = lUpperX;
    rUpperY = 0.25 * cupIn;
    rUpperZ = -lUpperZ;
    rForeX = lForeX;
    rForeZ = -0.4 * cupIn;
  } else if (s < 0.15 && (posture === "walk" || speed > 0.2)) {
    const amp = Math.min(0.48, 0.24 + speed * 0.07);
    const stride = Math.sin(t) * amp;
    standPelvisY = 0.78 + Math.abs(Math.sin(t)) * 0.025;
    lThighX = stride;
    rThighX = -stride;
    lShinX = stride < 0 ? stride * 0.65 : -0.12;
    rShinX = stride > 0 ? -stride * 0.65 : -0.12;
    lUpperX = -stride * 0.72;
    rUpperX = stride * 0.72;
    lForeX = 0.22 + Math.max(0, -stride) * 0.35;
    rForeX = 0.22 + Math.max(0, stride) * 0.35;
  } else {
    // Gentle serene breathing idle
    standPelvisY = 0.78 + Math.sin(elapsedSec * 1.4 + phaseOffset) * 0.006;
  }

  // Cross-legged seated meditation pose at s = 1
  const sitPelvisY = 0.16;
  const sitTorsoPitch = -0.02 + Math.sin(elapsedSec * 1.1 + phaseOffset) * 0.012;
  const sitHeadPitch = -0.04;
  // Thighs raised forward & splayed outward, shins folded inward cross-legged
  const sitThighX = 1.42;
  const sitThighY = 0.62;
  const sitShinX = -1.62;
  const sitShinZ = 1.08;
  // Hands resting calmly in Dhyana Mudra (禅定印) on lap
  const sitUpperX = 0.42;
  const sitUpperY = -0.26;
  const sitUpperZ = -0.14;
  const sitForeX = 0.96;
  const sitForeZ = 0.44;

  // Mid-transition knee bend bulge during sit/stand (peak at s = 0.5)
  const midSquat = Math.sin(s * Math.PI);
  const pelvisY =
    THREE.MathUtils.lerp(standPelvisY, sitPelvisY, s) - midSquat * 0.06;

  j.pelvisGroup.position.y = THREE.MathUtils.damp(
    j.pelvisGroup.position.y,
    pelvisY,
    12,
    dtSec,
  );
  // Subtle robe apron spread over knees when seated
  j.robeApronMesh.scale.set(1 + s * 0.45, 1 - s * 0.48, 1 + s * 0.52);

  j.torsoGroup.rotation.x = THREE.MathUtils.damp(
    j.torsoGroup.rotation.x,
    THREE.MathUtils.lerp(torsoPitch, sitTorsoPitch, s),
    10,
    dtSec,
  );
  j.headGroup.rotation.x = THREE.MathUtils.damp(
    j.headGroup.rotation.x,
    THREE.MathUtils.lerp(headPitch, sitHeadPitch, s),
    10,
    dtSec,
  );

  // Arms
  j.leftUpperArmPivot.rotation.x = THREE.MathUtils.damp(
    j.leftUpperArmPivot.rotation.x,
    THREE.MathUtils.lerp(lUpperX, sitUpperX, s),
    12,
    dtSec,
  );
  j.leftUpperArmPivot.rotation.y = THREE.MathUtils.damp(
    j.leftUpperArmPivot.rotation.y,
    THREE.MathUtils.lerp(lUpperY, sitUpperY, s),
    12,
    dtSec,
  );
  j.leftUpperArmPivot.rotation.z = THREE.MathUtils.damp(
    j.leftUpperArmPivot.rotation.z,
    THREE.MathUtils.lerp(lUpperZ, sitUpperZ, s),
    12,
    dtSec,
  );
  j.leftForearmPivot.rotation.x = THREE.MathUtils.damp(
    j.leftForearmPivot.rotation.x,
    THREE.MathUtils.lerp(lForeX, sitForeX, s),
    12,
    dtSec,
  );
  j.leftForearmPivot.rotation.z = THREE.MathUtils.damp(
    j.leftForearmPivot.rotation.z,
    THREE.MathUtils.lerp(lForeZ, sitForeZ, s),
    12,
    dtSec,
  );

  j.rightUpperArmPivot.rotation.x = THREE.MathUtils.damp(
    j.rightUpperArmPivot.rotation.x,
    THREE.MathUtils.lerp(rUpperX, sitUpperX, s),
    12,
    dtSec,
  );
  j.rightUpperArmPivot.rotation.y = THREE.MathUtils.damp(
    j.rightUpperArmPivot.rotation.y,
    THREE.MathUtils.lerp(rUpperY, -sitUpperY, s),
    12,
    dtSec,
  );
  j.rightUpperArmPivot.rotation.z = THREE.MathUtils.damp(
    j.rightUpperArmPivot.rotation.z,
    THREE.MathUtils.lerp(rUpperZ, -sitUpperZ, s),
    12,
    dtSec,
  );
  j.rightForearmPivot.rotation.x = THREE.MathUtils.damp(
    j.rightForearmPivot.rotation.x,
    THREE.MathUtils.lerp(rForeX, sitForeX, s),
    12,
    dtSec,
  );
  j.rightForearmPivot.rotation.z = THREE.MathUtils.damp(
    j.rightForearmPivot.rotation.z,
    THREE.MathUtils.lerp(rForeZ, -sitForeZ, s),
    12,
    dtSec,
  );

  // Legs
  j.leftThighPivot.rotation.x = THREE.MathUtils.damp(
    j.leftThighPivot.rotation.x,
    THREE.MathUtils.lerp(lThighX, sitThighX, s) + midSquat * 0.28,
    12,
    dtSec,
  );
  j.leftThighPivot.rotation.y = THREE.MathUtils.damp(
    j.leftThighPivot.rotation.y,
    s * sitThighY,
    12,
    dtSec,
  );
  j.leftShinPivot.rotation.x = THREE.MathUtils.damp(
    j.leftShinPivot.rotation.x,
    THREE.MathUtils.lerp(lShinX, sitShinX, s) - midSquat * 0.45,
    12,
    dtSec,
  );
  j.leftShinPivot.rotation.z = THREE.MathUtils.damp(
    j.leftShinPivot.rotation.z,
    s * sitShinZ,
    12,
    dtSec,
  );

  j.rightThighPivot.rotation.x = THREE.MathUtils.damp(
    j.rightThighPivot.rotation.x,
    THREE.MathUtils.lerp(rThighX, sitThighX, s) + midSquat * 0.28,
    12,
    dtSec,
  );
  j.rightThighPivot.rotation.y = THREE.MathUtils.damp(
    j.rightThighPivot.rotation.y,
    -s * sitThighY,
    12,
    dtSec,
  );
  j.rightShinPivot.rotation.x = THREE.MathUtils.damp(
    j.rightShinPivot.rotation.x,
    THREE.MathUtils.lerp(rShinX, sitShinX, s) - midSquat * 0.45,
    12,
    dtSec,
  );
  j.rightShinPivot.rotation.z = THREE.MathUtils.damp(
    j.rightShinPivot.rotation.z,
    -s * sitShinZ,
    12,
    dtSec,
  );

  j.lowBodyMesh.position.y = s > 0.5 ? -0.48 : 0;
  j.lowHeadMesh.position.y = s > 0.5 ? -0.48 : 0;
}

/**
 * 本地访客三维化身（支持第三人称全身漫游与第一人称礼佛/供奉/坐禅双臂近景展示）
 */
export class V80LocalPlayerAvatar {
  public readonly group = new THREE.Group();
  private readonly assets: AvatarSharedAssets;
  private readonly joints: ArticulatedJoints;

  constructor(castShadow: boolean, preset: V80AvatarPreset = "lay-robe") {
    this.group.name = "v80-local-player-avatar";
    this.assets = createAvatarSharedAssets();
    const built = buildArticulatedHierarchy(this.assets, preset, castShadow, false);
    this.joints = built.joints;
    this.group.add(built.root);
  }

  public update(params: {
    feetX: number;
    feetY: number;
    feetZ: number;
    yawDeg: number;
    posture: V80Posture;
    speed: number;
    cameraMode: "1p" | "3p";
    dtSec: number;
    elapsedSec: number;
    ritualProgress?: number;
  }): void {
    const is1pAction =
      params.posture === "bow" ||
      params.posture === "lamp" ||
      params.posture === "incense" ||
      params.posture === "flowers" ||
      params.posture === "sitting_down" ||
      params.posture === "meditate" ||
      params.posture === "standing_up";

    if (params.cameraMode === "1p") {
      this.group.visible = is1pAction;
      this.joints.headGroup.visible = false;
      this.joints.torsoVisualGroup.visible = false;
      this.joints.robeApronMesh.visible = false;
      // Keep legs visible in 1p only when seated so looking down shows crossed robes
      const showLegs =
        params.posture === "sitting_down" ||
        params.posture === "meditate" ||
        params.posture === "standing_up";
      this.joints.leftThighPivot.visible = showLegs;
      this.joints.rightThighPivot.visible = showLegs;
    } else {
      this.group.visible = true;
      this.joints.headGroup.visible = true;
      this.joints.torsoVisualGroup.visible = true;
      this.joints.robeApronMesh.visible = true;
      this.joints.leftThighPivot.visible = true;
      this.joints.rightThighPivot.visible = true;
    }

    this.group.position.set(params.feetX, params.feetY, params.feetZ);
    this.group.rotation.y = THREE.MathUtils.degToRad(params.yawDeg);

    solveArticulatedPosture(
      this.joints,
      params.posture,
      params.speed,
      params.dtSec,
      params.elapsedSec,
      0,
      params.ritualProgress ?? 1.0,
    );
  }

  public dispose(): void {
    this.group.clear();
    for (const g of this.assets.disposables) g.dispose();
    for (const m of this.assets.ownedMaterials) m.dispose();
  }
}

interface RemoteAvatarRig {
  id: string;
  preset: V80AvatarPreset;
  lod: THREE.LOD;
  joints: ArticulatedJoints;
  curX: number;
  curY: number;
  curZ: number;
  curYawRad: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYawRad: number;
  posture: V80Posture;
  speed: number;
  phaseOffset: number;
}

function normalizeAngleDeltaRad(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * 静默同游访客三维角色管理器（零文字名牌、零气泡、零聊天交互）：
 * - 全关节拟人禅修化身（头/躯干/大臂/前臂/手掌/大腿/小腿/鞋履）与 LOD 远近切换
 * - 平滑指数阻尼插值位移与转身角度
 * - 支持站立、行禅漫步、合十礼敬（bow）、点灯/敬香/献花（lamp/incense/flowers）、坐下/盘坐/起身全动作
 * - 同处窄路时提供轻柔的水平避让偏移以减少人物穿插
 */
export class V80VisitorAvatarManager {
  public readonly group = new THREE.Group();
  private readonly castShadow: boolean;
  private readonly assets: AvatarSharedAssets;
  private readonly rigs = new Map<string, RemoteAvatarRig>();
  private readonly rigList: RemoteAvatarRig[] = [];

  constructor(castShadow: boolean) {
    this.castShadow = castShadow;
    this.group.name = "v80-silent-visitor-avatars";
    this.assets = createAvatarSharedAssets();
  }

  private createAvatarRig(state: V80VisitorState): RemoteAvatarRig {
    const built = buildArticulatedHierarchy(
      this.assets,
      state.avatarPreset,
      this.castShadow,
      true,
    );
    const lod = built.lod!;
    lod.name = `visitor-avatar-${state.id}`;

    const yawRad = THREE.MathUtils.degToRad(state.yawDeg);
    lod.position.set(state.x, state.y, state.z);
    lod.rotation.y = yawRad;
    this.group.add(lod);

    if (state.posture === "meditate") {
      built.joints.sitBlend = 1;
    }

    return {
      id: state.id,
      preset: state.avatarPreset,
      lod,
      joints: built.joints,
      curX: state.x,
      curY: state.y,
      curZ: state.z,
      curYawRad: yawRad,
      targetX: state.x,
      targetY: state.y,
      targetZ: state.z,
      targetYawRad: yawRad,
      posture: state.posture,
      speed: state.speed,
      phaseOffset: (state.id.charCodeAt(state.id.length - 1) || 1) * 0.7,
    };
  }

  public syncVisitors(remoteVisitors: readonly V80VisitorState[]): void {
    let changed = false;
    const activeIds = new Set<string>();
    for (const v of remoteVisitors) {
      activeIds.add(v.id);
      const existing = this.rigs.get(v.id);
      if (!existing) {
        this.rigs.set(v.id, this.createAvatarRig(v));
        changed = true;
      } else {
        existing.targetX = v.x;
        existing.targetY = v.y;
        existing.targetZ = v.z;
        existing.targetYawRad = THREE.MathUtils.degToRad(v.yawDeg);
        existing.posture = v.posture;
        existing.speed = v.speed;
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(rig.lod);
        this.rigs.delete(id);
        changed = true;
      }
    }

    if (changed) {
      this.rigList.length = 0;
      for (const rig of this.rigs.values()) {
        this.rigList.push(rig);
      }
    }
  }

  public update(
    dtSec: number,
    elapsedSec: number,
    camera: THREE.Camera,
    localFeetPos: readonly [number, number, number],
  ): void {
    const rigList = this.rigList;
    if (rigList.length === 0) return;
    const alphaPos = 1 - Math.exp(-10 * dtSec);
    const alphaRot = 1 - Math.exp(-12 * dtSec);

    for (let i = 0; i < rigList.length; i++) {
      const rig = rigList[i];

      let sepX = 0;
      let sepZ = 0;
      const dxLocal = rig.targetX - localFeetPos[0];
      const dyLocal = rig.targetY - localFeetPos[1];
      const dzLocal = rig.targetZ - localFeetPos[2];
      const distLocal = Math.hypot(dxLocal, dzLocal);
      if (Math.abs(dyLocal) < 1.2 && distLocal < 0.75) {
        const push = (0.75 - distLocal) * 0.65;
        if (distLocal > 0.001) {
          sepX += (dxLocal / distLocal) * push;
          sepZ += (dzLocal / distLocal) * push;
        } else {
          sepX += 0.55;
        }
      }

      for (let j = 0; j < rigList.length; j++) {
        if (i === j) continue;
        const other = rigList[j];
        const dx = rig.targetX - other.targetX;
        const dy = rig.targetY - other.targetY;
        const dz = rig.targetZ - other.targetZ;
        const d = Math.hypot(dx, dz);
        if (Math.abs(dy) < 1.2 && d > 0.001 && d < 0.68) {
          const push = (0.68 - d) * 0.45;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }

      const goalX = rig.targetX + sepX;
      const goalZ = rig.targetZ + sepZ;
      rig.curX += (goalX - rig.curX) * alphaPos;
      rig.curY += (rig.targetY - rig.curY) * alphaPos;
      rig.curZ += (goalZ - rig.curZ) * alphaPos;
      rig.curYawRad +=
        normalizeAngleDeltaRad(rig.curYawRad, rig.targetYawRad) * alphaRot;

      rig.lod.position.set(rig.curX, rig.curY, rig.curZ);
      rig.lod.rotation.y = rig.curYawRad;

      solveArticulatedPosture(
        rig.joints,
        rig.posture,
        rig.speed,
        dtSec,
        elapsedSec,
        rig.phaseOffset,
      );
      rig.lod.update(camera);
    }
  }

  public dispose(): void {
    this.rigs.clear();
    this.group.clear();
    for (const g of this.assets.disposables) g.dispose();
    for (const m of this.assets.ownedMaterials) m.dispose();
  }
}
