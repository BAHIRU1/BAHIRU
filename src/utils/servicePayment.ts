import {
  ETHIOPIC_MONTHS_AM,
  ETHIOPIC_MONTHS_EN,
  ethiopicToIso,
  ethiopicToJdn,
  isoToEthiopic,
  jdnToEthiopic,
} from './ethiopianCalendar';
import { resolveOrgRankSpec } from './assignmentRules';
import { ServiceBreakPeriod } from '../types/erp';

export interface IncomeTaxBracket {
  min: number;
  max: number | null;
  rate: number; // e.g. 0.15 for 15%
  deduction: number;
  labelAm: string;
  labelEn: string;
}

/**
 * Ethiopian Schedule A Monthly Employment Income Tax Brackets
 * (Income Tax Amendment Proclamation No. 1395/2025).
 */
export const ETHIOPIAN_INCOME_TAX_BRACKETS: IncomeTaxBracket[] = [
  { min: 0, max: 2000, rate: 0, deduction: 0, labelAm: '0 – 2,000 ብር (0%)', labelEn: '0 – 2,000 ETB (0%)' },
  { min: 2001, max: 4000, rate: 0.15, deduction: 300, labelAm: '2,001 – 4,000 ብር (15%)', labelEn: '2,001 – 4,000 ETB (15%)' },
  { min: 4001, max: 7000, rate: 0.2, deduction: 500, labelAm: '4,001 – 7,000 ብር (20%)', labelEn: '4,001 – 7,000 ETB (20%)' },
  { min: 7001, max: 10000, rate: 0.25, deduction: 850, labelAm: '7,001 – 10,000 ብር (25%)', labelEn: '7,001 – 10,000 ETB (25%)' },
  { min: 10001, max: 14000, rate: 0.3, deduction: 1350, labelAm: '10,001 – 14,000 ብር (30%)', labelEn: '10,001 – 14,000 ETB (30%)' },
  { min: 14001, max: null, rate: 0.35, deduction: 2050, labelAm: 'ከ 14,000 ብር በላይ (35%)', labelEn: 'Over 14,000 ETB (35%)' },
];

export interface IncomeTaxResult {
  monthlySalary: number;
  tax: number;
  netMonthlySalary: number;
  ratePercent: number;
  deduction: number;
  bracketLabelAm: string;
  bracketLabelEn: string;
}

export function calculateEthiopianIncomeTax(monthlySalaryInput: number): IncomeTaxResult {
  const monthlySalary = Math.max(0, Number.isFinite(monthlySalaryInput) ? monthlySalaryInput : 0);
  const bracket =
    ETHIOPIAN_INCOME_TAX_BRACKETS.find(
      (b) => monthlySalary >= b.min && (b.max === null || monthlySalary <= b.max)
    ) ?? ETHIOPIAN_INCOME_TAX_BRACKETS[0];

  const rawTax = Math.max(0, monthlySalary * bracket.rate - bracket.deduction);
  const tax = Math.round(rawTax * 100) / 100;
  const netMonthlySalary = Math.max(0, Math.round((monthlySalary - tax) * 100) / 100);

  return {
    monthlySalary,
    tax,
    netMonthlySalary,
    ratePercent: Math.round(bracket.rate * 100),
    deduction: bracket.deduction,
    bracketLabelAm: bracket.labelAm,
    bracketLabelEn: bracket.labelEn,
  };
}

export interface ServicePaymentTier {
  minYears: number;
  maxDecimalYears: number; // e.g., 7.9999 for 7-year tier
  multiplierMonths: number;
  multiplierLabelAm: string;
  multiplierLabelEn: string;
  rangeLabelAm: string;
  rangeLabelEn: string;
}

/**
 * Exact Fiscal-Year Service Payment Tiers:
 * Each milestone is valid strictly within [minYears, minYears + 0.9999]
 * within the Ethiopian Fiscal Year (Sene 30 [FY-1] to Sene 30 [FY]).
 */
