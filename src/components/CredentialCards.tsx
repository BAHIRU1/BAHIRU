import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CredentialCardStatus,
  DefenseLicenseTierCode,
  DrivingLicenseClassCode,
  Language,
  MilitaryDrivingLicense,
  MilitaryIdCard,
  MilitaryIdCardCategory,
} from '../types/erp';
import { ENDF_CREST_TRANSPARENT } from '../data/seedData';
import { encodeCode128B } from '../utils/barcodeGenerator';
import { formatDualDate, isoToEthiopic } from '../utils/ethiopianCalendar';
import { t } from '../i18n/translations';

export interface DefenseLicenseTierSpec {
  code: DefenseLicenseTierCode;
  clauseRef: string;
  gradeAm: string;
  gradeEn: string;
  colorNameAm: string;
  colorNameEn: string;
  bgHex: string;
  textInkClass: string;
  subInkClass: string;
  lineClass: string;
  defaultClasses: DrivingLicenseClassCode[];
  isLightBase: boolean;
}

export const DEFENSE_LICENSE_TIERS: Record<DefenseLicenseTierCode, DefenseLicenseTierSpec> = {
  AUTO_RED: {
    code: 'AUTO_RED',
    clauseRef: '5.8.6(ሀ)',
    gradeAm: 'አውቶ',
    gradeEn: 'AUTO',
    colorNameAm: 'ቀይ መደብ',
    colorNameEn: 'Red Base',
    bgHex: '#DC1E28',
    textInkClass: 'text-white',
    subInkClass: 'text-red-100',
    lineClass: 'border-white/70',
    defaultClasses: ['A1'],
    isLightBase: false,
  },
  D1_H1_YELLOW: {
    code: 'D1_H1_YELLOW',
    clauseRef: '5.8.6(ለ)',
    gradeAm: 'አውቶ፣ ደ-1፣ ህ-1',
    gradeEn: 'AUTO, D-1, H-1',
    colorNameAm: 'ቢጫ መደብ',
    colorNameEn: 'Yellow Base',
    bgHex: '#F7D019',
    textInkClass: 'text-slate-950',
    subInkClass: 'text-slate-800',
    lineClass: 'border-slate-900/60',
    defaultClasses: ['A1', 'D1'],
    isLightBase: true,
  },
  D2_H2_F1_BLUE: {
    code: 'D2_H2_F1_BLUE',
    clauseRef: '5.8.6(ሐ)',
    gradeAm: 'አውቶ፣ ደ-2፣ ህ-2፣ ፈ-1',
    gradeEn: 'AUTO, D-2, H-2, F-1',
    colorNameAm: 'ሰማያዊ መደብ',
    colorNameEn: 'Blue Base',
    bgHex: '#1D4ED8',
    textInkClass: 'text-white',
    subInkClass: 'text-blue-100',
    lineClass: 'border-white/70',
    defaultClasses: ['A1', 'D2'],
    isLightBase: false,
  },
  D3_H3_F2_GREEN: {
    code: 'D3_H3_F2_GREEN',
    clauseRef: '5.8.6(መ)',
    gradeAm: 'አውቶ፣ ደ-3፣ ህ-3፣ ፈ-2',
    gradeEn: 'AUTO, D-3, H-3, F-2',
    colorNameAm: 'አረንጓዴ መደብ',
    colorNameEn: 'Green Base',
    bgHex: '#15803D',
    textInkClass: 'text-white',
    subInkClass: 'text-emerald-100',
    lineClass: 'border-white/70',
    defaultClasses: ['A1', 'D3', 'S5'],
    isLightBase: false,
  },
  MACHINERY_BROWN: {
    code: 'MACHINERY_BROWN',
    clauseRef: '5.8.6(ሠ) / 5.8.7',
    gradeAm: 'ማሽነሪ',
    gradeEn: 'MACHINERY (FTA Spec)',
    colorNameAm: 'ቡናማ መደብ',
    colorNameEn: 'Brown Base',
    bgHex: '#78350F',
    textInkClass: 'text-white',
    subInkClass: 'text-amber-100',
    lineClass: 'border-white/70',
    defaultClasses: ['H4', 'S5'],
    isLightBase: false,
  },
  SPECIAL_CIVIL_WHITE: {
    code: 'SPECIAL_CIVIL_WHITE',
    clauseRef: '5.8.6(ረ)',
    gradeAm: 'ልዩ ሲቪል',
    gradeEn: 'SPECIAL CIVIL',
    colorNameAm: 'ነጭ መደብ',
    colorNameEn: 'White Base',
    bgHex: '#FFFFFF',
    textInkClass: 'text-slate-950',
    subInkClass: 'text-slate-600',
    lineClass: 'border-slate-800/60',
    defaultClasses: ['A1'],
    isLightBase: true,
  },
};

