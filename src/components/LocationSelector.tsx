import React from 'react';
import {
  AdminLocationValue,
  ETHIOPIA_ADMIN_DIVISIONS,
  findRegionByName,
  findWoredaByName,
  findZoneByName,
} from '../data/ethiopiaLocations';
import { t } from '../i18n/translations';
import { Language } from '../types/erp';

interface LocationSelectorProps {
  lang: Language;
  value: AdminLocationValue;
  onChange: (next: AdminLocationValue) => void;
  required?: boolean;
}

export function LocationSelector({ lang, value, onChange, required = false }: LocationSelectorProps) {
  const selectedRegion = findRegionByName(value.regionAm || value.regionEn);
  const selectedZone = findZoneByName(selectedRegion, value.zoneAm || value.zoneEn);
  const selectedWoreda = findWoredaByName(selectedZone, value.woredaAm || value.woredaEn);
  const selectedKebele = selectedWoreda?.kebeles.find(
    (k) => k.am === value.kebeleAm || k.en === value.kebeleEn
  );

  const zones = selectedRegion?.zones ?? [];
  const woredas = selectedZone?.woredas ?? [];
  const kebeles = selectedWoreda?.kebeles ?? [];

  const handleRegionChange = (regionId: string) => {
    const reg = ETHIOPIA_ADMIN_DIVISIONS.find((r) => r.id === regionId);
    if (!reg) {
      onChange({
        regionAm: '',
        regionEn: '',
        zoneAm: '',
        zoneEn: '',
        woredaAm: '',
        woredaEn: '',
        kebeleAm: '',
        kebeleEn: '',
      });
      return;
    }
    onChange({
      regionAm: reg.am,
      regionEn: reg.en,
      zoneAm: '',
      zoneEn: '',
      woredaAm: '',
      woredaEn: '',
      kebeleAm: '',
      kebeleEn: '',
    });
  };

  const handleZoneChange = (zoneId: string) => {
    if (!selectedRegion) return;
    const zn = selectedRegion.zones.find((z) => z.id === zoneId);
    if (!zn) {
      onChange({
        ...value,
        zoneAm: '',
        zoneEn: '',
        woredaAm: '',
        woredaEn: '',
        kebeleAm: '',
        kebeleEn: '',
      });
      return;
    }
    onChange({
      regionAm: selectedRegion.am,
      regionEn: selectedRegion.en,
      zoneAm: zn.am,
      zoneEn: zn.en,
      woredaAm: '',
      woredaEn: '',
      kebeleAm: '',
      kebeleEn: '',
    });
  };

  const handleWoredaChange = (woredaId: string) => {
    if (!selectedRegion || !selectedZone) return;
    const wr = selectedZone.woredas.find((w) => w.id === woredaId);
    if (!wr) {
      onChange({
        ...value,
        woredaAm: '',
        woredaEn: '',
        kebeleAm: '',
        kebeleEn: '',
      });
      return;
    }
    onChange({
      regionAm: selectedRegion.am,
      regionEn: selectedRegion.en,
      zoneAm: selectedZone.am,
      zoneEn: selectedZone.en,
      woredaAm: wr.am,
      woredaEn: wr.en,
      kebeleAm: '',
      kebeleEn: '',
    });
  };

  const handleKebeleChange = (kebeleId: string) => {
    if (!selectedRegion || !selectedZone || !selectedWoreda) return;
    const kb = selectedWoreda.kebeles.find((k) => k.id === kebeleId);
    if (!kb) {
      onChange({
        ...value,
        kebeleAm: '',
        kebeleEn: '',
      });
      return;
    }
    onChange({
      regionAm: selectedRegion.am,
      regionEn: selectedRegion.en,
      zoneAm: selectedZone.am,
      zoneEn: selectedZone.en,
      woredaAm: selectedWoreda.am,
      woredaEn: selectedWoreda.en,
      kebeleAm: kb.am,
      kebeleEn: kb.en,
    });
  };

  const star = required ? ' *' : '';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
      <div>
        <label className="block font-medium text-slate-700 mb-1">
          {t(lang, `ክልል${star}`, `Region${star}`)}
        </label>
        <select
          value={selectedRegion?.id ?? ''}
          onChange={(e) => handleRegionChange(e.target.value)}
          className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900"
        >
          <option value="">{t(lang, '— ክልል ይምረጡ —', '— Select Region —')}</option>
          {ETHIOPIA_ADMIN_DIVISIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {lang === 'am' ? r.am : r.en}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block font-medium text-slate-700 mb-1">
          {t(lang, `ዞን / ክፍለ ከተማ${star}`, `Zone / Sub-City${star}`)}
        </label>
        <select
          value={selectedZone?.id ?? ''}
          onChange={(e) => handleZoneChange(e.target.value)}
          disabled={!selectedRegion}
          className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">
            {selectedRegion
              ? t(lang, `— ዞን ይምረጡ (${zones.length}) —`, `— Select Zone (${zones.length}) —`)
              : t(lang, 'መጀመሪያ ክልል ይምረጡ', 'Select region first')}
          </option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {lang === 'am' ? z.am : z.en}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block font-medium text-slate-700 mb-1">
          {t(lang, `ወረዳ${star}`, `Woreda${star}`)}
        </label>
        <select
          value={selectedWoreda?.id ?? ''}
          onChange={(e) => handleWoredaChange(e.target.value)}
          disabled={!selectedZone}
          className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">
            {selectedZone
              ? t(lang, `— ወረዳ ይምረጡ (${woredas.length}) —`, `— Select Woreda (${woredas.length}) —`)
              : t(lang, 'መጀመሪያ ዞን ይምረጡ', 'Select zone first')}
          </option>
          {woredas.map((w) => (
            <option key={w.id} value={w.id}>
              {lang === 'am' ? w.am : w.en}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block font-medium text-slate-700 mb-1">
          {t(lang, `ቀበሌ${star}`, `Kebele${star}`)}
        </label>
        <select
          value={selectedKebele?.id ?? ''}
          onChange={(e) => handleKebeleChange(e.target.value)}
          disabled={!selectedWoreda}
          className="w-full border border-slate-300 px-3 py-2 bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">
            {selectedWoreda
              ? t(lang, `— ቀበሌ ይምረጡ (${kebeles.length}) —`, `— Select Kebele (${kebeles.length}) —`)
              : t(lang, 'መጀመሪያ ወረዳ ይምረጡ', 'Select woreda first')}
          </option>
          {kebeles.map((k) => (
            <option key={k.id} value={k.id}>
              {lang === 'am' ? k.am : k.en}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
