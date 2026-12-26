import React from 'react';
import { ArrowUpRight, Instagram, Mail } from 'lucide-react';
import { OFFICIAL_CONTACT } from '../lib/contactConfig.ts';

interface ContactSectionProps {
  compact?: boolean;
  className?: string;
}

export const ContactSection: React.FC<ContactSectionProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <section
      aria-labelledby="contact-heading"
      className={`${compact ? 'pt-12 sm:pt-14' : 'pt-14 sm:pt-16'} ${className}`}
    >
      <div className="mb-7 max-w-[60ch]">
        <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#73786B] mb-1.5">
          Liên hệ
        </p>
        <h2
          id="contact-heading"
          className="text-2xl sm:text-[1.8rem] font-semibold text-[#39732D] tracking-tight mb-2.5"
        >
          {OFFICIAL_CONTACT.sectionTitle}
        </h2>
        <p className="font-serif italic text-[15px] sm:text-base text-[#52574C] leading-relaxed">
          {OFFICIAL_CONTACT.sectionSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Instagram Contact Card */}
        <a
          href={OFFICIAL_CONTACT.instagram.href}
          target="_blank"
          rel="noopener noreferrer"
          className="group glass-surface glass-surface-hover rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white/88"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E5F2C7] text-[#39732D] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
              <Instagram className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#73786B] mb-1">
                Instagram
              </p>
              <h3 className="text-lg font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors">
                {OFFICIAL_CONTACT.instagram.displayName}
              </h3>
              <p className="font-mono text-sm text-[#52574C] mt-0.5 truncate">
                {OFFICIAL_CONTACT.instagram.username}
              </p>
            </div>
          </div>
          <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-3">
            <span className="text-xs text-[#73786B]">Cập nhật bài viết &amp; chia sẻ học thuật</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
              <span>{OFFICIAL_CONTACT.instagram.ctaLabel}</span>
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
        </a>

        {/* Gmail Contact Card */}
        <a
          href={OFFICIAL_CONTACT.email.href}
          className="group glass-surface glass-surface-hover rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[#FCFCF5]/95"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#DCE9B4] text-[#2B5922] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#73786B] mb-1">
                Gmail
              </p>
              <h3 className="text-lg font-semibold text-[#30342B] group-hover:text-[#39732D] transition-colors">
                Hòm thư biên tập
              </h3>
              <p className="font-mono text-sm text-[#52574C] mt-0.5 break-all">
                {OFFICIAL_CONTACT.email.address}
              </p>
            </div>
          </div>
          <div className="pt-4 border-t border-[#E3E9D6] flex items-center justify-between gap-3">
            <span className="text-xs text-[#73786B]">Gửi lời chào hoặc trao đổi trực tiếp</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#39732D] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
              <span>{OFFICIAL_CONTACT.email.ctaLabel}</span>
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
        </a>
      </div>
    </section>
  );
};
