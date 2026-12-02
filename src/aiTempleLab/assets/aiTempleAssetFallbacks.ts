import type * as THREE from "three";
import type { AiTempleMaterialPool } from "@/aiTempleLab/aiTempleMaterials";
import {
  buildMainHallArchitectureShell,
  type BuiltCompositeAssembly,
} from "@/aiTempleLab/aiTemplePropModels";
import { buildTempleBuildingFromSpec } from "@/aiTempleLab/architecture/templeBuildingAssembler";
import { SHANMEN_V7_SPEC } from "@/aiTempleLab/architecture/templeArchitectureRules";
import type { BuiltTempleArchitectureStats } from "@/aiTempleLab/architecture/templeArchitectureTypes";

/**
 * 山门插槽 V7.0「程序化建筑引擎安全回退/升级基准架构」：
 * - 基于真实清代歇山单檐山门规范 `SHANMEN_V7_SPEC` 生成（举折屋面、斗拱、檐柱收分、柱础、棂窗、实木门扇）
 * - 严格保留中央可走台基（|X|<=1.87m, y_top=0.240m）与门洞净宽（X∈[-1.38,+1.38]），绝不阻挡漫游路径与碰撞代理
 * - 保留 `shanmen_*` 标准节点命名，100% 兼容 V5.2 AI 材质皮肤与 V6.3/V6.4 热替换体系
 * - 显式标记 `userData.isProceduralFallback = true`，清晰区分真实外部模型与程序化回退方案
 */
export function buildShanmenProceduralFallback(
  materials: AiTempleMaterialPool,
  castShadow: boolean,
): BuiltCompositeAssembly & {
  lodNodes: THREE.LOD[];
  stats: BuiltTempleArchitectureStats;
} {
  const built = buildTempleBuildingFromSpec(SHANMEN_V7_SPEC, materials, castShadow);
  // Reset group transform so slot wrapper owns world anchor placement [0, 0, 7.5]
  built.group.position.set(0, 0, 0);
  built.group.rotation.set(0, 0, 0);
  built.group.name = "shanmen-procedural-fallback";
  built.group.userData.isProceduralFallback = true;
  built.group.traverse((obj) => {
    obj.userData.isProceduralFallback = true;
  });

  return {
    group: built.group,
    shadowCasters: built.shadowCasters,
    lodNodes: built.lodNodes,
    stats: built.stats,
    dispose: built.dispose,
  };
}

/**
 * 根据插槽 ID 构建程序化安全回退基准网格
 */
export function buildProceduralFallbackForSlot(
  slotId: string,
  materials: AiTempleMaterialPool,
  castShadow: boolean,
):
  | (BuiltCompositeAssembly & {
      lodNodes?: THREE.LOD[];
      stats?: BuiltTempleArchitectureStats;
    })
  | null {
  if (slotId === "shanmen-gate") {
    return buildShanmenProceduralFallback(materials, castShadow);
  }
  if (slotId === "main-hall") {
    const built = buildMainHallArchitectureShell(materials, castShadow);
    built.group.userData.isProceduralFallback = true;
    return built;
  }
  return null;
}
