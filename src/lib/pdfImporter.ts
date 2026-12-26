import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  formatTimestampLabel,
  generateSafeId,
  slugifyVietnamese,
} from './docUtils.ts';
import type {
  RevisionType,
  SampleComment,
  SampleDocument,
  SampleDomain,
  TiptapDoc,
  TiptapNode,
} from '../types.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export const MAX_PDF_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_ORIGINAL_CONTENT_LEN = 30000;
const MAX_TIPTAP_BLOCKS = 400;
const MAX_IMPORTED_COMMENTS = 150;
const MAX_IMPORTED_REVISIONS = 150;

export interface ParsedPdfRevisionDraft {
  revisionType: RevisionType;
  originalText: string;
  suggestedText: string;
  anchorId: string;
  note: string;
}

export interface ParsedPdfDraft {
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  title: string;
  suggestedDomain: SampleDomain;
  originalContent: string;
  annotatedDoc: TiptapDoc;
  comments: SampleComment[];
  revisions: ParsedPdfRevisionDraft[];
  wordCount: number;
  warnings: string[];
  truncated: boolean;
}

export interface DuplicateSampleMatch {
  sample: SampleDocument;
  reasons: string[];
}

interface RawTextItem {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
  height?: number;
}

interface RawAnnotation {
  subtype?: string;
  contents?: string;
  contentsObj?: { str?: string };
  title?: string;
  titleObj?: { str?: string };
  fieldValue?: string;
  modificationDate?: string;
}

function cleanFileNameToTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.pdf$/i, '').trim();
  const normalized = withoutExt.replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return (normalized || 'Bài mẫu PDF mới').slice(0, 200);
}

function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function suggestDomainFromContent(title: string, text: string): SampleDomain {
  const sample = `${title} ${text.slice(0, 2500)}`.toLowerCase();
  const nguVanHints = [
    'ngữ văn',
    'ngu van',
    'nghị luận',
    'nghi luan',
    'văn học',
    'van hoc',
    'tác phẩm',
    'tac pham',
    'tác giả',
    'nhân vật',
    'bài thơ',
    'khổ thơ',
    'đoạn trích',
    'cảm nhận',
  ];
  const ieltsHints = [
    'ielts',
    'task 1',
    'task 2',
    'band score',
    'task response',
    'coherence and cohesion',
    'lexical resource',
    'grammatical range',
    'writing task',
    'on the one hand',
    'on the other hand',
    'in conclusion',
  ];

  const nguVanScore = nguVanHints.reduce((acc, k) => (sample.includes(k) ? acc + 1 : acc), 0);
  const ieltsScore = ieltsHints.reduce((acc, k) => (sample.includes(k) ? acc + 1 : acc), 0);

  if (nguVanScore > ieltsScore && nguVanScore >= 1) return 'ngu-van';
  return 'ielts';
}

function extractParagraphsFromPageItems(items: RawTextItem[]): string[] {
  const lines: Array<{ y: number; text: string; height: number }> = [];
  let currentY: number | null = null;
  let currentHeight = 12;
  let currentParts: string[] = [];

  const flushLine = () => {
    const joined = currentParts.join(' ').replace(/\s{2,}/g, ' ').trim();
    if (joined) {
      lines.push({
        y: currentY ?? 0,
        text: joined,
        height: currentHeight,
      });
    }
    currentParts = [];
  };

  for (const item of items) {
    const raw = typeof item.str === 'string' ? item.str : '';
    const text = raw.replace(/\u0000/g, '').trim();
    const y: number =
      Array.isArray(item.transform) && typeof item.transform[5] === 'number'
        ? item.transform[5]
        : currentY ?? 0;
    const h = typeof item.height === 'number' && item.height > 0 ? item.height : 12;

    if (currentY !== null && Math.abs(y - currentY) > Math.max(3, currentHeight * 0.45)) {
      flushLine();
    }

    currentY = y;
    currentHeight = h;

    if (text) {
      currentParts.push(text);
    }

    if (item.hasEOL) {
      flushLine();
      currentY = null;
    }
  }
  flushLine();

  if (lines.length === 0) return [];

  // Group adjacent lines into paragraphs based on vertical spacing gap
  const paragraphs: string[] = [];
  let buf: string[] = [lines[0].text];
  let prev = lines[0];

  for (let i = 1; i < lines.length; i += 1) {
    const cur = lines[i];
    const gap = Math.abs(prev.y - cur.y);
    const paraThreshold = Math.max(prev.height, cur.height) * 1.65;

    if (gap > paraThreshold) {
      const merged = buf.join(' ').replace(/\s{2,}/g, ' ').trim();
      if (merged) paragraphs.push(merged);
      buf = [cur.text];
    } else {
      buf.push(cur.text);
    }
    prev = cur;
  }

  const last = buf.join(' ').replace(/\s{2,}/g, ' ').trim();
  if (last) paragraphs.push(last);

  return paragraphs;
}

