import {
  ETHIOPIA_ADMIN_DIVISIONS,
  REGION_SHORT_CODES,
} from './ethiopiaLocations';
import {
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
  const hasAllBreakdowns = plan.regions.every((r) =>
    r.zones.every((z) => {
      if (!z.trainingCenterBreakdown) return false;
      const sum = ALL_TRAINING_CENTER_IDS.reduce(
        (acc, tcId) => acc + (z.trainingCenterBreakdown?.[tcId] ?? 0),
        0
      );
      return sum === z.plannedQuota;
    })
  );

  if (plan.trainingAssignmentMode && hasAllBreakdowns) {
    return plan;
  }
  return applyTrainingAssignmentModeToPlan(plan, targetMode);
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
    return {
      ...z,
      plannedQuota: q,
      femaleTarget: zoneFemaleTargets[idx] ?? 0,
      trainingCenterId: primaryId,
      trainingCenterBreakdown: breakdown,
    };
  });

  return {
    ...region,
    plannedQuota: safeQuota,
    femaleTarget: updatedZones.reduce((acc, z) => acc + z.femaleTarget, 0),
    zones: updatedZones,
  };
}

/**
 * Builds a complete National -> Regional (all 14 regions) -> Zonal recruitment quota plan
 * with Mixed National Diversity (ስብጥር) across all 4 ENDF training centers by default.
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

  const regionWeights = ETHIOPIA_ADMIN_DIVISIONS.map((reg) =>
    mode === 'equal' ? 1 : DEFAULT_REGION_SHARE_WEIGHTS[reg.id] ?? 1
  );
  const regionQuotas = allocateIntegerQuotas(safeTotal, regionWeights);

  const regions: RecruitRegionAllocation[] = ETHIOPIA_ADMIN_DIVISIONS.map((reg, rIdx) => {
    const regQuota = regionQuotas[rIdx] ?? 0;
    const defaultTc = DEFAULT_REGION_TRAINING_CENTER[reg.id] ?? 'trn-tolay';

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
      return {
        zoneId: z.id,
        zoneAm: z.am,
        zoneEn: z.en,
        plannedQuota: q,
        femaleTarget: zoneFemales[zIdx] ?? 0,
        trainingCenterId: primaryId,
        trainingCenterBreakdown: breakdown,
      };
    });

    return {
      regionId: reg.id,
      regionAm: reg.am,
      regionEn: reg.en,
      shortCode: REGION_SHORT_CODES[reg.id] ?? 'ET',
      plannedQuota: regQuota,
      femaleTarget: zones.reduce((acc, z) => acc + z.femaleTarget, 0),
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
    status: params.status ?? 'Approved',
    createdAt: new Date().toISOString().slice(0, 10),
    notesAm:
      params.notesAm ??
      `በ${params.fiscalYearEc} ዓ.ም በሁሉም 14 ክልሎችና ዞኖች የተበተነ እና በ4ቱም ማሰልጠኛ ማዕከላት በስብጥር (Mixed) የተመደበ ዕቅድ።`,
    notesEn:
      params.notesEn ??
      `EC ${params.fiscalYearEc} recruitment quota cascaded to all 14 regions & zones and assigned in mixed national diversity across all 4 training centers.`,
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
