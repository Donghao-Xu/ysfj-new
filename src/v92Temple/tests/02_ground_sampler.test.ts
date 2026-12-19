import assert from "node:assert/strict";
import test from "node:test";
import { loadFrozenBundleFromDisk } from "../data/freezeDataNodeLoader";
import {
  buildHeightfieldChunkFromSampler,
  evaluateFrozenTerrainReferenceY,
  MultiChunkGroundSampler,
} from "../terrain/MultiChunkGroundSampler";

test("Ground Sampler Suite: interior bilinear interpolation, analytical normal, 4 corners, and 4 edges", () => {
  const sampler = new MultiChunkGroundSampler();
  // Tilted planar chunk: y(x, z) = 2 + 0.1 * x + 0.2 * z over [0, 10] x [0, 10]
  const reg = sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "SLOPE-PLANE",
      bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
      cols: 11,
      rows: 11,
      heightFn: (x, z) => 2 + 0.1 * x + 0.2 * z,
    }),
  );
  assert.equal(reg.accepted, true);

  // Interior sample
  const mid = sampler.sampleAt(3.5, 6.25);
  assert.equal(mid.valid, true);
  if (mid.valid) {
    const expectedY = 2 + 0.1 * 3.5 + 0.2 * 6.25;
    assert.ok(Math.abs(mid.elevationY - expectedY) < 1e-5);
    assert.equal(mid.isBoundaryEdge, false);
    const normLen = Math.hypot(...mid.normal);
    assert.ok(Math.abs(normLen - 1) < 1e-6);
    assert.ok(mid.normal[1] > 0.9);
  }

  // 4 corners
  const corners: Array<[number, number]> = [
    [0, 0],
    [10, 0],
    [0, 10],
    [10, 10],
  ];
  for (const [cx, cz] of corners) {
    const res = sampler.sampleAt(cx, cz);
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.isBoundaryEdge, true);
      assert.ok(Math.abs(res.elevationY - (2 + 0.1 * cx + 0.2 * cz)) < 1e-5);
    }
  }

  // 4 edges midpoints
  const edges: Array<[number, number]> = [
    [5, 0],
    [5, 10],
    [0, 5],
    [10, 5],
  ];
  for (const [ex, ez] of edges) {
    const res = sampler.sampleAt(ex, ez);
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.isBoundaryEdge, true);
      assert.ok(Math.abs(res.elevationY - (2 + 0.1 * ex + 0.2 * ez)) < 1e-5);
    }
  }
});

test("Ground Sampler Suite: multi-chunk seam continuity and priority override (PLAT01=28.2m)", () => {
  const bundle = loadFrozenBundleFromDisk(process.cwd());
  const segs = bundle.masterBoundary.terrainModel.segments;
  const plat01 = bundle.masterBoundary.terrainModel.cloudSummitPlatformOverride;
  const refFn = (x: number, z: number) =>
    evaluateFrozenTerrainReferenceY(x, z, segs, plat01);

  const sampler = new MultiChunkGroundSampler();
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "CHUNK-SOUTH",
      bounds: { minX: -100, maxX: 100, minZ: -42, maxZ: 220 },
      cols: 21,
      rows: 27,
      heightFn: refFn,
      priority: 1,
    }),
  );
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "CHUNK-UPPER",
      bounds: { minX: -100, maxX: 100, minZ: -92, maxZ: -42 },
      cols: 21,
      rows: 11,
      heightFn: refFn,
      priority: 1,
    }),
  );
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "CHUNK-SUMMIT-SLOPE",
      bounds: { minX: -60, maxX: 60, minZ: -242, maxZ: -92 },
      cols: 25,
      rows: 31,
      heightFn: refFn,
      priority: 1,
    }),
  );
  sampler.registerChunk(
    buildHeightfieldChunkFromSampler({
      chunkId: "CHUNK-PLAT01-OVERRIDE",
      bounds: {
        minX: plat01.xRange[0],
        maxX: plat01.xRange[1],
        minZ: plat01.zRange[0],
        maxZ: plat01.zRange[1],
      },
      cols: 8,
      rows: 8,
      heightFn: () => plat01.elevationY,
      priority: 10,
    }),
  );

  // Seam at Z=-42, X=10 (both CHUNK-SOUTH and CHUNK-UPPER meet at Y=0.0m)
  const seam1 = sampler.sampleAt(10, -42);
  assert.equal(seam1.valid, true);
  if (seam1.valid) {
    assert.equal(seam1.overlapDetected, true);
    assert.equal(seam1.matchedChunkIds.length, 2);
    assert.ok(seam1.seamDeltaM < 1e-4);
    assert.ok(Math.abs(seam1.elevationY - 0) < 1e-4);
  }

  // Seam at Z=-92, X=0 (CHUNK-UPPER and CHUNK-SUMMIT-SLOPE meet at Y=2.4m)
  const seam2 = sampler.sampleAt(0, -92);
  assert.equal(seam2.valid, true);
  if (seam2.valid) {
    assert.equal(seam2.overlapDetected, true);
    assert.ok(seam2.seamDeltaM < 1e-4);
    assert.ok(Math.abs(seam2.elevationY - 2.4) < 1e-4);
  }

  // Priority override on PLAT01 (0, -218) -> Y = 28.2m
  const summitPlat = sampler.sampleAt(0, -218);
  assert.equal(summitPlat.valid, true);
  if (summitPlat.valid) {
    assert.equal(summitPlat.chunkId, "CHUNK-PLAT01-OVERRIDE");
    assert.ok(Math.abs(summitPlat.elevationY - 28.2) < 1e-4);
  }
});

