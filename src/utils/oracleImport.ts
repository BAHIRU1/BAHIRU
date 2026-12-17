import * as XLSX from 'xlsx';
import { ENDF_RANK_RETIREMENT_RULES } from './retirementLaw';
import { ENDF_ORG_RANK_LADDER } from './assignmentRules';
import { ethiopicToIso } from './ethiopianCalendar';
import { OrgUnit, PersonnelRecord } from '../types/erp';

export type OracleCalendarMode = 'gregorian' | 'ethiopian';
export type OracleEncodingMode =
  | 'auto'
  | 'utf-8'
  | 'utf-16le'
  | 'utf-16be'
  | 'mojibake'
  | 'vg2000';

export type OracleTargetField =
  | 'ignore'
  | 'militaryId'
  | 'fullNameAm'
  | 'firstName'
  | 'middleName'
  | 'lastName'
  | 'fullNameEn'
  | 'gender'
  | 'birthDate'
  | 'contractDate'
  | 'currentRankDate'
  | 'nationId'
  | 'rankAm'
  | 'commandOrUnit'
  | 'armyType'
  | 'positionAm'
  | 'baseSalaryETB'
  | 'dutyAllowanceETB'
  | 'erken'
  | 'pensionCode'
  | 'referenceNo'
  | 'referenceDate'
  | 'sortByName'
  | 'healthStatus'
  | 'maritalStatus'
  | 'status'
  | 'educationAm'
  | 'educationType'
  | 'remark'
  | 'regionAm'
  | 'zoneAm'
  | 'woredaAm'
  | 'kebeleAm'
  | 'phone'
  | 'nationalId'
  | 'bankAccount';

export interface OracleParsedTable {
  format: 'sql_insert' | 'csv' | 'tsv' | 'excel' | 'xml' | 'html' | 'delimited';
  delimiter?: string;
  tableName?: string;
  headers: string[];
  rows: string[][];
}

export interface OracleImportPreparedRow {
  rowIndex: number;
  militaryId: string;
  fullNameAm: string;
  fullNameEn: string;
  gender: 'M' | 'F';
  birthDateIso: string;
  contractDateIso: string;
  currentRankDateIso: string;
  nationId: string;
  rankCode: string;
  rankAm: string;
  rankEn: string;
  rankIdRaw: string;
  unitId: string;
  unitNameAm: string;
  unitNameEn: string;
  commandAm: string;
  commandEn: string;
  armyType: string;
  positionAm: string;
  regionAm: string;
  zoneAm: string;
  woredaAm: string;
  kebeleAm: string;
  educationAm: string;
  educationType: string;
  phone: string;
  nationalId: string;
  bankAccount: string;
  baseSalaryETB: number;
  dutyAllowanceETB: number;
  erken: string;
  pensionCode: string;
  referenceNo: string;
  referenceDateIso: string;
  sortByName: string;
  healthStatusRaw: string;
  fitnessCategory: PersonnelRecord['fitnessCategory'];
  maritalStatus: string;
  currentStatusRaw: string;
  status: PersonnelRecord['status'];
  remark: string;
  warnings: string[];
  valid: boolean;
}

export const ORACLE_FIELD_OPTIONS: {
  key: OracleTargetField;
  labelAm: string;
  labelEn: string;
}[] = [
  { key: 'ignore', labelAm: '— አትጠቀም (Skip) —', labelEn: '— Skip Column —' },
  { key: 'militaryId', labelAm: 'የአባል / መለያ ቁጥር (EMP_CPA / MIL_ID)', labelEn: 'Member ID (EMP_CPA / MIL_ID)' },
  { key: 'firstName', labelAm: 'የራስ ስም (FIRST_NAME)', labelEn: 'First Name (FIRST_NAME)' },
  { key: 'middleName', labelAm: 'የአባት ስም (MIDDLE_NAME)', labelEn: 'Middle / Father Name (MIDDLE_NAME)' },
  { key: 'lastName', labelAm: 'የአያት ስም (LAST_NAME)', labelEn: 'Last / Grandfather Name (LAST_NAME)' },
  { key: 'fullNameAm', labelAm: 'ሙሉ ስም (FULL_NAME — በአንድ አምድ)', labelEn: 'Full Name (Single Column)' },
  { key: 'fullNameEn', labelAm: 'ሙሉ ስም በእንግሊዝኛ (NAME_EN)', labelEn: 'Full Name (English)' },
  { key: 'gender', labelAm: 'ጾታ (SEX_CODE / GENDER)', labelEn: 'Gender (SEX_CODE)' },
  { key: 'birthDate', labelAm: 'የልደት ቀን (BIRTHDATE / DOB)', labelEn: 'Birth Date (BIRTHDATE)' },
  { key: 'contractDate', labelAm: 'የቅጥር ቀን (HIRE_DATE / CONTRACT_DATE)', labelEn: 'Hire / Contract Date (HIRE_DATE)' },
  { key: 'currentRankDate', labelAm: 'አሁን የያዘውን ማዕረግ ያገኘበት ቀን (RANK_DATE)', labelEn: 'Current Rank Attained Date (RANK_DATE)' },
  { key: 'nationId', labelAm: 'ዜግነት / ብሔር መለያ (NATION_ID)', labelEn: 'Nation / Nationality Code (NATION_ID)' },
  { key: 'commandOrUnit', labelAm: 'ክፍል / ዕዝ (DEPARTMENT / COMMAND)', labelEn: 'Department / Unit (DEPARTMENT)' },
  { key: 'armyType', labelAm: 'የሰራዊት ዓይነት (ARMY_TYPE)', labelEn: 'Army Type (ARMY_TYPE)' },
  { key: 'rankAm', labelAm: 'ማዕረግ (RANK_ID / RANK)', labelEn: 'Rank (RANK_ID)' },
  { key: 'erken', labelAm: 'ዕርከን (ERKEN)', labelEn: 'Salary Step / Erken (ERKEN)' },
  { key: 'baseSalaryETB', labelAm: 'መነሻ ደመወዝ (BASIC_SALARY)', labelEn: 'Basic Salary (BASIC_SALARY)' },
  { key: 'dutyAllowanceETB', labelAm: 'የስራ አበል (ALLOWANCE)', labelEn: 'Duty Allowance (ETB)' },
  { key: 'pensionCode', labelAm: 'የጡረታ መለያ (PENSION_CODE)', labelEn: 'Pension Code (PENSION_CODE)' },
  { key: 'referenceNo', labelAm: 'የማጣቀሻ / ውል ቁጥር (REFERENCE_NO)', labelEn: 'Reference / Contract No (REFERENCE_NO)' },
  { key: 'referenceDate', labelAm: 'የማጣቀሻ ቀን (REFERENCE_DATE)', labelEn: 'Reference Date (REFERENCE_DATE)' },
  { key: 'educationAm', labelAm: 'የትምህርት ደረጃ (EDUCATION_LEVEL)', labelEn: 'Education Level (EDUCATION_LEVEL)' },
  { key: 'educationType', labelAm: 'የትምህርት ዓይነት (EDUCATION_TYPE)', labelEn: 'Education Type / Field (EDUCATION_TYPE)' },
  { key: 'healthStatus', labelAm: 'የጤና ሁኔታ (HEALTH_STATUS)', labelEn: 'Health Status (HEALTH_STATUS)' },
  { key: 'maritalStatus', labelAm: 'የጋብቻ ሁኔታ (MARITAL_STATUS)', labelEn: 'Marital Status (MARITAL_STATUS)' },
  { key: 'status', labelAm: 'የአሁን ሁኔታ (CURRENT_STATUS / STATUS)', labelEn: 'Current Status (CURRENT_STATUS)' },
  { key: 'sortByName', labelAm: 'የስም መደርደሪያ (SORT_BY_NAME)', labelEn: 'Sort By Name (SORT_BY_NAME)' },
  { key: 'remark', labelAm: 'ምርመራ / ማስታወሻ (REMARK)', labelEn: 'Remark / Notes (REMARK)' },
  { key: 'positionAm', labelAm: 'የስራ መደብ (POSITION / JOB_TITLE)', labelEn: 'Position / Job Title' },
  { key: 'regionAm', labelAm: 'ክልል (REGION)', labelEn: 'Region' },
  { key: 'zoneAm', labelAm: 'ዞን (ZONE)', labelEn: 'Zone' },
  { key: 'woredaAm', labelAm: 'ወረዳ (WOREDA)', labelEn: 'Woreda' },
  { key: 'kebeleAm', labelAm: 'ቀበሌ (KEBELE)', labelEn: 'Kebele' },
  { key: 'phone', labelAm: 'ስልክ ቁጥር (PHONE)', labelEn: 'Phone Number' },
  { key: 'nationalId', labelAm: 'ፋይዳ / ብሔራዊ መታወቂያ (FAYDA_ID)', labelEn: 'Unique Fayda / National ID' },
  { key: 'bankAccount', labelAm: 'የባንክ ሂሳብ (BANK_ACCOUNT)', labelEn: 'Bank Account' },
];

