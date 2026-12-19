import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import {
  buildV80StatueLOD,
  type V80StatueArchetypeId,
} from "@/v80Statues/v80TempleStatues";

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

export type SanctuaryLightAnchor = {
  localPos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
  decay: number;
};

export type BuiltSanctuaryInterior = {
  group: THREE.Group;
  lodNodes: THREE.LOD[];
  lightAnchors: SanctuaryLightAnchor[];
  dispose: () => void;
};

function addPedestalBackingAndAltar({
  group,
  materials,
  castShadow,
  disposables,
  lodNodes,
  baseY,
  statueZ,
  altarZ,
  cushionZ,
  archetype,
  scale = 0.96,
  withDharmaCanopy = false,
}: {
  group: THREE.Group;
  materials: V74MaterialPool;
  castShadow: boolean;
  disposables: THREE.BufferGeometry[];
  lodNodes: THREE.LOD[];
  baseY: number;
  statueZ: number;
  altarZ: number;
  cushionZ: number;
  archetype: V80StatueArchetypeId;
  scale?: number;
  withDharmaCanopy?: boolean;
}): void {
  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, shadow = castShadow) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const ped = mergeSafe([
    box(1.84, 0.16, 1.44, 0, baseY + 0.08, statueZ),
    box(1.5, 0.24, 1.16, 0, baseY + 0.28, statueZ),
    box(1.62, 0.12, 1.26, 0, baseY + 0.46, statueZ),
  ]);
  addMesh(ped, materials.interiorGranite, `pedestal-${archetype}`);

  const pedTopY = baseY + 0.52;
  const statueLod = buildV80StatueLOD({
    archetype,
    pos: [0, pedTopY, statueZ],
    scale,
    mats: materials.statues,
    castShadow,
    disposables,
    name: `v80-statue-${archetype}`,
  });
  group.add(statueLod);
  lodNodes.push(statueLod);

  if (withDharmaCanopy) {
    const canopyWood = mergeSafe([
      box(2.4, 2.35, 0.14, 0, baseY + 1.65, statueZ - 0.58),
      box(2.52, 0.18, 1.38, 0, baseY + 2.88, statueZ - 0.02),
      box(0.14, 2.35, 0.14, -1.16, baseY + 1.65, statueZ + 0.52),
      box(0.14, 2.35, 0.14, 1.16, baseY + 1.65, statueZ + 0.52),
    ]);
    addMesh(canopyWood, materials.base.timberDark, "dharma-throne-canopy");
  } else {
    addMesh(
      box(2.45, 2.4, 0.09, 0, baseY + 1.2, statueZ - 0.62),
      materials.base.timberDark,
      `backing-screen-${archetype}`,
    );
  }

  const woodParts = [
    box(2.28, 0.08, 0.72, 0, baseY + 0.82, altarZ),
    box(2.04, 0.12, 0.56, 0, baseY + 0.72, altarZ),
    box(0.11, 0.78, 0.11, -0.96, baseY + 0.39, altarZ - 0.24),
    box(0.11, 0.78, 0.11, 0.96, baseY + 0.39, altarZ - 0.24),
    box(0.11, 0.78, 0.11, -0.96, baseY + 0.39, altarZ + 0.24),
    box(0.11, 0.78, 0.11, 0.96, baseY + 0.39, altarZ + 0.24),
  ];
  addMesh(mergeSafe(woodParts), materials.base.timberDark, `altar-${archetype}`);

  const vessels: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.16, 0.11, 0.22, 12).toNonIndexed().translate(0, baseY + 0.97, altarZ),
    new THREE.TorusGeometry(0.15, 0.018, 6, 14).toNonIndexed().rotateX(Math.PI * 0.5).translate(0, baseY + 1.07, altarZ),
    new THREE.CylinderGeometry(0.055, 0.075, 0.25, 10).toNonIndexed().translate(-0.74, baseY + 0.985, altarZ),
    new THREE.CylinderGeometry(0.055, 0.075, 0.25, 10).toNonIndexed().translate(0.74, baseY + 0.985, altarZ),
    new THREE.CylinderGeometry(0.032, 0.055, 0.22, 8).toNonIndexed().translate(-0.42, baseY + 0.97, altarZ + 0.1),
    new THREE.CylinderGeometry(0.032, 0.055, 0.22, 8).toNonIndexed().translate(0.42, baseY + 0.97, altarZ + 0.1),
  ];
  addMesh(mergeSafe(vessels), materials.base.bronze, `altar-vessels-${archetype}`);

  const cushion = new THREE.CylinderGeometry(0.38, 0.42, 0.07, 16).toNonIndexed();
  cushion.translate(0, baseY + 0.035, cushionZ);
  addMesh(cushion, materials.base.timberCrimson, `cushion-${archetype}`, false);
}

