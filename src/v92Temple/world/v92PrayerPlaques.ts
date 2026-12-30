import * as THREE from "three";
import { createCurvedCuanshanRoof } from "@/v74Temple/v74RoofEnhancer";
import { createEntasisColumnGeometry, createStoneZhuchuPlinthGeometry } from "@/aiTempleLab/architecture/templeStructuralParts";
import type { V80PrayerWishItem } from "@/v80Wishes/v80WishTypes";
import type { V92MaterialLibrary } from "./v92Materials";
import type { V92CollisionBox } from "./v92WorldTypes";

export interface WishPlaqueEntry {
  id: string;
  rackId: string;
  text: string;
  category?: string;
  author?: string;
  createdAt?: number;
}

export interface V92PrayerPlaqueRackSpec {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotYDeg: number;
  isPavilion?: boolean;
}

export interface V92NearbyWishRack {
  rack: V92PrayerPlaqueRackSpec;
  distanceM: number;
}

export interface V92PrayerPlaquesResult {
  group: THREE.Group;
  colliders: V92CollisionBox[];
  racks: V92PrayerPlaqueRackSpec[];
  entries: WishPlaqueEntry[];
  plaqueCount: number;
  findNearest: (x: number, y: number, z: number, maxDistM?: number) => V92NearbyWishRack | null;
  refreshPlaques: (wishes: V80PrayerWishItem[]) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Quiet curated temple locations for the two dedicated prayer-plaque sanctuaries:
 * - #04 观音殿 north garden open Wishing Pavilion (`祈愿亭`, clear of VR18-POND @ Z=-35.5 & #04 @ Z=[-32.0,4.0])
 * - East lotus pond west bank covered rack (`莲池祈愿牌架`, clear of VR18-POND @ X=96 & POND01 @ X>=111)
 */
export const V93_PRAYER_PLAQUE_RACKS: readonly V92PrayerPlaqueRackSpec[] = [
  { id: "WISH_RACK_GUANYIN", name: "祈愿亭", x: 84.0, y: 0, z: -41.5, rotYDeg: 0, isPavilion: true },
  { id: "WISH_RACK_POND", name: "莲池祈愿牌架", x: 189.0, y: 0, z: -38.0, rotYDeg: -90, isPavilion: false },
];

const CURATED_BLESSINGS: readonly string[] = [
  "阖家安康",
  "平安喜乐",
  "福慧双增",
  "心境澄明",
  "岁岁无忧",
  "善愿圆满",
  "身心自在",
  "清净常随",
  "诸事顺遂",
  "康宁吉祥",
  "智慧增长",
  "万缘和谐",
];

function createEmaPlaqueTexture(
  text: string,
  tintIdx: number,
  category?: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 208;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const shades = ["#dfbe8c", "#d6b27d", "#e5c898", "#cea872"];
  ctx.fillStyle = shades[tintIdx % shades.length];
  ctx.fillRect(0, 0, 160, 208);

  // Subtle wood grain lines
  ctx.strokeStyle = "rgba(122, 78, 36, 0.16)";
  ctx.lineWidth = 2;
  for (let x = 12; x < 152; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + ((x % 32) - 16) * 0.25, 208);
    ctx.stroke();
  }

