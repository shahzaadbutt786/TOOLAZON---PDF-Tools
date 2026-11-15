import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Star,
  Trash2,
  User as UserIcon,
  AlertCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { useLanguage } from '../contexts/LanguageContext';
import { View } from '../types';
import { getToolMetaForView, isToolView } from '../utils/toolNavigation';

export interface ProcessingHistoryRecord {
  id: string;
  uid: string;
  toolView: string;
  toolTitle: string;
  fileName: string;
  fileSizeBytes: number;
  status: 'completed' | 'failed';
  createdAt: Timestamp | null;
}

interface UserProfileProps {
  onNavigate: (view: View) => void;
  onOpenAuthModal: (mode?: 'login' | 'register') => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatTimestamp(ts: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

const UserProfile: React.FC<UserProfileProps> = ({
  onNavigate,
  onOpenAuthModal,
}) => {
  const { t } = useLanguage();
  const {
    user,
    profile,
    isAuthReady,
    isAdmin,
    updateUserDisplayName,
    resendVerification,
    refreshVerificationStatus,
    logout,
  } = useAuth();
  const { favorites } = useFavorites();

  const [history, setHistory] = useState<ProcessingHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  const [editName, setEditName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setEditName(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  // Fetch recent PDF processing history directly from Firestore for the signed-in user
  useEffect(() => {
    if (!isAuthReady) return;
    if (!user) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }

    setHistoryLoading(true);
    const historyPath = `users/${user.uid}/processingHistory`;
    const historyQuery = query(
      collection(db, 'users', user.uid, 'processingHistory'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      historyQuery,
      (snapshot) => {
        const records: ProcessingHistoryRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            uid: String(data.uid || user.uid),
            toolView: String(data.toolView || 'pdf-tool'),
            toolTitle: String(data.toolTitle || 'PDF Tool'),
            fileName: String(data.fileName || 'document.pdf'),
            fileSizeBytes: Number(data.fileSizeBytes) || 0,
            status: data.status === 'failed' ? 'failed' : 'completed',
            createdAt: (data.createdAt as Timestamp) || null,
          };
        });
        setHistory(records);
        setHistoryLoading(false);
      },
      (error) => {
        setHistoryLoading(false);
        handleFirestoreError(error, OperationType.LIST, historyPath);
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSavingName(true);
    try {
      await updateUserDisplayName(editName);
      setStatusMessage('Display name updated in your profile.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update display name.');
    } finally {
      setSavingName(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await resendVerification();
      setStatusMessage('Verification link sent. Open your email and click "Check status".');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not send verification email.');
    }
  };

  const handleCheckVerification = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setCheckingVerify(true);
    try {
      const verified = await refreshVerificationStatus();
      setStatusMessage(
        verified
          ? 'Your email address is verified.'
          : 'Not verified yet. Open the verification link sent to your inbox first.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not refresh status.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleDeleteHistoryItem = async (historyId: string) => {
    if (!user) return;
    setErrorMessage(null);
    setDeletingId(historyId);
    const docPath = `users/${user.uid}/processingHistory/${historyId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'processingHistory', historyId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllHistory = async () => {
    if (!user || history.length === 0) return;
    setErrorMessage(null);
    setClearingAll(true);
    try {
      await Promise.all(
        history.map((item) =>
          deleteDoc(doc(db, 'users', user.uid, 'processingHistory', item.id)).catch((error) => {
            handleFirestoreError(
              error,
              OperationType.DELETE,
              `users/${user.uid}/processingHistory/${item.id}`
            );
          })
        )
      );
      setStatusMessage('Recent PDF processing history cleared.');
    } finally {
      setClearingAll(false);
    }
  };

  if (!isAuthReady) {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin text-brand-500 mb-3" />
        <p className="text-sm font-medium">Loading your Toolazon profile...</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm p-8 sm:p-10 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950 border border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
            <UserIcon className="w-7 h-7" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {t('profile.sign_in_required', 'Sign in to view your profile & history')}
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {t(
                'profile.sign_in_desc',
                'Sign in or create a free Toolazon account to sync pinned tools and keep a cloud record of your recent PDF operations.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuthModal('login')}
              className="px-6 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold shadow-sm transition-colors"
            >
              {t('nav.login', 'Log in')}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuthModal('register')}
              className="px-6 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-white text-sm font-bold transition-colors"
            >
              {t('nav.signup', 'Sign up')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-4 py-2.5 text-sm font-semibold text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
            >
              {t('profile.back_home', 'Back to All Tools')}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const displayName = profile?.displayName || user.displayName || 'Toolazon User';
  const isPasswordAccount = Boolean(
    user.providerData?.some((p) => p.providerId === 'password') || profile?.provider === 'password'
  );

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('profile.back_home', 'Back to All Tools')}</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
            {t('profile.title', 'My Profile & Activity')}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {t(
              'profile.subtitle',
              'Manage your Toolazon account details and review your recent PDF processing history synced in the cloud.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAuthModal('login')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>{t('profile.account_settings', 'Security & Settings')}</span>
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('auth.logout', 'Sign out')}</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* User Details Card */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-500 text-white font-bold text-xl flex items-center justify-center shrink-0 shadow-sm" data-no-translate="true">
              {displayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white truncate" data-no-translate="true">
                  {displayName}
                </h2>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 dark:text-brand-400 shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5" data-no-translate="true">
                {user.email}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs">
                {user.emailVerified ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('auth.verified', 'Email verified')}
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      className="text-amber-600 dark:text-amber-400 font-semibold hover:underline"
                    >
                      Resend verification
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

          <form onSubmit={handleSaveName} className="space-y-2 pt-4 border-t border-gray-100 dark:border-slate-800">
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
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                disabled={savingName}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{t('auth.save_name', 'Save Name')}</span>
              </button>
            </div>
          </form>

          {/* Summary Details */}
          <dl className="pt-4 border-t border-gray-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>Sign-in Method</span>
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-white" data-no-translate="true">
                {isPasswordAccount ? 'Email & Password' : 'Google Account'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5" />
                <span>Pinned Favorite Tools</span>
              </dt>
              <dd className="font-bold text-gray-900 dark:text-white tabular-nums" data-no-translate="true">
                {favorites.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                <span>Recent PDF Jobs</span>
              </dt>
              <dd className="font-bold text-gray-900 dark:text-white tabular-nums" data-no-translate="true">
                {history.length}
              </dd>
            </div>
          </dl>
        </div>

        {/* Recent PDF Processing History Card */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-brand-500" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                {t('profile.history_title', 'Recent PDF Processing History')}
              </h2>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleClearAllHistory}
                className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 transition-colors"
              >
                {clearingAll ? 'Clearing...' : t('favorites.clear_all', 'Clear all')}
              </button>
            )}
          </div>

          {historyLoading ? (
            <div className="p-12 flex flex-col items-center justify-center text-gray-500 dark:text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin text-brand-500 mb-2" />
              <p className="text-sm">Fetching PDF processing history from Firestore...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="p-10 sm:p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-gray-500 flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <p className="text-base font-bold text-gray-800 dark:text-gray-100">
                  {t('profile.history_empty', 'No PDF processing history recorded yet.')}
                </p>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                  {t(
                    'profile.history_empty_desc',
                    'Whenever you process and download a file using any Toolazon PDF tool while signed in, it will appear here automatically.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                <span>{t('profile.explore_tools', 'Explore PDF Tools')}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-slate-800">
              {history.map((item) => {
                const targetView = isToolView(item.toolView) ? item.toolView : undefined;
                const toolMeta = targetView ? getToolMetaForView(targetView) : undefined;
                const ToolIcon = toolMeta?.icon || FileText;

                return (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-gray-50/80 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950 border border-brand-100 dark:border-brand-900 flex items-center justify-center shrink-0">
                        <ToolIcon className={`w-5 h-5 ${toolMeta?.color || 'text-brand-500'}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <p
                            className="text-sm font-bold text-gray-900 dark:text-white truncate max-w-[260px] sm:max-w-sm"
                            data-no-translate="true"
                          >
                            {item.fileName}
                          </p>
                          <span
                            className={`text-xs font-semibold ${
                              item.status === 'failed'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {item.status === 'failed' ? 'Failed' : 'Completed'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500 dark:text-gray-400">
                          {targetView ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(targetView)}
                              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                            >
                              {item.toolTitle}
                            </button>
                          ) : (
                            <span className="font-semibold">{item.toolTitle}</span>
                          )}
                          <span className="tabular-nums" data-no-translate="true">
                            {formatBytes(item.fileSizeBytes)}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums" data-no-translate="true">
                            <Clock className="w-3 h-3" />
                            {formatTimestamp(item.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDeleteHistoryItem(item.id)}
                      aria-label={`Remove ${item.fileName} from history`}
                      className="p-2 rounded-lg text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 transition-colors shrink-0"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default UserProfile;
