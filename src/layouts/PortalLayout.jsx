import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  FileBarChart2,
  FileSearch,
  FileText,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { BrandMark, UserAvatar } from '../components/ui';
import {
  CursorSpotlight,
  LiveClockChip,
  ScrollProgressBar,
  ThemeToggle,
} from '../components/motion/Primitives';
import { GlobalSearchBar } from '../components/shared/GlobalSearchBar';
import { NotificationBellPopover } from '../components/shared/NotificationBellPopover';
import { AcademicNetworkMap } from '../components/shared/UnifiedDashboardShell';
import { NavMenuOverlay } from '../components/navigation/NavMenuOverlay';

const ROLE_NAV = {
  STUDENT: [
    {
      heading: 'Overview',
      items: [
        { label: 'Dashboard', to: '/student/dashboard', icon: LayoutDashboard },
        { label: 'My Team', to: '/student/team', icon: Users },
        { label: 'My Project', to: '/student/project', icon: FolderKanban },
        { label: 'Advisor', to: '/student/advisor', icon: UserCheck },
      ],
    },
    {
      heading: 'Deliverables',
      items: [
        { label: 'Proposal', to: '/student/proposal', icon: FileText },
        { label: 'Deadlines', to: '/student/milestones', icon: CalendarClock },
        { label: 'Documents', to: '/student/documents', icon: BookOpen },
        { label: 'Meetings', to: '/student/meetings', icon: Calendar },
        { label: 'Feedback', to: '/student/feedback', icon: MessageSquare },
        { label: 'Progress', to: '/student/progress', icon: Activity },
      ],
    },
    {
      heading: 'Assessment',
      items: [
        { label: 'Plagiarism', to: '/student/plagiarism', icon: FileSearch },
        { label: 'Defense', to: '/student/defense', icon: ShieldCheck },
        { label: 'Evaluations', to: '/student/evaluation', icon: Award },
      ],
    },
    {
      heading: 'Account',
      items: [
        { label: 'Notifications', to: '/student/notifications', icon: Bell },
        { label: 'Profile', to: '/student/profile', icon: User },
      ],
    },
  ],
  ADVISOR: [
    {
      heading: 'Supervision',
      items: [
        { label: 'Dashboard', to: '/advisor/dashboard', icon: LayoutDashboard },
        { label: 'My Teams', to: '/advisor/teams', icon: Users },
        { label: 'Proposals', to: '/advisor/proposals', icon: FileText },
        { label: 'Documents', to: '/advisor/documents', icon: BookOpen },
        { label: 'Feedback', to: '/advisor/feedback', icon: MessageSquare },
      ],
    },
    {
      heading: 'Monitoring',
      items: [
        { label: 'Deadlines', to: '/advisor/milestones', icon: CalendarClock },
        { label: 'Meetings', to: '/advisor/meetings', icon: Calendar },
        { label: 'Progress', to: '/advisor/progress', icon: Activity },
        { label: 'Plagiarism', to: '/advisor/plagiarism', icon: FileSearch },
        { label: 'Qualification', to: '/advisor/qualification', icon: CheckSquare },
        { label: 'Evaluations', to: '/advisor/evaluation', icon: Award },
      ],
    },
    {
      heading: 'Account',
      items: [
        { label: 'Notifications', to: '/advisor/notifications', icon: Bell },
        { label: 'Profile', to: '/advisor/profile', icon: User },
      ],
    },
  ],
  DEPARTMENT_HEAD: [
    {
      heading: 'Department',
      items: [
        { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
        { label: 'Projects', to: '/admin/projects', icon: FolderKanban },
        { label: 'Teams', to: '/admin/teams', icon: Users },
        { label: 'Students', to: '/admin/students', icon: GraduationCap },
        { label: 'Proposals', to: '/admin/proposals', icon: FileText },
      ],
    },
    {
      heading: 'Supervision',
      items: [
        { label: 'Deadlines', to: '/admin/milestones', icon: CalendarClock },
        { label: 'Advisors', to: '/admin/advisors', icon: Scale },
        { label: 'Assignments', to: '/admin/advisor-assignments', icon: UserCheck },
        { label: 'Progress', to: '/admin/progress', icon: Activity },
        { label: 'Plagiarism', to: '/admin/plagiarism', icon: FileSearch },
      ],
    },
    {
      heading: 'Defenses',
      items: [
        { label: 'Examiners', to: '/admin/examiners', icon: ShieldCheck },
        { label: 'Defenses', to: '/admin/defenses', icon: Calendar },
        { label: 'Rooms', to: '/admin/rooms', icon: Building2 },
        { label: 'Evaluations', to: '/admin/evaluations', icon: ClipboardCheck },
      ],
    },
    {
      heading: 'Governance',
      items: [
        { label: 'Reports', to: '/admin/reports', icon: FileBarChart2 },
        { label: 'Audit Trail', to: '/admin/audit-logs', icon: SlidersHorizontal },
        { label: 'Notifications', to: '/admin/notifications', icon: Bell },
        { label: 'Settings', to: '/admin/settings', icon: Settings },
        { label: 'Profile', to: '/admin/profile', icon: User },
      ],
    },
  ],
  EXAMINER: [
    {
      heading: 'Panel',
      items: [
        { label: 'Dashboard', to: '/examiner/dashboard', icon: LayoutDashboard },
        { label: 'Projects', to: '/examiner/projects', icon: FolderKanban },
        { label: 'Documents', to: '/examiner/documents', icon: BookOpen },
        { label: 'Defenses', to: '/examiner/defenses', icon: Calendar },
        { label: 'Evaluate', to: '/examiner/evaluate', icon: ClipboardCheck },
        { label: 'History', to: '/examiner/history', icon: Award },
      ],
    },
    {
      heading: 'Account',
      items: [
        { label: 'Notifications', to: '/examiner/notifications', icon: Bell },
        { label: 'Profile', to: '/examiner/profile', icon: User },
      ],
    },
  ],
};

const QUICK_ACTION_TARGET = {
  STUDENT: { to: '/student/documents', title: 'Upload document' },
  ADVISOR: { to: '/advisor/meetings', title: 'Record meeting' },
  DEPARTMENT_HEAD: { to: '/admin/defenses', title: 'Schedule defense' },
  EXAMINER: { to: '/examiner/evaluate', title: 'Submit evaluation' },
};

export function PortalLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overlayMenuOpen, setOverlayMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchMeta = () => {
      apiClient
        .get('/dashboard/summary')
        .then((res) => {
          if (!active) return;
          setUnreadCount(res.data.unreadNotificationCount ?? 0);
        })
        .catch(() => {});
    };
    fetchMeta();
    window.addEventListener('dbu:notifications-updated', fetchMeta);
    return () => {
      active = false;
      window.removeEventListener('dbu:notifications-updated', fetchMeta);
    };
  }, [user, location.pathname]);

  if (!user) return null;

  const navGroups = ROLE_NAV[user.role];
  const notificationPath =
    user.role === 'DEPARTMENT_HEAD'
      ? '/admin/notifications'
      : `/${user.role.toLowerCase()}/notifications`;
  const profilePath =
    user.role === 'DEPARTMENT_HEAD' ? '/admin/profile' : `/${user.role.toLowerCase()}/profile`;
  const quickAction = QUICK_ACTION_TARGET[user.role];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarContent = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;
    return (
      <div className="relative flex flex-col h-full bg-[var(--sidebar-bg)] text-white rounded-r-none overflow-hidden select-none">
        {isMobile && (
          <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-white/10">
            <span className="font-display text-sm font-bold tracking-wide text-white">
              DBU PROJECTFLOW
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 text-white/75 hover:text-white rounded-full hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Centered Profile Avatar (clean, no offset outer circle) */}
        <div
          className={`bg-[var(--sidebar-deep)]/65 pt-6 pb-4 shrink-0 flex flex-col items-center text-center ${
            collapsed ? 'px-2' : 'px-4'
          }`}
        >
          <Link to={profilePath} className="inline-flex items-center justify-center hover:opacity-90 transition-opacity">
            <UserAvatar
              name={user.fullName}
              src={user.avatarUrl}
              size={collapsed ? 'md' : 'xl'}
              tone="amber"
            />
          </Link>

          {!collapsed && (
            <div className="mt-3 min-w-0 w-full px-1">
              <div className="font-display text-xs font-bold uppercase tracking-[0.09em] text-white truncate">
                {user.fullName}
              </div>
              <div className="mt-0.5 text-[10.5px] text-white/60 truncate">
                {user.email}
              </div>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="mt-3 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="w-3 h-3" aria-hidden="true" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Navigation Links with Signature Curved Cutout Active Pill */}
        <nav
          aria-label="Portal navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden dark-scrollbar py-4 pl-3 sm:pl-4 pr-0 space-y-3"
        >
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#7dd3fc]/80">
                  {group.heading}
                </div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    location.pathname === item.to || location.pathname.startsWith(item.to + '/');
                  const isNotif = item.to.endsWith('/notifications');

                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        title={collapsed ? item.label : undefined}
                        className={`flex items-center ${
                          collapsed
                            ? 'justify-center py-2.5 mr-2 rounded-full'
                            : 'justify-between gap-2.5 pl-4 pr-4 py-2.5'
                        } text-[11px] uppercase tracking-[0.08em] font-semibold transition-colors ${
                          active
                            ? collapsed
                              ? 'bg-[var(--surface-canvas)] text-[#11173b] dark:text-white'
                              : 'sidebar-nav-active z-10'
                            : 'text-white/85 hover:text-white hover:bg-white/8 rounded-l-full'
                        }`}
                      >
                        <span className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#ea5853]' : 'text-[#38bdf8]'
                            }`}
                            aria-hidden="true"
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!collapsed && isNotif && unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#ea5853] text-white text-[9px] font-mono-tabular font-bold">
                            {unreadCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom Dotted Network Map + Sign Out (Active Ecosystem removed) */}
        {!collapsed && (
          <div className="px-4 pt-3 pb-4 border-t border-white/10 space-y-3 shrink-0 bg-[var(--sidebar-deep)]/65">
            <AcademicNetworkMap compact className="opacity-90" />

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-full text-[11px] font-semibold uppercase tracking-wider text-white/80 hover:text-white hover:bg-[#ea5853]/25 border border-white/15 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        {collapsed && (
          <div className="p-3 border-t border-white/10 shrink-0 flex justify-center">
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-rose-500/25 transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="portal-theme relative min-h-screen w-full overflow-x-clip bg-[var(--surface-canvas)] text-[var(--text-ink)] flex">
      <ScrollProgressBar />
      <CursorSpotlight />

      {/* Desktop Full-Height Slate-Teal Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[244px]'
        }`}
      >
        <div className="sticky top-0 h-screen">
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="w-[264px] max-w-[84vw] h-full shadow-2xl"
            >
              {renderSidebarContent(true)}
            </motion.div>
            <button
              type="button"
              aria-label="Close navigation backdrop"
              className="flex-1 bg-slate-950/55 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right Full-Width Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Minimal Workspace Header */}
        <header className="px-4 sm:px-6 lg:px-8 pt-4 pb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[var(--text-ink)] shadow-xs"
            >
              <Menu className="w-4 h-4" />
            </button>
            <Link to="/" className="flex items-center gap-2 min-w-0 group">
              <BrandMark size="sm" />
              <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em] text-[var(--text-ink)] whitespace-nowrap">
                DBU ProjectFlow
              </span>
            </Link>
          </div>

          <div className="hidden md:flex flex-1 min-w-[260px] px-1">
            <GlobalSearchBar />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={quickAction.to}
              title={quickAction.title}
              aria-label={quickAction.title}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#ea5853] hover:bg-[#d44440] text-white shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </Link>

            <LiveClockChip stacked className="hidden lg:flex" />

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setOverlayMenuOpen(true)}
              aria-label="Open quick menu"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors"
            >
              <Menu className="w-3.5 h-3.5 text-[#ea5853]" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <NotificationBellPopover notificationPagePath={notificationPath} />
          </div>
        </header>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-4 pb-3">
          <GlobalSearchBar />
        </div>

        {/* Main Workspace Area */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pb-8 pt-2">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <NavMenuOverlay
        open={overlayMenuOpen}
        onClose={() => setOverlayMenuOpen(false)}
        links={navGroups
          .flatMap((g) => g.items)
          .slice(0, 6)
          .map((item) => ({
            label: item.label,
            onSelect: () => navigate(item.to),
          }))}
        actionLabel={quickAction.title}
        onAction={() => navigate(quickAction.to)}
      />
    </div>
  );
}
