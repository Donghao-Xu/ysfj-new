import * as THREE from "three";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";

export type V80OfferingAction = "lamp" | "incense" | "flowers" | "bow";

export type V80NearbyOfferingStation = {
  hallId: string;
  hallName: string;
  lampLit: boolean;
  incenseCount: number;
  flowersCount: number;
  bowCount: number;
  distance: number;
  altarPos: [number, number, number];
  standPos: [number, number, number];
};

type TransformSpec = {
  anchor: [number, number, number];
  rotYDeg: number;
};

function localToWorld(
  lx: number,
  ly: number,
  lz: number,
  t: TransformSpec,
): [number, number, number] {
  const rad = (t.rotYDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    t.anchor[0] + lx * c + lz * s,
    t.anchor[1] + ly,
    t.anchor[2] - lx * s + lz * c,
  ];
}

type LampSlotSpec = {
  pos: [number, number, number];
  hasBuiltInStand: boolean;
};

type IncenseSlotSpec = {
  pos: [number, number, number];
  hasBuiltInCenser: boolean;
};

type FlowerSlotSpec = {
  pos: [number, number, number];
  hasBuiltInVase: boolean;
};

type StationConfig = {
  hallId: string;
  hallName: string;
  playerCenter: [number, number, number];
  standPos: [number, number, number];
  triggerRadius: number;
  lamps: LampSlotSpec[];
  incense: IncenseSlotSpec;
  flowers: FlowerSlotSpec[];
  dedicatedStandTable?: {
    pos: [number, number, number];
    width: number;
    height: number;
    depth: number;
  };
};

type FlameAnimNode = {
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  halo: THREE.Mesh;
  baseY: number;
  phase: number;
};

type SmokeAnimNode = {
  mesh: THREE.Mesh;
  basePos: [number, number, number];
  phase: number;
  heightSpan: number;
  driftSign: number;
};

type StationRuntime = {
  config: StationConfig;
  lampLit: boolean;
  lampIgniteProgress: number;
  incenseCount: number;
  incenseFadeProgress: number;
  flowersCount: number;
  flowersScaleProgress: number;
  bowCount: number;
  lampVisualGroup: THREE.Group;
  incenseVisualGroup: THREE.Group;
  flowersVisualGroup: THREE.Group;
  flames: FlameAnimNode[];
  smokes: SmokeAnimNode[];
};

