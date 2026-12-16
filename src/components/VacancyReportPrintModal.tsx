import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  FileText,
  Loader2,
  Printer,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { CandidateRecord, Language, OrgJobPosition, OrgUnit, PersonnelRecord } from '../types/erp';
import { t } from '../i18n/translations';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { exportHtmlElementToPdf } from '../utils/pdfExport';
import { exportReportCsv, exportReportWord, ReportTableData } from '../utils/reportExport';
import { ENDF_CREST_IMAGE } from '../data/seedData';
import { StatusText } from './UIPrimitives';

export type VacancyReportScope = string; // 'ALL' | 'NORTH_AIR' | specific command orgUnit.id

function collectSubtreeIds(rootId: string, units: OrgUnit[]): Set<string> {
  const byParent = new Map<string, string[]>();
  for (const u of units) {
    if (!u.parentId) continue;
    const list = byParent.get(u.parentId) ?? [];
    list.push(u.id);
    byParent.set(u.parentId, list);
  }
  const visited = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const childId of byParent.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return visited;
}

export function buildVacancyCommandReportData({
  orgUnits,
  orgPositions,
  personnel,
  lang,
  scope = 'ALL',
}: {
  orgUnits: OrgUnit[];
  orgPositions: OrgJobPosition[];
  personnel: PersonnelRecord[];
  lang: Language;
  scope?: VacancyReportScope;
}): ReportTableData {
  const commands = orgUnits.filter((u) => u.level === 'Command');

  const selectedCommands =
    scope === 'NORTH_AIR'
      ? commands.filter((c) => c.id === 'org-north' || c.id === 'org-air')
      : scope !== 'ALL'
        ? commands.filter((c) => c.id === scope)
        : commands.slice().sort((a, b) => {
            const aPri = a.id === 'org-north' || a.id === 'org-air' ? 0 : 1;
            const bPri = b.id === 'org-north' || b.id === 'org-air' ? 0 : 1;
            if (aPri !== bPri) return aPri - bPri;
            return b.authorizedCount - b.actualCount - (a.authorizedCount - a.actualCount);
          });

  const scopedUnitIds = new Set<string>();
  for (const cmd of selectedCommands) {
    for (const id of collectSubtreeIds(cmd.id, orgUnits)) {
      scopedUnitIds.add(id);
    }
  }

  const activeAssignedByPos = new Map<string, number>();
  for (const p of personnel) {
    if (p.status === 'Retired' || p.status === 'Discharged') continue;
    if (p.positionId) {
      activeAssignedByPos.set(p.positionId, (activeAssignedByPos.get(p.positionId) ?? 0) + 1);
    }
  }

  const rows: (string | number)[][] = [];

  for (const cmd of selectedCommands) {
    const gap = cmd.authorizedCount - cmd.actualCount;
    const fillPct =
      cmd.authorizedCount > 0 ? ((cmd.actualCount / cmd.authorizedCount) * 100).toFixed(1) : '0.0';
    const isPriority = cmd.id === 'org-north' || cmd.id === 'org-air';
    rows.push([
      cmd.code,
      isPriority
        ? `${lang === 'am' ? cmd.nameAm : cmd.nameEn} (${t(lang, 'አስቸኳይ ቅጥር', 'Priority Recruitment')})`
        : lang === 'am'
          ? cmd.nameAm
          : cmd.nameEn,
      t(lang, 'ዕዝ (Command)', 'Command'),
      lang === 'am' ? cmd.commanderAm : cmd.commanderEn,
      lang === 'am' ? cmd.locationAm : cmd.locationEn,
      cmd.authorizedCount,
      cmd.actualCount,
      Math.max(0, gap),
      `${fillPct}%`,
      gap > 0
        ? t(lang, 'ቅጥር/ምደባ ያስፈልጋል', 'Recruitment Needed')
        : t(lang, 'ተሟልቷል / ትርፍ', 'Filled / Surplus'),
    ]);

    // Include child units under each selected command
    const cmdSubtree = collectSubtreeIds(cmd.id, orgUnits);
    const subUnits = orgUnits.filter((u) => cmdSubtree.has(u.id) && u.id !== cmd.id);
    for (const sub of subUnits) {
      const subGap = Math.max(0, sub.authorizedCount - sub.actualCount);
      const subPct =
        sub.authorizedCount > 0 ? ((sub.actualCount / sub.authorizedCount) * 100).toFixed(1) : '0.0';
      rows.push([
        sub.code,
        `↳ ${lang === 'am' ? sub.nameAm : sub.nameEn}`,
        sub.level,
        lang === 'am' ? sub.commanderAm : sub.commanderEn,
        lang === 'am' ? sub.locationAm : sub.locationEn,
        sub.authorizedCount,
        sub.actualCount,
        subGap,
        `${subPct}%`,
        sub.lastChangeNoteAm || t(lang, 'ክፍት መደብ', 'Open Billets'),
      ]);
    }
  }

  const scopedStructCodes = new Set(
    orgUnits.filter((u) => scopedUnitIds.has(u.id)).map((u) => u.code)
  );
  const scopedPositions = orgPositions.filter((pos) => scopedStructCodes.has(pos.structureCode));
  for (const pos of scopedPositions) {
    const filled = activeAssignedByPos.get(pos.id) ?? 0;
    const open = Math.max(0, pos.quota - filled);
    rows.push([
      pos.jobTitleCode,
      `  • ${pos.structureNameAm} — ${pos.jobTitleNameAm}`,
      `MOS (${pos.jobOwner})`,
      `${pos.militaryRankFrom} – ${pos.militaryRankTo}`,
      pos.structureCode,
      pos.quota,
      filled,
      open,
      pos.quota > 0 ? `${((filled / pos.quota) * 100).toFixed(1)}%` : '0.0%',
      open > 0 ? t(lang, 'ክፍት የስራ መደብ', 'Open Billet') : t(lang, 'ተይዟል', 'Filled'),
    ]);
  }

  const totalAuth = selectedCommands.reduce((s, c) => s + c.authorizedCount, 0);
  const totalAct = selectedCommands.reduce((s, c) => s + c.actualCount, 0);
  const totalVac = Math.max(0, totalAuth - totalAct);

  const singleCommand = selectedCommands.length === 1 ? selectedCommands[0] : null;

  return {
    filePrefix: singleCommand
      ? `ENDF-Vacancies-${singleCommand.code}`
      : scope === 'NORTH_AIR'
        ? 'ENDF-Vacancies-North-AirForce'
        : 'ENDF-Vacancies-All-Commands',
    titleAm: singleCommand
      ? `የ${singleCommand.nameAm} (${singleCommand.code}) የክፍት መደቦች እና የቅጥር ፍላጎት ሪፖርት`
      : scope === 'NORTH_AIR'
        ? 'የሰሜን ዕዝ እና የኢትዮጵያ አየር ኃይል ክፍት መደቦች እና የቅጥር ፍላጎት ሪፖርት'
        : `የሁሉም ዕዞች ክፍት መደቦች (Vacancies: ${totalVac.toLocaleString()}) እና የቅጥር ፍላጎት ሪፖርት`,
    titleEn: singleCommand
      ? `${singleCommand.nameEn} (${singleCommand.code}) Vacancies & Recruitment Report`
      : scope === 'NORTH_AIR'
        ? 'Northern Command & Ethiopian Air Force Vacancies & Recruitment Report'
        : `All Commands Open Vacancies (${totalVac.toLocaleString()}) & Recruitment Demand Report`,
    subtitleAm: `የተፈቀደ: ${totalAuth.toLocaleString()} | የተመደበ: ${totalAct.toLocaleString()} | ክፍት መደቦች: ${totalVac.toLocaleString()}`,
    subtitleEn: `Authorized: ${totalAuth.toLocaleString()} | Actual: ${totalAct.toLocaleString()} | Open Vacancies: ${totalVac.toLocaleString()}`,
    headers: [
      t(lang, 'ኮድ', 'Code'),
      t(lang, 'ዕዝ / ክፍል / መደብ', 'Command / Unit / Billet'),
      t(lang, 'ደረጃ', 'Level'),
      t(lang, 'አዛዥ / ማዕረግ', 'Commander / Rank'),
      t(lang, 'ቦታ / መዋቅር', 'Location / Struct'),
      t(lang, 'የተፈቀደ', 'Authorized'),
      t(lang, 'የተመደበ', 'Actual'),
      t(lang, 'ክፍት መደብ', 'Vacancies'),
      t(lang, 'ሙሌት %', 'Fill %'),
      t(lang, 'የቅጥር ሁኔታ / ማስታወሻ', 'Recruitment Status / Note'),
    ],
    rows,
  };
}

