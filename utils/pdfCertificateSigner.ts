import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
  rgb,
} from 'pdf-lib';

export interface CertificateSubjectInput {
  commonName: string;
  organization?: string;
  organizationalUnit?: string;
  email?: string;
  country?: string;
  validDays?: number;
}

export interface CertificateInfo {
  subject: string;
  subjectCommonName: string;
  issuer: string;
  issuerCommonName: string;
  serialHex: string;
  validFrom: string;
  validTo: string;
  fingerprintSha256: string;
  isExpired: boolean;
  isSelfSigned: boolean;
  keyAlgorithm: string;
}

export interface SigningCredential {
  privateKey: CryptoKey;
  certificateDer: Uint8Array;
  certificatePem: string;
  privateKeyPem?: string;
  info: CertificateInfo;
}

export interface PdfSignOptions {
  signerName?: string;
  reason?: string;
  location?: string;
  contactInfo?: string;
  visibleStamp?: boolean;
  pageIndex?: number;
  corner?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
}

export interface PdfSignatureVerificationResult {
  index: number;
  fieldName?: string;
  signerName?: string;
  reason?: string;
  location?: string;
  signingTime?: string;
  subFilter?: string;
  byteRange: [number, number, number, number];
  coversWholeDocument: boolean;
  digestAlgorithm: string;
  digestMatch: boolean;
  signatureValid: boolean;
  tampered: boolean;
  certificate?: CertificateInfo;
  error?: string;
}

const OID_RSA_ENCRYPTION = '1.2.840.113549.1.1.1';
const OID_SHA1_RSA = '1.2.840.113549.1.1.5';
const OID_SHA256_RSA = '1.2.840.113549.1.1.11';
const OID_SHA384_RSA = '1.2.840.113549.1.1.12';
const OID_SHA512_RSA = '1.2.840.113549.1.1.13';
const OID_SHA1 = '1.3.14.3.2.26';
const OID_SHA256 = '2.16.840.1.101.3.4.2.1';
const OID_SHA384 = '2.16.840.1.101.3.4.2.2';
const OID_SHA512 = '2.16.840.1.101.3.4.2.3';
const OID_DATA = '1.2.840.113549.1.7.1';
const OID_SIGNED_DATA = '1.2.840.113549.1.7.2';
const OID_CONTENT_TYPE = '1.2.840.113549.1.9.3';
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4';
const OID_SIGNING_TIME = '1.2.840.113549.1.9.5';

const RDN_LABELS: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '1.2.840.113549.1.9.1': 'E',
};

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
const latin1Decoder = new TextDecoder('latin1');

function getWebCrypto(): Crypto {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!c?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context (HTTPS required).');
  }
  return c;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function toHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function wrapPem(label: string, der: Uint8Array): string {
  const b64 = encodeBase64(der);
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 64) {
    lines.push(b64.slice(i, i + 64));
  }
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

function extractPemBlock(pemText: string, labels: string[]): { label: string; der: Uint8Array } | null {
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`-----BEGIN ${escaped}-----([\\s\\S]*?)-----END ${escaped}-----`);
    const match = pemText.match(re);
    if (match?.[1]) {
      return { label, der: decodeBase64(match[1]) };
    }
  }
  return null;
}

// --- ASN.1 DER ENCODER ---

function derLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  const octets: number[] = [];
  let n = len;
  while (n > 0) {
    octets.unshift(n & 0xff);
    n >>>= 8;
  }
  return new Uint8Array([0x80 | octets.length, ...octets]);
}

function derTlv(tag: number, content: Uint8Array): Uint8Array {
  const l = derLength(content.length);
  const out = new Uint8Array(1 + l.length + content.length);
  out[0] = tag;
  out.set(l, 1);
  out.set(content, 1 + l.length);
  return out;
}

const derSeq = (...items: Uint8Array[]) => derTlv(0x30, concatBytes(...items));
const derSet = (...items: Uint8Array[]) => derTlv(0x31, concatBytes(...items));
const derNull = () => new Uint8Array([0x05, 0x00]);
const derOctet = (b: Uint8Array) => derTlv(0x04, b);
const derUtf8 = (s: string) => derTlv(0x0c, utf8Encoder.encode(s));
const derPrintable = (s: string) => derTlv(0x13, utf8Encoder.encode(s));
const derCtx = (num: number, constructed: boolean, content: Uint8Array) =>
  derTlv(0x80 | (constructed ? 0x20 : 0x00) | (num & 0x1f), content);

function derInt(value: number | Uint8Array): Uint8Array {
  if (typeof value === 'number') {
    if (value === 0) return derTlv(0x02, new Uint8Array([0]));
    const bytes: number[] = [];
    let n = value;
    while (n > 0) {
      bytes.unshift(n & 0xff);
      n = Math.floor(n / 256);
    }
    if (bytes[0] & 0x80) bytes.unshift(0);
    return derTlv(0x02, new Uint8Array(bytes));
  }
  let start = 0;
  while (start < value.length - 1 && value[start] === 0 && (value[start + 1] & 0x80) === 0) {
    start++;
  }
  const sliced = value.subarray(start);
  if (sliced.length === 0) return derTlv(0x02, new Uint8Array([0]));
  if (sliced[0] & 0x80) {
    return derTlv(0x02, concatBytes(new Uint8Array([0]), sliced));
  }
  return derTlv(0x02, sliced);
}

