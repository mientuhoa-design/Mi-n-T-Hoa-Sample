import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useSeoMeta } from '../lib/seo.ts';
import { DOMAIN_LABELS, OFFICIAL_BRAND_NAME, getPortalPath } from '../types.ts';

export const NotFoundPage: React.FC = () => {
  useSeoMeta({
    title: `Không tìm thấy trang — ${OFFICIAL_BRAND_NAME}`,
    description: 'Trang bạn đang tìm kiếm không tồn tại hoặc đã được di chuyển.',
    noIndex: true,
  });

  return (
    <main className="max-w-[680px] mx-auto px-5 sm:px-8 py-24 text-center page-reveal">
      <div className="glass-surface rounded-3xl p-10 sm:p-12">
        <p className="font-mono text-sm font-semibold text-[#78B122] tracking-[0.14em] mb-3 tabular-nums">
          404
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#39732D] mb-4">
          Không tìm thấy trang này
        </h1>
        <p className="text-sm sm:text-[15px] text-[#52574C] leading-relaxed mb-8 max-w-[44ch] mx-auto">
          Đường dẫn có thể đã thay đổi, hoặc bài viết đang được biên tập ở chế độ riêng tư.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về trang chủ</span>
          </Link>
          <Link
            to={getPortalPath('ielts')}
            className="btn-glass px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap"
          >
            {DOMAIN_LABELS.ielts}
          </Link>
          <Link
            to={getPortalPath('ngu-van')}
            className="btn-glass px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap"
          >
            {DOMAIN_LABELS['ngu-van']}
          </Link>
        </div>
      </div>
    </main>
  );
};
