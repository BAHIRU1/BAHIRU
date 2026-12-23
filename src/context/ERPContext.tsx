import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AppraisalRecord,
  ArchiveDocument,
  AwardRecord,
  CandidateRecord,
  ClearanceLevel,
  ClearanceRecord,
  DependentCareRecord,
  DisciplineCase,
  DischargeCase,
  ERPState,
  Language,
  LeaveRequest,
  MedicalRecord,
  MilitaryDrivingLicense,
  MilitaryIdCard,
  ModuleId,
  OrgJobPosition,
  OrgUnit,
  PayrollEntry,
  PersonnelRecord,
  PromotionCase,
  RecruitQuotaPlan,
  SelfServiceRequest,
  SuccessionPlanRecord,
  TrainingRecord,
  TransferOrder,
  UserRole,
  WorkflowItem,
} from '../types/erp';
import { INITIAL_ERP_STATE, PORTRAIT_ENLISTED, RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import {
  CENTRAL_COMMAND_HQ_SEED_POSITIONS,
  CENTRAL_COMMAND_ORG_POSITIONS,
  CENTRAL_COMMAND_SUB_UNITS,
} from '../data/orgStructureSeed';
import {
  ALL_ENDF_DEPARTMENT_POSITIONS,
  ALL_ENDF_DEPARTMENT_UNITS,
} from '../data/allDepartmentsSeed';
import { generatePermanentMilitaryId, generateTempRecruitId } from '../data/ethiopiaLocations';
import { OracleImportPreparedRow } from '../utils/oracleImport';
import { normalizeRecruitQuotaPlan } from '../data/recruitQuotaSeed';
import { calculateEthiopianIncomeTax } from '../utils/servicePayment';
import { computeMemberCumulativeEfficiency } from '../utils/efficiencyCalculator';
import { formatDualDate, isoToEthiopic } from '../utils/ethiopianCalendar';
import { diffEthiopicDates, resolveRankRetirementRule } from '../utils/retirementLaw';
import {
  checkBilletAssignmentEligibility,
  formatBilletError,
  normalizeBilletTitle,
} from '../utils/assignmentRules';
import { buildMilitaryIdBarcodeValue } from '../utils/barcodeGenerator';
import { CLEARANCE_RANK, ROLE_LABELS } from '../i18n/translations';

const LOCAL_STORAGE_KEY = 'endf_hr_erp_offline_cache_v1';
const OFFLINE_QUEUE_KEY = 'endf_hr_erp_offline_queue_v1';

export function collectUsedPersonIds(s: ERPState): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  const pushId = (raw?: string) => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ids.push(trimmed);
    }
  };

  for (const regId of s.usedIdRegistry ?? []) {
    pushId(regId);
  }
  for (const p of s.personnel ?? []) {
    pushId(p.militaryId);
    pushId(p.previousTempId);
  }
  for (const c of s.candidates ?? []) {
    pushId(c.applicantCode);
    pushId(c.enlistedMilitaryId);
  }
  for (const d of s.dischargeCases ?? []) {
    pushId(d.militaryId);
  }
  for (const pay of s.payrollEntries ?? []) {
    pushId(pay.militaryId);
  }
  for (const doc of s.archiveDocuments ?? []) {
    pushId(doc.militaryId);
  }
  for (const pr of s.promotions ?? []) {
    pushId(pr.militaryId);
  }
  for (const tr of s.transfers ?? []) {
    pushId(tr.militaryId);
  }
  return ids;
}

function mergeUsedIdRegistry(existingRegistry: string[] | undefined, stateSnapshot: ERPState): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  const add = (raw?: string) => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(trimmed);
    }
  };
  for (const id of existingRegistry ?? []) add(id);
  for (const id of collectUsedPersonIds(stateSnapshot)) add(id);
  return merged;
}

export function isPersonIdTaken(s: ERPState, rawId: string, excludeEntityId?: string): boolean {
  const target = rawId.trim().toLowerCase();
  if (!target) return false;

  if (
    s.personnel.some(
      (p) =>
        p.id !== excludeEntityId &&
        (p.militaryId.trim().toLowerCase() === target ||
          (p.previousTempId ? p.previousTempId.trim().toLowerCase() === target : false))
    )
  ) {
    return true;
  }

  if (
    s.candidates.some(
      (c) =>
        c.id !== excludeEntityId &&
        (c.applicantCode.trim().toLowerCase() === target ||
          (c.enlistedMilitaryId ? c.enlistedMilitaryId.trim().toLowerCase() === target : false))
    )
  ) {
    return true;
  }

  if (
    s.dischargeCases.some(
      (d) => d.personnelId !== excludeEntityId && d.militaryId.trim().toLowerCase() === target
    ) ||
    s.payrollEntries.some(
      (p) => p.personnelId !== excludeEntityId && p.militaryId.trim().toLowerCase() === target
    ) ||
    s.archiveDocuments.some(
      (a) => a.personnelId !== excludeEntityId && a.militaryId.trim().toLowerCase() === target
    ) ||
    s.promotions.some(
      (pr) => pr.personnelId !== excludeEntityId && pr.militaryId.trim().toLowerCase() === target
    ) ||
    s.transfers.some(
      (tr) => tr.personnelId !== excludeEntityId && tr.militaryId.trim().toLowerCase() === target
    )
  ) {
    return true;
  }

  const registry = s.usedIdRegistry ?? [];
  if (registry.some((regId) => regId.trim().toLowerCase() === target)) {
    if (!excludeEntityId) {
      return true;
    }
    const ownIds = new Set<string>();
    const ownPerson = s.personnel.find((p) => p.id === excludeEntityId);
    if (ownPerson) {
      if (ownPerson.militaryId) ownIds.add(ownPerson.militaryId.trim().toLowerCase());
      if (ownPerson.previousTempId) ownIds.add(ownPerson.previousTempId.trim().toLowerCase());
    }
    const ownCand = s.candidates.find((c) => c.id === excludeEntityId);
    if (ownCand) {
      if (ownCand.applicantCode) ownIds.add(ownCand.applicantCode.trim().toLowerCase());
      if (ownCand.enlistedMilitaryId) ownIds.add(ownCand.enlistedMilitaryId.trim().toLowerCase());
    }
    if (!ownIds.has(target)) {
      return true;
    }
  }

  return false;
}

interface ERPContextValue {
  state: ERPState;
  lang: Language;
  setLang: (lang: Language) => void;
  role: UserRole;
  setRole: (role: UserRole) => void;
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  isOffline: boolean;
  setIsOffline: (offline: boolean) => void;
  pendingSyncCount: number;
  lastSyncedAt: string;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  hasClearance: (required: ClearanceLevel) => boolean;
  syncNow: () => Promise<void>;
  triggerBackup: () => Promise<void>;

  // M01 Personnel CRUD
  addPersonnel: (record: Omit<PersonnelRecord, 'id' | 'changeHistory'>) => { ok: boolean; error?: string };
  updatePersonnelField: (id: string, fieldKey: keyof PersonnelRecord, fieldLabel: string, value: string | number) => void;
  updatePersonnelRecord: (id: string, patch: Partial<PersonnelRecord>) => { ok: boolean; error?: string };
  vacatePersonnelBillet: (personnelId: string) => void;
  deletePersonnel: (id: string) => void;

  // M02 Organization CRUD
  createOrgUnit: (unit: Omit<OrgUnit, 'id'>) => void;
  updateOrgUnit: (id: string, patch: Partial<OrgUnit>) => void;
  updateOrgEstablishment: (orgId: string, authorizedCount: number) => void;
  deleteOrgUnit: (id: string) => void;
  createOrgPosition: (pos: Omit<OrgJobPosition, 'id'>) => void;
  updateOrgPosition: (id: string, patch: Partial<OrgJobPosition>) => void;
  deleteOrgPosition: (id: string) => void;

  // M03 Recruitment CRUD
  createCandidate: (cand: Omit<CandidateRecord, 'id'>) => void;
  updateCandidate: (id: string, patch: Partial<CandidateRecord>) => void;
  deleteCandidate: (id: string) => void;
  enlistCandidate: (candidateId: string, contractDateIso?: string) => void;
  createRecruitQuotaPlan: (plan: Omit<RecruitQuotaPlan, 'id' | 'createdAt'>) => void;
  updateRecruitQuotaPlan: (id: string, patch: Partial<RecruitQuotaPlan>) => void;
  deleteRecruitQuotaPlan: (id: string) => void;
  importOracleContracts: (params: {
    rows: OracleImportPreparedRow[];
    targetType: 'personnel' | 'candidates';
    skipDuplicates: boolean;
  }) => { importedCount: number; skippedCount: number };

  // M04 Promotions CRUD
  createPromotion: (promo: Omit<PromotionCase, 'id'>) => void;
  updatePromotion: (id: string, patch: Partial<PromotionCase>) => void;
  deletePromotion: (id: string) => void;
  advancePromotion: (
    promotionId: string,
    decision: 'Committee Review' | 'Approved' | 'Rejected',
    effectiveDateIso?: string
  ) => void;
  createDemotion: (
    personnelId: string,
    newRankAm: string,
    newRankEn: string,
    noteAm: string,
    noteEn: string,
    previousRankDateIso?: string,
    effectiveDateIso?: string
  ) => void;

  // M05 Transfers CRUD
  createTransfer: (trf: Omit<TransferOrder, 'id'>) => { ok: boolean; error?: string };
  updateTransfer: (id: string, patch: Partial<TransferOrder>) => { ok: boolean; error?: string };
  deleteTransfer: (id: string) => void;
  approveTransfer: (transferId: string) => { ok: boolean; error?: string };

  // M06 Training CRUD
  createTraining: (trn: Omit<TrainingRecord, 'id'>) => void;
  updateTraining: (id: string, patch: Partial<TrainingRecord>) => void;
  deleteTraining: (id: string) => void;

  // M07 Appraisal & Rank-Tenure Efficiency CRUD
  focusedAppraisalMemberId: string | null;
  openMemberAppraisal: (personnelId: string) => void;
  clearFocusedAppraisalMemberId: () => void;
  createAppraisal: (apr: Omit<AppraisalRecord, 'id'>) => void;
  updateAppraisal: (id: string, patch: Partial<AppraisalRecord>) => void;
  deleteAppraisal: (id: string) => void;
  resolveAppraisalAppeal: (appraisalId: string) => void;
  saveMemberEfficiencyBatch: (
    personnelId: string,
    entries: Array<Omit<AppraisalRecord, 'id'>>
  ) => void;

  // M08 Discipline CRUD
  createDiscipline: (dis: Omit<DisciplineCase, 'id'>) => void;
  updateDiscipline: (id: string, patch: Partial<DisciplineCase>) => void;
  deleteDiscipline: (id: string) => void;

  // M09 Awards CRUD
  createAward: (awd: Omit<AwardRecord, 'id'>) => void;
  updateAward: (id: string, patch: Partial<AwardRecord>) => void;
  deleteAward: (id: string) => void;
  nominateAward: (personnelId: string, medalAm: string, medalEn: string) => void;

  // M10 Leave CRUD
  createLeave: (lv: Omit<LeaveRequest, 'id'>) => void;
  updateLeave: (id: string, patch: Partial<LeaveRequest>) => void;
  deleteLeave: (id: string) => void;
  decideLeave: (leaveId: string, status: LeaveRequest['status']) => void;

  // M11 Medical CRUD
  createMedical: (med: Omit<MedicalRecord, 'id'>) => void;
  updateMedical: (id: string, patch: Partial<MedicalRecord>) => void;
  deleteMedical: (id: string) => void;

  // M12 Payroll CRUD
  createPayroll: (pay: Omit<PayrollEntry, 'id'>) => void;
  updatePayroll: (id: string, patch: Partial<PayrollEntry>) => void;
  deletePayroll: (id: string) => void;
  syncPayrollFinance: () => void;

  // M13 Retirement & Discharge CRUD
  createDischarge: (dsc: Omit<DischargeCase, 'id'>) => void;
  updateDischarge: (id: string, patch: Partial<DischargeCase>) => void;
  deleteDischarge: (id: string) => void;
  toggleDischargeHandover: (dischargeId: string) => void;
  completeDischarge: (dischargeId: string) => void;

  // M14 Dependents & Heir Percentage CRUD
  createDependent: (dep: Omit<DependentCareRecord, 'id'>) => void;
  updateDependent: (id: string, patch: Partial<DependentCareRecord>) => void;
  deleteDependent: (id: string) => void;
  saveMemberBeneficiaryShares: (
    personnelId: string,
    allocations: Array<{ id: string; sharePercent: number }>
  ) => { ok: boolean; error?: string };

  // M15 Workforce Planning & Succession CRUD
  createSuccessionPlan: (plan: Omit<SuccessionPlanRecord, 'id' | 'lastReviewedDate'>) => void;
  updateSuccessionPlan: (id: string, patch: Partial<SuccessionPlanRecord>) => void;
  deleteSuccessionPlan: (id: string) => void;

  // M16 Clearance CRUD
  createClearance: (clr: Omit<ClearanceRecord, 'id'>) => void;
  updateClearance: (id: string, patch: Partial<ClearanceRecord>) => void;
  deleteClearance: (id: string) => void;

  // M17 Archive CRUD
  focusedArchiveTarget: { personnelId?: string; docId?: string; openAttach?: boolean } | null;
  openMemberArchive: (personnelId: string, options?: { docId?: string; openAttach?: boolean }) => void;
  clearFocusedArchiveTarget: () => void;
  toggleLegalHold: (docId: string) => void;
  addArchiveDocument: (doc: Omit<ArchiveDocument, 'id' | 'version' | 'digitizedDate'>) => string;
  updateArchiveDocument: (id: string, patch: Partial<ArchiveDocument>) => void;
  deleteArchiveDocument: (id: string) => void;

  // M19 Self-Service CRUD
  submitSelfService: (req: Omit<SelfServiceRequest, 'id' | 'submittedDate' | 'status'>) => void;
  updateSelfService: (id: string, patch: Partial<SelfServiceRequest>) => void;
  deleteSelfService: (id: string) => void;

  // M21 Workflow CRUD
  createWorkflow: (wf: Omit<WorkflowItem, 'id'>) => void;
  updateWorkflow: (id: string, patch: Partial<WorkflowItem>) => void;
  deleteWorkflow: (id: string) => void;
  signWorkflow: (workflowId: string) => void;

  // M24 Defense ID Card & Military Driving License CRUD
  focusedCredentialMemberId: string | null;
  openMemberCredentials: (personnelId: string) => void;
  clearFocusedCredentialMemberId: () => void;
  issueIdCard: (card: Omit<MilitaryIdCard, 'id'>) => string;
  updateIdCard: (id: string, patch: Partial<MilitaryIdCard>) => void;
  deleteIdCard: (id: string) => void;
  issueDrivingLicense: (license: Omit<MilitaryDrivingLicense, 'id'>) => string;
  updateDrivingLicense: (id: string, patch: Partial<MilitaryDrivingLicense>) => void;
  deleteDrivingLicense: (id: string) => void;
}

const ERPContext = createContext<ERPContextValue | null>(null);

