import * as THREE from "three";
import type { V92MaterialLibrary } from "./v92Materials";

export interface V92IncenseRig {
  /** Camera-space viewmodel group (attach directly to PerspectiveCamera). */
  group: THREE.Group;
  /** Starts the serene 2.8s 4-stage 3-stick incense offering ritual. */
  startOffering: (onPlantInCenser: () => void) => void;
  /** True while the offering animation is currently playing. */
  isActive: () => boolean;
  /** Per-frame update (dt in seconds). Returns gentle camera reverent pitch/dip offsets. */
  update: (dt: number) => { dipY: number; pitch: number };
  /** Immediate cancel (e.g., on teleport or entering overview mode). */
  cancel: () => void;
  dispose: () => void;
}

/**
 * First-person anatomically grounded paired monastic hands holding THREE strictly parallel,
 * evenly spaced incense sticks (`上香礼敬`), with zero interpenetration, soft glowing ember tips,
 * delicate rising micro-smoke wisps, and smooth 4-stage ritual timing:
 *   0.00 - 0.22: 起香合十 (rise calmly from below view to chest level)
 *   0.22 - 0.52: 举香齐眉 (raise smoothly to brow level with gentle reverent bow)
 *   0.52 - 0.78: 躬身三敬 (three soft reverent micro-bows, sticks remain strictly parallel)
 *   0.78 - 1.00: 插香入炉 (extend calmly forward; triggers censer planting at p >= 0.80)
 */
