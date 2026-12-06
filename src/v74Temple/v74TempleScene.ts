import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  V74_CLOUD_PLATFORM,
  V74_LOTUS_POND,
  findV74BuildingById,
  type V74BuildingId,
} from "@/v74Temple/v74BaselineData";
import { buildV74AllBuildings } from "@/v74Temple/v74BuildingBuilder";
import {
  createV74MaterialPool,
  type V74MaterialPool,
} from "@/v74Temple/v74Materials";
import { buildV74RoadNetwork } from "@/v74Temple/v74RoadBuilder";
import { buildV74TerrainAndNature } from "@/v74Temple/v74TerrainBuilder";
import { buildV80CloudRetreatEnhancer } from "@/v80CloudRetreat/v80CloudRetreatEnhancer";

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
    actionLabel: "叩击晨钟",
    buildingId: "#12",
    pos: [15.5, 0.24, 38.0],
    radius: 5.5,
    feedbackText: "钟声清越，声闻十方：愿山林安泰、身心清净。",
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
    pos: [0.0, 0.42, 26.8],
    radius: 4.5,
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
    pos: [-21.5, 0.44, -14.5],
    radius: 5.5,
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
    id: "v74-library-sutra",
    title: "重楼藏经阁 · 阅经礼卷",
    actionLabel: "开启藏经阅览",
    buildingId: "#20",
    pos: [0.0, 1.64, -48.0],
    radius: 6.5,
    feedbackText: "登北上院藏经高阁，红木经橱陈列汉传佛典，敬请展卷静阅。",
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

function playTempleTone(tone: V74InteractionAnchor["tone"]) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.connect(ctx.destination);

    if (tone === "drum") {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(112, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.65);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.88);
    } else if (tone === "bell") {
      const freqs = [220, 441.5, 663];
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 2.45);
      }
    } else {
      const freqs = tone === "meditate" ? [396, 594] : [528, 792];
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 1.55);
      }
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2600);
  } catch {
    // Ignore blocked audio contexts cleanly
  }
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
  setCloudSeaDense: (dense: boolean) => void;
  triggerRitualAnchor: (anchor: V74InteractionAnchor) => string;
  refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => void;
  updateFrame: (
    elapsedSec: number,
    camera: THREE.Camera,
    lodEnabled: boolean,
  ) => void;
  dispose: () => void;
};

