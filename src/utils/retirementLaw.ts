import {
  ETHIOPIC_MONTHS_AM,
  ETHIOPIC_MONTHS_EN,
  EthiopicDate,
  ethiopicToIso,
  ethiopicToJdn,
  isoToEthiopic,
} from './ethiopianCalendar';
import { calculateFiscalServiceDuration, getFiscalYearFromIso } from './servicePayment';
import { resolveOrgRankSpec } from './assignmentRules';

export interface RankRetirementRule {
  code: string;
  shortAm: string;
  fullAm: string;
  rankEn: string;
  retirementAge: number;
  categoryAm: string;
  categoryEn: string;
  aliases: string[];
}

/**
 * Current Ethiopian National Defense Force (ENDF) Statutory Retirement Ages by Rank:
 * - መሰረታዊ ወታደር: 45
 * - ም/አስር አለቃ: 45
 * - አ/አለቃ: 45
 * - ሃምሳ አለቃ: 45
 * - ም/መ/አለቃ: 48
 * - መ/አለቃ: 48
 * - ሻ/ል: 48
 * - ሻ/ቃ: 52
 * - ሌ/ኮ: 52
 * - ከ/ሎ: 52
 * - ብ/ጄ: 55
 * - ሜ/ጄ: 56
 * - ሌ/ጄ: 58
 * - ጄነራል: 60
 */
