import freezeManifestJson from "../../../docs/v9.2-new-masterplan/v9.2-freeze-baseline-20261217-0735/00_FREEZE_BASELINE_MANIFEST.json";
import masterBoundaryJson from "../../../docs/v9.2-new-masterplan/review-round-02-20261217-0709/01_MASTER_BOUNDARY.json";
import zonesJson from "../../../docs/v9.2-new-masterplan/review-round-02-20261217-0709/02_ZONES.json";
import entitiesJson from "../../../docs/v9.2-new-masterplan/review-round-02-20261217-0709/03_ENTITIES.json";
import roadsJson from "../../../docs/v9.2-new-masterplan/review-round-02-20261217-0709/04_ROADS.json";
import capacityInputsJson from "../../../docs/v9.2-new-masterplan/review-round-02-20261217-0709/05_CAPACITY_INPUTS.json";
import type {
  V92CapacityCsvRow,
  V92CapacityInputsDataset,
  V92EntitiesDataset,
  V92FreezeManifest,
  V92LoadedBundle,
  V92MasterBoundaryDataset,
  V92RoadsDataset,
  V92ZonesDataset,
} from "../types/v92Types";

export function parseCapacityResultsCsv(csvText: string): V92CapacityCsvRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length <= 1) {
    return [];
  }
  const rows: V92CapacityCsvRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(",");
    if (cols.length < 13) continue;
    rows.push({
      part: cols[0] ?? "",
      group: cols[1] ?? "",
      id: cols[2] ?? "",
      name: cols[3] ?? "",
      grossOrNetAreaSqm: Number(cols[4] || 0),
      deductionsSqm: Number(cols[5] || 0),
      effectiveAreaSqm: Number(cols[6] || 0),
      densitySqmPerPerson: Number(cols[7] || 0),
      simultaneousCapacity: Number(cols[8] || 0),
      turnoversPerDay: Number(cols[9] || 0),
      dailyEnvelopeCapacity: Number(cols[10] || 0),
      includedInVisitorWorshipSum: cols[11] ?? "",
      note: cols.slice(12).join(","),
    });
  }
  return rows;
}

/**
 * Browser-safe and isomorphic read-only loader over the authoritative frozen JSON files.
 * Returns shallow-cloned top-level references while never mutating upstream JSON assets.
 */
export function loadFrozenBundleIsomorphic(
  optionalCsvText?: string,
): V92LoadedBundle {
  return {
    manifest: freezeManifestJson as unknown as V92FreezeManifest,
    masterBoundary: masterBoundaryJson as unknown as V92MasterBoundaryDataset,
    zones: zonesJson as unknown as V92ZonesDataset,
    entities: entitiesJson as unknown as V92EntitiesDataset,
    roads: roadsJson as unknown as V92RoadsDataset,
    capacityInputs: capacityInputsJson as unknown as V92CapacityInputsDataset,
    capacityCsvRows: optionalCsvText
      ? parseCapacityResultsCsv(optionalCsvText)
      : undefined,
  };
}
