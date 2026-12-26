import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildUniqueSlug,
  formatFileSize,
  type DuplicateSampleMatch,
  type ParsedPdfDraft,
} from '../lib/pdfImporter.ts';
import { buildPortalCategories } from '../lib/sampleRepository.ts';
import {
  DOMAIN_LABELS,
  formatVietnamDate,
  type SampleCategory,
  type SampleDocument,
  type SampleDomain,
  type SampleStatus,
} from '../types.ts';

interface PdfImportModalProps {
  parsed: ParsedPdfDraft;
  duplicates: DuplicateSampleMatch[];
  existingSamples: SampleDocument[];
  categories: SampleCategory[];
  importing: boolean;
  progressStage: string;
  progressPercent: number;
  errorMessage: string | null;
  onCancel: () => void;
  onOpenExisting: (sampleId: string) => void;
  onConfirm: (options: {
    title: string;
    slug: string;
    domain: SampleDomain;
    categoryLabel: string;
    status: SampleStatus;
    openAfterImport: boolean;
  }) => void;
}

const STATUS_LABELS: Record<SampleStatus, string> = {
  draft: 'Bản nháp',
  published: 'Đã xuất bản',
  hidden: 'Đang ẩn',
};

export const PdfImportModal: React.FC<PdfImportModalProps> = ({
  parsed,
  duplicates,
  existingSamples,
  categories,
  importing,
  progressStage,
  progressPercent,
  errorMessage,
  onCancel,
  onOpenExisting,
  onConfirm,
}) => {
  const [title, setTitle] = useState(parsed.title);
  const [domain, setDomain] = useState<SampleDomain>(parsed.suggestedDomain);
  const [status, setStatus] = useState<SampleStatus>('draft');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [openAfterImport, setOpenAfterImport] = useState(false);

  const portalCategories = useMemo(
    () => buildPortalCategories(domain, categories, existingSamples),
    [domain, categories, existingSamples],
  );
  const [categoryLabel, setCategoryLabel] = useState(portalCategories[0] || '');

  useEffect(() => {
    if (!portalCategories.includes(categoryLabel)) {
      setCategoryLabel(portalCategories[0] || '');
    }
  }, [portalCategories, categoryLabel]);

  const previewSlug = useMemo(
    () => buildUniqueSlug(title.trim() || parsed.title, existingSamples),
    [title, parsed.title, existingSamples],
  );

  const hasDuplicates = duplicates.length > 0;
  const canSubmit =
    !importing &&
    title.trim().length > 0 &&
    (!hasDuplicates || confirmDuplicate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onConfirm({
      title: title.trim(),
      slug: previewSlug,
      domain,
      categoryLabel: categoryLabel || portalCategories[0] || DOMAIN_LABELS[domain],
      status,
      openAfterImport,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#30342B]/45 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      onClick={() => {
        if (!importing) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-import-modal-title"
        className="glass-paper rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E3E9D6] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E5F2C7] text-[#39732D] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-import-modal-title"
                className="text-lg font-semibold text-[#30342B] leading-snug"
              >
                Nhập bài mẫu mới từ PDF
              </h2>
              <p className="text-xs text-[#73786B] truncate mt-0.5">
                {`${parsed.fileName} · ${formatFileSize(parsed.fileSizeBytes)} · ${parsed.pageCount} trang`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onCancel}
            aria-label="Đóng"
            className="p-1.5 rounded-xl text-[#73786B] hover:bg-white disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Quick extraction summary */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-[#F8F9ED] border border-[#E3E9D6] py-3 px-2">
              <p className="text-[11px] text-[#73786B] mb-0.5">Số trang</p>
              <p className="text-base font-semibold text-[#39732D] tabular-nums">
                {parsed.pageCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8F9ED] border border-[#E3E9D6] py-3 px-2">
              <p className="text-[11px] text-[#73786B] mb-0.5">Số từ trích xuất</p>
              <p className="text-base font-semibold text-[#39732D] tabular-nums">
                {parsed.wordCount.toLocaleString('vi-VN')}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8F9ED] border border-[#E3E9D6] py-3 px-2">
              <p className="text-[11px] text-[#73786B] mb-0.5">Ghi chú PDF</p>
              <p className="text-base font-semibold text-[#39732D] tabular-nums">
                {parsed.comments.length}
              </p>
            </div>
          </div>

          {/* Warnings (scanned PDF, truncation, etc.) */}
          {parsed.warnings.length > 0 && (
            <div className="rounded-2xl bg-[#F7F6E5] border border-[#DFD89C] px-4 py-3 space-y-1.5">
              {parsed.warnings.map((w, idx) => (
                <p key={idx} className="text-xs text-[#6B5A18] flex items-start gap-2 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Duplicate detection warning */}
          {hasDuplicates && (
            <div className="rounded-2xl bg-[#FAF0EE] border border-[#E4CECA] p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-[#854646]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">
                    Phát hiện bài mẫu có thể đã được nhập trước đó
                  </p>
                  <p className="mt-0.5 text-[#854646]/90">
                    Hệ thống sẽ <strong>không ghi đè</strong> bài cũ. Bạn có thể mở bài hiện có hoặc xác nhận tạo một bản sao độc lập mới.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {duplicates.slice(0, 3).map(({ sample, reasons }) => (
                  <div
                    key={sample.id}
                    className="rounded-xl bg-white/90 border border-[#E4CECA] px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#30342B] truncate">
                        {sample.title}
                      </p>
                      <p className="text-[11px] text-[#73786B] mt-0.5">
                        {`${STATUS_LABELS[sample.status]}${
                          formatVietnamDate(sample.createdAt)
                            ? ` · Tạo ${formatVietnamDate(sample.createdAt)}`
                            : ''
                        } · ${reasons.join(', ')}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={() => onOpenExisting(sample.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-[#DCE5CD] text-[#39732D] hover:border-[#39732D] shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Mở bài hiện có</span>
                    </button>
                  </div>
                ))}
              </div>

              <label className="flex items-start gap-2 text-xs text-[#6B3737] cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={confirmDuplicate}
                  disabled={importing}
                  onChange={(e) => setConfirmDuplicate(e.target.checked)}
                  className="mt-0.5 accent-[#854646]"
                />
                <span>
                  Tôi xác nhận vẫn muốn tạo một bài mẫu mới độc lập (ID và đường dẫn riêng, không ghi đè dữ liệu cũ).
                </span>
              </label>
            </div>
          )}

          {/* Editable metadata */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#30342B] mb-1.5">
                Tên bài mẫu mới <span className="text-[#854646]">*</span>
              </label>
              <input
                type="text"
                required
                disabled={importing}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="Ví dụ: IELTS Writing Task 2 — Education vs Moral Values"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none disabled:opacity-60"
              />
              <p className="text-[11px] font-mono text-[#73786B] mt-1 truncate">
                {`Đường dẫn duy nhất: /${domain === 'ngu-van' ? 'ngu-van' : 'ielts-writing'}/samples/${previewSlug}`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#30342B] mb-1.5">
                  Chuyên mục
                </label>
                <select
                  value={domain}
                  disabled={importing}
                  onChange={(e) => setDomain(e.target.value as SampleDomain)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none disabled:opacity-60"
                >
                  <option value="ielts">{DOMAIN_LABELS.ielts}</option>
                  <option value="ngu-van">{DOMAIN_LABELS['ngu-van']}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#30342B] mb-1.5">
                  Loại bài / danh mục
                </label>
                <select
                  value={categoryLabel}
                  disabled={importing}
                  onChange={(e) => setCategoryLabel(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none disabled:opacity-60"
                >
                  {portalCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#30342B] mb-1.5">
                  Trạng thái lưu
                </label>
                <select
                  value={status}
                  disabled={importing}
                  onChange={(e) => setStatus(e.target.value as SampleStatus)}
                  className="w-full px-3 py-2.5 rounded-xl text-xs bg-white border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none disabled:opacity-60"
                >
                  <option value="draft">Bản nháp (khuyên dùng)</option>
                  <option value="published">Xuất bản ngay</option>
                  <option value="hidden">Đang ẩn</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#52574C] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={openAfterImport}
                disabled={importing}
                onChange={(e) => setOpenAfterImport(e.target.checked)}
                className="accent-[#39732D]"
              />
              <span>Mở trình soạn thảo ngay sau khi nhập thành công</span>
            </label>
          </div>

          {/* Content preview excerpt */}
          {parsed.originalContent && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#73786B] mb-1.5">
                Xem nhanh nội dung trích xuất
              </p>
              <div className="rounded-2xl bg-[#F8F9ED] border border-[#E3E9D6] p-3.5 text-xs text-[#52574C] leading-relaxed max-h-32 overflow-y-auto whitespace-pre-line">
                {parsed.originalContent.slice(0, 700)}
                {parsed.originalContent.length > 700 ? '...' : ''}
              </div>
            </div>
          )}

          {/* Error banner */}
          {errorMessage && (
            <div className="rounded-2xl bg-[#FAF0EE] border border-[#E4CECA] text-[#854646] px-4 py-3 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Progress indicator while saving */}
          {importing && (
            <div className="rounded-2xl bg-[#EEF5DE] border border-[#CFE0AE] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#2B5922]">
                <span className="inline-flex items-center gap-2">
                  {progressPercent >= 100 ? (
                    <CheckCircle2 className="w-4 h-4 text-[#39732D]" />
                  ) : (
                    <Loader2 className="w-4 h-4 animate-spin text-[#39732D]" />
                  )}
                  <span>{progressStage || 'Đang lưu bài mẫu lên Firestore...'}</span>
                </span>
                <span className="tabular-nums font-mono">{`${progressPercent}%`}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                <div
                  className="h-full bg-[#39732D] transition-all duration-300 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, progressPercent))}%` }}
                />
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E3E9D6]">
            <button
              type="button"
              disabled={importing}
              onClick={onCancel}
              className="btn-glass px-4 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="btn-forest inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>
                {importing
                  ? 'Đang nhập PDF...'
                  : hasDuplicates
                    ? 'Vẫn tạo bài mẫu mới'
                    : 'Xác nhận nhập PDF'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