export const ENDF_RANK_RETIREMENT_RULES: RankRetirementRule[] = [
  {
    code: 'PVT',
    shortAm: 'መሰረታዊ ወታደር',
    fullAm: 'መሰረታዊ ወታደር',
    rankEn: 'Private',
    retirementAge: 45,
    categoryAm: 'ተራ ወታደር እና የበታች ሹም (45 ዓመት)',
    categoryEn: 'Enlisted & NCO (45 yrs)',
    aliases: ['pvt', 'መሰረታዊ ወታደር', 'ተራ ወታደር', 'ወታደር', 'private', 'basic soldier'],
  },
  {
    code: 'LCPL',
    shortAm: 'ም/አስር አለቃ',
    fullAm: 'ምክትል አስር አለቃ',
    rankEn: 'Lance Corporal',
    retirementAge: 45,
    categoryAm: 'ተራ ወታደር እና የበታች ሹም (45 ዓመት)',
    categoryEn: 'Enlisted & NCO (45 yrs)',
    aliases: ['lcpl', 'ም/አስር አለቃ', 'ምክትል አስር አለቃ', 'ም/አ/አለቃ', 'lance corporal'],
  },
  {
    code: 'CPL',
    shortAm: 'አ/አለቃ',
    fullAm: 'አስር አለቃ',
    rankEn: 'Corporal',
    retirementAge: 45,
    categoryAm: 'ተራ ወታደር እና የበታች ሹም (45 ዓመት)',
    categoryEn: 'Enlisted & NCO (45 yrs)',
    aliases: ['cpl', 'አ/አለቃ', 'አስር አለቃ', 'ምክትል ሳጅን', 'ም/ሳጅን', 'corporal'],
  },
  {
    code: 'SGT',
    shortAm: 'ሃምሳ አለቃ',
    fullAm: 'ሃምሳ አለቃ',
    rankEn: 'Sergeant',
    retirementAge: 45,
    categoryAm: 'ተራ ወታደር እና የበታች ሹም (45 ዓመት)',
    categoryEn: 'Enlisted & NCO (45 yrs)',
    aliases: [
      'sgt',
      'sgm',
      'ሃምሳ አለቃ',
      'መ/ሃምሳ አለቃ',
      'አምሳ አለቃ',
      'ሐምሳ አለቃ',
      'ሳጅን',
      'ዋና ሳጅን',
      'ሻምበል ባሻ',
      'መ/ሻለቃ ባሻ',
      'ሻለቃ ባሻ',
      'sergeant',
      'sergeant major',
      'sgt. maj.',
    ],
  },
  {
    code: '2LT',
    shortAm: 'ም/መ/አለቃ',
    fullAm: 'ምክትል መቶ አለቃ',
    rankEn: 'Second Lieutenant',
    retirementAge: 48,
    categoryAm: 'የመስመር መኮንን (48 ዓመት)',
    categoryEn: 'Line Officer (48 yrs)',
    aliases: [
      '2lt',
      'ም/መ/አለቃ',
      'ምክትል መቶ አለቃ',
      'ም/መቶ አለቃ',
      'ጁ/ዋ/ኦፊሰር',
      'ሲ/ዋ/ኦፊሰር',
      'ማ/ዋ/ኦፊሰር',
      'ማ/ዋ/አፊሰር',
      'second lieutenant',
      '2nd lt',
    ],
  },
  {
    code: '1LT',
    shortAm: 'መ/አለቃ',
    fullAm: 'መቶ አለቃ',
    rankEn: 'First Lieutenant',
    retirementAge: 48,
    categoryAm: 'የመስመር መኮንን (48 ዓመት)',
    categoryEn: 'Line Officer (48 yrs)',
    aliases: ['1lt', 'lt', 'መ/አለቃ', 'መ/አ', 'መቶ አለቃ', 'first lieutenant', 'lieutenant', '1st lt'],
  },
  {
    code: 'CPT',
    shortAm: 'ሻ/ል',
    fullAm: 'ሻምበል',
    rankEn: 'Captain',
    retirementAge: 48,
    categoryAm: 'የመስመር መኮንን (48 ዓመት)',
    categoryEn: 'Line Officer (48 yrs)',
    aliases: ['cpt', 'capt', 'ሻ/ል', 'ሻምበል', 'captain'],
  },
  {
    code: 'MAJ',
    shortAm: 'ሻ/ቃ',
    fullAm: 'ሻለቃ',
    rankEn: 'Major',
    retirementAge: 52,
    categoryAm: 'ከፍተኛ መኮንን (52 ዓመት)',
    categoryEn: 'Senior Officer (52 yrs)',
    aliases: ['maj', 'ሻ/ቃ', 'ሻለቃ', 'major'],
  },
  {
    code: 'LTC',
    shortAm: 'ሌ/ኮ',
    fullAm: 'ሌተናንት ኮሎኔል',
    rankEn: 'Lieutenant Colonel',
    retirementAge: 52,
    categoryAm: 'ከፍተኛ መኮንን (52 ዓመት)',
    categoryEn: 'Senior Officer (52 yrs)',
    aliases: ['ltc', 'ሌ/ኮ', 'ሌ/ኮሎኔል', 'ሌተናንት ኮሎኔል', 'lieutenant colonel', 'lt. col.'],
  },
  {
    code: 'COL',
    shortAm: 'ከ/ሎ',
    fullAm: 'ኮሎኔል',
    rankEn: 'Colonel',
    retirementAge: 52,
    categoryAm: 'ከፍተኛ መኮንን (52 ዓመት)',
    categoryEn: 'Senior Officer (52 yrs)',
    aliases: ['col', 'ከ/ሎ', 'ኮ/ሎ', 'ኮ/ል', 'ኮሎኔል', 'colonel'],
  },
  {
    code: 'BG',
    shortAm: 'ብ/ጄ',
    fullAm: 'ብርጋዴር ጄነራል',
    rankEn: 'Brigadier General',
    retirementAge: 55,
    categoryAm: 'ጄነራል መኮንን (55 ዓመት)',
    categoryEn: 'General Officer (55 yrs)',
    aliases: ['bg', 'brig', 'bgen', 'ብ/ጄ', 'ብ/ጄነራል', 'ብርጋዴር ጄነራል', 'brigadier general', 'brig. gen.'],
  },
  {
    code: 'MG',
    shortAm: 'ሜ/ጄ',
    fullAm: 'ሜጀር ጄነራል',
    rankEn: 'Major General',
    retirementAge: 56,
    categoryAm: 'ጄነራል መኮንን (56 ዓመት)',
    categoryEn: 'General Officer (56 yrs)',
    aliases: ['mg', 'mgen', 'ሜ/ጄ', 'ሜ/ጄነራል', 'ሜጀር ጄነራል', 'major general', 'maj. gen.'],
  },
  {
    code: 'LG',
    shortAm: 'ሌ/ጄ',
    fullAm: 'ሌተናንት ጄነራል',
    rankEn: 'Lieutenant General',
    retirementAge: 58,
    categoryAm: 'ጄነራል መኮንን (58 ዓመት)',
    categoryEn: 'General Officer (58 yrs)',
    aliases: ['lg', 'lgen', 'ሌ/ጄ', 'ሌ/ጄነራል', 'ሌተናንት ጄነራል', 'lieutenant general', 'lt. gen.'],
  },
  {
    code: 'GEN',
    shortAm: 'ጄነራል',
    fullAm: 'ሙሉ ጄነራል',
    rankEn: 'General',
    retirementAge: 60,
    categoryAm: 'ጄነራል መኮንን (60 ዓመት)',
    categoryEn: 'General Officer (60 yrs)',
    aliases: ['gen', 'ጄነራል', 'ሙሉ ጄነራል', 'general'],
  },
];

