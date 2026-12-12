import React from 'react';
import { Lock } from 'lucide-react';
import { ClearanceLevel, Language } from '../types/erp';
import { t } from '../i18n/translations';

export function ModuleHeader({
  moduleNum,
  titleAm,
  titleEn,
  subtitleAm,
  subtitleEn,
  lang,
  action,
}: {
  moduleNum: string;
  titleAm: string;
  titleEn: string;
  subtitleAm: string;
  subtitleEn: string;
  lang: Language;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-xs font-mono tracking-tight text-slate-500 tabular-nums">
          {t(lang, `ሞጁል ${moduleNum}`, `Module ${moduleNum}`)} · {t(lang, titleEn, titleAm)}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          {t(lang, titleAm, titleEn)}
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          {t(lang, subtitleAm, subtitleEn)}
        </p>
      </div>
      {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
    </div>
  );
}

export function StatusText({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  label: string;
}) {
  const colorMap: Record<typeof tone, string> = {
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-red-700',
    neutral: 'text-slate-600',
  };
  const prefixMap: Record<typeof tone, string> = {
    success: '●',
    warning: '▲',
    danger: '■',
    neutral: '○',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorMap[tone]}`}>
      <span aria-hidden="true" className="text-[9px]">{prefixMap[tone]}</span>
      <span>{label}</span>
    </span>
  );
}

export function ClearanceNotice({
  required,
  lang,
}: {
  required: ClearanceLevel;
  lang: Language;
}) {
  return (
    <div className="border border-slate-200 bg-white p-8 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center border border-slate-200 bg-slate-50 text-slate-700">
        <Lock className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">
        {t(lang, 'የተገደበ የመዳረሻ ቁጥጥር (RBAC Clearance Gate)', 'Restricted Clearance Gate')}
      </h3>
      <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
        {t(
          lang,
          `ይህንን መረጃ ለማየት ቢያንስ «${required}» የደህንነት ደረጃ ወይም ልዩ የስራ ሚና ያስፈልጋል። ከላይ ካለው የሚና መምረጫ ደረጃዎን ይቀይሩ።`,
          `Viewing these records requires at least "${required}" clearance or an authorized specialist role. Switch your active role in the top bar to test access control.`
        )}
      </p>
    </div>
  );
}

export function PortraitAvatar({
  src,
  alt,
  size = 'md',
}: {
  src: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = React.useState(false);
  const sizeClass =
    size === 'lg' ? 'h-20 w-20' : size === 'sm' ? 'h-9 w-9' : 'h-12 w-12';

  if (failed || !src) {
    return (
      <div
        className={`${sizeClass} shrink-0 border border-slate-200 bg-slate-100 flex items-center justify-center text-xs font-mono font-semibold text-slate-600`}
        aria-label={alt}
      >
        ENDF
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 border border-slate-200 object-cover bg-slate-100`}
    />
  );
}

export function formatETB(amount: number): string {
  return `${amount.toLocaleString('en-US')} ETB`;
}
