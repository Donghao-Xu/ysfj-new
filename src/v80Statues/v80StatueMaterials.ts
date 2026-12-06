import * as THREE from "three";

export type V80StatueMaterialKey =
  | "skinGold"
  | "burnishedGilt"
  | "antiqueBronze"
  | "kasayaCrimson"
  | "kasayaSaffron"
  | "carvedSandalwood"
  | "celadonJade"
  | "lapisBlue"
  | "cintamaniGlow"
  | "armorSteel"
  | "whiteJade"
  | "willowGreen"
  | "hairDark";

export type V80StatueMaterialPool = Record<V80StatueMaterialKey, THREE.MeshStandardMaterial> & {
  dispose: () => void;
};

function createMicroGrainTexture(
  baseRgb: [number, number, number],
  variance: number,
  grainScale = 1,
  streaks = false,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hash =
        Math.sin(x * 12.9898 * grainScale + y * 78.233 * grainScale) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const streak = streaks ? Math.sin(y * 0.45 + frac * 1.4) * 0.5 : 0;
      const delta = ((frac - 0.5) * 2 + streak) * variance;
      img.data[idx] = Math.max(0, Math.min(255, Math.round(baseRgb[0] + delta)));
      img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] + delta)));
      img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] + delta)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createV80StatueMaterialPool(): V80StatueMaterialPool {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = (t: THREE.CanvasTexture | null) => {
    if (t) textures.push(t);
    return t ?? undefined;
  };
  const trackMat = <T extends THREE.MeshStandardMaterial>(m: T): T => {
    materials.push(m);
    return m;
  };

  const giltTex = trackTex(createMicroGrainTexture([220, 174, 72], 14, 1.2));
  const skinTex = trackTex(createMicroGrainTexture([226, 188, 108], 10, 0.8));
  const bronzeTex = trackTex(createMicroGrainTexture([74, 58, 44], 12, 1.4));
  const crimsonTex = trackTex(createMicroGrainTexture([128, 34, 26], 11, 1.8));
  const saffronTex = trackTex(createMicroGrainTexture([182, 118, 42], 12, 1.5));
  const sandalTex = trackTex(createMicroGrainTexture([86, 54, 34], 16, 1.2, true));
  const jadeTex = trackTex(createMicroGrainTexture([136, 178, 162], 9, 0.7));

  const skinGold = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_skin_gold",
      color: 0xf2d18a,
      map: skinTex,
      roughness: 0.34,
      metalness: 0.78,
      envMapIntensity: 1.05,
    }),
  );

  const burnishedGilt = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_burnished_gilt",
      color: 0xe7b94f,
      map: giltTex,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.15,
    }),
  );

  const antiqueBronze = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_antique_bronze",
      color: 0x624d3b,
      map: bronzeTex,
      roughness: 0.44,
      metalness: 0.78,
      envMapIntensity: 0.9,
    }),
  );

  const kasayaCrimson = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_kasaya_crimson",
      color: 0x9b2c23,
      map: crimsonTex,
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.65,
    }),
  );

  const kasayaSaffron = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_kasaya_saffron",
      color: 0xc9822e,
      map: saffronTex,
      roughness: 0.64,
      metalness: 0.06,
      envMapIntensity: 0.6,
    }),
  );

  const carvedSandalwood = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_carved_sandalwood",
      color: 0x6a442c,
      map: sandalTex,
      roughness: 0.58,
      metalness: 0.04,
      envMapIntensity: 0.6,
    }),
  );

  const celadonJade = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_celadon_jade",
      color: 0x8db8aa,
      map: jadeTex,
      roughness: 0.24,
      metalness: 0.08,
      envMapIntensity: 0.95,
    }),
  );

  const lapisBlue = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_lapis_blue",
      color: 0x1e4f8c,
      roughness: 0.2,
      metalness: 0.22,
      emissive: 0x0e2a54,
      emissiveIntensity: 0.35,
      envMapIntensity: 1.0,
    }),
  );

  const cintamaniGlow = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_cintamani_glow",
      color: 0xf7d27c,
      roughness: 0.18,
      metalness: 0.35,
      emissive: 0x875410,
      emissiveIntensity: 0.45,
      envMapIntensity: 1.1,
    }),
  );

  const armorSteel = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_armor_steel",
      color: 0x454952,
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 1.0,
    }),
  );

  const whiteJade = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_white_jade",
      color: 0xe8e2d4,
      roughness: 0.36,
      metalness: 0.05,
      envMapIntensity: 0.82,
    }),
  );

  const willowGreen = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_willow_green",
      color: 0x4c7c48,
      roughness: 0.62,
      metalness: 0.03,
      envMapIntensity: 0.6,
    }),
  );

  const hairDark = trackMat(
    new THREE.MeshStandardMaterial({
      name: "v80_statue_hair_dark",
      color: 0x1e1a18,
      roughness: 0.52,
      metalness: 0.12,
      envMapIntensity: 0.5,
    }),
  );

  return {
    skinGold,
    burnishedGilt,
    antiqueBronze,
    kasayaCrimson,
    kasayaSaffron,
    carvedSandalwood,
    celadonJade,
    lapisBlue,
    cintamaniGlow,
    armorSteel,
    whiteJade,
    willowGreen,
    hairDark,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
