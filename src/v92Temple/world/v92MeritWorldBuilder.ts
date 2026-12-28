import * as THREE from "three";
import type { CliffRoomRecord, MeritTreeRecord } from "../merit/v92MeritTypes";

export const CLIFF_CORRIDOR_CENTER_X = 172;
export const CLIFF_CORRIDOR_CENTER_Z = -222;
export const CLIFF_SLOTS_PER_FLOOR = 8;
export const CLIFF_BAY_WIDTH = 4.6;
export const CLIFF_FLOOR_HEIGHT = 4.4;

export const MERIT_FOREST_CENTER_X = 190;
export const MERIT_FOREST_CENTER_Z = 150;

export interface NearbyCliffDoor {
  doorId: string;
  doorNumber: number;
  floor: number;
  isOpen: boolean;
  record: CliffRoomRecord | null;
  distanceM: number;
}

export interface V92MeritWorldHandle {
  group: THREE.Group;
  syncCliffRooms: (rooms: CliffRoomRecord[]) => void;
  syncForestTrees: (trees: MeritTreeRecord[]) => void;
  toggleDoor: (doorId: string) => { ok: boolean; isOpen: boolean; label: string };
  findNearestCliffDoor: (x: number, y: number, z: number) => NearbyCliffDoor | null;
  getCliffDoorTeleport: (doorNumber: number) => { x: number; z: number; yawDeg: number };
  update: (dt: number, camX: number, camZ: number) => void;
  dispose: () => void;
}

