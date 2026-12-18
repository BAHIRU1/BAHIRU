import React, { useRef, useState } from 'react';
import {
  Plus,
  Search,
  ShieldCheck,
  History,
  Check,
  X,
  Pencil,
  Trash2,
  FolderArchive,
  Paperclip,
  Upload,
  ExternalLink,
  AlertTriangle,
  Database,
  CreditCard,
} from 'lucide-react';
import { collectUsedPersonIds, isPersonIdTaken, useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { formatDualDate } from '../utils/ethiopianCalendar';
import {
  calculateMilitaryServicePayment,
  calculateSevenTenContractPay,
} from '../utils/servicePayment';
import {
  ENDF_RANK_RETIREMENT_RULES,
  RankSortDirection,
  calculateStatutoryRetirement,
  compareByRankOrder,
  resolveRankRetirementRule,
} from '../utils/retirementLaw';
import { calculateRankTenureEligibility } from '../utils/rankTenureRules';
import { ENDF_SPECIALIST_MOS_RANKS, resolveOrgRankSpec } from '../utils/assignmentRules';
import { ModuleHeader, PortraitAvatar, StatusText, formatETB } from '../components/UIPrimitives';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { OrganizationStructureCenter } from '../components/OrganizationStructureCenter';
import { OrgBilletSelector } from '../components/OrgBilletSelector';
import { LocationSelector } from '../components/LocationSelector';
import { OracleDataImportModal } from '../components/OracleDataImportModal';
import { AdminLocationValue, generatePermanentMilitaryId } from '../data/ethiopiaLocations';
import { PORTRAIT_ENLISTED } from '../data/seedData';
import { ClearanceLevel, PersonnelRecord } from '../types/erp';

const EMPTY_PERSONNEL_LOCATION: AdminLocationValue = {
  regionAm: '',
  regionEn: '',
  zoneAm: '',
  zoneEn: '',
  woredaAm: '',
  woredaEn: '',
  kebeleAm: '',
  kebeleEn: '',
};

export function PersonnelModule() {
  const {
    state,
    lang,
    hasClearance,
    addPersonnel,
    updatePersonnelField,
    updatePersonnelRecord,
    vacatePersonnelBillet,
    deletePersonnel,
    addArchiveDocument,
    openMemberArchive,
    openMemberCredentials,
    showToast,
  } = useERP();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [rankSortDir, setRankSortDir] = useState<RankSortDirection>('desc');
  const [selectedId, setSelectedId] = useState<string>(state.personnel[0]?.id ?? '');
  const [showCreate, setShowCreate] = useState(false);
  const [showOracleImport, setShowOracleImport] = useState(false);
  const [editingMember, setEditingMember] = useState<PersonnelRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [editingPhone, setEditingPhone] = useState<string | null>(null);

  // Quick archive attachment state inside member dossier panel
  const [showQuickAttach, setShowQuickAttach] = useState(false);
  const [quickDocTitle, setQuickDocTitle] = useState('');
  const [quickLocation, setQuickLocation] = useState('መደርደሪያ D-01 / አቃፊ 10');
  const [quickFile, setQuickFile] = useState<{ name: string; mimeType: string; dataUrl: string } | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Create form state
  const [newMilId, setNewMilId] = useState('');
  const [newNameAm, setNewNameAm] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newNatId, setNewNatId] = useState('');
  const [newBank, setNewBank] = useState('CBE-1000');
  const [newPhone, setNewPhone] = useState('+251-911-');
  const [newRankCode, setNewRankCode] = useState('1LT');
  const [newRankAm, setNewRankAm] = useState('መቶ አለቃ');
  const [newRankEn, setNewRankEn] = useState('First Lieutenant');
  const [newBirthDate, setNewBirthDate] = useState('1994-05-12');
  const [newUnitId, setNewUnitId] = useState(state.orgUnits[1]?.id ?? 'org-north');
  const [newPositionId, setNewPositionId] = useState<string | undefined>(undefined);
  const [newPositionCode, setNewPositionCode] = useState<string | undefined>(undefined);
  const [newPositionAm, setNewPositionAm] = useState('');
  const [newPositionEn, setNewPositionEn] = useState('');
  const [newClearance, setNewClearance] = useState<ClearanceLevel>('Confidential');
  const [newOathDate, setNewOathDate] = useState('2018-09-12');
  const [newCurrentRankDate, setNewCurrentRankDate] = useState('2021-09-11');
  const [newInterruptedDays, setNewInterruptedDays] = useState('0');
  const [newLocation, setNewLocation] = useState<AdminLocationValue>(EMPTY_PERSONNEL_LOCATION);

  const filtered = state.personnel
    .filter((p) => {
      const q = query.trim().toLowerCase();
      const matchesQ =
        !q ||
        p.militaryId.toLowerCase().includes(q) ||
        (p.previousTempId ? p.previousTempId.toLowerCase().includes(q) : false) ||
        p.fullNameAm.toLowerCase().includes(q) ||
        p.fullNameEn.toLowerCase().includes(q) ||
        p.nationalId.toLowerCase().includes(q) ||
        p.unitNameAm.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
      return matchesQ && matchesStatus;
    })
    .sort((a, b) =>
      compareByRankOrder(
        {
          rankAm: a.rankAm,
          rankEn: a.rankEn,
          rankCode: a.rankCode,
          tieBreaker: `${a.currentRankDate || '9999-99-99'}-${a.militaryId}`,
        },
        {
          rankAm: b.rankAm,
          rankEn: b.rankEn,
          rankCode: b.rankCode,
          tieBreaker: `${b.currentRankDate || '9999-99-99'}-${b.militaryId}`,
        },
        rankSortDir
      )
    );

  const selected = state.personnel.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const canViewBiometric = hasClearance('Secret');
  const memberArchiveDocs = selected
    ? state.archiveDocuments.filter((d) => d.personnelId === selected.id)
    : [];

  const handleQuickFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      const msg = t(lang, 'የፋይሉ መጠን ከ 3MB መብለጥ የለበትም', 'Attached file must be 3 MB or smaller');
      setQuickError(msg);
      showToast(msg);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setQuickError(t(lang, 'ፋይሉን ማንበብ አልተቻለም', 'Could not read selected file'));
        return;
      }
      setQuickError(null);
      setQuickFile({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataUrl,
      });
      if (!quickDocTitle.trim()) {
        setQuickDocTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleQuickAttach = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const resolvedTitle = quickDocTitle.trim() || quickFile?.name || '';
    if (!resolvedTitle) {
      const msg = t(
        lang,
        'እባክዎ የሰነዱን ርዕስ ያስገቡ ወይም ፋይል ይምረጡ',
        'Please enter a document title or choose a file'
      );
      setQuickError(msg);
      showToast(msg);
      return;
    }
    addArchiveDocument({
      personnelId: selected.id,
      militaryId: selected.militaryId,
      memberNameAm: selected.fullNameAm,
      memberNameEn: selected.fullNameEn,
      docTypeAm: 'የአባል ማህደር ሰነድ',
      docTypeEn: 'Member Archive Dossier',
      titleAm: resolvedTitle,
      titleEn: resolvedTitle,
      physicalLocation: quickLocation.trim() || 'መደርደሪያ D-01 / አቃፊ 10',
      retentionYears: 60,
      legalHold: false,
      ocrSummaryAm: `${selected.fullNameAm} (${selected.militaryId}) — ${resolvedTitle}`,
      ocrSummaryEn: `${selected.fullNameEn} (${selected.militaryId}) — ${resolvedTitle}`,
      completenessVerified: true,
      fileName: quickFile?.name,
      fileMimeType: quickFile?.mimeType,
      fileDataUrl: quickFile?.dataUrl,
    });
    setQuickDocTitle('');
    setQuickFile(null);
    setQuickError(null);
    if (quickFileInputRef.current) quickFileInputRef.current.value = '';
    setShowQuickAttach(false);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilId.trim() || !newNameAm.trim() || !newNatId.trim()) {
      setFormError(t(lang, 'የግዴታ መስኮች (ወታደራዊ ቁጥር፣ ስም፣ ፋይዳ መታወቂያ) መሞላት አለባቸው', 'Mandatory fields are required'));
      return;
    }
    if (isPersonIdTaken(state, newMilId.trim())) {
      setFormError(
        t(
          lang,
          `መለያ ቁጥር (${newMilId.trim()}) ቀድሞ ለሌላ ወታደር ተሰጥቷል — መደጋገም ወይም ለሌላ አዲስ ወታደር መስጠት አይቻልም`,
          `ID ${newMilId.trim()} was already assigned — cannot be reused for another soldier`
        )
      );
      return;
    }
    if (!newLocation.regionAm || !newLocation.zoneAm || !newLocation.woredaAm || !newLocation.kebeleAm) {
      setFormError(
        t(
          lang,
          'እባክዎ ክልል፣ ዞን፣ ወረዳ እና ቀበሌ በቅደም ተከተል ይምረጡ',
          'Please select Region, Zone, Woreda, and Kebele'
        )
      );
      return;
    }
    const unit = state.orgUnits.find((u) => u.id === newUnitId) ?? state.orgUnits[0];
    const birthPlaceAm = [newLocation.kebeleAm, newLocation.woredaAm, newLocation.zoneAm, newLocation.regionAm]
      .filter(Boolean)
      .join('፣ ');
    const birthPlaceEn = [newLocation.kebeleEn, newLocation.woredaEn, newLocation.zoneEn, newLocation.regionEn]
      .filter(Boolean)
      .join(', ');
    const res = addPersonnel({
      militaryId: newMilId.trim(),
      fullNameAm: newNameAm.trim(),
      fullNameEn: newNameEn.trim() || newNameAm.trim(),
      photoUrl: PORTRAIT_ENLISTED,
      gender: 'M',
      birthDate: newBirthDate || '1994-05-12',
      birthPlaceAm,
      birthPlaceEn,
      regionAm: newLocation.regionAm,
      regionEn: newLocation.regionEn,
      zoneAm: newLocation.zoneAm,
      zoneEn: newLocation.zoneEn,
      woredaAm: newLocation.woredaAm,
      woredaEn: newLocation.woredaEn,
      kebeleAm: newLocation.kebeleAm,
      kebeleEn: newLocation.kebeleEn,
      religionAm: 'በፖሊሲ የተገደበ',
      religionEn: 'Policy Restricted',
      nationalId: newNatId.trim(),
      bankAccount: newBank.trim(),
      phone: newPhone.trim(),
      addressAm: birthPlaceAm || unit.locationAm,
      addressEn: birthPlaceEn || unit.locationEn,
      educationAm: 'BSc ዲግሪ',
      educationEn: 'Bachelor Degree',
      professionAm: 'የመስክ አመራር',
      professionEn: 'Field Operations',
      languages: ['አማርኛ', 'English'],
      biometricStatus: 'Enrolled',
      biometricHash: `BIO-SHA256-${Date.now()}`,
      rankCode: newRankCode,
      rankAm: newRankAm,
      rankEn: newRankEn,
      yearsInRank: 1.0,
      currentRankDate: newCurrentRankDate || newOathDate || '2021-09-11',
      serviceStartDate: newOathDate || '2021-09-11',
      oathDate: newOathDate || '2021-09-11',
      interruptedServiceDays: Math.max(0, Math.round(Number(newInterruptedDays) || 0)),
      unitId: unit.id,
      unitNameAm: unit.nameAm,
      unitNameEn: unit.nameEn,
      commandAm: unit.nameAm,
      commandEn: unit.nameEn,
      positionId: newPositionId,
      jobTitleCode: newPositionCode,
      positionAm: newPositionAm.trim() || 'የስራ ክፍል መኮንን',
      positionEn: newPositionEn.trim() || newPositionAm.trim() || 'Staff Officer',
      clearanceLevel: newClearance,
      fitnessCategory: 'A1',
      status: 'Active',
      baseSalaryETB: 15800,
      dutyAllowanceETB: 3800,
      latestAppraisalScore: 88,
      leaveBalanceDays: 30,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Error');
      return;
    }
    setFormError(null);
    setShowCreate(false);
    setNewMilId('');
    setNewNameAm('');
    setNewNameEn('');
    setNewNatId('');
    setNewInterruptedDays('0');
    setNewPositionId(undefined);
    setNewPositionCode(undefined);
    setNewPositionAm('');
    setNewPositionEn('');
    setNewLocation(EMPTY_PERSONNEL_LOCATION);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    const unit = state.orgUnits.find((u) => u.id === editingMember.unitId);
    const fullPlaceAm = [
      editingMember.kebeleAm,
      editingMember.woredaAm,
      editingMember.zoneAm,
      editingMember.regionAm,
    ]
      .filter(Boolean)
      .join('፣ ');
    const fullPlaceEn = [
      editingMember.kebeleEn,
      editingMember.woredaEn,
      editingMember.zoneEn,
      editingMember.regionEn,
    ]
      .filter(Boolean)
      .join(', ');
    const res = updatePersonnelRecord(editingMember.id, {
      fullNameAm: editingMember.fullNameAm,
      fullNameEn: editingMember.fullNameEn,
      birthDate: editingMember.birthDate,
      rankCode: editingMember.rankCode,
      rankAm: editingMember.rankAm,
      rankEn: editingMember.rankEn,
      positionId: editingMember.positionId,
      jobTitleCode: editingMember.jobTitleCode,
      positionAm: editingMember.positionAm,
      positionEn: editingMember.positionEn,
      unitId: editingMember.unitId,
      unitNameAm: unit ? unit.nameAm : editingMember.unitNameAm,
      unitNameEn: unit ? unit.nameEn : editingMember.unitNameEn,
      phone: editingMember.phone,
      bankAccount: editingMember.bankAccount,
      educationAm: editingMember.educationAm,
      clearanceLevel: editingMember.clearanceLevel,
      status: editingMember.status,
      regionAm: editingMember.regionAm,
      regionEn: editingMember.regionEn,
      zoneAm: editingMember.zoneAm,
      zoneEn: editingMember.zoneEn,
      woredaAm: editingMember.woredaAm,
      woredaEn: editingMember.woredaEn,
      kebeleAm: editingMember.kebeleAm,
      kebeleEn: editingMember.kebeleEn,
      birthPlaceAm: fullPlaceAm || editingMember.birthPlaceAm,
      birthPlaceEn: fullPlaceEn || editingMember.birthPlaceEn,
      baseSalaryETB: Number(editingMember.baseSalaryETB),
      dutyAllowanceETB: Number(editingMember.dutyAllowanceETB),
      currentRankDate: editingMember.currentRankDate || editingMember.oathDate || editingMember.serviceStartDate,
      oathDate: editingMember.oathDate || editingMember.serviceStartDate,
      serviceStartDate: editingMember.serviceStartDate || editingMember.oathDate,
      interruptedServiceDays: Math.max(0, Math.round(Number(editingMember.interruptedServiceDays) || 0)),
    });
    if (!res.ok) {
      setEditFormError(res.error ?? t(lang, 'ምደባው ተከልክሏል', 'Assignment blocked'));
      return;
    }
    setEditFormError(null);
    setEditingMember(null);
  };

  const personnelReport = {
    filePrefix: 'ENDF-Personnel-Master',
    titleAm: 'የአባላት ዋና መረጃ ሪፖርት',
    titleEn: 'Personnel Master Data Registry Report',
    subtitleAm:
      rankSortDir === 'desc'
        ? 'በማዕረግ ኦርደር የተደረደረ (ከትልቁ ማዕረግ ወደ ታች · ጄነራል → ወታደር)'
        : 'በማዕረግ ኦርደር የተደረደረ (ከትንሹ ማዕረግ ወደ ላይ · ወታደር → ጄነራል)',
    subtitleEn:
      rankSortDir === 'desc'
        ? 'Ordered by Military Rank Hierarchy (Highest to Lowest)'
        : 'Ordered by Military Rank Hierarchy (Lowest to Highest)',
    headers: [
      t(lang, 'ወታደራዊ ቁጥር', 'Military ID'),
      t(lang, 'ሙሉ ስም', 'Full Name'),
      t(lang, 'ማዕረግ', 'Rank'),
      t(lang, 'የትውልድ ዘመን', 'Birth Date'),
      t(lang, 'የቅጥር ዘመን', 'Hire Date'),
      t(lang, 'አሁን የያዘውን ማዕረግ ያገኘበት ቀን', 'Date Current Rank Attained'),
      t(lang, 'ዕዝ / ክፍል', 'Unit'),
      t(lang, 'የስራ መደብ', 'Position'),
      t(lang, 'ሚስጥር ደረጃ', 'Clearance'),
      t(lang, 'ሁኔታ', 'Status'),
    ],
    rows: filtered.map((p) => [
      p.militaryId,
      lang === 'am' ? p.fullNameAm : p.fullNameEn,
      lang === 'am' ? p.rankAm : p.rankEn,
      formatDualDate(p.birthDate, lang),
      formatDualDate(p.oathDate || p.serviceStartDate, lang),
      p.currentRankDate ? formatDualDate(p.currentRankDate, lang) : '—',
      lang === 'am' ? p.unitNameAm : p.unitNameEn,
      lang === 'am' ? p.positionAm : p.positionEn,
      p.clearanceLevel,
      p.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="01"
        titleAm="የአባላት ዋና መረጃ (Personnel Master Data)"
        titleEn="Personnel Master Data"
        subtitleAm="ሙሉ CRUD (መመዝገብ፣ ማየት፣ ማስተካከል፣ መሰረዝ)፣ ባዮሜትሪክ፣ ፋይዳ መታወቂያ፣ የመረጃ ለውጥ ታሪክ እና የPDF/Word/Excel ሪፖርት።"
        subtitleEn="Full personnel CRUD lifecycle with duplicate prevention, biometric/Fayda ID, field change history, and PDF/Word/Excel export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={personnelReport} lang={lang} onExported={showToast} />
            <button
              type="button"
              onClick={() => setShowOracleImport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5 text-[#1B4332]" />
              <span>{t(lang, 'ከOracle 10g አስገባ', 'Import Oracle 10g')}</span>
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setShowCreate((v) => {
                  const nextOpen = !v;
                  if (nextOpen && (!newMilId.trim() || isPersonIdTaken(state, newMilId.trim()))) {
                    setNewMilId(
                      generatePermanentMilitaryId({
                        existingMilitaryIds: collectUsedPersonIds(state),
                        entryDateIso: newOathDate,
                      })
                    );
                  }
                  return nextOpen;
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ አባል መዝግብ', 'Register Personnel')}</span>
            </button>
          </div>
        }
      />

      {showCreate && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, 'አዲስ የአባል ዋና መዝገብ መፍጠሪያ (ከተባዛ መዝገብ ማረጋገጫ ጋር)', 'New Personnel Master Record')}
            </h3>
            <button type="button" onClick={() => setShowCreate(false)} className="text-slate-500 hover:text-slate-900">
              <X className="h-4 w-4" />
            </button>
          </div>
          {formError && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  {t(lang, 'ልዩ ወታደራዊ ቁጥር *', 'Military ID *')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setNewMilId(
                      generatePermanentMilitaryId({
                        existingMilitaryIds: collectUsedPersonIds(state),
                        entryDateIso: newOathDate,
                      })
                    );
                    setFormError(null);
                  }}
                  className="text-[11px] font-medium text-[#1B4332] hover:underline"
                >
                  {t(lang, 'ልዩ ቁጥር ፍጠር', 'Auto ID')}
                </button>
              </div>
              <input
                value={newMilId}
                onChange={(e) => {
                  setNewMilId(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="00000119"
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              {newMilId.trim() && isPersonIdTaken(state, newMilId.trim()) && (
                <p className="mt-1 text-[11px] font-medium text-red-700">
                  {t(
                    lang,
                    'ይህ መለያ ቁጥር ቀድሞ ለሌላ ሰው ተሰጥቷል — መደጋገም አይቻልም',
                    'This ID was already issued to another person — cannot be reused'
                  )}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'ሙሉ ስም (አማርኛ) *', 'Full Name (Amharic) *')}
              </label>
              <input
                value={newNameAm}
                onChange={(e) => setNewNameAm(e.target.value)}
                placeholder="መቶ አለቃ አበበ ከበደ"
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'ሙሉ ስም (English)', 'Full Name (English)')}
              </label>
              <input
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder="1st Lt. Abebe Kebede"
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'ብሔራዊ መታወቂያ (ፋይዳ) *', 'Fayda National ID *')}
              </label>
              <input
                value={newNatId}
                onChange={(e) => setNewNatId(e.target.value)}
                placeholder="FIN-4490-2019-1120"
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t(lang, 'ማዕረግ (በጡረታ ህግ መሰረት)', 'Rank (Retirement Age)')}</label>
              <select
                value={
                  ENDF_SPECIALIST_MOS_RANKS.some((s) => s.labelAm === newRankAm)
                    ? `SPEC:${newRankAm}`
                    : newRankCode
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('SPEC:')) {
                    const spec = ENDF_SPECIALIST_MOS_RANKS.find((s) => `SPEC:${s.labelAm}` === val);
                    if (spec) {
                      setNewRankCode(spec.retirementCode);
                      setNewRankAm(spec.labelAm);
                      setNewRankEn(spec.labelEn);
                      if (formError) setFormError(null);
                    }
                    return;
                  }
                  const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === val);
                  if (rule) {
                    setNewRankCode(rule.code);
                    setNewRankAm(rule.fullAm);
                    setNewRankEn(rule.rankEn);
                    if (formError) setFormError(null);
                  }
                }}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn} · {r.retirementAge} {t(lang, 'ዓመት', 'yrs')}
                  </option>
                ))}
                <optgroup label={t(lang, 'ባሻ እና ዋረንት ኦፊሰር ማዕረጎች (MOS)', 'Basha & Warrant Officer Ranks (MOS)')}>
                  {ENDF_SPECIALIST_MOS_RANKS.map((s) => (
                    <option key={s.labelAm} value={`SPEC:${s.labelAm}`}>
                      {lang === 'am' ? s.labelAm : s.labelEn}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t(lang, 'የባንክ ሂሳብ', 'Bank Account')}</label>
              <input
                value={newBank}
                onChange={(e) => setNewBank(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t(lang, 'ስልክ ቁጥር', 'Phone')}</label>
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{t(lang, 'የሚስጥር ደረጃ', 'Clearance Level')}</label>
              <select
                value={newClearance}
                onChange={(e) => setNewClearance(e.target.value as ClearanceLevel)}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Restricted">Restricted</option>
                <option value="Confidential">Confidential</option>
                <option value="Secret">Secret</option>
                <option value="Top Secret">Top Secret</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'የትውልድ ዘመን (በኢትዮጵያ ቀን)', 'Date of Birth (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={newBirthDate} onChangeIso={setNewBirthDate} lang={lang} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'ቃለ መሃላ የፈረመበት ቀን (የቅጥር ዘመን · በኢትዮጵያ ቀን)', 'Oath / Hire Date (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={newOathDate} onChangeIso={setNewOathDate} lang={lang} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'አሁን የያዘውን ማዕረግ ያገኘበት ቀን (በኢትዮጵያ ቀን)', 'Date Current Rank Attained (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={newCurrentRankDate} onChangeIso={setNewCurrentRankDate} lang={lang} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t(lang, 'አገልግሎት የቆረጠበት ቀን (ቀናት · 7/10)', 'Interrupted Service (Days · 7/10)')}
              </label>
              <input
                type="number"
                min={0}
                value={newInterruptedDays}
                onChange={(e) => setNewInterruptedDays(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <OrgBilletSelector
            orgUnits={state.orgUnits}
            orgPositions={state.orgPositions ?? []}
            personnel={state.personnel}
            lang={lang}
            unitId={newUnitId}
            positionId={newPositionId}
            positionTitleAm={newPositionAm}
            candidateRank={{ rankCode: newRankCode, rankAm: newRankAm, rankEn: newRankEn }}
            onChange={(next) => {
              setNewUnitId(next.unitId);
              setNewPositionId(next.positionId);
              setNewPositionCode(next.positionCode);
              setNewPositionAm(next.positionAm);
              setNewPositionEn(next.positionEn);
              if (formError) setFormError(null);
            }}
          />
          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              {t(lang, 'አድራሻ / የምልመላ ክልል (ክልል → ዞን → ወረዳ → ቀበሌ)', 'Administrative Location (Region → Zone → Woreda → Kebele)')}
            </div>
            <LocationSelector
              lang={lang}
              required
              value={newLocation}
              onChange={(loc) => {
                setNewLocation(loc);
                if (formError) setFormError(null);
              }}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-white">
              {t(lang, 'አረጋግጥ እና መዝግብ', 'Validate & Save')}
            </button>
          </div>
        </form>
      )}

      {/* Full Edit Member Form */}
      {editingMember && (
        <form onSubmit={handleSaveEdit} className="border border-slate-300 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, `መረጃ ማስተካከያ: ${editingMember.militaryId}`, `Edit Personnel: ${editingMember.militaryId}`)}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingMember(null);
                setEditFormError(null);
              }}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {editFormError && (
            <div className="border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
              <span>{editFormError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ሙሉ ስም (አማርኛ)', 'Name (AM)')}</label>
              <input
                value={editingMember.fullNameAm}
                onChange={(e) => setEditingMember({ ...editingMember, fullNameAm: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ሙሉ ስም (English)', 'Name (EN)')}</label>
              <input
                value={editingMember.fullNameEn}
                onChange={(e) => setEditingMember({ ...editingMember, fullNameEn: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ማዕረግ (በጡረታ ህግ መሰረት)', 'Rank (Retirement Age)')}</label>
              <select
                value={(() => {
                  const spec = resolveOrgRankSpec({
                    rankAm: editingMember.rankAm,
                    rankEn: editingMember.rankEn,
                    rankCode: editingMember.rankCode,
                  });
                  if (spec && ENDF_SPECIALIST_MOS_RANKS.some((s) => s.labelAm === spec.labelAm)) {
                    return `SPEC:${spec.labelAm}`;
                  }
                  return resolveRankRetirementRule(
                    editingMember.rankAm,
                    editingMember.rankEn,
                    editingMember.rankCode
                  ).code;
                })()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('SPEC:')) {
                    const spec = ENDF_SPECIALIST_MOS_RANKS.find((s) => `SPEC:${s.labelAm}` === val);
                    if (spec) {
                      setEditingMember({
                        ...editingMember,
                        rankCode: spec.retirementCode,
                        rankAm: spec.labelAm,
                        rankEn: spec.labelEn,
                      });
                      setEditFormError(null);
                    }
                    return;
                  }
                  const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === val);
                  if (rule) {
                    setEditingMember({
                      ...editingMember,
                      rankCode: rule.code,
                      rankAm: rule.fullAm,
                      rankEn: rule.rankEn,
                    });
                    setEditFormError(null);
                  }
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn} · {r.retirementAge} {t(lang, 'ዓመት', 'yrs')}
                  </option>
                ))}
                <optgroup label={t(lang, 'ባሻ እና ዋረንት ኦፊሰር ማዕረጎች (MOS)', 'Basha & Warrant Officer Ranks (MOS)')}>
                  {ENDF_SPECIALIST_MOS_RANKS.map((s) => (
                    <option key={s.labelAm} value={`SPEC:${s.labelAm}`}>
                      {lang === 'am' ? s.labelAm : s.labelEn}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ሁኔታ', 'Status')}</label>
              <select
                value={editingMember.status}
                onChange={(e) => {
                  setEditingMember({ ...editingMember, status: e.target.value as PersonnelRecord['status'] });
                  setEditFormError(null);
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="Active">Active</option>
                <option value="Deployed">Deployed</option>
                <option value="Training">Training</option>
                <option value="On Leave">On Leave</option>
                <option value="Retired">Retired</option>
                <option value="Discharged">Discharged</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'መሰረታዊ ደመወዝ (ETB)', 'Base Salary')}</label>
              <input
                type="number"
                value={editingMember.baseSalaryETB}
                onChange={(e) => setEditingMember({ ...editingMember, baseSalaryETB: Number(e.target.value) })}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የግዳጅ አበል (ETB)', 'Duty Allowance')}</label>
              <input
                type="number"
                value={editingMember.dutyAllowanceETB}
                onChange={(e) => setEditingMember({ ...editingMember, dutyAllowanceETB: Number(e.target.value) })}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የትውልድ ዘመን (በኢትዮጵያ ቀን)', 'Date of Birth (Ethiopian Calendar)')}</label>
              <EthiopianDateInput
                valueIso={editingMember.birthDate}
                onChangeIso={(iso) =>
                  setEditingMember({
                    ...editingMember,
                    birthDate: iso,
                  })
                }
                lang={lang}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ቃለ መሃላ የፈረመበት ቀን (በኢትዮጵያ ቀን)', 'Oath Signing Date (Ethiopian Calendar)')}</label>
              <EthiopianDateInput
                valueIso={editingMember.oathDate || editingMember.serviceStartDate}
                onChangeIso={(iso) =>
                  setEditingMember({
                    ...editingMember,
                    oathDate: iso,
                    serviceStartDate: iso,
                  })
                }
                lang={lang}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'አሁን ያለበትን ማዕረግ ያገኘበት ቀን (በኢትዮጵያ ቀን)', 'Current Rank Attained Date (Ethiopian Calendar)')}</label>
              <EthiopianDateInput
                valueIso={editingMember.currentRankDate || editingMember.oathDate || editingMember.serviceStartDate}
                onChangeIso={(iso) =>
                  setEditingMember({
                    ...editingMember,
                    currentRankDate: iso,
                  })
                }
                lang={lang}
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የተቋረጠ አገልግሎት (ቀናት · 7/10)', 'Interrupted Days (7/10 Break)')}
              </label>
              <input
                type="number"
                min={0}
                value={editingMember.interruptedServiceDays ?? 0}
                onChange={(e) =>
                  setEditingMember({
                    ...editingMember,
                    interruptedServiceDays: Math.max(0, Math.round(Number(e.target.value) || 0)),
                  })
                }
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
          </div>
          <OrgBilletSelector
            orgUnits={state.orgUnits}
            orgPositions={state.orgPositions ?? []}
            personnel={state.personnel}
            lang={lang}
            unitId={editingMember.unitId}
            positionId={editingMember.positionId}
            positionTitleAm={editingMember.positionAm}
            excludePersonnelId={editingMember.id}
            candidateRank={{
              rankCode: editingMember.rankCode,
              rankAm: editingMember.rankAm,
              rankEn: editingMember.rankEn,
            }}
            onChange={(next) => {
              const targetUnit = state.orgUnits.find((u) => u.id === next.unitId);
              setEditingMember({
                ...editingMember,
                unitId: next.unitId,
                unitNameAm: targetUnit?.nameAm ?? editingMember.unitNameAm,
                unitNameEn: targetUnit?.nameEn ?? editingMember.unitNameEn,
                positionId: next.positionId,
                jobTitleCode: next.positionCode,
                positionAm: next.positionAm,
                positionEn: next.positionEn,
              });
              setEditFormError(null);
            }}
            onVacate={() => {
              vacatePersonnelBillet(editingMember.id);
              setEditingMember({
                ...editingMember,
                positionId: undefined,
                jobTitleCode: undefined,
                positionAm: 'ከመደብ የተነሳ (ክፍት)',
                positionEn: 'Vacated / Awaiting Assignment',
              });
              setEditFormError(null);
            }}
          />
          <div className="border-t border-slate-200 pt-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              {t(lang, 'አድራሻ (ክልል → ዞን → ወረዳ → ቀበሌ)', 'Location (Region → Zone → Woreda → Kebele)')}
            </div>
            <LocationSelector
              lang={lang}
              value={{
                regionAm: editingMember.regionAm,
                regionEn: editingMember.regionEn,
                zoneAm: editingMember.zoneAm ?? '',
                zoneEn: editingMember.zoneEn ?? '',
                woredaAm: editingMember.woredaAm ?? '',
                woredaEn: editingMember.woredaEn ?? '',
                kebeleAm: editingMember.kebeleAm ?? '',
                kebeleEn: editingMember.kebeleEn ?? '',
              }}
              onChange={(loc) => setEditingMember({ ...editingMember, ...loc })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingMember(null)} className="px-4 py-2 text-xs border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-xs bg-[#1B4332] text-white">
              {t(lang, 'ለውጦችን አስቀምጥ', 'Save Changes')}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'በወታደራዊ ቁጥር፣ ስም ወይም ፋይዳ ፈልግ...', 'Search by Military ID, name, or Fayda ID...')}
            className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={rankSortDir}
            onChange={(e) => setRankSortDir(e.target.value as RankSortDirection)}
            aria-label={t(lang, 'የማዕረግ ቅደም ተከተል', 'Rank Order')}
            className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="desc">{t(lang, 'በማዕረግ ኦርደር (ጄነራል → ወታደር)', 'Rank Order (High → Low)')}</option>
            <option value="asc">{t(lang, 'በማዕረግ ኦርደር (ወታደር → ጄነራል)', 'Rank Order (Low → High)')}</option>
          </select>
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 overflow-x-auto">
            {['ALL', 'Active', 'Deployed', 'Training', 'Retired'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? t(lang, 'ሁሉም', 'All') : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">{t(lang, 'መለያ', 'Mil. ID')}</th>
                <th className="py-2.5 px-4">{t(lang, 'አባል', 'Member')}</th>
                <th className="py-2.5 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
                <th className="py-2.5 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map((p) => {
                const isSelected = selected?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => {
                      setSelectedId(p.id);
                      setEditingPhone(null);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-950/[0.04]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
                      <div>{p.militaryId}</div>
                      {p.previousTempId && (
                        <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                          {t(lang, 'ታሪክ', 'Prev')}: {p.previousTempId}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <PortraitAvatar src={p.photoUrl} alt={p.fullNameEn} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                          </div>
                          <div className="text-xs text-slate-500">
                            {lang === 'am' ? p.rankAm : p.rankEn} · {lang === 'am' ? p.unitNameAm : p.unitNameEn}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                            {t(lang, 'ውልደት', 'DOB')}: {formatDualDate(p.birthDate, lang)} ·{' '}
                            {t(lang, 'ቅጥር', 'Hire')}: {formatDualDate(p.oathDate || p.serviceStartDate, lang)} ·{' '}
                            {t(lang, 'አሁን የያዘው ማዕረግ ቀን', 'Current Rank Date')}:{' '}
                            {p.currentRankDate ? formatDualDate(p.currentRankDate, lang) : '—'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText
                        tone={
                          p.status === 'Active'
                            ? 'success'
                            : p.status === 'Deployed' || p.status === 'Training'
                            ? 'warning'
                            : 'neutral'
                        }
                        label={p.status}
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {confirmDeleteId === p.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              deletePersonnel(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 text-[11px] bg-red-700 text-white"
                          >
                            {t(lang, 'አረጋግጥ', 'Confirm')}
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] border border-slate-300"
                          >
                            {t(lang, 'ተው', 'No')}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setEditingMember(p)}
                            className="p-1.5 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            title={t(lang, 'አስተካክል', 'Edit')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"
                            title={t(lang, 'ሰርዝ', 'Delete')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                    {t(lang, 'ተዛማጅ የአባል መረጃ አልተገኘም', 'No matching personnel records found')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Detailed Dossier Panel */}
        <div className="lg:col-span-5 border border-slate-200 bg-white p-6 space-y-5">
          {selected ? (
            <>
              <div className="flex items-start gap-4 border-b border-slate-200 pb-5">
                <PortraitAvatar src={selected.photoUrl} alt={selected.fullNameEn} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {selected.militaryId} · {selected.clearanceLevel}
                  </div>
                  {selected.previousTempId && (
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                      {t(lang, 'የቀድሞ ጊዛዊ መለያ (ታሪክ)', 'Prev. Temp ID (History)')}: {selected.previousTempId}
                    </div>
                  )}
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    {lang === 'am' ? selected.fullNameAm : selected.fullNameEn}
                  </h3>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {selected.jobTitleCode && (
                      <span className="font-mono text-slate-500 mr-1.5">[{selected.jobTitleCode}]</span>
                    )}
                    {lang === 'am' ? selected.positionAm : selected.positionEn}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {lang === 'am' ? selected.commandAm : selected.commandEn} ·{' '}
                      {t(lang, `ብቃት ${selected.fitnessCategory}`, `Fitness ${selected.fitnessCategory}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openMemberCredentials(selected.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border border-[#1B4332]/40 bg-emerald-950/[0.04] text-[#1B4332] hover:bg-emerald-950/10 whitespace-nowrap"
                    >
                      <CreditCard className="h-3 w-3" />
                      <span>{t(lang, 'መታወቂያ / መንጃ ፍቃድ', 'ID & Driving License')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-slate-500">{t(lang, 'የትውልድ ቀን እና አድራሻ', 'Birth Date & Location')}</dt>
                  <dd className="mt-0.5 font-medium text-slate-900 font-mono tabular-nums">
                    {formatDualDate(selected.birthDate, lang)}
                  </dd>
                  <dd className="text-slate-600">{lang === 'am' ? selected.birthPlaceAm : selected.birthPlaceEn}</dd>
                  {(selected.zoneAm || selected.woredaAm || selected.kebeleAm) && (
                    <dd className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'am'
                        ? [selected.regionAm, selected.zoneAm, selected.woredaAm, selected.kebeleAm].filter(Boolean).join(' · ')
                        : [selected.regionEn, selected.zoneEn, selected.woredaEn, selected.kebeleEn].filter(Boolean).join(' · ')}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-slate-500">{t(lang, 'ብሔራዊ መታወቂያ (ፋይዳ) እና ባንክ', 'Fayda ID & Bank')}</dt>
                  <dd className="mt-0.5 font-medium font-mono text-slate-900">{selected.nationalId}</dd>
                  <dd className="font-mono text-slate-600">{selected.bankAccount}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t(lang, 'ትምህርት እና ሙያ', 'Education & Specialty')}</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {lang === 'am' ? selected.educationAm : selected.educationEn}
                  </dd>
                  <dd className="text-slate-600">{lang === 'am' ? selected.professionAm : selected.professionEn}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t(lang, 'ስልክ ቁጥር', 'Phone')}</dt>
                  {editingPhone !== null ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        value={editingPhone}
                        onChange={(e) => setEditingPhone(e.target.value)}
                        className="w-full border border-slate-300 px-2 py-1 text-xs font-mono"
                      />
                      <button
                        onClick={() => {
                          updatePersonnelField(selected.id, 'phone', t(lang, 'ስልክ ቁጥር', 'Phone'), editingPhone);
                          setEditingPhone(null);
                        }}
                        className="p-1 bg-[#1B4332] text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <dd className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono font-medium text-slate-900">{selected.phone}</span>
                      <button
                        onClick={() => setEditingPhone(selected.phone)}
                        className="text-[11px] text-[#1B4332] hover:underline"
                      >
                        {t(lang, 'ቀይር', 'Edit')}
                      </button>
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-slate-500">{t(lang, 'ደመወዝ እና አበል', 'Base Pay & Allowance')}</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    {formatETB(selected.baseSalaryETB)} + {formatETB(selected.dutyAllowanceETB)}
                    {selected.erken ? ` · ${t(lang, 'ዕርከን', 'Erken')}: ${selected.erken}` : ''}
                  </dd>
                </div>
                {(selected.referenceNo ||
                  selected.armyType ||
                  selected.pensionCode ||
                  selected.maritalStatus ||
                  selected.nationId ||
                  selected.remark) && (
                  <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                    <dt className="text-slate-500">
                      {t(lang, 'የOracle 10g የቅጥር ውል መረጃ (Contract & Reference)', 'Contract & Oracle Record Metadata')}
                    </dt>
                    <dd className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-700 font-mono">
                      {selected.referenceNo && (
                        <div>
                          {t(lang, 'ማጣቀሻ', 'Ref No')}: {selected.referenceNo}
                          {selected.referenceDate ? ` (${formatDualDate(selected.referenceDate, lang)})` : ''}
                        </div>
                      )}
                      {selected.armyType && (
                        <div>{t(lang, 'የሰራዊት ዓይነት', 'Army Type')}: {selected.armyType}</div>
                      )}
                      {selected.pensionCode && (
                        <div>{t(lang, 'ጡረታ ኮድ', 'Pension Code')}: {selected.pensionCode}</div>
                      )}
                      {selected.maritalStatus && (
                        <div>{t(lang, 'ጋብቻ', 'Marital')}: {selected.maritalStatus}</div>
                      )}
                      {selected.nationId && (
                        <div>{t(lang, 'NATION_ID', 'Nation ID')}: {selected.nationId}</div>
                      )}
                      {selected.educationType && (
                        <div>{t(lang, 'ትምህርት ዓይነት', 'Edu Type')}: {selected.educationType}</div>
                      )}
                      {selected.remark && (
                        <div className="col-span-2 text-slate-600 font-sans">
                          {t(lang, 'ምርመራ (Remark)', 'Remark')}: {selected.remark}
                        </div>
                      )}
                    </dd>
                  </div>
                )}
                {(() => {
                  const sp = calculateMilitaryServicePayment({
                    monthlySalary: selected.baseSalaryETB,
                    oathDateIso: selected.oathDate || selected.serviceStartDate,
                  });
                  const stat = calculateStatutoryRetirement({
                    birthDateIso: selected.birthDate,
                    oathDateIso: selected.oathDate || selected.serviceStartDate,
                    rankCode: selected.rankCode,
                    rankAm: selected.rankAm,
                    rankEn: selected.rankEn,
                    baseSalaryETB: selected.baseSalaryETB,
                  });
                  const tenure = calculateRankTenureEligibility({
                    rankCode: selected.rankCode,
                    rankAm: selected.rankAm,
                    rankEn: selected.rankEn,
                    rankStartDateIso: selected.currentRankDate || selected.serviceStartDate,
                    appraisalScore: selected.latestAppraisalScore,
                    status: selected.status,
                  });
                  const sevenTen = calculateSevenTenContractPay({
                    monthlySalary: selected.baseSalaryETB,
                    oathDateIso: selected.oathDate || selected.serviceStartDate,
                    rankCode: selected.rankCode,
                    rankAm: selected.rankAm,
                    rankEn: selected.rankEn,
                    interruptedDays: selected.interruptedServiceDays,
                    serviceBreakPeriods: selected.serviceBreakPeriods,
                  });
                  return (
                    <>
                      <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                        <dt className="text-slate-500">
                          {tenure.tenureRule
                            ? t(
                                lang,
                                `የማዕረግ መቆያ ጊዜ (${tenure.tenureRule.fromShortAm} → ${tenure.tenureRule.toShortAm} · ${tenure.tenureRule.requiredYears} ዓመት)`,
                                `Rank Time-in-Grade (${tenure.tenureRule.fromEn} → ${tenure.tenureRule.toEn} · ${tenure.tenureRule.requiredYears} yrs)`
                              )
                            : t(lang, 'የአሁኑ ማዕረግ እና የቆይታ ጊዜ', 'Current Rank & Tenure')}
                        </dt>
                        <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                          {t(lang, 'ማዕረጉን ያገኘበት ቀን', 'Rank Date')}:{' '}
                          {lang === 'am' ? tenure.rankStartEcLabelAm : tenure.rankStartEcLabelEn} ·{' '}
                          {t(lang, 'ቆይታ', 'Elapsed')}: {tenure.elapsed.years}
                          {t(lang, 'ዓ', 'y')} {tenure.elapsed.months}
                          {t(lang, 'ወ', 'm')} {tenure.elapsed.days}
                          {t(lang, 'ቀ', 'd')}
                        </dd>
                        {tenure.tenureRule && tenure.eligibleEcLabelAm && (
                          <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
                            {tenure.isTenureMet ? (
                              <span className="text-[#1B4332]">
                                {t(
                                  lang,
                                  `የመቆያ ጊዜውን ሞልቷል (ብቁ ከሆነበት ቀን: ${tenure.eligibleEcLabelAm})`,
                                  `Time-in-Grade Met (Eligible since ${tenure.eligibleEcLabelEn})`
                                )}
                              </span>
                            ) : tenure.remaining ? (
                              <span className="text-amber-700">
                                {t(
                                  lang,
                                  `ለቀጣይ እድገት ቀሪ ${tenure.remaining.years}ዓ ${tenure.remaining.months}ወ ${tenure.remaining.days}ቀ (ብቁ ቀን: ${tenure.eligibleEcLabelAm})`,
                                  `${tenure.remaining.years}y ${tenure.remaining.months}m ${tenure.remaining.days}d left (Eligible: ${tenure.eligibleEcLabelEn})`
                                )}
                              </span>
                            ) : null}
                          </dd>
                        )}
                      </div>
                      <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                        <dt className="text-slate-500">
                          {t(
                            lang,
                            `በመከላከያ የጡረታ ህግ መሰረት ጡረታ (${stat.rule.shortAm} → ${stat.rule.retirementAge} ዓመት)`,
                            `ENDF Statutory Retirement (${stat.rule.rankEn} → ${stat.rule.retirementAge} yrs)`
                          )}
                        </dt>
                        <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                          {t(lang, 'የአሁን ዕድሜ', 'Current Age')}: {stat.currentAge.years}
                          {t(lang, 'ዓ', 'y')} {stat.currentAge.months}
                          {t(lang, 'ወ', 'm')} {stat.currentAge.days}
                          {t(lang, 'ቀ', 'd')} · {t(lang, 'የጡረታ ቀን', 'Retires')}:{' '}
                          {lang === 'am' ? stat.retirementEcLabelAm : stat.retirementEcLabelEn}
                        </dd>
                        <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
                          {stat.isDueOrOverdue ? (
                            <span className="text-red-700">
                              {t(
                                lang,
                                `የጡረታ ዕድሜው ደርሷል (+${stat.overdue.years}ዓ ${stat.overdue.months}ወ) · የሚገመት ጡረታ: ${formatETB(stat.estimatedMonthlyPensionETB)}`,
                                `Retirement Due (+${stat.overdue.years}y ${stat.overdue.months}m) · Est. Pension: ${formatETB(stat.estimatedMonthlyPensionETB)}`
                              )}
                            </span>
                          ) : (
                            <span className="text-[#1B4332]">
                              {t(
                                lang,
                                `ቀሪ ዘመን: ${stat.remaining.years}ዓ ${stat.remaining.months}ወ ${stat.remaining.days}ቀ · የሚገመት ጡረታ: ${formatETB(stat.estimatedMonthlyPensionETB)}`,
                                `Remaining: ${stat.remaining.years}y ${stat.remaining.months}m ${stat.remaining.days}d · Est. Pension: ${formatETB(stat.estimatedMonthlyPensionETB)}`
                              )}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                        <dt className="text-slate-500">
                          {t(
                            lang,
                            `ቃለ መሃላ ቀን እና የ${sp.fiscalYearEc} በጀት ዓመት የሰራዊት አገልግሎት ክፍያ`,
                            `Oath Date & FY ${sp.fiscalYearEc} Service Payment`
                          )}
                        </dt>
                        <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                          {lang === 'am' ? sp.oathDateEcLabelAm : sp.oathDateEcLabelEn} · {sp.completedYears} {t(lang, 'ዓመት', 'yr')} {sp.remainingMonths} {t(lang, 'ወር', 'mo')} {sp.remainingDays} {t(lang, 'ቀን', 'd')} ({sp.exactYears.toFixed(4)} {t(lang, 'ዓመት እስከ ሰኔ 30', 'yrs as of Sene 30')})
                        </dd>
                        <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
                          {sp.eligible && sp.tier ? (
                            <span className="text-[#1B4332]">
                              {formatETB(sp.totalServicePayment)} ({lang === 'am' ? sp.tier.multiplierLabelAm : sp.tier.multiplierLabelEn} × {t(lang, 'የተጣራ', 'Net')} {formatETB(sp.netMonthlySalary)} | {t(lang, 'ግብር', 'Tax')} -{formatETB(sp.monthlyIncomeTax)})
                            </span>
                          ) : sp.nextEligibleFiscalYearEc && sp.nextTier ? (
                            <span className="text-amber-700">
                              {t(
                                lang,
                                `በ${sp.fiscalYearEc} ዓ.ም 0 ETB — ወደ ${sp.nextEligibleFiscalYearEc} በጀት ዓመት (${sp.nextTier.minYears} ዓመት / ${sp.nextTier.multiplierLabelAm}) ይተላለፋል`,
                                `0 ETB in FY ${sp.fiscalYearEc} — carries to FY ${sp.nextEligibleFiscalYearEc} (${sp.nextTier.minYears} yrs / ${sp.nextTier.multiplierLabelEn})`
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              {t(lang, 'ከ40.9999 ዓመት በላይ', 'Past 40.9999 yrs')}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                        <dt className="text-slate-500">
                          {t(lang, 'የ7/10 ፊርማ ውል (ወታደር 7ዓ / መኮንን 10ዓ)', '7/10 Contract Status (Soldier 7y / Officer 10y)')}
                        </dt>
                        <dd className="mt-0.5 font-mono text-slate-900 tabular-nums">
                          {lang === 'am' ? sevenTen.trackLabelAm : sevenTen.trackLabelEn} · {t(lang, 'የተጣራ', 'Net')}:{' '}
                          {sevenTen.netYears}{t(lang, 'ዓ', 'y')} {sevenTen.netMonths}{t(lang, 'ወ', 'm')} {sevenTen.netDaysRem}{t(lang, 'ቀ', 'd')}
                          {sevenTen.hadInterruption
                            ? ` (${t(lang, 'የተቆረጠ', 'Break')}: -${sevenTen.interruptedDays}${t(lang, 'ቀ', 'd')})`
                            : ` (${t(lang, 'ምንም ያልተቆራረጠ', 'Uninterrupted')})`}
                        </dd>
                        <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
                          {sevenTen.eligible ? (
                            <span className="text-[#1B4332]">
                              {formatETB(sevenTen.totalPayout)} ({sevenTen.payoutMonths} {t(lang, 'ወር', 'mos')} × {t(lang, 'የተጣራ', 'Net')} {formatETB(sevenTen.netMonthlySalary)} | {t(lang, 'ግብር', 'Tax')} -{formatETB(sevenTen.totalIncomeTaxDeducted)})
                            </span>
                          ) : (
                            <span className="text-amber-700">
                              {t(
                                lang,
                                `የ${sevenTen.requiredYears} ዓመት ውል ገና አልሞላም (መሙያ ቀን: ${sevenTen.targetCompletionEcLabelAm})`,
                                `Pending ${sevenTen.requiredYears}-Yr Contract (Target: ${sevenTen.targetCompletionEcLabelEn})`
                              )}
                            </span>
                          )}
                        </dd>
                      </div>
                    </>
                  );
                })()}
              </dl>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    {t(lang, 'ባዮሜትሪክ / የጣት አሻራ መለያ', 'Biometric Identity Hash')}
                  </span>
                  <span className="text-slate-500">{selected.biometricStatus}</span>
                </div>
                <div className="mt-1.5 font-mono text-xs bg-slate-50 border border-slate-200 px-3 py-2 text-slate-700">
                  {canViewBiometric
                    ? selected.biometricHash
                    : t(lang, '•••••••••••• (Secret ደረጃ ያስፈልጋል)', '•••••••••••• (Secret clearance required)')}
                </div>
              </div>

              {(() => {
                const memberHeirs = state.dependentCare.filter((d) => d.personnelId === selected.id);
                const totalShare =
                  Math.round(memberHeirs.reduce((sum, h) => sum + (h.sharePercent ?? 0), 0) * 100) / 100;
                const heirReport = {
                  filePrefix: `ENDF-Heirs-${selected.militaryId}`,
                  titleAm: `የግለሰብ ወራሽ ቤተሰብ 100% ሪፖርት — ${selected.fullNameAm}`,
                  titleEn: `Individual Heir Family Report — ${selected.fullNameEn}`,
                  subtitleAm: `መለያ: ${selected.militaryId} | ማዕረግ: ${selected.rankAm} | ጠቅላላ ድርሻ: ${totalShare}%`,
                  subtitleEn: `ID: ${selected.militaryId} | Rank: ${selected.rankEn} | Total Allocated: ${totalShare}%`,
                  headers: [
                    t(lang, 'ተ.ቁ', '#'),
                    t(lang, 'የወራሽ ስም', 'Heir Name'),
                    t(lang, 'ዝምድና', 'Relationship'),
                    t(lang, 'ድርሻ (%)', 'Share (%)'),
                    t(lang, 'ወርሃዊ ድጋፍ', 'Monthly Stipend'),
                    t(lang, 'ፕሮግራም', 'Program'),
                    t(lang, 'ሁኔታ', 'Status'),
                  ],
                  rows: memberHeirs.map((h, i) => [
                    i + 1,
                    lang === 'am' ? h.dependentNameAm : h.dependentNameEn,
                    lang === 'am' ? h.relationshipAm : h.relationshipEn,
                    `${h.sharePercent ?? 0}%`,
                    h.monthlyStipendETB,
                    h.careProgram,
                    h.supportStatus,
                  ]),
                };
                return (
                  <div className="border-t border-slate-200 pt-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {t(lang, 'የግለሰብ ወራሽ ቤተሰብ ድርሻ', 'Individual Heir Family Allocation')} ({memberHeirs.length} · {totalShare}%)
                      </span>
                      {memberHeirs.length > 0 && (
                        <ReportExportToolbar report={heirReport} lang={lang} onExported={showToast} />
                      )}
                    </div>
                    {memberHeirs.length > 0 ? (
                      <div className="divide-y divide-slate-200 border border-slate-200 text-xs">
                        {memberHeirs.map((h) => (
                          <div key={h.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-50/50">
                            <div>
                              <span className="font-medium text-slate-900">
                                {lang === 'am' ? h.dependentNameAm : h.dependentNameEn}
                              </span>
                              <span className="ml-2 text-slate-500">
                                ({lang === 'am' ? h.relationshipAm : h.relationshipEn})
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-[#1B4332] tabular-nums">
                              {h.sharePercent ?? 0}%
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">
                        {t(lang, 'ለዚህ አባል የተመዘገበ ወራሽ ቤተሰብ የለም።', 'No heirs registered for this member yet.')}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <FolderArchive className="h-3.5 w-3.5 text-[#1B4332]" />
                    <span>
                      {t(lang, 'የአባሉ ማህደር ሰነዶች', 'Member Archive Dossiers')} ({memberArchiveDocs.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickError(null);
                        setShowQuickAttach((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span>{t(lang, 'ማህደር አያይዝ', 'Attach Archive')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openMemberArchive(selected.id, { docId: memberArchiveDocs[0]?.id })}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      title={t(lang, 'በማህደር ማዕከል ክፈት', 'Open in Archive Center')}
                    >
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {showQuickAttach && (
                  <form onSubmit={handleQuickAttach} className="mt-3 border border-slate-300 bg-slate-50 p-3 space-y-2.5 text-xs">
                    {quickError && (
                      <div className="border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-800">
                        {quickError}
                      </div>
                    )}
                    <input
                      value={quickDocTitle}
                      onChange={(e) => {
                        setQuickDocTitle(e.target.value);
                        if (quickError) setQuickError(null);
                      }}
                      placeholder={t(lang, 'የማህደር ሰነድ ርዕስ * (ምሳሌ፡ የቅጥር ማህደር)', 'Document Title * (e.g. Service Dossier)')}
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={quickLocation}
                      onChange={(e) => setQuickLocation(e.target.value)}
                      placeholder={t(lang, 'አካላዊ ቦታ', 'Physical Shelf Box')}
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          ref={quickFileInputRef}
                          type="file"
                          accept="image/*,.pdf,application/pdf,.doc,.docx"
                          onChange={handleQuickFileChange}
                          className="hidden"
                          id="personnel-quick-archive-file"
                        />
                        <label
                          htmlFor="personnel-quick-archive-file"
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 cursor-pointer font-medium shrink-0"
                        >
                          <Upload className="h-3 w-3 text-[#1B4332]" />
                          <span>{t(lang, 'ፋይል ምረጥ', 'Choose File')}</span>
                        </label>
                        {quickFile && (
                          <span className="truncate max-w-[140px] font-mono text-[11px] text-slate-700">
                            {quickFile.name}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowQuickAttach(false);
                            setQuickError(null);
                          }}
                          className="px-2.5 py-1 border border-slate-300 bg-white"
                        >
                          {t(lang, 'ሰርዝ', 'Cancel')}
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
                        >
                          {t(lang, 'አያይዝ', 'Attach')}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="mt-2.5 space-y-1.5">
                  {memberArchiveDocs.length > 0 ? (
                    memberArchiveDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 border border-slate-200 px-2.5 py-2 text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {lang === 'am' ? doc.titleAm : doc.titleEn}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            v{doc.version}.0 · {doc.physicalLocation}
                            {doc.fileName ? ` · ${doc.fileName}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openMemberArchive(selected.id, { docId: doc.id })}
                          className="px-2 py-1 text-[11px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 shrink-0"
                        >
                          {t(lang, 'ክፈት', 'Open')}
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500">
                      {t(lang, 'እስካሁን የተያያዘ የማህደር ሰነድ የለም', 'No archive documents attached yet')}
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <History className="h-3.5 w-3.5 text-slate-500" />
                  <span>{t(lang, 'የመረጃ ለውጥ ታሪክ', 'Field Change History')}</span>
                </div>
                <div className="mt-2.5 space-y-2 max-h-40 overflow-y-auto">
                  {selected.changeHistory.length > 0 ? (
                    selected.changeHistory.map((h) => (
                      <div key={h.id} className="text-xs border-b border-slate-100 pb-2">
                        <div className="flex justify-between text-slate-800 font-medium">
                          <span>{h.field}</span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatDualDate(h.timestamp.slice(0, 10), lang)}
                          </span>
                        </div>
                        <div className="text-slate-600 mt-0.5">
                          {h.oldValue} → <span className="text-slate-900 font-medium">{h.newValue}</span> · {h.actor}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500">{t(lang, 'ምንም የለውጥ ታሪክ የለም', 'No modifications recorded')}</div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <OracleDataImportModal
        open={showOracleImport}
        onClose={() => setShowOracleImport(false)}
        defaultTarget="personnel"
      />
    </div>
  );
}

export function OrganizationModule() {
  return <OrganizationStructureCenter />;
}