function normalizeERPState(raw: ERPState): ERPState {
  const deps = raw.dependentCare ?? [];
  const membersNeedingShares = new Set<string>();
  const byMember = new Map<string, DependentCareRecord[]>();
  for (const d of deps) {
    const arr = byMember.get(d.personnelId) ?? [];
    arr.push(d);
    byMember.set(d.personnelId, arr);
    if (d.sharePercent === undefined) {
      membersNeedingShares.add(d.personnelId);
    }
  }
  const normalizedDeps = deps.map((d) => {
    if (!membersNeedingShares.has(d.personnelId) || d.sharePercent !== undefined) {
      return d;
    }
    const group = byMember.get(d.personnelId) ?? [d];
    const idx = group.findIndex((item) => item.id === d.id);
    const count = group.length;
    const base = Math.floor(10000 / count) / 100;
    const share = idx === count - 1 ? Math.round((100 - base * (count - 1)) * 100) / 100 : base;
    return { ...d, sharePercent: share };
  });

  const normalizedPersonnel = (raw.personnel ?? []).map((p) => {
    if (p.currentRankDate) return p;
    const refYear = 2026 - Math.max(0, Math.round(p.yearsInRank || 0));
    const fallback = p.serviceStartDate || `${refYear}-09-12`;
    return { ...p, currentRankDate: fallback };
  });

  const normalizedPromotions = (raw.promotions ?? []).map((pr) => {
    if (pr.previousRankDate) return pr;
    const owner = normalizedPersonnel.find((p) => p.id === pr.personnelId);
    return {
      ...pr,
      previousRankDate: owner?.currentRankDate || owner?.serviceStartDate || pr.effectiveDate,
    };
  });

  const existingOrgUnits = (raw.orgUnits ?? []).map((u) =>
    u.id === 'org-central' && u.code === 'CMD-C03' ? { ...u, code: '124' } : u
  );
  const existingOrgIds = new Set(existingOrgUnits.map((u) => u.id));
  const allSeedUnits = [...CENTRAL_COMMAND_SUB_UNITS, ...ALL_ENDF_DEPARTMENT_UNITS];
  const mergedOrgUnits = [
    ...existingOrgUnits,
    ...allSeedUnits.filter((u) => !existingOrgIds.has(u.id)),
  ];
  const commandHqSeedById = new Map(
    CENTRAL_COMMAND_HQ_SEED_POSITIONS.map((p) => [p.id, p])
  );
  const syncedExistingPositions = (raw.orgPositions ?? []).map(
    (p) => commandHqSeedById.get(p.id) ?? p
  );
  const existingPosIds = new Set(syncedExistingPositions.map((p) => p.id));
  const allSeedPositions = [
    ...CENTRAL_COMMAND_ORG_POSITIONS,
    ...ALL_ENDF_DEPARTMENT_POSITIONS,
  ];
  const mergedOrgPositions =
    syncedExistingPositions.length > 0
      ? [
          ...syncedExistingPositions,
          ...allSeedPositions.filter((p) => !existingPosIds.has(p.id)),
        ]
      : allSeedPositions;

  const reconciledOrgUnits = reconcileMosOrgCounts(
    mergedOrgUnits,
    mergedOrgPositions,
    normalizedPersonnel
  );

  const normalizedBase: ERPState = {
    ...raw,
    orgUnits: reconciledOrgUnits,
    orgPositions: mergedOrgPositions,
    personnel: normalizedPersonnel,
    promotions: normalizedPromotions,
    candidates: (raw.candidates ?? []).map((c) => ({
      ...c,
      vettingStatus: (c.vettingStatus as string) === 'Cleared' ? 'Fit' : c.vettingStatus,
    })),
    dependentCare: normalizedDeps,
    successionPlans: raw.successionPlans ?? INITIAL_ERP_STATE.successionPlans ?? [],
    recruitQuotaPlans: (
      raw.recruitQuotaPlans && raw.recruitQuotaPlans.length > 0
        ? raw.recruitQuotaPlans
        : INITIAL_ERP_STATE.recruitQuotaPlans ?? []
    ).map(normalizeRecruitQuotaPlan),
    idCards: (() => {
      const existing = (raw.idCards ?? []).map((c) => {
        if (c.id === 'idc-2' && c.cardCategory === 'Active Duty') {
          const nextCardNumber = c.cardNumber.replace('-ID-', '-AF-');
          return {
            ...c,
            cardCategory: 'Air Force' as const,
            cardNumber: nextCardNumber,
            barcodeValue: buildMilitaryIdBarcodeValue(
              c.militaryId,
              nextCardNumber,
              c.expiryDate,
              'AF'
            ),
            badgeNumber: c.badgeNumber ?? 'BDG-AF-2019-102',
            badgeAccessZone: c.badgeAccessZone ?? 'ZONE A · AIR FORCE BASE HQ',
          };
        }
        return c;
      });
      if (existing.length === 0) return INITIAL_ERP_STATE.idCards ?? [];
      const existingIds = new Set(existing.map((c) => c.id));
      const newSeeds = (INITIAL_ERP_STATE.idCards ?? []).filter(
        (s) =>
          !existingIds.has(s.id) &&
          (s.cardCategory === 'Defense Civilian' ||
            s.cardCategory === 'Peacekeeping Military' ||
            s.cardCategory === 'Peacekeeping Civilian' ||
            s.cardCategory === 'Navy' ||
            s.cardCategory === 'Commando & Airborne')
      );
      return newSeeds.length > 0 ? [...existing, ...newSeeds] : existing;
    })(),
    drivingLicenses: (raw.drivingLicenses ?? INITIAL_ERP_STATE.drivingLicenses ?? []).map((dl) => {
      const owner = normalizedPersonnel.find((p) => p.id === dl.personnelId);
      return {
        ...dl,
        gender: dl.gender ?? owner?.gender ?? 'M',
        licenseTier: dl.licenseTier ?? 'AUTO_RED',
        licenseGradeLabelAm: dl.licenseGradeLabelAm ?? 'አውቶ',
        licenseGradeLabelEn: dl.licenseGradeLabelEn ?? 'AUTO',
        emergencyRegionAm: dl.emergencyRegionAm ?? owner?.regionAm ?? '',
        emergencyZoneAm: dl.emergencyZoneAm ?? owner?.zoneAm ?? '',
        emergencyWoredaAm: dl.emergencyWoredaAm ?? owner?.woredaAm ?? '',
        emergencyKebeleAm: dl.emergencyKebeleAm ?? owner?.kebeleAm ?? '',
        driverPhone: dl.driverPhone ?? owner?.phone ?? '',
        authoritySignatoryAm:
          dl.authoritySignatoryAm ?? 'ብ/ጄነራል ተስፋዬ ገብሬ (የትራንስፖርት መምሪያ)',
        authoritySignatoryEn: dl.authoritySignatoryEn ?? 'Brig. Gen. Tesfaye Gebre',
      };
    }),
  };

  return {
    ...normalizedBase,
    usedIdRegistry: mergeUsedIdRegistry(raw.usedIdRegistry, normalizedBase),
  };
}

function reconcileMosOrgCounts(
  units: OrgUnit[],
  positions: OrgJobPosition[],
  personnel: PersonnelRecord[]
): OrgUnit[] {
  const childrenByParent = new Map<string, OrgUnit[]>();
  for (const u of units) {
    if (!u.parentId) continue;
    const arr = childrenByParent.get(u.parentId) ?? [];
    arr.push(u);
    childrenByParent.set(u.parentId, arr);
  }

  const centralSubtreeIds = new Set<string>();
  const centralStack = ['org-central'];
  while (centralStack.length > 0) {
    const id = centralStack.pop()!;
    if (centralSubtreeIds.has(id)) continue;
    centralSubtreeIds.add(id);
    for (const child of childrenByParent.get(id) ?? []) {
      centralStack.push(child.id);
    }
  }

  const directQuotaByCode = new Map<string, number>();
  for (const p of positions) {
    directQuotaByCode.set(
      p.structureCode,
      (directQuotaByCode.get(p.structureCode) ?? 0) + Number(p.quota || 0)
    );
  }

  const activeCountByUnitId = new Map<string, number>();
  for (const member of personnel) {
    if (member.status === 'Retired' || member.status === 'Discharged') continue;
    activeCountByUnitId.set(member.unitId, (activeCountByUnitId.get(member.unitId) ?? 0) + 1);
  }

  const getSubtreeTotals = (root: OrgUnit) => {
    const visitedIds = new Set<string>();
    const seenCodes = new Set<string>();
    const stack: OrgUnit[] = [root];
    let subtreeQuota = 0;
    let subtreeActual = 0;
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (visitedIds.has(curr.id)) continue;
      visitedIds.add(curr.id);
      if (!seenCodes.has(curr.code)) {
        seenCodes.add(curr.code);
        subtreeQuota += directQuotaByCode.get(curr.code) ?? 0;
      }
      subtreeActual += activeCountByUnitId.get(curr.id) ?? 0;
      for (const child of childrenByParent.get(curr.id) ?? []) {
        stack.push(child);
      }
    }
    return { subtreeQuota, subtreeActual };
  };

  return units.map((u) => {
    const inCentral = centralSubtreeIds.has(u.id);
    const { subtreeQuota, subtreeActual } = getSubtreeTotals(u);
    if (inCentral || u.id === 'org-hq' || subtreeQuota > 0) {
      return {
        ...u,
        authorizedCount: subtreeQuota > 0 ? subtreeQuota : u.authorizedCount,
        actualCount: subtreeActual,
      };
    }
    return u;
  });
}

