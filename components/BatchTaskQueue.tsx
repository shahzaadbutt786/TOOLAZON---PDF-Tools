import React, { useRef, useState } from 'react';
import {
  Clock,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Download,
  Trash2,
  Plus,
  FileText,
  Archive,
} from 'lucide-react';
import JSZip from 'jszip';
import { useLanguage } from '../contexts/LanguageContext';
import {
  emitDocumentDownloaded,
  useUnsavedChanges,
} from '../contexts/UnsavedChangesContext';

export type QueueTaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface BatchQueueTask {
  id: string;
  file: File;
  status: QueueTaskStatus;
  outputUrl?: string;
  outputBlob?: Blob;
  outputFilename?: string;
  detailText?: string;
  error?: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function createBatchTasks(fileList: FileList | File[]): BatchQueueTask[] {
  return Array.from(fileList)
    .filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
    .map((file) => ({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      status: 'pending' as QueueTaskStatus,
    }));
}

export function revokeBatchTaskUrls(tasks: BatchQueueTask[]) {
  tasks.forEach((task) => {
    if (task.outputUrl) {
      try {
        URL.revokeObjectURL(task.outputUrl);
      } catch {
        // ignore
      }
    }
  });
}

export async function downloadBatchAsZip(
  tasks: BatchQueueTask[],
  zipFilename: string
): Promise<void> {
  const completed = tasks.filter(
    (t) => t.status === 'completed' && (t.outputBlob || t.outputUrl)
  );
  if (completed.length === 0) return;

  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const task of completed) {
    let name = task.outputFilename || task.file.name;
    if (usedNames.has(name)) {
      const dotIdx = name.lastIndexOf('.');
      const base = dotIdx > 0 ? name.slice(0, dotIdx) : name;
      const ext = dotIdx > 0 ? name.slice(dotIdx) : '';
      let counter = 2;
      while (usedNames.has(`${base} (${counter})${ext}`)) {
        counter++;
      }
      name = `${base} (${counter})${ext}`;
    }
    usedNames.add(name);

    if (task.outputBlob) {
      zip.file(name, task.outputBlob);
    } else if (task.outputUrl) {
      const res = await fetch(task.outputUrl);
      const blob = await res.blob();
      zip.file(name, blob);
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = zipFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  emitDocumentDownloaded();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface BatchTaskQueueProps {
  tasks: BatchQueueTask[];
  isProcessing: boolean;
  onAddFiles?: (files: FileList) => void;
  onRemoveTask?: (id: string) => void;
  onClearAll?: () => void;
  zipFilename?: string;
  compact?: boolean;
  maxWidthClass?: string;
}

const BatchTaskQueue: React.FC<BatchTaskQueueProps> = ({
  tasks,
  isProcessing,
  onAddFiles,
  onRemoveTask,
  onClearAll,
  zipFilename = 'toolazon_batch_output.zip',
  compact = false,
  maxWidthClass = 'max-w-2xl',
}) => {
  const { t } = useLanguage();
  const { markDirty, markDownloaded, clearDirty } = useUnsavedChanges();
  const addInputRef = useRef<HTMLInputElement>(null);
  const [zipping, setZipping] = useState(false);
  const prevCompletedKeysRef = useRef<Set<string>>(new Set());
  const prevTasksLenRef = useRef<number>(tasks.length);

  React.useEffect(() => {
    if (tasks.length === 0) {
      prevCompletedKeysRef.current.clear();
      if (prevTasksLenRef.current > 0) {
        clearDirty();
      }
      prevTasksLenRef.current = 0;
      return;
    }

    prevTasksLenRef.current = tasks.length;
    const nextKeys = new Set<string>();
    let hasNewCompleted = false;

    for (const task of tasks) {
      if (task.status === 'completed') {
        const key = `${task.id}:${task.outputUrl || ''}`;
        nextKeys.add(key);
        if (!prevCompletedKeysRef.current.has(key)) {
          hasNewCompleted = true;
        }
      }
    }

    prevCompletedKeysRef.current = nextKeys;
    if (hasNewCompleted) {
      markDirty();
    }
  }, [tasks, markDirty, clearDirty]);

  if (tasks.length === 0) return null;

  const pendingCount = tasks.filter((t) => t.status === 'pending').length;
  const processingCount = tasks.filter((t) => t.status === 'processing').length;
  const completedTasks = tasks.filter((t) => t.status === 'completed');
  const failedCount = tasks.filter((t) => t.status === 'failed').length;

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      await downloadBatchAsZip(tasks, zipFilename);
      markDownloaded();
    } finally {
      setZipping(false);
    }
  };

  return (
    <div
      className={`w-full ${maxWidthClass} bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden`}
    >
      {/* Queue Header */}
      <div className="px-4 py-3 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200">
          <span className="uppercase tracking-wider">
            {t('queue.title', 'Task Queue')}
          </span>
          <span
            className="px-2 py-0.5 rounded-full bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200"
            data-no-translate="true"
          >
            {tasks.length}
          </span>
          {pendingCount > 0 && (
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              • <span data-no-translate="true">{pendingCount}</span>{' '}
              {t('queue.pending', 'Pending')}
            </span>
          )}
          {processingCount > 0 && (
            <span className="text-brand-600 dark:text-brand-400 font-medium">
              • <span data-no-translate="true">{processingCount}</span>{' '}
              {t('queue.processing', 'Processing')}
            </span>
          )}
          {completedTasks.length > 0 && (
            <span className="text-green-600 dark:text-green-400 font-medium">
              • <span data-no-translate="true">{completedTasks.length}</span>{' '}
              {t('queue.completed', 'Completed')}
            </span>
          )}
          {failedCount > 0 && (
            <span className="text-red-600 dark:text-red-400 font-medium">
              • <span data-no-translate="true">{failedCount}</span>{' '}
              {t('queue.failed', 'Failed')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {completedTasks.length >= 2 && (
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipping || isProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold transition-colors"
            >
              {zipping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              <span>{t('queue.download_all', 'Download All (ZIP)')}</span>
            </button>
          )}

          {onAddFiles && !isProcessing && (
            <>
              <button
                type="button"
                onClick={() => addInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-400 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('queue.add_files', 'Add PDFs')}</span>
              </button>
              <input
                ref={addInputRef}
                type="file"
                accept=".pdf"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAddFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </>
          )}

          {onClearAll && !isProcessing && tasks.length > 1 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 py-1.5 text-xs font-medium text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
            >
              {t('queue.clear', 'Clear')}
            </button>
          )}
        </div>
      </div>

      {/* Task Rows */}
      <ul
        className={`divide-y divide-gray-100 dark:divide-slate-800 overflow-y-auto ${
          compact ? 'max-h-56' : 'max-h-72'
        }`}
      >
        {tasks.map((task, idx) => (
          <li
            key={task.id}
            className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
              task.status === 'processing'
                ? 'bg-brand-50 dark:bg-slate-800/80'
                : 'bg-white dark:bg-slate-900'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 text-left rtl:text-right">
              <span
                className="text-xs font-bold text-gray-400 dark:text-gray-500 w-5 shrink-0 text-center"
                data-no-translate="true"
              >
                #{idx + 1}
              </span>
              <FileText className="w-4 h-4 text-brand-500 shrink-0" />
              <div className="min-w-0 flex-1">
                <div
                  className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate"
                  data-no-translate="true"
                >
                  {task.file.name}
                </div>
                <div className="text-xs text-gray-400 dark:text-gray-500 flex flex-wrap items-center gap-2">
                  <span data-no-translate="true">{formatFileSize(task.file.size)}</span>
                  {task.detailText && (
                    <span className="text-green-600 dark:text-green-400 font-medium" data-no-translate="true">
                      • {task.detailText}
                    </span>
                  )}
                  {task.error && (
                    <span className="text-red-500 dark:text-red-400 font-medium">
                      • {task.error}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {task.status === 'pending' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-900">
                  <Clock className="w-3 h-3" />
                  <span>{t('queue.status_pending', 'Pending')}</span>
                </span>
              )}
              {task.status === 'processing' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{t('queue.status_processing', 'Processing')}</span>
                </span>
              )}
              {task.status === 'completed' && (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 dark:bg-green-950/60 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-900">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{t('queue.status_done', 'Done')}</span>
                  </span>
                  {task.outputUrl && (
                    <a
                      href={task.outputUrl}
                      download={task.outputFilename || task.file.name}
                      onClick={() => markDownloaded()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold transition-colors"
                      title={t('ui.download', 'Download')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('ui.download', 'Download')}</span>
                    </a>
                  )}
                </>
              )}
              {task.status === 'failed' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                  <AlertCircle className="w-3 h-3" />
                  <span>{t('queue.status_failed', 'Failed')}</span>
                </span>
              )}

              {onRemoveTask && !isProcessing && task.status !== 'processing' && (
                <button
                  type="button"
                  onClick={() => onRemoveTask(task.id)}
                  aria-label={t('queue.remove_task', 'Remove file')}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default BatchTaskQueue;
