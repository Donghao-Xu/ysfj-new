import * as THREE from "three";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox } from "./v92WorldTypes";
import { V92_FORTUNE_LOTS, type V92FortuneLot } from "./v92FortuneData";
import { createV92FortuneMonkNpc } from "./v92FortuneMonkNpc";

/**
 * Unobstructed east outer aisle bay inside `#03 大雄宝殿` (floor Y=1.8m):
 * - South wall at Z=-6.6, DOOR_#03_SE centered at X=+16.5, Z=-6.6
 * - Front east golden column at X=+18.2, Z=-14.6 (local +5.4)
 * - East wall at X=+25.5
 * Stand at (21.2, 1.8, -12.8) gives >2.2m clearance to doors, columns, altar, and walls.
 */
export const V93_FORTUNE_STAND_POS: readonly [number, number, number] = [21.2, 1.8, -12.8];
export const V93_FORTUNE_SHAKE_DURATION_S = 1.3;
export const V93_FORTUNE_RISE_DURATION_S = 0.45;
export const V93_FORTUNE_STICK_COUNT = 20;

export interface V92FortuneDrawRecord {
  sessionId: string;
  drawCount: number;
  lot: V92FortuneLot;
  drawnAtIso: string;
}

export interface V92FortuneNearby {
  distanceM: number;
  standPos: [number, number, number];
}

export interface V92FortuneSystemHandle {
  group: THREE.Group;
  colliders: V92CollisionBox[];
  cylinderPivot: THREE.Group;
  drawnStickMesh: THREE.Mesh;
  stickCount: number;
  standPos: [number, number, number];
  findNearest: (x: number, y: number, z: number, maxDist?: number) => V92FortuneNearby | null;
  startDraw: (sessionId: string, onReveal?: (record: V92FortuneDrawRecord) => void) => {
    started: boolean;
    pendingRecord: V92FortuneDrawRecord | null;
  };
  update: (dt: number) => void;
  getSessionResult: (sessionId: string) => V92FortuneDrawRecord | null;
  isShaking: () => boolean;
  isRevealed: () => boolean;
  getActiveAnimationPhase: () => "idle" | "shaking" | "rising" | "revealed";
  dispose: () => void;
}

