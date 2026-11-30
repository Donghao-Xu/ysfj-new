import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  applyBuildingSlotTransform,
  createDefaultSlotInspection,
  DEFAULT_BUILDING_SLOT_TRANSFORM,
  disposeBuildingAssetResources,
  inspectAndPrepareExternalBuildingAsset,
  type BuildingAssetBounds,
  type BuildingSlotStatusSnapshot,
  type BuildingSlotTransform,
} from "@/aiTempleLab/aiTempleBuildingSlotManager";
import {
  buildTempleEnvironmentEnrichments,
} from "@/aiTempleLab/aiTempleEnvironmentEnrichments";
import {
  bindSharedMaterialsToGlb,
  type AiTempleMaterialPool,
} from "@/aiTempleLab/aiTempleMaterials";
import {
  buildBellDrumPavilionAssembly,
  buildMainHallArchitectureShell,
  buildMainHallSanctuaryEnsemble,
  buildRestCourtyardPropsAssembly,
  buildSideHallAssembly,
  buildWishingRackAssembly,
} from "@/aiTempleLab/aiTemplePropModels";
import {
  applyShanmenSkinToObjects,
  type ShanmenAiSkinPool,
  type ShanmenSkinMode,
} from "@/aiTempleLab/aiTempleShanmenSkin";
import {
  type AiTempleBuildingSlotId,
  type AiTempleLabSceneSpec,
} from "@/aiTempleLab/aiTempleSpatialConfig";
import { AI_TEMPLE_COORDS } from "@/aiTempleLab/aiTempleSpatialZones";
import { buildProceduralFallbackForSlot } from "@/aiTempleLab/assets/aiTempleAssetFallbacks";
import { AiTempleAssetLoader } from "@/aiTempleLab/assets/aiTempleAssetLoader";
import {
  auditObjectMaterialsAndTextures,
  createEmptyMaterialDiagnostic,
  createEmptyNormalizationReport,
  normalizeAndDiagnoseAsset,
} from "@/aiTempleLab/assets/aiTempleAssetNormalizer";
import {
  AI_TEMPLE_ASSET_REGISTRY,
  AI_TEMPLE_ASSET_ROLLOUT_PLAN,
} from "@/aiTempleLab/assets/aiTempleAssetRegistry";
import type {
  AssetLoaderCacheStats,
  AssetVisualSourceMode,
  TempleAssetRolloutPhase,
  TempleAssetRuntimeDiagnostics,
} from "@/aiTempleLab/assets/aiTempleAssetTypes";

export type GlbModuleLoadReport = {
  id: string;
  label: string;
  url: string;
  loaded: boolean;
  triangles: number;
  reusedFromCache: boolean;
  isPlaceholderAsset: boolean;
  isFallbackVisual?: boolean;
  slotId?: string;
  error?: string;
};

export type BuiltAiTempleEnvironment = {
  rootGroup: THREE.Group;
  walkableFloorMeshes: THREE.Object3D[];
  lodNodes: THREE.LOD[];
  glbReports: GlbModuleLoadReport[];
  glbSuccessCount: number;
  glbTotalCount: number;
  modelObjectCount: number;
  customModelContainer: THREE.Group;
  getSlotStatus: (slotId: AiTempleBuildingSlotId) => BuildingSlotStatusSnapshot;
  replaceSlotWithFile: (
    slotId: AiTempleBuildingSlotId,
    file: { name: string; bytes: ArrayBuffer },
  ) => Promise<BuildingSlotStatusSnapshot>;
  replaceSlotWithUrl: (
    slotId: AiTempleBuildingSlotId,
    url: string,
    label?: string,
  ) => Promise<BuildingSlotStatusSnapshot>;
  switchSlotVisualSource: (
    slotId: AiTempleBuildingSlotId,
    mode: AssetVisualSourceMode,
  ) => Promise<BuildingSlotStatusSnapshot>;
  unloadSlot: (slotId: AiTempleBuildingSlotId) => BuildingSlotStatusSnapshot;
  restoreSlotPlaceholder: (
    slotId: AiTempleBuildingSlotId,
  ) => Promise<BuildingSlotStatusSnapshot>;
  updateSlotTransform: (
    slotId: AiTempleBuildingSlotId,
    patch: Partial<BuildingSlotTransform>,
  ) => BuildingSlotStatusSnapshot;
  getShanmenSlotStatus: () => BuildingSlotStatusSnapshot;
  replaceShanmenSlotWithFile: (file: {
    name: string;
    bytes: ArrayBuffer;
  }) => Promise<BuildingSlotStatusSnapshot>;
  replaceShanmenSlotWithUrl: (
    url: string,
    label?: string,
  ) => Promise<BuildingSlotStatusSnapshot>;
  unloadShanmenSlot: () => BuildingSlotStatusSnapshot;
  restoreShanmenSlotPlaceholder: () => Promise<BuildingSlotStatusSnapshot>;
  updateShanmenSlotTransform: (
    patch: Partial<BuildingSlotTransform>,
  ) => BuildingSlotStatusSnapshot;
  getAssetDiagnostics: () => TempleAssetRuntimeDiagnostics[];
  getAssetCacheStats: () => AssetLoaderCacheStats;
  getRolloutPlan: () => TempleAssetRolloutPhase[];
  setLodEnabled: (enabled: boolean) => void;
  setShadowsEnabled: (enabled: boolean) => void;
  setShanmenSkin: (
    mode: ShanmenSkinMode,
    aiSkinPool: ShanmenAiSkinPool | null,
  ) => void;
  dispose: () => void;
};

function countObjectTriangles(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      tris += geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
    }
  });
  return Math.round(tris);
}

function applyBoxUVs(
  geo: THREE.BufferGeometry,
  tileMeters = 1.6,
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position;
  const norm = nonIdx.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.05, tileMeters);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  nonIdx.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (!nonIdx.attributes.uv1) {
    nonIdx.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(uvs), 2));
  }
  if (!nonIdx.attributes.color) {
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const ny = norm.getY(i);
      const shade = ny > 0.6 ? 0.98 : ny < -0.6 ? 0.78 : 0.9;
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade;
    }
    nonIdx.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  return nonIdx;
}

function makeTransformedBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  uvMeters = 1.6,
): THREE.BufferGeometry {
  const raw = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) raw.rotateX(rx);
  if (ry !== 0) raw.rotateY(ry);
  if (rz !== 0) raw.rotateZ(rz);
  raw.translate(x, y, z);
  const uvGeo = applyBoxUVs(raw, uvMeters);
  if (uvGeo !== raw) raw.dispose();
  return uvGeo;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(normalized, false);
  for (const g of geos) g.dispose();
  for (const g of normalized) {
    if (!geos.includes(g)) g.dispose();
  }
  return merged;
}

function buildCloisterCorrugatedRoofGeos({
  length,
  span,
  dropY,
  xCenter,
  zCenter,
  eaveBaseY,
  orientation,
}: {
  length: number;
  span: number;
  dropY: number;
  xCenter: number;
  zCenter: number;
  eaveBaseY: number;
  orientation: "west" | "east" | "north-west" | "north-east";
}) {
  const deckGeos: THREE.BufferGeometry[] = [];
  const tileGeos: THREE.BufferGeometry[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const rafterGeos: THREE.BufferGeometry[] = [];

  const isSideCloister = orientation === "west" || orientation === "east";
  const pitch = Math.atan2(dropY, span);
  const slopeLen = Math.hypot(span, dropY);
  const midY = eaveBaseY + dropY * 0.5;

  if (isSideCloister) {
    const dir = orientation === "west" ? 1 : -1;
    deckGeos.push(
      makeTransformedBox(
        slopeLen,
        0.09,
        length,
        xCenter,
        midY - 0.04,
        zCenter,
        0,
        0,
        dir * -pitch,
        1.2,
      ),
    );
    tileGeos.push(
      makeTransformedBox(
        slopeLen + 0.08,
        0.06,
        length + 0.06,
        xCenter,
        midY + 0.03,
        zCenter,
        0,
        0,
        dir * -pitch,
        1.5,
      ),
    );

    const tileCount = Math.round(length / 0.34);
    for (let i = 0; i <= tileCount; i++) {
      const tz = zCenter - length * 0.5 + 0.08 + (i / tileCount) * (length - 0.16);
      const rib = new THREE.CylinderGeometry(0.036, 0.04, slopeLen + 0.12, 6);
      rib.rotateZ(Math.PI * 0.5 + dir * -pitch);
      rib.translate(xCenter, midY + 0.072, tz);
      tileGeos.push(applyBoxUVs(rib, 1.0));
      rib.dispose();

      const innerEdgeX = xCenter + dir * (span * 0.5 + 0.04);
      const cap = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 7);
      cap.rotateZ(Math.PI * 0.5);
      cap.translate(innerEdgeX, eaveBaseY + 0.07, tz);
      ridgeGeos.push(applyBoxUVs(cap, 0.5));
      cap.dispose();
    }

    const rafCount = Math.round(length / 0.44);
    for (let i = 0; i <= rafCount; i++) {
      const rz = zCenter - length * 0.5 + 0.14 + (i / rafCount) * (length - 0.28);
      const raf = new THREE.CylinderGeometry(0.032, 0.032, span * 0.55, 6);
      raf.rotateZ(Math.PI * 0.5 + dir * -pitch);
      raf.translate(xCenter + dir * (span * 0.22), eaveBaseY + dropY * 0.28 - 0.07, rz);
      rafterGeos.push(applyBoxUVs(raf, 0.9));
      raf.dispose();
    }
  } else {
    deckGeos.push(
      makeTransformedBox(
        length,
        0.09,
        slopeLen,
        xCenter,
        midY - 0.04,
        zCenter,
        pitch,
        0,
        0,
        1.2,
      ),
    );
    tileGeos.push(
      makeTransformedBox(
        length + 0.06,
        0.06,
        slopeLen + 0.08,
        xCenter,
        midY + 0.03,
        zCenter,
        pitch,
        0,
        0,
        1.5,
      ),
    );
    const tileCount = Math.round(length / 0.32);
    for (let i = 0; i <= tileCount; i++) {
      const tx = xCenter - length * 0.5 + 0.08 + (i / tileCount) * (length - 0.16);
      const rib = new THREE.CylinderGeometry(0.036, 0.04, slopeLen + 0.12, 6);
      rib.rotateX(Math.PI * 0.5 + pitch);
      rib.translate(tx, midY + 0.072, zCenter);
      tileGeos.push(applyBoxUVs(rib, 1.0));
      rib.dispose();

      const cap = new THREE.CylinderGeometry(0.048, 0.048, 0.03, 7);
      cap.rotateX(Math.PI * 0.5);
      cap.translate(tx, eaveBaseY + 0.07, zCenter + span * 0.5 + 0.04);
      ridgeGeos.push(applyBoxUVs(cap, 0.5));
      cap.dispose();
    }
  }

  return { deckGeos, tileGeos, ridgeGeos, rafterGeos };
}

/**
 * 构建 V6.0 完整寺院空间壳体：
 * - 南广场、山门翼墙、前院、钟鼓楼、祈愿架
 * - 东西配殿、东西贯通回廊、中庭休憩景观院
 * - 大雄宝殿须弥月台、丹陛石阶与两侧石阶、大殿内坛固定法器
 * - 北向扩展预留月洞墙面及远山古林背景
 */
