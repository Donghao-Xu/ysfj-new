import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";

import type { ExternalSlotAdaptationReport } from "@/aiTempleLab/aiTempleExternalSlotAdapter";
import type {
  AssetMaterialDiagnostic,
  AssetNormalizationReport,
  AssetVisualSourceMode,
} from "@/aiTempleLab/assets/aiTempleAssetTypes";

export type BuildingSlotAssetStatus =
  | "placeholder"
  | "procedural-fallback"
  | "external-glb"
  | "unloaded"
  | "error";

export type BuildingSlotFitMode = "auto-fit-footprint" | "real-scale";

export type BuildingSlotTransform = {
  positionOffset: [number, number, number];
  rotationYDeg: number;
  scale: number;
  fitMode: BuildingSlotFitMode;
  groundToZero: boolean;
};

export type BuildingAssetBounds = {
  width: number;
  height: number;
  depth: number;
  minY: number;
};

export type BuildingAssetInspection = {
  triangles: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
  textureChannels: string[];
  rawBounds: BuildingAssetBounds;
  hasWalkableStylobateMesh: boolean;
};

export type BuildingSlotStatusSnapshot = {
  slotId: string;
  slotLabel: string;
  status: BuildingSlotAssetStatus;
  isPlaceholderAsset: boolean;
  isFallbackVisual?: boolean;
  visualSourceMode?: AssetVisualSourceMode;
  reusedFromCache?: boolean;
  sourceLabel: string;
  sourceUrl: string | null;
  errorMessage: string | null;
  transform: BuildingSlotTransform;
  inspection: BuildingAssetInspection;
  worldBounds: BuildingAssetBounds;
  materialDiagnostic?: AssetMaterialDiagnostic;
  normalizationReport?: AssetNormalizationReport;
  adaptationReport?: ExternalSlotAdaptationReport;
};

export type BuildingSlotTargetDimensions = {
  width: number;
  height: number;
  depth: number;
};

const TEXTURE_CHANNEL_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
  "bumpMap",
  "displacementMap",
  "lightMap",
] as const;

const SRGB_CHANNELS = new Set<string>(["map", "emissiveMap"]);

export const DEFAULT_BUILDING_SLOT_TRANSFORM: BuildingSlotTransform = {
  positionOffset: [0, 0, 0],
  rotationYDeg: 0,
  scale: 1,
  fitMode: "auto-fit-footprint",
  groundToZero: true,
};

export function createDefaultSlotInspection(): BuildingAssetInspection {
  return {
    triangles: 0,
    meshCount: 0,
    materialCount: 0,
    textureCount: 0,
    textureChannels: [],
    rawBounds: { width: 0, height: 0, depth: 0, minY: 0 },
    hasWalkableStylobateMesh: false,
  };
}

/**
 * 创建支持本地 Draco 几何解压与 KTX2 纹理转码的 GLTFLoader（离线沙盒安全，不依赖外部 CDN）
 */
export function createConfiguredGltfLoader(options?: {
  renderer?: THREE.WebGLRenderer | null;
  dracoDecoderPath?: string;
  ktx2TranscoderPath?: string;
  enableDecoders?: boolean;
}): {
  loader: GLTFLoader;
  dispose: () => void;
} {
  const loader = new GLTFLoader();
  let dracoLoader: DRACOLoader | null = null;
  let ktx2Loader: KTX2Loader | null = null;

  const enableDecoders = options?.enableDecoders ?? typeof window !== "undefined";

  if (enableDecoders) {
    try {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(
        options?.dracoDecoderPath ?? "/libs/draco/gltf/",
      );
      loader.setDRACOLoader(dracoLoader);
    } catch {
      dracoLoader = null;
    }

    if (options?.renderer) {
      try {
        ktx2Loader = new KTX2Loader();
        ktx2Loader.setTranscoderPath(
          options?.ktx2TranscoderPath ?? "/libs/basis/",
        );
        ktx2Loader.detectSupport(options.renderer);
        loader.setKTX2Loader(ktx2Loader);
      } catch {
        ktx2Loader = null;
      }
    }
  }

  return {
    loader,
    dispose: () => {
      dracoLoader?.dispose();
      ktx2Loader?.dispose();
    },
  };
}

