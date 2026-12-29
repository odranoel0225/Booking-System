import { getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'rjeycarrentalservices@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'rjeycarrentalservices@gmail.com',
  'odranoel0225@gmail.com',
];

const INTERNAL_PORTAL_DOMAIN = 'rjey.portal';

export function normalizePortalUsername(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidPortalUsername(raw: string): boolean {
  const cleaned = normalizePortalUsername(raw);
  if (cleaned.length < 2 || cleaned.length > 120) return false;
  if (cleaned.includes('@')) {
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned);
  }
  return /^[a-z0-9._-]+$/.test(cleaned);
}

/**
 * Maps a simple username (e.g. "jake" or "maria") into an internal Firebase
 * Email/Password identifier so employees and subcon partners never have to
 * enter or verify an email address. Email-style logins are also supported
 * without verification.
 */
export function toPortalAuthEmail(username: string): string {
  const cleaned = normalizePortalUsername(username);
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@${INTERNAL_PORTAL_DOMAIN}`;
}

export function isEmailPasswordDisabledError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'auth/operation-not-allowed' ||
    msg.includes('auth/operation-not-allowed') ||
    msg.includes('OPERATION_NOT_ALLOWED')
  );
}

export function getFriendlyPortalAuthError(error: unknown): string {
  if (isEmailPasswordDisabledError(error)) {
    return 'Username login requires enabling "Email/Password" once in Firebase Console → Authentication → Sign-in method (no email verification needed).';
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  if (code === 'auth/email-already-in-use') {
    return 'That username is already registered. Choose a different username.';
  }
  if (code === 'auth/weak-password') {
    return 'Passcode must be at least 6 characters long.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return 'Incorrect username or passcode. Please check with the admin.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  return error instanceof Error ? error.message : 'Authentication failed.';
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
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export async function signInAdminWithGoogle(): Promise<User> {
  await setPersistence(auth, browserSessionPersistence);
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInPortalWithUsername(
  username: string,
  password: string
): Promise<User> {
  await setPersistence(auth, browserSessionPersistence);
  const email = toPortalAuthEmail(username);
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

/**
 * Provisions a new Firebase Auth login (for an Employee or Subcon Partner)
 * using a secondary Firebase App instance so the currently signed-in Admin
 * stays logged in without interruption. No email verification is sent.
 */
export async function provisionPortalAuthUser(
  username: string,
  password: string
): Promise<string> {
  const email = toPortalAuthEmail(username);
  const secondaryName = 'rjey-account-provisioner';
  const secondaryApp =
    getApps().find((a) => a.name === secondaryName) ||
    initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } catch (err) {
    try {
      await signOut(secondaryAuth);
    } catch {
      // ignore secondary cleanup error
    }
    throw err;
  }
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}
