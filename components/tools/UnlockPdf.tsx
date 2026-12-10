import React, { useState, useRef, useEffect } from 'react';
import { Lock, Unlock, Download, Loader2, Check, RefreshCw, ChevronDown, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { decryptPDF } from '@pdfsmaller/pdf-decrypt';
import { useLanguage } from '../../contexts/LanguageContext';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';
import { ensureCdnLibsForView } from '../../utils/cdnLibs';

const UnlockPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'password' | 'processing' | 'success'>('upload');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;
    setTasks((prev) => [...prev, ...newTasks]);
    setStep('password');
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const removeTask = (id: string) => {
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) setStep('upload');
      return next;
    });
  };

  const handleUnlock = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setStep('processing');
    setError(null);

    try {
      await ensureCdnLibsForView('unlock-pdf');
    } catch (err: any) {
      setStep('password');
      setError(err?.message || 'Failed to load PDF decryption library. Please retry.');
      return;
    }

    let successCount = 0;

    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: 'processing', error: undefined }
            : item
        )
      );

      try {
        const arrayBuffer = await current.file.arrayBuffer();
        const decryptedBytes = await decryptPDF(new Uint8Array(arrayBuffer), password);
        const blob = new Blob([decryptedBytes], { type: 'application/pdf' });
        const outputUrl = URL.createObjectURL(blob);
        successCount++;

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `unlocked_${current.file.name}`,
                }
              : item
          )
        );
      } catch (err: any) {
        const msg =
          err?.message &&
          (err.message.toLowerCase().includes('password') ||
            err.message.toLowerCase().includes('incorrect') ||
            err.message.toLowerCase().includes('failed'))
            ? t('queue.err_password', 'Incorrect password')
            : t('queue.err_unlock', 'Failed to unlock PDF');

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id ? { ...item, status: 'failed', error: msg } : item
          )
        );
      }
    }

    if (successCount === 0) {
      setStep('password');
      setError('Incorrect password or unable to decrypt queued file(s). Please try again.');
    } else {
      setStep('success');
    }
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setStep('upload');
    setPassword('');
    setError(null);
  };

  if (step === 'upload') {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">Unlock PDF</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Remove PDF password security, giving you the freedom to use your data as you want.
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <Unlock className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            Upload PDF files
            <ChevronDown className="w-5 h-5 ml-2" />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-400 dark:text-gray-500 mt-4">
            Select one or multiple PDF files, or drag and drop them here
          </p>
        </div>

        <div className="mt-16 max-w-2xl text-center">
          <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-2">How to unlock PDF</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Upload your password-protected PDF files. Enter the password to verify you have access. Once unlocked, download versions without restrictions.
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const pendingOrFailedCount = tasks.filter(
    (item) => item.status === 'pending' || item.status === 'failed'
  ).length;

  if (step === 'password' || step === 'processing') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">
          {step === 'processing' ? 'Processing...' : 'Enter Password'}
        </h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          {step === 'processing' ? 'Unlocking queued documents...' : 'Enter the password to unlock queued PDFs.'}
        </p>

        <div className="w-full max-w-2xl mb-6 flex justify-center">
          <BatchTaskQueue
            tasks={tasks}
            isProcessing={step === 'processing'}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={reset}
            zipFilename="unlocked_pdfs.zip"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-md w-full">
          <div className="flex items-center justify-center mb-6">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-950/60 text-red-500 dark:text-red-400 rounded-full flex items-center justify-center">
              {step === 'processing' ? <Loader2 className="w-8 h-8 animate-spin" /> : <Lock className="w-8 h-8" />}
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm rounded flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="relative mb-6">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter PDF Password"
              disabled={step === 'processing'}
              className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md py-3 pl-4 pr-12 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none disabled:bg-gray-50 dark:disabled:bg-slate-800"
              onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={step === 'processing'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 disabled:opacity-50"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          <button
            onClick={handleUnlock}
            disabled={step === 'processing' || !password || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-3 rounded-lg shadow-md flex items-center justify-center gap-2 transition-colors"
          >
            {step === 'processing' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Unlock className="w-5 h-5" />}
            {step === 'processing'
              ? 'Unlocking...'
              : tasks.length > 1
              ? `Unlock ${pendingOrFailedCount} PDFs`
              : 'Unlock PDF'}
          </button>

          <button
            onClick={reset}
            disabled={step === 'processing'}
            className="w-full mt-4 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 text-sm font-medium disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-16 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
        {completedTasks.length === 1 ? 'Your PDF is unlocked!' : 'Unlocked PDFs Ready!'}
      </h2>

      <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-8 h-8" />
        </div>
        <p className="text-gray-500 dark:text-gray-400 mb-8">
          {completedTasks.length === 1
            ? 'Password and restrictions have been removed.'
            : `${completedTasks.length} of ${tasks.length} PDF files unlocked successfully.`}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" /> Download PDF
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'unlocked_pdfs.zip')}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" /> Download All (ZIP)
            </button>
          ) : null}

          <button
            onClick={reset}
            className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Start Over
          </button>
        </div>
      </div>

      <BatchTaskQueue
        tasks={tasks}
        isProcessing={false}
        onAddFiles={(files) => {
          addFiles(files);
          setStep('password');
        }}
        zipFilename="unlocked_pdfs.zip"
      />
    </div>
  );
};

export default UnlockPdf;