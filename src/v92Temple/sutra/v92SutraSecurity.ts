import type {
  SutraFileKind,
  SutraIntegrityStatus,
  SutraOcrStatus,
  SutraPageText,
  SutraTocItem,
} from "./v92SutraTypes";
import {
  SUTRA_MAX_COVER_BYTES,
  SUTRA_MAX_PDF_BYTES,
  SUTRA_MAX_TXT_BYTES,
} from "./v92SutraTypes";

export interface ValidatedSutraUpload {
  ok: boolean;
  error?: string;
  detectedKind?: SutraFileKind;
  sanitizedFileName?: string;
  safeMimeType?: string;
  fileSizeBytes?: number;
  sha256Hex?: string;
  integrityStatus?: SutraIntegrityStatus;
  integrityNote?: string;
  pageCount?: number;
  hasTextLayer?: boolean;
  ocrStatus?: SutraOcrStatus;
  pageTexts?: SutraPageText[];
  fullText?: string;
  toc?: SutraTocItem[];
}

/** Sanitize user-provided filenames (OWASP path-traversal & control-char safe). */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "sutra";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return (cleaned || "sutra").slice(0, 120);
}

/** Compute SHA-256 hex digest using Web Crypto API. */
export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hash = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `len_${buffer.byteLength}_${Date.now().toString(16)}`;
}

function bytesStartWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  // PDF spec allows header "%PDF-" anywhere in the first 1024 bytes
  const limit = Math.min(bytes.length - 5, 1024);
  const sig = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  for (let i = 0; i <= limit; i++) {
    if (bytesStartWith(bytes, sig, i)) return true;
  }
  return false;
}

