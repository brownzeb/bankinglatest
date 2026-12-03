import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export function mapFirebaseAuthError(error: unknown): Error {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return new Error(
        `Email & Password sign-in is not yet enabled in Firebase Authentication for project "${firebaseConfig.projectId}". Enable the Email/Password provider in Firebase Console -> Authentication -> Sign-in method.`
      );
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Invalid email address or password.');
    case 'auth/email-already-in-use':
      return new Error('An account with this email address already exists. Please sign in instead.');
    case 'auth/weak-password':
      return new Error('Password is too weak. Please choose at least 8 characters.');
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/too-many-requests':
      return new Error('Too many authentication attempts. Please wait a few minutes and try again.');
    case 'auth/user-disabled':
      return new Error('This authentication account has been disabled.');
    case 'auth/popup-closed-by-user':
      return new Error('Sign-in popup was closed before completing.');
    default:
      return error instanceof Error ? error : new Error(String(error));
  }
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
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

testConnection();

export async function syncUserDocument(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const cleanEmail = (user.email || '').trim().toLowerCase().slice(0, 200);
  if (cleanEmail.length < 3) return;
  const cleanName = (user.displayName || cleanEmail.split('@')[0] || 'Nickel User').slice(0, 120);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: cleanEmail,
        displayName: cleanName,
        role: 'CUSTOMER',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        email: cleanEmail,
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function signInWithGoogleAndSync() {
  try {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    await syncUserDocument(cred.user);
    return cred.user;
  } catch (err) {
    if ((err as { code?: string })?.code) {
      throw mapFirebaseAuthError(err);
    }
    throw err;
  }
}

export async function signInWithEmailPasswordAndSync(
  email: string,
  password: string
): Promise<User> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !cleanEmail.includes('@') || !password) {
    throw new Error('Please enter your email address and password.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    if (cred.user.emailVerified) {
      await syncUserDocument(cred.user);
    }
    return cred.user;
  } catch (err) {
    if ((err as { code?: string })?.code) {
      throw mapFirebaseAuthError(err);
    }
    throw err;
  }
}

export async function registerEmailPasswordAccount(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): Promise<User> {
  const cleanEmail = input.email.trim().toLowerCase();
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);

  if (!cleanEmail.includes('@') || firstName.length < 1 || lastName.length < 1) {
    throw new Error('First name, last name, and a valid email address are required.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
    const fullName = `${firstName} ${lastName}`.trim().slice(0, 120);
    await updateProfile(cred.user, { displayName: fullName }).catch(() => {});
    await sendEmailVerification(cred.user);
    return cred.user;
  } catch (err) {
    if ((err as { code?: string })?.code) {
      throw mapFirebaseAuthError(err);
    }
    throw err;
  }
}

export async function createSecondaryAdminAuthAccount(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): Promise<{
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  verificationSent: boolean;
}> {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 200);
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);

  if (!cleanEmail.includes('@') || firstName.length < 1 || lastName.length < 1) {
    throw new Error('First name, last name, and a valid email address are required.');
  }
  if (input.password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  const secondaryApp =
    getApps().find((a) => a.name === 'admin-provisioning') ||
    initializeApp(firebaseConfig, 'admin-provisioning');
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, input.password);
    const fullName = `${firstName} ${lastName}`.trim().slice(0, 120);
    await updateProfile(cred.user, { displayName: fullName }).catch(() => {});
    let verificationSent = false;
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    return {
      uid: cred.user.uid,
      email: cleanEmail,
      firstName,
      lastName,
      verificationSent,
    };
  } catch (err) {
    if ((err as { code?: string })?.code) {
      throw mapFirebaseAuthError(err);
    }
    throw err;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function resendVerificationEmailForCurrentUser(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No active session found. Please sign in again.');
  }
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function reloadCurrentAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendAdminPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function loadFirebasePreferences(
  uid: string
): Promise<{ balanceHidden: boolean; theme: 'light' | 'dark' } | null> {
  if (!uid) return null;
  const path = `demoProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'demoProfiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      balanceHidden: Boolean(data.balanceHidden),
      theme: data.theme === 'dark' ? 'dark' : 'light',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function syncFirebasePreferences(balanceHidden: boolean, theme: 'light' | 'dark') {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `demoProfiles/${user.uid}`;
  const prefRef = doc(db, 'demoProfiles', user.uid);
  try {
    const snap = await getDoc(prefRef);
    if (!snap.exists()) {
      await setDoc(prefRef, {
        ownerUid: user.uid,
        preferredCurrency: 'EUR',
        balanceHidden,
        theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(prefRef, {
        balanceHidden,
        theme,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function signOutFirebase() {
  await signOut(auth);
}
