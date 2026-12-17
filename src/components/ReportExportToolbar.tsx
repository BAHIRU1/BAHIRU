import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Loader2, Printer, X } from 'lucide-react';
import { Language } from '../types/erp';
import { t } from '../i18n/translations';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { exportReportCsv, exportReportWord, ReportTableData } from '../utils/reportExport';
import { exportHtmlElementToPdf } from '../utils/pdfExport';
import { ENDF_CREST_IMAGE } from '../data/seedData';

export function ReportExportToolbar({
  report,
  lang,
  onExported,
}: {
  report: ReportTableData;
  lang: Language;
  onExported?: (msg: string) => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const printableBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (previewOpen) {
      document.body.classList.add('printing-sheet');
    } else {
      document.body.classList.remove('printing-sheet');
    }
    return () => {
      document.body.classList.remove('printing-sheet');
    };
  }, [previewOpen]);

  const handleWord = () => {
    exportReportWord(report, lang);
    onExported?.(
      lang === 'am' ? 'የWord (.doc) ሪፖርት በስኬት ወርዷል' : 'Word (.doc) report downloaded'
    );
  };

  const handleCsv = () => {
    exportReportCsv(report);
    onExported?.(
      lang === 'am' ? 'የExcel (CSV) ሪፖርት በስኬት ወርዷል' : 'Excel (CSV) report downloaded'
    );
  };

  const handleDownloadPdf = async () => {
    if (!printableBodyRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportHtmlElementToPdf({
        element: printableBodyRef.current,
        filePrefix: report.filePrefix,
        orientation: report.headers.length >= 7 ? 'landscape' : 'portrait',
      });
      onExported?.(
        lang === 'am' ? 'የPDF ሪፖርት በስኬት ወርዷል' : 'PDF report downloaded successfully'
      );
    } catch {
      onExported?.(
        lang === 'am'
          ? 'PDF ማዘጋጀት አልተቻለም፤ እባክዎ Word (.doc) ወይም አትም ይሞክሩ'
          : 'Could not generate PDF directly. Please try Word (.doc) or Print.'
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

  const todayDual = formatDualDate(new Date().toISOString().slice(0, 10), lang);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 no-print">
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{t(lang, 'PDF / ፕሪንት', 'PDF / Print')}</span>
        </button>
        <button
          type="button"
          onClick={handleWord}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <FileText className="h-3.5 w-3.5 text-blue-800" />
          <span>{t(lang, 'Word (.doc)', 'Word (.doc)')}</span>
        </button>
        <button
          type="button"
          onClick={handleCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-emerald-700" />
          <span>{t(lang, 'Excel (.csv)', 'Excel (.csv)')}</span>
        </button>
      </div>

      {previewOpen &&
        createPortal(
          <div
            id="official-print-sheet"
            className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-8 flex justify-center items-start"
          >
            <div
              className={`bg-white w-full border border-slate-300 shadow-xl p-6 sm:p-10 space-y-6 ${
                report.headers.length >= 9 ? 'max-w-6xl' : 'max-w-5xl'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 no-print">
                <div className="text-sm font-semibold text-slate-900">
                  {t(lang, 'የPDF እና የፕሪንተር ቅድመ እይታ', 'Official PDF & Print Preview')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleWord}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{t(lang, 'በWord አውርድ', 'Download Word')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBrowserPrint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{t(lang, 'አትም (Print)', 'Print')}</span>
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
                    onClick={() => setPreviewOpen(false)}
                    className="p-1.5 border border-slate-300 text-slate-600 hover:text-slate-900"
                    aria-label="Close print preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Official Printable Document Body */}
              <div ref={printableBodyRef} className="space-y-5 bg-white">
                <div
                  data-pdf-block
                  className="flex items-center justify-between border-b-2 border-[#1B4332] pb-4"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={ENDF_CREST_IMAGE}
                      alt="ENDF Crest"
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 border border-slate-200 bg-white object-contain p-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#1B4332]">
                        {t(
                          lang,
                          'የኢትዮጵያ መከላከያ ሰራዊት · የሰው ሃብት ዋና መምሪያ',
                          'ETHIOPIAN NATIONAL DEFENSE FORCE · HR GENERAL DIRECTORATE'
                        )}
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                        {lang === 'am' ? report.titleAm : report.titleEn}
                      </h2>
                      {(report.subtitleAm || report.subtitleEn) && (
                        <div className="text-xs text-slate-600 mt-0.5">
                          {lang === 'am' ? report.subtitleAm : report.subtitleEn}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-xs font-mono tabular-nums text-slate-600">
                    <div>{todayDual}</div>
                    <div className="mt-1">
                      {t(lang, 'መዝገብ ብዛት', 'Records')}: {report.rows.length}
                    </div>
                  </div>
                </div>

                <div data-pdf-block className="overflow-x-auto">
                  <table
                    className={`w-full text-left border-collapse border border-slate-300 ${
                      report.headers.length >= 9 ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    <thead>
                      <tr className="bg-slate-100 text-slate-900 font-semibold">
                        {report.headers.map((h, i) => (
                          <th
                            key={i}
                            className={`border border-slate-300 ${
                              report.headers.length >= 9 ? 'px-2 py-1.5' : 'px-3 py-2'
                            }`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row, rIdx) => (
                        <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}>
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`border border-slate-300 ${
                                report.headers.length >= 9 ? 'px-2 py-1.5' : 'px-3 py-2'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div
                  data-pdf-block
                  className="pt-6 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500"
                >
                  <div>
                    {t(
                      lang,
                      'ያዘጋጀው ክፍል: የሰው ሃብት ዋና መምሪያ ERP',
                      'Prepared by: Defense HR Directorate ERP'
                    )}
                  </div>
                  <div>
                    {t(lang, 'ፊርማ እና ማህተም: ______________________', 'Signature & Official Seal: ______________________')}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
