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
import { ENDF_CREST_TRANSPARENT, FDRE_EMBLEM_IMAGE } from '../data/seedData';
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
  'Active Duty': { am: 'የምድር ሃይል / በስራ ላይ ያለ አባል', en: 'GROUND FORCE / ACTIVE DUTY' },
  'Command Staff': { am: 'ከፍተኛ አዛዥ / ስታፍ', en: 'COMMAND STAFF' },
  'Air Force': { am: 'የአየር ሃይል ሠራዊት', en: 'AIR FORCE' },
  Navy: { am: 'የባህር ሃይል ሠራዊት', en: 'NAVY' },
  'Commando & Airborne': { am: 'የኮማንዶና አየር ወለድ ሠራዊት', en: 'COMMANDO & AIRBORNE' },
  Reserve: { am: 'ተጠባባቂ ሰራዊት', en: 'RESERVE FORCE' },
  Veteran: { am: 'ጡረተኛ / ቬተራን', en: 'RETIRED VETERAN' },
  'Defense Civilian': { am: 'የመከላከያ ሲቪል ቋሚ ሰራተኛ', en: 'DEFENSE PERMANENT CIVILIAN' },
  'Peacekeeping Military': { am: 'የሰላም ማስከበር (ሚሊተሪ)', en: 'PEACEKEEPING MILITARY' },
  'Peacekeeping Civilian': { am: 'የሰላም ማስከበር (ሲቪል)', en: 'PEACEKEEPING CIVILIAN' },
};

export interface IdCategoryTheme {
  headerHex: string;
  accentHex: string;
  ribbonBgHex: string;
  ribbonTextClass: string;
  titleAm: string;
  titleEn: string;
  badgeTitleAm: string;
  badgeTitleEn: string;
  badgeRibbonAm: string;
  badgeRibbonEn: string;
  idLabelAm: string;
  idLabelEn: string;
  roleLabelAm: string;
  roleLabelEn: string;
  isCivilian: boolean;
  isPeacekeeping: boolean;
  radialTint: string;
  sealLabel: string;
  cardBgHex?: string;
  titleColorHex?: string;
  cardTextLight?: boolean;
}

