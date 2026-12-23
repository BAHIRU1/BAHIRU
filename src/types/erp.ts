export type Language = 'am' | 'en';

export type ClearanceLevel = 'Public' | 'Restricted' | 'Confidential' | 'Secret' | 'Top Secret';

export type UserRole =
  | 'HR_ADMIN'
  | 'COMMANDER'
  | 'MEDICAL_OFFICER'
  | 'FINANCE_CLERK'
  | 'ARCHIVE_OFFICER'
  | 'MEMBER';

export type ModuleId =
  | 'dashboard'
  | 'personnel'
  | 'organization'
  | 'recruitment'
  | 'promotions'
  | 'transfers'
  | 'training'
  | 'appraisal'
  | 'discipline'
  | 'awards'
  | 'leave'
  | 'medical'
  | 'payroll'
  | 'retirement'
  | 'dependents'
  | 'planning'
  | 'clearance'
  | 'archive'
  | 'reports'
  | 'selfservice'
  | 'credentials'
  | 'rbac'
  | 'workflow'
  | 'integrations'
  | 'gmail';

export interface ChangeHistoryItem {
  id: string;
  timestamp: string;
  actor: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface ServiceBreakPeriod {
  id: string;
  fromIso: string;
  toIso: string;
  days: number;
  reasonAm?: string;
  reasonEn?: string;
}

export interface PersonnelRecord {
  id: string;
  militaryId: string;
  previousTempId?: string;
  fullNameAm: string;
  fullNameEn: string;
  photoUrl: string;
  gender: 'M' | 'F';
  birthDate: string;
  birthPlaceAm: string;
  birthPlaceEn: string;
  regionAm: string;
  regionEn: string;
  zoneAm?: string;
  zoneEn?: string;
  woredaAm?: string;
  woredaEn?: string;
  kebeleAm?: string;
  kebeleEn?: string;
  religionAm: string;
  religionEn: string;
  nationalId: string;
  bankAccount: string;
  phone: string;
  addressAm: string;
  addressEn: string;
  educationAm: string;
  educationEn: string;
  professionAm: string;
  professionEn: string;
  languages: string[];
  biometricStatus: 'Verified' | 'Enrolled' | 'Pending';
  biometricHash: string;
  rankCode: string;
  rankAm: string;
  rankEn: string;
  yearsInRank: number;
  currentRankDate?: string;
  serviceStartDate: string;
  oathDate?: string;
  interruptedServiceDays?: number;
  serviceBreakPeriods?: ServiceBreakPeriod[];
  unitId: string;
  unitNameAm: string;
  unitNameEn: string;
  commandAm: string;
  commandEn: string;
  positionId?: string;
  jobTitleCode?: string;
  positionAm: string;
  positionEn: string;
  clearanceLevel: ClearanceLevel;
  fitnessCategory: 'A1' | 'A2' | 'B1' | 'C';
  status: 'Active' | 'On Leave' | 'Training' | 'Deployed' | 'Retired' | 'Discharged';
  baseSalaryETB: number;
  dutyAllowanceETB: number;
  latestAppraisalScore: number;
  leaveBalanceDays: number;
  nationId?: string;
  referenceNo?: string;
  referenceDate?: string;
  sortByName?: string;
  remark?: string;
  maritalStatus?: string;
  armyType?: string;
  erken?: string;
  pensionCode?: string;
  educationType?: string;
  rankIdRaw?: string;
  healthStatusRaw?: string;
  currentStatusRaw?: string;
  changeHistory: ChangeHistoryItem[];
}

export interface OrgUnit {
  id: string;
  parentId: string | null;
  level: 'Directorate' | 'Command' | 'Division' | 'Brigade' | 'Battalion';
  nameAm: string;
  nameEn: string;
  code: string;
  commanderAm: string;
  commanderEn: string;
  locationAm: string;
  locationEn: string;
  authorizedCount: number;
  actualCount: number;
  lastChangeDate: string;
  lastChangeNoteAm: string;
  lastChangeNoteEn: string;
}

export interface OrgJobPosition {
  id: string;
  rowNumber?: number;
  structureCode: string;
  structureNameAm: string;
  structureNameEn?: string;
  jobTitleCode: string;
  jobTitleNameAm: string;
  jobTitleNameEn?: string;
  parentJobCode: string;
  parentJobNameAm: string;
  militaryRankFrom: string;
  militaryRankTo: string;
  quota: number;
  jobOwner: 'ወታደር' | 'ሲቪል/ወታ' | 'ሲቪል';
  militaryJobLevel?: string;
  civilJobLevel?: string;
  profession?: string;
  requirements?: string;
  trainingCourse?: string;
  periodOfTraining?: string;
  remarks?: string;
}

export interface CandidateRecord {
  id: string;
  applicantCode: string;
  intakeRound?: string;
  fullNameAm: string;
  fullNameEn: string;
  gender: 'M' | 'F';
  birthDate: string;
  regionAm: string;
  regionEn: string;
  zoneAm?: string;
  zoneEn?: string;
  woredaAm?: string;
  woredaEn?: string;
  kebeleAm?: string;
  kebeleEn?: string;
  educationAm: string;
  educationEn: string;
  medicalScore: number;
  fitnessScore: number;
  academicScore: number;
  vettingStatus: 'Pending' | 'Fit' | 'Flagged';
  oathSigned: boolean;
  oathDate?: string;
  targetUnitId: string;
  status: 'Screening' | 'Ready to Enlist' | 'Enlisted' | 'Rejected';
  enlistedMilitaryId?: string;
}

export interface PromotionCase {
  id: string;
  personnelId: string;
  militaryId: string;
  memberNameAm: string;
  memberNameEn: string;
  currentRankAm: string;
  currentRankEn: string;
  previousRankDate?: string;
  proposedRankAm: string;
  proposedRankEn: string;
  yearsInRank: number;
  appraisalScore: number;
  cumulativeEfficiencyScore?: number;
  efficiencyCompletionRatio?: string;
  efficiencyAllYearsComplete?: boolean;
  actionType: 'Promotion' | 'Demotion';
  stage: 'Proposed' | 'Committee Review' | 'Approved' | 'Rejected';
  committeeNoteAm: string;
  committeeNoteEn: string;
  effectiveDate: string;
}

export interface TransferOrder {
  id: string;
  personnelId: string;
  militaryId: string;
  memberNameAm: string;
  memberNameEn: string;
  fromUnitAm: string;
  fromUnitEn: string;
  toUnitId: string;
  toUnitAm: string;
  toUnitEn: string;
  toPositionId?: string;
  toPositionCode?: string;
  toPositionNameAm?: string;
  toPositionNameEn?: string;
  newDutyAllowanceETB: number;
  logisticsCleared: boolean;
  status: 'Requested' | 'Approved' | 'Completed';
  effectiveDate: string;
  reasonAm: string;
  reasonEn: string;
}

export interface TrainingRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  academyAm: string;
  academyEn: string;
  courseAm: string;
  courseEn: string;
  isForeignScholarship: boolean;
  countryAm: string;
  countryEn: string;
  completionDate: string;
  expiryDate: string;
  impactScore: number;
  status: 'In Progress' | 'Completed' | 'Expiring Soon';
}

