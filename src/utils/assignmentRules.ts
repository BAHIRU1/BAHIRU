import { Language, OrgJobPosition, OrgUnit, PersonnelRecord } from '../types/erp';

export interface CandidateRankInput {
  rankCode?: string;
  rankAm?: string;
  rankEn?: string;
}

export interface OrgRankSpec {
  level: number;
  labelAm: string;
  labelEn: string;
  retirementCode: string;
  tokens: string[];
}

export const ENDF_ORG_RANK_LADDER: OrgRankSpec[] = [
  {
    level: 0,
    labelAm: 'መሰረታዊ ወታደር',
    labelEn: 'Private',
    retirementCode: 'PVT',
    tokens: ['pvt', 'መሰረታዊ ወታደር', 'መሰ/ወታደር', 'ተራ ወታደር', 'private', 'basic soldier'],
  },
  {
    level: 1,
    labelAm: 'ምክትል አስር አለቃ',
    labelEn: 'Lance Corporal',
    retirementCode: 'LCPL',
    tokens: ['lcpl', 'ምክትል አስር አለቃ', 'ም/አስር አለቃ', 'ም/አ/አለቃ', 'lance corporal'],
  },
  {
    level: 2,
    labelAm: 'አስር አለቃ',
    labelEn: 'Corporal',
    retirementCode: 'CPL',
    tokens: ['cpl', 'አስር አለቃ', 'አ/አለቃ', 'ምክትል ሳጅን', 'ም/ሳጅን', 'corporal'],
  },
  {
    level: 3,
    labelAm: 'ሃምሳ አለቃ',
    labelEn: 'Sergeant',
    retirementCode: 'SGT',
    tokens: ['sgt', 'sgm', 'ሃምሳ አለቃ', 'አምሳ አለቃ', 'ሐምሳ አለቃ', 'ዋና ሳጅን', 'ሳጅን', 'sergeant major', 'sergeant'],
  },
  {
    level: 3.2,
    labelAm: 'መ/ሃምሳ አለቃ',
    labelEn: 'Master Sergeant (NCO)',
    retirementCode: 'SGT',
    tokens: ['መ/ሃምሳ አለቃ'],
  },
  {
    level: 3.4,
    labelAm: 'ሻምበል ባሻ',
    labelEn: 'Shambel Basha (NCO)',
    retirementCode: 'SGT',
    tokens: ['ሻምበል ባሻ'],
  },
  {
    level: 3.5,
    labelAm: 'መ/ሻለቃ ባሻ',
    labelEn: 'M/Shaleqa Basha (NCO)',
    retirementCode: 'SGT',
    tokens: ['መ/ሻለቃ ባሻ'],
  },
  {
    level: 3.6,
    labelAm: 'ሻለቃ ባሻ',
    labelEn: 'Shaleqa Basha (Senior NCO)',
    retirementCode: 'SGT',
    tokens: ['ሻለቃ ባሻ'],
  },
  {
    level: 3.7,
    labelAm: 'ጁ/ዋ/ኦፊሰር',
    labelEn: 'Junior Warrant Officer',
    retirementCode: '2LT',
    tokens: ['ጁ/ዋ/ኦፊሰር', 'junior warrant officer'],
  },
  {
    level: 3.8,
    labelAm: 'ሲ/ዋ/ኦፊሰር',
    labelEn: 'Senior Warrant Officer',
    retirementCode: '2LT',
    tokens: ['ሲ/ዋ/ኦፊሰር', 'senior warrant officer'],
  },
  {
    level: 3.9,
    labelAm: 'ማ/ዋ/ኦፊሰር',
    labelEn: 'Master Warrant Officer',
    retirementCode: '2LT',
    tokens: ['ማ/ዋ/ኦፊሰር', 'ማ/ዋ/አፊሰር', 'master warrant officer'],
  },
  {
    level: 4,
    labelAm: 'ምክትል መቶ አለቃ',
    labelEn: 'Second Lieutenant',
    retirementCode: '2LT',
    tokens: ['2lt', 'ምክትል መቶ አለቃ', 'ም/መቶ አለቃ', 'ም/መ/አለቃ', 'second lieutenant', '2nd lt'],
  },
  {
    level: 5,
    labelAm: 'መቶ አለቃ',
    labelEn: 'First Lieutenant',
    retirementCode: '1LT',
    tokens: ['1lt', 'መቶ አለቃ', 'መ/አለቃ', 'መ/አ', 'first lieutenant', '1st lt'],
  },
  {
    level: 6,
    labelAm: 'ሻምበል',
    labelEn: 'Captain',
    retirementCode: 'CPT',
    tokens: ['cpt', 'capt', 'ሻምበል', 'ሻ/ል', 'captain'],
  },
  {
    level: 7,
    labelAm: 'ሻለቃ',
    labelEn: 'Major',
    retirementCode: 'MAJ',
    tokens: ['maj', 'ሻለቃ', 'ሻ/ቃ', 'major'],
  },
  {
    level: 8,
    labelAm: 'ሌተናንት ኮሎኔል',
    labelEn: 'Lieutenant Colonel',
    retirementCode: 'LTC',
    tokens: ['ltc', 'ሌተናንት ኮሎኔል', 'ሌ/ኮሎኔል', 'ሌ/ኮ', 'lieutenant colonel', 'lt. col.'],
  },
  {
    level: 9,
    labelAm: 'ኮሎኔል',
    labelEn: 'Colonel',
    retirementCode: 'COL',
    tokens: ['col', 'ኮሎኔል', 'ከ/ሎ', 'ኮ/ሎ', 'ኮ/ል', 'colonel'],
  },
  {
    level: 10,
    labelAm: 'ብርጋዴር ጄነራል',
    labelEn: 'Brigadier General',
    retirementCode: 'BG',
    tokens: ['bg', 'bgen', 'ብርጋዴር ጄነራል', 'ብ/ጄነራል', 'ብ/ጄ', 'brigadier general', 'brig. gen.'],
  },
  {
    level: 11,
    labelAm: 'ሜጀር ጄነራል',
    labelEn: 'Major General',
    retirementCode: 'MG',
    tokens: ['mg', 'mgen', 'ሜጀር ጄነራል', 'ሜ/ጄነራል', 'ሜ/ጄ', 'major general', 'maj. gen.'],
  },
  {
    level: 12,
    labelAm: 'ሌተናንት ጄነራል',
    labelEn: 'Lieutenant General',
    retirementCode: 'LG',
    tokens: ['lg', 'lgen', 'ሌተናንት ጄነራል', 'ሌ/ጄነራል', 'ሌ/ጄ', 'lieutenant general', 'lt. gen.'],
  },
  {
    level: 13,
    labelAm: 'ሙሉ ጄነራል',
    labelEn: 'General',
    retirementCode: 'GEN',
    tokens: ['gen', 'ሙሉ ጄነራል', 'ጄነራል', 'general'],
  },
];

