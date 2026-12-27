import { Extension } from '@tiptap/core';
import { Fragment, Slice, type Mark, type Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { EditorMode } from '../types.ts';
import { generateSafeId } from './docUtils.ts';
import { cleanGoogleDocsHtml, SKIP_SUGGEST_META } from './suggestionEngine.ts';

export interface SuggestingExtensionOptions {
  getMode: () => EditorMode;
  getAuthor: () => string;
}

interface PendingDeleteSession {
  delSuggestionId: string;
  groupId: string;
  anchorPos: number;
  delEndPos: number;
  blockStart: number;
  author: string;
}

const suggestingPluginKey = new PluginKey('mienTuHoaSuggesting');

const NAVIGATION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Enter',
  'Tab',
  'Escape',
]);

function getBlockStart(doc: PMNode, pos: number): number {
  const clamped = Math.max(0, Math.min(pos, doc.content.size));
  const $pos = doc.resolve(clamped);
  return $pos.depth >= 1 ? $pos.start($pos.depth) : 0;
}

function getAdjacentMarkAttrs(
  doc: PMNode,
  pos: number,
  markName: 'insertion' | 'deletion',
): Record<string, unknown> | null {
  const clamped = Math.max(0, Math.min(pos, doc.content.size));
  const $pos = doc.resolve(clamped);
  const nodeBefore = $pos.nodeBefore;
  if (!nodeBefore || !nodeBefore.isText) return null;
  const found = nodeBefore.marks.find((m) => m.type.name === markName);
  return found ? { ...found.attrs } : null;
}

function getMarkAttrsAfter(
  doc: PMNode,
  pos: number,
  markName: 'insertion' | 'deletion',
): Record<string, unknown> | null {
  const clamped = Math.max(0, Math.min(pos, doc.content.size));
  const $pos = doc.resolve(clamped);
  const nodeAfter = $pos.nodeAfter;
  if (!nodeAfter || !nodeAfter.isText) return null;
  const found = nodeAfter.marks.find((m) => m.type.name === markName);
  return found ? { ...found.attrs } : null;
}

function findDeletionSpanBounds(
  doc: PMNode,
  delSuggestionId: string,
): { from: number; to: number } | null {
  let minFrom = Infinity;
  let maxTo = -1;
  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const match = node.marks.some(
      (m) => m.type.name === 'deletion' && m.attrs?.suggestionId === delSuggestionId,
    );
    if (match) {
      minFrom = Math.min(minFrom, pos);
      maxTo = Math.max(maxTo, pos + node.nodeSize);
    }
    return true;
  });
  return maxTo > minFrom ? { from: minFrom, to: maxTo } : null;
}

/**
 * Stamps a shared groupId onto all existing deletion mark ranges matching delSuggestionId
 * so a delete-then-type sequence becomes a single logical Replacement suggestion.
 */
function attachGroupIdToDeletion(
  tr: Transaction,
  delSuggestionId: string,
  groupId: string,
): number | null {
  const delMarkType = tr.doc.type.schema.marks.deletion;
  if (!delMarkType) return null;

  const updates: Array<{ from: number; to: number; attrs: Record<string, unknown> }> = [];
  tr.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const delMark = node.marks.find(
      (m) => m.type.name === 'deletion' && m.attrs?.suggestionId === delSuggestionId,
    );
    if (delMark) {
      updates.push({
        from: pos,
        to: pos + node.nodeSize,
        attrs: { ...delMark.attrs, groupId },
      });
    }
    return true;
  });

  if (updates.length === 0) return null;
  let maxTo = 0;
  for (const u of updates) {
    tr.addMark(u.from, u.to, delMarkType.create(u.attrs));
    if (u.to > maxTo) maxTo = u.to;
  }
  return maxTo;
}

