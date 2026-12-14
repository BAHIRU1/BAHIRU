import {
  ETHIOPIA_ADMIN_DIVISIONS,
  REGION_SHORT_CODES,
} from './ethiopiaLocations';
import {
  Language,
  RecruitGanttPhase,
  RecruitQuotaPlan,
  RecruitRegionAllocation,
  RecruitZoneAllocation,
} from '../types/erp';

export const ALL_TRAINING_CENTER_IDS = [
  'trn-hurso',
  'trn-tolay',
  'trn-bir-sheleko',
  'trn-blate',
] as const;

export const ETHIOPIAN_MONTHS = [
  { index: 1, am: 'መስከረም', shortAm: 'መስከ', en: 'Meskerem', shortEn: 'Mes', quarter: 'Q1' as const },
  { index: 2, am: 'ጥቅምት', shortAm: 'ጥቅም', en: 'Tikimt', shortEn: 'Tik', quarter: 'Q1' as const },
  { index: 3, am: 'ህዳር', shortAm: 'ህዳር', en: 'Hidar', shortEn: 'Hid', quarter: 'Q1' as const },
  { index: 4, am: 'ታህሳስ', shortAm: 'ታህሳ', en: 'Tahsas', shortEn: 'Tah', quarter: 'Q2' as const },
  { index: 5, am: 'ጥር', shortAm: 'ጥር', en: 'Tir', shortEn: 'Tir', quarter: 'Q2' as const },
  { index: 6, am: 'የካቲት', shortAm: 'የካቲ', en: 'Yekatit', shortEn: 'Yek', quarter: 'Q2' as const },
  { index: 7, am: 'መጋቢት', shortAm: 'መጋቢ', en: 'Megabit', shortEn: 'Meg', quarter: 'Q3' as const },
  { index: 8, am: 'ሚያዝያ', shortAm: 'ሚያዝ', en: 'Miazia', shortEn: 'Mia', quarter: 'Q3' as const },
  { index: 9, am: 'ግንቦት', shortAm: 'ግንቦ', en: 'Ginbot', shortEn: 'Gin', quarter: 'Q3' as const },
  { index: 10, am: 'ሰኔ', shortAm: 'ሰኔ', en: 'Sene', shortEn: 'Sen', quarter: 'Q4' as const },
  { index: 11, am: 'ሐምሌ', shortAm: 'ሐምሌ', en: 'Hamle', shortEn: 'Ham', quarter: 'Q4' as const },
  { index: 12, am: 'ነሐሴ', shortAm: 'ነሐሴ', en: 'Nehase', shortEn: 'Neh', quarter: 'Q4' as const },
  { index: 13, am: 'ጳጉሜ', shortAm: 'ጳጉሜ', en: 'Pagume', shortEn: 'Pag', quarter: 'Q4' as const },
] as const;

export function getEthiopicMonthLabel(monthIndex: number, lang: Language, short = false): string {
  const safe = Math.max(1, Math.min(13, Math.round(monthIndex || 1)));
  const entry = ETHIOPIAN_MONTHS[safe - 1];
  if (!entry) return String(safe);
  if (lang === 'am') return short ? entry.shortAm : entry.am;
  return short ? entry.shortEn : entry.en;
}

export function getQuarterForMonth(monthIndex: number): 'Q1' | 'Q2' | 'Q3' | 'Q4' {
  const safe = Math.max(1, Math.min(13, Math.round(monthIndex || 1)));
  return ETHIOPIAN_MONTHS[safe - 1]?.quarter ?? 'Q1';
}

/**
 * Default regional demographic & ENDF command-catchment share weights (%)
 * covering all 14 regions/chartered city administrations of Ethiopia.
 */
export const DEFAULT_REGION_SHARE_WEIGHTS: Record<string, number> = {
  'reg-oromia': 28,
  'reg-amhara': 22,
  'reg-south-ethiopia': 10,
  'reg-central-ethiopia': 8,
  'reg-somali': 7,
  'reg-tigray': 6,
  'reg-sidama': 5,
  'reg-addis': 5,
  'reg-sw-ethiopia': 3,
  'reg-afar': 2,
  'reg-benishangul': 1.5,
  'reg-gambella': 1,
  'reg-diredawa': 1,
  'reg-harari': 0.5,
};

