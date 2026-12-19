import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  V92_AUTHORITATIVE_FREEZE_DIR,
  V92_AUTHORITATIVE_PHASE2_DIR,
} from "../config/v92FreezeConfig";
import type {
  V92CapacityInputsDataset,
  V92EntitiesDataset,
  V92FreezeManifest,
  V92LoadedBundle,
  V92MasterBoundaryDataset,
  V92RoadsDataset,
  V92ZonesDataset,
} from "../types/v92Types";
import { parseCapacityResultsCsv } from "./freezeDataLoader";

const DATASET_FILENAMES = [
  "01_MASTER_BOUNDARY.json",
  "02_ZONES.json",
  "03_ENTITIES.json",
  "04_ROADS.json",
  "05_CAPACITY_INPUTS.json",
  "06_CAPACITY_RESULTS.csv",
] as const;

export function loadFrozenBundleFromDisk(
  workspaceRoot: string = process.cwd(),
): V92LoadedBundle {
  const manifestPath = path.join(
    workspaceRoot,
    V92_AUTHORITATIVE_FREEZE_DIR,
    "00_FREEZE_BASELINE_MANIFEST.json",
  );
  const manifestRaw = fs.readFileSync(manifestPath, "utf8");
  const manifest = JSON.parse(manifestRaw) as V92FreezeManifest;

  const phase2Dir = path.join(workspaceRoot, V92_AUTHORITATIVE_PHASE2_DIR);
  const rawContents: Record<string, string> = {};
  const rawChecksumsSha256: Record<string, string> = {};

  for (const filename of DATASET_FILENAMES) {
    const filePath = path.join(phase2Dir, filename);
    const buf = fs.readFileSync(filePath);
    rawChecksumsSha256[filename] = crypto
      .createHash("sha256")
      .update(buf)
      .digest("hex");
    rawContents[filename] = buf.toString("utf8");
  }

  return {
    manifest,
    masterBoundary: JSON.parse(
      rawContents["01_MASTER_BOUNDARY.json"],
    ) as V92MasterBoundaryDataset,
    zones: JSON.parse(rawContents["02_ZONES.json"]) as V92ZonesDataset,
    entities: JSON.parse(
      rawContents["03_ENTITIES.json"],
    ) as V92EntitiesDataset,
    roads: JSON.parse(rawContents["04_ROADS.json"]) as V92RoadsDataset,
    capacityInputs: JSON.parse(
      rawContents["05_CAPACITY_INPUTS.json"],
    ) as V92CapacityInputsDataset,
    capacityCsvRows: parseCapacityResultsCsv(
      rawContents["06_CAPACITY_RESULTS.csv"],
    ),
    rawChecksumsSha256,
  };
}
