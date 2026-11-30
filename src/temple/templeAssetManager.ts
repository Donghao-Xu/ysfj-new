import {
  DEFAULT_TEMPLE_FUTURE_ANCHORS,
  detectSplatFormatFromName,
  type SpatialSceneSpec,
} from "@/spatial/spatialSceneConfig";
import { createTempleZoneCollisionConfig } from "@/temple/templeCollisionPresets";
import { buildAlignedSplatTransform } from "@/temple/templeCoordinates";
import {
  TEMPLE_V4_MANIFEST,
  type TempleZoneMetadata,
} from "@/temple/templeManifest";

export type TempleValidationItem = {
  id: string;
  label: string;
  status: "passed" | "warning" | "missing";
  detail: string;
};

export type TempleZoneRuntimeAsset = {
  zoneId: string;
  hostedAvailable: boolean;
  customFileBytes: Uint8Array | null;
  customFileName: string;
  customUrl: string | null;
  fileSizeBytes: number | null;
  measuredSplatCount: number | null;
  loadTimeMs: number | null;
  validationItems: TempleValidationItem[];
};

const VALID_3DGS_FORMATS = new Set(["spz", "ply", "splat", "ksplat", "sog"]);

/**
 * 探测本地 /public/splats/temple/*.spz 是否已部署真实寺院资产（仅 HEAD 请求，绝不伪造成功）
 * 注：Vite SPA 回退会在文件不存在时返回 text/html (index.html)，因此必须校验 Content-Type 非 HTML。
 */