export const DEFAULT_REGION_TRAINING_CENTER: Record<string, string> = {
  'reg-addis': 'trn-tolay',
  'reg-oromia': 'trn-tolay',
  'reg-amhara': 'trn-bir-sheleko',
  'reg-tigray': 'trn-bir-sheleko',
  'reg-sidama': 'trn-blate',
  'reg-south-ethiopia': 'trn-blate',
  'reg-central-ethiopia': 'trn-blate',
  'reg-sw-ethiopia': 'trn-tolay',
  'reg-somali': 'trn-hurso',
  'reg-afar': 'trn-hurso',
  'reg-benishangul': 'trn-bir-sheleko',
  'reg-gambella': 'trn-tolay',
  'reg-harari': 'trn-hurso',
  'reg-diredawa': 'trn-hurso',
};

export const DEFAULT_REGION_TIMELINES: Record<
  string,
  { startMonth: number; endMonth: number }
> = {
  'reg-addis': { startMonth: 2, endMonth: 5 },
  'reg-oromia': { startMonth: 2, endMonth: 8 },
  'reg-amhara': { startMonth: 2, endMonth: 8 },
  'reg-south-ethiopia': { startMonth: 3, endMonth: 8 },
  'reg-central-ethiopia': { startMonth: 3, endMonth: 7 },
  'reg-somali': { startMonth: 3, endMonth: 9 },
  'reg-tigray': { startMonth: 3, endMonth: 8 },
  'reg-sidama': { startMonth: 4, endMonth: 7 },
  'reg-sw-ethiopia': { startMonth: 4, endMonth: 9 },
  'reg-afar': { startMonth: 4, endMonth: 9 },
  'reg-benishangul': { startMonth: 5, endMonth: 9 },
  'reg-gambella': { startMonth: 5, endMonth: 10 },
  'reg-diredawa': { startMonth: 3, endMonth: 6 },
  'reg-harari': { startMonth: 3, endMonth: 6 },
};

export const REGION_CHART_PALETTE: string[] = [
  '#1B4332', // Primary Defense Forest Green
  '#2D6A4F', // Emerald Command
  '#1E3A5F', // Deep Navy Steel
  '#B45309', // Highland Ochre
  '#0F766E', // Tactical Teal
  '#334155', // Armed Forces Slate
  '#991B1B', // Corps Burgundy
  '#3F6212', // Olive Infantry
  '#7C2D12', // Terracotta Bronze
  '#1D4ED8', // Air Force Blue
  '#4D7C0F', // Savannah Green
  '#6D28D9', // Signal Plum
  '#0369A1', // Naval Azure
  '#78350F', // Command Umber
];

