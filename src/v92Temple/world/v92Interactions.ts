import * as THREE from "three";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox } from "./v92WorldTypes";

export type V92InteractionKind = "altar" | "bell" | "drum" | "sutra" | "summit-censer";

export interface V92OfferingStationSpec {
  id: string;
  hallId: string;
  hallName: string;
  kind: V92InteractionKind;
  /** World-space stand position where the visitor kneels/interacts */
  standPos: [number, number, number];
  /** World-space altar/censer/bell/desk position */
  targetPos: [number, number, number];
  rotYDeg: number;
  triggerRadiusM: number;
}

export interface V92StationState {
  incenseCount: number;
  flowersCount: number;
  lampsLit: boolean;
  bowCount: number;
  bellStrikes: number;
}

export interface V92NearbyStation {
  spec: V92OfferingStationSpec;
  distanceM: number;
  state: V92StationState;
}

export interface V92InteractionSystem {
  group: THREE.Group;
  stations: V92OfferingStationSpec[];
  colliders: V92CollisionBox[];
  findNearest: (x: number, y: number, z: number) => V92NearbyStation | null;
  offerIncense: (stationId: string) => string;
  offerFlowers: (stationId: string) => string;
  lightLamp: (stationId: string) => string;
  toggleLamp: (stationId: string) => { ok: boolean; lit: boolean; message: string };
  recordBow: (stationId: string | null) => string;
  strikeBell: (skipSound?: boolean) => string;
  strikeDrum: (skipSound?: boolean) => string;
  update: (dt: number, elapsed: number) => void;
  getState: (stationId: string) => V92StationState;
  dispose: () => void;
}

interface VisualStationHandles {
  spec: V92OfferingStationSpec;
  state: V92StationState;
  incenseGroup: THREE.Group;
  flowerGroup: THREE.Group;
  lampFlames: THREE.Mesh[];
  lampLight: THREE.PointLight | null;
  smokePuffs: Array<{ mesh: THREE.Mesh; phase: number; baseX: number; baseY: number; baseZ: number }>;
}

/**
 * Plays a warm synthesized bronze temple bell harmonic chord via Web Audio API.
 * (Honest note: synthesized chime fallback; real recorded temple bell MP3 is PENDING.)
 */
function playSynthesizedBellTone() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const partials: Array<[number, number, number]> = [
      [130.81, 0.34, 5.2], // deep bronze fundamental C3
      [261.63, 0.2, 4.1],
      [311.13, 0.12, 3.3], // minor-third bronze bell shimmer
      [392.0, 0.08, 2.8],
      [523.25, 0.05, 2.1],
    ];
    for (const [freq, amp, dur] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.08);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 5800);
  } catch {
    // Audio playback blocked by browser policy
  }
}

/**
 * Plays a deep, resonant synthesized Chinese temple war-drum (`暮鼓`) thump via Web Audio API.
 */
function playSynthesizedDrumTone() {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Deep membrane body pitch drop (110 Hz -> 48 Hz)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(118, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(48, now + 0.32);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.62, now + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 2.2);

    // Low warm wooden cavity overtone
    const cavityOsc = ctx.createOscillator();
    const cavityGain = ctx.createGain();
    cavityOsc.type = "triangle";
    cavityOsc.frequency.setValueAtTime(152, now);
    cavityOsc.frequency.exponentialRampToValueAtTime(74, now + 0.16);
    cavityGain.gain.setValueAtTime(0.0001, now);
    cavityGain.gain.linearRampToValueAtTime(0.22, now + 0.008);
    cavityGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    cavityOsc.connect(cavityGain);
    cavityGain.connect(ctx.destination);
    cavityOsc.start(now);
    cavityOsc.stop(now + 0.72);

    // Brief taut calfskin mallet attack transient
    const bufLen = Math.floor(ctx.sampleRate * 0.08);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(520, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2600);
  } catch {
    // Audio playback blocked by browser policy
  }
}