function makeNameplateTexture(
  topText: string,
  bottomText: string,
  material: "wood" | "bronze" | "stone",
  agedFactor: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  if (material === "bronze") {
    ctx.fillStyle = agedFactor > 0.5 ? "#4d4c3e" : "#5e4a2b";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = agedFactor > 0.5 ? "#8b8f74" : "#c8a35a";
  } else if (material === "wood") {
    ctx.fillStyle = agedFactor > 0.5 ? "#4f4338" : "#5f3d26";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = agedFactor > 0.5 ? "#9c8f7d" : "#cfa867";
  } else {
    ctx.fillStyle = "#3f4342";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "#7a807e";
  }

  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = material === "stone" ? "#b7bfbd" : "#f7ebd1";
  ctx.font = "bold 30px serif";
  ctx.fillText(topText.slice(0, 10), 128, 48);

  if (bottomText) {
    ctx.fillStyle = material === "bronze" ? "#e9cd83" : "#d9be8d";
    ctx.font = "22px serif";
    ctx.fillText(bottomText.slice(0, 12), 128, 88);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#2b211a";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = "#cfa557";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f4dfb0";
  ctx.font = "bold 54px serif";
  ctx.fillText(title, 256, 66);
  ctx.fillStyle = "#d1be95";
  ctx.font = "24px serif";
  ctx.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface DoorNode {
  doorId: string;
  doorNumber: number;
  floor: number;
  slot: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  pivot: THREE.Group;
  leafMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  plateTex: THREE.CanvasTexture;
  lampMat: THREE.MeshStandardMaterial;
  targetOpen: boolean;
  openProgress: number;
  record: CliffRoomRecord | null;
}

export function buildV92MeritWorld(getTerrainY: (x: number, z: number) => number): V92MeritWorldHandle {
  const group = new THREE.Group();
  group.name = "V93_MERIT_WORLD";

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  // --- Shared Materials ---
  const cliffStoneMat = track(new THREE.MeshStandardMaterial({ color: 0x626663, roughness: 0.94, metalness: 0.04 }));
  const plankWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x6c4c34, roughness: 0.86, metalness: 0.05 }));
  const darkBeamMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2a1f, roughness: 0.82 }));
  const caveFloorMat = track(new THREE.MeshStandardMaterial({ color: 0x4f504d, roughness: 0.92 }));
  const cushionMat = track(new THREE.MeshStandardMaterial({ color: 0x8b3a2e, roughness: 0.9 }));
  const stonePadMat = track(new THREE.MeshStandardMaterial({ color: 0x8f8e86, roughness: 0.88 }));

  // =========================================================================
  // 1. CLIFFSIDE MONASTIC RETREAT CORRIDOR (后山崖壁僧房)
  // =========================================================================
  const cliffGroup = new THREE.Group();
  cliffGroup.name = "CLIFFSIDE_RETREAT_CORRIDOR";
  const baseCliffY = getTerrainY(CLIFF_CORRIDOR_CENTER_X, CLIFF_CORRIDOR_CENTER_Z);
  cliffGroup.position.set(CLIFF_CORRIDOR_CENTER_X, baseCliffY, CLIFF_CORRIDOR_CENTER_Z);
  group.add(cliffGroup);

  const totalWidth = CLIFF_SLOTS_PER_FLOOR * CLIFF_BAY_WIDTH + 6;
  const cliffWallGeo = track(new THREE.BoxGeometry(totalWidth + 6, 13.5, 9));
  const cliffWall = new THREE.Mesh(cliffWallGeo, cliffStoneMat);
  cliffWall.position.set(0, 6.2, -5.2);
  cliffGroup.add(cliffWall);

  // Subtle rock crown ledges for silhouette
  const crownGeo = track(new THREE.BoxGeometry(totalWidth + 10, 2.0, 11.2));
  const crown = new THREE.Mesh(crownGeo, cliffStoneMat);
  crown.position.set(0, 12.6, -5.0);
  cliffGroup.add(crown);

  // Entrance signboard
  const cliffSignGeo = track(new THREE.PlaneGeometry(6.8, 2.1));
  const cliffSignTex = track(makeSignTexture("后山崖壁僧房", "第九阶「清修客」依序开凿 · 永久保留"));
  const cliffSignMat = track(new THREE.MeshStandardMaterial({ map: cliffSignTex, roughness: 0.6 }));
  const cliffSign = new THREE.Mesh(cliffSignGeo, cliffSignMat);
  cliffSign.position.set(0, 10.6, -0.5);
  cliffGroup.add(cliffSign);

  // Timber plank walkways & cave interiors for 2 floors (16 sequential rooms #001..#016)
  const walkwayGeo = track(new THREE.BoxGeometry(totalWidth, 0.32, 3.0));
  const railGeo = track(new THREE.BoxGeometry(totalWidth, 0.1, 0.12));
  const postGeo = track(new THREE.BoxGeometry(0.16, 1.1, 0.16));
  const cellGeo = track(new THREE.BoxGeometry(3.2, 3.1, 3.8));
  const benchGeo = track(new THREE.BoxGeometry(1.1, 0.25, 0.7));
  const leafGeo = track(new THREE.BoxGeometry(1.35, 2.45, 0.08));
  const plateGeo = track(new THREE.PlaneGeometry(1.3, 0.65));
  const lampGeo = track(new THREE.SphereGeometry(0.16, 8, 8));

  const doorNodes: DoorNode[] = [];
  const totalPosts = CLIFF_SLOTS_PER_FLOOR * 2 + 2;
  const postInst = new THREE.InstancedMesh(postGeo, darkBeamMat, totalPosts * 2);
  let postIdx = 0;
  const dummy = new THREE.Object3D();

  for (let floor = 1; floor <= 2; floor++) {
    const fy = (floor - 1) * CLIFF_FLOOR_HEIGHT;
    const walkway = new THREE.Mesh(walkwayGeo, plankWoodMat);
    walkway.position.set(0, fy + 0.16, 1.65);
    cliffGroup.add(walkway);

    const rail = new THREE.Mesh(railGeo, darkBeamMat);
    rail.position.set(0, fy + 1.18, 3.05);
    cliffGroup.add(rail);

    for (let p = 0; p <= CLIFF_SLOTS_PER_FLOOR; p++) {
      const px = -((CLIFF_SLOTS_PER_FLOOR * CLIFF_BAY_WIDTH) / 2) + p * CLIFF_BAY_WIDTH;
      dummy.position.set(px, fy + 0.75, 3.05);
      dummy.updateMatrix();
      postInst.setMatrixAt(postIdx++, dummy.matrix);
    }

    for (let slot = 0; slot < CLIFF_SLOTS_PER_FLOOR; slot++) {
      const doorNumber = (floor - 1) * CLIFF_SLOTS_PER_FLOOR + slot + 1;
      const doorId = `cliff_${String(doorNumber).padStart(3, "0")}`;
      const localX = -((CLIFF_SLOTS_PER_FLOOR - 1) * CLIFF_BAY_WIDTH) / 2 + slot * CLIFF_BAY_WIDTH;

      // Carved stone-cave cell interior (3.2 × 3.8m visible when door opens!)
      const cell = new THREE.Mesh(cellGeo, caveFloorMat);
      cell.position.set(localX, fy + 1.72, -2.55);
      cell.material = caveFloorMat;
      cliffGroup.add(cell);

      // Meditation cushion seat inside cave
      const cushion = new THREE.Mesh(benchGeo, cushionMat);
      cushion.position.set(localX, fy + 0.45, -2.35);
      cliffGroup.add(cushion);

      // Interior warm lantern glow
      const lampMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffdf9a,
          emissive: 0xffb347,
          emissiveIntensity: 0.45,
          roughness: 0.4,
        }),
      );
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(localX, fy + 2.55, -2.05);
      cliffGroup.add(lamp);

      // Hinged door leaf
      const pivot = new THREE.Group();
      pivot.position.set(localX - 0.68, fy + 1.54, -0.62);
      const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x4b4844, roughness: 0.85 }));
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(0.68, 0, 0);
      pivot.add(leaf);
      cliffGroup.add(pivot);

      // Dynamic wood/bronze nameplate above doorway
      const plateTex = track(makeNameplateTexture(`#${String(doorNumber).padStart(3, "0")}`, "待开凿石龛", "stone", 0));
      const plateMat = track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.65 }));
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(localX, fy + 3.22, -0.52);
      cliffGroup.add(plate);

      doorNodes.push({
        doorId,
        doorNumber,
        floor,
        slot,
        worldX: CLIFF_CORRIDOR_CENTER_X + localX,
        worldY: baseCliffY + fy + 0.32,
        worldZ: CLIFF_CORRIDOR_CENTER_Z + 0.4,
        pivot,
        leafMat,
        plateMat,
        plateTex,
        lampMat,
        targetOpen: false,
        openProgress: 0,
        record: null,
      });
    }
  }
  postInst.count = postIdx;
  postInst.instanceMatrix.needsUpdate = true;
  cliffGroup.add(postInst);

  // Connecting wooden side ramp/stair from ground to floor 2
  const stairGeo = track(new THREE.BoxGeometry(2.2, 0.3, 6.2));
  const stair = new THREE.Mesh(stairGeo, plankWoodMat);
  stair.position.set(totalWidth / 2 - 1.2, 2.35, 0.9);
  stair.rotation.x = -0.68;
  cliffGroup.add(stair);

  // =========================================================================
  // 2. MERIT FOREST (功德林 — flat sunlit terrace at 190, 0, 150)
  // =========================================================================
  const forestGroup = new THREE.Group();
  forestGroup.name = "MERIT_FOREST_TERRACE";
  const baseForestY = getTerrainY(MERIT_FOREST_CENTER_X, MERIT_FOREST_CENTER_Z);
  forestGroup.position.set(MERIT_FOREST_CENTER_X, baseForestY, MERIT_FOREST_CENTER_Z);
  group.add(forestGroup);

  const forestPadGeo = track(new THREE.BoxGeometry(34, 0.14, 24));
  const forestPad = new THREE.Mesh(forestPadGeo, stonePadMat);
  forestPad.position.set(0, 0.02, 0);
  forestGroup.add(forestPad);

  // Entrance signboard
  const fPostGeo = track(new THREE.BoxGeometry(0.28, 3.8, 0.28));
  const fPostL = new THREE.Mesh(fPostGeo, darkBeamMat);
  fPostL.position.set(-2.6, 1.9, 10.6);
  const fPostR = new THREE.Mesh(fPostGeo, darkBeamMat);
  fPostR.position.set(2.6, 1.9, 10.6);
  const fSignGeo = track(new THREE.PlaneGeometry(5.2, 1.6));
  const fSignTex = track(makeSignTexture("功德林", "第十二阶种下首树 · 每五千点再添新枝"));
  const fSignMat = track(new THREE.MeshStandardMaterial({ map: fSignTex, roughness: 0.6 }));
  const fSign = new THREE.Mesh(fSignGeo, fSignMat);
  fSign.position.set(0, 3.35, 10.6);
  forestGroup.add(fPostL, fPostR, fSign);

  const MAX_TREES = 24;
  const trunkGeo = track(new THREE.CylinderGeometry(0.2, 0.34, 3.2, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c402d, roughness: 0.92 }));
  const crownConeGeo = track(new THREE.ConeGeometry(1.75, 4.2, 8));
  const ginkgoLeafMat = track(new THREE.MeshStandardMaterial({ color: 0x8ea044, roughness: 0.85 }));
  const tabletGeo = track(new THREE.PlaneGeometry(1.15, 0.58));

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, MAX_TREES);
  const crownInst = new THREE.InstancedMesh(crownConeGeo, ginkgoLeafMat, MAX_TREES);
  forestGroup.add(trunkInst, crownInst);

  const treeLabelGroup = new THREE.Group();
  forestGroup.add(treeLabelGroup);
  let treeLabelTexes: THREE.CanvasTexture[] = [];
  let treeLabelMats: THREE.MeshStandardMaterial[] = [];

  const getTreePos = (slotIndex: number): [number, number] => {
    const col = slotIndex % 6;
    const row = Math.floor(slotIndex / 6);
    return [-11.5 + col * 4.6, -7.2 + row * 4.6];
  };

  const syncForestTrees = (trees: MeritTreeRecord[]) => {
    treeLabelTexes.forEach((t) => t.dispose());
    treeLabelMats.forEach((m) => m.dispose());
    treeLabelTexes = [];
    treeLabelMats = [];
    treeLabelGroup.clear();

    // Always render 6 serene founding pines/ginkgos so the grove feels alive, then add real user-planted trees
    const count = Math.min(MAX_TREES, Math.max(6, trees.length));
    for (let i = 0; i < count; i++) {
      const [tx, tz] = getTreePos(i);
      const userTree = trees[i];
      const scale = userTree ? Math.min(1.32, 0.92 + userTree.annualRings * 0.08) : 0.82 + (i % 3) * 0.1;

      dummy.position.set(tx, 1.6 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 4.2 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);

      if (userTree) {
        const ringNote = userTree.annualRings > 0 ? ` · 年轮${userTree.annualRings}` : "";
        const tex = makeNameplateTexture(
          userTree.ownerName,
          `${userTree.plantedDate || "功德植树"}${ringNote}`,
          "wood",
          0,
        );
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
        const tablet = new THREE.Mesh(tabletGeo, mat);
        tablet.position.set(tx, 0.9, tz + 0.85);
        treeLabelGroup.add(tablet);
        treeLabelTexes.push(tex);
        treeLabelMats.push(mat);
      }
    }
    trunkInst.count = count;
    crownInst.count = count;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
  };
  syncForestTrees([]);

  const syncCliffRooms = (rooms: CliffRoomRecord[]) => {
    const byNum = new Map<number, CliffRoomRecord>();
    for (const r of rooms) byNum.set(r.doorNumber, r);

    for (const node of doorNodes) {
      const rec = byNum.get(node.doorNumber) ?? null;
      node.record = rec;
      const prevTex = node.plateTex;
      if (rec) {
        const idleDays = Math.max(0, (Date.now() - rec.lastEnteredAtMs) / 86400000);
        const agedFactor = Math.min(1, idleDays / 180);
        node.plateTex = makeNameplateTexture(
          rec.ownerName,
          rec.titleDisplay || `门牌 #${String(rec.doorNumber).padStart(3, "0")}`,
          rec.material,
          agedFactor,
        );
        node.leafMat.color.setHex(rec.material === "bronze" ? 0x6b5632 : 0x6c462b);
        node.lampMat.emissiveIntensity = rec.material === "bronze" ? 1.35 : 1.05;
      } else {
        node.plateTex = makeNameplateTexture(
          `#${String(node.doorNumber).padStart(3, "0")}`,
          "待开凿石龛",
          "stone",
          0,
        );
        node.leafMat.color.setHex(0x4b4844);
        node.lampMat.emissiveIntensity = 0.25;
      }
      node.plateMat.map = node.plateTex;
      node.plateMat.needsUpdate = true;
      prevTex.dispose();
    }
  };

  const toggleDoor = (doorId: string) => {
    const node = doorNodes.find((d) => d.doorId === doorId);
    if (!node) return { ok: false, isOpen: false, label: doorId };
    node.targetOpen = !node.targetOpen;
    const label = node.record
      ? `${node.record.ownerName}的崖壁僧房 #${String(node.doorNumber).padStart(3, "0")}`
      : `崖壁石龛 #${String(node.doorNumber).padStart(3, "0")}`;
    return { ok: true, isOpen: node.targetOpen, label };
  };

  const findNearestCliffDoor = (x: number, y: number, z: number): NearbyCliffDoor | null => {
    let best: DoorNode | null = null;
    let bestDist = 4.2;
    for (const node of doorNodes) {
      if (Math.abs(node.worldY - y) > 3.2) continue;
      const d = Math.hypot(node.worldX - x, node.worldZ - z);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    if (!best) return null;
    return {
      doorId: best.doorId,
      doorNumber: best.doorNumber,
      floor: best.floor,
      isOpen: best.targetOpen,
      record: best.record,
      distanceM: bestDist,
    };
  };

  const getCliffDoorTeleport = (doorNumber: number) => {
    const node = doorNodes.find((d) => d.doorNumber === doorNumber) ?? doorNodes[0];
    return {
      x: node.worldX,
      z: node.worldZ + 2.8,
      yawDeg: 0,
    };
  };

  const update = (dt: number, camX: number, camZ: number) => {
    // Chunked visibility culling for distant performance
    const cliffDist = Math.hypot(camX - CLIFF_CORRIDOR_CENTER_X, camZ - CLIFF_CORRIDOR_CENTER_Z);
    cliffGroup.visible = cliffDist < 320;
    const forestDist = Math.hypot(camX - MERIT_FOREST_CENTER_X, camZ - MERIT_FOREST_CENTER_Z);
    forestGroup.visible = forestDist < 320;

    for (const node of doorNodes) {
      const target = node.targetOpen ? 1 : 0;
      if (Math.abs(node.openProgress - target) > 0.002) {
        node.openProgress += (target - node.openProgress) * Math.min(1, dt * 6);
        node.pivot.rotation.y = node.openProgress * (Math.PI * 0.48);
      }
    }
  };

  const dispose = () => {
    doorNodes.forEach((n) => n.plateTex.dispose());
    treeLabelTexes.forEach((t) => t.dispose());
    treeLabelMats.forEach((m) => m.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    syncCliffRooms,
    syncForestTrees,
    toggleDoor,
    findNearestCliffDoor,
    getCliffDoorTeleport,
    update,
    dispose,
  };
}