export function buildDefaultRecruitPhases(
  planStatus: RecruitQuotaPlan['status'] = 'Approved'
): RecruitGanttPhase[] {
  const isExecuting = planStatus === 'Executing';
  const isCompleted = planStatus === 'Completed';
  return [
    {
      id: 'ph-1',
      code: 'PH-01',
      titleAm: 'የዓመታዊ ኮታ ቀመር እና የክልል/ዞን ስርጭት',
      titleEn: 'Annual Quota Formula & Regional/Zonal Cascade',
      ownerAm: 'የሰው ሃብት እቅድ ዳይሬክቶሬት',
      ownerEn: 'HR Planning Directorate',
      startMonth: 1,
      endMonth: 2,
      progressPercent: isCompleted ? 100 : isExecuting ? 100 : planStatus === 'Approved' ? 100 : 40,
      status: isCompleted || isExecuting || planStatus === 'Approved' ? 'Completed' : 'In Progress',
      deliverableAm: 'የ14 ክልሎችና የዞኖች ኮታ ሰነድ ማጽደቅ',
      deliverableEn: 'Approve 14-region & zonal quota matrix',
    },
    {
      id: 'ph-2',
      code: 'PH-02',
      titleAm: 'በየወረዳና ቀበሌ የምልምል ምዝገባና ቅድመ-ማጣራት',
      titleEn: 'Woreda & Kebele Registration & Initial Screening',
      ownerAm: 'ክልልና ዞን የምልመላ ኮሚቴዎች',
      ownerEn: 'Regional & Zonal Recruitment Boards',
      startMonth: 2,
      endMonth: 5,
      progressPercent: isCompleted ? 100 : isExecuting ? 85 : planStatus === 'Approved' ? 35 : 0,
      status: isCompleted ? 'Completed' : isExecuting || planStatus === 'Approved' ? 'In Progress' : 'Planned',
      deliverableAm: 'ጊዛዊ የምልምል መለያ ቁጥር መስጠት',
      deliverableEn: 'Issue sequential temporary recruit IDs',
    },
    {
      id: 'ph-3',
      code: 'PH-03',
      titleAm: 'የጤና ምርመራ፣ አካል ብቃት እና ትምህርት ፈተና',
      titleEn: 'Medical, Physical Fitness & Academic Vetting',
      ownerAm: 'የህክምና እና ማጣራት ቡድን',
      ownerEn: 'Medical & Vetting Teams',
      startMonth: 3,
      endMonth: 7,
      progressPercent: isCompleted ? 100 : isExecuting ? 68 : planStatus === 'Approved' ? 15 : 0,
      status: isCompleted ? 'Completed' : isExecuting || planStatus === 'Approved' ? 'In Progress' : 'Planned',
      deliverableAm: 'የA1/Fit ብቁነት ማረጋገጫ',
      deliverableEn: 'Verify Fit medical/fitness/exam scores',
    },
    {
      id: 'ph-4',
      code: 'PH-04',
      titleAm: 'የደህንነት ማጣራት እና የቃለመሃላ ፊርማ',
      titleEn: 'Security Clearance & Oath Signing',
      ownerAm: 'የደህንነት እና ህግ ክፍል',
      ownerEn: 'Security Clearance & Legal Office',
      startMonth: 5,
      endMonth: 8,
      progressPercent: isCompleted ? 100 : isExecuting ? 45 : 0,
      status: isCompleted ? 'Completed' : isExecuting ? 'In Progress' : 'Planned',
      deliverableAm: 'የተፈረመ የቃለመሃላ ሰነድ እና ምድባ',
      deliverableEn: 'Signed oath & enlistment clearance',
    },
    {
      id: 'ph-5',
      code: 'PH-05',
      titleAm: 'ወደ 4ቱ ማሰልጠኛዎች በስብጥር ማጓጓዝና ማስገባት',
      titleEn: 'Mixed Deployment to All 4 Training Centers',
      ownerAm: 'ሎጂስቲክስ እና ማሰልጠኛ ማዕከላት',
      ownerEn: 'Logistics & Training Centers',
      startMonth: 6,
      endMonth: 10,
      progressPercent: isCompleted ? 100 : isExecuting ? 30 : 0,
      status: isCompleted ? 'Completed' : isExecuting ? 'In Progress' : 'Planned',
      deliverableAm: 'ሁርሶ፣ ጦላይ፣ ብር ሸለቆ እና ብላቴ 14/14 ስብጥር',
      deliverableEn: 'Balanced 14-region mix across 4 centers',
    },
    {
      id: 'ph-6',
      code: 'PH-06',
      titleAm: 'መሰረታዊ ስልጠና፣ 8-ዲጂት ቋሚ ምዝገባና ዓመታዊ ኦዲት',
      titleEn: 'Basic Training, 8-Digit Permanent ID & Year-End Audit',
      ownerAm: 'ማሰልጠኛ እዝ እና HR ዋና መምሪያ',
      ownerEn: 'Training Command & HR Directorate',
      startMonth: 8,
      endMonth: 13,
      progressPercent: isCompleted ? 100 : isExecuting ? 15 : 0,
      status: isCompleted ? 'Completed' : isExecuting ? 'In Progress' : 'Planned',
      deliverableAm: 'ቋሚ ወታደራዊ መለያ እና የዓመት መዝጊያ ሪፖርት',
      deliverableEn: 'Permanent military IDs & final annual audit',
    },
  ];
}