function pickRandomIndex(max: number): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function createCylinderLabelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#6c1f19";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#d9b05a";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = "#f2cf7c";
  ctx.font = "bold 56px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("灵签", 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createV92FortuneSystem(mats: V92MaterialLibrary): V92FortuneSystemHandle {
  const group = new THREE.Group();
  group.name = "V93_Mahavira_Fortune_System";
  const [sx, sy, sz] = V93_FORTUNE_STAND_POS;
  group.position.set(sx, sy, sz);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Dignified temple stand materials
  const bambooMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb99153,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const bambooDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f5129,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const lacquerTrayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c1a15,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  const stickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9bc82,
      roughness: 0.58,
      metalness: 0.02,
    }),
  );
  const stickTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b281d,
      roughness: 0.5,
      metalness: 0.04,
    }),
  );
  const drawnStickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c889,
      roughness: 0.48,
      metalness: 0.06,
      emissive: 0x523108,
      emissiveIntensity: 0.25,
    }),
  );

  // Expanded serene floor mat delineating the spacious 4.4m × 3.8m east-aisle fortune sanctuary
  const matMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b4c2d,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const floorMat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.018, 3.8)), matMat);
  floorMat.position.set(0, 0.012, 0.72);
  floorMat.receiveShadow = true;
  group.add(floorMat);
  const matBorder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.52, 0.012, 3.92)), mats.gildedBronze);
  matBorder.position.set(0, 0.008, 0.72);
  matBorder.receiveShadow = true;
  group.add(matBorder);

  // Carved timber backdrop screen framing the fortune sanctuary from the north (clear of east wall & columns)
  const screenZ = -1.25;
  const screenW = 3.2;
  const screenH = 3.1;
  const screenBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(screenW + 0.24, 0.16, 0.24)), mats.darkTimber);
  screenBase.position.set(0, 0.08, screenZ);
  const screenBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(screenW, screenH - 0.34, 0.1)), mats.cinnabarWood);
  screenBody.position.set(0, 0.16 + (screenH - 0.34) * 0.5, screenZ);
  const screenTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(screenW + 0.28, 0.18, 0.2)), mats.darkTimber);
  screenTop.position.set(0, screenH - 0.09, screenZ);
  const screenInlay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(screenW - 0.5, screenH - 0.9, 0.12)), mats.plasterWarm);
  screenInlay.position.set(0, 0.2 + (screenH - 0.34) * 0.5, screenZ);
  group.add(screenBase, screenBody, screenTop, screenInlay);
  for (const sxPost of [-screenW * 0.5, 0, screenW * 0.5]) {
    const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, screenH, 0.14)), mats.darkTimber);
    post.position.set(sxPost, screenH * 0.5, screenZ);
    group.add(post);
  }
  const signTex = createCylinderLabelTexture();
  if (signTex) ownedTex.push(signTex);
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: signTex ? 0xffffff : 0x7c2019,
      ...(signTex ? { map: signTex } : {}),
      roughness: 0.45,
      metalness: 0.2,
    }),
  );
  const wallPlaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.46, 0.04)), signMat);
  wallPlaque.position.set(0, screenH - 0.48, screenZ + 0.08);
  group.add(wallPlaque);

  // Warm glow carried by emissive lantern mesh + dynamic visitor proximity light

  // Expanded carved dark-timber fortune table stand (2.40m W × 0.88m H × 0.92m D)
  const tableW = 2.4;
  const tableH = 0.88;
  const tableD = 0.92;
  const topMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tableW, 0.075, tableD)), mats.darkTimber);
  topMesh.position.set(0, tableH - 0.0375, 0);
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Flanking low carved reading bench (`签文解惑案`) on east edge of sanctuary
  const benchW = 0.56;
  const benchD = 1.65;
  const benchX = 1.82;
  const benchZ = 1.15;
  const benchTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(benchW, 0.06, benchD)), mats.darkTimber);
  benchTop.position.set(benchX, 0.48, benchZ);
  benchTop.receiveShadow = true;
  group.add(benchTop);
  for (const bz of [benchZ - 0.62, benchZ + 0.62]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.45, 0.08)), mats.darkTimber);
    leg.position.set(benchX, 0.225, bz);
    group.add(leg);
  }

  // Apron skirt beneath tabletop
  const apron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tableW - 0.14, 0.13, tableD - 0.14)), mats.cinnabarWood);
  apron.position.set(0, tableH - 0.13, 0);
  group.add(apron);

  // Four tapered dark-timber legs + bottom stretcher rail
  const legGeo = trackGeo(new THREE.BoxGeometry(0.085, tableH - 0.07, 0.085));
  for (const lx of [-tableW * 0.42, tableW * 0.42]) {
    for (const lz of [-tableD * 0.38, tableD * 0.38]) {
      const leg = new THREE.Mesh(legGeo, mats.darkTimber);
      leg.position.set(lx, (tableH - 0.07) * 0.5, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }
  const railFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(tableW * 0.84, 0.055, 0.055)), mats.darkTimber);
  railFront.position.set(0, 0.24, tableD * 0.38);
  group.add(railFront);
  const railBack = railFront.clone();
  railBack.position.z = -tableD * 0.38;
  group.add(railBack);

  // Brass corner ornaments on tabletop
  const mountGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.025, 0.09));
  for (const mx of [-tableW * 0.48, tableW * 0.48]) {
    for (const mz of [-tableD * 0.46, tableD * 0.46]) {
      const m = new THREE.Mesh(mountGeo, mats.gildedBronze);
      m.position.set(mx, tableH - 0.004, mz);
      group.add(m);
    }
  }

  // Crimson lacquer offering tray under the bamboo cylinder
  const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.032, 0.42)), lacquerTrayMat);
  tray.position.set(0, tableH + 0.016, 0);
  tray.receiveShadow = true;
  group.add(tray);

  // Folded traditional fortune poem book (`签谱`) resting beside the tray (lifted 3mm clear of tabletop)
  const bookCover = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.036, 0.36)), lacquerTrayMat);
  bookCover.position.set(-0.74, tableH + 0.021, 0.05);
  bookCover.rotation.y = 0.14;
  group.add(bookCover);
  const bookPages = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.026, 0.34)), mats.plasterWarm);
  bookPages.position.set(-0.74, tableH + 0.027, 0.05);
  bookPages.rotation.y = 0.14;
  group.add(bookPages);

  // Small brass sign plaque on right side of stand
  const plaqueBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.04, 0.12)), mats.darkTimber);
  plaqueBase.position.set(0.74, tableH + 0.023, 0.06);
  group.add(plaqueBase);
  const plaquePanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.28, 0.025)), mats.gildedBronze);
  plaquePanel.position.set(0.74, tableH + 0.163, 0.06);
  plaquePanel.rotation.x = -0.14;
  group.add(plaquePanel);

  // Bamboo cylinder (`签筒`) pivot seated centered on tray
  const cylinderPivot = new THREE.Group();
  cylinderPivot.name = "V93_Fortune_Cylinder_Pivot";
  cylinderPivot.position.set(0, tableH + 0.034, 0);
  group.add(cylinderPivot);

  const cylH = 0.36;
  const cylR = 0.088;
  // Outer thick bamboo barrel (hollow top rim achieved with open cylinder + inner dark core)
  const outerWall = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(cylR, cylR * 0.94, cylH, 24, 1, true)),
    bambooMat,
  );
  outerWall.position.y = cylH * 0.5;
  outerWall.castShadow = true;
  cylinderPivot.add(outerWall);

  // Solid base disk & inner dark cavity liner
  const baseDisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(cylR * 0.99, cylR * 1.04, 0.042, 24)), bambooDarkMat);
  baseDisk.position.y = 0.021;
  cylinderPivot.add(baseDisk);
  const innerLiner = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(cylR * 0.85, cylR * 0.82, cylH - 0.04, 20, 1, true)),
    bambooDarkMat,
  );
  innerLiner.material = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2914,
      roughness: 0.9,
      side: THREE.BackSide,
    }),
  );
  innerLiner.position.y = cylH * 0.5 + 0.01;
  cylinderPivot.add(innerLiner);

  // Rounded top lip torus rim + two raised bamboo node rings
  const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(cylR * 0.92, 0.011, 10, 24)), bambooDarkMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = cylH;
  cylinderPivot.add(rim);

  for (const ry of [0.11, 0.25]) {
    const nodeRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(cylR * 0.985, 0.008, 8, 24)), bambooDarkMat);
    nodeRing.rotation.x = Math.PI * 0.5;
    nodeRing.position.y = ry;
    cylinderPivot.add(nodeRing);
  }

  // Front vermilion & gold `灵签` badge wrapping forward face (+Z) of cylinder
  const labelTex = createCylinderLabelTexture();
  if (labelTex) ownedTex.push(labelTex);
  const labelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: labelTex ? 0xffffff : 0x7c2019,
      ...(labelTex ? { map: labelTex } : {}),
      roughness: 0.48,
      metalness: 0.22,
    }),
  );
  const labelPatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.085, 0.012)), labelMat);
  labelPatch.position.set(0, 0.18, cylR + 0.003);
  cylinderPivot.add(labelPatch);

  // 20 protruding numbered bamboo fortune sticks (`竹签`) arranged organically inside the barrel
  const stickGeo = trackGeo(new THREE.BoxGeometry(0.013, 0.42, 0.0055));
  const tipGeo = trackGeo(new THREE.BoxGeometry(0.0135, 0.055, 0.006));
  const stickGroups: Array<{ group: THREE.Group; baseRotX: number; baseRotZ: number; baseY: number; phase: number }> = [];
  for (let i = 0; i < V93_FORTUNE_STICK_COUNT; i++) {
    const sg = new THREE.Group();
    const ang = (i / V93_FORTUNE_STICK_COUNT) * Math.PI * 2 + (i % 3) * 0.19;
    const rad = i < 12 ? 0.048 : 0.025;
    const baseY = 0.265 + (i % 4) * 0.016;
    const baseRotX = Math.sin(ang) * (0.09 + (i % 3) * 0.035);
    const baseRotZ = -Math.cos(ang) * (0.09 + ((i + 1) % 3) * 0.035);
    sg.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
    sg.rotation.set(baseRotX, ang, baseRotZ);

    const shaft = new THREE.Mesh(stickGeo, stickMat);
    sg.add(shaft);
    const tip = new THREE.Mesh(tipGeo, stickTipMat);
    tip.position.y = 0.185;
    sg.add(tip);
    cylinderPivot.add(sg);
    stickGroups.push({ group: sg, baseRotX, baseRotZ, baseY, phase: i * 1.13 });
  }

  // Dedicated drawn fortune stick that rises unmistakably above the cluster when drawn
  const drawnStickMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.48, 0.007)),
    drawnStickMat,
  );
  drawnStickMesh.name = "V93_Drawn_Fortune_Stick";
  const drawnTip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0165, 0.068, 0.0075)), stickTipMat);
  drawnTip.position.y = 0.208;
  drawnStickMesh.add(drawnTip);
  const drawnBaseY = 0.24;
  drawnStickMesh.position.set(0, drawnBaseY, 0.015);
  cylinderPivot.add(drawnStickMesh);

  // Translucent frosted Fresnel monk NPC standing calmly behind the fortune stand facing visitors (+Z)
  const monkNpc = createV92FortuneMonkNpc();
  monkNpc.group.position.set(0, 0.021, -0.84);
  group.add(monkNpc.group);

  // Tight colliders for the expanded fortune stand & backdrop screen
  const colliders: V92CollisionBox[] = [
    {
      id: "COL_#03_FORTUNE_STAND",
      minX: sx - tableW * 0.5 - 0.12,
      maxX: sx + tableW * 0.5 + 0.12,
      minZ: sz - tableD * 0.5 - 0.12,
      maxZ: sz + tableD * 0.5 + 0.12,
      minY: sy,
      maxY: sy + tableH + 0.5,
      kind: "prop",
    },
    {
      id: "COL_#03_FORTUNE_SCREEN",
      minX: sx - screenW * 0.5 - 0.12,
      maxX: sx + screenW * 0.5 + 0.12,
      minZ: sz + screenZ - 0.16,
      maxZ: sz + screenZ + 0.16,
      minY: sy,
      maxY: sy + screenH,
      kind: "wall",
    },
  ];

  // Isolated per-session draw state map (never leaks across sessions/users)
  const sessionResults = new Map<string, V92FortuneDrawRecord>();
  const sessionCounts = new Map<string, number>();

  let animPhase: "idle" | "shaking" | "rising" | "revealed" = "idle";
  let animTimer = 0;
  let pendingRecord: V92FortuneDrawRecord | null = null;
  let pendingCallback: ((record: V92FortuneDrawRecord) => void) | undefined;

  const findNearest = (x: number, y: number, z: number, maxDist = 5.0): V92FortuneNearby | null => {
    if (Math.abs(y - sy) > 2.2) return null;
    const d = Math.hypot(x - sx, z - sz);
    if (d > maxDist) return null;
    return { distanceM: d, standPos: [sx, sy, sz] };
  };

  const startDraw = (
    sessionId: string,
    onReveal?: (record: V92FortuneDrawRecord) => void,
  ) => {
    if (animPhase === "shaking" || animPhase === "rising") {
      return { started: false, pendingRecord: null };
    }
    const safeSession = sessionId || "default-session";
    const nextCount = (sessionCounts.get(safeSession) ?? 0) + 1;
    sessionCounts.set(safeSession, nextCount);
    const lot = V92_FORTUNE_LOTS[pickRandomIndex(V92_FORTUNE_LOTS.length)];
    const record: V92FortuneDrawRecord = {
      sessionId: safeSession,
      drawCount: nextCount,
      lot,
      drawnAtIso: new Date().toISOString(),
    };
    pendingRecord = record;
    pendingCallback = onReveal;
    animPhase = "shaking";
    animTimer = 0;
    // Reset cylinder & drawn stick cleanly before shaking
    drawnStickMesh.position.set(0, drawnBaseY, 0.015);
    drawnStickMesh.rotation.set(0, 0, 0);
    return { started: true, pendingRecord: record };
  };

  const update = (dt: number) => {
    monkNpc.update(dt, animPhase === "shaking" || animPhase === "rising");
    if (animPhase === "idle") return;
    animTimer += Math.max(0, dt);

    if (animPhase === "shaking") {
      const p = Math.min(1, animTimer / V93_FORTUNE_SHAKE_DURATION_S);
      const env = Math.sin(p * Math.PI); // smooth start & stop envelope
      // Tilted rhythmic shaking motion like holding a temple bamboo cylinder
      cylinderPivot.rotation.x = 0.24 * env + Math.sin(animTimer * 28) * 0.14 * env;
      cylinderPivot.rotation.z = Math.cos(animTimer * 22) * 0.11 * env;
      cylinderPivot.position.y = tableH + 0.034 + Math.abs(Math.sin(animTimer * 26)) * 0.055 * env;
      // Rattle individual bamboo sticks subtly during the shake
      for (let i = 0; i < stickGroups.length; i++) {
        const s = stickGroups[i];
        s.group.position.y = s.baseY + Math.abs(Math.sin(animTimer * 24 + s.phase)) * 0.04 * env;
      }
      if (p >= 1) {
        cylinderPivot.rotation.set(0, 0, 0);
        cylinderPivot.position.y = tableH + 0.034;
        for (let i = 0; i < stickGroups.length; i++) {
          const s = stickGroups[i];
          s.group.position.y = s.baseY;
        }
        animPhase = "rising";
        animTimer = 0;
      }
    } else if (animPhase === "rising") {
      const p = Math.min(1, animTimer / V93_FORTUNE_RISE_DURATION_S);
      const easeOut = 1 - Math.pow(1 - p, 3);
      drawnStickMesh.position.y = drawnBaseY + 0.36 * easeOut;
      drawnStickMesh.position.z = 0.015 + 0.025 * easeOut;
      drawnStickMesh.rotation.x = 0.16 * easeOut;
      if (p >= 1) {
        animPhase = "revealed";
        animTimer = 0;
        if (pendingRecord) {
          sessionResults.set(pendingRecord.sessionId, pendingRecord);
          const cb = pendingCallback;
          const doneRec = pendingRecord;
          pendingCallback = undefined;
          cb?.(doneRec);
        }
      }
    }
  };

  return {
    group,
    colliders,
    cylinderPivot,
    drawnStickMesh,
    stickCount: V93_FORTUNE_STICK_COUNT,
    standPos: [sx, sy, sz],
    findNearest,
    startDraw,
    update,
    getSessionResult: (sessionId: string) => sessionResults.get(sessionId) ?? null,
    isShaking: () => animPhase === "shaking" || animPhase === "rising",
    isRevealed: () => animPhase === "revealed",
    getActiveAnimationPhase: () => animPhase,
    dispose: () => {
      monkNpc.dispose();
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
      ownedTex.forEach((t) => t.dispose());
    },
  };
}
