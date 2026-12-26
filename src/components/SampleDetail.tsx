import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  MessageSquare,
  Share2,
  X,
} from 'lucide-react';
import { getAnchoredCommentIds } from '../lib/docUtils.ts';
import {
  DOMAIN_LABELS,
  formatVietnamDate,
  getGalleryPath,
  getPortalPath,
  getSamplePath,
  isSafeImageSrc,
  resolveCategoryLabel,
  resolveSampleDomain,
  shouldShowScores,
  type SampleComment,
  type SampleDocument,
} from '../types.ts';
import { EssayRenderer } from './EssayRenderer.tsx';

interface SampleDetailProps {
  sample: SampleDocument;
  comments: SampleComment[];
  isPreview?: boolean;
  onBack?: () => void;
  backLabel?: string;
}

function sanitizeDisplayTitle(
  value: string | undefined,
  fallback: string,
  legacyPatterns: string[],
  isPreview: boolean,
): string {
  const raw = (value || '').trim();
  if (!raw) return fallback;
  if (!isPreview && legacyPatterns.some((p) => raw.toLowerCase().includes(p.toLowerCase()))) {
    return fallback;
  }
  return raw;
}

export const SampleDetail: React.FC<SampleDetailProps> = ({
  sample,
  comments,
  isPreview = false,
  onBack,
  backLabel,
}) => {
  const [viewMode, setViewMode] = useState<'tracked' | 'clean'>('tracked');
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [mobileSheetCommentId, setMobileSheetCommentId] = useState<string | null>(null);
  const [showGapDetails, setShowGapDetails] = useState(isPreview);
  const [copiedLink, setCopiedLink] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const essayContainerRef = useRef<HTMLDivElement>(null);
  const commentCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const domain = resolveSampleDomain(sample);
  const isLiterature = domain === 'ngu-van';
  const domainLabel = DOMAIN_LABELS[domain];
  const categoryLabel = resolveCategoryLabel(sample);
  const showScores = shouldShowScores(sample);
  const hasOverallScore = showScores && Boolean((sample.overallScore || '').trim());
  const pubDate = formatVietnamDate(sample.publishedAt ?? sample.createdAt);
  const showCover = !coverFailed && isSafeImageSrc(sample.coverImage);

  const cleanSubtitle = sanitizeDisplayTitle(
    sample.subtitle,
    'Điểm số, đề xuất chỉnh sửa và nhận xét chi tiết',
    ['(màu xanh)', 'khung nhận xét chi tiết bên lề phải'],
    isPreview,
  );
  const cleanEssayHeading = sanitizeDisplayTitle(
    sample.essaySectionTitle,
    'Nội dung bài viết',
    ['google docs', 'sửa trực tiếp & nhận xét xanh lá', 'nhận xét xanh lá'],
    isPreview,
  );
  const cleanCommentsHeading = sanitizeDisplayTitle(
    sample.commentsSectionTitle,
    'Nhận xét & đề xuất',
    ['(từ hoa miên)'],
    isPreview,
  );
  const cleanFootnotesHeading = sanitizeDisplayTitle(
    sample.footnotesBoxTitle,
    'Ghi chú chi tiết',
    ['từ tài liệu gốc'],
    isPreview,
  );
  const cleanFooterNote = sanitizeDisplayTitle(
    sample.footerNote,
    'Miền Từ Hoa — Writing Showcase',
    ['bố cục tham khảo', 'ielts writing showcase', 'miền tử hoa'],
    isPreview,
  );

  const anchoredIds = useMemo(
    () => getAnchoredCommentIds(sample.annotatedDoc),
    [sample.annotatedDoc],
  );

  const sortedScores = useMemo(
    () =>
      [...(sample.scores || [])].sort(
        (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
      ),
    [sample.scores],
  );

  const criteriaTiles = useMemo(
    () =>
      sortedScores.filter(
        (row) =>
          !row.criterion.toLowerCase().includes('total') &&
          !row.criterion.toLowerCase().includes('overall'),
      ),
    [sortedScores],
  );

  const hasAnyBandScore = useMemo(
    () => sortedScores.some((row) => Boolean((row.bandScore || '').trim())),
    [sortedScores],
  );

  const mainComments = useMemo(
    () =>
      comments
        .filter((c) => c.commentType !== 'footnote')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [comments],
  );

  const footnoteComments = useMemo(
    () =>
      comments
        .filter((c) => c.commentType === 'footnote')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [comments],
  );

  const commentById = useMemo(() => {
    const map = new Map<string, SampleComment>();
    comments.forEach((c) => map.set(c.id, c));
    return map;
  }, [comments]);

  const handleSelectCommentFromEssay = (commentId: string) => {
    setActiveCommentId(commentId);
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (isMobile) {
      setMobileSheetCommentId(commentId);
      return;
    }
    const cardEl = commentCardRefs.current.get(commentId);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleSelectCommentFromSidebar = (commentId: string) => {
    setActiveCommentId(commentId);
    if (viewMode === 'clean') {
      setViewMode('tracked');
    }
    requestAnimationFrame(() => {
      const container = essayContainerRef.current;
      if (!container) return;
      const target = container.querySelector<HTMLElement>(
        `[data-comment-id="${CSS.escape(commentId)}"]`,
      );
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${getSamplePath(sample)}`
      : getSamplePath(sample);
  const facebookShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl,
  )}`;
  const supportsWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleNativeShare = async () => {
    if (!supportsWebShare) return;
    try {
      await navigator.share({
        title: sample.title,
        text: sample.shortDescription || sample.subtitle || '',
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  useEffect(() => {
    if (!mobileSheetCommentId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetCommentId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSheetCommentId]);

  const activeMobileComment = mobileSheetCommentId
    ? commentById.get(mobileSheetCommentId) ?? null
    : null;

  const overallSummaryText = (sample.overallSummary || '').trim();
  const resolvedBackLabel = backLabel || `Thư viện ${domainLabel}`;

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-7 sm:pt-9 pb-20 page-reveal">
      {/* Top Breadcrumb + Utility Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="min-w-0">
          {!isPreview ? (
            <nav
              aria-label="Breadcrumb"
              className="text-xs text-[#73786B] flex flex-wrap items-center gap-2"
            >
              <Link to="/" className="hover:text-[#39732D] transition-colors">
                Trang chủ
              </Link>
              <span aria-hidden="true">/</span>
              <Link
                to={getPortalPath(domain)}
                className="hover:text-[#39732D] transition-colors"
              >
                {domainLabel}
              </Link>
              <span aria-hidden="true">/</span>
              <Link
                to={getGalleryPath(domain)}
                className="hover:text-[#39732D] transition-colors"
              >
                Bài mẫu
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-[#39732D] font-medium truncate max-w-[260px] sm:max-w-[380px]">
                {sample.title}
              </span>
            </nav>
          ) : (
            onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 text-sm text-[#52574C] hover:text-[#39732D] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{resolvedBackLabel}</span>
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPreview && (
            <span className="note-sunlight rounded-xl px-3 py-1 text-xs font-medium text-[#6B5416]">
              Chế độ xem trước — phản ánh cả thay đổi chưa lưu
            </span>
          )}
          {!isPreview && (
            <>
              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#39732D]" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Sao chép link</span>
                  </>
                )}
              </button>
              <a
                href={facebookShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap"
              >
                <span>Facebook</span>
              </a>
              {supportsWebShare && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="btn-glass inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Chia sẻ</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* SECTION 1 — OVERVIEW & EVALUATION (Tailored IELTS Academic vs Literature Editorial) */}
      <section id="score-overview" className="space-y-6 pb-10 border-b border-[#E3E9D6]">
        <div
          className={`rounded-3xl overflow-hidden border ${
            isLiterature
              ? 'bg-[#FCFCF5]/95 border-[#DCE5CD] shadow-[0_12px_30px_-12px_rgba(57,115,45,0.09)]'
              : 'glass-surface border-white/90'
          }`}
        >
          {showCover && sample.coverImage && (
            <div className="aspect-[21/9] max-h-[340px] w-full overflow-hidden bg-[#EEF1E4]">
              <img
                src={sample.coverImage}
                alt={sample.title}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="w-full h-full object-cover block"
              />
            </div>
          )}

          <div className="p-6 sm:p-8 lg:p-10 flex flex-col gap-6">
            <div
              className={`pb-5 border-b border-[#E3E9D6] flex flex-col ${
                isLiterature ? 'gap-3' : 'sm:flex-row sm:items-start justify-between gap-4'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-2.5">
                  <span className="font-semibold text-[#39732D]">{domainLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{categoryLabel}</span>
                  {pubDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{pubDate}</span>
                    </>
                  )}
                  {sample.topicTags && sample.topicTags.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{sample.topicTags.join(', ')}</span>
                    </>
                  )}
                </div>
                <h1
                  className={`font-semibold text-[#39732D] leading-[1.16] ${
                    isLiterature
                      ? 'font-serif text-[clamp(1.8rem,3.2vw,2.6rem)]'
                      : 'text-[clamp(1.6rem,2.6vw,2.15rem)] tracking-tight'
                  }`}
                  style={{ textWrap: 'balance' }}
                >
                  {sample.title}
                </h1>
                {cleanSubtitle && (
                  <p
                    className={`text-sm sm:text-[15px] text-[#52574C] mt-2 leading-relaxed max-w-[66ch] ${
                      isLiterature ? 'font-serif italic' : ''
                    }`}
                  >
                    {cleanSubtitle}
                  </p>
                )}
              </div>

              {!isLiterature && hasOverallScore && (
                <div className="shrink-0 sm:text-right">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#73786B]">
                    Overall Band
                  </p>
                  <p className="font-mono text-3xl sm:text-[2.2rem] font-semibold text-[#39732D] tabular-nums leading-tight">
                    {sample.overallScore}
                  </p>
                </div>
              )}
            </div>

            {/* Quick Score Summary Strip — only when scores enabled */}
            {showScores && (criteriaTiles.length > 0 || hasOverallScore) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {criteriaTiles.slice(0, hasOverallScore ? 4 : 5).map((row) => (
                  <div
                    key={`tile-${row.id}`}
                    className={`rounded-2xl px-3 py-3.5 text-center border ${
                      isLiterature
                        ? 'bg-white/85 border-[#DCE5CD]'
                        : 'bg-white/95 border-[#DCE9B4]'
                    }`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#73786B] truncate">
                      {row.criterion}
                    </p>
                    {row.bandScore && (
                      <p className="font-mono text-xl sm:text-2xl font-semibold text-[#39732D] tabular-nums mt-0.5">
                        {row.bandScore}
                      </p>
                    )}
                  </div>
                ))}
                {hasOverallScore && (
                  <div className="col-span-2 sm:col-span-1 rounded-2xl px-3 py-3.5 text-center bg-gradient-to-br from-[#39732D] to-[#2B5922] text-white flex flex-col justify-center">
                    <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#DCE9B4]">
                      {isLiterature ? 'Tổng kết' : 'Overall'}
                    </p>
                    <p className="font-mono text-xl sm:text-2xl font-semibold tabular-nums mt-0.5">
                      {sample.overallScore}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Optional Overall Summary */}
            {overallSummaryText && (
              <div className="note-botanical rounded-2xl px-5 py-4">
                <p className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#2B5922] mb-1.5">
                  Nhận xét tổng quan
                </p>
                <p className="text-sm leading-[1.72] text-[#30342B] whitespace-pre-wrap">
                  {overallSummaryText}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Flexible Rubric Table — hidden if scores disabled or empty */}
        {showScores && sortedScores.length > 0 && (
          <div className="glass-paper rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="bg-gradient-to-r from-[#39732D] to-[#2F6425] text-white">
                    <th className="py-3.5 px-6 text-xs font-semibold tracking-[0.04em] w-[170px]">
                      Tiêu chí
                    </th>
                    {hasAnyBandScore && (
                      <th className="py-3.5 px-4 text-xs font-semibold tracking-[0.04em] text-center w-[130px]">
                        {isLiterature ? 'Điểm' : 'Band Score'}
                      </th>
                    )}
                    <th className="py-3.5 px-6 text-xs font-semibold tracking-[0.04em]">
                      Nhận xét chi tiết từ người chấm
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedScores.map((row, idx) => {
                    const isTotal =
                      row.criterion.toLowerCase().includes('total') ||
                      row.criterion.toLowerCase().includes('overall') ||
                      (idx === 0 && hasOverallScore);
                    return (
                      <tr
                        key={row.id || idx}
                        className={`border-t border-[#E3E9D6] ${
                          isTotal ? 'bg-[#E5F2C7]/45' : 'bg-white'
                        }`}
                      >
                        <td className="py-4 px-6 text-sm font-semibold text-[#30342B] align-top">
                          {row.criterion}
                        </td>
                        {hasAnyBandScore && (
                          <td className="py-4 px-4 text-center align-top">
                            <span className="font-mono text-[15px] font-semibold text-[#39732D] tabular-nums whitespace-nowrap">
                              {row.bandScore || '—'}
                            </span>
                          </td>
                        )}
                        <td className="py-4 px-6 text-sm leading-[1.72] text-[#30342B] whitespace-pre-wrap align-top">
                          {row.feedback}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Prompt Box (clean hairline border, zero thick left stripe) */}
        {sample.prompt && (
          <div
            className={`rounded-2xl px-6 py-5 border ${
              isLiterature
                ? 'bg-[#FCFCF5] border-[#DCE5CD]'
                : 'glass-paper border-[#E3E9D6]'
            }`}
          >
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#39732D] mb-2">
              {sample.promptLabel || 'Đề bài'}
            </p>
            <p
              className={`font-serif text-[15.5px] leading-[1.8] text-[#30342B] ${
                isLiterature ? 'italic' : ''
              }`}
            >
              {sample.prompt}
            </p>
          </div>
        )}
      </section>

      {/* Admin Preview Only: Review Gap Flag (never shown on Public View) */}
      {isPreview && sample.hasReviewGaps && sample.reviewGapNote && (
        <div className="mt-7 note-sunlight rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowGapDetails((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#6B5416]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Ghi chú kiểm tra nội bộ (chỉ hiển thị trong chế độ quản trị / xem trước)
              </span>
            </span>
            {showGapDetails ? (
              <ChevronUp className="w-4 h-4 text-[#6B5416] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#6B5416] shrink-0" />
            )}
          </button>
          {showGapDetails && (
            <div className="px-5 pb-4 pt-2 text-xs leading-relaxed text-[#5F4B16] border-t border-[#DCD59A]/60">
              {sample.reviewGapNote}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2 — DETAILED MARKING */}
      <section id="detailed-marking" className="pt-9">
        {/* Reading Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-7 border-b border-[#E3E9D6]">
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white/75 backdrop-blur-md border border-[#CBD8B4]/75 self-start">
            <button
              type="button"
              onClick={() => setViewMode('tracked')}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'tracked'
                  ? 'bg-[#39732D] text-white shadow-xs'
                  : 'text-[#52574C] hover:text-[#39732D] hover:bg-white/80'
              }`}
            >
              Bản sửa chi tiết
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('clean');
                setActiveCommentId(null);
              }}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'clean'
                  ? 'bg-[#39732D] text-white shadow-xs'
                  : 'text-[#52574C] hover:text-[#39732D] hover:bg-white/80'
              }`}
            >
              Bản đọc sạch
            </button>
          </div>

          {viewMode === 'tracked' ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#52574C]">
              <span className="inline-flex items-center gap-1.5">
                <span className="mark-insert text-[11px]">Từ thêm</span>
                <span>Đề xuất sửa</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="mark-delete text-[11px]">Từ cũ</span>
                <span>Lược bỏ</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="mark-highlight text-[11px]">Cụm từ</span>
                <span>Cần lưu ý</span>
              </span>
            </div>
          ) : (
            <p className="text-xs text-[#73786B]">
              Đang hiển thị bản đọc liền mạch đã áp dụng các đề xuất thay thế.
            </p>
          )}
        </div>

        {/* Two-Column Interactive Workspace */}
        <div
          className={`grid grid-cols-1 gap-7 items-start ${
            viewMode === 'tracked'
              ? 'lg:grid-cols-[minmax(0,1.58fr)_minmax(310px,0.92fr)]'
              : 'max-w-[780px] mx-auto'
          }`}
        >
          {/* LEFT COLUMN — ESSAY */}
          <div
            className={`rounded-3xl p-6 sm:p-9 lg:p-10 border ${
              isLiterature
                ? 'bg-[#FCFCF5] border-[#DCE5CD] shadow-[0_10px_28px_-12px_rgba(57,115,45,0.07)]'
                : 'glass-paper border-[#E3E9D6]'
            }`}
          >
            <h2 className="text-[11px] font-semibold tracking-[0.09em] uppercase text-[#73786B] pb-3.5 mb-6 border-b border-[#E3E9D6]">
              {cleanEssayHeading}
            </h2>

            <div
              ref={essayContainerRef}
              onClick={() => setActiveCommentId(null)}
            >
              <EssayRenderer
                doc={sample.annotatedDoc}
                cleanMode={viewMode === 'clean'}
                activeCommentId={activeCommentId}
                onSelectComment={handleSelectCommentFromEssay}
              />
            </div>

            {viewMode === 'tracked' && (
              <p className="mt-8 pt-4 border-t border-[#E3E9D6] text-xs text-[#73786B] lg:hidden flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Chạm vào vùng highlight hoặc ký hiệu [a], [b], [c] để mở nhận xét tương ứng.</span>
              </p>
            )}
          </div>

          {/* RIGHT COLUMN — REVIEW & SUGGESTIONS */}
          {viewMode === 'tracked' && (
            <aside
              aria-label="Nhận xét và đề xuất"
              className="space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1"
            >
              <h2 className="text-[11px] font-semibold tracking-[0.09em] uppercase text-[#39732D] pb-3 border-b border-[#CBD8B4]">
                {cleanCommentsHeading}
              </h2>

              {mainComments.length === 0 && footnoteComments.length === 0 && (
                <div className="glass-surface rounded-2xl p-5 text-sm text-[#73786B]">
                  Chưa có nhận xét nào cho bài viết này.
                </div>
              )}

              {mainComments.map((cmt) => {
                const isActive = activeCommentId === cmt.id;
                const isLinked = anchoredIds.has(cmt.id);
                const showSourceFootnote =
                  isPreview &&
                  Boolean(cmt.sourceFootnote) &&
                  !cmt.sourceFootnote.toLowerCase().includes('đã sao chép');
                return (
                  <div
                    key={cmt.id}
                    ref={(el) => {
                      if (el) commentCardRefs.current.set(cmt.id, el);
                      else commentCardRefs.current.delete(cmt.id);
                    }}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectCommentFromSidebar(cmt.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectCommentFromSidebar(cmt.id);
                      }
                    }}
                    className={`rounded-2xl border p-5 text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#82661A] bg-[#F6F8DC] shadow-sm ring-1 ring-[#82661A]/25'
                        : 'glass-surface border-[#CBD8B4]/80 hover:border-[#91CC35]'
                    }`}
                  >
                    {(sample.showCommentAuthor || sample.showCommentTimestamp) && (
                      <div className="flex items-baseline justify-between gap-3 mb-2">
                        <span className="text-[13px] font-semibold text-[#39732D]">
                          {sample.showCommentAuthor ? cmt.author || 'Người chấm' : ''}
                        </span>
                        {sample.showCommentTimestamp && cmt.timestampLabel && (
                          <span className="font-mono text-[11px] text-[#73786B] tabular-nums shrink-0">
                            {cmt.timestampLabel}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-[13.5px] leading-[1.68] text-[#30342B] whitespace-pre-wrap">
                      {cmt.content}
                    </p>

                    {cmt.extraNote && (
                      <div className="mt-3 pt-3 border-t border-[#E3E9D6]">
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          {sample.showCommentAuthor && (
                            <span className="text-[12px] font-semibold text-[#39732D]">
                              {cmt.author || 'Người chấm'}
                            </span>
                          )}
                          {sample.showCommentTimestamp && cmt.extraTimestamp && (
                            <span className="font-mono text-[11px] text-[#73786B] tabular-nums shrink-0">
                              {cmt.extraTimestamp}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] leading-[1.6] text-[#52574C]">
                          {cmt.extraNote}
                        </p>
                      </div>
                    )}

                    {cmt.quotedText && (
                      <p className="mt-3 text-xs italic text-[#73786B] leading-relaxed">
                        {cmt.commentType === 'general'
                          ? `Nhận xét chung · ${cmt.quotedText}`
                          : `Ghi chú cho vùng liên kết: “${cmt.quotedText}”`}
                      </p>
                    )}

                    {showSourceFootnote && (
                      <p className="mt-3 pt-2 border-t border-[#E3E9D6] text-[11px] italic text-[#73786B]">
                        {cmt.sourceFootnote}
                      </p>
                    )}

                    {!isLinked && cmt.commentType === 'general' && (
                      <p className="mt-2.5 text-[11px] text-[#73786B]">
                        Nhận xét tổng quát
                      </p>
                    )}
                  </div>
                );
              })}

              {/* Small Notes [a] – [f] Box */}
              {footnoteComments.length > 0 && (
                <div className="note-botanical rounded-2xl p-5 mt-5">
                  <h3 className="text-[13px] font-semibold text-[#39732D] mb-3.5">
                    {cleanFootnotesHeading}
                  </h3>
                  <ul className="space-y-2.5">
                    {footnoteComments.map((note) => {
                      const isActive = activeCommentId === note.id;
                      const isAnchored = anchoredIds.has(note.id);
                      return (
                        <li
                          key={note.id}
                          ref={(el) => {
                            if (el) {
                              commentCardRefs.current.set(
                                note.id,
                                el as unknown as HTMLDivElement,
                              );
                            } else {
                              commentCardRefs.current.delete(note.id);
                            }
                          }}
                          onClick={() => {
                            if (isAnchored) {
                              handleSelectCommentFromSidebar(note.id);
                            } else {
                              setActiveCommentId(note.id);
                            }
                          }}
                          className={`text-[12.5px] leading-[1.62] text-[#30342B] p-2 -mx-2 rounded-xl transition-colors ${
                            isAnchored ? 'cursor-pointer hover:bg-white/75' : ''
                          } ${isActive ? 'bg-[#F6F8DC] ring-1 ring-[#82661A]/40' : ''}`}
                        >
                          <div className="flex items-start gap-2">
                            <span className="font-mono font-semibold text-[#39732D] shrink-0">
                              {note.commentKey || '•'}
                            </span>
                            <div>
                              <span>{note.content}</span>
                              {isPreview && note.needsReview && (
                                <span className="block text-[11px] text-[#82661A] mt-0.5">
                                  Chưa gắn vị trí trong bài viết (cần kiểm tra khi biên tập)
                                </span>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </aside>
          )}
        </div>
      </section>

      {/* Bottom Return Bar + Quiet Editorial Meta */}
      <div className="mt-14 pt-6 border-t border-[#E3E9D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#73786B]">
        <div className="flex flex-wrap items-center gap-4">
          {!isPreview ? (
            <Link
              to={getGalleryPath(domain)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#39732D] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{`Quay lại ${resolvedBackLabel}`}</span>
            </Link>
          ) : (
            <span>{cleanFooterNote}</span>
          )}
        </div>
        <span className="font-mono tabular-nums">
          {hasOverallScore
            ? `${domainLabel} · ${categoryLabel} · ${isLiterature ? sample.overallScore : `Band ${sample.overallScore}`}`
            : `${domainLabel} · ${categoryLabel}`}
        </span>
      </div>

      {/* Mobile Bottom Sheet for Tapped Anchored Comments */}
      {activeMobileComment && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-[#30342B]/35 backdrop-blur-[2px]"
          onClick={() => setMobileSheetCommentId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết nhận xét"
            className="w-full bg-white rounded-t-3xl border-t border-[#E3E9D6] p-6 max-h-[75vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#E3E9D6]">
              <div className="flex items-baseline gap-2">
                {activeMobileComment.commentKey && (
                  <span className="font-mono text-xs font-semibold text-[#39732D]">
                    {activeMobileComment.commentKey}
                  </span>
                )}
                {sample.showCommentAuthor && (
                  <span className="text-sm font-semibold text-[#39732D]">
                    {activeMobileComment.author || 'Người chấm'}
                  </span>
                )}
                {sample.showCommentTimestamp && activeMobileComment.timestampLabel && (
                  <span className="font-mono text-[11px] text-[#73786B] tabular-nums">
                    {activeMobileComment.timestampLabel}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="Đóng nhận xét"
                onClick={() => setMobileSheetCommentId(null)}
                className="p-1.5 rounded-xl text-[#73786B] hover:text-[#30342B] hover:bg-[#F8F9ED] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#30342B] whitespace-pre-wrap">
              {activeMobileComment.content}
            </p>
            {activeMobileComment.extraNote && (
              <p className="mt-3 pt-3 border-t border-[#E3E9D6] text-sm text-[#52574C]">
                {activeMobileComment.extraNote}
              </p>
            )}
            {activeMobileComment.quotedText && (
              <p className="mt-3 text-xs italic text-[#73786B]">
                {`Liên kết: “${activeMobileComment.quotedText}”`}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
