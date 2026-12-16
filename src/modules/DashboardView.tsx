import React, { useState } from 'react';
import { ArrowRight, Calendar, FileCheck2, Printer, ShieldAlert, Users, ArrowLeftRight } from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { ENDF_CREST_IMAGE } from '../data/seedData';
import { t } from '../i18n/translations';
import {
  ethiopicToIso,
  formatDualDate,
} from '../utils/ethiopianCalendar';
import { EthiopianDateInput } from '../components/EthiopianDateInput';
import { StatusText } from '../components/UIPrimitives';
import { VacancyReportPrintModal } from '../components/VacancyReportPrintModal';

export function DashboardView() {
  const { state, lang, setActiveModule, isOffline, pendingSyncCount, syncNow, showToast } = useERP();
  const [showVacancyReportModal, setShowVacancyReportModal] = useState(false);
  const [selectedVacancyScope, setSelectedVacancyScope] = useState<string>('ALL');

  const todayIso = new Date().toISOString().slice(0, 10);
  // Ethiopian calendar primary selector state
  const [convIso, setConvIso] = useState(todayIso);

  const totalAuthorized = state.orgUnits
    .filter((u) => u.level === 'Command')
    .reduce((acc, u) => acc + u.authorizedCount, 0);
  const totalActual = state.orgUnits
    .filter((u) => u.level === 'Command')
    .reduce((acc, u) => acc + u.actualCount, 0);
  const vacancyCount = Math.max(0, totalAuthorized - totalActual);
  const fillRate = totalAuthorized > 0 ? ((totalActual / totalAuthorized) * 100).toFixed(1) : '0.0';

  const pendingWorkflows = state.workflows.filter((w) => w.status !== 'Completed').length;
  const expiringTrainings = state.trainings.filter((tr) => tr.status === 'Expiring Soon').length;
  const renewalClearances = state.clearances.filter((c) => c.status === 'Renewal Due').length;
  const missingDocsCount = state.archiveDocuments.filter((d) => !d.completenessVerified).length;

  const commands = state.orgUnits.filter((u) => u.level === 'Command');

  return (
    <div className="space-y-8">
      {/* Command Hero / Institutional Header Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 bg-white">
        <div className="lg:col-span-8 p-6 lg:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>{t(lang, 'የኢትዮጵያ መከላከያ ሰራዊት', 'Ethiopian National Defense Force')}</span>
              <span aria-hidden="true">·</span>
              <span>{t(lang, 'በሀገር ውስጥ ዳታ ሴንተር (On-Premise)', 'On-Premise Data Center')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDualDate(todayIso, lang)}</span>
            </div>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
              {t(
                lang,
                'የሰው ሃብት ዋና መምሪያ ERP የአዛዥ ዳሽቦርድ',
                'Defense Human Resources Command ERP'
              )}
            </h1>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
              {t(
                lang,
                '22ቱን የሰው ሃብት፣ የማህደር ዲጂታላይዜሽን፣ የደመወዝ፣ የስራ ፍሰት እና የሚስጥር ደረጃ ቁጥጥር ሞጁሎችን በአንድ የተቀናጀ ሲስተም ያስተዳድሩ።',
                'Unified on-premise HR operations across all 22 military personnel, archive digitization, payroll, readiness, and clearance modules.'
              )}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => setActiveModule('personnel')}
              className="px-4 py-2 text-sm font-medium bg-[#1B4332] text-white hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'የአባላት ዋና መዝገብ', 'Open Personnel Registry')}
            </button>
            <button
              onClick={() => setActiveModule('archive')}
              className="px-4 py-2 text-sm font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'የማህደር ዲጂታላይዜሽን (ሞጁል 17)', 'Archive Digitization (M17)')}
            </button>
            {isOffline && pendingSyncCount > 0 && (
              <button
                onClick={syncNow}
                className="px-4 py-2 text-sm font-medium bg-amber-700 text-white hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
              >
                {t(lang, `ከመስመር ውጭ ${pendingSyncCount} መዝገብ ሲንክ አድርግ`, `Sync ${pendingSyncCount} Offline Edits`)}
              </button>
            )}
          </div>
        </div>

        {/* Right Crest & Dual Calendar Utility */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50/70 p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src={ENDF_CREST_IMAGE}
              alt="ENDF Command Crest"
              referrerPolicy="no-referrer"
              className="h-14 w-14 border border-slate-200 bg-white object-contain p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">
                {t(lang, 'የሰው ሃብት ዋና መምሪያ', 'Defense HR Directorate')}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {t(lang, '22 የተቀናጁ ሞጁሎች · 4 የትግበራ ደረጃዎች', '22 Integrated Modules · 4 Phases')}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                {t(lang, 'የኢትዮጵያ ቀን መቁጠሪያ', 'Ethiopian Calendar')}
              </span>
              <span className="font-mono text-slate-500 tabular-nums">{t(lang, 'ዓ.ም', 'EC')}</span>
            </div>
            <div className="mt-2.5 space-y-2">
              <EthiopianDateInput valueIso={convIso} onChangeIso={setConvIso} lang={lang} />
              <div className="border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900">
                {formatDualDate(convIso, lang)}
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConvIso(ethiopicToIso({ year: 2019, month: 1, day: 1 }))}
                className="text-[11px] text-[#1B4332] hover:underline"
              >
                {t(lang, '1 መስከረም 2019', 'Meskerem 1, 2019')}
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => setConvIso(new Date().toISOString().slice(0, 10))}
                className="text-[11px] text-[#1B4332] hover:underline"
              >
                {t(lang, 'ዛሬ', 'Today')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'ጠቅላላ የተመደበ ኃይል (Actual)', 'Active Command Strength')}</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {totalActual.toLocaleString('en-US')}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {t(lang, `ከተፈቀደው ${totalAuthorized.toLocaleString()} (${fillRate}%)`, `of ${totalAuthorized.toLocaleString()} authorized (${fillRate}%)`)}
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{t(lang, 'ክፍት መደቦች (Vacancies)', 'Open Establishment Posts')}</span>
              <ArrowLeftRight className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {vacancyCount.toLocaleString('en-US')}
            </div>
            <div className="mt-1 text-xs text-amber-700">
              {t(lang, 'በሰሜን እና አየር ኃይል ዕዝ ቅጥር ይፈልጋል', 'Recruitment & rotation allocation active')}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowVacancyReportModal(true)}
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap w-fit"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t(lang, 'በሪፖርት አሳይ (PDF)', 'Vacancy Report (PDF)')}</span>
          </button>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'ማጽደቅ የሚጠብቁ የስራ ፍሰቶች', 'Pending Command Approvals')}</span>
            <FileCheck2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {pendingWorkflows + state.leaveRequests.filter((l) => l.status === 'Pending').length}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {t(lang, `${pendingWorkflows} ዲጂታል ፊርማ · ፈቃድ/ዝውውር`, `${pendingWorkflows} digital seals · leave & transfers`)}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{t(lang, 'ማንቂያዎች (ማደስ እና ማህደር)', 'Compliance & Renewal Alerts')}</span>
            <ShieldAlert className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {expiringTrainings + renewalClearances + missingDocsCount}
          </div>
          <div className="mt-1 text-xs text-red-700">
            {t(
              lang,
              `${renewalClearances} ደህንነት · ${expiringTrainings} ሰርተፊኬት · ${missingDocsCount} ማህደር`,
              `${renewalClearances} clearance · ${expiringTrainings} cert · ${missingDocsCount} archive`
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Command Establishment Table + Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t(lang, 'በዕዝ ደረጃ የተፈቀደ እና የተመደበ ኃይል ንፅፅር', 'Establishment vs. Actual Strength by Command')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(lang, 'ሞጁል 2 እና 15 — ክፍት መደብ እና ትርፍ ቁጥር ክትትል', 'Modules 2 & 15 — Vacancy and surplus tracking')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                aria-label={t(lang, 'ዕዝ ይምረጡ', 'Select Command')}
                value={selectedVacancyScope}
                onChange={(e) => setSelectedVacancyScope(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 max-w-[230px]"
              >
                <option value="ALL">
                  {t(lang, `ሁሉም ዕዞች (${commands.length})`, `All Commands (${commands.length})`)}
                </option>
                <option value="NORTH_AIR">
                  {t(lang, 'ሰሜን እና አየር ኃይል (አስቸኳይ)', 'North & Air Force (Priority)')}
                </option>
                <optgroup label={t(lang, 'እያንዳንዱ ዕዝ (Individual Command)', 'Individual Commands')}>
                  {commands.map((cmd) => {
                    const diff = cmd.actualCount - cmd.authorizedCount;
                    const gapLabel =
                      diff < 0
                        ? t(lang, `${Math.abs(diff).toLocaleString()} ክፍት`, `${Math.abs(diff).toLocaleString()} vac`)
                        : diff > 0
                          ? t(lang, `+${diff.toLocaleString()} ትርፍ`, `+${diff.toLocaleString()} sur`)
                          : t(lang, 'ተሟልቷል', 'Full');
                    return (
                      <option key={cmd.id} value={cmd.id}>
                        {`[${cmd.code}] ${lang === 'am' ? cmd.nameAm : cmd.nameEn} (${gapLabel})`}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={() => setShowVacancyReportModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3 w-3" />
                <span>{t(lang, 'የክፍት መደቦች ሪፖርት (PDF)', 'Vacancy Report (PDF)')}</span>
              </button>
              <button
                onClick={() => setActiveModule('organization')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1B4332] hover:underline whitespace-nowrap shrink-0"
              >
                <span>{t(lang, 'ሙሉ መዋቅር', 'Full Tree')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">{t(lang, 'ዕዝ / ክፍል', 'Command')}</th>
                  <th className="py-2.5 px-4">{t(lang, 'አዛዥ', 'Commander')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተፈቀደ', 'Authorized')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'የተመደበ', 'Actual')}</th>
                  <th className="py-2.5 px-4 text-right">{t(lang, 'ልዩነት', 'Variance')}</th>
                  <th className="py-2.5 px-4">{t(lang, 'ሁኔታ', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {commands.map((cmd) => {
                  const diff = cmd.actualCount - cmd.authorizedCount;
                  return (
                    <tr key={cmd.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        <div>{lang === 'am' ? cmd.nameAm : cmd.nameEn}</div>
                        <div className="text-xs font-mono text-slate-500">{cmd.code}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {lang === 'am' ? cmd.commanderAm : cmd.commanderEn}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {cmd.authorizedCount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {cmd.actualCount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span className={diff > 0 ? 'text-amber-700' : diff < 0 ? 'text-slate-600' : 'text-emerald-700'}>
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {diff > 0 ? (
                          <StatusText tone="warning" label={t(lang, 'ትርፍ ቁጥር', 'Surplus')} />
                        ) : Math.abs(diff) > 400 ? (
                          <StatusText tone="danger" label={t(lang, 'ክፍት መደብ', 'Vacancy Alert')} />
                        ) : (
                          <StatusText tone="success" label={t(lang, 'መደበኛ', 'Nominal')} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Priority Action Queue & Implementation Phases */}
        <div className="lg:col-span-4 space-y-6">
          <div className="border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {t(lang, 'ቀጣይ የአዛዥ ውሳኔዎች', 'Action Queue')}
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              <button
                onClick={() => setActiveModule('promotions')}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {t(lang, 'የእድገት ኮሚቴ ውሳኔ', 'Promotion Committee Queue')}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {state.promotions.filter((p) => p.stage !== 'Approved').length}{' '}
                    {t(lang, 'በመጠባበቅ ላይ ያሉ እጩዎች', 'candidates pending')}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>

              <button
                onClick={() => setActiveModule('transfers')}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {t(lang, 'የዝውውር እና ምደባ ትእዛዝ', 'Transfer Orders & Allowance Sync')}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {state.transfers.filter((tr) => tr.status === 'Requested').length}{' '}
                    {t(lang, 'ማጽደቅ የሚፈልጉ', 'pending approval')}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>

              <button
                onClick={() => setActiveModule('retirement')}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {t(lang, 'የጡረታ ቅድመ ማሳወቂያ እና ንብረት ርክክብ', 'Pre-Retirement & Handover')}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {state.dischargeCases.length} {t(lang, 'መዝገብ', 'active case')}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>

              <button
                onClick={() => setActiveModule('workflow')}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {t(lang, 'ዲጂታል ፊርማ እና ማህተም', 'Digital Signature & Seal Queue')}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {pendingWorkflows} {t(lang, 'ፊርማ የሚጠብቁ', 'awaiting seal')}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <VacancyReportPrintModal
        orgUnits={state.orgUnits}
        orgPositions={state.orgPositions ?? []}
        personnel={state.personnel}
        candidates={state.candidates}
        lang={lang}
        open={showVacancyReportModal}
        onClose={() => setShowVacancyReportModal(false)}
        onExported={showToast}
        initialScope={selectedVacancyScope}
      />
    </div>
  );
}