export interface AppraisalRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  periodLabel: string;
  score: number;
  rankCodeAtEval?: string;
  stayYearNumber?: number;
  evalCycle?: 'Annual' | 'H1' | 'H2';
  ethiopianYear?: number;
  directCommanderAm: string;
  directCommanderEn: string;
  seniorCommanderSigned: boolean;
  appealStatus: 'None' | 'Appeal Filed' | 'Resolved';
  appealNoteAm?: string;
  appealNoteEn?: string;
}

export interface DisciplineCase {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  offenseAm: string;
  offenseEn: string;
  actionTakenAm: string;
  actionTakenEn: string;
  courtTrackingCode: string;
  clearanceRequired: ClearanceLevel;
  appealStatus: 'Open' | 'Under Appeal' | 'Closed';
  date: string;
}

export interface AwardRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  medalTypeAm: string;
  medalTypeEn: string;
  citationAm: string;
  citationEn: string;
  status: 'Nominated' | 'Approved' | 'Awarded';
  ceremonyDate: string;
  pensionBonusPercent: number;
}

export interface LeaveRequest {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  unitId: string;
  leaveType: 'Annual' | 'Sick' | 'Maternity' | 'Special' | 'AWOL Alert';
  startDate: string;
  endDate: string;
  days: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Flagged';
  reasonAm: string;
  reasonEn: string;
}

