import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  createConfiguredGltfLoader,
  disposeBuildingAssetResources,
  loadBuildingGltfFromUrl,
  parseBuildingGltfFromBytes,
} from "@/aiTempleLab/aiTempleBuildingSlotManager";
import type { AssetLoaderCacheStats } from "@/aiTempleLab/assets/aiTempleAssetTypes";

export type LoadedAssetTemplateResult = {
  root: THREE.Group;
  reusedFromCache: boolean;
  errorMessage: string | null;
};

export type LoadWithFallbackResult = {
  root: THREE.Object3D;
  usedFallback: boolean;
  reusedFromCache: boolean;
  errorMessage: string | null;
  customDisposer?: (() => void) | null;
};

/**
 * 统一寺院 3D 资产加载器与缓存管理器（基于 Three.js GLTFLoader + Draco + KTX2）：
 * - 单实例统一 URL 去重请求（避免 stone-lantern 等复用资产重复发起网络请求）
 * - 克隆独立实例树用于场景装配，同时保留模板缓存与一键资源释放
 * - 支持失败自动触发程序化回退，绝不导致页面卡死或黑屏
 */
export class AiTempleAssetLoader {
  private readonly configured: {
    loader: GLTFLoader;
    dispose: () => void;
  };
  private readonly templateCache = new Map<string, THREE.Group>();
  private readonly inFlightRequests = new Map<string, Promise<THREE.Group>>();
  private totalLoadRequests = 0;
  private cacheHits = 0;
  private dedupedInFlightHits = 0;
  private fallbackActivations = 0;

  constructor(options?: {
    renderer?: THREE.WebGLRenderer | null;
    enableDecoders?: boolean;
  }) {
    this.configured = createConfiguredGltfLoader({
      renderer: options?.renderer,
      enableDecoders: options?.enableDecoders,
    });
  }

  get gltfLoader(): GLTFLoader {
    return this.configured.loader;
  }

  getCacheStats(): AssetLoaderCacheStats {
    return {
      cachedUrlCount: this.templateCache.size,
      inFlightCount: this.inFlightRequests.size,
      totalLoadRequests: this.totalLoadRequests,
      cacheHits: this.cacheHits,
      dedupedInFlightHits: this.dedupedInFlightHits,
      fallbackActivations: this.fallbackActivations,
    };
  }

  hasCachedUrl(url: string): boolean {
    return this.templateCache.has(url.trim());
  }

  async loadGltfInstance(
    url: string,
    options?: {
      signal?: AbortSignal;
      bypassCache?: boolean;
    },
  ): Promise<LoadedAssetTemplateResult> {
    const cleanUrl = url.trim();
    if (!cleanUrl) {
      throw new Error("资产 URL 不能为空。");
    }

    this.totalLoadRequests += 1;

    if (!options?.bypassCache) {
      const cached = this.templateCache.get(cleanUrl);
      if (cached) {
        this.cacheHits += 1;
        return {
          root: cached.clone(true),
          reusedFromCache: true,
          errorMessage: null,
        };
      }

      const existingFlight = this.inFlightRequests.get(cleanUrl);
      if (existingFlight) {
        this.dedupedInFlightHits += 1;
        const tpl = await existingFlight;
        return {
          root: tpl.clone(true),
          reusedFromCache: true,
          errorMessage: null,
        };
      }
    }

    const requestPromise = loadBuildingGltfFromUrl({
      loader: this.configured.loader,
      url: cleanUrl,
      signal: options?.signal,
    }).then((gltf) => {
      if (!options?.bypassCache) {
        this.templateCache.set(cleanUrl, gltf.scene);
      }
      return gltf.scene;
    });

    if (!options?.bypassCache) {
      this.inFlightRequests.set(cleanUrl, requestPromise);
    }

    try {
      const tpl = await requestPromise;
      return {
        root: options?.bypassCache ? tpl : tpl.clone(true),
        reusedFromCache: false,
        errorMessage: null,
      };
    } finally {
      this.inFlightRequests.delete(cleanUrl);
    }
  }

  async parseGltfBytes(
    bytes: ArrayBuffer,
    fileName: string,
  ): Promise<THREE.Group> {
    const gltf = await parseBuildingGltfFromBytes({
      loader: this.configured.loader,
      bytes,
      fileName,
    });
    return gltf.scene;
  }

  async loadWithFallback({
    url,
    buildFallback,
    signal,
    bypassCache,
  }: {
    url: string;
    buildFallback: () => { root: THREE.Object3D; dispose?: () => void };
    signal?: AbortSignal;
    bypassCache?: boolean;
  }): Promise<LoadWithFallbackResult> {
    try {
      const loaded = await this.loadGltfInstance(url, { signal, bypassCache });
      return {
        root: loaded.root,
        usedFallback: false,
        reusedFromCache: loaded.reusedFromCache,
        errorMessage: null,
      };
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      this.fallbackActivations += 1;
      const msg = err instanceof Error ? err.message : `加载资产失败：${url}`;
      const fallback = buildFallback();
      return {
        root: fallback.root,
        usedFallback: true,
        reusedFromCache: false,
        errorMessage: msg,
        customDisposer: fallback.dispose ?? null,
      };
    }
  }

  dispose(): void {
    for (const cached of this.templateCache.values()) {
      disposeBuildingAssetResources(cached, {
        disposeMaterialsAndTextures: true,
      });
    }
    this.templateCache.clear();
    this.inFlightRequests.clear();
    this.configured.dispose();
  }
}
