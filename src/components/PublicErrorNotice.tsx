import React from 'react';
import { RefreshCw } from 'lucide-react';

interface PublicErrorNoticeProps {
  onRetry: () => void;
  title?: string;
  description?: string;
}

export const PublicErrorNotice: React.FC<PublicErrorNoticeProps> = ({
  onRetry,
  title = 'Không thể tải dữ liệu lúc này',
  description = 'Kết nối đến kho dữ liệu bài viết đang gặp gián đoạn. Vui lòng thử tải lại sau ít phút.',
}) => (
  <div className="glass-surface rounded-3xl p-8 sm:p-12 text-center max-w-[600px] mx-auto my-8">
    <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#854646] mb-2">
      Gián đoạn kết nối
    </p>
    <h2 className="text-xl sm:text-2xl font-semibold text-[#30342B] mb-2.5">
      {title}
    </h2>
    <p className="text-sm text-[#52574C] leading-relaxed mb-6">{description}</p>
    <button
      type="button"
      onClick={onRetry}
      className="btn-spring inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer"
    >
      <RefreshCw className="w-4 h-4" />
      <span>Thử tải lại</span>
    </button>
  </div>
);