export interface MedicalRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  fitnessCategory: 'A1' | 'A2' | 'B1' | 'C';
  lastExamDate: string;
  facilityAm: string;
  facilityEn: string;
  conditionSummaryAm: string;
  conditionSummaryEn: string;
  disabilityPercent: number;
  confidentiality: ClearanceLevel;
}

export interface PayrollEntry {
  id: string;
  personnelId: string;
  militaryId: string;
  memberNameAm: string;
  memberNameEn: string;
  rankAm: string;
  rankEn: string;
  bankAccount: string;
  basePay: number;
  dutyAllowance: number;
  incomeTax: number;
  pensionEmployee: number;
  loanDeduction: number;
  netPay: number;
  financeSynced: boolean;
}

export interface DischargeCase {
  id: string;
  personnelId: string;
  militaryId: string;
  memberNameAm: string;
  memberNameEn: string;
  reason: 'Retirement' | 'Medical' | 'Voluntary' | 'Discipline';
  projectedDate: string;
  oathDate?: string;
  yearsOfService: number;
  monthlySalaryETB?: number;
  monthlyIncomeTaxETB?: number;
  netMonthlySalaryETB?: number;
  servicePayMultiplierMonths?: number;
  servicePaymentETB?: number;
  estimatedMonthlyPensionETB: number;
  logisticsHandoverDone: boolean;
  pensionAgencySynced: boolean;
  status: 'Notice Issued' | 'Clearance Pending' | 'Transitioned to Veteran';
}

export interface DependentCareRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  dependentNameAm: string;
  dependentNameEn: string;
  relationshipAm: string;
  relationshipEn: string;
  careProgram: 'Standard Beneficiary' | 'Martyr Family Support' | 'Wounded Care' | 'Veteran Rehab';
  sharePercent?: number;
  monthlyStipendETB: number;
  supportStatus: 'Active' | 'Review Due';
}

export interface ClearanceRecord {
  id: string;
  personnelId: string;
  memberNameAm: string;
  memberNameEn: string;
  level: ClearanceLevel;
  issuedDate: string;
  renewalDueDate: string;
  vettingOfficerAm: string;
  vettingOfficerEn: string;
  status: 'Valid' | 'Renewal Due' | 'Suspended';
}

export interface ArchiveDocument {
  id: string;
  personnelId: string;
  militaryId: string;
  memberNameAm: string;
  memberNameEn: string;
  docTypeAm: string;
  docTypeEn: string;
  titleAm: string;
  titleEn: string;
  physicalLocation: string;
  retentionYears: number;
  legalHold: boolean;
  version: number;
  digitizedDate: string;
  ocrSummaryAm: string;
  ocrSummaryEn: string;
  completenessVerified: boolean;
  fileName?: string;
  fileMimeType?: string;
  fileDataUrl?: string;
}

export interface WorkflowItem {
  id: string;
  module: string;
  titleAm: string;
  titleEn: string;
  requesterAm: string;
  requesterEn: string;
  stepCurrent: number;
  stepTotal: number;
  digitalSealSigned: boolean;
  status: 'Pending Signature' | 'In Review' | 'Completed';
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  module: string;
  action: string;
  target: string;
  clearanceContext: ClearanceLevel;
}

