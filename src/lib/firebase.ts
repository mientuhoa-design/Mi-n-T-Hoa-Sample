import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAP_ADMIN_EMAIL = 'mientuhoa@gmail.com';

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function logOut() {
  return signOut(auth);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  code: string;
  error: string;
  operationType: OperationType;
  path: string | null;
  step?: string;
  sampleAlreadyExisted?: boolean;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export class FirestoreOperationError extends Error {
  readonly code: string;
  readonly operationType: OperationType;
  readonly path: string | null;
  readonly step?: string;
  readonly rawMessage: string;
  readonly sampleAlreadyExisted?: boolean;
  readonly authInfo: FirestoreErrorInfo['authInfo'];

  constructor(info: FirestoreErrorInfo) {
    super(info.error);
    this.name = 'FirestoreOperationError';
    this.code = info.code;
    this.operationType = info.operationType;
    this.path = info.path;
    this.step = info.step;
    this.rawMessage = info.error;
    this.sampleAlreadyExisted = info.sampleAlreadyExisted;
    this.authInfo = info.authInfo;
  }
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return rawCode.replace(/^firestore\//, '');
    }
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
    return 'permission-denied';
  }
  if (msg.includes('unauthenticated')) return 'unauthenticated';
  if (msg.includes('invalid-argument')) return 'invalid-argument';
  if (msg.includes('failed-precondition')) return 'failed-precondition';
  if (msg.includes('unavailable') || msg.includes('client is offline')) return 'unavailable';
  if (msg.includes('already-exists')) return 'already-exists';
  return 'unknown';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  options?: { step?: string; sampleAlreadyExisted?: boolean },
): never {
  if (error instanceof FirestoreOperationError) {
    throw error;
  }
  const errInfo: FirestoreErrorInfo = {
    code: extractFirebaseErrorCode(error),
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    step: options?.step,
    sampleAlreadyExisted: options?.sampleAlreadyExisted,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
    },
  };
  console.error('Firestore Error:', errInfo);
  throw new FirestoreOperationError(errInfo);
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
