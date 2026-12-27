import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Edit3,
  MessageSquare,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { GroupedSuggestion } from '../lib/suggestionEngine.ts';
import type { SampleComment, SampleSuggestion } from '../types.ts';

interface PendingCommentComposer {
  quotedText: string;
  from: number;
  to: number;
}

interface CommentSidebarProps {
  comments: SampleComment[];
  suggestions: SampleSuggestion[];
  pendingGroups: GroupedSuggestion[];
  invalidAnchorIds: Set<string>;
  activeCommentId: string | null;
  activeSuggestionKey: string | null;
  activeTab: 'comments' | 'suggestions';
  onTabChange: (tab: 'comments' | 'suggestions') => void;
  isOpen: boolean;
  onClose: () => void;
  composer: PendingCommentComposer | null;
  onCancelComposer: () => void;
  onSubmitComposer: (content: string) => void;
  onSelectComment: (commentId: string) => void;
  onUpdateComment: (id: string, patch: Partial<SampleComment>) => void;
  onDeleteComment: (id: string) => void;
  onToggleResolveComment: (comment: SampleComment) => void;
  onSelectSuggestion: (group: GroupedSuggestion) => void;
  onAcceptSuggestion: (group: GroupedSuggestion) => void;
  onRejectSuggestion: (group: GroupedSuggestion) => void;
  onAcceptAllSuggestions: () => void;
  onRejectAllSuggestions: () => void;
  defaultAuthor: string;
}