function derBitString(bytes: Uint8Array): Uint8Array {
  return derTlv(0x03, concatBytes(new Uint8Array([0]), bytes));
}

function derOid(oid: string): Uint8Array {
  const parts = oid.split('.').map((p) => parseInt(p, 10));
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i];
    if (val === 0) {
      out.push(0);
      continue;
    }
    const sub: number[] = [];
    while (val > 0) {
      sub.unshift(val & 0x7f);
      val >>>= 7;
    }
    for (let j = 0; j < sub.length - 1; j++) {
      out.push(sub[j] | 0x80);
    }
    out.push(sub[sub.length - 1]);
  }
  return derTlv(0x06, new Uint8Array(out));
}

function derUtcTime(date: Date): Uint8Array {
  const yy = String(date.getUTCFullYear() % 100).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mi = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return derTlv(0x17, utf8Encoder.encode(`${yy}${mm}${dd}${hh}${mi}${ss}Z`));
}

// --- ASN.1 DER DECODER ---

interface DerNode {
  tag: number;
  raw: Uint8Array;
  content: Uint8Array;
  start: number;
  end: number;
}

function readDerTlv(bytes: Uint8Array, offset = 0): DerNode {
  if (offset < 0 || offset + 2 > bytes.length) {
    throw new Error('Unexpected end of ASN.1 DER data');
  }
  const tag = bytes[offset];
  const lenByte = bytes[offset + 1];
  let len = 0;
  let headerLen = 2;
  if ((lenByte & 0x80) === 0) {
    len = lenByte;
  } else {
    const count = lenByte & 0x7f;
    if (count === 0 || count > 4 || offset + 2 + count > bytes.length) {
      throw new Error('Unsupported or invalid ASN.1 DER length');
    }
    for (let i = 0; i < count; i++) {
      len = (len * 256) + bytes[offset + 2 + i];
    }
    headerLen = 2 + count;
  }
  const start = offset;
  const contentStart = offset + headerLen;
  const end = contentStart + len;
  if (end > bytes.length || end < contentStart) {
    throw new Error('ASN.1 DER element exceeds buffer length');
  }
  return {
    tag,
    raw: bytes.subarray(start, end),
    content: bytes.subarray(contentStart, end),
    start,
    end,
  };
}

function readDerChildren(containerBytes: Uint8Array): DerNode[] {
  const nodes: DerNode[] = [];
  let pos = 0;
  while (pos < containerBytes.length) {
    const node = readDerTlv(containerBytes, pos);
    nodes.push(node);
    pos = node.end;
  }
  return nodes;
}

function parseOid(content: Uint8Array): string {
  if (content.length === 0) return '';
  const first = content[0];
  const parts: number[] = [Math.floor(first / 40), first % 40];
  let val = 0;
  for (let i = 1; i < content.length; i++) {
    const b = content[i];
    val = val * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) {
      parts.push(val);
      val = 0;
    }
  }
  return parts.join('.');
}

