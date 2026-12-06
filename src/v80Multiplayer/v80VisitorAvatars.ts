import * as THREE from "three";
import type {
  V80AvatarPreset,
  V80Posture,
  V80VisitorState,
} from "@/v80Multiplayer/v80PresenceTypes";

interface AvatarPalette {
  outerRobe: THREE.MeshStandardMaterial;
  innerTunic: THREE.MeshStandardMaterial;
  shawlTrim: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  beads: THREE.MeshStandardMaterial;
}

interface RemoteAvatarRig {
  id: string;
  preset: V80AvatarPreset;
  lod: THREE.LOD;
  highBodyPivot: THREE.Group;
  lowBodyMesh: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  curX: number;
  curY: number;
  curZ: number;
  curYawRad: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYawRad: number;
  posture: V80Posture;
  speed: number;
  phaseOffset: number;
}

function normalizeAngleDeltaRad(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * 静默同游访客三维角色管理器（零文字名牌、零气泡、零聊天交互）：
 * - 使用复合几何角色模型（素雅禅服/海青/斗笠香客背包）与 LOD 远近切换
 * - 平滑指数阻尼插值位移与转身角度
 * - 支持站立、行禅漫步、合十礼敬（bow）、坐禅静坐（meditate）姿态
 * - 同处窄路时提供轻柔的水平避让偏移以减少人物穿插
 */
export class V80VisitorAvatarManager {
  public readonly group = new THREE.Group();
  private readonly castShadow: boolean;
  private readonly rigs = new Map<string, RemoteAvatarRig>();
  private readonly disposables: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly palettes: Record<V80AvatarPreset, AvatarPalette>;

  // Shared geometries across all visitor LODs to keep GPU memory tight
  private readonly skirtGeo: THREE.BufferGeometry;
  private readonly torsoGeo: THREE.BufferGeometry;
  private readonly shawlGeo: THREE.BufferGeometry;
  private readonly headGeo: THREE.BufferGeometry;
  private readonly armGeo: THREE.BufferGeometry;
  private readonly handGeo: THREE.BufferGeometry;
  private readonly beadsGeo: THREE.BufferGeometry;
  private readonly satchelGeo: THREE.BufferGeometry;
  private readonly lowBodyGeo: THREE.BufferGeometry;
  private readonly lowHeadGeo: THREE.BufferGeometry;

  constructor(castShadow: boolean) {
    this.castShadow = castShadow;
    this.group.name = "v80-silent-visitor-avatars";

    const makePal = (
      robeHex: number,
      tunicHex: number,
      trimHex: number,
      skinHex = 0xd9b89c,
    ): AvatarPalette => {
      const outerRobe = new THREE.MeshStandardMaterial({
        color: robeHex,
        roughness: 0.84,
        metalness: 0.04,
      });
      const innerTunic = new THREE.MeshStandardMaterial({
        color: tunicHex,
        roughness: 0.78,
        metalness: 0.05,
      });
      const shawlTrim = new THREE.MeshStandardMaterial({
        color: trimHex,
        roughness: 0.62,
        metalness: 0.08,
      });
      const skin = new THREE.MeshStandardMaterial({
        color: skinHex,
        roughness: 0.68,
        metalness: 0.02,
      });
      const beads = new THREE.MeshStandardMaterial({
        color: 0x4b2f1d,
        roughness: 0.36,
        metalness: 0.14,
      });
      this.ownedMaterials.push(outerRobe, innerTunic, shawlTrim, skin, beads);
      return { outerRobe, innerTunic, shawlTrim, skin, beads };
    };

    this.palettes = {
      "lay-robe": makePal(0x3f4c59, 0xe8dfd0, 0x8f7a56),
      "monastic-amber": makePal(0x7b4c28, 0xc78936, 0x9b6424),
      "monastic-grey": makePal(0x5b6064, 0x3f4346, 0x857c6a),
      "mountain-pilgrim": makePal(0x475948, 0xd8cdb8, 0x8c5533),
    };

    // High-detail parts (bottom-center pivot: feet at Y = 0)
    this.skirtGeo = new THREE.CylinderGeometry(0.18, 0.27, 0.78, 12);
    this.skirtGeo.translate(0, 0.39, 0);

    this.torsoGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.56, 12);
    this.torsoGeo.translate(0, 0.28, 0);

    this.shawlGeo = new THREE.TorusGeometry(0.165, 0.036, 8, 16);
    this.shawlGeo.rotateX(Math.PI * 0.5);
    this.shawlGeo.translate(0, 0.53, 0);

    this.headGeo = new THREE.SphereGeometry(0.128, 14, 12);
    this.headGeo.translate(0, 0.14, 0);

    this.armGeo = new THREE.CylinderGeometry(0.044, 0.052, 0.46, 8);
    this.armGeo.translate(0, -0.21, 0);

    this.handGeo = new THREE.SphereGeometry(0.042, 8, 6);
    this.handGeo.translate(0, -0.45, 0);

    this.beadsGeo = new THREE.TorusGeometry(0.125, 0.015, 6, 14);
    this.beadsGeo.rotateX(Math.PI * 0.42);
    this.beadsGeo.translate(0, 0.47, 0.04);

    this.satchelGeo = new THREE.BoxGeometry(0.18, 0.24, 0.1);
    this.satchelGeo.translate(0, 0.28, 0.17);

    // Low-detail silhouette LOD (>34m)
    this.lowBodyGeo = new THREE.CylinderGeometry(0.17, 0.26, 1.32, 8);
    this.lowBodyGeo.translate(0, 0.66, 0);
    this.lowHeadGeo = new THREE.SphereGeometry(0.125, 8, 6);
    this.lowHeadGeo.translate(0, 1.46, 0);

    this.disposables.push(
      this.skirtGeo,
      this.torsoGeo,
      this.shawlGeo,
      this.headGeo,
      this.armGeo,
      this.handGeo,
      this.beadsGeo,
      this.satchelGeo,
      this.lowBodyGeo,
      this.lowHeadGeo,
    );
  }

  private createAvatarRig(state: V80VisitorState): RemoteAvatarRig {
    const pal = this.palettes[state.avatarPreset] ?? this.palettes["lay-robe"];
    const lod = new THREE.LOD();
    lod.name = `visitor-avatar-${state.id}`;

    // Level 0: Composite multi-part articulated visitor
    const hiGroup = new THREE.Group();
    const highBodyPivot = new THREE.Group();
    hiGroup.add(highBodyPivot);

    const skirtMesh = new THREE.Mesh(this.skirtGeo, pal.outerRobe);
    skirtMesh.castShadow = this.castShadow;
    skirtMesh.receiveShadow = true;
    highBodyPivot.add(skirtMesh);

    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.76, 0);
    highBodyPivot.add(torsoGroup);

    const torsoMesh = new THREE.Mesh(this.torsoGeo, pal.innerTunic);
    torsoMesh.castShadow = this.castShadow;
    torsoGroup.add(torsoMesh);

    const shawlMesh = new THREE.Mesh(this.shawlGeo, pal.shawlTrim);
    torsoGroup.add(shawlMesh);

    const beadsMesh = new THREE.Mesh(this.beadsGeo, pal.beads);
    torsoGroup.add(beadsMesh);

    if (state.avatarPreset === "mountain-pilgrim") {
      const satchel = new THREE.Mesh(this.satchelGeo, pal.shawlTrim);
      torsoGroup.add(satchel);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.56, 0);
    torsoGroup.add(headGroup);
    const headMesh = new THREE.Mesh(this.headGeo, pal.skin);
    headMesh.castShadow = this.castShadow;
    headGroup.add(headMesh);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.205, 0.51, 0);
    leftArmPivot.add(
      new THREE.Mesh(this.armGeo, pal.outerRobe),
      new THREE.Mesh(this.handGeo, pal.skin),
    );
    torsoGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.205, 0.51, 0);
    rightArmPivot.add(
      new THREE.Mesh(this.armGeo, pal.outerRobe),
      new THREE.Mesh(this.handGeo, pal.skin),
    );
    torsoGroup.add(rightArmPivot);

    // Level 1: Simplified distant visitor silhouette
    const loGroup = new THREE.Group();
    const lowBodyMesh = new THREE.Mesh(this.lowBodyGeo, pal.outerRobe);
    const lowHeadMesh = new THREE.Mesh(this.lowHeadGeo, pal.skin);
    loGroup.add(lowBodyMesh, lowHeadMesh);

    lod.addLevel(hiGroup, 0);
    lod.addLevel(loGroup, 34);

    // Three.js yaw 0 faces -Z; character local front is -Z (head/chest symmetric)
    const yawRad = THREE.MathUtils.degToRad(state.yawDeg);
    lod.position.set(state.x, state.y, state.z);
    lod.rotation.y = yawRad;
    this.group.add(lod);

    return {
      id: state.id,
      preset: state.avatarPreset,
      lod,
      highBodyPivot,
      lowBodyMesh,
      leftArmPivot,
      rightArmPivot,
      torsoGroup,
      headGroup,
      curX: state.x,
      curY: state.y,
      curZ: state.z,
      curYawRad: yawRad,
      targetX: state.x,
      targetY: state.y,
      targetZ: state.z,
      targetYawRad: yawRad,
      posture: state.posture,
      speed: state.speed,
      phaseOffset: (state.id.charCodeAt(state.id.length - 1) || 1) * 0.7,
    };
  }

  private readonly rigList: RemoteAvatarRig[] = [];

  public syncVisitors(remoteVisitors: readonly V80VisitorState[]): void {
    let changed = false;
    const activeIds = new Set<string>();
    for (const v of remoteVisitors) {
      activeIds.add(v.id);
      const existing = this.rigs.get(v.id);
      if (!existing) {
        this.rigs.set(v.id, this.createAvatarRig(v));
        changed = true;
      } else {
        existing.targetX = v.x;
        existing.targetY = v.y;
        existing.targetZ = v.z;
        existing.targetYawRad = THREE.MathUtils.degToRad(v.yawDeg);
        existing.posture = v.posture;
        existing.speed = v.speed;
      }
    }

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(rig.lod);
        this.rigs.delete(id);
        changed = true;
      }
    }

    if (changed) {
      this.rigList.length = 0;
      for (const rig of this.rigs.values()) {
        this.rigList.push(rig);
      }
    }
  }

  public update(
    dtSec: number,
    elapsedSec: number,
    camera: THREE.Camera,
    localFeetPos: readonly [number, number, number],
  ): void {
    const rigList = this.rigList;
    if (rigList.length === 0) return;
    const alphaPos = 1 - Math.exp(-10 * dtSec);
    const alphaRot = 1 - Math.exp(-12 * dtSec);

    for (let i = 0; i < rigList.length; i++) {
      const rig = rigList[i];

      // Subtle personal-space horizontal visual separation from local visitor & peers
      let sepX = 0;
      let sepZ = 0;
      const dxLocal = rig.targetX - localFeetPos[0];
      const dyLocal = rig.targetY - localFeetPos[1];
      const dzLocal = rig.targetZ - localFeetPos[2];
      const distLocal = Math.hypot(dxLocal, dzLocal);
      if (Math.abs(dyLocal) < 1.2 && distLocal < 0.75) {
        const push = (0.75 - distLocal) * 0.65;
        if (distLocal > 0.001) {
          sepX += (dxLocal / distLocal) * push;
          sepZ += (dzLocal / distLocal) * push;
        } else {
          sepX += 0.55;
        }
      }

      for (let j = 0; j < rigList.length; j++) {
        if (i === j) continue;
        const other = rigList[j];
        const dx = rig.targetX - other.targetX;
        const dy = rig.targetY - other.targetY;
        const dz = rig.targetZ - other.targetZ;
        const d = Math.hypot(dx, dz);
        if (Math.abs(dy) < 1.2 && d > 0.001 && d < 0.68) {
          const push = (0.68 - d) * 0.45;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
      }

      const goalX = rig.targetX + sepX;
      const goalZ = rig.targetZ + sepZ;
      rig.curX += (goalX - rig.curX) * alphaPos;
      rig.curY += (rig.targetY - rig.curY) * alphaPos;
      rig.curZ += (goalZ - rig.curZ) * alphaPos;
      rig.curYawRad +=
        normalizeAngleDeltaRad(rig.curYawRad, rig.targetYawRad) * alphaRot;

      rig.lod.position.set(rig.curX, rig.curY, rig.curZ);
      rig.lod.rotation.y = rig.curYawRad;

      // Posture animation
      const t = elapsedSec * 5.2 + rig.phaseOffset;
      let targetPivotY = 0;
      let targetTorsoPitch = 0;
      let targetLeftArmX = 0;
      let targetRightArmX = 0;
      let targetArmInwardZ = 0;

      if (rig.posture === "meditate") {
        targetPivotY = -0.56;
        targetArmInwardZ = 0.24;
        targetLeftArmX = -0.55;
        targetRightArmX = -0.55;
      } else if (rig.posture === "bow") {
        targetTorsoPitch = -0.34;
        targetArmInwardZ = 0.28;
        targetLeftArmX = -1.05;
        targetRightArmX = -1.05;
      } else if (rig.posture === "walk" || rig.speed > 0.22) {
        const stride = Math.sin(t) * Math.min(0.38, 0.22 + rig.speed * 0.05);
        targetPivotY = Math.abs(Math.sin(t)) * 0.028;
        targetLeftArmX = stride;
        targetRightArmX = -stride;
      } else {
        // Serene breathing idle
        targetPivotY = Math.sin(elapsedSec * 1.4 + rig.phaseOffset) * 0.008;
      }

      rig.highBodyPivot.position.y = THREE.MathUtils.damp(
        rig.highBodyPivot.position.y,
        targetPivotY,
        10,
        dtSec,
      );
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
        rig.torsoGroup.rotation.x,
        targetTorsoPitch,
        9,
        dtSec,
      );
      rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(
        rig.leftArmPivot.rotation.x,
        targetLeftArmX,
        11,
        dtSec,
      );
      rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(
        rig.rightArmPivot.rotation.x,
        targetRightArmX,
        11,
        dtSec,
      );
      rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(
        rig.leftArmPivot.rotation.z,
        targetArmInwardZ,
        10,
        dtSec,
      );
      rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(
        rig.rightArmPivot.rotation.z,
        -targetArmInwardZ,
        10,
        dtSec,
      );

      rig.lowBodyMesh.position.y = rig.posture === "meditate" ? -0.45 : 0;
      rig.lod.update(camera);
    }
  }

  public dispose(): void {
    this.rigs.clear();
    this.group.clear();
    for (const g of this.disposables) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
  }
}
