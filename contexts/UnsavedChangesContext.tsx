import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

export const DIRTY_EVENT = 'toolazon:document-dirty';
export const DOWNLOADED_EVENT = 'toolazon:document-downloaded';
export const CLEARED_EVENT = 'toolazon:document-cleared';

export function emitDocumentDirty(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DIRTY_EVENT));
  }
}

export function emitDocumentDownloaded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DOWNLOADED_EVENT));
  }
}

export function emitDocumentCleared(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CLEARED_EVENT));
  }
}

interface UnsavedChangesContextValue {
  hasUnsavedChanges: boolean;
  markDirty: () => void;
  markDownloaded: () => void;
  clearDirty: () => void;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextValue>({
  hasUnsavedChanges: false,
  markDirty: () => {},
  markDownloaded: () => {},
  clearDirty: () => {},
});

export const UnsavedChangesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const hasUnsavedChangesRef = useRef(false);

  const updateState = useCallback((next: boolean) => {
    if (hasUnsavedChangesRef.current === next) return;
    hasUnsavedChangesRef.current = next;
    setHasUnsavedChanges(next);
  }, []);

  const markDirty = useCallback(() => {
    updateState(true);
  }, [updateState]);

  const markDownloaded = useCallback(() => {
    updateState(false);
  }, [updateState]);

  const clearDirty = useCallback(() => {
    updateState(false);
  }, [updateState]);

  // Listen for imperative dirty/downloaded/cleared events from helpers or tools
  useEffect(() => {
    const onDirty = () => updateState(true);
    const onDownloaded = () => updateState(false);
    const onCleared = () => updateState(false);

    window.addEventListener(DIRTY_EVENT, onDirty);
    window.addEventListener(DOWNLOADED_EVENT, onDownloaded);
    window.addEventListener(CLEARED_EVENT, onCleared);

    return () => {
      window.removeEventListener(DIRTY_EVENT, onDirty);
      window.removeEventListener(DOWNLOADED_EVENT, onDownloaded);
      window.removeEventListener(CLEARED_EVENT, onCleared);
    };
  }, [updateState]);

  // Automatically treat any real <a download> click in the document as downloaded
  useEffect(() => {
    const handleCaptureClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const anchor = target?.closest?.('a[download]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!href || href === '#' || href.startsWith('javascript:')) return;
      updateState(false);
    };

    document.addEventListener('click', handleCaptureClick, true);
    return () => {
      document.removeEventListener('click', handleCaptureClick, true);
    };
  }, [updateState]);

  // Warn user when trying to close/refresh browser tab or window with undownloaded changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChangesRef.current) return;
      e.preventDefault();
      e.returnValue =
        'Your current document has been changed and has not been downloaded yet.';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  return (
    <UnsavedChangesContext.Provider
      value={{
        hasUnsavedChanges,
        markDirty,
        markDownloaded,
        clearDirty,
      }}
    >
      {children}
    </UnsavedChangesContext.Provider>
  );
};

export const useUnsavedChanges = () => useContext(UnsavedChangesContext);
