import * as THREE from "three";
import {
  createButterLampProp,
  createFlowerOfferingProp,
  createIncenseOfferingProp,
  createWishingPlaqueProp,
} from "@/aiTempleLab/aiTemplePropModels";
import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import { soundManager } from "@/lib/audio";
import { normalizeYawDeg, type SpatialCameraPose } from "@/spatial/spatialNavigation";

export type AiTempleInteractionId =
  | "light-lamp"
  | "offer-flower"
  | "offer-incense"
  | "make-wish"
  | "worship-bow";

export type AiTempleInteractionAnchor = {
  id: AiTempleInteractionId;
  title: string;
  actionLabel: string;
  zoneLabel: string;
  hintText: string;
  anchorPosition: [number, number, number];
  triggerRadius: number;
  supportingSurfaceTopY: number | null;
};

export type AiTempleRitualSnapshot = {
  lampLit: boolean;
  flowerCount: number;
  incenseCount: number;
  wishes: string[];
  bowCount: number;
  activeBowProgress: number | null;
  lastFeedback: string | null;
};

export type NearbyInteractionMatch = {
  anchor: AiTempleInteractionAnchor;
  distanceMeters: number;
};

export const AI_TEMPLE_WISH_PRESETS: readonly string[] = [
  "阖家安康 · 岁岁平安",
  "心境澄明 · 顺遂自在",
  "事业精进 · 笃行致远",
  "诸事和顺 · 吉祥圆满",
];

export const AI_TEMPLE_INTERACTION_ANCHORS: readonly AiTempleInteractionAnchor[] = [
  {
    id: "offer-incense",
    title: "青铜宝鼎香炉",
    actionLabel: "敬献清香",
    zoneLabel: "前院宝鼎处",
    hintText: "靠近香炉按 [E] 或点击宝鼎，于炉内敬插三柱清香",
    anchorPosition: [
      AI_TEMPLE_COORDS.bronzeCenserPos[0],
      AI_TEMPLE_COORDS.bronzeCenserBowlTopY,
      AI_TEMPLE_COORDS.bronzeCenserPos[2],
    ],
    triggerRadius: 2.9,
    supportingSurfaceTopY: AI_TEMPLE_COORDS.bronzeCenserBowlTopY,
  },
  {
    id: "make-wish",
    title: "古柏红木祈愿架",
    actionLabel: "悬挂祈愿牌",
    zoneLabel: "前院古柏旁",
    hintText: "靠近祈愿架按 [E] 或点击木架，亲手系上祈愿木牌",
    anchorPosition: [
      AI_TEMPLE_COORDS.wishingRackPos[0],
      AI_TEMPLE_COORDS.wishingRackHookTopY - 0.15,
      AI_TEMPLE_COORDS.wishingRackPos[2],
    ],
    triggerRadius: 2.75,
    supportingSurfaceTopY: AI_TEMPLE_COORDS.wishingRackHookTopY,
  },
  {
    id: "light-lamp",
    title: "大殿长明莲花灯台",
    actionLabel: "点燃酥油明灯",
    zoneLabel: "大雄宝殿内坛西侧",
    hintText: "临近灯台按 [E] 或点击灯盏，燃亮殿前智慧明灯",
    anchorPosition: [
      AI_TEMPLE_COORDS.mainLampStandPos[0],
      AI_TEMPLE_COORDS.mainLampStandTopY,
      AI_TEMPLE_COORDS.mainLampStandPos[2],
    ],
    triggerRadius: 2.1,
    supportingSurfaceTopY: AI_TEMPLE_COORDS.mainLampStandTopY,
  },
  {
    id: "offer-flower",
    title: "大殿紫檀供案",
    actionLabel: "敬献净瓶莲花",
    zoneLabel: "大雄宝殿供案正中",
    hintText: "行至供案前按 [E] 或点击供案，呈献青瓷净瓶莲花",
    anchorPosition: [
      AI_TEMPLE_COORDS.altarTablePos[0],
      AI_TEMPLE_COORDS.altarTableTopY,
      AI_TEMPLE_COORDS.altarTablePos[2],
    ],
    triggerRadius: 1.65,
    supportingSurfaceTopY: AI_TEMPLE_COORDS.altarTableTopY,
  },
  {
    id: "worship-bow",
    title: "大雄宝殿礼佛蒲团",
    actionLabel: "瞻礼三拜",
    zoneLabel: "大雄宝殿内坛正中",
    hintText: "立于蒲团近旁按 [E] 或点击蒲团，面向如来金像俯首致礼",
    anchorPosition: [
      AI_TEMPLE_COORDS.worshipCushionPos[0],
      AI_TEMPLE_COORDS.worshipCushionTopY,
      AI_TEMPLE_COORDS.worshipCushionPos[2],
    ],
    triggerRadius: 0.95,
    supportingSurfaceTopY: AI_TEMPLE_COORDS.worshipCushionTopY,
  },
];