export const ENDF_SPECIALIST_MOS_RANKS = ENDF_ORG_RANK_LADDER.filter(
  (r) => r.level > 3 && r.level < 4
);

function matchRankSpecByText(candidates: string[]): OrgRankSpec | null {
  for (const cand of candidates) {
    const exact = ENDF_ORG_RANK_LADDER.find(
      (r) =>
        r.labelAm.toLowerCase() === cand ||
        r.labelEn.toLowerCase() === cand ||
        r.tokens.includes(cand)
    );
    if (exact) return exact;
  }

  let best: OrgRankSpec | null = null;
  let bestLen = 0;
  for (const cand of candidates) {
    for (const spec of ENDF_ORG_RANK_LADDER) {
      for (const token of spec.tokens) {
        if (token.length < 2) continue;
        const isShortAscii = /^[a-z0-9. ]+$/.test(token) && token.length <= 4;
        const matched = isShortAscii
          ? new RegExp(`(^|[^a-z0-9])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(cand)
          : cand.includes(token);
        if (matched && token.length > bestLen) {
          bestLen = token.length;
          best = spec;
        }
      }
    }
  }
  return best;
}

export function resolveOrgRankSpec(input?: CandidateRankInput): OrgRankSpec | null {
  if (!input) return null;
  const textCandidates = [input.rankAm, input.rankEn]
    .map((v) => (v ?? '').trim().toLowerCase())
    .filter(Boolean);
  if (textCandidates.length > 0) {
    const byText = matchRankSpecByText(textCandidates);
    if (byText) return byText;
  }
  const code = (input.rankCode ?? '').trim().toLowerCase();
  if (code) {
    return matchRankSpecByText([code]);
  }
  return null;
}

export interface BilletRankCheckResult {
  authorized: boolean;
  memberSpec?: OrgRankSpec;
  allowedRangeLabel: string;
}

export function checkRankAuthorizedForPosition(
  pos: OrgJobPosition,
  candidateRank?: CandidateRankInput
): BilletRankCheckResult {
  const allowedRangeLabel =
    pos.militaryRankFrom === pos.militaryRankTo
      ? pos.militaryRankFrom
      : `${pos.militaryRankFrom} → ${pos.militaryRankTo}`;

  if (!candidateRank) {
    return { authorized: true, allowedRangeLabel };
  }

  const memberSpec = resolveOrgRankSpec(candidateRank);
  const fromSpec = resolveOrgRankSpec({ rankAm: pos.militaryRankFrom });
  const toSpec = resolveOrgRankSpec({ rankAm: pos.militaryRankTo });

  if (!memberSpec || !fromSpec || !toSpec) {
    return { authorized: true, memberSpec: memberSpec ?? undefined, allowedRangeLabel };
  }

  const minLevel = Math.min(fromSpec.level, toSpec.level);
  const maxLevel = Math.max(fromSpec.level, toSpec.level);
  const authorized = memberSpec.level >= minLevel && memberSpec.level <= maxLevel;

  return {
    authorized,
    memberSpec,
    allowedRangeLabel,
  };
}

export function isActiveAssignee(member: PersonnelRecord): boolean {
  return member.status !== 'Retired' && member.status !== 'Discharged';
}

export function normalizeBilletTitle(value?: string): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isSingleSeatCommandTitle(title?: string): boolean {
  const norm = normalizeBilletTitle(title);
  if (!norm) return false;
  const commandKeywords = [
    'የዕዝ አዛዥ',
    'ዋና አዛዥ',
    'ምክትል አዛዥ',
    'ክፍለ ጦር አዛዥ',
    'ብርጌድ አዛዥ',
    'ሬጅመንት አዛዥ',
    'ሻለቃ አዛዥ',
    'ሻምበል አዛዥ',
    'ዳይሬክተር',
    'ኃላፊ',
    'ተቆጣጣሪ',
    'command commander',
    'commander',
    'director',
    'chief',
    'head of',
  ];
  return commandKeywords.some((kw) => norm.includes(kw));
}

export function getPositionsForOrgUnit(
  unit: OrgUnit | undefined,
  orgPositions: OrgJobPosition[]
): OrgJobPosition[] {
  if (!unit) return [];
  return orgPositions.filter((pos) => pos.structureCode === unit.code);
}

export function getBilletOccupants(
  pos: OrgJobPosition,
  unit: OrgUnit,
  personnel: PersonnelRecord[],
  excludePersonnelId?: string
): PersonnelRecord[] {
  const posTitleNorm = normalizeBilletTitle(pos.jobTitleNameAm);
  return personnel.filter((member) => {
    if (!isActiveAssignee(member)) return false;
    if (excludePersonnelId && member.id === excludePersonnelId) return false;
    if (member.positionId) {
      return member.positionId === pos.id;
    }
    return (
      member.unitId === unit.id &&
      normalizeBilletTitle(member.positionAm) === posTitleNorm
    );
  });
}

export type BilletBlockReason = 'UNIT_NOT_FOUND' | 'MOS_REQUIRED' | 'QUOTA_FULL' | 'RANK_MISMATCH';

export interface BilletEligibilityResult {
  allowed: boolean;
  failureReason?: BilletBlockReason;
  errorAm?: string;
  errorEn?: string;
  unit?: OrgUnit;
  position?: OrgJobPosition;
  occupiedCount: number;
  quota: number;
  occupants: PersonnelRecord[];
  rankAuthorized?: boolean;
  allowedRankRange?: string;
}

export function checkBilletAssignmentEligibility(params: {
  orgUnits: OrgUnit[];
  orgPositions: OrgJobPosition[];
  personnel: PersonnelRecord[];
  targetUnitId: string;
  targetPositionId?: string;
  targetPositionTitleAm?: string;
  excludePersonnelId?: string;
  requireMosSelectionWhenAvailable?: boolean;
  candidateRank?: CandidateRankInput;
}): BilletEligibilityResult {
  const {
    orgUnits,
    orgPositions,
    personnel,
    targetUnitId,
    targetPositionId,
    targetPositionTitleAm,
    excludePersonnelId,
    requireMosSelectionWhenAvailable = true,
    candidateRank,
  } = params;

  const unit = orgUnits.find((u) => u.id === targetUnitId);
  if (!unit) {
    return {
      allowed: false,
      failureReason: 'UNIT_NOT_FOUND',
      errorAm: 'የተመረጠው የአደረጃጀት ክፍል አልተገኘም።',
      errorEn: 'Selected organizational unit was not found.',
      occupiedCount: 0,
      quota: 0,
      occupants: [],
    };
  }

  const unitPositions = getPositionsForOrgUnit(unit, orgPositions);

  if (unitPositions.length > 0) {
    const pos =
      (targetPositionId
        ? unitPositions.find((p) => p.id === targetPositionId)
        : undefined) ??
      (targetPositionTitleAm
        ? unitPositions.find(
            (p) =>
              normalizeBilletTitle(p.jobTitleNameAm) ===
              normalizeBilletTitle(targetPositionTitleAm)
          )
        : undefined);

    if (!pos) {
      if (!requireMosSelectionWhenAvailable) {
        return {
          allowed: true,
          unit,
          occupiedCount: 0,
          quota: unit.authorizedCount,
          occupants: [],
        };
      }
      return {
        allowed: false,
        failureReason: 'MOS_REQUIRED',
        errorAm: `በ«${unit.nameAm}» (${unit.code}) ስር ለመመደብ ከአደረጃጀቱ የስራ መደቦች (MOS) ውስጥ ክፍት መደብ መምረጥ ግዴታ ነው።`,
        errorEn: `To assign personnel in "${unit.nameEn}" (${unit.code}), you must select an organizational billet from its TO&E structure.`,
        unit,
        occupiedCount: 0,
        quota: 0,
        occupants: [],
      };
    }

    // Step 1: Check vacant seat / quota first
    const quota = Math.max(0, Number(pos.quota || 0));
    const occupants = getBilletOccupants(pos, unit, personnel, excludePersonnelId);
    if (occupants.length >= quota) {
      const occAm = occupants.map((o) => `${o.fullNameAm} (${o.militaryId})`).join('፣ ');
      const occEn = occupants.map((o) => `${o.fullNameEn} (${o.militaryId})`).join(', ');
      return {
        allowed: false,
        failureReason: 'QUOTA_FULL',
        errorAm: `ምደባው ተመልሷል (ክፍት ቦታ የለም)፡ በአደረጃጀቱ ለ«${pos.jobTitleNameAm}» (${unit.nameAm}) የተፈቀደው ${quota} ሰው ሲሆን አሁን በ${occAm} ተይዟል (${occupants.length}/${quota})። የመጀመሪያው ሰው ሳይነሳ ሌላ ሰው መመደብ አይቻልም።`,
        errorEn: `Assignment rejected (no vacant seat): Billet "${pos.jobTitleNameAm}" in ${unit.nameEn} authorizes ${quota} seat(s) and is occupied (${occupants.length}/${quota}) by ${occEn}. Vacate or transfer the incumbent first.`,
        unit,
        position: pos,
        occupiedCount: occupants.length,
        quota,
        occupants,
      };
    }

    // Step 2: Check whether the candidate's rank is authorized for this MOS billet
    const rankCheck = checkRankAuthorizedForPosition(pos, candidateRank);
    if (!rankCheck.authorized) {
      const memberRankAm =
        candidateRank?.rankAm?.trim() || rankCheck.memberSpec?.labelAm || candidateRank?.rankCode || '';
      const memberRankEn =
        candidateRank?.rankEn?.trim() || rankCheck.memberSpec?.labelEn || candidateRank?.rankCode || '';
      return {
        allowed: false,
        failureReason: 'RANK_MISMATCH',
        errorAm: `ምደባው በማዕረግ ምክንያት ተመልሷል፡ ለ«${pos.jobTitleNameAm}» (${unit.nameAm}) ክፍት ቦታ ቢኖርም (${occupants.length}/${quota}) የአባሉ ማዕረግ «${memberRankAm}» በአደረጃጀቱ ከተፈቀደው ማዕረግ (${rankCheck.allowedRangeLabel}) ውጭ ነው።`,
        errorEn: `Assignment rejected (rank not authorized): Although "${pos.jobTitleNameAm}" in ${unit.nameEn} has a vacant seat (${occupants.length}/${quota}), member rank "${memberRankEn}" is outside the authorized TO&E rank range (${rankCheck.allowedRangeLabel}).`,
        unit,
        position: pos,
        occupiedCount: occupants.length,
        quota,
        occupants,
        rankAuthorized: false,
        allowedRankRange: rankCheck.allowedRangeLabel,
      };
    }

    return {
      allowed: true,
      unit,
      position: pos,
      occupiedCount: occupants.length,
      quota,
      occupants,
      rankAuthorized: true,
      allowedRankRange: rankCheck.allowedRangeLabel,
    };
  }

  // Fallback for units without itemized MOS rows: enforce command single-seat titles + unit ceiling
  const titleNorm = normalizeBilletTitle(targetPositionTitleAm);
  if (titleNorm && isSingleSeatCommandTitle(titleNorm)) {
    const sameBilletOccupants = personnel.filter((member) => {
      if (!isActiveAssignee(member)) return false;
      if (excludePersonnelId && member.id === excludePersonnelId) return false;
      return (
        member.unitId === unit.id &&
        normalizeBilletTitle(member.positionAm) === titleNorm
      );
    });
    if (sameBilletOccupants.length >= 1) {
      const occAm = sameBilletOccupants
        .map((o) => `${o.fullNameAm} (${o.militaryId})`)
        .join('፣ ');
      const occEn = sameBilletOccupants
        .map((o) => `${o.fullNameEn} (${o.militaryId})`)
        .join(', ');
      return {
        allowed: false,
        failureReason: 'QUOTA_FULL',
        errorAm: `ምደባው ተመልሷል፡ በ«${unit.nameAm}» ለ«${targetPositionTitleAm}» የመጀመሪያው ተመዳቢ ${occAm} ሳይነሳ ሌላ ሰው መመደብ አይቻልም (1/1)።`,
        errorEn: `Assignment rejected: "${targetPositionTitleAm}" in ${unit.nameEn} is currently held by ${occEn} (1/1). Remove or reassign the incumbent first.`,
        unit,
        occupiedCount: sameBilletOccupants.length,
        quota: 1,
        occupants: sameBilletOccupants,
      };
    }
  }

  const currentMember = excludePersonnelId
    ? personnel.find((p) => p.id === excludePersonnelId)
    : undefined;
  const alreadyInUnit = Boolean(
    currentMember && isActiveAssignee(currentMember) && currentMember.unitId === unit.id
  );
  if (!alreadyInUnit && unit.authorizedCount > 0 && unit.actualCount >= unit.authorizedCount) {
    return {
      allowed: false,
      failureReason: 'QUOTA_FULL',
      errorAm: `ምደባው ተመልሷል፡ የ«${unit.nameAm}» የተፈቀደ ጠቅላላ መደብ (${unit.actualCount}/${unit.authorizedCount}) ሙሉ ነው።`,
      errorEn: `Assignment rejected: "${unit.nameEn}" is at full authorized strength (${unit.actualCount}/${unit.authorizedCount}).`,
      unit,
      occupiedCount: unit.actualCount,
      quota: unit.authorizedCount,
      occupants: [],
    };
  }

  return {
    allowed: true,
    unit,
    occupiedCount: unit.actualCount,
    quota: unit.authorizedCount,
    occupants: [],
    rankAuthorized: true,
  };
}

export function formatBilletError(res: BilletEligibilityResult, lang: Language): string {
  return lang === 'am'
    ? res.errorAm || 'ምደባው በአደረጃጀቱ ኮታ ወይም ማዕረግ ተመልሷል።'
    : res.errorEn || 'Assignment rejected by organizational quota or rank rules.';
}
