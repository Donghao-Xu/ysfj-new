import * as THREE from "three";
import { V74_BUILDINGS } from "@/v74Temple/v74BaselineData";
import {
  getWeatherRainIntensity,
  getWeatherSnowIntensity,
  getWeatherWindStrength,
  type V80WeatherKind,
} from "@/v80Environment/v80EnvironmentTypes";
import { V80_MEDITATION_ROOMS } from "@/v80Meditation/v80MeditationCompound";

export type V80LightningStrikeEvent = {
  id: number;
  distanceMeters: number;
};

type ShelterRect = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

function buildRoofShelterRects(): ShelterRect[] {
  const rects: ShelterRect[] = [];
  for (const b of V74_BUILDINGS) {
    if (b.category === "spirit-screen" || b.id === "#28") continue;
    // Slightly inset from eaves so roof edges catch drip while hall interiors stay dry
    rects.push({
      minX: b.worldBox3.min[0] + 0.2,
      maxX: b.worldBox3.max[0] - 0.2,
      minZ: b.worldBox3.min[2] + 0.2,
      maxZ: b.worldBox3.max[2] - 0.2,
    });
  }
  // #28 静修院 main building halls (vestibule, central Da Chan Tang & North group wing)
  rects.push(
    { minX: 40.0, maxX: 44.2, minZ: 9.2, maxZ: 14.8 },
    { minX: 57.0, maxX: 73.2, minZ: 4.6, maxZ: 19.4 },
    { minX: 41.4, maxX: 70.6, minZ: -8.0, maxZ: -0.4 },
    // Cloud summit overlook pavilion roof
    { minX: -11.4, maxX: -4.6, minZ: -220.8, maxZ: -215.6 },
  );
  // Scattered eastern woodland solo cottages (10 cottages + verandas)
  for (const room of V80_MEDITATION_ROOMS) {
    if (room.kind !== "solo-room") continue;
    rects.push({
      minX: room.boundsXZ.minX - 0.6,
      maxX: room.boundsXZ.maxX + 0.6,
      minZ: room.boundsXZ.minZ - 0.6,
      maxZ: room.boundsXZ.maxZ + 0.6,
    });
  }
  return rects;
}

export class V80WeatherFXManager {
  public readonly group = new THREE.Group();
  private readonly shelters: ShelterRect[] = buildRoofShelterRects();
  private readonly eavesPerimeters: Float32Array;
  private readonly eavesPointCount: number;

  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly rainMesh: THREE.InstancedMesh;

  private readonly splashGeo: THREE.BufferGeometry;
  private readonly splashMat: THREE.MeshBasicMaterial;
  private readonly splashMesh: THREE.InstancedMesh;

  private readonly eavesGeo: THREE.BufferGeometry;
  private readonly eavesMat: THREE.MeshBasicMaterial;
  private readonly eavesMesh: THREE.InstancedMesh;

  private readonly snowGeo: THREE.BufferGeometry;
  private readonly snowMat: THREE.MeshBasicMaterial;
  private readonly snowMesh: THREE.InstancedMesh;

  private readonly leafGeo: THREE.BufferGeometry;
  private readonly leafMat: THREE.MeshBasicMaterial;
  private readonly leafMesh: THREE.InstancedMesh;

  private readonly mistGeo: THREE.BufferGeometry;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly mistMesh: THREE.InstancedMesh;

  private readonly rainCountMax: number;
  private readonly splashCountMax: number;
  private readonly eavesCountMax: number;
  private readonly snowCountMax: number;
  private readonly leafCountMax: number;
  private readonly mistCountMax: number;

  private readonly rainSeeds: Float32Array;
  private readonly splashSeeds: Float32Array;
  private readonly snowSeeds: Float32Array;
  private readonly leafSeeds: Float32Array;
  private readonly mistSeeds: Float32Array;
  private readonly dummy = new THREE.Object3D();

