import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  PDF_SAMPLE_COMMENTS,
  PDF_SAMPLE_DOCUMENT,
  PDF_SAMPLE_REVISIONS,
} from '../data/pdfSampleSeed.ts';
import {
  domainToDiscipline,
  extractTimestampMs,
  resolveCategoryLabel,
  resolveSampleDomain,
  type DraftBundle,
  type SampleCategory,
  type SampleComment,
  type SampleDocument,
  type SampleDomain,
  type SampleRevision,
  type SampleStatus,
  type SampleSuggestion,
  type SampleVersion,
  type SampleWithComments,
  type VersionTrigger,
} from '../types.ts';
import {
  generateSafeId,
  normalizeTiptapDoc,
  slugifyVietnamese,
  stripUndefined,
} from './docUtils.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

function normalizeLoadedSample(id: string, raw: Record<string, unknown>): SampleDocument {
  const base = raw as Omit<SampleDocument, 'id'>;
  const domain = resolveSampleDomain(base);
  const discipline = domainToDiscipline(domain);
  const categoryLabel = resolveCategoryLabel({ ...base, domain, discipline });
  const showScores =
    typeof base.showScores === 'boolean'
      ? base.showScores
      : Array.isArray(base.scores) && base.scores.length > 0;
  return {
    ...base,
    id,
    domain,
    discipline,
    categoryLabel,
    overallSummary: typeof base.overallSummary === 'string' ? base.overallSummary : '',
    showScores,
    isFeatured: Boolean(base.isFeatured),
    featuredOnHome:
      typeof base.featuredOnHome === 'boolean' ? base.featuredOnHome : undefined,
    featuredInPortal:
      typeof base.featuredInPortal === 'boolean' ? base.featuredInPortal : undefined,
    featuredSecondaryOrder:
      typeof base.featuredSecondaryOrder === 'number'
        ? base.featuredSecondaryOrder
        : undefined,
    topicTags: Array.isArray(base.topicTags)
      ? base.topicTags
          .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
          .map((t) => t.trim())
      : [],
    coverImage: typeof base.coverImage === 'string' ? base.coverImage : '',
    previousSlugs: Array.isArray(base.previousSlugs)
      ? base.previousSlugs.filter((s): s is string => typeof s === 'string' && Boolean(s))
      : [],
    scores: Array.isArray(base.scores) ? base.scores : [],
  };
}

function sanitizeSamplePayload(
  sample: SampleDocument,
  ownerId: string,
  options?: { setPublishedNow?: boolean; preservePreviousSlugs?: string[] },
) {
  const cleanTitle = (sample.title || 'Bài viết mẫu mới').trim().slice(0, 200);
  const cleanSlug = slugifyVietnamese(sample.slug || cleanTitle);
  const domain = resolveSampleDomain(sample);
  const discipline = domainToDiscipline(domain);
  const categoryLabel = (
    sample.categoryLabel || resolveCategoryLabel({ ...sample, domain, discipline })
  )
    .trim()
    .slice(0, 120);
  const taskType =
    sample.taskType === 'Task 1' || sample.taskType === 'Task 2'
      ? sample.taskType
      : 'Other';
  const cleanScores = (sample.scores || []).slice(0, 12).map((s, idx) => ({
    id: (s.id || generateSafeId('score')).slice(0, 100),
    criterion: (s.criterion || '').slice(0, 120),
    bandScore: (s.bandScore || '').slice(0, 40),
    feedback: (s.feedback || '').slice(0, 4000),
    displayOrder: typeof s.displayOrder === 'number' ? s.displayOrder : idx + 1,
  }));

  const prevSlugSet = new Set<string>(options?.preservePreviousSlugs ?? sample.previousSlugs ?? []);
  prevSlugSet.delete(cleanSlug);
  const previousSlugs = Array.from(prevSlugSet).filter(Boolean).slice(-30);

  const payload: Record<string, unknown> = {
    title: cleanTitle,
    slug: cleanSlug,
    domain,
    discipline,
    categoryLabel,
    taskType,
    shortDescription: (sample.shortDescription || '').slice(0, 500),
    subtitle: (sample.subtitle || '').slice(0, 300),
    promptLabel: (sample.promptLabel || 'Đề bài').slice(0, 120),
    prompt: (sample.prompt || '').slice(0, 4000),
    overallSummary: (sample.overallSummary || '').slice(0, 4000),
    showScores: sample.showScores !== false,
    overallScore: (sample.overallScore || '').trim().slice(0, 40),
    status:
      sample.status === 'published' || sample.status === 'hidden'
        ? sample.status
        : 'draft',
    displayOrder: typeof sample.displayOrder === 'number' ? sample.displayOrder : 1,
    isFeatured: Boolean(sample.isFeatured),
    featuredOnHome:
      typeof sample.featuredOnHome === 'boolean' ? sample.featuredOnHome : undefined,
    featuredInPortal:
      typeof sample.featuredInPortal === 'boolean' ? sample.featuredInPortal : undefined,
    featuredSecondaryOrder:
      typeof sample.featuredSecondaryOrder === 'number' &&
      Number.isFinite(sample.featuredSecondaryOrder)
        ? sample.featuredSecondaryOrder
        : undefined,
    topicTags: Array.from(
      new Set(
        (sample.topicTags || [])
          .map((t) => t.trim().slice(0, 60))
          .filter(Boolean),
      ),
    ).slice(0, 15),
    coverImage: (sample.coverImage || '').trim().slice(0, 600000),
    previousSlugs,
    showCommentAuthor: Boolean(sample.showCommentAuthor),
    showCommentTimestamp: Boolean(sample.showCommentTimestamp),
    hasReviewGaps: Boolean(sample.hasReviewGaps),
    reviewGapNote: (sample.reviewGapNote || '').slice(0, 2500),
    essaySectionTitle: (sample.essaySectionTitle || '').slice(0, 200),
    commentsSectionTitle: (sample.commentsSectionTitle || '').slice(0, 200),
    footnotesBoxTitle: (sample.footnotesBoxTitle || '').slice(0, 200),
    footerNote: (sample.footerNote || '').slice(0, 300),
    scores: cleanScores,
    originalContent: (sample.originalContent || '').slice(0, 30000),
    annotatedDoc: normalizeTiptapDoc(sample.annotatedDoc),
    ownerId: ownerId.slice(0, 128),
  };

  const cleaned = stripUndefined(payload);
  if (options?.setPublishedNow) {
    cleaned.publishedAt = serverTimestamp();
  }

  return cleaned;
}

