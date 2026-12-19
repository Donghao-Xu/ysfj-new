import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  findV74BuildingById,
  type V74BuildingId,
} from "@/v74Temple/v74BaselineData";
import {
  buildV74AllBuildings,
  V74_COURTYARD_LANTERN_POSITIONS,
  type V74WorldLightAnchor,
} from "@/v74Temple/v74BuildingBuilder";
import {
  createV74MaterialPool,
  type V74MaterialPool,
} from "@/v74Temple/v74Materials";
import {
  buildV74RoadNetwork,
  V74_MOUNTAIN_LANTERN_POSITIONS,
} from "@/v74Temple/v74RoadBuilder";
import { buildV74SnowCover } from "@/v74Temple/v74SnowBuilder";
import { buildV74TerrainAndNature } from "@/v74Temple/v74TerrainBuilder";
import { V74_WIND_UNIFORMS } from "@/v74Temple/v74TreePrototypes";
import { V74_SNOW_UNIFORMS } from "@/v74Temple/v74SnowShader";
import { buildV80CloudRetreatEnhancer } from "@/v80CloudRetreat/v80CloudRetreatEnhancer";
import {
  createDefaultV80EnvironmentState,
  getWeatherRainIntensity,
  getWeatherSnowIntensity,
  getWeatherWindStrength,
  isSnowWeather,
  type V80EnvironmentState,
  type V80SeasonKind,
} from "@/v80Environment/v80EnvironmentTypes";
import {
  computeAtmosphereVisualParams,
  computeV80SolarSnapshot,
  type V80AtmosphereVisualParams,
  type V80SolarSnapshot,
} from "@/v80Environment/v80SolarAstronomy";
import {
  V80WeatherFXManager,
  type V80LightningStrikeEvent,
} from "@/v80Environment/v80WeatherFX";

import {
  V80OfferingSystem,
  type V80NearbyOfferingStation,
  type V80OfferingAction,
} from "@/v80Offerings/v80OfferingSystem";
import type { V80PrayerWishItem } from "@/v80Wishes/v80WishTypes";

export type V74AtmosphereMode = "daylight" | "sunrise" | "sunset";

export type V74InteractionAnchor = {
  id: string;
  title: string;
  actionLabel: string;
  buildingId?: V74BuildingId;
  pos: [number, number, number];
  radius: number;
  feedbackText: string;
  tone: "bell" | "drum" | "incense" | "chime" | "meditate";
  modalAction?: "prayer-wall" | "sutra-library";
};

export const V74_INTERACTION_ANCHORS: readonly V74InteractionAnchor[] = [
  {
    id: "v74-bell-tower",
    title: "东钟楼 · 梵钟祈福",
    actionLabel: "撞响晨钟",
    buildingId: "#12",
    pos: [8.3, 0.36, 36.5],
    radius: 4.6,
    feedbackText: "大钟声扬十方：声振林壑，愿诸众生离苦得乐、身心清净。",
    tone: "bell",
  },
  {
    id: "v74-drum-tower",
    title: "西鼓楼 · 法鼓迎晨",
    actionLabel: "击响暮鼓",
    buildingId: "#11",
    pos: [-15.5, 0.24, 38.0],
    radius: 5.5,
    feedbackText: "鼓声沉浑，震醒尘劳：晨钟暮鼓相闻。",
    tone: "drum",
  },
  {
    id: "v74-tianwang-censer",
    title: "天王殿 · 弥勒前礼",
    actionLabel: "合十礼敬",
    buildingId: "#02",
    pos: [0.0, 0.46, 27.0],
    radius: 4.8,
    feedbackText: "瞻礼弥勒慈颜，愿大肚能容、笑口常开。",
    tone: "chime",
  },
  {
    id: "v74-main-hall-incense",
    title: "大雄宝殿 · 殿前焚香",
    actionLabel: "敬献清香",
    buildingId: "#03",
    pos: [0.0, 0.62, -18.5],
    radius: 6.0,
    feedbackText: "戒定真香，萦绕大雄宝殿丹陛与三宝圣像前。",
    tone: "incense",
  },
  {
    id: "v74-guanyin-vow",
    title: "观音殿 · 莲灯发愿",
    actionLabel: "敬点心灯",
    buildingId: "#04",
    pos: [21.5, 0.44, -14.5],
    radius: 5.5,
    feedbackText: "东院观音殿心灯已亮，愿大悲清凉照破昏暗。",
    tone: "chime",
  },
  {
    id: "v74-dizang-lamp",
    title: "地藏殿 · 宝珠燃灯",
    actionLabel: "供奉祈愿灯",
    buildingId: "#05",
    pos: [-23.1, 0.44, -14.5],
    radius: 6.4,
    feedbackText: "西院地藏殿金灯长明，慈悲宏愿护持诸方。",
    tone: "chime",
  },
  {
    id: "v74-lotus-pond",
    title: "东北莲池水榭 · 观水听荷",
    actionLabel: "临池观心",
    buildingId: "#23",
    pos: [26.8, 0.72, -29.5],
    radius: 5.5,
    feedbackText: "池水澄明，风过青荷：水月澄怀，万虑俱寂。",
    tone: "meditate",
  },
  {
    id: "anchor-v80-prayer-pavilion",
    title: "东中庭祈愿长廊 · 祈愿牌架",
    actionLabel: "敬写 / 查看祈愿牌",
    pos: [11.2, 0.0, 25.5],
    radius: 4.8,
    feedbackText: "步入祈愿长廊木架前，可敬悬清净祈愿木牌。",
    tone: "chime",
    modalAction: "prayer-wall",
  },
  {
    id: "v74-library-sutra-west",
    title: "藏经阁西经橱 · 阅经礼卷",
    actionLabel: "开启藏经阅览",
    buildingId: "#20",
    pos: [-5.6, 1.67, -46.8],
    radius: 2.8,
    feedbackText: "步至藏经阁西侧红木经橱前，汉传典籍陈列案中，敬请展卷静阅。",
    tone: "chime",
    modalAction: "sutra-library",
  },
  {
    id: "v74-library-sutra-east",
    title: "藏经阁东经橱 · 阅经礼卷",
    actionLabel: "开启藏经阅览",
    buildingId: "#20",
    pos: [5.6, 1.67, -46.8],
    radius: 2.8,
    feedbackText: "步至藏经阁东侧红木经橱前，汉传典籍陈列案中，敬请展卷静阅。",
    tone: "chime",
    modalAction: "sutra-library",
  },
  {
    id: "v74-lingyun-pagoda",
    title: "灵云宝塔 · 绕塔祈福",
    actionLabel: "右绕宝塔",
    buildingId: "#24",
    pos: [0.0, 4.2, -77.5],
    radius: 7.5,
    feedbackText: "七层灵云宝塔矗立山脊，绕塔一周祈愿福慧增长。",
    tone: "bell",
  },
  {
    id: "v80-meditation-hall",
    title: "大禅堂 · 禅坐入静",
    actionLabel: "合十礼佛安坐",
    buildingId: "#28",
    pos: [65.0, 0.62, 12.0],
    radius: 6.5,
    feedbackText: "步入东院静修大禅堂，万缘放下，木鱼声里安心观照。",
    tone: "meditate",
  },
  {
    id: "v74-cloud-summit",
    title: "云海静修台 · 山顶静坐",
    actionLabel: "禅台静观",
    pos: [
      V74_CLOUD_PLATFORM.anchor[0],
      V74_CLOUD_PLATFORM.anchor[1],
      V74_CLOUD_PLATFORM.anchor[2],
    ],
    radius: 11.5,
    feedbackText: "登临海拔 +38.00m 扩建云海静修台（432m²），独踞群峰之巅，远眺三百六十度云海翻涌、苍松云杉尽收眼底。",
    tone: "meditate",
  },
];