export const SERVICE_PAYMENT_TIERS: ServicePaymentTier[] = [
  {
    minYears: 7,
    maxDecimalYears: 7.9999,
    multiplierMonths: 2,
    multiplierLabelAm: '2 ወር',
    multiplierLabelEn: '2 mos',
    rangeLabelAm: '7.0000 – 7.9999 ዓመት',
    rangeLabelEn: '7.0000 – 7.9999 yrs',
  },
  {
    minYears: 12,
    maxDecimalYears: 12.9999,
    multiplierMonths: 3,
    multiplierLabelAm: '3 ወር',
    multiplierLabelEn: '3 mos',
    rangeLabelAm: '12.0000 – 12.9999 ዓመት',
    rangeLabelEn: '12.0000 – 12.9999 yrs',
  },
  {
    minYears: 20,
    maxDecimalYears: 20.9999,
    multiplierMonths: 4,
    multiplierLabelAm: '4 ወር',
    multiplierLabelEn: '4 mos',
    rangeLabelAm: '20.0000 – 20.9999 ዓመት',
    rangeLabelEn: '20.0000 – 20.9999 yrs',
  },
  {
    minYears: 25,
    maxDecimalYears: 25.9999,
    multiplierMonths: 5.5,
    multiplierLabelAm: '5½ ወር',
    multiplierLabelEn: '5.5 mos',
    rangeLabelAm: '25.0000 – 25.9999 ዓመት',
    rangeLabelEn: '25.0000 – 25.9999 yrs',
  },
  {
    minYears: 30,
    maxDecimalYears: 30.9999,
    multiplierMonths: 6,
    multiplierLabelAm: '6 ወር',
    multiplierLabelEn: '6 mos',
    rangeLabelAm: '30.0000 – 30.9999 ዓመት',
    rangeLabelEn: '30.0000 – 30.9999 yrs',
  },
  {
    minYears: 35,
    maxDecimalYears: 35.9999,
    multiplierMonths: 7,
    multiplierLabelAm: '7 ወር',
    multiplierLabelEn: '7 mos',
    rangeLabelAm: '35.0000 – 35.9999 ዓመት',
    rangeLabelEn: '35.0000 – 35.9999 yrs',
  },
  {
    minYears: 40,
    maxDecimalYears: 40.9999,
    multiplierMonths: 8,
    multiplierLabelAm: '8 ወር',
    multiplierLabelEn: '8 mos',
    rangeLabelAm: '40.0000 – 40.9999 ዓመት',
    rangeLabelEn: '40.0000 – 40.9999 yrs',
  },
];

export interface FiscalYearBounds {
  fiscalYearEc: number;
  startEcLabelAm: string;
  startEcLabelEn: string;
  endEcLabelAm: string;
  endEcLabelEn: string;
  startIso: string;
  endIso: string;
}

/**
 * Ethiopian Budget/Fiscal Year Y runs from Hamle 01 (Y - 1) to Sene 30 (Y).
 * Example: FY 2019 -> 01 Hamle 2018 EC to 30 Sene 2019 EC.
 */
export function getFiscalYearBounds(fiscalYearEc: number): FiscalYearBounds {
  const startIso = ethiopicToIso({ year: fiscalYearEc - 1, month: 11, day: 1 });
  const endIso = ethiopicToIso({ year: fiscalYearEc, month: 10, day: 30 });
  return {
    fiscalYearEc,
    startEcLabelAm: `ሀምሌ 01 / ${fiscalYearEc - 1}`,
    startEcLabelEn: `Hamle 01, ${fiscalYearEc - 1}`,
    endEcLabelAm: `ሰኔ 30 / ${fiscalYearEc}`,
    endEcLabelEn: `Sene 30, ${fiscalYearEc}`,
    startIso,
    endIso,
  };
}

