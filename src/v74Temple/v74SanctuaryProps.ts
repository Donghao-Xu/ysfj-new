import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  createSculptedDisciple,
  createSculptedDizang,
  createSculptedGuanyin,
  createSculptedHeavenlyKing,
  createSculptedMaitreya,
  createSculptedSeatedBuddha,
  createSculptedSkanda,
} from "@/v74Temple/v74SculptedStatues";

function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = geos.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    const count = c.attributes.position.count;
    if (!c.attributes.uv) {
      c.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!c.attributes.uv1) {
      c.setAttribute(
        "uv1",
        new THREE.BufferAttribute(new Float32Array(c.attributes.uv.array as Float32Array), 2),
      );
    }
    for (const k of Object.keys(c.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv" && k !== "uv1") {
        c.deleteAttribute(k);
      }
    }
    return c;
  });
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) throw new Error("v74SanctuaryProps mergeSafe failed");
  return m;
}

export type BuiltSanctuaryInterior = {
  group: THREE.Group;
  dispose: () => void;
};

function createPedestalAndStatue({
  matStone,
  matGold,
  matWood,
  matBronze,
  matCrimson,
  baseY,
  statueZ,
  altarZ,
  cushionZ,
  variant,
}: {
  matStone: THREE.Material;
  matGold: THREE.Material;
  matWood: THREE.Material;
  matBronze: THREE.Material;
  matCrimson: THREE.Material;
  baseY: number;
  statueZ: number;
  altarZ: number;
  cushionZ: number;
  variant: "dizang" | "seated-buddha" | "medicine-buddha" | "guanyin-side" | "patriarch" | "dharma-throne";
}): { meshes: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material; name: string }> } {
  const meshes: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material; name: string }> = [];

  // Molded stone Xumi pedestal
  const ped = mergeSafe([
    box(1.8, 0.16, 1.4, 0, baseY + 0.08, statueZ),
    box(1.48, 0.24, 1.14, 0, baseY + 0.28, statueZ),
    box(1.6, 0.12, 1.24, 0, baseY + 0.46, statueZ),
  ]);
  meshes.push({ geo: ped, mat: matStone, name: `pedestal-${variant}` });

  const pedTopY = baseY + 0.52;
  let statueGeo: THREE.BufferGeometry;

  if (variant === "dizang") {
    statueGeo = createSculptedDizang(0, pedTopY, statueZ, 0.98);
  } else if (variant === "medicine-buddha") {
    statueGeo = createSculptedSeatedBuddha({
      x: 0,
      baseY: pedTopY,
      z: statueZ,
      scale: 0.98,
      pose: "medicine",
      style: "buddha",
      withMandorla: true,
    });
  } else if (variant === "guanyin-side") {
    statueGeo = createSculptedGuanyin(0, pedTopY, statueZ, 0.88);
  } else if (variant === "patriarch") {
    statueGeo = createSculptedSeatedBuddha({
      x: 0,
      baseY: pedTopY,
      z: statueZ,
      scale: 0.94,
      pose: "meditation",
      style: "monk",
      withMandorla: true,
    });
  } else if (variant === "dharma-throne") {
    // High Dharma Canopy Screen + Sculpted Sakyamuni
    const canopyWood = mergeSafe([
      box(2.4, 2.35, 0.14, 0, baseY + 1.65, statueZ - 0.58),
      box(2.52, 0.18, 1.38, 0, baseY + 2.88, statueZ - 0.02),
      box(0.14, 2.35, 0.14, -1.16, baseY + 1.65, statueZ + 0.52),
      box(0.14, 2.35, 0.14, 1.16, baseY + 1.65, statueZ + 0.52),
    ]);
    meshes.push({ geo: canopyWood, mat: matWood, name: "dharma-throne-canopy" });
    statueGeo = createSculptedSeatedBuddha({
      x: 0,
      baseY: pedTopY,
      z: statueZ,
      scale: 0.98,
      pose: "blessing",
      style: "buddha",
      withMandorla: true,
    });
  } else {
    statueGeo = createSculptedSeatedBuddha({
      x: 0,
      baseY: pedTopY,
      z: statueZ,
      scale: 0.95,
      pose: "meditation",
      style: "buddha",
      withMandorla: true,
    });
  }
  meshes.push({ geo: statueGeo, mat: matGold, name: `sculpted-statue-${variant}` });

  // Backing dark-wood screen + gold filigree inset behind main altar (except dharma-throne which has canopy)
  if (variant !== "dharma-throne") {
    const screenFrame = box(2.45, 2.4, 0.09, 0, baseY + 1.2, statueZ - 0.62);
    meshes.push({ geo: screenFrame, mat: matWood, name: `backing-screen-${variant}` });
  }

  // Carved altar table + bronze censer, candlesticks & vases + worship cushion
  const woodParts = [
    box(2.28, 0.08, 0.72, 0, baseY + 0.82, altarZ),
    box(2.04, 0.12, 0.56, 0, baseY + 0.72, altarZ),
    box(0.11, 0.78, 0.11, -0.96, baseY + 0.39, altarZ - 0.24),
    box(0.11, 0.78, 0.11, 0.96, baseY + 0.39, altarZ - 0.24),
    box(0.11, 0.78, 0.11, -0.96, baseY + 0.39, altarZ + 0.24),
    box(0.11, 0.78, 0.11, 0.96, baseY + 0.39, altarZ + 0.24),
  ];
  meshes.push({ geo: mergeSafe(woodParts), mat: matWood, name: `altar-${variant}` });

  const vessels: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.16, 0.11, 0.22, 12).toNonIndexed().translate(0, baseY + 0.97, altarZ),
    new THREE.TorusGeometry(0.15, 0.018, 6, 14).toNonIndexed().rotateX(Math.PI * 0.5).translate(0, baseY + 1.07, altarZ),
    new THREE.CylinderGeometry(0.055, 0.075, 0.25, 10).toNonIndexed().translate(-0.74, baseY + 0.985, altarZ),
    new THREE.CylinderGeometry(0.055, 0.075, 0.25, 10).toNonIndexed().translate(0.74, baseY + 0.985, altarZ),
    new THREE.CylinderGeometry(0.032, 0.055, 0.22, 8).toNonIndexed().translate(-0.42, baseY + 0.97, altarZ + 0.1),
    new THREE.CylinderGeometry(0.032, 0.055, 0.22, 8).toNonIndexed().translate(0.42, baseY + 0.97, altarZ + 0.1),
  ];
  meshes.push({
    geo: mergeSafe(vessels),
    mat: matBronze,
    name: `altar-vessels-${variant}`,
  });

  const cushion = new THREE.CylinderGeometry(0.38, 0.42, 0.07, 16).toNonIndexed();
  cushion.translate(0, baseY + 0.035, cushionZ);
  meshes.push({ geo: cushion, mat: matCrimson, name: `cushion-${variant}` });

  return { meshes };
}

