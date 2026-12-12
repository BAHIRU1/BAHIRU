import React, { useMemo, useState } from 'react';
import { Calculator, CalendarCheck2, FileCheck2, PlusCircle, Save } from 'lucide-react';
import { Language, PersonnelRecord } from '../types/erp';
import { t } from '../i18n/translations';
import { formatEthiopicShort } from '../utils/ethiopianCalendar';
import {
  SERVICE_PAYMENT_TIERS,
  SevenTenContractTrack,
  calculateMilitaryServicePayment,
  calculateSevenTenContractPay,
  computeServiceBreakDays,
  getFiscalYearBounds,
  getFiscalYearFromIso,
  resolveSevenTenTrackFromRank,
} from '../utils/servicePayment';
import { EthiopianDateInput } from './EthiopianDateInput';
import { ReportExportToolbar } from './ReportExportToolbar';
import { StatusText } from './UIPrimitives';

type PaymentCalcMode = 'sevenTen' | 'fyTiers';
type SevenTenRosterFilter = 'ALL' | 'ELIGIBLE' | 'INTERRUPTED';

function formatAmount(amount: number): string {
  return `${amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export function ServicePaymentPanel({
  personnel,
  lang,
  onExported,
  onCreateDischargeFromCalc,
  onSaveInterruption,
}: {
  personnel: PersonnelRecord[];
  lang: Language;
  onExported: (msg: string) => void;
  onCreateDischargeFromCalc?: (member: PersonnelRecord, asOfDate: string, monthlySalary: number) => void;
  onSaveInterruption?: (memberId: string, interruptedServiceDays: number) => void;
}) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultFiscalYear = useMemo(() => getFiscalYearFromIso(todayIso), [todayIso]);

  const [calcMode, setCalcMode] = useState<PaymentCalcMode>('sevenTen');
  const [fiscalYearEc, setFiscalYearEc] = useState<number>(defaultFiscalYear);
  const [rosterFilter, setRosterFilter] = useState<'ALL' | 'ELIGIBLE'>('ELIGIBLE');
  const [sevenTenFilter, setSevenTenFilter] = useState<SevenTenRosterFilter>('ALL');

  const [selectedId, setSelectedId] = useState<string>(personnel[0]?.id ?? '');
  const selectedMember = personnel.find((p) => p.id === selectedId) ?? personnel[0] ?? null;

  const [customSalary, setCustomSalary] = useState<string>('');
  const [customOathDate, setCustomOathDate] = useState<string>('');

  // 7/10 Contract specific inputs
  const [asOfDateIso, setAsOfDateIso] = useState<string>(todayIso);
  const [trackOverride, setTrackOverride] = useState<'AUTO' | SevenTenContractTrack>('AUTO');
  const [customInterruptedDays, setCustomInterruptedDays] = useState<string>('');
  const [breakFromIso, setBreakFromIso] = useState<string>('2022-01-01');
  const [breakToIso, setBreakToIso] = useState<string>('2022-07-01');

  const fiscalBounds = useMemo(() => getFiscalYearBounds(fiscalYearEc), [fiscalYearEc]);
  const fiscalYearChoices = useMemo(() => {
    const list: number[] = [];
    for (let y = defaultFiscalYear - 2; y <= defaultFiscalYear + 6; y += 1) {
      list.push(y);
    }
    return list;
  }, [defaultFiscalYear]);

  const activeOathDate =
    customOathDate || selectedMember?.oathDate || selectedMember?.serviceStartDate || fiscalBounds.endIso;
  const activeSalary =
    customSalary !== '' ? Math.max(0, Number(customSalary) || 0) : selectedMember?.baseSalaryETB ?? 0;
  const activeInterruptedDays =
    customInterruptedDays !== ''
      ? Math.max(0, Math.round(Number(customInterruptedDays) || 0))
      : selectedMember?.interruptedServiceDays ?? 0;

  const autoTrackForMember = useMemo(
    () =>
      resolveSevenTenTrackFromRank({
        rankCode: selectedMember?.rankCode,
        rankAm: selectedMember?.rankAm,
        rankEn: selectedMember?.rankEn,
      }),
    [selectedMember]
  );

  // FY Tier Payment Calculation
  const calc = useMemo(
    () =>
      calculateMilitaryServicePayment({
        monthlySalary: activeSalary,
        oathDateIso: activeOathDate,
        fiscalYearEc,
      }),
    [activeSalary, activeOathDate, fiscalYearEc]
  );

  const rosterCalculations = useMemo(
    () =>
      personnel.map((p) => {
        const oathIso = p.oathDate || p.serviceStartDate;
        const result = calculateMilitaryServicePayment({
          monthlySalary: p.baseSalaryETB,
          oathDateIso: oathIso,
          fiscalYearEc,
        });
        return { member: p, result };
      }),
    [personnel, fiscalYearEc]
  );

  const eligibleRoster = useMemo(
    () => rosterCalculations.filter((r) => r.result.eligible),
    [rosterCalculations]
  );

  const displayedRoster = useMemo(
    () => (rosterFilter === 'ELIGIBLE' ? eligibleRoster : rosterCalculations),
    [rosterCalculations, eligibleRoster, rosterFilter]
  );

  const eligibleCount = eligibleRoster.length;

  const totalEligiblePayout = useMemo(
    () =>
      Math.round(
        eligibleRoster.reduce((acc, row) => acc + row.result.totalServicePayment, 0) * 100
      ) / 100,
    [eligibleRoster]
  );

  // 7/10 Contract Payment Calculation
  const sevenTenCalc = useMemo(
    () =>
      calculateSevenTenContractPay({
        monthlySalary: activeSalary,
        oathDateIso: activeOathDate,
        asOfDateIso,
        rankCode: selectedMember?.rankCode,
        rankAm: selectedMember?.rankAm,
        rankEn: selectedMember?.rankEn,
        trackOverride: trackOverride === 'AUTO' ? undefined : trackOverride,
        interruptedDays: activeInterruptedDays,
        serviceBreakPeriods: selectedMember?.serviceBreakPeriods,
      }),
    [
      activeSalary,
      activeOathDate,
      asOfDateIso,
      selectedMember,
      trackOverride,
      activeInterruptedDays,
    ]
  );

  const sevenTenRoster = useMemo(
    () =>
      personnel.map((p) => ({
        member: p,
        result: calculateSevenTenContractPay({
          monthlySalary: p.baseSalaryETB,
          oathDateIso: p.oathDate || p.serviceStartDate,
          asOfDateIso,
          rankCode: p.rankCode,
          rankAm: p.rankAm,
          rankEn: p.rankEn,
          interruptedDays: p.interruptedServiceDays,
          serviceBreakPeriods: p.serviceBreakPeriods,
        }),
      })),
    [personnel, asOfDateIso]
  );

  const sevenTenEligibleRoster = useMemo(
    () => sevenTenRoster.filter((r) => r.result.eligible),
    [sevenTenRoster]
  );
  const sevenTenInterruptedRoster = useMemo(
    () => sevenTenRoster.filter((r) => r.result.hadInterruption),
    [sevenTenRoster]
  );
  const displayedSevenTenRoster = useMemo(() => {
    if (sevenTenFilter === 'ELIGIBLE') return sevenTenEligibleRoster;
    if (sevenTenFilter === 'INTERRUPTED') return sevenTenInterruptedRoster;
    return sevenTenRoster;
  }, [sevenTenFilter, sevenTenRoster, sevenTenEligibleRoster, sevenTenInterruptedRoster]);

  const totalSevenTenPayout = useMemo(
    () =>
      Math.round(
        sevenTenEligibleRoster.reduce((sum, r) => sum + r.result.totalPayout, 0) * 100
      ) / 100,
    [sevenTenEligibleRoster]
  );

  const exportReport =
    calcMode === 'sevenTen'
      ? {
          filePrefix: 'ENDF-7-10-Contract-Pay',
          titleAm: 'የ7/10 ፊርማ ውል (7 ዓመት ወታደር / 10 ዓመት መኮንን) የአገልግሎት ክፍያ ሪፖርት',
          titleEn: '7/10 Contract Signature Service Payment Report (7 Yr Soldier / 10 Yr Officer)',
          headers: [
            t(lang, 'መለያ ቁጥር', 'Mil. ID'),
            t(lang, 'ሙሉ ስም', 'Member Name'),
            t(lang, 'ማዕረግ', 'Rank'),
            t(lang, 'የ7/10 ምድብ', '7/10 Track'),
            t(lang, 'ቃለ መሃላ (ኢትዮ)', 'Oath Date (EC)'),
            t(lang, 'የተቆረጠ ቀን', 'Break Days'),
            t(lang, 'የተጣራ አገልግሎት', 'Net Continuous'),
            t(lang, 'የወር ደመወዝ', 'Gross Monthly'),
            t(lang, 'የወር ግብር', 'Monthly Tax'),
            t(lang, 'የተጣራ ወር', 'Net Monthly'),
            t(lang, 'የ7/10 ክፍያ (ETB)', '7/10 Payout (ETB)'),
          ],
          rows: displayedSevenTenRoster.map(({ member, result }) => [
            member.militaryId,
            lang === 'am' ? member.fullNameAm : member.fullNameEn,
            lang === 'am' ? member.rankAm : member.rankEn,
            result.track === 'officer'
              ? t(lang, 'መኮንን (10ዓ · 2ወር)', 'Officer (10y · 2m)')
              : t(lang, 'ወታደር (7ዓ · 1ወር)', 'Soldier (7y · 1m)'),
            lang === 'am' ? result.oathDateEcLabelAm : result.oathDateEcLabelEn,
            result.interruptedDays,
            `${result.netYears}${t(lang, 'ዓ', 'y')} ${result.netMonths}${t(lang, 'ወ', 'm')} ${result.netDaysRem}${t(lang, 'ቀ', 'd')}`,
            result.monthlyGrossSalary,
            result.monthlyIncomeTax,
            result.netMonthlySalary,
            result.totalPayout,
          ]),
        }
      : {
          filePrefix: `ENDF-Service-Pay-FY${fiscalYearEc}`,
          titleAm: `የ${fiscalYearEc} ዓ.ም በጀት ዓመት የሰራዊት አገልግሎት ክፍያ ሪፖርት — የሚሞላቸው ብቻ (${fiscalBounds.startEcLabelAm} – ${fiscalBounds.endEcLabelAm})`,
          titleEn: `FY ${fiscalYearEc} EC Military Service Payment Report — Eligible Only (${fiscalBounds.startEcLabelEn} – ${fiscalBounds.endEcLabelEn})`,
          headers: [
            t(lang, 'መለያ ቁጥር', 'Mil. ID'),
            t(lang, 'ሙሉ ስም', 'Member Name'),
            t(lang, 'ቃለ መሃላ ቀን (ኢትዮ)', 'Oath Date (EC)'),
            t(lang, 'የአገልግሎት ዘመን (በኢትዮ ቀን)', 'Service Years (EC)'),
            t(lang, 'የአገልግሎት እርከን', 'Service Tier'),
            t(lang, 'የወር ብዜት', 'Multiplier'),
            t(lang, 'የወር ደመወዝ (ETB)', 'Monthly Salary'),
            t(lang, 'የስራ ግብር (ETB)', 'Income Tax'),
            t(lang, 'የተጣራ ወር ደመወዝ', 'Net Monthly'),
            t(lang, 'የበጀት ዓመቱ ክፍያ (ETB)', `FY ${fiscalYearEc} Pay (ETB)`),
          ],
          rows: eligibleRoster.map(({ member, result }) => [
            member.militaryId,
            lang === 'am' ? member.fullNameAm : member.fullNameEn,
            lang === 'am' ? result.oathDateEcLabelAm : result.oathDateEcLabelEn,
            `${result.exactYears.toFixed(4)} (${result.completedYears}${t(lang, 'ዓ', 'y')} ${result.remainingMonths}${t(lang, 'ወ', 'm')} ${result.remainingDays}${t(lang, 'ቀ', 'd')})`,
            result.tier ? (lang === 'am' ? result.tier.rangeLabelAm : result.tier.rangeLabelEn) : '—',
            result.tier ? (lang === 'am' ? result.tier.multiplierLabelAm : result.tier.multiplierLabelEn) : '0',
            result.monthlyGrossSalary,
            result.monthlyIncomeTax,
            result.netMonthlySalary,
            result.totalServicePayment,
          ]),
        };

  return (
    <div className="space-y-5 border border-slate-300 bg-white p-5">
      {/* Top Mode Switcher & Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setCalcMode('sevenTen')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                calcMode === 'sevenTen'
                  ? 'bg-[#1B4332] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'የ7/10 ፊርማ ውል (7 / 10 ዓመት)', '7/10 Contract Rule (7 / 10 Yr)')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCalcMode('fyTiers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                calcMode === 'fyTiers'
                  ? 'bg-[#1B4332] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>{t(lang, 'የበጀት ዓመት እርከን (7–40 ዓመት)', 'FY Service Tiers (7–40 Yr)')}</span>
            </button>
          </div>
          {calcMode === 'sevenTen' ? (
            <p className="text-xs text-slate-600">
              {t(
                lang,
                'መሰረታዊ ወታደር ምንም ያልተቆራረጠ 7 ዓመት ሲያገለግል የ1 ወር ደመወዝ የስራ ግብር ተቆርጦ ይከፈለዋል፤ መኮንን በተከታታይ 10 ዓመት ሲሰራ የ2 ወር ደመወዝ የስራ ግብር ተቀንሶ ይከፈለዋል — አቋርጦ ከተመለሰ የቆረጠበት ጊዜ ከአገልግሎቱ ይቀነሳል።',
                'Basic Soldier must serve 7 continuous uninterrupted years for 1 month net salary (income tax deducted); Officer must serve 10 continuous years for 2 months net salary (income tax deducted). Any break-in-service period is subtracted before calculation.'
              )}
            </p>
          ) : (
            <p className="text-xs text-slate-600">
              {t(
                lang,
                `የበጀት ዓመት ${fiscalYearEc} ዓ.ም (${fiscalBounds.startEcLabelAm} – ${fiscalBounds.endEcLabelAm}) — የአገልግሎት ዘመን በኢትዮጵያ ቀን አቆጣጠር እስከ ሰኔ 30 ይሰላል።`,
                `FY ${fiscalYearEc} EC (${fiscalBounds.startEcLabelEn} – ${fiscalBounds.endEcLabelEn}) — calculated in Ethiopian Calendar up to Sene 30.`
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ReportExportToolbar report={exportReport} lang={lang} onExported={onExported} />
        </div>
      </div>

      {calcMode === 'sevenTen' ? (
        <>
          {/* 2-Column 7/10 Legal Rule Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              className={`border p-3.5 text-xs ${
                sevenTenCalc.track === 'soldier'
                  ? 'border-[#1B4332] bg-[#1B4332]/[0.04]'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span>{t(lang, '1. መሰረታዊ ወታደር / ባለሌላ ማዕረግ (7 ዓመት ውል)', '1. Basic Soldier / NCO (7-Year Contract)')}</span>
                <span className="font-mono text-[#1B4332] tabular-nums">
                  7 {t(lang, 'ዓመት', 'Yrs')} → ×1 {t(lang, 'ወር', 'Mo')}
                </span>
              </div>
              <p className="mt-1 text-slate-600">
                {t(
                  lang,
                  'ምንም ያልተቆራረጠ 7 ዓመት በተከታታይ ሲያገለግል የ1 ወር ደመወዝ የስራ ግብር ተቆርጦ ይከፈለዋል። አቋርጦ ከተመለሰ የቆረጠበት ቀን ይቀነሳል።',
                  'Requires 7 continuous uninterrupted years -> paid 1 month salary after income tax deduction. Interrupted breaks are subtracted.'
                )}
              </p>
            </div>
            <div
              className={`border p-3.5 text-xs ${
                sevenTenCalc.track === 'officer'
                  ? 'border-[#1B4332] bg-[#1B4332]/[0.04]'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                <span>{t(lang, '2. መኮንን (ም/መ/አለቃ እና በላይ — 10 ዓመት ውል)', '2. Commissioned Officer (2LT+ — 10-Year Contract)')}</span>
                <span className="font-mono text-[#1B4332] tabular-nums">
                  10 {t(lang, 'ዓመት', 'Yrs')} → ×2 {t(lang, 'ወር', 'Mos')}
                </span>
              </div>
              <p className="mt-1 text-slate-600">
                {t(
                  lang,
                  'በተከታታይ 10 ዓመት ሲያገለግል የ2 ወር ደመወዝ የስራ ግብር ተቀንሶ ይከፈለዋል። አቋርጦ ከተመለሰ የቆረጠበት ጊዜ ከአገልግሎቱ ይቀነሳል።',
                  'Requires 10 continuous years -> paid 2 months salary after income tax deduction. Any service interruption is deducted first.'
                )}
              </p>
            </div>
          </div>

          {/* Interactive 7/10 Calculator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">
                {t(lang, 'የ7/10 አገልግሎት እና የመቋረጥ ስሌት መቆጣጠሪያ', '7/10 Continuity & Interruption Calculator')}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'የሰራዊት አባል', 'Personnel Member')}
                </label>
                <select
                  value={selectedMember?.id ?? ''}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setCustomSalary('');
                    setCustomOathDate('');
                    setCustomInterruptedDays('');
                    setTrackOverride('AUTO');
                  }}
                  className="w-full border border-slate-300 bg-white px-3 py-2"
                >
                  {personnel.map((p) => {
                    const tr = resolveSevenTenTrackFromRank(p);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({p.rankAm} ·{' '}
                        {tr === 'officer' ? t(lang, 'መኮንን 10ዓ', 'Officer 10y') : t(lang, 'ወታደር 7ዓ', 'Soldier 7y')})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'የውል ምድብ (በማዕረግ)', 'Contract Track')}
                  </label>
                  <select
                    value={trackOverride}
                    onChange={(e) => setTrackOverride(e.target.value as 'AUTO' | SevenTenContractTrack)}
                    className="w-full border border-slate-300 bg-white px-2.5 py-2"
                  >
                    <option value="AUTO">
                      {t(
                        lang,
                        `ራስ-ሰር: ${autoTrackForMember === 'officer' ? 'መኮንን (10ዓ / 2ወር)' : 'ወታደር (7ዓ / 1ወር)'}`,
                        `Auto: ${autoTrackForMember === 'officer' ? 'Officer (10y/2m)' : 'Soldier (7y/1m)'}`
                      )}
                    </option>
                    <option value="soldier">{t(lang, 'መሰረታዊ ወታደር (7 ዓመት / 1 ወር)', 'Basic Soldier (7 Yr / 1 Mo)')}</option>
                    <option value="officer">{t(lang, 'መኮንን (10 ዓመት / 2 ወር)', 'Officer (10 Yr / 2 Mos)')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'የወር መሰረታዊ ደመወዝ (ETB)', 'Monthly Base Salary (ETB)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeSalary}
                    onChange={(e) => setCustomSalary(e.target.value)}
                    className="w-full border border-slate-300 bg-white px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'ቃለ መሃላ / የውል ፊርማ ቀን (ኢትዮ)', 'Oath / Enlistment Date (EC)')}
                </label>
                <EthiopianDateInput
                  valueIso={activeOathDate}
                  onChangeIso={setCustomOathDate}
                  lang={lang}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'ስሌት የሚሠራበት ቀን (ኢትዮ)', 'Evaluation / As-Of Date (EC)')}
                </label>
                <EthiopianDateInput
                  valueIso={asOfDateIso}
                  onChangeIso={setAsOfDateIso}
                  lang={lang}
                />
              </div>

              {/* Interruption Break Box */}
              <div className="border border-slate-200 bg-white p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {t(lang, 'የአገልግሎት ቀጣይነት (አቋርጦ ከተመለሰ)', 'Service Continuity & Breaks')}
                  </span>
                  <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                    {activeInterruptedDays > 0
                      ? t(lang, `−${activeInterruptedDays} ቀን ተቀንሷል`, `−${activeInterruptedDays} days`)
                      : t(lang, 'ምንም ያልተቆራረጠ', 'Uninterrupted')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomInterruptedDays('0')}
                    className={`px-2.5 py-1.5 border text-[11px] font-medium ${
                      activeInterruptedDays === 0
                        ? 'border-[#1B4332] bg-[#1B4332] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, 'ምንም ያልተቆራረጠ (0 ቀን)', 'Continuous (0 Days)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeInterruptedDays === 0) {
                        const computed = computeServiceBreakDays(breakFromIso, breakToIso) || 180;
                        setCustomInterruptedDays(String(computed));
                      }
                    }}
                    className={`px-2.5 py-1.5 border text-[11px] font-medium ${
                      activeInterruptedDays > 0
                        ? 'border-amber-700 bg-amber-700 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, 'አቋርጦ የተመለሰ (ቀን ቀንስ)', 'Interrupted & Returned')}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    {t(lang, 'የተቋረጠባቸው ቀናት ብዛት (ቀጥታ ያስገቡ ወይም ከቀን ያስሉ)', 'Interrupted Days (enter or compute from dates)')}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={activeInterruptedDays}
                      onChange={(e) => setCustomInterruptedDays(e.target.value)}
                      className="w-28 border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                    />
                    <span className="text-[11px] text-slate-500">{t(lang, 'ቀናት ይቀነሳል', 'days deducted')}</span>
                    {onSaveInterruption && selectedMember && (
                      <button
                        type="button"
                        onClick={() => onSaveInterruption(selectedMember.id, activeInterruptedDays)}
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#1B4332] text-[#1B4332] bg-white hover:bg-[#1B4332]/5 text-[11px] font-medium whitespace-nowrap shrink-0"
                      >
                        <Save className="h-3 w-3" />
                        <span>{t(lang, 'መዝግብ', 'Save Break')}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-2 space-y-1.5">
                  <div className="text-[11px] text-slate-500">
                    {t(lang, 'የተቋረጠበትን ጊዜ ከቀን እስከ ቀን አስላ፦', 'Compute Break Days from EC Date Range:')}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[10px] text-slate-500 shrink-0">{t(lang, 'ከ:', 'From:')}</span>
                      <div className="flex-1">
                        <EthiopianDateInput valueIso={breakFromIso} onChangeIso={setBreakFromIso} lang={lang} />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-[10px] text-slate-500 shrink-0">{t(lang, 'እስከ:', 'To:')}</span>
                      <div className="flex-1">
                        <EthiopianDateInput valueIso={breakToIso} onChangeIso={setBreakToIso} lang={lang} />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const d = computeServiceBreakDays(breakFromIso, breakToIso);
                      setCustomInterruptedDays(String(d));
                    }}
                    className="w-full px-2.5 py-1 border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700"
                  >
                    {t(
                      lang,
                      `የቆረጠበትን (${computeServiceBreakDays(breakFromIso, breakToIso)} ቀን) አስገባ`,
                      `Apply Break Span (${computeServiceBreakDays(breakFromIso, breakToIso)} days)`
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCustomSalary('');
                    setCustomOathDate('');
                    setCustomInterruptedDays('');
                    setAsOfDateIso(todayIso);
                    setTrackOverride('AUTO');
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  {t(lang, 'ወደ አባሉ ዋና መረጃ መልስ', 'Reset to Member Record')}
                </button>
                {onCreateDischargeFromCalc && selectedMember && (
                  <button
                    type="button"
                    onClick={() => onCreateDischargeFromCalc(selectedMember, asOfDateIso, activeSalary)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>{t(lang, 'በሰናብት መዝገብ አካትት', 'Add to Discharge Case')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Transparent 7/10 Breakdown */}
            <div className="lg:col-span-7 border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <CalendarCheck2 className="h-4 w-4 text-[#1B4332]" />
                  <span>
                    {t(lang, 'የ7/10 ፊርማ ውል ስሌት', '7/10 Contract Breakdown')}
                    {selectedMember ? ` — ${lang === 'am' ? selectedMember.fullNameAm : selectedMember.fullNameEn}` : ''}
                  </span>
                </div>
                <StatusText
                  tone={sevenTenCalc.eligible ? 'success' : 'warning'}
                  label={
                    sevenTenCalc.eligible
                      ? t(
                          lang,
                          `ብቁ ነው · ${sevenTenCalc.requiredYears} ዓመት ተሟልቷል (×${sevenTenCalc.payoutMonths} ወር)`,
                          `Eligible · ${sevenTenCalc.requiredYears} Yrs Met (×${sevenTenCalc.payoutMonths} Mos)`
                        )
                      : t(
                          lang,
                          `ገና አልሞላም · ${sevenTenCalc.daysRemainingToTarget} ቀን ይቀራል`,
                          `Not Yet Eligible · ${sevenTenCalc.daysRemainingToTarget} days left`
                        )
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">
                    {t(lang, '1. የተጣራ ተከታታይ አገልግሎት', '1. Net Continuous Service')}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {sevenTenCalc.netYears}{t(lang, 'ዓ', 'y')} {sevenTenCalc.netMonths}{t(lang, 'ወ', 'm')} {sevenTenCalc.netDaysRem}{t(lang, 'ቀ', 'd')}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                    {sevenTenCalc.grossExactYears.toFixed(2)} {t(lang, 'ጠቅላላ', 'gross')}
                    {sevenTenCalc.hadInterruption
                      ? ` − ${sevenTenCalc.interruptedDays}${t(lang, 'ቀ መቋረጥ', 'd break')}`
                      : ` · ${t(lang, 'ምንም ያልተቆራረጠ', 'continuous')}`}
                  </div>
                </div>

                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">
                    {t(lang, '2. የ7/10 መስፈርት እና ብዜት', '2. 7/10 Requirement & Months')}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {sevenTenCalc.requiredYears} {t(lang, 'ዓመት', 'Yrs')} → ×{sevenTenCalc.payoutMonths} {t(lang, 'ወር', 'Mo')}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {sevenTenCalc.track === 'officer'
                      ? t(lang, 'መኮንን (10 ዓመት)', 'Officer (10 Yrs)')
                      : t(lang, 'መሰረታዊ ወታደር (7 ዓመት)', 'Basic Soldier (7 Yrs)')}
                  </div>
                </div>

                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">{t(lang, '3. የወር ደመወዝ እና የስራ ግብር', '3. Monthly Pay & Tax')}</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatAmount(sevenTenCalc.monthlyGrossSalary)}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-red-700 tabular-nums">
                    {t(lang, 'የስራ ግብር', 'Tax')}: -{formatAmount(sevenTenCalc.monthlyIncomeTax)} ({sevenTenCalc.taxRatePercent}%)
                  </div>
                </div>

                <div className="border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t(lang, '4. የተጣራ የወር ደመወዝ', '4. Net Monthly Pay')}</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatAmount(sevenTenCalc.netMonthlySalary)}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                    {t(lang, 'ቃለ መሃላ', 'Oath')}: {lang === 'am' ? sevenTenCalc.oathDateEcLabelAm : sevenTenCalc.oathDateEcLabelEn}
                  </div>
                </div>
              </div>

              {/* Continuity Deduction Summary Strip */}
              <div className="border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[11px] font-mono text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t(lang, 'ጠቅላላ ቀናት', 'Gross Days')}: {sevenTenCalc.grossDays} − {t(lang, 'የተቆረጠ', 'Break')}:{' '}
                  <strong className={sevenTenCalc.hadInterruption ? 'text-amber-700' : 'text-slate-900'}>
                    {sevenTenCalc.interruptedDays}
                  </strong>{' '}
                  = {t(lang, 'የተጣራ ቀናት', 'Net')}: <strong>{sevenTenCalc.netDays}</strong> ({sevenTenCalc.netExactYears.toFixed(4)}{' '}
                  {t(lang, 'ዓመት', 'yrs')})
                </span>
                <span>
                  {t(lang, `የ${sevenTenCalc.requiredYears} ዓመት መሙያ ቀን`, `${sevenTenCalc.requiredYears}-Yr Completion Date`)}:{' '}
                  <strong>{lang === 'am' ? sevenTenCalc.targetCompletionEcLabelAm : sevenTenCalc.targetCompletionEcLabelEn}</strong>
                </span>
              </div>

              {/* Total Payout Result Banner */}
              <div
                className={`border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  sevenTenCalc.eligible
                    ? 'border-[#1B4332]/30 bg-[#1B4332]/[0.04]'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="text-xs text-slate-700">
                  {sevenTenCalc.eligible ? (
                    <>
                      <span className="font-semibold text-slate-900">
                        {t(lang, 'የሚከፈል የ7/10 ውል ክፍያ (ከስራ ግብር በኋላ):', 'Payable 7/10 Contract Amount (Net after Tax):')}
                      </span>{' '}
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatAmount(sevenTenCalc.netMonthlySalary)} × {sevenTenCalc.payoutMonths} {t(lang, 'ወር', 'mos')} ·{' '}
                        {t(lang, 'ጠቅላላ የተቀነሰ ግብር', 'Total Tax Deducted')}: -{formatAmount(sevenTenCalc.totalIncomeTaxDeducted)}
                      </span>
                    </>
                  ) : (
                    <span className="text-amber-900">
                      {t(
                        lang,
                        `${sevenTenCalc.hadInterruption ? `የተቆረጠ ${sevenTenCalc.interruptedDays} ቀን ከተቀነሰ በኋላ ` : ''}የተጣራ አገልግሎት (${sevenTenCalc.netExactYears.toFixed(2)} ዓመት) ከ${sevenTenCalc.requiredYears} ዓመት በታች ነው — ሲሞላ (${sevenTenCalc.targetCompletionEcLabelAm}) ${formatAmount(sevenTenCalc.projectedPayoutAtCompletion)} ይከፈላል።`,
                        `${sevenTenCalc.hadInterruption ? `After deducting ${sevenTenCalc.interruptedDays} break days, net` : 'Net'} service (${sevenTenCalc.netExactYears.toFixed(2)} yrs) is below ${sevenTenCalc.requiredYears} yrs — projected payout on ${sevenTenCalc.targetCompletionEcLabelEn}: ${formatAmount(sevenTenCalc.projectedPayoutAtCompletion)}.`
                      )}
                    </span>
                  )}
                </div>
                <div
                  className={`font-mono text-xl font-bold tabular-nums shrink-0 ${
                    sevenTenCalc.eligible ? 'text-[#1B4332]' : 'text-amber-800'
                  }`}
                >
                  {formatAmount(sevenTenCalc.totalPayout)}
                </div>
              </div>
            </div>
          </div>

          {/* Full 7/10 Compliance Roster */}
          <div className="border border-slate-200 overflow-x-auto">
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {t(lang, 'የ7/10 ፊርማ ውል አባላት ዝርዝር (ወታደር 7ዓ / መኮንን 10ዓ)', '7/10 Contract Signature Compliance Ledger')}
                </span>
                <div className="inline-flex border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setSevenTenFilter('ALL')}
                    className={`px-2.5 py-1 text-[11px] font-medium ${
                      sevenTenFilter === 'ALL' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, `ሁሉም (${sevenTenRoster.length})`, `All (${sevenTenRoster.length})`)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSevenTenFilter('ELIGIBLE')}
                    className={`px-2.5 py-1 text-[11px] font-medium border-l border-slate-300 ${
                      sevenTenFilter === 'ELIGIBLE' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, `7/10 ብቁ (${sevenTenEligibleRoster.length})`, `Eligible (${sevenTenEligibleRoster.length})`)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSevenTenFilter('INTERRUPTED')}
                    className={`px-2.5 py-1 text-[11px] font-medium border-l border-slate-300 ${
                      sevenTenFilter === 'INTERRUPTED' ? 'bg-amber-700 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, `ያቋረጡ (${sevenTenInterruptedRoster.length})`, `Interrupted (${sevenTenInterruptedRoster.length})`)}
                  </button>
                </div>
              </div>
              <span className="font-mono text-slate-700 tabular-nums">
                {t(lang, 'ጠቅላላ የሚከፈል 7/10 ክፍያ', 'Total 7/10 Payable')}:{' '}
                <strong>{formatAmount(totalSevenTenPayout)}</strong>
              </span>
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">{t(lang, 'አባል እና ማዕረግ', 'Member & Rank')}</th>
                  <th className="py-2.5 px-4">{t(lang, 'የ7/10 ውል ምድብ', '7/10 Track')}</th>
                  <th className="py-2.5 px-4">{t(lang, 'ቃለ መሃላ', 'Oath Date')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተቆረጠ ቀን', 'Break')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተጣራ አገልግሎት', 'Net Service')}</th>
                  <th className="py-2.5 px-4">{t(lang, '7/10 ሁኔታ', 'Status')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተጣራ ወር ደመወዝ', 'Net Monthly')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የ7/10 ክፍያ', '7/10 Pay')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {displayedSevenTenRoster.map(({ member, result }) => (
                  <tr
                    key={member.id}
                    onClick={() => {
                      setSelectedId(member.id);
                      setCustomSalary('');
                      setCustomOathDate('');
                      setCustomInterruptedDays('');
                      setTrackOverride('AUTO');
                    }}
                    className={`cursor-pointer ${
                      selectedMember?.id === member.id ? 'bg-emerald-950/[0.04]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{lang === 'am' ? member.fullNameAm : member.fullNameEn}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {member.militaryId} · {lang === 'am' ? member.rankAm : member.rankEn}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono">
                      {result.track === 'officer'
                        ? t(lang, 'መኮንን (10ዓ · ×2ወር)', 'Officer (10y · ×2m)')
                        : t(lang, 'ወታደር (7ዓ · ×1ወር)', 'Soldier (7y · ×1m)')}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {formatEthiopicShort(result.oathDateIso, lang)} {lang === 'am' ? 'ዓ.ም' : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {result.hadInterruption ? (
                        <span className="text-amber-700 font-semibold">−{result.interruptedDays}{t(lang, 'ቀ', 'd')}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div>{result.netExactYears.toFixed(2)} {t(lang, 'ዓ', 'y')}</div>
                      <div className="text-[10px] text-slate-500">
                        {result.netYears}{t(lang, 'ዓ', 'y')} {result.netMonths}{t(lang, 'ወ', 'm')} {result.netDaysRem}{t(lang, 'ቀ', 'd')}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {result.eligible ? (
                        <StatusText
                          tone="success"
                          label={t(
                            lang,
                            `${result.requiredYears} ዓመት ተሟልቷል (×${result.payoutMonths} ወር)`,
                            `${result.requiredYears}y Met (×${result.payoutMonths}m)`
                          )}
                        />
                      ) : (
                        <StatusText
                          tone="warning"
                          label={t(
                            lang,
                            `መሙያ: ${result.targetCompletionEcLabelAm}`,
                            `Due: ${result.targetCompletionEcLabelEn}`
                          )}
                        />
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>{formatAmount(result.netMonthlySalary)}</div>
                      <div className="text-[10px] text-red-700">-{formatAmount(result.monthlyIncomeTax)}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {result.eligible ? (
                        <span className="text-[#1B4332]">{formatAmount(result.totalPayout)}</span>
                      ) : (
                        <span className="text-slate-400">0 ETB</span>
                      )}
                    </td>
                  </tr>
                ))}
                {displayedSevenTenRoster.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {t(lang, 'በዚህ ማጣሪያ ውስጥ የተገኘ አባል የለም።', 'No personnel records match the selected 7/10 filter.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          {/* 7-Tier Fiscal Year Window Reference Scale */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {SERVICE_PAYMENT_TIERS.map((tier) => {
              const isCurrent = calc.tier?.minYears === tier.minYears;
              return (
                <div
                  key={tier.minYears}
                  className={`border px-3 py-2 text-xs transition-colors ${
                    isCurrent
                      ? 'border-[#1B4332] bg-[#1B4332]/5 text-slate-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="font-mono text-[10px] text-slate-500">
                    {lang === 'am' ? tier.rangeLabelAm : tier.rangeLabelEn}
                  </div>
                  <div className={`mt-0.5 font-semibold font-mono tabular-nums ${isCurrent ? 'text-[#1B4332]' : 'text-slate-900'}`}>
                    × {lang === 'am' ? tier.multiplierLabelAm : tier.multiplierLabelEn}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Calculator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">
                {t(lang, 'የበጀት ዓመት እና የአባል መረጃ መምረጫ', 'Fiscal Year & Member Selector')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'የበጀት ዓመት (ዓ.ም)', 'Fiscal Year (EC)')}
                  </label>
                  <select
                    value={fiscalYearEc}
                    onChange={(e) => setFiscalYearEc(Number(e.target.value))}
                    className="w-full border border-slate-300 bg-white px-3 py-2 font-mono"
                  >
                    {fiscalYearChoices.map((fy) => (
                      <option key={fy} value={fy}>
                        {fy} ዓ.ም ({t(lang, `ሀምሌ 01 ${fy - 1} – ሰኔ 30 ${fy}`, `Hamle 01 ${fy - 1} – Sene 30 ${fy}`)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'የበጀት ዓመት ገደብ (ኢትዮ)', 'FY Cutoff Date (EC)')}
                  </label>
                  <div className="border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-700">
                    {lang === 'am' ? fiscalBounds.endEcLabelAm : fiscalBounds.endEcLabelEn}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'የሰራዊት አባል', 'Personnel Member')}
                </label>
                <select
                  value={selectedMember?.id ?? ''}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setCustomSalary('');
                    setCustomOathDate('');
                  }}
                  className="w-full border border-slate-300 bg-white px-3 py-2"
                >
                  {personnel.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'ቃለ መሃላ የፈረመበት ቀን (በኢትዮጵያ ዘመን አቆጣጠር)', 'Oath Signing Date (Ethiopian Calendar)')}
                  </label>
                  <EthiopianDateInput
                    valueIso={activeOathDate}
                    onChangeIso={setCustomOathDate}
                    lang={lang}
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t(lang, 'የወር መሰረታዊ ደመወዝ (ETB)', 'Monthly Base Salary (ETB)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeSalary}
                    onChange={(e) => setCustomSalary(e.target.value)}
                    className="w-full border border-slate-300 bg-white px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCustomSalary('');
                    setCustomOathDate('');
                    setFiscalYearEc(defaultFiscalYear);
                  }}
                  className="px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                >
                  {t(lang, 'ወደ አባሉ ዋና መረጃ መልስ', 'Reset to Member Record')}
                </button>
                {onCreateDischargeFromCalc && selectedMember && (
                  <button
                    type="button"
                    onClick={() => onCreateDischargeFromCalc(selectedMember, fiscalBounds.endIso, activeSalary)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>{t(lang, 'በሰናብት መዝገብ አካትት', 'Add to Discharge Case')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Transparent Step-by-Step Breakdown */}
            <div className="lg:col-span-7 border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <CalendarCheck2 className="h-4 w-4 text-[#1B4332]" />
                  <span>
                    {t(lang, `የ${fiscalYearEc} በጀት ዓመት ስሌት`, `FY ${fiscalYearEc} Breakdown`)}
                    {selectedMember ? ` — ${lang === 'am' ? selectedMember.fullNameAm : selectedMember.fullNameEn}` : ''}
                  </span>
                </div>
                <StatusText
                  tone={calc.eligible ? 'success' : 'warning'}
                  label={
                    calc.eligible && calc.tier
                      ? t(
                          lang,
                          `በ${fiscalYearEc} ዓ.ም ብቁ: ${calc.tier.rangeLabelAm} (${calc.tier.multiplierLabelAm})`,
                          `Eligible in FY ${fiscalYearEc}: ${calc.tier.rangeLabelEn} (${calc.tier.multiplierLabelEn})`
                        )
                      : calc.nextEligibleFiscalYearEc && calc.nextTier
                      ? t(
                          lang,
                          `ለ${calc.nextEligibleFiscalYearEc} ዓ.ም ይተላለፋል (${calc.nextTier.minYears} ዓመት)`,
                          `Defers to FY ${calc.nextEligibleFiscalYearEc} (${calc.nextTier.minYears} yrs)`
                        )
                      : t(lang, 'ከ40.9999 ዓመት በላይ', 'Past 40.9999 yrs')
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">
                    {t(lang, `1. በኢትዮ ቀን ዘመን (እስከ ሰኔ 30 ${fiscalYearEc})`, `1. EC Service (As of Sene 30 ${fiscalYearEc})`)}
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {calc.exactYears.toFixed(4)} {t(lang, 'ዓመት', 'yrs')}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-600 tabular-nums">
                    {calc.completedYears} {t(lang, 'ዓመት', 'yr')} {calc.remainingMonths} {t(lang, 'ወር', 'mo')} {calc.remainingDays} {t(lang, 'ቀን', 'd')}
                    {calc.eligible ? ` · ×${calc.multiplierMonths}` : ''}
                  </div>
                </div>

                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">{t(lang, '2. የወር መሰረታዊ ደመወዝ', '2. Monthly Salary')}</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatAmount(calc.monthlyGrossSalary)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 font-mono">
                    {t(lang, 'ቃለ መሃላ', 'Oath')}: {lang === 'am' ? calc.oathDateEcLabelAm : calc.oathDateEcLabelEn}
                  </div>
                </div>

                <div className="border border-slate-200 p-3">
                  <div className="text-slate-500">{t(lang, '3. የወር የስራ ግብር ቅናሽ', '3. Monthly Income Tax')}</div>
                  <div className="mt-1 font-mono text-base font-semibold text-red-700 tabular-nums">
                    -{formatAmount(calc.monthlyIncomeTax)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {lang === 'am' ? calc.taxBracketLabelAm : calc.taxBracketLabelEn}
                  </div>
                </div>

                <div className="border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">{t(lang, '4. የተጣራ የወር ደመወዝ', '4. Net Monthly Salary')}</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatAmount(calc.netMonthlySalary)}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                    {formatAmount(calc.monthlyGrossSalary)} − {formatAmount(calc.monthlyIncomeTax)}
                  </div>
                </div>
              </div>

              <div
                className={`border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  calc.eligible
                    ? 'border-[#1B4332]/30 bg-[#1B4332]/[0.04]'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <div className="text-xs text-slate-700">
                  {calc.eligible ? (
                    <>
                      <span className="font-semibold text-slate-900">
                        {t(lang, `በ${fiscalYearEc} በጀት ዓመት የሚከፈል:`, `Payable in FY ${fiscalYearEc}:`)}
                      </span>{' '}
                      <span className="font-mono text-slate-600 tabular-nums">
                        ({formatAmount(calc.netMonthlySalary)} × {calc.multiplierMonths})
                      </span>
                    </>
                  ) : calc.nextEligibleFiscalYearEc && calc.nextTier ? (
                    <span className="text-amber-900">
                      {t(
                        lang,
                        `በ${fiscalYearEc} ዓ.ም ውስጥ (${calc.exactYears.toFixed(4)}) የእርከን ገደብ አላሟላም / አልፏል — ወደ ${calc.nextEligibleFiscalYearEc} በጀት ዓመት (${calc.nextTier.rangeLabelAm} → ${formatAmount(calc.projectedNextTierPayment)}) ይተላለፋል።`,
                        `Exact service ${calc.exactYears.toFixed(4)} yrs is outside FY ${fiscalYearEc} payout bands — carries over to FY ${calc.nextEligibleFiscalYearEc} (${calc.nextTier.rangeLabelEn} → ${formatAmount(calc.projectedNextTierPayment)}).`
                      )}
                    </span>
                  ) : (
                    <span className="text-slate-700">
                      {t(lang, 'ሁሉም የአገልግሎት ክፍያ እርከኖች (እስከ 40.9999) አልፈዋል።', 'All milestone tiers (up to 40.9999 yrs) have already passed.')}
                    </span>
                  )}
                </div>
                <div className={`font-mono text-xl font-bold tabular-nums shrink-0 ${calc.eligible ? 'text-[#1B4332]' : 'text-amber-800'}`}>
                  {formatAmount(calc.totalServicePayment)}
                </div>
              </div>
            </div>
          </div>

          {/* Full Personnel Service Payment Roster */}
          <div className="border border-slate-200 overflow-x-auto">
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {t(lang, `የ${fiscalYearEc} ዓ.ም የአገልግሎት ክፍያ ሰንጠረዥ`, `FY ${fiscalYearEc} Service Payment Ledger`)}
                </span>
                <div className="inline-flex border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setRosterFilter('ALL')}
                    className={`px-2.5 py-1 text-[11px] font-medium ${
                      rosterFilter === 'ALL' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, `ሁሉም (${rosterCalculations.length})`, `All (${rosterCalculations.length})`)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterFilter('ELIGIBLE')}
                    className={`px-2.5 py-1 text-[11px] font-medium border-l border-slate-300 ${
                      rosterFilter === 'ELIGIBLE' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t(lang, `በ${fiscalYearEc} ብቁ (${eligibleCount})`, `FY ${fiscalYearEc} Eligible (${eligibleCount})`)}
                  </button>
                </div>
              </div>
              <span className="font-mono text-slate-700 tabular-nums">
                {t(lang, `በ${fiscalYearEc} በጀት ዓመት ጠቅላላ ክፍያ`, `FY ${fiscalYearEc} Total Payable`)}:{' '}
                <strong>{formatAmount(totalEligiblePayout)}</strong>
              </span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">{t(lang, 'አባል', 'Member')}</th>
                  <th className="py-2.5 px-4">{t(lang, 'ቃለ መሃላ ቀን', 'Oath Date')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, `ዘመን (ሰኔ 30 ${fiscalYearEc})`, `Yrs (Sene 30 ${fiscalYearEc})`)}</th>
                  <th className="py-2.5 px-4">{t(lang, 'የበጀት ዓመት ሁኔታ', 'FY Status')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የወር ደመወዝ', 'Monthly Pay')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የስራ ግብር', 'Income Tax')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተጣራ ወር ደመወዝ', 'Net Monthly')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, `የ${fiscalYearEc} ክፍያ`, `FY ${fiscalYearEc} Pay`)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {displayedRoster.map(({ member, result }) => (
                  <tr
                    key={member.id}
                    onClick={() => {
                      setSelectedId(member.id);
                      setCustomSalary('');
                      setCustomOathDate('');
                    }}
                    className={`cursor-pointer ${
                      selectedMember?.id === member.id ? 'bg-emerald-950/[0.04]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{lang === 'am' ? member.fullNameAm : member.fullNameEn}</div>
                      <div className="font-mono text-[11px] text-slate-500">{member.militaryId}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {formatEthiopicShort(result.oathDateIso, lang)} {lang === 'am' ? 'ዓ.ም' : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div>{result.exactYears.toFixed(4)}</div>
                      <div className="text-[10px] text-slate-500">
                        {result.completedYears}{t(lang, 'ዓ', 'y')} {result.remainingMonths}{t(lang, 'ወ', 'm')} {result.remainingDays}{t(lang, 'ቀ', 'd')}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {result.eligible && result.tier ? (
                        <StatusText
                          tone="success"
                          label={t(
                            lang,
                            `${fiscalYearEc} ዓ.ም · ×${result.tier.multiplierLabelAm}`,
                            `FY ${fiscalYearEc} · ×${result.tier.multiplierLabelEn}`
                          )}
                        />
                      ) : result.nextEligibleFiscalYearEc && result.nextTier ? (
                        <StatusText
                          tone="warning"
                          label={t(
                            lang,
                            `ወደ ${result.nextEligibleFiscalYearEc} ይተላለፋል (${result.nextTier.minYears} ዓመት)`,
                            `Next: FY ${result.nextEligibleFiscalYearEc} (${result.nextTier.minYears} yrs)`
                          )}
                        />
                      ) : (
                        <StatusText tone="neutral" label={t(lang, 'ከ40.9999 በላይ', 'Past 40.9999')} />
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatAmount(result.monthlyGrossSalary)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700 whitespace-nowrap">
                      -{formatAmount(result.monthlyIncomeTax)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatAmount(result.netMonthlySalary)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {result.eligible ? (
                        <span className="text-[#1B4332]">{formatAmount(result.totalServicePayment)}</span>
                      ) : (
                        <span className="text-slate-400">0 ETB</span>
                      )}
                    </td>
                  </tr>
                ))}
                {displayedRoster.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {t(
                        lang,
                        `በ${fiscalYearEc} በጀት ዓመት (${fiscalBounds.startEcLabelAm} – ${fiscalBounds.endEcLabelAm}) ውስጥ የሚከፈላቸው አባላት የሉም።`,
                        `No personnel fall within a milestone window (.0000–.9999) during FY ${fiscalYearEc}.`
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
