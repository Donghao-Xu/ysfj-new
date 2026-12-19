import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { V92_ROUTE_ISOLATION_SPEC } from "../config/v92FreezeConfig";

export interface BaselineManifestData {
  schemaVersion: string;
  generatedAt: string;
  gitAvailable: boolean;
  totalProtectedFiles: number;
  groupFileCounts: Record<string, number>;
  minimalIncrementalObservedFiles: Record<
    string,
    {
      sha256PrePhase3A: string;
      bytesPrePhase3A: number;
      policy: string;
    }
  >;
  protectedFiles: Record<
    string,
    {
      group: string;
      sha256: string;
      bytes: number;
    }
  >;
}

export interface FreezeViolation {
  kind: "MODIFIED" | "DELETED" | "UNAUTHORIZED_ADDED" | "ROUTE_REGRESSION";
  filePath: string;
  group?: string;
  expectedSha256?: string;
  actualSha256?: string;
  detail: string;
}

export interface FreezeGuardReport {
  checkedAt: string;
  workspaceRoot: string;
  baselinePath: string;
  gitRepositoryAvailable: boolean;
  protectedFilesTotal: number;
  verifiedUnchangedCount: number;
  status: "PASS" | "VIOLATION_DETECTED";
  violations: FreezeViolation[];
  appTsxStatus: {
    exists: boolean;
    prePhase3ASha256: string;
    currentSha256: string;
    changed: boolean;
    legacyRoutesPreserved: boolean;
    missingLegacyRoutes: string[];
    hasV92TestRoute: boolean;
  };
}

const PROTECTED_DIRECTORIES_STRICT = [
  "src/aiTempleLab",
  "src/v74Temple",
  "src/v80Audio",
  "src/v80CloudRetreat",
  "src/v80Entrance",
  "src/v80Environment",
  "src/v80Meditation",
  "src/v80Multiplayer",
  "src/v80Offerings",
  "src/v80Statues",
  "src/v80Sutra",
  "src/v80Wishes",
  "src/v82Architecture",
  "src/spatial",
  "docs/v74-construction",
  "docs/v74-master-plan",
  "docs/v80-construction",
  "docs/v81-construction",
  "docs/v82-construction",
  "docs/v9.2-new-masterplan/review-round-02-20261217-0709",
  "docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735",
];

function walkFiles(absDir: string, root: string, out: string[] = []): string[] {
  if (!fs.existsSync(absDir)) return out;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.join(absDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(absPath, root, out);
    } else {
      out.push(path.relative(root, absPath).replace(/\\/g, "/"));
    }
  }
  return out;
}

function sha256File(absPath: string): string {
  const buf = fs.readFileSync(absPath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function runFreezeProtectionCheck(
  workspaceRoot: string = process.cwd(),
  baselineRelativePath: string = "docs/v9.2-phase3a/BASELINE_SHA256.json",
): FreezeGuardReport {
  const baselinePath = path.join(workspaceRoot, baselineRelativePath);
  const baseline = JSON.parse(
    fs.readFileSync(baselinePath, "utf8"),
  ) as BaselineManifestData;

  const violations: FreezeViolation[] = [];
  let verifiedUnchangedCount = 0;

  // 1. Verify every baseline protected file exists and matches SHA-256
  for (const [relPath, entry] of Object.entries(baseline.protectedFiles)) {
    const absPath = path.join(workspaceRoot, relPath);
    if (!fs.existsSync(absPath)) {
      violations.push({
        kind: "DELETED",
        filePath: relPath,
        group: entry.group,
        expectedSha256: entry.sha256,
        detail: `受保护冻结文件被删除或移动: ${relPath}`,
      });
      continue;
    }
    const actualSha = sha256File(absPath);
    if (actualSha !== entry.sha256) {
      violations.push({
        kind: "MODIFIED",
        filePath: relPath,
        group: entry.group,
        expectedSha256: entry.sha256,
        actualSha256: actualSha,
        detail: `受保护冻结文件哈希发生变更: ${relPath}`,
      });
      continue;
    }
    verifiedUnchangedCount += 1;
  }

  // 2. Detect unauthorized new files added inside strict protected directories
  for (const dirRel of PROTECTED_DIRECTORIES_STRICT) {
    const absDir = path.join(workspaceRoot, dirRel);
    const currentFiles = walkFiles(absDir, workspaceRoot);
    for (const relFile of currentFiles) {
      if (!baseline.protectedFiles[relFile]) {
        violations.push({
          kind: "UNAUTHORIZED_ADDED",
          filePath: relFile,
          detail: `受保护目录内检测到未授权新增文件: ${relFile}`,
        });
      }
    }
  }

  // 3. Inspect src/App.tsx incremental route preservation
  const appRel = "src/App.tsx";
  const appAbs = path.join(workspaceRoot, appRel);
  const preApp = baseline.minimalIncrementalObservedFiles?.[appRel];
  const appExists = fs.existsSync(appAbs);
  let currentAppSha = "";
  const missingLegacyRoutes: string[] = [];
  let hasV92TestRoute = false;

  if (appExists) {
    const appText = fs.readFileSync(appAbs, "utf8");
    currentAppSha = crypto
      .createHash("sha256")
      .update(Buffer.from(appText, "utf8"))
      .digest("hex");

    for (const legacyRoute of V92_ROUTE_ISOLATION_SPEC.legacyPreservedRoutes) {
      const token = `path="${legacyRoute}"`;
      if (!appText.includes(token)) {
        missingLegacyRoutes.push(legacyRoute);
        violations.push({
          kind: "ROUTE_REGRESSION",
          filePath: appRel,
          detail: `既有正式路由丢失: ${legacyRoute}`,
        });
      }
    }
    hasV92TestRoute = appText.includes(
      `path="${V92_ROUTE_ISOLATION_SPEC.testRoutePath}"`,
    );
  } else {
    violations.push({
      kind: "DELETED",
      filePath: appRel,
      detail: "src/App.tsx 缺失",
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    workspaceRoot,
    baselinePath: baselineRelativePath,
    gitRepositoryAvailable: fs.existsSync(path.join(workspaceRoot, ".git")),
    protectedFilesTotal: Object.keys(baseline.protectedFiles).length,
    verifiedUnchangedCount,
    status: violations.length === 0 ? "PASS" : "VIOLATION_DETECTED",
    violations,
    appTsxStatus: {
      exists: appExists,
      prePhase3ASha256: preApp?.sha256PrePhase3A ?? "",
      currentSha256: currentAppSha,
      changed: currentAppSha !== (preApp?.sha256PrePhase3A ?? ""),
      legacyRoutesPreserved: missingLegacyRoutes.length === 0,
      missingLegacyRoutes,
      hasV92TestRoute,
    },
  };
}
