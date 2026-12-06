import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
  CollisionProxy,
  GroundSurfaceZone,
  WalkableAreaRegion,
} from "@/spatial/spatialCollisionConfig";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";
import { createCurvedXieshanRoof } from "@/v74Temple/v74RoofEnhancer";
import { buildV80StatueLOD } from "@/v80Statues/v80TempleStatues";

export const V80_MEDITATION_BOUNDS = {
  minX: 39.8,
  maxX: 72.2,
  minZ: -8.5,
  maxZ: 32.6,
  plinthY: 0.6,
  interiorFloorY: 0.62,
} as const;

export type V80MeditationRoomKind =
  | "vestibule"
  | "courtyard"
  | "corridor"
  | "public-hall"
  | "group-room"
  | "solo-room";

export type V80MeditationRoomSpec = {
  id: string;
  name: string;
  kind: V80MeditationRoomKind;
  areaSqm: number;
  capacityLabel: string;
  boundsXZ: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorY: number;
  doorCenterXZ: [number, number];
  doorWidth: number;
  audioMode: "collective" | "independent" | "ambient-only";
};

export const V80_MEDITATION_ROOMS: readonly V80MeditationRoomSpec[] = [
  {
    id: "#28-vestibule",
    name: "迎静门厅",
    kind: "vestibule",
    areaSqm: 20,
    capacityLabel: "入静前廊",
    boundsXZ: { minX: 40.0, maxX: 44.0, minZ: 9.5, maxZ: 14.5 },
    floorY: 0.62,
    doorCenterXZ: [40.0, 12.0],
    doorWidth: 2.6,
    audioMode: "ambient-only",
  },
  {
    id: "#28-hall-public",
    name: "大禅堂（集体静修大厅）",
    kind: "public-hall",
    areaSqm: 144,
    capacityLabel: "18 席蒲团 · 共修大厅",
    boundsXZ: { minX: 58.0, maxX: 70.0, minZ: 6.0, maxZ: 18.0 },
    floorY: 0.62,
    doorCenterXZ: [58.0, 12.0],
    doorWidth: 3.0,
    audioMode: "collective",
  },
  {
    id: "#28-group-1",
    name: "清风共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 42.0, maxX: 49.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [45.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-2",
    name: "澄怀共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 49.0, maxX: 56.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [52.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-3",
    name: "竹韵共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 56.0, maxX: 63.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [59.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  {
    id: "#28-group-4",
    name: "云水共修室",
    kind: "group-room",
    areaSqm: 45.5,
    capacityLabel: "6 席蒲团 · 多人共修",
    boundsXZ: { minX: 63.0, maxX: 70.0, minZ: -7.5, maxZ: -1.0 },
    floorY: 0.62,
    doorCenterXZ: [66.5, -1.0],
    doorWidth: 2.0,
    audioMode: "independent",
  },
  // 10 Individual Meditation Rooms (each 5.0m x 4.2m = 21.0 m²)
  {
    id: "#28-solo-01",
    name: "静室 01 · 止观精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 42.0, maxX: 47.0, minZ: 21.2, maxZ: 25.4 },
    floorY: 0.62,
    doorCenterXZ: [44.5, 25.4],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-02",
    name: "静室 02 · 观息精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 47.0, maxX: 52.0, minZ: 21.2, maxZ: 25.4 },
    floorY: 0.62,
    doorCenterXZ: [49.5, 25.4],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-03",
    name: "静室 03 · 听松精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 54.6, maxX: 59.6, minZ: 21.2, maxZ: 25.4 },
    floorY: 0.62,
    doorCenterXZ: [57.1, 25.4],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-04",
    name: "静室 04 · 松月精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 59.6, maxX: 64.6, minZ: 21.2, maxZ: 25.4 },
    floorY: 0.62,
    doorCenterXZ: [62.1, 25.4],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-05",
    name: "静室 05 · 澄心精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 64.6, maxX: 69.6, minZ: 21.2, maxZ: 25.4 },
    floorY: 0.62,
    doorCenterXZ: [67.1, 25.4],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-06",
    name: "静室 06 · 青莲精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 44.0, maxX: 49.0, minZ: 28.0, maxZ: 32.2 },
    floorY: 0.62,
    doorCenterXZ: [46.5, 28.0],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-07",
    name: "静室 07 · 竹露精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 49.0, maxX: 54.0, minZ: 28.0, maxZ: 32.2 },
    floorY: 0.62,
    doorCenterXZ: [51.5, 28.0],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-08",
    name: "静室 08 · 云栖精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 54.0, maxX: 59.0, minZ: 28.0, maxZ: 32.2 },
    floorY: 0.62,
    doorCenterXZ: [56.5, 28.0],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-09",
    name: "静室 09 · 寒山精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 59.0, maxX: 64.0, minZ: 28.0, maxZ: 32.2 },
    floorY: 0.62,
    doorCenterXZ: [61.5, 28.0],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-solo-10",
    name: "静室 10 · 归真精室",
    kind: "solo-room",
    areaSqm: 21.0,
    capacityLabel: "单人静修 · 21m²",
    boundsXZ: { minX: 64.0, maxX: 69.0, minZ: 28.0, maxZ: 32.2 },
    floorY: 0.62,
    doorCenterXZ: [66.5, 28.0],
    doorWidth: 1.5,
    audioMode: "independent",
  },
  {
    id: "#28-south-corridor",
    name: "静室南翼长廊",
    kind: "corridor",
    areaSqm: 78,
    capacityLabel: "单人静修室通廊",
    boundsXZ: { minX: 40.2, maxX: 71.8, minZ: 25.4, maxZ: 28.0 },
    floorY: 0.6,
    doorCenterXZ: [53.3, 25.4],
    doorWidth: 2.6,
    audioMode: "ambient-only",
  },
  {
    id: "#28-courtyard",
    name: "静修雅园中庭",
    kind: "courtyard",
    areaSqm: 310,
    capacityLabel: "静心庭院",
    boundsXZ: { minX: 40.0, maxX: 72.0, minZ: -8.0, maxZ: 32.2 },
    floorY: 0.6,
    doorCenterXZ: [44.0, 12.0],
    doorWidth: 2.6,
    audioMode: "ambient-only",
  },
];