export function resolveRankRetirementRule(
  rankAm?: string,
  rankEn?: string,
  rankCode?: string
): RankRetirementRule {
  const candidates = [rankAm, rankEn, rankCode]
    .map((v) => (v ?? '').trim().toLowerCase())
    .filter(Boolean);

  for (const cand of candidates) {
    const exactCode = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code.toLowerCase() === cand);
    if (exactCode) return exactCode;

    const exactAlias = ENDF_RANK_RETIREMENT_RULES.find(
      (r) =>
        r.shortAm.toLowerCase() === cand ||
        r.fullAm.toLowerCase() === cand ||
        r.rankEn.toLowerCase() === cand ||
        r.aliases.includes(cand)
    );
    if (exactAlias) return exactAlias;
  }

  // Fallback partial match: prefer the longest matching alias so compound ranks
  // (e.g. "ሌ/ጄነራል", "ምክትል መቶ አለቃ", "ሌተናንት ኮሎኔል") never match shorter substrings.
  let bestRule: RankRetirementRule | null = null;
  let bestAliasLen = 0;

  for (const cand of candidates) {
    for (const rule of ENDF_RANK_RETIREMENT_RULES) {
      const ruleTerms = [rule.shortAm.toLowerCase(), rule.fullAm.toLowerCase(), rule.rankEn.toLowerCase(), ...rule.aliases];
      for (const alias of ruleTerms) {
        if (alias.length < 2) continue;
        const isShortAscii = /^[a-z0-9. ]+$/.test(alias) && alias.length <= 4;
        const matched = isShortAscii
          ? new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(cand)
          : cand.includes(alias);
        if (matched && alias.length > bestAliasLen) {
          bestAliasLen = alias.length;
          bestRule = rule;
        }
      }
    }
  }

  return bestRule ?? ENDF_RANK_RETIREMENT_RULES[0];
}

export type RankSortDirection = 'desc' | 'asc';

/**
 * Returns numeric rank hierarchy level (0 = PVT / መሰረታዊ ወታደር ... 13 = GEN / ጄነራል).
 * Higher number means senior rank.
 */
export function getRankHierarchyOrder(
  rankAm?: string,
  rankEn?: string,
  rankCode?: string
): number {
  const hasAny = [rankAm, rankEn, rankCode].some((v) => (v ?? '').trim().length > 0);
  if (!hasAny) return -1;

  const spec = resolveOrgRankSpec({ rankAm, rankEn, rankCode });
  if (spec) return spec.level;

  // Preserve relative order if unmapped numeric RANK_ID (e.g. R1, R2...) is still present
  const codeTrim = (rankCode ?? '').trim();
  const numCodeMatch = codeTrim.match(/^R(\d+)$/i);
  if (numCodeMatch) {
    return -1 + Math.min(0.99, Number(numCodeMatch[1]) * 0.001);
  }

  const resolved = resolveRankRetirementRule(rankAm, rankEn, rankCode);
  return ENDF_RANK_RETIREMENT_RULES.findIndex((r) => r.code === resolved.code);
}

export interface RankSortableKey {
  rankAm?: string;
  rankEn?: string;
  rankCode?: string;
  tieBreaker?: string;
}

export function compareByRankOrder(
  a: RankSortableKey,
  b: RankSortableKey,
  direction: RankSortDirection = 'desc'
): number {
  const orderA = getRankHierarchyOrder(a.rankAm, a.rankEn, a.rankCode);
  const orderB = getRankHierarchyOrder(b.rankAm, b.rankEn, b.rankCode);
  if (orderA !== orderB) {
    return direction === 'desc' ? orderB - orderA : orderA - orderB;
  }
  return (a.tieBreaker ?? '').localeCompare(b.tieBreaker ?? '');
}

