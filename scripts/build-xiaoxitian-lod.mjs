import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import * as THREE from "three";

const require = createRequire(import.meta.url);

// Xiaoxitian world->object transform from src/spatial/xiaoxitianSceneConfig.ts
const SCENE_TRANSFORM = {
  quaternion: [
    0.39385747912640967,
    0.007077166503180985,
    0.919127481891798,
    -0.005556247089415545,
  ],
  position: [
    3.8234713368547038,
    6.34602424677694,
    9.090564203201794,
  ],
  scale: 0.9998425676156153,
};

// Central hall vantage point looking slightly up toward north hanging sculptures
const HALL_CENTER_VIEW_POS = new THREE.Vector3(3.12, 1.85, -0.6);

const TIERS = [
  {
    id: "lite",
    label: "流畅版 LoD（移动端 / 核显友好）",
    maxSplats: 680_000,
    maxSh: 1,
    fractionalBits: 12,
    outDir: "public/splats/temple/lod-lite",
    fileName: "xiaoxitian-lod-lite.spz",
    manifestPath: "public/splats/temple/xiaoxitian-lod-lite.chunks.json",
  },
  {
    id: "balanced",
    label: "平衡版 LoD（桌面默认推荐）",
    maxSplats: 1_700_000,
    maxSh: 1,
    fractionalBits: 12,
    outDir: "public/splats/temple/lod-balanced",
    fileName: "xiaoxitian-lod-balanced.spz",
    manifestPath: "public/splats/temple/xiaoxitian-lod-balanced.chunks.json",
  },
];

const MAX_CHUNK_BYTES = 7_500_000;

function computeViewToObjectCols() {
  const objMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...SCENE_TRANSFORM.position),
    new THREE.Quaternion(...SCENE_TRANSFORM.quaternion),
    new THREE.Vector3().setScalar(SCENE_TRANSFORM.scale),
  );
  const camMatrix = new THREE.Matrix4().compose(
    HALL_CENTER_VIEW_POS,
    new THREE.Quaternion(),
    new THREE.Vector3(1, 1, 1),
  );
  const viewToObject = objMatrix.clone().invert().multiply(camMatrix);
  return Array.from(viewToObject.elements);
}

function loadSparkInternalBridge() {
  const sparkPath = path.resolve(
    "node_modules/@sparkjsdev/spark/dist/spark.cjs.js",
  );
  const code = fs.readFileSync(sparkPath, "utf8");
  const start = code.indexOf("var ChunkDecoder = class");
  const jsIdx = code.indexOf("var jsContent =");
  const blobIdx = code.indexOf("var blob = typeof self");
  if (start < 0 || jsIdx < 0 || blobIdx < 0) {
    throw new Error("Unable to locate Spark WASM and worker blocks in spark.cjs.js");
  }

  const wasmExportMod = { exports: {} };
  new Function(
    "require",
    "module",
    "exports",
    code.slice(start, jsIdx) +
      "\nmodule.exports = { spark_rs_bg_default, packedsplats_to_gsplatarray, __wbg_init };",
  )(require, wasmExportMod, wasmExportMod.exports);

  const workerJsMod = { exports: {} };
  new Function(
    "module",
    "exports",
    code.slice(jsIdx, blobIdx) + "\nmodule.exports = { jsContent };",
  )(workerJsMod, workerJsMod.exports);

  const listeners = {};
  let onWorkerMsg = null;
  const fakeSelf = {
    addEventListener: (ev, fn) => {
      (listeners[ev] = listeners[ev] || []).push(fn);
    },
    removeEventListener: (ev, fn) => {
      listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn);
    },
    postMessage: (msg) => {
      if (onWorkerMsg) onWorkerMsg(msg);
    },
  };
  new Function("self", workerJsMod.exports.jsContent)(fakeSelf);

  const callWorker = (name, args) =>
    new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2);
      onWorkerMsg = (msg) => {
        if (msg.id === id) {
          if (msg.error) reject(new Error(msg.error));
          else if (msg.result !== undefined) resolve(msg.result);
        }
      };
      for (const fn of listeners.message || []) {
        fn({ data: { id, name, args } });
      }
    });

  return {
    wasmBytes: wasmExportMod.exports.spark_rs_bg_default,
    packedsplats_to_gsplatarray: wasmExportMod.exports.packedsplats_to_gsplatarray,
    initWasm: wasmExportMod.exports.__wbg_init,
    listeners,
    callWorker,
  };
}

