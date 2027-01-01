import {
  AlertTriangle,
  BookOpen,
  Check,
  Edit3,
  FileText,
  Headphones,
  ImagePlus,
  Lock,
  Plus,
  RefreshCw,
  ScanText,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { probeAudioDuration } from "../audio/v92AudioStore";
import {
  computeSha256Hex,
  inspectPdfBuffer,
  sanitizeFileName,
  validateAndInspectSutraFile,
  validateAndReadCoverImage,
} from "../sutra/v92SutraSecurity";
import {
  deleteSutraBlob,
  formatSutraDuration,
  formatSutraSize,
  getSutraBlob,
  isSafeSutraAudioUrl,
  loadSutras,
  saveSutraBlob,
  saveSutras,
  subscribeSutraStore,
} from "../sutra/v92SutraStore";
import {
  getTopCategoryMeta,
  SUTRA_CONTENT_TYPES,
  SUTRA_DEITY_LIST,
  SUTRA_PRACTICE_LIST,
  SUTRA_TAXONOMY,
} from "../sutra/v92SutraTaxonomy";
import {
  getSutraCategoryMeta,
  SUTRA_AUDIO_EXTENSIONS,
  SUTRA_CATEGORY_GROUPS,
  SUTRA_CATEGORY_META,
  SUTRA_COVER_PALETTES,
  SUTRA_MAX_AUDIO_BYTES,
  SUTRA_SHELVES,
  type DigitalSutraRecord,
  type SutraCategory,
  type SutraContentType,
  type SutraDeityTag,
  type SutraPageText,
  type SutraPracticeTag,
  type SutraShelfId,
  type SutraTocItem,
  type SutraTopCategoryId,
  type SutraVisibility,
} from "../sutra/v92SutraTypes";

import {
  assertPermission,
  hasPermission,
  recordAuditLog,
  resolveCurrentActor,
} from "../rbac/v92RbacStore";
import type { RbacActorContext } from "../rbac/v92RbacTypes";

interface V92SutraAdminPanelProps {
  theme?: "light" | "dark";
  isAdmin?: boolean;
  actor?: RbacActorContext;
  onClose?: () => void;
}

export function V92SutraAdminPanel({
  theme = "light",
  isAdmin,
  actor,
  onClose,
}: V92SutraAdminPanelProps) {
  const effectiveActor = actor ?? resolveCurrentActor();
  const canUpload = effectiveActor.isSuperAdmin || hasPermission(effectiveActor, "sutra.upload") || Boolean(isAdmin && effectiveActor.role === "super_admin");
  const canEdit = effectiveActor.isSuperAdmin || hasPermission(effectiveActor, "sutra.edit");
  const canPublish = effectiveActor.isSuperAdmin || hasPermission(effectiveActor, "sutra.publish");
  const canDelete = effectiveActor.isSuperAdmin || hasPermission(effectiveActor, "sutra.delete");
  const canOcr = effectiveActor.isSuperAdmin || hasPermission(effectiveActor, "sutra.ocr");
  const isDark = theme === "dark";
  const [sutras, setSutras] = useState<DigitalSutraRecord[]>(() => loadSutras());
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [editing, setEditing] = useState<DigitalSutraRecord | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [ocrTarget, setOcrTarget] = useState<DigitalSutraRecord | null>(null);
  const [ocrPage, setOcrPage] = useState(1);
  const [ocrDraft, setOcrDraft] = useState("");
  const ocrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  // Upload form state
  const [uploadKind, setUploadKind] = useState<"text" | "audio">("text");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [narrator, setNarrator] = useState("");
  const [audioUrlDraft, setAudioUrlDraft] = useState("");
  const [audioTranscript, setAudioTranscript] = useState("");
  const [edition, setEdition] = useState("");
  const [category, setCategory] = useState<SutraCategory>("般若部");
  const [topCategoryId, setTopCategoryId] = useState<SutraTopCategoryId>("01_经藏");
  const [subCategoryId, setSubCategoryId] = useState<string>("般若部");
  const [contentType, setContentType] = useState<SutraContentType>("经典");
  const [dynasty, setDynasty] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [deityTags, setDeityTags] = useState<SutraDeityTag[]>([]);
  const [practiceTags, setPracticeTags] = useState<SutraPracticeTag[]>(["阅读"]);
  const [summary, setSummary] = useState("");
  const [shelfId, setShelfId] = useState<SutraShelfId>("shelf-nw");
  const [shelfSlot, setShelfSlot] = useState("1层甲格");
  const [visibility, setVisibility] = useState<SutraVisibility>("public");
  const [coverPaletteId, setCoverPaletteId] = useState("imperial-gold");
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(undefined);
  const [tocDraftTitle, setTocDraftTitle] = useState("");
  const [tocDraftPage, setTocDraftPage] = useState("");

  const isAcceptedAudioFile = (f: File) => {
    const lower = f.name.toLowerCase();
    return f.type.startsWith("audio/") || SUTRA_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  };

  useEffect(() => {
    return subscribeSutraStore(() => setSutras(loadSutras()));
  }, []);

  // Render scanned PDF page preview inside OCR editor
  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    const renderOcrPage = async () => {
      if (!ocrTarget || ocrTarget.fileKind !== "pdf" || !ocrCanvasRef.current) return;
      const ver =
        ocrTarget.versions.find((v) => v.version === ocrTarget.activeVersion) ??
        ocrTarget.versions[ocrTarget.versions.length - 1];
      const blob = await getSutraBlob(ver?.blobKey || "");
      if (!blob || cancelled) return;
      const buf = await blob.arrayBuffer();
      const [pdfjsLib, workerMod] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      const task = pdfjsLib.getDocument({
        data: new Uint8Array(buf),
        useSystemFonts: true,
      });
      loadingTask = task;
      const doc = await task.promise;
      if (cancelled || !ocrCanvasRef.current) return;
      const safePage = Math.max(1, Math.min(doc.numPages, ocrPage));
      const page = await doc.getPage(safePage);
      const viewport = page.getViewport({ scale: 1.05 });
      const canvas = ocrCanvasRef.current;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    };
    void renderOcrPage().catch(() => {});
    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy().catch(() => {});
    };
  }, [ocrTarget, ocrPage]);

  const showNotice = (text: string, tone: "ok" | "warn" = "ok") => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4200);
  };

  const handleUploadNew = async () => {
    const permCheck = assertPermission(
      effectiveActor,
      "sutra.upload",
      title.trim() || file?.name || "新经书",
      "上传新经书文件",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无上传经书权限。", "warn");
      return;
    }
    if (visibility === "public" && !canPublish) {
      const pubCheck = assertPermission(effectiveActor, "sutra.publish", title.trim() || "新经书", "直接设为公开阅读");
      if (!pubCheck.ok) {
        showNotice("您无「发布/公开经书」权限，请先设为仅管理员可见。", "warn");
        return;
      }
    }
    if (uploadKind === "audio") {
      const cleanUrl = audioUrlDraft.trim();
      if (!file && !cleanUrl) {
        showNotice("请选择音频文件（MP3/WAV/AAC/OGG/M4A）或填写音频链接。", "warn");
        return;
      }
      if (file && !isAcceptedAudioFile(file)) {
        showNotice("仅支持 MP3、WAV、AAC、OGG、M4A 格式音频文件。", "warn");
        return;
      }
      if (file && file.size > SUTRA_MAX_AUDIO_BYTES) {
        showNotice("音频经书文件不能超过 100MB。", "warn");
        return;
      }
      if (!file && !isSafeSutraAudioUrl(cleanUrl)) {
        showNotice("请输入有效的 https://、http:// 或站内 / 开头音频链接。", "warn");
        return;
      }
      setBusy(true);
      try {
        const id = `sutra-audio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const now = Date.now();
        let blobKey = "";
        let sanitizedName = cleanUrl.split("/").pop() || "audio-sutra.mp3";
        let mimeType = "audio/mpeg";
        let fileSizeBytes = 0;
        let sha256Hex = "external-audio-url";
        let durationSec: number | undefined;
        let integrityNote = `音频外链校验通过（${cleanUrl.slice(0, 40)}${cleanUrl.length > 40 ? "…" : ""}）`;

        if (file) {
          blobKey = `${id}@v1`;
          await saveSutraBlob(blobKey, file);
          const buf = await file.arrayBuffer();
          sha256Hex = await computeSha256Hex(buf);
          durationSec = await probeAudioDuration(file);
          sanitizedName = sanitizeFileName(file.name);
          mimeType = file.type || "audio/mpeg";
          fileSizeBytes = file.size;
          integrityNote = `音频文件校验通过（${formatSutraSize(file.size)}${durationSec ? ` · ${formatSutraDuration(durationSec)}` : ""}）`;
        }

        const transcript = audioTranscript.trim();
        const record: DigitalSutraRecord = {
          id,
          title: title.trim() || sanitizedName.replace(/\.[^.]+$/, ""),
          authorOrTranslator: author.trim() || "佚名",
          narrator: narrator.trim() || undefined,
          edition: edition.trim() || "音频诵读版",
          category,
          summary: summary.trim() || "馆藏音频经书。",
          coverPaletteId,
          coverImageDataUrl: coverDataUrl,
          shelfId,
          shelfSlotLabel: shelfSlot.trim() || "1层甲格",
          visibility,
          fileKind: "audio",
          audioUrl: file ? undefined : cleanUrl,
          audioDurationSec: durationSec,
          activeVersion: 1,
          versions: [
            {
              version: 1,
              blobKey,
              fileName: sanitizedName,
              fileKind: "audio",
              mimeType,
              fileSizeBytes,
              sha256Hex,
              integrityStatus: "ok",
              integrityNote,
              audioUrl: file ? undefined : cleanUrl,
              audioDurationSec: durationSec,
              ocrStatus: "not-needed",
              uploadedAt: now,
              uploadedBy: "管理员",
              note: file ? "首次上传音频经书" : "添加音频经书外链",
            },
          ],
          toc: [],
          pageTexts: transcript ? [{ page: 1, text: transcript, source: "text-layer" }] : [],
          fullText: transcript,
          ocrStatus: "not-needed",
          integrityStatus: "ok",
          integrityNote,
          isBuiltin: false,
          createdAt: now,
          updatedAt: now,
          tradition: "汉传佛教",
          topCategoryId,
          subCategoryId,
          contentType,
          dynasty: dynasty.trim() || undefined,
          sourceNote: sourceNote.trim() || undefined,
          deityTags,
          practiceTags,
        };
        saveSutras([record, ...sutras]);
        void recordAuditLog({
          actor: effectiveActor,
          action: "sutra.upload",
          target: record.title,
          summary: `新增音频经书（${file ? formatSutraSize(file.size) : "外链"}）`,
          result: "success",
        });
        setFile(null);
        setTitle("");
        setAuthor("");
        setNarrator("");
        setAudioUrlDraft("");
        setAudioTranscript("");
        setEdition("");
        setSummary("");
        setCoverDataUrl(undefined);
        setShowUpload(false);
        showNotice(`已收录音频经书「${record.title}」。`);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!file) {
      showNotice("请先选择 PDF 或 TXT 格式的经书文件。", "warn");
      return;
    }
    setBusy(true);
    try {
      const check = await validateAndInspectSutraFile(file);
      if (!check.ok || !check.detectedKind) {
        showNotice(check.error || "文件安全校验未通过。", "warn");
        return;
      }
      const id = `sutra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const blobKey = `${id}@v1`;
      await saveSutraBlob(blobKey, file);
      const now = Date.now();
      const record: DigitalSutraRecord = {
        id,
        title: title.trim() || check.sanitizedFileName!.replace(/\.[^.]+$/, ""),
        authorOrTranslator: author.trim() || "佚名",
        edition: edition.trim() || "上传本",
        category,
        summary: summary.trim() || "馆藏数字经典。",
        coverPaletteId,
        coverImageDataUrl: coverDataUrl,
        shelfId,
        shelfSlotLabel: shelfSlot.trim() || "1层甲格",
        visibility,
        fileKind: check.detectedKind,
        activeVersion: 1,
        versions: [
          {
            version: 1,
            blobKey,
            fileName: check.sanitizedFileName!,
            fileKind: check.detectedKind,
            mimeType: check.safeMimeType!,
            fileSizeBytes: check.fileSizeBytes!,
            sha256Hex: check.sha256Hex!,
            integrityStatus: check.integrityStatus!,
            integrityNote: check.integrityNote!,
            pageCount: check.pageCount,
            hasTextLayer: check.hasTextLayer,
            ocrStatus: check.ocrStatus!,
            uploadedAt: now,
            uploadedBy: "管理员",
            note: "首次上传",
          },
        ],
        toc: check.toc ?? [],
        pageTexts: check.pageTexts ?? [],
        fullText: check.fullText ?? "",
        ocrStatus: check.ocrStatus!,
        integrityStatus: check.integrityStatus!,
        integrityNote: check.integrityNote!,
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
        tradition: "汉传佛教",
        topCategoryId,
        subCategoryId,
        contentType,
        dynasty: dynasty.trim() || undefined,
        sourceNote: sourceNote.trim() || undefined,
        deityTags,
        practiceTags,
      };
      saveSutras([record, ...sutras]);
      void recordAuditLog({
        actor: effectiveActor,
        action: "sutra.upload",
        target: record.title,
        summary: `上传经书（${record.fileKind.toUpperCase()}，${formatSutraSize(check.fileSizeBytes || 0)}，SHA-256: ${(check.sha256Hex || "").slice(0, 12)}）`,
        result: "success",
      });
      setFile(null);
      setTitle("");
      setAuthor("");
      setEdition("");
      setSummary("");
      setCoverDataUrl(undefined);
      setShowUpload(false);
      showNotice(`上传成功并通过安全校验：${record.integrityNote}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceVersion = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    const targetId = replacingId;
    setReplacingId(null);
    if (!f || !targetId) return;
    const permCheck = assertPermission(
      effectiveActor,
      "sutra.upload",
      targetId,
      `替换经书版本文件「${f.name}」`,
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无替换经书版本权限。", "warn");
      return;
    }
    setBusy(true);
    try {
      const target = sutras.find((s) => s.id === targetId);
      if (!target) return;
      if (isAcceptedAudioFile(f)) {
        if (f.size > SUTRA_MAX_AUDIO_BYTES) {
          showNotice("音频经书文件不能超过 100MB。", "warn");
          return;
        }
        const nextVersion = Math.max(...target.versions.map((v) => v.version), 0) + 1;
        const blobKey = `${target.id}@v${nextVersion}`;
        await saveSutraBlob(blobKey, f);
        const buf = await f.arrayBuffer();
        const sha256Hex = await computeSha256Hex(buf);
        const durationSec = await probeAudioDuration(f);
        const sanitizedName = sanitizeFileName(f.name);
        const now = Date.now();
        const integrityNote = `音频文件校验通过（${formatSutraSize(f.size)}${durationSec ? ` · ${formatSutraDuration(durationSec)}` : ""}）`;
        const nextRec: DigitalSutraRecord = {
          ...target,
          fileKind: "audio",
          audioUrl: undefined,
          audioDurationSec: durationSec,
          activeVersion: nextVersion,
          versions: [
            ...target.versions,
            {
              version: nextVersion,
              blobKey,
              fileName: sanitizedName,
              fileKind: "audio",
              mimeType: f.type || "audio/mpeg",
              fileSizeBytes: f.size,
              sha256Hex,
              integrityStatus: "ok",
              integrityNote,
              audioDurationSec: durationSec,
              ocrStatus: "not-needed",
              uploadedAt: now,
              uploadedBy: "管理员",
              note: `替换为新音频版本 v${nextVersion}`,
            },
          ],
          integrityStatus: "ok",
          integrityNote,
          updatedAt: now,
        };
        saveSutras(sutras.map((s) => (s.id === target.id ? nextRec : s)));
        showNotice(`已更新音频经书「${target.title}」至 v${nextVersion}。`);
        return;
      }
      const check = await validateAndInspectSutraFile(f);
      if (!check.ok || !check.detectedKind) {
        showNotice(check.error || "替换文件安全校验未通过。", "warn");
        return;
      }
      const nextVersion = Math.max(...target.versions.map((v) => v.version), 0) + 1;
      const blobKey = `${target.id}@v${nextVersion}`;
      await saveSutraBlob(blobKey, f);
      const now = Date.now();
      const nextRec: DigitalSutraRecord = {
        ...target,
        fileKind: check.detectedKind,
        activeVersion: nextVersion,
        versions: [
          ...target.versions,
          {
            version: nextVersion,
            blobKey,
            fileName: check.sanitizedFileName!,
            fileKind: check.detectedKind,
            mimeType: check.safeMimeType!,
            fileSizeBytes: check.fileSizeBytes!,
            sha256Hex: check.sha256Hex!,
            integrityStatus: check.integrityStatus!,
            integrityNote: check.integrityNote!,
            pageCount: check.pageCount,
            hasTextLayer: check.hasTextLayer,
            ocrStatus: check.ocrStatus!,
            uploadedAt: now,
            uploadedBy: "管理员",
            note: `替换为新版本 v${nextVersion}`,
          },
        ],
        toc: check.toc && check.toc.length > 0 ? check.toc : target.toc,
        pageTexts: check.pageTexts ?? [],
        fullText: check.fullText ?? "",
        ocrStatus: check.ocrStatus!,
        integrityStatus: check.integrityStatus!,
        integrityNote: check.integrityNote!,
        updatedAt: now,
      };
      saveSutras(sutras.map((s) => (s.id === target.id ? nextRec : s)));
      void recordAuditLog({
        actor: effectiveActor,
        action: "sutra.upload",
        target: target.title,
        summary: `更新经书至 v${nextVersion}（保留旧版本记录）`,
        result: "success",
      });
      showNotice(`已更新「${target.title}」至 v${nextVersion}，旧版本记录已保留。`);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckIntegrity = async (record: DigitalSutraRecord) => {
    setBusy(true);
    try {
      const ver =
        record.versions.find((v) => v.version === record.activeVersion) ??
        record.versions[record.versions.length - 1];
      if (!ver || !ver.blobKey) {
        if (record.fileKind === "audio" && record.audioUrl) {
          showNotice(
            isSafeSutraAudioUrl(record.audioUrl)
              ? `「${record.title}」为外链音频经书，链接格式有效。`
              : `「${record.title}」音频链接格式异常，请检查。`,
            isSafeSutraAudioUrl(record.audioUrl) ? "ok" : "warn",
          );
          return;
        }
        showNotice(`「${record.title}」为内置文本，结构完好（${record.fullText.length} 字）。`);
        return;
      }
      const blob = await getSutraBlob(ver.blobKey);
      if (!blob) {
        saveSutras(
          sutras.map((s) =>
            s.id === record.id
              ? { ...s, integrityStatus: "corrupted", integrityNote: "文件丢失或无法从存储读取" }
              : s,
          ),
        );
        showNotice(`检查失败：「${record.title}」文件缺失。`, "warn");
        return;
      }
      const buf = await blob.arrayBuffer();
      const sha = await computeSha256Hex(buf);
      if (ver.fileKind === "pdf") {
        const info = await inspectPdfBuffer(buf);
        const matchHash = ver.sha256Hex === sha;
        const note = matchHash
          ? `完整性通过（SHA-256 匹配）· ${info.integrityNote}`
          : `警告：文件校验和发生变化！`;
        saveSutras(
          sutras.map((s) =>
            s.id === record.id
              ? {
                  ...s,
                  integrityStatus: matchHash ? info.integrityStatus : "warning",
                  integrityNote: note,
                }
              : s,
          ),
        );
        showNotice(note, matchHash ? "ok" : "warn");
      } else {
        const matchHash = ver.sha256Hex === sha;
        const kindLabel = ver.fileKind === "audio" ? "音频" : "TXT";
        showNotice(
          matchHash
            ? `「${record.title}」${kindLabel}完整性与 SHA-256 校验通过。`
            : `「${record.title}」警告：${kindLabel}校验和不匹配。`,
          matchHash ? "ok" : "warn",
        );
      }
    } catch {
      showNotice(`「${record.title}」打开失败，文件可能已损坏。`, "warn");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (record: DigitalSutraRecord) => {
    const permCheck = assertPermission(
      effectiveActor,
      "sutra.delete",
      record.title,
      "删除经书及其历史版本",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无删除经书权限。", "warn");
      return;
    }
    for (const v of record.versions) {
      if (v.blobKey) await deleteSutraBlob(v.blobKey);
    }
    saveSutras(sutras.filter((s) => s.id !== record.id));
    void recordAuditLog({
      actor: effectiveActor,
      action: "sutra.delete",
      target: record.title,
      summary: `删除经书（含 ${record.versions.length} 个版本）`,
      result: "success",
    });
    showNotice(`已删除经书「${record.title}」。`);
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    const orig = sutras.find((s) => s.id === editing.id);
    const visChanged = orig && orig.visibility !== editing.visibility;
    const permCheck = assertPermission(
      effectiveActor,
      "sutra.edit",
      editing.title,
      "编辑经书元数据/目录/正文",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无编辑经书权限。", "warn");
      return;
    }
    if (visChanged && !canPublish) {
      const pubCheck = assertPermission(
        effectiveActor,
        "sutra.publish",
        editing.title,
        `变更公开状态为 ${editing.visibility}`,
      );
      if (!pubCheck.ok) {
        showNotice(pubCheck.error || "无发布/公开经书权限。", "warn");
        return;
      }
    }
    if (!editing.title.trim()) {
      showNotice("经书名称不能为空。", "warn");
      return;
    }
    const updated: DigitalSutraRecord = {
      ...editing,
      title: editing.title.trim(),
      pageTexts:
        editing.fileKind === "txt" || editing.fileKind === "audio"
          ? editing.fullText.trim()
            ? [{ page: 1, text: editing.fullText, source: "text-layer" }]
            : []
          : editing.pageTexts,
      updatedAt: Date.now(),
    };
    saveSutras(sutras.map((s) => (s.id === updated.id ? updated : s)));
    void recordAuditLog({
      actor: effectiveActor,
      action: visChanged ? "sutra.publish" : "sutra.edit",
      target: updated.title,
      summary: `编辑经书信息${visChanged ? `（可见权限：${updated.visibility}）` : ""}`,
      result: "success",
    });
    setEditing(null);
    showNotice(`已保存「${updated.title}」的元数据、封面与目录。`);
  };

  const handleSaveOcrPage = () => {
    if (!ocrTarget) return;
    const permCheck = assertPermission(
      effectiveActor,
      "sutra.ocr",
      `${ocrTarget.title} P${ocrPage}`,
      "保存扫描版 PDF OCR 校录文字",
    );
    if (!permCheck.ok) {
      showNotice(permCheck.error || "无 OCR 识别校录权限。", "warn");
      return;
    }
    const nextPages: SutraPageText[] = [...ocrTarget.pageTexts];
    const idx = nextPages.findIndex((p) => p.page === ocrPage);
    if (idx >= 0) {
      nextPages[idx] = { page: ocrPage, text: ocrDraft.trim(), source: "ocr" };
    } else {
      nextPages.push({ page: ocrPage, text: ocrDraft.trim(), source: "ocr" });
      nextPages.sort((a, b) => a.page - b.page);
    }
    const fullText = nextPages
      .map((p) => p.text)
      .filter(Boolean)
      .join("\n\n");
    const hasAnyOcr = fullText.length > 0;
    const updated: DigitalSutraRecord = {
      ...ocrTarget,
      pageTexts: nextPages,
      fullText,
      ocrStatus: hasAnyOcr ? "completed" : "needed",
      integrityNote: hasAnyOcr
        ? `已完成 OCR 文字校录，现已支持全文正文搜索（共 ${fullText.length} 字）`
        : ocrTarget.integrityNote,
      updatedAt: Date.now(),
    };
    saveSutras(sutras.map((s) => (s.id === updated.id ? updated : s)));
    void recordAuditLog({
      actor: effectiveActor,
      action: "sutra.ocr",
      target: `${updated.title} P${ocrPage}`,
      summary: `保存第 ${ocrPage} 页 OCR 文字（累计 ${fullText.length} 字）`,
      result: "success",
    });
    setOcrTarget(updated);
    showNotice(`已保存第 ${ocrPage} 页 OCR 文字识别内容并更新搜索索引。`);
  };

  const handleCoverPick = async (
    e: ChangeEvent<HTMLInputElement>,
    target: "create" | "edit",
  ) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const res = await validateAndReadCoverImage(f);
    if (!res.ok || !res.dataUrl) {
      showNotice(res.error || "封面校验失败。", "warn");
      return;
    }
    if (target === "create") setCoverDataUrl(res.dataUrl);
    else if (editing) setEditing({ ...editing, coverImageDataUrl: res.dataUrl });
    showNotice("封面图片校验通过并已载入。");
  };

  const cardCls = isDark
    ? "border-[#e0b25c]/22 bg-[#1c2620] text-[#f2e6ce]"
    : "border-[#e4d8c3] bg-[#fffaf1] text-[#39251d]";
  const subCls = isDark ? "text-[#b6a88c]" : "text-[#857362]";
  const inputCls = isDark
    ? "w-full rounded-lg border border-[#e0b25c]/25 bg-[#131a16] px-2.5 py-1.5 text-[12px] text-[#f4e7cb]"
    : "w-full rounded-lg border border-[#e4d8c3] bg-[#f6f0e5] px-2.5 py-1.5 text-[12px] text-[#39251d]";
  const idleBtn = isDark
    ? "bg-[#243028] text-[#d5c7ab] hover:bg-[#314035]"
    : "bg-[#eadfc9] text-[#563b2c] hover:bg-[#dfd1b5]";

  return (
    <div className={`space-y-3 ${isDark ? "text-[#f2e6ce]" : "text-[#39251d]"}`}>
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.txt,.mp3,.wav,.aac,.ogg,.m4a"
        className="hidden"
        onChange={handleReplaceVersion}
      />

      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 ${cardCls}`}>
        <div>
          <h2 className="text-[15px] font-bold">数字藏经阁 · 经书管理</h2>
          <p className={`mt-0.5 text-[11px] ${subCls}`}>
            支持文字经书（PDF / TXT）与音频经书（MP3 / WAV / AAC / OGG / M4A 或音频外链），含完整性校验与 OCR 校录。
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canUpload ? (
            <button
              type="button"
              onClick={() => setShowUpload((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold ${
                isDark ? "bg-[#c9953c] text-[#171f1a]" : "bg-[#922e25] text-[#fff8eb]"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              上传经书
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-[#5b241f] px-2.5 py-1 text-[11px] text-[#ffdcd6]">
              <Lock className="h-3 w-3" />
              无上传权限
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`cursor-pointer rounded-lg p-1.5 ${subCls}`}
              aria-label="关闭经书管理"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg px-3.5 py-2 text-[12px] font-medium ${
            notice.tone === "warn"
              ? isDark
                ? "bg-[#5b241f] text-[#ffdcd6]"
                : "bg-[#fee2e2] text-[#991b1b]"
              : isDark
                ? "bg-[#264230] text-[#daf5df]"
                : "bg-[#eadfc9] text-[#39251d]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Upload Form */}
      {showUpload && canUpload && (
        <div className={`space-y-3 rounded-xl border p-4 ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold">
              {uploadKind === "audio"
                ? "收录新音频经书（MP3/WAV/AAC/OGG/M4A ≤ 100MB 或外链）"
                : "上传新文字经书（PDF ≤ 50MB / TXT ≤ 10MB）"}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setUploadKind("text");
                  setFile(null);
                }}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] ${
                  uploadKind === "text"
                    ? isDark
                      ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                      : "bg-[#922e25] font-semibold text-[#fff8eb]"
                    : idleBtn
                }`}
              >
                文字经书 (PDF/TXT)
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadKind("audio");
                  setFile(null);
                }}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] ${
                  uploadKind === "audio"
                    ? isDark
                      ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                      : "bg-[#922e25] font-semibold text-[#fff8eb]"
                    : idleBtn
                }`}
              >
                <Headphones className="h-3 w-3" />
                音频经书
              </button>
            </div>
          </div>

          <label
            className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-4 text-center ${
              isDark
                ? "border-[#e0b25c]/40 bg-[#141c17]"
                : "border-[#c59a53] bg-[#f6f0e5]"
            }`}
          >
            {uploadKind === "audio" ? (
              <Headphones className="h-5 w-5 text-[#c9953c]" />
            ) : (
              <Upload className="h-5 w-5 text-[#c9953c]" />
            )}
            <span className="text-[12px] font-medium">
              {file
                ? file.name
                : uploadKind === "audio"
                  ? "点击选择音频经书文件（MP3 / WAV / AAC / OGG / M4A）"
                  : "点击选择 PDF 或 TXT 经书文件"}
            </span>
            <span className={`text-[10px] ${subCls}`}>
              {uploadKind === "audio"
                ? "音频文件将安全保存至本地藏经库，也可在下方改填外部音频链接"
                : "系统将忽略虚假扩展名，按真实文件头识别格式并自动检测扫描版文字层"}
            </span>
            <input
              type="file"
              accept={uploadKind === "audio" ? ".mp3,.wav,.aac,.ogg,.m4a" : ".pdf,.txt"}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ""));
              }}
            />
          </label>

          {uploadKind === "audio" && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>
                  诵读者 / 演播者（可选）
                </label>
                <input
                  value={narrator}
                  onChange={(e) => setNarrator(e.target.value)}
                  placeholder="例如：寺院早课合唱 / 某法师诵读"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>
                  或填写音频链接（未选择文件时使用）
                </label>
                <input
                  value={audioUrlDraft}
                  onChange={(e) => setAudioUrlDraft(e.target.value)}
                  placeholder="https://example.com/heart-sutra.mp3"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>经书名称</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>作者 / 译者</label>
              <input value={author} onChange={(e) => setAuthor(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>译本说明</label>
              <input value={edition} onChange={(e) => setEdition(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>部类（依《大正藏》及丛林体系）</label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as SutraCategory;
                  setCategory(nextCat);
                  setShelfId(getSutraCategoryMeta(nextCat).defaultShelfId);
                }}
                className={inputCls}
              >
                {SUTRA_CATEGORY_GROUPS.map((group) => (
                  <optgroup key={group} label={`── ${group} ──`}>
                    {SUTRA_CATEGORY_META.filter((m) => m.group === group).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}（{m.examples.slice(0, 18)}{m.examples.length > 18 ? "…" : ""}）
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p className={`mt-1 text-[10px] leading-4 ${subCls}`}>
                {getSutraCategoryMeta(category).group} · {getSutraCategoryMeta(category).examples}
              </p>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>藏经阁书架</label>
              <select
                value={shelfId}
                onChange={(e) => setShelfId(e.target.value as SutraShelfId)}
                className={inputCls}
              >
                {SUTRA_SHELVES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}（{s.subtitle}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>摆放位置（层/格）</label>
              <input value={shelfSlot} onChange={(e) => setShelfSlot(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>可见权限</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as SutraVisibility)}
                className={inputCls}
              >
                <option value="public">公开阅读</option>
                <option value="admin-only">仅管理员可见</option>
              </select>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className={`mb-1 block text-[10px] ${subCls}`}>封面配色</label>
                <select
                  value={coverPaletteId}
                  onChange={(e) => setCoverPaletteId(e.target.value)}
                  className={inputCls}
                >
                  {SUTRA_COVER_PALETTES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] ${idleBtn}`}>
                <ImagePlus className="h-3.5 w-3.5" />
                封面图
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => handleCoverPick(e, "create")}
                />
              </label>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>15大类体系分类（汉传佛教）</label>
              <select
                value={topCategoryId}
                onChange={(e) => {
                  const nextTop = e.target.value as SutraTopCategoryId;
                  const meta = getTopCategoryMeta(nextTop);
                  setTopCategoryId(nextTop);
                  setSubCategoryId(meta.subcategories[0]?.id ?? "");
                  setCategory(meta.defaultLegacyCategory);
                  setShelfId(meta.defaultShelfId);
                }}
                className={inputCls}
              >
                {SUTRA_TAXONOMY.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} {c.label}（{c.subtitle}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>二级子类</label>
              <select
                value={subCategoryId}
                onChange={(e) => setSubCategoryId(e.target.value)}
                className={inputCls}
              >
                {getTopCategoryMeta(topCategoryId).subcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>文献类型（严分经典/赞偈/咒语/注疏）</label>
              <select
                value={contentType}
                onChange={(e) => setContentType(e.target.value as SutraContentType)}
                className={inputCls}
              >
                {SUTRA_CONTENT_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`mb-1 block text-[10px] ${subCls}`}>朝代 / 时期（可选）</label>
              <input
                value={dynasty}
                onChange={(e) => setDynasty(e.target.value)}
                placeholder="例如：唐代 / 后秦 / 近代"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subCls}`}>来源 / 版权说明（可选）</label>
              <input
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                placeholder="例如：大正藏 T251 公版整理 / 已授权现代讲记"
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subCls}`}>关联菩萨佛殿（可多选）</label>
              <div className="flex flex-wrap gap-1">
                {SUTRA_DEITY_LIST.map((d) => {
                  const active = deityTags.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setDeityTags((prev) =>
                          active ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                        )
                      }
                      className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                        active
                          ? isDark
                            ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                            : "bg-[#922e25] font-semibold text-white"
                          : idleBtn
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subCls}`}>修学用途标签（可多选）</label>
              <div className="flex flex-wrap gap-1">
                {SUTRA_PRACTICE_LIST.map((p) => {
                  const active = practiceTags.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setPracticeTags((prev) =>
                          active ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                        )
                      }
                      className={`cursor-pointer rounded px-2 py-0.5 text-[10px] ${
                        active
                          ? isDark
                            ? "bg-[#c9953c] font-semibold text-[#171f1a]"
                            : "bg-[#922e25] font-semibold text-white"
                          : idleBtn
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={`mb-1 block text-[10px] ${subCls}`}>简介</label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className={inputCls}
              />
            </div>
            {uploadKind === "audio" && (
              <div className="sm:col-span-2">
                <label className={`mb-1 block text-[10px] ${subCls}`}>
                  经文对照文本（可选，收听时可同步对照浏览与搜索）
                </label>
                <textarea
                  rows={4}
                  value={audioTranscript}
                  onChange={(e) => setAudioTranscript(e.target.value)}
                  placeholder="在此粘贴经文内容，便于访客边听边看…"
                  className={inputCls}
                />
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleUploadNew}
            className={`w-full cursor-pointer rounded-lg py-2 text-[12px] font-semibold disabled:opacity-50 ${
              isDark ? "bg-[#c9953c] text-[#171f1a]" : "bg-[#922e25] text-[#fff8eb]"
            }`}
          >
            {busy ? "正在校验并收录经书…" : "校验并收录到数字藏经阁"}
          </button>
        </div>
      )}

      {/* Sutra List */}
      <div className="space-y-2">
        {sutras.map((s) => {
          const shelfLabel = SUTRA_SHELVES.find((sh) => sh.id === s.shelfId)?.label ?? s.shelfId;
          return (
            <div key={s.id} className={`rounded-xl border p-3 ${cardCls}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {s.fileKind === "pdf" ? (
                      <FileText className="h-3.5 w-3.5 text-[#c9953c]" />
                    ) : s.fileKind === "audio" ? (
                      <Headphones className="h-3.5 w-3.5 text-[#e8be68]" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 text-[#c9953c]" />
                    )}
                    <span className="text-[13px] font-bold">{s.title}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${idleBtn}`}>
                      {s.category}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        s.fileKind === "audio" ? "bg-[#2e4b37] text-[#e6f6e8]" : idleBtn
                      }`}
                    >
                      {s.fileKind === "audio"
                        ? `音频${s.audioDurationSec ? ` · ${formatSutraDuration(s.audioDurationSec)}` : ""} · v${s.activeVersion}`
                        : `${s.fileKind.toUpperCase()} · v${s.activeVersion}`}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${idleBtn}`}>
                      {shelfLabel} · {s.shelfSlotLabel}
                    </span>
                    {s.visibility === "admin-only" && (
                      <span className="rounded bg-[#5b241f] px-1.5 py-0.5 text-[10px] text-[#ffdcd6]">
                        仅管理员
                      </span>
                    )}
                    {s.ocrStatus === "needed" && (
                      <span className="rounded bg-[#6b4f1d] px-1.5 py-0.5 text-[10px] text-[#fce7b2]">
                        扫描版·待OCR
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] ${subCls}`}>
                    {s.authorOrTranslator}
                    {s.narrator ? ` · 诵读：${s.narrator}` : ""}
                    {" · "}
                    {s.edition} · {formatSutraSize(s.versions[s.versions.length - 1]?.fileSizeBytes ?? 0)}
                  </p>
                  <div className={`flex items-center gap-1 text-[10px] ${subCls}`}>
                    {s.integrityStatus === "ok" ? (
                      <ShieldCheck className="h-3 w-3 text-[#2f855a]" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 text-[#d69e2e]" />
                    )}
                    <span>{s.integrityNote}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCheckIntegrity(s)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] ${idleBtn}`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    检查文件
                  </button>
                  {s.fileKind === "pdf" && canOcr && (
                    <button
                      type="button"
                      onClick={() => {
                        setOcrTarget(s);
                        setOcrPage(1);
                        const existing = s.pageTexts.find((p) => p.page === 1)?.text ?? "";
                        setOcrDraft(existing);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] ${idleBtn}`}
                    >
                      <ScanText className="h-3 w-3" />
                      OCR 校录
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...s, toc: [...s.toc] })}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] ${idleBtn}`}
                    >
                      <Edit3 className="h-3 w-3" />
                      编辑
                    </button>
                  )}
                  {canUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingId(s.id);
                        replaceInputRef.current?.click();
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] ${idleBtn}`}
                    >
                      <RefreshCw className="h-3 w-3" />
                      替换版本
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(s)}
                      className="cursor-pointer rounded p-1 text-[#ef4444] hover:bg-[#ef4444]/15"
                      title="删除经书"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Metadata, Cover, TOC & Body Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className={`max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border p-4 space-y-3 shadow-2xl ${cardCls}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold">编辑经书：{editing.title}</h3>
              <button type="button" onClick={() => setEditing(null)} className={`cursor-pointer p-1 ${subCls}`}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>经书名称</label>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>作者 / 译者</label>
                <input value={editing.authorOrTranslator} onChange={(e) => setEditing({ ...editing, authorOrTranslator: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>译本</label>
                <input value={editing.edition} onChange={(e) => setEditing({ ...editing, edition: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>部类分类</label>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value as SutraCategory })}
                  className={inputCls}
                >
                  {SUTRA_CATEGORY_GROUPS.map((group) => (
                    <optgroup key={group} label={`── ${group} ──`}>
                      {SUTRA_CATEGORY_META.filter((m) => m.group === group).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <p className={`mt-1 text-[10px] leading-4 ${subCls}`}>
                  {getSutraCategoryMeta(editing.category).examples}
                </p>
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>对应书架</label>
                <select value={editing.shelfId} onChange={(e) => setEditing({ ...editing, shelfId: e.target.value as SutraShelfId })} className={inputCls}>
                  {SUTRA_SHELVES.map((s) => <option key={s.id} value={s.id}>{s.label}（{s.subtitle}）</option>)}
                </select>
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>摆放位置</label>
                <input value={editing.shelfSlotLabel} onChange={(e) => setEditing({ ...editing, shelfSlotLabel: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>访问权限</label>
                <select value={editing.visibility} onChange={(e) => setEditing({ ...editing, visibility: e.target.value as SutraVisibility })} className={inputCls}>
                  <option value="public">公开阅读</option>
                  <option value="admin-only">仅管理员可见</option>
                </select>
              </div>
              <div className="flex items-end gap-2">
                <select
                  value={editing.coverPaletteId}
                  onChange={(e) => setEditing({ ...editing, coverPaletteId: e.target.value })}
                  className={inputCls}
                >
                  {SUTRA_COVER_PALETTES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
                <label className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] ${idleBtn}`}>
                  <ImagePlus className="h-3.5 w-3.5" />
                  换封面
                  <input type="file" accept=".png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => handleCoverPick(e, "edit")} />
                </label>
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>15大类体系分类</label>
                <select
                  value={editing.topCategoryId ?? "01_经藏"}
                  onChange={(e) => {
                    const nextTop = e.target.value as SutraTopCategoryId;
                    const meta = getTopCategoryMeta(nextTop);
                    setEditing({
                      ...editing,
                      topCategoryId: nextTop,
                      subCategoryId: meta.subcategories[0]?.id ?? "",
                    });
                  }}
                  className={inputCls}
                >
                  {SUTRA_TAXONOMY.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>文献类型</label>
                <select
                  value={editing.contentType ?? "经典"}
                  onChange={(e) =>
                    setEditing({ ...editing, contentType: e.target.value as SutraContentType })
                  }
                  className={inputCls}
                >
                  {SUTRA_CONTENT_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={`mb-1 block text-[10px] ${subCls}`}>简介</label>
                <textarea rows={2} value={editing.summary} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} className={inputCls} />
              </div>
            </div>

            {/* TOC Editor */}
            <div className="space-y-2 border-t border-[#e0b25c]/18 pt-2">
              <div className="text-[12px] font-semibold">目录管理</div>
              <div className="flex flex-wrap gap-1.5">
                {editing.toc.map((t) => (
                  <span key={t.id} className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] ${idleBtn}`}>
                    {t.title}{t.targetPage ? ` (P${t.targetPage})` : ""}
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, toc: editing.toc.filter((x) => x.id !== t.id) })}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={tocDraftTitle}
                  onChange={(e) => setTocDraftTitle(e.target.value)}
                  placeholder="新增章节标题"
                  className={inputCls}
                />
                <input
                  value={tocDraftPage}
                  onChange={(e) => setTocDraftPage(e.target.value)}
                  placeholder="页码"
                  className="w-20 rounded-lg border border-[#e0b25c]/25 bg-transparent px-2 text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!tocDraftTitle.trim()) return;
                    const item: SutraTocItem = {
                      id: `toc-${Date.now()}`,
                      title: tocDraftTitle.trim(),
                      targetPage: tocDraftPage ? Number(tocDraftPage) : undefined,
                    };
                    setEditing({ ...editing, toc: [...editing.toc, item] });
                    setTocDraftTitle("");
                    setTocDraftPage("");
                  }}
                  className={`shrink-0 cursor-pointer rounded-lg px-3 text-[11px] font-semibold ${idleBtn}`}
                >
                  添加
                </button>
              </div>
            </div>

            {editing.fileKind === "audio" && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className={`mb-1 block text-[10px] ${subCls}`}>诵读者 / 演播者</label>
                  <input
                    value={editing.narrator ?? ""}
                    onChange={(e) => setEditing({ ...editing, narrator: e.target.value || undefined })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[10px] ${subCls}`}>音频链接（仅外链版使用）</label>
                  <input
                    value={editing.audioUrl ?? ""}
                    onChange={(e) => setEditing({ ...editing, audioUrl: e.target.value || undefined })}
                    placeholder="https://..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {(editing.fileKind === "txt" || editing.fileKind === "audio") && (
              <div>
                <label className={`mb-1 block text-[10px] ${subCls}`}>
                  {editing.fileKind === "audio" ? "经文对照文本（可选）" : "经书正文编辑"}
                </label>
                <textarea
                  rows={editing.fileKind === "audio" ? 6 : 8}
                  value={editing.fullText}
                  onChange={(e) => setEditing({ ...editing, fullText: e.target.value })}
                  className={`${inputCls} font-mono leading-5`}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] ${idleBtn}`}>
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-4 py-1.5 text-[12px] font-semibold ${
                  isDark ? "bg-[#c9953c] text-[#171f1a]" : "bg-[#922e25] text-[#fff8eb]"
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scanned PDF OCR Side-by-Side Transcription Editor */}
      {ocrTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border shadow-2xl ${cardCls}`}>
            <div className="flex items-center justify-between border-b border-[#e0b25c]/20 px-4 py-3">
              <div>
                <h3 className="text-[14px] font-bold">扫描版 PDF 文字识别 (OCR) 校录 · {ocrTarget.title}</h3>
                <p className={`text-[10px] ${subCls}`}>
                  左侧查看扫描原图，右侧粘贴或校录该页文字，保存后立即纳入藏经阁全文搜索索引。
                </p>
              </div>
              <button type="button" onClick={() => setOcrTarget(null)} className={`cursor-pointer p-1 ${subCls}`}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 md:grid-cols-2">
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    disabled={ocrPage <= 1}
                    onClick={() => {
                      const nextP = ocrPage - 1;
                      setOcrPage(nextP);
                      setOcrDraft(ocrTarget.pageTexts.find((p) => p.page === nextP)?.text ?? "");
                    }}
                    className={`cursor-pointer rounded px-2 py-1 disabled:opacity-40 ${idleBtn}`}
                  >
                    上一页
                  </button>
                  <span>第 {ocrPage} 页</span>
                  <button
                    type="button"
                    disabled={ocrPage >= (ocrTarget.versions[ocrTarget.versions.length - 1]?.pageCount ?? 1)}
                    onClick={() => {
                      const nextP = ocrPage + 1;
                      setOcrPage(nextP);
                      setOcrDraft(ocrTarget.pageTexts.find((p) => p.page === nextP)?.text ?? "");
                    }}
                    className={`cursor-pointer rounded px-2 py-1 disabled:opacity-40 ${idleBtn}`}
                  >
                    下一页
                  </button>
                </div>
                <canvas ref={ocrCanvasRef} className="max-w-full rounded bg-white shadow" />
              </div>
              <div className="flex flex-col gap-2">
                <textarea
                  value={ocrDraft}
                  onChange={(e) => setOcrDraft(e.target.value)}
                  placeholder="在此录入或粘贴该页 OCR 识别文字…"
                  className={`${inputCls} min-h-[280px] flex-1 leading-6`}
                />
                <button
                  type="button"
                  onClick={handleSaveOcrPage}
                  className={`cursor-pointer rounded-lg py-2 text-[12px] font-semibold ${
                    isDark ? "bg-[#c9953c] text-[#171f1a]" : "bg-[#922e25] text-[#fff8eb]"
                  }`}
                >
                  保存本页文字并更新正文搜索索引
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
