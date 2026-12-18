/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { Menu, X, WifiOff, Languages, Shield, Mail } from 'lucide-react';
import { ERPProvider, useERP } from './context/ERPContext';
import { ENDF_CREST_IMAGE } from './data/seedData';
import { NAV_GROUPS, ROLE_LABELS, t } from './i18n/translations';
import { ModuleId, UserRole } from './types/erp';
import { DashboardView } from './modules/DashboardView';
import { PersonnelModule, OrganizationModule } from './modules/PersonnelAndOrgModules';
import {
  RecruitmentModule,
  PromotionsModule,
  TransfersModule,
  TrainingModule,
} from './modules/CareerLifecycleModules';
import {
  AppraisalModule,
  DisciplineModule,
  AwardsModule,
  LeaveModule,
  MedicalModule,
  PayrollModule,
  RetirementModule,
  DependentsModule,
} from './modules/OperationsAndWelfareModules';
import {
  PlanningModule,
  ClearanceModule,
  ArchiveModule,
  ReportsModule,
  SelfServiceModule,
} from './modules/SupportAndDigitizationModules';
import {
  RBACModule,
  WorkflowModule,
  IntegrationsModule,
} from './modules/SystemAdminModules';
import { GmailModule } from './modules/GmailModule';
import { CredentialsModule } from './modules/CredentialsModule';

function ModuleRenderer({ moduleId }: { moduleId: ModuleId }) {
  switch (moduleId) {
    case 'dashboard':
      return <DashboardView />;
    case 'personnel':
      return <PersonnelModule />;
    case 'organization':
      return <OrganizationModule />;
    case 'recruitment':
      return <RecruitmentModule />;
    case 'promotions':
      return <PromotionsModule />;
    case 'transfers':
      return <TransfersModule />;
    case 'training':
      return <TrainingModule />;
    case 'appraisal':
      return <AppraisalModule />;
    case 'discipline':
      return <DisciplineModule />;
    case 'awards':
      return <AwardsModule />;
    case 'leave':
      return <LeaveModule />;
    case 'medical':
      return <MedicalModule />;
    case 'payroll':
      return <PayrollModule />;
    case 'retirement':
      return <RetirementModule />;
    case 'dependents':
      return <DependentsModule />;
    case 'planning':
      return <PlanningModule />;
    case 'clearance':
      return <ClearanceModule />;
    case 'archive':
      return <ArchiveModule />;
    case 'reports':
      return <ReportsModule />;
    case 'selfservice':
      return <SelfServiceModule />;
    case 'credentials':
      return <CredentialsModule />;
    case 'rbac':
      return <RBACModule />;
    case 'workflow':
      return <WorkflowModule />;
    case 'integrations':
      return <IntegrationsModule />;
    case 'gmail':
      return <GmailModule />;
  }
}

function ERPShell() {
  const {
    lang,
    setLang,
    role,
    setRole,
    activeModule,
    setActiveModule,
    isOffline,
    pendingSyncCount,
    syncNow,
    toastMessage,
  } = useERP();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNavItem = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeModule);

  return (
    <div id="app-shell-root" className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation (264px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-66 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-150 lg:static lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ENDF_CREST_IMAGE}
              alt="ENDF Seal"
              referrerPolicy="no-referrer"
              className="h-9 w-9 border border-slate-700 bg-white object-contain p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-white truncate">
                {t(lang, 'መከላከያ ሰራዊት ERP', 'ENDF HR ERP')}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {t(lang, 'የሰው ሃብት ዋና መምሪያ', 'Defense HR Directorate')}
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                {lang === 'am' ? group.labelAm : group.labelEn}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveModule(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left transition-colors ${
                        active
                          ? 'bg-[#1B4332] text-white font-medium'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                        {item.num}
                      </span>
                      <span className="truncate">{lang === 'am' ? item.am : item.en}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Role + Language + Sync Action on Right */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 border border-slate-300 text-slate-700 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {t(lang, 'መከላከያ የሰው ሃብት ERP', 'ENDF HR ERP')}
              </span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">
                {currentNavItem
                  ? `${currentNavItem.num}. ${lang === 'am' ? currentNavItem.am : currentNavItem.en}`
                  : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isOffline && (
              <button
                onClick={syncNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-700 text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
              >
                <WifiOff className="h-3.5 w-3.5" />
                <span>
                  {t(lang, `ከመስመር ውጭ (${pendingSyncCount})`, `Offline (${pendingSyncCount})`)}
                </span>
              </button>
            )}

            <div className="hidden sm:flex items-center gap-1.5 border border-slate-300 bg-white px-2.5 py-1.5">
              <Shield className="h-3.5 w-3.5 text-[#1B4332] shrink-0" />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                aria-label="Active RBAC Role"
                className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none max-w-44 truncate"
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((rKey) => (
                  <option key={rKey} value={rKey}>
                    {lang === 'am' ? ROLE_LABELS[rKey].am : ROLE_LABELS[rKey].en}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setActiveModule('gmail')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                activeModule === 'gmail'
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
              title={t(lang, 'ጂሜይል ክፈት', 'Open Gmail Workspace')}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Gmail</span>
            </button>

            <button
              onClick={() => setLang(lang === 'am' ? 'en' : 'am')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-slate-500" />
              <span>{lang === 'am' ? 'EN' : 'አማርኛ'}</span>
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <ModuleRenderer moduleId={activeModule} />
        </main>

        {/* Quiet Institutional Footer */}
        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>
            {t(
              lang,
              'የኢትዮጵያ መከላከያ ሰራዊት የሰው ሃብት ዋና መምሪያ — በሀገር ውስጥ ዳታ ሴንተር የተስተናገደ',
              'Ethiopian National Defense Force HR General Directorate — On-Premise Sovereign Architecture'
            )}
          </span>
          <span className="font-mono text-[11px]">
            {t(lang, 'ደረጃ 1–4 የተቀናጀ ሞዴል', 'Phases 1–4 · 22 Modules')}
          </span>
        </footer>
      </div>

      {/* Transient Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 border border-slate-700 bg-slate-900 text-white px-4 py-3 text-xs font-medium shadow-lg max-w-sm no-print">
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ERPProvider>
      <ERPShell />
    </ERPProvider>
  );
}
