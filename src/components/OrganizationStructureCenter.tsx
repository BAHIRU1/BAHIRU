import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  GitFork,
  Layers,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useERP } from '../context/ERPContext';
import { t } from '../i18n/translations';
import { OrgJobPosition, OrgUnit } from '../types/erp';
import { ModuleHeader, StatusText } from './UIPrimitives';
import { ReportExportToolbar } from './ReportExportToolbar';
import { ReportTableData } from '../utils/reportExport';
import {
  checkRankAuthorizedForPosition,
  getBilletOccupants,
  isActiveAssignee,
} from '../utils/assignmentRules';

type OrgTab = 'mosTree' | 'visualChart' | 'establishment';
type TreeScope = 'central124' | 'corps103' | 'allEndf';
type OwnerFilter = 'ALL' | 'ወታደር' | 'ሲቪል/ወታ';

const LEVEL_LABELS_AM: Record<OrgUnit['level'], string> = {
  Directorate: 'ጠቅላይ መምሪያ / ዳይሬክቶሬት',
  Command: 'ዕዝ',
  Division: 'ኮር / ምክትል አዛዥ / ክፍለ ጦር',
  Brigade: 'መምሪያ / ሬጅመንት / ብርጌድ',
  Battalion: 'ንዑስ ክፍል / ሻምበል / ሻለቃ',
};