export function createV92InteractionSystem(
  stations: V92OfferingStationSpec[],
  mats: V92MaterialLibrary,
  bellAssembly?: {
    bellGroup: THREE.Object3D | null;
    strikerGroup: THREE.Object3D | null;
  },
): V92InteractionSystem {
  const group = new THREE.Group();
  group.name = "V92_Interaction_Props";

  const geometries: THREE.BufferGeometry[] = [];
  const ownMats: THREE.Material[] = [];
  const colliders: V92CollisionBox[] = [];
  const handlesMap = new Map<string, VisualStationHandles>();

  // Shared geometries proportioned realistically to adult visitors & seated monks
  const tableTopGeo = new THREE.BoxGeometry(2.0, 0.11, 0.78);
  const tableLegGeo = new THREE.BoxGeometry(0.11, 0.78, 0.62);
  const censerBodyGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.22, 12);
  const censerLegGeo = new THREE.CylinderGeometry(0.032, 0.024, 0.11, 6);
  const vaseGeo = new THREE.CylinderGeometry(0.072, 0.088, 0.28, 10);
  const lampBaseGeo = new THREE.CylinderGeometry(0.068, 0.092, 0.10, 10);
  const flameGeo = new THREE.ConeGeometry(0.042, 0.14, 8);
  const flameCoreGeo = new THREE.ConeGeometry(0.022, 0.085, 6);
  const flameHaloGeo = new THREE.SphereGeometry(0.082, 8, 6);
  const wickGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.045, 5);
  const cushionGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.095, 14);
  // Realistic incense stick proportions (0.44m base length instead of oversized 0.78m!)
  const stickGeo = new THREE.CylinderGeometry(0.0095, 0.0085, 0.44, 6);
  const tipGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const flowerOuterGeo = new THREE.ConeGeometry(0.062, 0.095, 6);
  const flowerInnerGeo = new THREE.DodecahedronGeometry(0.052, 0);
  const lotusPadGeo = new THREE.CylinderGeometry(0.072, 0.018, 0.02, 7);
  const stemGeo = new THREE.CylinderGeometry(0.009, 0.010, 0.34, 6);
  const smokeGeo = new THREE.SphereGeometry(0.078, 7, 6);
  geometries.push(
    tableTopGeo,
    tableLegGeo,
    censerBodyGeo,
    censerLegGeo,
    vaseGeo,
    lampBaseGeo,
    flameGeo,
    flameCoreGeo,
    flameHaloGeo,
    wickGeo,
    cushionGeo,
    stickGeo,
    tipGeo,
    flowerOuterGeo,
    flowerInnerGeo,
    lotusPadGeo,
    stemGeo,
    smokeGeo,
  );

  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xebe6de,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9f2e });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc });
  const flameHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wickMat = new THREE.MeshBasicMaterial({ color: 0x2a1d14 });
  const sootInnerMat = new THREE.MeshStandardMaterial({
    color: 0x25201c,
    roughness: 0.94,
    metalness: 0.1,
    side: THREE.BackSide,
  });
  const ashBedMat = new THREE.MeshStandardMaterial({
    color: 0x9b968d,
    roughness: 0.96,
    metalness: 0.0,
  });
  ownMats.push(smokeMat, flameMat, flameCoreMat, flameHaloMat, wickMat, sootInnerMat, ashBedMat);

  const buildHollowRoundCenser = (
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    outerMat: THREE.Material,
    rimMat: THREE.Material,
    ashRatio = 0.56,
  ): THREE.Group => {
    const cg = new THREE.Group();
    const outerGeo = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1, true);
    const innerGeo = new THREE.CylinderGeometry(rTop * 0.87, rBot * 0.84, h * 0.9, segs, 1, true);
    const botGeo = new THREE.CircleGeometry(rBot, segs);
    const ashGeo = new THREE.CircleGeometry(rTop * 0.84, segs);
    const rimGeo = new THREE.TorusGeometry(rTop * 0.94, Math.max(0.02, rTop * 0.095), 8, Math.max(16, segs));
    geometries.push(outerGeo, innerGeo, botGeo, ashGeo, rimGeo);

    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.castShadow = true;
    const inner = new THREE.Mesh(innerGeo, sootInnerMat);
    inner.position.y = h * 0.04;
    const bot = new THREE.Mesh(botGeo, outerMat);
    bot.rotation.x = Math.PI / 2;
    bot.position.y = -h * 0.5;
    const ash = new THREE.Mesh(ashGeo, ashBedMat);
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = -h * 0.5 + h * ashRatio;
    ash.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = h * 0.5 - 0.01;
    cg.add(outer, inner, bot, ash, rim);
    return cg;
  };

  const buildFlameAssembly = (scaleFactor: number): THREE.Mesh => {
    const outer = new THREE.Mesh(flameGeo, flameMat);
    outer.scale.setScalar(scaleFactor);
    const core = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    core.position.y = -0.025;
    const halo = new THREE.Mesh(flameHaloGeo, flameHaloMat);
    halo.position.y = -0.01;
    outer.add(core, halo);
    return outer;
  };

  const buildLotusBouquetStem = (
    scaleFactor: number,
    isHero: boolean,
  ): THREE.Group => {
    const stemGrp = new THREE.Group();
    const stem = new THREE.Mesh(stemGeo, mats.lotusLeaf);
    stem.position.y = 0.22;
    stemGrp.add(stem);

    // Sculpted layered lotus blossom (outer petal ring + luminous inner lotus cup + golden heart)
    const bloom = new THREE.Group();
    bloom.position.y = 0.34;
    const outerCount = isHero ? 8 : 6;
    for (let p = 0; p < outerCount; p++) {
      const ang = (p / outerCount) * Math.PI * 2;
      const petal = new THREE.Mesh(flowerOuterGeo, mats.lotusPink);
      petal.rotation.z = Math.PI * 0.62;
      petal.rotation.y = ang;
      petal.position.set(Math.cos(ang) * 0.042, -0.016, Math.sin(ang) * 0.042);
      petal.scale.set(0.75, 1.0, 0.35);
      bloom.add(petal);
    }
    const coreCup = new THREE.Mesh(flowerInnerGeo, mats.lotusPink);
    coreCup.position.y = 0.022;
    const seedHeart = new THREE.Mesh(tipGeo, mats.gildedBronze);
    seedHeart.position.y = 0.055;
    seedHeart.scale.setScalar(1.3);
    bloom.add(coreCup, seedHeart);
    stemGrp.add(bloom);

    // Lush fanned green lotus leaf collar halfway down the stem
    const leaf = new THREE.Mesh(lotusPadGeo, mats.lotusLeaf);
    leaf.position.set(0.042, 0.20, 0.025);
    leaf.rotation.set(0.42, 0.3, -0.35);
    stemGrp.add(leaf);

    stemGrp.scale.setScalar(scaleFactor);
    return stemGrp;
  };

  let bellSwingPhase = 0;
  let bellSwingActive = false;

  for (const spec of stations) {
    const sGroup = new THREE.Group();
    sGroup.name = `INTERACT_${spec.id}`;
    const [tx, ty, tz] = spec.targetPos;
    sGroup.position.set(tx, ty, tz);
    sGroup.rotation.y = THREE.MathUtils.degToRad(spec.rotYDeg);

    const state: V92StationState = {
      incenseCount: 0,
      flowersCount: 0,
      lampsLit: false, // Interactive offering lamps default OFF; ambient nave lanterns stay warmly lit separately
      bowCount: 0,
      bellStrikes: 0,
    };
    const incenseGroup = new THREE.Group();
    const flowerGroup = new THREE.Group();
    const lampFlames: THREE.Mesh[] = [];
    const smokePuffs: VisualStationHandles["smokePuffs"] = [];
    let lampLight: THREE.PointLight | null = null;

    if (spec.kind === "altar" || spec.kind === "summit-censer") {
      if (spec.kind === "altar" && spec.hallId === "#03") {
        // Refined imperial carved & gilded offering table (`传统描金供案`) proportioned naturally for #03 大雄宝殿
        // Dimensions: 8.40m (L) × 1.38m (D) × 1.02m (H)
        const tw = 8.4;
        const td = 1.38;
        const th = 1.02;
        const addPart = (
          w: number,
          h: number,
          d: number,
          x: number,
          y: number,
          z: number,
          mat: THREE.Material,
          castShadow = false,
        ) => {
          const g = new THREE.BoxGeometry(w, h, d);
          geometries.push(g);
          const m = new THREE.Mesh(g, mat);
          m.position.set(x, y, z);
          m.castShadow = castShadow;
          m.receiveShadow = true;
          sGroup.add(m);
          return m;
        };

        // Thick overhanging lacquered tabletop + non-coplanar gilded perimeter molding strips + upturned scroll ends
        addPart(tw, 0.14, td, 0, th - 0.07, 0, mats.cinnabarWood, true);
        addPart(tw + 0.12, 0.05, 0.06, 0, th - 0.03, td * 0.5 + 0.03, mats.gildedBronze);
        addPart(tw + 0.12, 0.05, 0.06, 0, th - 0.03, -(td * 0.5 + 0.03), mats.gildedBronze);
        addPart(0.06, 0.05, td + 0.02, -tw * 0.5 - 0.03, th - 0.03, 0, mats.gildedBronze);
        addPart(0.06, 0.05, td + 0.02, tw * 0.5 + 0.03, th - 0.03, 0, mats.gildedBronze);
        addPart(0.24, 0.18, td + 0.06, -tw * 0.5 - 0.14, th + 0.02, 0, mats.gildedBronze);
        addPart(0.24, 0.18, td + 0.06, tw * 0.5 + 0.14, th + 0.02, 0, mats.gildedBronze);

        // Deep carved waist frieze (`束腰`)
        const waistCoreD = td - 0.28;
        addPart(tw - 0.42, 0.20, waistCoreD, 0, th - 0.24, 0, mats.darkTimber);
        for (const px of [-3.2, -1.6, 0, 1.6, 3.2]) {
          addPart(1.3, 0.13, 0.03, px, th - 0.24, waistCoreD * 0.5 + 0.018, mats.gildedBronze);
          addPart(1.3, 0.13, 0.03, px, th - 0.24, -(waistCoreD * 0.5 + 0.018), mats.gildedBronze);
        }

        // 6 carved square legs with bronze foot-shoes + lower stretcher beams
        for (const lx of [-3.75, 0, 3.75]) {
          for (const lz of [-0.49, 0.49]) {
            addPart(0.21, th - 0.16, 0.21, lx, (th - 0.16) * 0.5, lz, mats.darkTimber, true);
            addPart(0.26, 0.09, 0.26, lx, 0.045, lz, mats.gildedBronze);
          }
          addPart(0.16, 0.11, 0.78, lx, 0.20, 0, mats.cinnabarWood);
        }
        addPart(7.7, 0.11, 0.14, 0, 0.20, -0.49, mats.darkTimber);
        addPart(7.7, 0.11, 0.14, 0, 0.20, 0.49, mats.darkTimber);
        addPart(tw - 0.9, 0.40, 0.045, 0, th - 0.54, td * 0.5 - 0.05, mats.cinnabarWood);
        addPart(tw - 1.1, 0.055, 0.05, 0, th - 0.76, td * 0.5 - 0.025, mats.gildedBronze);

        const propY = th + 0.004;

        // Refined central hollow bronze tripod censer (0.88m dia instead of giant 1.32m!)
        const bigCenserBase = new THREE.CylinderGeometry(0.49, 0.54, 0.12, 12);
        const bigCenserLeg = new THREE.CylinderGeometry(0.055, 0.042, 0.24, 8);
        const earGeo = new THREE.BoxGeometry(0.085, 0.25, 0.11);
        geometries.push(bigCenserBase, bigCenserLeg, earGeo);
        const cBase = new THREE.Mesh(bigCenserBase, mats.whiteMarble);
        cBase.position.y = propY + 0.06;
        const cBody = buildHollowRoundCenser(0.44, 0.35, 0.46, 18, mats.bronzeBell, mats.gildedBronze, 0.58);
        cBody.position.y = propY + 0.50;
        sGroup.add(cBase, cBody);
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
          const leg = new THREE.Mesh(bigCenserLeg, mats.gildedBronze);
          leg.position.set(Math.cos(ang) * 0.28, propY + 0.22, Math.sin(ang) * 0.28);
          sGroup.add(leg);
        }
        for (const sx of [-0.48, 0.48]) {
          const ear = new THREE.Mesh(earGeo, mats.gildedBronze);
          ear.position.set(sx, propY + 0.68, 0);
          sGroup.add(ear);
        }

        // Twin refined gilded flower vases (`供花瓶`) at X = ±2.7m
        const bigVaseLow = new THREE.CylinderGeometry(0.18, 0.14, 0.40, 12);
        const bigVaseNeck = new THREE.CylinderGeometry(0.105, 0.155, 0.24, 12);
        const bigVaseRim = new THREE.TorusGeometry(0.125, 0.022, 8, 16);
        geometries.push(bigVaseLow, bigVaseNeck, bigVaseRim);
        for (const sx of [-2.7, 2.7]) {
          const vLow = new THREE.Mesh(bigVaseLow, mats.gildedBronze);
          vLow.position.set(sx, propY + 0.20, 0);
          const vNeck = new THREE.Mesh(bigVaseNeck, mats.gildedBronze);
          vNeck.position.set(sx, propY + 0.52, 0);
          const vRim = new THREE.Mesh(bigVaseRim, mats.gildedBronze);
          vRim.rotation.x = Math.PI / 2;
          vRim.position.set(sx, propY + 0.65, 0);
          sGroup.add(vLow, vNeck, vRim);
          for (let b = 0; b < 3; b++) {
            const stem = buildLotusBouquetStem(0.82, false);
            stem.position.set(sx + (b - 1) * 0.075, propY + 0.62, b === 1 ? -0.03 : 0.03);
            stem.rotation.z = (b - 1) * -0.18;
            sGroup.add(stem);
          }
        }

        // Twin refined butter-oil candelabra lamps at X = ±1.48m
        const bigLampFoot = new THREE.CylinderGeometry(0.14, 0.19, 0.12, 12);
        const bigLampStem = new THREE.CylinderGeometry(0.04, 0.058, 0.36, 10);
        const bigLampBowl = new THREE.CylinderGeometry(0.16, 0.078, 0.12, 12);
        geometries.push(bigLampFoot, bigLampStem, bigLampBowl);
        for (const sx of [-1.48, 1.48]) {
          const lf = new THREE.Mesh(bigLampFoot, mats.gildedBronze);
          lf.position.set(sx, propY + 0.06, 0.16);
          const ls = new THREE.Mesh(bigLampStem, mats.gildedBronze);
          ls.position.set(sx, propY + 0.28, 0.16);
          const lb = new THREE.Mesh(bigLampBowl, mats.gildedBronze);
          lb.position.set(sx, propY + 0.50, 0.16);
          const wick = new THREE.Mesh(wickGeo, wickMat);
          wick.position.set(sx, propY + 0.57, 0.16);
          wick.scale.set(1.25, 1.25, 1.25);
          const flame = buildFlameAssembly(1.25);
          flame.position.set(sx, propY + 0.68, 0.16);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(lf, ls, lb, wick, flame);
        }

        // Twin realistic offering fruit platters (`果品供盘`, realistic peach/orange scale!) at X = ±3.6m
        const platterGeo = new THREE.CylinderGeometry(0.26, 0.15, 0.09, 12);
        const fruitGeo = new THREE.SphereGeometry(0.058, 8, 6);
        geometries.push(platterGeo, fruitGeo);
        for (const sx of [-3.6, 3.6]) {
          const pl = new THREE.Mesh(platterGeo, mats.gildedBronze);
          pl.position.set(sx, propY + 0.045, 0.10);
          sGroup.add(pl);
          for (const [fx, fy, fz] of [
            [0, 0.135, 0],
            [-0.08, 0.115, 0.06],
            [0.08, 0.115, 0.06],
            [0, 0.115, -0.08],
            [0, 0.20, 0],
          ] as Array<[number, number, number]>) {
            const fr = new THREE.Mesh(fruitGeo, mats.incenseGlow);
            fr.position.set(sx + fx, propY + fy, 0.10 + fz);
            sGroup.add(fr);
          }
        }

        incenseGroup.position.set(0, propY + 0.56, 0);
        flowerGroup.position.set(0, propY + 0.66, 0);
        sGroup.add(incenseGroup, flowerGroup);

        // Single warm altar PointLight inside #03 main hall
        lampLight = new THREE.PointLight(0xffc978, state.lampsLit ? 5.2 : 0, 42, 1.15);
        lampLight.position.set(0, th + 4.4, 2.0);
        sGroup.add(lampLight);

        colliders.push({
          id: `COL_TABLE_${spec.id}`,
          minX: tx - tw * 0.5 - 0.05,
          maxX: tx + tw * 0.5 + 0.05,
          minZ: tz - td * 0.5 - 0.05,
          maxZ: tz + td * 0.5 + 0.05,
          minY: ty,
          maxY: ty + th + 0.05,
          kind: "altar",
        });
      } else if (spec.kind === "altar" && spec.hallId === "#04") {
        // #04 观音殿 already has its grand 5.2m saffron-gold embroidered offering table (`绣金桌围`); mount ONLY interactive flames, smoke & offerings flush on top (remove duplicate small red table)!
        for (const sx of [-1.15, 1.15]) {
          const flame = buildFlameAssembly(1.15);
          flame.position.set(sx, 1.76, 0);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(flame);
        }
        incenseGroup.position.set(0, 1.59, 0);
        flowerGroup.position.set(0, 1.18, 0.14);
        sGroup.add(incenseGroup, flowerGroup);
      } else if (spec.kind === "altar" && (spec.hallId === "#05W" || spec.hallId === "#05")) {
        // #05W 大文殊殿 & #05 地藏殿 already have bespoke carved rosewood翘头 altar tables; mount ONLY interactive flames, smoke & offerings flush on top!
        for (const sx of [-0.92, 0.92]) {
          const flame = buildFlameAssembly(1.45);
          flame.position.set(sx, 2.28, -0.16);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(flame);
        }
        incenseGroup.position.set(0, 1.56, 0.36);
        flowerGroup.position.set(0, 1.18, 0.14);
        sGroup.add(incenseGroup, flowerGroup);
      } else if (spec.id.endsWith("_BURNER")) {
        // Unified outdoor Tianwang-style hollow bronze roofed courtyard incense burner:
        // targetPos.y is 1.2m while ash bed sits at y=0.98m -> offset -0.22m so incense sticks plant right inside ash!
        incenseGroup.position.set(0, -0.22, 0);
        sGroup.add(incenseGroup);
      } else if (spec.kind === "altar") {
        // Offering table (`供案`) for secondary halls
        const top = new THREE.Mesh(tableTopGeo, mats.cinnabarWood);
        top.position.y = 0.78;
        top.castShadow = true;
        top.receiveShadow = true;
        const legL = new THREE.Mesh(tableLegGeo, mats.darkTimber);
        legL.position.set(-0.76, 0.39, 0);
        const legR = new THREE.Mesh(tableLegGeo, mats.darkTimber);
        legR.position.set(0.76, 0.39, 0);
        sGroup.add(top, legL, legR);

        // Hollow bronze incense censer (`中空敞口香炉`) — lifted 4mm clear of tabletop top
        const censer = buildHollowRoundCenser(0.18, 0.14, 0.22, 14, mats.gildedBronze, mats.gildedBronze, 0.56);
        censer.position.y = 0.945;
        sGroup.add(censer);

        // Two brass flower vases (`供瓶`)
        for (const sx of [-0.62, 0.62]) {
          const vase = new THREE.Mesh(vaseGeo, mats.gildedBronze);
          vase.position.set(sx, 0.975, 0);
          sGroup.add(vase);
        }

        // Two butter oil lamps (`酥油灯`) — default OFF until visitor lights them
        for (const sx of [-0.36, 0.36]) {
          const base = new THREE.Mesh(lampBaseGeo, mats.gildedBronze);
          base.position.set(sx, 0.885, 0.14);
          const wick = new THREE.Mesh(wickGeo, wickMat);
          wick.position.set(sx, 0.955, 0.14);
          const flame = buildFlameAssembly(0.92);
          flame.position.set(sx, 1.045, 0.14);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(base, wick, flame);
        }

        incenseGroup.position.set(0, 0.96, 0);
        flowerGroup.position.set(0, 1.08, 0);
        sGroup.add(incenseGroup, flowerGroup);

        // Tight offering table collider matching resized table
        const isRot90 = Math.abs(Math.abs(spec.rotYDeg) - 90) < 1;
        const hx = isRot90 ? 0.44 : 1.04;
        const hz = isRot90 ? 1.04 : 0.44;
        colliders.push({
          id: `COL_TABLE_${spec.id}`,
          minX: tx - hx,
          maxX: tx + hx,
          minZ: tz - hz,
          maxZ: tz + hz,
          minY: ty,
          maxY: ty + 1.25,
          kind: "altar",
        });
      } else {
        // Grand outdoor hollow tripod incense censer on Cloud Summit Viewing Platform
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.35, 8), mats.whiteMarble);
        base.position.y = 0.175;
        const bowl = buildHollowRoundCenser(0.76, 0.54, 0.78, 18, mats.bronzeBell, mats.gildedBronze, 0.56);
        bowl.position.y = 0.88;
        const legGeoS = new THREE.CylinderGeometry(0.085, 0.065, 0.28, 8);
        geometries.push(base.geometry, legGeoS);
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
          const leg = new THREE.Mesh(legGeoS, mats.bronzeBell);
          leg.position.set(Math.cos(ang) * 0.48, 0.42, Math.sin(ang) * 0.48);
          sGroup.add(leg);
        }
        sGroup.add(base, bowl);
        incenseGroup.position.set(0, 0.94, 0);
        sGroup.add(incenseGroup);
        colliders.push({
          id: `COL_CENSER_${spec.id}`,
          minX: tx - 1.05,
          maxX: tx + 1.05,
          minZ: tz - 1.05,
          maxZ: tz + 1.05,
          minY: ty,
          maxY: ty + 1.5,
          kind: "prop",
        });
      }

      // Kneeling prayer cushion (`拜垫`) directly at standPos
      const [sx, sy, sz] = spec.standPos;
      const cushion = new THREE.Mesh(cushionGeo, mats.cushionFabric);
      cushion.position.set(sx, sy + 0.05, sz);
      cushion.receiveShadow = true;
      group.add(cushion);

      // Layered translucent rising incense smoke wisps (6 plumes, taller & fuller on #03 grand censer!)
      const smokeScale = spec.hallId === "#03" ? 1.65 : spec.kind === "summit-censer" ? 1.4 : 1.0;
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(smokeGeo, smokeMat);
        p.visible = false;
        incenseGroup.add(p);
        smokePuffs.push({
          mesh: p,
          phase: i / 6,
          baseX: ((i % 3) - 1) * 0.045 * smokeScale,
          baseY: (spec.hallId === "#03" ? 0.58 : 0.42),
          baseZ: (i % 2 === 0 ? 1 : -1) * 0.03 * smokeScale,
        });
      }
    } else if (spec.kind === "sutra") {
      // Carved scripture desk inside #19 藏经阁
      const desk = new THREE.Mesh(tableTopGeo, mats.darkTimber);
      desk.position.y = 0.82;
      const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.36), mats.plasterWall);
      scroll.position.set(0, 0.92, 0);
      const legL = new THREE.Mesh(tableLegGeo, mats.darkTimber);
      legL.position.set(-0.92, 0.41, 0);
      const legR = new THREE.Mesh(tableLegGeo, mats.darkTimber);
      legR.position.set(0.92, 0.41, 0);
      geometries.push(scroll.geometry);
      sGroup.add(desk, scroll, legL, legR);
      colliders.push({
        id: `COL_SUTRA_${spec.id}`,
        minX: tx - 1.2,
        maxX: tx + 1.2,
        minZ: tz - 0.5,
        maxZ: tz + 0.5,
        minY: ty,
        maxY: ty + 1.1,
        kind: "prop",
      });
    }

    group.add(sGroup);
    handlesMap.set(spec.id, {
      spec,
      state,
      incenseGroup,
      flowerGroup,
      lampFlames,
      lampLight,
      smokePuffs,
    });
  }

  const findNearest = (x: number, y: number, z: number): V92NearbyStation | null => {
    let best: V92NearbyStation | null = null;
    for (const h of handlesMap.values()) {
      const [sx, sy, sz] = h.spec.standPos;
      if (Math.abs(y - sy) > 2.0) continue;
      const d = Math.hypot(x - sx, z - sz);
      if (d <= h.spec.triggerRadiusM && (!best || d < best.distanceM)) {
        best = { spec: h.spec, distanceM: d, state: { ...h.state } };
      }
    }
    return best;
  };

  const offerIncense = (stationId: string): string => {
    const h = handlesMap.get(stationId);
    if (!h) return "";
    h.state.incenseCount += 3;
    const isGrand = h.spec.hallId === "#03";
    const isSummit = h.spec.kind === "summit-censer";
    const stickScaleY = isGrand ? 1.22 : isSummit ? 1.18 : 0.92; // realistic ~54cm grand / ~52cm summit / ~40cm hall incense
    const stickScaleXZ = isGrand ? 1.15 : isSummit ? 1.12 : 0.95;
    const spreadX = isGrand ? 0.062 : 0.036;
    const spreadZ = isGrand ? 0.056 : 0.034;
    // Cap visible sticks at 15 (5 neat parallel bundles of 3), centered symmetrically in the censer ash bed!
    const stickTotal = Math.min(15, h.state.incenseCount);
    const existing = h.incenseGroup.children.filter((c) => c.userData.isStick).length;
    const rowOffsetsZ = [0, -spreadZ, spreadZ, -spreadZ * 1.9, spreadZ * 1.9];
    for (let i = existing; i < stickTotal; i++) {
      const bundleIdx = Math.floor(i / 3);
      const slotInBundle = i % 3; // 0 = left, 1 = center, 2 = right
      const offX = (slotInBundle - 1) * spreadX;
      const offZ = rowOffsetsZ[bundleIdx % rowOffsetsZ.length];
      const stick = new THREE.Mesh(stickGeo, mats.cinnabarWood);
      stick.scale.set(stickScaleXZ, stickScaleY, stickScaleXZ);
      stick.position.set(offX, 0.19 * stickScaleY, offZ);
      // Strictly neat parallel alignment with delicate symmetric outward fan (zero crossing!)
      stick.rotation.set(0, 0, -(slotInBundle - 1) * 0.018);
      stick.userData.isStick = true;
      stick.userData.bundleIdx = bundleIdx;
      const tip = new THREE.Mesh(tipGeo, mats.incenseGlow);
      tip.position.y = 0.225; // exact local top of 0.44m stickGeo
      stick.add(tip);
      h.incenseGroup.add(stick);
    }
    for (const s of h.smokePuffs) s.mesh.visible = true;
    return `已在${h.spec.hallName}敬香三炷（累计 ${h.state.incenseCount} 炷）`;
  };

  const offerFlowers = (stationId: string): string => {
    const h = handlesMap.get(stationId);
    if (!h) return "";
    h.state.flowersCount += 1;
    const isGrand = h.spec.hallId === "#03";
    if (h.flowerGroup.children.length < (isGrand ? 24 : 18)) {
      const vaseOffset = isGrand ? 2.7 : 0.62;
      const stemsPerVase = isGrand ? 3 : 2;
      for (const side of [-vaseOffset, vaseOffset]) {
        for (let sIdx = 0; sIdx < stemsPerVase; sIdx++) {
          const angle = ((h.flowerGroup.children.length + sIdx) * 1.15) % (Math.PI * 2);
          // Realistic lotus stems matched cleanly to the resized altar vases!
          const sc = isGrand ? 1.05 + (sIdx % 3) * 0.10 : 0.78 + (sIdx % 2) * 0.08;
          const bouquetStem = buildLotusBouquetStem(sc, isGrand);
          const radOff = isGrand ? 0.08 : 0.032;
          bouquetStem.position.set(
            side + Math.cos(angle) * radOff,
            isGrand ? -0.02 : 0.0,
            Math.sin(angle) * radOff,
          );
          bouquetStem.rotation.set(
            Math.sin(angle) * (isGrand ? 0.24 : 0.18),
            angle,
            Math.cos(angle) * (isGrand ? 0.28 : 0.2),
          );
          bouquetStem.userData.isFlowerOffer = true;
          h.flowerGroup.add(bouquetStem);
        }
      }
    }
    return `已在${h.spec.hallName}敬献莲花（累计 ${h.state.flowersCount} 束）`;
  };

  const toggleLamp = (stationId: string): { ok: boolean; lit: boolean; message: string } => {
    const h = handlesMap.get(stationId);
    if (!h) return { ok: false, lit: false, message: "" };
    const nextLit = !h.state.lampsLit;
    h.state.lampsLit = nextLit;
    for (const f of h.lampFlames) f.visible = nextLit;
    if (h.lampLight) {
      h.lampLight.intensity = nextLit ? (h.spec.hallId === "#03" ? 4.4 : 2.8) : 0;
    }
    return {
      ok: true,
      lit: nextLit,
      message: nextLit
        ? `已点亮${h.spec.hallName}长明酥油灯`
        : `已熄灭${h.spec.hallName}酥油灯`,
    };
  };

  const lightLamp = (stationId: string): string => toggleLamp(stationId).message;

  const recordBow = (stationId: string | null): string => {
    if (!stationId) return "合十礼敬，心静如莲";
    const h = handlesMap.get(stationId);
    if (!h) return "合十礼敬，心静如莲";
    h.state.bowCount += 1;
    return `已在${h.spec.hallName}至诚礼佛（累计 ${h.state.bowCount} 礼）`;
  };

  const strikeBell = (skipSound = false): string => {
    bellSwingActive = true;
    bellSwingPhase = 0;
    for (const h of handlesMap.values()) {
      if (h.spec.kind === "bell") h.state.bellStrikes += 1;
    }
    if (!skipSound) playSynthesizedBellTone();
    return "钟楼晨钟鸣响 · 闻钟声，烦恼轻";
  };

  const strikeDrum = (skipSound = false): string => {
    for (const h of handlesMap.values()) {
      if (h.spec.kind === "drum") h.state.bellStrikes += 1;
    }
    if (!skipSound) playSynthesizedDrumTone();
    return "暮鼓楼暮鼓轰鸣 · 晨钟暮鼓，警醒世人";
  };

  const update = (dt: number, elapsed: number) => {
    for (const h of handlesMap.values()) {
      if (h.state.lampsLit) {
        const baseScale = h.spec.hallId === "#03" ? 2.15 : 1.25;
        for (let i = 0; i < h.lampFlames.length; i++) {
          const f = h.lampFlames[i];
          const flickY = 0.9 + Math.sin(elapsed * 11 + i * 2.1) * 0.14;
          const flickXZ = 0.96 + Math.cos(elapsed * 9 + i * 1.7) * 0.06;
          f.scale.set(baseScale * flickXZ, baseScale * flickY, baseScale * flickXZ);
        }
        if (h.lampLight) {
          const baseInt = h.spec.hallId === "#03" ? 3.8 : 2.2;
          h.lampLight.intensity = baseInt + Math.sin(elapsed * 8.5) * 0.3;
        }
      }
      if (h.state.incenseCount > 0) {
        const isGrand = h.spec.hallId === "#03";
        for (const s of h.smokePuffs) {
          const t = (elapsed * 0.34 + s.phase) % 1;
          s.mesh.position.set(
            s.baseX + Math.sin(elapsed * 1.5 + s.phase * 6) * (isGrand ? 0.16 : 0.09) * t,
            s.baseY + t * (isGrand ? 1.85 : 1.25),
            s.baseZ + Math.cos(elapsed * 1.25 + s.phase * 5) * (isGrand ? 0.12 : 0.07) * t,
          );
          const sc = (isGrand ? 0.95 : 0.65) + t * (isGrand ? 2.8 : 2.1);
          s.mesh.scale.setScalar(sc);
        }
      }
    }

    if (bellSwingActive && bellAssembly) {
      bellSwingPhase += dt;
      const t = bellSwingPhase;
      if (bellAssembly.strikerGroup) {
        // Pull back then strike forward then settle
        bellAssembly.strikerGroup.position.z =
          t < 0.35
            ? Math.sin((t / 0.35) * Math.PI * 0.5) * 0.85
            : t < 0.55
              ? 0.85 - ((t - 0.35) / 0.2) * 1.15
              : Math.max(-0.3, -0.3 + ((t - 0.55) / 1.4) * 0.3);
      }
      if (bellAssembly.bellGroup && t > 0.5) {
        const decay = Math.exp(-(t - 0.5) * 1.4);
        bellAssembly.bellGroup.rotation.x = Math.sin((t - 0.5) * 7.5) * 0.06 * decay;
      }
      if (t > 4.0) {
        bellSwingActive = false;
        if (bellAssembly.strikerGroup) bellAssembly.strikerGroup.position.z = 0;
        if (bellAssembly.bellGroup) bellAssembly.bellGroup.rotation.x = 0;
      }
    }
  };

  return {
    group,
    stations,
    colliders,
    findNearest,
    offerIncense,
    offerFlowers,
    lightLamp,
    toggleLamp,
    recordBow,
    strikeBell,
    strikeDrum,
    update,
    getState: (id: string) =>
      handlesMap.get(id)?.state ?? {
        incenseCount: 0,
        flowersCount: 0,
        lampsLit: false,
        bowCount: 0,
        bellStrikes: 0,
      },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      ownMats.forEach((m) => m.dispose());
    },
  };
}