export function findNearestV74Interaction(
  x: number,
  y: number,
  z: number,
): (V74InteractionAnchor & { distance: number }) | null {
  let best: (V74InteractionAnchor & { distance: number }) | null = null;
  for (const a of V74_INTERACTION_ANCHORS) {
    const dx = x - a.pos[0];
    const dy = (y - 1.62) - a.pos[1];
    const dz = z - a.pos[2];
    const dist = Math.hypot(dx, dz);
    if (dist <= a.radius && Math.abs(dy) <= 3.0) {
      if (!best || dist < best.distance) {
        best = { ...a, distance: dist };
      }
    }
  }
  return best;
}

function createV74OutdoorEnvScene(): {
  scene: THREE.Scene;
  dispose: () => void;
} {
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 20, 14);
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0xcad6df,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const groundGeo = new THREE.CircleGeometry(18, 24);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({ color: 0x676258 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -4;
  envScene.add(ground);

  const sunGeo = new THREE.SphereGeometry(2.5, 12, 8);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0 });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.set(12, 13, 8);
  envScene.add(sunDisc);

  return {
    scene: envScene,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      sunGeo.dispose();
      sunMat.dispose();
    },
  };
}

export type BuiltV74TempleScene = {
  scene: THREE.Scene;
  materials: V74MaterialPool;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  skyDome: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  moonLight: THREE.DirectionalLight;
  stats: {
    buildingCount: number;
    roadCount: number;
    treeCount: number;
    tallTreeCount: number;
    maxTreeHeightMeters: number;
    bambooCount: number;
    rockCount: number;
    r21TotalSteps: number;
    sl04TotalSteps: number;
    walkableFloorMeshCount: number;
    lodCount: number;
    lightAnchorCount: number;
    activeDynamicPointLights: number;
  };
  setAtmosphereMode: (mode: V74AtmosphereMode) => void;
  setEnvironmentState: (env: V80EnvironmentState, serverOffsetMs?: number) => void;
  setCloudSeaDense: (dense: boolean) => void;
  triggerBellVisualStrike: (struckAtMs: number) => void;
  triggerRitualAnchor: (anchor: V74InteractionAnchor) => string;
  findNearbyOfferingStation: (x: number, feetY: number, z: number) => V80NearbyOfferingStation | null;
  triggerOfferingAction: (
    x: number,
    feetY: number,
    z: number,
    action: V80OfferingAction,
    deferVisual?: boolean,
  ) => { handled: boolean; message: string; station: V80NearbyOfferingStation | null };
  revealOfferingVisual: (hallId: string, action: V80OfferingAction) => void;
  refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => void;
  isPointUnderRoof: (x: number, z: number) => boolean;
  getLastSolarSnapshot: () => V80SolarSnapshot;
  getLastVisualParams: () => V80AtmosphereVisualParams;
  consumeLightningEvent: () => V80LightningStrikeEvent | null;
  warmUpScene: (renderer: THREE.WebGLRenderer, camera: THREE.Camera) => void;
  updateFrame: (
    elapsedSec: number,
    camera: THREE.Camera,
    lodEnabled: boolean,
  ) => { treeLodRebuilt: boolean };
  dispose: () => void;
};