test("Ground Sampler Suite: strict missing chunk, invalid chunk data, non-walkable, and NaN/OOB rejection (never fake y=0)", () => {
  const emptySampler = new MultiChunkGroundSampler();
  const emptyRes = emptySampler.sampleAt(0, 0);
  assert.equal(emptyRes.valid, false);
  if (!emptyRes.valid) {
    assert.equal(emptyRes.reason, "NO_CHUNKS_REGISTERED");
  }

  // Reject invalid chunk registration
  assert.equal(
    emptySampler.registerChunk({
      chunkId: "BAD-NAN",
      bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
      gridSize: { cols: 2, rows: 2 },
      heights: [0, Number.NaN, 0, 0],
    }).accepted,
    false,
  );
  assert.equal(
    emptySampler.registerChunk({
      chunkId: "BAD-LEN",
      bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
      gridSize: { cols: 3, rows: 3 },
      heights: [0, 1, 2],
    }).accepted,
    false,
  );

  // Register valid chunk and test out-of-bounds, NaN, Infinity, non-walkable, strict overlap rejection
  const strictSampler = new MultiChunkGroundSampler({
    overlapPolicy: "strict-reject-overlap",
  });
  strictSampler.registerChunk({
    chunkId: "A",
    bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
    gridSize: { cols: 2, rows: 2 },
    heights: [5, 5, 5, 5],
  });
  strictSampler.registerChunk({
    chunkId: "B-DISCORDANT",
    bounds: { minX: 5, maxX: 15, minZ: 0, maxZ: 10 },
    gridSize: { cols: 2, rows: 2 },
    heights: [12, 12, 12, 12],
  });
  strictSampler.registerChunk({
    chunkId: "C-NON-WALKABLE",
    bounds: { minX: 50, maxX: 60, minZ: 50, maxZ: 60 },
    gridSize: { cols: 2, rows: 2 },
    heights: [3, 3, 3, 3],
    walkable: false,
  });

  const oob = strictSampler.sampleAt(-1, 5);
  assert.equal(oob.valid, false);
  if (!oob.valid) assert.equal(oob.reason, "MISSING_CHUNK_AT_COORDINATE");

  const nanRes = strictSampler.sampleAt(Number.NaN, 5);
  assert.equal(nanRes.valid, false);
  if (!nanRes.valid) assert.equal(nanRes.reason, "NON_FINITE_COORDINATES");

  const infRes = strictSampler.sampleAt(5, Number.POSITIVE_INFINITY);
  assert.equal(infRes.valid, false);
  if (!infRes.valid) assert.equal(infRes.reason, "NON_FINITE_COORDINATES");

  const nonWalk = strictSampler.sampleAt(55, 55);
  assert.equal(nonWalk.valid, false);
  if (!nonWalk.valid) assert.equal(nonWalk.reason, "NON_WALKABLE_CHUNK");

  const overlapFail = strictSampler.sampleAt(7, 5);
  assert.equal(overlapFail.valid, false);
  if (!overlapFail.valid) assert.equal(overlapFail.reason, "INVALID_CHUNK_DATA");
});
