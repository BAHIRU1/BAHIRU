import React, { useMemo, useState } from 'react';
import { CalendarClock, PlusCircle, Save, Scale } from 'lucide-react';
import { AwardRecord, Language, PersonnelRecord } from '../types/erp';
import { t } from '../i18n/translations';
import {
  ENDF_RANK_RETIREMENT_RULES,
  calculateStatutoryRetirement,
  resolveRankRetirementRule,
} from '../utils/retirementLaw';
import { EthiopianDateInput } from './EthiopianDateInput';
import { ReportExportToolbar } from './ReportExportToolbar';
import { StatusText, formatETB } from './UIPrimitives';

interface StatutoryRetirementPanelProps {
  personnel: PersonnelRecord[];
  awards: AwardRecord[];
  lang: Language;
  onExported: (msg: string) => void;
  onCreateRetirementCase: (
    member: PersonnelRecord,
    retirementDateIso: string,
    estimatedPensionETB: number
  ) => void;
  onUpdateMemberBirthOrRank?: (
    memberId: string,
    patch: Partial<PersonnelRecord>
  ) => void;
}

export function StatutoryRetirementPanel({
  personnel,
  awards,
  lang,
  onExported,
  onCreateRetirementCase,
  onUpdateMemberBirthOrRank,
}: StatutoryRetirementPanelProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [asOfIso, setAsOfIso] = useState<string>(todayIso);
  const [selectedId, setSelectedId] = useState<string>(personnel[0]?.id ?? '');
  const selectedMember = personnel.find((p) => p.id === selectedId) ?? personnel[0] ?? null;

  const [overrideBirthIso, setOverrideBirthIso] = useState<string>('');
  const [overrideRankCode, setOverrideRankCode] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<'ALL' | 'DUE' | 'SOON'>('ALL');

  const getAwardBonusFor = (memberId: string) =>
    awards
      .filter((a) => a.personnelId === memberId && a.status === 'Awarded')
      .reduce((acc, a) => acc + (a.pensionBonusPercent || 0), 0);

  const memberDefaultRule = selectedMember
    ? resolveRankRetirementRule(selectedMember.rankAm, selectedMember.rankEn, selectedMember.rankCode)
    : ENDF_RANK_RETIREMENT_RULES[0];

  const activeBirthIso = overrideBirthIso || selectedMember?.birthDate || '1980-01-01';
  const activeRankRule =
    (overrideRankCode
      ? ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === overrideRankCode)
      : undefined) ?? memberDefaultRule;

  const activeCalc = useMemo(
    () =>
      calculateStatutoryRetirement({
        birthDateIso: activeBirthIso,
        oathDateIso: selectedMember?.oathDate || selectedMember?.serviceStartDate,
        rankCode: activeRankRule.code,
        rankAm: activeRankRule.shortAm,
        rankEn: activeRankRule.rankEn,
        baseSalaryETB: selectedMember?.baseSalaryETB ?? 0,
        awardBonusPercent: selectedMember ? getAwardBonusFor(selectedMember.id) : 0,
        asOfDateIso: asOfIso,
      }),
    [activeBirthIso, activeRankRule, asOfIso, selectedMember, awards]
  );

  const rosterCalculations = useMemo(
    () =>
      personnel.map((member) => {
        const calc = calculateStatutoryRetirement({
          birthDateIso: member.birthDate,
          oathDateIso: member.oathDate || member.serviceStartDate,
          rankCode: member.rankCode,
          rankAm: member.rankAm,
          rankEn: member.rankEn,
          baseSalaryETB: member.baseSalaryETB,
          awardBonusPercent: getAwardBonusFor(member.id),
          asOfDateIso: asOfIso,
        });
        return { member, calc };
      }),
    [personnel, awards, asOfIso]
  );

  const dueCount = rosterCalculations.filter((r) => r.calc.isDueOrOverdue).length;
  const soonCount = rosterCalculations.filter((r) => r.calc.isDueWithinTwoYears).length;

  const displayedRoster = useMemo(() => {
    if (rosterFilter === 'DUE') {
      return rosterCalculations.filter((r) => r.calc.isDueOrOverdue);
    }
    if (rosterFilter === 'SOON') {
      return rosterCalculations.filter(
        (r) => r.calc.isDueOrOverdue || r.calc.isDueWithinTwoYears
      );
    }
    return rosterCalculations;
  }, [rosterCalculations, rosterFilter]);

  const exportReport = {
    filePrefix: 'ENDF-Statutory-Retirement-Law',
    titleAm: 'በኢትዮጵያ መከላከያ ሰራዊት የጡረታ ህግ መሰረት የአባላት ጡረታ ስሌት ሪፖርት',
    titleEn: 'ENDF Statutory Retirement Law Calculation Report (By Rank & Birth Year)',
    subtitleAm: `ማስሊያ ቀን: ${activeCalc.asOfEcLabelAm} · የትውልድ ዘመን ማቀናነስ (45–60 ዓመት)`,
    subtitleEn: `Reference Date: ${activeCalc.asOfEcLabelEn} · Rank Mandatory Age (45–60 yrs)`,
    headers: [
      t(lang, 'ወታደራዊ መለያ', 'Mil. ID'),
      t(lang, 'ሙሉ ስም', 'Full Name'),
      t(lang, 'ማዕረግ', 'Rank'),
      t(lang, 'የህግ ጡረታ ዕድሜ', 'Law Ret. Age'),
      t(lang, 'የትውልድ ዘመን (ኢትዮ)', 'Birth Date (EC)'),
      t(lang, 'የአሁን ዕድሜ', 'Current Age'),
      t(lang, 'የጡረታ መውጫ ቀን (ኢትዮ)', 'Retirement Date (EC)'),
      t(lang, 'በጀት ዓመት', 'Ret. FY'),
      t(lang, 'ቀሪ ዘመን', 'Remaining'),
      t(lang, 'የሚገመት ጡረታ (ETB)', 'Est. Pension'),
    ],
    rows: displayedRoster.map(({ member, calc }) => [
      member.militaryId,
      lang === 'am' ? member.fullNameAm : member.fullNameEn,
      lang === 'am' ? `${member.rankAm} (${calc.rule.shortAm})` : `${member.rankEn} (${calc.rule.code})`,
      `${calc.rule.retirementAge} ${t(lang, 'ዓመት', 'yrs')}`,
      lang === 'am' ? calc.birthEcLabelAm : calc.birthEcLabelEn,
      `${calc.currentAge.years}${t(lang, 'ዓ', 'y')} ${calc.currentAge.months}${t(lang, 'ወ', 'm')} ${calc.currentAge.days}${t(lang, 'ቀ', 'd')}`,
      lang === 'am' ? calc.retirementEcLabelAm : calc.retirementEcLabelEn,
      `${calc.retirementFiscalYearEc}`,
      calc.isDueOrOverdue
        ? t(lang, `ደርሷል (+${calc.overdue.years}ዓ ${calc.overdue.months}ወ)`, `Due (+${calc.overdue.years}y ${calc.overdue.months}m)`)
        : `${calc.remaining.years}${t(lang, 'ዓ', 'y')} ${calc.remaining.months}${t(lang, 'ወ', 'm')} ${calc.remaining.days}${t(lang, 'ቀ', 'd')}`,
      calc.estimatedMonthlyPensionETB,
    ]),
  };

  const hasMemberChanges =
    Boolean(selectedMember) &&
    ((overrideBirthIso && overrideBirthIso !== selectedMember?.birthDate) ||
      (overrideRankCode && overrideRankCode !== memberDefaultRule.code));

  return (
    <div className="space-y-5 border border-slate-300 bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Scale className="h-4 w-4 text-[#1B4332]" />
            <span>
              {t(
                lang,
                'በኢትዮጵያ መከላከያ ሰራዊት የጡረታ ህግ መሰረት የጡረታ ስሌት (በማዕረግ እና በትውልድ ዘመን)',
                'ENDF Statutory Retirement Calculation (By Rank & Birth Year Subtraction)'
              )}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {t(
              lang,
              'በመከላከያ ሰራዊት የጡረታ ህግ መሰረት የእያንዳንዱ ማዕረግ የጡረታ ዕድሜ (ከ45 እስከ 60 ዓመት) ከአባሉ የትውልድ ዘመን (በኢትዮ ቀን) ጋር በማቀናነስ ትክክለኛ የጡረታ መውጫ ቀን እና ቀሪ ዘመን ይሰላል።',
              'Computes exact retirement date, current Ethiopian age, and remaining service time by subtracting birth date (Ethiopian Calendar) against statutory mandatory retirement age per rank (45–60 yrs).'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ReportExportToolbar report={exportReport} lang={lang} onExported={onExported} />
        </div>
      </div>

      {/* 14-Rank ENDF Statutory Retirement Law Strip */}
      <div>
        <div className="text-[11px] font-semibold text-slate-700 mb-2">
          {t(
            lang,
            'የኢትዮጵያ መከላከያ ሰራዊት የጡረታ ዕድሜ ህግ በማዕረግ (ለመሞከር ማዕረግ ላይ ይጫኑ)',
            'ENDF Statutory Mandatory Retirement Age by Rank (Click a rank to simulate)'
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
          {ENDF_RANK_RETIREMENT_RULES.map((r) => {
            const isActive = activeRankRule.code === r.code;
            return (
              <button
                key={r.code}
                type="button"
                onClick={() => setOverrideRankCode(r.code)}
                className={`border px-2.5 py-2 text-left text-xs transition-colors ${
                  isActive
                    ? 'border-[#1B4332] bg-[#1B4332]/10 text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="font-medium truncate text-slate-900">
                  {lang === 'am' ? r.shortAm : r.rankEn}
                </div>
                <div
                  className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    isActive ? 'text-[#1B4332]' : 'text-slate-600'
                  }`}
                >
                  {r.retirementAge} {t(lang, 'ዓመት', 'yrs')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Birth-Date Subtraction Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
          <div className="font-semibold text-slate-900">
            {t(lang, 'የአባል የትውልድ ዘመን እና ማዕረግ ማቀናነሻ', 'Member Birth Date & Rank Inputs')}
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t(lang, 'የሰራዊት አባል', 'Personnel Member')}
            </label>
            <select
              value={selectedMember?.id ?? ''}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setOverrideBirthIso('');
                setOverrideRankCode('');
              }}
              className="w-full border border-slate-300 bg-white px-3 py-2"
            >
              {personnel.map((p) => {
                const rr = resolveRankRetirementRule(p.rankAm, p.rankEn, p.rankCode);
                return (
                  <option key={p.id} value={p.id}>
                    {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({rr.shortAm} · {rr.retirementAge})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t(lang, 'ማዕረግ (በጡረታ ህግ መሰረት)', 'Rank (Statutory Retirement Rule)')}
            </label>
            <select
              value={activeRankRule.code}
              onChange={(e) => setOverrideRankCode(e.target.value)}
              className="w-full border border-slate-300 bg-white px-3 py-2"
            >
              {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                <option key={r.code} value={r.code}>
                  {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn} — {r.retirementAge}{' '}
                  {t(lang, 'ዓመት', 'yrs')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t(lang, 'የትውልድ ዘመን (በኢትዮጵያ ዘመን አቆጣጠር)', 'Date of Birth (Ethiopian Calendar)')}
            </label>
            <EthiopianDateInput
              valueIso={activeBirthIso}
              onChangeIso={setOverrideBirthIso}
              lang={lang}
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t(lang, 'የማስሊያ / የንጽጽር ቀን (በኢትዮ ቀን)', 'Reference Evaluation Date (EC)')}
            </label>
            <EthiopianDateInput
              valueIso={asOfIso}
              onChangeIso={setAsOfIso}
              lang={lang}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setOverrideBirthIso('');
                setOverrideRankCode('');
                setAsOfIso(todayIso);
              }}
              className="px-2.5 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              {t(lang, 'ወደ አባሉ ዋና መረጃ መልስ', 'Reset to Record')}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {onUpdateMemberBirthOrRank && selectedMember && hasMemberChanges && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMemberBirthOrRank(selectedMember.id, {
                      birthDate: activeBirthIso,
                      rankCode: activeRankRule.code,
                      rankAm: activeRankRule.fullAm,
                      rankEn: activeRankRule.rankEn,
                    });
                    setOverrideBirthIso('');
                    setOverrideRankCode('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#1B4332] text-[#1B4332] bg-white font-medium hover:bg-[#1B4332]/5"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t(lang, 'በአባሉ መዝገብ አስቀምጥ', 'Update Member')}</span>
                </button>
              )}

              {selectedMember && (
                <button
                  type="button"
                  onClick={() =>
                    onCreateRetirementCase(
                      selectedMember,
                      activeCalc.retirementDateIso,
                      activeCalc.estimatedMonthlyPensionETB
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>{t(lang, 'የጡረታ መዝገብ ፍጠር', 'Create Retirement Case')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Subtraction Breakdown */}
        <div className="lg:col-span-7 border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-[#1B4332]" />
              <span>
                {selectedMember ? (lang === 'am' ? selectedMember.fullNameAm : selectedMember.fullNameEn) : '—'} ·{' '}
                {lang === 'am' ? activeCalc.rule.shortAm : activeCalc.rule.rankEn} ({activeCalc.rule.retirementAge}{' '}
                {t(lang, 'ዓመት', 'yrs')})
              </span>
            </div>
            <StatusText
              tone={
                activeCalc.statusCategory === 'DUE_NOW'
                  ? 'danger'
                  : activeCalc.statusCategory === 'DUE_SOON'
                  ? 'warning'
                  : 'success'
              }
              label={
                activeCalc.statusCategory === 'DUE_NOW'
                  ? t(lang, 'የጡረታ ዕድሜው ደርሷል / አልፏል', 'Retirement Age Reached / Overdue')
                  : activeCalc.statusCategory === 'DUE_SOON'
                  ? t(lang, 'በ2 ዓመት ውስጥ ጡረታ ይወጣል', 'Approaching Retirement (<= 2 yrs)')
                  : t(lang, 'በንቁ አገልግሎት ላይ', 'Active Service Remaining')
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="border border-slate-200 p-3">
              <div className="text-slate-500">{t(lang, '1. የትውልድ ዘመን (EC)', '1. Birth Date (EC)')}</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {lang === 'am' ? activeCalc.birthEcLabelAm : activeCalc.birthEcLabelEn}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-slate-500">
                {t(lang, 'በኢትዮጵያ አቆጣጠር (ዓ.ም)', 'Ethiopian Calendar (EC)')}
              </div>
            </div>

            <div className="border border-slate-200 p-3">
              <div className="text-slate-500">
                {t(lang, '2. የአሁን ዕድሜ (ቀን − ትውልድ)', '2. Current Age (EC Diff)')}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {activeCalc.currentAge.years}
                {t(lang, 'ዓ', 'y')} {activeCalc.currentAge.months}
                {t(lang, 'ወ', 'm')} {activeCalc.currentAge.days}
                {t(lang, 'ቀ', 'd')}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                {activeCalc.currentAge.exactYears.toFixed(4)} {t(lang, 'ዓመት', 'yrs')}
              </div>
            </div>

            <div className="border border-slate-200 p-3">
              <div className="text-slate-500">
                {t(lang, '3. የህግ ጡረታ ዕድሜ', '3. Statutory Age')}
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-[#1B4332] tabular-nums">
                {activeCalc.rule.retirementAge} {t(lang, 'ዓመት', 'yrs')}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                {lang === 'am' ? activeCalc.rule.shortAm : activeCalc.rule.rankEn}
              </div>
            </div>

            <div className="border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">
                {t(lang, '4. የጡረታ መውጫ ቀን (EC)', '4. Retirement Date (EC)')}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {lang === 'am' ? activeCalc.retirementEcLabelAm : activeCalc.retirementEcLabelEn}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                {t(lang, 'በጀት ዓመት', 'FY')} {activeCalc.retirementFiscalYearEc}
              </div>
            </div>
          </div>

          <div
            className={`border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              activeCalc.isDueOrOverdue
                ? 'border-red-200 bg-red-50/60'
                : activeCalc.isDueWithinTwoYears
                ? 'border-amber-200 bg-amber-50/70'
                : 'border-[#1B4332]/30 bg-[#1B4332]/[0.04]'
            }`}
          >
            <div className="text-xs text-slate-700 space-y-0.5">
              <div>
                <span className="font-semibold text-slate-900">
                  {activeCalc.isDueOrOverdue
                    ? t(lang, 'የማቀናነስ ውጤት (ዕድሜው ደርሷል):', 'Subtraction Result (Due / Overdue):')
                    : t(lang, 'ቀሪ ዘመን (የጡረታ ዕድሜ − የአሁን ዕድሜ):', 'Remaining Until Retirement (Law Age − Current Age):')}
                </span>{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {activeCalc.isDueOrOverdue
                    ? t(
                        lang,
                        `ከጡረታ ቀን በኋላ +${activeCalc.overdue.years} ዓመት ${activeCalc.overdue.months} ወር ${activeCalc.overdue.days} ቀን`,
                        `+${activeCalc.overdue.years}y ${activeCalc.overdue.months}m ${activeCalc.overdue.days}d past due`
                      )
                    : t(
                        lang,
                        `${activeCalc.remaining.years} ዓመት ${activeCalc.remaining.months} ወር ${activeCalc.remaining.days} ቀን`,
                        `${activeCalc.remaining.years}y ${activeCalc.remaining.months}m ${activeCalc.remaining.days}d remaining`
                      )}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                {t(
                  lang,
                  `በጡረታ ቀን አገልግሎት: ${activeCalc.serviceYearsAtRetirement} ዓመት · የጡረታ መጠን: ${activeCalc.pensionRatePercent}%`,
                  `Service at Retirement: ${activeCalc.serviceYearsAtRetirement} yrs · Pension Rate: ${activeCalc.pensionRatePercent}%`
                )}
                {!activeCalc.pensionEligible &&
                  ` · ${t(lang, 'ከ10 ዓመት በታች (አንድ ጊዜ የአገልግሎት ካሳ)', '<10 yrs (Lump-sum Gratuity)')}`}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] text-slate-500">
                {t(lang, 'የሚገመት ወርሃዊ ጡረታ', 'Est. Monthly Pension')}
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                {formatETB(activeCalc.estimatedMonthlyPensionETB)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full Personnel Statutory Retirement Roster */}
      <div className="border border-slate-200 overflow-x-auto">
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">
              {t(lang, 'የሁሉም አባላት የመከላከያ ጡረታ ህግ ሰንጠረዥ', 'All Personnel Statutory Retirement Schedule')}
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
                onClick={() => setRosterFilter('DUE')}
                className={`px-2.5 py-1 text-[11px] font-medium border-l border-slate-300 ${
                  rosterFilter === 'DUE' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `ጊዜው የደረሰ (${dueCount})`, `Due Now (${dueCount})`)}
              </button>
              <button
                type="button"
                onClick={() => setRosterFilter('SOON')}
                className={`px-2.5 py-1 text-[11px] font-medium border-l border-slate-300 ${
                  rosterFilter === 'SOON' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `በ2 ዓመት ውስጥ (${dueCount + soonCount})`, `<= 2 Yrs (${dueCount + soonCount})`)}
              </button>
            </div>
          </div>
          <span className="font-mono text-[11px] text-slate-600">
            {t(lang, 'ማስሊያ ቀን', 'As of')}: {lang === 'am' ? activeCalc.asOfEcLabelAm : activeCalc.asOfEcLabelEn}
          </span>
        </div>

        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
              <th className="py-2.5 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-2.5 px-4">{t(lang, 'ማዕረግ (የህግ ዕድሜ)', 'Rank (Law Age)')}</th>
              <th className="py-2.5 px-4">{t(lang, 'የትውልድ ዘመን (ኢትዮ)', 'Birth Date (EC)')}</th>
              <th className="py-2.5 px-4 text-right">{t(lang, 'የአሁን ዕድሜ', 'Current Age')}</th>
              <th className="py-2.5 px-4">{t(lang, 'የጡረታ መውጫ (ኢትዮ)', 'Retirement Date (EC)')}</th>
              <th className="py-2.5 px-4">{t(lang, 'ቀሪ ዘመን (ማቀናነስ)', 'Remaining')}</th>
              <th className="py-2.5 px-4 text-right">{t(lang, 'የሚገመት ጡረታ', 'Est. Pension')}</th>
              <th className="py-2.5 px-4 text-right">{t(lang, 'ተግባር', 'Action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {displayedRoster.map(({ member, calc }) => (
              <tr
                key={member.id}
                onClick={() => {
                  setSelectedId(member.id);
                  setOverrideBirthIso('');
                  setOverrideRankCode('');
                }}
                className={`cursor-pointer ${
                  selectedMember?.id === member.id ? 'bg-emerald-950/[0.04]' : 'hover:bg-slate-50'
                }`}
              >
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900">
                    {lang === 'am' ? member.fullNameAm : member.fullNameEn}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">{member.militaryId}</div>
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  <div className="font-medium text-slate-900">
                    {lang === 'am' ? member.rankAm : member.rankEn}
                  </div>
                  <div className="font-mono text-[11px] text-[#1B4332] font-semibold">
                    {calc.rule.shortAm} · {calc.rule.retirementAge} {t(lang, 'ዓመት', 'yrs')}
                  </div>
                </td>
                <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                  {lang === 'am' ? calc.birthEcLabelAm : calc.birthEcLabelEn}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                  <div className="font-semibold text-slate-900">
                    {calc.currentAge.years}
                    {t(lang, 'ዓ', 'y')} {calc.currentAge.months}
                    {t(lang, 'ወ', 'm')} {calc.currentAge.days}
                    {t(lang, 'ቀ', 'd')}
                  </div>
                </td>
                <td className="py-3 px-4 font-mono whitespace-nowrap">
                  <div className="text-slate-900 font-medium">
                    {lang === 'am' ? calc.retirementEcLabelAm : calc.retirementEcLabelEn}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t(lang, 'በጀት ዓመት', 'FY')} {calc.retirementFiscalYearEc}
                  </div>
                </td>
                <td className="py-3 px-4 whitespace-nowrap">
                  {calc.isDueOrOverdue ? (
                    <StatusText
                      tone="danger"
                      label={t(
                        lang,
                        `ደርሷል (+${calc.overdue.years}ዓ ${calc.overdue.months}ወ)`,
                        `Due (+${calc.overdue.years}y ${calc.overdue.months}m)`
                      )}
                    />
                  ) : calc.isDueWithinTwoYears ? (
                    <StatusText
                      tone="warning"
                      label={`${calc.remaining.years}${t(lang, 'ዓ', 'y')} ${calc.remaining.months}${t(lang, 'ወ', 'm')} ${calc.remaining.days}${t(lang, 'ቀ', 'd')}`}
                    />
                  ) : (
                    <span className="font-mono tabular-nums text-slate-700">
                      {calc.remaining.years}
                      {t(lang, 'ዓ', 'y')} {calc.remaining.months}
                      {t(lang, 'ወ', 'm')} {calc.remaining.days}
                      {t(lang, 'ቀ', 'd')}
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900">
                  {formatETB(calc.estimatedMonthlyPensionETB)}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateRetirementCase(
                        member,
                        calc.retirementDateIso,
                        calc.estimatedMonthlyPensionETB
                      )
                    }
                    className="px-2.5 py-1 text-[11px] font-medium border border-[#1B4332] text-[#1B4332] hover:bg-[#1B4332] hover:text-white transition-colors"
                  >
                    {t(lang, 'ጡረታ መዝግብ', 'Queue')}
                  </button>
                </td>
              </tr>
            ))}
            {displayedRoster.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  {t(lang, 'በተመረጠው ማጣሪያ ውስጥ የሚገኝ አባል የለም።', 'No personnel match the selected retirement filter.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