export const CommentSidebar: React.FC<CommentSidebarProps> = ({
  comments,
  suggestions,
  pendingGroups,
  invalidAnchorIds,
  activeCommentId,
  activeSuggestionKey,
  activeTab,
  onTabChange,
  isOpen,
  onClose,
  composer,
  onCancelComposer,
  onSubmitComposer,
  onSelectComment,
  onUpdateComment,
  onDeleteComment,
  onToggleResolveComment,
  onSelectSuggestion,
  onAcceptSuggestion,
  onRejectSuggestion,
  onAcceptAllSuggestions,
  onRejectAllSuggestions,
  defaultAuthor,
}) => {
  const [commentFilter, setCommentFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [composerText, setComposerText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const composerInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (composer) {
      setComposerText('');
      requestAnimationFrame(() => composerInputRef.current?.focus());
    }
  }, [composer]);

  useEffect(() => {
    if (!activeCommentId) return;
    const target = comments.find((c) => c.id === activeCommentId);
    if (target) {
      const isResolved = target.status === 'resolved';
      if (commentFilter === 'open' && isResolved) setCommentFilter('all');
      if (commentFilter === 'resolved' && !isResolved) setCommentFilter('all');
    }
    requestAnimationFrame(() => {
      const el = cardRefs.current.get(activeCommentId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }, [activeCommentId, comments]);

  const openCommentsCount = useMemo(
    () => comments.filter((c) => c.status !== 'resolved').length,
    [comments],
  );
  const resolvedCommentsCount = useMemo(
    () => comments.filter((c) => c.status === 'resolved').length,
    [comments],
  );

  const visibleComments = useMemo(() => {
    return comments
      .filter((c) => {
        if (commentFilter === 'open') return c.status !== 'resolved';
        if (commentFilter === 'resolved') return c.status === 'resolved';
        return true;
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [comments, commentFilter]);

  const resolvedSuggestionsCount = useMemo(
    () =>
      suggestions.filter((s) => s.status === 'accepted' || s.status === 'rejected').length,
    [suggestions],
  );

  const handleSaveEdit = (id: string) => {
    const clean = editDraft.trim();
    if (!clean) return;
    onUpdateComment(id, { content: clean });
    setEditingCommentId(null);
    setEditDraft('');
  };

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = composerText.trim();
    if (!clean) return;
    onSubmitComposer(clean);
    setComposerText('');
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Thanh nhận xét và đề xuất"
      className="flex flex-col h-full max-h-full overflow-hidden bg-[#FCFCF5]/95 border-l border-[#E3E9D6] w-full lg:w-[320px] xl:w-[340px] shrink-0"
    >
      {/* Sidebar Header + Tabs */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-[#E3E9D6] bg-white/85 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F8F9ED] border border-[#E3E9D6]">
          <button
            type="button"
            onClick={() => onTabChange('comments')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'comments'
                ? 'bg-[#39732D] text-white'
                : 'text-[#52574C] hover:text-[#39732D]'
            }`}
          >
            {`Nhận xét (${openCommentsCount})`}
          </button>
          <button
            type="button"
            onClick={() => onTabChange('suggestions')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'suggestions'
                ? 'bg-[#39732D] text-white'
                : 'text-[#52574C] hover:text-[#39732D]'
            }`}
          >
            {`Đề xuất (${pendingGroups.length})`}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Thu gọn thanh bên"
          aria-label="Thu gọn thanh bên"
          className="p-1.5 rounded-lg text-[#73786B] hover:bg-[#F8F9ED] hover:text-[#30342B] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* COMMENTS TAB */}
      {activeTab === 'comments' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Open / Resolved Filter */}
          <div className="px-3.5 py-2 border-b border-[#E3E9D6] flex items-center gap-1.5 bg-[#F8F9ED]/60">
            {([
              { id: 'open', label: `Đang mở (${openCommentsCount})` },
              { id: 'resolved', label: `Đã xong (${resolvedCommentsCount})` },
              { id: 'all', label: 'Tất cả' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCommentFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  commentFilter === f.id
                    ? 'bg-[#E5F2C7] text-[#2B5922] font-semibold'
                    : 'text-[#73786B] hover:text-[#30342B]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {/* Inline Comment Composer opened from floating selection toolbar */}
            {composer && (
              <form
                onSubmit={handleComposerSubmit}
                className="rounded-2xl border-2 border-[#39732D] bg-white p-3.5 shadow-md space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#39732D]">
                  <span>{defaultAuthor}</span>
                  <span className="font-normal text-[#73786B]">Nhận xét mới</span>
                </div>
                {composer.quotedText && (
                  <p className="text-[11px] italic text-[#52574C] bg-[#F8F9ED] border-l-2 border-[#91CC35] pl-2.5 py-1 rounded-r-lg line-clamp-2">
                    {`“${composer.quotedText}”`}
                  </p>
                )}
                <textarea
                  ref={composerInputRef}
                  rows={3}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handleComposerSubmit(e);
                    } else if (e.key === 'Escape') {
                      onCancelComposer();
                    }
                  }}
                  placeholder="Nhập nhận xét cho đoạn đã chọn... (Ctrl+Enter để lưu)"
                  className="w-full px-2.5 py-2 rounded-xl text-xs leading-relaxed bg-white border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none resize-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onCancelComposer}
                    className="px-3 py-1 rounded-lg text-[11px] font-medium text-[#73786B] hover:bg-[#F8F9ED] cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={!composerText.trim()}
                    className="btn-forest px-3.5 py-1 rounded-lg text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Lưu nhận xét
                  </button>
                </div>
              </form>
            )}

            {visibleComments.length === 0 && !composer && (
              <div className="text-center py-8 px-3 text-xs text-[#73786B] leading-relaxed">
                <MessageSquare className="w-5 h-5 mx-auto mb-2 text-[#91CC35]" />
                {commentFilter === 'resolved'
                  ? 'Chưa có nhận xét nào được đánh dấu đã giải quyết.'
                  : 'Bôi đen một đoạn chữ trong bài viết rồi nhấn “Thêm nhận xét” để gắn trực tiếp vào đây.'}
              </div>
            )}

            {visibleComments.map((cmt) => {
              const isActive = activeCommentId === cmt.id;
              const isResolved = cmt.status === 'resolved';
              const isInvalidAnchor =
                invalidAnchorIds.has(cmt.id) || Boolean(cmt.anchorInvalid);
              const isEditingThis = editingCommentId === cmt.id;

              return (
                <div
                  key={cmt.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(cmt.id, el);
                    else cardRefs.current.delete(cmt.id);
                  }}
                  onClick={() => {
                    if (!isEditingThis) onSelectComment(cmt.id);
                  }}
                  className={`rounded-2xl border p-3.5 text-xs transition-all cursor-pointer ${
                    isActive
                      ? 'border-[#82661A] bg-[#F6F8DC] shadow-sm ring-1 ring-[#82661A]/25'
                      : isResolved
                        ? 'border-[#E3E9D6] bg-white/60 opacity-80 hover:opacity-100'
                        : 'border-[#DCE5CD] bg-white hover:border-[#91CC35]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#39732D] truncate block">
                        {cmt.commentKey ? `${cmt.commentKey} ` : ''}
                        {cmt.author || 'Người chấm'}
                      </span>
                      {cmt.timestampLabel && (
                        <span className="font-mono text-[10px] text-[#73786B] tabular-nums">
                          {cmt.timestampLabel}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title={isResolved ? 'Mở lại nhận xét' : 'Đánh dấu đã giải quyết'}
                        onClick={() => onToggleResolveComment(cmt)}
                        className={`p-1 rounded-lg transition-colors cursor-pointer ${
                          isResolved
                            ? 'text-[#39732D] hover:bg-[#E5F2C7]'
                            : 'text-[#73786B] hover:text-[#39732D] hover:bg-[#E5F2C7]'
                        }`}
                      >
                        {isResolved ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Sửa nhận xét"
                        onClick={() => {
                          setEditingCommentId(cmt.id);
                          setEditDraft(cmt.content);
                        }}
                        className="p-1 rounded-lg text-[#73786B] hover:text-[#39732D] hover:bg-[#F8F9ED] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Xóa nhận xét"
                        onClick={() => onDeleteComment(cmt.id)}
                        className="p-1 rounded-lg text-[#73786B] hover:text-[#854646] hover:bg-[#FAF0EE] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {cmt.quotedText && (
                    <p className="text-[11px] italic text-[#73786B] border-l-2 border-[#CBD8B4] pl-2 py-0.5 mb-2 line-clamp-2">
                      {`“${cmt.quotedText}”`}
                    </p>
                  )}

                  {isEditingThis ? (
                    <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-white border border-[#39732D] focus:outline-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentId(null);
                            setEditDraft('');
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] text-[#73786B] hover:bg-[#F8F9ED] cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(cmt.id)}
                          className="btn-forest px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[12.5px] leading-relaxed text-[#30342B] whitespace-pre-wrap">
                      {cmt.content}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t border-[#E3E9D6]/80 text-[10px]">
                    <span className="text-[#73786B]">
                      {cmt.commentType === 'general'
                        ? 'Nhận xét chung'
                        : cmt.commentType === 'footnote'
                          ? 'Ghi chú nhỏ'
                          : 'Neo trong bài'}
                    </span>
                    {isResolved && (
                      <span className="font-semibold text-[#39732D]">
                        · Đã giải quyết
                      </span>
                    )}
                    {isInvalidAnchor && cmt.commentType === 'anchored' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#82661A]">
                        · <AlertTriangle className="w-3 h-3" /> Mất neo (cần gắn lại)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUGGESTIONS TAB */}
      {activeTab === 'suggestions' && (
        <div className="flex-1 flex flex-col min-h-0">
          {pendingGroups.length > 0 && (
            <div className="px-3.5 py-2.5 border-b border-[#E3E9D6] bg-[#F8F9ED]/60 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onAcceptAllSuggestions}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#E5F2C7] text-[#2B5922] border border-[#B8DF70] hover:bg-[#DCE9B4] cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Chấp nhận tất cả</span>
              </button>
              <button
                type="button"
                onClick={onRejectAllSuggestions}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-[#FAF0EE] text-[#854646] border border-[#E4CECA] hover:bg-[#F3DDD9] cursor-pointer whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Từ chối tất cả</span>
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {pendingGroups.length === 0 ? (
              <div className="text-center py-8 px-3 text-xs text-[#73786B] leading-relaxed">
                <Check className="w-5 h-5 mx-auto mb-2 text-[#91CC35]" />
                <p>Không có đề xuất sửa nào đang chờ duyệt.</p>
                {resolvedSuggestionsCount > 0 && (
                  <p className="mt-1.5 text-[11px]">
                    {`Đã xử lý ${resolvedSuggestionsCount} đề xuất trong lịch sử bài viết.`}
                  </p>
                )}
              </div>
            ) : (
              pendingGroups.map((group) => {
                const isActive = activeSuggestionKey === group.key;
                const actionLabel = group.isReplacement
                  ? 'Thay thế'
                  : group.originalText
                    ? 'Lược bỏ'
                    : 'Thêm mới';
                const actionClass = group.isReplacement
                  ? 'text-[#2B5922] bg-[#EEF5DE] border border-[#CBD8B4]'
                  : group.originalText
                    ? 'text-[#C22F2F] bg-[#FFF5F5] border border-[#F0D0D0]'
                    : 'text-[#1E7A32] bg-[#F2F9F3] border border-[#CBE4CE]';
                return (
                  <div
                    key={group.key}
                    onClick={() => onSelectSuggestion(group)}
                    className={`rounded-2xl border p-3.5 text-xs transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#39732D] bg-[#F5F9EC] shadow-sm ring-1 ring-[#39732D]/20'
                        : 'border-[#DCE5CD] bg-white hover:border-[#91CC35]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#39732D] block truncate">
                          {group.author}
                        </span>
                        <span
                          className={`inline-block mt-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${actionClass}`}
                        >
                          {actionLabel}
                        </span>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="Chấp nhận đề xuất"
                          onClick={() => onAcceptSuggestion(group)}
                          className="p-1.5 rounded-lg bg-[#E5F2C7] text-[#2B5922] hover:bg-[#39732D] hover:text-white transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Từ chối đề xuất"
                          onClick={() => onRejectSuggestion(group)}
                          className="p-1.5 rounded-lg bg-[#FAF0EE] text-[#854646] hover:bg-[#854646] hover:text-white transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {group.isReplacement ? (
                      <div className="text-[12.5px] leading-relaxed break-words">
                        <span className="text-[#C22F2F] line-through decoration-[#C22F2F] decoration-[1.5px]">
                          {group.originalText}
                        </span>
                        <span className="mx-1.5 text-[#73786B] font-normal select-none">
                          →
                        </span>
                        <span className="text-[#1E7A32] font-medium">
                          {group.suggestedText}
                        </span>
                      </div>
                    ) : group.originalText ? (
                      <div className="text-[12.5px] leading-relaxed break-words">
                        <span className="text-[#C22F2F] line-through decoration-[#C22F2F] decoration-[1.5px]">
                          {group.originalText}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[12.5px] leading-relaxed break-words">
                        <span className="text-[#1E7A32] font-medium">
                          {group.suggestedText}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