/**
 * 校验并从 URL 加载 .glb / .gltf（拦截 404 HTML 回退页与损坏二进制头）
 */
export async function loadBuildingGltfFromUrl({
  loader,
  url,
  signal,
}: {
  loader: GLTFLoader;
  url: string;
  signal?: AbortSignal;
}): Promise<GLTF> {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new Error("模型资源 URL 不能为空。");
  }

  const res = await fetch(trimmed, { signal });
  if (!res.ok) {
    throw new Error(`模型资源请求失败（HTTP ${res.status}）：${trimmed}`);
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("text/html")) {
    throw new Error(`目标地址返回了 HTML 页面而非有效的 GLB/GLTF 模型：${trimmed}`);
  }

  const lower = trimmed.split("?")[0].toLowerCase();
  if (lower.endsWith(".gltf")) {
    const text = await res.text();
    const baseUrl = trimmed.slice(0, trimmed.lastIndexOf("/") + 1);
    return await new Promise<GLTF>((resolve, reject) => {
      loader.parse(text, baseUrl, resolve, reject);
    });
  }

  const bytes = await res.arrayBuffer();
  if (bytes.byteLength < 12) {
    throw new Error(`GLB 文件体积异常（仅 ${bytes.byteLength} 字节）：${trimmed}`);
  }
  const magic = new TextDecoder().decode(bytes.slice(0, 4));
  if (magic !== "glTF") {
    throw new Error(
      `文件缺少合法的 glTF 二进制文件头（读取到 "${magic}"）：${trimmed}`,
    );
  }

  const baseUrl = trimmed.slice(0, trimmed.lastIndexOf("/") + 1);
  return await new Promise<GLTF>((resolve, reject) => {
    loader.parse(bytes, baseUrl, resolve, reject);
  });
}

/**
 * 从本地 ArrayBuffer 解析 .glb / .gltf（带文件头与 JSON 基础校验）
 */
export async function parseBuildingGltfFromBytes({
  loader,
  bytes,
  fileName,
}: {
  loader: GLTFLoader;
  bytes: ArrayBuffer;
  fileName: string;
}): Promise<GLTF> {
  if (bytes.byteLength <= 0) {
    throw new Error(`文件「${fileName}」为空（0 字节）。`);
  }

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".glb")) {
    if (bytes.byteLength < 12) {
      throw new Error(`文件「${fileName}」过小，不是合法的二进制 GLB。`);
    }
    const magic = new TextDecoder().decode(bytes.slice(0, 4));
    if (magic !== "glTF") {
      throw new Error(
        `文件「${fileName}」缺少合法的 glTF 文件头，无法按 GLB 解析。`,
      );
    }
  }

  return await new Promise<GLTF>((resolve, reject) => {
    loader.parse(bytes, "", resolve, (err) => {
      reject(
        err instanceof Error
          ? err
          : new Error(`解析模型「${fileName}」失败，请检查文件是否完整或包含外部未打包贴图。`),
      );
    });
  });
}

/**
 * 统计模型几何规模、材质数量、PBR 纹理贴图通道并配置外置高精建筑 PBR 表现
 * （严格保留外部 GLB 原生材质与贴图，绝不覆盖替换）
 */
