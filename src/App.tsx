import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppProvider } from "@/context/AppContext";
import { AdminPage } from "@/pages/AdminPage";
import { AuthPage } from "@/pages/AuthPage";
import { BuddhistRealmPage } from "@/pages/BuddhistRealmPage";
import { BuildingDetailPage } from "@/pages/BuildingDetailPage";
import { ClassicsPage } from "@/pages/ClassicsPage";
import { CommunityPage } from "@/pages/CommunityPage";
import { DaoistRealmPage } from "@/pages/DaoistRealmPage";
import { HomePage } from "@/pages/HomePage";
import { MeditationPage } from "@/pages/MeditationPage";
import { MinePage } from "@/pages/MinePage";
import { ParkHomePage } from "@/pages/ParkHomePage";
import { PilgrimagePage } from "@/pages/PilgrimagePage";
import { PlaceDetailPage } from "@/pages/PlaceDetailPage";
import { WorldsPage } from "@/pages/WorldsPage";
import { OfficialTemplePage } from "@/official";
import { LegacyArchivePage } from "@/legacy";

const SpatialWalkLabPage = lazy(() =>
  import("@/pages/SpatialWalkLabPage").then((m) => ({
    default: m.SpatialWalkLabPage,
  })),
);

const TempleSpatialPrototypePage = lazy(() =>
  import("@/pages/TempleSpatialPrototypePage").then((m) => ({
    default: m.TempleSpatialPrototypePage,
  })),
);

const TempleLabPage = lazy(() =>
  import("@/pages/TempleLabPage").then((m) => ({
    default: m.TempleLabPage,
  })),
);

const AiTempleLabPage = lazy(() =>
  import("@/pages/AiTempleLabPage").then((m) => ({
    default: m.AiTempleLabPage,
  })),
);

const V74TemplePage = lazy(() =>
  import("@/v74Temple/V74TemplePage").then((m) => ({
    default: m.V74TemplePage,
  })),
);

const V92TempleTestPage = lazy(() =>
  import("@/v92Temple/ui/V92TempleTestPage").then((m) => ({
    default: m.V92TempleTestPage,
  })),
);

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<OfficialTemplePage />} />
            <Route path="/legacy" element={<LegacyArchivePage />} />
            <Route path="/legacy/home" element={<HomePage />} />
            <Route path="/worlds" element={<WorldsPage />} />
            <Route path="/worlds/buddhist" element={<BuddhistRealmPage />} />
            <Route path="/worlds/daoist" element={<DaoistRealmPage />} />
            <Route path="/classics" element={<ClassicsPage />} />
            <Route path="/meditation" element={<MeditationPage />} />
            <Route path="/chanting" element={<MeditationPage />} />
            <Route path="/pilgrimage" element={<PilgrimagePage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/mine" element={<MinePage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route
              path="/parks/buildings/:id"
              element={<BuildingDetailPage />}
            />
            <Route path="/parks/:slug" element={<ParkHomePage />} />
            <Route path="/places/:slug" element={<PlaceDetailPage />} />
            <Route
              path="/spatial-lab"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#14110f] text-xs text-[#e5c17c]">
                      正在加载 3DGS 空间漫游实验室…
                    </div>
                  }
                >
                  <SpatialWalkLabPage />
                </Suspense>
              }
            />
            <Route
              path="/temple-spatial"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#14110f] text-xs text-[#e5c17c]">
                      正在加载 V4.0 真实寺院空间原型系统…
                    </div>
                  }
                >
                  <TempleSpatialPrototypePage />
                </Suspense>
              }
            />
            <Route
              path="/temple-lab"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#120f0d] text-xs text-[#e5c17c]">
                      正在加载小西天真实 3DGS 空间漫游页…
                    </div>
                  }
                >
                  <TempleLabPage />
                </Suspense>
              }
            />
            <Route
              path="/ai-temple-lab"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#121110] text-xs text-[#d6b67c]">
                      正在加载 V5.0 传统寺院 Mesh / GLB 实验空间…
                    </div>
                  }
                >
                  <AiTempleLabPage />
                </Suspense>
              }
            />
            <Route
              path="/v74-temple"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#12100d] text-xs text-[#d5b372]">
                      正在加载云上梵境 V8.1.2 全寺三维空间…
                    </div>
                  }
                >
                  <V74TemplePage />
                </Suspense>
              }
            />
            <Route
              path="/v80-temple"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#12100d] text-xs text-[#d5b372]">
                      正在加载云上梵境 V8.1.2 全寺三维空间…
                    </div>
                  }
                >
                  <V74TemplePage />
                </Suspense>
              }
            />
            <Route
              path="/v92-temple"
              element={
                <Suspense
                  fallback={
                    <div className="flex min-h-screen items-center justify-center bg-[#f6f1e7] text-xs text-[#922e25]">
                      正在加载云上梵境 V9.2 Phase 3A 隔离诊断通道…
                    </div>
                  }
                >
                  <V92TempleTestPage />
                </Suspense>
              }
            />
            <Route path="/sign-in" element={<Navigate to="/?auth=login" replace />} />
            <Route path="/sign-up" element={<Navigate to="/?auth=register" replace />} />
            <Route path="/legacy/sign-in" element={<AuthPage mode="sign-in" />} />
            <Route path="/legacy/sign-up" element={<AuthPage mode="sign-up" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
