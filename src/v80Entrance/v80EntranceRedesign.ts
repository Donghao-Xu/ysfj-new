import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CollisionProxy } from "@/spatial/spatialCollisionConfig";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { createCurvedXieshanRoof } from "@/v74Temple/v74RoofEnhancer";

export const V80_ENTRANCE_WING_SCREENS = [
  {
    id: "#10-west-wing",
    label: "万佛照壁·西翼琉璃屏",
    plaqueTitle: "西悟琉璃",
    anchor: [-4.8, 0.0, 60.5] as [number, number, number],
    rotYDeg: -20,
  },
  {
    id: "#10-east-wing",
    label: "万佛照壁·东翼琉璃屏",
    plaqueTitle: "东觉宝相",
    anchor: [4.8, 0.0, 60.5] as [number, number, number],
    rotYDeg: 20,
  },
] as const;

export const V80_ENTRANCE_LANTERN_POSTS: ReadonlyArray<[number, number, number]> = [
  [-2.6, 0.0, 63.0],
  [2.6, 0.0, 63.0],
];

function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = pos.getX(i) * 0.65;
      uv[i * 2 + 1] = pos.getZ(i) * 0.65;
    } else if (ax >= ay && ax >= az) {
      uv[i * 2] = pos.getZ(i) * 0.65;
      uv[i * 2 + 1] = pos.getY(i) * 0.65;
    } else {
      uv[i * 2] = pos.getX(i) * 0.65;
      uv[i * 2 + 1] = pos.getY(i) * 0.65;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uv), 2));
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
  const merged = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!merged) throw new Error("v80EntranceRedesign mergeSafe failed");
  return merged;
}

/**
 * 导出开阔山门前区对称双翼万佛琉璃屏风及仪仗石灯碰撞代理
 * 中央御道 X in [-3.1, +3.1] 保持完全无遮挡畅通
 */
export function buildV80EntranceCollisionProxies(): CollisionProxy[] {
  const proxies: CollisionProxy[] = [];
  for (const w of V80_ENTRANCE_WING_SCREENS) {
    proxies.push({
      id: w.id,
      label: w.label,
      kind: "box",
      category: "building",
      center: [w.anchor[0], 1.95, w.anchor[2]],
      size: [3.2, 3.9, 0.96],
      rotationYDeg: w.rotYDeg,
      isTestProxy: false,
    });
  }
  V80_ENTRANCE_LANTERN_POSTS.forEach(([lx, ly, lz], idx) => {
    proxies.push({
      id: `v80-entry-lantern-${idx}`,
      label: "开阔山门仪仗石灯",
      kind: "box",
      category: "obstacle",
      center: [lx, ly + 0.95, lz],
      size: [0.56, 1.9, 0.56],
      isTestProxy: false,
    });
  });
  return proxies;
}

/**
 * 构建开阔寺院山门入口仪式组团：
 * - 移除正中牌坊 #09 与阻挡视线的正中影壁 #10
 * - 在中轴御道东西两侧对称设置斜向迎宾「万佛琉璃屏」(#10 双翼)，正中视域直通 #01 山门、#02 天王殿与 #03 大雄宝殿
 * - 加设御道南段迎宾石灯柱
 */