const MAIN_HALL_INTERIOR_RITUAL_IDS = new Set<AiTempleInteractionId>([
  "light-lamp",
  "offer-flower",
  "worship-bow",
]);

export function findNearestTempleInteraction(
  pose: SpatialCameraPose,
  options?: { includeInterior?: boolean },
): NearbyInteractionMatch | null {
  const includeInterior = options?.includeInterior ?? true;
  let best: NearbyInteractionMatch | null = null;
  for (const anchor of AI_TEMPLE_INTERACTION_ANCHORS) {
    if (!includeInterior && MAIN_HALL_INTERIOR_RITUAL_IDS.has(anchor.id)) {
      continue;
    }
    const dx = pose.x - anchor.anchorPosition[0];
    const dz = pose.z - anchor.anchorPosition[2];
    const dist = Math.hypot(dx, dz);
    if (dist <= anchor.triggerRadius && (!best || dist < best.distanceMeters)) {
      best = { anchor, distanceMeters: dist };
    }
  }
  return best;
}

export type ActiveBowMotion = {
  startPose: SpatialCameraPose;
  targetYawDeg: number;
  elapsed: number;
  duration: number;
};

export class AiTempleInteractionController {
  public readonly group = new THREE.Group();
  public readonly raycastTargets: THREE.Object3D[] = [];

  private allHitMeshes: THREE.Object3D[] = [];
  private courtyardHitMeshes: THREE.Object3D[] = [];
  private interiorRitualsEnabled = true;
  private disposables: Array<() => void> = [];
  private lampProp: ReturnType<typeof createButterLampProp> | null = null;
  private incenseProps: Array<ReturnType<typeof createIncenseOfferingProp>> = [];
  private flowerProps: Array<ReturnType<typeof createFlowerOfferingProp>> = [];
  private wishingPlaques: Array<{
    group: THREE.Group;
    phase: number;
    dispose: () => void;
  }> = [];

  private state: AiTempleRitualSnapshot = {
    lampLit: false,
    flowerCount: 0,
    incenseCount: 0,
    wishes: [],
    bowCount: 0,
    activeBowProgress: null,
    lastFeedback: null,
  };

  private bowMotion: ActiveBowMotion | null = null;
  private animTime = 0;

  constructor() {
    this.group.name = "ai-temple-spatial-interactions";

    // Build invisible raycast proxy spheres aligned cleanly at each 3D ritual anchor
    const proxyGeo = new THREE.SphereGeometry(0.55, 10, 8);
    const proxyMat = new THREE.MeshBasicMaterial({
      visible: false,
    });
    this.disposables.push(() => {
      proxyGeo.dispose();
      proxyMat.dispose();
    });

    for (const anchor of AI_TEMPLE_INTERACTION_ANCHORS) {
      const hitMesh = new THREE.Mesh(proxyGeo, proxyMat);
      hitMesh.name = `interaction-hit-${anchor.id}`;
      hitMesh.position.set(
        anchor.anchorPosition[0],
        anchor.anchorPosition[1] + 0.15,
        anchor.anchorPosition[2],
      );
      hitMesh.userData.interactionId = anchor.id;
      this.group.add(hitMesh);
      this.allHitMeshes.push(hitMesh);
      if (!MAIN_HALL_INTERIOR_RITUAL_IDS.has(anchor.id)) {
        this.courtyardHitMeshes.push(hitMesh);
      }
      this.raycastTargets.push(hitMesh);
    }
  }

  public setInteriorRitualsEnabled(enabled: boolean) {
    this.interiorRitualsEnabled = enabled;
    this.raycastTargets.length = 0;
    this.raycastTargets.push(
      ...(enabled ? this.allHitMeshes : this.courtyardHitMeshes),
    );
    if (this.lampProp) {
      this.lampProp.group.visible = enabled;
    }
    for (const f of this.flowerProps) {
      f.group.visible = enabled;
    }
    if (!enabled) {
      this.clearBowMotion();
    }
  }

