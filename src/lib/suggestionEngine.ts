import type { Editor } from '@tiptap/core';
import type {
  SampleComment,
  SampleSuggestion,
  SuggestionType,
  TiptapDoc,
  TiptapNode,
} from '../types.ts';
import { getAnchoredCommentIds } from './docUtils.ts';

export const SKIP_SUGGEST_META = 'skipSuggestInterceptor';

export interface GroupedSuggestion {
  key: string; // groupId if paired replacement, else suggestion id
  groupId: string;
  isReplacement: boolean;
  items: SampleSuggestion[];
  author: string;
  createdAt?: unknown;
  originalText: string;
  suggestedText: string;
  primaryId: string;
}

interface MarkSpan {
  id: string;
  suggestionType: SuggestionType;
  text: string;
  groupId: string;
  author: string;
  createdAt: string;
}

/**
 * Generates a deterministic ID for legacy insertion/deletion marks lacking suggestionId
 * so Accept/Reject works cleanly without mutating old samples on load.
 */
function buildLegacyId(type: SuggestionType, blockIdx: number, charOffset: number): string {
  return `legacy-${type === 'insertion' ? 'ins' : 'del'}-${blockIdx}-${charOffset}`;
}

/**
 * Scans the live Tiptap document JSON to extract all currently pending insertion/deletion
 * mark runs and reconciles them with persisted SampleSuggestion history.
 *
 * Because pending state is derived directly from ProseMirror mark attributes,
 * Undo/Redo stays 100% synchronized automatically.
 */
export function reconcileSuggestionsWithDoc(
  doc: TiptapDoc,
  sampleId: string,
  persisted: SampleSuggestion[],
  defaultAuthor: string,
  ownerId: string,
): SampleSuggestion[] {
  const spansById = new Map<string, MarkSpan>();
  const orderedIds: string[] = [];

  let blockIdx = 0;
  let charCursor = 0;

  const walkNode = (node: TiptapNode) => {
    if (node.type === 'text' && typeof node.text === 'string') {
      const marks = Array.isArray(node.marks) ? node.marks : [];
      for (const mark of marks) {
        if (mark.type !== 'insertion' && mark.type !== 'deletion') continue;
        const attrs = mark.attrs || {};
        const explicitId =
          typeof attrs.suggestionId === 'string' && attrs.suggestionId.trim()
            ? attrs.suggestionId.trim()
            : '';
        const id = explicitId || buildLegacyId(mark.type, blockIdx, charCursor);
        const groupId =
          typeof attrs.groupId === 'string' ? attrs.groupId.trim() : '';
        const author =
          typeof attrs.author === 'string' && attrs.author.trim()
            ? attrs.author.trim()
            : defaultAuthor;
        const createdAt =
          typeof attrs.createdAt === 'string' ? attrs.createdAt : '';

        const existingSpan = spansById.get(id);
        if (existingSpan) {
          existingSpan.text += node.text;
          if (!existingSpan.groupId && groupId) existingSpan.groupId = groupId;
          if (!existingSpan.createdAt && createdAt) existingSpan.createdAt = createdAt;
        } else {
          spansById.set(id, {
            id,
            suggestionType: mark.type,
            text: node.text,
            groupId,
            author,
            createdAt,
          });
          orderedIds.push(id);
        }
      }
      charCursor += node.text.length;
      return;
    }

    if (Array.isArray(node.content)) {
      if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem') {
        blockIdx += 1;
        charCursor = 0;
      }
      for (const child of node.content) {
        walkNode(child);
      }
    }
  };

  walkNode(doc);

  const persistedById = new Map<string, SampleSuggestion>();
  for (const item of persisted) {
    persistedById.set(item.id, item);
  }

  const nextPending: SampleSuggestion[] = orderedIds
    .map((id) => {
      const span = spansById.get(id)!;
      const old = persistedById.get(id);
      return {
        id,
        sampleId,
        suggestionType: span.suggestionType,
        originalText: span.suggestionType === 'deletion' ? span.text : '',
        suggestedText: span.suggestionType === 'insertion' ? span.text : '',
        author: span.author || old?.author || defaultAuthor,
        status: 'pending' as const,
        groupId: span.groupId || old?.groupId || '',
        ownerId: old?.ownerId || ownerId,
        createdAt: span.createdAt || old?.createdAt || new Date().toISOString(),
      };
    })
    .filter((s) => (s.originalText + s.suggestedText).length > 0);

  // Preserve historical accepted/rejected suggestion records that are no longer pending in doc
  const pendingIds = new Set(nextPending.map((s) => s.id));
  const resolvedHistory = persisted.filter(
    (item) =>
      !pendingIds.has(item.id) &&
      (item.status === 'accepted' || item.status === 'rejected'),
  );

  return [...nextPending, ...resolvedHistory];
}

