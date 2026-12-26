import React from 'react';

export const OFFICIAL_LOGO_SRC = '/assets/aistudio/logo1___1__bb687c92.png';

interface BrandLogoProps {
  sizeClass?: string;
  alt?: string;
  className?: string;
  eager?: boolean;
}

/**
 * Renders the official Miền Từ Hoa circular transparent logo asset
 * with strict preservation rules:
 * - Exact 1:1 aspect ratio, object-fit: contain
 * - Zero background box, zero cropping, zero color filters
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  sizeClass = 'w-10 h-10',
  alt = 'Logo chính thức Miền Từ Hoa',
  className = '',
  eager = true,
}) => (
  <img
    src={OFFICIAL_LOGO_SRC}
    alt={alt}
    width={1024}
    height={1024}
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
    referrerPolicy="no-referrer"
    className={`aspect-square object-contain shrink-0 block select-none ${sizeClass} ${className}`}
  />
);
