import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileKey2,
  FileUp,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import { ensureCdnLibsForView } from '../../utils/cdnLibs';
import {
  generateSelfSignedCertificate,
  importPemCertificateAndKey,
  PdfSignatureVerificationResult,
  signPdfWithCertificate,
  SigningCredential,
  verifyPdfSignatures,
} from '../../utils/pdfCertificateSigner';

type WorkspaceMode = 'sign' | 'verify';
type CertMode = 'generate' | 'import';

const SignCertificatePdf: React.FC = () => {
  const [mode, setMode] = useState<WorkspaceMode>('sign');
  const [certMode, setCertMode] = useState<CertMode>('generate');

  // PDF state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Certificate generation state (in-memory only, never persisted)
  const [commonName, setCommonName] = useState<string>('');
  const [organization, setOrganization] = useState<string>('');
  const [organizationalUnit, setOrganizationalUnit] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [country, setCountry] = useState<string>('US');
  const [validDays, setValidDays] = useState<number>(365);

  // PEM import state
  const [importCertPem, setImportCertPem] = useState<string>('');
  const [importKeyPem, setImportKeyPem] = useState<string>('');

  // Loaded credential & signing options
  const [credential, setCredential] = useState<SigningCredential | null>(null);
  const [certLoading, setCertLoading] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('I approve this document');
  const [location, setLocation] = useState<string>('');
  const [contactInfo, setContactInfo] = useState<string>('');
  const [visibleStamp, setVisibleStamp] = useState<boolean>(true);
  const [stampPageIndex, setStampPageIndex] = useState<number>(0);
  const [stampCorner, setStampCorner] = useState<'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'>('bottom-right');

  // Signed PDF & verification output
  const [signing, setSigning] = useState<boolean>(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [signedFilename, setSignedFilename] = useState<string>('signed_document.pdf');
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyResults, setVerifyResults] = useState<PdfSignatureVerificationResult[] | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const certFileInputRef = useRef<HTMLInputElement>(null);
  const keyFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (signedUrl) URL.revokeObjectURL(signedUrl);
    };
  }, [signedUrl]);

  const loadPdfFile = async (selected: File) => {
    if (!selected) return;
    setError(null);
    if (signedUrl) {
      URL.revokeObjectURL(signedUrl);
      setSignedUrl(null);
    }
    setVerifyResults(null);

    try {
      await ensureCdnLibsForView('certificate-sign');
      const buf = new Uint8Array(await selected.arrayBuffer());
      const doc = await PDFDocument.load(buf, { ignoreEncryption: false });
      const total = doc.getPageCount();
      if (total < 1) {
        throw new Error('This PDF contains zero pages.');
      }

      setPdfFile(selected);
      setPdfBytes(buf);
      setPageCount(total);
      setStampPageIndex(0);
      setSignedFilename(`signed_${selected.name}`);

      if (mode === 'verify') {
        await runVerification(buf);
      } else {
        const existingSigs = await verifyPdfSignatures(buf);
        if (existingSigs.length > 0) {
          setVerifyResults(existingSigs);
        }
      }
    } catch (err: any) {
      setError(
        err?.message?.toLowerCase().includes('encrypt')
          ? 'This PDF is password-encrypted. Please unlock it first before signing.'
          : err?.message || 'Unable to read this PDF file.'
      );
    }
  };

  const runVerification = async (bytesToVerify: Uint8Array) => {
    setVerifying(true);
    setError(null);
    try {
      const results = await verifyPdfSignatures(bytesToVerify);
      setVerifyResults(results);
    } catch (err: any) {
      setError(err?.message || 'Signature verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleGenerateCertificate = async () => {
    if (!commonName.trim()) {
      setError('Enter your Full Name or Organization Name (Common Name) first.');
      return;
    }
    setCertLoading(true);
    setError(null);
    try {
      const cred = await generateSelfSignedCertificate({
        commonName: commonName.trim(),
        organization: organization.trim() || undefined,
        organizationalUnit: organizationalUnit.trim() || undefined,
        email: email.trim() || undefined,
        country: country.trim() || undefined,
        validDays,
      });
      setCredential(cred);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate X.509 certificate.');
    } finally {
      setCertLoading(false);
    }
  };

  const handleImportCertificate = async () => {
    if (!importCertPem.trim() || !importKeyPem.trim()) {
      setError('Provide both an X.509 certificate PEM and its matching private key PEM.');
      return;
    }
    setCertLoading(true);
    setError(null);
    try {
      const cred = await importPemCertificateAndKey(importCertPem, importKeyPem);
      setCredential(cred);
    } catch (err: any) {
      setError(err?.message || 'Failed to import certificate and private key.');
    } finally {
      setCertLoading(false);
    }
  };

  const handleSignDocument = async () => {
    if (!pdfBytes || !credential) return;
    setSigning(true);
    setError(null);
    try {
      await ensureCdnLibsForView('certificate-sign');
      const outputBytes = await signPdfWithCertificate(pdfBytes, credential, {
        signerName: credential.info.subjectCommonName,
        reason: reason.trim() || undefined,
        location: location.trim() || undefined,
        contactInfo: contactInfo.trim() || undefined,
        visibleStamp,
        pageIndex: stampPageIndex,
        corner: stampCorner,
      });

      const blob = new Blob([outputBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      if (signedUrl) URL.revokeObjectURL(signedUrl);
      setSignedUrl(url);
      emitDocumentDirty();

      const verified = await verifyPdfSignatures(outputBytes);
      setVerifyResults(verified);
    } catch (err: any) {
      setError(err?.message || 'Cryptographic PDF signing failed.');
    } finally {
      setSigning(false);
    }
  };

  const downloadTextFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/x-pem-file;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetAll = () => {
    if (signedUrl) URL.revokeObjectURL(signedUrl);
    setPdfFile(null);
    setPdfBytes(null);
    setSignedUrl(null);
    setVerifyResults(null);
    setError(null);
    emitDocumentCleared();
  };

  return (
    <div className="min-h-[82vh] bg-transparent py-10 px-4 sm:px-6 font-sans transition-colors">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-2">
            Sign PDF with Digital Certificate
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
            Apply real PKCS#7 / CMS cryptographic signatures using X.509 RSA-2048 certificates and verify existing PDF signatures for tampering locally in your browser.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex justify-center" data-tour="cert-sign-modes">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => {
                setMode('sign');
                setError(null);
              }}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
                mode === 'sign'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileKey2 className="w-4 h-4" />
              <span>Sign PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('verify');
                setError(null);
                if (pdfBytes) runVerification(pdfBytes);
              }}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors ${
                mode === 'verify'
                  ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Verify Signatures</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* PDF Upload Dropzone */}
        {!pdfFile ? (
          <div
            data-tour="cert-sign-upload"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) loadPdfFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`max-w-xl mx-auto border-2 border-dashed rounded-2xl p-10 bg-white dark:bg-slate-900 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30'
                : 'border-slate-300 dark:border-slate-700 hover:border-emerald-500'
            }`}
          >
            <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileUp className="w-7 h-7" />
            </div>
            <p className="text-base font-bold text-slate-900 dark:text-white mb-1">
              {mode === 'sign' ? 'Select a PDF to Cryptographically Sign' : 'Select a Signed PDF to Verify'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Drop your PDF here or click to browse. Files stay strictly on your device.
            </p>
            <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors">
              <Upload className="w-4 h-4" /> Choose PDF File
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) loadPdfFile(f);
              }}
              className="hidden"
            />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Active PDF Header Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {pdfFile.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {(pdfFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Change File
              </button>
            </div>

            {mode === 'sign' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Digital Certificate Manager */}
                <div
                  className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  data-tour="cert-sign-vault"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-emerald-600" />
                      <span>Signing Certificate (In-Memory Only)</span>
                    </h2>
                    {credential && (
                      <button
                        type="button"
                        onClick={() => setCredential(null)}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear Key
                      </button>
                    )}
                  </div>

                  {!credential ? (
                    <>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setCertMode('generate')}
                          className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                            certMode === 'generate'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Generate New X.509
                        </button>
                        <button
                          type="button"
                          onClick={() => setCertMode('import')}
                          className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                            certMode === 'import'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Import .CRT &amp; .KEY
                        </button>
                      </div>

                      {certMode === 'generate' ? (
                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              Common Name (Signer / Legal Name) *
                            </label>
                            <input
                              type="text"
                              value={commonName}
                              onChange={(e) => setCommonName(e.target.value)}
                              placeholder="e.g. Jane Doe or Acme Corp"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Organization
                              </label>
                              <input
                                type="text"
                                value={organization}
                                onChange={(e) => setOrganization(e.target.value)}
                                placeholder="Company LLC"
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Department (OU)
                              </label>
                              <input
                                type="text"
                                value={organizationalUnit}
                                onChange={(e) => setOrganizationalUnit(e.target.value)}
                                placeholder="Legal / Finance"
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            <div className="col-span-2">
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Email
                              </label>
                              <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="signer@example.com"
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                Validity (Days)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                value={validDays}
                                onChange={(e) => setValidDays(Number(e.target.value) || 365)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white tabular-nums outline-none"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={certLoading || !commonName.trim()}
                            onClick={handleGenerateCertificate}
                            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                          >
                            {certLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                            <span>Generate RSA-2048 X.509 Certificate</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Public Certificate (.crt / .pem)
                              </label>
                              <button
                                type="button"
                                onClick={() => certFileInputRef.current?.click()}
                                className="text-xs font-semibold text-emerald-600 hover:underline"
                              >
                                Load file
                              </button>
                              <input
                                ref={certFileInputRef}
                                type="file"
                                accept=".crt,.cer,.pem"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) setImportCertPem(await f.text());
                                }}
                              />
                            </div>
                            <textarea
                              rows={3}
                              value={importCertPem}
                              onChange={(e) => setImportCertPem(e.target.value)}
                              placeholder="-----BEGIN CERTIFICATE-----"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 outline-none"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                Private Key (.key / .pem, PKCS#8 or RSA)
                              </label>
                              <button
                                type="button"
                                onClick={() => keyFileInputRef.current?.click()}
                                className="text-xs font-semibold text-emerald-600 hover:underline"
                              >
                                Load file
                              </button>
                              <input
                                ref={keyFileInputRef}
                                type="file"
                                accept=".key,.pem"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (f) setImportKeyPem(await f.text());
                                }}
                              />
                            </div>
                            <textarea
                              rows={3}
                              value={importKeyPem}
                              onChange={(e) => setImportKeyPem(e.target.value)}
                              placeholder="-----BEGIN PRIVATE KEY-----"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={certLoading}
                            onClick={handleImportCertificate}
                            className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                          >
                            {certLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileKey2 className="w-4 h-4" />}
                            <span>Verify Keypair &amp; Load Certificate</span>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Certificate Active: {credential.info.subjectCommonName}</span>
                      </div>
                      <dl className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <div><span className="font-semibold">Subject:</span> {credential.info.subject}</div>
                        <div><span className="font-semibold">Issuer:</span> {credential.info.issuer}</div>
                        <div className="font-mono text-[11px] break-all">
                          <span className="font-sans font-semibold">Serial:</span> {credential.info.serialHex}
                        </div>
                        <div className="font-mono text-[11px] break-all">
                          <span className="font-sans font-semibold">SHA-256:</span> {credential.info.fingerprintSha256}
                        </div>
                        <div className="tabular-nums">
                          <span className="font-semibold">Validity:</span> {credential.info.validFrom.slice(0, 10)} to {credential.info.validTo.slice(0, 10)} ({credential.info.keyAlgorithm})
                        </div>
                      </dl>
                      <div className="pt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => downloadTextFile(credential.certificatePem, 'toolazon-signer.crt')}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> Public Cert (.crt)
                        </button>
                        {credential.privateKeyPem && (
                          <button
                            type="button"
                            onClick={() => downloadTextFile(credential.privateKeyPem!, 'toolazon-private.key')}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" /> Backup Key (.key)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Signing Metadata & Export */}
                <div
                  className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
                  data-tour="cert-sign-export"
                >
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Signature Attributes &amp; Placement</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Signing Reason
                      </label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Approved / Reviewed"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="New York, US"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={visibleStamp}
                      onChange={(e) => setVisibleStamp(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Embed Visible Digital Signature Certificate Stamp on PDF Page</span>
                  </label>

                  {visibleStamp && (
                    <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Target Page
                        </label>
                        <select
                          value={stampPageIndex}
                          onChange={(e) => setStampPageIndex(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white tabular-nums"
                        >
                          {Array.from({ length: pageCount }).map((_, idx) => (
                            <option key={idx} value={idx}>
                              Page {idx + 1} of {pageCount}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Stamp Corner
                        </label>
                        <select
                          value={stampCorner}
                          onChange={(e) => setStampCorner(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="bottom-right">Bottom Right</option>
                          <option value="bottom-left">Bottom Left</option>
                          <option value="top-right">Top Right</option>
                          <option value="top-left">Top Left</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!credential || signing}
                    onClick={handleSignDocument}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    {signing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>{signing ? 'Signing PDF Cryptographically...' : 'Sign PDF with Digital Certificate'}</span>
                  </button>

                  {signedUrl && (
                    <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>PDF Signed &amp; Cryptographically Self-Verified!</span>
                      </p>
                      <a
                        href={signedUrl}
                        download={signedFilename}
                        onClick={() => emitDocumentDownloaded()}
                        className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Signed PDF</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Verification Results List (Shown in Verify mode OR right after signing/opening signed PDF) */}
            {(mode === 'verify' || (verifyResults && verifyResults.length > 0)) && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-brand-500" />
                    <span>Digital Signature Verification Report</span>
                  </h2>
                  {verifying && <Loader2 className="w-4 h-4 animate-spin text-brand-500" />}
                </div>

                {!verifying && verifyResults && verifyResults.length === 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>No PKCS#7 / CMS cryptographic digital signatures were detected in this PDF.</span>
                  </div>
                )}

                {verifyResults &&
                  verifyResults.map((sig) => (
                    <div
                      key={sig.index}
                      className={`p-4 rounded-xl border space-y-2.5 ${
                        !sig.tampered
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                          : 'bg-red-50/50 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          {!sig.tampered ? (
                            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
                          )}
                          <span className="text-slate-900 dark:text-white">
                            Signature #{sig.index} — {sig.signerName || 'Unknown Signer'}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-bold ${
                            !sig.tampered
                              ? 'bg-emerald-600 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {!sig.tampered ? 'VALID & UNTAMPERED' : 'TAMPERED OR INVALID'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-700 dark:text-slate-300">
                        <div>
                          <span className="font-semibold">Byte Integrity:</span>{' '}
                          {sig.digestMatch ? 'Verified (Untampered)' : 'Mismatch / Modified'}
                        </div>
                        <div>
                          <span className="font-semibold">Crypto Signature:</span>{' '}
                          {sig.signatureValid ? `Valid (${sig.digestAlgorithm})` : 'Invalid / Failed'}
                        </div>
                        <div>
                          <span className="font-semibold">Document Scope:</span>{' '}
                          {sig.coversWholeDocument ? 'Covers full PDF' : 'Partial / Prior revision'}
                        </div>
                        {sig.reason && (
                          <div>
                            <span className="font-semibold">Reason:</span> {sig.reason}
                          </div>
                        )}
                        {sig.location && (
                          <div>
                            <span className="font-semibold">Location:</span> {sig.location}
                          </div>
                        )}
                        {sig.signingTime && (
                          <div>
                            <span className="font-semibold">Signed At:</span> {sig.signingTime}
                          </div>
                        )}
                      </div>

                      {sig.certificate && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                          <div>
                            <span className="font-semibold">Certificate Subject:</span> {sig.certificate.subject}
                          </div>
                          <div>
                            <span className="font-semibold">Certificate Issuer:</span> {sig.certificate.issuer}{' '}
                            {sig.certificate.isSelfSigned ? '(Self-Signed)' : ''}
                            {sig.certificate.isExpired ? ' · EXPIRED' : ''}
                          </div>
                          <div className="font-mono text-[11px] break-all">
                            <span className="font-sans font-semibold">Fingerprint (SHA-256):</span>{' '}
                            {sig.certificate.fingerprintSha256}
                          </div>
                        </div>
                      )}

                      {sig.error && (
                        <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                          Detail: {sig.error}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SignCertificatePdf;