/**
 * Groups pending suggestions so linked replacement pairs (same groupId) appear and
 * resolve as one coherent Google Docs-style suggestion card.
 */
export function groupPendingSuggestions(
  suggestions: SampleSuggestion[],
): GroupedSuggestion[] {
  const pending = suggestions.filter((s) => s.status === 'pending');
  const groups = new Map<string, GroupedSuggestion>();
  const orderedKeys: string[] = [];

  for (const item of pending) {
    const key = item.groupId ? `grp:${item.groupId}` : `id:${item.id}`;
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
      if (item.suggestionType === 'deletion') {
        existing.originalText = [existing.originalText, item.originalText]
          .filter(Boolean)
          .join(' ');
      } else {
        existing.suggestedText = [existing.suggestedText, item.suggestedText]
          .filter(Boolean)
          .join(' ');
      }
      const hasIns = existing.items.some((x) => x.suggestionType === 'insertion');
      const hasDel = existing.items.some((x) => x.suggestionType === 'deletion');
      existing.isReplacement = hasIns && hasDel;
    } else {
      groups.set(key, {
        key,
        groupId: item.groupId || '',
        isReplacement: false,
        items: [item],
        author: item.author || 'Từ Hoa Miên',
        createdAt: item.createdAt,
        originalText: item.suggestionType === 'deletion' ? item.originalText : '',
        suggestedText: item.suggestionType === 'insertion' ? item.suggestedText : '',
        primaryId: item.id,
      });
      orderedKeys.push(key);
    }
  }

  return orderedKeys.map((k) => groups.get(k)!);
}

/**
 * Detects anchored comments whose underlying text range was deleted or detached,
 * so the UI flags them for review rather than silently misplacing them.
 */
export function detectInvalidCommentAnchors(
  doc: TiptapDoc,
  comments: SampleComment[],
): Set<string> {
  const presentAnchors = getAnchoredCommentIds(doc);
  const invalid = new Set<string>();
  for (const cmt of comments) {
    if (cmt.commentType === 'anchored' && !presentAnchors.has(cmt.id)) {
      invalid.add(cmt.id);
    }
  }
  return invalid;
}

/**
 * Cleans pasted HTML from Google Docs:
 * - Removes the infamous outer `<b style="font-weight:normal" id="docs-internal-guid-...">` wrapper
 *   so text does not turn bold accidentally.
 * - Preserves paragraphs, line breaks, bold, italic, underline, and list structure.
 */