function buildTempleCourtyardShell(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
) {
  const group = new THREE.Group();
  group.name = "ai-temple-courtyard-shell-v6";
  const disposables: THREE.BufferGeometry[] = [];
  const subDisposers: Array<() => void> = [];
  const walkableFloorMeshes: THREE.Object3D[] = [];
  const shadowCasters: THREE.Object3D[] = [];
  const lodNodes: THREE.LOD[] = [];
  const shanmenStepMeshes: THREE.Object3D[] = [];

  // 1. 外围山地延展地面
  const outerGroundGeo = applyBoxUVs(
    (() => {
      const p = new THREE.PlaneGeometry(160, 160);
      p.rotateX(-Math.PI * 0.5);
      return p;
    })(),
    4.5,
  );
  const outerGroundMesh = new THREE.Mesh(outerGroundGeo, materials.outerGround);
  outerGroundMesh.position.y = -0.05;
  outerGroundMesh.receiveShadow = true;
  outerGroundMesh.name = "外围自然山林地基";
  group.add(outerGroundMesh);
  disposables.push(outerGroundGeo);

  // 远山青黛山峦环带
  const mountainGeos: THREE.BufferGeometry[] = [];
  const mountainRingSegs = 64;
  for (const layer of [
    { r: 72, baseH: 8.5, amp: 5.8, phase: 0.4 },
    { r: 90, baseH: 14.5, amp: 8.8, phase: 1.9 },
  ]) {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= mountainRingSegs; i++) {
      const ang = (i / mountainRingSegs) * Math.PI * 2;
      const ridgeH =
        layer.baseH +
        Math.sin(ang * 4 + layer.phase) * (layer.amp * 0.55) +
        Math.cos(ang * 7 - layer.phase * 1.4) * (layer.amp * 0.35) +
        Math.sin(ang * 13 + layer.phase) * (layer.amp * 0.15);
      const x = Math.cos(ang) * layer.r;
      const z = Math.sin(ang) * layer.r;
      positions.push(x, -1.0, z);
      positions.push(x * 1.03, Math.max(2.5, ridgeH), z * 1.03);
    }
    for (let i = 0; i < mountainRingSegs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    mg.setIndex(indices);
    mg.computeVertexNormals();
    mountainGeos.push(mg.toNonIndexed());
    mg.dispose();
  }
  const mergedMountains = mergeSafe(mountainGeos);
  const mountainMesh = new THREE.Mesh(mergedMountains, materials.distantMountain);
  mountainMesh.name = "远山青黛山峦";
  group.add(mountainMesh);
  disposables.push(mergedMountains);

  // 2. 全院青石板基底地面（覆盖南广场、前院、中庭及两侧 X∈[-13.1,13.1], Z∈[-29.4,20.6]）
  const courtyardFloorGeo = makeTransformedBox(26.2, 0.08, 50.0, 0, -0.04, -4.4, 0, 0, 0, 2.4);
  const courtyardFloor = new THREE.Mesh(courtyardFloorGeo, materials.bluestone);
  courtyardFloor.receiveShadow = true;
  courtyardFloor.name = "寺院青石板广场地面";
  group.add(courtyardFloor);
  walkableFloorMeshes.push(courtyardFloor);
  disposables.push(courtyardFloorGeo);

  // 中轴御道石板 + 南广场迎门石坪 + 前院/配殿/中庭赏景石径 + 前月台东西贯通石道
  // 所有区块严格按 XZ 网格无重合切分（Y_top 统一 0.024m），彻底杜绝共面 Z-fighting 闪烁
  const axisWalkGeos: THREE.BufferGeometry[] = [
    // 1. 南广场外引道 (Z∈[12.80, 18.80], X∈[-1.65, 1.65])
    makeTransformedBox(3.3, 0.024, 6.0, 0, 0.012, 15.8, 0, 0, 0, 2.2),
    // 2. 南广场山门前礼佛宽石坪 (Z∈[10.10, 12.80], X∈[-4.40, 4.40])
    makeTransformedBox(8.8, 0.024, 2.7, 0, 0.012, 11.45, 0, 0, 0, 2.2),
    // 3. 山门北阶至前院横道 (Z∈[3.00, 4.90], X∈[-1.65, 1.65])
    makeTransformedBox(3.3, 0.024, 1.9, 0, 0.012, 3.95, 0, 0, 0, 2.0),
    // 4. 前院钟鼓楼横向贯通石道 (Z∈[1.00, 3.00], X∈[-8.80, 8.80])
    makeTransformedBox(17.6, 0.024, 2.0, 0, 0.012, 2.0, 0, 0, 0, 2.0),
    // 5. 前院至配殿中轴石道 (Z∈[-3.15, 1.00], X∈[-1.65, 1.65])
    makeTransformedBox(3.3, 0.024, 4.15, 0, 0.012, -1.075, 0, 0, 0, 2.0),
    // 6. 东西配殿前横向石道 (Z∈[-5.25, -3.15], X∈[-7.10, 7.10])
    makeTransformedBox(14.2, 0.024, 2.1, 0, 0.012, -4.2, 0, 0, 0, 2.0),
    // 7. 配殿横道至中庭茶座石道 (Z∈[-10.70, -5.25], X∈[-1.65, 1.65])
    makeTransformedBox(3.3, 0.024, 5.45, 0, 0.012, -7.975, 0, 0, 0, 2.0),
    // 8. 中庭石茶座与莲花水钵赏景贯通广场石板 (Z∈[-12.10, -10.70], X∈[-4.40, 4.40])
    makeTransformedBox(8.8, 0.024, 1.4, 0, 0.012, -11.4, 0, 0, 0, 2.0),
    // 9. 中庭至前月台石道 (Z∈[-14.30, -12.10], X∈[-1.65, 1.65])
    makeTransformedBox(3.3, 0.024, 2.2, 0, 0.012, -13.2, 0, 0, 0, 2.0),
    // 10. 前月台东西贯通石道 (Z∈[-15.60, -14.30], X∈[-6.60, 6.60]，无缝贴合两侧回廊转角与三处上月台石阶)
    makeTransformedBox(13.2, 0.024, 1.3, 0, 0.012, -14.95, 0, 0, 0, 2.0),
  ];
  const mergedAxisWalk = mergeSafe(axisWalkGeos);
  const axisWalk = new THREE.Mesh(mergedAxisWalk, materials.walkwayStone);
  axisWalk.receiveShadow = true;
  axisWalk.name = "中轴御道与横向连廊石板";
  group.add(axisWalk);
  walkableFloorMeshes.push(axisWalk);
  disposables.push(mergedAxisWalk);

  // 花岗岩御道镶边条石与墙脚散水（按横道断口分段，Y_top=0.042m 清晰高出石道，零重叠零闪烁）
  const curbDetailGeos: THREE.BufferGeometry[] = [
    // 南外引道两侧镶边 (Z∈[12.80, 18.80], |X|∈[1.65, 1.83])
    makeTransformedBox(0.18, 0.042, 6.0, -1.74, 0.021, 15.8, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 6.0, 1.74, 0.021, 15.8, 0, 0, 0, 1.4),
    // 南广场礼佛宽石坪外缘镶边 (Z∈[10.10, 12.80], |X|∈[4.40, 4.58] 及南北折角贴边)
    makeTransformedBox(0.18, 0.042, 2.7, -4.49, 0.021, 11.45, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 2.7, 4.49, 0.021, 11.45, 0, 0, 0, 1.4),
    makeTransformedBox(2.75, 0.042, 0.18, -3.205, 0.021, 12.89, 0, 0, 0, 1.4),
    makeTransformedBox(2.75, 0.042, 0.18, 3.205, 0.021, 12.89, 0, 0, 0, 1.4),
    makeTransformedBox(2.71, 0.042, 0.18, -3.225, 0.021, 10.01, 0, 0, 0, 1.4),
    makeTransformedBox(2.71, 0.042, 0.18, 3.225, 0.021, 10.01, 0, 0, 0, 1.4),
    // 山门内前院至前月台分段中轴镶边（严密避开全部横道）
    makeTransformedBox(0.18, 0.042, 1.9, -1.74, 0.021, 3.95, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 1.9, 1.74, 0.021, 3.95, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 4.15, -1.74, 0.021, -1.075, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 4.15, 1.74, 0.021, -1.075, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 5.45, -1.74, 0.021, -7.975, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 5.45, 1.74, 0.021, -7.975, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 2.2, -1.74, 0.021, -13.2, 0, 0, 0, 1.4),
    makeTransformedBox(0.18, 0.042, 2.2, 1.74, 0.021, -13.2, 0, 0, 0, 1.4),
    // 配殿横道南北缘镶边条石 (|X|∈[1.83, 7.10])
    makeTransformedBox(5.27, 0.042, 0.14, -4.465, 0.021, -3.08, 0, 0, 0, 1.4),
    makeTransformedBox(5.27, 0.042, 0.14, 4.465, 0.021, -3.08, 0, 0, 0, 1.4),
    makeTransformedBox(5.27, 0.042, 0.14, -4.465, 0.021, -5.32, 0, 0, 0, 1.4),
    makeTransformedBox(5.27, 0.042, 0.14, 4.465, 0.021, -5.32, 0, 0, 0, 1.4),
    // 北院墙及两侧北段墙脚散水条石（严格对齐截断，转角零重合）
    makeTransformedBox(0.55, 0.024, 10.725, -12.195, 0.012, -23.1625, 0, 0, 0, 1.3),
    makeTransformedBox(0.55, 0.024, 10.725, 12.195, 0.012, -23.1625, 0, 0, 0, 1.3),
    makeTransformedBox(24.94, 0.024, 0.395, 0, 0.012, -28.7225, 0, 0, 0, 1.3),
  ];
  const mergedCurbs = mergeSafe(curbDetailGeos);
  const curbDetailMesh = new THREE.Mesh(mergedCurbs, materials.granite);
  curbDetailMesh.castShadow = castShadow;
  curbDetailMesh.receiveShadow = true;
  curbDetailMesh.name = "御道镶边与院墙散水条石";
  group.add(curbDetailMesh);
  shadowCasters.push(curbDetailMesh);
  disposables.push(mergedCurbs);

  // 山门南北石阶两侧分层垂带踏跺（与两级石阶及 0.24m 台基逐级齐平衔接，保留 V5.2 AI 花岗岩贴图槽）
  const shanmenCheekGeos: THREE.BufferGeometry[] = [
    // 南侧外级垂带 (Z∈[9.70, 10.10], 顶高 0.13m) 与内级垂带 (Z∈[9.30, 9.70], 顶高 0.21m)
    makeTransformedBox(0.22, 0.13, 0.4, -1.76, 0.065, 9.9, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.13, 0.4, 1.76, 0.065, 9.9, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.21, 0.4, -1.76, 0.105, 9.5, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.21, 0.4, 1.76, 0.105, 9.5, 0, 0, 0, 1.0),
    // 北侧内级垂带 (Z∈[5.30, 5.70], 顶高 0.21m) 与外级垂带 (Z∈[4.90, 5.30], 顶高 0.13m)
    makeTransformedBox(0.22, 0.21, 0.4, -1.76, 0.105, 5.5, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.21, 0.4, 1.76, 0.105, 5.5, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.13, 0.4, -1.76, 0.065, 5.1, 0, 0, 0, 1.0),
    makeTransformedBox(0.22, 0.13, 0.4, 1.76, 0.065, 5.1, 0, 0, 0, 1.0),
  ];
  const mergedShanmenCheeks = mergeSafe(shanmenCheekGeos);
  const shanmenCheekMesh = new THREE.Mesh(mergedShanmenCheeks, materials.granite);
  shanmenCheekMesh.castShadow = castShadow;
  shanmenCheekMesh.receiveShadow = true;
  shanmenCheekMesh.name = "山门南北石阶垂带踏跺";
  group.add(shanmenCheekMesh);
  shadowCasters.push(shanmenCheekMesh);
  shanmenStepMeshes.push(shanmenCheekMesh);
  disposables.push(mergedShanmenCheeks);

  // 3. 东西贯通回廊台基（y = 0.06m）与配殿开放外廊（y = 0.24m）及平滑踏步（严格边缘对缝，零重叠）
  const cloisterDeckGeos: THREE.BufferGeometry[] = [
    // 西南与西北回廊地面 (|X|∈[8.80, 12.50])
    makeTransformedBox(3.7, 0.06, 7.0, -10.65, 0.03, 2.9, 0, 0, 0, 1.5),
    makeTransformedBox(3.7, 0.06, 10.0, -10.65, 0.03, -12.8, 0, 0, 0, 1.5),
    // 西北回廊转角台基（严格止于 |X|=6.60~8.80, Z=-15.60~-13.90，不与北回廊及月台侧阶重叠）
    makeTransformedBox(2.2, 0.06, 1.7, -7.7, 0.03, -14.75, 0, 0, 0, 1.5),
    // 东南与东北回廊地面
    makeTransformedBox(3.7, 0.06, 7.0, 10.65, 0.03, 2.9, 0, 0, 0, 1.5),
    makeTransformedBox(3.7, 0.06, 10.0, 10.65, 0.03, -12.8, 0, 0, 0, 1.5),
    makeTransformedBox(2.2, 0.06, 1.7, 7.7, 0.03, -14.75, 0, 0, 0, 1.5),
    // 回廊内侧包边压条石 (|X|∈[8.64, 8.80]，避开前院与前月台横道开口)
    makeTransformedBox(0.16, 0.06, 1.6, -8.72, 0.03, 0.2, 0, 0, 0, 1.0),
    makeTransformedBox(0.16, 0.06, 3.4, -8.72, 0.03, 4.7, 0, 0, 0, 1.0),
    makeTransformedBox(0.16, 0.06, 6.1, -8.72, 0.03, -10.85, 0, 0, 0, 1.0),
    makeTransformedBox(0.16, 0.06, 1.6, 8.72, 0.03, 0.2, 0, 0, 0, 1.0),
    makeTransformedBox(0.16, 0.06, 3.4, 8.72, 0.03, 4.7, 0, 0, 0, 1.0),
    makeTransformedBox(0.16, 0.06, 6.1, 8.72, 0.03, -10.85, 0, 0, 0, 1.0),
    // 东西配殿开放外廊台基（Y_top = 0.24m，|X|∈[7.80, 9.66], Z∈[-7.55, -0.85]）
    makeTransformedBox(1.86, 0.24, 6.7, -8.73, 0.12, -4.2, 0, 0, 0, 1.5),
    makeTransformedBox(1.86, 0.24, 6.7, 8.73, 0.12, -4.2, 0, 0, 0, 1.5),
    // 东西配殿面朝庭院缓步石阶（Y_top = 0.12m, |X|∈[7.10, 7.80], Z∈[-7.55, -0.85]）
    makeTransformedBox(0.7, 0.12, 6.7, -7.45, 0.06, -4.2, 0, 0, 0, 1.2),
    makeTransformedBox(0.7, 0.12, 6.7, 7.45, 0.06, -4.2, 0, 0, 0, 1.2),
    // 配殿外廊南北衔接回廊过渡台阶（Y_top = 0.14m，严格位于 Z∈[-0.85,-0.60] 与 [-7.80,-7.55]，零重合）
    makeTransformedBox(1.86, 0.14, 0.25, -8.73, 0.07, -0.725, 0, 0, 0, 1.2),
    makeTransformedBox(1.86, 0.14, 0.25, -8.73, 0.07, -7.675, 0, 0, 0, 1.2),
    makeTransformedBox(1.86, 0.14, 0.25, 8.73, 0.07, -0.725, 0, 0, 0, 1.2),
    makeTransformedBox(1.86, 0.14, 0.25, 8.73, 0.07, -7.675, 0, 0, 0, 1.2),
  ];
  const mergedCloisterDecks = mergeSafe(cloisterDeckGeos);
  const cloisterDeckMesh = new THREE.Mesh(mergedCloisterDecks, materials.granite);
  cloisterDeckMesh.receiveShadow = true;
  cloisterDeckMesh.name = "东西回廊与配殿外廊可走石基";
  group.add(cloisterDeckMesh);
  walkableFloorMeshes.push(cloisterDeckMesh);
  disposables.push(mergedCloisterDecks);

  // 4. 大雄宝殿须弥月台（Y_top = 0.60m）、丹陛三阶、东西侧三阶与月台护栏
  const mainTerraceGeo = makeTransformedBox(17.6, 0.6, 10.2, 0, 0.3, -22.5, 0, 0, 0, 1.8);
  const mainTerraceMesh = new THREE.Mesh(mainTerraceGeo, materials.granite);
  mainTerraceMesh.receiveShadow = true;
  mainTerraceMesh.castShadow = castShadow;
  mainTerraceMesh.name = "大雄宝殿须弥月台";
  group.add(mainTerraceMesh);
  walkableFloorMeshes.push(mainTerraceMesh);
  shadowCasters.push(mainTerraceMesh);
  disposables.push(mainTerraceGeo);

  // 月台汉白玉护栏与丹陛垂带石
  const terraceRailGeos: THREE.BufferGeometry[] = [
    // 中轴丹陛垂带
    makeTransformedBox(0.3, 0.85, 1.85, -2.55, 0.425, -16.5, 0, 0, 0, 0.9),
    makeTransformedBox(0.3, 0.85, 1.85, 2.55, 0.425, -16.5, 0, 0, 0, 0.9),
    // 前缘护栏（避开中轴 X∈[-2.4,2.4] 与两侧侧阶 |X|∈[6.6,8.6]）
    makeTransformedBox(3.9, 0.56, 0.22, -4.65, 0.88, -17.52, 0, 0, 0, 0.9),
    makeTransformedBox(3.9, 0.56, 0.22, 4.65, 0.88, -17.52, 0, 0, 0, 0.9),
    // 东西两侧月台护栏
    makeTransformedBox(0.22, 0.56, 10.0, -8.72, 0.88, -22.5, 0, 0, 0, 0.9),
    makeTransformedBox(0.22, 0.56, 10.0, 8.72, 0.88, -22.5, 0, 0, 0, 0.9),
  ];
  // 月台石望柱柱头
  for (const wx of [-6.5, -4.6, -2.7, 2.7, 4.6, 6.5]) {
    terraceRailGeos.push(makeTransformedBox(0.26, 0.72, 0.26, wx, 0.96, -17.52, 0, 0, 0, 0.6));
  }
  const mergedTerraceRails = mergeSafe(terraceRailGeos);
  const terraceRailMesh = new THREE.Mesh(mergedTerraceRails, materials.granite);
  terraceRailMesh.castShadow = castShadow;
  terraceRailMesh.receiveShadow = true;
  terraceRailMesh.name = "月台石栏杆与丹陛垂带";
  group.add(terraceRailMesh);
  shadowCasters.push(terraceRailMesh);
  disposables.push(mergedTerraceRails);

  // 可踏行石阶列表（山门南北踏步 + 大雄宝殿中轴三阶 + 东西侧三阶）
  const stepDefinitions: Array<{
    name: string;
    w: number;
    h: number;
    d: number;
    x: number;
    y: number;
    z: number;
  }> = [
    // 山门南侧石阶：0.02m 御道 -> 0.095m 一级 (Z∈[9.70, 10.10]) -> 0.170m 二级 (Z∈[9.30, 9.70]) -> 0.240m 山门台基 (Z∈[5.70, 9.30])
    { name: "山门南侧石阶一级", w: 3.3, h: 0.095, d: 0.4, x: 0, y: 0.0475, z: 9.9 },
    { name: "山门南侧石阶二级", w: 3.3, h: 0.17, d: 0.4, x: 0, y: 0.085, z: 9.5 },
    // 山门北侧石阶：0.240m 山门台基 -> 0.170m 二级 (Z∈[5.30, 5.70]) -> 0.095m 一级 (Z∈[4.90, 5.30]) -> 0.02m 前院御道
    { name: "山门北侧石阶二级", w: 3.3, h: 0.17, d: 0.4, x: 0, y: 0.085, z: 5.5 },
    { name: "山门北侧石阶一级", w: 3.3, h: 0.095, d: 0.4, x: 0, y: 0.0475, z: 5.1 },
    // 中轴丹陛石阶三级 -> Y=0.60m 月台
    { name: "大殿丹陛石阶一级", w: 4.8, h: 0.15, d: 0.6, x: 0, y: 0.075, z: -15.9 },
    { name: "大殿丹陛石阶二级", w: 4.8, h: 0.3, d: 0.6, x: 0, y: 0.15, z: -16.5 },
    { name: "大殿丹陛石阶三级", w: 4.8, h: 0.45, d: 0.6, x: 0, y: 0.225, z: -17.1 },
    // 西侧月台石阶三级
    { name: "月台西侧石阶一级", w: 2.0, h: 0.15, d: 0.6, x: -7.6, y: 0.075, z: -15.9 },
    { name: "月台西侧石阶二级", w: 2.0, h: 0.3, d: 0.6, x: -7.6, y: 0.15, z: -16.5 },
    { name: "月台西侧石阶三级", w: 2.0, h: 0.45, d: 0.6, x: -7.6, y: 0.225, z: -17.1 },
    // 东侧月台石阶三级
    { name: "月台东侧石阶一级", w: 2.0, h: 0.15, d: 0.6, x: 7.6, y: 0.075, z: -15.9 },
    { name: "月台东侧石阶二级", w: 2.0, h: 0.3, d: 0.6, x: 7.6, y: 0.15, z: -16.5 },
    { name: "月台东侧石阶三级", w: 2.0, h: 0.45, d: 0.6, x: 7.6, y: 0.225, z: -17.1 },
  ];

  for (const s of stepDefinitions) {
    const geo = makeTransformedBox(s.w, s.h, s.d, s.x, s.y, s.z, 0, 0, 0, 1.2);
    const mesh = new THREE.Mesh(geo, materials.granite);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.name = s.name;
    group.add(mesh);
    walkableFloorMeshes.push(mesh);
    shadowCasters.push(mesh);
    if (s.name.startsWith("山门")) {
      shanmenStepMeshes.push(mesh);
    }
    disposables.push(geo);
  }

  // 5. 院落四围高墙（青砖下碱 + 夯土粉墙 + 双坡青瓦压檐 + 脊线）
  const brickPlinthGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(0.56, 0.72, 37.2, -12.75, 0.36, -10.85, 0, 0, 0, 1.4),
    makeTransformedBox(0.56, 0.72, 37.2, 12.75, 0.36, -10.85, 0, 0, 0, 1.4),
    makeTransformedBox(26.0, 0.72, 0.56, 0, 0.36, -29.2, 0, 0, 0, 1.4),
    makeTransformedBox(7.8, 0.72, 0.56, -8.9, 0.36, 7.5, 0, 0, 0, 1.4),
    makeTransformedBox(7.8, 0.72, 0.56, 8.9, 0.36, 7.5, 0, 0, 0, 1.4),
  ];
  const mergedBrickPlinths = mergeSafe(brickPlinthGeos);
  const brickPlinthMesh = new THREE.Mesh(mergedBrickPlinths, materials.brickBase);
  brickPlinthMesh.castShadow = castShadow;
  brickPlinthMesh.receiveShadow = true;
  brickPlinthMesh.name = "院墙青砖下碱";
  group.add(brickPlinthMesh);
  shadowCasters.push(brickPlinthMesh);
  disposables.push(mergedBrickPlinths);

  const wallBodyGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(0.46, 2.52, 37.0, -12.75, 1.98, -10.85, 0, 0, 0, 1.9),
    makeTransformedBox(0.46, 2.52, 37.0, 12.75, 1.98, -10.85, 0, 0, 0, 1.9),
    makeTransformedBox(25.8, 2.52, 0.46, 0, 1.98, -29.2, 0, 0, 0, 1.9),
    makeTransformedBox(7.7, 2.52, 0.46, -8.9, 1.98, 7.5, 0, 0, 0, 1.9),
    makeTransformedBox(7.7, 2.52, 0.46, 8.9, 1.98, 7.5, 0, 0, 0, 1.9),
  ];
  const mergedWalls = mergeSafe(wallBodyGeos);
  const wallMesh = new THREE.Mesh(mergedWalls, materials.plasterOchre);
  wallMesh.castShadow = castShadow;
  wallMesh.receiveShadow = true;
  wallMesh.name = "院墙夯土粉墙";
  group.add(wallMesh);
  shadowCasters.push(wallMesh);
  disposables.push(mergedWalls);

  // 北后院扩展接口月洞门框装饰（X=0, Z=-28.9，标记未来扩展通道接口）
  const moonGateTrim = mergeSafe([
    makeTransformedBox(0.24, 2.75, 0.16, -1.25, 1.38, -28.88, 0, 0, 0, 0.9),
    makeTransformedBox(0.24, 2.75, 0.16, 1.25, 1.38, -28.88, 0, 0, 0, 0.9),
    makeTransformedBox(2.74, 0.28, 0.16, 0, 2.82, -28.88, 0, 0, 0, 0.9),
  ]);
  const moonGateMesh = new THREE.Mesh(moonGateTrim, materials.timberCrimson);
  moonGateMesh.name = "北后院扩展预留月洞门框";
  group.add(moonGateMesh);
  disposables.push(moonGateTrim);

  // 双坡小青瓦墙帽与墙脊
  const wallCopingGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(0.48, 0.08, 37.3, -12.95, 3.32, -10.85, 0, 0, 0.28, 1.4),
    makeTransformedBox(0.48, 0.08, 37.3, -12.55, 3.32, -10.85, 0, 0, -0.28, 1.4),
    makeTransformedBox(0.48, 0.08, 37.3, 12.55, 3.32, -10.85, 0, 0, 0.28, 1.4),
    makeTransformedBox(0.48, 0.08, 37.3, 12.95, 3.32, -10.85, 0, 0, -0.28, 1.4),
    makeTransformedBox(26.1, 0.08, 0.48, 0, 3.32, -29.4, -0.28, 0, 0, 1.4),
    makeTransformedBox(26.1, 0.08, 0.48, 0, 3.32, -29.0, 0.28, 0, 0, 1.4),
    makeTransformedBox(7.9, 0.08, 0.48, -8.9, 3.32, 7.3, 0.28, 0, 0, 1.4),
    makeTransformedBox(7.9, 0.08, 0.48, -8.9, 3.32, 7.7, -0.28, 0, 0, 1.4),
    makeTransformedBox(7.9, 0.08, 0.48, 8.9, 3.32, 7.3, 0.28, 0, 0, 1.4),
    makeTransformedBox(7.9, 0.08, 0.48, 8.9, 3.32, 7.7, -0.28, 0, 0, 1.4),
  ];
  const mergedWallCoping = mergeSafe(wallCopingGeos);
  const copingMesh = new THREE.Mesh(mergedWallCoping, materials.roofTileGrey);
  copingMesh.castShadow = castShadow;
  copingMesh.receiveShadow = true;
  group.add(copingMesh);
  shadowCasters.push(copingMesh);
  disposables.push(mergedWallCoping);

  const wallRidgeGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(0.14, 0.14, 37.3, -12.75, 3.42, -10.85, 0, 0, 0, 1.2),
    makeTransformedBox(0.14, 0.14, 37.3, 12.75, 3.42, -10.85, 0, 0, 0, 1.2),
    makeTransformedBox(26.1, 0.14, 0.14, 0, 3.42, -29.2, 0, 0, 0, 1.2),
    makeTransformedBox(7.9, 0.14, 0.14, -8.9, 3.42, 7.5, 0, 0, 0, 1.2),
    makeTransformedBox(7.9, 0.14, 0.14, 8.9, 3.42, 7.5, 0, 0, 0, 1.2),
  ];
  const mergedWallRidge = mergeSafe(wallRidgeGeos);
  const wallRidgeMesh = new THREE.Mesh(mergedWallRidge, materials.ridgeTrim);
  wallRidgeMesh.castShadow = castShadow;
  wallRidgeMesh.receiveShadow = true;
  group.add(wallRidgeMesh);
  shadowCasters.push(wallRidgeMesh);
  disposables.push(mergedWallRidge);

  // 6. 东西南北分段回廊檐枋与真实瓦顶（无缝衔接东西配殿外廊）
  const cloisterCrimsonGeos: THREE.BufferGeometry[] = [
    // 南段回廊纵梁 Z∈[-0.6, 6.4]
    makeTransformedBox(0.22, 0.24, 7.0, -9.0, 2.74, 2.9, 0, 0, 0, 1.3),
    makeTransformedBox(0.22, 0.24, 7.0, 9.0, 2.74, 2.9, 0, 0, 0, 1.3),
    // 北段回廊纵梁 Z∈[-17.8, -7.8]
    makeTransformedBox(0.22, 0.24, 10.0, -9.0, 2.74, -12.8, 0, 0, 0, 1.3),
    makeTransformedBox(0.22, 0.24, 10.0, 9.0, 2.74, -12.8, 0, 0, 0, 1.3),
    // 北端转角廊檐横枋（对齐 Z=-13.9 北柱列，留出 Z∈[-13.9, -17.3] 宽敞转弯跨间）
    makeTransformedBox(2.3, 0.24, 0.22, -7.85, 2.74, -13.9, 0, 0, 0, 1.3),
    makeTransformedBox(2.3, 0.24, 0.22, 7.85, 2.74, -13.9, 0, 0, 0, 1.3),
  ];
  const cloisterZs = [
    ...AI_TEMPLE_COORDS.cloisterSouthColumnZs,
    ...AI_TEMPLE_COORDS.cloisterNorthColumnZs,
  ];
  for (const cz of cloisterZs) {
    cloisterCrimsonGeos.push(
      makeTransformedBox(3.5, 0.18, 0.16, -10.75, 2.74, cz, 0, 0, 0, 1.2),
      makeTransformedBox(3.5, 0.18, 0.16, 10.75, 2.74, cz, 0, 0, 0, 1.2),
    );
  }
  const mergedCloisterBeams = mergeSafe(cloisterCrimsonGeos);
  const beamsMesh = new THREE.Mesh(mergedCloisterBeams, materials.timberCrimson);
  beamsMesh.castShadow = castShadow;
  beamsMesh.receiveShadow = true;
  beamsMesh.name = "东西回廊朱红檐枋";
  group.add(beamsMesh);
  shadowCasters.push(beamsMesh);
  disposables.push(mergedCloisterBeams);

  const westSouthRoof = buildCloisterCorrugatedRoofGeos({
    length: 7.2,
    span: 3.9,
    dropY: 0.65,
    xCenter: -10.75,
    zCenter: 2.9,
    eaveBaseY: 2.74,
    orientation: "west",
  });
  const eastSouthRoof = buildCloisterCorrugatedRoofGeos({
    length: 7.2,
    span: 3.9,
    dropY: 0.65,
    xCenter: 10.75,
    zCenter: 2.9,
    eaveBaseY: 2.74,
    orientation: "east",
  });
  const westNorthRoof = buildCloisterCorrugatedRoofGeos({
    length: 10.2,
    span: 3.9,
    dropY: 0.65,
    xCenter: -10.75,
    zCenter: -12.8,
    eaveBaseY: 2.74,
    orientation: "west",
  });
  const eastNorthRoof = buildCloisterCorrugatedRoofGeos({
    length: 10.2,
    span: 3.9,
    dropY: 0.65,
    xCenter: 10.75,
    zCenter: -12.8,
    eaveBaseY: 2.74,
    orientation: "east",
  });
  const nwCornerRoof = buildCloisterCorrugatedRoofGeos({
    length: 2.1,
    span: 3.3,
    dropY: 0.56,
    xCenter: -7.75,
    zCenter: -15.65,
    eaveBaseY: 2.74,
    orientation: "north-west",
  });
  const neCornerRoof = buildCloisterCorrugatedRoofGeos({
    length: 2.1,
    span: 3.3,
    dropY: 0.56,
    xCenter: 7.75,
    zCenter: -15.65,
    eaveBaseY: 2.74,
    orientation: "north-east",
  });

  const allRoofs = [
    westSouthRoof,
    eastSouthRoof,
    westNorthRoof,
    eastNorthRoof,
    nwCornerRoof,
    neCornerRoof,
  ];
  const darkWoodMesh = new THREE.Mesh(
    mergeSafe(allRoofs.flatMap((r) => [...r.deckGeos, ...r.rafterGeos])),
    materials.timberDark,
  );
  darkWoodMesh.castShadow = castShadow;
  darkWoodMesh.receiveShadow = true;
  group.add(darkWoodMesh);
  shadowCasters.push(darkWoodMesh);
  disposables.push(darkWoodMesh.geometry);

  const cloisterRoofMesh = new THREE.Mesh(
    mergeSafe(allRoofs.flatMap((r) => r.tileGeos)),
    materials.roofTileGrey,
  );
  cloisterRoofMesh.castShadow = castShadow;
  cloisterRoofMesh.receiveShadow = true;
  cloisterRoofMesh.name = "回廊真实筒瓦屋面";
  group.add(cloisterRoofMesh);
  shadowCasters.push(cloisterRoofMesh);
  disposables.push(cloisterRoofMesh.geometry);

  const cloisterWadangMesh = new THREE.Mesh(
    mergeSafe(allRoofs.flatMap((r) => r.ridgeGeos)),
    materials.ridgeTrim,
  );
  cloisterWadangMesh.castShadow = castShadow;
  cloisterWadangMesh.receiveShadow = true;
  group.add(cloisterWadangMesh);
  shadowCasters.push(cloisterWadangMesh);
  disposables.push(cloisterWadangMesh.geometry);

  // 7. InstancedMesh 批量绘制回廊木柱与石柱础
  const colPositions: Array<[number, number]> = [];
  for (const z of cloisterZs) {
    colPositions.push([-9.0, z], [9.0, z]);
  }
  const plinthPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.22, 0),
    new THREE.Vector2(0.22, 0.04),
    new THREE.Vector2(0.19, 0.09),
    new THREE.Vector2(0.165, 0.14),
    new THREE.Vector2(0, 0.14),
  ];
  const drumGeo = applyBoxUVs(new THREE.LatheGeometry(plinthPts, 14), 0.7);
  const shaftGeo = new THREE.CylinderGeometry(0.125, 0.145, 2.52, 14);
  const drumInst = new THREE.InstancedMesh(drumGeo, materials.granite, colPositions.length);
  const shaftInst = new THREE.InstancedMesh(shaftGeo, materials.timberCrimson, colPositions.length);
  const dummy = new THREE.Object3D();

  colPositions.forEach(([cx, cz], idx) => {
    dummy.position.set(cx, 0.06, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    drumInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(cx, 0.06 + 0.14 + 1.26, cz);
    dummy.updateMatrix();
    shaftInst.setMatrixAt(idx, dummy.matrix);
  });
  drumInst.instanceMatrix.needsUpdate = true;
  shaftInst.instanceMatrix.needsUpdate = true;
  drumInst.computeBoundingSphere();
  shaftInst.computeBoundingSphere();
  drumInst.castShadow = castShadow;
  drumInst.receiveShadow = true;
  shaftInst.castShadow = castShadow;
  shaftInst.receiveShadow = true;
  group.add(drumInst, shaftInst);
  shadowCasters.push(drumInst, shaftInst);
  disposables.push(drumGeo, shaftGeo);

  // 8. 东西配殿（可入内殿堂）、钟鼓楼、祈愿架、中庭休憩景观、大雄宝殿内坛固定圣境
  const westSideHall = buildSideHallAssembly("west", materials, castShadow);
  const eastSideHall = buildSideHallAssembly("east", materials, castShadow);
  const drumPavilion = buildBellDrumPavilionAssembly("drum", materials, castShadow);
  const bellPavilion = buildBellDrumPavilionAssembly("bell", materials, castShadow);
  const wishingRack = buildWishingRackAssembly(materials, castShadow);
  const restProps = buildRestCourtyardPropsAssembly(materials, castShadow);
  const enrichments = buildTempleEnvironmentEnrichments(materials, castShadow);

  walkableFloorMeshes.push(westSideHall.walkableFloor, eastSideHall.walkableFloor);

  const assemblies = [
    westSideHall,
    eastSideHall,
    drumPavilion,
    bellPavilion,
    wishingRack,
    restProps,
    enrichments,
  ];
  for (const a of assemblies) {
    group.add(a.group);
    shadowCasters.push(...a.shadowCasters);
    subDisposers.push(a.dispose);
  }

  const registryObjectRefs: Record<string, THREE.Object3D> = {
    "west-side-hall": westSideHall.group,
    "east-side-hall": eastSideHall.group,
    "drum-pavilion": drumPavilion.group,
    "bell-pavilion": bellPavilion.group,
    "cloister-west-corridor": cloisterRoofMesh,
    "cloister-east-corridor": darkWoodMesh,
    "cloister-corner-connectors": cloisterWadangMesh,
    "env-forecourt-stele-pillar": enrichments.group,
    "env-courtyard-bamboo-rocks": restProps.group,
  };

  const sanctuary = buildMainHallSanctuaryEnsemble(materials, castShadow);
  group.add(sanctuary.group);
  walkableFloorMeshes.push(sanctuary.walkableFloor);
  shadowCasters.push(...sanctuary.shadowCasters);
  subDisposers.push(sanctuary.dispose);

  // 9. 古柏八角须弥石树池
  const curbWallGeo = applyBoxUVs(new THREE.CylinderGeometry(1.08, 1.12, 0.28, 8), 0.9);
  const curbCapGeo = applyBoxUVs(new THREE.CylinderGeometry(1.16, 1.16, 0.07, 8), 0.9);
  curbWallGeo.translate(0, 0.14, 0);
  curbCapGeo.translate(0, 0.305, 0);
  const mergedTreeCurb = mergeSafe([curbWallGeo, curbCapGeo]);
  const curbMesh = new THREE.Mesh(mergedTreeCurb, materials.granite);
  curbMesh.position.set(
    AI_TEMPLE_COORDS.ancientTreePos[0],
    0,
    AI_TEMPLE_COORDS.ancientTreePos[2],
  );
  curbMesh.castShadow = castShadow;
  curbMesh.receiveShadow = true;
  curbMesh.name = "古树八角青石树池";
  group.add(curbMesh);
  shadowCasters.push(curbMesh);
  disposables.push(mergedTreeCurb);

  const soilGeo = applyBoxUVs(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 8), 1.4);
  const soilMesh = new THREE.Mesh(soilGeo, materials.outerGround);
  soilMesh.position.set(
    AI_TEMPLE_COORDS.ancientTreePos[0],
    0.14,
    AI_TEMPLE_COORDS.ancientTreePos[2],
  );
  soilMesh.receiveShadow = true;
  group.add(soilMesh);
  disposables.push(soilGeo);

  // 10. 接地软遮蔽贴片（外接轮廓避开御道镶边条石，贴合地面无闪烁）
  const contactQuadGeo = new THREE.PlaneGeometry(1, 1);
  contactQuadGeo.rotateX(-Math.PI * 0.5);
  const contactSpecs: Array<[number, number, number, number]> = [
    [AI_TEMPLE_COORDS.ancientTreePos[0], AI_TEMPLE_COORDS.ancientTreePos[2], 3.1, 3.1],
    [AI_TEMPLE_COORDS.bronzeCenserPos[0], AI_TEMPLE_COORDS.bronzeCenserPos[2], 1.9, 1.9],
    [AI_TEMPLE_COORDS.drumPavilionPos[0], AI_TEMPLE_COORDS.drumPavilionPos[2], 3.0, 3.0],
    [AI_TEMPLE_COORDS.bellPavilionPos[0], AI_TEMPLE_COORDS.bellPavilionPos[2], 3.0, 3.0],
    ...AI_TEMPLE_COORDS.outerLanternPositions.map(([x, , z]): [number, number, number, number] => [x, z, 1.4, 1.4]),
    ...AI_TEMPLE_COORDS.forecourtLanternPositions.map(([x, , z]): [number, number, number, number] => [x, z, 0.8, 0.8]),
  ];
  const contactInst = new THREE.InstancedMesh(
    contactQuadGeo,
    materials.contactShadow,
    contactSpecs.length,
  );
  contactSpecs.forEach(([cx, cz, sx, sz], idx) => {
    dummy.position.set(cx, 0.004, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    contactInst.setMatrixAt(idx, dummy.matrix);
  });
  contactInst.instanceMatrix.needsUpdate = true;
  contactInst.computeBoundingSphere();
  group.add(contactInst);
  disposables.push(contactQuadGeo);

  // 11. 外围真实分枝古松柏林（环绕整座 V6.0 寺院）
  const bgTreeLocations: Array<[number, number, number]> = [
    [-17.2, -32.2, 1.25],
    [-9.5, -34.0, 1.32],
    [0.0, -35.2, 1.38],
    [9.8, -34.0, 1.28],
    [17.5, -31.8, 1.22],
    [-17.5, -22.5, 1.2],
    [-17.8, -12.0, 1.22],
    [-17.5, -2.0, 1.18],
    [-17.0, 7.5, 1.14],
    [-15.2, 17.5, 1.1],
    [17.5, -22.2, 1.22],
    [17.8, -11.5, 1.24],
    [17.5, -1.5, 1.2],
    [17.0, 8.0, 1.14],
    [15.4, 17.2, 1.12],
    [-23.0, -28.0, 1.45],
    [23.0, -27.5, 1.42],
  ];

  const bgBarkParts: THREE.BufferGeometry[] = [];
  const mainTrunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.15, 1.6, 0.08),
    new THREE.Vector3(-0.08, 3.2, -0.06),
    new THREE.Vector3(0.04, 4.9, 0.02),
  ]);
  bgBarkParts.push(new THREE.TubeGeometry(mainTrunkCurve, 10, 0.22, 8, false));
  for (const limb of [
    [[0.08, 2.4, 0.04], [1.1, 3.3, 0.7]],
    [[-0.06, 2.9, -0.02], [-1.15, 3.8, -0.65]],
    [[0.02, 3.5, 0.02], [-0.4, 4.5, 1.05]],
    [[0.04, 3.8, -0.02], [0.55, 4.7, -0.95]],
  ]) {
    const c = new THREE.CatmullRomCurve3(limb.map((p) => new THREE.Vector3(...p)));
    bgBarkParts.push(new THREE.TubeGeometry(c, 5, 0.09, 6, false));
  }
  const bgTrunkGeo = mergeSafe(bgBarkParts);

  const bgCardParts: THREE.BufferGeometry[] = [];
  const baseCard = new THREE.PlaneGeometry(1.65, 1.55);
  baseCard.translate(0, 0.5, 0);
  const bgCenters: Array<[number, number, number, number]> = [
    [1.05, 3.15, 0.65, 0.92],
    [-1.1, 3.65, -0.6, 0.95],
    [-0.38, 4.3, 1.0, 0.88],
    [0.52, 4.5, -0.9, 0.88],
    [0.05, 4.9, 0.05, 1.15],
    [0.0, 5.5, 0.0, 0.85],
  ];
  bgCenters.forEach(([cx, cy, cz, sc], ci) => {
    for (let k = 0; k < 3; k++) {
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set((k - 1) * 0.22, ci * 1.1 + k * 1.05, k === 1 ? 0.15 : -0.15);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      const c = baseCard.clone();
      c.applyMatrix4(dummy.matrix);
      bgCardParts.push(c);
    }
  });
  baseCard.dispose();
  const bgCrownGeo = mergeSafe(bgCardParts);

  const bgTrunkInst = new THREE.InstancedMesh(
    bgTrunkGeo,
    materials.cypressBark,
    bgTreeLocations.length,
  );
  const bgCrownInst = new THREE.InstancedMesh(
    bgCrownGeo,
    materials.cypressFoliageCard,
    bgTreeLocations.length,
  );
  const foliageDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: materials.cypressFoliageCard.map,
    alphaTest: 0.42,
  });
  bgCrownInst.customDepthMaterial = foliageDepthMat;

  const tint = new THREE.Color();
  bgTreeLocations.forEach(([tx, tz, sc], idx) => {
    dummy.position.set(tx, -0.05, tz);
    dummy.rotation.set(0, idx * 1.37, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    bgTrunkInst.setMatrixAt(idx, dummy.matrix);
    bgCrownInst.setMatrixAt(idx, dummy.matrix);

    tint.setHSL(0.28 + (idx % 3) * 0.015, 0.12, 0.78 + (idx % 4) * 0.06);
    bgCrownInst.setColorAt(idx, tint);
  });
  bgTrunkInst.instanceMatrix.needsUpdate = true;
  bgCrownInst.instanceMatrix.needsUpdate = true;
  if (bgCrownInst.instanceColor) bgCrownInst.instanceColor.needsUpdate = true;
  bgTrunkInst.computeBoundingSphere();
  bgCrownInst.computeBoundingSphere();
  bgTrunkInst.castShadow = castShadow;
  bgCrownInst.castShadow = castShadow;
  bgCrownInst.receiveShadow = true;
  group.add(bgTrunkInst, bgCrownInst);
  shadowCasters.push(bgTrunkInst, bgCrownInst);
  disposables.push(bgTrunkGeo, bgCrownGeo);

  return {
    group,
    walkableFloorMeshes,
    shanmenStepMeshes,
    shadowCasters,
    lodNodes,
    foliageDepthMat,
    registryObjectRefs,
    dispose: () => {
      for (const d of disposables) d.dispose();
      for (const fn of subDisposers) fn();
      foliageDepthMat.dispose();
    },
  };
}