export function inspectAndPrepareExternalBuildingAsset(
  root: THREE.Object3D,
  options: {
    castShadow: boolean;
    maxAnisotropy: number;
    preserveOriginalMaterials: boolean;
  },
): BuildingAssetInspection {
  const uniqueMaterials = new Set<THREE.Material>();
  const uniqueTextures = new Set<THREE.Texture>();
  const channelSet = new Set<string>();
  let triangles = 0;
  let meshCount = 0;
  let hasWalkableStylobateMesh = false;

  const box = new THREE.Box3();
  const size = new THREE.Vector3();

  // Compute unscaled local bounding box first
  const prevPos = root.position.clone();
  const prevRot = root.rotation.clone();
  const prevScale = root.scale.clone();
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  box.setFromObject(root);
  box.getSize(size);
  const rawMinY = Number.isFinite(box.min.y) ? box.min.y : 0;

  root.position.copy(prevPos);
  root.rotation.copy(prevRot);
  root.scale.copy(prevScale);
  root.updateMatrixWorld(true);

  const clampedAnisotropy = Math.max(1, Math.min(16, options.maxAnisotropy || 1));

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshCount += 1;

    if (
      mesh.name.includes("shanmen_stylobate") ||
      mesh.name.includes("hall_stylobate") ||
      mesh.name.includes("walkable_floor")
    ) {
      hasWalkableStylobateMesh = true;
    }

    if (mesh.geometry) {
      const geo = mesh.geometry;
      triangles += geo.index
        ? geo.index.count / 3
        : (geo.attributes.position?.count ?? 0) / 3;
    }

    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];

    let hasTransparentSurface = false;
    for (const mat of mats) {
      uniqueMaterials.add(mat);

      if (options.preserveOriginalMaterials) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial || (mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          if (typeof std.envMapIntensity === "number") {
            std.envMapIntensity = Math.max(0.75, Math.min(1.25, std.envMapIntensity || 0.9));
          }
          std.needsUpdate = true;
        }
        if (mat.transparent && mat.alphaTest === 0) {
          hasTransparentSurface = true;
        }
      }

      const matRecord = mat as unknown as Record<string, unknown>;
      for (const ch of TEXTURE_CHANNEL_KEYS) {
        const tex = matRecord[ch];
        if (tex instanceof THREE.Texture) {
          uniqueTextures.add(tex);
          channelSet.add(ch);
          tex.anisotropy = Math.max(tex.anisotropy || 1, clampedAnisotropy);
          if (options.preserveOriginalMaterials) {
            tex.colorSpace = SRGB_CHANNELS.has(ch)
              ? THREE.SRGBColorSpace
              : THREE.NoColorSpace;
          }
        }
      }
    }

    mesh.castShadow = options.castShadow && !hasTransparentSurface;
    mesh.receiveShadow = true;
  });

  return {
    triangles: Math.round(triangles),
    meshCount,
    materialCount: uniqueMaterials.size,
    textureCount: uniqueTextures.size,
    textureChannels: Array.from(channelSet),
    rawBounds: {
      width: Number((Number.isFinite(size.x) ? size.x : 0).toFixed(3)),
      height: Number((Number.isFinite(size.y) ? size.y : 0).toFixed(3)),
      depth: Number((Number.isFinite(size.z) ? size.z : 0).toFixed(3)),
      minY: Number(rawMinY.toFixed(3)),
    },
    hasWalkableStylobateMesh,
  };
}

/**
 * 将加载的建筑资产按插槽锚点、适配模式与微调参数校准定位（不修改原材质与几何数据）
 */
