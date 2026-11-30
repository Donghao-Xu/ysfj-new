import * as THREE from "three";
import type { BuildingAssetBounds } from "@/aiTempleLab/aiTempleBuildingSlotManager";
import type {
  AssetMaterialDiagnostic,
  AssetMaterialHealth,
  AssetNormalizationReport,
} from "@/aiTempleLab/assets/aiTempleAssetTypes";

const TEXTURE_CHANNEL_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
] as const;

export function createEmptyMaterialDiagnostic(): AssetMaterialDiagnostic {
  return {
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    textureChannels: [],
    missingTextureChannels: [],
    materialsWithoutAlbedoMap: [],
    blackOrOverdarkMaterials: [],
    highGlossReflectanceMaterials: [],
    brokenTransparencyMaterials: [],
    overallHealth: "healthy",
    warnings: [],
  };
}

export function createEmptyNormalizationReport(
  anchorY = 0,
): AssetNormalizationReport {
  return {
    unit: "m",
    rawSize: { width: 0, height: 0, depth: 0 },
    rawBoundsMin: [0, 0, 0],
    rawBoundsMax: [0, 0, 0],
    rawCenter: [0, 0, 0],
    worldSize: { width: 0, height: 0, depth: 0 },
    worldMinY: anchorY,
    anchorY,
    groundingDeltaY: 0,
    originOffsetXZ: [0, 0],
    footprintRatio: { widthRatio: 1, heightRatio: 1, depthRatio: 1 },
    isFloating: false,
    isSinking: false,
    hasScaleMismatch: false,
    warnings: [],
  };
}

/**
 * 审计 3D 模型材质与贴图完整性：
 * 检查 PBR 贴图通道、缺失贴图、异常纯黑材质、异常强高光金属以及零透明度穿透等常见问题
 */
export function auditObjectMaterialsAndTextures(
  root: THREE.Object3D | null,
): AssetMaterialDiagnostic {
  if (!root) {
    return createEmptyMaterialDiagnostic();
  }

  const uniqueMaterials = new Set<THREE.Material>();
  const uniqueTextures = new Set<THREE.Texture>();
  const channelSet = new Set<string>();
  const missingAlbedoSet = new Set<string>();
  const blackMatSet = new Set<string>();
  const highGlossSet = new Set<string>();
  const brokenAlphaSet = new Set<string>();

  let meshCount = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount += 1;

    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];

    for (const mat of mats) {
      uniqueMaterials.add(mat);
      const matLabel = mat.name?.trim() || mesh.name?.trim() || "unnamed_material";
      const rec = mat as unknown as Record<string, unknown>;

      for (const ch of TEXTURE_CHANNEL_KEYS) {
        const tex = rec[ch];
        if (tex instanceof THREE.Texture) {
          uniqueTextures.add(tex);
          channelSet.add(ch);
        }
      }

      const std = mat as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial || (mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
        const hasAlbedo = Boolean(std.map);
        const emissiveSum = std.emissive
          ? std.emissive.r + std.emissive.g + std.emissive.b
          : 0;
        const colorSum = std.color ? std.color.r + std.color.g + std.color.b : 3;
        const isPureMetalOrEmissive = std.metalness >= 0.65 || emissiveSum > 0.12;

        if (!hasAlbedo && !isPureMetalOrEmissive) {
          missingAlbedoSet.add(matLabel);
        }
        if (!hasAlbedo && colorSum < 0.08 && emissiveSum < 0.05) {
          blackMatSet.add(matLabel);
        }
        if (
          typeof std.metalness === "number" &&
          typeof std.roughness === "number" &&
          std.metalness > 0.85 &&
          std.roughness < 0.12 &&
          !std.roughnessMap
        ) {
          highGlossSet.add(matLabel);
        }
      }

      if (mat.transparent && mat.opacity < 0.05 && !("alphaMap" in rec && rec.alphaMap)) {
        brokenAlphaSet.add(matLabel);
      }
    }
  });

  const missingTextureChannels: string[] = [];
  if (!channelSet.has("map")) missingTextureChannels.push("map(Albedo)");
  if (!channelSet.has("normalMap")) missingTextureChannels.push("normalMap");
  if (!channelSet.has("roughnessMap")) missingTextureChannels.push("roughnessMap");

  const warnings: string[] = [];
  if (blackMatSet.size > 0) {
    warnings.push(`检测到 ${blackMatSet.size} 个近黑无贴图材质（建议补充 Albedo 或提亮基色）`);
  }
  if (highGlossSet.size > 0) {
    warnings.push(`检测到 ${highGlossSet.size} 个超高金属镜面高光材质（金属度>0.85 且粗糙度<0.12）`);
  }
  if (brokenAlphaSet.size > 0) {
    warnings.push(`检测到 ${brokenAlphaSet.size} 个近乎全透明无 Alpha 贴图材质`);
  }
  if (missingAlbedoSet.size > 0 && uniqueTextures.size === 0) {
    warnings.push(
      `当前全部 ${missingAlbedoSet.size} 个标准材质均未携带漫反射贴图（依赖纯色或顶点色着染）`,
    );
  } else if (missingTextureChannels.length > 0 && uniqueTextures.size > 0) {
    warnings.push(`缺少部分 PBR 通道：${missingTextureChannels.join(", ")}`);
  }

  const hasSevereIssue = blackMatSet.size > 0 || brokenAlphaSet.size > 0;
  const overallHealth: AssetMaterialHealth = hasSevereIssue
    ? "issues"
    : warnings.length > 0
      ? "warnings"
      : "healthy";

  return {
    meshCount,
    materialCount: uniqueMaterials.size,
    textureCount: uniqueTextures.size,
    textureChannels: Array.from(channelSet),
    missingTextureChannels,
    materialsWithoutAlbedoMap: Array.from(missingAlbedoSet),
    blackOrOverdarkMaterials: Array.from(blackMatSet),
    highGlossReflectanceMaterials: Array.from(highGlossSet),
    brokenTransparencyMaterials: Array.from(brokenAlphaSet),
    overallHealth,
    warnings,
  };
}