function buildZoneTimeline(
  regionStart: number,
  regionEnd: number,
  zoneIdx: number,
  totalZones: number,
  planStatus: RecruitQuotaPlan['status']
): { startMonth: number; endMonth: number; progressPercent: number } {
  const safeStart = Math.max(1, Math.min(13, regionStart));
  const safeEnd = Math.max(safeStart, Math.min(13, regionEnd));
  const span = safeEnd - safeStart;

  let zStart = safeStart;
  let zEnd = safeEnd;
  if (span >= 3 && totalZones > 1) {
    const wave = zoneIdx % 3;
    zStart = Math.min(safeEnd - 1, safeStart + wave);
    zEnd = Math.min(13, Math.max(zStart + 2, safeEnd - (2 - wave)));
  }

  const baseProgress =
    planStatus === 'Completed'
      ? 100
      : planStatus === 'Executing'
        ? Math.max(20, 80 - (zoneIdx % 4) * 12)
        : planStatus === 'Approved'
          ? Math.max(10, 35 - (zoneIdx % 3) * 10)
          : 0;

  return {
    startMonth: zStart,
    endMonth: zEnd,
    progressPercent: baseProgress,
  };
}

/**
 * Largest-remainder (Hamilton) integer apportionment so parts ALWAYS sum strictly to total.
 */
