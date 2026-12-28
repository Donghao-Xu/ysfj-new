import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { V92_ROUTE_ISOLATION_SPEC } from "../config/v92FreezeConfig";

test("Route Isolation Suite: /v92-temple registered cleanly while home / and all legacy routes remain intact", () => {
  const appPath = path.join(process.cwd(), "src", "App.tsx");
  const appSource = fs.readFileSync(appPath, "utf8");

  // New isolated test route exists and uses lazy import of V92TempleTestPage
  assert.match(appSource, /path="\/v92-temple"/);
  assert.match(appSource, /@\/v92Temple\/ui\/V92TempleTestPage/);

  // Official root / mounts promoted latest V9.3 version; legacy homepage archived at /legacy/home
  assert.match(appSource, /<Route path="\/" element=\{<OfficialTemplePage \/>\} \/>/);
  assert.match(appSource, /<Route path="\/legacy" element=\{<LegacyArchivePage \/>\} \/>/);
  assert.match(appSource, /<Route path="\/legacy\/home" element=\{<HomePage \/>\} \/>/);

  // Every legacy route remains intact
  for (const legacyRoute of V92_ROUTE_ISOLATION_SPEC.legacyPreservedRoutes) {
    assert.ok(
      appSource.includes(`path="${legacyRoute}"`),
      `Missing legacy route: ${legacyRoute}`,
    );
  }
});

test("Route Isolation Suite: Phase 3A modules do not import or couple to protected legacy modules", () => {
  const groundSamplerSource = fs.readFileSync(
    path.join(
      process.cwd(),
      "src/v92Temple/terrain/MultiChunkGroundSampler.ts",
    ),
    "utf8",
  );
  const groundSamplerImports = [
    ...groundSamplerSource.matchAll(/from\s+["']([^"']+)["']/g),
  ].map((m) => m[1]);
  for (const spec of groundSamplerImports) {
    assert.equal(spec.includes("spatialGroundDetector"), false);
    assert.equal(spec.includes("v74Temple"), false);
  }

  const testPageSource = fs.readFileSync(
    path.join(process.cwd(), "src/v92Temple/ui/V92TempleTestPage.tsx"),
    "utf8",
  );
  const forbiddenImportTokens = [
    "aiTempleLab",
    "v74Temple",
    "v80Multiplayer",
    "v82Architecture",
    "spatialGroundDetector",
    "server",
    "node:fs",
  ];
  const importMatches = [
    ...testPageSource.matchAll(/from\s+["']([^"']+)["']/g),
  ].map((m) => m[1]);
  assert.ok(importMatches.length > 0, "Expected module imports in test page");

  for (const specifier of importMatches) {
    for (const token of forbiddenImportTokens) {
      assert.equal(
        specifier.includes(token),
        false,
        `Forbidden import found in V92TempleTestPage.tsx: ${specifier}`,
      );
    }
  }
});
