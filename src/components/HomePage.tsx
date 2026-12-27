import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSeoMeta } from '../lib/seo.ts';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  OFFICIAL_TAGLINE,
  PORTAL_IMAGE_META,
  formatVietnamDate,
  getGalleryPath,
  getPortalPath,
  getSamplePath,
  isSampleFeaturedOnHome,
  resolveCategoryLabel,
  resolveSampleDomain,
  shouldShowScores,
  sortFeaturedSamples,
  type SampleDocument,
} from '../types.ts';
import { BotanicalCornerSprig, BotanicalRule } from './BotanicalMotifs.tsx';
import { BrandLogo } from './BrandLogo.tsx';
import { ContactSection } from './ContactSection.tsx';
import { PublicErrorNotice } from './PublicErrorNotice.tsx';
import { SampleCoverVisual } from './SampleCoverVisual.tsx';

interface HomePageProps {
  samples: SampleDocument[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  samples,
  loading,
  error = false,
  onRetry,
}) => {
  useSeoMeta({
    title: `${OFFICIAL_BRAND_NAME} — Writing Showcase`,
    description: `${OFFICIAL_TAGLINE} Không gian trưng bày các bài viết mẫu IELTS Writing và Ngữ văn được chấm và nhận xét bởi ${OFFICIAL_BRAND_NAME}.`,
    canonicalPath: '/',
  });

  // Strictly show ONLY admin-selected featured samples for Homepage (never auto-pick first sample)
  const featuredSamples = useMemo(
    () => sortFeaturedSamples(samples.filter((s) => isSampleFeaturedOnHome(s))),
    [samples],
  );

  const ieltsCount = useMemo(
    () => samples.filter((s) => resolveSampleDomain(s) === 'ielts').length,
    [samples],
  );
  const literatureCount = useMemo(
    () => samples.filter((s) => resolveSampleDomain(s) === 'ngu-van').length,
    [samples],
  );

  return (
    <main className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-7 sm:pt-10 pb-20 page-reveal">
      {/* 1. BRAND HERO — Clear visual focal point with official logo preserved verbatim */}
      <section className="glass-surface rounded-3xl relative overflow-hidden p-7 sm:p-11 lg:p-14">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-20 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle,rgba(184,223,112,0.28)_0%,rgba(229,242,199,0.12)_45%,transparent_72%)] pointer-events-none"
        />
        <BotanicalCornerSprig className="hidden lg:block absolute top-0 left-0 w-56 h-44 pointer-events-none opacity-60 -translate-x-4 -translate-y-2 scale-x-[-1]" />
        <BotanicalCornerSprig className="hidden lg:block absolute bottom-0 right-0 w-52 h-40 pointer-events-none opacity-45 translate-x-6 translate-y-4 rotate-180" />

        <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,370px)] gap-10 lg:gap-12 items-center">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#39732D] mb-3">
              Writing Showcase
            </p>
            <h1
              className="font-script text-[clamp(3rem,5.6vw,4.6rem)] font-bold leading-[1.06] text-[#39732D] mb-4"
              style={{ textWrap: 'balance' }}
            >
              {OFFICIAL_BRAND_NAME}
            </h1>
            <p className="font-serif italic text-base sm:text-[1.2rem] text-[#2B5922] mb-5">
              {OFFICIAL_TAGLINE}
            </p>
            <p className="text-[15px] sm:text-base leading-[1.78] text-[#52574C] max-w-[54ch] mb-8">
              Không gian trưng bày những bài viết đã được chấm và nhận xét chi tiết — nơi người đọc có thể trực tiếp theo dõi cách phân tích tư duy, chỉnh sửa diễn đạt và hoàn thiện bài viết ở cả hai lĩnh vực IELTS Writing và Ngữ văn.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={getPortalPath('ielts')}
                className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold whitespace-nowrap"
              >
                <span>Khám phá IELTS Writing</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={getPortalPath('ngu-van')}
                className="btn-glass inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold whitespace-nowrap"
              >
                <span>Khám phá Ngữ văn</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="mx-auto lg:mx-0 flex items-center justify-center">
            <div className="relative flex items-center justify-center p-4 sm:p-6">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-[#B8DF70]/55 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute inset-3 rounded-full border border-dashed border-[#91CC35]/35 pointer-events-none"
              />
              <BrandLogo
                sizeClass="w-[225px] sm:w-[275px] lg:w-[320px]"
                alt={`${OFFICIAL_BRAND_NAME} — ${OFFICIAL_TAGLINE}`}
              />
            </div>
          </div>
        </div>
      </section>

      {error && onRetry && (
        <PublicErrorNotice onRetry={onRetry} />
      )}

      {/* 2. OUR PORTALS */}
      <section className="pt-14 sm:pt-16" aria-labelledby="portals-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-1.5">
              Hai cổng chuyên môn
            </p>
            <h2
              id="portals-heading"
              className="text-2xl sm:text-[1.9rem] font-semibold text-[#39732D]"
            >
              Khám phá theo lĩnh vực
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 items-stretch">
          {/* Portal A — IELTS Writing (Modern Academic Botanical) */}
          <Link
            to={getPortalPath('ielts')}
            className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden flex flex-col"
          >
            <div
              className={`relative aspect-[16/9] overflow-hidden flex items-center justify-center border-b border-[#E3E9D6]/60 ${PORTAL_IMAGE_META.ielts.bgClass} ${PORTAL_IMAGE_META.ielts.paddingClass}`}
            >
              <img
                src={PORTAL_IMAGE_META.ielts.src}
                alt={PORTAL_IMAGE_META.ielts.alt}
                width={PORTAL_IMAGE_META.ielts.width}
                height={PORTAL_IMAGE_META.ielts.height}
                loading="eager"
                decoding="async"
                className={PORTAL_IMAGE_META.ielts.imgClass}
              />
            </div>
            <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between gap-6 bg-white/92">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#73786B] mb-2.5">
                  <span className="font-medium text-[#39732D]">Modern Academic</span>
                  {!loading && ieltsCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{`${ieltsCount} bài viết`}</span>
                    </>
                  )}
                </div>
                <h3 className="text-2xl sm:text-[1.7rem] font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors mb-2.5">
                  {DOMAIN_LABELS.ielts}
                </h3>
                <p className="text-sm sm:text-[15px] leading-[1.72] text-[#52574C]">
                  Hệ thống bài chấm phân tích theo cấu trúc tiêu chí rõ ràng, đề xuất nâng cấp diễn đạt học thuật, collocations và mạch lập luận xuyên suốt bài viết.
                </p>
              </div>
              <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-4">
                <span className="text-xs text-[#73786B]">Writing Task 2 · Mở rộng chuyên đề</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                  Vào cổng IELTS
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </Link>

          {/* Portal B — Ngữ văn (Literary Editorial) */}
          <Link
            to={getPortalPath('ngu-van')}
            className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden flex flex-col"
          >
            <div
              className={`relative aspect-[16/9] overflow-hidden flex items-center justify-center ${PORTAL_IMAGE_META['ngu-van'].bgClass} ${PORTAL_IMAGE_META['ngu-van'].paddingClass}`}
            >
              <img
                src={PORTAL_IMAGE_META['ngu-van'].src}
                alt={PORTAL_IMAGE_META['ngu-van'].alt}
                width={PORTAL_IMAGE_META['ngu-van'].width}
                height={PORTAL_IMAGE_META['ngu-van'].height}
                loading="eager"
                decoding="async"
                className={PORTAL_IMAGE_META['ngu-van'].imgClass}
              />
            </div>
            <div className="p-7 sm:p-8 flex-1 flex flex-col justify-between gap-6 bg-[#FCFCF5]/95">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#73786B] mb-2.5">
                  <span className="font-serif italic text-[#39732D]">Literary Editorial</span>
                  {!loading && literatureCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{`${literatureCount} bài viết`}</span>
                    </>
                  )}
                </div>
                <h3 className="font-serif text-2xl sm:text-[1.75rem] font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors mb-2.5">
                  {DOMAIN_LABELS['ngu-van']}
                </h3>
                <p className="text-sm sm:text-[15px] leading-[1.76] text-[#52574C]">
                  Những bài viết nghị luận xã hội, nghị luận văn học và phân tích tác phẩm với lời bình sâu sắc, trân trọng giọng văn cá nhân và chiều sâu cảm xúc.
                </p>
              </div>
              <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-4">
                <span className="text-xs text-[#73786B]">Nghị luận xã hội · Văn học</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                  Vào cổng Ngữ văn
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* 3. FEATURED SAMPLES (Strictly admin-selected; never auto-fallback) */}
      {!loading && !error && featuredSamples.length > 0 && (
        <section className="pt-14 sm:pt-16" aria-labelledby="featured-heading">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-1.5">
                Tuyển chọn bởi biên tập viên
              </p>
              <h2
                id="featured-heading"
                className="text-2xl sm:text-[1.85rem] font-semibold text-[#39732D]"
              >
                Bài viết nổi bật
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#52574C]">
              <Link
                to={getGalleryPath('ielts')}
                className="hover:text-[#39732D] transition-colors whitespace-nowrap"
              >
                Tất cả IELTS Writing
              </Link>
              <span className="text-[#CBD8B4]" aria-hidden="true">·</span>
              <Link
                to={getGalleryPath('ngu-van')}
                className="hover:text-[#39732D] transition-colors whitespace-nowrap"
              >
                Tất cả Ngữ văn
              </Link>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-7 ${
              featuredSamples.length === 1
                ? 'lg:grid-cols-1'
                : featuredSamples.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {featuredSamples.slice(0, 6).map((sample) => {
              const domain = resolveSampleDomain(sample);
              const category = resolveCategoryLabel(sample);
              const hasScore =
                shouldShowScores(sample) && Boolean((sample.overallScore || '').trim());
              const pubDate = formatVietnamDate(sample.publishedAt ?? sample.createdAt);
              const isSingle = featuredSamples.length === 1;

              return (
                <Link
                  key={sample.id}
                  to={getSamplePath(sample)}
                  className={`group glass-surface glass-surface-hover rounded-3xl overflow-hidden flex ${
                    isSingle ? 'flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : 'flex-col'
                  }`}
                >
                  <SampleCoverVisual
                    sample={sample}
                    aspectClass={isSingle ? 'aspect-[4/3] lg:aspect-auto lg:h-full' : 'aspect-[4/3]'}
                    size={isSingle ? 'lead' : 'card'}
                  />
                  <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-5 bg-white/92">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-2.5">
                        <span className="font-medium text-[#39732D]">{DOMAIN_LABELS[domain]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{category}</span>
                        {pubDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{pubDate}</span>
                          </>
                        )}
                      </div>
                      <h3
                        className={`font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors leading-snug mb-2.5 ${
                          domain === 'ngu-van' ? 'font-serif' : ''
                        } ${isSingle ? 'text-2xl sm:text-[1.8rem]' : 'text-xl'}`}
                      >
                        {sample.title}
                      </h3>
                      {(sample.shortDescription || sample.subtitle || sample.prompt) && (
                        <p className="text-sm leading-relaxed text-[#52574C] line-clamp-3">
                          {sample.shortDescription || sample.subtitle || sample.prompt}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-4">
                      {hasScore ? (
                        <span className="font-mono text-sm font-semibold text-[#39732D] tabular-nums">
                          {domain === 'ielts' ? `Band ${sample.overallScore}` : sample.overallScore}
                        </span>
                      ) : (
                        <span className="text-xs text-[#73786B]">Nhận xét chi tiết</span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                        Xem bài viết
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <BotanicalRule className="my-14 sm:my-16" />

      {/* 4. OUR APPROACH */}
      <section aria-labelledby="approach-heading">
        <div className="mb-8">
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-1.5">
            Phương pháp tiếp cận
          </p>
          <h2
            id="approach-heading"
            className="text-2xl sm:text-[1.75rem] font-semibold text-[#39732D]"
          >
            Cách Miền Từ Hoa đọc và chữa một bài viết
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              num: '01.',
              title: 'Đánh giá đúng bản chất bài viết',
              desc: 'Nhận xét theo tiêu chí phù hợp từng thể loại — từ cấu trúc học thuật của IELTS Writing đến chiều sâu lập luận và cảm xúc trong Ngữ văn.',
            },
            {
              num: '02.',
              title: 'Góp ý trực tiếp trên từng câu chữ',
              desc: 'Hiển thị rõ ràng đề xuất thêm, lược bỏ và các vùng lưu ý, giúp người đọc dễ dàng đối chiếu giữa bản gốc và hướng cải thiện.',
            },
            {
              num: '03.',
              title: 'Giải thích rõ lý do đằng sau mỗi sửa đổi',
              desc: 'Mỗi nhận xét lề phải đều liên kết hai chiều với đoạn văn tương ứng để người học hiểu bản chất vấn đề thay vì sửa theo khuôn mẫu.',
            },
          ].map((item) => (
            <div key={item.num} className="glass-surface rounded-3xl p-6 sm:p-7">
              <p className="font-mono text-xs font-semibold text-[#78B122] tabular-nums mb-2.5">
                {item.num}
              </p>
              <h3 className="text-[16px] font-semibold text-[#30342B] mb-2 leading-snug">
                {item.title}
              </h3>
              <p className="text-sm leading-[1.72] text-[#52574C]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <BotanicalRule className="my-14 sm:my-16" />

      {/* 5. CONTACT SECTION */}
      <ContactSection compact />
    </main>
  );
};