export function VacancyReportPrintModal({
  orgUnits,
  orgPositions,
  personnel,
  candidates,
  lang,
  open,
  onClose,
  onExported,
  initialScope = 'ALL',
}: {
  orgUnits: OrgUnit[];
  orgPositions: OrgJobPosition[];
  personnel: PersonnelRecord[];
  candidates: CandidateRecord[];
  lang: Language;
  open: boolean;
  onClose: () => void;
  onExported?: (msg: string) => void;
  initialScope?: VacancyReportScope;
}) {
  const [selectedScope, setSelectedScope] = useState<VacancyReportScope>(initialScope);
  const [includeMosDetails, setIncludeMosDetails] = useState(true);
  const [includeSubUnits, setIncludeSubUnits] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const printableRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedScope(initialScope);
      document.body.classList.add('printing-sheet');
    } else {
      document.body.classList.remove('printing-sheet');
    }
    return () => {
      document.body.classList.remove('printing-sheet');
    };
  }, [open, initialScope]);

  const analytics = useMemo(() => {
    const allCommands = orgUnits
      .filter((u) => u.level === 'Command')
      .slice()
      .sort((a, b) => {
        const aPri = a.id === 'org-north' || a.id === 'org-air' ? 0 : 1;
        const bPri = b.id === 'org-north' || b.id === 'org-air' ? 0 : 1;
        if (aPri !== bPri) return aPri - bPri;
        return b.authorizedCount - b.actualCount - (a.authorizedCount - a.actualCount);
      });

    const displayedCommands =
      selectedScope === 'NORTH_AIR'
        ? allCommands.filter((c) => c.id === 'org-north' || c.id === 'org-air')
        : selectedScope !== 'ALL'
          ? allCommands.filter((c) => c.id === selectedScope)
          : allCommands;

    const totalAuthorized = displayedCommands.reduce((s, c) => s + c.authorizedCount, 0);
    const totalActual = displayedCommands.reduce((s, c) => s + c.actualCount, 0);
    const netVacancyCount = Math.max(0, totalAuthorized - totalActual);
    const fillRate = totalAuthorized > 0 ? ((totalActual / totalAuthorized) * 100).toFixed(1) : '0.0';

    const allGlobalAuthorized = allCommands.reduce((s, c) => s + c.authorizedCount, 0);
    const allGlobalActual = allCommands.reduce((s, c) => s + c.actualCount, 0);
    const allGlobalVacancies = Math.max(0, allGlobalAuthorized - allGlobalActual);

    const northCmd = allCommands.find((c) => c.id === 'org-north');
    const airCmd = allCommands.find((c) => c.id === 'org-air');
    const northVac = northCmd ? Math.max(0, northCmd.authorizedCount - northCmd.actualCount) : 0;
    const airVac = airCmd ? Math.max(0, airCmd.authorizedCount - airCmd.actualCount) : 0;
    const priorityCombinedVac = northVac + airVac;

    // Collect hierarchy of subordinate units under displayedCommands
    const commandHierarchies = displayedCommands.map((cmd) => {
      const subIds = collectSubtreeIds(cmd.id, orgUnits);
      const units = orgUnits.filter((u) => subIds.has(u.id));
      const codes = new Set(units.map((u) => u.code));
      return {
        command: cmd,
        subUnits: units,
        structCodes: codes,
      };
    });

    const scopedStructCodes = new Set<string>();
    const codeToCommandLabel = new Map<string, string>();
    for (const h of commandHierarchies) {
      const cmdLabel = lang === 'am' ? h.command.nameAm : h.command.nameEn;
      for (const code of h.structCodes) {
        scopedStructCodes.add(code);
        codeToCommandLabel.set(code, cmdLabel);
      }
    }

    const activeByPosition = new Map<string, number>();
    for (const p of personnel) {
      if (p.status === 'Retired' || p.status === 'Discharged') continue;
      if (p.positionId) {
        activeByPosition.set(p.positionId, (activeByPosition.get(p.positionId) ?? 0) + 1);
      }
    }

    const scopedMosPositions = orgPositions
      .filter((pos) => scopedStructCodes.has(pos.structureCode))
      .map((pos) => {
        const filled = activeByPosition.get(pos.id) ?? 0;
        const openBillets = Math.max(0, pos.quota - filled);
        return {
          ...pos,
          filled,
          openBillets,
          commandLabel: codeToCommandLabel.get(pos.structureCode) ?? pos.structureNameAm,
        };
      });

    const maxCommandGap = Math.max(
      1,
      ...allCommands.map((c) => Math.max(0, c.authorizedCount - c.actualCount))
    );

    const readyCandidates = candidates.filter((c) => c.status !== 'Enlisted');
    const singleCommand = displayedCommands.length === 1 ? displayedCommands[0] : null;

    return {
      allCommands,
      displayedCommands,
      singleCommand,
      totalAuthorized,
      totalActual,
      netVacancyCount,
      fillRate,
      allGlobalVacancies,
      northVac,
      airVac,
      priorityCombinedVac,
      commandHierarchies,
      scopedMosPositions,
      maxCommandGap,
      readyCandidatesCount: readyCandidates.length,
    };
  }, [candidates, lang, orgPositions, orgUnits, personnel, selectedScope]);

  const exportTableData = useMemo(
    () =>
      buildVacancyCommandReportData({
        orgUnits,
        orgPositions,
        personnel,
        lang,
        scope: selectedScope,
      }),
    [lang, orgPositions, orgUnits, personnel, selectedScope]
  );

  const handleDownloadPdf = async () => {
    if (!printableRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const filePrefix = analytics.singleCommand
        ? `ENDF-Vacancies-${analytics.singleCommand.code}`
        : selectedScope === 'NORTH_AIR'
          ? 'ENDF-North-AirForce-Vacancies'
          : 'ENDF-All-Commands-Vacancies';
      await exportHtmlElementToPdf({
        element: printableRef.current,
        filePrefix,
        orientation: 'landscape',
      });
      onExported?.(
        t(
          lang,
          'የክፍት መደቦች የPDF ሪፖርት በስኬት ወርዷል',
          'Command Vacancies PDF report downloaded'
        )
      );
    } catch {
      onExported?.(
        t(
          lang,
          'PDF ማዘጋጀት አልተቻለም፤ እባክዎ Word (.doc) ወይም አትም ይሞክሩ',
          'Could not generate PDF directly. Please try Word (.doc) or Print.'
        )
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleBrowserPrint = () => {
    let printDialogOpened = false;
    const onBeforePrint = () => {
      printDialogOpened = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      // Ignored in sandboxed iframes
    }
    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!printDialogOpened && window.self !== window.top) {
        void handleDownloadPdf();
      }
    }, 350);
  };

  if (!open) return null;

  const todayDual = formatDualDate(new Date().toISOString().slice(0, 10), lang);

  return createPortal(
    <div
      id="official-print-sheet"
      className="fixed inset-0 z-50 bg-slate-900/65 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="bg-white w-full max-w-[1220px] border border-slate-300 shadow-2xl p-5 sm:p-8 space-y-6">
        {/* Top Action Bar with Individual Command Combo Box (Hidden in Print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 no-print">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {analytics.singleCommand
                ? t(
                    lang,
                    `የ${analytics.singleCommand.nameAm} (${analytics.singleCommand.code}) ክፍት መደቦች ሪፖርት`,
                    `${analytics.singleCommand.nameEn} (${analytics.singleCommand.code}) Vacancy Report`
                  )
                : t(
                    lang,
                    `የዕዞች ክፍት መደቦች (${analytics.netVacancyCount.toLocaleString()}) እና ቅጥር ሪፖርት`,
                    `Commands Open Vacancies (${analytics.netVacancyCount.toLocaleString()}) & Recruitment Report`
                  )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'ከኮምቦ ቦክሱ ውስጥ ሁሉንም ዕዞች ወይም እያንዳንዱን ዕዝ በመምረጥ ዝርዝር ሪፖርቱን በPDF ያውርዱ።',
                'Select All Commands or any individual Command from the combo box to inspect and export as PDF.'
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Per-Command Combo Box */}
            <label className="inline-flex items-center gap-1.5 text-xs">
              <Building2 className="h-3.5 w-3.5 text-[#1B4332]" />
              <select
                value={selectedScope}
                onChange={(e) => setSelectedScope(e.target.value)}
                aria-label={t(lang, 'የዕዝ ምርጫ ኮምቦ', 'Command Selector Combo Box')}
                className="border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 max-w-[290px]"
              >
                <option value="ALL">
                  {t(
                    lang,
                    `ሁሉም ዕዞች (${analytics.allCommands.length} ዕዞች · ጠቅላላ ክፍት: ${analytics.allGlobalVacancies.toLocaleString()})`,
                    `All Commands (${analytics.allCommands.length} · Net Vacancies: ${analytics.allGlobalVacancies.toLocaleString()})`
                  )}
                </option>
                <option value="NORTH_AIR">
                  {t(
                    lang,
                    `ሰሜን ዕዝ እና አየር ኃይል ቅድሚያ (ክፍት: ${analytics.priorityCombinedVac.toLocaleString()})`,
                    `Priority: North & Air Force (Vacancies: ${analytics.priorityCombinedVac.toLocaleString()})`
                  )}
                </option>
                <optgroup label={t(lang, '── በእያንዳንዱ ዕዝ (Individual Commands) ──', '── Individual Commands ──')}>
                  {analytics.allCommands.map((cmd) => {
                    const diff = cmd.actualCount - cmd.authorizedCount;
                    const vacLabel =
                      diff < 0
                        ? `${Math.abs(diff).toLocaleString()} ${t(lang, 'ክፍት', 'vac')}`
                        : diff > 0
                          ? `+${diff.toLocaleString()} ${t(lang, 'ትርፍ', 'surplus')}`
                          : t(lang, 'ሙሉ', 'full');
                    return (
                      <option key={cmd.id} value={cmd.id}>
                        [{cmd.code}] {lang === 'am' ? cmd.nameAm : cmd.nameEn} — {vacLabel}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setIncludeSubUnits((v) => !v)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {includeSubUnits
                ? t(lang, 'ንዑስ ክፍሎች: ይታዩ', 'Sub-Units: Shown')
                : t(lang, 'ንዑስ ክፍሎች: ተደብቀዋል', 'Sub-Units: Hidden')}
            </button>

            <button
              type="button"
              onClick={() => setIncludeMosDetails((v) => !v)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {includeMosDetails
                ? t(lang, 'MOS መደቦች: ይታዩ', 'MOS: Shown')
                : t(lang, 'MOS መደቦች: ተደብቀዋል', 'MOS: Hidden')}
            </button>

            <button
              type="button"
              onClick={() => {
                exportReportCsv(exportTableData);
                onExported?.(t(lang, 'Excel (CSV) ወርዷል', 'Excel (CSV) downloaded'));
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-emerald-700" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportReportWord(exportTableData, lang);
                onExported?.(t(lang, 'Word (.doc) ወርዷል', 'Word (.doc) downloaded'));
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-blue-800" />
              <span>Word</span>
            </button>

            <button
              type="button"
              onClick={handleBrowserPrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t(lang, 'አትም', 'Print')}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                {isExportingPdf
                  ? t(lang, 'PDF በማዘጋጀት ላይ...', 'Generating PDF...')
                  : t(lang, 'PDF አውርድ (Save as PDF)', 'Save as PDF')}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 border border-slate-300 text-slate-600 hover:text-slate-900"
              aria-label="Close vacancy report"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Content Wrapper */}
        <div ref={printableRef} className="space-y-6 bg-white">
          {/* SECTION 1: OFFICIAL HEADER & SCOPED KPI SUMMARY */}
          <div data-pdf-block className="space-y-4 print-break-inside-avoid">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b-2 border-[#1B4332] pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={ENDF_CREST_IMAGE}
                  alt="ENDF Crest"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 border border-slate-200 bg-white object-contain p-0.5 shrink-0"
                />
                <div>
                  <div className="text-xs font-semibold text-[#1B4332]">
                    {t(
                      lang,
                      'የኢትዮጵያ መከላከያ ሰራዊት · የሰው ሃብት ዋና መምሪያ · የአደረጃጀት እና ቅጥር ክትትል',
                      'ETHIOPIAN NATIONAL DEFENSE FORCE · HR DIRECTORATE · ESTABLISHMENT & VACANCY REPORT'
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                    {analytics.singleCommand
                      ? t(
                          lang,
                          `የ${analytics.singleCommand.nameAm} (${analytics.singleCommand.code}) ክፍት መደቦች እና የሰው ኃይል ሙሌት ሪፖርት`,
                          `${analytics.singleCommand.nameEn} (${analytics.singleCommand.code}) Vacancies & Establishment Report`
                        )
                      : selectedScope === 'NORTH_AIR'
                        ? t(
                            lang,
                            'በሰሜን ዕዝ እና በኢትዮጵያ አየር ኃይል ቅጥር የሚፈልጉ ክፍት መደቦች ሪፖርት',
                            'Northern Command & Ethiopian Air Force Recruitment & Vacancy Report'
                          )
                        : t(
                            lang,
                            `የሁሉም ዕዞች ክፍት መደቦች (${analytics.netVacancyCount.toLocaleString()}) እና የቅጥር ፍላጎት ሪፖርት`,
                            `All Commands Open Vacancies (${analytics.netVacancyCount.toLocaleString()}) & Recruitment Report`
                          )}
                  </h2>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {analytics.singleCommand
                      ? t(
                          lang,
                          `አዛዥ: ${analytics.singleCommand.commanderAm} · ቀጠና: ${analytics.singleCommand.locationAm} · ንዑስ ክፍሎች: ${analytics.commandHierarchies[0]?.subUnits.length ?? 0}`,
                          `Commander: ${analytics.singleCommand.commanderEn} · Sector: ${analytics.singleCommand.locationEn}`
                        )
                      : t(
                          lang,
                          'በእያንዳንዱ ዕዝ የተፈቀደ፣ የተመደበ፣ ክፍት የሰው ኃይል መደቦች፣ ንዑስ ክፍሎች እና MOS የስራ መደቦች ዝርዝር',
                          'Breakdown of authorized vs actual strength, vacancies, sub-units, and MOS billets across selected commands.'
                        )}
                  </div>
                </div>
              </div>
              <div className="text-right text-xs font-mono tabular-nums text-slate-700 shrink-0">
                <div>{todayDual}</div>
                <div className="mt-1 font-semibold text-[#1B4332]">
                  {analytics.displayedCommands.length} {t(lang, 'ዕዝ(ዞች)', 'Command(s)')}
                </div>
              </div>
            </div>

            {/* 4-Column Vacancy KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-300 bg-slate-50/50 divide-y lg:divide-y-0 lg:divide-x divide-slate-300">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>
                    {analytics.singleCommand
                      ? t(lang, 'የተፈቀደ መደብ (Authorized)', 'Command Authorized')
                      : t(lang, 'ጠቅላላ ክፍት መደቦች (Vacancies)', 'Total Net Vacancies')}
                  </span>
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                </div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {analytics.singleCommand
                    ? analytics.totalAuthorized.toLocaleString('en-US')
                    : analytics.netVacancyCount.toLocaleString('en-US')}
                </div>
                <div className="text-[10px] text-slate-600 font-mono tabular-nums mt-0.5">
                  {analytics.totalActual.toLocaleString()} / {analytics.totalAuthorized.toLocaleString()} ({analytics.fillRate}%)
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>
                    {analytics.singleCommand
                      ? t(lang, 'የተመደበ ኃይል (Actual)', 'Assigned Actual')
                      : t(lang, 'ሰሜን ዕዝ (Northern Command)', 'Northern Command Vacancies')}
                  </span>
                  <Users className="h-3.5 w-3.5 text-[#1B4332]" />
                </div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1B4332]">
                  {analytics.singleCommand
                    ? analytics.totalActual.toLocaleString('en-US')
                    : analytics.northVac.toLocaleString('en-US')}
                </div>
                <div className="text-[10px] text-slate-600 font-mono tabular-nums mt-0.5">
                  {analytics.singleCommand
                    ? `${t(lang, 'ሙሌት ምጣኔ', 'Fill Rate')}: ${analytics.fillRate}%`
                    : t(lang, 'መቐለ / ሰሜን ቀጠና', 'Mekelle / Northern Sector')}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>
                    {analytics.singleCommand
                      ? t(lang, 'ክፍት መደቦች (Open Vacancies)', 'Open Vacancies')
                      : t(lang, 'የኢትዮጵያ አየር ኃይል (Air Force)', 'Ethiopian Air Force Vacancies')}
                  </span>
                  <AlertTriangle className="h-3.5 w-3.5 text-red-700" />
                </div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700">
                  {analytics.singleCommand
                    ? analytics.netVacancyCount.toLocaleString('en-US')
                    : analytics.airVac.toLocaleString('en-US')}
                </div>
                <div className="text-[10px] text-slate-600 font-mono tabular-nums mt-0.5">
                  {analytics.singleCommand
                    ? analytics.netVacancyCount > 0
                      ? t(lang, 'ቅጥር ወይም ምደባ ያስፈልጋል', 'Recruitment / assignment needed')
                      : t(lang, 'ሙሉ በሙሉ ተሸፍኗል', 'Fully staffed')
                    : t(lang, 'ቢሾፍቱ (ደብረ ዘይት)', 'Bishoftu Air Base')}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>{t(lang, 'የMOS ስራ መደቦች / ዝግጁ እጩዎች', 'MOS Positions / Ready Candidates')}</span>
                  <Building2 className="h-3.5 w-3.5 text-slate-600" />
                </div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {analytics.scopedMosPositions.length}
                </div>
                <div className="text-[10px] text-slate-600 font-mono tabular-nums mt-0.5">
                  {t(lang, 'ዝግጁ እጩዎች', 'Ready Recruits')}: {analytics.readyCandidatesCount}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: COMMAND COMPARISON BAR GRAPH */}
          <div data-pdf-block className="border border-slate-300 bg-white p-4 space-y-3 print-break-inside-avoid">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <BarChart3 className="h-4 w-4 text-[#1B4332]" />
                <span>
                  {t(
                    lang,
                    '1. የዕዞች የክፍት መደቦች (Vacancies) እና የሰው ኃይል ክፍተት ንፅፅር ግራፍ',
                    '1. Command-Level Open Vacancies & Manning Gap Bar Graph'
                  )}
                </span>
              </div>
              <span className="text-[10px] text-slate-500">
                {analytics.singleCommand
                  ? `${lang === 'am' ? analytics.singleCommand.nameAm : analytics.singleCommand.nameEn} (${t(lang, 'የተመረጠ', 'Selected')})`
                  : t(lang, 'ቀይ/ቢጫ = አስቸኳይ ቅጥር (ሰሜን እና አየር ኃይል)', 'Red/Amber = Priority Recruitment')}
              </span>
            </div>

            <div className="space-y-2">
              {analytics.allCommands.map((cmd) => {
                const gap = cmd.authorizedCount - cmd.actualCount;
                const openVac = Math.max(0, gap);
                const barW =
                  analytics.maxCommandGap > 0 && openVac > 0
                    ? Math.max(3, (openVac / analytics.maxCommandGap) * 100)
                    : 0;
                const fillPct =
                  cmd.authorizedCount > 0
                    ? ((cmd.actualCount / cmd.authorizedCount) * 100).toFixed(1)
                    : '0.0';
                const isSelected =
                  selectedScope === cmd.id ||
                  selectedScope === 'ALL' ||
                  (selectedScope === 'NORTH_AIR' && (cmd.id === 'org-north' || cmd.id === 'org-air'));
                const isPriority = cmd.id === 'org-north' || cmd.id === 'org-air';
                return (
                  <div
                    key={cmd.id}
                    className={`grid grid-cols-12 items-center gap-2 text-xs px-1.5 py-0.5 ${
                      selectedScope === cmd.id ? 'bg-emerald-50 font-semibold' : !isSelected ? 'opacity-45' : ''
                    }`}
                  >
                    <div className="col-span-4 truncate font-medium text-slate-900">
                      <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                        [{cmd.code}]
                      </span>
                      <span className={isPriority ? 'font-bold text-[#1B4332]' : ''}>
                        {lang === 'am' ? cmd.nameAm : cmd.nameEn}
                      </span>
                    </div>
                    <div className="col-span-5 h-3.5 bg-slate-100 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${barW}%`,
                          backgroundColor:
                            selectedScope === cmd.id
                              ? '#1B4332'
                              : isPriority
                                ? cmd.id === 'org-north'
                                  ? '#B91C1C'
                                  : '#B45309'
                                : '#475569',
                        }}
                      />
                    </div>
                    <div className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                      {gap > 0 ? (
                        <span className="font-semibold text-slate-900">
                          {openVac.toLocaleString()} {t(lang, 'ክፍት', 'open')} ({fillPct}%)
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-medium">
                          {gap < 0 ? `+${Math.abs(gap)} ` : ''}
                          {t(lang, 'ሙሉ', 'Full')} ({fillPct}%)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 3: COMMANDS SUMMARY TABLE */}
          <div data-pdf-block className="border border-slate-300 bg-white print-break-inside-avoid">
            <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                {t(
                  lang,
                  `2. የዕዞች የተፈቀደ፣ የተመደበ እና የክፍት መደቦች ማጠቃለያ (${analytics.displayedCommands.length} ዕዝ)`,
                  `2. Commands Authorized vs Actual & Vacancies Summary (${analytics.displayedCommands.length} Command(s))`
                )}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-700">
                {t(lang, 'የተጣራ ክፍት መደቦች', 'Net Vacancies')}:{' '}
                <strong>{analytics.netVacancyCount.toLocaleString()}</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-semibold">
                    <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ኮድ', 'Code')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ዕዝ', 'Command')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'አዛዥ', 'Commander')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ቀጠና', 'Location')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'የተፈቀደ', 'Authorized')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'የተመደበ', 'Actual')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'ልዩነት (ክፍት)', 'Variance')}</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'ሙሌት %', 'Fill %')}</th>
                    <th className="py-2 px-2.5">{t(lang, 'ሁኔታ', 'Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analytics.displayedCommands.map((cmd) => {
                    const diff = cmd.actualCount - cmd.authorizedCount;
                    const pct =
                      cmd.authorizedCount > 0
                        ? ((cmd.actualCount / cmd.authorizedCount) * 100).toFixed(1)
                        : '0.0';
                    const isPriority = cmd.id === 'org-north' || cmd.id === 'org-air';
                    return (
                      <tr
                        key={cmd.id}
                        className={isPriority ? 'bg-amber-50/40 font-medium' : 'bg-white'}
                      >
                        <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono text-slate-600">
                          {cmd.code}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-900 font-semibold">
                          {lang === 'am' ? cmd.nameAm : cmd.nameEn}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-700">
                          {lang === 'am' ? cmd.commanderAm : cmd.commanderEn}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-600">
                          {lang === 'am' ? cmd.locationAm : cmd.locationEn}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                          {cmd.authorizedCount.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                          {cmd.actualCount.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums font-semibold">
                          <span className={diff < 0 ? 'text-red-700' : 'text-amber-700'}>
                            {diff > 0 ? `+${diff.toLocaleString()}` : diff.toLocaleString()}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                          {pct}%
                        </td>
                        <td className="py-1.5 px-2.5">
                          {diff > 0 ? (
                            <StatusText tone="warning" label={t(lang, 'ትርፍ ቁጥር', 'Surplus')} />
                          ) : isPriority || Math.abs(diff) > 300 ? (
                            <StatusText
                              tone="danger"
                              label={t(lang, 'አስቸኳይ ቅጥር ይፈልጋል', 'Recruitment Needed')}
                            />
                          ) : diff < 0 ? (
                            <StatusText
                              tone="warning"
                              label={t(lang, 'ክፍት መደብ', 'Open Vacancies')}
                            />
                          ) : (
                            <StatusText tone="success" label={t(lang, 'መደበኛ', 'Nominal')} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td colSpan={4} className="py-2 px-2.5 border-r border-slate-200 text-slate-900">
                      {t(lang, 'ጠቅላላ ድምር (Selected Scope Total)', 'Total (Selected Scope)')}
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                      {analytics.totalAuthorized.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                      {analytics.totalActual.toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums text-red-700">
                      -{analytics.netVacancyCount.toLocaleString()} ({t(lang, 'ክፍት', 'Vacancies')})
                    </td>
                    <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                      {analytics.fillRate}%
                    </td>
                    <td className="py-2 px-2.5 text-amber-800">
                      {analytics.singleCommand
                        ? lang === 'am'
                          ? analytics.singleCommand.nameAm
                          : analytics.singleCommand.nameEn
                        : t(lang, 'ሁሉም ዕዞች', 'All Commands')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* SECTION 4: SUB-UNITS HIERARCHY UNDER SELECTED COMMAND(S) */}
          {includeSubUnits && (
            <div data-pdf-block className="border border-slate-300 bg-white print-break-before">
              <div className="p-3.5 border-b border-slate-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  {t(
                    lang,
                    '3. የዕዞች እና የስሩ ንዑስ ክፍሎች (ክፍለ ጦሮች፣ ብርጌዶች፣ መምሪያዎች) ዝርዝር',
                    '3. Selected Command(s) & Subordinate Formations Breakdown'
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-700">
                  {analytics.commandHierarchies.reduce((s, h) => s + h.subUnits.length, 0)}{' '}
                  {t(lang, 'ክፍሎች', 'formations')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-semibold">
                      <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ኮድ', 'Code')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ዕዝ / ክፍል', 'Command / Unit')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'ደረጃ', 'Level')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200">{t(lang, 'አዛዥ', 'Commander')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'የተፈቀደ', 'Auth')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'የተመደበ', 'Actual')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'ክፍት መደብ', 'Vacancies')}</th>
                      <th className="py-2 px-2.5 border-r border-slate-200 text-right">{t(lang, 'ሙሌት %', 'Fill %')}</th>
                      <th className="py-2 px-2.5">{t(lang, 'ማስታወሻ', 'Note')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {analytics.commandHierarchies.flatMap((h) =>
                      h.subUnits.map((u) => {
                        const isTop = u.level === 'Command';
                        const vac = Math.max(0, u.authorizedCount - u.actualCount);
                        const pct =
                          u.authorizedCount > 0
                            ? ((u.actualCount / u.authorizedCount) * 100).toFixed(1)
                            : '0.0';
                        return (
                          <tr
                            key={u.id}
                            className={isTop ? 'bg-slate-100/80 font-semibold' : 'bg-white'}
                          >
                            <td className="py-1.5 px-2.5 border-r border-slate-200 font-mono text-slate-600">
                              {u.code}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-900">
                              {isTop ? '' : '↳ '}
                              {lang === 'am' ? u.nameAm : u.nameEn}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-600">
                              {u.level}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-slate-700">
                              {lang === 'am' ? u.commanderAm : u.commanderEn}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                              {u.authorizedCount.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                              {u.actualCount.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums font-bold text-red-700">
                              {vac.toLocaleString()}
                            </td>
                            <td className="py-1.5 px-2.5 border-r border-slate-200 text-right font-mono tabular-nums">
                              {pct}%
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-700">
                              {lang === 'am' ? u.lastChangeNoteAm : u.lastChangeNoteEn}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 5: SPECIFIC OPEN MOS JOB POSITIONS FOR SELECTED COMMAND(S) */}
          {includeMosDetails && analytics.scopedMosPositions.length > 0 && (
            <div data-pdf-block className="border border-slate-300 bg-white print-break-before">
              <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  {t(
                    lang,
                    `4. በተመረጠው ዕዝ(ዞች) ውስጥ ያሉ የስራ መደቦች (MOS Positions — ${analytics.scopedMosPositions.length})`,
                    `4. MOS Job Positions & Open Billets in Selected Command(s) (${analytics.scopedMosPositions.length})`
                  )}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-semibold">
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'ዕዝ', 'Command')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'መዋቅር', 'Unit')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'የመደብ ኮድ', 'MOS Code')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'የስራ መደብ ስም', 'Job Title')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'የተፈቀደ ማዕረግ', 'Allowed Ranks')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">{t(lang, 'ባለቤት', 'Owner')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200 text-right">{t(lang, 'የተፈቀደ', 'Quota')}</th>
                      <th className="py-1.5 px-2 border-r border-slate-200 text-right">{t(lang, 'የተያዘ', 'Filled')}</th>
                      <th className="py-1.5 px-2 text-right">{t(lang, 'ክፍት', 'Open')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {analytics.scopedMosPositions.map((pos) => (
                      <tr key={pos.id} className="bg-white">
                        <td className="py-1 px-2 border-r border-slate-200 font-medium text-slate-800">
                          {pos.commandLabel}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-slate-700">
                          {pos.structureNameAm}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 font-mono text-slate-600">
                          {pos.jobTitleCode}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-slate-900 font-medium">
                          {pos.jobTitleNameAm}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-slate-600">
                          {pos.militaryRankFrom} – {pos.militaryRankTo}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-slate-600">
                          {pos.jobOwner}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                          {pos.quota}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                          {pos.filled}
                        </td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums font-semibold text-red-700">
                          {pos.openBillets}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* OFFICIAL SIGN-OFF FOOTER */}
          <div
            data-pdf-block
            className="pt-5 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-700 print-break-inside-avoid"
          >
            <div>
              <div className="font-semibold text-slate-900">
                {t(lang, 'ያዘጋጀው (Prepared By)', 'Prepared By')}
              </div>
              <div className="mt-4 border-b border-slate-400 pb-1">
                {t(lang, 'የአደረጃጀት እና የሰው ኃይል ዕቅድ ክፍል', 'Establishment & Manpower Planning Desk')}
              </div>
              <div className="mt-1 text-[10px] text-slate-500">{todayDual}</div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {t(lang, 'ያረጋገጠው (Reviewed By)', 'Reviewed By')}
              </div>
              <div className="mt-4 border-b border-slate-400 pb-1">
                {t(lang, 'የዕዞች የሰው ኃይል አስተባባሪ', 'Commands HR Coordinator')}
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                {t(lang, 'ፊርማ፡ _________________', 'Signature: _________________')}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                {t(lang, 'ያጸደቀው (Approved By)', 'Approved By')}
              </div>
              <div className="mt-4 border-b border-slate-400 pb-1">
                {t(lang, 'የሰው ሃብት ዋና መምሪያ ኃላፊ', 'Chief of Defense HR Directorate')}
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                {t(lang, 'ፊርማ እና ማህተም፡ _______________', 'Signature & Official Seal: _______________')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