export const DEFENSE_TIER_LIST: DefenseLicenseTierSpec[] = [
  DEFENSE_LICENSE_TIERS.AUTO_RED,
  DEFENSE_LICENSE_TIERS.D1_H1_YELLOW,
  DEFENSE_LICENSE_TIERS.D2_H2_F1_BLUE,
  DEFENSE_LICENSE_TIERS.D3_H3_F2_GREEN,
  DEFENSE_LICENSE_TIERS.MACHINERY_BROWN,
  DEFENSE_LICENSE_TIERS.SPECIAL_CIVIL_WHITE,
];

export const DRIVING_CLASS_CATALOG: Array<{
  code: DrivingLicenseClassCode;
  labelAm: string;
  labelEn: string;
  vehiclesAm: string;
  vehiclesEn: string;
}> = [
  {
    code: 'M1',
    labelAm: 'ሞ-1 (M1)',
    labelEn: 'M1 · Military Moto',
    vehiclesAm: 'ወታደራዊ ሞተር ሳይክል እና ስካውት ባለ2/3 እግር',
    vehiclesEn: 'Tactical Motorcycle & Dispatch Bike',
  },
  {
    code: 'A1',
    labelAm: 'አውቶ (A1)',
    labelEn: 'A1 · Auto / Light 4×4',
    vehiclesAm: 'አውቶሞቢል፣ ላንድ ክሩዘር እና 4×4 የመስክ ተሽከርካሪ',
    vehiclesEn: 'Automobile, Land Cruiser & 4×4 Tactical Pickup',
  },
  {
    code: 'D1',
    labelAm: 'ደ-1 / ህ-1 (D1)',
    labelEn: 'D1 · Troop Minibus / Light',
    vehiclesAm: 'የሰራዊት ማጓጓዣ ሚኒባስ እና ህዝብ-1 (≤ 24 ሰው)',
    vehiclesEn: 'Troop Minibus & Public-1 Carrier (≤ 24 seats)',
  },
  {
    code: 'D2',
    labelAm: 'ደ-2 / ህ-2 / ፈ-1 (D2)',
    labelEn: 'D2 · Heavy Bus & Medium Cargo',
    vehiclesAm: 'ከባድ የሰራዊት አውቶቡስ (ህ-2) እና መካከለኛ ፈሳሽ/ደረቅ (ፈ-1)',
    vehiclesEn: 'Heavy Troop Bus (H-2) & Medium Tanker (F-1)',
  },
  {
    code: 'D3',
    labelAm: 'ደ-3 / ህ-3 / ፈ-2 (D3)',
    labelEn: 'D3 · Heavy Cargo & Tanker',
    vehiclesAm: 'ከባድ ደረቅ ጭነት (Ural/KamAZ)፣ ህ-3 እና ከባድ ፈሳሽ ቦቴ (ፈ-2)',
    vehiclesEn: 'Heavy Cargo (Ural/KamAZ), H-3 & Heavy Tanker (F-2)',
  },
  {
    code: 'H4',
    labelAm: 'ከባድ ተሳቢ / ማሽነሪ (H4)',
    labelEn: 'H4 · Heavy Semi / Machinery',
    vehiclesAm: 'ከባድ ተሳቢ፣ የታንክ መጫኛ እና የምህንድስና ማሽነሪ',
    vehiclesEn: 'Heavy Semi-Trailer, Tank Hauler & Engineering Machinery',
  },
  {
    code: 'S5',
    labelAm: 'ልዩ ብረት ለበስ / ማሽነሪ (S5)',
    labelEn: 'S5 · Armored / Special Equipment',
    vehiclesAm: 'ብረት ለበስ APC፣ ሜካናይዝድ እና ልዩ ሪከቨሪ ተሽከርካሪ',
    vehiclesEn: 'Armored APC, Tracked & Tactical Recovery Rig',
  },
];

export const ID_CATEGORY_LABELS: Record<MilitaryIdCardCategory, { am: string; en: string }> = {
  'Active Duty': { am: 'በስራ ላይ ያለ አባል', en: 'ACTIVE DUTY' },
  'Command Staff': { am: 'ከፍተኛ አዛዥ / ስታፍ', en: 'COMMAND STAFF' },
  Reserve: { am: 'ተጠባባቂ ሰራዊት', en: 'RESERVE FORCE' },
  Veteran: { am: 'ጡረተኛ / ቬተራን', en: 'RETIRED VETERAN' },
  'Defense Civilian': { am: 'የመከላከያ ሲቪል ሰራተኛ', en: 'DEFENSE CIVILIAN' },
};

export function credentialStatusLabel(status: CredentialCardStatus, lang: Language): string {
  const map: Record<CredentialCardStatus, { am: string; en: string }> = {
    Active: { am: 'ንቁ / የሚሰራ', en: 'Active' },
    'Expiring Soon': { am: 'እድሳት የቀረበ', en: 'Expiring Soon' },
    Suspended: { am: 'የታገደ', en: 'Suspended' },
    Revoked: { am: 'የተሰረዘ', en: 'Revoked' },
    Lost: { am: 'የጠፋ (ተዘግቷል)', en: 'Reported Lost' },
  };
  return lang === 'am' ? map[status].am : map[status].en;
}

/**
 * ISO/IEC 15417 1D Linear Code 128B Barcode SVG
 */
