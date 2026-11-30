import { getSplatFileType, SplatMesh } from "@sparkjsdev/spark";
import * as THREE from "three";
import type { SpatialQualityTier } from "@/spatial/spatialPerformance";
import type {
  SpatialAssetFormat,
  SpatialSceneSpec,
} from "@/spatial/spatialSceneConfig";

export type WebGLCapabilityReport = {
  webgl2Supported: boolean;
  webgpuSupported: boolean;
  isSoftwareGl: boolean;
  rendererLabel: string;
};

export type LoadedSplatSceneResult = {
  mesh: SplatMesh;
  splatCount: number;
  boundingBox: THREE.Box3;
  loadTimeMs: number;
  resolvedTier: SpatialQualityTier;
  assetSizeLabel: string;
  assetFormat: SpatialAssetFormat;
  lodNote: string;
};

type ChunkManifest = {
  fileName?: string;
  totalBytes: number;
  chunks: Array<{
    path: string;
    bytes: number;
  }>;
};

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function probeSpatialWebCapabilities(): WebGLCapabilityReport {
  if (typeof document === "undefined") {
    return {
      webgl2Supported: false,
      webgpuSupported: false,
      isSoftwareGl: true,
      rendererLabel: "Server / SSR",
    };
  }

  const webgpuSupported =
    typeof navigator !== "undefined" && "gpu" in navigator;

  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) {
      return {
        webgl2Supported: false,
        webgpuSupported,
        isSoftwareGl: true,
        rendererLabel: "WebGL2 不可用",
      };
    }

    const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
    const rawRenderer = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || "")
      : String(gl.getParameter(gl.RENDERER) || "");
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render|WARP/i.test(
        rawRenderer,
      );
    gl.getExtension("WEBGL_lose_context")?.loseContext();

    return {
      webgl2Supported: true,
      webgpuSupported,
      isSoftwareGl,
      rendererLabel: rawRenderer || "WebGL2 GPU",
    };
  } catch {
    return {
      webgl2Supported: false,
      webgpuSupported,
      isSoftwareGl: true,
      rendererLabel: "WebGL2 初始化异常",
    };
  }
}

async function fetchChunkedManifestAsset({
  manifestUrl,
  signal,
  onProgress,
}: {
  manifestUrl: string;
  signal?: AbortSignal;
  onProgress?: (pct: number | null, label: string) => void;
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const manifestRes = await fetch(manifestUrl, { signal });
  if (!manifestRes.ok) {
    throw new Error(
      `分片清单请求失败 (${manifestRes.status}): ${manifestUrl}`,
    );
  }
  const manifest = (await manifestRes.json()) as ChunkManifest;
  if (
    !manifest ||
    !Array.isArray(manifest.chunks) ||
    manifest.chunks.length === 0 ||
    !(manifest.totalBytes > 0)
  ) {
    throw new Error("分片清单格式无效或缺少有效分片条目。");
  }

  const assembled = new Uint8Array(manifest.totalBytes);
  const chunkOffsets: number[] = [];
  let runningOffset = 0;
  for (const chunk of manifest.chunks) {
    chunkOffsets.push(runningOffset);
    runningOffset += chunk.bytes;
  }
  if (runningOffset !== manifest.totalBytes) {
    throw new Error("分片清单总字节数校验不一致。");
  }

  let loadedBytes = 0;
  let nextIdx = 0;
  const concurrency = 2;

  const worker = async () => {
    while (true) {
      if (signal?.aborted) {
        throw new Error("已取消当前场景加载");
      }
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= manifest.chunks.length) break;

      const entry = manifest.chunks[idx];
      const res = await fetch(entry.path, { signal });
      if (!res.ok) {
        throw new Error(
          `分片 ${idx + 1}/${manifest.chunks.length} 读取失败 (HTTP ${res.status}): ${entry.path}`,
        );
      }

      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength !== entry.bytes) {
        throw new Error(
          `分片 ${idx + 1} 大小异常：期望 ${entry.bytes} 字节，实收 ${buf.byteLength} 字节。`,
        );
      }

      assembled.set(buf, chunkOffsets[idx]);
      loadedBytes += buf.byteLength;
      const pct = Math.min(
        97,
        Math.round((loadedBytes / manifest.totalBytes) * 100),
      );
      onProgress?.(
        pct,
        `正在读取真实 3DGS 分片数据 (${formatMb(loadedBytes)} / ${formatMb(manifest.totalBytes)} · ${pct}%)…`,
      );
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, manifest.chunks.length) }, () =>
      worker(),
    ),
  );

  return {
    bytes: assembled,
    fileName: manifest.fileName || "scene.sog",
  };
}