  public isInteriorRitualsEnabled(): boolean {
    return this.interiorRitualsEnabled;
  }

  public getSnapshot(): AiTempleRitualSnapshot {
    return {
      ...this.state,
      wishes: [...this.state.wishes],
    };
  }

  public isBowing(): boolean {
    return this.bowMotion !== null;
  }

  public clearBowMotion() {
    this.bowMotion = null;
    this.state.activeBowProgress = null;
  }

  public trigger(
    id: AiTempleInteractionId,
    options?: {
      wishText?: string;
      currentPose?: SpatialCameraPose;
      playAudio?: boolean;
    },
  ): { ok: boolean; feedback: string } {
    const playAudio = options?.playAudio ?? true;

    if (id === "light-lamp") {
      if (!this.lampProp) {
        const lamp = createButterLampProp();
        lamp.group.position.set(
          AI_TEMPLE_COORDS.mainLampStandPos[0],
          AI_TEMPLE_COORDS.mainLampStandTopY,
          AI_TEMPLE_COORDS.mainLampStandPos[2],
        );
        this.group.add(lamp.group);
        this.lampProp = lamp;
        this.disposables.push(lamp.dispose);
      }
      this.state.lampLit = true;
      this.state.lastFeedback = "已于大殿长明灯台燃亮酥油莲灯";
      if (playAudio) soundManager.playSfx("lamp");
      return { ok: true, feedback: this.state.lastFeedback };
    }

    if (id === "offer-flower") {
      const idx = Math.min(2, this.flowerProps.length);
      if (this.flowerProps.length < 3) {
        const offsetsX = [0, -0.58, 0.58];
        const flower = createFlowerOfferingProp();
        flower.group.position.set(
          AI_TEMPLE_COORDS.altarTablePos[0] + offsetsX[idx],
          AI_TEMPLE_COORDS.altarTableTopY,
          AI_TEMPLE_COORDS.altarTablePos[2] + 0.08,
        );
        this.group.add(flower.group);
        this.flowerProps.push(flower);
        this.disposables.push(flower.dispose);
      }
      this.state.flowerCount += 1;
      this.state.lastFeedback = "已于大雄宝殿紫檀供案敬献青瓷莲花";
      if (playAudio) soundManager.playSfx("flower");
      return { ok: true, feedback: this.state.lastFeedback };
    }

    if (id === "offer-incense") {
      if (this.incenseProps.length < 3) {
        const slotIndex = this.incenseProps.length;
        const dx = slotIndex === 0 ? 0 : slotIndex === 1 ? -0.14 : 0.14;
        const dz = slotIndex === 0 ? 0 : slotIndex === 1 ? 0.08 : -0.08;
        const inc = createIncenseOfferingProp();
        inc.group.position.set(
          AI_TEMPLE_COORDS.bronzeCenserPos[0] + dx,
          AI_TEMPLE_COORDS.bronzeCenserBowlTopY - 0.06,
          AI_TEMPLE_COORDS.bronzeCenserPos[2] + dz,
        );
        this.group.add(inc.group);
        this.incenseProps.push(inc);
        this.disposables.push(inc.dispose);
      }
      this.state.incenseCount += 1;
      this.state.lastFeedback = "已于前院青铜宝鼎敬献三柱清香，烟气袅袅";
      if (playAudio) soundManager.playSfx("incense");
      return { ok: true, feedback: this.state.lastFeedback };
    }

    if (id === "make-wish") {
      const text = (options?.wishText || AI_TEMPLE_WISH_PRESETS[0]).trim();
      const idx = this.wishingPlaques.length;
      if (idx < 6) {
        const plaqueSlots = [-0.2, 0.0, 0.2, -0.1, 0.1, 0.28];
        const px = AI_TEMPLE_COORDS.wishingRackPos[0] + plaqueSlots[idx];
        const plaque = createWishingPlaqueProp(idx);
        plaque.group.position.set(
          px,
          AI_TEMPLE_COORDS.wishingRackHookTopY,
          AI_TEMPLE_COORDS.wishingRackPos[2] + (idx >= 3 ? 0.045 : -0.02),
        );
        this.group.add(plaque.group);
        this.wishingPlaques.push({
          group: plaque.group,
          phase: idx * 1.15,
          dispose: plaque.dispose,
        });
        this.disposables.push(plaque.dispose);
      }
      this.state.wishes = [text, ...this.state.wishes.slice(0, 5)];
      this.state.lastFeedback = `已系挂祈愿木牌：「${text}」`;
      if (playAudio) soundManager.playSfx("qing-bell");
      return { ok: true, feedback: this.state.lastFeedback };
    }

    // worship-bow
    const pose = options?.currentPose;
    if (pose) {
      const dx = AI_TEMPLE_COORDS.buddhaStatuePos[0] - pose.x;
      const dz = AI_TEMPLE_COORDS.buddhaStatuePos[2] - pose.z;
      const targetYawDeg = THREE.MathUtils.radToDeg(Math.atan2(-dx, -dz));
      this.bowMotion = {
        startPose: { ...pose },
        targetYawDeg,
        elapsed: 0,
        duration: 3.2,
      };
      this.state.activeBowProgress = 0;
    }
    this.state.bowCount += 1;
    this.state.lastFeedback = "诚心瞻礼如来金像 · 礼毕归位";
    if (playAudio) {
      soundManager.playSfx("bow");
    }
    return { ok: true, feedback: this.state.lastFeedback };
  }

