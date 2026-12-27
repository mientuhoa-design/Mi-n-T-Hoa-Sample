export type SampleDomain = 'ielts' | 'ngu-van';
export type SampleDiscipline = 'ielts' | 'literature';
export type TaskType = 'Task 1' | 'Task 2' | 'Other';
export type SampleStatus = 'draft' | 'published' | 'hidden';
export type CommentType = 'general' | 'anchored' | 'footnote';
export type RevisionType = 'insert' | 'delete' | 'replace' | 'highlight' | 'note';
export type EditorMode = 'editing' | 'suggesting';
export type SuggestionType = 'insertion' | 'deletion';
export type SuggestionStatus = 'pending' | 'accepted' | 'rejected';
export type CommentStatus = 'open' | 'resolved';

export const OFFICIAL_BRAND_NAME = 'Miền Từ Hoa';
export const OFFICIAL_TAGLINE = 'Để ngôn từ nở hoa, để tư duy vươn xa.';

export const PORTAL_ASSETS = {
  ielts: '/assets/aistudio/image_f610815f.png',
  'ngu-van':
    '/assets/aistudio/___Xanh_L__Tr_ng_T_i_Gi_n_V_n_H_c_Vi_t_Nam_B_i_Thuy_t_Tr_nh__1__1c447298.jpg',
} as const;

export interface PortalImageMeta {
  src: string;
  alt: string;
  width: number;
  height: number;
  bgClass: string;
  paddingClass: string;
  imgClass: string;
  heroImgClass?: string;
}

export const PORTAL_IMAGE_META: Record<SampleDomain, PortalImageMeta> = {
  ielts: {
    src: PORTAL_ASSETS.ielts,
    alt: 'IELTS — English for International Opportunity',
    width: 778,
    height: 293,
    bgClass: 'bg-white',
    paddingClass: 'p-10 sm:p-12',
    imgClass: 'w-full h-full object-contain object-center block',
  },
  'ngu-van': {
    src: PORTAL_ASSETS['ngu-van'],
    alt: 'Banner minh họa Ngữ văn — Miền Từ Hoa',
    width: 1920,
    height: 1080,
    bgClass: 'bg-[#fdfcf4]',
    paddingClass: '',
    imgClass: 'w-full h-full object-contain object-center block',
    heroImgClass: 'absolute inset-0 w-full h-full object-cover object-[12%_center] block',
  },
};

export const DOMAIN_LABELS: Record<SampleDomain, string> = {
  ielts: 'IELTS Writing',
  'ngu-van': 'Ngữ văn',
};

export const DOMAIN_SLUGS: Record<SampleDomain, string> = {
  ielts: 'ielts-writing',
  'ngu-van': 'ngu-van',
};

export const CATEGORY_PRESETS: Record<SampleDomain, string[]> = {
  ielts: ['Writing Task 2', 'Writing Task 1', 'Essay chuyên sâu'],
  'ngu-van': [
    'Nghị luận xã hội',
    'Nghị luận văn học',
    'Phân tích tác phẩm',
    'Cảm nhận văn học',
  ],
};

export interface SampleCategory {
  id: string;
  domain: SampleDomain;
  name: string;
  slug: string;
  displayOrder: number;
  /** Admin controls whether an empty category may appear publicly. Defaults to true when omitted. */
  isVisible?: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScoreItem {
  id: string;
  criterion: string;
  bandScore: string;
  feedback: string;
  displayOrder: number;
}

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: TiptapMark[];
  content?: TiptapNode[];
}

export interface TiptapDoc {
  type: 'doc';
  content: TiptapNode[];
}