function readXiaoxitianSogBytes() {
  const manifest = JSON.parse(
    fs.readFileSync("public/splats/temple/xiaoxitian.chunks.json", "utf8"),
  );
  const assembled = new Uint8Array(manifest.totalBytes);
  let offset = 0;
  for (const chunk of manifest.chunks) {
    const filePath = path.join("public", chunk.path.replace(/^\//, ""));
    const buf = fs.readFileSync(filePath);
    assembled.set(buf, offset);
    offset += buf.byteLength;
  }
  return assembled;
}

function getTextureMaxSplats(numSplats) {
  const SPLAT_TEX_WIDTH = 4096;
  const SPLAT_TEX_HEIGHT = 4096;
  const maxSplats = Math.max(1, numSplats);
  const width = SPLAT_TEX_WIDTH;
  const maxHeight = Math.ceil(maxSplats / SPLAT_TEX_WIDTH);
  const depth = Math.ceil(maxHeight / SPLAT_TEX_HEIGHT);
  const height = Math.ceil(maxHeight / depth);
  return width * height * depth;
}

function extractSubsetPacked(ls, indices, maxSh) {
  const count = indices.length;
  const allocated = getTextureMaxSplats(count);
  const packedArray = new Uint32Array(allocated * 4);
  const srcPacked = ls.packedArray;
  const srcSh1 = maxSh >= 1 ? ls.extra?.sh1 : null;
  const srcSh2 = maxSh >= 2 ? ls.extra?.sh2 : null;
  const sh1 = srcSh1 ? new Uint32Array(allocated * 2) : undefined;
  const sh2 = srcSh2 ? new Uint32Array(allocated * 4) : undefined;

  for (let i = 0; i < count; i += 1) {
    const idx = indices[i];
    const pSrc = idx * 4;
    const pDst = i * 4;
    packedArray[pDst] = srcPacked[pSrc];
    packedArray[pDst + 1] = srcPacked[pSrc + 1];
    packedArray[pDst + 2] = srcPacked[pSrc + 2];
    packedArray[pDst + 3] = srcPacked[pSrc + 3];

    if (sh1 && srcSh1) {
      const s1 = idx * 2;
      const d1 = i * 2;
      sh1[d1] = srcSh1[s1];
      sh1[d1 + 1] = srcSh1[s1 + 1];
    }
    if (sh2 && srcSh2) {
      const s2 = idx * 4;
      const d2 = i * 4;
      sh2[d2] = srcSh2[s2];
      sh2[d2 + 1] = srcSh2[s2 + 1];
      sh2[d2 + 2] = srcSh2[s2 + 2];
      sh2[d2 + 3] = srcSh2[s2 + 3];
    }
  }

  return {
    numSplats: count,
    packedArray,
    extra: {
      ...(sh1 ? { sh1 } : {}),
      ...(sh2 ? { sh2 } : {}),
    },
    splatEncoding: ls.splatEncoding,
  };
}

function writeChunkedAsset({ bytes, outDir, fileName, manifestPath }) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const existing of fs.readdirSync(outDir)) {
    fs.unlinkSync(path.join(outDir, existing));
  }

  const chunks = [];
  const baseName = fileName.replace(/\.[^.]+$/, "");
  const totalChunks = Math.ceil(bytes.byteLength / MAX_CHUNK_BYTES);
  let offset = 0;

  for (let i = 0; i < totalChunks; i += 1) {
    const end = Math.min(bytes.byteLength, offset + MAX_CHUNK_BYTES);
    const slice = bytes.subarray(offset, end);
    const chunkName = `${baseName}.${String(i).padStart(2, "0")}.bin`;
    const diskPath = path.join(outDir, chunkName);
    fs.writeFileSync(diskPath, slice);
    const publicUrlPath = "/" + path.relative("public", diskPath).replace(/\\/g, "/");
    chunks.push({
      path: publicUrlPath,
      bytes: slice.byteLength,
    });
    offset = end;
  }

  const manifest = {
    fileName,
    totalBytes: bytes.byteLength,
    chunkSizeLimit: MAX_CHUNK_BYTES,
    chunks,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return manifest;
}

async function main() {
  const t0 = performance.now();
  const bridge = loadSparkInternalBridge();
  const wasmMod = await WebAssembly.compile(bridge.wasmBytes);
  await bridge.initWasm({ module_or_path: wasmMod });
  for (const fn of bridge.listeners.message || []) {
    fn({ data: { name: "init-wasm", module: wasmMod } });
  }
  await new Promise((r) => setTimeout(r, 150));

  console.log("[1/4] Reading lossless Xiaoxitian .sog chunks...");
  const sogBytes = readXiaoxitianSogBytes();
  console.log(`      Read ${(sogBytes.byteLength / (1024 * 1024)).toFixed(2)} MB`);

  console.log("[2/4] Building Spark tiny_lod hierarchy (offline pre-process)...");
  const withLod = await bridge.callWorker("loadPackedSplats", {
    fileBytes: sogBytes,
    fileType: "pcsogszip",
    pathName: "xiaoxitian.sog",
    lod: true,
    nonLod: false,
  });
  const ls = withLod.lodSplats;
  console.log(`      LoD tree ready: ${ls.numSplats.toLocaleString()} total tree nodes`);

  const { lodId } = await bridge.callWorker("initLodTree", {
    numSplats: ls.numSplats,
    lodTree: ls.extra.lodTree.slice(),
  });
  const viewToObjectCols = computeViewToObjectCols();

  console.log("[3/4] Extracting merged-LoD frontier cuts and encoding .spz tiers...");
  for (const tier of TIERS) {
    const trav = await bridge.callWorker("traverseLodTrees", {
      maxSplats: tier.maxSplats,
      pixelScaleLimit: 0,
      lastPixelLimit: 0,
      traverseMode: "static",
      instances: {
        hall: {
          instanceId: "hall",
          lodId,
          viewToObjectCols,
          lodScale: 1.0,
          behindFoveate: 1.0,
          coneFov0: 0,
          coneFov: 0,
          coneFoveate: 1.0,
        },
      },
    });

    const indices = trav.keyIndices.hall.indices;
    const subset = extractSubsetPacked(ls, indices, tier.maxSh);
    const gsplats = bridge.packedsplats_to_gsplatarray(
      subset.numSplats,
      subset.packedArray,
      subset.extra,
      subset.splatEncoding,
    );
    const spzBytes = gsplats.encode_to_spz(tier.maxSh, tier.fractionalBits, undefined);

    const decodedCheck = await bridge.callWorker("loadPackedSplats", {
      fileBytes: spzBytes.slice(),
      fileType: "spz",
      pathName: tier.fileName,
      lod: false,
      nonLod: true,
    });

    const manifest = writeChunkedAsset({
      bytes: spzBytes,
      outDir: tier.outDir,
      fileName: tier.fileName,
      manifestPath: tier.manifestPath,
    });

    console.log(
      `      Tier [${tier.id}] -> ${decodedCheck.numSplats.toLocaleString()} splats | ${(
        spzBytes.byteLength /
        (1024 * 1024)
      ).toFixed(2)} MB (${manifest.chunks.length} chunks) | pixelLimit=${trav.pixelLimit.toFixed(5)}`,
    );
  }

  await bridge.callWorker("disposeLodTree", { lodId });
  console.log(`[4/4] Done in ${((performance.now() - t0) / 1000).toFixed(1)}s.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
