import * as THREE from "three";
import { V74_CLOUD_PLATFORM } from "@/v74Temple/v74BaselineData";
import type { V74MaterialPool } from "@/v74Temple/v74Materials";

export type V80CloudAtmosphereMode = "daylight" | "sunrise" | "sunset";

/**
 * 云海静修台高空云岚与山巅氛围增强模块（#PLAT-CLOUD-01 Y=+38.00m）：
 * - 在台顶悬崖外圈生成轻盈缓动的散云薄带（Y=+34.6m~+37.4m，严格位于可行走台面外缘以外），强化穿云登峰观感
 * - 增设山巅观海石灯与金莲静坐禅环细节
 * - 跟随日出/晴日/暮霞模式与云涌浓度联动调色与漂移
 */
export function buildV80CloudRetreatEnhancer(materials: V74MaterialPool): {
  group: THREE.Group;
  setAtmosphereMode: (mode: V80CloudAtmosphereMode) => void;
  setTintHex: (tintHex: number) => void;
  setCloudSeaDense: (dense: boolean) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = "v80-cloud-retreat-enhancer";
  const disposables: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const [cx, cy, cz] = V74_CLOUD_PLATFORM.anchor;

  // Outer summit wisps ring strictly outside walkable [-20..+4, -223..-205] platform
  const wispMat = new THREE.MeshBasicMaterial({
    color: 0xf4f7fb,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ownedMaterials.push(wispMat);

  const wispCount = 26;
  const wispGeo = new THREE.CircleGeometry(6.8, 12);
  wispGeo.rotateX(-Math.PI / 2);
  disposables.push(wispGeo);

  const wispInst = new THREE.InstancedMesh(wispGeo, wispMat, wispCount);
  wispInst.name = "v80-summit-drifting-cloud-wisps";
  wispInst.frustumCulled = false;

  const wispSpecs: Array<{
    angle: number;
    radius: number;
    yOffset: number;
    scaleX: number;
    scaleZ: number;
    speed: number;
  }> = [];

  for (let i = 0; i < wispCount; i++) {
    const angle = (i / wispCount) * Math.PI * 2;
    const radius = 21.5 + (i % 4) * 8.5;
    wispSpecs.push({
      angle,
      radius,
      yOffset: -3.2 + (i % 5) * 0.55,
      scaleX: 1.0 + (i % 3) * 0.48,
      scaleZ: 0.72 + ((i + 1) % 3) * 0.35,
      speed: (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 4) * 0.003),
    });
  }
  group.add(wispInst);

  // Inner mandala golden inner lotus ring at summit meditation center
  const innerLotusGeo = new THREE.RingGeometry(1.9, 2.04, 36).toNonIndexed();
  innerLotusGeo.rotateX(-Math.PI / 2);
  disposables.push(innerLotusGeo);
  const innerLotusMat = new THREE.MeshBasicMaterial({
    color: 0xe6c173,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  ownedMaterials.push(innerLotusMat);
  const innerLotus = new THREE.Mesh(innerLotusGeo, innerLotusMat);
  innerLotus.name = "v80-summit-inner-mandala-ring";
  innerLotus.position.set(cx, cy + 0.035, cz + 1.8);
  group.add(innerLotus);

  // Subtle carved summit prayer steles at SE/SW parapet corners (inside stone corners, outside walk core)
  const steleGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.68, 8).toNonIndexed();
  disposables.push(steleGeo);
  for (const sx of [-10.8, 10.8] as const) {
    const fin = new THREE.Mesh(steleGeo, materials.base.gildedGold);
    fin.position.set(cx + sx, cy + 1.38, cz + 8.6);
    fin.name = `v80-summit-corner-finial-${sx}`;
    group.add(fin);
  }

  let denseMultiplier = 1.0;
  let yLift = 0;
  const dummy = new THREE.Object3D();

  const updateWispTransforms = (elapsedSec: number) => {
    for (let i = 0; i < wispSpecs.length; i++) {
      const s = wispSpecs[i];
      const a = s.angle + elapsedSec * s.speed;
      dummy.position.set(
        cx + Math.cos(a) * s.radius,
        cy + s.yOffset + yLift + Math.sin(elapsedSec * 0.4 + i) * 0.18,
        cz + Math.sin(a) * s.radius,
      );
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(s.scaleX, 1, s.scaleZ);
      dummy.updateMatrix();
      wispInst.setMatrixAt(i, dummy.matrix);
    }
    wispInst.instanceMatrix.needsUpdate = true;
    innerLotusMat.opacity = 0.28 + 0.12 * Math.sin(elapsedSec * 1.1 + 0.8);
    wispMat.opacity = Math.min(0.42, 0.22 * denseMultiplier);
  };

  updateWispTransforms(0);

  return {
    group,
    setAtmosphereMode: (mode) => {
      if (mode === "sunrise") {
        wispMat.color.setHex(0xffe7cf);
      } else if (mode === "sunset") {
        wispMat.color.setHex(0xffcfb3);
      } else {
        wispMat.color.setHex(0xf4f7fb);
      }
    },
    setTintHex: (tintHex) => {
      wispMat.color.setHex(tintHex);
    },
    setCloudSeaDense: (dense) => {
      denseMultiplier = dense ? 1.55 : 1.0;
      yLift = dense ? 0.95 : 0;
    },
    update: (elapsedSec) => {
      updateWispTransforms(elapsedSec);
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
