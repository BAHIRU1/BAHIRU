export interface EthiopicDate {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..6 for month 13)
}

export const ETHIOPIC_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን',
];

export const ETHIOPIC_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miyazya',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
];

const ETHIOPIC_EPOCH = 1723856;

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function jdnToEthiopic(jdn: number): EthiopicDate {
  const r = (jdn - ETHIOPIC_EPOCH) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - ETHIOPIC_EPOCH) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function ethiopicToJdn(year: number, month: number, day: number): number {
  return (
    ETHIOPIC_EPOCH +
    365 +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * month +
    day -
    31
  );
}

export function isoToEthiopic(isoDate: string): EthiopicDate {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { year: 2019, month: 3, day: 23 };
  }
  const [y, m, d] = parts;
  return jdnToEthiopic(gregorianToJdn(y, m, d));
}

export function ethiopicToIso(eth: EthiopicDate): string {
  const g = jdnToGregorian(ethiopicToJdn(eth.year, eth.month, eth.day));
  const mm = String(g.month).padStart(2, '0');
  const dd = String(g.day).padStart(2, '0');
  return `${g.year}-${mm}-${dd}`;
}

export function formatEthiopicDate(isoDate: string, lang: 'am' | 'en'): string {
  if (!isoDate) return '—';
  const eth = isoToEthiopic(isoDate);
  if (lang === 'am') {
    const mName = ETHIOPIC_MONTHS_AM[eth.month - 1] ?? '';
    return `${eth.day} ${mName} ${eth.year} ዓ.ም`;
  }
  const mName = ETHIOPIC_MONTHS_EN[eth.month - 1] ?? '';
  return `${eth.day} ${mName} ${eth.year} EC`;
}

export function formatDualDate(isoDate: string, lang: 'am' | 'en'): string {
  return formatEthiopicDate(isoDate, lang);
}

export function formatEthiopicShort(isoDate: string, lang: 'am' | 'en'): string {
  if (!isoDate) return '—';
  const eth = isoToEthiopic(isoDate);
  if (lang === 'am') {
    return `${eth.day} ${ETHIOPIC_MONTHS_AM[eth.month - 1] ?? ''} ${eth.year}`;
  }
  return `${eth.day} ${ETHIOPIC_MONTHS_EN[eth.month - 1] ?? ''} ${eth.year} EC`;
}

export function formatEthiopicDateTime(isoTimestamp: string, lang: 'am' | 'en'): string {
  if (!isoTimestamp) return '—';
  const datePart = formatEthiopicDate(isoTimestamp.slice(0, 10), lang);
  const timeMatch = isoTimestamp.match(/T(\d{2}:\d{2}(?::\d{2})?)/);
  return timeMatch ? `${datePart} ${timeMatch[1]}` : datePart;
}

export function formatEthiopicFileDate(isoDate?: string): string {
  const iso = (isoDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const eth = isoToEthiopic(iso);
  return `${eth.year}-${String(eth.month).padStart(2, '0')}-${String(eth.day).padStart(2, '0')}-EC`;
}

