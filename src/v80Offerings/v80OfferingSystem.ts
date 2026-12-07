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
  flame: THREE.Mesh;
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
  incenseCount: number;
  flowersCount: number;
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
    playerCenter: [-21.1, 0.44, -14.5],
    triggerRadius: 5.8,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.44 + 1.11, -0.62, { anchor: [-21.5, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.44 + 1.11, -0.62, { anchor: [-21.5, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.44 + 1.07, -0.62, { anchor: [-21.5, 0, -14.5], rotYDeg: 90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.44 + 1.08, -0.52, { anchor: [-21.5, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.44 + 1.08, -0.52, { anchor: [-21.5, 0, -14.5], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#02",
    hallName: "天王殿",
    playerCenter: [0, 0.44, 26.2],
    triggerRadius: 5.8,
    dedicatedStandTable: {
      pos: [0, 0.44, 25.32],
      width: 1.48,
      height: 0.78,
      depth: 0.48,
    },
    lamps: [
      { pos: [-0.56, 1.22, 25.32], hasBuiltInStand: false },
      { pos: [0.56, 1.22, 25.32], hasBuiltInStand: false },
    ],
    incense: { pos: [0, 1.22, 25.32], hasBuiltInCenser: false },
    flowers: [
      { pos: [-0.32, 1.22, 25.36], hasBuiltInVase: false },
      { pos: [0.32, 1.22, 25.36], hasBuiltInVase: false },
    ],
  },
  {
    hallId: "#28",
    hallName: "大禅堂",
    playerCenter: [63.5, 0.62, 12.0],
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
    playerCenter: [-28.0, 0.38, 3.0],
    triggerRadius: 5.5,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.38 + 1.11, -0.62, { anchor: [-28.5, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.38 + 1.11, -0.62, { anchor: [-28.5, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.38 + 1.07, -0.62, { anchor: [-28.5, 0, 3.0], rotYDeg: 90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.38 + 1.08, -0.52, { anchor: [-28.5, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.38 + 1.08, -0.52, { anchor: [-28.5, 0, 3.0], rotYDeg: 90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#16",
    hallName: "罗汉堂",
    playerCenter: [26.0, 0.38, 20.0],
    triggerRadius: 5.5,
    lamps: [
      {
        pos: localToWorld(-0.74, 0.38 + 1.11, -0.6, { anchor: [26.5, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInStand: true,
      },
      {
        pos: localToWorld(0.74, 0.38 + 1.11, -0.6, { anchor: [26.5, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInStand: true,
      },
    ],
    incense: {
      pos: localToWorld(0, 0.38 + 1.07, -0.6, { anchor: [26.5, 0, 20.0], rotYDeg: -90 }),
      hasBuiltInCenser: true,
    },
    flowers: [
      {
        pos: localToWorld(-0.42, 0.38 + 1.08, -0.5, { anchor: [26.5, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
      {
        pos: localToWorld(0.42, 0.38 + 1.08, -0.5, { anchor: [26.5, 0, 20.0], rotYDeg: -90 }),
        hasBuiltInVase: true,
      },
    ],
  },
  {
    hallId: "#20",
    hallName: "藏经阁",
    playerCenter: [0, 1.67, -45.2],
    triggerRadius: 6.2,
    lamps: [
      { pos: [-0.74, 1.67 + 1.11, -45.5 - 0.62], hasBuiltInStand: true },
      { pos: [0.74, 1.67 + 1.11, -45.5 - 0.62], hasBuiltInStand: true },
    ],
    incense: { pos: [0, 1.67 + 1.07, -45.5 - 0.62], hasBuiltInCenser: true },
    flowers: [
      { pos: [-0.42, 1.67 + 1.08, -45.5 - 0.52], hasBuiltInVase: true },
      { pos: [0.42, 1.67 + 1.08, -45.5 - 0.52], hasBuiltInVase: true },
    ],
  },
];

export class V80OfferingSystem {
  public readonly group = new THREE.Group();
  private readonly stations = new Map<string, StationRuntime>();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly oilMat: THREE.MeshStandardMaterial;
  private readonly stickMat: THREE.MeshStandardMaterial;
  private readonly emberMat: THREE.MeshBasicMaterial;
  private readonly smokeMat: THREE.MeshBasicMaterial;
  private readonly celadonMat: THREE.MeshStandardMaterial;
  private readonly stemMat: THREE.MeshStandardMaterial;
  private readonly petalMat: THREE.MeshStandardMaterial;

  constructor(materials: V74MaterialPool, castShadow: boolean) {
    this.group.name = "v80-interactive-offerings";

    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffa842,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.oilMat = new THREE.MeshStandardMaterial({
      color: 0xe8a538,
      roughness: 0.22,
      metalness: 0.08,
      emissive: 0x452406,
      emissiveIntensity: 0.25,
    });
    this.stickMat = new THREE.MeshStandardMaterial({
      color: 0x8b4628,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.emberMat = new THREE.MeshBasicMaterial({
      color: 0xff6b2c,
    });
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe6ecee,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.celadonMat = new THREE.MeshStandardMaterial({
      color: 0x6f9486,
      roughness: 0.34,
      metalness: 0.14,
    });
    this.stemMat = new THREE.MeshStandardMaterial({
      color: 0x3f6b3c,
      roughness: 0.72,
      metalness: 0.04,
    });
    this.petalMat = new THREE.MeshStandardMaterial({
      color: 0xf4cdd6,
      roughness: 0.46,
      metalness: 0.06,
      emissive: 0x3b1a22,
      emissiveIntensity: 0.18,
    });

    this.disposables.push(
      this.flameMat,
      this.haloMat,
      this.oilMat,
      this.stickMat,
      this.emberMat,
      this.smokeMat,
      this.celadonMat,
      this.stemMat,
      this.petalMat,
    );

    // Shared geometries across all 8 halls
    const dishGeo = new THREE.CylinderGeometry(0.088, 0.058, 0.072, 12);
    const pedestalGeo = new THREE.CylinderGeometry(0.045, 0.065, 0.05, 10);
    const oilGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.014, 12);
    const flameGeo = new THREE.ConeGeometry(0.022, 0.068, 8);
    const haloGeo = new THREE.SphereGeometry(0.055, 8, 6);

    const censerBowlGeo = new THREE.CylinderGeometry(0.14, 0.105, 0.16, 12);
    const stickGeo = new THREE.CylinderGeometry(0.0055, 0.006, 0.24, 6);
    const emberGeo = new THREE.SphereGeometry(0.009, 6, 5);
    const smokeGeo = new THREE.SphereGeometry(0.028, 7, 6);

    const vaseGeo = new THREE.CylinderGeometry(0.042, 0.062, 0.21, 12);
    const stemGeo = new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6);
    const petalGeo = new THREE.SphereGeometry(0.032, 7, 6);
    petalGeo.scale(0.65, 1.35, 0.45);
    const budGeo = new THREE.SphereGeometry(0.022, 7, 6);
    budGeo.scale(0.75, 1.3, 0.75);

    this.disposables.push(
      dishGeo,
      pedestalGeo,
      oilGeo,
      flameGeo,
      haloGeo,
      censerBowlGeo,
      stickGeo,
      emberGeo,
      smokeGeo,
      vaseGeo,
      stemGeo,
      petalGeo,
      budGeo,
    );

    for (let sIdx = 0; sIdx < STATION_CONFIGS.length; sIdx++) {
      const cfg = STATION_CONFIGS[sIdx];
      const stationGroup = new THREE.Group();
      stationGroup.name = `offering-station-${cfg.hallId}`;
      this.group.add(stationGroup);

      // Dedicated offering table (e.g. #02 天王殿 in front of Maitreya)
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

      const lampVisualGroup = new THREE.Group();
      lampVisualGroup.name = `offering-lamps-${cfg.hallId}`;
      lampVisualGroup.visible = false;
      stationGroup.add(lampVisualGroup);

      const flames: FlameAnimNode[] = [];
      for (let lIdx = 0; lIdx < cfg.lamps.length; lIdx++) {
        const lSpec = cfg.lamps[lIdx];
        const [lx, ly, lz] = lSpec.pos;
        const dishY = lSpec.hasBuiltInStand ? ly + 0.036 : ly + 0.082;
        if (!lSpec.hasBuiltInStand) {
          const ped = new THREE.Mesh(pedestalGeo, materials.base.bronze);
          ped.position.set(lx, ly + 0.025, lz);
          lampVisualGroup.add(ped);
        }
        const dish = new THREE.Mesh(dishGeo, materials.base.gildedGold);
        dish.position.set(lx, dishY, lz);
        dish.castShadow = castShadow;
        const oil = new THREE.Mesh(oilGeo, this.oilMat);
        oil.position.set(lx, dishY + 0.031, lz);

        const flameBaseY = dishY + 0.072;
        const flame = new THREE.Mesh(flameGeo, this.flameMat);
        flame.position.set(lx, flameBaseY, lz);
        const halo = new THREE.Mesh(haloGeo, this.haloMat);
        halo.position.set(lx, flameBaseY + 0.01, lz);
        lampVisualGroup.add(dish, oil, flame, halo);
        flames.push({
          flame,
          halo,
          baseY: flameBaseY,
          phase: sIdx * 1.7 + lIdx * 2.3,
        });
      }

      const incenseVisualGroup = new THREE.Group();
      incenseVisualGroup.name = `offering-incense-${cfg.hallId}`;
      incenseVisualGroup.visible = false;
      stationGroup.add(incenseVisualGroup);

      const [ix, iy, iz] = cfg.incense.pos;
      let stickBaseY = iy;
      if (!cfg.incense.hasBuiltInCenser) {
        const bowl = new THREE.Mesh(censerBowlGeo, materials.base.bronze);
        bowl.position.set(ix, iy + 0.08, iz);
        bowl.castShadow = castShadow;
        incenseVisualGroup.add(bowl);
        stickBaseY = iy + 0.14;
      }

      const smokes: SmokeAnimNode[] = [];
      const stickOffsets: Array<[number, number, number]> = [
        [0, 0, 0],
        [-0.038, 0.015, 0.08],
        [0.038, -0.015, -0.08],
      ];
      for (let k = 0; k < stickOffsets.length; k++) {
        const [ox, oz, tiltZ] = stickOffsets[k];
        const stick = new THREE.Mesh(stickGeo, this.stickMat);
        stick.position.set(ix + ox, stickBaseY + 0.11, iz + oz);
        stick.rotation.z = tiltZ;
        const ember = new THREE.Mesh(emberGeo, this.emberMat);
        const tipX = ix + ox - Math.sin(tiltZ) * 0.12;
        const tipY = stickBaseY + 0.23;
        const tipZ = iz + oz;
        ember.position.set(tipX, tipY, tipZ);
        incenseVisualGroup.add(stick, ember);

        for (let w = 0; w < 3; w++) {
          const smoke = new THREE.Mesh(smokeGeo, this.smokeMat);
          smoke.position.set(tipX, tipY + 0.08 + w * 0.14, tipZ);
          incenseVisualGroup.add(smoke);
          smokes.push({
            mesh: smoke,
            basePos: [tipX, tipY + 0.03, tipZ],
            phase: sIdx * 1.1 + k * 0.85 + w * 0.33,
            heightSpan: 0.44,
            driftSign: k % 2 === 0 ? 1 : -1,
          });
        }
      }

      const flowersVisualGroup = new THREE.Group();
      flowersVisualGroup.name = `offering-flowers-${cfg.hallId}`;
      flowersVisualGroup.visible = false;
      stationGroup.add(flowersVisualGroup);

      for (const fSpec of cfg.flowers) {
        const [fx, fy, fz] = fSpec.pos;
        const flowerBaseY = fSpec.hasBuiltInVase ? fy - 0.02 : fy + 0.18;
        if (!fSpec.hasBuiltInVase) {
          const vase = new THREE.Mesh(vaseGeo, this.celadonMat);
          vase.position.set(fx, fy + 0.105, fz);
          vase.castShadow = castShadow;
          flowersVisualGroup.add(vase);
        }

        const bloomOffsets: Array<[number, number, number, number]> = [
          [0, 0.14, 0, 1.0],
          [-0.045, 0.1, 0.032, 0.82],
          [0.045, 0.11, -0.028, 0.85],
        ];
        for (const [bx, byOff, bz, scale] of bloomOffsets) {
          const stem = new THREE.Mesh(stemGeo, this.stemMat);
          stem.position.set(fx + bx * 0.55, flowerBaseY + byOff * 0.45, fz + bz * 0.55);
          stem.rotation.z = -bx * 2.2;
          stem.rotation.x = bz * 2.2;
          flowersVisualGroup.add(stem);

          const cx = fx + bx;
          const cy = flowerBaseY + byOff;
          const cz = fz + bz;
          const core = new THREE.Mesh(budGeo, this.petalMat);
          core.position.set(cx, cy, cz);
          core.scale.setScalar(scale);
          flowersVisualGroup.add(core);

          for (let p = 0; p < 5; p++) {
            const ang = (p / 5) * Math.PI * 2;
            const petal = new THREE.Mesh(petalGeo, this.petalMat);
            petal.position.set(
              cx + Math.cos(ang) * 0.024 * scale,
              cy - 0.004,
              cz + Math.sin(ang) * 0.024 * scale,
            );
            petal.rotation.y = -ang + Math.PI * 0.5;
            petal.rotation.x = 0.45;
            petal.scale.setScalar(scale);
            flowersVisualGroup.add(petal);
          }
        }
      }

      this.stations.set(cfg.hallId, {
        config: cfg,
        lampLit: false,
        incenseCount: 0,
        flowersCount: 0,
        bowCount: 0,
        lampVisualGroup,
        incenseVisualGroup,
        flowersVisualGroup,
        flames,
        smokes,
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
          };
        }
      }
    }
    return best;
  }

  public triggerAction(
    x: number,
    feetY: number,
    z: number,
    action: V80OfferingAction,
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
      st.lampLit = true;
      st.lampVisualGroup.visible = true;
      message = already
        ? `${st.config.hallName}案前长明灯火光长明，添油祈福。`
        : `已于${st.config.hallName}敬点长明灯，愿智慧光亮照破昏沉。`;
    } else if (action === "incense") {
      st.incenseCount += 1;
      st.incenseVisualGroup.visible = true;
      message = `已于${st.config.hallName}敬献三柱清香，袅袅檀香萦绕佛前。`;
    } else if (action === "flowers") {
      st.flowersCount += 1;
      st.flowersVisualGroup.visible = true;
      message = `已于${st.config.hallName}供案敬献净瓶莲花，愿诸事清净圆满。`;
    } else {
      st.bowCount += 1;
      message = `已于${st.config.hallName}圣像前合十礼敬，身心平和安详。`;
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
      },
    };
  }

  public update(elapsedSec: number): void {
    for (const st of this.stations.values()) {
      if (st.lampLit) {
        for (const f of st.flames) {
          const pulse =
            1.0 +
            Math.sin(elapsedSec * 7.2 + f.phase) * 0.09 +
            Math.sin(elapsedSec * 12.7 + f.phase * 1.4) * 0.05;
          f.flame.scale.set(0.95 + (pulse - 1) * 0.5, pulse, 0.95 + (pulse - 1) * 0.5);
          f.flame.position.y = f.baseY + (pulse - 1) * 0.025;
          f.halo.scale.setScalar(0.96 + (pulse - 1) * 0.9);
        }
      }

      if (st.incenseCount > 0) {
        for (const s of st.smokes) {
          const cycle = (elapsedSec * 0.36 + s.phase) % 1;
          const y = s.basePos[1] + cycle * s.heightSpan;
          const swayX = Math.sin(elapsedSec * 2.1 + s.phase * 5.2) * 0.032 * cycle * s.driftSign;
          const swayZ = Math.cos(elapsedSec * 1.7 + s.phase * 4.1) * 0.026 * cycle;
          s.mesh.position.set(s.basePos[0] + swayX, y, s.basePos[2] + swayZ);
          const grow = 0.55 + cycle * 1.25;
          s.mesh.scale.set(grow, grow * 1.15, grow);
        }
      }
    }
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
