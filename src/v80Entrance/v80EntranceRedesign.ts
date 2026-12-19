import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CollisionProxy } from "@/spatial/spatialCollisionConfig";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { createCurvedXieshanRoof } from "@/v74Temple/v74RoofEnhancer";

export const V80_ENTRANCE_SPIRIT_WALL = {
  id: "#10",
  label: "山门内万佛琉璃大照壁",
  southPlaqueTitle: "万佛朝宗",
  northPlaqueTitle: "云上梵境",
  anchor: [0.0, 0.0, 35.9] as [number, number, number],
  width: 7.0,
  plinthWidth: 7.4,
  plinthDepth: 1.08,
  height: 4.62,
} as const;

export const V80_ENTRANCE_LANTERN_POSTS: ReadonlyArray<[number, number, number]> = [
  [-3.4, 0.0, 64.5],
  [3.4, 0.0, 64.5],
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
 * 导出山门内前院中轴「万佛琉璃大照壁」及山门外御道双翼石灯碰撞代理
 * 照壁位于 #01 山门北阶与 #02 天王殿南阶之间的开阔前院正中（X ∈ [-3.7, +3.7], Z = 35.9），
 * 既可从入山起点与山门外自然遮蔽大殿佛像视线，又在东西两侧留出宽裕青石绕行御道，与鼓楼(#11)/钟楼(#12)顺畅衔接。
 */
export function buildV80EntranceCollisionProxies(): CollisionProxy[] {
  const sw = V80_ENTRANCE_SPIRIT_WALL;
  const proxies: CollisionProxy[] = [
    {
      id: sw.id,
      label: sw.label,
      kind: "box",
      category: "building",
      center: [sw.anchor[0], sw.height * 0.5, sw.anchor[2]],
      size: [sw.plinthWidth, sw.height, sw.plinthDepth],
      isTestProxy: false,
    },
  ];
  V80_ENTRANCE_LANTERN_POSTS.forEach(([lx, ly, lz], idx) => {
    proxies.push({
      id: `v80-entry-lantern-${idx}`,
      label: "山门外御道仪仗石灯",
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
 * 构建山门内中轴大型琉璃照壁 #10（全寺唯一入口影壁，入山门后迎壁礼敬，东西分流绕壁入前院）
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

  const sw = V80_ENTRANCE_SPIRIT_WALL;
  const wallGroup = new THREE.Group();
  wallGroup.name = "building-#10-central-spirit-wall";
  wallGroup.position.set(...sw.anchor);

  const addPart = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    wallGroup.add(m);
  };

  // Sculpted white granite Xumi pedestal + splayed drum piers at both ends
  addPart(
    mergeSafe([
      boxGeo(sw.plinthWidth, 0.24, sw.plinthDepth, 0, 0.12, 0),
      boxGeo(sw.plinthWidth - 0.24, 0.18, sw.plinthDepth - 0.18, 0, 0.33, 0),
      boxGeo(sw.plinthWidth - 0.12, 0.12, sw.plinthDepth - 0.08, 0, 0.48, 0),
      boxGeo(0.56, 2.65, 0.98, -sw.width * 0.5 + 0.18, 1.84, 0),
      boxGeo(0.56, 2.65, 0.98, sw.width * 0.5 - 0.18, 1.84, 0),
    ]),
    materials.base.granite,
    "#10-xumi-plinth-and-piers",
  );

  // Brick waist & crimson timber spirit screen body (strictly opaque solid depth = 0.72m)
  addPart(
    boxGeo(sw.width - 0.32, 0.58, 0.82, 0, 0.83, 0),
    materials.base.brickBase,
    "#10-brick-waist",
  );
  addPart(
    boxGeo(sw.width - 0.56, 2.52, 0.7, 0, 2.38, 0),
    materials.base.timberCrimson,
    "#10-screen-core",
  );

  // Recessed dark timber border frames & relief mullions dividing screen into 3 balanced bays
  addPart(
    mergeSafe([
      boxGeo(sw.width - 0.92, 0.12, 0.78, 0, 1.22, 0),
      boxGeo(sw.width - 0.92, 0.12, 0.78, 0, 3.52, 0),
      boxGeo(0.15, 2.32, 0.8, -1.24, 2.37, 0),
      boxGeo(0.15, 2.32, 0.8, 1.24, 2.37, 0),
      boxGeo(0.16, 2.32, 0.8, -(sw.width * 0.5 - 0.54), 2.37, 0),
      boxGeo(0.16, 2.32, 0.8, sw.width * 0.5 - 0.54, 2.37, 0),
    ]),
    materials.base.timberDark,
    "#10-relief-frames",
  );

  // Curved Xieshan glazed tile roof capping the spirit wall
  const roof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: sw.width + 0.85,
    spanDepth: 1.78,
    eaveY: 3.68,
    ridgeY: 4.62,
    feiyanLift: 0.28,
    juzheSag: 0.22,
    withChiwen: true,
    chiwenScale: 0.68,
  });
  addPart(roof.tileGeo, materials.base.roofTileGrey, "#10-tiles");
  addPart(roof.soffitGeo, materials.base.timberDark, "#10-soffit");
  addPart(roof.ridgeGeo, materials.base.ridgeTrim, "#10-ridge");
  if (roof.gableGeo) {
    addPart(roof.gableGeo, materials.base.plasterOchre, "#10-gable");
  }

  // Embossed gilded lotus/dharma wheel medallions on both South & North faces
  const goldParts: THREE.BufferGeometry[] = [roof.goldGeo];
  for (const faceZ of [-0.38, 0.38]) {
    for (const mx of [-2.08, 0.0, 2.08]) {
      const r = mx === 0 ? 0.42 : 0.28;
      const disc = new THREE.CylinderGeometry(r, r, 0.048, 18).toNonIndexed();
      disc.rotateX(Math.PI * 0.5);
      disc.translate(mx, 2.36, faceZ);
      goldParts.push(disc);

      const ring = new THREE.TorusGeometry(r + 0.08, 0.024, 6, 18).toNonIndexed();
      ring.translate(mx, 2.36, faceZ + (faceZ > 0 ? 0.015 : -0.015));
      goldParts.push(ring);
    }
  }
  addPart(mergeSafe(goldParts), materials.base.gildedGold, "#10-gilt-reliefs");

  // South-facing & North-facing plaques
  const addWallPlaque = (title: string, zSign: 1 | -1) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(0, 3.24, zSign * 0.44);
    pGroup.rotation.y = zSign > 0 ? 0 : Math.PI;
    const frameGeo = boxGeo(2.1, 0.56, 0.08, 0, 0, 0);
    const faceGeo = new THREE.BoxGeometry(1.94, 0.44, 0.036).toNonIndexed();
    faceGeo.translate(0, 0, 0.042);
    disposables.push(frameGeo, faceGeo);
    pGroup.add(
      new THREE.Mesh(frameGeo, materials.base.gildedGold),
      new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(title)),
    );
    wallGroup.add(pGroup);
  };
  addWallPlaque(sw.southPlaqueTitle, 1);
  addWallPlaque(sw.northPlaqueTitle, -1);

  group.add(wallGroup);

  // Flanking stone lanterns outside the bilateral bypass paths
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