export function isPointInsideV80MeditationCompound(x: number, y: number, z: number): boolean {
  return (
    x >= V80_MEDITATION_BOUNDS.minX &&
    x <= V80_MEDITATION_BOUNDS.maxX &&
    z >= V80_MEDITATION_BOUNDS.minZ &&
    z <= V80_MEDITATION_BOUNDS.maxZ &&
    y >= -0.4 &&
    y <= 6.0
  );
}

export function findV80MeditationRoomAt(
  x: number,
  y: number,
  z: number,
): V80MeditationRoomSpec | null {
  if (!isPointInsideV80MeditationCompound(x, y, z)) return null;
  for (const room of V80_MEDITATION_ROOMS) {
    if (
      x >= room.boundsXZ.minX &&
      x <= room.boundsXZ.maxX &&
      z >= room.boundsXZ.minZ &&
      z <= room.boundsXZ.maxZ
    ) {
      return room;
    }
  }
  return V80_MEDITATION_ROOMS[V80_MEDITATION_ROOMS.length - 1];
}

export const V80_SOLO_ROOM_IDS: readonly string[] = V80_MEDITATION_ROOMS.filter(
  (r) => r.kind === "solo-room",
).map((r) => r.id);

export function getV80SoloRoomLockProxies(
  blockedRoomIds: readonly string[],
): CollisionProxy[] {
  if (blockedRoomIds.length === 0) return [];
  const baseY = V80_MEDITATION_BOUNDS.plinthY;
  const blockedSet = new Set(blockedRoomIds);
  const out: CollisionProxy[] = [];
  for (const room of V80_MEDITATION_ROOMS) {
    if (room.kind !== "solo-room" || !blockedSet.has(room.id)) continue;
    const code = room.id.replace("#28-solo-", "");
    out.push({
      id: `v80-solo-lock-${code}`,
      label: "静修中，暂不可进入",
      kind: "box",
      category: "wall",
      center: [room.doorCenterXZ[0], baseY + 1.4, room.doorCenterXZ[1]],
      size: [room.doorWidth + 0.22, 2.8, 0.38],
      isTestProxy: false,
    });
  }
  return out;
}

function boxGeo(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (ry) g.rotateY(ry);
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
  const m = mergeGeometries(norm, false);
  for (const g of geos) g.dispose();
  for (const g of norm) g.dispose();
  if (!m) throw new Error("v80MeditationCompound mergeSafe failed");
  return m;
}

function createRoomPlaque(
  title: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotYRad: number,
  materials: V74MaterialPool,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotYRad;
  const frameGeo = boxGeo(w + 0.1, h + 0.08, 0.07, 0, 0, 0);
  const faceGeo = new THREE.BoxGeometry(w, h, 0.032).toNonIndexed();
  faceGeo.translate(0, 0, 0.036);
  disposables.push(frameGeo, faceGeo);
  g.add(
    new THREE.Mesh(frameGeo, materials.base.gildedGold),
    new THREE.Mesh(faceGeo, materials.getPlaqueMaterial(title)),
  );
  return g;
}

/**
 * 导出 #28 静修院全套真实碰撞代理、可行走多边形与地面高程表（与三维门洞、墙体严格同步）
 */
