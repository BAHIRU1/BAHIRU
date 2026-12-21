import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Lock,
  Plus,
  Search,
  Shield,
  FolderArchive,
  UserCircle2,
  Pencil,
  Trash2,
  Check,
  Upload,
  Download,
  Paperclip,
  Printer,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { formatDualDate, formatEthiopicDateTime } from '../utils/ethiopianCalendar';
import { calculateMilitaryServicePayment, getFiscalYearBounds, getFiscalYearFromIso } from '../utils/servicePayment';
import {
  RankSortDirection,
  calculateStatutoryRetirement,
  compareByRankOrder,
} from '../utils/retirementLaw';
import { calculateRankTenureEligibility } from '../utils/rankTenureRules';
import { computeMemberCumulativeEfficiency } from '../utils/efficiencyCalculator';
import { ModuleHeader, PortraitAvatar, StatusText } from '../components/UIPrimitives';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { ReportTableData } from '../utils/reportExport';
import { WorkforcePlanningCenter } from '../components/WorkforcePlanningCenter';
import { RecruitDashboardPrintModal } from '../components/RecruitDashboardPrintModal';
import {
  VacancyReportPrintModal,
  buildVacancyCommandReportData,
} from '../components/VacancyReportPrintModal';
import { ArchiveDocument, ClearanceLevel, ClearanceRecord, SelfServiceRequest } from '../types/erp';
import { RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import {
  ALL_TRAINING_CENTER_IDS,
  DEFAULT_REGION_TRAINING_CENTER,
  buildDefaultRecruitPhases,
  getEthiopicMonthLabel,
  getQuarterForMonth,
  getZoneTrainingBreakdown,
} from '../data/recruitQuotaSeed';

export function PlanningModule() {
  return <WorkforcePlanningCenter />;
}

export function ClearanceModule() {
  const { state, lang, createClearance, updateClearance, deleteClearance, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<ClearanceRecord | null>(null);
  const [memberId, setMemberId] = useState(state.personnel[0]?.id ?? '');
  const [level, setLevel] = useState<ClearanceLevel>('Secret');
  const [renewalDueDate, setRenewalDueDate] = useState('2028-09-11');
  const [vettingOfficerAm, setVettingOfficerAm] = useState('ብ/ጄነራል ሰለሞን ታደሰ');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.personnel.find((m) => m.id === memberId);
    if (!p) return;
    createClearance({
      personnelId: p.id,
      memberNameAm: p.fullNameAm,
      memberNameEn: p.fullNameEn,
      level,
      issuedDate: new Date().toISOString().slice(0, 10),
      renewalDueDate,
      vettingOfficerAm,
      vettingOfficerEn: vettingOfficerAm,
      status: 'Valid',
    });
    setShowAdd(false);
  };

  const report: ReportTableData = {
    filePrefix: 'ENDF-Security-Clearance',
    titleAm: 'የደህንነት ማጣራት እና የሚስጥር ደረጃ ሪፖርት',
    titleEn: 'Security Clearance & Vetting Report',
    headers: ['Member', 'Clearance Level', 'Vetting Authority', 'Renewal Due', 'Status'],
    rows: state.clearances.map((c) => [
      lang === 'am' ? c.memberNameAm : c.memberNameEn,
      c.level,
      lang === 'am' ? c.vettingOfficerAm : c.vettingOfficerEn,
      formatDualDate(c.renewalDueDate, lang),
      c.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="16"
        titleAm="የደህንነት ማጣራት እና የሚስጥር ደረጃ"
        titleEn="Security Clearance & Vetting"
        subtitleAm="ሙሉ CRUD የደህንነት ደረጃ ምዝገባ፣ ማደስ፣ እገዳ እና PDF/Word/Excel ሪፖርት።"
        subtitleEn="Full security clearance CRUD, renewal tracking, and PDF/Word/Excel export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'የደህንነት ደረጃ ስጥ', 'Issue Clearance')}</span>
            </button>
          </div>
        }
      />

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="border border-slate-300 px-3 py-2 bg-white">
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>{lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
            ))}
          </select>
          <select value={level} onChange={(e) => setLevel(e.target.value as ClearanceLevel)} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Restricted">Restricted</option>
            <option value="Confidential">Confidential</option>
            <option value="Secret">Secret</option>
            <option value="Top Secret">Top Secret</option>
          </select>
          <input value={vettingOfficerAm} onChange={(e) => setVettingOfficerAm(e.target.value)} className="border border-slate-300 px-3 py-2" />
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              {t(lang, 'ማደሻ ቀን (ኢትዮ)', 'Renewal Due (EC)')}
            </label>
            <EthiopianDateInput valueIso={renewalDueDate} onChangeIso={setRenewalDueDate} lang={lang} />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'መዝግብ', 'Save')}</button>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateClearance(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <select value={editing.level} onChange={(e) => setEditing({ ...editing, level: e.target.value as ClearanceLevel })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Restricted">Restricted</option>
            <option value="Confidential">Confidential</option>
            <option value="Secret">Secret</option>
            <option value="Top Secret">Top Secret</option>
          </select>
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">
              {t(lang, 'ማደሻ ቀን (ኢትዮ)', 'Renewal Due (EC)')}
            </label>
            <EthiopianDateInput
              valueIso={editing.renewalDueDate}
              onChangeIso={(nextIso) => setEditing({ ...editing, renewalDueDate: nextIso })}
              lang={lang}
            />
          </div>
          <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as ClearanceRecord['status'] })} className="border border-slate-300 px-3 py-2 bg-white">
            <option value="Valid">Valid</option>
            <option value="Renewal Due">Renewal Due</option>
            <option value="Suspended">Suspended</option>
          </select>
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
              <th className="py-3 px-4">{t(lang, 'ደረጃ', 'Clearance')}</th>
              <th className="py-3 px-4">{t(lang, 'ያጣራው ባለስልጣን', 'Authority')}</th>
              <th className="py-3 px-4">{t(lang, 'ማደሻ ቀን', 'Renewal')}</th>
              <th className="py-3 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
              <th className="py-3 px-4 text-right">{t(lang, 'CRUD', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {state.clearances.map((cl) => (
              <tr key={cl.id}>
                <td className="py-3.5 px-4 font-medium text-slate-900">{lang === 'am' ? cl.memberNameAm : cl.memberNameEn}</td>
                <td className="py-3.5 px-4 font-mono text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5"><Shield className="h-3.5 w-3.5 text-[#1B4332]" />{cl.level}</span>
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-600">{lang === 'am' ? cl.vettingOfficerAm : cl.vettingOfficerEn}</td>
                <td className="py-3.5 px-4 text-xs font-mono tabular-nums">{formatDualDate(cl.renewalDueDate, lang)}</td>
                <td className="py-3.5 px-4"><StatusText tone={cl.status === 'Valid' ? 'success' : cl.status === 'Suspended' ? 'danger' : 'warning'} label={cl.status} /></td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button onClick={() => setEditing(cl)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
                    <button onClick={() => deleteClearance(cl.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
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

export function ArchiveModule() {
  const {
    state,
    lang,
    focusedArchiveTarget,
    clearFocusedArchiveTarget,
    toggleLegalHold,
    addArchiveDocument,
    updateArchiveDocument,
    deleteArchiveDocument,
    showToast,
  } = useERP();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(state.archiveDocuments[0]?.id ?? '');
  const [showAdd, setShowAdd] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ArchiveDocument | null>(null);

  const [newPerId, setNewPerId] = useState(state.personnel[0]?.id ?? '');
  const [newTitleAm, setNewTitleAm] = useState('');
  const [newDocTypeAm, setNewDocTypeAm] = useState('የትምህርት እና የስልጠና ማስረጃ');
  const [newLocation, setNewLocation] = useState('መደርደሪያ D-01 / ሳጥን 05 / አቃፊ 12');
  const [newOcrAm, setNewOcrAm] = useState('');
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusedArchiveTarget) return;
    if (focusedArchiveTarget.personnelId) {
      setNewPerId(focusedArchiveTarget.personnelId);
    }
    if (focusedArchiveTarget.docId) {
      setSelectedDocId(focusedArchiveTarget.docId);
      setSearchQuery('');
    }
    if (focusedArchiveTarget.openAttach) {
      setShowAdd(true);
      setAttachError(null);
    }
    clearFocusedArchiveTarget();
  }, [clearFocusedArchiveTarget, focusedArchiveTarget]);

  useEffect(() => {
    if ((!newPerId || !state.personnel.some((p) => p.id === newPerId)) && state.personnel[0]) {
      setNewPerId(state.personnel[0].id);
    }
  }, [newPerId, state.personnel]);

  const filtered = state.archiveDocuments.filter((d) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      d.titleAm.toLowerCase().includes(q) ||
      d.titleEn.toLowerCase().includes(q) ||
      d.ocrSummaryAm.toLowerCase().includes(q) ||
      d.ocrSummaryEn.toLowerCase().includes(q) ||
      d.militaryId.toLowerCase().includes(q) ||
      d.memberNameAm.toLowerCase().includes(q) ||
      d.memberNameEn.toLowerCase().includes(q) ||
      d.physicalLocation.toLowerCase().includes(q)
    );
  });

  const selectedDoc = state.archiveDocuments.find((d) => d.id === selectedDocId) ?? filtered[0] ?? null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      const msg = t(lang, 'የፋይሉ መጠን ከ 3MB መብለጥ የለበትም', 'Attached file must be 3 MB or smaller');
      setAttachError(msg);
      showToast(msg);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setAttachError(t(lang, 'ፋይሉን ማንበብ አልተቻለም', 'Could not read selected file'));
        return;
      }
      setAttachError(null);
      setAttachedFile({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataUrl,
      });
      if (!newTitleAm.trim()) {
        setNewTitleAm(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.onerror = () => {
      setAttachError(t(lang, 'ፋይሉን ማንበብ አልተቻለም', 'Failed to read selected file'));
    };
    reader.readAsDataURL(file);
  };

  const handleAttach = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.personnel.find((p) => p.id === newPerId) ?? state.personnel[0];
    if (!member) {
      const msg = t(lang, 'እባክዎ መጀመሪያ የአባል መዝገብ ይምረጡ', 'Please select a valid personnel member');
      setAttachError(msg);
      showToast(msg);
      return;
    }
    const resolvedTitle = newTitleAm.trim() || attachedFile?.name || '';
    if (!resolvedTitle) {
      const msg = t(
        lang,
        'እባክዎ የሰነዱን ርዕስ ያስገቡ ወይም የተቃኘ ፋይል ይምረጡ',
        'Please enter a document title or choose a scan file to attach'
      );
      setAttachError(msg);
      showToast(msg);
      return;
    }

    const createdId = addArchiveDocument({
      personnelId: member.id,
      militaryId: member.militaryId,
      memberNameAm: member.fullNameAm,
      memberNameEn: member.fullNameEn,
      docTypeAm: newDocTypeAm.trim() || 'የተቃኘ ማህደር',
      docTypeEn: newDocTypeAm.trim() || 'Digitized Dossier',
      titleAm: resolvedTitle,
      titleEn: resolvedTitle,
      physicalLocation: newLocation.trim() || 'መደርደሪያ D-01 / አቃፊ 01',
      retentionYears: 60,
      legalHold: false,
      ocrSummaryAm: newOcrAm.trim() || `${member.fullNameAm} — ${resolvedTitle}`,
      ocrSummaryEn: newOcrAm.trim() || `${member.fullNameEn} — ${resolvedTitle}`,
      completenessVerified: true,
      fileName: attachedFile?.name,
      fileMimeType: attachedFile?.mimeType,
      fileDataUrl: attachedFile?.dataUrl,
    });

    setSearchQuery('');
    setSelectedDocId(createdId);
    setNewTitleAm('');
    setNewOcrAm('');
    setAttachedFile(null);
    setAttachError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setShowAdd(false);
  };

  const report: ReportTableData = {
    filePrefix: 'ENDF-Archive-Digitization',
    titleAm: 'የማህደር እና ዲጂታላይዜሽን መዝገብ ሪፖርት',
    titleEn: 'Archive & Document Digitization Index Report',
    headers: ['Mil. ID', 'Member', 'Title', 'Physical Location', 'Version', 'Legal Hold', 'Verified'],
    rows: filtered.map((d) => [
      d.militaryId,
      lang === 'am' ? d.memberNameAm : d.memberNameEn,
      lang === 'am' ? d.titleAm : d.titleEn,
      d.physicalLocation,
      `v${d.version}`,
      d.legalHold ? 'Yes' : 'No',
      d.completenessVerified ? 'Yes' : 'Missing Docs',
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="17"
        titleAm="ማህደር እና ሰነድ አስተዳደር (የዲጂታላይዜሽን ማዕከል)"
        titleEn="Archive & Document Digitization Center"
        subtitleAm="ሙሉ CRUD (ማያያዝ፣ በአማርኛ መፈለግ፣ ሜታዳታ ማስተካከል፣ ህጋዊ እገዳ ማስከበር) እና የPDF/Word/Excel ሪፖርት።"
        subtitleEn="Full CRUD digitized dossier management with Legal Hold deletion lock, Amharic OCR search, and PDF/Word export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button
              type="button"
              onClick={() => {
                setAttachError(null);
                setShowAdd((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'የተቃኘ ሰነድ አያይዝ', 'Attach Scan')}</span>
            </button>
          </div>
        }
      />

      {showAdd && (
        <form onSubmit={handleAttach} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="text-sm font-semibold text-slate-900">{t(lang, 'አዲስ የተቃኘ የአባል ማህደር ማያያዣ', 'Attach Member Digitized Dossier')}</div>
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setAttachError(null);
              }}
              className="text-slate-500 hover:text-slate-900"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {attachError && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {attachError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'አባል ይምረጡ *', 'Select Member *')}</label>
              <select value={newPerId} onChange={(e) => setNewPerId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 bg-white">
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{p.militaryId} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የሰነድ ርዕስ *', 'Document Title *')}</label>
              <input
                value={newTitleAm}
                onChange={(e) => {
                  setNewTitleAm(e.target.value);
                  if (attachError) setAttachError(null);
                }}
                placeholder={t(lang, 'ምሳሌ፡ የቅጥር ማህደር / ዲግሪ', 'e.g. Enlistment Dossier')}
                className="w-full border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የሰነድ ዓይነት', 'Document Type')}</label>
              <input value={newDocTypeAm} onChange={(e) => setNewDocTypeAm(e.target.value)} className="w-full border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'አካላዊ ማህደር ቦታ', 'Physical Shelf Box')}</label>
              <input value={newLocation} onChange={(e) => setNewLocation(e.target.value)} className="w-full border border-slate-300 px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t(lang, 'የተቃኘ ፋይል ይምረጡ (PDF / ምስል እስከ 3MB)', 'Upload Scanned File (PDF / Image up to 3MB)')}
              </label>
              <div className="flex flex-wrap items-center gap-2 border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,application/pdf,.doc,.docx"
                  onChange={handleFileChange}
                  className="hidden"
                  id="archive-scan-file-input"
                />
                <label
                  htmlFor="archive-scan-file-input"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 cursor-pointer font-medium"
                >
                  <Upload className="h-3.5 w-3.5 text-[#1B4332]" />
                  <span>{t(lang, 'ፋይል ምረጥ', 'Choose File')}</span>
                </label>
                {attachedFile ? (
                  <div className="flex items-center gap-2 text-slate-800 font-mono">
                    <Paperclip className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="truncate max-w-[220px]">{attachedFile.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="text-red-700 hover:underline"
                    >
                      {t(lang, 'አጥፋ', 'Remove')}
                    </button>
                  </div>
                ) : (
                  <span className="text-slate-500">{t(lang, 'ፋይል ካልመረጡ በርዕስ ብቻ ማያያዝ ይችላሉ', 'Optional — or attach metadata by title')}</span>
                )}
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">{t(lang, 'የአማርኛ OCR ጽሁፍ / ማብራሪያ', 'OCR Transcript / Notes')}</label>
              <input
                value={newOcrAm}
                onChange={(e) => setNewOcrAm(e.target.value)}
                placeholder={t(lang, 'የአማርኛ OCR ጽሁፍ...', 'OCR text extract...')}
                className="w-full border border-slate-300 px-3 py-2.5 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setAttachError(null);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300"
            >
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326]">
              {t(lang, 'ማህደሩን አያይዝ', 'Attach Dossier')}
            </button>
          </div>
        </form>
      )}

      {editingDoc && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateArchiveDocument(editingDoc.id, editingDoc);
            setEditingDoc(null);
          }}
          className="border border-slate-300 bg-white p-5 space-y-3 text-xs"
        >
          <div className="font-semibold text-slate-900">{t(lang, `የሰነድ ሜታዳታ ማስተካከያ (v${editingDoc.version} → v${editingDoc.version + 1})`, 'Edit Document Metadata')}</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={editingDoc.titleAm} onChange={(e) => setEditingDoc({ ...editingDoc, titleAm: e.target.value, titleEn: e.target.value })} className="border border-slate-300 px-3 py-2" />
            <input value={editingDoc.physicalLocation} onChange={(e) => setEditingDoc({ ...editingDoc, physicalLocation: e.target.value })} className="border border-slate-300 px-3 py-2" />
            <label className="flex items-center gap-2 border border-slate-300 px-3 py-2">
              <input type="checkbox" checked={editingDoc.completenessVerified} onChange={(e) => setEditingDoc({ ...editingDoc, completenessVerified: e.target.checked })} />
              <span>{t(lang, 'ሰነዱ የተሟላ ነው', 'Completeness Verified')}</span>
            </label>
          </div>
          <input value={editingDoc.ocrSummaryAm} onChange={(e) => setEditingDoc({ ...editingDoc, ocrSummaryAm: e.target.value, ocrSummaryEn: e.target.value })} className="w-full border border-slate-300 px-3 py-2" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingDoc(null)} className="px-3 py-1.5 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-1.5 bg-[#1B4332] text-white">{t(lang, 'አዲስ ስሪት አስቀምጥ', 'Save New Version')}</button>
          </div>
        </form>
      )}

      <div className="relative max-w-xl">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t(lang, 'በአማርኛ ጽሁፍ፣ በሳጥን ቁጥር ወይም በወታደራዊ መለያ ይፈልጉ...', 'Search Amharic/English OCR text, shelf box, or Military ID...')}
          className="w-full border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 border border-slate-200 bg-white divide-y divide-slate-200">
          {filtered.map((doc) => (
            <div
              key={doc.id}
              onClick={() => setSelectedDocId(doc.id)}
              className={`p-4 cursor-pointer transition-colors ${selectedDoc?.id === doc.id ? 'bg-emerald-950/[0.04]' : 'hover:bg-slate-50'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500">{doc.militaryId} · v{doc.version}.0 · {doc.physicalLocation}</div>
                  <div className="mt-1 font-medium text-sm text-slate-900">{lang === 'am' ? doc.titleAm : doc.titleEn}</div>
                  <div className="mt-1 text-xs text-slate-600">{lang === 'am' ? doc.memberNameAm : doc.memberNameEn}</div>
                </div>
                <div className="shrink-0 flex flex-col items-end gap-2" onClick={(e) => e.stopPropagation()}>
                  {doc.legalHold ? (
                    <StatusText tone="danger" label={t(lang, 'ህጋዊ እገዳ', 'Legal Hold')} />
                  ) : doc.completenessVerified ? (
                    <StatusText tone="success" label={t(lang, 'የተሟላ', 'Verified')} />
                  ) : (
                    <StatusText tone="warning" label={t(lang, 'ጎደሎ ሰነድ', 'Incomplete')} />
                  )}
                  <div className="inline-flex items-center gap-1">
                    <button onClick={() => setEditingDoc(doc)} className="p-1 border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit"><Pencil className="h-3 w-3" /></button>
                    <button onClick={() => deleteArchiveDocument(doc.id)} className="p-1 border border-slate-200 text-red-700 hover:bg-red-50" title="Delete"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-6 border border-slate-200 bg-white p-6 space-y-5">
          {selectedDoc ? (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-500">{t(lang, 'የማህደር ሜታዳታ እና ቅኝት', 'Archival Scan & Metadata')} · v{selectedDoc.version}.0</div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">{lang === 'am' ? selectedDoc.titleAm : selectedDoc.titleEn}</h3>
                </div>
                <button
                  onClick={() => toggleLegalHold(selectedDoc.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 ${
                    selectedDoc.legalHold ? 'border-red-300 bg-red-50 text-red-800' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>{selectedDoc.legalHold ? t(lang, 'ህጋዊ እገዳ አንሳ', 'Release Legal Hold') : t(lang, 'ህጋዊ እገዳ ጣል', 'Apply Legal Hold')}</span>
                </button>
              </div>

              {selectedDoc.fileDataUrl && (
                <div className="border border-slate-200 bg-slate-50 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 truncate">
                      <Paperclip className="h-3.5 w-3.5 text-[#1B4332] shrink-0" />
                      <span className="truncate">{selectedDoc.fileName || t(lang, 'የተያያዘ ሰነድ', 'Attached File')}</span>
                    </span>
                    <a
                      href={selectedDoc.fileDataUrl}
                      download={selectedDoc.fileName || `${selectedDoc.militaryId}-dossier`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 font-medium"
                    >
                      <Download className="h-3 w-3" />
                      <span>{t(lang, 'አውርድ', 'Download')}</span>
                    </a>
                  </div>
                  {selectedDoc.fileMimeType?.startsWith('image/') && (
                    <img
                      src={selectedDoc.fileDataUrl}
                      alt={lang === 'am' ? selectedDoc.titleAm : selectedDoc.titleEn}
                      className="max-h-72 w-full object-contain border border-slate-200 bg-white"
                    />
                  )}
                  {selectedDoc.fileMimeType === 'application/pdf' && (
                    <iframe
                      src={selectedDoc.fileDataUrl}
                      title={lang === 'am' ? selectedDoc.titleAm : selectedDoc.titleEn}
                      className="w-full h-72 border border-slate-200 bg-white"
                    />
                  )}
                </div>
              )}

              <div className="border border-slate-300 bg-[#FAF7EE] p-5 text-slate-900 relative shadow-inner">
                <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-bold tracking-wide">የኢትዮጵያ መከላከያ ሰራዊት · የሰው ሃብት ዋና መምሪያ</div>
                    <div className="text-[11px] text-slate-600">ETHIOPIAN NATIONAL DEFENSE FORCE — ARCHIVAL DOSSIER SCAN</div>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div>REF: {selectedDoc.militaryId}</div>
                    <div>VER: 0{selectedDoc.version}</div>
                  </div>
                </div>
                <div className="mt-4 space-y-2 text-xs">
                  <div className="grid grid-cols-3 border border-slate-400">
                    <div className="p-2 border-r border-slate-400 font-semibold bg-slate-900/[0.03]">{t(lang, 'የአባሉ ስም', 'Member')}</div>
                    <div className="col-span-2 p-2">{selectedDoc.memberNameAm} ({selectedDoc.memberNameEn})</div>
                  </div>
                  <div className="grid grid-cols-3 border border-slate-400">
                    <div className="p-2 border-r border-slate-400 font-semibold bg-slate-900/[0.03]">{t(lang, 'አካላዊ ቦታ', 'Physical Box')}</div>
                    <div className="col-span-2 p-2 font-mono">{selectedDoc.physicalLocation}</div>
                  </div>
                  <div className="grid grid-cols-3 border border-slate-400">
                    <div className="p-2 border-r border-slate-400 font-semibold bg-slate-900/[0.03]">{t(lang, 'የተነበበ ጽሁፍ (OCR)', 'OCR Transcript')}</div>
                    <div className="col-span-2 p-2 leading-relaxed">{lang === 'am' ? selectedDoc.ocrSummaryAm : selectedDoc.ocrSummaryEn}</div>
                  </div>
                </div>
                <div className="mt-5 flex items-end justify-between">
                  <div className="text-[11px] font-mono text-slate-600">
                    <div>{t(lang, 'ማቆያ ደንብ', 'Retention')}: {selectedDoc.retentionYears} {t(lang, 'ዓመት', 'Years')}</div>
                    <div>{t(lang, 'የተቃኘበት ቀን', 'Digitized')}: {formatDualDate(selectedDoc.digitizedDate, lang)}</div>
                  </div>
                  <div className="text-[#1B4332] opacity-85">
                    <svg viewBox="0 0 80 80" className="h-16 w-16" aria-label="Official ENDF Archive Stamp">
                      <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeWidth="2" />
                      <circle cx="40" cy="40" r="28" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 2" />
                      <text x="40" y="37" textAnchor="middle" fontSize="8" fontWeight="700" fill="currentColor">ENDF ARCHIVE</text>
                      <text x="40" y="48" textAnchor="middle" fontSize="7" fill="currentColor">VERIFIED</text>
                    </svg>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500 flex items-center gap-2"><FolderArchive className="h-4 w-4" /><span>{t(lang, 'ሰነድ ይምረጡ', 'Select a document')}</span></div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportsModule() {
  const { state, lang, showToast } = useERP();
  const [selectedReportKey, setSelectedReportKey] = useState<
    | 'personnel'
    | 'organization'
    | 'vacanciesCommand'
    | 'recruitQuota'
    | 'recruitGantt'
    | 'payroll'
    | 'servicePay'
    | 'retirementLaw'
    | 'heirs'
    | 'archive'
    | 'promotions'
    | 'rankEfficiency'
    | 'audit'
  >('personnel');
  const [rankSortDir, setRankSortDir] = useState<RankSortDirection>('desc');
  const [rankEfficiencyScope, setRankEfficiencyScope] = useState<'all' | 'filled' | 'unfilled'>('all');
  const [heirMemberId, setHeirMemberId] = useState<string>(state.personnel[0]?.id ?? 'ALL');
  const [selectedQuotaPlanId, setSelectedQuotaPlanId] = useState<string>(
    (state.recruitQuotaPlans ?? []).find((p) => p.fiscalYearEc === 2020)?.id ??
      state.recruitQuotaPlans?.[0]?.id ??
      ''
  );
  const [showRecruitDashboardPrint, setShowRecruitDashboardPrint] = useState(false);
  const [showVacancyReportPrint, setShowVacancyReportPrint] = useState(false);
  const [vacancyCommandScope, setVacancyCommandScope] = useState<string>('ALL');
  const commandUnits = state.orgUnits.filter((u) => u.level === 'Command');

  const activeRecruitReportPlan =
    (state.recruitQuotaPlans ?? []).find((p) => p.id === selectedQuotaPlanId) ??
    (state.recruitQuotaPlans ?? []).find((p) => p.fiscalYearEc === 2020) ??
    (state.recruitQuotaPlans ?? [])[0] ??
    null;

  const activeFiscalYear = getFiscalYearFromIso(new Date().toISOString().slice(0, 10));
  const activeFiscalBounds = getFiscalYearBounds(activeFiscalYear);

  const findPersonnel = (personnelId?: string, militaryId?: string) =>
    state.personnel.find(
      (p) => (personnelId && p.id === personnelId) || (militaryId && p.militaryId === militaryId)
    );

  const sortedPersonnel = [...state.personnel].sort((a, b) =>
    compareByRankOrder(
      { rankAm: a.rankAm, rankEn: a.rankEn, rankCode: a.rankCode, tieBreaker: a.militaryId },
      { rankAm: b.rankAm, rankEn: b.rankEn, rankCode: b.rankCode, tieBreaker: b.militaryId },
      rankSortDir
    )
  );

  const sortedOrgUnits = [...state.orgUnits].sort((a, b) =>
    compareByRankOrder(
      { rankAm: a.commanderAm, rankEn: a.commanderEn, tieBreaker: a.code },
      { rankAm: b.commanderAm, rankEn: b.commanderEn, tieBreaker: b.code },
      rankSortDir
    )
  );

  const sortedPayroll = [...state.payrollEntries].sort((a, b) => {
    const ownerA = findPersonnel(a.personnelId, a.militaryId);
    const ownerB = findPersonnel(b.personnelId, b.militaryId);
    return compareByRankOrder(
      {
        rankAm: ownerA?.rankAm ?? a.rankAm,
        rankEn: ownerA?.rankEn ?? a.rankEn,
        rankCode: ownerA?.rankCode,
        tieBreaker: a.militaryId,
      },
      {
        rankAm: ownerB?.rankAm ?? b.rankAm,
        rankEn: ownerB?.rankEn ?? b.rankEn,
        rankCode: ownerB?.rankCode,
        tieBreaker: b.militaryId,
      },
      rankSortDir
    );
  });

  const eligibleServicePayRows = sortedPersonnel
    .map((p) => ({
      member: p,
      calc: calculateMilitaryServicePayment({
        monthlySalary: p.baseSalaryETB,
        oathDateIso: p.oathDate || p.serviceStartDate,
        fiscalYearEc: activeFiscalYear,
      }),
    }))
    .filter((entry) => entry.calc.eligible);

  const sortedArchiveDocs = [...state.archiveDocuments].sort((a, b) => {
    const ownerA = findPersonnel(a.personnelId, a.militaryId);
    const ownerB = findPersonnel(b.personnelId, b.militaryId);
    return compareByRankOrder(
      {
        rankAm: ownerA?.rankAm ?? a.memberNameAm,
        rankEn: ownerA?.rankEn ?? a.memberNameEn,
        rankCode: ownerA?.rankCode,
        tieBreaker: a.militaryId,
      },
      {
        rankAm: ownerB?.rankAm ?? b.memberNameAm,
        rankEn: ownerB?.rankEn ?? b.memberNameEn,
        rankCode: ownerB?.rankCode,
        tieBreaker: b.militaryId,
      },
      rankSortDir
    );
  });

  const sortedPromotions = [...state.promotions].sort((a, b) => {
    const ownerA = findPersonnel(a.personnelId, a.militaryId);
    const ownerB = findPersonnel(b.personnelId, b.militaryId);
    const primary = compareByRankOrder(
      {
        rankAm: a.stage === 'Approved' ? a.proposedRankAm : ownerA?.rankAm ?? a.currentRankAm,
        rankEn: a.stage === 'Approved' ? a.proposedRankEn : ownerA?.rankEn ?? a.currentRankEn,
        rankCode: ownerA?.rankCode,
        tieBreaker: a.militaryId,
      },
      {
        rankAm: b.stage === 'Approved' ? b.proposedRankAm : ownerB?.rankAm ?? b.currentRankAm,
        rankEn: b.stage === 'Approved' ? b.proposedRankEn : ownerB?.rankEn ?? b.currentRankEn,
        rankCode: ownerB?.rankCode,
        tieBreaker: b.militaryId,
      },
      rankSortDir
    );
    if (primary !== 0) return primary;
    return compareByRankOrder(
      { rankAm: a.proposedRankAm, rankEn: a.proposedRankEn, tieBreaker: a.militaryId },
      { rankAm: b.proposedRankAm, rankEn: b.proposedRankEn, tieBreaker: b.militaryId },
      rankSortDir
    );
  });

  const rankOrderNoteAm =
    rankSortDir === 'desc' ? 'በማዕረግ ቅደም ተከተል (ከትልቁ ማዕረግ ወደ ታች)' : 'በማዕረግ ቅደም ተከተል (ከትንሹ ማዕረግ ወደ ላይ)';
  const rankOrderNoteEn =
    rankSortDir === 'desc' ? 'Sorted by Rank Order (Highest to Lowest)' : 'Sorted by Rank Order (Lowest to Highest)';

  const genderM = state.personnel.filter((p) => p.gender === 'M').length;
  const genderF = state.personnel.filter((p) => p.gender === 'F').length;
  const incompleteDocs = state.archiveDocuments.filter((d) => !d.completenessVerified);

  const reportBuilders: Record<typeof selectedReportKey, ReportTableData> = {
    personnel: {
      filePrefix: 'ENDF-Master-Roster-Report',
      titleAm: 'የሰራዊት አባላት ዋና ሪፖርት',
      titleEn: 'Personnel Master Roster Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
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
      rows: sortedPersonnel.map((p) => [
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
    },
    organization: {
      filePrefix: 'ENDF-Establishment-Report',
      titleAm: 'የአደረጃጀት እና የስራ መደብ ሪፖርት',
      titleEn: 'Organization Establishment vs. Actual Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
      headers: [t(lang, 'ኮድ', 'Code'), t(lang, 'ክፍል', 'Unit'), t(lang, 'አዛዥ', 'Commander'), t(lang, 'የተፈቀደ', 'Authorized'), t(lang, 'የተመደበ', 'Actual'), t(lang, 'ልዩነት', 'Variance')],
      rows: sortedOrgUnits.map((u) => [
        u.code,
        lang === 'am' ? u.nameAm : u.nameEn,
        lang === 'am' ? u.commanderAm : u.commanderEn,
        u.authorizedCount,
        u.actualCount,
        u.actualCount - u.authorizedCount,
      ]),
    },
    vacanciesCommand: buildVacancyCommandReportData({
      orgUnits: state.orgUnits,
      orgPositions: state.orgPositions ?? [],
      personnel: state.personnel,
      lang,
      scope: vacancyCommandScope,
    }),
    recruitQuota: (() => {
      const plans = state.recruitQuotaPlans ?? [];
      const activeQuotaPlan =
        plans.find((p) => p.id === selectedQuotaPlanId) ??
        plans.find((p) => p.fiscalYearEc === 2020) ??
        plans[0];
      const tcLabel = (tcId?: string) => {
        const tc = RECRUIT_TRAINING_CENTERS.find((item) => item.id === tcId);
        return tc ? (lang === 'am' ? tc.am : tc.en) : '—';
      };
      const formatMixedSummary = (breakdown: Record<string, number>) => {
        const parts = RECRUIT_TRAINING_CENTERS.map((tc) => ({
          name: lang === 'am' ? tc.am : tc.code,
          count: breakdown[tc.id] ?? 0,
        })).filter((p) => p.count > 0);
        return parts.length > 0 ? parts.map((p) => `${p.name}: ${p.count}`).join(' · ') : '—';
      };
      const isMixedMode = (activeQuotaPlan?.trainingAssignmentMode ?? 'mixed') === 'mixed';
      const rows: (string | number)[][] = [];
      if (activeQuotaPlan) {
        const planTotal = Math.max(1, activeQuotaPlan.totalTarget);
        for (const reg of activeQuotaPlan.regions) {
          const sharePct = ((reg.plannedQuota / planTotal) * 100).toFixed(1);
          const registeredInReg = state.candidates.filter((c) => c.regionAm === reg.regionAm).length;
          const regionTcId =
            reg.zones[0]?.trainingCenterId ??
            DEFAULT_REGION_TRAINING_CENTER[reg.regionId] ??
            RECRUIT_TRAINING_CENTERS[0].id;
          const regTcSum: Record<string, number> = {};
          for (const tcId of ALL_TRAINING_CENTER_IDS) regTcSum[tcId] = 0;
          for (const z of reg.zones) {
            const zBd = getZoneTrainingBreakdown(z);
            for (const tcId of ALL_TRAINING_CENTER_IDS) {
              regTcSum[tcId] = (regTcSum[tcId] ?? 0) + (zBd[tcId] ?? 0);
            }
          }
          rows.push([
            lang === 'am' ? `[ክልል] ${reg.regionAm}` : `[Region] ${reg.regionEn}`,
            lang === 'am' ? `ሁሉም (${reg.zones.length} ዞኖች)` : `All (${reg.zones.length} zones)`,
            reg.plannedQuota,
            reg.femaleTarget,
            `${sharePct}%`,
            isMixedMode ? formatMixedSummary(regTcSum) : tcLabel(regionTcId),
            registeredInReg,
            reg.plannedQuota - registeredInReg,
          ]);
          for (const z of reg.zones) {
            const zSharePct =
              reg.plannedQuota > 0 ? ((z.plannedQuota / reg.plannedQuota) * 100).toFixed(1) : '0.0';
            const registeredInZone = state.candidates.filter(
              (c) => c.regionAm === reg.regionAm && c.zoneAm === z.zoneAm
            ).length;
            const zBd = getZoneTrainingBreakdown(z);
            rows.push([
              lang === 'am' ? reg.regionAm : reg.regionEn,
              lang === 'am' ? `↳ ${z.zoneAm}` : `↳ ${z.zoneEn}`,
              z.plannedQuota,
              z.femaleTarget,
              `${zSharePct}%`,
              isMixedMode ? formatMixedSummary(zBd) : tcLabel(z.trainingCenterId),
              registeredInZone,
              z.plannedQuota - registeredInZone,
            ]);
          }
        }
      }
      return {
        filePrefix: activeQuotaPlan
          ? `ENDF-Recruit-Plan-EC${activeQuotaPlan.fiscalYearEc}`
          : 'ENDF-Recruit-Plan',
        titleAm: activeQuotaPlan
          ? `የ${activeQuotaPlan.fiscalYearEc} ዓ.ም (ዙር ${activeQuotaPlan.intakeRound}) የምልምል ቅጥር ዕቅድ — ክልልና ዞን`
          : 'የምልምል ቅጥር ዕቅድ (ክልልና ዞን)',
        titleEn: activeQuotaPlan
          ? `EC ${activeQuotaPlan.fiscalYearEc} (Round ${activeQuotaPlan.intakeRound}) Recruit Quota Plan — Region & Zone`
          : 'Recruit Quota Plan — Region & Zone',
        subtitleAm: activeQuotaPlan
          ? `ጠቅላላ ኢላማ፡ ${activeQuotaPlan.totalTarget.toLocaleString()} | ክልሎች፡ ${activeQuotaPlan.regions.length} | ዞኖች፡ ${activeQuotaPlan.regions.reduce((s, r) => s + r.zones.length, 0)}`
          : '',
        subtitleEn: activeQuotaPlan
          ? `Total Target: ${activeQuotaPlan.totalTarget.toLocaleString()} | Regions: ${activeQuotaPlan.regions.length} | Zones: ${activeQuotaPlan.regions.reduce((s, r) => s + r.zones.length, 0)}`
          : '',
        headers: [
          t(lang, 'ክልል', 'Region'),
          t(lang, 'ዞን / ክፍፍል', 'Zone / Rollup'),
          t(lang, 'የተመደበ ኮታ', 'Planned Quota'),
          t(lang, 'የሴት ኢላማ', 'Female Target'),
          t(lang, 'ድርሻ (%)', 'Share (%)'),
          t(lang, 'ማሰልጠኛ ማዕከል', 'Training Center'),
          t(lang, 'የተመዘገቡ', 'Registered'),
          t(lang, 'ቀሪ', 'Remaining'),
        ],
        rows,
      };
    })(),
    recruitGantt: (() => {
      const plans = state.recruitQuotaPlans ?? [];
      const activeQuotaPlan =
        plans.find((p) => p.id === selectedQuotaPlanId) ??
        plans.find((p) => p.fiscalYearEc === 2020) ??
        plans[0];
      const formatMixedSummary = (breakdown: Record<string, number>) => {
        const parts = RECRUIT_TRAINING_CENTERS.map((tc) => ({
          name: lang === 'am' ? tc.am : tc.code,
          count: breakdown[tc.id] ?? 0,
        })).filter((p) => p.count > 0);
        return parts.length > 0 ? parts.map((p) => `${p.name}: ${p.count}`).join(' · ') : '—';
      };
      const rows: (string | number)[][] = [];
      if (activeQuotaPlan) {
        const phases =
          activeQuotaPlan.phases && activeQuotaPlan.phases.length > 0
            ? activeQuotaPlan.phases
            : buildDefaultRecruitPhases(activeQuotaPlan.status);
        for (const ph of phases) {
          rows.push([
            `${t(lang, 'ደረጃ', 'Phase')} · ${ph.code}`,
            t(lang, 'ብሔራዊ ደረጃ', 'National HQ'),
            lang === 'am' ? ph.titleAm : ph.titleEn,
            '—',
            '—',
            getEthiopicMonthLabel(ph.startMonth, lang),
            getEthiopicMonthLabel(ph.endMonth, lang),
            Math.max(1, ph.endMonth - ph.startMonth + 1),
            getQuarterForMonth(ph.startMonth),
            `${ph.progressPercent}%`,
            ph.status,
            lang === 'am' ? ph.ownerAm : ph.ownerEn,
            '—',
            '—',
          ]);
        }
        for (const reg of activeQuotaPlan.regions) {
          const rs = reg.startMonth ?? 2;
          const re = reg.endMonth ?? 8;
          const rProg = reg.progressPercent ?? 0;
          const registeredInReg = state.candidates.filter((c) => c.regionAm === reg.regionAm).length;
          const regTcSum: Record<string, number> = {};
          for (const tcId of ALL_TRAINING_CENTER_IDS) regTcSum[tcId] = 0;
          for (const z of reg.zones) {
            const zBd = getZoneTrainingBreakdown(z);
            for (const tcId of ALL_TRAINING_CENTER_IDS) {
              regTcSum[tcId] = (regTcSum[tcId] ?? 0) + (zBd[tcId] ?? 0);
            }
          }
          rows.push([
            t(lang, 'ክልል', 'Region'),
            lang === 'am' ? reg.regionAm : reg.regionEn,
            lang === 'am' ? `ሁሉም (${reg.zones.length} ዞኖች)` : `All (${reg.zones.length} zones)`,
            reg.plannedQuota,
            reg.femaleTarget,
            getEthiopicMonthLabel(rs, lang),
            getEthiopicMonthLabel(re, lang),
            Math.max(1, re - rs + 1),
            `${getQuarterForMonth(rs)}–${getQuarterForMonth(re)}`,
            `${rProg}%`,
            rProg >= 100
              ? 'Completed'
              : rProg > 0
                ? 'In Progress'
                : 'Planned',
            formatMixedSummary(regTcSum),
            registeredInReg,
            reg.plannedQuota - registeredInReg,
          ]);
          for (const z of reg.zones) {
            const zs = z.startMonth ?? rs;
            const ze = z.endMonth ?? re;
            const zProg = z.progressPercent ?? rProg;
            const registeredInZone = state.candidates.filter(
              (c) => c.regionAm === reg.regionAm && c.zoneAm === z.zoneAm
            ).length;
            rows.push([
              t(lang, '↳ ዞን', '↳ Zone'),
              lang === 'am' ? reg.regionAm : reg.regionEn,
              lang === 'am' ? z.zoneAm : z.zoneEn,
              z.plannedQuota,
              z.femaleTarget,
              getEthiopicMonthLabel(zs, lang),
              getEthiopicMonthLabel(ze, lang),
              Math.max(1, ze - zs + 1),
              `${getQuarterForMonth(zs)}–${getQuarterForMonth(ze)}`,
              `${zProg}%`,
              zProg >= 100
                ? 'Completed'
                : zProg > 0
                  ? 'In Progress'
                  : 'Planned',
              formatMixedSummary(getZoneTrainingBreakdown(z)),
              registeredInZone,
              z.plannedQuota - registeredInZone,
            ]);
          }
        }
      }
      return {
        filePrefix: activeQuotaPlan
          ? `ENDF-Annual-Recruit-Gantt-EC${activeQuotaPlan.fiscalYearEc}`
          : 'ENDF-Annual-Recruit-Gantt',
        titleAm: activeQuotaPlan
          ? `የ${activeQuotaPlan.fiscalYearEc} ዓ.ም (ዙር ${activeQuotaPlan.intakeRound}) ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን እና የጋንት ሪፖርት (ደረጃ+ክልል+ዞን+ማሰልጠኛ)`
          : 'ዓመታዊ የምልምል ቅጥር ዕቅድ እና ጋንት ሪፖርት',
        titleEn: activeQuotaPlan
          ? `EC ${activeQuotaPlan.fiscalYearEc} (Round ${activeQuotaPlan.intakeRound}) Comprehensive Annual Recruitment & Gantt Report`
          : 'Comprehensive Annual Recruitment & Gantt Report',
        subtitleAm: activeQuotaPlan
          ? `ጠቅላላ ግብ: ${activeQuotaPlan.totalTarget.toLocaleString()} | ክልሎች: ${activeQuotaPlan.regions.length} | ዞኖች: ${activeQuotaPlan.regions.reduce((s, r) => s + r.zones.length, 0)} | ወራት: መስከረም–ጳጉሜ`
          : '',
        subtitleEn: activeQuotaPlan
          ? `Target: ${activeQuotaPlan.totalTarget.toLocaleString()} | Regions: ${activeQuotaPlan.regions.length} | Zones: ${activeQuotaPlan.regions.reduce((s, r) => s + r.zones.length, 0)} | Months: Meskerem–Pagume`
          : '',
        headers: [
          t(lang, 'ደረጃ / ክፍፍል', 'Level'),
          t(lang, 'ክልል', 'Region'),
          t(lang, 'ተግባር / ዞን', 'Phase / Zone'),
          t(lang, 'ኮታ', 'Quota'),
          t(lang, 'የሴት ኢላማ', 'Female'),
          t(lang, 'መጀመሪያ ወር', 'Start Month'),
          t(lang, 'መጨረሻ ወር', 'End Month'),
          t(lang, 'ቆይታ (ወር)', 'Months'),
          t(lang, 'ሩብ ዓመት', 'Quarter'),
          t(lang, 'አፈጻጸም (%)', 'Progress %'),
          t(lang, 'ሁኔታ', 'Status'),
          t(lang, 'ማሰልጠኛ ማዕከል / ባለቤት', 'Training Centers / Owner'),
          t(lang, 'የተመዘገቡ', 'Registered'),
          t(lang, 'ቀሪ', 'Variance'),
        ],
        rows,
      };
    })(),
    payroll: {
      filePrefix: 'ENDF-Payroll-Report',
      titleAm: 'የደመወዝ እና አበል ወርሃዊ ሪፖርት',
      titleEn: 'Monthly Payroll & Deductions Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
      headers: [t(lang, 'መለያ', 'Mil. ID'), t(lang, 'ማዕረግ', 'Rank'), t(lang, 'ስም', 'Name'), t(lang, 'ባንክ', 'Account'), t(lang, 'መሰረታዊ', 'Base'), t(lang, 'አበል', 'Allowance'), t(lang, 'የተጣራ ክፍያ', 'Net Pay (ETB)')],
      rows: sortedPayroll.map((pay) => {
        const owner = findPersonnel(pay.personnelId, pay.militaryId);
        return [
          pay.militaryId,
          lang === 'am' ? owner?.rankAm ?? pay.rankAm : owner?.rankEn ?? pay.rankEn,
          lang === 'am' ? pay.memberNameAm : pay.memberNameEn,
          pay.bankAccount,
          pay.basePay,
          pay.dutyAllowance,
          pay.netPay,
        ];
      }),
    },
    servicePay: {
      filePrefix: `ENDF-Service-Pay-FY${activeFiscalYear}`,
      titleAm: `የ${activeFiscalYear} ዓ.ም በጀት ዓመት የሰራዊት አገልግሎት ክፍያ (${activeFiscalBounds.startEcLabelAm} – ${activeFiscalBounds.endEcLabelAm})`,
      titleEn: `FY ${activeFiscalYear} Military Service Payment — Eligible Only`,
      subtitleAm: `${rankOrderNoteAm} · በበጀት ዓመቱ ውስጥ የአገልግሎት እርከኑን የሞላቸው ብቻ`,
      subtitleEn: `${rankOrderNoteEn} · Includes only personnel reaching a milestone tier within the fiscal year`,
      headers: [
        t(lang, 'መለያ', 'Mil. ID'),
        t(lang, 'ማዕረግ', 'Rank'),
        t(lang, 'ሙሉ ስም', 'Member Name'),
        t(lang, 'ቃለ መሃላ ቀን (ኢትዮ)', 'Oath Date (EC)'),
        t(lang, 'ዘመን (በኢትዮ ቀን)', 'Service Years (EC)'),
        t(lang, 'ብዜት', 'Multiplier'),
        t(lang, 'የወር ደመወዝ', 'Monthly Pay'),
        t(lang, 'የስራ ግብር', 'Income Tax'),
        t(lang, 'የተጣራ ወር', 'Net Monthly'),
        t(lang, 'ጠቅላላ ክፍያ (ETB)', 'Service Pay (ETB)'),
      ],
      rows: eligibleServicePayRows.map(({ member, calc }) => [
        member.militaryId,
        lang === 'am' ? member.rankAm : member.rankEn,
        lang === 'am' ? member.fullNameAm : member.fullNameEn,
        lang === 'am' ? calc.oathDateEcLabelAm : calc.oathDateEcLabelEn,
        `${calc.exactYears.toFixed(4)} (${calc.completedYears}${t(lang, 'ዓ', 'y')} ${calc.remainingMonths}${t(lang, 'ወ', 'm')} ${calc.remainingDays}${t(lang, 'ቀ', 'd')})`,
        calc.tier ? (lang === 'am' ? calc.tier.multiplierLabelAm : calc.tier.multiplierLabelEn) : '0',
        calc.monthlyGrossSalary,
        calc.monthlyIncomeTax,
        calc.netMonthlySalary,
        calc.totalServicePayment,
      ]),
    },
    retirementLaw: {
      filePrefix: 'ENDF-Statutory-Retirement-Law',
      titleAm: 'በመከላከያ ሰራዊት የጡረታ ህግ መሰረት የአባላት ጡረታ ሪፖርት',
      titleEn: 'ENDF Statutory Retirement Report (By Rank & Birth Date)',
      subtitleAm: `${rankOrderNoteAm} · በማዕረግ የጡረታ ዕድሜ (45–60 ዓመት) እና በትውልድ ዘመን ማቀናነስ የተሰላ`,
      subtitleEn: `${rankOrderNoteEn} · Calculated by subtracting Ethiopian birth date against rank statutory retirement age (45–60 yrs)`,
      headers: [
        t(lang, 'መለያ', 'Mil. ID'),
        t(lang, 'ማዕረግ (የህግ ዕድሜ)', 'Rank (Law Age)'),
        t(lang, 'ሙሉ ስም', 'Full Name'),
        t(lang, 'የትውልድ ዘመን (ኢትዮ)', 'Birth Date (EC)'),
        t(lang, 'የአሁን ዕድሜ', 'Current Age'),
        t(lang, 'የጡረታ መውጫ (ኢትዮ)', 'Retirement Date (EC)'),
        t(lang, 'ቀሪ ዘመን', 'Remaining'),
        t(lang, 'የሚገመት ጡረታ (ETB)', 'Est. Pension (ETB)'),
      ],
      rows: sortedPersonnel.map((p) => {
        const calc = calculateStatutoryRetirement({
          birthDateIso: p.birthDate,
          oathDateIso: p.oathDate || p.serviceStartDate,
          rankCode: p.rankCode,
          rankAm: p.rankAm,
          rankEn: p.rankEn,
          baseSalaryETB: p.baseSalaryETB,
        });
        return [
          p.militaryId,
          `${lang === 'am' ? p.rankAm : p.rankEn} (${calc.rule.retirementAge})`,
          lang === 'am' ? p.fullNameAm : p.fullNameEn,
          lang === 'am' ? calc.birthEcLabelAm : calc.birthEcLabelEn,
          `${calc.currentAge.years}${t(lang, 'ዓ', 'y')} ${calc.currentAge.months}${t(lang, 'ወ', 'm')} ${calc.currentAge.days}${t(lang, 'ቀ', 'd')}`,
          lang === 'am' ? calc.retirementEcLabelAm : calc.retirementEcLabelEn,
          calc.isDueOrOverdue
            ? t(lang, `ደርሷል (+${calc.overdue.years}ዓ ${calc.overdue.months}ወ)`, `Due (+${calc.overdue.years}y ${calc.overdue.months}m)`)
            : `${calc.remaining.years}${t(lang, 'ዓ', 'y')} ${calc.remaining.months}${t(lang, 'ወ', 'm')} ${calc.remaining.days}${t(lang, 'ቀ', 'd')}`,
          calc.estimatedMonthlyPensionETB,
        ];
      }),
    },
    heirs: (() => {
      const targetMember =
        heirMemberId !== 'ALL' ? state.personnel.find((p) => p.id === heirMemberId) ?? null : null;
      const rowsSource = [...(targetMember
        ? state.dependentCare.filter((d) => d.personnelId === targetMember.id)
        : state.dependentCare)].sort((a, b) => {
        const ownerA = findPersonnel(a.personnelId);
        const ownerB = findPersonnel(b.personnelId);
        return compareByRankOrder(
          {
            rankAm: ownerA?.rankAm ?? a.memberNameAm,
            rankEn: ownerA?.rankEn ?? a.memberNameEn,
            rankCode: ownerA?.rankCode,
            tieBreaker: ownerA?.militaryId ?? a.personnelId,
          },
          {
            rankAm: ownerB?.rankAm ?? b.memberNameAm,
            rankEn: ownerB?.rankEn ?? b.memberNameEn,
            rankCode: ownerB?.rankCode,
            tieBreaker: ownerB?.militaryId ?? b.personnelId,
          },
          rankSortDir
        );
      });
      const totalShare =
        Math.round(rowsSource.reduce((sum, h) => sum + (h.sharePercent ?? 0), 0) * 100) / 100;
      return {
        filePrefix: targetMember ? `ENDF-Heirs-${targetMember.militaryId}` : 'ENDF-Heirs-All',
        titleAm: targetMember
          ? `የግለሰብ ወራሽ ቤተሰብ 100% ሪፖርት — ${targetMember.fullNameAm}`
          : 'የወራሽ ቤተሰብ 100% ማከፋፈያ ሪፖርት',
        titleEn: targetMember
          ? `Individual Heir Family Report — ${targetMember.fullNameEn}`
          : 'Beneficiaries 100% Share Distribution Report',
        subtitleAm: targetMember
          ? `መለያ: ${targetMember.militaryId} | ማዕረግ: ${targetMember.rankAm} | ድምር ድርሻ: ${totalShare}%`
          : rankOrderNoteAm,
        subtitleEn: targetMember ? undefined : rankOrderNoteEn,
        headers: [
          t(lang, 'ወታደራዊ መለያ', 'Mil. ID'),
          t(lang, 'ማዕረግ', 'Rank'),
          t(lang, 'የአባል ስም', 'Member Name'),
          t(lang, 'የወራሽ ስም', 'Heir Name'),
          t(lang, 'ዝምድና', 'Relationship'),
          t(lang, 'ድርሻ (%)', 'Share (%)'),
          t(lang, 'ወርሃዊ ድጋፍ', 'Stipend'),
          t(lang, 'ሁኔታ', 'Status'),
        ],
        rows: rowsSource.map((d) => {
          const owner = findPersonnel(d.personnelId);
          return [
            owner?.militaryId ?? d.personnelId,
            lang === 'am' ? owner?.rankAm ?? '—' : owner?.rankEn ?? '—',
            lang === 'am' ? d.memberNameAm : d.memberNameEn,
            lang === 'am' ? d.dependentNameAm : d.dependentNameEn,
            lang === 'am' ? d.relationshipAm : d.relationshipEn,
            `${d.sharePercent ?? 0}%`,
            d.monthlyStipendETB,
            d.supportStatus,
          ];
        }),
      };
    })(),
    archive: {
      filePrefix: 'ENDF-Archive-Completeness-Report',
      titleAm: 'የማህደር እና የጎደሉ ሰነዶች (Completeness) ሪፖርት',
      titleEn: 'Archive Digitization & Completeness Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
      headers: [t(lang, 'መለያ', 'Mil. ID'), t(lang, 'ማዕረግ', 'Rank'), t(lang, 'የአባል ስም', 'Member'), t(lang, 'ርዕስ', 'Document Title'), t(lang, 'አካላዊ ቦታ', 'Location'), t(lang, 'ህጋዊ እገዳ', 'Legal Hold'), t(lang, 'የተሟላ', 'Verified')],
      rows: sortedArchiveDocs.map((d) => {
        const owner = findPersonnel(d.personnelId, d.militaryId);
        return [
          d.militaryId,
          lang === 'am' ? owner?.rankAm ?? '—' : owner?.rankEn ?? '—',
          lang === 'am' ? d.memberNameAm : d.memberNameEn,
          lang === 'am' ? d.titleAm : d.titleEn,
          d.physicalLocation,
          d.legalHold ? 'Yes' : 'No',
          d.completenessVerified ? 'Complete' : 'Incomplete',
        ];
      }),
    },
    promotions: {
      filePrefix: 'ENDF-Promotions-Report',
      titleAm: 'የማዕረግ እድገት፣ የስራ ክፍል እና ኮሚሌቲቭ ኢፊሸንሲ ሪፖርት',
      titleEn: 'Promotions, Work Unit & Cumulative Efficiency Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
      headers: [
        t(lang, 'መለያ', 'Mil. ID'),
        t(lang, 'ስም', 'Name'),
        t(lang, 'የስራ ክፍል (ዕዝ / ክፍል)', 'Work Unit / Command'),
        t(lang, 'የቀድሞ ማዕረግ', 'Previous Rank'),
        t(lang, 'የቀድሞ ማዕረግ ያገኘበት ቀን', 'Previous Rank Date'),
        t(lang, 'አዲስ ማዕረግ', 'New Rank'),
        t(lang, 'አዲስ ማዕረግ ያገኘበት ቀን', 'New Rank Date'),
        t(lang, 'የማዕረግ መቆያ ጊዜ', 'Time-in-Grade'),
        t(lang, 'ኮሚሌቲቭ ኢፊሸንሲ (/100%)', 'Cumulative Eff. (/100%)'),
        t(lang, 'የተሞላለት / ያልተሞላለት', 'Efficiency Status'),
        t(lang, 'ዓይነት', 'Type'),
        t(lang, 'ሁኔታ', 'Stage'),
      ],
      rows: sortedPromotions.map((pr) => {
        const owner = state.personnel.find((p) => p.id === pr.personnelId);
        const unitLabel = owner
          ? lang === 'am'
            ? owner.commandAm && owner.commandAm !== owner.unitNameAm
              ? `${owner.unitNameAm} (${owner.commandAm})`
              : owner.unitNameAm
            : owner.commandEn && owner.commandEn !== owner.unitNameEn
            ? `${owner.unitNameEn} (${owner.commandEn})`
            : owner.unitNameEn
          : '—';
        const eff =
          owner && owner.rankAm === pr.currentRankAm
            ? computeMemberCumulativeEfficiency(owner, state.appraisals)
            : null;
        const effScore = eff
          ? `${eff.cumulativeScore.toFixed(1)}% (${eff.completedPeriods}/${eff.totalRequiredPeriods})`
          : `${(pr.cumulativeEfficiencyScore ?? pr.appraisalScore).toFixed(1)}%`;
        const isEffFilled = eff ? eff.allYearsComplete : pr.efficiencyAllYearsComplete ?? true;
        const prevDate = pr.previousRankDate || owner?.currentRankDate || owner?.serviceStartDate || pr.effectiveDate;
        const tenure = calculateRankTenureEligibility({
          rankAm: pr.currentRankAm,
          rankEn: pr.currentRankEn,
          rankStartDateIso: prevDate,
          asOfDateIso: pr.effectiveDate,
        });
        const tenureLabel = tenure.requiredYears
          ? `${tenure.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenure.elapsed.months}${t(lang, 'ወ', 'm')} / ${tenure.requiredYears} ${t(lang, 'ዓመት', 'yrs')}`
          : `${tenure.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenure.elapsed.months}${t(lang, 'ወ', 'm')}`;
        return [
          pr.militaryId,
          lang === 'am' ? pr.memberNameAm : pr.memberNameEn,
          unitLabel || '—',
          lang === 'am' ? pr.currentRankAm : pr.currentRankEn,
          formatDualDate(prevDate, lang),
          lang === 'am' ? pr.proposedRankAm : pr.proposedRankEn,
          formatDualDate(pr.effectiveDate, lang),
          tenureLabel,
          effScore,
          isEffFilled ? t(lang, 'የተሞላለት', 'Filled') : t(lang, 'ያልተሞላለት', 'Incomplete'),
          pr.actionType,
          pr.stage,
        ];
      }),
    },
    rankEfficiency: (() => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const assessed = sortedPersonnel.map((p) => ({
        member: p,
        summary: computeMemberCumulativeEfficiency(p, state.appraisals),
        tenure: calculateRankTenureEligibility({
          rankCode: p.rankCode,
          rankAm: p.rankAm,
          rankEn: p.rankEn,
          rankStartDateIso: p.currentRankDate || p.serviceStartDate,
          asOfDateIso: todayIso,
        }),
      }));
      const filtered = assessed.filter(({ summary }) => {
        if (rankEfficiencyScope === 'filled') return summary.allYearsComplete;
        if (rankEfficiencyScope === 'unfilled') return !summary.allYearsComplete;
        return true;
      });
      return {
        filePrefix: `ENDF-Rank-Efficiency-${rankEfficiencyScope}`,
        titleAm:
          rankEfficiencyScope === 'filled'
            ? 'የማዕረግ ኢፊሸንሲ የተሞላላቸው አባላት ሪፖርት (ከስራ ክፍል ጋር)'
            : rankEfficiencyScope === 'unfilled'
            ? 'የማዕረግ ኢፊሸንሲ ያልተሞላላቸው አባላት ሪፖርት (ከስራ ክፍል ጋር)'
            : 'የማዕረግ ኢፊሸንሲ የተሞላለት እና ያልተሞላለት ሪፖርት (በማዕረግ ቅደም ተከተል)',
        titleEn:
          rankEfficiencyScope === 'filled'
            ? 'Rank Efficiency Completed Report (With Work Unit)'
            : rankEfficiencyScope === 'unfilled'
            ? 'Rank Efficiency Incomplete Report (With Work Unit)'
            : 'Rank Efficiency Report (Filled vs Incomplete, Rank-Ordered)',
        subtitleAm: `${rankOrderNoteAm} · ከስራ ክፍል (ዕዝ/ክፍል) ጋር`,
        subtitleEn: `${rankOrderNoteEn} · Includes Work Unit / Command`,
        headers: [
          t(lang, 'ወታደራዊ መለያ', 'Mil. ID'),
          t(lang, 'ሙሉ ስም', 'Member'),
          t(lang, 'ማዕረግ', 'Rank'),
          t(lang, 'የስራ ክፍል (ዕዝ / ክፍል)', 'Work Unit / Command'),
          t(lang, 'የስራ መደብ', 'Position'),
          t(lang, 'ምድብ / ድግግሞሽ', 'Group / Cadence'),
          t(lang, 'የመቆያ ጊዜ', 'Time-in-Grade'),
          t(lang, 'የተሞሉ ዙሮች', 'Filled Cycles'),
          t(lang, 'ኮሚሌቲቭ (/100%)', 'Cumulative (/100%)'),
          t(lang, 'ሁኔታ (የተሞላለት / ያልተሞላለት)', 'Status'),
        ],
        rows: filtered.map(({ member: m, summary, tenure }) => {
          const unitLabel =
            lang === 'am'
              ? m.commandAm && m.commandAm !== m.unitNameAm
                ? `${m.unitNameAm} (${m.commandAm})`
                : m.unitNameAm
              : m.commandEn && m.commandEn !== m.unitNameEn
              ? `${m.unitNameEn} (${m.commandEn})`
              : m.unitNameEn;
          const tenureLabel = tenure.requiredYears
            ? `${tenure.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenure.elapsed.months}${t(lang, 'ወ', 'm')} / ${tenure.requiredYears} ${t(lang, 'ዓመት', 'yrs')}`
            : `${tenure.elapsed.years}${t(lang, 'ዓ', 'y')} ${tenure.elapsed.months}${t(lang, 'ወ', 'm')}`;
          return [
            m.militaryId,
            lang === 'am' ? m.fullNameAm : m.fullNameEn,
            lang === 'am' ? m.rankAm : m.rankEn,
            unitLabel || '—',
            (lang === 'am' ? m.positionAm : m.positionEn) || '—',
            lang === 'am' ? summary.cadenceLabelAm : summary.cadenceLabelEn,
            tenureLabel,
            `${summary.completedPeriods}/${summary.totalRequiredPeriods}`,
            `${summary.cumulativeScore.toFixed(1)}%`,
            summary.allYearsComplete
              ? summary.meetsPromotionThreshold
                ? t(lang, 'የተሞላለት · ብቁ (≥85%)', 'Filled · Ready (≥85%)')
                : t(lang, 'የተሞላለት (ከ85% በታች)', 'Filled (Below 85%)')
              : t(
                  lang,
                  `ያልተሞላለት (${summary.completedPeriods}/${summary.totalRequiredPeriods})`,
                  `Incomplete (${summary.completedPeriods}/${summary.totalRequiredPeriods})`
                ),
          ];
        }),
      };
    })(),
    audit: {
      filePrefix: 'ENDF-Audit-Trail-Report',
      titleAm: 'የሲስተም ኦዲት ሎግ ሪፖርት',
      titleEn: 'Immutable System Audit Log Report',
      subtitleAm: rankOrderNoteAm,
      subtitleEn: rankOrderNoteEn,
      headers: [t(lang, 'ጊዜ (ኢትዮ)', 'Timestamp (EC)'), t(lang, 'ሚና', 'Role'), t(lang, 'ባለሙያ / አዛዥ', 'Actor'), t(lang, 'ሞጁል', 'Module'), t(lang, 'ድርጊት', 'Action'), t(lang, 'ኢላማ', 'Target')],
      rows: [...state.auditLogs]
        .sort((a, b) =>
          compareByRankOrder(
            { rankAm: a.actorName, rankEn: a.actorName, tieBreaker: b.timestamp },
            { rankAm: b.actorName, rankEn: b.actorName, tieBreaker: a.timestamp },
            rankSortDir
          )
        )
        .slice(0, 30)
        .map((l) => [formatEthiopicDateTime(l.timestamp, lang), l.actorRole, l.actorName, l.module, l.action, l.target]),
    },
  };

  const activeReport = reportBuilders[selectedReportKey];

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="18"
        titleAm="ሪፖርት፣ ትንተና እና ወደ PDF / Word / Excel ማውጫ"
        titleEn="Reports, Analytics & PDF / Word / Excel Exports"
        subtitleAm="ሁሉንም የሰራዊት ሪፖርቶች በማዕረግ ቅደም ተከተል (ከትልቁ ማዕረግ ወደ ታች) በPDF ፕሪንት፣ በMicrosoft Word (.doc) እና በExcel (.csv) ለማተም እና ለማውረድ የሚያስችል ማዕከል።"
        subtitleEn="Central reporting center sorted by military rank order (highest rank down) to print as PDF, download as Microsoft Word (.doc), or export as Excel CSV."
        lang={lang}
        action={<ReportExportToolbar report={activeReport} lang={lang} onExported={showToast} />}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{t(lang, 'በጾታ ስብጥር', 'Gender Breakdown')}</div>
          <div className="mt-3 flex items-baseline gap-4 font-mono tabular-nums">
            <div><span className="text-2xl font-semibold text-slate-900">{genderM}</span><span className="ml-1.5 text-xs text-slate-600">{t(lang, 'ወንድ', 'Male')}</span></div>
            <div className="text-slate-300">/</div>
            <div><span className="text-2xl font-semibold text-slate-900">{genderF}</span><span className="ml-1.5 text-xs text-slate-600">{t(lang, 'ሴት', 'Female')}</span></div>
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{t(lang, 'የጎደሉ ሰነዶች (Completeness)', 'Incomplete Dossier Alerts')}</div>
          <div className="mt-3 text-2xl font-semibold font-mono tabular-nums text-amber-700">{incompleteDocs.length}</div>
          <div className="mt-1 text-xs text-slate-600">{incompleteDocs.map((d) => d.militaryId).join(', ') || t(lang, 'ሁሉም ተሟልተዋል', 'All verified')}</div>
        </div>

        <div className="border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">{t(lang, 'የሪፖርት ዓይነት እና የማዕረግ ቅደም ተከተል', 'Report Dataset & Rank Order')}</div>
          <select
            value={selectedReportKey}
            onChange={(e) => setSelectedReportKey(e.target.value as typeof selectedReportKey)}
            className="mt-2.5 w-full border border-slate-300 px-3 py-2 text-xs bg-white font-medium"
          >
            <option value="personnel">{t(lang, '01. የአባላት ዋና ሪፖርት', '01. Personnel Roster Report')}</option>
            <option value="organization">{t(lang, '02. አደረጃጀት እና መደብ ሪፖርት', '02. Organization & Establishment')}</option>
            <option value="vacanciesCommand">{t(lang, '02b. የዕዞች ክፍት መደቦች እና የቅጥር ሪፖርት (በእያንዳንዱ ዕዝ)', '02b. Command Vacancies & Recruitment Report (Per Command)')}</option>
            <option value="recruitQuota">{t(lang, '03. የምልምል ቅጥር ዕቅድ ሪፖርት (ክልል→ዞን)', '03. Recruit Quota Plan (Region→Zone)')}</option>
            <option value="recruitGantt">{t(lang, '03b. ዓመታዊ የምልምል ቅጥር ዕቅድ እና ጋንት ሪፖርት (ደረጃ+ክልል+ዞን)', '03b. Annual Recruit Plan & Gantt Report (Phase+Region+Zone)')}</option>
            <option value="payroll">{t(lang, '12. የደመወዝ ክፍያ ሪፖርት', '12. Payroll & Allowances Report')}</option>
            <option value="servicePay">{t(lang, `13. የ${activeFiscalYear} የሰራዊት አገልግሎት ክፍያ (የሚሞላቸው ብቻ)`, `13. FY ${activeFiscalYear} Service Payment (Eligible Only)`)}</option>
            <option value="retirementLaw">{t(lang, '13b. የመከላከያ ጡረታ ህግ ስሌት ሪፖርት (45–60 ዓመት)', '13b. ENDF Statutory Retirement Law (45–60 yrs)')}</option>
            <option value="heirs">{t(lang, '14. የወራሽ ቤተሰብ 100% ሪፖርት (በግለሰብ)', '14. Individual Heir Family Report (100%)')}</option>
            <option value="archive">{t(lang, '17. የማህደር እና ጎደሎ ሰነድ ሪፖርት', '17. Archive Completeness Report')}</option>
            <option value="promotions">{t(lang, '04. የማዕረግ እድገት እና የስራ ክፍል ሪፖርት', '04. Promotions & Work Unit Report')}</option>
            <option value="rankEfficiency">{t(lang, '04b. የማዕረግ ኢፊሸንሲ (የተሞላለት/ያልተሞላለት በማዕረግ ቅደም ተከተል)', '04b. Rank Efficiency (Filled vs Incomplete, Rank-Ordered)')}</option>
            <option value="audit">{t(lang, '20. የኦዲት ሎግ ሪፖርት', '20. Immutable Audit Log Report')}</option>
          </select>
          <select
            value={rankSortDir}
            onChange={(e) => setRankSortDir(e.target.value as RankSortDirection)}
            className="mt-2 w-full border border-slate-300 px-3 py-1.5 text-xs bg-white text-slate-700"
          >
            <option value="desc">{t(lang, 'በማዕረግ ቅደም ተከተል፡ ከትልቁ ማዕረግ ወደ ታች (ጄነራል → ወታደር)', 'Rank Order: Highest to Lowest (Gen → Pvt)')}</option>
            <option value="asc">{t(lang, 'በማዕረግ ቅደም ተከተል፡ ከትንሹ ማዕረግ ወደ ላይ (ወታደር → ጄነራል)', 'Rank Order: Lowest to Highest (Pvt → Gen)')}</option>
          </select>
          {selectedReportKey === 'rankEfficiency' && (
            <select
              aria-label={t(lang, 'የተሞላለት / ያልተሞላለት ማጣሪያ', 'Efficiency Completion Filter')}
              value={rankEfficiencyScope}
              onChange={(e) => setRankEfficiencyScope(e.target.value as 'all' | 'filled' | 'unfilled')}
              className="mt-2 w-full border border-slate-300 px-3 py-1.5 text-xs bg-white text-slate-800 font-medium"
            >
              <option value="all">{t(lang, 'ሁሉም (የተሞላለት እና ያልተሞላለት)', 'All (Filled & Incomplete)')}</option>
              <option value="filled">{t(lang, 'የተሞላለት ብቻ (Completed Only)', 'Filled Only (All Stay Years Complete)')}</option>
              <option value="unfilled">{t(lang, 'ያልተሞላለት ብቻ (Incomplete Only)', 'Incomplete Only (Missing Stay Years)')}</option>
            </select>
          )}
          {(selectedReportKey === 'recruitQuota' || selectedReportKey === 'recruitGantt') &&
            (state.recruitQuotaPlans ?? []).length > 0 && (
            <>
              <select
                value={selectedQuotaPlanId}
                onChange={(e) => setSelectedQuotaPlanId(e.target.value)}
                className="mt-2 w-full border border-slate-300 px-3 py-1.5 text-xs bg-white"
              >
                {(state.recruitQuotaPlans ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {t(
                      lang,
                      `${p.fiscalYearEc} ዓ.ም · ዙር ${p.intakeRound} (${p.totalTarget.toLocaleString()})`,
                      `EC ${p.fiscalYearEc} · Round ${p.intakeRound} (${p.totalTarget.toLocaleString()})`
                    )}
                  </option>
                ))}
              </select>
              {activeRecruitReportPlan && (
                <button
                  type="button"
                  onClick={() => setShowRecruitDashboardPrint(true)}
                  className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>
                    {t(
                      lang,
                      'ሙሉ ዳሽቦርድ፣ ጋንት እና 14 ክልሎች ፕሪንት (PDF / Word)',
                      'Print Full Dashboard, Gantt & 14 Regions (PDF / Word)'
                    )}
                  </span>
                </button>
              )}
            </>
          )}
          {(selectedReportKey === 'vacanciesCommand' || selectedReportKey === 'organization') && (
            <>
              <select
                aria-label={t(lang, 'ዕዝ ይምረጡ', 'Select Command')}
                value={vacancyCommandScope}
                onChange={(e) => setVacancyCommandScope(e.target.value)}
                className="mt-2 w-full border border-slate-300 px-3 py-1.5 text-xs bg-white text-slate-800"
              >
                <option value="ALL">
                  {t(lang, `ሁሉም ዕዞች (${commandUnits.length})`, `All Commands (${commandUnits.length})`)}
                </option>
                <option value="NORTH_AIR">
                  {t(lang, 'ሰሜን እና አየር ኃይል (አስቸኳይ ቅጥር)', 'North & Air Force (Priority Recruitment)')}
                </option>
                <optgroup label={t(lang, 'እያንዳንዱ ዕዝ (Individual Command)', 'Individual Commands')}>
                  {commandUnits.map((cmd) => {
                    const diff = cmd.actualCount - cmd.authorizedCount;
                    const statusSummary =
                      diff < 0
                        ? t(lang, `${Math.abs(diff).toLocaleString()} ክፍት`, `${Math.abs(diff).toLocaleString()} vac`)
                        : diff > 0
                          ? t(lang, `+${diff.toLocaleString()} ትርፍ`, `+${diff.toLocaleString()} sur`)
                          : t(lang, 'ተሟልቷል', 'Full');
                    return (
                      <option key={cmd.id} value={cmd.id}>
                        {`[${cmd.code}] ${lang === 'am' ? cmd.nameAm : cmd.nameEn} — ${statusSummary}`}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={() => setShowVacancyReportPrint(true)}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t(lang, 'የተመረጠው ዕዝ PDF ሪፖርት አሳይ', 'Open Selected Command PDF Report')}</span>
              </button>
            </>
          )}
          {selectedReportKey === 'heirs' && (
            <select
              value={heirMemberId}
              onChange={(e) => setHeirMemberId(e.target.value)}
              className="mt-2 w-full border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="ALL">{t(lang, 'ሁሉም አባላት', 'All Personnel Members')}</option>
              {sortedPersonnel.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.militaryId} · {lang === 'am' ? p.rankAm : p.rankEn} · {lang === 'am' ? p.fullNameAm : p.fullNameEn}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Live Preview Table of Selected Report */}
      <div className="border border-slate-200 bg-white overflow-x-auto">
        <div className="border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="h-4 w-4 text-slate-500" />
              <span>{lang === 'am' ? activeReport.titleAm : activeReport.titleEn}</span>
            </span>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'am' ? activeReport.subtitleAm : activeReport.subtitleEn}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {(selectedReportKey === 'vacanciesCommand' || selectedReportKey === 'organization') && (
              <button
                type="button"
                onClick={() => setShowVacancyReportPrint(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t(lang, 'የክፍት መደቦች PDF ሪፖርት (በዕዝ)', 'Command Vacancy PDF Report')}</span>
              </button>
            )}
            {(selectedReportKey === 'recruitQuota' || selectedReportKey === 'recruitGantt') &&
              activeRecruitReportPlan && (
                <button
                  type="button"
                  onClick={() => setShowRecruitDashboardPrint(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{t(lang, 'ሙሉ ዳሽቦርድ ፕሪንት', 'Printable Full Dashboard')}</span>
                </button>
              )}
            <span className="text-xs font-mono text-slate-500">
              {formatDualDate(new Date().toISOString().slice(0, 10), lang)}
            </span>
          </div>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              {activeReport.headers.map((h, i) => (
                <th key={i} className="py-2.5 px-4">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {activeReport.rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="py-2.5 px-4 text-slate-800">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activeRecruitReportPlan && (
        <RecruitDashboardPrintModal
          plan={activeRecruitReportPlan}
          candidates={state.candidates}
          lang={lang}
          open={showRecruitDashboardPrint}
          onClose={() => setShowRecruitDashboardPrint(false)}
          onExported={showToast}
        />
      )}

      <VacancyReportPrintModal
        orgUnits={state.orgUnits}
        orgPositions={state.orgPositions ?? []}
        personnel={state.personnel}
        candidates={state.candidates}
        lang={lang}
        open={showVacancyReportPrint}
        onClose={() => setShowVacancyReportPrint(false)}
        onExported={showToast}
        initialScope={vacancyCommandScope}
      />
    </div>
  );
}

export function SelfServiceModule() {
  const { state, lang, submitSelfService, updateSelfService, deleteSelfService, showToast } = useERP();
  const [activeMemberId, setActiveMemberId] = useState(state.personnel[2]?.id ?? state.personnel[0]?.id ?? '');
  const [reqType, setReqType] = useState<SelfServiceRequest['type']>('Certificate');
  const [summary, setSummary] = useState('');
  const [editing, setEditing] = useState<SelfServiceRequest | null>(null);

  const member = state.personnel.find((p) => p.id === activeMemberId) ?? state.personnel[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() || !member) return;
    submitSelfService({
      personnelId: member.id,
      type: reqType,
      summaryAm: summary.trim(),
      summaryEn: summary.trim(),
    });
    setSummary('');
  };

  const report: ReportTableData = {
    filePrefix: 'ENDF-Self-Service-Requests',
    titleAm: 'የራስ-አገልግሎት ፖርታል ጥያቄዎች ሪፖርት',
    titleEn: 'Member Self-Service Requests Report',
    headers: ['Type', 'Summary', 'Submitted Date', 'Status'],
    rows: state.selfServiceRequests.map((r) => [
      r.type,
      lang === 'am' ? r.summaryAm : r.summaryEn,
      formatDualDate(r.submittedDate, lang),
      r.status,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="19"
        titleAm="የራስ-አገልግሎት ፖርታል (ለአባላት)"
        titleEn="Member Self-Service Portal"
        subtitleAm="ሙሉ CRUD የራስ-አገልግሎት ጥያቄዎች (ማቅረብ፣ ማስተካከል፣ ማጽደቅ፣ መሰረዝ) እና በPDF/Word ሪፖርት።"
        subtitleEn="Full CRUD self-service requests with supervisor approval and PDF/Word export."
        lang={lang}
        action={<ReportExportToolbar report={report} lang={lang} onExported={showToast} />}
      />

      {member && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <UserCircle2 className="h-4 w-4" />
                {t(lang, 'በአባል እይታ ሞክር', 'Preview As Member')}
              </span>
              <select value={activeMemberId} onChange={(e) => setActiveMemberId(e.target.value)} className="border border-slate-300 px-2.5 py-1 text-xs bg-white">
                {state.personnel.map((p) => (
                  <option key={p.id} value={p.id}>{p.militaryId}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-4 border-t border-slate-200 pt-4">
              <PortraitAvatar src={member.photoUrl} alt={member.fullNameEn} size="lg" />
              <div>
                <div className="text-xs font-mono text-slate-500">{member.militaryId}</div>
                <div className="text-base font-semibold text-slate-900">{lang === 'am' ? member.fullNameAm : member.fullNameEn}</div>
                <div className="text-xs text-slate-600 mt-0.5">{lang === 'am' ? member.unitNameAm : member.unitNameEn}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 text-xs">
              <div>
                <div className="text-slate-500">{t(lang, 'ቀሪ ፈቃድ', 'Remaining Leave')}</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-slate-900 tabular-nums">{member.leaveBalanceDays} {t(lang, 'ቀናት', 'days')}</div>
              </div>
              <div>
                <div className="text-slate-500">{t(lang, 'ግምገማ', 'Latest Appraisal')}</div>
                <div className="mt-0.5 text-lg font-mono font-semibold text-emerald-700 tabular-nums">{member.latestAppraisalScore}/100</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-slate-200 bg-white p-6 space-y-5">
            <h3 className="text-sm font-semibold text-slate-900">{t(lang, 'አዲስ ጥያቄ አቅርብ', 'Submit Self-Service Request')}</h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={reqType} onChange={(e) => setReqType(e.target.value as SelfServiceRequest['type'])} className="border border-slate-300 px-3 py-2 text-xs bg-white">
                  <option value="Certificate">{t(lang, 'የአገልግሎት ሰርተፊኬት', 'Service Certificate')}</option>
                  <option value="Data Correction">{t(lang, 'የመረጃ ማስተካከያ', 'Data Correction')}</option>
                  <option value="Leave Inquiry">{t(lang, 'የፈቃድ ጥያቄ', 'Leave Request')}</option>
                </select>
                <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder={t(lang, 'ዝርዝር መግለጫ...', 'Describe request...')} className="sm:col-span-2 border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#1B4332] text-white">{t(lang, 'ጥያቄ ላክ', 'Submit Request')}</button>
            </form>

            {editing && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateSelfService(editing.id, editing);
                  setEditing(null);
                }}
                className="border border-slate-200 bg-slate-50 p-3 flex gap-2 items-center text-xs"
              >
                <input value={editing.summaryAm} onChange={(e) => setEditing({ ...editing, summaryAm: e.target.value, summaryEn: e.target.value })} className="flex-1 border border-slate-300 bg-white px-2.5 py-1.5" />
                <button type="submit" className="px-3 py-1.5 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
                <button type="button" onClick={() => setEditing(null)} className="px-3 py-1.5 border border-slate-300">{t(lang, 'ተው', 'Cancel')}</button>
              </form>
            )}

            <div className="border-t border-slate-200 pt-4">
              <div className="text-xs font-semibold text-slate-700 mb-2">{t(lang, 'የቀረቡ ጥያቄዎች', 'Submitted Requests')}</div>
              <div className="divide-y divide-slate-200 text-xs">
                {state.selfServiceRequests.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">{r.type} — {lang === 'am' ? r.summaryAm : r.summaryEn}</div>
                      <div className="text-slate-500 font-mono mt-0.5">{formatDualDate(r.submittedDate, lang)}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusText tone={r.status === 'Approved' ? 'success' : 'warning'} label={r.status} />
                      {r.status !== 'Approved' && (
                        <button onClick={() => updateSelfService(r.id, { status: 'Approved' })} className="p-1 border border-slate-200 text-emerald-700 hover:bg-emerald-50" title="Approve">
                          <Check className="h-3 w-3" />
                        </button>
                      )}
                      <button onClick={() => setEditing(r)} className="p-1 border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit"><Pencil className="h-3 w-3" /></button>
                      <button onClick={() => deleteSelfService(r.id)} className="p-1 border border-slate-200 text-red-700 hover:bg-red-50" title="Delete"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
