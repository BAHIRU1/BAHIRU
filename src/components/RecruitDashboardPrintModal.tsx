import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  CalendarRange,
  CheckSquare,
  Download,
  FileText,
  Loader2,
  PieChart as PieChartIcon,
  Printer,
  Shuffle,
  Square,
  X,
} from 'lucide-react';
import {
  CandidateRecord,
  Language,
  RecruitGanttPhase,
  RecruitQuotaPlan,
} from '../types/erp';
import { t } from '../i18n/translations';
import { formatDualDate, formatEthiopicFileDate } from '../utils/ethiopianCalendar';
import { exportHtmlElementToPdf } from '../utils/pdfExport';
import { ENDF_CREST_IMAGE, RECRUIT_TRAINING_CENTERS } from '../data/seedData';
import {
  ALL_TRAINING_CENTER_IDS,
  ETHIOPIAN_MONTHS,
  REGION_CHART_PALETTE,
  buildDefaultRecruitPhases,
  getEthiopicMonthLabel,
  getQuarterForMonth,
  getZoneTrainingBreakdown,
} from '../data/recruitQuotaSeed';
import { StatusText } from './UIPrimitives';

function escapeHtml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeDonutSlice(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number
): string {
  const clampedEnd = endAngle - startAngle >= 359.99 ? startAngle + 359.95 : endAngle;
  const startOuter = polarToCartesian(cx, cy, outerRadius, clampedEnd);
  const endOuter = polarToCartesian(cx, cy, outerRadius, startAngle);
  const startInner = polarToCartesian(cx, cy, innerRadius, clampedEnd);
  const endInner = polarToCartesian(cx, cy, innerRadius, startAngle);
  const largeArc = clampedEnd - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    startOuter.x.toFixed(2),
    startOuter.y.toFixed(2),
    'A',
    outerRadius,
    outerRadius,
    0,
    largeArc,
    0,
    endOuter.x.toFixed(2),
    endOuter.y.toFixed(2),
    'L',
    endInner.x.toFixed(2),
    endInner.y.toFixed(2),
    'A',
    innerRadius,
    innerRadius,
    0,
    largeArc,
    1,
    startInner.x.toFixed(2),
    startInner.y.toFixed(2),
    'Z',
  ].join(' ');
}

function PrintGanttBarSvg({
  startMonth,
  endMonth,
  progressPercent,
  color,
  isPhase,
}: {
  startMonth: number;
  endMonth: number;
  progressPercent: number;
  color: string;
  isPhase?: boolean;
}) {
  const safeStart = Math.max(1, Math.min(13, Math.round(startMonth || 1)));
  const safeEnd = Math.max(safeStart, Math.min(13, Math.round(endMonth || safeStart)));
  const safePct = Math.max(0, Math.min(100, Math.round(progressPercent || 0)));

  const colW = 40; // 13 * 40 = 520
  const x = (safeStart - 1) * colW + 2;
  const fullW = (safeEnd - safeStart + 1) * colW - 4;
  const fillW = Math.round((fullW * safePct) / 100);
  const barH = isPhase ? 14 : 12;
  const y = isPhase ? 4 : 5;

  return (
    <svg viewBox="0 0 520 22" className="w-full h-5 block" preserveAspectRatio="none">
      {ETHIOPIAN_MONTHS.map((m, idx) => (
        <g key={m.index}>
          <rect
            x={idx * colW}
            y={0}
            width={colW}
            height={22}
            fill={idx % 2 === 0 ? '#ffffff' : '#f8fafc'}
          />
          <line
            x1={(idx + 1) * colW}
            y1={0}
            x2={(idx + 1) * colW}
            y2={22}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
        </g>
      ))}
      <rect
        x={x}
        y={y}
        width={fullW}
        height={barH}
        fill={color}
        fillOpacity={0.24}
        stroke={color}
        strokeWidth="1"
      />
      {fillW > 0 && <rect x={x} y={y} width={fillW} height={barH} fill={color} fillOpacity={0.92} />}
    </svg>
  );
}

