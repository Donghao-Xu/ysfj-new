import { lazy, Suspense, useState } from "react";

const V92TempleScenePage = lazy(() =>
  import("@/v92Temple/ui/V92TempleScenePage").then((m) => ({
    default: m.V92TempleScenePage,
  })),
);

const V92TempleTestPage = lazy(() =>
  import("@/v92Temple/ui/V92TempleTestPage").then((m) => ({
    default: m.V92TempleTestPage,
  })),
);

/**
 * 正式版入口（云上梵境 V9.3 全寺三维空间）
 * 挂载于正式首页 `/`
 * 默认直接按需加载三维场景，仅在点击“3A 核验”时才懒加载诊断模块。
 */
export function OfficialTemplePage() {
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  if (showDiagnostics) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#f6f1e7] text-xs text-[#7c3026]">
            正在加载 3A 工程核验面板…
          </div>
        }
      >
        <V92TempleTestPage
          initialViewMode="diagnostics"
          onExitDiagnostics={() => setShowDiagnostics(false)}
        />
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#141c17] text-[#f4e6c7]">
          <div className="text-base font-medium tracking-[0.2em] text-[#e5c17c]">云上梵境</div>
          <div className="h-1 w-44 overflow-hidden rounded-full bg-[#243028]">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-[#d4a852]" />
          </div>
          <div className="text-xs text-[#b8ae99]">正在准备全寺三维空间…</div>
        </div>
      }
    >
      <V92TempleScenePage onOpenDiagnostics={() => setShowDiagnostics(true)} />
    </Suspense>
  );
}
