import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Layers,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { CLEARANCE_RANK, t } from '../i18n/translations';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { getFiscalYearFromIso } from '../utils/servicePayment';
import {
  ENDF_RANK_RETIREMENT_RULES,
  calculateStatutoryRetirement,
  compareByRankOrder,
  getRankHierarchyOrder,
  resolveRankRetirementRule,
} from '../utils/retirementLaw';
import { calculateRankTenureEligibility } from '../utils/rankTenureRules';
import { ModuleHeader, PortraitAvatar, StatusText } from './UIPrimitives';
import { EthiopianDateInput } from './EthiopianDateInput';
import { ReportExportToolbar } from './ReportExportToolbar';
import { ReportTableData } from '../utils/reportExport';
import { RecruitQuotaPlanPanel } from './RecruitQuotaPlanPanel';
import {
  buildDefaultRecruitPhases,
  getEthiopicMonthLabel,
  getQuarterForMonth,
} from '../data/recruitQuotaSeed';
import {
  ClearanceLevel,
  OrgJobPosition,
  OrgUnit,
  PersonnelRecord,
  SuccessionCriticality,
  SuccessionPlanRecord,
  SuccessionPlanStatus,
  SuccessionReadinessHorizon,
} from '../types/erp';

type PlanningTab = 'establishment' | 'forecast' | 'succession' | 'recruitPlan';

const CLEARANCE_LEVELS: ClearanceLevel[] = [
  'Public',
  'Restricted',
  'Confidential',
  'Secret',
  'Top Secret',
];

const CRITICALITY_OPTIONS: { value: SuccessionCriticality; am: string; en: string }[] = [
  { value: 'Critical', am: 'ከፍተኛ ወሳኝ (Critical)', en: 'Critical' },
  { value: 'High', am: 'ከፍተኛ (High)', en: 'High' },
  { value: 'Standard', am: 'መደበኛ (Standard)', en: 'Standard' },
];

const HORIZON_OPTIONS: { value: SuccessionReadinessHorizon; am: string; en: string }[] = [
  { value: 'Ready Now', am: 'አሁን ዝግጁ', en: 'Ready Now' },
  { value: '1–6 Months', am: 'በ1–6 ወር', en: '1–6 Months' },
  { value: '6–12 Months', am: 'በ6–12 ወር', en: '6–12 Months' },
  { value: '1–2 Years', am: 'በ1–2 ዓመት', en: '1–2 Years' },
  { value: 'Development Needed', am: 'ስልጠና/እድገት ያስፈልጋል', en: 'Development Needed' },
];

const PLAN_STATUS_OPTIONS: { value: SuccessionPlanStatus; am: string; en: string }[] = [
  { value: 'Covered', am: 'ተተኪ ተሸፍኗል', en: 'Covered' },
  { value: 'Handover In Progress', am: 'ርክክብ በሂደት ላይ', en: 'Handover In Progress' },
  { value: 'At Risk', am: 'አስቸኳይ ክፍተት (At Risk)', en: 'At Risk' },
  { value: 'Vacant Pipeline', am: 'ተተኪ አልተመደበም', en: 'Vacant Pipeline' },
];

interface ReadinessCriteriaEvaluation {
  appraisalMet: boolean;
  appraisalScore: number;
  tenureOrRankMet: boolean;
  tenureDetailAm: string;
  tenureDetailEn: string;
  trainingMet: boolean;
  trainingCount: number;
  clearanceMet: boolean;
  memberClearance: ClearanceLevel;
  metCount: number;
  totalChecks: number;
}

function getSubtreeUnitIds(rootUnitId: string, units: OrgUnit[]): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const u of units) {
    if (!u.parentId) continue;
    const list = childrenMap.get(u.parentId) ?? [];
    list.push(u.id);
    childrenMap.set(u.parentId, list);
  }
  const visited = new Set<string>();
  const stack = [rootUnitId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const childId of childrenMap.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return visited;
}

