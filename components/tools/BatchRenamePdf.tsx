import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowDownAZ,
  ArrowUpZA,
  Hash,
  Type,
  SlidersHorizontal,
  FileText,
  ArrowRight,
  Archive,
  Pencil,
  RotateCcw,
  AlertCircle,
  History,
  Undo2,
  Clock,
  ChevronUp,
  X,
  Eye,
} from 'lucide-react';
import JSZip from 'jszip';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatFileSize } from '../BatchTaskQueue';
import PdfFirstPagePreview from '../PdfFirstPagePreview';

interface QueuedPdfFile {
  id: string;
  file: File;
  customName?: string;
}

interface RenamedOutputItem {
  id: string;
  originalName: string;
  newName: string;
  size: number;
  blob: Blob;
  url: string;
}

interface RenameRulesSnapshot {
  baseMode: BaseMode;
  customBaseName: string;
  prefix: string;
  suffix: string;
  enableNumbering: boolean;
  numberPosition: NumberPosition;
  startNumber: number;
  stepIncrement: number;
  digits: number;
  separator: SeparatorChar;
  findText: string;
  replaceText: string;
  caseTransform: CaseTransform;
  replaceSpaces: boolean;
}

interface RenameHistoryEntry {
  id: string;
  batchNumber: number;
  timestamp: string;
  summary: string;
  rules: RenameRulesSnapshot;
  filesSnapshot: QueuedPdfFile[];
  mappings: Array<{
    id: string;
    originalName: string;
    newName: string;
  }>;
}

type BaseMode = 'original' | 'custom';
type NumberPosition = 'after' | 'before';
type CaseTransform = 'keep' | 'lower' | 'upper' | 'title';
type SeparatorChar = '' | '_' | '-' | ' ';
type CommonPatternId =
  | 'custom'
  | 'date_filename'
  | 'sequential_filename'
  | 'original_filename_timestamp'
  | 'filename_sequential'
  | 'date_sequential_filename'
  | 'document_sequential';

function formatLocalDateStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatLocalTimestampStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}${m}${d}_${hh}${mm}${ss}`;
}

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\x00-\x1f]/g;

function sanitizeFilenamePart(value: string): string {
  return value.replace(INVALID_FILENAME_CHARS, '');
}

function getStemAndExt(filename: string): { stem: string; ext: string } {
  const trimmed = filename.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx > 0 && trimmed.slice(dotIdx).toLowerCase() === '.pdf') {
    return {
      stem: trimmed.slice(0, dotIdx),
      ext: '.pdf',
    };
  }
  return {
    stem: trimmed,
    ext: '.pdf',
  };
}

function applyCaseTransform(text: string, mode: CaseTransform): string {
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'upper') return text.toUpperCase();
  if (mode === 'title') {
    return text.replace(/\w\S*/g, (word) => {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    });
  }
  return text;
}

const BatchRenamePdf: React.FC = () => {
  const { t } = useLanguage();
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [files, setFiles] = useState<QueuedPdfFile[]>([]);
  const [skippedNotice, setSkippedNotice] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isDraggingOverDropzone, setIsDraggingOverDropzone] = useState(false);

  // Naming Rules State
  const [selectedPattern, setSelectedPattern] = useState<CommonPatternId>('filename_sequential');
  const [baseMode, setBaseMode] = useState<BaseMode>('original');
  const [customBaseName, setCustomBaseName] = useState('Document');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');

  // Sequential Numbering State
  const [enableNumbering, setEnableNumbering] = useState(true);
  const [numberPosition, setNumberPosition] = useState<NumberPosition>('after');
  const [startNumber, setStartNumber] = useState(1);
  const [stepIncrement, setStepIncrement] = useState(1);
  const [digits, setDigits] = useState(3);
  const [separator, setSeparator] = useState<SeparatorChar>('_');

  // Cleanup / Find & Replace
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseTransform, setCaseTransform] = useState<CaseTransform>('keep');
  const [replaceSpaces, setReplaceSpaces] = useState(false);

  // Inline per-row editing & PDF preview selection
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);

  // Processing, Outputs & History
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [processingTotal, setProcessingTotal] = useState(0);
  const [processingStage, setProcessingStage] = useState<'renaming' | 'packaging' | 'complete'>('renaming');
  const [currentProcessingFile, setCurrentProcessingFile] = useState('');
  const [zipping, setZipping] = useState(false);
  const [outputs, setOutputs] = useState<RenamedOutputItem[]>([]);
  const [zipUrl, setZipUrl] = useState<string | null>(null);
  const [renameHistory, setRenameHistory] = useState<RenameHistoryEntry[]>([]);
  const [nextBatchNumber, setNextBatchNumber] = useState(1);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const cancelRequestedRef = useRef(false);
  const outputsRef = useRef<RenamedOutputItem[]>(outputs);
  const zipUrlRef = useRef<string | null>(zipUrl);
  outputsRef.current = outputs;
  zipUrlRef.current = zipUrl;

  const revokeGeneratedUrls = (items: RenamedOutputItem[], currentZipUrl: string | null) => {
    items.forEach((item) => {
      try {
        URL.revokeObjectURL(item.url);
      } catch {
        // ignore
      }
    });
    if (currentZipUrl) {
      try {
        URL.revokeObjectURL(currentZipUrl);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    return () => {
      revokeGeneratedUrls(outputsRef.current, zipUrlRef.current);
    };
  }, []);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const pdfs = incoming.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    const skippedCount = incoming.length - pdfs.length;

    if (skippedCount > 0) {
      setSkippedNotice(
        `${skippedCount} non-PDF ${skippedCount === 1 ? 'file was' : 'files were'} skipped.`
      );
    } else {
      setSkippedNotice(null);
    }

    if (pdfs.length === 0) return;

    const newEntries: QueuedPdfFile[] = pdfs.map((file) => ({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      file,
    }));

    setFiles((prev) => [...prev, ...newEntries]);
    if (step === 'upload') {
      setStep('options');
    }
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === files.length - 1) return;

    const next = [...files];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    setFiles(next);
  };

  const removeFile = (id: string) => {
    const next = files.filter((f) => f.id !== id);
    setFiles(next);
    if (editingId === id) {
      setEditingId(null);
    }
    if (next.length === 0) {
      setStep('upload');
      setSkippedNotice(null);
    }
  };

  const sortFiles = (mode: 'az' | 'za' | 'reverse') => {
    setFiles((prev) => {
      const copy = [...prev];
      if (mode === 'az') {
        copy.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true }));
      } else if (mode === 'za') {
        copy.sort((a, b) => b.file.name.localeCompare(a.file.name, undefined, { numeric: true }));
      } else {
        copy.reverse();
      }
      return copy;
    });
  };

  const onDragStart = (e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    setDraggedIndex(index);
    setDragOverIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const onDragOverRow = (e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const onDropRow = (e: React.DragEvent<HTMLTableRowElement>, dropIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const rawFallback = e.dataTransfer.getData('text/plain');
    const parsedFallback = rawFallback !== '' ? Number(rawFallback) : NaN;
    const sourceIndex =
      draggedIndex !== null
        ? draggedIndex
        : Number.isInteger(parsedFallback)
        ? parsedFallback
        : null;

    if (sourceIndex !== null && sourceIndex !== dropIndex) {
      const next = [...files];
      const [moved] = next.splice(sourceIndex, 1);
      if (moved) {
        next.splice(dropIndex, 0, moved);
        setFiles(next);
      }
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const onDragEndRow = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const applyCommonPattern = (patternId: CommonPatternId) => {
    setSelectedPattern(patternId);
    if (patternId === 'custom') return;

    const dateStamp = formatLocalDateStamp();
    const tsStamp = formatLocalTimestampStamp();

    setFindText('');
    setReplaceText('');
    setCaseTransform('keep');
    setReplaceSpaces(false);

    if (patternId === 'date_filename') {
      setBaseMode('original');
      setPrefix(`${dateStamp}_`);
      setSuffix('');
      setEnableNumbering(false);
      setSeparator('_');
    } else if (patternId === 'sequential_filename') {
      setBaseMode('original');
      setPrefix('');
      setSuffix('');
      setEnableNumbering(true);
      setNumberPosition('before');
      setStartNumber(1);
      setStepIncrement(1);
      setDigits(3);
      setSeparator('_');
    } else if (patternId === 'original_filename_timestamp') {
      setBaseMode('original');
      setPrefix('');
      setSuffix(`_${tsStamp}`);
      setEnableNumbering(false);
      setSeparator('_');
    } else if (patternId === 'filename_sequential') {
      setBaseMode('original');
      setPrefix('');
      setSuffix('');
      setEnableNumbering(true);
      setNumberPosition('after');
      setStartNumber(1);
      setStepIncrement(1);
      setDigits(3);
      setSeparator('_');
    } else if (patternId === 'date_sequential_filename') {
      setBaseMode('original');
      setPrefix(`${dateStamp}_`);
      setSuffix('');
      setEnableNumbering(true);
      setNumberPosition('before');
      setStartNumber(1);
      setStepIncrement(1);
      setDigits(3);
      setSeparator('_');
    } else if (patternId === 'document_sequential') {
      setBaseMode('custom');
      setCustomBaseName('Document');
      setPrefix('');
      setSuffix('');
      setEnableNumbering(true);
      setNumberPosition('after');
      setStartNumber(1);
      setStepIncrement(1);
      setDigits(3);
      setSeparator('_');
    }
  };

  const applyPreset = (preset: 'prefix-suffix' | 'sequential' | 'combined') => {
    setSelectedPattern('custom');
    if (preset === 'prefix-suffix') {
      setBaseMode('original');
      setEnableNumbering(false);
    } else if (preset === 'sequential') {
      setBaseMode('custom');
      if (!customBaseName.trim()) setCustomBaseName('Document');
      setPrefix('');
      setSuffix('');
      setEnableNumbering(true);
      setSelectedPattern('document_sequential');
    } else {
      setBaseMode('original');
      setEnableNumbering(true);
      if (numberPosition === 'after' && !prefix && !suffix) {
        setSelectedPattern('filename_sequential');
      }
    }
  };

  const computeBaseResult = (item: QueuedPdfFile, index: number): string => {
    if (item.customName !== undefined && item.customName.trim().length > 0) {
      const cleaned = sanitizeFilenamePart(item.customName.trim());
      const { stem } = getStemAndExt(cleaned);
      return `${stem || `Document_${index + 1}`}.pdf`;
    }

    const { stem: origStem } = getStemAndExt(item.file.name);
    let base = baseMode === 'original' ? origStem : customBaseName.trim() || 'Document';

    if (baseMode === 'original' && findText.length > 0) {
      base = base.split(findText).join(replaceText);
    }

    base = applyCaseTransform(base, caseTransform);

    const safePrefix = sanitizeFilenamePart(prefix);
    const safeSuffix = sanitizeFilenamePart(suffix);
    const safeBase = sanitizeFilenamePart(base) || 'Document';

    const sep = separator;
    const numValue = Math.max(0, startNumber) + index * Math.max(1, stepIncrement);
    const seqStr = String(numValue).padStart(digits, '0');

    let finalStem = '';
    if (enableNumbering) {
      if (numberPosition === 'before') {
        finalStem = `${safePrefix}${seqStr}${sep}${safeBase}${safeSuffix}`;
      } else {
        finalStem = `${safePrefix}${safeBase}${safeSuffix}${sep}${seqStr}`;
      }
    } else {
      finalStem = `${safePrefix}${safeBase}${safeSuffix}`;
    }

    if (replaceSpaces) {
      const spaceTarget = sep && sep !== ' ' ? sep : '_';
      finalStem = finalStem.replace(/\s+/g, spaceTarget);
    }

    finalStem = sanitizeFilenamePart(finalStem).trim();
    if (!finalStem) {
      finalStem = `document_${seqStr}`;
    }

    return `${finalStem}.pdf`;
  };

  // Compute unique preview filenames (auto-disambiguate collisions cleanly)
  const previewRows = useMemo(() => {
    const seen = new Map<string, number>();
    let collisionsResolved = 0;

    const rows = files.map((item, idx) => {
      const desired = computeBaseResult(item, idx);
      const lowerKey = desired.toLowerCase();
      const count = seen.get(lowerKey) || 0;
      seen.set(lowerKey, count + 1);

      let finalName = desired;
      let wasDeduplicated = false;

      if (count > 0) {
        wasDeduplicated = true;
        collisionsResolved++;
        const { stem } = getStemAndExt(desired);
        let suffixCounter = count + 1;
        while (seen.has(`${stem} (${suffixCounter}).pdf`.toLowerCase())) {
          suffixCounter++;
        }
        finalName = `${stem} (${suffixCounter}).pdf`;
        seen.set(finalName.toLowerCase(), 1);
      }

      return {
        item,
        index: idx,
        originalName: item.file.name,
        newName: finalName,
        changed: finalName !== item.file.name,
        isCustomOverride: item.customName !== undefined && item.customName.trim().length > 0,
        wasDeduplicated,
      };
    });

    return { rows, collisionsResolved };
  }, [
    files,
    baseMode,
    customBaseName,
    prefix,
    suffix,
    enableNumbering,
    numberPosition,
    startNumber,
    stepIncrement,
    digits,
    separator,
    findText,
    replaceText,
    caseTransform,
    replaceSpaces,
  ]);

  const startInlineEdit = (id: string, currentNewName: string) => {
    const { stem } = getStemAndExt(currentNewName);
    setEditingId(id);
    setEditingValue(stem);
  };

  const commitInlineEdit = (id: string) => {
    const trimmed = sanitizeFilenamePart(editingValue.trim());
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id
          ? { ...f, customName: trimmed.length > 0 ? trimmed : undefined }
          : f
      )
    );
    setEditingId(null);
  };

  const clearCustomName = (id: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, customName: undefined } : f))
    );
  };

  const resetAllRules = () => {
    setSelectedPattern('filename_sequential');
    setBaseMode('original');
    setCustomBaseName('Document');
    setPrefix('');
    setSuffix('');
    setEnableNumbering(true);
    setNumberPosition('after');
    setStartNumber(1);
    setStepIncrement(1);
    setDigits(3);
    setSeparator('_');
    setFindText('');
    setReplaceText('');
    setCaseTransform('keep');
    setReplaceSpaces(false);
    setFiles((prev) => prev.map((f) => ({ ...f, customName: undefined })));
  };

  const captureRulesSnapshot = (): RenameRulesSnapshot => ({
    baseMode,
    customBaseName,
    prefix,
    suffix,
    enableNumbering,
    numberPosition,
    startNumber,
    stepIncrement,
    digits,
    separator,
    findText,
    replaceText,
    caseTransform,
    replaceSpaces,
  });

  const applyRulesSnapshot = (rules: RenameRulesSnapshot) => {
    setBaseMode(rules.baseMode);
    setCustomBaseName(rules.customBaseName);
    setPrefix(rules.prefix);
    setSuffix(rules.suffix);
    setEnableNumbering(rules.enableNumbering);
    setNumberPosition(rules.numberPosition);
    setStartNumber(rules.startNumber);
    setStepIncrement(rules.stepIncrement);
    setDigits(rules.digits);
    setSeparator(rules.separator);
    setFindText(rules.findText);
    setReplaceText(rules.replaceText);
    setCaseTransform(rules.caseTransform);
    setReplaceSpaces(rules.replaceSpaces);
  };

  const buildHistorySummary = (count: number): string => {
    const parts: string[] = [`${count} ${count === 1 ? 'file' : 'files'}`];
    if (prefix.trim()) parts.push(`Prefix "${prefix.trim()}"`);
    if (suffix.trim()) parts.push(`Suffix "${suffix.trim()}"`);
    if (baseMode === 'custom') parts.push(`Base "${customBaseName.trim() || 'Document'}"`);
    if (enableNumbering) {
      parts.push(`#${String(Math.max(0, startNumber)).padStart(digits, '0')}`);
    }
    return parts.join(' · ');
  };

  const yieldToUi = (): Promise<void> =>
    new Promise((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });

  const handleCancelProcess = () => {
    cancelRequestedRef.current = true;
  };

  const handleProcess = async () => {
    if (previewRows.rows.length === 0 || processing) return;

    const total = previewRows.rows.length;
    cancelRequestedRef.current = false;
    setProcessing(true);
    setProgress(0);
    setProcessedCount(0);
    setProcessingTotal(total);
    setProcessingStage('renaming');
    setCurrentProcessingFile(previewRows.rows[0]?.newName || '');
    setHistoryNotice(null);
    revokeGeneratedUrls(outputs, zipUrl);

    const createdOutputs: RenamedOutputItem[] = [];

    try {
      await yieldToUi();

      const zip = total > 1 ? new JSZip() : null;
      const readWeight = total > 1 ? 70 : 95;
      const yieldInterval = Math.max(1, Math.floor(total / 25));

      for (let i = 0; i < total; i++) {
        if (cancelRequestedRef.current) {
          revokeGeneratedUrls(createdOutputs, null);
          setHistoryNotice('Batch rename was cancelled.');
          return;
        }

        const row = previewRows.rows[i];
        setCurrentProcessingFile(row.newName);

        const arrayBuffer = await row.item.file.arrayBuffer();
        if (cancelRequestedRef.current) {
          revokeGeneratedUrls(createdOutputs, null);
          setHistoryNotice('Batch rename was cancelled.');
          return;
        }

        const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);

        if (zip) {
          zip.file(row.newName, arrayBuffer);
        }
        createdOutputs.push({
          id: row.item.id,
          originalName: row.originalName,
          newName: row.newName,
          size: row.item.file.size,
          blob,
          url,
        });

        setProcessedCount(i + 1);
        setProgress(Math.round(((i + 1) / total) * readWeight));

        if (total <= 25 || (i + 1) % yieldInterval === 0 || i === total - 1) {
          await yieldToUi();
        }
      }

      let generatedZipUrl: string | null = null;
      if (zip) {
        setProcessingStage('packaging');
        setCurrentProcessingFile('renamed_pdfs.zip');
        await yieldToUi();

        let lastZipPct = -1;
        const zipBlob = await zip.generateAsync(
          { type: 'blob' },
          (metadata) => {
            if (cancelRequestedRef.current) return;
            const mapped = 70 + Math.round((metadata.percent / 100) * 30);
            if (mapped !== lastZipPct) {
              lastZipPct = mapped;
              setProgress(Math.min(99, mapped));
            }
          }
        );

        if (cancelRequestedRef.current) {
          revokeGeneratedUrls(createdOutputs, null);
          setHistoryNotice('Batch rename was cancelled.');
          return;
        }

        generatedZipUrl = URL.createObjectURL(zipBlob);
      }

      setProcessingStage('complete');
      setProgress(100);
      setCurrentProcessingFile('');
      await new Promise((resolve) => setTimeout(resolve, 150));

      if (cancelRequestedRef.current) {
        revokeGeneratedUrls(createdOutputs, generatedZipUrl);
        setHistoryNotice('Batch rename was cancelled.');
        return;
      }

      const historyEntry: RenameHistoryEntry = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        batchNumber: nextBatchNumber,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        summary: buildHistorySummary(total),
        rules: captureRulesSnapshot(),
        filesSnapshot: files.map((f) => ({ ...f })),
        mappings: createdOutputs.map((o) => ({
          id: o.id,
          originalName: o.originalName,
          newName: o.newName,
        })),
      };

      setRenameHistory((prev) => [historyEntry, ...prev]);
      setNextBatchNumber((n) => n + 1);
      setOutputs(createdOutputs);
      setZipUrl(generatedZipUrl);
      setStep('success');
    } catch (err) {
      revokeGeneratedUrls(createdOutputs, null);
      console.error('Batch rename failed:', err);
      setHistoryNotice('An error occurred while preparing renamed PDFs. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  const handleUndoLastRename = () => {
    if (renameHistory.length === 0) return;
    const [lastOperation, ...remainingHistory] = renameHistory;

    revokeGeneratedUrls(outputs, zipUrl);
    setOutputs([]);
    setZipUrl(null);
    setRenameHistory(remainingHistory);

    if (remainingHistory.length > 0) {
      const previousOperation = remainingHistory[0];
      applyRulesSnapshot(previousOperation.rules);
      setFiles(previousOperation.filesSnapshot.map((f) => ({ ...f })));
      setHistoryNotice(
        `Undid Batch #${lastOperation.batchNumber} and restored settings from Batch #${previousOperation.batchNumber}.`
      );
    } else {
      applyRulesSnapshot(lastOperation.rules);
      setFiles(lastOperation.filesSnapshot.map((f) => ({ ...f })));
      setHistoryNotice(
        `Undid Batch #${lastOperation.batchNumber}. Original filenames and pre-rename file order are restored — adjust your naming rules below.`
      );
    }

    setEditingId(null);
    setStep('options');
  };

  const handleRestoreHistoryEntry = (entry: RenameHistoryEntry) => {
    revokeGeneratedUrls(outputs, zipUrl);
    setOutputs([]);
    setZipUrl(null);
    applyRulesSnapshot(entry.rules);
    setFiles(entry.filesSnapshot.map((f) => ({ ...f })));
    setEditingId(null);
    setShowHistoryPanel(false);
    setHistoryNotice(
      `Restored Batch #${entry.batchNumber} (${entry.summary}) into the editor.`
    );
    setStep('options');
  };

  const handleClearHistory = () => {
    setRenameHistory([]);
    setExpandedHistoryId(null);
    setShowHistoryPanel(false);
    setHistoryNotice('Rename history cleared.');
  };

  const handleDownloadZip = async () => {
    if (!zipUrl) return;
    setZipping(true);
    try {
      const link = document.createElement('a');
      link.href = zipUrl;
      link.download = 'renamed_pdfs.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setZipping(false);
    }
  };

  const resetAll = () => {
    revokeGeneratedUrls(outputs, zipUrl);
    setOutputs([]);
    setZipUrl(null);
    setFiles([]);
    setSkippedNotice(null);
    setHistoryNotice(null);
    setShowHistoryPanel(false);
    setEditingId(null);
    setStep('upload');
    setProgress(0);
  };

  // --- UPLOAD STEP ---
  if (step === 'upload') {
    return (
      <div
        className={`min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors ${
          isDraggingOverDropzone ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOverDropzone(true);
        }}
        onDragLeave={() => setIsDraggingOverDropzone(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOverDropzone(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-3 text-center">
          {t('tool.batch-rename.title', 'Batch Rename PDFs')}
        </h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center max-w-xl">
          {t(
            'tool.batch-rename.desc',
            'Rename multiple PDF files at once with prefix, suffix, and sequential numbering'
          )}
        </p>

        <div className="w-full max-w-xl">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group ${
              isDraggingOverDropzone ? 'ring-4 ring-brand-300 scale-[1.01]' : ''
            }`}
          >
            <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF files</span>
            <ChevronDown className="w-5 h-5 ml-1" />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-400 dark:text-slate-500 mt-4">
            Select multiple PDF files, or drag and drop them anywhere here. 100% client-side.
          </p>
          {skippedNotice && (
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{skippedNotice}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- SUCCESS STEP ---
  if (step === 'success') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-20 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6 text-center">
          Your renamed PDFs are ready
        </h2>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-3xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-gray-600 dark:text-slate-300 mb-7 tabular-nums">
            {outputs.length === 1
              ? '1 PDF file renamed successfully.'
              : `${outputs.length} PDF files renamed and packaged successfully.`}
          </p>

          <div className="flex flex-wrap gap-3 justify-center">
            {outputs.length === 1 ? (
              <a
                href={outputs[0].url}
                download={outputs[0].newName}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-lg shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-5 h-5" />
                <span>Download PDF</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={zipping || !zipUrl}
                className="bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold py-3 px-8 rounded-lg shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                {zipping ? <Loader2 className="w-5 h-5 animate-spin" /> : <Archive className="w-5 h-5" />}
                <span>Download All (ZIP)</span>
              </button>
            )}

            {renameHistory.length > 0 && (
              <button
                type="button"
                onClick={handleUndoLastRename}
                className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-semibold py-3 px-5 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/60 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-4 h-4" />
                <span>Undo Last Rename</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setStep('options')}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-medium py-3 px-5 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Adjust Names</span>
            </button>

            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-medium py-3 px-5 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Start Over</span>
            </button>
          </div>
        </div>

        {/* Individual Download List */}
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-sm max-w-3xl w-full overflow-hidden mb-6">
          <div className="px-5 py-3.5 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Renamed Files ({outputs.length})
            </span>
            <span className="text-xs text-gray-400 dark:text-slate-500">
              Individual downloads
            </span>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
            {outputs.map((item, idx) => (
              <li
                key={item.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-gray-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className="text-xs font-mono tabular-nums text-gray-400 dark:text-slate-500 w-6 shrink-0"
                    data-no-translate="true"
                  >
                    #{idx + 1}
                  </span>
                  <FileText className="w-4 h-4 text-brand-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-semibold text-gray-900 dark:text-slate-100 truncate"
                      data-no-translate="true"
                      title={item.newName}
                    >
                      {item.newName}
                    </div>
                    <div
                      className="text-xs text-gray-400 dark:text-slate-500 truncate tabular-nums"
                      data-no-translate="true"
                    >
                      {item.originalName} · {formatFileSize(item.size)}
                    </div>
                  </div>
                </div>
                <a
                  href={item.url}
                  download={item.newName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 dark:bg-brand-950/70 hover:bg-brand-100 dark:hover:bg-brand-900 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Batch Rename History on Success Screen */}
        {renameHistory.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl shadow-sm max-w-3xl w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-300">
                <History className="w-4 h-4 text-brand-500" />
                <span>Rename History ({renameHistory.length})</span>
              </div>
              <button
                type="button"
                onClick={handleUndoLastRename}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 hover:border-amber-400 text-xs font-semibold text-gray-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo Last Operation</span>
              </button>
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {renameHistory.map((entry, idx) => (
                <li key={entry.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-gray-800 dark:text-slate-100">
                      <span className="tabular-nums">Batch #{entry.batchNumber}</span>
                      {idx === 0 && (
                        <span className="text-[11px] font-medium text-brand-600 dark:text-brand-400">
                          · Latest
                        </span>
                      )}
                      <span className="text-gray-400 dark:text-slate-500 font-normal flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {entry.timestamp}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 dark:text-slate-400 truncate mt-0.5">
                      {entry.summary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreHistoryEntry(entry)}
                    className="px-3 py-1.5 rounded-md bg-gray-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/60 text-xs font-semibold text-gray-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    Restore Rules
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  // --- OPTIONS / WORKSPACE STEP ---
  const samplePreviewName = previewRows.rows[0]?.newName || 'Document_001.pdf';
  const resolvedPreviewIndex = Math.max(
    0,
    files.findIndex((f) => f.id === previewFileId)
  );
  const previewFileEntry = files[resolvedPreviewIndex] || files[0];

  return (
    <div
      className="min-h-screen bg-transparent flex flex-col font-sans transition-colors"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (draggedIndex === null && e.dataTransfer.files?.length > 0) {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Sticky Workspace Header & Active Progress Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 sticky top-[68px] z-30 shadow-sm">
        <div className="py-4 px-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">Batch Rename PDFs</h2>
            <div className="text-sm text-gray-500 dark:text-slate-400 tabular-nums">
              {files.length} {files.length === 1 ? 'file' : 'files'} queued
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {renameHistory.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleUndoLastRename}
                  disabled={processing}
                  className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 px-3.5 py-2 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/60 disabled:opacity-50 flex items-center gap-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  title="Undo last batch renaming operation"
                >
                  <Undo2 className="w-4 h-4" />
                  <span>Undo Last</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistoryPanel(!showHistoryPanel)}
                  disabled={processing}
                  className={`border px-3.5 py-2 rounded-lg disabled:opacity-50 flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showHistoryPanel
                      ? 'bg-brand-50 dark:bg-brand-950/60 border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300'
                      : 'bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span className="tabular-nums">History ({renameHistory.length})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              disabled={processing}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 px-4 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50 flex items-center gap-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add PDFs</span>
            </button>
            <input
              type="file"
              ref={addMoreInputRef}
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
            />

            <button
              type="button"
              onClick={resetAll}
              disabled={processing}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-600 dark:text-slate-300 px-3.5 py-2 rounded-lg hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 disabled:opacity-50 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Clear
            </button>

            <button
              type="button"
              onClick={handleProcess}
              disabled={processing || files.length === 0}
              className="bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold py-2 px-5 rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>
                {processing
                  ? `Renaming (${progress}%)`
                  : files.length === 1
                  ? 'Rename PDF'
                  : `Rename ${files.length} PDFs`}
              </span>
            </button>
          </div>
        </div>

        {/* Visual Execution Progress Bar */}
        {processing && (
          <div
            className="px-6 pb-4 pt-3 border-t border-gray-100 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/95"
            aria-live="polite"
          >
            <div className="max-w-[1320px] mx-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0 text-xs font-semibold text-gray-800 dark:text-slate-100">
                  {processingStage === 'complete' ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-brand-500 animate-spin shrink-0" />
                  )}
                  <span className="truncate">
                    {processingStage === 'complete'
                      ? 'Rename complete — preparing downloads'
                      : processingStage === 'packaging'
                      ? 'Packaging renamed PDFs into ZIP archive'
                      : 'Renaming PDF files'}
                  </span>
                  {currentProcessingFile && processingStage !== 'complete' && (
                    <>
                      <span className="text-gray-400 dark:text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className="font-mono font-medium text-brand-600 dark:text-brand-400 truncate max-w-[240px] sm:max-w-[360px]"
                        data-no-translate="true"
                        title={currentProcessingFile}
                      >
                        {currentProcessingFile}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-gray-500 dark:text-slate-400 font-mono tabular-nums">
                    {processedCount} / {processingTotal} {processingTotal === 1 ? 'file' : 'files'}
                  </span>
                  <span className="text-xs font-bold font-mono tabular-nums text-gray-900 dark:text-white">
                    {progress}%
                  </span>
                  {processingStage !== 'complete' && (
                    <button
                      type="button"
                      onClick={handleCancelProcess}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold text-gray-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 transition-colors whitespace-nowrap"
                    >
                      <X className="w-3 h-3" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                role="progressbar"
                aria-label="Batch rename execution progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2.5 bg-gray-200 dark:bg-slate-800 rounded-full overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-150 ease-out ${
                    processingStage === 'complete'
                      ? 'bg-emerald-500'
                      : 'bg-brand-500'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Undo / History Feedback Banner */}
      {historyNotice && (
        <div className="max-w-[1320px] w-full mx-auto px-4 md:px-6 pt-5">
          <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-medium flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{historyNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setHistoryNotice(null)}
              className="font-semibold hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Batch Rename History Panel */}
      {showHistoryPanel && renameHistory.length > 0 && (
        <div className="max-w-[1320px] w-full mx-auto px-4 md:px-6 pt-5">
          <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-brand-500" />
                <h3 className="text-sm font-bold text-gray-800 dark:text-slate-100">
                  Batch Rename History ({renameHistory.length})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndoLastRename}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo Last Rename</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Clear History
                </button>
              </div>
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {renameHistory.map((entry, idx) => {
                const isExpanded = expandedHistoryId === entry.id;
                return (
                  <li key={entry.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-slate-100">
                          <span className="tabular-nums">Batch #{entry.batchNumber}</span>
                          {idx === 0 && (
                            <span className="font-semibold text-brand-600 dark:text-brand-400">
                              · Most recent
                            </span>
                          )}
                          <span className="text-gray-400 dark:text-slate-500 font-normal flex items-center gap-1 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {entry.timestamp}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 truncate">
                          {entry.summary}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistoryId(isExpanded ? null : entry.id)
                          }
                          className="px-2.5 py-1.5 rounded-md border border-gray-200 dark:border-slate-700 text-xs font-medium text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <span>{isExpanded ? 'Hide Files' : 'View Files'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRestoreHistoryEntry(entry)}
                          className="px-3 py-1.5 rounded-md bg-brand-50 dark:bg-brand-950/70 border border-brand-200 dark:border-brand-800 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900 transition-colors whitespace-nowrap"
                        >
                          Restore
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 border border-gray-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 text-gray-500 dark:text-slate-400">
                              <th className="py-2 px-3 font-semibold w-10">#</th>
                              <th className="py-2 px-3 font-semibold">Original Filename</th>
                              <th className="py-2 px-3 font-semibold">New Filename</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                            {entry.mappings.map((m, mIdx) => (
                              <tr key={`${entry.id}-${m.id}`}>
                                <td className="py-1.5 px-3 font-mono tabular-nums text-gray-400 dark:text-slate-500">
                                  {mIdx + 1}
                                </td>
                                <td className="py-1.5 px-3 text-gray-600 dark:text-slate-300 truncate max-w-[220px]" data-no-translate="true">
                                  {m.originalName}
                                </td>
                                <td className="py-1.5 px-3 font-mono font-semibold text-brand-600 dark:text-brand-400 truncate max-w-[220px]" data-no-translate="true">
                                  {m.newName}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="max-w-[1320px] w-full mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Naming Rules */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-slate-800">
            <h3 className="text-sm font-bold text-gray-800 dark:text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-brand-500" />
              <span>Naming Rules</span>
            </h3>
            <button
              type="button"
              onClick={resetAllRules}
              className="text-xs font-semibold text-gray-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset rules</span>
            </button>
          </div>

          {/* Common Patterns Dropdown */}
          <div>
            <label
              htmlFor="batch-rename-common-patterns"
              className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2"
            >
              Common Patterns
            </label>
            <select
              id="batch-rename-common-patterns"
              value={selectedPattern}
              onChange={(e) => applyCommonPattern(e.target.value as CommonPatternId)}
              className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="custom">Custom / Manual configuration</option>
              <option value="date_filename">Date_Filename (YYYY-MM-DD_filename.pdf)</option>
              <option value="sequential_filename">Sequential_Filename (001_filename.pdf)</option>
              <option value="original_filename_timestamp">Original_Filename_Timestamp (filename_YYYYMMDD_HHMMSS.pdf)</option>
              <option value="filename_sequential">Filename_Sequential (filename_001.pdf)</option>
              <option value="date_sequential_filename">Date_Sequential_Filename (YYYY-MM-DD_001_filename.pdf)</option>
              <option value="document_sequential">Document_Sequential (Document_001.pdf)</option>
            </select>
          </div>

          {/* Quick Mode Presets */}
          <div>
            <span className="block text-xs font-semibold text-gray-500 dark:text-slate-400 mb-2">
              Quick Presets
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => applyPreset('prefix-suffix')}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  baseMode === 'original' && !enableNumbering
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                Prefix / Suffix
              </button>
              <button
                type="button"
                onClick={() => applyPreset('sequential')}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  baseMode === 'custom' && enableNumbering
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                Sequential
              </button>
              <button
                type="button"
                onClick={() => applyPreset('combined')}
                className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                  baseMode === 'original' && enableNumbering
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                Name + Number
              </button>
            </div>
          </div>

          {/* Live Output Preview */}
          <div className="p-3.5 rounded-lg bg-gray-50 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700">
            <div className="text-xs font-semibold text-gray-500 dark:text-slate-400 mb-1">
              First file preview
            </div>
            <div
              className="text-sm font-mono font-semibold text-brand-600 dark:text-brand-400 break-all"
              data-no-translate="true"
            >
              {samplePreviewName}
            </div>
          </div>

          {/* Base Filename Source */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Base Filename
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBaseMode('original');
                  setSelectedPattern('custom');
                }}
                className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all text-center ${
                  baseMode === 'original'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                    : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600'
                }`}
              >
                Keep Original Name
              </button>
              <button
                type="button"
                onClick={() => {
                  setBaseMode('custom');
                  setEnableNumbering(true);
                  setSelectedPattern('custom');
                }}
                className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all text-center ${
                  baseMode === 'custom'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                    : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600'
                }`}
              >
                Custom Base Name
              </button>
            </div>

            {baseMode === 'custom' && (
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                  Custom Base Name
                </label>
                <input
                  type="text"
                  value={customBaseName}
                  onChange={(e) => {
                    setCustomBaseName(e.target.value);
                    setSelectedPattern('custom');
                  }}
                  placeholder="e.g. Invoice"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            )}
          </div>

          {/* Prefix & Suffix */}
          <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-slate-800">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5" />
              <span>Prefix & Suffix</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                  Prefix (Before)
                </label>
                <input
                  type="text"
                  value={prefix}
                  onChange={(e) => {
                    setPrefix(e.target.value);
                    setSelectedPattern('custom');
                  }}
                  placeholder="e.g. 2026_"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                  Suffix (After)
                </label>
                <input
                  type="text"
                  value={suffix}
                  onChange={(e) => {
                    setSuffix(e.target.value);
                    setSelectedPattern('custom');
                  }}
                  placeholder="e.g. _final"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>

          {/* Sequential Numbering */}
          <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label
                htmlFor="toggle-sequential-numbering"
                className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 flex items-center gap-1.5 cursor-pointer"
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Sequential Numbering</span>
              </label>
              <button
                id="toggle-sequential-numbering"
                type="button"
                role="switch"
                aria-checked={enableNumbering}
                onClick={() => {
                  setEnableNumbering(!enableNumbering);
                  setSelectedPattern('custom');
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  enableNumbering ? 'bg-brand-500' : 'bg-gray-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    enableNumbering ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {enableNumbering && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                      Start Number
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={startNumber}
                      onChange={(e) => setStartNumber(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                      Increment By
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={stepIncrement}
                      onChange={(e) => setStepIncrement(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                      Number Padding
                    </label>
                    <select
                      value={digits}
                      onChange={(e) => setDigits(Number(e.target.value))}
                      className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value={1}>1 digit (1, 2, 3)</option>
                      <option value={2}>2 digits (01, 02)</option>
                      <option value={3}>3 digits (001, 002)</option>
                      <option value={4}>4 digits (0001, 0002)</option>
                      <option value={5}>5 digits (00001)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                      Separator
                    </label>
                    <select
                      value={separator}
                      onChange={(e) => setSeparator(e.target.value as SeparatorChar)}
                      className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="_">Underscore (_)</option>
                      <option value="-">Hyphen (-)</option>
                      <option value=" ">Space ( )</option>
                      <option value="">None</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Number Placement
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNumberPosition('after')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        numberPosition === 'after'
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                          : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300'
                      }`}
                    >
                      End (name_001)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNumberPosition('before')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        numberPosition === 'before'
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                          : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300'
                      }`}
                    >
                      Start (001_name)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Text Formatting & Find/Replace */}
          <div className="space-y-3 pt-4 border-t border-gray-100 dark:border-slate-800">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Text Formatting
            </label>

            {baseMode === 'original' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Find text
                  </label>
                  <input
                    type="text"
                    value={findText}
                    onChange={(e) => setFindText(e.target.value)}
                    placeholder="e.g. draft"
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Replace with
                  </label>
                  <input
                    type="text"
                    value={replaceText}
                    onChange={(e) => setReplaceText(e.target.value)}
                    placeholder="e.g. final"
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                  Letter Case
                </label>
                <select
                  value={caseTransform}
                  onChange={(e) => setCaseTransform(e.target.value as CaseTransform)}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="keep">Keep Original</option>
                  <option value="lower">lowercase</option>
                  <option value="upper">UPPERCASE</option>
                  <option value="title">Title Case</option>
                </select>
              </div>

              <label className="flex items-center gap-2 py-2 px-3 rounded-lg border border-gray-200 dark:border-slate-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-colors">
                <input
                  type="checkbox"
                  checked={replaceSpaces}
                  onChange={(e) => setReplaceSpaces(e.target.checked)}
                  className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                />
                <span className="text-xs font-medium text-gray-700 dark:text-slate-300">
                  Replace spaces
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Side-by-Side Real-Time Preview Table */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-gray-800 dark:text-slate-100">
                  Real-Time Rename Preview
                </h3>
                <span className="text-xs text-gray-400 dark:text-slate-500" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-brand-600 dark:text-brand-400 tabular-nums">
                  {previewRows.rows.filter((r) => r.changed).length} of {previewRows.rows.length} will be renamed
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                Compare Original Filename and New Filename side-by-side before renaming · Drag rows to reorder
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => sortFiles('az')}
                disabled={processing}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-400 disabled:opacity-40 text-xs font-medium text-gray-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                title="Sort A to Z"
              >
                <ArrowDownAZ className="w-3.5 h-3.5" />
                <span>A-Z</span>
              </button>
              <button
                type="button"
                onClick={() => sortFiles('za')}
                disabled={processing}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-400 disabled:opacity-40 text-xs font-medium text-gray-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                title="Sort Z to A"
              >
                <ArrowUpZA className="w-3.5 h-3.5" />
                <span>Z-A</span>
              </button>
              <button
                type="button"
                onClick={() => sortFiles('reverse')}
                disabled={processing}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 hover:border-brand-400 disabled:opacity-40 text-xs font-medium text-gray-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                title="Reverse current order"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reverse</span>
              </button>
            </div>
          </div>

          {skippedNotice && (
            <div className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {skippedNotice}
              </span>
              <button
                type="button"
                onClick={() => setSkippedNotice(null)}
                className="font-semibold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {previewRows.collisionsResolved > 0 && (
            <div className="px-5 py-2.5 bg-sky-50 dark:bg-sky-950/50 border-b border-sky-200 dark:border-sky-900 text-xs text-sky-800 dark:text-sky-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Duplicate filenames detected — automatically appended unique numbers (e.g. (2)) to prevent overwrites.
              </span>
            </div>
          )}

          <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
            <table className="w-full min-w-[580px] text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-gray-50/95 dark:bg-slate-800/95 backdrop-blur-sm border-b border-gray-200 dark:border-slate-700">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-2 w-14">#</th>
                  <th className="py-2.5 px-3 w-[42%]">Original Filename</th>
                  <th className="py-2.5 px-1 w-6 text-center" aria-hidden="true"></th>
                  <th className="py-2.5 px-3 w-[44%]">New Filename</th>
                  <th className="py-2.5 pl-2 pr-4 text-right w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {previewRows.rows.map((row) => {
                  const isEditing = editingId === row.item.id;
                  const isDragging = draggedIndex === row.index;
                  const isPreviewSelected = previewFileEntry?.id === row.item.id;
                  const isDropTarget =
                    dragOverIndex === row.index &&
                    draggedIndex !== null &&
                    draggedIndex !== row.index;
                  const dropEdgeClass = isDropTarget
                    ? draggedIndex! > row.index
                      ? 'border-t-2 border-t-brand-500 bg-brand-50/60 dark:bg-brand-950/40'
                      : 'border-b-2 border-b-brand-500 bg-brand-50/60 dark:bg-brand-950/40'
                    : '';

                  return (
                    <tr
                      key={row.item.id}
                      draggable={!isEditing && !processing}
                      onDragStart={(e) => onDragStart(e, row.index)}
                      onDragOver={(e) => onDragOverRow(e, row.index)}
                      onDrop={(e) => onDropRow(e, row.index)}
                      onDragEnd={onDragEndRow}
                      className={`transition-colors ${!isEditing && !processing ? 'cursor-grab active:cursor-grabbing' : ''} ${
                        isDragging
                          ? 'opacity-40 bg-brand-50/40 dark:bg-brand-950/30'
                          : isDropTarget
                          ? dropEdgeClass
                          : isPreviewSelected
                          ? 'bg-brand-50/40 dark:bg-brand-950/20'
                          : 'hover:bg-gray-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Reorder & Index */}
                      <td className="py-3 pl-4 pr-2 align-middle whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-gray-300 dark:text-slate-600 hover:text-gray-500 dark:hover:text-slate-400 shrink-0"
                            title="Drag row to reorder"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <span
                            className="text-xs font-mono tabular-nums text-gray-400 dark:text-slate-500"
                            data-no-translate="true"
                          >
                            {row.index + 1}
                          </span>
                        </div>
                      </td>

                      {/* Original Filename */}
                      <td className="py-3 px-3 align-middle max-w-[230px]">
                        <div
                          className="text-xs font-medium text-gray-700 dark:text-slate-300 truncate"
                          data-no-translate="true"
                          title={row.originalName}
                        >
                          {row.originalName}
                        </div>
                        <div
                          className="text-[11px] text-gray-400 dark:text-slate-500 tabular-nums mt-0.5"
                          data-no-translate="true"
                        >
                          {formatFileSize(row.item.file.size)}
                        </div>
                      </td>

                      {/* Arrow Separator */}
                      <td className="py-3 px-1 align-middle text-center text-gray-300 dark:text-slate-600">
                        <ArrowRight className="w-3.5 h-3.5 mx-auto" />
                      </td>

                      {/* New Filename */}
                      <td className="py-3 px-3 align-middle max-w-[240px]">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingValue}
                              onChange={(e) => setEditingValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit(row.item.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              className="w-full border border-brand-400 dark:border-brand-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded px-2 py-1 text-xs font-mono focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitInlineEdit(row.item.id)}
                              className="p-1 rounded bg-brand-500 text-white hover:bg-brand-600 shrink-0"
                              title="Save name"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-xs sm:text-sm font-mono font-semibold truncate ${
                                  row.changed
                                    ? 'text-brand-600 dark:text-brand-400'
                                    : 'text-gray-700 dark:text-slate-200'
                                }`}
                                data-no-translate="true"
                                title={row.newName}
                              >
                                {row.newName}
                              </span>
                              {row.isCustomOverride && (
                                <button
                                  type="button"
                                  onClick={() => clearCustomName(row.item.id)}
                                  className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline shrink-0"
                                  title="Reset to batch rule"
                                >
                                  (Reset)
                                </button>
                              )}
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {processing ? (
                                row.index < processedCount ? (
                                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    Processed
                                  </span>
                                ) : row.index === processedCount && processingStage === 'renaming' ? (
                                  <span className="font-semibold text-brand-600 dark:text-brand-400">
                                    Processing...
                                  </span>
                                ) : (
                                  <span className="text-gray-400 dark:text-slate-500">Queued</span>
                                )
                              ) : (
                                <span className="text-gray-400 dark:text-slate-500">
                                  {row.wasDeduplicated
                                    ? 'Auto-numbered to avoid duplicate'
                                    : row.changed
                                    ? 'Will be renamed'
                                    : 'Unchanged'}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Row Actions */}
                      <td className="py-3 pl-2 pr-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setPreviewFileId(row.item.id)}
                            disabled={processing}
                            className={`p-1.5 rounded transition-colors disabled:opacity-30 ${
                              isPreviewSelected
                                ? 'bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                                : 'text-gray-400 dark:text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-gray-100 dark:hover:bg-slate-800'
                            }`}
                            title="Preview first page"
                            aria-label="Preview first page"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => startInlineEdit(row.item.id, row.newName)}
                              disabled={processing}
                              className="p-1.5 rounded text-gray-400 dark:text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 disabled:opacity-30 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit this filename manually"
                              aria-label="Edit filename"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => moveFile(row.index, 'up')}
                            disabled={processing || row.index === 0}
                            className="p-1.5 rounded text-gray-400 dark:text-slate-500 hover:text-gray-700 dark:hover:text-slate-200 disabled:opacity-30 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                            title="Move up"
                            aria-label="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFile(row.index, 'down')}
                            disabled={processing || row.index === previewRows.rows.length - 1}
                            className="p-1.5 rounded text-gray-400 dark:text-slate-500 hover:text-gray-700 dark:hover:text-slate-200 disabled:opacity-30 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                            title="Move down"
                            aria-label="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFile(row.item.id)}
                            disabled={processing}
                            className="p-1.5 rounded text-gray-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 disabled:opacity-30 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                            title="Remove file"
                            aria-label="Remove file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {previewFileEntry && (
            <div className="p-4 border-t border-gray-200 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-950/30">
              <PdfFirstPagePreview
                file={previewFileEntry.file}
                title="Selected PDF First-Page Preview"
                fileIndex={resolvedPreviewIndex}
                totalFiles={files.length}
                onPrevFile={
                  files.length > 1
                    ? () => {
                        const prevIdx =
                          (resolvedPreviewIndex - 1 + files.length) % files.length;
                        setPreviewFileId(files[prevIdx].id);
                      }
                    : undefined
                }
                onNextFile={
                  files.length > 1
                    ? () => {
                        const nextIdx = (resolvedPreviewIndex + 1) % files.length;
                        setPreviewFileId(files[nextIdx].id);
                      }
                    : undefined
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BatchRenamePdf;