  // Fine cinnabar border frame
  ctx.strokeStyle = "rgba(150, 46, 34, 0.58)";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 14, 140, 180);

  // Traditional red stamp seal at top-left
  ctx.fillStyle = "#a62b21";
  ctx.fillRect(18, 22, 18, 18);
  if (category) {
    ctx.fillStyle = "#f9e7ca";
    ctx.font = "bold 11px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(category.slice(0, 1), 27, 31);
  }

  // Render crisp readable calligraphy: vertical for short blessings (<=6 chars), wrapped horizontal for longer wishes!
  ctx.fillStyle = "#3a2214";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = Array.from(text.trim() || "祈福");
  if (chars.length <= 5) {
    ctx.font = "bold 30px serif";
    const startY = 58;
    const stepY = 30;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, 84, startY + idx * stepY);
    });
  } else {
    ctx.font = "bold 20px serif";
    const maxPerLine = 5;
    const lines: string[] = [];
    for (let i = 0; i < chars.length && lines.length < 5; i += maxPerLine) {
      lines.push(chars.slice(i, i + maxPerLine).join(""));
    }
    const lineH = 26;
    const totalH = lines.length * lineH;
    const startY = 112 - totalH * 0.5 + lineH * 0.5;
    lines.forEach((line, idx) => {
      ctx.fillText(line, 80, startY + idx * lineH);
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds two traditional prayer-plaque sanctuaries:
 * - `WISH_RACK_GUANYIN`: Open 4-pillar timber **祈愿亭** (Wishing Pavilion) with curved tiled cuanshan roof,
 *   entasis crimson columns, corner lanterns, calligraphy plaque, and 24 interactive wooden ema plaques.
 * - `WISH_RACK_POND`: Matching lakeside covered rack with 24 plaques.
 * Calling `refreshPlaques(wishes)` updates live CanvasTextures with real submitted wish texts!
 */
export function buildV92PrayerPlaques(mats: V92MaterialLibrary): V92PrayerPlaquesResult {
  const group = new THREE.Group();
  group.name = "V93_Prayer_Plaque_Sanctuaries";

  const geometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const dynamicTextures: THREE.Texture[] = [];
  const dynamicMaterials: THREE.Material[] = [];
  const colliders: V92CollisionBox[] = [];
  const entries: WishPlaqueEntry[] = [];
  const swayingPlaques: Array<{ pivot: THREE.Group; phase: number; amp: number }> = [];
  const plaqueMeshesBySlot: THREE.Mesh[] = [];

  const postGeo = new THREE.BoxGeometry(0.18, 2.35, 0.18);
  const plinthGeo = new THREE.BoxGeometry(0.32, 0.24, 0.32);
  const beamGeo = new THREE.BoxGeometry(3.85, 0.18, 0.16);
  const barGeo = new THREE.BoxGeometry(3.48, 0.06, 0.06);
  const roofSlopeGeo = new THREE.BoxGeometry(4.45, 0.12, 0.92);
  const ridgeGeo = new THREE.BoxGeometry(4.55, 0.14, 0.18);
  const plaqueGeo = new THREE.BoxGeometry(0.21, 0.28, 0.028);
  const cordGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6);
  geometries.push(postGeo, plinthGeo, beamGeo, barGeo, roofSlopeGeo, ridgeGeo, plaqueGeo, cordGeo);

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xb12a22,
    roughness: 0.72,
    metalness: 0.04,
  });
  ownedMaterials.push(cordMat);

  // Pre-build 4 varied default blessing ema materials (shared across unpopulated slots)
  const defaultEmaMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 4; i++) {
    const tex = createEmaPlaqueTexture(CURATED_BLESSINGS[i], i);
    if (tex) ownedTextures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      color: tex ? 0xffffff : i % 2 === 0 ? 0xdfb983 : 0xd3a76d,
      ...(tex ? { map: tex } : {}),
      roughness: 0.76,
      metalness: 0.02,
    });
    ownedMaterials.push(mat);
    defaultEmaMats.push(mat);
  }

  let plaqueCount = 0;
  for (let rIdx = 0; rIdx < V93_PRAYER_PLAQUE_RACKS.length; rIdx++) {
    const spec = V93_PRAYER_PLAQUE_RACKS[rIdx];
    const rackGroup = new THREE.Group();
    rackGroup.name = spec.id;
    rackGroup.position.set(spec.x, spec.y, spec.z);
    rackGroup.rotation.y = THREE.MathUtils.degToRad(spec.rotYDeg);

    if (spec.isPavilion) {
      // Authentic Open 4-Pillar Traditional Wishing Pavilion (`祈愿亭`)
      const pw = 5.4;
      const pd = 4.6;
      const baseH = 0.24;
      const colH = 3.1;

      const basePlinth = new THREE.Mesh(
        new THREE.BoxGeometry(pw + 0.8, baseH, pd + 0.8),
        mats.whiteMarble,
      );
      basePlinth.position.y = baseH * 0.5;
      basePlinth.receiveShadow = true;
      geometries.push(basePlinth.geometry);
      rackGroup.add(basePlinth);

      // Four entasis crimson corner pillars with drum stone plinths
      const pColGeo = createEntasisColumnGeometry(0.18, colH - 0.24, 0.9, 10);
      const pPlinthGeo = createStoneZhuchuPlinthGeometry(0.18, 0.24);
      geometries.push(pColGeo, pPlinthGeo);
      for (const px of [-pw * 0.42, pw * 0.42]) {
        for (const pz of [-pd * 0.4, pd * 0.4]) {
          const sp = new THREE.Mesh(pPlinthGeo, mats.whiteMarble);
          sp.position.set(px, baseH, pz);
          const col = new THREE.Mesh(pColGeo, mats.cinnabarWood);
          col.position.set(px, baseH + 0.24, pz);
          col.castShadow = true;
          col.receiveShadow = true;
          rackGroup.add(sp, col);

          // Tight pillar collider
          colliders.push({
            id: `COL_${spec.id}_P_${px}_${pz}`,
            minX: spec.x + px - 0.26,
            maxX: spec.x + px + 0.26,
            minZ: spec.z + pz - 0.26,
            maxZ: spec.z + pz + 0.26,
            minY: spec.y,
            maxY: spec.y + colH + 0.4,
            kind: "pillar",
          });
        }
      }

      // Perimeter eave tie-beams + corner palace lanterns
      const beamFBGeo = new THREE.BoxGeometry(pw * 0.9, 0.22, 0.2);
      const beamLRGeo = new THREE.BoxGeometry(0.2, 0.22, pd * 0.86);
      geometries.push(beamFBGeo, beamLRGeo);
      for (const bz of [-pd * 0.4, pd * 0.4]) {
        const b = new THREE.Mesh(beamFBGeo, mats.cinnabarWood);
        b.position.set(0, baseH + colH - 0.14, bz);
        rackGroup.add(b);
      }
      for (const bx of [-pw * 0.42, pw * 0.42]) {
        const b = new THREE.Mesh(beamLRGeo, mats.cinnabarWood);
        b.position.set(bx, baseH + colH - 0.14, 0);
        rackGroup.add(b);
      }

      const lanternGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.34, 8);
      geometries.push(lanternGeo);
      for (const lx of [-pw * 0.34, pw * 0.34]) {
        const lan = new THREE.Mesh(lanternGeo, mats.lanternGlow);
        lan.position.set(lx, baseH + colH - 0.56, pd * 0.4);
        rackGroup.add(lan);
      }

      // Calligraphy pavilion plaque (`祈愿亭`) facing south
      const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.64, 0.1), mats.darkTimber);
      plaqueFrame.position.set(0, baseH + colH - 0.22, pd * 0.4 + 0.14);
      const plaqueGold = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 0.04), mats.gildedBronze);
      plaqueGold.position.set(0, baseH + colH - 0.22, pd * 0.4 + 0.185);
      const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.48), mats.getPlaqueMaterial("祈愿亭", 1.52 / 0.48));
      plaqueFace.position.set(0, baseH + colH - 0.22, pd * 0.4 + 0.21);
      geometries.push(plaqueFrame.geometry, plaqueGold.geometry, plaqueFace.geometry);
      rackGroup.add(plaqueFrame, plaqueGold, plaqueFace);

      // Curved traditional `cuanshan` tiled pavilion roof with upturned eaves & gilded finial
      const pavilionRoof = createCurvedCuanshanRoof(pw * 0.48, pd * 0.48, baseH + colH, 2.05, 1.05, 0.32, 0.24);
      geometries.push(pavilionRoof.tileGeo, pavilionRoof.soffitGeo, pavilionRoof.ridgeGeo, pavilionRoof.goldGeo);
      const rt = new THREE.Mesh(pavilionRoof.tileGeo, mats.goldRoofTile);
      rt.castShadow = true;
      rt.receiveShadow = true;
      const rs = new THREE.Mesh(pavilionRoof.soffitGeo, mats.darkTimber);
      const rr = new THREE.Mesh(pavilionRoof.ridgeGeo, mats.darkTimber);
      const rg = new THREE.Mesh(pavilionRoof.goldGeo, mats.gildedBronze);
      rackGroup.add(rt, rs, rr, rg);
    } else {
      // Lakeside covered wooden ema plaque rack
      for (const sx of [-1.72, 1.72]) {
        for (const sz of [-0.36, 0.36]) {
          const plinth = new THREE.Mesh(plinthGeo, mats.whiteMarble);
          plinth.position.set(sx, 0.12, sz);
          plinth.receiveShadow = true;
          rackGroup.add(plinth);
        }
        const post = new THREE.Mesh(postGeo, mats.darkTimber);
        post.position.set(sx, 1.28, 0);
        post.castShadow = true;
        post.receiveShadow = true;
        rackGroup.add(post);
      }

      const southSlope = new THREE.Mesh(roofSlopeGeo, mats.greyRoofTile);
      southSlope.position.set(0, 2.66, 0.36);
      southSlope.rotation.x = 0.44;
      southSlope.castShadow = true;
      southSlope.receiveShadow = true;
      const northSlope = new THREE.Mesh(roofSlopeGeo, mats.greyRoofTile);
      northSlope.position.set(0, 2.66, -0.36);
      northSlope.rotation.x = -0.44;
      northSlope.castShadow = true;
      northSlope.receiveShadow = true;
      const ridge = new THREE.Mesh(ridgeGeo, mats.darkTimber);
      ridge.position.set(0, 2.9, 0);
      rackGroup.add(southSlope, northSlope, ridge);
    }

    // Inner hanging wooden rack frame inside the pavilion / lakeside canopy
    const rackBaseY = spec.isPavilion ? 0.24 : 0.0;
    const rackTopY = rackBaseY + 2.34;
    const topBeam = new THREE.Mesh(beamGeo, mats.cinnabarWood);
    topBeam.position.set(0, rackTopY, 0);
    rackGroup.add(topBeam);

    const lowBeam = new THREE.Mesh(beamGeo, mats.darkTimber);
    lowBeam.position.set(0, rackBaseY + 0.65, 0);
    rackGroup.add(lowBeam);

    if (spec.isPavilion) {
      for (const sx of [-1.72, 1.72]) {
        const innerPost = new THREE.Mesh(postGeo, mats.darkTimber);
        innerPost.position.set(sx, rackBaseY + 1.18, 0);
        rackGroup.add(innerPost);
      }
    }

    const rowHeights = [rackBaseY + 1.88, rackBaseY + 1.32];
    for (const ry of rowHeights) {
      for (const rz of [-0.14, 0.14]) {
        const bar = new THREE.Mesh(barGeo, mats.darkTimber);
        bar.position.set(0, ry, rz);
        rackGroup.add(bar);
      }
    }

    // 24 individual wooden wish plaques per sanctuary (2 rows × 6 cols × 2 faces = 24!)
    const cols = 6;
    for (let row = 0; row < 2; row++) {
      const barY = rowHeights[row];
      for (const faceZ of [-0.14, 0.14] as const) {
        for (let col = 0; col < cols; col++) {
          const px = -1.35 + col * 0.54 + (row === 1 ? 0.06 : -0.04);
          const pivot = new THREE.Group();
          pivot.position.set(px, barY - 0.01, faceZ);

          const cord = new THREE.Mesh(cordGeo, cordMat);
          cord.position.y = -0.06;
          pivot.add(cord);

          const ema = new THREE.Mesh(
            plaqueGeo,
            defaultEmaMats[(rIdx + row * 2 + col) % defaultEmaMats.length],
          );
          ema.position.y = -0.22;
          ema.rotation.y = faceZ < 0 ? Math.PI : 0;
          ema.castShadow = false;
          pivot.add(ema);

          if (rIdx === 0) {
            plaqueMeshesBySlot.push(ema);
          }

          rackGroup.add(pivot);
          swayingPlaques.push({
            pivot,
            phase: rIdx * 1.7 + row * 1.1 + col * 0.65 + (faceZ > 0 ? 0.4 : 2.1),
            amp: 0.055 + ((col + row) % 3) * 0.018,
          });

          const text = CURATED_BLESSINGS[(rIdx * 5 + row * 6 + col) % CURATED_BLESSINGS.length];
          entries.push({
            id: `${spec.id}_${row}_${faceZ > 0 ? "F" : "B"}_${col}`,
            rackId: spec.id,
            text,
          });
          plaqueCount += 1;
        }
      }
    }

    // Tight world-space collider hugging the central timber plaque rack frame
    const halfX = Math.abs(spec.rotYDeg) === 90 ? 0.5 : 2.05;
    const halfZ = Math.abs(spec.rotYDeg) === 90 ? 2.05 : 0.5;
    colliders.push({
      id: `COL_${spec.id}`,
      minX: spec.x - halfX,
      maxX: spec.x + halfX,
      minZ: spec.z - halfZ,
      maxZ: spec.z + halfZ,
      minY: spec.y,
      maxY: spec.y + 3.0,
      kind: "prop",
    });

    group.add(rackGroup);
  }

  const refreshPlaques = (wishes: V80PrayerWishItem[]) => {
    // Clean up prior dynamic wish CanvasTextures & materials
    dynamicMaterials.forEach((m) => m.dispose());
    dynamicTextures.forEach((t) => t.dispose());
    dynamicMaterials.length = 0;
    dynamicTextures.length = 0;

    for (let slot = 0; slot < plaqueMeshesBySlot.length; slot++) {
      const mesh = plaqueMeshesBySlot[slot];
      const wish = wishes[slot];
      if (!wish) {
        mesh.material = defaultEmaMats[slot % defaultEmaMats.length];
        continue;
      }
      const tex = createEmaPlaqueTexture(wish.text, slot, wish.category);
      if (tex) {
        dynamicTextures.push(tex);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          color: 0xffffff,
          roughness: 0.72,
          metalness: 0.02,
        });
        dynamicMaterials.push(mat);
        mesh.material = mat;
      }
      if (entries[slot]) {
        entries[slot].text = wish.text;
        entries[slot].category = wish.category;
        entries[slot].author = wish.authorLabel;
        entries[slot].createdAt = wish.createdAt;
      }
    }
  };

  const findNearest = (
    x: number,
    y: number,
    z: number,
    maxDistM = 6.0,
  ): V92NearbyWishRack | null => {
    let best: V92NearbyWishRack | null = null;
    for (const rack of V93_PRAYER_PLAQUE_RACKS) {
      if (Math.abs(y - rack.y) > 2.4) continue;
      const d = Math.hypot(x - rack.x, z - rack.z);
      if (d <= maxDistM && (!best || d < best.distanceM)) {
        best = { rack, distanceM: d };
      }
    }
    return best;
  };

  return {
    group,
    colliders,
    racks: [...V93_PRAYER_PLAQUE_RACKS],
    entries,
    plaqueCount,
    findNearest,
    refreshPlaques,
    update: (elapsed: number) => {
      for (let i = 0; i < swayingPlaques.length; i++) {
        const sp = swayingPlaques[i];
        sp.pivot.rotation.x = Math.sin(elapsed * 1.35 + sp.phase) * sp.amp;
        sp.pivot.rotation.z = Math.cos(elapsed * 0.92 + sp.phase) * (sp.amp * 0.45);
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      dynamicMaterials.forEach((m) => m.dispose());
      dynamicTextures.forEach((t) => t.dispose());
      ownedMaterials.forEach((m) => m.dispose());
      ownedTextures.forEach((t) => t.dispose());
    },
  };
}
