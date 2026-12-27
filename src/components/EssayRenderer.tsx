import React from 'react';
import type { TiptapDoc, TiptapMark, TiptapNode } from '../types.ts';

interface EssayRendererProps {
  doc: TiptapDoc;
  cleanMode: boolean;
  activeCommentId: string | null;
  onSelectComment: (commentId: string) => void;
}

export const EssayRenderer: React.FC<EssayRendererProps> = ({
  doc,
  cleanMode,
  activeCommentId,
  onSelectComment,
}) => {
  const renderTextWithMarks = (
    text: string,
    marks: TiptapMark[] | undefined,
    key: string,
  ): React.ReactNode => {
    if (!marks || marks.length === 0) {
      return <React.Fragment key={key}>{text}</React.Fragment>;
    }

    // Wrap innermost -> outermost so semantic insert/delete sit inside highlight/anchor
    const sorted = [...marks].sort((a, b) => {
      const priority: Record<string, number> = {
        bold: 1,
        italic: 1,
        underline: 1,
        insertion: 2,
        deletion: 2,
        inlineNote: 2,
        highlight: 3,
        commentAnchor: 4,
      };
      return (priority[a.type] ?? 2) - (priority[b.type] ?? 2);
    });

    let node: React.ReactNode = text;
    let anchorLabel = '';
    let anchorCommentId = '';

    for (let i = 0; i < sorted.length; i += 1) {
      const mark = sorted[i];
      const markKey = `${key}-m${i}`;

      if (mark.type === 'bold') {
        node = <strong key={markKey}>{node}</strong>;
      } else if (mark.type === 'italic') {
        node = <em key={markKey}>{node}</em>;
      } else if (mark.type === 'underline') {
        node = <u key={markKey}>{node}</u>;
      } else if (mark.type === 'insertion') {
        node = (
          <ins key={markKey} className="mark-insert">
            {node}
          </ins>
        );
      } else if (mark.type === 'deletion') {
        node = (
          <del key={markKey} className="mark-delete">
            {node}
          </del>
        );
      } else if (mark.type === 'inlineNote') {
        node = (
          <span key={markKey} className="mark-inline-note">
            {node}
          </span>
        );
      } else if (mark.type === 'highlight') {
        const rawColor =
          typeof mark.attrs?.color === 'string' ? mark.attrs.color.trim().toUpperCase() : '';
        const HIGHLIGHT_WHITELIST: Record<string, string> = {
          '#F0F5BD': '#F0F5BD',
          '#FEF3C7': '#F0F5BD',
          '#EFF4BF': '#F0F5BD',
          '#E5F2C7': '#E5F2C7',
          '#FBE9DE': '#FBE9DE',
          '#E2EEF5': '#E2EEF5',
        };
        const safeColor = !cleanMode ? HIGHLIGHT_WHITELIST[rawColor] : undefined;
        node = (
          <mark
            key={markKey}
            className="mark-highlight"
            style={safeColor ? { backgroundColor: safeColor } : undefined}
          >
            {node}
          </mark>
        );
      } else if (mark.type === 'commentAnchor') {
        const cid =
          typeof mark.attrs?.commentId === 'string' ? mark.attrs.commentId : '';
        const lbl = typeof mark.attrs?.label === 'string' ? mark.attrs.label : '';
        if (cid) {
          const isActive = activeCommentId === cid;
          anchorCommentId = cid;
          if (lbl) anchorLabel = lbl;
          node = (
            <span
              key={markKey}
              data-comment-id={cid}
              role={cleanMode ? undefined : 'button'}
              tabIndex={cleanMode ? undefined : 0}
              onClick={
                cleanMode
                  ? undefined
                  : (e) => {
                      e.stopPropagation();
                      onSelectComment(cid);
                    }
              }
              onKeyDown={
                cleanMode
                  ? undefined
                  : (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        onSelectComment(cid);
                      }
                    }
              }
              className={`mark-comment-anchor ${isActive ? 'mark-active-anchor' : ''}`}
              title={cleanMode ? undefined : 'Nhấn để xem nhận xét liên quan'}
            >
              {node}
            </span>
          );
        }
      }
    }

    if (!cleanMode && anchorLabel && anchorCommentId) {
      return (
        <React.Fragment key={key}>
          {node}
        </React.Fragment>
      );
    }
    return <React.Fragment key={key}>{node}</React.Fragment>;
  };

  // Precompute the last occurrence index for each labeled commentAnchor so [a]/[b]/[c] renders once.
  const lastLabelPos = React.useMemo(() => {
    const map = new Map<string, string>();
    const scanInline = (nodes: TiptapNode[] | undefined, prefix: string) => {
      if (!Array.isArray(nodes)) return;
      nodes.forEach((n, i) => {
        const k = `${prefix}-${i}`;
        if (n.type === 'text' && Array.isArray(n.marks)) {
          const anchor = n.marks.find((m) => m.type === 'commentAnchor');
          const cid = typeof anchor?.attrs?.commentId === 'string' ? anchor.attrs.commentId : '';
          const lbl = typeof anchor?.attrs?.label === 'string' ? anchor.attrs.label : '';
          if (cid && lbl) {
            map.set(cid, k);
          }
        } else if (n.content) {
          scanInline(n.content, k);
        }
      });
    };
    (doc.content || []).forEach((blk, idx) => {
      if (blk.type === 'paragraph' || blk.type === 'heading') {
        scanInline(blk.content, `blk-${idx}`);
      } else if (blk.type === 'bulletList' || blk.type === 'orderedList') {
        (blk.content || []).forEach((item, liIdx) => {
          (item.content || []).forEach((sub, subIdx) => {
            scanInline(sub.content, `blk-${idx * 100 + liIdx * 10 + subIdx}`);
          });
        });
      }
    });
    return map;
  }, [doc]);

  const renderInlineNodes = (nodes: TiptapNode[] | undefined, prefix: string): React.ReactNode => {
    if (!Array.isArray(nodes) || nodes.length === 0) return null;

    const elements: React.ReactNode[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      const k = `${prefix}-${i}`;

      if (n.type === 'text' && typeof n.text === 'string') {
        elements.push(renderTextWithMarks(n.text, n.marks, k));

        if (!cleanMode) {
          const anchorMark = n.marks?.find((m) => m.type === 'commentAnchor');
          const cid = typeof anchorMark?.attrs?.commentId === 'string' ? anchorMark.attrs.commentId : '';
          const lbl = typeof anchorMark?.attrs?.label === 'string' ? anchorMark.attrs.label : '';
          if (cid && lbl && lastLabelPos.get(cid) === k) {
            elements.push(
              <sup
                key={`${k}-sup`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectComment(cid);
                }}
                className={`ml-0.5 mr-0.5 font-mono text-[10px] font-semibold cursor-pointer select-none px-1 py-0.5 rounded-md transition-colors ${
                  activeCommentId === cid
                    ? 'bg-[#39732D] text-white'
                    : 'text-[#39732D] hover:bg-[#E5F2C7]'
                }`}
              >
                {`[${lbl}]`}
              </sup>,
            );
          }
        }
      } else if (n.type === 'hardBreak') {
        elements.push(<br key={k} />);
      } else if (n.content) {
        elements.push(
          <React.Fragment key={k}>
            {renderInlineNodes(n.content, k)}
          </React.Fragment>,
        );
      }
    }
    return elements;
  };

  const renderBlock = (node: TiptapNode, idx: number): React.ReactNode => {
    const key = `blk-${idx}`;
    if (node.type === 'paragraph') {
      // In clean reading mode, hide paragraphs that contain ONLY inline notes
      const hasOnlyInlineNote =
        cleanMode &&
        Array.isArray(node.content) &&
        node.content.length > 0 &&
        node.content.every(
          (c) =>
            c.type === 'text' &&
            (c.marks?.some((m) => m.type === 'inlineNote') || !c.text?.trim()),
        );
      if (hasOnlyInlineNote) return null;

      return (
        <p key={key}>
          {renderInlineNodes(node.content, key)}
        </p>
      );
    }

    if (node.type === 'heading') {
      return (
        <h3 key={key} className="font-sans text-xl font-semibold text-[#30342B] mt-6 mb-3">
          {renderInlineNodes(node.content, key)}
        </h3>
      );
    }

    if (node.type === 'bulletList') {
      // Hide green tutor-note lists in clean reading mode
      const allNote =
        cleanMode &&
        Array.isArray(node.content) &&
        node.content.every((li) =>
          li.content?.every((p) =>
            p.content?.every(
              (c) => c.marks?.some((m) => m.type === 'inlineNote') || !c.text?.trim(),
            ),
          ),
        );
      if (allNote) return null;

      return (
        <ul key={key}>
          {(node.content || []).map((item, liIdx) => (
            <li key={`${key}-li-${liIdx}`}>
              {(item.content || []).map((sub, subIdx) =>
                renderBlock(sub, idx * 100 + liIdx * 10 + subIdx),
              )}
            </li>
          ))}
        </ul>
      );
    }

    if (node.type === 'orderedList') {
      return (
        <ol key={key} className="list-decimal pl-5 mb-4 space-y-1.5">
          {(node.content || []).map((item, liIdx) => (
            <li key={`${key}-oli-${liIdx}`}>
              {(item.content || []).map((sub, subIdx) =>
                renderBlock(sub, idx * 100 + liIdx * 10 + subIdx),
              )}
            </li>
          ))}
        </ol>
      );
    }

    return null;
  };

  return (
    <div className={`essay-prose ${cleanMode ? 'essay-clean' : ''}`}>
      {(doc.content || []).map((block, idx) => renderBlock(block, idx))}
    </div>
  );
};
