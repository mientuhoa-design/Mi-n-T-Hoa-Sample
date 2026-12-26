import type { SampleComment, TiptapDoc, TiptapNode } from '../types.ts';

export function slugifyVietnamese(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return (normalized || 'bai-cham-mau').slice(0, 100);
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${rand}`;
}

/**
 * Strips undefined values recursively so Firestore never rejects writes.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Normalizes a Tiptap document to ensure required root keys for Firestore validation.
 */
export function normalizeTiptapDoc(doc: TiptapDoc | null | undefined): TiptapDoc {
  if (!doc || doc.type !== 'doc' || !Array.isArray(doc.content)) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph', content: [] }],
    };
  }
  const safeContent = doc.content.length > 0 ? doc.content : [{ type: 'paragraph', content: [] }];
  return stripUndefined({
    type: 'doc',
    content: safeContent.slice(0, 400),
  });
}

/**
 * Extracts comment anchor appearance order from a structured Tiptap doc.
 */
export function getAnchorOrderFromDoc(doc: TiptapDoc): string[] {
  const order: string[] = [];
  const seen = new Set<string>();

  const walk = (node: TiptapNode) => {
    if (Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        const cid =
          mark.attrs && typeof mark.attrs.commentId === 'string'
            ? mark.attrs.commentId
            : '';
        if (cid && !seen.has(cid)) {
          seen.add(cid);
          order.push(cid);
        }
      }
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
  };

  if (Array.isArray(doc.content)) {
    for (const block of doc.content) {
      walk(block);
    }
  }
  return order;
}

/**
 * Collects all comment IDs currently anchored inside the essay document.
 */
export function getAnchoredCommentIds(doc: TiptapDoc): Set<string> {
  return new Set(getAnchorOrderFromDoc(doc));
}

/**
 * Builds a clean plain-text reading excerpt from originalContent or annotatedDoc.
 */
export function extractCleanEssayText(doc: TiptapDoc): string {
  const parts: string[] = [];

  const readInline = (nodes: TiptapNode[] | undefined): string => {
    if (!Array.isArray(nodes)) return '';
    return nodes
      .map((n) => {
        if (n.type === 'text' && typeof n.text === 'string') {
          const isRemoved = n.marks?.some(
            (m) => m.type === 'deletion' || m.type === 'inlineNote',
          );
          return isRemoved ? '' : n.text;
        }
        if (n.type === 'hardBreak') return '\n';
        return readInline(n.content);
      })
      .join('')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  for (const node of doc.content || []) {
    if (node.type === 'paragraph' || node.type === 'heading') {
      const text = readInline(node.content);
      if (text) parts.push(text);
    } else if (node.type === 'bulletList' || node.type === 'orderedList') {
      for (const item of node.content || []) {
        const text = readInline(item.content);
        if (text) parts.push(`• ${text}`);
      }
    }
  }

  return parts.join('\n\n');
}

/**
 * Sorts comments according to their appearance in the essay document (unanchored go after).
 */
export function sortCommentsByEssayPosition(
  comments: SampleComment[],
  doc: TiptapDoc,
): SampleComment[] {
  const anchorOrder = getAnchorOrderFromDoc(doc);
  const indexMap = new Map<string, number>();
  anchorOrder.forEach((id, idx) => indexMap.set(id, idx));

  const anchored = comments
    .filter((c) => c.commentType !== 'footnote' && indexMap.has(c.id))
    .sort((a, b) => (indexMap.get(a.id) ?? 999) - (indexMap.get(b.id) ?? 999));

  const unanchored = comments
    .filter((c) => c.commentType !== 'footnote' && !indexMap.has(c.id))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const footnotes = comments
    .filter((c) => c.commentType === 'footnote')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return [...anchored, ...unanchored, ...footnotes].map((c, idx) => ({
    ...c,
    sortOrder: idx + 1,
  }));
}

export function formatTimestampLabel(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const day = date.getDate();
  const month = date.getMonth() + 1;
  return `${hh}:${mm} ${day} thg ${month}`;
}