export function buildV74TempleScene({
  renderer,
  castShadow,
  isMobileProfile = false,
}: {
  renderer: THREE.WebGLRenderer;
  castShadow: boolean;
  isMobileProfile?: boolean;
}): BuiltV74TempleScene {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0xc8cfd3);
  scene.background = fogColor.clone();
  const fog = new THREE.FogExp2(fogColor.getHex(), 0.0028);
  scene.fog = fog;

  // Atmospheric SkyDome sphere that tracks camera XZ
  const skyDomeGeo = new THREE.SphereGeometry(620, 32, 20);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x527496) },
      uMidSky: { value: new THREE.Color(0x9fb8c9) },
      uHorizon: { value: new THREE.Color(0xd7dad2) },
      uGround: { value: new THREE.Color(0x7d7a6f) },
      uSunDir: { value: new THREE.Vector3(24, 34, 18).normalize() },
      uSunGlow: { value: new THREE.Color(0xffe7bd) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 sky = h >= 0.0
          ? mix(uHorizon, mix(uMidSky, uZenith, smoothstep(0.10, 0.72, h)), smoothstep(0.0, 0.24, h))
          : mix(uHorizon, uGround, smoothstep(0.0, -0.25, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        sky += uSunGlow * (0.28 * pow(sunAmt, 14.0) + 0.24 * pow(sunAmt, 96.0));
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDome.name = "v74-sky-dome";
  skyDome.renderOrder = -1;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // Outdoor PMREM reflections
  const pmremGen = new THREE.PMREMGenerator(renderer);
  const envHelper = createV74OutdoorEnvScene();
  const envTex = pmremGen.fromScene(envHelper.scene, 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;
  envHelper.dispose();
  pmremGen.dispose();

  // Natural daylight rig spanning full mountain monastery
  const hemiLight = new THREE.HemisphereLight(0xd4e5f5, 0x5c5346, 0.9);
  hemiLight.position.set(0, 60, -25);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe9c6, 2.2);
  sunLight.position.set(34, 52, 22);
  sunLight.target.position.set(0, 2, -24);
  scene.add(sunLight.target);
  sunLight.castShadow = castShadow;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 360;
  sunLight.shadow.camera.left = -72;
  sunLight.shadow.camera.right = 72;
  sunLight.shadow.camera.top = 140;
  sunLight.shadow.camera.bottom = -250;
  sunLight.shadow.bias = -0.00014;
  sunLight.shadow.normalBias = 0.009;
  sunLight.shadow.radius = 1.5;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0xbcd3e6, 0.45);
  rimLight.position.set(-28, 22, -65);
  scene.add(rimLight);

  const bounceLight = new THREE.DirectionalLight(0xdfbf95, 0.36);
  bounceLight.position.set(0, 4, 24);
  scene.add(bounceLight);

  const moonLight = new THREE.DirectionalLight(0x9fbce8, 0.0);
  moonLight.position.set(-34, 48, 18);
  moonLight.target.position.set(0, 2, -24);
  scene.add(moonLight.target);
  scene.add(moonLight);

  // Shared materials & full domain assemblies
  const materials = createV74MaterialPool(renderer.capabilities.getMaxAnisotropy());
  const terrain = buildV74TerrainAndNature(materials, castShadow);
  const buildings = buildV74AllBuildings(materials, castShadow);
  const roads = buildV74RoadNetwork(materials, castShadow);
  const snowCover = buildV74SnowCover(castShadow);
  const weatherFX = new V80WeatherFXManager(isMobileProfile);
  const offeringSystem = new V80OfferingSystem(materials, castShadow);

  scene.add(terrain.group);
  scene.add(buildings.group);
  scene.add(roads.group);
  scene.add(snowCover.group);
  scene.add(weatherFX.group);
  scene.add(offeringSystem.group);

  // Subtle golden beacon ring on expanded summit meditation platform (aligned with mandala circle at Z_local = +1.8)
  const summitRingGeo = new THREE.RingGeometry(3.3, 3.5, 40).toNonIndexed();
  summitRingGeo.rotateX(-Math.PI / 2);
  const summitRingMat = new THREE.MeshBasicMaterial({
    color: 0xe6c173,
    transparent: true,
    opacity: 0.45,
  });
  const summitRing = new THREE.Mesh(summitRingGeo, summitRingMat);
  summitRing.name = "v74-summit-meditation-aura";
  summitRing.position.set(
    V74_CLOUD_PLATFORM.anchor[0],
    V74_CLOUD_PLATFORM.elevationY + 0.03,
    V74_CLOUD_PLATFORM.anchor[2] + 1.8,
  );
  scene.add(summitRing);

  const cloudRetreatEnhancer = buildV80CloudRetreatEnhancer(materials);
  scene.add(cloudRetreatEnhancer.group);

  // Courtyard sacred artifacts outside walkways: twin Sutra Victory Pillars, Lotus Planter Urns & Upper Steles
  const decorDisposables: THREE.BufferGeometry[] = [];
  {
    const courtDecor = new THREE.Group();
    courtDecor.name = "v74-courtyard-sacred-artifacts";
    const stoneParts: THREE.BufferGeometry[] = [];
    const goldParts: THREE.BufferGeometry[] = [];
    const greenParts: THREE.BufferGeometry[] = [];

    // Twin octagonal Sutra Pillars (石刻经幢) outside forecourt walkways at [±16.4, 0, 42.6] clear of #01 stylobate/eaves & R06 loops
    for (const sx of [-16.4, 16.4] as const) {
      stoneParts.push(
        new THREE.BoxGeometry(0.95, 0.24, 0.95).toNonIndexed().translate(sx, 0.12, 42.6),
        new THREE.CylinderGeometry(0.32, 0.38, 0.34, 8).toNonIndexed().translate(sx, 0.41, 42.6),
        new THREE.CylinderGeometry(0.24, 0.27, 1.55, 8).toNonIndexed().translate(sx, 1.35, 42.6),
        new THREE.ConeGeometry(0.46, 0.36, 8).toNonIndexed().translate(sx, 2.3, 42.6),
      );
      goldParts.push(
        new THREE.SphereGeometry(0.11, 10, 8).toNonIndexed().translate(sx, 2.55, 42.6),
      );
    }

    // Twin Granite Lotus Planter Urns (花岗岩莲瓣盆景) in middle court at [±6.2, 0, 12.0]
    for (const px of [-6.2, 6.2] as const) {
      stoneParts.push(
        new THREE.CylinderGeometry(0.42, 0.52, 0.24, 12).toNonIndexed().translate(px, 0.12, 12.0),
        new THREE.CylinderGeometry(0.58, 0.38, 0.44, 14).toNonIndexed().translate(px, 0.46, 12.0),
      );
      greenParts.push(
        new THREE.DodecahedronGeometry(0.54, 1).scale(1.1, 0.85, 1.1).translate(px, 0.92, 12.0),
      );
    }

    // Twin Merit Steles (功德碑) on Upper Dharma Terrace clear of #20 stylobate & R15/R16 roads
    for (const mx of [-15.6, 15.2] as const) {
      stoneParts.push(
        new THREE.BoxGeometry(1.1, 0.36, 0.68).toNonIndexed().translate(mx, 1.38, -52.0),
        new THREE.BoxGeometry(0.78, 1.45, 0.22).toNonIndexed().translate(mx, 2.28, -52.0),
        new THREE.CylinderGeometry(0.42, 0.42, 0.24, 12).toNonIndexed().rotateX(Math.PI * 0.5).translate(mx, 3.04, -52.0),
      );
    }

    const stoneGeo = mergeGeometries(stoneParts, false);
    const goldGeo = mergeGeometries(goldParts, false);
    const greenGeo = mergeGeometries(greenParts, false);
    for (const g of [...stoneParts, ...goldParts, ...greenParts]) g.dispose();

    decorDisposables.push(stoneGeo, goldGeo, greenGeo);
    const stoneMesh = new THREE.Mesh(stoneGeo, materials.base.granite);
    stoneMesh.castShadow = castShadow;
    stoneMesh.receiveShadow = true;
    const goldMesh = new THREE.Mesh(goldGeo, materials.base.gildedGold);
    const greenMesh = new THREE.Mesh(greenGeo, materials.lotusLeaf);
    greenMesh.castShadow = castShadow;
    courtDecor.add(stoneMesh, goldMesh, greenMesh);
    scene.add(courtDecor);
  }

  const walkableFloorMeshes: THREE.Object3D[] = [
    ...terrain.walkableMeshes,
    ...buildings.walkableFloorMeshes,
    ...roads.walkableRoadMeshes,
  ];

  const offeringGlowAnchors: V74WorldLightAnchor[] = offeringSystem
    .getLitLampGlowEntries()
    .map((entry) => ({
      pos: entry.pos,
      color: 0xffb85c,
      intensity: entry.intensity,
      distance: 11.5,
      decay: 1.45,
    }));

  // Pooled dynamic interior/summit/lantern/offering point-light rig (4 nearest lights within 52m)
  const allLightAnchors: V74WorldLightAnchor[] = [
    ...buildings.lightAnchors,
    ...V74_COURTYARD_LANTERN_POSITIONS.map(([lx, ly, lz]) => ({
      pos: [lx, ly + 1.5, lz] as [number, number, number],
      color: 0xffbf6e,
      intensity: 2.25,
      distance: 15,
      decay: 1.45,
    })),
    ...V74_MOUNTAIN_LANTERN_POSITIONS.map(([lx, ly, lz]) => ({
      pos: [lx, ly + 1.5, lz] as [number, number, number],
      color: 0xffbf6e,
      intensity: 2.25,
      distance: 15,
      decay: 1.45,
    })),
    ...offeringGlowAnchors,
  ];

  const pooledLights = [
    new THREE.PointLight(0xffdfb4, 0, 18, 1.35),
    new THREE.PointLight(0xffdfb4, 0, 18, 1.35),
    new THREE.PointLight(0xffdfb4, 0, 18, 1.35),
    new THREE.PointLight(0xffdfb4, 0, 18, 1.35),
  ];
  for (const pl of pooledLights) {
    pl.visible = false;
    scene.add(pl);
  }

  let cloudSeaDense = false;
  let currentCloudTintHex = 0xf6f8fb;
  let lastElapsedSec = 0;
  let lastLightUpdateElapsed = -10;
  let envState: V80EnvironmentState = createDefaultV80EnvironmentState();
  let serverTimeOffsetMs = 0;
  let lastSolarSnapshot: V80SolarSnapshot = computeV80SolarSnapshot(envState, Date.now());
  let lastVisualParams: V80AtmosphereVisualParams = computeAtmosphereVisualParams(
    lastSolarSnapshot,
    envState.weatherMode,
    cloudSeaDense,
  );
  let pendingLightningEvent: V80LightningStrikeEvent | null = null;
  let lastSeasonKey = "";
  let lastSurfaceStateSig = "";
  let lastEnvApplyElapsed = -10;

  const snowTintColor = new THREE.Color(0xdce6f2);
  const wetTintColor = new THREE.Color(0x6e7378);
  const workColor = new THREE.Color();

  const surfaceBaselines = [
    { mat: materials.base.bluestone, baseColor: materials.base.bluestone.color.clone(), baseRough: materials.base.bluestone.roughness, baseEnv: materials.base.bluestone.envMapIntensity ?? 0.7, snowMul: 0.32, wetDarken: 0.28, seasonKind: "stone" as const },
    { mat: materials.base.walkwayStone, baseColor: materials.base.walkwayStone.color.clone(), baseRough: materials.base.walkwayStone.roughness, baseEnv: materials.base.walkwayStone.envMapIntensity ?? 0.7, snowMul: 0.38, wetDarken: 0.28, seasonKind: "stone" as const },
    { mat: materials.base.granite, baseColor: materials.base.granite.color.clone(), baseRough: materials.base.granite.roughness, baseEnv: materials.base.granite.envMapIntensity ?? 0.75, snowMul: 0.35, wetDarken: 0.25, seasonKind: "stone" as const },
    { mat: materials.base.roofTileGrey, baseColor: materials.base.roofTileGrey.color.clone(), baseRough: materials.base.roofTileGrey.roughness, baseEnv: materials.base.roofTileGrey.envMapIntensity ?? 0.75, snowMul: 0.52, wetDarken: 0.26, seasonKind: "stone" as const },
    { mat: materials.base.outerGround, baseColor: materials.base.outerGround.color.clone(), baseRough: materials.base.outerGround.roughness, baseEnv: materials.base.outerGround.envMapIntensity ?? 0.6, snowMul: 0.62, wetDarken: 0.24, seasonKind: "outerGround" as const },
    { mat: materials.stairTread, baseColor: materials.stairTread.color.clone(), baseRough: materials.stairTread.roughness, baseEnv: materials.stairTread.envMapIntensity ?? 0.72, snowMul: 0.35, wetDarken: 0.28, seasonKind: "stone" as const },
    { mat: materials.stairRiser, baseColor: materials.stairRiser.color.clone(), baseRough: materials.stairRiser.roughness, baseEnv: materials.stairRiser.envMapIntensity ?? 0.68, snowMul: 0.22, wetDarken: 0.22, seasonKind: "stone" as const },
    { mat: materials.stairCheek, baseColor: materials.stairCheek.color.clone(), baseRough: materials.stairCheek.roughness, baseEnv: materials.stairCheek.envMapIntensity ?? 0.76, snowMul: 0.32, wetDarken: 0.24, seasonKind: "stone" as const },
    { mat: materials.stoneParapet, baseColor: materials.stoneParapet.color.clone(), baseRough: materials.stoneParapet.roughness, baseEnv: materials.stoneParapet.envMapIntensity ?? 0.75, snowMul: 0.34, wetDarken: 0.22, seasonKind: "stone" as const },
    { mat: materials.mountainForestGround, baseColor: materials.mountainForestGround.color.clone(), baseRough: materials.mountainForestGround.roughness, baseEnv: materials.mountainForestGround.envMapIntensity ?? 0.55, snowMul: 0.68, wetDarken: 0.22, seasonKind: "forestGround" as const },
    { mat: materials.mountainRock, baseColor: materials.mountainRock.color.clone(), baseRough: materials.mountainRock.roughness, baseEnv: materials.mountainRock.envMapIntensity ?? 0.65, snowMul: 0.55, wetDarken: 0.24, seasonKind: "stone" as const },
    { mat: materials.earthTrail, baseColor: materials.earthTrail.color.clone(), baseRough: materials.earthTrail.roughness, baseEnv: materials.earthTrail.envMapIntensity ?? 0.65, snowMul: 0.52, wetDarken: 0.26, seasonKind: "trail" as const },
    { mat: materials.courtyardWallPlaster, baseColor: materials.courtyardWallPlaster.color.clone(), baseRough: materials.courtyardWallPlaster.roughness, baseEnv: materials.courtyardWallPlaster.envMapIntensity ?? 0.62, snowMul: 0.25, wetDarken: 0.14, seasonKind: "stone" as const },
    { mat: materials.lotusLeaf, baseColor: materials.lotusLeaf.color.clone(), baseRough: materials.lotusLeaf.roughness, baseEnv: materials.lotusLeaf.envMapIntensity ?? 0.65, snowMul: 0.0, wetDarken: 0.18, seasonKind: "lotusLeaf" as const },
  ];

  const applySurfaceWeatherTint = (wetness: number, season: V80SeasonKind) => {
    const sig = `${wetness.toFixed(2)}|${season}`;
    if (sig === lastSurfaceStateSig) return;
    lastSurfaceStateSig = sig;
    const scaleColor = (c: THREE.Color, r: number, g: number, b: number) => {
      c.setRGB(c.r * r, c.g * g, c.b * b);
    };
    for (const s of surfaceBaselines) {
      workColor.copy(s.baseColor);
      if (s.seasonKind === "outerGround") {
        if (season === "spring") scaleColor(workColor, 0.95, 1.07, 0.93);
        else if (season === "autumn") scaleColor(workColor, 1.1, 0.92, 0.76);
        else if (season === "winter") scaleColor(workColor, 0.84, 0.87, 0.91);
      } else if (s.seasonKind === "forestGround") {
        if (season === "spring") scaleColor(workColor, 0.94, 1.09, 0.92);
        else if (season === "autumn") scaleColor(workColor, 1.13, 0.9, 0.71);
        else if (season === "winter") scaleColor(workColor, 0.8, 0.84, 0.88);
      } else if (s.seasonKind === "trail") {
        if (season === "autumn") scaleColor(workColor, 1.06, 0.97, 0.86);
        else if (season === "winter") scaleColor(workColor, 0.9, 0.92, 0.95);
      } else if (s.seasonKind === "lotusLeaf") {
        if (season === "spring") scaleColor(workColor, 1.05, 1.12, 0.92);
        else if (season === "autumn") scaleColor(workColor, 0.96, 0.82, 0.52);
        else if (season === "winter") scaleColor(workColor, 0.58, 0.62, 0.54);
      }
      if (wetness > 0.01) {
        workColor.lerp(wetTintColor, wetness * s.wetDarken);
      }
      s.mat.color.copy(workColor);
      s.mat.roughness = Math.max(
        0.16,
        s.baseRough * (1 - wetness * 0.56),
      );
      s.mat.envMapIntensity = s.baseEnv + wetness * 0.68;
    }
  };

  const targetColorBuf = new THREE.Color();
  const dampedCloudColor = new THREE.Color(0xf6f8fb);
  let dampedWetness = 0;
  let dampedSnowCover = 0;
  let accumulatedSnowDepth = lastVisualParams.snowCoverFactor;
  V74_SNOW_UNIFORMS.uSnowDepth.value = accumulatedSnowDepth;
  snowCover.setSnowDepth(accumulatedSnowDepth);

  const applyLightingAndSeason = (lightningBoost: number, dtSec = 0, instant = false) => {
    const effectiveNowMs = Date.now() + serverTimeOffsetMs;
    const solar = computeV80SolarSnapshot(envState, effectiveNowMs);
    const visual = computeAtmosphereVisualParams(
      solar,
      envState.weatherMode,
      cloudSeaDense,
    );
    lastSolarSnapshot = solar;
    lastVisualParams = visual;

    const blend = instant ? 1.0 : 1 - Math.exp(-Math.max(0.001, dtSec) * 2.6);

    const lerpUniformColor = (col: THREE.Color, hex: number) => {
      targetColorBuf.setHex(hex);
      if (blend >= 0.999) col.copy(targetColorBuf);
      else col.lerp(targetColorBuf, blend);
    };

    lerpUniformColor(skyDomeMat.uniforms.uZenith.value, visual.zenithHex);
    lerpUniformColor(skyDomeMat.uniforms.uMidSky.value, visual.midSkyHex);
    lerpUniformColor(skyDomeMat.uniforms.uHorizon.value, visual.horizonHex);
    lerpUniformColor(skyDomeMat.uniforms.uGround.value, visual.groundHex);
    lerpUniformColor(skyDomeMat.uniforms.uSunGlow.value, visual.sunGlowHex);

    const sx = solar.sunDirection[0];
    const sy = Math.max(0.05, solar.sunDirection[1]);
    const sz = solar.sunDirection[2];
    skyDomeMat.uniforms.uSunDir.value.set(sx, solar.sunDirection[1], sz).normalize();

    sunLight.position.set(sx * 90, sy * 90 + 6, -24 + sz * 90);
    lerpUniformColor(sunLight.color, visual.sunColorHex);
    const baseSunI =
      blend >= 0.999
        ? visual.sunIntensity
        : THREE.MathUtils.lerp(sunLight.intensity, visual.sunIntensity, blend);
    sunLight.intensity = baseSunI + lightningBoost * 2.2;
    sunLight.visible = sunLight.intensity > 0.015;

    moonLight.position.set(
      solar.moonDirection[0] * 85,
      solar.moonDirection[1] * 85 + 8,
      -24 + solar.moonDirection[2] * 85,
    );
    lerpUniformColor(moonLight.color, visual.moonColorHex);
    moonLight.intensity =
      blend >= 0.999
        ? visual.moonIntensity
        : THREE.MathUtils.lerp(moonLight.intensity, visual.moonIntensity, blend);
    moonLight.visible = moonLight.intensity > 0.015;

    lerpUniformColor(hemiLight.color, visual.hemiSkyHex);
    lerpUniformColor(hemiLight.groundColor, visual.hemiGroundHex);
    const baseHemiI =
      blend >= 0.999
        ? visual.hemiIntensity
        : THREE.MathUtils.lerp(hemiLight.intensity, visual.hemiIntensity, blend);
    hemiLight.intensity = baseHemiI + lightningBoost * 1.45;

    if (lightningBoost > 0.01) {
      skyDomeMat.uniforms.uMidSky.value.lerp(snowTintColor, Math.min(0.6, lightningBoost * 0.5));
      skyDomeMat.uniforms.uHorizon.value.lerp(snowTintColor, Math.min(0.55, lightningBoost * 0.45));
    }

    lerpUniformColor(fog.color, visual.fogHex);
    fog.density =
      blend >= 0.999
        ? visual.fogDensity
        : THREE.MathUtils.lerp(fog.density, visual.fogDensity, blend);
    (scene.background as THREE.Color).copy(fog.color);
    renderer.toneMappingExposure =
      blend >= 0.999
        ? visual.exposure
        : THREE.MathUtils.lerp(renderer.toneMappingExposure, visual.exposure, blend);
    scene.environmentIntensity =
      blend >= 0.999
        ? visual.envIntensity
        : THREE.MathUtils.lerp(scene.environmentIntensity, visual.envIntensity, blend);
    rimLight.intensity = Math.max(0.014, 0.45 * (1 - solar.nightFactor * 0.95));
    bounceLight.intensity = Math.max(0.012, 0.36 * (1 - solar.nightFactor * 0.95));

    const glow = visual.lanternGlowIntensity;
    materials.base.lanternGlow.emissiveIntensity = 1.25 + glow * 2.1;
    materials.base.lanternSilk.emissiveIntensity = 0.55 + glow * 2.4;
    materials.base.windowPaper.emissiveIntensity = 0.22 + glow * 1.45;

    dampedWetness =
      blend >= 0.999
        ? visual.wetnessFactor
        : THREE.MathUtils.lerp(dampedWetness, visual.wetnessFactor, blend);
    dampedSnowCover =
      blend >= 0.999
        ? visual.snowCoverFactor
        : THREE.MathUtils.lerp(dampedSnowCover, visual.snowCoverFactor, blend);

    lerpUniformColor(dampedCloudColor, visual.cloudTintHex);
    currentCloudTintHex = dampedCloudColor.getHex();

    const seasonKey = `${solar.season}|${dampedSnowCover.toFixed(2)}|${solar.nightFactor.toFixed(2)}`;
    if (seasonKey !== lastSeasonKey) {
      lastSeasonKey = seasonKey;
      terrain.setSeasonState(solar.season, dampedSnowCover, solar.nightFactor);
    }
    applySurfaceWeatherTint(dampedWetness, solar.season);
    cloudRetreatEnhancer.setTintHex(currentCloudTintHex);
  };

  applyLightingAndSeason(0, 0, true);
  V74_WIND_UNIFORMS.uWindStrength.value = getWeatherWindStrength(envState.weatherMode);

  const setEnvironmentState = (nextEnv: V80EnvironmentState, offsetMs = 0) => {
    envState = nextEnv;
    serverTimeOffsetMs = offsetMs;
    applyLightingAndSeason(0, 0.08, false);
    terrain.updateCloudShaderTime(lastElapsedSec, cloudSeaDense, currentCloudTintHex);
  };

  const setAtmosphereMode = (mode: V74AtmosphereMode) => {
    const manualMin =
      mode === "sunrise" ? 6 * 60 + 10 : mode === "sunset" ? 17 * 60 + 48 : 11 * 60 + 15;
    envState = {
      ...envState,
      timeMode: "manual",
      manualMinutesOfDay: manualMin,
    };
    applyLightingAndSeason(0, 0, true);
    terrain.updateCloudShaderTime(lastElapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.setAtmosphereMode(mode);
  };

  const setCloudSeaDense = (dense: boolean) => {
    cloudSeaDense = dense;
    for (const cm of terrain.cloudSeaMeshes) {
      const baseY = typeof cm.userData.baseY === "number" ? cm.userData.baseY : cm.position.y;
      cm.position.y = baseY + (dense ? 1.4 : 0);
    }
    applyLightingAndSeason(0, 0, true);
    terrain.updateCloudShaderTime(lastElapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.setCloudSeaDense(dense);
  };

  const triggerBellVisualStrike = (struckAtMs: number) => {
    buildings.triggerBellStrike(struckAtMs);
  };

  const triggerRitualAnchor = (anchor: V74InteractionAnchor): string => {
    if (anchor.buildingId) {
      void findV74BuildingById(anchor.buildingId);
    }
    void V74_LOTUS_POND;
    return anchor.feedbackText;
  };

  const updateFrame = (
    elapsedSec: number,
    camera: THREE.Camera,
    lodEnabled: boolean,
  ) => {
    const dtSec = Math.max(0.001, Math.min(0.1, elapsedSec - lastElapsedSec));
    lastElapsedSec = elapsedSec;
    skyDome.position.set(camera.position.x, camera.position.y * 0.4, camera.position.z);

    V74_WIND_UNIFORMS.uWindTime.value = elapsedSec;
    V74_WIND_UNIFORMS.uWindStrength.value = THREE.MathUtils.damp(
      V74_WIND_UNIFORMS.uWindStrength.value,
      getWeatherWindStrength(envState.weatherMode),
      1.8,
      dtSec,
    );

    const weatherRes = weatherFX.update(elapsedSec, dtSec, camera, envState.weatherMode);
    if (weatherRes.lightningEvent) {
      pendingLightningEvent = weatherRes.lightningEvent;
    }

    if (elapsedSec - lastEnvApplyElapsed >= 0.05 || weatherRes.lightningBoost > 0.005) {
      const envDt = Math.max(dtSec, elapsedSec - lastEnvApplyElapsed);
      lastEnvApplyElapsed = elapsedSec;
      applyLightingAndSeason(weatherRes.lightningBoost, envDt, false);
    }

    // Time-integrated directional snow accumulation (rapid visible buildup during snow, gentle melt when clear/rain)
    const snowIntensity = getWeatherSnowIntensity(envState.weatherMode);
    if (isSnowWeather(envState.weatherMode)) {
      const targetSnow = snowIntensity >= 0.9 ? 1.0 : snowIntensity >= 0.6 ? 0.74 : 0.48;
      const accumRate = snowIntensity >= 0.9 ? 0.075 : snowIntensity >= 0.6 ? 0.055 : 0.038;
      if (accumulatedSnowDepth < targetSnow) {
        accumulatedSnowDepth = Math.min(targetSnow, accumulatedSnowDepth + accumRate * dtSec);
      } else {
        accumulatedSnowDepth = Math.max(targetSnow, accumulatedSnowDepth - 0.015 * dtSec);
      }
    } else {
      const targetSnow = lastSolarSnapshot.season === "winter" ? 0.16 : 0.0;
      const meltRate = 0.025 + getWeatherRainIntensity(envState.weatherMode) * 0.08;
      if (accumulatedSnowDepth > targetSnow) {
        accumulatedSnowDepth = Math.max(targetSnow, accumulatedSnowDepth - meltRate * dtSec);
      } else if (accumulatedSnowDepth < targetSnow) {
        accumulatedSnowDepth = Math.min(targetSnow, accumulatedSnowDepth + 0.02 * dtSec);
      }
    }
    V74_SNOW_UNIFORMS.uSnowDepth.value = accumulatedSnowDepth;
    snowCover.setSnowDepth(accumulatedSnowDepth);

    terrain.updateCloudShaderTime(elapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.update(elapsedSec);
    offeringSystem.update(elapsedSec, dtSec);
    buildings.updatePrayerPavilion(elapsedSec);
    buildings.updateBellAndLanterns(
      Date.now() + serverTimeOffsetMs,
      lastVisualParams.lanternGlowIntensity,
    );

    // Gentle pulse on summit meditation ring
    summitRingMat.opacity = 0.34 + 0.14 * Math.sin(elapsedSec * 1.4);

    const treeLodRebuilt = terrain.updateTreeLod(camera, lodEnabled);

    if (lodEnabled) {
      for (const lod of buildings.lodNodes) {
        lod.update(camera);
      }
    }

    // Update 4 nearest pooled interior/summit/lantern/offering lights (throttled ~12 Hz, zero allocations)
    if (elapsedSec - lastLightUpdateElapsed >= 0.085 && allLightAnchors.length > 0) {
      lastLightUpdateElapsed = elapsedSec;
      const glowEntries = offeringSystem.getLitLampGlowEntries();
      for (let gi = 0; gi < glowEntries.length; gi++) {
        offeringGlowAnchors[gi].intensity = glowEntries[gi].intensity;
      }
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      const maxDistSq = 52 * 52;
      const bestIdx = [-1, -1, -1, -1];
      const bestDistSq = [maxDistSq, maxDistSq, maxDistSq, maxDistSq];

      for (let i = 0; i < allLightAnchors.length; i++) {
        if (allLightAnchors[i].intensity <= 0.01) continue;
        const p = allLightAnchors[i].pos;
        const dx = p[0] - cx;
        const dy = p[1] - cy;
        const dz = p[2] - cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= bestDistSq[3]) continue;
        for (let slot = 0; slot < 4; slot++) {
          if (dSq < bestDistSq[slot]) {
            for (let k = 3; k > slot; k--) {
              bestDistSq[k] = bestDistSq[k - 1];
              bestIdx[k] = bestIdx[k - 1];
            }
            bestDistSq[slot] = dSq;
            bestIdx[slot] = i;
            break;
          }
        }
      }

      const nightBoost = 0.45 + lastVisualParams.lanternGlowIntensity * 1.45;
      for (let slot = 0; slot < 4; slot++) {
        const pl = pooledLights[slot];
        const idx = bestIdx[slot];
        if (idx >= 0) {
          const src = allLightAnchors[idx];
          pl.position.set(src.pos[0], src.pos[1], src.pos[2]);
          pl.color.setHex(src.color);
          pl.intensity = src.intensity * nightBoost;
          pl.distance = src.distance;
          pl.decay = src.decay;
          pl.visible = true;
        } else {
          pl.visible = false;
          pl.intensity = 0;
        }
      }
    }

    return { treeLodRebuilt };
  };

  const warmUpScene = (r: THREE.WebGLRenderer, cam: THREE.Camera) => {
    terrain.setTreeWarmupMode(true);
    try {
      r.compile(scene, cam);
      r.render(scene, cam);
    } finally {
      terrain.setTreeWarmupMode(false);
    }
  };

  const dispose = () => {
    terrain.dispose();
    buildings.dispose();
    roads.dispose();
    snowCover.dispose();
    weatherFX.dispose();
    offeringSystem.dispose();
    cloudRetreatEnhancer.dispose();
    materials.dispose();
    skyDomeGeo.dispose();
    skyDomeMat.dispose();
    summitRingGeo.dispose();
    summitRingMat.dispose();
    for (const d of decorDisposables) d.dispose();
    envTex.dispose();
  };

  return {
    scene,
    materials,
    walkableFloorMeshes,
    lodNodes: buildings.lodNodes,
    skyDome,
    sunLight,
    moonLight,
    stats: {
      buildingCount: buildings.builtBuildingCount,
      roadCount: roads.builtRoadIds.length,
      treeCount: terrain.treeCount,
      tallTreeCount: terrain.tallTreeCount,
      maxTreeHeightMeters: terrain.maxTreeHeightMeters,
      bambooCount: terrain.bambooCount,
      rockCount: terrain.rockCount,
      r21TotalSteps: roads.r21TotalSteps,
      sl04TotalSteps: roads.sl04TotalSteps,
      walkableFloorMeshCount: walkableFloorMeshes.length,
      lodCount: buildings.lodNodes.length + terrain.treeLodBucketCount,
      lightAnchorCount: allLightAnchors.length,
      activeDynamicPointLights: 4,
    },
    setAtmosphereMode,
    setEnvironmentState,
    setCloudSeaDense,
    triggerBellVisualStrike,
    triggerRitualAnchor,
    findNearbyOfferingStation: (x: number, feetY: number, z: number) =>
      offeringSystem.findNearbyStation(x, feetY, z),
    triggerOfferingAction: (
      x: number,
      feetY: number,
      z: number,
      action: V80OfferingAction,
      deferVisual = false,
    ) => offeringSystem.triggerAction(x, feetY, z, action, deferVisual),
    revealOfferingVisual: (hallId: string, action: V80OfferingAction) =>
      offeringSystem.revealActionVisual(hallId, action),
    refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => {
      buildings.refreshPrayerPlaques(wishes);
    },
    isPointUnderRoof: (x: number, z: number) => weatherFX.isPointUnderRoof(x, z),
    getLastSolarSnapshot: () => lastSolarSnapshot,
    getLastVisualParams: () => lastVisualParams,
    consumeLightningEvent: () => {
      const ev = pendingLightningEvent;
      pendingLightningEvent = null;
      return ev;
    },
    warmUpScene,
    updateFrame,
    dispose,
  };
}
