import React, { useEffect, useMemo, useState } from 'react';
import { Award, HeartHandshake, Stethoscope, Plus, Pencil, Trash2, CheckCircle2, AlertTriangle, Calculator } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { formatDualDate, formatEthiopicShort } from '../utils/ethiopianCalendar';
import {
  calculateEthiopianIncomeTax,
  calculateMilitaryServicePayment,
  calculateSevenTenContractPay,
} from '../utils/servicePayment';
import {
  RankSortDirection,
  calculateStatutoryRetirement,
  compareByRankOrder,
} from '../utils/retirementLaw';
import { computeMemberCumulativeEfficiency } from '../utils/efficiencyCalculator';
import { ClearanceNotice, ModuleHeader, StatusText, formatETB } from '../components/UIPrimitives';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { ServicePaymentPanel } from '../components/ServicePaymentPanel';
import { StatutoryRetirementPanel } from '../components/StatutoryRetirementPanel';
import {
  AppraisalRecord,
  AwardRecord,
  DependentCareRecord,
  DisciplineCase,
  DischargeCase,
  LeaveRequest,
  MedicalRecord,
  PayrollEntry,
} from '../types/erp';

interface YearDraftValue {
  h1: string;
  h2: string;
}

export function AppraisalModule() {
  const {
    state,
    lang,
    focusedAppraisalMemberId,
    clearFocusedAppraisalMemberId,
    createAppraisal,
    updateAppraisal,
    deleteAppraisal,
    resolveAppraisalAppeal,
    saveMemberEfficiencyBatch,
    showToast,
  } = useERP();

  const [selectedMemberId, setSelectedMemberId] = useState<string>(state.personnel[0]?.id ?? '');
  const [batchCommander, setBatchCommander] = useState('ሜ/ጄነራል ዳዊት ተስፋዬ');
  const [yearDrafts, setYearDrafts] = useState<Record<number, YearDraftValue>>({});
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterCompletionFilter, setRosterCompletionFilter] = useState<'all' | 'filled' | 'unfilled'>('all');
  const [rankSortDir, setRankSortDir] = useState<RankSortDirection>('desc');

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<AppraisalRecord | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [stayYearNum, setStayYearNum] = useState<number>(1);
  const [evalCycle, setEvalCycle] = useState<'Annual' | 'H1' | 'H2'>('Annual');
  const [period, setPeriod] = useState('2019 ዓ.ም · ዓመታዊ ኢፊሸንሲ');
  const [score, setScore] = useState(90);
  const [commander, setCommander] = useState('ሜ/ጄነራል ዳዊት ተስፋዬ');

  useEffect(() => {
    if (focusedAppraisalMemberId) {
      setSelectedMemberId(focusedAppraisalMemberId);
      setMemberId(focusedAppraisalMemberId);
      clearFocusedAppraisalMemberId();
    }
  }, [focusedAppraisalMemberId, clearFocusedAppraisalMemberId]);

  const selectedMember = useMemo(
    () => state.personnel.find((p) => p.id === selectedMemberId) ?? state.personnel[0] ?? null,
    [state.personnel, selectedMemberId]
  );

  const selectedSummary = useMemo(
    () =>
      selectedMember
        ? computeMemberCumulativeEfficiency(selectedMember, state.appraisals)
        : null,
    [selectedMember, state.appraisals]
  );

  // Sync draft scores whenever selected member or saved appraisals change
  useEffect(() => {
    if (!selectedSummary) return;
    const nextDrafts: Record<number, YearDraftValue> = {};
    for (const row of selectedSummary.years) {
      nextDrafts[row.yearIndex] = {
        h1: row.h1Score !== null ? String(row.h1Score) : '',
        h2: row.h2Score !== null ? String(row.h2Score) : '',
      };
    }
    setYearDrafts(nextDrafts);
  }, [selectedSummary]);

  // Live preview calculation while user types in the multi-year matrix
  const liveMatrixPreview = useMemo(() => {
    if (!selectedSummary) return null;
    const { requiredYears, isOfficer, yearWeightPercent, periodWeightPercent, totalRequiredPeriods } =
      selectedSummary;

    let completedPeriods = 0;
    let completedYears = 0;
    let cumulative = 0;
    let rawSum = 0;

    const rows = selectedSummary.years.map((slot) => {
      const d = yearDrafts[slot.yearIndex] ?? { h1: '', h2: '' };
      const parsedH1 = d.h1.trim() === '' ? null : Math.max(0, Math.min(100, Number(d.h1)));
      const parsedH2 =
        isOfficer || d.h2.trim() === '' ? null : Math.max(0, Math.min(100, Number(d.h2)));
      const validH1 = parsedH1 !== null && Number.isFinite(parsedH1) ? parsedH1 : null;
      const validH2 = parsedH2 !== null && Number.isFinite(parsedH2) ? parsedH2 : null;

      let annualAvg: number | null = null;
      let weightedPts = 0;
      let complete = false;

      if (isOfficer) {
        if (validH1 !== null) {
          completedPeriods += 1;
          completedYears += 1;
          rawSum += validH1;
          annualAvg = Math.round(validH1 * 100) / 100;
          weightedPts = Math.round(((validH1 / 100) * yearWeightPercent) * 100) / 100;
          cumulative += (validH1 / 100) * yearWeightPercent;
          complete = true;
        }
      } else {
        if (validH1 !== null) {
          completedPeriods += 1;
          rawSum += validH1;
        }
        if (validH2 !== null) {
          completedPeriods += 1;
          rawSum += validH2;
        }
        if (validH1 !== null && validH2 !== null) {
          completedYears += 1;
          annualAvg = Math.round(((validH1 + validH2) / 2) * 100) / 100;
          weightedPts = Math.round((((validH1 + validH2) / 200) * yearWeightPercent) * 100) / 100;
          cumulative += ((validH1 + validH2) / 200) * yearWeightPercent;
          complete = true;
        } else if (validH1 !== null || validH2 !== null) {
          const single = (validH1 ?? validH2) as number;
          annualAvg = Math.round(single * 100) / 100;
          weightedPts = Math.round(((single / 100) * periodWeightPercent) * 100) / 100;
          cumulative += (single / 100) * periodWeightPercent;
        }
      }

      return {
        ...slot,
        draftH1: d.h1,
        draftH2: d.h2,
        liveAnnualAvg: annualAvg,
        liveWeightedPoints: weightedPts,
        liveComplete: complete,
      };
    });

    const cumulativeScore = Math.round(cumulative * 100) / 100;
    const allYearsComplete = completedPeriods === totalRequiredPeriods;
    return {
      rows,
      completedPeriods,
      completedYears,
      totalRequiredPeriods,
      requiredYears,
      cumulativeScore,
      allYearsComplete,
      averageOnCompleted: completedPeriods > 0 ? Math.round((rawSum / completedPeriods) * 100) / 100 : 0,
      meetsThreshold: allYearsComplete && cumulativeScore >= 85,
    };
  }, [selectedSummary, yearDrafts]);

  const handleSaveBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !selectedSummary || !liveMatrixPreview) return;

    const entries: Array<Omit<AppraisalRecord, 'id'>> = [];
    for (const row of liveMatrixPreview.rows) {
      const parsedH1 = row.draftH1.trim() === '' ? null : Number(row.draftH1);
      if (parsedH1 !== null && Number.isFinite(parsedH1)) {
        const clamped = Math.max(0, Math.min(100, Math.round(parsedH1 * 100) / 100));
        entries.push({
          personnelId: selectedMember.id,
          memberNameAm: selectedMember.fullNameAm,
          memberNameEn: selectedMember.fullNameEn,
          periodLabel: selectedSummary.isOfficer
            ? `${row.ethiopianYear} ዓ.ም · ዓመታዊ ኢፊሸንሲ (ዓመት ${row.yearIndex}/${selectedSummary.requiredYears} · ${row.weightPercent}%)`
            : `${row.ethiopianYear} ዓ.ም · 1ኛ መንፈቅ (ባማ · ዓመት ${row.yearIndex}/${selectedSummary.requiredYears})`,
          score: clamped,
          rankCodeAtEval: selectedSummary.rankRule.code,
          stayYearNumber: row.yearIndex,
          evalCycle: selectedSummary.isOfficer ? 'Annual' : 'H1',
          ethiopianYear: row.ethiopianYear,
          directCommanderAm: batchCommander.trim() || 'የቅርብ አዛዥ',
          directCommanderEn: batchCommander.trim() || 'Direct Commander',
          seniorCommanderSigned: true,
          appealStatus: 'None',
        });
      }

      if (!selectedSummary.isOfficer) {
        const parsedH2 = row.draftH2.trim() === '' ? null : Number(row.draftH2);
        if (parsedH2 !== null && Number.isFinite(parsedH2)) {
          const clamped = Math.max(0, Math.min(100, Math.round(parsedH2 * 100) / 100));
          entries.push({
            personnelId: selectedMember.id,
            memberNameAm: selectedMember.fullNameAm,
            memberNameEn: selectedMember.fullNameEn,
            periodLabel: `${row.ethiopianYear} ዓ.ም · 2ኛ መንፈቅ (ባማ · ዓመት ${row.yearIndex}/${selectedSummary.requiredYears})`,
            score: clamped,
            rankCodeAtEval: selectedSummary.rankRule.code,
            stayYearNumber: row.yearIndex,
            evalCycle: 'H2',
            ethiopianYear: row.ethiopianYear,
            directCommanderAm: batchCommander.trim() || 'የቅርብ አዛዥ',
            directCommanderEn: batchCommander.trim() || 'Direct Commander',
            seniorCommanderSigned: true,
            appealStatus: 'None',
          });
        }
      }
    }

    saveMemberEfficiencyBatch(selectedMember.id, entries);
  };

  const rankedPersonnelEfficiencies = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return [...state.personnel]
      .sort((a, b) =>
        compareByRankOrder(
          { rankAm: a.rankAm, rankEn: a.rankEn, rankCode: a.rankCode, tieBreaker: a.militaryId },
          { rankAm: b.rankAm, rankEn: b.rankEn, rankCode: b.rankCode, tieBreaker: b.militaryId },
          rankSortDir
        )
      )
      .map((member) => ({
        member,
        summary: computeMemberCumulativeEfficiency(member, state.appraisals),
      }))
      .filter(({ member }) => {
        if (!q) return true;
        return (
          member.militaryId.toLowerCase().includes(q) ||
          member.fullNameAm.toLowerCase().includes(q) ||
          member.fullNameEn.toLowerCase().includes(q) ||
          member.rankAm.toLowerCase().includes(q) ||
          member.unitNameAm.toLowerCase().includes(q) ||
          member.commandAm.toLowerCase().includes(q) ||
          member.positionAm.toLowerCase().includes(q)
        );
      });
  }, [state.personnel, state.appraisals, rosterSearch, rankSortDir]);

  const filledEfficiencyCount = useMemo(
    () => rankedPersonnelEfficiencies.filter(({ summary }) => summary.allYearsComplete).length,
    [rankedPersonnelEfficiencies]
  );

  const unfilledEfficiencyCount = useMemo(
    () => rankedPersonnelEfficiencies.filter(({ summary }) => !summary.allYearsComplete).length,
    [rankedPersonnelEfficiencies]
  );

  const allPersonnelEfficiencies = useMemo(() => {
    if (rosterCompletionFilter === 'filled') {
      return rankedPersonnelEfficiencies.filter(({ summary }) => summary.allYearsComplete);
    }
    if (rosterCompletionFilter === 'unfilled') {
      return rankedPersonnelEfficiencies.filter(({ summary }) => !summary.allYearsComplete);
    }
    return rankedPersonnelEfficiencies;
  }, [rankedPersonnelEfficiencies, rosterCompletionFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    const summary = computeMemberCumulativeEfficiency(p, state.appraisals);
    createAppraisal({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      periodLabel: period,
      score: Math.max(0, Math.min(100, Number(score))),
      rankCodeAtEval: summary.rankRule.code,
      stayYearNumber: Math.max(1, Math.min(summary.requiredYears, Number(stayYearNum) || 1)),
      evalCycle: summary.isOfficer ? 'Annual' : evalCycle === 'Annual' ? 'H1' : evalCycle,
      directCommanderAm: commander,
      directCommanderEn: commander,
      seniorCommanderSigned: true,
      appealStatus: 'None',
    });
    setShowAdd(false);
  };

  const rankSortNoteAm =
    rankSortDir === 'desc'
      ? 'በማዕረግ ቅደም ተከተል (ከትልቁ ማዕረግ ወደ ታች)'
      : 'በማዕረግ ቅደም ተከተል (ከትንሹ ማዕረግ ወደ ላይ)';
  const rankSortNoteEn =
    rankSortDir === 'desc'
      ? 'Sorted by Rank Order (Highest to Lowest)'
      : 'Sorted by Rank Order (Lowest to Highest)';

  const report = {
    filePrefix: `ENDF-Cumulative-Efficiency-${rosterCompletionFilter}`,
    titleAm:
      rosterCompletionFilter === 'filled'
        ? 'የማዕረግ ኢፊሸንሲ የተሞላላቸው አባላት ሪፖርት (ከስራ ክፍል ጋር)'
        : rosterCompletionFilter === 'unfilled'
        ? 'የማዕረግ ኢፊሸንሲ ያልተሞላላቸው አባላት ሪፖርት (ከስራ ክፍል ጋር)'
        : 'የማዕረግ መቆያ ጊዜ ኢፊሸንሲ የተሞላለት እና ያልተሞላለት ሪፖርት',
    titleEn:
      rosterCompletionFilter === 'filled'
        ? 'Rank Efficiency Completed Personnel Report (With Work Unit)'
        : rosterCompletionFilter === 'unfilled'
        ? 'Rank Efficiency Incomplete Personnel Report (With Work Unit)'
        : 'Rank-Tenure Cumulative Efficiency Report (Filled & Incomplete)',
    subtitleAm: rankSortNoteAm,
    subtitleEn: rankSortNoteEn,
    headers: [
      t(lang, 'ወታደራዊ መለያ', 'Mil. ID'),
      t(lang, 'ሙሉ ስም', 'Member'),
      t(lang, 'ማዕረግ', 'Rank'),
      t(lang, 'የስራ ክፍል (ዕዝ / ክፍል)', 'Work Unit / Command'),
      t(lang, 'የስራ መደብ', 'Position / Role'),
      t(lang, 'ምድብ / ድግግሞሽ', 'Group / Cadence'),
      t(lang, 'የመቆያ ዓመት', 'Stay Yrs'),
      t(lang, 'የተሟላ ዙር', 'Filled'),
      t(lang, 'ኮሚሌቲቭ ውጤት (/100%)', 'Cumulative Score (/100%)'),
      t(lang, 'የተሞላለት / ያልተሞላለት', 'Efficiency Status'),
    ],
    rows: allPersonnelEfficiencies.map(({ member, summary }) => {
      const unitLabel =
        lang === 'am'
          ? member.commandAm && member.commandAm !== member.unitNameAm
            ? `${member.unitNameAm} (${member.commandAm})`
            : member.unitNameAm
          : member.commandEn && member.commandEn !== member.unitNameEn
          ? `${member.unitNameEn} (${member.commandEn})`
          : member.unitNameEn;
      return [
        member.militaryId,
        lang === 'am' ? member.fullNameAm : member.fullNameEn,
        lang === 'am' ? member.rankAm : member.rankEn,
        unitLabel || '—',
        (lang === 'am' ? member.positionAm : member.positionEn) || '—',
        lang === 'am' ? summary.cadenceLabelAm : summary.cadenceLabelEn,
        `${summary.requiredYears} (${summary.yearWeightPercent}%/yr)`,
        `${summary.completedPeriods}/${summary.totalRequiredPeriods}`,
        `${summary.cumulativeScore.toFixed(2)}%`,
        summary.meetsPromotionThreshold
          ? t(lang, 'የተሞላለት · ብቁ (≥85%)', 'Filled · Qualified (≥85%)')
          : summary.allYearsComplete
          ? t(lang, 'የተሞላለት (ከ85% በታች)', 'Filled (Below 85%)')
          : t(
              lang,
              `ያልተሞላለት (${summary.completedPeriods}/${summary.totalRequiredPeriods})`,
              `Incomplete (${summary.completedPeriods}/${summary.totalRequiredPeriods})`
            ),
      ];
    }),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="07"
        titleAm="የሥራ አፈጻጸም ግምገማ እና የማዕረግ መቆያ ኢፊሸንሲ"
        titleEn="Performance Appraisal & Cumulative Efficiency"
        subtitleAm="ከማዕረግ እድገት በፊት የሁሉም የመቆያ ዓመታት ኢፊሸንሲ (ለኦፊሰር በዓመት 1 ግዜ፣ ለባማ በዓመት 2 ግዜ) ወደ 100% ኮሚሌቲቭ መቀየሪያ እና ሙሉ CRUD።"
        subtitleEn="Multi-year rank-tenure efficiency matrix (Officers 1x/year, BAMA 2x/year) weighted to 100% cumulative score prior to promotion."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'ነጠላ ግምገማ ጨምር', 'Add Single Entry')}</span>
            </button>
          </div>
        }
      />

      {/* Interactive Rank-Tenure Multi-Year Cumulative Efficiency Calculator */}
      {selectedMember && selectedSummary && liveMatrixPreview && (
        <form onSubmit={handleSaveBatch} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              <Calculator className="h-4 w-4 text-[#1B4332] shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {t(
                    lang,
                    'የማዕረግ መቆያ ጊዜ ኢፊሸንሲ መሙያ እና ኮሚሌቲቭ ማስያ (ከ100%)',
                    'Rank-Tenure Multi-Year Efficiency Entry & Cumulative Calculator (100%)'
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    lang,
                    'ለኦፊሰሮች በዓመት 1 ግዜ፣ ለባማ (ተራ ወታደር/በታች ሹም) በዓመት 2 ግዜ ተሞልቶ የሁሉም ዓመት ውጤት ወደ 100% ኮሚሌቲቭ ይቀየራል።',
                    'Evaluated 1x/year for Officers and 2x/year for BAMA/NCO; each year is weighted equally (100% ÷ Stay Years).'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono tabular-nums">
                <span className="text-slate-500">{t(lang, 'ድግግሞሽ', 'Cycle')}: </span>
                <span className="font-semibold text-slate-900">
                  {lang === 'am' ? selectedSummary.cadenceLabelAm : selectedSummary.cadenceLabelEn}
                </span>
              </div>
              <div className="border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono tabular-nums">
                <span className="text-slate-500">{t(lang, 'የአመት ክብደት', 'Yr Weight')}: </span>
                <span className="font-bold text-[#1B4332]">
                  {selectedSummary.yearWeightPercent}% × {selectedSummary.requiredYears} {t(lang, 'ዓመት', 'yrs')} = 100%
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs items-end">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'አባል ይምረጡ (Select Personnel)', 'Select Service Member')}
              </label>
              <select
                value={selectedMember.id}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
              >
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({lang === 'am' ? p.rankAm : p.rankEn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'አሁን ያለው ማዕረግ → ቀጣይ ማዕረግ', 'Current Rank → Next Rank')}
              </label>
              <div className="border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-900">
                {lang === 'am' ? selectedSummary.rankRule.fullAm : selectedSummary.rankRule.rankEn}
                {selectedSummary.tenureRule && (
                  <span className="text-[#1B4332] font-semibold">
                    {' → '}
                    {lang === 'am'
                      ? `${selectedSummary.tenureRule.toFullAm} (${selectedSummary.requiredYears} ዓመት መቆያ)`
                      : `${selectedSummary.tenureRule.toEn} (${selectedSummary.requiredYears} yrs stay)`}
                  </span>
                )}
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'ገምጋሚ አዛዥ', 'Evaluating Commander')}
              </label>
              <input
                value={batchCommander}
                onChange={(e) => setBatchCommander(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <th className="py-2.5 px-3">{t(lang, 'የመቆያ ዓመት', 'Stay Year')}</th>
                  {selectedSummary.isOfficer ? (
                    <th className="py-2.5 px-3">
                      {t(lang, 'ዓመታዊ ኢፊሸንሲ (1 ግዜ · ከ100)', 'Annual Efficiency Score (1x/yr · /100)')}
                    </th>
                  ) : (
                    <>
                      <th className="py-2.5 px-3">
                        {t(lang, '1ኛ ዙር / 6 ወር (/100)', '1st Half-Year (H1 · /100)')}
                      </th>
                      <th className="py-2.5 px-3">
                        {t(lang, '2ኛ ዙር / 12 ወር (/100)', '2nd Half-Year (H2 · /100)')}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {t(lang, 'የአመቱ አማካይ', 'Annual Avg')}
                      </th>
                    </>
                  )}
                  <th className="py-2.5 px-3 text-right">{t(lang, 'የአመት ክብደት (%)', 'Year Weight')}</th>
                  <th className="py-2.5 px-3 text-right">
                    {t(lang, 'ኮሚሌቲቭ ድርሻ (%)', 'Weighted Contribution')}
                  </th>
                  <th className="py-2.5 px-3 text-right">{t(lang, 'ሁኔታ', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {liveMatrixPreview.rows.map((row) => (
                  <tr key={row.yearIndex} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap font-mono tabular-nums">
                      {t(lang, `ዓመት ${row.yearIndex}`, `Year ${row.yearIndex}`)} ({row.ethiopianYear} ዓ.ም)
                    </td>
                    {selectedSummary.isOfficer ? (
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={row.draftH1}
                          placeholder="0 - 100"
                          onChange={(e) =>
                            setYearDrafts((prev) => ({
                              ...prev,
                              [row.yearIndex]: { h1: e.target.value, h2: '' },
                            }))
                          }
                          className="w-36 border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums text-slate-900"
                        />
                      </td>
                    ) : (
                      <>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={row.draftH1}
                            placeholder="H1 (0-100)"
                            onChange={(e) =>
                              setYearDrafts((prev) => ({
                                ...prev,
                                [row.yearIndex]: {
                                  h1: e.target.value,
                                  h2: prev[row.yearIndex]?.h2 ?? '',
                                },
                              }))
                            }
                            className="w-28 border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={row.draftH2}
                            placeholder="H2 (0-100)"
                            onChange={(e) =>
                              setYearDrafts((prev) => ({
                                ...prev,
                                [row.yearIndex]: {
                                  h1: prev[row.yearIndex]?.h1 ?? '',
                                  h2: e.target.value,
                                },
                              }))
                            }
                            className="w-28 border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums text-slate-900"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {row.liveAnnualAvg !== null ? `${row.liveAnnualAvg.toFixed(2)} / 100` : '—'}
                        </td>
                      </>
                    )}
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.weightPercent}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#1B4332]">
                      {row.liveWeightedPoints > 0 ? `${row.liveWeightedPoints.toFixed(2)}%` : '0.00%'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <StatusText
                        tone={row.liveComplete ? 'success' : 'warning'}
                        label={
                          row.liveComplete
                            ? t(lang, 'ተሞልቷል', 'Filled')
                            : t(lang, 'አልተሟላም', 'Missing')
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <td
                    colSpan={selectedSummary.isOfficer ? 2 : 4}
                    className="py-3 px-3 text-slate-900"
                  >
                    {t(
                      lang,
                      `ጠቅላላ ኮሚሌቲቭ ውጤት (${liveMatrixPreview.completedPeriods}/${liveMatrixPreview.totalRequiredPeriods} ዙር ተሞልቷል)`,
                      `Cumulative Total (${liveMatrixPreview.completedPeriods}/${liveMatrixPreview.totalRequiredPeriods} evaluations filled)`
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    100%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-base font-bold text-[#1B4332]">
                    {liveMatrixPreview.cumulativeScore.toFixed(2)} / 100%
                  </td>
                  <td className="py-3 px-3 text-right">
                    {liveMatrixPreview.meetsThreshold ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t(lang, 'ለእድገት ብቁ', 'Promo Ready')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {!liveMatrixPreview.allYearsComplete
                          ? t(lang, 'ሁሉም ዓመት አልተሞላም', 'Incomplete')
                          : t(lang, 'ከ85% በታች', 'Below 85%')}
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              {t(
                lang,
                `ቀመር፡ የእያንዳንዱ ዓመት ውጤት × ${selectedSummary.yearWeightPercent}% ተቀይሮ ተደምሮ ኮሚሌቲቭ ከ100% ይያዛል።`,
                `Formula: Each year's score × ${selectedSummary.yearWeightPercent}% summed out of 100%.`
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
            >
              {t(
                lang,
                'ሁሉንም ዓመታዊ ኢፊሸንሲ እና ኮሚሌቲቭ (100%) አስቀምጥ',
                'Save All Years & Update Cumulative Score'
              )}
            </button>
          </div>
        </form>
      )}

      {/* All Personnel Cumulative Efficiency Readiness Table */}
      <div className="border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-xs font-semibold text-slate-900">
              {t(
                lang,
                'የሁሉም አባላት ኢፊሸንሲ (የተሞላለት እና ያልተሞላለት በማዕረግ ቅደም ተከተል)',
                'Rank-Ordered Cumulative Efficiency Status (Filled vs Incomplete)'
              )}
            </h3>
            <div className="inline-flex border border-slate-300 bg-white text-[11px]">
              <button
                type="button"
                onClick={() => setRosterCompletionFilter('all')}
                className={`px-2.5 py-1 font-medium ${
                  rosterCompletionFilter === 'all' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `ሁሉም (${rankedPersonnelEfficiencies.length})`, `All (${rankedPersonnelEfficiencies.length})`)}
              </button>
              <button
                type="button"
                onClick={() => setRosterCompletionFilter('filled')}
                className={`px-2.5 py-1 font-medium border-l border-slate-200 ${
                  rosterCompletionFilter === 'filled' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `የተሞላለት (${filledEfficiencyCount})`, `Filled (${filledEfficiencyCount})`)}
              </button>
              <button
                type="button"
                onClick={() => setRosterCompletionFilter('unfilled')}
                className={`px-2.5 py-1 font-medium border-l border-slate-200 ${
                  rosterCompletionFilter === 'unfilled' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `ያልተሞላለት (${unfilledEfficiencyCount})`, `Incomplete (${unfilledEfficiencyCount})`)}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t(lang, 'የማዕረግ ቅደም ተከተል', 'Rank Order')}
              value={rankSortDir}
              onChange={(e) => setRankSortDir(e.target.value as RankSortDirection)}
              className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-700"
            >
              <option value="desc">{t(lang, 'በማዕረግ ቅደም ተከተል: ከትልቁ → ትንሹ', 'Rank Order: High → Low')}</option>
              <option value="asc">{t(lang, 'በማዕረግ ቅደም ተከተል: ከትንሹ → ትልቁ', 'Rank Order: Low → High')}</option>
            </select>
            <input
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder={t(lang, 'በስም፣ ቁጥር ወይም ክፍል ፈልግ...', 'Search by ID, name, or unit...')}
              className="border border-slate-300 px-3 py-1.5 text-xs w-60 bg-white"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                <th className="py-2.5 px-3">{t(lang, 'መለያ', 'ID')}</th>
                <th className="py-2.5 px-3">{t(lang, 'ሙሉ ስም እና ማዕረግ', 'Member & Rank')}</th>
                <th className="py-2.5 px-3">{t(lang, 'የስራ ክፍል (ዕዝ / ክፍል)', 'Work Unit / Command')}</th>
                <th className="py-2.5 px-3">{t(lang, 'ምድብ / ድግግሞሽ', 'Group / Cadence')}</th>
                <th className="py-2.5 px-3">{t(lang, 'መቆያ (ዓመት)', 'Stay')}</th>
                <th className="py-2.5 px-3">{t(lang, 'የተሞሉ ዙሮች', 'Filled')}</th>
                <th className="py-2.5 px-3 text-right">{t(lang, 'ኮሚሌቲቭ (/100%)', 'Cumulative')}</th>
                <th className="py-2.5 px-3">{t(lang, 'የተሞላለት / ያልተሞላለት', 'Status')}</th>
                <th className="py-2.5 px-3 text-right">{t(lang, 'ተግባር', 'Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {allPersonnelEfficiencies.map(({ member, summary }) => (
                <tr
                  key={member.id}
                  className={
                    selectedMember?.id === member.id ? 'bg-emerald-950/[0.03]' : 'hover:bg-slate-50'
                  }
                >
                  <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {member.militaryId}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">
                      {lang === 'am' ? member.fullNameAm : member.fullNameEn}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {lang === 'am' ? member.rankAm : member.rankEn}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-800">
                      {lang === 'am' ? member.unitNameAm : member.unitNameEn}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {lang === 'am' ? member.positionAm : member.positionEn}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                    {lang === 'am' ? summary.cadenceLabelAm : summary.cadenceLabelEn}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                    {summary.requiredYears} {t(lang, 'ዓመት', 'yrs')} ({summary.yearWeightPercent}%/yr)
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                    {summary.completedPeriods} / {summary.totalRequiredPeriods}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                    {summary.cumulativeScore.toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <StatusText
                      tone={
                        summary.meetsPromotionThreshold
                          ? 'success'
                          : summary.allYearsComplete
                          ? 'danger'
                          : 'warning'
                      }
                      label={
                        summary.meetsPromotionThreshold
                          ? t(lang, 'የተሞላለት · ብቁ (≥85%)', 'Filled · Ready (≥85%)')
                          : summary.allYearsComplete
                          ? t(lang, 'የተሞላለት (ከ85% በታች)', 'Filled (Below 85%)')
                          : t(
                              lang,
                              `ያልተሞላለት (${summary.completedPeriods}/${summary.totalRequiredPeriods})`,
                              `Incomplete (${summary.completedPeriods}/${summary.totalRequiredPeriods})`
                            )
                      }
                    />
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(member.id)}
                      className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                    >
                      {t(lang, 'ሙላ / አስተካክል', 'Fill / Edit')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end text-xs">
          <div className="sm:col-span-2">
            <label className="block text-slate-600 mb-1">{t(lang, 'አባል', 'Member')}</label>
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 bg-white">
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'የቆይታ ዓመት (1..N)', 'Stay Year #')}</label>
            <input type="number" min={1} max={6} value={stayYearNum} onChange={(e) => setStayYearNum(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-2 font-mono" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'ዙር (ኦፊሰር/ባማ)', 'Eval Cycle')}</label>
            <select value={evalCycle} onChange={(e) => setEvalCycle(e.target.value as 'Annual' | 'H1' | 'H2')} className="w-full border border-slate-300 px-3 py-2 bg-white">
              <option value="Annual">{t(lang, 'ዓመታዊ (ኦፊሰር 1x)', 'Annual (Officer)')}</option>
              <option value="H1">{t(lang, '1ኛ መንፈቅ (ባማ H1)', '1st Half (BAMA H1)')}</option>
              <option value="H2">{t(lang, '2ኛ መንፈቅ (ባማ H2)', '2nd Half (BAMA H2)')}</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'መግለጫ', 'Period Label')}</label>
            <input value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full border border-slate-300 px-3 py-2" />
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-slate-600 mb-1">{t(lang, 'ውጤት (/100)', 'Score')}</label>
              <input type="number" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-2 font-mono" />
            </div>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
          </div>
          <div className="sm:col-span-6">
            <label className="block text-slate-600 mb-1">{t(lang, 'ገምጋሚ አዛዥ', 'Commander')}</label>
            <input value={commander} onChange={(e) => setCommander(e.target.value)} className="w-full sm:w-80 border border-slate-300 px-3 py-2" />
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateAppraisal(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <input value={editing.periodLabel} onChange={(e) => setEditing({ ...editing, periodLabel: e.target.value })} className="border border-slate-300 px-3 py-2" />
          <input type="number" min={0} max={100} value={editing.score} onChange={(e) => setEditing({ ...editing, score: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <select value={editing.appealStatus} onChange={(e) => setEditing({ ...editing, appealStatus: e.target.value as AppraisalRecord['appealStatus'] })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="None">None</option>
            <option value="Appeal Filed">Appeal Filed</option>
            <option value="Resolved">Resolved</option>
          </select>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'ወቅት / ዓመት', 'Period & Cycle')}</th>
              <th className="py-3 px-4">{t(lang, 'ገምጋሚ አዛዥ', 'Commander')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ውጤት', 'Score')}</th>
              <th className="py-3 px-4">{t(lang, 'ይግባኝ', 'Appeal')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.appraisals.map((a) => (
              <tr key={a.id}>
                <td className="py-3.5 px-4 font-medium text-slate-900">{lang === 'am' ? a.memberNameAm : a.memberNameEn}</td>
                <td className="py-3.5 px-4 text-xs text-slate-600">
                  <div>{a.periodLabel}</div>
                  {a.stayYearNumber && (
                    <div className="text-[11px] font-mono text-slate-400">
                      Year {a.stayYearNumber} · {a.evalCycle ?? 'Annual'}
                    </div>
                  )}
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-600">{lang === 'am' ? a.directCommanderAm : a.directCommanderEn}</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">{a.score}/100</td>
                <td className="py-3.5 px-4 text-xs">
                  <StatusText tone={a.appealStatus === 'Appeal Filed' ? 'warning' : 'success'} label={a.appealStatus} />
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {a.appealStatus === 'Appeal Filed' && (
                      <button onClick={() => resolveAppraisalAppeal(a.id)} className="px-2.5 py-1 text-xs bg-[#1B4332] text-white">
                        {t(lang, 'እልባት ስጥ', 'Resolve')}
                      </button>
                    )}
                    <button onClick={() => setEditing(a)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => deleteAppraisal(a.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DisciplineModule() {
  const { state, lang, hasClearance, createDiscipline, updateDiscipline, deleteDiscipline, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<DisciplineCase | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [offenseAm, setOffenseAm] = useState('');
  const [actionTakenAm, setActionTakenAm] = useState('');
  const [courtCode, setCourtCode] = useState('MC-2019-024');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p || !offenseAm.trim()) return;
    createDiscipline({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      offenseAm: offenseAm.trim(),
      offenseEn: offenseAm.trim(),
      actionTakenAm: actionTakenAm.trim() || 'በምርመራ ላይ',
      actionTakenEn: actionTakenAm.trim() || 'Under investigation',
      courtTrackingCode: courtCode.trim(),
      clearanceRequired: 'Confidential',
      appealStatus: 'Open',
      date: new Date().toISOString().slice(0, 10),
    });
    setOffenseAm('');
    setActionTakenAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Discipline-Courts',
    titleAm: 'የዲሲፕሊን እና ወታደራዊ ፍርድ ቤት ሪፖርት',
    titleEn: 'Discipline & Military Court Docket Report',
    headers: ['Docket', 'Member', 'Offense', 'Action Taken', 'Appeal', 'Date'],
    rows: state.disciplineCases.map((dc) => [
      dc.courtTrackingCode,
      lang === 'am' ? dc.memberNameAm : dc.memberNameEn,
      lang === 'am' ? dc.offenseAm : dc.offenseEn,
      lang === 'am' ? dc.actionTakenAm : dc.actionTakenEn,
      dc.appealStatus,
      formatDualDate(dc.date, lang),
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="08"
        titleAm="ዲሲፕሊን፣ ወታደራዊ ፍርድ ቤት እና ቅሬታ"
        titleEn="Discipline, Military Courts & Grievances"
        subtitleAm="ሙሉ CRUD የዲሲፕሊን ጥሰት እና የወታደራዊ ፍርድ ቤት ክትትል ከሚስጥር ደረጃ ጥበቃ እና ሪፖርት ጋር።"
        subtitleEn="Clearance-gated CRUD for disciplinary offenses, military court dockets, and PDF/Word reporting."
        lang={lang}
        action={
          hasClearance('Confidential') ? (
            <div className="flex flex-wrap items-center gap-2">
              <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
              <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'ጉዳይ መዝግብ', 'Log Case')}</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {!hasClearance('Confidential') ? (
        <ClearanceNotice required="Confidential" lang={lang} />
      ) : (
        <>
          {showAdd && (
            <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
                ))}
              </select>
              <input value={courtCode} onChange={(e) => setCourtCode(e.target.value)} className="border border-slate-300 px-3 py-2 font-mono" />
              <input value={offenseAm} onChange={(e) => setOffenseAm(e.target.value)} placeholder={t(lang, 'ጥሰት *', 'Offense *')} className="border border-slate-300 px-3 py-2" />
              <input value={actionTakenAm} onChange={(e) => setActionTakenAm(e.target.value)} placeholder={t(lang, 'እርምጃ', 'Action Taken')} className="border border-slate-300 px-3 py-2" />
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
            </form>
          )}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateDiscipline(editing.id, editing);
                setEditing(null);
              }}
              className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
            >
              <input value={editing.offenseAm} onChange={(e) => setEditing({ ...editing, offenseAm: e.target.value, offenseEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
              <input value={editing.actionTakenAm} onChange={(e) => setEditing({ ...editing, actionTakenAm: e.target.value, actionTakenEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
              <select value={editing.appealStatus} onChange={(e) => setEditing({ ...editing, appealStatus: e.target.value as DisciplineCase['appealStatus'] })} className="border border-slate-300 px-3 py-2 bg-white">
                <option value="Open">Open</option>
                <option value="Under Appeal">Under Appeal</option>
                <option value="Closed">Closed</option>
              </select>
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
                <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">{t(lang, 'መዝገብ', 'Docket')}</th>
                  <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
                  <th className="py-3 px-4">{t(lang, 'ጥሰት', 'Offense')}</th>
                  <th className="py-3 px-4">{t(lang, 'እርምጃ', 'Action')}</th>
                  <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {state.disciplineCases.map((dc) => (
                  <tr key={dc.id}>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-800">{dc.courtTrackingCode}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{lang === 'am' ? dc.memberNameAm : dc.memberNameEn}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">{lang === 'am' ? dc.offenseAm : dc.offenseEn}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">{lang === 'am' ? dc.actionTakenAm : dc.actionTakenEn}</td>
                    <td className="py-3.5 px-4 text-xs"><StatusText tone={dc.appealStatus === 'Closed' ? 'success' : 'warning'} label={dc.appealStatus} /></td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setEditing(dc)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => deleteDiscipline(dc.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function AwardsModule() {
  const { state, lang, nominateAward, updateAward, deleteAward, showToast } = useERP();
  const [memberId, setMemberId] = useState(state.personnel[1]?.id ?? '');
  const [medalAm, setMedalAm] = useState('የላቀ የግዳጅ አፈጻጸም ኒሻን');
  const [editing, setEditing] = useState<AwardRecord | null>(null);

  const report = {
    filePrefix: 'ENDF-Awards-Medals',
    titleAm: 'የሽልማት እና ኒሻን ሪፖርት',
    titleEn: 'Awards & Medals Registry Report',
    headers: ['Member', 'Medal', 'Ceremony Date', 'Pension Bonus %', 'Status'],
    rows: state.awards.map((aw) => [
      lang === 'am' ? aw.memberNameAm : aw.memberNameEn,
      lang === 'am' ? aw.medalTypeAm : aw.medalTypeEn,
      formatDualDate(aw.ceremonyDate, lang),
      `${aw.pensionBonusPercent}%`,
      aw.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="09"
        titleAm="ሽልማት እና ኒሻን"
        titleEn="Awards & Medals"
        subtitleAm="ሙሉ CRUD የሽልማት እጩነት፣ ስነ-ስርዓት፣ ከጡረታ ጥቅም ጋር ማገናኘት እና PDF/Word ሪፖርት።"
        subtitleEn="Full awards & medals CRUD with pension bonus links and PDF/Word/Excel export."
        lang={lang}
        action={<ReportExportToolbar report={report} lang={lang} onExported={showToast} />}
      />

      <div className="border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">{t(lang, 'አዲስ የኒሻን እጩ አቅርብ', 'Nominate Member for Medal')}</h3>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>{p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
            ))}
          </select>
          <input value={medalAm} onChange={(e) => setMedalAm(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs" />
          <button
            onClick={() => nominateAward(memberId, medalAm, medalAm)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white"
          >
            <Award className="h-4 w-4" />
            <span>{t(lang, 'እጩነትን አጽድቅ', 'Submit & Approve Medal')}</span>
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateAward(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <input value={editing.medalTypeAm} onChange={(e) => setEditing({ ...editing, medalTypeAm: e.target.value, medalTypeEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
          <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as AwardRecord['status'] })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Nominated">Nominated</option>
            <option value="Approved">Approved</option>
            <option value="Awarded">Awarded</option>
          </select>
          <input type="number" value={editing.pensionBonusPercent} onChange={(e) => setEditing({ ...editing, pensionBonusPercent: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'የኒሻን ዓይነት', 'Medal')}</th>
              <th className="py-3 px-4">{t(lang, 'ቀን', 'Ceremony')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'የጡረታ ጭማሪ', 'Bonus')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.awards.map((aw) => (
              <tr key={aw.id}>
                <td className="py-3.5 px-4 font-medium text-slate-900">{lang === 'am' ? aw.memberNameAm : aw.memberNameEn}</td>
                <td className="py-3.5 px-4 text-xs">
                  <div className="font-semibold text-slate-900">{lang === 'am' ? aw.medalTypeAm : aw.medalTypeEn}</div>
                  <div className="text-slate-500">{lang === 'am' ? aw.citationAm : aw.citationEn}</div>
                </td>
                <td className="py-3.5 px-4 text-xs font-mono tabular-nums">{formatDualDate(aw.ceremonyDate, lang)}</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">+{aw.pensionBonusPercent}%</td>
                <td className="py-3.5 px-4"><StatusText tone={aw.status === 'Awarded' ? 'success' : 'warning'} label={aw.status} /></td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button onClick={() => setEditing(aw)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => deleteAward(aw.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LeaveModule() {
  const { state, lang, createLeave, updateLeave, deleteLeave, decideLeave, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<LeaveRequest | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('Annual');
  const [days, setDays] = useState(5);
  const [reasonAm, setReasonAm] = useState('');

  const approvedLeavesCount = state.leaveRequests.filter((l) => l.status === 'Approved').length;
  const awolCount = state.leaveRequests.filter((l) => l.leaveType === 'AWOL Alert').length;
  const readinessPct = Math.max(80, 100 - approvedLeavesCount * 1.4 - awolCount * 4).toFixed(1);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    createLeave({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      unitId: p.unitId,
      leaveType,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + Number(days) * 86400000).toISOString().slice(0, 10),
      days: Number(days),
      status: leaveType === 'AWOL Alert' ? 'Flagged' : 'Pending',
      reasonAm: reasonAm.trim() || leaveType,
      reasonEn: reasonAm.trim() || leaveType,
    });
    setReasonAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Leave-Readiness',
    titleAm: 'የፈቃድ እና የግዳጅ ዝግጁነት ሪፖርት',
    titleEn: 'Leave & Operational Readiness Report',
    headers: ['Member', 'Type', 'Start Date', 'Days', 'Status', 'Reason'],
    rows: state.leaveRequests.map((lv) => [
      lang === 'am' ? lv.memberNameAm : lv.memberNameEn,
      lv.leaveType,
      formatDualDate(lv.startDate, lang),
      lv.days,
      lv.status,
      lang === 'am' ? lv.reasonAm : lv.reasonEn,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="10"
        titleAm="ፈቃድ፣ የስራ ሰዓት እና የግዳጅ ዝግጁነት"
        titleEn="Leave, Attendance & Operational Readiness"
        subtitleAm="ሙሉ CRUD የፈቃድ እና AWOL ክትትል፣ ቀሪ ቀን ስሌት፣ የዝግጁነት ተጽዕኖ እና PDF/Word ሪፖርት።"
        subtitleEn="Full CRUD leave/AWOL tracking, balance calculation, operational readiness metrics, and PDF/Word export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'ፈቃድ / AWOL መዝግብ', 'Add Leave / AWOL')}</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'የክፍሉ የግዳጅ ዝግጁነት', 'Unit Operational Readiness')}</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">{readinessPct}%</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'በፈቃድ ላይ ያሉ', 'Approved Leaves')}</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">{approvedLeavesCount}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'ያለ ፈቃድ መቅረት (AWOL)', 'AWOL Alerts')}</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">{awolCount}</div>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
            ))}
          </select>
          <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveRequest['leaveType'])} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Annual">Annual</option>
            <option value="Sick">Sick</option>
            <option value="Maternity">Maternity</option>
            <option value="Special">Special</option>
            <option value="AWOL Alert">AWOL Alert</option>
          </select>
          <input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} className="border border-slate-300 px-3 py-2 font-mono" />
          <input value={reasonAm} onChange={(e) => setReasonAm(e.target.value)} placeholder={t(lang, 'ምክንያት...', 'Reason...')} className="border border-slate-300 px-3 py-2" />
          <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateLeave(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <input type="number" value={editing.days} onChange={(e) => setEditing({ ...editing, days: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <input value={editing.reasonAm} onChange={(e) => setEditing({ ...editing, reasonAm: e.target.value, reasonEn: e.target.value })} className="sm:col-span-2 border border-slate-300 px-3 py-2" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'ዓይነት', 'Type')}</th>
              <th className="py-3 px-4">{t(lang, 'ቀን', 'Start')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ቀናት', 'Days')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ውሳኔ / CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.leaveRequests.map((lv) => (
              <tr key={lv.id}>
                <td className="py-3.5 px-4">
                  <div className="font-medium text-slate-900">{lang === 'am' ? lv.memberNameAm : lv.memberNameEn}</div>
                  <div className="text-xs text-slate-500">{lang === 'am' ? lv.reasonAm : lv.reasonEn}</div>
                </td>
                <td className="py-3.5 px-4 text-xs">{lv.leaveType}</td>
                <td className="py-3.5 px-4 text-xs font-mono tabular-nums">{formatDualDate(lv.startDate, lang)}</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">{lv.days}</td>
                <td className="py-3.5 px-4"><StatusText tone={lv.status === 'Approved' ? 'success' : lv.status === 'Rejected' || lv.status === 'Flagged' ? 'danger' : 'warning'} label={lv.status} /></td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {lv.status === 'Pending' && (
                      <>
                        <button onClick={() => decideLeave(lv.id, 'Approved')} className="px-2.5 py-1 text-xs bg-[#1B4332] text-white">{t(lang, 'ፍቀድ', 'Approve')}</button>
                        <button onClick={() => decideLeave(lv.id, 'Rejected')} className="px-2.5 py-1 text-xs border border-slate-300">{t(lang, 'ከልክል', 'Deny')}</button>
                      </>
                    )}
                    <button onClick={() => setEditing(lv)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => deleteLeave(lv.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function MedicalModule() {
  const { state, lang, role, hasClearance, createMedical, updateMedical, deleteMedical, showToast } = useERP();
  const canAccessMedical = role === 'MEDICAL_OFFICER' || hasClearance('Top Secret');

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<MedicalRecord | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [fitnessCategory, setFitnessCategory] = useState<MedicalRecord['fitnessCategory']>('A1');
  const [facilityAm, setFacilityAm] = useState('ጠቅላይ ጦር ኃይሎች ሪፈራል ሆስፒታል');
  const [summaryAm, setSummaryAm] = useState('');
  const [disabilityPercent, setDisabilityPercent] = useState(0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    createMedical({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      fitnessCategory,
      lastExamDate: new Date().toISOString().slice(0, 10),
      facilityAm,
      facilityEn: facilityAm,
      conditionSummaryAm: summaryAm.trim() || 'መደበኛ የጤና ምርመራ',
      conditionSummaryEn: summaryAm.trim() || 'Routine medical evaluation',
      disabilityPercent: Number(disabilityPercent),
      confidentiality: 'Secret',
    });
    setSummaryAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Medical-Board',
    titleAm: 'የጤና እና የብቃት ምድብ ሪፖርት',
    titleEn: 'Medical Fitness & Disability Board Report',
    headers: ['Member', 'Fitness Grade', 'Facility', 'Summary', 'Disability %', 'Exam Date'],
    rows: state.medicalRecords.map((m) => [
      lang === 'am' ? m.memberNameAm : m.memberNameEn,
      m.fitnessCategory,
      lang === 'am' ? m.facilityAm : m.facilityEn,
      lang === 'am' ? m.conditionSummaryAm : m.conditionSummaryEn,
      `${m.disabilityPercent}%`,
      formatDualDate(m.lastExamDate, lang),
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="11"
        titleAm="ጤና፣ የብቃት ምድብ እና ህክምና"
        titleEn="Health, Fitness Category & Medical Records"
        subtitleAm="ከፍተኛ ሚስጥራዊ መዳረሻ ያለው ሙሉ CRUD የህክምና እና የአካል ጉዳት ቦርድ መዝገብ እና PDF/Word ሪፖርት።"
        subtitleEn="Privacy-locked medical fitness CRUD, disability board records, and PDF/Word export."
        lang={lang}
        action={
          canAccessMedical ? (
            <div className="flex flex-wrap items-center gap-2">
              <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
              <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'የህክምና መዝገብ', 'Add Medical Record')}</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {!canAccessMedical ? (
        <ClearanceNotice required="Top Secret" lang={lang} />
      ) : (
        <>
          {showAdd && (
            <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
                ))}
              </select>
              <select value={fitnessCategory} onChange={(e) => setFitnessCategory(e.target.value as MedicalRecord['fitnessCategory'])} className="border border-slate-300 px-3 py-2 bg-white">
                <option value="A1">A1</option>
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="C">C</option>
              </select>
              <input value={facilityAm} onChange={(e) => setFacilityAm(e.target.value)} className="border border-slate-300 px-3 py-2" />
              <input value={summaryAm} onChange={(e) => setSummaryAm(e.target.value)} placeholder={t(lang, 'ምርመራ ውጤት', 'Summary')} className="border border-slate-300 px-3 py-2" />
              <div className="flex gap-2">
                <input type="number" value={disabilityPercent} onChange={(e) => setDisabilityPercent(Number(e.target.value))} className="w-16 border border-slate-300 px-2 py-2 font-mono" />
                <button type="submit" className="flex-1 px-3 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
              </div>
            </form>
          )}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMedical(editing.id, editing);
                setEditing(null);
              }}
              className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
            >
              <select value={editing.fitnessCategory} onChange={(e) => setEditing({ ...editing, fitnessCategory: e.target.value as MedicalRecord['fitnessCategory'] })} className="border border-slate-300 px-3 py-2 bg-white">
                <option value="A1">A1</option>
                <option value="A2">A2</option>
                <option value="B1">B1</option>
                <option value="C">C</option>
              </select>
              <input value={editing.conditionSummaryAm} onChange={(e) => setEditing({ ...editing, conditionSummaryAm: e.target.value, conditionSummaryEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
              <input type="number" value={editing.disabilityPercent} onChange={(e) => setEditing({ ...editing, disabilityPercent: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
              <div className="flex gap-2 justify-end">
                <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
                <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
                  <th className="py-3 px-4">{t(lang, 'ምድብ', 'Fitness')}</th>
                  <th className="py-3 px-4">{t(lang, 'ሆስፒታል እና ምርመራ', 'Facility & Summary')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'ጉዳት %', 'Disability')}</th>
                  <th className="py-3 px-4">{t(lang, 'ቀን', 'Date')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {state.medicalRecords.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3.5 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <Stethoscope className="h-4 w-4 text-slate-400" />
                        <span>{lang === 'am' ? m.memberNameAm : m.memberNameEn}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold">{m.fitnessCategory}</td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="text-slate-900 font-medium">{lang === 'am' ? m.facilityAm : m.facilityEn}</div>
                      <div className="text-slate-600">{lang === 'am' ? m.conditionSummaryAm : m.conditionSummaryEn}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">{m.disabilityPercent}%</td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600">{formatDualDate(m.lastExamDate, lang)}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setEditing(m)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => deleteMedical(m.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function PayrollModule() {
  const { state, lang, createPayroll, updatePayroll, deletePayroll, syncPayrollFinance, updatePersonnelRecord, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'payroll' | 'servicePay'>('payroll');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<PayrollEntry | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [basePay, setBasePay] = useState(16000);
  const [allowance, setAllowance] = useState(4000);
  const [loan, setLoan] = useState(0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    const tax = calculateEthiopianIncomeTax(Number(basePay)).tax;
    const pension = Math.round(Number(basePay) * 0.07);
    createPayroll({
      personnelId: p.id,
      militaryId: p.militaryId,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      rankAm: p.rankAm,
      rankEn: p.rankEn,
      bankAccount: p.bankAccount,
      basePay: Number(basePay),
      dutyAllowance: Number(allowance),
      incomeTax: tax,
      pensionEmployee: pension,
      loanDeduction: Number(loan),
      netPay: Number(basePay) + Number(allowance) - tax - pension - Number(loan),
      financeSynced: false,
    });
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-CBE-Payroll',
    titleAm: 'የደመወዝ እና ጥቅማ ጥቅም ክፍያ ሪፖርት',
    titleEn: 'Military Payroll & Bank Settlement Report',
    headers: ['Mil. ID', 'Member', 'Bank Account', 'Base Pay', 'Allowance', 'Income Tax', 'Deductions', 'Net Pay (ETB)'],
    rows: state.payrollEntries.map((p) => [
      p.militaryId,
      lang === 'am' ? p.memberNameAm : p.memberNameEn,
      p.bankAccount,
      p.basePay,
      p.dutyAllowance,
      p.incomeTax,
      p.incomeTax + p.pensionEmployee + p.loanDeduction,
      p.netPay,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="12"
        titleAm="የደመወዝ እና ጥቅማ ጥቅም በይነገጽ"
        titleEn="Payroll & Benefits Interface"
        subtitleAm="ሙሉ CRUD የደመወዝ እና የስራ ግብር (Schedule A) ስሌት፣ የሰራዊት አገልግሎት ክፍያ (ከቃለ መሃላ ቀን)፣ ከፋይናንስ ሞጁል ጋር ማዛመድ እና በPDF/Word/Excel ማውጣት።"
        subtitleEn="Full payroll CRUD with Schedule A income tax, Military Service Payment calculation (from oath date), Finance ERP sync, and PDF/Word/CSV exports."
        lang={lang}
        action={
          activeTab === 'payroll' ? (
            <div className="flex flex-wrap items-center gap-2">
              <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
              <button onClick={syncPayrollFinance} className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50">
                {t(lang, 'ከፋይናንስ አዛምድ', 'Sync Finance')}
              </button>
              <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'ደመወዝ ጨምር', 'Add Entry')}</span>
              </button>
            </div>
          ) : undefined
        }
      />

      <div className="flex items-center border-b border-slate-200 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('payroll')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'payroll'
              ? 'border-[#1B4332] text-[#1B4332]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          {t(lang, 'ወርሃዊ ደመወዝ እና አበል', 'Monthly Payroll & Deductions')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('servicePay')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'servicePay'
              ? 'border-[#1B4332] text-[#1B4332]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          {t(lang, 'የሰራዊት አገልግሎት ክፍያ (ከቃለ መሃላ ቀን)', 'Military Service Payment (From Oath Date)')}
        </button>
      </div>

      {activeTab === 'servicePay' ? (
        <ServicePaymentPanel
          personnel={state.personnel}
          lang={lang}
          onExported={showToast}
          onSaveInterruption={(targetId, interruptedServiceDays) => {
            updatePersonnelRecord(targetId, { interruptedServiceDays });
          }}
        />
      ) : (
        <>
          {showAdd && (
            <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
                ))}
              </select>
              <input type="number" value={basePay} onChange={(e) => setBasePay(Number(e.target.value))} placeholder="Base Pay" className="border border-slate-300 px-3 py-2 font-mono" />
              <input type="number" value={allowance} onChange={(e) => setAllowance(Number(e.target.value))} placeholder="Allowance" className="border border-slate-300 px-3 py-2 font-mono" />
              <input type="number" value={loan} onChange={(e) => setLoan(Number(e.target.value))} placeholder="Loan Deduction" className="border border-slate-300 px-3 py-2 font-mono" />
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
            </form>
          )}

          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const updatedTax = calculateEthiopianIncomeTax(editing.basePay).tax;
                const updatedPension = Math.round(editing.basePay * 0.07);
                updatePayroll(editing.id, {
                  ...editing,
                  incomeTax: updatedTax,
                  pensionEmployee: updatedPension,
                });
                setEditing(null);
              }}
              className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
            >
              <div>
                <label className="block text-slate-500 mb-1">{t(lang, 'መሰረታዊ ደመወዝ', 'Base Pay')}</label>
                <input type="number" value={editing.basePay} onChange={(e) => setEditing({ ...editing, basePay: Number(e.target.value) })} className="w-full border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{t(lang, 'አበል', 'Allowance')}</label>
                <input type="number" value={editing.dutyAllowance} onChange={(e) => setEditing({ ...editing, dutyAllowance: Number(e.target.value) })} className="w-full border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">{t(lang, 'ብድር ቅናሽ', 'Loan')}</label>
                <input type="number" value={editing.loanDeduction} onChange={(e) => setEditing({ ...editing, loanDeduction: Number(e.target.value) })} className="w-full border border-slate-300 px-3 py-2 font-mono" />
              </div>
              <div className="sm:col-span-2 flex gap-2 justify-end">
                <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
                <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Recalculate & Save')}</button>
              </div>
            </form>
          )}

          <div className="border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">{t(lang, 'አባል እና ባንክ', 'Member & Bank')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'መሰረታዊ', 'Base')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'አበል', 'Allow.')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'ቅናሽ (ግብር+ጡረታ)', 'Ded.')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'የተጣራ ክፍያ', 'Net Pay')}</th>
                  <th className="py-3 px-4">{t(lang, 'ሲንክ', 'Sync')}</th>
                  <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {state.payrollEntries.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{lang === 'am' ? pay.memberNameAm : pay.memberNameEn}</div>
                      <div className="text-xs font-mono text-slate-500">{pay.militaryId} · {pay.bankAccount}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatETB(pay.basePay)}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatETB(pay.dutyAllowance)}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      -{formatETB(pay.incomeTax + pay.pensionEmployee + pay.loanDeduction)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">{formatETB(pay.netPay)}</td>
                    <td className="py-3.5 px-4"><StatusText tone={pay.financeSynced ? 'success' : 'warning'} label={pay.financeSynced ? 'Synced' : 'Pending'} /></td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setEditing(pay)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => deletePayroll(pay.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function RetirementModule() {
  const {
    state,
    lang,
    createDischarge,
    updateDischarge,
    deleteDischarge,
    toggleDischargeHandover,
    completeDischarge,
    updatePersonnelRecord,
    showToast,
  } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<DischargeCase | null>(null);
  const initialMember = state.personnel[0];
  const initialStat = initialMember
    ? calculateStatutoryRetirement({
        birthDateIso: initialMember.birthDate,
        oathDateIso: initialMember.oathDate || initialMember.serviceStartDate,
        rankCode: initialMember.rankCode,
        rankAm: initialMember.rankAm,
        rankEn: initialMember.rankEn,
        baseSalaryETB: initialMember.baseSalaryETB,
      })
    : null;
  const [memberId, setMemberId] = useState(initialMember?.id ?? '');
  const [reason, setReason] = useState<DischargeCase['reason']>('Retirement');
  const [projectedDate, setProjectedDate] = useState(
    initialStat?.retirementDateIso ?? new Date().toISOString().slice(0, 10)
  );
  const [pensionETB, setPensionETB] = useState(
    initialStat?.estimatedMonthlyPensionETB ?? 12500
  );

  const syncRetirementDefaults = (targetMemberId: string, nextReason: DischargeCase['reason']) => {
    const member = state.personnel.find((m) => m.id === targetMemberId);
    if (!member) return;
    const bonus = state.awards
      .filter((a) => a.personnelId === member.id && a.status === 'Awarded')
      .reduce((acc, a) => acc + (a.pensionBonusPercent || 0), 0);
    const stat = calculateStatutoryRetirement({
      birthDateIso: member.birthDate,
      oathDateIso: member.oathDate || member.serviceStartDate,
      rankCode: member.rankCode,
      rankAm: member.rankAm,
      rankEn: member.rankEn,
      baseSalaryETB: member.baseSalaryETB,
      awardBonusPercent: bonus,
    });
    if (nextReason === 'Retirement') {
      setProjectedDate(stat.retirementDateIso);
    }
    setPensionETB(stat.estimatedMonthlyPensionETB);
  };

  const computeDischargeServiceFields = (personnelId: string, asOfIso: string, salaryOverride?: number) => {
    const member = state.personnel.find((m) => m.id === personnelId);
    const oathIso = member?.oathDate || member?.serviceStartDate || asOfIso;
    const salary = salaryOverride ?? member?.baseSalaryETB ?? 0;
    const calc = calculateMilitaryServicePayment({
      monthlySalary: salary,
      oathDateIso: oathIso,
      asOfDateIso: asOfIso,
    });
    return calc;
  };

  const getDischargePaymentSummary = (d: DischargeCase) => {
    if (
      d.servicePaymentETB !== undefined &&
      d.servicePayMultiplierMonths !== undefined &&
      d.netMonthlySalaryETB !== undefined
    ) {
      return {
        years: d.yearsOfService,
        multiplier: d.servicePayMultiplierMonths,
        monthlyGross: d.monthlySalaryETB ?? 0,
        incomeTax: d.monthlyIncomeTaxETB ?? 0,
        netMonthly: d.netMonthlySalaryETB,
        totalServicePay: d.servicePaymentETB,
      };
    }
    const calc = computeDischargeServiceFields(d.personnelId, d.projectedDate);
    return {
      years: calc.completedYears || d.yearsOfService,
      multiplier: calc.multiplierMonths,
      monthlyGross: calc.monthlyGrossSalary,
      incomeTax: calc.monthlyIncomeTax,
      netMonthly: calc.netMonthlySalary,
      totalServicePay: calc.totalServicePayment,
    };
  };

  const selectedCreatePreview = memberId
    ? computeDischargeServiceFields(memberId, projectedDate)
    : null;
  const selectedCreateSevenTenPreview = (() => {
    const member = state.personnel.find((m) => m.id === memberId);
    if (!member) return null;
    return calculateSevenTenContractPay({
      monthlySalary: member.baseSalaryETB,
      oathDateIso: member.oathDate || member.serviceStartDate || projectedDate,
      asOfDateIso: projectedDate,
      rankCode: member.rankCode,
      rankAm: member.rankAm,
      rankEn: member.rankEn,
      interruptedDays: member.interruptedServiceDays,
      serviceBreakPeriods: member.serviceBreakPeriods,
    });
  })();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    const calc = computeDischargeServiceFields(p.id, projectedDate);
    createDischarge({
      personnelId: p.id,
      militaryId: p.militaryId,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      reason,
      projectedDate,
      oathDate: calc.oathDateIso,
      yearsOfService: calc.completedYears,
      monthlySalaryETB: calc.monthlyGrossSalary,
      monthlyIncomeTaxETB: calc.monthlyIncomeTax,
      netMonthlySalaryETB: calc.netMonthlySalary,
      servicePayMultiplierMonths: calc.multiplierMonths,
      servicePaymentETB: calc.totalServicePayment,
      estimatedMonthlyPensionETB: Number(pensionETB),
      logisticsHandoverDone: false,
      pensionAgencySynced: false,
      status: 'Notice Issued',
    });
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Retirement-Discharge',
    titleAm: 'የጡረታ፣ ሰናብት እና የሰራዊት አገልግሎት ክፍያ ሪፖርት',
    titleEn: 'Retirement, Discharge & Military Service Payment Report',
    headers: [
      'Mil. ID',
      'Member',
      'Reason',
      'Projected Date',
      t(lang, 'አገልግሎት (ዓመት)', 'Service (Yrs)'),
      t(lang, 'ብዜት', 'Multiplier'),
      t(lang, 'የተጣራ ወር ደመወዝ', 'Net Monthly'),
      t(lang, 'የሰራዊት አገልግሎት ክፍያ', 'Service Pay (ETB)'),
      'Est. Pension (ETB)',
      'Handover',
      'Status',
    ],
    rows: state.dischargeCases.map((d) => {
      const sp = getDischargePaymentSummary(d);
      return [
        d.militaryId,
        lang === 'am' ? d.memberNameAm : d.memberNameEn,
        d.reason,
        formatEthiopicShort(d.projectedDate, lang),
        sp.years,
        `${sp.multiplier} mos`,
        sp.netMonthly,
        sp.totalServicePay,
        d.estimatedMonthlyPensionETB,
        d.logisticsHandoverDone ? 'Cleared' : 'Pending',
        d.status,
      ];
    }),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="13"
        titleAm="ጡረታ፣ ሰናብት እና የሰራዊት አገልግሎት ክፍያ"
        titleEn="Retirement, Discharge & Service Payment"
        subtitleAm="ሙሉ CRUD የጡረታ ቅድመ ማሳወቂያ፣ ቃለ መሃላ ከፈረመበት ቀን ጀምሮ የሰራዊት አገልግሎት ክፍያ (ከወር ደመወዝ ላይ የስራ ግብር ተቀንሶ የሚባዛ)፣ የንብረት ርክክብ እና PDF/Word ሪፖርት።"
        subtitleEn="Full retirement & discharge CRUD, Military Service Payment from oath date (net monthly pay after income tax × tier multiplier), logistics clearance, and PDF/Word export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'የሰናብት መዝገብ', 'Add Case')}</span>
            </button>
          </div>
        }
      />

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <select
              value={memberId}
              onChange={(e) => {
                setMemberId(e.target.value);
                syncRetirementDefaults(e.target.value, reason);
              }}
              className="sm:col-span-2 border border-slate-300 px-3 py-2 bg-white"
            >
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>{p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
              ))}
            </select>
            <select
              value={reason}
              onChange={(e) => {
                const next = e.target.value as DischargeCase['reason'];
                setReason(next);
                syncRetirementDefaults(memberId, next);
              }}
              className="border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="Retirement">Retirement</option>
              <option value="Medical">Medical</option>
              <option value="Voluntary">Voluntary</option>
              <option value="Discipline">Discipline</option>
            </select>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'የሰናብት ቀን (በኢትዮጵያ ቀን)', 'Projected Date (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={projectedDate} onChangeIso={setProjectedDate} lang={lang} />
            </div>
            <div className="flex gap-2">
              <input type="number" value={pensionETB} onChange={(e) => setPensionETB(Number(e.target.value))} placeholder="Pension ETB" className="w-full border border-slate-300 px-3 py-2 font-mono" />
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white shrink-0">{t(lang, 'መዝግብ', 'Save')}</button>
            </div>
          </div>
          {selectedCreatePreview && (
            <div className="space-y-1.5">
              <div className="border border-slate-200 bg-slate-50 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-700">
                <span>
                  {t(lang, 'በጀት ዓመት', 'FY')} {selectedCreatePreview.fiscalYearEc} · {t(lang, 'ቃለ መሃላ (ኢትዮ)', 'Oath (EC)')}:{' '}
                  {lang === 'am' ? selectedCreatePreview.oathDateEcLabelAm : selectedCreatePreview.oathDateEcLabelEn} ·{' '}
                  {selectedCreatePreview.completedYears}{t(lang, 'ዓ', 'y')} {selectedCreatePreview.remainingMonths}{t(lang, 'ወ', 'm')} {selectedCreatePreview.remainingDays}{t(lang, 'ቀ', 'd')} ({selectedCreatePreview.exactYears.toFixed(4)}) →{' '}
                  {selectedCreatePreview.eligible
                    ? `×${selectedCreatePreview.multiplierMonths} ${t(lang, 'ወር', 'mos')}`
                    : selectedCreatePreview.nextEligibleFiscalYearEc
                    ? t(lang, `ወደ ${selectedCreatePreview.nextEligibleFiscalYearEc} ይተላለፋል`, `Carries to FY ${selectedCreatePreview.nextEligibleFiscalYearEc}`)
                    : '0'}
                </span>
                <span>
                  {t(lang, 'የተጣራ ወር ደመወዝ', 'Net Monthly')}: {formatETB(selectedCreatePreview.netMonthlySalary)} ({t(lang, 'ግብር', 'Tax')}: -{formatETB(selectedCreatePreview.monthlyIncomeTax)}) →{' '}
                  <strong className={selectedCreatePreview.eligible ? 'text-[#1B4332]' : 'text-amber-700'}>
                    {t(lang, 'የአገልግሎት ክፍያ', 'Service Pay')}: {formatETB(selectedCreatePreview.totalServicePayment)}
                  </strong>
                </span>
              </div>
              {selectedCreateSevenTenPreview && (
                <div className="border border-slate-200 bg-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-700">
                  <span>
                    {t(lang, 'የ7/10 ፊርማ ውል', '7/10 Contract')}:{' '}
                    {selectedCreateSevenTenPreview.track === 'officer'
                      ? t(lang, 'መኮንን (10 ዓመት / 2 ወር)', 'Officer (10y / 2m)')
                      : t(lang, 'ወታደር (7 ዓመት / 1 ወር)', 'Soldier (7y / 1m)')}{' '}
                    · {t(lang, 'የተጣራ', 'Net')}: {selectedCreateSevenTenPreview.netYears}{t(lang, 'ዓ', 'y')} {selectedCreateSevenTenPreview.netMonths}{t(lang, 'ወ', 'm')}
                    {selectedCreateSevenTenPreview.hadInterruption
                      ? ` (${t(lang, 'የተቆረጠ', 'Break')}: -${selectedCreateSevenTenPreview.interruptedDays}${t(lang, 'ቀ', 'd')})`
                      : ` (${t(lang, 'ምንም ያልተቆራረጠ', 'Continuous')})`}
                  </span>
                  <strong className={selectedCreateSevenTenPreview.eligible ? 'text-[#1B4332]' : 'text-amber-700'}>
                    {selectedCreateSevenTenPreview.eligible
                      ? `${t(lang, 'የ7/10 ክፍያ (ከግብር በኋላ)', '7/10 Pay (After Tax)')}: ${formatETB(selectedCreateSevenTenPreview.totalPayout)}`
                      : t(
                          lang,
                          `7/10 አልሞላም (${selectedCreateSevenTenPreview.targetCompletionEcLabelAm})`,
                          `7/10 Pending (${selectedCreateSevenTenPreview.targetCompletionEcLabelEn})`
                        )}
                  </strong>
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const calc = computeDischargeServiceFields(editing.personnelId, editing.projectedDate);
            updateDischarge(editing.id, {
              ...editing,
              oathDate: calc.oathDateIso,
              yearsOfService: calc.completedYears,
              monthlySalaryETB: calc.monthlyGrossSalary,
              monthlyIncomeTaxETB: calc.monthlyIncomeTax,
              netMonthlySalaryETB: calc.netMonthlySalary,
              servicePayMultiplierMonths: calc.multiplierMonths,
              servicePaymentETB: calc.totalServicePayment,
            });
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
        >
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {t(lang, 'የሰናብት ቀን (በኢትዮጵያ ቀን)', 'Projected Date (EC)')}
            </label>
            <EthiopianDateInput
              valueIso={editing.projectedDate}
              onChangeIso={(iso) => setEditing({ ...editing, projectedDate: iso })}
              lang={lang}
            />
          </div>
          <input type="number" value={editing.estimatedMonthlyPensionETB} onChange={(e) => setEditing({ ...editing, estimatedMonthlyPensionETB: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <select value={editing.reason} onChange={(e) => setEditing({ ...editing, reason: e.target.value as DischargeCase['reason'] })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Retirement">Retirement</option>
            <option value="Medical">Medical</option>
            <option value="Voluntary">Voluntary</option>
            <option value="Discipline">Discipline</option>
          </select>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'ምክንያት እና ቀን', 'Reason & Date')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'የሰራዊት አገልግሎት ክፍያ', 'Service Payment')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ጡረታ', 'Est. Pension')}</th>
              <th className="py-3 px-4">{t(lang, 'ንብረት ርክክብ', 'Handover')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.dischargeCases.map((d) => {
              const sp = getDischargePaymentSummary(d);
              const member = state.personnel.find((p) => p.id === d.personnelId);
              const stat = member
                ? calculateStatutoryRetirement({
                    birthDateIso: member.birthDate,
                    oathDateIso: member.oathDate || member.serviceStartDate,
                    rankCode: member.rankCode,
                    rankAm: member.rankAm,
                    rankEn: member.rankEn,
                    baseSalaryETB: member.baseSalaryETB,
                  })
                : null;
              return (
                <tr key={d.id}>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{lang === 'am' ? d.memberNameAm : d.memberNameEn}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {d.militaryId} · {sp.years} {t(lang, 'ዓመት', 'yrs')}
                      {stat ? ` · ${stat.rule.shortAm} (${stat.rule.retirementAge})` : ''}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-medium">{d.reason}</div>
                    <div className="font-mono text-slate-500">{formatDualDate(d.projectedDate, lang)}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    <div className="font-semibold text-[#1B4332]">{formatETB(sp.totalServicePay)}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatETB(sp.netMonthly)} × {sp.multiplier} {t(lang, 'ወር', 'mos')}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatETB(d.estimatedMonthlyPensionETB)}</td>
                  <td className="py-3.5 px-4 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={d.logisticsHandoverDone} onChange={() => toggleDischargeHandover(d.id)} className="h-4 w-4 accent-[#1B4332]" />
                      <span>{d.logisticsHandoverDone ? t(lang, 'ተረክቧል', 'Cleared') : t(lang, 'ይቀራል', 'Pending')}</span>
                    </label>
                  </td>
                  <td className="py-3.5 px-4"><StatusText tone={d.status === 'Transitioned to Veteran' ? 'success' : 'warning'} label={d.status} /></td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {d.status !== 'Transitioned to Veteran' && (
                        <button onClick={() => completeDischarge(d.id)} className="px-2.5 py-1 text-xs bg-[#1B4332] text-white">
                          {t(lang, 'አዛውር', 'Transition')}
                        </button>
                      )}
                      <button onClick={() => setEditing(d)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={() => deleteDischarge(d.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <StatutoryRetirementPanel
        personnel={state.personnel}
        awards={state.awards}
        lang={lang}
        onExported={showToast}
        onUpdateMemberBirthOrRank={(targetId, patch) => {
          updatePersonnelRecord(targetId, patch);
        }}
        onCreateRetirementCase={(member, retirementDateIso, estimatedPensionETB) => {
          const calc = computeDischargeServiceFields(member.id, retirementDateIso, member.baseSalaryETB);
          createDischarge({
            personnelId: member.id,
            militaryId: member.militaryId,
            memberNameAm: member.fullNameAm,
            memberNameEn: member.fullNameEn,
            reason: 'Retirement',
            projectedDate: retirementDateIso,
            oathDate: calc.oathDateIso,
            yearsOfService: calc.completedYears,
            monthlySalaryETB: calc.monthlyGrossSalary,
            monthlyIncomeTaxETB: calc.monthlyIncomeTax,
            netMonthlySalaryETB: calc.netMonthlySalary,
            servicePayMultiplierMonths: calc.multiplierMonths,
            servicePaymentETB: calc.totalServicePayment,
            estimatedMonthlyPensionETB: estimatedPensionETB,
            logisticsHandoverDone: false,
            pensionAgencySynced: false,
            status: 'Notice Issued',
          });
        }}
      />

      <ServicePaymentPanel
        personnel={state.personnel}
        lang={lang}
        onExported={showToast}
        onSaveInterruption={(targetId, interruptedServiceDays) => {
          updatePersonnelRecord(targetId, { interruptedServiceDays });
        }}
        onCreateDischargeFromCalc={(member, asOfIso, salary) => {
          const calc = computeDischargeServiceFields(member.id, asOfIso, salary);
          createDischarge({
            personnelId: member.id,
            militaryId: member.militaryId,
            memberNameAm: member.fullNameAm,
            memberNameEn: member.fullNameEn,
            reason: 'Retirement',
            projectedDate: asOfIso,
            oathDate: calc.oathDateIso,
            yearsOfService: calc.completedYears,
            monthlySalaryETB: calc.monthlyGrossSalary,
            monthlyIncomeTaxETB: calc.monthlyIncomeTax,
            netMonthlySalaryETB: calc.netMonthlySalary,
            servicePayMultiplierMonths: calc.multiplierMonths,
            servicePaymentETB: calc.totalServicePayment,
            estimatedMonthlyPensionETB: Math.round(member.baseSalaryETB * 0.7),
            logisticsHandoverDone: false,
            pensionAgencySynced: false,
            status: 'Notice Issued',
          });
        }}
      />
    </div>
  );
}

const HEIR_RELATIONSHIP_PRESETS = [
  { am: 'ሚስት', en: 'Wife' },
  { am: 'ባል', en: 'Husband' },
  { am: 'ሴት ልጅ', en: 'Daughter' },
  { am: 'ወንድ ልጅ', en: 'Son' },
  { am: 'እናት', en: 'Mother' },
  { am: 'አባት', en: 'Father' },
  { am: 'እህት', en: 'Sister' },
  { am: 'ወንድም', en: 'Brother' },
  { am: 'ሌላ ወራሽ', en: 'Other Heir' },
];

export function DependentsModule() {
  const {
    state,
    lang,
    createDependent,
    updateDependent,
    deleteDependent,
    saveMemberBeneficiaryShares,
    showToast,
  } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<DependentCareRecord | null>(null);

  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [depNameAm, setDepNameAm] = useState('');
  const [relAm, setRelAm] = useState(HEIR_RELATIONSHIP_PRESETS[0].am);
  const [program, setProgram] = useState<DependentCareRecord['careProgram']>('Standard Beneficiary');
  const [sharePercentInput, setSharePercentInput] = useState<number>(50);
  const [stipend, setStipend] = useState(0);

  // 100% Distribution Planner state
  const [distMemberId, setDistMemberId] = useState<string>(state.personnel[0]?.id ?? '');
  const [distPoolETB, setDistPoolETB] = useState<number>(100000);
  const [draftShares, setDraftShares] = useState<Record<string, number>>({});
  const [registryMemberFilter, setRegistryMemberFilter] = useState<string>('ALL');

  const memberRemainingShare = (targetPerId: string, excludeDepId?: string): number => {
    const used = state.dependentCare
      .filter((d) => d.personnelId === targetPerId && d.id !== excludeDepId)
      .reduce((sum, d) => sum + (d.sharePercent ?? 0), 0);
    return Math.max(0, Math.round((100 - used) * 100) / 100);
  };

  const selectedAddRemaining = memberRemainingShare(memberId);

  const distHeirs = state.dependentCare.filter((d) => d.personnelId === distMemberId);
  const getHeirDraftPercent = (d: DependentCareRecord): number =>
    draftShares[d.id] !== undefined ? draftShares[d.id] : d.sharePercent ?? 0;

  const distTotalPercent =
    Math.round(distHeirs.reduce((sum, d) => sum + getHeirDraftPercent(d), 0) * 100) / 100;
  const distRemainingPercent = Math.round((100 - distTotalPercent) * 100) / 100;

  const handleSelectDistMember = (nextId: string) => {
    setDistMemberId(nextId);
    setDraftShares({});
    const member = state.personnel.find((p) => p.id === nextId);
    if (member) {
      const calc = calculateMilitaryServicePayment({
        monthlySalary: member.baseSalaryETB,
        oathDateIso: member.oathDate || member.serviceStartDate,
      });
      if (calc.totalServicePayment > 0) {
        setDistPoolETB(calc.totalServicePayment);
      } else {
        setDistPoolETB(member.baseSalaryETB * 6);
      }
    }
  };

  const handleSplitEqually100 = () => {
    if (distHeirs.length === 0) return;
    const count = distHeirs.length;
    const base = Math.floor((10000 / count)) / 100;
    const nextDraft: Record<string, number> = {};
    let allocated = 0;
    distHeirs.forEach((h, idx) => {
      if (idx === count - 1) {
        nextDraft[h.id] = Math.round((100 - allocated) * 100) / 100;
      } else {
        nextDraft[h.id] = base;
        allocated = Math.round((allocated + base) * 100) / 100;
      }
    });
    setDraftShares(nextDraft);
  };

  const handleSplitSpouseHalfChildrenHalf = () => {
    const spouses = distHeirs.filter((h) =>
      ['ሚስት', 'ባል', 'ባለቤት', 'wife', 'husband', 'spouse'].includes(h.relationshipAm.trim().toLowerCase()) ||
      ['wife', 'husband', 'spouse'].includes(h.relationshipEn.trim().toLowerCase())
    );
    const others = distHeirs.filter((h) => !spouses.some((s) => s.id === h.id));
    if (spouses.length === 0 || others.length === 0) return;

    const nextDraft: Record<string, number> = {};
    const spouseEach = Math.floor((5000 / spouses.length)) / 100;
    let spouseAcc = 0;
    spouses.forEach((s, idx) => {
      if (idx === spouses.length - 1) {
        nextDraft[s.id] = Math.round((50 - spouseAcc) * 100) / 100;
      } else {
        nextDraft[s.id] = spouseEach;
        spouseAcc = Math.round((spouseAcc + spouseEach) * 100) / 100;
      }
    });

    const otherEach = Math.floor((5000 / others.length)) / 100;
    let otherAcc = 0;
    others.forEach((o, idx) => {
      if (idx === others.length - 1) {
        nextDraft[o.id] = Math.round((50 - otherAcc) * 100) / 100;
      } else {
        nextDraft[o.id] = otherEach;
        otherAcc = Math.round((otherAcc + otherEach) * 100) / 100;
      }
    });
    setDraftShares(nextDraft);
  };

  const handleSaveDistribution = () => {
    if (distHeirs.length === 0) return;
    const allocations = distHeirs.map((h) => ({
      id: h.id,
      sharePercent: getHeirDraftPercent(h),
    }));
    const res = saveMemberBeneficiaryShares(distMemberId, allocations);
    if (res.ok) {
      setDraftShares({});
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p || !depNameAm.trim()) return;
    const preset = HEIR_RELATIONSHIP_PRESETS.find((r) => r.am === relAm);
    createDependent({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      dependentNameAm: depNameAm.trim(),
      dependentNameEn: depNameAm.trim(),
      relationshipAm: relAm,
      relationshipEn: preset ? preset.en : relAm,
      careProgram: program,
      sharePercent: Number(sharePercentInput),
      monthlyStipendETB: Number(stipend),
      supportStatus: 'Active',
    });
    setDepNameAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Heirs-Distribution',
    titleAm: 'የወራሽ ቤተሰብ 100% ማከፋፈያ እና የተለየ እንክብካቤ ሪፖርት',
    titleEn: 'Beneficiaries 100% Share Distribution & Veteran Care Report',
    headers: [
      t(lang, 'ወራሽ / ተጠቃሚ', 'Beneficiary / Heir'),
      t(lang, 'ዝምድና', 'Relationship'),
      t(lang, 'ተያያዥ አባል', 'Linked Member'),
      t(lang, 'ድርሻ (%)', 'Share (%)'),
      t(lang, 'ፕሮግራም', 'Program'),
      t(lang, 'ወርሃዊ ድጋፍ', 'Monthly Stipend'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: state.dependentCare.map((d) => [
      lang === 'am' ? d.dependentNameAm : d.dependentNameEn,
      lang === 'am' ? d.relationshipAm : d.relationshipEn,
      lang === 'am' ? d.memberNameAm : d.memberNameEn,
      `${d.sharePercent ?? 0}%`,
      d.careProgram,
      d.monthlyStipendETB,
      d.supportStatus,
    ]),
  };

  const hasSpouseAndChildren =
    distHeirs.some((h) =>
      ['ሚስት', 'ባል', 'ባለቤት'].includes(h.relationshipAm.trim())
    ) &&
    distHeirs.some((h) =>
      ['ሴት ልጅ', 'ወንድ ልጅ', 'ልጅ'].includes(h.relationshipAm.trim())
    );

  const selectedDistMember = state.personnel.find((p) => p.id === distMemberId) ?? null;
  const distServiceCalc = selectedDistMember
    ? calculateMilitaryServicePayment({
        monthlySalary: selectedDistMember.baseSalaryETB,
        oathDateIso: selectedDistMember.oathDate || selectedDistMember.serviceStartDate,
      })
    : null;
  const individualTotalEtb =
    Math.round(
      distHeirs.reduce((sum, h) => sum + distPoolETB * (getHeirDraftPercent(h) / 100), 0) * 100
    ) / 100;
  const individualTotalStipend =
    Math.round(distHeirs.reduce((sum, h) => sum + h.monthlyStipendETB, 0) * 100) / 100;

  const individualHeirReport = {
    filePrefix: `ENDF-Heirs-${selectedDistMember?.militaryId ?? 'Member'}`,
    titleAm: `የግለሰብ ወራሽ ቤተሰብ 100% ማከፋፈያ ሪፖርት — ${selectedDistMember?.fullNameAm ?? ''}`,
    titleEn: `Individual Heir Family Distribution Report — ${selectedDistMember?.fullNameEn ?? ''}`,
    subtitleAm: selectedDistMember
      ? `መለያ: ${selectedDistMember.militaryId} | ማዕረግ: ${selectedDistMember.rankAm} | ቃለ መሃላ: ${distServiceCalc?.oathDateEcLabelAm ?? '—'} | ጠቅላላ መጠን: ${formatETB(distPoolETB)} | ድምር: ${distTotalPercent}%`
      : undefined,
    subtitleEn: selectedDistMember
      ? `ID: ${selectedDistMember.militaryId} | Rank: ${selectedDistMember.rankEn} | Oath: ${distServiceCalc?.oathDateEcLabelEn ?? '—'} | Pool: ${formatETB(distPoolETB)} | Total: ${distTotalPercent}%`
      : undefined,
    headers: [
      t(lang, 'ተ.ቁ', '#'),
      t(lang, 'የወራሽ ስም', 'Heir Name'),
      t(lang, 'ዝምድና', 'Relationship'),
      t(lang, 'ድርሻ (%)', 'Share (%)'),
      t(lang, 'የብር ድርሻ (ETB)', 'ETB Share'),
      t(lang, 'ወርሃዊ ድጋፍ (ETB)', 'Monthly Stipend'),
      t(lang, 'ፕሮግራም', 'Program'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: [
      ...distHeirs.map((h, idx) => {
        const pct = getHeirDraftPercent(h);
        const etb = Math.round(distPoolETB * (pct / 100) * 100) / 100;
        return [
          idx + 1,
          lang === 'am' ? h.dependentNameAm : h.dependentNameEn,
          lang === 'am' ? h.relationshipAm : h.relationshipEn,
          `${pct}%`,
          etb,
          h.monthlyStipendETB,
          h.careProgram,
          h.supportStatus,
        ];
      }),
      ...(distHeirs.length > 0
        ? [
            [
              '—',
              t(lang, 'ጠቅላላ ድምር', 'Total'),
              `${distHeirs.length} ${t(lang, 'ወራሾች', 'heirs')}`,
              `${distTotalPercent}%`,
              individualTotalEtb,
              individualTotalStipend,
              '—',
              Math.abs(distTotalPercent - 100) < 0.01 ? '100%' : `${distRemainingPercent}% rem`,
            ],
          ]
        : []),
    ],
  };

  const filteredRegistryDeps =
    registryMemberFilter === 'ALL'
      ? state.dependentCare
      : state.dependentCare.filter((d) => d.personnelId === registryMemberFilter);

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="14"
        titleAm="የወራሽ ቤተሰብ 100% ማከፋፈያ እና እንክብካቤ"
        titleEn="Heir Family 100% Distribution & Dependent Care"
        subtitleAm="ለወራሽ ቤተሰብ (ለሚስት፣ ለሴት ልጅ፣ ለወንድ ልጅ፣ ለእናት/አባት እና ለሌሎች ወራሾች) 100% በፐርሰንት ማከፋፈያ፣ የግለሰብ ሪፖርት እና ሙሉ CRUD።"
        subtitleEn="100% heir percentage allocation across wife, daughter, son, parents & other beneficiaries with per-individual reports and full CRUD."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button
              onClick={() => {
                setShowAdd((v) => !v);
                const rem = memberRemainingShare(memberId);
                setSharePercentInput(rem > 0 ? Math.min(50, rem) : 0);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'ወራሽ / ተጠቃሚ መዝግብ', 'Add Heir / Beneficiary')}</span>
            </button>
          </div>
        }
      />

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <span className="font-semibold text-slate-900">
              {t(lang, 'አዲስ ወራሽ ቤተሰብ መመዝገቢያ', 'Register New Heir / Beneficiary')}
            </span>
            <span className="font-mono text-[11px] text-slate-600 tabular-nums">
              {t(lang, `ለዚህ አባል ቀሪ ያልተከፋፈለ ድርሻ: ${selectedAddRemaining}%`, `Remaining unallocated share: ${selectedAddRemaining}%`)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የሰራዊት አባል', 'Member')}</label>
              <select
                value={memberId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setMemberId(nextId);
                  setDistMemberId(nextId);
                  const rem = memberRemainingShare(nextId);
                  setSharePercentInput(rem > 0 ? Math.min(50, rem) : 0);
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የወራሽ ስም *', 'Heir Full Name *')}</label>
              <input
                value={depNameAm}
                onChange={(e) => setDepNameAm(e.target.value)}
                placeholder={t(lang, 'ሙሉ ስም *', 'Full Name *')}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ዝምድና', 'Relationship')}</label>
              <select
                value={relAm}
                onChange={(e) => setRelAm(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {HEIR_RELATIONSHIP_PRESETS.map((r) => (
                  <option key={r.am} value={r.am}>
                    {lang === 'am' ? `${r.am} (${r.en})` : `${r.en} (${r.am})`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ድርሻ (%) *', 'Share (%) *')}</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={sharePercentInput}
                onChange={(e) => setSharePercentInput(Number(e.target.value))}
                className="w-full border border-slate-300 px-3 py-2 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ፕሮግራም', 'Program')}</label>
              <select
                value={program}
                onChange={(e) => setProgram(e.target.value as DependentCareRecord['careProgram'])}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="Standard Beneficiary">Standard Beneficiary</option>
                <option value="Martyr Family Support">Martyr Family Support</option>
                <option value="Wounded Care">Wounded Care</option>
                <option value="Veteran Rehab">Veteran Rehab</option>
              </select>
            </div>
            <div className="flex gap-2">
              <div className="w-24">
                <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ወርሃዊ ድጋፍ', 'Stipend')}</label>
                <input
                  type="number"
                  value={stipend}
                  onChange={(e) => setStipend(Number(e.target.value))}
                  className="w-full border border-slate-300 px-2 py-2 font-mono"
                />
              </div>
              <button type="submit" className="flex-1 px-3 py-2 bg-[#1B4332] text-white font-medium self-end">
                {t(lang, 'መዝግብ', 'Save')}
              </button>
            </div>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const preset = HEIR_RELATIONSHIP_PRESETS.find((r) => r.am === editing.relationshipAm);
            updateDependent(editing.id, {
              ...editing,
              relationshipEn: preset ? preset.en : editing.relationshipEn,
            });
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end text-xs"
        >
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የወራሽ ስም', 'Heir Name')}</label>
            <input
              value={editing.dependentNameAm}
              onChange={(e) => setEditing({ ...editing, dependentNameAm: e.target.value, dependentNameEn: e.target.value })}
              className="w-full border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ዝምድና', 'Relationship')}</label>
            <select
              value={editing.relationshipAm}
              onChange={(e) => setEditing({ ...editing, relationshipAm: e.target.value })}
              className="w-full border border-slate-300 px-3 py-2 bg-white"
            >
              {!HEIR_RELATIONSHIP_PRESETS.some((r) => r.am === editing.relationshipAm) && (
                <option value={editing.relationshipAm}>{editing.relationshipAm}</option>
              )}
              {HEIR_RELATIONSHIP_PRESETS.map((r) => (
                <option key={r.am} value={r.am}>{lang === 'am' ? r.am : r.en}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ድርሻ (%)', 'Share (%)')}</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={editing.sharePercent ?? 0}
              onChange={(e) => setEditing({ ...editing, sharePercent: Number(e.target.value) })}
              className="w-full border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ወርሃዊ ድጋፍ', 'Stipend')}</label>
            <input
              type="number"
              value={editing.monthlyStipendETB}
              onChange={(e) => setEditing({ ...editing, monthlyStipendETB: Number(e.target.value) })}
              className="w-full border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      {/* Interactive 100% Family Heir Percentage Distribution Panel */}
      <div className="border border-slate-300 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {t(lang, 'ለወራሽ ቤተሰብ 100% ማከፋፈያ እና የግለሰብ ሪፖርት', '100% Individual Heir Distribution & Personal Report')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {t(
                  lang,
                  'የአንድን የሰራዊት አባል ጠቅላላ መብት 100% ለወራሽ ቤተሰብ (ሚስት፣ ሴት ልጅ፣ ወንድ ልጅ...) ያከፋፍሉ እና የግለሰቡን ሪፖርት በPDF/Word/Excel ያውጡ።',
                  'Allocate 100% of an individual member’s benefit across heirs and export that individual’s report in PDF/Word/Excel.'
                )}
              </p>
            </div>
            <div className="shrink-0">
              <ReportExportToolbar report={individualHeirReport} lang={lang} onExported={showToast} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={distMemberId}
              onChange={(e) => handleSelectDistMember(e.target.value)}
              className="border border-slate-300 bg-white px-3 py-2"
            >
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-2.5 py-1.5">
              <span className="text-slate-600">{t(lang, 'ጠቅላላ መጠን (ETB):', 'Total Pool (ETB):')}</span>
              <input
                type="number"
                min={0}
                value={distPoolETB}
                onChange={(e) => setDistPoolETB(Math.max(0, Number(e.target.value) || 0))}
                className="w-28 border border-slate-300 bg-white px-2 py-1 font-mono text-right tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* 100% Progress Bar & Summary */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-mono tabular-nums text-slate-800">
              {t(lang, 'የተከፋፈለ ድምር:', 'Allocated Total:')}{' '}
              <strong className={Math.abs(distTotalPercent - 100) < 0.01 ? 'text-[#1B4332]' : distTotalPercent > 100 ? 'text-red-700' : 'text-amber-700'}>
                {distTotalPercent}%
              </strong>{' '}
              · {t(lang, 'ቀሪ:', 'Remaining:')}{' '}
              <strong className={distRemainingPercent === 0 ? 'text-[#1B4332]' : 'text-slate-900'}>
                {distRemainingPercent}%
              </strong>
            </div>
            <StatusText
              tone={Math.abs(distTotalPercent - 100) < 0.01 ? 'success' : distTotalPercent > 100 ? 'danger' : 'warning'}
              label={
                Math.abs(distTotalPercent - 100) < 0.01
                  ? t(lang, '100% ሙሉ በሙሉ ተከፋፍሏል', '100% Balanced')
                  : distTotalPercent > 100
                  ? t(lang, `ከ100% በ ${Math.abs(distRemainingPercent)}% በልጧል`, `Over by ${Math.abs(distRemainingPercent)}%`)
                  : t(lang, `${distRemainingPercent}% ቀሪ አልተከፋፈለም`, `${distRemainingPercent}% Unallocated`)
              }
            />
          </div>
          <div className="w-full h-3 bg-slate-100 border border-slate-200 flex overflow-hidden">
            {distHeirs.map((heir, idx) => {
              const pct = Math.max(0, getHeirDraftPercent(heir));
              const palette = ['bg-[#1B4332]', 'bg-[#2D6A4F]', 'bg-[#40916C]', 'bg-[#52B788]', 'bg-[#74C69D]'];
              return (
                <div
                  key={heir.id}
                  style={{ width: `${Math.min(100, pct)}%` }}
                  className={`${palette[idx % palette.length]} h-full border-r border-white/60 transition-all`}
                  title={`${heir.dependentNameAm} (${heir.relationshipAm}): ${pct}%`}
                />
              );
            })}
          </div>
        </div>

        {distHeirs.length > 0 ? (
          <div className="space-y-3">
            <div className="border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                    <th className="py-2.5 px-4">{t(lang, 'የወራሽ ስም', 'Heir Name')}</th>
                    <th className="py-2.5 px-4">{t(lang, 'ዝምድና', 'Relationship')}</th>
                    <th className="py-2.5 px-4 text-right">{t(lang, 'ድርሻ (%)', 'Share (%)')}</th>
                    <th className="py-2.5 px-4 text-right">{t(lang, 'የብር ድርሻ (ETB)', 'ETB Amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {distHeirs.map((heir) => {
                    const pct = getHeirDraftPercent(heir);
                    const etbShare = Math.round(distPoolETB * (pct / 100) * 100) / 100;
                    return (
                      <tr key={heir.id}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {lang === 'am' ? heir.dependentNameAm : heir.dependentNameEn}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {lang === 'am' ? heir.relationshipAm : heir.relationshipEn}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={pct}
                              onChange={(e) =>
                                setDraftShares((prev) => ({
                                  ...prev,
                                  [heir.id]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-20 border border-slate-300 px-2 py-1 text-right font-mono tabular-nums"
                            />
                            <span className="font-mono text-slate-500">%</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#1B4332] tabular-nums">
                          {formatETB(etbShare)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSplitEqually100}
                  className="px-3 py-1.5 border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                >
                  {t(lang, 'በእኩል 100% አከፋፍል', 'Split Equally (100%)')}
                </button>
                {hasSpouseAndChildren && (
                  <button
                    type="button"
                    onClick={handleSplitSpouseHalfChildrenHalf}
                    className="px-3 py-1.5 border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  >
                    {t(lang, '50% ለትዳር ጓደኛ + 50% ለልጆች', '50% Spouse + 50% Children')}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSaveDistribution}
                disabled={Math.abs(distTotalPercent - 100) > 0.01}
                className="px-4 py-2 bg-[#1B4332] text-white font-medium disabled:bg-slate-200 disabled:text-slate-500 hover:bg-[#143326]"
              >
                {t(lang, '100% ድርሻ አስቀምጥ', 'Save 100% Distribution')}
              </button>
            </div>
          </div>
        ) : (
          <div className="border border-dashed border-slate-300 bg-slate-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              {t(
                lang,
                'ለዚህ አባል የተመዘገቡ ወራሽ ቤተሰቦች የሉም። ለሚስት፣ ለሴት ልጅ፣ ለወንድ ልጅ ወይም ለሌላ ወራሽ 100% ለማከፋፈል ወራሽ ይመዝግቡ።',
                'No registered heirs for this member yet. Add heirs (wife, daughter, son, etc.) to allocate 100%.'
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                setMemberId(distMemberId);
                setSharePercentInput(100);
                setShowAdd(true);
              }}
              className="px-3 py-1.5 bg-[#1B4332] text-white font-medium shrink-0"
            >
              {t(lang, '+ ለዚህ አባል ወራሽ መዝግብ', '+ Add Heir for Member')}
            </button>
          </div>
        )}
      </div>

      {/* All Beneficiaries Registry (with Individual Member Filter) */}
      <div className="border border-slate-200 bg-white overflow-x-auto">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900">
            {t(lang, 'የተመዘገቡ ወራሽ ቤተሰቦች መዝገብ', 'Registered Heirs & Beneficiaries Registry')} ({filteredRegistryDeps.length})
          </span>
          <select
            value={registryMemberFilter}
            onChange={(e) => setRegistryMemberFilter(e.target.value)}
            className="border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="ALL">{t(lang, 'ሁሉም አባላት', 'All Personnel Members')}</option>
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>
                {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}
              </option>
            ))}
          </select>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'ወራሽ / ተጠቃሚ', 'Beneficiary / Heir')}</th>
              <th className="py-3 px-4">{t(lang, 'ተያያዥ አባል', 'Linked Member')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ድርሻ (%)', 'Share (%)')}</th>
              <th className="py-3 px-4">{t(lang, 'ፕሮግራም', 'Program')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ወርሃዊ ድጋፍ', 'Stipend')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {filteredRegistryDeps.map((dep) => (
              <tr key={dep.id}>
                <td className="py-3.5 px-4">
                  <div className="font-medium text-slate-900 flex items-center gap-2">
                    <HeartHandshake className="h-4 w-4 text-slate-400" />
                    <span>{lang === 'am' ? dep.dependentNameAm : dep.dependentNameEn}</span>
                  </div>
                  <div className="text-xs text-slate-500">{lang === 'am' ? dep.relationshipAm : dep.relationshipEn}</div>
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-700">
                  <button
                    type="button"
                    onClick={() => handleSelectDistMember(dep.personnelId)}
                    className="text-left hover:text-[#1B4332] hover:underline"
                    title={t(lang, 'የዚህን ግለሰብ ሪፖርት እና ማከፋፈያ ክፈት', 'Open this individual’s distribution & report')}
                  >
                    {lang === 'am' ? dep.memberNameAm : dep.memberNameEn}
                  </button>
                </td>
                <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#1B4332] tabular-nums">
                  {dep.sharePercent ?? 0}%
                </td>
                <td className="py-3.5 px-4 text-xs font-medium text-slate-900">{dep.careProgram}</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">{dep.monthlyStipendETB > 0 ? formatETB(dep.monthlyStipendETB) : '—'}</td>
                <td className="py-3.5 px-4"><StatusText tone={dep.supportStatus === 'Active' ? 'success' : 'warning'} label={dep.supportStatus} /></td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button onClick={() => setEditing(dep)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => deleteDependent(dep.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