function wrapSliceNodesWithMark(slice: Slice, mark: Mark): Slice {
  const mapFragment = (fragment: Fragment): Fragment => {
    const out: PMNode[] = [];
    fragment.forEach((node) => {
      if (node.isText) {
        const hasDel = node.marks.some((m) => m.type.name === 'deletion');
        if (hasDel) {
          out.push(node);
        } else {
          out.push(node.mark(mark.addToSet(node.marks)));
        }
      } else if (node.content && node.content.size > 0) {
        out.push(node.copy(mapFragment(node.content)));
      } else {
        out.push(node);
      }
    });
    return Fragment.fromArray(out);
  };
  return new Slice(mapFragment(slice.content), slice.openStart, slice.openEnd);
}

/**
 * Applies a deletion suggestion over [from, to]:
 * - Text inside an existing `insertion` mark is genuinely deleted (editing own suggestion).
 * - Text already inside a `deletion` mark is left untouched.
 * - Normal text is wrapped in a `deletion` mark with the supplied suggestionId/groupId.
 */
function applyDeletionToRange(
  view: EditorView,
  from: number,
  to: number,
  author: string,
  suggestionId: string,
  groupId: string,
  moveCursorTo: 'start' | 'end' = 'start',
): { cursorPos: number; markedAnyNormalText: boolean; delEndPos: number } {
  const { state } = view;
  const delMarkType = state.schema.marks.deletion;
  if (!delMarkType || to <= from) {
    return { cursorPos: from, markedAnyNormalText: false, delEndPos: from };
  }

  const createdAt = new Date().toISOString();
  const delMark = delMarkType.create({
    suggestionId,
    groupId: groupId || null,
    author,
    createdAt,
  });

  const tr = state.tr;
  tr.setMeta(SKIP_SUGGEST_META, true);

  const ops: Array<{ from: number; to: number; kind: 'remove' | 'mark' }> = [];
  let markedAnyNormalText = false;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return true;
    const segFrom = Math.max(from, pos);
    const segTo = Math.min(to, pos + node.nodeSize);
    if (segTo <= segFrom) return true;
    const isIns = node.marks.some((m) => m.type.name === 'insertion');
    const isDel = node.marks.some((m) => m.type.name === 'deletion');
    if (isIns) {
      ops.push({ from: segFrom, to: segTo, kind: 'remove' });
    } else if (!isDel) {
      ops.push({ from: segFrom, to: segTo, kind: 'mark' });
      markedAnyNormalText = true;
    }
    return true;
  });

  // Sort descending so removals don't shift earlier offsets
  ops.sort((a, b) => b.from - a.from);
  for (const op of ops) {
    if (op.kind === 'remove') {
      tr.delete(op.from, op.to);
    } else {
      tr.addMark(op.from, op.to, delMark);
    }
  }

  const targetPos = moveCursorTo === 'end' ? tr.mapping.map(to) : tr.mapping.map(from);
  const safePos = Math.max(0, Math.min(targetPos, tr.doc.content.size));
  tr.setSelection(TextSelection.near(tr.doc.resolve(safePos)));

  if (tr.docChanged || tr.selectionSet) {
    view.dispatch(tr);
  }

  const bounds = markedAnyNormalText
    ? findDeletionSpanBounds(view.state.doc, suggestionId)
    : null;
  return {
    cursorPos: safePos,
    markedAnyNormalText,
    delEndPos: bounds ? bounds.to : safePos,
  };
}

