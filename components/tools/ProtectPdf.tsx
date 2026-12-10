import React, { useState, useRef, useEffect } from 'react';
import { Lock, Shield, Download, Loader2, Check, RefreshCw, Eye, EyeOff, AlertCircle, Printer, Copy, Edit, PenTool } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';
import { useLanguage } from '../../contexts/LanguageContext';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';
import { ensureCdnLibsForView } from '../../utils/cdnLibs';

interface Permissions {
  print: boolean;
  modify: boolean;
  copy: boolean;
  annotate: boolean;
}

const ProtectPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'options' | 'processing' | 'success'>('upload');

  // Passwords
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  // UI State
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordStrength, setPasswordStrength] = useState(0);

  // Permissions
  const [permissions, setPermissions] = useState<Permissions>({
    print: true,
    modify: true,
    copy: true,
    annotate: true,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  useEffect(() => {
    let strength = 0;
    if (userPassword.length > 5) strength++;
    if (userPassword.length > 10) strength++;
    if (/[A-Z]/.test(userPassword)) strength++;
    if (/[0-9!@#$%^&*]/.test(userPassword)) strength++;
    setPasswordStrength(strength);
  }, [userPassword]);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;
    setTasks((prev) => [...prev, ...newTasks]);
    setStep('options');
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

  const handleProtect = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    if (userPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!userPassword) {
      setError('Please enter a password to encrypt the file(s).');
      return;
    }

    setStep('processing');
    setError(null);

    try {
      await ensureCdnLibsForView('protect-pdf');
    } catch (err: any) {
      setStep('options');
      setError(err?.message || 'Failed to load PDF encryption library. Please retry.');
      return;
    }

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
        const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
        const rawBytes = await pdfDoc.save();

        const encryptedBytes = await encryptPDF(rawBytes, userPassword, {
          ownerPassword: ownerPassword.trim() ? ownerPassword : userPassword,
          algorithm: 'AES-256',
          allowPrinting: permissions.print,
          allowModifying: permissions.modify,
          allowCopying: permissions.copy,
          allowAnnotating: permissions.annotate,
        });

        const blob = new Blob([encryptedBytes], { type: 'application/pdf' });
        const outputUrl = URL.createObjectURL(blob);

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `protected_${current.file.name}`,
                }
              : item
          )
        );
      } catch (err: any) {
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'failed',
                  error: err?.message || t('queue.err_protect', 'Encryption failed'),
                }
              : item
          )
        );
      }
    }

    setStep('success');
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setStep('upload');
    setUserPassword('');
    setConfirmPassword('');
    setOwnerPassword('');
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">Protect PDF</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Secure your sensitive PDF documents with industrial-grade encryption.
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <Lock className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            Upload PDF files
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
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const pendingOrFailedCount = tasks.filter(
    (item) => item.status === 'pending' || item.status === 'failed'
  ).length;

  if (step === 'options' || step === 'processing') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-10 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">Configure Security</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          Set your password and document permissions for all queued PDFs.
        </p>

        <div className="w-full max-w-2xl mb-6 flex justify-center">
          <BatchTaskQueue
            tasks={tasks}
            isProcessing={step === 'processing'}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={reset}
            zipFilename="protected_pdfs.zip"
          />
        </div>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 max-w-md w-full">
          {error && (
            <div className="mb-6 p-4 bg-red-50 dark:bg-red-950/50 border border-red-100 dark:border-red-900 text-red-700 dark:text-red-300 text-sm rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2">
                Open Password
              </label>
              <div className="relative group">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Enter strong password"
                  className="w-full border-2 border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-xl py-3 pl-4 pr-12 focus:border-brand-500 focus:ring-0 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <div className="mt-2 flex gap-1 h-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`flex-1 rounded-full transition-colors ${
                      passwordStrength >= level
                        ? passwordStrength < 3
                          ? 'bg-orange-400'
                          : 'bg-green-500'
                        : 'bg-gray-100 dark:bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2">
                Verify Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                className="w-full border-2 border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-xl py-3 px-4 focus:border-brand-500 focus:ring-0 outline-none transition-all"
              />
            </div>

            <div className="pt-4 border-t border-gray-100 dark:border-slate-800">
              <h4 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-4">
                Permissions
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <PermissionToggle
                  icon={Printer}
                  label="Printing"
                  active={permissions.print}
                  onClick={() => setPermissions({ ...permissions, print: !permissions.print })}
                />
                <PermissionToggle
                  icon={Copy}
                  label="Copying"
                  active={permissions.copy}
                  onClick={() => setPermissions({ ...permissions, copy: !permissions.copy })}
                />
                <PermissionToggle
                  icon={Edit}
                  label="Modifying"
                  active={permissions.modify}
                  onClick={() => setPermissions({ ...permissions, modify: !permissions.modify })}
                />
                <PermissionToggle
                  icon={PenTool}
                  label="Annotating"
                  active={permissions.annotate}
                  onClick={() => setPermissions({ ...permissions, annotate: !permissions.annotate })}
                />
              </div>
            </div>
          </div>

          <button
            onClick={handleProtect}
            disabled={step === 'processing' || !userPassword || pendingOrFailedCount === 0}
            className="w-full mt-8 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-100 dark:shadow-none flex items-center justify-center gap-2 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
          >
            {step === 'processing' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Shield className="w-5 h-5" />}
            {step === 'processing'
              ? 'Encrypting...'
              : tasks.length > 1
              ? `Protect ${pendingOrFailedCount} PDFs`
              : 'Protect PDF'}
          </button>
          <button
            onClick={reset}
            disabled={step === 'processing'}
            className="w-full mt-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm font-medium disabled:opacity-50"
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
        {completedTasks.length === 1 ? 'PDF Protected!' : 'PDFs Protected!'}
      </h2>

      <div className="bg-white dark:bg-slate-900 p-10 rounded-2xl shadow-xl border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-20 h-20 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-8">
          <Check className="w-10 h-10" />
        </div>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10">
          {completedTasks.length === 1
            ? 'Your document has been encrypted and permissions have been applied.'
            : `${completedTasks.length} of ${tasks.length} PDF files encrypted successfully.`}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-10 rounded-xl shadow-lg shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 transition-all transform hover:-translate-y-1"
            >
              <Download className="w-6 h-6" /> Download Now
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'protected_pdfs.zip')}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-10 rounded-xl shadow-lg shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 transition-all transform hover:-translate-y-1"
            >
              <Download className="w-6 h-6" /> Download All (ZIP)
            </button>
          ) : null}

          <button
            onClick={reset}
            className="bg-white dark:bg-slate-800 border-2 border-gray-100 dark:border-slate-700 text-gray-600 dark:text-gray-200 font-bold py-4 px-8 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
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
          setStep('options');
        }}
        zipFilename="protected_pdfs.zip"
      />
    </div>
  );
};

const PermissionToggle = ({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: any;
  label: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${
      active
        ? 'border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
        : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/60 text-gray-400 dark:text-gray-500 opacity-70'
    }`}
  >
    <div
      className={`p-2 rounded-lg ${
        active
          ? 'bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-300'
          : 'bg-gray-100 dark:bg-slate-700 text-gray-400'
      }`}
    >
      <Icon className="w-4 h-4" />
    </div>
    <span className="text-xs font-bold">{label}</span>
  </button>
);

export default ProtectPdf;