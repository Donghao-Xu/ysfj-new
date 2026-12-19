import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const FREEZE_DIR = path.join(ROOT, "docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735");
const DATA_DIR = path.join(ROOT, "docs/v9.2-new-masterplan/review-round-02-20261217-0709");
const OUT_DIR = path.join(ROOT, "docs/v9.2-new-masterplan/phase3-engineering-masterplan-20261217");
const LOG_PATH = path.join(OUT_DIR, "logs/phase3_input_audit.txt");
const TABLES_PATH = path.join(OUT_DIR, "logs/extracted_tables.md");

function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function listFilesRecursive(dir: string, relBase = ""): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const out: string[] = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    const rel = relBase ? `${relBase}/${e.name}` : e.name;
    if (e.isDirectory()) {
      out.push(...listFilesRecursive(full, rel));
    } else {
      const st = fs.statSync(full);
      out.push(`${rel} (${st.size} bytes)`);
    }
  }
  return out;
}

const lines: string[] = [];
let failCount = 0;

function check(name: string, cond: boolean, detail: string) {
  if (!cond) failCount++;
  lines.push(`[${cond ? "PASS" : "FAIL"}] ${name}: ${detail}`);
}

lines.push("=== V9.2 PHASE 3 INPUT & ASSET AUDIT LOG ===");
lines.push(`Timestamp: ${new Date().toISOString()}`);

// 1. Verify Freeze Manifest Checksums
const manifest = JSON.parse(fs.readFileSync(path.join(FREEZE_DIR, "00_FREEZE_BASELINE_MANIFEST.json"), "utf8"));
const checksums = manifest.authoritativeDatasetChecksumsSha256 as Record<string, string>;
for (const [fname, expected] of Object.entries(checksums)) {
  const fpath = path.join(DATA_DIR, fname);
  const exists = fs.existsSync(fpath);
  const actual = exists ? sha256File(fpath) : "MISSING";
  check(`SHA256:${fname}`, exists && actual === expected, `${actual === expected ? "MATCH" : `MISMATCH (${actual} vs ${expected})`}`);
}

// 2. Verify Disk Asset Inventory
const publicDir = path.join(ROOT, "public");
const modelsDir = path.join(publicDir, "models/ai-temple-lab");
const audioDir = path.join(publicDir, "audio");
const audioV80Dir = path.join(publicDir, "audio/v80");
const imagesDir = path.join(publicDir, "images");
const splatsDir = path.join(publicDir, "splats");

const glbFiles = fs.existsSync(modelsDir) ? fs.readdirSync(modelsDir).filter(f => f.endsWith(".glb")).sort() : [];
const imageFiles = fs.existsSync(imagesDir) ? fs.readdirSync(imagesDir).sort() : [];
const splatFiles = listFilesRecursive(splatsDir);
const audioExists = fs.existsSync(audioDir);
const audioV80Exists = fs.existsSync(audioV80Dir);

check("DISK:GLB_PLACEHOLDERS", glbFiles.length === 8, `public/models/ai-temple-lab has ${glbFiles.length} GLBs: ${glbFiles.join(", ")}`);
check("DISK:AUDIO_ABSENCE_CONFIRMED", !audioExists && !audioV80Exists, `public/audio exists=${audioExists}, public/audio/v80 exists=${audioV80Exists} (0/18 real audio files)`);
lines.push(`DISK:IMAGES (${imageFiles.length}): ${imageFiles.join(", ")}`);
lines.push(`DISK:SPLATS (${splatFiles.length} files): first 5 = ${splatFiles.slice(0, 5).join("; ")}`);

// 3. Parse Authoritative Datasets
const boundary = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "01_MASTER_BOUNDARY.json"), "utf8"));
const zones = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "02_ZONES.json"), "utf8"));
const entitiesDoc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "03_ENTITIES.json"), "utf8"));
const roadsDoc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "04_ROADS.json"), "utf8"));
const capInputs = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "05_CAPACITY_INPUTS.json"), "utf8"));
const capCsvRaw = fs.readFileSync(path.join(DATA_DIR, "06_CAPACITY_RESULTS.csv"), "utf8").trim().split(/\r?\n/);