export interface SelfServiceRequest {
  id: string;
  personnelId: string;
  type: 'Certificate' | 'Data Correction' | 'Leave Inquiry';
  summaryAm: string;
  summaryEn: string;
  submittedDate: string;
  status: 'Pending Approval' | 'Approved';
}

export type SuccessionCriticality = 'Critical' | 'High' | 'Standard';
export type SuccessionReadinessHorizon =
  | 'Ready Now'
  | '1–6 Months'
  | '6–12 Months'
  | '1–2 Years'
  | 'Development Needed';
export type SuccessionPlanStatus =
  | 'Covered'
  | 'At Risk'
  | 'Vacant Pipeline'
  | 'Handover In Progress';

export interface SuccessionPlanRecord {
  id: string;
  unitId: string;
  unitNameAm: string;
  unitNameEn: string;
  positionId?: string;
  billetTitleAm: string;
  billetTitleEn: string;
  requiredRankCode: string;
  requiredRankAm: string;
  requiredRankEn: string;
  requiredClearance: ClearanceLevel;
  criticality: SuccessionCriticality;
  incumbentPersonnelId?: string;
  primarySuccessorId?: string;
  secondarySuccessorId?: string;
  readinessHorizon: SuccessionReadinessHorizon;
  targetHandoverDate: string;
  developmentPlanAm: string;
  developmentPlanEn: string;
  status: SuccessionPlanStatus;
  lastReviewedDate: string;
}

export interface RecruitGanttPhase {
  id: string;
  code: string;
  titleAm: string;
  titleEn: string;
  ownerAm: string;
  ownerEn: string;
  startMonth: number;
  endMonth: number;
  progressPercent: number;
  status: 'Planned' | 'In Progress' | 'Completed' | 'Delayed';
  deliverableAm: string;
  deliverableEn: string;
}

export interface RecruitZoneAllocation {
  zoneId: string;
  zoneAm: string;
  zoneEn: string;
  plannedQuota: number;
  femaleTarget: number;
  trainingCenterId: string;
  trainingCenterBreakdown?: Record<string, number>;
  startMonth?: number;
  endMonth?: number;
  progressPercent?: number;
}

export interface RecruitRegionAllocation {
  regionId: string;
  regionAm: string;
  regionEn: string;
  shortCode: string;
  plannedQuota: number;
  femaleTarget: number;
  startMonth?: number;
  endMonth?: number;
  progressPercent?: number;
  zones: RecruitZoneAllocation[];
}