/**
 * 标准化坐标、单位尺度、原点偏移与落地状态诊断
 */
export function normalizeAndDiagnoseAsset({
  root,
  anchorPosition,
  targetFootprint,
  worldBounds,
}: {
  root: THREE.Object3D | null;
  anchorPosition: [number, number, number];
  targetFootprint: { width: number; height: number; depth: number };
  worldBounds: BuildingAssetBounds;
}): AssetNormalizationReport {
  if (!root) {
    return createEmptyNormalizationReport(anchorPosition[1]);
  }

  const prevPos = root.position.clone();
  const prevRot = root.rotation.clone();
  const prevScale = root.scale.clone();

  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(root);
  const rawSizeVec = new THREE.Vector3();
  const rawCenterVec = new THREE.Vector3();
  rawBox.getSize(rawSizeVec);
  rawBox.getCenter(rawCenterVec);

  root.position.copy(prevPos);
  root.rotation.copy(prevRot);
  root.scale.copy(prevScale);
  root.updateMatrixWorld(true);

  const safeNum = (v: number) => (Number.isFinite(v) ? Number(v.toFixed(3)) : 0);
  const rawSize = {
    width: safeNum(rawSizeVec.x),
    height: safeNum(rawSizeVec.y),
    depth: safeNum(rawSizeVec.z),
  };

  const anchorY = safeNum(anchorPosition[1]);
  const worldMinY = safeNum(worldBounds.minY);
  const groundingDeltaY = Number((worldMinY - anchorY).toFixed(3));

  const isFloating = groundingDeltaY > 0.06;
  const isSinking = groundingDeltaY < -0.08;

  const widthRatio = Number(
    (worldBounds.width / Math.max(0.1, targetFootprint.width)).toFixed(2),
  );
  const heightRatio = Number(
    (worldBounds.height / Math.max(0.1, targetFootprint.height)).toFixed(2),
  );
  const depthRatio = Number(
    (worldBounds.depth / Math.max(0.1, targetFootprint.depth)).toFixed(2),
  );

  const hasScaleMismatch =
    worldBounds.width > 0 &&
    (Math.max(widthRatio, heightRatio, depthRatio) > 1.45 ||
      Math.min(widthRatio, heightRatio, depthRatio) < 0.55);

  const warnings: string[] = [];
  if (isFloating) {
    warnings.push(`模型底部高于基准地面 ${groundingDeltaY.toFixed(2)}m（疑似悬空）`);
  }
  if (isSinking) {
    warnings.push(`模型底部低于基准地面 ${Math.abs(groundingDeltaY).toFixed(2)}m（轻微沉地或台基深埋）`);
  }
  if (hasScaleMismatch) {
    warnings.push(
      `世界尺寸比例与目标足迹存在偏差（宽×高×深比：${widthRatio} / ${heightRatio} / ${depthRatio}）`,
    );
  }

  return {
    unit: "m",
    rawSize,
    rawBoundsMin: [
      safeNum(rawBox.min.x),
      safeNum(rawBox.min.y),
      safeNum(rawBox.min.z),
    ],
    rawBoundsMax: [
      safeNum(rawBox.max.x),
      safeNum(rawBox.max.y),
      safeNum(rawBox.max.z),
    ],
    rawCenter: [
      safeNum(rawCenterVec.x),
      safeNum(rawCenterVec.y),
      safeNum(rawCenterVec.z),
    ],
    worldSize: {
      width: worldBounds.width,
      height: worldBounds.height,
      depth: worldBounds.depth,
    },
    worldMinY,
    anchorY,
    groundingDeltaY,
    originOffsetXZ: [
      safeNum(rawCenterVec.x - anchorPosition[0]),
      safeNum(rawCenterVec.z - anchorPosition[2]),
    ],
    footprintRatio: {
      widthRatio,
      heightRatio,
      depthRatio,
    },
    isFloating,
    isSinking,
    hasScaleMismatch,
    warnings,
  };
}