  private smoothRainAmt = 0;
  private smoothSnowAmt = 0;
  private smoothWind = 0.16;
  private smoothMistAmt = 0;
  private smoothEavesAmt = 0;

  private nextLightningAt = 6.0;
  private lightningDecay = 0;
  private lightningCounter = 0;

  constructor(isMobileProfile: boolean) {
    this.group.name = "v80-weather-particles";
    this.rainCountMax = isMobileProfile ? 420 : 960;
    this.splashCountMax = isMobileProfile ? 90 : 210;
    this.eavesCountMax = isMobileProfile ? 80 : 180;
    this.snowCountMax = isMobileProfile ? 280 : 640;
    this.leafCountMax = isMobileProfile ? 75 : 180;
    this.mistCountMax = isMobileProfile ? 24 : 48;

    // Precompute perimeter points along temple roof eaves for realistic eaves drip streaks
    const eavesPts: number[] = [];
    for (const r of this.shelters) {
      const spanX = r.maxX - r.minX;
      const spanZ = r.maxZ - r.minZ;
      if (spanX < 1.5 || spanZ < 1.5) continue;
      for (let k = 0; k < 4; k++) {
        const t = (k + 0.5) / 4;
        eavesPts.push(r.minX + spanX * t, r.minZ - 0.18);
        eavesPts.push(r.minX + spanX * t, r.maxZ + 0.18);
        eavesPts.push(r.minX - 0.18, r.minZ + spanZ * t);
        eavesPts.push(r.maxX + 0.18, r.minZ + spanZ * t);
      }
    }
    this.eavesPerimeters = new Float32Array(eavesPts);
    this.eavesPointCount = Math.floor(eavesPts.length / 2);

    // 1. Slender translucent rain streaks
    this.rainGeo = new THREE.BoxGeometry(0.02, 0.78, 0.02);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xd5e6f4,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.rainCountMax);
    this.rainMesh.name = "v80-weather-rain-instanced";
    this.rainMesh.frustumCulled = false;
    this.rainMesh.count = 0;

    // 2. Ground rain splash rings
    this.splashGeo = new THREE.RingGeometry(0.045, 0.085, 8);
    this.splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xdcebf7,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.splashMesh = new THREE.InstancedMesh(this.splashGeo, this.splashMat, this.splashCountMax);
    this.splashMesh.name = "v80-weather-rain-splashes";
    this.splashMesh.frustumCulled = false;
    this.splashMesh.count = 0;