/**
 * Determines which Ethiopian Fiscal Year a given ISO date belongs to.
 * Dates on or before Sene 30 of EC year Y belong to FY Y;
 * dates in Hamle/Nehase/Pagume (months 11..13) belong to FY Y + 1.
 */
export function getFiscalYearFromIso(isoDate?: string): number {
  const ref = (isoDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const eth = isoToEthiopic(ref);
  return eth.month > 10 ? eth.year + 1 : eth.year;
}

export function getServicePaymentTierForFiscalYear(exactYears: number): ServicePaymentTier | null {
  for (const tier of SERVICE_PAYMENT_TIERS) {
    if (exactYears >= tier.minYears && exactYears <= tier.maxDecimalYears) {
      return tier;
    }
  }
  return null;
}

function clampEthDay(year: number, month: number, day: number): number {
  if (month === 13) {
    return Math.min(day, year % 4 === 3 ? 6 : 5);
  }
  return Math.min(day, 30);
}

export interface FiscalServiceDuration {
  oathDateIso: string;
  oathDateEcLabelAm: string;
  oathDateEcLabelEn: string;
  fiscalYearEc: number;
  cutoffIso: string;
  completedYears: number;
  remainingMonths: number;
  remainingDays: number;
  exactYears: number;
}

export function calculateFiscalServiceDuration(
  oathDateIso: string,
  fiscalYearEc: number
): FiscalServiceDuration {
  const bounds = getFiscalYearBounds(fiscalYearEc);
  const startIso = (oathDateIso || bounds.endIso).slice(0, 10);
  const oathEth = isoToEthiopic(startIso);
  const oathDateEcLabelAm = `${String(oathEth.day).padStart(2, '0')} ${ETHIOPIC_MONTHS_AM[oathEth.month - 1] ?? ''} ${oathEth.year} ዓ.ም`;
  const oathDateEcLabelEn = `${String(oathEth.day).padStart(2, '0')} ${ETHIOPIC_MONTHS_EN[oathEth.month - 1] ?? ''} ${oathEth.year} EC`;

  const cutoffJdn = ethiopicToJdn(fiscalYearEc, 10, 30);
  const oathJdn = ethiopicToJdn(oathEth.year, oathEth.month, oathEth.day);

  if (oathJdn > cutoffJdn) {
    return {
      oathDateIso: startIso,
      oathDateEcLabelAm,
      oathDateEcLabelEn,
      fiscalYearEc,
      cutoffIso: bounds.endIso,
      completedYears: 0,
      remainingMonths: 0,
      remainingDays: 0,
      exactYears: 0,
    };
  }

  // Strictly calculated in Ethiopian Calendar up to Sene 30 (month 10, day 30) of FY.
  let completedYears = fiscalYearEc - oathEth.year;
  if (oathEth.month > 10) {
    completedYears -= 1;
  }
  completedYears = Math.max(0, completedYears);

  const annivYear = oathEth.year + completedYears;
  const nextAnnivYear = annivYear + 1;
  const lastAnnivJdn = ethiopicToJdn(
    annivYear,
    oathEth.month,
    clampEthDay(annivYear, oathEth.month, oathEth.day)
  );
  const nextAnnivJdn = ethiopicToJdn(
    nextAnnivYear,
    oathEth.month,
    clampEthDay(nextAnnivYear, oathEth.month, oathEth.day)
  );

  const span = Math.max(365, nextAnnivJdn - lastAnnivJdn);
  const elapsed = Math.max(0, cutoffJdn - lastAnnivJdn);
  const fraction = Math.min(0.9999, elapsed / span);
  const exactYears = Math.floor((completedYears + fraction) * 10000) / 10000;

  let remainingMonths = 0;
  let remainingDays = 0;
  if (oathEth.month <= 10) {
    remainingMonths = 10 - oathEth.month;
    remainingDays = 30 - oathEth.day;
  } else if (oathEth.month <= 12) {
    remainingMonths = 10 + (12 - oathEth.month);
    remainingDays = 30 - oathEth.day;
  } else {
    const pagumeMax = annivYear % 4 === 3 ? 6 : 5;
    remainingMonths = 10;
    remainingDays = Math.max(0, pagumeMax - oathEth.day);
  }

  return {
    oathDateIso: startIso,
    oathDateEcLabelAm,
    oathDateEcLabelEn,
    fiscalYearEc,
    cutoffIso: bounds.endIso,
    completedYears,
    remainingMonths,
    remainingDays,
    exactYears,
  };
}

export interface MilitaryServicePaymentResult {
  oathDateIso: string;
  oathDateEcLabelAm: string;
  oathDateEcLabelEn: string;
  fiscalYearEc: number;
  fiscalWindow: FiscalYearBounds;
  completedYears: number;
  remainingMonths: number;
  remainingDays: number;
  exactYears: number;
  eligible: boolean;
  eligibilityReason: 'ELIGIBLE_IN_FY' | 'CARRIED_TO_NEXT_FY' | 'PASSED_ALL_TIERS';
  tier: ServicePaymentTier | null;
  nextTier: ServicePaymentTier | null;
  nextEligibleFiscalYearEc: number | null;
  multiplierMonths: number;
  monthlyGrossSalary: number;
  monthlyIncomeTax: number;
  taxRatePercent: number;
  taxBracketLabelAm: string;
  taxBracketLabelEn: string;
  netMonthlySalary: number;
  totalServicePayment: number;
  projectedNextTierPayment: number;
}

/**
 * Computes Military Service Payment (የሰራዊት አገልግሎት ክፍያ) strictly within an Ethiopian Fiscal Year
 * (e.g. FY 2019 = Hamle 01, 2018 to Sene 30, 2019):
 * - A member is eligible in FY only if their exact service years as of Sene 30 FY fall within
 *   [minYears, minYears.9999] for one of the 7 milestones (7, 12, 20, 25, 30, 35, 40).
 * - If not in a milestone window (e.g. < 7.0000 or > 7.9999 before 12.0000), payout in this FY is 0
 *   and the upcoming milestone carries over to the future fiscal year (nextEligibleFiscalYearEc).
 * - Income tax (Schedule A) is computed on ONE month's salary and deducted before multiplying.
 */
export function calculateMilitaryServicePayment(params: {
  monthlySalary: number;
  oathDateIso: string;
  fiscalYearEc?: number;
  asOfDateIso?: string;
}): MilitaryServicePaymentResult {
  const fiscalYearEc = params.fiscalYearEc ?? getFiscalYearFromIso(params.asOfDateIso);
  const fiscalWindow = getFiscalYearBounds(fiscalYearEc);
  const duration = calculateFiscalServiceDuration(params.oathDateIso, fiscalYearEc);
  const tier = getServicePaymentTierForFiscalYear(duration.exactYears);

  const oathEth = isoToEthiopic(duration.oathDateIso);
  const nextTier =
    SERVICE_PAYMENT_TIERS.find((t) => t.minYears > duration.exactYears) ?? null;

  let nextEligibleFiscalYearEc: number | null = null;
  if (!tier && nextTier) {
    nextEligibleFiscalYearEc =
      oathEth.year + nextTier.minYears + (oathEth.month > 10 ? 1 : 0);
  }

  const eligibilityReason: MilitaryServicePaymentResult['eligibilityReason'] = tier
    ? 'ELIGIBLE_IN_FY'
    : nextTier
    ? 'CARRIED_TO_NEXT_FY'
    : 'PASSED_ALL_TIERS';

  const multiplierMonths = tier ? tier.multiplierMonths : 0;
  const taxInfo = calculateEthiopianIncomeTax(params.monthlySalary);
  const totalServicePayment = Math.round(taxInfo.netMonthlySalary * multiplierMonths * 100) / 100;
  const projectedNextTierPayment = nextTier
    ? Math.round(taxInfo.netMonthlySalary * nextTier.multiplierMonths * 100) / 100
    : 0;

  return {
    oathDateIso: duration.oathDateIso,
    oathDateEcLabelAm: duration.oathDateEcLabelAm,
    oathDateEcLabelEn: duration.oathDateEcLabelEn,
    fiscalYearEc,
    fiscalWindow,
    completedYears: duration.completedYears,
    remainingMonths: duration.remainingMonths,
    remainingDays: duration.remainingDays,
    exactYears: duration.exactYears,
    eligible: Boolean(tier),
    eligibilityReason,
    tier,
    nextTier,
    nextEligibleFiscalYearEc,
    multiplierMonths,
    monthlyGrossSalary: taxInfo.monthlySalary,
    monthlyIncomeTax: taxInfo.tax,
    taxRatePercent: taxInfo.ratePercent,
    taxBracketLabelAm: taxInfo.bracketLabelAm,
    taxBracketLabelEn: taxInfo.bracketLabelEn,
    netMonthlySalary: taxInfo.netMonthlySalary,
    totalServicePayment,
    projectedNextTierPayment,
  };
}

export type SevenTenContractTrack = 'soldier' | 'officer';

export interface SevenTenContractResult {
  track: SevenTenContractTrack;
  trackLabelAm: string;
  trackLabelEn: string;
  requiredYears: 7 | 10;
  payoutMonths: 1 | 2;
  oathDateIso: string;
  oathDateEcLabelAm: string;
  oathDateEcLabelEn: string;
  asOfDateIso: string;
  asOfDateEcLabelAm: string;
  asOfDateEcLabelEn: string;
  grossDays: number;
  grossYears: number;
  grossMonths: number;
  grossDaysRem: number;
  grossExactYears: number;
  hadInterruption: boolean;
  interruptedDays: number;
  netDays: number;
  netYears: number;
  netMonths: number;
  netDaysRem: number;
  netExactYears: number;
  eligible: boolean;
  daysRemainingToTarget: number;
  targetCompletionIso: string;
  targetCompletionEcLabelAm: string;
  targetCompletionEcLabelEn: string;
  monthlyGrossSalary: number;
  monthlyIncomeTax: number;
  totalIncomeTaxDeducted: number;
  taxRatePercent: number;
  taxBracketLabelAm: string;
  taxBracketLabelEn: string;
  netMonthlySalary: number;
  totalPayout: number;
  projectedPayoutAtCompletion: number;
}

function formatEcLabel(year: number, month: number, day: number): { am: string; en: string } {
  const dd = String(day).padStart(2, '0');
  return {
    am: `${dd} ${ETHIOPIC_MONTHS_AM[month - 1] ?? ''} ${year} ዓ.ም`,
    en: `${dd} ${ETHIOPIC_MONTHS_EN[month - 1] ?? ''} ${year} EC`,
  };
}

function measureJdnSpanInEthiopic(startJdn: number, endJdn: number) {
  if (endJdn <= startJdn) {
    return { totalDays: 0, years: 0, months: 0, daysRem: 0, exactYears: 0 };
  }
  const startEth = jdnToEthiopic(startJdn);
  const endEth = jdnToEthiopic(endJdn);
  let completedYears = endEth.year - startEth.year;
  if (
    endEth.month < startEth.month ||
    (endEth.month === startEth.month && endEth.day < startEth.day)
  ) {
    completedYears -= 1;
  }
  completedYears = Math.max(0, completedYears);

  const annivYear = startEth.year + completedYears;
  const nextAnnivYear = annivYear + 1;
  const lastAnnivJdn = ethiopicToJdn(
    annivYear,
    startEth.month,
    clampEthDay(annivYear, startEth.month, startEth.day)
  );
  const nextAnnivJdn = ethiopicToJdn(
    nextAnnivYear,
    startEth.month,
    clampEthDay(nextAnnivYear, startEth.month, startEth.day)
  );
  const span = Math.max(365, nextAnnivJdn - lastAnnivJdn);
  const elapsed = Math.max(0, endJdn - lastAnnivJdn);
  const fraction = Math.min(0.9999, elapsed / span);
  const exactYears = Math.floor((completedYears + fraction) * 10000) / 10000;
  const months = Math.floor(elapsed / 30);
  const daysRem = elapsed % 30;

  return {
    totalDays: endJdn - startJdn,
    years: completedYears,
    months,
    daysRem,
    exactYears,
  };
}

/**
 * Computes the calendar day count between two ISO dates using Ethiopian Calendar JDN.
 */
export function computeServiceBreakDays(fromIso: string, toIso: string): number {
  if (!fromIso || !toIso) return 0;
  const f = isoToEthiopic(fromIso.slice(0, 10));
  const tEth = isoToEthiopic(toIso.slice(0, 10));
  const fJdn = ethiopicToJdn(f.year, f.month, f.day);
  const tJdn = ethiopicToJdn(tEth.year, tEth.month, tEth.day);
  return Math.max(0, tJdn - fJdn);
}

/**
 * Resolves whether a military rank belongs to Commissioned Officers ('officer': 2LT / level >= 4)
 * or Basic Soldier / NCO ('soldier': level < 4).
 */
export function resolveSevenTenTrackFromRank(rank: {
  rankCode?: string;
  rankAm?: string;
  rankEn?: string;
}): SevenTenContractTrack {
  const spec = resolveOrgRankSpec(rank);
  if (spec && spec.level >= 4) return 'officer';
  return 'soldier';
}

/**
 * 7/10 Contract Signature Rule (የ7/10 ፊርማ ውል):
 * - Basic Soldier / Enlisted (መሰረታዊ ወታደር): Must serve 7 continuous uninterrupted years ->
 *   paid 1 month salary with Schedule A income tax deducted.
 * - Commissioned Officer (መኮንን): Must serve 10 continuous years ->
 *   paid 2 months salary with Schedule A income tax deducted.
 * - If the member interrupted service and returned (አቋርጦ ከተመለሰ), the interrupted days
 *   are deducted from their total service before evaluating the 7/10 milestone and payout.
 */
export function calculateSevenTenContractPay(params: {
  monthlySalary: number;
  oathDateIso: string;
  asOfDateIso?: string;
  rankCode?: string;
  rankAm?: string;
  rankEn?: string;
  trackOverride?: SevenTenContractTrack;
  interruptedDays?: number;
  serviceBreakPeriods?: ServiceBreakPeriod[];
}): SevenTenContractResult {
  const track: SevenTenContractTrack =
    params.trackOverride ??
    resolveSevenTenTrackFromRank({
      rankCode: params.rankCode,
      rankAm: params.rankAm,
      rankEn: params.rankEn,
    });

  const requiredYears: 7 | 10 = track === 'officer' ? 10 : 7;
  const payoutMonths: 1 | 2 = track === 'officer' ? 2 : 1;
  const trackLabelAm =
    track === 'officer'
      ? 'መኮንን (10 ዓመት / 2 ወር ደመወዝ)'
      : 'መሰረታዊ ወታደር (7 ዓመት / 1 ወር ደመወዝ)';
  const trackLabelEn =
    track === 'officer'
      ? 'Commissioned Officer (10 Yrs / 2 Mos Pay)'
      : 'Basic Soldier (7 Yrs / 1 Mo Pay)';

  const asOfDateIso = (params.asOfDateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const oathDateIso = (params.oathDateIso || asOfDateIso).slice(0, 10);

  const oathEth = isoToEthiopic(oathDateIso);
  const asOfEth = isoToEthiopic(asOfDateIso);
  const oathJdn = ethiopicToJdn(oathEth.year, oathEth.month, oathEth.day);
  const asOfJdn = ethiopicToJdn(asOfEth.year, asOfEth.month, asOfEth.day);

  const periodDays = (params.serviceBreakPeriods ?? []).reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.days || 0)),
    0
  );
  const grossDaysRaw = Math.max(0, asOfJdn - oathJdn);
  const interruptedDays = Math.max(
    0,
    Math.min(
      grossDaysRaw,
      Math.round(params.interruptedDays !== undefined ? params.interruptedDays : periodDays)
    )
  );
  const effectiveEndJdn = Math.max(oathJdn, asOfJdn - interruptedDays);

  const grossSpan = measureJdnSpanInEthiopic(oathJdn, asOfJdn);
  const netSpan = measureJdnSpanInEthiopic(oathJdn, effectiveEndJdn);

  const eligible = netSpan.years >= requiredYears;

  const baseTargetEth = {
    year: oathEth.year + requiredYears,
    month: oathEth.month,
    day: clampEthDay(oathEth.year + requiredYears, oathEth.month, oathEth.day),
  };
  const baseTargetJdn = ethiopicToJdn(baseTargetEth.year, baseTargetEth.month, baseTargetEth.day);
  const adjustedTargetJdn = baseTargetJdn + interruptedDays;
  const adjustedTargetEth = jdnToEthiopic(adjustedTargetJdn);
  const targetCompletionIso = ethiopicToIso(adjustedTargetEth);
  const daysRemainingToTarget = Math.max(0, adjustedTargetJdn - asOfJdn);

  const oathLbl = formatEcLabel(oathEth.year, oathEth.month, oathEth.day);
  const asOfLbl = formatEcLabel(asOfEth.year, asOfEth.month, asOfEth.day);
  const targetLbl = formatEcLabel(adjustedTargetEth.year, adjustedTargetEth.month, adjustedTargetEth.day);

  const taxInfo = calculateEthiopianIncomeTax(params.monthlySalary);
  const projectedPayoutAtCompletion =
    Math.round(taxInfo.netMonthlySalary * payoutMonths * 100) / 100;
  const totalPayout = eligible ? projectedPayoutAtCompletion : 0;
  const totalIncomeTaxDeducted = eligible
    ? Math.round(taxInfo.tax * payoutMonths * 100) / 100
    : 0;

  return {
    track,
    trackLabelAm,
    trackLabelEn,
    requiredYears,
    payoutMonths,
    oathDateIso,
    oathDateEcLabelAm: oathLbl.am,
    oathDateEcLabelEn: oathLbl.en,
    asOfDateIso,
    asOfDateEcLabelAm: asOfLbl.am,
    asOfDateEcLabelEn: asOfLbl.en,
    grossDays: grossSpan.totalDays,
    grossYears: grossSpan.years,
    grossMonths: grossSpan.months,
    grossDaysRem: grossSpan.daysRem,
    grossExactYears: grossSpan.exactYears,
    hadInterruption: interruptedDays > 0,
    interruptedDays,
    netDays: netSpan.totalDays,
    netYears: netSpan.years,
    netMonths: netSpan.months,
    netDaysRem: netSpan.daysRem,
    netExactYears: netSpan.exactYears,
    eligible,
    daysRemainingToTarget,
    targetCompletionIso,
    targetCompletionEcLabelAm: targetLbl.am,
    targetCompletionEcLabelEn: targetLbl.en,
    monthlyGrossSalary: taxInfo.monthlySalary,
    monthlyIncomeTax: taxInfo.tax,
    totalIncomeTaxDeducted,
    taxRatePercent: taxInfo.ratePercent,
    taxBracketLabelAm: taxInfo.bracketLabelAm,
    taxBracketLabelEn: taxInfo.bracketLabelEn,
    netMonthlySalary: taxInfo.netMonthlySalary,
    totalPayout,
    projectedPayoutAtCompletion,
  };
}