export function OrganizationStructureCenter() {
  const {
    state,
    lang,
    createOrgUnit,
    updateOrgUnit,
    deleteOrgUnit,
    createOrgPosition,
    updateOrgPosition,
    deleteOrgPosition,
    updatePersonnelRecord,
    vacatePersonnelBillet,
    showToast,
  } = useERP();

  const positions = state.orgPositions ?? [];

  const [activeTab, setActiveTab] = useState<OrgTab>('mosTree');
  const [treeScope, setTreeScope] = useState<TreeScope>('allEndf');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('org-hq');
  const [includeSubUnits, setIncludeSubUnits] = useState<boolean>(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'org-hq': true,
    'org-central': true,
  });

  // Filters for MOS positions table
  const [searchQuery, setSearchQuery] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('ALL');

  // Unit CRUD forms
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [editingUnit, setEditingUnit] = useState<OrgUnit | null>(null);
  const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState<string | null>(null);

  const [unitLevel, setUnitLevel] = useState<OrgUnit['level']>('Brigade');
  const [unitParentId, setUnitParentId] = useState<string>('org-central');
  const [unitCode, setUnitCode] = useState('');
  const [unitNameAm, setUnitNameAm] = useState('');
  const [unitCommanderAm, setUnitCommanderAm] = useState('');
  const [unitLocationAm, setUnitLocationAm] = useState('');
  const [unitAuthorized, setUnitAuthorized] = useState(1);
  const [unitActual, setUnitActual] = useState(1);

  // MOS Position CRUD forms
  const [showPosForm, setShowPosForm] = useState(false);
  const [editingPos, setEditingPos] = useState<OrgJobPosition | null>(null);
  const [confirmDeletePosId, setConfirmDeletePosId] = useState<string | null>(null);

  const [posStructCode, setPosStructCode] = useState('124');
  const [posCascadePath, setPosCascadePath] = useState<string[]>(['org-central']);
  const [unitCascadePath, setUnitCascadePath] = useState<string[]>(['org-central']);
  const [posJobCode, setPosJobCode] = useState('');
  const [posJobTitle, setPosJobTitle] = useState('');
  const [posParentCode, setPosParentCode] = useState('');
  const [posParentJob, setPosParentJob] = useState('');
  const [posRankFrom, setPosRankFrom] = useState('መቶ አለቃ');
  const [posRankTo, setPosRankTo] = useState('ሻምበል');
  const [posQuota, setPosQuota] = useState(1);
  const [posOwner, setPosOwner] = useState<OrgJobPosition['jobOwner']>('ወታደር');

  // Quick Billet Assignment state
  const [assignModalPos, setAssignModalPos] = useState<OrgJobPosition | null>(null);
  const [assignMemberId, setAssignMemberId] = useState<string>('');
  const [assignError, setAssignError] = useState<string | null>(null);

  // Build parent->children map from orgUnits
  const childrenMap = useMemo(() => {
    const map = new Map<string | null, OrgUnit[]>();
    for (const u of state.orgUnits) {
      const key = u.parentId ?? null;
      const arr = map.get(key) ?? [];
      arr.push(u);
      map.set(key, arr);
    }
    return map;
  }, [state.orgUnits]);

  const { unitById, unitByCode } = useMemo(() => {
    const byId = new Map<string, OrgUnit>();
    const byCode = new Map<string, OrgUnit>();
    for (const u of state.orgUnits) {
      byId.set(u.id, u);
      byCode.set(u.code, u);
    }
    return { unitById: byId, unitByCode: byCode };
  }, [state.orgUnits]);

  // Helper: collect unit + all descendant unit IDs and codes
  const getSubtreeUnitIds = (rootId: string): Set<string> => {
    const result = new Set<string>();
    const stack = [rootId];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (result.has(curr)) continue;
      result.add(curr);
      for (const child of childrenMap.get(curr) ?? []) {
        stack.push(child.id);
      }
    }
    return result;
  };

  const selectedUnit = unitById.get(selectedUnitId) ?? unitById.get('org-central') ?? state.orgUnits[0];

  const selectedScopeCodes = useMemo(() => {
    if (!selectedUnit) return new Set<string>();
    if (!includeSubUnits) return new Set([selectedUnit.code]);
    const ids = getSubtreeUnitIds(selectedUnit.id);
    const codes = new Set<string>();
    for (const id of ids) {
      const u = unitById.get(id);
      if (u) codes.add(u.code);
    }
    return codes;
  }, [selectedUnit, includeSubUnits, childrenMap, unitById]);

  // Direct and subtree MOS stats per structureCode / unitId
  const directPosStatsByCode = useMemo(() => {
    const map = new Map<string, { lines: number; quota: number; militaryQuota: number; civilMilQuota: number }>();
    for (const p of positions) {
      const prev = map.get(p.structureCode) ?? { lines: 0, quota: 0, militaryQuota: 0, civilMilQuota: 0 };
      const q = Number(p.quota || 0);
      map.set(p.structureCode, {
        lines: prev.lines + 1,
        quota: prev.quota + q,
        militaryQuota: prev.militaryQuota + (p.jobOwner === 'ወታደር' ? q : 0),
        civilMilQuota: prev.civilMilQuota + (p.jobOwner !== 'ወታደር' ? q : 0),
      });
    }
    return map;
  }, [positions]);

  const getSubtreeMosStats = (unitId: string) => {
    const ids = getSubtreeUnitIds(unitId);
    let lines = 0;
    let quota = 0;
    let militaryQuota = 0;
    let civilMilQuota = 0;
    const seenCodes = new Set<string>();
    for (const id of ids) {
      const u = unitById.get(id);
      if (!u || seenCodes.has(u.code)) continue;
      seenCodes.add(u.code);
      const st = directPosStatsByCode.get(u.code);
      if (st) {
        lines += st.lines;
        quota += st.quota;
        militaryQuota += st.militaryQuota;
        civilMilQuota += st.civilMilQuota;
      }
    }
    return { lines, quota, militaryQuota, civilMilQuota };
  };

  // Filtered MOS positions for the active unit + search/owner filters
  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positions.filter((p) => {
      if (selectedScopeCodes.size > 0 && !selectedScopeCodes.has(p.structureCode)) {
        return false;
      }
      if (ownerFilter !== 'ALL' && p.jobOwner !== ownerFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.structureCode.toLowerCase().includes(q) ||
        p.structureNameAm.toLowerCase().includes(q) ||
        p.jobTitleCode.toLowerCase().includes(q) ||
        p.jobTitleNameAm.toLowerCase().includes(q) ||
        p.parentJobCode.toLowerCase().includes(q) ||
        p.parentJobNameAm.toLowerCase().includes(q) ||
        p.militaryRankFrom.toLowerCase().includes(q) ||
        p.militaryRankTo.toLowerCase().includes(q)
      );
    });
  }, [positions, selectedScopeCodes, ownerFilter, searchQuery]);

  const filteredSummary = useMemo(() => {
    let totalQuota = 0;
    let milQuota = 0;
    let civMilQuota = 0;
    for (const p of filteredPositions) {
      const q = Number(p.quota || 0);
      totalQuota += q;
      if (p.jobOwner === 'ወታደር') milQuota += q;
      else civMilQuota += q;
    }
    return { totalLines: filteredPositions.length, totalQuota, milQuota, civMilQuota };
  }, [filteredPositions]);

  // Scoped unit sets for Central Command 124 and 103rd Corps (12413)
  const central124UnitIds = useMemo(() => getSubtreeUnitIds('org-central'), [childrenMap]);
  const corps103UnitIds = useMemo(() => getSubtreeUnitIds('org-12413'), [childrenMap]);

  const activePersonnelByUnitId = useMemo(() => {
    const map = new Map<string, number>();
    for (const member of state.personnel) {
      if (member.status === 'Retired' || member.status === 'Discharged') continue;
      map.set(member.unitId, (map.get(member.unitId) ?? 0) + 1);
    }
    return map;
  }, [state.personnel]);

  const getUnitEffectiveCounts = (u: OrgUnit) => {
    const directStats = directPosStatsByCode.get(u.code);
    const subtreeStats = getSubtreeMosStats(u.id);
    const inCentral = central124UnitIds.has(u.id);
    const hasChildren = (childrenMap.get(u.id) ?? []).length > 0;

    const authorized =
      subtreeStats.quota > 0
        ? subtreeStats.quota
        : u.authorizedCount;

    let actual = u.actualCount;
    if (inCentral || u.id === 'org-hq' || subtreeStats.quota > 0) {
      const subtreeIds = getSubtreeUnitIds(u.id);
      let count = 0;
      for (const id of subtreeIds) {
        count += activePersonnelByUnitId.get(id) ?? 0;
      }
      actual = count;
    }

    return {
      lines: subtreeStats.lines,
      directLines: directStats?.lines ?? 0,
      directQuota: directStats?.quota ?? 0,
      authorized,
      actual,
      variance: actual - authorized,
      hasChildren,
    };
  };

  const visibleUnitsForEstablishment = useMemo(() => {
    if (treeScope === 'allEndf') return state.orgUnits;
    if (treeScope === 'corps103') return state.orgUnits.filter((u) => corps103UnitIds.has(u.id));
    return state.orgUnits.filter((u) => central124UnitIds.has(u.id));
  }, [state.orgUnits, treeScope, central124UnitIds, corps103UnitIds]);

  // Build path from Command level down to a given unit ID (excluding top GHQ root 'org-hq')
  const getCommandCascadePath = (targetUnitId: string): string[] => {
    const chain: string[] = [];
    let curr = unitById.get(targetUnitId);
    let guard = 0;
    while (curr && guard < 10) {
      if (curr.id !== 'org-hq') {
        chain.unshift(curr.id);
      }
      curr = curr.parentId ? unitById.get(curr.parentId) : undefined;
      guard += 1;
    }
    return chain.length > 0 ? chain : ['org-central'];
  };

  // Top-level commands available at step 0 of cascading selector
  const topLevelCommands = useMemo(() => {
    const hqChildren = childrenMap.get('org-hq') ?? [];
    if (hqChildren.length > 0) return hqChildren;
    return childrenMap.get(null) ?? [];
  }, [childrenMap]);

  const handlePosCascadeSelect = (depth: number, unitId: string) => {
    if (!unitId) {
      const sliced = posCascadePath.slice(0, depth);
      setPosCascadePath(sliced);
      const deepestId = sliced[sliced.length - 1];
      const deepestUnit = deepestId ? unitById.get(deepestId) : undefined;
      if (deepestUnit) setPosStructCode(deepestUnit.code);
      return;
    }
    const nextPath = [...posCascadePath.slice(0, depth), unitId];
    setPosCascadePath(nextPath);
    const chosen = unitById.get(unitId);
    if (chosen) {
      setPosStructCode(chosen.code);
      setExpandedIds((prev) => ({ ...prev, [chosen.id]: true }));
    }
  };

  const handleUnitCascadeSelect = (depth: number, unitId: string) => {
    if (!unitId) {
      const sliced = unitCascadePath.slice(0, depth);
      setUnitCascadePath(sliced);
      setUnitParentId(sliced[sliced.length - 1] ?? 'org-hq');
      return;
    }
    const nextPath = [...unitCascadePath.slice(0, depth), unitId];
    setUnitCascadePath(nextPath);
    setUnitParentId(unitId);
    const chosen = unitById.get(unitId);
    if (chosen) {
      setUnitCode(`${chosen.code}01`);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectUnit = (unit: OrgUnit) => {
    setSelectedUnitId(unit.id);
    setPosStructCode(unit.code);
    setPosCascadePath(getCommandCascadePath(unit.id));
    setExpandedIds((prev) => ({ ...prev, [unit.id]: true }));
  };

  const openAddChildUnit = (parent: OrgUnit) => {
    setUnitParentId(parent.id);
    setUnitCascadePath(getCommandCascadePath(parent.id));
    const nextLevel: OrgUnit['level'] =
      parent.level === 'Directorate'
        ? 'Command'
        : parent.level === 'Command'
        ? 'Division'
        : parent.level === 'Division'
        ? 'Brigade'
        : 'Battalion';
    setUnitLevel(nextLevel);
    setUnitCode(`${parent.code}01`);
    setUnitAuthorized(1);
    setUnitActual(0);
    setShowUnitForm(true);
  };

  const openAddPosition = () => {
    if (selectedUnit) {
      setPosStructCode(selectedUnit.code);
      setPosCascadePath(getCommandCascadePath(selectedUnit.id));
    }
    setShowPosForm((v) => !v);
  };

  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitCode.trim() || !unitNameAm.trim()) return;
    createOrgUnit({
      parentId: unitParentId,
      level: unitLevel,
      nameAm: unitNameAm.trim(),
      nameEn: unitNameAm.trim(),
      code: unitCode.trim(),
      commanderAm: unitCommanderAm.trim() || '—',
      commanderEn: unitCommanderAm.trim() || '—',
      locationAm: unitLocationAm.trim() || 'አዲስ አበባ / ቢሾፍቱ',
      locationEn: unitLocationAm.trim() || 'Addis Ababa / Bishoftu',
      authorizedCount: Number(unitAuthorized) || 0,
      actualCount: Number(unitActual) || 0,
      lastChangeDate: new Date().toISOString().slice(0, 10),
      lastChangeNoteAm: 'አዲስ የአደረጃጀት ክፍል ተፈጠረ',
      lastChangeNoteEn: 'New organizational unit established',
    });
    setUnitCode('');
    setUnitNameAm('');
    setUnitCommanderAm('');
    setUnitLocationAm('');
    setShowUnitForm(false);
  };

  const handleSaveEditUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    updateOrgUnit(editingUnit.id, {
      ...editingUnit,
      lastChangeDate: new Date().toISOString().slice(0, 10),
      lastChangeNoteAm: 'የመዋቅር እና መደብ መረጃ ተስተካከለ',
      lastChangeNoteEn: 'Unit structure & establishment updated',
    });
    setEditingUnit(null);
  };

  const handleCreatePosition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!posStructCode.trim() || !posJobCode.trim() || !posJobTitle.trim()) return;
    const matchedUnit = state.orgUnits.find((u) => u.code === posStructCode.trim());
    createOrgPosition({
      structureCode: posStructCode.trim(),
      structureNameAm: matchedUnit?.nameAm ?? selectedUnit?.nameAm ?? 'ማዕከላዊ ዕዝ',
      jobTitleCode: posJobCode.trim(),
      jobTitleNameAm: posJobTitle.trim(),
      parentJobCode: posParentCode.trim() || '—',
      parentJobNameAm: posParentJob.trim() || '—',
      militaryRankFrom: posRankFrom.trim() || 'መሰ/ወታደር',
      militaryRankTo: posRankTo.trim() || posRankFrom.trim() || 'መሰ/ወታደር',
      quota: Math.max(1, Number(posQuota) || 1),
      jobOwner: posOwner,
    });
    setPosJobCode('');
    setPosJobTitle('');
    setPosParentCode('');
    setPosParentJob('');
    setPosQuota(1);
    setShowPosForm(false);
  };

  const handleSaveEditPos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPos) return;
    updateOrgPosition(editingPos.id, editingPos);
    setEditingPos(null);
  };

  // Breadcrumb chain for selected unit
  const breadcrumbChain = useMemo(() => {
    const chain: OrgUnit[] = [];
    let curr: OrgUnit | undefined = selectedUnit;
    let guard = 0;
    while (curr && guard < 10) {
      chain.unshift(curr);
      curr = curr.parentId ? unitById.get(curr.parentId) : undefined;
      guard += 1;
    }
    return chain;
  }, [selectedUnit, unitById]);

  // Export report adapts to the active tab
  const activeExportReport: ReportTableData =
    activeTab === 'establishment'
      ? {
          filePrefix: 'ENDF-Organization-Establishment',
          titleAm: 'የአደረጃጀት እና የስራ መደብ ሪፖርት',
          titleEn: 'Organization Hierarchy & Establishment Report',
          headers: [
            t(lang, 'ኮድ', 'Code'),
            t(lang, 'ክፍል', 'Unit'),
            t(lang, 'ደረጃ', 'Level'),
            t(lang, 'አዛዥ', 'Commander'),
            t(lang, 'የተፈቀደ', 'Authorized'),
            t(lang, 'የተመደበ', 'Actual'),
            t(lang, 'ልዩነት', 'Variance'),
          ],
          rows: visibleUnitsForEstablishment.map((u) => {
            const counts = getUnitEffectiveCounts(u);
            return [
              u.code,
              lang === 'am' ? u.nameAm : u.nameEn,
              lang === 'am' ? LEVEL_LABELS_AM[u.level] : u.level,
              lang === 'am' ? u.commanderAm : u.commanderEn,
              counts.authorized,
              counts.actual,
              counts.variance,
            ];
          }),
        }
      : {
          filePrefix: `ENDF-Org-MOS-${selectedUnit?.code ?? '124'}`,
          titleAm: `የአደረጃጀት መዋቅር እና MOS የስራ መደቦች ሪፖርት — ${selectedUnit?.nameAm ?? 'ማዕከላዊ ዕዝ'}`,
          titleEn: `MOS Organization Structure & Posts — ${selectedUnit?.nameEn ?? 'Central Command (124)'}`,
          subtitleAm: `መዋቅር ኮድ: ${selectedUnit?.code ?? '124'} | የስራ መደቦች: ${filteredSummary.totalLines} | ጠቅላላ ኮታ: ${filteredSummary.totalQuota}`,
          subtitleEn: `Code: ${selectedUnit?.code ?? '124'} | MOS Lines: ${filteredSummary.totalLines} | Total Quota: ${filteredSummary.totalQuota}`,
          headers: [
            t(lang, 'መዋቅር ኮድ', 'Structure Code'),
            t(lang, 'የመዋቅር ክፍል ስም', 'Organizational Structure Name'),
            t(lang, 'የስራ መደብ ኮድ', 'Job Title Code'),
            t(lang, 'የስራ መደብ መጠሪያ', 'Job Title Name'),
            t(lang, 'ተጠሪ ኮድ', 'Parent Code'),
            t(lang, 'ተጠሪ የስራ መደብ', 'Parent Job'),
            t(lang, 'ማዕረግ (ከ)', 'Military Rank (From)'),
            t(lang, 'ማዕረግ (እስከ)', 'Military Rank (To)'),
            t(lang, 'ኮታ', 'Quota'),
            t(lang, 'ባለቤትነት', 'JOB_OWNER'),
          ],
          rows: filteredPositions.map((p) => [
            p.structureCode,
            p.structureNameAm,
            p.jobTitleCode,
            p.jobTitleNameAm,
            p.parentJobCode,
            p.parentJobNameAm,
            p.militaryRankFrom,
            p.militaryRankTo,
            p.quota,
            p.jobOwner,
          ]),
        };

  // Recursive Tree Node renderer
  const renderTreeNode = (unit: OrgUnit, depth: number) => {
    const children = childrenMap.get(unit.id) ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = expandedIds[unit.id] ?? depth < 2;
    const isSelected = selectedUnit?.id === unit.id;
    const stats = getSubtreeMosStats(unit.id);

    return (
      <div key={unit.id}>
        <div
          className={`flex items-center justify-between gap-2 px-2.5 py-2 border-b border-slate-100 cursor-pointer transition-colors ${
            isSelected ? 'bg-[#1B4332]/10 text-slate-900' : 'hover:bg-slate-50 text-slate-800'
          }`}
          style={{ paddingLeft: `${10 + depth * 14}px` }}
          onClick={() => selectUnit(unit)}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(unit.id);
                }}
                className="p-0.5 text-slate-500 hover:text-slate-900 shrink-0"
                aria-label="Toggle children"
              >
                {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <Building2 className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-[#1B4332]' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-[#1B4332] tabular-nums shrink-0">
                  {unit.code}
                </span>
                <span className={`text-xs truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                  {lang === 'am' ? unit.nameAm : unit.nameEn}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums text-slate-500">
            <span>{stats.quota > 0 ? stats.quota : unit.authorizedCount}</span>
          </div>
        </div>
        {hasChildren && isExpanded && (
          <div>{children.map((child) => renderTreeNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  // Visual Org Chart root selector adapts to active scope (All ENDF, 124 Command, or 103rd Corps)
  const visualRootUnit =
    treeScope === 'corps103'
      ? unitById.get('org-12413') ?? unitById.get('org-central')
      : treeScope === 'allEndf'
      ? unitById.get('org-hq') ?? unitById.get('org-central')
      : unitById.get('org-central');
  const level2Units = visualRootUnit ? childrenMap.get(visualRootUnit.id) ?? [] : [];

  return (
    <div className="space-y-6">
      <ModuleHeader
        moduleNum="02"
        titleAm="የአደረጃጀት መዋቅር እና የMOS የስራ መደቦች አስተዳደር"
        titleEn="Organization Structure & MOS Post Establishment"
        subtitleAm="በዕዝ መዋቅር ኮድ (124)፣ በMOS የስራ መደብ ኮድ፣ በማዕረግ (ከ–እስከ)፣ በኮታ እና በወታደር/ሲቪል-ወታ ባለቤትነት የተዋቀረ ሙሉ CRUD እና ኦርጋናይዜሽን ቻርት።"
        subtitleEn="Hierarchical command structure (124), MOS job title codes, rank brackets, post quotas, visual org chart, and full CRUD."
        lang={lang}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ReportExportToolbar report={activeExportReport} lang={lang} onExported={showToast} />
            <button
              type="button"
              onClick={() => {
                if (selectedUnit) setUnitParentId(selectedUnit.id);
                setShowUnitForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ መዋቅር ክፍል', 'Add Org Unit')}</span>
            </button>
            <button
              type="button"
              onClick={openAddPosition}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'አዲስ የስራ መደብ (MOS)', 'Add MOS Position')}</span>
            </button>
          </div>
        }
      />

      {/* Segmented Navigation Tabs + Scope Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100">
          <button
            type="button"
            onClick={() => setActiveTab('mosTree')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'mosTree' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t(lang, 'መዋቅር እና MOS የስራ መደቦች', 'Structure Tree & MOS Posts')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('visualChart')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'visualChart' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>{t(lang, 'የኦርጋናዜሽን ቻርት (Visual Tree)', 'Visual Org Chart')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('establishment')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'establishment' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>{t(lang, 'የክፍሎች ኮታ ሰንጠረዥ', 'Units Establishment Table')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100">
          <button
            type="button"
            onClick={() => {
              setTreeScope('central124');
              setSelectedUnitId('org-central');
            }}
            className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              treeScope === 'central124' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, '124 ማዕከላዊ ዕዝ', '124 Central Command')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTreeScope('corps103');
              setSelectedUnitId('org-12413');
            }}
            className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              treeScope === 'corps103' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, '12413 · 103ኛ ኮር', '12413 · 103rd Corps')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTreeScope('allEndf');
              setSelectedUnitId('org-hq');
            }}
            className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              treeScope === 'allEndf' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t(lang, 'ሁሉም የመከላከያ ክፍሎች', 'All ENDF Commands')}
          </button>
        </div>
      </div>

      {/* 4-Column Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'መዋቅራዊ ክፍሎች', 'Organizational Units')}</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {visibleUnitsForEstablishment.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {treeScope === 'corps103'
              ? '12413 · 103ኛ ኮር ተዋረድ'
              : treeScope === 'central124'
              ? '124 ማዕከላዊ ዕዝ ተዋረድ'
              : t(lang, 'ጠቅላላ መምሪያና ዕዞች', 'GHQ & Commands')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'የMOS ስራ መደብ መስመሮች', 'MOS Job Lines (View)')}</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {filteredSummary.totalLines}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {t(lang, `ጠቅላላ የተመዘገበ: ${positions.length}`, `Total catalog: ${positions.length}`)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'ጠቅላላ የተፈቀደ ኮታ (Quota)', 'Authorized Quota (View)')}</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-[#1B4332]">
            {filteredSummary.totalQuota}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate">
            {selectedUnit ? `${selectedUnit.code} · ${lang === 'am' ? selectedUnit.nameAm : selectedUnit.nameEn}` : '—'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">{t(lang, 'የመደብ ባለቤትነት (ወታደር / ሲቪል-ወታ)', 'Job Owner Quota Split')}</div>
          <div className="mt-1.5 flex items-baseline gap-3 font-mono tabular-nums">
            <div>
              <span className="text-xl font-semibold text-slate-900">{filteredSummary.milQuota}</span>
              <span className="ml-1 text-[11px] text-slate-600">{t(lang, 'ወታደር', 'Mil.')}</span>
            </div>
            <span className="text-slate-300">/</span>
            <div>
              <span className="text-xl font-semibold text-slate-900">{filteredSummary.civMilQuota}</span>
              <span className="ml-1 text-[11px] text-slate-600">{t(lang, 'ሲቪል/ወታ', 'Civ/Mil')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Organizational Unit Form */}
      {showUnitForm && (
        <form onSubmit={handleCreateUnit} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="text-sm font-semibold text-slate-900">
            {t(lang, 'አዲስ የሰራዊት መዋቅር ክፍል መፍጠሪያ', 'Create New Organizational Unit')}
          </div>

          {/* Cascading Parent Hierarchy Selector */}
          <div className="border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="text-xs font-medium text-slate-700">
              {t(
                lang,
                'ተጠሪ የሆነበትን የበላይ ክፍል በተዋረድ ይምረጡ (ዕዝ → ኮር → ክፍለ ጦር → ሬጅመንት)',
                'Select Parent Unit Step-by-Step (Command → Corps → Division → Regiment)'
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {[0, 1, 2, 3, 4].map((depth) => {
                const options =
                  depth === 0
                    ? topLevelCommands
                    : unitCascadePath[depth - 1]
                    ? childrenMap.get(unitCascadePath[depth - 1]) ?? []
                    : [];
                if (options.length === 0) return null;
                const stepLabels = [
                  t(lang, '1. ዕዝ (Command)', '1. Command'),
                  t(lang, '2. ኮር / ዳይሬክቶሬት', '2. Corps / Directorate'),
                  t(lang, '3. ክፍለ ጦር / መምሪያ', '3. Division / Branch'),
                  t(lang, '4. ሬጅመንት / ንዑስ ክፍል', '4. Regiment / Unit'),
                  t(lang, '5. ሻምበል / መቶ / ንዑስ ክፍል', '5. Company / Platoon'),
                ];
                return (
                  <div key={depth} className="space-y-1">
                    <label className="block text-[11px] text-slate-500">{stepLabels[depth]}</label>
                    <select
                      value={unitCascadePath[depth] ?? ''}
                      onChange={(e) => handleUnitCascadeSelect(depth, e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-2 bg-white text-xs"
                    >
                      <option value="">
                        {depth === 0
                          ? t(lang, '-- ዋና መምሪያ (DHR-001) ስር --', '-- Under GHQ (DHR-001) --')
                          : t(lang, '-- በዚህ ደረጃ ስር ይፈጠር --', '-- Create directly under above --')}
                      </option>
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.code} · {lang === 'am' ? opt.nameAm : opt.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
              placeholder={t(lang, 'የመዋቅር ኮድ * (ምሳሌ 1241304)', 'Structure Code * (e.g. 1241304)')}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={unitNameAm}
              onChange={(e) => setUnitNameAm(e.target.value)}
              placeholder={t(lang, 'የመዋቅር ክፍል ስም *', 'Structure Name *')}
              className="border border-slate-300 px-3 py-2"
            />
            <select
              value={unitLevel}
              onChange={(e) => setUnitLevel(e.target.value as OrgUnit['level'])}
              className="border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="Command">Command (ዕዝ)</option>
              <option value="Directorate">Directorate (መምሪያ / ጽ/ቤት)</option>
              <option value="Division">Division / Corps (ኮር / ክፍለ ጦር)</option>
              <option value="Brigade">Brigade / Regiment (ሬጅመንት / ብርጌድ)</option>
              <option value="Battalion">Battalion / Company (ሻለቃ / ሻምበል)</option>
            </select>
            <input
              value={unitCommanderAm}
              onChange={(e) => setUnitCommanderAm(e.target.value)}
              placeholder={t(lang, 'አዛዥ / ኃላፊ', 'Commander / Chief')}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={unitLocationAm}
              onChange={(e) => setUnitLocationAm(e.target.value)}
              placeholder={t(lang, 'ቦታ', 'Location')}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={unitAuthorized}
              onChange={(e) => setUnitAuthorized(Number(e.target.value))}
              placeholder={t(lang, 'የተፈቀደ ኮታ', 'Authorized')}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="number"
              value={unitActual}
              onChange={(e) => setUnitActual(Number(e.target.value))}
              placeholder={t(lang, 'የተመደበ', 'Actual')}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowUnitForm(false)} className="px-3 py-1.5 text-xs border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs bg-[#1B4332] text-white">
              {t(lang, 'ፍጠር', 'Create Unit')}
            </button>
          </div>
        </form>
      )}

      {editingUnit && (
        <form onSubmit={handleSaveEditUnit} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="text-sm font-semibold text-slate-900">
            {t(lang, `መዋቅር ማስተካከያ: ${editingUnit.code}`, `Edit Unit: ${editingUnit.code}`)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              value={editingUnit.code}
              onChange={(e) => setEditingUnit({ ...editingUnit, code: e.target.value })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={editingUnit.nameAm}
              onChange={(e) => setEditingUnit({ ...editingUnit, nameAm: e.target.value, nameEn: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={editingUnit.commanderAm}
              onChange={(e) => setEditingUnit({ ...editingUnit, commanderAm: e.target.value, commanderEn: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={editingUnit.locationAm}
              onChange={(e) => setEditingUnit({ ...editingUnit, locationAm: e.target.value, locationEn: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              value={editingUnit.authorizedCount}
              onChange={(e) => setEditingUnit({ ...editingUnit, authorizedCount: Number(e.target.value) })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="number"
              value={editingUnit.actualCount}
              onChange={(e) => setEditingUnit({ ...editingUnit, actualCount: Number(e.target.value) })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingUnit(null)} className="px-3 py-1.5 text-xs border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs bg-[#1B4332] text-white">
              {t(lang, 'አስቀምጥ', 'Save')}
            </button>
          </div>
        </form>
      )}

      {/* Create / Edit MOS Job Position Form */}
      {showPosForm && (
        <form onSubmit={handleCreatePosition} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900">
              {t(lang, 'አዲስ የMOS የስራ መደብ መጨመሪያ', 'Add New MOS Job Position')}
            </div>
            <div className="text-xs text-slate-600">
              {t(lang, 'የተመረጠ መዋቅር ኮድ:', 'Selected Structure Code:')}{' '}
              <span className="font-mono font-semibold text-[#1B4332]">{posStructCode}</span>
            </div>
          </div>

          {/* Step-by-Step Cascading Hierarchy Selector: Command -> Corps -> Division -> Regiment -> Sub-Unit */}
          <div className="border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="text-xs font-medium text-slate-700">
              {t(
                lang,
                'መዋቅር በተዋረድ ይምረጡ — ዕዝ ሲነካ ኮር፣ ኮር ሲነካ ክፍለ ጦር፣ ክፍለ ጦር ሲነካ ሬጅመንት ይታያል',
                'Drill-Down Structure Selector — Command → Corps → Division → Regiment → Sub-Unit'
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {[0, 1, 2, 3, 4, 5].map((depth) => {
                const options =
                  depth === 0
                    ? topLevelCommands
                    : posCascadePath[depth - 1]
                    ? childrenMap.get(posCascadePath[depth - 1]) ?? []
                    : [];
                if (options.length === 0) return null;
                const stepLabels = [
                  t(lang, '1. ዕዝ (Command)', '1. Command'),
                  t(lang, '2. ኮር / ምክትል አዛዥ / ዳይሬክቶሬት', '2. Corps / Directorate'),
                  t(lang, '3. ክፍለ ጦር / መምሪያ', '3. Division / Branch'),
                  t(lang, '4. ሬጅመንት / ሎጂስቲክስ / ባትሪ', '4. Regiment / Battalion'),
                  t(lang, '5. ሻምበል / ንዑስ ክፍል', '5. Company / Sub-Unit'),
                  t(lang, '6. መቶ / ጓድ / ንዑስ ክፍል', '6. Platoon / Squad'),
                ];
                return (
                  <div key={depth} className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-600">{stepLabels[depth]}</label>
                    <select
                      value={posCascadePath[depth] ?? ''}
                      onChange={(e) => handlePosCascadeSelect(depth, e.target.value)}
                      className="w-full border border-slate-300 px-2.5 py-2 bg-white text-xs"
                    >
                      {depth > 0 && (
                        <option value="">
                          {t(lang, '-- በዚህ ደረጃ ይመደብ --', '-- Assign at above level --')}
                        </option>
                      )}
                      {options.map((opt) => {
                        const childCount = (childrenMap.get(opt.id) ?? []).length;
                        return (
                          <option key={opt.id} value={opt.id}>
                            {opt.code} · {lang === 'am' ? opt.nameAm : opt.nameEn}
                            {childCount > 0 ? ` (${childCount})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })}
            </div>
            {posCascadePath.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-600">
                <span>{t(lang, 'የተመረጠ መንገድ:', 'Selected Path:')}</span>
                {posCascadePath.map((id, idx) => {
                  const u = unitById.get(id);
                  if (!u) return null;
                  return (
                    <React.Fragment key={id}>
                      {idx > 0 && <span aria-hidden="true">→</span>}
                      <span className={idx === posCascadePath.length - 1 ? 'font-semibold text-[#1B4332]' : ''}>
                        <span className="font-mono">{u.code}</span> {lang === 'am' ? u.nameAm : u.nameEn}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              value={posJobCode}
              onChange={(e) => setPosJobCode(e.target.value)}
              placeholder={t(lang, 'የስራ መደብ ኮድ (MOS) *', 'Job Title Code *')}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={posJobTitle}
              onChange={(e) => setPosJobTitle(e.target.value)}
              placeholder={t(lang, 'የስራ መደብ መጠሪያ *', 'Job Title Name *')}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={posParentCode}
              onChange={(e) => setPosParentCode(e.target.value)}
              placeholder={t(lang, 'ተጠሪ ኮድ (Parent Code)', 'Parent Job Code')}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={posParentJob}
              onChange={(e) => setPosParentJob(e.target.value)}
              placeholder={t(lang, 'ተጠሪ የስራ መደብ (Parent Job)', 'Parent Job Name')}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={posRankFrom}
              onChange={(e) => setPosRankFrom(e.target.value)}
              placeholder={t(lang, 'ማዕረግ (ከ)', 'Military Rank (From)')}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={posRankTo}
              onChange={(e) => setPosRankTo(e.target.value)}
              placeholder={t(lang, 'ማዕረግ (እስከ)', 'Military Rank (To)')}
              className="border border-slate-300 px-3 py-2"
            />
            <div className="flex gap-2 lg:col-span-2">
              <input
                type="number"
                min={1}
                value={posQuota}
                onChange={(e) => setPosQuota(Number(e.target.value))}
                placeholder={t(lang, 'ኮታ', 'Quota')}
                className="w-28 border border-slate-300 px-3 py-2 font-mono"
              />
              <select
                value={posOwner}
                onChange={(e) => setPosOwner(e.target.value as OrgJobPosition['jobOwner'])}
                className="flex-1 border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="ወታደር">ወታደር</option>
                <option value="ሲቪል/ወታ">ሲቪል/ወታ</option>
                <option value="ሲቪል">ሲቪል</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowPosForm(false)} className="px-3 py-1.5 text-xs border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs bg-[#1B4332] text-white">
              {t(lang, 'መደብ አስቀምጥ', 'Save Position')}
            </button>
          </div>
        </form>
      )}

      {editingPos && (
        <form onSubmit={handleSaveEditPos} className="border border-slate-300 bg-white p-5 space-y-4">
          <div className="text-sm font-semibold text-slate-900">
            {t(lang, `MOS መደብ ማስተካከያ: ${editingPos.jobTitleCode}`, `Edit MOS Position: ${editingPos.jobTitleCode}`)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              value={editingPos.structureCode}
              onChange={(e) => setEditingPos({ ...editingPos, structureCode: e.target.value })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={editingPos.jobTitleCode}
              onChange={(e) => setEditingPos({ ...editingPos, jobTitleCode: e.target.value })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              value={editingPos.jobTitleNameAm}
              onChange={(e) => setEditingPos({ ...editingPos, jobTitleNameAm: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={editingPos.parentJobNameAm}
              onChange={(e) => setEditingPos({ ...editingPos, parentJobNameAm: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={editingPos.militaryRankFrom}
              onChange={(e) => setEditingPos({ ...editingPos, militaryRankFrom: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              value={editingPos.militaryRankTo}
              onChange={(e) => setEditingPos({ ...editingPos, militaryRankTo: e.target.value })}
              className="border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              min={1}
              value={editingPos.quota}
              onChange={(e) => setEditingPos({ ...editingPos, quota: Math.max(1, Number(e.target.value) || 1) })}
              className="border border-slate-300 px-3 py-2 font-mono"
            />
            <select
              value={editingPos.jobOwner}
              onChange={(e) => setEditingPos({ ...editingPos, jobOwner: e.target.value as OrgJobPosition['jobOwner'] })}
              className="border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="ወታደር">ወታደር</option>
              <option value="ሲቪል/ወታ">ሲቪል/ወታ</option>
              <option value="ሲቪል">ሲቪል</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingPos(null)} className="px-3 py-1.5 text-xs border border-slate-300">
              {t(lang, 'ሰርዝ', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs bg-[#1B4332] text-white">
              {t(lang, 'አስቀምጥ', 'Save')}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: Structure Tree + MOS Job Positions */}
      {activeTab === 'mosTree' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Tree Navigator */}
          <div className="lg:col-span-4 border border-slate-200 bg-white">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  {t(lang, 'የመዋቅር ተዋረድ ዛፍ (Structure Tree)', 'Organizational Hierarchy Tree')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t(lang, 'ለመመልከት ክፍሉን ይጫኑ · ቁጥር = MOS ኮታ', 'Click a unit to filter · Number = MOS Quota')}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const allOpen: Record<string, boolean> = {};
                    for (const u of state.orgUnits) allOpen[u.id] = true;
                    setExpandedIds(allOpen);
                  }}
                  className="text-[11px] text-[#1B4332] hover:underline whitespace-nowrap"
                >
                  {t(lang, 'ሁሉንም ክፈት', 'Expand All')}
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setExpandedIds({ 'org-hq': true, 'org-central': true })}
                  className="text-[11px] text-slate-600 hover:underline whitespace-nowrap"
                >
                  {t(lang, 'ሰብስብ', 'Collapse')}
                </button>
              </div>
            </div>
            <div className="max-h-[680px] overflow-y-auto">
              {treeScope === 'corps103'
                ? unitById.get('org-12413') && renderTreeNode(unitById.get('org-12413')!, 0)
                : treeScope === 'central124'
                ? unitById.get('org-central') && renderTreeNode(unitById.get('org-central')!, 0)
                : (childrenMap.get(null) ?? []).map((root) => renderTreeNode(root, 0))}
            </div>
          </div>

          {/* Right MOS Positions & Selected Unit Inspector */}
          <div className="lg:col-span-8 space-y-4">
            {selectedUnit && (
              <div className="border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {breadcrumbChain.map((node, idx) => (
                        <React.Fragment key={node.id}>
                          {idx > 0 && <span aria-hidden="true">/</span>}
                          <button
                            type="button"
                            onClick={() => selectUnit(node)}
                            className="hover:text-slate-900 hover:underline font-mono"
                          >
                            {node.code} · {lang === 'am' ? node.nameAm : node.nameEn}
                          </button>
                        </React.Fragment>
                      ))}
                      <span aria-hidden="true">·</span>
                      <span>{lang === 'am' ? LEVEL_LABELS_AM[selectedUnit.level] : selectedUnit.level}</span>
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">
                      <span className="font-mono text-[#1B4332] mr-2">{selectedUnit.code}</span>
                      {lang === 'am' ? selectedUnit.nameAm : selectedUnit.nameEn}
                    </h2>
                    <div className="mt-1 text-xs text-slate-600 flex flex-wrap items-center gap-2">
                      <span>{lang === 'am' ? selectedUnit.commanderAm : selectedUnit.commanderEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lang === 'am' ? selectedUnit.locationAm : selectedUnit.locationEn}</span>
                      {selectedUnit.lastChangeNoteAm && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">{lang === 'am' ? selectedUnit.lastChangeNoteAm : selectedUnit.lastChangeNoteEn}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPosStructCode(selectedUnit.code);
                        setPosCascadePath(getCommandCascadePath(selectedUnit.id));
                        setShowPosForm(true);
                      }}
                      className="px-2.5 py-1 text-[11px] bg-[#1B4332] text-white hover:bg-[#143326] whitespace-nowrap"
                    >
                      {t(lang, '+ የስራ መደብ አስገባ', '+ Add MOS Post')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddChildUnit(selectedUnit)}
                      className="px-2.5 py-1 text-[11px] border border-slate-300 bg-white hover:bg-slate-50 whitespace-nowrap"
                    >
                      {t(lang, '+ ንዑስ ክፍል', '+ Child Unit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUnit(selectedUnit)}
                      className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"
                      title={t(lang, 'ክፍል አስተካክል', 'Edit Unit')}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Cascading Direct Sub-Units Drill-Down Cards */}
                {(childrenMap.get(selectedUnit.id) ?? []).length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-medium text-slate-600">
                      {t(
                        lang,
                        `በ«${selectedUnit.code} · ${selectedUnit.nameAm}» ስር ያሉ ንዑስ ክፍሎች (ለመግባት ይጫኑ)፦`,
                        `Sub-units directly under ${selectedUnit.code} (${selectedUnit.nameEn}) — click to drill down:`
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {(childrenMap.get(selectedUnit.id) ?? []).map((child) => {
                        const childStats = getSubtreeMosStats(child.id);
                        const subCount = (childrenMap.get(child.id) ?? []).length;
                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => selectUnit(child)}
                            className="text-left border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-[#1B4332] px-3 py-2 transition-colors flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] font-semibold text-[#1B4332] tabular-nums">
                                {child.code}
                              </div>
                              <div className="text-xs font-medium text-slate-900 truncate mt-0.5">
                                {lang === 'am' ? child.nameAm : child.nameEn}
                              </div>
                              {subCount > 0 && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {t(lang, `${subCount} ንዑስ ክፍሎች`, `${subCount} sub-units`)}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                                {childStats.quota > 0 ? childStats.quota : child.authorizedCount}
                              </div>
                              <div className="text-[10px] text-slate-400">{t(lang, 'ኮታ', 'Quota')}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Search & Filters for MOS Table */}
            <div className="border border-slate-200 bg-white">
              <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(
                      lang,
                      'በMOS ኮድ፣ በስራ መደብ፣ በParent Job ወይም በማዕረግ ይፈልጉ...',
                      'Search MOS code, job title, parent job, or rank...'
                    )}
                    className="w-full border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeSubUnits}
                      onChange={(e) => setIncludeSubUnits(e.target.checked)}
                      className="accent-[#1B4332]"
                    />
                    <span>{t(lang, 'ንዑስ ክፍሎችንም አካትት', 'Include sub-units')}</span>
                  </label>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100">
                    {(['ALL', 'ወታደር', 'ሲቪል/ወታ'] as OwnerFilter[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setOwnerFilter(f)}
                        className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          ownerFilter === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f === 'ALL' ? t(lang, 'ሁሉም', 'All') : f}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {assignModalPos && (() => {
                const selectedCandidate = state.personnel.find((m) => m.id === assignMemberId);
                const selectedRankCheck = selectedCandidate
                  ? checkRankAuthorizedForPosition(assignModalPos, {
                      rankCode: selectedCandidate.rankCode,
                      rankAm: selectedCandidate.rankAm,
                      rankEn: selectedCandidate.rankEn,
                    })
                  : null;
                return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const targetUnit = unitByCode.get(assignModalPos.structureCode);
                    if (!targetUnit || !assignMemberId) return;
                    const res = updatePersonnelRecord(assignMemberId, {
                      unitId: targetUnit.id,
                      unitNameAm: targetUnit.nameAm,
                      unitNameEn: targetUnit.nameEn,
                      positionId: assignModalPos.id,
                      jobTitleCode: assignModalPos.jobTitleCode,
                      positionAm: assignModalPos.jobTitleNameAm,
                      positionEn: assignModalPos.jobTitleNameAm,
                    });
                    if (!res.ok) {
                      setAssignError(res.error ?? t(lang, 'ምደባው ተከልክሏል', 'Assignment blocked'));
                      return;
                    }
                    setAssignError(null);
                    setAssignModalPos(null);
                  }}
                  className="p-4 border-b border-slate-200 bg-emerald-50/40 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {t(lang, 'በመደብ ላይ አባል መመደብ፦', 'Assign Personnel to Billet:')}{' '}
                      <span className="font-mono text-slate-600">[{assignModalPos.jobTitleCode}]</span>{' '}
                      {assignModalPos.jobTitleNameAm}{' '}
                      <span className="text-[11px] font-normal text-slate-600 ml-1">
                        ({t(lang, 'የተፈቀደ ማዕረግ:', 'Authorized Rank:')}{' '}
                        {assignModalPos.militaryRankFrom === assignModalPos.militaryRankTo
                          ? assignModalPos.militaryRankFrom
                          : `${assignModalPos.militaryRankFrom} → ${assignModalPos.militaryRankTo}`}
                        )
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAssignModalPos(null);
                        setAssignError(null);
                      }}
                      className="text-slate-500 hover:text-slate-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {(assignError || (selectedRankCheck && !selectedRankCheck.authorized)) && (
                    <div className="border border-red-300 bg-red-50 px-3 py-2 text-red-800 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-700" />
                      <span>
                        {assignError ||
                          t(
                            lang,
                            `የተመረጠው አባል ማዕረግ «${selectedCandidate?.rankAm ?? ''}» ለዚህ መደብ ከተፈቀደው ማዕረግ (${selectedRankCheck?.allowedRangeLabel ?? ''}) ውጭ በመሆኑ ምደባው አይፈቀድም።`,
                            `Selected member rank "${selectedCandidate?.rankEn ?? ''}" is outside the authorized TO&E rank (${selectedRankCheck?.allowedRangeLabel ?? ''}) for this billet.`
                          )}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={assignMemberId}
                      onChange={(e) => {
                        setAssignMemberId(e.target.value);
                        setAssignError(null);
                      }}
                      className="flex-1 min-w-[260px] border border-slate-300 px-3 py-2 bg-white text-xs"
                    >
                      <option value="">{t(lang, '-- አባል ይምረጡ --', '-- Select Member --')}</option>
                      {state.personnel.filter(isActiveAssignee).map((m) => {
                        const rankFit = checkRankAuthorizedForPosition(assignModalPos, {
                          rankCode: m.rankCode,
                          rankAm: m.rankAm,
                          rankEn: m.rankEn,
                        });
                        return (
                          <option key={m.id} value={m.id}>
                            {m.militaryId} · {lang === 'am' ? m.fullNameAm : m.fullNameEn} · [{m.rankAm}] ·{' '}
                            {rankFit.authorized
                              ? t(lang, 'ማዕረግ ተፈቅዷል', 'Rank Authorized')
                              : t(lang, 'ማዕረግ አይፈቀድም', 'Rank Mismatch')}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="submit"
                      disabled={!assignMemberId}
                      className="px-4 py-2 bg-[#1B4332] text-white font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {t(lang, 'ምደባ አረጋግጥ', 'Confirm Assignment')}
                    </button>
                  </div>
                </form>
                );
              })()}

              <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                      <th className="py-2.5 px-3">{t(lang, 'መዋቅር ኮድ', 'Struct. Code')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'የስራ መደብ ኮድ', 'MOS Code')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'የስራ መደብ መጠሪያ', 'Job Title Name')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'ተጠሪ መደብ (Parent)', 'Parent Job')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'ማዕረግ (ከ → እስከ)', 'Rank (From → To)')}</th>
                      <th className="py-2.5 px-3 text-right">{t(lang, 'ኮታ', 'Quota')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'ተመዳቢ / ሁኔታ', 'Occupancy & Incumbent')}</th>
                      <th className="py-2.5 px-3">{t(lang, 'ባለቤትነት', 'Owner')}</th>
                      <th className="py-2.5 px-3 text-right">{t(lang, 'ተግባር', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredPositions.length > 0 ? (
                      filteredPositions.map((pos) => {
                        const posUnit = unitByCode.get(pos.structureCode);
                        const occupants = posUnit ? getBilletOccupants(pos, posUnit, state.personnel) : [];
                        const quotaNum = Math.max(0, Number(pos.quota || 0));
                        const isFull = occupants.length >= quotaNum;
                        return (
                        <tr key={pos.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {pos.structureCode}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {pos.jobTitleCode}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-slate-900">{pos.jobTitleNameAm}</div>
                            <div className="text-[11px] text-slate-500">{pos.structureNameAm}</div>
                          </td>
                          <td className="py-2 px-3 text-slate-700">
                            <span className="font-mono text-[11px] text-slate-500 mr-1.5">{pos.parentJobCode}</span>
                            <span>{pos.parentJobNameAm}</span>
                          </td>
                          <td className="py-2 px-3 text-slate-800 whitespace-nowrap">
                            {pos.militaryRankFrom === pos.militaryRankTo
                              ? pos.militaryRankFrom
                              : `${pos.militaryRankFrom} → ${pos.militaryRankTo}`}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {pos.quota}
                          </td>
                          <td className="py-2 px-3 min-w-[180px]">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono tabular-nums font-semibold ${
                                  isFull ? 'text-red-700' : 'text-emerald-700'
                                }`}
                              >
                                {occupants.length}/{quotaNum}
                              </span>
                              <span className={`text-[11px] ${isFull ? 'text-red-700' : 'text-emerald-700'}`}>
                                {isFull ? t(lang, 'ተይዟል (ሙሉ)', 'Filled') : t(lang, 'ክፍት', 'Open')}
                              </span>
                            </div>
                            {occupants.map((occ) => (
                              <div key={occ.id} className="mt-1 flex items-center justify-between gap-1.5 text-[11px] text-slate-700">
                                <span className="truncate">
                                  {lang === 'am' ? occ.fullNameAm : occ.fullNameEn}{' '}
                                  <span className="font-mono text-slate-500">({occ.militaryId})</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => vacatePersonnelBillet(occ.id)}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
                                  title={t(lang, 'መጀመሪያ አንሳ', 'Vacate seat')}
                                >
                                  <UserMinus className="h-2.5 w-2.5" />
                                  <span>{t(lang, 'አንሳ', 'Vacate')}</span>
                                </button>
                              </div>
                            ))}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-slate-700">{pos.jobOwner}</td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {confirmDeletePosId === pos.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteOrgPosition(pos.id);
                                    setConfirmDeletePosId(null);
                                  }}
                                  className="px-2 py-0.5 text-[11px] bg-red-700 text-white"
                                >
                                  {t(lang, 'አረጋግጥ', 'Confirm')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePosId(null)}
                                  className="px-2 py-0.5 text-[11px] border border-slate-300"
                                >
                                  {t(lang, 'ተው', 'No')}
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isFull || !posUnit}
                                  onClick={() => {
                                    setAssignModalPos(pos);
                                    const firstAvailable = state.personnel.find(
                                      (m) => isActiveAssignee(m) && !occupants.some((o) => o.id === m.id)
                                    );
                                    setAssignMemberId(firstAvailable?.id ?? '');
                                    setAssignError(null);
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] border whitespace-nowrap shrink-0 ${
                                    isFull
                                      ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                      : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                  }`}
                                  title={
                                    isFull
                                      ? t(lang, 'መደቡ ተይዟል — በመጀመሪያ ተመዳቢውን ያንሱ', 'Billet filled — vacate incumbent first')
                                      : t(lang, 'አባል መድብ', 'Assign personnel')
                                  }
                                >
                                  <UserPlus className="h-3 w-3" />
                                  <span>{t(lang, 'መድብ', 'Assign')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPos(pos)}
                                  className="p-1 border border-slate-200 text-slate-600 hover:bg-slate-100"
                                  title={t(lang, 'አስተካክል', 'Edit')}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePosId(pos.id)}
                                  className="p-1 border border-slate-200 text-red-700 hover:bg-red-50"
                                  title={t(lang, 'ሰርዝ', 'Delete')}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} className="py-8 px-4 text-center text-xs text-slate-500">
                          {t(lang, 'በዚህ ክፍል ወይም መፈለጊያ ምንም የMOS የስራ መደብ አልተገኘም።', 'No MOS job positions match the current unit or filter.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Visual Organization Chart */}
      {activeTab === 'visualChart' && visualRootUnit && (
        <div className="border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {treeScope === 'corps103'
                  ? t(lang, 'የ103ኛ ኮር (12413) የኦርጋናዜሽን ስትራክቸር ቻርት', '103rd Corps (12413) Organizational Structure Chart')
                  : treeScope === 'allEndf'
                  ? t(lang, 'የመከላከያ ሰራዊት አጠቃላይ የስራ ክፍሎች እና ዕዞች ቻርት', 'ENDF General Directorates & Commands Structure Chart')
                  : t(lang, 'የ124 ማዕከላዊ ዕዝ የኦርጋናዜሽን ስትራክቸር ቻርት', '124 Central Command Organizational Structure Chart')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  lang,
                  'ማንኛውንም ክፍል ሲጫኑ ወደ የስራ መደቦቹ (MOS) ዝርዝር ይወስድዎታል።',
                  'Click any organizational node to inspect its MOS positions and rank brackets.'
                )}
              </p>
            </div>
          </div>

          {/* Root Command / Corps Box */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                selectUnit(visualRootUnit);
                setActiveTab('mosTree');
              }}
              className="border-2 border-[#1B4332] bg-[#1B4332] text-white px-6 py-3.5 text-left min-w-[300px] hover:bg-[#143326] transition-colors"
            >
              <div className="flex items-center justify-between gap-4 text-[11px] font-mono text-emerald-100">
                <span>
                  {visualRootUnit.code} ·{' '}
                  {treeScope === 'corps103'
                    ? t(lang, 'በማዕከላዊ ዕዝ (124) ስር', 'UNDER CENTRAL CMD 124')
                    : treeScope === 'allEndf'
                    ? t(lang, 'ጠቅላይ መምሪያ (GHQ)', 'GENERAL HQ')
                    : t(lang, 'ዕዝ አመራር', 'COMMAND HQ')}
                </span>
                <span className="tabular-nums">
                  {getSubtreeMosStats(visualRootUnit.id).quota} {t(lang, 'ኮታ', 'Quota')}
                </span>
              </div>
              <div className="mt-1 text-base font-semibold">{visualRootUnit.nameAm}</div>
              <div className="mt-0.5 text-xs text-emerald-100">
                {visualRootUnit.commanderAm}
              </div>
            </button>
          </div>

          {/* Connector spine */}
          <div className="flex justify-center -my-4">
            <div className="h-6 w-px bg-slate-300" />
          </div>

          {/* Level 2 Directorates, Corps & Deputy Commands */}
          <div className="border-t border-slate-300 pt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {level2Units.map((l2) => {
              const l3Children = childrenMap.get(l2.id) ?? [];
              const l2Stats = getSubtreeMosStats(l2.id);
              return (
                <div key={l2.id} className="border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      selectUnit(l2);
                      setActiveTab('mosTree');
                    }}
                    className="w-full text-left border border-slate-300 bg-white p-3 hover:border-[#1B4332] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#1B4332]">
                      <span className="font-semibold">{l2.code}</span>
                      <span className="tabular-nums text-slate-600">
                        {l2Stats.lines} {t(lang, 'መደብ', 'posts')} · {l2Stats.quota} {t(lang, 'ኮታ', 'quota')}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">{l2.nameAm}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{l2.commanderAm}</div>
                  </button>

                  {l3Children.length > 0 && (
                    <div className="pl-4 border-l border-slate-300 space-y-2">
                      {l3Children.map((l3) => {
                        const l4Children = childrenMap.get(l3.id) ?? [];
                        const l3Stats = getSubtreeMosStats(l3.id);
                        return (
                          <div key={l3.id} className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                selectUnit(l3);
                                setActiveTab('mosTree');
                              }}
                              className="w-full text-left border border-slate-200 bg-white px-3 py-2 hover:border-[#1B4332] transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                                <span className="font-semibold text-slate-800">{l3.code}</span>
                                <span className="tabular-nums text-slate-500">
                                  {l3Stats.quota} {t(lang, 'ኮታ', 'quota')}
                                </span>
                              </div>
                              <div className="text-xs font-medium text-slate-900 mt-0.5">{l3.nameAm}</div>
                            </button>

                            {l4Children.length > 0 && (
                              <div className="pl-3 border-l border-slate-200 space-y-1">
                                {l4Children.map((l4) => {
                                  const l5Children = childrenMap.get(l4.id) ?? [];
                                  const l4Stats = getSubtreeMosStats(l4.id);
                                  return (
                                    <div key={l4.id} className="space-y-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          selectUnit(l4);
                                          setActiveTab('mosTree');
                                        }}
                                        className="w-full text-left border border-slate-200 bg-white px-2.5 py-1.5 hover:border-[#1B4332] transition-colors flex items-center justify-between gap-2"
                                      >
                                        <div className="min-w-0">
                                          <span className="font-mono text-[10px] text-[#1B4332] mr-1.5">{l4.code}</span>
                                          <span className="text-[11px] text-slate-800 truncate">{l4.nameAm}</span>
                                        </div>
                                        <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                                          {l4Stats.quota}
                                        </span>
                                      </button>

                                      {l5Children.length > 0 && (
                                        <div className="pl-3 border-l border-slate-200 space-y-1">
                                          {l5Children.map((l5) => {
                                            const l5Stats = getSubtreeMosStats(l5.id);
                                            return (
                                              <button
                                                key={l5.id}
                                                type="button"
                                                onClick={() => {
                                                  selectUnit(l5);
                                                  setActiveTab('mosTree');
                                                }}
                                                className="w-full text-left border border-slate-200 bg-white px-2 py-1 hover:border-[#1B4332] transition-colors flex items-center justify-between gap-2"
                                              >
                                                <div className="min-w-0">
                                                  <span className="font-mono text-[10px] text-slate-600 mr-1.5">{l5.code}</span>
                                                  <span className="text-[11px] text-slate-700 truncate">{l5.nameAm}</span>
                                                </div>
                                                <span className="font-mono text-[10px] tabular-nums text-slate-500 shrink-0">
                                                  {l5Stats.quota}
                                                </span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Full Establishment vs. Actual CRUD Table */}
      {activeTab === 'establishment' && (
        <div className="border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">{t(lang, 'ኮድ', 'Code')}</th>
                <th className="py-3 px-4">{t(lang, 'ክፍል', 'Unit')}</th>
                <th className="py-3 px-4">{t(lang, 'ደረጃ', 'Level')}</th>
                <th className="py-3 px-4">{t(lang, 'አዛዥ', 'Commander')}</th>
                <th className="py-3 px-4 text-right">{t(lang, 'MOS መደቦች', 'MOS Lines')}</th>
                <th className="py-3 px-4 text-right">{t(lang, 'የተፈቀደ', 'Authorized')}</th>
                <th className="py-3 px-4 text-right">{t(lang, 'የተመደበ', 'Actual')}</th>
                <th className="py-3 px-4 text-right">{t(lang, 'ልዩነት', 'Variance')}</th>
                <th className="py-3 px-4 text-right">{t(lang, 'ተግባር', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {visibleUnitsForEstablishment.map((u) => {
                const counts = getUnitEffectiveCounts(u);
                const diff = counts.variance;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums text-[#1B4332] whitespace-nowrap">
                      {u.code}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          selectUnit(u);
                          setActiveTab('mosTree');
                        }}
                        className="flex items-center gap-2 text-left hover:underline"
                      >
                        <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                        <span className="font-medium text-slate-900">{lang === 'am' ? u.nameAm : u.nameEn}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {lang === 'am' ? LEVEL_LABELS_AM[u.level] : u.level}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="text-slate-900 font-medium">{lang === 'am' ? u.commanderAm : u.commanderEn}</div>
                      <div className="text-slate-500">{lang === 'am' ? u.locationAm : u.locationEn}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {counts.hasChildren && counts.directLines !== counts.lines
                        ? `${counts.lines} (${counts.directLines})`
                        : counts.lines}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-medium text-slate-900">{counts.authorized.toLocaleString()}</div>
                      {counts.hasChildren && counts.directQuota > 0 && counts.directQuota !== counts.authorized && (
                        <div className="text-[10px] text-slate-500">
                          {t(lang, `ቀጥታ ${counts.directQuota}`, `Direct ${counts.directQuota}`)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {counts.actual.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {diff > 0 ? (
                        <StatusText tone="warning" label={`+${diff.toLocaleString()} ${t(lang, 'ትርፍ', 'Surplus')}`} />
                      ) : diff < 0 ? (
                        <StatusText tone="danger" label={`${diff.toLocaleString()} (${Math.abs(diff).toLocaleString()} ${t(lang, 'ክፍት', 'Open')})`} />
                      ) : (
                        <StatusText tone="success" label={`0 (${t(lang, 'ሙሉ', 'Full')})`} />
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteUnitId === u.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteOrgUnit(u.id);
                              setConfirmDeleteUnitId(null);
                            }}
                            className="px-2 py-1 text-[11px] bg-red-700 text-white"
                          >
                            {t(lang, 'አረጋግጥ', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUnitId(null)}
                            className="px-2 py-1 text-[11px] border border-slate-300"
                          >
                            {t(lang, 'ተው', 'No')}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingUnit(u)}
                            className="p-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title={t(lang, 'አስተካክል', 'Edit')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUnitId(u.id)}
                            className="p-1.5 border border-slate-200 text-red-700 hover:bg-red-50"
                            title={t(lang, 'ሰርዝ', 'Delete')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {(() => {
              const scopeRoot =
                treeScope === 'corps103'
                  ? unitById.get('org-12413')
                  : treeScope === 'central124'
                  ? unitById.get('org-central')
                  : undefined;
              const rootCounts = scopeRoot ? getUnitEffectiveCounts(scopeRoot) : null;
              if (!rootCounts || !scopeRoot) return null;
              const diff = rootCounts.variance;
              return (
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900">
                    <td className="py-3 px-4 font-mono tabular-nums">{scopeRoot.code}</td>
                    <td className="py-3 px-4" colSpan={3}>
                      {t(
                        lang,
                        `ጠቅላላ የ${scopeRoot.nameAm} ድምር (${visibleUnitsForEstablishment.length} መዋቅራዊ ክፍሎች)`,
                        `Total for ${scopeRoot.nameEn} (${visibleUnitsForEstablishment.length} units)`
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{rootCounts.lines}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B4332]">
                      {rootCounts.authorized.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {rootCounts.actual.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {diff > 0
                        ? `+${diff.toLocaleString()}`
                        : diff < 0
                        ? `${diff.toLocaleString()} (${Math.abs(diff).toLocaleString()} ${t(lang, 'ክፍት', 'Open')})`
                        : '0'}
                    </td>
                    <td className="py-3 px-4" />
                  </tr>
                </tfoot>
              );
            })()}
          </table>
        </div>
      )}
    </div>
  );
}