export function applyBuildingSlotTransform({
  wrapperGroup,
  modelRoot,
  anchorPosition,
  anchorRotationYDeg,
  targetDimensions,
  transform,
}: {
  wrapperGroup: THREE.Group;
  modelRoot: THREE.Object3D;
  anchorPosition: [number, number, number];
  anchorRotationYDeg: number;
  targetDimensions: BuildingSlotTargetDimensions;
  transform: BuildingSlotTransform;
}): BuildingAssetBounds {
  // Position & rotate outer slot wrapper around anchor + offset
  wrapperGroup.position.set(
    anchorPosition[0] + transform.positionOffset[0],
    anchorPosition[1] + transform.positionOffset[1],
    anchorPosition[2] + transform.positionOffset[2],
  );
  wrapperGroup.rotation.set(
    0,
    THREE.MathUtils.degToRad(anchorRotationYDeg + transform.rotationYDeg),
    0,
  );
  wrapperGroup.updateMatrixWorld(true);

  // Measure unrotated, unscaled local bounds by temporarily resetting wrapper rotation
  const savedRotY = wrapperGroup.rotation.y;
  wrapperGroup.rotation.y = 0;
  modelRoot.position.set(0, 0, 0);
  modelRoot.rotation.set(0, 0, 0);
  modelRoot.scale.set(1, 1, 1);
  wrapperGroup.updateMatrixWorld(true);

  const localBox = new THREE.Box3().setFromObject(modelRoot);
  const localSize = new THREE.Vector3();
  const localCenter = new THREE.Vector3();
  localBox.getSize(localSize);
  localBox.getCenter(localCenter);

  let effectiveScale = Math.max(0.01, transform.scale);
  if (
    transform.fitMode === "auto-fit-footprint" &&
    localSize.x > 1e-4 &&
    localSize.y > 1e-4 &&
    localSize.z > 1e-4
  ) {
    const scaleX = targetDimensions.width / localSize.x;
    const scaleY = (targetDimensions.height * 1.15) / localSize.y;
    const scaleZ = (targetDimensions.depth * 1.15) / localSize.z;
    const autoScale = Math.min(scaleX, scaleY, scaleZ);
    effectiveScale *= autoScale;
  }

  modelRoot.scale.setScalar(effectiveScale);

  // Center X/Z around wrapper local origin (0, 0) & ground bottom flush to local y=0 before rotating
  if (transform.fitMode === "auto-fit-footprint") {
    modelRoot.position.x = -(localCenter.x - wrapperGroup.position.x) * effectiveScale;
    modelRoot.position.z = -(localCenter.z - wrapperGroup.position.z) * effectiveScale;
  }
  if (transform.groundToZero && Number.isFinite(localBox.min.y)) {
    modelRoot.position.y = -(localBox.min.y - wrapperGroup.position.y) * effectiveScale;
  }

  wrapperGroup.rotation.y = savedRotY;
  wrapperGroup.updateMatrixWorld(true);
  const worldBox = new THREE.Box3().setFromObject(modelRoot);
  const worldSize = new THREE.Vector3();
  worldBox.getSize(worldSize);

  return {
    width: Number((Number.isFinite(worldSize.x) ? worldSize.x : 0).toFixed(3)),
    height: Number((Number.isFinite(worldSize.y) ? worldSize.y : 0).toFixed(3)),
    depth: Number((Number.isFinite(worldSize.z) ? worldSize.z : 0).toFixed(3)),
    minY: Number((Number.isFinite(worldBox.min.y) ? worldBox.min.y : 0).toFixed(3)),
  };
}

/**
 * 彻底释放单个建筑插槽的 GPU 几何、材质与贴图显存（绝不泄露 WebGL 资源，亦不误伤共享材质池）
 */
export function disposeBuildingAssetResources(
  root: THREE.Object3D,
  options: {
    disposeMaterialsAndTextures: boolean;
  },
): {
  disposedGeometries: number;
  disposedMaterials: number;
  disposedTextures: number;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (options.disposeMaterialsAndTextures) {
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const mat of mats) {
        materials.add(mat);
        const rec = mat as unknown as Record<string, unknown>;
        for (const ch of TEXTURE_CHANNEL_KEYS) {
          const tex = rec[ch];
          if (tex instanceof THREE.Texture) {
            textures.add(tex);
          }
        }
      }
    }
  });

  for (const geo of geometries) {
    geo.dispose();
  }
  if (options.disposeMaterialsAndTextures) {
    for (const tex of textures) {
      tex.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
  }

  return {
    disposedGeometries: geometries.size,
    disposedMaterials: options.disposeMaterialsAndTextures ? materials.size : 0,
    disposedTextures: options.disposeMaterialsAndTextures ? textures.size : 0,
  };
}
