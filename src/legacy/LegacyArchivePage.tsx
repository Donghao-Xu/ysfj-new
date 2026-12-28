import { ArrowLeft, Archive, Compass, Layers, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";

export interface LegacyVersionItem {
  id: string;
  version: string;
  title: string;
  path: string;
  description: string;
}

export const LEGACY_VERSIONS: LegacyVersionItem[] = [
  {
    id: "legacy-home",
    version: "V1.0",
    title: "旧版图文首页",
    path: "/legacy/home",
    description: "早期图文导览首页与佛道世界、经典、静修入口。",
  },
  {
    id: "v80-temple",
    version: "V8.1.2",
    title: "全寺三维空间（V8 归档）",
    path: "/v80-temple",
    description: "V8.0 / V8.1.2 历史全寺三维版本。",
  },
  {
    id: "v74-temple",
    version: "V7.4",
    title: "三维寺院基线（V7.4 归档）",
    path: "/v74-temple",
    description: "早期地形、建筑与雪景基线版本。",
  },
  {
    id: "ai-temple-lab",
    version: "V5.0",
    title: "传统寺院 Mesh / GLB 实验空间",
    path: "/ai-temple-lab",
    description: "早期建筑结构实验场景。",
  },
  {
    id: "temple-spatial",
    version: "V4.0",
    title: "真实寺院空间原型系统",
    path: "/temple-spatial",
    description: "V4.0 空间原型与导航实验。",
  },
  {
    id: "temple-lab",
    version: "Lab",
    title: "小西天真实 3DGS 空间漫游页",
    path: "/temple-lab",
    description: "小西天 3DGS 实验场景。",
  },
  {
    id: "spatial-lab",
    version: "Lab",
    title: "3DGS 空间漫游实验室",
    path: "/spatial-lab",
    description: "早期 3DGS 漫游验证环境。",
  },
];

export function LegacyArchivePage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#f6f0e5] px-4 py-8 text-[#39251d]">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8c8ae] bg-[#fffaf1] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#922e25]">
              <Archive className="h-4 w-4" />
              <span>云上梵境 · 旧版归档目录</span>
            </div>
            <h1 className="mt-1 text-xl font-bold text-[#2f2018]">历史版本与实验目录</h1>
            <p className="mt-1 text-xs leading-5 text-[#6e5a49]">
              最新正式版 V9.3 全寺三维空间已切换至正式首页（/）。此目录集中归档旧版首页与历代实验场景，供对照回顾。
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#922e25] px-4 py-2.5 text-xs font-bold text-[#fff8eb] hover:bg-[#a9382e]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            返回正式版首页
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LEGACY_VERSIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              className="flex cursor-pointer flex-col items-start justify-between rounded-2xl border border-[#e2d4bd] bg-[#fffaf1] p-4 text-left transition hover:border-[#b88b44] hover:bg-[#fdf5e6]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#39251d]">
                  <Layers className="h-4 w-4 text-[#922e25]" />
                  {item.title}
                </span>
                <span className="rounded bg-[#eadfc9] px-2 py-0.5 text-[10px] font-semibold text-[#5b412e]">
                  {item.version}
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-[#6e5a49]">{item.description}</p>
              <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-[#922e25]">
                <Compass className="h-3.5 w-3.5" />
                <span>进入 {item.path}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-[#e4d8c3] bg-[#faf3e7] px-4 py-3 text-[11px] leading-5 text-[#6e5a49]">
          <button
            type="button"
            onClick={() => navigate("/admin")}
            className="mr-3 inline-flex cursor-pointer items-center gap-1 font-medium text-[#563b2c] hover:text-[#922e25]"
          >
            <ArrowLeft className="h-3 w-3" />
            返回管理后台
          </button>
          注：为保护既有的 154 项 SHA-256 冻结校验与历史资源依赖，底层历史源文件保留在受保护原路径，对外路由与浏览入口已统一归档至本旧版目录。
        </div>
      </div>
    </div>
  );
}
