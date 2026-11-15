import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  getAdditionalUserInfo,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  OperationType,
  handleFirestoreError,
} from '../services/firebase';
import {
  ADMIN_NOTIFICATION_EMAIL,
  BOOTSTRAPPED_ADMIN_EMAILS,
  dispatchWelcomeEmails,
  isValidAppsScriptUrl,
} from '../services/emailService';

export interface ToolazonUserProfile {
  uid: string;
  email: string;
  displayName: string;
  provider: 'password' | 'google.com';
  role: 'user';
  favorites: string[];
  welcomeEmailStatus: 'pending' | 'sent_apps_script' | 'sent_smtp' | 'needs_setup' | 'failed';
  siteOrigin?: string;
}

export interface RegistrationLogItem {
  uid: string;
  email: string;
  displayName: string;
  adminEmail: string;
  provider: string;
  siteOrigin: string;
  welcomeEmailStatus: string;
  emailError?: string;
  createdAt?: { seconds: number } | null;
}

interface AuthContextType {
  user: User | null;
  profile: ToolazonUserProfile | null;
  isAuthReady: boolean;
  isAdmin: boolean;
  appsScriptWebhookUrl: string;
  registrationLogs: RegistrationLogItem[];
  lastEmailStatusMessage: string | null;
  clearLastEmailStatus: () => void;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  updateUserDisplayName: (newName: string) => Promise<void>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  syncFavoritesToCloud: (favoriteIds: string[]) => Promise<void>;
  recordPdfProcessing: (entry: {
    toolView: string;
    toolTitle: string;
    fileName: string;
    fileSizeBytes: number;
    status?: 'completed' | 'failed';
  }) => Promise<void>;
  saveEmailWebhookUrl: (url: string) => Promise<void>;
  sendTestWelcomeEmail: () => Promise<{ ok: boolean; message: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getLocalFavoritesSnapshot(): string[] {
  try {
    const raw = window.localStorage.getItem('toolazon_favorite_tools_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === 'string').slice(0, 40);
      }
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

function getSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location) {
    return String(window.location.origin || window.location.href).slice(0, 300);
  }
  return 'Toolazon';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ToolazonUserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [appsScriptWebhookUrl, setAppsScriptWebhookUrl] = useState('');
  const [registrationLogs, setRegistrationLogs] = useState<RegistrationLogItem[]>([]);
  const [lastEmailStatusMessage, setLastEmailStatusMessage] = useState<string | null>(null);
  const [isAdminDocPresent, setIsAdminDocPresent] = useState(false);
  const [authRefreshTick, setAuthRefreshTick] = useState(0);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (BOOTSTRAPPED_ADMIN_EMAILS.includes((user.email || '').toLowerCase()) || isAdminDocPresent)
  );

  // Load public email config (Google Apps Script URL only — never secrets)
  useEffect(() => {
    const configPath = 'appSettings/emailConfig';
    const unsubscribe = onSnapshot(
      doc(db, 'appSettings', 'emailConfig'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setAppsScriptWebhookUrl(
            typeof data.appsScriptWebhookUrl === 'string' ? data.appsScriptWebhookUrl : ''
          );
        } else {
          setAppsScriptWebhookUrl('');
        }
      },
      (err) => {
        // Public config read failure should not crash anonymous visitors
        console.warn(`Could not read ${configPath}:`, err);
      }
    );
    return () => unsubscribe();
  }, []);