/**
 * 构建完整 V6.0 寺院实验场景：
 * - 模块化多区域空间（南广场→山门→前院钟鼓楼→东西配殿回廊→中庭休憩景观→大雄宝殿月台与内坛）
 * - 支持多建筑插槽（shanmen-gate 与 main-hall），兼顾 V5.2 山门 AI 实景皮肤与外部高精度 GLB 替换
 */
export async function buildAiTempleExperimentScene({
  sceneSpec,
  materials,
  shanmenSkinMode = "ai-photo",
  shanmenAiSkinPool = null,
  castShadow,
  renderer,
  maxAnisotropy = 4,
  onWalkableFloorsChange,
  onProgress,
  signal,
}: {
  sceneSpec: AiTempleLabSceneSpec;
  materials: AiTempleMaterialPool;
  shanmenSkinMode?: ShanmenSkinMode;
  shanmenAiSkinPool?: ShanmenAiSkinPool | null;
  castShadow: boolean;
  renderer?: THREE.WebGLRenderer | null;
  maxAnisotropy?: number;
  onWalkableFloorsChange?: (meshes: THREE.Object3D[]) => void;
  onProgress?: (loaded: number, total: number, message: string) => void;
  signal?: AbortSignal;
}): Promise<BuiltAiTempleEnvironment> {
  const rootGroup = new THREE.Group();
  rootGroup.name = "ai-temple-experiment-root-v6";

  const customModelContainer = new THREE.Group();
  customModelContainer.name = "ai-temple-custom-glb-container";

  const shell = buildTempleCourtyardShell(materials, castShadow);
  rootGroup.add(shell.group);
  rootGroup.add(customModelContainer);

  const baseWalkableFloorMeshes: THREE.Object3D[] = [...shell.walkableFloorMeshes];
  const shadowCasters = new Set<THREE.Object3D>(shell.shadowCasters);
  const lodNodes: THREE.LOD[] = [...shell.lodNodes];
  const extraDisposables: Array<{ dispose: () => void }> = [];

  const assetLoader = new AiTempleAssetLoader({ renderer });

  const nonSlotModules = sceneSpec.glbModules.filter((m) => m.id !== "shanmen-gate");

  const shanmenSlotSpec = sceneSpec.buildingSlots.find(
    (s) => s.slotId === "shanmen-gate",
  )!;
  const mainHallSlotSpec = sceneSpec.buildingSlots.find(
    (s) => s.slotId === "main-hall",
  )!;

  // Fallback walkable floor proxy for Shanmen threshold when slot is unloaded
  const shanmenFallbackFloorGeo = new THREE.BoxGeometry(3.36, 0.24, 3.6);
  const shanmenFallbackFloorMat = new THREE.MeshBasicMaterial();
  const shanmenFallbackFloorMesh = new THREE.Mesh(
    shanmenFallbackFloorGeo,
    shanmenFallbackFloorMat,
  );
  shanmenFallbackFloorMesh.name = "山门门洞独立可走地面代理";
  shanmenFallbackFloorMesh.position.set(0, 0.12, 7.5);
  shanmenFallbackFloorMesh.visible = false;
  shanmenFallbackFloorMesh.updateMatrixWorld(true);
  rootGroup.add(shanmenFallbackFloorMesh);
  extraDisposables.push(shanmenFallbackFloorGeo, shanmenFallbackFloorMat);

  let currentShadowsEnabled = castShadow;
  let currentSkinMode: ShanmenSkinMode = shanmenSkinMode;
  let currentAiSkinPool: ShanmenAiSkinPool | null = shanmenAiSkinPool;

  type SlotRuntime = {
    spec: typeof shanmenSlotSpec;
    wrapper: THREE.Group;
    activeRoot: THREE.Object3D | null;
    customDisposer: (() => void) | null;
    ownsClonedCacheGeometry: boolean;
    shadowObjects: THREE.Object3D[];
    walkableMeshes: THREE.Object3D[];
    transform: BuildingSlotTransform;
    snapshot: BuildingSlotStatusSnapshot;
  };

  const slotMap = new Map<AiTempleBuildingSlotId, SlotRuntime>();

  for (const spec of [shanmenSlotSpec, mainHallSlotSpec]) {
    const wrapper = new THREE.Group();
    wrapper.name = `slot-${spec.slotId}-wrapper`;
    wrapper.position.set(...spec.anchorPosition);
    wrapper.rotation.y = THREE.MathUtils.degToRad(spec.anchorRotationYDeg);
    rootGroup.add(wrapper);

    const transform: BuildingSlotTransform = {
      ...DEFAULT_BUILDING_SLOT_TRANSFORM,
      positionOffset: [...DEFAULT_BUILDING_SLOT_TRANSFORM.positionOffset],
    };

    slotMap.set(spec.slotId, {
      spec,
      wrapper,
      activeRoot: null,
      customDisposer: null,
      ownsClonedCacheGeometry: false,
      shadowObjects: [],
      walkableMeshes: [],
      transform,
      snapshot: {
        slotId: spec.slotId,
        slotLabel: spec.label,
        status: "unloaded",
        isPlaceholderAsset: true,
        isFallbackVisual: false,
        visualSourceMode: "glb",
        reusedFromCache: false,
        sourceLabel: "待加载",
        sourceUrl: null,
        errorMessage: null,
        transform: {
          ...transform,
          positionOffset: [...transform.positionOffset],
        },
        inspection: createDefaultSlotInspection(),
        worldBounds: { width: 0, height: 0, depth: 0, minY: 0 },
        materialDiagnostic: createEmptyMaterialDiagnostic(),
        normalizationReport: createEmptyNormalizationReport(spec.anchorPosition[1]),
      },
    });
  }

  const getCurrentWalkableFloors = (): THREE.Object3D[] => {
    const shanmenRt = slotMap.get("shanmen-gate");
    const shanmenFloors =
      shanmenRt && shanmenRt.walkableMeshes.length > 0
        ? shanmenRt.walkableMeshes
        : [shanmenFallbackFloorMesh];
    return [...baseWalkableFloorMeshes, ...shanmenFloors];
  };

  const clearSlotVisual = (rt: SlotRuntime) => {
    if (!rt.activeRoot) return;
    rt.wrapper.remove(rt.activeRoot);
    for (const obj of rt.shadowObjects) {
      shadowCasters.delete(obj);
    }
    if (rt.customDisposer) {
      rt.customDisposer();
      rt.customDisposer = null;
    } else if (!rt.ownsClonedCacheGeometry) {
      disposeBuildingAssetResources(rt.activeRoot, {
        disposeMaterialsAndTextures:
          !rt.snapshot.isPlaceholderAsset && !rt.snapshot.isFallbackVisual,
      });
    }
    rt.activeRoot = null;
    rt.ownsClonedCacheGeometry = false;
    rt.shadowObjects = [];
    rt.walkableMeshes = [];
  };

  const mountSlotRoot = (
    rt: SlotRuntime,
    {
      root,
      isPlaceholder,
      isFallbackVisual = false,
      visualSourceMode = isFallbackVisual
        ? "procedural-fallback"
        : isPlaceholder
          ? "glb"
          : "external-override",
      reusedFromCache = false,
      ownsClonedCacheGeometry = false,
      sourceLabel,
      sourceUrl,
      errorMessage = null,
      customDisposer = null,
    }: {
      root: THREE.Object3D;
      isPlaceholder: boolean;
      isFallbackVisual?: boolean;
      visualSourceMode?: AssetVisualSourceMode;
      reusedFromCache?: boolean;
      ownsClonedCacheGeometry?: boolean;
      sourceLabel: string;
      sourceUrl: string | null;
      errorMessage?: string | null;
      customDisposer?: (() => void) | null;
    },
  ): BuildingSlotStatusSnapshot => {
    clearSlotVisual(rt);

    if ((isPlaceholder || isFallbackVisual) && rt.spec.slotId === "shanmen-gate") {
      bindSharedMaterialsToGlb(root, materials, currentShadowsEnabled);
      applyShanmenSkinToObjects({
        shanmenRoot: root,
        shanmenStepMeshes: shell.shanmenStepMeshes,
        mode: currentSkinMode,
        aiSkinPool: currentAiSkinPool,
        basePool: materials,
        castShadow: currentShadowsEnabled,
      });
    }

    const inspection = inspectAndPrepareExternalBuildingAsset(root, {
      castShadow: currentShadowsEnabled,
      maxAnisotropy,
      preserveOriginalMaterials: !isPlaceholder && !isFallbackVisual,
    });

    const isAlignedBaseline = isPlaceholder || isFallbackVisual;
    rt.transform = isAlignedBaseline
      ? {
          positionOffset: [0, 0, 0],
          rotationYDeg: 0,
          scale: 1,
          fitMode: "real-scale",
          groundToZero: false,
        }
      : {
          positionOffset: [0, 0, 0],
          rotationYDeg: 0,
          scale: 1,
          fitMode: "auto-fit-footprint",
          groundToZero: true,
        };

    rt.wrapper.add(root);
    const worldBounds: BuildingAssetBounds = isAlignedBaseline
      ? (() => {
          rt.wrapper.position.set(...rt.spec.anchorPosition);
          rt.wrapper.rotation.set(
            0,
            THREE.MathUtils.degToRad(rt.spec.anchorRotationYDeg),
            0,
          );
          root.position.set(0, 0, 0);
          root.rotation.set(0, 0, 0);
          root.scale.set(1, 1, 1);
          rt.wrapper.updateMatrixWorld(true);
          const wb = new THREE.Box3().setFromObject(root);
          const ws = new THREE.Vector3();
          wb.getSize(ws);
          return {
            width: Number(ws.x.toFixed(3)),
            height: Number(ws.y.toFixed(3)),
            depth: Number(ws.z.toFixed(3)),
            minY: Number(wb.min.y.toFixed(3)),
          };
        })()
      : applyBuildingSlotTransform({
          wrapperGroup: rt.wrapper,
          modelRoot: root,
          anchorPosition: rt.spec.anchorPosition,
          anchorRotationYDeg: rt.spec.anchorRotationYDeg,
          targetDimensions: rt.spec.targetFootprint,
          transform: rt.transform,
        });

    const materialDiagnostic = auditObjectMaterialsAndTextures(root);
    const normalizationReport = normalizeAndDiagnoseAsset({
      root,
      anchorPosition: rt.spec.anchorPosition,
      targetFootprint: rt.spec.targetFootprint,
      worldBounds,
    });

    rt.activeRoot = root;
    rt.customDisposer = customDisposer;
    rt.ownsClonedCacheGeometry = ownsClonedCacheGeometry;
    rt.shadowObjects = [];
    rt.walkableMeshes = [];

    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      shadowCasters.add(m);
      rt.shadowObjects.push(m);
      if (isAlignedBaseline && rt.spec.slotId === "shanmen-gate" && m.name.includes("shanmen_stylobate")) {
        rt.walkableMeshes.push(m);
      }
    });

    rt.snapshot = {
      slotId: rt.spec.slotId,
      slotLabel: rt.spec.label,
      status: isFallbackVisual
        ? "procedural-fallback"
        : isPlaceholder
          ? "placeholder"
          : "external-glb",
      isPlaceholderAsset: isPlaceholder,
      isFallbackVisual,
      visualSourceMode,
      reusedFromCache,
      sourceLabel,
      sourceUrl,
      errorMessage,
      transform: {
        ...rt.transform,
        positionOffset: [...rt.transform.positionOffset],
      },
      inspection,
      worldBounds,
      materialDiagnostic,
      normalizationReport,
    };

    onWalkableFloorsChange?.(getCurrentWalkableFloors());
    return rt.snapshot;
  };

  const nonSlotObjectRefs = new Map<string, THREE.Object3D>();
  const glbReports: GlbModuleLoadReport[] = [];

  const uniqueUrls = Array.from(new Set(nonSlotModules.map((m) => m.url)));
  const totalSteps = uniqueUrls.length + 2;
  let completedFetches = 0;

  // 1. Mount Main Hall procedural placeholder into `main-hall` slot
  const mainHallRt = slotMap.get("main-hall")!;
  const mainHallBuilt = buildMainHallArchitectureShell(materials, castShadow);
  mountSlotRoot(mainHallRt, {
    root: mainHallBuilt.group,
    isPlaceholder: true,
    isFallbackVisual: false,
    visualSourceMode: "procedural-fallback",
    sourceLabel: "V6.0 大雄宝殿分部件组合基准架构（可替换外部高精 GLB）",
    sourceUrl: null,
    customDisposer: mainHallBuilt.dispose,
  });
  completedFetches += 1;

  // 2. Load primary Shanmen slot GLB with automatic procedural fallback on failure
  const shanmenRt = slotMap.get("shanmen-gate")!;
  onProgress?.(
    completedFetches,
    totalSteps,
    `正在加载山门资产与标准化检查 (${completedFetches + 1}/${totalSteps})…`,
  );
  const shanmenLoad = await assetLoader.loadWithFallback({
    url: shanmenSlotSpec.placeholderUrl!,
    signal,
    buildFallback: () => {
      const fb = buildProceduralFallbackForSlot(
        "shanmen-gate",
        materials,
        currentShadowsEnabled,
      )!;
      return { root: fb.group, dispose: fb.dispose };
    },
  });

  if (shanmenLoad.usedFallback) {
    mountSlotRoot(shanmenRt, {
      root: shanmenLoad.root,
      isPlaceholder: true,
      isFallbackVisual: true,
      visualSourceMode: "procedural-fallback",
      reusedFromCache: false,
      ownsClonedCacheGeometry: false,
      sourceLabel: "山门程序化安全回退基准（GLB 加载失败自动回退）",
      sourceUrl: shanmenSlotSpec.placeholderUrl,
      errorMessage: shanmenLoad.errorMessage,
      customDisposer: shanmenLoad.customDisposer,
    });
  } else {
    mountSlotRoot(shanmenRt, {
      root: shanmenLoad.root,
      isPlaceholder: true,
      isFallbackVisual: false,
      visualSourceMode: "glb",
      reusedFromCache: shanmenLoad.reusedFromCache,
      ownsClonedCacheGeometry: true,
      sourceLabel: "shanmen-gate.glb（套件占位 GLB + V5.2 AI 皮肤）",
      sourceUrl: shanmenSlotSpec.placeholderUrl,
    });
  }
  completedFetches += 1;
  glbReports.push({
    id: "shanmen-gate",
    label: shanmenLoad.usedFallback
      ? "山门插槽（程序化回退已启用）"
      : "山门插槽（占位 GLB + AI 皮肤）",
    url: shanmenSlotSpec.placeholderUrl!,
    loaded: true,
    triangles: shanmenRt.snapshot.inspection.triangles,
    reusedFromCache: shanmenLoad.reusedFromCache,
    isPlaceholderAsset: true,
    isFallbackVisual: shanmenLoad.usedFallback,
    slotId: "shanmen-gate",
    error: shanmenLoad.errorMessage ?? undefined,
  });

  // 3. Load remaining non-slot GLB modules via unified deduplicated cache
  const uniqueGlbErrors = new Map<string, string>();
  for (const url of uniqueUrls) {
    if (signal?.aborted) {
      throw new Error("已取消场景加载");
    }
    try {
      onProgress?.(
        completedFetches,
        totalSteps,
        `正在通过统一资产缓存加载庭院 GLB (${completedFetches + 1}/${totalSteps})…`,
      );
      await assetLoader.loadGltfInstance(url, { signal });
      completedFetches += 1;
    } catch (err) {
      if (signal?.aborted) throw err;
      completedFetches += 1;
      const msg = err instanceof Error ? err.message : "GLB 资源加载失败";
      uniqueGlbErrors.set(url, msg);
      console.warn(`Failed loading GLB module ${url}:`, err);
    }
  }

  onProgress?.(totalSteps, totalSteps, "正在装配 V6.3 寺院空间、资产诊断与碰撞交互体系…");

  const seenModUrls = new Set<string>();
  for (const modSpec of nonSlotModules) {
    if (!assetLoader.hasCachedUrl(modSpec.url)) {
      glbReports.push({
        id: modSpec.id,
        label: modSpec.label,
        url: modSpec.url,
        loaded: false,
        triangles: 0,
        reusedFromCache: false,
        isPlaceholderAsset: modSpec.isPlaceholderAsset,
        error: uniqueGlbErrors.get(modSpec.url) ?? "GLB 资源加载失败",
      });
      continue;
    }

    const isSharedReuse = seenModUrls.has(modSpec.url);
    seenModUrls.add(modSpec.url);
    const loadedInst = await assetLoader.loadGltfInstance(modSpec.url, { signal });
    const instanceGroup = loadedInst.root;
    bindSharedMaterialsToGlb(instanceGroup, materials, castShadow);
    instanceGroup.name = `glb-${modSpec.id}`;
    instanceGroup.position.set(...modSpec.position);
    instanceGroup.rotation.y = THREE.MathUtils.degToRad(modSpec.rotationYDeg);
    instanceGroup.scale.setScalar(modSpec.scale);

    if (modSpec.url.includes("stone-lantern")) {
      const lod = new THREE.LOD();
      lod.name = `lod-${modSpec.id}`;
      lod.position.set(...modSpec.position);
      lod.rotation.y = THREE.MathUtils.degToRad(modSpec.rotationYDeg);
      lod.scale.setScalar(modSpec.scale);

      instanceGroup.position.set(0, 0, 0);
      instanceGroup.rotation.set(0, 0, 0);
      instanceGroup.scale.set(1, 1, 1);

      const lowGroup = new THREE.Group();
      const lowPillarGeo = new THREE.CylinderGeometry(0.16, 0.38, 1.55, 6);
      const lowCapGeo = new THREE.ConeGeometry(0.45, 0.35, 6);
      const lowPillar = new THREE.Mesh(lowPillarGeo, materials.granite);
      lowPillar.position.y = 0.78;
      const lowCap = new THREE.Mesh(lowCapGeo, materials.roofTileGrey);
      lowCap.position.y = 1.82;
      lowGroup.add(lowPillar, lowCap);
      extraDisposables.push(lowPillarGeo, lowCapGeo);

      lod.addLevel(instanceGroup, 0);
      lod.addLevel(lowGroup, 14.5);
      rootGroup.add(lod);
      lodNodes.push(lod);
    } else {
      rootGroup.add(instanceGroup);
    }

    rootGroup.updateMatrixWorld(true);
    instanceGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = castShadow;
      m.receiveShadow = true;
      if (m.material === materials.cypressFoliageCard) {
        m.customDepthMaterial = shell.foliageDepthMat;
      }
      shadowCasters.add(m);
    });

    nonSlotObjectRefs.set(modSpec.id, instanceGroup);

    glbReports.push({
      id: modSpec.id,
      label: modSpec.label,
      url: modSpec.url,
      loaded: true,
      triangles: countObjectTriangles(instanceGroup),
      reusedFromCache: isSharedReuse,
      isPlaceholderAsset: modSpec.isPlaceholderAsset,
    });
  }

  let lodEnabled = true;

  const cloneSnapshot = (rt: SlotRuntime): BuildingSlotStatusSnapshot => ({
    ...rt.snapshot,
    transform: {
      ...rt.snapshot.transform,
      positionOffset: [...rt.snapshot.transform.positionOffset],
    },
    inspection: {
      ...rt.snapshot.inspection,
      textureChannels: [...rt.snapshot.inspection.textureChannels],
      rawBounds: { ...rt.snapshot.inspection.rawBounds },
    },
    worldBounds: { ...rt.snapshot.worldBounds },
    materialDiagnostic: rt.snapshot.materialDiagnostic
      ? {
          ...rt.snapshot.materialDiagnostic,
          textureChannels: [...rt.snapshot.materialDiagnostic.textureChannels],
          missingTextureChannels: [
            ...rt.snapshot.materialDiagnostic.missingTextureChannels,
          ],
          materialsWithoutAlbedoMap: [
            ...rt.snapshot.materialDiagnostic.materialsWithoutAlbedoMap,
          ],
          blackOrOverdarkMaterials: [
            ...rt.snapshot.materialDiagnostic.blackOrOverdarkMaterials,
          ],
          highGlossReflectanceMaterials: [
            ...rt.snapshot.materialDiagnostic.highGlossReflectanceMaterials,
          ],
          brokenTransparencyMaterials: [
            ...rt.snapshot.materialDiagnostic.brokenTransparencyMaterials,
          ],
          warnings: [...rt.snapshot.materialDiagnostic.warnings],
        }
      : undefined,
    normalizationReport: rt.snapshot.normalizationReport
      ? {
          ...rt.snapshot.normalizationReport,
          rawSize: { ...rt.snapshot.normalizationReport.rawSize },
          rawBoundsMin: [...rt.snapshot.normalizationReport.rawBoundsMin],
          rawBoundsMax: [...rt.snapshot.normalizationReport.rawBoundsMax],
          rawCenter: [...rt.snapshot.normalizationReport.rawCenter],
          worldSize: { ...rt.snapshot.normalizationReport.worldSize },
          originOffsetXZ: [...rt.snapshot.normalizationReport.originOffsetXZ],
          footprintRatio: { ...rt.snapshot.normalizationReport.footprintRatio },
          warnings: [...rt.snapshot.normalizationReport.warnings],
        }
      : undefined,
  });

  const updateDynamicSlotReport = (
    slotId: AiTempleBuildingSlotId,
    nextSnapshot: BuildingSlotStatusSnapshot,
  ) => {
    const idx = glbReports.findIndex((r) => r.id === slotId);
    const baseName = slotId === "shanmen-gate" ? "山门插槽" : "大雄宝殿插槽";
    const entry: GlbModuleLoadReport = {
      id: slotId,
      label: nextSnapshot.isFallbackVisual
        ? `${baseName}（程序化回退基准）`
        : nextSnapshot.isPlaceholderAsset
          ? `${baseName}（基准架构）`
          : `${baseName}（外部：${nextSnapshot.sourceLabel}）`,
      url: nextSnapshot.sourceUrl ?? "memory://procedural-or-unloaded",
      loaded:
        nextSnapshot.status === "placeholder" ||
        nextSnapshot.status === "procedural-fallback" ||
        nextSnapshot.status === "external-glb",
      triangles: nextSnapshot.inspection.triangles,
      reusedFromCache: Boolean(nextSnapshot.reusedFromCache),
      isPlaceholderAsset: nextSnapshot.isPlaceholderAsset,
      isFallbackVisual: Boolean(nextSnapshot.isFallbackVisual),
      slotId,
      error: nextSnapshot.errorMessage ?? undefined,
    };
    if (idx >= 0) {
      glbReports[idx] = entry;
    } else if (slotId === "shanmen-gate") {
      glbReports.unshift(entry);
    }
  };

  const buildAssetDiagnostics = (): TempleAssetRuntimeDiagnostics[] => {
    return AI_TEMPLE_ASSET_REGISTRY.map((entry) => {
      if (entry.slotId === "shanmen-gate" || entry.slotId === "main-hall") {
        const rt = slotMap.get(entry.slotId)!;
        const snap = rt.snapshot;
        const isFallback = Boolean(snap.isFallbackVisual);
        const loadStatus =
          snap.status === "unloaded"
            ? "unloaded"
            : isFallback
              ? "fallback"
              : snap.status === "error"
                ? "error"
                : "loaded";
        return {
          id: entry.id,
          name: entry.name,
          category: entry.category,
          subcategory: entry.subcategory,
          assetVersion: entry.assetVersion,
          rolloutPhase: entry.rolloutPhase,
          activeFilePath: snap.sourceUrl,
          activeFormat:
            snap.status === "external-glb"
              ? snap.sourceUrl?.toLowerCase().endsWith(".gltf")
                ? "gltf"
                : "glb"
              : isFallback || !snap.sourceUrl
                ? "procedural"
                : entry.format,
          activeSourceNature:
            snap.status === "external-glb"
              ? "external-real-glb"
              : isFallback
                ? "procedural-fallback"
                : entry.sourceNature,
          activeSourceLabel: snap.sourceLabel,
          visualSourceMode: snap.visualSourceMode ?? "glb",
          loadStatus,
          isFallbackActive: isFallback,
          isPlaceholderAsset: snap.isPlaceholderAsset,
          replaceable: entry.replaceable,
          slotId: entry.slotId,
          reusedFromCache: Boolean(snap.reusedFromCache),
          triangles: snap.inspection.triangles,
          scale: snap.transform.scale,
          rotationDeg: [0, entry.rotationDeg[1] + snap.transform.rotationYDeg, 0],
          positionOffset: [...snap.transform.positionOffset],
          boundingBoxSize: { ...entry.boundingBoxSize },
          rawBounds: { ...snap.inspection.rawBounds },
          worldBounds: { ...snap.worldBounds },
          transform: {
            ...snap.transform,
            positionOffset: [...snap.transform.positionOffset],
          },
          inspection: {
            ...snap.inspection,
            textureChannels: [...snap.inspection.textureChannels],
            rawBounds: { ...snap.inspection.rawBounds },
          },
          materialDiagnostic:
            snap.materialDiagnostic ?? createEmptyMaterialDiagnostic(),
          normalizationReport:
            snap.normalizationReport ??
            createEmptyNormalizationReport(entry.anchorPosition[1]),
          requiresIndependentMaterials: entry.requiresIndependentMaterials,
          requiresIndependentCollider: entry.requiresIndependentCollider,
          collisionProxyIds: [...entry.collisionProxyIds],
          errorMessage: snap.errorMessage,
          description: entry.description,
        };
      }

      const glbReport = glbReports.find((r) => r.id === entry.id);
      const liveObj =
        nonSlotObjectRefs.get(entry.id) ??
        shell.registryObjectRefs[entry.id] ??
        null;

      const matDiag = liveObj
        ? auditObjectMaterialsAndTextures(liveObj)
        : createEmptyMaterialDiagnostic();
      const box = liveObj ? new THREE.Box3().setFromObject(liveObj) : null;
      const sizeVec = new THREE.Vector3();
      if (box) box.getSize(sizeVec);
      const worldBounds: BuildingAssetBounds = box
        ? {
            width: Number((Number.isFinite(sizeVec.x) ? sizeVec.x : 0).toFixed(3)),
            height: Number((Number.isFinite(sizeVec.y) ? sizeVec.y : 0).toFixed(3)),
            depth: Number((Number.isFinite(sizeVec.z) ? sizeVec.z : 0).toFixed(3)),
            minY: Number((Number.isFinite(box.min.y) ? box.min.y : 0).toFixed(3)),
          }
        : { ...entry.boundingBoxSize, minY: entry.anchorPosition[1] };

      const normDiag = liveObj
        ? normalizeAndDiagnoseAsset({
            root: liveObj,
            anchorPosition: entry.anchorPosition,
            targetFootprint: entry.boundingBoxSize,
            worldBounds,
          })
        : createEmptyNormalizationReport(entry.anchorPosition[1]);

      const tris = glbReport
        ? glbReport.triangles
        : liveObj
          ? countObjectTriangles(liveObj)
          : 0;

      const loaded = glbReport ? glbReport.loaded : entry.loadStatus === "loaded";

      return {
        id: entry.id,
        name: entry.name,
        category: entry.category,
        subcategory: entry.subcategory,
        assetVersion: entry.assetVersion,
        rolloutPhase: entry.rolloutPhase,
        activeFilePath: entry.filePath,
        activeFormat: entry.format,
        activeSourceNature: entry.sourceNature,
        activeSourceLabel: glbReport?.label ?? entry.name,
        visualSourceMode: entry.format === "procedural" ? "procedural-fallback" : "glb",
        loadStatus: loaded ? "loaded" : "error",
        isFallbackActive: false,
        isPlaceholderAsset: entry.sourceNature === "placeholder-glb",
        replaceable: entry.replaceable,
        slotId: entry.slotId,
        reusedFromCache: glbReport?.reusedFromCache ?? false,
        triangles: tris,
        scale: entry.scale,
        rotationDeg: [...entry.rotationDeg],
        positionOffset: [...entry.positionOffset],
        boundingBoxSize: { ...entry.boundingBoxSize },
        rawBounds: {
          width: normDiag.rawSize.width || entry.boundingBoxSize.width,
          height: normDiag.rawSize.height || entry.boundingBoxSize.height,
          depth: normDiag.rawSize.depth || entry.boundingBoxSize.depth,
          minY: normDiag.worldMinY,
        },
        worldBounds,
        transform: {
          positionOffset: [...entry.positionOffset],
          rotationYDeg: entry.rotationDeg[1],
          scale: entry.scale,
          fitMode: "real-scale",
          groundToZero: false,
        },
        inspection: {
          triangles: tris,
          meshCount: matDiag.meshCount,
          materialCount: matDiag.materialCount,
          textureCount: matDiag.textureCount,
          textureChannels: [...matDiag.textureChannels],
          rawBounds: {
            width: normDiag.rawSize.width || entry.boundingBoxSize.width,
            height: normDiag.rawSize.height || entry.boundingBoxSize.height,
            depth: normDiag.rawSize.depth || entry.boundingBoxSize.depth,
            minY: normDiag.worldMinY,
          },
          hasWalkableStylobateMesh: entry.id === "shanmen-gate",
        },
        materialDiagnostic: matDiag,
        normalizationReport: normDiag,
        requiresIndependentMaterials: entry.requiresIndependentMaterials,
        requiresIndependentCollider: entry.requiresIndependentCollider,
        collisionProxyIds: [...entry.collisionProxyIds],
        errorMessage: glbReport?.error ?? null,
        description: entry.description,
      };
    });
  };

  const builtEnv: BuiltAiTempleEnvironment = {
    rootGroup,
    get walkableFloorMeshes() {
      return getCurrentWalkableFloors();
    },
    lodNodes,
    glbReports,
    get glbSuccessCount() {
      return glbReports.filter((r) => r.loaded).length;
    },
    glbTotalCount: sceneSpec.glbModules.length,
    get modelObjectCount() {
      const shanmenActive =
        shanmenRt.snapshot.status === "placeholder" ||
        shanmenRt.snapshot.status === "procedural-fallback" ||
        shanmenRt.snapshot.status === "external-glb"
          ? 1
          : 0;
      const mainHallActive =
        mainHallRt.snapshot.status === "placeholder" ||
        mainHallRt.snapshot.status === "procedural-fallback" ||
        mainHallRt.snapshot.status === "external-glb"
          ? 1
          : 0;
      return nonSlotModules.length + shanmenActive + mainHallActive + 18;
    },
    customModelContainer,
    getSlotStatus: (slotId) => cloneSnapshot(slotMap.get(slotId) ?? shanmenRt),
    replaceSlotWithFile: async (slotId, { name, bytes }) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      try {
        const sceneRoot = await assetLoader.parseGltfBytes(bytes, name);
        const snap = mountSlotRoot(rt, {
          root: sceneRoot,
          isPlaceholder: false,
          isFallbackVisual: false,
          visualSourceMode: "external-override",
          ownsClonedCacheGeometry: false,
          sourceLabel: `${name}（外部高精度 GLB）`,
          sourceUrl: `local://${name}`,
        });
        updateDynamicSlotReport(slotId, snap);
        return cloneSnapshot(rt);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : `解析外部模型「${name}」失败`;
        rt.snapshot = { ...rt.snapshot, errorMessage: message };
        throw new Error(message);
      }
    },
    replaceSlotWithUrl: async (slotId, url, label) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      try {
        const loaded = await assetLoader.loadGltfInstance(url, {
          bypassCache: true,
        });
        const snap = mountSlotRoot(rt, {
          root: loaded.root,
          isPlaceholder: false,
          isFallbackVisual: false,
          visualSourceMode: "external-override",
          reusedFromCache: loaded.reusedFromCache,
          ownsClonedCacheGeometry: false,
          sourceLabel: label ?? `${url.split("/").pop() || url}（外部 URL）`,
          sourceUrl: url,
        });
        updateDynamicSlotReport(slotId, snap);
        return cloneSnapshot(rt);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : `加载 URL 资源失败：${url}`;
        const fallback = buildProceduralFallbackForSlot(
          slotId,
          materials,
          currentShadowsEnabled,
        );
        if (fallback && rt.spec.slotId === "shanmen-gate") {
          const fbSnap = mountSlotRoot(rt, {
            root: fallback.group,
            isPlaceholder: true,
            isFallbackVisual: true,
            visualSourceMode: "simulated-error-fallback",
            sourceLabel: "山门程序化回退基准（外部 URL 加载失败自动保护）",
            sourceUrl: url,
            errorMessage: message,
            customDisposer: fallback.dispose,
          });
          updateDynamicSlotReport(slotId, fbSnap);
          return cloneSnapshot(rt);
        }
        rt.snapshot = { ...rt.snapshot, errorMessage: message };
        throw new Error(message);
      }
    },
    switchSlotVisualSource: async (slotId, mode) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      if (mode === "procedural-fallback") {
        const fallback = buildProceduralFallbackForSlot(
          slotId,
          materials,
          currentShadowsEnabled,
        );
        if (!fallback) {
          throw new Error(`插槽 ${slotId} 暂无程序化回退实现`);
        }
        const snap = mountSlotRoot(rt, {
          root: fallback.group,
          isPlaceholder: true,
          isFallbackVisual: true,
          visualSourceMode: "procedural-fallback",
          sourceLabel:
            slotId === "shanmen-gate"
              ? "山门程序化安全回退基准（显式切换对照，非外部 GLB）"
              : "大雄宝殿分部件程序化基准架构",
          sourceUrl: null,
          errorMessage: null,
          customDisposer: fallback.dispose,
        });
        updateDynamicSlotReport(slotId, snap);
        return cloneSnapshot(rt);
      }

      if (mode === "simulated-error-fallback") {
        const brokenUrl = "/models/ai-temple-lab/__nonexistent_fallback_test__.glb";
        const res = await assetLoader.loadWithFallback({
          url: brokenUrl,
          bypassCache: true,
          buildFallback: () => {
            const fb = buildProceduralFallbackForSlot(
              slotId,
              materials,
              currentShadowsEnabled,
            )!;
            return { root: fb.group, dispose: fb.dispose };
          },
        });
        const snap = mountSlotRoot(rt, {
          root: res.root,
          isPlaceholder: true,
          isFallbackVisual: true,
          visualSourceMode: "simulated-error-fallback",
          sourceLabel: "模拟缺失 GLB 自动触发程序化安全回退",
          sourceUrl: brokenUrl,
          errorMessage: res.errorMessage,
          customDisposer: res.customDisposer,
        });
        updateDynamicSlotReport(slotId, snap);
        return cloneSnapshot(rt);
      }

      return builtEnv.restoreSlotPlaceholder(slotId);
    },
    unloadSlot: (slotId) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      clearSlotVisual(rt);
      rt.snapshot = {
        ...rt.snapshot,
        status: "unloaded",
        isPlaceholderAsset: false,
        isFallbackVisual: false,
        reusedFromCache: false,
        sourceLabel:
          slotId === "shanmen-gate"
            ? "已卸载山门视觉模型（保留门洞地面与两侧碰撞代理）"
            : "已卸载主殿外壳模型（保留内坛地面、佛像与供案锚点）",
        sourceUrl: null,
        errorMessage: null,
        inspection: createDefaultSlotInspection(),
        worldBounds: { width: 0, height: 0, depth: 0, minY: 0 },
        materialDiagnostic: createEmptyMaterialDiagnostic(),
        normalizationReport: createEmptyNormalizationReport(rt.spec.anchorPosition[1]),
      };
      onWalkableFloorsChange?.(getCurrentWalkableFloors());
      updateDynamicSlotReport(slotId, rt.snapshot);
      return cloneSnapshot(rt);
    },
    restoreSlotPlaceholder: async (slotId) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      if (slotId === "main-hall" || !rt.spec.placeholderUrl) {
        const rebuilt = buildMainHallArchitectureShell(
          materials,
          currentShadowsEnabled,
        );
        const snap = mountSlotRoot(rt, {
          root: rebuilt.group,
          isPlaceholder: true,
          isFallbackVisual: false,
          visualSourceMode: "procedural-fallback",
          sourceLabel: "V6.0 大雄宝殿分部件组合基准架构（可替换外部高精 GLB）",
          sourceUrl: null,
          customDisposer: rebuilt.dispose,
        });
        updateDynamicSlotReport(slotId, snap);
        return cloneSnapshot(rt);
      }

      const loaded = await assetLoader.loadWithFallback({
        url: rt.spec.placeholderUrl,
        buildFallback: () => {
          const fb = buildProceduralFallbackForSlot(
            slotId,
            materials,
            currentShadowsEnabled,
          )!;
          return { root: fb.group, dispose: fb.dispose };
        },
      });
      const snap = mountSlotRoot(rt, {
        root: loaded.root,
        isPlaceholder: true,
        isFallbackVisual: loaded.usedFallback,
        visualSourceMode: loaded.usedFallback ? "procedural-fallback" : "glb",
        reusedFromCache: loaded.reusedFromCache,
        ownsClonedCacheGeometry: !loaded.usedFallback,
        sourceLabel: loaded.usedFallback
          ? "山门程序化安全回退基准（GLB 恢复失败自动回退）"
          : "shanmen-gate.glb（套件占位 GLB + V5.2 AI 皮肤）",
        sourceUrl: rt.spec.placeholderUrl,
        errorMessage: loaded.errorMessage,
        customDisposer: loaded.customDisposer,
      });
      updateDynamicSlotReport(slotId, snap);
      return cloneSnapshot(rt);
    },
    updateSlotTransform: (slotId, patch) => {
      const rt = slotMap.get(slotId) ?? shanmenRt;
      rt.transform = {
        ...rt.transform,
        ...patch,
        positionOffset: patch.positionOffset
          ? [...patch.positionOffset]
          : [...rt.transform.positionOffset],
      };
      let nextWorldBounds = { ...rt.snapshot.worldBounds };
      if (rt.activeRoot) {
        nextWorldBounds = applyBuildingSlotTransform({
          wrapperGroup: rt.wrapper,
          modelRoot: rt.activeRoot,
          anchorPosition: rt.spec.anchorPosition,
          anchorRotationYDeg: rt.spec.anchorRotationYDeg,
          targetDimensions: rt.spec.targetFootprint,
          transform: rt.transform,
        });
      }
      const nextNorm = rt.activeRoot
        ? normalizeAndDiagnoseAsset({
            root: rt.activeRoot,
            anchorPosition: rt.spec.anchorPosition,
            targetFootprint: rt.spec.targetFootprint,
            worldBounds: nextWorldBounds,
          })
        : rt.snapshot.normalizationReport;
      rt.snapshot = {
        ...rt.snapshot,
        transform: {
          ...rt.transform,
          positionOffset: [...rt.transform.positionOffset],
        },
        worldBounds: nextWorldBounds,
        normalizationReport: nextNorm,
      };
      return cloneSnapshot(rt);
    },
    getShanmenSlotStatus: () => builtEnv.getSlotStatus("shanmen-gate"),
    replaceShanmenSlotWithFile: (file) =>
      builtEnv.replaceSlotWithFile("shanmen-gate", file),
    replaceShanmenSlotWithUrl: (url, label) =>
      builtEnv.replaceSlotWithUrl("shanmen-gate", url, label),
    unloadShanmenSlot: () => builtEnv.unloadSlot("shanmen-gate"),
    restoreShanmenSlotPlaceholder: () =>
      builtEnv.restoreSlotPlaceholder("shanmen-gate"),
    updateShanmenSlotTransform: (patch) =>
      builtEnv.updateSlotTransform("shanmen-gate", patch),
    getAssetDiagnostics: buildAssetDiagnostics,
    getAssetCacheStats: () => assetLoader.getCacheStats(),
    getRolloutPlan: () => AI_TEMPLE_ASSET_ROLLOUT_PLAN,
    setLodEnabled: (enabled: boolean) => {
      lodEnabled = enabled;
      for (const lod of lodNodes) {
        lod.autoUpdate = enabled;
        if (!enabled) {
          lod.levels.forEach((lvl, idx) => {
            lvl.object.visible = idx === 0;
          });
        }
      }
    },
    setShadowsEnabled: (enabled: boolean) => {
      currentShadowsEnabled = enabled;
      for (const obj of shadowCasters) {
        obj.castShadow = enabled;
      }
    },
    setShanmenSkin: (
      mode: ShanmenSkinMode,
      aiSkinPool: ShanmenAiSkinPool | null,
    ) => {
      currentSkinMode = mode;
      currentAiSkinPool = aiSkinPool;
      applyShanmenSkinToObjects({
        shanmenRoot:
          shanmenRt.snapshot.isPlaceholderAsset ||
          shanmenRt.snapshot.isFallbackVisual
            ? shanmenRt.activeRoot
            : null,
        shanmenStepMeshes: shell.shanmenStepMeshes,
        mode,
        aiSkinPool,
        basePool: materials,
        castShadow: currentShadowsEnabled,
      });
      if (shanmenRt.activeRoot) {
        shanmenRt.snapshot = {
          ...shanmenRt.snapshot,
          materialDiagnostic: auditObjectMaterialsAndTextures(shanmenRt.activeRoot),
        };
      }
    },
    dispose: () => {
      for (const rt of slotMap.values()) {
        clearSlotVisual(rt);
      }
      shell.dispose();
      assetLoader.dispose();
      for (const d of extraDisposables) d.dispose();
      void lodEnabled;
    },
  };

  return builtEnv;
}
