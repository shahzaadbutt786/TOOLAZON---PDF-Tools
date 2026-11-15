import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  ShieldCheck,
  Copy,
  Send,
  Settings,
  RefreshCw,
  KeyRound,
  Save,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { View } from '../types';
import {
  ADMIN_NOTIFICATION_EMAIL,
  TOOLAZON_APPS_SCRIPT_CODE,
} from '../services/emailService';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register';
  onNavigate?: (view: View) => void;
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  const message = error instanceof Error ? error.message : String(error);

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'For security, please verify your current password or sign out and sign in again before changing your password.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Firebase Console -> Authentication -> Sign-in method -> Email/Password, or use Continue with Google.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not allowlisted for Google Sign-In yet. Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message || 'Authentication failed. Please try again.';
}

const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'login',
  onNavigate,
}) => {
  const { t } = useLanguage();
  const {
    user,
    profile,
    isAdmin,
    appsScriptWebhookUrl,
    registrationLogs,
    lastEmailStatusMessage,
    clearLastEmailStatus,
    registerWithEmail,
    loginWithEmail,
    loginWithGoogle,
    sendPasswordReset,
    resendVerification,
    refreshVerificationStatus,
    updateUserDisplayName,
    changeUserPassword,
    logout,
    saveEmailWebhookUrl,
    sendTestWelcomeEmail,
  } = useAuth();

  // Guest form state
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Account dashboard tabs & forms
  const [accountTab, setAccountTab] = useState<'profile' | 'security' | 'admin'>('profile');
  const [editName, setEditName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);

  // Security password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Admin panel state
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [webhookInput, setWebhookInput] = useState(appsScriptWebhookUrl);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    setWebhookInput(appsScriptWebhookUrl);
  }, [appsScriptWebhookUrl]);

  useEffect(() => {
    setEditName(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setInfoMsg(null);
      setMode(initialMode);
      setAccountTab('profile');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const isPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password') || profile?.provider === 'password'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        if (!name.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await registerWithEmail(name, email, password);
        setPassword('');
        setConfirmPassword('');
        setInfoMsg('Account created successfully!');
      } else if (mode === 'login') {
        await loginWithEmail(email, password);
        setPassword('');
        onClose();
      } else {
        await sendPasswordReset(email);
        setInfoMsg(`Password reset email sent to ${email.trim()}. Check your inbox.`);
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSavingName(true);
    try {
      await updateUserDisplayName(editName);
      setInfoMsg('Display name updated.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setInfoMsg('Your password has been updated.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSendResetForSignedInUser = async () => {
    if (!user?.email) return;
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordReset(user.email);
      setInfoMsg(`Password reset link sent to ${user.email}.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await resendVerification();
      setInfoMsg('Verification email resent! Click the link in your inbox, then tap "Check status".');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    }
  };

  const handleCheckVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setCheckingVerify(true);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        setInfoMsg('Your email is now verified!');
      } else {
        setInfoMsg('Not verified yet. Open the verification link in your email inbox first.');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSavingWebhook(true);
    try {
      await saveEmailWebhookUrl(webhookInput);
      setInfoMsg(
        webhookInput.trim()
          ? `Apps Script mailer URL saved! New registrations will send welcome emails to users and ${ADMIN_NOTIFICATION_EMAIL}.`
          : 'Apps Script mailer URL cleared.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save URL.');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleTestEmail = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setTestingEmail(true);
    try {
      const res = await sendTestWelcomeEmail();
      if (res.ok) {
        setInfoMsg(res.message);
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setTestingEmail(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(TOOLAZON_APPS_SCRIPT_CODE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      setErrorMsg('Could not copy automatically. Please select and copy the script manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-500 text-white font-bold flex items-center justify-center text-sm shadow-sm">
              T
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {user
                ? t('auth.account_title', 'Your Toolazon Account')
                : mode === 'register'
                ? t('auth.create_account', 'Create Toolazon Account')
                : mode === 'reset'
                ? t('auth.reset_password', 'Reset Password')
                : t('auth.login_title', 'Sign in to Toolazon')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('ui.cancel', 'Close')}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto space-y-5">
          {lastEmailStatusMessage && (
            <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-brand-50 dark:bg-brand-950 border border-brand-200 dark:border-brand-800 text-sm text-brand-800 dark:text-brand-200">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
                <span>{lastEmailStatusMessage}</span>
              </div>
              <button
                type="button"
                onClick={clearLastEmailStatus}
                className="text-brand-500 hover:text-brand-700 dark:hover:text-brand-300 shrink-0"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!user ? (
            <>
              {/* Auth Mode Tabs */}
              {mode !== 'reset' && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-sm font-semibold transition-all ${
                      mode === 'login'
                        ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    {t('auth.login', 'Log in')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-sm font-semibold transition-all ${
                      mode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    {t('auth.register', 'Register')}
                  </button>
                </div>
              )}

              {/* Google Sign-In Button */}
              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleSignIn}
                    className="w-full py-3 px-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>
                      {mode === 'register'
                        ? t('auth.google_register', 'Sign up with Google')
                        : t('auth.google_login', 'Continue with Google')}
                    </span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-gray-200 dark:border-slate-800" />
                    <span className="px-3 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase">
                      {t('auth.or_email', 'or with email')}
                    </span>
                    <div className="flex-grow border-t border-gray-200 dark:border-slate-800" />
                  </div>
                </>
              )}

              {/* Email/Password Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                      {t('auth.full_name', 'Full Name')}
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-gray-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full pl-10 pr-4 rtl:pl-4 rtl:pr-10 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                    {t('auth.email', 'Email Address')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-4 rtl:pl-4 rtl:pr-10 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        {t('auth.password', 'Password')}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                        >
                          {t('auth.forgot_password', 'Forgot password?')}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 rtl:right-auto rtl:left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                      {t('auth.confirm_password', 'Confirm Password')}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-4 rtl:pl-4 rtl:pr-10 py-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {mode === 'register'
                      ? t('auth.create_account_btn', 'Create Free Account')
                      : mode === 'reset'
                      ? t('auth.send_reset', 'Send Reset Link')
                      : t('auth.sign_in_btn', 'Sign In')}
                  </span>
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="w-full text-center text-xs font-semibold text-gray-500 hover:text-brand-600 dark:hover:text-brand-400"
                  >
                    {t('auth.back_to_login', 'Back to Sign in')}
                  </button>
                )}
              </form>
            </>
          ) : (
            /* Signed-in Full Account Dashboard */
            <div className="space-y-5">
              {/* Account Summary Header */}
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-brand-500 text-white font-bold text-base flex items-center justify-center shrink-0">
                    {(profile?.displayName || user.displayName || user.email || 'U')
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-gray-900 dark:text-white truncate" data-no-translate="true">
                        {profile?.displayName || user.displayName || 'Toolazon User'}
                      </p>
                      {isAdmin && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 dark:text-brand-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate" data-no-translate="true">
                      {user.email}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
                      {user.emailVerified ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('auth.verified', 'Email verified')}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={handleResendVerification}
                            className="text-amber-600 dark:text-amber-400 font-medium hover:underline"
                          >
                            {t('auth.resend_verification', 'Email unverified · Resend link')}
                          </button>
                          <button
                            type="button"
                            disabled={checkingVerify}
                            onClick={handleCheckVerification}
                            className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 font-semibold hover:underline disabled:opacity-60"
                          >
                            <RefreshCw className={`w-3 h-3 ${checkingVerify ? 'animate-spin' : ''}`} />
                            <span>{t('auth.check_verification', 'Check status')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 transition-colors shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('auth.logout', 'Sign out')}</span>
                </button>
              </div>

              {/* Account Section Tabs */}
              <div className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-xl bg-gray-100 dark:bg-slate-800`}>
                <button
                  type="button"
                  onClick={() => {
                    setAccountTab('profile');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                    accountTab === 'profile'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {t('auth.profile_tab', 'Profile')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccountTab('security');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                    accountTab === 'security'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                  }`}
                >
                  {t('auth.security_tab', 'Security')}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountTab('admin');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      accountTab === 'admin'
                        ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                    }`}
                  >
                    {t('auth.admin_tab', 'Email & Logs')}
                  </button>
                )}
              </div>

              {/* Tab 1: Profile */}
              {accountTab === 'profile' && (
                <div className="space-y-4">
                  <form onSubmit={handleSaveName} className="space-y-2.5">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                      {t('auth.full_name', 'Full Name')}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                      <button
                        type="submit"
                        disabled={savingName}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                      >
                        {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>{t('auth.save_name', 'Save Name')}</span>
                      </button>
                    </div>
                  </form>

                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs text-gray-600 dark:text-gray-300 space-y-2">
                    <div className="flex items-center justify-between">
                      <span>{t('auth.favorites_synced', 'Pinned tools synced across devices:')}</span>
                      <strong className="text-gray-900 dark:text-white tabular-nums" data-no-translate="true">
                        {profile?.favorites?.length ?? 0}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Sign-in method:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-100" data-no-translate="true">
                        {isPasswordProvider ? 'Email & Password' : 'Google Account'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Welcome email status:</span>
                      <span className="font-semibold text-gray-800 dark:text-gray-100" data-no-translate="true">
                        {profile?.welcomeEmailStatus || 'active'}
                      </span>
                    </div>
                  </div>

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('profile');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 hover:bg-brand-100 dark:hover:bg-brand-900 text-brand-700 dark:text-brand-300 text-xs font-bold transition-colors"
                    >
                      {t('profile.view_profile', 'Profile & PDF History')}
                    </button>
                  )}
                </div>
              )}

              {/* Tab 2: Security */}
              {accountTab === 'security' && (
                <div className="space-y-4">
                  {isPasswordProvider ? (
                    <form onSubmit={handleChangePassword} className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                        <KeyRound className="w-4 h-4 text-brand-500" />
                        <span>{t('auth.change_password', 'Change Password')}</span>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                          {t('auth.current_password', 'Current Password')}
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                            {t('auth.new_password', 'New Password')}
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                            {t('auth.confirm_password', 'Confirm Password')}
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="w-full py-2.5 px-4 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                      >
                        {changingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{t('auth.change_password', 'Change Password')}</span>
                      </button>
                    </form>
                  ) : (
                    <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs text-gray-600 dark:text-gray-300 space-y-2">
                      <p className="font-semibold text-gray-800 dark:text-gray-100">
                        Managed via Google Sign-In
                      </p>
                      <p>
                        Your password and two-factor security are managed directly by your Google account (
                        <span data-no-translate="true">{user.email}</span>).
                      </p>
                    </div>
                  )}

                  {user.email && (
                    <button
                      type="button"
                      onClick={handleSendResetForSignedInUser}
                      className="w-full py-2 px-3 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                    >
                      Send password reset link to {user.email}
                    </button>
                  )}
                </div>
              )}

              {/* Tab 3: Admin Email & Blogger Configuration */}
              {isAdmin && accountTab === 'admin' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                      <Settings className="w-4 h-4 text-brand-500" />
                      <span>Blogger Email &amp; Registration Admin</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAdminSetup(!showAdminSetup)}
                      className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      {showAdminSetup ? 'Hide Apps Script Code' : 'View Apps Script Setup'}
                    </button>
                  </div>

                  <form onSubmit={handleSaveWebhook} className="space-y-2.5">
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300">
                      Google Apps Script Web App URL (Sends real Gmail welcome &amp; admin alert to{' '}
                      <span data-no-translate="true">{ADMIN_NOTIFICATION_EMAIL}</span>)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={webhookInput}
                        onChange={(e) => setWebhookInput(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                      <button
                        type="submit"
                        disabled={savingWebhook}
                        className="px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                      >
                        {savingWebhook ? 'Saving...' : 'Save URL'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-gray-400 dark:text-gray-500">
                        Saved in Firestore so Blogger templates pick it up immediately.
                      </span>
                      <button
                        type="button"
                        disabled={testingEmail}
                        onClick={handleTestEmail}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline disabled:opacity-60 whitespace-nowrap"
                      >
                        {testingEmail ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Send Test Email</span>
                      </button>
                    </div>
                  </form>

                  {showAdminSetup && (
                    <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-gray-800 dark:text-gray-100">
                          Apps Script (Deploy under toolazon@gmail.com)
                        </p>
                        <button
                          type="button"
                          onClick={handleCopyScript}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold hover:border-brand-400"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedScript ? 'Copied!' : 'Copy Code.gs'}</span>
                        </button>
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-gray-600 dark:text-gray-300">
                        <li>Open <strong>script.google.com</strong> logged in as <strong>{ADMIN_NOTIFICATION_EMAIL}</strong>.</li>
                        <li>Create a New Project and paste the copied code into <code>Code.gs</code>.</li>
                        <li>Click <strong>Deploy &rarr; New deployment &rarr; Web app</strong>, set Execute as <strong>Me</strong> and Who has access <strong>Anyone</strong>, then paste the <code>/exec</code> URL above.</li>
                      </ol>
                      <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] overflow-x-auto max-h-40" data-no-translate="true">
                        {TOOLAZON_APPS_SCRIPT_CODE}
                      </pre>
                    </div>
                  )}

                  {registrationLogs.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider">
                        Recent Registrations ({registrationLogs.length})
                      </p>
                      <div className="border border-gray-200 dark:border-slate-800 rounded-xl divide-y divide-gray-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                        {registrationLogs.map((reg) => (
                          <div
                            key={reg.uid}
                            className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                            data-no-translate="true"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-gray-800 dark:text-gray-200 truncate">
                                {reg.displayName} ({reg.email})
                              </p>
                              <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                                {reg.provider} · {reg.siteOrigin}
                              </p>
                            </div>
                            <span
                              className={`font-semibold shrink-0 ${
                                reg.welcomeEmailStatus.startsWith('sent')
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : reg.welcomeEmailStatus === 'failed'
                                  ? 'text-red-500'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {reg.welcomeEmailStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