function parseAsn1Time(node: DerNode): string {
  const text = utf8Decoder.decode(node.content);
  if (node.tag === 0x17 && text.length >= 12) {
    const yy = parseInt(text.slice(0, 2), 10);
    const yyyy = yy >= 50 ? 1900 + yy : 2000 + yy;
    return `${yyyy}-${text.slice(2, 4)}-${text.slice(4, 6)}T${text.slice(6, 8)}:${text.slice(8, 10)}:${text.slice(10, 12)}Z`;
  }
  if (node.tag === 0x18 && text.length >= 14) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}T${text.slice(8, 10)}:${text.slice(10, 12)}:${text.slice(12, 14)}Z`;
  }
  return text;
}

function formatDn(nameSeqDer: Uint8Array): { formatted: string; commonName: string } {
  const outer = readDerTlv(nameSeqDer);
  const rdns = readDerChildren(outer.content);
  const parts: string[] = [];
  let cn = '';
  for (const rdn of rdns) {
    const atvs = readDerChildren(rdn.content);
    for (const atv of atvs) {
      const pair = readDerChildren(atv.content);
      if (pair.length < 2) continue;
      const oid = parseOid(pair[0].content);
      const val = utf8Decoder.decode(pair[1].content);
      const label = RDN_LABELS[oid] || oid;
      parts.push(`${label}=${val}`);
      if (oid === '2.5.4.3' && !cn) cn = val;
    }
  }
  return { formatted: parts.join(', '), commonName: cn || parts[0] || 'Signer' };
}

function describeKeyAlgorithm(spkiDer: Uint8Array): string {
  try {
    const spki = readDerTlv(spkiDer);
    const children = readDerChildren(spki.content);
    const algChildren = readDerChildren(children[0].content);
    const oid = parseOid(algChildren[0].content);
    if (oid === OID_RSA_ENCRYPTION) {
      const bitStr = children[1].content;
      const keyNode = readDerTlv(bitStr.subarray(1));
      const keyFields = readDerChildren(keyNode.content);
      const modulusBytes = keyFields[0].content;
      const significantLen = modulusBytes[0] === 0 ? modulusBytes.length - 1 : modulusBytes.length;
      return `RSA-${significantLen * 8}`;
    }
    if (oid === '1.2.840.10045.2.1') return 'ECDSA';
    return oid;
  } catch {
    return 'X.509 Public Key';
  }
}

interface ParsedCertInternal {
  info: CertificateInfo;
  certDer: Uint8Array;
  tbsDer: Uint8Array;
  spkiDer: Uint8Array;
  issuerRaw: Uint8Array;
  serialContent: Uint8Array;
  sigAlgOid: string;
  sigValueBytes: Uint8Array;
}

async function parseX509Internal(certDer: Uint8Array): Promise<ParsedCertInternal> {
  const crypto = getWebCrypto();
  const root = readDerTlv(certDer);
  if (root.tag !== 0x30) throw new Error('Invalid X.509 certificate structure.');
  const top = readDerChildren(root.content);
  if (top.length < 3) throw new Error('Truncated X.509 certificate.');

  const tbs = top[0];
  const sigAlgNode = top[1];
  const sigValNode = top[2];

  const sigAlgChildren = readDerChildren(sigAlgNode.content);
  const sigAlgOid = sigAlgChildren[0] ? parseOid(sigAlgChildren[0].content) : '';
  const sigValueBytes = sigValNode.content.length > 0 ? sigValNode.content.subarray(1) : new Uint8Array(0);

  const tbsFields = readDerChildren(tbs.content);
  let idx = 0;
  if (tbsFields[0]?.tag === 0xa0) {
    idx = 1; // skip explicit version [0]
  }

  const serialNode = tbsFields[idx++];
  idx++; // signature alg inside tbs
  const issuerNode = tbsFields[idx++];
  const validityNode = tbsFields[idx++];
  const subjectNode = tbsFields[idx++];
  const spkiNode = tbsFields[idx++];

  const validityFields = readDerChildren(validityNode.content);
  const validFrom = parseAsn1Time(validityFields[0]);
  const validTo = parseAsn1Time(validityFields[1]);
  const nowMs = Date.now();
  const toMs = Date.parse(validTo);
  const isExpired = !Number.isNaN(toMs) && nowMs > toMs;

  const issuerInfo = formatDn(issuerNode.raw);
  const subjectInfo = formatDn(subjectNode.raw);
  const digestBuf = await crypto.subtle.digest('SHA-256', certDer as BufferSource);
  const fp = toHex(new Uint8Array(digestBuf))
    .toUpperCase()
    .match(/.{2}/g)!
    .join(':');

  const serialClean =
    serialNode.content.length > 1 && serialNode.content[0] === 0
      ? serialNode.content.subarray(1)
      : serialNode.content;

  return {
    certDer,
    tbsDer: tbs.raw,
    spkiDer: spkiNode.raw,
    issuerRaw: issuerNode.raw,
    serialContent: serialNode.content,
    sigAlgOid,
    sigValueBytes,
    info: {
      subject: subjectInfo.formatted,
      subjectCommonName: subjectInfo.commonName,
      issuer: issuerInfo.formatted,
      issuerCommonName: issuerInfo.commonName,
      serialHex: toHex(serialClean).toUpperCase(),
      validFrom,
      validTo,
      fingerprintSha256: fp,
      isExpired,
      isSelfSigned: bytesEqual(issuerNode.raw, subjectNode.raw),
      keyAlgorithm: describeKeyAlgorithm(spkiNode.raw),
    },
  };
}

export async function parseCertificateInfo(certPemOrDer: string | Uint8Array): Promise<CertificateInfo> {
  const der =
    typeof certPemOrDer === 'string'
      ? extractPemBlock(certPemOrDer, ['CERTIFICATE', 'X509 CERTIFICATE'])?.der
      : certPemOrDer;
  if (!der) throw new Error('Could not find a valid X.509 CERTIFICATE PEM block.');
  return (await parseX509Internal(der)).info;
}

// Wrap PKCS#1 RSA Private Key into PKCS#8 PrivateKeyInfo for WebCrypto import
function wrapPkcs1ToPkcs8(pkcs1Der: Uint8Array): Uint8Array {
  const algId = derSeq(derOid(OID_RSA_ENCRYPTION), derNull());
  return derSeq(derInt(0), algId, derOctet(pkcs1Der));
}

function buildDnSequence(input: CertificateSubjectInput): Uint8Array {
  const items: Array<[string, string, boolean?]> = [];
  if (input.country?.trim()) items.push(['2.5.4.6', input.country.trim().toUpperCase().slice(0, 2), true]);
  if (input.organization?.trim()) items.push(['2.5.4.10', input.organization.trim()]);
  if (input.organizationalUnit?.trim()) items.push(['2.5.4.11', input.organizationalUnit.trim()]);
  items.push(['2.5.4.3', input.commonName.trim() || 'Toolazon Signer']);
  if (input.email?.trim()) items.push(['1.2.840.113549.1.9.1', input.email.trim(), true]);

  const rdns = items.map(([oid, val, isPrintable]) =>
    derSet(derSeq(derOid(oid), isPrintable ? derPrintable(val) : derUtf8(val)))
  );
  return derSeq(...rdns);
}

export async function generateSelfSignedCertificate(
  input: CertificateSubjectInput
): Promise<SigningCredential> {
  const crypto = getWebCrypto();
  if (!input.commonName || !input.commonName.trim()) {
    throw new Error('Common Name (Signer Name) is required to generate a digital certificate.');
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const spkiDer = new Uint8Array(await crypto.subtle.exportKey('spki', keyPair.publicKey));
  const pkcs8Der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));

  const serialBytes = new Uint8Array(16);
  crypto.getRandomValues(serialBytes);
  serialBytes[0] &= 0x7f;
  serialBytes[0] |= 0x10;

  const now = new Date();
  const validDays = Math.max(1, Math.min(3650, input.validDays || 365));
  const notAfter = new Date(now.getTime() + validDays * 86400 * 1000);

  const nameSeq = buildDnSequence(input);
  const sigAlg = derSeq(derOid(OID_SHA256_RSA), derNull());

  // KeyUsage: digitalSignature (bit 0 = 0x80) | nonRepudiation (bit 1 = 0x40) => 0xC0 with 6 unused bits
  const keyUsageBitStr = derTlv(0x03, new Uint8Array([0x06, 0xc0]));
  const spkiHash = new Uint8Array(await crypto.subtle.digest('SHA-256', spkiDer as BufferSource)).subarray(0, 20);

  const extensions = derSeq(
    derSeq(derOid('2.5.29.19'), new Uint8Array([0x01, 0x01, 0xff]), derOctet(derSeq())), // BasicConstraints CA:FALSE (critical)
    derSeq(derOid('2.5.29.15'), new Uint8Array([0x01, 0x01, 0xff]), derOctet(keyUsageBitStr)), // KeyUsage
    derSeq(derOid('2.5.29.14'), derOctet(derOctet(spkiHash))) // SubjectKeyIdentifier
  );

  const tbsDer = derSeq(
    derCtx(0, true, derInt(2)), // v3
    derInt(serialBytes),
    sigAlg,
    nameSeq, // issuer
    derSeq(derUtcTime(now), derUtcTime(notAfter)),
    nameSeq, // subject
    spkiDer,
    derCtx(3, true, extensions)
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, tbsDer as BufferSource)
  );
  const certificateDer = derSeq(tbsDer, sigAlg, derBitString(signature));
  const parsed = await parseX509Internal(certificateDer);

  return {
    privateKey: keyPair.privateKey,
    certificateDer,
    certificatePem: wrapPem('CERTIFICATE', certificateDer),
    privateKeyPem: wrapPem('PRIVATE KEY', pkcs8Der),
    info: parsed.info,
  };
}

export async function importPemCertificateAndKey(
  certPem: string,
  keyPem: string
): Promise<SigningCredential> {
  const crypto = getWebCrypto();
  if (/ENCRYPTED PRIVATE KEY|Proc-Type:\s*4,ENCRYPTED/i.test(keyPem)) {
    throw new Error('Encrypted private keys with passphrases are not supported. Export an unencrypted PKCS#8 PEM key.');
  }

  const certBlock = extractPemBlock(certPem, ['CERTIFICATE', 'X509 CERTIFICATE']);
  if (!certBlock) {
    throw new Error('Could not find a -----BEGIN CERTIFICATE----- PEM block.');
  }
  const parsedCert = await parseX509Internal(certBlock.der);

  const keyBlock = extractPemBlock(keyPem, ['PRIVATE KEY', 'RSA PRIVATE KEY']);
  if (!keyBlock) {
    throw new Error('Could not find a -----BEGIN PRIVATE KEY----- or -----BEGIN RSA PRIVATE KEY----- PEM block.');
  }

  const pkcs8Der =
    keyBlock.label === 'RSA PRIVATE KEY' ? wrapPkcs1ToPkcs8(keyBlock.der) : keyBlock.der;

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8Der as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const publicKey = await crypto.subtle.importKey(
    'spki',
    parsedCert.spkiDer as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  // Cryptographic key-to-certificate ownership verification
  const challenge = utf8Encoder.encode('toolazon-cert-key-check');
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, challenge);
  const matches = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, sig, challenge);
  if (!matches) {
    throw new Error('The private key does not match the public key inside this certificate.');
  }

  return {
    privateKey,
    certificateDer: certBlock.der,
    certificatePem: wrapPem('CERTIFICATE', certBlock.der),
    info: parsedCert.info,
  };
}

// --- CMS / PKCS#7 DETACHED SIGNEDDATA BUILDER ---

async function buildCmsDetachedSignature(
  pdfDigest: Uint8Array,
  signingDate: Date,
  credential: SigningCredential
): Promise<Uint8Array> {
  const crypto = getWebCrypto();
  const parsedCert = await parseX509Internal(credential.certificateDer);

  const sha256Alg = derSeq(derOid(OID_SHA256), derNull());
  const rsaAlg = derSeq(derOid(OID_RSA_ENCRYPTION), derNull());

  // RFC 5652 signedAttrs sorted strictly in DER SET order by tag/length/value
  const attrContentType = derSeq(derOid(OID_CONTENT_TYPE), derSet(derOid(OID_DATA)));
  const attrMessageDigest = derSeq(derOid(OID_MESSAGE_DIGEST), derSet(derOctet(pdfDigest)));
  const attrSigningTime = derSeq(derOid(OID_SIGNING_TIME), derSet(derUtcTime(signingDate)));

  const sortedAttrs = [attrContentType, attrMessageDigest, attrSigningTime].sort((a, b) => {
    const min = Math.min(a.length, b.length);
    for (let i = 0; i < min; i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a.length - b.length;
  });

  const attrsBody = concatBytes(...sortedAttrs);
  const signedAttrsAsSet = derTlv(0x31, attrsBody);
  const signatureBytes = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', credential.privateKey, signedAttrsAsSet as BufferSource)
  );

  const sid = derSeq(parsedCert.issuerRaw, derInt(parsedCert.serialContent));
  const signerInfo = derSeq(
    derInt(1),
    sid,
    sha256Alg,
    derCtx(0, true, attrsBody),
    rsaAlg,
    derOctet(signatureBytes)
  );

  const signedData = derSeq(
    derInt(1),
    derSet(sha256Alg),
    derSeq(derOid(OID_DATA)),
    derCtx(0, true, credential.certificateDer),
    derSet(signerInfo)
  );

  return derSeq(derOid(OID_SIGNED_DATA), derCtx(0, true, signedData));
}

function formatPdfDate(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `D:${yyyy}${mm}${dd}${hh}${mi}${ss}+00'00'`;
}

function asciiBytesMatchAt(haystack: Uint8Array, pos: number, needle: string): boolean {
  if (pos + needle.length > haystack.length) return false;
  for (let i = 0; i < needle.length; i++) {
    if (haystack[pos + i] !== needle.charCodeAt(i)) return false;
  }
  return true;
}

function findAsciiBytes(haystack: Uint8Array, needle: string, from = 0): number {
  const limit = haystack.length - needle.length;
  const first = needle.charCodeAt(0);
  for (let i = Math.max(0, from); i <= limit; i++) {
    if (haystack[i] === first && asciiBytesMatchAt(haystack, i, needle)) {
      return i;
    }
  }
  return -1;
}

const CONTENTS_RESERVED_HEX_CHARS = 16384; // 8,192 bytes CMS payload budget
const BYTE_RANGE_PLACEHOLDER = '0000000000 0000000000 0000000000 0000000000';

export async function signPdfWithCertificate(
  pdfBytes: Uint8Array | ArrayBuffer,
  credential: SigningCredential,
  options: PdfSignOptions = {}
): Promise<Uint8Array> {
  const crypto = getWebCrypto();
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
  const pages = pdfDoc.getPages();
  if (pages.length === 0) {
    throw new Error('The uploaded PDF has no pages to sign.');
  }

  const pageIdx = Math.max(0, Math.min(pages.length - 1, options.pageIndex ?? 0));
  const targetPage = pages[pageIdx];
  const { width: pageW, height: pageH } = targetPage.getSize();
  const now = new Date();
  const signerLabel = (options.signerName || credential.info.subjectCommonName || 'Signer').trim();
  const reasonText = (options.reason || '').trim();
  const locationText = (options.location || '').trim();
  const contactText = (options.contactInfo || '').trim();

  let rect: [number, number, number, number] = [0, 0, 0, 0];

  if (options.visibleStamp) {
    const stampW = Math.min(240, Math.max(170, pageW - 40));
    const stampH = reasonText || locationText ? 68 : 54;
    const pad = 20;
    const corner = options.corner || 'bottom-right';
    const x =
      corner === 'bottom-left' || corner === 'top-left'
        ? pad
        : Math.max(pad, pageW - stampW - pad);
    const y =
      corner === 'top-left' || corner === 'top-right'
        ? Math.max(pad, pageH - stampH - pad)
        : pad;

    rect = [x, y, x + stampW, y + stampH];

    // Draw crisp vector verification badge directly onto page
    targetPage.drawRectangle({
      x,
      y,
      width: stampW,
      height: stampH,
      color: rgb(0.96, 0.99, 0.97),
      borderColor: rgb(0.06, 0.56, 0.36),
      borderWidth: 1.1,
    });
    targetPage.drawRectangle({
      x,
      y: y + stampH - 16,
      width: stampW,
      height: 16,
      color: rgb(0.06, 0.56, 0.36),
    });
    targetPage.drawText('DIGITALLY SIGNED CERTIFICATE', {
      x: x + 8,
      y: y + stampH - 11.5,
      size: 7.5,
      color: rgb(1, 1, 1),
    });
    const safeSigner = signerLabel.replace(/[^\x20-\x7e]/g, '?').slice(0, 34);
    targetPage.drawText(`Signer: ${safeSigner}`, {
      x: x + 8,
      y: y + stampH - 28,
      size: 8.5,
      color: rgb(0.08, 0.14, 0.22),
    });
    targetPage.drawText(`Date: ${now.toISOString().slice(0, 19).replace('T', ' ')} UTC`, {
      x: x + 8,
      y: y + stampH - 39,
      size: 7,
      color: rgb(0.28, 0.35, 0.45),
    });
    if (reasonText || locationText) {
      const metaLine = [reasonText, locationText].filter(Boolean).join(' · ').replace(/[^\x20-\x7e]/g, '?').slice(0, 42);
      targetPage.drawText(metaLine, {
        x: x + 8,
        y: y + stampH - 50,
        size: 6.8,
        color: rgb(0.32, 0.39, 0.48),
      });
    }
    const shortFp = credential.info.fingerprintSha256.replace(/:/g, '').slice(0, 20);
    targetPage.drawText(`SHA-256: ${shortFp}...`, {
      x: x + 8,
      y: y + 6,
      size: 6.5,
      color: rgb(0.4, 0.46, 0.54),
    });
  }

  const byteRangeArr = pdfDoc.context.obj([
    PDFNumber.of(0),
    PDFNumber.of(1000000000),
    PDFNumber.of(1000000000),
    PDFNumber.of(1000000000),
  ]);
  const placeholderHex = PDFHexString.of('0'.repeat(CONTENTS_RESERVED_HEX_CHARS));

  const sigDictObj: Record<string, any> = {
    Type: PDFName.of('Sig'),
    Filter: PDFName.of('Adobe.PPKLite'),
    SubFilter: PDFName.of('adbe.pkcs7.detached'),
    ByteRange: byteRangeArr,
    Contents: placeholderHex,
    Name: PDFString.of(signerLabel),
    M: PDFString.of(formatPdfDate(now)),
  };
  if (reasonText) sigDictObj.Reason = PDFString.of(reasonText);
  if (locationText) sigDictObj.Location = PDFString.of(locationText);
  if (contactText) sigDictObj.ContactInfo = PDFString.of(contactText);

  const sigDict = pdfDoc.context.obj(sigDictObj);
  const sigRef = pdfDoc.context.register(sigDict);

  const fieldName = `Signature_${Date.now().toString(36)}`;
  const widgetDict = pdfDoc.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Widget'),
    FT: PDFName.of('Sig'),
    T: PDFString.of(fieldName),
    V: sigRef,
    F: PDFNumber.of(132),
    Rect: pdfDoc.context.obj(rect.map((n) => PDFNumber.of(n))),
    P: targetPage.ref,
  });
  const widgetRef = pdfDoc.context.register(widgetDict);

  let annots = targetPage.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = pdfDoc.context.obj([]) as PDFArray;
    targetPage.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(widgetRef);

  const existingAcroForm = pdfDoc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (existingAcroForm) {
    existingAcroForm.set(PDFName.of('SigFlags'), PDFNumber.of(3));
    const existingFields = existingAcroForm.lookupMaybe(PDFName.of('Fields'), PDFArray);
    if (existingFields) {
      existingFields.push(widgetRef);
    } else {
      existingAcroForm.set(PDFName.of('Fields'), pdfDoc.context.obj([widgetRef]));
    }
  } else {
    const acroForm = pdfDoc.context.obj({
      Fields: [widgetRef],
      SigFlags: PDFNumber.of(3),
    });
    pdfDoc.catalog.set(PDFName.of('AcroForm'), acroForm);
  }

  // Save with uncompressed object streams so /ByteRange & /Contents appear verbatim as ASCII
  const rawPdf = new Uint8Array(await pdfDoc.save({ useObjectStreams: false }));

  // Normalize /ByteRange placeholder width to exact fixed 44-char slot
  const placeholderText = latin1Decoder.decode(rawPdf);
  const sigPos = placeholderText.lastIndexOf('/adbe.pkcs7.detached');
  if (sigPos === -1) {
    throw new Error('Could not locate prepared signature dictionary in generated PDF.');
  }

  const contentsMarker = findAsciiBytes(rawPdf, '/Contents <', sigPos);
  const byteRangeMarker = findAsciiBytes(rawPdf, '/ByteRange [', sigPos);
  if (contentsMarker === -1 || byteRangeMarker === -1) {
    throw new Error('Failed to locate /ByteRange or /Contents markers for signing.');
  }

  const contentsLt = contentsMarker + '/Contents '.length;
  const contentsGt = findAsciiBytes(rawPdf, '>', contentsLt + 1);
  if (contentsGt === -1) {
    throw new Error('Malformed /Contents hex placeholder in PDF.');
  }

  const brOpen = byteRangeMarker + '/ByteRange ['.length;
  const brClose = findAsciiBytes(rawPdf, ']', brOpen);
  if (brClose === -1) {
    throw new Error('Malformed /ByteRange placeholder in PDF.');
  }

  const b1Len = contentsLt;
  const b2Start = contentsGt + 1;
  const b2Len = rawPdf.length - b2Start;
  const brText = `0 ${b1Len} ${b2Start} ${b2Len}`;
  const brSlotLen = brClose - brOpen;
  if (brText.length > brSlotLen) {
    throw new Error('PDF file exceeds reserved /ByteRange header space.');
  }
  const paddedBr = brText.padEnd(brSlotLen, ' ');
  for (let i = 0; i < brSlotLen; i++) {
    rawPdf[brOpen + i] = paddedBr.charCodeAt(i);
  }

  // Hash exact ByteRange segments (0..b1Len and b2Start..end)
  const signedBytes = concatBytes(rawPdf.subarray(0, b1Len), rawPdf.subarray(b2Start));
  const pdfDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', signedBytes as BufferSource));
  const cmsDer = await buildCmsDetachedSignature(pdfDigest, now, credential);
  const cmsHex = toHex(cmsDer);

  const availableHexLen = contentsGt - (contentsLt + 1);
  if (cmsHex.length > availableHexLen) {
    throw new Error('CMS cryptographic signature exceeds reserved /Contents buffer.');
  }
  const paddedHex = cmsHex.padEnd(availableHexLen, '0');
  for (let i = 0; i < availableHexLen; i++) {
    rawPdf[contentsLt + 1 + i] = paddedHex.charCodeAt(i);
  }

  return rawPdf;
}

// --- VERIFICATION ENGINE ---

function digestAlgoFromOid(oid: string): 'SHA-256' | 'SHA-384' | 'SHA-512' | 'SHA-1' | null {
  if (oid === OID_SHA256 || oid === OID_SHA256_RSA) return 'SHA-256';
  if (oid === OID_SHA384 || oid === OID_SHA384_RSA) return 'SHA-384';
  if (oid === OID_SHA512 || oid === OID_SHA512_RSA) return 'SHA-512';
  if (oid === OID_SHA1 || oid === OID_SHA1_RSA) return 'SHA-1';
  return null;
}

function unescapePdfStringLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractDictTextField(dictSnippet: string, key: string): string | undefined {
  const re = new RegExp(`/${key}\\s*\\(([^)]*)\\)`);
  const m = dictSnippet.match(re);
  return m?.[1] ? unescapePdfStringLiteral(m[1]) : undefined;
}

export async function verifyPdfSignatures(
  input: Uint8Array | ArrayBuffer
): Promise<PdfSignatureVerificationResult[]> {
  const crypto = getWebCrypto();
  const pdfBytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const latin1 = latin1Decoder.decode(pdfBytes);

  const results: PdfSignatureVerificationResult[] = [];
  const brRegex = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let match: RegExpExecArray | null;
  let sigIndex = 0;

  while ((match = brRegex.exec(latin1)) !== null) {
    const a = parseInt(match[1], 10);
    const b = parseInt(match[2], 10);
    const c = parseInt(match[3], 10);
    const d = parseInt(match[4], 10);

    // Search surrounding signature dictionary (either before or after /ByteRange)
    const dictStart = Math.max(0, match.index - 1500);
    const dictEnd = Math.min(latin1.length, match.index + match[0].length + 20000);
    const dictRegion = latin1.slice(dictStart, dictEnd);
    const contentsMatch = dictRegion.match(/\/Contents\s*<([0-9a-fA-F\s]+)>/);
    if (!contentsMatch) continue;

    sigIndex++;
    const byteRange: [number, number, number, number] = [a, b, c, d];
    const headerSlice = latin1.slice(Math.max(0, match.index - 1200), Math.min(latin1.length, match.index + 1200));

    const signerName = extractDictTextField(headerSlice, 'Name');
    const reason = extractDictTextField(headerSlice, 'Reason');
    const location = extractDictTextField(headerSlice, 'Location');
    const signingTime = extractDictTextField(headerSlice, 'M');
    const subFilterMatch = headerSlice.match(/\/SubFilter\s*\/([^\s/>[\]()]+)/);
    const subFilter = subFilterMatch?.[1];

    const result: PdfSignatureVerificationResult = {
      index: sigIndex,
      signerName,
      reason,
      location,
      signingTime,
      subFilter,
      byteRange,
      coversWholeDocument: a === 0 && c + d === pdfBytes.length,
      digestAlgorithm: 'SHA-256',
      digestMatch: false,
      signatureValid: false,
      tampered: true,
    };

    try {
      if (a < 0 || b < 0 || c < a + b || d < 0 || c + d > pdfBytes.length) {
        throw new Error('Signature ByteRange points outside document bounds.');
      }

      const cmsRaw = fromHex(contentsMatch[1]);
      const contentInfo = readDerTlv(cmsRaw, 0);
      const ciChildren = readDerChildren(contentInfo.content);
      if (ciChildren.length < 2 || parseOid(ciChildren[0].content) !== OID_SIGNED_DATA) {
        throw new Error('Unsupported or non-CMS signature container.');
      }

      const explicit0 = ciChildren[1];
      const signedDataNode = readDerTlv(explicit0.content, 0);
      const sdFields = readDerChildren(signedDataNode.content);

      // sdFields: [version, digestAlgorithms, encapContentInfo, ...optional [0] certs / [1] crls, signerInfos]
      let cursor = 3;
      const certs: ParsedCertInternal[] = [];
      let signerInfosNode: DerNode | null = null;

      while (cursor < sdFields.length) {
        const node = sdFields[cursor++];
        if (node.tag === 0xa0) {
          const certNodes = readDerChildren(node.content);
          for (const cn of certNodes) {
            if (cn.tag === 0x30) {
              certs.push(await parseX509Internal(cn.raw));
            }
          }
        } else if (node.tag === 0x31) {
          signerInfosNode = node;
        }
      }

      if (!signerInfosNode) throw new Error('SignerInfos missing inside CMS SignedData.');
      const signerInfos = readDerChildren(signerInfosNode.content);
      if (signerInfos.length === 0) throw new Error('No SignerInfo entries found.');

      const si = readDerChildren(signerInfos[0].content);
      // si: [version, sid, digestAlgorithm, [0] signedAttrs?, signatureAlgorithm, signature]
      const siDigestAlg = readDerChildren(si[2].content);
      const digestAlgoOid = parseOid(siDigestAlg[0].content);
      const webHash = digestAlgoFromOid(digestAlgoOid) || 'SHA-256';
      result.digestAlgorithm = webHash;

      let siCursor = 3;
      let signedAttrsNode: DerNode | null = null;
      if (si[siCursor]?.tag === 0xa0) {
        signedAttrsNode = si[siCursor++];
      }
      const sigAlgNode = si[siCursor++];
      const sigOctetNode = si[siCursor++];
      if (!sigAlgNode || !sigOctetNode) {
        throw new Error('Malformed SignerInfo structure.');
      }

      // Compute hash of covered PDF byte ranges
      const covered = concatBytes(pdfBytes.subarray(a, a + b), pdfBytes.subarray(c, c + d));
      const actualDigest = new Uint8Array(await crypto.subtle.digest(webHash, covered as BufferSource));

      let signedPayload: Uint8Array;
      if (signedAttrsNode) {
        const attrs = readDerChildren(signedAttrsNode.content);
        let embeddedDigest: Uint8Array | null = null;
        for (const attr of attrs) {
          const pair = readDerChildren(attr.content);
          if (pair.length < 2) continue;
          const attrOid = parseOid(pair[0].content);
          if (attrOid === OID_MESSAGE_DIGEST) {
            const setVals = readDerChildren(pair[1].content);
            if (setVals[0]) embeddedDigest = setVals[0].content;
          } else if (attrOid === OID_SIGNING_TIME && !result.signingTime) {
            const setVals = readDerChildren(pair[1].content);
            if (setVals[0]) result.signingTime = parseAsn1Time(setVals[0]);
          }
        }
        result.digestMatch = Boolean(embeddedDigest && bytesEqual(actualDigest, embeddedDigest));
        // Signed payload for CMS is DER SET tag 0x31 wrapping signedAttrs body
        signedPayload = derTlv(0x31, signedAttrsNode.content);
      } else {
        result.digestMatch = true;
        signedPayload = covered;
      }

      // Identify matching signer certificate
      const sidNode = si[1];
      let matchedCert = certs[0];
      if (sidNode?.tag === 0x30) {
        const sidParts = readDerChildren(sidNode.content);
        if (sidParts.length >= 2) {
          const found = certs.find(
            (cItem) =>
              bytesEqual(cItem.issuerRaw, sidParts[0].raw) &&
              bytesEqual(cItem.serialContent, sidParts[1].content)
          );
          if (found) matchedCert = found;
        }
      }

      if (matchedCert) {
        result.certificate = matchedCert.info;
        if (!result.signerName) {
          result.signerName = matchedCert.info.subjectCommonName;
        }

        const sigAlgParts = readDerChildren(sigAlgNode.content);
        const sigAlgOid = parseOid(sigAlgParts[0].content);
        const verifyHash = digestAlgoFromOid(sigAlgOid) || webHash;

        const pubKey = await crypto.subtle.importKey(
          'spki',
          matchedCert.spkiDer as BufferSource,
          { name: 'RSASSA-PKCS1-v1_5', hash: verifyHash },
          false,
          ['verify']
        );

        result.signatureValid = await crypto.subtle.verify(
          'RSASSA-PKCS1-v1_5',
          pubKey,
          sigOctetNode.content as BufferSource,
          signedPayload as BufferSource
        );
      }

      result.tampered = !(result.digestMatch && result.signatureValid);
    } catch (err: any) {
      result.error = err?.message || 'Unable to parse or verify this PDF signature.';
      result.tampered = true;
    }

    results.push(result);
  }

  return results;
}
