import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithCredential,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  clearPendingNativeAuthState,
  exchangeFirebaseAuthResponseUrl,
  launchNativeGoogleAuthInBrowser,
  subscribeNativeGoogleAuthCallback,
  verifyAndConsumeNativeAuthSession,
} from '../lib/nativeGoogleAuth';
import { UserProfile } from '../types';

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  googleAuthPending: boolean;
  nativeAuthError: string | null;
  clearNativeAuthError: () => void;
  cancelGoogleAuthPending: () => void;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateCurrentRoomId: (roomId: string | null) => Promise<void>;
  updateUserProfilePhoto: (photoURL: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleAuthPending, setGoogleAuthPending] = useState(false);
  const [nativeAuthError, setNativeAuthError] = useState<string | null>(null);
  const pendingSignupNameRef = useRef<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    let unsubscribeProfile: (() => void) | null = null;

    const finishLoading = () => {
      if (isMounted) setLoading(false);
    };

    // Safety guard so splash screen never stalls on offline/blocked mobile WebViews
    const loadingGuard = window.setTimeout(() => {
      finishLoading();
    }, 6000);

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      if (!isMounted) return;
      setCurrentUser(user);

      if (user) {
        const userRef = doc(db, 'users', user.uid);
        const fallbackName =
          pendingSignupNameRef.current ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Member';

        // Listen to user profile updates in real-time
        unsubscribeProfile = onSnapshot(
          userRef,
          async (snapshot) => {
            if (!isMounted) return;
            if (snapshot.exists()) {
              setUserProfile(snapshot.data() as UserProfile);
            } else {
              const newProfile: UserProfile = {
                uid: user.uid,
                name: fallbackName,
                email: user.email || '',
                createdAt: new Date().toISOString(),
              };
              try {
                await setDoc(userRef, newProfile, { merge: true });
              } catch (writeErr) {
                console.warn('Could not write user profile doc immediately:', writeErr);
              }
              if (isMounted) {
                setUserProfile(newProfile);
              }
            }
            finishLoading();
          },
          (err) => {
            console.warn('User profile onSnapshot notice:', err);
            if (!isMounted) return;
            // Fallback to local profile object from Firebase Auth so user is never blocked
            setUserProfile((prev) =>
              prev || {
                uid: user.uid,
                name: fallbackName,
                email: user.email || '',
                createdAt: new Date().toISOString(),
              }
            );
            finishLoading();
          }
        );
      } else {
        setUserProfile(null);
        finishLoading();
      }
    });

    return () => {
      isMounted = false;
      window.clearTimeout(loadingGuard);
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  // Listen for native Android Auth Tab / deep-link callback after Google sign-in
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let cleanup: (() => void) | null = null;

    void subscribeNativeGoogleAuthCallback(async (payload) => {
      if (!active) return;
      if (payload.error === 'cancelled') {
        clearPendingNativeAuthState();
        setGoogleAuthPending(false);
        setNativeAuthError(null);
        return;
      }
      if (payload.error) {
        clearPendingNativeAuthState();
        setGoogleAuthPending(false);
        setNativeAuthError('Google sign-in could not complete. Please try again.');
        return;
      }
      const session = verifyAndConsumeNativeAuthSession(payload.state || '');
      if (!session) {
        setGoogleAuthPending(false);
        setNativeAuthError('Google sign-in session expired or did not match. Please tap Continue with Google again.');
        return;
      }
      if (!payload.authResponseUrl && !payload.idToken && !payload.accessToken) {
        setGoogleAuthPending(false);
        setNativeAuthError('Google sign-in did not return credentials. Please try again.');
        return;
      }
      try {
        setNativeAuthError(null);
        setGoogleAuthPending(true);
        let idToken = payload.idToken || '';
        let accessToken = payload.accessToken || '';
        if (payload.authResponseUrl) {
          const exchanged = await exchangeFirebaseAuthResponseUrl(
            payload.authResponseUrl,
            session.sessionId
          );
          idToken = exchanged.idToken;
          accessToken = exchanged.accessToken;
        }
        const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
        const res = await signInWithCredential(auth, credential);
        if (res.user) {
          try {
            const userRef = doc(db, 'users', res.user.uid);
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
              const newProfile: UserProfile = {
                uid: res.user.uid,
                name: res.user.displayName || res.user.email?.split('@')[0] || 'Member',
                email: res.user.email || '',
                createdAt: new Date().toISOString(),
                ...(res.user.photoURL ? { photoURL: res.user.photoURL } : {}),
              };
              await setDoc(userRef, newProfile, { merge: true });
              if (active) setUserProfile(newProfile);
            }
          } catch (profileErr) {
            console.warn('Google profile sync notice:', profileErr);
          }
        }
      } catch (err) {
        const authErr = err as { code?: string; message?: string };
        const errCode = String(authErr?.code || '');
        const errMsg = String(authErr?.message || '');
        console.error('Native Google sign-in failed:', errCode || 'unknown');
        if (active) {
          if (
            errCode === 'auth/account-exists-with-different-credential' ||
            errMsg.includes('EMAIL_EXISTS') ||
            errMsg.includes('ACCOUNT_EXISTS_WITH_DIFFERENT_CREDENTIAL')
          ) {
            setNativeAuthError(
              'This email is already registered with Email & Password. Please sign in with your password above.'
            );
          } else if (errCode === 'auth/user-disabled') {
            setNativeAuthError('This account has been disabled. Please contact support.');
          } else {
            setNativeAuthError(
              'Could not finish Google sign-in in the app. Please retry or sign in with Email & Password.'
            );
          }
        }
      } finally {
        if (active) setGoogleAuthPending(false);
      }
    }).then((unsub) => {
      cleanup = unsub;
    });

    return () => {
      active = false;
      if (cleanup) cleanup();
    };
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    await signInWithEmailAndPassword(auth, cleanEmail, pass);
  };

  const registerWithEmail = async (name: string, email: string, pass: string) => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    pendingSignupNameRef.current = cleanName || null;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      if (cred.user) {
        if (cleanName) {
          try {
            await updateProfile(cred.user, { displayName: cleanName });
          } catch (e) {
            console.warn('Could not set displayName immediately:', e);
          }
        }
        const newProfile: UserProfile = {
          uid: cred.user.uid,
          name: cleanName || cleanEmail.split('@')[0] || 'Member',
          email: cred.user.email || cleanEmail,
          createdAt: new Date().toISOString(),
        };
        setUserProfile(newProfile);
        try {
          const userRef = doc(db, 'users', cred.user.uid);
          await setDoc(userRef, newProfile, { merge: true });
        } catch (e) {
          console.warn('Could not persist profile doc immediately (will sync via listener):', e);
        }
      }
    } finally {
      pendingSignupNameRef.current = null;
    }
  };

  const cancelGoogleAuthPending = () => {
    clearPendingNativeAuthState();
    setGoogleAuthPending(false);
  };

  const loginWithGoogle = async () => {
    setNativeAuthError(null);
    if (Capacitor.isNativePlatform()) {
      setGoogleAuthPending(true);
      const opened = await launchNativeGoogleAuthInBrowser();
      if (!opened) {
        setGoogleAuthPending(false);
        const nativeErr = new Error(
          'Could not open Chrome for Google sign-in. Please sign in with Email & Password above.'
        ) as Error & { code?: string };
        nativeErr.code = 'auth/operation-not-supported-in-this-environment';
        throw nativeErr;
      }
      return;
    }

    // Strictly use popup on web; never call signInWithRedirect so the app never navigates away
    const cred = await signInWithPopup(auth, googleProvider);
    if (cred.user) {
      try {
        const userRef = doc(db, 'users', cred.user.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const newProfile: UserProfile = {
            uid: cred.user.uid,
            name: cred.user.displayName || cred.user.email?.split('@')[0] || 'Member',
            email: cred.user.email || '',
            createdAt: new Date().toISOString(),
          };
          await setDoc(userRef, newProfile, { merge: true });
          setUserProfile(newProfile);
        }
      } catch (profileErr) {
        console.warn('Google profile sync notice:', profileErr);
      }
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  };

  const updateCurrentRoomId = async (roomId: string | null) => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);
    await setDoc(userRef, { currentRoomId: roomId }, { merge: true });
    setUserProfile((prev) => (prev ? { ...prev, currentRoomId: roomId || undefined } : null));
  };

  const updateUserProfilePhoto = async (photoURL: string) => {
    if (!currentUser) return;
    const userRef = doc(db, 'users', currentUser.uid);
    await setDoc(userRef, { photoURL }, { merge: true });
    setUserProfile((prev) => (prev ? { ...prev, photoURL } : null));
    try {
      await updateProfile(currentUser, { photoURL });
    } catch (e) {
      console.warn('Could not update Firebase Auth profile photo:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        loading,
        googleAuthPending,
        nativeAuthError,
        clearNativeAuthError: () => setNativeAuthError(null),
        cancelGoogleAuthPending,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        resetPassword,
        updateCurrentRoomId,
        updateUserProfilePhoto,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
