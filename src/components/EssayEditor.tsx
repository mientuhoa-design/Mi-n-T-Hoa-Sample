import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import Highlight from '@tiptap/extension-highlight';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Highlighter,
  History,
  Italic,
  List,
  MessageSquare,
  MessageSquarePlus,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  PenLine,
  Plus,
  Redo2,
  Replace,
  StickyNote,
  Underline as UnderlineIcon,
  Undo2,
  Wand2,
  XCircle,
} from 'lucide-react';
import { generateSafeId } from '../lib/docUtils.ts';
import {
  NavHighlightExtension,
  setActiveNavHighlight,
} from '../lib/navHighlightExtension.ts';
import { SuggestingExtension } from '../lib/suggestingExtension.ts';
import {
  acceptAllSuggestionsInEditor,
  acceptSuggestionInEditor,
  detectInvalidCommentAnchors,
  groupPendingSuggestions,
  reconcileSuggestionsWithDoc,
  rejectAllSuggestionsInEditor,
  rejectSuggestionInEditor,
  type GroupedSuggestion,
} from '../lib/suggestionEngine.ts';
import {
  CommentAnchorMark,
  DeletionMark,
  InlineNoteMark,
  InsertionMark,
} from '../lib/tiptapMarks.ts';
import type {
  EditorMode,
  RevisionType,
  SampleComment,
  SampleRevision,
  SampleSuggestion,
  TiptapDoc,
} from '../types.ts';
import { CommentSidebar } from './CommentSidebar.tsx';

export interface EssayEditorHandle {
  anchorSelectionToComment: (commentId: string, label?: string) => string;
  getSelectedText: () => string;
  scrollToComment: (commentId: string) => void;
  focusCommentInSidebar: (commentId: string) => void;
}

interface EssayEditorProps {
  sampleId: string;
  resetKey?: string | number;
  annotatedDoc: TiptapDoc;
  originalContent: string;
  comments: SampleComment[];
  revisions: SampleRevision[];
  pendingRevisions: Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[];
  suggestions: SampleSuggestion[];
  defaultAuthor: string;
  ownerId: string;
  onDocChange: (nextDoc: TiptapDoc) => void;
  onOriginalChange: (nextOriginal: string) => void;
  onRecordRevision: (rev: {
    revisionType: RevisionType;
    originalText: string;
    suggestedText: string;
    anchorId: string;
    note: string;
  }) => void;
  onSuggestionsChange: (nextSuggestions: SampleSuggestion[]) => void;
  onCreateCommentFromSelection: (
    selectedText: string,
    initialContent?: string,
  ) => { id: string; label?: string };
  onUpdateComment: (id: string, patch: Partial<SampleComment>) => void;
  onDeleteComment: (id: string) => void;
  onToggleResolveComment: (comment: SampleComment) => void;
  onInvalidAnchorsChange?: (invalidIds: Set<string>) => void;
  editorRef?: React.Ref<EssayEditorHandle>;
}

const HIGHLIGHT_SWATCHES = [
  { color: '#F0F5BD', label: 'Vàng nắng' },
  { color: '#E5F2C7', label: 'Xanh lá non' },
  { color: '#FBE9DE', label: 'Cam đào nhạt' },
  { color: '#E2EEF5', label: 'Xanh sương' },
] as const;

const REVISION_LABEL: Record<RevisionType, string> = {
  insert: 'Thêm mới',
  delete: 'Lược bỏ',
  replace: 'Thay thế',
  highlight: 'Highlight',
  note: 'Ghi chú',
};