function sanitizeCommentPayload(
  comment: SampleComment,
  sampleId: string,
  ownerId: string,
) {
  const payload: Record<string, unknown> = {
    sampleId,
    commentKey: (comment.commentKey || '').slice(0, 40),
    commentType:
      comment.commentType === 'general' || comment.commentType === 'footnote'
        ? comment.commentType
        : 'anchored',
    quotedText: (comment.quotedText || '').slice(0, 1000),
    content: (comment.content || 'Nhận xét mới').slice(0, 5000),
    extraNote: (comment.extraNote || '').slice(0, 1000),
    extraTimestamp: (comment.extraTimestamp || '').slice(0, 80),
    sourceFootnote: (comment.sourceFootnote || '').slice(0, 300),
    author: (comment.author || '').slice(0, 120),
    timestampLabel: (comment.timestampLabel || '').slice(0, 80),
    sortOrder: typeof comment.sortOrder === 'number' ? comment.sortOrder : 1,
    needsReview: Boolean(comment.needsReview),
    ownerId: ownerId.slice(0, 128),
  };
  if (comment.status === 'resolved' || comment.status === 'open') {
    payload.status = comment.status;
  }
  if (typeof comment.resolvedAt === 'string' && comment.resolvedAt) {
    payload.resolvedAt = comment.resolvedAt.slice(0, 80);
  }
  if (typeof comment.resolvedBy === 'string' && comment.resolvedBy) {
    payload.resolvedBy = comment.resolvedBy.slice(0, 120);
  }
  if (typeof comment.anchorInvalid === 'boolean') {
    payload.anchorInvalid = comment.anchorInvalid;
  }
  return stripUndefined(payload);
}

function sanitizeSuggestionPayload(
  suggestion: SampleSuggestion,
  sampleId: string,
  ownerId: string,
) {
  const payload: Record<string, unknown> = {
    sampleId,
    suggestionType:
      suggestion.suggestionType === 'deletion' ? 'deletion' : 'insertion',
    originalText: (suggestion.originalText || '').slice(0, 5000),
    suggestedText: (suggestion.suggestedText || '').slice(0, 5000),
    author: (suggestion.author || '').slice(0, 120),
    status:
      suggestion.status === 'accepted' || suggestion.status === 'rejected'
        ? suggestion.status
        : 'pending',
    groupId: (suggestion.groupId || '').slice(0, 128),
    ownerId: ownerId.slice(0, 128),
  };
  if (typeof suggestion.resolvedAt === 'string' && suggestion.resolvedAt) {
    payload.resolvedAt = suggestion.resolvedAt.slice(0, 80);
  }
  if (typeof suggestion.resolvedBy === 'string' && suggestion.resolvedBy) {
    payload.resolvedBy = suggestion.resolvedBy.slice(0, 120);
  }
  return stripUndefined(payload);
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean,
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublishedSamples(): Promise<SampleDocument[]> {
  const path = 'samples';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100),
    );
    const snap = await getDocs(q);
    const list: SampleDocument[] = snap.docs.map((d) =>
      normalizeLoadedSample(d.id, d.data() as Record<string, unknown>),
    );
    return list.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSamplesAdmin(): Promise<SampleDocument[]> {
  const path = 'samples';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    const list: SampleDocument[] = snap.docs.map((d) =>
      normalizeLoadedSample(d.id, d.data() as Record<string, unknown>),
    );
    return list.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/* ==================== Dynamic Categories ==================== */

export async function fetchCategories(): Promise<SampleCategory[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const list: SampleCategory[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<SampleCategory, 'id'>),
      id: d.id,
    }));
    return list.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  } catch (error) {
    console.warn('Could not fetch custom categories:', error);
    return [];
  }
}