const STATION_CONFIGS: readonly StationConfig[] = [
  {
    hallId: "#03",
    hallName: "大雄宝殿",
    playerCenter: [0, 0.62, -20.8],
    standPos: [0, 0.62, -21.75],
    triggerRadius: 6.6,
    lamps: [
      { pos: [-1.95, 1.74, -23.15], hasBuiltInStand: true },
      { pos: [1.95, 1.74, -23.15], hasBuiltInStand: true },
    ],
    incense: { pos: [0, 1.5, -23.15], hasBuiltInCenser: false },
    flowers: [
      { pos: [-0.58, 1.5, -23.07], hasBuiltInVase: false },
      { pos: [0.58, 1.5, -23.07], hasBuiltInVase: false },
    ],
  },
  {
    hallId: "#04",
    hallName: "观音殿",
    playerCenter: [19.1, 0.44, -14.5],
    standPos: [18.55, 0.44, -14.5],
    triggerRadius: 5.8,
    lamps: [
      {
        pos: localToWorld(-0.38, 1.28, -0.52, { anchor: [19.5, 0, -14.5], rotYDeg: -90 }),
        hasBuiltInStand: false,
      },
      {
        pos: localToWorld(0.38, 1.28, -0.52, { anchor: [19.5, 0, -14.5], rotYDeg: -90 }),
        hasBuiltInStand: false,
      },
    ],
    incense: {
      pos: localToWorld(0, 1.48, -0.65, { anchor: [19.5, 0, -14.5], rotYDeg: -90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.68, 1.51, -0.65, { anchor: [19.5, 0, -14.5], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.68, 1.51, -0.65, { anchor: [19.5, 0, -14.5], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#05",
    hallName: "地藏殿",
    playerCenter: [-22.55, 0.44, -14.5],
    standPos: [-22.85, 0.44, -14.5],
    triggerRadius: 6.4,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.44 + 1.11, -1.45, { anchor: [-23.1, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.44 + 1.11, -1.45, { anchor: [-23.1, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.44 + 1.07, -1.45, { anchor: [-23.1, 0, -14.5], rotYDeg: 90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.44 + 1.08, -1.35, { anchor: [-23.1, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.44 + 1.08, -1.35, { anchor: [-23.1, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#02",
    hallName: "天王殿",
    playerCenter: [0, 0.46, 27.0],
    standPos: [0, 0.46, 26.85],
    triggerRadius: 6.0,
    dedicatedStandTable: {
      pos: [0, 0.46, 25.65],
      width: 1.48,
      height: 0.78,
      depth: 0.48,
    },
    lamps: [
      { pos: [-0.56, 1.24, 25.65], hasBuiltInStand: false },
      { pos: [0.56, 1.24, 25.65], hasBuiltInStand: false },
    ],
    incense: { pos: [0, 1.24, 25.65], hasBuiltInCenser: false },
    flowers: [
      { pos: [-0.32, 1.24, 25.69], hasBuiltInVase: false },
      { pos: [0.32, 1.24, 25.69], hasBuiltInVase: false },
    ],
  },
  {
    hallId: "#28",
    hallName: "大禅堂",
    playerCenter: [63.5, 0.62, 12.0],
    standPos: [64.75, 0.62, 12.0],
    triggerRadius: 6.8,
    lamps: [
      { pos: [66.15, 1.48, 11.24], hasBuiltInStand: false },
      { pos: [66.15, 1.48, 12.76], hasBuiltInStand: false },
    ],
    incense: { pos: [66.15, 1.68, 12.0], hasBuiltInCenser: true },
    flowers: [
      { pos: [66.02, 1.48, 11.62], hasBuiltInVase: false },
      { pos: [66.02, 1.48, 12.38], hasBuiltInVase: false },
    ],
  },
  {
    hallId: "#08",
    hallName: "药师殿",
    playerCenter: [-28.8, 0.38, 3.0],
    standPos: [-29.45, 0.38, 3.0],
    triggerRadius: 6.4,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.38 + 1.11, -1.45, { anchor: [-29.7, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.38 + 1.11, -1.45, { anchor: [-29.7, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.38 + 1.07, -1.45, { anchor: [-29.7, 0, 3.0], rotYDeg: 90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.38 + 1.08, -1.35, { anchor: [-29.7, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.38 + 1.08, -1.35, { anchor: [-29.7, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#16",
    hallName: "罗汉堂",
    playerCenter: [27.5, 0.38, 20.0],
    standPos: [28.15, 0.38, 20.0],
    triggerRadius: 6.4,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.38 + 1.11, -1.45, { anchor: [28.4, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.38 + 1.11, -1.45, { anchor: [28.4, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.38 + 1.07, -1.45, { anchor: [28.4, 0, 20.0], rotYDeg: -90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.38 + 1.08, -1.35, { anchor: [28.4, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.38 + 1.08, -1.35, { anchor: [28.4, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#20",
    hallName: "藏经阁",
    playerCenter: [0, 1.67, -45.0],
    standPos: [0, 1.67, -46.35],
    triggerRadius: 6.8,
    lamps: [
      { pos: [-0.74, 1.67 + 1.11, -48.05], hasBuiltInStand: true },
      { pos: [0.74, 1.67 + 1.11, -48.05], hasBuiltInStand: true },
    ],
    incense: { pos: [0, 1.67 + 1.07, -48.05], hasBuiltInCenser: true },
    flowers: [
      { pos: [-0.42, 1.67 + 1.08, -47.95], hasBuiltInVase: true },
      { pos: [0.42, 1.67 + 1.08, -47.95], hasBuiltInVase: true },
    ],
  },
];

function createLatheProfile(
  pts: ReadonlyArray<readonly [number, number]>,
  segments = 18,
): THREE.LatheGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(vecs, segments);
}

export class V80OfferingSystem {
  public readonly group = new THREE.Group();
  private readonly stations = new Map<string, StationRuntime>();
  private readonly cachedLampGlowEntries: Array<{
    hallId: string;
    pos: [number, number, number];
    intensity: number;
  }> = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly outerFlameMat: THREE.MeshBasicMaterial;
  private readonly innerFlameMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly oilMat: THREE.MeshStandardMaterial;
  private readonly wickMat: THREE.MeshStandardMaterial;
  private readonly stickMat: THREE.MeshStandardMaterial;
  private readonly ashMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshBasicMaterial;
  private readonly smokeMat: THREE.MeshBasicMaterial;
  private readonly celadonMat: THREE.MeshStandardMaterial;
  private readonly stemMat: THREE.MeshStandardMaterial;
  private readonly leafMat: THREE.MeshStandardMaterial;
  private readonly outerPetalMat: THREE.MeshStandardMaterial;
  private readonly innerPetalMat: THREE.MeshStandardMaterial;
  private readonly seedpodMat: THREE.MeshStandardMaterial;

  constructor(materials: V74MaterialPool, castShadow: boolean) {
    this.group.name = "v80-interactive-offerings";

    this.outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
    });
    this.innerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c9,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffa642,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.oilMat = new THREE.MeshStandardMaterial({
      color: 0xe6a132,
      roughness: 0.16,
      metalness: 0.08,
      emissive: 0x562c06,
      emissiveIntensity: 0.35,
    });
    this.wickMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a1c,
      roughness: 0.85,
      metalness: 0.08,
    });
    this.stickMat = new THREE.MeshStandardMaterial({
      color: 0x8e4222,
      roughness: 0.72,
      metalness: 0.06,
    });
    this.ashMat = new THREE.MeshStandardMaterial({
      color: 0xbdb7aa,
      roughness: 0.94,
      metalness: 0.02,
    });
    this.emberMat = new THREE.MeshBasicMaterial({
      color: 0xff6e2b,
    });
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe8eff2,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.celadonMat = new THREE.MeshStandardMaterial({
      color: 0x6f9688,
      roughness: 0.26,
      metalness: 0.14,
    });
    this.stemMat = new THREE.MeshStandardMaterial({
      color: 0x386636,
      roughness: 0.68,
      metalness: 0.04,
    });
    this.leafMat = new THREE.MeshStandardMaterial({
      color: 0x3f743b,
      roughness: 0.56,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    this.outerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xf4c2ce,
      roughness: 0.42,
      metalness: 0.04,
      emissive: 0x3f1b24,
      emissiveIntensity: 0.18,
    });
    this.innerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xfbe0e7,
      roughness: 0.38,
      metalness: 0.04,
      emissive: 0x451f28,
      emissiveIntensity: 0.22,
    });
    this.seedpodMat = new THREE.MeshStandardMaterial({
      color: 0xe0b95a,
      roughness: 0.48,
      metalness: 0.14,
    });

    this.disposables.push(
      this.outerFlameMat,
      this.innerFlameMat,
      this.haloMat,
      this.oilMat,
      this.wickMat,
      this.stickMat,
      this.ashMat,
      this.emberMat,
      this.smokeMat,
      this.celadonMat,
      this.stemMat,
      this.leafMat,
      this.outerPetalMat,
      this.innerPetalMat,
      this.seedpodMat,
    );

    // High-craft shared geometries across all 8 halls
    const lampPedestalGeo = createLatheProfile(
      [
        [0.0, 0.0],
        [0.088, 0.0],
        [0.084, 0.016],
        [0.052, 0.032],
        [0.028, 0.054],
        [0.034, 0.072],
        [0.068, 0.086],
        [0.0, 0.086],
      ],
      18,
    );
    const lampCupGeo = createLatheProfile(
      [
        [0.0, 0.0],
        [0.056, 0.0],
        [0.074, 0.022],
        [0.096, 0.056],
        [0.104, 0.072],
        [0.092, 0.072],
        [0.078, 0.046],
        [0.0, 0.044],
      ],
      18,
    );
    const lampPetalGeo = new THREE.SphereGeometry(0.032, 8, 7);
    lampPetalGeo.scale(0.82, 1.35, 0.34);
    const oilGeo = new THREE.CylinderGeometry(0.078, 0.072, 0.014, 16);
    const wickGeo = new THREE.CylinderGeometry(0.0055, 0.007, 0.028, 8);
    const outerFlameGeo = createLatheProfile(
      [
        [0.0, 0.0],
        [0.014, 0.008],
        [0.022, 0.024],
        [0.016, 0.046],
        [0.006, 0.068],
        [0.0, 0.082],
      ],
      12,
    );
    const innerFlameGeo = createLatheProfile(
      [
        [0.0, 0.0],
        [0.009, 0.008],
        [0.013, 0.022],
        [0.007, 0.042],
        [0.0, 0.056],
      ],
      10,
    );
    const haloGeo = new THREE.SphereGeometry(0.068, 10, 8);

    // Sculpted bronze tripod Ding censer + ash mound + sandalwood sticks + wisps
    const censerBodyGeo = createLatheProfile(
      [
        [0.0, 0.04],
        [0.085, 0.042],
        [0.145, 0.088],
        [0.155, 0.132],
        [0.125, 0.168],
        [0.142, 0.188],
        [0.148, 0.196],
        [0.126, 0.196],
        [0.118, 0.166],
        [0.0, 0.162],
      ],
      20,
    );
    const censerLegGeo = new THREE.CylinderGeometry(0.022, 0.015, 0.065, 8);
    const censerHandleGeo = new THREE.TorusGeometry(0.032, 0.009, 8, 14, Math.PI * 1.15);
    const ashMoundGeo = new THREE.SphereGeometry(0.116, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
    ashMoundGeo.scale(1, 0.28, 1);
    const stickGeo = new THREE.CylinderGeometry(0.0052, 0.0058, 0.25, 7);
    const stickCollarGeo = new THREE.CylinderGeometry(0.0066, 0.0066, 0.032, 7);
    const emberGeo = new THREE.SphereGeometry(0.0085, 7, 6);
    const smokeGeo = new THREE.SphereGeometry(0.028, 8, 6);
    smokeGeo.scale(0.85, 1.35, 0.85);

    // Turned celadon Guanyin vase + gilded rim + lotus leaves + cupped multi-petal lotus blooms
    const vaseBodyGeo = createLatheProfile(
      [
        [0.0, 0.0],
        [0.052, 0.0],
        [0.056, 0.018],
        [0.076, 0.065],
        [0.082, 0.115],
        [0.058, 0.162],
        [0.034, 0.205],
        [0.036, 0.236],
        [0.054, 0.258],
        [0.044, 0.258],
        [0.028, 0.228],
        [0.0, 0.215],
      ],
      20,
    );
    const vaseGoldRimGeo = new THREE.TorusGeometry(0.051, 0.0055, 8, 20);
    vaseGoldRimGeo.rotateX(Math.PI * 0.5);
    const lotusLeafGeo = new THREE.CircleGeometry(0.068, 14);
    lotusLeafGeo.rotateX(-Math.PI * 0.44);
    const stemGeo = new THREE.CylinderGeometry(0.006, 0.008, 0.23, 7);
    const flowerPetalGeo = new THREE.SphereGeometry(0.032, 8, 7);
    flowerPetalGeo.scale(0.62, 1.48, 0.32);
    const flowerInnerPetalGeo = new THREE.SphereGeometry(0.025, 8, 7);
    flowerInnerPetalGeo.scale(0.58, 1.4, 0.34);
    const seedpodGeo = new THREE.CylinderGeometry(0.018, 0.011, 0.018, 10);
    const budGeo = new THREE.SphereGeometry(0.021, 8, 7);
    budGeo.scale(0.68, 1.45, 0.68);

    this.disposables.push(
      lampPedestalGeo,
      lampCupGeo,
      lampPetalGeo,
      oilGeo,
      wickGeo,
      outerFlameGeo,
      innerFlameGeo,
      haloGeo,
      censerBodyGeo,
      censerLegGeo,
      censerHandleGeo,
      ashMoundGeo,
      stickGeo,
      stickCollarGeo,
      emberGeo,
      smokeGeo,
      vaseBodyGeo,
      vaseGoldRimGeo,
      lotusLeafGeo,
      stemGeo,
      flowerPetalGeo,
      flowerInnerPetalGeo,
      seedpodGeo,
      budGeo,
    );

    for (let sIdx = 0; sIdx < STATION_CONFIGS.length; sIdx++) {
      const cfg = STATION_CONFIGS[sIdx];
      const stationGroup = new THREE.Group();
      stationGroup.name = `offering-station-${cfg.hallId}`;
      this.group.add(stationGroup);

      if (cfg.dedicatedStandTable) {
        const dt = cfg.dedicatedStandTable;
        const [tx, ty, tz] = dt.pos;
        const topGeo = new THREE.BoxGeometry(dt.width, 0.06, dt.depth);
        const topMesh = new THREE.Mesh(topGeo, materials.base.timberDark);
        topMesh.position.set(tx, ty + dt.height - 0.03, tz);
        topMesh.castShadow = castShadow;
        topMesh.receiveShadow = true;
        stationGroup.add(topMesh);
        this.disposables.push(topGeo);

        const legGeo = new THREE.BoxGeometry(0.08, dt.height - 0.06, 0.08);
        this.disposables.push(legGeo);
        for (const lx of [-dt.width * 0.42, dt.width * 0.42]) {
          for (const lz of [-dt.depth * 0.34, dt.depth * 0.34]) {
            const leg = new THREE.Mesh(legGeo, materials.base.timberDark);
            leg.position.set(tx + lx, ty + (dt.height - 0.06) * 0.5, tz + lz);
            leg.castShadow = castShadow;
            stationGroup.add(leg);
          }
        }
      }

      // 1. Lotus Oil Lamps
      const lampVisualGroup = new THREE.Group();
      lampVisualGroup.name = `offering-lamps-${cfg.hallId}`;
      lampVisualGroup.visible = false;
      stationGroup.add(lampVisualGroup);

      const flames: FlameAnimNode[] = [];
      for (let lIdx = 0; lIdx < cfg.lamps.length; lIdx++) {
        const lSpec = cfg.lamps[lIdx];
        const [lx, ly, lz] = lSpec.pos;
        const cupBaseY = lSpec.hasBuiltInStand ? ly : ly + 0.086;

        if (!lSpec.hasBuiltInStand) {
          const ped = new THREE.Mesh(lampPedestalGeo, materials.base.bronze);
          ped.position.set(lx, ly, lz);
          ped.castShadow = castShadow;
          lampVisualGroup.add(ped);
        }

        const cup = new THREE.Mesh(lampCupGeo, materials.base.gildedGold);
        cup.position.set(lx, cupBaseY, lz);
        cup.castShadow = castShadow;
        lampVisualGroup.add(cup);

        // 8 sculpted lotus petals encircling the gilded lamp cup
        for (let p = 0; p < 8; p++) {
          const ang = (p / 8) * Math.PI * 2;
          const petal = new THREE.Mesh(lampPetalGeo, materials.base.gildedGold);
          petal.position.set(
            lx + Math.cos(ang) * 0.092,
            cupBaseY + 0.048,
            lz + Math.sin(ang) * 0.092,
          );
          petal.rotation.order = "YXZ";
          petal.rotation.y = -ang + Math.PI * 0.5;
          petal.rotation.x = 0.62;
          lampVisualGroup.add(petal);
        }

        const oil = new THREE.Mesh(oilGeo, this.oilMat);
        oil.position.set(lx, cupBaseY + 0.052, lz);
        const wick = new THREE.Mesh(wickGeo, this.wickMat);
        wick.position.set(lx, cupBaseY + 0.064, lz);

        const flameBaseY = cupBaseY + 0.072;
        const outerFlame = new THREE.Mesh(outerFlameGeo, this.outerFlameMat);
        outerFlame.position.set(lx, flameBaseY, lz);
        const innerFlame = new THREE.Mesh(innerFlameGeo, this.innerFlameMat);
        innerFlame.position.set(lx, flameBaseY + 0.004, lz);
        const halo = new THREE.Mesh(haloGeo, this.haloMat);
        halo.position.set(lx, flameBaseY + 0.036, lz);
        lampVisualGroup.add(oil, wick, outerFlame, innerFlame, halo);

        flames.push({
          outerFlame,
          innerFlame,
          halo,
          baseY: flameBaseY,
          phase: sIdx * 1.7 + lIdx * 2.3,
        });
      }

      // 2. Bronze Tripod Ding Censer + Ash Bed + Three Sandalwood Sticks
      const incenseVisualGroup = new THREE.Group();
      incenseVisualGroup.name = `offering-incense-${cfg.hallId}`;
      incenseVisualGroup.visible = false;
      stationGroup.add(incenseVisualGroup);

      const [ix, iy, iz] = cfg.incense.pos;
      let stickBaseY = iy;
      if (!cfg.incense.hasBuiltInCenser) {
        const bowl = new THREE.Mesh(censerBodyGeo, materials.base.bronze);
        bowl.position.set(ix, iy, iz);
        bowl.castShadow = castShadow;
        incenseVisualGroup.add(bowl);

        for (let legIdx = 0; legIdx < 3; legIdx++) {
          const ang = (legIdx / 3) * Math.PI * 2 + Math.PI / 6;
          const leg = new THREE.Mesh(censerLegGeo, materials.base.bronze);
          leg.position.set(ix + Math.cos(ang) * 0.078, iy + 0.032, iz + Math.sin(ang) * 0.078);
          leg.rotation.z = -Math.cos(ang) * 0.16;
          leg.rotation.x = Math.sin(ang) * 0.16;
          incenseVisualGroup.add(leg);
        }

        for (const side of [-1, 1] as const) {
          const ear = new THREE.Mesh(censerHandleGeo, materials.base.gildedGold);
          ear.position.set(ix + side * 0.148, iy + 0.162, iz);
          ear.rotation.z = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          incenseVisualGroup.add(ear);
        }

        const ash = new THREE.Mesh(ashMoundGeo, this.ashMat);
        ash.position.set(ix, iy + 0.162, iz);
        incenseVisualGroup.add(ash);
        stickBaseY = iy + 0.164;
      }

      const smokes: SmokeAnimNode[] = [];
      const stickOffsets: Array<[number, number, number, number]> = [
        [0, 0, 0, 0],
        [-0.036, 0.014, 0.09, -0.03],
        [0.036, -0.014, -0.09, 0.03],
      ];
      for (let k = 0; k < stickOffsets.length; k++) {
        const [ox, oz, tiltZ, tiltX] = stickOffsets[k];
        const collar = new THREE.Mesh(stickCollarGeo, materials.base.gildedGold);
        collar.position.set(ix + ox, stickBaseY + 0.016, iz + oz);
        collar.rotation.z = tiltZ;
        collar.rotation.x = tiltX;

        const stick = new THREE.Mesh(stickGeo, this.stickMat);
        stick.position.set(ix + ox, stickBaseY + 0.125, iz + oz);
        stick.rotation.z = tiltZ;
        stick.rotation.x = tiltX;

        const tipX = ix + ox - Math.sin(tiltZ) * 0.125;
        const tipY = stickBaseY + 0.25;
        const tipZ = iz + oz + Math.sin(tiltX) * 0.125;
        const ember = new THREE.Mesh(emberGeo, this.emberMat);
        ember.position.set(tipX, tipY, tipZ);
        incenseVisualGroup.add(collar, stick, ember);

        for (let w = 0; w < 4; w++) {
          const smoke = new THREE.Mesh(smokeGeo, this.smokeMat);
          smoke.position.set(tipX, tipY + 0.06 + w * 0.12, tipZ);
          incenseVisualGroup.add(smoke);
          smokes.push({
            mesh: smoke,
            basePos: [tipX, tipY + 0.025, tipZ],
            phase: sIdx * 1.1 + k * 0.72 + w * 0.25,
            heightSpan: 0.48,
            driftSign: k % 2 === 0 ? 1 : -1,
          });
        }
      }

      // 3. Celadon Guanyin Lotus Vase & Layered Multi-Petal Lotus Blooms
      const flowersVisualGroup = new THREE.Group();
      flowersVisualGroup.name = `offering-flowers-${cfg.hallId}`;
      flowersVisualGroup.visible = false;
      stationGroup.add(flowersVisualGroup);

      for (const fSpec of cfg.flowers) {
        const [fx, fy, fz] = fSpec.pos;
        const flowerBaseY = fSpec.hasBuiltInVase ? fy - 0.01 : fy + 0.22;
        if (!fSpec.hasBuiltInVase) {
          const vase = new THREE.Mesh(vaseBodyGeo, this.celadonMat);
          vase.position.set(fx, fy, fz);
          vase.castShadow = castShadow;
          const rim = new THREE.Mesh(vaseGoldRimGeo, materials.base.gildedGold);
          rim.position.set(fx, fy + 0.256, fz);
          flowersVisualGroup.add(vase, rim);
        }

        // Broad emerald lotus leaves framing vase neck
        for (const [lxOff, lyOff, lzOff, tiltY] of [
          [-0.048, 0.06, -0.028, 0.35],
          [0.05, 0.055, -0.024, -0.4],
        ] as const) {
          const leaf = new THREE.Mesh(lotusLeafGeo, this.leafMat);
          leaf.position.set(fx + lxOff, flowerBaseY + lyOff, fz + lzOff);
          leaf.rotation.y = tiltY;
          flowersVisualGroup.add(leaf);
        }

        const bloomOffsets: Array<[number, number, number, number, boolean]> = [
          [0, 0.17, 0, 1.04, true],
          [-0.048, 0.125, 0.032, 0.82, true],
          [0.046, 0.135, -0.026, 0.76, false],
        ];
        for (const [bx, byOff, bz, scale, openBloom] of bloomOffsets) {
          const stem = new THREE.Mesh(stemGeo, this.stemMat);
          stem.position.set(fx + bx * 0.55, flowerBaseY + byOff * 0.45, fz + bz * 0.55);
          stem.rotation.z = -bx * 2.1;
          stem.rotation.x = bz * 2.1;
          flowersVisualGroup.add(stem);

          const cx = fx + bx;
          const cy = flowerBaseY + byOff;
          const cz = fz + bz;

          if (!openBloom) {
            const bud = new THREE.Mesh(budGeo, this.innerPetalMat);
            bud.position.set(cx, cy, cz);
            bud.scale.setScalar(scale);
            flowersVisualGroup.add(bud);
            continue;
          }

          const pod = new THREE.Mesh(seedpodGeo, this.seedpodMat);
          pod.position.set(cx, cy + 0.008 * scale, cz);
          pod.scale.setScalar(scale);
          flowersVisualGroup.add(pod);

          // 6 inner cupped upright petals
          for (let p = 0; p < 6; p++) {
            const ang = (p / 6) * Math.PI * 2 + 0.25;
            const ip = new THREE.Mesh(flowerInnerPetalGeo, this.innerPetalMat);
            ip.position.set(
              cx + Math.cos(ang) * 0.017 * scale,
              cy + 0.008 * scale,
              cz + Math.sin(ang) * 0.017 * scale,
            );
            ip.rotation.order = "YXZ";
            ip.rotation.y = -ang + Math.PI * 0.5;
            ip.rotation.x = 0.42;
            ip.scale.setScalar(scale);
            flowersVisualGroup.add(ip);
          }

          // 8 outer open lotus petals
          for (let p = 0; p < 8; p++) {
            const ang = (p / 8) * Math.PI * 2;
            const op = new THREE.Mesh(flowerPetalGeo, this.outerPetalMat);
            op.position.set(
              cx + Math.cos(ang) * 0.028 * scale,
              cy - 0.002 * scale,
              cz + Math.sin(ang) * 0.028 * scale,
            );
            op.rotation.order = "YXZ";
            op.rotation.y = -ang + Math.PI * 0.5;
            op.rotation.x = 0.82;
            op.scale.setScalar(scale);
            flowersVisualGroup.add(op);
          }
        }
      }

      this.stations.set(cfg.hallId, {
        config: cfg,
        lampLit: false,
        lampIgniteProgress: 0,
        incenseCount: 0,
        incenseFadeProgress: 0,
        flowersCount: 0,
        flowersScaleProgress: 0,
        bowCount: 0,
        lampVisualGroup,
        incenseVisualGroup,
        flowersVisualGroup,
        flames,
        smokes,
      });
      this.cachedLampGlowEntries.push({
        hallId: cfg.hallId,
        pos: [cfg.incense.pos[0], cfg.incense.pos[1] + 0.65, cfg.incense.pos[2]],
        intensity: 0,
      });
    }
  }

  public findNearbyStation(
    x: number,
    feetY: number,
    z: number,
  ): V80NearbyOfferingStation | null {
    let best: V80NearbyOfferingStation | null = null;
    for (const st of this.stations.values()) {
      const [px, py, pz] = st.config.playerCenter;
      const dist = Math.hypot(x - px, z - pz);
      if (dist <= st.config.triggerRadius && Math.abs(feetY - py) <= 2.6) {
        if (!best || dist < best.distance) {
          best = {
            hallId: st.config.hallId,
            hallName: st.config.hallName,
            lampLit: st.lampLit,
            incenseCount: st.incenseCount,
            flowersCount: st.flowersCount,
            bowCount: st.bowCount,
            distance: dist,
            altarPos: st.config.incense.pos,
            standPos: st.config.standPos,
          };
        }
      }
    }
    return best;
  }

  public revealActionVisual(hallId: string, action: V80OfferingAction): void {
    const st = this.stations.get(hallId);
    if (!st) return;
    if (action === "lamp") {
      const wasLit = st.lampLit;
      st.lampLit = true;
      st.lampVisualGroup.visible = true;
      st.lampIgniteProgress = wasLit ? Math.max(0.7, st.lampIgniteProgress) : 0.05;
    } else if (action === "incense") {
      const first = st.incenseCount === 0;
      st.incenseCount += 1;
      st.incenseVisualGroup.visible = true;
      if (first) st.incenseFadeProgress = 0.05;
    } else if (action === "flowers") {
      const first = st.flowersCount === 0;
      st.flowersCount += 1;
      st.flowersVisualGroup.visible = true;
      if (first) st.flowersScaleProgress = 0.22;
    } else {
      st.bowCount += 1;
    }
  }

  public triggerAction(
    x: number,
    feetY: number,
    z: number,
    action: V80OfferingAction,
    deferVisual = false,
  ): {
    handled: boolean;
    message: string;
    station: V80NearbyOfferingStation | null;
  } {
    const near = this.findNearbyStation(x, feetY, z);
    if (!near) {
      return { handled: false, message: "", station: null };
    }
    const st = this.stations.get(near.hallId)!;
    let message = "";

    if (action === "lamp") {
      const already = st.lampLit;
      message = already
        ? `${st.config.hallName}案前莲花长明灯火光长明，添油祈福。`
        : `已于${st.config.hallName}敬点莲花长明灯，愿智慧光亮照破昏沉。`;
    } else if (action === "incense") {
      message = `已于${st.config.hallName}敬献三柱清香，袅袅檀香萦绕佛前。`;
    } else if (action === "flowers") {
      message = `已于${st.config.hallName}供案敬献青瓷莲花，愿诸事清净圆满。`;
    } else {
      message = `已于${st.config.hallName}圣像前合十躬身礼敬，身心平和安详。`;
    }

    if (!deferVisual) {
      this.revealActionVisual(st.config.hallId, action);
    }

    return {
      handled: true,
      message,
      station: {
        hallId: st.config.hallId,
        hallName: st.config.hallName,
        lampLit: st.lampLit,
        incenseCount: st.incenseCount,
        flowersCount: st.flowersCount,
        bowCount: st.bowCount,
        distance: near.distance,
        altarPos: st.config.incense.pos,
        standPos: st.config.standPos,
      },
    };
  }

  public update(elapsedSec: number, dtSec = 0.016): void {
    const step = Math.max(0.001, Math.min(0.1, dtSec));
    for (const st of this.stations.values()) {
      if (st.lampLit) {
        if (st.lampIgniteProgress < 1) {
          st.lampIgniteProgress = Math.min(1, st.lampIgniteProgress + step * 1.65);
        }
        const ig = st.lampIgniteProgress;
        const igEase = ig * ig * (3 - 2 * ig);
        for (const f of st.flames) {
          const pulse =
            1.0 +
            Math.sin(elapsedSec * 7.2 + f.phase) * 0.08 +
            Math.sin(elapsedSec * 12.7 + f.phase * 1.4) * 0.045;
          const sway = Math.sin(elapsedSec * 4.8 + f.phase) * 0.04;
          const flameMul = 0.1 + 0.9 * igEase;
          f.outerFlame.scale.set(
            (0.96 + (pulse - 1) * 0.45) * flameMul,
            pulse * flameMul,
            (0.96 + (pulse - 1) * 0.45) * flameMul,
          );
          f.outerFlame.rotation.z = sway;
          f.innerFlame.scale.set(0.98 * flameMul, (0.96 + (pulse - 1) * 0.65) * flameMul, 0.98 * flameMul);
          f.innerFlame.rotation.z = sway * 0.7;
          f.halo.scale.setScalar((0.95 + (pulse - 1) * 0.95) * (0.2 + 0.8 * igEase));
          f.halo.position.y = f.baseY + 0.036 * flameMul + (pulse - 1) * 0.015;
        }
      }

      if (st.incenseCount > 0) {
        if (st.incenseFadeProgress < 1) {
          st.incenseFadeProgress = Math.min(1, st.incenseFadeProgress + step * 1.85);
        }
        const fade = st.incenseFadeProgress;
        for (const s of st.smokes) {
          const cycle = (elapsedSec * 0.34 + s.phase) % 1;
          const y = s.basePos[1] + cycle * s.heightSpan * fade;
          const swayX = Math.sin(elapsedSec * 2.0 + s.phase * 5.2) * 0.035 * cycle * s.driftSign;
          const swayZ = Math.cos(elapsedSec * 1.6 + s.phase * 4.1) * 0.028 * cycle;
          s.mesh.position.set(s.basePos[0] + swayX, y, s.basePos[2] + swayZ);
          const grow = (0.48 + cycle * 1.3) * (0.25 + 0.75 * fade);
          s.mesh.scale.set(grow, grow * 1.2, grow);
        }
      }

      if (st.flowersCount > 0 && st.flowersScaleProgress < 1) {
        st.flowersScaleProgress = Math.min(1, st.flowersScaleProgress + step * 2.1);
        const fe = st.flowersScaleProgress;
        const sc = 0.72 + 0.28 * (fe * fe * (3 - 2 * fe));
        st.flowersVisualGroup.scale.set(1, sc, 1);
      }
    }
  }

  public getLitLampGlowEntries(): ReadonlyArray<{
    hallId: string;
    pos: [number, number, number];
    intensity: number;
  }> {
    for (let i = 0; i < this.cachedLampGlowEntries.length; i++) {
      const entry = this.cachedLampGlowEntries[i];
      const st = this.stations.get(entry.hallId);
      entry.intensity = st && st.lampLit ? 2.15 * st.lampIgniteProgress : 0;
    }
    return this.cachedLampGlowEntries;
  }

  public getStationSnapshots(): Array<{
    hallId: string;
    hallName: string;
    lamps: Array<{ pos: [number, number, number]; hasBuiltInStand: boolean }>;
    incense: { pos: [number, number, number]; hasBuiltInCenser: boolean };
    flowers: Array<{ pos: [number, number, number]; hasBuiltInVase: boolean }>;
  }> {
    return Array.from(this.stations.values()).map((st) => ({
      hallId: st.config.hallId,
      hallName: st.config.hallName,
      lamps: st.config.lamps,
      incense: st.config.incense,
      flowers: st.config.flowers,
    }));
  }

  public dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
