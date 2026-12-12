import {
  EthiopicDate,
  ethiopicToIso,
  ethiopicToJdn,
  formatEthiopicDate,
  isoToEthiopic,
} from './ethiopianCalendar';
import {
  ENDF_RANK_RETIREMENT_RULES,
  EthiopicDateDiff,
  RankRetirementRule,
  diffEthiopicDates,
  resolveRankRetirementRule,
} from './retirementLaw';

export interface RankTenureRule {
  fromCode: string;
  fromShortAm: string;
  fromFullAm: string;
  fromEn: string;
  toCode: string;
  toShortAm: string;
  toFullAm: string;
  toEn: string;
  requiredYears: number;
}

/**
 * ENDF Statutory Rank Time-in-Grade (የማዕረግ መቆያ ጊዜ) Rules:
 * - ከም/አስር አለቃ -> ወደ አስር አለቃ: 3 ዓመት
 * - ከአስር አለቃ -> ወደ ሃምሳ አለቃ: 2 ዓመት
 * - ከም/መቶ አለቃ -> ወደ መ/አ: 2 ዓመት
 * - ከመ/አ -> ወደ ሻ/ል: 4 ዓመት
 * - ከሻ/ል -> ወደ ሻ/ቃ: 5 ዓመት
 * - ከሻ/ቃ -> ወደ ሌ/ኮ: 4 ዓመት
 * - ከሌ/ኮ -> ወደ ኮ/ል: 4 ዓመት
 */
export const ENDF_RANK_TENURE_RULES: RankTenureRule[] = [
  {
    fromCode: 'LCPL',
    fromShortAm: 'ም/አስር አለቃ',
    fromFullAm: 'ምክትል አስር አለቃ',
    fromEn: 'Lance Corporal',
    toCode: 'CPL',
    toShortAm: 'አስር አለቃ',
    toFullAm: 'አስር አለቃ',
    toEn: 'Corporal',
    requiredYears: 3,
  },
  {
    fromCode: 'CPL',
    fromShortAm: 'አስር አለቃ',
    fromFullAm: 'አስር አለቃ',
    fromEn: 'Corporal',
    toCode: 'SGT',
    toShortAm: 'ሃምሳ አለቃ',
    toFullAm: 'ሃምሳ አለቃ',
    toEn: 'Sergeant',
    requiredYears: 2,
  },
  {
    fromCode: '2LT',
    fromShortAm: 'ም/መቶ አለቃ',
    fromFullAm: 'ምክትል መቶ አለቃ',
    fromEn: 'Second Lieutenant',
    toCode: '1LT',
    toShortAm: 'መ/አ',
    toFullAm: 'መቶ አለቃ',
    toEn: 'First Lieutenant',
    requiredYears: 2,
  },
  {
    fromCode: '1LT',
    fromShortAm: 'መ/አ',
    fromFullAm: 'መቶ አለቃ',
    fromEn: 'First Lieutenant',
    toCode: 'CPT',
    toShortAm: 'ሻ/ል',
    toFullAm: 'ሻምበል',
    toEn: 'Captain',
    requiredYears: 4,
  },
  {
    fromCode: 'CPT',
    fromShortAm: 'ሻ/ል',
    fromFullAm: 'ሻምበል',
    fromEn: 'Captain',
    toCode: 'MAJ',
    toShortAm: 'ሻ/ቃ',
    toFullAm: 'ሻለቃ',
    toEn: 'Major',
    requiredYears: 5,
  },
  {
    fromCode: 'MAJ',
    fromShortAm: 'ሻ/ቃ',
    fromFullAm: 'ሻለቃ',
    fromEn: 'Major',
    toCode: 'LTC',
    toShortAm: 'ሌ/ኮ',
    toFullAm: 'ሌተናንት ኮሎኔል',
    toEn: 'Lieutenant Colonel',
    requiredYears: 4,
  },
  {
    fromCode: 'LTC',
    fromShortAm: 'ሌ/ኮ',
    fromFullAm: 'ሌተናንት ኮሎኔል',
    fromEn: 'Lieutenant Colonel',
    toCode: 'COL',
    toShortAm: 'ኮ/ል',
    toFullAm: 'ኮሎኔል',
    toEn: 'Colonel',
    requiredYears: 4,
  },
];

function clampEthDay(year: number, month: number, day: number): number {
  if (month === 13) {
    return Math.min(day, year % 4 === 3 ? 6 : 5);
  }
  return Math.min(day, 30);
}

export function getRankTenureRuleByFromCode(fromCode: string): RankTenureRule | null {
  return ENDF_RANK_TENURE_RULES.find((r) => r.fromCode === fromCode) ?? null;
}