export function cleanGoogleDocsHtml(html: string): string {
  if (!html) return html;
  let cleaned = html;
  // Unwrap Google Docs normal-weight <b> wrapper tags
  cleaned = cleaned.replace(
    /<b[^>]*font-weight\s*:\s*normal[^>]*>([\s\S]*?)<\/b>/gi,
    '$1',
  );
  // Convert inline font-weight:700 spans to <strong>
  cleaned = cleaned.replace(
    /<span[^>]*font-weight\s*:\s*(?:700|bold)[^>]*>([\s\S]*?)<\/span>/gi,
    '<strong>$1</strong>',
  );
  // Convert inline font-style:italic spans to <em>
  cleaned = cleaned.replace(
    /<span[^>]*font-style\s*:\s*italic[^>]*>([\s\S]*?)<\/span>/gi,
    '<em>$1</em>',
  );
  // Convert inline text-decoration:underline spans to <u>
  cleaned = cleaned.replace(
    /<span[^>]*text-decoration\s*:[^"]*underline[^>]*>([\s\S]*?)<\/span>/gi,
    '<u>$1</u>',
  );
  return cleaned;
}

interface MatchedMarkRange {
  from: number;
  to: number;
  markType: 'insertion' | 'deletion';
  suggestionId: string | null;
  groupId: string | null;
}

function findMatchingRangesInEditor(
  editor: Editor,
  matcher: (range: MatchedMarkRange) => boolean,
): MatchedMarkRange[] {
  const ranges: MatchedMarkRange[] = [];
  const { doc } = editor.state;
  let blockIdx = 0;
  let blockStartChar = 0;

  doc.descendants((node, pos) => {
    if (node.isBlock && (node.type.name === 'paragraph' || node.type.name === 'heading' || node.type.name === 'listItem')) {
      blockIdx += 1;
      blockStartChar = pos + 1;
    }
    if (!node.isText) return true;

    const charOffset = Math.max(0, pos - blockStartChar);
    for (const mark of node.marks) {
      if (mark.type.name !== 'insertion' && mark.type.name !== 'deletion') continue;
      const explicitId =
        typeof mark.attrs?.suggestionId === 'string' && mark.attrs.suggestionId.trim()
          ? mark.attrs.suggestionId.trim()
          : null;
      const fallbackId = buildLegacyId(
        mark.type.name as SuggestionType,
        blockIdx,
        charOffset,
      );
      const groupId =
        typeof mark.attrs?.groupId === 'string' && mark.attrs.groupId.trim()
          ? mark.attrs.groupId.trim()
          : null;
      const entry: MatchedMarkRange = {
        from: pos,
        to: pos + node.nodeSize,
        markType: mark.type.name,
        suggestionId: explicitId || fallbackId,
        groupId,
      };
      if (matcher(entry)) {
        ranges.push(entry);
      }
    }
    return true;
  });

  return ranges;
}

/**
 * Applies Accept or Reject directly to the ProseMirror document inside a single
 * undoable transaction (skipping Suggesting-mode interception).
 */
function resolveRangesInEditor(
  editor: Editor,
  action: 'accept' | 'reject',
  ranges: MatchedMarkRange[],
): number {
  if (ranges.length === 0) return 0;

  const { state, view } = editor;
  const { schema } = state;
  const tr = state.tr;
  tr.setMeta(SKIP_SUGGEST_META, true);

  // Sort descending by position so deletions do not shift earlier ranges
  const sorted = [...ranges].sort((a, b) => b.from - a.from || b.to - a.to);

  for (const r of sorted) {
    if (r.markType === 'insertion') {
      if (action === 'accept') {
        const insType = schema.marks.insertion;
        if (insType) tr.removeMark(r.from, r.to, insType);
      } else {
        tr.delete(r.from, r.to);
      }
    } else if (r.markType === 'deletion') {
      if (action === 'accept') {
        tr.delete(r.from, r.to);
      } else {
        const delType = schema.marks.deletion;
        if (delType) tr.removeMark(r.from, r.to, delType);
      }
    }
  }

  // Tidy accidental double spaces inside touched textblocks
  if (tr.docChanged) {
    view.dispatch(tr);
  }
  return sorted.length;
}

export function acceptSuggestionInEditor(
  editor: Editor,
  suggestionId: string,
  groupId?: string,
): number {
  const ranges = findMatchingRangesInEditor(editor, (r) => {
    if (groupId && r.groupId === groupId) return true;
    return r.suggestionId === suggestionId;
  });
  return resolveRangesInEditor(editor, 'accept', ranges);
}

export function rejectSuggestionInEditor(
  editor: Editor,
  suggestionId: string,
  groupId?: string,
): number {
  const ranges = findMatchingRangesInEditor(editor, (r) => {
    if (groupId && r.groupId === groupId) return true;
    return r.suggestionId === suggestionId;
  });
  return resolveRangesInEditor(editor, 'reject', ranges);
}

export function acceptAllSuggestionsInEditor(editor: Editor): number {
  const ranges = findMatchingRangesInEditor(editor, () => true);
  return resolveRangesInEditor(editor, 'accept', ranges);
}

export function rejectAllSuggestionsInEditor(editor: Editor): number {
  const ranges = findMatchingRangesInEditor(editor, () => true);
  return resolveRangesInEditor(editor, 'reject', ranges);
}