function clampEthDay(year: number, month: number, day: number): number {
  if (month === 13) {
    return Math.min(day, year % 4 === 3 ? 6 : 5);
  }
  return Math.min(day, 30);
}

export interface EthiopicDateDiff {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  exactYears: number;
}

/**
 * Exact subtraction between two Ethiopian Calendar dates (end - start).
 */
export function diffEthiopicDates(start: EthiopicDate, end: EthiopicDate): EthiopicDateDiff {
  const startJdn = ethiopicToJdn(start.year, start.month, start.day);
  const endJdn = ethiopicToJdn(end.year, end.month, end.day);

  if (endJdn <= startJdn) {
    return { years: 0, months: 0, days: 0, totalDays: 0, exactYears: 0 };
  }

  let years = end.year - start.year;
  let annivDay = clampEthDay(start.year + years, start.month, start.day);
  let annivJdn = ethiopicToJdn(start.year + years, start.month, annivDay);
  if (annivJdn > endJdn) {
    years = Math.max(0, years - 1);
    annivDay = clampEthDay(start.year + years, start.month, start.day);
    annivJdn = ethiopicToJdn(start.year + years, start.month, annivDay);
  }

  const nextAnnivYear = start.year + years + 1;
  const nextAnnivJdn = ethiopicToJdn(
    nextAnnivYear,
    start.month,
    clampEthDay(nextAnnivYear, start.month, start.day)
  );
  const yearSpan = Math.max(365, nextAnnivJdn - annivJdn);
  const elapsedInYear = Math.max(0, endJdn - annivJdn);
  const exactYears =
    Math.floor((years + Math.min(0.9999, elapsedInYear / yearSpan)) * 10000) / 10000;

  // Step months forward from anniversary without exceeding endJdn
  let months = 0;
  let cursorYear = start.year + years;
  let cursorMonth = start.month;
  let cursorJdn = annivJdn;

  for (let i = 0; i < 13; i += 1) {
    const nextM = cursorMonth === 13 ? 1 : cursorMonth + 1;
    const nextY = cursorMonth === 13 ? cursorYear + 1 : cursorYear;
    const candidateDay = clampEthDay(nextY, nextM, start.day);
    const candidateJdn = ethiopicToJdn(nextY, nextM, candidateDay);
    if (candidateJdn <= endJdn) {
      months += 1;
      cursorYear = nextY;
      cursorMonth = nextM;
      cursorJdn = candidateJdn;
    } else {
      break;
    }
  }

  const days = Math.max(0, endJdn - cursorJdn);

  return {
    years,
    months,
    days,
    totalDays: endJdn - startJdn,
    exactYears,
  };
}

export function formatEthiopicDateLabel(eth: EthiopicDate, lang: 'am' | 'en'): string {
  const dd = String(eth.day).padStart(2, '0');
  if (lang === 'am') {
    return `${dd} ${ETHIOPIC_MONTHS_AM[eth.month - 1] ?? ''} ${eth.year} ዓ.ም`;
  }
  return `${dd} ${ETHIOPIC_MONTHS_EN[eth.month - 1] ?? ''} ${eth.year} EC`;
}

export interface StatutoryRetirementResult {
  rule: RankRetirementRule;
  birthDateIso: string;
  birthEth: EthiopicDate;
  birthEcLabelAm: string;
  birthEcLabelEn: string;
  asOfDateIso: string;
  asOfEth: EthiopicDate;
  asOfEcLabelAm: string;
  asOfEcLabelEn: string;
  retirementEth: EthiopicDate;
  retirementDateIso: string;
  retirementEcLabelAm: string;
  retirementEcLabelEn: string;
  retirementFiscalYearEc: number;
  currentAge: EthiopicDateDiff;
  remaining: EthiopicDateDiff;
  overdue: EthiopicDateDiff;
  isDueOrOverdue: boolean;
  isDueWithinTwoYears: boolean;
  statusCategory: 'DUE_NOW' | 'DUE_SOON' | 'ACTIVE_SERVICE';
  currentServiceYears: number;
  serviceYearsAtRetirement: number;
  pensionEligible: boolean;
  pensionRatePercent: number;
  estimatedMonthlyPensionETB: number;
}

