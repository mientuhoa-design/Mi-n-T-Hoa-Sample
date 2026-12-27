import { Extension, type Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export type ActiveNavTarget =
  | { kind: 'comment'; id: string }
  | { kind: 'suggestion'; suggestionId: string; groupId?: string }
  | null;

const navHighlightKey = new PluginKey<ActiveNavTarget>('mienTuHoaNavHighlight');

/**
 * Computes the live ProseMirror [from, to] range for the currently selected comment anchor
 * or suggestion (merging linked deletion + insertion nodes sharing a groupId).
 */
function findTargetRange(
  doc: PMNode,
  target: ActiveNavTarget,
): { from: number; to: number } | null {
  if (!target) return null;

  let minFrom = Infinity;
  let maxTo = -1;

  doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const nodeTo = pos + node.nodeSize;

    for (const mark of node.marks) {
      if (target.kind === 'comment') {
        if (
          (mark.type.name === 'commentAnchor' || mark.type.name === 'highlight') &&
          mark.attrs?.commentId === target.id
        ) {
          minFrom = Math.min(minFrom, pos);
          maxTo = Math.max(maxTo, nodeTo);
        }
      } else {
        if (mark.type.name === 'insertion' || mark.type.name === 'deletion') {
          const matchesGroup = Boolean(target.groupId && mark.attrs?.groupId === target.groupId);
          const matchesId = mark.attrs?.suggestionId === target.suggestionId;
          if (matchesGroup || matchesId) {
            minFrom = Math.min(minFrom, pos);
            maxTo = Math.max(maxTo, nodeTo);
          }
        }
      }
    }
    return true;
  });

  if (maxTo > minFrom) {
    return { from: minFrom, to: maxTo };
  }
  return null;
}

function buildDecorationSet(doc: PMNode, target: ActiveNavTarget): DecorationSet {
  const range = findTargetRange(doc, target);
  if (!range) return DecorationSet.empty;
  return DecorationSet.create(doc, [
    Decoration.inline(range.from, range.to, {
      class: 'mark-nav-outline',
      'data-nav-active': 'true',
    }),
  ]);
}

/**
 * Lightweight ProseMirror Decoration plugin that renders a thin Google Docs-style
 * green outline around the currently navigated comment anchor or suggestion range
 * WITHOUT mutating saved HTML, document marks, or Firestore data.
 */
export const NavHighlightExtension = Extension.create({
  name: 'navHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<ActiveNavTarget>({
        key: navHighlightKey,
        state: {
          init: () => null,
          apply(tr, prev) {
            const meta = tr.getMeta(navHighlightKey) as ActiveNavTarget | undefined;
            if (meta !== undefined) {
              return meta;
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            const target = navHighlightKey.getState(state);
            return buildDecorationSet(state.doc, target ?? null);
          },
        },
      }),
    ];
  },
});

export function setActiveNavHighlight(editor: Editor | null, target: ActiveNavTarget): void {
  if (!editor || editor.isDestroyed) return;
  const tr = editor.state.tr.setMeta(navHighlightKey, target);
  tr.setMeta('addToHistory', false);
  editor.view.dispatch(tr);
}
