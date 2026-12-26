import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { buildPortalCategories, buildPortalTopicTags } from '../lib/sampleRepository.ts';
import {
  DOMAIN_LABELS,
  extractTimestampMs,
  formatVietnamDate,
  getSamplePath,
  parseNumericScore,
  resolveCategoryLabel,
  resolveSampleDomain,
  shouldShowScores,
  type SampleCategory,
  type SampleDocument,
  type SampleDomain,
} from '../types.ts';
import { SampleCoverVisual } from './SampleCoverVisual.tsx';

type SortOption = 'editorial' | 'newest' | 'oldest' | 'score-desc';
type ScoreRange = 'all' | 'under-6.5' | '6.5-7.5' | '8.0-plus';

interface SampleDiscoverySectionProps {
  domain: SampleDomain;
  samples: SampleDocument[];
  categories: SampleCategory[];
  loading: boolean;
  headingTitle?: string;
  headingAction?: React.ReactNode;
  pageSize?: number;
  onActiveFilterChange?: (isActive: boolean) => void;
}

const SCORE_RANGES: { value: ScoreRange; label: string }[] = [
  { value: 'all', label: 'Tất cả mức điểm' },
  { value: 'under-6.5', label: 'Dưới 6.5' },
  { value: '6.5-7.5', label: '6.5 – 7.5' },
  { value: '8.0-plus', label: 'Từ 8.0+' },
];