export function getNextRankRule(currentCode: string): RankRetirementRule | null {
  const tenure = getRankTenureRuleByFromCode(currentCode);
  if (tenure) {
    return ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === tenure.toCode) ?? null;
  }
  const idx = ENDF_RANK_RETIREMENT_RULES.findIndex((r) => r.code === currentCode);
  if (idx >= 0 && idx + 1 < ENDF_RANK_RETIREMENT_RULES.length) {
    return ENDF_RANK_RETIREMENT_RULES[idx + 1];
  }
  return null;
}

export interface RankTenureEligibility {
  currentRank: RankRetirementRule;
  tenureRule: RankTenureRule | null;
  nextRank: RankRetirementRule | null;
  rankStartDateIso: string;
  rankStartEcLabelAm: string;
  rankStartEcLabelEn: string;
  asOfDateIso: string;
  asOfEcLabelAm: string;
  asOfEcLabelEn: string;
  elapsed: EthiopicDateDiff;
  requiredYears: number | null;
  eligibleDateIso: string | null;
  eligibleEcLabelAm: string | null;
  eligibleEcLabelEn: string | null;
  isTenureMet: boolean;
  remaining: EthiopicDateDiff | null;
  overdue: EthiopicDateDiff | null;
  isFullyEligible: boolean;
}

export function calculateRankTenureEligibility(params: {
  rankCode?: string;
  rankAm?: string;
  rankEn?: string;
  rankStartDateIso: string;
  asOfDateIso?: string;
  appraisalScore?: number;
  status?: string;
}): RankTenureEligibility {
  const currentRank = resolveRankRetirementRule(params.rankAm, params.rankEn, params.rankCode);
  const tenureRule = getRankTenureRuleByFromCode(currentRank.code);
  const nextRank = getNextRankRule(currentRank.code);

  const rankStartDateIso = (params.rankStartDateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const asOfDateIso = (params.asOfDateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);

  const startEth = isoToEthiopic(rankStartDateIso);
  const asOfEth = isoToEthiopic(asOfDateIso);
  const elapsed = diffEthiopicDates(startEth, asOfEth);

  if (!tenureRule) {
    return {
      currentRank,
      tenureRule: null,
      nextRank,
      rankStartDateIso,
      rankStartEcLabelAm: formatEthiopicDate(rankStartDateIso, 'am'),
      rankStartEcLabelEn: formatEthiopicDate(rankStartDateIso, 'en'),
      asOfDateIso,
      asOfEcLabelAm: formatEthiopicDate(asOfDateIso, 'am'),
      asOfEcLabelEn: formatEthiopicDate(asOfDateIso, 'en'),
      elapsed,
      requiredYears: null,
      eligibleDateIso: null,
      eligibleEcLabelAm: null,
      eligibleEcLabelEn: null,
      isTenureMet: false,
      remaining: null,
      overdue: null,
      isFullyEligible: false,
    };
  }

  const targetYear = startEth.year + tenureRule.requiredYears;
  const eligibleEth: EthiopicDate = {
    year: targetYear,
    month: startEth.month,
    day: clampEthDay(targetYear, startEth.month, startEth.day),
  };
  const eligibleDateIso = ethiopicToIso(eligibleEth);

  const asOfJdn = ethiopicToJdn(asOfEth.year, asOfEth.month, asOfEth.day);
  const eligibleJdn = ethiopicToJdn(eligibleEth.year, eligibleEth.month, eligibleEth.day);
  const isTenureMet = asOfJdn >= eligibleJdn;

  const remaining = isTenureMet ? null : diffEthiopicDates(asOfEth, eligibleEth);
  const overdue = isTenureMet ? diffEthiopicDates(eligibleEth, asOfEth) : null;

  const appraisalOk = params.appraisalScore === undefined ? true : params.appraisalScore >= 85;
  const statusOk = params.status === undefined ? true : params.status === 'Active' || params.status === 'Deployed';
  const isFullyEligible = isTenureMet && appraisalOk && statusOk;

  return {
    currentRank,
    tenureRule,
    nextRank,
    rankStartDateIso,
    rankStartEcLabelAm: formatEthiopicDate(rankStartDateIso, 'am'),
    rankStartEcLabelEn: formatEthiopicDate(rankStartDateIso, 'en'),
    asOfDateIso,
    asOfEcLabelAm: formatEthiopicDate(asOfDateIso, 'am'),
    asOfEcLabelEn: formatEthiopicDate(asOfDateIso, 'en'),
    elapsed,
    requiredYears: tenureRule.requiredYears,
    eligibleDateIso,
    eligibleEcLabelAm: formatEthiopicDate(eligibleDateIso, 'am'),
    eligibleEcLabelEn: formatEthiopicDate(eligibleDateIso, 'en'),
    isTenureMet,
    remaining,
    overdue,
    isFullyEligible,
  };
}