export interface RecruitQuotaPlan {
  id: string;
  fiscalYearEc: number;
  intakeRound: string;
  titleAm: string;
  titleEn: string;
  totalTarget: number;
  trainingAssignmentMode?: 'mixed' | 'regional';
  status: 'Draft' | 'Approved' | 'Executing' | 'Completed';
  createdAt: string;
  notesAm: string;
  notesEn: string;
  phases?: RecruitGanttPhase[];
  regions: RecruitRegionAllocation[];
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type MilitaryIdCardCategory =
  | 'Active Duty'
  | 'Command Staff'
  | 'Air Force'
  | 'Navy'
  | 'Commando & Airborne'
  | 'Reserve'
  | 'Veteran'
  | 'Defense Civilian'
  | 'Peacekeeping Military'
  | 'Peacekeeping Civilian';

export type CredentialCardStatus = 'Active' | 'Expiring Soon' | 'Suspended' | 'Revoked' | 'Lost';

export interface MilitaryIdCard {
  id: string;
  cardNumber: string;
  barcodeValue: string;
  personnelId: string;
  militaryId: string;
  fullNameAm: string;
  fullNameEn: string;
  rankAm: string;
  rankEn: string;
  rankCode: string;
  photoUrl: string;
  gender: 'M' | 'F';
  birthDate: string;
  nationalId: string;
  unitNameAm: string;
  unitNameEn: string;
  commandAm: string;
  commandEn: string;
  positionAm: string;
  positionEn: string;
  clearanceLevel: ClearanceLevel;
  bloodGroup: BloodGroup;
  cardCategory: MilitaryIdCardCategory;
  missionCode?: string;
  missionNameAm?: string;
  missionNameEn?: string;
  contingentLabel?: string;
  employeeGrade?: string;
  badgeNumber?: string;
  badgeAccessZone?: string;
  issueDate: string;
  expiryDate: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  issuingAuthorityAm: string;
  issuingAuthorityEn: string;
  status: CredentialCardStatus;
  statusReasonAm?: string;
  statusReasonEn?: string;
  lastPrintedAt?: string;
}

export type DrivingLicenseClassCode = 'M1' | 'A1' | 'D1' | 'D2' | 'D3' | 'H4' | 'S5';

export type DefenseLicenseTierCode =
  | 'AUTO_RED'
  | 'D1_H1_YELLOW'
  | 'D2_H2_F1_BLUE'
  | 'D3_H3_F2_GREEN'
  | 'MACHINERY_BROWN'
  | 'SPECIAL_CIVIL_WHITE';

export interface LicenseViolationEntry {
  id: string;
  date: string;
  descriptionAm: string;
  descriptionEn: string;
  points: number;
  recordedBy: string;
}

export interface MilitaryDrivingLicense {
  id: string;
  licenseNumber: string;
  barcodeValue: string;
  personnelId: string;
  militaryId: string;
  fullNameAm: string;
  fullNameEn: string;
  rankAm: string;
  rankEn: string;
  photoUrl: string;
  gender?: 'M' | 'F';
  birthDate: string;
  bloodGroup: BloodGroup;
  unitNameAm: string;
  unitNameEn: string;
  licenseTier?: DefenseLicenseTierCode;
  licenseGradeLabelAm?: string;
  licenseGradeLabelEn?: string;
  vehicleClasses: DrivingLicenseClassCode[];
  transmissionType: 'Manual & Auto' | 'Automatic Only';
  medicalFitnessNoteAm: string;
  medicalFitnessNoteEn: string;
  requiresCorrectiveLenses: boolean;
  demeritPoints: number;
  violations: LicenseViolationEntry[];
  issueDate: string;
  expiryDate: string;
  emergencyContactName?: string;
  emergencyRegionAm?: string;
  emergencyZoneAm?: string;
  emergencyWoredaAm?: string;
  emergencyKebeleAm?: string;
  emergencyContactPhone?: string;
  driverPhone?: string;
  authoritySignatoryAm?: string;
  authoritySignatoryEn?: string;
  ftaBookletRef?: string;
  issuingAuthorityAm: string;
  issuingAuthorityEn: string;
  status: CredentialCardStatus;
  statusReasonAm?: string;
  statusReasonEn?: string;
  lastPrintedAt?: string;
}

export interface ERPState {
  personnel: PersonnelRecord[];
  orgUnits: OrgUnit[];
  orgPositions?: OrgJobPosition[];
  candidates: CandidateRecord[];
  recruitQuotaPlans?: RecruitQuotaPlan[];
  promotions: PromotionCase[];
  transfers: TransferOrder[];
  trainings: TrainingRecord[];
  appraisals: AppraisalRecord[];
  disciplineCases: DisciplineCase[];
  awards: AwardRecord[];
  leaveRequests: LeaveRequest[];
  medicalRecords: MedicalRecord[];
  payrollEntries: PayrollEntry[];
  dischargeCases: DischargeCase[];
  dependentCare: DependentCareRecord[];
  clearances: ClearanceRecord[];
  archiveDocuments: ArchiveDocument[];
  workflows: WorkflowItem[];
  auditLogs: AuditLogEntry[];
  selfServiceRequests: SelfServiceRequest[];
  successionPlans?: SuccessionPlanRecord[];
  idCards?: MilitaryIdCard[];
  drivingLicenses?: MilitaryDrivingLicense[];
  lastBackupAt: string;
  usedIdRegistry?: string[];
}