function detectDisallowedBinarySignature(bytes: Uint8Array): string | null {
  if (bytesStartWith(bytes, [0x4d, 0x5a])) return "可执行文件 (EXE/DLL)";
  if (bytesStartWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) return "可执行文件 (ELF)";
  if (bytesStartWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "压缩包或未授权办公格式 (ZIP/DOCX/JAR)";
  if (bytesStartWith(bytes, [0x52, 0x61, 0x72, 0x21])) return "压缩包 (RAR)";
  if (bytesStartWith(bytes, [0x1f, 0x8b])) return "压缩文件 (GZIP)";
  if (bytesStartWith(bytes, [0xca, 0xfe, 0xba, 0xbe])) return "可执行字节码 (Mach-O/Java)";
  if (bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "图片文件 (PNG)";
  if (bytesStartWith(bytes, [0xff, 0xd8, 0xff])) return "图片文件 (JPEG)";
  return null;
}

function detectMarkupPayload(text: string): string | null {
  const head = text.slice(0, 2048).toLowerCase();
  if (/<script[\s>]/i.test(head)) return "检测到脚本标签 (<script>)，已拦截";
  if (/<!doctype\s+html|<html[\s>]/i.test(head)) return "检测到 HTML 网页内容，请上传纯文本 TXT";
  if (/<svg[\s>]/i.test(head)) return "检测到 SVG 矢量脚本格式，已拦截";
  if (/<\?php/i.test(head)) return "检测到服务端脚本标记 (PHP)，已拦截";
  return null;
}

function decodeTextSafely(buffer: ArrayBuffer): { text: string; encoding: string } {
  const bytes = new Uint8Array(buffer);
  if (bytesStartWith(bytes, [0xef, 0xbb, 0xbf])) {
    return { text: new TextDecoder("utf-8").decode(bytes), encoding: "UTF-8 BOM" };
  }
  if (bytesStartWith(bytes, [0xff, 0xfe])) {
    return { text: new TextDecoder("utf-16le").decode(bytes), encoding: "UTF-16LE" };
  }
  if (bytesStartWith(bytes, [0xfe, 0xff])) {
    return { text: new TextDecoder("utf-16be").decode(bytes), encoding: "UTF-16BE" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch {
    try {
      return { text: new TextDecoder("gb18030", { fatal: true }).decode(bytes), encoding: "GB18030" };
    } catch {
      try {
        return { text: new TextDecoder("big5", { fatal: true }).decode(bytes), encoding: "Big5" };
      } catch {
        return { text: new TextDecoder("gb18030").decode(bytes), encoding: "GB18030" };
      }
    }
  }
}

/** Auto-detect basic chapter headings inside plain TXT sutras for quick TOC navigation. */
export function extractTocFromText(fullText: string): SutraTocItem[] {
  const toc: SutraTocItem[] = [];
  const lines = fullText.split(/\r?\n/);
  let offset = 0;
  const headingRe = /^\s*(第[一二三四五六七八九十百千万零〇\d]+[品卷章回节][^\n]{0,28}|序品|流通分|正宗分|序言|目录)\s*$/;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length >= 2 && trimmed.length <= 32 && headingRe.test(trimmed)) {
      toc.push({
        id: `toc-${toc.length + 1}`,
        title: trimmed,
        charOffset: offset,
      });
      if (toc.length >= 80) break;
    }
    offset += line.length + 1;
  }
  return toc;
}

/**
 * Inspect PDF binary using pdfjs-dist:
 * - verifies it can actually be parsed without corruption
 * - extracts real page count & per-page text layer
 * - flags scanned PDFs lacking a text layer for OCR
 */
export async function inspectPdfBuffer(buffer: ArrayBuffer): Promise<{
  integrityStatus: SutraIntegrityStatus;
  integrityNote: string;
  pageCount: number;
  hasTextLayer: boolean;
  ocrStatus: SutraOcrStatus;
  pageTexts: SutraPageText[];
  fullText: string;
  toc: SutraTocItem[];
}> {
  const bytes = new Uint8Array(buffer);
  const tailStr = new TextDecoder("latin1").decode(bytes.slice(Math.max(0, bytes.length - 1024)));
  const hasEof = tailStr.includes("%%EOF");

  const [pdfjsLib, workerMod] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const doc = await loadingTask.promise;
  try {
    const pageCount = doc.numPages;
    if (!pageCount || pageCount <= 0) {
      throw new Error("PDF 页数为 0");
    }
    const maxExtractPages = Math.min(pageCount, 120);
    const pageTexts: SutraPageText[] = [];
    let totalChars = 0;

    for (let p = 1; p <= maxExtractPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let cur = "";
      for (const item of content.items) {
        if ("str" in item) {
          cur += item.str;
          if (item.hasEOL) {
            if (cur.trim()) lines.push(cur.trim());
            cur = "";
          }
        }
      }
      if (cur.trim()) lines.push(cur.trim());
      const pageText = lines.join("\n").trim();
      totalChars += pageText.replace(/\s+/g, "").length;
      pageTexts.push({ page: p, text: pageText, source: "text-layer" });
    }

    const hasTextLayer = totalChars >= 20;
    const ocrStatus: SutraOcrStatus = hasTextLayer ? "not-needed" : "needed";
    const fullText = pageTexts
      .map((pt) => pt.text)
      .filter(Boolean)
      .join("\n\n");

    const toc: SutraTocItem[] = [];
    try {
      const outline = await doc.getOutline();
      if (Array.isArray(outline) && outline.length > 0) {
        outline.slice(0, 60).forEach((entry, idx) => {
          toc.push({ id: `pdf-toc-${idx + 1}`, title: (entry.title || `章节 ${idx + 1}`).slice(0, 60) });
        });
      }
    } catch {
      // ignore missing outline
    }
    if (toc.length === 0) {
      for (let p = 1; p <= Math.min(pageCount, 20); p++) {
        if (p === 1 || p % 5 === 0) {
          toc.push({ id: `pdf-p-${p}`, title: `第 ${p} 页`, targetPage: p });
        }
      }
    }

    return {
      integrityStatus: hasEof ? "ok" : "warning",
      integrityNote: hasEof
        ? hasTextLayer
          ? `PDF 结构完整，共 ${pageCount} 页（含可搜索文字层）`
          : `PDF 结构完整，共 ${pageCount} 页（扫描版无文字层，需 OCR 文字识别后支持正文搜索）`
        : `PDF 可正常打开（共 ${pageCount} 页），但缺少标准 %%EOF 结束标记`,
      pageCount,
      hasTextLayer,
      ocrStatus,
      pageTexts,
      fullText,
      toc,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Full OWASP-aligned file upload validator for Phase 1 Digital Sutra Library:
 * - Real magic-byte format detection (ignores fake extensions / MIME spoofing)
 * - Disallowed executable / markup / script interception
 * - File size limits (PDF 50MB, TXT 10MB)
 * - Real PDF parse & integrity test
 * - SHA-256 checksum fingerprint
 */
export async function validateAndInspectSutraFile(file: File): Promise<ValidatedSutraUpload> {
  if (!file || file.size === 0) {
    return { ok: false, error: "文件为空，请重新选择有效的 PDF 或 TXT 经书文件。" };
  }

  const sanitizedFileName = sanitizeFileName(file.name);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // 1. Real magic-byte format detection
  if (hasPdfMagicBytes(bytes)) {
    if (file.size > SUTRA_MAX_PDF_BYTES) {
      return { ok: false, error: "PDF 文件不能超过 50MB。" };
    }
    try {
      const sha256Hex = await computeSha256Hex(buffer);
      const pdfInfo = await inspectPdfBuffer(buffer);
      return {
        ok: true,
        detectedKind: "pdf",
        sanitizedFileName,
        safeMimeType: "application/pdf",
        fileSizeBytes: file.size,
        sha256Hex,
        ...pdfInfo,
      };
    } catch (err) {
      const detail = err instanceof Error ? err.message : "结构损坏或受密码保护";
      return {
        ok: false,
        error: `PDF 文件无法正常打开（${detail}），请检查是否损坏或加密。`,
      };
    }
  }

  // 2. Block disguised binaries / archives / images masquerading as .txt
  const badBin = detectDisallowedBinarySignature(bytes);
  if (badBin) {
    return {
      ok: false,
      error: `实际文件格式识别为「${badBin}」，第一阶段仅允许真实的 PDF 与 TXT 文件。`,
    };
  }

  // 3. Validate plain TXT
  if (file.size > SUTRA_MAX_TXT_BYTES) {
    return { ok: false, error: "TXT 文件不能超过 10MB。" };
  }

  // Reject binary NUL bytes (except UTF-16 BOM files)
  const isUtf16 = bytesStartWith(bytes, [0xff, 0xfe]) || bytesStartWith(bytes, [0xfe, 0xff]);
  if (!isUtf16) {
    const sampleLen = Math.min(bytes.length, 8192);
    let nulCount = 0;
    for (let i = 0; i < sampleLen; i++) {
      if (bytes[i] === 0) nulCount++;
    }
    if (nulCount > sampleLen * 0.01) {
      return { ok: false, error: "检测到非纯文本二进制字节，已拦截上传。" };
    }
  }

  const { text, encoding } = decodeTextSafely(buffer);
  const badMarkup = detectMarkupPayload(text);
  if (badMarkup) {
    return { ok: false, error: badMarkup };
  }

  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (normalized.length === 0) {
    return { ok: false, error: "TXT 文本内容为空，无法收录。" };
  }

  const sha256Hex = await computeSha256Hex(buffer);
  const toc = extractTocFromText(normalized);

  return {
    ok: true,
    detectedKind: "txt",
    sanitizedFileName,
    safeMimeType: "text/plain; charset=utf-8",
    fileSizeBytes: file.size,
    sha256Hex,
    integrityStatus: "ok",
    integrityNote: `纯文本校验通过（编码：${encoding}，共 ${normalized.length} 字）`,
    hasTextLayer: true,
    ocrStatus: "not-needed",
    pageTexts: [{ page: 1, text: normalized, source: "text-layer" }],
    fullText: normalized,
    toc,
  };
}

/** Validate cover image strictly by real magic bytes (PNG / JPEG / WebP only; blocks SVG/HTML!). */
export async function validateAndReadCoverImage(
  file: File,
): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  if (!file || file.size === 0) return { ok: false, error: "封面文件为空。" };
  if (file.size > SUTRA_MAX_COVER_BYTES) {
    return { ok: false, error: "封面图片不能超过 3MB。" };
  }
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isPng = bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47]);
  const isJpeg = bytesStartWith(bytes, [0xff, 0xd8, 0xff]);
  const isWebp =
    bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytesStartWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
  if (!isPng && !isJpeg && !isWebp) {
    return { ok: false, error: "仅支持真实的 PNG、JPEG 或 WebP 图片作为封面（已禁止 SVG）。" };
  }
  const mime = isPng ? "image/png" : isJpeg ? "image/jpeg" : "image/webp";
  const blob = new Blob([buf], { type: mime });
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("读取封面失败"));
    reader.readAsDataURL(blob);
  });
  return { ok: true, dataUrl };
}
