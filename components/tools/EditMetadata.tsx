import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Settings,
  FileText,
  User,
  Tag,
  BookOpen,
  Monitor,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';

interface MetadataForm {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

const EditMetadata: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [meta, setMeta] = useState<MetadataForm>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;
  const skipNextMetaDirtyRef = useRef(true);

  useEffect(() => {
    if (skipNextMetaDirtyRef.current) {
      skipNextMetaDirtyRef.current = false;
      return;
    }
    if (tasks.length > 0 && step === 'editor') {
      emitDocumentDirty();
    }
  }, [meta]);

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;

    const isFirstLoad = tasks.length === 0;
    setTasks((prev) => [...prev, ...newTasks]);

    if (isFirstLoad) {
      setProcessing(true);
      try {
        const arrayBuffer = await newTasks[0].file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
        skipNextMetaDirtyRef.current = true;
        setMeta({
          title: pdfDoc.getTitle() || '',
          author: pdfDoc.getAuthor() || '',
          subject: pdfDoc.getSubject() || '',
          keywords: pdfDoc.getKeywords() || '',
          creator: pdfDoc.getCreator() || '',
          producer: pdfDoc.getProducer() || '',
        });
      } catch (error) {
        console.error('Error reading metadata', error);
      } finally {
        setProcessing(false);
      }
    }

    setStep('editor');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await addFiles(e.target.files);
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

  const handleSave = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);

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

        pdfDoc.setTitle(meta.title);
        pdfDoc.setAuthor(meta.author);
        pdfDoc.setSubject(meta.subject);
        pdfDoc.setKeywords(
          meta.keywords
            .split(',')
            .map((k) => k.trim())
            .filter((k) => k)
        );
        pdfDoc.setCreator(meta.creator);
        pdfDoc.setProducer(meta.producer);

        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const outputUrl = URL.createObjectURL(blob);

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `metadata_${current.file.name}`,
                }
              : item
          )
        );
      } catch (error: any) {
        const errorMsg =
          error?.message && (error.message.includes('encrypted') || error.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : t('queue.err_metadata', 'Failed to update metadata');
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? { ...item, status: 'failed', error: errorMsg }
              : item
          )
        );
      }
    }

    setProcessing(false);
    setStep('success');
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setStep('upload');
    skipNextMetaDirtyRef.current = true;
    setMeta({ title: '', author: '', subject: '', keywords: '', creator: '', producer: '' });
    emitDocumentCleared();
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          {t('tool.edit-metadata.title', 'Edit PDF Metadata')}
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          {t('tool.edit-metadata.desc', 'Change PDF Author, Title, Keywords')}
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            {processing ? 'Reading File...' : 'Upload PDF files'}
            {!processing && <ChevronDown className="w-5 h-5 ml-2" />}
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

  if (step === 'success') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">Metadata Updated</h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-gray-500 dark:text-gray-400 mb-8">
            {completedTasks.length === 1
              ? 'Your PDF metadata has been successfully updated.'
              : `${completedTasks.length} of ${tasks.length} PDF files updated successfully.`}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
              <a
                href={completedTasks[0].outputUrl}
                download={completedTasks[0].outputFilename}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download
              </a>
            ) : completedTasks.length > 1 ? (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'metadata_updated_pdfs.zip')}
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
            setStep('editor');
          }}
          zipFilename="metadata_updated_pdfs.zip"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-white">Edit Metadata</h2>
          <div className="text-sm text-gray-500 dark:text-gray-400" data-no-translate="true">
            {tasks.length === 1 ? tasks[0].file.name : `${tasks.length} PDF files queued`}
          </div>
        </div>
        <button
          onClick={handleSave}
          disabled={processing || pendingOrFailedCount === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
        >
          {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          {tasks.length > 1 ? `Save to ${pendingOrFailedCount} PDFs` : 'Save Metadata'}
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center p-6 md:p-8 overflow-y-auto gap-6">
        <BatchTaskQueue
          tasks={tasks}
          isProcessing={processing}
          onAddFiles={addFiles}
          onRemoveTask={removeTask}
          onClearAll={reset}
          zipFilename="metadata_updated_pdfs.zip"
        />

        <div className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800 p-8 max-w-2xl w-full h-fit">
          <div className="grid gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                <FileText className="w-4 h-4 text-gray-400" /> Title
              </label>
              <input
                type="text"
                value={meta.title}
                onChange={(e) => setMeta({ ...meta, title: e.target.value })}
                className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none"
                placeholder="Document Title"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                  <User className="w-4 h-4 text-gray-400" /> Author
                </label>
                <input
                  type="text"
                  value={meta.author}
                  onChange={(e) => setMeta({ ...meta, author: e.target.value })}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none"
                  placeholder="Author Name"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-gray-400" /> Subject
                </label>
                <input
                  type="text"
                  value={meta.subject}
                  onChange={(e) => setMeta({ ...meta, subject: e.target.value })}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none"
                  placeholder="Subject"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                <Tag className="w-4 h-4 text-gray-400" /> Keywords
              </label>
              <textarea
                value={meta.keywords}
                onChange={(e) => setMeta({ ...meta, keywords: e.target.value })}
                className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none h-24"
                placeholder="keyword1, keyword2, phrase..."
              />
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                Separate keywords with commas.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100 dark:border-slate-800">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-gray-400" /> Creator Application
                </label>
                <input
                  type="text"
                  value={meta.creator}
                  onChange={(e) => setMeta({ ...meta, creator: e.target.value })}
                  className="w-full border border-gray-300 dark:border-slate-700 rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white"
                  placeholder="Creator Tool"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-gray-400" /> PDF Producer
                </label>
                <input
                  type="text"
                  value={meta.producer}
                  onChange={(e) => setMeta({ ...meta, producer: e.target.value })}
                  className="w-full border border-gray-300 dark:border-slate-700 rounded-md p-3 text-sm focus:ring-1 focus:ring-brand-500 outline-none bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white"
                  placeholder="Producer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditMetadata;