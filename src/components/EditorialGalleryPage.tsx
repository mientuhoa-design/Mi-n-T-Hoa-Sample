import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSeoMeta } from '../lib/seo.ts';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  PORTAL_ASSETS,
  formatVietnamDate,
  getGalleryPath,
  getPortalPath,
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

interface EditorialGalleryPageProps {
  domain: SampleDomain;
  samples: SampleDocument[];
  categories: SampleCategory[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const EditorialGalleryPage: React.FC<EditorialGalleryPageProps> = ({
  domain,
  samples,
  categories,
  loading,
  error = false,
  onRetry,
}) => {
  const isLiterature = domain === 'ngu-van';
  const [isFiltering, setIsFiltering] = useState(false);

  useSeoMeta({
    title: `Thư viện bài mẫu ${DOMAIN_LABELS[domain]} — ${OFFICIAL_BRAND_NAME}`,
    description: `Danh sách các bài viết mẫu ${DOMAIN_LABELS[domain]} được chấm và nhận xét chi tiết tại ${OFFICIAL_BRAND_NAME}.`,
    canonicalPath: getGalleryPath(domain),
    image: PORTAL_ASSETS[domain],
  });

  const portalSamples = useMemo(
    () => samples.filter((s) => resolveSampleDomain(s) === domain),
    [samples, domain],
  );

  // Strictly admin-marked featured samples within this portal
  const featuredSamples = useMemo(
    () => sortFeaturedSamples(portalSamples.filter((s) => isSampleFeaturedInPortal(s))),
    [portalSamples],
  );
  const leadFeatured = featuredSamples[0] ?? null;
  const secondaryFeatured = featuredSamples.slice(1, 4);

  return (
    <main className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-7 sm:pt-10 pb-20 page-reveal">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#73786B] mb-5 flex flex-wrap items-center gap-2">
        <Link to="/" className="hover:text-[#39732D] transition-colors">
          Trang chủ
        </Link>
        <span aria-hidden="true">/</span>
        <Link to={getPortalPath(domain)} className="hover:text-[#39732D] transition-colors">
          {DOMAIN_LABELS[domain]}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#39732D] font-medium">Thư viện bài mẫu</span>
      </nav>

      {/* Gallery Header */}
      <header className="pb-7 mb-9 border-b border-[#DCE5CD] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-2">
            {`${DOMAIN_LABELS[domain]} · Hybrid Editorial Gallery`}
          </p>
          <h1
            className={`font-semibold text-[#39732D] leading-tight ${
              isLiterature
                ? 'font-serif text-3xl sm:text-[2.6rem]'
                : 'text-3xl sm:text-[2.4rem] tracking-tight'
            }`}
          >
            {`Thư viện bài mẫu ${DOMAIN_LABELS[domain]}`}
          </h1>
        </div>
        <p className="text-sm text-[#52574C] max-w-[40ch]">
          {isLiterature
            ? 'Tổng hợp bài nghị luận xã hội, nghị luận văn học và phân tích tác phẩm có nhận xét chi tiết.'
            : 'Tổng hợp các bài chấm IELTS Writing có đề xuất chỉnh sửa trực tiếp và nhận xét từng tiêu chí.'}
        </p>
      </header>

      {error && onRetry ? (
        <PublicErrorNotice onRetry={onRetry} />
      ) : (
        <>
          {/* A & B: Hybrid Editorial Featured Area (hidden while actively filtering) */}
          {!loading && !isFiltering && leadFeatured && (
            <section className="mb-14 space-y-6" aria-label="Bài viết nổi bật">
              <Link
                to={getSamplePath(leadFeatured)}
                className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-stretch"
              >
                <SampleCoverVisual
                  sample={leadFeatured}
                  aspectClass="aspect-[4/3] lg:aspect-auto lg:min-h-[340px]"
                  size="lead"
                />
                <div className="p-7 sm:p-10 flex flex-col justify-between gap-6 bg-white/94">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-3">
                      <span className="font-semibold text-[#39732D]">Nổi bật</span>
                      <span aria-hidden="true">·</span>
                      <span>{resolveCategoryLabel(leadFeatured)}</span>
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
                    <h2
                      className={`text-2xl sm:text-[2rem] font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors leading-snug mb-3 ${
                        isLiterature ? 'font-serif' : ''
                      }`}
                    >
                      {leadFeatured.title}
                    </h2>
                    <p className="text-sm sm:text-[15px] leading-[1.75] text-[#52574C] line-clamp-4">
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
                      <span className="text-xs text-[#73786B]">Đọc bản phân tích</span>
                    )}
                    <span className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold whitespace-nowrap">
                      <span>Xem bài chấm</span>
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

          {/* C: All Samples + Advanced Sample Discovery */}
          <SampleDiscoverySection
            domain={domain}
            samples={samples}
            categories={categories}
            loading={loading}
            headingTitle="Tất cả bài viết"
            onActiveFilterChange={setIsFiltering}
          />
        </>
      )}

      <BotanicalRule className="my-14 sm:my-16" />
      <ContactSection compact />
    </main>
  );
};