export function exportFullRecruitDashboardWord({
  plan,
  candidates,
  lang,
  includeZonesInGantt,
}: {
  plan: RecruitQuotaPlan;
  candidates: CandidateRecord[];
  lang: Language;
  includeZonesInGantt: boolean;
}) {
  const todayDual = formatDualDate(new Date().toISOString().slice(0, 10), lang);
  const phases =
    plan.phases && plan.phases.length > 0 ? plan.phases : buildDefaultRecruitPhases(plan.status);

  const sumRegionQuota = plan.regions.reduce((s, r) => s + r.plannedQuota, 0);
  const sumFemale = plan.regions.reduce((s, r) => s + r.femaleTarget, 0);
  const totalZones = plan.regions.reduce((s, r) => s + r.zones.length, 0);
  const avgPhasePct =
    phases.length > 0
      ? Math.round(phases.reduce((s, p) => s + p.progressPercent, 0) / phases.length)
      : 0;

  const byRegionActual = new Map<string, number>();
  const byZoneActual = new Map<string, number>();
  for (const c of candidates) {
    const rKey = (c.regionAm || '').trim();
    if (rKey) byRegionActual.set(rKey, (byRegionActual.get(rKey) ?? 0) + 1);
    const zKey = `${rKey}::${(c.zoneAm || '').trim()}`;
    if (c.zoneAm) byZoneActual.set(zKey, (byZoneActual.get(zKey) ?? 0) + 1);
  }

  const tcCounts = new Map<string, number>();
  for (const tcId of ALL_TRAINING_CENTER_IDS) tcCounts.set(tcId, 0);
  for (const reg of plan.regions) {
    for (const z of reg.zones) {
      const bd = getZoneTrainingBreakdown(z);
      for (const tcId of ALL_TRAINING_CENTER_IDS) {
        tcCounts.set(tcId, (tcCounts.get(tcId) ?? 0) + (bd[tcId] ?? 0));
      }
    }
  }

  const monthCellsHeader = ETHIOPIAN_MONTHS.map(
    (m) =>
      `<th style="text-align:center;font-size:8pt;padding:3px 2px;">${escapeHtml(
        lang === 'am' ? m.shortAm : m.shortEn
      )}</th>`
  ).join('');

  const buildWordGanttRowCells = (startM: number, endM: number, pct: number, color: string) => {
    const s = Math.max(1, Math.min(13, startM));
    const e = Math.max(s, Math.min(13, endM));
    return ETHIOPIAN_MONTHS.map((m) => {
      const active = m.index >= s && m.index <= e;
      return `<td style="padding:2px;text-align:center;background:${
        active ? color : '#ffffff'
      };color:${active ? '#ffffff' : '#94a3b8'};font-size:7.5pt;font-weight:${
        active ? 'bold' : 'normal'
      };">${active ? `${pct}%` : ''}</td>`;
    }).join('');
  };

  const title =
    lang === 'am'
      ? `የ${plan.fiscalYearEc} ዓ.ም (ዙር ${plan.intakeRound}) ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን — ሙሉ ዳሽቦርድ እና የጋንት ሪፖርት`
      : `EC ${plan.fiscalYearEc} (Round ${plan.intakeRound}) Annual Army Recruitment Plan — Complete Dashboard & Gantt Dossier`;

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 1.2cm; }
    body { font-family: 'Nyala', 'Noto Sans Ethiopic', 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 9.5pt; }
    .hdr { border-bottom: 2px solid #1B4332; padding-bottom: 8px; margin-bottom: 12px; }
    .org { font-size: 10.5pt; font-weight: bold; color: #1B4332; }
    .title { font-size: 14pt; font-weight: bold; margin-top: 3px; }
    .meta { font-size: 8.5pt; color: #475569; margin-top: 3px; }
    h3 { font-size: 11pt; color: #1B4332; margin: 14px 0 6px 0; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th { background: #f1f5f9; color: #0f172a; font-weight: bold; border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 8.5pt; text-align: left; }
    td { border: 1px solid #cbd5e1; padding: 4px 6px; font-size: 8.5pt; vertical-align: middle; }
    .num { text-align: right; font-family: Consolas, monospace; }
  </style>
</head>
<body>
  <div class="hdr">
    <div class="org">${escapeHtml(
      lang === 'am'
        ? 'የኢትዮጵያ መከላከያ ሰራዊት · የሰው ሃብት ዋና መምሪያ'
        : 'Ethiopian National Defense Force · HR General Directorate'
    )}</div>
    <div class="title">${escapeHtml(title)}</div>
    <div class="meta">${escapeHtml(todayDual)} · ${escapeHtml(plan.status)} · ${
    plan.regions.length
  } ${escapeHtml(lang === 'am' ? 'ክልሎች' : 'Regions')} / ${totalZones} ${escapeHtml(
    lang === 'am' ? 'ዞኖች' : 'Zones'
  )}</div>
  </div>

  <h3>1. ${escapeHtml(lang === 'am' ? 'ዋና አፈጻጸም እና ኢላማ ማጠቃለያ (KPI)' : 'Executive KPI Summary')}</h3>
  <table>
    <tr>
      <th>${escapeHtml(lang === 'am' ? 'ጠቅላላ የምልምል ዕቅድ' : 'National Target')}</th>
      <th>${escapeHtml(lang === 'am' ? 'የሴት ኢላማ' : 'Female Target')}</th>
      <th>${escapeHtml(lang === 'am' ? 'የተካተቱ ክልሎችና ዞኖች' : 'Regions & Zones')}</th>
      <th>${escapeHtml(lang === 'am' ? 'ጠቅላላ የጋንት አፈጻጸም' : 'Gantt Avg Progress')}</th>
      <th>${escapeHtml(lang === 'am' ? 'የተመዘገቡ ምልምሎች' : 'Registered Candidates')}</th>
    </tr>
    <tr>
      <td class="num"><b>${sumRegionQuota.toLocaleString()}</b></td>
      <td class="num">${sumFemale.toLocaleString()} (${
    sumRegionQuota > 0 ? ((sumFemale / sumRegionQuota) * 100).toFixed(1) : '0.0'
  }%)</td>
      <td class="num">${plan.regions.length} / ${totalZones}</td>
      <td class="num">${avgPhasePct}%</td>
      <td class="num">${candidates.length.toLocaleString()}</td>
    </tr>
  </table>

  <h3>2. ${escapeHtml(
    lang === 'am'
      ? 'የ4ቱ ብሔራዊ ስብጥር ማሰልጠኛ ማዕከላት ድርሻ'
      : '4 Mixed National Training Centers Breakdown'
  )}</h3>
  <table>
    <tr>
      ${RECRUIT_TRAINING_CENTERS.map((tc) => `<th>${escapeHtml(lang === 'am' ? tc.am : tc.en)}</th>`).join('')}
    </tr>
    <tr>
      ${RECRUIT_TRAINING_CENTERS.map((tc) => {
        const c = tcCounts.get(tc.id) ?? 0;
        const pct = sumRegionQuota > 0 ? ((c / sumRegionQuota) * 100).toFixed(1) : '0.0';
        return `<td class="num"><b>${c.toLocaleString()}</b> (${pct}%)</td>`;
      }).join('')}
    </tr>
  </table>

  <h3>3. ${escapeHtml(
    lang === 'am'
      ? 'የስራ ደረጃዎች እና የ14ቱ ክልሎች 13-ወር ጋንት ቻርት (መስከረም–ጳጉሜ)'
      : 'Operational Phases & 14 Regions 13-Month Gantt Chart (Meskerem–Pagume)'
  )}</h3>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(lang === 'am' ? 'ደረጃ / ክልል / ዞን' : 'Phase / Region / Zone')}</th>
        <th>${escapeHtml(lang === 'am' ? 'ኮታ / ባለቤት' : 'Quota / Owner')}</th>
        <th>${escapeHtml(lang === 'am' ? 'አፈጻጸም' : 'Progress')}</th>
        ${monthCellsHeader}
      </tr>
    </thead>
    <tbody>
      ${phases
        .map(
          (ph) => `<tr>
            <td><b>[${escapeHtml(ph.code)}]</b> ${escapeHtml(lang === 'am' ? ph.titleAm : ph.titleEn)}</td>
            <td>${escapeHtml(lang === 'am' ? ph.ownerAm : ph.ownerEn)}</td>
            <td class="num">${ph.progressPercent}%</td>
            ${buildWordGanttRowCells(ph.startMonth, ph.endMonth, ph.progressPercent, '#1B4332')}
          </tr>`
        )
        .join('')}
      ${plan.regions
        .map((reg, idx) => {
          const col = REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length];
          const rs = reg.startMonth ?? 2;
          const re = reg.endMonth ?? 8;
          const rp = reg.progressPercent ?? 0;
          const regRow = `<tr style="background:#f8fafc;">
            <td><b>[${escapeHtml(reg.shortCode)}] ${escapeHtml(lang === 'am' ? reg.regionAm : reg.regionEn)}</b></td>
            <td class="num"><b>${reg.plannedQuota.toLocaleString()}</b></td>
            <td class="num"><b>${rp}%</b></td>
            ${buildWordGanttRowCells(rs, re, rp, col)}
          </tr>`;
          if (!includeZonesInGantt) return regRow;
          const zRows = reg.zones
            .map((z) => {
              const zs = z.startMonth ?? rs;
              const ze = z.endMonth ?? re;
              const zp = z.progressPercent ?? rp;
              return `<tr>
                <td style="padding-left:18px;">↳ ${escapeHtml(lang === 'am' ? z.zoneAm : z.zoneEn)}</td>
                <td class="num">${z.plannedQuota.toLocaleString()}</td>
                <td class="num">${zp}%</td>
                ${buildWordGanttRowCells(zs, ze, zp, col)}
              </tr>`;
            })
            .join('');
          return regRow + zRows;
        })
        .join('')}
    </tbody>
  </table>

  <h3>4. ${escapeHtml(
    lang === 'am'
      ? 'የ14ቱ ክልሎችና የሁሉም ዞኖች ዝርዝር ስርጭት እና ማሰልጠኛ ስብጥር'
      : 'Complete 14 Regions & Zones Quota and Training Center Breakdown'
  )}</h3>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(lang === 'am' ? 'ክልል' : 'Region')}</th>
        <th>${escapeHtml(lang === 'am' ? 'ዞን' : 'Zone')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ኮታ' : 'Quota')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ሴት' : 'Female')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ድርሻ %' : 'Share %')}</th>
        <th>${escapeHtml(lang === 'am' ? 'ወራት' : 'Months')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ሁርሶ' : 'Hurso')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ጦላይ' : 'Tolay')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ብር ሸለቆ' : 'Bir Sheleko')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'ብላቴ' : 'Blate')}</th>
        <th class="num">${escapeHtml(lang === 'am' ? 'የተመዘገቡ' : 'Registered')}</th>
      </tr>
    </thead>
    <tbody>
      ${plan.regions
        .map((reg) => {
          const rShare = sumRegionQuota > 0 ? ((reg.plannedQuota / sumRegionQuota) * 100).toFixed(1) : '0.0';
          const rAct = byRegionActual.get(reg.regionAm) ?? 0;
          const rTc: Record<string, number> = {
            'trn-hurso': 0,
            'trn-tolay': 0,
            'trn-bir-sheleko': 0,
            'trn-blate': 0,
          };
          for (const z of reg.zones) {
            const bd = getZoneTrainingBreakdown(z);
            for (const k of ALL_TRAINING_CENTER_IDS) rTc[k] = (rTc[k] ?? 0) + (bd[k] ?? 0);
          }
          const rHtml = `<tr style="background:#f1f5f9;font-weight:bold;">
            <td>${escapeHtml(lang === 'am' ? reg.regionAm : reg.regionEn)}</td>
            <td>${escapeHtml(lang === 'am' ? `ሁሉም (${reg.zones.length} ዞኖች)` : `All (${reg.zones.length} Zones)`)}</td>
            <td class="num">${reg.plannedQuota.toLocaleString()}</td>
            <td class="num">${reg.femaleTarget.toLocaleString()}</td>
            <td class="num">${rShare}%</td>
            <td>${escapeHtml(getEthiopicMonthLabel(reg.startMonth ?? 2, lang, true))}–${escapeHtml(
            getEthiopicMonthLabel(reg.endMonth ?? 8, lang, true)
          )}</td>
            <td class="num">${rTc['trn-hurso']}</td>
            <td class="num">${rTc['trn-tolay']}</td>
            <td class="num">${rTc['trn-bir-sheleko']}</td>
            <td class="num">${rTc['trn-blate']}</td>
            <td class="num">${rAct}</td>
          </tr>`;
          const zHtml = reg.zones
            .map((z) => {
              const zShare = reg.plannedQuota > 0 ? ((z.plannedQuota / reg.plannedQuota) * 100).toFixed(1) : '0.0';
              const zAct = byZoneActual.get(`${reg.regionAm}::${z.zoneAm}`) ?? 0;
              const zTc = getZoneTrainingBreakdown(z);
              return `<tr>
                <td>${escapeHtml(lang === 'am' ? reg.regionAm : reg.regionEn)}</td>
                <td>↳ ${escapeHtml(lang === 'am' ? z.zoneAm : z.zoneEn)}</td>
                <td class="num">${z.plannedQuota.toLocaleString()}</td>
                <td class="num">${z.femaleTarget.toLocaleString()}</td>
                <td class="num">${zShare}%</td>
                <td>${escapeHtml(
                  getEthiopicMonthLabel(z.startMonth ?? reg.startMonth ?? 2, lang, true)
                )}–${escapeHtml(
                getEthiopicMonthLabel(z.endMonth ?? reg.endMonth ?? 8, lang, true)
              )}</td>
                <td class="num">${zTc['trn-hurso'] ?? 0}</td>
                <td class="num">${zTc['trn-tolay'] ?? 0}</td>
                <td class="num">${zTc['trn-bir-sheleko'] ?? 0}</td>
                <td class="num">${zTc['trn-blate'] ?? 0}</td>
                <td class="num">${zAct}</td>
              </tr>`;
            })
            .join('');
          return rHtml + zHtml;
        })
        .join('')}
    </tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ENDF-Full-Recruit-Dashboard-EC${plan.fiscalYearEc}-${formatEthiopicFileDate()}.doc`;
  link.click();
  URL.revokeObjectURL(url);
}

export function RecruitDashboardPrintModal({
  plan,
  candidates,
  lang,
  open,
  onClose,
  onExported,
}: {
  plan: RecruitQuotaPlan;
  candidates: CandidateRecord[];
  lang: Language;
  open: boolean;
  onClose: () => void;
  onExported?: (msg: string) => void;
}) {
  const [includeZonesInGantt, setIncludeZonesInGantt] = useState(true);
  const [includeZonesTable, setIncludeZonesTable] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const printableDashboardRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPdf = async () => {
    if (!printableDashboardRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportHtmlElementToPdf({
        element: printableDashboardRef.current,
        filePrefix: `ENDF-Full-Recruit-Dashboard-EC${plan.fiscalYearEc}`,
        orientation: 'landscape',
      });
      onExported?.(
        t(
          lang,
          'ሙሉ ዳሽቦርድ፣ ጋንት እና የ14ቱ ክልሎች PDF በስኬት ወርዷል',
          'Full Dashboard, Gantt & 14 Regions PDF downloaded'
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

  useEffect(() => {
    if (open) {
      document.body.classList.add('printing-sheet');
    } else {
      document.body.classList.remove('printing-sheet');
    }
    return () => {
      document.body.classList.remove('printing-sheet');
    };
  }, [open]);

  const phases: RecruitGanttPhase[] = useMemo(
    () => (plan.phases && plan.phases.length > 0 ? plan.phases : buildDefaultRecruitPhases(plan.status)),
    [plan.phases, plan.status]
  );

  const dashboardStats = useMemo(() => {
    let sumRegionQuota = 0;
    let sumZoneQuota = 0;
    let totalFemaleTarget = 0;
    let totalZones = 0;
    let maxRegionQuota = 1;

    const byRegionActual = new Map<string, number>();
    const byZoneActual = new Map<string, number>();
    for (const c of candidates) {
      const rKey = (c.regionAm || '').trim();
      if (rKey) byRegionActual.set(rKey, (byRegionActual.get(rKey) ?? 0) + 1);
      const zKey = `${rKey}::${(c.zoneAm || '').trim()}`;
      if (c.zoneAm) byZoneActual.set(zKey, (byZoneActual.get(zKey) ?? 0) + 1);
    }

    const tcCounts = new Map<string, number>();
    const tcRegionMaps = new Map<string, Map<string, number>>();
    const regionTcTotals = new Map<string, Record<string, number>>();
    for (const tcId of ALL_TRAINING_CENTER_IDS) {
      tcCounts.set(tcId, 0);
      tcRegionMaps.set(tcId, new Map());
    }

    for (const reg of plan.regions) {
      sumRegionQuota += reg.plannedQuota;
      totalFemaleTarget += reg.femaleTarget;
      totalZones += reg.zones.length;
      if (reg.plannedQuota > maxRegionQuota) maxRegionQuota = reg.plannedQuota;

      const regTcSum: Record<string, number> = {};
      for (const tcId of ALL_TRAINING_CENTER_IDS) regTcSum[tcId] = 0;

      for (const z of reg.zones) {
        sumZoneQuota += z.plannedQuota;
        const zBd = getZoneTrainingBreakdown(z);
        for (const tcId of ALL_TRAINING_CENTER_IDS) {
          const val = zBd[tcId] ?? 0;
          regTcSum[tcId] = (regTcSum[tcId] ?? 0) + val;
          tcCounts.set(tcId, (tcCounts.get(tcId) ?? 0) + val);
          const rm = tcRegionMaps.get(tcId);
          if (rm) rm.set(reg.regionId, (rm.get(reg.regionId) ?? 0) + val);
        }
      }
      regionTcTotals.set(reg.regionId, regTcSum);
    }

    const tcColors = ['#1B4332', '#1E3A5F', '#B45309', '#0F766E'];
    const tcBreakdown = RECRUIT_TRAINING_CENTERS.map((tc, idx) => {
      const count = tcCounts.get(tc.id) ?? 0;
      const regMap = tcRegionMaps.get(tc.id) ?? new Map<string, number>();
      let regionsRepresented = 0;
      const segments: Array<{
        regionId: string;
        shortCode: string;
        label: string;
        count: number;
        color: string;
      }> = [];
      plan.regions.forEach((reg, rIdx) => {
        const val = regMap.get(reg.regionId) ?? 0;
        if (val > 0) {
          regionsRepresented += 1;
          segments.push({
            regionId: reg.regionId,
            shortCode: reg.shortCode,
            label: lang === 'am' ? reg.regionAm : reg.regionEn,
            count: val,
            color: REGION_CHART_PALETTE[rIdx % REGION_CHART_PALETTE.length],
          });
        }
      });
      return {
        id: tc.id,
        label: lang === 'am' ? tc.am : tc.en,
        count,
        color: tcColors[idx % tcColors.length],
        regionsRepresented,
        segments,
      };
    });

    // Monthly intake velocity across all 13 Ethiopian months
    const monthCounts = Array.from({ length: 13 }, () => 0);
    for (const reg of plan.regions) {
      for (const z of reg.zones) {
        const s = Math.max(1, Math.min(13, z.startMonth ?? reg.startMonth ?? 2));
        const e = Math.max(s, Math.min(13, z.endMonth ?? reg.endMonth ?? 8));
        const span = e - s + 1;
        const base = Math.floor(z.plannedQuota / span);
        let rem = z.plannedQuota - base * span;
        for (let m = s; m <= e; m += 1) {
          monthCounts[m - 1] += base + (rem > 0 ? 1 : 0);
          if (rem > 0) rem -= 1;
        }
      }
    }
    const maxMonthCount = Math.max(1, ...monthCounts);
    const totalScheduled = Math.max(
      1,
      monthCounts.reduce((acc, v) => acc + v, 0)
    );
    let running = 0;
    const monthlyVelocity = ETHIOPIAN_MONTHS.map((m, idx) => {
      const value = monthCounts[idx] ?? 0;
      running += value;
      return {
        ...m,
        value,
        cumulative: running,
        cumulativePct: (running / totalScheduled) * 100,
        heightPct: (value / maxMonthCount) * 100,
      };
    });

    const quarterTotals = { Q1: 0, Q2: 0, Q3: 0, Q4: 0 };
    for (const m of monthlyVelocity) quarterTotals[m.quarter] += m.value;

    const avgProgress =
      phases.length > 0
        ? Math.round(phases.reduce((s, p) => s + p.progressPercent, 0) / phases.length)
        : 0;

    return {
      sumRegionQuota,
      sumZoneQuota,
      totalFemaleTarget,
      femalePct: sumRegionQuota > 0 ? (totalFemaleTarget / sumRegionQuota) * 100 : 0,
      totalZones,
      maxRegionQuota,
      tcBreakdown,
      regionTcTotals,
      byRegionActual,
      byZoneActual,
      monthlyVelocity,
      quarterTotals,
      avgProgress,
    };
  }, [candidates, lang, phases, plan.regions]);

  const donutArcs = useMemo(() => {
    const denom = Math.max(1, dashboardStats.sumRegionQuota);
    let angle = 0;
    return plan.regions.map((reg, idx) => {
      const sliceAngle = (reg.plannedQuota / denom) * 360;
      const startAngle = angle;
      const endAngle = angle + sliceAngle;
      angle = endAngle;
      return {
        regionId: reg.regionId,
        shortCode: reg.shortCode,
        label: lang === 'am' ? reg.regionAm : reg.regionEn,
        value: reg.plannedQuota,
        pct: (reg.plannedQuota / denom) * 100,
        color: REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length],
        path: describeDonutSlice(110, 110, 96, 52, startAngle, endAngle),
      };
    });
  }, [dashboardStats.sumRegionQuota, lang, plan.regions]);

  if (!open) return null;

  const todayDual = formatDualDate(new Date().toISOString().slice(0, 10), lang);

  return createPortal(
    <div
      id="official-print-sheet"
      className="fixed inset-0 z-50 bg-slate-900/65 overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
    >
      <div className="bg-white w-full max-w-[1260px] border border-slate-300 shadow-2xl p-5 sm:p-8 space-y-6">
        {/* Top Action Bar (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 no-print">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {t(
                lang,
                'ሙሉ ዳሽቦርድ እና ጋንት ቻርት ፕሪንተብል ሪፖርት (PDF / Print)',
                'Printable Complete Dashboard, Gantt Chart & Regional Report'
              )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {t(
                lang,
                'KPI፣ ፓይ እና ባር ቻርቶች፣ የ4ቱ ማሰልጠኛዎች ስብጥር፣ 13-ወር ጋንት ቻርት (ደረጃዎች + 14 ክልሎች + ዞኖች) እና ዝርዝር ሰንጠረዥ ያካትታል።',
                'Includes Executive KPIs, Pie & Bar Graphs, 4 Training Centers Diversity Blend, 13-Month Gantt Chart (Phases + 14 Regions + Zones) and Complete Table.'
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIncludeZonesInGantt((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              {includeZonesInGantt ? (
                <CheckSquare className="h-3.5 w-3.5 text-[#1B4332]" />
              ) : (
                <Square className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>{t(lang, 'ሁሉንም ዞኖች በጋንት አሳይ', 'Zones in Gantt')}</span>
            </button>

            <button
              type="button"
              onClick={() => setIncludeZonesTable((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 whitespace-nowrap"
            >
              {includeZonesTable ? (
                <CheckSquare className="h-3.5 w-3.5 text-[#1B4332]" />
              ) : (
                <Square className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>{t(lang, 'የዞን ዝርዝር ሰንጠረዥ', 'Zones in Table')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportFullRecruitDashboardWord({
                  plan,
                  candidates,
                  lang,
                  includeZonesInGantt,
                });
                onExported?.(
                  t(
                    lang,
                    'ሙሉ የዳሽቦርድ እና የጋንት Word (.doc) ሪፖርት ወርዷል',
                    'Full Dashboard & Gantt Word (.doc) report downloaded'
                  )
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5 text-blue-800" />
              <span>{t(lang, 'ሙሉ ዳሽቦርድ በWord (.doc)', 'Full Word (.doc)')}</span>
            </button>

            <button
              type="button"
              onClick={handleBrowserPrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap"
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
              onClick={onClose}
              className="p-1.5 border border-slate-300 text-slate-600 hover:text-slate-900"
              aria-label="Close printable dashboard report"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Content Wrapper */}
        <div ref={printableDashboardRef} className="space-y-6 bg-white">
        {/* SECTION 1: OFFICIAL HEADER & EXECUTIVE KPI DASHBOARD */}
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
                    'የኢትዮጵያ መከላከያ ሰራዊት · የሰው ሃብት ዋና መምሪያ · የምልመላና ቅጥር መምሪያ',
                    'ETHIOPIAN NATIONAL DEFENSE FORCE · HR GENERAL DIRECTORATE · RECRUITMENT COMMAND'
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
                  {t(
                    lang,
                    `የ${plan.fiscalYearEc} ዓ.ም (ዙር ${plan.intakeRound}) ዓመታዊ የሰራዊት ቅጥርና ምልመላ ፕላን — ሙሉ ዳሽቦርድ እና የጋንት ሪፖርት`,
                    `EC ${plan.fiscalYearEc} (Round ${plan.intakeRound}) Annual Army Recruitment Plan — Complete Dashboard & Gantt Report`
                  )}
                </h2>
                <div className="text-xs text-slate-600 mt-0.5">
                  {lang === 'am' ? plan.titleAm : plan.titleEn} ·{' '}
                  {plan.trainingAssignmentMode === 'regional'
                    ? t(lang, 'በክልል ማሰልጠኛ ምደባ', 'Regional Center Mode')
                    : t(lang, 'ብሔራዊ ስብጥር ምደባ (14/14 ክልሎች በ4ቱም ማሰልጠኛዎች)', 'Mixed National Diversity (14/14 Regions in All 4 Centers)')}
                </div>
              </div>
            </div>
            <div className="text-right text-xs font-mono tabular-nums text-slate-700 shrink-0">
              <div>{todayDual}</div>
              <div className="mt-1 font-semibold text-[#1B4332]">
                {t(lang, 'ሁኔታ', 'Status')}: {plan.status}
              </div>
              <div className="mt-0.5 text-slate-500">
                {plan.regions.length} {t(lang, 'ክልሎች', 'Regions')} · {dashboardStats.totalZones}{' '}
                {t(lang, 'ዞኖች', 'Zones')} · {phases.length} {t(lang, 'ደረጃዎች', 'Phases')}
              </div>
            </div>
          </div>

          {/* 5-Column Executive KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-300 bg-slate-50/40 divide-y sm:divide-y-0 sm:divide-x divide-slate-300">
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'ጠቅላላ የምልምል ዕቅድ', 'National Target')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1B4332]">
                {dashboardStats.sumRegionQuota.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                {t(lang, 'ዙር', 'Round')} {plan.intakeRound} · {plan.fiscalYearEc}{' '}
                {t(lang, 'ዓ.ም', 'EC')}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'የክልል / የዞን ስርጭት', 'Region / Zone Rollup')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {plan.regions.length} / {dashboardStats.totalZones}
              </div>
              <div className="text-[10px] text-emerald-700 font-medium">
                {dashboardStats.sumZoneQuota.toLocaleString()} {t(lang, 'ዞናዊ ድምር', 'zonal sum')}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'የሴቶች ኢላማ (%)', 'Female Quota (%)')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {dashboardStats.totalFemaleTarget.toLocaleString()}
              </div>
              <div className="text-[10px] font-mono text-slate-600 tabular-nums">
                {dashboardStats.femalePct.toFixed(1)}% {t(lang, 'ከጠቅላላው', 'of total')}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'የጋንት ጊዜ ሰሌዳ አፈጻጸም', 'Gantt Avg Progress')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1B4332]">
                {dashboardStats.avgProgress}%
              </div>
              <div className="text-[10px] text-slate-600">
                {phases.length} {t(lang, 'ዋና ደረጃዎች', 'core phases')}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                {t(lang, 'የተመዘገቡ / ቀሪ', 'Registered / Balance')}
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {candidates.length.toLocaleString()}
              </div>
              <div className="text-[10px] font-mono text-slate-600 tabular-nums">
                {t(lang, 'ቀሪ', 'Bal')}:{' '}
                {(dashboardStats.sumRegionQuota - candidates.length).toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2: 14 REGIONS PIE/DONUT + 14 REGIONS BAR CHART + MIXED TRAINING CENTERS */}
        <div data-pdf-block className="grid grid-cols-1 lg:grid-cols-12 gap-4 print-break-inside-avoid">
          {/* Left 5 cols: SVG Donut Chart + 14 Regions Legend */}
          <div className="lg:col-span-5 border border-slate-300 bg-white p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 border-b border-slate-200 pb-2">
              <PieChartIcon className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  '1. የ14ቱ ክልሎች የኮታ ድርሻ (ፓይ / ዶናት ቻርት)',
                  '1. 14 Regions Quota Share (Pie / Donut Chart)'
                )}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <svg viewBox="0 0 220 220" className="w-40 h-40 shrink-0">
                {donutArcs.map((arc) => (
                  <path key={arc.regionId} d={arc.path} fill={arc.color} stroke="#ffffff" strokeWidth="1.2" />
                ))}
                <text
                  x="110"
                  y="104"
                  textAnchor="middle"
                  className="fill-slate-500 text-[9px] font-medium"
                >
                  {t(lang, `${plan.fiscalYearEc} ዓ.ም`, `EC ${plan.fiscalYearEc}`)}
                </text>
                <text
                  x="110"
                  y="122"
                  textAnchor="middle"
                  className="fill-slate-900 text-[15px] font-bold font-mono"
                >
                  {dashboardStats.sumRegionQuota.toLocaleString()}
                </text>
              </svg>

              <div className="grid grid-cols-1 gap-1 w-full text-[10px]">
                {donutArcs.map((arc) => (
                  <div key={arc.regionId} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 inline-block"
                        style={{ backgroundColor: arc.color }}
                      />
                      <span className="truncate text-slate-800">{arc.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 shrink-0">
                      {arc.value.toLocaleString()} ({arc.pct.toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 7 cols: 14 Regions Bar Graph */}
          <div className="lg:col-span-7 border border-slate-300 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <BarChart3 className="h-4 w-4 text-[#1B4332]" />
                <span>
                  {t(
                    lang,
                    '2. የ14ቱ ክልሎች የምልምል ዕቅድ ባር ግራፍ',
                    '2. 14 Regions Recruitment Target Bar Graph'
                  )}
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                Q1: {dashboardStats.quarterTotals.Q1.toLocaleString()} · Q2:{' '}
                {dashboardStats.quarterTotals.Q2.toLocaleString()} · Q3:{' '}
                {dashboardStats.quarterTotals.Q3.toLocaleString()} · Q4:{' '}
                {dashboardStats.quarterTotals.Q4.toLocaleString()}
              </span>
            </div>

            <div className="space-y-1.5">
              {plan.regions.map((reg, idx) => {
                const color = REGION_CHART_PALETTE[idx % REGION_CHART_PALETTE.length];
                const barW =
                  dashboardStats.maxRegionQuota > 0
                    ? Math.max(2, (reg.plannedQuota / dashboardStats.maxRegionQuota) * 100)
                    : 0;
                const share =
                  dashboardStats.sumRegionQuota > 0
                    ? ((reg.plannedQuota / dashboardStats.sumRegionQuota) * 100).toFixed(1)
                    : '0.0';
                return (
                  <div key={reg.regionId} className="grid grid-cols-12 items-center gap-2 text-[10px]">
                    <div className="col-span-4 truncate font-medium text-slate-800">
                      <span className="font-mono text-slate-400 mr-1">{reg.shortCode}</span>
                      {lang === 'am' ? reg.regionAm : reg.regionEn}
                    </div>
                    <div className="col-span-5 h-3 bg-slate-100 overflow-hidden">
                      <div className="h-full" style={{ width: `${barW}%`, backgroundColor: color }} />
                    </div>
                    <div className="col-span-3 text-right font-mono tabular-nums text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {reg.plannedQuota.toLocaleString()}
                      </span>{' '}
                      <span className="text-slate-500">({share}%)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SECTION 3: 4 MIXED TRAINING CENTERS DIVERSITY BLEND */}
        <div data-pdf-block className="border border-slate-300 bg-white p-4 space-y-3 print-break-inside-avoid">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Shuffle className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  '3. የ4ቱ ብሔራዊ ማሰልጠኛ ማዕከላት የክልሎች ስብጥር (Mixed Regional Diversity Blend)',
                  '3. 4 Training Centers Regional Diversity Blend (All 14 Regions)'
                )}
              </span>
            </div>
            <StatusText
              tone={
                dashboardStats.tcBreakdown.every((tc) => tc.regionsRepresented >= 14)
                  ? 'success'
                  : 'warning'
              }
              label={
                dashboardStats.tcBreakdown.every((tc) => tc.regionsRepresented >= 14)
                  ? t(lang, '14/14 ክልሎች በ4ቱም ማሰልጠኛዎች ተቀላቅለዋል', 'Full 14/14 Regional Blend')
                  : t(lang, 'በክልል የተከፈለ ምደባ', 'Regional Clustering')
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dashboardStats.tcBreakdown.map((tc) => {
              const pct =
                dashboardStats.sumZoneQuota > 0
                  ? ((tc.count / dashboardStats.sumZoneQuota) * 100).toFixed(1)
                  : '0.0';
              return (
                <div key={tc.id} className="border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 truncate">{tc.label}</span>
                    <span className="font-mono tabular-nums text-slate-800 shrink-0">
                      {tc.count.toLocaleString()} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-200 flex overflow-hidden">
                    {tc.segments.map((seg) => {
                      const w = tc.count > 0 ? (seg.count / tc.count) * 100 : 0;
                      return (
                        <div
                          key={seg.regionId}
                          style={{ width: `${w}%`, backgroundColor: seg.color }}
                        />
                      );
                    })}
                  </div>
                  <div className="text-[10px] text-slate-600 font-mono">
                    {t(lang, 'የተካተቱ ክልሎች', 'Regions')}:{' '}
                    <strong className="text-slate-900">
                      {tc.regionsRepresented}/{plan.regions.length}
                    </strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SECTION 4: COMPLETE 13-MONTH ETHIOPIAN CALENDAR GANTT CHART */}
        <div
          data-pdf-block
          data-pdf-break-before
          className="border border-slate-300 bg-white space-y-0 print-break-before"
        >
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <CalendarRange className="h-4 w-4 text-[#1B4332]" />
              <span>
                {t(
                  lang,
                  `4. የ${plan.fiscalYearEc} ዓ.ም ሙሉ የ13-ወር ጋንት ቻርት — የስራ ደረጃዎች፣ የ14ቱ ክልሎች እና የዞኖች የጊዜ ሰሌዳ`,
                  `4. EC ${plan.fiscalYearEc} Complete 13-Month Gantt Chart — Phases, All 14 Regions & Cascaded Zones`
                )}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-4 bg-[#1B4332]/25 border border-[#1B4332] inline-block" />
                {t(lang, 'የታቀደ ክልል', 'Planned Span')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-4 bg-[#1B4332] inline-block" />
                {t(lang, 'አፈጻጸም (%)', 'Completed %')}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[10px] min-w-[960px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700 font-semibold">
                  <th rowSpan={2} className="py-1.5 px-2.5 text-left border-r border-slate-300 w-[230px]">
                    {t(lang, 'የስራ ደረጃ / ክልል / ዞን', 'Phase / Region / Zone')}
                  </th>
                  <th rowSpan={2} className="py-1.5 px-2 text-right border-r border-slate-300 w-[90px]">
                    {t(lang, 'ኮታ / ባለቤት', 'Quota / Owner')}
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1.5 text-center border-r border-slate-300 w-[76px]">
                    {t(lang, 'ወራት', 'Span')}
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1.5 text-right border-r border-slate-300 w-[44px]">
                    %
                  </th>
                  <th colSpan={3} className="py-1 text-center border-r border-slate-300">
                    {t(lang, 'Q1 (1–3)', 'Q1 (Mes–Hid)')}
                  </th>
                  <th colSpan={3} className="py-1 text-center border-r border-slate-300">
                    {t(lang, 'Q2 (4–6)', 'Q2 (Tah–Yek)')}
                  </th>
                  <th colSpan={3} className="py-1 text-center border-r border-slate-300">
                    {t(lang, 'Q3 (7–9)', 'Q3 (Meg–Gin)')}
                  </th>
                  <th colSpan={4} className="py-1 text-center">
                    {t(lang, 'Q4 (10–13)', 'Q4 (Sen–Pag)')}
                  </th>
                </tr>
                <tr className="border-b border-slate-300 bg-slate-50 text-[9px] text-slate-600">
                  {ETHIOPIAN_MONTHS.map((m) => (
                    <th key={m.index} className="py-1 px-0.5 text-center border-r border-slate-200 last:border-r-0">
                      {lang === 'am' ? m.shortAm : m.shortEn}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {/* Part A: Operational Phases */}
                <tr className="bg-emerald-50/70">
                  <td colSpan={17} className="py-1.5 px-2.5 font-bold text-[#1B4332]">
                    {t(
                      lang,
                      `ሀ. ዓመታዊ የስራ ደረጃዎች (${phases.length} ደረጃዎች)`,
                      `A. Annual Operational Recruitment Phases (${phases.length} Phases)`
                    )}
                  </td>
                </tr>
                {phases.map((ph) => (
                  <tr key={ph.id} className="print-break-inside-avoid">
                    <td className="py-1.5 px-2.5 border-r border-slate-200">
                      <span className="font-mono font-bold text-[#1B4332] mr-1">{ph.code}</span>
                      <span className="font-medium text-slate-900">
                        {lang === 'am' ? ph.titleAm : ph.titleEn}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-200 text-right text-slate-600 truncate max-w-[100px]">
                      {lang === 'am' ? ph.ownerAm : ph.ownerEn}
                    </td>
                    <td className="py-1.5 px-1.5 border-r border-slate-200 text-center font-mono text-slate-600">
                      {getEthiopicMonthLabel(ph.startMonth, lang, true)}–
                      {getEthiopicMonthLabel(ph.endMonth, lang, true)}
                    </td>
                    <td className="py-1.5 px-1.5 border-r border-slate-200 text-right font-mono font-bold text-slate-900">
                      {ph.progressPercent}%
                    </td>
                    <td colSpan={13} className="p-0 align-middle">
                      <PrintGanttBarSvg
                        startMonth={ph.startMonth}
                        endMonth={ph.endMonth}
                        progressPercent={ph.progressPercent}
                        color="#1B4332"
                        isPhase
                      />
                    </td>
                  </tr>
                ))}

                {/* Part B: All 14 Regions & Cascaded Zones */}
                <tr className="bg-slate-100">
                  <td colSpan={17} className="py-1.5 px-2.5 font-bold text-slate-900">
                    {t(
                      lang,
                      `ለ. የ14ቱ ክልሎች${includeZonesInGantt ? ` እና የ${dashboardStats.totalZones} ዞኖች` : ''} የምልመላ ጊዜ ሰሌዳ`,
                      `B. All 14 Regions${includeZonesInGantt ? ` & ${dashboardStats.totalZones} Zones` : ''} Gantt Schedule`
                    )}
                  </td>
                </tr>
                {plan.regions.map((reg, rIdx) => {
                  const color = REGION_CHART_PALETTE[rIdx % REGION_CHART_PALETTE.length];
                  const rs = reg.startMonth ?? 2;
                  const re = reg.endMonth ?? 8;
                  const rp = reg.progressPercent ?? 0;
                  return (
                    <React.Fragment key={reg.regionId}>
                      <tr className="bg-slate-50/90 font-semibold print-break-inside-avoid">
                        <td className="py-1.5 px-2.5 border-r border-slate-200">
                          <span
                            className="inline-block h-2 w-2 mr-1.5"
                            style={{ backgroundColor: color }}
                          />
                          <span className="font-mono text-slate-500 mr-1">{reg.shortCode}</span>
                          <span className="text-slate-900">
                            {lang === 'am' ? reg.regionAm : reg.regionEn}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                          {reg.plannedQuota.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200 text-center font-mono text-slate-600">
                          {getEthiopicMonthLabel(rs, lang, true)}–
                          {getEthiopicMonthLabel(re, lang, true)}
                        </td>
                        <td className="py-1.5 px-1.5 border-r border-slate-200 text-right font-mono text-slate-900">
                          {rp}%
                        </td>
                        <td colSpan={13} className="p-0 align-middle">
                          <PrintGanttBarSvg
                            startMonth={rs}
                            endMonth={re}
                            progressPercent={rp}
                            color={color}
                          />
                        </td>
                      </tr>

                      {includeZonesInGantt &&
                        reg.zones.map((z) => {
                          const zs = z.startMonth ?? rs;
                          const ze = z.endMonth ?? re;
                          const zp = z.progressPercent ?? rp;
                          return (
                            <tr key={z.zoneId} className="bg-white print-break-inside-avoid">
                              <td className="py-1 px-2.5 pl-6 border-r border-slate-200 text-slate-700">
                                <span className="text-slate-400 mr-1">↳</span>
                                {lang === 'am' ? z.zoneAm : z.zoneEn}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-700">
                                {z.plannedQuota.toLocaleString()}
                              </td>
                              <td className="py-1 px-1.5 border-r border-slate-200 text-center font-mono text-slate-500">
                                {getEthiopicMonthLabel(zs, lang, true)}–
                                {getEthiopicMonthLabel(ze, lang, true)}
                              </td>
                              <td className="py-1 px-1.5 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zp}%
                              </td>
                              <td colSpan={13} className="p-0 align-middle">
                                <PrintGanttBarSvg
                                  startMonth={zs}
                                  endMonth={ze}
                                  progressPercent={zp}
                                  color={color}
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 5: 13-MONTH INTAKE VELOCITY & CUMULATIVE PACE */}
        <div data-pdf-block className="border border-slate-300 bg-white p-4 space-y-3 print-break-inside-avoid">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <span className="text-xs font-semibold text-slate-900">
              {t(
                lang,
                `5. በ13ቱ የኢትዮጵያ ወራት ወርሃዊ የቅጥር ስርጭት እና አጠቃላይ ድምር (${plan.fiscalYearEc} ዓ.ም)`,
                `5. 13-Month Recruitment Intake Volume & Cumulative Completion (${plan.fiscalYearEc} EC)`
              )}
            </span>
            <span className="text-[11px] font-mono text-slate-600">
              Q1: {dashboardStats.quarterTotals.Q1.toLocaleString()} · Q2:{' '}
              {dashboardStats.quarterTotals.Q2.toLocaleString()} · Q3:{' '}
              {dashboardStats.quarterTotals.Q3.toLocaleString()} · Q4:{' '}
              {dashboardStats.quarterTotals.Q4.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5 items-end pt-2">
            {dashboardStats.monthlyVelocity.map((m) => (
              <div key={m.index} className="flex flex-col items-center gap-1 text-center">
                <span className="font-mono text-[9px] font-semibold text-slate-900 tabular-nums">
                  {m.value.toLocaleString()}
                </span>
                <div className="w-full h-20 bg-slate-100 flex items-end p-0.5">
                  <div
                    className="w-full bg-[#1B4332]"
                    style={{ height: `${m.value > 0 ? Math.max(5, m.heightPct) : 0}%` }}
                  />
                </div>
                <div className="text-[9px] font-medium text-slate-800 truncate w-full">
                  {lang === 'am' ? m.shortAm : m.shortEn}
                </div>
                <div className="font-mono text-[8px] text-slate-500">
                  {m.cumulativePct.toFixed(0)}%
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 6: COMPLETE DETAILED REGION -> ZONE & MIXED TRAINING CENTERS TABLE */}
        <div
          data-pdf-block
          data-pdf-break-before
          className="border border-slate-300 bg-white print-break-before"
        >
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              {t(
                lang,
                `6. ዝርዝር የ14ቱ ክልሎች${includeZonesTable ? ` እና የ${dashboardStats.totalZones} ዞኖች` : ''} የኮታ እና የማሰልጠኛ ማዕከል ድልድል ሰንጠረዥ`,
                `6. Detailed 14 Regions${includeZonesTable ? ` & ${dashboardStats.totalZones} Zones` : ''} Quota & Training Allocation Table`
              )}
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {t(lang, 'ጠቅላላ', 'Total')}: {dashboardStats.sumRegionQuota.toLocaleString()}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 font-semibold">
                  <th className="py-2 px-2 border-r border-slate-200">{t(lang, 'ደረጃ', 'Lvl')}</th>
                  <th className="py-2 px-2 border-r border-slate-200">{t(lang, 'ክልል', 'Region')}</th>
                  <th className="py-2 px-2 border-r border-slate-200">{t(lang, 'ዞን / ወሰን', 'Zone / Rollup')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ኮታ', 'Quota')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ሴት', 'Female')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ድርሻ %', 'Share')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-center">{t(lang, 'ወራት (ሩብ)', 'Months (Qtr)')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'አፈጻጸም', 'Prog')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ሁርሶ', 'Hurso')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ጦላይ', 'Tolay')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ብ/ሸለቆ', 'Bir Sh.')}</th>
                  <th className="py-2 px-2 border-r border-slate-200 text-right">{t(lang, 'ብላቴ', 'Blate')}</th>
                  <th className="py-2 px-2 text-right">{t(lang, 'ተመዘገቡ', 'Reg.')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {plan.regions.map((reg) => {
                  const regShare =
                    dashboardStats.sumRegionQuota > 0
                      ? ((reg.plannedQuota / dashboardStats.sumRegionQuota) * 100).toFixed(1)
                      : '0.0';
                  const regTc = dashboardStats.regionTcTotals.get(reg.regionId) ?? {};
                  const regAct = dashboardStats.byRegionActual.get(reg.regionAm) ?? 0;
                  const rs = reg.startMonth ?? 2;
                  const re = reg.endMonth ?? 8;
                  const rp = reg.progressPercent ?? 0;

                  return (
                    <React.Fragment key={reg.regionId}>
                      <tr className="bg-slate-50 font-semibold print-break-inside-avoid">
                        <td className="py-1.5 px-2 border-r border-slate-200 font-mono text-slate-600">
                          {reg.shortCode}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-slate-900">
                          {lang === 'am' ? reg.regionAm : reg.regionEn}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-slate-700">
                          {lang === 'am' ? `ሁሉም (${reg.zones.length} ዞኖች)` : `All (${reg.zones.length} zones)`}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-900">
                          {reg.plannedQuota.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                          {reg.femaleTarget.toLocaleString()}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                          {regShare}%
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-center font-mono">
                          {getEthiopicMonthLabel(rs, lang, true)}–{getEthiopicMonthLabel(re, lang, true)} (
                          {getQuarterForMonth(rs)}–{getQuarterForMonth(re)})
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono">
                          {rp}%
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono">
                          {regTc['trn-hurso'] ?? 0}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono">
                          {regTc['trn-tolay'] ?? 0}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono">
                          {regTc['trn-bir-sheleko'] ?? 0}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200 text-right font-mono">
                          {regTc['trn-blate'] ?? 0}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono">{regAct}</td>
                      </tr>

                      {includeZonesTable &&
                        reg.zones.map((z) => {
                          const zShare =
                            reg.plannedQuota > 0
                              ? ((z.plannedQuota / reg.plannedQuota) * 100).toFixed(1)
                              : '0.0';
                          const zTc = getZoneTrainingBreakdown(z);
                          const zAct =
                            dashboardStats.byZoneActual.get(`${reg.regionAm}::${z.zoneAm}`) ?? 0;
                          const zs = z.startMonth ?? rs;
                          const ze = z.endMonth ?? re;
                          const zp = z.progressPercent ?? rp;
                          return (
                            <tr key={z.zoneId} className="bg-white print-break-inside-avoid">
                              <td className="py-1 px-2 border-r border-slate-200 text-slate-400 font-mono">
                                ↳
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-slate-600">
                                {lang === 'am' ? reg.regionAm : reg.regionEn}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-slate-800">
                                {lang === 'am' ? z.zoneAm : z.zoneEn}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                                {z.plannedQuota.toLocaleString()}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums">
                                {z.femaleTarget.toLocaleString()}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-600">
                                {zShare}%
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-center font-mono text-slate-600">
                                {getEthiopicMonthLabel(zs, lang, true)}–
                                {getEthiopicMonthLabel(ze, lang, true)}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zp}%
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zTc['trn-hurso'] ?? 0}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zTc['trn-tolay'] ?? 0}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zTc['trn-bir-sheleko'] ?? 0}
                              </td>
                              <td className="py-1 px-2 border-r border-slate-200 text-right font-mono text-slate-600">
                                {zTc['trn-blate'] ?? 0}
                              </td>
                              <td className="py-1 px-2 text-right font-mono text-slate-600">{zAct}</td>
                            </tr>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* OFFICIAL APPROVAL SIGN-OFF FOOTER */}
        <div
          data-pdf-block
          className="pt-5 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-slate-700 print-break-inside-avoid"
        >
          <div>
            <div className="font-semibold text-slate-900">
              {t(lang, 'ያዘጋጀው (Prepared By)', 'Prepared By')}
            </div>
            <div className="mt-4 border-b border-slate-400 pb-1">
              {t(lang, 'የምልመላና ቅጥር ዕቅድ ክፍል', 'Recruitment & Enlistment Planning Desk')}
            </div>
            <div className="mt-1 text-[10px] text-slate-500">{todayDual}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-900">
              {t(lang, 'ያረጋገጠው (Reviewed By)', 'Reviewed By')}
            </div>
            <div className="mt-4 border-b border-slate-400 pb-1">
              {t(lang, 'የሰው ኃብት ዕቅድ መምሪያ ኃላፊ', 'Director, Manpower Planning')}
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
