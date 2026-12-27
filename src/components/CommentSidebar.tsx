import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Edit3,
  MessageSquare,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { computeMarginCommentPositions } from '../lib/marginLayout.ts';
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
  composerAnchorTop?: number | null;
  anchorTops?: Record<string, number>;
  layout?: 'margin' | 'drawer';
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
  composerAnchorTop = null,
  anchorTops = {},
  layout = 'drawer',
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
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const composerInputRef = useRef<HTMLTextAreaElement>(null);

  const isMarginMode = layout === 'margin' && activeTab === 'comments';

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
    if (layout === 'drawer') {
      requestAnimationFrame(() => {
        const el = cardRefs.current.get(activeCommentId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    }
  }, [activeCommentId, comments, layout]);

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

  // Split visible comments into live-anchored margin comments vs unanchored/general/invalid-anchor comments
  const { anchoredVisible, unanchoredVisible } = useMemo(() => {
    const anchored: SampleComment[] = [];
    const unanchored: SampleComment[] = [];
    for (const c of visibleComments) {
      const hasLivePos = typeof anchorTops[c.id] === 'number' && !Number.isNaN(anchorTops[c.id]);
      if (hasLivePos && c.commentType !== 'general') {
        anchored.push(c);
      } else {
        unanchored.push(c);
      }
    }
    return { anchoredVisible: anchored, unanchoredVisible: unanchored };
  }, [visibleComments, anchorTops]);

  // Measure actual rendered height of each margin comment card so cards never overlap
  useLayoutEffect(() => {
    if (!isMarginMode) return;
    const measure = () => {
      const next: Record<string, number> = {};
      let changed = false;
      cardRefs.current.forEach((el, id) => {
        const h = Math.round(el.getBoundingClientRect().height);
        if (h > 0) {
          next[id] = h;
          if (Math.abs((cardHeights[id] || 0) - h) > 1) changed = true;
        }
      });
      if (composer && cardRefs.current.has('__composer__')) {
        const ch = Math.round(cardRefs.current.get('__composer__')!.getBoundingClientRect().height);
        if (ch > 0 && Math.abs((cardHeights.__composer__ || 0) - ch) > 1) {
          next.__composer__ = ch;
          changed = true;
        }
      }
      if (changed) {
        setCardHeights((prev) => ({ ...prev, ...next }));
      }
    };
    measure();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      cardRefs.current.forEach((el) => ro.observe(el));
    }
    return () => ro?.disconnect();
  }, [isMarginMode, anchoredVisible, composer, editingCommentId, commentFilter]);

  const marginLayout = useMemo(() => {
    if (!isMarginMode) return { items: [], totalHeight: 0, byId: new Map<string, number>() };
    const inputs = anchoredVisible.map((c) => ({
      id: c.id,
      anchorTop: anchorTops[c.id] ?? 16,
      height: cardHeights[c.id] || 118,
    }));
    if (composer) {
      inputs.push({
        id: '__composer__',
        anchorTop: typeof composerAnchorTop === 'number' ? composerAnchorTop : 16,
        height: cardHeights.__composer__ || 176,
      });
    }
    const activeLayoutId = composer ? '__composer__' : activeCommentId;
    const result = computeMarginCommentPositions(inputs, activeLayoutId, {
      gap: 10,
      minTop: 12,
    });
    const byId = new Map<string, number>();
    for (const item of result.items) {
      byId.set(item.id, item.top);
    }
    return { ...result, byId };
  }, [isMarginMode, anchoredVisible, anchorTops, cardHeights, composer, composerAnchorTop, activeCommentId]);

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

  const renderComposerCard = () => (
    <form
      onSubmit={handleComposerSubmit}
      className="rounded-2xl border-2 border-[#2F7A3E] bg-white p-3.5 shadow-sm space-y-2.5"
    >
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#39732D]">
        <span>{defaultAuthor}</span>
        <span className="font-normal text-[#73786B]">Nhận xét mới</span>
      </div>
      {composer?.quotedText && (
        <p className="text-[11px] italic text-[#52574C] bg-[#F8F9ED] border-l-2 border-[#2F7A3E] pl-2.5 py-1 rounded-r-lg line-clamp-2">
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
        className="w-full px-2.5 py-2 rounded-xl text-xs leading-relaxed bg-white border border-[#DCE5CD] focus:border-[#2F7A3E] focus:outline-none resize-none"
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
  );

  const renderCommentCard = (cmt: SampleComment, isPositioned = false) => {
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
        className={`rounded-2xl border p-3 text-xs transition-all cursor-pointer ${
          isActive
            ? 'border-[#2F7A3E] border-l-[3px] border-l-[#2F7A3E] bg-white shadow-sm'
            : isResolved
              ? 'border-[#E3E9D6] bg-white/75 opacity-75 hover:opacity-100'
              : 'border-[#DCE5CD] bg-white hover:border-[#91CC35]'
        } ${isPositioned ? 'w-full' : ''}`}
      >
        <div className="flex items-start justify-between gap-2 mb-1">
          <div className="min-w-0">
            <span className="font-semibold text-[#39732D] truncate block text-[11.5px]">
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
              className="p-1 rounded-lg text-[#73786B] hover:text-[#C22F2F] hover:bg-[#FFF5F5] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {cmt.quotedText && !isPositioned && (
          <p className="text-[10.5px] italic text-[#73786B] border-l-2 border-[#CBD8B4] pl-2 py-0.5 mb-1.5 line-clamp-1">
            {`“${cmt.quotedText}”`}
          </p>
        )}

        {isEditingThis ? (
          <div className="space-y-2 mt-1" onClick={(e) => e.stopPropagation()}>
            <textarea
              rows={3}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveEdit(cmt.id);
                } else if (e.key === 'Escape') {
                  setEditingCommentId(null);
                  setEditDraft('');
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-xl text-xs bg-white border border-[#2F7A3E] focus:outline-none"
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
          <p className="text-[12px] leading-relaxed text-[#30342B] whitespace-pre-wrap break-words">
            {cmt.content}
          </p>
        )}

        {(isResolved || (isInvalidAnchor && cmt.commentType === 'anchored') || cmt.commentType === 'general') && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 pt-1.5 border-t border-[#E3E9D6]/80 text-[10px]">
            {cmt.commentType === 'general' && (
              <span className="text-[#73786B]">Nhận xét chung</span>
            )}
            {isResolved && (
              <span className="font-semibold text-[#39732D]">Đã giải quyết</span>
            )}
            {isInvalidAnchor && cmt.commentType === 'anchored' && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#9A4E16]">
                <AlertTriangle className="w-3 h-3" /> Mất neo (cần gắn lại)
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Thanh nhận xét và đề xuất"
      className={`flex flex-col bg-[#FCFCF5]/95 border-l border-[#E3E9D6] w-full lg:w-[320px] xl:w-[340px] shrink-0 ${
        layout === 'drawer' ? 'h-full max-h-full overflow-hidden' : isMarginMode ? 'h-full min-h-[460px]' : 'max-h-full overflow-hidden'
      }`}
    >
      {/* Sidebar Header + Tabs */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-[#E3E9D6] bg-white/90 flex items-center justify-between gap-2 shrink-0">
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
        <div className={`flex-1 flex flex-col ${isMarginMode ? '' : 'min-h-0'}`}>
          {/* Open / Resolved Filter */}
          <div className="px-3.5 py-2 border-b border-[#E3E9D6] flex items-center gap-1.5 bg-[#F8F9ED]/65 shrink-0">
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

          {isMarginMode ? (
            /* DESKTOP GOOGLE DOCS MARGIN LAYOUT: cards move naturally with essay text anchors */
            <div className="flex-1 flex flex-col px-3 pb-6">
              {anchoredVisible.length === 0 && !composer && unanchoredVisible.length === 0 ? (
                <div className="text-center py-10 px-3 text-xs text-[#73786B] leading-relaxed">
                  <MessageSquare className="w-5 h-5 mx-auto mb-2 text-[#91CC35]" />
                  {commentFilter === 'resolved'
                    ? 'Chưa có nhận xét nào được đánh dấu đã giải quyết.'
                    : 'Bôi đen chữ trong bài viết rồi nhấn “Thêm nhận xét” để ghim nhận xét cạnh đúng đoạn văn.'}
                </div>
              ) : (
                <>
                  {/* Positioned Anchored Cards */}
                  <div
                    className="relative w-full"
                    style={{
                      minHeight: `${Math.max(
                        anchoredVisible.length > 0 || composer ? 180 : 0,
                        marginLayout.totalHeight,
                      )}px`,
                    }}
                  >
                    {composer && (
                      <div
                        ref={(el) => {
                          if (el) cardRefs.current.set('__composer__', el);
                          else cardRefs.current.delete('__composer__');
                        }}
                        style={{
                          top: `${marginLayout.byId.get('__composer__') ?? composerAnchorTop ?? 12}px`,
                          transition: 'top 150ms ease-out',
                        }}
                        className="absolute inset-x-0 z-10"
                      >
                        {renderComposerCard()}
                      </div>
                    )}

                    {anchoredVisible.map((cmt) => {
                      const top = marginLayout.byId.get(cmt.id) ?? anchorTops[cmt.id] ?? 12;
                      const isActive = activeCommentId === cmt.id;
                      return (
                        <div
                          key={cmt.id}
                          style={{
                            top: `${top}px`,
                            transition: 'top 150ms ease-out',
                          }}
                          className={`absolute inset-x-0 ${isActive ? 'z-[5]' : 'z-[1]'}`}
                        >
                          {renderCommentCard(cmt, true)}
                        </div>
                      );
                    })}
                  </div>

                  {/* Unanchored / General / Invalid-Anchor comments neatly stacked below */}
                  {unanchoredVisible.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-[#E3E9D6] space-y-2.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#73786B] px-0.5">
                        {`Nhận xét chung / chưa neo (${unanchoredVisible.length})`}
                      </p>
                      {unanchoredVisible.map((cmt) => renderCommentCard(cmt, false))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            /* MOBILE / TABLET DRAWER LAYOUT */
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {composer && renderComposerCard()}
              {visibleComments.length === 0 && !composer ? (
                <div className="text-center py-8 px-3 text-xs text-[#73786B] leading-relaxed">
                  <MessageSquare className="w-5 h-5 mx-auto mb-2 text-[#91CC35]" />
                  {commentFilter === 'resolved'
                    ? 'Chưa có nhận xét nào được đánh dấu đã giải quyết.'
                    : 'Bôi đen một đoạn chữ trong bài viết rồi nhấn “Thêm nhận xét” để gắn trực tiếp vào đây.'}
                </div>
              ) : (
                visibleComments.map((cmt) => renderCommentCard(cmt, false))
              )}
            </div>
          )}
        </div>
      )}

      {/* SUGGESTIONS TAB — Compact Single-Line Google Docs Index */}
      {activeTab === 'suggestions' && (
        <div className="flex-1 flex flex-col min-h-0">
          {pendingGroups.length > 0 && (
            <div className="px-3 py-2 border-b border-[#E3E9D6] bg-[#F8F9ED]/70 flex items-center justify-between gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onAcceptAllSuggestions}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-semibold bg-[#E5F2C7] text-[#2B5922] border border-[#B8DF70] hover:bg-[#DCE9B4] cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Chấp nhận hết</span>
              </button>
              <button
                type="button"
                onClick={onRejectAllSuggestions}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-semibold bg-[#FFF5F5] text-[#C22F2F] border border-[#F0D0D0] hover:bg-[#FDECEC] cursor-pointer whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Từ chối hết</span>
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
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
                const isExpanded = activeSuggestionKey === group.key;
                const badgeText = group.isReplacement
                  ? 'THAY THẾ'
                  : group.originalText
                    ? 'LƯỢC BỎ'
                    : 'THÊM MỚI';
                const badgeClass = group.isReplacement
                  ? 'text-[#2B5922] bg-[#EEF5DE] border-[#CBD8B4]'
                  : group.originalText
                    ? 'text-[#C22F2F] bg-[#FFF5F5] border-[#F0D0D0]'
                    : 'text-[#1E7A32] bg-[#F2F9F3] border-[#CBE4CE]';

                return (
                  <div
                    key={group.key}
                    className={`rounded-xl border transition-colors ${
                      isExpanded
                        ? 'border-[#2F7A3E] bg-white shadow-xs'
                        : 'border-[#E3E9D6] bg-white/90 hover:border-[#91CC35]'
                    }`}
                  >
                    {/* Single-Line Compact Row */}
                    <button
                      type="button"
                      onClick={() => onSelectSuggestion(group)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-left cursor-pointer min-w-0"
                    >
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-semibold tracking-wide border ${badgeClass}`}
                      >
                        {badgeText}
                      </span>

                      <span className="flex-1 min-w-0 truncate text-[11.5px]">
                        {group.isReplacement ? (
                          <>
                            <span className="text-[#C22F2F] line-through decoration-[#C22F2F]">
                              {group.originalText}
                            </span>
                            <span className="mx-1 text-[#73786B]">→</span>
                            <span className="text-[#1E7A32] font-medium">
                              {group.suggestedText}
                            </span>
                          </>
                        ) : group.originalText ? (
                          <span className="text-[#C22F2F] line-through decoration-[#C22F2F]">
                            {group.originalText}
                          </span>
                        ) : (
                          <span className="text-[#1E7A32] font-medium">
                            {group.suggestedText}
                          </span>
                        )}
                      </span>

                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[#2F7A3E] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#73786B] shrink-0" />
                      )}
                    </button>

                    {/* Expanded Detail Drawer (only shown when this row is selected) */}
                    {isExpanded && (
                      <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#E3E9D6] space-y-2 text-[11.5px]">
                        <div className="leading-relaxed break-words">
                          {group.isReplacement ? (
                            <>
                              <span className="text-[#C22F2F] line-through decoration-[#C22F2F] decoration-[1.5px]">
                                {group.originalText}
                              </span>
                              <span className="mx-1.5 text-[#73786B]">→</span>
                              <span className="text-[#1E7A32] font-medium">
                                {group.suggestedText}
                              </span>
                            </>
                          ) : group.originalText ? (
                            <span className="text-[#C22F2F] line-through decoration-[#C22F2F] decoration-[1.5px]">
                              {group.originalText}
                            </span>
                          ) : (
                            <span className="text-[#1E7A32] font-medium">
                              {group.suggestedText}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[10.5px] text-[#73786B] truncate">
                            {group.author}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onAcceptSuggestion(group)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-[#39732D] text-white hover:bg-[#2B5922] cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Chấp nhận</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectSuggestion(group)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-[#FFF5F5] text-[#C22F2F] border border-[#F0D0D0] hover:bg-[#FDECEC] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              <span>Từ chối</span>
                            </button>
                          </div>
                        </div>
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