export async function probeHostedTempleZoneAsset(
  zone: TempleZoneMetadata,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const res = await fetch(zone.expectedLocalPath, {
      method: "HEAD",
      signal,
    });
    if (!res.ok) return false;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateTempleZoneReadiness({
  zone,
  hostedAvailable,
  customFileBytes,
  customFileName,
  customUrl,
  measuredSplatCount,
}: {
  zone: TempleZoneMetadata;
  hostedAvailable: boolean;
  customFileBytes?: Uint8Array | null;
  customFileName?: string;
  customUrl?: string | null;
  measuredSplatCount?: number | null;
}): TempleValidationItem[] {
  const hasRealInput = Boolean(
    hostedAvailable || (customFileBytes && customFileBytes.byteLength > 0) || customUrl,
  );
  const activeName = customFileName || customUrl || zone.expectedLocalPath;
  const format = detectSplatFormatFromName(activeName);
  const formatOk = VALID_3DGS_FORMATS.has(format);
  const sizeBytes = customFileBytes?.byteLength ?? null;
  const sizeMb = sizeBytes ? sizeBytes / (1024 * 1024) : null;

  const items: TempleValidationItem[] = [
    {
      id: "format",
      label: "3DGS 资产格式校验",
      status: !hasRealInput ? "missing" : formatOk ? "passed" : "warning",
      detail: !hasRealInput
        ? `等待导入真实 ${zone.recommendedFormat.toUpperCase()} / PLY / SOG 扫描资产（禁止以图片或全景图替代）`
        : formatOk
          ? `已识别合法 3DGS 格式：.${format.toUpperCase()}`
          : `扩展名 .${format} 未识别为标准 3DGS（建议使用 .spz / .sog / .ply）`,
    },
    {
      id: "source-authenticity",
      label: "真实扫描源存在性",
      status: hasRealInput ? "passed" : "missing",
      detail: hostedAvailable
        ? `已检测到本地托管资产：${zone.expectedLocalPath}`
        : customFileBytes
          ? `已本地导入实测 3DGS 文件：${customFileName}（${(sizeMb ?? 0).toFixed(1)} MB）`
          : customUrl
            ? `已接入远程 3DGS 地址：${customUrl}`
            : `项目仓库中尚未存在 ${zone.expectedLocalPath}（当前仅预备接口与模板，不冒充已完成真实寺院扫描）`,
    },
    {
      id: "mobile-budget",
      label: "移动端体积与点云预算",
      status:
        sizeMb === null && measuredSplatCount === null
          ? "warning"
          : (sizeMb !== null && sizeMb > zone.mobileBudget.maxFileSizeMb) ||
              (typeof measuredSplatCount === "number" &&
                measuredSplatCount > zone.mobileBudget.targetMaxSplats)
            ? "warning"
            : "passed",
      detail:
        sizeMb !== null
          ? `当前体积 ${sizeMb.toFixed(1)} MB / 预算上限 ${zone.mobileBudget.maxFileSizeMb} MB` +
            (measuredSplatCount
              ? ` · 点云 ${measuredSplatCount.toLocaleString()} / 推荐上限 ${zone.mobileBudget.targetMaxSplats.toLocaleString()}`
              : "")
          : `建议单区压缩至 ≤ ${zone.mobileBudget.maxFileSizeMb} MB 且 ≤ ${zone.mobileBudget.targetMaxSplats.toLocaleString()} splats（推荐使用 SPZ 或 SOG 压缩）`,
    },
    {
      id: "collision-alignment",
      label: "建筑尺度碰撞代理匹配",
      status: hasRealInput ? "warning" : "passed",
      detail: hasRealInput
        ? "已挂载对应寺院区域碰撞模板（山门/石路/柱网/台阶）；请开启「碰撞调试模式」逐根核对与真实点云的位置贴合"
        : "已按传统中式寺院尺度预配墙体/柱列/石阶碰撞代理与可行走区域模板，等待真实资产导入后校准",
    },
  ];

  return items;
}

/**
 * 将 TempleZoneMetadata + 碰撞配置 + 对齐坐标系组装为 SpatialSceneSpec，
 * 直接复用已验证的 SpatialSceneRenderer + SpatialCollisionSystem 管线。
 */
export function buildTempleSpatialSceneSpec({
  zone,
  customUrl,
  customFileName,
  sizeBytes,
  yawCorrectionDeg = 0,
  scaleCorrection = 1,
}: {
  zone: TempleZoneMetadata;
  customUrl?: string | null;
  customFileName?: string;
  sizeBytes?: number | null;
  yawCorrectionDeg?: number;
  scaleCorrection?: number;
}): SpatialSceneSpec {
  const transform = buildAlignedSplatTransform(
    zone,
    yawCorrectionDeg,
    scaleCorrection,
  );
  const collisionConfig = createTempleZoneCollisionConfig(zone.zoneType);
  const effectiveUrl = customUrl || customFileName || zone.expectedLocalPath;
  const format = detectSplatFormatFromName(effectiveUrl);
  const sizeLabel =
    typeof sizeBytes === "number" && sizeBytes > 0
      ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : `目标 ≤ ${zone.mobileBudget.maxFileSizeMb} MB`;

  const allPathNodes = TEMPLE_V4_MANIFEST.zones
    .filter((z) => z.phase === zone.phase || z.id === zone.id)
    .map((z) => ({
      id: z.id,
      label: z.name.replace(/^\d+\.\s*/, ""),
      role:
        z.orderIndex === 1
          ? ("entrance" as const)
          : z.orderIndex === 6
            ? ("focal" as const)
            : ("waypoint" as const),
      position: z.defaultSpawnPose.position,
      yawDeg: z.defaultSpawnPose.yawDeg,
      pitchDeg: z.defaultSpawnPose.pitchDeg,
      connectedIds: z.connectedZoneIds,
    }));

  return {
    id: `temple-v4-${zone.id}`,
    title: `${zone.name}（真实寺院 V4.0 原型）`,
    subtitle: `${TEMPLE_V4_MANIFEST.templeName} · ${zone.architecturalScaleNote}`,
    traditionScope: "buddhist",
    asset: {
      url: effectiveUrl,
      format: format === "unknown" ? zone.recommendedFormat : format,
      approxSizeLabel: sizeLabel,
      isLocalAsset: Boolean(customFileName || !customUrl),
      isTempleScan: true,
      sourceOrigin: customFileName
        ? `本地导入真实寺院 3DGS：${customFileName}`
        : customUrl
          ? `远程真实寺院 3DGS：${customUrl}`
          : zone.expectedLocalPath,
      license: zone.license,
      attributionNote:
        "V4.0 真实寺院空间原型槽位：仅接收真实拍摄重建之 3DGS 资产（.spz/.sog/.ply），禁止以静态图/全景图或游戏简模替代。",
    },
    transform: {
      quaternion: transform.quaternion,
      position: transform.worldPosition,
      scale: transform.scale,
    },
    navigation: {
      initialPose: zone.defaultSpawnPose,
      defaultSpeed: 1.25,
      minSpeed: 0.4,
      maxSpeed: 3.0,
      walkableBounds: collisionConfig.walkableArea.outerBounds,
      restrictedZones: [],
      pathNodes: allPathNodes,
      entranceNodeId: "zone-01-outer-approach",
      exitNodeId: "zone-06-daxiong-forecourt",
      collisionImplementation: "capsule-swept-proxy-collision",
      collisionConfig,
    },
    interactiveAnchors: DEFAULT_TEMPLE_FUTURE_ANCHORS,
  };
}
