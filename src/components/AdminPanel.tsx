import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  ImagePlus,
  Loader2,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  formatTimestampLabel,
  generateSafeId,
  normalizeTiptapDoc,
  slugifyVietnamese,
  sortCommentsByEssayPosition,
} from '../lib/docUtils.ts';
import {
  extractFirebaseErrorCode,
  FirestoreOperationError,
  logOut,
  signInWithGoogle,
} from '../lib/firebase.ts';
import {
  findDuplicateSamples,
  parsePdfFile,
  type DuplicateSampleMatch,
  type ParsedPdfDraft,
} from '../lib/pdfImporter.ts';
import {
  buildPortalCategories,
  createSampleVersionSnapshot,
  deleteCategory,
  deleteSampleCascade,
  discardSampleDraft,
  fetchAllSamplesAdmin,
  fetchCategories,
  fetchDraftSampleIdsAdmin,
  fetchSampleDraft,
  fetchSampleVersions,
  fetchSampleWithComments,
  reorderSamples,
  saveCategory,
  saveImportedPdfSampleToFirestore,
  saveSampleBundle,
  saveSampleDraftIsolated,
  toggleSampleFeatured,
  updateSampleStatus,
} from '../lib/sampleRepository.ts';
import { useSeoMeta } from '../lib/seo.ts';
import {
  CATEGORY_PRESETS,
  DOMAIN_LABELS,
  OFFICIAL_BRAND_NAME,
  domainToDiscipline,
  formatVietnamDate,
  getSamplePath,
  resolveCategoryLabel,
  resolveSampleDomain,
  shouldShowScores,
  type CommentType,
  type SampleCategory,
  type SampleComment,
  type SampleDocument,
  type SampleDomain,
  type SampleRevision,
  type SampleStatus,
  type SampleSuggestion,
  type SampleVersion,
  type ScoreItem,
  type TaskType,
} from '../types.ts';
import { EssayEditor, type EssayEditorHandle } from './EssayEditor.tsx';
import { PdfImportModal } from './PdfImportModal.tsx';
import { SampleDetail } from './SampleDetail.tsx';
import { VersionHistoryModal } from './VersionHistoryModal.tsx';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  onExitToPublic: () => void;
  onPublicDataChanged: () => void;
}

const STATUS_META: Record<SampleStatus, { label: string; colorClass: string }> = {
  published: { label: 'Đã xuất bản', colorClass: 'text-[#39732D]' },
  draft: { label: 'Bản nháp', colorClass: 'text-[#82661A]' },
  hidden: { label: 'Đang ẩn', colorClass: 'text-[#73786B]' },
};

async function compressCoverImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const MAX_WIDTH = 1280;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 580000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.62);
          resolve(smaller);
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function createBlankSample(ownerId: string, nextOrder: number, defaultDomain: SampleDomain = 'ielts'): SampleDocument {
  const defaultCategory = defaultDomain === 'ngu-van' ? 'Nghị luận xã hội' : 'Writing Task 2';
  return {
    id: generateSafeId('sample'),
    title: 'Bài viết mẫu mới',
    slug: slugifyVietnamese(`bai-viet-mau-${Date.now()}`),
    domain: defaultDomain,
    discipline: domainToDiscipline(defaultDomain),
    categoryLabel: defaultCategory,
    taskType: defaultDomain === 'ielts' ? 'Task 2' : 'Other',
    shortDescription: '',
    subtitle: 'Điểm số, đề xuất chỉnh sửa và nhận xét chi tiết',
    promptLabel: 'Đề bài',
    prompt: '',
    overallSummary: '',
    showScores: true,
    overallScore: defaultDomain === 'ielts' ? '7.0' : '',
    status: 'draft',
    displayOrder: nextOrder,
    isFeatured: false,
    featuredOnHome: false,
    featuredInPortal: false,
    featuredSecondaryOrder: undefined,
    topicTags: [],
    coverImage: '',
    previousSlugs: [],
    showCommentAuthor: true,
    showCommentTimestamp: true,
    hasReviewGaps: false,
    reviewGapNote: '',
    essaySectionTitle: 'Nội dung bài viết',
    commentsSectionTitle: 'Nhận xét & đề xuất',
    footnotesBoxTitle: 'Ghi chú chi tiết',
    footerNote: `${OFFICIAL_BRAND_NAME} — Writing Showcase`,
    scores:
      defaultDomain === 'ngu-van'
        ? buildNguVanTemplate()
        : [
            { id: generateSafeId('score'), criterion: 'Total Score', bandScore: '7.0', feedback: '', displayOrder: 1 },
            { id: generateSafeId('score'), criterion: 'TR', bandScore: '7', feedback: '', displayOrder: 2 },
            { id: generateSafeId('score'), criterion: 'CC', bandScore: '7', feedback: '', displayOrder: 3 },
            { id: generateSafeId('score'), criterion: 'LR', bandScore: '7', feedback: '', displayOrder: 4 },
            { id: generateSafeId('score'), criterion: 'GRA', bandScore: '7', feedback: '', displayOrder: 5 },
          ],
    originalContent: '',
    annotatedDoc: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Nhập nội dung bài làm của học viên tại đây...' }],
        },
      ],
    },
    ownerId,
  };
}

function buildIeltsTemplate(): ScoreItem[] {
  return [
    { id: generateSafeId('score'), criterion: 'Total Score', bandScore: '', feedback: '', displayOrder: 1 },
    { id: generateSafeId('score'), criterion: 'TR', bandScore: '', feedback: '', displayOrder: 2 },
    { id: generateSafeId('score'), criterion: 'CC', bandScore: '', feedback: '', displayOrder: 3 },
    { id: generateSafeId('score'), criterion: 'LR', bandScore: '', feedback: '', displayOrder: 4 },
    { id: generateSafeId('score'), criterion: 'GRA', bandScore: '', feedback: '', displayOrder: 5 },
  ];
}