export const ID_CATEGORY_THEMES: Record<MilitaryIdCardCategory, IdCategoryTheme> = {
  'Active Duty': {
    headerHex: '#0F4524',
    accentHex: '#F3D287',
    ribbonBgHex: '#0B331A',
    ribbonTextClass: 'text-[#F3D287]',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'ETHIOPIAN NATIONAL DEFENSE FORCE ID CARD',
    badgeTitleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት የደረት ባጅ',
    badgeTitleEn: 'ENDF SECURITY BADGE',
    badgeRibbonAm: 'ወታደራዊ አባል · ACTIVE DUTY',
    badgeRibbonEn: 'MILITARY PERSONNEL · ACTIVE DUTY',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.08)',
    sealLabel: 'ENDF-HR',
    cardBgHex: '#1B6B3A',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  'Command Staff': {
    headerHex: '#0D3B1F',
    accentHex: '#F5C542',
    ribbonBgHex: '#082915',
    ribbonTextClass: 'text-[#F5C542]',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'ENDF COMMAND & STAFF ID CARD',
    badgeTitleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት የደረት ባጅ',
    badgeTitleEn: 'COMMAND STAFF SECURITY BADGE',
    badgeRibbonAm: 'ከፍተኛ አዛዥ · COMMAND STAFF',
    badgeRibbonEn: 'COMMAND STAFF · ALL ACCESS',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.07)',
    sealLabel: 'ENDF-HQ',
    cardBgHex: '#155730',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  'Air Force': {
    headerHex: '#0369A1',
    accentHex: '#FFFFFF',
    ribbonBgHex: '#075985',
    ribbonTextClass: 'text-white',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'ETHIOPIAN AIR FORCE ID CARD',
    badgeTitleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት የደረት ባጅ',
    badgeTitleEn: 'AIR FORCE SECURITY BADGE',
    badgeRibbonAm: 'የአየር ሃይል ሠራዊት · AIR FORCE',
    badgeRibbonEn: 'ETHIOPIAN AIR FORCE',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.12)',
    sealLabel: 'ENDF-AF',
    cardBgHex: '#0284C7',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  Navy: {
    headerHex: '#1E3A8A',
    accentHex: '#FFFFFF',
    ribbonBgHex: '#172554',
    ribbonTextClass: 'text-white',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'ETHIOPIAN NAVY ID CARD',
    badgeTitleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት የደረት ባጅ',
    badgeTitleEn: 'NAVY SECURITY BADGE',
    badgeRibbonAm: 'የባህር ሃይል ሠራዊት · NAVY',
    badgeRibbonEn: 'ETHIOPIAN NAVY',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.10)',
    sealLabel: 'ENDF-NV',
    cardBgHex: '#1D4ED8',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  'Commando & Airborne': {
    headerHex: '#7F1D1D',
    accentHex: '#FFFFFF',
    ribbonBgHex: '#5C1111',
    ribbonTextClass: 'text-white',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'COMMANDO & AIRBORNE ID CARD',
    badgeTitleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት የደረት ባጅ',
    badgeTitleEn: 'COMMANDO & AIRBORNE BADGE',
    badgeRibbonAm: 'ኮማንዶና አየር ወለድ · COMMANDO',
    badgeRibbonEn: 'COMMANDO & AIRBORNE',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.10)',
    sealLabel: 'ENDF-CA',
    cardBgHex: '#B91C1C',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  Reserve: {
    headerHex: '#334155',
    accentHex: '#E2E8F0',
    ribbonBgHex: '#1E293B',
    ribbonTextClass: 'text-slate-100',
    titleAm: 'የተጠባባቂ ሰራዊት መታወቂያ',
    titleEn: 'ENDF RESERVE FORCE ID',
    badgeTitleAm: 'የተጠባባቂ ሰራዊት ባጅ',
    badgeTitleEn: 'RESERVE SECURITY BADGE',
    badgeRibbonAm: 'ተጠባባቂ · RESERVE FORCE',
    badgeRibbonEn: 'RESERVE FORCE',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(51,65,85,0.06)',
    sealLabel: 'ENDF-RES',
  },
  Veteran: {
    headerHex: '#78350F',
    accentHex: '#FDE68A',
    ribbonBgHex: '#451A03',
    ribbonTextClass: 'text-amber-200',
    titleAm: 'የጡረተኛ / ቬተራን መታወቂያ',
    titleEn: 'ENDF VETERAN CREDENTIAL',
    badgeTitleAm: 'የቬተራን የክብር ባጅ',
    badgeTitleEn: 'VETERAN HONOR BADGE',
    badgeRibbonAm: 'ቬተራን · RETIRED VETERAN',
    badgeRibbonEn: 'RETIRED VETERAN',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'SERVICE ID',
    roleLabelAm: 'የቀድሞ ማዕረግ / Rank',
    roleLabelEn: 'Former Rank',
    isCivilian: false,
    isPeacekeeping: false,
    radialTint: 'rgba(120,53,15,0.06)',
    sealLabel: 'ENDF-VET',
  },
  'Defense Civilian': {
    headerHex: '#374151',
    accentHex: '#FFFFFF',
    ribbonBgHex: '#1F2937',
    ribbonTextClass: 'text-white',
    titleAm: 'የኢትዮጵያ የመከላከያ ሠራዊት መታወቂያ',
    titleEn: 'DEFENSE PERMANENT CIVILIAN ID',
    badgeTitleAm: 'የመከላከያ ሲቪል ቋሚ ሰራተኛ ባጅ',
    badgeTitleEn: 'DEFENSE CIVILIAN STAFF BADGE',
    badgeRibbonAm: 'ሲቪል ቋሚ ሰራተኛ · CIVILIAN STAFF',
    badgeRibbonEn: 'PERMANENT CIVILIAN STAFF',
    idLabelAm: 'የሰራተኛ መለያ',
    idLabelEn: 'EMPLOYEE ID',
    roleLabelAm: 'የቅጥር ሁኔታ / ደረጃ',
    roleLabelEn: 'Status & Grade',
    isCivilian: true,
    isPeacekeeping: false,
    radialTint: 'rgba(255,255,255,0.10)',
    sealLabel: 'MOD-CIV',
    cardBgHex: '#4B5563',
    titleColorHex: '#FFFFFF',
    cardTextLight: true,
  },
  'Peacekeeping Military': {
    headerHex: '#0369A1',
    accentHex: '#FDE047',
    ribbonBgHex: '#0C4A6E',
    ribbonTextClass: 'text-[#FDE047]',
    titleAm: 'የሰላም ማስከበር መታወቂያ · ሚሊተሪ',
    titleEn: 'PEACEKEEPING MISSION ID · MILITARY',
    badgeTitleAm: 'የሰላም ማስከበር ሚሊተሪ ባጅ',
    badgeTitleEn: 'PEACEKEEPING MILITARY BADGE',
    badgeRibbonAm: 'ሰላም ማስከበር · ሚሊተሪ (MILITARY)',
    badgeRibbonEn: 'PEACEKEEPING · MILITARY CONTINGENT',
    idLabelAm: 'ወታደራዊ ቁጥር',
    idLabelEn: 'MILITARY ID',
    roleLabelAm: 'ማዕረግ / Rank',
    roleLabelEn: 'Rank / ማዕረግ',
    isCivilian: false,
    isPeacekeeping: true,
    radialTint: 'rgba(3,105,161,0.09)',
    sealLabel: 'ENDF-PKM',
  },
  'Peacekeeping Civilian': {
    headerHex: '#0E7490',
    accentHex: '#BAE6FD',
    ribbonBgHex: '#155E75',
    ribbonTextClass: 'text-sky-100',
    titleAm: 'የሰላም ማስከበር መታወቂያ · ሲቪል',
    titleEn: 'PEACEKEEPING MISSION ID · CIVILIAN',
    badgeTitleAm: 'የሰላም ማስከበር ሲቪል ባጅ',
    badgeTitleEn: 'PEACEKEEPING CIVILIAN BADGE',
    badgeRibbonAm: 'ሰላም ማስከበር · ሲቪል (CIVILIAN)',
    badgeRibbonEn: 'PEACEKEEPING · CIVILIAN STAFF',
    idLabelAm: 'የሰራተኛ መለያ',
    idLabelEn: 'CIVILIAN ID',
    roleLabelAm: 'የሲቪል ምድብ / ደረጃ',
    roleLabelEn: 'Civilian Role / Grade',
    isCivilian: true,
    isPeacekeeping: true,
    radialTint: 'rgba(14,116,144,0.09)',
    sealLabel: 'ENDF-PKC',
  },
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
    <img
      src={FDRE_EMBLEM_IMAGE}
      alt="FDRE Emblem"
      referrerPolicy="no-referrer"
      className={`${className} rounded-full object-contain shrink-0`}
    />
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
  const theme = ID_CATEGORY_THEMES[card.cardCategory] ?? ID_CATEGORY_THEMES['Active Duty'];
  const isLightInk = Boolean(theme.cardTextLight);
  const labelInk = isLightInk ? 'text-white/80' : 'text-slate-500';
  const primaryInk = isLightInk ? 'text-white' : 'text-slate-900';
  const secondaryInk = isLightInk ? 'text-white/95' : 'text-slate-800';
  const mutedInk = isLightInk ? 'text-white/75' : 'text-slate-500';
  const titleColor = theme.titleColorHex ?? theme.accentHex;
  const qrPayload = `ENDF-${card.cardCategory}|NO:${card.cardNumber}|ID:${card.militaryId}|MIS:${card.missionCode || 'HQ'}|EXP:${card.expiryDate}|CODE:${card.barcodeValue}`;

  return (
    <div className="flex flex-wrap gap-5 items-start">
      {(side === 'front' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[475px] grow basis-[440px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between gap-2">
            <span>
              {t(lang, 'ፊት ለፊት · CR-80', 'Front Side · ISO CR-80')} ({lang === 'am' ? catLabel.am : catLabel.en})
            </span>
            <span className="font-mono tabular-nums text-slate-400">{card.cardNumber}</span>
          </div>

          <div
            className={`relative w-full max-w-[475px] min-h-[298px] border shadow-sm flex flex-col justify-between select-none ${
              isLightInk ? 'text-white' : 'border-slate-300 bg-white'
            }`}
            style={{
              borderColor: isLightInk ? theme.headerHex : undefined,
              backgroundColor: theme.cardBgHex ?? '#FFFFFF',
              backgroundImage: isLightInk
                ? `radial-gradient(circle at 85% 22%, ${theme.radialTint} 0%, transparent 55%), repeating-linear-gradient(135deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 7px)`
                : `radial-gradient(circle at 85% 22%, ${theme.radialTint} 0%, transparent 55%), repeating-linear-gradient(135deg, rgba(15,23,42,0.018) 0px, rgba(15,23,42,0.018) 1px, transparent 1px, transparent 7px)`,
            }}
          >
            <div>
              <div
                className="text-white px-3 py-1.5 flex items-center justify-between gap-2"
                style={{ backgroundColor: theme.headerHex }}
              >
                <div className="shrink-0">
                  <FdreEmblemSvg className="h-9 w-9 drop-shadow-xs" />
                </div>
                <div className="flex-1 min-w-0 text-center">
                  <div className="text-[8.5px] font-semibold tracking-tight text-white/95 leading-tight break-words">
                    የኢትዮጵያ ፌዴራላዊ ዲሞክራሲያዊ ሪፐብሊክ · የሀገር መከላከያ ሚኒስቴር
                  </div>
                  <div
                    className="text-[10.5px] font-bold leading-tight mt-0.5 break-words"
                    style={{ color: titleColor }}
                  >
                    {theme.titleAm}
                  </div>
                  <div className="text-[7.5px] font-mono font-medium text-white/90 tracking-wider leading-tight break-words">
                    {theme.titleEn}
                  </div>
                </div>
                <img
                  src={ENDF_CREST_TRANSPARENT}
                  alt="ENDF Seal"
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 object-contain shrink-0 drop-shadow-xs"
                />
              </div>
              {theme.isPeacekeeping ? (
                <div
                  className="px-3 py-0.5 flex items-center justify-between text-[8px] font-mono font-bold tracking-wider uppercase"
                  style={{ backgroundColor: theme.ribbonBgHex, color: theme.accentHex }}
                >
                  <span>
                    ★ {card.missionCode || 'PKO'} ·{' '}
                    {card.contingentLabel || (theme.isCivilian ? 'ETH-CIV' : 'ETH-BATT')}
                  </span>
                  <span>{theme.isCivilian ? 'CIVILIAN / ሲቪል' : 'MILITARY / ሚሊተሪ'}</span>
                </div>
              ) : (
                <div className="grid grid-cols-3 h-[3px]">
                  <div className="bg-[#078930]" />
                  <div className="bg-[#FCDD09]" />
                  <div className="bg-[#DA121A]" />
                </div>
              )}
            </div>

            <div className="px-3.5 py-2 flex gap-3.5 items-stretch flex-1 min-h-0">
              <div className="w-[88px] shrink-0 flex flex-col justify-between gap-1.5">
                <div className="relative">
                  <CardPhoto
                    src={card.photoUrl}
                    alt={card.fullNameEn}
                    className="w-[88px] h-[104px]"
                  />
                  <div
                    className={`mt-1 flex items-center justify-between border px-1.5 py-0.5 ${
                      isLightInk
                        ? 'border-white/35 bg-white text-slate-900'
                        : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    <span className="text-[8px] font-semibold text-slate-600">
                      {t(lang, 'ደም', 'BLOOD')}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-red-700 tabular-nums">
                      {card.bloodGroup}
                    </span>
                  </div>
                </div>
                <div
                  className={`border px-1.5 py-0.5 text-center ${
                    isLightInk ? 'border-white/40 bg-black/20' : ''
                  }`}
                  style={
                    !isLightInk
                      ? {
                          borderColor: `${theme.headerHex}4D`,
                          backgroundColor: `${theme.headerHex}0D`,
                        }
                      : undefined
                  }
                >
                  <div className={`text-[7px] leading-none ${isLightInk ? 'text-white/85' : 'text-slate-500'}`}>
                    {t(lang, theme.idLabelAm, theme.idLabelEn)}
                  </div>
                  <div
                    className="text-[10px] font-mono font-bold tabular-nums mt-0.5 truncate"
                    style={{ color: isLightInk ? '#FFFFFF' : theme.headerHex }}
                  >
                    {card.militaryId}
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                <div className="space-y-1">
                  <div>
                    <div className={`text-[8px] ${labelInk}`}>
                      {t(lang, theme.roleLabelAm, theme.roleLabelEn)}
                    </div>
                    <div
                      className="text-[10.5px] font-bold leading-tight break-words"
                      style={{ color: isLightInk ? '#FDE047' : theme.headerHex }}
                    >
                      {card.rankAm}{' '}
                      <span className={`font-normal ${isLightInk ? 'text-white/50' : 'text-slate-400'}`}>·</span>{' '}
                      <span className={`text-[9.5px] font-semibold ${secondaryInk}`}>
                        {card.employeeGrade || card.rankEn}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className={`text-[8px] ${labelInk}`}>
                      {t(lang, 'ሙሉ ስም / Full Name', 'Full Name / ሙሉ ስም')}
                    </div>
                    <div className={`text-[12px] font-bold leading-tight break-words ${primaryInk}`}>
                      {card.fullNameAm}
                    </div>
                    <div className={`text-[10px] font-medium leading-tight break-words ${secondaryInk}`}>
                      {card.fullNameEn}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div className="min-w-0">
                      <div className={`text-[8px] ${labelInk}`}>
                        {theme.isCivilian
                          ? t(lang, 'የስራ ክፍል / Department', 'Department / Unit')
                          : t(lang, 'ዕዝ / ክፍል', 'Command / Unit')}
                      </div>
                      <div className={`text-[9px] font-semibold leading-tight break-words ${secondaryInk}`}>
                        {lang === 'am' ? card.unitNameAm : card.unitNameEn}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className={`text-[8px] ${labelInk}`}>
                        {theme.isPeacekeeping
                          ? t(lang, 'ተልዕኮ / Mission', 'Mission')
                          : t(lang, 'ሚስጥር ደረጃ', 'Clearance')}
                      </div>
                      <div className={`text-[9px] font-mono font-semibold leading-tight break-words ${primaryInk}`}>
                        {theme.isPeacekeeping
                          ? card.missionCode || 'UN / AU'
                          : card.clearanceLevel}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className={`text-[8px] ${labelInk}`}>
                      {t(lang, 'የስራ መደብ / Position', 'Assignment / Position')}
                    </div>
                    <div className={`text-[9.5px] font-medium leading-tight break-words ${secondaryInk}`}>
                      {lang === 'am' ? card.positionAm : card.positionEn}
                    </div>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-3 gap-1.5 border-t pt-1.5 mt-1 ${
                    isLightInk ? 'border-white/25' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className={`text-[7.5px] ${labelInk}`}>
                      {t(lang, 'የተሰጠበት ቀን', 'Issued')}
                    </div>
                    <div className={`text-[8.5px] font-mono font-semibold tabular-nums leading-tight ${primaryInk}`}>
                      <div>{formatEcShort(card.issueDate)}</div>
                      <div className={`text-[7.5px] ${mutedInk}`}>{formatGcShort(card.issueDate)}</div>
                    </div>
                  </div>
                  <div>
                    <div className={`text-[7.5px] ${labelInk}`}>
                      {t(lang, 'የሚያበቃበት ቀን', 'Expires')}
                    </div>
                    <div className={`text-[8.5px] font-mono font-semibold tabular-nums leading-tight ${primaryInk}`}>
                      <div>{formatEcShort(card.expiryDate)}</div>
                      <div className={`text-[7.5px] ${mutedInk}`}>{formatGcShort(card.expiryDate)}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-[7.5px] ${labelInk}`}>{t(lang, 'ሁኔታ', 'Status')}</div>
                    <div
                      className={`text-[8.5px] font-semibold leading-tight ${
                        isLightInk
                          ? card.status === 'Active'
                            ? 'text-[#FDE047]'
                            : card.status === 'Expiring Soon'
                            ? 'text-amber-100'
                            : 'bg-white/90 text-red-800 px-1 inline-block rounded-[2px]'
                          : card.status === 'Active'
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

          <div
            className={`relative w-full max-w-[475px] min-h-[298px] border shadow-sm flex flex-col justify-between select-none ${
              isLightInk ? 'text-white' : 'border-slate-300 bg-slate-50'
            }`}
            style={{
              borderColor: isLightInk ? theme.headerHex : undefined,
              backgroundColor: isLightInk ? theme.cardBgHex : undefined,
              backgroundImage: isLightInk
                ? `radial-gradient(circle at 18% 80%, ${theme.radialTint} 0%, transparent 55%), repeating-linear-gradient(135deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 7px)`
                : undefined,
            }}
          >
            <div>
              <div
                className="h-5 flex items-center justify-between px-3.5 text-[8px] font-mono text-white tracking-wider"
                style={{ backgroundColor: theme.ribbonBgHex }}
              >
                <span>{theme.badgeTitleEn}</span>
                <span>{card.nationalId}</span>
              </div>
              <div className="h-[2.5px]" style={{ backgroundColor: theme.accentHex }} />
            </div>

            <div className="px-3.5 py-2 flex-1 flex flex-col justify-between gap-1.5 min-h-0">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className={`text-[8.5px] leading-snug font-medium ${isLightInk ? 'text-white/95' : 'text-slate-700'}`}>
                    {theme.isPeacekeeping
                      ? 'ይህ መታወቂያ ካርድ ለኢትዮጵያ መከላከያ የሰላም ማስከበር ተልዕኮ የተሰጠ ኦፊሴላዊ ሰነድ ነው። ካገኙት ለሰላም ማስከበር ማዕከል ወይም ለወታደራዊ ፖሊስ ያስረክቡ።'
                      : theme.isCivilian
                      ? 'ይህ መታወቂያ ካርድ የሀገር መከላከያ ሚኒስቴር ሲቪል ቋሚ ሰራተኛ ንብረት ነው። ካገኙት ለመከላከያ ሰው ሃብት ዋና መምሪያ ያስረክቡ።'
                      : 'ይህ መታወቂያ ካርድ የኢትዮጵያ መከላከያ ሰራዊት ንብረት ነው። ካገኙት በአቅራቢያው ለሚገኝ ወታደራዊ ፖሊስ ወይም ለመከላከያ ተቋም ያስረክቡ።'}
                  </div>
                  {theme.isPeacekeeping && (card.missionNameAm || card.missionNameEn) && (
                    <div className="text-[8px] font-semibold px-2 py-0.5 border border-sky-200 bg-sky-50 text-sky-900">
                      {lang === 'am' ? card.missionNameAm : card.missionNameEn}
                    </div>
                  )}
                  <div
                    className={`grid grid-cols-2 gap-2 pt-1 border-t text-[8.5px] ${
                      isLightInk ? 'border-white/25' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <span className={labelInk}>{t(lang, 'የአደጋ ጊዜ ተጠሪ', 'Emergency')}: </span>
                      <span className={`font-semibold ${primaryInk}`}>{card.emergencyContactName}</span>
                    </div>
                    <div className={`font-mono tabular-nums ${secondaryInk}`}>
                      {card.emergencyContactPhone}
                    </div>
                  </div>
                  {card.badgeAccessZone && (
                    <div className={`text-[8px] font-mono ${labelInk}`}>
                      {t(lang, 'የመግቢያ ቀጣና', 'ACCESS ZONE')}:{' '}
                      <span className={`font-bold ${primaryInk}`}>{card.badgeAccessZone}</span>
                    </div>
                  )}
                </div>
                <div className="shrink-0 flex flex-col items-center justify-center text-center gap-1">
                  <div className={isLightInk ? 'bg-white p-1 rounded-[2px] shadow-xs' : ''}>
                    <QrMatrixBarcode value={qrPayload} size={58} />
                  </div>
                  <div className={`text-[6.5px] leading-tight max-w-[78px] ${labelInk}`}>
                    {t(lang, card.issuingAuthorityAm, card.issuingAuthorityEn)}
                  </div>
                </div>
              </div>

              <div className={`pt-0.5 ${isLightInk ? 'bg-white px-2 py-1 rounded-[2px] shadow-xs' : ''}`}>
                <Code128Barcode value={card.barcodeValue} height={34} showText />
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
 * Vertical Wearable Lanyard Security Badge (ባጅ)
 * Supports Defense Permanent Civilian, Peacekeeping Military, Peacekeeping Civilian & Active Military.
 */
export function SecurityBadgeSheet({
  card,
  lang,
  side = 'both',
}: {
  card: MilitaryIdCard;
  lang: Language;
  side?: 'front' | 'back' | 'both';
}) {
  const isInvalid = card.status === 'Suspended' || card.status === 'Revoked' || card.status === 'Lost';
  const theme = ID_CATEGORY_THEMES[card.cardCategory] ?? ID_CATEGORY_THEMES['Active Duty'];
  const badgeNo = card.badgeNumber || `BDG-${card.cardNumber.replace(/^ENDF-/, '')}`;
  const accessZone =
    card.badgeAccessZone ||
    (theme.isPeacekeeping
      ? `${card.missionCode || 'MISSION'} · COMPOUND ZONE A`
      : theme.isCivilian
      ? 'HQ · CIVILIAN STAFF ZONE'
      : 'COMMAND · RESTRICTED ZONE A');
  const qrPayload = `ENDF-BADGE|NO:${badgeNo}|ID:${card.militaryId}|CAT:${card.cardCategory}|ZONE:${accessZone}|EXP:${card.expiryDate}|CODE:${card.barcodeValue}`;

  return (
    <div className="flex flex-wrap gap-6 items-start">
      {/* BADGE FRONT (Portrait CR-80 Lanyard Format) */}
      {(side === 'front' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[306px] grow basis-[278px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>{t(lang, 'የደረት ባጅ · ፊት ለፊት', 'Wearable Badge · Front')}</span>
            <span className="font-mono text-slate-400">{badgeNo}</span>
          </div>

          <div className="relative w-full max-w-[306px] min-h-[472px] bg-white border-2 border-slate-300 shadow-md rounded-[12px] flex flex-col justify-between select-none overflow-hidden">
            {/* Top Header Band with Punched Lanyard Slot */}
            <div style={{ backgroundColor: theme.headerHex }} className="text-white pt-2 pb-3 px-3">
              {/* Lanyard slot hole */}
              <div className="flex justify-center mb-2">
                <div className="w-12 h-2.5 rounded-full bg-slate-200 border border-slate-400 shadow-inner" />
              </div>

              <div className="flex items-center justify-between gap-2">
                <FdreEmblemSvg className="h-9 w-9 shrink-0 drop-shadow-xs" />
                <div className="flex-1 min-w-0 text-center">
                  <div className="text-[7.5px] font-semibold tracking-tight text-white/90 leading-tight">
                    የኢፌዴሪ መከላከያ ሚኒስቴር
                  </div>
                  <div
                    className="text-[9.5px] font-bold leading-tight mt-0.5 break-words"
                    style={{ color: theme.titleColorHex ?? theme.accentHex }}
                  >
                    {theme.badgeTitleAm}
                  </div>
                  <div className="text-[7px] font-mono tracking-wider text-white/85 uppercase">
                    {theme.badgeTitleEn}
                  </div>
                </div>
                <img
                  src={ENDF_CREST_TRANSPARENT}
                  alt="ENDF Crest"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 object-contain shrink-0 drop-shadow-xs"
                />
              </div>
            </div>

            {/* Bold Classification Ribbon */}
            <div
              className={`px-3 py-1.5 text-center text-[9px] font-bold tracking-wider uppercase ${theme.ribbonTextClass}`}
              style={{ backgroundColor: theme.ribbonBgHex }}
            >
              {theme.isPeacekeeping ? '★ ' : ''}
              {lang === 'am' ? theme.badgeRibbonAm : theme.badgeRibbonEn}
            </div>

            {/* Badge Body */}
            <div className="px-4 py-3 flex-1 flex flex-col items-center text-center justify-between gap-2.5">
              {/* Large Prominent Portrait */}
              <div className="relative">
                <CardPhoto
                  src={card.photoUrl}
                  alt={card.fullNameEn}
                  className="w-[104px] h-[120px] rounded-[4px] border-2 shadow-sm"
                />
                <div
                  className="mt-1 px-2 py-0.5 text-[9px] font-mono font-bold text-white rounded-[2px]"
                  style={{ backgroundColor: theme.headerHex }}
                >
                  {card.militaryId}
                </div>
              </div>

              {/* Name & Role */}
              <div className="w-full space-y-0.5">
                <div className="text-[13px] font-bold text-slate-900 leading-tight break-words">
                  {card.fullNameAm}
                </div>
                <div className="text-[10.5px] font-medium text-slate-600 leading-tight break-words">
                  {card.fullNameEn}
                </div>
                <div
                  className="pt-1 text-[10px] font-bold leading-tight break-words"
                  style={{ color: theme.headerHex }}
                >
                  {card.rankAm}
                  {card.employeeGrade ? ` · ${card.employeeGrade}` : ` · ${card.rankEn}`}
                </div>
                <div className="text-[9.5px] text-slate-700 leading-snug break-words">
                  {lang === 'am' ? card.positionAm : card.positionEn}
                </div>
                <div className="text-[9px] font-semibold text-slate-500 leading-snug break-words">
                  {lang === 'am' ? card.unitNameAm : card.unitNameEn}
                </div>
              </div>

              {/* Mission Strip (Peacekeeping Only) */}
              {theme.isPeacekeeping && (
                <div className="w-full border border-sky-300 bg-sky-50 px-2 py-1 text-[8.5px] text-sky-950 font-semibold leading-tight">
                  <div>
                    {card.missionCode || 'UN/AU'} · {card.contingentLabel || (theme.isCivilian ? 'ETH-CIV' : 'ETH-BATT')}
                  </div>
                  {(card.missionNameAm || card.missionNameEn) && (
                    <div className="text-[7.5px] font-normal text-sky-800 mt-0.5 break-words">
                      {lang === 'am' ? card.missionNameAm : card.missionNameEn}
                    </div>
                  )}
                </div>
              )}

              {/* Security Access Zone & Metadata Grid */}
              <div className="w-full grid grid-cols-3 border border-slate-200 bg-slate-50 divide-x divide-slate-200 text-[8.5px]">
                <div className="p-1.5">
                  <div className="text-[7px] text-slate-500 uppercase">{t(lang, 'ደም', 'BLOOD')}</div>
                  <div className="font-mono font-bold text-red-700 text-[10px]">{card.bloodGroup}</div>
                </div>
                <div className="p-1.5">
                  <div className="text-[7px] text-slate-500 uppercase">{t(lang, 'ሚስጥር', 'CLEAR.')}</div>
                  <div className="font-mono font-bold text-slate-900 truncate">{card.clearanceLevel}</div>
                </div>
                <div className="p-1.5">
                  <div className="text-[7px] text-slate-500 uppercase">{t(lang, 'ማብቂያ', 'EXP')}</div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatGcShort(card.expiryDate).slice(3)}
                  </div>
                </div>
              </div>

              {/* Access Zone Bar */}
              <div
                className="w-full py-1 px-2 text-[8.5px] font-mono font-bold tracking-wide text-white uppercase"
                style={{ backgroundColor: theme.headerHex }}
              >
                {accessZone}
              </div>

              {/* Bottom Linear Barcode */}
              <div className="w-full pt-0.5">
                <Code128Barcode value={card.barcodeValue} height={28} showText compact />
              </div>
            </div>

            {isInvalid && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-red-800/95 text-white py-2 px-3 text-center text-xs font-mono font-bold tracking-widest uppercase shadow">
                {credentialStatusLabel(card.status, lang)} · INVALID BADGE
              </div>
            )}
          </div>
        </div>
      )}

      {/* BADGE BACK (Emergency, Mission Authority, QR & Seal) */}
      {(side === 'back' || side === 'both') && (
        <div data-pdf-block className="w-full max-w-[306px] grow basis-[278px] min-w-0 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
            <span>{t(lang, 'የደረት ባጅ · ጀርባ', 'Wearable Badge · Back')}</span>
            <span className="font-mono text-slate-400">QR + ISO 128B</span>
          </div>

          <div className="relative w-full max-w-[306px] min-h-[472px] bg-slate-50 border-2 border-slate-300 shadow-md rounded-[12px] flex flex-col justify-between select-none overflow-hidden">
            {/* Top Slot Band */}
            <div style={{ backgroundColor: theme.ribbonBgHex }} className="pt-2 pb-2.5 px-3 text-center text-white">
              <div className="flex justify-center mb-1.5">
                <div className="w-12 h-2.5 rounded-full bg-slate-200 border border-slate-400 shadow-inner" />
              </div>
              <div className="text-[8px] font-mono tracking-widest uppercase text-white/90">
                {theme.titleEn}
              </div>
            </div>

            <div className="h-[3px]" style={{ backgroundColor: theme.accentHex }} />

            {/* Back Content */}
            <div className="px-4 py-3.5 flex-1 flex flex-col justify-between items-center text-center gap-3">
              {/* Scannable 2D QR Code */}
              <div className="space-y-1 flex flex-col items-center">
                <QrMatrixBarcode value={qrPayload} size={96} />
                <div className="text-[8px] font-mono font-bold text-slate-700">{badgeNo}</div>
              </div>

              {/* Verification Notice */}
              <div className="w-full border border-slate-200 bg-white p-2.5 text-[8.5px] leading-relaxed text-slate-700 text-left space-y-1">
                <div className="font-bold text-slate-900">
                  {t(lang, 'ማሳሰቢያ / RETURN NOTICE', 'OFFICIAL RETURN NOTICE')}
                </div>
                <p>
                  {theme.isPeacekeeping
                    ? 'ይህ ባጅ በማንኛውም ጊዜ በግልፅ መታየት አለበት። ካገኙት ለኢትዮጵያ መከላከያ የሰላም ማስከበር ማዕከል ወይም ለቅርብ ወታደራዊ ፖሊስ ያስረክቡ።'
                    : theme.isCivilian
                    ? 'ይህ የሲቪል ቋሚ ሰራተኛ ባጅ በግቢ ውስጥ ሁልጊዜ መለበስ አለበት። ካገኙት ለመከላከያ የሰው ሃብት ዋና መምሪያ ያስረክቡ።'
                    : 'ይህ ባጅ የኢትዮጵያ መከላከያ ሠራዊት ንብረት ነው። ካገኙት በአቅራቢያው ለሚገኝ ወታደራዊ ፖሊስ ወይም ዕዝ ያስረክቡ።'}
                </p>
              </div>

              {/* Emergency Contact & Dates */}
              <div className="w-full border border-slate-200 bg-white p-2.5 text-[8.5px] text-left space-y-1.5">
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                  <span className="text-slate-500">{t(lang, 'የአደጋ ጊዜ ተጠሪ', 'Emergency')}:</span>
                  <span className="font-semibold text-slate-900">{card.emergencyContactName}</span>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                  <span className="text-slate-500">{t(lang, 'ስልክ', 'Phone')}:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {card.emergencyContactPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                  <span className="text-slate-500">{t(lang, 'ብሔራዊ መታወቂያ', 'National ID')}:</span>
                  <span className="font-mono text-slate-800">{card.nationalId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{t(lang, 'የተሰጠ / ማብቂያ', 'Issued / Exp.')}:</span>
                  <span className="font-mono text-slate-900 tabular-nums">
                    {formatEcShort(card.issueDate)} → {formatEcShort(card.expiryDate)}
                  </span>
                </div>
              </div>

              {/* Official Seal & Authority Signature */}
              <div className="w-full flex items-center justify-between gap-2 px-1">
                <OfficialSealSvg label={theme.sealLabel} />
                <div className="flex-1 text-right">
                  <div className="border-b border-slate-400 pb-0.5 text-[8px] font-semibold text-slate-800">
                    {lang === 'am' ? card.issuingAuthorityAm : card.issuingAuthorityEn}
                  </div>
                  <div className="text-[7px] text-slate-500 mt-0.5">
                    {t(lang, 'የባለስልጣን ፊርማ እና ማህተም', 'Authorized Signature & Seal')}
                  </div>
                </div>
              </div>

              {/* Bottom Linear Barcode */}
              <div className="w-full">
                <Code128Barcode value={card.barcodeValue} height={26} showText compact />
              </div>
            </div>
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