export function buildV80MeditationCollisionData(): {
  proxies: CollisionProxy[];
  walkableRegions: WalkableAreaRegion[];
  groundSurfaces: GroundSurfaceZone[];
} {
  const proxies: CollisionProxy[] = [];
  const baseY = V80_MEDITATION_BOUNDS.plinthY;
  const wallCenterY = baseY + 1.65;
  const wallH = 3.3;
  const t = 0.28;

  const pushWall = (id: string, label: string, x0: number, x1: number, z0: number, z1: number) => {
    proxies.push({
      id,
      label,
      kind: "box",
      category: "building",
      center: [Number(((x0 + x1) * 0.5).toFixed(3)), wallCenterY, Number(((z0 + z1) * 0.5).toFixed(3))],
      size: [Number(Math.max(0.18, x1 - x0).toFixed(3)), wallH, Number(Math.max(0.18, z1 - z0).toFixed(3))],
      isTestProxy: false,
    });
  };

  // West perimeter walls flanking 2.6m entrance doorway Z in [10.7, 13.3]
  pushWall("m28-west-outer-n", "静修院西外墙北段", 40.0, 40.28, -7.8, 10.7);
  pushWall("m28-west-outer-s", "静修院西外墙南段", 40.0, 40.28, 13.3, 32.3);
  // Vestibule north/south walls + east wall leaving Z in [10.7, 13.3] clear
  pushWall("m28-vest-n", "迎静门厅北壁", 40.28, 44.0, 9.46, 9.74);
  pushWall("m28-vest-s", "迎静门厅南壁", 40.28, 44.0, 14.26, 14.54);
  pushWall("m28-vest-en", "迎静门厅东壁北段", 43.72, 44.0, 9.74, 10.7);
  pushWall("m28-vest-es", "迎静门厅东壁南段", 43.72, 44.0, 13.3, 14.26);

  // Outer perimeter east/north/south compound walls
  pushWall("m28-north-outer", "静修院北外墙", 40.0, 72.0, -7.8, -7.52);
  pushWall("m28-south-outer", "静修院南外墙", 40.0, 72.0, 32.02, 32.3);
  pushWall("m28-east-outer", "静修院东外墙", 71.72, 72.0, -7.8, 32.3);

  // Public Meditation Hall (#28-hall-public): X in [58,70], Z in [6,18], doorway W at Z in [10.5, 13.5]
  pushWall("m28-pub-wn", "大禅堂西壁北段", 58.0, 58.28, 6.0, 10.5);
  pushWall("m28-pub-ws", "大禅堂西壁南段", 58.0, 58.28, 13.5, 18.0);
  pushWall("m28-pub-n", "大禅堂北墙", 58.0, 70.0, 5.96, 6.24);
  pushWall("m28-pub-s", "大禅堂南墙", 58.0, 70.0, 17.76, 18.04);
  pushWall("m28-pub-e", "大禅堂东墙", 69.72, 70.0, 6.0, 18.0);

  // Public hall Buddha throne & altar obstacle proxies (clear central walkway up to altar)
  proxies.push(
    {
      id: "m28-pub-buddha-throne",
      label: "大禅堂佛像须弥座",
      kind: "cylinder",
      category: "obstacle",
      center: [67.8, 12.0],
      radius: 0.92,
      minY: baseY,
      maxY: baseY + 3.2,
      isTestProxy: false,
    },
    {
      id: "m28-pub-altar",
      label: "大禅堂香案",
      kind: "box",
      category: "obstacle",
      center: [66.15, baseY + 0.48, 12.0],
      size: [0.76, 0.9, 2.2],
      isTestProxy: false,
    },
  );

  // North Wing: 4 Group Rooms (X in [42..70], 7m each, Z in [-7.5..-1.0], 2.0m doors at Z=-1.0)
  for (let i = 0; i < 4; i++) {
    const x0 = 42.0 + i * 7.0;
    const x1 = x0 + 7.0;
    const doorL = x0 + 2.5;
    const doorR = x0 + 4.5;
    pushWall(`m28-grp-${i}-sep`, `共修室隔墙${i}`, x0 - t * 0.5, x0 + t * 0.5, -7.5, -1.0);
    pushWall(`m28-grp-${i}-sl`, `共修室南墙左段${i}`, x0, doorL, -1.14, -0.86);
    pushWall(`m28-grp-${i}-sr`, `共修室南墙右段${i}`, doorR, x1, -1.14, -0.86);
    if (i === 3) {
      pushWall("m28-grp-east-end", "共修室东端墙", x1 - t * 0.5, x1 + t * 0.5, -7.5, -1.0);
    }
    proxies.push({
      id: `m28-grp-${i}-altar`,
      label: "共修室经几",
      kind: "box",
      category: "obstacle",
      center: [(x0 + x1) * 0.5, baseY + 0.45, -6.75],
      size: [1.5, 0.85, 0.65],
      isTestProxy: false,
    });
  }

  // South Wing North Row (5 solo rooms 01-05, doors 1.5m wide at Z=25.4, plus breezeway X in [52.0, 54.6])
  const northSoloRanges: Array<[number, number, string]> = [
    [42.0, 47.0, "01"],
    [47.0, 52.0, "02"],
    [54.6, 59.6, "03"],
    [59.6, 64.6, "04"],
    [64.6, 69.6, "05"],
  ];
  for (const [x0, x1, code] of northSoloRanges) {
    const dcx = (x0 + x1) * 0.5;
    pushWall(`m28-solo-${code}-w`, `静室${code}西壁`, x0 - t * 0.5, x0 + t * 0.5, 21.2, 25.4);
    pushWall(`m28-solo-${code}-e`, `静室${code}东壁`, x1 - t * 0.5, x1 + t * 0.5, 21.2, 25.4);
    pushWall(`m28-solo-${code}-n`, `静室${code}北壁`, x0, x1, 21.06, 21.34);
    pushWall(`m28-solo-${code}-sl`, `静室${code}门墙左`, x0, dcx - 0.75, 25.26, 25.54);
    pushWall(`m28-solo-${code}-sr`, `静室${code}门墙右`, dcx + 0.75, x1, 25.26, 25.54);
    proxies.push({
      id: `m28-solo-${code}-table`,
      label: `静室${code}禅案`,
      kind: "box",
      category: "obstacle",
      center: [dcx, baseY + 0.35, 21.85],
      size: [1.1, 0.65, 0.5],
      isTestProxy: false,
    });
  }

  // South Wing South Row (5 solo rooms 06-10, X in [44..69], doors 1.5m wide at Z=28.0)
  for (let i = 0; i < 5; i++) {
    const x0 = 44.0 + i * 5.0;
    const x1 = x0 + 5.0;
    const dcx = (x0 + x1) * 0.5;
    const code = String(i + 6).padStart(2, "0");
    pushWall(`m28-solo-${code}-w`, `静室${code}西壁`, x0 - t * 0.5, x0 + t * 0.5, 28.0, 32.2);
    if (i === 4) {
      pushWall(`m28-solo-${code}-e`, `静室${code}东壁`, x1 - t * 0.5, x1 + t * 0.5, 28.0, 32.2);
    }
    pushWall(`m28-solo-${code}-nl`, `静室${code}门墙左`, x0, dcx - 0.75, 27.86, 28.14);
    pushWall(`m28-solo-${code}-nr`, `静室${code}门墙右`, dcx + 0.75, x1, 27.86, 28.14);
    proxies.push({
      id: `m28-solo-${code}-table`,
      label: `静室${code}禅案`,
      kind: "box",
      category: "obstacle",
      center: [dcx, baseY + 0.35, 31.4],
      size: [1.1, 0.65, 0.5],
      isTestProxy: false,
    });
  }

  // Courtyard landscaped zen rock/bamboo beds (positioned strictly outside 5m N-S & E-W main aisles)
  const islandBoxes: Array<[string, number, number, number, number]> = [
    ["m28-court-zen-nw", 47.0, 4.4, 2.2, 2.6],
    ["m28-court-zen-sw", 47.0, 17.6, 2.2, 2.2],
    ["m28-court-zen-ne", 54.5, 4.4, 2.2, 2.6],
    ["m28-court-zen-se", 54.5, 17.6, 2.2, 2.2],
  ];
  for (const [id, cx, cz, sx, sz] of islandBoxes) {
    proxies.push({
      id,
      label: "静修雅园枯山水景石",
      kind: "box",
      category: "obstacle",
      center: [cx, baseY + 0.45, cz],
      size: [sx, 0.9, sz],
      isTestProxy: false,
    });
  }

  const walkableRegions: WalkableAreaRegion[] = [
    {
      id: "walk-east-meditation-bridge",
      label: "东禅门至静修院石阶引道 (R23)",
      kind: "stone-path",
      shape: "rect",
      minX: 33.8,
      maxX: 40.8,
      minZ: 10.4,
      maxZ: 13.6,
    },
    {
      id: "walk-meditation-compound",
      label: "#28 静修院全区（大禅堂·4共修室·10个人静修室）",
      kind: "courtyard",
      shape: "rect",
      minX: 40.1,
      maxX: 71.9,
      minZ: -7.9,
      maxZ: 32.1,
    },
  ];

  const groundSurfaces: GroundSurfaceZone[] = [];
  for (const room of V80_MEDITATION_ROOMS) {
    if (room.floorY > V80_MEDITATION_BOUNDS.plinthY) {
      groundSurfaces.push({
        id: `fb-${room.id}`,
        label: room.name,
        ...room.boundsXZ,
        elevationY: room.floorY,
      });
    }
  }
  // R23 4 granite approach steps rising X = 37.8 -> 39.8 (0.0 -> 0.60m)
  for (let s = 0; s < 4; s++) {
    groundSurfaces.push({
      id: `fb-r23-step-${s + 1}`,
      label: `静修院接引石阶第${s + 1}级`,
      minX: 37.8 + s * 0.5,
      maxX: 37.8 + (s + 1) * 0.5,
      minZ: 10.6,
      maxZ: 13.4,
      elevationY: Number(((s + 1) * 0.15).toFixed(3)),
    });
  }
  groundSurfaces.push({
    id: "fb-m28-plinth",
    label: "静修院台基",
    minX: V80_MEDITATION_BOUNDS.minX,
    maxX: V80_MEDITATION_BOUNDS.maxX,
    minZ: V80_MEDITATION_BOUNDS.minZ,
    maxZ: V80_MEDITATION_BOUNDS.maxZ,
    elevationY: V80_MEDITATION_BOUNDS.plinthY,
  });

  return { proxies, walkableRegions, groundSurfaces };
}

