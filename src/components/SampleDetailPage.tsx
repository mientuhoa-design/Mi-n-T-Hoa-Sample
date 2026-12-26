import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { fetchSampleComments } from '../lib/sampleRepository.ts';
import { useSeoMeta } from '../lib/seo.ts';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  PORTAL_ASSETS,
  extractTimestampMs,
  getSamplePath,
  resolveCategoryLabel,
  resolveSampleDomain,
  type SampleComment,
  type SampleDocument,
  type SampleDomain,
} from '../types.ts';
import { NotFoundPage } from './NotFoundPage.tsx';
import { PublicErrorNotice } from './PublicErrorNotice.tsx';
import { SampleDetail } from './SampleDetail.tsx';

interface SampleDetailPageProps {
  domain: SampleDomain;
  samples: SampleDocument[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export const SampleDetailPage: React.FC<SampleDetailPageProps> = ({
  domain,
  samples,
  loading,
  error = false,
  onRetry,
}) => {
  const { slug: rawParam = '' } = useParams();
  const decodedParam = decodeURIComponent(rawParam);

  const matched = useMemo(() => {
    if (!decodedParam) return null;
    return (
      samples.find((s) => s.slug === decodedParam) ||
      samples.find((s) => s.id === decodedParam) ||
      samples.find((s) => (s.previousSlugs || []).includes(decodedParam)) ||
      null
    );
  }, [samples, decodedParam]);

  const [comments, setComments] = useState<SampleComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsError, setCommentsError] = useState(false);

  const matchedDomain = matched ? resolveSampleDomain(matched) : domain;
  const canonicalPath = matched ? getSamplePath(matched) : undefined;
  const publishedMs = matched
    ? extractTimestampMs(matched.publishedAt ?? matched.createdAt)
    : 0;

  useSeoMeta({
    title: matched
      ? `${matched.title} — ${DOMAIN_LABELS[matchedDomain]} | ${OFFICIAL_BRAND_NAME}`
      : error
        ? `Không thể tải bài viết — ${OFFICIAL_BRAND_NAME}`
        : `Đang tải bài viết — ${OFFICIAL_BRAND_NAME}`,
    description: matched
      ? (matched.shortDescription || matched.subtitle || matched.prompt || '').slice(0, 160)
      : `Không gian trưng bày bài viết mẫu ${DOMAIN_LABELS[domain]} tại ${OFFICIAL_BRAND_NAME}.`,
    canonicalPath,
    image: matched?.coverImage || PORTAL_ASSETS[matchedDomain],
    type: matched ? 'article' : 'website',
    noIndex: !matched && !loading,
    jsonLd: matched
      ? {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: matched.title,
          description: matched.shortDescription || matched.subtitle || '',
          articleSection: `${DOMAIN_LABELS[matchedDomain]} - ${resolveCategoryLabel(matched)}`,
          keywords: matched.topicTags?.length ? matched.topicTags.join(', ') : undefined,
          datePublished: publishedMs ? new Date(publishedMs).toISOString() : undefined,
          image: matched.coverImage || PORTAL_ASSETS[matchedDomain],
          publisher: {
            '@type': 'Organization',
            name: OFFICIAL_BRAND_NAME,
          },
        }
      : undefined,
  });

  const loadComments = useCallback(async (sampleId: string) => {
    setLoadingComments(true);
    setCommentsError(false);
    try {
      const list = await fetchSampleComments(sampleId);
      setComments(list);
    } catch (err) {
      console.error('Failed to fetch comments:', err);
      setComments([]);
      setCommentsError(true);
    } finally {
      setLoadingComments(false);
    }
  }, []);

  useEffect(() => {
    if (!matched) {
      setComments([]);
      setCommentsError(false);
      return;
    }
    loadComments(matched.id);
  }, [matched, loadComments]);

  if (loading) {
    return (
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16">
        <div className="glass-surface rounded-3xl p-10 animate-pulse">
          <div className="h-4 w-44 bg-[#E5F2C7] rounded-lg mb-5" />
          <div className="h-8 w-3/4 bg-[#E5F2C7]/70 rounded-lg mb-3" />
          <div className="h-4 w-1/2 bg-[#F2F5E6] rounded-lg" />
        </div>
      </main>
    );
  }

  if (error && onRetry) {
    return (
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12">
        <PublicErrorNotice onRetry={onRetry} />
      </main>
    );
  }

  if (!matched) {
    return <NotFoundPage />;
  }

  // Redirect cleanly if visited via an old slug, raw sample ID, or mismatched domain path
  if (decodedParam !== matched.slug || domain !== matchedDomain) {
    return <Navigate to={getSamplePath(matched)} replace />;
  }

  if (loadingComments) {
    return (
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-sm text-[#73786B]">
        Đang tải nội dung bài chấm chi tiết...
      </main>
    );
  }

  if (commentsError) {
    return (
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12">
        <PublicErrorNotice
          title="Không thể tải nhận xét chi tiết"
          description="Đã xảy ra gián đoạn khi tải hệ thống nhận xét cho bài viết này. Vui lòng thử lại."
          onRetry={() => loadComments(matched.id)}
        />
      </main>
    );
  }

  return <SampleDetail sample={matched} comments={comments} />;
};
