import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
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
  MilitaryDrivingLicenseSheet,
  MilitaryIdCardSheet,
  QrMatrixBarcode,
  credentialStatusLabel,
} from '../components/CredentialCards';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { ModuleHeader, PortraitAvatar, StatusText } from '../components/UIPrimitives';

type CredentialTab = 'id_cards' | 'driving_licenses' | 'scanner';
type CardSideView = 'both' | 'front' | 'back';

const BLOOD_GROUPS: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const ID_CATEGORIES: MilitaryIdCardCategory[] = [
  'Active Duty',
  'Command Staff',
  'Reserve',
  'Veteran',
  'Defense Civilian',
];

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

  // ID Card Registry State
  const [idQuery, setIdQuery] = useState('');
  const [idStatusFilter, setIdStatusFilter] = useState<string>('ALL');
  const [selectedIdCardId, setSelectedIdCardId] = useState<string>(idCards[0]?.id ?? '');
  const [showIdForm, setShowIdForm] = useState(false);
  const [editingIdCard, setEditingIdCard] = useState<MilitaryIdCard | null>(null);
  const [confirmDeleteIdCard, setConfirmDeleteIdCard] = useState<string | null>(null);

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
  const dlCardPrintRef = useRef<HTMLDivElement | null>(null);
  const [isExportingCardPdf, setIsExportingCardPdf] = useState(false);

  // Create/Edit ID Card Form Fields
  const defaultMember = state.personnel[0];
  const todayIso = new Date().toISOString().slice(0, 10);

  const [idFormMemberId, setIdFormMemberId] = useState<string>(defaultMember?.id ?? '');
  const [idFormNumber, setIdFormNumber] = useState<string>(() => {
    const seq = String(idCards.length + 101).padStart(5, '0');
    return `ENDF-ID-2019-${seq}`;
  });
  const [idFormCategory, setIdFormCategory] = useState<MilitaryIdCardCategory>('Active Duty');
  const [idFormBloodGroup, setIdFormBloodGroup] = useState<BloodGroup>('O+');
  const [idFormIssueDate, setIdFormIssueDate] = useState<string>(todayIso);
  const [idFormExpiryDate, setIdFormExpiryDate] = useState<string>(() => addYearsIso(todayIso, 5));
  const [idFormEmergencyName, setIdFormEmergencyName] = useState<string>('');
  const [idFormEmergencyPhone, setIdFormEmergencyPhone] = useState<string>('+251-911-');
  const [idFormPhotoUrl, setIdFormPhotoUrl] = useState<string>('');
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
        c.unitNameAm.toLowerCase().includes(q);
      const matchesStatus = idStatusFilter === 'ALL' || c.status === idStatusFilter;
      return matchesQ && matchesStatus;
    });
  }, [idCards, idQuery, idStatusFilter]);

  const selectedIdCard =
    filteredIdCards.find((c) => c.id === selectedIdCardId) ?? filteredIdCards[0] ?? null;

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

  const openNewIdForm = () => {
    setEditingIdCard(null);
    const m = state.personnel[0];
    const seq = String(idCards.length + 104).padStart(5, '0');
    setIdFormMemberId(m?.id ?? '');
    setIdFormNumber(`ENDF-ID-2019-${seq}`);
    setIdFormCategory('Active Duty');
    setIdFormBloodGroup('O+');
    setIdFormIssueDate(todayIso);
    setIdFormExpiryDate(addYearsIso(todayIso, 5));
    setIdFormEmergencyName('');
    setIdFormEmergencyPhone(m?.phone ?? '+251-911-');
    setIdFormPhotoUrl(m?.photoUrl ?? '');
    setShowIdForm(true);
  };

  const openEditIdForm = (card: MilitaryIdCard) => {
    setEditingIdCard(card);
    setIdFormMemberId(card.personnelId);
    setIdFormNumber(card.cardNumber);
    setIdFormCategory(card.cardCategory);
    setIdFormBloodGroup(card.bloodGroup);
    setIdFormIssueDate(card.issueDate);
    setIdFormExpiryDate(card.expiryDate);
    setIdFormEmergencyName(card.emergencyContactName);
    setIdFormEmergencyPhone(card.emergencyContactPhone);
    setIdFormPhotoUrl(card.photoUrl);
    setShowIdForm(true);
  };

  const handleSaveIdCard = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.personnel.find((p) => p.id === idFormMemberId);
    if (!member) {
      showToast(t(lang, 'እባክዎ አባል ይምረጡ', 'Please select a service member'));
      return;
    }
    const barcodeValue = buildMilitaryIdBarcodeValue(
      member.militaryId,
      idFormNumber.trim(),
      idFormExpiryDate
    );

    if (editingIdCard) {
      updateIdCard(editingIdCard.id, {
        cardNumber: idFormNumber.trim(),
        barcodeValue,
        personnelId: member.id,
        militaryId: member.militaryId,
        fullNameAm: member.fullNameAm,
        fullNameEn: member.fullNameEn,
        rankAm: member.rankAm,
        rankEn: member.rankEn,
        rankCode: member.rankCode,
        photoUrl: idFormPhotoUrl || member.photoUrl,
        gender: member.gender,
        birthDate: member.birthDate,
        nationalId: member.nationalId,
        unitNameAm: member.unitNameAm,
        unitNameEn: member.unitNameEn,
        commandAm: member.commandAm,
        commandEn: member.commandEn,
        positionAm: member.positionAm,
        positionEn: member.positionEn,
        clearanceLevel: member.clearanceLevel,
        bloodGroup: idFormBloodGroup,
        cardCategory: idFormCategory,
        issueDate: idFormIssueDate,
        expiryDate: idFormExpiryDate,
        emergencyContactName: idFormEmergencyName.trim() || t(lang, 'የቤተሰብ ተጠሪ', 'Next of Kin'),
        emergencyContactPhone: idFormEmergencyPhone.trim() || member.phone,
      });
      setSelectedIdCardId(editingIdCard.id);
    } else {
      const createdId = issueIdCard({
        cardNumber: idFormNumber.trim(),
        barcodeValue,
        personnelId: member.id,
        militaryId: member.militaryId,
        fullNameAm: member.fullNameAm,
        fullNameEn: member.fullNameEn,
        rankAm: member.rankAm,
        rankEn: member.rankEn,
        rankCode: member.rankCode,
        photoUrl: idFormPhotoUrl || member.photoUrl,
        gender: member.gender,
        birthDate: member.birthDate,
        nationalId: member.nationalId,
        unitNameAm: member.unitNameAm,
        unitNameEn: member.unitNameEn,
        commandAm: member.commandAm,
        commandEn: member.commandEn,
        positionAm: member.positionAm,
        positionEn: member.positionEn,
        clearanceLevel: member.clearanceLevel,
        bloodGroup: idFormBloodGroup,
        cardCategory: idFormCategory,
        issueDate: idFormIssueDate,
        expiryDate: idFormExpiryDate,
        emergencyContactName: idFormEmergencyName.trim() || t(lang, 'የቤተሰብ ተጠሪ', 'Next of Kin'),
        emergencyContactPhone: idFormEmergencyPhone.trim() || member.phone,
        issuingAuthorityAm: 'የመከላከያ የሰው ሃብት ዋና መምሪያ',
        issuingAuthorityEn: 'Defense HR General Directorate',
        status: 'Active',
      });
      setSelectedIdCardId(createdId);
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
    filePrefix: 'ENDF-Military-ID-Registry',
    titleAm: 'የመከላከያ መታወቂያ ካርዶች ዋና መዝገብ',
    titleEn: 'Defense Military ID Card Registry Report',
    headers: [
      t(lang, 'የካርድ ቁጥር', 'Card No.'),
      t(lang, 'ባር ኮድ', 'Barcode'),
      t(lang, 'ወታደራዊ ቁጥር', 'Mil. ID'),
      t(lang, 'ማዕረግ እና ሙሉ ስም', 'Rank & Name'),
      t(lang, 'ዕዝ / ክፍል', 'Unit'),
      t(lang, 'የደም አይነት', 'Blood'),
      t(lang, 'የተሰጠበት ቀን', 'Issued'),
      t(lang, 'የሚያበቃበት ቀን', 'Expires'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: filteredIdCards.map((c) => [
      c.cardNumber,
      c.barcodeValue,
      c.militaryId,
      `${lang === 'am' ? c.rankAm : c.rankEn} ${lang === 'am' ? c.fullNameAm : c.fullNameEn}`,
      lang === 'am' ? c.unitNameAm : c.unitNameEn,
      c.bloodGroup,
      formatDualDate(c.issueDate, lang),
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

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="24"
        titleAm="የመከላከያ መታወቂያ እና ወታደራዊ መንጃ ፍቃድ ሲስተም"
        titleEn="Defense ID Card & Military Driving License System"
        subtitleAm="CR-80 ደረጃ ያለው የመከላከያ መታወቂያ ካርድ፣ ባለ 7 ደረጃ ወታደራዊ መንጃ ፍቃድ፣ ISO Code 128B ባር ኮድ እና የበር መቆጣጠሪያ ማረጋገጫ።"
        subtitleEn="CR-80 Defense Identity Cards, 7-class Military Vehicle Driving Licenses, scannable ISO Code 128B barcodes, and gate verification."
        lang={lang}
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">
            {t(lang, 'የመከላከያ መታወቂያዎች', 'Defense ID Cards')}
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
      {/* TAB 1: DEFENSE MILITARY ID CARD SYSTEM                                */}
      {/* ===================================================================== */}
      {activeTab === 'id_cards' && (
        <div className="space-y-6">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={idQuery}
                  onChange={(e) => setIdQuery(e.target.value)}
                  placeholder={t(
                    lang,
                    'በካርድ ቁጥር፣ ባር ኮድ፣ ወታደራዊ ቁጥር ወይም ስም ፈልግ...',
                    'Search by Card No., Barcode, Mil. ID, or Name...'
                  )}
                  className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>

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
              <button
                type="button"
                onClick={() => (showIdForm ? setShowIdForm(false) : openNewIdForm())}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t(lang, 'አዲስ መታወቂያ አውጣ', 'Issue New Defense ID')}</span>
              </button>
            </div>
          </div>

          {/* Issue / Edit ID Card Form */}
          {showIdForm && (
            <form
              onSubmit={handleSaveIdCard}
              className="border border-slate-300 bg-white p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  {editingIdCard
                    ? t(lang, 'የመከላከያ መታወቂያ መረጃ ማስተካከያ', 'Edit Defense ID Card')
                    : t(lang, 'አዲስ የመከላከያ መታወቂያ ካርድ ማውጫ ቅጽ', 'Issue New Defense ID Card')}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowIdForm(false);
                    setEditingIdCard(null);
                  }}
                  className="p-1 text-slate-500 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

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
                    {t(lang, 'የካርድ አይነት', 'Card Category')}
                  </span>
                  <select
                    value={idFormCategory}
                    onChange={(e) => setIdFormCategory(e.target.value as MilitaryIdCardCategory)}
                    className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
                  >
                    {ID_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {lang === 'am' ? ID_CATEGORY_LABELS[cat].am : ID_CATEGORY_LABELS[cat].en}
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

                <div className="space-y-1">
                  <span className="font-medium text-slate-700 block">
                    {t(lang, 'የአባሉ ፎቶ (አማራጭ መቀየሪያ)', 'ID Portrait Photo')}
                  </span>
                  <div className="flex items-center gap-2">
                    <PortraitAvatar
                      src={idFormPhotoUrl}
                      alt="Member Preview"
                      size="sm"
                    />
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

                <div className="space-y-1">
                  <span className="font-medium text-slate-700 block">
                    {t(lang, 'የሚያወጣው ባር ኮድ (Code 128B)', 'Generated Barcode Payload')}
                  </span>
                  <div className="border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 truncate">
                    {buildMilitaryIdBarcodeValue(
                      state.personnel.find((p) => p.id === idFormMemberId)?.militaryId ?? 'ENDF0000',
                      idFormNumber,
                      idFormExpiryDate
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

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowIdForm(false);
                    setEditingIdCard(null);
                  }}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                >
                  {t(lang, 'ሰርዝ', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
                >
                  {editingIdCard
                    ? t(lang, 'ለውጦችን አስቀምጥ', 'Save Card Updates')
                    : t(lang, 'መታወቂያውን አውጣና ባር ኮድ ፍጠር', 'Issue ID & Generate Barcode')}
                </button>
              </div>
            </form>
          )}

          {/* Master-Detail ID Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Roster List (5 cols) */}
            <div className="lg:col-span-5 border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3">{t(lang, 'ካርድ / መለያ', 'Card / Mil. ID')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'አባል', 'Member')}</th>
                    <th className="py-2.5 px-3">{t(lang, 'ሁኔታ', 'Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredIdCards.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-slate-500">
                        {t(
                          lang,
                          'ምንም የመከላከያ መታወቂያ አልተገኘም። «አዲስ መታወቂያ አውጣ» ይጫኑ።',
                          'No matching Defense ID cards found.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredIdCards.map((c) => {
                      const isSel = selectedIdCard?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedIdCardId(c.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-emerald-950/[0.05]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-slate-900">{c.cardNumber}</div>
                            <div className="text-[11px] text-slate-500">{c.militaryId}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <PortraitAvatar src={c.photoUrl} alt={c.fullNameEn} size="sm" />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate max-w-[175px]">
                                  {lang === 'am' ? c.fullNameAm : c.fullNameEn}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate max-w-[175px]">
                                  {lang === 'am' ? c.rankAm : c.rankEn} · {c.bloodGroup}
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

            {/* Right Physical Card Preview Studio (7 cols) */}
            <div className="lg:col-span-7 border border-slate-200 bg-white">
              {selectedIdCard ? (
                <div className="p-5 space-y-5">
                  {/* Studio Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {selectedIdCard.cardNumber} · {selectedIdCard.militaryId}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                        {lang === 'am' ? selectedIdCard.fullNameAm : selectedIdCard.fullNameEn}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setScanInput(selectedIdCard.barcodeValue);
                          setActiveTab('scanner');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <ScanBarcode className="h-3.5 w-3.5 text-[#1B4332]" />
                        <span>{t(lang, 'ባር ኮድ አረጋግጥ', 'Verify Barcode')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExportingCardPdf}
                        onClick={() =>
                          void handleExportSingleCardPdf(
                            idCardPrintRef,
                            `ENDF-ID-${selectedIdCard.militaryId}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t(lang, 'የካርድ PDF አውርድ', 'Export Card PDF')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Card Display Stage */}
                  <div
                    ref={idCardPrintRef}
                    className="bg-slate-100/80 border border-slate-200 p-4 sm:p-5 overflow-x-auto"
                  >
                    <MilitaryIdCardSheet
                      card={selectedIdCard}
                      lang={lang}
                      side={cardSideView}
                    />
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
                              newExp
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
                        ID · {lang === 'am' ? c.fullNameAm : c.fullNameEn}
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
                            `የመከላከያ መታወቂያ ካርድ (${scanEvaluation.matchedCard.militaryId}) ቼክ ድምር እና ህጋዊነት ተረጋግጧል።`,
                            `Defense Military ID (${scanEvaluation.matchedCard.militaryId}) checksum and active duty registry confirmed.`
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
                      <div className="text-slate-500">{t(lang, 'ወታደራዊ ቁጥር', 'Military ID')}</div>
                      <div className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        {scanEvaluation.matchedCard.militaryId}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{t(lang, 'ማዕረግ', 'Rank')}</div>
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