/**
 * 构建 V7.4 各进殿宇内部雕刻金身佛像、镂空背光、龛台、法器与家具陈设
 */
export function buildV74HallSanctuaryProps(
  buildingId: string,
  floorOffsetY: number,
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltSanctuaryInterior {
  const group = new THREE.Group();
  group.name = `sanctuary-${buildingId}`;
  const disposables: THREE.BufferGeometry[] = [];

  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, shadow = castShadow) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  if (buildingId === "#02") {
    // 天王殿：背对背岛式雕刻佛龛（前弥勒、后韦驮）+ 四大天王分列东西两壁各持法器
    addMesh(
      mergeSafe([
        box(2.76, 0.52, 1.76, 0, floorOffsetY + 0.26, 0),
        box(2.44, 2.35, 0.14, 0, floorOffsetY + 1.68, 0),
        box(2.58, 0.16, 1.62, 0, floorOffsetY + 2.88, 0),
      ]),
      materials.base.timberDark,
      "tianwang-central-shrine-island",
    );
    addMesh(createSculptedMaitreya(0, floorOffsetY + 0.52, 0.44), materials.base.gildedGold, "tianwang-sculpted-maitreya");
    addMesh(createSculptedSkanda(0, floorOffsetY + 0.52, -0.44), materials.base.gildedGold, "tianwang-sculpted-skanda");

    const kingStone: THREE.BufferGeometry[] = [];
    const kingGold: THREE.BufferGeometry[] = [];
    const kingConfigs: Array<{ x: number; z: number; rot: number; attr: "pipa" | "sword" | "dragon" | "umbrella" }> = [
      { x: -6.2, z: 2.0, rot: Math.PI * 0.5, attr: "pipa" },
      { x: -6.2, z: -2.0, rot: Math.PI * 0.5, attr: "sword" },
      { x: 6.2, z: 2.0, rot: -Math.PI * 0.5, attr: "umbrella" },
      { x: 6.2, z: -2.0, rot: -Math.PI * 0.5, attr: "dragon" },
    ];
    for (const kc of kingConfigs) {
      kingStone.push(box(0.88, 0.48, 1.25, kc.x, floorOffsetY + 0.24, kc.z));
      kingGold.push(createSculptedHeavenlyKing(kc.x, floorOffsetY + 0.48, kc.z, kc.rot, kc.attr));
    }
    addMesh(mergeSafe(kingStone), materials.base.granite, "tianwang-four-kings-pedestals");
    addMesh(mergeSafe(kingGold), materials.base.gildedGold, "tianwang-four-kings-sculpted-statues");

    const light = new THREE.PointLight(0xffe1b5, 2.0, 14, 1.35);
    light.position.set(0, floorOffsetY + 3.0, 0.9);
    group.add(light);
  } else if (buildingId === "#05") {
    // 地藏殿：雕刻地藏王菩萨（五佛冠+九环锡杖+摩尼珠+镂空背光）
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -2.05,
      altarZ: -0.65,
      cushionZ: 0.6,
      variant: "dizang",
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);
    const light = new THREE.PointLight(0xffdfb4, 1.9, 10.5, 1.4);
    light.position.set(0, floorOffsetY + 2.6, -0.5);
    group.add(light);
  } else if (buildingId === "#20") {
    // 藏经阁：说法华盖法座 + 雕刻释迦说法像 + 六座红木经橱
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -2.2,
      altarZ: -0.6,
      cushionZ: 0.9,
      variant: "dharma-throne",
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);

    const shelves: THREE.BufferGeometry[] = [];
    const sutraPacks: THREE.BufferGeometry[] = [];
    for (const sx of [-5.8, 5.8] as const) {
      for (const sz of [-2.4, 0.4] as const) {
        shelves.push(box(0.75, 2.8, 2.1, sx, floorOffsetY + 1.4, sz));
        for (let lv = 0; lv < 3; lv++) {
          sutraPacks.push(box(0.45, 0.24, 1.7, sx, floorOffsetY + 0.72 + lv * 0.72, sz));
        }
      }
    }
    for (const bx of [-3.6, 3.6] as const) {
      shelves.push(box(2.2, 2.8, 0.72, bx, floorOffsetY + 1.4, -3.2));
      for (let lv = 0; lv < 3; lv++) {
        sutraPacks.push(box(1.8, 0.24, 0.42, bx, floorOffsetY + 0.72 + lv * 0.72, -3.2));
      }
    }
    addMesh(mergeSafe(shelves), materials.base.timberDark, "library-sutra-shelves");
    addMesh(mergeSafe(sutraPacks), materials.base.gildedGold, "library-sutra-scrolls", false);
    const light = new THREE.PointLight(0xffe1b5, 2.2, 14, 1.35);
    light.position.set(0, floorOffsetY + 3.2, -0.4);
    group.add(light);
  } else if (buildingId === "#13") {
    // 禅修堂：主佛龛 + 两排整洁禅修蒲团与木鱼矮几
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -1.85,
      altarZ: -0.65,
      cushionZ: 0.45,
      variant: "seated-buddha",
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);
    const cushions: THREE.BufferGeometry[] = [];
    for (const cx of [-3.3, -2.1, 2.1, 3.3]) {
      for (const cz of [-1.2, 0.4, 1.8]) {
        const c = new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed();
        c.translate(cx, floorOffsetY + 0.04, cz);
        cushions.push(c);
      }
    }
    addMesh(mergeSafe(cushions), materials.base.timberCrimson, "chanxiu-meditation-cushions", false);
    const light = new THREE.PointLight(0xffdfb4, 1.5, 10, 1.5);
    light.position.set(0, floorOffsetY + 2.4, -0.4);
    group.add(light);
  } else if (buildingId === "#14") {
    // 五观堂（斋堂）：长列素斋原木长桌、条凳与斋碗
    const tables: THREE.BufferGeometry[] = [];
    const bowls: THREE.BufferGeometry[] = [];
    for (const tx of [-3.8, -2.1, 2.1, 3.8]) {
      tables.push(
        box(0.76, 0.07, 4.4, tx, floorOffsetY + 0.74, 0),
        box(0.1, 0.72, 0.1, tx, floorOffsetY + 0.36, -1.9),
        box(0.1, 0.72, 0.1, tx, floorOffsetY + 0.36, 1.9),
        box(0.3, 0.42, 4.2, tx - 0.58, floorOffsetY + 0.21, 0),
        box(0.3, 0.42, 4.2, tx + 0.58, floorOffsetY + 0.21, 0),
      );
      for (const bz of [-1.5, -0.5, 0.5, 1.5]) {
        bowls.push(new THREE.CylinderGeometry(0.08, 0.04, 0.06, 10).toNonIndexed().translate(tx, floorOffsetY + 0.8, bz));
      }
    }
    addMesh(mergeSafe(tables), materials.base.timberDark, "refectory-long-tables");
    addMesh(mergeSafe(bowls), materials.base.bronze, "refectory-bowls", false);
    const light = new THREE.PointLight(0xffdfb4, 1.5, 11, 1.5);
    light.position.set(0, floorOffsetY + 2.5, 0);
    group.add(light);
  } else if (buildingId === "#16") {
    // 罗汉堂：雕刻主佛座 + 两侧六尊雕刻罗汉立像列龛
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -1.9,
      altarZ: -0.6,
      cushionZ: 0.6,
      variant: "seated-buddha",
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);
    const arhatPedestals: THREE.BufferGeometry[] = [];
    const arhatGold: THREE.BufferGeometry[] = [];
    for (const sx of [-4.4, 4.4]) {
      for (const sz of [-1.8, 0.0, 1.8]) {
        arhatPedestals.push(box(0.75, 0.55, 0.75, sx, floorOffsetY + 0.275, sz));
        arhatGold.push(createSculptedDisciple(sx, floorOffsetY + 0.55, sz, 0.78, sx < 0 ? Math.PI * 0.42 : -Math.PI * 0.42));
      }
    }
    addMesh(mergeSafe(arhatPedestals), materials.base.granite, "arhat-pedestals");
    addMesh(mergeSafe(arhatGold), materials.base.gildedGold, "arhat-sculpted-statues");
    const light = new THREE.PointLight(0xffdfb4, 1.75, 11, 1.45);
    light.position.set(0, floorOffsetY + 2.6, -0.4);
    group.add(light);
  } else if (buildingId === "#23") {
    // 莲池水榭：临水紫檀茶几、青铜茶壶茶盏与两侧长椅
    const furniture = mergeSafe([
      box(1.5, 0.07, 0.9, 0, floorOffsetY + 0.56, 0),
      box(0.1, 0.54, 0.1, -0.62, floorOffsetY + 0.27, -0.34),
      box(0.1, 0.54, 0.1, 0.62, floorOffsetY + 0.27, -0.34),
      box(0.1, 0.54, 0.1, -0.62, floorOffsetY + 0.27, 0.34),
      box(0.1, 0.54, 0.1, 0.62, floorOffsetY + 0.27, 0.34),
      box(2.2, 0.42, 0.48, 0, floorOffsetY + 0.21, -1.35),
      box(2.2, 0.42, 0.48, 0, floorOffsetY + 0.21, 1.35),
    ]);
    addMesh(furniture, materials.base.timberDark, "waterside-tea-furniture");
    const teaSet = mergeSafe([
      new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10).toNonIndexed().translate(0, floorOffsetY + 0.665, 0),
      new THREE.CylinderGeometry(0.035, 0.025, 0.045, 8).toNonIndexed().translate(-0.24, floorOffsetY + 0.618, 0.1),
      new THREE.CylinderGeometry(0.035, 0.025, 0.045, 8).toNonIndexed().translate(0.24, floorOffsetY + 0.618, -0.1),
    ]);
    addMesh(teaSet, materials.base.bronze, "waterside-tea-set", false);
  } else if (buildingId === "#24") {
    // 灵云宝塔首层塔心雕刻金像与暖灯
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -0.65,
      altarZ: 0.25,
      cushionZ: 1.0,
      variant: "seated-buddha",
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);
    const light = new THREE.PointLight(0xffdfb4, 1.65, 8, 1.5);
    light.position.set(0, floorOffsetY + 2.35, 0.1);
    group.add(light);
  } else {
    // #06 祖师殿 (patriarch), #08 药师殿 (medicine-buddha), #07 伽蓝殿 / #15 客堂 / #17 云水客寮 / #21 方丈室 / #22 戒堂
    const variant =
      buildingId === "#08"
        ? "medicine-buddha"
        : buildingId === "#06"
          ? "patriarch"
          : "seated-buddha";
    const built = createPedestalAndStatue({
      matStone: materials.base.granite,
      matGold: materials.base.gildedGold,
      matWood: materials.base.timberDark,
      matBronze: materials.base.bronze,
      matCrimson: materials.base.timberCrimson,
      baseY: floorOffsetY,
      statueZ: -1.85,
      altarZ: -0.62,
      cushionZ: 0.58,
      variant,
    });
    for (const item of built.meshes) addMesh(item.geo, item.mat, item.name);
    const light = new THREE.PointLight(0xffdfb4, 1.6, 9.5, 1.45);
    light.position.set(0, floorOffsetY + 2.35, -0.4);
    group.add(light);
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