check("BOUNDARY:VERTICES", boundary.verticesXZ.length === 20, `vertices=${boundary.verticesXZ.length}, roundedAreaSqm=${boundary.numericalVerification?.shoelaceRawFloatWith4DecV06Sqm}, perimeterM=${boundary.numericalVerification?.perimeterM}`);
check("ZONES:COUNT", zones.rectangularZones.length === 9, `zones=${zones.rectangularZones.length}, complement=${zones.complementZone?.id} (${zones.complementZone?.complementAreaSqm})`);

const entities = entitiesDoc.entities as any[];
check("ENTITIES:COUNT", entities.length === 54, `entities=${entities.length}`);

const b28m = entities.find(e => e.id === "#28M");
check("ENTITY:B28M_OPTION_A_SOURCE", b28m?.bodySize?.width === 40 && b28m?.bodySize?.depth === 22 && b28m?.interiorClearAreaSqm === 807.04,
  `anchor=${JSON.stringify(b28m?.anchor)}, body=${b28m?.bodySize?.width}x${b28m?.bodySize?.depth}x${b28m?.bodySize?.height}, net=${b28m?.interiorClearAreaSqm}`);

const roads = roadsDoc.roads as any[];
check("ROADS:COUNT", roads.length === 61, `roads=${roads.length}`);

let total2D = 0;
let total3D = 0;
let totalArea = 0;
const catCounts: Record<string, { count: number; len2D: number; len3D: number; area: number }> = {};

function terrainY(x: number, z: number): number {
  if (z >= -42) return 0;
  if (x >= 65 && z >= -92) return 0;
  if (z >= -49) return 2.4 * (-42 - z) / 7;
  if (z >= -92) return 2.4;
  if (z >= -145) return 2.4 + (-92 - z) * 0.062;
  return 5.686 + (-145 - z) * 0.12266666666666667;
}

const roadRows: string[] = [];
roadRows.push("| 序号 | 道路 ID | 分类 | 分区 | 起讫节点 | 宽(m) | 2D长(m) | 3D长(m) | 投影面积(㎡) | 平均坡度 | 最大分段坡 | 台阶/平台 | 铺装材质 |");
roadRows.push("| :-: | :--- | :--- | :---: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :--- |");

roads.forEach((r, idx) => {
  const wps = r.waypoints as [number, number, number][];
  let l2 = 0;
  let l3 = 0;
  let maxSegSlope = 0;
  for (let i = 0; i < wps.length - 1; i++) {
    const [x1, y1, z1] = wps[i];
    const [x2, y2, z2] = wps[i + 1];
    const d2 = Math.hypot(x2 - x1, z2 - z1);
    const dy = y2 - y1;
    const d3 = Math.hypot(d2, dy);
    l2 += d2;
    l3 += d3;
    if (d2 > 1e-6) {
      const slope = Math.abs(dy) / d2;
      if (slope > maxSegSlope) maxSegSlope = slope;
    }
  }
  const yStart = wps[0][1];
  const yEnd = wps[wps.length - 1][1];
  const avgSlope = l2 > 1e-6 ? Math.abs(yEnd - yStart) / l2 : 0;
  const w = r.widthM as number;
  const area = l2 * w;
  total2D += l2;
  total3D += l3;
  totalArea += area;

  const cat = r.category as string;
  if (!catCounts[cat]) catCounts[cat] = { count: 0, len2D: 0, len3D: 0, area: 0 };
  catCounts[cat].count += 1;
  catCounts[cat].len2D += l2;
  catCounts[cat].len3D += l3;
  catCounts[cat].area += area;

  roadRows.push(
    `| ${idx + 1} | \`${r.id}\` | \`${r.category}\` | \`${r.zoneId}\` | \`${r.startNodeId}\` -> \`${r.endNodeId}\` | ${w.toFixed(1)} | ${l2.toFixed(2)} | ${l3.toFixed(2)} | ${area.toFixed(2)} | ${(avgSlope * 100).toFixed(2)}% | ${(maxSegSlope * 100).toFixed(2)}% | ${r.stepCount ?? 0} / ${r.landingCount ?? 0} | \`${r.surface}\` |`
  );
});