  // Listen for Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setIsAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setRegistrationLogs([]);
        setIsAdminDocPresent(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to signed-in user's profile & optional /admins/{uid} marker
  useEffect(() => {
    if (!isAuthReady || !user) return;

    const userDocRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            uid: String(data.uid || user.uid),
            email: String(data.email || user.email || ''),
            displayName: String(data.displayName || user.displayName || 'Toolazon User'),
            provider: data.provider === 'google.com' ? 'google.com' : 'password',
            role: 'user',
            favorites: Array.isArray(data.favorites) ? data.favorites.slice(0, 40) : [],
            welcomeEmailStatus: data.welcomeEmailStatus || 'pending',
            siteOrigin: typeof data.siteOrigin === 'string' ? data.siteOrigin : undefined,
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }
    );

    // Check /admins/{uid} only when verified
    if (user.emailVerified && !BOOTSTRAPPED_ADMIN_EMAILS.includes((user.email || '').toLowerCase())) {
      getDoc(doc(db, 'admins', user.uid))
        .then((snap) => setIsAdminDocPresent(snap.exists()))
        .catch(() => setIsAdminDocPresent(false));
    }

    return () => unsubProfile();
  }, [isAuthReady, user, authRefreshTick]);

  // If verified admin, subscribe to recent registrations log
  useEffect(() => {
    if (!isAuthReady || !user || !isAdmin) {
      setRegistrationLogs([]);
      return;
    }

    const q = query(
      collection(db, 'registrations'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const unsubLogs = onSnapshot(
      q,
      (snapshot) => {
        const items: RegistrationLogItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            adminEmail: String(data.adminEmail || ADMIN_NOTIFICATION_EMAIL),
            provider: String(data.provider || 'password'),
            siteOrigin: String(data.siteOrigin || ''),
            welcomeEmailStatus: String(data.welcomeEmailStatus || 'pending'),
            emailError: typeof data.emailError === 'string' ? data.emailError : undefined,
            createdAt: data.createdAt || null,
          };
        });
        setRegistrationLogs(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'registrations');
      }
    );

    return () => unsubLogs();
  }, [isAuthReady, user, isAdmin]);

  const fetchLatestAppsScriptUrl = useCallback(async (): Promise<string> => {
    if (isValidAppsScriptUrl(appsScriptWebhookUrl)) {
      return appsScriptWebhookUrl;
    }
    try {
      const snap = await getDoc(doc(db, 'appSettings', 'emailConfig'));
      if (snap.exists() && typeof snap.data().appsScriptWebhookUrl === 'string') {
        return snap.data().appsScriptWebhookUrl.trim();
      }
    } catch {
      // Ignore read fallback failure
    }
    return '';
  }, [appsScriptWebhookUrl]);

  const handleNewUserProvisionAndWelcomeEmail = useCallback(
    async (
      firebaseUser: User,
      displayName: string,
      provider: 'password' | 'google.com'
    ) => {
      const cleanName = displayName.trim().slice(0, 100) || 'Toolazon User';
      const cleanEmail = (firebaseUser.email || '').trim().slice(0, 254);
      const favorites = getLocalFavoritesSnapshot();
      const siteOrigin = getSiteOrigin();

      const userPath = `users/${firebaseUser.uid}`;
      const regPath = `registrations/${firebaseUser.uid}`;

      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email: cleanEmail,
          displayName: cleanName,
          provider,
          role: 'user',
          favorites,
          welcomeEmailStatus: 'pending',
          siteOrigin,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }

      try {
        await setDoc(doc(db, 'registrations', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email: cleanEmail,
          displayName: cleanName,
          adminEmail: ADMIN_NOTIFICATION_EMAIL,
          provider,
          siteOrigin,
          welcomeEmailStatus: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, regPath);
      }

      const webhookUrl = await fetchLatestAppsScriptUrl();
      const result = await dispatchWelcomeEmails({
        userName: cleanName,
        userEmail: cleanEmail,
        uid: firebaseUser.uid,
        provider,
        appsScriptWebhookUrl: webhookUrl,
      });

      setLastEmailStatusMessage(result.message);

      try {
        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          welcomeEmailStatus: result.status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }

      try {
        await updateDoc(doc(db, 'registrations', firebaseUser.uid), {
          welcomeEmailStatus: result.status,
          ...(result.ok ? {} : { emailError: result.message.slice(0, 400) }),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, regPath);
      }
    },
    [fetchLatestAppsScriptUrl]
  );

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cleanName = name.trim().slice(0, 100) || 'Toolazon User';
    const cleanEmail = email.trim();

    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    await updateProfile(credential.user, { displayName: cleanName });

    // Send built-in Firebase email verification link too
    try {
      await sendEmailVerification(credential.user);
    } catch {
      // Do not fail registration if verification email throttle occurs
    }

    await handleNewUserProvisionAndWelcomeEmail(credential.user, cleanName, 'password');
  };

  const loginWithEmail = async (email: string, password: string) => {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    // Ensure profile exists for legacy accounts if missing
    const userDocRef = doc(db, 'users', credential.user.uid);
    try {
      const snap = await getDoc(userDocRef);
      if (!snap.exists()) {
        await setDoc(userDocRef, {
          uid: credential.user.uid,
          email: (credential.user.email || email).trim().slice(0, 254),
          displayName: (credential.user.displayName || email.split('@')[0] || 'Toolazon User').slice(0, 100),
          provider: 'password',
          role: 'user',
          favorites: getLocalFavoritesSnapshot(),
          welcomeEmailStatus: 'needs_setup',
          siteOrigin: getSiteOrigin(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore profile backfill check error
    }
  };

  const loginWithGoogle = async () => {
    const credential = await signInWithPopup(auth, googleProvider);
    const additionalInfo = getAdditionalUserInfo(credential);
    const userDocRef = doc(db, 'users', credential.user.uid);

    let isFirstRegistration = Boolean(additionalInfo?.isNewUser);
    if (!isFirstRegistration) {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          isFirstRegistration = true;
        }
      } catch {
        // Proceed gracefully
      }
    }

    if (isFirstRegistration) {
      await handleNewUserProvisionAndWelcomeEmail(
        credential.user,
        credential.user.displayName || credential.user.email?.split('@')[0] || 'Toolazon User',
        'google.com'
      );
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    setAuthRefreshTick((tick) => tick + 1);
    return Boolean(auth.currentUser.emailVerified);
  };

  const updateUserDisplayName = async (newName: string) => {
    if (!auth.currentUser) {
      throw new Error('You must be signed in to update your profile.');
    }
    const cleanName = newName.trim().slice(0, 100);
    if (!cleanName) {
      throw new Error('Display name cannot be empty.');
    }
    await updateProfile(auth.currentUser, { displayName: cleanName });
    const userPath = `users/${auth.currentUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    setUser(auth.currentUser);
    setAuthRefreshTick((tick) => tick + 1);
  };

  const changeUserPassword = async (currentPassword: string, newPassword: string) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('You must be signed in with an email account to change your password.');
    }
    const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
    await reauthenticateWithCredential(auth.currentUser, credential);
    await updatePassword(auth.currentUser, newPassword);
  };

  const logout = async () => {
    await signOut(auth);
    setLastEmailStatusMessage(null);
  };

  const syncFavoritesToCloud = useCallback(
    async (favoriteIds: string[]) => {
      if (!user) return;
      const bounded = favoriteIds.slice(0, 40).map((id) => String(id).slice(0, 64));
      const userPath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          favorites: bounded,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    },
    [user]
  );

  const recordPdfProcessing = useCallback(
    async (entry: {
      toolView: string;
      toolTitle: string;
      fileName: string;
      fileSizeBytes: number;
      status?: 'completed' | 'failed';
    }) => {
      if (!user) return;
      const historyId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const historyPath = `users/${user.uid}/processingHistory/${historyId}`;
      const cleanToolView = String(entry.toolView || 'pdf-tool').trim().slice(0, 64) || 'pdf-tool';
      const cleanToolTitle = String(entry.toolTitle || 'PDF Tool').trim().slice(0, 100) || 'PDF Tool';
      const cleanFileName = String(entry.fileName || 'document.pdf').trim().slice(0, 200) || 'document.pdf';
      const cleanSize = Math.max(0, Math.min(2147483648, Math.round(Number(entry.fileSizeBytes) || 0)));
      const cleanStatus: 'completed' | 'failed' = entry.status === 'failed' ? 'failed' : 'completed';

      try {
        await setDoc(doc(db, 'users', user.uid, 'processingHistory', historyId), {
          id: historyId,
          uid: user.uid,
          toolView: cleanToolView,
          toolTitle: cleanToolTitle,
          fileName: cleanFileName,
          fileSizeBytes: cleanSize,
          status: cleanStatus,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, historyPath);
      }
    },
    [user]
  );

  const saveEmailWebhookUrl = async (url: string) => {
    if (!user || !isAdmin) {
      throw new Error('Only verified administrators can update email settings.');
    }
    const cleanUrl = url.trim().slice(0, 500);
    if (cleanUrl !== '' && !isValidAppsScriptUrl(cleanUrl)) {
      throw new Error('Enter a valid https://script.google.com/macros/s/.../exec URL (or clear to disable).');
    }

    const path = 'appSettings/emailConfig';
    try {
      await setDoc(doc(db, 'appSettings', 'emailConfig'), {
        appsScriptWebhookUrl: cleanUrl,
        adminNotificationEmail: ADMIN_NOTIFICATION_EMAIL,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setAppsScriptWebhookUrl(cleanUrl);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const sendTestWelcomeEmail = async () => {
    if (!user) {
      return { ok: false, message: 'Sign in first to test email delivery.' };
    }
    const webhookUrl = await fetchLatestAppsScriptUrl();
    const res = await dispatchWelcomeEmails({
      userName: user.displayName || profile?.displayName || 'Admin Test',
      userEmail: user.email || ADMIN_NOTIFICATION_EMAIL,
      uid: user.uid,
      provider: profile?.provider || 'google.com',
      appsScriptWebhookUrl: webhookUrl,
    });
    return { ok: res.ok, message: res.message };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAuthReady,
        isAdmin,
        appsScriptWebhookUrl,
        registrationLogs,
        lastEmailStatusMessage,
        clearLastEmailStatus: () => setLastEmailStatusMessage(null),
        registerWithEmail,
        loginWithEmail,
        loginWithGoogle,
        sendPasswordReset,
        resendVerification,
        refreshVerificationStatus,
        updateUserDisplayName,
        changeUserPassword,
        logout,
        syncFavoritesToCloud,
        recordPdfProcessing,
        saveEmailWebhookUrl,
        sendTestWelcomeEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};