function buildNguVanTemplate(): ScoreItem[] {
  return [
    { id: generateSafeId('score'), criterion: 'Nội dung & Luận điểm', bandScore: '', feedback: '', displayOrder: 1 },
    { id: generateSafeId('score'), criterion: 'Bố cục & Lập luận', bandScore: '', feedback: '', displayOrder: 2 },
    { id: generateSafeId('score'), criterion: 'Diễn đạt & Ngôn từ', bandScore: '', feedback: '', displayOrder: 3 },
    { id: generateSafeId('score'), criterion: 'Chính tả & Sáng tạo', bandScore: '', feedback: '', displayOrder: 4 },
  ];
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  authReady,
  isAdmin,
  onExitToPublic,
  onPublicDataChanged,
}) => {
  useSeoMeta({
    title: `Quản trị — ${OFFICIAL_BRAND_NAME}`,
    description: 'Khu vực quản trị nội dung bài viết Miền Từ Hoa.',
    canonicalPath: '/admin',
    noIndex: true,
  });

  const [samples, setSamples] = useState<SampleDocument[]>([]);
  const [categories, setCategories] = useState<SampleCategory[]>([]);
  const [pendingDraftIds, setPendingDraftIds] = useState<Set<string>>(new Set());
  const [domainFilter, setDomainFilter] = useState<'all' | SampleDomain>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SampleStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Category manager state
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCatDomain, setNewCatDomain] = useState<SampleDomain>('ielts');
  const [newCatName, setNewCatName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [editingSample, setEditingSample] = useState<SampleDocument | null>(null);
  /** Status of the live Firestore record (never overwritten when saving an isolated draft). */
  const [liveStatus, setLiveStatus] = useState<SampleStatus>('draft');
  const [loadedFromPendingDraft, setLoadedFromPendingDraft] = useState(false);
  const [editorResetKey, setEditorResetKey] = useState(0);
  const [showSectionTitles, setShowSectionTitles] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [editingComments, setEditingComments] = useState<SampleComment[]>([]);
  const [editingRevisions, setEditingRevisions] = useState<SampleRevision[]>([]);
  const [editingSuggestions, setEditingSuggestions] = useState<SampleSuggestion[]>([]);
  const [invalidAnchorIds, setInvalidAnchorIds] = useState<Set<string>>(new Set());
  const [showCommentManager, setShowCommentManager] = useState(false);
  const [pendingRevisions, setPendingRevisions] = useState<
    Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[]
  >([]);
  const [isNewSample, setIsNewSample] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<'editor' | 'preview'>('editor');
  const [saving, setSaving] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [pdfParseStage, setPdfParseStage] = useState('');
  const [pdfParsePercent, setPdfParsePercent] = useState(0);
  const [pendingPdfDraft, setPendingPdfDraft] = useState<{
    parsed: ParsedPdfDraft;
    duplicates: DuplicateSampleMatch[];
  } | null>(null);
  const [pdfImportStage, setPdfImportStage] = useState('');
  const [pdfImportPercent, setPdfImportPercent] = useState(0);
  const [pdfImportError, setPdfImportError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Topic tags input state
  const [tagDraft, setTagDraft] = useState('');

  // Version History state
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [versionsList, setVersionsList] = useState<SampleVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [previewingVersion, setPreviewingVersion] = useState<SampleVersion | null>(null);

  // JSON Backup state
  const [exportingBackup, setExportingBackup] = useState(false);

  const editorHandleRef = useRef<EssayEditorHandle>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3400);
  };

  const loadAdminList = async () => {
    if (!isAdmin) return;
    setLoadingList(true);
    setActionError(null);
    try {
      const [list, draftIds, cats] = await Promise.all([
        fetchAllSamplesAdmin(),
        fetchDraftSampleIdsAdmin(),
        fetchCategories(),
      ]);
      setSamples(list);
      setPendingDraftIds(draftIds);
      setCategories(cats);
    } catch (err) {
      console.error(err);
      setActionError('Không thể tải danh sách bài viết. Vui lòng thử lại.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      loadAdminList();
    }
  }, [authReady, isAdmin]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error(err);
      setAuthError('Đăng nhập Google không thành công. Vui lòng thử lại.');
    }
  };

  const handleTriggerPdfPicker = () => {
    setActionError(null);
    setPdfImportError(null);
    if (pdfFileInputRef.current) {
      pdfFileInputRef.current.value = '';
      pdfFileInputRef.current.click();
    }
  };

  const handlePdfFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input immediately so the exact same file can be chosen again
    e.target.value = '';
    if (!file) return;
    if (!user) {
      setActionError('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại trước khi nhập PDF.');
      return;
    }

    setActionError(null);
    setPdfImportError(null);
    setParsingPdf(true);
    setPdfParseStage('Đang chuẩn bị đọc tệp PDF...');
    setPdfParsePercent(5);

    try {
      const parsed = await parsePdfFile(file, (stage, percent) => {
        setPdfParseStage(stage);
        setPdfParsePercent(percent);
      });
      const duplicates = findDuplicateSamples(parsed, samples);
      setPendingPdfDraft({ parsed, duplicates });
    } catch (err) {
      console.error('[PDF Parse Failed]', err);
      setActionError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp PDF đã chọn. Vui lòng kiểm tra lại định dạng tệp.',
      );
    } finally {
      setParsingPdf(false);
      setPdfParseStage('');
      setPdfParsePercent(0);
    }
  };

  const handleConfirmPdfImport = async (options: {
    title: string;
    slug: string;
    domain: SampleDomain;
    categoryLabel: string;
    status: SampleStatus;
    openAfterImport: boolean;
  }) => {
    if (!user || !pendingPdfDraft) return;
    const { parsed } = pendingPdfDraft;

    const STEP_LABELS: Record<string, string> = {
      'create-sample-doc': 'tạo tài liệu bài mẫu mới',
      'write-comments': 'ghi danh sách nhận xét',
      'write-revisions': 'ghi lịch sử sửa lỗi',
      'read-back-sample': 'tải lại bài mẫu vừa lưu',
    };

    setImportingPdf(true);
    setPdfImportError(null);
    setPdfImportStage('Đang khởi tạo bài mẫu mới...');
    setPdfImportPercent(10);

    try {
      const result = await saveImportedPdfSampleToFirestore({
        fileName: parsed.fileName,
        pageCount: parsed.pageCount,
        title: options.title,
        slug: options.slug,
        domain: options.domain,
        categoryLabel: options.categoryLabel,
        status: options.status,
        originalContent: parsed.originalContent,
        annotatedDoc: parsed.annotatedDoc,
        comments: parsed.comments,
        revisions: parsed.revisions,
        displayOrder: samples.length + 1,
        ownerId: user.uid,
        onProgress: (stage, percent) => {
          setPdfImportStage(stage);
          setPdfImportPercent(percent);
        },
      });

      const imported = result.sample;
      await loadAdminList();
      onPublicDataChanged();
      setPendingPdfDraft(null);
      if (pdfFileInputRef.current) {
        pdfFileInputRef.current.value = '';
      }

      if (options.openAfterImport) {
        setEditingSample(imported);
        setLiveStatus(imported.status);
        setLoadedFromPendingDraft(false);
        setEditingComments(imported.comments);
        setEditingRevisions(imported.revisions || []);
        setEditingSuggestions(imported.suggestions || []);
        setInvalidAnchorIds(new Set());
        setPendingRevisions([]);
        setIsNewSample(false);
        setIsDirty(false);
        setEditorResetKey((k) => k + 1);
        setWorkspaceMode('editor');
      }

      const statusLabel = STATUS_META[imported.status].label.toLowerCase();
      const extraInfo =
        result.commentsCount > 0 ? `, ${result.commentsCount} ghi chú` : '';
      showToast(
        `Đã nhập thành công bài mẫu "${imported.title}" (${statusLabel}${extraInfo}).`,
      );
    } catch (err) {
      const isStructured = err instanceof FirestoreOperationError;
      const code = isStructured ? err.code : extractFirebaseErrorCode(err);
      const stepKey = isStructured ? err.step : undefined;
      const stepLabel = stepKey ? STEP_LABELS[stepKey] || stepKey : 'nhập bài mẫu PDF';
      const path = isStructured ? err.path : 'samples';
      const rawMessage = isStructured
        ? err.rawMessage
        : err instanceof Error
          ? err.message
          : String(err);

      console.error('[PDF Import Failed]', {
        operation: 'saveImportedPdfSampleToFirestore',
        fileName: parsed.fileName,
        step: stepKey || 'unknown',
        path,
        code,
        message: rawMessage,
        user: {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
        },
      });

      if (code === 'permission-denied') {
        const emailNote = !user.emailVerified
          ? ' Email tài khoản hiện chưa được xác minh (emailVerified = false).'
          : '';
        setPdfImportError(
          `Không có quyền ghi dữ liệu ở bước ${stepLabel} (permission-denied).${emailNote} Vui lòng kiểm tra tài khoản quản trị (${user.email || 'chưa rõ email'}).`,
        );
      } else if (code === 'unauthenticated') {
        setPdfImportError(
          `Phiên đăng nhập không hợp lệ hoặc đã hết hạn ở bước ${stepLabel} (unauthenticated). Vui lòng đăng xuất rồi đăng nhập lại.`,
        );
      } else if (code === 'invalid-argument') {
        setPdfImportError(
          `Dữ liệu không đáp ứng yêu cầu kiểm tra của Firestore ở bước ${stepLabel} (invalid-argument). Xem chi tiết trong Console.`,
        );
      } else if (code === 'failed-precondition') {
        setPdfImportError(
          `Điều kiện hoặc cấu hình Firestore chưa đáp ứng ở bước ${stepLabel} (failed-precondition).`,
        );
      } else if (code === 'unavailable') {
        setPdfImportError(
          `Dịch vụ Firebase tạm thời không khả dụng ở bước ${stepLabel} (unavailable). Vui lòng kiểm tra mạng và thử lại.`,
        );
      } else {
        setPdfImportError(
          `Không thể hoàn tất bước ${stepLabel} (mã lỗi: ${code}). ${rawMessage}`,
        );
      }
    } finally {
      setImportingPdf(false);
      setPdfImportStage('');
      setPdfImportPercent(0);
    }
  };

  const handleOpenEdit = async (
    sampleId: string,
    forceLiveVersion = false,
    initialMode: 'editor' | 'preview' = 'editor',
  ) => {
    setActionError(null);
    try {
      const [full, draft] = await Promise.all([
        fetchSampleWithComments(sampleId, true),
        forceLiveVersion ? Promise.resolve(null) : fetchSampleDraft(sampleId),
      ]);
      if (!full) {
        setActionError('Không tìm thấy bài viết này.');
        return;
      }
      setLiveStatus(full.status);
      if (draft && !forceLiveVersion) {
        const draftDomain = resolveSampleDomain(draft.data);
        setEditingSample({
          ...full,
          ...draft.data,
          id: full.id,
          status: full.status,
          domain: draftDomain,
          discipline: domainToDiscipline(draftDomain),
          categoryLabel: resolveCategoryLabel(draft.data),
          overallSummary:
            typeof draft.data.overallSummary === 'string'
              ? draft.data.overallSummary
              : '',
          showScores:
            typeof draft.data.showScores === 'boolean'
              ? draft.data.showScores
              : Array.isArray(draft.data.scores) && draft.data.scores.length > 0,
        });
        setEditingComments(Array.isArray(draft.comments) ? draft.comments : full.comments);
        setEditingSuggestions(
          Array.isArray(draft.suggestions) ? draft.suggestions : full.suggestions || [],
        );
        setPendingRevisions(Array.isArray(draft.pendingRevisions) ? draft.pendingRevisions : []);
        setLoadedFromPendingDraft(true);
        if (initialMode === 'editor') {
          showToast('Đang mở bản nháp chưa xuất bản (bản công khai vẫn giữ nguyên).');
        }
      } else {
        setEditingSample(full);
        setEditingComments(full.comments);
        setEditingSuggestions(full.suggestions || []);
        setPendingRevisions([]);
        setLoadedFromPendingDraft(false);
      }
      setEditingRevisions(full.revisions || []);
      setInvalidAnchorIds(new Set());
      setIsNewSample(false);
      setIsDirty(false);
      setEditorResetKey((k) => k + 1);
      setWorkspaceMode(initialMode);
    } catch (err) {
      console.error(err);
      setActionError('Không thể mở nội dung bài viết.');
    }
  };

  const handleCreateNew = (defaultDomain: SampleDomain = 'ielts') => {
    if (!user) return;
    const blank = createBlankSample(user.uid, samples.length + 1, defaultDomain);
    setEditingSample(blank);
    setLiveStatus('draft');
    setLoadedFromPendingDraft(false);
    setEditingComments([]);
    setEditingRevisions([]);
    setEditingSuggestions([]);
    setInvalidAnchorIds(new Set());
    setPendingRevisions([]);
    setIsNewSample(true);
    setIsDirty(true);
    setEditorResetKey((k) => k + 1);
    setWorkspaceMode('editor');
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newCatName.trim()) return;
    setSavingCategory(true);
    setActionError(null);
    try {
      const nextOrder =
        categories.filter((c) => c.domain === newCatDomain).length + 1;
      await saveCategory(
        {
          domain: newCatDomain,
          name: newCatName.trim(),
          slug: slugifyVietnamese(newCatName.trim()),
          displayOrder: nextOrder,
          isVisible: true,
          ownerId: user.uid,
        },
        user.uid,
      );
      setNewCatName('');
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã thêm danh mục mới.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể thêm danh mục. Vui lòng thử lại.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleToggleCategoryVisibility = async (cat: SampleCategory) => {
    if (!user) return;
    setActionError(null);
    try {
      await saveCategory(
        {
          ...cat,
          isVisible: cat.isVisible === false ? true : false,
        },
        user.uid,
      );
      await loadAdminList();
      onPublicDataChanged();
      showToast(
        cat.isVisible === false
          ? 'Đã bật hiển thị công khai danh mục.'
          : 'Đã ẩn danh mục trống khỏi trang công khai.',
      );
    } catch (err) {
      console.error(err);
      setActionError('Không thể cập nhật hiển thị danh mục.');
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    setActionError(null);
    try {
      await deleteCategory(catId);
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã xóa danh mục.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể xóa danh mục.');
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setActionError(null);
    try {
      const bundles = await Promise.all(
        samples.map((s) => fetchSampleWithComments(s.id, true)),
      );
      const payload = {
        exportedAt: new Date().toISOString(),
        brand: OFFICIAL_BRAND_NAME,
        categories,
        samples: bundles.filter(Boolean),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mien-tu-hoa-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Đã tải xuống bản sao lưu JSON toàn bộ dữ liệu.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể xuất bản sao lưu JSON.');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleOpenVersionHistory = async () => {
    if (!editingSample || isNewSample) {
      showToast('Hãy lưu bài viết lần đầu trước khi xem lịch sử phiên bản.');
      return;
    }
    setShowVersionModal(true);
    setLoadingVersions(true);
    try {
      const list = await fetchSampleVersions(editingSample.id);
      setVersionsList(list);
    } catch (err) {
      console.error(err);
      setActionError('Không thể tải lịch sử phiên bản.');
      setVersionsList([]);
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleCreateManualSnapshot = async (label: string) => {
    if (!editingSample || !user || isNewSample) return;
    setCreatingSnapshot(true);
    setActionError(null);
    try {
      await createSampleVersionSnapshot(
        editingSample,
        editingComments,
        user.uid,
        'manual',
        label,
        `Lưu bởi ${user.email || 'Admin'}`,
      );
      const list = await fetchSampleVersions(editingSample.id);
      setVersionsList(list);
      showToast('Đã tạo mốc lưu phiên bản mới.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể tạo mốc lưu phiên bản.');
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handlePreviewVersion = (ver: SampleVersion) => {
    setPreviewingVersion(ver);
    setShowVersionModal(false);
    setWorkspaceMode('preview');
  };

  const handleRestoreVersion = async (ver: SampleVersion) => {
    if (!editingSample || !user) return;
    setCreatingSnapshot(true);
    setActionError(null);
    try {
      // Safety rule: snapshot current working state before restoring older version
      if (!isNewSample) {
        await createSampleVersionSnapshot(
          editingSample,
          editingComments,
          user.uid,
          'restore-backup',
          'Sao lưu tự động trước khi khôi phục',
          `Trước khi quay về phiên bản "${ver.versionLabel}"`,
        );
      }
      const restoredSample: SampleDocument = {
        ...ver.sampleData,
        id: editingSample.id,
        status: liveStatus,
        categoryLabel: resolveCategoryLabel(ver.sampleData),
        annotatedDoc: normalizeTiptapDoc(ver.sampleData.annotatedDoc),
      };
      setEditingSample(restoredSample);
      setEditingComments(ver.commentsSnapshot || []);
      setEditingSuggestions([]);
      setInvalidAnchorIds(new Set());
      setEditorResetKey((k) => k + 1);
      setPreviewingVersion(null);
      setShowVersionModal(false);
      setWorkspaceMode('editor');
      setIsDirty(true);
      showToast(
        `Đã khôi phục phiên bản "${ver.versionLabel}" vào trình soạn thảo. Hãy kiểm tra và nhấn Lưu nháp hoặc Xuất bản.`,
      );
    } catch (err) {
      console.error(err);
      setActionError('Không thể khôi phục phiên bản. Dữ liệu hiện tại được giữ nguyên.');
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handleToggleFeaturedQuick = async (sample: SampleDocument) => {
    setActionError(null);
    try {
      await toggleSampleFeatured(sample.id, !sample.isFeatured);
      await loadAdminList();
      onPublicDataChanged();
      showToast(
        !sample.isFeatured
          ? 'Đã đánh dấu là bài viết nổi bật.'
          : 'Đã gỡ khỏi danh sách bài nổi bật.',
      );
    } catch (err) {
      console.error(err);
      setActionError('Không thể cập nhật trạng thái nổi bật.');
    }
  };

  const handleQuickStatus = async (sample: SampleDocument, status: SampleStatus) => {
    setActionError(null);
    try {
      await updateSampleStatus(sample.id, status);
      await loadAdminList();
      onPublicDataChanged();
      showToast(
        status === 'published'
          ? 'Đã xuất bản bài viết lên trang chủ.'
          : status === 'hidden'
            ? 'Đã ẩn bài viết khỏi trang chủ.'
            : 'Đã chuyển về bản nháp.',
      );
    } catch (err) {
      console.error(err);
      setActionError('Không thể cập nhật trạng thái bài viết.');
    }
  };

  const handleMoveSample = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= samples.length) return;
    const next = [...samples];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setSamples(next);
    try {
      await reorderSamples(next.map((s) => s.id));
      onPublicDataChanged();
      showToast('Đã cập nhật thứ tự hiển thị.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể lưu thứ tự mới.');
      loadAdminList();
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    try {
      await deleteSampleCascade(confirmDeleteId);
      setConfirmDeleteId(null);
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã xóa bài viết mẫu.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể xóa bài viết.');
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setActionError(null);
    try {
      const compressed = await compressCoverImageFile(file);
      updateDraft({ coverImage: compressed });
      showToast('Đã tải lên ảnh bìa. Hãy nhấn Lưu nháp hoặc Xuất bản để lưu thay đổi.');
    } catch (err) {
      console.error(err);
      setActionError(err instanceof Error ? err.message : 'Không thể xử lý ảnh bìa.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleSaveDraft = async () => {
    if (!editingSample || !user) return;
    setSaving(true);
    setActionError(null);
    try {
      const normalizedDoc = normalizeTiptapDoc(editingSample.annotatedDoc);
      const cleanSlug = slugifyVietnamese(editingSample.slug || editingSample.title);
      const cleanSample: SampleDocument = {
        ...editingSample,
        slug: cleanSlug,
        annotatedDoc: normalizedDoc,
      };

      const syncedComments = editingComments.map((c) => ({
        ...c,
        anchorInvalid: c.commentType === 'general' ? false : invalidAnchorIds.has(c.id),
      }));

      if (!isNewSample && liveStatus === 'published') {
        await saveSampleDraftIsolated(
          { ...cleanSample, status: 'published' },
          syncedComments,
          pendingRevisions,
          user.uid,
          editingSuggestions,
        );
        // Best-effort version snapshot
        await createSampleVersionSnapshot(
          { ...cleanSample, status: 'published' },
          syncedComments,
          user.uid,
          'save-draft',
          'Bản nháp đã lưu',
          cleanSample.title,
        ).catch(() => {});
        setEditingSample({ ...cleanSample, status: 'published' });
        setEditingComments(syncedComments);
        setLoadedFromPendingDraft(true);
        setIsDirty(false);
        await loadAdminList();
        showToast('Đã lưu bản nháp riêng. Bản đang xuất bản công khai vẫn giữ nguyên.');
        return;
      }

      const targetStatus: SampleStatus = liveStatus === 'hidden' ? 'hidden' : 'draft';
      const saved = await saveSampleBundle(
        { ...cleanSample, status: targetStatus },
        syncedComments,
        pendingRevisions,
        user.uid,
        isNewSample,
        true,
        editingSuggestions,
      );
      await createSampleVersionSnapshot(
        saved,
        saved.comments,
        user.uid,
        'save-draft',
        'Bản nháp đã lưu',
        saved.title,
      ).catch(() => {});
      setEditingSample(saved);
      setLiveStatus(saved.status);
      setLoadedFromPendingDraft(false);
      setEditingComments(saved.comments);
      setEditingRevisions(saved.revisions || []);
      setEditingSuggestions(saved.suggestions || []);
      setPendingRevisions([]);
      setIsNewSample(false);
      setIsDirty(false);
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã lưu bản nháp thành công.');
    } catch (err) {
      console.error(err);
      setActionError('Lưu bản nháp chưa thành công. Vui lòng kiểm tra lại nội dung và thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!editingSample || !user) return;
    setSaving(true);
    setActionError(null);
    try {
      const toSave: SampleDocument = {
        ...editingSample,
        slug: slugifyVietnamese(editingSample.slug || editingSample.title),
        status: 'published',
        annotatedDoc: normalizeTiptapDoc(editingSample.annotatedDoc),
      };
      const syncedComments = editingComments.map((c) => ({
        ...c,
        anchorInvalid: c.commentType === 'general' ? false : invalidAnchorIds.has(c.id),
      }));
      const saved = await saveSampleBundle(
        toSave,
        syncedComments,
        pendingRevisions,
        user.uid,
        isNewSample,
        true,
        editingSuggestions,
      );
      await createSampleVersionSnapshot(
        saved,
        saved.comments,
        user.uid,
        'publish',
        'Phiên bản đã xuất bản',
        saved.title,
      ).catch(() => {});
      setEditingSample(saved);
      setLiveStatus('published');
      setLoadedFromPendingDraft(false);
      setEditingComments(saved.comments);
      setEditingRevisions(saved.revisions || []);
      setEditingSuggestions(saved.suggestions || []);
      setPendingRevisions([]);
      setIsNewSample(false);
      setIsDirty(false);
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã xuất bản bài viết thành công.');
    } catch (err) {
      console.error(err);
      setActionError('Xuất bản chưa thành công. Vui lòng kiểm tra lại nội dung và thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnpublishFromEditor = async () => {
    if (!editingSample || isNewSample) return;
    setSaving(true);
    setActionError(null);
    try {
      await updateSampleStatus(editingSample.id, 'hidden');
      setLiveStatus('hidden');
      setEditingSample((prev) => (prev ? { ...prev, status: 'hidden' } : prev));
      await loadAdminList();
      onPublicDataChanged();
      showToast('Đã ẩn bài viết khỏi website công khai.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể ẩn bài viết lúc này.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardPendingDraft = async () => {
    if (!editingSample || isNewSample) return;
    setSaving(true);
    setActionError(null);
    try {
      await discardSampleDraft(editingSample.id);
      await loadAdminList();
      await handleOpenEdit(editingSample.id, true);
      showToast('Đã hủy bản nháp và khôi phục về bản đang xuất bản.');
    } catch (err) {
      console.error(err);
      setActionError('Không thể hủy bản nháp.');
    } finally {
      setSaving(false);
    }
  };

  const updateDraft = (patch: Partial<SampleDocument>) => {
    setEditingSample((prev) => (prev ? { ...prev, ...patch } : prev));
    setIsDirty(true);
  };

  const handleDomainChange = (nextDomain: SampleDomain) => {
    if (!editingSample) return;
    const mergedCats = buildPortalCategories(nextDomain, categories, samples);
    const defaultCategory = mergedCats[0] || CATEGORY_PRESETS[nextDomain][0];
    const nextTaskType: TaskType =
      nextDomain === 'ielts'
        ? editingSample.taskType === 'Task 1'
          ? 'Task 1'
          : 'Task 2'
        : 'Other';
    updateDraft({
      domain: nextDomain,
      discipline: domainToDiscipline(nextDomain),
      categoryLabel:
        nextDomain === 'ielts' &&
        (editingSample.taskType === 'Task 1' || editingSample.taskType === 'Task 2')
          ? editingSample.taskType
          : defaultCategory,
      taskType: nextTaskType,
    });
  };

  const handleCategoryChange = (value: string) => {
    if (!editingSample) return;
    const lower = value.trim().toLowerCase();
    const inferredTaskType: TaskType =
      resolveSampleDomain(editingSample) === 'ielts'
        ? lower.includes('task 1')
          ? 'Task 1'
          : lower.includes('task 2')
            ? 'Task 2'
            : 'Other'
        : 'Other';
    updateDraft({
      categoryLabel: value,
      taskType: inferredTaskType,
    });
  };

  const updateScoreRow = (id: string, patch: Partial<ScoreItem>) => {
    if (!editingSample) return;
    const nextScores = editingSample.scores.map((row) =>
      row.id === id ? { ...row, ...patch } : row,
    );
    updateDraft({ scores: nextScores });
  };

  const addScoreRow = () => {
    if (!editingSample || editingSample.scores.length >= 12) return;
    updateDraft({
      showScores: true,
      scores: [
        ...editingSample.scores,
        {
          id: generateSafeId('score'),
          criterion: 'Tiêu chí mới',
          bandScore: '',
          feedback: '',
          displayOrder: editingSample.scores.length + 1,
        },
      ],
    });
  };

  const removeScoreRow = (id: string) => {
    if (!editingSample) return;
    updateDraft({
      scores: editingSample.scores
        .filter((s) => s.id !== id)
        .map((s, i) => ({ ...s, displayOrder: i + 1 })),
    });
  };

  const moveScoreRow = (idx: number, delta: -1 | 1) => {
    if (!editingSample) return;
    const target = idx + delta;
    if (target < 0 || target >= editingSample.scores.length) return;
    const next = [...editingSample.scores];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateDraft({
      scores: next.map((s, i) => ({ ...s, displayOrder: i + 1 })),
    });
  };

  const handleAddComment = (
    commentType: CommentType,
    quotedText = '',
    initialContent?: string,
  ): { id: string; label?: string } => {
    if (!editingSample || !user) return { id: '' };
    const id = generateSafeId('cmt');
    const nextKey =
      commentType === 'footnote'
        ? `[${String.fromCharCode(97 + editingComments.filter((c) => c.commentType === 'footnote').length)}]`
        : '';
    const trimmedInitial = initialContent?.trim();
    const newComment: SampleComment = {
      id,
      sampleId: editingSample.id,
      commentKey: nextKey,
      commentType,
      quotedText,
      content: trimmedInitial || 'Nhập nội dung nhận xét...',
      extraNote: '',
      extraTimestamp: '',
      sourceFootnote: '',
      author: 'Từ Hoa Miên',
      timestampLabel: formatTimestampLabel(),
      sortOrder: editingComments.length + 1,
      needsReview: false,
      status: 'open',
      anchorInvalid: false,
      ownerId: user.uid,
    };
    setEditingComments((prev) => [...prev, newComment]);
    setIsDirty(true);
    return { id, label: nextKey.replace(/[\[\]]/g, '') };
  };

  const updateComment = (id: string, patch: Partial<SampleComment>) => {
    setEditingComments((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );
    setIsDirty(true);
  };

  const deleteComment = (id: string) => {
    setEditingComments((prev) => prev.filter((c) => c.id !== id));
    setIsDirty(true);
  };

  const handleToggleResolveComment = (comment: SampleComment) => {
    const isResolved = comment.status === 'resolved';
    updateComment(
      comment.id,
      isResolved
        ? { status: 'open', resolvedAt: '', resolvedBy: '' }
        : {
            status: 'resolved',
            resolvedAt: new Date().toISOString(),
            resolvedBy: user?.displayName || user?.email || 'Từ Hoa Miên',
          },
    );
    showToast(isResolved ? 'Đã mở lại nhận xét.' : 'Đã đánh dấu giải quyết nhận xét.');
  };

  const handleReanchorComment = (comment: SampleComment) => {
    const label = (comment.commentKey || '').replace(/[\[\]]/g, '');
    const selectedText = editorHandleRef.current?.anchorSelectionToComment(comment.id, label) || '';
    if (!selectedText) {
      setActionError('Hãy bôi đen một đoạn chữ trong bài viết trước khi bấm gắn lại.');
      return;
    }
    updateComment(comment.id, {
      commentType: comment.commentType === 'footnote' ? 'footnote' : 'anchored',
      quotedText: selectedText.slice(0, 300),
      needsReview: false,
      anchorInvalid: false,
    });
    showToast('Đã gắn nhận xét vào vùng văn bản vừa chọn.');
  };

  const handleSortCommentsByEssay = () => {
    if (!editingSample) return;
    setEditingComments((prev) =>
      sortCommentsByEssayPosition(prev, editingSample.annotatedDoc),
    );
    setIsDirty(true);
    showToast('Đã sắp xếp nhận xét theo thứ tự xuất hiện trong bài.');
  };

  const visibleSamples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return samples.filter((s) => {
      if (domainFilter !== 'all' && resolveSampleDomain(s) !== domainFilter) {
        return false;
      }
      if (statusFilter !== 'all' && s.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        s.title,
        s.slug,
        resolveCategoryLabel(s),
        s.shortDescription,
        s.prompt,
        ...(s.topicTags || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [samples, domainFilter, statusFilter, searchQuery]);

  const hasActiveFilters =
    domainFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim().length > 0;

  if (!authReady) {
    return (
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 text-center text-sm text-[#73786B]">
        Đang kiểm tra trạng thái đăng nhập...
      </main>
    );
  }

  // Unauthenticated Login Gate
  if (!user) {
    return (
      <main className="max-w-[520px] mx-auto px-5 sm:px-8 py-20 page-reveal">
        <div className="glass-surface rounded-3xl p-8 sm:p-10">
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#39732D] mb-2">
            Khu vực quản trị
          </p>
          <h1 className="font-script text-4xl font-bold text-[#39732D] mb-3 leading-tight">
            {OFFICIAL_BRAND_NAME}
          </h1>
          <p className="text-sm leading-relaxed text-[#52574C] mb-7">
            Chỉ tài khoản quản trị được cấp phép mới có quyền tạo, chỉnh sửa, chọn bài nổi bật, quản lý danh mục và xuất bản bài viết trên website.
          </p>
          {authError && (
            <p className="mb-4 rounded-xl text-xs text-[#854646] bg-[#FAF0EE] border border-[#E4CECA] px-3.5 py-2.5">
              {authError}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleSignIn}
              className="btn-spring flex-1 px-5 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer"
            >
              Đăng nhập bằng Google
            </button>
            <button
              type="button"
              onClick={onExitToPublic}
              className="btn-glass px-5 py-2.5 rounded-2xl text-sm font-medium cursor-pointer"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Authenticated but unauthorized
  if (!isAdmin) {
    return (
      <main className="max-w-[540px] mx-auto px-5 sm:px-8 py-20 page-reveal">
        <div className="glass-surface rounded-3xl p-8 sm:p-10">
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#854646] mb-3">
            Không có quyền chỉnh sửa
          </p>
          <h1 className="text-2xl font-semibold text-[#30342B] mb-3">
            Tài khoản này chưa được cấp quyền quản trị
          </h1>
          <p className="text-sm leading-relaxed text-[#52574C] mb-6">
            Bạn đang đăng nhập với tài khoản <strong>{user.email}</strong>. Vui lòng đăng nhập bằng tài khoản chủ website để chỉnh sửa nội dung.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => logOut()}
              className="btn-forest px-5 py-2.5 rounded-2xl text-sm font-semibold cursor-pointer"
            >
              Đăng xuất
            </button>
            <button
              type="button"
              onClick={onExitToPublic}
              className="btn-glass px-5 py-2.5 rounded-2xl text-sm font-medium cursor-pointer"
            >
              Xem trang chủ
            </button>
          </div>
        </div>
      </main>
    );
  }

  // Full Sample Editor & Live Preview Mode
  if (editingSample) {
    const activeDomain = resolveSampleDomain(editingSample);
    const categoryOptions = Array.from(
      new Set([
        ...CATEGORY_PRESETS[activeDomain],
        ...buildPortalCategories(activeDomain, categories, samples, true),
      ]),
    );
    const liveUrlPreview = getSamplePath({
      ...editingSample,
      slug: slugifyVietnamese(editingSample.slug || editingSample.title),
    });

    return (
      <div className="min-h-screen">
        {/* Compact Sticky Editor Toolbar */}
        <div
          data-admin-sticky-bar="true"
          className="sticky top-16 sm:top-[70px] z-20 glass-nav"
        >
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setEditingSample(null);
                  setIsDirty(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#52574C] hover:text-[#39732D] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Danh sách bài</span>
              </button>

              <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white/75 border border-[#CBD8B4]/75 shrink-0">
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('editor')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap transition-all ${
                    workspaceMode === 'editor'
                      ? 'bg-[#39732D] text-white shadow-xs'
                      : 'text-[#52574C] hover:text-[#39732D] hover:bg-white/80'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('preview')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap transition-all ${
                    workspaceMode === 'preview'
                      ? 'bg-[#39732D] text-white shadow-xs'
                      : 'text-[#52574C] hover:text-[#39732D] hover:bg-white/80'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Xem trước</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isDirty && (
                <span className="text-xs font-medium text-[#82661A] hidden sm:inline mr-1">
                  Chưa lưu thay đổi
                </span>
              )}
              {!isNewSample && (
                <button
                  type="button"
                  onClick={handleOpenVersionHistory}
                  className="btn-glass inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Lịch sử</span>
                </button>
              )}
              {!isNewSample && liveStatus === 'published' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleUnpublishFromEditor}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-medium border border-[#E3E9D6] bg-white/85 text-[#52574C] hover:border-[#854646] hover:text-[#854646] disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hủy xuất bản</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDraft}
                className="btn-glass inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu nháp</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handlePublish}
                className="btn-spring inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Xuất bản'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Inline Feedback & Draft Isolation Banners */}
        {(actionError || toastMessage || loadedFromPendingDraft) && (
          <div className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-4 space-y-2.5">
            {loadedFromPendingDraft && liveStatus === 'published' && (
              <div className="note-sunlight rounded-2xl px-4 py-2.5 text-xs text-[#5F4B16] flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    Có bản nháp chưa xuất bản. Bản công khai vẫn giữ nguyên cho đến khi bạn nhấn <strong>Xuất bản</strong>.
                  </span>
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDiscardPendingDraft}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white/80 border border-[#D5CD8F] text-[#5F4B16] hover:bg-white font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Hủy bản nháp</span>
                </button>
              </div>
            )}
            {actionError && (
              <div className="bg-[#FAF0EE] border border-[#E4CECA] rounded-2xl text-[#854646] px-4 py-2.5 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {toastMessage && (
              <div className="note-botanical rounded-2xl text-[#2B5922] px-4 py-2.5 text-xs font-medium flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}
          </div>
        )}

        {workspaceMode === 'preview' ? (
          <div>
            {previewingVersion && (
              <div className="max-w-[1280px] mx-auto px-5 sm:px-8 pt-5">
                <div className="note-sunlight rounded-2xl px-4 py-3 text-xs text-[#5F4B16] flex flex-wrap items-center justify-between gap-3">
                  <span>
                    {`Đang xem trước phiên bản lịch sử: "${previewingVersion.versionLabel}"`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(previewingVersion)}
                      className="btn-spring px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Khôi phục phiên bản này
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewingVersion(null)}
                      className="btn-glass px-3 py-1 rounded-xl text-xs font-medium cursor-pointer"
                    >
                      Quay lại bản đang soạn
                    </button>
                  </div>
                </div>
              </div>
            )}
            <SampleDetail
              sample={
                previewingVersion
                  ? {
                      ...previewingVersion.sampleData,
                      id: editingSample.id,
                      annotatedDoc: normalizeTiptapDoc(previewingVersion.sampleData.annotatedDoc),
                    }
                  : editingSample
              }
              comments={previewingVersion ? previewingVersion.commentsSnapshot : editingComments}
              isPreview
              onBack={() => {
                setPreviewingVersion(null);
                setWorkspaceMode('editor');
              }}
              backLabel="Quay lại Chế độ chỉnh sửa"
            />
          </div>
        ) : (
          <main className="max-w-[1360px] mx-auto px-5 sm:px-8 py-8 space-y-8 page-reveal">
            {/* 1. Sample Metadata */}
            <section className="glass-surface rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 mb-5 border-b border-[#E3E9D6]">
                <h2 className="text-lg sm:text-xl font-semibold text-[#39732D]">
                  1. Thông tin chung, Ảnh bìa &amp; Đề bài
                </h2>
                <div className="flex items-center gap-3 text-xs">
                  {editingSample.isFeatured && (
                    <span className="font-semibold text-[#82661A]">Bài viết nổi bật</span>
                  )}
                  {loadedFromPendingDraft && liveStatus === 'published' && (
                    <span className="font-semibold text-[#82661A]">
                      Có bản nháp chưa xuất bản
                    </span>
                  )}
                  <span className={`font-semibold ${STATUS_META[liveStatus].colorClass}`}>
                    {STATUS_META[liveStatus].label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Tiêu đề bài viết
                  </label>
                  <input
                    type="text"
                    value={editingSample.title}
                    onChange={(e) => updateDraft({ title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Cổng chuyên môn (Discipline)
                  </label>
                  <select
                    value={activeDomain}
                    onChange={(e) => handleDomainChange(e.target.value as SampleDomain)}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  >
                    <option value="ielts">{DOMAIN_LABELS.ielts}</option>
                    <option value="ngu-van">{DOMAIN_LABELS['ngu-van']}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Dạng bài / Danh mục
                  </label>
                  <input
                    type="text"
                    list={`category-presets-${activeDomain}`}
                    value={editingSample.categoryLabel ?? resolveCategoryLabel(editingSample)}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    placeholder={categoryOptions[0]}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                  <datalist id={`category-presets-${activeDomain}`}>
                    {categoryOptions.map((preset) => (
                      <option key={preset} value={preset} />
                    ))}
                  </datalist>
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Phụ đề trên trang chi tiết
                  </label>
                  <input
                    type="text"
                    value={editingSample.subtitle}
                    onChange={(e) => updateDraft({ subtitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Điểm tổng kết (tuỳ chọn)
                  </label>
                  <input
                    type="text"
                    value={editingSample.overallScore}
                    onChange={(e) => updateDraft({ overallScore: e.target.value })}
                    placeholder="Để trống nếu không chấm điểm"
                    className="w-full px-3 py-2 rounded-xl text-sm font-mono border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Nhãn đề bài
                  </label>
                  <input
                    type="text"
                    value={editingSample.promptLabel}
                    onChange={(e) => updateDraft({ promptLabel: e.target.value })}
                    placeholder="Đề bài"
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Mô tả ngắn hiển thị ở trang chủ &amp; thư viện
                  </label>
                  <input
                    type="text"
                    value={editingSample.shortDescription}
                    onChange={(e) => updateDraft({ shortDescription: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-sm border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Đường dẫn tĩnh (Slug)
                  </label>
                  <input
                    type="text"
                    value={editingSample.slug}
                    onChange={(e) => updateDraft({ slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] font-mono text-[#73786B] truncate">
                    {`URL: ${liveUrlPreview}`}
                  </p>
                </div>

                {/* Cover Image Upload & URL */}
                <div className="md:col-span-2 lg:col-span-4 rounded-2xl border border-[#E3E9D6] bg-[#F8F9ED]/70 p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <div>
                      <p className="text-xs font-semibold text-[#30342B]">
                        Ảnh bìa bài viết (tuỳ chọn)
                      </p>
                      <p className="text-[11px] text-[#73786B]">
                        Nếu để trống, giao diện sẽ dùng bìa typography theo nhận diện của từng cổng.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="btn-glass inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>{uploadingCover ? 'Đang xử lý...' : 'Tải ảnh lên'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleCoverUpload}
                          className="sr-only"
                        />
                      </label>
                      {editingSample.coverImage && (
                        <button
                          type="button"
                          onClick={() => updateDraft({ coverImage: '' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-[#E4CECA] bg-white text-[#854646] hover:bg-[#FAF0EE] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Gỡ ảnh</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 items-start">
                    <input
                      type="text"
                      value={
                        editingSample.coverImage?.startsWith('data:')
                          ? ''
                          : editingSample.coverImage || ''
                      }
                      onChange={(e) => updateDraft({ coverImage: e.target.value })}
                      placeholder={
                        editingSample.coverImage?.startsWith('data:')
                          ? 'Đang sử dụng ảnh tải lên trực tiếp từ thiết bị'
                          : 'Hoặc dán đường dẫn HTTPS ảnh bìa...'
                      }
                      disabled={Boolean(editingSample.coverImage?.startsWith('data:'))}
                      className="flex-1 w-full px-3 py-2 rounded-xl text-xs bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none disabled:text-[#73786B]"
                    />
                    {editingSample.coverImage && (
                      <div className="w-28 aspect-[4/3] rounded-xl overflow-hidden border border-[#DCE5CD] bg-white shrink-0">
                        <img
                          src={editingSample.coverImage}
                          alt="Xem trước ảnh bìa"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Nội dung đề bài
                  </label>
                  <textarea
                    rows={3}
                    value={editingSample.prompt}
                    onChange={(e) => updateDraft({ prompt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-[15px] leading-relaxed border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-medium text-[#73786B] mb-1.5">
                    Nhận xét tổng quan (tuỳ chọn)
                  </label>
                  <textarea
                    rows={2}
                    value={editingSample.overallSummary || ''}
                    onChange={(e) => updateDraft({ overallSummary: e.target.value })}
                    placeholder="Viết nhận định tổng quát về bài viết (có thể để trống)..."
                    className="w-full px-3 py-2 rounded-xl text-sm leading-relaxed border border-[#E3E9D6] bg-white/90 focus:bg-white focus:border-[#39732D] focus:outline-none"
                  />
                </div>
                {/* Topic Tags for Advanced Sample Discovery */}
                <div className="md:col-span-2 lg:col-span-4 rounded-2xl border border-[#E3E9D6] bg-white/75 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#30342B]">
                      Chủ đề / Từ khóa khám phá (Topic tags)
                    </p>
                    <span className="text-[11px] text-[#73786B]">
                      {`${(editingSample.topicTags || []).length}/15 nhãn`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(editingSample.topicTags || []).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#E5F2C7] text-[#2B5922] text-xs font-medium"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft({
                              topicTags: (editingSample.topicTags || []).filter((t) => t !== tag),
                            })
                          }
                          aria-label={`Xóa nhãn ${tag}`}
                          className="hover:text-[#854646] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const clean = tagDraft.trim();
                          if (!clean) return;
                          const current = editingSample.topicTags || [];
                          if (
                            current.length < 15 &&
                            !current.some((t) => t.toLowerCase() === clean.toLowerCase())
                          ) {
                            updateDraft({ topicTags: [...current, clean] });
                          }
                          setTagDraft('');
                        }
                      }}
                      placeholder="Nhập chủ đề (vd: Education, Technology, Lòng nhân ái) rồi nhấn Thêm..."
                      className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = tagDraft.trim();
                        if (!clean) return;
                        const current = editingSample.topicTags || [];
                        if (
                          current.length < 15 &&
                          !current.some((t) => t.toLowerCase() === clean.toLowerCase())
                        ) {
                          updateDraft({ topicTags: [...current, clean] });
                        }
                        setTagDraft('');
                      }}
                      className="btn-glass px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Thêm tag
                    </button>
                  </div>
                </div>
              </div>

              {/* Granular Featured Placement Controls */}
              <div className="mt-5 pt-4 border-t border-[#E3E9D6] grid grid-cols-1 md:grid-cols-4 gap-3 text-xs text-[#52574C] items-center">
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#2B5922]">
                  <input
                    type="checkbox"
                    checked={Boolean(editingSample.featuredOnHome ?? editingSample.isFeatured)}
                    onChange={(e) =>
                      updateDraft({
                        featuredOnHome: e.target.checked,
                        isFeatured:
                          e.target.checked || Boolean(editingSample.featuredInPortal),
                      })
                    }
                    className="accent-[#39732D]"
                  />
                  <span>Nổi bật trên Trang chủ</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-[#2B5922]">
                  <input
                    type="checkbox"
                    checked={Boolean(editingSample.featuredInPortal ?? editingSample.isFeatured)}
                    onChange={(e) =>
                      updateDraft({
                        featuredInPortal: e.target.checked,
                        isFeatured:
                          e.target.checked || Boolean(editingSample.featuredOnHome),
                      })
                    }
                    className="accent-[#39732D]"
                  />
                  <span>Nổi bật trong Cổng chuyên môn</span>
                </label>
                <div className="md:col-span-2 flex items-center gap-2">
                  <label htmlFor="secondary-order-input" className="whitespace-nowrap text-[#73786B]">
                    Thứ tự nổi bật (1 = tiêu điểm chính):
                  </label>
                  <input
                    id="secondary-order-input"
                    type="number"
                    min={1}
                    value={editingSample.featuredSecondaryOrder ?? ''}
                    onChange={(e) =>
                      updateDraft({
                        featuredSecondaryOrder: e.target.value
                          ? Math.max(1, Number(e.target.value))
                          : undefined,
                      })
                    }
                    placeholder="Tự động"
                    className="w-24 px-2.5 py-1 rounded-xl text-xs font-mono bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                  />
                </div>
              </div>

              {/* Display toggles */}
              <div className="mt-4 pt-4 border-t border-[#E3E9D6] flex flex-wrap gap-x-6 gap-y-2.5 text-xs text-[#52574C]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSample.showScores !== false}
                    onChange={(e) => updateDraft({ showScores: e.target.checked })}
                    className="accent-[#39732D]"
                  />
                  <span>Hiển thị bảng điểm &amp; tiêu chí</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSample.showCommentAuthor}
                    onChange={(e) => updateDraft({ showCommentAuthor: e.target.checked })}
                    className="accent-[#39732D]"
                  />
                  <span>Hiển thị tên người nhận xét</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSample.showCommentTimestamp}
                    onChange={(e) => updateDraft({ showCommentTimestamp: e.target.checked })}
                    className="accent-[#39732D]"
                  />
                  <span>Hiển thị thời gian nhận xét</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingSample.hasReviewGaps}
                    onChange={(e) => updateDraft({ hasReviewGaps: e.target.checked })}
                    className="accent-[#39732D]"
                  />
                  <span>Ghi chú kiểm tra nội bộ (chỉ hiện trong Admin)</span>
                </label>
              </div>

              {editingSample.hasReviewGaps && (
                <div className="mt-4">
                  <label className="block text-xs font-medium text-[#6B5416] mb-1">
                    Nội dung ghi chú kiểm tra nội bộ
                  </label>
                  <textarea
                    rows={2}
                    value={editingSample.reviewGapNote}
                    onChange={(e) => updateDraft({ reviewGapNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl text-xs leading-relaxed border border-[#E5DCA7] bg-[#F9F6E3] text-[#5F4B16] focus:outline-none"
                  />
                </div>
              )}

              {/* Collapsible Section Title Customization */}
              <div className="mt-5 pt-4 border-t border-[#E3E9D6]">
                <button
                  type="button"
                  onClick={() => setShowSectionTitles((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#39732D] cursor-pointer hover:underline"
                >
                  {showSectionTitles ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>Tùy chỉnh tiêu đề các khu vực &amp; chân trang</span>
                </button>
                {showSectionTitles && (
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-medium text-[#73786B] mb-1">
                        Tiêu đề cột bài viết
                      </label>
                      <input
                        type="text"
                        value={editingSample.essaySectionTitle}
                        onChange={(e) => updateDraft({ essaySectionTitle: e.target.value })}
                        placeholder="Nội dung bài viết"
                        className="w-full px-3 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white focus:border-[#39732D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#73786B] mb-1">
                        Tiêu đề cột nhận xét
                      </label>
                      <input
                        type="text"
                        value={editingSample.commentsSectionTitle}
                        onChange={(e) => updateDraft({ commentsSectionTitle: e.target.value })}
                        placeholder="Nhận xét & đề xuất"
                        className="w-full px-3 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white focus:border-[#39732D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#73786B] mb-1">
                        Tiêu đề hộp ghi chú chi tiết
                      </label>
                      <input
                        type="text"
                        value={editingSample.footnotesBoxTitle}
                        onChange={(e) => updateDraft({ footnotesBoxTitle: e.target.value })}
                        placeholder="Ghi chú chi tiết"
                        className="w-full px-3 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white focus:border-[#39732D] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#73786B] mb-1">
                        Dòng chữ chân trang bài viết
                      </label>
                      <input
                        type="text"
                        value={editingSample.footerNote}
                        onChange={(e) => updateDraft({ footerNote: e.target.value })}
                        placeholder={`${OFFICIAL_BRAND_NAME} — Writing Showcase`}
                        className="w-full px-3 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white focus:border-[#39732D] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 2. Flexible Criteria / Rubric Table Editor */}
            <section className="glass-surface rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[#E3E9D6]">
                <div>
                  <h2 className="text-lg sm:text-xl font-semibold text-[#39732D]">
                    2. Tiêu chí đánh giá &amp; Nhận xét
                  </h2>
                  {editingSample.showScores === false && (
                    <p className="text-xs text-[#73786B] mt-1">
                      Đang tắt hiển thị bảng điểm trên trang công khai. Bật lại ở mục 1 nếu muốn hiển thị.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateDraft({ scores: buildIeltsTemplate(), showScores: true })}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-medium border border-[#E3E9D6] bg-white/90 text-[#52574C] hover:border-[#39732D] hover:text-[#39732D] cursor-pointer"
                  >
                    Mẫu IELTS (TR/CC/LR/GRA)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraft({ scores: buildNguVanTemplate(), showScores: true })}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-medium border border-[#E3E9D6] bg-white/90 text-[#52574C] hover:border-[#39732D] hover:text-[#39732D] cursor-pointer"
                  >
                    Mẫu Ngữ văn
                  </button>
                  <button
                    type="button"
                    onClick={addScoreRow}
                    className="btn-glass inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm hàng</span>
                  </button>
                </div>
              </div>

              {editingSample.scores.length === 0 ? (
                <p className="text-xs text-[#73786B] py-4 text-center">
                  Chưa có tiêu chí nào. Nhấn <strong>Thêm hàng</strong> hoặc chọn mẫu nhanh IELTS / Ngữ văn ở trên.
                </p>
              ) : (
                <div className="space-y-4">
                  {editingSample.scores.map((row, idx) => (
                    <div
                      key={row.id}
                      className="rounded-2xl border border-[#E3E9D6] bg-white/80 p-4 grid grid-cols-1 md:grid-cols-[175px_115px_minmax(0,1fr)_auto] gap-3 items-start"
                    >
                      <div>
                        <label className="block text-[11px] text-[#73786B] mb-1">
                          Tiêu chí
                        </label>
                        <input
                          type="text"
                          value={row.criterion}
                          onChange={(e) => updateScoreRow(row.id, { criterion: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-xl text-sm font-medium bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#73786B] mb-1">
                          Điểm (tuỳ chọn)
                        </label>
                        <input
                          type="text"
                          value={row.bandScore}
                          onChange={(e) => updateScoreRow(row.id, { bandScore: e.target.value })}
                          placeholder="Để trống nếu không chấm"
                          className="w-full px-2.5 py-1.5 rounded-xl text-sm font-mono bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#73786B] mb-1">
                          Nhận xét chi tiết
                        </label>
                        <textarea
                          rows={2}
                          value={row.feedback}
                          onChange={(e) => updateScoreRow(row.id, { feedback: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-xl text-sm leading-relaxed bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                        />
                      </div>
                      <div className="flex md:flex-col items-center gap-1 pt-5">
                        <button
                          type="button"
                          aria-label="Lên trên"
                          onClick={() => moveScoreRow(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 text-[#73786B] hover:text-[#39732D] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Xuống dưới"
                          onClick={() => moveScoreRow(idx, 1)}
                          disabled={idx === editingSample.scores.length - 1}
                          className="p-1.5 text-[#73786B] hover:text-[#39732D] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Xóa hàng"
                          onClick={() => removeScoreRow(row.id)}
                          className="p-1.5 text-[#7F4949] hover:bg-[#F8F0EE] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. Tracked Essay Editor (with embedded collapsible Comment & Suggestion Sidebar) */}
            <section className="space-y-7">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-[#39732D] mb-4">
                  3. Nội dung bài viết &amp; Đánh dấu sửa lỗi
                </h2>
                <EssayEditor
                  sampleId={editingSample.id}
                  resetKey={editorResetKey}
                  annotatedDoc={editingSample.annotatedDoc}
                  originalContent={editingSample.originalContent}
                  comments={editingComments}
                  revisions={editingRevisions}
                  pendingRevisions={pendingRevisions}
                  suggestions={editingSuggestions}
                  defaultAuthor={user?.displayName || 'Từ Hoa Miên'}
                  ownerId={user.uid}
                  editorRef={editorHandleRef}
                  onDocChange={(nextDoc) => updateDraft({ annotatedDoc: nextDoc })}
                  onOriginalChange={(nextOriginal) =>
                    updateDraft({ originalContent: nextOriginal })
                  }
                  onRecordRevision={(rev) => {
                    setPendingRevisions((prev) => [rev, ...prev]);
                    setIsDirty(true);
                  }}
                  onSuggestionsChange={setEditingSuggestions}
                  onCreateCommentFromSelection={(selected, initialContent) =>
                    handleAddComment('anchored', selected, initialContent)
                  }
                  onUpdateComment={updateComment}
                  onDeleteComment={deleteComment}
                  onToggleResolveComment={handleToggleResolveComment}
                  onInvalidAnchorsChange={setInvalidAnchorIds}
                />
              </div>

              {/* 4. Preserved Comment Manager (collapsed by default so cards are not duplicated beside the Google Docs margin sidebar) */}
              <div className="glass-surface rounded-3xl p-5 sm:p-6">
                <div className={`flex flex-wrap items-center justify-between gap-3 ${showCommentManager ? 'pb-4 mb-4 border-b border-[#E3E9D6]' : ''}`}>
                  <div>
                    <h2 className="text-lg sm:text-xl font-semibold text-[#39732D]">
                      4. Quản lý nhận xét ({editingComments.length})
                    </h2>
                    <p className="text-[11px] text-[#73786B] mt-0.5">
                      {`${editingComments.filter((c) => c.status !== 'resolved').length} đang mở · ${editingComments.filter((c) => c.status === 'resolved').length} đã giải quyết · ${editingComments.filter((c) => c.commentType !== 'anchored').length} chung/ghi chú`}
                      {editingComments.some(
                        (c) =>
                          c.commentType !== 'general' &&
                          (invalidAnchorIds.has(c.id) || Boolean(c.anchorInvalid)),
                      )
                        ? ` · ${editingComments.filter((c) => c.commentType !== 'general' && (invalidAnchorIds.has(c.id) || Boolean(c.anchorInvalid))).length} mất neo`
                        : ''}
                      {' — Dùng chung dữ liệu với lề nhận xét bên phải.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleAddComment('general');
                        setShowCommentManager(true);
                      }}
                      className="btn-glass inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nhận xét chung</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleAddComment('footnote');
                        setShowCommentManager(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#B8DF70] bg-[#E5F2C7]/75 text-[#2B5922] hover:bg-[#E5F2C7] cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ghi chú [a]–[f]</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSortCommentsByEssay}
                      className="text-[11px] font-semibold text-[#39732D] hover:underline cursor-pointer px-2 py-1"
                    >
                      Sắp xếp
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCommentManager((v) => !v)}
                      className="btn-forest inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      {showCommentManager ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Thu gọn</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Quản lý chi tiết</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {showCommentManager && (editingComments.length === 0 ? (
                  <p className="text-xs text-[#73786B] py-8 text-center">
                    Chưa có nhận xét nào. Bôi đen chữ trong bài viết rồi bấm &ldquo;Thêm nhận xét&rdquo;, hoặc thêm nhận xét chung ở trên.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-h-[720px] overflow-y-auto pr-1">
                    {editingComments.map((cmt) => {
                      const isResolved = cmt.status === 'resolved';
                      const isAnchorBroken =
                        cmt.commentType !== 'general' &&
                        (invalidAnchorIds.has(cmt.id) || Boolean(cmt.anchorInvalid));
                      return (
                        <div
                          key={cmt.id}
                          className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                            isResolved
                              ? 'border-[#D9E0CD] bg-[#F6F8F1]/80 opacity-90'
                              : isAnchorBroken
                                ? 'border-[#E5B88E] bg-[#FFF8F1]/90'
                                : 'border-[#CBD8B4]/85 bg-white/85'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                value={cmt.commentType}
                                onChange={(e) =>
                                  updateComment(cmt.id, {
                                    commentType: e.target.value as CommentType,
                                  })
                                }
                                className="text-[11px] font-medium px-2.5 py-1 rounded-xl bg-white border border-[#E3E9D6] text-[#39732D] focus:outline-none"
                              >
                                <option value="anchored">Gắn với vị trí (Anchored)</option>
                                <option value="general">Nhận xét tổng quát (General)</option>
                                <option value="footnote">Ghi chú nhỏ [a]–[f]</option>
                              </select>
                              {isResolved && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[#E5F2C7] text-[#2B5922]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Đã giải quyết
                                </span>
                              )}
                              {isAnchorBroken && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[#FCEBD8] text-[#9A4E16]">
                                  <AlertCircle className="w-3 h-3" />
                                  Mất neo (cần gắn lại)
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {cmt.commentType !== 'general' && !isAnchorBroken && (
                                <button
                                  type="button"
                                  title="Nhảy tới vị trí nhận xét trong bài viết"
                                  onClick={() => editorHandleRef.current?.scrollToComment(cmt.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-medium border border-[#E3E9D6] text-[#39732D] bg-white hover:bg-[#F4F8EC] cursor-pointer"
                                >
                                  <ArrowUpRight className="w-3 h-3" />
                                  <span>Vị trí</span>
                                </button>
                              )}
                              <button
                                type="button"
                                title={
                                  isResolved
                                    ? 'Mở lại nhận xét'
                                    : 'Đánh dấu đã giải quyết'
                                }
                                onClick={() => handleToggleResolveComment(cmt)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-medium border cursor-pointer ${
                                  isResolved
                                    ? 'border-[#CBD8B4] text-[#52574C] bg-white hover:bg-[#F4F8EC]'
                                    : 'border-[#B8DF70] text-[#2B5922] bg-[#F2F9E4] hover:bg-[#E5F2C7]'
                                }`}
                              >
                                {isResolved ? (
                                  <>
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Mở lại</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Xong</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                title="Gắn vào vùng văn bản đang bôi đen trong bài viết"
                                onClick={() => handleReanchorComment(cmt)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-medium border border-[#B8DF70] text-[#39732D] bg-white hover:bg-[#E5F2C7]/65 cursor-pointer"
                              >
                                <Anchor className="w-3 h-3" />
                                <span>Gắn lại</span>
                              </button>
                              <button
                                type="button"
                                title="Xóa nhận xét"
                                onClick={() => deleteComment(cmt.id)}
                                className="p-1.5 text-[#7F4949] hover:bg-[#F8F0EE] rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={cmt.commentKey}
                              onChange={(e) => updateComment(cmt.id, { commentKey: e.target.value })}
                              placeholder="Mã ([a])"
                              className="px-2 py-1 text-[11px] font-mono bg-white border border-[#E3E9D6] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cmt.author}
                              onChange={(e) => updateComment(cmt.id, { author: e.target.value })}
                              placeholder="Tên người nhận xét"
                              className="px-2 py-1 text-[11px] bg-white border border-[#E3E9D6] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cmt.timestampLabel}
                              onChange={(e) => updateComment(cmt.id, { timestampLabel: e.target.value })}
                              placeholder="Thời gian"
                              className="px-2 py-1 text-[11px] font-mono bg-white border border-[#E3E9D6] focus:outline-none"
                            />
                          </div>

                          <textarea
                            rows={3}
                            value={cmt.content}
                            onChange={(e) => updateComment(cmt.id, { content: e.target.value })}
                            placeholder="Nội dung nhận xét..."
                            className="w-full px-2.5 py-2 text-xs leading-relaxed bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
                          />

                          <input
                            type="text"
                            value={cmt.quotedText}
                            onChange={(e) => updateComment(cmt.id, { quotedText: e.target.value })}
                            placeholder="Đoạn trích liên quan (nếu có)..."
                            className="w-full px-2.5 py-1.5 text-[11px] italic bg-white border border-[#E3E9D6] focus:outline-none"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={cmt.extraNote}
                              onChange={(e) => updateComment(cmt.id, { extraNote: e.target.value })}
                              placeholder="Ghi chú nối tiếp (tuỳ chọn)..."
                              className="px-2 py-1 text-[11px] bg-white border border-[#E3E9D6] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cmt.extraTimestamp}
                              onChange={(e) => updateComment(cmt.id, { extraTimestamp: e.target.value })}
                              placeholder="Thời gian ghi chú nối tiếp"
                              className="px-2 py-1 text-[11px] font-mono bg-white border border-[#E3E9D6] focus:outline-none"
                            />
                          </div>

                          <input
                            type="text"
                            value={cmt.sourceFootnote}
                            onChange={(e) => updateComment(cmt.id, { sourceFootnote: e.target.value })}
                            placeholder="Chú thích nội bộ (chỉ hiện trong xem trước)..."
                            className="w-full px-2.5 py-1 text-[11px] text-[#73786B] bg-[#F8F9ED] border border-[#E3E9D6] focus:outline-none"
                          />

                          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#82661A] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cmt.needsReview}
                              onChange={(e) => updateComment(cmt.id, { needsReview: e.target.checked })}
                              className="accent-[#82661A]"
                            />
                            <span>Đánh dấu cần kiểm tra vị trí (chỉ hiện trong Admin)</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          </main>
        )}
      </div>
    );
  }

  // Sample Library & Category Management View
  return (
    <main className="max-w-[1160px] mx-auto px-5 sm:px-8 pt-9 sm:pt-11 pb-20 page-reveal">
      <div className="glass-surface rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-7">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#39732D] mb-2">
            Quản lý nội dung đa cổng
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#39732D]">
            {`Thư viện ${OFFICIAL_BRAND_NAME}`}
          </h1>
          <p className="text-xs text-[#73786B] mt-2">
            {`Đang đăng nhập: ${user.email}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={pdfFileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={handlePdfFileSelected}
          />
          <button
            type="button"
            disabled={parsingPdf || importingPdf}
            onClick={handleTriggerPdfPicker}
            className="btn-forest inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {parsingPdf || importingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>
              {parsingPdf
                ? 'Đang đọc PDF...'
                : importingPdf
                  ? 'Đang nhập PDF...'
                  : 'Nhập bài mẫu PDF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleCreateNew('ielts')}
            className="btn-spring inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Tạo bài IELTS</span>
          </button>
          <button
            type="button"
            onClick={() => handleCreateNew('ngu-van')}
            className="btn-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Tạo bài Ngữ văn</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCategoryManager((v) => !v)}
            className="btn-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Danh mục</span>
          </button>
          <button
            type="button"
            disabled={exportingBackup || samples.length === 0}
            onClick={handleExportBackup}
            className="btn-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingBackup ? 'Đang xuất...' : 'Sao lưu JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            className="btn-glass inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* Category Manager Panel */}
      {showCategoryManager && (
        <section className="glass-surface rounded-3xl p-6 mb-7 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-[#E3E9D6] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#39732D]">
                Quản lý danh mục theo cổng chuyên môn
              </h2>
              <p className="text-xs text-[#73786B]">
                Các danh mục này tự động xuất hiện trong bộ lọc của từng cổng IELTS Writing hoặc Ngữ văn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCategoryManager(false)}
              className="p-1.5 rounded-xl text-[#73786B] hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={newCatDomain}
              onChange={(e) => setNewCatDomain(e.target.value as SampleDomain)}
              className="px-3 py-2 rounded-xl text-xs bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
            >
              <option value="ielts">{DOMAIN_LABELS.ielts}</option>
              <option value="ngu-van">{DOMAIN_LABELS['ngu-van']}</option>
            </select>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Tên danh mục mới (vd: Process Diagram, So sánh tác phẩm)..."
              className="flex-1 px-3 py-2 rounded-xl text-xs bg-white border border-[#E3E9D6] focus:border-[#39732D] focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingCategory || !newCatName.trim()}
              className="btn-forest px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {savingCategory ? 'Đang thêm...' : 'Thêm danh mục'}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['ielts', 'ngu-van'] as const).map((dom) => {
              const items = categories.filter((c) => c.domain === dom);
              return (
                <div
                  key={dom}
                  className="rounded-2xl border border-[#E3E9D6] bg-white/80 p-4 space-y-2.5"
                >
                  <p className="text-xs font-semibold text-[#39732D]">
                    {DOMAIN_LABELS[dom]}
                  </p>
                  {items.length === 0 ? (
                    <p className="text-xs text-[#73786B]">
                      Chưa tạo danh mục riêng (đang lấy theo dữ liệu các bài viết hiện có).
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {items.map((cat) => (
                        <li
                          key={cat.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[#E3E9D6]/60 last:border-b-0"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span
                              className={`font-medium truncate ${
                                cat.isVisible === false
                                  ? 'text-[#73786B] line-through'
                                  : 'text-[#30342B]'
                              }`}
                            >
                              {cat.name}
                            </span>
                            {cat.isVisible === false && (
                              <span className="text-[10px] text-[#73786B]">Đang ẩn</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleCategoryVisibility(cat)}
                              className="p-1 text-[#52574C] hover:bg-[#E5F2C7]/60 rounded-lg cursor-pointer"
                              title={
                                cat.isVisible === false
                                  ? 'Hiện danh mục trên bộ lọc công khai'
                                  : 'Ẩn danh mục khỏi bộ lọc công khai'
                              }
                            >
                              {cat.isVisible === false ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="p-1 text-[#854646] hover:bg-[#FAF0EE] rounded-lg cursor-pointer"
                              title="Xóa danh mục"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {actionError && (
        <div className="mb-6 bg-[#FAF0EE] border border-[#E4CECA] rounded-2xl text-[#854646] px-4 py-3 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
      {toastMessage && (
        <div className="mb-6 note-botanical rounded-2xl text-[#2B5922] px-4 py-3 text-xs font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {parsingPdf && (
        <div className="mb-6 note-botanical rounded-2xl px-5 py-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#2B5922]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#39732D]" />
              <span>{pdfParseStage || 'Đang phân tích tệp PDF...'}</span>
            </span>
            <span className="font-mono tabular-nums">{`${pdfParsePercent}%`}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/80 overflow-hidden">
            <div
              className="h-full bg-[#39732D] transition-all duration-200 ease-out"
              style={{ width: `${Math.min(100, Math.max(5, pdfParsePercent))}%` }}
            />
          </div>
        </div>
      )}

      {/* Search & Multi-Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'ielts', 'ngu-van'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDomainFilter(tab)}
              className={`px-4 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                domainFilter === tab
                  ? 'bg-[#39732D] text-white'
                  : 'bg-white/80 text-[#52574C] border border-[#DCE5CD] hover:border-[#39732D]'
              }`}
            >
              {tab === 'all' ? 'Tất cả' : DOMAIN_LABELS[tab]}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#73786B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên bài, danh mục, từ khóa..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-white/90 border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none"
            />
          </div>
          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SampleStatus)}
            className="px-3 py-1.5 rounded-xl text-xs bg-white/90 border border-[#DCE5CD] focus:border-[#39732D] focus:outline-none"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="published">Đã xuất bản</option>
            <option value="draft">Bản nháp</option>
            <option value="hidden">Đang ẩn</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setDomainFilter('all');
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#73786B] bg-white/80 border border-[#DCE5CD] hover:border-[#30342B] cursor-pointer whitespace-nowrap"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {!loadingList && samples.length > 0 && (
        <p className="text-[11px] text-[#73786B] mb-3 px-1">
          {`Hiển thị ${visibleSamples.length} / ${samples.length} bài mẫu`}
        </p>
      )}

      {loadingList ? (
        <div className="glass-surface rounded-3xl p-8 text-sm text-[#73786B]">
          Đang tải danh sách bài viết...
        </div>
      ) : visibleSamples.length === 0 ? (
        <div className="glass-surface rounded-3xl p-12 text-center">
          <p className="text-xl font-semibold text-[#39732D] mb-2">
            {hasActiveFilters
              ? 'Không tìm thấy bài mẫu phù hợp với bộ lọc'
              : 'Chưa có bài viết nào trong thư viện'}
          </p>
          <p className="text-sm text-[#73786B] mb-5">
            {hasActiveFilters
              ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc hiện tại.'
              : 'Nhấn "Nhập bài mẫu PDF" hoặc tạo bài viết mới ở thanh công cụ phía trên.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setDomainFilter('all');
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="btn-glass px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Xóa toàn bộ bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div className="glass-surface rounded-3xl divide-y divide-[#E3E9D6] overflow-hidden">
          {visibleSamples.map((s) => {
            const realIdx = samples.findIndex((item) => item.id === s.id);
            const domain = resolveSampleDomain(s);
            const domainLabel = DOMAIN_LABELS[domain];
            const categoryLabel = resolveCategoryLabel(s);
            const hasScore = shouldShowScores(s) && Boolean((s.overallScore || '').trim());
            const hasDraft = pendingDraftIds.has(s.id);
            const createdLabel = formatVietnamDate(s.createdAt) || 'Đang cập nhật';
            return (
              <div
                key={s.id}
                className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/60 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#73786B] mb-1.5">
                    <span className="font-mono tabular-nums">{`#${realIdx + 1}`}</span>
                    <span aria-hidden="true">·</span>
                    <span>{`${domainLabel} · ${categoryLabel}`}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{`Tạo ${createdLabel}`}</span>
                    {hasScore && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#39732D] tabular-nums">
                          {domain === 'ielts' ? `Band ${s.overallScore}` : s.overallScore}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${STATUS_META[s.status].colorClass}`}>
                      {STATUS_META[s.status].label}
                    </span>
                    {s.isFeatured && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#82661A]">Nổi bật</span>
                      </>
                    )}
                    {hasDraft && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#82661A]">
                          Có bản nháp chưa xuất bản
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-[#30342B] truncate">
                    {s.title}
                  </h3>
                  <p className="text-[11px] font-mono text-[#73786B] truncate mt-0.5">
                    {getSamplePath(s)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    title={s.isFeatured ? 'Gỡ nổi bật' : 'Đánh dấu bài nổi bật'}
                    onClick={() => handleToggleFeaturedQuick(s)}
                    className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                      s.isFeatured
                        ? 'bg-[#F0F5BD] border-[#82661A]/50 text-[#82661A]'
                        : 'bg-white/80 border-[#E3E9D6] text-[#73786B] hover:border-[#82661A]'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${s.isFeatured ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    title="Đưa lên"
                    disabled={realIdx <= 0}
                    onClick={() => handleMoveSample(realIdx, -1)}
                    className="p-2 rounded-xl border border-[#E3E9D6] bg-white/80 text-[#73786B] hover:border-[#39732D] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Đưa xuống"
                    disabled={realIdx >= samples.length - 1}
                    onClick={() => handleMoveSample(realIdx, 1)}
                    className="p-2 rounded-xl border border-[#E3E9D6] bg-white/80 text-[#73786B] hover:border-[#39732D] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    title="Xem trước bài mẫu"
                    onClick={() => handleOpenEdit(s.id, false, 'preview')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white/80 text-[#39732D] hover:border-[#39732D] cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Xem trước</span>
                  </button>

                  {s.status !== 'published' ? (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(s, 'published')}
                      className="btn-glass px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Xuất bản
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(s, 'hidden')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs border border-[#E3E9D6] bg-white/80 text-[#73786B] hover:border-[#30342B] cursor-pointer whitespace-nowrap"
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>Ẩn</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenEdit(s.id)}
                    className="btn-forest px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Chỉnh sửa
                  </button>

                  <button
                    type="button"
                    title="Xóa bài viết"
                    onClick={() => setConfirmDeleteId(s.id)}
                    className="p-2 rounded-xl border border-[#E3E9D6] bg-white/80 text-[#854646] hover:bg-[#FAF0EE] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PDF Import Preview & Confirmation Modal */}
      {pendingPdfDraft && (
        <PdfImportModal
          parsed={pendingPdfDraft.parsed}
          duplicates={pendingPdfDraft.duplicates}
          existingSamples={samples}
          categories={categories}
          importing={importingPdf}
          progressStage={pdfImportStage}
          progressPercent={pdfImportPercent}
          errorMessage={pdfImportError}
          onCancel={() => {
            if (!importingPdf) {
              setPendingPdfDraft(null);
              setPdfImportError(null);
            }
          }}
          onOpenExisting={(existingId) => {
            setPendingPdfDraft(null);
            setPdfImportError(null);
            handleOpenEdit(existingId);
          }}
          onConfirm={handleConfirmPdfImport}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 bg-[#30342B]/40 backdrop-blur-[2px] flex items-center justify-center p-5"
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="glass-paper rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-semibold text-[#30342B] mb-2">
              Xác nhận xóa bài viết?
            </h3>
            <p className="text-sm text-[#73786B] leading-relaxed mb-6">
              Hành động này sẽ xóa vĩnh viễn bài viết cùng toàn bộ nhận xét, bản nháp và lịch sử sửa lỗi liên quan.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="btn-glass px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#854646] text-white hover:bg-[#6E3939] cursor-pointer"
              >
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {showVersionModal && (
        <VersionHistoryModal
          versions={versionsList}
          loading={loadingVersions}
          creatingSnapshot={creatingSnapshot}
          onClose={() => setShowVersionModal(false)}
          onCreateManualSnapshot={handleCreateManualSnapshot}
          onPreviewVersion={handlePreviewVersion}
          onRestoreVersion={handleRestoreVersion}
        />
      )}
    </main>
  );
};