check("ROADS:TOTAL_LENGTH_2D", Math.abs(total2D - 3353.94) < 0.1, `computed2D=${total2D.toFixed(2)}m`);
check("ROADS:TOTAL_LENGTH_3D", Math.abs(total3D - 3358.19) < 0.1, `computed3D=${total3D.toFixed(2)}m`);
check("ROADS:TOTAL_AREA", Math.abs(totalArea - 11674.21) < 0.2, `computedArea=${totalArea.toFixed(2)}㎡`);

lines.push("ROAD_CATEGORIES:");
for (const [cat, stat] of Object.entries(catCounts)) {
  lines.push(`  - ${cat}: count=${stat.count}, 2D=${stat.len2D.toFixed(2)}m, 3D=${stat.len3D.toFixed(2)}m, area=${stat.area.toFixed(2)}㎡`);
}

// 4. Entity table
const entityRows: string[] = [];
entityRows.push("| 序号 | 实体 ID | 名称 | 分区 | 锚点 [X, Y, Z] | 旋转角 | 主体 W×D×H (m) | 台基 W×D×H (m) | 挑檐(m) | 净面积(㎡) | 历史映射 | 冻结基准状态 |");
entityRows.push("| :-: | :--- | :--- | :---: | :--- | :-: | :--- | :--- | :-: | :-: | :--- | :---: |");

entities.forEach((e, idx) => {
  const b = e.bodySize;
  const s = e.stylobate;
  const stNote = e.id === "#28M" ? "FROZEN(Option A)/PENDING_3D" : "PENDING_3D";
  entityRows.push(
    `| ${idx + 1} | \`${e.id}\` | ${e.name} | \`${e.zoneId}\` | \`[${e.anchor.join(", ")}]\` | ${e.rotYDeg}° | ${b.width}×${b.depth}×${b.height} | ${s.width}×${s.depth}×${s.height} | ${e.eaveOverhangM} | ${e.interiorClearAreaSqm} | ${e.historicalIdMap} | ${stNote} |`
  );
});

// 5. Capacity CSV check
let sumA = 0, sumB = 0, sumC = 0, sumCTurnover = 0;
for (let i = 1; i < capCsvRaw.length; i++) {
  const cols = capCsvRaw[i].split(",");
  const part = cols[0];
  const simCap = Number(cols[8]);
  const dailyCap = Number(cols[10]);
  const inc = cols[11];
  if (part === "PartA" && inc === "YES") sumA += simCap;
  else if (part === "PartB" && inc === "YES") sumB += simCap;
  else if (part === "PartC" && inc === "SEPARATE") {
    sumC += simCap;
    sumCTurnover += dailyCap;
  }
}
const sumExcluded = (capInputs.partA_nonVisitorServiceSupport as any[]).reduce((acc, item) => acc + Number(item.serviceSlots), 0);
const grandTotal = sumA + sumB + sumC;
check("CAP:PART_A", sumA === 3658, `PartA=${sumA}`);
check("CAP:PART_B", sumB === 6897, `PartB=${sumB}`);
check("CAP:PART_C_BATCH_AND_TURNOVER", sumC === 488 && sumCTurnover === 1592, `PartC_batch=${sumC}, turnover=${sumCTurnover}`);
check("CAP:EXCLUDED_NON_VISITOR", sumExcluded === 154, `Excluded=${sumExcluded}`);
check("CAP:GRAND_TOTAL", grandTotal === 11043, `GrandTotal=${grandTotal}`);

lines.push(`RESULT: failCount=${failCount}`);

fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
fs.writeFileSync(LOG_PATH, lines.join("\n") + "\n", "utf8");

const tablesOut = [
  "# Phase 3 Extracted Schedule Tables (Auto-generated from Frozen Phase 2 JSON)",
  "",
  "## 1. 54 Entities Schedule",
  "",
  ...entityRows,
  "",
  "## 2. 61 Roads Schedule",
  "",
  ...roadRows,
  ""
].join("\n");
fs.writeFileSync(TABLES_PATH, tablesOut, "utf8");

console.log(lines.join("\n"));
if (failCount > 0) process.exit(1);