export function allocateIntegerQuotas(total: number, weights: number[]): number[] {
  const safeTotal = Math.max(0, Math.round(total || 0));
  if (weights.length === 0) return [];
  const cleanWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const sumW = cleanWeights.reduce((acc, w) => acc + w, 0);
  const effectiveWeights = sumW > 0 ? cleanWeights : weights.map(() => 1);
  const effectiveSum = effectiveWeights.reduce((acc, w) => acc + w, 0);

  const exacts = effectiveWeights.map((w) => (safeTotal * w) / effectiveSum);
  const floors = exacts.map((val) => Math.floor(val));
  let remainder = safeTotal - floors.reduce((acc, v) => acc + v, 0);

  const rankedIndices = exacts
    .map((val, idx) => ({ idx, frac: val - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < rankedIndices.length && remainder > 0; i += 1) {
    floors[rankedIndices[i].idx] += 1;
    remainder -= 1;
  }

  return floors;
}

/**
 * Distributes a zone's quota either cleanly mixed across all 4 training centers (ስብጥር)
 * with a rotating Hamilton tie-breaker, or 100% into a single regional training center.
 */
export function distributeQuotaAcrossTrainingCenters(
  quota: number,
  rotationOffset = 0,
  mode: 'mixed' | 'regional' = 'mixed',
  preferredTcId = 'trn-tolay'
): { breakdown: Record<string, number>; primaryId: string } {
  const safeQuota = Math.max(0, Math.round(quota || 0));
  const safePreferred = ALL_TRAINING_CENTER_IDS.includes(
    preferredTcId as (typeof ALL_TRAINING_CENTER_IDS)[number]
  )
    ? preferredTcId
    : ALL_TRAINING_CENTER_IDS[0];

  const breakdown: Record<string, number> = {};
  for (const id of ALL_TRAINING_CENTER_IDS) {
    breakdown[id] = 0;
  }

  if (mode === 'regional') {
    breakdown[safePreferred] = safeQuota;
    return { breakdown, primaryId: safePreferred };
  }

  const len = ALL_TRAINING_CENTER_IDS.length;
  const shift = ((rotationOffset % len) + len) % len;
  const rotatedIds = [
    ...ALL_TRAINING_CENTER_IDS.slice(shift),
    ...ALL_TRAINING_CENTER_IDS.slice(0, shift),
  ];
  const splits = allocateIntegerQuotas(
    safeQuota,
    rotatedIds.map(() => 1)
  );

  let bestId = rotatedIds[0];
  let bestVal = -1;
  rotatedIds.forEach((tcId, idx) => {
    const val = splits[idx] ?? 0;
    breakdown[tcId] = val;
    if (val > bestVal) {
      bestVal = val;
      bestId = tcId;
    }
  });

  return { breakdown, primaryId: bestId };
}

export function getZoneTrainingBreakdown(zone: RecruitZoneAllocation): Record<string, number> {
  if (zone.trainingCenterBreakdown) {
    const sum = ALL_TRAINING_CENTER_IDS.reduce(
      (acc, tcId) => acc + Math.max(0, zone.trainingCenterBreakdown?.[tcId] ?? 0),
      0
    );
    if (sum > 0 || zone.plannedQuota === 0) {
      const normalized: Record<string, number> = {};
      for (const tcId of ALL_TRAINING_CENTER_IDS) {
        normalized[tcId] = Math.max(0, zone.trainingCenterBreakdown[tcId] ?? 0);
      }
      return normalized;
    }
  }
  const fallback: Record<string, number> = {};
  for (const tcId of ALL_TRAINING_CENTER_IDS) {
    fallback[tcId] = tcId === zone.trainingCenterId ? zone.plannedQuota : 0;
  }
  return fallback;
}

export function applyTrainingAssignmentModeToPlan(
  plan: RecruitQuotaPlan,
  mode: 'mixed' | 'regional'
): RecruitQuotaPlan {
  const nextRegions: RecruitRegionAllocation[] = plan.regions.map((reg, rIdx) => {
    const defaultRegionTc = DEFAULT_REGION_TRAINING_CENTER[reg.regionId] ?? 'trn-tolay';
    const nextZones: RecruitZoneAllocation[] = reg.zones.map((z, zIdx) => {
      const { breakdown, primaryId } = distributeQuotaAcrossTrainingCenters(
        z.plannedQuota,
        rIdx * 3 + zIdx,
        mode,
        mode === 'regional' ? defaultRegionTc : z.trainingCenterId
      );
      return {
        ...z,
        trainingCenterId: primaryId,
        trainingCenterBreakdown: breakdown,
      };
    });
    return {
      ...reg,
      zones: nextZones,
    };
  });

  return {
    ...plan,
    trainingAssignmentMode: mode,
    regions: nextRegions,
  };
}

export function normalizeRecruitQuotaPlan(plan: RecruitQuotaPlan): RecruitQuotaPlan {
  const targetMode: 'mixed' | 'regional' = plan.trainingAssignmentMode ?? 'mixed';
  const hasPhases = Array.isArray(plan.phases) && plan.phases.length > 0;
  const phases = hasPhases ? plan.phases : buildDefaultRecruitPhases(plan.status);

  const hasAllFields = plan.regions.every((r) => {
    const regHasTimeline = r.startMonth !== undefined && r.endMonth !== undefined;
    const zonesOk = r.zones.every((z) => {
      const hasTimeline = z.startMonth !== undefined && z.endMonth !== undefined;
      if (!z.trainingCenterBreakdown || !hasTimeline) return false;
      const sum = ALL_TRAINING_CENTER_IDS.reduce(
        (acc, tcId) => acc + (z.trainingCenterBreakdown?.[tcId] ?? 0),
        0
      );
      return sum === z.plannedQuota;
    });
    return regHasTimeline && zonesOk;
  });

  if (plan.trainingAssignmentMode && hasPhases && hasAllFields) {
    return plan;
  }

  const baseWithTraining = applyTrainingAssignmentModeToPlan(plan, targetMode);
  const nextRegions: RecruitRegionAllocation[] = baseWithTraining.regions.map((r) => {
    const defTimeline = DEFAULT_REGION_TIMELINES[r.regionId] ?? { startMonth: 2, endMonth: 8 };
    const regStart = r.startMonth ?? defTimeline.startMonth;
    const regEnd = r.endMonth ?? defTimeline.endMonth;

    const nextZones: RecruitZoneAllocation[] = r.zones.map((z, zIdx) => {
      const zTime = buildZoneTimeline(regStart, regEnd, zIdx, r.zones.length, plan.status);
      return {
        ...z,
        startMonth: z.startMonth ?? zTime.startMonth,
        endMonth: z.endMonth ?? zTime.endMonth,
        progressPercent: z.progressPercent ?? zTime.progressPercent,
      };
    });

    const regAvgProgress =
      nextZones.length > 0
        ? Math.round(
            nextZones.reduce((acc, z) => acc + (z.progressPercent ?? 0), 0) / nextZones.length
          )
        : 0;

    return {
      ...r,
      startMonth: regStart,
      endMonth: regEnd,
      progressPercent: r.progressPercent ?? regAvgProgress,
      zones: nextZones,
    };
  });

  return {
    ...baseWithTraining,
    phases,
    regions: nextRegions,
  };
}

/**
 * Cascades a region's planned quota down into all zones within that region.
 * Mode 'weighted' uses each zone's number of woredas + current ratio; 'equal' splits evenly.
 */
export function cascadeRegionQuotaToZones(
  region: RecruitRegionAllocation,
  newRegionQuota: number,
  femalePercent = 20,
  mode: 'weighted' | 'equal' = 'weighted',
  trainingMode: 'mixed' | 'regional' = 'mixed',
  regionOffset = 0
): RecruitRegionAllocation {
  const safeQuota = Math.max(0, Math.round(newRegionQuota || 0));
  const safePct = Math.max(0, Math.min(100, femalePercent));
  const regEntry = ETHIOPIA_ADMIN_DIVISIONS.find((r) => r.id === region.regionId);
  const defaultRegionTc = DEFAULT_REGION_TRAINING_CENTER[region.regionId] ?? 'trn-tolay';
  const defTimeline = DEFAULT_REGION_TIMELINES[region.regionId] ?? { startMonth: 2, endMonth: 8 };
  const regStart = region.startMonth ?? defTimeline.startMonth;
  const regEnd = region.endMonth ?? defTimeline.endMonth;

  const zoneWeights = region.zones.map((z) => {
    if (mode === 'equal') return 1;
    if (z.plannedQuota > 0 && region.plannedQuota > 0) {
      return z.plannedQuota;
    }
    const zMeta = regEntry?.zones.find((item) => item.id === z.zoneId);
    return Math.max(1, zMeta?.woredas.length ?? 1);
  });

  const zoneQuotas = allocateIntegerQuotas(safeQuota, zoneWeights);
  const totalFemaleTarget = Math.round((safeQuota * safePct) / 100);
  const zoneFemaleTargets = allocateIntegerQuotas(totalFemaleTarget, zoneQuotas);

  const updatedZones: RecruitZoneAllocation[] = region.zones.map((z, idx) => {
    const q = zoneQuotas[idx] ?? 0;
    const { breakdown, primaryId } = distributeQuotaAcrossTrainingCenters(
      q,
      regionOffset * 3 + idx,
      trainingMode,
      trainingMode === 'regional' ? z.trainingCenterId || defaultRegionTc : z.trainingCenterId
    );
    const fallbackTime = buildZoneTimeline(regStart, regEnd, idx, region.zones.length, 'Approved');
    return {
      ...z,
      plannedQuota: q,
      femaleTarget: zoneFemaleTargets[idx] ?? 0,
      trainingCenterId: primaryId,
      trainingCenterBreakdown: breakdown,
      startMonth: z.startMonth ?? fallbackTime.startMonth,
      endMonth: z.endMonth ?? fallbackTime.endMonth,
      progressPercent: z.progressPercent ?? fallbackTime.progressPercent,
    };
  });

  return {
    ...region,
    plannedQuota: safeQuota,
    femaleTarget: updatedZones.reduce((acc, z) => acc + z.femaleTarget, 0),
    startMonth: regStart,
    endMonth: regEnd,
    zones: updatedZones,
  };
}

/**
 * Builds a complete National -> Regional (all 14 regions) -> Zonal recruitment quota plan
 * with Mixed National Diversity (ስብጥር) across all 4 ENDF training centers and 13-month Gantt schedules.
 */
export function buildRecruitQuotaPlan(params: {
  id: string;
  fiscalYearEc: number;
  intakeRound: string;
  totalTarget: number;
  femalePercent?: number;
  distributionMode?: 'weighted' | 'equal';
  trainingAssignmentMode?: 'mixed' | 'regional';
  status?: RecruitQuotaPlan['status'];
  titleAm?: string;
  titleEn?: string;
  notesAm?: string;
  notesEn?: string;
}): RecruitQuotaPlan {
  const safeTotal = Math.max(0, Math.round(params.totalTarget || 0));
  const femalePct = params.femalePercent ?? 20;
  const mode = params.distributionMode ?? 'weighted';
  const trainingMode = params.trainingAssignmentMode ?? 'mixed';
  const status = params.status ?? 'Approved';

  const regionWeights = ETHIOPIA_ADMIN_DIVISIONS.map((reg) =>
    mode === 'equal' ? 1 : DEFAULT_REGION_SHARE_WEIGHTS[reg.id] ?? 1
  );
  const regionQuotas = allocateIntegerQuotas(safeTotal, regionWeights);

  const regions: RecruitRegionAllocation[] = ETHIOPIA_ADMIN_DIVISIONS.map((reg, rIdx) => {
    const regQuota = regionQuotas[rIdx] ?? 0;
    const defaultTc = DEFAULT_REGION_TRAINING_CENTER[reg.id] ?? 'trn-tolay';
    const regTimeline = DEFAULT_REGION_TIMELINES[reg.id] ?? { startMonth: 2, endMonth: 8 };

    const zoneWeights = reg.zones.map((z) =>
      mode === 'equal' ? 1 : Math.max(1, z.woredas.length)
    );
    const zoneQuotas = allocateIntegerQuotas(regQuota, zoneWeights);
    const regFemaleTotal = Math.round((regQuota * femalePct) / 100);
    const zoneFemales = allocateIntegerQuotas(regFemaleTotal, zoneQuotas);

    const zones: RecruitZoneAllocation[] = reg.zones.map((z, zIdx) => {
      const q = zoneQuotas[zIdx] ?? 0;
      const { breakdown, primaryId } = distributeQuotaAcrossTrainingCenters(
        q,
        rIdx * 3 + zIdx,
        trainingMode,
        defaultTc
      );
      const zTime = buildZoneTimeline(
        regTimeline.startMonth,
        regTimeline.endMonth,
        zIdx,
        reg.zones.length,
        status
      );
      return {
        zoneId: z.id,
        zoneAm: z.am,
        zoneEn: z.en,
        plannedQuota: q,
        femaleTarget: zoneFemales[zIdx] ?? 0,
        trainingCenterId: primaryId,
        trainingCenterBreakdown: breakdown,
        startMonth: zTime.startMonth,
        endMonth: zTime.endMonth,
        progressPercent: zTime.progressPercent,
      };
    });

    const avgProgress =
      zones.length > 0
        ? Math.round(zones.reduce((acc, z) => acc + (z.progressPercent ?? 0), 0) / zones.length)
        : 0;

    return {
      regionId: reg.id,
      regionAm: reg.am,
      regionEn: reg.en,
      shortCode: REGION_SHORT_CODES[reg.id] ?? 'ET',
      plannedQuota: regQuota,
      femaleTarget: zones.reduce((acc, z) => acc + z.femaleTarget, 0),
      startMonth: regTimeline.startMonth,
      endMonth: regTimeline.endMonth,
      progressPercent: avgProgress,
      zones,
    };
  });

  return {
    id: params.id,
    fiscalYearEc: params.fiscalYearEc,
    intakeRound: params.intakeRound,
    titleAm:
      params.titleAm ??
      `የ${params.fiscalYearEc} ዓ.ም ብሔራዊ የምልምል ቅጥር ዕቅድ (ዙር ${params.intakeRound})`,
    titleEn:
      params.titleEn ??
      `EC ${params.fiscalYearEc} National Recruit Intake Plan (Round ${params.intakeRound})`,
    totalTarget: safeTotal,
    trainingAssignmentMode: trainingMode,
    status,
    createdAt: new Date().toISOString().slice(0, 10),
    notesAm:
      params.notesAm ??
      `በ${params.fiscalYearEc} ዓ.ም በሁሉም 14 ክልሎችና ዞኖች የተበተነ እና በ4ቱም ማሰልጠኛ ማዕከላት በስብጥር (Mixed) የተመደበ ዓመታዊ ዕቅድ።`,
    notesEn:
      params.notesEn ??
      `EC ${params.fiscalYearEc} annual recruitment plan cascaded to all 14 regions & zones with mixed national diversity and 13-month Gantt execution.`,
    phases: buildDefaultRecruitPhases(status),
    regions,
  };
}

export const INITIAL_RECRUIT_QUOTA_PLANS: RecruitQuotaPlan[] = [
  buildRecruitQuotaPlan({
    id: 'plan-ec-2020',
    fiscalYearEc: 2020,
    intakeRound: '40',
    totalTarget: 10000,
    femalePercent: 20,
    trainingAssignmentMode: 'mixed',
    status: 'Approved',
  }),
  buildRecruitQuotaPlan({
    id: 'plan-ec-2019',
    fiscalYearEc: 2019,
    intakeRound: '38',
    totalTarget: 8500,
    femalePercent: 18,
    trainingAssignmentMode: 'mixed',
    status: 'Executing',
  }),
];