export function ERPProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ERPState>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        return normalizeERPState(JSON.parse(cached) as ERPState);
      }
    } catch {
      // Fallback to seed data
    }
    return INITIAL_ERP_STATE;
  });

  const [lang, setLang] = useState<Language>('am');
  const [role, setRole] = useState<UserRole>('HR_ADMIN');
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => {
    try {
      const q = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return q ? Number(q) : 0;
    } catch {
      return 0;
    }
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(new Date().toISOString());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [focusedArchiveTarget, setFocusedArchiveTarget] = useState<{
    personnelId?: string;
    docId?: string;
    openAttach?: boolean;
  } | null>(null);

  const openMemberArchive = useCallback(
    (personnelId: string, options?: { docId?: string; openAttach?: boolean }) => {
      setFocusedArchiveTarget({ personnelId, docId: options?.docId, openAttach: options?.openAttach });
      setActiveModule('archive');
    },
    []
  );

  const clearFocusedArchiveTarget = useCallback(() => {
    setFocusedArchiveTarget(null);
  }, []);

  const [focusedCredentialMemberId, setFocusedCredentialMemberId] = useState<string | null>(null);

  const openMemberCredentials = useCallback((personnelId: string) => {
    setFocusedCredentialMemberId(personnelId);
    setActiveModule('credentials');
  }, []);

  const clearFocusedCredentialMemberId = useCallback(() => {
    setFocusedCredentialMemberId(null);
  }, []);

  const [focusedAppraisalMemberId, setFocusedAppraisalMemberId] = useState<string | null>(null);

  const openMemberAppraisal = useCallback((personnelId: string) => {
    setFocusedAppraisalMemberId(personnelId);
    setActiveModule('appraisal');
  }, []);

  const clearFocusedAppraisalMemberId = useCallback(() => {
    setFocusedAppraisalMemberId(null);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/erp/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!active || !payload) return;
        if (payload.seeded && payload.data) {
          const normalized = normalizeERPState(payload.data as ERPState);
          setState(normalized);
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
          if (payload.updatedAt) setLastSyncedAt(payload.updatedAt);
        } else {
          fetch('/api/erp/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: INITIAL_ERP_STATE }),
          }).catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistState = useCallback(
    (nextState: ERPState) => {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(nextState));
      if (isOffline) {
        setPendingSyncCount((prev) => {
          const next = prev + 1;
          localStorage.setItem(OFFLINE_QUEUE_KEY, String(next));
          return next;
        });
        return;
      }
      fetch('/api/erp/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: nextState }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((res) => {
          if (res?.updatedAt) setLastSyncedAt(res.updatedAt);
        })
        .catch(() => {
          setPendingSyncCount((prev) => {
            const next = prev + 1;
            localStorage.setItem(OFFLINE_QUEUE_KEY, String(next));
            return next;
          });
        });
    },
    [isOffline]
  );

  const commitState = useCallback(
    (updater: (prev: ERPState) => ERPState, audit?: { module: string; action: string; target: string }) => {
      setState((prev) => {
        const updated = updater(prev);
        const withRegistry: ERPState = {
          ...updated,
          usedIdRegistry: mergeUsedIdRegistry(prev.usedIdRegistry, updated),
        };
        const withAudit: ERPState = audit
          ? {
              ...withRegistry,
              auditLogs: [
                {
                  id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                  timestamp: new Date().toISOString(),
                  actorRole: role,
                  actorName: ROLE_LABELS[role].am,
                  module: audit.module,
                  action: audit.action,
                  target: audit.target,
                  clearanceContext: ROLE_LABELS[role].clearance,
                },
                ...withRegistry.auditLogs,
              ].slice(0, 150),
            }
          : withRegistry;
        persistState(withAudit);
        return withAudit;
      });
    },
    [persistState, role]
  );

  const hasClearance = useCallback(
    (required: ClearanceLevel) => {
      const userRank = CLEARANCE_RANK[ROLE_LABELS[role].clearance];
      const reqRank = CLEARANCE_RANK[required];
      return userRank >= reqRank;
    },
    [role]
  );

  const syncNow = useCallback(async () => {
    try {
      const res = await fetch('/api/erp/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      });
      if (res.ok) {
        const data = await res.json();
        setPendingSyncCount(0);
        localStorage.setItem(OFFLINE_QUEUE_KEY, '0');
        setLastSyncedAt(data.updatedAt || new Date().toISOString());
        setIsOffline(false);
        showToast(lang === 'am' ? 'ሁሉም መዝገቦች ከዋናው ዳታ ሴንተር ጋር ተመሳስለዋል' : 'All records synced to on-premise server');
      }
    } catch {
      showToast(lang === 'am' ? 'ከዋናው ሰርቨር ጋር መገናኘት አልተቻለም' : 'Unable to reach on-premise server');
    }
  }, [lang, showToast, state]);

  const triggerBackup = useCallback(async () => {
    try {
      await fetch('/api/erp/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      });
      const res = await fetch('/api/erp/backup', { method: 'POST' });
      if (res.ok) {
        const now = new Date().toISOString();
        commitState((prev) => ({ ...prev, lastBackupAt: now }), {
          module: 'System Backup',
          action: 'CREATE_3COPY_BACKUP',
          target: 'ENDF-ONPREM-DB',
        });
        showToast(lang === 'am' ? 'የ3-ቅጂ ምትኬ በስኬት ተፈጥሯል' : '3-copy disaster recovery backup completed');
      }
    } catch {
      showToast(lang === 'am' ? 'ምትኬ መፍጠር አልተቻለም' : 'Backup failed');
    }
  }, [commitState, lang, showToast, state]);

  // Helper messages
  const msgCreated = lang === 'am' ? 'አዲስ መዝገብ ተፈጥሯል' : 'Record created';
  const msgUpdated = lang === 'am' ? 'መዝገቡ ተዘምኗል' : 'Record updated';
  const msgDeleted = lang === 'am' ? 'መዝገቡ ተሰርዟል' : 'Record deleted';

  // M01 Personnel CRUD
  const addPersonnel = useCallback(
    (record: Omit<PersonnelRecord, 'id' | 'changeHistory'>): { ok: boolean; error?: string } => {
      const cleanMilId = record.militaryId.trim();
      if (!cleanMilId) {
        return {
          ok: false,
          error: lang === 'am' ? 'የወታደራዊ መለያ ቁጥር መሞላት አለበት' : 'Military ID is required',
        };
      }
      if (
        isPersonIdTaken(state, cleanMilId) ||
        (record.previousTempId && isPersonIdTaken(state, record.previousTempId))
      ) {
        const err =
          lang === 'am'
            ? `መለያ ቁጥር (${cleanMilId}) ቀድሞ ለሌላ ሰው ተሰጥቷል — አንድ መለያ ቁጥር ለአንድ ሰው ብቻ ነው`
            : `ID ${cleanMilId} is already assigned to another person — one ID per person only`;
        showToast(err);
        return { ok: false, error: err };
      }
      const dupFin = state.personnel.some(
        (p) => p.nationalId.trim().toLowerCase() === record.nationalId.trim().toLowerCase()
      );
      if (dupFin) {
        return {
          ok: false,
          error: lang === 'am' ? 'ይህ የፋይዳ መታወቂያ ቁጥር ቀድሞ ተመዝግቧል' : 'Duplicate National Fayda ID detected',
        };
      }

      const candidateRank = {
        rankCode: record.rankCode,
        rankAm: record.rankAm,
        rankEn: record.rankEn,
      };
      const eligibility = checkBilletAssignmentEligibility({
        orgUnits: state.orgUnits,
        orgPositions: state.orgPositions ?? [],
        personnel: state.personnel,
        targetUnitId: record.unitId,
        targetPositionId: record.positionId,
        targetPositionTitleAm: record.positionAm,
        requireMosSelectionWhenAvailable: true,
        candidateRank,
      });
      if (!eligibility.allowed) {
        const err = formatBilletError(eligibility, lang);
        showToast(err);
        return { ok: false, error: err };
      }

      const resolvedUnit = eligibility.unit;
      const resolvedPos = eligibility.position;
      const newId = `per-${Date.now()}`;
      const fullRecord: PersonnelRecord = {
        ...record,
        unitNameAm: resolvedUnit?.nameAm ?? record.unitNameAm,
        unitNameEn: resolvedUnit?.nameEn ?? record.unitNameEn,
        positionId: resolvedPos?.id ?? record.positionId,
        jobTitleCode: resolvedPos?.jobTitleCode ?? record.jobTitleCode,
        positionAm: resolvedPos?.jobTitleNameAm ?? record.positionAm,
        positionEn: record.positionEn || resolvedPos?.jobTitleNameAm || record.positionAm,
        id: newId,
        changeHistory: [
          {
            id: `ch-${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: ROLE_LABELS[role].am,
            field: lang === 'am' ? 'መጀመሪያ ምዝገባ' : 'Initial Enlistment',
            oldValue: '—',
            newValue: `${record.militaryId}${resolvedPos ? ` (${resolvedPos.jobTitleNameAm})` : ''}`,
          },
        ],
      };

      const tax = Math.round((record.baseSalaryETB + record.dutyAllowanceETB) * 0.18);
      const pension = Math.round(record.baseSalaryETB * 0.07);

      commitState(
        (prev) => {
          if (
            isPersonIdTaken(prev, cleanMilId) ||
            (record.previousTempId && isPersonIdTaken(prev, record.previousTempId))
          ) {
            return prev;
          }
          const prevEligibility = checkBilletAssignmentEligibility({
            orgUnits: prev.orgUnits,
            orgPositions: prev.orgPositions ?? [],
            personnel: prev.personnel,
            targetUnitId: record.unitId,
            targetPositionId: fullRecord.positionId,
            targetPositionTitleAm: fullRecord.positionAm,
            requireMosSelectionWhenAvailable: true,
            candidateRank,
          });
          if (!prevEligibility.allowed) {
            return prev;
          }
          const nextPersonnel = [fullRecord, ...prev.personnel];
          const bumpedUnits = prev.orgUnits.map((u) =>
            u.id === record.unitId ? { ...u, actualCount: u.actualCount + 1 } : u
          );
          return {
            ...prev,
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(bumpedUnits, prev.orgPositions ?? [], nextPersonnel),
            payrollEntries: [
              {
                id: `pay-${Date.now()}`,
                personnelId: newId,
                militaryId: record.militaryId,
                memberNameAm: record.fullNameAm,
                memberNameEn: record.fullNameEn,
                rankAm: record.rankAm,
                rankEn: record.rankEn,
                bankAccount: record.bankAccount,
                basePay: record.baseSalaryETB,
                dutyAllowance: record.dutyAllowanceETB,
                incomeTax: tax,
                pensionEmployee: pension,
                loanDeduction: 0,
                netPay: record.baseSalaryETB + record.dutyAllowanceETB - tax - pension,
                financeSynced: false,
              },
              ...prev.payrollEntries,
            ],
          };
        },
        { module: 'Personnel Master Data', action: 'CREATE_PERSONNEL', target: record.militaryId }
      );
      showToast(lang === 'am' ? `${record.fullNameAm} በዋና መዝገብ ተመዝግቧል` : `${record.fullNameEn} registered`);
      return { ok: true };
    },
    [commitState, lang, role, showToast, state]
  );

  const updatePersonnelField = useCallback(
    (id: string, fieldKey: keyof PersonnelRecord, fieldLabel: string, value: string | number) => {
      if (
        (fieldKey === 'militaryId' || fieldKey === 'previousTempId') &&
        isPersonIdTaken(state, String(value), id)
      ) {
        showToast(
          lang === 'am'
            ? 'ይህ መለያ ቁጥር ቀድሞ ለሌላ ሰው ተሰጥቷል — መደጋገም አይቻልም'
            : 'This ID is already assigned to another person'
        );
        return;
      }
      if (
        fieldKey === 'nationalId' &&
        state.personnel.some(
          (p) => p.id !== id && p.nationalId.trim().toLowerCase() === String(value).trim().toLowerCase()
        )
      ) {
        showToast(lang === 'am' ? 'ይህ የፋይዳ መታወቂያ ቁጥር ቀድሞ ተመዝግቧል' : 'Duplicate Fayda ID');
        return;
      }
      commitState(
        (prev) => ({
          ...prev,
          personnel: prev.personnel.map((p) => {
            if (p.id !== id) return p;
            const oldVal = String(p[fieldKey] ?? '');
            return {
              ...p,
              [fieldKey]: value,
              changeHistory: [
                {
                  id: `ch-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  actor: ROLE_LABELS[role].am,
                  field: fieldLabel,
                  oldValue: oldVal,
                  newValue: String(value),
                },
                ...p.changeHistory,
              ],
            };
          }),
        }),
        { module: 'Personnel Master Data', action: `UPDATE_${String(fieldKey).toUpperCase()}`, target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, lang, msgUpdated, role, showToast, state]
  );

  const updatePersonnelRecord = useCallback(
    (id: string, patch: Partial<PersonnelRecord>): { ok: boolean; error?: string } => {
      if (patch.militaryId !== undefined && isPersonIdTaken(state, patch.militaryId, id)) {
        const err =
          lang === 'am'
            ? `መለያ ቁጥር (${patch.militaryId}) ቀድሞ ለሌላ ሰው ተሰጥቷል — መደጋገም አይቻልም`
            : `ID ${patch.militaryId} is already assigned to another person`;
        showToast(err);
        return { ok: false, error: err };
      }
      if (patch.previousTempId !== undefined && isPersonIdTaken(state, patch.previousTempId, id)) {
        const err =
          lang === 'am'
            ? `ጊዛዊ መለያ (${patch.previousTempId}) ቀድሞ ለሌላ ሰው ተሰጥቷል`
            : `Temp ID ${patch.previousTempId} is already assigned`;
        showToast(err);
        return { ok: false, error: err };
      }
      if (
        patch.nationalId !== undefined &&
        state.personnel.some(
          (p) => p.id !== id && p.nationalId.trim().toLowerCase() === patch.nationalId!.trim().toLowerCase()
        )
      ) {
        const err = lang === 'am' ? 'ይህ የፋይዳ መታወቂያ ቁጥር ቀድሞ ተመዝግቧል' : 'Duplicate Fayda ID';
        showToast(err);
        return { ok: false, error: err };
      }

      const existing = state.personnel.find((p) => p.id === id);
      const nextStatus = patch.status ?? existing?.status ?? 'Active';
      const nextIsActive = nextStatus !== 'Retired' && nextStatus !== 'Discharged';
      const prevIsActive = existing ? existing.status !== 'Retired' && existing.status !== 'Discharged' : true;
      const nextUnitId = patch.unitId ?? existing?.unitId ?? '';
      const nextPositionId = 'positionId' in patch ? patch.positionId : existing?.positionId;
      const nextPositionAm = patch.positionAm ?? existing?.positionAm ?? '';
      const nextRank = {
        rankCode: patch.rankCode ?? existing?.rankCode,
        rankAm: patch.rankAm ?? existing?.rankAm,
        rankEn: patch.rankEn ?? existing?.rankEn,
      };

      const isExplicitVacate =
        'positionId' in patch &&
        !patch.positionId &&
        (patch.positionAm === 'ከመደብ የተነሳ (ክፍት)' || patch.positionAm === 'Vacated / Awaiting Assignment');

      const rankChangedOnLinkedBillet = Boolean(
        existing &&
          nextPositionId &&
          ((patch.rankCode !== undefined && patch.rankCode !== existing.rankCode) ||
            (patch.rankAm !== undefined &&
              normalizeBilletTitle(patch.rankAm) !== normalizeBilletTitle(existing.rankAm)))
      );

      const assignmentChanged = Boolean(
        existing &&
          nextIsActive &&
          (nextUnitId !== existing.unitId ||
            ('positionId' in patch && patch.positionId !== existing.positionId) ||
            (patch.positionAm !== undefined &&
              normalizeBilletTitle(patch.positionAm) !== normalizeBilletTitle(existing.positionAm)) ||
            (!prevIsActive && nextIsActive) ||
            rankChangedOnLinkedBillet)
      );

      let resolvedPosition: OrgJobPosition | undefined;
      let resolvedUnit: OrgUnit | undefined;

      if (assignmentChanged && !isExplicitVacate) {
        const eligibility = checkBilletAssignmentEligibility({
          orgUnits: state.orgUnits,
          orgPositions: state.orgPositions ?? [],
          personnel: state.personnel,
          targetUnitId: nextUnitId,
          targetPositionId: nextPositionId,
          targetPositionTitleAm: nextPositionAm,
          excludePersonnelId: id,
          requireMosSelectionWhenAvailable: true,
          candidateRank: nextRank,
        });
        if (!eligibility.allowed) {
          const err = formatBilletError(eligibility, lang);
          showToast(err);
          return { ok: false, error: err };
        }
        resolvedPosition = eligibility.position;
        resolvedUnit = eligibility.unit;
      }

      const effectivePatch: Partial<PersonnelRecord> = {
        ...patch,
        ...(resolvedUnit
          ? { unitNameAm: resolvedUnit.nameAm, unitNameEn: resolvedUnit.nameEn }
          : {}),
        ...(resolvedPosition
          ? {
              positionId: resolvedPosition.id,
              jobTitleCode: resolvedPosition.jobTitleCode,
              positionAm: resolvedPosition.jobTitleNameAm,
              positionEn: patch.positionEn || resolvedPosition.jobTitleNameAm,
            }
          : isExplicitVacate || !nextIsActive
          ? {
              positionId: undefined,
              jobTitleCode: undefined,
            }
          : assignmentChanged && !resolvedPosition
          ? {
              positionId: undefined,
              jobTitleCode: undefined,
            }
          : {}),
      };

      commitState(
        (prev) => {
          if (assignmentChanged && !isExplicitVacate) {
            const prevCheck = checkBilletAssignmentEligibility({
              orgUnits: prev.orgUnits,
              orgPositions: prev.orgPositions ?? [],
              personnel: prev.personnel,
              targetUnitId: nextUnitId,
              targetPositionId: effectivePatch.positionId ?? nextPositionId,
              targetPositionTitleAm: effectivePatch.positionAm ?? nextPositionAm,
              excludePersonnelId: id,
              requireMosSelectionWhenAvailable: true,
              candidateRank: nextRank,
            });
            if (!prevCheck.allowed) return prev;
          }
          const nextPersonnel = prev.personnel.map((p) => {
            if (p.id !== id) return p;
            const changedKeys = Object.keys(effectivePatch).filter(
              (k) =>
                String(p[k as keyof PersonnelRecord] ?? '') !==
                String(effectivePatch[k as keyof PersonnelRecord] ?? '')
            );
            const newHistory = changedKeys.map((k, idx) => ({
              id: `ch-${Date.now()}-${idx}`,
              timestamp: new Date().toISOString(),
              actor: ROLE_LABELS[role].am,
              field: k,
              oldValue: String(p[k as keyof PersonnelRecord] ?? ''),
              newValue: String(effectivePatch[k as keyof PersonnelRecord] ?? ''),
            }));
            const merged = { ...p, ...effectivePatch };
            const rankDateIso = merged.currentRankDate || merged.oathDate || merged.serviceStartDate;
            const syncedYearsInRank =
              effectivePatch.currentRankDate !== undefined && rankDateIso
                ? Number(
                    diffEthiopicDates(
                      isoToEthiopic(rankDateIso),
                      isoToEthiopic(new Date().toISOString().slice(0, 10))
                    ).exactYears.toFixed(1)
                  )
                : merged.yearsInRank;
            return {
              ...merged,
              yearsInRank: syncedYearsInRank,
              changeHistory: [...newHistory, ...p.changeHistory],
            };
          });
          return {
            ...prev,
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(prev.orgUnits, prev.orgPositions ?? [], nextPersonnel),
          };
        },
        { module: 'Personnel Master Data', action: 'UPDATE_PERSONNEL_RECORD', target: id }
      );
      showToast(msgUpdated);
      return { ok: true };
    },
    [commitState, lang, msgUpdated, role, showToast, state]
  );

  const vacatePersonnelBillet = useCallback(
    (personnelId: string) => {
      const target = state.personnel.find((p) => p.id === personnelId);
      if (!target) return;
      commitState(
        (prev) => {
          const nextPersonnel = prev.personnel.map((p) =>
            p.id === personnelId
              ? {
                  ...p,
                  positionId: undefined,
                  jobTitleCode: undefined,
                  positionAm: 'ከመደብ የተነሳ (ክፍት)',
                  positionEn: 'Vacated / Awaiting Assignment',
                  changeHistory: [
                    {
                      id: `ch-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      actor: ROLE_LABELS[role].am,
                      field: 'ከስራ መደብ ማንሳት (Vacate Billet)',
                      oldValue: target.positionAm,
                      newValue: 'ከመደብ የተነሳ (ክፍት)',
                    },
                    ...p.changeHistory,
                  ],
                }
              : p
          );
          return {
            ...prev,
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(prev.orgUnits, prev.orgPositions ?? [], nextPersonnel),
          };
        },
        { module: 'Organization & Posts', action: 'VACATE_BILLET', target: target.militaryId }
      );
      showToast(
        lang === 'am'
          ? `${target.fullNameAm} ከመደቡ ተነስተዋል — መደቡ ለሌላ ምደባ ክፍት ሆኗል`
          : `${target.fullNameEn} vacated — billet is now open for assignment`
      );
    },
    [commitState, lang, role, showToast, state.personnel]
  );

  const deletePersonnel = useCallback(
    (id: string) => {
      const target = state.personnel.find((p) => p.id === id);
      commitState(
        (prev) => {
          const nextPersonnel = prev.personnel.filter((p) => p.id !== id);
          const adjustedUnits = target
            ? prev.orgUnits.map((u) =>
                u.id === target.unitId ? { ...u, actualCount: Math.max(0, u.actualCount - 1) } : u
              )
            : prev.orgUnits;
          return {
            ...prev,
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(adjustedUnits, prev.orgPositions ?? [], nextPersonnel),
          };
        },
        { module: 'Personnel Master Data', action: 'DELETE_PERSONNEL', target: target?.militaryId ?? id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast, state.personnel]
  );

  // M02 Organization CRUD
  const createOrgUnit = useCallback(
    (unit: Omit<OrgUnit, 'id'>) => {
      const id = `org-${Date.now()}`;
      commitState(
        (prev) => ({
          ...prev,
          orgUnits: reconcileMosOrgCounts(
            [...prev.orgUnits, { ...unit, id }],
            prev.orgPositions ?? [],
            prev.personnel
          ),
        }),
        {
          module: 'Organization & Posts',
          action: 'CREATE_ORG_UNIT',
          target: unit.code,
        }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateOrgUnit = useCallback(
    (id: string, patch: Partial<OrgUnit>) => {
      commitState(
        (prev) => ({
          ...prev,
          orgUnits: reconcileMosOrgCounts(
            prev.orgUnits.map((u) => (u.id === id ? { ...u, ...patch } : u)),
            prev.orgPositions ?? [],
            prev.personnel
          ),
        }),
        { module: 'Organization & Posts', action: 'UPDATE_ORG_UNIT', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const updateOrgEstablishment = useCallback(
    (orgId: string, authorizedCount: number) => {
      commitState(
        (prev) => ({
          ...prev,
          orgUnits: prev.orgUnits.map((u) =>
            u.id === orgId
              ? {
                  ...u,
                  authorizedCount,
                  lastChangeDate: new Date().toISOString().slice(0, 10),
                  lastChangeNoteAm: `የተፈቀደ መደብ ቁጥር ወደ ${authorizedCount} ተስተካከለ`,
                  lastChangeNoteEn: `Authorized establishment updated to ${authorizedCount}`,
                }
              : u
          ),
        }),
        { module: 'Organization & Posts', action: 'UPDATE_ESTABLISHMENT', target: orgId }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteOrgUnit = useCallback(
    (id: string) => {
      commitState(
        (prev) => {
          const remaining = prev.orgUnits.filter((u) => u.id !== id);
          return {
            ...prev,
            orgUnits: reconcileMosOrgCounts(remaining, prev.orgPositions ?? [], prev.personnel),
          };
        },
        { module: 'Organization & Posts', action: 'DELETE_ORG_UNIT', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const syncUnitQuotaFromPositions = (
    units: OrgUnit[],
    positions: OrgJobPosition[],
    personnel: PersonnelRecord[],
    code: string
  ): OrgUnit[] => {
    const codeQuota = positions
      .filter((p) => p.structureCode === code)
      .reduce((sum, p) => sum + Number(p.quota || 0), 0);
    const updatedLeaf = units.map((u) =>
      u.code === code && u.level !== 'Command'
        ? { ...u, authorizedCount: codeQuota, lastChangeDate: new Date().toISOString().slice(0, 10) }
        : u
    );
    return reconcileMosOrgCounts(updatedLeaf, positions, personnel);
  };

  const createOrgPosition = useCallback(
    (pos: Omit<OrgJobPosition, 'id'>) => {
      const id = `pos-${Date.now()}`;
      commitState(
        (prev) => {
          const current = prev.orgPositions ?? [];
          const nextPositions = [...current, { ...pos, id, rowNumber: current.length + 1 }];
          return {
            ...prev,
            orgPositions: nextPositions,
            orgUnits: syncUnitQuotaFromPositions(
              prev.orgUnits,
              nextPositions,
              prev.personnel,
              pos.structureCode
            ),
          };
        },
        { module: 'Organization & Posts', action: 'CREATE_MOS_POSITION', target: `${pos.structureCode}:${pos.jobTitleCode}` }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateOrgPosition = useCallback(
    (id: string, patch: Partial<OrgJobPosition>) => {
      commitState(
        (prev) => {
          const current = prev.orgPositions ?? [];
          const existing = current.find((p) => p.id === id);
          const nextPositions = current.map((p) => (p.id === id ? { ...p, ...patch } : p));
          let nextUnits = prev.orgUnits;
          if (existing) {
            nextUnits = syncUnitQuotaFromPositions(nextUnits, nextPositions, prev.personnel, existing.structureCode);
          }
          if (patch.structureCode && patch.structureCode !== existing?.structureCode) {
            nextUnits = syncUnitQuotaFromPositions(nextUnits, nextPositions, prev.personnel, patch.structureCode);
          }
          return { ...prev, orgPositions: nextPositions, orgUnits: nextUnits };
        },
        { module: 'Organization & Posts', action: 'UPDATE_MOS_POSITION', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteOrgPosition = useCallback(
    (id: string) => {
      commitState(
        (prev) => {
          const current = prev.orgPositions ?? [];
          const target = current.find((p) => p.id === id);
          const nextPositions = current.filter((p) => p.id !== id);
          return {
            ...prev,
            orgPositions: nextPositions,
            orgUnits: target
              ? syncUnitQuotaFromPositions(prev.orgUnits, nextPositions, prev.personnel, target.structureCode)
              : prev.orgUnits,
          };
        },
        { module: 'Organization & Posts', action: 'DELETE_MOS_POSITION', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M03 Recruitment CRUD
  const createCandidate = useCallback(
    (cand: Omit<CandidateRecord, 'id'>) => {
      if (!cand.applicantCode.trim() || isPersonIdTaken(state, cand.applicantCode)) {
        showToast(
          lang === 'am'
            ? `መለያ ቁጥር (${cand.applicantCode}) ቀድሞ ለሌላ ሰው ተሰጥቷል — መደጋገም አይቻልም`
            : `Applicant ID ${cand.applicantCode} is already assigned to another person`
        );
        return;
      }
      commitState(
        (prev) => {
          if (!cand.applicantCode.trim() || isPersonIdTaken(prev, cand.applicantCode)) {
            return prev;
          }
          return {
            ...prev,
            candidates: [{ ...cand, id: `cand-${Date.now()}` }, ...prev.candidates],
          };
        },
        { module: 'Recruitment & Vetting', action: 'CREATE_CANDIDATE', target: cand.applicantCode }
      );
      showToast(msgCreated);
    },
    [commitState, lang, msgCreated, showToast, state]
  );

  const updateCandidate = useCallback(
    (id: string, patch: Partial<CandidateRecord>) => {
      if (patch.applicantCode !== undefined && isPersonIdTaken(state, patch.applicantCode, id)) {
        showToast(
          lang === 'am'
            ? `ጊዛዊ መለያ (${patch.applicantCode}) ቀድሞ ለሌላ ሰው ተሰጥቷል`
            : `Applicant ID ${patch.applicantCode} is already assigned`
        );
        return;
      }
      if (patch.enlistedMilitaryId !== undefined && isPersonIdTaken(state, patch.enlistedMilitaryId, id)) {
        showToast(
          lang === 'am'
            ? `ቋሚ መለያ (${patch.enlistedMilitaryId}) ቀድሞ ለሌላ ሰው ተሰጥቷል`
            : `Military ID ${patch.enlistedMilitaryId} is already assigned`
        );
        return;
      }
      commitState(
        (prev) => ({
          ...prev,
          candidates: prev.candidates.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        { module: 'Recruitment & Vetting', action: 'UPDATE_CANDIDATE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, lang, msgUpdated, showToast, state]
  );

  const deleteCandidate = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, candidates: prev.candidates.filter((c) => c.id !== id) }),
        { module: 'Recruitment & Vetting', action: 'DELETE_CANDIDATE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const enlistCandidate = useCallback(
    (candidateId: string, contractDateIso?: string) => {
      const cand = state.candidates.find((c) => c.id === candidateId);
      if (!cand || cand.status === 'Enlisted' || cand.enlistedMilitaryId) return;
      if (cand.vettingStatus === 'Flagged') {
        showToast(
          lang === 'am'
            ? 'በማጣራት የተከለከለ (Flagged) አመልካች ቃለመሃላ እና ቅጥር አይፈጸምም'
            : 'Cannot enlist a flagged candidate'
        );
        return;
      }
      const alreadyEnlistedTemp = state.personnel.some(
        (p) => p.previousTempId?.trim().toLowerCase() === cand.applicantCode.trim().toLowerCase()
      );
      if (alreadyEnlistedTemp) {
        showToast(
          lang === 'am'
            ? `ይህ ጊዛዊ መለያ (${cand.applicantCode}) ቀድሞ ለተቀጠረ አባል ተመዝግቧል`
            : `Temp ID ${cand.applicantCode} is already enlisted`
        );
        return;
      }
      const trainingCenter = RECRUIT_TRAINING_CENTERS.find((tc) => tc.id === cand.targetUnitId);
      const unit =
        state.orgUnits.find((u) => u.id === (trainingCenter ? trainingCenter.orgUnitId : cand.targetUnitId)) ||
        state.orgUnits[0];
      const contractIso = (contractDateIso || cand.oathDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const newMilId = generatePermanentMilitaryId({
        existingMilitaryIds: collectUsedPersonIds(state),
        entryDateIso: contractIso,
      });
      const newPerId = `per-${Date.now()}`;
      const entryTax = calculateEthiopianIncomeTax(8500).tax;
      const entryPension = Math.round(8500 * 0.07);

      const newMember: PersonnelRecord = {
        id: newPerId,
        militaryId: newMilId,
        previousTempId: cand.applicantCode,
        fullNameAm: cand.fullNameAm,
        fullNameEn: cand.fullNameEn,
        photoUrl: PORTRAIT_ENLISTED,
        gender: cand.gender,
        birthDate: cand.birthDate,
        birthPlaceAm: [cand.kebeleAm, cand.woredaAm, cand.zoneAm, cand.regionAm].filter(Boolean).join('፣ '),
        birthPlaceEn: [cand.kebeleEn, cand.woredaEn, cand.zoneEn, cand.regionEn].filter(Boolean).join(', '),
        regionAm: cand.regionAm,
        regionEn: cand.regionEn,
        zoneAm: cand.zoneAm,
        zoneEn: cand.zoneEn,
        woredaAm: cand.woredaAm,
        woredaEn: cand.woredaEn,
        kebeleAm: cand.kebeleAm,
        kebeleEn: cand.kebeleEn,
        religionAm: 'በፖሊሲ የተገደበ',
        religionEn: 'Policy Restricted',
        nationalId: `FIN-${Math.floor(1000 + Math.random() * 8999)}-2019`,
        bankAccount: `CBE-1000${Math.floor(100000000 + Math.random() * 899999999)}`,
        phone: '+251-911-000112',
        addressAm: trainingCenter ? trainingCenter.locationAm : unit.locationAm,
        addressEn: trainingCenter ? trainingCenter.locationEn : unit.locationEn,
        educationAm: cand.educationAm,
        educationEn: cand.educationEn,
        professionAm: 'አዲስ ምልምል መኮንን/ወታደር',
        professionEn: 'Newly Enlisted Specialist',
        languages: ['አማርኛ', 'English'],
        biometricStatus: 'Enrolled',
        biometricHash: `BIO-SHA256-${Date.now()}-ENDF`,
        rankCode: 'PVT',
        rankAm: 'መሰረታዊ ወታደር',
        rankEn: 'Private',
        yearsInRank: 0.1,
        currentRankDate: contractIso,
        serviceStartDate: contractIso,
        oathDate: contractIso,
        unitId: unit.id,
        unitNameAm: trainingCenter ? trainingCenter.locationAm : unit.nameAm,
        unitNameEn: trainingCenter ? trainingCenter.locationEn : unit.nameEn,
        commandAm: unit.nameAm,
        commandEn: unit.nameEn,
        positionAm: trainingCenter ? `${trainingCenter.am} ማሰልጠኛ ሰልጣኝ` : 'ምድብተኛ አባል',
        positionEn: trainingCenter ? `${trainingCenter.en} Trainee` : 'Assigned Personnel',
        clearanceLevel: 'Restricted',
        fitnessCategory: 'A1',
        status: trainingCenter ? 'Training' : 'Active',
        baseSalaryETB: 8500,
        dutyAllowanceETB: 2200,
        latestAppraisalScore: 85,
        leaveBalanceDays: 30,
        changeHistory: [
          {
            id: `ch-${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: ROLE_LABELS[role].am,
            field: 'ቃለመሃላ እና የቅጥር ውል (ጊዛዊ መለያ እንደ ታሪክ ተይዞ → ቋሚ 8-ዲጂት መለያ)',
            oldValue: cand.applicantCode,
            newValue: newMilId,
          },
        ],
      };

      commitState(
        (prev) => {
          const prevCand = prev.candidates.find((c) => c.id === candidateId);
          if (!prevCand || prevCand.status === 'Enlisted' || prevCand.enlistedMilitaryId) {
            return prev;
          }
          if (
            prev.personnel.some(
              (p) => p.previousTempId?.trim().toLowerCase() === prevCand.applicantCode.trim().toLowerCase()
            )
          ) {
            return prev;
          }
          const safeMilId = isPersonIdTaken(prev, newMilId)
            ? generatePermanentMilitaryId({
                existingMilitaryIds: collectUsedPersonIds(prev),
                entryDateIso: contractIso,
              })
            : newMilId;
          const safeMember: PersonnelRecord =
            safeMilId === newMilId
              ? newMember
              : {
                  ...newMember,
                  militaryId: safeMilId,
                  changeHistory: [
                    {
                      ...newMember.changeHistory[0],
                      newValue: safeMilId,
                    },
                  ],
                };
          const nextPersonnel = [safeMember, ...prev.personnel];
          const bumpedUnits = prev.orgUnits.map((u) =>
            u.id === unit.id ? { ...u, actualCount: u.actualCount + 1 } : u
          );
          return {
            ...prev,
            candidates: prev.candidates.map((c) =>
              c.id === candidateId
                ? {
                    ...c,
                    oathSigned: true,
                    oathDate: contractIso,
                    status: 'Enlisted',
                    enlistedMilitaryId: safeMilId,
                  }
                : c
            ),
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(bumpedUnits, prev.orgPositions ?? [], nextPersonnel),
            payrollEntries: [
              {
                id: `pay-${Date.now()}`,
                personnelId: newPerId,
                militaryId: safeMilId,
                memberNameAm: prevCand.fullNameAm,
                memberNameEn: prevCand.fullNameEn,
                rankAm: 'መሰረታዊ ወታደር',
                rankEn: 'Private',
                bankAccount: safeMember.bankAccount,
                basePay: 8500,
                dutyAllowance: 2200,
                incomeTax: entryTax,
                pensionEmployee: entryPension,
                loanDeduction: 0,
                netPay: 8500 + 2200 - entryTax - entryPension,
                financeSynced: false,
              },
              ...prev.payrollEntries,
            ],
          };
        },
        { module: 'Recruitment & Vetting', action: 'OATH_AND_ENLIST', target: `${cand.applicantCode} -> ${newMilId}` }
      );
      showToast(
        lang === 'am'
          ? `ቃለመሃላ ተፈጽሟል — የምልምል መለያ (${cand.applicantCode}) እንደ ታሪክ ተይዞ አዲስ 8-ዲጂት መለያ ${newMilId} ተሰጥቷል`
          : `Oath completed — temp ID ${cand.applicantCode} kept in history; new 8-digit ID ${newMilId} assigned`
      );
    },
    [commitState, lang, role, showToast, state]
  );

  const createRecruitQuotaPlan = useCallback(
    (plan: Omit<RecruitQuotaPlan, 'id' | 'createdAt'>) => {
      const created: RecruitQuotaPlan = {
        ...plan,
        id: `plan-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      commitState(
        (prev) => ({
          ...prev,
          recruitQuotaPlans: [created, ...(prev.recruitQuotaPlans ?? [])],
        }),
        {
          module: 'Recruitment Quota Plan',
          action: 'CREATE_QUOTA_PLAN',
          target: `EC ${plan.fiscalYearEc} (Round ${plan.intakeRound})`,
        }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateRecruitQuotaPlan = useCallback(
    (id: string, patch: Partial<RecruitQuotaPlan>) => {
      commitState(
        (prev) => ({
          ...prev,
          recruitQuotaPlans: (prev.recruitQuotaPlans ?? []).map((pl) =>
            pl.id === id ? { ...pl, ...patch } : pl
          ),
        }),
        {
          module: 'Recruitment Quota Plan',
          action: 'UPDATE_QUOTA_PLAN',
          target: id,
        }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteRecruitQuotaPlan = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({
          ...prev,
          recruitQuotaPlans: (prev.recruitQuotaPlans ?? []).filter((pl) => pl.id !== id),
        }),
        {
          module: 'Recruitment Quota Plan',
          action: 'DELETE_QUOTA_PLAN',
          target: id,
        }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const importOracleContracts = useCallback(
    ({
      rows,
      targetType,
      skipDuplicates,
    }: {
      rows: OracleImportPreparedRow[];
      targetType: 'personnel' | 'candidates';
      skipDuplicates: boolean;
    }): { importedCount: number; skippedCount: number } => {
      const validRows = rows.filter((r) => r.valid);
      if (validRows.length === 0) return { importedCount: 0, skippedCount: rows.length };

      let importedCount = 0;
      let skippedCount = rows.length - validRows.length;
      const nowMs = Date.now();

      commitState(
        (prev) => {
          const usedIds = new Set<string>(collectUsedPersonIds(prev).map((x) => x.toLowerCase()));
          const usedNationalIds = new Set<string>(
            prev.personnel.map((p) => p.nationalId.trim().toLowerCase()).filter(Boolean)
          );

          const addedPersonnel: PersonnelRecord[] = [];
          const addedPayroll: PayrollEntry[] = [];
          const addedCandidates: CandidateRecord[] = [];
          const unitIncrements = new Map<string, number>();

          validRows.forEach((row, idx) => {
            const rawMilId = row.militaryId.trim();
            const isDupId = rawMilId ? usedIds.has(rawMilId.toLowerCase()) : false;
            const isDupNat =
              row.nationalId.trim() && usedNationalIds.has(row.nationalId.trim().toLowerCase());

            if ((isDupId || isDupNat) && skipDuplicates) {
              skippedCount++;
              return;
            }

            if (targetType === 'personnel') {
              const allKnown = Array.from(usedIds);
              const assignedMilId =
                rawMilId && !usedIds.has(rawMilId.toLowerCase())
                  ? rawMilId
                  : generatePermanentMilitaryId({
                      existingMilitaryIds: allKnown,
                      entryDateIso: row.contractDateIso,
                    });
              usedIds.add(assignedMilId.toLowerCase());

              const assignedNatId =
                row.nationalId.trim() && !usedNationalIds.has(row.nationalId.trim().toLowerCase())
                  ? row.nationalId.trim()
                  : `FIN-OR10-${String(1000 + ((nowMs + idx) % 8999))}-${row.contractDateIso.slice(0, 4)}`;
              usedNationalIds.add(assignedNatId.toLowerCase());

              const assignedBank =
                row.bankAccount.trim() || `CBE-1000${String(100000000 + ((nowMs + idx * 17) % 899999999))}`;

              const newPerId = `per-or10-${nowMs}-${idx}`;
              const birthYear = Number(row.birthDateIso.slice(0, 4)) || 1998;
              const contractYear = Number(row.contractDateIso.slice(0, 4)) || new Date().getFullYear();
              const effectiveRankDate =
                row.currentRankDateIso || row.referenceDateIso || row.contractDateIso;
              const rankYear = Number(effectiveRankDate.slice(0, 4)) || contractYear;
              const approxYears = Math.max(0.1, Number((new Date().getFullYear() - rankYear).toFixed(1)));
              const tax = calculateEthiopianIncomeTax(row.baseSalaryETB).tax;
              const pension = Math.round(row.baseSalaryETB * 0.07);

              const fullPlaceAm = [row.kebeleAm, row.woredaAm, row.zoneAm, row.regionAm]
                .filter(Boolean)
                .join('፣ ');

              addedPersonnel.push({
                id: newPerId,
                militaryId: assignedMilId,
                previousTempId: rawMilId && rawMilId !== assignedMilId ? rawMilId : undefined,
                fullNameAm: row.fullNameAm,
                fullNameEn: row.fullNameEn,
                photoUrl: PORTRAIT_ENLISTED,
                gender: row.gender,
                birthDate: birthYear > 1940 ? row.birthDateIso : '1998-01-10',
                birthPlaceAm: fullPlaceAm || row.regionAm,
                birthPlaceEn: fullPlaceAm || row.regionAm,
                regionAm: row.regionAm,
                regionEn: row.regionAm,
                zoneAm: row.zoneAm || undefined,
                zoneEn: row.zoneAm || undefined,
                woredaAm: row.woredaAm || undefined,
                woredaEn: row.woredaAm || undefined,
                kebeleAm: row.kebeleAm || undefined,
                kebeleEn: row.kebeleAm || undefined,
                religionAm: 'በፖሊሲ የተገደበ',
                religionEn: 'Policy Restricted',
                nationalId: assignedNatId,
                bankAccount: assignedBank,
                phone: row.phone,
                addressAm: row.unitNameAm,
                addressEn: row.unitNameEn,
                educationAm: row.educationAm,
                educationEn: row.educationAm,
                professionAm: row.positionAm,
                professionEn: row.positionAm,
                languages: ['አማርኛ', 'English'],
                biometricStatus: 'Enrolled',
                biometricHash: `ORACLE10G-IMP-${nowMs}-${idx}`,
                rankCode: row.rankCode,
                rankAm: row.rankAm,
                rankEn: row.rankEn,
                yearsInRank: approxYears,
                currentRankDate: effectiveRankDate,
                serviceStartDate: row.contractDateIso,
                oathDate: row.contractDateIso,
                unitId: row.unitId,
                unitNameAm: row.unitNameAm,
                unitNameEn: row.unitNameEn,
                commandAm: row.commandAm,
                commandEn: row.commandEn,
                positionAm: row.positionAm,
                positionEn: row.positionAm,
                clearanceLevel: 'Confidential',
                fitnessCategory: row.fitnessCategory,
                status: row.status,
                baseSalaryETB: row.baseSalaryETB,
                dutyAllowanceETB: row.dutyAllowanceETB,
                latestAppraisalScore: 85,
                leaveBalanceDays: 30,
                nationId: row.nationId || undefined,
                referenceNo: row.referenceNo || undefined,
                referenceDate: row.referenceDateIso || undefined,
                sortByName: row.sortByName || undefined,
                remark: row.remark || undefined,
                maritalStatus: row.maritalStatus || undefined,
                armyType: row.armyType || undefined,
                erken: row.erken || undefined,
                pensionCode: row.pensionCode || undefined,
                educationType: row.educationType || undefined,
                rankIdRaw: row.rankIdRaw || undefined,
                healthStatusRaw: row.healthStatusRaw || undefined,
                currentStatusRaw: row.currentStatusRaw || undefined,
                changeHistory: [
                  {
                    id: `ch-or10-${nowMs}-${idx}`,
                    timestamp: new Date().toISOString(),
                    actor: ROLE_LABELS[role].am,
                    field: 'Oracle 10g ቴብል የቅጥር ውል ማስገቢያ (Contract Import)',
                    oldValue: rawMilId || 'Oracle 10g',
                    newValue: row.referenceNo
                      ? `${assignedMilId} (Ref: ${row.referenceNo})`
                      : assignedMilId,
                  },
                ],
              });

              addedPayroll.push({
                id: `pay-or10-${nowMs}-${idx}`,
                personnelId: newPerId,
                militaryId: assignedMilId,
                memberNameAm: row.fullNameAm,
                memberNameEn: row.fullNameEn,
                rankAm: row.rankAm,
                rankEn: row.rankEn,
                bankAccount: assignedBank,
                basePay: row.baseSalaryETB,
                dutyAllowance: row.dutyAllowanceETB,
                incomeTax: tax,
                pensionEmployee: pension,
                loanDeduction: 0,
                netPay: row.baseSalaryETB + row.dutyAllowanceETB - tax - pension,
                financeSynced: false,
              });

              unitIncrements.set(row.unitId, (unitIncrements.get(row.unitId) ?? 0) + 1);
              importedCount++;
            } else {
              const allKnown = Array.from(usedIds);
              const assignedTempId =
                rawMilId && !usedIds.has(rawMilId.toLowerCase())
                  ? rawMilId
                  : generateTempRecruitId({
                      regionAm: row.regionAm,
                      zoneAm: row.zoneAm,
                      woredaAm: row.woredaAm,
                      trainingCenterCode: RECRUIT_TRAINING_CENTERS[0].code,
                      intakeRound: '38',
                      existingCodes: allKnown,
                      entryDateIso: row.contractDateIso,
                    });
              usedIds.add(assignedTempId.toLowerCase());

              const tcTarget =
                RECRUIT_TRAINING_CENTERS.find((tc) => tc.orgUnitId === row.unitId)?.id ??
                RECRUIT_TRAINING_CENTERS[0].id;

              addedCandidates.push({
                id: `cand-or10-${nowMs}-${idx}`,
                applicantCode: assignedTempId,
                intakeRound: '38',
                fullNameAm: row.fullNameAm,
                fullNameEn: row.fullNameEn,
                gender: row.gender,
                birthDate: row.birthDateIso,
                regionAm: row.regionAm,
                regionEn: row.regionAm,
                zoneAm: row.zoneAm || undefined,
                zoneEn: row.zoneAm || undefined,
                woredaAm: row.woredaAm || undefined,
                woredaEn: row.woredaAm || undefined,
                kebeleAm: row.kebeleAm || undefined,
                kebeleEn: row.kebeleAm || undefined,
                educationAm: row.educationAm,
                educationEn: row.educationAm,
                medicalScore: 90,
                fitnessScore: 90,
                academicScore: 86,
                vettingStatus: 'Fit',
                oathSigned: Boolean(row.contractDateIso),
                oathDate: row.contractDateIso,
                targetUnitId: tcTarget,
                status: 'Ready to Enlist',
              });
              importedCount++;
            }
          });

          if (targetType === 'personnel' && addedPersonnel.length > 0) {
            const nextPersonnel = [...addedPersonnel, ...prev.personnel];
            const bumpedUnits = prev.orgUnits.map((u) => {
              const inc = unitIncrements.get(u.id) ?? 0;
              return inc > 0 ? { ...u, actualCount: u.actualCount + inc } : u;
            });
            return {
              ...prev,
              personnel: nextPersonnel,
              payrollEntries: [...addedPayroll, ...prev.payrollEntries],
              orgUnits: reconcileMosOrgCounts(bumpedUnits, prev.orgPositions ?? [], nextPersonnel),
            };
          }

          if (targetType === 'candidates' && addedCandidates.length > 0) {
            return {
              ...prev,
              candidates: [...addedCandidates, ...prev.candidates],
            };
          }

          return prev;
        },
        {
          module: targetType === 'personnel' ? 'Personnel Master' : 'Recruitment & Vetting',
          action: 'IMPORT_ORACLE_10G_CONTRACTS',
          target: `${validRows.length} rows -> ${targetType}`,
        }
      );

      showToast(
        lang === 'am'
          ? `ከOracle 10g ቴብል ${importedCount} የቅጥር ውል መዝገቦች በተሳካ ሁኔታ ገብተዋል`
          : `Successfully imported ${importedCount} Oracle 10g contract records`
      );
      return { importedCount, skippedCount };
    },
    [commitState, lang, role, showToast]
  );

  // M04 Promotions CRUD
  const createPromotion = useCallback(
    (promo: Omit<PromotionCase, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, promotions: [{ ...promo, id: `prom-${Date.now()}` }, ...prev.promotions] }),
        { module: 'Ranks & Promotions', action: 'CREATE_PROMOTION', target: promo.militaryId }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updatePromotion = useCallback(
    (id: string, patch: Partial<PromotionCase>) => {
      commitState(
        (prev) => ({
          ...prev,
          promotions: prev.promotions.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }),
        { module: 'Ranks & Promotions', action: 'UPDATE_PROMOTION', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deletePromotion = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, promotions: prev.promotions.filter((p) => p.id !== id) }),
        { module: 'Ranks & Promotions', action: 'DELETE_PROMOTION', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const advancePromotion = useCallback(
    (
      promotionId: string,
      decision: 'Committee Review' | 'Approved' | 'Rejected',
      effectiveDateIso?: string
    ) => {
      const promo = state.promotions.find((p) => p.id === promotionId);
      if (!promo) return;
      const finalEffectiveDate = effectiveDateIso || promo.effectiveDate || new Date().toISOString().slice(0, 10);
      const nextRule = resolveRankRetirementRule(promo.proposedRankAm, promo.proposedRankEn);

      commitState(
        (prev) => ({
          ...prev,
          promotions: prev.promotions.map((p) =>
            p.id === promotionId
              ? {
                  ...p,
                  stage: decision,
                  effectiveDate: decision === 'Approved' ? finalEffectiveDate : p.effectiveDate,
                }
              : p
          ),
          personnel:
            decision === 'Approved'
              ? prev.personnel.map((per) =>
                  per.id === promo.personnelId
                    ? {
                        ...per,
                        rankCode: nextRule.code,
                        rankAm: promo.proposedRankAm,
                        rankEn: promo.proposedRankEn,
                        yearsInRank: 0,
                        currentRankDate: finalEffectiveDate,
                        baseSalaryETB: per.baseSalaryETB + 3200,
                        changeHistory: [
                          {
                            id: `ch-${Date.now()}`,
                            timestamp: new Date().toISOString(),
                            actor: 'Promotion Committee',
                            field: 'ማዕረግ (Rank)',
                            oldValue: `${per.rankAm} (${formatDualDate(promo.previousRankDate ?? per.currentRankDate ?? per.serviceStartDate, lang)})`,
                            newValue: `${promo.proposedRankAm} (${formatDualDate(finalEffectiveDate, lang)})`,
                          },
                          ...per.changeHistory,
                        ],
                      }
                    : per
                )
              : prev.personnel,
          payrollEntries:
            decision === 'Approved'
              ? prev.payrollEntries.map((pay) =>
                  pay.personnelId === promo.personnelId
                    ? {
                        ...pay,
                        rankAm: promo.proposedRankAm,
                        rankEn: promo.proposedRankEn,
                        basePay: pay.basePay + 3200,
                        netPay: pay.netPay + 2450,
                        financeSynced: false,
                      }
                    : pay
                )
              : prev.payrollEntries,
        }),
        { module: 'Ranks & Promotions', action: `PROMOTION_${decision.toUpperCase()}`, target: promo.militaryId }
      );
      showToast(lang === 'am' ? 'የእድገት ውሳኔ ተመዝግቧል' : `Promotion ${decision}`);
    },
    [commitState, lang, showToast, state.promotions]
  );

  const createDemotion = useCallback(
    (
      personnelId: string,
      newRankAm: string,
      newRankEn: string,
      noteAm: string,
      noteEn: string,
      previousRankDateIso?: string,
      effectiveDateIso?: string
    ) => {
      const per = state.personnel.find((p) => p.id === personnelId);
      if (!per) return;
      const prevDate = previousRankDateIso || per.currentRankDate || per.serviceStartDate;
      const effDate = effectiveDateIso || new Date().toISOString().slice(0, 10);
      const nextRule = resolveRankRetirementRule(newRankAm, newRankEn);

      commitState(
        (prev) => ({
          ...prev,
          promotions: [
            {
              id: `prom-${Date.now()}`,
              personnelId,
              militaryId: per.militaryId,
              memberNameAm: per.fullNameAm,
              memberNameEn: per.fullNameEn,
              currentRankAm: per.rankAm,
              currentRankEn: per.rankEn,
              previousRankDate: prevDate,
              proposedRankAm: newRankAm,
              proposedRankEn: newRankEn,
              yearsInRank: per.yearsInRank,
              appraisalScore: per.latestAppraisalScore,
              actionType: 'Demotion',
              stage: 'Approved',
              committeeNoteAm: noteAm,
              committeeNoteEn: noteEn,
              effectiveDate: effDate,
            },
            ...prev.promotions,
          ],
          personnel: prev.personnel.map((p) =>
            p.id === personnelId
              ? {
                  ...p,
                  rankCode: nextRule.code,
                  rankAm: newRankAm,
                  rankEn: newRankEn,
                  yearsInRank: 0,
                  currentRankDate: effDate,
                  baseSalaryETB: Math.max(7000, p.baseSalaryETB - 2500),
                  changeHistory: [
                    {
                      id: `ch-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      actor: ROLE_LABELS[role].am,
                      field: 'የቀነሰ ማዕረግ (Demotion)',
                      oldValue: `${p.rankAm} (${formatDualDate(prevDate, lang)})`,
                      newValue: `${newRankAm} (${formatDualDate(effDate, lang)})`,
                    },
                    ...p.changeHistory,
                  ],
                }
              : p
          ),
        }),
        { module: 'Ranks & Promotions', action: 'RECORD_DEMOTION', target: per.militaryId }
      );
      showToast(lang === 'am' ? 'የማዕረግ ቅነሳ ውሳኔ ተመዝግቧል' : 'Demotion recorded in rank history');
    },
    [commitState, lang, role, showToast, state.personnel]
  );

  // M05 Transfers CRUD
  const createTransfer = useCallback(
    (trf: Omit<TransferOrder, 'id'>): { ok: boolean; error?: string } => {
      const targetMember = state.personnel.find((p) => p.id === trf.personnelId);
      const eligibility = checkBilletAssignmentEligibility({
        orgUnits: state.orgUnits,
        orgPositions: state.orgPositions ?? [],
        personnel: state.personnel,
        targetUnitId: trf.toUnitId,
        targetPositionId: trf.toPositionId,
        targetPositionTitleAm: trf.toPositionNameAm,
        excludePersonnelId: trf.personnelId,
        requireMosSelectionWhenAvailable: true,
        candidateRank: targetMember
          ? { rankCode: targetMember.rankCode, rankAm: targetMember.rankAm, rankEn: targetMember.rankEn }
          : undefined,
      });
      if (!eligibility.allowed) {
        const err = formatBilletError(eligibility, lang);
        showToast(err);
        return { ok: false, error: err };
      }

      const enriched: TransferOrder = {
        ...trf,
        id: `trf-${Date.now()}`,
        toUnitAm: eligibility.unit?.nameAm ?? trf.toUnitAm,
        toUnitEn: eligibility.unit?.nameEn ?? trf.toUnitEn,
        toPositionId: eligibility.position?.id ?? trf.toPositionId,
        toPositionCode: eligibility.position?.jobTitleCode ?? trf.toPositionCode,
        toPositionNameAm: eligibility.position?.jobTitleNameAm ?? trf.toPositionNameAm,
        toPositionNameEn: trf.toPositionNameEn || eligibility.position?.jobTitleNameAm || trf.toPositionNameAm,
      };

      commitState(
        (prev) => ({ ...prev, transfers: [enriched, ...prev.transfers] }),
        { module: 'Transfers & Deployment', action: 'CREATE_TRANSFER', target: trf.militaryId }
      );
      showToast(msgCreated);
      return { ok: true };
    },
    [commitState, lang, msgCreated, showToast, state.orgPositions, state.orgUnits, state.personnel]
  );

  const updateTransfer = useCallback(
    (id: string, patch: Partial<TransferOrder>): { ok: boolean; error?: string } => {
      const existing = state.transfers.find((t) => t.id === id);
      if (!existing) {
        return { ok: false, error: lang === 'am' ? 'ዝውውሩ አልተገኘም' : 'Transfer not found' };
      }

      const nextUnitId = patch.toUnitId ?? existing.toUnitId;
      const nextPositionId = patch.toPositionId !== undefined ? patch.toPositionId : existing.toPositionId;
      const nextPositionNameAm =
        patch.toPositionNameAm !== undefined ? patch.toPositionNameAm : existing.toPositionNameAm;

      const billetChanged =
        (patch.toUnitId !== undefined && patch.toUnitId !== existing.toUnitId) ||
        (patch.toPositionId !== undefined && patch.toPositionId !== existing.toPositionId) ||
        (patch.toPositionNameAm !== undefined && patch.toPositionNameAm !== existing.toPositionNameAm);

      let enrichedPatch: Partial<TransferOrder> = patch;
      if (billetChanged || existing.status === 'Requested') {
        const targetMember = state.personnel.find((p) => p.id === existing.personnelId);
        const eligibility = checkBilletAssignmentEligibility({
          orgUnits: state.orgUnits,
          orgPositions: state.orgPositions ?? [],
          personnel: state.personnel,
          targetUnitId: nextUnitId,
          targetPositionId: nextPositionId,
          targetPositionTitleAm: nextPositionNameAm,
          excludePersonnelId: existing.personnelId,
          requireMosSelectionWhenAvailable: true,
          candidateRank: targetMember
            ? { rankCode: targetMember.rankCode, rankAm: targetMember.rankAm, rankEn: targetMember.rankEn }
            : undefined,
        });
        if (!eligibility.allowed) {
          const err = formatBilletError(eligibility, lang);
          showToast(err);
          return { ok: false, error: err };
        }
        enrichedPatch = {
          ...patch,
          toUnitAm: eligibility.unit?.nameAm ?? patch.toUnitAm ?? existing.toUnitAm,
          toUnitEn: eligibility.unit?.nameEn ?? patch.toUnitEn ?? existing.toUnitEn,
          toPositionId: eligibility.position?.id ?? nextPositionId,
          toPositionCode: eligibility.position?.jobTitleCode ?? patch.toPositionCode ?? existing.toPositionCode,
          toPositionNameAm: eligibility.position?.jobTitleNameAm ?? nextPositionNameAm,
          toPositionNameEn:
            patch.toPositionNameEn ||
            eligibility.position?.jobTitleNameAm ||
            existing.toPositionNameEn ||
            nextPositionNameAm,
        };
      }

      commitState(
        (prev) => ({
          ...prev,
          transfers: prev.transfers.map((t) => (t.id === id ? { ...t, ...enrichedPatch } : t)),
        }),
        { module: 'Transfers & Deployment', action: 'UPDATE_TRANSFER', target: id }
      );
      showToast(msgUpdated);
      return { ok: true };
    },
    [commitState, lang, msgUpdated, showToast, state.orgPositions, state.orgUnits, state.personnel, state.transfers]
  );

  const deleteTransfer = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, transfers: prev.transfers.filter((t) => t.id !== id) }),
        { module: 'Transfers & Deployment', action: 'DELETE_TRANSFER', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const approveTransfer = useCallback(
    (transferId: string): { ok: boolean; error?: string } => {
      const trf = state.transfers.find((t) => t.id === transferId);
      if (!trf || trf.status === 'Approved') {
        return {
          ok: false,
          error: lang === 'am' ? 'ዝውውሩ አልተገኘም ወይም ቀድሞ ጸድቋል' : 'Transfer not found or already approved',
        };
      }

      const targetMember = state.personnel.find((p) => p.id === trf.personnelId);
      const eligibility = checkBilletAssignmentEligibility({
        orgUnits: state.orgUnits,
        orgPositions: state.orgPositions ?? [],
        personnel: state.personnel,
        targetUnitId: trf.toUnitId,
        targetPositionId: trf.toPositionId,
        targetPositionTitleAm: trf.toPositionNameAm,
        excludePersonnelId: trf.personnelId,
        requireMosSelectionWhenAvailable: true,
        candidateRank: targetMember
          ? { rankCode: targetMember.rankCode, rankAm: targetMember.rankAm, rankEn: targetMember.rankEn }
          : undefined,
      });
      if (!eligibility.allowed) {
        const err = formatBilletError(eligibility, lang);
        showToast(err);
        return { ok: false, error: err };
      }

      const resolvedPos = eligibility.position;
      const resolvedUnit = eligibility.unit;

      commitState(
        (prev) => {
          const prevPerson = prev.personnel.find((p) => p.id === trf.personnelId);
          const prevCheck = checkBilletAssignmentEligibility({
            orgUnits: prev.orgUnits,
            orgPositions: prev.orgPositions ?? [],
            personnel: prev.personnel,
            targetUnitId: trf.toUnitId,
            targetPositionId: trf.toPositionId,
            targetPositionTitleAm: trf.toPositionNameAm,
            excludePersonnelId: trf.personnelId,
            requireMosSelectionWhenAvailable: true,
            candidateRank: prevPerson
              ? { rankCode: prevPerson.rankCode, rankAm: prevPerson.rankAm, rankEn: prevPerson.rankEn }
              : undefined,
          });
          if (!prevCheck.allowed) return prev;
          const prevUnitId = prevPerson?.unitId;
          const nextPositionAm =
            resolvedPos?.jobTitleNameAm ?? trf.toPositionNameAm ?? prevPerson?.positionAm ?? '';
          const nextPositionEn =
            trf.toPositionNameEn || resolvedPos?.jobTitleNameAm || prevPerson?.positionEn || nextPositionAm;

          const nextPersonnel = prev.personnel.map((p) =>
            p.id === trf.personnelId
              ? {
                  ...p,
                  unitId: trf.toUnitId,
                  unitNameAm: resolvedUnit?.nameAm ?? trf.toUnitAm,
                  unitNameEn: resolvedUnit?.nameEn ?? trf.toUnitEn,
                  positionId: resolvedPos?.id,
                  jobTitleCode: resolvedPos?.jobTitleCode,
                  positionAm: nextPositionAm,
                  positionEn: nextPositionEn,
                  dutyAllowanceETB: trf.newDutyAllowanceETB,
                  changeHistory: [
                    {
                      id: `ch-${Date.now()}`,
                      timestamp: new Date().toISOString(),
                      actor: 'Transfer Board',
                      field: 'የስራ ክፍል እና መደብ ዝውውር',
                      oldValue: `${trf.fromUnitAm} (${p.positionAm})`,
                      newValue: `${resolvedUnit?.nameAm ?? trf.toUnitAm} (${nextPositionAm})`,
                    },
                    ...p.changeHistory,
                  ],
                }
              : p
          );
          const adjustedUnits = prev.orgUnits.map((u) => {
            if (prevUnitId && u.id === prevUnitId && u.id !== trf.toUnitId) {
              return { ...u, actualCount: Math.max(0, u.actualCount - 1) };
            }
            if (u.id === trf.toUnitId && u.id !== prevUnitId) {
              return { ...u, actualCount: u.actualCount + 1 };
            }
            return u;
          });
          return {
            ...prev,
            transfers: prev.transfers.map((t) =>
              t.id === transferId
                ? {
                    ...t,
                    toPositionId: resolvedPos?.id ?? t.toPositionId,
                    toPositionCode: resolvedPos?.jobTitleCode ?? t.toPositionCode,
                    toPositionNameAm: nextPositionAm || t.toPositionNameAm,
                    status: 'Approved',
                    logisticsCleared: true,
                  }
                : t
            ),
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(adjustedUnits, prev.orgPositions ?? [], nextPersonnel),
            payrollEntries: prev.payrollEntries.map((pay) =>
              pay.personnelId === trf.personnelId
                ? {
                    ...pay,
                    dutyAllowance: trf.newDutyAllowanceETB,
                    netPay: pay.basePay + trf.newDutyAllowanceETB - pay.incomeTax - pay.pensionEmployee - pay.loanDeduction,
                    financeSynced: false,
                  }
                : pay
            ),
          };
        },
        { module: 'Transfers & Deployment', action: 'APPROVE_TRANSFER_CASCADE', target: trf.militaryId }
      );
      showToast(
        lang === 'am'
          ? 'ዝውውር ጸድቋል — የስራ መደብ፣ ደመወዝ እና ንብረት በራስ-ሰር ተዘምኗል'
          : 'Transfer approved — billet assignment & payroll allowance auto-updated'
      );
      return { ok: true };
    },
    [commitState, lang, showToast, state.orgPositions, state.orgUnits, state.personnel, state.transfers]
  );

  // M06 Training CRUD
  const createTraining = useCallback(
    (trn: Omit<TrainingRecord, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, trainings: [{ ...trn, id: `trn-${Date.now()}` }, ...prev.trainings] }),
        { module: 'Training & Academies', action: 'CREATE_TRAINING', target: trn.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateTraining = useCallback(
    (id: string, patch: Partial<TrainingRecord>) => {
      commitState(
        (prev) => ({
          ...prev,
          trainings: prev.trainings.map((tr) => (tr.id === id ? { ...tr, ...patch } : tr)),
        }),
        { module: 'Training & Academies', action: 'UPDATE_TRAINING', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteTraining = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, trainings: prev.trainings.filter((tr) => tr.id !== id) }),
        { module: 'Training & Academies', action: 'DELETE_TRAINING', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M07 Appraisal CRUD & Rank-Tenure Cumulative Efficiency Sync
  const recomputeMemberScore = (
    personnelList: PersonnelRecord[],
    appraisalsList: AppraisalRecord[],
    targetPersonnelId: string
  ): PersonnelRecord[] =>
    personnelList.map((p) => {
      if (p.id !== targetPersonnelId) return p;
      const eff = computeMemberCumulativeEfficiency(p, appraisalsList);
      return eff.completedPeriods > 0
        ? { ...p, latestAppraisalScore: eff.cumulativeScore }
        : p;
    });

  const createAppraisal = useCallback(
    (apr: Omit<AppraisalRecord, 'id'>) => {
      commitState(
        (prev) => {
          const nextAppraisals = [{ ...apr, id: `apr-${Date.now()}` }, ...prev.appraisals];
          return {
            ...prev,
            appraisals: nextAppraisals,
            personnel: recomputeMemberScore(prev.personnel, nextAppraisals, apr.personnelId),
          };
        },
        { module: 'Performance Appraisal', action: 'CREATE_APPRAISAL', target: apr.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateAppraisal = useCallback(
    (id: string, patch: Partial<AppraisalRecord>) => {
      commitState(
        (prev) => {
          const existing = prev.appraisals.find((a) => a.id === id);
          const nextAppraisals = prev.appraisals.map((a) => (a.id === id ? { ...a, ...patch } : a));
          const targetPid = patch.personnelId ?? existing?.personnelId;
          return {
            ...prev,
            appraisals: nextAppraisals,
            personnel: targetPid
              ? recomputeMemberScore(prev.personnel, nextAppraisals, targetPid)
              : prev.personnel,
          };
        },
        { module: 'Performance Appraisal', action: 'UPDATE_APPRAISAL', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteAppraisal = useCallback(
    (id: string) => {
      commitState(
        (prev) => {
          const existing = prev.appraisals.find((a) => a.id === id);
          const nextAppraisals = prev.appraisals.filter((a) => a.id !== id);
          return {
            ...prev,
            appraisals: nextAppraisals,
            personnel: existing
              ? recomputeMemberScore(prev.personnel, nextAppraisals, existing.personnelId)
              : prev.personnel,
          };
        },
        { module: 'Performance Appraisal', action: 'DELETE_APPRAISAL', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const resolveAppraisalAppeal = useCallback(
    (appraisalId: string) => {
      commitState(
        (prev) => {
          const existing = prev.appraisals.find((a) => a.id === appraisalId);
          const nextAppraisals = prev.appraisals.map((a) =>
            a.id === appraisalId
              ? { ...a, appealStatus: 'Resolved' as const, score: Math.min(100, a.score + 3) }
              : a
          );
          return {
            ...prev,
            appraisals: nextAppraisals,
            personnel: existing
              ? recomputeMemberScore(prev.personnel, nextAppraisals, existing.personnelId)
              : prev.personnel,
          };
        },
        { module: 'Performance Appraisal', action: 'RESOLVE_APPEAL', target: appraisalId }
      );
      showToast(lang === 'am' ? 'የግምገማ ይግባኝ ውሳኔ አግኝቷል' : 'Appraisal appeal resolved');
    },
    [commitState, lang, showToast]
  );

  const saveMemberEfficiencyBatch = useCallback(
    (personnelId: string, entries: Array<Omit<AppraisalRecord, 'id'>>) => {
      const targetMember = state.personnel.find((p) => p.id === personnelId);
      if (!targetMember) return;
      const stamped: AppraisalRecord[] = entries.map((e, idx) => ({
        ...e,
        id: `apr-${personnelId}-${e.rankCodeAtEval ?? targetMember.rankCode}-y${e.stayYearNumber ?? idx + 1}-${e.evalCycle ?? 'Annual'}-${Date.now()}-${idx}`,
      }));

      commitState(
        (prev) => {
          const currentRankCode = targetMember.rankCode;
          // Keep appraisals for other personnel OR other rank cycles; replace current rank cycle slots cleanly
          const preserved = prev.appraisals.filter(
            (a) =>
              a.personnelId !== personnelId ||
              (a.rankCodeAtEval && a.rankCodeAtEval !== currentRankCode)
          );
          const nextAppraisals = [...stamped, ...preserved];
          return {
            ...prev,
            appraisals: nextAppraisals,
            personnel: recomputeMemberScore(prev.personnel, nextAppraisals, personnelId),
          };
        },
        {
          module: 'Performance Appraisal',
          action: 'SAVE_CUMULATIVE_EFFICIENCY',
          target: targetMember.militaryId,
        }
      );
      showToast(
        lang === 'am'
          ? 'የዓመታዊ ኢፊሸንሲ ውጤቶች እና ኮሚሌቲቭ (100%) ተቀምጧል'
          : 'Multi-year efficiency & cumulative score saved'
      );
    },
    [commitState, lang, showToast, state.personnel]
  );

  // M08 Discipline CRUD
  const createDiscipline = useCallback(
    (dis: Omit<DisciplineCase, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, disciplineCases: [{ ...dis, id: `dis-${Date.now()}` }, ...prev.disciplineCases] }),
        { module: 'Discipline & Courts', action: 'CREATE_DISCIPLINE', target: dis.courtTrackingCode }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateDiscipline = useCallback(
    (id: string, patch: Partial<DisciplineCase>) => {
      commitState(
        (prev) => ({
          ...prev,
          disciplineCases: prev.disciplineCases.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        }),
        { module: 'Discipline & Courts', action: 'UPDATE_DISCIPLINE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteDiscipline = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, disciplineCases: prev.disciplineCases.filter((d) => d.id !== id) }),
        { module: 'Discipline & Courts', action: 'DELETE_DISCIPLINE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M09 Awards CRUD
  const createAward = useCallback(
    (awd: Omit<AwardRecord, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, awards: [{ ...awd, id: `awd-${Date.now()}` }, ...prev.awards] }),
        { module: 'Awards & Medals', action: 'CREATE_AWARD', target: awd.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateAward = useCallback(
    (id: string, patch: Partial<AwardRecord>) => {
      commitState(
        (prev) => ({
          ...prev,
          awards: prev.awards.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        }),
        { module: 'Awards & Medals', action: 'UPDATE_AWARD', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteAward = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, awards: prev.awards.filter((a) => a.id !== id) }),
        { module: 'Awards & Medals', action: 'DELETE_AWARD', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const nominateAward = useCallback(
    (personnelId: string, medalAm: string, medalEn: string) => {
      const per = state.personnel.find((p) => p.id === personnelId);
      if (!per) return;
      commitState(
        (prev) => ({
          ...prev,
          awards: [
            {
              id: `awd-${Date.now()}`,
              personnelId,
              memberNameAm: per.fullNameAm,
              memberNameEn: per.fullNameEn,
              medalTypeAm: medalAm,
              medalTypeEn: medalEn,
              citationAm: 'በአዛዥ የቀረበ የላቀ አገልግሎት እጩነት',
              citationEn: 'Command nomination for distinguished service',
              status: 'Approved',
              ceremonyDate: '2027-01-19',
              pensionBonusPercent: 2,
            },
            ...prev.awards,
          ],
        }),
        { module: 'Awards & Medals', action: 'APPROVE_MEDAL_NOMINATION', target: per.militaryId }
      );
      showToast(lang === 'am' ? 'የሽልማት እጩነት ጸድቋል' : 'Medal nomination approved');
    },
    [commitState, lang, showToast, state.personnel]
  );

  // M10 Leave CRUD
  const createLeave = useCallback(
    (lv: Omit<LeaveRequest, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, leaveRequests: [{ ...lv, id: `lv-${Date.now()}` }, ...prev.leaveRequests] }),
        { module: 'Leave & Readiness', action: 'CREATE_LEAVE', target: lv.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateLeave = useCallback(
    (id: string, patch: Partial<LeaveRequest>) => {
      commitState(
        (prev) => ({
          ...prev,
          leaveRequests: prev.leaveRequests.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }),
        { module: 'Leave & Readiness', action: 'UPDATE_LEAVE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteLeave = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, leaveRequests: prev.leaveRequests.filter((l) => l.id !== id) }),
        { module: 'Leave & Readiness', action: 'DELETE_LEAVE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const decideLeave = useCallback(
    (leaveId: string, status: LeaveRequest['status']) => {
      const lv = state.leaveRequests.find((l) => l.id === leaveId);
      if (!lv) return;
      commitState(
        (prev) => ({
          ...prev,
          leaveRequests: prev.leaveRequests.map((l) => (l.id === leaveId ? { ...l, status } : l)),
          personnel:
            status === 'Approved'
              ? prev.personnel.map((p) =>
                  p.id === lv.personnelId
                    ? { ...p, leaveBalanceDays: Math.max(0, p.leaveBalanceDays - lv.days) }
                    : p
                )
              : prev.personnel,
        }),
        { module: 'Leave & Readiness', action: `LEAVE_${status.toUpperCase()}`, target: lv.memberNameEn }
      );
      showToast(lang === 'am' ? 'የፈቃድ ውሳኔ እና የቀሪ ቀን ስሌት ተዘምኗል' : 'Leave status & balance updated');
    },
    [commitState, lang, showToast, state.leaveRequests]
  );

  // M11 Medical CRUD
  const createMedical = useCallback(
    (med: Omit<MedicalRecord, 'id'>) => {
      commitState(
        (prev) => ({
          ...prev,
          medicalRecords: [{ ...med, id: `med-${Date.now()}` }, ...prev.medicalRecords],
          personnel: prev.personnel.map((p) =>
            p.id === med.personnelId ? { ...p, fitnessCategory: med.fitnessCategory } : p
          ),
        }),
        { module: 'Health & Medical', action: 'CREATE_MEDICAL_RECORD', target: med.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateMedical = useCallback(
    (id: string, patch: Partial<MedicalRecord>) => {
      commitState(
        (prev) => ({
          ...prev,
          medicalRecords: prev.medicalRecords.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        }),
        { module: 'Health & Medical', action: 'UPDATE_MEDICAL_RECORD', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteMedical = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, medicalRecords: prev.medicalRecords.filter((m) => m.id !== id) }),
        { module: 'Health & Medical', action: 'DELETE_MEDICAL_RECORD', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M12 Payroll CRUD
  const createPayroll = useCallback(
    (pay: Omit<PayrollEntry, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, payrollEntries: [{ ...pay, id: `pay-${Date.now()}` }, ...prev.payrollEntries] }),
        { module: 'Payroll Interface', action: 'CREATE_PAYROLL_ENTRY', target: pay.militaryId }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updatePayroll = useCallback(
    (id: string, patch: Partial<PayrollEntry>) => {
      commitState(
        (prev) => ({
          ...prev,
          payrollEntries: prev.payrollEntries.map((p) => {
            if (p.id !== id) return p;
            const merged = { ...p, ...patch, financeSynced: false };
            merged.netPay =
              merged.basePay +
              merged.dutyAllowance -
              merged.incomeTax -
              merged.pensionEmployee -
              merged.loanDeduction;
            return merged;
          }),
        }),
        { module: 'Payroll Interface', action: 'UPDATE_PAYROLL_ENTRY', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deletePayroll = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, payrollEntries: prev.payrollEntries.filter((p) => p.id !== id) }),
        { module: 'Payroll Interface', action: 'DELETE_PAYROLL_ENTRY', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const syncPayrollFinance = useCallback(() => {
    commitState(
      (prev) => ({
        ...prev,
        payrollEntries: prev.payrollEntries.map((p) => ({ ...p, financeSynced: true })),
      }),
      { module: 'Payroll Interface', action: 'SYNC_FINANCE_MODULE', target: 'ALL_PENDING' }
    );
    showToast(lang === 'am' ? 'ሁሉም የደመወዝ መዝገቦች ከፋይናንስ ሞጁል ጋር ተዛምደዋል' : 'Payroll synced with Finance ERP');
  }, [commitState, lang, showToast]);

  // M13 Retirement & Discharge CRUD
  const createDischarge = useCallback(
    (dsc: Omit<DischargeCase, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, dischargeCases: [{ ...dsc, id: `dsc-${Date.now()}` }, ...prev.dischargeCases] }),
        { module: 'Retirement & Discharge', action: 'CREATE_DISCHARGE', target: dsc.militaryId }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateDischarge = useCallback(
    (id: string, patch: Partial<DischargeCase>) => {
      commitState(
        (prev) => ({
          ...prev,
          dischargeCases: prev.dischargeCases.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        }),
        { module: 'Retirement & Discharge', action: 'UPDATE_DISCHARGE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteDischarge = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, dischargeCases: prev.dischargeCases.filter((d) => d.id !== id) }),
        { module: 'Retirement & Discharge', action: 'DELETE_DISCHARGE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const toggleDischargeHandover = useCallback(
    (dischargeId: string) => {
      commitState(
        (prev) => ({
          ...prev,
          dischargeCases: prev.dischargeCases.map((d) =>
            d.id === dischargeId ? { ...d, logisticsHandoverDone: !d.logisticsHandoverDone } : d
          ),
        }),
        { module: 'Retirement & Discharge', action: 'TOGGLE_LOGISTICS_CLEARANCE', target: dischargeId }
      );
    },
    [commitState]
  );

  const completeDischarge = useCallback(
    (dischargeId: string) => {
      const dsc = state.dischargeCases.find((d) => d.id === dischargeId);
      if (!dsc || !dsc.logisticsHandoverDone) {
        showToast(
          lang === 'am'
            ? 'በመጀመሪያ የንብረት ርክክብ (Logistics Handover) መረጋገጥ አለበት'
            : 'Logistics property handover must be verified first'
        );
        return;
      }
      commitState(
        (prev) => {
          const targetPerson = prev.personnel.find((p) => p.id === dsc.personnelId);
          const nextPersonnel = prev.personnel.map((p) =>
            p.id === dsc.personnelId
              ? { ...p, status: 'Retired' as const, positionId: undefined, jobTitleCode: undefined }
              : p
          );
          const adjustedUnits =
            targetPerson && targetPerson.status !== 'Retired'
              ? prev.orgUnits.map((u) =>
                  u.id === targetPerson.unitId ? { ...u, actualCount: Math.max(0, u.actualCount - 1) } : u
                )
              : prev.orgUnits;
          return {
            ...prev,
            dischargeCases: prev.dischargeCases.map((d) =>
              d.id === dischargeId ? { ...d, status: 'Transitioned to Veteran', pensionAgencySynced: true } : d
            ),
            personnel: nextPersonnel,
            orgUnits: reconcileMosOrgCounts(adjustedUnits, prev.orgPositions ?? [], nextPersonnel),
          };
        },
        { module: 'Retirement & Discharge', action: 'TRANSITION_TO_VETERAN', target: dsc.militaryId }
      );
      showToast(lang === 'am' ? 'አባሉ ወደ ቀድሞ ሰራዊት (ጡረተኞች) መዝገብ ተዛውሯል' : 'Member transitioned to Veteran Registry');
    },
    [commitState, lang, showToast, state.dischargeCases]
  );

  // M14 Dependents & 100% Heir Share Distribution CRUD
  const createDependent = useCallback(
    (dep: Omit<DependentCareRecord, 'id'>) => {
      const share = Math.max(0, Math.round((dep.sharePercent ?? 0) * 100) / 100);
      const existingTotal = state.dependentCare
        .filter((d) => d.personnelId === dep.personnelId)
        .reduce((sum, d) => sum + (d.sharePercent ?? 0), 0);
      if (existingTotal + share > 100.001) {
        const remaining = Math.max(0, Math.round((100 - existingTotal) * 100) / 100);
        showToast(
          lang === 'am'
            ? `የወራሾች ጠቅላላ ድርሻ ከ100% መብለጥ የለበትም — ለዚህ አባል ቀሪው ${remaining}% ብቻ ነው`
            : `Total heir shares cannot exceed 100% — only ${remaining}% remaining for this member`
        );
        return;
      }
      commitState(
        (prev) => ({
          ...prev,
          dependentCare: [{ ...dep, sharePercent: share, id: `dep-${Date.now()}` }, ...prev.dependentCare],
        }),
        { module: 'Dependents & Care', action: 'CREATE_DEPENDENT', target: dep.dependentNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, lang, msgCreated, showToast, state.dependentCare]
  );

  const updateDependent = useCallback(
    (id: string, patch: Partial<DependentCareRecord>) => {
      const current = state.dependentCare.find((d) => d.id === id);
      if (current && patch.sharePercent !== undefined) {
        const targetPerId = patch.personnelId ?? current.personnelId;
        const share = Math.max(0, Math.round(patch.sharePercent * 100) / 100);
        const othersTotal = state.dependentCare
          .filter((d) => d.personnelId === targetPerId && d.id !== id)
          .reduce((sum, d) => sum + (d.sharePercent ?? 0), 0);
        if (othersTotal + share > 100.001) {
          const remaining = Math.max(0, Math.round((100 - othersTotal) * 100) / 100);
          showToast(
            lang === 'am'
              ? `የወራሾች ጠቅላላ ድርሻ ከ100% መብለጥ የለበትም — ቀሪው ${remaining}% ብቻ ነው`
              : `Total heir shares cannot exceed 100% — only ${remaining}% remaining`
          );
          return;
        }
      }
      commitState(
        (prev) => ({
          ...prev,
          dependentCare: prev.dependentCare.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        }),
        { module: 'Dependents & Care', action: 'UPDATE_DEPENDENT', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, lang, msgUpdated, showToast, state.dependentCare]
  );

  const saveMemberBeneficiaryShares = useCallback(
    (
      personnelId: string,
      allocations: Array<{ id: string; sharePercent: number }>
    ): { ok: boolean; error?: string } => {
      const rounded = allocations.map((a) => ({
        id: a.id,
        sharePercent: Math.max(0, Math.round(a.sharePercent * 100) / 100),
      }));
      const total = Math.round(rounded.reduce((sum, a) => sum + a.sharePercent, 0) * 100) / 100;
      if (Math.abs(total - 100) > 0.01) {
        const err =
          lang === 'am'
            ? `የወራሽ ቤተሰብ ድርሻ ድምር ትክክለኛ 100% መሆን አለበት (አሁን ያለው: ${total}%)`
            : `Heir shares must sum to exactly 100% (currently ${total}%)`;
        showToast(err);
        return { ok: false, error: err };
      }
      const shareMap = new Map(rounded.map((a) => [a.id, a.sharePercent]));
      commitState(
        (prev) => ({
          ...prev,
          dependentCare: prev.dependentCare.map((d) =>
            d.personnelId === personnelId && shareMap.has(d.id)
              ? { ...d, sharePercent: shareMap.get(d.id)! }
              : d
          ),
        }),
        { module: 'Dependents & Care', action: 'SAVE_100_PERCENT_HEIR_SPLIT', target: personnelId }
      );
      showToast(
        lang === 'am'
          ? 'የወራሽ ቤተሰብ 100% ማከፋፈያ በስኬት ተቀምጧል'
          : '100% beneficiary distribution saved'
      );
      return { ok: true };
    },
    [commitState, lang, showToast]
  );

  const deleteDependent = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, dependentCare: prev.dependentCare.filter((d) => d.id !== id) }),
        { module: 'Dependents & Care', action: 'DELETE_DEPENDENT', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M15 Workforce Planning & Succession CRUD
  const createSuccessionPlan = useCallback(
    (plan: Omit<SuccessionPlanRecord, 'id' | 'lastReviewedDate'>) => {
      const today = new Date().toISOString().slice(0, 10);
      commitState(
        (prev) => ({
          ...prev,
          successionPlans: [
            { ...plan, id: `suc-${Date.now()}`, lastReviewedDate: today },
            ...(prev.successionPlans ?? []),
          ],
        }),
        { module: 'Workforce Planning', action: 'CREATE_SUCCESSION_PLAN', target: plan.billetTitleEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateSuccessionPlan = useCallback(
    (id: string, patch: Partial<SuccessionPlanRecord>) => {
      const today = new Date().toISOString().slice(0, 10);
      commitState(
        (prev) => ({
          ...prev,
          successionPlans: (prev.successionPlans ?? []).map((s) =>
            s.id === id ? { ...s, ...patch, lastReviewedDate: today } : s
          ),
        }),
        { module: 'Workforce Planning', action: 'UPDATE_SUCCESSION_PLAN', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteSuccessionPlan = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({
          ...prev,
          successionPlans: (prev.successionPlans ?? []).filter((s) => s.id !== id),
        }),
        { module: 'Workforce Planning', action: 'DELETE_SUCCESSION_PLAN', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M16 Clearances CRUD
  const createClearance = useCallback(
    (clr: Omit<ClearanceRecord, 'id'>) => {
      commitState(
        (prev) => ({
          ...prev,
          clearances: [{ ...clr, id: `clr-${Date.now()}` }, ...prev.clearances],
          personnel: prev.personnel.map((p) =>
            p.id === clr.personnelId ? { ...p, clearanceLevel: clr.level } : p
          ),
        }),
        { module: 'Security Clearance', action: 'CREATE_CLEARANCE', target: clr.memberNameEn }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateClearance = useCallback(
    (id: string, patch: Partial<ClearanceRecord>) => {
      commitState(
        (prev) => ({
          ...prev,
          clearances: prev.clearances.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        { module: 'Security Clearance', action: 'UPDATE_CLEARANCE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteClearance = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, clearances: prev.clearances.filter((c) => c.id !== id) }),
        { module: 'Security Clearance', action: 'DELETE_CLEARANCE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M17 Archive CRUD
  const toggleLegalHold = useCallback(
    (docId: string) => {
      commitState(
        (prev) => ({
          ...prev,
          archiveDocuments: prev.archiveDocuments.map((d) =>
            d.id === docId ? { ...d, legalHold: !d.legalHold, version: d.version + 1 } : d
          ),
        }),
        { module: 'Archive & Digitization', action: 'TOGGLE_LEGAL_HOLD', target: docId }
      );
      showToast(lang === 'am' ? 'የሰነድ ህጋዊ እገዳ ሁኔታ ተዘምኗል' : 'Document legal hold updated');
    },
    [commitState, lang, showToast]
  );

  const addArchiveDocument = useCallback(
    (doc: Omit<ArchiveDocument, 'id' | 'version' | 'digitizedDate'>): string => {
      const newId = `doc-${Date.now()}`;
      commitState(
        (prev) => ({
          ...prev,
          archiveDocuments: [
            {
              ...doc,
              id: newId,
              version: 1,
              digitizedDate: new Date().toISOString().slice(0, 10),
            },
            ...prev.archiveDocuments,
          ],
        }),
        { module: 'Archive & Digitization', action: 'DIGITIZE_NEW_DOCUMENT', target: doc.militaryId }
      );
      showToast(lang === 'am' ? 'አዲስ የተቃኘ ሰነድ ከአባሉ መዝገብ ጋር ተያይዟል' : 'Digitized document attached to dossier');
      return newId;
    },
    [commitState, lang, showToast]
  );

  const updateArchiveDocument = useCallback(
    (id: string, patch: Partial<ArchiveDocument>) => {
      commitState(
        (prev) => ({
          ...prev,
          archiveDocuments: prev.archiveDocuments.map((d) =>
            d.id === id ? { ...d, ...patch, version: d.version + 1 } : d
          ),
        }),
        { module: 'Archive & Digitization', action: 'UPDATE_DOCUMENT_METADATA', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteArchiveDocument = useCallback(
    (id: string) => {
      const target = state.archiveDocuments.find((d) => d.id === id);
      if (target?.legalHold) {
        showToast(
          lang === 'am'
            ? 'ህጋዊ እገዳ (Legal Hold) የተጣለበትን ሰነድ መሰረዝ አይቻልም'
            : 'Cannot delete a document placed under Legal Hold'
        );
        return;
      }
      commitState(
        (prev) => ({
          ...prev,
          archiveDocuments: prev.archiveDocuments.filter((d) => d.id !== id),
        }),
        { module: 'Archive & Digitization', action: 'DELETE_ARCHIVE_DOCUMENT', target: target?.militaryId ?? id }
      );
      showToast(msgDeleted);
    },
    [commitState, lang, msgDeleted, showToast, state.archiveDocuments]
  );

  // M19 Self-Service CRUD
  const submitSelfService = useCallback(
    (req: Omit<SelfServiceRequest, 'id' | 'submittedDate' | 'status'>) => {
      commitState(
        (prev) => ({
          ...prev,
          selfServiceRequests: [
            {
              ...req,
              id: `ss-${Date.now()}`,
              submittedDate: new Date().toISOString().slice(0, 10),
              status: 'Pending Approval',
            },
            ...prev.selfServiceRequests,
          ],
        }),
        { module: 'Self-Service Portal', action: 'SUBMIT_REQUEST', target: req.type }
      );
      showToast(lang === 'am' ? 'የራስ-አገልግሎት ጥያቄዎ ለማጽደቅ ተልኳል' : 'Self-service request submitted');
    },
    [commitState, lang, showToast]
  );

  const updateSelfService = useCallback(
    (id: string, patch: Partial<SelfServiceRequest>) => {
      commitState(
        (prev) => ({
          ...prev,
          selfServiceRequests: prev.selfServiceRequests.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        }),
        { module: 'Self-Service Portal', action: 'UPDATE_SELF_SERVICE', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteSelfService = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({
          ...prev,
          selfServiceRequests: prev.selfServiceRequests.filter((r) => r.id !== id),
        }),
        { module: 'Self-Service Portal', action: 'DELETE_SELF_SERVICE', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  // M21 Workflow CRUD
  const createWorkflow = useCallback(
    (wf: Omit<WorkflowItem, 'id'>) => {
      commitState(
        (prev) => ({ ...prev, workflows: [{ ...wf, id: `wf-${Date.now()}` }, ...prev.workflows] }),
        { module: 'Workflow & Sign-off', action: 'CREATE_WORKFLOW', target: wf.module }
      );
      showToast(msgCreated);
    },
    [commitState, msgCreated, showToast]
  );

  const updateWorkflow = useCallback(
    (id: string, patch: Partial<WorkflowItem>) => {
      commitState(
        (prev) => ({
          ...prev,
          workflows: prev.workflows.map((w) => (w.id === id ? { ...w, ...patch } : w)),
        }),
        { module: 'Workflow & Sign-off', action: 'UPDATE_WORKFLOW', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteWorkflow = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({ ...prev, workflows: prev.workflows.filter((w) => w.id !== id) }),
        { module: 'Workflow & Sign-off', action: 'DELETE_WORKFLOW', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const signWorkflow = useCallback(
    (workflowId: string) => {
      commitState(
        (prev) => ({
          ...prev,
          workflows: prev.workflows.map((w) =>
            w.id === workflowId
              ? { ...w, digitalSealSigned: true, stepCurrent: w.stepTotal, status: 'Completed' }
              : w
          ),
        }),
        { module: 'Workflow & Sign-off', action: 'APPLY_DIGITAL_SEAL', target: workflowId }
      );
      showToast(lang === 'am' ? 'ዲጂታል ፊርማ እና ማህተም በስኬት ተመዝግቧል' : 'Digital signature and command seal applied');
    },
    [commitState, lang, showToast]
  );

  // M24 Defense ID Card & Military Driving License CRUD
  const issueIdCard = useCallback(
    (card: Omit<MilitaryIdCard, 'id'>) => {
      const id = `idc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      commitState(
        (prev) => ({
          ...prev,
          idCards: [{ ...card, id }, ...(prev.idCards ?? [])],
        }),
        {
          module: 'Defense ID & Driving License',
          action: 'ISSUE_MILITARY_ID_CARD',
          target: `${card.cardNumber} (${card.militaryId})`,
        }
      );
      showToast(
        lang === 'am'
          ? `የመከላከያ መታወቂያ (${card.cardNumber}) በስኬት ወጥቷል`
          : `Military ID card (${card.cardNumber}) issued`
      );
      return id;
    },
    [commitState, lang, showToast]
  );

  const updateIdCard = useCallback(
    (id: string, patch: Partial<MilitaryIdCard>) => {
      commitState(
        (prev) => ({
          ...prev,
          idCards: (prev.idCards ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        { module: 'Defense ID & Driving License', action: 'UPDATE_MILITARY_ID_CARD', target: id }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteIdCard = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({
          ...prev,
          idCards: (prev.idCards ?? []).filter((c) => c.id !== id),
        }),
        { module: 'Defense ID & Driving License', action: 'DELETE_MILITARY_ID_CARD', target: id }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  const issueDrivingLicense = useCallback(
    (license: Omit<MilitaryDrivingLicense, 'id'>) => {
      const id = `dl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      commitState(
        (prev) => ({
          ...prev,
          drivingLicenses: [{ ...license, id }, ...(prev.drivingLicenses ?? [])],
        }),
        {
          module: 'Defense ID & Driving License',
          action: 'ISSUE_MILITARY_DRIVING_LICENSE',
          target: `${license.licenseNumber} (${license.militaryId})`,
        }
      );
      showToast(
        lang === 'am'
          ? `ወታደራዊ መንጃ ፍቃድ (${license.licenseNumber}) በስኬት ወጥቷል`
          : `Military driving license (${license.licenseNumber}) issued`
      );
      return id;
    },
    [commitState, lang, showToast]
  );

  const updateDrivingLicense = useCallback(
    (id: string, patch: Partial<MilitaryDrivingLicense>) => {
      commitState(
        (prev) => ({
          ...prev,
          drivingLicenses: (prev.drivingLicenses ?? []).map((l) =>
            l.id === id ? { ...l, ...patch } : l
          ),
        }),
        {
          module: 'Defense ID & Driving License',
          action: 'UPDATE_MILITARY_DRIVING_LICENSE',
          target: id,
        }
      );
      showToast(msgUpdated);
    },
    [commitState, msgUpdated, showToast]
  );

  const deleteDrivingLicense = useCallback(
    (id: string) => {
      commitState(
        (prev) => ({
          ...prev,
          drivingLicenses: (prev.drivingLicenses ?? []).filter((l) => l.id !== id),
        }),
        {
          module: 'Defense ID & Driving License',
          action: 'DELETE_MILITARY_DRIVING_LICENSE',
          target: id,
        }
      );
      showToast(msgDeleted);
    },
    [commitState, msgDeleted, showToast]
  );

  return (
    <ERPContext.Provider
      value={{
        state,
        lang,
        setLang,
        role,
        setRole,
        activeModule,
        setActiveModule,
        isOffline,
        setIsOffline,
        pendingSyncCount,
        lastSyncedAt,
        toastMessage,
        showToast,
        hasClearance,
        syncNow,
        triggerBackup,
        addPersonnel,
        updatePersonnelField,
        updatePersonnelRecord,
        vacatePersonnelBillet,
        deletePersonnel,
        createOrgUnit,
        updateOrgUnit,
        updateOrgEstablishment,
        deleteOrgUnit,
        createOrgPosition,
        updateOrgPosition,
        deleteOrgPosition,
        createCandidate,
        updateCandidate,
        deleteCandidate,
        enlistCandidate,
        createRecruitQuotaPlan,
        updateRecruitQuotaPlan,
        deleteRecruitQuotaPlan,
        importOracleContracts,
        createPromotion,
        updatePromotion,
        deletePromotion,
        advancePromotion,
        createDemotion,
        createTransfer,
        updateTransfer,
        deleteTransfer,
        approveTransfer,
        createTraining,
        updateTraining,
        deleteTraining,
        focusedAppraisalMemberId,
        openMemberAppraisal,
        clearFocusedAppraisalMemberId,
        createAppraisal,
        updateAppraisal,
        deleteAppraisal,
        resolveAppraisalAppeal,
        saveMemberEfficiencyBatch,
        createDiscipline,
        updateDiscipline,
        deleteDiscipline,
        createAward,
        updateAward,
        deleteAward,
        nominateAward,
        createLeave,
        updateLeave,
        deleteLeave,
        decideLeave,
        createMedical,
        updateMedical,
        deleteMedical,
        createPayroll,
        updatePayroll,
        deletePayroll,
        syncPayrollFinance,
        createDischarge,
        updateDischarge,
        deleteDischarge,
        toggleDischargeHandover,
        completeDischarge,
        createDependent,
        updateDependent,
        deleteDependent,
        saveMemberBeneficiaryShares,
        createSuccessionPlan,
        updateSuccessionPlan,
        deleteSuccessionPlan,
        createClearance,
        updateClearance,
        deleteClearance,
        focusedArchiveTarget,
        openMemberArchive,
        clearFocusedArchiveTarget,
        toggleLegalHold,
        addArchiveDocument,
        updateArchiveDocument,
        deleteArchiveDocument,
        submitSelfService,
        updateSelfService,
        deleteSelfService,
        createWorkflow,
        updateWorkflow,
        deleteWorkflow,
        signWorkflow,
        focusedCredentialMemberId,
        openMemberCredentials,
        clearFocusedCredentialMemberId,
        issueIdCard,
        updateIdCard,
        deleteIdCard,
        issueDrivingLicense,
        updateDrivingLicense,
        deleteDrivingLicense,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
}

export function useERP(): ERPContextValue {
  const ctx = useContext(ERPContext);
  if (!ctx) throw new Error('useERP must be used within ERPProvider');
  return ctx;
}
