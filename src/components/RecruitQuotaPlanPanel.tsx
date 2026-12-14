import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  GitBranch,
  PieChart as PieChartIcon,
  Plus,
  Printer,
  Search,
  Shuffle,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  CandidateRecord,
  Language,
  RecruitQuotaPlan,
  RecruitRegionAllocation,
} from '../types/erp';
import { t } from '../i18n/translations';
import { RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import {
  ALL_TRAINING_CENTER_IDS,
  DEFAULT_REGION_TRAINING_CENTER,
  REGION_CHART_PALETTE,
  applyTrainingAssignmentModeToPlan,
  buildRecruitQuotaPlan,
  cascadeRegionQuotaToZones,
  distributeQuotaAcrossTrainingCenters,
  getZoneTrainingBreakdown,
} from '../data/recruitQuotaSeed';
import { ReportExportToolbar } from './ReportExportToolbar';
import { ReportTableData } from '../utils/reportExport';
import { StatusText } from './UIPrimitives';
import { RecruitGanttChartSection } from './RecruitGanttChartSection';
import { RecruitDashboardPrintModal } from './RecruitDashboardPrintModal';

interface PieSliceInput {
  id: string;
  label: string;
  sublabel?: string;
  value: number;
  color: string;
  extra?: number;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describePieSlicePath(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = Math.min(endAngle, startAngle + 359.999);
  const startOuter = polarToCartesian(cx, cy, outerRadius, safeEnd);
  const endOuter = polarToCartesian(cx, cy, outerRadius, startAngle);
  const largeArc = safeEnd - startAngle <= 180 ? '0' : '1';

  if (innerRadius <= 0) {
    return [
      `M ${cx} ${cy}`,
      `L ${endOuter.x} ${endOuter.y}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${startOuter.x} ${startOuter.y}`,
      'Z',
    ].join(' ');
  }

  const startInner = polarToCartesian(cx, cy, innerRadius, safeEnd);
  const endInner = polarToCartesian(cx, cy, innerRadius, startAngle);
  return [
    `M ${endOuter.x} ${endOuter.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${startOuter.x} ${startOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${endInner.x} ${endInner.y}`,
    'Z',
  ].join(' ');
}

function InteractiveSvgPieChart({
  slices,
  donut,
  activeId,
  hoveredId,
  onHover,
  onSelect,
  centerTitle,
  centerValue,
  emptyLabel,
}: {
  slices: PieSliceInput[];
  donut: boolean;
  activeId?: string;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect?: (id: string) => void;
  centerTitle: string;
  centerValue: string;
  emptyLabel: string;
}) {
  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = positiveSlices.reduce((acc, s) => acc + s.value, 0);

  if (total <= 0) {
    return (
      <div className="h-[240px] flex items-center justify-center border border-dashed border-slate-200 text-xs text-slate-500">
        {emptyLabel}
      </div>
    );
  }

  let runningAngle = 0;
  const segments = positiveSlices.map((s) => {
    const sweep = (s.value / total) * 360;
    const startAngle = runningAngle;
    const endAngle = runningAngle + sweep;
    const midAngle = startAngle + sweep / 2;
    runningAngle = endAngle;
    return { ...s, startAngle, endAngle, midAngle, pct: (s.value / total) * 100 };
  });

  const focused =
    segments.find((s) => s.id === hoveredId) ??
    segments.find((s) => s.id === activeId) ??
    null;

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 260 260"
        className="w-full max-w-[260px] h-auto select-none"
        role="img"
        aria-label={centerTitle}
      >
        {segments.map((seg) => {
          const isHighlighted = seg.id === hoveredId || seg.id === activeId;
          const outerR = isHighlighted ? 114 : 108;
          const innerR = donut ? 58 : 0;
          const d = describePieSlicePath(130, 130, outerR, innerR, seg.startAngle, seg.endAngle);
          const labelPoint = polarToCartesian(130, 130, donut ? 84 : 72, seg.midAngle);

          return (
            <g
              key={seg.id}
              className="cursor-pointer transition-opacity"
              onMouseEnter={() => onHover(seg.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect?.(seg.id)}
            >
              <path
                d={d}
                fill={seg.color}
                stroke="#ffffff"
                strokeWidth={isHighlighted ? 2.5 : 1.5}
                opacity={hoveredId && hoveredId !== seg.id ? 0.72 : 1}
              >
                <title>{`${seg.label}: ${seg.value.toLocaleString()} (${seg.pct.toFixed(1)}%)`}</title>
              </path>
              {seg.pct >= 6.5 && (
                <text
                  x={labelPoint.x}
                  y={labelPoint.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  pointerEvents="none"
                >
                  {seg.pct.toFixed(0)}%
                </text>
              )}
            </g>
          );
        })}

        {donut && (
          <g pointerEvents="none">
            <circle cx="130" cy="130" r="54" fill="#ffffff" />
            <text
              x="130"
              y="121"
              textAnchor="middle"
              fill="#64748b"
              fontSize="10"
              fontWeight="500"
            >
              {focused ? focused.label.slice(0, 18) : centerTitle}
            </text>
            <text
              x="130"
              y="141"
              textAnchor="middle"
              fill="#0f172a"
              fontSize="16"
              fontWeight="700"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {focused ? focused.value.toLocaleString() : centerValue}
            </text>
            {focused && (
              <text
                x="130"
                y="157"
                textAnchor="middle"
                fill="#1B4332"
                fontSize="10"
                fontWeight="600"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {focused.pct.toFixed(1)}%
              </text>
            )}
          </g>
        )}
      </svg>

      {!donut && focused && (
        <div className="mt-1 text-xs font-mono text-slate-700 tabular-nums text-center">
          <span className="font-semibold text-slate-900">{focused.label}</span> ·{' '}
          {focused.value.toLocaleString()} ({focused.pct.toFixed(1)}%)
        </div>
      )}
    </div>
  );
}

export function RecruitQuotaPlanPanel({
  plans,
  candidates,
  lang,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onExported,
}: {
  plans: RecruitQuotaPlan[];
  candidates: CandidateRecord[];
  lang: Language;
  onCreatePlan: (plan: Omit<RecruitQuotaPlan, 'id' | 'createdAt'>) => void;
  onUpdatePlan: (id: string, patch: Partial<RecruitQuotaPlan>) => void;
  onDeletePlan: (id: string) => void;
  onExported: (msg: string) => void;
}) {
  const defaultPlan =
    plans.find((p) => p.fiscalYearEc === 2020) ?? plans[0] ?? null;

  const [selectedPlanId, setSelectedPlanId] = useState<string>(defaultPlan?.id ?? '');
  const activePlan =
    plans.find((p) => p.id === selectedPlanId) ??
    plans.find((p) => p.fiscalYearEc === 2020) ??
    plans[0] ??
    null;

  const [selectedRegionId, setSelectedRegionId] = useState<string>(
    activePlan?.regions[0]?.regionId ?? 'reg-oromia'
  );
  const [chartType, setChartType] = useState<'pie' | 'donut'>('donut');
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [reportScope, setReportScope] = useState<'ALL' | 'SELECTED_REGION'>('ALL');
  const [searchText, setSearchText] = useState('');
  const [expandedRegions, setExpandedRegions] = useState<Record<string, boolean>>({});
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showFullPrintModal, setShowFullPrintModal] = useState(false);

  // New EC Year Plan Builder state
  const [newEcYear, setNewEcYear] = useState(2020);
  const [newRound, setNewRound] = useState('41');
  const [newTotalTarget, setNewTotalTarget] = useState(12000);
  const [newFemalePct, setNewFemalePct] = useState(20);
  const [newDistMode, setNewDistMode] = useState<'weighted' | 'equal'>('weighted');
  const [newTrainingMode, setNewTrainingMode] = useState<'mixed' | 'regional'>('mixed');
  const [cascadeMode, setCascadeMode] = useState<'weighted' | 'equal'>('weighted');
  const [femaleCascadePct, setFemaleCascadePct] = useState<number>(20);

  const selectedRegion: RecruitRegionAllocation | null = useMemo(() => {
    if (!activePlan) return null;
    return (
      activePlan.regions.find((r) => r.regionId === selectedRegionId) ??
      activePlan.regions[0] ??
      null
    );
  }, [activePlan, selectedRegionId]);

  // Match registered/enlisted candidates by regionAm & zoneAm
  const candidateCounts = useMemo(() => {
    const byRegion = new Map<string, number>();
    const byZone = new Map<string, number>();
    for (const c of candidates) {
      const rKey = (c.regionAm || '').trim();
      if (rKey) {
        byRegion.set(rKey, (byRegion.get(rKey) ?? 0) + 1);
      }
      const zKey = `${rKey}::${(c.zoneAm || '').trim()}`;
      if (c.zoneAm) {
        byZone.set(zKey, (byZone.get(zKey) ?? 0) + 1);
      }
    }
    return { byRegion, byZone };
  }, [candidates]);

  const activeTrainingMode: 'mixed' | 'regional' = activePlan?.trainingAssignmentMode ?? 'mixed';

  const planMetrics = useMemo(() => {
    if (!activePlan) {
      return {
        totalZones: 0,
        sumRegionQuota: 0,
        sumZoneQuota: 0,
        totalFemaleTarget: 0,
        femalePct: 0,
        maxRegionQuota: 1,
        tcBreakdown: [] as Array<{
          id: string;
          label: string;
          count: number;
          color: string;
          regionsRepresented: number;
          maxRegionSharePct: number;
          regionSegments: Array<{
            regionId: string;
            shortCode: string;
            regionLabel: string;
            count: number;
            color: string;
          }>;
        }>,
        regionTcTotals: new Map<string, Record<string, number>>(),
      };
    }
    let totalZones = 0;
    let sumRegionQuota = 0;
    let sumZoneQuota = 0;
    let totalFemaleTarget = 0;
    let maxRegionQuota = 1;
    const tcCounts = new Map<string, number>();
    const tcRegionMaps = new Map<string, Map<string, number>>();
    const regionTcTotals = new Map<string, Record<string, number>>();

    for (const tcId of ALL_TRAINING_CENTER_IDS) {
      tcCounts.set(tcId, 0);
      tcRegionMaps.set(tcId, new Map());
    }

    for (const reg of activePlan.regions) {
      sumRegionQuota += reg.plannedQuota;
      if (reg.plannedQuota > maxRegionQuota) maxRegionQuota = reg.plannedQuota;
      totalFemaleTarget += reg.femaleTarget;
      totalZones += reg.zones.length;

      const regTcSum: Record<string, number> = {};
      for (const tcId of ALL_TRAINING_CENTER_IDS) regTcSum[tcId] = 0;

      for (const z of reg.zones) {
        sumZoneQuota += z.plannedQuota;
        const zBreakdown = getZoneTrainingBreakdown(z);
        for (const tcId of ALL_TRAINING_CENTER_IDS) {
          const val = zBreakdown[tcId] ?? 0;
          regTcSum[tcId] = (regTcSum[tcId] ?? 0) + val;
          tcCounts.set(tcId, (tcCounts.get(tcId) ?? 0) + val);
          const regMap = tcRegionMaps.get(tcId);
          if (regMap) {
            regMap.set(reg.regionId, (regMap.get(reg.regionId) ?? 0) + val);
          }
        }
      }
      regionTcTotals.set(reg.regionId, regTcSum);
    }

    const tcColors = ['#1B4332', '#1E3A5F', '#B45309', '#0F766E'];
    const tcBreakdown = RECRUIT_TRAINING_CENTERS.map((tc, idx) => {
      const total = tcCounts.get(tc.id) ?? 0;
      const regMap = tcRegionMaps.get(tc.id) ?? new Map<string, number>();
      let regionsRepresented = 0;
      let maxRegCount = 0;
      const regionSegments: Array<{
        regionId: string;
        shortCode: string;
        regionLabel: string;
        count: number;
        color: string;
      }> = [];

      activePlan.regions.forEach((reg, rIdx) => {
        const count = regMap.get(reg.regionId) ?? 0;
        if (count > 0) {
          regionsRepresented += 1;
          if (count > maxRegCount) maxRegCount = count;
          regionSegments.push({
            regionId: reg.regionId,
            shortCode: reg.shortCode,
            regionLabel: lang === 'am' ? reg.regionAm : reg.regionEn,
            count,
            color: REGION_CHART_PALETTE[rIdx % REGION_CHART_PALETTE.length],
          });
        }
      });

      return {
        id: tc.id,
        label: lang === 'am' ? tc.am : tc.en,
        count: total,
        color: tcColors[idx % tcColors.length],
        regionsRepresented,
        maxRegionSharePct: total > 0 ? (maxRegCount / total) * 100 : 0,
        regionSegments,
      };
    });

    const baseDenom = Math.max(1, sumRegionQuota || activePlan.totalTarget);
    return {
      totalZones,
      sumRegionQuota,
      sumZoneQuota,
      totalFemaleTarget,
      femalePct: (totalFemaleTarget / baseDenom) * 100,
      maxRegionQuota,
      tcBreakdown,
      regionTcTotals,
    };
  }, [activePlan, lang]);

  const getTrainingCenterName = (tcId: string) => {
    const tc = RECRUIT_TRAINING_CENTERS.find((item) => item.id === tcId);
    return tc ? (lang === 'am' ? tc.am : tc.en) : tcId;
  };

  const formatZoneTrainingSummary = (breakdown: Record<string, number>) => {
    const activeParts = RECRUIT_TRAINING_CENTERS.map((tc) => ({
      name: lang === 'am' ? tc.am : tc.code,
      val: breakdown[tc.id] ?? 0,
    })).filter((item) => item.val > 0);
    if (activeParts.length === 0) return '—';
    return activeParts.map((item) => `${item.name}: ${item.val}`).join(' · ');
  };

  const handleCreateNewPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildRecruitQuotaPlan({
      id: `plan-${Date.now()}`,
      fiscalYearEc: Number(newEcYear) || 2020,
      intakeRound: newRound.trim() || '40',
      totalTarget: Math.max(1, Number(newTotalTarget) || 1000),
      femalePercent: Math.max(0, Math.min(100, Number(newFemalePct) || 0)),
      distributionMode: newDistMode,
      trainingAssignmentMode: newTrainingMode,
      status: 'Draft',
    });
    const { id: _ignoredId, createdAt: _ignoredCreated, ...payload } = built;
    onCreatePlan(payload);
    setShowCreateForm(false);
  };

  const handleSwitchTrainingMode = (nextMode: 'mixed' | 'regional') => {
    if (!activePlan) return;
    const updated = applyTrainingAssignmentModeToPlan(activePlan, nextMode);
    onUpdatePlan(activePlan.id, {
      trainingAssignmentMode: updated.trainingAssignmentMode,
      regions: updated.regions,
    });
  };

  const handleRegionQuotaChange = (regionId: string, nextQuota: number, autoCascadeZones = true) => {
    if (!activePlan) return;
    const safeQuota = Math.max(0, Math.round(nextQuota || 0));
    const nextRegions = activePlan.regions.map((r, rIdx) => {
      if (r.regionId !== regionId) return r;
      if (!autoCascadeZones) {
        return { ...r, plannedQuota: safeQuota };
      }
      return cascadeRegionQuotaToZones(
        r,
        safeQuota,
        femaleCascadePct,
        cascadeMode,
        activeTrainingMode,
        rIdx
      );
    });
    const nextTotal = nextRegions.reduce((acc, r) => acc + r.plannedQuota, 0);
    onUpdatePlan(activePlan.id, { regions: nextRegions, totalTarget: nextTotal });
  };

  const handleCascadeAllRegionsToZones = (mode: 'weighted' | 'equal') => {
    if (!activePlan) return;
    const nextRegions = activePlan.regions.map((r, rIdx) =>
      cascadeRegionQuotaToZones(
        r,
        r.plannedQuota,
        femaleCascadePct,
        mode,
        activeTrainingMode,
        rIdx
      )
    );
    onUpdatePlan(activePlan.id, { regions: nextRegions });
  };

  const handleRebalanceAllRegionsFromTarget = (targetTotal: number, mode: 'weighted' | 'equal') => {
    if (!activePlan) return;
    const rebuilt = buildRecruitQuotaPlan({
      id: activePlan.id,
      fiscalYearEc: activePlan.fiscalYearEc,
      intakeRound: activePlan.intakeRound,
      totalTarget: Math.max(100, Math.round(targetTotal || 0)),
      femalePercent: femaleCascadePct,
      distributionMode: mode,
      trainingAssignmentMode: activeTrainingMode,
      status: activePlan.status,
      titleAm: activePlan.titleAm,
      titleEn: activePlan.titleEn,
    });
    onUpdatePlan(activePlan.id, {
      totalTarget: rebuilt.totalTarget,
      regions: rebuilt.regions,
      phases: rebuilt.phases,
    });
  };

  const handleZoneFieldUpdate = (
    regionId: string,
    zoneId: string,
    patch: Partial<{
      plannedQuota: number;
      femaleTarget: number;
      trainingCenterId: string;
      trainingCenterBreakdown: Record<string, number>;
    }>
  ) => {
    if (!activePlan) return;
    const nextRegions = activePlan.regions.map((r, rIdx) => {
      if (r.regionId !== regionId) return r;
      const updatedZones = r.zones.map((z, zIdx) => {
        if (z.zoneId !== zoneId) return z;

        if (patch.trainingCenterBreakdown) {
          const cleanBreakdown: Record<string, number> = {};
          let sum = 0;
          let maxId = z.trainingCenterId;
          let maxVal = -1;
          for (const tcId of ALL_TRAINING_CENTER_IDS) {
            const val = Math.max(0, Math.round(patch.trainingCenterBreakdown[tcId] ?? 0));
            cleanBreakdown[tcId] = val;
            sum += val;
            if (val > maxVal) {
              maxVal = val;
              maxId = tcId;
            }
          }
          const femaleTarget = Math.min(sum, z.femaleTarget);
          return {
            ...z,
            plannedQuota: sum,
            femaleTarget,
            trainingCenterId: maxId,
            trainingCenterBreakdown: cleanBreakdown,
          };
        }

        if (patch.plannedQuota !== undefined) {
          const nextQ = Math.max(0, Math.round(patch.plannedQuota || 0));
          const { breakdown, primaryId } = distributeQuotaAcrossTrainingCenters(
            nextQ,
            rIdx * 3 + zIdx,
            activeTrainingMode,
            patch.trainingCenterId ?? z.trainingCenterId ?? DEFAULT_REGION_TRAINING_CENTER[r.regionId]
          );
          return {
            ...z,
            plannedQuota: nextQ,
            trainingCenterId: primaryId,
            trainingCenterBreakdown: breakdown,
          };
        }

        if (patch.trainingCenterId !== undefined) {
          const { breakdown } = distributeQuotaAcrossTrainingCenters(
            z.plannedQuota,
            rIdx * 3 + zIdx,
            'regional',
            patch.trainingCenterId
          );
          return {
            ...z,
            trainingCenterId: patch.trainingCenterId,
            trainingCenterBreakdown: breakdown,
          };
        }

        return {
          ...z,
          femaleTarget:
            patch.femaleTarget !== undefined
              ? Math.max(0, Math.round(patch.femaleTarget || 0))
              : z.femaleTarget,
        };
      });

      return {
        ...r,
        plannedQuota: updatedZones.reduce((acc, z) => acc + z.plannedQuota, 0),
        femaleTarget: updatedZones.reduce((acc, z) => acc + z.femaleTarget, 0),
        zones: updatedZones,
      };
    });
    const nextTotal = nextRegions.reduce((acc, r) => acc + r.plannedQuota, 0);
    onUpdatePlan(activePlan.id, { regions: nextRegions, totalTarget: nextTotal });
  };

  const filteredReportRegions = useMemo(() => {
    if (!activePlan) return [];
    const base =
      reportScope === 'SELECTED_REGION' && selectedRegion
        ? activePlan.regions.filter((r) => r.regionId === selectedRegion.regionId)
        : activePlan.regions;
    const q = searchText.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.regionAm.toLowerCase().includes(q) ||
        r.regionEn.toLowerCase().includes(q) ||
        r.shortCode.toLowerCase().includes(q) ||
        r.zones.some(
          (z) =>
            z.zoneAm.toLowerCase().includes(q) ||
            z.zoneEn.toLowerCase().includes(q) ||
            getTrainingCenterName(z.trainingCenterId).toLowerCase().includes(q)
        )
    );
  }, [activePlan, reportScope, selectedRegion, searchText, lang]);

  const exportReportData: ReportTableData = useMemo(() => {
    if (!activePlan) {
      return {
        filePrefix: 'ENDF-Recruit-Quota-Plan',
        titleAm: 'የምልምል ቅጥር ዕቅድ ሪፖርት',
        titleEn: 'Recruit Intake Quota Plan Report',
        headers: [],
        rows: [],
      };
    }

    const rows: Array<Array<string | number>> = [];
    const denom = Math.max(1, planMetrics.sumRegionQuota);

    for (const reg of filteredReportRegions) {
      const regPct = ((reg.plannedQuota / denom) * 100).toFixed(1);
      const regActual = candidateCounts.byRegion.get(reg.regionAm) ?? 0;
      const regTc = planMetrics.regionTcTotals.get(reg.regionId) ?? {};
      rows.push([
        `${reg.shortCode} (${t(lang, 'ክልል', 'Region')})`,
        lang === 'am' ? reg.regionAm : reg.regionEn,
        t(lang, 'ሁሉም ዞኖች', `All (${reg.zones.length} Zones)`),
        reg.plannedQuota,
        Math.max(0, reg.plannedQuota - reg.femaleTarget),
        reg.femaleTarget,
        `${regPct}%`,
        regActual,
        regTc['trn-hurso'] ?? 0,
        regTc['trn-tolay'] ?? 0,
        regTc['trn-bir-sheleko'] ?? 0,
        regTc['trn-blate'] ?? 0,
      ]);

      for (const z of reg.zones) {
        const zPctReg = reg.plannedQuota > 0 ? ((z.plannedQuota / reg.plannedQuota) * 100).toFixed(1) : '0.0';
        const zActual = candidateCounts.byZone.get(`${reg.regionAm}::${z.zoneAm}`) ?? 0;
        const zTc = getZoneTrainingBreakdown(z);
        rows.push([
          `  ↳ ${reg.shortCode}`,
          lang === 'am' ? reg.regionAm : reg.regionEn,
          lang === 'am' ? z.zoneAm : z.zoneEn,
          z.plannedQuota,
          Math.max(0, z.plannedQuota - z.femaleTarget),
          z.femaleTarget,
          `${zPctReg}% (${t(lang, 'ከክልሉ', 'of Reg.')})`,
          zActual,
          zTc['trn-hurso'] ?? 0,
          zTc['trn-tolay'] ?? 0,
          zTc['trn-bir-sheleko'] ?? 0,
          zTc['trn-blate'] ?? 0,
        ]);
      }
    }

    return {
      filePrefix: `ENDF-Recruit-Quota-${activePlan.fiscalYearEc}EC`,
      titleAm: `የ${activePlan.fiscalYearEc} ዓ.ም የምልምል ቅጥር ዕቅድ ዝርዝር ሪፖርት — በክልል፣ በዞን እና ስብጥር ማሰልጠኛ`,
      titleEn: `EC ${activePlan.fiscalYearEc} National Recruitment Quota Plan Report — Region, Zone & Mixed Training Centers`,
      subtitleAm: `${activePlan.titleAm} · ጠቅላላ ዕቅድ: ${planMetrics.sumRegionQuota.toLocaleString()} · 14 ክልሎች / ${planMetrics.totalZones} ዞኖች · ${activeTrainingMode === 'mixed' ? 'ብሔራዊ ስብጥር ምደባ (Mixed)' : 'በክልል ማሰልጠኛ'}`,
      subtitleEn: `${activePlan.titleEn} · Total Planned: ${planMetrics.sumRegionQuota.toLocaleString()} · 14 Regions / ${planMetrics.totalZones} Zones · ${activeTrainingMode === 'mixed' ? 'Mixed National Diversity' : 'Regional Proximity'}`,
      headers: [
        t(lang, 'ኮድ / ደረጃ', 'Code / Level'),
        t(lang, 'ክልል / ከተማ አስተዳደር', 'Region / City'),
        t(lang, 'ዞን / ክፍለ ከተማ', 'Zone / Sub-City'),
        t(lang, 'የታቀደ ብዛት', 'Planned Quota'),
        t(lang, 'ወንድ ኢላማ', 'Male Target'),
        t(lang, 'ሴት ኢላማ', 'Female Target'),
        t(lang, 'ድርሻ (%)', 'Share (%)'),
        t(lang, 'የተመዘገበ', 'Registered'),
        t(lang, 'ሁርሶ', 'Hurso'),
        t(lang, 'ጦላይ', 'Tolay'),
        t(lang, 'ብር ሸለቆ', 'Bir Sheleko'),
        t(lang, 'ብላቴ', 'Blate'),
      ],
      rows,
    };
  }, [activePlan, activeTrainingMode, filteredReportRegions, planMetrics, candidateCounts, lang]);

  const regionalPieSlices: PieSliceInput[] = useMemo(() => {
    if (!activePlan) return [];
    return activePlan.regions.map((r, idx) => ({
      id: r.regionId,
      label: lang === 'am' ? r.regionAm : r.regionEn,
      sublabel: r.shortCode,
      value: r.plannedQuota,
      color: REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length],
    }));
  }, [activePlan, lang]);

  const zonalPieSlices: PieSliceInput[] = useMemo(() => {
    if (!selectedRegion) return [];
    return selectedRegion.zones.map((z, idx) => ({
      id: z.zoneId,
      label: lang === 'am' ? z.zoneAm : z.zoneEn,
      value: z.plannedQuota,
      color: REGION_CHART_PALETTE[(idx * 2) % REGION_CHART_PALETTE.length],
    }));
  }, [selectedRegion, lang]);

  if (!activePlan) {
    return (
      <div className="border border-slate-200 bg-white p-8 text-center space-y-3">
        <div className="text-sm font-medium text-slate-800">
          {t(lang, 'ምንም የምልምል ዕቅድ አልተገኘም።', 'No recruitment quota plans found.')}
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="px-4 py-2 bg-[#1B4332] text-white text-xs font-medium"
        >
          {t(lang, 'አዲስ 2020 ዓ.ም ዕቅድ ፍጠር', 'Create EC 2020 Plan')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Plan Selector Bar & Actions */}
      <div className="border border-slate-200 bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700">
            {t(lang, 'የዕቅድ ዓመት (ዓ.ም):', 'EC Plan Year:')}
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100">
            {plans.map((pl) => {
              const isSelected = pl.id === activePlan.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedPlanId(pl.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[#1B4332] text-white'
                      : 'text-slate-700 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span className="font-mono">{pl.fiscalYearEc} ዓ.ም</span> · {t(lang, `ዙር ${pl.intakeRound}`, `R${pl.intakeRound}`)} ({pl.totalTarget.toLocaleString()})
                </button>
              );
            })}
          </div>
          <select
            value={activePlan.status}
            onChange={(e) =>
              onUpdatePlan(activePlan.id, {
                status: e.target.value as RecruitQuotaPlan['status'],
              })
            }
            className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="Draft">{t(lang, 'ረቂቅ (Draft)', 'Draft')}</option>
            <option value="Approved">{t(lang, 'የጸደቀ (Approved)', 'Approved')}</option>
            <option value="Executing">{t(lang, 'በትግበራ ላይ (Executing)', 'Executing')}</option>
            <option value="Completed">{t(lang, 'የተጠናቀቀ (Completed)', 'Completed')}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowFullPrintModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t(lang, 'ሙሉ ዳሽቦርድ ፕሪንት (PDF / ጋንት)', 'Print Full Dashboard (PDF)')}</span>
          </button>
          <ReportExportToolbar report={exportReportData} lang={lang} onExported={onExported} />
          <button
            type="button"
            onClick={() => handleCascadeAllRegionsToZones(cascadeMode)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <GitBranch className="h-3.5 w-3.5 text-[#1B4332]" />
            <span>{t(lang, 'ሁሉንም ክልሎች ወደ ዞን በትን', 'Distribute All Regions → Zones')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t(lang, 'አዲስ የዓመት ዕቅድ', 'New EC Plan')}</span>
          </button>
          {plans.length > 1 && (
            <button
              type="button"
              onClick={() => onDeletePlan(activePlan.id)}
              className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"
              title={t(lang, 'ዕቅዱን ሰርዝ', 'Delete Plan')}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* New EC Year Plan Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateNewPlan}
          className="border border-slate-300 bg-white p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <span className="text-sm font-semibold text-slate-900">
              {t(lang, 'አዲስ በኢትዮጵያ ዓመት የምልምል ቅጥር ዕቅድ መፍጠሪያ (14 ክልሎች → ዞኖች)', 'Create New Ethiopian Calendar Recruitment Quota Plan (All 14 Regions → Zones)')}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የኢትዮጵያ ዓመት (ዓ.ም)', 'Ethiopian Year (EC)')}
              </label>
              <input
                type="number"
                min={2015}
                max={2050}
                value={newEcYear}
                onChange={(e) => setNewEcYear(Number(e.target.value))}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የምልመላ ዙር', 'Intake Round')}
              </label>
              <input
                value={newRound}
                onChange={(e) => setNewRound(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'ጠቅላላ ብሔራዊ ዕቅድ (ብዛት)', 'National Target Total')}
              </label>
              <input
                type="number"
                min={1}
                value={newTotalTarget}
                onChange={(e) => setNewTotalTarget(Number(e.target.value))}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የሴቶች ድርሻ (%)', 'Female Target (%)')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={newFemalePct}
                onChange={(e) => setNewFemalePct(Number(e.target.value))}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የስርጭት ዘዴ', 'Distribution Formula')}
              </label>
              <select
                value={newDistMode}
                onChange={(e) => setNewDistMode(e.target.value as 'weighted' | 'equal')}
                className="w-full border border-slate-300 bg-white px-3 py-2"
              >
                <option value="weighted">{t(lang, 'በክልል ህዝብ/ዞን ሚዛን', 'Regional Weight + Zone Scale')}</option>
                <option value="equal">{t(lang, 'እኩል ስርጭት', 'Equal Allocation')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የማሰልጠኛ ምደባ ስልት', 'Training Center Mixing')}
              </label>
              <select
                value={newTrainingMode}
                onChange={(e) => setNewTrainingMode(e.target.value as 'mixed' | 'regional')}
                className="w-full border border-slate-300 bg-white px-3 py-2"
              >
                <option value="mixed">{t(lang, 'ብሔራዊ ስብጥር (4ቱም ማሰልጠኛዎች)', 'Mixed (All 4 Centers)')}</option>
                <option value="regional">{t(lang, 'በአቅራቢያ ክልል ማሰልጠኛ', 'Regional Proximity')}</option>
              </select>
            </div>
            <div className="lg:col-span-6 flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-2 border border-slate-300 bg-white text-slate-700"
              >
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#1B4332] text-white font-medium whitespace-nowrap"
              >
                {t(lang, 'ዕቅድ ፍጠርና በትን', 'Create & Distribute')}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, `የ${activePlan.fiscalYearEc} ዓ.ም ጠቅላላ የምልምል ዕቅድ`, `EC ${activePlan.fiscalYearEc} National Recruit Target`)}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1B4332]">
            {planMetrics.sumRegionQuota.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {activePlan.regions.length} {t(lang, 'ክልሎች', 'Regions')} · {planMetrics.totalZones}{' '}
            {t(lang, 'ዞኖች', 'Zones')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'በዞኖች የተበተነ ጠቅላላ ድምር', 'Cascaded Zonal Sum')}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {planMetrics.sumZoneQuota.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px]">
            <StatusText
              tone={planMetrics.sumZoneQuota === planMetrics.sumRegionQuota ? 'success' : 'warning'}
              label={
                planMetrics.sumZoneQuota === planMetrics.sumRegionQuota
                  ? t(lang, 'ከክልል ድምር ጋር 100% ተጣጥሟል', '100% Reconciled with Regions')
                  : t(
                      lang,
                      `ልዩነት: ${(planMetrics.sumZoneQuota - planMetrics.sumRegionQuota).toLocaleString()}`,
                      `Variance: ${(planMetrics.sumZoneQuota - planMetrics.sumRegionQuota).toLocaleString()}`
                    )
              }
            />
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'የሴቶች እና የወንዶች ስብጥር', 'Gender Target Mix')}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {planMetrics.totalFemaleTarget.toLocaleString()}{' '}
            <span className="text-sm font-normal text-slate-500">
              ({planMetrics.femalePct.toFixed(1)}%)
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {t(lang, 'ወንድ', 'Male')}:{' '}
            {Math.max(0, planMetrics.sumRegionQuota - planMetrics.totalFemaleTarget).toLocaleString()} ·{' '}
            {t(lang, 'ሴት', 'Female')}: {planMetrics.totalFemaleTarget.toLocaleString()}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'የተመዘገቡ ምልምሎች / ማሰልጠኛዎች', 'Registered Candidates & Centers')}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {candidates.length.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate">
            {planMetrics.tcBreakdown.map((tc) => `${tc.label}: ${tc.count.toLocaleString()}`).join(' · ')}
          </div>
        </div>
      </div>

      {/* National Rebalance & Training Center Mixing Control Strip */}
      <div className="border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#1B4332]" />
            <span>{t(lang, 'ብሔራዊ ኮታ እና የማሰልጠኛ ስብጥር መቆጣጠሪያ:', 'Quota & Training Diversity Controls:')}</span>
          </div>
          <div className="inline-flex border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => handleSwitchTrainingMode('mixed')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 font-medium whitespace-nowrap ${
                activeTrainingMode === 'mixed'
                  ? 'bg-[#1B4332] text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Shuffle className="h-3 w-3" />
              <span>{t(lang, 'ስብጥር ምደባ (Mixed · 14 ክልሎች)', 'Mixed Diversity (All 14 Regions)')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTrainingMode('regional')}
              className={`px-2.5 py-1 font-medium whitespace-nowrap ${
                activeTrainingMode === 'regional'
                  ? 'bg-[#1B4332] text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t(lang, 'በአቅራቢያ ክልል', 'Regional Proximity')}
            </button>
          </div>
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-600">{t(lang, 'ስርጭት:', 'Cascade:')}</span>
            <select
              value={cascadeMode}
              onChange={(e) => setCascadeMode(e.target.value as 'weighted' | 'equal')}
              className="border border-slate-300 bg-white px-2 py-1"
            >
              <option value="weighted">{t(lang, 'በወረዳ / ክልል ሚዛን (Weighted)', 'Weighted by Woredas')}</option>
              <option value="equal">{t(lang, 'እኩል ክፍፍል (Equal)', 'Equal Split')}</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span className="text-slate-600">{t(lang, 'ሴት (%):', 'Female %:')}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={femaleCascadePct}
              onChange={(e) => setFemaleCascadePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              className="w-16 border border-slate-300 bg-white px-2 py-1 font-mono"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[5000, 10000, 12000, 15000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleRebalanceAllRegionsFromTarget(preset, cascadeMode)}
              className={`px-2.5 py-1 border font-mono tabular-nums ${
                planMetrics.sumRegionQuota === preset
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {preset.toLocaleString()}
            </button>
          ))}
        </div>
      </div>

      {/* Charts Row 1: Regional Pie/Donut Chart (Left) + Regional Bar Graph (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Regional Pie / Donut Chart */}
        <div className="lg:col-span-5 border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <PieChartIcon className="h-4 w-4 text-[#1B4332]" />
                <span>{t(lang, 'በክልል ደረጃ ድርሻ — ፓይ ቻርት', 'Regional Quota Share (Pie Chart)')}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {t(lang, 'ክልል ላይ ሲጫኑ የዞን ስርጭቱን ከታች ያሳያል', 'Click any slice to inspect its zonal breakdown')}
              </div>
            </div>
            <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setChartType('donut')}
                className={`px-2 py-1 font-medium ${
                  chartType === 'donut' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                {t(lang, 'ዶናት', 'Donut')}
              </button>
              <button
                type="button"
                onClick={() => setChartType('pie')}
                className={`px-2 py-1 font-medium ${
                  chartType === 'pie' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                {t(lang, 'ፓይ', 'Pie')}
              </button>
            </div>
          </div>

          <InteractiveSvgPieChart
            slices={regionalPieSlices}
            donut={chartType === 'donut'}
            activeId={selectedRegion?.regionId}
            hoveredId={hoveredRegionId}
            onHover={setHoveredRegionId}
            onSelect={(id) => {
              setSelectedRegionId(id);
              setExpandedRegions((prev) => ({ ...prev, [id]: true }));
            }}
            centerTitle={t(lang, `${activePlan.fiscalYearEc} ዓ.ም ድምር`, `EC ${activePlan.fiscalYearEc}`)}
            centerValue={planMetrics.sumRegionQuota.toLocaleString()}
            emptyLabel={t(lang, 'ምንም ክልላዊ ኮታ የለም', 'No regional quotas')}
          />

          {/* 14 Regions Legend */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-200 pt-3 max-h-[220px] overflow-y-auto">
            {activePlan.regions.map((reg, idx) => {
              const color = REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length];
              const pct =
                planMetrics.sumRegionQuota > 0
                  ? ((reg.plannedQuota / planMetrics.sumRegionQuota) * 100).toFixed(1)
                  : '0.0';
              const isSelected = selectedRegion?.regionId === reg.regionId;
              return (
                <button
                  key={reg.regionId}
                  type="button"
                  onMouseEnter={() => setHoveredRegionId(reg.regionId)}
                  onMouseLeave={() => setHoveredRegionId(null)}
                  onClick={() => setSelectedRegionId(reg.regionId)}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px] border transition-colors ${
                    isSelected
                      ? 'border-[#1B4332] bg-[#1B4332]/5 font-semibold text-slate-900'
                      : 'border-transparent hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{lang === 'am' ? reg.regionAm : reg.regionEn}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 shrink-0">
                    {reg.plannedQuota.toLocaleString()} ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Regional Bar Graph + Training Center Breakdown */}
        <div className="lg:col-span-7 border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <BarChart3 className="h-4 w-4 text-[#1B4332]" />
                <span>
                  {t(lang, `በ${activePlan.fiscalYearEc} ዓ.ም በክልል ደረጃ የምልምል ዕቅድ ግራፍ`, `EC ${activePlan.fiscalYearEc} Regional Recruitment Quota Bar Graph`)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-[#1B4332]" />
                  {t(lang, 'ጠቅላላ የታቀደ (Planned)', 'Planned Quota')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-amber-600" />
                  {t(lang, 'የሴቶች ኢላማ (Female)', 'Female Target')}
                </span>
              </div>
            </div>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              {t(lang, '14 ክልሎች / ከተሞች', '14 Regions')}
            </span>
          </div>

          {/* Horizontal Quantitative Bar Graph across all 14 Regions */}
          <div className="space-y-2">
            {activePlan.regions.map((reg, idx) => {
              const color = REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length];
              const pctOfMax = (reg.plannedQuota / planMetrics.maxRegionQuota) * 100;
              const femalePctOfMax = (reg.femaleTarget / planMetrics.maxRegionQuota) * 100;
              const sharePct =
                planMetrics.sumRegionQuota > 0
                  ? ((reg.plannedQuota / planMetrics.sumRegionQuota) * 100).toFixed(1)
                  : '0.0';
              const isSelected = selectedRegion?.regionId === reg.regionId;
              return (
                <div
                  key={reg.regionId}
                  onMouseEnter={() => setHoveredRegionId(reg.regionId)}
                  onMouseLeave={() => setHoveredRegionId(null)}
                  onClick={() => setSelectedRegionId(reg.regionId)}
                  className={`grid grid-cols-12 items-center gap-2 px-2 py-1 cursor-pointer transition-colors text-xs ${
                    isSelected ? 'bg-[#1B4332]/5' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="col-span-5 sm:col-span-4 truncate font-medium text-slate-800">
                    <span className="font-mono text-[10px] text-slate-400 mr-1.5">{reg.shortCode}</span>
                    <span>{lang === 'am' ? reg.regionAm : reg.regionEn}</span>
                  </div>
                  <div className="col-span-4 sm:col-span-5 h-5 bg-slate-100 relative overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${Math.max(1, pctOfMax)}%`, backgroundColor: color }}
                    />
                    <div
                      className="absolute left-0 bottom-0 h-1.5 bg-amber-500 transition-all duration-200"
                      style={{ width: `${Math.max(0, femalePctOfMax)}%` }}
                      title={`${t(lang, 'ሴት', 'Female')}: ${reg.femaleTarget}`}
                    />
                  </div>
                  <div className="col-span-3 text-right font-mono tabular-nums text-[11px] text-slate-900 whitespace-nowrap">
                    <span className="font-semibold">{reg.plannedQuota.toLocaleString()}</span>{' '}
                    <span className="text-slate-500">({sharePct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Training Center Stacked Bar Summary */}
          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                {t(lang, 'በማሰልጠኛ ማዕከል የተመደበ ስርጭት (Allocation by Training Center)', 'Allocation by Training Center')}
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {planMetrics.sumZoneQuota.toLocaleString()}
              </span>
            </div>
            <div className="h-3 w-full bg-slate-100 flex overflow-hidden">
              {planMetrics.tcBreakdown.map((tc) => {
                const w = planMetrics.sumZoneQuota > 0 ? (tc.count / planMetrics.sumZoneQuota) * 100 : 0;
                return (
                  <div
                    key={tc.id}
                    style={{ width: `${w}%`, backgroundColor: tc.color }}
                    title={`${tc.label}: ${tc.count.toLocaleString()} (${w.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              {planMetrics.tcBreakdown.map((tc) => {
                const w = planMetrics.sumZoneQuota > 0 ? (tc.count / planMetrics.sumZoneQuota) * 100 : 0;
                return (
                  <div key={tc.id} className="flex items-center gap-1.5 font-mono tabular-nums text-slate-700">
                    <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: tc.color }} />
                    <span className="truncate font-sans">{tc.label}:</span>
                    <span className="font-semibold text-slate-900">{tc.count.toLocaleString()}</span>
                    <span className="text-slate-400">({w.toFixed(0)}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Training Center Regional Diversity Blend (Mixed Assignment Verification) */}
      <div className="border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Shuffle className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  'የማሰልጠኛ ማዕከላት የክልሎች ስብጥር ትንተና (Mixed Regional Composition per Center)',
                  'Training Center Regional Diversity Blend (Composition Across All 14 Regions)'
                )}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'እያንዳንዱ ማሰልጠኛ (ሁርሶ፣ ጦላይ፣ ብር ሸለቆ፣ ብላቴ) ከሁሉም 14 ክልሎች የተውጣጡ ምልምሎችን በብሔራዊ ስብጥር መቀበሉን ያሳያል።',
                'Shows how each training center blends recruits proportionally from every region rather than concentrating a single region in one camp.'
              )}
            </p>
          </div>
          <div className="shrink-0">
            <StatusText
              tone={
                planMetrics.tcBreakdown.every((tc) => tc.regionsRepresented >= 14)
                  ? 'success'
                  : 'warning'
              }
              label={
                planMetrics.tcBreakdown.every((tc) => tc.regionsRepresented >= 14)
                  ? t(lang, 'ብሔራዊ ስብጥር 14/14 ክልሎች በ4ቱም ማሰልጠኛዎች', 'Full Mix: 14/14 Regions in All 4 Centers')
                  : t(lang, 'በክልል የተከፈለ ምደባ (ያልተቀላቀለ)', 'Regionally Clustered (Not Fully Mixed)')
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {planMetrics.tcBreakdown.map((tc) => {
            const shareOfNational =
              planMetrics.sumZoneQuota > 0 ? (tc.count / planMetrics.sumZoneQuota) * 100 : 0;
            return (
              <div key={tc.id} className="border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-3 w-3 shrink-0" style={{ backgroundColor: tc.color }} />
                    <span className="text-xs font-semibold text-slate-900 truncate">{tc.label}</span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                    <span className="font-semibold text-slate-900">{tc.count.toLocaleString()}</span>{' '}
                    <span className="text-slate-500">({shareOfNational.toFixed(1)}%)</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>
                    {t(lang, 'የተካተቱ ክልሎች:', 'Regions Represented:')}{' '}
                    <strong className="font-mono text-slate-900">
                      {tc.regionsRepresented} / {activePlan.regions.length}
                    </strong>
                  </span>
                  <span>
                    {t(lang, 'ከፍተኛ የአንድ ክልል ድርሻ:', 'Top Region Share:')}{' '}
                    <strong className="font-mono text-slate-900">
                      {tc.maxRegionSharePct.toFixed(1)}%
                    </strong>
                  </span>
                </div>

                {/* 14-Region Stacked Blend Bar */}
                <div className="h-4 w-full bg-slate-200 flex overflow-hidden">
                  {tc.regionSegments.map((seg) => {
                    const segW = tc.count > 0 ? (seg.count / tc.count) * 100 : 0;
                    return (
                      <div
                        key={seg.regionId}
                        style={{ width: `${segW}%`, backgroundColor: seg.color }}
                        title={`${seg.regionLabel}: ${seg.count.toLocaleString()} (${segW.toFixed(1)}%)`}
                      />
                    );
                  })}
                </div>

                {/* Top 5 Contributing Regions Summary */}
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-600 font-mono tabular-nums">
                  {tc.regionSegments
                    .slice()
                    .sort((a, b) => b.count - a.count)
                    .slice(0, 6)
                    .map((seg) => (
                      <span key={seg.regionId} className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 shrink-0" style={{ backgroundColor: seg.color }} />
                        <span>{seg.shortCode}:</span>
                        <span className="text-slate-900 font-semibold">{seg.count}</span>
                      </span>
                    ))}
                  {tc.regionSegments.length > 6 && (
                    <span className="text-slate-400">
                      +{tc.regionSegments.length - 6} {t(lang, 'ክልሎች', 'more')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive 13-Month Ethiopian Calendar Gantt Chart & Comprehensive Report */}
      <RecruitGanttChartSection
        plan={activePlan}
        selectedRegionId={selectedRegion?.regionId ?? activePlan.regions[0]?.regionId ?? ''}
        onSelectRegion={setSelectedRegionId}
        onUpdatePlan={onUpdatePlan}
        lang={lang}
        onExported={onExported}
        onOpenFullPrint={() => setShowFullPrintModal(true)}
      />

      <RecruitDashboardPrintModal
        plan={activePlan}
        candidates={candidates}
        lang={lang}
        open={showFullPrintModal}
        onClose={() => setShowFullPrintModal(false)}
        onExported={onExported}
      />

      {/* Selected Region -> Zonal Cascade Distribution Analytics & Inline Editor */}
      {selectedRegion && (
        <div className="border border-slate-300 bg-white p-5 space-y-5">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {t(
                  lang,
                  `በክልል መሰረት የዞን ስርጭት — ${selectedRegion.regionAm} (${selectedRegion.zones.length} ዞኖች)`,
                  `Regional → Zonal Distribution: ${selectedRegion.regionEn} (${selectedRegion.zones.length} Zones)`
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {t(
                  lang,
                  'የክልሉን ኮታ ሲቀይሩ በስሩ ባሉ ዞኖች ላይ በራስ-ሰር ይበተናል፤ ወይም እያንዳንዱን ዞንና ማሰልጠኛ ማዕከል በግል ማስተካከል ይችላሉ።',
                  'Changing the regional quota automatically cascades down to its zones, or adjust individual zone quotas and training centers directly.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
              <select
                value={selectedRegion.regionId}
                onChange={(e) => setSelectedRegionId(e.target.value)}
                className="border border-slate-300 bg-white px-3 py-1.5 font-medium"
              >
                {activePlan.regions.map((r) => (
                  <option key={r.regionId} value={r.regionId}>
                    {r.shortCode} · {lang === 'am' ? r.regionAm : r.regionEn} ({r.plannedQuota.toLocaleString()})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-2.5 py-1">
                <span className="text-slate-600">{t(lang, 'የክልል ኮታ:', 'Region Quota:')}</span>
                <input
                  type="number"
                  min={0}
                  value={selectedRegion.plannedQuota}
                  onChange={(e) => handleRegionQuotaChange(selectedRegion.regionId, Number(e.target.value), true)}
                  className="w-24 border border-slate-300 bg-white px-2 py-0.5 font-mono"
                />
              </label>
              <button
                type="button"
                onClick={() => handleRegionQuotaChange(selectedRegion.regionId, selectedRegion.plannedQuota, true)}
                className="px-3 py-1.5 bg-[#1B4332] text-white font-medium hover:bg-[#143326] whitespace-nowrap"
              >
                {t(lang, 'በዞን በትን', 'Cascade to Zones')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Zonal Donut Chart */}
            <div className="lg:col-span-4 border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                {t(lang, `የ${selectedRegion.regionAm} ዞኖች ፓይ ቻርት`, `${selectedRegion.regionEn} Zonal Share`)}
              </div>
              <InteractiveSvgPieChart
                slices={zonalPieSlices}
                donut={true}
                hoveredId={hoveredZoneId}
                onHover={setHoveredZoneId}
                centerTitle={selectedRegion.shortCode}
                centerValue={selectedRegion.plannedQuota.toLocaleString()}
                emptyLabel={t(lang, 'ምንም የዞን ኮታ የለም', 'No zonal quotas')}
              />
              <div className="space-y-1 border-t border-slate-200 pt-2">
                {selectedRegion.zones.map((z, idx) => {
                  const color = REGION_CHART_PALETTE[(idx * 2) % REGION_CHART_PALETTE.length];
                  const zPct =
                    selectedRegion.plannedQuota > 0
                      ? ((z.plannedQuota / selectedRegion.plannedQuota) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={z.zoneId}
                      onMouseEnter={() => setHoveredZoneId(z.zoneId)}
                      onMouseLeave={() => setHoveredZoneId(null)}
                      className="flex items-center justify-between gap-2 text-[11px] py-0.5"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: color }} />
                        <span className="truncate text-slate-800">{lang === 'am' ? z.zoneAm : z.zoneEn}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 shrink-0">
                        {z.plannedQuota.toLocaleString()} ({zPct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Zonal Interactive Bar Graph & Mixed Training Center Quota Editor */}
            <div className="lg:col-span-8 border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                    <th className="py-2.5 px-3">{t(lang, 'ዞን / ክፍለ ከተማ', 'Zone / Sub-City')}</th>
                    <th className="py-2.5 px-3 w-32">{t(lang, 'ድርሻ (%)', 'Share')}</th>
                    <th className="py-2.5 px-3 text-right">{t(lang, 'የታቀደ ኮታ', 'Zone Quota')}</th>
                    <th className="py-2.5 px-3 text-right">{t(lang, 'ሴት', 'Female')}</th>
                    {activeTrainingMode === 'mixed' ? (
                      RECRUIT_TRAINING_CENTERS.map((tc) => (
                        <th key={tc.id} className="py-2.5 px-2 text-right whitespace-nowrap">
                          {lang === 'am' ? tc.am : tc.code}
                        </th>
                      ))
                    ) : (
                      <th className="py-2.5 px-3">{t(lang, 'ማሰልጠኛ ማዕከል', 'Training Center')}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selectedRegion.zones.map((z, idx) => {
                    const color = REGION_CHART_PALETTE[(idx * 2) % REGION_CHART_PALETTE.length];
                    const pct =
                      selectedRegion.plannedQuota > 0
                        ? (z.plannedQuota / selectedRegion.plannedQuota) * 100
                        : 0;
                    const zTc = getZoneTrainingBreakdown(z);
                    return (
                      <tr
                        key={z.zoneId}
                        onMouseEnter={() => setHoveredZoneId(z.zoneId)}
                        onMouseLeave={() => setHoveredZoneId(null)}
                        className="hover:bg-slate-50"
                      >
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {lang === 'am' ? z.zoneAm : z.zoneEn}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2.5 bg-slate-100 overflow-hidden">
                              <div
                                className="h-full transition-all"
                                style={{ width: `${Math.max(2, pct)}%`, backgroundColor: color }}
                              />
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-slate-600 w-10 text-right">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            value={z.plannedQuota}
                            onChange={(e) =>
                              handleZoneFieldUpdate(selectedRegion.regionId, z.zoneId, {
                                plannedQuota: Number(e.target.value),
                              })
                            }
                            className="w-20 border border-slate-300 bg-white px-2 py-1 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            value={z.femaleTarget}
                            onChange={(e) =>
                              handleZoneFieldUpdate(selectedRegion.regionId, z.zoneId, {
                                femaleTarget: Number(e.target.value),
                              })
                            }
                            className="w-16 border border-slate-300 bg-white px-2 py-1 text-right font-mono tabular-nums"
                          />
                        </td>
                        {activeTrainingMode === 'mixed' ? (
                          RECRUIT_TRAINING_CENTERS.map((tc) => (
                            <td key={tc.id} className="py-2.5 px-1.5 text-right">
                              <input
                                type="number"
                                min={0}
                                value={zTc[tc.id] ?? 0}
                                onChange={(e) =>
                                  handleZoneFieldUpdate(selectedRegion.regionId, z.zoneId, {
                                    trainingCenterBreakdown: {
                                      ...zTc,
                                      [tc.id]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                    },
                                  })
                                }
                                className="w-14 border border-slate-300 bg-white px-1.5 py-1 text-right font-mono tabular-nums text-[11px]"
                              />
                            </td>
                          ))
                        ) : (
                          <td className="py-2.5 px-3">
                            <select
                              value={z.trainingCenterId}
                              onChange={(e) =>
                                handleZoneFieldUpdate(selectedRegion.regionId, z.zoneId, {
                                  trainingCenterId: e.target.value,
                                })
                              }
                              className="w-full border border-slate-300 bg-white px-2 py-1"
                            >
                              {RECRUIT_TRAINING_CENTERS.map((tc) => (
                                <option key={tc.id} value={tc.id}>
                                  {lang === 'am' ? tc.am : tc.en}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Hierarchical Region -> Zone Report Table */}
      <div className="border border-slate-200 bg-white">
        <div className="p-4 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {t(
                lang,
                `የ${activePlan.fiscalYearEc} ዓ.ም ዝርዝር የክልል እና የዞን የምልምል ዕቅድ ሪፖርት`,
                `EC ${activePlan.fiscalYearEc} Detailed Regional & Zonal Quota Report`
              )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'እያንዳንዱን ክልል ሲዘረጉ በስሩ ያሉትን ዞኖች፣ የጾታ ኢላማ እና የተመደበውን ማሰልጠኛ ያሳያል።',
                'Expand any region row to inspect zonal allocations, gender split, and assigned training centers.'
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t(lang, 'ክልል / ዞን ፈልግ...', 'Search region or zone...')}
                className="border border-slate-300 pl-8 pr-3 py-1.5 w-48"
              />
            </div>
            <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setReportScope('ALL')}
                className={`px-2.5 py-1 font-medium ${
                  reportScope === 'ALL' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                {t(lang, 'ሁሉም 14 ክልሎች', 'All Regions')}
              </button>
              <button
                type="button"
                onClick={() => setReportScope('SELECTED_REGION')}
                className={`px-2.5 py-1 font-medium ${
                  reportScope === 'SELECTED_REGION' ? 'bg-white text-slate-900' : 'text-slate-600'
                }`}
              >
                {t(lang, 'የተመረጠው ክልል', 'Selected Region')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const allOpen: Record<string, boolean> = {};
                for (const r of activePlan.regions) allOpen[r.regionId] = true;
                setExpandedRegions(allOpen);
              }}
              className="text-[#1B4332] hover:underline px-2 py-1"
            >
              {t(lang, 'ሁሉንም ዘርጋ', 'Expand All')}
            </button>
            <button
              type="button"
              onClick={() => setExpandedRegions({})}
              className="text-slate-600 hover:underline px-2 py-1"
            >
              {t(lang, 'ሰብስብ', 'Collapse All')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                <th className="py-2.5 px-4">{t(lang, 'ክልል / ዞን', 'Region / Zone')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'የታቀደ ብዛት', 'Planned Quota')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'ወንድ', 'Male')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'ሴት', 'Female')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'ብሔራዊ / ክልል ድርሻ', 'Share (%)')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'የተመዘገበ', 'Registered')}</th>
                <th className="py-2.5 px-4">{t(lang, 'ማሰልጠኛ ማዕከል', 'Training Center')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredReportRegions.map((reg, idx) => {
                const isExpanded = expandedRegions[reg.regionId] ?? reportScope === 'SELECTED_REGION';
                const regPct =
                  planMetrics.sumRegionQuota > 0
                    ? ((reg.plannedQuota / planMetrics.sumRegionQuota) * 100).toFixed(1)
                    : '0.0';
                const regActual = candidateCounts.byRegion.get(reg.regionAm) ?? 0;
                const regColor = REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length];

                return (
                  <React.Fragment key={reg.regionId}>
                    <tr
                      onClick={() =>
                        setExpandedRegions((prev) => ({
                          ...prev,
                          [reg.regionId]: !isExpanded,
                        }))
                      }
                      className="bg-slate-50/70 hover:bg-slate-100/80 cursor-pointer font-medium"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          )}
                          <span
                            className="h-2.5 w-2.5 shrink-0"
                            style={{ backgroundColor: regColor }}
                          />
                          <span className="font-mono text-[11px] text-[#1B4332]">{reg.shortCode}</span>
                          <span className="text-slate-900 font-semibold">
                            {lang === 'am' ? reg.regionAm : reg.regionEn}
                          </span>
                          <span className="text-[11px] text-slate-500 font-normal">
                            ({reg.zones.length} {t(lang, 'ዞን', 'zones')})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {reg.plannedQuota.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {Math.max(0, reg.plannedQuota - reg.femaleTarget).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {reg.femaleTarget.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1B4332]">
                        {regPct}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {regActual}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-700">
                        {formatZoneTrainingSummary(planMetrics.regionTcTotals.get(reg.regionId) ?? {})}
                      </td>
                    </tr>

                    {isExpanded &&
                      reg.zones.map((z) => {
                        const zShare =
                          reg.plannedQuota > 0
                            ? ((z.plannedQuota / reg.plannedQuota) * 100).toFixed(1)
                            : '0.0';
                        const zActual = candidateCounts.byZone.get(`${reg.regionAm}::${z.zoneAm}`) ?? 0;
                        const zTc = getZoneTrainingBreakdown(z);
                        return (
                          <tr key={z.zoneId} className="bg-white hover:bg-slate-50">
                            <td className="py-2.5 px-4 pl-12 text-slate-700">
                              <span className="text-slate-400 mr-2">↳</span>
                              {lang === 'am' ? z.zoneAm : z.zoneEn}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                              {z.plannedQuota.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {Math.max(0, z.plannedQuota - z.femaleTarget).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {z.femaleTarget.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                              {zShare}% {t(lang, '(ከክልል)', '(of Reg.)')}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {zActual}
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-700">
                              {activeTrainingMode === 'mixed'
                                ? formatZoneTrainingSummary(zTc)
                                : getTrainingCenterName(z.trainingCenterId)}
                            </td>
                          </tr>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