export const EssayEditor: React.FC<EssayEditorProps> = ({
  sampleId,
  resetKey = 0,
  annotatedDoc,
  originalContent,
  comments,
  revisions,
  pendingRevisions,
  suggestions,
  defaultAuthor,
  ownerId,
  onDocChange,
  onOriginalChange,
  onRecordRevision,
  onSuggestionsChange,
  onCreateCommentFromSelection,
  onUpdateComment,
  onDeleteComment,
  onToggleResolveComment,
  onInvalidAnchorsChange,
  editorRef,
}) => {
  const [activeTab, setActiveTab] = useState<'editor' | 'original' | 'history'>('editor');
  const [editorMode, setEditorMode] = useState<EditorMode>('editing');
  const editorModeRef = useRef<EditorMode>('editing');
  const authorRef = useRef<string>(defaultAuthor || 'Từ Hoa Miên');

  // Keep refs synchronized without re-creating the Tiptap editor instance
  useEffect(() => {
    editorModeRef.current = editorMode;
  }, [editorMode]);
  useEffect(() => {
    authorRef.current = defaultAuthor || 'Từ Hoa Miên';
  }, [defaultAuthor]);

  const [showReplaceBar, setShowReplaceBar] = useState(false);
  const [replacementText, setReplacementText] = useState('');
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>('#F0F5BD');

  // Sidebar & two-way sync state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'comments' | 'suggestions'>('comments');
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [activeSuggestionKey, setActiveSuggestionKey] = useState<string | null>(null);
  const [floatingPos, setFloatingPos] = useState<{ top: number; left: number } | null>(null);
  const [composer, setComposer] = useState<{
    quotedText: string;
    from: number;
    to: number;
  } | null>(null);

  const [stickyTopOffset, setStickyTopOffset] = useState(124);
  const [stickyToolbarHeight, setStickyToolbarHeight] = useState(92);
  const [anchorTops, setAnchorTops] = useState<Record<string, number>>({});
  const [composerAnchorTop, setComposerAnchorTop] = useState<number | null>(null);

  const surfaceWrapperRef = useRef<HTMLDivElement>(null);
  const stickyToolbarRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<SampleSuggestion[]>(suggestions);
  useEffect(() => {
    suggestionsRef.current = suggestions;
  }, [suggestions]);

  const onSuggestionsChangeRef = useRef(onSuggestionsChange);
  useEffect(() => {
    onSuggestionsChangeRef.current = onSuggestionsChange;
  }, [onSuggestionsChange]);

  const onInvalidAnchorsChangeRef = useRef(onInvalidAnchorsChange);
  useEffect(() => {
    onInvalidAnchorsChangeRef.current = onInvalidAnchorsChange;
  }, [onInvalidAnchorsChange]);

  const commentsRef = useRef(comments);
  useEffect(() => {
    commentsRef.current = comments;
  }, [comments]);

  const syncDerivedState = useCallback(
    (docJson: TiptapDoc) => {
      const reconciled = reconcileSuggestionsWithDoc(
        docJson,
        sampleId,
        suggestionsRef.current,
        authorRef.current,
        ownerId,
      );
      onSuggestionsChangeRef.current(reconciled);

      const invalidIds = detectInvalidCommentAnchors(docJson, commentsRef.current);
      onInvalidAnchorsChangeRef.current?.(invalidIds);
    },
    [sampleId, ownerId],
  );

  // Dynamically track sticky header heights (site Header + AdminPanel action bar + editor toolbar)
  // so the sticky editor toolbar and sidebar align cleanly without overlapping at any breakpoint.
  useEffect(() => {
    const measureOffsets = () => {
      const siteHeader = document.querySelector<HTMLElement>('header.glass-nav');
      const adminBar = document.querySelector<HTMLElement>('[data-admin-sticky-bar="true"]');
      const headerH = siteHeader ? siteHeader.getBoundingClientRect().height : 0;
      const adminH = adminBar ? adminBar.getBoundingClientRect().height : 0;
      setStickyTopOffset(Math.max(0, Math.round(headerH + adminH)));
      if (stickyToolbarRef.current) {
        setStickyToolbarHeight(Math.round(stickyToolbarRef.current.getBoundingClientRect().height));
      }
    };
    measureOffsets();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureOffsets) : null;
    const siteHeader = document.querySelector<HTMLElement>('header.glass-nav');
    const adminBar = document.querySelector<HTMLElement>('[data-admin-sticky-bar="true"]');
    if (ro && siteHeader) ro.observe(siteHeader);
    if (ro && adminBar) ro.observe(adminBar);
    if (ro && stickyToolbarRef.current) ro.observe(stickyToolbarRef.current);
    window.addEventListener('resize', measureOffsets);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureOffsets);
    };
  }, [activeTab, editorMode, suggestions.length, showReplaceBar]);

  const updateFloatingToolbar = useCallback((ed: ReturnType<typeof useEditor>) => {
    if (!ed || !surfaceWrapperRef.current) {
      setFloatingPos(null);
      return;
    }
    const { from, to } = ed.state.selection;
    if (to <= from) {
      setFloatingPos(null);
      return;
    }
    try {
      const start = ed.view.coordsAtPos(from);
      const end = ed.view.coordsAtPos(to);
      const wrapRect = surfaceWrapperRef.current.getBoundingClientRect();
      const stickyBottom = stickyToolbarRef.current
        ? stickyToolbarRef.current.getBoundingClientRect().bottom
        : 0;
      const selTopViewport = Math.min(start.top, end.top);
      const selBottomViewport = Math.max(start.bottom, end.bottom);

      // Hide floating toolbar if selection itself is scrolled under the sticky toolbar
      if (selBottomViewport < stickyBottom + 4) {
        setFloatingPos(null);
        return;
      }

      const midX = (start.left + end.right) / 2 - wrapRect.left;
      // Flip below selection when there isn't enough room above without hitting the sticky toolbar
      const showBelow = selTopViewport - stickyBottom < 50;
      const topY = showBelow
        ? selBottomViewport - wrapRect.top + 8
        : selTopViewport - wrapRect.top - 46;
      const clampedLeft = Math.max(88, Math.min(midX, Math.max(120, wrapRect.width - 110)));
      setFloatingPos({
        top: Math.max(6, topY),
        left: clampedLeft,
      });
    } catch {
      setFloatingPos(null);
    }
  }, []);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [3] },
        }),
        Highlight.configure({ multicolor: true }),
        InsertionMark,
        DeletionMark,
        InlineNoteMark,
        CommentAnchorMark,
        NavHighlightExtension,
        SuggestingExtension.configure({
          getMode: () => editorModeRef.current,
          getAuthor: () => authorRef.current,
        }),
      ],
      content: annotatedDoc,
      immediatelyRender: true,
      onUpdate: ({ editor: ed }) => {
        const json = ed.getJSON() as TiptapDoc;
        onDocChange(json);
        syncDerivedState(json);
      },
      onSelectionUpdate: ({ editor: ed }) => {
        const { from, to } = ed.state.selection;
        if (to > from) {
          const text = ed.state.doc.textBetween(from, to, ' ').trim();
          setSelectedSnippet(text.slice(0, 140));
          updateFloatingToolbar(ed);
        } else {
          setSelectedSnippet('');
          setFloatingPos(null);
        }
      },
      onBlur: () => {
        // Hide floating toolbar softly while preserving composer state if open
        setTimeout(() => {
          setFloatingPos(null);
        }, 120);
      },
    },
    [sampleId, resetKey],
  );

  // Sync suggestions and invalid anchors on initial sample load (without overwriting history)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    syncDerivedState(editor.getJSON() as TiptapDoc);
  }, [editor, sampleId, resetKey, syncDerivedState]);

  // Reposition or hide floating selection toolbar on page scroll so it never overlaps sticky toolbar
  useEffect(() => {
    if (!editor || !selectedSnippet || composer) return;
    const onScroll = () => updateFloatingToolbar(editor);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [editor, selectedSnippet, composer, updateFloatingToolbar]);

  // Measure vertical position of every live comment anchor inside the essay so margin cards
  // sit directly beside their text and move naturally with document edits and resizes.
  const measureAnchorTops = useCallback(() => {
    if (!editor || editor.isDestroyed || !surfaceWrapperRef.current) return;
    const wrapRect = surfaceWrapperRef.current.getBoundingClientRect();
    const dom = editor.view.dom as HTMLElement;
    // Sidebar header + open/resolved filter bar occupies ~92px at top of the margin column
    const SIDEBAR_HEADER_OFFSET = 92;
    const next: Record<string, number> = {};
    for (const cmt of commentsRef.current) {
      if (cmt.commentType === 'general') continue;
      const el = dom.querySelector<HTMLElement>(
        `[data-comment-id="${CSS.escape(cmt.id)}"]`,
      );
      if (el) {
        const r = el.getBoundingClientRect();
        next[cmt.id] = Math.max(12, Math.round(r.top - wrapRect.top - SIDEBAR_HEADER_OFFSET));
      }
    }
    setAnchorTops(next);
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || activeTab !== 'editor') return;
    const raf = requestAnimationFrame(measureAnchorTops);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureAnchorTops) : null;
    if (ro && surfaceWrapperRef.current) ro.observe(surfaceWrapperRef.current);
    window.addEventListener('resize', measureAnchorTops);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measureAnchorTops);
    };
  }, [editor, activeTab, annotatedDoc, comments, sidebarOpen, sidebarTab, measureAnchorTops]);

  const invalidAnchorIds = useMemo(
    () => detectInvalidCommentAnchors(annotatedDoc, comments),
    [annotatedDoc, comments],
  );

  const pendingGroups = useMemo(
    () => groupPendingSuggestions(suggestions),
    [suggestions],
  );

  const openSidebarTo = useCallback((tab: 'comments' | 'suggestions') => {
    setSidebarTab(tab);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDrawerOpen(true);
    } else {
      setSidebarOpen(true);
    }
  }, []);

  const scrollElementBelowSticky = useCallback(
    (el: HTMLElement) => {
      const stickyBottom = stickyToolbarRef.current
        ? stickyToolbarRef.current.getBoundingClientRect().bottom
        : stickyTopOffset + stickyToolbarHeight;
      const rect = el.getBoundingClientRect();
      const safeTop = stickyBottom + 28;
      const safeBottom = window.innerHeight - 64;
      if (rect.top < safeTop || rect.bottom > safeBottom) {
        const desiredViewportY = Math.max(
          safeTop,
          (stickyBottom + window.innerHeight) / 2 - rect.height / 2,
        );
        const targetScrollY = window.scrollY + rect.top - desiredViewportY;
        window.scrollTo({ top: Math.max(0, targetScrollY), behavior: 'smooth' });
      }
    },
    [stickyTopOffset, stickyToolbarHeight],
  );

  const scrollToDomSelector = useCallback(
    (selector: string) => {
      if (!editor || editor.isDestroyed) return;
      const dom = editor.view.dom as HTMLElement;
      const el = dom.querySelector<HTMLElement>(selector);
      if (el) {
        scrollElementBelowSticky(el);
      }
    },
    [editor, scrollElementBelowSticky],
  );

  const scrollToComment = useCallback(
    (commentId: string) => {
      setActiveCommentId(commentId);
      setActiveSuggestionKey(null);
      setActiveTab('editor');
      setSidebarTab('comments');
      setActiveNavHighlight(editor, { kind: 'comment', id: commentId });
      requestAnimationFrame(() => {
        scrollToDomSelector(`[data-comment-id="${CSS.escape(commentId)}"]`);
      });
    },
    [editor, scrollToDomSelector],
  );

  const focusCommentInSidebar = useCallback(
    (commentId: string) => {
      setActiveCommentId(commentId);
      setActiveSuggestionKey(null);
      setActiveNavHighlight(editor, { kind: 'comment', id: commentId });
      openSidebarTo('comments');
    },
    [editor, openSidebarTo],
  );

  const scrollToSuggestionGroup = useCallback(
    (group: GroupedSuggestion) => {
      setActiveSuggestionKey(group.key);
      setActiveCommentId(null);
      setActiveTab('editor');
      setActiveNavHighlight(editor, {
        kind: 'suggestion',
        suggestionId: group.primaryId,
        groupId: group.groupId || undefined,
      });
      requestAnimationFrame(() => {
        const selector = group.groupId
          ? `[data-group-id="${CSS.escape(group.groupId)}"]`
          : `[data-suggestion-id="${CSS.escape(group.primaryId)}"]`;
        scrollToDomSelector(selector);
      });
    },
    [editor, scrollToDomSelector],
  );

  // Two-way sync: clicking anchored text inside editor reveals matching comment/suggestion
  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const anchorEl = target.closest<HTMLElement>('[data-comment-id]');
    if (anchorEl) {
      const cid = anchorEl.getAttribute('data-comment-id');
      if (cid) {
        setActiveCommentId(cid);
        setActiveSuggestionKey(null);
        setActiveNavHighlight(editor, { kind: 'comment', id: cid });
        openSidebarTo('comments');
        return;
      }
    }
    const sugEl = target.closest<HTMLElement>('[data-suggestion-id], [data-group-id]');
    if (sugEl) {
      const gid = sugEl.getAttribute('data-group-id');
      const sid = sugEl.getAttribute('data-suggestion-id');
      const matched = pendingGroups.find((g) =>
        gid ? g.groupId === gid : g.primaryId === sid || g.items.some((x) => x.id === sid),
      );
      if (matched) {
        setActiveSuggestionKey(matched.key);
        setActiveCommentId(null);
        setActiveNavHighlight(editor, {
          kind: 'suggestion',
          suggestionId: matched.primaryId,
          groupId: matched.groupId || undefined,
        });
        openSidebarTo('suggestions');
        return;
      }
    }
    // Clicking neutral essay text clears active navigation outline
    setActiveCommentId(null);
    setActiveSuggestionKey(null);
    setActiveNavHighlight(editor, null);
  };

  useImperativeHandle(editorRef, () => ({
    anchorSelectionToComment: (commentId: string, label?: string) => {
      if (!editor) return '';
      const { from, to } = editor.state.selection;
      if (to <= from) return '';
      const text = editor.state.doc.textBetween(from, to, ' ').trim();
      editor
        .chain()
        .focus()
        .setMark('commentAnchor', { commentId, label: label || '' })
        .run();
      return text;
    },
    getSelectedText: () => {
      if (!editor) return '';
      const { from, to } = editor.state.selection;
      if (to <= from) return '';
      return editor.state.doc.textBetween(from, to, ' ').trim();
    },
    scrollToComment,
    focusCommentInSidebar,
  }));

  // Helper to commit resolved suggestion status records cleanly
  const markSuggestionsResolved = (
    targetIds: Set<string>,
    nextStatus: 'accepted' | 'rejected',
  ) => {
    const nowIso = new Date().toISOString();
    const resolvedBy = authorRef.current;
    const updated = suggestionsRef.current.map((s) =>
      targetIds.has(s.id)
        ? { ...s, status: nextStatus, resolvedAt: nowIso, resolvedBy }
        : s,
    );
    suggestionsRef.current = updated;
    onSuggestionsChange(updated);
  };

  const handleAcceptGroup = (group: GroupedSuggestion) => {
    if (!editor) return;
    const targetIds = new Set(group.items.map((x) => x.id));
    markSuggestionsResolved(targetIds, 'accepted');
    acceptSuggestionInEditor(editor, group.primaryId, group.groupId || undefined);
    onRecordRevision({
      revisionType: group.isReplacement
        ? 'replace'
        : group.originalText
          ? 'delete'
          : 'insert',
      originalText: group.originalText,
      suggestedText: group.suggestedText,
      anchorId: group.groupId || group.primaryId,
      note: 'Đã chấp nhận đề xuất',
    });
    setActiveNavHighlight(editor, null);
    setActiveSuggestionKey(null);
  };

  const handleRejectGroup = (group: GroupedSuggestion) => {
    if (!editor) return;
    const targetIds = new Set(group.items.map((x) => x.id));
    markSuggestionsResolved(targetIds, 'rejected');
    rejectSuggestionInEditor(editor, group.primaryId, group.groupId || undefined);
    onRecordRevision({
      revisionType: group.isReplacement
        ? 'replace'
        : group.originalText
          ? 'delete'
          : 'insert',
      originalText: group.originalText,
      suggestedText: group.suggestedText,
      anchorId: group.groupId || group.primaryId,
      note: 'Đã từ chối đề xuất',
    });
    setActiveNavHighlight(editor, null);
    setActiveSuggestionKey(null);
  };

  const handleAcceptAll = () => {
    if (!editor || pendingGroups.length === 0) return;
    const allIds = new Set(suggestionsRef.current.filter((s) => s.status === 'pending').map((s) => s.id));
    markSuggestionsResolved(allIds, 'accepted');
    acceptAllSuggestionsInEditor(editor);
    setActiveNavHighlight(editor, null);
    setActiveSuggestionKey(null);
  };

  const handleRejectAll = () => {
    if (!editor || pendingGroups.length === 0) return;
    const allIds = new Set(suggestionsRef.current.filter((s) => s.status === 'pending').map((s) => s.id));
    markSuggestionsResolved(allIds, 'rejected');
    rejectAllSuggestionsInEditor(editor);
    setActiveNavHighlight(editor, null);
    setActiveSuggestionKey(null);
  };

  const handleStepSuggestion = (delta: -1 | 1) => {
    if (pendingGroups.length === 0) return;
    const curIdx = pendingGroups.findIndex((g) => g.key === activeSuggestionKey);
    const nextIdx =
      curIdx === -1
        ? delta === 1
          ? 0
          : pendingGroups.length - 1
        : (curIdx + delta + pendingGroups.length) % pendingGroups.length;
    const next = pendingGroups[nextIdx];
    scrollToSuggestionGroup(next);
    openSidebarTo('suggestions');
  };

  // Manual toolbar controls now integrate cleanly with suggestionId/groupId
  const handleToggleInsert = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (to > from) {
      const selected = editor.state.doc.textBetween(from, to, ' ').trim();
      const sugId = generateSafeId('sug-ins');
      editor
        .chain()
        .focus()
        .setMark('insertion', {
          suggestionId: sugId,
          author: authorRef.current,
          createdAt: new Date().toISOString(),
        })
        .run();
      if (selected) {
        onRecordRevision({
          revisionType: 'insert',
          originalText: '',
          suggestedText: selected,
          anchorId: sugId,
          note: 'Đánh dấu đề xuất thêm',
        });
      }
      return;
    }
    editor.chain().focus().toggleMark('insertion', {
      suggestionId: generateSafeId('sug-ins'),
      author: authorRef.current,
      createdAt: new Date().toISOString(),
    }).run();
  };

  const handleToggleDelete = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (to > from) {
      const selected = editor.state.doc.textBetween(from, to, ' ').trim();
      const sugId = generateSafeId('sug-del');
      editor
        .chain()
        .focus()
        .setMark('deletion', {
          suggestionId: sugId,
          author: authorRef.current,
          createdAt: new Date().toISOString(),
        })
        .run();
      if (selected) {
        onRecordRevision({
          revisionType: 'delete',
          originalText: selected,
          suggestedText: '',
          anchorId: sugId,
          note: 'Đánh dấu lược bỏ',
        });
      }
      return;
    }
    editor.chain().focus().toggleMark('deletion', {
      suggestionId: generateSafeId('sug-del'),
      author: authorRef.current,
      createdAt: new Date().toISOString(),
    }).run();
  };

  const handleApplyHighlight = (color: string) => {
    if (!editor) return;
    setActiveHighlightColor(color);
    const { from, to } = editor.state.selection;
    const selected = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
    if (editor.isActive('highlight', { color })) {
      editor.chain().focus().unsetHighlight().run();
      return;
    }
    editor.chain().focus().setHighlight({ color }).run();
    if (selected) {
      const swatch = HIGHLIGHT_SWATCHES.find((s) => s.color === color);
      onRecordRevision({
        revisionType: 'highlight',
        originalText: selected,
        suggestedText: '',
        anchorId: '',
        note: swatch ? `Highlight lưu ý (${swatch.label})` : 'Highlight lưu ý',
      });
    }
  };

  const handleToggleInlineNote = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selected = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
    editor.chain().focus().toggleMark('inlineNote').run();
    if (selected) {
      onRecordRevision({
        revisionType: 'note',
        originalText: '',
        suggestedText: selected,
        anchorId: '',
        note: 'Ghi chú nội dòng trong bài',
      });
    }
  };

  const handleOpenReplace = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (to <= from) return;
    setReplacementText('');
    setShowReplaceBar(true);
  };

  const handleApplyReplace = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const cleanNew = replacementText.trim();
    if (to <= from || !cleanNew) {
      setShowReplaceBar(false);
      return;
    }
    const oldText = editor.state.doc.textBetween(from, to, ' ');
    const groupId = generateSafeId('grp');
    const insId = generateSafeId('sug-ins');
    const delId = generateSafeId('sug-del');
    const nowIso = new Date().toISOString();

    editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to },
        [
          {
            type: 'text',
            text: oldText,
            marks: [
              {
                type: 'deletion',
                attrs: {
                  suggestionId: delId,
                  groupId,
                  author: authorRef.current,
                  createdAt: nowIso,
                },
              },
            ],
          },
          {
            type: 'text',
            text: cleanNew,
            marks: [
              {
                type: 'insertion',
                attrs: {
                  suggestionId: insId,
                  groupId,
                  author: authorRef.current,
                  createdAt: nowIso,
                },
              },
            ],
          },
        ],
      )
      .run();

    onRecordRevision({
      revisionType: 'replace',
      originalText: oldText.trim(),
      suggestedText: cleanNew,
      anchorId: groupId,
      note: 'Thay thế cụm từ trực tiếp',
    });

    setShowReplaceBar(false);
    setReplacementText('');
  };

  // Opens margin/sidebar composer right beside the selected text range while preserving selection
  const handleStartCommentComposer = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (to <= from) {
      handleAddAnchoredCommentLegacy();
      return;
    }
    const quotedText = editor.state.doc.textBetween(from, to, ' ').trim();
    if (surfaceWrapperRef.current) {
      try {
        const start = editor.view.coordsAtPos(from);
        const wrapRect = surfaceWrapperRef.current.getBoundingClientRect();
        setComposerAnchorTop(Math.max(12, Math.round(start.top - wrapRect.top - 92)));
      } catch {
        setComposerAnchorTop(12);
      }
    }
    setComposer({ quotedText, from, to });
    setFloatingPos(null);
    openSidebarTo('comments');
  };

  const handleSubmitComposer = (content: string) => {
    if (!editor || !composer) return;
    const created = onCreateCommentFromSelection(composer.quotedText, content);
    if (created.id) {
      const safeFrom = Math.max(1, Math.min(composer.from, editor.state.doc.content.size));
      const safeTo = Math.max(safeFrom, Math.min(composer.to, editor.state.doc.content.size));
      if (safeTo > safeFrom) {
        editor
          .chain()
          .focus()
          .setTextSelection({ from: safeFrom, to: safeTo })
          .setMark('commentAnchor', {
            commentId: created.id,
            label: created.label || '',
          })
          .setHighlight({ color: '#F0F5BD' })
          .run();
      }
      setActiveCommentId(created.id);
    }
    setComposer(null);
  };

  // Keep existing toolbar "Gắn nhận xét" button working directly too
  const handleAddAnchoredCommentLegacy = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selected = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
    const created = onCreateCommentFromSelection(selected);
    if (to > from && created.id) {
      editor
        .chain()
        .focus()
        .setMark('commentAnchor', {
          commentId: created.id,
          label: created.label || '',
        })
        .setHighlight({ color: '#F0F5BD' })
        .run();
    }
    if (created.id) {
      setActiveCommentId(created.id);
      openSidebarTo('comments');
    }
  };

  const handleClearMarks = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .unsetMark('insertion')
      .unsetMark('deletion')
      .unsetMark('inlineNote')
      .unsetMark('highlight')
      .unsetMark('commentAnchor')
      .run();
  };

  const allRevisions = [
    ...pendingRevisions.map((r, i) => ({
      ...r,
      id: `pending-${i}`,
      sampleId,
      ownerId: '',
      isPending: true,
    })),
    ...revisions.map((r) => ({ ...r, isPending: false })),
  ];

  const openCommentsCount = comments.filter((c) => c.status !== 'resolved').length;

  const sidebarStickyTop = stickyTopOffset + stickyToolbarHeight;

  return (
    <div className="glass-paper rounded-3xl">
      {/* Mode Sub-Tabs (stays above sticky bar to preserve vertical reading space) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#E3E9D6] bg-[#F8F9ED]/90 rounded-t-3xl">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white/75 border border-[#CBD8B4]/75 overflow-x-auto max-w-full">
          {[
            { id: 'editor', label: 'Biên tập & Đánh dấu' },
            { id: 'original', label: 'Bản gốc học viên' },
            { id: 'history', label: `Lịch sử sửa (${allRevisions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#39732D] text-white shadow-xs'
                  : 'text-[#52574C] hover:text-[#39732D] hover:bg-white/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="hidden md:inline-block text-[11px] text-[#73786B]">
          Thanh công cụ tự bám khi cuộn bài dài
        </span>
      </div>

      {activeTab === 'editor' && (
        <>
          {/* Sticky Editor Toolbar (Mode switch + Formatting + Tracked Edit + Suggestions + Sidebar toggle) */}
          <div
            ref={stickyToolbarRef}
            style={{ top: `${stickyTopOffset}px` }}
            className="sticky z-[15] bg-white/95 backdrop-blur-md border-b border-[#CBD8B4]/80 shadow-[0_8px_20px_-14px_rgba(43,89,34,0.3)]"
          >
            {/* Row 1: Mode Switch + Tools + Sidebar Toggle (horizontally scrollable on mobile) */}
            <div className="flex items-center gap-1.5 px-3 sm:px-4 py-2 overflow-x-auto lg:overflow-visible lg:flex-wrap">
              {/* Group 1: Editing / Suggesting Mode Switch */}
              <div
                role="group"
                aria-label="Chế độ biên tập"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[#F8F9ED] border border-[#CBD8B4]/85 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setEditorMode('editing')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    editorMode === 'editing'
                      ? 'bg-[#30342B] text-white shadow-xs'
                      : 'text-[#52574C] hover:text-[#30342B]'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('suggesting')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    editorMode === 'suggesting'
                      ? 'bg-[#39732D] text-white shadow-xs'
                      : 'text-[#39732D] hover:bg-[#E5F2C7]'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Đề xuất</span>
                </button>
              </div>

              <span className="w-px h-5 bg-[#E3E9D6] mx-0.5 shrink-0" aria-hidden="true" />

              {/* Group 2: Formatting */}
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Hoàn tác (Undo)"
                  onClick={() => editor?.chain().focus().undo().run()}
                  disabled={!editor?.can().undo()}
                  className="inline-flex items-center p-1.5 rounded-xl text-[#52574C] border border-[#E3E9D6] hover:border-[#39732D] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Khôi phục (Redo)"
                  onClick={() => editor?.chain().focus().redo().run()}
                  disabled={!editor?.can().redo()}
                  className="inline-flex items-center p-1.5 rounded-xl text-[#52574C] border border-[#E3E9D6] hover:border-[#39732D] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="In đậm (Ctrl+B)"
                  onClick={() => editor?.chain().focus().toggleBold().run()}
                  className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                    editor?.isActive('bold')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                      : 'border-[#E3E9D6] text-[#52574C] hover:border-[#39732D]'
                  }`}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="In nghiêng (Ctrl+I)"
                  onClick={() => editor?.chain().focus().toggleItalic().run()}
                  className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                    editor?.isActive('italic')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                      : 'border-[#E3E9D6] text-[#52574C] hover:border-[#39732D]'
                  }`}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Gạch chân (Ctrl+U)"
                  onClick={() => editor?.chain().focus().toggleUnderline().run()}
                  className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                    editor?.isActive('underline')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                      : 'border-[#E3E9D6] text-[#52574C] hover:border-[#39732D]'
                  }`}
                >
                  <UnderlineIcon className="w-3.5 h-3.5" />
                </button>

                <div
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#D9DF9E] bg-white/95"
                  role="group"
                  aria-label="Chọn màu highlight"
                >
                  <Highlighter className="w-3.5 h-3.5 text-[#5F4D16] mr-0.5 shrink-0" />
                  {HIGHLIGHT_SWATCHES.map((swatch) => {
                    const isSelected = activeHighlightColor === swatch.color;
                    return (
                      <button
                        key={swatch.color}
                        type="button"
                        title={`Highlight: ${swatch.label}`}
                        aria-label={`Highlight ${swatch.label}`}
                        onClick={() => handleApplyHighlight(swatch.color)}
                        style={{ backgroundColor: swatch.color }}
                        className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 cursor-pointer shrink-0 ${
                          isSelected
                            ? 'border-[#39732D] ring-2 ring-[#39732D]/30'
                            : 'border-[#CBD8B4]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <span className="w-px h-5 bg-[#E3E9D6] mx-0.5 shrink-0" aria-hidden="true" />

              {/* Group 3: Editing & Tracked Actions */}
              <div className="inline-flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleInsert}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    editor?.isActive('insertion')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#1E7A32]'
                      : 'bg-white border-[#CBE4CE] text-[#1E7A32] hover:bg-[#F2F9F3]'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleDelete}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    editor?.isActive('deletion')
                      ? 'bg-[#FDECEC] border-[#C22F2F] text-[#C22F2F]'
                      : 'bg-white border-[#F0D0D0] text-[#C22F2F] hover:bg-[#FFF5F5]'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>Xóa</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenReplace}
                  disabled={!selectedSnippet}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11.5px] font-medium border border-[#CBD8B4] text-[#2B5922] bg-[#F8F9ED] hover:bg-[#E5F2C7] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  <Replace className="w-3.5 h-3.5" />
                  <span>Thay thế</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleInlineNote}
                  title="Ghi chú nội dòng"
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11.5px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    editor?.isActive('inlineNote')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                      : 'bg-white border-[#E3E9D6] text-[#316427] hover:border-[#39732D]'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Ghi chú dòng</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddAnchoredCommentLegacy}
                  className="btn-spring inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Gắn nhận xét</span>
                </button>

                <button
                  type="button"
                  title="Danh sách gạch đầu dòng"
                  onClick={() => editor?.chain().focus().toggleBulletList().run()}
                  className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                    editor?.isActive('bulletList')
                      ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                      : 'border-[#E3E9D6] text-[#52574C] hover:border-[#39732D]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  title="Gỡ mọi đánh dấu trên vùng chọn"
                  onClick={handleClearMarks}
                  className="p-1.5 rounded-xl border border-[#E3E9D6] text-[#73786B] hover:border-[#C22F2F] hover:text-[#C22F2F] cursor-pointer transition-colors"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Right-aligned Sidebar Toggle */}
              <div className="ml-auto inline-flex items-center gap-1.5 shrink-0 pl-1">
                <button
                  type="button"
                  onClick={() => setSidebarOpen((v) => !v)}
                  title={sidebarOpen ? 'Thu gọn thanh nhận xét' : 'Mở thanh nhận xét'}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium border border-[#DCE5CD] bg-white text-[#39732D] hover:bg-[#E5F2C7]/60 cursor-pointer whitespace-nowrap"
                >
                  {sidebarOpen ? (
                    <PanelRightClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden xl:inline">
                    {sidebarOpen ? 'Ẩn bên phải' : `Bên phải (${openCommentsCount})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border border-[#DCE5CD] bg-white text-[#39732D] cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{`${openCommentsCount}/${pendingGroups.length}`}</span>
                </button>
              </div>
            </div>

            {/* Row 2 (Inside Sticky Toolbar): Group 4 — Pending Suggestions Counter, Nav & Bulk Actions */}
            {(editorMode === 'suggesting' || pendingGroups.length > 0) && (
              <div className="px-3 sm:px-4 py-1.5 border-t border-[#E3E9D6] bg-[#F2F7E6]/95 flex items-center justify-between gap-2 text-xs overflow-x-auto lg:flex-wrap">
                <div className="flex items-center gap-2 text-[#2B5922] shrink-0">
                  {editorMode === 'suggesting' && (
                    <span className="font-semibold text-[11.5px] whitespace-nowrap">
                      Đang bật Đề xuất
                    </span>
                  )}
                  {pendingGroups.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => openSidebarTo('suggestions')}
                      className="font-mono text-[11px] font-semibold bg-white border border-[#B8DF70] text-[#2B5922] rounded-lg px-2 py-0.5 tabular-nums hover:bg-[#E5F2C7] cursor-pointer whitespace-nowrap"
                    >
                      {`${pendingGroups.length} đề xuất chờ duyệt`}
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#52574C] hidden sm:inline whitespace-nowrap">
                      — Gõ, xóa hoặc dán sẽ tự ghi nhận (gồm cả chữ trong [ ]).
                    </span>
                  )}
                </div>

                {pendingGroups.length > 0 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title="Đề xuất trước"
                      onClick={() => handleStepSuggestion(-1)}
                      className="p-1 rounded-lg bg-white border border-[#CBD8B4] text-[#39732D] hover:border-[#39732D] cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Đề xuất tiếp theo"
                      onClick={() => handleStepSuggestion(1)}
                      className="p-1 rounded-lg bg-white border border-[#CBD8B4] text-[#39732D] hover:border-[#39732D] cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#39732D] text-white hover:bg-[#2B5922] cursor-pointer whitespace-nowrap"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Chấp nhận tất cả</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRejectAll}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-[#E4CECA] text-[#C22F2F] hover:bg-[#FFF5F5] cursor-pointer whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Từ chối tất cả</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Inline Replace Phrase Bar */}
            {showReplaceBar && (
              <div className="px-3 sm:px-4 py-2.5 bg-[#E5F2C7]/75 border-t border-[#CBD8B4] flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="text-xs font-medium text-[#2B5922] shrink-0">
                  {`Thay thế “${selectedSnippet.slice(0, 40)}${selectedSnippet.length > 40 ? '...' : ''}” bằng:`}
                </div>
                <input
                  type="text"
                  value={replacementText}
                  onChange={(e) => setReplacementText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyReplace();
                    } else if (e.key === 'Escape') {
                      setShowReplaceBar(false);
                    }
                  }}
                  autoFocus
                  placeholder="Nhập cụm từ đề xuất mới..."
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-white border border-[#CBD8B4] text-[#30342B] focus:border-[#39732D] focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleApplyReplace}
                    className="btn-forest px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Áp dụng
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReplaceBar(false)}
                    className="btn-glass px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Main Workspace: Essay Surface (natural page flow, zero nested scrollbar) + Sticky Comment Sidebar */}
          <div className="flex flex-col lg:flex-row items-stretch min-h-[460px]">
            <div
              ref={surfaceWrapperRef}
              onClick={handleEditorClick}
              className="relative flex-1 min-w-0 tiptap-editor p-6 sm:p-9 bg-white"
            >
              {/* Floating Selection Toolbar (auto-flips/hides to never overlap Sticky Toolbar) */}
              {floatingPos && selectedSnippet && !composer && (
                <div
                  style={{
                    top: `${floatingPos.top}px`,
                    left: `${floatingPos.left}px`,
                    transform: 'translateX(-50%)',
                  }}
                  onMouseDown={(e) => e.preventDefault()}
                  className="absolute z-[12] inline-flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[#30342B] text-white shadow-lg border border-white/15"
                >
                  <button
                    type="button"
                    onClick={handleStartCommentComposer}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold hover:bg-[#39732D] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Thêm nhận xét</span>
                  </button>
                  <span className="w-px h-4 bg-white/20" aria-hidden="true" />
                  <button
                    type="button"
                    title="Highlight nhanh"
                    onClick={() => handleApplyHighlight(activeHighlightColor)}
                    className="p-1.5 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <Highlighter className="w-3.5 h-3.5 text-[#E5F2C7]" />
                  </button>
                </div>
              )}

              <EditorContent editor={editor} />
            </div>

            {/* Desktop Right-Side Sidebar: Google Docs Margin Rail for Comments, Sticky Compact List for Suggestions */}
            {sidebarOpen && (
              <div
                style={
                  sidebarTab === 'suggestions'
                    ? {
                        top: `${sidebarStickyTop}px`,
                        maxHeight: `calc(100vh - ${sidebarStickyTop}px - 16px)`,
                      }
                    : undefined
                }
                className={
                  sidebarTab === 'suggestions'
                    ? 'hidden lg:flex lg:sticky lg:self-start min-h-[360px] overflow-hidden'
                    : 'hidden lg:flex lg:self-stretch'
                }
              >
                <CommentSidebar
                  comments={comments}
                  suggestions={suggestions}
                  pendingGroups={pendingGroups}
                  invalidAnchorIds={invalidAnchorIds}
                  activeCommentId={activeCommentId}
                  activeSuggestionKey={activeSuggestionKey}
                  activeTab={sidebarTab}
                  onTabChange={setSidebarTab}
                  isOpen={sidebarOpen}
                  onClose={() => setSidebarOpen(false)}
                  composer={composer}
                  composerAnchorTop={composerAnchorTop}
                  anchorTops={anchorTops}
                  layout="margin"
                  onCancelComposer={() => {
                    setComposer(null);
                    setComposerAnchorTop(null);
                  }}
                  onSubmitComposer={handleSubmitComposer}
                  onSelectComment={scrollToComment}
                  onUpdateComment={onUpdateComment}
                  onDeleteComment={onDeleteComment}
                  onToggleResolveComment={onToggleResolveComment}
                  onSelectSuggestion={scrollToSuggestionGroup}
                  onAcceptSuggestion={handleAcceptGroup}
                  onRejectSuggestion={handleRejectGroup}
                  onAcceptAllSuggestions={handleAcceptAll}
                  onRejectAllSuggestions={handleRejectAll}
                  defaultAuthor={defaultAuthor || 'Từ Hoa Miên'}
                />
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[#CBD8B4]/60 note-botanical text-[11.5px] text-[#2B5922] leading-relaxed rounded-b-3xl">
            Mẹo Google Docs: Bật <strong>Đề xuất</strong> để gõ/xóa/thay thế hiển thị chữ xanh–đỏ trực tiếp không tô nền; xóa rồi gõ lại ngay tại chỗ sẽ tự gộp thành <strong>1 đề xuất Thay thế</strong>; bôi đen để hiện thanh nổi <strong>Thêm nhận xét</strong>; dán từ Google Docs giữ nguyên đoạn văn, in đậm, nghiêng và gạch chân.
          </div>
        </>
      )}

      {/* Mobile / Tablet Responsive Drawer for Comments & Suggestions */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-[#30342B]/40 backdrop-blur-[2px]"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-full max-w-[360px] h-full bg-[#FCFCF5] shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <CommentSidebar
              comments={comments}
              suggestions={suggestions}
              pendingGroups={pendingGroups}
              invalidAnchorIds={invalidAnchorIds}
              activeCommentId={activeCommentId}
              activeSuggestionKey={activeSuggestionKey}
              activeTab={sidebarTab}
              onTabChange={setSidebarTab}
              isOpen={true}
              onClose={() => setMobileDrawerOpen(false)}
              composer={composer}
              onCancelComposer={() => setComposer(null)}
              onSubmitComposer={(txt) => {
                handleSubmitComposer(txt);
                setMobileDrawerOpen(false);
              }}
              onSelectComment={(cid) => {
                scrollToComment(cid);
                setMobileDrawerOpen(false);
              }}
              onUpdateComment={onUpdateComment}
              onDeleteComment={onDeleteComment}
              onToggleResolveComment={onToggleResolveComment}
              onSelectSuggestion={(g) => {
                scrollToSuggestionGroup(g);
                setMobileDrawerOpen(false);
              }}
              onAcceptSuggestion={handleAcceptGroup}
              onRejectSuggestion={handleRejectGroup}
              onAcceptAllSuggestions={handleAcceptAll}
              onRejectAllSuggestions={handleRejectAll}
              defaultAuthor={defaultAuthor || 'Từ Hoa Miên'}
            />
          </div>
        </div>
      )}

      {activeTab === 'original' && (
        <div className="p-5 sm:p-6 bg-white rounded-b-3xl">
          <p className="text-xs text-[#73786B] mb-3 leading-relaxed">
            Bản gốc học viên được lưu trữ tách biệt khỏi các chỉnh sửa và đề xuất trong tab Biên tập, giúp bảo toàn dữ liệu nguyên bản khi cần đối chiếu.
          </p>
          <textarea
            value={originalContent}
            onChange={(e) => onOriginalChange(e.target.value)}
            rows={14}
            placeholder="Dán nội dung bài làm gốc chưa chỉnh sửa của học viên..."
            className="w-full p-4 rounded-2xl text-[15px] leading-[1.82] text-[#30342B] bg-[#F8F9ED] border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
          />
        </div>
      )}

      {activeTab === 'history' && (
        <div className="p-5 sm:p-6 bg-white rounded-b-3xl">
          <div className="flex items-center gap-2 text-xs font-medium text-[#73786B] mb-4">
            <History className="w-3.5 h-3.5" />
            <span>Các thay đổi gốc → đề xuất đã được ghi nhận</span>
          </div>
          {allRevisions.length === 0 ? (
            <p className="text-sm text-[#73786B] py-6 text-center">
              Chưa có bản ghi chỉnh sửa nào. Các thao tác Thêm, Xóa, Thay thế, Chấp nhận/Từ chối đề xuất hoặc Highlight sẽ được lưu tại đây khi bạn nhấn Lưu nháp hoặc Xuất bản.
            </p>
          ) : (
            <div className="divide-y divide-[#E3E9D6] border border-[#E3E9D6] rounded-2xl overflow-hidden">
              {allRevisions.map((rev) => (
                <div key={rev.id} className="p-4 text-xs bg-white">
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <span className="font-semibold text-[#39732D]">
                      {REVISION_LABEL[rev.revisionType]}
                    </span>
                    {rev.isPending && (
                      <span className="text-[11px] font-medium text-[#82661A]">
                        Chưa lưu
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline gap-2 text-[13.5px]">
                    {rev.originalText && (
                      <span className="mark-delete">{rev.originalText}</span>
                    )}
                    {rev.originalText && rev.suggestedText && (
                      <span className="text-[#73786B] text-xs">→</span>
                    )}
                    {rev.suggestedText && (
                      <span className="mark-insert">{rev.suggestedText}</span>
                    )}
                  </div>
                  {rev.note && (
                    <p className="mt-1.5 text-[11px] text-[#73786B]">{rev.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
