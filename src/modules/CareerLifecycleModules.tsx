import React, { useState } from 'react';
import { Award, ArrowRightLeft, GraduationCap, UserCheck, AlertTriangle, Plus, Pencil, Trash2, Database } from 'lucide-react';
import { collectUsedPersonIds, isPersonIdTaken, useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { formatDualDate, formatEthiopicShort, isoToEthiopic } from '../utils/ethiopianCalendar';
import { ENDF_RANK_RETIREMENT_RULES, resolveRankRetirementRule } from '../utils/retirementLaw';
import {
  ENDF_RANK_TENURE_RULES,
  calculateRankTenureEligibility,
  getNextRankRule,
} from '../utils/rankTenureRules';
import { ModuleHeader, StatusText, formatETB } from '../components/UIPrimitives';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { LocationSelector } from '../components/LocationSelector';
import { AdminLocationValue, generatePermanentMilitaryId, generateTempRecruitId } from '../data/ethiopiaLocations';
import { RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import { CandidateRecord, PromotionCase, TrainingRecord, TransferOrder } from '../types/erp';
import { OrgBilletSelector } from '../components/OrgBilletSelector';
import { RecruitQuotaPlanPanel } from '../components/RecruitQuotaPlanPanel';
import { OracleDataImportModal } from '../components/OracleDataImportModal';

const EMPTY_LOCATION: AdminLocationValue = {
  regionAm: '',
  regionEn: '',
  zoneAm: '',
  zoneEn: '',
  woredaAm: '',
  woredaEn: '',
  kebeleAm: '',
  kebeleEn: '',
};

export function RecruitmentModule() {
  const {
    state,
    lang,
    createCandidate,
    updateCandidate,
    deleteCandidate,
    enlistCandidate,
    createRecruitQuotaPlan,
    updateRecruitQuotaPlan,
    deleteRecruitQuotaPlan,
    showToast,
  } = useERP();
  const [activeTab, setActiveTab] = useState<'quotaPlan' | 'candidates'>('quotaPlan');
  const [showAdd, setShowAdd] = useState(false);
  const [showOracleImport, setShowOracleImport] = useState(false);
  const [editing, setEditing] = useState<CandidateRecord | null>(null);
  const [oathCandidate, setOathCandidate] = useState<CandidateRecord | null>(null);
  const [contractDateIso, setContractDateIso] = useState<string>(new Date().toISOString().slice(0, 10));

  const [fullNameAm, setFullNameAm] = useState('');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [intakeRound, setIntakeRound] = useState('38');
  const [educationAm, setEducationAm] = useState('BSc ዲግሪ');
  const [location, setLocation] = useState<AdminLocationValue>(EMPTY_LOCATION);
  const [medicalScore, setMedicalScore] = useState(90);
  const [fitnessScore, setFitnessScore] = useState(90);
  const [academicScore, setAcademicScore] = useState(88);
  const [autoMixTraining, setAutoMixTraining] = useState(true);
  const [targetUnitId, setTargetUnitId] = useState(RECRUIT_TRAINING_CENTERS[0].id);
  const [entryDateIso, setEntryDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState<string | null>(null);

  const pickBalancedTrainingCenterId = (regionAm: string) => {
    const scored = RECRUIT_TRAINING_CENTERS.map((tc, idx) => {
      const inCenter = state.candidates.filter((c) => c.targetUnitId === tc.id);
      const regionCount = regionAm
        ? inCenter.filter((c) => c.regionAm === regionAm).length
        : 0;
      return {
        id: tc.id,
        regionCount,
        totalCount: inCenter.length,
        idx,
      };
    }).sort(
      (a, b) =>
        a.regionCount - b.regionCount ||
        a.totalCount - b.totalCount ||
        a.idx - b.idx
    );
    return scored[0]?.id ?? RECRUIT_TRAINING_CENTERS[0].id;
  };

  const allUsedPersonIds = collectUsedPersonIds(state);

  const selectedTrainingCenterCode =
    RECRUIT_TRAINING_CENTERS.find((tc) => tc.id === targetUnitId)?.code ?? 'TC';

  const generatedTempId = generateTempRecruitId({
    regionAm: location.regionAm,
    zoneAm: location.zoneAm,
    woredaAm: location.woredaAm,
    trainingCenterCode: selectedTrainingCenterCode,
    intakeRound,
    existingCodes: allUsedPersonIds,
    entryDateIso,
  });

  const previewPermanentId = generatePermanentMilitaryId({
    existingMilitaryIds: allUsedPersonIds,
    entryDateIso: contractDateIso,
  });
  const contractEthDate = isoToEthiopic(contractDateIso);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullNameAm.trim()) {
      const msg = t(lang, 'እባክዎ የአዲሱን ምልምል ሙሉ ስም ያስገቡ', 'Please enter the recruit full name');
      setFormError(msg);
      showToast(msg);
      return;
    }
    if (!location.regionAm || !location.zoneAm || !location.woredaAm || !location.kebeleAm) {
      const msg = t(
        lang,
        'እባክዎ ክልል፣ ዞን፣ ወረዳ እና ቀበሌ በቅደም ተከተል ይምረጡ',
        'Please select Region, Zone, Woreda, and Kebele'
      );
      setFormError(msg);
      showToast(msg);
      return;
    }
    const cleanRound = intakeRound.replace(/\D/g, '');
    if (!cleanRound) {
      const msg = t(lang, 'እባክዎ የምልመላ ዙር ቁጥር ያስገቡ', 'Please enter the intake round number');
      setFormError(msg);
      showToast(msg);
      return;
    }
    if (isPersonIdTaken(state, generatedTempId)) {
      const msg = t(
        lang,
        'ይህ መለያ ቁጥር ቀድሞ ጥቅም ላይ ውሏል — አዲስ መለያ በመፍጠር እንደገና ይሞክሩ',
        'This ID was already assigned — please regenerate and retry'
      );
      setFormError(msg);
      showToast(msg);
      return;
    }
    createCandidate({
      applicantCode: generatedTempId,
      intakeRound: cleanRound,
      fullNameAm: fullNameAm.trim(),
      fullNameEn: fullNameAm.trim(),
      gender,
      birthDate: '2003-01-10',
      regionAm: location.regionAm,
      regionEn: location.regionEn,
      zoneAm: location.zoneAm,
      zoneEn: location.zoneEn,
      woredaAm: location.woredaAm,
      woredaEn: location.woredaEn,
      kebeleAm: location.kebeleAm,
      kebeleEn: location.kebeleEn,
      educationAm,
      educationEn: educationAm,
      medicalScore: Number(medicalScore),
      fitnessScore: Number(fitnessScore),
      academicScore: Number(academicScore),
      vettingStatus: 'Fit',
      oathSigned: false,
      targetUnitId,
      status: 'Ready to Enlist',
    });
    setFullNameAm('');
    setLocation(EMPTY_LOCATION);
    setFormError(null);
    setShowAdd(false);
  };

  const formatCandidateLocation = (c: CandidateRecord) => {
    const parts =
      lang === 'am'
        ? [c.regionAm, c.zoneAm, c.woredaAm, c.kebeleAm]
        : [c.regionEn, c.zoneEn, c.woredaEn, c.kebeleEn];
    return parts.filter(Boolean).join(' · ');
  };

  const getTrainingCenterLabel = (id: string) => {
    const tc = RECRUIT_TRAINING_CENTERS.find((item) => item.id === id);
    if (tc) return lang === 'am' ? tc.am : tc.en;
    const unit = state.orgUnits.find((u) => u.id === id);
    return unit ? (lang === 'am' ? unit.nameAm : unit.nameEn) : '—';
  };

  const report = {
    filePrefix: 'ENDF-Recruitment',
    titleAm: 'የምልመላ እና ቅጥር አመልካቾች ሪፖርት',
    titleEn: 'Recruitment & Vetting Candidates Report',
    headers: [
      t(lang, 'ቋሚ / ጊዛዊ መለያ ቁጥር', 'Permanent / Temp ID'),
      t(lang, 'ዙር', 'Round'),
      'Name',
      'Region / Zone / Woreda / Kebele',
      t(lang, 'ማሰልጠኛ', 'Training Center'),
      'Education',
      'Med',
      'Fit',
      'Exam',
      t(lang, 'ማጣራት', 'Vetting'),
      t(lang, 'ቃለመሃላ / ቅጥር ቀን', 'Contract / Oath Date'),
      'Status',
    ],
    rows: state.candidates.map((c) => [
      c.enlistedMilitaryId
        ? `${c.enlistedMilitaryId} (${t(lang, 'ታሪክ', 'Prev')}: ${c.applicantCode})`
        : c.applicantCode,
      c.intakeRound ? `${t(lang, 'ዙር', 'R')}-${c.intakeRound}` : '—',
      lang === 'am' ? c.fullNameAm : c.fullNameEn,
      formatCandidateLocation(c),
      getTrainingCenterLabel(c.targetUnitId),
      lang === 'am' ? c.educationAm : c.educationEn,
      c.medicalScore,
      c.fitnessScore,
      c.academicScore,
      c.vettingStatus,
      c.oathDate ? formatDualDate(c.oathDate, lang) : '—',
      c.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="03"
        titleAm="ምልመላ፣ የክልል/ዞን ኮታ ዕቅድ እና ቅጥር"
        titleEn="Recruitment Quota Plan, Vetting & Enlistment"
        subtitleAm="በየዓመቱ (2020 ዓ.ም) የምልምል ቅጥር ዕቅድ በሁሉም ክልሎች እና ዞኖች ማከፋፈል፣ በፓይ ቻርትና ግራፍ መተንተን፣ እንዲሁም አመልካቾችን መመዝገብና መቅጠር።"
        subtitleEn="Annual EC recruit quota planning distributed across all Regions & Zones with pie/bar charts, plus full applicant vetting and 8-digit enlistment."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'candidates' && (
              <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            )}
            <button
              type="button"
              onClick={() => setShowOracleImport(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5 text-[#1B4332]" />
              <span>{t(lang, 'ከOracle 10g አስገባ', 'Import Oracle 10g')}</span>
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setActiveTab('candidates');
                setShowAdd((v) => (activeTab === 'candidates' ? !v : true));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አመልካች መዝግብ', 'Register Applicant')}</span>
            </button>
          </div>
        }
      />

      {/* Module 03 Segmented View Tabs */}
      <div className="flex flex-wrap border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setActiveTab('quotaPlan')}
          className={`px-4 py-2.5 text-xs font-semibold border-r border-slate-200 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'quotaPlan'
              ? 'bg-[#1B4332] text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t(
            lang,
            `የምልምል ቅጥር ዕቅድ (ክልል → ዞን) እና ቻርቶች (${(state.recruitQuotaPlans ?? []).length})`,
            `Recruit Quota Plan (Region → Zone) & Charts (${(state.recruitQuotaPlans ?? []).length})`
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('candidates')}
          className={`px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'candidates'
              ? 'bg-[#1B4332] text-white'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t(
            lang,
            `የአመልካቾች ምዝገባ፣ ማጣራት እና ቅጥር (${state.candidates.length})`,
            `Applicant Vetting & 8-Digit Enlistment (${state.candidates.length})`
          )}
        </button>
      </div>

      {activeTab === 'quotaPlan' ? (
        <RecruitQuotaPlanPanel
          plans={state.recruitQuotaPlans ?? []}
          candidates={state.candidates}
          lang={lang}
          onCreatePlan={createRecruitQuotaPlan}
          onUpdatePlan={updateRecruitQuotaPlan}
          onDeletePlan={deleteRecruitQuotaPlan}
          onExported={showToast}
        />
      ) : (
        <>
      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 space-y-4 text-xs">
          <div className="font-semibold text-slate-900 text-sm">
            {t(lang, 'አዲስ ምልምል መመዝገቢያ', 'Register New Recruit')}
          </div>
          {formError && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ሙሉ ስም *', 'Full Name *')}</label>
              <input
                value={fullNameAm}
                onChange={(e) => {
                  setFullNameAm(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t(lang, 'ሙሉ ስም *', 'Full Name *')}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ጾታ', 'Gender')}</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'M' | 'F')}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="M">{t(lang, 'ወንድ (M)', 'Male')}</option>
                <option value="F">{t(lang, 'ሴት (F)', 'Female')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ትምህርት', 'Education')}</label>
              <input
                value={educationAm}
                onChange={(e) => setEducationAm(e.target.value)}
                placeholder={t(lang, 'ትምህርት', 'Education')}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'ጤና (%)', 'Medical %')}</label>
              <input type="number" value={medicalScore} onChange={(e) => setMedicalScore(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'አካል ብቃት (%)', 'Fitness %')}</label>
              <input type="number" value={fitnessScore} onChange={(e) => setFitnessScore(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-2 font-mono" />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="text-[11px] font-semibold text-slate-700 mb-2">
              {t(lang, 'የምልምል መኖሪያ / ምልመላ አድራሻ (ክልል → ዞን → ወረዳ → ቀበሌ)', 'Recruit Administrative Address (Region → Zone → Woreda → Kebele)')}
            </div>
            <LocationSelector
              lang={lang}
              required
              value={location}
              onChange={(nextLoc) => {
                setLocation(nextLoc);
                if (autoMixTraining && nextLoc.regionAm) {
                  setTargetUnitId(pickBalancedTrainingCenterId(nextLoc.regionAm));
                }
                if (formError) setFormError(null);
              }}
            />
          </div>

          <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የምልመላ ዙር *', 'Intake Round (ዙር) *')}
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={intakeRound}
                onChange={(e) => {
                  setIntakeRound(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="38"
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የትምህርት ፈተና (%)', 'Academic Exam %')}</label>
              <input type="number" value={academicScore} onChange={(e) => setAcademicScore(Number(e.target.value))} className="w-full border border-slate-300 px-3 py-2 font-mono" />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block font-medium text-slate-700">
                  {t(lang, 'የሚመደብበት ማሰልጠኛ', 'Assigned Training Center')}
                </label>
                <label className="inline-flex items-center gap-1 text-[10px] text-[#1B4332] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoMixTraining}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoMixTraining(next);
                      if (next) {
                        setTargetUnitId(pickBalancedTrainingCenterId(location.regionAm));
                      }
                    }}
                  />
                  <span>{t(lang, 'ራስ-ሰር ስብጥር', 'Auto-Mix')}</span>
                </label>
              </div>
              <select
                value={targetUnitId}
                onChange={(e) => {
                  setAutoMixTraining(false);
                  setTargetUnitId(e.target.value);
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {RECRUIT_TRAINING_CENTERS.map((tc) => {
                  const inCenter = state.candidates.filter((c) => c.targetUnitId === tc.id);
                  const regCount = location.regionAm
                    ? inCenter.filter((c) => c.regionAm === location.regionAm).length
                    : 0;
                  return (
                    <option key={tc.id} value={tc.id}>
                      {lang === 'am'
                        ? `${tc.am} (${tc.code}) · ${location.regionAm ? `ከክልሉ ${regCount} / ` : ''}ጠቅላላ ${inCenter.length}`
                        : `${tc.en} (${tc.code}) · ${location.regionAm ? `Reg ${regCount} / ` : ''}Tot ${inCenter.length}`}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የገባበት ቀን (በኢትዮጵያ ቀን)', 'Entry Date (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={entryDateIso} onChangeIso={setEntryDateIso} lang={lang} />
            </div>
            <div className="lg:col-span-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white font-medium">{t(lang, 'መዝግብ', 'Save')}</button>
            </div>
          </div>

          <div className="border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-medium text-slate-600">
                {t(lang, 'ተከታታይ የምልምል መለያ ቁጥር (ያለ መደጋገም):', 'Sequential Recruit ID (Unique):')}
              </span>{' '}
              <span className="font-mono text-sm font-semibold text-[#1B4332] tabular-nums">
                {location.regionAm && location.zoneAm && location.woredaAm
                  ? generatedTempId
                  : t(lang, 'ክልል፣ ዞን እና ወረዳ ሲመረጥ ይፈጠራል', 'Select Region, Zone & Woreda to generate')}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {t(
                lang,
                '[ክልል+ዞን+ወረዳ] - [ማሰልጠኛ] - [Z+ዙር] - [ተከታታይ 6 ዲጂት] - [የገባበት ዓ.ም]',
                '[Reg+Zone+Woreda] - [TrainingCode] - [Z+Round] - [6-Digit Seq] - [Entry EC Year]'
              )}
            </div>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateCandidate(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 space-y-4 text-xs"
        >
          <div className="font-semibold text-slate-900">{t(lang, `አመልካች ማስተካከያ: ${editing.applicantCode}`, `Edit: ${editing.applicantCode}`)}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input value={editing.fullNameAm} onChange={(e) => setEditing({ ...editing, fullNameAm: e.target.value, fullNameEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
            <input type="number" value={editing.medicalScore} onChange={(e) => setEditing({ ...editing, medicalScore: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
            <select
              value={editing.targetUnitId}
              onChange={(e) => setEditing({ ...editing, targetUnitId: e.target.value })}
              className="border border-slate-300 px-3 py-2 bg-white"
            >
              {RECRUIT_TRAINING_CENTERS.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {lang === 'am' ? tc.am : tc.en}
                </option>
              ))}
            </select>
            <select value={editing.vettingStatus} onChange={(e) => setEditing({ ...editing, vettingStatus: e.target.value as CandidateRecord['vettingStatus'] })} className="border border-slate-300 px-3 py-2 bg-white">
              <option value="Pending">Pending</option>
              <option value="Fit">Fit</option>
              <option value="Flagged">Flagged</option>
            </select>
            <label className="flex items-center gap-2 border border-slate-300 px-3 py-2">
              <input type="checkbox" checked={editing.oathSigned} onChange={(e) => setEditing({ ...editing, oathSigned: e.target.checked })} />
              <span>{t(lang, 'መሃላ ተፈርሟል', 'Oath Signed')}</span>
            </label>
          </div>
          <LocationSelector
            lang={lang}
            value={{
              regionAm: editing.regionAm,
              regionEn: editing.regionEn,
              zoneAm: editing.zoneAm ?? '',
              zoneEn: editing.zoneEn ?? '',
              woredaAm: editing.woredaAm ?? '',
              woredaEn: editing.woredaEn ?? '',
              kebeleAm: editing.kebeleAm ?? '',
              kebeleEn: editing.kebeleEn ?? '',
            }}
            onChange={(loc) => setEditing({ ...editing, ...loc })}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-1.5 border border-slate-300">{t(lang, 'ተው', 'Cancel')}</button>
            <button type="submit" className="px-4 py-1.5 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      {oathCandidate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enlistCandidate(oathCandidate.id, contractDateIso);
            setOathCandidate(null);
          }}
          className="border-2 border-[#1B4332] bg-emerald-50/40 p-5 space-y-4 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-900/15 pb-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {t(
                  lang,
                  `ቃለመሃላ መፈጸም እና የቅጥር ውል መስጠት — ${oathCandidate.fullNameAm}`,
                  `Complete Oath & Sign Contract — ${oathCandidate.fullNameEn}`
                )}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {t(
                  lang,
                  'የምልምሉ ጊዛዊ መለያ እንደ ታሪክ ተይዞ፣ በቅጥር ውል የፈረመበት ዓ.ም የሚያልቅ አዲስ ባለ 8-ዲጂት ተከታታይ መለያ ይሰጠዋል።',
                  'Archives the recruit temp ID in history and assigns a new 8-digit permanent ID (6-digit individual sequence + 2-digit contract EC year).'
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOathCandidate(null)}
              className="self-start px-2.5 py-1 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              {t(lang, 'ዝጋ', 'Close')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="border border-slate-200 bg-white p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'የምልምል መለያ (እንደ ታሪክ የሚያዝ)', 'Recruit ID (Archived as History)')}
              </div>
              <div className="font-mono text-sm font-semibold text-slate-800 mt-1 tabular-nums">
                {oathCandidate.applicantCode}
              </div>
            </div>

            <div className="border border-slate-200 bg-white p-3">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {t(lang, 'የቅጥር ውል እና ቃለመሃላ የፈረመበት ቀን (በኢትዮጵያ ቀን) *', 'Contract & Oath Date (Ethiopian Calendar) *')}
              </label>
              <EthiopianDateInput valueIso={contractDateIso} onChangeIso={setContractDateIso} lang={lang} />
              <div className="text-[11px] text-slate-600 mt-1 font-mono tabular-nums">
                {formatDualDate(contractDateIso, lang)} · {t(lang, `ዓ.ም: ${contractEthDate.year}`, `EC Year: ${contractEthDate.year}`)}
              </div>
            </div>

            <div className="border border-[#1B4332]/30 bg-white p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'አዲስ የሚሰጠው ባለ 8-ዲጂት ቋሚ መለያ', 'New 8-Digit Permanent Military ID')}
              </div>
              <div className="font-mono text-base font-bold text-[#1B4332] mt-1 tabular-nums tracking-wider">
                {previewPermanentId}
              </div>
              <div className="text-[11px] font-mono text-slate-600 mt-0.5 tabular-nums">
                {t(
                  lang,
                  `[ተከታታይ 6 ዲጂት: ${previewPermanentId.slice(0, 6)}] + [የውል ዓ.ም: ${previewPermanentId.slice(6)}]`,
                  `[6-Digit Seq: ${previewPermanentId.slice(0, 6)}] + [Contract Yr: ${previewPermanentId.slice(6)}]`
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOathCandidate(null)}
              className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700"
            >
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1B4332] text-white font-medium hover:bg-[#143326]"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{t(lang, 'ቃለመሃላ አረጋግጥ እና 8-ዲጂት መለያ ስጥ', 'Confirm Oath & Issue 8-Digit ID')}</span>
            </button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'መለያ ቁጥር', 'Recruit / Military ID')}</th>
              <th className="py-3 px-4">{t(lang, 'ሙሉ ስም፣ ትምህርት እና አድራሻ', 'Candidate & Address')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ጤና/አካል/ፈተና', 'Scores')}</th>
              <th className="py-3 px-4">{t(lang, 'ማጣራት እና ቃለመሃላ', 'Vetting & Oath')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ቃለመሃላ / ቅጥር', 'Oath / Enlist')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.candidates.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap tabular-nums">
                  {c.status === 'Enlisted' && c.enlistedMilitaryId ? (
                    <div>
                      <div className="font-semibold text-[#1B4332]">{c.enlistedMilitaryId}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {t(lang, 'የምልምል መለያ (ታሪክ)', 'Recruit ID (History)')}: {c.applicantCode}
                      </div>
                    </div>
                  ) : (
                    <span className="font-medium text-slate-900">{c.applicantCode}</span>
                  )}
                </td>
                <td className="py-3.5 px-4">
                  <div className="font-medium text-slate-900">{lang === 'am' ? c.fullNameAm : c.fullNameEn}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {lang === 'am' ? c.educationAm : c.educationEn} · {t(lang, 'ማሰልጠኛ', 'Training')}: {getTrainingCenterLabel(c.targetUnitId)}
                    {c.intakeRound ? ` · ${t(lang, `ዙር ${c.intakeRound}`, `Round ${c.intakeRound}`)}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{formatCandidateLocation(c)}</div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                  {c.medicalScore}% / {c.fitnessScore}% / {c.academicScore}%
                </td>
                <td className="py-3.5 px-4 text-xs">
                  <StatusText
                    tone={c.vettingStatus === 'Fit' ? 'success' : 'warning'}
                    label={`${c.vettingStatus} · ${c.oathSigned ? t(lang, 'ቃለመሃላ ተፈጽሟል', 'Oath Signed') : t(lang, 'ቃለመሃላ ይቀራል', 'Oath Pending')}`}
                  />
                  {c.oathDate && (
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                      {t(lang, 'የውል ቀን', 'Contract')}: {formatDualDate(c.oathDate, lang)}
                    </div>
                  )}
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {c.status !== 'Enlisted' ? (
                      <button
                        onClick={() => {
                          setOathCandidate(c);
                          setContractDateIso(c.oathDate || new Date().toISOString().slice(0, 10));
                        }}
                        disabled={c.vettingStatus === 'Flagged'}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#1B4332] text-white disabled:bg-slate-200 disabled:text-slate-500 hover:bg-[#143326]"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>
                          {c.oathSigned
                            ? t(lang, 'ቅጠር (8-ዲጂት መለያ)', 'Enlist (8-Digit ID)')
                            : t(lang, 'ቃለመሃላ ፈጽም እና ቅጠር', 'Complete Oath & Enlist')}
                        </span>
                      </button>
                    ) : (
                      <StatusText tone="success" label={t(lang, 'ተቀጥሯል', 'Enlisted')} />
                    )}
                    <button onClick={() => setEditing(c)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => deleteCandidate(c.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50" title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}

      <OracleDataImportModal
        open={showOracleImport}
        onClose={() => setShowOracleImport(false)}
        defaultTarget="personnel"
      />
    </div>
  );
}

export function PromotionsModule() {
  const {
    state,
    lang,
    createPromotion,
    updatePromotion,
    deletePromotion,
    advancePromotion,
    createDemotion,
    showToast,
  } = useERP();
  const [showEligible, setShowEligible] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<PromotionCase | null>(null);

  const firstMember = state.personnel[0];
  const todayIso = new Date().toISOString().slice(0, 10);
  const firstNextRank = firstMember
    ? getNextRankRule(
        resolveRankRetirementRule(firstMember.rankAm, firstMember.rankEn, firstMember.rankCode).code
      )
    : null;

  const [memberId, setMemberId] = useState(firstMember?.id ?? '');
  const [proposedRankCode, setProposedRankCode] = useState(firstNextRank?.code ?? 'BG');
  const [proposedRankAm, setProposedRankAm] = useState(firstNextRank?.fullAm ?? 'ብርጋዴር ጄነራል');
  const [proposedRankEn, setProposedRankEn] = useState(firstNextRank?.rankEn ?? 'Brigadier General');
  const [prevRankDate, setPrevRankDate] = useState(
    firstMember?.currentRankDate || firstMember?.serviceStartDate || '2022-06-15'
  );
  const [newRankDate, setNewRankDate] = useState(todayIso);
  const [noteAm, setNoteAm] = useState('');
  const [tenureFilter, setTenureFilter] = useState<'eligible' | 'all'>('eligible');

  const [demoteMemberId, setDemoteMemberId] = useState(firstMember?.id ?? '');
  const [demoteRankCode, setDemoteRankCode] = useState('SGT');
  const [demoteRankAm, setDemoteRankAm] = useState('ሃምሳ አለቃ');
  const [demoteRankEn, setDemoteRankEn] = useState('Sergeant');
  const [demotePrevDate, setDemotePrevDate] = useState(
    firstMember?.currentRankDate || firstMember?.serviceStartDate || '2022-06-15'
  );
  const [demoteEffectiveDate, setDemoteEffectiveDate] = useState(todayIso);
  const [demoteNote, setDemoteNote] = useState('');

  const personnelTenureAssessments = state.personnel.map((p) => ({
    member: p,
    tenure: calculateRankTenureEligibility({
      rankCode: p.rankCode,
      rankAm: p.rankAm,
      rankEn: p.rankEn,
      rankStartDateIso: p.currentRankDate || p.serviceStartDate,
      asOfDateIso: todayIso,
      appraisalScore: p.latestAppraisalScore,
      status: p.status,
    }),
  }));

  const eligibleMembers = personnelTenureAssessments.filter(
    ({ member, tenure }) =>
      (member.status === 'Active' || member.status === 'Deployed') &&
      member.latestAppraisalScore >= 85 &&
      (tenure.tenureRule ? tenure.isTenureMet : tenure.elapsed.years >= 3)
  );

  const trackedScheduleRows = personnelTenureAssessments.filter(
    ({ tenure }) => tenure.tenureRule !== null
  );

  const selectedCreateMember = state.personnel.find((m) => m.id === memberId);
  const createTenureCheck = selectedCreateMember
    ? calculateRankTenureEligibility({
        rankCode: selectedCreateMember.rankCode,
        rankAm: selectedCreateMember.rankAm,
        rankEn: selectedCreateMember.rankEn,
        rankStartDateIso:
          prevRankDate || selectedCreateMember.currentRankDate || selectedCreateMember.serviceStartDate,
        asOfDateIso: newRankDate || todayIso,
        appraisalScore: selectedCreateMember.latestAppraisalScore,
        status: selectedCreateMember.status,
      })
    : null;

  const resolvePrevDateFor = (pr: PromotionCase) => {
    if (pr.previousRankDate) return pr.previousRankDate;
    const owner = state.personnel.find((p) => p.id === pr.personnelId);
    return owner?.currentRankDate || owner?.serviceStartDate || pr.effectiveDate;
  };

  const applyMemberSelection = (id: string) => {
    setMemberId(id);
    const m = state.personnel.find((per) => per.id === id);
    if (m) {
      setPrevRankDate(m.currentRankDate || m.serviceStartDate);
      const currRule = resolveRankRetirementRule(m.rankAm, m.rankEn, m.rankCode);
      const nextRule = getNextRankRule(currRule.code);
      if (nextRule) {
        setProposedRankCode(nextRule.code);
        setProposedRankAm(nextRule.fullAm);
        setProposedRankEn(nextRule.rankEn);
      }
    }
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p || !proposedRankAm.trim()) return;
    const startIso = prevRankDate || p.currentRankDate || p.serviceStartDate;
    const tenureSnap = calculateRankTenureEligibility({
      rankCode: p.rankCode,
      rankAm: p.rankAm,
      rankEn: p.rankEn,
      rankStartDateIso: startIso,
      asOfDateIso: newRankDate || todayIso,
    });
    createPromotion({
      personnelId: p.id,
      militaryId: p.militaryId,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      currentRankAm: p.rankAm,
      currentRankEn: p.rankEn,
      previousRankDate: startIso,
      proposedRankAm: proposedRankAm.trim(),
      proposedRankEn: proposedRankEn.trim() || proposedRankAm.trim(),
      yearsInRank: Number(tenureSnap.elapsed.exactYears.toFixed(1)),
      appraisalScore: p.latestAppraisalScore,
      actionType: 'Promotion',
      stage: 'Proposed',
      committeeNoteAm: noteAm.trim() || 'ለእድገት ኮሚቴ ቀርቧል',
      committeeNoteEn: noteAm.trim() || 'Submitted to Promotion Board',
      effectiveDate: newRankDate || todayIso,
    });
    setNoteAm('');
    setShowCreate(false);
  };

  const report = {
    filePrefix: 'ENDF-Promotions',
    titleAm: 'የማዕረግ እድገት፣ መቆያ ጊዜ እና ቅነሳ ሪፖርት',
    titleEn: 'Ranks, Time-in-Grade, Promotions & Demotions Report',
    headers: [
      t(lang, 'ወታደራዊ መለያ', 'Mil. ID'),
      t(lang, 'ሙሉ ስም', 'Member Name'),
      t(lang, 'የቀድሞ ማዕረግ', 'Previous Rank'),
      t(lang, 'የቀድሞ ማዕረግ ያገኘበት ቀን', 'Previous Rank Date'),
      t(lang, 'አዲስ ማዕረግ', 'New Rank'),
      t(lang, 'አዲስ ማዕረግ ያገኘበት ቀን', 'New Rank Date'),
      t(lang, 'የማዕረግ መቆያ ጊዜ', 'Time-in-Grade'),
      t(lang, 'ዓይነት', 'Type'),
      t(lang, 'ሁኔታ', 'Stage'),
    ],
    rows: state.promotions.map((pr) => {
      const prevDate = resolvePrevDateFor(pr);
      const tenureInfo = calculateRankTenureEligibility({
        rankAm: pr.currentRankAm,
        rankEn: pr.currentRankEn,
        rankStartDateIso: prevDate,
        asOfDateIso: pr.effectiveDate,
      });
      const tenureLabel = tenureInfo.requiredYears
        ? `${tenureInfo.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenureInfo.elapsed.months}${t(lang, 'ወ', 'm')} / ${tenureInfo.requiredYears} ${t(lang, 'ዓመት', 'yrs')}`
        : `${tenureInfo.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenureInfo.elapsed.months}${t(lang, 'ወ', 'm')}`;
      return [
        pr.militaryId,
        lang === 'am' ? pr.memberNameAm : pr.memberNameEn,
        lang === 'am' ? pr.currentRankAm : pr.currentRankEn,
        formatDualDate(prevDate, lang),
        lang === 'am' ? pr.proposedRankAm : pr.proposedRankEn,
        formatDualDate(pr.effectiveDate, lang),
        tenureLabel,
        pr.actionType,
        pr.stage,
      ];
    }),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="04"
        titleAm="የማዕረግ መዋቅር፣ እድገት እና ቅነሳ"
        titleEn="Ranks, Promotions & Demotions"
        subtitleAm="ሙሉ CRUD የእድገት እና ቅነሳ መዝገብ፣ የቀድሞ እና አዲስ ማዕረግ ያገኙበት ቀን፣ ብቁ አባላት ማውጣት እና PDF/Word/Excel ሪፖርት።"
        subtitleEn="Auto-eligibility engine, full CRUD promotion/demotion cases with previous and new rank attainment dates, and PDF/Word/Excel export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ የእድገት ጥያቄ', 'New Promotion Case')}</span>
            </button>
          </div>
        }
      />

      {/* Statutory Rank Time-in-Grade Schedule */}
      <div className="border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900">
            {t(lang, 'የማዕረግ የመቆያ ጊዜ ደንብ (በኢትዮጵያ የቀን አቆጣጠር)', 'Statutory Rank Time-in-Grade Schedule (EC)')}
          </div>
          <div className="text-[11px] text-slate-500">
            {t(lang, 'በየማዕረጉ መካከል መሟላት ያለበት ዝቅተኛ የአገልግሎት ዓመት', 'Minimum years required before promotion')}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          {ENDF_RANK_TENURE_RULES.map((rule) => (
            <div key={rule.fromCode} className="border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="text-[11px] text-slate-600 truncate">
                {lang === 'am' ? rule.fromShortAm : rule.fromEn} →
              </div>
              <div className="font-semibold text-slate-900 truncate mt-0.5">
                {lang === 'am' ? rule.toShortAm : rule.toEn}
              </div>
              <div className="font-mono text-sm font-bold text-[#1B4332] mt-1 tabular-nums">
                {rule.requiredYears} {t(lang, 'ዓመት', 'yrs')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showCreate && (
        <form onSubmit={handleCreatePromo} className="border border-slate-300 bg-white p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-600 mb-1">{t(lang, 'አባል', 'Member')}</label>
              <select
                value={memberId}
                onChange={(e) => applyMemberSelection(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({lang === 'am' ? p.rankAm : p.rankEn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">{t(lang, 'አዲስ / የታሰበው ማዕረግ', 'Proposed New Rank')}</label>
              <select
                value={proposedRankCode}
                onChange={(e) => {
                  const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === e.target.value);
                  if (rule) {
                    setProposedRankCode(rule.code);
                    setProposedRankAm(rule.fullAm);
                    setProposedRankEn(rule.rankEn);
                  }
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">{t(lang, 'ማስታወሻ', 'Committee Note')}</label>
              <input value={noteAm} onChange={(e) => setNoteAm(e.target.value)} className="w-full border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-600 mb-1">
                {t(lang, 'የቀድሞ ማዕረግ ያገኘበት ቀን (በኢትዮ ቀን)', 'Previous Rank Date (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={prevRankDate} onChangeIso={setPrevRankDate} lang={lang} />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">
                {t(lang, 'አዲስ ማዕረግ ያገኘበት ቀን (በኢትዮ ቀን)', 'New Rank Date (Ethiopian Calendar)')}
              </label>
              <EthiopianDateInput valueIso={newRankDate} onChangeIso={setNewRankDate} lang={lang} />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 border border-slate-300">
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">
                {t(lang, 'ፍጠር', 'Submit')}
              </button>
            </div>
          </div>
          {createTenureCheck && (
            <div
              className={`border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                createTenureCheck.tenureRule
                  ? createTenureCheck.isTenureMet
                    ? 'border-[#1B4332]/30 bg-emerald-50/60 text-slate-900'
                    : 'border-amber-300 bg-amber-50/70 text-amber-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="font-mono tabular-nums">
                {createTenureCheck.tenureRule ? (
                  <>
                    <span className="font-semibold">
                      {lang === 'am'
                        ? `${createTenureCheck.tenureRule.fromShortAm} → ${createTenureCheck.tenureRule.toShortAm} (${createTenureCheck.tenureRule.requiredYears} ዓመት መቆያ)`
                        : `${createTenureCheck.tenureRule.fromEn} → ${createTenureCheck.tenureRule.toEn} (${createTenureCheck.tenureRule.requiredYears} yrs req.)`}
                    </span>
                    {' · '}
                    <span>
                      {t(lang, 'የቆየበት ጊዜ', 'Elapsed')}: {createTenureCheck.elapsed.years}
                      {t(lang, 'ዓ', 'y')} {createTenureCheck.elapsed.months}
                      {t(lang, 'ወ', 'm')} {createTenureCheck.elapsed.days}
                      {t(lang, 'ቀ', 'd')}
                    </span>
                  </>
                ) : (
                  <span>
                    {t(lang, 'በማዕረግ የቆየበት ጊዜ', 'Time in Rank')}: {createTenureCheck.elapsed.years}
                    {t(lang, 'ዓ', 'y')} {createTenureCheck.elapsed.months}
                    {t(lang, 'ወ', 'm')} {createTenureCheck.elapsed.days}
                    {t(lang, 'ቀ', 'd')}
                  </span>
                )}
              </div>
              {createTenureCheck.tenureRule && createTenureCheck.eligibleEcLabelAm && (
                <div className="font-mono font-semibold tabular-nums">
                  {createTenureCheck.isTenureMet
                    ? t(
                        lang,
                        `ብቁ ሆኗል (ከ ${createTenureCheck.eligibleEcLabelAm} ጀምሮ)`,
                        `Tenure Met (Since ${createTenureCheck.eligibleEcLabelEn})`
                      )
                    : createTenureCheck.remaining
                    ? t(
                        lang,
                        `ቀሪ ${createTenureCheck.remaining.years}ዓ ${createTenureCheck.remaining.months}ወ ${createTenureCheck.remaining.days}ቀ (ብቁ ቀን: ${createTenureCheck.eligibleEcLabelAm})`,
                        `${createTenureCheck.remaining.years}y ${createTenureCheck.remaining.months}m ${createTenureCheck.remaining.days}d remaining (Eligible: ${createTenureCheck.eligibleEcLabelEn})`
                      )
                    : null}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updatePromotion(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-600 mb-1">{t(lang, 'አዲስ ማዕረግ', 'Proposed Rank')}</label>
              <select
                value={resolveRankRetirementRule(editing.proposedRankAm, editing.proposedRankEn).code}
                onChange={(e) => {
                  const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === e.target.value);
                  if (rule) {
                    setEditing({
                      ...editing,
                      proposedRankAm: rule.fullAm,
                      proposedRankEn: rule.rankEn,
                    });
                  }
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 mb-1">{t(lang, 'ማስታወሻ', 'Committee Note')}</label>
              <input
                value={editing.committeeNoteAm}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    committeeNoteAm: e.target.value,
                    committeeNoteEn: e.target.value,
                  })
                }
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-600 mb-1">
                {t(lang, 'የቀድሞ ማዕረግ ያገኘበት ቀን (በኢትዮ ቀን)', 'Previous Rank Date (EC)')}
              </label>
              <EthiopianDateInput
                valueIso={resolvePrevDateFor(editing)}
                onChangeIso={(iso) => setEditing({ ...editing, previousRankDate: iso })}
                lang={lang}
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">
                {t(lang, 'አዲስ ማዕረግ ያገኘበት ቀን (በኢትዮ ቀን)', 'New Rank Date (EC)')}
              </label>
              <EthiopianDateInput
                valueIso={editing.effectiveDate}
                onChangeIso={(iso) => setEditing({ ...editing, effectiveDate: iso })}
                lang={lang}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">
                {t(lang, 'ሰርዝ', 'Cancel')}
              </button>
              <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">
                {t(lang, 'አስቀምጥ', 'Save')}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-900">
              {t(
                lang,
                `በማዕረግ መቆያ ጊዜ ብቁ አባላት (${eligibleMembers.length})`,
                `Time-in-Grade Eligible Personnel (${eligibleMembers.length})`
              )}
            </span>
            <div className="inline-flex border border-slate-300 bg-white text-[11px]">
              <button
                type="button"
                onClick={() => setTenureFilter('eligible')}
                className={`px-2.5 py-1 font-medium ${
                  tenureFilter === 'eligible' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `ብቁ (${eligibleMembers.length})`, `Eligible (${eligibleMembers.length})`)}
              </button>
              <button
                type="button"
                onClick={() => setTenureFilter('all')}
                className={`px-2.5 py-1 font-medium ${
                  tenureFilter === 'all' ? 'bg-[#1B4332] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {t(lang, `ሁሉም በደረጃ (${trackedScheduleRows.length})`, `All Tracked (${trackedScheduleRows.length})`)}
              </button>
            </div>
          </div>
          <button onClick={() => setShowEligible((v) => !v)} className="text-xs text-[#1B4332] hover:underline">
            {showEligible ? t(lang, 'ደብቅ', 'Hide') : t(lang, 'አሳይ', 'Show')}
          </button>
        </div>
        {showEligible && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(tenureFilter === 'eligible' ? eligibleMembers : trackedScheduleRows).map(({ member: m, tenure }) => (
              <div key={m.id} className="border border-slate-200 p-3 bg-slate-50/50 text-xs flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-500">{m.militaryId}</span>
                    <StatusText
                      tone={tenure.isTenureMet ? 'success' : 'warning'}
                      label={
                        tenure.isTenureMet
                          ? t(lang, 'የመቆያ ጊዜ ሞልቷል', 'Tenure Met')
                          : tenure.remaining
                          ? t(lang, `ቀሪ ${tenure.remaining.years}ዓ ${tenure.remaining.months}ወ`, `${tenure.remaining.years}y ${tenure.remaining.months}m left`)
                          : t(lang, 'በሂደት', 'Pending')
                      }
                    />
                  </div>
                  <div className="font-medium text-slate-900 mt-1">{lang === 'am' ? m.fullNameAm : m.fullNameEn}</div>
                  <div className="text-slate-700 mt-0.5 tabular-nums">
                    {lang === 'am' ? tenure.currentRank.shortAm : tenure.currentRank.rankEn}
                    {tenure.tenureRule && (
                      <>
                        {' → '}
                        <span className="font-semibold text-[#1B4332]">
                          {lang === 'am' ? tenure.tenureRule.toShortAm : tenure.tenureRule.toEn}
                        </span>
                        {` (${tenure.tenureRule.requiredYears} ${t(lang, 'ዓመት', 'yrs')})`}
                      </>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 mt-1 tabular-nums">
                    {t(lang, 'የቆየበት', 'Elapsed')}: {tenure.elapsed.years}
                    {t(lang, 'ዓ', 'y')} {tenure.elapsed.months}
                    {t(lang, 'ወ', 'm')} {tenure.elapsed.days}
                    {t(lang, 'ቀ', 'd')} · {t(lang, 'ግምገማ', 'Score')}: {m.latestAppraisalScore}%
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {t(lang, 'የማዕረግ ቀን', 'Rank Date')}: {formatEthiopicShort(tenure.rankStartDateIso, lang)}
                    {tenure.eligibleDateIso && ` → ${t(lang, 'ብቁ ቀን', 'Elig.')}: ${formatEthiopicShort(tenure.eligibleDateIso, lang)}`}
                  </div>
                </div>
                {tenure.isTenureMet && (
                  <button
                    type="button"
                    onClick={() => {
                      applyMemberSelection(m.id);
                      setNewRankDate(todayIso);
                      setShowCreate(true);
                    }}
                    className="w-full py-1.5 text-[11px] font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
                  >
                    {t(lang, 'ለእድገት አቅርብ', 'Propose Promotion')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'የቀድሞ ማዕረግ እና ቀን', 'Previous Rank & Date')}</th>
              <th className="py-3 px-4">{t(lang, 'አዲስ ማዕረግ እና ቀን', 'New Rank & Date')}</th>
              <th className="py-3 px-4">{t(lang, 'የመቆያ ጊዜ', 'Time-in-Grade')}</th>
              <th className="py-3 px-4">{t(lang, 'ዓይነት', 'Type')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Stage')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ውሳኔ / CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.promotions.map((pr) => {
              const prevDate = resolvePrevDateFor(pr);
              const prTenure = calculateRankTenureEligibility({
                rankAm: pr.currentRankAm,
                rankEn: pr.currentRankEn,
                rankStartDateIso: prevDate,
                asOfDateIso: pr.effectiveDate,
              });
              return (
                <tr key={pr.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{lang === 'am' ? pr.memberNameAm : pr.memberNameEn}</div>
                    <div className="text-xs font-mono text-slate-500">{pr.militaryId}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{lang === 'am' ? pr.committeeNoteAm : pr.committeeNoteEn}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-medium text-slate-800">{lang === 'am' ? pr.currentRankAm : pr.currentRankEn}</div>
                    <div className="font-mono text-slate-500 mt-0.5 tabular-nums">
                      {formatDualDate(prevDate, lang)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold text-[#1B4332]">{lang === 'am' ? pr.proposedRankAm : pr.proposedRankEn}</div>
                    <div className="font-mono text-slate-600 mt-0.5 tabular-nums">
                      {formatDualDate(pr.effectiveDate, lang)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                    <div className="text-slate-900 font-medium">
                      {prTenure.elapsed.years}{t(lang, 'ዓ', 'y')} {prTenure.elapsed.months}{t(lang, 'ወ', 'm')} {prTenure.elapsed.days}{t(lang, 'ቀ', 'd')}
                    </div>
                    {prTenure.requiredYears && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {t(lang, `ደንብ: ${prTenure.requiredYears} ዓመት`, `Req: ${prTenure.requiredYears} yrs`)}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <StatusText tone={pr.actionType === 'Promotion' ? 'success' : 'danger'} label={pr.actionType} />
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText tone={pr.stage === 'Approved' ? 'success' : pr.stage === 'Rejected' ? 'danger' : 'warning'} label={pr.stage} />
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {pr.stage !== 'Approved' && pr.stage !== 'Rejected' && (
                        <>
                          <button onClick={() => advancePromotion(pr.id, 'Approved', pr.effectiveDate)} className="px-2.5 py-1 text-xs bg-[#1B4332] text-white">
                            {t(lang, 'አጽድቅ', 'Approve')}
                          </button>
                          <button onClick={() => advancePromotion(pr.id, 'Rejected')} className="px-2.5 py-1 text-xs border border-slate-300">
                            {t(lang, 'ውድቅ', 'Reject')}
                          </button>
                        </>
                      )}
                      <button onClick={() => setEditing(pr)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => deletePromotion(pr.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50" title="Delete">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">{t(lang, 'የማዕረግ ቅነሳ (Demotion) መመዝገቢያ', 'Record Rank Demotion')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'አባል', 'Member')}</label>
            <select
              value={demoteMemberId}
              onChange={(e) => {
                const id = e.target.value;
                setDemoteMemberId(id);
                const m = state.personnel.find((per) => per.id === id);
                if (m) {
                  setDemotePrevDate(m.currentRankDate || m.serviceStartDate);
                }
              }}
              className="w-full border border-slate-300 px-3 py-2 bg-white"
            >
              {state.personnel.map((p) => (
                <option key={p.id} value={p.id}>{p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'አዲስ (የቀነሰ) ማዕረግ', 'New Lower Rank')}</label>
            <select
              value={demoteRankCode}
              onChange={(e) => {
                const rule = ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === e.target.value);
                if (rule) {
                  setDemoteRankCode(rule.code);
                  setDemoteRankAm(rule.fullAm);
                  setDemoteRankEn(rule.rankEn);
                }
              }}
              className="w-full border border-slate-300 px-3 py-2 bg-white"
            >
              {ENDF_RANK_RETIREMENT_RULES.map((r) => (
                <option key={r.code} value={r.code}>
                  {lang === 'am' ? `${r.shortAm} (${r.fullAm})` : r.rankEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'ምክንያት', 'Reason')}</label>
            <input value={demoteNote} onChange={(e) => setDemoteNote(e.target.value)} placeholder={t(lang, 'ምክንያት...', 'Reason...')} className="w-full border border-slate-300 px-3 py-2" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'የቀድሞ ማዕረግ ቀን (EC)', 'Previous Rank Date (EC)')}</label>
            <EthiopianDateInput valueIso={demotePrevDate} onChangeIso={setDemotePrevDate} lang={lang} />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">{t(lang, 'አዲስ ማዕረግ ቀን (EC)', 'Effective Demotion Date (EC)')}</label>
            <EthiopianDateInput valueIso={demoteEffectiveDate} onChangeIso={setDemoteEffectiveDate} lang={lang} />
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => {
                if (!demoteNote.trim()) return;
                createDemotion(
                  demoteMemberId,
                  demoteRankAm,
                  demoteRankEn,
                  demoteNote,
                  demoteNote,
                  demotePrevDate,
                  demoteEffectiveDate
                );
                setDemoteNote('');
              }}
              className="px-4 py-2 text-xs font-medium border border-red-300 text-red-800 bg-red-50 hover:bg-red-100"
            >
              {t(lang, 'ቅነሳ መዝግብ', 'Record Demotion')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TransfersModule() {
  const { state, lang, createTransfer, updateTransfer, deleteTransfer, approveTransfer, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<TransferOrder | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [toUnitId, setToUnitId] = useState(state.orgUnits[2]?.id ?? 'org-east');
  const [toPositionId, setToPositionId] = useState<string | undefined>(undefined);
  const [toPositionCode, setToPositionCode] = useState<string | undefined>(undefined);
  const [toPositionNameAm, setToPositionNameAm] = useState('');
  const [toPositionNameEn, setToPositionNameEn] = useState('');
  const [allowance, setAllowance] = useState(5400);
  const [reasonAm, setReasonAm] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);

  const selectedTransferMember = state.personnel.find((m) => m.id === memberId);
  const editTransferMember = editing
    ? state.personnel.find((m) => m.id === editing.personnelId)
    : undefined;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    const u = state.orgUnits.find((o) => o.id === toUnitId);
    if (!p || !u) return;
    const res = createTransfer({
      personnelId: p.id,
      militaryId: p.militaryId,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      fromUnitAm: p.unitNameAm,
      fromUnitEn: p.unitNameEn,
      toUnitId: u.id,
      toUnitAm: u.nameAm,
      toUnitEn: u.nameEn,
      toPositionId,
      toPositionCode,
      toPositionNameAm: toPositionNameAm.trim() || undefined,
      toPositionNameEn: toPositionNameEn.trim() || toPositionNameAm.trim() || undefined,
      newDutyAllowanceETB: Number(allowance),
      logisticsCleared: false,
      status: 'Requested',
      effectiveDate: new Date().toISOString().slice(0, 10),
      reasonAm: reasonAm.trim() || 'የስራ ዝውውር',
      reasonEn: reasonAm.trim() || 'Operational reassignment',
    });
    if (!res.ok) {
      setTransferError(res.error ?? t(lang, 'ምደባው በአደረጃጀት ኮታ ተከልክሏል', 'Blocked by organizational quota'));
      return;
    }
    setTransferError(null);
    setReasonAm('');
    setToPositionId(undefined);
    setToPositionCode(undefined);
    setToPositionNameAm('');
    setToPositionNameEn('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Transfers',
    titleAm: 'የዝውውር እና ምደባ ሪፖርት',
    titleEn: 'Transfers & Duty Assignments Report',
    headers: ['Mil. ID', 'Member', 'From Unit', 'To Unit', 'Target Billet (MOS)', 'Allowance (ETB)', 'Status', 'Date'],
    rows: state.transfers.map((tr) => [
      tr.militaryId,
      lang === 'am' ? tr.memberNameAm : tr.memberNameEn,
      lang === 'am' ? tr.fromUnitAm : tr.fromUnitEn,
      lang === 'am' ? tr.toUnitAm : tr.toUnitEn,
      tr.toPositionNameAm
        ? `${tr.toPositionCode ? `[${tr.toPositionCode}] ` : ''}${lang === 'am' ? tr.toPositionNameAm : tr.toPositionNameEn || tr.toPositionNameAm}`
        : '—',
      tr.newDutyAllowanceETB,
      tr.status,
      formatDualDate(tr.effectiveDate, lang),
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="05"
        titleAm="ዝውውር እና የግዳጅ ምደባ"
        titleEn="Transfers & Duty Assignments"
        subtitleAm="በአደረጃጀቱ (MOS ኮታ) የተገደበ የዝውውር እና ምደባ ትእዛዝ፣ ከደመወዝ እና ንብረት ጋር በራስ-ሰር መገናኘት።"
        subtitleEn="Organization-billet-enforced transfer orders with automatic payroll cascading and PDF/Word/Excel export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button
              onClick={() => {
                setShowAdd((v) => !v);
                setTransferError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ ዝውውር', 'New Transfer')}</span>
            </button>
          </div>
        }
      />

      {transferError && (
        <div className="border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
            <span>{transferError}</span>
          </div>
          <button
            type="button"
            onClick={() => setTransferError(null)}
            className="text-red-700 hover:text-red-900 font-medium whitespace-nowrap"
          >
            {t(lang, 'ዝጋ', 'Dismiss')}
          </button>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 space-y-4 text-xs">
          <div className="text-sm font-semibold text-slate-900">
            {t(lang, 'አዲስ የዝውውር እና ምደባ ትእዛዝ', 'Create Transfer & Billet Assignment Order')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'የሚዛወር አባል *', 'Member to Transfer *')}
              </label>
              <select
                value={memberId}
                onChange={(e) => {
                  setMemberId(e.target.value);
                  setTransferError(null);
                }}
                className="w-full border border-slate-300 px-3 py-2 bg-white"
              >
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.militaryId} · [{lang === 'am' ? p.rankAm : p.rankEn}] {lang === 'am' ? p.fullNameAm : p.fullNameEn} ({p.positionAm})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'አዲስ የግዳጅ አበል (ETB)', 'New Duty Allowance (ETB)')}
              </label>
              <input
                type="number"
                value={allowance}
                onChange={(e) => setAllowance(Number(e.target.value))}
                placeholder="Allowance ETB"
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'የዝውውር ምክንያት', 'Transfer Reason')}
              </label>
              <input
                value={reasonAm}
                onChange={(e) => setReasonAm(e.target.value)}
                placeholder={t(lang, 'ምክንያት', 'Reason')}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <OrgBilletSelector
            orgUnits={state.orgUnits}
            orgPositions={state.orgPositions ?? []}
            personnel={state.personnel}
            lang={lang}
            unitId={toUnitId}
            positionId={toPositionId}
            positionTitleAm={toPositionNameAm}
            excludePersonnelId={memberId}
            candidateRank={
              selectedTransferMember
                ? {
                    rankCode: selectedTransferMember.rankCode,
                    rankAm: selectedTransferMember.rankAm,
                    rankEn: selectedTransferMember.rankEn,
                  }
                : undefined
            }
            onChange={(next) => {
              setToUnitId(next.unitId);
              setToPositionId(next.positionId);
              setToPositionCode(next.positionCode);
              setToPositionNameAm(next.positionAm);
              setToPositionNameEn(next.positionEn);
              setTransferError(null);
            }}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setTransferError(null);
              }}
              className="px-3.5 py-2 border border-slate-300 text-slate-700"
            >
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white font-medium whitespace-nowrap">
              {t(lang, 'ዝውውር ፍጠር', 'Create Transfer')}
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const targetUnit = state.orgUnits.find((o) => o.id === editing.toUnitId);
            const res = updateTransfer(editing.id, {
              ...editing,
              toUnitAm: targetUnit?.nameAm ?? editing.toUnitAm,
              toUnitEn: targetUnit?.nameEn ?? editing.toUnitEn,
            });
            if (!res.ok) {
              setTransferError(
                res.error ?? t(lang, 'ምደባው በአደረጃጀት ኮታ ወይም ማዕረግ ተመልሷል', 'Rejected by organizational quota or rank rules')
              );
              return;
            }
            setTransferError(null);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 space-y-4 text-xs"
        >
          <div className="text-sm font-semibold text-slate-900">
            {t(lang, `ዝውውር ማስተካከያ: ${editing.memberNameAm}`, `Edit Transfer: ${editing.memberNameEn}`)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'አዲስ የግዳጅ አበል (ETB)', 'New Duty Allowance (ETB)')}
              </label>
              <input
                type="number"
                value={editing.newDutyAllowanceETB}
                onChange={(e) => setEditing({ ...editing, newDutyAllowanceETB: Number(e.target.value) })}
                className="w-full border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                {t(lang, 'የዝውውር ምክንያት', 'Reason')}
              </label>
              <input
                value={editing.reasonAm}
                onChange={(e) => setEditing({ ...editing, reasonAm: e.target.value, reasonEn: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <OrgBilletSelector
            orgUnits={state.orgUnits}
            orgPositions={state.orgPositions ?? []}
            personnel={state.personnel}
            lang={lang}
            unitId={editing.toUnitId}
            positionId={editing.toPositionId}
            positionTitleAm={editing.toPositionNameAm}
            excludePersonnelId={editing.personnelId}
            candidateRank={
              editTransferMember
                ? {
                    rankCode: editTransferMember.rankCode,
                    rankAm: editTransferMember.rankAm,
                    rankEn: editTransferMember.rankEn,
                  }
                : undefined
            }
            onChange={(next) => {
              const targetUnit = state.orgUnits.find((o) => o.id === next.unitId);
              setEditing({
                ...editing,
                toUnitId: next.unitId,
                toUnitAm: targetUnit?.nameAm ?? editing.toUnitAm,
                toUnitEn: targetUnit?.nameEn ?? editing.toUnitEn,
                toPositionId: next.positionId,
                toPositionCode: next.positionCode,
                toPositionNameAm: next.positionAm,
                toPositionNameEn: next.positionEn,
              });
              setTransferError(null);
            }}
          />

          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white font-medium">
              {t(lang, 'አስቀምጥ', 'Save')}
            </button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'ከክፍል → ወደ ክፍል እና የስራ መደብ', 'Route & Target Billet')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'አዲስ አበል', 'Allowance')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD / ማጽደቅ', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.transfers.map((tr) => (
              <tr key={tr.id}>
                <td className="py-3.5 px-4">
                  <div className="font-medium text-slate-900">{lang === 'am' ? tr.memberNameAm : tr.memberNameEn}</div>
                  <div className="text-xs font-mono text-slate-500">{tr.militaryId}</div>
                </td>
                <td className="py-3.5 px-4 text-xs">
                  <div>
                    {lang === 'am' ? tr.fromUnitAm : tr.fromUnitEn} →{' '}
                    <span className="font-semibold text-slate-900">{lang === 'am' ? tr.toUnitAm : tr.toUnitEn}</span>
                  </div>
                  {tr.toPositionNameAm && (
                    <div className="text-[11px] font-medium text-[#1B4332] mt-0.5">
                      {t(lang, 'የስራ መደብ:', 'Billet:')}{' '}
                      {tr.toPositionCode && <span className="font-mono text-slate-500 mr-1">[{tr.toPositionCode}]</span>}
                      {lang === 'am' ? tr.toPositionNameAm : tr.toPositionNameEn || tr.toPositionNameAm}
                    </div>
                  )}
                  <div className="text-slate-500">{lang === 'am' ? tr.reasonAm : tr.reasonEn}</div>
                </td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums">{formatETB(tr.newDutyAllowanceETB)}</td>
                <td className="py-3.5 px-4">
                  <StatusText tone={tr.status === 'Approved' ? 'success' : 'warning'} label={tr.status} />
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {tr.status === 'Requested' && (
                      <button
                        onClick={() => {
                          const res = approveTransfer(tr.id);
                          if (!res.ok) {
                            setTransferError(
                              res.error ?? t(lang, 'ዝውውሩ በኮታ ተከልክሏል', 'Transfer blocked by quota')
                            );
                          } else {
                            setTransferError(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-[#1B4332] text-white whitespace-nowrap shrink-0"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        <span>{t(lang, 'አጽድቅ', 'Approve')}</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setEditing(tr);
                        setTransferError(null);
                      }}
                      className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => deleteTransfer(tr.id)}
                      className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TrainingModule() {
  const { state, lang, createTraining, updateTraining, deleteTraining, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<TrainingRecord | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [academyAm, setAcademyAm] = useState('ሆለታ ጦር አካዳሚ');
  const [courseAm, setCourseAm] = useState('');
  const [expiryDate, setExpiryDate] = useState('2028-09-11');
  const [impactScore, setImpactScore] = useState(90);

  const expiringCount = state.trainings.filter((tr) => tr.status === 'Expiring Soon').length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p || !courseAm.trim()) return;
    createTraining({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      academyAm,
      academyEn: academyAm,
      courseAm: courseAm.trim(),
      courseEn: courseAm.trim(),
      isForeignScholarship: false,
      countryAm: 'ኢትዮጵያ',
      countryEn: 'Ethiopia',
      completionDate: new Date().toISOString().slice(0, 10),
      expiryDate,
      impactScore: Number(impactScore),
      status: 'Completed',
    });
    setCourseAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Training',
    titleAm: 'የስልጠና እና ትምህርት ሪፖርት',
    titleEn: 'Training & Academies Report',
    headers: ['Member', 'Academy', 'Course', 'Origin', 'Expiry', 'Impact', 'Status'],
    rows: state.trainings.map((tr) => [
      lang === 'am' ? tr.memberNameAm : tr.memberNameEn,
      lang === 'am' ? tr.academyAm : tr.academyEn,
      lang === 'am' ? tr.courseAm : tr.courseEn,
      lang === 'am' ? tr.countryAm : tr.countryEn,
      formatDualDate(tr.expiryDate, lang),
      tr.impactScore,
      tr.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="06"
        titleAm="ስልጠና፣ ውትድርና ትምህርት ቤቶች እና ስኮላርሺፕ"
        titleEn="Training, Academies & Scholarships"
        subtitleAm="ሙሉ CRUD የስልጠና እና ስኮላርሺፕ መዝገብ፣ የሰርተፊኬት ጊዜ ማብቂያ ማንቂያ እና PDF/Word ሪፖርት።"
        subtitleEn="Full CRUD for military training, foreign scholarships, certificate expiry alerts, and PDF/Word export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'ስልጠና መዝግብ', 'Add Training')}</span>
            </button>
          </div>
        }
      />

      {expiringCount > 0 && (
        <div className="border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span>{t(lang, `ማንቂያ: ${expiringCount} ሰርተፊኬት በ90 ቀናት ውስጥ ጊዜው ያልፋል።`, `Alert: ${expiringCount} certificate expires soon.`)}</span>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
            ))}
          </select>
          <input value={academyAm} onChange={(e) => setAcademyAm(e.target.value)} placeholder={t(lang, 'ትምህርት ቤት', 'Academy')} className="border border-slate-300 px-3 py-2" />
          <input value={courseAm} onChange={(e) => setCourseAm(e.target.value)} placeholder={t(lang, 'ኮርስ *', 'Course *')} className="border border-slate-300 px-3 py-2" />
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              {t(lang, 'የሚያበቃበት ቀን (ኢትዮ)', 'Expiry Date (EC)')}
            </label>
            <EthiopianDateInput valueIso={expiryDate} onChangeIso={setExpiryDate} lang={lang} />
          </div>
          <div className="flex gap-2">
            <input type="number" value={impactScore} onChange={(e) => setImpactScore(Number(e.target.value))} className="w-20 border border-slate-300 px-2 py-2 font-mono" />
            <button type="submit" className="flex-1 px-3 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateTraining(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <input value={editing.courseAm} onChange={(e) => setEditing({ ...editing, courseAm: e.target.value, courseEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
          <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as TrainingRecord['status'] })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Expiring Soon">Expiring Soon</option>
          </select>
          <input type="number" value={editing.impactScore} onChange={(e) => setEditing({ ...editing, impactScore: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-3 px-4">{t(lang, 'አባል', 'Member')}</th>
              <th className="py-3 px-4">{t(lang, 'ትምህርት ቤት / ኮርስ', 'Academy & Course')}</th>
              <th className="py-3 px-4">{t(lang, 'ጊዜ ማብቂያ', 'Expiry')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'ተፅዕኖ', 'Impact')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.trainings.map((tr) => (
              <tr key={tr.id}>
                <td className="py-3.5 px-4 font-medium text-slate-900">{lang === 'am' ? tr.memberNameAm : tr.memberNameEn}</td>
                <td className="py-3.5 px-4 text-xs">
                  <div className="font-medium text-slate-900 flex items-center gap-1.5">
                    <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                    <span>{lang === 'am' ? tr.courseAm : tr.courseEn}</span>
                  </div>
                  <div className="text-slate-500 mt-0.5">{lang === 'am' ? tr.academyAm : tr.academyEn}</div>
                </td>
                <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700">{formatDualDate(tr.expiryDate, lang)}</td>
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium">{tr.impactScore}/100</td>
                <td className="py-3.5 px-4"><StatusText tone={tr.status === 'Expiring Soon' ? 'warning' : 'success'} label={tr.status} /></td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button onClick={() => setEditing(tr)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => deleteTraining(tr.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50" title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