export function Code128Barcode({
  value,
  height = 38,
  showText = true,
  compact = false,
}: {
  value: string;
  height?: number;
  showText?: boolean;
  compact?: boolean;
}) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);

  return (
    <div className="bg-white border border-slate-300 px-2 py-1 flex flex-col items-center justify-center select-all">
      <svg
        viewBox={`0 0 ${encoded.totalModules} ${height}`}
        preserveAspectRatio="none"
        className="w-full block"
        style={{ height: `${compact ? Math.min(24, height) : height}px` }}
        role="img"
        aria-label={`Code 128 Barcode ${encoded.normalizedText}`}
      >
        <rect x={0} y={0} width={encoded.totalModules} height={height} fill="#FFFFFF" />
        {encoded.bars.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={0}
            width={b.w}
            height={height}
            fill="#0F172A"
            shapeRendering="crispEdges"
          />
        ))}
      </svg>
      {showText && (
        <div
          className={`mt-0.5 font-mono font-semibold text-slate-900 tabular-nums leading-none ${
            compact ? 'text-[8px] tracking-[0.10em]' : 'text-[9.5px] tracking-[0.14em]'
          }`}
        >
          {encoded.normalizedText}
        </div>
      )}
    </div>
  );
}

/**
 * Authentic Scannable ISO/IEC 18004 QR Code SVG (matching Annex-2 / Capture1)
 */
export function QrMatrixBarcode({ value, size = 66 }: { value: string; size?: number }) {
  const qrData = useMemo(() => {
    try {
      return QRCode.create(value || 'ENDF-LICENSE', { errorCorrectionLevel: 'M' });
    } catch {
      return QRCode.create('ENDF-LICENSE', { errorCorrectionLevel: 'L' });
    }
  }, [value]);

  const moduleCount = qrData.modules.size;
  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (qrData.modules.get(row, col)) {
        cells.push({ x: col, y: row });
      }
    }
  }
  const quiet = 2;
  const total = moduleCount + quiet * 2;

  return (
    <div
      className="bg-white border border-slate-300 p-1 inline-flex items-center justify-center shrink-0"
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <svg
        viewBox={`0 0 ${total} ${total}`}
        className="w-full h-full block"
        role="img"
        aria-label={`QR Code ${value}`}
      >
        <rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
        {cells.map((c, idx) => (
          <rect
            key={idx}
            x={c.x + quiet}
            y={c.y + quiet}
            width={1}
            height={1}
            fill="#0F172A"
            shapeRendering="crispEdges"
          />
        ))}
      </svg>
    </div>
  );
}

/**
 * Official FDRE Federal Government Coat of Arms SVG (5.8.5 ሀ)
 */
function FdreEmblemSvg({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="FDRE Coat of Arms">
      <circle cx="50" cy="50" r="47" fill="#0F47AF" stroke="#FCDD09" strokeWidth="2.5" />
      <g stroke="#FCDD09" strokeWidth="2.5" strokeLinecap="round" fill="none">
        {/* Five Golden Pentagram Rays & Star */}
        <polygon points="50,15 59,41 86,41 64,57 72,83 50,67 28,83 36,57 14,41 41,41" />
        <line x1="50" y1="8" x2="50" y2="21" />
        <line x1="90" y1="37" x2="78" y2="41" />
        <line x1="10" y1="37" x2="22" y2="41" />
        <line x1="75" y1="87" x2="67" y2="76" />
        <line x1="25" y1="87" x2="33" y2="76" />
      </g>
      <circle cx="50" cy="52" r="9" fill="#0F47AF" stroke="#FCDD09" strokeWidth="2" />
    </svg>
  );
}

function CardPhoto({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`border-2 border-white bg-slate-100 flex flex-col items-center justify-center text-slate-500 ${className}`}
      >
        <span className="font-mono text-[10px] font-semibold">ENDF</span>
        <span className="text-[9px]">PHOTO</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`border-2 border-white object-cover bg-slate-100 shadow-xs ${className}`}
    />
  );
}

function OfficialSealSvg({ label, tone = 'green' }: { label: string; tone?: 'green' | 'gold' }) {
  const strokeClass = tone === 'gold' ? 'text-amber-300/80' : 'text-[#1B4332]/75';
  return (
    <svg viewBox="0 0 80 80" className={`h-11 w-11 shrink-0 ${strokeClass}`} aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 1.5" />
      <circle cx="40" cy="40" r="28" fill="none" stroke="currentColor" strokeWidth="1" />
      <polygon
        points="40,18 45,32 60,32 48,41 52,55 40,47 28,55 32,41 20,32 35,32"
        fill="none"
        stroke="#B48A3E"
        strokeWidth="1.4"
      />
      <text
        x="40"
        y="69"
        textAnchor="middle"
        fontSize="6.5"
        fontWeight="700"
        fill="currentColor"
        fontFamily="monospace"
      >
        {label}
      </text>
    </svg>
  );
}

