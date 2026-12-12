import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, UserMinus } from 'lucide-react';
import { Language, OrgJobPosition, OrgUnit, PersonnelRecord } from '../types/erp';
import { t } from '../i18n/translations';
import {
  CandidateRankInput,
  checkBilletAssignmentEligibility,
  checkRankAuthorizedForPosition,
  formatBilletError,
  getBilletOccupants,
  getPositionsForOrgUnit,
} from '../utils/assignmentRules';

interface OrgBilletSelectorProps {
  orgUnits: OrgUnit[];
  orgPositions: OrgJobPosition[];
  personnel: PersonnelRecord[];
  lang: Language;
  unitId: string;
  positionId?: string;
  positionTitleAm?: string;
  excludePersonnelId?: string;
  candidateRank?: CandidateRankInput;
  onChange: (next: {
    unitId: string;
    positionId?: string;
    positionCode?: string;
    positionAm: string;
    positionEn: string;
  }) => void;
  onVacate?: () => void;
}

export function OrgBilletSelector({
  orgUnits,
  orgPositions,
  personnel,
  lang,
  unitId,
  positionId,
  positionTitleAm,
  excludePersonnelId,
  candidateRank,
  onChange,
  onVacate,
}: OrgBilletSelectorProps) {
  const { unitById, childrenMap, level0Units } = useMemo(() => {
    const byId = new Map<string, OrgUnit>();
    const children = new Map<string, OrgUnit[]>();
    for (const u of orgUnits) {
      byId.set(u.id, u);
      if (u.parentId) {
        const arr = children.get(u.parentId) ?? [];
        arr.push(u);
        children.set(u.parentId, arr);
      }
    }
    const roots = orgUnits.filter((u) => u.parentId === null || u.parentId === 'org-hq');
    return { unitById: byId, childrenMap: children, level0Units: roots };
  }, [orgUnits]);

  const selectedUnit = unitById.get(unitId) ?? orgUnits[0];

  const cascadePath = useMemo(() => {
    if (!selectedUnit) return [] as string[];
    const path: string[] = [];
    let curr: OrgUnit | undefined = selectedUnit;
    const visited = new Set<string>();
    while (curr && !visited.has(curr.id)) {
      visited.add(curr.id);
      path.unshift(curr.id);
      if (curr.parentId === null || curr.parentId === 'org-hq') {
        break;
      }
      curr = curr.parentId ? unitById.get(curr.parentId) : undefined;
    }
    return path;
  }, [selectedUnit, unitById]);

  const handleCascadeStepChange = (depth: number, chosenId: string) => {
    let nextUnitId = chosenId;
    if (!chosenId && depth > 0) {
      nextUnitId = cascadePath[depth - 1];
    }
    if (!nextUnitId) return;
    const nextUnit = unitById.get(nextUnitId);
    const nextPositions = getPositionsForOrgUnit(nextUnit, orgPositions);
    if (nextPositions.length > 0) {
      onChange({
        unitId: nextUnitId,
        positionId: undefined,
        positionCode: undefined,
        positionAm: '',
        positionEn: '',
      });
    } else {
      onChange({
        unitId: nextUnitId,
        positionId: undefined,
        positionCode: undefined,
        positionAm: positionTitleAm ?? '',
        positionEn: positionTitleAm ?? '',
      });
    }
  };

  const unitPositions = useMemo(
    () => getPositionsForOrgUnit(selectedUnit, orgPositions),
    [orgPositions, selectedUnit]
  );

  const billetRows = useMemo(() => {
    if (!selectedUnit) return [];
    return unitPositions.map((pos) => {
      const occupants = getBilletOccupants(pos, selectedUnit, personnel, excludePersonnelId);
      const quota = Math.max(0, Number(pos.quota || 0));
      const isFull = occupants.length >= quota;
      const rankCheck = checkRankAuthorizedForPosition(pos, candidateRank);
      return { pos, occupants, quota, isFull, rankCheck };
    });
  }, [candidateRank, excludePersonnelId, personnel, selectedUnit, unitPositions]);

  const eligibility = useMemo(
    () =>
      checkBilletAssignmentEligibility({
        orgUnits,
        orgPositions,
        personnel,
        targetUnitId: selectedUnit?.id ?? unitId,
        targetPositionId: positionId,
        targetPositionTitleAm: positionTitleAm,
        excludePersonnelId,
        requireMosSelectionWhenAvailable: true,
        candidateRank,
      }),
    [
      candidateRank,
      excludePersonnelId,
      orgPositions,
      orgUnits,
      personnel,
      positionId,
      positionTitleAm,
      selectedUnit?.id,
      unitId,
    ]
  );

  const occupiedBilletsSummary = billetRows.filter((b) => b.isFull);

  const stepLabels = [
    t(lang, '1. ዋና መምሪያ / ዕዝ', '1. HQ / Command'),
    t(lang, '2. ኮር / መምሪያ', '2. Corps / Directorate'),
    t(lang, '3. ክፍለ ጦር / ዘርፍ', '3. Division / Branch'),
    t(lang, '4. ሬጅመንት / ብርጌድ', '4. Regiment / Brigade'),
    t(lang, '5. ሻለቃ / ሻምበል / ክፍል', '5. Battalion / Company'),
  ];

  return (
    <div className="border border-slate-200 bg-slate-50/60 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-slate-800">
          {t(
            lang,
            'በአደረጃጀት መሰረት ክፍል እና የስራ መደብ ምርጫ (1. ክፍት ቦታ → 2. የተፈቀደ ማዕረግ)',
            'Organization-Based Billet Assignment (1. Vacant Seat → 2. Authorized Rank)'
          )}
        </div>
        {onVacate && (positionId || (positionTitleAm && positionTitleAm !== 'ከመደብ የተነሳ (ክፍት)')) && (
          <button
            type="button"
            onClick={onVacate}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            <UserMinus className="h-3 w-3" />
            <span>{t(lang, 'አባሉን ከመደቡ አንሳ', 'Vacate Current Billet')}</span>
          </button>
        )}
      </div>

      {/* Cascading Unit Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {[0, 1, 2, 3, 4].map((depth) => {
          const parentAtPrev = depth > 0 ? cascadePath[depth - 1] : undefined;
          const options =
            depth === 0
              ? level0Units
              : parentAtPrev && parentAtPrev !== 'org-hq'
              ? childrenMap.get(parentAtPrev) ?? []
              : [];
          if (options.length === 0) return null;
          const currentVal = cascadePath[depth] ?? '';
          return (
            <div key={depth} className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600">
                {stepLabels[depth] ?? `${depth + 1}. Unit`}
              </label>
              <select
                value={currentVal}
                onChange={(e) => handleCascadeStepChange(depth, e.target.value)}
                className="w-full border border-slate-300 px-2.5 py-2 bg-white text-xs"
              >
                {depth > 0 && (
                  <option value="">
                    {t(lang, '-- በዚህ ደረጃ ላይ ቀጥታ ይመደብ --', '-- Assign directly at parent level --')}
                  </option>
                )}
                {options.map((u) => (
                  <option key={u.id} value={u.id}>
                    [{u.code}] {lang === 'am' ? u.nameAm : u.nameEn}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      {/* Organizational MOS Billet Selector (or fallback command/position title input) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-[11px] font-semibold text-slate-700">
            {unitPositions.length > 0
              ? t(
                  lang,
                  `የአደረጃጀት የስራ መደብ / MOS (${selectedUnit?.code ?? ''}) *`,
                  `Organizational MOS Billet (${selectedUnit?.code ?? ''}) *`
                )
              : t(
                  lang,
                  `የስራ መደብ (${selectedUnit?.code ?? ''}) *`,
                  `Billet / Position Title (${selectedUnit?.code ?? ''}) *`
                )}
          </label>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500">
            {candidateRank && (candidateRank.rankAm || candidateRank.rankCode) && (
              <span>
                {t(lang, 'የአባሉ ማዕረግ:', 'Member Rank:')}{' '}
                <strong className="text-slate-800">
                  {lang === 'am'
                    ? candidateRank.rankAm || candidateRank.rankCode
                    : candidateRank.rankEn || candidateRank.rankAm || candidateRank.rankCode}
                </strong>
              </span>
            )}
            {selectedUnit && (
              <span>
                {t(lang, 'ክፍል ጠቅላላ:', 'Unit Strength:')} {selectedUnit.actualCount}/{selectedUnit.authorizedCount}
              </span>
            )}
          </div>
        </div>

        {unitPositions.length > 0 ? (
          <select
            value={positionId ?? ''}
            onChange={(e) => {
              const pos = unitPositions.find((p) => p.id === e.target.value);
              if (!pos) {
                onChange({
                  unitId: selectedUnit?.id ?? unitId,
                  positionId: undefined,
                  positionCode: undefined,
                  positionAm: '',
                  positionEn: '',
                });
                return;
              }
              onChange({
                unitId: selectedUnit?.id ?? unitId,
                positionId: pos.id,
                positionCode: pos.jobTitleCode,
                positionAm: pos.jobTitleNameAm,
                positionEn: pos.jobTitleNameAm,
              });
            }}
            className="w-full border border-slate-300 px-3 py-2 bg-white text-xs"
          >
            <option value="">
              {t(
                lang,
                '-- ከአደረጃጀቱ ክፍት እና ለማዕረጉ የተፈቀደ የስራ መደብ (MOS) ይምረጡ --',
                '-- Select Vacant & Rank-Authorized MOS Billet --'
              )}
            </option>
            {billetRows.map(({ pos, occupants, quota, isFull, rankCheck }) => {
              const occNames = occupants
                .map((o) => (lang === 'am' ? o.fullNameAm : o.fullNameEn))
                .join(', ');
              let statusSuffix: string;
              if (isFull) {
                statusSuffix =
                  lang === 'am'
                    ? `ተይዟል (${occupants.length}/${quota}) — ${occNames}`
                    : `OCCUPIED (${occupants.length}/${quota}) — ${occNames}`;
              } else if (!rankCheck.authorized) {
                statusSuffix =
                  lang === 'am'
                    ? `ክፍት (${occupants.length}/${quota}) · ማዕረግ አይፈቀድም`
                    : `OPEN (${occupants.length}/${quota}) · RANK MISMATCH`;
              } else {
                statusSuffix =
                  lang === 'am'
                    ? `ክፍት · ማዕረግ ተፈቅዷል (${occupants.length}/${quota})`
                    : `OPEN · RANK OK (${occupants.length}/${quota})`;
              }
              return (
                <option key={pos.id} value={pos.id}>
                  [{pos.jobTitleCode}] {pos.jobTitleNameAm} · {pos.militaryRankFrom}
                  {pos.militaryRankTo !== pos.militaryRankFrom ? `→${pos.militaryRankTo}` : ''} · {statusSuffix}
                </option>
              );
            })}
          </select>
        ) : (
          <input
            value={positionTitleAm ?? ''}
            onChange={(e) =>
              onChange({
                unitId: selectedUnit?.id ?? unitId,
                positionId: undefined,
                positionCode: undefined,
                positionAm: e.target.value,
                positionEn: e.target.value,
              })
            }
            placeholder={t(
              lang,
              'የስራ መደብ ያስገቡ (ምሳሌ፦ የዕዝ አዛዥ / የስራ ክፍል መኮንን)',
              'Enter billet title (e.g. Command Commander / Staff Officer)'
            )}
            className="w-full border border-slate-300 px-3 py-2 bg-white text-xs"
          />
        )}
      </div>

      {/* Show currently occupied single/filled billets in this unit for instant visibility */}
      {occupiedBilletsSummary.length > 0 && (
        <div className="border border-slate-200 bg-white px-3 py-2 space-y-1 text-[11px] text-slate-600">
          <div className="font-semibold text-slate-700">
            {t(
              lang,
              'በዚህ ክፍል ቀድሞ የተያዙ መደቦች (ሰው ሳይነሳ አይመደብም)፦',
              'Currently Occupied Billets in This Unit (Must Vacate Before Reassigning):'
            )}
          </div>
          {occupiedBilletsSummary.map(({ pos, occupants, quota }) => (
            <div key={pos.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-mono text-slate-500 mr-1.5">{pos.jobTitleCode}</span>
                <span className="font-medium text-slate-800">{pos.jobTitleNameAm}</span>
                <span className="text-slate-500 ml-1.5">
                  → {occupants.map((o) => `${o.fullNameAm} (${o.militaryId})`).join('፣ ')}
                </span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-red-700">
                {occupants.length}/{quota}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Live Eligibility / Quota & Rank Blocking Feedback */}
      {!eligibility.allowed ? (
        <div className="border border-red-300 bg-red-50 px-3 py-2 text-[11px] text-red-800 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
          <span>{formatBilletError(eligibility, lang)}</span>
        </div>
      ) : (
        (positionId || unitPositions.length === 0) && (
          <div className="border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>
              {eligibility.position
                ? t(
                    lang,
                    `ክፍት ቦታ ተረጋግጧል (${eligibility.occupiedCount}/${eligibility.quota}) እና ማዕረጉም (${eligibility.allowedRankRange ?? ''}) ለ«${eligibility.position.jobTitleNameAm}» የተፈቀደ ነው።`,
                    `Vacant seat verified (${eligibility.occupiedCount}/${eligibility.quota}) and member rank is authorized (${eligibility.allowedRankRange ?? ''}) for "${eligibility.position.jobTitleNameAm}".`
                  )
                : t(
                    lang,
                    `በ«${selectedUnit?.nameAm ?? ''}» ምደባ ይፈቀዳል (${selectedUnit?.actualCount ?? 0}/${selectedUnit?.authorizedCount ?? 0})`,
                    `Assignment eligible in "${selectedUnit?.nameEn ?? ''}" (${selectedUnit?.actualCount ?? 0}/${selectedUnit?.authorizedCount ?? 0})`
                  )}
            </span>
          </div>
        )
      )}
    </div>
  );
}
