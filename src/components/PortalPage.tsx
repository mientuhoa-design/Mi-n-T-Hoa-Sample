import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSeoMeta } from '../lib/seo.ts';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  PORTAL_ASSETS,
  PORTAL_IMAGE_META,
  formatVietnamDate,
  getGalleryPath,
  getSamplePath,
  isSampleFeaturedInPortal,
  resolveCategoryLabel,
  resolveSampleDomain,
  shouldShowScores,
  sortFeaturedSamples,
  type SampleCategory,
  type SampleDocument,
  type SampleDomain,
} from '../types.ts';
import { BotanicalRule } from './BotanicalMotifs.tsx';
import { ContactSection } from './ContactSection.tsx';
import { PublicErrorNotice } from './PublicErrorNotice.tsx';
import { SampleCoverVisual } from './SampleCoverVisual.tsx';
import { SampleDiscoverySection } from './SampleDiscoverySection.tsx';

interface PortalPageProps {
  domain: SampleDomain;
  samples: SampleDocument[];
  categories: SampleCategory[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const PortalPage: React.FC<PortalPageProps> = ({
  domain,
  samples,
  categories,
  loading,
  error = false,
  onRetry,
}) => {
  const isLiterature = domain === 'ngu-van';
  const portalImage = PORTAL_IMAGE_META[domain];

  useSeoMeta({
    title: `${DOMAIN_LABELS[domain]} — ${OFFICIAL_BRAND_NAME}`,
    description: isLiterature
      ? `Không gian trưng bày bài viết mẫu Ngữ văn — nghị luận xã hội, nghị luận văn học và phân tích tác phẩm tại ${OFFICIAL_BRAND_NAME}.`
      : `Không gian trưng bày bài chấm mẫu IELTS Writing — phân tích theo tiêu chí, đề xuất chỉnh sửa và nhận xét chi tiết tại ${OFFICIAL_BRAND_NAME}.`,
    canonicalPath: isLiterature ? '/ngu-van' : '/ielts-writing',
    image: PORTAL_ASSETS[domain],
  });

  const portalSamples = useMemo(
    () => samples.filter((s) => resolveSampleDomain(s) === domain),
    [samples, domain],
  );

  // Strictly admin-chosen featured samples within this portal (never auto-pick first)
  const featuredList = useMemo(
    () => sortFeaturedSamples(portalSamples.filter((s) => isSampleFeaturedInPortal(s))),
    [portalSamples],
  );
  const leadFeatured = featuredList[0] ?? null;
  const secondaryFeatured = featuredList.slice(1, 4);

  return (
    <main className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-7 sm:pt-10 pb-20 page-reveal">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#73786B] mb-5 flex items-center gap-2">
        <Link to="/" className="hover:text-[#39732D] transition-colors">
          Trang chủ
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#39732D] font-medium">{DOMAIN_LABELS[domain]}</span>
      </nav>

      {/* Portal Hero — Distinct visual personality per domain */}
      <section
        className={`rounded-3xl overflow-hidden border ${
          isLiterature
            ? 'bg-[#FCFCF5]/95 border-[#DCE5CD] shadow-[0_14px_34px_-12px_rgba(57,115,45,0.1)]'
            : 'glass-surface border-white/90'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,1fr)] items-stretch">
          <div
            className={`p-7 sm:p-10 lg:p-12 flex flex-col justify-center ${
              isLiterature ? 'gap-5' : 'gap-4'
            }`}
          >
            <p
              className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${
                isLiterature ? 'text-[#52574C]' : 'text-[#39732D]'
              }`}
            >
              {isLiterature ? 'Literary Editorial Portal' : 'Academic Writing Portal'}
            </p>
            <h1
              className={`font-semibold text-[#39732D] leading-[1.1] ${
                isLiterature
                  ? 'font-serif text-[clamp(2.2rem,4vw,3.4rem)]'
                  : 'font-sans text-[clamp(2.1rem,3.8vw,3.15rem)] tracking-tight'
              }`}
              style={{ textWrap: 'balance' }}
            >
              {DOMAIN_LABELS[domain]}
            </h1>
            <p
              className={`text-[15px] sm:text-base leading-[1.78] text-[#52574C] max-w-[50ch] ${
                isLiterature ? 'font-serif' : ''
              }`}
            >
              {isLiterature
                ? 'Không gian dành cho những bài nghị luận xã hội, nghị luận văn học và phân tích tác phẩm — nơi mỗi nhận xét lắng nghe giọng điệu người viết, gợi mở tư duy và bồi đắp chiều sâu cảm thụ.'
                : 'Không gian trưng bày các bài chấm mẫu IELTS Writing theo cấu trúc tiêu chí rõ ràng, đề xuất nâng cấp từ vựng, cấu trúc câu và mạch liên kết chặt chẽ trên từng đoạn văn.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to={getGalleryPath(domain)}
                className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold whitespace-nowrap"
              >
                <span>Xem thư viện bài mẫu</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={isLiterature ? '/ielts-writing' : '/ngu-van'}
                className="btn-glass px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap"
              >
                {isLiterature ? 'Sang IELTS Writing' : 'Sang Ngữ văn'}
              </Link>
            </div>
          </div>

          <div
            className={`relative w-full overflow-hidden ${
              isLiterature
                ? 'aspect-[16/9] lg:aspect-auto lg:h-full lg:self-stretch border-t lg:border-t-0 lg:border-l border-[#DCE5CD]/70'
                : 'aspect-[16/9] lg:aspect-auto lg:min-h-[340px] flex items-center justify-center border-t lg:border-t-0 lg:border-l border-[#E3E9D6]/70'
            } ${portalImage.bgClass} ${portalImage.paddingClass}`}
          >
            <img
              src={portalImage.src}
              alt={portalImage.alt}
              width={portalImage.width}
              height={portalImage.height}
              loading="eager"
              decoding="async"
              className={portalImage.heroImgClass ?? portalImage.imgClass}
            />
          </div>
        </div>
      </section>

      {error && onRetry ? (
        <PublicErrorNotice onRetry={onRetry} />
      ) : (
        <>
          {/* Lead & Secondary Featured Samples (strictly admin-marked) */}
          {!loading && leadFeatured && (
            <section className="pt-12 sm:pt-14 space-y-6" aria-labelledby="portal-featured-heading">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-1">
                    Bài viết tiêu điểm
                  </p>
                  <h2
                    id="portal-featured-heading"
                    className={`text-xl sm:text-2xl font-semibold text-[#39732D] ${
                      isLiterature ? 'font-serif' : ''
                    }`}
                  >
                    {isLiterature ? 'Tác phẩm nổi bật' : 'Bài chấm nổi bật'}
                  </h2>
                </div>
              </div>

              <Link
                to={getSamplePath(leadFeatured)}
                className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-stretch"
              >
                <SampleCoverVisual
                  sample={leadFeatured}
                  aspectClass="aspect-[4/3] lg:aspect-auto lg:h-full"
                  size="lead"
                />
                <div className="p-7 sm:p-10 flex flex-col justify-between gap-6 bg-white/94">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-3">
                      <span className="font-medium text-[#39732D]">
                        {resolveCategoryLabel(leadFeatured)}
                      </span>
                      {formatVietnamDate(leadFeatured.publishedAt ?? leadFeatured.createdAt) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatVietnamDate(
                              leadFeatured.publishedAt ?? leadFeatured.createdAt,
                            )}
                          </span>
                        </>
                      )}
                    </div>
                    <h3
                      className={`text-2xl sm:text-[1.85rem] font-semibold text-[#30342B] leading-snug mb-3 group-hover:text-[#39732D] transition-colors ${
                        isLiterature ? 'font-serif' : ''
                      }`}
                    >
                      {leadFeatured.title}
                    </h3>
                    <p className="text-sm sm:text-[15px] leading-[1.75] text-[#52574C] line-clamp-3">
                      {leadFeatured.shortDescription ||
                        leadFeatured.subtitle ||
                        leadFeatured.prompt}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-4">
                    {shouldShowScores(leadFeatured) &&
                    Boolean((leadFeatured.overallScore || '').trim()) ? (
                      <span className="font-mono text-sm font-semibold text-[#39732D] tabular-nums">
                        {isLiterature
                          ? leadFeatured.overallScore
                          : `Band ${leadFeatured.overallScore}`}
                      </span>
                    ) : (
                      <span className="text-xs text-[#73786B]">Đọc bản nhận xét</span>
                    )}
                    <span className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold whitespace-nowrap">
                      <span>Mở bài viết</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>

              {secondaryFeatured.length > 0 && (
                <div
                  className={`grid grid-cols-1 gap-6 ${
                    secondaryFeatured.length === 1
                      ? 'md:grid-cols-1'
                      : secondaryFeatured.length === 2
                        ? 'md:grid-cols-2'
                        : 'md:grid-cols-3'
                  }`}
                >
                  {secondaryFeatured.map((sample) => {
                    const pubDate = formatVietnamDate(sample.publishedAt ?? sample.createdAt);
                    const hasScore =
                      shouldShowScores(sample) && Boolean((sample.overallScore || '').trim());
                    return (
                      <Link
                        key={sample.id}
                        to={getSamplePath(sample)}
                        className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden flex flex-col"
                      >
                        <SampleCoverVisual sample={sample} aspectClass="aspect-[4/3]" size="compact" />
                        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-3 bg-white/94">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#73786B] mb-2">
                              <span>{resolveCategoryLabel(sample)}</span>
                              {pubDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{pubDate}</span>
                                </>
                              )}
                            </div>
                            <h3
                              className={`text-lg font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors leading-snug line-clamp-2 ${
                                isLiterature ? 'font-serif' : ''
                              }`}
                            >
                              {sample.title}
                            </h3>
                          </div>
                          <div className="pt-3 border-t border-[#E3E9D6] flex items-center justify-between text-xs">
                            {hasScore ? (
                              <span className="font-mono font-semibold text-[#39732D] tabular-nums">
                                {isLiterature ? sample.overallScore : `Band ${sample.overallScore}`}
                              </span>
                            ) : (
                              <span className="text-[#73786B]">Nhận xét chi tiết</span>
                            )}
                            <span className="font-semibold text-[#39732D] inline-flex items-center gap-1">
                              Đọc bài
                              <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Embedded Advanced Sample Discovery */}
          <div className="pt-12 sm:pt-14">
            <SampleDiscoverySection
              domain={domain}
              samples={samples}
              categories={categories}
              loading={loading}
              headingTitle={`Bài viết ${DOMAIN_LABELS[domain]}`}
              headingAction={
                <Link
                  to={getGalleryPath(domain)}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#39732D] hover:underline whitespace-nowrap"
                >
                  <span>Mở thư viện đầy đủ</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              }
            />
          </div>
        </>
      )}

      <BotanicalRule className="my-14 sm:my-16" />
      <ContactSection compact />
    </main>
  );
};
