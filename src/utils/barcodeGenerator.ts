// Pure ISO/IEC 15417 Code 128B Barcode Encoder & Security Checksum Utilities

const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131',
  '211412', // 103 Start A
  '211214', // 104 Start B
  '211232', // 105 Start C
  '2331112', // 106 Stop
];

export interface Code128EncodedResult {
  normalizedText: string;
  bars: { x: number; w: number }[];
  totalModules: number;
  checksumValue: number;
}

/**
 * Sanitizes arbitrary input into Printable ASCII Code 128B characters (32..126)
 * so every physical 1D barcode scanner reads it accurately.
 */
export function normalizeCode128Text(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-/|. ]/g, '');
  return cleaned || 'ENDF-0000';
}

/**
 * Encodes string using Code 128B with Start B (104), Mod-103 checksum, and Stop (106).
 * Returns exact module bar coordinates ready for crisp SVG rendering.
 */
export function encodeCode128B(rawText: string): Code128EncodedResult {
  const normalizedText = normalizeCode128Text(rawText);
  const codes: number[] = [104]; // Start Code B
  let weightedSum = 104;

  for (let i = 0; i < normalizedText.length; i += 1) {
    const ascii = normalizedText.charCodeAt(i);
    const val = Math.max(0, Math.min(94, ascii - 32));
    codes.push(val);
    weightedSum += val * (i + 1);
  }

  const checksumValue = weightedSum % 103;
  codes.push(checksumValue);
  codes.push(106); // Stop pattern

  const quietModules = 10;
  let cursor = quietModules;
  const bars: { x: number; w: number }[] = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j += 1) {
      const width = Number(pattern[j]);
      if (j % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }

  const totalModules = cursor + quietModules;
  return { normalizedText, bars, totalModules, checksumValue };
}

/**
 * Computes a deterministic 2-digit Luhn-style alphanumeric verification check tag
 * embedded in ENDF credential barcode strings for tamper detection.
 */
export function computeCredentialCheckDigits(payloadBody: string): string {
  const clean = payloadBody.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let acc = 17;
  for (let i = 0; i < clean.length; i += 1) {
    acc = (acc * 31 + clean.charCodeAt(i) * (i + 3)) % 97;
  }
  return String(acc).padStart(2, '0');
}

export type CredentialBarcodePrefix = 'ID' | 'AF' | 'NV' | 'CA' | 'CIV' | 'PKM' | 'PKC' | 'DL';

export function getBarcodePrefixForCategory(
  category?: string
): 'ID' | 'AF' | 'NV' | 'CA' | 'CIV' | 'PKM' | 'PKC' {
  if (category === 'Air Force') return 'AF';
  if (category === 'Navy') return 'NV';
  if (category === 'Commando & Airborne') return 'CA';
  if (category === 'Defense Civilian') return 'CIV';
  if (category === 'Peacekeeping Military') return 'PKM';
  if (category === 'Peacekeeping Civilian') return 'PKC';
  return 'ID';
}

export function buildMilitaryIdBarcodeValue(
  militaryId: string,
  cardNumber: string,
  expiryIso: string,
  categoryPrefix: 'ID' | 'AF' | 'NV' | 'CA' | 'CIV' | 'PKM' | 'PKC' = 'ID'
): string {
  const milClean = militaryId.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const expCompact = expiryIso.replace(/-/g, '').slice(2, 6); // YYMM
  const seqTail = cardNumber.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-4) || '0001';
  const body = `${categoryPrefix}-${milClean}-${seqTail}-${expCompact}`;
  const chk = computeCredentialCheckDigits(body);
  return `${body}-${chk}`;
}

export function buildDrivingLicenseBarcodeValue(
  militaryId: string,
  licenseNumber: string,
  classes: string[],
  expiryIso: string
): string {
  const milClean = militaryId.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const classTag = classes.length > 0 ? classes.slice(0, 3).join('') : 'A1';
  const expCompact = expiryIso.replace(/-/g, '').slice(2, 6); // YYMM
  const licTail = licenseNumber.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-4) || '0001';
  const body = `DL-${milClean}-${classTag}-${licTail}-${expCompact}`;
  const chk = computeCredentialCheckDigits(body);
  return `${body}-${chk}`;
}

export function verifyCredentialBarcodeChecksum(rawBarcode: string): {
  validFormat: boolean;
  validChecksum: boolean;
  credentialType: CredentialBarcodePrefix | 'UNKNOWN';
  normalized: string;
} {
  const normalized = normalizeCode128Text(rawBarcode);
  const parts = normalized.split('-').filter(Boolean);
  if (parts.length < 4) {
    return {
      validFormat: false,
      validChecksum: false,
      credentialType: 'UNKNOWN',
      normalized,
    };
  }
  const prefix = parts[0];
  const validPrefixes = new Set<CredentialBarcodePrefix>([
    'ID',
    'AF',
    'NV',
    'CA',
    'CIV',
    'PKM',
    'PKC',
    'DL',
  ]);
  const credentialType: CredentialBarcodePrefix | 'UNKNOWN' = validPrefixes.has(
    prefix as CredentialBarcodePrefix
  )
    ? (prefix as CredentialBarcodePrefix)
    : 'UNKNOWN';
  const checkTag = parts[parts.length - 1];
  const body = parts.slice(0, -1).join('-');
  const expected = computeCredentialCheckDigits(body);
  return {
    validFormat: credentialType !== 'UNKNOWN',
    validChecksum: checkTag === expected,
    credentialType,
    normalized,
  };
}
