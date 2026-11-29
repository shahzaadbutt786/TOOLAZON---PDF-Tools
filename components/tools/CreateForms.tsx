import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  FileUp,
  Download,
  Plus,
  Type,
  AlignLeft,
  CheckSquare,
  CircleDot,
  ChevronDown,
  Calendar,
  Hash,
  Mail,
  PenTool,
  Feather,
  Send,
  Trash2,
  Settings,
  Loader2,
  MousePointer,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  CopyPlus,
  FilePlus2,
  FolderOpen,
  Eye,
  PencilRuler,
  Grid,
  Magnet,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Layers,
  X,
  Info,
  Minus,
  ShieldAlert,
  Image as ImageIcon,
  Upload,
  HelpCircle,
} from 'lucide-react';
import { SignatureModal } from './SignatureModal';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import {
  exportInteractivePdf,
  loadUploadedPdf,
} from './createForms/pdfFormEngine';
import {
  createDefaultField,
  createUid,
  FONT_FAMILIES,
  FormField,
  FormPage,
  HistorySnapshot,
  PAGE_PRESETS,
  PagePresetKey,
  PALETTE_ELEMENTS,
  PreviewSignatureValue,
  PreviewValuesMap,
  sanitizeFieldName,
  WorkspaceMode,
  FieldType,
} from './createForms/types';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  onConfirm: () => void;
}

const ELEMENT_ICONS: Record<FieldType, React.ComponentType<{ className?: string }>> = {
  text: Type,
  textarea: AlignLeft,
  checkbox: CheckSquare,
  radio: CircleDot,
  dropdown: ChevronDown,
  date: Calendar,
  number: Hash,
  email: Mail,
  signature: PenTool,
  initials: Feather,
  image: ImageIcon,
  submit: Send,
  label: Type,
};

interface CreateFormsProps {
  embedded?: boolean;
}

const GRID_SIZE_OPTIONS = [8, 10, 15, 20, 25, 40] as const;

const snapToStep = (value: number, step: number): number => {
  if (step <= 1) return Math.round(value);
  return Math.round(value / step) * step;
};

const createInitialBlankPage = (presetKey: PagePresetKey = 'a4'): FormPage => {
  const preset = PAGE_PRESETS[presetKey];
  return {
    id: createUid('page'),
    width: preset.width,
    height: preset.height,
    sourceType: 'blank',
  };
};