export function calculateStatutoryRetirement(params: {
  birthDateIso: string;
  oathDateIso?: string;
  rankAm?: string;
  rankEn?: string;
  rankCode?: string;
  baseSalaryETB?: number;
  awardBonusPercent?: number;
  asOfDateIso?: string;
}): StatutoryRetirementResult {
  const rule = resolveRankRetirementRule(params.rankAm, params.rankEn, params.rankCode);
  const birthDateIso = (params.birthDateIso || '1980-01-01').slice(0, 10);
  const asOfDateIso = (params.asOfDateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);

  const birthEth = isoToEthiopic(birthDateIso);
  const asOfEth = isoToEthiopic(asOfDateIso);

  const retirementYearEc = birthEth.year + rule.retirementAge;
  const retirementEth: EthiopicDate = {
    year: retirementYearEc,
    month: birthEth.month,
    day: clampEthDay(retirementYearEc, birthEth.month, birthEth.day),
  };
  const retirementDateIso = ethiopicToIso(retirementEth);
  const retirementFiscalYearEc = getFiscalYearFromIso(retirementDateIso);

  const currentAge = diffEthiopicDates(birthEth, asOfEth);

  const asOfJdn = ethiopicToJdn(asOfEth.year, asOfEth.month, asOfEth.day);
  const retJdn = ethiopicToJdn(retirementEth.year, retirementEth.month, retirementEth.day);

  const isDueOrOverdue = asOfJdn >= retJdn;
  const remaining = isDueOrOverdue
    ? { years: 0, months: 0, days: 0, totalDays: 0, exactYears: 0 }
    : diffEthiopicDates(asOfEth, retirementEth);
  const overdue = isDueOrOverdue
    ? diffEthiopicDates(retirementEth, asOfEth)
    : { years: 0, months: 0, days: 0, totalDays: 0, exactYears: 0 };

  const isDueWithinTwoYears = !isDueOrOverdue && remaining.exactYears <= 2.0;
  const statusCategory: StatutoryRetirementResult['statusCategory'] = isDueOrOverdue
    ? 'DUE_NOW'
    : isDueWithinTwoYears
    ? 'DUE_SOON'
    : 'ACTIVE_SERVICE';

  const oathIso = (params.oathDateIso || birthDateIso).slice(0, 10);
  const oathEth = isoToEthiopic(oathIso);
  const currentServiceDiff = diffEthiopicDates(oathEth, asOfEth);
  const serviceAtRetDiff = diffEthiopicDates(oathEth, retirementEth);
  const fyDurationCheck = calculateFiscalServiceDuration(oathIso, retirementFiscalYearEc);

  const serviceYearsAtRetirement = Math.max(
    serviceAtRetDiff.years,
    Math.floor(fyDurationCheck.completedYears)
  );
  const currentServiceYears = currentServiceDiff.years;

  const baseSalary = Math.max(0, Number(params.baseSalaryETB) || 0);
  const awardBonus = Math.max(0, Number(params.awardBonusPercent) || 0);

  const pensionEligible = serviceYearsAtRetirement >= 10;
  const basePensionRate = pensionEligible
    ? Math.min(70, 30 + Math.max(0, serviceYearsAtRetirement - 10) * 1.25)
    : 0;
  const pensionRatePercent = pensionEligible
    ? Math.min(75, Math.round((basePensionRate + awardBonus) * 100) / 100)
    : 0;
  const estimatedMonthlyPensionETB = Math.round(baseSalary * (pensionRatePercent / 100));

  return {
    rule,
    birthDateIso,
    birthEth,
    birthEcLabelAm: formatEthiopicDateLabel(birthEth, 'am'),
    birthEcLabelEn: formatEthiopicDateLabel(birthEth, 'en'),
    asOfDateIso,
    asOfEth,
    asOfEcLabelAm: formatEthiopicDateLabel(asOfEth, 'am'),
    asOfEcLabelEn: formatEthiopicDateLabel(asOfEth, 'en'),
    retirementEth,
    retirementDateIso,
    retirementEcLabelAm: formatEthiopicDateLabel(retirementEth, 'am'),
    retirementEcLabelEn: formatEthiopicDateLabel(retirementEth, 'en'),
    retirementFiscalYearEc,
    currentAge,
    remaining,
    overdue,
    isDueOrOverdue,
    isDueWithinTwoYears,
    statusCategory,
    currentServiceYears,
    serviceYearsAtRetirement,
    pensionEligible,
    pensionRatePercent,
    estimatedMonthlyPensionETB,
  };
}
