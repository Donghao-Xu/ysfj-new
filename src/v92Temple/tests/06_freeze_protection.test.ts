import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runFreezeProtectionCheck } from "../protection/freezeGuard";

test("Freeze Protection Suite: current workspace passes all 154 protected SHA-256 checks with 0 violations", () => {
  const report = runFreezeProtectionCheck(process.cwd());
  assert.equal(report.status, "PASS");
  assert.equal(report.violations.length, 0);
  assert.equal(report.protectedFilesTotal, 154);
  assert.equal(report.verifiedUnchangedCount, 154);
  assert.equal(report.appTsxStatus.legacyRoutesPreserved, true);
  assert.equal(report.appTsxStatus.hasV92TestRoute, true);
});

test("Freeze Protection Suite: detects modified, deleted, and unauthorized added files in isolated temp workspace", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "v92-freeze-test-"));
  try {
    // Copy only files referenced by BASELINE_SHA256 + src/App.tsx into temp root
    const baselineSrc = path.join(
      process.cwd(),
      "docs/v9.2-phase3a/BASELINE_SHA256.json",
    );
    const baselineDest = path.join(
      tmpRoot,
      "docs/v9.2-phase3a/BASELINE_SHA256.json",
    );
    fs.mkdirSync(path.dirname(baselineDest), { recursive: true });
    fs.copyFileSync(baselineSrc, baselineDest);

    const parsed = JSON.parse(fs.readFileSync(baselineSrc, "utf8")) as {
      protectedFiles: Record<string, unknown>;
    };
    for (const relPath of Object.keys(parsed.protectedFiles)) {
      const dest = path.join(tmpRoot, relPath);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(process.cwd(), relPath), dest);
    }
    const appDest = path.join(tmpRoot, "src/App.tsx");
    fs.mkdirSync(path.dirname(appDest), { recursive: true });
    fs.copyFileSync(path.join(process.cwd(), "src/App.tsx"), appDest);

    // Baseline check passes on clean temp copy
    assert.equal(runFreezeProtectionCheck(tmpRoot).status, "PASS");

    // 1. Mutate protected file (server.ts in temp copy)
    fs.appendFileSync(path.join(tmpRoot, "server.ts"), "\n// tamper\n");
    const modReport = runFreezeProtectionCheck(tmpRoot);
    assert.equal(modReport.status, "VIOLATION_DETECTED");
    assert.ok(
      modReport.violations.some(
        (v) => v.kind === "MODIFIED" && v.filePath === "server.ts",
      ),
    );

    // 2. Delete protected file (v74SnowShader.ts in temp copy)
    fs.unlinkSync(path.join(tmpRoot, "src/v74Temple/v74SnowShader.ts"));
    const delReport = runFreezeProtectionCheck(tmpRoot);
    assert.ok(
      delReport.violations.some(
        (v) =>
          v.kind === "DELETED" &&
          v.filePath === "src/v74Temple/v74SnowShader.ts",
      ),
    );

    // 3. Unauthorized new file inside protected directory (src/aiTempleLab/)
    fs.writeFileSync(
      path.join(tmpRoot, "src/aiTempleLab/unauthorized.ts"),
      "export const bad = 1;\n",
    );
    const addReport = runFreezeProtectionCheck(tmpRoot);
    assert.ok(
      addReport.violations.some(
        (v) =>
          v.kind === "UNAUTHORIZED_ADDED" &&
          v.filePath === "src/aiTempleLab/unauthorized.ts",
      ),
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