const HALL_UNIQUE_ARCHETYPE: Record<string, { archetype: V80StatueArchetypeId; scale: number }> = {
  "#05": { archetype: "dizang-staff-pearl", scale: 0.98 },
  "#06": { archetype: "bodhidharma-patriarch", scale: 0.96 },
  "#07": { archetype: "guangong-sangharama", scale: 0.96 },
  "#08": { archetype: "bhaisajyaguru-medicine", scale: 0.98 },
  "#13": { archetype: "chan-sandalwood-buddha", scale: 0.95 },
  "#15": { archetype: "guanyin-willow-vase", scale: 0.88 },
  "#17": { archetype: "amitabha-welcoming", scale: 0.86 },
  "#20": { archetype: "vairocana-dharmachakra", scale: 1.02 },
  "#21": { archetype: "manjusri-wisdom", scale: 0.92 },
  "#22": { archetype: "amitabha-welcoming", scale: 0.94 },
  "#24": { archetype: "pagoda-five-wisdom", scale: 0.92 },
};

/**
 * 构建 V8.0 各殿专属多材质高精佛像、法器、镂空背光与禅室内坛陈设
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
  const lodNodes: THREE.LOD[] = [];
  const lightAnchors: SanctuaryLightAnchor[] = [];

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
    // 天王殿：前弥勒（布袋念珠） + 后韦驮（金甲降魔杵） + 四大天王（琵琶/宝剑/宝伞/金龙宝珠）
    addMesh(
      mergeSafe([
        box(2.76, 0.52, 1.76, 0, floorOffsetY + 0.26, 0),
        box(2.44, 2.35, 0.14, 0, floorOffsetY + 1.68, 0),
        box(2.58, 0.16, 1.62, 0, floorOffsetY + 2.88, 0),
      ]),
      materials.base.timberDark,
      "tianwang-central-shrine-island",
    );

    const maitreyaLod = buildV80StatueLOD({
      archetype: "maitreya-budai",
      pos: [0, floorOffsetY + 0.52, 0.44],
      scale: 0.98,
      mats: materials.statues,
      castShadow,
      disposables,
      name: "tianwang-maitreya-v80",
    });
    const skandaLod = buildV80StatueLOD({
      archetype: "skanda-guardian",
      pos: [0, floorOffsetY + 0.52, -0.44],
      rotY: Math.PI,
      scale: 0.98,
      mats: materials.statues,
      castShadow,
      disposables,
      name: "tianwang-skanda-v80",
    });
    group.add(maitreyaLod, skandaLod);
    lodNodes.push(maitreyaLod, skandaLod);

    const kingStone: THREE.BufferGeometry[] = [];
    const kingConfigs: Array<{
      x: number;
      z: number;
      rot: number;
      arch: "king-pipa" | "king-sword" | "king-dragon" | "king-umbrella";
    }> = [
      { x: -8.35, z: 2.1, rot: Math.PI * 0.5, arch: "king-pipa" },
      { x: -8.35, z: -2.1, rot: Math.PI * 0.5, arch: "king-sword" },
      { x: 8.35, z: 2.1, rot: -Math.PI * 0.5, arch: "king-umbrella" },
      { x: 8.35, z: -2.1, rot: -Math.PI * 0.5, arch: "king-dragon" },
    ];
    for (const kc of kingConfigs) {
      kingStone.push(box(0.88, 0.48, 1.25, kc.x, floorOffsetY + 0.24, kc.z));
      const kingLod = buildV80StatueLOD({
        archetype: kc.arch,
        pos: [kc.x, floorOffsetY + 0.48, kc.z],
        rotY: kc.rot,
        scale: 1.0,
        mats: materials.statues,
        castShadow,
        disposables,
        name: `tianwang-${kc.arch}`,
      });
      group.add(kingLod);
      lodNodes.push(kingLod);
    }
    addMesh(mergeSafe(kingStone), materials.interiorGranite, "tianwang-four-kings-pedestals");

    lightAnchors.push({
      localPos: [0, floorOffsetY + 3.4, 0.9],
      color: 0xffe1b5,
      intensity: 2.15,
      distance: 16,
      decay: 1.35,
    });
  } else if (buildingId === "#14") {
    // 五观堂（斋堂）：长列素斋原木长桌、条凳与斋碗（V8.2.1 优化桌列间距：中轴净宽 2.84m，行间通道 1.24m）
    const tables: THREE.BufferGeometry[] = [];
    const bowls: THREE.BufferGeometry[] = [];
    for (const tx of [-4.85, -2.15, 2.15, 4.85]) {
      tables.push(
        box(0.76, 0.07, 5.2, tx, floorOffsetY + 0.74, 0),
        box(0.1, 0.72, 0.1, tx, floorOffsetY + 0.36, -2.2),
        box(0.1, 0.72, 0.1, tx, floorOffsetY + 0.36, 2.2),
        box(0.3, 0.42, 5.0, tx - 0.58, floorOffsetY + 0.21, 0),
        box(0.3, 0.42, 5.0, tx + 0.58, floorOffsetY + 0.21, 0),
      );
      for (const bz of [-1.8, -0.6, 0.6, 1.8]) {
        bowls.push(new THREE.CylinderGeometry(0.08, 0.04, 0.06, 10).toNonIndexed().translate(tx, floorOffsetY + 0.8, bz));
      }
    }
    addMesh(mergeSafe(tables), materials.base.timberDark, "refectory-long-tables");
    addMesh(mergeSafe(bowls), materials.base.bronze, "refectory-bowls", false);
    lightAnchors.push({
      localPos: [0, floorOffsetY + 2.5, 0],
      color: 0xffdfb4,
      intensity: 1.5,
      distance: 11,
      decay: 1.5,
    });
  } else if (buildingId === "#23") {
    // 莲池水榭：临水紫檀茶几、青铜茶壶茶盏与北侧及东西环座长椅（正门入口完全留空）
    const furniture = mergeSafe([
      box(1.4, 0.07, 0.85, 0, floorOffsetY + 0.56, -0.1),
      box(0.1, 0.54, 0.1, -0.58, floorOffsetY + 0.27, -0.42),
      box(0.1, 0.54, 0.1, 0.58, floorOffsetY + 0.27, -0.42),
      box(0.1, 0.54, 0.1, -0.58, floorOffsetY + 0.27, 0.22),
      box(0.1, 0.54, 0.1, 0.58, floorOffsetY + 0.27, 0.22),
      box(2.2, 0.42, 0.48, 0, floorOffsetY + 0.21, -1.4),
      box(0.48, 0.42, 1.8, -1.45, floorOffsetY + 0.21, -0.1),
      box(0.48, 0.42, 1.8, 1.45, floorOffsetY + 0.21, -0.1),
    ]);
    addMesh(furniture, materials.base.timberDark, "waterside-tea-furniture");
    const teaSet = mergeSafe([
      new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10).toNonIndexed().translate(0, floorOffsetY + 0.665, -0.1),
      new THREE.CylinderGeometry(0.035, 0.025, 0.045, 8).toNonIndexed().translate(-0.24, floorOffsetY + 0.618, 0.0),
      new THREE.CylinderGeometry(0.035, 0.025, 0.045, 8).toNonIndexed().translate(0.24, floorOffsetY + 0.618, -0.2),
    ]);
    addMesh(teaSet, materials.base.bronze, "waterside-tea-set", false);
  } else if (buildingId === "#16") {
    // 罗汉堂：主佛座 + 6 尊姿容各异、各执不同法器的精雕罗汉立像（V8.2.1 外拓至 ±5.35m 留宽朗拜佛空间）
    addPedestalBackingAndAltar({
      group,
      materials,
      castShadow,
      disposables,
      lodNodes,
      baseY: floorOffsetY,
      statueZ: -2.95,
      altarZ: -1.45,
      cushionZ: 0.15,
      archetype: "shakyamuni-abhaya",
      scale: 0.96,
    });

    const arhatPedestals: THREE.BufferGeometry[] = [];
    const arhatPlacements: Array<{ x: number; z: number; rotY: number; arch: V80StatueArchetypeId }> = [
      { x: -5.35, z: -2.45, rotY: Math.PI * 0.42, arch: "arhat-dragon-tamer" },
      { x: -5.35, z: -0.25, rotY: Math.PI * 0.48, arch: "arhat-long-brow" },
      { x: -5.35, z: 1.95, rotY: Math.PI * 0.56, arch: "arhat-stupa-bearer" },
      { x: 5.35, z: -2.45, rotY: -Math.PI * 0.42, arch: "arhat-tiger-tamer" },
      { x: 5.35, z: -0.25, rotY: -Math.PI * 0.48, arch: "arhat-sutra-reader" },
      { x: 5.35, z: 1.95, rotY: -Math.PI * 0.56, arch: "arhat-alms-bowl" },
    ];
    for (const ap of arhatPlacements) {
      arhatPedestals.push(box(0.76, 0.55, 0.76, ap.x, floorOffsetY + 0.275, ap.z));
      const aLod = buildV80StatueLOD({
        archetype: ap.arch,
        pos: [ap.x, floorOffsetY + 0.55, ap.z],
        rotY: ap.rotY,
        scale: 0.82,
        mats: materials.statues,
        castShadow,
        disposables,
        name: `arhat-${ap.arch}`,
      });
      group.add(aLod);
      lodNodes.push(aLod);
    }
    addMesh(mergeSafe(arhatPedestals), materials.interiorGranite, "arhat-pedestals");

    lightAnchors.push({
      localPos: [0, floorOffsetY + 2.9, -0.4],
      color: 0xffdfb4,
      intensity: 1.9,
      distance: 13,
      decay: 1.4,
    });
  } else {
    // Dedicated unique V8.0 archetypes for #05, #06, #07, #08, #13, #15, #17, #20, #21, #22, #24
    const cfg = HALL_UNIQUE_ARCHETYPE[buildingId] ?? { archetype: "shakyamuni-abhaya", scale: 0.94 };
    const isLibrary = buildingId === "#20";
    const isPagoda = buildingId === "#24";
    const isMeditationHall = buildingId === "#13";
    const deepHall =
      buildingId === "#05" ||
      buildingId === "#08" ||
      buildingId === "#15" ||
      buildingId === "#17" ||
      buildingId === "#21" ||
      buildingId === "#22";

    const statueZ = isPagoda ? -1.75 : isLibrary ? -3.55 : deepHall || isMeditationHall ? -2.95 : -2.65;
    const altarZ = isPagoda ? -0.55 : isLibrary ? -1.85 : deepHall || isMeditationHall ? -1.45 : -1.25;
    const cushionZ = isPagoda ? 0.55 : isLibrary ? -0.15 : 0.15;

    addPedestalBackingAndAltar({
      group,
      materials,
      castShadow,
      disposables,
      lodNodes,
      baseY: floorOffsetY,
      statueZ,
      altarZ,
      cushionZ,
      archetype: cfg.archetype,
      scale: cfg.scale,
      withDharmaCanopy: isLibrary,
    });

    if (isLibrary) {
      const caseFrames: THREE.BufferGeometry[] = [];
      const sutraFolios: THREE.BufferGeometry[] = [];
      const sutraCrimsonBinds: THREE.BufferGeometry[] = [];
      const sutraGiltScrolls: THREE.BufferGeometry[] = [];

      const addBookcase = (cx: number, cz: number, facingAlongX: boolean) => {
        const w = facingAlongX ? 0.68 : 2.15;
        const d = facingAlongX ? 2.15 : 0.68;
        const hw = w * 0.5;
        const hd = d * 0.5;
        const totalH = 2.86;
        // Plinth cabinet base & overhanging cornice top
        caseFrames.push(
          box(w + 0.06, 0.36, d + 0.06, cx, floorOffsetY + 0.18, cz),
          box(w + 0.14, 0.12, d + 0.14, cx, floorOffsetY + totalH - 0.06, cz),
        );
        // Back panel & 4 corner posts
        if (facingAlongX) {
          const backSign = cx < 0 ? -1 : 1;
          caseFrames.push(
            box(0.06, totalH - 0.42, d - 0.04, cx + backSign * (hw - 0.03), floorOffsetY + 1.56, cz),
          );
        } else {
          caseFrames.push(
            box(w - 0.04, totalH - 0.42, 0.06, cx, floorOffsetY + 1.56, cz - hd + 0.03),
          );
        }
        for (const px of [-hw + 0.045, hw - 0.045]) {
          for (const pz of [-hd + 0.045, hd - 0.045]) {
            caseFrames.push(box(0.08, totalH - 0.4, 0.08, cx + px, floorOffsetY + 1.56, cz + pz));
          }
        }
        // 4 open shelf boards + cloth-bound sutra folio stacks & scroll tubes
        const shelfYs = [0.42, 1.0, 1.58, 2.16];
        for (let lv = 0; lv < shelfYs.length; lv++) {
          const sy = floorOffsetY + shelfYs[lv];
          caseFrames.push(box(w - 0.04, 0.05, d - 0.04, cx, sy, cz));
          const span = 1.72;
          const bays = 4;
          for (let b = 0; b < bays; b++) {
            const offset = -span * 0.5 + (b + 0.5) * (span / bays);
            const bx = facingAlongX ? cx : cx + offset;
            const bz = facingAlongX ? cz + offset : cz;
            if ((lv + b) % 3 === 2) {
              // Rolled sutra scrolls laid across bay
              for (let r = 0; r < 3; r++) {
                const sc = new THREE.CylinderGeometry(0.042, 0.042, 0.34, 8).toNonIndexed();
                sc.rotateX(facingAlongX ? 0 : Math.PI * 0.5);
                sc.rotateZ(facingAlongX ? Math.PI * 0.5 : 0);
                const lat = (r - 1) * 0.095;
                sc.translate(
                  facingAlongX ? bx : bx + lat,
                  sy + 0.068 + (r === 1 ? 0.065 : 0),
                  facingAlongX ? bz + lat : bz,
                );
                sutraGiltScrolls.push(sc);
              }
            } else {
              // Stacked thread-bound folio box sets (线装函套)
              const stackH = 0.28 + ((lv * 2 + b) % 3) * 0.05;
              const fw = facingAlongX ? 0.36 : 0.34;
              const fd = facingAlongX ? 0.34 : 0.36;
              sutraFolios.push(box(fw, stackH, fd, bx, sy + 0.025 + stackH * 0.5, bz));
              sutraCrimsonBinds.push(
                box(
                  facingAlongX ? 0.04 : fw * 0.86,
                  stackH * 0.88,
                  facingAlongX ? fd * 0.86 : 0.04,
                  facingAlongX ? bx + (cx < 0 ? fw * 0.48 : -fw * 0.48) : bx,
                  sy + 0.025 + stackH * 0.5,
                  facingAlongX ? bz : bz + fd * 0.48,
                ),
              );
              sutraGiltScrolls.push(
                box(
                  facingAlongX ? 0.018 : 0.14,
                  0.09,
                  facingAlongX ? 0.14 : 0.018,
                  facingAlongX ? bx + (cx < 0 ? fw * 0.51 : -fw * 0.51) : bx,
                  sy + 0.025 + stackH * 0.58,
                  facingAlongX ? bz : bz + fd * 0.51,
                ),
              );
            }
          }
        }
      };

      for (const sx of [-7.15, 7.15] as const) {
        for (const sz of [-2.6, 0.8] as const) {
          addBookcase(sx, sz, true);
        }
      }
      for (const bx of [-4.2, 4.2] as const) {
        addBookcase(bx, -4.55, false);
      }

      addMesh(mergeSafe(caseFrames), materials.base.timberDark, "library-sutra-shelves");
      addMesh(mergeSafe(sutraFolios), materials.base.plasterOchre, "library-sutra-folios");
      addMesh(mergeSafe(sutraCrimsonBinds), materials.base.timberCrimson, "library-sutra-bindings", false);
      addMesh(mergeSafe(sutraGiltScrolls), materials.base.gildedGold, "library-sutra-scrolls", false);
    }

    if (isMeditationHall) {
      const cushions: THREE.BufferGeometry[] = [];
      for (const cx of [-3.8, -2.4, 2.4, 3.8]) {
        for (const cz of [-1.8, -0.3, 1.2]) {
          const c = new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed();
          c.translate(cx, floorOffsetY + 0.04, cz);
          cushions.push(c);
        }
      }
      addMesh(mergeSafe(cushions), materials.base.timberCrimson, "chanxiu-meditation-cushions", false);
    }

    lightAnchors.push({
      localPos: [0, floorOffsetY + (isLibrary ? 3.5 : 2.8), isPagoda ? 0.1 : -0.4],
      color: buildingId === "#08" ? 0xd9ecff : 0xffdfb4,
      intensity: isLibrary ? 2.3 : 1.85,
      distance: isLibrary ? 16 : 12,
      decay: 1.4,
    });
  }

  return {
    group,
    lodNodes,
    lightAnchors,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