export interface SampleComment {
  id: string;
  sampleId: string;
  commentKey: string;
  commentType: CommentType;
  quotedText: string;
  content: string;
  extraNote: string;
  extraTimestamp: string;
  sourceFootnote: string;
  author: string;
  timestampLabel: string;
  sortOrder: number;
  needsReview: boolean;
  /** Optional backward-compatible resolve status (defaults to 'open' when absent). */
  status?: CommentStatus;
  resolvedAt?: string;
  resolvedBy?: string;
  /** Flagged when an anchored comment's text range was deleted or detached. */
  anchorInvalid?: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SampleRevision {
  id: string;
  sampleId: string;
  revisionType: RevisionType;
  originalText: string;
  suggestedText: string;
  anchorId: string;
  note: string;
  ownerId: string;
  createdAt?: unknown;
}

export interface SampleSuggestion {
  id: string;
  sampleId: string;
  suggestionType: SuggestionType;
  originalText: string;
  suggestedText: string;
  author: string;
  status: SuggestionStatus;
  /** Links paired insertion + deletion operations created by one replacement. */
  groupId: string;
  resolvedAt?: string;
  resolvedBy?: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SampleDocument {
  id: string;
  title: string;
  slug: string;
  /** Subject area; maps to discipline ('ielts' -> 'ielts', 'ngu-van' -> 'literature'). */
  domain?: SampleDomain;
  /** Flexible discipline alias retained for schema clarity. */
  discipline?: SampleDiscipline;
  /** Flexible article/prompt type (e.g., Task 1, Task 2, Nghị luận xã hội, Nghị luận văn học). */
  categoryLabel?: string;
  /** Retained for backward compatibility with older records and rules. */
  taskType: TaskType;
  shortDescription: string;
  subtitle: string;
  promptLabel: string;
  prompt: string;
  /** Optional overall summary note independent of criterion scores. */
  overallSummary?: string;
  /** Controls whether score summary tiles and rubric table render publicly. */
  showScores?: boolean;
  overallScore: string;
  status: SampleStatus;
  displayOrder: number;
  /** Admin-controlled general featured flag. Never auto-fallback to first record. */
  isFeatured?: boolean;
  /** Explicitly feature on Brand Homepage (falls back to isFeatured if undefined). */
  featuredOnHome?: boolean;
  /** Explicitly feature as lead item inside its Specialized Portal (falls back to isFeatured if undefined). */
  featuredInPortal?: boolean;
  /** Optional ordering index for secondary featured cards (lower appears first). */
  featuredSecondaryOrder?: number;
  /** Optional topic tags for Advanced Sample Discovery (max 15). */
  topicTags?: string[];
  /** Optional cover artwork URL (HTTPS or resized data URL uploaded in Admin). */
  coverImage?: string;
  /** Prior published slugs preserved for automatic old-URL redirect. */
  previousSlugs?: string[];
  /** Timestamp set when published for chronological sorting & optional display date. */
  publishedAt?: unknown;
  showCommentAuthor: boolean;
  showCommentTimestamp: boolean;
  hasReviewGaps: boolean;
  reviewGapNote: string;
  essaySectionTitle: string;
  commentsSectionTitle: string;
  footnotesBoxTitle: string;
  footerNote: string;
  scores: ScoreItem[];
  originalContent: string;
  annotatedDoc: TiptapDoc;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  /** True only when viewing the bundled sample before first save into Firestore. */
  isLocalSeedPreview?: boolean;
}

export interface SampleWithComments extends SampleDocument {
  comments: SampleComment[];
  revisions?: SampleRevision[];
  suggestions?: SampleSuggestion[];
  /** True when admin has saved draft edits without overwriting the live published record. */
  hasPendingDraft?: boolean;
}

export interface DraftBundle {
  sampleId: string;
  data: Omit<SampleDocument, 'id' | 'createdAt' | 'updatedAt' | 'isLocalSeedPreview'>;
  comments: SampleComment[];
  pendingRevisions: Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[];
  suggestions?: SampleSuggestion[];
  ownerId: string;
  updatedAt?: unknown;
}

export type VersionTrigger = 'publish' | 'save-draft' | 'restore-backup' | 'manual';

export interface SampleVersion {
  id: string;
  sampleId: string;
  versionLabel: string;
  trigger: VersionTrigger;
  changeSummary: string;
  sampleData: Omit<SampleDocument, 'id' | 'createdAt' | 'updatedAt' | 'isLocalSeedPreview'>;
  commentsSnapshot: SampleComment[];
  ownerId: string;
  createdAt?: unknown;
}

export function resolveSampleDomain(
  sample: Pick<SampleDocument, 'domain' | 'discipline'>,
): SampleDomain {
  if (sample.domain === 'ngu-van' || sample.discipline === 'literature') {
    return 'ngu-van';
  }
  return 'ielts';
}

export function domainToDiscipline(domain: SampleDomain): SampleDiscipline {
  return domain === 'ngu-van' ? 'literature' : 'ielts';
}

export function resolveCategoryLabel(
  sample: Pick<SampleDocument, 'domain' | 'discipline' | 'categoryLabel' | 'taskType'>,
): string {
  const custom = (sample.categoryLabel || '').trim();
  if (custom) return custom;
  if (resolveSampleDomain(sample) === 'ngu-van') return 'Ngữ văn';
  if (sample.taskType === 'Task 1') return 'Task 1';
  if (sample.taskType === 'Task 2') return 'Task 2';
  return 'Bài viết';
}

export function shouldShowScores(
  sample: Pick<SampleDocument, 'showScores' | 'scores'>,
): boolean {
  if (sample.showScores === false) return false;
  return Array.isArray(sample.scores) && sample.scores.length > 0;
}

export function getPortalPath(domain: SampleDomain): string {
  return domain === 'ngu-van' ? '/ngu-van' : '/ielts-writing';
}

export function getGalleryPath(domain: SampleDomain): string {
  return `${getPortalPath(domain)}/samples`;
}

export function getSamplePath(sample: Pick<SampleDocument, 'id' | 'slug' | 'domain' | 'discipline'>): string {
  const domain = resolveSampleDomain(sample);
  return `${getGalleryPath(domain)}/${encodeURIComponent(sample.slug || sample.id)}`;
}

export function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export function formatVietnamDate(val: unknown): string {
  const ms = extractTimestampMs(val);
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function isSafeImageSrc(src: string | undefined): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (/^https:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) return true;
  return false;
}

/** Strictly honors admin choice: never auto-picks first sample. */
export function isSampleFeaturedOnHome(
  sample: Pick<SampleDocument, 'featuredOnHome' | 'isFeatured'>,
): boolean {
  if (typeof sample.featuredOnHome === 'boolean') return sample.featuredOnHome;
  return sample.isFeatured === true;
}

/** Strictly honors admin choice for portal lead/featured section. */
export function isSampleFeaturedInPortal(
  sample: Pick<SampleDocument, 'featuredInPortal' | 'isFeatured'>,
): boolean {
  if (typeof sample.featuredInPortal === 'boolean') return sample.featuredInPortal;
  return sample.isFeatured === true;
}

/**
 * Parses a numeric score for IELTS band filtering/sorting.
 * Ranges like "7.0 - 7.5" resolve to their midpoint (7.25).
 * Returns null if the score cannot be safely compared numerically.
 */
export function parseNumericScore(score: string | undefined): number | null {
  if (!score) return null;
  const clean = score.replace(',', '.').trim();
  const rangeMatch = clean.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) return (a + b) / 2;
  }
  const singleMatch = clean.match(/^(\d+(?:\.\d+)?)$/);
  if (singleMatch) {
    const n = Number(singleMatch[1]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function sortFeaturedSamples(samples: SampleDocument[]): SampleDocument[] {
  return [...samples].sort((a, b) => {
    const ao = typeof a.featuredSecondaryOrder === 'number' && a.featuredSecondaryOrder > 0 ? a.featuredSecondaryOrder : 9999;
    const bo = typeof b.featuredSecondaryOrder === 'number' && b.featuredSecondaryOrder > 0 ? b.featuredSecondaryOrder : 9999;
    if (ao !== bo) return ao - bo;
    return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  });
}
