import React, { useState } from 'react';
import {
  DOMAIN_LABELS,
  isSafeImageSrc,
  resolveCategoryLabel,
  resolveSampleDomain,
  type SampleDocument,
} from '../types.ts';

interface SampleCoverVisualProps {
  sample: Pick<
    SampleDocument,
    'title' | 'domain' | 'discipline' | 'categoryLabel' | 'taskType' | 'coverImage' | 'overallScore' | 'showScores' | 'scores'
  >;
  aspectClass?: string;
  size?: 'lead' | 'card' | 'compact';
  className?: string;
}

/**
 * Renders either the admin-provided cover artwork (with zero-broken-image fallback)
 * or an intentional typography-based botanical editorial cover tailored to the portal.
 */
export const SampleCoverVisual: React.FC<SampleCoverVisualProps> = ({
  sample,
  aspectClass = 'aspect-[4/3]',
  size = 'card',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const domain = resolveSampleDomain(sample);
  const isLiterature = domain === 'ngu-van';
  const category = resolveCategoryLabel(sample);
  const validCover = !imgFailed && isSafeImageSrc(sample.coverImage);

  if (validCover && sample.coverImage) {
    return (
      <div className={`relative overflow-hidden bg-[#F1F4E5] ${aspectClass} ${className}`}>
        <img
          src={sample.coverImage}
          alt={sample.title}
          loading={size === 'lead' ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover block transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Intentional Typography-Based Botanical Editorial Fallback (distinct per portal)
  if (isLiterature) {
    return (
      <div
        className={`relative overflow-hidden flex flex-col justify-between ${aspectClass} ${className}`}
        style={{
          background:
            'linear-gradient(155deg, #F6F5EC 0%, #EFEFE2 55%, #E4EAD7 100%)',
        }}
      >
        {/* Subtle fine botanical stem motif */}
        <svg
          viewBox="0 0 180 180"
          fill="none"
          aria-hidden="true"
          className="absolute -bottom-5 -right-5 w-40 h-40 opacity-35 pointer-events-none"
        >
          <path
            d="M168 172C132 140 100 100 72 48"
            stroke="#39732D"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M128 128C110 108 92 106 78 112C90 128 108 134 128 128Z"
            fill="#DCE9B4"
            stroke="#39732D"
            strokeWidth="1"
          />
          <path
            d="M104 94C118 82 126 66 124 52C110 62 100 78 104 94Z"
            fill="#E5F2C7"
            stroke="#39732D"
            strokeWidth="1"
          />
          <circle cx="70" cy="44" r="5" fill="#FFFFFF" stroke="#39732D" strokeWidth="1" />
        </svg>

        <div className="relative p-5 sm:p-6 flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium tracking-[0.08em] text-[#39732D]">
            {`${DOMAIN_LABELS[domain]} · ${category}`}
          </span>
          <span className="h-px flex-1 max-w-[48px] bg-[#CBD8B4]" aria-hidden="true" />
        </div>

        <div className="relative px-5 sm:px-6 pb-6 sm:pb-7">
          <p
            className={`font-serif italic text-[#2B5922] leading-[1.28] line-clamp-3 ${
              size === 'lead'
                ? 'text-2xl sm:text-[1.9rem]'
                : size === 'compact'
                  ? 'text-base sm:text-lg'
                  : 'text-lg sm:text-xl'
            }`}
            style={{ textWrap: 'balance' }}
          >
            {sample.title}
          </p>
        </div>
      </div>
    );
  }

  // IELTS Writing Typographic Cover (crisp academic botanical aesthetic)
  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between ${aspectClass} ${className}`}
      style={{
        background:
          'linear-gradient(145deg, #39732D 0%, #326627 58%, #27521E 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="absolute -top-12 -right-12 w-44 h-44 rounded-full bg-[#91CC35]/22 blur-2xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-[#91CC35]/60 via-[#E5F2C7]/20 to-transparent"
      />

      <div className="relative p-5 sm:p-6 flex items-center justify-between gap-3">
        <span className="text-[11px] font-medium tracking-[0.09em] uppercase text-[#DCE9B4]">
          {`${DOMAIN_LABELS[domain]} · ${category}`}
        </span>
      </div>

      <div className="relative px-5 sm:px-6 pb-6 sm:pb-7">
        <p
          className={`font-sans font-semibold text-white leading-[1.28] line-clamp-3 ${
            size === 'lead'
              ? 'text-2xl sm:text-[1.85rem]'
              : size === 'compact'
                ? 'text-base'
                : 'text-lg sm:text-[1.22rem]'
          }`}
          style={{ textWrap: 'balance' }}
        >
          {sample.title}
        </p>
        {sample.showScores !== false && (sample.overallScore || '').trim() && (
          <p className="mt-3 pt-3 border-t border-white/18 font-mono text-xs text-[#E5F2C7] tabular-nums">
            {`Overall Band ${sample.overallScore}`}
          </p>
        )}
      </div>
    </div>
  );
};
