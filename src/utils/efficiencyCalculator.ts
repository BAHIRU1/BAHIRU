import { AppraisalRecord, PersonnelRecord } from '../types/erp';
import { isoToEthiopic } from './ethiopianCalendar';
import { getRankTenureRuleByFromCode, RankTenureRule } from './rankTenureRules';
import { RankRetirementRule, resolveRankRetirementRule } from './retirementLaw';

export const OFFICER_RANK_CODES = new Set([
  '2LT',
  '1LT',
  'CPT',
  'MAJ',
  'LTC',
  'COL',
  'BG',
  'MG',
  'LG',
  'GEN',
]);

export interface EfficiencyYearSlot {
  yearIndex: number; // 1..N
  ethiopianYear: number;
  weightPercent: number; // e.g. 25 for 4 yrs, 50 for 2 yrs, 20 for 5 yrs, 33.33 for 3 yrs
  h1Score: number | null; // Officers: Annual score; BAMA: 1st Half-Year (6 months)
  h2Score: number | null; // Officers: null; BAMA: 2nd Half-Year (12 months)
  annualAverage: number | null; // Out of 100
  weightedPoints: number; // Out of weightPercent (e.g. 22.5 / 25)
  isYearComplete: boolean;
  h1Record?: AppraisalRecord;
  h2Record?: AppraisalRecord;
}

export interface MemberCumulativeEfficiencySummary {
  rankRule: RankRetirementRule;
  tenureRule: RankTenureRule | null;
  isOfficer: boolean;
  evalsPerYear: 1 | 2;
  cadenceLabelAm: string;
  cadenceLabelEn: string;
  requiredYears: number;
  yearWeightPercent: number;
  periodWeightPercent: number;
  totalRequiredPeriods: number;
  completedPeriods: number;
  completedYears: number;
  allYearsComplete: boolean;
  cumulativeScore: number; // Sum of weighted points out of 100
  completedAverageScore: number; // Average (/100) across filled periods
  meetsPromotionThreshold: boolean; // allYearsComplete && cumulativeScore >= 85
  years: EfficiencyYearSlot[];
}

export function isOfficerRankCode(rankCode: string): boolean {
  return OFFICER_RANK_CODES.has((rankCode || '').toUpperCase());
}

export function resolveStayYearsForRank(rankCode: string): {
  tenureRule: RankTenureRule | null;
  requiredYears: number;
} {
  const tenureRule = getRankTenureRuleByFromCode(rankCode);
  if (tenureRule) {
    return { tenureRule, requiredYears: tenureRule.requiredYears };
  }
  const code = (rankCode || '').toUpperCase();
  if (code === 'PVT' || code === 'SGT' || code === 'SGM') {
    return { tenureRule: null, requiredYears: 3 };
  }
  return { tenureRule: null, requiredYears: 4 };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, round2(score)));
}

/**
 * Computes multi-year rank-tenure cumulative efficiency (out of 100%)
 * - Officers (2LT and above): 1 annual evaluation per stay year
 * - BAMA (PVT..SGT/SGM): 2 semi-annual evaluations per stay year (H1 & H2)
 * - Every stay year carries equal weight = (100 / requiredYears)% (e.g. 4 yrs -> 25% per year)
 */
