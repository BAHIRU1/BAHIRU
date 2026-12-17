import React, { useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  FileSignature,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  Wifi,
  Plus,
  Pencil,
  Trash2,
  Mail,
  Database,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { ROLE_LABELS, t } from '../i18n/translations';
import { formatDualDate, formatEthiopicDateTime } from '../utils/ethiopianCalendar';
import { ModuleHeader, StatusText } from '../components/UIPrimitives';
import { ReportExportToolbar } from '../components/ReportExportToolbar';
import { OracleDataImportModal } from '../components/OracleDataImportModal';
import { ModuleId, UserRole, WorkflowItem } from '../types/erp';

export function RBACModule() {
  const { state, lang, role, setRole, showToast } = useERP();
  const [mfaVerified, setMfaVerified] = useState(true);

  const report = {
    filePrefix: 'ENDF-Audit-Log',
    titleAm: 'የማይሰረዝ የኦዲት ሎግ ሪፖርት',
    titleEn: 'Immutable Security & Audit Log Report',
    headers: ['Timestamp', 'Role', 'Module', 'Action', 'Target', 'Clearance'],
    rows: state.auditLogs.slice(0, 50).map((l) => [
      formatEthiopicDateTime(l.timestamp, lang),
      l.actorRole,
      l.module,
      l.action,
      l.target,
      l.clearanceContext,
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="20"
        titleAm="የተጠቃሚ፣ የሚና (RBAC) እና የማይሰረዝ ኦዲት ሎግ"
        titleEn="Users, RBAC & Immutable Audit Log"
        subtitleAm="በሚና ላይ የተመሰረተ መዳረሻ (RBAC)፣ የሚስጥር ደረጃ ቁጥጥር፣ MFA እና የማይሰረዝ የኦዲት ሎግ በPDF/Word/Excel ማውጫ።"
        subtitleEn="Role-based access control, clearance tiers, MFA verification, and immutable audit log export."
        lang={lang}
        action={<ReportExportToolbar report={report} lang={lang} onExported={showToast} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {t(lang, 'የስራ ሚና እና የሚስጥር ደረጃ ማስመሰያ', 'Active Role & Clearance Matrix')}
            </h3>
            <button onClick={() => setMfaVerified((v) => !v)} className="text-xs font-medium text-[#1B4332] hover:underline">
              {mfaVerified ? t(lang, 'MFA ተረጋግጧል', 'MFA Verified') : t(lang, 'MFA አረጋግጥ', 'Verify MFA')}
            </button>
          </div>
          <div className="space-y-2">
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((rKey) => {
              const info = ROLE_LABELS[rKey];
              const active = role === rKey;
              return (
                <button
                  key={rKey}
                  onClick={() => setRole(rKey)}
                  className={`w-full text-left border px-3.5 py-2.5 transition-colors flex items-center justify-between ${
                    active ? 'border-[#1B4332] bg-emerald-950/[0.04]' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{lang === 'am' ? info.am : info.en}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {t(lang, 'ሚስጥር ደረጃ', 'Clearance')}: {info.clearance}
                    </div>
                  </div>
                  {active && <ShieldCheck className="h-4 w-4 text-[#1B4332]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 border border-slate-200 bg-white overflow-x-auto">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t(lang, 'የማይሰረዝ የኦዲት ሎግ', 'Immutable Audit Log')}</h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{state.auditLogs.length} {t(lang, 'መዝገቦች', 'entries')}</span>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">{t(lang, 'ጊዜ', 'Timestamp')}</th>
                <th className="py-2.5 px-4">{t(lang, 'ሚና', 'Actor')}</th>
                <th className="py-2.5 px-4">{t(lang, 'ድርጊት', 'Action')}</th>
                <th className="py-2.5 px-4">{t(lang, 'ኢላማ', 'Target')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {state.auditLogs.slice(0, 14).map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">{formatEthiopicDateTime(log.timestamp, lang)}</td>
                  <td className="py-2.5 px-4 text-slate-800">{log.actorRole}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-900">{log.action}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{log.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function WorkflowModule() {
  const { state, lang, createWorkflow, updateWorkflow, deleteWorkflow, signWorkflow, showToast } = useERP();
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<WorkflowItem | null>(null);
  const [moduleName, setModuleName] = useState('Promotions');
  const [titleAm, setTitleAm] = useState('');
  const [requesterAm, setRequesterAm] = useState('የሰው ሃብት ዋና መምሪያ');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAm.trim()) return;
    createWorkflow({
      module: moduleName,
      titleAm: titleAm.trim(),
      titleEn: titleAm.trim(),
      requesterAm,
      requesterEn: requesterAm,
      stepCurrent: 1,
      stepTotal: 3,
      digitalSealSigned: false,
      status: 'In Review',
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setTitleAm('');
    setShowAdd(false);
  };

  const report = {
    filePrefix: 'ENDF-Workflows',
    titleAm: 'የዲጂታል ስራ ፍሰት እና ማህተም ሪፖርት',
    titleEn: 'Digital Workflows & Signatures Report',
    headers: ['Module', 'Title', 'Requester', 'Step', 'Sealed', 'Status', 'Created'],
    rows: state.workflows.map((w) => [
      w.module,
      lang === 'am' ? w.titleAm : w.titleEn,
      lang === 'am' ? w.requesterAm : w.requesterEn,
      `${w.stepCurrent}/${w.stepTotal}`,
      w.digitalSealSigned ? 'Yes' : 'No',
      w.status,
      formatDualDate(w.createdAt, lang),
    ]),
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="21"
        titleAm="የስራ ፍሰት፣ ዲጂታል ፊርማ እና ማህተም"
        titleEn="Digital Workflows, Signatures & Official Seals"
        subtitleAm="ሙሉ CRUD የስራ ፍሰት፣ ዲጂታል ፊርማ እና የአዛዥ ማህተም ማጽደቂያ እና PDF/Word ሪፖርት።"
        subtitleEn="Full workflow CRUD, digital command signatures, and PDF/Word/Excel export."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={report} lang={lang} onExported={showToast} />
            <button onClick={() => setShowAdd((v) => !v)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ የስራ ፍሰት', 'New Workflow')}</span>
            </button>
          </div>
        }
      />

      {showAdd && (
        <form onSubmit={handleCreate} className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
          <input value={moduleName} onChange={(e) => setModuleName(e.target.value)} placeholder="Module" className="border border-slate-300 px-3 py-2" />
          <input value={titleAm} onChange={(e) => setTitleAm(e.target.value)} placeholder={t(lang, 'የማጽደቂያ ርዕስ *', 'Workflow Title *')} className="border border-slate-300 px-3 py-2" />
          <input value={requesterAm} onChange={(e) => setRequesterAm(e.target.value)} placeholder={t(lang, 'አቅራቢ', 'Requester')} className="border border-slate-300 px-3 py-2" />
          <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'ፍጠር', 'Create')}</button>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateWorkflow(editing.id, editing);
            setEditing(null);
          }}
          className="border border-slate-300 bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <input value={editing.titleAm} onChange={(e) => setEditing({ ...editing, titleAm: e.target.value, titleEn: e.target.value })} className="sm:col-span-2 border border-slate-300 px-3 py-2" />
          <input type="number" min={1} max={editing.stepTotal} value={editing.stepCurrent} onChange={(e) => setEditing({ ...editing, stepCurrent: Number(e.target.value) })} className="border border-slate-300 px-3 py-2 font-mono" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditing(null)} className="px-3 py-2 border border-slate-300">{t(lang, 'ሰርዝ', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 bg-[#1B4332] text-white">{t(lang, 'አስቀምጥ', 'Save')}</button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 bg-white divide-y divide-slate-200">
        {state.workflows.map((wf) => (
          <div key={wf.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-slate-500">
                {wf.module} · {formatDualDate(wf.createdAt, lang)} ·{' '}
                {t(lang, `ደረጃ ${wf.stepCurrent}/${wf.stepTotal}`, `Step ${wf.stepCurrent}/${wf.stepTotal}`)}
              </div>
              <div className="mt-1 text-base font-medium text-slate-900">{lang === 'am' ? wf.titleAm : wf.titleEn}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                {t(lang, 'አቅራቢ', 'Requester')}: {lang === 'am' ? wf.requesterAm : wf.requesterEn}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusText tone={wf.status === 'Completed' ? 'success' : 'warning'} label={wf.digitalSealSigned ? t(lang, 'ዲጂታል ማህተም ተደርጓል', 'Digitally Sealed') : wf.status} />
              {!wf.digitalSealSigned && (
                <button onClick={() => signWorkflow(wf.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white">
                  <FileSignature className="h-3.5 w-3.5" />
                  <span>{t(lang, 'ፈርም እና አትም', 'Sign & Seal')}</span>
                </button>
              )}
              <button onClick={() => setEditing(wf)} className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>
              <button onClick={() => deleteWorkflow(wf.id)} className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IntegrationsModule() {
  const {
    state,
    lang,
    isOffline,
    setIsOffline,
    pendingSyncCount,
    lastSyncedAt,
    syncNow,
    triggerBackup,
    setActiveModule,
  } = useERP();
  const [showOracleImport, setShowOracleImport] = useState(false);

  const integrations = [
    {
      nameAm: 'የፋይናንስ እና በጀት ሞጁል (ERP Finance)',
      nameEn: 'Defense Finance & Budget ERP',
      scopeAm: 'ወርሃዊ ደመወዝ፣ አበል፣ ግብር እና የበጀት ቁጥጥር ሲንክ',
      scopeEn: 'Automated payroll, duty allowance, and budget commitment sync',
      status: 'Connected (On-Premise LAN)',
    },
    {
      nameAm: 'የሎጂስቲክስ እና ንብረት ሞጁል',
      nameEn: 'Logistics & Ordnance Supply ERP',
      scopeAm: 'በዝውውር እና ሰናብት ወቅት የመሳሪያ እና ንብረት ርክክብ ማረጋገጫ',
      scopeEn: 'Mandatory equipment/ordnance handover clearance on transfer or discharge',
      status: 'Connected (On-Premise LAN)',
    },
    {
      nameAm: 'የጦር ኃይሎች ሆስፒታል እና የጤና ተቋማት',
      nameEn: 'Armed Forces Hospitals Network',
      scopeAm: 'የጤና ምድብ (A1–C) እና የአካል ጉዳት ቦርድ ውጤት በምስጠራ',
      scopeEn: 'Encrypted medical board fitness & disability feed',
      status: 'Connected (Encrypted TLS)',
    },
    {
      nameAm: 'የጡረታ ተቋም እና ንግድ ባንክ (CBE)',
      nameEn: 'Pension Agency & Commercial Bank Interface',
      scopeAm: 'የጡረታ መዋጮ እና የደመወዝ ክፍያ ባች ፋይል',
      scopeEn: 'Pension contribution & CBE salary batch settlement',
      status: 'Batch File Ready',
    },
    {
      nameAm: 'ብሔራዊ መታወቂያ (ፋይዳ / Fayda NID)',
      nameEn: 'Fayda National Digital ID Gateway',
      scopeAm: 'በቅጥር ወቅት የተባዛ ማንነት ማረጋገጫ (ተፈቅዶ ከሆነ)',
      scopeEn: 'Authorized biometric/FIN identity verification on recruitment',
      status: 'Policy Gated',
    },
    {
      nameAm: 'የማህደር ስካን እና OCR ሲስተም',
      nameEn: 'High-Speed Archive Scanner & Ethiopic OCR',
      scopeAm: 'የወረቀት ማህደሮችን በቀጥታ ወደ ሞጁል 17 ማስገባት',
      scopeEn: 'Direct ingest pipeline into Archive Module 17',
      status: 'Active Pipeline',
    },
  ];

  const phases: {
    phaseAm: string;
    phaseEn: string;
    mods: { id: ModuleId; labelAm: string; labelEn: string }[];
  }[] = [
    {
      phaseAm: 'ደረጃ 1 (መሰረት)',
      phaseEn: 'Phase 1 (Foundation)',
      mods: [
        { id: 'personnel', labelAm: '01. የአባላት ዋና መረጃ', labelEn: '01. Personnel Master' },
        { id: 'organization', labelAm: '02. አደረጃጀት እና መደብ', labelEn: '02. Organization' },
        { id: 'archive', labelAm: '17. ማህደር ዲጂታላይዜሽን', labelEn: '17. Archive Digitization' },
        { id: 'rbac', labelAm: '20. ደህንነት እና RBAC', labelEn: '20. Security & RBAC' },
      ],
    },
    {
      phaseAm: 'ደረጃ 2 (ዋና የስራ ሂደት)',
      phaseEn: 'Phase 2 (Core Operations)',
      mods: [
        { id: 'promotions', labelAm: '04. ማዕረግ እና እድገት', labelEn: '04. Promotions' },
        { id: 'transfers', labelAm: '05. ዝውውር እና ምደባ', labelEn: '05. Transfers' },
        { id: 'training', labelAm: '06. ስልጠና እና ትምህርት', labelEn: '06. Training' },
        { id: 'leave', labelAm: '10. ፈቃድ ክትትል', labelEn: '10. Leave Tracking' },
        { id: 'workflow', labelAm: '21. የስራ ፍሰት', labelEn: '21. Workflows' },
      ],
    },
    {
      phaseAm: 'ደረጃ 3 (ልዩ አገልግሎቶች)',
      phaseEn: 'Phase 3 (Specialized HR)',
      mods: [
        { id: 'payroll', labelAm: '12. ደመወዝ በይነገጽ', labelEn: '12. Payroll' },
        { id: 'appraisal', labelAm: '07. የሥራ አፈጻጸም', labelEn: '07. Appraisal' },
        { id: 'discipline', labelAm: '08. ዲሲፕሊን', labelEn: '08. Discipline' },
        { id: 'awards', labelAm: '09. ሽልማት እና ኒሻን', labelEn: '09. Awards' },
        { id: 'medical', labelAm: '11. ጤና እና ህክምና', labelEn: '11. Medical' },
        { id: 'retirement', labelAm: '13. ጡረታ እና ሰናብት', labelEn: '13. Retirement' },
      ],
    },
    {
      phaseAm: 'ደረጃ 4 (ትንተና እና ራስ-አገልግሎት)',
      phaseEn: 'Phase 4 (Intelligence & Portal)',
      mods: [
        { id: 'planning', labelAm: '15. የሰው ኃይል እቅድ', labelEn: '15. Planning' },
        { id: 'reports', labelAm: '18. ሪፖርት እና ዳሽቦርድ', labelEn: '18. Reports' },
        { id: 'selfservice', labelAm: '19. ራስ-አገልግሎት', labelEn: '19. Self-Service' },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="22"
        titleAm="ውህደቶች፣ ከመስመር ውጭ ሲንክ፣ ምትኬ እና የትግበራ ደረጃዎች"
        titleEn="Integrations, On-Premise Sync, Backup & Roadmap"
        subtitleAm="የውጭ ክላውድ ጥገኝነት የሌለው የሀገር ውስጥ ዳታ ሴንተር፣ ከመስመር ውጭ ሲንክ እና የ3-ቅጂ ምትኬ አስተዳደር።"
        subtitleEn="Zero-cloud on-premise architecture, field unit offline synchronization queue, 3-copy DR backup, and 4-phase rollout."
        lang={lang}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {isOffline ? <WifiOff className="h-4 w-4 text-amber-700" /> : <Wifi className="h-4 w-4 text-emerald-700" />}
              <span>{t(lang, 'ከመስመር ውጭ አቅም (Field Unit Offline Sync)', 'Offline Field Unit Sync')}</span>
            </div>
            <StatusText tone={isOffline ? 'warning' : 'success'} label={isOffline ? t(lang, 'ከመስመር ውጭ', 'Offline') : t(lang, 'ከዋና ሰርቨር ጋር ተገናኝቷል', 'Connected')} />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t(lang, 'ኢንተርኔት ለሌላቸው ክፍሎች በውስጥ መሳሪያ ላይ መዝግቦ ኔትወርክ ሲገኝ ወደ ዋናው ሲስተም ሲንክ ያደርጋል።', 'Queues records offline in disconnected units and syncs when HQ LAN returns.')}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button onClick={() => setIsOffline(!isOffline)} className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50">
              {isOffline ? t(lang, 'ኔትወርክ መልስ (Online)', 'Switch Online') : t(lang, 'ከመስመር ውጭ ሞክር (Offline)', 'Simulate Offline')}
            </button>
            <button onClick={syncNow} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1B4332] text-white">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t(lang, `አሁን ሲንክ አድርግ (${pendingSyncCount})`, `Sync Now (${pendingSyncCount})`)}</span>
            </button>
          </div>
          <div className="text-[11px] font-mono text-slate-500">{t(lang, 'የመጨረሻ ሲንክ', 'Last Sync')}: {formatEthiopicDateTime(lastSyncedAt, lang)}</div>
        </div>

        <div className="border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <HardDrive className="h-4 w-4 text-slate-600" />
              <span>{t(lang, 'የሀገር ውስጥ ዳታ ሴንተር እና 3-ቅጂ ምትኬ', 'On-Premise Storage & 3-Copy Backup')}</span>
            </div>
            <StatusText tone="success" label="AES-256 + TLS" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t(lang, 'ቢያንስ ሶስት ቅጂ ምትኬ (ዋና ዳታ ሴንተር፣ ሁለተኛ ቦታ እና ከመስመር ውጭ ማህደር) የውጭ ክላውድ ጥገኝነት ሳይኖር ይያዛል።', 'Maintains three independent backup copies with zero external cloud dependency.')}
          </p>
          <div className="flex items-center justify-between pt-1">
            <button onClick={triggerBackup} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white">
              <DatabaseBackup className="h-3.5 w-3.5" />
              <span>{t(lang, 'የ3-ቅጂ ምትኬ አሁን ፍጠር', 'Create 3-Copy DR Backup')}</span>
            </button>
            <span className="text-[11px] font-mono text-slate-500">{formatDualDate(state.lastBackupAt.slice(0, 10), lang)}</span>
          </div>
        </div>
      </div>

      <div className="border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Mail className="h-4 w-4 text-[#1B4332]" />
            <span>{t(lang, 'Google Gmail ኦፊሴላዊ መልዕክት ማስተላለፊያ', 'Google Workspace Gmail Dispatch')}</span>
          </div>
          <p className="text-xs text-slate-600">
            {t(
              lang,
              'በፈቃድዎ በGoogle በመግባት የGmail ገቢ መልዕክቶችን ለማንበብ፣ ረቂቆችን ለማዘጋጀት እና ኦፊሴላዊ ኢሜይሎችን ለመላክ።',
              'Sign in with Google to read, search, draft, and send official HR emails directly from Gmail.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveModule('gmail')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
        >
          <Mail className="h-3.5 w-3.5" />
          <span>{t(lang, 'ጂሜይል ክፈት (ሞጁል 23)', 'Open Gmail (Module 23)')}</span>
        </button>
      </div>

      <div className="border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Database className="h-4 w-4 text-[#1B4332]" />
            <span>{t(lang, 'ከOracle 10g ቴብል የአባላት የቅጥር ውል ዳታ ማስገቢያ (Data Migration)', 'Oracle 10g Table & Contract Importer')}</span>
          </div>
          <p className="text-xs text-slate-600">
            {t(
              lang,
              'ከOracle 10g ዳታቤዝ በCSV, TSV ወይም SQL INSERT የተላኩ የአባላት የቅጥር ውል ቴብሎችን በቀጥታ ወደ ሞጁል 01 እና 03 ያስገቡ።',
              'Import legacy member contract tables exported from Oracle 10g (CSV, TSV, or SQL INSERT dumps) directly into Modules 01 & 03.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowOracleImport(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
        >
          <Database className="h-3.5 w-3.5" />
          <span>{t(lang, 'ከOracle 10g ዳታ አስገባ', 'Open Oracle 10g Importer')}</span>
        </button>
      </div>

      <div className="border border-slate-200 bg-white overflow-x-auto">
        <div className="border-b border-slate-200 px-5 py-3.5 text-sm font-semibold text-slate-900">{t(lang, 'የውስጥ እና የአጋር ተቋማት ውህደቶች', 'ERP & Institutional Integrations')}</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-2.5 px-4">{t(lang, 'ሲስተም / ተቋም', 'System / Agency')}</th>
              <th className="py-2.5 px-4">{t(lang, 'ዓላማ', 'Scope')}</th>
              <th className="py-2.5 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {integrations.map((intg, idx) => (
              <tr key={idx}>
                <td className="py-3 px-4 font-medium text-slate-900">{lang === 'am' ? intg.nameAm : intg.nameEn}</td>
                <td className="py-3 px-4 text-slate-600">{lang === 'am' ? intg.scopeAm : intg.scopeEn}</td>
                <td className="py-3 px-4"><StatusText tone="success" label={intg.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border border-slate-200 bg-white p-5 space-y-4">
        <div className="text-sm font-semibold text-slate-900">{t(lang, 'ሠ. የትግበራ ደረጃ ጥቆማ (4-Phase Rollout Map)', '4-Phase Implementation Roadmap')}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {phases.map((ph, i) => (
            <div key={i} className="border border-slate-200 p-4 bg-slate-50/40 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1B4332]" />
                <span>{lang === 'am' ? ph.phaseAm : ph.phaseEn}</span>
              </div>
              <div className="space-y-1.5">
                {ph.mods.map((m) => (
                  <button key={m.id} onClick={() => setActiveModule(m.id)} className="block w-full text-left text-xs text-slate-700 hover:text-[#1B4332] hover:underline">
                    {lang === 'am' ? m.labelAm : m.labelEn}
                  </button>
                ))}
              </div>
            </div>
          ))}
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
