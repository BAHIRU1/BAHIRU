import React from 'react';
import { Language } from '../types/erp';
import {
  ETHIOPIC_MONTHS_AM,
  ETHIOPIC_MONTHS_EN,
  ethiopicToIso,
  isoToEthiopic,
} from '../utils/ethiopianCalendar';

function getMaxEthiopicDay(year: number, month: number): number {
  if (month === 13) {
    return year % 4 === 3 ? 6 : 5;
  }
  return 30;
}

export function EthiopianDateInput({
  valueIso,
  onChangeIso,
  lang,
  minYearEc = 1960,
  maxYearEc = 2035,
}: {
  valueIso: string;
  onChangeIso: (nextIso: string) => void;
  lang: Language;
  minYearEc?: number;
  maxYearEc?: number;
}) {
  const eth = isoToEthiopic(valueIso || new Date().toISOString().slice(0, 10));
  const maxDay = getMaxEthiopicDay(eth.year, eth.month);
  const safeDay = Math.min(eth.day, maxDay);

  const years: number[] = [];
  const startY = Math.min(minYearEc, eth.year);
  const endY = Math.max(maxYearEc, eth.year);
  for (let y = endY; y >= startY; y -= 1) {
    years.push(y);
  }

  const days: number[] = [];
  for (let d = 1; d <= maxDay; d += 1) {
    days.push(d);
  }

  const updateParts = (nextYear: number, nextMonth: number, nextDay: number) => {
    const clampedDay = Math.min(Math.max(1, nextDay), getMaxEthiopicDay(nextYear, nextMonth));
    onChangeIso(ethiopicToIso({ year: nextYear, month: nextMonth, day: clampedDay }));
  };

  return (
    <div className="grid grid-cols-3 gap-1.5">
      <select
        aria-label={lang === 'am' ? 'ቀን' : 'Day'}
        value={safeDay}
        onChange={(e) => updateParts(eth.year, eth.month, Number(e.target.value))}
        className="w-full border border-slate-300 bg-white px-2 py-2 text-xs font-mono tabular-nums"
      >
        {days.map((d) => (
          <option key={d} value={d}>
            {String(d).padStart(2, '0')}
          </option>
        ))}
      </select>

      <select
        aria-label={lang === 'am' ? 'ወር' : 'Month'}
        value={eth.month}
        onChange={(e) => updateParts(eth.year, Number(e.target.value), safeDay)}
        className="w-full border border-slate-300 bg-white px-2 py-2 text-xs"
      >
        {ETHIOPIC_MONTHS_AM.map((mAm, idx) => {
          const mNum = idx + 1;
          return (
            <option key={mNum} value={mNum}>
              {lang === 'am' ? mAm : ETHIOPIC_MONTHS_EN[idx]}
            </option>
          );
        })}
      </select>

      <select
        aria-label={lang === 'am' ? 'ዓ.ም' : 'EC Year'}
        value={eth.year}
        onChange={(e) => updateParts(Number(e.target.value), eth.month, safeDay)}
        className="w-full border border-slate-300 bg-white px-2 py-2 text-xs font-mono tabular-nums"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y} {lang === 'am' ? 'ዓ.ም' : 'EC'}
          </option>
        ))}
      </select>
    </div>
  );
}
