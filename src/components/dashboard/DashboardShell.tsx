import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  GitCompare,
  LayoutDashboard,
  Leaf,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sprout,
  Sun,
  TrendingUp,
  Wheat,
  X,
} from 'lucide-react';
import { AppRoute, useApp } from '../../contexts/AppContext';
import { getDistrictDisplayName, I18N } from '../../lib/i18n';
import { listNotifications } from '../../lib/firestoreService';
import { UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import { FloatingAssistant } from '../FloatingAssistant';

interface NavGroup {
  labelKey: keyof typeof I18N.en.navGroups;
  items: { id: AppRoute; labelKey: keyof typeof I18N.en.nav; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'intelligence',
    items: [
      { id: 'overview', labelKey: 'overview', icon: LayoutDashboard },
      { id: 'markets', labelKey: 'markets', icon: BarChart3 },
      { id: 'demand', labelKey: 'demand', icon: TrendingUp },
      { id: 'price', labelKey: 'price', icon: Activity },
      { id: 'yield', labelKey: 'yield', icon: Wheat },
    ],
  },
  {
    labelKey: 'tourismGeo',
    items: [
      { id: 'tourism', labelKey: 'tourism', icon: Compass },
      { id: 'sustainable', labelKey: 'sustainable', icon: Leaf },
      { id: 'comparison', labelKey: 'comparison', icon: GitCompare },
      { id: 'heatmap', labelKey: 'heatmap', icon: MapIcon },
    ],
  },
  {
    labelKey: 'toolsAdvisory',
    items: [
      { id: 'alerts', labelKey: 'alerts', icon: Bell },
      { id: 'calculator', labelKey: 'calculator', icon: Calculator },
      { id: 'reports', labelKey: 'reports', icon: FileText },
    ],
  },
  {
    labelKey: 'workspace',
    items: [
      { id: 'products', labelKey: 'products', icon: Package },
      { id: 'settings', labelKey: 'settings', icon: Settings },
    ],
  },
];

export const DashboardShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    navigate,
    user,
    profile,
    isAdmin,
    theme,
    toggleTheme,
    language,
    setLanguage,
    t,
    selectedDistrict,
    setSelectedDistrict,
    logout,
    resendVerification,
    checkVerificationStatus,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    intelligence: true,
    tourismGeo: true,
    toolsAdvisory: true,
    workspace: true,
  });
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.uid) return;
    listNotifications(user.uid)
      .then((list) => setUnreadCount(list.filter((n) => !n.read).length))
      .catch(() => {});
  }, [user?.uid, route]);

  const activeTitle = (() => {
    for (const grp of NAV_GROUPS) {
      const found = grp.items.find((i) => i.id === route);
      if (found) return t.nav[found.labelKey];
    }
    if (route === 'admin') return t.nav.admin;
    return t.nav.overview;
  })();

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#173F35] text-[#F7F5ED]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => navigate('landing')}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-[#285B48] flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4 text-[#C5A66A]" />
          </div>
          {(!collapsed || isMobile) && (
            <span className="font-display font-bold text-base tracking-tight truncate">{t.brand}</span>
          )}
        </button>

        {!isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? t.shell.expandSidebar : t.shell.collapseSidebar}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#A8B99A] cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label={t.common.close}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#A8B99A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelKey} className="space-y-1">
            {(!collapsed || isMobile) && (
              <button
                type="button"
                onClick={() => toggleGroup(group.labelKey)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-xs font-medium text-[#A8B99A] hover:text-white cursor-pointer"
              >
                <span>{t.navGroups[group.labelKey]}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    expandedGroups[group.labelKey] ? '' : '-rotate-90'
                  }`}
                />
              </button>
            )}

            {(collapsed && !isMobile ? true : expandedGroups[group.labelKey]) && (
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        navigate(item.id);
                        setMobileOpen(false);
                      }}
                      title={collapsed && !isMobile ? t.nav[item.labelKey] : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#285B48] text-white'
                          : 'text-[#F7F5ED]/78 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-[#C5A66A]" />
                      {(!collapsed || isMobile) && <span className="truncate">{t.nav[item.labelKey]}</span>}
                      {(!collapsed || isMobile) && item.id === 'alerts' && unreadCount > 0 && (
                        <span className="ml-auto text-xs tabular-nums font-semibold text-[#C5A66A]">
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {isAdmin && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                navigate('admin');
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                route === 'admin' ? 'bg-[#C5A66A] text-[#101714]' : 'text-[#C5A66A] hover:bg-white/10'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{t.nav.admin}</span>}
            </button>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-white/10 shrink-0">
        {(!collapsed || isMobile) && profile && (
          <div className="px-2.5 py-2 mb-2 rounded-lg bg-white/5">
            <p className="text-xs font-semibold truncate text-[#F7F5ED]">{profile.fullName}</p>
            <p className="text-xs text-[#A8B99A] truncate">
              {t.roles[profile.role] || profile.role} · {getDistrictDisplayName(profile.district, language)}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[#F7F5ED]/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>{t.common.logout}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F5ED] dark:bg-[#101714] text-[#252C29] dark:text-[#F2EFE5]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-[#252C29]/10 dark:border-white/10 sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#F7F5ED]/95 dark:bg-[#101714]/95 backdrop-blur-md border-b border-[#252C29]/10 dark:border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t.shell.openNav}
              className="lg:hidden p-2 rounded-lg hover:bg-[#EFEEE4] dark:hover:bg-[#17211D] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#252C29]/60 dark:text-[#F2EFE5]/60">
                <span>{t.brand}</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeTitle}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#173F35] dark:text-[#F7F5ED] truncate">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label={t.calculator.district}
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="hidden sm:block px-3 py-1.5 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-xs font-medium cursor-pointer"
            >
              {UTTARAKHAND_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {getDistrictDisplayName(d.name, language)}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="language-toggle-btn"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 text-xs font-semibold hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] cursor-pointer whitespace-nowrap"
            >
              {language === 'en' ? 'EN / हिं' : 'हिं / EN'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
              className="p-2 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#C5A66A]" />
              ) : (
                <Moon className="w-4 h-4 text-[#173F35]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('alerts')}
              aria-label={t.nav.alerts}
              className="relative p-2 rounded-lg bg-white dark:bg-[#17211D] border border-[#252C29]/15 dark:border-white/15 hover:bg-[#EFEEE4] dark:hover:bg-[#1E2B26] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-[#C5A66A] text-[#101714] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Email Verification Notice for Email/Password Unverified Users */}
        {user && !user.emailVerified && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/50 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              {t.shell.verifyBannerPrefix} ({user.email}) {t.shell.verifyBannerSuffix}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resendVerification}
                className="px-3 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-medium hover:bg-amber-800 cursor-pointer"
              >
                {t.shell.resendEmail}
              </button>
              <button
                type="button"
                onClick={checkVerificationStatus}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-800/30 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t.shell.refreshStatus}
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Authenticated-only Persistent Floating AI Assistant */}
      <FloatingAssistant />
    </div>
  );
};