export const SampleDiscoverySection: React.FC<SampleDiscoverySectionProps> = ({
  domain,
  samples,
  categories,
  loading,
  headingTitle = 'Tất cả bài viết',
  headingAction,
  pageSize = 6,
  onActiveFilterChange,
}) => {
  const isLiterature = domain === 'ngu-van';
  const [searchParams, setSearchParams] = useSearchParams();

  const initialQ = searchParams.get('q') || '';
  const initialCat = searchParams.get('cat') || 'all';
  const initialTag = searchParams.get('tag') || 'all';
  const initialScore = (searchParams.get('score') as ScoreRange) || 'all';
  const initialSort = (searchParams.get('sort') as SortOption) || 'editorial';
  const initialLimit = Math.max(pageSize, Number(searchParams.get('limit')) || pageSize);

  const [searchInput, setSearchInput] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQ);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [selectedScoreRange, setSelectedScoreRange] = useState<ScoreRange>(
    SCORE_RANGES.some((r) => r.value === initialScore) ? initialScore : 'all',
  );
  const [sortBy, setSortBy] = useState<SortOption>(
    ['editorial', 'newest', 'oldest', 'score-desc'].includes(initialSort)
      ? initialSort
      : 'editorial',
  );
  const [visibleCount, setVisibleCount] = useState(initialLimit);

  // Sync debounce for responsive search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Sync discovery state back to URL query parameters
  useEffect(() => {
    const next = new URLSearchParams();
    const trimmedQ = debouncedQuery.trim();
    if (trimmedQ) next.set('q', trimmedQ);
    if (selectedCategory !== 'all') next.set('cat', selectedCategory);
    if (selectedTag !== 'all') next.set('tag', selectedTag);
    if (selectedScoreRange !== 'all') next.set('score', selectedScoreRange);
    if (sortBy !== 'editorial') next.set('sort', sortBy);
    if (visibleCount > pageSize) next.set('limit', String(visibleCount));

    const currentStr = searchParams.toString();
    const nextStr = next.toString();
    if (currentStr !== nextStr) {
      setSearchParams(next, { replace: true });
    }
  }, [
    debouncedQuery,
    selectedCategory,
    selectedTag,
    selectedScoreRange,
    sortBy,
    visibleCount,
    pageSize,
    searchParams,
    setSearchParams,
  ]);

  const portalSamples = useMemo(
    () => samples.filter((s) => resolveSampleDomain(s) === domain),
    [samples, domain],
  );

  const portalCategories = useMemo(
    () => buildPortalCategories(domain, categories, samples, false),
    [domain, categories, samples],
  );

  const portalTags = useMemo(
    () => buildPortalTopicTags(domain, samples),
    [domain, samples],
  );

  // Only offer numeric band filter/sort on IELTS when compatible numeric scores actually exist
  const hasCompatibleNumericScores = useMemo(() => {
    if (isLiterature) return false;
    const numericSamples = portalSamples.filter(
      (s) => shouldShowScores(s) && parseNumericScore(s.overallScore) !== null,
    );
    return numericSamples.length > 0;
  }, [portalSamples, isLiterature]);

  const isFiltering =
    debouncedQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    selectedTag !== 'all' ||
    (hasCompatibleNumericScores && selectedScoreRange !== 'all');

  useEffect(() => {
    onActiveFilterChange?.(isFiltering);
  }, [isFiltering, onActiveFilterChange]);

  const filteredList = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const base = portalSamples.filter((s) => {
      if (selectedCategory !== 'all') {
        if (resolveCategoryLabel(s).toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }
      if (selectedTag !== 'all') {
        const tags = (s.topicTags || []).map((t) => t.toLowerCase());
        if (!tags.includes(selectedTag.toLowerCase())) {
          return false;
        }
      }
      if (hasCompatibleNumericScores && selectedScoreRange !== 'all') {
        const numeric = shouldShowScores(s) ? parseNumericScore(s.overallScore) : null;
        if (numeric === null) return false;
        if (selectedScoreRange === 'under-6.5' && numeric >= 6.5) return false;
        if (selectedScoreRange === '6.5-7.5' && (numeric < 6.5 || numeric > 7.5)) return false;
        if (selectedScoreRange === '8.0-plus' && numeric < 8.0) return false;
      }
      if (q) {
        const haystack = [
          s.title,
          s.shortDescription || '',
          s.subtitle || '',
          resolveCategoryLabel(s),
          ...(s.topicTags || []),
          s.promptLabel || '',
          s.prompt || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'newest') {
        const diff =
          extractTimestampMs(b.publishedAt ?? b.createdAt) -
          extractTimestampMs(a.publishedAt ?? a.createdAt);
        if (diff !== 0) return diff;
      } else if (sortBy === 'oldest') {
        const diff =
          extractTimestampMs(a.publishedAt ?? a.createdAt) -
          extractTimestampMs(b.publishedAt ?? b.createdAt);
        if (diff !== 0) return diff;
      } else if (sortBy === 'score-desc' && hasCompatibleNumericScores) {
        const sa = shouldShowScores(a) ? (parseNumericScore(a.overallScore) ?? -1) : -1;
        const sb = shouldShowScores(b) ? (parseNumericScore(b.overallScore) ?? -1) : -1;
        if (sb !== sa) return sb - sa;
      }
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    });
  }, [
    portalSamples,
    selectedCategory,
    selectedTag,
    selectedScoreRange,
    hasCompatibleNumericScores,
    debouncedQuery,
    sortBy,
  ]);

  const paginatedSamples = filteredList.slice(0, visibleCount);
  const hasMore = filteredList.length > visibleCount;

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedCategory('all');
    setSelectedTag('all');
    setSelectedScoreRange('all');
    setSortBy('editorial');
    setVisibleCount(pageSize);
  };

  return (
    <section aria-labelledby="discovery-heading">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#73786B] mb-1">
            Khám phá bài mẫu
          </p>
          <h2
            id="discovery-heading"
            className={`text-xl sm:text-2xl font-semibold text-[#39732D] ${
              isLiterature ? 'font-serif' : ''
            }`}
          >
            {headingTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs text-[#73786B] tabular-nums">
            {loading ? 'Đang tải...' : `${filteredList.length} bài viết`}
          </span>
          {headingAction}
        </div>
      </div>

      {/* Advanced Discovery Toolbar */}
      {portalSamples.length > 0 && (
        <div className="glass-surface rounded-3xl p-4 sm:p-5 mb-8 space-y-4">
          {/* Top row: Search + Sort + Score Range (IELTS only when numeric scores exist) */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#73786B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setVisibleCount(pageSize);
                }}
                placeholder="Tìm theo tiêu đề, chủ đề, mô tả hoặc từ khóa..."
                aria-label="Tìm kiếm bài mẫu"
                className="w-full pl-10 pr-9 py-2.5 rounded-2xl text-xs sm:text-[13px] bg-white border border-[#DCE5CD] text-[#30342B] focus:border-[#39732D] focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQuery('');
                    setVisibleCount(pageSize);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#73786B] hover:text-[#30342B] hover:bg-[#F2F5E6] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              {hasCompatibleNumericScores && (
                <select
                  value={selectedScoreRange}
                  onChange={(e) => {
                    setSelectedScoreRange(e.target.value as ScoreRange);
                    setVisibleCount(pageSize);
                  }}
                  aria-label="Lọc theo khoảng điểm Band"
                  className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-2xl text-xs bg-white border border-[#DCE5CD] text-[#30342B] focus:border-[#39732D] focus:outline-none cursor-pointer"
                >
                  {SCORE_RANGES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}

              {portalTags.length > 0 && (
                <select
                  value={selectedTag}
                  onChange={(e) => {
                    setSelectedTag(e.target.value);
                    setVisibleCount(pageSize);
                  }}
                  aria-label="Lọc theo chủ đề"
                  className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-2xl text-xs bg-white border border-[#DCE5CD] text-[#30342B] focus:border-[#39732D] focus:outline-none cursor-pointer"
                >
                  <option value="all">Tất cả chủ đề</option>
                  {portalTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sắp xếp bài viết"
                className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-2xl text-xs bg-white border border-[#DCE5CD] text-[#30342B] focus:border-[#39732D] focus:outline-none cursor-pointer"
              >
                <option value="editorial">Thứ tự biên tập</option>
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
                {hasCompatibleNumericScores && (
                  <option value="score-desc">Điểm cao đến thấp</option>
                )}
              </select>
            </div>
          </div>

          {/* Category filter row */}
          {portalCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[#E3E9D6]/80">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#73786B] mr-1.5">
                <SlidersHorizontal className="w-3 h-3" />
                <span>Danh mục:</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setVisibleCount(pageSize);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedCategory === 'all'
                    ? 'bg-[#39732D] text-white'
                    : 'bg-white text-[#52574C] border border-[#DCE5CD] hover:border-[#39732D]'
                }`}
              >
                Tất cả
              </button>
              {portalCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setVisibleCount(pageSize);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedCategory.toLowerCase() === cat.toLowerCase()
                      ? 'bg-[#39732D] text-white'
                      : 'bg-white text-[#52574C] border border-[#DCE5CD] hover:border-[#39732D]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Active Filters summary + Reset button */}
          {isFiltering && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E3E9D6]/70 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[#52574C]">
                <span className="text-[#73786B]">Đang lọc:</span>
                {debouncedQuery.trim() && (
                  <span className="font-medium text-[#39732D]">
                    {`“${debouncedQuery.trim()}”`}
                  </span>
                )}
                {selectedCategory !== 'all' && (
                  <span className="font-medium text-[#39732D]">{selectedCategory}</span>
                )}
                {selectedTag !== 'all' && (
                  <span className="font-medium text-[#39732D]">{`#${selectedTag}`}</span>
                )}
                {hasCompatibleNumericScores && selectedScoreRange !== 'all' && (
                  <span className="font-medium text-[#39732D]">
                    {SCORE_RANGES.find((r) => r.value === selectedScoreRange)?.label}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#39732D] hover:underline cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa tất cả bộ lọc</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="glass-surface rounded-3xl p-6 animate-pulse">
              <div className="aspect-[4/3] rounded-2xl bg-[#E5F2C7]/60 mb-4" />
              <div className="h-4 w-24 bg-[#E5F2C7] rounded-lg mb-3" />
              <div className="h-6 w-3/4 bg-[#E5F2C7]/70 rounded-lg" />
            </div>
          ))}
        </div>
      ) : paginatedSamples.length === 0 ? (
        <div className="glass-surface rounded-3xl p-10 sm:p-14 text-center">
          <p
            className={`text-xl font-semibold text-[#39732D] mb-2 ${
              isLiterature ? 'font-serif' : ''
            }`}
          >
            {portalSamples.length === 0
              ? `Chưa có bài mẫu ${DOMAIN_LABELS[domain]} nào được xuất bản`
              : 'Chưa tìm thấy bài viết phù hợp'}
          </p>
          <p className="text-sm text-[#73786B] mb-6 max-w-[46ch] mx-auto leading-relaxed">
            {portalSamples.length === 0
              ? 'Khi quản trị viên xuất bản bài viết mới thuộc chuyên môn này, nội dung sẽ xuất hiện tại đây.'
              : 'Bạn có thể thử xóa bớt điều kiện lọc hoặc tìm với một từ khóa khác.'}
          </p>
          {isFiltering ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-glass inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          ) : (
            <Link
              to={isLiterature ? '/ielts-writing' : '/ngu-van'}
              className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-semibold"
            >
              <span>{isLiterature ? 'Khám phá IELTS Writing' : 'Khám phá Ngữ văn'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {paginatedSamples.map((sample) => {
              const category = resolveCategoryLabel(sample);
              const hasScore =
                shouldShowScores(sample) && Boolean((sample.overallScore || '').trim());
              const pubDate = formatVietnamDate(sample.publishedAt ?? sample.createdAt);

              return (
                <Link
                  key={sample.id}
                  to={getSamplePath(sample)}
                  className="group glass-surface glass-surface-hover rounded-3xl overflow-hidden flex flex-col"
                >
                  <SampleCoverVisual sample={sample} aspectClass="aspect-[4/3]" size="card" />
                  <div className="p-6 flex-1 flex flex-col justify-between gap-4 bg-white/94">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-2">
                        <span>{category}</span>
                        {pubDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{pubDate}</span>
                          </>
                        )}
                      </div>
                      <h3
                        className={`text-lg font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors leading-snug mb-2 line-clamp-2 ${
                          isLiterature ? 'font-serif' : ''
                        }`}
                      >
                        {sample.title}
                      </h3>
                      {(sample.shortDescription || sample.subtitle || sample.prompt) && (
                        <p className="text-xs sm:text-[13.5px] text-[#52574C] leading-relaxed line-clamp-3">
                          {sample.shortDescription || sample.subtitle || sample.prompt}
                        </p>
                      )}
                      {sample.topicTags && sample.topicTags.length > 0 && (
                        <p className="mt-3 text-[11.5px] text-[#73786B] truncate">
                          {sample.topicTags.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="pt-3.5 border-t border-[#E3E9D6] flex items-center justify-between text-xs">
                      {hasScore ? (
                        <span className="font-mono font-semibold text-[#39732D] tabular-nums">
                          {isLiterature ? sample.overallScore : `Band ${sample.overallScore}`}
                        </span>
                      ) : (
                        <span className="text-[#73786B]">Nhận xét chi tiết</span>
                      )}
                      <span className="inline-flex items-center gap-1 font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform">
                        Xem bài
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-10 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + pageSize)}
                className="btn-glass px-6 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer"
              >
                {`Xem thêm (${filteredList.length - visibleCount} bài còn lại)`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