export function buildV74TempleScene({
  renderer,
  castShadow,
}: {
  renderer: THREE.WebGLRenderer;
  castShadow: boolean;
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

  // Shared materials & full domain assemblies
  const materials = createV74MaterialPool(renderer.capabilities.getMaxAnisotropy());
  const terrain = buildV74TerrainAndNature(materials, castShadow);
  const buildings = buildV74AllBuildings(materials, castShadow);
  const roads = buildV74RoadNetwork(materials, castShadow);

  scene.add(terrain.group);
  scene.add(buildings.group);
  scene.add(roads.group);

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

    // Twin octagonal Sutra Pillars (石刻经幢) in forecourt at [±5.5, 0, 41.8]
    for (const sx of [-5.5, 5.5] as const) {
      stoneParts.push(
        new THREE.BoxGeometry(0.95, 0.24, 0.95).toNonIndexed().translate(sx, 0.12, 41.8),
        new THREE.CylinderGeometry(0.32, 0.38, 0.34, 8).toNonIndexed().translate(sx, 0.41, 41.8),
        new THREE.CylinderGeometry(0.24, 0.27, 1.55, 8).toNonIndexed().translate(sx, 1.35, 41.8),
        new THREE.ConeGeometry(0.46, 0.36, 8).toNonIndexed().translate(sx, 2.3, 41.8),
      );
      goldParts.push(
        new THREE.SphereGeometry(0.11, 10, 8).toNonIndexed().translate(sx, 2.55, 41.8),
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

    // Twin Merit Steles (功德碑) on Upper Dharma Terrace at [±9.8, 1.2, -40.5]
    for (const mx of [-9.8, 9.8] as const) {
      stoneParts.push(
        new THREE.BoxGeometry(1.1, 0.36, 0.68).toNonIndexed().translate(mx, 1.38, -40.5),
        new THREE.BoxGeometry(0.78, 1.45, 0.22).toNonIndexed().translate(mx, 2.28, -40.5),
        new THREE.CylinderGeometry(0.42, 0.42, 0.24, 12).toNonIndexed().rotateX(Math.PI * 0.5).translate(mx, 3.04, -40.5),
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

  // Pooled dynamic interior/summit point-light rig (replaces 20 static PointLights with <=2 nearest active lights)
  const pooledLights = [
    new THREE.PointLight(0xffdfb4, 0, 14, 1.4),
    new THREE.PointLight(0xffdfb4, 0, 14, 1.4),
  ];
  for (const pl of pooledLights) {
    pl.visible = false;
    scene.add(pl);
  }

  let cloudSeaDense = false;
  let currentCloudTintHex = 0xf6f8fb;
  let lastElapsedSec = 0;
  let lastLightUpdateElapsed = -10;

  const setAtmosphereMode = (mode: V74AtmosphereMode) => {
    if (mode === "sunrise") {
      skyDomeMat.uniforms.uZenith.value.setHex(0x4b6488);
      skyDomeMat.uniforms.uMidSky.value.setHex(0xc9a38d);
      skyDomeMat.uniforms.uHorizon.value.setHex(0xf3cba1);
      skyDomeMat.uniforms.uSunDir.value.set(38, 16, -24).normalize();
      skyDomeMat.uniforms.uSunGlow.value.setHex(0xffc987);
      sunLight.position.set(42, 22, -26);
      sunLight.color.setHex(0xffcfa0);
      sunLight.intensity = 2.05;
      hemiLight.color.setHex(0xeed7c6);
      hemiLight.intensity = 0.85;
      fog.color.setHex(0xe5cdb8);
      fog.density = cloudSeaDense ? 0.0038 : 0.0029;
      (scene.background as THREE.Color).setHex(0xe5cdb8);
      currentCloudTintHex = 0xffe6cc;
    } else if (mode === "sunset") {
      skyDomeMat.uniforms.uZenith.value.setHex(0x3a4a6e);
      skyDomeMat.uniforms.uMidSky.value.setHex(0xb0756b);
      skyDomeMat.uniforms.uHorizon.value.setHex(0xec9e6c);
      skyDomeMat.uniforms.uSunDir.value.set(-42, 13, -18).normalize();
      skyDomeMat.uniforms.uSunGlow.value.setHex(0xff9c5c);
      sunLight.position.set(-46, 18, -22);
      sunLight.color.setHex(0xffa970);
      sunLight.intensity = 1.95;
      hemiLight.color.setHex(0xdcb8b0);
      hemiLight.intensity = 0.76;
      fog.color.setHex(0xd6a88f);
      fog.density = cloudSeaDense ? 0.0037 : 0.0028;
      (scene.background as THREE.Color).setHex(0xd6a88f);
      currentCloudTintHex = 0xffcfb0;
    } else {
      skyDomeMat.uniforms.uZenith.value.setHex(0x527496);
      skyDomeMat.uniforms.uMidSky.value.setHex(0x9fb8c9);
      skyDomeMat.uniforms.uHorizon.value.setHex(0xd7dad2);
      skyDomeMat.uniforms.uSunDir.value.set(24, 34, 18).normalize();
      skyDomeMat.uniforms.uSunGlow.value.setHex(0xffe7bd);
      sunLight.position.set(34, 52, 22);
      sunLight.color.setHex(0xffe9c6);
      sunLight.intensity = 2.2;
      hemiLight.color.setHex(0xd4e5f5);
      hemiLight.intensity = 0.9;
      fog.color.setHex(0xc8cfd3);
      fog.density = cloudSeaDense ? 0.0036 : 0.0027;
      (scene.background as THREE.Color).setHex(0xc8cfd3);
      currentCloudTintHex = 0xf6f8fb;
    }
    terrain.updateCloudShaderTime(lastElapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.setAtmosphereMode(mode);
  };

  const setCloudSeaDense = (dense: boolean) => {
    cloudSeaDense = dense;
    for (const cm of terrain.cloudSeaMeshes) {
      const baseY = typeof cm.userData.baseY === "number" ? cm.userData.baseY : cm.position.y;
      cm.position.y = baseY + (dense ? 1.4 : 0);
    }
    terrain.updateCloudShaderTime(lastElapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.setCloudSeaDense(dense);
    fog.density = dense ? 0.0037 : 0.0028;
  };

  const triggerRitualAnchor = (anchor: V74InteractionAnchor): string => {
    playTempleTone(anchor.tone);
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
    lastElapsedSec = elapsedSec;
    skyDome.position.set(camera.position.x, camera.position.y * 0.4, camera.position.z);

    terrain.updateCloudShaderTime(elapsedSec, cloudSeaDense, currentCloudTintHex);
    cloudRetreatEnhancer.update(elapsedSec);
    buildings.updatePrayerPavilion(elapsedSec);

    // Gentle pulse on summit meditation ring
    summitRingMat.opacity = 0.34 + 0.14 * Math.sin(elapsedSec * 1.4);

    terrain.updateTreeLod(camera, lodEnabled);

    if (lodEnabled) {
      for (const lod of buildings.lodNodes) {
        lod.update(camera);
      }
    }

    // Update 2 nearest pooled interior/summit lights (throttled ~12 Hz, zero allocations)
    if (elapsedSec - lastLightUpdateElapsed >= 0.085 && buildings.lightAnchors.length > 0) {
      lastLightUpdateElapsed = elapsedSec;
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      let best0Idx = -1;
      let best0DistSq = 36 * 36;
      let best1Idx = -1;
      let best1DistSq = 36 * 36;

      const anchors = buildings.lightAnchors;
      for (let i = 0; i < anchors.length; i++) {
        const p = anchors[i].pos;
        const dx = p[0] - cx;
        const dy = p[1] - cy;
        const dz = p[2] - cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < best0DistSq) {
          best1DistSq = best0DistSq;
          best1Idx = best0Idx;
          best0DistSq = dSq;
          best0Idx = i;
        } else if (dSq < best1DistSq) {
          best1DistSq = dSq;
          best1Idx = i;
        }
      }

      const picks = [best0Idx, best1Idx];
      for (let slot = 0; slot < 2; slot++) {
        const pl = pooledLights[slot];
        const idx = picks[slot];
        if (idx >= 0) {
          const src = anchors[idx];
          pl.position.set(src.pos[0], src.pos[1], src.pos[2]);
          pl.color.setHex(src.color);
          pl.intensity = src.intensity;
          pl.distance = src.distance;
          pl.decay = src.decay;
          pl.visible = true;
        } else {
          pl.visible = false;
          pl.intensity = 0;
        }
      }
    }
  };

  const dispose = () => {
    terrain.dispose();
    buildings.dispose();
    roads.dispose();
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
      lightAnchorCount: buildings.lightAnchors.length,
      activeDynamicPointLights: 2,
    },
    setAtmosphereMode,
    setCloudSeaDense,
    triggerRitualAnchor,
    refreshPrayerPlaques: (wishes: readonly V80PrayerWishItem[]) => {
      buildings.refreshPrayerPlaques(wishes);
    },
    updateFrame,
    dispose,
  };
}