export const SuggestingExtension = Extension.create<SuggestingExtensionOptions>({
  name: 'suggestingMode',

  addOptions() {
    return {
      getMode: () => 'editing',
      getAuthor: () => 'Từ Hoa Miên',
    };
  },

  addProseMirrorPlugins() {
    const getMode = this.options.getMode;
    const getAuthor = this.options.getAuthor;

    // Tracks a logical delete-then-type replacement in progress so unrelated edits
    // at different positions or after navigation are NEVER mistakenly merged.
    let pendingDeleteSession: PendingDeleteSession | null = null;
    let lastKnownMode: EditorMode = getMode();

    const clearSessionIfModeChanged = () => {
      const cur = getMode();
      if (cur !== lastKnownMode) {
        pendingDeleteSession = null;
        lastKnownMode = cur;
      }
      return cur;
    };

    const matchesDeleteSession = (
      view: EditorView,
      cursorPos: number,
      author: string,
    ): PendingDeleteSession | null => {
      if (!pendingDeleteSession) return null;
      if (pendingDeleteSession.author !== author) return null;
      const curBlockStart = getBlockStart(view.state.doc, cursorPos);
      if (curBlockStart !== pendingDeleteSession.blockStart) return null;

      // Verify the deletion mark still exists in the document (wasn't undone or accepted/rejected)
      const bounds = findDeletionSpanBounds(
        view.state.doc,
        pendingDeleteSession.delSuggestionId,
      );
      if (!bounds) {
        pendingDeleteSession = null;
        return null;
      }
      // Cursor must sit directly at the deletion anchor (either start or end of the deleted span)
      if (cursorPos === pendingDeleteSession.anchorPos || cursorPos === bounds.from || cursorPos === bounds.to) {
        return { ...pendingDeleteSession, delEndPos: bounds.to };
      }
      return null;
    };

    return [
      new Plugin({
        key: suggestingPluginKey,
        state: {
          init: () => null,
          apply(tr, value) {
            // If an external action (accept/reject/undo) cleared marks or mode changed, drop session
            if (tr.docChanged && !tr.getMeta(SKIP_SUGGEST_META)) {
              pendingDeleteSession = null;
            }
            if (tr.selectionSet && pendingDeleteSession && !tr.getMeta(SKIP_SUGGEST_META)) {
              const sel = tr.selection;
              if (
                sel.from !== sel.to ||
                sel.from !== pendingDeleteSession.anchorPos
              ) {
                pendingDeleteSession = null;
              }
            }
            return value;
          },
        },
        props: {
          transformPastedHTML(html) {
            return cleanGoogleDocsHtml(html);
          },

          handleTextInput(view, from, to, text) {
            if (clearSessionIfModeChanged() !== 'suggesting' || view.composing) return false;
            const { state } = view;
            const insMarkType = state.schema.marks.insertion;
            const delMarkType = state.schema.marks.deletion;
            if (!insMarkType || !delMarkType) return false;

            const author = getAuthor() || 'Từ Hoa Miên';
            const nowIso = new Date().toISOString();

            // Case 1: Empty cursor
            if (from === to) {
              // 1a. Check if directly extending an existing insertion (e.g. typing a word or [bracket note])
              const adjIns = getAdjacentMarkAttrs(state.doc, from, 'insertion');
              if (
                adjIns &&
                typeof adjIns.suggestionId === 'string' &&
                adjIns.suggestionId &&
                (!adjIns.author || adjIns.author === author)
              ) {
                pendingDeleteSession = null;
                const insMark = insMarkType.create({
                  suggestionId: adjIns.suggestionId,
                  groupId: adjIns.groupId || null,
                  author: adjIns.author || author,
                  createdAt: adjIns.createdAt || nowIso,
                });
                const tr = state.tr;
                tr.setMeta(SKIP_SUGGEST_META, true);
                const textNode = state.schema.text(text, [insMark]);
                tr.insert(from, textNode);
                tr.setSelection(TextSelection.create(tr.doc, from + textNode.nodeSize));
                view.dispatch(tr);
                return true;
              }

              // 1b. Check if immediately typing after deleting text in the same logical replacement session
              const activeSession = matchesDeleteSession(view, from, author);
              if (activeSession) {
                const groupId = activeSession.groupId || generateSafeId('grp');
                const insId = generateSafeId('sug-ins');
                const tr = state.tr;
                tr.setMeta(SKIP_SUGGEST_META, true);

                const delEnd = attachGroupIdToDeletion(
                  tr,
                  activeSession.delSuggestionId,
                  groupId,
                );
                const insertAt = Math.max(
                  0,
                  Math.min(delEnd ?? activeSession.delEndPos, tr.doc.content.size),
                );
                const insMark = insMarkType.create({
                  suggestionId: insId,
                  groupId,
                  author,
                  createdAt: nowIso,
                });
                const textNode = state.schema.text(text, [insMark]);
                tr.insert(insertAt, textNode);
                tr.setSelection(TextSelection.create(tr.doc, insertAt + textNode.nodeSize));
                pendingDeleteSession = null;
                view.dispatch(tr);
                return true;
              }

              // 1c. Standalone insertion (including any text in [...], never auto-converted to comments)
              pendingDeleteSession = null;
              const insMark = insMarkType.create({
                suggestionId: generateSafeId('sug-ins'),
                groupId: null,
                author,
                createdAt: nowIso,
              });
              const tr = state.tr;
              tr.setMeta(SKIP_SUGGEST_META, true);
              const textNode = state.schema.text(text, [insMark]);
              tr.insert(from, textNode);
              tr.setSelection(TextSelection.create(tr.doc, from + textNode.nodeSize));
              view.dispatch(tr);
              return true;
            }

            // Case 2: Non-empty selection — linked Replacement (deletion + insertion share groupId)
            pendingDeleteSession = null;
            const groupId = generateSafeId('grp');
            const delId = generateSafeId('sug-del');
            const insId = generateSafeId('sug-ins');

            const tr = state.tr;
            tr.setMeta(SKIP_SUGGEST_META, true);

            const delMark = delMarkType.create({
              suggestionId: delId,
              groupId,
              author,
              createdAt: nowIso,
            });
            const insMark = insMarkType.create({
              suggestionId: insId,
              groupId,
              author,
              createdAt: nowIso,
            });

            const ops: Array<{ from: number; to: number; kind: 'remove' | 'mark' }> = [];
            state.doc.nodesBetween(from, to, (node, pos) => {
              if (!node.isText) return true;
              const segFrom = Math.max(from, pos);
              const segTo = Math.min(to, pos + node.nodeSize);
              if (segTo <= segFrom) return true;
              const isIns = node.marks.some((m) => m.type.name === 'insertion');
              const isDel = node.marks.some((m) => m.type.name === 'deletion');
              if (isIns) {
                ops.push({ from: segFrom, to: segTo, kind: 'remove' });
              } else if (!isDel) {
                ops.push({ from: segFrom, to: segTo, kind: 'mark' });
              }
              return true;
            });

            ops.sort((a, b) => b.from - a.from);
            for (const op of ops) {
              if (op.kind === 'remove') {
                tr.delete(op.from, op.to);
              } else {
                tr.addMark(op.from, op.to, delMark);
              }
            }

            // Place new text immediately AFTER the red struck-through old text
            const insertAt = Math.max(0, Math.min(tr.mapping.map(to), tr.doc.content.size));
            const insertedNode = state.schema.text(text, [insMark]);
            tr.insert(insertAt, insertedNode);
            tr.setSelection(TextSelection.create(tr.doc, insertAt + insertedNode.nodeSize));
            view.dispatch(tr);
            return true;
          },

          handleKeyDown(view, event) {
            if (NAVIGATION_KEYS.has(event.key)) {
              pendingDeleteSession = null;
              return false;
            }
            if (clearSessionIfModeChanged() !== 'suggesting') return false;
            if (event.isComposing || view.composing) return false;
            if (event.ctrlKey || event.metaKey || event.altKey) {
              if (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y') {
                pendingDeleteSession = null;
              }
              return false;
            }

            const isBackspace = event.key === 'Backspace';
            const isDelete = event.key === 'Delete';
            if (!isBackspace && !isDelete) return false;

            const { state } = view;
            const { from, to } = state.selection;
            const author = getAuthor() || 'Từ Hoa Miên';

            // Non-empty selection: mark original text deleted and start a pending delete session
            // so typing immediately afterwards turns this into ONE unified Replacement suggestion!
            if (to > from) {
              event.preventDefault();
              const delId = generateSafeId('sug-del');
              const result = applyDeletionToRange(
                view,
                from,
                to,
                author,
                delId,
                '',
                isBackspace ? 'start' : 'end',
              );
              if (result.markedAnyNormalText) {
                pendingDeleteSession = {
                  delSuggestionId: delId,
                  groupId: '',
                  anchorPos: result.cursorPos,
                  delEndPos: result.delEndPos,
                  blockStart: getBlockStart(view.state.doc, result.cursorPos),
                  author,
                };
              } else {
                pendingDeleteSession = null;
              }
              return true;
            }

            // Empty cursor + Backspace
            if (isBackspace) {
              if (from <= 1) return false;
              const prevPos = from - 1;
              const $from = state.doc.resolve(from);
              if ($from.parentOffset === 0) {
                pendingDeleteSession = null;
                event.preventDefault();
                return true;
              }
              const nodeBefore = $from.nodeBefore;
              if (!nodeBefore || !nodeBefore.isText) return false;

              const isIns = nodeBefore.marks.some((m) => m.type.name === 'insertion');
              if (isIns) {
                const tr = state.tr;
                tr.setMeta(SKIP_SUGGEST_META, true);
                tr.delete(prevPos, from);
                view.dispatch(tr);
                event.preventDefault();
                return true;
              }

              const isDel = nodeBefore.marks.some((m) => m.type.name === 'deletion');
              if (isDel) {
                const delAttrs = getAdjacentMarkAttrs(state.doc, from, 'deletion');
                const tr = state.tr.setSelection(TextSelection.create(state.doc, prevPos));
                tr.setMeta(SKIP_SUGGEST_META, true);
                view.dispatch(tr);
                if (delAttrs && typeof delAttrs.suggestionId === 'string' && delAttrs.suggestionId) {
                  const bounds = findDeletionSpanBounds(view.state.doc, delAttrs.suggestionId);
                  pendingDeleteSession = {
                    delSuggestionId: delAttrs.suggestionId,
                    groupId: typeof delAttrs.groupId === 'string' ? delAttrs.groupId : '',
                    anchorPos: prevPos,
                    delEndPos: bounds ? bounds.to : prevPos,
                    blockStart: getBlockStart(view.state.doc, prevPos),
                    author,
                  };
                }
                event.preventDefault();
                return true;
              }

              // Merge with adjacent deletion mark to the right if present
              const rightDel = getMarkAttrsAfter(state.doc, from, 'deletion');
              const delId =
                rightDel && typeof rightDel.suggestionId === 'string' && rightDel.suggestionId
                  ? rightDel.suggestionId
                  : generateSafeId('sug-del');
              const groupId =
                rightDel && typeof rightDel.groupId === 'string' ? rightDel.groupId : '';

              event.preventDefault();
              const result = applyDeletionToRange(view, prevPos, from, author, delId, groupId, 'start');
              pendingDeleteSession = {
                delSuggestionId: delId,
                groupId,
                anchorPos: result.cursorPos,
                delEndPos: result.delEndPos,
                blockStart: getBlockStart(view.state.doc, result.cursorPos),
                author,
              };
              return true;
            }

            // Empty cursor + Delete
            if (isDelete) {
              if (from >= state.doc.content.size - 1) return false;
              const $from = state.doc.resolve(from);
              const nodeAfter = $from.nodeAfter;
              if (!nodeAfter || !nodeAfter.isText) {
                pendingDeleteSession = null;
                event.preventDefault();
                return true;
              }
              const nextPos = from + 1;
              const isIns = nodeAfter.marks.some((m) => m.type.name === 'insertion');
              if (isIns) {
                const tr = state.tr;
                tr.setMeta(SKIP_SUGGEST_META, true);
                tr.delete(from, nextPos);
                view.dispatch(tr);
                event.preventDefault();
                return true;
              }

              const isDel = nodeAfter.marks.some((m) => m.type.name === 'deletion');
              if (isDel) {
                const delAttrs = getMarkAttrsAfter(state.doc, from, 'deletion');
                const tr = state.tr.setSelection(TextSelection.create(state.doc, nextPos));
                tr.setMeta(SKIP_SUGGEST_META, true);
                view.dispatch(tr);
                if (delAttrs && typeof delAttrs.suggestionId === 'string' && delAttrs.suggestionId) {
                  const bounds = findDeletionSpanBounds(view.state.doc, delAttrs.suggestionId);
                  pendingDeleteSession = {
                    delSuggestionId: delAttrs.suggestionId,
                    groupId: typeof delAttrs.groupId === 'string' ? delAttrs.groupId : '',
                    anchorPos: nextPos,
                    delEndPos: bounds ? bounds.to : nextPos,
                    blockStart: getBlockStart(view.state.doc, nextPos),
                    author,
                  };
                }
                event.preventDefault();
                return true;
              }

              const leftDel = getAdjacentMarkAttrs(state.doc, from, 'deletion');
              const delId =
                leftDel && typeof leftDel.suggestionId === 'string' && leftDel.suggestionId
                  ? leftDel.suggestionId
                  : generateSafeId('sug-del');
              const groupId =
                leftDel && typeof leftDel.groupId === 'string' ? leftDel.groupId : '';

              event.preventDefault();
              const result = applyDeletionToRange(view, from, nextPos, author, delId, groupId, 'end');
              pendingDeleteSession = {
                delSuggestionId: delId,
                groupId,
                anchorPos: result.cursorPos,
                delEndPos: result.delEndPos,
                blockStart: getBlockStart(view.state.doc, result.cursorPos),
                author,
              };
              return true;
            }

            return false;
          },

          handleClick() {
            // Clicking anywhere breaks the active delete-then-type replacement session
            pendingDeleteSession = null;
            return false;
          },

          handlePaste(view, _event, slice) {
            if (clearSessionIfModeChanged() !== 'suggesting') return false;
            const { state } = view;
            // Initial essay paste into an empty doc should NOT become suggestions
            if (state.doc.textContent.trim().length === 0) {
              pendingDeleteSession = null;
              return false;
            }

            const insMarkType = state.schema.marks.insertion;
            const delMarkType = state.schema.marks.deletion;
            if (!insMarkType || !delMarkType) return false;

            const author = getAuthor() || 'Từ Hoa Miên';
            const nowIso = new Date().toISOString();
            const { from, to } = state.selection;
            const hasSelection = to > from;
            const activeSession = !hasSelection
              ? matchesDeleteSession(view, from, author)
              : null;

            const groupId = hasSelection
              ? generateSafeId('grp')
              : activeSession
                ? activeSession.groupId || generateSafeId('grp')
                : '';
            const insId = generateSafeId('sug-ins');
            const delId = hasSelection ? generateSafeId('sug-del') : '';

            const tr = state.tr;
            tr.setMeta(SKIP_SUGGEST_META, true);

            let insertAt = to;

            if (hasSelection) {
              const delMark = delMarkType.create({
                suggestionId: delId,
                groupId,
                author,
                createdAt: nowIso,
              });
              const ops: Array<{ from: number; to: number; kind: 'remove' | 'mark' }> = [];
              state.doc.nodesBetween(from, to, (node, pos) => {
                if (!node.isText) return true;
                const segFrom = Math.max(from, pos);
                const segTo = Math.min(to, pos + node.nodeSize);
                if (segTo <= segFrom) return true;
                const isIns = node.marks.some((m) => m.type.name === 'insertion');
                const isDel = node.marks.some((m) => m.type.name === 'deletion');
                if (isIns) ops.push({ from: segFrom, to: segTo, kind: 'remove' });
                else if (!isDel) ops.push({ from: segFrom, to: segTo, kind: 'mark' });
                return true;
              });
              ops.sort((a, b) => b.from - a.from);
              for (const op of ops) {
                if (op.kind === 'remove') tr.delete(op.from, op.to);
                else tr.addMark(op.from, op.to, delMark);
              }
              insertAt = tr.mapping.map(to);
            } else if (activeSession) {
              const delEnd = attachGroupIdToDeletion(
                tr,
                activeSession.delSuggestionId,
                groupId,
              );
              insertAt = delEnd ?? activeSession.delEndPos;
            }

            pendingDeleteSession = null;

            const insMark = insMarkType.create({
              suggestionId: insId,
              groupId: groupId || null,
              author,
              createdAt: nowIso,
            });
            const wrappedSlice = wrapSliceNodesWithMark(slice, insMark);
            const safeInsertAt = Math.max(0, Math.min(insertAt, tr.doc.content.size));
            tr.replace(safeInsertAt, safeInsertAt, wrappedSlice);
            view.dispatch(tr);
            return true;
          },

          handleDOMEvents: {
            compositionend(view, event) {
              // Handle Vietnamese IME (Telex/VNI) committed text in Suggesting mode,
              // including text inside [...] square brackets and delete-then-type replacements.
              if (clearSessionIfModeChanged() !== 'suggesting') return false;
              const data = (event as CompositionEvent).data || '';
              if (!data) return false;
              const { state } = view;
              const insMarkType = state.schema.marks.insertion;
              if (!insMarkType) return false;
              const { to } = state.selection;
              const start = Math.max(1, to - data.length);
              if (start >= to) return false;

              const author = getAuthor() || 'Từ Hoa Miên';
              const nowIso = new Date().toISOString();

              // Collect every text sub-range inside [start, to] that is not yet marked as insertion/deletion
              const unmarkedRanges: Array<{ from: number; to: number }> = [];
              state.doc.nodesBetween(start, to, (node, pos) => {
                if (!node.isText) return true;
                const segFrom = Math.max(start, pos);
                const segTo = Math.min(to, pos + node.nodeSize);
                if (segTo <= segFrom) return true;
                const hasSug = node.marks.some(
                  (m) => m.type.name === 'insertion' || m.type.name === 'deletion',
                );
                if (!hasSug) {
                  unmarkedRanges.push({ from: segFrom, to: segTo });
                }
                return true;
              });

              if (unmarkedRanges.length === 0) return false;

              const activeSession =
                matchesDeleteSession(view, start, author) ||
                matchesDeleteSession(view, to, author);
              const adjIns = getAdjacentMarkAttrs(state.doc, start, 'insertion');

              const tr = state.tr;
              tr.setMeta(SKIP_SUGGEST_META, true);

              if (activeSession) {
                // Link Vietnamese IME committed word with the preceding deleted text!
                const groupId = activeSession.groupId || generateSafeId('grp');
                const insId = generateSafeId('sug-ins');
                const delEnd = attachGroupIdToDeletion(
                  tr,
                  activeSession.delSuggestionId,
                  groupId,
                );
                const insMark = insMarkType.create({
                  suggestionId: insId,
                  groupId,
                  author,
                  createdAt: nowIso,
                });

                // If IME committed directly BEFORE the red deleted text, move it AFTER cleanly
                if (delEnd !== null && to <= delEnd && start < delEnd) {
                  const committedText = state.doc.textBetween(start, to);
                  tr.delete(start, to);
                  const mappedInsertAt = Math.max(
                    0,
                    Math.min(tr.mapping.map(delEnd), tr.doc.content.size),
                  );
                  const textNode = state.schema.text(committedText, [insMark]);
                  tr.insert(mappedInsertAt, textNode);
                  tr.setSelection(
                    TextSelection.create(tr.doc, mappedInsertAt + textNode.nodeSize),
                  );
                } else {
                  for (const r of unmarkedRanges) {
                    tr.addMark(r.from, r.to, insMark);
                  }
                }
                pendingDeleteSession = null;
                view.dispatch(tr);
                return false;
              }

              const canExtend =
                adjIns &&
                typeof adjIns.suggestionId === 'string' &&
                adjIns.suggestionId &&
                (!adjIns.author || adjIns.author === author);

              const insMark = insMarkType.create({
                suggestionId: canExtend ? adjIns.suggestionId : generateSafeId('sug-ins'),
                groupId: canExtend ? adjIns.groupId || null : null,
                author: canExtend ? adjIns.author || author : author,
                createdAt: canExtend ? adjIns.createdAt || nowIso : nowIso,
              });

              for (const r of unmarkedRanges) {
                tr.addMark(r.from, r.to, insMark);
              }
              view.dispatch(tr);
              return false;
            },
          },
        },
      }),
    ];
  },
});