export function computeMemberCumulativeEfficiency(
  member: Pick<
    PersonnelRecord,
    'id' | 'rankCode' | 'rankAm' | 'rankEn' | 'currentRankDate' | 'serviceStartDate'
  >,
  allAppraisals: AppraisalRecord[],
  threshold = 85
): MemberCumulativeEfficiencySummary {
  const rankRule = resolveRankRetirementRule(member.rankAm, member.rankEn, member.rankCode);
  const isOfficer = isOfficerRankCode(rankRule.code);
  const evalsPerYear: 1 | 2 = isOfficer ? 1 : 2;
  const { tenureRule, requiredYears } = resolveStayYearsForRank(rankRule.code);

  const yearWeightPercent = 100 / requiredYears;
  const periodWeightPercent = yearWeightPercent / evalsPerYear;
  const totalRequiredPeriods = requiredYears * evalsPerYear;

  const rankStartIso = member.currentRankDate || member.serviceStartDate || '2022-09-12';
  const startEcYear = isoToEthiopic(rankStartIso).year;

  const memberAppraisals = allAppraisals.filter((a) => a.personnelId === member.id);

  // Filter appraisals belonging to current rank cycle if tagged with rankCodeAtEval,
  // while remaining compatible with untagged legacy appraisals.
  const cycleAppraisals = memberAppraisals.filter(
    (a) => !a.rankCodeAtEval || a.rankCodeAtEval === rankRule.code
  );
  const pool = cycleAppraisals.length > 0 ? cycleAppraisals : memberAppraisals;

  const usedIds = new Set<string>();
  const years: EfficiencyYearSlot[] = [];

  for (let i = 1; i <= requiredYears; i += 1) {
    const ecYear = startEcYear + i - 1;
    let h1Record: AppraisalRecord | undefined;
    let h2Record: AppraisalRecord | undefined;

    // 1. Exact structured match by stayYearNumber & evalCycle
    if (isOfficer) {
      h1Record = pool.find(
        (a) => !usedIds.has(a.id) && a.stayYearNumber === i
      );
      if (h1Record) usedIds.add(h1Record.id);
    } else {
      h1Record = pool.find(
        (a) =>
          !usedIds.has(a.id) &&
          a.stayYearNumber === i &&
          (a.evalCycle === 'H1' || a.evalCycle === 'Annual' || !a.evalCycle)
      );
      if (h1Record) usedIds.add(h1Record.id);

      h2Record = pool.find(
        (a) => !usedIds.has(a.id) && a.stayYearNumber === i && a.evalCycle === 'H2'
      );
      if (h2Record) usedIds.add(h2Record.id);
    }

    // 2. Fallback match by Ethiopian year inside label/ethiopianYear
    if (!h1Record) {
      h1Record = pool.find(
        (a) =>
          !usedIds.has(a.id) &&
          !a.stayYearNumber &&
          (a.ethiopianYear === ecYear || a.periodLabel.includes(String(ecYear))) &&
          (isOfficer || !/2ኛ|2nd|h2|ሁለተኛ/i.test(a.periodLabel))
      );
      if (h1Record) usedIds.add(h1Record.id);
    }
    if (!isOfficer && !h2Record) {
      h2Record = pool.find(
        (a) =>
          !usedIds.has(a.id) &&
          !a.stayYearNumber &&
          (a.ethiopianYear === ecYear || a.periodLabel.includes(String(ecYear))) &&
          /2ኛ|2nd|h2|ሁለተኛ/i.test(a.periodLabel)
      );
      if (h2Record) usedIds.add(h2Record.id);
    }

    years.push({
      yearIndex: i,
      ethiopianYear: ecYear,
      weightPercent: round2(yearWeightPercent),
      h1Score: h1Record ? clampScore(h1Record.score) : null,
      h2Score: isOfficer ? null : h2Record ? clampScore(h2Record.score) : null,
      annualAverage: null,
      weightedPoints: 0,
      isYearComplete: false,
      h1Record,
      h2Record,
    });
  }

  // Assign any remaining completely untagged legacy records into remaining empty slots in chronological order
  const remainingLegacy = pool.filter((a) => !usedIds.has(a.id) && !a.stayYearNumber);
  for (const leg of remainingLegacy) {
    for (const slot of years) {
      if (slot.h1Score === null) {
        slot.h1Score = clampScore(leg.score);
        slot.h1Record = leg;
        usedIds.add(leg.id);
        break;
      }
      if (!isOfficer && slot.h2Score === null) {
        slot.h2Score = clampScore(leg.score);
        slot.h2Record = leg;
        usedIds.add(leg.id);
        break;
      }
    }
  }

  let completedPeriods = 0;
  let completedYears = 0;
  let cumulativeScore = 0;
  let rawSum = 0;

  for (const slot of years) {
    if (isOfficer) {
      if (slot.h1Score !== null) {
        completedPeriods += 1;
        completedYears += 1;
        rawSum += slot.h1Score;
        slot.annualAverage = round2(slot.h1Score);
        slot.weightedPoints = round2((slot.h1Score / 100) * yearWeightPercent);
        slot.isYearComplete = true;
        cumulativeScore += (slot.h1Score / 100) * yearWeightPercent;
      }
    } else {
      const h1 = slot.h1Score;
      const h2 = slot.h2Score;
      if (h1 !== null) {
        completedPeriods += 1;
        rawSum += h1;
      }
      if (h2 !== null) {
        completedPeriods += 1;
        rawSum += h2;
      }
      if (h1 !== null && h2 !== null) {
        completedYears += 1;
        slot.annualAverage = round2((h1 + h2) / 2);
        slot.weightedPoints = round2(((h1 + h2) / 200) * yearWeightPercent);
        slot.isYearComplete = true;
        cumulativeScore += ((h1 + h2) / 200) * yearWeightPercent;
      } else if (h1 !== null || h2 !== null) {
        const single = (h1 ?? h2) as number;
        slot.annualAverage = round2(single);
        slot.weightedPoints = round2((single / 100) * periodWeightPercent);
        slot.isYearComplete = false;
        cumulativeScore += (single / 100) * periodWeightPercent;
      }
    }
  }

  const roundedCumulative = round2(cumulativeScore);
  const completedAverageScore =
    completedPeriods > 0 ? round2(rawSum / completedPeriods) : 0;
  const allYearsComplete = completedPeriods === totalRequiredPeriods;
  const meetsPromotionThreshold = allYearsComplete && roundedCumulative >= threshold;

  return {
    rankRule,
    tenureRule,
    isOfficer,
    evalsPerYear,
    cadenceLabelAm: isOfficer ? 'ኦፊሰር (በአመት 1 ግዜ)' : 'ባማ (በአመት 2 ግዜ)',
    cadenceLabelEn: isOfficer ? 'Officer (1x / Year)' : 'BAMA / NCO (2x / Year)',
    requiredYears,
    yearWeightPercent: round2(yearWeightPercent),
    periodWeightPercent: round2(periodWeightPercent),
    totalRequiredPeriods,
    completedPeriods,
    completedYears,
    allYearsComplete,
    cumulativeScore: roundedCumulative,
    completedAverageScore,
    meetsPromotionThreshold,
    years,
  };
}