export function buildV80OpenEntranceGroup(
  materials: V74MaterialPool,
  castShadow: boolean,
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "v80-open-entrance-ensemble";
  const disposables: THREE.BufferGeometry[] = [];

  for (const wing of V80_ENTRANCE_WING_SCREENS) {
    const wg = new THREE.Group();
    wg.name = `building-${wing.id}`;
    wg.position.set(...wing.anchor);
    wg.rotation.y = THREE.MathUtils.degToRad(wing.rotYDeg);

    const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
      disposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      wg.add(m);
    };

    addPart(boxGeo(3.2, 0.34, 0.96, 0, 0.17, 0), materials.base.granite, `${wing.id}-xumi`);
    addPart(boxGeo(2.96, 0.54, 0.72, 0, 0.61, 0), materials.base.brickBase, `${wing.id}-brick`);
    addPart(boxGeo(2.84, 2.25, 0.6, 0, 2.0, 0), materials.base.timberCrimson, `${wing.id}-core`);
    addPart(
      mergeSafe([
        boxGeo(2.54, 0.09, 0.68, 0, 1.25, 0),
        boxGeo(2.54, 0.09, 0.68, 0, 2.86, 0),
        boxGeo(0.12, 1.62, 0.68, -1.21, 2.05, 0),
        boxGeo(0.12, 1.62, 0.68, 1.21, 2.05, 0),
      ]),
      materials.base.granite,
      `${wing.id}-frame`,
    );

    const roof = createCurvedXieshanRoof({
      style: "xuanshan",
      spanWidth: 3.65,
      spanDepth: 1.48,
      eaveY: 3.16,
      ridgeY: 3.92,
      feiyanLift: 0.22,
      juzheSag: 0.2,
      withChiwen: true,
      chiwenScale: 0.56,
    });
    addPart(roof.tileGeo, materials.base.roofTileGrey, `${wing.id}-tiles`);
    addPart(roof.soffitGeo, materials.base.timberDark, `${wing.id}-soffit`);
    addPart(roof.ridgeGeo, materials.base.ridgeTrim, `${wing.id}-ridge`);
    if (roof.gableGeo) {
      addPart(roof.gableGeo, materials.base.plasterOchre, `${wing.id}-gable`);
    }

    const goldParts: THREE.BufferGeometry[] = [roof.goldGeo];
    for (const faceZ of [-0.33, 0.33]) {
      for (const mx of [-0.72, 0.0, 0.72]) {
        const disc = new THREE.CylinderGeometry(0.2, 0.2, 0.045, 14).toNonIndexed();
        disc.rotateX(Math.PI * 0.5);
        disc.translate(mx, 2.06, faceZ);
        goldParts.push(disc);
      }
    }
    addPart(mergeSafe(goldParts), materials.base.gildedGold, `${wing.id}-gold`);

    // Plaque facing visitors
    const frameGeo = boxGeo(1.38, 0.44, 0.07, 0, 2.7, 0.36);
    const faceGeo = new THREE.BoxGeometry(1.26, 0.34, 0.032).toNonIndexed();
    faceGeo.translate(0, 2.7, 0.395);
    disposables.push(frameGeo, faceGeo);
    wg.add(
      new THREE.Mesh(frameGeo, materials.base.gildedGold),
      new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(wing.plaqueTitle)),
    );

    group.add(wg);
  }

  // Flanking stone entry lanterns at [±2.6, 0, 63.0]
  const lanternParts: THREE.BufferGeometry[] = [];
  for (const [lx, ly, lz] of V80_ENTRANCE_LANTERN_POSTS) {
    lanternParts.push(
      boxGeo(0.52, 0.2, 0.52, lx, ly + 0.1, lz),
      new THREE.CylinderGeometry(0.12, 0.16, 1.15, 8).toNonIndexed().translate(lx, ly + 0.77, lz),
      boxGeo(0.46, 0.34, 0.46, lx, ly + 1.5, lz),
      new THREE.ConeGeometry(0.5, 0.34, 4).toNonIndexed().rotateY(Math.PI * 0.25).translate(lx, ly + 1.84, lz),
    );
  }
  const lanternGeo = mergeSafe(lanternParts);
  disposables.push(lanternGeo);
  const lanternMesh = new THREE.Mesh(lanternGeo, materials.base.granite);
  lanternMesh.name = "v80-entrance-lantern-posts";
  lanternMesh.castShadow = castShadow;
  lanternMesh.receiveShadow = true;
  group.add(lanternMesh);

  return {
    group,
    dispose: () => {
      for (const g of disposables) g.dispose();
    },
  };
}
