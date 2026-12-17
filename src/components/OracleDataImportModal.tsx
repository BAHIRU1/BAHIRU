import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { collectUsedPersonIds, useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { formatDualDate } from '../utils/ethiopianCalendar';
import { ENDF_RANK_RETIREMENT_RULES } from '../utils/retirementLaw';
import {
  ORACLE_10G_ASCIISTR_SQL,
  ORACLE_10G_CSV_TEMPLATE,
  ORACLE_10G_SAMPLE_SQL,
  ORACLE_10G_SQLPLUS_SCRIPT,
  ORACLE_FIELD_OPTIONS,
  OracleCalendarMode,
  OracleEncodingMode,
  OracleParsedTable,
  OracleTargetField,
  autoGuessOracleColumnMapping,
  buildAutoNumericRankOverrides,
  parseOracleExportText,
  parseOracleUploadedFile,
  prepareOracleImportRows,
  resolveRank,
} from '../utils/oracleImport';

export function OracleDataImportModal({
  open,
  onClose,
  defaultTarget = 'personnel',
}: {
  open: boolean;
  onClose: () => void;
  defaultTarget?: 'personnel' | 'candidates';
}) {
  const { state, lang, importOracleContracts, setActiveModule, showToast } = useERP();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState('');
  const [binaryParsedTable, setBinaryParsedTable] = useState<OracleParsedTable | null>(null);
  const [uploadedFileObj, setUploadedFileObj] = useState<File | null>(null);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  const [firstRowIsData, setFirstRowIsData] = useState(false);
  const [targetType, setTargetType] = useState<'personnel' | 'candidates'>(defaultTarget);
  const [calendarMode, setCalendarMode] = useState<OracleCalendarMode>('gregorian');
  const [encodingMode, setEncodingMode] = useState<OracleEncodingMode>('auto');
  const [sqlTab, setSqlTab] = useState<'asciistr' | 'sqlplus'>('asciistr');
  const [defaultUnitId, setDefaultUnitId] = useState<string>(
    state.orgUnits.find((u) => u.level === 'Command')?.id ?? state.orgUnits[0]?.id ?? 'org-north'
  );
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [fallbackRankCode, setFallbackRankCode] = useState<string>('PVT');
  const [columnMapping, setColumnMapping] = useState<Record<number, OracleTargetField>>({});
  const [rankOverrides, setRankOverrides] = useState<Record<string, string>>({});
  const [showOracleGuide, setShowOracleGuide] = useState(true);
  const [copiedSql, setCopiedSql] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    skippedCount: number;
    importedTo: 'personnel' | 'candidates';
  } | null>(null);

  const parsedTable = useMemo(() => {
    if (binaryParsedTable) return binaryParsedTable;
    return parseOracleExportText(rawText, { firstRowIsData });
  }, [binaryParsedTable, rawText, firstRowIsData]);

  const effectiveMapping = useMemo(() => {
    if (!parsedTable) return {};
    const auto = autoGuessOracleColumnMapping(parsedTable.headers);
    const merged: Record<number, OracleTargetField> = {};
    parsedTable.headers.forEach((_, idx) => {
      merged[idx] = columnMapping[idx] ?? auto[idx] ?? 'ignore';
    });
    return merged;
  }, [parsedTable, columnMapping]);

  const hasNameMapping = useMemo(() => {
    const mappedValues = Object.values(effectiveMapping);
    return (
      mappedValues.includes('fullNameAm') ||
      mappedValues.includes('fullNameEn') ||
      mappedValues.includes('firstName')
    );
  }, [effectiveMapping]);

  const hasRankMapping = useMemo(
    () => Object.values(effectiveMapping).includes('rankAm'),
    [effectiveMapping]
  );

  const existingIds = useMemo(
    () => new Set(collectUsedPersonIds(state).map((x) => x.toLowerCase())),
    [state]
  );

  const preparedRows = useMemo(() => {
    if (!parsedTable) return [];
    return prepareOracleImportRows({
      parsed: parsedTable,
      mapping: effectiveMapping,
      calendarMode,
      encodingMode,
      orgUnits: state.orgUnits,
      defaultUnitId,
      existingMilitaryIds: existingIds,
      rankOverrides,
      fallbackRankCode,
    });
  }, [
    parsedTable,
    effectiveMapping,
    calendarMode,
    encodingMode,
    state.orgUnits,
    defaultUnitId,
    existingIds,
    rankOverrides,
    fallbackRankCode,
  ]);

  const validCount = preparedRows.filter((r) => r.valid).length;

  const hasQuestionMarkCorruption = useMemo(
    () =>
      preparedRows.some(
        (r) => /\?{2,}|\uFFFD/.test(r.fullNameAm) || /\?{2,}|\uFFFD/.test(r.rankIdRaw)
      ),
    [preparedRows]
  );

  const emptyRankRowCount = useMemo(
    () => preparedRows.filter((r) => !r.rankIdRaw.trim()).length,
    [preparedRows]
  );

  const distinctUnresolvedRanks = useMemo(() => {
    const seen = new Set<string>();
    const list: { raw: string; count: number; currentLabel: string; matchedKnown: boolean }[] = [];
    const counts = new Map<string, number>();
    for (const r of preparedRows) {
      const k = r.rankIdRaw.trim();
      if (!k) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    for (const [raw, count] of counts.entries()) {
      if (seen.has(raw)) continue;
      seen.add(raw);
      const resolved = resolveRank(raw, rankOverrides, encodingMode, fallbackRankCode);
      if (!resolved.matchedKnown || rankOverrides[raw] !== undefined) {
        list.push({
          raw,
          count,
          currentLabel: resolved.am,
          matchedKnown: resolved.matchedKnown,
        });
      }
    }
    return list;
  }, [preparedRows, rankOverrides, encodingMode, fallbackRankCode]);

  const hasNumericUnresolvedRanks = useMemo(
    () => distinctUnresolvedRanks.some((item) => /^\d+$/.test(item.raw)),
    [distinctUnresolvedRanks]
  );

  const handleLoadText = (text: string, name?: string) => {
    setBinaryParsedTable(null);
    setUploadedFileObj(null);
    setParseError(null);
    setRankOverrides({});
    setRawText(text);
    if (name !== undefined) setFileName(name);
    setImportSummary(null);
    const parsed = parseOracleExportText(text, { firstRowIsData });
    if (parsed) {
      setColumnMapping(autoGuessOracleColumnMapping(parsed.headers));
    } else {
      setColumnMapping({});
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportSummary(null);
    setParseError(null);
    setRankOverrides({});
    setFileName(file.name);

    // Reject Oracle binary .dmp with clear guidance
    if (/\.dmp$/i.test(file.name)) {
      setRawText('');
      setBinaryParsedTable(null);
      setUploadedFileObj(null);
      setParseError(
        t(
          lang,
          'የOracle .DMP (Binary Dump) ፋይል በቀጥታ በብራውዘር አይነበብም። እባክዎ ከOracle SQL Developer / Toad ቴብሉን Excel (.xlsx / .xls), CSV, XML ወይም SQL Insert (.sql) አድርገው Export ያድርጉ።',
          'Binary Oracle .DMP dump files cannot be parsed directly in the browser. Please export the table from Oracle SQL Developer or Toad as Excel (.xlsx/.xls), CSV, XML, or SQL Insert (.sql).'
        )
      );
      return;
    }

    setIsLoadingFile(true);
    try {
      const { textPreview, parsed } = await parseOracleUploadedFile(file, {
        firstRowIsData,
        encodingMode,
      });
      setUploadedFileObj(file);
      setRawText(textPreview);
      if (parsed && parsed.rows.length > 0) {
        setBinaryParsedTable(parsed.format === 'excel' || parsed.format === 'xml' || parsed.format === 'html' ? parsed : null);
        setColumnMapping(autoGuessOracleColumnMapping(parsed.headers));
        setParseError(null);
      } else {
        setBinaryParsedTable(null);
        setColumnMapping({});
        setParseError(
          t(
            lang,
            `ፋይሉ (${file.name}) ተነቧል ነገር ግን ረድፎችና አምዶች አልተገኙበትም። Excel (.xlsx/.xls), UTF-8 CSV, XML ወይም SQL INSERT መሆኑን ያረጋግጡ።`,
            `Loaded ${file.name}, but no table columns/rows could be detected. Ensure it is an Excel (.xlsx/.xls), CSV, TSV, XML, or SQL INSERT export.`
          )
        );
      }
    } catch {
      setParseError(
        t(
          lang,
          `ፋይሉን (${file.name}) ማንበብ አልተቻለም። እባክዎ ዳታውን በExcel ወይም CSV አውጥተው ይሞክሩ።`,
          `Could not read ${file.name}. Please export as Excel (.xlsx) or CSV and retry.`
        )
      );
    } finally {
      setIsLoadingFile(false);
    }
  };

  const reparseUploadedOrText = async (
    nextFirstRowIsData: boolean,
    nextEncodingMode: OracleEncodingMode
  ) => {
    if (uploadedFileObj) {
      const { textPreview, parsed } = await parseOracleUploadedFile(uploadedFileObj, {
        firstRowIsData: nextFirstRowIsData,
        encodingMode: nextEncodingMode,
      });
      setRawText(textPreview);
      if (parsed) {
        setBinaryParsedTable(
          parsed.format === 'excel' || parsed.format === 'xml' || parsed.format === 'html'
            ? parsed
            : null
        );
        setColumnMapping(autoGuessOracleColumnMapping(parsed.headers));
      }
    } else if (rawText.trim()) {
      const reparsed = parseOracleExportText(rawText, { firstRowIsData: nextFirstRowIsData });
      if (reparsed) {
        setColumnMapping(autoGuessOracleColumnMapping(reparsed.headers));
      }
    }
  };

  const handleToggleFirstRowIsData = async (checked: boolean) => {
    setFirstRowIsData(checked);
    await reparseUploadedOrText(checked, encodingMode);
  };

  const handleChangeEncodingMode = async (nextMode: OracleEncodingMode) => {
    setEncodingMode(nextMode);
    await reparseUploadedOrText(firstRowIsData, nextMode);
  };

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([`\uFEFF${ORACLE_10G_CSV_TEMPLATE}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ENDF-Oracle10g-Contract-Template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      lang === 'am'
        ? 'የOracle 10g CSV ናሙና ቅጽ ወርዷል'
        : 'Downloaded Oracle 10g CSV import template'
    );
  };

  const handleCopySqlPlus = async () => {
    try {
      const script = sqlTab === 'asciistr' ? ORACLE_10G_ASCIISTR_SQL : ORACLE_10G_SQLPLUS_SCRIPT;
      await navigator.clipboard.writeText(script);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      showToast(t(lang, 'ኮፒ ማድረግ አልተቻለም', 'Copy failed'));
    }
  };

  const handleImport = () => {
    if (preparedRows.length === 0 || validCount === 0) return;
    const result = importOracleContracts({
      rows: preparedRows,
      targetType,
      skipDuplicates,
    });
    setImportSummary({
      ...result,
      importedTo: targetType,
    });
  };

  const handleGoToImportedModule = () => {
    if (importSummary) {
      setActiveModule(importSummary.importedTo === 'personnel' ? 'personnel' : 'recruitment');
    }
    onClose();
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-3 sm:p-6">
      <div className="mx-auto max-w-6xl border border-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#1B4332] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-emerald-200 shrink-0" />
            <div>
              <h2 className="text-base font-semibold">
                {t(
                  lang,
                  'ከOracle 10g ቴብል የአባላት የቅጥር ውል ዳታ ማስገቢያ (Oracle 10g Importer)',
                  'Oracle 10g Employment Contract Table Importer'
                )}
              </h2>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                {t(
                  lang,
                  'ከOracle 10g የተላኩ Excel (.xlsx / .xls), .CSV, .TSV, .XML, .HTML ወይም SQL INSERT (.sql) ፋይሎችን በቀጥታ ወደ ERP ያስገቡ',
                  'Import Excel (.xlsx/.xls), .CSV, .TSV, .XML, .HTML, or Oracle SQL INSERT (.sql) exports directly into ERP'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 border border-white/30 px-2.5 py-1.5 text-xs text-white hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5" />
            <span>{t(lang, 'ዝጋ', 'Close')}</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs">
          {/* Oracle 10g Export Instructions + SQL*Plus Helper */}
          <div className="border border-slate-200 bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200">
              <div className="font-semibold text-slate-900">
                {t(
                  lang,
                  'ደረጃ 1፡ ከOracle 10g ቴብል ዳታውን እንዴት አውጥተው ወደዚህ ያስገባሉ?',
                  'Step 1: How to Export Your Table from Oracle 10g'
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[#1B4332]" />
                  <span>{t(lang, 'ናሙና CSV አውርድ', 'Download CSV Template')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadText(ORACLE_10G_SAMPLE_SQL, 'oracle10g_contracts_sample.sql')}
                  className="inline-flex items-center gap-1.5 border border-[#1B4332]/40 bg-white px-2.5 py-1 text-xs font-medium text-[#1B4332] hover:bg-emerald-50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>{t(lang, 'በOracle SQL ናሙና ሞክር', 'Load Oracle SQL Sample')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowOracleGuide((v) => !v)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline px-1"
                >
                  {showOracleGuide ? t(lang, 'መመሪያ ደብቅ', 'Hide Guide') : t(lang, 'መመሪያ አሳይ', 'Show Guide')}
                </button>
              </div>
            </div>

            {showOracleGuide && (
              <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 space-y-2 text-slate-700 leading-relaxed">
                  <div>
                    <span className="font-semibold text-slate-900">
                      {t(lang, '1. ለVisualGeez Unicode (ያለ ???? Export ለማድረግ)፡ ', '1. For VisualGeez Unicode (Zero-???? Export): ')}
                    </span>
                    {t(
                      lang,
                      'ከጎን የሚገኘውን የASCIISTR(...) SQL በSQL Developer / Toad / SQL*Plus አስኪደው CSV ወይም Excel (.xlsx) Export ያድርጉ — ይህ Windows NLS_LANG ቢበላሽም አማርኛውን \\12A0 በሚል ሳይበላሽ ያወጣልና እዚህ በራሱ ወደ አማርኛ ይመልሰዋል።',
                      'Run the ASCIISTR(...) SQL on the right in SQL Developer, Toad, or SQL*Plus and export to CSV/Excel — it preserves VisualGeez Unicode cleanly without ????.'
                    )}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">
                      {t(lang, '2. በSQL Developer / Toad ቀጥታ Export፡ ', '2. Direct SQL Developer / Toad Export: ')}
                    </span>
                    {t(
                      lang,
                      'Tools → Preferences → Environment → Encoding ወደ UTF-8 ቀይረው Excel (.xlsx) ወይም CSV/Insert (.sql) Export ያድርጉ (በSQL*Plus ከሆነ set NLS_LANG=AMERICAN_AMERICA.AL32UTF8 ይጠቀሙ)።',
                      'Set SQL Developer Encoding to UTF-8 (or NLS_LANG=AMERICAN_AMERICA.AL32UTF8) and export as Excel (.xlsx), CSV, XML, or SQL Insert.'
                    )}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">
                      {t(lang, '3. ወደዚህ ማስገባት፡ ', '3. Upload or Paste Below: ')}
                    </span>
                    {t(
                      lang,
                      'የወጣውን ፋይል ከታች ይምረጡ (ወይም Copy-Paste ያድርጉ)፣ አምዶቹንና RANK_ID አረጋግጠው «ወደ ሲስተም አስገባ» ይጫኑ።',
                      'Upload the exported file or paste rows below, verify column & RANK_ID mappings, and click Import.'
                    )}
                  </div>
                </div>
                <div className="lg:col-span-6 border border-slate-200 bg-slate-900 text-slate-100 p-3 font-mono text-[11px] relative">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSqlTab('asciistr')}
                        className={`px-2 py-0.5 border text-[10px] ${
                          sqlTab === 'asciistr'
                            ? 'border-emerald-400 bg-emerald-950 text-emerald-200'
                            : 'border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        VisualGeez ASCIISTR SQL
                      </button>
                      <button
                        type="button"
                        onClick={() => setSqlTab('sqlplus')}
                        className={`px-2 py-0.5 border text-[10px] ${
                          sqlTab === 'sqlplus'
                            ? 'border-emerald-400 bg-emerald-950 text-emerald-200'
                            : 'border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        SQL*Plus SPOOL
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySqlPlus}
                      className="inline-flex items-center gap-1 text-emerald-300 hover:text-white"
                    >
                      {copiedSql ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedSql ? t(lang, 'ተቀድቷል', 'Copied') : t(lang, 'ኮፒ', 'Copy')}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto max-h-44 whitespace-pre leading-relaxed">
                    {sqlTab === 'asciistr' ? ORACLE_10G_ASCIISTR_SQL : ORACLE_10G_SQLPLUS_SCRIPT}
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Upload / Paste & Import Options */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-slate-900">
                  {t(
                    lang,
                    'ደረጃ 2፡ የOracle 10g ፋይል ይምረጡ (.xlsx, .xls, .csv, .sql, .xml) ወይም እዚህ ይለጥፉ',
                    'Step 2: Upload Oracle 10g Export File (.xlsx, .xls, .csv, .sql, .xml) or Paste'
                  )}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt,.sql,.xml,.html,.htm"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isLoadingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {isLoadingFile
                        ? t(lang, 'በማንበብ ላይ...', 'Reading...')
                        : t(lang, 'ፋይል ምረጥ (Excel / CSV / SQL)', 'Choose File (Excel / CSV / SQL)')}
                    </span>
                  </button>
                  {(rawText || binaryParsedTable) && (
                    <button
                      type="button"
                      onClick={() => handleLoadText('', '')}
                      className="border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      {t(lang, 'አጽዳ', 'Clear')}
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => handleLoadText(e.target.value)}
                placeholder={t(
                  lang,
                  'ከOracle 10g / Excel ኮፒ ያደረጉትን ዳታ (Tab/Comma/SQL INSERT) እዚህ Paste ያድርጉ ወይም ከላይ «ፋይል ምረጥ» ይጫኑ...',
                  'Paste rows copied from Oracle 10g / Excel / SQL INSERT here, or click Choose File above...'
                )}
                className="w-full border border-slate-300 bg-white p-3 font-mono text-[11px] text-slate-800 focus:border-[#1B4332] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-500 font-mono">
                  {fileName ? (
                    <>
                      {t(lang, 'የተጫነ ፋይል', 'Loaded file')}: {fileName}
                      {parsedTable
                        ? ` · ${parsedTable.rows.length} ${t(lang, 'ረድፎች', 'rows')} (${parsedTable.format})`
                        : ''}
                    </>
                  ) : parsedTable ? (
                    `${parsedTable.rows.length} ${t(lang, 'ረድፎች ተገኝተዋል', 'rows detected')} (${parsedTable.format})`
                  ) : null}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={firstRowIsData}
                    onChange={(e) => handleToggleFirstRowIsData(e.target.checked)}
                  />
                  <span>
                    {t(
                      lang,
                      'የመጀመሪያው መስመር ዳታ ነው (Header የለውም)',
                      'First row is data (no column header row)'
                    )}
                  </span>
                </label>
              </div>
            </div>

            <div className="lg:col-span-5 border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <div className="font-semibold text-slate-900 border-b border-slate-200 pb-2">
                {t(lang, 'የማስገቢያ ቅንብሮች (Import Settings)', 'Import Configuration')}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'የሚገባበት ሞጁል (Target Module)', 'Destination Module')}
                </label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as 'personnel' | 'candidates')}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="personnel">
                    {t(
                      lang,
                      '01. የአባላት ዋና መዝገብ እና ደመወዝ (Active Contract Roster)',
                      '01. Personnel Master & Payroll Roster (Active Contracts)'
                    )}
                  </option>
                  <option value="candidates">
                    {t(
                      lang,
                      '03. የምልምል / አመልካች የቅጥር ዝርዝር (Pre-Enlistment Queue)',
                      '03. Recruitment Vetting & Pre-Enlistment Queue'
                    )}
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'የVisualGeez / Oracle 10g ኢንኮዲንግ', 'VisualGeez / Oracle File Encoding')}
                </label>
                <select
                  value={encodingMode}
                  onChange={(e) => handleChangeEncodingMode(e.target.value as OracleEncodingMode)}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="auto">
                    {t(
                      lang,
                      'ራስ-ሰር (VisualGeez Unicode / UTF-8 / UTF-16 / ASCIISTR)',
                      'Auto-Detect (VisualGeez Unicode / UTF-8 / UTF-16 / ASCIISTR)'
                    )}
                  </option>
                  <option value="utf-8">UTF-8 (VisualGeez Unicode)</option>
                  <option value="utf-16le">UTF-16 LE (Windows Unicode Export)</option>
                  <option value="utf-16be">UTF-16 BE</option>
                  <option value="mojibake">
                    {t(
                      lang,
                      'Oracle WE8MSWIN1252 Mojibake ማስተካከያ (áˆ€ → አ)',
                      'Oracle WE8MSWIN1252 Mojibake Repair (áˆ€ → አ)'
                    )}
                  </option>
                  <option value="vg2000">
                    {t(
                      lang,
                      'VisualGeez 2000 Legacy (VG2 ASCII → Unicode)',
                      'VisualGeez 2000 Legacy (VG2 ASCII → Unicode)'
                    )}
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'በOracle 10g ቴብል ያለው የቀን አቆጣጠር', 'Date Calendar Used in Oracle 10g')}
                </label>
                <select
                  value={calendarMode}
                  onChange={(e) => setCalendarMode(e.target.value as OracleCalendarMode)}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="gregorian">
                    {t(lang, 'የአውሮፓውያን አቆጣጠር (Gregorian — 2018-09-15 / 15-SEP-18)', 'Gregorian Calendar (YYYY-MM-DD / DD-MON-YY)')}
                  </option>
                  <option value="ethiopian">
                    {t(lang, 'የኢትዮጵያ አቆጣጠር (Ethiopian Calendar — 2011-01-05 ዓ.ም)', 'Ethiopian Calendar (EC → auto-convert to Dual Date)')}
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'ነባሪ ዕዝ / ክፍል (ዕዝ ካልተገለጸ)', 'Fallback Command / Unit (if empty)')}
                </label>
                <select
                  value={defaultUnitId}
                  onChange={(e) => setDefaultUnitId(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {state.orgUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {`[${u.code}] ${lang === 'am' ? u.nameAm : u.nameEn}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t(lang, 'ነባሪ ማዕረግ (RANK_ID ባዶ ሲሆን)', 'Fallback Rank (when RANK_ID is blank)')}
                </label>
                <select
                  value={fallbackRankCode}
                  onChange={(e) => setFallbackRankCode(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {ENDF_RANK_RETIREMENT_RULES.map((rule) => (
                    <option key={rule.code} value={rule.code}>
                      {lang === 'am'
                        ? `${rule.fullAm} (${rule.code})`
                        : `${rule.rankEn} (${rule.code})`}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 pt-1 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                <span>
                  {t(
                    lang,
                    'ቀድሞ የተመዘገበ መለያ ቁጥር ካለ ዝለል (Skip duplicate IDs)',
                    'Skip records whose Military/National ID already exists'
                  )}
                </span>
              </label>
            </div>
          </div>

          {/* Diagnostic / Parse Error Banner */}
          {(parseError || (rawText.trim().length > 0 && !parsedTable)) && (
            <div className="border border-red-300 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-red-900">
              <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  {t(lang, 'የተላከው ዳታ ቅርጸት ማንበብ አልተቻለም', 'Could Not Parse Exported Data')}
                </div>
                <div className="text-xs leading-relaxed">
                  {parseError ||
                    t(
                      lang,
                      'ዳታው ቢያንስ 1 Header መስመር እና 1 የዳታ መስመር (ወይም የSQL INSERT INTO ትዕዛዝ) ሊኖረው ይገባል። Header ከሌለው «የመጀመሪያው መስመር ዳታ ነው» የሚለውን ይምረጡ።',
                      'Data must contain either SQL INSERT statements or delimited/Excel columns. If your export has no header row, check "First row is data" above.'
                    )}
                </div>
              </div>
            </div>
          )}

          {/* Completion Summary Banner */}
          {importSummary && (
            <div className="border border-emerald-300 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  {t(
                    lang,
                    `ተሳክቷል! ${importSummary.importedCount} የአባላት የቅጥር ውል መዝገቦች ወደ ሲስተሙ ገብተዋል (${importSummary.skippedCount} ተዘለዋል)።`,
                    `Done! Imported ${importSummary.importedCount} contract records into ERP (${importSummary.skippedCount} skipped).`
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={handleGoToImportedModule}
                className="px-3 py-1.5 bg-[#1B4332] text-white text-xs font-medium hover:bg-[#143326]"
              >
                {importSummary.importedTo === 'personnel'
                  ? t(lang, 'ወደ ሞጁል 01 (የአባላት ዝርዝር) ሂድ', 'Open Module 01 (Personnel Roster)')
                  : t(lang, 'ወደ ሞጁል 03 (አመልካቾች) ሂድ', 'Open Module 03 (Applicants)')}
              </button>
            </div>
          )}

          {/* Step 3: Column Mapping + Live Validation Preview */}
          {parsedTable && (
            <div className="border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                <div>
                  <span className="font-semibold text-slate-900">
                    {t(
                      lang,
                      `ደረጃ 3፡ የአምድ ማመሳሰያ (Column Mapping) እና ቅድመ እይታ (${validCount}/${preparedRows.length} ዝግጁ)`,
                      `Step 3: Column Mapping & Preview (${validCount}/${preparedRows.length} ready)`
                    )}
                  </span>
                  {parsedTable.tableName && (
                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                      TABLE: {parsedTable.tableName}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={validCount === 0}
                  onClick={handleImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] disabled:opacity-40 whitespace-nowrap"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>
                    {t(
                      lang,
                      `${validCount} መዝገቦችን ወደ ሲስተም አስገባ`,
                      `Import ${validCount} Records into ERP`
                    )}
                  </span>
                </button>
              </div>

              {!hasNameMapping && (
                <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 flex items-center gap-2 text-amber-900 text-xs">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    {t(
                      lang,
                      'ማሳሰቢያ፡ የስም አምድ በራሱ አልታወቀም — ከታች በሚገኙት የOracle አምዶች ውስጥ ቢያንስ አንዱን ወደ «ሙሉ ስም (FULL_NAME)» ወይም «የራስ ስም (FIRST_NAME)» ይምረጡ።',
                      'Name column not auto-matched — select "Full Name" or "First Name" on the matching Oracle column below to enable import.'
                    )}
                  </span>
                </div>
              )}

              {!hasRankMapping && (
                <div className="border-b border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-950 text-xs">
                  <div className="flex items-start gap-2 max-w-3xl">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        {t(
                          lang,
                          'የማዕረግ አምድ (RANK_ID) አልተመረጠም — ለሁሉም ነባሪ «መሰረታዊ ወታደር» እየሰጠ ነው!',
                          'No column is mapped to Rank (RANK_ID) — defaulting every row to Private!'
                        )}
                      </div>
                      <div className="text-amber-900 mt-0.5">
                        {t(
                          lang,
                          'ከጎን ያለው ዝርዝር ውስጥ ማዕረግ የያዘውን የOracle አምድ ይምረጡ (ከዚህ ባዶ ከሆነ ራስ-ሰር ከታች ያሉትን አምዶች ይፈትሹ)።',
                          'Pick which Oracle column contains the rank code/title on the right.'
                        )}
                      </div>
                    </div>
                  </div>
                  <select
                    value=""
                    onChange={(e) => {
                      const colIdx = Number(e.target.value);
                      if (Number.isFinite(colIdx)) {
                        setColumnMapping((prev) => ({ ...prev, [colIdx]: 'rankAm' }));
                      }
                    }}
                    className="border border-amber-400 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                  >
                    <option value="">
                      {t(lang, '— የRANK_ID አምድ እዚህ ይምረጡ —', '— Assign RANK_ID Column Here —')}
                    </option>
                    {parsedTable.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {`${h} (${t(lang, 'ናሙና', 'e.g.')}: ${parsedTable.rows[0]?.[i] || '—'})`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {hasRankMapping && emptyRankRowCount > 0 && (
                <div className="border-b border-amber-200 bg-amber-50/70 px-4 py-2 flex items-center gap-2 text-amber-900 text-xs">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `${emptyRankRowCount} ረድፎች ላይ የRANK_ID ዋጋ ባዶ (NULL) ስለሆነ በነባሪ «${ENDF_RANK_RETIREMENT_RULES.find((r) => r.code === fallbackRankCode)?.fullAm ?? 'መሰረታዊ ወታደር'}» ተሰጥቷቸዋል።`,
                      `${emptyRankRowCount} rows have an empty RANK_ID cell and used the fallback rank.`
                    )}
                  </span>
                </div>
              )}

              {hasQuestionMarkCorruption && (
                <div className="border-b border-red-300 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-red-900 text-xs">
                  <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 leading-relaxed">
                    <div className="font-semibold">
                      {t(
                        lang,
                        'ማስጠንቀቂያ፡ በተጫነው ፋይል ውስጥ የVisualGeez Unicode አማርኛ ስምና ማዕረግ ቀድሞውኑ በ???? ወጥቷል!',
                        'Warning: VisualGeez Unicode Amharic text inside this file was already saved as literal ???? by Oracle!'
                      )}
                    </div>
                    <div>
                      {t(
                        lang,
                        'Oracle 10g በWindows Client ላይ ያለ UTF-8 Export ሲያደርግ ፊደላቱን ወደ ? (0x3F) ስለሚቀይራቸው ፋይሉ ከወጣ በኋላ መመለስ አይቻልም። መፍትሔ፡ ከላይ በደረጃ 1 ያለውን «VisualGeez ASCIISTR SQL» ኮፒ አድርገው በOracle 10g አስኪዱና Export ያድርጉ (ወይም በSQL Developer Encoding: UTF-8 አድርገው .xlsx / .csv ያውጡ)።',
                        'When Oracle 10g exports on Windows without UTF-8, it replaces VisualGeez Unicode glyphs with literal ? before writing the file. Solution: Run the "VisualGeez ASCIISTR SQL" query in Step 1 above and export to CSV/Excel (or set SQL Developer Encoding to UTF-8 and export .xlsx/.csv).'
                      )}
                    </div>
                  </div>
                </div>
              )}

              {distinctUnresolvedRanks.length > 0 && (
                <div className="border-b border-slate-200 bg-emerald-50/40 px-4 py-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      {t(
                        lang,
                        'የRANK_ID ማዕረግ ማዛመጃ (እያንዳንዱን የOracle RANK_ID ኮድ ወደ ትክክለኛው ወታደራዊ ማዕረግ ያዛምዱ)',
                        'RANK_ID Lookup Mapping (Assign each Oracle RANK_ID code to its ENDF rank)'
                      )}
                    </div>
                    {hasNumericUnresolvedRanks && (
                      <button
                        type="button"
                        onClick={() =>
                          setRankOverrides((prev) => ({
                            ...prev,
                            ...buildAutoNumericRankOverrides(
                              distinctUnresolvedRanks.map((d) => d.raw)
                            ),
                          }))
                        }
                        className="border border-[#1B4332]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B4332] hover:bg-emerald-50 whitespace-nowrap"
                      >
                        {t(
                          lang,
                          'ቁጥሮችን በENDF መደበኛ ማዕረግ ቅደም ተከተል አዛምድ (1→መሰ/ወታደር...)',
                          'Auto-Assign Numeric IDs by ENDF Rank Order'
                        )}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {distinctUnresolvedRanks.map((item) => (
                      <div key={item.raw} className="border border-slate-200 bg-white p-2 text-xs">
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-700">
                          <span>RANK_ID: {item.raw}</span>
                          <span className="text-slate-400">({item.count})</span>
                        </div>
                        <select
                          value={rankOverrides[item.raw] ?? ''}
                          onChange={(e) =>
                            setRankOverrides((prev) => ({
                              ...prev,
                              [item.raw]: e.target.value,
                            }))
                          }
                          className="mt-1 w-full border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="">
                            {t(lang, `እንዳለ አቆይ (${item.raw})`, `Keep as (${item.raw})`)}
                          </option>
                          {ENDF_RANK_RETIREMENT_RULES.map((rule) => (
                            <option key={rule.code} value={rule.code}>
                              {lang === 'am'
                                ? `${rule.fullAm} (${rule.code})`
                                : `${rule.rankEn} (${rule.code})`}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Column Mapper Grid */}
              <div className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/40">
                {parsedTable.headers.map((header, idx) => {
                  const sampleVal = parsedTable.rows[0]?.[idx] ?? '';
                  return (
                    <div key={idx} className="border border-slate-200 bg-white p-2.5">
                      <div className="text-[11px] font-mono text-slate-700 font-semibold truncate" title={header}>
                        Oracle: {header}
                      </div>
                      {sampleVal && (
                        <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5" title={sampleVal}>
                          {t(lang, 'ናሙና', 'e.g.')}: {sampleVal}
                        </div>
                      )}
                      <select
                        value={effectiveMapping[idx] ?? 'ignore'}
                        onChange={(e) =>
                          setColumnMapping((prev) => ({
                            ...prev,
                            [idx]: e.target.value as OracleTargetField,
                          }))
                        }
                        className="mt-1.5 w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                      >
                        {ORACLE_FIELD_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {lang === 'am' ? opt.labelAm : opt.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {/* Parsed Rows Preview Table */}
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 sticky top-0">
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">{t(lang, 'EMP_CPA / መለያ', 'EMP_CPA / ID')}</th>
                      <th className="py-2 px-3">{t(lang, 'ሙሉ ስም እና ጾታ', 'Full Name & Sex')}</th>
                      <th className="py-2 px-3">{t(lang, 'ማዕረግ (RANK_ID)', 'Rank')}</th>
                      <th className="py-2 px-3">{t(lang, 'ክፍል / ዓይነት', 'Dept / Army Type')}</th>
                      <th className="py-2 px-3">{t(lang, 'HIRE_DATE', 'Hire Date')}</th>
                      <th className="py-2 px-3 text-right">{t(lang, 'ደመወዝ / ዕርከን', 'Salary / Erken')}</th>
                      <th className="py-2 px-3">{t(lang, 'ማጣቀሻ / ጡረታ', 'Ref / Pension')}</th>
                      <th className="py-2 px-3">{t(lang, 'ማረጋገጫ', 'Validation')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {preparedRows.slice(0, 50).map((row) => (
                      <tr key={row.rowIndex} className={row.valid ? '' : 'bg-red-50/50'}>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500">
                          {row.rowIndex}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-800">
                          {row.militaryId || t(lang, 'በራሱ ይፈጠራል', 'Auto')}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{row.fullNameAm || '—'}</div>
                          <div className="text-[10px] text-slate-500">
                            {row.gender} {row.maritalStatus ? `· ${row.maritalStatus}` : ''} {row.healthStatusRaw ? `· ${row.healthStatusRaw}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          <div>{lang === 'am' ? row.rankAm : row.rankEn}</div>
                          {row.rankIdRaw && (
                            <div className="text-[10px] font-mono text-slate-400">
                              RANK_ID: {row.rankIdRaw}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          <div>{lang === 'am' ? row.unitNameAm : row.unitNameEn}</div>
                          {row.armyType && (
                            <div className="text-[10px] text-slate-500">{row.armyType}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatDualDate(row.contractDateIso, lang)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          <div>{row.baseSalaryETB.toLocaleString()} ETB</div>
                          {row.erken && (
                            <div className="text-[10px] text-slate-500">
                              {t(lang, 'ዕርከን', 'Erken')}: {row.erken}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                          <div>{row.referenceNo || '—'}</div>
                          {row.pensionCode && (
                            <div className="text-[10px] text-slate-400">{row.pensionCode}</div>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          {row.warnings.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 text-[11px]">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span>{row.warnings.join(', ')}</span>
                            </span>
                          ) : (
                            <span className="text-emerald-700 text-[11px] font-medium">
                              {t(lang, 'ዝግጁ (OK)', 'Ready')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preparedRows.length > 50 && (
                  <div className="px-4 py-2 text-[11px] text-slate-500 border-t border-slate-200 bg-slate-50">
                    {t(
                      lang,
                      `መጀመሪያ 50 ረድፎች እየታዩ ነው — ሲያስገቡ ሁሉም ${preparedRows.length} ረድፎች ይገባሉ`,
                      `Showing first 50 rows — all ${preparedRows.length} rows will be imported`
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
