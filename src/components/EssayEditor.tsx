import React, { useEffect, useImperativeHandle, useState } from 'react';
import Highlight from '@tiptap/extension-highlight';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Eraser,
  Highlighter,
  History,
  List,
  MessageSquarePlus,
  Minus,
  Plus,
  Redo2,
  Replace,
  StickyNote,
  Undo2,
} from 'lucide-react';
import {
  CommentAnchorMark,
  DeletionMark,
  InlineNoteMark,
  InsertionMark,
} from '../lib/tiptapMarks.ts';
import type { RevisionType, SampleRevision, TiptapDoc } from '../types.ts';

export interface EssayEditorHandle {
  anchorSelectionToComment: (commentId: string, label?: string) => string;
  getSelectedText: () => string;
}

interface EssayEditorProps {
  sampleId: string;
  resetKey?: string | number;
  annotatedDoc: TiptapDoc;
  originalContent: string;
  revisions: SampleRevision[];
  pendingRevisions: Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[];
  onDocChange: (nextDoc: TiptapDoc) => void;
  onOriginalChange: (nextOriginal: string) => void;
  onRecordRevision: (rev: {
    revisionType: RevisionType;
    originalText: string;
    suggestedText: string;
    anchorId: string;
    note: string;
  }) => void;
  onCreateCommentFromSelection: (selectedText: string) => { id: string; label?: string };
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
  revisions,
  pendingRevisions,
  onDocChange,
  onOriginalChange,
  onRecordRevision,
  onCreateCommentFromSelection,
  editorRef,
}) => {
  const [activeTab, setActiveTab] = useState<'editor' | 'original' | 'history'>('editor');
  const [showReplaceBar, setShowReplaceBar] = useState(false);
  const [replacementText, setReplacementText] = useState('');
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>('#F0F5BD');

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
      ],
      content: annotatedDoc,
      immediatelyRender: true,
      onUpdate: ({ editor: ed }) => {
        const json = ed.getJSON() as TiptapDoc;
        onDocChange(json);
      },
      onSelectionUpdate: ({ editor: ed }) => {
        const { from, to } = ed.state.selection;
        if (to > from) {
          const text = ed.state.doc.textBetween(from, to, ' ').trim();
          setSelectedSnippet(text.slice(0, 140));
        } else {
          setSelectedSnippet('');
        }
      },
    },
    [sampleId, resetKey],
  );

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
  }, [editor, sampleId, resetKey]);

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
  }));

  const handleToggleInsert = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selected = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
    editor.chain().focus().toggleMark('insertion').run();
    if (selected) {
      onRecordRevision({
        revisionType: 'insert',
        originalText: '',
        suggestedText: selected,
        anchorId: '',
        note: 'Đánh dấu đề xuất thêm',
      });
    }
  };

  const handleToggleDelete = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selected = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
    editor.chain().focus().toggleMark('deletion').run();
    if (selected) {
      onRecordRevision({
        revisionType: 'delete',
        originalText: selected,
        suggestedText: '',
        anchorId: '',
        note: 'Đánh dấu lược bỏ',
      });
    }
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
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to },
        [
          {
            type: 'text',
            text: cleanNew,
            marks: [{ type: 'insertion' }],
          },
          {
            type: 'text',
            text: ' ',
          },
          {
            type: 'text',
            text: oldText,
            marks: [{ type: 'deletion' }],
          },
        ],
      )
      .run();

    onRecordRevision({
      revisionType: 'replace',
      originalText: oldText.trim(),
      suggestedText: cleanNew,
      anchorId: '',
      note: 'Thay thế cụm từ trực tiếp',
    });

    setShowReplaceBar(false);
    setReplacementText('');
  };

  const handleAddAnchoredComment = () => {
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

  return (
    <div className="glass-paper rounded-3xl overflow-hidden">
      {/* Mode Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#E3E9D6] bg-[#F8F9ED]/90">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white/75 border border-[#CBD8B4]/75">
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

        {activeTab === 'editor' && selectedSnippet && (
          <span className="text-[11px] text-[#73786B] truncate max-w-[260px]">
            {`Đang chọn: “${selectedSnippet}”`}
          </span>
        )}
      </div>

      {activeTab === 'editor' && (
        <>
          {/* Rich-Text Tracked Changes Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5 px-4 sm:px-5 py-3 border-b border-[#E3E9D6] bg-white/95">
            <button
              type="button"
              title="Hoàn tác (Undo)"
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor?.can().undo()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs text-[#52574C] border border-[#E3E9D6] hover:border-[#39732D] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Khôi phục (Redo)"
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor?.can().redo()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs text-[#52574C] border border-[#E3E9D6] hover:border-[#39732D] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-5 bg-[#E3E9D6] mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={handleToggleInsert}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                editor?.isActive('insertion')
                  ? 'bg-[#DCE9B4] border-[#39732D] text-[#2B5922]'
                  : 'bg-[#E5F2C7]/75 border-[#B8DF70] text-[#2F6B24] hover:border-[#39732D]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm</span>
            </button>

            <button
              type="button"
              onClick={handleToggleDelete}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                editor?.isActive('deletion')
                  ? 'bg-[#F5E4E1] border-[#854646] text-[#854646]'
                  : 'bg-[#FAF0EE] border-[#E4CECA] text-[#854646] hover:border-[#854646]'
              }`}
            >
              <Minus className="w-3.5 h-3.5" />
              <span>Xóa</span>
            </button>

            <button
              type="button"
              onClick={handleOpenReplace}
              disabled={!selectedSnippet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#B8DF70] text-[#2B5922] bg-[#F8F9ED] hover:bg-[#E5F2C7] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap transition-colors"
            >
              <Replace className="w-3.5 h-3.5" />
              <span>Thay thế</span>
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
                    className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 cursor-pointer shrink-0 ${
                      isSelected
                        ? 'border-[#39732D] ring-2 ring-[#39732D]/30'
                        : 'border-[#CBD8B4]'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleInlineNote}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                editor?.isActive('inlineNote')
                  ? 'bg-[#E5F2C7] border-[#39732D] text-[#39732D]'
                  : 'bg-white border-[#E3E9D6] text-[#316427] hover:border-[#39732D]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span>Ghi chú dòng</span>
            </button>

            <button
              type="button"
              onClick={handleAddAnchoredComment}
              className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Gắn nhận xét</span>
            </button>

            <span className="w-px h-5 bg-[#E3E9D6] mx-1" aria-hidden="true" />

            <button
              type="button"
              title="Danh sách gạch đầu dòng"
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs border cursor-pointer transition-colors ${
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
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs border border-[#E3E9D6] text-[#73786B] hover:border-[#854646] hover:text-[#854646] cursor-pointer transition-colors"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Inline Replace Phrase Bar */}
          {showReplaceBar && (
            <div className="px-4 sm:px-5 py-3 bg-[#E5F2C7]/60 border-b border-[#DCE9B4] flex flex-col sm:flex-row sm:items-center gap-2.5">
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

          {/* Tiptap Document Surface */}
          <div className="tiptap-editor p-6 sm:p-8 bg-white">
            <EditorContent editor={editor} />
          </div>

          <div className="px-5 py-3.5 border-t border-[#CBD8B4]/60 note-botanical text-[11.5px] text-[#2B5922] leading-relaxed">
            Mẹo biên tập: Bôi đen một cụm từ rồi bấm <strong>Thay thế</strong> để giữ lại chữ cũ gạch ngang và chèn đề xuất Forest Green ngay phía trước; bấm <strong>Gắn nhận xét</strong> để tạo comment neo cố định vào đúng cụm từ đó.
          </div>
        </>
      )}

      {activeTab === 'original' && (
        <div className="p-5 sm:p-6 bg-white">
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
        <div className="p-5 sm:p-6 bg-white">
          <div className="flex items-center gap-2 text-xs font-medium text-[#73786B] mb-4">
            <History className="w-3.5 h-3.5" />
            <span>Các thay đổi gốc → đề xuất đã được ghi nhận</span>
          </div>
          {allRevisions.length === 0 ? (
            <p className="text-sm text-[#73786B] py-6 text-center">
              Chưa có bản ghi chỉnh sửa nào. Các thao tác Thêm, Xóa, Thay thế hoặc Highlight sẽ được lưu tại đây khi bạn nhấn Lưu nháp hoặc Xuất bản.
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