export function createV92IncenseRig(mats: V92MaterialLibrary): V92IncenseRig {
  const group = new THREE.Group();
  group.name = "V92_FP_Incense_Rig";
  group.visible = false;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9b394,
    roughness: 0.72,
    metalness: 0.02,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x6e4f34, // calm warm ochre monastic robe sleeve
    roughness: 0.88,
    metalness: 0.0,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0xc2a273,
    roughness: 0.82,
    metalness: 0.02,
  });
  const stickBodyMat = new THREE.MeshStandardMaterial({
    color: 0x9c6d42,
    roughness: 0.78,
    metalness: 0.0,
  });
  const ashTipMat = new THREE.MeshStandardMaterial({
    color: 0xd8d3cb,
    roughness: 0.92,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff6b22,
    emissive: 0xff5a14,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xf4f0e8,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  materials.push(skinMat, sleeveMat, cuffMat, stickBodyMat, ashTipMat, emberMat, smokeMat);

  // Inner pivot translated & tilted calmly across the 4 ritual stages
  const handsPivot = new THREE.Group();
  handsPivot.name = "Incense_Hands_Pivot";
  group.add(handsPivot);

  const sleeveGeo = new THREE.CylinderGeometry(0.044, 0.056, 0.24, 10);
  const cuffGeo = new THREE.CylinderGeometry(0.046, 0.044, 0.032, 10);
  const palmGeo = new THREE.BoxGeometry(0.024, 0.088, 0.068);
  const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.034, 4, 8);
  const fingerGeo = new THREE.CapsuleGeometry(0.0085, 0.048, 4, 8);
  const stickGeo = new THREE.CylinderGeometry(0.0038, 0.0036, 0.34, 8);
  const stickBaseGeo = new THREE.CylinderGeometry(0.0028, 0.0026, 0.075, 8);
  const ashGeo = new THREE.CylinderGeometry(0.0039, 0.0039, 0.026, 8);
  const emberGeo = new THREE.SphereGeometry(0.0052, 8, 6);
  const wispGeo = new THREE.SphereGeometry(0.016, 6, 5);
  geometries.push(
    sleeveGeo, cuffGeo, palmGeo, thumbGeo, fingerGeo,
    stickGeo, stickBaseGeo, ashGeo, emberGeo, wispGeo,
  );

  // Build symmetric paired forearms, cuffed sleeves, palms & gently cupped fingers
  for (const side of [-1, 1] as const) {
    const hand = new THREE.Group();
    hand.position.set(side * 0.038, -0.02, 0.0);
    handsPivot.add(hand);

    // Palm facing inward cradling the stick stems cleanly without piercing them
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0.0, 0.0);
    palm.rotation.z = side * 0.14;
    palm.rotation.y = side * 0.08;
    hand.add(palm);

    // 4 neat gently curved fingers aligned along palm edge clasping sticks gently
    for (let fi = 0; fi < 4; fi++) {
      const f = new THREE.Mesh(fingerGeo, skinMat);
      f.position.set(
        -side * 0.009,
        0.042 + (fi === 1 || fi === 2 ? 0.006 : 0),
        -0.024 + fi * 0.016,
      );
      f.rotation.z = side * 0.18;
      f.rotation.x = 0.08;
      hand.add(f);
    }

    // Thumb resting softly on inner near edge bracing the bundle cleanly
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.013, 0.018, 0.028);
    thumb.rotation.x = -0.35;
    thumb.rotation.z = side * 0.25;
    hand.add(thumb);

    // Monastic cuff + robe sleeve extending downward & outward from palm base
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(side * 0.022, -0.056, 0.036);
    cuff.rotation.set(0.75, 0, -side * 0.36);
    hand.add(cuff);

    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(side * 0.068, -0.14, 0.118);
    sleeve.rotation.set(0.75, 0, -side * 0.36);
    hand.add(sleeve);
  }

  // THREE strictly parallel, evenly spaced incense sticks centered cleanly between palms
  const sticksGroup = new THREE.Group();
  sticksGroup.name = "Three_Parallel_Incense_Sticks";
  sticksGroup.position.set(0, 0.06, -0.004);
  handsPivot.add(sticksGroup);

  const stickSpacingM = 0.018; // cleanly separated (4.7× diameter) — ZERO clipping!
  const wisps: Array<{ mesh: THREE.Mesh; phase: number; baseX: number }> = [];
  for (let i = 0; i < 3; i++) {
    const sx = (i - 1) * stickSpacingM;
    const one = new THREE.Group();
    one.position.set(sx, 0, 0);
    // Strict parallel upright alignment (only ±0.008 rad microscopic natural spacing)
    one.rotation.z = -(i - 1) * 0.008;
    sticksGroup.add(one);

    // Lower bare bamboo root held between palms
    const root = new THREE.Mesh(stickBaseGeo, mats.cinnabarWood);
    root.position.y = -0.088;
    one.add(root);

    // Sandalwood incense body
    const body = new THREE.Mesh(stickGeo, stickBodyMat);
    body.position.y = 0.115;
    one.add(body);

    // Fine white ash tip collar
    const ash = new THREE.Mesh(ashGeo, ashTipMat);
    ash.position.y = 0.295;
    one.add(ash);

    // Glowing lit ember tip
    const ember = new THREE.Mesh(emberGeo, emberMat);
    ember.position.y = 0.312;
    one.add(ember);

    // Two gentle smoke wisps rising off each lit stick tip
    for (let wi = 0; wi < 2; wi++) {
      const w = new THREE.Mesh(wispGeo, smokeMat);
      w.position.set(sx, 0.34, 0);
      sticksGroup.add(w);
      wisps.push({ mesh: w, phase: (i * 0.33 + wi * 0.5) % 1, baseX: sx });
    }
  }

  let active = false;
  let timer = 0;
  let planted = false;
  let plantCb: (() => void) | null = null;
  let elapsed = 0;
  const DURATION = 2.8;

  const smooth = (t: number) => t * t * (3 - 2 * t);

  const startOffering = (onPlantInCenser: () => void) => {
    active = true;
    timer = 0;
    planted = false;
    plantCb = onPlantInCenser;
    group.visible = true;
    sticksGroup.visible = true;
  };

  const cancel = () => {
    active = false;
    timer = 0;
    planted = false;
    plantCb = null;
    group.visible = false;
  };

  const update = (dt: number): { dipY: number; pitch: number } => {
    elapsed += dt;
    if (!active) return { dipY: 0, pitch: 0 };

    timer += dt;
    const p = Math.min(1, timer / DURATION);

    let px = 0;
    let py = -0.34;
    let pz = -0.46;
    let rx = 0.14;
    let dipY = 0;
    let pitch = 0;

    if (p < 0.22) {
      // Stage 1: 起香合十 — calmly raise sticks from waist into chest center
      const k = smooth(p / 0.22);
      py = THREE.MathUtils.lerp(-0.48, -0.22, k);
      pz = THREE.MathUtils.lerp(-0.4, -0.48, k);
      rx = THREE.MathUtils.lerp(0.32, 0.16, k);
      dipY = -0.02 * k;
    } else if (p < 0.52) {
      // Stage 2: 举香齐眉 — lift neatly to brow level tilted forward slightly in reverence
      const k = smooth((p - 0.22) / 0.3);
      py = THREE.MathUtils.lerp(-0.22, -0.08, k);
      pz = THREE.MathUtils.lerp(-0.48, -0.44, k);
      rx = THREE.MathUtils.lerp(0.16, 0.26, k);
      dipY = -0.02 - 0.05 * Math.sin(k * Math.PI);
      pitch = -0.06 * Math.sin(k * Math.PI);
    } else if (p < 0.78) {
      // Stage 3: 躬身三敬 — calm reverent dip with parallel sticks held steadily
      const k = (p - 0.52) / 0.26;
      const bow = Math.sin(k * Math.PI);
      py = -0.08 - 0.06 * bow;
      pz = -0.44 - 0.04 * bow;
      rx = 0.26 + 0.16 * bow;
      dipY = -0.14 * bow;
      pitch = -0.16 * bow;
    } else {
      // Stage 4: 插香入炉 — smoothly extend sticks forward into the censer & retract open palms
      const k = smooth((p - 0.78) / 0.22);
      if (!planted && p >= 0.82) {
        planted = true;
        sticksGroup.visible = false;
        plantCb?.();
      }
      py = THREE.MathUtils.lerp(-0.08, -0.36, k);
      pz = THREE.MathUtils.lerp(-0.44, -0.66, Math.sin(k * Math.PI * 0.65));
      rx = THREE.MathUtils.lerp(0.26, 0.44, k);
      dipY = -0.06 * (1 - k);
      pitch = -0.08 * (1 - k);
    }

    handsPivot.position.set(px, py, pz);
    handsPivot.rotation.set(rx, 0, 0);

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

    if (p >= 1) {
      cancel();
    }
    return { dipY, pitch };
  };

  const dispose = () => {
    cancel();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    startOffering,
    isActive: () => active,
    update,
    cancel,
    dispose,
  };
}
