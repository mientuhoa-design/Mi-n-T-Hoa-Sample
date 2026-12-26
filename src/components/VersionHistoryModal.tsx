import React, { useState } from 'react';
import { Clock, Eye, RotateCcw, Save, X } from 'lucide-react';
import { extractTimestampMs, type SampleVersion, type VersionTrigger } from '../types.ts';

interface VersionHistoryModalProps {
  versions: SampleVersion[];
  loading: boolean;
  creatingSnapshot: boolean;
  onClose: () => void;
  onCreateManualSnapshot: (label: string) => void;
  onPreviewVersion: (version: SampleVersion) => void;
  onRestoreVersion: (version: SampleVersion) => void;
}

const TRIGGER_LABELS: Record<VersionTrigger, string> = {
  publish: 'Khi xuất bản',
  'save-draft': 'Khi lưu nháp',
  'restore-backup': 'Sao lưu trước khôi phục',
  manual: 'Lưu thủ công',
};

function formatDateTime(val: unknown): string {
  const ms = extractTimestampMs(val);
  if (!ms) return 'Vừa tạo';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  versions,
  loading,
  creatingSnapshot,
  onClose,
  onCreateManualSnapshot,
  onPreviewVersion,
  onRestoreVersion,
}) => {
  const [manualLabel, setManualLabel] = useState('');

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateManualSnapshot(manualLabel.trim() || 'Mốc lưu thủ công');
    setManualLabel('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#30342B]/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lịch sử phiên bản bài viết"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[85vh] bg-[#F8F9ED] border border-[#DCE5CD] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E3E9D6] bg-white/85 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#39732D] inline-flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>Lịch sử phiên bản</span>
            </h2>
            <p className="text-xs text-[#73786B] mt-0.5">
              Khi khôi phục, hệ thống tự động tạo bản sao lưu của nội dung hiện tại để không mất dữ liệu.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lịch sử phiên bản"
            className="p-2 rounded-xl text-[#73786B] hover:text-[#30342B] hover:bg-[#E5F2C7]/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Manual snapshot bar */}
        <form
          onSubmit={handleSaveSnapshot}
          className="px-6 py-3.5 border-b border-[#E3E9D6] bg-white/60 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={manualLabel}
            onChange={(e) => setManualLabel(e.target.value)}
            placeholder="Đặt tên mốc phiên bản hiện tại (vd: Trước khi sửa đoạn 2)..."
            className="flex-1 px-3 py-2 rounded-xl text-xs bg-white border border-[#DCE5CD] text-[#30342B] focus:border-[#39732D] focus:outline-none"
          />
          <button
            type="submit"
            disabled={creatingSnapshot}
            className="btn-forest inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{creatingSnapshot ? 'Đang lưu...' : 'Tạo mốc lưu'}</span>
          </button>
        </form>

        {/* Version list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loading ? (
            <p className="text-xs text-[#73786B] text-center py-8">
              Đang tải lịch sử phiên bản...
            </p>
          ) : versions.length === 0 ? (
            <div className="rounded-2xl border border-[#E3E9D6] bg-white/75 p-8 text-center">
              <p className="text-sm font-semibold text-[#39732D] mb-1">
                Chưa có phiên bản lưu trữ nào
              </p>
              <p className="text-xs text-[#73786B]">
                Hệ thống sẽ tự động lưu mốc khi bạn Lưu nháp, Xuất bản hoặc nhấn Tạo mốc lưu thủ công.
              </p>
            </div>
          ) : (
            versions.map((ver) => (
              <div
                key={ver.id}
                className="rounded-2xl border border-[#DCE5CD] bg-white/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#73786B] mb-1">
                    <span className="font-semibold text-[#39732D]">
                      {TRIGGER_LABELS[ver.trigger] || ver.trigger}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDateTime(ver.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#30342B] truncate">
                    {ver.versionLabel}
                  </p>
                  {ver.changeSummary && (
                    <p className="text-xs text-[#52574C] mt-0.5 line-clamp-2">
                      {ver.changeSummary}
                    </p>
                  )}
                  <p className="text-[11px] text-[#73786B] mt-1">
                    {`${ver.sampleData?.title || 'Không tiêu đề'} · ${ver.commentsSnapshot?.length || 0} nhận xét`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewVersion(ver)}
                    className="btn-glass inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Xem</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(ver)}
                    className="btn-spring inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
