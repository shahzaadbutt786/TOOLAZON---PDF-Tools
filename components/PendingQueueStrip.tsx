import React, { useRef, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Archive,
  Download,
  X,
  ListChecks,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { BatchQueueTask, downloadBatchAsZip } from './BatchTaskQueue';

interface PendingQueueStripProps {
  tasks: BatchQueueTask[];
  activeTaskId: string | null;
  isProcessing: boolean;
  onSelectTask: (task: BatchQueueTask) => void;
  onAddFiles: (files: FileList) => void;
  onRemoveTask: (id: string) => void;
  zipFilename?: string;
}

const PendingQueueStrip: React.FC<PendingQueueStripProps> = ({
  tasks,
  activeTaskId,
  isProcessing,
  onSelectTask,
  onAddFiles,
  onRemoveTask,
  zipFilename = 'processed_pdfs.zip',
}) => {
  const { t } = useLanguage();
  const addInputRef = useRef<HTMLInputElement>(null);
  const [zipping, setZipping] = useState(false);

  if (tasks.length === 0) return null;

  const pendingCount = tasks.filter((item) => item.status === 'pending').length;
  const completedTasks = tasks.filter((item) => item.status === 'completed');

  const handleZip = async () => {
    setZipping(true);
    try {
      await downloadBatchAsZip(tasks, zipFilename);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="bg-gray-50 dark:bg-slate-900/90 border-b border-gray-200 dark:border-slate-800 px-4 sm:px-6 py-2.5">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto pb-1 sm:pb-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-600 dark:text-gray-300 shrink-0 mr-1">
            <ListChecks className="w-4 h-4 text-brand-500" />
            <span>{t('queue.title', 'Task Queue')}</span>
            <span
              className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200"
              data-no-translate="true"
            >
              {tasks.length}
            </span>
            {pendingCount > 0 && (
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                (<span data-no-translate="true">{pendingCount}</span>{' '}
                {t('queue.pending', 'Pending')})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            {tasks.map((task, idx) => {
              const isActive = task.id === activeTaskId;
              return (
                <div
                  key={task.id}
                  className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border text-xs font-semibold shrink-0 transition-colors ${
                    isActive
                      ? 'bg-brand-500 border-brand-500 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200 hover:border-brand-400'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => onSelectTask(task)}
                    className="inline-flex items-center gap-1.5 max-w-[170px]"
                    title={task.file.name}
                  >
                    {task.status === 'pending' && (
                      <Clock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-amber-500'
                        }`}
                      />
                    )}
                    {task.status === 'processing' && (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                    )}
                    {task.status === 'completed' && (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-green-500'
                        }`}
                      />
                    )}
                    {task.status === 'failed' && (
                      <AlertCircle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-white' : 'text-red-500'
                        }`}
                      />
                    )}
                    <span className="truncate" data-no-translate="true">
                      #{idx + 1} {task.file.name}
                    </span>
                  </button>

                  {task.status === 'completed' && task.outputUrl && (
                    <a
                      href={task.outputUrl}
                      download={task.outputFilename || task.file.name}
                      onClick={(e) => e.stopPropagation()}
                      title={t('ui.download', 'Download')}
                      className={`p-0.5 rounded transition-colors ${
                        isActive
                          ? 'hover:bg-brand-600 text-white'
                          : 'hover:bg-gray-100 dark:hover:bg-slate-700 text-brand-500'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  )}

                  {!isProcessing && tasks.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTask(task.id);
                      }}
                      aria-label={t('queue.remove_task', 'Remove file')}
                      className={`p-0.5 rounded transition-colors ${
                        isActive
                          ? 'hover:bg-brand-600 text-white'
                          : 'hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-400 hover:text-red-500'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {completedTasks.length >= 2 && (
            <button
              type="button"
              onClick={handleZip}
              disabled={zipping || isProcessing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white text-xs font-bold transition-colors"
            >
              {zipping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              <span>{t('queue.download_all', 'Download All (ZIP)')}</span>
            </button>
          )}

          {!isProcessing && (
            <>
              <button
                type="button"
                onClick={() => addInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-400 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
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
        </div>
      </div>
    </div>
  );
};

export default PendingQueueStrip;
