import React from 'react';

/**
 * Full-viewport sunlit watercolor & floating paper sheets backdrop
 * inspired by Reference 01 (Miền Từ Hoa artwork) and built with crisp
 * inline SVG (zero external image failure risk).
 */
export const BotanicalLightBackdrop: React.FC = () => (
  <div
    className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none"
    aria-hidden="true"
  >
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 65% 55% at 12% 10%, rgba(229, 242, 199, 0.85) 0%, transparent 65%), radial-gradient(ellipse 60% 52% at 90% 14%, rgba(184, 223, 112, 0.36) 0%, transparent 62%), radial-gradient(ellipse 58% 50% at 82% 88%, rgba(220, 233, 180, 0.65) 0%, transparent 65%), radial-gradient(ellipse 50% 45% at 18% 85%, rgba(246, 248, 222, 0.9) 0%, transparent 68%), #F8F9ED',
      }}
    />
    <svg
      className="absolute inset-0 w-full h-full opacity-55"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      {/* Translucent floating manuscript sheets echoing Ref 01 artwork */}
      <g transform="translate(-40, 30) rotate(-14)">
        <rect
          x="0"
          y="0"
          width="240"
          height="300"
          rx="14"
          fill="#FFFFFF"
          fillOpacity="0.48"
          stroke="#DCE9B4"
          strokeWidth="1.2"
        />
      </g>
      <g transform="translate(1230, -30) rotate(16)">
        <rect
          x="0"
          y="0"
          width="280"
          height="330"
          rx="16"
          fill="#E5F2C7"
          fillOpacity="0.34"
          stroke="#B8DF70"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
      </g>
      <g transform="translate(1150, 620) rotate(-12)">
        <rect
          x="0"
          y="0"
          width="260"
          height="240"
          rx="14"
          fill="#FFFFFF"
          fillOpacity="0.42"
          stroke="#DCE9B4"
          strokeWidth="1"
        />
      </g>
      <g transform="translate(80, 680) rotate(11)">
        <rect
          x="0"
          y="0"
          width="210"
          height="220"
          rx="14"
          fill="#E5F2C7"
          fillOpacity="0.28"
          stroke="#CBD8B4"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
      </g>
      {/* Subtle sunlit bokeh orbs */}
      <circle cx="1180" cy="180" r="140" fill="#B8DF70" fillOpacity="0.14" />
      <circle cx="240" cy="210" r="110" fill="#E5F2C7" fillOpacity="0.35" />
    </svg>
  </div>
);

/**
 * Delicate floral line-art sprig for hero / brand board accents only.
 * Never placed behind essays or score tables.
 */
export const BotanicalCornerSprig: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 220 180" fill="none" aria-hidden="true" className={className}>
    <path
      d="M210 16C166 36 122 68 88 112C70 135 56 156 44 174"
      stroke="#84B550"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeOpacity="0.55"
    />
    <path
      d="M155 44C135 28 112 24 94 31C106 49 128 56 155 44Z"
      stroke="#84B550"
      strokeWidth="1.1"
      fill="#E5F2C7"
      fillOpacity="0.58"
    />
    <path
      d="M126 71C144 74 162 67 175 54C155 52 138 58 126 71Z"
      stroke="#84B550"
      strokeWidth="1.1"
      fill="#DCE9B4"
      fillOpacity="0.45"
    />
    <path
      d="M95 104C74 96 54 98 38 109C56 122 77 121 95 104Z"
      stroke="#84B550"
      strokeWidth="1.1"
      fill="#E5F2C7"
      fillOpacity="0.52"
    />
    <g
      transform="translate(178 28)"
      stroke="#91CC35"
      strokeOpacity="0.6"
      strokeWidth="1.1"
      fill="#FFFFFF"
      fillOpacity="0.72"
    >
      <ellipse cx="0" cy="-6" rx="2.6" ry="4.5" />
      <ellipse cx="0" cy="-6" rx="2.6" ry="4.5" transform="rotate(72)" />
      <ellipse cx="0" cy="-6" rx="2.6" ry="4.5" transform="rotate(144)" />
      <ellipse cx="0" cy="-6" rx="2.6" ry="4.5" transform="rotate(216)" />
      <ellipse cx="0" cy="-6" rx="2.6" ry="4.5" transform="rotate(288)" />
      <circle cx="0" cy="0" r="1.8" fill="#B8DF70" stroke="none" />
    </g>
    <g
      transform="translate(106 118)"
      stroke="#91CC35"
      strokeOpacity="0.52"
      strokeWidth="1"
      fill="#FFFFFF"
      fillOpacity="0.65"
    >
      <ellipse cx="0" cy="-4.6" rx="2" ry="3.4" />
      <ellipse cx="0" cy="-4.6" rx="2" ry="3.4" transform="rotate(72)" />
      <ellipse cx="0" cy="-4.6" rx="2" ry="3.4" transform="rotate(144)" />
      <ellipse cx="0" cy="-4.6" rx="2" ry="3.4" transform="rotate(216)" />
      <ellipse cx="0" cy="-4.6" rx="2" ry="3.4" transform="rotate(288)" />
      <circle cx="0" cy="0" r="1.3" fill="#B8DF70" stroke="none" />
    </g>
  </svg>
);

/**
 * Quiet hairline botanical divider with centered twin-leaf bud.
 */
export const BotanicalRule: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center gap-4 ${className}`} aria-hidden="true">
    <span className="h-px flex-1 bg-[#DCE9B4]" />
    <svg viewBox="0 0 36 16" fill="none" className="w-9 h-4 shrink-0">
      <path
        d="M18 13C15.5 8.5 11.5 5.5 6.5 5C8.5 9.5 12.5 12.5 18 13Z"
        fill="#DCE9B4"
        stroke="#7DA84E"
        strokeWidth="0.9"
      />
      <path
        d="M18 13C20.5 8.5 24.5 5.5 29.5 5C27.5 9.5 23.5 12.5 18 13Z"
        fill="#E5F2C7"
        stroke="#7DA84E"
        strokeWidth="0.9"
      />
      <circle cx="18" cy="4.2" r="1.4" fill="#91CC35" fillOpacity="0.85" />
    </svg>
    <span className="h-px flex-1 bg-[#DCE9B4]" />
  </div>
);
