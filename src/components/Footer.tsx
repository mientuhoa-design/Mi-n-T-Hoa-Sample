import React from 'react';
import { Link } from 'react-router-dom';
import { Instagram, Mail } from 'lucide-react';
import { OFFICIAL_CONTACT } from '../lib/contactConfig.ts';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  OFFICIAL_TAGLINE,
  getGalleryPath,
  getPortalPath,
} from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-[#CBD8B4]/65 bg-white/65 backdrop-blur-md mt-auto">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,0.85fr))] gap-8 pb-8 border-b border-[#E3E9D6]">
          <div className="space-y-3">
            <Link
              to="/"
              className="inline-flex items-center gap-3 text-[#39732D] hover:text-[#2B5922] transition-colors"
            >
              <BrandLogo sizeClass="w-11 h-11" alt={OFFICIAL_BRAND_NAME} eager={false} />
              <span className="font-script text-[1.6rem] font-bold leading-none">
                {OFFICIAL_BRAND_NAME}
              </span>
            </Link>
            <p className="font-serif italic text-sm text-[#52574C] max-w-[36ch]">
              {OFFICIAL_TAGLINE}
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73786B] mb-3">
              Cổng chuyên môn
            </p>
            <ul className="space-y-2 text-[#52574C]">
              <li>
                <Link
                  to={getPortalPath('ielts')}
                  className="hover:text-[#39732D] transition-colors"
                >
                  {DOMAIN_LABELS.ielts}
                </Link>
              </li>
              <li>
                <Link
                  to={getGalleryPath('ielts')}
                  className="hover:text-[#39732D] transition-colors text-[13px] text-[#73786B]"
                >
                  Thư viện bài mẫu IELTS
                </Link>
              </li>
              <li>
                <Link
                  to={getPortalPath('ngu-van')}
                  className="hover:text-[#39732D] transition-colors"
                >
                  {DOMAIN_LABELS['ngu-van']}
                </Link>
              </li>
              <li>
                <Link
                  to={getGalleryPath('ngu-van')}
                  className="hover:text-[#39732D] transition-colors text-[13px] text-[#73786B]"
                >
                  Thư viện bài mẫu Ngữ văn
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73786B] mb-3">
              Điều hướng
            </p>
            <ul className="space-y-2 text-[#52574C]">
              <li>
                <Link to="/" className="hover:text-[#39732D] transition-colors">
                  Trang chủ
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-[#39732D] transition-colors">
                  Khu vực biên tập
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#73786B] mb-3">
              Kết nối với chúng mình
            </p>
            <ul className="space-y-2.5 text-[#52574C]">
              <li>
                <a
                  href={OFFICIAL_CONTACT.instagram.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-[#39732D] transition-colors"
                >
                  <Instagram className="w-4 h-4 shrink-0 text-[#39732D]" />
                  <span className="truncate">{OFFICIAL_CONTACT.instagram.username}</span>
                </a>
              </li>
              <li>
                <a
                  href={OFFICIAL_CONTACT.email.href}
                  className="inline-flex items-center gap-2 hover:text-[#39732D] transition-colors"
                >
                  <Mail className="w-4 h-4 shrink-0 text-[#39732D]" />
                  <span className="break-all text-[13px]">{OFFICIAL_CONTACT.email.address}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#73786B]">
          <span>{`© ${new Date().getFullYear()} ${OFFICIAL_BRAND_NAME} — Writing Showcase`}</span>
          <span>Không gian trưng bày bài viết đã chấm và nhận xét</span>
        </div>
      </div>
    </footer>
  );
};