function formatPdfModDate(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  // Format: D:YYYYMMDDHHmmSS...
  const match = raw.match(/D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?/);
  if (!match) return '';
  const [, , month, day, hh, mm] = match;
  if (hh && mm) {
    return `${hh}:${mm} ${Number(day)} thg ${Number(month)}`;
  }
  return `${Number(day)} thg ${Number(month)}`;
}

function buildTiptapDocFromParagraphs(paragraphs: string[]): TiptapDoc {
  const safeParagraphs =
    paragraphs.length > 0
      ? paragraphs.slice(0, MAX_TIPTAP_BLOCKS)
      : ['[File PDF này chưa trích xuất được văn bản tự động — bạn có thể nhập hoặc dán nội dung bài viết trực tiếp tại đây.]'];

  const content: TiptapNode[] = safeParagraphs.map((p) => ({
    type: 'paragraph',
    content: p ? [{ type: 'text', text: p }] : [],
  }));

  return {
    type: 'doc',
    content,
  };
}

export async function parsePdfFile(
  file: File,
  onProgress?: (stage: string, percent: number) => void,
): Promise<ParsedPdfDraft> {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = /\.pdf$/i.test(file.name);
  if (!isPdfMime && !isPdfExt) {
    throw new Error('Vui lòng chọn đúng tệp định dạng PDF (.pdf).');
  }
  if (file.size === 0) {
    throw new Error('Tệp PDF được chọn đang trống (0 byte).');
  }
  if (file.size > MAX_PDF_FILE_BYTES) {
    throw new Error('Tệp PDF quá lớn (tối đa 25 MB). Vui lòng nén nhẹ hoặc chọn tệp khác.');
  }

  onProgress?.('Đang đọc dữ liệu tệp PDF...', 12);
  let arrayBuffer: ArrayBuffer;
  try {
    arrayBuffer = await file.arrayBuffer();
  } catch {
    throw new Error('Không thể đọc dữ liệu từ tệp PDF trên trình duyệt.');
  }

  onProgress?.('Đang mở tài liệu PDF...', 25);
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask;
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      useSystemFonts: true,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('password')) {
      throw new Error('Tệp PDF đang được bảo vệ bằng mật khẩu. Vui lòng mở khóa trước khi nhập.');
    }
    throw new Error('Không thể phân tích tệp PDF. Tệp có thể bị lỗi hoặc không đúng định dạng PDF chuẩn.');
  }

  try {
    const pageCount = pdfDoc.numPages;
    const allParagraphs: string[] = [];
    const comments: SampleComment[] = [];
    const revisions: ParsedPdfRevisionDraft[] = [];
    const warnings: string[] = [];
    const seenComments = new Set<string>();

    let metadataTitle = '';
    try {
      const meta = await pdfDoc.getMetadata();
      const infoTitle = (meta?.info as Record<string, unknown> | undefined)?.Title;
      if (typeof infoTitle === 'string') {
        const cleaned = infoTitle.trim();
        if (cleaned.length >= 3 && cleaned.toLowerCase() !== 'untitled') {
          metadataTitle = cleaned.slice(0, 200);
        }
      }
    } catch {
      // Metadata is optional; fall back to filename
    }

    for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
      const pct = 25 + Math.round((pageNum / Math.max(1, pageCount)) * 55);
      onProgress?.(`Đang trích xuất trang ${pageNum}/${pageCount}...`, pct);

      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageParagraphs = extractParagraphsFromPageItems(
        textContent.items as RawTextItem[],
      );
      allParagraphs.push(...pageParagraphs);

      // Extract embedded PDF annotations/comments if present
      if (comments.length < MAX_IMPORTED_COMMENTS) {
        try {
          const annots = (await page.getAnnotations({ intent: 'display' })) as RawAnnotation[];
          for (const annot of annots) {
            if (comments.length >= MAX_IMPORTED_COMMENTS) break;
            const subtype = (annot.subtype || '').toLowerCase();
            if (subtype === 'link' || subtype === 'widget' || subtype === 'popup') {
              continue;
            }
            const rawBody =
              (typeof annot.contentsObj?.str === 'string' ? annot.contentsObj.str : '') ||
              (typeof annot.contents === 'string' ? annot.contents : '') ||
              (typeof annot.fieldValue === 'string' ? annot.fieldValue : '');
            const content = rawBody.trim();
            if (!content) continue;

            const dedupeKey = `${pageNum}:${subtype}:${content.slice(0, 120)}`;
            if (seenComments.has(dedupeKey)) continue;
            seenComments.add(dedupeKey);

            const author =
              (typeof annot.titleObj?.str === 'string' ? annot.titleObj.str : '') ||
              (typeof annot.title === 'string' ? annot.title : '') ||
              'Miền Từ Hoa';

            const timestampLabel =
              formatPdfModDate(annot.modificationDate) || formatTimestampLabel();

            const cmtId = generateSafeId('cmt');
            comments.push({
              id: cmtId,
              sampleId: '',
              commentKey: '',
              commentType: 'general',
              quotedText: '',
              content: content.slice(0, 5000),
              extraNote: '',
              extraTimestamp: '',
              sourceFootnote: `Trang ${pageNum} (${annot.subtype || 'ghi chú PDF'})`.slice(0, 300),
              author: author.trim().slice(0, 120),
              timestampLabel: timestampLabel.slice(0, 80),
              sortOrder: comments.length + 1,
              needsReview: true,
              ownerId: '',
            });

            if (revisions.length < MAX_IMPORTED_REVISIONS) {
              const revType: RevisionType =
                subtype === 'strikeout'
                  ? 'delete'
                  : subtype === 'highlight' || subtype === 'underline' || subtype === 'squiggly'
                    ? 'highlight'
                    : 'note';
              revisions.push({
                revisionType: revType,
                originalText: '',
                suggestedText: content.slice(0, 3000),
                anchorId: cmtId,
                note: `Trích xuất từ trang ${pageNum} (${file.name})`.slice(0, 1000),
              });
            }
          }
        } catch {
          // Some PDFs omit or have malformed annotation dicts; continue cleanly
        }
      }

      page.cleanup();
    }

    onProgress?.('Đang hoàn tất cấu trúc bài viết...', 90);

    const rawCombined = allParagraphs.join('\n\n').trim();
    const truncated = rawCombined.length > MAX_ORIGINAL_CONTENT_LEN;
    const originalContent = truncated
      ? rawCombined.slice(0, MAX_ORIGINAL_CONTENT_LEN)
      : rawCombined;

    const wordCount = originalContent
      ? originalContent.split(/\s+/).filter(Boolean).length
      : 0;

    if (!originalContent) {
      warnings.push(
        'PDF này không chứa lớp văn bản (có thể là file scan/ảnh). Bạn vẫn có thể lưu thành bản nháp rồi nhập hoặc dán nội dung trong trình soạn thảo.',
      );
    }
    if (truncated) {
      warnings.push(
        `Nội dung dài hơn ${MAX_ORIGINAL_CONTENT_LEN.toLocaleString('vi-VN')} ký tự nên hệ thống tự động lấy phần đầu để khớp giới hạn Firestore.`,
      );
    }
    if (allParagraphs.length > MAX_TIPTAP_BLOCKS) {
      warnings.push(
        `Tài liệu có ${allParagraphs.length} đoạn, trình soạn thảo giữ tối đa ${MAX_TIPTAP_BLOCKS} đoạn đầu tiên.`,
      );
    }

    // Prefer filename when PDF metadata title looks generic (like Microsoft Word / Canva export)
    const genericMeta = /microsoft word|google docs|canva|document|slide|presentation/i.test(
      metadataTitle,
    );
    const title =
      metadataTitle && !genericMeta ? metadataTitle : cleanFileNameToTitle(file.name);

    const suggestedDomain = suggestDomainFromContent(title, originalContent);
    const annotatedDoc = buildTiptapDocFromParagraphs(
      truncated ? originalContent.split(/\n\n+/).filter(Boolean) : allParagraphs,
    );

    if (comments.length > 0) {
      warnings.push(
        `Đã phát hiện ${comments.length} ghi chú/nhận xét nhúng trong PDF và gắn cờ "cần kiểm tra vị trí" để bạn rà soát lại sau khi nhập.`,
      );
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      pageCount,
      title,
      suggestedDomain,
      originalContent,
      annotatedDoc,
      comments,
      revisions,
      wordCount,
      warnings,
      truncated,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export function buildUniqueSlug(
  title: string,
  existingSamples: SampleDocument[],
): string {
  const baseSlug = slugifyVietnamese(title).slice(0, 108);
  const usedSlugs = new Set<string>();
  for (const s of existingSamples) {
    if (s.slug) usedSlugs.add(s.slug.toLowerCase());
    if (Array.isArray(s.previousSlugs)) {
      for (const prev of s.previousSlugs) {
        if (prev) usedSlugs.add(prev.toLowerCase());
      }
    }
  }

  if (!usedSlugs.has(baseSlug)) return baseSlug;

  let counter = 2;
  while (counter < 999) {
    const candidate = `${baseSlug}-${counter}`;
    if (!usedSlugs.has(candidate)) return candidate;
    counter += 1;
  }
  return `${baseSlug}-${Date.now().toString(36)}`;
}

export function findDuplicateSamples(
  parsed: ParsedPdfDraft,
  existingSamples: SampleDocument[],
): DuplicateSampleMatch[] {
  const normalizedNewTitle = normalizeForComparison(parsed.title);
  const normalizedNewFileTitle = normalizeForComparison(
    cleanFileNameToTitle(parsed.fileName),
  );
  const newSlug = slugifyVietnamese(parsed.title);
  const newContentFingerprint = normalizeForComparison(parsed.originalContent).slice(0, 350);
  const matches: DuplicateSampleMatch[] = [];

  for (const sample of existingSamples) {
    const reasons: string[] = [];
    const existingTitleNorm = normalizeForComparison(sample.title || '');
    const existingContentFp = normalizeForComparison(sample.originalContent || '').slice(0, 350);

    if (
      normalizedNewTitle.length >= 4 &&
      existingTitleNorm &&
      (existingTitleNorm === normalizedNewTitle ||
        (normalizedNewFileTitle.length >= 4 &&
          existingTitleNorm === normalizedNewFileTitle))
    ) {
      reasons.push('Trùng tên bài mẫu');
    } else if (sample.slug === newSlug) {
      reasons.push('Trùng đường dẫn (slug)');
    }

    if (
      newContentFingerprint.length >= 100 &&
      existingContentFp.length >= 100 &&
      newContentFingerprint === existingContentFp
    ) {
      reasons.push('Trùng nội dung văn bản');
    }

    if (reasons.length > 0) {
      matches.push({ sample, reasons });
    }
  }

  return matches;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