const CreateForms: React.FC<CreateFormsProps> = ({ embedded = false }) => {
  // Document & Workspace State
  const [documentTitle, setDocumentTitle] = useState<string>('Untitled Form');
  const [mode, setMode] = useState<WorkspaceMode>('scratch');
  const [pagePreset, setPagePreset] = useState<PagePresetKey>('a4');
  const [pages, setPages] = useState<FormPage[]>(() => [createInitialBlankPage('a4')]);
  const [fields, setFields] = useState<FormField[]>([]);
  const [activePageId, setActivePageId] = useState<string>(() => '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadedPdfBytes, setUploadedPdfBytes] = useState<Uint8Array | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  // View & Responsive Panel State
  const [scale, setScale] = useState<number>(1.0);
  const [snapToGrid, setSnapToGrid] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [gridSize, setGridSize] = useState<number>(10);
  const [mobileTab, setMobileTab] = useState<'elements' | 'canvas' | 'properties'>('canvas');

  // History (Undo/Redo)
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const isApplyingHistoryRef = useRef(false);

  // Clipboard (Copy / Paste)
  const [copiedField, setCopiedField] = useState<FormField | null>(null);

  // Preview Interactive Values
  const [previewValues, setPreviewValues] = useState<PreviewValuesMap>({});
  const [previewMissingIds, setPreviewMissingIds] = useState<Set<string>>(new Set());
  const [embedPreviewOnDownload, setEmbedPreviewOnDownload] = useState<boolean>(false);
  const [signatureTargetFieldId, setSignatureTargetFieldId] = useState<string | null>(null);

  // Pointer Drag / Resize State
  const [dragState, setDragState] = useState<{
    id: string;
    pageId: string;
    isResize: boolean;
    offsetX: number;
    offsetY: number;
    hasMoved: boolean;
  } | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);
  const [pdfDropActive, setPdfDropActive] = useState<boolean>(false);

  // Progress & Modals
  const [busyState, setBusyState] = useState<{
    active: boolean;
    percent: number;
    stage: string;
  }>({ active: false, percent: 0, stage: '' });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // Refs
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);
  const imageBoxFileInputRef = useRef<HTMLInputElement>(null);
  const imageBoxTargetRef = useRef<{ fieldId: string; target: 'designer' | 'preview' } | null>(null);

  // Sync activePageId when pages first initialize
  useEffect(() => {
    if (pages.length > 0 && (!activePageId || !pages.some((p) => p.id === activePageId))) {
      setActivePageId(pages[0].id);
    }
  }, [pages, activePageId]);

  // Toast helper
  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = createUid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  // History helper
  const commitHistory = useCallback(
    (nextPages: FormPage[], nextFields: FormField[]) => {
      if (isApplyingHistoryRef.current) return;
      emitDocumentDirty();
      const snapshot: HistorySnapshot = {
        pages: nextPages.map((p) => ({ ...p })),
        fields: JSON.parse(JSON.stringify(nextFields)),
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const updated = [...sliced, snapshot];
        if (updated.length > 35) updated.shift();
        setHistoryIndex(updated.length - 1);
        return updated;
      });
    },
    [historyIndex]
  );

  // Initialize first history snapshot once
  useEffect(() => {
    if (history.length === 0 && pages.length > 0) {
      setHistory([
        {
          pages: pages.map((p) => ({ ...p })),
          fields: [],
        },
      ]);
      setHistoryIndex(0);
    }
  }, [history.length, pages]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex >= 0 && historyIndex < history.length - 1;

  const undo = useCallback(() => {
    if (!canUndo) return;
    isApplyingHistoryRef.current = true;
    const prevIdx = historyIndex - 1;
    const snap = history[prevIdx];
    setPages(snap.pages.map((p) => ({ ...p })));
    setFields(JSON.parse(JSON.stringify(snap.fields)));
    setHistoryIndex(prevIdx);
    if (selectedId && !snap.fields.some((f) => f.id === selectedId)) {
      setSelectedId(null);
    }
    setTimeout(() => {
      isApplyingHistoryRef.current = false;
    }, 0);
  }, [canUndo, history, historyIndex, selectedId]);

  const redo = useCallback(() => {
    if (!canRedo) return;
    isApplyingHistoryRef.current = true;
    const nextIdx = historyIndex + 1;
    const snap = history[nextIdx];
    setPages(snap.pages.map((p) => ({ ...p })));
    setFields(JSON.parse(JSON.stringify(snap.fields)));
    setHistoryIndex(nextIdx);
    if (selectedId && !snap.fields.some((f) => f.id === selectedId)) {
      setSelectedId(null);
    }
    setTimeout(() => {
      isApplyingHistoryRef.current = false;
    }, 0);
  }, [canRedo, history, historyIndex, selectedId]);

  // Fit active page width to viewport container
  const handleFitWidth = useCallback(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    const targetPage = pages.find((p) => p.id === activePageId) || pages[0];
    if (!targetPage) return;
    const available = el.clientWidth - (window.innerWidth < 640 ? 28 : 72);
    if (available <= 0) return;
    const nextScale = Math.max(0.35, Math.min(1.85, available / targetPage.width));
    setScale(Number(nextScale.toFixed(2)));
  }, [pages, activePageId]);

  useEffect(() => {
    const timer = setTimeout(handleFitWidth, 60);
    window.addEventListener('resize', handleFitWidth);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleFitWidth);
    };
  }, [handleFitWidth]);

  // Selected field & name collision detector
  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedId) || null,
    [fields, selectedId]
  );

  const duplicateNameWarning = useMemo(() => {
    if (!selectedField || selectedField.type === 'radio' || selectedField.type === 'label') {
      return null;
    }
    const normalized = selectedField.name.trim().toLowerCase();
    if (!normalized) return 'Field name is required for PDF export.';
    const count = fields.filter(
      (f) => f.type !== 'radio' && f.type !== 'label' && f.name.trim().toLowerCase() === normalized
    ).length;
    return count > 1 ? 'Duplicate field name detected. Non-radio fields must be unique.' : null;
  }, [fields, selectedField]);

  // Field CRUD
  const addFieldToPage = useCallback(
    (type: FieldType, pageIdOverride?: string, coords?: { x: number; y: number }) => {
      const targetPage =
        pages.find((p) => p.id === (pageIdOverride || activePageId)) || pages[0];
      if (!targetPage) return;

      const step = snapToGrid ? gridSize : 1;
      const created = createDefaultField(type, targetPage, fields, coords, step);
      const nextFields = [...fields, created];
      setFields(nextFields);
      setSelectedId(created.id);
      setActivePageId(targetPage.id);
      commitHistory(pages, nextFields);
      if (mode === 'preview') setMode(uploadedPdfBytes ? 'upload' : 'scratch');
      if (window.innerWidth < 1024) setMobileTab('canvas');
    },
    [pages, activePageId, fields, snapToGrid, gridSize, commitHistory, mode, uploadedPdfBytes]
  );

  const updateFieldLive = useCallback((id: string, updates: Partial<FormField>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
    emitDocumentDirty();
  }, []);

  const deleteFieldById = useCallback(
    (id: string) => {
      const nextFields = fields.filter((f) => f.id !== id);
      setFields(nextFields);
      if (selectedId === id) setSelectedId(null);
      commitHistory(pages, nextFields);
    },
    [fields, pages, selectedId, commitHistory]
  );

  const duplicateFieldById = useCallback(
    (id: string) => {
      const source = fields.find((f) => f.id === id);
      if (!source) return;
      const page = pages.find((p) => p.id === source.pageId) || pages[0];
      if (!page) return;

      const suffix = Math.random().toString(36).slice(2, 5);
      const offset = snapToGrid ? Math.max(gridSize, 16) : 16;
      const rawX = snapToGrid ? snapToStep(source.x + offset, gridSize) : source.x + offset;
      const rawY = snapToGrid ? snapToStep(source.y + offset, gridSize) : source.y + offset;
      const clone: FormField = {
        ...JSON.parse(JSON.stringify(source)),
        id: createUid('fld'),
        x: Math.max(0, Math.min(page.width - source.width, rawX)),
        y: Math.max(0, Math.min(page.height - source.height, rawY)),
        name:
          source.type === 'radio'
            ? source.name
            : `${source.name}_copy_${suffix}`,
        value: source.type === 'radio' ? `option_${suffix}` : source.value,
      };
      const nextFields = [...fields, clone];
      setFields(nextFields);
      setSelectedId(clone.id);
      commitHistory(pages, nextFields);
    },
    [fields, pages, snapToGrid, gridSize, commitHistory]
  );

  const pasteCopiedField = useCallback(() => {
    if (!copiedField) return;
    const page = pages.find((p) => p.id === activePageId) || pages[0];
    if (!page) return;
    const suffix = Math.random().toString(36).slice(2, 5);
    const offset = snapToGrid ? Math.max(gridSize, 20) : 20;
    const rawX = snapToGrid ? snapToStep(copiedField.x + offset, gridSize) : copiedField.x + offset;
    const rawY = snapToGrid ? snapToStep(copiedField.y + offset, gridSize) : copiedField.y + offset;
    const pasted: FormField = {
      ...JSON.parse(JSON.stringify(copiedField)),
      id: createUid('fld'),
      pageId: page.id,
      x: Math.min(Math.max(0, rawX), Math.max(0, page.width - copiedField.width)),
      y: Math.min(Math.max(0, rawY), Math.max(0, page.height - copiedField.height)),
      name:
        copiedField.type === 'radio'
          ? copiedField.name
          : `${copiedField.name}_${suffix}`,
      value: copiedField.type === 'radio' ? `option_${suffix}` : copiedField.value,
    };
    const nextFields = [...fields, pasted];
    setFields(nextFields);
    setSelectedId(pasted.id);
    commitHistory(pages, nextFields);
    pushToast('info', 'Pasted field onto current page.');
  }, [copiedField, pages, activePageId, fields, snapToGrid, gridSize, commitHistory, pushToast]);

  const snapFieldToGridById = useCallback(
    (id: string) => {
      const target = fields.find((f) => f.id === id);
      if (!target) return;
      const page = pages.find((p) => p.id === target.pageId) || pages[0];
      if (!page) return;
      const minSize = Math.min(20, Math.max(10, gridSize));
      const nextWidth = Math.max(
        minSize,
        Math.min(snapToStep(target.width, gridSize), page.width)
      );
      const nextHeight = Math.max(
        minSize,
        Math.min(snapToStep(target.height, gridSize), page.height)
      );
      const nextX = Math.max(
        0,
        Math.min(snapToStep(target.x, gridSize), Math.max(0, page.width - nextWidth))
      );
      const nextY = Math.max(
        0,
        Math.min(snapToStep(target.y, gridSize), Math.max(0, page.height - nextHeight))
      );
      const nextFields = fields.map((f) =>
        f.id === id
          ? { ...f, x: nextX, y: nextY, width: nextWidth, height: nextHeight }
          : f
      );
      setFields(nextFields);
      commitHistory(pages, nextFields);
      pushToast('info', `Aligned "${target.name}" to ${gridSize} pt grid.`);
    },
    [fields, pages, gridSize, commitHistory, pushToast]
  );

  const addRadioOptionToGroup = useCallback(() => {
    if (!selectedField || selectedField.type !== 'radio') return;
    const page = pages.find((p) => p.id === selectedField.pageId) || pages[0];
    if (!page) return;

    const groupCount = fields.filter(
      (f) => f.type === 'radio' && f.name === selectedField.name
    ).length;

    let newY = selectedField.y + selectedField.height + 10;
    let newX = selectedField.x;
    if (newY + selectedField.height > page.height) {
      newY = selectedField.y;
      newX = Math.min(page.width - selectedField.width, selectedField.x + selectedField.width + 18);
    }

    const newOption: FormField = {
      ...JSON.parse(JSON.stringify(selectedField)),
      id: createUid('fld'),
      x: newX,
      y: newY,
      defaultChecked: false,
      label: `Option ${groupCount + 1}`,
      value: `option_${groupCount + 1}`,
    };

    const nextFields = [...fields, newOption];
    setFields(nextFields);
    setSelectedId(newOption.id);
    commitHistory(pages, nextFields);
  }, [selectedField, pages, fields, commitHistory]);

  // Page management
  const addBlankPage = useCallback(
    (insertAt?: number) => {
      const newPage = createInitialBlankPage(pagePreset);
      const nextPages = [...pages];
      if (typeof insertAt === 'number' && insertAt >= 0) {
        nextPages.splice(insertAt, 0, newPage);
      } else {
        nextPages.push(newPage);
      }
      setPages(nextPages);
      setActivePageId(newPage.id);
      commitHistory(nextPages, fields);
    },
    [pagePreset, pages, fields, commitHistory]
  );

  const deletePageById = useCallback(
    (pageId: string) => {
      if (pages.length <= 1) {
        pushToast('error', 'At least one page is required in the form.');
        return;
      }
      const nextPages = pages.filter((p) => p.id !== pageId);
      const nextFields = fields.filter((f) => f.pageId !== pageId);
      setPages(nextPages);
      setFields(nextFields);
      if (activePageId === pageId) setActivePageId(nextPages[0].id);
      if (selectedField?.pageId === pageId) setSelectedId(null);
      commitHistory(nextPages, nextFields);
    },
    [pages, fields, activePageId, selectedField, commitHistory, pushToast]
  );

  const applyPresetToBlankPages = (presetKey: PagePresetKey) => {
    setPagePreset(presetKey);
    const preset = PAGE_PRESETS[presetKey];
    const nextPages = pages.map((p) =>
      p.sourceType === 'blank' ? { ...p, width: preset.width, height: preset.height } : p
    );
    setPages(nextPages);
    commitHistory(nextPages, fields);
  };

  // New Blank Form & Clear All Fields
  const resetToNewBlankForm = useCallback(() => {
    const freshPage = createInitialBlankPage(pagePreset);
    setUploadedPdfBytes(null);
    setUploadedFileName(null);
    setDocumentTitle('Untitled Form');
    setPages([freshPage]);
    setFields([]);
    setActivePageId(freshPage.id);
    setSelectedId(null);
    setPreviewValues({});
    setPreviewMissingIds(new Set());
    setMode('scratch');
    setHistory([{ pages: [freshPage], fields: [] }]);
    setHistoryIndex(0);
    emitDocumentCleared();
    pushToast('info', 'Started a new blank PDF form.');
  }, [pagePreset, pushToast]);

  const handleRequestNewForm = () => {
    if (fields.length === 0 && !uploadedPdfBytes) {
      resetToNewBlankForm();
      return;
    }
    setConfirmDialog({
      title: 'Create New Blank Form?',
      description:
        'This will clear your current pages and fields to start fresh. Save your JSON project first if you want to keep a backup.',
      confirmLabel: 'Create New Form',
      tone: 'primary',
      onConfirm: () => {
        setConfirmDialog(null);
        resetToNewBlankForm();
      },
    });
  };

  const handleRequestClearAllFields = () => {
    if (fields.length === 0) return;
    setConfirmDialog({
      title: 'Clear All Form Fields?',
      description: `Remove all ${fields.length} form field${fields.length === 1 ? '' : 's'} from this document? You can undo this immediately with Ctrl+Z.`,
      confirmLabel: 'Clear All Fields',
      tone: 'danger',
      onConfirm: () => {
        setConfirmDialog(null);
        setFields([]);
        setSelectedId(null);
        setPreviewValues({});
        setPreviewMissingIds(new Set());
        commitHistory(pages, []);
        pushToast('info', 'All form fields cleared.');
      },
    });
  };

  // Upload existing PDF
  const handlePdfUploadFile = async (file: File) => {
    setBusyState({ active: true, percent: 5, stage: 'Validating PDF...' });
    try {
      const result = await loadUploadedPdf(file, (percent, stage) => {
        setBusyState({ active: true, percent, stage });
      });

      const baseTitle = file.name.replace(/\.pdf$/i, '') || 'Uploaded Form';
      setDocumentTitle(baseTitle);
      setUploadedPdfBytes(result.bytes);
      setUploadedFileName(file.name);
      setPages(result.pages);
      setFields([]);
      setActivePageId(result.pages[0].id);
      setSelectedId(null);
      setPreviewValues({});
      setPreviewMissingIds(new Set());
      setMode('upload');
      setHistory([{ pages: result.pages.map((p) => ({ ...p })), fields: [] }]);
      setHistoryIndex(0);
      emitDocumentDirty();

      pushToast(
        'success',
        `Loaded "${file.name}" (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}).`
      );
    } catch (err: any) {
      pushToast('error', err?.message || 'Failed to open the selected PDF.');
    } finally {
      setBusyState({ active: false, percent: 0, stage: '' });
    }
  };

  // Image Box upload helpers (Designer & Preview)
  const openImageBoxPicker = useCallback(
    (fieldId: string, target: 'designer' | 'preview') => {
      imageBoxTargetRef.current = { fieldId, target };
      imageBoxFileInputRef.current?.click();
    },
    []
  );

  const handleImageBoxFileSelected = useCallback(
    (file: File) => {
      const targetInfo = imageBoxTargetRef.current;
      imageBoxTargetRef.current = null;
      if (!targetInfo) return;

      const isImage =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name);
      if (!isImage) {
        pushToast('error', 'Please select a valid image file (PNG, JPG, WebP, GIF, or SVG).');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        pushToast('error', 'Image exceeds the 15 MB size limit.');
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) {
          pushToast('error', 'Could not read the selected image.');
          return;
        }

        if (targetInfo.target === 'preview') {
          setPreviewValues((prev) => ({
            ...prev,
            [targetInfo.fieldId]: {
              dataUrl,
              label: file.name,
            },
          }));
          setPreviewMissingIds((prev) => {
            const next = new Set(prev);
            next.delete(targetInfo.fieldId);
            return next;
          });
          pushToast('success', `Uploaded "${file.name}" into image box.`);
        } else {
          setFields((prev) => {
            const nextFields = prev.map((f) =>
              f.id === targetInfo.fieldId
                ? { ...f, imageDataUrl: dataUrl, imageFileName: file.name }
                : f
            );
            commitHistory(pages, nextFields);
            return nextFields;
          });
          pushToast('success', `Attached "${file.name}" to image box.`);
        }
      };
      reader.onerror = () => {
        pushToast('error', 'Failed to read the selected image file.');
      };
      reader.readAsDataURL(file);
    },
    [commitHistory, pages, pushToast]
  );

  // Export Interactive Fillable PDF
  const handleDownloadPdf = async (includePreviewAnswers = false) => {
    const emptyNames = fields.filter((f) => f.type !== 'label' && !f.name.trim());
    if (emptyNames.length > 0) {
      setSelectedId(emptyNames[0].id);
      pushToast('error', `Field "${emptyNames[0].label || emptyNames[0].type}" must have a Field Name.`);
      return;
    }

    const nonRadioNames = fields
      .filter((f) => f.type !== 'radio' && f.type !== 'label')
      .map((f) => f.name.trim().toLowerCase());
    if (new Set(nonRadioNames).size !== nonRadioNames.length) {
      pushToast('error', 'Each non-radio field must have a unique Field Name before exporting.');
      return;
    }

    setBusyState({ active: true, percent: 5, stage: 'Preparing PDF export...' });
    try {
      const result = await exportInteractivePdf({
        pages,
        fields,
        uploadedPdfBytes,
        previewValues,
        embedPreviewValues: includePreviewAnswers,
        onProgress: (percent, stage) => {
          setBusyState({ active: true, percent, stage });
        },
      });

      const blob = new Blob([result.bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (documentTitle.trim() || 'toolazon_form')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      a.href = url;
      a.download = `${safeName || 'toolazon_form'}_fillable.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      emitDocumentDownloaded();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      pushToast(
        'success',
        `Exported interactive PDF (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}, ${result.fieldCount} AcroForm field${result.fieldCount === 1 ? '' : 's'}).`
      );
    } catch (err: any) {
      pushToast('error', err?.message || 'Failed to generate fillable PDF.');
    } finally {
      setBusyState({ active: false, percent: 0, stage: '' });
    }
  };

  // Pointer Drag & Resize Handlers (Window-level listeners for smooth dragging & touch)
  const startFieldPointer = (
    e: React.PointerEvent,
    field: FormField,
    pageId: string,
    isResize: boolean
  ) => {
    if (mode === 'preview') return;
    e.stopPropagation();
    e.preventDefault();

    const pageEl = document.getElementById(`form-page-${pageId}`);
    if (!pageEl) return;
    const rect = pageEl.getBoundingClientRect();
    const logicalX = (e.clientX - rect.left) / scale;
    const logicalY = (e.clientY - rect.top) / scale;

    setSelectedId(field.id);
    setActivePageId(pageId);
    setDragState({
      id: field.id,
      pageId,
      isResize,
      offsetX: logicalX - field.x,
      offsetY: logicalY - field.y,
      hasMoved: false,
    });
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const pageEl = document.getElementById(`form-page-${dragState.pageId}`);
      const pageMeta = pages.find((p) => p.id === dragState.pageId);
      if (!pageEl || !pageMeta) return;

      const rect = pageEl.getBoundingClientRect();
      const logicalX = (e.clientX - rect.left) / scale;
      const logicalY = (e.clientY - rect.top) / scale;
      const step = snapToGrid ? gridSize : 1;
      const minSize = snapToGrid ? Math.min(20, Math.max(10, gridSize)) : 14;

      setDragState((prev) => (prev && !prev.hasMoved ? { ...prev, hasMoved: true } : prev));

      setFields((prev) =>
        prev.map((f) => {
          if (f.id !== dragState.id) return f;
          if (dragState.isResize) {
            let nextW = snapToStep(logicalX - f.x, step);
            let nextH = snapToStep(logicalY - f.y, step);
            nextW = Math.max(minSize, Math.min(nextW, pageMeta.width - f.x));
            nextH = Math.max(minSize, Math.min(nextH, pageMeta.height - f.y));
            return { ...f, width: nextW, height: nextH };
          } else {
            let nextX = snapToStep(logicalX - dragState.offsetX, step);
            let nextY = snapToStep(logicalY - dragState.offsetY, step);
            nextX = Math.max(0, Math.min(nextX, pageMeta.width - f.width));
            nextY = Math.max(0, Math.min(nextY, pageMeta.height - f.height));
            return { ...f, x: nextX, y: nextY };
          }
        })
      );
    };

    const handlePointerUp = () => {
      if (dragState.hasMoved) {
        commitHistory(pages, fields);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, pages, fields, scale, snapToGrid, gridSize, commitHistory]);

  // Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z' && !isEditingInput) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y' && !isEditingInput) {
        e.preventDefault();
        redo();
        return;
      }

      if (isEditingInput || mode === 'preview') return;

      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }

      if (mod && e.key.toLowerCase() === 'c' && selectedField) {
        e.preventDefault();
        setCopiedField(JSON.parse(JSON.stringify(selectedField)));
        pushToast('info', `Copied "${selectedField.name}".`);
        return;
      }

      if (mod && e.key.toLowerCase() === 'v' && copiedField) {
        e.preventDefault();
        pasteCopiedField();
        return;
      }

      if (mod && e.key.toLowerCase() === 'd' && selectedField) {
        e.preventDefault();
        duplicateFieldById(selectedField.id);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedField) {
        e.preventDefault();
        deleteFieldById(selectedField.id);
        return;
      }

      if (!mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          setSnapToGrid((v) => !v);
        } else {
          setShowGrid((v) => !v);
        }
        return;
      }

      if (
        selectedField &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const baseStep = snapToGrid ? gridSize : 1;
        const delta = e.shiftKey ? (snapToGrid ? gridSize * 2 : 10) : baseStep;
        const page = pages.find((p) => p.id === selectedField.pageId);
        if (!page) return;
        let dx = 0;
        let dy = 0;
        if (e.key === 'ArrowLeft') dx = -delta;
        if (e.key === 'ArrowRight') dx = delta;
        if (e.key === 'ArrowUp') dy = -delta;
        if (e.key === 'ArrowDown') dy = delta;

        const rawX = snapToGrid
          ? snapToStep(selectedField.x + dx, gridSize)
          : selectedField.x + dx;
        const rawY = snapToGrid
          ? snapToStep(selectedField.y + dy, gridSize)
          : selectedField.y + dy;
        const nextX = Math.max(0, Math.min(rawX, page.width - selectedField.width));
        const nextY = Math.max(0, Math.min(rawY, page.height - selectedField.height));
        const nextFields = fields.map((f) =>
          f.id === selectedField.id ? { ...f, x: nextX, y: nextY } : f
        );
        setFields(nextFields);
        commitHistory(pages, nextFields);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    selectedField,
    copiedField,
    pages,
    fields,
    snapToGrid,
    gridSize,
    undo,
    redo,
    pasteCopiedField,
    duplicateFieldById,
    deleteFieldById,
    commitHistory,
    pushToast,
  ]);

  // Seed default values when entering Preview Mode
  const enterPreviewMode = () => {
    setSelectedId(null);
    setPreviewMissingIds(new Set());
    setPreviewValues((prev) => {
      const next = { ...prev };
      for (const f of fields) {
        if (f.type === 'radio') {
          if (f.defaultChecked && next[f.name] === undefined) {
            next[f.name] = f.value || f.id;
          }
        } else if (f.type === 'checkbox') {
          if (next[f.id] === undefined) {
            next[f.id] = Boolean(f.defaultChecked);
          }
        } else if (f.defaultValue && next[f.id] === undefined) {
          next[f.id] = f.defaultValue;
        }
      }
      return next;
    });
    setMode('preview');
  };

  // Validate required fields when clicking Submit in Preview Mode
  const handlePreviewSubmitTest = () => {
    const missing = new Set<string>();

    for (const f of fields) {
      if (!f.required || f.type === 'label' || f.type === 'submit') continue;

      if (f.type === 'radio') {
        const groupHasValue = Boolean(previewValues[f.name]);
        if (!groupHasValue) missing.add(f.id);
      } else if (f.type === 'checkbox') {
        if (!previewValues[f.id]) missing.add(f.id);
      } else if (f.type === 'signature' || f.type === 'initials') {
        const sig = previewValues[f.id] as PreviewSignatureValue | undefined;
        if (!sig?.dataUrl) missing.add(f.id);
      } else if (f.type === 'image') {
        const pv = previewValues[f.id];
        const resolvedUrl =
          pv && typeof pv === 'object'
            ? (pv as PreviewSignatureValue).dataUrl
            : f.imageDataUrl;
        if (!resolvedUrl) missing.add(f.id);
      } else {
        const val = String(previewValues[f.id] ?? '').trim();
        if (!val) missing.add(f.id);
      }
    }

    setPreviewMissingIds(missing);
    if (missing.size > 0) {
      pushToast(
        'error',
        `${missing.size} required field${missing.size === 1 ? ' is' : 's are'} missing a value.`
      );
    } else {
      pushToast('success', 'Form validation passed! All required fields are filled.');
    }
  };

  // Scroll to specific page
  const scrollToPage = (pageId: string) => {
    setActivePageId(pageId);
    const el = document.getElementById(`form-page-${pageId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activePageIndex = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId)
  );

  // Canvas drag-and-drop from Left Sidebar Elements
  const handlePageDragOver = (e: React.DragEvent, pageId: string) => {
    if (e.dataTransfer.types.includes('application/x-toolazon-field')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (dragOverPageId !== pageId) setDragOverPageId(pageId);
    }
  };

  const handlePageDrop = (e: React.DragEvent, pageId: string) => {
    setDragOverPageId(null);
    const rawType = e.dataTransfer.getData('application/x-toolazon-field') as FieldType;
    if (!rawType) return;
    e.preventDefault();

    const pageEl = document.getElementById(`form-page-${pageId}`);
    if (!pageEl) {
      addFieldToPage(rawType, pageId);
      return;
    }
    const rect = pageEl.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    addFieldToPage(rawType, pageId, { x, y });
  };

  const signatureTargetField = fields.find((f) => f.id === signatureTargetFieldId) || null;

  return (
    <div
      className={`${
        embedded
          ? 'min-h-screen lg:h-screen'
          : 'min-h-[calc(100vh-64px)] lg:h-[calc(100vh-64px)]'
      } flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans select-none`}
    >
      {/* Hidden File Inputs */}
      <input
        ref={pdfFileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handlePdfUploadFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageBoxFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageBoxFileSelected(f);
          e.target.value = '';
        }}
      />

      {/* TOP WORKSPACE NAVIGATION */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 lg:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-30">
        {/* Left: Brand & Document Name */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              T
            </div>
            <div className="min-w-0 leading-tight">
              <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                Toolazon Form Builder
              </h1>
              <div className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                100% Client-Side AcroForm
              </div>
            </div>
          </div>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

          <input
            type="text"
            value={documentTitle}
            onChange={(e) => setDocumentTitle(e.target.value)}
            aria-label="Form document title"
            className="w-32 sm:w-44 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Center: Mode Switcher */}
        <div
          data-tour="forms-modes"
          className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700/80"
          role="tablist"
          aria-label="Workspace modes"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'scratch'}
            onClick={() => setMode('scratch')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'scratch'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PencilRuler className="w-3.5 h-3.5" />
            <span>Create New</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'upload'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Upload PDF</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            onClick={enterPreviewMode}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              mode === 'preview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Form</span>
          </button>
        </div>

        {/* Right: Actions Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRequestNewForm}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            title="Start a new blank form"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">New Form</span>
          </button>

          <button
            type="button"
            onClick={() => pdfFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            title="Open existing PDF file"
          >
            <FolderOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="hidden xl:inline">Open PDF</span>
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="hidden md:flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.35, Number((s - 0.1).toFixed(2))))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              title="Zoom Out"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[46px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.1).toFixed(2))))}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              title="Zoom In"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              onClick={handleFitWidth}
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              title="Fit Page Width"
              aria-label="Fit width"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Download PDF */}
          <button
            type="button"
            data-tour="forms-download"
            disabled={busyState.active}
            onClick={() =>
              handleDownloadPdf(mode === 'preview' && embedPreviewOnDownload)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-60"
          >
            {busyState.active ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Download PDF</span>
          </button>
        </div>
      </header>

      {/* Progress Banner */}
      {busyState.active && (
        <div className="bg-indigo-50 dark:bg-indigo-950/60 border-b border-indigo-200 dark:border-indigo-900 px-4 py-2 flex items-center gap-3">
          <Loader2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 animate-spin shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs font-medium text-indigo-900 dark:text-indigo-200 mb-1">
              <span>{busyState.stage}</span>
              <span className="font-mono tabular-nums">{busyState.percent}%</span>
            </div>
            <div className="w-full h-1.5 bg-indigo-200/70 dark:bg-indigo-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-150"
                style={{ width: `${busyState.percent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Workspace Switcher (< lg) */}
      <div className="lg:hidden grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {[
          { id: 'elements', label: 'Form Fields' },
          { id: 'canvas', label: `Canvas (${pages.length})` },
          { id: 'properties', label: selectedField ? 'Properties •' : 'Properties' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id as any)}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              mobileTab === tab.id
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* MAIN 3-PANE WORKSPACE */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden relative">
        {/* LEFT SIDEBAR: FORM ELEMENTS */}
        <aside
          data-tour="forms-palette"
          className={`${
            mobileTab === 'elements' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col shrink-0 overflow-y-auto`}
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Form Elements
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {PALETTE_ELEMENTS.length} types
            </span>
          </div>

          <div className="p-3 space-y-1.5 flex-1">
            {PALETTE_ELEMENTS.map((item) => {
              const Icon = ELEMENT_ICONS[item.type];
              return (
                <button
                  key={item.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-toolazon-field', item.type);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => addFieldToPage(item.type)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/40 text-left transition-colors group"
                >
                  <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/60 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.shortDesc}
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 shrink-0" />
                </button>
              );
            })}

            {/* Optional Static Heading / Label helper */}
            <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-toolazon-field', 'label');
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => addFieldToPage('label')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 text-left transition-colors"
              >
                <div className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                  <Type className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Static Text Label
                  </div>
                  <div className="text-[10px] text-slate-400">Heading or field caption</div>
                </div>
              </button>
            </div>
          </div>

          <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Click or drag any element onto the PDF page. Exported fields are true fillable AcroForms.
          </div>
        </aside>

        {/* CENTER WORKSPACE: CANVAS & PREVIEW */}
        <section
          className={`${
            mobileTab === 'canvas' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col min-w-0 min-h-0 bg-slate-100/80 dark:bg-slate-950 relative`}
        >
          {/* Sub-toolbar: Page navigation & workspace helpers */}
          <div className="bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 overflow-hidden">
                <button
                  type="button"
                  disabled={activePageIndex <= 0}
                  onClick={() => scrollToPage(pages[activePageIndex - 1].id)}
                  className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  Page {activePageIndex + 1} / {pages.length}
                </span>
                <button
                  type="button"
                  disabled={activePageIndex >= pages.length - 1}
                  onClick={() => scrollToPage(pages[activePageIndex + 1].id)}
                  className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-35"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => addBlankPage()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium"
              >
                <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Add Page</span>
              </button>

              {mode !== 'preview' && (
                <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 overflow-hidden">
                  <button
                    type="button"
                    aria-pressed={showGrid}
                    onClick={() => setShowGrid((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-medium transition-colors ${
                      showGrid
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                    title="Toggle grid visibility (G)"
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                  <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
                  <button
                    type="button"
                    aria-pressed={snapToGrid}
                    onClick={() => setSnapToGrid((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-medium transition-colors ${
                      snapToGrid
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                    title="Toggle snap to grid (Shift+G)"
                  >
                    <Magnet className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Snap</span>
                  </button>
                  <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
                  <select
                    value={gridSize}
                    onChange={(e) => setGridSize(Number(e.target.value))}
                    aria-label="Grid spacing in points"
                    data-no-translate="true"
                    className="px-2 py-1.5 text-[11px] font-mono tabular-nums bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                    title="Grid spacing (pt)"
                  >
                    {GRID_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size} className="bg-white dark:bg-slate-800">
                        {size}pt
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {mode === 'preview' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={embedPreviewOnDownload}
                    onChange={(e) => setEmbedPreviewOnDownload(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Include preview values in PDF download</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewValues({});
                    setPreviewMissingIds(new Set());
                    pushToast('info', 'Preview inputs reset.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                {!embedded && (
                  <button
                    type="button"
                    data-tour-trigger="true"
                    onClick={() => window.dispatchEvent(new CustomEvent('toolazon:toggle-tour'))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-700 dark:text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0"
                    title="How to use Create PDF Forms"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>How to use</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  {fields.length} field{fields.length === 1 ? '' : 's'}
                </span>
                {uploadedFileName && (
                  <>
                    <span>·</span>
                    <span className="max-w-[160px] truncate font-medium text-slate-700 dark:text-slate-200">
                      {uploadedFileName}
                    </span>
                  </>
                )}
                {!embedded && (
                  <button
                    type="button"
                    data-tour-trigger="true"
                    onClick={() => window.dispatchEvent(new CustomEvent('toolazon:toggle-tour'))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-700 dark:text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0"
                    title="How to use Create PDF Forms"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>How to use</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Interactive Scrollable PDF Workspace */}
          <div
            ref={canvasScrollRef}
            className="flex-1 overflow-auto p-4 sm:p-8 flex flex-col items-center gap-6"
            onClick={() => {
              if (mode !== 'preview') setSelectedId(null);
            }}
          >
            {/* Mode 2 Prompt Card when Upload PDF tab active without uploaded file */}
            {mode === 'upload' && !uploadedPdfBytes && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  pdfFileInputRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setPdfDropActive(true);
                }}
                onDragLeave={() => setPdfDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setPdfDropActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handlePdfUploadFile(dropped);
                }}
                className={`w-full max-w-xl rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors bg-white dark:bg-slate-900 ${
                  pdfDropActive
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                <FileUp className="w-8 h-8 mx-auto mb-2 text-indigo-600 dark:text-indigo-400" />
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Upload an Existing PDF Template
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Click to browse or drag & drop a .pdf file here (max 50 MB). All pages are preserved locally.
                </p>
              </div>
            )}

            {/* Pages Stack */}
            {pages.map((page, pageIndex) => {
              const pageFields = fields.filter((f) => f.pageId === page.id);
              const isActivePage = activePageId === page.id;

              return (
                <div
                  key={page.id}
                  className="flex flex-col items-center gap-2 shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActivePageId(page.id);
                    if (mode !== 'preview') setSelectedId(null);
                  }}
                >
                  {/* Page Header Strip */}
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200 font-mono tabular-nums">
                      Page {pageIndex + 1}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.round(page.width)} × {Math.round(page.height)} pt
                    </span>
                    {page.sourceType === 'pdf' && (
                      <span>· PDF Page {(page.sourcePageIndex ?? pageIndex) + 1}</span>
                    )}
                    {pages.length > 1 && mode !== 'preview' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePageById(page.id);
                        }}
                        className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 transition-colors"
                        title="Delete page"
                        aria-label={`Delete page ${pageIndex + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* PDF Page Sheet */}
                  <div
                    id={`form-page-${page.id}`}
                    dir="ltr"
                    onDragOver={(e) => handlePageDragOver(e, page.id)}
                    onDragLeave={() => setDragOverPageId(null)}
                    onDrop={(e) => handlePageDrop(e, page.id)}
                    className={`relative bg-white shadow-md transition-shadow overflow-hidden ${
                      dragOverPageId === page.id
                        ? 'ring-2 ring-indigo-500'
                        : isActivePage
                          ? 'ring-1 ring-indigo-500/70'
                          : 'ring-1 ring-slate-300 dark:ring-slate-700'
                    }`}
                    style={{
                      width: page.width * scale,
                      height: page.height * scale,
                    }}
                  >
                    {/* Uploaded PDF Background Image */}
                    {page.previewDataUrl && (
                      <img
                        src={page.previewDataUrl}
                        alt={`PDF page ${pageIndex + 1}`}
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
                      />
                    )}

                    {/* Alignment Grid Overlay (Works on both Blank & Uploaded PDF pages) */}
                    {showGrid && mode !== 'preview' && (
                      <div
                        className="absolute inset-0 pointer-events-none z-[5]"
                        style={{
                          backgroundImage: [
                            'linear-gradient(to right, rgba(79, 70, 229, 0.22) 1px, transparent 1px)',
                            'linear-gradient(to bottom, rgba(79, 70, 229, 0.22) 1px, transparent 1px)',
                            'linear-gradient(to right, rgba(100, 116, 139, 0.14) 1px, transparent 1px)',
                            'linear-gradient(to bottom, rgba(100, 116, 139, 0.14) 1px, transparent 1px)',
                          ].join(', '),
                          backgroundSize: [
                            `${gridSize * 5 * scale}px ${gridSize * 5 * scale}px`,
                            `${gridSize * 5 * scale}px ${gridSize * 5 * scale}px`,
                            `${gridSize * scale}px ${gridSize * scale}px`,
                            `${gridSize * scale}px ${gridSize * scale}px`,
                          ].join(', '),
                        }}
                      />
                    )}

                    {/* Active Snap Guide Lines & Coordinate Readout while Dragging/Resizing */}
                    {mode !== 'preview' &&
                      snapToGrid &&
                      dragState &&
                      dragState.pageId === page.id &&
                      (() => {
                        const activeDragField = pageFields.find((f) => f.id === dragState.id);
                        if (!activeDragField) return null;
                        return (
                          <div className="absolute inset-0 pointer-events-none z-[15]">
                            <div
                              className="absolute top-0 bottom-0 border-l border-dashed border-indigo-500/70"
                              style={{ left: activeDragField.x * scale }}
                            />
                            <div
                              className="absolute top-0 bottom-0 border-l border-dashed border-indigo-500/40"
                              style={{
                                left: (activeDragField.x + activeDragField.width) * scale,
                              }}
                            />
                            <div
                              className="absolute left-0 right-0 border-t border-dashed border-indigo-500/70"
                              style={{ top: activeDragField.y * scale }}
                            />
                            <div
                              className="absolute left-0 right-0 border-t border-dashed border-indigo-500/40"
                              style={{
                                top: (activeDragField.y + activeDragField.height) * scale,
                              }}
                            />
                            <div
                              className="absolute px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px] shadow-xs whitespace-nowrap"
                              style={{
                                left: activeDragField.x * scale,
                                top: Math.max(4, activeDragField.y * scale - 22),
                              }}
                            >
                              {dragState.isResize
                                ? `${Math.round(activeDragField.width)} × ${Math.round(activeDragField.height)} pt`
                                : `X:${Math.round(activeDragField.x)} Y:${Math.round(activeDragField.y)}`}
                            </div>
                          </div>
                        );
                      })()}

                    {/* Form Fields Layer */}
                    {pageFields.map((field) => {
                      const isSelected = mode !== 'preview' && selectedId === field.id;
                      const isRadioSibling =
                        mode !== 'preview' &&
                        selectedField?.type === 'radio' &&
                        field.type === 'radio' &&
                        field.name === selectedField.name &&
                        field.id !== selectedField.id;
                      const isMissingRequired =
                        mode === 'preview' && previewMissingIds.has(field.id);

                      const scaledFont = Math.max(8, (field.fontSize || 11) * scale);
                      const cssFontFamily =
                        field.fontFamily === 'Times Roman'
                          ? 'Georgia, "Times New Roman", serif'
                          : field.fontFamily === 'Courier'
                            ? '"Courier New", monospace'
                            : 'Inter, Helvetica, Arial, sans-serif';

                      const boxStyle: React.CSSProperties = {
                        left: field.x * scale,
                        top: field.y * scale,
                        width: field.width * scale,
                        height: field.height * scale,
                        fontSize: `${scaledFont}px`,
                        fontFamily: cssFontFamily,
                        color: field.color || '#0f172a',
                        backgroundColor: field.transparentBg
                          ? 'transparent'
                          : field.bgColor || '#ffffff',
                        borderColor: isMissingRequired
                          ? '#dc2626'
                          : isSelected
                            ? '#4f46e5'
                            : field.borderColor || '#94a3b8',
                        borderWidth: isSelected
                          ? 2
                          : field.type === 'image' && field.imageDataUrl
                            ? Math.max(0, field.borderWidth || 0)
                            : Math.max(field.type === 'label' ? 0 : 1, field.borderWidth || 0),
                        borderStyle:
                          field.type === 'signature' ||
                          field.type === 'initials' ||
                          (field.type === 'image' && !field.imageDataUrl && !previewValues[field.id])
                            ? 'dashed'
                            : 'solid',
                      };

                      // Optional rendered PDF label
                      const renderFloatingLabel =
                        field.type !== 'label' &&
                        field.type !== 'submit' &&
                        field.showLabel &&
                        field.label?.trim();

                      const labelStyle: React.CSSProperties | undefined = renderFloatingLabel
                        ? field.type === 'checkbox' || field.type === 'radio'
                          ? {
                              left: (field.x + field.width + 6) * scale,
                              top: field.y * scale,
                              height: field.height * scale,
                              fontSize: `${Math.max(8, Math.min(14, field.fontSize) * scale)}px`,
                            }
                          : {
                              left: field.x * scale,
                              top: Math.max(
                                2,
                                (field.y - Math.max(10, field.fontSize + 4)) * scale
                              ),
                              fontSize: `${Math.max(8, Math.min(14, field.fontSize) * scale)}px`,
                            }
                        : undefined;

                      // --- MODE 3: INTERACTIVE PREVIEW RENDER ---
                      if (mode === 'preview') {
                        const sigVal = previewValues[field.id] as
                          | PreviewSignatureValue
                          | undefined;

                        return (
                          <React.Fragment key={field.id}>
                            {renderFloatingLabel && (
                              <div
                                className="absolute flex items-center font-semibold text-slate-800 pointer-events-none whitespace-nowrap"
                                style={labelStyle}
                              >
                                {field.label}
                                {field.required && <span className="text-red-500 ml-0.5">*</span>}
                              </div>
                            )}

                            <div
                              style={boxStyle}
                              className={`absolute rounded-[3px] flex items-center overflow-hidden ${
                                isMissingRequired ? 'ring-2 ring-red-500/70' : ''
                              }`}
                            >
                              {field.type === 'label' ? (
                                <span className="w-full truncate font-medium px-1">
                                  {field.label}
                                </span>
                              ) : field.type === 'checkbox' ? (
                                <label className="w-full h-full flex items-center justify-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={field.readOnly}
                                    checked={Boolean(previewValues[field.id])}
                                    onChange={(e) => {
                                      setPreviewValues((prev) => ({
                                        ...prev,
                                        [field.id]: e.target.checked,
                                      }));
                                      setPreviewMissingIds((prev) => {
                                        const next = new Set(prev);
                                        next.delete(field.id);
                                        return next;
                                      });
                                    }}
                                    className="w-[75%] h-[75%] accent-indigo-600 cursor-pointer"
                                  />
                                </label>
                              ) : field.type === 'radio' ? (
                                <label className="w-full h-full flex items-center justify-center cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`preview_radio_${field.name}`}
                                    disabled={field.readOnly}
                                    checked={
                                      previewValues[field.name] === (field.value || field.id)
                                    }
                                    onChange={() => {
                                      setPreviewValues((prev) => ({
                                        ...prev,
                                        [field.name]: field.value || field.id,
                                      }));
                                      setPreviewMissingIds((prev) => {
                                        const next = new Set(prev);
                                        fields
                                          .filter(
                                            (other) =>
                                              other.type === 'radio' &&
                                              other.name === field.name
                                          )
                                          .forEach((other) => next.delete(other.id));
                                        return next;
                                      });
                                    }}
                                    className="w-[75%] h-[75%] accent-indigo-600 cursor-pointer"
                                  />
                                </label>
                              ) : field.type === 'textarea' ? (
                                <textarea
                                  disabled={field.readOnly}
                                  value={String(previewValues[field.id] ?? '')}
                                  placeholder={field.placeholder || ''}
                                  onChange={(e) => {
                                    setPreviewValues((prev) => ({
                                      ...prev,
                                      [field.id]: e.target.value,
                                    }));
                                    setPreviewMissingIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(field.id);
                                      return next;
                                    });
                                  }}
                                  className="w-full h-full bg-transparent px-1.5 py-1 outline-none resize-none leading-snug"
                                  style={{
                                    fontSize: 'inherit',
                                    fontFamily: 'inherit',
                                    color: 'inherit',
                                  }}
                                />
                              ) : field.type === 'dropdown' ? (
                                <select
                                  disabled={field.readOnly}
                                  value={String(previewValues[field.id] ?? '')}
                                  onChange={(e) => {
                                    setPreviewValues((prev) => ({
                                      ...prev,
                                      [field.id]: e.target.value,
                                    }));
                                    setPreviewMissingIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(field.id);
                                      return next;
                                    });
                                  }}
                                  className="w-full h-full bg-transparent px-1.5 outline-none"
                                  style={{
                                    fontSize: 'inherit',
                                    fontFamily: 'inherit',
                                    color: 'inherit',
                                  }}
                                >
                                  <option value="">
                                    {field.placeholder || 'Select an option...'}
                                  </option>
                                  {(field.options || []).map((opt, idx) => (
                                    <option key={`${field.id}_opt_${idx}`} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : field.type === 'signature' || field.type === 'initials' ? (
                                <button
                                  type="button"
                                  disabled={field.readOnly}
                                  onClick={() => setSignatureTargetFieldId(field.id)}
                                  className="w-full h-full flex items-center justify-center p-1 hover:bg-indigo-50/70 transition-colors cursor-pointer"
                                  title="Click to draw or type visual signature"
                                >
                                  {sigVal?.dataUrl ? (
                                    <img
                                      src={sigVal.dataUrl}
                                      alt={field.label || 'Visual Signature'}
                                      className="max-w-full max-h-full object-contain"
                                    />
                                  ) : (
                                    <span className="text-indigo-600/80 font-medium italic truncate px-1">
                                      Click to {field.type === 'initials' ? 'Initial' : 'Sign'}
                                    </span>
                                  )}
                                </button>
                              ) : field.type === 'image' ? (
                                (() => {
                                  const previewImg = previewValues[field.id] as
                                    | PreviewSignatureValue
                                    | undefined;
                                  const activeImgUrl =
                                    previewImg !== undefined
                                      ? previewImg.dataUrl
                                      : field.imageDataUrl;
                                  return (
                                    <div className="relative w-full h-full flex items-center justify-center group">
                                      <button
                                        type="button"
                                        disabled={field.readOnly}
                                        onClick={() => openImageBoxPicker(field.id, 'preview')}
                                        className={`w-full h-full flex items-center justify-center overflow-hidden transition-colors ${
                                          field.readOnly
                                            ? 'cursor-default'
                                            : 'hover:bg-indigo-50/50 cursor-pointer'
                                        }`}
                                        title={
                                          field.readOnly
                                            ? field.label || 'Image'
                                            : 'Click to upload or replace image'
                                        }
                                      >
                                        {activeImgUrl ? (
                                          <img
                                            src={activeImgUrl}
                                            alt={field.label || 'Uploaded Form Image'}
                                            className={`w-full h-full ${
                                              field.imageFit === 'cover'
                                                ? 'object-cover'
                                                : 'object-contain'
                                            }`}
                                          />
                                        ) : (
                                          <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-slate-500">
                                            <ImageIcon className="w-5 h-5 shrink-0 opacity-75" />
                                            <span className="text-[11px] font-medium truncate max-w-full">
                                              {field.placeholder || field.label || 'Click to Upload Image'}
                                            </span>
                                          </div>
                                        )}
                                      </button>
                                      {activeImgUrl && !field.readOnly && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setPreviewValues((prev) => ({
                                              ...prev,
                                              [field.id]: { dataUrl: '', label: '' },
                                            }));
                                          }}
                                          className="absolute top-1 right-1 p-1 rounded bg-slate-900/75 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                                          title="Clear image"
                                          aria-label="Clear image"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })()
                              ) : field.type === 'submit' ? (
                                <button
                                  type="button"
                                  onClick={handlePreviewSubmitTest}
                                  className="w-full h-full flex items-center justify-center font-semibold hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer px-2 truncate"
                                >
                                  {field.label || 'Submit Form'}
                                </button>
                              ) : (
                                <input
                                  type={
                                    field.type === 'date'
                                      ? 'date'
                                      : field.type === 'number'
                                        ? 'number'
                                        : field.type === 'email'
                                          ? 'email'
                                          : 'text'
                                  }
                                  disabled={field.readOnly}
                                  value={String(previewValues[field.id] ?? '')}
                                  placeholder={field.placeholder || ''}
                                  onChange={(e) => {
                                    setPreviewValues((prev) => ({
                                      ...prev,
                                      [field.id]: e.target.value,
                                    }));
                                    setPreviewMissingIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(field.id);
                                      return next;
                                    });
                                  }}
                                  className="w-full h-full bg-transparent px-1.5 outline-none"
                                  style={{
                                    fontSize: 'inherit',
                                    fontFamily: 'inherit',
                                    color: 'inherit',
                                  }}
                                />
                              )}
                            </div>
                          </React.Fragment>
                        );
                      }

                      // --- MODE 1 & 2: DESIGNER FIELD OVERLAY ---
                      return (
                        <React.Fragment key={field.id}>
                          {renderFloatingLabel && (
                            <div
                              className="absolute flex items-center font-semibold text-slate-800 pointer-events-none whitespace-nowrap"
                              style={labelStyle}
                            >
                              {field.label}
                              {field.required && <span className="text-red-500 ml-0.5">*</span>}
                            </div>
                          )}

                          <div
                            onPointerDown={(e) => startFieldPointer(e, field, page.id, false)}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(field.id);
                              setActivePageId(page.id);
                            }}
                            style={boxStyle}
                            className={`absolute rounded-[3px] flex items-center cursor-move group transition-shadow ${
                              isSelected
                                ? 'z-20 shadow-sm ring-2 ring-indigo-500/40'
                                : isRadioSibling
                                  ? 'z-10 ring-1 ring-indigo-400 border-dashed'
                                  : 'z-10 hover:ring-1 hover:ring-indigo-400/70'
                            }`}
                          >
                            {/* Selected quick micro-actions above field */}
                            {isSelected && (
                              <div
                                className="absolute -top-7 left-0 flex items-center gap-0.5 bg-slate-900 text-white rounded-md px-1 py-0.5 shadow-sm z-30 text-[10px]"
                                onPointerDown={(e) => e.stopPropagation()}
                              >
                                <span className="px-1.5 font-mono truncate max-w-[110px]">
                                  {field.name}
                                </span>
                                {field.type === 'image' && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openImageBoxPicker(field.id, 'designer');
                                    }}
                                    className="p-1 hover:bg-indigo-600 rounded"
                                    title="Upload Image"
                                  >
                                    <Upload className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    duplicateFieldById(field.id);
                                  }}
                                  className="p-1 hover:bg-slate-700 rounded"
                                  title="Duplicate (Ctrl+D)"
                                >
                                  <CopyPlus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCopiedField(JSON.parse(JSON.stringify(field)));
                                    pushToast('info', `Copied "${field.name}".`);
                                  }}
                                  className="p-1 hover:bg-slate-700 rounded"
                                  title="Copy (Ctrl+C)"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteFieldById(field.id);
                                  }}
                                  className="p-1 hover:bg-red-600 rounded"
                                  title="Delete (Del)"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {/* Field Inner Visual */}
                            {field.type === 'label' ? (
                              <span className="w-full truncate px-1 font-medium pointer-events-none">
                                {field.label || 'Static Label'}
                              </span>
                            ) : field.type === 'checkbox' ? (
                              <div className="w-full h-full flex items-center justify-center pointer-events-none">
                                <div className="w-[65%] h-[65%] border border-slate-500 rounded-[2px] flex items-center justify-center text-[10px] font-bold">
                                  {field.defaultChecked ? '✓' : ''}
                                </div>
                              </div>
                            ) : field.type === 'radio' ? (
                              <div className="w-full h-full flex items-center justify-center pointer-events-none">
                                <div className="w-[70%] h-[70%] border border-slate-500 rounded-full flex items-center justify-center">
                                  {field.defaultChecked && (
                                    <div className="w-[55%] h-[55%] rounded-full bg-indigo-600" />
                                  )}
                                </div>
                              </div>
                            ) : field.type === 'submit' ? (
                              <div className="w-full h-full flex items-center justify-center font-semibold px-2 truncate pointer-events-none">
                                {field.label || 'Submit Form'}
                              </div>
                            ) : field.type === 'signature' || field.type === 'initials' ? (
                              <div className="w-full h-full flex items-center justify-center gap-1.5 px-2 text-indigo-700/80 pointer-events-none truncate">
                                <PenTool className="w-3 h-3 shrink-0" />
                                <span className="truncate italic font-medium">
                                  {field.label ||
                                    (field.type === 'initials' ? 'Initials' : 'Visual Signature')}
                                </span>
                              </div>
                            ) : field.type === 'image' ? (
                              field.imageDataUrl ? (
                                <img
                                  src={field.imageDataUrl}
                                  alt={field.label || 'Form Image'}
                                  draggable={false}
                                  className={`w-full h-full pointer-events-none select-none ${
                                    field.imageFit === 'cover' ? 'object-cover' : 'object-contain'
                                  }`}
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-2 text-slate-500 pointer-events-none overflow-hidden text-center">
                                  <ImageIcon className="w-5 h-5 shrink-0 opacity-75" />
                                  <span className="text-[10px] font-medium truncate max-w-full">
                                    {field.label || 'Image Box'}
                                  </span>
                                </div>
                              )
                            ) : (
                              <div className="w-full h-full flex items-center justify-between px-2 pointer-events-none overflow-hidden gap-1">
                                <span className="truncate opacity-65">
                                  {field.defaultValue ||
                                    field.placeholder ||
                                    field.label ||
                                    field.name}
                                </span>
                                <span className="text-[9px] font-mono opacity-45 shrink-0">
                                  {field.required ? '*' : ''}
                                </span>
                              </div>
                            )}

                            {/* Corner Resize Handle */}
                            {isSelected && (
                              <div
                                onPointerDown={(e) => startFieldPointer(e, field, page.id, true)}
                                className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-indigo-600 border-2 border-white rounded-xs cursor-se-resize z-30 shadow-xs"
                                title="Drag to resize"
                              />
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {mode !== 'preview' && (
              <button
                type="button"
                onClick={() => addBlankPage()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Blank Page
              </button>
            )}
          </div>
        </section>

        {/* RIGHT SIDEBAR: PROPERTIES PANEL */}
        <aside
          data-tour="forms-properties"
          className={`${
            mobileTab === 'properties' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-80 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex-col shrink-0`}
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5" />
              {selectedField ? 'Field Properties' : 'Form Settings'}
            </h2>
            {selectedField && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => duplicateFieldById(selectedField.id)}
                  className="p-1.5 rounded text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Duplicate (Ctrl+D)"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCopiedField(JSON.parse(JSON.stringify(selectedField)));
                    pushToast('info', `Copied "${selectedField.name}".`);
                  }}
                  className="p-1.5 rounded text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Copy (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {copiedField && (
                  <button
                    type="button"
                    onClick={pasteCopiedField}
                    className="p-1.5 rounded text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Paste (Ctrl+V)"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {!selectedField ? (
              /* DOCUMENT SETTINGS & FIELD DIRECTORY */
              <div className="space-y-5">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
                  <MousePointer className="w-7 h-7 mx-auto mb-1.5 text-slate-400" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    No Field Selected
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Click any field on the page to edit its name, styling, validation, or layout.
                  </p>
                </div>

                {copiedField && (
                  <button
                    type="button"
                    onClick={pasteCopiedField}
                    className="w-full py-2 px-3 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Paste &ldquo;{copiedField.name}&rdquo;
                  </button>
                )}

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Blank Page Size
                  </label>
                  <select
                    value={pagePreset}
                    onChange={(e) => applyPresetToBlankPages(e.target.value as PagePresetKey)}
                    data-no-translate="true"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {Object.values(PAGE_PRESETS).map((preset) => (
                      <option key={preset.key} value={preset.key}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Workspace Grid & Alignment */}
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Grid className="w-3.5 h-3.5" />
                    Grid &amp; Alignment
                  </div>

                  <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <span>Show Alignment Grid</span>
                    <input
                      type="checkbox"
                      checked={showGrid}
                      onChange={(e) => setShowGrid(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <span>Snap Fields to Grid</span>
                    <input
                      type="checkbox"
                      checked={snapToGrid}
                      onChange={(e) => setSnapToGrid(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-xs text-slate-600 dark:text-slate-300">Grid Spacing</span>
                    <select
                      value={gridSize}
                      onChange={(e) => setGridSize(Number(e.target.value))}
                      data-no-translate="true"
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100"
                    >
                      {GRID_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size} pt
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Fields Directory */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      Form Fields ({fields.length})
                    </span>
                    {fields.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRequestClearAllFields}
                        className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {fields.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No fields added yet.</p>
                  ) : (
                    <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                      {fields.map((f) => {
                        const pageNum = pages.findIndex((p) => p.id === f.pageId) + 1;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(f.id);
                              scrollToPage(f.pageId);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 text-left text-xs transition-colors"
                          >
                            <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                              {f.name}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 ml-2 font-mono tabular-nums">
                              P{pageNum} · {f.type}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Keyboard Shortcuts */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="font-semibold text-slate-600 dark:text-slate-300">
                    Keyboard Shortcuts
                  </div>
                  <div className="flex justify-between">
                    <span>Undo / Redo</span>
                    <span className="font-mono">Ctrl+Z / Ctrl+Y</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Duplicate / Copy / Paste</span>
                    <span className="font-mono">Ctrl+D / C / V</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Nudge Position</span>
                    <span className="font-mono">Arrows ({snapToGrid ? `${gridSize}pt` : '1pt'})</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Grid / Snap Toggle</span>
                    <span className="font-mono">G / Shift+G</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delete Selected</span>
                    <span className="font-mono">Del / Backspace</span>
                  </div>
                </div>
              </div>
            ) : (
              /* SELECTED FIELD INSPECTOR */
              <div className="space-y-4">
                {duplicateNameWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{duplicateNameWarning}</span>
                  </div>
                )}

                {/* Visual Signature vs Cryptographic Distinction */}
                {(selectedField.type === 'signature' || selectedField.type === 'initials') && (
                  <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 text-[11px] flex items-start gap-2 leading-relaxed">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                    <span>
                      <strong>Visual Signature Area:</strong> Collects handwritten/typed visual marks. This is distinct from a cryptographically certified PKI digital signature.
                    </span>
                  </div>
                )}

                {/* Field Name */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {selectedField.type === 'radio' ? 'Radio Group Name' : 'PDF Field Name'}
                  </label>
                  <input
                    type="text"
                    value={selectedField.name}
                    onChange={(e) =>
                      updateFieldLive(selectedField.id, {
                        name: e.target.value.replace(/\s+/g, '_'),
                      })
                    }
                    onBlur={() => {
                      updateFieldLive(selectedField.id, {
                        name: sanitizeFieldName(selectedField.name),
                      });
                      commitHistory(pages, fields);
                    }}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Label & Optional Render Checkbox */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {selectedField.type === 'submit'
                        ? 'Button Text'
                        : selectedField.type === 'label'
                          ? 'Text Content'
                          : 'Label'}
                    </label>
                    {selectedField.type !== 'label' && selectedField.type !== 'submit' && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedField.showLabel}
                          onChange={(e) => {
                            const updated = fields.map((f) =>
                              f.id === selectedField.id
                                ? { ...f, showLabel: e.target.checked }
                                : f
                            );
                            setFields(updated);
                            commitHistory(pages, updated);
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Print label on PDF</span>
                      </label>
                    )}
                  </div>
                  <input
                    type="text"
                    value={selectedField.label}
                    onChange={(e) =>
                      updateFieldLive(selectedField.id, { label: e.target.value })
                    }
                    onBlur={() => commitHistory(pages, fields)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Placeholder (for input-like fields & empty image box) */}
                {(selectedField.type === 'text' ||
                  selectedField.type === 'textarea' ||
                  selectedField.type === 'date' ||
                  selectedField.type === 'number' ||
                  selectedField.type === 'email' ||
                  selectedField.type === 'dropdown' ||
                  selectedField.type === 'image') && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Placeholder (Preview Hint)
                    </label>
                    <input
                      type="text"
                      value={selectedField.placeholder || ''}
                      onChange={(e) =>
                        updateFieldLive(selectedField.id, { placeholder: e.target.value })
                      }
                      onBlur={() => commitHistory(pages, fields)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                {/* Image Box Source & Fit */}
                {selectedField.type === 'image' && (
                  <div className="space-y-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Image Box
                      </span>
                      {selectedField.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = fields.map((f) =>
                              f.id === selectedField.id
                                ? { ...f, imageDataUrl: undefined, imageFileName: undefined }
                                : f
                            );
                            setFields(updated);
                            commitHistory(pages, updated);
                          }}
                          className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {selectedField.imageDataUrl ? (
                      <div className="flex items-center gap-2.5 p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                        <img
                          src={selectedField.imageDataUrl}
                          alt={selectedField.imageFileName || 'Selected image'}
                          className="w-11 h-11 rounded object-contain bg-slate-100 dark:bg-slate-800 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                            {selectedField.imageFileName || 'Attached Image'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Embedded in exported PDF
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Attach an image now or leave empty for users to upload in Preview mode.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => openImageBoxPicker(selectedField.id, 'designer')}
                      className="w-full py-1.5 px-3 rounded-md bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {selectedField.imageDataUrl ? 'Replace Image' : 'Upload Image'}
                    </button>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Image Fit
                      </span>
                      <select
                        value={selectedField.imageFit || 'contain'}
                        onChange={(e) => {
                          const fit = e.target.value as 'contain' | 'cover';
                          const updated = fields.map((f) =>
                            f.id === selectedField.id ? { ...f, imageFit: fit } : f
                          );
                          setFields(updated);
                          commitHistory(pages, updated);
                        }}
                        data-no-translate="true"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="contain">Contain (Fit inside box)</option>
                        <option value="cover">Cover (Fill entire box)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Default Value */}
                {(selectedField.type === 'text' ||
                  selectedField.type === 'textarea' ||
                  selectedField.type === 'date' ||
                  selectedField.type === 'number' ||
                  selectedField.type === 'email') && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Default Value
                    </label>
                    <input
                      type="text"
                      value={selectedField.defaultValue || ''}
                      onChange={(e) =>
                        updateFieldLive(selectedField.id, { defaultValue: e.target.value })
                      }
                      onBlur={() => commitHistory(pages, fields)}
                      placeholder="Pre-filled PDF value"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                {/* Checkbox Default State */}
                {selectedField.type === 'checkbox' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedField.defaultChecked)}
                      onChange={(e) => {
                        const updated = fields.map((f) =>
                          f.id === selectedField.id
                            ? { ...f, defaultChecked: e.target.checked }
                            : f
                        );
                        setFields(updated);
                        commitHistory(pages, updated);
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Checked by default</span>
                  </label>
                )}

                {/* Radio Group Options */}
                {selectedField.type === 'radio' && (
                  <div className="space-y-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Radio Option Value
                      </label>
                      <input
                        type="text"
                        value={selectedField.value || ''}
                        onChange={(e) =>
                          updateFieldLive(selectedField.id, { value: e.target.value })
                        }
                        onBlur={() => commitHistory(pages, fields)}
                        className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedField.defaultChecked)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const updated = fields.map((f) => {
                            if (f.id === selectedField.id) {
                              return { ...f, defaultChecked: checked };
                            }
                            if (checked && f.type === 'radio' && f.name === selectedField.name) {
                              return { ...f, defaultChecked: false };
                            }
                            return f;
                          });
                          setFields(updated);
                          commitHistory(pages, updated);
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Selected by default in group</span>
                    </label>
                    <button
                      type="button"
                      onClick={addRadioOptionToGroup}
                      className="w-full py-1.5 px-3 rounded-md bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Option to Group
                    </button>
                  </div>
                )}

                {/* Dropdown Options & Default */}
                {selectedField.type === 'dropdown' && (
                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Dropdown Options (One per line)
                      </label>
                      <textarea
                        value={(selectedField.options || []).join('\n')}
                        onChange={(e) =>
                          updateFieldLive(selectedField.id, {
                            options: e.target.value.split('\n'),
                          })
                        }
                        onBlur={() => commitHistory(pages, fields)}
                        rows={4}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Default Selected Option
                      </label>
                      <select
                        value={selectedField.defaultValue || ''}
                        onChange={(e) => {
                          const updated = fields.map((f) =>
                            f.id === selectedField.id
                              ? { ...f, defaultValue: e.target.value }
                              : f
                          );
                          setFields(updated);
                          commitHistory(pages, updated);
                        }}
                        data-no-translate="true"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="">None (Unselected)</option>
                        {(selectedField.options || [])
                          .map((o) => o.trim())
                          .filter(Boolean)
                          .map((opt, idx) => (
                            <option key={idx} value={opt}>
                              {opt}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Validation & State Toggles */}
                {selectedField.type !== 'label' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-5">
                    {selectedField.type !== 'submit' && (
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedField.required)}
                          onChange={(e) => {
                            const updated = fields.map((f) =>
                              f.id === selectedField.id
                                ? { ...f, required: e.target.checked }
                                : f
                            );
                            setFields(updated);
                            commitHistory(pages, updated);
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>Required</span>
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedField.readOnly)}
                        onChange={(e) => {
                          const updated = fields.map((f) =>
                            f.id === selectedField.id
                              ? { ...f, readOnly: e.target.checked }
                              : f
                          );
                          setFields(updated);
                          commitHistory(pages, updated);
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Read-only</span>
                    </label>
                  </div>
                )}

                {/* Typography & Colors */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Appearance
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Font Family
                      </span>
                      <select
                        value={selectedField.fontFamily}
                        onChange={(e) => {
                          const updated = fields.map((f) =>
                            f.id === selectedField.id
                              ? { ...f, fontFamily: e.target.value as any }
                              : f
                          );
                          setFields(updated);
                          commitHistory(pages, updated);
                        }}
                        data-no-translate="true"
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        {FONT_FAMILIES.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Font Size (pt)
                      </span>
                      <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 overflow-hidden h-[30px]">
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.max(6, selectedField.fontSize - 1);
                            const updated = fields.map((f) =>
                              f.id === selectedField.id ? { ...f, fontSize: next } : f
                            );
                            setFields(updated);
                            commitHistory(pages, updated);
                          }}
                          className="px-2 h-full hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={6}
                          max={48}
                          value={selectedField.fontSize}
                          onChange={(e) =>
                            updateFieldLive(selectedField.id, {
                              fontSize: Math.max(6, Math.min(48, Number(e.target.value) || 11)),
                            })
                          }
                          onBlur={() => commitHistory(pages, fields)}
                          className="w-full text-center text-xs font-mono tabular-nums bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.min(48, selectedField.fontSize + 1);
                            const updated = fields.map((f) =>
                              f.id === selectedField.id ? { ...f, fontSize: next } : f
                            );
                            setFields(updated);
                            commitHistory(pages, updated);
                          }}
                          className="px-2 h-full hover:bg-slate-50 dark:hover:bg-slate-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Colors & Border */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Text Color
                      </span>
                      <label className="flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer">
                        <input
                          type="color"
                          value={selectedField.color}
                          onChange={(e) =>
                            updateFieldLive(selectedField.id, { color: e.target.value })
                          }
                          onBlur={() => commitHistory(pages, fields)}
                          className="w-5 h-5"
                        />
                        <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300">
                          {selectedField.color}
                        </span>
                      </label>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Background
                        </span>
                        <label className="inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedField.transparentBg}
                            onChange={(e) => {
                              const updated = fields.map((f) =>
                                f.id === selectedField.id
                                  ? { ...f, transparentBg: e.target.checked }
                                  : f
                              );
                              setFields(updated);
                              commitHistory(pages, updated);
                            }}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span>None</span>
                        </label>
                      </div>
                      <label
                        className={`flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 ${
                          selectedField.transparentBg
                            ? 'opacity-40 pointer-events-none'
                            : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="color"
                          value={selectedField.bgColor}
                          onChange={(e) =>
                            updateFieldLive(selectedField.id, {
                              bgColor: e.target.value,
                              transparentBg: false,
                            })
                          }
                          onBlur={() => commitHistory(pages, fields)}
                          className="w-5 h-5"
                        />
                        <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300">
                          {selectedField.transparentBg ? 'Transp.' : selectedField.bgColor}
                        </span>
                      </label>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Border Color
                      </span>
                      <label className="flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer">
                        <input
                          type="color"
                          value={selectedField.borderColor}
                          onChange={(e) =>
                            updateFieldLive(selectedField.id, { borderColor: e.target.value })
                          }
                          onBlur={() => commitHistory(pages, fields)}
                          className="w-5 h-5"
                        />
                        <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300">
                          {selectedField.borderColor}
                        </span>
                      </label>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Border Width (pt)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        step={0.5}
                        value={selectedField.borderWidth}
                        onChange={(e) =>
                          updateFieldLive(selectedField.id, {
                            borderWidth: Math.max(0, Math.min(6, Number(e.target.value) || 0)),
                          })
                        }
                        onBlur={() => commitHistory(pages, fields)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Coordinates & Dimensions */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Position &amp; Size (pt)
                    </div>
                    <button
                      type="button"
                      onClick={() => snapFieldToGridById(selectedField.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium transition-colors"
                      title={`Snap position and size to ${gridSize} pt grid`}
                    >
                      <Magnet className="w-3 h-3" />
                      Align to Grid
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: 'x', label: 'X' },
                      { key: 'y', label: 'Y' },
                      { key: 'width', label: 'Width' },
                      { key: 'height', label: 'Height' },
                    ].map((dim) => (
                      <div key={dim.key} className="space-y-0.5">
                        <span className="text-[10px] text-slate-400">{dim.label}</span>
                        <input
                          type="number"
                          value={Math.round((selectedField as any)[dim.key])}
                          onChange={(e) => {
                            const val = Math.max(
                              dim.key === 'width' || dim.key === 'height' ? 12 : 0,
                              Number(e.target.value) || 0
                            );
                            updateFieldLive(selectedField.id, { [dim.key]: val });
                          }}
                          onBlur={() => commitHistory(pages, fields)}
                          className="w-full px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Delete Selected */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => deleteFieldById(selectedField.id)}
                    className="w-full py-2 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Field
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* TOAST NOTIFICATIONS */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[140] flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border shadow-md text-xs font-medium ${
                toast.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
                  : toast.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              ) : toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
              )}
              <span className="flex-1 leading-relaxed">{toast.text}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="opacity-60 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* IN-APP CONFIRMATION MODAL */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center bg-slate-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmDialog(null);
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmDialog.title}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmDialog.description}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VISUAL SIGNATURE / INITIALS CREATOR MODAL */}
      <SignatureModal
        isOpen={Boolean(signatureTargetField)}
        onClose={() => setSignatureTargetFieldId(null)}
        onSave={(result) => {
          if (!signatureTargetField) return;
          setPreviewValues((prev) => ({
            ...prev,
            [signatureTargetField.id]: {
              dataUrl: result.dataUrl,
              label: result.label,
            },
          }));
          setPreviewMissingIds((prev) => {
            const next = new Set(prev);
            next.delete(signatureTargetField.id);
            return next;
          });
          setSignatureTargetFieldId(null);
        }}
      />
    </div>
  );
};

export default CreateForms;