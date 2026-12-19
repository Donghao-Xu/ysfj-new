# 05_FREEZE_PROTECTION_AND_GIT_GATES：自动化防篡改保护与版本门禁说明

- **实现模块**：`src/v92Temple/protection/freezeGuard.ts`
- **基线指纹**：`docs/v9.2-phase3a/BASELINE_SHA256.json`

---

## 一、Git 状态核查说明（无伪造声明）

- 实测命令 `git status` 返回 `fatal: not a git repository (or any of the parent directories): .git`。
- 本工程工作区未初始化 `.git` 版本库，因此 `freezeGuard.ts` 不依赖虚构的 Git 输出，而是同时执行：
  1. 实时检查 `.git` 是否存在（`gitRepositoryAvailable: false`）；
  2. 基于 `BASELINE_SHA256.json`（施工前生成的 `154` 个受保护文件加密指纹清单）执行全量文件树与字节级 SHA-256 校验。

---

## 二、保护边界与检测规则

`runFreezeProtectionCheck()` 对以下 4 项执行零容忍检查（发现任何异常立即返回 `status: "VIOLATION_DETECTED"`，**绝不自动恢复或覆盖掩盖问题**）：

1. **受保护文件篡改检测（`MODIFIED`）**：比对 V7.2/V7.3 冻结文件（`24` 个）、V7.4/V8.0/V8.2 受保护文件（`83` 个）、显式核心文件与配置（`20` 个，含 `server.ts`、`src/spatial/spatialGroundDetector.ts`、`package.json`、`tsconfig.json`、`vite.config.ts` 等）以及 V9.2 Phase 2 与冻结基准数据集（`27` 个）共计 `154` 个文件的当前 SHA-256。
2. **受保护文件缺失或重命名检测（`DELETED`）**：任意基线受保护文件从磁盘消失即报错阻断。
3. **受保护目录内未授权新增文件检测（`UNAUTHORIZED_ADDED`）**：递归扫描 `src/aiTempleLab`、`src/v74Temple`、`src/v80*`、`src/v82Architecture`、`src/spatial` 及所有冻结文档目录，发现不在基线清单中的新增文件即报错阻断。
4. **受控文件 `src/App.tsx` 既有路由零回归校验（`ROUTE_REGRESSION`）**：比对施工前后 `src/App.tsx` 指纹变化，同时校验 `/`、`/worlds*`、`/spatial-lab`、`/temple-spatial`、`/temple-lab`、`/ai-temple-lab`、`/v74-temple`、`/v80-temple` 全部保留且新增 `/v92-temple`。
