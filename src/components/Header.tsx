import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import {
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  getPortalPath,
} from '../types.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface HeaderProps {
  isAdminSignedIn: boolean;
}

export const Header: React.FC<HeaderProps> = ({ isAdminSignedIn }) => {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const path = location.pathname;
  const isHome = path === '/';
  const isIelts = path.startsWith('/ielts-writing');
  const isLiterature = path.startsWith('/ngu-van');
  const isAdmin = path.startsWith('/admin');

  const linkClass = (active: boolean) =>
    `text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
      active
        ? 'text-[#39732D] border-[#39732D]'
        : 'text-[#52574C] border-transparent hover:text-[#39732D] hover:border-[#B8DF70]'
    }`;

  return (
    <header className="glass-nav sticky top-0 z-30">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-16 sm:h-[70px] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Logo + Exact Name */}
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-[#39732D] hover:text-[#2B5922] transition-colors whitespace-nowrap shrink-0"
        >
          <BrandLogo sizeClass="w-10 h-10 sm:w-11 sm:h-11" alt={OFFICIAL_BRAND_NAME} />
          <span className="font-script text-[1.55rem] sm:text-[1.72rem] font-bold leading-none tracking-normal">
            {OFFICIAL_BRAND_NAME}
          </span>
        </Link>

        {/* Zone 2: Clean typographic navigation links (desktop) */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-7"
        >
          <Link to="/" className={linkClass(isHome)}>
            Trang chủ
          </Link>
          <Link to={getPortalPath('ielts')} className={linkClass(isIelts)}>
            {DOMAIN_LABELS.ielts}
          </Link>
          <Link to={getPortalPath('ngu-van')} className={linkClass(isLiterature)}>
            {DOMAIN_LABELS['ngu-van']}
          </Link>
        </nav>

        {/* Zone 3: Single primary action + mobile menu toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/admin"
            className={`hidden sm:inline-flex items-center justify-center px-4 sm:px-5 py-2 rounded-2xl text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 ${
              isAdmin ? 'btn-forest' : 'btn-spring'
            }`}
          >
            {isAdminSignedIn ? 'Chỉnh sửa' : 'Quản trị'}
          </Link>
          <button
            type="button"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu điều hướng'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#CBD8B4] bg-white/80 text-[#39732D] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Menu di động"
          className="md:hidden border-t border-[#E3E9D6] bg-[#F8F9ED]/98 backdrop-blur-lg px-5 py-4 space-y-1"
        >
          <Link
            to="/"
            className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
              isHome ? 'bg-[#E5F2C7] text-[#2B5922]' : 'text-[#52574C] hover:bg-white/80'
            }`}
          >
            Trang chủ
          </Link>
          <Link
            to={getPortalPath('ielts')}
            className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
              isIelts ? 'bg-[#E5F2C7] text-[#2B5922]' : 'text-[#52574C] hover:bg-white/80'
            }`}
          >
            {DOMAIN_LABELS.ielts}
          </Link>
          <Link
            to={getPortalPath('ngu-van')}
            className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
              isLiterature
                ? 'bg-[#E5F2C7] text-[#2B5922]'
                : 'text-[#52574C] hover:bg-white/80'
            }`}
          >
            {DOMAIN_LABELS['ngu-van']}
          </Link>
          <div className="pt-2 border-t border-[#E3E9D6] sm:hidden">
            <Link
              to="/admin"
              className="btn-spring block text-center px-4 py-2.5 rounded-2xl text-sm font-semibold"
            >
              {isAdminSignedIn ? 'Chỉnh sửa' : 'Quản trị'}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
};
