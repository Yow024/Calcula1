import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, persistenceReady } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import { BLUEPRINT_LIMITS, clampNumber, sanitizeString } from '../lib/validation';

const PROFILE_CACHE_KEY = 'califica_profile_cache_v1';
export const USER_DATA_CACHE_PREFIX = 'califica_user_cache_v1_';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  defaultMaxGrade: number;
  defaultPassingGrade: number;
}

function loadCachedProfile(uid: string): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && parsed.uid === uid) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveCachedProfile(profile: UserProfile | null) {
  try {
    if (!profile) {
      localStorage.removeItem(PROFILE_CACHE_KEY);
    } else {
      localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function isOfflineOrUnavailableError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (typeof error === 'object' && error !== null) {
    const code = 'code' in error ? String((error as { code: unknown }).code) : '';
    const msg =
      error instanceof Error ? error.message.toLowerCase() : '';
    if (
      code === 'unavailable' ||
      code === 'failed-precondition' ||
      msg.includes('offline') ||
      msg.includes('network')
    ) {
      return true;
    }
  }
  return false;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateDefaultScale: (maxGrade: number, passingGrade: number) => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const path = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data();
        const nextProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: String(
            data.displayName ?? firebaseUser.displayName ?? 'Estudiante'
          ),
          email: String(data.email ?? firebaseUser.email ?? ''),
          photoURL: String(data.photoURL ?? firebaseUser.photoURL ?? ''),
          defaultMaxGrade: Number(data.defaultMaxGrade ?? 100),
          defaultPassingGrade: Number(data.defaultPassingGrade ?? 70),
        };
        setProfile(nextProfile);
        saveCachedProfile(nextProfile);
      } else {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return;
        }
        const displayName =
          sanitizeString(
            firebaseUser.displayName ||
              firebaseUser.email?.split('@')[0] ||
              'Estudiante',
            BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
          ) || 'Estudiante';
        const email = sanitizeString(
          firebaseUser.email || '',
          BLUEPRINT_LIMITS.EMAIL_MAX
        );
        const photoURL = sanitizeString(
          firebaseUser.photoURL || '',
          BLUEPRINT_LIMITS.PHOTO_URL_MAX
        );

        const newProfile = {
          uid: firebaseUser.uid,
          displayName,
          email,
          photoURL,
          defaultMaxGrade: 100,
          defaultPassingGrade: 70,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(userRef, newProfile);
        const createdProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName,
          email,
          photoURL,
          defaultMaxGrade: 100,
          defaultPassingGrade: 70,
        };
        setProfile(createdProfile);
        saveCachedProfile(createdProfile);
      }
    } catch (error) {
      // Keep working seamlessly offline with cached profile
      if (isOfflineOrUnavailableError(error)) {
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void persistenceReady.then(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
        if (!active) return;
        setUser(firebaseUser);
        if (firebaseUser) {
          // Immediately hydrate cached profile so offline opens are instant
          const cached = loadCachedProfile(firebaseUser.uid);
          const fallbackProfile: UserProfile = cached || {
            uid: firebaseUser.uid,
            displayName:
              firebaseUser.displayName ||
              firebaseUser.email?.split('@')[0] ||
              'Estudiante',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || '',
            defaultMaxGrade: 100,
            defaultPassingGrade: 70,
          };
          setProfile(fallbackProfile);
          saveCachedProfile(fallbackProfile);
          setAuthReady(true);

          void ensureUserProfile(firebaseUser).catch(() => {
            // Keep cached session active if network check fails
          });
        } else {
          setProfile(null);
          setAuthReady(true);
        }
      });
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [ensureUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAuthError('Necesitas conexión a internet para iniciar sesión.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await persistenceReady;
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(
          'Cerraste la ventana de inicio de sesión antes de completar.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Tu navegador bloqueó la ventana emergente. Permite ventanas emergentes para iniciar sesión.'
        );
      } else {
        setAuthError(
          'No se pudo iniciar sesión con Google. Inténtalo de nuevo.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    const currentUid = user?.uid;
    try {
      await signOut(auth);
      setProfile(null);
      saveCachedProfile(null);
      if (currentUid) {
        try {
          localStorage.removeItem(`${USER_DATA_CACHE_PREFIX}${currentUid}`);
        } catch {
          // Ignore storage error
        }
      }
    } catch {
      setAuthError('No se pudo cerrar la sesión.');
    } finally {
      setAuthBusy(false);
    }
  }, [user?.uid]);

  const updateDefaultScale = useCallback(
    async (maxGrade: number, passingGrade: number) => {
      if (!user) return;
      const safeMax = clampNumber(
        maxGrade,
        1,
        BLUEPRINT_LIMITS.MAX_GRADE_UPPER_BOUND
      );
      const safePassing = clampNumber(passingGrade, 0, safeMax);
      const path = `users/${user.uid}`;
      try {
        setProfile((prev) => {
          const updated = prev
            ? {
                ...prev,
                defaultMaxGrade: safeMax,
                defaultPassingGrade: safePassing,
              }
            : prev;
          saveCachedProfile(updated);
          return updated;
        });
        await updateDoc(doc(db, 'users', user.uid), {
          defaultMaxGrade: safeMax,
          defaultPassingGrade: safePassing,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isOfflineOrUnavailableError(error)) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        authBusy,
        authError,
        signInWithGoogle,
        signOutUser,
        updateDefaultScale,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
}
