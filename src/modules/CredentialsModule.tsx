import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Car,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Globe2,
  Pencil,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import {
  BloodGroup,
  CredentialCardStatus,
  DefenseLicenseTierCode,
  DrivingLicenseClassCode,
  MilitaryDrivingLicense,
  MilitaryIdCard,
  MilitaryIdCardCategory,
} from '../types/erp';
import {
  buildDrivingLicenseBarcodeValue,
  buildMilitaryIdBarcodeValue,
  encodeCode128B,
  getBarcodePrefixForCategory,
  verifyCredentialBarcodeChecksum,
} from '../utils/barcodeGenerator';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { exportHtmlElementToPdf } from '../utils/pdfExport';
import {
  Code128Barcode,
  DEFENSE_LICENSE_TIERS,
  DEFENSE_TIER_LIST,
  DRIVING_CLASS_CATALOG,
  ID_CATEGORY_LABELS,
  ID_CATEGORY_THEMES,
  MilitaryDrivingLicenseSheet,
  MilitaryIdCardSheet,
  QrMatrixBarcode,
  SecurityBadgeSheet,
  credentialStatusLabel,
} from '../components/CredentialCards';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { ModuleHeader, PortraitAvatar, StatusText } from '../components/UIPrimitives';

type CredentialTab = 'id_cards' | 'badges' | 'driving_licenses' | 'scanner';
type CardSideView = 'both' | 'front' | 'back';

const BLOOD_GROUPS: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const ID_CATEGORIES: MilitaryIdCardCategory[] = [
  'Active Duty',
  'Command Staff',
  'Air Force',
  'Navy',
  'Commando & Airborne',
  'Defense Civilian',
  'Peacekeeping Military',
  'Peacekeeping Civilian',
  'Reserve',
  'Veteran',
];

function makeDefaultSerial(category: MilitaryIdCardCategory, count: number): string {
  const prefix = getBarcodePrefixForCategory(category);
  const offset =
    prefix === 'CIV'
      ? 201
      : prefix === 'PKM'
      ? 301
      : prefix === 'PKC'
      ? 401
      : prefix === 'NV'
      ? 501
      : prefix === 'CA'
      ? 601
      : prefix === 'AF'
      ? 151
      : 104;
  const seq = String(count + offset).padStart(5, '0');
  return `ENDF-${prefix}-2019-${seq}`;
}

function makeDefaultBadgeNumber(cardNumber: string, category: MilitaryIdCardCategory): string {
  const prefix = getBarcodePrefixForCategory(category);
  const suffix = cardNumber.replace(/^ENDF-(ID|AF|NV|CA|CIV|PKM|PKC)-?/i, '') || '2019-00101';
  return `BDG-${prefix}-${suffix.replace(/^(ID|AF|NV|CA|CIV|PKM|PKC)-/i, '')}`;
}

function makeDefaultAccessZone(category: MilitaryIdCardCategory, missionCode: string): string {
  if (category === 'Peacekeeping Military') {
    return `${(missionCode || 'UNISFA').toUpperCase()} · SECTOR HQ & FORCE COMPOUND`;
  }
  if (category === 'Peacekeeping Civilian') {
    return `${(missionCode || 'ATMIS').toUpperCase()} · CIVILIAN MISSION ZONE`;
  }
  if (category === 'Air Force') {
    return 'ZONE A · AIR FORCE BASE HQ';
  }
  if (category === 'Navy') {
    return 'ZONE A · NAVAL COMMAND HQ';
  }
  if (category === 'Commando & Airborne') {
    return 'ZONE S · SPECIAL OPS COMPOUND';
  }
  if (category === 'Defense Civilian') {
    return 'ZONE A · HQ & CIVILIAN STAFF WING';
  }
  if (category === 'Command Staff') {
    return 'ZONE S · ALL COMMAND ACCESS';
  }
  return 'ZONE A · MILITARY COMPOUND';
}

