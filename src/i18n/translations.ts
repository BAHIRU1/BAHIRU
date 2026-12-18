import { Language, ModuleId, UserRole, ClearanceLevel } from '../types/erp';

export const ROLE_LABELS: Record<UserRole, { am: string; en: string; clearance: ClearanceLevel }> = {
  HR_ADMIN: {
    am: 'የሰው ሃብት አስተዳዳሪ (ሙሉ መዳረሻ)',
    en: 'HR Directorate Admin',
    clearance: 'Top Secret',
  },
  COMMANDER: {
    am: 'የዕዝ አዛዥ (Command View)',
    en: 'Command Officer',
    clearance: 'Secret',
  },
  MEDICAL_OFFICER: {
    am: 'የህክምና መኮንን (ልዩ የህክምና መዳረሻ)',
    en: 'Military Medical Officer',
    clearance: 'Secret',
  },
  FINANCE_CLERK: {
    am: 'የደመወዝ እና ፋይናንስ ባለሙያ',
    en: 'Payroll & Finance Specialist',
    clearance: 'Confidential',
  },
  ARCHIVE_OFFICER: {
    am: 'የማህደር እና ዲጂታላይዜሽን ባለሙያ',
    en: 'Archive & Digitization Officer',
    clearance: 'Confidential',
  },
  MEMBER: {
    am: 'የሰራዊት አባል (ራስ-አገልግሎት)',
    en: 'Service Member (Self-Service)',
    clearance: 'Restricted',
  },
};

export const CLEARANCE_RANK: Record<ClearanceLevel, number> = {
  Public: 1,
  Restricted: 2,
  Confidential: 3,
  Secret: 4,
  'Top Secret': 5,
};

export interface NavGroup {
  id: string;
  labelAm: string;
  labelEn: string;
  items: { id: ModuleId; num: string; am: string; en: string }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    labelAm: 'አዛዥ ዳሽቦርድ',
    labelEn: 'Command Overview',
    items: [
      { id: 'dashboard', num: '00', am: 'ዋና ዳሽቦርድ እና ትንተና', en: 'Executive Dashboard' },
    ],
  },
  {
    id: 'core',
    labelAm: 'ሀ. ዋና ሞጁሎች (1–14)',
    labelEn: 'A. Core HR Modules',
    items: [
      { id: 'personnel', num: '01', am: 'የአባላት ዋና መረጃ', en: 'Personnel Master Data' },
      { id: 'organization', num: '02', am: 'አደረጃጀት እና መደብ', en: 'Organization & Posts' },
      { id: 'recruitment', num: '03', am: 'ምልመላ እና ቅጥር', en: 'Recruitment & Vetting' },
      { id: 'promotions', num: '04', am: 'ማዕረግ እና እድገት', en: 'Ranks & Promotions' },
      { id: 'transfers', num: '05', am: 'ዝውውር እና ምደባ', en: 'Transfers & Deployment' },
      { id: 'training', num: '06', am: 'ስልጠና እና ትምህርት', en: 'Training & Academies' },
      { id: 'appraisal', num: '07', am: 'የሥራ አፈጻጸም ግምገማ', en: 'Performance Appraisal' },
      { id: 'discipline', num: '08', am: 'ዲሲፕሊን እና ቅሬታ', en: 'Discipline & Courts' },
      { id: 'awards', num: '09', am: 'ሽልማት እና ኒሻን', en: 'Awards & Medals' },
      { id: 'leave', num: '10', am: 'ፈቃድ እና የስራ ሰዓት', en: 'Leave & Readiness' },
      { id: 'medical', num: '11', am: 'ጤና እና ህክምና', en: 'Health & Medical' },
      { id: 'payroll', num: '12', am: 'ደመወዝ እና ጥቅማ ጥቅም', en: 'Payroll Interface' },
      { id: 'retirement', num: '13', am: 'ጡረታ እና ሰናብት', en: 'Retirement & Discharge' },
      { id: 'dependents', num: '14', am: 'ደጋፊ ቤተሰብ እና እንክብካቤ', en: 'Dependents & Care' },
    ],
  },
  {
    id: 'support',
    labelAm: 'ለ. ድጋፍ እና ትንተና (15–19)',
    labelEn: 'B. Support & Digitization',
    items: [
      { id: 'planning', num: '15', am: 'የሰው ኃይል እቅድ እና ትንበያ', en: 'Workforce Planning' },
      { id: 'clearance', num: '16', am: 'የደህንነት ማጣራት', en: 'Security Clearance' },
      { id: 'archive', num: '17', am: 'ማህደር እና ዲጂታላይዜሽን', en: 'Archive & Digitization' },
      { id: 'reports', num: '18', am: 'ሪፖርት እና መላኪያ', en: 'Reports & Exports' },
      { id: 'selfservice', num: '19', am: 'የራስ-አገልግሎት ፖርታል', en: 'Self-Service Portal' },
      { id: 'credentials', num: '24', am: 'መታወቂያ እና መንጃ ፍቃድ', en: 'Defense ID & Driving License' },
    ],
  },
  {
    id: 'admin',
    labelAm: 'ሐ. ሲስተም አስተዳደር (20–22)',
    labelEn: 'C. System & Governance',
    items: [
      { id: 'rbac', num: '20', am: 'ተጠቃሚ፣ ሚና እና ኦዲት', en: 'RBAC & Audit Log' },
      { id: 'workflow', num: '21', am: 'የስራ ፍሰት እና ማህተም', en: 'Workflow & Sign-off' },
      { id: 'integrations', num: '22', am: 'ውህደቶች፣ ሲንክ እና ደረጃዎች', en: 'Integrations & Sync' },
      { id: 'gmail', num: '23', am: 'ጂሜይል (Gmail) እና መልዕክት', en: 'Gmail & Official Mail' },
    ],
  },
];

export function t(lang: Language, am: string, en: string): string {
  return lang === 'am' ? am : en;
}