    // 3. Eaves water drip droplets
    this.eavesGeo = new THREE.BoxGeometry(0.026, 0.24, 0.026);
    this.eavesMat = new THREE.MeshBasicMaterial({
      color: 0xdcebf7,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.eavesMesh = new THREE.InstancedMesh(this.eavesGeo, this.eavesMat, this.eavesCountMax);
    this.eavesMesh.name = "v80-weather-eaves-drips";
    this.eavesMesh.frustumCulled = false;
    this.eavesMesh.count = 0;

    // 4. Multi-facet snowflakes
    this.snowGeo = new THREE.CircleGeometry(0.056, 6);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.snowMesh = new THREE.InstancedMesh(this.snowGeo, this.snowMat, this.snowCountMax);
    this.snowMesh.name = "v80-weather-snow-instanced";
    this.snowMesh.frustumCulled = false;
    this.snowMesh.count = 0;

    // 5. Windblown mountain leaves / dust motes
    this.leafGeo = new THREE.PlaneGeometry(0.14, 0.075);
    this.leafMat = new THREE.MeshBasicMaterial({
      color: 0x7d8f58,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.leafMesh = new THREE.InstancedMesh(this.leafGeo, this.leafMat, this.leafCountMax);
    this.leafMesh.name = "v80-weather-wind-leaves";
    this.leafMesh.frustumCulled = false;
    this.leafMesh.count = 0;

    // 6. Soft drifting mountain ground mist wisps
    this.mistGeo = new THREE.PlaneGeometry(6.8, 2.4);
    this.mistMat = new THREE.MeshBasicMaterial({
      color: 0xdde4ea,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.mistMesh = new THREE.InstancedMesh(this.mistGeo, this.mistMat, this.mistCountMax);
    this.mistMesh.name = "v80-weather-ground-mist";
    this.mistMesh.frustumCulled = false;
    this.mistMesh.count = 0;

    this.rainSeeds = new Float32Array(this.rainCountMax * 4);
    for (let i = 0; i < this.rainCountMax; i++) {
      this.rainSeeds[i * 4] = (Math.random() - 0.5) * 42;
      this.rainSeeds[i * 4 + 1] = Math.random() * 18;
      this.rainSeeds[i * 4 + 2] = (Math.random() - 0.5) * 42;
      this.rainSeeds[i * 4 + 3] = 0.8 + Math.random() * 0.48;
    }

    this.splashSeeds = new Float32Array(this.splashCountMax * 3);
    for (let i = 0; i < this.splashCountMax; i++) {
      this.splashSeeds[i * 3] = (Math.random() - 0.5) * 24;
      this.splashSeeds[i * 3 + 1] = (Math.random() - 0.5) * 24;
      this.splashSeeds[i * 3 + 2] = Math.random();
    }

    this.snowSeeds = new Float32Array(this.snowCountMax * 4);
    for (let i = 0; i < this.snowCountMax; i++) {
      this.snowSeeds[i * 4] = (Math.random() - 0.5) * 44;
      this.snowSeeds[i * 4 + 1] = Math.random() * 16;
      this.snowSeeds[i * 4 + 2] = (Math.random() - 0.5) * 44;
      this.snowSeeds[i * 4 + 3] = 0.72 + Math.random() * 0.6;
    }

    this.leafSeeds = new Float32Array(this.leafCountMax * 4);
    for (let i = 0; i < this.leafCountMax; i++) {
      this.leafSeeds[i * 4] = (Math.random() - 0.5) * 34;
      this.leafSeeds[i * 4 + 1] = Math.random() * 6.5;
      this.leafSeeds[i * 4 + 2] = (Math.random() - 0.5) * 34;
      this.leafSeeds[i * 4 + 3] = 0.65 + Math.random() * 0.75;
    }

    this.mistSeeds = new Float32Array(this.mistCountMax * 4);
    for (let i = 0; i < this.mistCountMax; i++) {
      this.mistSeeds[i * 4] = (Math.random() - 0.5) * 46;
      this.mistSeeds[i * 4 + 1] = -0.7 + Math.random() * 2.1;
      this.mistSeeds[i * 4 + 2] = (Math.random() - 0.5) * 46;
      this.mistSeeds[i * 4 + 3] = 0.7 + Math.random() * 0.8;
    }

    this.group.add(
      this.rainMesh,
      this.splashMesh,
      this.eavesMesh,
      this.snowMesh,
      this.leafMesh,
      this.mistMesh,
    );
  }

  public isPointUnderRoof(x: number, z: number): boolean {
    for (let i = 0; i < this.shelters.length; i++) {
      const r = this.shelters[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        return true;
      }
    }
    return false;
  }

  public update(
    elapsedSec: number,
    dtSec: number,
    camera: THREE.Camera,
    weather: V80WeatherKind,
  ): {
    lightningBoost: number;
    lightningEvent: V80LightningStrikeEvent | null;
  } {
    const targetRain = getWeatherRainIntensity(weather);
    const targetSnow = getWeatherSnowIntensity(weather);
    const targetWind = getWeatherWindStrength(weather);
    const targetMist =
      weather === "fog"
        ? 1.0
        : weather === "heavy-rain" || weather === "thunderstorm"
          ? 0.52
          : weather === "post-rain-clear" || weather === "light-rain" || weather === "moderate-rain"
            ? 0.34
            : 0;
    const targetEaves = targetRain > 0.05 ? targetRain : weather === "post-rain-clear" ? 0.42 : 0;

    this.smoothRainAmt = THREE.MathUtils.damp(this.smoothRainAmt, targetRain, 2.2, dtSec);
    this.smoothSnowAmt = THREE.MathUtils.damp(this.smoothSnowAmt, targetSnow, 2.0, dtSec);
    this.smoothWind = THREE.MathUtils.damp(this.smoothWind, targetWind, 1.8, dtSec);
    this.smoothMistAmt = THREE.MathUtils.damp(this.smoothMistAmt, targetMist, 1.5, dtSec);
    this.smoothEavesAmt = THREE.MathUtils.damp(this.smoothEavesAmt, targetEaves, 1.8, dtSec);

    const rainAmt = this.smoothRainAmt;
    const snowAmt = this.smoothSnowAmt;
    const wind = this.smoothWind;
    const mistAmt = this.smoothMistAmt;
    const eavesAmt = this.smoothEavesAmt;

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    // 1. Rain streaks
    if (rainAmt > 0.015) {
      const targetCount = Math.round(this.rainCountMax * (0.22 + rainAmt * 0.78));
      const speedY = 17.0 + rainAmt * 10.0;
      const windX = 1.1 + wind * 4.4;
      const tiltZ = -Math.atan2(windX, speedY);
      let activeIdx = 0;

      for (let i = 0; i < targetCount; i++) {
        const off = i * 4;
        const speedMul = this.rainSeeds[off + 3];
        const yOff = ((this.rainSeeds[off + 1] - elapsedSec * speedY * speedMul) % 18 + 18) % 18;
        const wx =
          cx + ((((this.rainSeeds[off] + elapsedSec * windX * speedMul + 21) % 42) + 42) % 42 - 21);
        const wz = cz + this.rainSeeds[off + 2];
        const wy = cy - 4 + yOff;

        if (this.isPointUnderRoof(wx, wz)) continue;
        this.dummy.position.set(wx, wy, wz);
        this.dummy.rotation.set(0, 0, tiltZ);
        this.dummy.scale.set(1, 0.75 + rainAmt * 0.6, 1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(activeIdx, this.dummy.matrix);
        activeIdx++;
      }
      this.rainMesh.count = activeIdx;
      this.rainMat.opacity = Math.min(0.54, 0.16 + rainAmt * 0.34);
      if (activeIdx > 0) this.rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.count = 0;
    }

    // 2. Ground rain splash rings near visitor feet level
    if (rainAmt > 0.05) {
      const targetSplashes = Math.round(this.splashCountMax * (0.2 + rainAmt * 0.8));
      let sIdx = 0;
      for (let i = 0; i < targetSplashes; i++) {
        const off = i * 3;
        const life = (elapsedSec * (2.6 + rainAmt * 1.4) + this.splashSeeds[off + 2]) % 1.0;
        const cellShift = Math.floor(elapsedSec * 2.6 + this.splashSeeds[off + 2]);
        const sx =
          cx +
          ((((this.splashSeeds[off] + cellShift * 3.17 + 12) % 24) + 24) % 24 - 12);
        const sz =
          cz +
          ((((this.splashSeeds[off + 1] + cellShift * 5.71 + 12) % 24) + 24) % 24 - 12);
        if (this.isPointUnderRoof(sx, sz)) continue;
        this.dummy.position.set(sx, cy - 1.56, sz);
        this.dummy.rotation.set(0, 0, 0);
        const rScale = (0.45 + life * 1.45) * (0.8 + rainAmt * 0.45);
        this.dummy.scale.set(rScale, 1, rScale);
        this.dummy.updateMatrix();
        this.splashMesh.setMatrixAt(sIdx, this.dummy.matrix);
        sIdx++;
      }
      this.splashMesh.count = sIdx;
      this.splashMat.opacity = Math.min(0.42, 0.12 + rainAmt * 0.28);
      if (sIdx > 0) this.splashMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.splashMesh.count = 0;
    }

    // 3. Eaves water drip streaks around nearby temple roofs
    if (eavesAmt > 0.04 && this.eavesPointCount > 0) {
      let eIdx = 0;
      const limit = Math.min(this.eavesCountMax, this.eavesPointCount);
      for (let i = 0; i < limit; i++) {
        const px = this.eavesPerimeters[i * 2];
        const pz = this.eavesPerimeters[i * 2 + 1];
        const dx = px - cx;
        const dz = pz - cz;
        if (dx * dx + dz * dz > 34 * 34) continue;
        const fallT = (elapsedSec * (1.8 + eavesAmt * 1.9) + (i * 0.37) % 1.0) % 1.0;
        this.dummy.position.set(px, cy + 2.1 - fallT * 3.8, pz);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 0.8 + eavesAmt * 0.5, 1);
        this.dummy.updateMatrix();
        this.eavesMesh.setMatrixAt(eIdx, this.dummy.matrix);
        eIdx++;
        if (eIdx >= this.eavesCountMax) break;
      }
      this.eavesMesh.count = eIdx;
      this.eavesMat.opacity = Math.min(0.5, 0.18 + eavesAmt * 0.32);
      if (eIdx > 0) this.eavesMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.eavesMesh.count = 0;
    }

    // 4. Wind-swept snowflakes
    if (snowAmt > 0.015) {
      const targetCount = Math.round(this.snowCountMax * (0.28 + snowAmt * 0.72));
      const speedY = 1.5 + snowAmt * 1.5;
      const windX = 0.8 + wind * 3.4;
      let activeIdx = 0;

      for (let i = 0; i < targetCount; i++) {
        const off = i * 4;
        const seed = this.snowSeeds[off + 3];
        const yOff = ((this.snowSeeds[off + 1] - elapsedSec * speedY * seed) % 16 + 16) % 16;
        const flutterX = Math.sin(elapsedSec * (1.3 + wind) + i * 0.73) * (0.75 + wind * 0.8);
        const flutterZ = Math.cos(elapsedSec * 1.15 + i * 1.13) * 0.85;
        const wx =
          cx +
          ((((this.snowSeeds[off] + elapsedSec * windX + flutterX + 22) % 44) + 44) % 44 - 22);
        const wz =
          cz +
          ((((this.snowSeeds[off + 2] + flutterZ + 22) % 44) + 44) % 44 - 22);
        const wy = cy - 3.5 + yOff;

        if (this.isPointUnderRoof(wx, wz)) continue;
        this.dummy.position.set(wx, wy, wz);
        this.dummy.rotation.set(elapsedSec * 0.9 + i, elapsedSec * 1.1 + i * 0.4, 0);
        const s = 0.7 + (i % 4) * 0.24;
        this.dummy.scale.set(s, s, s);
        this.dummy.updateMatrix();
        this.snowMesh.setMatrixAt(activeIdx, this.dummy.matrix);
        activeIdx++;
      }
      this.snowMesh.count = activeIdx;
      this.snowMat.opacity = Math.min(0.86, 0.45 + snowAmt * 0.4);
      if (activeIdx > 0) this.snowMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.snowMesh.count = 0;
    }

    // 5. Windblown mountain leaves & air motes (active during windy & storms)
    if (wind > 0.34) {
      const windFactor = Math.min(1, (wind - 0.34) / 0.6);
      const targetLeaves = Math.round(this.leafCountMax * windFactor);
      const driftX = 3.2 + wind * 5.8;
      const driftZ = 1.1 + wind * 1.6;
      let lIdx = 0;
      for (let i = 0; i < targetLeaves; i++) {
        const off = i * 4;
        const spd = this.leafSeeds[off + 3];
        const wx =
          cx + ((((this.leafSeeds[off] + elapsedSec * driftX * spd + 17) % 34) + 34) % 34 - 17);
        const wz =
          cz + ((((this.leafSeeds[off + 2] + elapsedSec * driftZ * spd + 17) % 34) + 34) % 34 - 17);
        if (this.isPointUnderRoof(wx, wz)) continue;
        const wy =
          cy -
          1.2 +
          ((this.leafSeeds[off + 1] + Math.sin(elapsedSec * 2.1 + i) * 0.85) % 6.5);
        this.dummy.position.set(wx, wy, wz);
        this.dummy.rotation.set(
          elapsedSec * (3.2 + wind * 2.5) + i,
          elapsedSec * 2.7 + i * 0.5,
          elapsedSec * 2.1,
        );
        const sc = 0.75 + (i % 3) * 0.25;
        this.dummy.scale.set(sc, sc, sc);
        this.dummy.updateMatrix();
        this.leafMesh.setMatrixAt(lIdx, this.dummy.matrix);
        lIdx++;
      }
      this.leafMesh.count = lIdx;
      this.leafMat.opacity = 0.32 + windFactor * 0.42;
      if (lIdx > 0) this.leafMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.leafMesh.count = 0;
    }

    // 6. Layered low drifting mountain mist wisps
    if (mistAmt > 0.03) {
      const targetMist = Math.round(this.mistCountMax * mistAmt);
      const mistDriftX = 0.45 + wind * 1.6;
      let mIdx = 0;
      for (let i = 0; i < targetMist; i++) {
        const off = i * 4;
        const spd = this.mistSeeds[off + 3];
        const wx =
          cx + ((((this.mistSeeds[off] + elapsedSec * mistDriftX * spd + 23) % 46) + 46) % 46 - 23);
        const wz = cz + this.mistSeeds[off + 2];
        if (this.isPointUnderRoof(wx, wz)) continue;
        const wy = cy + this.mistSeeds[off + 1];
        this.dummy.position.set(wx, wy, wz);
        this.dummy.rotation.set(0, Math.atan2(cx - wx, cz - wz), 0);
        const sc = 0.85 + (i % 4) * 0.35;
        this.dummy.scale.set(sc, sc * 0.85, 1);
        this.dummy.updateMatrix();
        this.mistMesh.setMatrixAt(mIdx, this.dummy.matrix);
        mIdx++;
      }
      this.mistMesh.count = mIdx;
      this.mistMat.opacity = Math.min(0.18, mistAmt * 0.16);
      if (mIdx > 0) this.mistMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.mistMesh.count = 0;
    }

    // 7. Natural non-periodic thunderstorm lightning flashes
    let lightningEvent: V80LightningStrikeEvent | null = null;
    if (weather === "thunderstorm") {
      if (elapsedSec >= this.nextLightningAt) {
        this.lightningDecay = 1.0;
        this.lightningCounter += 1;
        this.nextLightningAt = elapsedSec + 7.5 + Math.random() * 12.5;
        lightningEvent = {
          id: this.lightningCounter,
          distanceMeters: Math.round(180 + Math.random() * 1400),
        };
      }
    } else {
      this.lightningDecay = 0;
    }

    if (this.lightningDecay > 0) {
      this.lightningDecay = Math.max(0, this.lightningDecay - dtSec * 3.8);
    }

    return {
      lightningBoost: this.lightningDecay * this.lightningDecay,
      lightningEvent,
    };
  }

  public setWarmupMode(active: boolean): void {
    const meshes = [
      this.rainMesh,
      this.splashMesh,
      this.eavesMesh,
      this.snowMesh,
      this.leafMesh,
      this.mistMesh,
    ];
    for (const m of meshes) {
      if (active) {
        m.userData._prevCount = m.count;
        if (m.count === 0) m.count = 1;
      } else if (typeof m.userData._prevCount === "number") {
        m.count = m.userData._prevCount;
        delete m.userData._prevCount;
      }
    }
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.splashGeo.dispose();
    this.splashMat.dispose();
    this.eavesGeo.dispose();
    this.eavesMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.leafGeo.dispose();
    this.leafMat.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
  }
}