  public update(dtSec: number): SpatialCameraPose | null {
    this.animTime += dtSec;

    // 1. Subtle butter lamp flicker
    if (this.lampProp) {
      const pulse =
        1 +
        Math.sin(this.animTime * 9.5) * 0.08 +
        Math.cos(this.animTime * 15.2) * 0.05;
      this.lampProp.flameMesh.scale.set(1, pulse, 1);
      this.lampProp.pointLight.intensity = 1.85 * pulse;
    }

    // 2. Incense smoke wisps upward drift
    for (const inc of this.incenseProps) {
      for (const wisp of inc.wisps) {
        const phase = ((wisp.userData.phase as number) || 0) + this.animTime * 0.45;
        const cycle = phase % 1;
        wisp.position.y = 0.36 + cycle * 0.62;
        wisp.position.x =
          ((wisp.userData.baseX as number) || 0) + Math.sin(phase * 4.2) * 0.045;
        wisp.position.z =
          ((wisp.userData.baseZ as number) || 0) + Math.cos(phase * 3.1) * 0.035;
        const s = 0.65 + cycle * 1.4;
        wisp.scale.set(s, s * 1.25, s);
      }
    }

    // 3. Gentle wind sway on hung wishing plaques
    for (const plaque of this.wishingPlaques) {
      plaque.group.rotation.x = Math.sin(this.animTime * 1.45 + plaque.phase) * 0.055;
      plaque.group.rotation.z = Math.cos(this.animTime * 1.05 + plaque.phase) * 0.03;
    }

    // 4. Smooth worship bow camera trajectory (non-destructive, returns cleanly to start height)
    if (this.bowMotion) {
      this.bowMotion.elapsed += dtSec;
      const u = Math.min(1, this.bowMotion.elapsed / this.bowMotion.duration);
      this.state.activeBowProgress = u;

      const s = this.bowMotion.startPose;
      const yawDelta = normalizeYawDeg(this.bowMotion.targetYawDeg - s.yawDeg);
      const orientAlpha = Math.min(1, u / 0.25);
      const easeOrient = orientAlpha * orientAlpha * (3 - 2 * orientAlpha);

      // Smooth bow dip peaking around u = 0.55 then rising smoothly to start eye height
      const bowCurve = Math.sin(u * Math.PI);
      const smoothBow = bowCurve * bowCurve;
      const targetYaw = normalizeYawDeg(
        s.yawDeg + yawDelta * (u < 0.8 ? easeOrient : 1 - ((u - 0.8) / 0.2) * 0),
      );
      const targetPitch = s.pitchDeg + 6 * easeOrient * (1 - u) - 24 * smoothBow;
      const targetY = s.y - 0.34 * smoothBow;

      if (u >= 1) {
        const finalPose: SpatialCameraPose = {
          x: s.x,
          y: s.y,
          z: s.z,
          yawDeg: normalizeYawDeg(this.bowMotion.targetYawDeg),
          pitchDeg: 4.5,
        };
        this.bowMotion = null;
        this.state.activeBowProgress = null;
        return finalPose;
      }

      return {
        x: s.x,
        y: targetY,
        z: s.z,
        yawDeg: targetYaw,
        pitchDeg: targetPitch,
      };
    }

    return null;
  }

  public dispose() {
    for (const d of this.disposables) d();
    this.disposables = [];
    this.incenseProps = [];
    this.flowerProps = [];
    this.wishingPlaques = [];
    this.lampProp = null;
  }
}