const ORACLE_MONTH_MAP: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  SEPT: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

// Reverse lookup table for Windows-1252 0x80..0x9F Unicode codepoints
const CP1252_REVERSE: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

export function repairUtf8Mojibake(value: string, force = false): string {
  if (!value) return value;
  // Already contains genuine Ethiopic Unicode characters
  if (/[\u1200-\u137F]/.test(value) && !force) return value;
  // Must contain non-ASCII Latin/CP1252 bytes typical of UTF-8 mojibake (e.g. áˆ€á‰ á‰ )
  if (!/[\u0080-\u02FF\u2010-\u203A\u2122]/.test(value)) return value;

  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0xff) {
      bytes.push(code);
    } else if (CP1252_REVERSE[code] !== undefined) {
      bytes.push(CP1252_REVERSE[code]);
    } else {
      return value;
    }
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    if (/[\u1200-\u137F]/.test(decoded)) {
      return decoded;
    }
  } catch {
    // Fallback: decode line-by-line or token-by-token so partial mojibake still recovers
    if (force) {
      const decoded = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
      if (/[\u1200-\u137F]/.test(decoded)) return decoded;
    }
  }
  return value;
}

function decodeHexUtf8(hex: string): string {
  const cleanHex = hex.replace(/\s+/g, '');
  if (!cleanHex || cleanHex.length % 2 !== 0 || !/^[0-9A-Fa-f]+$/.test(cleanHex)) return '';
  try {
    const arr = new Uint8Array(cleanHex.length / 2);
    for (let i = 0; i < cleanHex.length; i += 2) {
      arr[i / 2] = parseInt(cleanHex.slice(i, i + 2), 16);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(arr);
  } catch {
    return '';
  }
}

// Conservative VisualGeez 2000 (VG2 Legacy Non-Unicode) ASCII transliteration fallback
const VG2_CONSONANTS: Record<string, number> = {
  h: 0x1200,
  l: 0x1208,
  H: 0x1210,
  m: 0x1218,
  sz: 0x1220,
  r: 0x1228,
  s: 0x1230,
  x: 0x1238,
  q: 0x1240,
  b: 0x1260,
  v: 0x1268,
  t: 0x1270,
  c: 0x1278,
  n: 0x1290,
  N: 0x1298,
  a: 0x12a0,
  k: 0x12a8,
  K: 0x12b8,
  w: 0x12c8,
  z: 0x12d8,
  Z: 0x12e0,
  y: 0x12e8,
  d: 0x12f0,
  j: 0x1300,
  g: 0x1308,
  T: 0x1320,
  C: 0x1328,
  P: 0x1330,
  S: 0x1338,
  f: 0x1348,
  p: 0x1350,
};

export function convertLegacyVg2000ToUnicode(value: string): string {
  if (!value || /[\u1200-\u137F]/.test(value)) return value;
  const vowels = ['e', 'u', 'i', 'a', 'E', '', 'o'];
  let out = '';
  let i = 0;
  while (i < value.length) {
    const ch = value[i];
    if (VG2_CONSONANTS[ch] !== undefined) {
      const base = VG2_CONSONANTS[ch];
      const next = value[i + 1] ?? '';
      const vIdx = next ? vowels.indexOf(next) : -1;
      if (next && vIdx !== -1 && next !== '') {
        out += String.fromCharCode(base + vIdx);
        i += 2;
      } else {
        out += String.fromCharCode(base + 5); // 6th order (sads)
        i += 1;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function isEthiopicCodePoint(cp: number): boolean {
  return (
    (cp >= 0x1200 && cp <= 0x139f) ||
    (cp >= 0x2d80 && cp <= 0x2ddf) ||
    (cp >= 0xab00 && cp <= 0xab2f)
  );
}

function decodeOracleUnicodeAndEntities(value: string, forceMojibakeRepair = false): string {
  if (!value) return value;
  let out = value;
  // 1) Oracle UNISTR('\12A0\1260...')
  out = out.replace(/UNISTR\s*\(\s*'([^']*)'\s*\)/gi, (_, inner: string) =>
    inner.replace(/\\([0-9A-Fa-f]{4})/g, (__, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
  );
  // 2) Oracle UTL_RAW / HEXTORAW('E188...')
  out = out.replace(
    /(?:UTL_I18N\.RAW_TO_CHAR|UTL_RAW\.CAST_TO_VARCHAR2)\s*\(\s*HEXTORAW\s*\(\s*'([0-9A-Fa-f]+)'\s*\)[^)]*\)/gi,
    (_, hex: string) => decodeHexUtf8(hex) || _
  );
  // 3) \u12A0 JSON/Java unicode escapes
  out = out.replace(/\\u([0-9A-Fa-f]{4})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
  // 4) Oracle ASCIISTR() bare \12A0 escapes (Ethiopic Unicode blocks)
  out = out.replace(/\\([0-9A-Fa-f]{4})/g, (full: string, hex: string) => {
    const cp = parseInt(hex, 16);
    return isEthiopicCodePoint(cp) ? String.fromCharCode(cp) : full;
  });
  // 5) HTML/XML decimal entities &#4608;
  out = out.replace(/&#(\d{2,6});/g, (_, dec: string) => {
    const cp = Number(dec);
    return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : _;
  });
  // 6) HTML/XML hex entities &#x1200;
  out = out.replace(/&#x([0-9A-Fa-f]{2,6});/gi, (_, hex: string) => {
    const cp = parseInt(hex, 16);
    return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : _;
  });
  // 7) Auto-repair UTF-8-in-Windows-1252 mojibake (common in Oracle WE8MSWIN1252)
  out = repairUtf8Mojibake(out, forceMojibakeRepair);
  return out;
}

function unwrapOracleToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (!trimmed || /^null$/i.test(trimmed)) return '';

  if (/^sysdate$/i.test(trimmed)) {
    return new Date().toISOString().slice(0, 10);
  }

  // Handle UNISTR('\12A0...') or UTL_RAW/HEXTORAW directly
  if (/^(?:UNISTR|UTL_I18N|UTL_RAW)\b/i.test(trimmed)) {
    return decodeOracleUnicodeAndEntities(trimmed);
  }

  const toDateMatch = trimmed.match(/^(?:TO_DATE|TO_TIMESTAMP)\s*\(\s*N?'((?:''|[^'])*)'/i);
  if (toDateMatch) {
    return toDateMatch[1].replace(/''/g, "'").trim();
  }

  const ansiDateMatch = trimmed.match(/^DATE\s+'([^']*)'/i);
  if (ansiDateMatch) {
    return ansiDateMatch[1].trim();
  }

  if (trimmed.includes('||')) {
    return trimmed
      .split('||')
      .map((part) => {
        const p = part.trim();
        const chrMatch = p.match(/^chr\s*\(\s*(\d+)\s*\)$/i);
        if (chrMatch) return String.fromCharCode(Number(chrMatch[1]));
        return unwrapOracleToken(p);
      })
      .join('');
  }

  const strMatch = trimmed.match(/^N?'((?:''|[^'])*)'$/i);
  if (strMatch) {
    return decodeOracleUnicodeAndEntities(strMatch[1].replace(/''/g, "'").trim());
  }

  return decodeOracleUnicodeAndEntities(trimmed.replace(/^["']|["']$/g, '').trim());
}

function splitSqlValuesList(valuesSegment: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuote = false;
  let parenDepth = 0;

  for (let i = 0; i < valuesSegment.length; i++) {
    const ch = valuesSegment[i];
    if (ch === "'") {
      current += ch;
      if (inQuote && valuesSegment[i + 1] === "'") {
        current += "'";
        i++;
      } else {
        inQuote = !inQuote;
      }
      continue;
    }
    if (!inQuote) {
      if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
      else if (ch === ',' && parenDepth === 0) {
        out.push(unwrapOracleToken(current));
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim().length > 0 || out.length > 0) {
    out.push(unwrapOracleToken(current));
  }
  return out;
}

function parseOracleSqlInserts(text: string): OracleParsedTable | null {
  const statements: { table: string; cols: string[] | null; vals: string[] }[] = [];
  const regex =
    /INSERT\s+INTO\s+([A-Z0-9_."$#]+)\s*(?:\(([^)]+)\))?\s*VALUES\s*\(/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const table = match[1].replace(/"/g, '');
    const cols = match[2]
      ? match[2]
          .split(',')
          .map((c) => c.replace(/["\s]/g, '').trim())
          .filter(Boolean)
      : null;

    let i = regex.lastIndex;
    let depth = 1;
    let inQuote = false;
    const startIdx = i;
    while (i < text.length && depth > 0) {
      const ch = text[i];
      if (ch === "'") {
        if (inQuote && text[i + 1] === "'") {
          i += 2;
          continue;
        }
        inQuote = !inQuote;
      } else if (!inQuote) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      if (depth > 0) i++;
    }
    if (depth === 0) {
      const valuesBody = text.slice(startIdx, i);
      const vals = splitSqlValuesList(valuesBody);
      statements.push({ table, cols, vals });
      regex.lastIndex = i + 1;
    }
  }

  if (statements.length === 0) return null;

  const first = statements[0];
  const maxCols = Math.max(
    first.cols?.length ?? 0,
    ...statements.map((s) => s.vals.length)
  );
  const headers =
    first.cols && first.cols.length >= maxCols
      ? first.cols
      : Array.from({ length: maxCols }, (_, idx) => first.cols?.[idx] || `COLUMN_${idx + 1}`);

  return {
    format: 'sql_insert',
    tableName: first.table,
    headers,
    rows: statements.map((s) => {
      const padded = [...s.vals];
      while (padded.length < headers.length) padded.push('');
      return padded.slice(0, headers.length);
    }),
  };
}

function parseOracleXmlExport(text: string): OracleParsedTable | null {
  if (!text.trim().startsWith('<')) return null;
  try {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.querySelector('parsererror')) return null;

    const rowNodes = Array.from(doc.getElementsByTagName('ROW'));
    if (rowNodes.length === 0) return null;

    const firstRowCols = Array.from(rowNodes[0].children);
    const usesColumnAttr =
      firstRowCols.length > 0 &&
      firstRowCols[0].tagName.toUpperCase() === 'COLUMN' &&
      firstRowCols[0].hasAttribute('NAME');

    const headerOrder: string[] = [];
    const headerSet = new Set<string>();
    const rowMaps: Record<string, string>[] = [];

    for (const rowNode of rowNodes) {
      const map: Record<string, string> = {};
      for (const child of Array.from(rowNode.children)) {
        const key = usesColumnAttr
          ? (child.getAttribute('NAME') || child.tagName).trim()
          : child.tagName.trim();
        if (!headerSet.has(key)) {
          headerSet.add(key);
          headerOrder.push(key);
        }
        map[key] = (child.textContent ?? '').trim();
      }
      rowMaps.push(map);
    }

    if (headerOrder.length === 0 || rowMaps.length === 0) return null;

    return {
      format: 'xml',
      headers: headerOrder,
      rows: rowMaps.map((m) => headerOrder.map((h) => m[h] ?? '')),
    };
  } catch {
    return null;
  }
}

function parseOracleHtmlExport(text: string): OracleParsedTable | null {
  if (!/<table[\s>]/i.test(text)) return null;
  try {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const tables = Array.from(doc.querySelectorAll('table'));
    if (tables.length === 0) return null;
    const targetTable = tables.slice().sort(
      (a, b) => b.querySelectorAll('tr').length - a.querySelectorAll('tr').length
    )[0];
    const trList = Array.from(targetTable.querySelectorAll('tr'))
      .map((tr) =>
        Array.from(tr.querySelectorAll('th,td')).map((cell) =>
          (cell.textContent ?? '').replace(/\s+/g, ' ').trim()
        )
      )
      .filter((cells) => cells.some((c) => c.length > 0));

    if (trList.length < 2) return null;
    const maxCols = Math.max(...trList.map((r) => r.length));
    const headers = trList[0].map((h, i) => h || `COLUMN_${i + 1}`);
    while (headers.length < maxCols) headers.push(`COLUMN_${headers.length + 1}`);
    const rows = trList.slice(1).map((r) => {
      const padded = [...r];
      while (padded.length < headers.length) padded.push('');
      return padded.slice(0, headers.length);
    });
    return { format: 'html', headers, rows };
  } catch {
    return null;
  }
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(sampleLines: string[]): string | 'MULTISPACE' {
  const candidates = [',', '\t', '|', ';'];
  let bestDelim: string | 'MULTISPACE' = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((l) => parseDelimitedLine(l, delim).length);
    const freq = new Map<number, number>();
    for (const c of counts) {
      if (c >= 2) freq.set(c, (freq.get(c) ?? 0) + 1);
    }
    if (freq.size === 0) continue;
    let modalCols = 0;
    let modalHits = 0;
    for (const [cols, hits] of freq.entries()) {
      if (hits > modalHits || (hits === modalHits && cols > modalCols)) {
        modalCols = cols;
        modalHits = hits;
      }
    }
    const score = modalHits * 100 + modalCols;
    if (modalCols >= 2 && score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  if (bestScore > 0) return bestDelim;

  const multiSpaceCounts = sampleLines.map((l) => l.trim().split(/\s{2,}/).length);
  if (Math.max(...multiSpaceCounts) >= 2) {
    return 'MULTISPACE';
  }
  return ',';
}

const KNOWN_HEADER_SCORE_REGEX =
  /^(emp_?cpa|first_?name|middle_?name|last_?name|full_?name|sex_?code|gender|birth_?date|dob|hire_?date|contract_?date|nation_?id|department|dept|basic_?salary|salary|reference_?no|reference_?date|sort_?by_?name|remark|health_?status|marital_?status|current_?status|army_?type|rank_?id|rank|erken|education_?level|pension_?code|education_?type)$/i;

function normalizeHeaderToken(rawHeader: string): string {
  return rawHeader
    .replace(/[\uFEFF\u200B-\u200D]/g, '')
    .trim()
    .replace(/^[A-Za-z0-9_$#]+\./, '') // strip Oracle table alias prefix like E.RANK_ID
    .replace(/["'`\s.-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function findHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(10, rows.length - 1);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;
    let score = 0;
    for (const cell of row) {
      const tok = normalizeHeaderToken(cell);
      if (tok && KNOWN_HEADER_SCORE_REGEX.test(tok)) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  // Only advance past row 0 if a lower row clearly looks like an Oracle column header row (>= 3 known columns)
  if (bestIdx > 0 && bestScore >= 3) {
    return bestIdx;
  }
  return 0;
}

export function parseOracleExportText(
  rawInput: string,
  options?: { firstRowIsData?: boolean }
): OracleParsedTable | null {
  const cleaned = rawInput.replace(/^\uFEFF/, '').replace(/\u0000/g, '').trim();
  if (!cleaned) return null;

  if (/\bINSERT\s+INTO\b/i.test(cleaned)) {
    const sqlParsed = parseOracleSqlInserts(cleaned);
    if (sqlParsed && sqlParsed.rows.length > 0) return sqlParsed;
  }

  if (cleaned.startsWith('<')) {
    const htmlParsed = parseOracleHtmlExport(cleaned);
    if (htmlParsed && htmlParsed.rows.length > 0) return htmlParsed;
    const xmlParsed = parseOracleXmlExport(cleaned);
    if (xmlParsed && xmlParsed.rows.length > 0) return xmlParsed;
  }

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(
      (l) =>
        l.trim().length > 0 &&
        !/^[-=+\s|]+$/.test(l) &&
        !/^\d+\s+rows?\s+selected\.?$/i.test(l.trim()) &&
        !/^SQL>/i.test(l.trim())
    );

  if (rawLines.length === 0) return null;
  if (!options?.firstRowIsData && rawLines.length < 2) {
    const singleProbe = detectDelimiter([rawLines[0]]);
    const singleCells =
      singleProbe === 'MULTISPACE'
        ? rawLines[0].trim().split(/\s{2,}/)
        : parseDelimitedLine(rawLines[0], singleProbe);
    if (singleCells.length < 2) return null;
    return {
      format: singleProbe === '\t' ? 'tsv' : singleProbe === ',' ? 'csv' : 'delimited',
      delimiter: singleProbe,
      headers: singleCells.map((_, idx) => `COLUMN_${idx + 1}`),
      rows: [singleCells],
    };
  }

  const delimiter = detectDelimiter(rawLines.slice(0, Math.min(12, rawLines.length)));
  const parsedRows = rawLines.map((line) =>
    delimiter === 'MULTISPACE'
      ? line
          .trim()
          .split(/\s{2,}/)
          .map((c) => c.trim())
      : parseDelimitedLine(line, delimiter)
  );

  const maxCols = Math.max(...parsedRows.map((r) => r.length));
  if (maxCols < 2 && parsedRows[0].every((c) => !c.trim())) return null;

  const headerRowIdx = options?.firstRowIsData ? -1 : findHeaderRowIndex(parsedRows);
  const headers = options?.firstRowIsData
    ? Array.from({ length: maxCols }, (_, idx) => `COLUMN_${idx + 1}`)
    : parsedRows[headerRowIdx].map((h, idx) => h || `COLUMN_${idx + 1}`);
  while (headers.length < maxCols) headers.push(`COLUMN_${headers.length + 1}`);

  const sourceData = options?.firstRowIsData ? parsedRows : parsedRows.slice(headerRowIdx + 1);
  const dataRows = sourceData
    .filter((r) => r.some((cell) => cell.trim().length > 0))
    .map((r) => {
      const padded = [...r];
      while (padded.length < headers.length) padded.push('');
      return padded.slice(0, headers.length);
    });

  if (dataRows.length === 0) return null;

  return {
    format: delimiter === '\t' ? 'tsv' : delimiter === ',' ? 'csv' : 'delimited',
    delimiter,
    headers,
    rows: dataRows,
  };
}

function decodeTextBuffer(
  buf: ArrayBuffer,
  encodingMode: OracleEncodingMode = 'auto'
): string {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }

  if (encodingMode === 'utf-16le') {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (encodingMode === 'utf-16be') {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  if (encodingMode === 'utf-8') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (encodingMode === 'mojibake') {
    const raw = new TextDecoder('utf-8').decode(bytes);
    return repairUtf8Mojibake(raw, true);
  }

  // Detect BOM-less UTF-16LE / UTF-16BE (including Ethiopic U+1200..U+137F where high byte is 0x12/0x13)
  let zeroEven = 0;
  let zeroOdd = 0;
  let ethEven = 0;
  let ethOdd = 0;
  const checkLen = Math.min(bytes.length, 800);
  for (let i = 0; i < checkLen; i++) {
    const b = bytes[i];
    if (b === 0) {
      if (i % 2 === 0) zeroEven++;
      else zeroOdd++;
    } else if (b === 0x12 || b === 0x13) {
      if (i % 2 === 0) ethEven++;
      else ethOdd++;
    }
  }
  const leScore = zeroOdd + ethOdd;
  const beScore = zeroEven + ethEven;
  if ((zeroOdd > 4 && zeroOdd > zeroEven * 3) || (leScore > checkLen / 5 && zeroEven === 0)) {
    const candidate = new TextDecoder('utf-16le').decode(bytes);
    if (/[\u1200-\u137F]/.test(candidate) || zeroOdd > checkLen / 5) {
      return candidate;
    }
  }
  if ((zeroEven > 4 && zeroEven > zeroOdd * 3) || (beScore > checkLen / 5 && zeroOdd === 0)) {
    const candidate = new TextDecoder('utf-16be').decode(bytes);
    if (/[\u1200-\u137F]/.test(candidate) || zeroEven > checkLen / 5) {
      return candidate;
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Preserve valid UTF-8 Ethiopic sequences even if a few stray bytes exist
    const permissiveUtf8 = new TextDecoder('utf-8').decode(bytes);
    if (/[\u1200-\u137F]/.test(permissiveUtf8)) {
      return permissiveUtf8;
    }
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export async function parseOracleUploadedFile(
  file: File,
  options?: { firstRowIsData?: boolean; encodingMode?: OracleEncodingMode }
): Promise<{ textPreview: string; parsed: OracleParsedTable | null }> {
  const lowerName = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  const encodingMode = options?.encodingMode ?? 'auto';
  const forceMojibake = encodingMode === 'mojibake';

  if (/\.(xlsx|xls|xlsm|xlsb|ods)$/i.test(lowerName)) {
    // Many Oracle Reports / SQL Developer / APEX ".xls" exports are actually UTF-8/UTF-16 HTML or XML!
    const headBytes = new Uint8Array(buf.slice(0, 512));
    const isZip = headBytes[0] === 0x50 && headBytes[1] === 0x4b;
    const isOle2 = headBytes[0] === 0xd0 && headBytes[1] === 0xcf && headBytes[2] === 0x11 && headBytes[3] === 0xe0;

    if (!isZip && !isOle2) {
      const textHead = decodeTextBuffer(buf.slice(0, 1024), encodingMode).trimStart().toLowerCase();
      if (
        textHead.startsWith('<html') ||
        textHead.startsWith('<!doctype') ||
        textHead.startsWith('<table') ||
        textHead.startsWith('<meta') ||
        textHead.startsWith('<?xml') ||
        textHead.startsWith('<rowset') ||
        textHead.startsWith('<results')
      ) {
        const htmlOrXml = decodeOracleUnicodeAndEntities(
          decodeTextBuffer(buf, encodingMode),
          forceMojibake
        );
        return {
          textPreview: htmlOrXml,
          parsed: parseOracleExportText(htmlOrXml, options),
        };
      }
    }

    try {
      const workbook = XLSX.read(buf, { type: 'array', cellDates: true, codepage: 65001 });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) return { textPreview: '', parsed: null };
      const sheet = workbook.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: '',
        dateNF: 'yyyy-mm-dd',
      });
      const nonEmptyRows = matrix
        .map((r) =>
          Array.isArray(r)
            ? r.map((cell) =>
                decodeOracleUnicodeAndEntities(String(cell ?? '').trim(), forceMojibake)
              )
            : []
        )
        .filter((r) => r.some((c) => c.length > 0));

      if (nonEmptyRows.length === 0) return { textPreview: '', parsed: null };

      const maxCols = Math.max(...nonEmptyRows.map((r) => r.length));
      const useHeaderless = options?.firstRowIsData || nonEmptyRows.length === 1;
      const excelHeaderIdx = useHeaderless ? -1 : findHeaderRowIndex(nonEmptyRows);
      const headers = useHeaderless
        ? Array.from({ length: maxCols }, (_, idx) => `COLUMN_${idx + 1}`)
        : nonEmptyRows[excelHeaderIdx].map((h, idx) => h || `COLUMN_${idx + 1}`);
      while (headers.length < maxCols) headers.push(`COLUMN_${headers.length + 1}`);

      const rows = (useHeaderless ? nonEmptyRows : nonEmptyRows.slice(excelHeaderIdx + 1)).map((r) => {
        const padded = [...r];
        while (padded.length < headers.length) padded.push('');
        return padded.slice(0, headers.length);
      });

      const csvPreview = [headers, ...rows]
        .slice(0, 60)
        .map((r) =>
          r
            .map((cell) =>
              /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
            )
            .join(',')
        )
        .join('\n');

      return {
        textPreview: csvPreview,
        parsed: {
          format: 'excel',
          tableName: firstSheetName,
          headers,
          rows,
        },
      };
    } catch {
      const fallbackText = decodeOracleUnicodeAndEntities(
        decodeTextBuffer(buf, encodingMode),
        forceMojibake
      );
      return {
        textPreview: fallbackText,
        parsed: parseOracleExportText(fallbackText, options),
      };
    }
  }

  const decoded = decodeOracleUnicodeAndEntities(
    decodeTextBuffer(buf, encodingMode),
    forceMojibake
  );
  return {
    textPreview: decoded,
    parsed: parseOracleExportText(decoded, options),
  };
}

export function autoGuessOracleColumnMapping(headers: string[]): Record<number, OracleTargetField> {
  const mapping: Record<number, OracleTargetField> = {};
  const used = new Set<OracleTargetField>();

  const strictRules: [OracleTargetField, RegExp][] = [
    ['militaryId', /^(emp_?cpa|mil(itary)?_?(id|no|code)|emp_?(id|no|code)|service_?(id|no)|contract_?(id|no)|id_?no|empno|መለያ|ወታደራዊ)$/i],
    ['firstName', /^(first_?name|f_?name|fname|given_?name|ስም)$/i],
    ['middleName', /^(middle_?name|m_?name|mname|father_?name|የአባት_?ስም)$/i],
    ['lastName', /^(last_?name|l_?name|lname|surname|gf_?name|grand_?father_?name|የአያት_?ስም)$/i],
    ['sortByName', /^(sort_?by_?name|sort_?name)$/i],
    ['fullNameAm', /^(full_?name(_?am)?|emp_?name|member_?name|candidate_?name|staff_?name|person_?name|name(_?am)?|ሙሉ_?ስም)$/i],
    ['fullNameEn', /^(full_?name_?en|name_?en|eng(lish)?_?name)$/i],
    ['gender', /^(sex_?code|gender|sex|ጾታ)$/i],
    ['birthDate', /^(birth_?date|dob|date_?of_?birth|bdate|b_?date|ልደት|የትውልድ_?ዘመን)$/i],
    ['contractDate', /^(hire_?date|contract_?date|oath_?date|enlist_?date|start_?date|join_?date|service_?start|rec_?date|ውል|ቅጥር_?ቀን|የቅጥር_?ዘመን|ቃለመሃላ)$/i],
    ['currentRankDate', /^(current_?rank_?date|rank_?date|rank_?attained_?date|promo(tion)?_?date|effective_?rank_?date|ማዕረግ_?ያገኘበት_?ቀን|አሁን_?የያዘውን_?ማዕረግ_?ያገኘበት_?ቀን)$/i],
    ['nationId', /^(nation_?id|nation_?code|nationality|nationality_?id|ዜግነት)$/i],
    ['commandOrUnit', /^(department|dept(_?id|_?name|_?code)?|command|unit(_?name|_?code)?|org_?unit|brigade|division|ዕዝ|ክፍል)$/i],
    ['armyType', /^(army_?type|branch|force_?type|corps_?type)$/i],
    ['rankAm', /^(rank_?id|rank_?no|rank_?desc|rank_?title|rank(_?am|_?en|_?name|_?code)?|mil(itary)?_?rank|emp_?rank|current_?rank|title_?rank|maereg|ማዕረግ|የማዕረግ(_?መለያ)?)$/i],
    ['erken', /^(erken|step|salary_?step|increment|ዕርከን)$/i],
    ['baseSalaryETB', /^(basic_?sal(ary)?|base_?sal(ary)?|salary|sal|base_?pay|gross_?pay|ደመወዝ)$/i],
    ['dutyAllowanceETB', /^(allowance|duty_?allowance|አበል)$/i],
    ['pensionCode', /^(pension_?code|pension_?id|pension_?no|ጡረታ_?መለያ)$/i],
    ['referenceNo', /^(reference_?no|ref_?no|ref_?num|letter_?no|doc_?no|የማጣቀሻ_?ቁጥር)$/i],
    ['referenceDate', /^(reference_?date|ref_?date|letter_?date|የማጣቀሻ_?ቀን)$/i],
    ['healthStatus', /^(health_?status|medical_?status|fitness|med_?cat|ጤና)$/i],
    ['maritalStatus', /^(marital_?status|marriage|ጋብቻ)$/i],
    ['status', /^(current_?status|status|emp_?status|contract_?status|state|ሁኔታ)$/i],
    ['educationAm', /^(education_?level|edu_?level|edu(cation)?|qualification|degree|acad(emic)?|ትምህርት_?ደረጃ|ትምህርት)$/i],
    ['educationType', /^(education_?type|edu_?type|field_?of_?study|major|specialty|የትምህርት_?ዓይነት)$/i],
    ['remark', /^(remark|remarks|note|notes|comment|comments|ምርመራ|ማስታወሻ)$/i],
    ['positionAm', /^(position|job_?title|billet|role|occupation|የስራ_?መደብ|መደብ)$/i],
    ['regionAm', /^(region|kilil|state|ክልል)$/i],
    ['zoneAm', /^(zone|zoba|ዞን)$/i],
    ['woredaAm', /^(woreda|district|ወረዳ)$/i],
    ['kebeleAm', /^(kebele|ቀበሌ)$/i],
    ['phone', /^(phone|mobile|tel(ephone)?|cell|ስልክ)$/i],
    ['nationalId', /^(fayda(_?id)?|national_?id|nid|ssn|tin|ፋይዳ)$/i],
    ['bankAccount', /^(bank(_?acc(ount)?)?|cbe|account_?no|ባንክ)$/i],
  ];

  const normalizedHeaders = headers.map((rawHeader) => normalizeHeaderToken(rawHeader));

  // Pass 1: Strict exact-token matches (so GRADE never steals rankAm before RANK_ID)
  normalizedHeaders.forEach((clean, idx) => {
    let matched: OracleTargetField = 'ignore';
    for (const [field, regex] of strictRules) {
      if (!used.has(field) && regex.test(clean)) {
        matched = field;
        used.add(field);
        break;
      }
    }
    mapping[idx] = matched;
  });

  // Pass 2: Flexible substring fallbacks for unmatched columns
  normalizedHeaders.forEach((clean, idx) => {
    if (mapping[idx] !== 'ignore') return;
    const lower = clean.toLowerCase();
    let matched: OracleTargetField = 'ignore';

    if (
      !used.has('rankAm') &&
      ((lower.includes('rank') && !lower.includes('date') && !lower.includes('year')) ||
        lower === 'grade' ||
        lower === 'pay_grade')
    ) {
      matched = 'rankAm';
    } else if (
      !used.has('fullNameAm') &&
      lower.includes('name') &&
      !lower.includes('sort') &&
      !lower.includes('en') &&
      !lower.includes('unit') &&
      !lower.includes('dept')
    ) {
      matched = 'fullNameAm';
    } else if (
      !used.has('contractDate') &&
      !lower.includes('ref') &&
      !lower.includes('birth') &&
      (lower.includes('contract') || lower.includes('hire') || lower.includes('oath') || lower.includes('enlist'))
    ) {
      matched = 'contractDate';
    } else if (
      !used.has('militaryId') &&
      !lower.includes('nation') &&
      !lower.includes('rank') &&
      (lower.includes('cpa') || lower.includes('mil') || lower.includes('empno') || lower.includes('emp_id') || lower === 'id')
    ) {
      matched = 'militaryId';
    }

    if (matched !== 'ignore') {
      used.add(matched);
      mapping[idx] = matched;
    }
  });

  return mapping;
}

export function normalizeOracleDateToIso(
  rawDate: string,
  calendarMode: OracleCalendarMode,
  fallbackIso: string
): { iso: string; ok: boolean } {
  const s = rawDate.trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?.*$/, '');
  if (!s) return { iso: fallbackIso, ok: false };

  let year = 0;
  let month = 0;
  let day = 0;

  // 1) YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    year = Number(m[1]);
    month = Number(m[2]);
    day = Number(m[3]);
  }

  // 2) DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  if (!year) {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (m) {
      const p1 = Number(m[1]);
      const p2 = Number(m[2]);
      year = Number(m[3]);
      if (p2 > 12 && p1 <= 12) {
        month = p1;
        day = p2;
      } else {
        day = p1;
        month = p2;
      }
    }
  }

  // 3) DD/MM/YY or MM/DD/YY
  if (!year) {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
    if (m) {
      const p1 = Number(m[1]);
      const p2 = Number(m[2]);
      const yNum = Number(m[3]);
      year = yNum <= 35 ? 2000 + yNum : 1900 + yNum;
      if (p2 > 12 && p1 <= 12) {
        month = p1;
        day = p2;
      } else {
        day = p1;
        month = p2;
      }
    }
  }

  // 4) Oracle NLS default: DD-MON-YY or DD-MON-YYYY
  if (!year) {
    m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,4})[-\s](\d{2,4})$/);
    if (m) {
      day = Number(m[1]);
      month = ORACLE_MONTH_MAP[m[2].toUpperCase()] ?? 0;
      const yNum = Number(m[3]);
      year = m[3].length === 2 ? (yNum <= 35 ? 2000 + yNum : 1900 + yNum) : yNum;
    }
  }

  if (!year || month < 1 || month > 13 || day < 1 || day > 31) {
    return { iso: fallbackIso, ok: false };
  }

  if (calendarMode === 'ethiopian') {
    const safeDay = month === 13 ? Math.min(day, 6) : Math.min(day, 30);
    return {
      iso: ethiopicToIso({ year, month, day: safeDay }),
      ok: true,
    };
  }

  if (month > 12) return { iso: fallbackIso, ok: false };
  return {
    iso: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    ok: true,
  };
}

export function resolveRank(
  rawRank: string,
  rankOverrides?: Record<string, string>,
  encodingMode: OracleEncodingMode = 'auto',
  fallbackRankCode = 'PVT'
): { code: string; am: string; en: string; matchedKnown: boolean } {
  let rawTrimmed = decodeOracleUnicodeAndEntities(
    rawRank.trim(),
    encodingMode === 'mojibake'
  );
  if (encodingMode === 'vg2000') {
    rawTrimmed = convertLegacyVg2000ToUnicode(rawTrimmed);
  }
  const clean = rawTrimmed.toLowerCase();

  // 1) Check user explicit RANK_ID override first (exact or normalized)
  const overrideTarget = rankOverrides?.[rawTrimmed] ?? rankOverrides?.[rawRank.trim()];
  if (overrideTarget) {
    const byOverride =
      ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === overrideTarget) ||
      ENDF_ORG_RANK_LADDER.find((l) => l.labelAm === overrideTarget);
    if (byOverride) {
      if ('fullAm' in byOverride) {
        return {
          code: byOverride.code,
          am: byOverride.fullAm,
          en: byOverride.rankEn,
          matchedKnown: true,
        };
      }
      return {
        code: byOverride.retirementCode,
        am: byOverride.labelAm,
        en: byOverride.labelEn,
        matchedKnown: true,
      };
    }
  }

  // Extra Ethiopian military short abbreviations commonly stored in Oracle HR RANK_ID
  const extraAliasMap: Record<string, string> = {
    'ወ/ር': 'PVT',
    'መ/ወ': 'PVT',
    'መ/ወታደር': 'PVT',
    'ም/አ': 'LCPL',
    'አ/አ': 'CPL',
    'ሃ/አ': 'SGT',
    'ሐ/አ': 'SGT',
    'ም/መ/አ': '2LT',
    'መ/አ': '1LT',
    'ሻ/ል': 'CPT',
    'ሻ/ቃ': 'MAJ',
    'ሌ/ኮ': 'LTC',
    'ከ/ሎ': 'COL',
    'ኮ/ል': 'COL',
    'ብ/ጀ': 'BG',
    'ብ/ጄ': 'BG',
    'ሜ/ጀ': 'MG',
    'ሜ/ጄ': 'MG',
    'ሌ/ጀ': 'LG',
    'ሌ/ጄ': 'LG',
    'ጀ/ል': 'GEN',
    'ጄ/ል': 'GEN',
  };

  if (clean) {
    const aliasedCode = extraAliasMap[clean];
    if (aliasedCode) {
      const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === aliasedCode);
      if (rule) {
        return {
          code: rule.code,
          am: rule.fullAm,
          en: rule.rankEn,
          matchedKnown: true,
        };
      }
    }

    // 2) Exact match across ENDF_RANK_RETIREMENT_RULES
    const exactRetirement = ENDF_RANK_RETIREMENT_RULES.find(
      (r) =>
        r.code.toLowerCase() === clean ||
        r.fullAm.toLowerCase() === clean ||
        r.shortAm.toLowerCase() === clean ||
        r.rankEn.toLowerCase() === clean ||
        r.aliases.some((al) => al.toLowerCase() === clean)
    );
    if (exactRetirement) {
      return {
        code: exactRetirement.code,
        am: exactRetirement.fullAm,
        en: exactRetirement.rankEn,
        matchedKnown: true,
      };
    }

    // 3) Exact match across extended ENDF_ORG_RANK_LADDER (includes NCO/Warrant ranks)
    const exactLadder = ENDF_ORG_RANK_LADDER.find(
      (l) =>
        l.labelAm.toLowerCase() === clean ||
        l.labelEn.toLowerCase() === clean ||
        l.tokens.some((tok) => tok.toLowerCase() === clean)
    );
    if (exactLadder) {
      return {
        code: exactLadder.retirementCode,
        am: exactLadder.labelAm,
        en: exactLadder.labelEn,
        matchedKnown: true,
      };
    }

    // 4) Safe partial match ONLY if input string is >= 4 chars (prevents collapsing short/numeric IDs)
    if (clean.length >= 4 && !/^\?+$/.test(clean)) {
      const partialLadder = ENDF_ORG_RANK_LADDER.find(
        (l) =>
          l.labelAm.toLowerCase().includes(clean) ||
          l.labelEn.toLowerCase().includes(clean) ||
          l.tokens.some((tok) => tok.length >= 4 && tok.toLowerCase() === clean)
      );
      if (partialLadder) {
        return {
          code: partialLadder.retirementCode,
          am: partialLadder.labelAm,
          en: partialLadder.labelEn,
          matchedKnown: true,
        };
      }
    }

    // 5) Preserve raw RANK_ID / corrupted rank cleanly instead of overwriting everyone to Private
    if (/^\?+$/.test(clean)) {
      return {
        code: 'UNK',
        am: `${rawTrimmed} (ያልተነበበ ማዕረግ)`,
        en: `${rawTrimmed} (Corrupted Rank)`,
        matchedKnown: false,
      };
    }

    const label = /^\d+$/.test(rawTrimmed) ? `RANK_ID #${rawTrimmed}` : rawTrimmed;
    return {
      code: /^\d+$/.test(rawTrimmed) ? `R${rawTrimmed}` : rawTrimmed.slice(0, 8).toUpperCase(),
      am: label,
      en: label,
      matchedKnown: false,
    };
  }

  const fallbackRule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === fallbackRankCode);
  if (fallbackRule) {
    return {
      code: fallbackRule.code,
      am: fallbackRule.fullAm,
      en: fallbackRule.rankEn,
      matchedKnown: false,
    };
  }
  return { code: 'PVT', am: 'መሰረታዊ ወታደር', en: 'Private', matchedKnown: false };
}

export function buildAutoNumericRankOverrides(rawValues: string[]): Record<string, string> {
  const numericEntries = rawValues
    .map((v) => v.trim())
    .filter((v) => /^\d+$/.test(v));
  const uniqueSorted = Array.from(new Set(numericEntries)).sort(
    (a, b) => Number(a) - Number(b)
  );
  const out: Record<string, string> = {};
  uniqueSorted.forEach((raw, idx) => {
    const rule = ENDF_RANK_RETIREMENT_RULES[idx];
    if (rule) {
      out[raw] = rule.code;
    }
  });
  return out;
}

function resolveOrgUnit(rawUnit: string, armyTypeRaw: string, orgUnits: OrgUnit[], defaultUnitId: string): OrgUnit {
  const clean = rawUnit.trim().toLowerCase();
  if (clean) {
    const byExact = orgUnits.find(
      (u) =>
        u.code.toLowerCase() === clean ||
        u.id.toLowerCase() === clean ||
        u.nameAm.toLowerCase() === clean ||
        u.nameEn.toLowerCase() === clean
    );
    if (byExact) return byExact;

    const byPartial = orgUnits.find(
      (u) =>
        u.nameAm.toLowerCase().includes(clean) ||
        u.nameEn.toLowerCase().includes(clean) ||
        clean.includes(u.nameAm.toLowerCase()) ||
        clean.includes(u.nameEn.toLowerCase())
    );
    if (byPartial) return byPartial;
  }

  // Try matching ARMY_TYPE (e.g. Air Force / Navy / Republican Guard / Special Operations)
  const armyClean = armyTypeRaw.trim().toLowerCase();
  if (armyClean) {
    const byArmy = orgUnits.find(
      (u) =>
        u.level === 'Command' &&
        (u.nameAm.toLowerCase().includes(armyClean) ||
          u.nameEn.toLowerCase().includes(armyClean) ||
          u.code.toLowerCase() === armyClean)
    );
    if (byArmy) return byArmy;
  }

  return orgUnits.find((u) => u.id === defaultUnitId) ?? orgUnits[0];
}

function normalizeGender(raw: string): 'M' | 'F' {
  const clean = raw.trim().toLowerCase();
  if (clean.startsWith('f') || clean.startsWith('ሴ') || clean === '2' || clean === '02') return 'F';
  return 'M';
}

function normalizeFitnessCategory(raw: string): PersonnelRecord['fitnessCategory'] {
  const clean = raw.trim().toUpperCase();
  if (clean === 'A2' || clean.includes('A2')) return 'A2';
  if (clean === 'B1' || clean.includes('B1') || clean.includes('B')) return 'B1';
  if (clean === 'C' || clean.includes('LIMITED') || clean.includes('INJUR') || clean.includes('ጉዳት')) return 'C';
  return 'A1';
}

function normalizeStatus(raw: string): PersonnelRecord['status'] {
  const clean = raw.trim().toLowerCase();
  if (clean.includes('train') || clean.includes('ስልጠና')) return 'Training';
  if (clean.includes('leave') || clean.includes('ፈቃድ')) return 'On Leave';
  if (clean.includes('deploy') || clean.includes('ግዳጅ')) return 'Deployed';
  if (clean.includes('retire') || clean.includes('ጡረታ')) return 'Retired';
  if (clean.includes('discharg') || clean.includes('ሰናብት') || clean.includes('terminat')) return 'Discharged';
  return 'Active';
}

export function prepareOracleImportRows({
  parsed,
  mapping,
  calendarMode,
  encodingMode = 'auto',
  orgUnits,
  defaultUnitId,
  existingMilitaryIds,
  rankOverrides,
  fallbackRankCode = 'PVT',
}: {
  parsed: OracleParsedTable;
  mapping: Record<number, OracleTargetField>;
  calendarMode: OracleCalendarMode;
  encodingMode?: OracleEncodingMode;
  orgUnits: OrgUnit[];
  defaultUnitId: string;
  existingMilitaryIds: Set<string>;
  rankOverrides?: Record<string, string>;
  fallbackRankCode?: string;
}): OracleImportPreparedRow[] {
  const fieldCols = new Map<OracleTargetField, number[]>();
  Object.entries(mapping).forEach(([colIdxStr, field]) => {
    if (field !== 'ignore') {
      const list = fieldCols.get(field) ?? [];
      list.push(Number(colIdxStr));
      fieldCols.set(field, list);
    }
  });
  const hasRankColumnMapped = (fieldCols.get('rankAm')?.length ?? 0) > 0;

  const vg2TargetFields = new Set<OracleTargetField>([
    'firstName',
    'middleName',
    'lastName',
    'fullNameAm',
    'rankAm',
    'educationAm',
    'educationType',
    'remark',
    'positionAm',
    'regionAm',
    'zoneAm',
    'woredaAm',
    'kebeleAm',
  ]);

  const getCell = (row: string[], field: OracleTargetField): string => {
    const cols = fieldCols.get(field);
    if (!cols || cols.length === 0) return '';
    return cols
      .map((c) => {
        let val = decodeOracleUnicodeAndEntities(
          (row[c] ?? '').trim(),
          encodingMode === 'mojibake'
        );
        if (encodingMode === 'vg2000' && vg2TargetFields.has(field)) {
          val = convertLegacyVg2000ToUnicode(val);
        }
        return val;
      })
      .filter(Boolean)
      .join(' ');
  };

  return parsed.rows.map((row, idx) => {
    const warnings: string[] = [];
    const militaryId = getCell(row, 'militaryId');
    const combinedSplitName = [
      getCell(row, 'firstName'),
      getCell(row, 'middleName'),
      getCell(row, 'lastName'),
    ]
      .filter(Boolean)
      .join(' ');
    const fullNameAmRaw = getCell(row, 'fullNameAm') || combinedSplitName || getCell(row, 'sortByName');
    const fullNameEnRaw = getCell(row, 'fullNameEn');
    const fullNameAm = fullNameAmRaw || fullNameEnRaw;
    const fullNameEn = fullNameEnRaw || fullNameAmRaw;

    if (!fullNameAm) {
      warnings.push('ስም አልተገኘም (Map FIRST_NAME / FULL_NAME)');
    } else if (/\?{2,}|\uFFFD/.test(fullNameAm)) {
      warnings.push('ስሙ ??? ሆኗል (በOracle ASCIISTR ወይም AL32UTF8 Export ያድርጉ)');
    }
    if (militaryId && existingMilitaryIds.has(militaryId.toLowerCase())) {
      warnings.push('መለያ ቁጥር ቀድሞ አለ (Duplicate ID)');
    }

    const birthRaw = getCell(row, 'birthDate');
    const birthParsed = normalizeOracleDateToIso(birthRaw, calendarMode, '1999-01-15');
    if (birthRaw && !birthParsed.ok) warnings.push(`Birth date: ${birthRaw}`);

    const contractRaw = getCell(row, 'contractDate');
    const todayIso = new Date().toISOString().slice(0, 10);
    const contractParsed = normalizeOracleDateToIso(contractRaw, calendarMode, todayIso);
    if (contractRaw && !contractParsed.ok) warnings.push(`Hire date: ${contractRaw}`);

    const refDateRaw = getCell(row, 'referenceDate');
    const refDateParsed = normalizeOracleDateToIso(refDateRaw, calendarMode, contractParsed.iso);

    const currRankDateRaw = getCell(row, 'currentRankDate');
    const currRankDateParsed = normalizeOracleDateToIso(currRankDateRaw, calendarMode, contractParsed.iso);
    if (currRankDateRaw && !currRankDateParsed.ok) warnings.push(`Rank date: ${currRankDateRaw}`);

    const rankRaw = getCell(row, 'rankAm');
    const rank = resolveRank(rankRaw, rankOverrides, encodingMode, fallbackRankCode);
    if (!hasRankColumnMapped) {
      warnings.push('RANK_ID አምድ አልተመረጠም');
    } else if (!rankRaw) {
      warnings.push('RANK_ID ባዶ ነው');
    } else if (/\?{2,}|\uFFFD/.test(rankRaw) && !rank.matchedKnown) {
      warnings.push('ማዕረጉ ??? ሆኗል');
    }
    const armyType = getCell(row, 'armyType');
    const deptRaw = getCell(row, 'commandOrUnit');
    const unit = resolveOrgUnit(deptRaw, armyType, orgUnits, defaultUnitId);

    const salaryNum = Number(getCell(row, 'baseSalaryETB').replace(/[^\d.]/g, '')) || 8500;
    const allowanceNum = Number(getCell(row, 'dutyAllowanceETB').replace(/[^\d.]/g, '')) || 2200;

    const eduLevel = getCell(row, 'educationAm');
    const eduType = getCell(row, 'educationType');
    const combinedEdu = [eduLevel, eduType].filter(Boolean).join(' · ') || '12ኛ ክፍል / ዲፕሎማ';

    const healthRaw = getCell(row, 'healthStatus');
    const currentStatusRaw = getCell(row, 'status');

    return {
      rowIndex: idx + 1,
      militaryId,
      fullNameAm,
      fullNameEn,
      gender: normalizeGender(getCell(row, 'gender')),
      birthDateIso: birthParsed.iso,
      contractDateIso: contractParsed.iso,
      currentRankDateIso:
        currRankDateRaw && currRankDateParsed.ok
          ? currRankDateParsed.iso
          : refDateRaw && refDateParsed.ok
          ? refDateParsed.iso
          : '',
      nationId: getCell(row, 'nationId'),
      rankCode: rank.code,
      rankAm: rank.am,
      rankEn: rank.en,
      rankIdRaw: rankRaw,
      unitId: unit.id,
      unitNameAm: deptRaw || unit.nameAm,
      unitNameEn: unit.nameEn,
      commandAm: unit.nameAm,
      commandEn: unit.nameEn,
      armyType,
      positionAm: getCell(row, 'positionAm') || deptRaw || 'የውል አባል (Oracle 10g)',
      regionAm: getCell(row, 'regionAm') || 'አዲስ አበባ',
      zoneAm: getCell(row, 'zoneAm'),
      woredaAm: getCell(row, 'woredaAm'),
      kebeleAm: getCell(row, 'kebeleAm'),
      educationAm: combinedEdu,
      educationType: eduType,
      phone: getCell(row, 'phone') || '+251-911-000000',
      nationalId: getCell(row, 'nationalId'),
      bankAccount: getCell(row, 'bankAccount'),
      baseSalaryETB: salaryNum,
      dutyAllowanceETB: allowanceNum,
      erken: getCell(row, 'erken'),
      pensionCode: getCell(row, 'pensionCode'),
      referenceNo: getCell(row, 'referenceNo'),
      referenceDateIso: refDateRaw && refDateParsed.ok ? refDateParsed.iso : '',
      sortByName: getCell(row, 'sortByName'),
      healthStatusRaw: healthRaw,
      fitnessCategory: normalizeFitnessCategory(healthRaw),
      maritalStatus: getCell(row, 'maritalStatus'),
      currentStatusRaw,
      status: normalizeStatus(currentStatusRaw),
      remark: getCell(row, 'remark'),
      warnings,
      valid: Boolean(fullNameAm),
    };
  });
}

export const ORACLE_10G_SAMPLE_SQL = `-- Sample Oracle 10g Contract Table Export Matching Your Exact Columns
INSERT INTO EMP_CONTRACT_TBL (EMP_CPA, FIRST_NAME, MIDDLE_NAME, LAST_NAME, SEX_CODE, BIRTHDATE, HIRE_DATE, NATION_ID, DEPARTMENT, BASIC_SALARY, REFERENCE_NO, REFERENCE_DATE, SORT_BY_NAME, REMARK, HEALTH_STATUS, MARITAL_STATUS, CURRENT_STATUS, ARMY_TYPE, RANK_ID, ERKEN, EDUCATION_LEVEL, PENSION_CODE, EDUCATION_TYPE)
VALUES ('00084218', 'ዳዊት', 'ተስፋዬ', 'በቀለ', 'M', TO_DATE('12/05/1994', 'DD/MM/YYYY'), TO_DATE('15/09/2018', 'DD/MM/YYYY'), 'ETH', 'CMD-N01', 8500, 'REF-2018-041', TO_DATE('15/09/2018', 'DD/MM/YYYY'), 'DAWIT TESFAYE', 'የቅጥር ውል ተፈርሟል', 'A1', 'Single', 'Active', 'Ground Force', 'መሰረታዊ ወታደር', '01', '12ኛ ክፍል', 'PEN-84218', 'General');

INSERT INTO EMP_CONTRACT_TBL (EMP_CPA, FIRST_NAME, MIDDLE_NAME, LAST_NAME, SEX_CODE, BIRTHDATE, HIRE_DATE, NATION_ID, DEPARTMENT, BASIC_SALARY, REFERENCE_NO, REFERENCE_DATE, SORT_BY_NAME, REMARK, HEALTH_STATUS, MARITAL_STATUS, CURRENT_STATUS, ARMY_TYPE, RANK_ID, ERKEN, EDUCATION_LEVEL, PENSION_CODE, EDUCATION_TYPE)
VALUES ('00084219', 'ትዕግስት', 'አለሙ', 'ታደሰ', 'F', TO_DATE('20/08/1996', 'DD/MM/YYYY'), TO_DATE('01/10/2018', 'DD/MM/YYYY'), 'ETH', 'CMD-AF4', 11200, 'REF-2018-092', TO_DATE('01/10/2018', 'DD/MM/YYYY'), 'TIGIST ALEMU', 'የአየር መከላከያ ምደባ', 'A1', 'Married', 'Active', 'Air Force', 'ምክትል አስር አለቃ', '02', 'BSc ዲግሪ', 'PEN-84219', 'Engineering');`;

export const ORACLE_10G_CSV_TEMPLATE = [
  'EMP_CPA,FIRST_NAME,MIDDLE_NAME,LAST_NAME,SEX_CODE,BIRTHDATE,HIRE_DATE,NATION_ID,DEPARTMENT,BASIC_SALARY,REFERENCE_NO,REFERENCE_DATE,SORT_BY_NAME,REMARK,HEALTH_STATUS,MARITAL_STATUS,CURRENT_STATUS,ARMY_TYPE,RANK_ID,ERKEN,EDUCATION_LEVEL,PENSION_CODE,EDUCATION_TYPE',
  '00084218,ዳዊት,ተስፋዬ,በቀለ,M,1994-05-12,2018-09-15,ETH,CMD-N01,8500,REF-2018-041,2018-09-15,DAWIT TESFAYE BEKELE,የቅጥር ውል,A1,Single,Active,Ground Force,መሰረታዊ ወታደር,01,12ኛ ክፍል,PEN-84218,General',
  '00084219,ትዕግስት,አለሙ,ታደሰ,F,1996-08-20,2018-10-01,ETH,CMD-AF4,11200,REF-2018-092,2018-10-01,TIGIST ALEMU TADESSE,የአየር መከላከያ,A1,Married,Active,Air Force,ምክትል አስር አለቃ,02,BSc ዲግሪ,PEN-84219,Engineering',
].join('\n');

export const ORACLE_10G_SQLPLUS_SCRIPT = `SET ECHO OFF
SET FEEDBACK OFF
SET HEADING ON
SET PAGESIZE 0
SET LINESIZE 4000
SET TRIMSPOOL ON
SET COLSEP ','
SPOOL C:\\emp_cpa_contracts_oracle10g.csv
SELECT EMP_CPA, FIRST_NAME, MIDDLE_NAME, LAST_NAME, SEX_CODE,
       TO_CHAR(BIRTHDATE, 'YYYY-MM-DD') AS BIRTHDATE,
       TO_CHAR(HIRE_DATE, 'YYYY-MM-DD') AS HIRE_DATE,
       NATION_ID, DEPARTMENT, BASIC_SALARY, REFERENCE_NO,
       TO_CHAR(REFERENCE_DATE, 'YYYY-MM-DD') AS REFERENCE_DATE,
       SORT_BY_NAME, REMARK, HEALTH_STATUS, MARITAL_STATUS,
       CURRENT_STATUS, ARMY_TYPE, RANK_ID, ERKEN,
       EDUCATION_LEVEL, PENSION_CODE, EDUCATION_TYPE
FROM YOUR_TABLE_NAME;
SPOOL OFF`;

export const ORACLE_10G_ASCIISTR_SQL = `-- VisualGeez Unicode (Oracle 10g) -> Lossless ASCIISTR Export (Zero ???? guarantee)
SELECT EMP_CPA,
       ASCIISTR(FIRST_NAME) AS FIRST_NAME,
       ASCIISTR(MIDDLE_NAME) AS MIDDLE_NAME,
       ASCIISTR(LAST_NAME) AS LAST_NAME,
       SEX_CODE,
       TO_CHAR(BIRTHDATE, 'YYYY-MM-DD') AS BIRTHDATE,
       TO_CHAR(HIRE_DATE, 'YYYY-MM-DD') AS HIRE_DATE,
       NATION_ID,
       ASCIISTR(DEPARTMENT) AS DEPARTMENT,
       BASIC_SALARY, REFERENCE_NO,
       TO_CHAR(REFERENCE_DATE, 'YYYY-MM-DD') AS REFERENCE_DATE,
       SORT_BY_NAME,
       ASCIISTR(REMARK) AS REMARK,
       HEALTH_STATUS, MARITAL_STATUS, CURRENT_STATUS,
       ASCIISTR(ARMY_TYPE) AS ARMY_TYPE,
       ASCIISTR(RANK_ID) AS RANK_ID,
       ERKEN,
       ASCIISTR(EDUCATION_LEVEL) AS EDUCATION_LEVEL,
       PENSION_CODE,
       ASCIISTR(EDUCATION_TYPE) AS EDUCATION_TYPE
FROM YOUR_TABLE_NAME;`;
