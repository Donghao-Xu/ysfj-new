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

  // Shared geometries for censer, table, vase, lamp, cushion, realistic incense, sculpted lotus bouquet & flame halo
  const tableTopGeo = new THREE.BoxGeometry(2.4, 0.14, 0.92);
  const tableLegGeo = new THREE.BoxGeometry(0.14, 0.88, 0.72);
  const censerBodyGeo = new THREE.CylinderGeometry(0.26, 0.21, 0.3, 12);
  const censerLegGeo = new THREE.CylinderGeometry(0.04, 0.03, 0.14, 6);
  const vaseGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.38, 10);
  const lampBaseGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10);
  const flameGeo = new THREE.ConeGeometry(0.058, 0.19, 8);
  const flameCoreGeo = new THREE.ConeGeometry(0.03, 0.12, 6);
  const flameHaloGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const wickGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5);
  const cushionGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.1, 14);
  // Realistic incense stick proportions (0.78m secondary, scaled 1.51× = 1.18m for #03 grand censer!)
  const stickGeo = new THREE.CylinderGeometry(0.014, 0.012, 0.78, 6);
  const tipGeo = new THREE.SphereGeometry(0.024, 6, 6);
  const flowerOuterGeo = new THREE.ConeGeometry(0.085, 0.13, 6);
  const flowerInnerGeo = new THREE.DodecahedronGeometry(0.072, 0);
  const lotusPadGeo = new THREE.CylinderGeometry(0.095, 0.02, 0.025, 7);
  const stemGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.44, 6);
  const smokeGeo = new THREE.SphereGeometry(0.095, 7, 6);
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
  ownMats.push(smokeMat, flameMat, flameCoreMat, flameHaloMat, wickMat);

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
    bloom.position.y = 0.44;
    const outerCount = isHero ? 8 : 6;
    for (let p = 0; p < outerCount; p++) {
      const ang = (p / outerCount) * Math.PI * 2;
      const petal = new THREE.Mesh(flowerOuterGeo, mats.lotusPink);
      petal.rotation.z = Math.PI * 0.62;
      petal.rotation.y = ang;
      petal.position.set(Math.cos(ang) * 0.055, -0.02, Math.sin(ang) * 0.055);
      petal.scale.set(0.75, 1.0, 0.35);
      bloom.add(petal);
    }
    const coreCup = new THREE.Mesh(flowerInnerGeo, mats.lotusPink);
    coreCup.position.y = 0.03;
    const seedHeart = new THREE.Mesh(tipGeo, mats.gildedBronze);
    seedHeart.position.y = 0.075;
    seedHeart.scale.setScalar(1.35);
    bloom.add(coreCup, seedHeart);
    stemGrp.add(bloom);

    // Lush fanned green lotus leaf collar halfway down the stem
    const leaf = new THREE.Mesh(lotusPadGeo, mats.lotusLeaf);
    leaf.position.set(0.055, 0.26, 0.03);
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
        // Monumental imperial carved & gilded offering table (`大型传统描金供案`) for #03 大雄宝殿
        // Dimensions: 11.80m (L) × 1.85m (D) × 1.28m (H)
        const tw = 11.8;
        const td = 1.85;
        const th = 1.28;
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

        // Thick overhanging lacquered tabletop + non-coplanar gilded perimeter molding strips (`描金包边`) + upturned scroll ends (`翘头`)
        // Zero overlapping faces: tabletop top is exact y=th, edge molding sits strictly outside/recessed below th.
        addPart(tw, 0.18, td, 0, th - 0.09, 0, mats.cinnabarWood, true);
        addPart(tw + 0.14, 0.06, 0.07, 0, th - 0.036, td * 0.5 + 0.036, mats.gildedBronze);
        addPart(tw + 0.14, 0.06, 0.07, 0, th - 0.036, -(td * 0.5 + 0.036), mats.gildedBronze);
        addPart(0.07, 0.06, td + 0.02, -tw * 0.5 - 0.036, th - 0.036, 0, mats.gildedBronze);
        addPart(0.07, 0.06, td + 0.02, tw * 0.5 + 0.036, th - 0.036, 0, mats.gildedBronze);
        addPart(0.32, 0.24, td + 0.08, -tw * 0.5 - 0.18, th + 0.03, 0, mats.gildedBronze);
        addPart(0.32, 0.24, td + 0.08, tw * 0.5 + 0.18, th + 0.03, 0, mats.gildedBronze);

        // Deep carved waist frieze (`束腰`) with non-coplanar proud relief panels on front & back faces
        const waistCoreD = td - 0.34;
        addPart(tw - 0.48, 0.26, waistCoreD, 0, th - 0.31, 0, mats.darkTimber);
        for (const px of [-4.6, -2.3, 0, 2.3, 4.6]) {
          addPart(1.85, 0.16, 0.035, px, th - 0.31, waistCoreD * 0.5 + 0.02, mats.gildedBronze);
          addPart(1.85, 0.16, 0.035, px, th - 0.31, -(waistCoreD * 0.5 + 0.02), mats.gildedBronze);
        }

        // 6 massive square legs (`六足云纹案腿`) with bronze foot-shoes + lower stretcher beams
        for (const lx of [-5.25, -2.62, 0, 2.62, 5.25]) {
          const isOuter = Math.abs(lx) > 4.0 || lx === 0;
          if (!isOuter) continue;
          for (const lz of [-0.66, 0.66]) {
            addPart(0.28, th - 0.2, 0.28, lx, (th - 0.2) * 0.5, lz, mats.darkTimber, true);
            addPart(0.34, 0.12, 0.34, lx, 0.06, lz, mats.gildedBronze);
          }
          addPart(0.22, 0.14, 1.04, lx, 0.24, 0, mats.cinnabarWood);
        }
        // Lower longitudinal stretcher (`托泥底枨`) linking all legs solidly
        addPart(10.8, 0.14, 0.18, 0, 0.24, -0.66, mats.darkTimber);
        addPart(10.8, 0.14, 0.18, 0, 0.24, 0.66, mats.darkTimber);
        // Subtle front brocade altar valance (`桌围绣幔`) spaced cleanly forward in Z
        addPart(tw - 1.1, 0.52, 0.05, 0, th - 0.68, td * 0.5 - 0.06, mats.cinnabarWood);
        addPart(tw - 1.4, 0.07, 0.055, 0, th - 0.96, td * 0.5 - 0.03, mats.gildedBronze);

        // Micro-lift (4mm) for every prop resting on tabletop so bottom faces are never coplanar with y=th
        const propY = th + 0.004;

        // Grand central bronze tripod censer (`三足双耳大香炉`, dia 1.32m, top ~2.46m above floor)
        const bigCenserBody = new THREE.CylinderGeometry(0.66, 0.52, 0.72, 16);
        const bigCenserRim = new THREE.TorusGeometry(0.66, 0.07, 8, 20);
        const bigCenserBase = new THREE.CylinderGeometry(0.74, 0.8, 0.18, 12);
        const bigCenserLeg = new THREE.CylinderGeometry(0.08, 0.06, 0.34, 8);
        const earGeo = new THREE.BoxGeometry(0.12, 0.38, 0.16);
        geometries.push(bigCenserBody, bigCenserRim, bigCenserBase, bigCenserLeg, earGeo);
        const cBase = new THREE.Mesh(bigCenserBase, mats.whiteMarble);
        cBase.position.y = propY + 0.09;
        const cBody = new THREE.Mesh(bigCenserBody, mats.bronzeBell);
        cBody.position.y = propY + 0.78;
        cBody.castShadow = true;
        const cRim = new THREE.Mesh(bigCenserRim, mats.gildedBronze);
        cRim.rotation.x = Math.PI / 2;
        cRim.position.y = th + 1.12;
        sGroup.add(cBase, cBody, cRim);
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
          const leg = new THREE.Mesh(bigCenserLeg, mats.gildedBronze);
          leg.position.set(Math.cos(ang) * 0.42, th + 0.34, Math.sin(ang) * 0.42);
          sGroup.add(leg);
        }
        for (const sx of [-0.72, 0.72]) {
          const ear = new THREE.Mesh(earGeo, mats.gildedBronze);
          ear.position.set(sx, th + 1.06, 0);
          sGroup.add(ear);
        }

        // Twin grand gilded flower vases (`大供花瓶`) at X = ±3.8m
        const bigVaseLow = new THREE.CylinderGeometry(0.28, 0.22, 0.62, 12);
        const bigVaseNeck = new THREE.CylinderGeometry(0.16, 0.24, 0.38, 12);
        const bigVaseRim = new THREE.TorusGeometry(0.19, 0.035, 8, 16);
        geometries.push(bigVaseLow, bigVaseNeck, bigVaseRim);
        for (const sx of [-3.8, 3.8]) {
          const vLow = new THREE.Mesh(bigVaseLow, mats.gildedBronze);
          vLow.position.set(sx, propY + 0.31, 0);
          const vNeck = new THREE.Mesh(bigVaseNeck, mats.gildedBronze);
          vNeck.position.set(sx, propY + 0.81, 0);
          const vRim = new THREE.Mesh(bigVaseRim, mats.gildedBronze);
          vRim.rotation.x = Math.PI / 2;
          vRim.position.set(sx, propY + 1.01, 0);
          sGroup.add(vLow, vNeck, vRim);
          // Permanent modest lotus buds in each grand vase (offered bouquets soar dramatically larger!)
          for (let b = 0; b < 3; b++) {
            const stem = buildLotusBouquetStem(1.25, false);
            stem.position.set(sx + (b - 1) * 0.12, propY + 0.96, b === 1 ? -0.05 : 0.05);
            stem.rotation.z = (b - 1) * -0.18;
            sGroup.add(stem);
          }
        }

        // Twin grand butter-oil candelabra lamps (`供灯烛台`) at X = ±2.1m with multi-layer flame & halo (default OFF)
        const bigLampFoot = new THREE.CylinderGeometry(0.22, 0.3, 0.18, 12);
        const bigLampStem = new THREE.CylinderGeometry(0.06, 0.09, 0.56, 10);
        const bigLampBowl = new THREE.CylinderGeometry(0.26, 0.12, 0.18, 12);
        geometries.push(bigLampFoot, bigLampStem, bigLampBowl);
        for (const sx of [-2.1, 2.1]) {
          const lf = new THREE.Mesh(bigLampFoot, mats.gildedBronze);
          lf.position.set(sx, propY + 0.09, 0.22);
          const ls = new THREE.Mesh(bigLampStem, mats.gildedBronze);
          ls.position.set(sx, propY + 0.44, 0.22);
          const lb = new THREE.Mesh(bigLampBowl, mats.gildedBronze);
          lb.position.set(sx, propY + 0.78, 0.22);
          const wick = new THREE.Mesh(wickGeo, wickMat);
          wick.position.set(sx, propY + 0.89, 0.22);
          wick.scale.set(1.8, 1.8, 1.8);
          const flame = buildFlameAssembly(2.15);
          flame.position.set(sx, propY + 1.07, 0.22);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(lf, ls, lb, wick, flame);
        }

        // Twin tiered offering fruit platters (`果品供盘`) at X = ±5.05m
        const platterGeo = new THREE.CylinderGeometry(0.42, 0.24, 0.14, 12);
        const fruitGeo = new THREE.SphereGeometry(0.11, 8, 6);
        geometries.push(platterGeo, fruitGeo);
        for (const sx of [-5.05, 5.05]) {
          const pl = new THREE.Mesh(platterGeo, mats.gildedBronze);
          pl.position.set(sx, propY + 0.07, 0.12);
          sGroup.add(pl);
          for (const [fx, fy, fz] of [
            [0, 0.22, 0],
            [-0.14, 0.18, 0.1],
            [0.14, 0.18, 0.1],
            [0, 0.18, -0.14],
            [0, 0.34, 0],
          ] as Array<[number, number, number]>) {
            const fr = new THREE.Mesh(fruitGeo, mats.incenseGlow);
            fr.position.set(sx + fx, th + fy, 0.12 + fz);
            sGroup.add(fr);
          }
        }

        incenseGroup.position.set(0, th + 1.15, 0);
        flowerGroup.position.set(0, th + 1.05, 0);
        sGroup.add(incenseGroup, flowerGroup);

        // Single warm altar PointLight inside #03 main hall (paired with glowing flames & dynamic visitor light)
        lampLight = new THREE.PointLight(0xffc978, state.lampsLit ? 5.2 : 0, 42, 1.15);
        lampLight.position.set(0, th + 4.8, 2.2);
        sGroup.add(lampLight);

        // Exact matching grand offering table collider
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
      } else if (spec.kind === "altar") {
        // Offering table (`供案`) for secondary halls
        const top = new THREE.Mesh(tableTopGeo, mats.cinnabarWood);
        top.position.y = 0.88;
        top.castShadow = true;
        top.receiveShadow = true;
        const legL = new THREE.Mesh(tableLegGeo, mats.darkTimber);
        legL.position.set(-0.92, 0.44, 0);
        const legR = new THREE.Mesh(tableLegGeo, mats.darkTimber);
        legR.position.set(0.92, 0.44, 0);
        sGroup.add(top, legL, legR);

        // Bronze incense censer (`香炉`) — lifted 4mm clear of tabletop top (0.88 + 0.07 = 0.95)
        const censer = new THREE.Mesh(censerBodyGeo, mats.gildedBronze);
        censer.position.y = 1.104;
        sGroup.add(censer);

        // Two brass flower vases (`供瓶`)
        for (const sx of [-0.72, 0.72]) {
          const vase = new THREE.Mesh(vaseGeo, mats.gildedBronze);
          vase.position.set(sx, 1.144, 0);
          sGroup.add(vase);
        }

        // Two butter oil lamps (`酥油灯`) — default OFF until visitor lights them
        for (const sx of [-0.42, 0.42]) {
          const base = new THREE.Mesh(lampBaseGeo, mats.gildedBronze);
          base.position.set(sx, 1.024, 0.16);
          const wick = new THREE.Mesh(wickGeo, wickMat);
          wick.position.set(sx, 1.104, 0.16);
          const flame = buildFlameAssembly(1.25);
          flame.position.set(sx, 1.224, 0.16);
          flame.visible = state.lampsLit;
          lampFlames.push(flame);
          sGroup.add(base, wick, flame);
        }

        incenseGroup.position.set(0, 1.22, 0);
        flowerGroup.position.set(0, 1.28, 0);
        sGroup.add(incenseGroup, flowerGroup);

        // Tight offering table collider so visitor doesn't clip through the altar table
        const isRot90 = Math.abs(Math.abs(spec.rotYDeg) - 90) < 1;
        const hx = isRot90 ? 0.5 : 1.22;
        const hz = isRot90 ? 1.22 : 0.5;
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
        // Grand outdoor tripod incense censer on Cloud Summit Viewing Platform
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.35, 8), mats.whiteMarble);
        base.position.y = 0.175;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.54, 0.78, 12), mats.bronzeBell);
        bowl.position.y = 0.88;
        sGroup.add(base, bowl);
        geometries.push(base.geometry, bowl.geometry);
        incenseGroup.position.set(0, 1.24, 0);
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
          baseY: (spec.hallId === "#03" ? 0.96 : 0.56),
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
    const stickScaleY = isGrand ? 1.52 : isSummit ? 1.28 : 1.0; // 1.18m grand / 1.00m summit / 0.78m halls
    const stickScaleXZ = isGrand ? 1.55 : isSummit ? 1.3 : 1.0;
    const spreadX = isGrand ? 0.095 : 0.052;
    const spreadZ = isGrand ? 0.088 : 0.048;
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
      stick.position.set(offX, 0.3 * stickScaleY, offZ);
      // Strictly neat parallel alignment with delicate symmetric outward fan (zero crossing!)
      stick.rotation.set(0, 0, -(slotInBundle - 1) * 0.018);
      stick.userData.isStick = true;
      stick.userData.bundleIdx = bundleIdx;
      const tip = new THREE.Mesh(tipGeo, mats.incenseGlow);
      tip.position.y = 0.395; // exact local top of 0.78m stickGeo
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
      const vaseOffset = isGrand ? 3.8 : 0.72;
      const stemsPerVase = isGrand ? 3 : 2;
      for (const side of [-vaseOffset, vaseOffset]) {
        for (let sIdx = 0; sIdx < stemsPerVase; sIdx++) {
          const angle = ((h.flowerGroup.children.length + sIdx) * 1.15) % (Math.PI * 2);
          // Grand #03 offerings tower prominently (2.35–2.91×); secondary halls boosted (1.48–1.72×)!
          const sc = isGrand ? 2.35 + (sIdx % 3) * 0.28 : 1.48 + (sIdx % 2) * 0.24;
          const bouquetStem = buildLotusBouquetStem(sc, isGrand);
          const radOff = isGrand ? 0.14 : 0.045;
          bouquetStem.position.set(
            side + Math.cos(angle) * radOff,
            isGrand ? -0.06 : 0.0,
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