function addYearsIso(baseIso: string, years: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  if (!y || !m || !d) return baseIso;
  const targetYear = y + years;
  return `${targetYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function statusTone(status: CredentialCardStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'Active') return 'success';
  if (status === 'Expiring Soon') return 'warning';
  return 'danger';
}

export function CredentialsModule() {
  const {
    state,
    lang,
    focusedCredentialMemberId,
    clearFocusedCredentialMemberId,
    issueIdCard,
    updateIdCard,
    deleteIdCard,
    issueDrivingLicense,
    updateDrivingLicense,
    deleteDrivingLicense,
    showToast,
  } = useERP();

  const idCards = state.idCards ?? [];
  const drivingLicenses = state.drivingLicenses ?? [];

  const [activeTab, setActiveTab] = useState<CredentialTab>('id_cards');
  const [cardSideView, setCardSideView] = useState<CardSideView>('both');

  // ID Card & Badge Registry State
  const [idQuery, setIdQuery] = useState('');
  const [idStatusFilter, setIdStatusFilter] = useState<string>('ALL');
  const [idCategoryFilter, setIdCategoryFilter] = useState<string>('ALL');
  const [idPreviewFormat, setIdPreviewFormat] = useState<'card' | 'badge'>('card');
  const [badgeQuery, setBadgeQuery] = useState('');
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<string>('ALL');
  const [selectedIdCardId, setSelectedIdCardId] = useState<string>(idCards[0]?.id ?? '');
  const [selectedBadgeCardId, setSelectedBadgeCardId] = useState<string>(
    idCards.find((c) => c.cardCategory === 'Defense Civilian' || c.cardCategory === 'Peacekeeping Military' || c.cardCategory === 'Peacekeeping Civilian')?.id ??
      idCards[0]?.id ??
      ''
  );
  const [showIdForm, setShowIdForm] = useState(false);
  const [editingIdCard, setEditingIdCard] = useState<MilitaryIdCard | null>(null);
  const [confirmDeleteIdCard, setConfirmDeleteIdCard] = useState<string | null>(null);

  useEffect(() => {
    if (!showIdForm) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowIdForm(false);
        setEditingIdCard(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIdForm]);

  // Driving License Registry State
  const [dlQuery, setDlQuery] = useState('');
  const [dlStatusFilter, setDlStatusFilter] = useState<string>('ALL');
  const [dlClassFilter, setDlClassFilter] = useState<string>('ALL');
  const [dlTierFilter, setDlTierFilter] = useState<string>('ALL');
  const [selectedDlId, setSelectedDlId] = useState<string>(drivingLicenses[0]?.id ?? '');
  const [showDlForm, setShowDlForm] = useState(false);
  const [editingDl, setEditingDl] = useState<MilitaryDrivingLicense | null>(null);
  const [confirmDeleteDl, setConfirmDeleteDl] = useState<string | null>(null);

  // Violation quick-add inside Driving License view
  const [showViolationForm, setShowViolationForm] = useState(false);
  const [violationDescAm, setViolationDescAm] = useState('');
  const [violationDescEn, setViolationDescEn] = useState('');
  const [violationPoints, setViolationPoints] = useState('2');

  // Barcode Verification Gate State
  const [scanInput, setScanInput] = useState(idCards[0]?.barcodeValue ?? '');

  // Card PDF export refs
  const idCardPrintRef = useRef<HTMLDivElement | null>(null);
  const badgeCardPrintRef = useRef<HTMLDivElement | null>(null);
  const dlCardPrintRef = useRef<HTMLDivElement | null>(null);
  const [isExportingCardPdf, setIsExportingCardPdf] = useState(false);

  // Create/Edit ID Card & Badge Form Fields
  const defaultMember = state.personnel[0];
  const todayIso = new Date().toISOString().slice(0, 10);

  const [useCustomHolder, setUseCustomHolder] = useState<boolean>(false);
  const [idFormMemberId, setIdFormMemberId] = useState<string>(defaultMember?.id ?? '');
  const [customMilitaryId, setCustomMilitaryId] = useState<string>('');
  const [customFullNameAm, setCustomFullNameAm] = useState<string>('');
  const [customFullNameEn, setCustomFullNameEn] = useState<string>('');
  const [customRankAm, setCustomRankAm] = useState<string>('');
  const [customRankEn, setCustomRankEn] = useState<string>('');
  const [customUnitAm, setCustomUnitAm] = useState<string>('');
  const [customUnitEn, setCustomUnitEn] = useState<string>('');
  const [customPositionAm, setCustomPositionAm] = useState<string>('');
  const [customPositionEn, setCustomPositionEn] = useState<string>('');
  const [customNationalId, setCustomNationalId] = useState<string>('FAN-');
  const [customGender, setCustomGender] = useState<'M' | 'F'>('M');
  const [customBirthDate, setCustomBirthDate] = useState<string>('1990-01-01');
  const [customClearance, setCustomClearance] = useState<string>('Confidential');

  const [idFormNumber, setIdFormNumber] = useState<string>(() => makeDefaultSerial('Active Duty', idCards.length));
  const [idFormCategory, setIdFormCategory] = useState<MilitaryIdCardCategory>('Active Duty');
  const [idFormBloodGroup, setIdFormBloodGroup] = useState<BloodGroup>('O+');
  const [idFormIssueDate, setIdFormIssueDate] = useState<string>(todayIso);
  const [idFormExpiryDate, setIdFormExpiryDate] = useState<string>(() => addYearsIso(todayIso, 5));
  const [idFormEmergencyName, setIdFormEmergencyName] = useState<string>('');
  const [idFormEmergencyPhone, setIdFormEmergencyPhone] = useState<string>('+251-911-');
  const [idFormPhotoUrl, setIdFormPhotoUrl] = useState<string>('');
  const [idFormMissionCode, setIdFormMissionCode] = useState<string>('');
  const [idFormMissionNameAm, setIdFormMissionNameAm] = useState<string>('');
  const [idFormMissionNameEn, setIdFormMissionNameEn] = useState<string>('');
  const [idFormContingent, setIdFormContingent] = useState<string>('');
  const [idFormEmployeeGrade, setIdFormEmployeeGrade] = useState<string>('');
  const [idFormBadgeNumber, setIdFormBadgeNumber] = useState<string>('');
  const [idFormAccessZone, setIdFormAccessZone] = useState<string>('');
  const idPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Create/Edit Driving License Form Fields (Directive 5.8.5–5.8.7)
  const [dlFormMemberId, setDlFormMemberId] = useState<string>(defaultMember?.id ?? '');
  const [dlFormNumber, setDlFormNumber] = useState<string>(() => {
    const seq = String(drivingLicenses.length + 501).padStart(5, '0');
    return `ENDF-DL-2019-${seq}`;
  });
  const [dlFormTier, setDlFormTier] = useState<DefenseLicenseTierCode>('AUTO_RED');
  const [dlFormGender, setDlFormGender] = useState<'M' | 'F'>(defaultMember?.gender ?? 'M');
  const [dlFormBloodGroup, setDlFormBloodGroup] = useState<BloodGroup>('O+');
  const [dlFormClasses, setDlFormClasses] = useState<DrivingLicenseClassCode[]>(['A1']);
  const [dlFormTransmission, setDlFormTransmission] = useState<'Manual & Auto' | 'Automatic Only'>(
    'Manual & Auto'
  );
  const [dlFormLenses, setDlFormLenses] = useState<boolean>(false);
  const [dlFormMedicalAm, setDlFormMedicalAm] = useState<string>('ብቁ (A1 · መደበኛ)');
  const [dlFormMedicalEn, setDlFormMedicalEn] = useState<string>('Fit (A1 Normal)');
  const [dlFormIssueDate, setDlFormIssueDate] = useState<string>(todayIso);
  const [dlFormExpiryDate, setDlFormExpiryDate] = useState<string>(() => addYearsIso(todayIso, 4));
  const [dlFormEmergencyName, setDlFormEmergencyName] = useState<string>('');
  const [dlFormEmergencyRegion, setDlFormEmergencyRegion] = useState<string>(defaultMember?.regionAm ?? 'አዲስ አበባ');
  const [dlFormEmergencyZone, setDlFormEmergencyZone] = useState<string>(defaultMember?.zoneAm ?? 'ቦሌ');
  const [dlFormEmergencyWoreda, setDlFormEmergencyWoreda] = useState<string>(defaultMember?.woredaAm ?? '03');
  const [dlFormEmergencyKebele, setDlFormEmergencyKebele] = useState<string>(defaultMember?.kebeleAm ?? '05');
  const [dlFormEmergencyPhone, setDlFormEmergencyPhone] = useState<string>(defaultMember?.phone ?? '+251-911-');
  const [dlFormSignatoryAm, setDlFormSignatoryAm] = useState<string>('ብ/ጄነራል ተስፋዬ ገብሬ (የትራንስፖርት መምሪያ)');
  const [dlFormSignatoryEn, setDlFormSignatoryEn] = useState<string>('Brig. Gen. Tesfaye Gebre');
  const [dlFormFtaBookletRef, setDlFormFtaBookletRef] = useState<string>('');
  const [dlFormPhotoUrl, setDlFormPhotoUrl] = useState<string>('');
  const dlPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Handle deep-link from Module 01 Personnel Master Data
  useEffect(() => {
    if (!focusedCredentialMemberId) return;
    const member = state.personnel.find((p) => p.id === focusedCredentialMemberId);
    if (member) {
      const existingCard = idCards.find((c) => c.personnelId === member.id);
      if (existingCard) {
        setSelectedIdCardId(existingCard.id);
        setShowIdForm(false);
      } else {
        setIdFormMemberId(member.id);
        setIdFormPhotoUrl(member.photoUrl);
        setIdFormEmergencyPhone(member.phone || '+251-911-');
        setShowIdForm(true);
      }
      const existingDl = drivingLicenses.find((l) => l.personnelId === member.id);
      if (existingDl) {
        setSelectedDlId(existingDl.id);
      } else {
        setDlFormMemberId(member.id);
        setDlFormPhotoUrl(member.photoUrl);
      }
    }
    clearFocusedCredentialMemberId();
  }, [focusedCredentialMemberId, state.personnel, idCards, drivingLicenses, clearFocusedCredentialMemberId]);

  const filteredIdCards = useMemo(() => {
    const q = idQuery.trim().toLowerCase();
    return idCards.filter((c) => {
      const matchesQ =
        !q ||
        c.cardNumber.toLowerCase().includes(q) ||
        c.barcodeValue.toLowerCase().includes(q) ||
        c.militaryId.toLowerCase().includes(q) ||
        c.fullNameAm.toLowerCase().includes(q) ||
        c.fullNameEn.toLowerCase().includes(q) ||
        c.unitNameAm.toLowerCase().includes(q) ||
        (c.missionCode ?? '').toLowerCase().includes(q) ||
        (c.contingentLabel ?? '').toLowerCase().includes(q) ||
        (c.badgeNumber ?? '').toLowerCase().includes(q);
      const matchesStatus = idStatusFilter === 'ALL' || c.status === idStatusFilter;
      const matchesCategory = idCategoryFilter === 'ALL' || c.cardCategory === idCategoryFilter;
      return matchesQ && matchesStatus && matchesCategory;
    });
  }, [idCards, idQuery, idStatusFilter, idCategoryFilter]);

  const selectedIdCard =
    filteredIdCards.find((c) => c.id === selectedIdCardId) ?? filteredIdCards[0] ?? null;

  const filteredBadgeCards = useMemo(() => {
    const q = badgeQuery.trim().toLowerCase();
    return idCards.filter((c) => {
      const matchesQ =
        !q ||
        c.cardNumber.toLowerCase().includes(q) ||
        (c.badgeNumber ?? '').toLowerCase().includes(q) ||
        c.barcodeValue.toLowerCase().includes(q) ||
        c.militaryId.toLowerCase().includes(q) ||
        c.fullNameAm.toLowerCase().includes(q) ||
        c.fullNameEn.toLowerCase().includes(q) ||
        (c.missionCode ?? '').toLowerCase().includes(q) ||
        (c.badgeAccessZone ?? '').toLowerCase().includes(q);
      const matchesCategory = badgeCategoryFilter === 'ALL' || c.cardCategory === badgeCategoryFilter;
      return matchesQ && matchesCategory;
    });
  }, [idCards, badgeQuery, badgeCategoryFilter]);

  const selectedBadgeCard =
    filteredBadgeCards.find((c) => c.id === selectedBadgeCardId) ?? filteredBadgeCards[0] ?? null;

  const filteredLicenses = useMemo(() => {
    const q = dlQuery.trim().toLowerCase();
    return drivingLicenses.filter((l) => {
      const matchesQ =
        !q ||
        l.licenseNumber.toLowerCase().includes(q) ||
        l.barcodeValue.toLowerCase().includes(q) ||
        l.militaryId.toLowerCase().includes(q) ||
        l.fullNameAm.toLowerCase().includes(q) ||
        l.fullNameEn.toLowerCase().includes(q) ||
        l.unitNameAm.toLowerCase().includes(q);
      const matchesStatus = dlStatusFilter === 'ALL' || l.status === dlStatusFilter;
      const matchesClass =
        dlClassFilter === 'ALL' || l.vehicleClasses.includes(dlClassFilter as DrivingLicenseClassCode);
      const matchesTier =
        dlTierFilter === 'ALL' || (l.licenseTier ?? 'AUTO_RED') === dlTierFilter;
      return matchesQ && matchesStatus && matchesClass && matchesTier;
    });
  }, [drivingLicenses, dlQuery, dlStatusFilter, dlClassFilter, dlTierFilter]);

  const selectedDl =
    filteredLicenses.find((l) => l.id === selectedDlId) ?? filteredLicenses[0] ?? null;

  // KPI metrics
  const activeIdCount = idCards.filter((c) => c.status === 'Active').length;
  const activeDlCount = drivingLicenses.filter((l) => l.status === 'Active').length;
  const expiringCount =
    idCards.filter((c) => c.status === 'Expiring Soon').length +
    drivingLicenses.filter((l) => l.status === 'Expiring Soon').length;
  const blockedCount =
    idCards.filter((c) => c.status === 'Suspended' || c.status === 'Revoked' || c.status === 'Lost').length +
    drivingLicenses.filter((l) => l.status === 'Suspended' || l.status === 'Revoked' || l.status === 'Lost').length;

  const handlePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      showToast(t(lang, 'የፎቶው መጠን ከ 2.5MB መብለጥ የለበትም', 'Photo must be under 2.5 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const openNewIdForm = (presetCategory: MilitaryIdCardCategory = 'Active Duty') => {
    setEditingIdCard(null);
    const m = state.personnel[0];
    const isCiv =
      presetCategory === 'Defense Civilian' || presetCategory === 'Peacekeeping Civilian';
    const isPk =
      presetCategory === 'Peacekeeping Military' || presetCategory === 'Peacekeeping Civilian';
    const cardNo = makeDefaultSerial(presetCategory, idCards.length);
    const defaultMission =
      presetCategory === 'Peacekeeping Military'
        ? 'UNISFA'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'ATMIS'
        : '';

    setUseCustomHolder(isCiv);
    setIdFormMemberId(m?.id ?? '');
    setCustomMilitaryId(
      presetCategory === 'Defense Civilian'
        ? `CIV-${String(20420 + idCards.length)}`
        : presetCategory === 'Peacekeeping Civilian'
        ? `PKC-${String(40130 + idCards.length)}`
        : m?.militaryId ?? ''
    );
    setCustomFullNameAm('');
    setCustomFullNameEn('');
    setCustomRankAm(
      presetCategory === 'Defense Civilian'
        ? 'ሲቪል ቋሚ ሰራተኛ'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'የሰላም ማስከበር ሲቪል ባለሙያ'
        : ''
    );
    setCustomRankEn(
      presetCategory === 'Defense Civilian'
        ? 'Permanent Civilian'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'PK Civilian Specialist'
        : ''
    );
    setCustomUnitAm(
      presetCategory === 'Defense Civilian'
        ? 'የመከላከያ ሲቪል አስተዳደር እና ሎጂስቲክስ'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'የሰላም ማስከበር ማዕከል (ሲቪል)'
        : ''
    );
    setCustomUnitEn(
      presetCategory === 'Defense Civilian'
        ? 'Defense Civilian Admin & Logistics'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'Peacekeeping Center (Civilian)'
        : ''
    );
    setCustomPositionAm('');
    setCustomPositionEn('');
    setCustomNationalId('FAN-');
    setCustomGender('M');
    setCustomBirthDate('1990-01-01');
    setCustomClearance(isPk ? 'Secret' : 'Confidential');

    setIdFormCategory(presetCategory);
    setIdFormNumber(cardNo);
    setIdFormBloodGroup('O+');
    setIdFormIssueDate(todayIso);
    setIdFormExpiryDate(addYearsIso(todayIso, isPk ? 2 : 5));
    setIdFormEmergencyName('');
    setIdFormEmergencyPhone(isCiv ? '+251-911-' : m?.phone ?? '+251-911-');
    setIdFormPhotoUrl(isCiv ? '' : m?.photoUrl ?? '');
    setIdFormMissionCode(defaultMission);
    setIdFormMissionNameAm(
      presetCategory === 'Peacekeeping Military'
        ? 'የተ.መ.ድ የሰላም ማስከበር ተልዕኮ (አቢዬ / UNISFA)'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'የአፍሪካ ህብረት የሰላም ማስከበር ተልዕኮ (ATMIS)'
        : ''
    );
    setIdFormMissionNameEn(
      presetCategory === 'Peacekeeping Military'
        ? 'UN Interim Security Force for Abyei (UNISFA)'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'AU Transition Mission in Somalia (ATMIS)'
        : ''
    );
    setIdFormContingent(
      presetCategory === 'Peacekeeping Military'
        ? 'ETH-BATT-18'
        : presetCategory === 'Peacekeeping Civilian'
        ? 'ETH-CIV-10'
        : ''
    );
    setIdFormEmployeeGrade(presetCategory === 'Defense Civilian' ? 'Grade XII' : '');
    setIdFormBadgeNumber(makeDefaultBadgeNumber(cardNo, presetCategory));
    setIdFormAccessZone(makeDefaultAccessZone(presetCategory, defaultMission));
    // Also bring an existing card of the same category into focus behind the modal
    const matchingExisting = idCards.find((c) => c.cardCategory === presetCategory);
    if (matchingExisting) {
      setSelectedIdCardId(matchingExisting.id);
      setSelectedBadgeCardId(matchingExisting.id);
    }
    setShowIdForm(true);
  };

  const openEditIdForm = (card: MilitaryIdCard) => {
    setEditingIdCard(card);
    const linked = state.personnel.find((p) => p.id === card.personnelId);
    const shouldCustom = !linked;
    setUseCustomHolder(shouldCustom);
    setIdFormMemberId(linked?.id ?? state.personnel[0]?.id ?? '');
    setCustomMilitaryId(card.militaryId);
    setCustomFullNameAm(card.fullNameAm);
    setCustomFullNameEn(card.fullNameEn);
    setCustomRankAm(card.rankAm);
    setCustomRankEn(card.rankEn);
    setCustomUnitAm(card.unitNameAm);
    setCustomUnitEn(card.unitNameEn);
    setCustomPositionAm(card.positionAm);
    setCustomPositionEn(card.positionEn);
    setCustomNationalId(card.nationalId);
    setCustomGender(card.gender);
    setCustomBirthDate(card.birthDate);
    setCustomClearance(card.clearanceLevel);

    setIdFormNumber(card.cardNumber);
    setIdFormCategory(card.cardCategory);
    setIdFormBloodGroup(card.bloodGroup);
    setIdFormIssueDate(card.issueDate);
    setIdFormExpiryDate(card.expiryDate);
    setIdFormEmergencyName(card.emergencyContactName);
    setIdFormEmergencyPhone(card.emergencyContactPhone);
    setIdFormPhotoUrl(card.photoUrl);
    setIdFormMissionCode(card.missionCode ?? '');
    setIdFormMissionNameAm(card.missionNameAm ?? '');
    setIdFormMissionNameEn(card.missionNameEn ?? '');
    setIdFormContingent(card.contingentLabel ?? '');
    setIdFormEmployeeGrade(card.employeeGrade ?? '');
    setIdFormBadgeNumber(card.badgeNumber ?? makeDefaultBadgeNumber(card.cardNumber, card.cardCategory));
    setIdFormAccessZone(card.badgeAccessZone ?? makeDefaultAccessZone(card.cardCategory, card.missionCode ?? ''));
    setShowIdForm(true);
  };

  const handleSaveIdCard = (e: React.FormEvent) => {
    e.preventDefault();
    const member = !useCustomHolder ? state.personnel.find((p) => p.id === idFormMemberId) : undefined;
    if (!useCustomHolder && !member) {
      showToast(t(lang, 'እባክዎ አባል ይምረጡ ወይም በእጅ መመዝገቢያ ይጠቀሙ', 'Please select a service member or enter holder details manually'));
      return;
    }
    if (useCustomHolder && (!customFullNameAm.trim() || !customMilitaryId.trim())) {
      showToast(t(lang, 'እባክዎ ሙሉ ስም እና መለያ ቁጥር ያስገቡ', 'Please enter full name and employee/service ID'));
      return;
    }

    const holderMilitaryId = useCustomHolder ? customMilitaryId.trim() : member!.militaryId;
    const holderPersonnelId = useCustomHolder
      ? editingIdCard?.personnelId || `ext-${Date.now()}`
      : member!.id;
    const barcodePrefix = getBarcodePrefixForCategory(idFormCategory);
    const barcodeValue = buildMilitaryIdBarcodeValue(
      holderMilitaryId,
      idFormNumber.trim(),
      idFormExpiryDate,
      barcodePrefix
    );
    const isPk =
      idFormCategory === 'Peacekeeping Military' || idFormCategory === 'Peacekeeping Civilian';
    const isCiv =
      idFormCategory === 'Defense Civilian' || idFormCategory === 'Peacekeeping Civilian';

    const payload = {
      cardNumber: idFormNumber.trim(),
      barcodeValue,
      personnelId: holderPersonnelId,
      militaryId: holderMilitaryId,
      fullNameAm: useCustomHolder ? customFullNameAm.trim() : member!.fullNameAm,
      fullNameEn: useCustomHolder ? (customFullNameEn.trim() || customFullNameAm.trim()) : member!.fullNameEn,
      rankAm: useCustomHolder
        ? customRankAm.trim() || (isCiv ? 'ሲቪል ሰራተኛ' : 'ወታደራዊ አባል')
        : member!.rankAm,
      rankEn: useCustomHolder
        ? customRankEn.trim() || (isCiv ? 'Civilian Staff' : 'Service Member')
        : member!.rankEn,
      rankCode: useCustomHolder ? (isCiv ? 'CIV' : 'PKM') : member!.rankCode,
      photoUrl: idFormPhotoUrl || member?.photoUrl || '',
      gender: useCustomHolder ? customGender : member!.gender,
      birthDate: useCustomHolder ? customBirthDate : member!.birthDate,
      nationalId: useCustomHolder ? (customNationalId.trim() || 'FAN-PENDING') : member!.nationalId,
      unitNameAm: useCustomHolder
        ? customUnitAm.trim() || (isPk ? 'የሰላም ማስከበር ማዕከል' : 'የመከላከያ ሲቪል አስተዳደር')
        : member!.unitNameAm,
      unitNameEn: useCustomHolder
        ? customUnitEn.trim() || (isPk ? 'Peacekeeping Center' : 'Defense Civilian Admin')
        : member!.unitNameEn,
      commandAm: useCustomHolder
        ? isPk
          ? 'የሰላም ማስከበር እና ዓለም አቀፍ ተልዕኮ መምሪያ'
          : 'የመከላከያ ሲቪል ሰው ሃብት ዳይሬክቶሬት'
        : member!.commandAm,
      commandEn: useCustomHolder
        ? isPk
          ? 'Peacekeeping & Intl. Missions Directorate'
          : 'Defense Civilian HR Directorate'
        : member!.commandEn,
      positionAm: useCustomHolder ? (customPositionAm.trim() || customRankAm.trim() || 'ባለሙያ') : member!.positionAm,
      positionEn: useCustomHolder ? (customPositionEn.trim() || customRankEn.trim() || 'Specialist') : member!.positionEn,
      clearanceLevel: useCustomHolder ? (customClearance as MilitaryIdCard['clearanceLevel']) : member!.clearanceLevel,
      bloodGroup: idFormBloodGroup,
      cardCategory: idFormCategory,
      issueDate: idFormIssueDate,
      expiryDate: idFormExpiryDate,
      emergencyContactName: idFormEmergencyName.trim() || t(lang, 'የቤተሰብ ተጠሪ', 'Next of Kin'),
      emergencyContactPhone: idFormEmergencyPhone.trim() || member?.phone || '+251-911-000000',
      missionCode: isPk ? idFormMissionCode.trim() || 'UNISFA' : undefined,
      missionNameAm: isPk ? idFormMissionNameAm.trim() || undefined : undefined,
      missionNameEn: isPk ? idFormMissionNameEn.trim() || undefined : undefined,
      contingentLabel: isPk ? idFormContingent.trim() || undefined : undefined,
      employeeGrade: isCiv ? idFormEmployeeGrade.trim() || undefined : undefined,
      badgeNumber:
        idFormBadgeNumber.trim() || makeDefaultBadgeNumber(idFormNumber.trim(), idFormCategory),
      badgeAccessZone:
        idFormAccessZone.trim() || makeDefaultAccessZone(idFormCategory, idFormMissionCode),
    };

    if (editingIdCard) {
      updateIdCard(editingIdCard.id, payload);
      setSelectedIdCardId(editingIdCard.id);
      setSelectedBadgeCardId(editingIdCard.id);
    } else {
      const createdId = issueIdCard({
        ...payload,
        issuingAuthorityAm: isPk
          ? 'የኢፌዴሪ መከላከያ የሰላም ማስከበር ማዕከል'
          : 'የመከላከያ የሰው ሃብት ዋና መምሪያ',
        issuingAuthorityEn: isPk
          ? 'ENDF Peacekeeping Support Center'
          : 'Defense HR General Directorate',
        status: 'Active',
      });
      setIdQuery('');
      setIdStatusFilter('ALL');
      setIdCategoryFilter('ALL');
      setBadgeQuery('');
      setBadgeCategoryFilter('ALL');
      setSelectedIdCardId(createdId);
      setSelectedBadgeCardId(createdId);
    }
    setEditingIdCard(null);
    setShowIdForm(false);
  };

  const openNewDlForm = () => {
    setEditingDl(null);
    const m = state.personnel[0];
    const seq = String(drivingLicenses.length + 501).padStart(5, '0');
    const existingCard = m ? idCards.find((c) => c.personnelId === m.id) : undefined;
    setDlFormMemberId(m?.id ?? '');
    setDlFormNumber(`ENDF-DL-2019-${seq}`);
    setDlFormTier('AUTO_RED');
    setDlFormGender(m?.gender ?? 'M');
    setDlFormBloodGroup(existingCard?.bloodGroup ?? 'O+');
    setDlFormClasses(['A1']);
    setDlFormTransmission('Manual & Auto');
    setDlFormLenses(false);
    setDlFormMedicalAm('ብቁ (A1 · መደበኛ)');
    setDlFormMedicalEn('Fit (A1 Normal)');
    setDlFormIssueDate(todayIso);
    setDlFormExpiryDate(addYearsIso(todayIso, 3));
    setDlFormEmergencyName(existingCard?.emergencyContactName ?? '');
    setDlFormEmergencyRegion(m?.regionAm ?? 'አዲስ አበባ');
    setDlFormEmergencyZone(m?.zoneAm ?? '');
    setDlFormEmergencyWoreda(m?.woredaAm ?? '');
    setDlFormEmergencyKebele(m?.kebeleAm ?? '');
    setDlFormEmergencyPhone(existingCard?.emergencyContactPhone ?? m?.phone ?? '+251-911-');
    setDlFormSignatoryAm('ብ/ጄነራል ተስፋዬ ገብሬ (የትራንስፖርት መምሪያ)');
    setDlFormSignatoryEn('Brig. Gen. Tesfaye Gebre');
    setDlFormFtaBookletRef('');
    setDlFormPhotoUrl(m?.photoUrl ?? '');
    setShowDlForm(true);
  };

  const openEditDlForm = (lic: MilitaryDrivingLicense) => {
    setEditingDl(lic);
    setDlFormMemberId(lic.personnelId);
    setDlFormNumber(lic.licenseNumber);
    setDlFormTier(lic.licenseTier ?? 'AUTO_RED');
    setDlFormGender(lic.gender ?? 'M');
    setDlFormBloodGroup(lic.bloodGroup);
    setDlFormClasses(lic.vehicleClasses);
    setDlFormTransmission(lic.transmissionType);
    setDlFormLenses(lic.requiresCorrectiveLenses);
    setDlFormMedicalAm(lic.medicalFitnessNoteAm);
    setDlFormMedicalEn(lic.medicalFitnessNoteEn);
    setDlFormIssueDate(lic.issueDate);
    setDlFormExpiryDate(lic.expiryDate);
    setDlFormEmergencyName(lic.emergencyContactName ?? '');
    setDlFormEmergencyRegion(lic.emergencyRegionAm ?? '');
    setDlFormEmergencyZone(lic.emergencyZoneAm ?? '');
    setDlFormEmergencyWoreda(lic.emergencyWoredaAm ?? '');
    setDlFormEmergencyKebele(lic.emergencyKebeleAm ?? '');
    setDlFormEmergencyPhone(lic.emergencyContactPhone ?? lic.driverPhone ?? '');
    setDlFormSignatoryAm(lic.authoritySignatoryAm ?? 'ብ/ጄነራል ተስፋዬ ገብሬ (የትራንስፖርት መምሪያ)');
    setDlFormSignatoryEn(lic.authoritySignatoryEn ?? 'Brig. Gen. Tesfaye Gebre');
    setDlFormFtaBookletRef(lic.ftaBookletRef ?? '');
    setDlFormPhotoUrl(lic.photoUrl);
    setShowDlForm(true);
  };

  const handleSelectDlTier = (tierCode: DefenseLicenseTierCode) => {
    setDlFormTier(tierCode);
    setDlFormClasses(DEFENSE_LICENSE_TIERS[tierCode].defaultClasses);
  };

  const toggleDlFormClass = (code: DrivingLicenseClassCode) => {
    setDlFormClasses((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  };

  const handleSaveDl = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.personnel.find((p) => p.id === dlFormMemberId);
    if (!member) {
      showToast(t(lang, 'እባክዎ አባል ይምረጡ', 'Please select a service member'));
      return;
    }
    const tierSpec = DEFENSE_LICENSE_TIERS[dlFormTier];
    const classes: DrivingLicenseClassCode[] =
      dlFormClasses.length > 0 ? dlFormClasses : tierSpec.defaultClasses;
    const barcodeValue = buildDrivingLicenseBarcodeValue(
      member.militaryId,
      dlFormNumber.trim(),
      classes,
      dlFormExpiryDate
    );

    const payloadFields = {
      licenseNumber: dlFormNumber.trim(),
      barcodeValue,
      personnelId: member.id,
      militaryId: member.militaryId,
      fullNameAm: member.fullNameAm,
      fullNameEn: member.fullNameEn,
      rankAm: member.rankAm,
      rankEn: member.rankEn,
      photoUrl: dlFormPhotoUrl || member.photoUrl,
      gender: dlFormGender,
      birthDate: member.birthDate,
      bloodGroup: dlFormBloodGroup,
      unitNameAm: member.unitNameAm,
      unitNameEn: member.unitNameEn,
      licenseTier: dlFormTier,
      licenseGradeLabelAm: tierSpec.gradeAm,
      licenseGradeLabelEn: tierSpec.gradeEn,
      vehicleClasses: classes,
      transmissionType: dlFormTransmission,
      requiresCorrectiveLenses: dlFormLenses,
      medicalFitnessNoteAm: dlFormMedicalAm.trim() || 'ብቁ (A1)',
      medicalFitnessNoteEn: dlFormMedicalEn.trim() || 'Fit (A1)',
      issueDate: dlFormIssueDate,
      expiryDate: dlFormExpiryDate,
      emergencyContactName: dlFormEmergencyName.trim() || t(lang, 'የቤተሰብ ተጠሪ', 'Next of Kin'),
      emergencyRegionAm: dlFormEmergencyRegion.trim() || member.regionAm,
      emergencyZoneAm: dlFormEmergencyZone.trim() || member.zoneAm || '',
      emergencyWoredaAm: dlFormEmergencyWoreda.trim() || member.woredaAm || '',
      emergencyKebeleAm: dlFormEmergencyKebele.trim() || member.kebeleAm || '',
      emergencyContactPhone: dlFormEmergencyPhone.trim() || member.phone,
      driverPhone: member.phone,
      authoritySignatoryAm: dlFormSignatoryAm.trim() || 'ብ/ጄነራል ተስፋዬ ገብሬ',
      authoritySignatoryEn: dlFormSignatoryEn.trim() || 'Brig. Gen. Tesfaye Gebre',
      ftaBookletRef:
        dlFormTier === 'MACHINERY_BROWN' ? dlFormFtaBookletRef.trim() || 'FTA-MACH-2019' : undefined,
    };

    if (editingDl) {
      updateDrivingLicense(editingDl.id, payloadFields);
      setSelectedDlId(editingDl.id);
    } else {
      const createdId = issueDrivingLicense({
        ...payloadFields,
        demeritPoints: 0,
        violations: [],
        issuingAuthorityAm: 'ወታደራዊ ትራንስፖርት እና ሎጂስቲክስ ዋና መምሪያ',
        issuingAuthorityEn: 'Defense Transport & Logistics Directorate',
        status: 'Active',
      });
      setSelectedDlId(createdId);
    }
    setEditingDl(null);
    setShowDlForm(false);
  };

  const handleAddViolation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDl) return;
    const pts = Math.max(1, Math.min(12, Number(violationPoints) || 1));
    const nextPoints = Math.min(12, selectedDl.demeritPoints + pts);
    const nextStatus: CredentialCardStatus = nextPoints >= 12 ? 'Suspended' : selectedDl.status;
    updateDrivingLicense(selectedDl.id, {
      demeritPoints: nextPoints,
      status: nextStatus,
      statusReasonAm: nextPoints >= 12 ? 'የጥፋት ነጥብ 12/12 ስለሞላ ታግዷል' : selectedDl.statusReasonAm,
      statusReasonEn: nextPoints >= 12 ? 'Auto-suspended at 12/12 demerit points' : selectedDl.statusReasonEn,
      violations: [
        {
          id: `dlv-${Date.now()}`,
          date: todayIso,
          descriptionAm: violationDescAm.trim() || 'የወታደራዊ ትራፊክ ደንብ ጥሰት',
          descriptionEn: violationDescEn.trim() || violationDescAm.trim() || 'Traffic regulation infraction',
          points: pts,
          recordedBy: t(lang, 'ወታደራዊ ትራፊክ ቁጥጥር', 'Military Traffic Control'),
        },
        ...selectedDl.violations,
      ],
    });
    setViolationDescAm('');
    setViolationDescEn('');
    setViolationPoints('2');
    setShowViolationForm(false);
  };

  const handleExportSingleCardPdf = async (
    ref: React.RefObject<HTMLDivElement | null>,
    filePrefix: string
  ) => {
    if (!ref.current || isExportingCardPdf) return;
    setIsExportingCardPdf(true);
    try {
      await exportHtmlElementToPdf({
        element: ref.current,
        filePrefix,
        orientation: cardSideView === 'both' ? 'landscape' : 'portrait',
      });
      showToast(t(lang, 'የካርድ PDF ፋይል በስኬት ወርዷል', 'Card PDF exported successfully'));
    } catch {
      showToast(t(lang, 'PDF ማዘጋጀት አልተቻለም', 'Could not export card PDF'));
    } finally {
      setIsExportingCardPdf(false);
    }
  };

  // Registry export reports
  const idRegistryReport = {
    filePrefix: 'ENDF-Military-ID-And-Badge-Registry',
    titleAm: 'የመከላከያ መታወቂያ፣ ሲቪል ቋሚ፣ የሰላም ማስከበር እና የደረት ባጅ መዝገብ',
    titleEn: 'Defense ID, Civilian Staff, Peacekeeping & Security Badge Registry Report',
    headers: [
      t(lang, 'የካርድ ቁጥር', 'Card No.'),
      t(lang, 'የባጅ ቁጥር', 'Badge No.'),
      t(lang, 'ምድብ', 'Category'),
      t(lang, 'ተልዕኮ / ቀጣና', 'Mission / Access Zone'),
      t(lang, 'ባር ኮድ', 'Barcode'),
      t(lang, 'መለያ ቁጥር', 'ID No.'),
      t(lang, 'ማዕረግ / ሚና እና ሙሉ ስም', 'Rank / Role & Name'),
      t(lang, 'ዕዝ / ክፍል', 'Unit'),
      t(lang, 'የደም አይነት', 'Blood'),
      t(lang, 'የሚያበቃበት ቀን', 'Expires'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: filteredIdCards.map((c) => [
      c.cardNumber,
      c.badgeNumber || '-',
      lang === 'am' ? ID_CATEGORY_LABELS[c.cardCategory].am : ID_CATEGORY_LABELS[c.cardCategory].en,
      [c.missionCode, c.contingentLabel, c.badgeAccessZone].filter(Boolean).join(' · ') || '-',
      c.barcodeValue,
      c.militaryId,
      `${lang === 'am' ? c.rankAm : c.rankEn} ${lang === 'am' ? c.fullNameAm : c.fullNameEn}`,
      lang === 'am' ? c.unitNameAm : c.unitNameEn,
      c.bloodGroup,
      formatDualDate(c.expiryDate, lang),
      credentialStatusLabel(c.status, lang),
    ]),
  };

  const dlRegistryReport = {
    filePrefix: 'ENDF-Driving-License-Registry',
    titleAm: 'የወታደራዊ መኪና መንጃ ፍቃድ ዋና መዝገብ (መመሪያ 5.8.5–5.8.7)',
    titleEn: 'Defense Military Driving License Registry Report',
    headers: [
      t(lang, 'የፍቃድ ቁጥር', 'License No.'),
      t(lang, 'ባር ኮድ', 'Barcode'),
      t(lang, 'ወታደራዊ ቁጥር', 'Mil. ID'),
      t(lang, 'ማዕረግ እና ሙሉ ስም', 'Rank & Name'),
      t(lang, 'መደብ / ደረጃ (5.8.6)', 'Color Tier & Grade'),
      t(lang, 'የተፈቀዱ ደረጃዎች', 'Classes'),
      t(lang, 'የጥፋት ነጥብ', 'Points'),
      t(lang, 'የተሰጠበት ቀን', 'Issued'),
      t(lang, 'የሚያበቃበት ቀን', 'Expires'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: filteredLicenses.map((l) => {
      const tier = DEFENSE_LICENSE_TIERS[l.licenseTier ?? 'AUTO_RED'];
      return [
        l.licenseNumber,
        l.barcodeValue,
        l.militaryId,
        `${lang === 'am' ? l.rankAm : l.rankEn} ${lang === 'am' ? l.fullNameAm : l.fullNameEn}`,
        `${lang === 'am' ? tier.colorNameAm : tier.colorNameEn} — ${l.licenseGradeLabelAm || tier.gradeAm}`,
        l.vehicleClasses.join(', '),
        `${l.demeritPoints}/12`,
        formatDualDate(l.issueDate, lang),
        formatDualDate(l.expiryDate, lang),
        credentialStatusLabel(l.status, lang),
      ];
    }),
  };

  // Barcode Gate Verification Evaluation
  const scanEvaluation = useMemo(() => {
    const check = verifyCredentialBarcodeChecksum(scanInput);
    const matchedId = idCards.find((c) => c.barcodeValue === check.normalized);
    const matchedDl = drivingLicenses.find((l) => l.barcodeValue === check.normalized);
    const matchedCard = matchedId ?? matchedDl ?? null;
    const isExpired = matchedCard ? matchedCard.expiryDate < todayIso : false;
    const isBlocked =
      matchedCard &&
      (matchedCard.status === 'Suspended' ||
        matchedCard.status === 'Revoked' ||
        matchedCard.status === 'Lost' ||
        isExpired);
    const verifiedPass = Boolean(check.validChecksum && matchedCard && !isBlocked);
    const linkedMember = matchedCard
      ? state.personnel.find((p) => p.id === matchedCard.personnelId) ?? null
      : null;

    return {
      check,
      matchedId,
      matchedDl,
      matchedCard,
      linkedMember,
      isExpired,
      isBlocked,
      verifiedPass,
      code128Stats: encodeCode128B(scanInput),
    };
  }, [scanInput, idCards, drivingLicenses, state.personnel, todayIso]);

  const isFormPk =
    idFormCategory === 'Peacekeeping Military' || idFormCategory === 'Peacekeeping Civilian';
  const isFormCiv =
    idFormCategory === 'Defense Civilian' || idFormCategory === 'Peacekeeping Civilian';

  const activeFormTheme = ID_CATEGORY_THEMES[idFormCategory] ?? ID_CATEGORY_THEMES['Active Duty'];

  const idBadgeFormElement = showIdForm ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'መታወቂያ እና የደረት ባጅ ማውጫ ቅጽ', 'ID Card & Security Badge Form')}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setShowIdForm(false);
          setEditingIdCard(null);
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-start sm:items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <form
        onSubmit={handleSaveIdCard}
        className="w-full max-w-4xl bg-white border border-slate-300 shadow-2xl overflow-hidden my-auto"
      >
        <div
          className="px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: activeFormTheme.headerHex }}
        >
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-white">
              {editingIdCard
                ? t(lang, 'የመታወቂያ እና የደረት ባጅ መረጃ ማስተካከያ', 'Edit Defense ID Card & Security Badge')
                : `${t(lang, 'አዲስ ማውጫ', 'Issue New')} · ${
                    lang === 'am'
                      ? ID_CATEGORY_LABELS[idFormCategory].am
                      : ID_CATEGORY_LABELS[idFormCategory].en
                  }`}
            </h2>
            <p className="text-[11px] text-white/85 mt-0.5">
              {t(
                lang,
                'መታወቂያ ካርዱ እና የደረት ባጁ ከQR እና Code 128B ባር ኮድ ጋር በአንድ ጊዜ ይፈጠራሉ።',
                'Issues both the CR-80 ID card and wearable vertical lanyard badge with scannable ISO Code 128B & QR barcodes.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowIdForm(false);
              setEditingIdCard(null);
            }}
            aria-label={t(lang, 'ዝጋ', 'Close')}
            className="p-1.5 bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fast Category Switcher Inside Modal */}
        {!editingIdCard && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                'Active Duty',
                'Air Force',
                'Navy',
                'Commando & Airborne',
                'Defense Civilian',
                'Peacekeeping Military',
                'Peacekeeping Civilian',
              ] as MilitaryIdCardCategory[]
            ).map((cat) => {
              const isActive = idFormCategory === cat;
              const cTheme = ID_CATEGORY_THEMES[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => openNewIdForm(cat)}
                  className={`px-2.5 py-1 border font-medium cursor-pointer transition-colors ${
                    isActive
                      ? 'text-white border-transparent'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                  style={isActive ? { backgroundColor: cTheme.headerHex } : undefined}
                >
                  {lang === 'am' ? ID_CATEGORY_LABELS[cat].am : ID_CATEGORY_LABELS[cat].en}
                </button>
              );
            })}
          </div>
        )}

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">

      {/* Category & Holder Source Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የካርድ / ባጅ ምድብ', 'Credential Category')} *
          </span>
          <select
            value={idFormCategory}
            onChange={(e) => {
              const nextCat = e.target.value as MilitaryIdCardCategory;
              setIdFormCategory(nextCat);
              if (!editingIdCard) {
                const nextNo = makeDefaultSerial(nextCat, idCards.length);
                setIdFormNumber(nextNo);
                setIdFormBadgeNumber(makeDefaultBadgeNumber(nextNo, nextCat));
                const nextMission =
                  nextCat === 'Peacekeeping Military'
                    ? 'UNISFA'
                    : nextCat === 'Peacekeeping Civilian'
                    ? 'ATMIS'
                    : '';
                setIdFormMissionCode(nextMission);
                setIdFormAccessZone(makeDefaultAccessZone(nextCat, nextMission));
                if (nextCat === 'Defense Civilian' || nextCat === 'Peacekeeping Civilian') {
                  setUseCustomHolder(true);
                  if (!customRankAm) {
                    setCustomRankAm(
                      nextCat === 'Defense Civilian' ? 'ሲቪል ቋሚ ሰራተኛ' : 'የሰላም ማስከበር ሲቪል ባለሙያ'
                    );
                    setCustomRankEn(
                      nextCat === 'Defense Civilian' ? 'Permanent Civilian' : 'PK Civilian Specialist'
                    );
                  }
                }
              }
            }}
            className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900 font-medium"
          >
            {ID_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {lang === 'am' ? ID_CATEGORY_LABELS[cat].am : ID_CATEGORY_LABELS[cat].en}
              </option>
            ))}
          </select>
        </label>

        <div className="md:col-span-2 flex flex-wrap items-end gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 w-fit">
            <button
              type="button"
              onClick={() => setUseCustomHolder(false)}
              className={`px-3 py-1.5 text-xs font-medium ${
                !useCustomHolder ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t(lang, 'ከሰራዊት መዝገብ ምረጥ', 'Select from Roster')}
            </button>
            <button
              type="button"
              onClick={() => setUseCustomHolder(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${
                useCustomHolder ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{t(lang, 'ሲቪል / ውጪ ሰራተኛ በእጅ አስገባ', 'Manual Civilian / External Entry')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Holder Fields */}
      {!useCustomHolder ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1 block md:col-span-2">
            <span className="font-medium text-slate-700">
              {t(lang, 'የሰራዊት አባል ምረጥ', 'Select Service Member')} *
            </span>
            <select
              value={idFormMemberId}
              onChange={(e) => {
                const mId = e.target.value;
                setIdFormMemberId(mId);
                const m = state.personnel.find((p) => p.id === mId);
                if (m) {
                  setIdFormPhotoUrl(m.photoUrl);
                  setIdFormEmergencyPhone(m.phone || '+251-911-');
                }
              }}
              className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
              required
            >
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.militaryId} · {lang === 'am' ? p.rankAm : p.rankEn} —{' '}
                  {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">
              {t(lang, 'የደም አይነት (Blood Group)', 'Blood Group')}
            </span>
            <select
              value={idFormBloodGroup}
              onChange={(e) => setIdFormBloodGroup(e.target.value as BloodGroup)}
              className="w-full border border-slate-300 px-3 py-2 bg-white font-mono text-slate-900"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs border border-slate-200 bg-slate-50/60 p-4">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">
              {isFormCiv ? t(lang, 'የሰራተኛ መለያ ቁጥር', 'Employee ID') : t(lang, 'ወታደራዊ ቁጥር', 'Service ID')} *
            </span>
            <input
              value={customMilitaryId}
              onChange={(e) => setCustomMilitaryId(e.target.value)}
              placeholder="CIV-20420"
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
              required
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'ሙሉ ስም (አማርኛ)', 'Full Name (Amharic)')} *</span>
            <input
              value={customFullNameAm}
              onChange={(e) => setCustomFullNameAm(e.target.value)}
              placeholder="አቶ/ወ/ሮ ..."
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
              required
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'ሙሉ ስም (English)', 'Full Name (English)')}</span>
            <input
              value={customFullNameEn}
              onChange={(e) => setCustomFullNameEn(e.target.value)}
              placeholder="Full Name in English"
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'የደም አይነት', 'Blood Group')}</span>
            <select
              value={idFormBloodGroup}
              onChange={(e) => setIdFormBloodGroup(e.target.value as BloodGroup)}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'ማዕረግ / ሚና (አማርኛ)', 'Rank / Role (Am)')}</span>
            <input
              value={customRankAm}
              onChange={(e) => setCustomRankAm(e.target.value)}
              placeholder={isFormCiv ? 'ሲቪል ቋሚ ሰራተኛ' : 'ሻለቃ / ካፒቴን'}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'ማዕረግ / ሚና (English)', 'Rank / Role (En)')}</span>
            <input
              value={customRankEn}
              onChange={(e) => setCustomRankEn(e.target.value)}
              placeholder={isFormCiv ? 'Permanent Civilian' : 'Major / Captain'}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'የስራ ክፍል (አማርኛ)', 'Department / Unit (Am)')}</span>
            <input
              value={customUnitAm}
              onChange={(e) => setCustomUnitAm(e.target.value)}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'የስራ ክፍል (English)', 'Department / Unit (En)')}</span>
            <input
              value={customUnitEn}
              onChange={(e) => setCustomUnitEn(e.target.value)}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'የስራ መደብ (አማርኛ)', 'Job Position (Am)')}</span>
            <input
              value={customPositionAm}
              onChange={(e) => setCustomPositionAm(e.target.value)}
              placeholder="ለምሳሌ፡ የአይቲ ባለሙያ"
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'የስራ መደብ (English)', 'Job Position (En)')}</span>
            <input
              value={customPositionEn}
              onChange={(e) => setCustomPositionEn(e.target.value)}
              placeholder="e.g. Senior IT Specialist"
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
            />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">{t(lang, 'ብሔራዊ መታወቂያ (FAN)', 'National ID (FAN)')}</span>
            <input
              value={customNationalId}
              onChange={(e) => setCustomNationalId(e.target.value)}
              className="w-full border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">{t(lang, 'ጾታ', 'Sex')}</span>
              <select
                value={customGender}
                onChange={(e) => setCustomGender(e.target.value as 'M' | 'F')}
                className="w-full border border-slate-300 bg-white px-2 py-1.5 text-slate-900"
              >
                <option value="M">{t(lang, 'ወንድ', 'M')}</option>
                <option value="F">{t(lang, 'ሴት', 'F')}</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">{t(lang, 'ደረጃ', 'Clearance')}</span>
              <select
                value={customClearance}
                onChange={(e) => setCustomClearance(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2 py-1.5 text-slate-900"
              >
                <option value="Unclassified">Unclassified</option>
                <option value="Confidential">Confidential</option>
                <option value="Secret">Secret</option>
                <option value="Top Secret">Top Secret</option>
              </select>
            </label>
          </div>
          <label className="space-y-1 block md:col-span-2">
            <span className="font-medium text-slate-700">{t(lang, 'የትውልድ ቀን', 'Date of Birth')}</span>
            <EthiopianDateInput
              valueIso={customBirthDate}
              onChangeIso={setCustomBirthDate}
              lang={lang}
            />
          </label>
        </div>
      )}

      {/* Card, Badge & Conditional Mission/Civilian Grade Metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የካርድ መለያ ቁጥር', 'Card Serial Number')} *
          </span>
          <input
            value={idFormNumber}
            onChange={(e) => setIdFormNumber(e.target.value)}
            className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
            required
          />
        </label>

        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የደረት ባጅ ቁጥር (Badge No.)', 'Security Badge Number')}
          </span>
          <input
            value={idFormBadgeNumber}
            onChange={(e) => setIdFormBadgeNumber(e.target.value)}
            placeholder="BDG-CIV-2019-201"
            className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
          />
        </label>

        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የመግቢያ ቀጣና (Access Zone)', 'Badge Access Zone')}
          </span>
          <input
            value={idFormAccessZone}
            onChange={(e) => setIdFormAccessZone(e.target.value)}
            placeholder="ZONE A · HQ & STAFF WING"
            className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
          />
        </label>

        {isFormCiv && (
          <label className="space-y-1 block">
            <span className="font-medium text-slate-700">
              {t(lang, 'የሲቪል የስራ ደረጃ (Civilian Grade)', 'Civilian Employee Grade')}
            </span>
            <input
              value={idFormEmployeeGrade}
              onChange={(e) => setIdFormEmployeeGrade(e.target.value)}
              placeholder="Grade XII / XIV"
              className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
            />
          </label>
        )}

        {isFormPk && (
          <>
            <label className="space-y-1 block">
              <span className="font-medium text-sky-900">
                {t(lang, 'የተልዕኮ ኮድ (Mission Code)', 'Mission Code')}
              </span>
              <input
                value={idFormMissionCode}
                onChange={(e) => setIdFormMissionCode(e.target.value)}
                placeholder="UNISFA / ATMIS / UNMISS"
                className="w-full border border-sky-300 bg-sky-50/40 px-3 py-2 font-mono text-slate-900"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-sky-900">
                {t(lang, 'ኮንቲንጀንት / ቡድን (Contingent)', 'Contingent / Unit')}
              </span>
              <input
                value={idFormContingent}
                onChange={(e) => setIdFormContingent(e.target.value)}
                placeholder="ETH-BATT-17 / ETH-CIV-09"
                className="w-full border border-sky-300 bg-sky-50/40 px-3 py-2 font-mono text-slate-900"
              />
            </label>
            <label className="space-y-1 block md:col-span-2">
              <span className="font-medium text-sky-900">
                {t(lang, 'የተልዕኮ ስም (አማርኛ)', 'Mission Name (Amharic)')}
              </span>
              <input
                value={idFormMissionNameAm}
                onChange={(e) => setIdFormMissionNameAm(e.target.value)}
                placeholder="የተ.መ.ድ የሰላም ማስከበር ተልዕኮ"
                className="w-full border border-sky-300 bg-sky-50/40 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-sky-900">
                {t(lang, 'የተልዕኮ ስም (English)', 'Mission Name (English)')}
              </span>
              <input
                value={idFormMissionNameEn}
                onChange={(e) => setIdFormMissionNameEn(e.target.value)}
                placeholder="UN Interim Security Force for Abyei"
                className="w-full border border-sky-300 bg-sky-50/40 px-3 py-2 text-slate-900"
              />
            </label>
          </>
        )}

        <div className="space-y-1">
          <span className="font-medium text-slate-700 block">
            {t(lang, 'የአባሉ / ሰራተኛው ፎቶ', 'ID & Badge Portrait Photo')}
          </span>
          <div className="flex items-center gap-2">
            <PortraitAvatar src={idFormPhotoUrl} alt="Portrait Preview" size="sm" />
            <input
              ref={idPhotoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handlePhotoUpload(e, setIdFormPhotoUrl)}
            />
            <button
              type="button"
              onClick={() => idPhotoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{t(lang, 'ፎቶ ቀይር / ጫን', 'Upload Photo')}</span>
            </button>
          </div>
        </div>

        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የአደጋ ጊዜ ተጠሪ ስም', 'Emergency Contact Name')}
          </span>
          <input
            value={idFormEmergencyName}
            onChange={(e) => setIdFormEmergencyName(e.target.value)}
            placeholder={t(lang, 'ለምሳሌ፡ ወ/ሮ ትግስት አበበ', 'e.g. Tigist Abebe')}
            className="w-full border border-slate-300 px-3 py-2 text-slate-900"
          />
        </label>

        <label className="space-y-1 block">
          <span className="font-medium text-slate-700">
            {t(lang, 'የአደጋ ጊዜ ስልክ', 'Emergency Phone')}
          </span>
          <input
            value={idFormEmergencyPhone}
            onChange={(e) => setIdFormEmergencyPhone(e.target.value)}
            className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
          />
        </label>

        <div className="space-y-1 md:col-span-3">
          <span className="font-medium text-slate-700 block">
            {t(lang, 'የሚያወጣው ባር ኮድ (Code 128B)', 'Generated Barcode Payload')}
          </span>
          <div className="border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 truncate">
            {buildMilitaryIdBarcodeValue(
              useCustomHolder
                ? customMilitaryId || 'STAFF0001'
                : state.personnel.find((p) => p.id === idFormMemberId)?.militaryId ?? 'ENDF0000',
              idFormNumber,
              idFormExpiryDate,
              getBarcodePrefixForCategory(idFormCategory)
            )}
          </div>
        </div>

        <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="font-medium text-slate-700 block">
              {t(lang, 'የተሰጠበት ቀን', 'Issue Date')}
            </span>
            <EthiopianDateInput
              valueIso={idFormIssueDate}
              onChangeIso={setIdFormIssueDate}
              lang={lang}
            />
          </div>
          <div className="space-y-1">
            <span className="font-medium text-slate-700 block">
              {t(lang, 'የሚያገለግልበት ቀን (Expiry)', 'Expiry Date')}
            </span>
            <EthiopianDateInput
              valueIso={idFormExpiryDate}
              onChangeIso={setIdFormExpiryDate}
              lang={lang}
            />
          </div>
        </div>
      </div>

        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setShowIdForm(false);
              setEditingIdCard(null);
            }}
            className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {t(lang, 'ሰርዝ', 'Cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white hover:opacity-95 cursor-pointer"
            style={{ backgroundColor: activeFormTheme.headerHex }}
          >
            {editingIdCard
              ? t(lang, 'ለውጦችን አስቀምጥ', 'Save Card & Badge Updates')
              : t(lang, 'መታወቂያ፣ ባጅ እና ባር ኮድ ፍጠር', 'Issue ID, Badge & Barcode')}
          </button>
        </div>
      </form>
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="24"
        titleAm="የመከላከያ መታወቂያ፣ የደረት ባጅ እና መንጃ ፍቃድ ሲስተም"
        titleEn="Defense ID, Civilian & Peacekeeping Badges & Driving License System"
        subtitleAm="የወታደራዊ አባላት፣ የመከላከያ ሲቪል ቋሚ ሰራተኞች እና የሰላም ማስከበር (ሚሊተሪ / ሲቪል) መታወቂያ ካርዶች፣ የደረት ባጆች፣ መንጃ ፍቃድ እና ISO Code 128B / QR ባር ኮድ ማረጋገጫ።"
        subtitleEn="CR-80 ID cards & wearable lanyard badges for Military, Defense Permanent Civilian, and Peacekeeping (Military & Civilian) personnel, plus Driving Licenses and barcode verification."
        lang={lang}
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'መታወቂያና የደረት ባጆች', 'ID Cards & Badges')}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
              {activeIdCount}
            </span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              / {idCards.length} {t(lang, 'ንቁ', 'active')}
            </span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'ወታደራዊ መንጃ ፍቃዶች', 'Military Driving Licenses')}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
              {activeDlCount}
            </span>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              / {drivingLicenses.length} {t(lang, 'ንቁ', 'active')}
            </span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'እድሳት የቀረባቸው', 'Renewal Alerts')}
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono text-amber-700 tabular-nums">
            {expiringCount}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'የታገዱ / የጠፉ ካርዶች', 'Suspended / Lost')}
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono text-red-700 tabular-nums">
            {blockedCount}
          </div>
        </div>
      </div>

      {/* Primary System Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('id_cards')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'id_cards'
                ? 'bg-[#1B4332] text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>{t(lang, 'የመከላከያ መታወቂያ ሲስተም', 'Defense ID Cards')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('badges')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'badges'
                ? 'bg-[#0369A1] text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            <span>{t(lang, 'የደረት ባጅ (ሲቪልና ሰላም ማስከበር)', 'Security Badges')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('driving_licenses')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'driving_licenses'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Car className="h-3.5 w-3.5" />
            <span>{t(lang, 'የመኪና መንጃ ፍቃድ ሲስተም', 'Military Driving Licenses')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'scanner'
                ? 'bg-[#1B4332] text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ScanBarcode className="h-3.5 w-3.5" />
            <span>{t(lang, 'የባር ኮድ ማረጋገጫ ጣቢያ', 'Barcode Verification Gate')}</span>
          </button>
        </div>

        {activeTab !== 'scanner' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200">
            {(['both', 'front', 'back'] as CardSideView[]).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setCardSideView(side)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  cardSideView === side
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {side === 'both'
                  ? t(lang, 'ፊት እና ጀርባ', 'Front & Back')
                  : side === 'front'
                  ? t(lang, 'ፊት ለፊት', 'Front Only')
                  : t(lang, 'ጀርባ (ባር ኮድ)', 'Back (Barcode)')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: DEFENSE MILITARY, CIVILIAN & PEACEKEEPING ID CARD SYSTEM       */}
      {/* ===================================================================== */}
      {activeTab === 'id_cards' && (
        <div className="space-y-5">
          {/* Quick Category Presets Bar */}
          <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-700 mr-1">
              {t(lang, 'ፈጣን ማውጫ፡', 'Quick Issue:')}
            </span>
            <button
              type="button"
              onClick={() => openNewIdForm('Active Duty')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#1B6B3A] hover:bg-[#14532D] cursor-pointer active:scale-[0.99] transition"
            >
              <Plus className="h-3 w-3" />
              <span>{t(lang, 'የምድር ሃይል', 'Ground Force')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Air Force')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#0284C7] hover:bg-[#0369A1] cursor-pointer active:scale-[0.99] transition"
            >
              <Plus className="h-3 w-3" />
              <span>{t(lang, 'የአየር ሃይል', 'Air Force')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Navy')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#1D4ED8] hover:bg-[#1E3A8A] cursor-pointer active:scale-[0.99] transition"
            >
              <Plus className="h-3 w-3" />
              <span>{t(lang, 'የባህር ሃይል', 'Navy')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Commando & Airborne')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#B91C1C] hover:bg-[#7F1D1D] cursor-pointer active:scale-[0.99] transition"
            >
              <Plus className="h-3 w-3" />
              <span>{t(lang, 'ኮማንዶና አየር ወለድ', 'Commando & Airborne')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Defense Civilian')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#4B5563] hover:bg-[#374151] cursor-pointer active:scale-[0.99] transition"
            >
              <Plus className="h-3 w-3" />
              <span>{t(lang, 'ሲቪል ቋሚ ሰራተኛ', 'Defense Civilian')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Peacekeeping Military')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#0369A1] hover:bg-[#075985] cursor-pointer active:scale-[0.99] transition"
            >
              <Globe2 className="h-3 w-3" />
              <span>{t(lang, 'ሰላም ማስከበር (ሚሊተሪ)', 'Peacekeeping Military')}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewIdForm('Peacekeeping Civilian')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#0E7490] hover:bg-[#155E75] cursor-pointer active:scale-[0.99] transition"
            >
              <Globe2 className="h-3 w-3" />
              <span>{t(lang, 'ሰላም ማስከበር (ሲቪል)', 'Peacekeeping Civilian')}</span>
            </button>
          </div>

          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[230px] max-w-md">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={idQuery}
                  onChange={(e) => setIdQuery(e.target.value)}
                  placeholder={t(
                    lang,
                    'በካርድ/ባጅ ቁጥር፣ ባር ኮድ፣ ተልዕኮ ወይም ስም ፈልግ...',
                    'Search by Card/Badge No., Barcode, Mission, or Name...'
                  )}
                  className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <select
                value={idCategoryFilter}
                onChange={(e) => setIdCategoryFilter(e.target.value)}
                aria-label={t(lang, 'የካርድ ምድብ', 'Card Category')}
                className="border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም ምድቦች', 'All Categories')}</option>
                {ID_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {lang === 'am' ? ID_CATEGORY_LABELS[cat].am : ID_CATEGORY_LABELS[cat].en}
                  </option>
                ))}
              </select>

              <select
                value={idStatusFilter}
                onChange={(e) => setIdStatusFilter(e.target.value)}
                aria-label={t(lang, 'የካርድ ሁኔታ', 'Card Status')}
                className="border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም ሁኔታዎች', 'All Statuses')}</option>
                <option value="Active">{t(lang, 'ንቁ (Active)', 'Active')}</option>
                <option value="Expiring Soon">{t(lang, 'እድሳት የቀረበ', 'Expiring Soon')}</option>
                <option value="Suspended">{t(lang, 'የታገደ', 'Suspended')}</option>
                <option value="Lost">{t(lang, 'የጠፋ', 'Lost')}</option>
                <option value="Revoked">{t(lang, 'የተሰረዘ', 'Revoked')}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReportExportToolbar report={idRegistryReport} lang={lang} onExported={showToast} />
            </div>
          </div>

          {idBadgeFormElement}

          {/* Master-Detail ID Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Roster List (5 cols) */}
            <div className="lg:col-span-5 border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3">{t(lang, 'ካርድ / ምድብ', 'Card / Category')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ባለመብት', 'Holder')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ሁኔታ', 'Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredIdCards.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-slate-500">
                        {t(
                          lang,
                          'ምንም የመከላከያ መታወቂያ አልተገኘም።',
                          'No matching Defense ID cards found.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredIdCards.map((c) => {
                      const isSel = selectedIdCard?.id === c.id;
                      const catTheme = ID_CATEGORY_THEMES[c.cardCategory] ?? ID_CATEGORY_THEMES['Active Duty'];
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedIdCardId(c.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-emerald-950/[0.05]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {c.cardNumber}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-600">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: catTheme.headerHex }}
                              />
                              <span className="truncate max-w-[130px]">
                                {lang === 'am'
                                  ? ID_CATEGORY_LABELS[c.cardCategory].am
                                  : ID_CATEGORY_LABELS[c.cardCategory].en}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <PortraitAvatar src={c.photoUrl} alt={c.fullNameEn} size="sm" />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate max-w-[165px]">
                                  {lang === 'am' ? c.fullNameAm : c.fullNameEn}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate max-w-[165px]">
                                  {lang === 'am' ? c.rankAm : c.rankEn}
                                  {c.missionCode ? ` · ${c.missionCode}` : ` · ${c.bloodGroup}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <StatusText
                              tone={statusTone(c.status)}
                              label={credentialStatusLabel(c.status, lang)}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Right Physical Card / Badge Preview Studio (7 cols) */}
            <div className="lg:col-span-7 border border-slate-200 bg-white">
              {selectedIdCard ? (
                <div className="p-5 space-y-5">
                  {/* Studio Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-2">
                        <span>{selectedIdCard.cardNumber}</span>
                        <span>·</span>
                        <span>{selectedIdCard.militaryId}</span>
                        {selectedIdCard.missionCode && (
                          <span className="px-1.5 py-0.5 bg-sky-100 text-sky-900 font-semibold">
                            {selectedIdCard.missionCode}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                        {lang === 'am' ? selectedIdCard.fullNameAm : selectedIdCard.fullNameEn}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setIdPreviewFormat('card')}
                          className={`px-2.5 py-1 font-medium ${
                            idPreviewFormat === 'card' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {t(lang, 'መታወቂያ ካርድ', 'ID Card')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIdPreviewFormat('badge')}
                          className={`px-2.5 py-1 font-medium ${
                            idPreviewFormat === 'badge' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          {t(lang, 'የደረት ባጅ', 'Badge')}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setScanInput(selectedIdCard.barcodeValue);
                          setActiveTab('scanner');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <ScanBarcode className="h-3.5 w-3.5 text-[#1B4332]" />
                        <span>{t(lang, 'ባር ኮድ አረጋግጥ', 'Verify')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExportingCardPdf}
                        onClick={() =>
                          void handleExportSingleCardPdf(
                            idCardPrintRef,
                            idPreviewFormat === 'badge'
                              ? `ENDF-BADGE-${selectedIdCard.militaryId}`
                              : `ENDF-ID-${selectedIdCard.militaryId}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {idPreviewFormat === 'badge'
                            ? t(lang, 'ባጅ PDF አውርድ', 'Export Badge PDF')
                            : t(lang, 'የካርድ PDF አውርድ', 'Export Card PDF')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Card / Badge Display Stage */}
                  <div
                    ref={idCardPrintRef}
                    className="bg-slate-100/80 border border-slate-200 p-4 sm:p-5 overflow-x-auto"
                  >
                    {idPreviewFormat === 'badge' ? (
                      <SecurityBadgeSheet
                        card={selectedIdCard}
                        lang={lang}
                        side={cardSideView}
                      />
                    ) : (
                      <MilitaryIdCardSheet
                        card={selectedIdCard}
                        lang={lang}
                        side={cardSideView}
                      />
                    )}
                  </div>

                  {/* Lifecycle Controls & Metadata */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditIdForm(selectedIdCard)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t(lang, 'አስተካክል', 'Edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newExp = addYearsIso(todayIso, 5);
                          updateIdCard(selectedIdCard.id, {
                            status: 'Active',
                            issueDate: todayIso,
                            expiryDate: newExp,
                            barcodeValue: buildMilitaryIdBarcodeValue(
                              selectedIdCard.militaryId,
                              selectedIdCard.cardNumber,
                              newExp,
                              getBarcodePrefixForCategory(selectedIdCard.cardCategory)
                            ),
                            statusReasonAm: undefined,
                            statusReasonEn: undefined,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-emerald-700" />
                        <span>{t(lang, 'ለ5 ዓመት አድስ', 'Renew +5 Yrs')}</span>
                      </button>
                      {selectedIdCard.status === 'Suspended' || selectedIdCard.status === 'Lost' ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateIdCard(selectedIdCard.id, {
                              status: 'Active',
                              statusReasonAm: undefined,
                              statusReasonEn: undefined,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{t(lang, 'እግድ አንሳ (አንቃ)', 'Reactivate')}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateIdCard(selectedIdCard.id, {
                                status: 'Suspended',
                                statusReasonAm: 'በአስተዳደር ውሳኔ ለጊዜው ታግዷል',
                                statusReasonEn: 'Administratively suspended',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{t(lang, 'አግድ', 'Suspend')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIdCard(selectedIdCard.id, {
                                status: 'Lost',
                                statusReasonAm: 'መታወቂያው ስለጠፋ ሪፖርት ተደርጎ ተዘግቷል',
                                statusReasonEn: 'Reported lost — deactivated',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>{t(lang, 'ጠፍቷል (ዝጋ)', 'Mark Lost')}</span>
                          </button>
                        </>
                      )}
                    </div>

                    {confirmDeleteIdCard === selectedIdCard.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteIdCard(selectedIdCard.id);
                            setConfirmDeleteIdCard(null);
                          }}
                          className="px-2.5 py-1.5 text-xs bg-red-700 text-white"
                        >
                          {t(lang, 'አረጋግጥ ሰርዝ', 'Confirm Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdCard(null)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300"
                        >
                          {t(lang, 'ተው', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdCard(selectedIdCard.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'ሰርዝ', 'Delete')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-10 text-center text-sm text-slate-500">
                  {t(lang, 'ከግራ በኩል ካርድ ይምረጡ ወይም አዲስ ያውጡ።', 'Select an ID card or issue a new one.')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: WEARABLE SECURITY BADGE SYSTEM (CIVILIAN & PEACEKEEPING)       */}
      {/* ===================================================================== */}
      {activeTab === 'badges' && (
        <div className="space-y-5">
          {/* Category Quick Filter & Issue Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { key: 'ALL', am: 'ሁሉም ባጆች', en: 'All Badges', hex: '#0F172A' },
                  { key: 'Active Duty', am: 'የምድር ሃይል', en: 'Ground Force', hex: '#1B6B3A' },
                  { key: 'Air Force', am: 'የአየር ሃይል', en: 'Air Force', hex: '#0284C7' },
                  { key: 'Navy', am: 'የባህር ሃይል', en: 'Navy', hex: '#1D4ED8' },
                  {
                    key: 'Commando & Airborne',
                    am: 'ኮማንዶና አየር ወለድ',
                    en: 'Commando',
                    hex: '#B91C1C',
                  },
                  {
                    key: 'Defense Civilian',
                    am: 'ሲቪል ቋሚ ሰራተኛ',
                    en: 'Defense Civilian',
                    hex: '#4B5563',
                  },
                  {
                    key: 'Peacekeeping Military',
                    am: 'ሰላም ማስከበር (ሚሊተሪ)',
                    en: 'PK Military',
                    hex: '#0369A1',
                  },
                  {
                    key: 'Peacekeeping Civilian',
                    am: 'ሰላም ማስከበር (ሲቪል)',
                    en: 'PK Civilian',
                    hex: '#0E7490',
                  },
                  { key: 'Command Staff', am: 'ከፍተኛ አዛዥ', en: 'Command Staff', hex: '#155730' },
                ] as const
              ).map((item) => {
                const active = badgeCategoryFilter === item.key;
                const count =
                  item.key === 'ALL'
                    ? idCards.length
                    : idCards.filter((c) => c.cardCategory === item.key).length;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setBadgeCategoryFilter(item.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 border font-medium transition-colors ${
                      active
                        ? 'text-white border-transparent'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                    style={active ? { backgroundColor: item.hex } : undefined}
                  >
                    {!active && (
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.hex }}
                      />
                    )}
                    <span>{lang === 'am' ? item.am : item.en}</span>
                    <span className="font-mono text-[10.5px] opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => openNewIdForm('Defense Civilian')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#4B5563] hover:bg-[#374151]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, '+ ሲቪል ቋሚ ባጅ', '+ Civilian Badge')}</span>
              </button>
              <button
                type="button"
                onClick={() => openNewIdForm('Peacekeeping Military')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#0369A1] hover:bg-[#075985]"
              >
                <Globe2 className="h-3.5 w-3.5" />
                <span>{t(lang, '+ ሰላም ማስከበር ሚሊተሪ', '+ PK Military')}</span>
              </button>
              <button
                type="button"
                onClick={() => openNewIdForm('Peacekeeping Civilian')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-white bg-[#0E7490] hover:bg-[#155E75]"
              >
                <Globe2 className="h-3.5 w-3.5" />
                <span>{t(lang, '+ ሰላም ማስከበር ሲቪል', '+ PK Civilian')}</span>
              </button>
            </div>
          </div>

          {idBadgeFormElement}

          {/* Search Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={badgeQuery}
                onChange={(e) => setBadgeQuery(e.target.value)}
                placeholder={t(
                  lang,
                  'በባጅ ቁጥር፣ የመግቢያ ቀጣና፣ ተልዕኮ ወይም ስም ፈልግ...',
                  'Search by Badge No., Access Zone, Mission, or Name...'
                )}
                className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <ReportExportToolbar report={idRegistryReport} lang={lang} onExported={showToast} />
          </div>

          {/* Master-Detail Security Badge Studio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Badge Roster (5 cols) */}
            <div className="lg:col-span-5 border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3">{t(lang, 'ባጅ / ቀጣና', 'Badge / Zone')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ባለመብት', 'Holder')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ሁኔታ', 'Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredBadgeCards.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-slate-500">
                        {t(lang, 'ምንም የደረት ባጅ አልተገኘም።', 'No matching security badges found.')}
                      </td>
                    </tr>
                  ) : (
                    filteredBadgeCards.map((c) => {
                      const isSel = selectedBadgeCard?.id === c.id;
                      const catTheme = ID_CATEGORY_THEMES[c.cardCategory] ?? ID_CATEGORY_THEMES['Active Duty'];
                      const bNo = c.badgeNumber || `BDG-${c.cardNumber.replace(/^ENDF-/, '')}`;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedBadgeCardId(c.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-sky-950/[0.05]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3">
                            <div className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {bNo}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-600">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: catTheme.headerHex }}
                              />
                              <span className="truncate max-w-[130px]">
                                {c.missionCode ? `${c.missionCode} · ` : ''}
                                {lang === 'am'
                                  ? ID_CATEGORY_LABELS[c.cardCategory].am
                                  : ID_CATEGORY_LABELS[c.cardCategory].en}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <PortraitAvatar src={c.photoUrl} alt={c.fullNameEn} size="sm" />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate max-w-[155px]">
                                  {lang === 'am' ? c.fullNameAm : c.fullNameEn}
                                </div>
                                <div className="text-[10.5px] text-slate-500 truncate max-w-[155px]">
                                  {c.badgeAccessZone || (lang === 'am' ? c.unitNameAm : c.unitNameEn)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <StatusText
                              tone={statusTone(c.status)}
                              label={credentialStatusLabel(c.status, lang)}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Right Wearable Badge Preview Studio (7 cols) */}
            <div className="lg:col-span-7 border border-slate-200 bg-white">
              {selectedBadgeCard ? (
                <div className="p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-2">
                        <span>
                          {selectedBadgeCard.badgeNumber ||
                            `BDG-${selectedBadgeCard.cardNumber.replace(/^ENDF-/, '')}`}
                        </span>
                        <span>·</span>
                        <span>
                          {lang === 'am'
                            ? ID_CATEGORY_LABELS[selectedBadgeCard.cardCategory].am
                            : ID_CATEGORY_LABELS[selectedBadgeCard.cardCategory].en}
                        </span>
                        {selectedBadgeCard.missionCode && (
                          <span className="px-1.5 py-0.5 bg-sky-100 text-sky-900 font-semibold">
                            {selectedBadgeCard.missionCode}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                        {lang === 'am' ? selectedBadgeCard.fullNameAm : selectedBadgeCard.fullNameEn}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setScanInput(selectedBadgeCard.barcodeValue);
                          setActiveTab('scanner');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <ScanBarcode className="h-3.5 w-3.5 text-[#0369A1]" />
                        <span>{t(lang, 'ባር ኮድ አረጋግጥ', 'Verify Barcode')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExportingCardPdf}
                        onClick={() =>
                          void handleExportSingleCardPdf(
                            badgeCardPrintRef,
                            `ENDF-BADGE-${selectedBadgeCard.militaryId}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0369A1] text-white hover:bg-[#075985] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t(lang, 'የደረት ባጅ PDF አውርድ', 'Export Badge PDF')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Badge Display Stage */}
                  <div
                    ref={badgeCardPrintRef}
                    className="bg-slate-100/80 border border-slate-200 p-4 sm:p-6 overflow-x-auto flex justify-center"
                  >
                    <SecurityBadgeSheet
                      card={selectedBadgeCard}
                      lang={lang}
                      side={cardSideView}
                    />
                  </div>

                  {/* Lifecycle Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditIdForm(selectedBadgeCard)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{t(lang, 'አስተካክል', 'Edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const newExp = addYearsIso(todayIso, 5);
                          updateIdCard(selectedBadgeCard.id, {
                            status: 'Active',
                            issueDate: todayIso,
                            expiryDate: newExp,
                            barcodeValue: buildMilitaryIdBarcodeValue(
                              selectedBadgeCard.militaryId,
                              selectedBadgeCard.cardNumber,
                              newExp,
                              getBarcodePrefixForCategory(selectedBadgeCard.cardCategory)
                            ),
                            statusReasonAm: undefined,
                            statusReasonEn: undefined,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-emerald-700" />
                        <span>{t(lang, 'ለ5 ዓመት አድስ', 'Renew +5 Yrs')}</span>
                      </button>
                      {selectedBadgeCard.status === 'Suspended' || selectedBadgeCard.status === 'Lost' ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateIdCard(selectedBadgeCard.id, {
                              status: 'Active',
                              statusReasonAm: undefined,
                              statusReasonEn: undefined,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{t(lang, 'እግድ አንሳ (አንቃ)', 'Reactivate')}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateIdCard(selectedBadgeCard.id, {
                                status: 'Suspended',
                                statusReasonAm: 'በአስተዳደር ውሳኔ ለጊዜው ታግዷል',
                                statusReasonEn: 'Administratively suspended',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{t(lang, 'አግድ', 'Suspend')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIdCard(selectedBadgeCard.id, {
                                status: 'Lost',
                                statusReasonAm: 'ባጁ ስለጠፋ ሪፖርት ተደርጎ ተዘግቷል',
                                statusReasonEn: 'Reported lost — deactivated',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>{t(lang, 'ጠፍቷል (ዝጋ)', 'Mark Lost')}</span>
                          </button>
                        </>
                      )}
                    </div>

                    {confirmDeleteIdCard === selectedBadgeCard.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteIdCard(selectedBadgeCard.id);
                            setConfirmDeleteIdCard(null);
                          }}
                          className="px-2.5 py-1.5 text-xs bg-red-700 text-white"
                        >
                          {t(lang, 'አረጋግጥ ሰርዝ', 'Confirm Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdCard(null)}
                          className="px-2.5 py-1.5 text-xs border border-slate-300"
                        >
                          {t(lang, 'ተው', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdCard(selectedBadgeCard.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'ሰርዝ', 'Delete')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-10 text-center text-sm text-slate-500">
                  {t(lang, 'ከግራ በኩል የደረት ባጅ ይምረጡ ወይም አዲስ ያውጡ።', 'Select a security badge or issue a new one.')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MILITARY VEHICLE DRIVING LICENSE SYSTEM                        */}
      {/* ===================================================================== */}
      {activeTab === 'driving_licenses' && (
        <div className="space-y-6">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[230px] max-w-md">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={dlQuery}
                  onChange={(e) => setDlQuery(e.target.value)}
                  placeholder={t(
                    lang,
                    'በፍቃድ ቁጥር፣ ባር ኮድ፣ ወታደራዊ ቁጥር ወይም ስም ፈልግ...',
                    'Search by License No., Barcode, Mil. ID, or Driver...'
                  )}
                  className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <select
                value={dlTierFilter}
                onChange={(e) => setDlTierFilter(e.target.value)}
                aria-label={t(lang, 'የመደብ ቀለም / ደረጃ', 'Color Tier')}
                className="border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም የመደብ ቀለሞች (5.8.6)', 'All Color Tiers (5.8.6)')}</option>
                {DEFENSE_TIER_LIST.map((tier) => (
                  <option key={tier.code} value={tier.code}>
                    {tier.clauseRef} · {lang === 'am' ? `${tier.colorNameAm} (${tier.gradeAm})` : `${tier.colorNameEn} (${tier.gradeEn})`}
                  </option>
                ))}
              </select>

              <select
                value={dlClassFilter}
                onChange={(e) => setDlClassFilter(e.target.value)}
                aria-label={t(lang, 'የመኪና ደረጃ', 'Vehicle Class')}
                className="border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም የመኪና ደረጃዎች', 'All Vehicle Classes')}</option>
                {DRIVING_CLASS_CATALOG.map((cls) => (
                  <option key={cls.code} value={cls.code}>
                    {lang === 'am' ? cls.labelAm : cls.labelEn}
                  </option>
                ))}
              </select>

              <select
                value={dlStatusFilter}
                onChange={(e) => setDlStatusFilter(e.target.value)}
                aria-label={t(lang, 'የፍቃድ ሁኔታ', 'License Status')}
                className="border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="ALL">{t(lang, 'ሁሉም ሁኔታዎች', 'All Statuses')}</option>
                <option value="Active">{t(lang, 'ንቁ (Active)', 'Active')}</option>
                <option value="Expiring Soon">{t(lang, 'እድሳት የቀረበ', 'Expiring Soon')}</option>
                <option value="Suspended">{t(lang, 'የታገደ', 'Suspended')}</option>
                <option value="Revoked">{t(lang, 'የተሰረዘ', 'Revoked')}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ReportExportToolbar report={dlRegistryReport} lang={lang} onExported={showToast} />
              <button
                type="button"
                onClick={() => (showDlForm ? setShowDlForm(false) : openNewDlForm())}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'አዲስ መንጃ ፍቃድ አውጣ', 'Issue Driving License')}</span>
              </button>
            </div>
          </div>

          {/* Issue / Edit Driving License Form */}
          {showDlForm && (
            <form
              onSubmit={handleSaveDl}
              className="border border-slate-300 bg-white p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  {editingDl
                    ? t(lang, 'ወታደራዊ መንጃ ፍቃድ ማስተካከያ', 'Edit Military Driving License')
                    : t(lang, 'አዲስ ወታደራዊ መኪና መንጃ ፍቃድ ማውጫ ቅጽ', 'Issue Military Driving License')}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowDlForm(false);
                    setEditingDl(null);
                  }}
                  className="p-1 text-slate-500 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1 block md:col-span-2">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'አሽከርካሪ አባል ምረጥ', 'Select Service Member / Driver')} *
                  </span>
                  <select
                    value={dlFormMemberId}
                    onChange={(e) => {
                      const mId = e.target.value;
                      setDlFormMemberId(mId);
                      const m = state.personnel.find((p) => p.id === mId);
                      if (m) {
                        setDlFormPhotoUrl(m.photoUrl);
                        setDlFormGender(m.gender);
                        setDlFormEmergencyRegion(m.regionAm || 'አዲስ አበባ');
                        setDlFormEmergencyZone(m.zoneAm || '');
                        setDlFormEmergencyWoreda(m.woredaAm || '');
                        setDlFormEmergencyKebele(m.kebeleAm || '');
                        const matchingCard = idCards.find((c) => c.personnelId === m.id);
                        if (matchingCard) {
                          setDlFormBloodGroup(matchingCard.bloodGroup);
                          setDlFormEmergencyName(matchingCard.emergencyContactName);
                          setDlFormEmergencyPhone(matchingCard.emergencyContactPhone);
                        } else {
                          setDlFormEmergencyPhone(m.phone || '+251-911-');
                        }
                      }
                    }}
                    className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
                    required
                  >
                    {state.personnel.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.militaryId} · {lang === 'am' ? p.rankAm : p.rankEn} —{' '}
                        {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የብቃት ማረጋገጫ ፈቃድ ቁጥር', 'License No. (5.8.5 ሐ)')} *
                  </span>
                  <input
                    value={dlFormNumber}
                    onChange={(e) => setDlFormNumber(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
                    required
                  />
                </label>

                {/* Directive 5.8.6 Color-Coded Tier Selector */}
                <div className="md:col-span-3 space-y-2">
                  <span className="font-medium text-slate-700 block">
                    {t(
                      lang,
                      'በመመሪያ 5.8.6 መሰረት የመደብ ቀለም እና የብቃት ደረጃ ይምረጡ (ሀ – ረ)',
                      'Select Official Directive 5.8.6 Color Tier & Grade (a – f)'
                    )}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {DEFENSE_TIER_LIST.map((tier) => {
                      const active = dlFormTier === tier.code;
                      return (
                        <button
                          key={tier.code}
                          type="button"
                          onClick={() => handleSelectDlTier(tier.code)}
                          className={`text-left border p-2.5 flex items-center gap-3 transition-colors ${
                            active
                              ? 'border-slate-900 ring-1 ring-slate-900 bg-slate-50'
                              : 'border-slate-300 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="h-7 w-7 shrink-0 border border-slate-400"
                            style={{ backgroundColor: tier.bgHex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-slate-900 text-xs truncate">
                              {tier.clauseRef} ·{' '}
                              {lang === 'am' ? tier.colorNameAm : tier.colorNameEn}
                            </div>
                            <div className="text-[11px] text-slate-600 truncate">
                              {t(lang, 'ደረጃ', 'Grade')}:{' '}
                              {lang === 'am' ? tier.gradeAm : tier.gradeEn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {dlFormTier === 'MACHINERY_BROWN' && (
                    <div className="border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span>
                        {t(
                          lang,
                          'መመሪያ 5.8.7፡ የማሽነሪ ኦፕሬተሮች ብቃት ማረጋገጫ ፈቃድ የፌደራል ትራንስፖርት ባለሥልጣን ካርድ / ደብተር መሰረት ይሆናል።',
                          'Directive 5.8.7: Machinery operator licensing follows Federal Transport Authority card/booklet standards.'
                        )}
                      </span>
                      <input
                        value={dlFormFtaBookletRef}
                        onChange={(e) => setDlFormFtaBookletRef(e.target.value)}
                        placeholder={t(lang, 'የFTA ደብተር/ካርድ ቁጥር...', 'FTA Booklet Ref...')}
                        className="border border-amber-400 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 sm:w-52"
                      />
                    </div>
                  )}
                </div>

                {/* Authorized Vehicle Classes Selector */}
                <div className="md:col-span-3 space-y-2">
                  <span className="font-medium text-slate-700 block">
                    {t(
                      lang,
                      'ተጨማሪ የመኪና ንዑስ ደረጃዎች',
                      'Specific Vehicle Endorsements'
                    )}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {DRIVING_CLASS_CATALOG.map((cls) => {
                      const active = dlFormClasses.includes(cls.code);
                      return (
                        <button
                          key={cls.code}
                          type="button"
                          onClick={() => toggleDlFormClass(cls.code)}
                          className={`text-left border p-2.5 transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-xs font-bold">
                            <span>{lang === 'am' ? cls.labelAm : cls.labelEn}</span>
                            <span>{active ? '✓' : '+'}</span>
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 leading-snug ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {lang === 'am' ? cls.vehiclesAm : cls.vehiclesEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ጾታ (Sex · 5.8.5 ሰ)', 'Gender (Sex)')}
                  </span>
                  <select
                    value={dlFormGender}
                    onChange={(e) => setDlFormGender(e.target.value as 'M' | 'F')}
                    className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="M">{t(lang, 'ወንድ (MALE)', 'Male / ወንድ')}</option>
                    <option value="F">{t(lang, 'ሴት (FEMALE)', 'Female / ሴት')}</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የደም አይነት (Blood Group · 5.8.5 ሸ)', 'Blood Group')}
                  </span>
                  <select
                    value={dlFormBloodGroup}
                    onChange={(e) => setDlFormBloodGroup(e.target.value as BloodGroup)}
                    className="w-full border border-slate-300 px-3 py-2 bg-white font-mono text-slate-900"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="font-medium text-slate-700 block">
                    {t(lang, 'የአሽከርካሪው ፎቶ (5.8.5 ቀ)', 'Driver Photo & Lenses')}
                  </span>
                  <div className="flex items-center justify-between gap-2 border border-slate-300 px-3 py-1.5 bg-white">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dlFormLenses}
                        onChange={(e) => setDlFormLenses(e.target.checked)}
                      />
                      <span>{t(lang, 'መነፅር', 'Lenses')}</span>
                    </label>
                    <input
                      ref={dlPhotoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e, setDlFormPhotoUrl)}
                    />
                    <button
                      type="button"
                      onClick={() => dlPhotoInputRef.current?.click()}
                      className="text-[11px] font-medium text-[#1B4332] hover:underline"
                    >
                      {t(lang, 'ፎቶ ቀይር / ጫን', 'Upload Photo')}
                    </button>
                  </div>
                </div>

                {/* 5.8.5(ነ & ኘ): Emergency Contact & Address (Region/Zone/Wereda/Kebele) + Phone */}
                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የቅርብ ተጠሪ ሙሉ ሥም (5.8.5 ነ)', 'Emergency Contact Name')}
                  </span>
                  <input
                    value={dlFormEmergencyName}
                    onChange={(e) => setDlFormEmergencyName(e.target.value)}
                    placeholder={t(lang, 'የቅርብ ተጠሪ ሙሉ ስም...', 'Emergency contact full name...')}
                    className="w-full border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'ስልክ ቁጥር (5.8.5 ኘ)', 'Emergency / Contact Phone')}
                  </span>
                  <input
                    value={dlFormEmergencyPhone}
                    onChange={(e) => setDlFormEmergencyPhone(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 font-mono text-slate-900"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የባለስልጣን ፊርማ ስም (5.8.5 ከ)', 'Authority Signatory')}
                  </span>
                  <input
                    value={dlFormSignatoryAm}
                    onChange={(e) => setDlFormSignatoryAm(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>

                <div className="md:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">{t(lang, 'ክልል (Region)', 'Region')}</span>
                    <input
                      value={dlFormEmergencyRegion}
                      onChange={(e) => setDlFormEmergencyRegion(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">{t(lang, 'ዞን (Zone)', 'Zone')}</span>
                    <input
                      value={dlFormEmergencyZone}
                      onChange={(e) => setDlFormEmergencyZone(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">{t(lang, 'ወረዳ (Wereda)', 'Wereda')}</span>
                    <input
                      value={dlFormEmergencyWoreda}
                      onChange={(e) => setDlFormEmergencyWoreda(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">{t(lang, 'ቀበሌ (Kebele)', 'Kebele')}</span>
                    <input
                      value={dlFormEmergencyKebele}
                      onChange={(e) => setDlFormEmergencyKebele(e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-1.5 text-slate-900"
                    />
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የማርሽ አይነት (Transmission)', 'Transmission Type')}
                  </span>
                  <select
                    value={dlFormTransmission}
                    onChange={(e) =>
                      setDlFormTransmission(e.target.value as 'Manual & Auto' | 'Automatic Only')
                    }
                    className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
                  >
                    <option value="Manual & Auto">{t(lang, 'ማኑዋል እና አውቶማቲክ', 'Manual & Automatic')}</option>
                    <option value="Automatic Only">{t(lang, 'አውቶማቲክ ብቻ', 'Automatic Only')}</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="font-medium text-slate-700">
                    {t(lang, 'የህክምና ብቃት (አማርኛ)', 'Medical Fitness (Amharic)')}
                  </span>
                  <input
                    value={dlFormMedicalAm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDlFormMedicalAm(val);
                      if (!dlFormMedicalEn || dlFormMedicalEn === 'Fit (A1 Normal)') {
                        setDlFormMedicalEn('Fit (A1 Normal)');
                      }
                    }}
                    className="w-full border border-slate-300 px-3 py-2 text-slate-900"
                  />
                </label>

                <div className="space-y-1">
                  <span className="font-medium text-slate-700 block">
                    {t(lang, 'የሚያወጣው ባር ኮድ (Code 128B)', 'Generated Barcode Payload')}
                  </span>
                  <div className="border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 truncate">
                    {buildDrivingLicenseBarcodeValue(
                      state.personnel.find((p) => p.id === dlFormMemberId)?.militaryId ?? 'ENDF0000',
                      dlFormNumber,
                      dlFormClasses,
                      dlFormExpiryDate
                    )}
                  </div>
                </div>

                <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="font-medium text-slate-700 block">
                      {t(lang, 'የተሰጠበት ቀን (5.8.5 ተ)', 'Issue Date')}
                    </span>
                    <EthiopianDateInput
                      valueIso={dlFormIssueDate}
                      onChangeIso={setDlFormIssueDate}
                      lang={lang}
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="font-medium text-slate-700 block">
                      {t(lang, 'አገልግሎት የሚያበቃበት ቀን (5.8.5 ቸ)', 'Expiry Date')}
                    </span>
                    <EthiopianDateInput
                      valueIso={dlFormExpiryDate}
                      onChangeIso={setDlFormExpiryDate}
                      lang={lang}
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowDlForm(false);
                    setEditingDl(null);
                  }}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                >
                  {t(lang, 'ሰርዝ', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800"
                >
                  {editingDl
                    ? t(lang, 'ለውጦችን አስቀምጥ', 'Save License Updates')
                    : t(lang, 'መንጃ ፍቃዱን አውጣና ባር ኮድ ፍጠር', 'Issue License & Generate Barcode')}
                </button>
              </div>
            </form>
          )}

          {/* Master-Detail Driving License Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Roster List (5 cols) */}
            <div className="lg:col-span-5 border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3">{t(lang, 'ፍቃድ ቁጥር', 'License No.')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'አሽከርካሪ', 'Driver')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ደረጃ / ሁኔታ', 'Class / Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredLicenses.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-slate-500">
                        {t(
                          lang,
                          'ምንም ወታደራዊ መንጃ ፍቃድ አልተገኘም። «አዲስ መንጃ ፍቃድ አውጣ» ይጫኑ።',
                          'No matching driving licenses found.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredLicenses.map((l) => {
                      const isSel = selectedDl?.id === l.id;
                      const tier = DEFENSE_LICENSE_TIERS[l.licenseTier ?? 'AUTO_RED'];
                      return (
                        <tr
                          key={l.id}
                          onClick={() => setSelectedDlId(l.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-slate-900/[0.04]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-3.5 w-3.5 shrink-0 border border-slate-400"
                                style={{ backgroundColor: tier.bgHex }}
                                title={lang === 'am' ? tier.colorNameAm : tier.colorNameEn}
                              />
                              <span className="font-semibold text-slate-900">{l.licenseNumber}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 pl-5">{l.militaryId}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <PortraitAvatar src={l.photoUrl} alt={l.fullNameEn} size="sm" />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate max-w-[160px]">
                                  {lang === 'am' ? l.fullNameAm : l.fullNameEn}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                                  {lang === 'am' ? l.rankAm : l.rankEn} · {l.demeritPoints}/12 pts
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-900 text-[11px]">
                              {lang === 'am' ? tier.gradeAm : tier.gradeEn}
                            </div>
                            <StatusText
                              tone={statusTone(l.status)}
                              label={credentialStatusLabel(l.status, lang)}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Right Driving License Preview & Violation Log Studio (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              {selectedDl ? (
                <>
                  <div className="border border-slate-200 bg-white p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {selectedDl.licenseNumber} · {selectedDl.militaryId}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                          {lang === 'am' ? selectedDl.fullNameAm : selectedDl.fullNameEn}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setScanInput(selectedDl.barcodeValue);
                            setActiveTab('scanner');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <ScanBarcode className="h-3.5 w-3.5 text-amber-700" />
                          <span>{t(lang, 'ባር ኮድ አረጋግጥ', 'Verify Barcode')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isExportingCardPdf}
                          onClick={() =>
                            void handleExportSingleCardPdf(
                              dlCardPrintRef,
                              `ENDF-License-${selectedDl.militaryId}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t(lang, 'የመንጃ ፍቃድ PDF አውርድ', 'Export License PDF')}</span>
                        </button>
                      </div>
                    </div>

                    {/* License Card Stage */}
                    <div
                      ref={dlCardPrintRef}
                      className="bg-slate-100/80 border border-slate-200 p-4 sm:p-5 overflow-x-auto"
                    >
                      <MilitaryDrivingLicenseSheet
                        license={selectedDl}
                        lang={lang}
                        side={cardSideView}
                      />
                    </div>

                    {/* Lifecycle Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditDlForm(selectedDl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{t(lang, 'አስተካክል', 'Edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const newExp = addYearsIso(todayIso, 4);
                            updateDrivingLicense(selectedDl.id, {
                              status: 'Active',
                              issueDate: todayIso,
                              expiryDate: newExp,
                              barcodeValue: buildDrivingLicenseBarcodeValue(
                                selectedDl.militaryId,
                                selectedDl.licenseNumber,
                                selectedDl.vehicleClasses,
                                newExp
                              ),
                              statusReasonAm: undefined,
                              statusReasonEn: undefined,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-emerald-700" />
                          <span>{t(lang, 'ለ4 ዓመት አድስ', 'Renew +4 Yrs')}</span>
                        </button>
                        {selectedDl.status === 'Suspended' || selectedDl.status === 'Revoked' ? (
                          <button
                            type="button"
                            onClick={() =>
                              updateDrivingLicense(selectedDl.id, {
                                status: 'Active',
                                demeritPoints: 0,
                                statusReasonAm: undefined,
                                statusReasonEn: undefined,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-emerald-700 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{t(lang, 'ነጥብ 0 አድርጎ አንቃ', 'Clear Points & Reactivate')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateDrivingLicense(selectedDl.id, {
                                status: 'Suspended',
                                statusReasonAm: 'በወታደራዊ ትራፊክ ቁጥጥር ታግዷል',
                                statusReasonEn: 'Suspended by Military Traffic Control',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>{t(lang, 'ፍቃድ አግድ', 'Suspend License')}</span>
                          </button>
                        )}
                      </div>

                      {confirmDeleteDl === selectedDl.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteDrivingLicense(selectedDl.id);
                              setConfirmDeleteDl(null);
                            }}
                            className="px-2.5 py-1.5 text-xs bg-red-700 text-white"
                          >
                            {t(lang, 'አረጋግጥ ሰርዝ', 'Confirm Delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDl(null)}
                            className="px-2.5 py-1.5 text-xs border border-slate-300"
                          >
                            {t(lang, 'ተው', 'Cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDl(selectedDl.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'ሰርዝ', 'Delete')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Safety & Traffic Violation Log */}
                  <div className="border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          {t(lang, 'የአሽከርካሪ ደህንነት እና የጥፋት ነጥብ መዝገብ', 'Driver Safety & Demerit Point Log')}
                        </h4>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {t(lang, 'አሁን ያለበት ነጥብ', 'Current Points')}: {selectedDl.demeritPoints} / 12
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowViolationForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t(lang, 'ጥሰት መዝግብ', 'Log Infraction')}</span>
                      </button>
                    </div>

                    {showViolationForm && (
                      <form
                        onSubmit={handleAddViolation}
                        className="border border-slate-200 bg-slate-50 p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs"
                      >
                        <input
                          value={violationDescAm}
                          onChange={(e) => setViolationDescAm(e.target.value)}
                          placeholder={t(lang, 'የጥሰቱ መግለጫ (አማርኛ)...', 'Infraction description...')}
                          className="sm:col-span-6 border border-slate-300 bg-white px-3 py-1.5"
                          required
                        />
                        <input
                          value={violationDescEn}
                          onChange={(e) => setViolationDescEn(e.target.value)}
                          placeholder="English note (optional)"
                          className="sm:col-span-3 border border-slate-300 bg-white px-3 py-1.5"
                        />
                        <select
                          value={violationPoints}
                          onChange={(e) => setViolationPoints(e.target.value)}
                          className="sm:col-span-1 border border-slate-300 bg-white px-2 py-1.5 font-mono"
                        >
                          {[1, 2, 3, 4, 6, 8, 12].map((pt) => (
                            <option key={pt} value={String(pt)}>
                              +{pt}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          className="sm:col-span-2 bg-red-700 text-white px-3 py-1.5 font-medium hover:bg-red-800"
                        >
                          {t(lang, 'መዝግብ', 'Record')}
                        </button>
                      </form>
                    )}

                    {selectedDl.violations.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        {t(
                          lang,
                          'ምንም የተመዘገበ የትራፊክ ደንብ ጥሰት የለም (ንጹህ የመንዳት ታሪክ)።',
                          'No recorded traffic violations (clean defense driving record).'
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 border-t border-slate-200">
                        {selectedDl.violations.map((v) => (
                          <div key={v.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                            <div>
                              <div className="font-medium text-slate-900">
                                {lang === 'am' ? v.descriptionAm : v.descriptionEn}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                                {formatDualDate(v.date, lang)} · {v.recordedBy}
                              </div>
                            </div>
                            <div className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                              +{v.points} pts
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  {t(
                    lang,
                    'ከግራ በኩል መንጃ ፍቃድ ይምረጡ ወይም አዲስ ያውጡ።',
                    'Select a driving license or issue a new one.'
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: BARCODE VERIFICATION GATE                                      */}
      {/* ===================================================================== */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Barcode Input & Quick Samples */}
          <div className="lg:col-span-5 border border-slate-200 bg-white p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {t(lang, 'የባር ኮድ ስካነር / መፈተሻ (Gate Scanner)', 'Security Gate Barcode Scanner')}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {t(
                  lang,
                  'በስካነር የተነበበውን ወይም የታተመውን የCode 128B ባር ኮድ ቁጥር ያስገቡ ወይም ከታች ካሉት ናሙናዎች አንዱን ይጫኑ።',
                  'Enter or scan any ISO Code 128B barcode string, or click any issued credential below to test verification.'
                )}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                {t(lang, 'የባር ኮድ ቁጥር (Barcode Payload)', 'Scanned Barcode String')}
              </label>
              <div className="relative">
                <ScanBarcode className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="ID-ENDF10482-0101-3009-42"
                  className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2.5 font-mono text-sm text-slate-900 uppercase"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">
                {t(lang, 'የባር ኮድ ምስል (2D QR & Code 128B Live Signal)', 'Live 2D QR & Code 128B Signal')}
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-3 border border-slate-200 bg-slate-50/70 p-3">
                <div className="shrink-0 bg-white border border-slate-200 p-1.5">
                  <QrMatrixBarcode value={scanInput || 'ENDF-SCAN'} size={76} />
                </div>
                <div className="flex-1 min-w-0 w-full">
                  <Code128Barcode value={scanInput || 'ENDF-SCAN'} height={44} showText />
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between tabular-nums">
                <span>
                  {t(lang, 'Mod-103 ቼክ ድምር', 'ISO Mod-103 Checksum')}: {scanEvaluation.code128Stats.checksumValue}
                </span>
                <span>
                  {scanEvaluation.check.validChecksum
                    ? t(lang, 'የቁጥር ቼክ ትክክል ነው', 'Format Check Valid')
                    : t(lang, 'የተሳሳተ / ያልተፈቀደ ኮድ', 'Checksum Mismatch')}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="text-xs font-medium text-slate-700">
                {t(lang, 'በፈተና ለማረጋገጥ ናሙና ይምረጡ', 'Quick Scan Simulation')}
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {idCards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setScanInput(c.barcodeValue)}
                    className="w-full text-left border border-slate-200 hover:border-slate-400 px-3 py-2 text-xs flex items-center justify-between gap-2 bg-slate-50/70 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-slate-900 truncate">
                        {c.barcodeValue}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {getBarcodePrefixForCategory(c.cardCategory)}
                        {c.missionCode ? ` (${c.missionCode})` : ''} ·{' '}
                        {lang === 'am' ? c.fullNameAm : c.fullNameEn}
                      </div>
                    </div>
                    <StatusText tone={statusTone(c.status)} label={c.status} />
                  </button>
                ))}
                {drivingLicenses.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setScanInput(l.barcodeValue)}
                    className="w-full text-left border border-slate-200 hover:border-slate-400 px-3 py-2 text-xs flex items-center justify-between gap-2 bg-slate-50/70 hover:bg-white"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-slate-900 truncate">
                        {l.barcodeValue}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        DL ({l.vehicleClasses.join(', ')}) ·{' '}
                        {lang === 'am' ? l.fullNameAm : l.fullNameEn}
                      </div>
                    </div>
                    <StatusText tone={statusTone(l.status)} label={l.status} />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setScanInput('ID-FAKE9999-0001-2901-99')}
                  className="w-full text-left border border-red-200 hover:border-red-400 px-3 py-2 text-xs flex items-center justify-between gap-2 bg-red-50/50"
                >
                  <div>
                    <div className="font-mono font-semibold text-red-900">
                      ID-FAKE9999-0001-2901-99
                    </div>
                    <div className="text-[11px] text-red-700">
                      {t(lang, 'የተጭበረበረ ባር ኮድ ሙከራ', 'Simulate Tampered / Forged Barcode')}
                    </div>
                  </div>
                  <StatusText tone="danger" label="Test Fail" />
                </button>
              </div>
            </div>
          </div>

          {/* Right: Gate Verdict Panel */}
          <div className="lg:col-span-7 border border-slate-200 bg-white p-6 space-y-5">
            {scanEvaluation.verifiedPass && scanEvaluation.matchedCard ? (
              <>
                <div className="border border-emerald-700 bg-emerald-50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold text-emerald-950">
                      {t(
                        lang,
                        'የተረጋገጠ ህጋዊ ሰነድ — መግባት / ማገልገል ይፈቀዳል (VERIFIED)',
                        'AUTHENTIC CREDENTIAL VERIFIED — ACCESS / OPERATION GRANTED'
                      )}
                    </div>
                    <div className="text-xs text-emerald-800 mt-1">
                      {scanEvaluation.matchedDl
                        ? t(
                            lang,
                            `ወታደራዊ መንጃ ፍቃድ (${scanEvaluation.matchedDl.licenseNumber}) ትክክለኛነቱ እና የመኪና ደረጃዎቹ ተረጋግጠዋል።`,
                            `Military Driving License (${scanEvaluation.matchedDl.licenseNumber}) checksum and active authorization confirmed.`
                          )
                        : t(
                            lang,
                            `${ID_CATEGORY_LABELS[scanEvaluation.matchedId!.cardCategory].am} (${scanEvaluation.matchedCard.militaryId}) ቼክ ድምር እና ህጋዊነት ተረጋግጧል።`,
                            `${ID_CATEGORY_LABELS[scanEvaluation.matchedId!.cardCategory].en} (${scanEvaluation.matchedCard.militaryId}) checksum and active registry confirmed.`
                          )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-5 items-start border-b border-slate-200 pb-5">
                  <PortraitAvatar
                    src={scanEvaluation.matchedCard.photoUrl}
                    alt={scanEvaluation.matchedCard.fullNameEn}
                    size="lg"
                  />
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">{t(lang, 'ሙሉ ስም', 'Full Name')}</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {lang === 'am'
                          ? scanEvaluation.matchedCard.fullNameAm
                          : scanEvaluation.matchedCard.fullNameEn}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">
                        {scanEvaluation.matchedId &&
                        ID_CATEGORY_THEMES[scanEvaluation.matchedId.cardCategory]?.isCivilian
                          ? t(lang, 'የሰራተኛ መለያ ቁጥር', 'Employee ID')
                          : t(lang, 'ወታደራዊ ቁጥር', 'Service ID')}
                      </div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        {scanEvaluation.matchedCard.militaryId}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'ማዕረግ / ሚና', 'Rank / Role')}</div>
                      <div className="font-medium text-slate-900">
                        {lang === 'am'
                          ? scanEvaluation.matchedCard.rankAm
                          : scanEvaluation.matchedCard.rankEn}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'ዕዝ / ክፍል', 'Unit')}</div>
                      <div className="font-medium text-slate-900">
                        {lang === 'am'
                          ? scanEvaluation.matchedCard.unitNameAm
                          : scanEvaluation.matchedCard.unitNameEn}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'የደም አይነት', 'Blood Group')}</div>
                      <div className="font-mono font-bold text-red-700">
                        {scanEvaluation.matchedCard.bloodGroup}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'የሚያበቃበት ቀን', 'Valid Until')}</div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDualDate(scanEvaluation.matchedCard.expiryDate, lang)}
                      </div>
                    </div>
                  </div>
                </div>

                {scanEvaluation.matchedId && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border border-slate-200 bg-slate-50/80 p-3.5">
                    <div>
                      <div className="text-slate-500">{t(lang, 'የመታወቂያ / ባጅ ምድብ', 'Credential Category')}</div>
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5 mt-0.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              ID_CATEGORY_THEMES[scanEvaluation.matchedId.cardCategory]?.headerHex ?? '#1B4332',
                          }}
                        />
                        <span>
                          {lang === 'am'
                            ? ID_CATEGORY_LABELS[scanEvaluation.matchedId.cardCategory].am
                            : ID_CATEGORY_LABELS[scanEvaluation.matchedId.cardCategory].en}
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'የደረት ባጅ ቁጥር', 'Badge Number')}</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {scanEvaluation.matchedId.badgeNumber ||
                          `BDG-${scanEvaluation.matchedId.cardNumber.replace(/^ENDF-/, '')}`}
                      </div>
                    </div>
                    {(scanEvaluation.matchedId.missionNameAm || scanEvaluation.matchedId.missionCode) && (
                      <div>
                        <div className="text-slate-500">{t(lang, 'የሰላም ማስከበር ተልዕኮ', 'Peacekeeping Mission')}</div>
                        <div className="font-semibold text-sky-900 mt-0.5">
                          {scanEvaluation.matchedId.missionCode}
                          {scanEvaluation.matchedId.contingentLabel
                            ? ` · ${scanEvaluation.matchedId.contingentLabel}`
                            : ''}
                          {(lang === 'am'
                            ? scanEvaluation.matchedId.missionNameAm
                            : scanEvaluation.matchedId.missionNameEn) && (
                            <div className="text-[11px] font-normal text-slate-700">
                              {lang === 'am'
                                ? scanEvaluation.matchedId.missionNameAm
                                : scanEvaluation.matchedId.missionNameEn}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {scanEvaluation.matchedId.badgeAccessZone && (
                      <div>
                        <div className="text-slate-500">{t(lang, 'የመግቢያ ቀጣና (Access Zone)', 'Authorized Access Zone')}</div>
                        <div className="font-mono font-semibold text-slate-900 mt-0.5">
                          {scanEvaluation.matchedId.badgeAccessZone}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {scanEvaluation.matchedDl && (
                  <div className="space-y-3">
                    {(() => {
                      const dlTier =
                        DEFENSE_LICENSE_TIERS[scanEvaluation.matchedDl.licenseTier ?? 'AUTO_RED'];
                      return (
                        <div className="flex flex-wrap items-center gap-2.5 border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                          <span
                            className="h-4 w-4 border border-slate-400 shrink-0"
                            style={{ backgroundColor: dlTier.bgHex }}
                          />
                          <span className="font-semibold text-slate-900">
                            {t(lang, 'የመደብ ቀለም እና ደረጃ (5.8.6)', 'License Color Tier')}:
                          </span>
                          <span className="text-slate-700">
                            {lang === 'am'
                              ? `${dlTier.colorNameAm} — ${scanEvaluation.matchedDl.licenseGradeLabelAm || dlTier.gradeAm}`
                              : `${dlTier.colorNameEn} — ${scanEvaluation.matchedDl.licenseGradeLabelEn || dlTier.gradeEn}`}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="text-xs font-semibold text-slate-800">
                      {t(lang, 'የተፈቀዱ ወታደራዊ ተሽከርካሪ ደረጃዎች', 'Authorized Vehicle Classes')}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {scanEvaluation.matchedDl.vehicleClasses.map((code) => {
                        const spec = DRIVING_CLASS_CATALOG.find((x) => x.code === code);
                        return (
                          <div key={code} className="border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs">
                            <span className="font-mono font-bold text-slate-900">{code}</span>
                            {spec && (
                              <span className="text-slate-600 ml-2">
                                {lang === 'am' ? spec.vehiclesAm : spec.vehiclesEn}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {scanEvaluation.linkedMember && (
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-4">
                    <span>
                      {t(lang, 'የሰው ሃብት መዝገብ ሁኔታ', 'Personnel Status')}:{' '}
                      <strong className="text-slate-900">{scanEvaluation.linkedMember.status}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t(lang, 'ሚስጥር ደረጃ', 'Clearance')}:{' '}
                      <strong className="text-slate-900">
                        {scanEvaluation.linkedMember.clearanceLevel}
                      </strong>
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="border border-red-300 bg-red-50 p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-6 w-6 text-red-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold text-red-950">
                      {t(
                        lang,
                        'ማስጠንቀቂያ — ባር ኮዱ አልተፈቀደም (VERIFICATION FAILED)',
                        'SECURITY HOLD — CREDENTIAL REJECTED'
                      )}
                    </div>
                    <div className="text-xs text-red-800 mt-1">
                      {!scanEvaluation.check.validChecksum
                        ? t(
                            lang,
                            'የባር ኮዱ የደህንነት ቼክ ድምር (Checksum) ትክክል አይደለም። የተጭበረበረ ወይም የተሳሳተ ኮድ ሊሆን ይችላል።',
                            'Barcode security check digits do not match ISO payload — possible tampered or unrecognized code.'
                          )
                        : !scanEvaluation.matchedCard
                        ? t(
                            lang,
                            'ይህ ባር ኮድ በመከላከያ መታወቂያ ወይም መንጃ ፍቃድ ዳታቤዝ ውስጥ አልተገኘም።',
                            'Barcode checksum is syntactically valid but not found in active Defense Registry.'
                          )
                        : scanEvaluation.isExpired
                        ? t(
                            lang,
                            'የሰነዱ የአገልግሎት ጊዜ አብቅቷል። እድሳት ያስፈልጋል።',
                            'Credential has expired — renewal required before clearance.'
                          )
                        : t(
                            lang,
                            `ሰነዱ በሲስተሙ ውስጥ «${credentialStatusLabel(
                              scanEvaluation.matchedCard.status,
                              lang
                            )}» ሁኔታ ላይ ስለሆነ መጠቀም የተከለከለ ነው።`,
                            `Credential status is "${scanEvaluation.matchedCard.status}" — access or driving is prohibited.`
                          )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