function formatEcShort(iso: string): string {
  const ec = isoToEthiopic(iso);
  return `${String(ec.day).padStart(2, '0')}/${String(ec.month).padStart(2, '0')}/${ec.year} ዓ.ም`;
}

function formatGcShort(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function MilitaryIdCardSheet({
  card,
  lang,
  side = 'both',
}: {
  card: MilitaryIdCard;
  lang: Language;
  side?: 'front' | 'back' | 'both';
}) {
  const isInvalid = card.status === 'Suspended' || card.status === 'Revoked' || card.status === 'Lost';
  const catLabel = ID_CATEGORY_LABELS[card.cardCategory];

  return (
    <div className="flex flex-wrap gap-5 items-start">
      {(side === 'front' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[475px] grow basis-[440px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>{t(lang, 'ፊት ለፊት (Front Side · CR-80)', 'Front Side (ISO CR-80)')}</span>
            <span className="font-mono tabular-nums text-slate-400">{card.cardNumber}</span>
          </div>

          <div
            className="relative w-full max-w-[475px] min-h-[298px] bg-white border border-slate-300 shadow-sm flex flex-col justify-between select-none"
            style={{
              backgroundImage:
                'radial-gradient(circle at 85% 22%, rgba(27,67,50,0.06) 0%, transparent 55%), repeating-linear-gradient(135deg, rgba(15,23,42,0.018) 0px, rgba(15,23,42,0.018) 1px, transparent 1px, transparent 7px)',
            }}
          >
            <div>
              <div className="bg-[#1B4332] text-white px-3 py-1.5 flex items-center justify-between gap-2">
                <div className="shrink-0">
                  <FdreEmblemSvg className="h-9 w-9 drop-shadow-xs" />
                </div>
                <div className="flex-1 min-w-0 text-center">
                  <div className="text-[9.5px] font-bold tracking-tight text-white leading-tight break-words">
                    የኢትዮጵያ ፌዴራላዊ ዲሞክራሲያዊ ሪፐብሊክ · የሀገር መከላከያ ሚኒስቴር
                  </div>
                  <div className="text-[9.5px] font-bold text-[#F3D287] leading-tight mt-0.5 break-words">
                    የመከላከያ ሠራዊት መታወቂያ · {catLabel.am}
                  </div>
                  <div className="text-[7.5px] font-mono font-medium text-emerald-100/90 tracking-wider leading-tight break-words">
                    ETHIOPIAN NATIONAL DEFENSE FORCE · {catLabel.en}
                  </div>
                </div>
                <img
                  src={ENDF_CREST_TRANSPARENT}
                  alt="ENDF Seal"
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 object-contain shrink-0 drop-shadow-xs"
                />
              </div>
              <div className="grid grid-cols-3 h-[3px]">
                <div className="bg-[#078930]" />
                <div className="bg-[#FCDD09]" />
                <div className="bg-[#DA121A]" />
              </div>
            </div>

            <div className="px-3.5 py-2 flex gap-3.5 items-stretch flex-1 min-h-0">
              <div className="w-[88px] shrink-0 flex flex-col justify-between gap-1.5">
                <div className="relative">
                  <CardPhoto
                    src={card.photoUrl}
                    alt={card.fullNameEn}
                    className="w-[88px] h-[104px]"
                  />
                  <div className="mt-1 flex items-center justify-between border border-slate-300 bg-slate-50 px-1.5 py-0.5">
                    <span className="text-[8px] font-medium text-slate-500">
                      {t(lang, 'ደም', 'BLOOD')}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-red-700 tabular-nums">
                      {card.bloodGroup}
                    </span>
                  </div>
                </div>
                <div className="border border-[#1B4332]/30 bg-emerald-950/[0.04] px-1.5 py-0.5 text-center">
                  <div className="text-[7.5px] text-slate-500 leading-none">
                    {t(lang, 'ወታደራዊ ቁጥር', 'MILITARY ID')}
                  </div>
                  <div className="text-[10.5px] font-mono font-bold text-[#1B4332] tabular-nums mt-0.5 truncate">
                    {card.militaryId}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div className="space-y-1">
                  <div>
                    <div className="text-[8.5px] text-slate-500">
                      {t(lang, 'ማዕረግ / Rank', 'Rank / ማዕረግ')}
                    </div>
                    <div className="text-[11px] font-bold text-[#1B4332] leading-tight break-words">
                      {card.rankAm} <span className="font-normal text-slate-500">·</span>{' '}
                      <span className="text-[10px] font-semibold text-slate-800">{card.rankEn}</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[8.5px] text-slate-500">
                      {t(lang, 'ሙሉ ስም / Full Name', 'Full Name / ሙሉ ስም')}
                    </div>
                    <div className="text-[12px] font-bold text-slate-900 leading-tight break-words">
                      {card.fullNameAm}
                    </div>
                    <div className="text-[10px] font-medium text-slate-700 leading-tight break-words">
                      {card.fullNameEn}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="min-w-0">
                      <div className="text-[8px] text-slate-500">
                        {t(lang, 'ዕዝ / ክፍል', 'Command / Unit')}
                      </div>
                      <div className="text-[9.5px] font-semibold text-slate-800 leading-tight break-words">
                        {lang === 'am' ? card.unitNameAm : card.unitNameEn}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[8px] text-slate-500">
                        {t(lang, 'ሚስጥር ደረጃ', 'Clearance')}
                      </div>
                      <div className="text-[9.5px] font-mono font-semibold text-slate-900 leading-tight break-words">
                        {card.clearanceLevel}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[8px] text-slate-500">
                      {t(lang, 'የስራ መደብ / Position', 'Assignment / Position')}
                    </div>
                    <div className="text-[9.5px] font-medium text-slate-800 leading-tight break-words">
                      {lang === 'am' ? card.positionAm : card.positionEn}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 border-t border-slate-200 pt-1.5 mt-1">
                  <div>
                    <div className="text-[7.5px] text-slate-500">
                      {t(lang, 'የተሰጠበት ቀን', 'Issued')}
                    </div>
                    <div className="text-[8.5px] font-mono font-semibold text-slate-900 tabular-nums leading-tight">
                      <div>{formatEcShort(card.issueDate)}</div>
                      <div className="text-[7.5px] text-slate-500">{formatGcShort(card.issueDate)}</div>
                    </div>
                  </div>
                  <div>
                    <div className="text-[7.5px] text-slate-500">
                      {t(lang, 'የሚያበቃበት ቀን', 'Expires')}
                    </div>
                    <div className="text-[8.5px] font-mono font-semibold text-slate-900 tabular-nums leading-tight">
                      <div>{formatEcShort(card.expiryDate)}</div>
                      <div className="text-[7.5px] text-slate-500">{formatGcShort(card.expiryDate)}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[7.5px] text-slate-500">{t(lang, 'ሁኔታ', 'Status')}</div>
                    <div
                      className={`text-[8.5px] font-semibold leading-tight ${
                        card.status === 'Active'
                          ? 'text-emerald-700'
                          : card.status === 'Expiring Soon'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      {credentialStatusLabel(card.status, lang)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {isInvalid && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-red-800/92 text-white py-1.5 px-4 text-center text-xs font-mono font-bold tracking-widest uppercase shadow">
                {credentialStatusLabel(card.status, lang)} · DO NOT ACCEPT
              </div>
            )}
          </div>
        </div>
      )}

      {(side === 'back' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[475px] grow basis-[440px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>{t(lang, 'ጀርባ እና ባር ኮድ (Back Side & Barcode)', 'Back Side & Code 128 Barcode')}</span>
            <span className="font-mono tabular-nums text-slate-400">ISO/IEC 15417</span>
          </div>

          <div className="relative w-full max-w-[475px] min-h-[298px] bg-slate-50 border border-slate-300 shadow-sm flex flex-col justify-between select-none">
            <div>
              <div className="h-5 bg-slate-900 flex items-center justify-between px-3.5 text-[8px] font-mono text-slate-300 tracking-wider">
                <span>ENDF SOVEREIGN CREDENTIAL SYSTEM</span>
                <span>{card.nationalId}</span>
              </div>
              <div className="h-[2px] bg-[#B48A3E]" />
            </div>

            <div className="px-3.5 py-2 flex-1 flex flex-col justify-between gap-1.5 min-h-0">
              <div className="grid grid-cols-12 gap-2.5 items-start">
                <div className="col-span-9 space-y-1">
                  <div className="text-[8.5px] leading-snug text-slate-700 font-medium">
                    ይህ መታወቂያ ካርድ የኢትዮጵያ መከላከያ ሰራዊት ንብረት ነው። ካገኙት በአቅራቢያው ለሚገኝ ወታደራዊ ፖሊስ ወይም ለመከላከያ ተቋም ያስረክቡ።
                  </div>
                  <div className="text-[7.5px] leading-snug text-slate-500">
                    PROPERTY OF THE MINISTRY OF NATIONAL DEFENSE. IF FOUND, RETURN TO NEAREST MILITARY POLICE STATION OR COMMAND HQ.
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 text-[8.5px]">
                    <div>
                      <span className="text-slate-500">{t(lang, 'የአደጋ ጊዜ ተጠሪ', 'Emergency')}: </span>
                      <span className="font-semibold text-slate-900">{card.emergencyContactName}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-800">
                      {card.emergencyContactPhone}
                    </div>
                  </div>
                </div>
                <div className="col-span-3 flex flex-col items-center justify-center text-center">
                  <OfficialSealSvg label="ENDF-HR" />
                  <div className="text-[7px] text-slate-500 leading-tight mt-0.5">
                    {t(lang, card.issuingAuthorityAm, card.issuingAuthorityEn)}
                  </div>
                </div>
              </div>

              <div className="pt-0.5">
                <Code128Barcode value={card.barcodeValue} height={36} showText />
              </div>
            </div>

            {isInvalid && (
              <div className="bg-red-800 text-white px-3 py-1 text-center text-[10px] font-mono font-bold tracking-wider">
                {card.status.toUpperCase()} — {lang === 'am' ? card.statusReasonAm || 'አይሰራም' : card.statusReasonEn || 'INVALIDATED'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Directive 5.8.5, 5.8.6 & 5.8.7 Compliant Military Driving License Card (Annex-2 Model)
 */
export function MilitaryDrivingLicenseSheet({
  license,
  lang,
  side = 'both',
}: {
  license: MilitaryDrivingLicense;
  lang: Language;
  side?: 'front' | 'back' | 'both';
}) {
  const isInvalid = license.status === 'Suspended' || license.status === 'Revoked' || license.status === 'Lost';
  const tier = DEFENSE_LICENSE_TIERS[license.licenseTier ?? 'AUTO_RED'];
  const gradeAm = license.licenseGradeLabelAm || tier.gradeAm;
  const gradeEn = license.licenseGradeLabelEn || tier.gradeEn;

  const ecDob = formatEcShort(license.birthDate);
  const gcDob = formatGcShort(license.birthDate);
  const ecIssue = formatEcShort(license.issueDate);
  const gcIssue = formatGcShort(license.issueDate);
  const ecExp = formatEcShort(license.expiryDate);
  const gcExp = formatGcShort(license.expiryDate);

  const sexAm = license.gender === 'F' ? 'ሴት' : 'ወንድ';
  const sexEn = license.gender === 'F' ? 'FEMALE' : 'MALE';

  const qrContent = `ENDF-DL|NO:${license.licenseNumber}|ID:${license.militaryId}|TIER:${tier.code}|GRADE:${gradeEn}|EXP:${license.expiryDate}|CODE:${license.barcodeValue}`;

  return (
    <div className="flex flex-wrap gap-5 items-start">
      {/* FRONT SIDE — DIRECTIVE 5.8.5 & 5.8.6 ANNEX-2 */}
      {(side === 'front' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[480px] grow basis-[440px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>
              {t(lang, 'ፊት ለፊት · አባሪ-2 ሞዴል', 'Front Side · Annex-2')} ({lang === 'am' ? tier.colorNameAm : tier.colorNameEn})
            </span>
            <span className="font-mono tabular-nums text-slate-400">{tier.clauseRef}</span>
          </div>

          <div
            className={`relative w-full max-w-[480px] min-h-[304px] border border-slate-400 shadow-sm flex flex-col justify-between select-none ${tier.textInkClass}`}
            style={{ backgroundColor: tier.bgHex }}
          >
            {/* Subtle Repeating Watermark Emblems (Clipped safely to card bounds) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src={ENDF_CREST_TRANSPARENT}
                alt=""
                className="absolute -bottom-3 -left-3 h-20 w-20 object-contain opacity-15"
              />
              <img
                src={ENDF_CREST_TRANSPARENT}
                alt=""
                className="absolute top-14 right-3 h-16 w-16 object-contain opacity-15"
              />
            </div>

            {/* Left FDRE Emblem · Centered Navy Banner · Right ENDF Emblem (transparent background) */}
            <div className="relative z-10 px-3 pt-2 flex items-center justify-between gap-2">
              <div className="shrink-0">
                <FdreEmblemSvg className="h-10 w-10 drop-shadow-xs" />
              </div>

              <div className="flex-1 bg-[#0B2852] border border-white/60 text-white px-2 py-1 text-center shadow-xs min-w-0">
                <div className="text-[8.5px] font-semibold tracking-tight leading-tight text-slate-100">
                  የኢፌዴሪ መከላከያ ሚኒስቴር · የኢትዮጵያ መከላከያ ሠራዊት
                </div>
                <div className="text-[10px] font-bold tracking-tight leading-tight text-[#FDE047]">
                  የአሽከርካሪዎች ብቃት ማረጋገጫ ፈቃድ
                </div>
                <div className="text-[8px] font-mono font-semibold tracking-wider text-white/95">
                  ETHIOPIAN DEFENSE DRIVING LICENSE
                </div>
              </div>

              <img
                src={ENDF_CREST_TRANSPARENT}
                alt={t(lang, 'የኢትዮጵያ መከላከያ ሠራዊት አርማ', 'ENDF Emblem')}
                referrerPolicy="no-referrer"
                className="h-11 w-11 object-contain shrink-0 drop-shadow-xs"
              />
            </div>

            {/* Middle Body: Left Photo + Blood Type | Right Bilingual Fields */}
            <div className="relative z-10 px-3.5 py-1.5 flex gap-3 items-start flex-1">
              {/* 5.8.5(ቀ & ሸ): Photo & Blood Group */}
              <div className="w-[84px] sm:w-[88px] shrink-0 flex flex-col items-center">
                <CardPhoto
                  src={license.photoUrl}
                  alt={license.fullNameEn}
                  className="w-[84px] sm:w-[88px] h-[104px]"
                />
                <div
                  className={`mt-1.5 text-center leading-tight px-1.5 py-0.5 w-full ${
                    tier.isLightBase
                      ? 'bg-slate-900/5 border border-slate-900/20'
                      : 'bg-black/25 border border-white/30'
                  }`}
                >
                  <div className="text-[8px] font-semibold">የደም አይነት / BLOOD</div>
                  <div className="text-[11px] font-mono font-bold tabular-nums">
                    TYPE: <span className="underline">{license.bloodGroup}</span>
                  </div>
                </div>
              </div>

              {/* 5.8.5(ሐ, መ, ሠ, ረ, ሰ, ተ, ቸ): Bilingual Driver Record */}
              <div className="flex-1 min-w-0 text-[9.5px] leading-[1.35] space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className={`font-semibold shrink-0 ${tier.subInkClass}`}>
                    የአ/ብ/ማ/ፈ/ቁጥር / LICENSE NO:
                  </span>
                  <span className={`font-mono font-bold tabular-nums border-b ${tier.lineClass}`}>
                    {license.licenseNumber}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <div>
                    <span className={tier.subInkClass}>ማዕረግ: </span>
                    <span className={`font-bold border-b ${tier.lineClass}`}>{license.rankAm}</span>
                  </div>
                  <div>
                    <span className={tier.subInkClass}>RANK: </span>
                    <span className={`font-mono font-bold border-b ${tier.lineClass}`}>
                      {license.rankEn}
                    </span>
                  </div>
                </div>

                <div className="break-words">
                  <span className={tier.subInkClass}>ሙሉ ስም: </span>
                  <span className={`font-bold border-b ${tier.lineClass}`}>{license.fullNameAm}</span>
                </div>
                <div className="break-words">
                  <span className={tier.subInkClass}>FULL NAME: </span>
                  <span className="font-mono font-bold tracking-tight uppercase">
                    {license.fullNameEn}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <div>
                    <span className={tier.subInkClass}>የልደት ቀን: </span>
                    <span className={`font-mono font-semibold tabular-nums border-b ${tier.lineClass}`}>
                      {ecDob}
                    </span>
                  </div>
                  <div>
                    <span className={tier.subInkClass}>DOB: </span>
                    <span className="font-mono font-semibold tabular-nums">{gcDob}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <div>
                    <span className={tier.subInkClass}>ጾታ: </span>
                    <span className={`font-bold border-b ${tier.lineClass}`}>{sexAm}</span>
                  </div>
                  <div>
                    <span className={tier.subInkClass}>SEX: </span>
                    <span className={`font-mono font-bold border-b ${tier.lineClass}`}>{sexEn}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <div>
                    <span className={tier.subInkClass}>የተሰጠበት ቀን: </span>
                    <span className={`font-mono font-semibold tabular-nums border-b ${tier.lineClass}`}>
                      {ecIssue}
                    </span>
                  </div>
                  <div>
                    <span className={tier.subInkClass}>ISSUE: </span>
                    <span className={`font-mono font-semibold tabular-nums border-b ${tier.lineClass}`}>
                      {gcIssue}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <div>
                    <span className={tier.subInkClass}>የሚያበቃበት ቀን: </span>
                    <span className={`font-mono font-semibold tabular-nums border-b ${tier.lineClass}`}>
                      {ecExp}
                    </span>
                  </div>
                  <div>
                    <span className={tier.subInkClass}>EXPIRY: </span>
                    <span className={`font-mono font-semibold tabular-nums border-b ${tier.lineClass}`}>
                      {gcExp}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5.8.5(በ): Centered License Grade / Level Footer */}
            <div
              className={`relative z-10 px-3.5 py-1.5 text-center border-t ${
                tier.isLightBase
                  ? 'border-slate-900/20 bg-slate-900/5'
                  : 'border-white/25 bg-black/20'
              }`}
            >
              <div className="text-[11px] font-bold tracking-wide leading-tight break-words">
                ደረጃ :- {gradeAm}{' '}
                <span className={`font-mono text-[10px] font-semibold ${tier.subInkClass}`}>
                  ({gradeEn})
                </span>
              </div>
            </div>

            {isInvalid && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-slate-950/92 text-white py-1.5 px-4 text-center text-xs font-mono font-bold tracking-widest uppercase shadow z-20">
                {credentialStatusLabel(license.status, lang)} · DRIVING PROHIBITED
              </div>
            )}
          </div>
        </div>
      )}

      {/* BACK SIDE — DIRECTIVE 5.8.5(ነ, ኘ, አ, ከ) & ANNEX-2 */}
      {(side === 'back' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[480px] grow basis-[440px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>
              {t(lang, 'ጀርባ · የአደጋ ጊዜ ተጠሪ፣ ፊርማ እና ባር ኮድ', 'Back Side · Emergency, Authority & Barcodes')}
            </span>
            <span className="font-mono tabular-nums text-slate-400">QR + ISO Code 128B</span>
          </div>

          <div
            className={`relative w-full max-w-[480px] min-h-[304px] border border-slate-400 shadow-sm flex flex-col justify-between gap-2 p-3.5 select-none ${tier.textInkClass}`}
            style={{ backgroundColor: tier.bgHex }}
          >
            {/* Faint Watermarks (Clipped safely to card bounds) */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src={ENDF_CREST_TRANSPARENT}
                alt=""
                className="absolute top-2 right-4 h-16 w-16 object-contain opacity-15"
              />
              <img
                src={ENDF_CREST_TRANSPARENT}
                alt=""
                className="absolute bottom-1 left-4 h-16 w-16 object-contain opacity-15"
              />
            </div>

            {/* Top Split: Emergency Contact & Address (Left) + QR Barcode (Right) */}
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0 text-[9.5px] leading-[1.35] space-y-0.5">
                <div className="break-words">
                  <span className="font-bold">የአደጋ ጊዜ ተጠሪ: ስም: </span>
                  <span className={`font-semibold border-b ${tier.lineClass}`}>
                    {license.emergencyContactName || '—'}
                  </span>
                </div>
                <div className="break-words">
                  <span className={`text-[8.5px] ${tier.subInkClass}`}>EMERGENCY CONTACT NAME: </span>
                  <span className="font-mono font-semibold text-[9px]">
                    {license.emergencyContactName || '—'}
                  </span>
                </div>

                <div className="pt-0.5 font-bold text-[9.5px]">
                  አድራሻ / ADDRESS:
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px]">
                  <div className="break-words">
                    <span className={tier.subInkClass}>ክልል / REGION: </span>
                    <span className={`font-semibold border-b ${tier.lineClass}`}>
                      {license.emergencyRegionAm || '—'}
                    </span>
                  </div>
                  <div className="break-words">
                    <span className={tier.subInkClass}>ዞን / ZONE: </span>
                    <span className={`font-semibold border-b ${tier.lineClass}`}>
                      {license.emergencyZoneAm || '—'}
                    </span>
                  </div>
                  <div className="break-words">
                    <span className={tier.subInkClass}>ወረዳ / WEREDA: </span>
                    <span className={`font-semibold border-b ${tier.lineClass}`}>
                      {license.emergencyWoredaAm || '—'}
                    </span>
                  </div>
                  <div className="break-words">
                    <span className={tier.subInkClass}>ቀበሌ / KEBELE: </span>
                    <span className={`font-semibold border-b ${tier.lineClass}`}>
                      {license.emergencyKebeleAm || '—'}
                    </span>
                  </div>
                </div>

                {/* 5.8.5(ኘ): Phone Number */}
                <div className="pt-0.5 flex flex-wrap gap-x-3 text-[9px]">
                  <span>
                    <span className={tier.subInkClass}>ስልክ / PHONE: </span>
                    <span className="font-mono font-bold tabular-nums">
                      {license.emergencyContactPhone || license.driverPhone || '—'}
                    </span>
                  </span>
                  {license.ftaBookletRef && (
                    <span>
                      <span className={tier.subInkClass}>FTA REF: </span>
                      <span className="font-mono font-bold">{license.ftaBookletRef}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* 5.8.5(አ): 2D QR Barcode (Matching Annex-2 Placement) */}
              <div className="shrink-0 flex flex-col items-center">
                <QrMatrixBarcode value={qrContent} size={74} />
                <span className="text-[7px] font-mono mt-0.5 opacity-85">{license.militaryId}</span>
              </div>
            </div>

            {/* 5.8.5(ከ): Authority Signature + Linear Code 128B Barcode */}
            <div className="relative z-10 grid grid-cols-12 gap-2.5 items-center py-1">
              <div className="col-span-5 text-center">
                <div className="text-[8.5px] font-bold">የባለስልጣኑ ፊርማ / SIGNATURE</div>
                <div className={`mt-1 border-b ${tier.lineClass} text-[8.5px] italic font-serif leading-tight break-words pb-0.5`}>
                  {lang === 'am'
                    ? license.authoritySignatoryAm || 'የትራንስፖርት መምሪያ ኃላፊ'
                    : license.authoritySignatoryEn || 'Transport Directorate Signatory'}
                </div>
              </div>
              <div className="col-span-7">
                <Code128Barcode value={license.barcodeValue} height={24} showText compact />
              </div>
            </div>

            {/* Annex-2 Bottom Mandatory Legal Note + 5.8.7 Machinery Note */}
            <div
              className={`relative z-10 px-2 py-1 text-[8px] leading-snug ${
                tier.isLightBase
                  ? 'bg-slate-900/5 border border-slate-900/20'
                  : 'bg-black/25 border border-white/25'
              }`}
            >
              <span className="font-bold underline">ማሳሰቢያ፡-</span>{' '}
              {tier.code === 'MACHINERY_BROWN'
                ? 'በመመሪያ 5.8.7 መሰረት የማሽነሪ ኦፕሬተሮች ብቃት ማረጋገጫ ፈቃድ የፌደራል ትራንስፖርት ባለሥልጣን ካርድ/ደብተር መሰረት ለወታደራዊ ግዳጅ ብቻ የተሰጠ ነው።'
                : 'በአገልግሎት ለወታደራዊ ጉዳይ ብቻ (የሀገር መከላከያ ሚኒስቴር ሰሌዳ ቁጥር የተለጠፈበትን ተሽከርካሪ እንዲያሽከርክር የተፈቀደለት፡፡)'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