export async function saveCategory(
  category: Omit<SampleCategory, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
  ownerId: string,
): Promise<SampleCategory> {
  const isNew = !category.id;
  const id = category.id || generateSafeId('cat');
  const cleanName = category.name.trim().slice(0, 120);
  const cleanSlug = slugifyVietnamese(category.slug || cleanName);
  const ref = doc(db, 'categories', id);
  try {
    const isVisible = category.isVisible !== false;
    if (isNew) {
      await setDoc(ref, {
        domain: category.domain,
        name: cleanName,
        slug: cleanSlug,
        displayOrder: category.displayOrder,
        isVisible,
        ownerId: ownerId.slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        domain: category.domain,
        name: cleanName,
        slug: cleanSlug,
        displayOrder: category.displayOrder,
        isVisible,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id,
      domain: category.domain,
      name: cleanName,
      slug: cleanSlug,
      displayOrder: category.displayOrder,
      isVisible,
      ownerId,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `categories/${id}`,
    );
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==================== Isolated Drafts ==================== */

export async function fetchDraftSampleIdsAdmin(): Promise<Set<string>> {
  const path = 'sampleDrafts';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    console.warn('Could not fetch pending draft list:', error);
    return new Set();
  }
}

export async function fetchSampleDraft(sampleId: string): Promise<DraftBundle | null> {
  const path = `sampleDrafts/${sampleId}`;
  try {
    const snap = await getDoc(doc(db, 'sampleDrafts', sampleId));
    if (!snap.exists()) return null;
    return snap.data() as DraftBundle;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSampleDraftIsolated(
  sample: SampleDocument,
  comments: SampleComment[],
  pendingRevisions: Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[],
  ownerId: string,
  suggestions?: SampleSuggestion[],
): Promise<void> {
  const sampleId = sample.id;
  const draftRef = doc(db, 'sampleDrafts', sampleId);
  const existingDraft = await getDoc(draftRef);
  const payloadData = sanitizeSamplePayload(sample, ownerId);
  const cleanComments = comments.slice(0, 200).map((cmt, idx) => ({
    ...sanitizeCommentPayload(
      { ...cmt, id: cmt.id || generateSafeId('cmt'), sortOrder: idx + 1 },
      sampleId,
      ownerId,
    ),
    id: (cmt.id || generateSafeId('cmt')).slice(0, 128),
  }));
  const cleanRevs = pendingRevisions.slice(0, 200).map((rev) => ({
    revisionType: rev.revisionType,
    originalText: (rev.originalText || '').slice(0, 3000),
    suggestedText: (rev.suggestedText || '').slice(0, 3000),
    anchorId: (rev.anchorId || '').slice(0, 128),
    note: (rev.note || '').slice(0, 1000),
  }));
  const cleanSuggestions = Array.isArray(suggestions)
    ? suggestions.slice(0, 400).map((sug) => {
        const sugId = (sug.id && /^[a-zA-Z0-9_-]+$/.test(sug.id)
          ? sug.id
          : generateSafeId('sug')
        ).slice(0, 128);
        return {
          ...sanitizeSuggestionPayload({ ...sug, id: sugId }, sampleId, ownerId),
          id: sugId,
        };
      })
    : undefined;

  try {
    const baseData: Record<string, unknown> = {
      sampleId,
      data: payloadData,
      comments: cleanComments,
      pendingRevisions: cleanRevs,
      ownerId: existingDraft.exists()
        ? existingDraft.data().ownerId || ownerId.slice(0, 128)
        : ownerId.slice(0, 128),
      updatedAt: serverTimestamp(),
    };
    if (cleanSuggestions !== undefined) {
      baseData.suggestions = cleanSuggestions;
    }
    if (existingDraft.exists()) {
      await updateDoc(draftRef, baseData);
    } else {
      await setDoc(draftRef, baseData);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingDraft.exists() ? OperationType.UPDATE : OperationType.CREATE,
      `sampleDrafts/${sampleId}`,
    );
  }
}

export async function discardSampleDraft(sampleId: string): Promise<void> {
  const path = `sampleDrafts/${sampleId}`;
  try {
    await deleteDoc(doc(db, 'sampleDrafts', sampleId));
  } catch (error) {
    console.warn('No draft to delete:', path, error);
  }
}

/* ==================== Comments, Revisions & Bundles ==================== */

export async function fetchSampleComments(sampleId: string): Promise<SampleComment[]> {
  const path = `samples/${sampleId}/comments`;
  try {
    const q = query(collection(db, 'samples', sampleId, 'comments'), limit(200));
    const snap = await getDocs(q);
    const list: SampleComment[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<SampleComment, 'id'>),
      id: d.id,
    }));
    return list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSampleRevisions(sampleId: string): Promise<SampleRevision[]> {
  const path = `samples/${sampleId}/revisions`;
  try {
    const q = query(collection(db, 'samples', sampleId, 'revisions'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<SampleRevision, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSampleSuggestions(sampleId: string): Promise<SampleSuggestion[]> {
  const path = `samples/${sampleId}/suggestions`;
  try {
    const q = query(collection(db, 'samples', sampleId, 'suggestions'), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<SampleSuggestion, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    // Graceful fallback if rules not yet deployed or collection empty
    console.warn('Could not fetch sample suggestions:', path, error);
    return [];
  }
}

/* ==================== Version History ==================== */

export async function fetchSampleVersions(sampleId: string): Promise<SampleVersion[]> {
  const path = `samples/${sampleId}/versions`;
  try {
    const q = query(collection(db, 'samples', sampleId, 'versions'), limit(60));
    const snap = await getDocs(q);
    const list: SampleVersion[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<SampleVersion, 'id'>),
      id: d.id,
    }));
    return list.sort(
      (a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSampleVersionSnapshot(
  sample: SampleDocument,
  comments: SampleComment[],
  ownerId: string,
  trigger: VersionTrigger,
  versionLabel: string,
  changeSummary = '',
): Promise<SampleVersion> {
  const sampleId = sample.id;
  const versionId = generateSafeId('ver');
  const path = `samples/${sampleId}/versions/${versionId}`;
  const sampleData = sanitizeSamplePayload(sample, ownerId);
  const commentsSnapshot = comments.slice(0, 200).map((cmt, idx) => ({
    ...sanitizeCommentPayload(
      { ...cmt, id: cmt.id || generateSafeId('cmt'), sortOrder: idx + 1 },
      sampleId,
      ownerId,
    ),
    id: (cmt.id || generateSafeId('cmt')).slice(0, 128),
  }));

  try {
    await setDoc(doc(db, 'samples', sampleId, 'versions', versionId), {
      sampleId,
      versionLabel: versionLabel.trim().slice(0, 120) || 'Phiên bản lưu trữ',
      trigger,
      changeSummary: changeSummary.trim().slice(0, 400),
      sampleData,
      commentsSnapshot,
      ownerId: ownerId.slice(0, 128),
      createdAt: serverTimestamp(),
    });
    return {
      id: versionId,
      sampleId,
      versionLabel,
      trigger,
      changeSummary,
      sampleData: sampleData as SampleVersion['sampleData'],
      commentsSnapshot: commentsSnapshot as SampleComment[],
      ownerId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSampleWithComments(
  sampleId: string,
  includeRevisions = false,
): Promise<SampleWithComments | null> {
  const path = `samples/${sampleId}`;
  try {
    const snap = await getDoc(doc(db, 'samples', sampleId));
    if (!snap.exists()) return null;
    const sampleData = normalizeLoadedSample(
      snap.id,
      snap.data() as Record<string, unknown>,
    );
    const comments = await fetchSampleComments(sampleId);
    const [revisions, suggestions] = includeRevisions
      ? await Promise.all([
          fetchSampleRevisions(sampleId),
          fetchSampleSuggestions(sampleId),
        ])
      : [undefined, undefined];
    return { ...sampleData, comments, revisions, suggestions };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface PdfImportResult {
  sample: SampleWithComments;
  createdSample: boolean;
  addedCommentsCount: number;
  addedRevisionsCount: number;
  alreadyExisted: boolean;
}

export async function importPdfSampleToFirestore(
  ownerId: string,
): Promise<PdfImportResult> {
  const sampleId = PDF_SAMPLE_DOCUMENT.id;
  const samplePath = `samples/${sampleId}`;
  const sampleRef = doc(db, 'samples', sampleId);

  // Step 1: Check if the sample document already exists (never overwrite user edits!)
  let sampleAlreadyExisted = false;
  try {
    const existingSnap = await getDoc(sampleRef);
    sampleAlreadyExisted = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, samplePath, {
      step: 'check-existing-sample',
    });
  }

  // Step 2: Create the main sample doc ONLY if it does not exist yet
  if (!sampleAlreadyExisted) {
    try {
      const payload = sanitizeSamplePayload(
        { ...PDF_SAMPLE_DOCUMENT, isLocalSeedPreview: false },
        ownerId,
        { setPublishedNow: true },
      );
      await setDoc(sampleRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, samplePath, {
        step: 'create-sample-doc',
        sampleAlreadyExisted: false,
      });
    }
  }

  // Step 3: Inspect existing comments and revisions so we only insert missing ones (safe resume!)
  let existingCommentIds = new Set<string>();
  let existingRevisionIds = new Set<string>();

  try {
    const existingCommentsSnap = await getDocs(
      query(collection(db, 'samples', sampleId, 'comments'), limit(200)),
    );
    existingCommentIds = new Set(existingCommentsSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${samplePath}/comments`, {
      step: 'check-existing-comments',
      sampleAlreadyExisted,
    });
  }

  try {
    const existingRevisionsSnap = await getDocs(
      query(collection(db, 'samples', sampleId, 'revisions'), limit(200)),
    );
    existingRevisionIds = new Set(existingRevisionsSnap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${samplePath}/revisions`, {
      step: 'check-existing-revisions',
      sampleAlreadyExisted,
    });
  }

  const missingComments = PDF_SAMPLE_COMMENTS.filter(
    (cmt) => !existingCommentIds.has(cmt.id),
  );
  const missingRevisions = PDF_SAMPLE_REVISIONS.filter(
    (rev) => !existingRevisionIds.has(rev.id),
  );

  // Step 4: Write ONLY missing comments and missing revisions in safe separate batches
  if (missingComments.length > 0) {
    try {
      const commentBatch = writeBatch(db);
      for (const cmt of missingComments) {
        const cmtRef = doc(db, 'samples', sampleId, 'comments', cmt.id);
        commentBatch.set(cmtRef, {
          ...sanitizeCommentPayload(cmt, sampleId, ownerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await commentBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${samplePath}/comments`, {
        step: 'write-comments',
        sampleAlreadyExisted,
      });
    }
  }

  if (missingRevisions.length > 0) {
    try {
      const revisionBatch = writeBatch(db);
      for (const rev of missingRevisions) {
        const revRef = doc(db, 'samples', sampleId, 'revisions', rev.id);
        revisionBatch.set(revRef, {
          sampleId,
          revisionType: rev.revisionType,
          originalText: rev.originalText.slice(0, 3000),
          suggestedText: rev.suggestedText.slice(0, 3000),
          anchorId: (rev.anchorId || '').slice(0, 128),
          note: (rev.note || '').slice(0, 1000),
          ownerId: ownerId.slice(0, 128),
          createdAt: serverTimestamp(),
        });
      }
      await revisionBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${samplePath}/revisions`, {
        step: 'write-revisions',
        sampleAlreadyExisted,
      });
    }
  }

  // Step 5: Read back complete sample so Admin Panel opens the real persisted document
  let saved: SampleWithComments | null = null;
  try {
    saved = await fetchSampleWithComments(sampleId, true);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, samplePath, {
      step: 'read-back-sample',
      sampleAlreadyExisted: true,
    });
  }

  if (!saved) {
    throw new Error('Không thể tải lại bài mẫu sau khi lưu. Vui lòng tải lại danh sách để kiểm tra.');
  }

  return {
    sample: saved,
    createdSample: !sampleAlreadyExisted,
    addedCommentsCount: missingComments.length,
    addedRevisionsCount: missingRevisions.length,
    alreadyExisted: sampleAlreadyExisted,
  };
}

export interface ImportedPdfSaveInput {
  fileName: string;
  pageCount: number;
  title: string;
  slug: string;
  domain: SampleDomain;
  categoryLabel: string;
  status: SampleStatus;
  originalContent: string;
  annotatedDoc: SampleDocument['annotatedDoc'];
  comments: SampleComment[];
  revisions: Array<{
    revisionType: SampleRevision['revisionType'];
    originalText: string;
    suggestedText: string;
    anchorId: string;
    note: string;
  }>;
  displayOrder: number;
  ownerId: string;
  onProgress?: (stage: string, percent: number) => void;
}

/**
 * Persists an imported PDF as a brand-new, independent Firestore sample document
 * with a unique ID and slug, plus comments and revisions stored under its own subcollections.
 * Never overwrites or deletes any existing sample.
 */
export async function saveImportedPdfSampleToFirestore(
  input: ImportedPdfSaveInput,
): Promise<{
  sample: SampleWithComments;
  commentsCount: number;
  revisionsCount: number;
}> {
  const sampleId = generateSafeId('sample-pdf');
  const samplePath = `samples/${sampleId}`;
  const sampleRef = doc(db, 'samples', sampleId);

  const taskType: SampleDocument['taskType'] =
    input.domain === 'ielts'
      ? input.categoryLabel.toLowerCase().includes('task 1')
        ? 'Task 1'
        : input.categoryLabel.toLowerCase().includes('task 2')
          ? 'Task 2'
          : 'Other'
      : 'Other';

  const newSampleDoc: SampleDocument = {
    id: sampleId,
    title: input.title.trim().slice(0, 200) || 'Bài mẫu PDF mới',
    slug: input.slug,
    domain: input.domain,
    discipline: domainToDiscipline(input.domain),
    categoryLabel: input.categoryLabel.trim().slice(0, 120),
    taskType,
    shortDescription: `Bài mẫu nhập từ tệp PDF: ${input.fileName} (${input.pageCount} trang).`.slice(0, 500),
    subtitle: '',
    promptLabel: input.domain === 'ngu-van' ? 'Đề bài' : 'Essay Prompt',
    prompt: '',
    overallSummary: '',
    showScores: input.domain === 'ielts',
    overallScore: '',
    status: input.status,
    displayOrder: input.displayOrder,
    isFeatured: false,
    topicTags: [],
    coverImage: '',
    previousSlugs: [],
    showCommentAuthor: true,
    showCommentTimestamp: false,
    hasReviewGaps: input.comments.some((c) => c.needsReview),
    reviewGapNote: input.comments.some((c) => c.needsReview)
      ? 'Bài mẫu nhập từ PDF có ghi chú nhúng cần rà soát lại vị trí gắn trong bài viết.'
      : '',
    essaySectionTitle: '',
    commentsSectionTitle: '',
    footnotesBoxTitle: '',
    footerNote: `Nguồn nhập PDF: ${input.fileName}`.slice(0, 300),
    scores: [],
    originalContent: input.originalContent,
    annotatedDoc: normalizeTiptapDoc(input.annotatedDoc),
    ownerId: input.ownerId,
  };

  // Step 1: Create the brand-new independent sample doc
  input.onProgress?.('Đang tạo bài mẫu mới trên Firestore...', 20);
  try {
    const payload = sanitizeSamplePayload(newSampleDoc, input.ownerId, {
      setPublishedNow: input.status === 'published',
    });
    await setDoc(sampleRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, samplePath, {
      step: 'create-sample-doc',
      sampleAlreadyExisted: false,
    });
  }

  // Step 2: Save comments into this sample's own subcollection
  const commentsToSave = input.comments.slice(0, 150);
  if (commentsToSave.length > 0) {
    input.onProgress?.(`Đang lưu ${commentsToSave.length} nhận xét...`, 55);
    try {
      const commentBatch = writeBatch(db);
      for (let i = 0; i < commentsToSave.length; i += 1) {
        const cmt = commentsToSave[i];
        const cmtId = cmt.id && /^[a-zA-Z0-9_-]+$/.test(cmt.id)
          ? cmt.id
          : generateSafeId('cmt');
        const cmtRef = doc(db, 'samples', sampleId, 'comments', cmtId);
        commentBatch.set(cmtRef, {
          ...sanitizeCommentPayload({ ...cmt, sortOrder: i + 1 }, sampleId, input.ownerId),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await commentBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${samplePath}/comments`, {
        step: 'write-comments',
        sampleAlreadyExisted: true,
      });
    }
  }

  // Step 3: Save revisions into this sample's own subcollection
  const revisionsToSave = input.revisions.slice(0, 150);
  if (revisionsToSave.length > 0) {
    input.onProgress?.(`Đang lưu ${revisionsToSave.length} ghi nhận chỉnh sửa...`, 78);
    try {
      const revisionBatch = writeBatch(db);
      for (const rev of revisionsToSave) {
        const revId = generateSafeId('rev');
        const revRef = doc(db, 'samples', sampleId, 'revisions', revId);
        revisionBatch.set(revRef, {
          sampleId,
          revisionType: rev.revisionType,
          originalText: (rev.originalText || '').slice(0, 3000),
          suggestedText: (rev.suggestedText || '').slice(0, 3000),
          anchorId: (rev.anchorId || '').slice(0, 128),
          note: (rev.note || '').slice(0, 1000),
          ownerId: input.ownerId.slice(0, 128),
          createdAt: serverTimestamp(),
        });
      }
      await revisionBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${samplePath}/revisions`, {
        step: 'write-revisions',
        sampleAlreadyExisted: true,
      });
    }
  }

  // Step 4: Read back complete persisted document
  input.onProgress?.('Đang tải lại bài mẫu vừa lưu...', 92);
  let saved: SampleWithComments | null = null;
  try {
    saved = await fetchSampleWithComments(sampleId, true);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, samplePath, {
      step: 'read-back-sample',
      sampleAlreadyExisted: true,
    });
  }

  if (!saved) {
    throw new Error(
      'Không thể tải lại bài mẫu PDF vừa tạo. Vui lòng tải lại danh sách để kiểm tra.',
    );
  }

  // Best-effort initial version snapshot for rollback safety
  await createSampleVersionSnapshot(
    saved,
    saved.comments,
    input.ownerId,
    input.status === 'published' ? 'publish' : 'save-draft',
    'Nhập từ tệp PDF',
    `Nguồn: ${input.fileName}`.slice(0, 400),
  ).catch(() => {});

  input.onProgress?.('Hoàn tất nhập bài mẫu PDF.', 100);
  return {
    sample: saved,
    commentsCount: commentsToSave.length,
    revisionsCount: revisionsToSave.length,
  };
}


export async function saveSampleBundle(
  sample: SampleDocument,
  comments: SampleComment[],
  newRevisions: Omit<SampleRevision, 'id' | 'sampleId' | 'ownerId' | 'createdAt'>[],
  ownerId: string,
  isNew: boolean,
  clearPendingDraft = false,
  suggestions?: SampleSuggestion[],
): Promise<SampleWithComments> {
  const sampleId = sample.id || generateSafeId('sample');
  const sampleRef = doc(db, 'samples', sampleId);

  let previousSlugs = [...(sample.previousSlugs || [])];
  let setPublishedNow = false;

  if (!isNew) {
    try {
      const liveSnap = await getDoc(sampleRef);
      if (liveSnap.exists()) {
        const liveData = liveSnap.data() as Record<string, unknown>;
        const oldSlug = typeof liveData.slug === 'string' ? liveData.slug : '';
        const newSlug = slugifyVietnamese(sample.slug || sample.title);
        const existingPrev = Array.isArray(liveData.previousSlugs)
          ? (liveData.previousSlugs as string[])
          : [];
        const merged = new Set<string>([...existingPrev, ...previousSlugs]);
        if (oldSlug && oldSlug !== newSlug && liveData.status === 'published') {
          merged.add(oldSlug);
        }
        merged.delete(newSlug);
        previousSlugs = Array.from(merged);

        if (sample.status === 'published' && !liveData.publishedAt) {
          setPublishedNow = true;
        }
      }
    } catch {
      // Proceed gracefully with provided previousSlugs
    }
  } else if (sample.status === 'published') {
    setPublishedNow = true;
  }

  const [existingComments, existingSuggestions] = isNew
    ? [[], []]
    : await Promise.all([
        fetchSampleComments(sampleId),
        Array.isArray(suggestions) ? fetchSampleSuggestions(sampleId) : Promise.resolve([]),
      ]);
  const existingCommentIds = new Set(existingComments.map((c) => c.id));
  const incomingCommentIds = new Set(comments.map((c) => c.id));
  const existingSuggestionIds = new Set(existingSuggestions.map((s) => s.id));

  const payload = sanitizeSamplePayload({ ...sample, id: sampleId }, ownerId, {
    setPublishedNow,
    preservePreviousSlugs: previousSlugs,
  });

  try {
    if (isNew) {
      await setDoc(sampleRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _ignoredOwner, ...updateFields } = payload;
      await updateDoc(sampleRef, {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `samples/${sampleId}`,
    );
  }

  try {
    const batch = writeBatch(db);

    for (const oldId of existingCommentIds) {
      if (!incomingCommentIds.has(oldId)) {
        batch.delete(doc(db, 'samples', sampleId, 'comments', oldId));
      }
    }

    for (const cmt of comments) {
      const cmtId = cmt.id || generateSafeId('cmt');
      const cmtRef = doc(db, 'samples', sampleId, 'comments', cmtId);
      const clean = sanitizeCommentPayload({ ...cmt, id: cmtId }, sampleId, ownerId);

      if (existingCommentIds.has(cmtId)) {
        const { sampleId: _s, ownerId: _o, ...updateCmt } = clean;
        batch.update(cmtRef, {
          ...updateCmt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(cmtRef, {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const rev of newRevisions) {
      const revId = generateSafeId('rev');
      const revRef = doc(db, 'samples', sampleId, 'revisions', revId);
      batch.set(revRef, {
        sampleId,
        revisionType: rev.revisionType,
        originalText: (rev.originalText || '').slice(0, 3000),
        suggestedText: (rev.suggestedText || '').slice(0, 3000),
        anchorId: (rev.anchorId || '').slice(0, 128),
        note: (rev.note || '').slice(0, 1000),
        ownerId: ownerId.slice(0, 128),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `samples/${sampleId}/comments`);
  }

  // Persist tracked suggestions in a separate safe batch so comment saves always commit cleanly
  if (Array.isArray(suggestions) && suggestions.length > 0) {
    try {
      const safeList = suggestions.slice(0, 350);
      const sugBatch = writeBatch(db);
      for (const sug of safeList) {
        const sugId =
          sug.id && /^[a-zA-Z0-9_-]+$/.test(sug.id)
            ? sug.id.slice(0, 128)
            : generateSafeId('sug');
        const sugRef = doc(db, 'samples', sampleId, 'suggestions', sugId);
        const cleanSug = sanitizeSuggestionPayload({ ...sug, id: sugId }, sampleId, ownerId);
        if (existingSuggestionIds.has(sugId)) {
          const { sampleId: _s, ownerId: _o, ...updateSug } = cleanSug;
          sugBatch.update(sugRef, {
            ...updateSug,
            updatedAt: serverTimestamp(),
          });
        } else {
          sugBatch.set(sugRef, {
            ...cleanSug,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await sugBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `samples/${sampleId}/suggestions`);
    }
  }

  if (clearPendingDraft) {
    await discardSampleDraft(sampleId);
  }

  const saved = await fetchSampleWithComments(sampleId, true);
  if (!saved) {
    throw new Error('Không thể tải lại bài viết sau khi lưu.');
  }
  return saved;
}

export async function updateSampleStatus(
  sampleId: string,
  status: SampleStatus,
): Promise<void> {
  const path = `samples/${sampleId}`;
  try {
    const update: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (status === 'published') {
      const snap = await getDoc(doc(db, 'samples', sampleId));
      if (snap.exists() && !snap.data().publishedAt) {
        update.publishedAt = serverTimestamp();
      }
    }
    await updateDoc(doc(db, 'samples', sampleId), update);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSampleFeatured(
  sampleId: string,
  isFeatured: boolean,
): Promise<void> {
  const path = `samples/${sampleId}`;
  try {
    await updateDoc(doc(db, 'samples', sampleId), {
      isFeatured,
      featuredOnHome: isFeatured,
      featuredInPortal: isFeatured,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderSamples(orderedIds: string[]): Promise<void> {
  const path = 'samples';
  try {
    const batch = writeBatch(db);
    orderedIds.forEach((id, idx) => {
      batch.update(doc(db, 'samples', id), {
        displayOrder: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSampleCascade(sampleId: string): Promise<void> {
  const path = `samples/${sampleId}`;
  try {
    const [comments, revisions, suggestions, versions] = await Promise.all([
      fetchSampleComments(sampleId),
      fetchSampleRevisions(sampleId),
      fetchSampleSuggestions(sampleId).catch(() => []),
      fetchSampleVersions(sampleId).catch(() => []),
    ]);
    const batch = writeBatch(db);
    for (const c of comments) {
      batch.delete(doc(db, 'samples', sampleId, 'comments', c.id));
    }
    for (const r of revisions) {
      batch.delete(doc(db, 'samples', sampleId, 'revisions', r.id));
    }
    for (const s of suggestions) {
      batch.delete(doc(db, 'samples', sampleId, 'suggestions', s.id));
    }
    for (const v of versions) {
      batch.delete(doc(db, 'samples', sampleId, 'versions', v.id));
    }
    await batch.commit();
    await discardSampleDraft(sampleId);
    await deleteDoc(doc(db, 'samples', sampleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Helper to merge dynamic Firestore categories with categories discovered from existing samples
 * for a given domain, deduplicating case-insensitively.
 * When includeHidden is false (Public View), hides explicitly hidden empty categories.
 */
export function buildPortalCategories(
  domain: SampleDomain,
  storedCategories: SampleCategory[],
  samples: SampleDocument[],
  includeHidden = false,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const add = (label: string) => {
    const clean = label.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  };

  storedCategories
    .filter((c) => c.domain === domain && (includeHidden || c.isVisible !== false))
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .forEach((c) => add(c.name));

  samples
    .filter((s) => resolveSampleDomain(s) === domain)
    .forEach((s) => add(resolveCategoryLabel(s)));

  return result;
}

/** Collect unique topic tags present on samples in a given domain. */
export function buildPortalTopicTags(
  domain: SampleDomain,
  samples: SampleDocument[],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  samples
    .filter((s) => resolveSampleDomain(s) === domain)
    .forEach((s) => {
      (s.topicTags || []).forEach((tag) => {
        const clean = tag.trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          result.push(clean);
        }
      });
    });
  return result.sort((a, b) => a.localeCompare(b, 'vi'));
}
