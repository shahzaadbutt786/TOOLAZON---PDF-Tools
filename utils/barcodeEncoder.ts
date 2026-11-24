export type BarcodeSymbology = 'CODE128' | 'CODE39' | 'EAN13' | 'UPCA' | 'ITF';

export type BarcodeEncodeResult =
  | { ok: true; bars: string; displayValue: string; note?: string }
  | { ok: false; error: string };

// Standard Code 128 pattern table (indices 0..106)
const CODE128_PATTERNS: string[] = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011',
];

const CODE39_MAP: Record<string, string> = {
  '0': '101001101101', '1': '110100101011', '2': '101100101011', '3': '110110010101',
  '4': '101001101011', '5': '110100110101', '6': '101100110101', '7': '101001011011',
  '8': '110100101101', '9': '101100101101', A: '110101001011', B: '101101001011',
  C: '110110100101', D: '101011001011', E: '110101100101', F: '101101100101',
  G: '101010011011', H: '110101001101', I: '101101001101', J: '101011001101',
  K: '110101010011', L: '101101010011', M: '110110101001', N: '101011010011',
  O: '110101101001', P: '101101101001', Q: '101010110011', R: '110101011001',
  S: '101101011001', T: '101011011001', U: '110010101011', V: '100110101011',
  W: '110011010101', X: '100101101011', Y: '110010110101', Z: '100110110101',
  '-': '100101011011', '.': '110010101101', ' ': '100110101101', $: '100100100101',
  '/': '100100101001', '+': '100101001001', '%': '101001001001', '*': '100101101101',
};

const EAN_L = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const EAN_G = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const EAN_R = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
const EAN13_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

const ITF_DIGITS = [
  '00110', '10001', '01001', '11000', '00101',
  '10100', '01100', '00011', '10010', '01010',
];

function computeEanUpcCheckDigit(digitsWithoutCheck: string): number {
  let sum = 0;
  const len = digitsWithoutCheck.length;
  for (let i = 0; i < len; i++) {
    const d = Number(digitsWithoutCheck[len - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

export function encodeBarcode(symbology: BarcodeSymbology, rawValue: string): BarcodeEncodeResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter barcode data to generate preview.' };
  }

  if (symbology === 'CODE128') {
    for (let i = 0; i < trimmed.length; i++) {
      const code = trimmed.charCodeAt(i);
      if (code < 32 || code > 126) {
        return {
          ok: false,
          error: 'Code 128 supports standard printable ASCII characters (space through ~).',
        };
      }
    }
    let checksum = 104; // Start Code B
    let bars = CODE128_PATTERNS[104];
    for (let i = 0; i < trimmed.length; i++) {
      const val = trimmed.charCodeAt(i) - 32;
      checksum += val * (i + 1);
      bars += CODE128_PATTERNS[val];
    }
    bars += CODE128_PATTERNS[checksum % 103];
    bars += CODE128_PATTERNS[106];
    return { ok: true, bars, displayValue: trimmed };
  }

  if (symbology === 'CODE39') {
    const upper = trimmed.toUpperCase().replace(/^\*|\*$/g, '');
    if (!upper) {
      return { ok: false, error: 'Enter letters A-Z, digits 0-9, or - . $ / + %.' };
    }
    for (const ch of upper) {
      if (!CODE39_MAP[ch]) {
        return {
          ok: false,
          error: `Unsupported Code 39 character "${ch}". Allowed: A-Z, 0-9, space, - . $ / + %`,
        };
      }
    }
    const seq = ['*', ...upper.split(''), '*'];
    const bars = seq.map((ch) => CODE39_MAP[ch]).join('0');
    return { ok: true, bars, displayValue: `*${upper}*` };
  }

  if (symbology === 'EAN13') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length !== 12 && digits.length !== 13) {
      return { ok: false, error: 'EAN-13 requires 12 digits (auto check digit) or 13 digits.' };
    }
    const expected = computeEanUpcCheckDigit(digits.slice(0, 12));
    const full = digits.length === 12 ? `${digits}${expected}` : digits;
    const note =
      digits.length === 13 && Number(digits[12]) !== expected
        ? `Note: Standard check digit for ${digits.slice(0, 12)} is ${expected}.`
        : undefined;

    const first = Number(full[0]);
    const parity = EAN13_PARITY[first];
    let bars = '101'; // Left guard
    for (let i = 1; i <= 6; i++) {
      const d = Number(full[i]);
      bars += parity[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
    }
    bars += '01010'; // Center guard
    for (let i = 7; i <= 12; i++) {
      bars += EAN_R[Number(full[i])];
    }
    bars += '101'; // Right guard
    return { ok: true, bars, displayValue: full, note };
  }

  if (symbology === 'UPCA') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length !== 11 && digits.length !== 12) {
      return { ok: false, error: 'UPC-A requires 11 digits (auto check digit) or 12 digits.' };
    }
    const expected = computeEanUpcCheckDigit(digits.slice(0, 11));
    const full = digits.length === 11 ? `${digits}${expected}` : digits;
    const note =
      digits.length === 12 && Number(digits[11]) !== expected
        ? `Note: Standard check digit for ${digits.slice(0, 11)} is ${expected}.`
        : undefined;

    let bars = '101';
    for (let i = 0; i < 6; i++) {
      bars += EAN_L[Number(full[i])];
    }
    bars += '01010';
    for (let i = 6; i < 12; i++) {
      bars += EAN_R[Number(full[i])];
    }
    bars += '101';
    return { ok: true, bars, displayValue: full, note };
  }

  // ITF (Interleaved 2 of 5)
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { ok: false, error: 'ITF requires numeric digits (0-9).' };
  }
  const padded = digits.length % 2 === 1 ? `0${digits}` : digits;
  let bars = '1010'; // Start
  for (let i = 0; i < padded.length; i += 2) {
    const a = ITF_DIGITS[Number(padded[i])];
    const b = ITF_DIGITS[Number(padded[i + 1])];
    for (let j = 0; j < 5; j++) {
      bars += a[j] === '1' ? '111' : '1';
      bars += b[j] === '1' ? '000' : '0';
    }
  }
  bars += '11101'; // Stop
  return {
    ok: true,
    bars,
    displayValue: padded,
    note: digits.length % 2 === 1 ? 'Prepended leading 0 for even pair length.' : undefined,
  };
}
