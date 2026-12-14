import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  Language,
  RecruitGanttPhase,
  RecruitQuotaPlan,
  RecruitRegionAllocation,
} from '../types/erp';
import { t } from '../i18n/translations';
import {
  ETHIOPIAN_MONTHS,
  REGION_CHART_PALETTE,
  buildDefaultRecruitPhases,
  getEthiopicMonthLabel,
  getQuarterForMonth,
  getZoneTrainingBreakdown,
} from '../data/recruitQuotaSeed';
import { RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import { ReportExportToolbar } from './ReportExportToolbar';
import { ReportTableData } from '../utils/reportExport';
import { StatusText } from './UIPrimitives';

function GanttTrackBarSvg({
  startMonth,
  endMonth,
  progressPercent,
  color,
  label,
  isPhase,
}: {
  startMonth: number;
  endMonth: number;
  progressPercent: number;
  color: string;
  label?: string;
  isPhase?: boolean;
}) {
  const safeStart = Math.max(1, Math.min(13, Math.round(startMonth || 1)));
  const safeEnd = Math.max(safeStart, Math.min(13, Math.round(endMonth || safeStart)));
  const safePct = Math.max(0, Math.min(100, Math.round(progressPercent || 0)));

  const colW = 50; // 13 * 50 = 650
  const x = (safeStart - 1) * colW + 2;
  const fullW = (safeEnd - safeStart + 1) * colW - 4;
  const fillW = Math.round((fullW * safePct) / 100);
  const barH = isPhase ? 16 : 14;
  const y = isPhase ? 5 : 6;

  return (
    <svg
      viewBox="0 0 650 26"
      className="w-full h-6.5 block select-none"
      preserveAspectRatio="none"
    >
      {/* 13 Ethiopian Month vertical divider lines */}
      {ETHIOPIAN_MONTHS.map((m, idx) => (
        <g key={m.index}>
          <rect
            x={idx * colW}
            y={0}
            width={colW}
            height={26}
            fill={idx % 2 === 0 ? '#ffffff' : '#f8fafc'}
          />
          <line
            x1={(idx + 1) * colW}
            y1={0}
            x2={(idx + 1) * colW}
            y2={26}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        </g>
      ))}

      {/* Planned Span Track */}
      <rect
        x={x}
        y={y}
        width={fullW}
        height={barH}
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth="1"
      />

      {/* Completed Progress Fill */}
      {fillW > 0 && (
        <rect x={x} y={y} width={fillW} height={barH} fill={color} fillOpacity={0.9} />
      )}

      {/* Span / Progress label */}
      {label && fullW >= 42 && (
        <text
          x={x + 6}
          y={y + barH - 3.5}
          fontSize="9.5"
          fontFamily="IBM Plex Mono, monospace"
          fontWeight="600"
          fill={safePct >= 45 ? '#ffffff' : '#0f172a'}
        >
          {label}
        </text>
      )}
    </svg>
  );
}

export function RecruitGanttChartSection({
  plan,
  selectedRegionId,
  onSelectRegion,
  onUpdatePlan,
  lang,
  onExported,
  onOpenFullPrint,
}: {
  plan: RecruitQuotaPlan;
  selectedRegionId: string;
  onSelectRegion: (regionId: string) => void;
  onUpdatePlan: (id: string, patch: Partial<RecruitQuotaPlan>) => void;
  lang: Language;
  onExported: (msg: string) => void;
  onOpenFullPrint?: () => void;
}) {
  const [ganttScope, setGanttScope] = useState<'all_hierarchy' | 'selected_region_zones'>(
    'all_hierarchy'
  );
  const [expandedGanttRegions, setExpandedGanttRegions] = useState<Record<string, boolean>>({});
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [showAddPhase, setShowAddPhase] = useState(false);

  const [newPhaseTitle, setNewPhaseTitle] = useState('');
  const [newPhaseOwner, setNewPhaseOwner] = useState('የሰው ሃብት ዋና መምሪያ');
  const [newPhaseStart, setNewPhaseStart] = useState(2);
  const [newPhaseEnd, setNewPhaseEnd] = useState(6);

  const phases = useMemo(
    () => (plan.phases && plan.phases.length > 0 ? plan.phases : buildDefaultRecruitPhases(plan.status)),
    [plan.phases, plan.status]
  );

  const selectedRegion: RecruitRegionAllocation = useMemo(
    () => plan.regions.find((r) => r.regionId === selectedRegionId) ?? plan.regions[0],
    [plan.regions, selectedRegionId]
  );

  // Compute monthly recruitment intake histogram + cumulative curve across the 13 Ethiopian months
  const monthlyVelocity = useMemo(() => {
    const counts = Array.from({ length: 13 }, () => 0);

    for (const reg of plan.regions) {
      for (const z of reg.zones) {
        const s = Math.max(1, Math.min(13, z.startMonth ?? reg.startMonth ?? 2));
        const e = Math.max(s, Math.min(13, z.endMonth ?? reg.endMonth ?? 8));
        const span = e - s + 1;
        const base = Math.floor(z.plannedQuota / span);
        let rem = z.plannedQuota - base * span;
        for (let m = s; m <= e; m += 1) {
          counts[m - 1] += base + (rem > 0 ? 1 : 0);
          if (rem > 0) rem -= 1;
        }
      }
    }

    let running = 0;
    const total = Math.max(
      1,
      counts.reduce((acc, v) => acc + v, 0)
    );
    const maxMonthly = Math.max(1, ...counts);

    return ETHIOPIAN_MONTHS.map((m, idx) => {
      const value = counts[idx] ?? 0;
      running += value;
      return {
        ...m,
        value,
        cumulative: running,
        cumulativePct: (running / total) * 100,
        heightPct: (value / maxMonthly) * 100,
      };
    });
  }, [plan.regions]);

  const quarterTotals = useMemo(() => {
    const q = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    for (const item of monthlyVelocity) {
      q[item.quarter] += item.value;
    }
    return q;
  }, [monthlyVelocity]);

  const handleUpdatePhase = (phaseId: string, patch: Partial<RecruitGanttPhase>) => {
    const nextPhases = phases.map((ph) => {
      if (ph.id !== phaseId) return ph;
      const merged = { ...ph, ...patch };
      const s = Math.max(1, Math.min(13, merged.startMonth));
      const e = Math.max(s, Math.min(13, merged.endMonth));
      const p = Math.max(0, Math.min(100, merged.progressPercent));
      return { ...merged, startMonth: s, endMonth: e, progressPercent: p };
    });
    onUpdatePlan(plan.id, { phases: nextPhases });
  };

  const handleDeletePhase = (phaseId: string) => {
    onUpdatePlan(plan.id, { phases: phases.filter((ph) => ph.id !== phaseId) });
  };

  const handleAddPhase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhaseTitle.trim()) return;
    const s = Math.max(1, Math.min(13, newPhaseStart));
    const end = Math.max(s, Math.min(13, newPhaseEnd));
    const next: RecruitGanttPhase = {
      id: `ph-${Date.now()}`,
      code: `PH-0${phases.length + 1}`,
      titleAm: newPhaseTitle.trim(),
      titleEn: newPhaseTitle.trim(),
      ownerAm: newPhaseOwner.trim() || 'HR',
      ownerEn: newPhaseOwner.trim() || 'HR',
      startMonth: s,
      endMonth: end,
      progressPercent: 0,
      status: 'Planned',
      deliverableAm: 'ተጨማሪ የዕቅድ ተግባር',
      deliverableEn: 'Custom annual plan task',
    };
    onUpdatePlan(plan.id, { phases: [...phases, next] });
    setNewPhaseTitle('');
    setShowAddPhase(false);
  };

  const handleUpdateRegionTimeline = (
    regionId: string,
    patch: Partial<{ startMonth: number; endMonth: number; progressPercent: number }>
  ) => {
    const nextRegions = plan.regions.map((r) => {
      if (r.regionId !== regionId) return r;
      const s = Math.max(1, Math.min(13, patch.startMonth ?? r.startMonth ?? 2));
      const e = Math.max(s, Math.min(13, patch.endMonth ?? r.endMonth ?? 8));
      const p = Math.max(0, Math.min(100, patch.progressPercent ?? r.progressPercent ?? 0));
      const nextZones =
        patch.startMonth !== undefined || patch.endMonth !== undefined
          ? r.zones.map((z) => ({
              ...z,
              startMonth: Math.max(s, Math.min(e, z.startMonth ?? s)),
              endMonth: Math.max(
                Math.max(s, Math.min(e, z.startMonth ?? s)),
                Math.min(e, z.endMonth ?? e)
              ),
            }))
          : r.zones;
      return { ...r, startMonth: s, endMonth: e, progressPercent: p, zones: nextZones };
    });
    onUpdatePlan(plan.id, { regions: nextRegions });
  };

  const handleUpdateZoneTimeline = (
    regionId: string,
    zoneId: string,
    patch: Partial<{ startMonth: number; endMonth: number; progressPercent: number }>
  ) => {
    const nextRegions = plan.regions.map((r) => {
      if (r.regionId !== regionId) return r;
      const nextZones = r.zones.map((z) => {
        if (z.zoneId !== zoneId) return z;
        const s = Math.max(1, Math.min(13, patch.startMonth ?? z.startMonth ?? r.startMonth ?? 2));
        const e = Math.max(s, Math.min(13, patch.endMonth ?? z.endMonth ?? r.endMonth ?? 8));
        const p = Math.max(0, Math.min(100, patch.progressPercent ?? z.progressPercent ?? 0));
        return { ...z, startMonth: s, endMonth: e, progressPercent: p };
      });
      const avgP =
        nextZones.length > 0
          ? Math.round(
              nextZones.reduce((acc, z) => acc + (z.progressPercent ?? 0), 0) / nextZones.length
            )
          : r.progressPercent ?? 0;
      const minS = Math.min(...nextZones.map((z) => z.startMonth ?? 13));
      const maxE = Math.max(...nextZones.map((z) => z.endMonth ?? 1));
      return {
        ...r,
        startMonth: minS,
        endMonth: maxE,
        progressPercent: avgP,
        zones: nextZones,
      };
    });
    onUpdatePlan(plan.id, { regions: nextRegions });
  };

  // Comprehensive All-in-One Annual Plan + Gantt + Region -> Zone + Mixed Training Report
  const comprehensiveGanttReport: ReportTableData = useMemo(() => {
    const rows: Array<Array<string | number>> = [];

    for (const ph of phases) {
      rows.push([
        t(lang, 'ደረጃ (Phase)', 'Phase'),
        ph.code,
        lang === 'am' ? ph.titleAm : ph.titleEn,
        '—',
        `${getEthiopicMonthLabel(ph.startMonth, lang)} → ${getEthiopicMonthLabel(ph.endMonth, lang)}`,
        `${ph.endMonth - ph.startMonth + 1} ${t(lang, 'ወር', 'mo')}`,
        `${getQuarterForMonth(ph.startMonth)}–${getQuarterForMonth(ph.endMonth)}`,
        `${ph.progressPercent}%`,
        '—',
        '—',
        '—',
        '—',
        '—',
        lang === 'am' ? ph.ownerAm : ph.ownerEn,
      ]);
    }

    for (const reg of plan.regions) {
      const rStart = reg.startMonth ?? 2;
      const rEnd = reg.endMonth ?? 8;
      const rProg = reg.progressPercent ?? 0;
      const rTcSum: Record<string, number> = {};
      for (const z of reg.zones) {
        const bd = getZoneTrainingBreakdown(z);
        for (const tc of RECRUIT_TRAINING_CENTERS) {
          rTcSum[tc.id] = (rTcSum[tc.id] ?? 0) + (bd[tc.id] ?? 0);
        }
      }

      rows.push([
        t(lang, 'ክልል (Region)', 'Region'),
        reg.shortCode,
        lang === 'am' ? reg.regionAm : reg.regionEn,
        reg.plannedQuota,
        `${getEthiopicMonthLabel(rStart, lang)} → ${getEthiopicMonthLabel(rEnd, lang)}`,
        `${rEnd - rStart + 1} ${t(lang, 'ወር', 'mo')}`,
        `${getQuarterForMonth(rStart)}–${getQuarterForMonth(rEnd)}`,
        `${rProg}%`,
        reg.femaleTarget,
        rTcSum['trn-hurso'] ?? 0,
        rTcSum['trn-tolay'] ?? 0,
        rTcSum['trn-bir-sheleko'] ?? 0,
        rTcSum['trn-blate'] ?? 0,
        `${reg.zones.length} ${t(lang, 'ዞኖች', 'Zones')}`,
      ]);

      for (const z of reg.zones) {
        const zStart = z.startMonth ?? rStart;
        const zEnd = z.endMonth ?? rEnd;
        const zProg = z.progressPercent ?? rProg;
        const bd = getZoneTrainingBreakdown(z);

        rows.push([
          t(lang, '↳ ዞን (Zone)', '↳ Zone'),
          reg.shortCode,
          `${lang === 'am' ? reg.regionAm : reg.regionEn} · ${lang === 'am' ? z.zoneAm : z.zoneEn}`,
          z.plannedQuota,
          `${getEthiopicMonthLabel(zStart, lang)} → ${getEthiopicMonthLabel(zEnd, lang)}`,
          `${zEnd - zStart + 1} ${t(lang, 'ወር', 'mo')}`,
          `${getQuarterForMonth(zStart)}–${getQuarterForMonth(zEnd)}`,
          `${zProg}%`,
          z.femaleTarget,
          bd['trn-hurso'] ?? 0,
          bd['trn-tolay'] ?? 0,
          bd['trn-bir-sheleko'] ?? 0,
          bd['trn-blate'] ?? 0,
          t(lang, 'የዞን ምልመላ ቦርድ', 'Zonal Board'),
        ]);
      }
    }

    return {
      filePrefix: `ENDF-Annual-Recruit-Gantt-${plan.fiscalYearEc}EC`,
      titleAm: `የ${plan.fiscalYearEc} ዓ.ም (ዙር ${plan.intakeRound}) ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን — ከክልል እስከ ዞን ሙሉ ጋንት ሪፖርት`,
      titleEn: `EC ${plan.fiscalYearEc} (Round ${plan.intakeRound}) Comprehensive Annual Recruitment Plan & Gantt Report (Region → Zone)`,
      subtitleAm: `ጠቅላላ ዕቅድ: ${plan.totalTarget.toLocaleString()} | 14 ክልሎች | ${plan.regions.reduce((s, r) => s + r.zones.length, 0)} ዞኖች | 13 የኢትዮጵያ ወራት (መስከረም–ጳጉሜ)`,
      subtitleEn: `Total Target: ${plan.totalTarget.toLocaleString()} | 14 Regions | ${plan.regions.reduce((s, r) => s + r.zones.length, 0)} Zones | 13 Ethiopian Months`,
      headers: [
        t(lang, 'ደረጃ', 'Level'),
        t(lang, 'ኮድ', 'Code'),
        t(lang, 'ተግባር / ክልል / ዞን', 'Phase / Region / Zone'),
        t(lang, 'የታቀደ ኮታ', 'Quota'),
        t(lang, 'የጊዜ ሰሌዳ (ወራት)', 'Schedule (EC Months)'),
        t(lang, 'ቆይታ', 'Duration'),
        t(lang, 'ሩብ ዓመት', 'Quarter'),
        t(lang, 'አፈጻጸም (%)', 'Progress'),
        t(lang, 'ሴት ኢላማ', 'Female'),
        t(lang, 'ሁርሶ', 'Hurso'),
        t(lang, 'ጦላይ', 'Tolay'),
        t(lang, 'ብር ሸለቆ', 'Bir Sheleko'),
        t(lang, 'ብላቴ', 'Blate'),
        t(lang, 'ኃላፊ ክፍል / ማስታወሻ', 'Owner / Notes'),
      ],
      rows,
    };
  }, [lang, phases, plan]);

  const statusTone = (st: RecruitGanttPhase['status']): 'success' | 'warning' | 'danger' | 'neutral' => {
    if (st === 'Completed') return 'success';
    if (st === 'In Progress') return 'neutral';
    if (st === 'Delayed') return 'danger';
    return 'warning';
  };

  return (
    <div className="space-y-5">
      {/* Main Gantt Chart Container */}
      <div className="border border-slate-300 bg-white">
        <div className="p-4 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarRange className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  `የ${plan.fiscalYearEc} ዓ.ም ዓመታዊ የሰራዊት ቅጥርና ምልመላ ጋንት ቻርት (መስከረም – ጳጉሜ)`,
                  `EC ${plan.fiscalYearEc} Annual Army Recruitment & Enlistment Gantt Chart (13 Months)`
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'ከእቅድ ዝግጅት እስከ 8-ዲጂት ቋሚ ቅጥር ያሉ ደረጃዎችን፣ የ14ቱን ክልሎችና የሁሉንም ዞኖች ወርሃዊ የጊዜ ሰሌዳ ያሳያል፤ ክልል ሲዘረጉ በስሩ ያሉትን ዞኖች በጋንት ያያሉ።',
                'Tracks operational phases, all 14 regions, and every zone across the 13-month Ethiopian calendar. Expand any region or switch to Zonal Gantt to inspect/edit timings.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setGanttScope('all_hierarchy')}
                className={`px-2.5 py-1 font-medium whitespace-nowrap ${
                  ganttScope === 'all_hierarchy'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                {t(lang, 'ደረጃዎች + 14 ክልሎች', 'Phases + 14 Regions')}
              </button>
              <button
                type="button"
                onClick={() => setGanttScope('selected_region_zones')}
                className={`px-2.5 py-1 font-medium whitespace-nowrap ${
                  ganttScope === 'selected_region_zones'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                {t(lang, 'የተመረጠው ክልል ዞኖች', 'Region → Zones Gantt')}
              </button>
            </div>

            {ganttScope === 'selected_region_zones' && selectedRegion && (
              <select
                value={selectedRegion.regionId}
                onChange={(e) => onSelectRegion(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
              >
                {plan.regions.map((r) => (
                  <option key={r.regionId} value={r.regionId}>
                    {r.shortCode} · {lang === 'am' ? r.regionAm : r.regionEn} ({r.zones.length})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowAddPhase((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#1B4332]" />
              <span>{t(lang, 'የጋንት ደረጃ ጨምር', 'Add Phase')}</span>
            </button>

            {onOpenFullPrint && (
              <button
                type="button"
                onClick={onOpenFullPrint}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t(lang, 'ሙሉ ዳሽቦርድ እና ጋንት ፕሪንት', 'Print Full Dashboard')}</span>
              </button>
            )}

            <ReportExportToolbar
              report={comprehensiveGanttReport}
              lang={lang}
              onExported={onExported}
            />
          </div>
        </div>

        {/* Add Custom Gantt Phase Form */}
        {showAddPhase && (
          <form
            onSubmit={handleAddPhase}
            className="p-4 border-b border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end text-xs"
          >
            <div className="lg:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የተግባር / የደረጃ ርዕስ *', 'Phase / Milestone Title *')}
              </label>
              <input
                value={newPhaseTitle}
                onChange={(e) => setNewPhaseTitle(e.target.value)}
                placeholder={t(lang, 'ለምሳሌ፡ የ2ኛ ዙር ማጣራት...', 'e.g. Second Round Vetting...')}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'ኃላፊ ክፍል', 'Owner')}
              </label>
              <input
                value={newPhaseOwner}
                onChange={(e) => setNewPhaseOwner(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'መጀመሪያ ወር', 'Start Month')}
              </label>
              <select
                value={newPhaseStart}
                onChange={(e) => setNewPhaseStart(Number(e.target.value))}
                className="w-full border border-slate-300 bg-white px-2 py-1.5"
              >
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.index}. {lang === 'am' ? m.am : m.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'መጨረሻ ወር', 'End Month')}
              </label>
              <select
                value={newPhaseEnd}
                onChange={(e) => setNewPhaseEnd(Number(e.target.value))}
                className="w-full border border-slate-300 bg-white px-2 py-1.5"
              >
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.index}. {lang === 'am' ? m.am : m.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowAddPhase(false)}
                className="px-3 py-1.5 border border-slate-300 bg-white"
              >
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button type="submit" className="px-3 py-1.5 bg-[#1B4332] text-white font-medium">
                {t(lang, 'ጨምር', 'Add')}
              </button>
            </div>
          </form>
        )}

        {/* Gantt Legend */}
        <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 bg-[#1B4332]/25 border border-[#1B4332] inline-block" />
              <span>{t(lang, 'የታቀደ የጊዜ ክልል (Planned Span)', 'Planned Duration')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 bg-[#1B4332] inline-block" />
              <span>{t(lang, 'የተፈጸመ (%) (Progress)', 'Completed Progress %')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Pencil className="h-3 w-3 text-slate-500" />
              <span>{t(lang, 'ማስተካከያ ላይ ሲጫኑ ወርና አፈጻጸም (%) መቀየር ይችላሉ', 'Click edit icon on any row to adjust months & %')}</span>
            </span>
          </div>
          <div className="font-mono tabular-nums text-slate-700">
            Q1: {quarterTotals.Q1.toLocaleString()} · Q2: {quarterTotals.Q2.toLocaleString()} · Q3:{' '}
            {quarterTotals.Q3.toLocaleString()} · Q4: {quarterTotals.Q4.toLocaleString()}
          </div>
        </div>

        {/* Scrollable 13-Month Gantt Grid Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-left border-collapse text-xs">
            <thead>
              {/* Row 1: Quarters */}
              <tr className="border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                <th rowSpan={2} className="py-2 px-3 border-r border-slate-200 w-72 align-bottom">
                  {t(lang, 'ተግባር / ክልል / ዞን', 'Task / Region / Zone')}
                </th>
                <th rowSpan={2} className="py-2 px-2 border-r border-slate-200 w-24 text-right align-bottom">
                  {t(lang, 'ኮታ / ኃላፊ', 'Quota / Owner')}
                </th>
                <th rowSpan={2} className="py-2 px-2 border-r border-slate-200 w-20 text-right align-bottom">
                  {t(lang, 'አፈጻጸም', 'Progress')}
                </th>
                <th colSpan={3} className="py-1 px-1 text-center border-r border-slate-200">
                  {t(lang, '1ኛ ሩብ ዓመት (Q1)', 'Q1 (Mes–Hid)')}
                </th>
                <th colSpan={3} className="py-1 px-1 text-center border-r border-slate-200">
                  {t(lang, '2ኛ ሩብ ዓመት (Q2)', 'Q2 (Tah–Yek)')}
                </th>
                <th colSpan={3} className="py-1 px-1 text-center border-r border-slate-200">
                  {t(lang, '3ኛ ሩብ ዓመት (Q3)', 'Q3 (Meg–Gin)')}
                </th>
                <th colSpan={4} className="py-1 px-1 text-center">
                  {t(lang, '4ኛ ሩብ ዓመት (Q4)', 'Q4 (Sen–Pag)')}
                </th>
              </tr>
              {/* Row 2: 13 Ethiopian Months */}
              <tr className="border-b border-slate-300 bg-slate-50 text-[10px] font-medium text-slate-600">
                {ETHIOPIAN_MONTHS.map((m) => (
                  <th
                    key={m.index}
                    className="py-1.5 px-0.5 text-center border-r border-slate-200 last:border-r-0 w-[48px]"
                  >
                    <div className="font-mono text-[9px] text-slate-400">{m.index}</div>
                    <div>{lang === 'am' ? m.shortAm : m.shortEn}</div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {ganttScope === 'all_hierarchy' ? (
                <>
                  {/* Section A: Operational Phases */}
                  <tr className="bg-slate-100/80">
                    <td colSpan={16} className="py-1.5 px-3 text-[11px] font-semibold text-slate-800">
                      {t(
                        lang,
                        'ሀ. ዓመታዊ የምልመላ እና ቅጥር ስራ ደረጃዎች (Annual Operational Phases)',
                        'A. Annual Operational Recruitment Phases'
                      )}
                    </td>
                  </tr>
                  {phases.map((ph) => {
                    const isEditing = editingRowId === ph.id;
                    return (
                      <React.Fragment key={ph.id}>
                        <tr className="hover:bg-slate-50">
                          <td className="py-2 px-3 border-r border-slate-200">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[10px] text-[#1B4332] font-semibold">
                                    {ph.code}
                                  </span>
                                  <span className="font-medium text-slate-900 truncate">
                                    {lang === 'am' ? ph.titleAm : ph.titleEn}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  <StatusText tone={statusTone(ph.status)} label={ph.status} />
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(isEditing ? null : ph.id)}
                                  className="p-1 text-slate-500 hover:text-slate-900"
                                  title={t(lang, 'አርም', 'Edit timeline')}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                {phases.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePhase(ph.id)}
                                    className="p-1 text-red-700 hover:text-red-900"
                                    title={t(lang, 'ሰርዝ', 'Delete')}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right text-[11px] text-slate-600 truncate max-w-[120px]">
                            {lang === 'am' ? ph.ownerAm : ph.ownerEn}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {ph.progressPercent}%
                          </td>
                          <td colSpan={13} className="p-0 align-middle">
                            <GanttTrackBarSvg
                              startMonth={ph.startMonth}
                              endMonth={ph.endMonth}
                              progressPercent={ph.progressPercent}
                              color="#1B4332"
                              label={`${getEthiopicMonthLabel(ph.startMonth, lang, true)}–${getEthiopicMonthLabel(ph.endMonth, lang, true)} (${ph.progressPercent}%)`}
                              isPhase
                            />
                          </td>
                        </tr>
                        {isEditing && (
                          <tr className="bg-emerald-50/40">
                            <td colSpan={16} className="p-3">
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="text-slate-600">{t(lang, 'መጀመሪያ:', 'Start:')}</span>
                                  <select
                                    value={ph.startMonth}
                                    onChange={(e) =>
                                      handleUpdatePhase(ph.id, { startMonth: Number(e.target.value) })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="text-slate-600">{t(lang, 'መጨረሻ:', 'End:')}</span>
                                  <select
                                    value={ph.endMonth}
                                    onChange={(e) =>
                                      handleUpdatePhase(ph.id, { endMonth: Number(e.target.value) })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="text-slate-600">{t(lang, 'አፈጻጸም %:', 'Progress %:')}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={ph.progressPercent}
                                    onChange={(e) =>
                                      handleUpdatePhase(ph.id, {
                                        progressPercent: Number(e.target.value),
                                      })
                                    }
                                    className="w-16 border border-slate-300 bg-white px-2 py-1 font-mono"
                                  />
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span className="text-slate-600">{t(lang, 'ሁኔታ:', 'Status:')}</span>
                                  <select
                                    value={ph.status}
                                    onChange={(e) =>
                                      handleUpdatePhase(ph.id, {
                                        status: e.target.value as RecruitGanttPhase['status'],
                                      })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    <option value="Planned">Planned</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Completed">Completed</option>
                                    <option value="Delayed">Delayed</option>
                                  </select>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-2.5 py-1 bg-[#1B4332] text-white"
                                >
                                  {t(lang, 'ዝጋ', 'Done')}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Section B: All 14 Regions (Expandable down to Zones!) */}
                  <tr className="bg-slate-100/80">
                    <td colSpan={16} className="py-1.5 px-3 text-[11px] font-semibold text-slate-800">
                      {t(
                        lang,
                        'ለ. የ14ቱ ክልሎች እና የስሩ ዞኖች የምልመላ ጊዜ ሰሌዳ (ክልልን ሲጫኑ ዞኖቹ ይዘረጋሉ)',
                        'B. All 14 Regions & Cascaded Zonal Timelines (Click any Region to expand Zones)'
                      )}
                    </td>
                  </tr>
                  {plan.regions.map((reg, rIdx) => {
                    const color = REGION_CHART_PALETTE[rIdx % REGION_CHART_PALETTE.length];
                    const rStart = reg.startMonth ?? 2;
                    const rEnd = reg.endMonth ?? 8;
                    const rProg = reg.progressPercent ?? 0;
                    const isExpanded = Boolean(expandedGanttRegions[reg.regionId]);
                    const isEditing = editingRowId === reg.regionId;

                    return (
                      <React.Fragment key={reg.regionId}>
                        <tr className="hover:bg-slate-50 bg-slate-50/40">
                          <td className="py-2 px-3 border-r border-slate-200">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedGanttRegions((prev) => ({
                                    ...prev,
                                    [reg.regionId]: !isExpanded,
                                  }));
                                  onSelectRegion(reg.regionId);
                                }}
                                className="flex items-center gap-1.5 min-w-0 text-left"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                )}
                                <span
                                  className="h-2.5 w-2.5 shrink-0"
                                  style={{ backgroundColor: color }}
                                />
                                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                  {reg.shortCode}
                                </span>
                                <span className="font-semibold text-slate-900 truncate">
                                  {lang === 'am' ? reg.regionAm : reg.regionEn}
                                </span>
                                <span className="text-[10px] text-slate-500 shrink-0">
                                  ({reg.zones.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRowId(isEditing ? null : reg.regionId)}
                                className="p-1 text-slate-500 hover:text-slate-900 shrink-0"
                                title={t(lang, 'የክልሉን ጊዜ ሰሌዳ አርም', 'Edit region timeline')}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {reg.plannedQuota.toLocaleString()}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                            {rProg}%
                          </td>
                          <td
                            colSpan={13}
                            className="p-0 align-middle cursor-pointer"
                            onClick={() => {
                              setExpandedGanttRegions((prev) => ({
                                ...prev,
                                [reg.regionId]: !isExpanded,
                              }));
                              onSelectRegion(reg.regionId);
                            }}
                          >
                            <GanttTrackBarSvg
                              startMonth={rStart}
                              endMonth={rEnd}
                              progressPercent={rProg}
                              color={color}
                              label={`${reg.plannedQuota.toLocaleString()} · ${getEthiopicMonthLabel(rStart, lang, true)}–${getEthiopicMonthLabel(rEnd, lang, true)}`}
                            />
                          </td>
                        </tr>

                        {isEditing && (
                          <tr className="bg-emerald-50/40">
                            <td colSpan={16} className="p-3">
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                <span className="font-semibold text-slate-800">
                                  {lang === 'am' ? reg.regionAm : reg.regionEn}:
                                </span>
                                <label className="inline-flex items-center gap-1.5">
                                  <span>{t(lang, 'መጀመሪያ:', 'Start:')}</span>
                                  <select
                                    value={rStart}
                                    onChange={(e) =>
                                      handleUpdateRegionTimeline(reg.regionId, {
                                        startMonth: Number(e.target.value),
                                      })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span>{t(lang, 'መጨረሻ:', 'End:')}</span>
                                  <select
                                    value={rEnd}
                                    onChange={(e) =>
                                      handleUpdateRegionTimeline(reg.regionId, {
                                        endMonth: Number(e.target.value),
                                      })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="inline-flex items-center gap-1.5">
                                  <span>{t(lang, 'አፈጻጸም %:', 'Progress %:')}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={rProg}
                                    onChange={(e) =>
                                      handleUpdateRegionTimeline(reg.regionId, {
                                        progressPercent: Number(e.target.value),
                                      })
                                    }
                                    className="w-16 border border-slate-300 bg-white px-2 py-1 font-mono"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setEditingRowId(null)}
                                  className="px-2.5 py-1 bg-[#1B4332] text-white"
                                >
                                  {t(lang, 'ዝጋ', 'Done')}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}

                        {isExpanded &&
                          reg.zones.map((z) => {
                            const zStart = z.startMonth ?? rStart;
                            const zEnd = z.endMonth ?? rEnd;
                            const zProg = z.progressPercent ?? rProg;
                            const isZoneEditing = editingRowId === z.zoneId;
                            return (
                              <React.Fragment key={z.zoneId}>
                                <tr className="bg-white hover:bg-slate-50">
                                  <td className="py-1.5 px-3 pl-9 border-r border-slate-200">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-slate-700 truncate">
                                        <span className="text-slate-400 mr-1.5">↳</span>
                                        {lang === 'am' ? z.zoneAm : z.zoneEn}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingRowId(isZoneEditing ? null : z.zoneId)
                                        }
                                        className="p-1 text-slate-400 hover:text-slate-800 shrink-0"
                                      >
                                        <Pencil className="h-2.5 w-2.5" />
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                                    {z.plannedQuota.toLocaleString()}
                                  </td>
                                  <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-600">
                                    {zProg}%
                                  </td>
                                  <td colSpan={13} className="p-0 align-middle">
                                    <GanttTrackBarSvg
                                      startMonth={zStart}
                                      endMonth={zEnd}
                                      progressPercent={zProg}
                                      color={color}
                                      label={`${z.plannedQuota} (${zProg}%)`}
                                    />
                                  </td>
                                </tr>
                                {isZoneEditing && (
                                  <tr className="bg-emerald-50/30">
                                    <td colSpan={16} className="p-2.5 pl-9">
                                      <div className="flex flex-wrap items-center gap-3 text-xs">
                                        <span className="font-medium text-slate-800">
                                          {lang === 'am' ? z.zoneAm : z.zoneEn}:
                                        </span>
                                        <select
                                          value={zStart}
                                          onChange={(e) =>
                                            handleUpdateZoneTimeline(reg.regionId, z.zoneId, {
                                              startMonth: Number(e.target.value),
                                            })
                                          }
                                          className="border border-slate-300 bg-white px-2 py-1"
                                        >
                                          {ETHIOPIAN_MONTHS.map((m) => (
                                            <option key={m.index} value={m.index}>
                                              {m.index}. {lang === 'am' ? m.am : m.en}
                                            </option>
                                          ))}
                                        </select>
                                        <select
                                          value={zEnd}
                                          onChange={(e) =>
                                            handleUpdateZoneTimeline(reg.regionId, z.zoneId, {
                                              endMonth: Number(e.target.value),
                                            })
                                          }
                                          className="border border-slate-300 bg-white px-2 py-1"
                                        >
                                          {ETHIOPIAN_MONTHS.map((m) => (
                                            <option key={m.index} value={m.index}>
                                              {m.index}. {lang === 'am' ? m.am : m.en}
                                            </option>
                                          ))}
                                        </select>
                                        <input
                                          type="number"
                                          min={0}
                                          max={100}
                                          value={zProg}
                                          onChange={(e) =>
                                            handleUpdateZoneTimeline(reg.regionId, z.zoneId, {
                                              progressPercent: Number(e.target.value),
                                            })
                                          }
                                          className="w-16 border border-slate-300 bg-white px-2 py-1 font-mono"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setEditingRowId(null)}
                                          className="px-2.5 py-1 bg-[#1B4332] text-white"
                                        >
                                          {t(lang, 'ዝጋ', 'Done')}
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </>
              ) : (
                selectedRegion && (
                  <>
                    <tr className="bg-slate-100/80">
                      <td colSpan={16} className="py-1.5 px-3 text-[11px] font-semibold text-slate-800">
                        {t(
                          lang,
                          `የ${selectedRegion.regionAm} ሁሉም ዞኖች (${selectedRegion.zones.length}) የምልመላ ጋንት ቻርት`,
                          `${selectedRegion.regionEn} — All ${selectedRegion.zones.length} Zones Gantt Schedule`
                        )}
                      </td>
                    </tr>
                    {selectedRegion.zones.map((z, idx) => {
                      const zStart = z.startMonth ?? selectedRegion.startMonth ?? 2;
                      const zEnd = z.endMonth ?? selectedRegion.endMonth ?? 8;
                      const zProg = z.progressPercent ?? selectedRegion.progressPercent ?? 0;
                      const color = REGION_CHART_PALETTE[(idx * 2) % REGION_CHART_PALETTE.length];
                      const isZoneEditing = editingRowId === z.zoneId;
                      return (
                        <React.Fragment key={z.zoneId}>
                          <tr className="hover:bg-slate-50">
                            <td className="py-2 px-3 border-r border-slate-200">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-slate-900 truncate">
                                  {lang === 'am' ? z.zoneAm : z.zoneEn}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingRowId(isZoneEditing ? null : z.zoneId)
                                  }
                                  className="p-1 text-slate-400 hover:text-slate-900 shrink-0"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                            <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {z.plannedQuota.toLocaleString()}
                            </td>
                            <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                              {zProg}%
                            </td>
                            <td colSpan={13} className="p-0 align-middle">
                              <GanttTrackBarSvg
                                startMonth={zStart}
                                endMonth={zEnd}
                                progressPercent={zProg}
                                color={color}
                                label={`${z.plannedQuota} · ${getEthiopicMonthLabel(zStart, lang, true)}–${getEthiopicMonthLabel(zEnd, lang, true)}`}
                              />
                            </td>
                          </tr>
                          {isZoneEditing && (
                            <tr className="bg-emerald-50/40">
                              <td colSpan={16} className="p-3">
                                <div className="flex flex-wrap items-center gap-3 text-xs">
                                  <span className="font-semibold text-slate-800">
                                    {lang === 'am' ? z.zoneAm : z.zoneEn}:
                                  </span>
                                  <select
                                    value={zStart}
                                    onChange={(e) =>
                                      handleUpdateZoneTimeline(selectedRegion.regionId, z.zoneId, {
                                        startMonth: Number(e.target.value),
                                      })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={zEnd}
                                    onChange={(e) =>
                                      handleUpdateZoneTimeline(selectedRegion.regionId, z.zoneId, {
                                        endMonth: Number(e.target.value),
                                      })
                                    }
                                    className="border border-slate-300 bg-white px-2 py-1"
                                  >
                                    {ETHIOPIAN_MONTHS.map((m) => (
                                      <option key={m.index} value={m.index}>
                                        {m.index}. {lang === 'am' ? m.am : m.en}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={zProg}
                                    onChange={(e) =>
                                      handleUpdateZoneTimeline(selectedRegion.regionId, z.zoneId, {
                                        progressPercent: Number(e.target.value),
                                      })
                                    }
                                    className="w-16 border border-slate-300 bg-white px-2 py-1 font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setEditingRowId(null)}
                                    className="px-2.5 py-1 bg-[#1B4332] text-white"
                                  >
                                    {t(lang, 'ዝጋ', 'Done')}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </>
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 13-Month Recruitment Intake Velocity & Cumulative S-Curve Graph */}
      <div className="border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <BarChart3 className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  `በ13ቱ የኢትዮጵያ ወራት ወርሃዊ የቅጥር ግብ እና አጠቃላይ ድምር (${plan.fiscalYearEc} ዓ.ም)`,
                  `EC ${plan.fiscalYearEc} Monthly Recruitment Intake Curve & Cumulative Pace`
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'ከክልል እስከ ዞን ባለው የጋንት ጊዜ ሰሌዳ መሰረት በእያንዳንዱ ወር የሚመለመሉ ምልምሎች ብዛትና ጠቅላላ ድምር (%):',
                'Derived directly from every zone’s Gantt schedule across Meskerem–Pagume showing monthly volume and cumulative completion %.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-slate-700">
            <span>Q1: {quarterTotals.Q1.toLocaleString()}</span>
            <span>Q2: {quarterTotals.Q2.toLocaleString()}</span>
            <span>Q3: {quarterTotals.Q3.toLocaleString()}</span>
            <span>Q4: {quarterTotals.Q4.toLocaleString()}</span>
          </div>
        </div>

        <div className="overflow-x-auto pt-4">
          <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5 items-end min-w-[760px]">
            {monthlyVelocity.map((m) => (
            <div key={m.index} className="flex flex-col items-center gap-1 text-center">
              <span className="font-mono text-[10px] font-semibold text-slate-900 tabular-nums">
                {m.value > 0 ? m.value.toLocaleString() : '0'}
              </span>
              <div className="w-full h-28 bg-slate-100 flex items-end justify-center p-0.5">
                <div
                  className="w-full bg-[#1B4332] transition-all duration-200"
                  style={{ height: `${m.value > 0 ? Math.max(4, m.heightPct) : 0}%` }}
                  title={`${lang === 'am' ? m.am : m.en}: ${m.value.toLocaleString()} (${t(lang, 'ድምር', 'Cum.')}: ${m.cumulative.toLocaleString()} / ${m.cumulativePct.toFixed(1)}%)`}
                />
              </div>
              <div className="text-[10px] font-medium text-slate-700 truncate w-full">
                {lang === 'am' ? m.shortAm : m.shortEn}
              </div>
              <div className="font-mono text-[9px] text-slate-400 tabular-nums">
                {m.cumulativePct.toFixed(0)}%
              </div>
            </div>
          ))}
          </div>
        </div>
      </div>
    </div>
  );
}