function getSubtreeOrgUnitsOrdered(rootUnitId: string, units: OrgUnit[]): { unit: OrgUnit; depth: number }[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  const childrenMap = new Map<string, OrgUnit[]>();
  for (const u of units) {
    if (!u.parentId) continue;
    const arr = childrenMap.get(u.parentId) ?? [];
    arr.push(u);
    childrenMap.set(u.parentId, arr);
  }

  const root = byId.get(rootUnitId);
  if (!root) return [];

  const result: { unit: OrgUnit; depth: number }[] = [];
  const visited = new Set<string>();
  const walk = (unit: OrgUnit, depth: number) => {
    if (visited.has(unit.id)) return;
    visited.add(unit.id);
    result.push({ unit, depth });
    const children = (childrenMap.get(unit.id) ?? []).slice().sort((a, b) => a.code.localeCompare(b.code));
    for (const child of children) {
      walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return result;
}

function classifyMosRankBracket(rankFrom: string, rankTo: string): 'General' | 'Senior' | 'Line' | 'NCO' {
  const order = Math.max(
    getRankHierarchyOrder(rankFrom, undefined, undefined),
    getRankHierarchyOrder(rankTo, undefined, undefined)
  );
  if (order >= 10) return 'General';
  if (order >= 7) return 'Senior';
  if (order >= 4) return 'Line';
  return 'NCO';
}

export function WorkforcePlanningCenter() {
  const {
    state,
    lang,
    showToast,
    setActiveModule,
    updateOrgEstablishment,
    createSuccessionPlan,
    updateSuccessionPlan,
    deleteSuccessionPlan,
    createRecruitQuotaPlan,
    updateRecruitQuotaPlan,
    deleteRecruitQuotaPlan,
  } = useERP();

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const currentEcYear = useMemo(() => getFiscalYearFromIso(todayIso), [todayIso]);

  const [activeTab, setActiveTab] = useState<PlanningTab>('establishment');
  const [selectedCommandId, setSelectedCommandId] = useState<string>('ALL');

  // Forecast Modeler state
  const [horizonYears, setHorizonYears] = useState<3 | 5>(5);
  const [plannedAnnualIntake, setPlannedAnnualIntake] = useState<number>(() => {
    const readyCount = state.candidates.filter((c) => c.status !== 'Enlisted').length;
    return Math.max(450, readyCount * 150);
  });
  const [attritionRatePct, setAttritionRatePct] = useState<number>(1.5);
  const [growthRatePct, setGrowthRatePct] = useState<number>(0);

  // Establishment inline quota editor state
  const [editingUnitQuota, setEditingUnitQuota] = useState<{ unit: OrgUnit; count: number } | null>(null);

  // Succession Matrix filters & modal state
  const [sucSearch, setSucSearch] = useState('');
  const [sucCriticalityFilter, setSucCriticalityFilter] = useState<string>('ALL');
  const [sucStatusFilter, setSucStatusFilter] = useState<string>('ALL');
  const [sucSortBy, setSucSortBy] = useState<'rank' | 'targetDate'>('rank');

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SuccessionPlanRecord | null>(null);

  // Form state for Create/Edit Succession Plan
  const [formUnitId, setFormUnitId] = useState<string>(state.orgUnits[0]?.id ?? 'org-hq');
  const [formPositionId, setFormPositionId] = useState<string>('');
  const [formBilletAm, setFormBilletAm] = useState('');
  const [formBilletEn, setFormBilletEn] = useState('');
  const [formRequiredRankCode, setFormRequiredRankCode] = useState('COL');
  const [formRequiredClearance, setFormRequiredClearance] = useState<ClearanceLevel>('Secret');
  const [formCriticality, setFormCriticality] = useState<SuccessionCriticality>('High');
  const [formIncumbentId, setFormIncumbentId] = useState<string>('');
  const [formPrimaryId, setFormPrimaryId] = useState<string>('');
  const [formSecondaryId, setFormSecondaryId] = useState<string>('');
  const [formHorizon, setFormHorizon] = useState<SuccessionReadinessHorizon>('6–12 Months');
  const [formTargetDate, setFormTargetDate] = useState<string>('2028-06-15');
  const [formStatus, setFormStatus] = useState<SuccessionPlanStatus>('Covered');
  const [formPlanAm, setFormPlanAm] = useState('');
  const [formPlanEn, setFormPlanEn] = useState('');

  // Top-level commands + directorate (avoid double-counting child units)
  const topFormations = useMemo(
    () => state.orgUnits.filter((u) => u.level === 'Directorate' || u.level === 'Command'),
    [state.orgUnits]
  );

  const activePersonnel = useMemo(
    () => state.personnel.filter((p) => p.status !== 'Retired' && p.status !== 'Discharged'),
    [state.personnel]
  );

  const scopedUnitIds = useMemo(() => {
    if (selectedCommandId === 'ALL') return null;
    return getSubtreeUnitIds(selectedCommandId, state.orgUnits);
  }, [selectedCommandId, state.orgUnits]);

  const scopedPersonnel = useMemo(() => {
    if (!scopedUnitIds) return activePersonnel;
    return activePersonnel.filter((p) => scopedUnitIds.has(p.unitId));
  }, [activePersonnel, scopedUnitIds]);

  const selectedCommandUnit = useMemo(
    () => state.orgUnits.find((u) => u.id === selectedCommandId) ?? null,
    [selectedCommandId, state.orgUnits]
  );

  // Scoped Top KPIs
  const establishmentTotals = useMemo(() => {
    if (selectedCommandUnit) {
      const auth = selectedCommandUnit.authorizedCount;
      const actual = selectedCommandUnit.actualCount;
      const fillRate = auth > 0 ? Math.round((actual / auth) * 1000) / 10 : 0;
      return {
        authorized: auth,
        actual,
        variance: actual - auth,
        vacancies: Math.max(0, auth - actual),
        fillRate,
      };
    }
    const auth = topFormations.reduce((s, u) => s + u.authorizedCount, 0);
    const actual = topFormations.reduce((s, u) => s + u.actualCount, 0);
    const fillRate = auth > 0 ? Math.round((actual / auth) * 1000) / 10 : 0;
    return {
      authorized: auth,
      actual,
      variance: actual - auth,
      vacancies: Math.max(0, auth - actual),
      fillRate,
    };
  }, [selectedCommandUnit, topFormations]);

  // Statutory retirement & discharge analysis
  const retirementRoster = useMemo(() => {
    const awardsByPerson = new Map<string, number>();
    for (const awd of state.awards) {
      if (awd.status === 'Awarded') {
        awardsByPerson.set(awd.personnelId, (awardsByPerson.get(awd.personnelId) ?? 0) + (awd.pensionBonusPercent || 0));
      }
    }
    const openDischargeByPerson = new Map(
      state.dischargeCases.filter((d) => d.status !== 'Transitioned to Veteran').map((d) => [d.personnelId, d])
    );

    return scopedPersonnel
      .map((member) => {
        const statutory = calculateStatutoryRetirement({
          birthDateIso: member.birthDate,
          oathDateIso: member.serviceStartDate,
          rankAm: member.rankAm,
          rankEn: member.rankEn,
          rankCode: member.rankCode,
          baseSalaryETB: member.baseSalaryETB,
          awardBonusPercent: awardsByPerson.get(member.id) ?? 0,
          asOfDateIso: todayIso,
        });
        const activeDischarge = openDischargeByPerson.get(member.id);
        const effectiveRetDateIso = activeDischarge?.projectedDate || statutory.retirementDateIso;
        const effectiveFiscalYearEc = getFiscalYearFromIso(effectiveRetDateIso);
        const monthsRemaining = statutory.isDueOrOverdue
          ? 0
          : statutory.remaining.years * 12 + statutory.remaining.months;
        return {
          member,
          statutory,
          activeDischarge,
          effectiveRetDateIso,
          effectiveFiscalYearEc,
          monthsRemaining,
          within24Months: Boolean(activeDischarge) || statutory.isDueOrOverdue || statutory.isDueWithinTwoYears,
        };
      })
      .sort((a, b) => a.effectiveRetDateIso.localeCompare(b.effectiveRetDateIso));
  }, [scopedPersonnel, state.awards, state.dischargeCases, todayIso]);

  // Rank tenure pipeline
  const promotionPipeline = useMemo(() => {
    const existingPromosByPerson = new Map(state.promotions.map((pr) => [pr.personnelId, pr]));
    return scopedPersonnel
      .map((member) => {
        const tenure = calculateRankTenureEligibility({
          rankCode: member.rankCode,
          rankAm: member.rankAm,
          rankEn: member.rankEn,
          rankStartDateIso: member.currentRankDate || member.serviceStartDate,
          asOfDateIso: todayIso,
          appraisalScore: member.latestAppraisalScore,
          status: member.status,
        });
        const activePromo = existingPromosByPerson.get(member.id);
        const monthsUntilEligible = tenure.isTenureMet
          ? 0
          : tenure.remaining
          ? tenure.remaining.years * 12 + tenure.remaining.months
          : 999;
        return {
          member,
          tenure,
          activePromo,
          monthsUntilEligible,
        };
      })
      .sort((a, b) =>
        compareByRankOrder(
          { rankAm: a.member.rankAm, rankEn: a.member.rankEn, rankCode: a.member.rankCode, tieBreaker: a.member.militaryId },
          { rankAm: b.member.rankAm, rankEn: b.member.rankEn, rankCode: b.member.rankCode, tieBreaker: b.member.militaryId },
          'desc'
        )
      );
  }, [scopedPersonnel, state.promotions, todayIso]);

  const upcomingRetirementsCount = useMemo(
    () => retirementRoster.filter((r) => r.within24Months).length,
    [retirementRoster]
  );

  const promotionEligibleCount = useMemo(
    () => promotionPipeline.filter((p) => p.tenure.isTenureMet || p.monthsUntilEligible <= 12).length,
    [promotionPipeline]
  );

  const successionPlans = useMemo(() => state.successionPlans ?? [], [state.successionPlans]);

  const scopedSuccessionPlans = useMemo(() => {
    if (!scopedUnitIds) return successionPlans;
    return successionPlans.filter((s) => scopedUnitIds.has(s.unitId));
  }, [scopedUnitIds, successionPlans]);

  const successionKpi = useMemo(() => {
    const total = scopedSuccessionPlans.length;
    const covered = scopedSuccessionPlans.filter(
      (s) => (s.status === 'Covered' || s.status === 'Handover In Progress') && Boolean(s.primarySuccessorId)
    ).length;
    const atRisk = scopedSuccessionPlans.filter(
      (s) => s.status === 'At Risk' || s.status === 'Vacant Pipeline' || !s.primarySuccessorId
    ).length;
    const readyNow = scopedSuccessionPlans.filter(
      (s) => s.readinessHorizon === 'Ready Now' || s.readinessHorizon === '1–6 Months'
    ).length;
    const coveragePct = total > 0 ? Math.round((covered / total) * 100) : 0;
    return { total, covered, atRisk, readyNow, coveragePct };
  }, [scopedSuccessionPlans]);

  // Transparent 4-Criteria Readiness Audit for any candidate against a billet
  const evaluateSuccessorReadiness = useMemo(() => {
    return (
      member: PersonnelRecord,
      requiredRankCode: string,
      requiredClearance: ClearanceLevel
    ): ReadinessCriteriaEvaluation => {
      const appraisalScore = member.latestAppraisalScore ?? 0;
      const appraisalMet = appraisalScore >= 85;

      const memberRankOrder = getRankHierarchyOrder(member.rankAm, member.rankEn, member.rankCode);
      const requiredRankOrder = getRankHierarchyOrder(undefined, undefined, requiredRankCode);
      const tenure = calculateRankTenureEligibility({
        rankCode: member.rankCode,
        rankAm: member.rankAm,
        rankEn: member.rankEn,
        rankStartDateIso: member.currentRankDate || member.serviceStartDate,
        asOfDateIso: todayIso,
        appraisalScore,
        status: member.status,
      });

      const meetsOrOneStepWithTenure =
        memberRankOrder >= requiredRankOrder ||
        (memberRankOrder === requiredRankOrder - 1 && tenure.isTenureMet);

      const tenureDetailAm =
        memberRankOrder >= requiredRankOrder
          ? 'የሚፈለገው ማዕረግ ተሟልቷል'
          : tenure.isTenureMet
          ? `ወደ ቀጣይ ማዕረግ መቆያ (${tenure.requiredYears ?? 0} ዓመት) ተሟልቷል`
          : `በማዕረግ ${tenure.elapsed.years}ዓ/${tenure.elapsed.months}ወ`;
      const tenureDetailEn =
        memberRankOrder >= requiredRankOrder
          ? 'Target rank held'
          : tenure.isTenureMet
          ? `Time-in-grade met (${tenure.requiredYears ?? 0}y)`
          : `${tenure.elapsed.years}y ${tenure.elapsed.months}m in grade`;

      const memberTrainings = state.trainings.filter(
        (tr) => tr.personnelId === member.id && (tr.status === 'Completed' || tr.status === 'Expiring Soon')
      );
      const trainingMet = memberTrainings.length > 0;

      const clearanceMet = CLEARANCE_RANK[member.clearanceLevel] >= CLEARANCE_RANK[requiredClearance];

      const metCount = [appraisalMet, meetsOrOneStepWithTenure, trainingMet, clearanceMet].filter(Boolean).length;

      return {
        appraisalMet,
        appraisalScore,
        tenureOrRankMet: meetsOrOneStepWithTenure,
        tenureDetailAm,
        tenureDetailEn,
        trainingMet,
        trainingCount: memberTrainings.length,
        clearanceMet,
        memberClearance: member.clearanceLevel,
        metCount,
        totalChecks: 4,
      };
    };
  }, [state.trainings, todayIso]);

  // Multi-Year Ethiopian Fiscal Year Forecast rows
  const forecastRows = useMemo(() => {
    const startAuth = establishmentTotals.authorized;
    let runningStrength = establishmentTotals.actual;
    const rows: {
      fiscalYearEc: number;
      startingStrength: number;
      projectedAuthorized: number;
      statutoryRetirements: number;
      estimatedAttrition: number;
      plannedIntake: number;
      netChange: number;
      endingStrength: number;
      fillRatePct: number;
      deficit: number;
    }[] = [];

    for (let i = 0; i < horizonYears; i += 1) {
      const fyEc = currentEcYear + i;
      const projectedAuthorized = Math.round(startAuth * Math.pow(1 + growthRatePct / 100, i));
      const statutoryRetirements = retirementRoster.filter(
        (r) =>
          r.effectiveFiscalYearEc === fyEc ||
          (i === 0 && r.effectiveFiscalYearEc < fyEc)
      ).length;
      const estimatedAttrition = Math.round(runningStrength * (attritionRatePct / 100));
      const totalSeparations = statutoryRetirements + estimatedAttrition;
      const intake = plannedAnnualIntake;
      const netChange = intake - totalSeparations;
      const endingStrength = Math.max(0, runningStrength + netChange);
      const fillRatePct =
        projectedAuthorized > 0 ? Math.round((endingStrength / projectedAuthorized) * 1000) / 10 : 0;
      const deficit = endingStrength - projectedAuthorized;

      rows.push({
        fiscalYearEc: fyEc,
        startingStrength: runningStrength,
        projectedAuthorized,
        statutoryRetirements,
        estimatedAttrition,
        plannedIntake: intake,
        netChange,
        endingStrength,
        fillRatePct,
        deficit,
      });

      runningStrength = endingStrength;
    }

    return rows;
  }, [
    attritionRatePct,
    currentEcYear,
    establishmentTotals.actual,
    establishmentTotals.authorized,
    growthRatePct,
    horizonYears,
    plannedAnnualIntake,
    retirementRoster,
  ]);

  // Visible establishment units for Tab 1
  const displayedOrgUnits = useMemo(() => {
    if (selectedCommandId === 'ALL') {
      return topFormations.map((u) => ({ unit: u, depth: 0 }));
    }
    return getSubtreeOrgUnitsOrdered(selectedCommandId, state.orgUnits);
  }, [selectedCommandId, state.orgUnits, topFormations]);

  // MOS position breakdown for scoped unit
  const mosBreakdown = useMemo(() => {
    const allPos = state.orgPositions ?? [];
    let filteredPos: OrgJobPosition[] = allPos;
    if (scopedUnitIds) {
      const scopedCodes = new Set(
        state.orgUnits.filter((u) => scopedUnitIds.has(u.id)).map((u) => u.code)
      );
      filteredPos = allPos.filter((p) => scopedCodes.has(p.structureCode));
    }

    const totalBillets = filteredPos.length;
    let totalQuota = 0;
    let militaryQuota = 0;
    let civilMilQuota = 0;
    const byBracket = {
      General: 0,
      Senior: 0,
      Line: 0,
      NCO: 0,
    };

    for (const p of filteredPos) {
      const q = Number(p.quota || 0);
      totalQuota += q;
      if (p.jobOwner === 'ወታደር') militaryQuota += q;
      else civilMilQuota += q;
      const bracket = classifyMosRankBracket(p.militaryRankFrom, p.militaryRankTo);
      byBracket[bracket] += q;
    }

    return {
      totalBillets,
      totalQuota,
      militaryQuota,
      civilMilQuota,
      byBracket,
      positionsForUnit: filteredPos,
    };
  }, [scopedUnitIds, state.orgPositions, state.orgUnits]);

  // Filtered & Sorted Succession rows
  const filteredSuccessionPlans = useMemo(() => {
    const q = sucSearch.trim().toLowerCase();
    const personById = new Map(state.personnel.map((p) => [p.id, p]));

    const filtered = scopedSuccessionPlans.filter((plan) => {
      if (sucCriticalityFilter !== 'ALL' && plan.criticality !== sucCriticalityFilter) return false;
      if (sucStatusFilter !== 'ALL' && plan.status !== sucStatusFilter) return false;
      if (!q) return true;
      const inc = plan.incumbentPersonnelId ? personById.get(plan.incumbentPersonnelId) : undefined;
      const pri = plan.primarySuccessorId ? personById.get(plan.primarySuccessorId) : undefined;
      const sec = plan.secondarySuccessorId ? personById.get(plan.secondarySuccessorId) : undefined;
      const hay = [
        plan.billetTitleAm,
        plan.billetTitleEn,
        plan.unitNameAm,
        plan.unitNameEn,
        plan.requiredRankAm,
        plan.requiredRankEn,
        inc?.fullNameAm,
        inc?.fullNameEn,
        pri?.fullNameAm,
        pri?.fullNameEn,
        sec?.fullNameAm,
        sec?.fullNameEn,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    return filtered.slice().sort((a, b) => {
      if (sucSortBy === 'targetDate') {
        return a.targetHandoverDate.localeCompare(b.targetHandoverDate);
      }
      return compareByRankOrder(
        { rankAm: a.requiredRankAm, rankEn: a.requiredRankEn, rankCode: a.requiredRankCode, tieBreaker: a.id },
        { rankAm: b.requiredRankAm, rankEn: b.requiredRankEn, rankCode: b.requiredRankCode, tieBreaker: b.id },
        'desc'
      );
    });
  }, [
    scopedSuccessionPlans,
    state.personnel,
    sucCriticalityFilter,
    sucSearch,
    sucSortBy,
    sucStatusFilter,
  ]);

  // Unit MOS billets inside modal for quick title selection
  const modalUnitMosPositions = useMemo(() => {
    const unit = state.orgUnits.find((u) => u.id === formUnitId);
    if (!unit) return [];
    const pos = state.orgPositions ?? [];
    return pos.filter((p) => p.structureCode === unit.code);
  }, [formUnitId, state.orgPositions, state.orgUnits]);

  // Internal Candidate Bench ranking for Create/Edit Succession Modal
  const benchRecommendations = useMemo(() => {
    return activePersonnel
      .filter((p) => p.id !== formIncumbentId)
      .map((member) => {
        const audit = evaluateSuccessorReadiness(member, formRequiredRankCode, formRequiredClearance);
        const rankDelta =
          getRankHierarchyOrder(member.rankAm, member.rankEn, member.rankCode) -
          getRankHierarchyOrder(undefined, undefined, formRequiredRankCode);
        return {
          member,
          audit,
          rankDelta,
          matchScore: audit.metCount * 20 + Math.max(0, 10 - Math.abs(rankDelta) * 3) + (member.latestAppraisalScore ?? 0) * 0.1,
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);
  }, [activePersonnel, evaluateSuccessorReadiness, formIncumbentId, formRequiredClearance, formRequiredRankCode]);

  const openCreatePlanModal = (prefill?: {
    unitId?: string;
    incumbentPersonnelId?: string;
    billetAm?: string;
    billetEn?: string;
    requiredRankCode?: string;
    targetDateIso?: string;
  }) => {
    setEditingPlan(null);
    const defaultUnitId =
      prefill?.unitId ||
      (selectedCommandId !== 'ALL' ? selectedCommandId : state.orgUnits[0]?.id || 'org-hq');
    setFormUnitId(defaultUnitId);
    setFormPositionId('');
    setFormBilletAm(prefill?.billetAm ?? '');
    setFormBilletEn(prefill?.billetEn ?? '');
    setFormRequiredRankCode(prefill?.requiredRankCode ?? 'COL');
    setFormRequiredClearance('Secret');
    setFormCriticality(prefill?.incumbentPersonnelId ? 'Critical' : 'High');
    setFormIncumbentId(prefill?.incumbentPersonnelId ?? '');
    setFormPrimaryId('');
    setFormSecondaryId('');
    setFormHorizon(prefill?.incumbentPersonnelId ? '1–6 Months' : '6–12 Months');
    setFormTargetDate(prefill?.targetDateIso ?? '2028-06-15');
    setFormStatus(prefill?.incumbentPersonnelId ? 'At Risk' : 'Vacant Pipeline');
    setFormPlanAm('');
    setFormPlanEn('');
    setShowPlanModal(true);
  };

  const openEditPlanModal = (plan: SuccessionPlanRecord) => {
    setEditingPlan(plan);
    setFormUnitId(plan.unitId);
    setFormPositionId(plan.positionId ?? '');
    setFormBilletAm(plan.billetTitleAm);
    setFormBilletEn(plan.billetTitleEn);
    setFormRequiredRankCode(plan.requiredRankCode);
    setFormRequiredClearance(plan.requiredClearance);
    setFormCriticality(plan.criticality);
    setFormIncumbentId(plan.incumbentPersonnelId ?? '');
    setFormPrimaryId(plan.primarySuccessorId ?? '');
    setFormSecondaryId(plan.secondarySuccessorId ?? '');
    setFormHorizon(plan.readinessHorizon);
    setFormTargetDate(plan.targetHandoverDate);
    setFormStatus(plan.status);
    setFormPlanAm(plan.developmentPlanAm);
    setFormPlanEn(plan.developmentPlanEn);
    setShowPlanModal(true);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const unit = state.orgUnits.find((u) => u.id === formUnitId);
    const rankRule =
      ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === formRequiredRankCode) ??
      ENDF_RANK_RETIREMENT_RULES[9];

    const payload: Omit<SuccessionPlanRecord, 'id' | 'lastReviewedDate'> = {
      unitId: formUnitId,
      unitNameAm: unit?.nameAm ?? '',
      unitNameEn: unit?.nameEn ?? '',
      positionId: formPositionId || undefined,
      billetTitleAm: formBilletAm.trim() || formBilletEn.trim(),
      billetTitleEn: formBilletEn.trim() || formBilletAm.trim(),
      requiredRankCode: rankRule.code,
      requiredRankAm: rankRule.fullAm,
      requiredRankEn: rankRule.rankEn,
      requiredClearance: formRequiredClearance,
      criticality: formCriticality,
      incumbentPersonnelId: formIncumbentId || undefined,
      primarySuccessorId: formPrimaryId || undefined,
      secondarySuccessorId: formSecondaryId || undefined,
      readinessHorizon: formHorizon,
      targetHandoverDate: formTargetDate,
      developmentPlanAm:
        formPlanAm.trim() ||
        (lang === 'am' ? 'መደበኛ የስልጠና እና የርክክብ ክትትል' : 'Standard development & handover monitoring'),
      developmentPlanEn:
        formPlanEn.trim() ||
        (lang === 'en' ? 'Standard development & handover monitoring' : 'መደበኛ የስልጠና እና የርክክብ ክትትል'),
      status: formStatus,
    };

    if (editingPlan) {
      updateSuccessionPlan(editingPlan.id, payload);
    } else {
      createSuccessionPlan(payload);
    }
    setShowPlanModal(false);
  };

  // Dynamic Export Report tied to active tab
  const activeReport: ReportTableData = useMemo(() => {
    if (activeTab === 'forecast') {
      return {
        filePrefix: 'ENDF-Workforce-Forecast-EC',
        titleAm: `የ${horizonYears} ዓመት የሰው ኃይል ትንበያ ሪፖርት (${currentEcYear}–${currentEcYear + horizonYears - 1} ዓ.ም)`,
        titleEn: `${horizonYears}-Year Workforce Forecast (${currentEcYear}–${currentEcYear + horizonYears - 1} EC)`,
        subtitleAm: selectedCommandUnit
          ? `ክፍል: ${selectedCommandUnit.nameAm} | ዓመታዊ ቅጥር: ${plannedAnnualIntake} | መልቀቅ: ${attritionRatePct}%`
          : `ሁሉም የመከላከያ ዕዞች | ዓመታዊ ቅጥር: ${plannedAnnualIntake} | መልቀቅ: ${attritionRatePct}%`,
        subtitleEn: selectedCommandUnit
          ? `Scope: ${selectedCommandUnit.nameEn} | Planned Intake: ${plannedAnnualIntake}/yr | Attrition: ${attritionRatePct}%`
          : `All Defense Commands | Planned Intake: ${plannedAnnualIntake}/yr | Attrition: ${attritionRatePct}%`,
        headers:
          lang === 'am'
            ? ['በጀት ዓመት (ዓ.ም)', 'መነሻ ኃይል', 'የተፈቀደ መደብ', 'የህግ ጡረታ', 'ሌላ መልቀቅ', 'ታቀደ ቅጥር', 'የተጣራ ለውጥ', 'ዓመት መጨረሻ', 'ሙሌት %', 'ልዩነት']
            : ['Fiscal Year (EC)', 'Start Strength', 'Authorized', 'Statutory Retirements', 'Attrition', 'Planned Intake', 'Net Delta', 'End Strength', 'Fill Rate %', 'Variance'],
        rows: forecastRows.map((r) => [
          `${r.fiscalYearEc} ${lang === 'am' ? 'ዓ.ም' : 'EC'}`,
          r.startingStrength,
          r.projectedAuthorized,
          r.statutoryRetirements,
          r.estimatedAttrition,
          r.plannedIntake,
          r.netChange >= 0 ? `+${r.netChange}` : r.netChange,
          r.endingStrength,
          `${r.fillRatePct}%`,
          r.deficit >= 0 ? `+${r.deficit}` : r.deficit,
        ]),
      };
    }

    if (activeTab === 'recruitPlan') {
      const plans = state.recruitQuotaPlans ?? [];
      const activePlan = plans.find((p) => p.fiscalYearEc === 2020) ?? plans[0];
      const rows: (string | number)[][] = [];
      if (activePlan) {
        const phases =
          activePlan.phases && activePlan.phases.length > 0
            ? activePlan.phases
            : buildDefaultRecruitPhases(activePlan.status);
        for (const ph of phases) {
          rows.push([
            `${t(lang, 'ደረጃ', 'Phase')} (${ph.code})`,
            t(lang, 'ብሔራዊ ደረጃ', 'National'),
            lang === 'am' ? ph.titleAm : ph.titleEn,
            '—',
            getEthiopicMonthLabel(ph.startMonth, lang),
            getEthiopicMonthLabel(ph.endMonth, lang),
            Math.max(1, ph.endMonth - ph.startMonth + 1),
            getQuarterForMonth(ph.startMonth),
            `${ph.progressPercent}%`,
            ph.status,
          ]);
        }
        for (const reg of activePlan.regions) {
          const rs = reg.startMonth ?? 2;
          const re = reg.endMonth ?? 8;
          rows.push([
            t(lang, 'ክልል', 'Region'),
            lang === 'am' ? reg.regionAm : reg.regionEn,
            lang === 'am' ? `ሁሉም (${reg.zones.length} ዞኖች)` : `All (${reg.zones.length} zones)`,
            reg.plannedQuota,
            getEthiopicMonthLabel(rs, lang),
            getEthiopicMonthLabel(re, lang),
            Math.max(1, re - rs + 1),
            `${getQuarterForMonth(rs)}–${getQuarterForMonth(re)}`,
            `${reg.progressPercent ?? 0}%`,
            t(lang, 'ክልላዊ ዕቅድ', 'Regional Schedule'),
          ]);
          for (const z of reg.zones) {
            const zs = z.startMonth ?? rs;
            const ze = z.endMonth ?? re;
            rows.push([
              t(lang, 'ዞን', 'Zone'),
              lang === 'am' ? reg.regionAm : reg.regionEn,
              lang === 'am' ? z.zoneAm : z.zoneEn,
              z.plannedQuota,
              getEthiopicMonthLabel(zs, lang),
              getEthiopicMonthLabel(ze, lang),
              Math.max(1, ze - zs + 1),
              `${getQuarterForMonth(zs)}–${getQuarterForMonth(ze)}`,
              `${z.progressPercent ?? 0}%`,
              t(lang, 'ዞናዊ ዕቅድ', 'Zonal Schedule'),
            ]);
          }
        }
      }
      return {
        filePrefix: activePlan
          ? `ENDF-Annual-Recruit-Plan-Gantt-EC${activePlan.fiscalYearEc}`
          : 'ENDF-Annual-Recruit-Plan-Gantt',
        titleAm: activePlan
          ? `የ${activePlan.fiscalYearEc} ዓ.ም (ዙር ${activePlan.intakeRound}) ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን እና የጋንት ሪፖርት`
          : 'ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን እና ጋንት ሪፖርት',
        titleEn: activePlan
          ? `EC ${activePlan.fiscalYearEc} (Round ${activePlan.intakeRound}) Annual Recruitment Plan & Gantt Report`
          : 'Annual Recruitment Plan & Gantt Report',
        subtitleAm: activePlan
          ? `ጠቅላላ ግብ: ${activePlan.totalTarget.toLocaleString()} | ክልሎች: ${activePlan.regions.length}`
          : '',
        subtitleEn: activePlan
          ? `Total Target: ${activePlan.totalTarget.toLocaleString()} | Regions: ${activePlan.regions.length}`
          : '',
        headers:
          lang === 'am'
            ? ['ደረጃ / ክፍፍል', 'ክልል', 'ተግባር / ዞን', 'ኮታ', 'መጀመሪያ ወር', 'መጨረሻ ወር', 'ቆይታ (ወር)', 'ሩብ ዓመት', 'አፈጻጸም %', 'ሁኔታ']
            : ['Level', 'Region', 'Task / Zone', 'Quota', 'Start Month', 'End Month', 'Months', 'Quarter', 'Progress %', 'Status'],
        rows,
      };
    }

    if (activeTab === 'succession') {
      const personById = new Map(state.personnel.map((p) => [p.id, p]));
      return {
        filePrefix: 'ENDF-Leadership-Succession-Matrix',
        titleAm: 'የተተኪ አመራር እቅድ እና ዝግጁነት ሪፖርት',
        titleEn: 'Leadership Succession Matrix & Pipeline Dossier',
        subtitleAm: selectedCommandUnit ? `ክፍል: ${selectedCommandUnit.nameAm}` : 'ሁሉም የመከላከያ ዋና መደቦች',
        subtitleEn: selectedCommandUnit ? `Scope: ${selectedCommandUnit.nameEn}` : 'All Critical Defense Billets',
        headers:
          lang === 'am'
            ? ['የስራ መደብ', 'ክፍል', 'የሚፈለግ ማዕረግ', 'ወሳኝነት', 'አሁን ያለው ኃላፊ', 'ዋና ተተኪ', 'ዝግጁነት', 'የርክክብ ቀን (ዓ.ም)', 'ሁኔታ']
            : ['Billet', 'Unit', 'Required Rank', 'Criticality', 'Incumbent', 'Primary Successor', 'Readiness', 'Target Date (EC)', 'Status'],
        rows: filteredSuccessionPlans.map((s) => {
          const inc = s.incumbentPersonnelId ? personById.get(s.incumbentPersonnelId) : undefined;
          const pri = s.primarySuccessorId ? personById.get(s.primarySuccessorId) : undefined;
          return [
            lang === 'am' ? s.billetTitleAm : s.billetTitleEn,
            lang === 'am' ? s.unitNameAm : s.unitNameEn,
            lang === 'am' ? s.requiredRankAm : s.requiredRankEn,
            s.criticality,
            inc ? (lang === 'am' ? inc.fullNameAm : inc.fullNameEn) : t(lang, 'ክፍት መደብ', 'Vacant'),
            pri ? (lang === 'am' ? pri.fullNameAm : pri.fullNameEn) : t(lang, 'አልተመደበም', 'Unassigned'),
            s.readinessHorizon,
            formatDualDate(s.targetHandoverDate, lang),
            s.status,
          ];
        }),
      };
    }

    return {
      filePrefix: 'ENDF-Workforce-Establishment-Gap',
      titleAm: 'የሰው ኃይል ሙሌት እና የክፍተት ትንተና ሪፖርት',
      titleEn: 'Defense Establishment & Manpower Gap Analysis Report',
      subtitleAm: selectedCommandUnit ? `ክፍል: ${selectedCommandUnit.nameAm}` : 'ጠቅላይ መምሪያ እና ሁሉም ዕዞች',
      subtitleEn: selectedCommandUnit ? `Scope: ${selectedCommandUnit.nameEn}` : 'Directorate & All Commands',
      headers:
        lang === 'am'
          ? ['ኮድ', 'ክፍል / አደረጃጀት', 'ደረጃ', 'አዛዥ', 'የተፈቀደ', 'የተመደበ', 'ልዩነት', 'ሙሌት %']
          : ['Code', 'Formation / Unit', 'Level', 'Commander', 'Authorized', 'Actual', 'Variance', 'Fill Rate %'],
      rows: displayedOrgUnits.map(({ unit }) => {
        const pct = unit.authorizedCount > 0 ? Math.round((unit.actualCount / unit.authorizedCount) * 1000) / 10 : 0;
        const variance = unit.actualCount - unit.authorizedCount;
        return [
          unit.code,
          lang === 'am' ? unit.nameAm : unit.nameEn,
          unit.level,
          lang === 'am' ? unit.commanderAm : unit.commanderEn,
          unit.authorizedCount,
          unit.actualCount,
          variance >= 0 ? `+${variance}` : variance,
          `${pct}%`,
        ];
      }),
    };
  }, [
    activeTab,
    attritionRatePct,
    currentEcYear,
    displayedOrgUnits,
    filteredSuccessionPlans,
    forecastRows,
    horizonYears,
    lang,
    plannedAnnualIntake,
    selectedCommandUnit,
    state.personnel,
    state.recruitQuotaPlans,
  ]);

  const statusToneForPlan = (s: SuccessionPlanStatus): 'success' | 'warning' | 'danger' | 'neutral' => {
    if (s === 'Covered') return 'success';
    if (s === 'Handover In Progress') return 'neutral';
    if (s === 'At Risk') return 'warning';
    return 'danger';
  };

  const criticalityTone = (c: SuccessionCriticality): string => {
    if (c === 'Critical') return 'text-red-700 font-semibold';
    if (c === 'High') return 'text-amber-800 font-semibold';
    return 'text-slate-600 font-medium';
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="15"
        titleAm="የሰው ኃይል እቅድ፣ ትንበያ እና ተተኪ አመራር"
        titleEn="Workforce Planning, Forecasting & Leadership Succession"
        subtitleAm="የተፈቀደ እና የተመደበ ክፍተት ትንተና፣ የ1–5 ዓመት (ዓ.ም) የጡረታ እና የቅጥር ትንበያ፣ የተተኪ አመራር ዝግጁነት ማትሪክስ።"
        subtitleEn="Establishment gap analysis, multi-year EC retirement & intake forecasting, and transparent succession bench planning."
        lang={lang}
        action={<ReportExportToolbar report={activeReport} lang={lang} onExported={showToast} />}
      />

      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'የሰው ኃይል ሙሌት ምጣኔ', 'Manpower Fill Rate')}</span>
            <Users className="h-4 w-4 text-[#1B4332]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {establishmentTotals.fillRate}%
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              ({establishmentTotals.actual.toLocaleString()} / {establishmentTotals.authorized.toLocaleString()})
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
            {establishmentTotals.vacancies > 0
              ? t(
                  lang,
                  `ክፍት መደቦች: ${establishmentTotals.vacancies.toLocaleString()}`,
                  `Open Vacancies: ${establishmentTotals.vacancies.toLocaleString()}`
                )
              : t(lang, 'ሙሉ በሙሉ ተሸፍኗል', 'Fully Staffed')}
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'የ24 ወር የህግ ጡረታ አድማስ', '24-Mo Retirement Horizon')}</span>
            <CalendarClock className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {upcomingRetirementsCount}
            </span>
            <span className="text-xs text-slate-500">
              {t(lang, 'አባላት በቅርቡ ይለቃሉ', 'members approaching exit')}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
            {t(lang, 'ንቁ ስንብት መዝገቦች', 'Active discharge cases')}:{' '}
            {state.dischargeCases.filter((d) => d.status !== 'Transitioned to Veteran').length}
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'ለእድገት ብቁ አባላት (12 ወር)', 'Promotion-Eligible (≤12 Mo)')}</span>
            <TrendingUp className="h-4 w-4 text-[#1B4332]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {promotionEligibleCount}
            </span>
            <span className="text-xs text-slate-500">
              {t(lang, 'የማዕረግ መቆያ ያሟሉ', 'rank tenure qualified')}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
            {t(lang, 'በሂደት ላይ ያሉ እድገቶች', 'Active promo boards')}: {state.promotions.length}
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'የተተኪ አመራር ሽፋን', 'Succession Bench Coverage')}</span>
            <ShieldCheck className="h-4 w-4 text-[#1B4332]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {successionKpi.coveragePct}%
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              ({successionKpi.covered} / {successionKpi.total})
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums">
            {successionKpi.atRisk > 0 ? (
              <span className="text-amber-700 font-medium">
                {t(
                  lang,
                  `አስቸኳይ / ተተኪ የሌላቸው: ${successionKpi.atRisk}`,
                  `At Risk / Uncovered: ${successionKpi.atRisk}`
                )}
              </span>
            ) : (
              <span className="text-emerald-700 font-medium">
                {t(lang, 'ሁሉም ወሳኝ መደቦች ተተኪ አላቸው', 'All key billets covered')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Workspace Segmented Navigation + Global Command Scope + Primary Action */}
      <div className="border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('establishment')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'establishment'
                ? 'bg-[#1B4332] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>{t(lang, 'የሰው ኃይል ሙሌት እና ክፍተት', 'Establishment & Gap')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('forecast')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'forecast'
                ? 'bg-[#1B4332] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>{t(lang, 'የ1–5 ዓመት ትንበያ (ዓ.ም)', 'Multi-Year Forecast (EC)')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('succession')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'succession'
                ? 'bg-[#1B4332] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'የተተኪ አመራር እቅድ', 'Succession Matrix')} ({scopedSuccessionPlans.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('recruitPlan')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'recruitPlan'
                ? 'bg-[#1B4332] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span>
              {t(lang, 'ዓመታዊ የምልምል ቅጥር ፕላንና ጋንት', 'Annual Recruit Plan & Gantt')} (
              {(state.recruitQuotaPlans ?? []).length})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            <select
              value={selectedCommandId}
              onChange={(e) => setSelectedCommandId(e.target.value)}
              aria-label={t(lang, 'የዕዝ ወሰን ምርጫ', 'Command Scope')}
              className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="ALL">{t(lang, 'ሁሉም ዕዞች እና ዋና መምሪያ', 'All Commands & Directorate')}</option>
              {topFormations.map((u) => (
                <option key={u.id} value={u.id}>
                  [{u.code}] {lang === 'am' ? u.nameAm : u.nameEn}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => openCreatePlanModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t(lang, 'አዲስ የተተኪ እቅድ', 'New Succession Plan')}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: ESTABLISHMENT & MANPOWER GAP ANALYSIS */}
      {activeTab === 'establishment' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2/3: Hierarchical Unit Gap Table */}
            <div className="lg:col-span-2 border border-slate-200 bg-white">
              <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {selectedCommandUnit
                      ? t(
                          lang,
                          `የ${selectedCommandUnit.nameAm} ተዋረዳዊ መደብ ሙሌት እና ክፍተት`,
                          `${selectedCommandUnit.nameEn} Hierarchical Manning & Gap`
                        )
                      : t(lang, 'የዋና መምሪያ እና የዕዞች የሰው ኃይል ሙሌት ንፅፅር', 'Directorate & Command Manning Comparison')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      lang,
                      'ዝርዝር ኮሮች፣ ክፍለ ጦሮች እና ሬጅመንቶችን ለማየት ከላይ የዕዝ ወሰን ይምረጡ ወይም ረድፉን ይጫኑ።',
                      'Click any top command row or select a command scope above to drill into Corps, Divisions & Regiments.'
                    )}
                  </p>
                </div>
                {selectedCommandId !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCommandId('ALL')}
                    className="text-xs text-[#1B4332] font-medium hover:underline whitespace-nowrap shrink-0"
                  >
                    {t(lang, '← ወደ ሁሉም ዕዞች ተመለስ', '← Back to All Commands')}
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="px-3 py-2.5">{t(lang, 'ኮድ', 'Code')}</th>
                      <th className="px-3 py-2.5">{t(lang, 'ክፍል / አደረጃጀት', 'Formation / Unit')}</th>
                      <th className="px-3 py-2.5">{t(lang, 'ደረጃ', 'Level')}</th>
                      <th className="px-3 py-2.5 text-right">{t(lang, 'የተፈቀደ', 'Auth')}</th>
                      <th className="px-3 py-2.5 text-right">{t(lang, 'የተመደበ', 'Actual')}</th>
                      <th className="px-3 py-2.5 text-right">{t(lang, 'ልዩነት', 'Gap')}</th>
                      <th className="px-3 py-2.5 w-32">{t(lang, 'ሙሌት %', 'Fill %')}</th>
                      <th className="px-3 py-2.5 text-right">{t(lang, 'ድርጊት', 'Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {displayedOrgUnits.map(({ unit, depth }) => {
                      const pct =
                        unit.authorizedCount > 0
                          ? Math.round((unit.actualCount / unit.authorizedCount) * 1000) / 10
                          : 0;
                      const variance = unit.actualCount - unit.authorizedCount;
                      const isTopCommand = unit.level === 'Command' || unit.level === 'Directorate';
                      const canDrill = selectedCommandId === 'ALL' && isTopCommand;

                      return (
                        <tr
                          key={unit.id}
                          className={`hover:bg-slate-50 ${depth === 0 && selectedCommandId !== 'ALL' ? 'bg-emerald-50/30 font-medium' : ''}`}
                        >
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {unit.code}
                          </td>
                          <td className="px-3 py-2.5">
                            <div
                              className="flex items-center gap-1.5"
                              style={{ paddingLeft: `${Math.min(depth, 4) * 14}px` }}
                            >
                              {depth > 0 && <ChevronRight className="h-3 w-3 text-slate-400 shrink-0" />}
                              {canDrill ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedCommandId(unit.id)}
                                  className="text-left font-medium text-[#1B4332] hover:underline"
                                >
                                  {lang === 'am' ? unit.nameAm : unit.nameEn}
                                </button>
                              ) : (
                                <span className="text-slate-900">
                                  {lang === 'am' ? unit.nameAm : unit.nameEn}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{unit.level}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                            {unit.authorizedCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                            {unit.actualCount.toLocaleString()}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums font-medium ${
                              variance < 0
                                ? 'text-red-700'
                                : variance > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {variance > 0 ? `+${variance.toLocaleString()}` : variance.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 bg-slate-100">
                                <div
                                  className={`h-1.5 ${
                                    pct >= 95
                                      ? 'bg-[#1B4332]'
                                      : pct >= 75
                                      ? 'bg-amber-600'
                                      : 'bg-red-600'
                                  }`}
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-slate-700 w-10 text-right">
                                {pct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingUnitQuota({ unit, count: unit.authorizedCount })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 bg-white text-[11px] text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>{t(lang, 'መደብ አስተካክል', 'Quota')}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right 1/3: MOS Rank Bracket & Job Owner Mix + Actions */}
            <div className="space-y-4">
              <div className="border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t(lang, 'የMOS የስራ መደብ ስብጥር', 'MOS Establishment Composition')}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {mosBreakdown.totalBillets} {t(lang, 'መደቦች', 'billets')}
                  </span>
                </div>

                {mosBreakdown.totalQuota > 0 ? (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="bg-slate-50 border border-slate-200 p-3">
                        <div className="text-slate-500">{t(lang, 'ወታደራዊ (ወታደር)', 'Military Slots')}</div>
                        <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                          {mosBreakdown.militaryQuota.toLocaleString()}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {Math.round((mosBreakdown.militaryQuota / mosBreakdown.totalQuota) * 100)}%
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 p-3">
                        <div className="text-slate-500">{t(lang, 'ሲቪል/ወታ ጥምር', 'Civil/Mil Dual')}</div>
                        <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                          {mosBreakdown.civilMilQuota.toLocaleString()}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {Math.round((mosBreakdown.civilMilQuota / mosBreakdown.totalQuota) * 100)}%
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-200 text-xs">
                      <div className="font-semibold text-slate-700">
                        {t(lang, 'በማዕረግ እርከን የተፈቀደ ኮታ', 'Authorized Quota by Rank Tier')}
                      </div>
                      {(
                        [
                          {
                            key: 'General' as const,
                            am: 'ጄነራል መኮንኖች',
                            en: 'General Officers',
                          },
                          {
                            key: 'Senior' as const,
                            am: 'ከፍተኛ መኮንኖች (ሻለቃ–ኮሎኔል)',
                            en: 'Senior Officers (Maj–Col)',
                          },
                          {
                            key: 'Line' as const,
                            am: 'የመስመር መኮንኖች (ም/መ/አ–ሻምበል)',
                            en: 'Line Officers (2nd Lt–Capt)',
                          },
                          {
                            key: 'NCO' as const,
                            am: 'የበታች ሹሞች እና ወታደሮች',
                            en: 'NCOs & Enlisted',
                          },
                        ]
                      ).map((tier) => {
                        const val = mosBreakdown.byBracket[tier.key];
                        const pct =
                          mosBreakdown.totalQuota > 0
                            ? Math.round((val / mosBreakdown.totalQuota) * 100)
                            : 0;
                        return (
                          <div key={tier.key} className="space-y-1">
                            <div className="flex justify-between">
                              <span className="text-slate-700">{lang === 'am' ? tier.am : tier.en}</span>
                              <span className="font-mono tabular-nums text-slate-900 font-medium">
                                {val.toLocaleString()} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-100">
                              <div className="h-1.5 bg-[#1B4332]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    {t(
                      lang,
                      'ለዚህ ዕዝ የተናጠል MOS ዝርዝር ገና አልተጫነም፤ የ124 ማዕከላዊ ዕዝ ሙሉ MOS መረጃ ተካቷል።',
                      'Detailed MOS billets are not yet itemized for this formation; select 124 Central Command to inspect itemized MOS breakdown.'
                    )}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModule('organization')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <span>{t(lang, 'ሞጁል 02፡ አደረጃጀት ክፈት', 'Open M02 Organization')}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModule('recruitment')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <span>{t(lang, 'ሞጁል 03፡ ምልመላ ክፈት', 'Open M03 Recruitment')}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-YEAR ETHIOPIAN CALENDAR WORKFORCE FORECAST */}
      {activeTab === 'forecast' && (
        <div className="space-y-6">
          {/* Scenario Assumptions Bar */}
          <div className="border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#1B4332]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {t(
                    lang,
                    'የትንበያ ሁኔታዎች እና ግብዓቶች (በኢትዮጵያ የበጀት ዓመት ዓ.ም)',
                    'Forecasting Scenario Parameters (Ethiopian Fiscal Years EC)'
                  )}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHorizonYears(3)}
                  className={`px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    horizonYears === 3 ? 'bg-[#1B4332] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t(lang, '3 ዓመት', '3-Year Horizon')}
                </button>
                <button
                  type="button"
                  onClick={() => setHorizonYears(5)}
                  className={`px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    horizonYears === 5 ? 'bg-[#1B4332] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t(lang, '5 ዓመት', '5-Year Horizon')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">
                  {t(lang, 'ዓመታዊ የምልመላ ቅጥር ግብ', 'Planned Annual Enlistment Intake')}
                </span>
                <input
                  type="number"
                  min={0}
                  max={25000}
                  step={50}
                  value={plannedAnnualIntake}
                  onChange={(e) => setPlannedAnnualIntake(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full border border-slate-300 px-3 py-1.5 font-mono tabular-nums text-slate-900"
                />
                <span className="text-[11px] text-slate-500 block">
                  {t(
                    lang,
                    `ለመመደብ ዝግጁ እጩዎች: ${state.candidates.filter((c) => c.status !== 'Enlisted').length}`,
                    `Ready recruitment pipeline candidates: ${state.candidates.filter((c) => c.status !== 'Enlisted').length}`
                  )}
                </span>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">
                  {t(lang, 'ዓመታዊ ያልታቀደ መልቀቅ (%)', 'Expected Annual Attrition Rate (%)')}
                </span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  step={0.5}
                  value={attritionRatePct}
                  onChange={(e) =>
                    setAttritionRatePct(Math.min(15, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full border border-slate-300 px-3 py-1.5 font-mono tabular-nums text-slate-900"
                />
                <span className="text-[11px] text-slate-500 block">
                  {t(lang, 'ከህግ ጡረታ ውጭ ያለ መልቀቅ/ሞት/ስንብት ግምት', 'Excludes exact statutory retirements below')}
                </span>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">
                  {t(lang, 'ዓመታዊ የመደብ እድገት (%)', 'Annual Establishment Growth (%)')}
                </span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  value={growthRatePct}
                  onChange={(e) =>
                    setGrowthRatePct(Math.min(10, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full border border-slate-300 px-3 py-1.5 font-mono tabular-nums text-slate-900"
                />
                <span className="text-[11px] text-slate-500 block">
                  {t(lang, 'አዲስ ክፍሎች እና MOS መስፋፋት', 'New unit & MOS expansion allowance')}
                </span>
              </label>
            </div>
          </div>

          {/* Projection Visualization & Table */}
          <div className="border border-slate-200 bg-white">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {t(
                  lang,
                  `የ${currentEcYear}–${currentEcYear + horizonYears - 1} ዓ.ም የሰው ኃይል ሙሌት ትንበያ`,
                  `${currentEcYear}–${currentEcYear + horizonYears - 1} EC Headcount vs Authorized Projection`
                )}
              </h3>
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-2 bg-slate-300" />
                  {t(lang, 'የተፈቀደ መደብ', 'Authorized')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-2 bg-[#1B4332]" />
                  {t(lang, 'የሚጠበቅ ኃይል', 'Projected Strength')}
                </span>
              </div>
            </div>

            {/* Clean Visual Horizontal Bars per EC Fiscal Year */}
            <div className="p-4 border-b border-slate-200 space-y-3">
              {(() => {
                const maxScale = Math.max(
                  1,
                  ...forecastRows.map((r) => Math.max(r.projectedAuthorized, r.endingStrength))
                );
                return forecastRows.map((row) => {
                  const authW = Math.round((row.projectedAuthorized / maxScale) * 100);
                  const strW = Math.round((row.endingStrength / maxScale) * 100);
                  return (
                    <div key={row.fiscalYearEc} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <div className="col-span-3 sm:col-span-2 font-mono tabular-nums font-semibold text-slate-900">
                        {row.fiscalYearEc} {t(lang, 'ዓ.ም', 'EC')}
                      </div>
                      <div className="col-span-6 sm:col-span-8 space-y-1">
                        <div className="h-2 bg-slate-100 w-full">
                          <div className="h-2 bg-slate-300" style={{ width: `${authW}%` }} />
                        </div>
                        <div className="h-2.5 bg-slate-100 w-full">
                          <div
                            className={`h-2.5 ${
                              row.fillRatePct >= 96
                                ? 'bg-[#1B4332]'
                                : row.fillRatePct >= 85
                                ? 'bg-amber-600'
                                : 'bg-red-600'
                            }`}
                            style={{ width: `${strW}%` }}
                          />
                        </div>
                      </div>
                      <div className="col-span-3 sm:col-span-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{row.fillRatePct}%</div>
                        <div className="text-[11px] text-slate-500">
                          {row.deficit >= 0 ? `+${row.deficit.toLocaleString()}` : row.deficit.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="px-3 py-2.5">{t(lang, 'በጀት ዓመት', 'EC FY')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'መነሻ ኃይል', 'Start')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'የተፈቀደ', 'Authorized')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'የህግ ጡረታ', 'Retirements')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'መልቀቅ', 'Attrition')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'ቅጥር', 'Intake')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'የተጣራ ለውጥ', 'Net Delta')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'ዓመት መጨረሻ', 'Projected')}</th>
                    <th className="px-3 py-2.5 text-right">{t(lang, 'ሙሌት %', 'Fill %')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {forecastRows.map((row) => (
                    <tr key={row.fiscalYearEc} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {row.fiscalYearEc} {t(lang, 'ዓ.ም', 'EC')}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-700">{row.startingStrength.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-slate-900">{row.projectedAuthorized.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-amber-700">-{row.statutoryRetirements}</td>
                      <td className="px-3 py-2 text-right text-red-700">-{row.estimatedAttrition.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">+{row.plannedIntake.toLocaleString()}</td>
                      <td
                        className={`px-3 py-2 text-right font-semibold ${
                          row.netChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {row.netChange >= 0 ? `+${row.netChange.toLocaleString()}` : row.netChange.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {row.endingStrength.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">{row.fillRatePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Two Real-Data Supporting Pipelines: Statutory Retirement Horizon + Rank Promotion Eligibility */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Statutory Retirement Horizon */}
            <div className="border border-slate-200 bg-white">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t(lang, 'የህግ ጡረታ እና የስንብት መውጫ አድማስ', 'Statutory Retirement & Exit Horizon')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      lang,
                      'በመከላከያ አዋጅ የማዕረግ የጡረታ ዕድሜ (45–60) መሠረት የሚወጣ ቅደም ተከተል',
                      'Ordered by earliest mandatory ENDF retirement date (ages 45–60 by rank)'
                    )}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="px-3 py-2">{t(lang, 'አባል / ማዕረግ', 'Member / Rank')}</th>
                      <th className="px-3 py-2">{t(lang, 'ዕድሜ / ገደብ', 'Age / Cap')}</th>
                      <th className="px-3 py-2">{t(lang, 'መውጫ ቀን (ዓ.ም)', 'Exit Date (EC)')}</th>
                      <th className="px-3 py-2 text-right">{t(lang, 'ተተኪ እቅድ', 'Succession')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {retirementRoster.map((item) => {
                      const coveredPlan = successionPlans.find(
                        (s) => s.incumbentPersonnelId === item.member.id
                      );
                      return (
                        <tr key={item.member.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">
                              {lang === 'am' ? item.member.fullNameAm : item.member.fullNameEn}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {lang === 'am' ? item.member.positionAm : item.member.positionEn}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {item.statutory.currentAge.years} / {item.statutory.rule.retirementAge}{' '}
                            {t(lang, 'ዓመት', 'yr')}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="font-mono tabular-nums text-slate-900">
                              {formatDualDate(item.effectiveRetDateIso, lang)}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums">
                              {item.within24Months ? (
                                <span className="text-amber-700 font-medium">
                                  {item.monthsRemaining === 0
                                    ? t(lang, 'ጊዜው ደርሷል', 'Due Now')
                                    : t(lang, `${item.monthsRemaining} ወር ቀርቷል`, `${item.monthsRemaining} mo left`)}
                                </span>
                              ) : (
                                <span className="text-slate-500">
                                  {item.statutory.remaining.years} {t(lang, 'ዓመት', 'yrs')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {coveredPlan ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('succession');
                                  openEditPlanModal(coveredPlan);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-emerald-300 bg-emerald-50 text-emerald-800 font-medium whitespace-nowrap shrink-0"
                              >
                                <Check className="h-3 w-3" />
                                <span>{t(lang, 'ተሸፍኗል', 'Planned')}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  openCreatePlanModal({
                                    unitId: item.member.unitId,
                                    incumbentPersonnelId: item.member.id,
                                    billetAm: item.member.positionAm,
                                    billetEn: item.member.positionEn,
                                    requiredRankCode: item.statutory.rule.code,
                                    targetDateIso: item.effectiveRetDateIso,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                              >
                                <Plus className="h-3 w-3" />
                                <span>{t(lang, 'ተተኪ ፍጠር', 'Plan')}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Rank Tenure & Promotion Pipeline */}
            <div className="border border-slate-200 bg-white">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t(lang, 'የማዕረግ መቆያ ጊዜ እና እድገት መስመር', 'Rank Tenure & Promotion Pipeline')}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t(
                      lang,
                      'ከትልቁ ማዕረግ ወደ ታች የተደረደረ (3/2/2/4/5/4/4 ዓመት መቆያ ህግ)',
                      'Sorted senior rank to junior against statutory 3/2/2/4/5/4/4 yr tenure rules'
                    )}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="px-3 py-2">{t(lang, 'አባል / አሁን ማዕረግ', 'Member / Rank')}</th>
                      <th className="px-3 py-2">{t(lang, 'የመቆያ ጊዜ', 'Time-in-Grade')}</th>
                      <th className="px-3 py-2">{t(lang, 'ቀጣይ ማዕረግ', 'Next Rank')}</th>
                      <th className="px-3 py-2">{t(lang, 'ግምገማ / ሁኔታ', 'Status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {promotionPipeline.map(({ member, tenure, activePromo }) => (
                      <tr key={member.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">
                            {lang === 'am' ? member.fullNameAm : member.fullNameEn}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {lang === 'am' ? member.rankAm : member.rankEn}
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {tenure.elapsed.years}
                          {t(lang, 'ዓ', 'y')} {tenure.elapsed.months}
                          {t(lang, 'ወ', 'm')}
                          {tenure.requiredYears ? ` / ${tenure.requiredYears}${t(lang, 'ዓ', 'y')}` : ''}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-800">
                          {tenure.nextRank
                            ? lang === 'am'
                              ? tenure.nextRank.fullAm
                              : tenure.nextRank.rankEn
                            : '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {activePromo ? (
                            <StatusText tone="neutral" label={activePromo.stage} />
                          ) : tenure.isTenureMet ? (
                            <StatusText
                              tone="success"
                              label={t(lang, 'መቆያ አሟልቷል', 'Tenure Met')}
                            />
                          ) : tenure.remaining ? (
                            <span className="font-mono tabular-nums text-slate-600">
                              +{tenure.remaining.years}
                              {t(lang, 'ዓ', 'y')} {tenure.remaining.months}
                              {t(lang, 'ወ', 'm')}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEADERSHIP SUCCESSION MATRIX */}
      {activeTab === 'succession' && (
        <div className="space-y-4">
          {/* Filter & Search Bar */}
          <div className="border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sucSearch}
                onChange={(e) => setSucSearch(e.target.value)}
                placeholder={t(
                  lang,
                  'በመደብ፣ በክፍል፣ በኃላፊ ወይም በተተኪ ስም ፈልግ...',
                  'Search by billet, unit, incumbent, or successor...'
                )}
                className="w-full border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={sucCriticalityFilter}
                onChange={(e) => setSucCriticalityFilter(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም ወሳኝነት', 'All Criticality')}</option>
                {CRITICALITY_OPTIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {lang === 'am' ? c.am : c.en}
                  </option>
                ))}
              </select>

              <select
                value={sucStatusFilter}
                onChange={(e) => setSucStatusFilter(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም ሁኔታ', 'All Statuses')}</option>
                {PLAN_STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {lang === 'am' ? s.am : s.en}
                  </option>
                ))}
              </select>

              <select
                value={sucSortBy}
                onChange={(e) => setSucSortBy(e.target.value as 'rank' | 'targetDate')}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800"
              >
                <option value="rank">{t(lang, 'ቅደም ተከተል፡ በማዕረግ (ከላይ ወደ ታች)', 'Sort: Senior Rank First')}</option>
                <option value="targetDate">{t(lang, 'ቅደም ተከተል፡ በርክክብ ቀን', 'Sort: Earliest Target Date')}</option>
              </select>
            </div>
          </div>

          {/* Succession Matrix Table */}
          <div className="border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="px-3 py-2.5">{t(lang, 'ወሳኝ የስራ መደብ እና ክፍል', 'Key Billet & Formation')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'አሁን ያለው ኃላፊ / ጡረታ', 'Incumbent & Horizon')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'ዋና ተተኪ እና የ4-ነጥብ ማረጋገጫ', 'Primary Successor & 4-Criteria Audit')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'ተጠባባቂ / ርክክብ ቀን (ዓ.ም)', 'Backup & Target (EC)')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'ሁኔታ', 'Status')}</th>
                  <th className="px-3 py-2.5 text-right">{t(lang, 'ድርጊት', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSuccessionPlans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      {t(
                        lang,
                        'በዚህ ማጣሪያ የተመዘገበ የተተኪ አመራር እቅድ የለም።',
                        'No succession plans match the current filters.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredSuccessionPlans.map((plan) => {
                    const incumbent = plan.incumbentPersonnelId
                      ? state.personnel.find((p) => p.id === plan.incumbentPersonnelId)
                      : undefined;
                    const primary = plan.primarySuccessorId
                      ? state.personnel.find((p) => p.id === plan.primarySuccessorId)
                      : undefined;
                    const secondary = plan.secondarySuccessorId
                      ? state.personnel.find((p) => p.id === plan.secondarySuccessorId)
                      : undefined;

                    const incRetirement = incumbent
                      ? calculateStatutoryRetirement({
                          birthDateIso: incumbent.birthDate,
                          oathDateIso: incumbent.serviceStartDate,
                          rankAm: incumbent.rankAm,
                          rankEn: incumbent.rankEn,
                          rankCode: incumbent.rankCode,
                          asOfDateIso: todayIso,
                        })
                      : null;

                    const primaryAudit = primary
                      ? evaluateSuccessorReadiness(
                          primary,
                          plan.requiredRankCode,
                          plan.requiredClearance
                        )
                      : null;

                    return (
                      <tr key={plan.id} className="hover:bg-slate-50 align-top">
                        {/* Billet & Unit */}
                        <td className="px-3 py-3 max-w-[260px]">
                          <div className="font-semibold text-slate-900">
                            {lang === 'am' ? plan.billetTitleAm : plan.billetTitleEn}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {lang === 'am' ? plan.unitNameAm : plan.unitNameEn}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className="font-mono text-slate-700">
                              {t(lang, 'ማዕረግ', 'Rank')}:{' '}
                              <strong className="font-sans">
                                {lang === 'am' ? plan.requiredRankAm : plan.requiredRankEn}
                              </strong>
                            </span>
                            <span className="text-slate-600">
                              {t(lang, 'ደህንነት', 'Clearance')}: {plan.requiredClearance}
                            </span>
                            <span className={criticalityTone(plan.criticality)}>
                              {plan.criticality}
                            </span>
                          </div>
                        </td>

                        {/* Incumbent & Retirement Countdown */}
                        <td className="px-3 py-3 min-w-[200px]">
                          {incumbent ? (
                            <div className="flex items-start gap-2.5">
                              <PortraitAvatar
                                src={incumbent.photoUrl}
                                alt={incumbent.fullNameEn}
                                size="sm"
                              />
                              <div>
                                <div className="font-medium text-slate-900">
                                  {lang === 'am' ? incumbent.fullNameAm : incumbent.fullNameEn}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {incumbent.militaryId} · {incumbent.latestAppraisalScore}%
                                </div>
                                {incRetirement && (
                                  <div className="mt-1 text-[11px] font-mono tabular-nums">
                                    {incRetirement.isDueOrOverdue || incRetirement.isDueWithinTwoYears ? (
                                      <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                        {t(lang, 'ጡረታ', 'Retires')}:{' '}
                                        {formatDualDate(incRetirement.retirementDateIso, lang)}
                                      </span>
                                    ) : (
                                      <span className="text-slate-500">
                                        {t(lang, 'ጡረታ', 'Retires')}:{' '}
                                        {formatDualDate(incRetirement.retirementDateIso, lang)}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="text-slate-500 italic">
                              {t(lang, 'አሁን ክፍት የስራ መደብ', 'Currently Vacant Billet')}
                            </div>
                          )}
                        </td>

                        {/* Primary Successor & 4-Criteria Audit */}
                        <td className="px-3 py-3 min-w-[250px]">
                          {primary && primaryAudit ? (
                            <div className="space-y-2">
                              <div className="flex items-start gap-2.5">
                                <PortraitAvatar
                                  src={primary.photoUrl}
                                  alt={primary.fullNameEn}
                                  size="sm"
                                />
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {lang === 'am' ? primary.fullNameAm : primary.fullNameEn}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {lang === 'am' ? primary.rankAm : primary.rankEn} ·{' '}
                                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                                      {primaryAudit.metCount}/{primaryAudit.totalChecks}{' '}
                                      {t(lang, 'መስፈርት', 'checks')}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    primaryAudit.appraisalMet ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {primaryAudit.appraisalMet ? (
                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                  )}
                                  {t(lang, 'ግምገማ', 'Eval')}: {primaryAudit.appraisalScore}%
                                </span>

                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    primaryAudit.tenureOrRankMet ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {primaryAudit.tenureOrRankMet ? (
                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                  )}
                                  {lang === 'am'
                                    ? primaryAudit.tenureDetailAm
                                    : primaryAudit.tenureDetailEn}
                                </span>

                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    primaryAudit.trainingMet ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {primaryAudit.trainingMet ? (
                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                  )}
                                  {t(lang, 'ስልጠና', 'Training')}: {primaryAudit.trainingCount}
                                </span>

                                <span
                                  className={`inline-flex items-center gap-1 ${
                                    primaryAudit.clearanceMet ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  {primaryAudit.clearanceMet ? (
                                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                  )}
                                  {primaryAudit.memberClearance}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="text-red-700 font-medium inline-flex items-center gap-1">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span>{t(lang, 'ዋና ተተኪ አልተመደበም', 'No Primary Successor')}</span>
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => openEditPlanModal(plan)}
                                  className="text-[11px] font-medium text-[#1B4332] hover:underline"
                                >
                                  {t(lang, '+ ከብቁ አባላት መርጠው ይመድቡ', '+ Assign from Candidate Bench')}
                                </button>
                              </div>
                            </div>
                          )}
                        </td>

                        {/* Backup & Horizon */}
                        <td className="px-3 py-3 min-w-[180px]">
                          <div className="text-slate-900 font-medium">
                            {secondary
                              ? `${t(lang, 'ተጠባባቂ', 'Backup')}: ${
                                  lang === 'am' ? secondary.fullNameAm : secondary.fullNameEn
                                }`
                              : t(lang, 'ተጠባባቂ፡ አልተመደበም', 'Backup: None')}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-1">
                            {t(lang, 'ዝግጁነት', 'Horizon')}:{' '}
                            {lang === 'am'
                              ? HORIZON_OPTIONS.find((h) => h.value === plan.readinessHorizon)?.am ??
                                plan.readinessHorizon
                              : plan.readinessHorizon}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                            {t(lang, 'ርክክብ', 'Target')}: {formatDualDate(plan.targetHandoverDate, lang)}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusText
                            tone={statusToneForPlan(plan.status)}
                            label={
                              lang === 'am'
                                ? PLAN_STATUS_OPTIONS.find((s) => s.value === plan.status)?.am ??
                                  plan.status
                                : plan.status
                            }
                          />
                        </td>

                        {/* Actions */}
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditPlanModal(plan)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 bg-white text-[11px] text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>{t(lang, 'አርም', 'Edit')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSuccessionPlan(plan.id)}
                              aria-label={t(lang, 'ሰርዝ', 'Delete')}
                              className="inline-flex items-center p-1 border border-slate-300 bg-white text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: ANNUAL RECRUITMENT & ENLISTMENT PLAN (REGION -> ZONE + GANTT CHART) */}
      {activeTab === 'recruitPlan' && (
        <RecruitQuotaPlanPanel
          plans={state.recruitQuotaPlans ?? []}
          candidates={state.candidates}
          lang={lang}
          onCreatePlan={createRecruitQuotaPlan}
          onUpdatePlan={updateRecruitQuotaPlan}
          onDeletePlan={deleteRecruitQuotaPlan}
          onExported={showToast}
        />
      )}

      {/* INLINE QUOTA ADJUSTMENT MODAL (ESTABLISHMENT TAB) */}
      {editingUnitQuota && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateOrgEstablishment(editingUnitQuota.unit.id, Math.max(0, editingUnitQuota.count));
              setEditingUnitQuota(null);
            }}
            className="bg-white border border-slate-300 shadow-lg w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-sm font-semibold text-slate-900">
                {t(lang, 'የክፍል የተፈቀደ የሰው ኃይል መደብ ማስተካከያ', 'Adjust Unit Authorized Establishment')}
              </h4>
              <button
                type="button"
                onClick={() => setEditingUnitQuota(null)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-xs text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">
                [{editingUnitQuota.unit.code}]{' '}
                {lang === 'am' ? editingUnitQuota.unit.nameAm : editingUnitQuota.unit.nameEn}
              </div>
              <div className="font-mono tabular-nums text-slate-500">
                {t(lang, 'አሁን የተመደበ', 'Current Actual')}: {editingUnitQuota.unit.actualCount.toLocaleString()}
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">
                {t(lang, 'አዲስ የተፈቀደ መደብ ብዛት', 'New Authorized Quota')}
              </span>
              <input
                type="number"
                min={0}
                value={editingUnitQuota.count}
                onChange={(e) =>
                  setEditingUnitQuota({
                    ...editingUnitQuota,
                    count: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full border border-slate-300 px-3 py-2 font-mono tabular-nums text-sm text-slate-900"
                required
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUnitQuota(null)}
                className="px-3 py-1.5 text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
              >
                {t(lang, 'አስቀምጥ', 'Save Quota')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE / EDIT SUCCESSION PLAN + INTERNAL CANDIDATE BENCH MODAL */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 flex items-start justify-center">
          <div className="bg-white border border-slate-300 shadow-xl w-full max-w-5xl my-6">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingPlan
                    ? t(lang, 'የተተኪ አመራር እቅድ ማሻሻያ', 'Edit Leadership Succession Plan')
                    : t(lang, 'አዲስ የተተኪ አመራር እቅድ መፍጠሪያ', 'Create Leadership Succession Plan')}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    lang,
                    'በቀኝ በኩል ያለውን ብቁ አባላት ዝርዝር (Candidate Bench) በመጠቀም ዋና እና ተጠባባቂ ተተኪ በቀጥታ መምረጥ ይችላሉ።',
                    'Assign primary & backup successors directly using the live 4-criteria candidate bench panel on the right.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 7 Cols: Plan Form */}
              <form onSubmit={handleSavePlan} className="lg:col-span-7 p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="font-medium text-slate-700">{t(lang, 'ክፍል / አደረጃጀት', 'Formation / Unit')}</span>
                    <select
                      value={formUnitId}
                      onChange={(e) => {
                        setFormUnitId(e.target.value);
                        setFormPositionId('');
                      }}
                      className="w-full border border-slate-300 px-2.5 py-2 text-slate-900 bg-white"
                      required
                    >
                      {state.orgUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          [{u.code}] {lang === 'am' ? u.nameAm : u.nameEn}
                        </option>
                      ))}
                    </select>
                  </label>

                  {modalUnitMosPositions.length > 0 && (
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="font-medium text-slate-700">
                        {t(lang, 'ከMOS የስራ መደብ ይምረጡ (አማራጭ)', 'Quick-Pick MOS Position (Optional)')}
                      </span>
                      <select
                        value={formPositionId}
                        onChange={(e) => {
                          const posId = e.target.value;
                          setFormPositionId(posId);
                          const pos = modalUnitMosPositions.find((p) => p.id === posId);
                          if (pos) {
                            setFormBilletAm(pos.jobTitleNameAm);
                            setFormBilletEn(pos.jobTitleNameAm);
                            const rankRule = resolveRankRetirementRule(pos.militaryRankTo || pos.militaryRankFrom);
                            setFormRequiredRankCode(rankRule.code);
                          }
                        }}
                        className="w-full border border-slate-300 px-2.5 py-2 text-slate-900 bg-white"
                      >
                        <option value="">{t(lang, '— በእጅ ይጻፉ ወይም MOS ይምረጡ —', '— Manual or select MOS billet —')}</option>
                        {modalUnitMosPositions.map((pos) => (
                          <option key={pos.id} value={pos.id}>
                            [{pos.jobTitleCode}] {pos.jobTitleNameAm} ({pos.militaryRankFrom}–{pos.militaryRankTo})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'የስራ መደብ ስም (አማርኛ) *', 'Billet Title (Amharic) *')}
                    </span>
                    <input
                      type="text"
                      value={formBilletAm}
                      onChange={(e) => setFormBilletAm(e.target.value)}
                      required
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'የስራ መደብ ስም (English)', 'Billet Title (English)')}
                    </span>
                    <input
                      type="text"
                      value={formBilletEn}
                      onChange={(e) => setFormBilletEn(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'የሚፈለግ ማዕረግ', 'Required Rank')}</span>
                    <select
                      value={formRequiredRankCode}
                      onChange={(e) => setFormRequiredRankCode(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      {ENDF_RANK_RETIREMENT_RULES.slice()
                        .reverse()
                        .map((r) => (
                          <option key={r.code} value={r.code}>
                            {lang === 'am' ? r.fullAm : r.rankEn} ({r.code})
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'የሚፈለግ የደህንነት ደረጃ', 'Required Clearance')}
                    </span>
                    <select
                      value={formRequiredClearance}
                      onChange={(e) => setFormRequiredClearance(e.target.value as ClearanceLevel)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      {CLEARANCE_LEVELS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'ወሳኝነት', 'Criticality')}</span>
                    <select
                      value={formCriticality}
                      onChange={(e) => setFormCriticality(e.target.value as SuccessionCriticality)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      {CRITICALITY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {lang === 'am' ? c.am : c.en}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'አሁን ያለው ኃላፊ', 'Current Incumbent')}</span>
                    <select
                      value={formIncumbentId}
                      onChange={(e) => setFormIncumbentId(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      <option value="">{t(lang, '— ክፍት መደብ —', '— Vacant Billet —')}</option>
                      {activePersonnel.map((p) => (
                        <option key={p.id} value={p.id}>
                          {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({p.militaryId})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'ዋና ተተኪ', 'Primary Successor')}</span>
                    <select
                      value={formPrimaryId}
                      onChange={(e) => setFormPrimaryId(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      <option value="">{t(lang, '— አልተመደበም —', '— Unassigned —')}</option>
                      {activePersonnel
                        .filter((p) => p.id !== formIncumbentId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'ተጠባባቂ ተተኪ', 'Secondary / Backup')}</span>
                    <select
                      value={formSecondaryId}
                      onChange={(e) => setFormSecondaryId(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      <option value="">{t(lang, '— የለም —', '— None —')}</option>
                      {activePersonnel
                        .filter((p) => p.id !== formIncumbentId && p.id !== formPrimaryId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'የዝግጁነት አድማስ', 'Readiness Horizon')}</span>
                    <select
                      value={formHorizon}
                      onChange={(e) => setFormHorizon(e.target.value as SuccessionReadinessHorizon)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      {HORIZON_OPTIONS.map((h) => (
                        <option key={h.value} value={h.value}>
                          {lang === 'am' ? h.am : h.en}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">{t(lang, 'የእቅድ ሁኔታ', 'Plan Status')}</span>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as SuccessionPlanStatus)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
                    >
                      {PLAN_STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {lang === 'am' ? s.am : s.en}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="sm:col-span-2 space-y-1">
                    <span className="font-medium text-slate-700 block">
                      {t(lang, 'የታቀደ የርክክብ ቀን (ዓ.ም)', 'Target Handover Date (EC)')}
                    </span>
                    <EthiopianDateInput
                      valueIso={formTargetDate}
                      onChangeIso={setFormTargetDate}
                      lang={lang}
                    />
                  </div>

                  <label className="block space-y-1 sm:col-span-2">
                    <span className="font-medium text-slate-700">
                      {t(lang, 'የተተኪ የስልጠና እና የዝግጅት እቅድ', 'Development & Handover Plan Notes')}
                    </span>
                    <textarea
                      rows={2}
                      value={lang === 'am' ? formPlanAm : formPlanEn}
                      onChange={(e) =>
                        lang === 'am' ? setFormPlanAm(e.target.value) : setFormPlanEn(e.target.value)
                      }
                      placeholder={t(
                        lang,
                        'የሚያስፈልጉ ስልጠናዎች፣ የማዕረግ እድገት እና የርክክብ ጊዜ ማብራሪያ...',
                        'Required courses, promotion board milestones, or shadowing notes...'
                      )}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(false)}
                    className="px-3 py-1.5 text-xs border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    {t(lang, 'ሰርዝ', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
                  >
                    {editingPlan
                      ? t(lang, 'ለውጡን አስቀምጥ', 'Update Succession Plan')
                      : t(lang, 'እቅዱን መዝግብ', 'Create Succession Plan')}
                  </button>
                </div>
              </form>

              {/* Right 5 Cols: Transparent Internal Candidate Bench */}
              <div className="lg:col-span-5 p-5 bg-slate-50/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4 text-[#1B4332]" />
                    <h4 className="text-xs font-semibold text-slate-900">
                      {t(lang, 'ብቁ የውስጥ ተተኪ ዕጩዎች (Bench)', 'Eligible Internal Candidate Bench')}
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {benchRecommendations.length} {t(lang, 'አባላት', 'members')}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {benchRecommendations.map(({ member, audit }) => {
                    const isPrimary = formPrimaryId === member.id;
                    const isSecondary = formSecondaryId === member.id;
                    return (
                      <div
                        key={member.id}
                        className={`border p-3 bg-white space-y-2 text-xs ${
                          isPrimary
                            ? 'border-[#1B4332]'
                            : isSecondary
                            ? 'border-blue-400'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <PortraitAvatar src={member.photoUrl} alt={member.fullNameEn} size="sm" />
                            <div>
                              <div className="font-semibold text-slate-900">
                                {lang === 'am' ? member.fullNameAm : member.fullNameEn}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {lang === 'am' ? member.rankAm : member.rankEn} ·{' '}
                                {lang === 'am' ? member.unitNameAm : member.unitNameEn}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                            {audit.metCount}/4
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                          <span className={audit.appraisalMet ? 'text-emerald-700' : 'text-amber-700'}>
                            {audit.appraisalMet ? '✓' : '!'} {t(lang, 'ግምገማ', 'Eval')}: {audit.appraisalScore}%
                          </span>
                          <span className={audit.clearanceMet ? 'text-emerald-700' : 'text-red-700'}>
                            {audit.clearanceMet ? '✓' : '✕'} {audit.memberClearance}
                          </span>
                          <span className={audit.tenureOrRankMet ? 'text-emerald-700' : 'text-amber-700'}>
                            {audit.tenureOrRankMet ? '✓' : '!'}{' '}
                            {lang === 'am' ? audit.tenureDetailAm : audit.tenureDetailEn}
                          </span>
                          <span className={audit.trainingMet ? 'text-emerald-700' : 'text-amber-700'}>
                            {audit.trainingMet ? '✓' : '!'} {t(lang, 'ስልጠና', 'Training')}:{' '}
                            {audit.trainingCount}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFormPrimaryId(member.id);
                              if (formSecondaryId === member.id) setFormSecondaryId('');
                              if (formStatus === 'Vacant Pipeline') setFormStatus('Covered');
                            }}
                            className={`flex-1 py-1 text-[11px] font-medium border whitespace-nowrap shrink-0 ${
                              isPrimary
                                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {isPrimary
                              ? t(lang, 'ዋና ተተኪ (ተመርጧል)', 'Primary (Selected)')
                              : t(lang, 'ዋና ተተኪ አድርግ', 'Set Primary')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormSecondaryId(member.id);
                              if (formPrimaryId === member.id) setFormPrimaryId('');
                            }}
                            className={`flex-1 py-1 text-[11px] font-medium border whitespace-nowrap shrink-0 ${
                              isSecondary
                                ? 'bg-blue-800 text-white border-blue-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {isSecondary
                              ? t(lang, 'ተጠባባቂ (ተመርጧል)', 'Backup (Selected)')
                              : t(lang, 'ተጠባባቂ አድርግ', 'Set Backup')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