async function fetchRemoteBytesWithProgress({
  url,
  signal,
  onProgress,
}: {
  url: string;
  signal?: AbortSignal;
  onProgress?: (pct: number | null, label: string) => void;
}): Promise<Uint8Array> {
  const res = await fetch(url, { signal, mode: "cors" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${res.statusText || "Fetch failed"})`);
  }

  const contentLength = Number(res.headers.get("content-length") || "0");
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (signal?.aborted) {
      await reader.cancel();
      throw new Error("已取消当前场景加载");
    }
    if (value && value.byteLength > 0) {
      chunks.push(value);
      received += value.byteLength;
      if (contentLength > 0) {
        const pct = Math.min(97, Math.round((received / contentLength) * 100));
        onProgress?.(
          pct,
          `正在从备用源下载 3DGS (${formatMb(received)} / ${formatMb(contentLength)} · ${pct}%)…`,
        );
      } else {
        onProgress?.(null, `正在从备用源下载 3DGS (${formatMb(received)})…`);
      }
    }
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * 统一 3DGS 资源加载器（基于 @sparkjsdev/spark SplatMesh）：
 * - 支持本地导入字节、分片静态托管 (.chunks.json + <=8MB .bin 分片) 与远程 CORS URL 备用源
 * - 自动校验文件魔数与有效字节数，解析失败时真实报错，绝不以静态图片伪装成功
 */
export async function loadSpatialSplatAsset({
  sceneSpec,
  assetTier = "high",
  customFileBytes,
  customFileName,
  onProgress,
  signal,
}: {
  sceneSpec: SpatialSceneSpec;
  assetTier?: SpatialQualityTier;
  customFileBytes?: Uint8Array | null;
  customFileName?: string;
  onProgress?: (pct: number | null, label: string) => void;
  signal?: AbortSignal;
}): Promise<LoadedSplatSceneResult> {
  const startedAt = performance.now();
  const tierSpec = !customFileBytes ? sceneSpec.asset.lodTiers?.[assetTier] : undefined;
  const activeUrl = tierSpec?.url ?? sceneSpec.asset.url;
  const activeManifestUrl = tierSpec
    ? tierSpec.chunkedManifestUrl
    : sceneSpec.asset.chunkedManifestUrl;
  const activeFallbackUrls = tierSpec?.fallbackUrls ?? sceneSpec.asset.fallbackUrls;
  const activeSizeLabel = tierSpec?.approxSizeLabel ?? sceneSpec.asset.approxSizeLabel;
  const activeFormat = tierSpec?.format ?? sceneSpec.asset.format;
  const activeMaxSh = tierSpec?.maxSh ?? sceneSpec.asset.maxSh;
  const activeLodNote =
    tierSpec?.lodNote ??
    (customFileBytes
      ? `本地导入资产（${activeSizeLabel}）`
      : `静态原始资产加载（${activeSizeLabel}）`);

  onProgress?.(
    0,
    tierSpec
      ? `正在加载${tierSpec.label}（${activeSizeLabel}）…`
      : `正在准备加载 3DGS 场景（${activeSizeLabel}）…`,
  );

  let resolvedBytes: Uint8Array | null = null;
  let resolvedFileName = customFileName || "scene.spz";
  let directUrl: string | null = null;

  if (customFileBytes) {
    if (customFileBytes.byteLength === 0) {
      throw new Error("导入的文件为空（0 字节），无法解析 3DGS 数据。");
    }
    const detected = getSplatFileType(customFileBytes);
    if (!detected && !customFileName?.match(/\.(sog|spz|ply|splat|ksplat)$/i)) {
      throw new Error(
        `无法识别文件格式「${customFileName || "未知文件"}」，请确认是否为真实 .sog / .spz / .ply / .splat / .ksplat 资产。`,
      );
    }
    resolvedBytes = customFileBytes.slice();
    resolvedFileName = customFileName || "custom.sog";
    onProgress?.(
      85,
      `正在解析本地 3DGS 文件「${resolvedFileName}」(${formatMb(resolvedBytes.byteLength)})…`,
    );
  } else if (activeManifestUrl) {
    const errors: string[] = [];

    try {
      const chunked = await fetchChunkedManifestAsset({
        manifestUrl: activeManifestUrl,
        signal,
        onProgress,
      });
      resolvedBytes = chunked.bytes;
      resolvedFileName = chunked.fileName;
    } catch (err) {
      if (signal?.aborted) {
        throw new Error("已取消当前场景加载");
      }
      errors.push(
        `同源分片通道失败：${err instanceof Error ? err.message : String(err)}`,
      );

      const fallbackCandidates = [
        ...(activeFallbackUrls ?? []),
        ...(activeUrl &&
        !activeFallbackUrls?.includes(activeUrl) &&
        !activeUrl.endsWith(".chunks.json")
          ? [activeUrl]
          : []),
      ];

      for (const fallbackUrl of fallbackCandidates) {
        if (signal?.aborted) {
          throw new Error("已取消当前场景加载");
        }
        try {
          onProgress?.(2, "同源分片不可用，正在切换至备用通道下载…");
          resolvedBytes = await fetchRemoteBytesWithProgress({
            url: fallbackUrl,
            signal,
            onProgress,
          });
          resolvedFileName =
            fallbackUrl.split("?")[0].split("/").pop() || "xiaoxitian.sog";
          break;
        } catch (fbErr) {
          if (signal?.aborted) {
            throw new Error("已取消当前场景加载");
          }
          errors.push(
            `备用源 ${fallbackUrl} 失败：${fbErr instanceof Error ? fbErr.message : String(fbErr)}`,
          );
        }
      }

      if (!resolvedBytes) {
        throw new Error(
          `真实 3DGS 资产获取失败（${errors.join("；")}）。可通过「导入本地资产」直接载入 .sog / .spz / .ply 文件。`,
        );
      }
    }
  } else {
    directUrl = activeUrl;
  }

  if (resolvedBytes) {
    onProgress?.(
      98,
      `正在通过 Spark 引擎解压并构建高斯纹理（${formatMb(resolvedBytes.byteLength)}）…`,
    );
  }

  const mesh = new SplatMesh({
    ...(resolvedBytes
      ? {
          fileBytes: resolvedBytes,
          fileName: resolvedFileName,
        }
      : {
          url: directUrl || activeUrl,
        }),
    ...(sceneSpec.asset.lodMode !== undefined
      ? { lod: sceneSpec.asset.lodMode }
      : {}),
    ...(sceneSpec.asset.lodAbove !== undefined
      ? { lodAbove: sceneSpec.asset.lodAbove }
      : {}),
    onProgress: (ev) => {
      if (signal?.aborted || resolvedBytes) return;
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        onProgress?.(pct, `正在下载 3DGS 数据 (${pct}%)…`);
      } else {
        onProgress?.(null, "正在读取与解压高斯点云数据…");
      }
    },
  });

  if (typeof activeMaxSh === "number") {
    mesh.maxSh = activeMaxSh;
  }

  mesh.quaternion.set(
    sceneSpec.transform.quaternion[0],
    sceneSpec.transform.quaternion[1],
    sceneSpec.transform.quaternion[2],
    sceneSpec.transform.quaternion[3],
  );
  mesh.position.set(
    sceneSpec.transform.position[0],
    sceneSpec.transform.position[1],
    sceneSpec.transform.position[2],
  );
  mesh.scale.setScalar(sceneSpec.transform.scale);

  try {
    await mesh.initialized;
  } catch (err) {
    mesh.dispose();
    throw err instanceof Error
      ? err
      : new Error("3DGS 场景解析失败，请确认文件格式或网络连接。");
  }

  if (signal?.aborted) {
    mesh.dispose();
    throw new Error("已取消当前场景加载");
  }

  let splatCount = 0;
  try {
    splatCount =
      mesh.packedSplats?.lodSplats?.getNumSplats() ??
      mesh.packedSplats?.numSplats ??
      mesh.splats?.getNumSplats() ??
      0;
  } catch {
    splatCount = 0;
  }

  let boundingBox = new THREE.Box3();
  if (splatCount > 0 && splatCount <= 500_000) {
    try {
      boundingBox = mesh.getBoundingBox(true);
    } catch {
      boundingBox = new THREE.Box3();
    }
  }

  return {
    mesh,
    splatCount,
    boundingBox,
    loadTimeMs: Math.round(performance.now() - startedAt),
    resolvedTier: tierSpec ? tierSpec.tier : "high",
    assetSizeLabel: activeSizeLabel,
    assetFormat: activeFormat,
    lodNote: activeLodNote,
  };
}
