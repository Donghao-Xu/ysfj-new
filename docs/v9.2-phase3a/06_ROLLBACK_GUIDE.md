# 06_ROLLBACK_GUIDE：V9.2 Phase 3A 一键回滚手册

Phase 3A 采用全量隔离设计：所有新增业务与测试均位于独立目录 `src/v92Temple/` 与文档目录 `docs/v9.2-phase3a/`，唯一受控改动文件为 `src/App.tsx` 的 2 处增量追加。若需彻底撤销 Phase 3A，按以下步骤即可在 10 秒内恢复到施工前零改动状态。

---

## 一、受控修改文件精确反向补丁（`src/App.tsx`）

施工前 `src/App.tsx` SHA-256：`30f020a68a2b18b9867239fa4136947d1792ab2bdefafb7d24de100b7157c15b`（`6045` 字节）。

从 `src/App.tsx` 中删除以下两段增量块即可 100% 还原至原始字节：

```diff
--- a/src/App.tsx
+++ b/src/App.tsx
@@ -47,12 +47,6 @@ const V74TemplePage = lazy(() =>
   })),
 );
 
-const V92TempleTestPage = lazy(() =>
-  import("@/v92Temple/ui/V92TempleTestPage").then((m) => ({
-    default: m.V92TempleTestPage,
-  })),
-);
-
 export function App() {
   return (
     <ErrorBoundary>
@@ -160,18 +154,4 @@
                 </Suspense>
               }
             />
-            <Route
-              path="/v92-temple"
-              element={
-                <Suspense
-                  fallback={
-                    <div className="flex min-h-screen items-center justify-center bg-[#f6f1e7] text-xs text-[#922e25]">
-                      正在加载云上梵境 V9.2 Phase 3A 隔离诊断通道…
-                    </div>
-                  }
-                >
-                  <V92TempleTestPage />
-                </Suspense>
-              }
-            />
             <Route path="/sign-in" element={<AuthPage mode="sign-in" />} />
```

---

## 二、目录清理与回滚验证命令

1. 按上方 diff 还原 `src/App.tsx` 后，删除隔离目录：
   ```bash
   rm -rf src/v92Temple
   # 若需同步移除 Phase 3A 验收报告留档，可执行：
   # rm -rf docs/v9.2-phase3a
   ```
2. 核验 `src/App.tsx` SHA-256 恢复至 `30f020a68a2b18b9867239fa4136947d1792ab2bdefafb7d24de100b7157c15b`，并执行：
   ```bash
   npm run lint
   npm run build
   ```
3. 注意：`server.ts`、`package.json`、`tsconfig.json`、`vite.config.ts`、`src/spatial/**`、`src/aiTempleLab/**`、`src/v74Temple/**`、`src/v80*/**`、`src/v82Architecture/**`、`docs/v9.2-new-masterplan/**` 在 Phase 3A 全程均**零改动**，无需回滚。