export type V80CompoundLightAnchor = {
  worldPos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
  decay: number;
};

export type BuiltV80MeditationCompound = {
  group: THREE.Group;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  lightAnchors: V80CompoundLightAnchor[];
  dispose: () => void;
};

/**
 * 构建独立东方传统木构禅院组团 #28 静修院（1,280 m²）：
 * 迎静门厅 + 静修枯山水雅园 + 大禅堂(144m²) + 4间共修静室(45.5m²/间) + 10间个人静修室(21m²/间)
 */
export function buildV80MeditationCompound(
  materials: V74MaterialPool,
  castShadow: boolean,
): BuiltV80MeditationCompound {
  const group = new THREE.Group();
  group.name = "building-#28-meditation-compound";
  const disposables: THREE.BufferGeometry[] = [];
  const lodNodes: THREE.LOD[] = [];
  const walkableFloorMeshes: THREE.Object3D[] = [];
  const lightAnchors: V80CompoundLightAnchor[] = [];

  const graniteGeos: THREE.BufferGeometry[] = [];
  const interiorFloorGeos: THREE.BufferGeometry[] = [];
  const wallGeos: THREE.BufferGeometry[] = [];
  const brickGeos: THREE.BufferGeometry[] = [];
  const timberCrimsonGeos: THREE.BufferGeometry[] = [];
  const timberDarkGeos: THREE.BufferGeometry[] = [];
  const tileGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const bronzeGeos: THREE.BufferGeometry[] = [];
  const cushionGeos: THREE.BufferGeometry[] = [];
  const greenGeos: THREE.BufferGeometry[] = [];

  const baseY = V80_MEDITATION_BOUNDS.plinthY;
  const floorY = V80_MEDITATION_BOUNDS.interiorFloorY;

  // 1. Plinth base (top at baseY = 0.600) & raised terracotta/timber interior floors (top at 0.625, bottom at 0.585 -> zero Z-fighting)
  graniteGeos.push(boxGeo(32.4, 0.6, 41.1, 56.0, 0.3, 12.05));
  interiorFloorGeos.push(
    boxGeo(4.0, 0.04, 5.0, 42.0, baseY + 0.005, 12.0), // Vestibule
    boxGeo(12.0, 0.04, 12.0, 64.0, baseY + 0.005, 12.0), // Public Hall 144m²
    boxGeo(28.0, 0.04, 6.6, 56.0, baseY + 0.005, -4.25), // 4 Group Rooms
    // Continuous unified South Wing floor covering solo 01-10, corridor & breezeway without gaps
    boxGeo(31.6, 0.04, 11.1, 56.0, baseY + 0.005, 26.65),
  );

  const addWallSegment = (x0: number, x1: number, z0: number, z1: number, height = 3.2) => {
    const w = Math.max(0.18, x1 - x0);
    const d = Math.max(0.18, z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    brickGeos.push(boxGeo(w, 0.72, d, cx, baseY + 0.36, cz));
    wallGeos.push(boxGeo(w, height - 0.72, d, cx, baseY + 0.72 + (height - 0.72) * 0.5, cz));
  };

  const addDoorLintel = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    topH = 3.2,
    doorH = 2.45,
  ) => {
    const w = Math.max(0.18, x1 - x0);
    const d = Math.max(0.18, z1 - z0);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const h = topH - doorH;
    wallGeos.push(boxGeo(w, h, d, cx, baseY + doorH + h * 0.5, cz));
    timberDarkGeos.push(boxGeo(w + 0.08, 0.14, d + 0.08, cx, baseY + doorH, cz));
    // Clean timber door jambs & granite threshold sill sealing exposed brick cut edges
    if (w >= d) {
      timberDarkGeos.push(
        boxGeo(0.1, doorH - 0.02, d + 0.05, x0 + 0.05, baseY + (doorH - 0.02) * 0.5, cz),
        boxGeo(0.1, doorH - 0.02, d + 0.05, x1 - 0.05, baseY + (doorH - 0.02) * 0.5, cz),
      );
      graniteGeos.push(boxGeo(Math.max(0.2, w - 0.12), 0.04, d + 0.04, cx, floorY + 0.012, cz));
    } else {
      timberDarkGeos.push(
        boxGeo(w + 0.05, doorH - 0.02, 0.1, cx, baseY + (doorH - 0.02) * 0.5, z0 + 0.05),
        boxGeo(w + 0.05, doorH - 0.02, 0.1, cx, baseY + (doorH - 0.02) * 0.5, z1 - 0.05),
      );
      graniteGeos.push(boxGeo(w + 0.04, 0.04, Math.max(0.2, d - 0.12), cx, floorY + 0.012, cz));
    }
  };

  // West Entrance Gatehouse & Compound Perimeter (butt N-S walls strictly between E-W outer walls)
  addWallSegment(40.0, 40.28, -7.52, 9.46, 3.0);
  addWallSegment(40.0, 40.28, 9.74, 10.7, 3.3);
  addWallSegment(40.0, 40.28, 13.3, 14.26, 3.3);
  addWallSegment(40.0, 40.28, 14.54, 32.02, 3.0);
  addDoorLintel(40.0, 40.28, 10.7, 13.3, 3.3, 2.55);
  addWallSegment(40.28, 44.0, 9.46, 9.74, 3.3);
  addWallSegment(40.28, 44.0, 14.26, 14.54, 3.3);
  addWallSegment(43.72, 44.0, 9.74, 10.7, 3.3);
  addWallSegment(43.72, 44.0, 13.3, 14.26, 3.3);
  addDoorLintel(43.72, 44.0, 10.7, 13.3, 3.3, 2.55);

  // North, South (aligned to 3.0m solo room eave), & East outer perimeter walls
  addWallSegment(40.0, 72.0, -7.8, -7.52, 3.2);
  addWallSegment(40.0, 72.0, 32.02, 32.3, 3.0);
  addWallSegment(71.72, 72.0, -7.52, 32.02, 3.0);

  // Roof over West Gatehouse Vestibule + interior ceiling slab
  timberDarkGeos.push(boxGeo(3.6, 0.08, 4.6, 42.0, baseY + 3.24, 12.0));
  const vestRoof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 5.4,
    spanDepth: 6.4,
    eaveY: baseY + 3.32,
    ridgeY: baseY + 4.65,
    feiyanLift: 0.28,
    juzheSag: 0.24,
    withChiwen: true,
    chiwenScale: 0.65,
  });
  for (const g of [vestRoof.tileGeo, vestRoof.soffitGeo, vestRoof.ridgeGeo, vestRoof.goldGeo, vestRoof.gableGeo]) {
    g?.translate(42.0, 0, 12.0);
  }
  tileGeos.push(vestRoof.tileGeo);
  timberDarkGeos.push(vestRoof.soffitGeo);
  ridgeGeos.push(vestRoof.ridgeGeo);
  goldGeos.push(vestRoof.goldGeo);
  if (vestRoof.gableGeo) wallGeos.push(vestRoof.gableGeo);
  group.add(createRoomPlaque("静修禅院", 1.9, 0.54, 39.94, baseY + 2.96, 12.0, -Math.PI * 0.5, materials, disposables));

  // 2. East Wing: Large Public Meditation Hall (144 m²: X in [58, 70], Z in [6, 18])
  addWallSegment(58.0, 58.28, 6.24, 10.5, 3.8);
  addWallSegment(58.0, 58.28, 13.5, 17.76, 3.8);
  addDoorLintel(58.0, 58.28, 10.5, 13.5, 3.8, 2.85);
  addWallSegment(58.0, 70.0, 5.96, 6.24, 3.8);
  addWallSegment(58.0, 70.0, 17.76, 18.04, 3.8);
  addWallSegment(69.72, 70.0, 6.24, 17.76, 3.8);
  // Interior coffered ceiling over 大禅堂
  timberDarkGeos.push(boxGeo(11.6, 0.08, 11.6, 64.0, baseY + 3.74, 12.0));

  for (const pz of [6.3, 9.6, 14.4, 17.7]) {
    timberCrimsonGeos.push(new THREE.CylinderGeometry(0.15, 0.17, 3.58, 10).toNonIndexed().translate(57.2, baseY + 1.79, pz));
    graniteGeos.push(boxGeo(0.42, 0.14, 0.42, 57.2, baseY + 0.07, pz));
  }
  // Porch eaves lintel beam spanning columns at X=57.2 so "大禅堂" plaque is structurally anchored
  timberCrimsonGeos.push(
    boxGeo(0.24, 0.24, 11.8, 57.2, baseY + 3.68, 12.0),
    boxGeo(0.84, 0.22, 0.22, 57.6, baseY + 3.68, 6.3),
    boxGeo(0.84, 0.22, 0.22, 57.6, baseY + 3.68, 17.7),
  );
  const pubRoof = createCurvedXieshanRoof({
    style: "xieshan",
    spanWidth: 14.4,
    spanDepth: 14.8,
    eaveY: baseY + 3.82,
    ridgeY: baseY + 6.15,
    feiyanLift: 0.4,
    juzheSag: 0.28,
    withChiwen: true,
    chiwenScale: 0.9,
  });
  for (const g of [pubRoof.tileGeo, pubRoof.soffitGeo, pubRoof.ridgeGeo, pubRoof.goldGeo, pubRoof.gableGeo]) {
    g?.rotateY(-Math.PI * 0.5);
    g?.translate(63.8, 0, 12.0);
  }
  tileGeos.push(pubRoof.tileGeo);
  timberDarkGeos.push(pubRoof.soffitGeo);
  ridgeGeos.push(pubRoof.ridgeGeo);
  goldGeos.push(pubRoof.goldGeo);
  if (pubRoof.gableGeo) wallGeos.push(pubRoof.gableGeo);
  group.add(createRoomPlaque("大禅堂", 2.0, 0.56, 57.04, baseY + 3.52, 12.0, -Math.PI * 0.5, materials, disposables));

  // Public Hall Statue (dedicated meditation-courtyard-buddha) + Altar + Master Woodfish + 18 Cushions
  graniteGeos.push(boxGeo(1.4, 0.44, 1.7, 67.8, floorY + 0.22, 12.0));
  const hallBuddhaLod = buildV80StatueLOD({
    archetype: "meditation-courtyard-buddha",
    pos: [67.8, floorY + 0.44, 12.0],
    rotY: -Math.PI * 0.5,
    scale: 1.0,
    mats: materials.statues,
    castShadow,
    disposables,
    name: "meditation-hall-buddha-v80",
  });
  group.add(hallBuddhaLod);
  lodNodes.push(hallBuddhaLod);

  timberDarkGeos.push(
    boxGeo(0.72, 0.86, 2.2, 66.15, floorY + 0.43, 12.0),
    boxGeo(0.55, 0.56, 0.65, 65.4, floorY + 0.28, 10.6), // Woodfish stand
  );
  bronzeGeos.push(
    new THREE.CylinderGeometry(0.16, 0.11, 0.24, 12).toNonIndexed().translate(66.15, floorY + 0.98, 12.0),
    new THREE.SphereGeometry(0.16, 12, 10).toNonIndexed().scale(1.15, 0.85, 1.0).translate(65.4, floorY + 0.68, 10.6), // Great Wooden Fish
  );
  // 18 meditation cushions (3 cols x 6 rows leaving central aisle Z in [10.8, 13.2] clear)
  for (const cx of [60.2, 62.0, 63.8]) {
    for (const cz of [7.6, 9.0, 10.2, 13.8, 15.0, 16.4]) {
      cushionGeos.push(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed().translate(cx, floorY + 0.04, cz));
    }
  }
  lightAnchors.push({
    worldPos: [64.0, floorY + 3.2, 12.0],
    color: 0xffdfb4,
    intensity: 2.4,
    distance: 18,
    decay: 1.3,
  });

  // 3. North Wing: 4 Group Meditation Rooms (X in [42..70], Z in [-7.5..-1.0], 45.5m² each)
  const groupNames = ["清风共修室", "澄怀共修室", "竹韵共修室", "云水共修室"];
  // Continuous interior ceiling over all 4 group rooms + front porch lintel beam
  timberDarkGeos.push(boxGeo(28.0, 0.08, 6.4, 56.0, baseY + 3.14, -4.3));
  timberCrimsonGeos.push(boxGeo(28.28, 0.22, 0.22, 56.0, baseY + 3.12, -0.05));
  for (let i = 0; i < 4; i++) {
    const x0 = 42.0 + i * 7.0;
    const x1 = x0 + 7.0;
    const cx = (x0 + x1) * 0.5;
    // Partition & south doorway walls trimmed cleanly at Z=-1.14 / -7.52 (zero corner overlap!)
    addWallSegment(x0 - 0.14, x0 + 0.14, -7.52, -1.14, 3.2);
    addWallSegment(x0 + 0.14, cx - 1.0, -1.14, -0.86, 3.2);
    addWallSegment(cx + 1.0, x1 - 0.14, -1.14, -0.86, 3.2);
    addDoorLintel(cx - 1.0, cx + 1.0, -1.14, -0.86, 3.2, 2.45);
    if (i === 3) addWallSegment(x1 - 0.14, x1 + 0.14, -7.52, -1.14, 3.2);

    timberCrimsonGeos.push(new THREE.CylinderGeometry(0.12, 0.14, 3.05, 8).toNonIndexed().translate(x0, baseY + 1.525, -0.05));
    if (i === 3) timberCrimsonGeos.push(new THREE.CylinderGeometry(0.12, 0.14, 3.05, 8).toNonIndexed().translate(x1, baseY + 1.525, -0.05));

    timberDarkGeos.push(boxGeo(1.45, 0.82, 0.62, cx, floorY + 0.41, -6.75));
    bronzeGeos.push(new THREE.SphereGeometry(0.12, 10, 8).toNonIndexed().translate(cx + 0.35, floorY + 0.9, -6.75));
    for (const dx of [-1.7, 1.7]) {
      for (const dz of [-5.2, -3.7, -2.2]) {
        cushionGeos.push(new THREE.CylinderGeometry(0.3, 0.33, 0.08, 12).toNonIndexed().translate(cx + dx, floorY + 0.04, dz));
      }
    }
    group.add(createRoomPlaque(groupNames[i], 1.75, 0.44, cx, baseY + 2.82, -0.78, 0, materials, disposables));
    lightAnchors.push({
      worldPos: [cx, floorY + 2.6, -4.2],
      color: 0xffdfb4,
      intensity: 1.35,
      distance: 10,
      decay: 1.5,
    });
  }
  const northRoof = createCurvedXieshanRoof({
    style: "xuanshan",
    spanWidth: 30.2,
    spanDepth: 9.0,
    eaveY: baseY + 3.22,
    ridgeY: baseY + 4.85,
    feiyanLift: 0.3,
    juzheSag: 0.24,
    withChiwen: true,
    chiwenScale: 0.72,
  });
  for (const g of [northRoof.tileGeo, northRoof.soffitGeo, northRoof.ridgeGeo, northRoof.goldGeo, northRoof.gableGeo]) {
    g?.translate(56.0, 0, -4.25);
  }
  tileGeos.push(northRoof.tileGeo);
  timberDarkGeos.push(northRoof.soffitGeo);
  ridgeGeos.push(northRoof.ridgeGeo);
  goldGeos.push(northRoof.goldGeo);
  if (northRoof.gableGeo) wallGeos.push(northRoof.gableGeo);

  // 4. South Wing: 10 Individual Meditation Rooms (each 5.0m x 4.2m = 21.0 m²)
  // Full sealed interior ceiling across Solo 01-10, South Corridor, and Breezeway + clean end pocket closures
  timberDarkGeos.push(
    boxGeo(31.4, 0.08, 11.2, 56.0, baseY + 2.96, 26.6),
    // Transverse ceiling beams between bays for architectural articulation
    boxGeo(31.4, 0.14, 0.16, 56.0, baseY + 2.88, 25.4),
    boxGeo(31.4, 0.14, 0.16, 56.0, baseY + 2.88, 28.0),
  );
  // Seal west/east corridor end pockets & south-breezeway end returns cleanly with timber-framed end screens
  addWallSegment(40.28, 42.0, 21.06, 21.34, 3.0);
  addWallSegment(41.86, 42.14, 25.4, 28.0, 3.0);
  addWallSegment(43.86, 44.14, 28.0, 32.02, 3.0);
  addWallSegment(69.6, 71.72, 21.06, 21.34, 3.0);
  addWallSegment(69.46, 69.74, 25.4, 28.0, 3.0);
  // Central south breezeway archway framing X in [52.0, 54.6] at Z=21.2
  addDoorLintel(52.0, 54.6, 21.06, 21.34, 3.0, 2.45);

  const soloNames = [
    "止观 01",
    "观息 02",
    "听松 03",
    "松月 04",
    "澄心 05",
    "青莲 06",
    "竹露 07",
    "云栖 08",
    "寒山 09",
    "归真 10",
  ];
  const northSoloDefs: Array<[number, number, number]> = [
    [42.0, 47.0, 0],
    [47.0, 52.0, 1],
    [54.6, 59.6, 2],
    [59.6, 64.6, 3],
    [64.6, 69.6, 4],
  ];
  for (const [x0, x1, idx] of northSoloDefs) {
    const cx = (x0 + x1) * 0.5;
    // Side walls trimmed strictly inside N/S E-W walls [21.34 .. 25.26] -> zero corner coplanar overlap
    addWallSegment(x0 - 0.14, x0 + 0.14, 21.34, 25.26, 3.0);
    if (x1 === 52.0 || x1 === 69.6) {
      addWallSegment(x1 - 0.14, x1 + 0.14, 21.34, 25.26, 3.0);
    }
    addWallSegment(x0 - 0.14, x1 + 0.14, 21.06, 21.34, 3.0);
    addWallSegment(x0 - 0.14, cx - 0.75, 25.26, 25.54, 3.0);
    addWallSegment(cx + 0.75, x1 + 0.14, 25.26, 25.54, 3.0);
    addDoorLintel(cx - 0.75, cx + 0.75, 25.26, 25.54, 3.0, 2.35);

    // Interior wall-floor dark timber baseboard trim for crisp floor joint
    timberDarkGeos.push(boxGeo(4.65, 0.08, 0.06, cx, floorY + 0.04, 21.37));
    timberDarkGeos.push(boxGeo(1.05, 0.62, 0.48, cx, floorY + 0.31, 21.85));
    bronzeGeos.push(new THREE.SphereGeometry(0.1, 8, 6).toNonIndexed().translate(cx + 0.28, floorY + 0.68, 21.85));
    cushionGeos.push(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed().translate(cx, floorY + 0.04, 23.3));
    group.add(createRoomPlaque(soloNames[idx], 1.1, 0.34, cx, baseY + 2.66, 25.6, 0, materials, disposables));
  }

  for (let i = 0; i < 5; i++) {
    const x0 = 44.0 + i * 5.0;
    const x1 = x0 + 5.0;
    const cx = (x0 + x1) * 0.5;
    // Partition walls trimmed cleanly between corridor front wall (28.14) and outer south wall (32.02)
    if (i > 0) {
      addWallSegment(x0 - 0.14, x0 + 0.14, 28.14, 32.02, 3.0);
    }
    if (i === 4) {
      addWallSegment(x1 - 0.14, x1 + 0.14, 28.14, 32.02, 3.0);
    }
    addWallSegment(x0 - 0.14, cx - 0.75, 27.86, 28.14, 3.0);
    addWallSegment(cx + 0.75, x1 + 0.14, 27.86, 28.14, 3.0);
    addDoorLintel(cx - 0.75, cx + 0.75, 27.86, 28.14, 3.0, 2.35);

    timberDarkGeos.push(boxGeo(4.65, 0.08, 0.06, cx, floorY + 0.04, 31.99));
    timberDarkGeos.push(boxGeo(1.05, 0.62, 0.48, cx, floorY + 0.31, 31.4));
    bronzeGeos.push(new THREE.SphereGeometry(0.1, 8, 6).toNonIndexed().translate(cx - 0.28, floorY + 0.68, 31.4));
    cushionGeos.push(new THREE.CylinderGeometry(0.32, 0.35, 0.08, 12).toNonIndexed().translate(cx, floorY + 0.04, 29.8));
    group.add(createRoomPlaque(soloNames[5 + i], 1.1, 0.34, cx, baseY + 2.66, 27.8, Math.PI, materials, disposables));
  }

  const southWingRoof = createCurvedXieshanRoof({
    style: "xuanshan",
    spanWidth: 31.6,
    spanDepth: 12.6,
    eaveY: baseY + 3.05,
    ridgeY: baseY + 4.8,
    feiyanLift: 0.28,
    juzheSag: 0.24,
    withChiwen: true,
    chiwenScale: 0.68,
  });
  for (const g of [southWingRoof.tileGeo, southWingRoof.soffitGeo, southWingRoof.ridgeGeo, southWingRoof.goldGeo, southWingRoof.gableGeo]) {
    g?.translate(56.0, 0, 26.7);
  }
  tileGeos.push(southWingRoof.tileGeo);
  timberDarkGeos.push(southWingRoof.soffitGeo);
  ridgeGeos.push(southWingRoof.ridgeGeo);
  goldGeos.push(southWingRoof.goldGeo);
  if (southWingRoof.gableGeo) wallGeos.push(southWingRoof.gableGeo);

  // 5. Courtyard Zen Rockery & Bamboo Planter Islands (realistic segmented bamboo stalks & rockery, zero sphere blobs)
  for (const [ix, iz] of [
    [47.0, 4.4],
    [47.0, 17.6],
    [54.5, 4.4],
    [54.5, 17.6],
  ]) {
    graniteGeos.push(
      boxGeo(2.2, 0.34, 2.2, ix, baseY + 0.17, iz),
      // Layered Taihu zen stone inside planter bed
      new THREE.DodecahedronGeometry(0.42, 0).toNonIndexed().scale(1.15, 0.85, 0.92).translate(ix - 0.32, baseY + 0.56, iz + 0.18),
      new THREE.DodecahedronGeometry(0.28, 0).toNonIndexed().scale(0.95, 1.35, 0.88).translate(ix + 0.26, baseY + 0.62, iz - 0.22),
    );
    const stalkOffsets: Array<[number, number, number, number]> = [
      [-0.45, -0.35, 2.55, 0.04],
      [-0.15, 0.42, 2.95, -0.03],
      [0.36, -0.24, 2.75, 0.05],
      [0.48, 0.32, 2.35, -0.04],
      [0.05, 0.04, 3.15, 0.02],
    ];
    for (const [ox, oz, h, lean] of stalkOffsets) {
      const stalk = new THREE.CylinderGeometry(0.028, 0.04, h, 7).toNonIndexed();
      stalk.rotateZ(lean);
      stalk.translate(ix + ox, baseY + 0.32 + h * 0.5, iz + oz);
      greenGeos.push(stalk);
      // Crisp foliage spray crown planes (crossed diamond sprigs)
      for (const lv of [0.68, 0.84, 0.97]) {
        const ly = baseY + 0.32 + h * lv;
        const leafSpray = boxGeo(0.55, 0.03, 0.26, 0, 0, 0, lv * 2.1);
        leafSpray.rotateX(0.22);
        leafSpray.rotateZ(-0.18);
        leafSpray.translate(ix + ox + 0.16, ly, iz + oz);
        greenGeos.push(leafSpray);
      }
    }
  }

  const commit = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    walkable = false,
  ) => {
    if (geos.length === 0) return;
    const merged = mergeSafe(geos);
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow && !walkable;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (walkable) {
      mesh.userData.isWalkableFloor = true;
      walkableFloorMeshes.push(mesh);
    }
  };

  commit(graniteGeos, materials.base.granite, "m28-granite-plinth-and-curbs", true);
  commit(interiorFloorGeos, materials.base.interiorFloor, "m28-interior-floors", true);
  commit(brickGeos, materials.base.brickBase, "m28-brick-bases");
  commit(wallGeos, materials.base.plasterOchre, "m28-ochre-walls");
  commit(timberCrimsonGeos, materials.base.timberCrimson, "m28-crimson-columns");
  commit(timberDarkGeos, materials.base.timberDark, "m28-dark-timber");
  commit(tileGeos, materials.base.roofTileGrey, "m28-roof-tiles");
  commit(ridgeGeos, materials.base.ridgeTrim, "m28-roof-ridges");
  commit(goldGeos, materials.base.gildedGold, "m28-roof-gold");
  commit(bronzeGeos, materials.base.bronze, "m28-bronze-woodfish-vessels");
  commit(cushionGeos, materials.base.timberCrimson, "m28-meditation-cushions");
  commit(greenGeos, materials.lotusLeaf, "m28-courtyard-bamboo-planters");

  return {
    group,
    walkableFloorMeshes,
    lodNodes,
    lightAnchors,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
