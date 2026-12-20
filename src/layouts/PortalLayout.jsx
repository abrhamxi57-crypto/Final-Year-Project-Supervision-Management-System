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
import { AmbientScene } from '../components/3d/AmbientScene';
import { GlobalSearchBar } from '../components/shared/GlobalSearchBar';
import { NotificationBellPopover } from '../components/shared/NotificationBellPopover';
import { NavMenuOverlay } from '../components/navigation/NavMenuOverlay';

const ROLE_NAV = {
  STUDENT: [
    {
      heading: 'Overview',
      items: [
        { label: 'Overview', to: '/student/dashboard', icon: LayoutDashboard },
        { label: 'My Team', to: '/student/team', icon: Users },
        { label: 'My Project', to: '/student/project', icon: FolderKanban },
        { label: 'Advisor', to: '/student/advisor', icon: UserCheck },
      ],
    },
    {
      heading: 'Deliverables',
      items: [
        { label: 'Project Proposal', to: '/student/proposal', icon: FileText },
        { label: 'Deadlines & Health', to: '/student/milestones', icon: CalendarClock },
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
        { label: 'Overview', to: '/advisor/dashboard', icon: LayoutDashboard },
        { label: 'My Teams', to: '/advisor/teams', icon: Users },
        { label: 'Proposal Review', to: '/advisor/proposals', icon: FileText },
        { label: 'Documents', to: '/advisor/documents', icon: BookOpen },
        { label: 'Feedback', to: '/advisor/feedback', icon: MessageSquare },
      ],
    },
    {
      heading: 'Monitoring',
      items: [
        { label: 'Deadlines & Health', to: '/advisor/milestones', icon: CalendarClock },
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
        { label: 'Overview', to: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
        { label: 'Projects', to: '/admin/projects', icon: FolderKanban },
        { label: 'Teams', to: '/admin/teams', icon: Users },
        { label: 'Students', to: '/admin/students', icon: GraduationCap },
        { label: 'Proposals', to: '/admin/proposals', icon: FileText },
      ],
    },
    {
      heading: 'Supervision & Health',
      items: [
        { label: 'Deadlines & Health', to: '/admin/milestones', icon: CalendarClock },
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
        { label: 'Defense Schedule', to: '/admin/defenses', icon: Calendar },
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
      heading: 'Examination Panel',
      items: [
        { label: 'Overview', to: '/examiner/dashboard', icon: LayoutDashboard },
        { label: 'Assigned Projects', to: '/examiner/projects', icon: FolderKanban },
        { label: 'Documents', to: '/examiner/documents', icon: BookOpen },
        { label: 'Defense Schedule', to: '/examiner/defenses', icon: Calendar },
        { label: 'Submit Evaluation', to: '/examiner/evaluate', icon: ClipboardCheck },
        { label: 'Evaluation History', to: '/examiner/history', icon: Award },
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

const ROLE_SUBTITLES = {
  STUDENT: 'Student',
  ADVISOR: 'Advisor',
  DEPARTMENT_HEAD: 'Coordinator',
  EXAMINER: 'Examiner',
};

const ROLE_AVATAR_TONE = {
  STUDENT: 'blue',
  ADVISOR: 'emerald',
  DEPARTMENT_HEAD: 'indigo',
  EXAMINER: 'amber',
};

const QUICK_ACTION_TARGET = {
  STUDENT: { to: '/student/documents', title: 'Upload project document' },
  ADVISOR: { to: '/advisor/meetings', title: 'Record supervision meeting' },
  DEPARTMENT_HEAD: { to: '/admin/defenses', title: 'Schedule defense' },
  EXAMINER: { to: '/examiner/evaluate', title: 'Submit evaluation' },
};

function extractFirstName(fullName) {
  const cleaned = fullName.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s+/i, '').trim();
  return cleaned.split(/\s+/)[0] || fullName;
}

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
    const fetchCount = () => {
      apiClient
        .get('/dashboard/summary')
        .then((res) => {
          if (active) setUnreadCount(res.data.unreadNotificationCount ?? 0);
        })
        .catch(() => {});
    };
    fetchCount();
    window.addEventListener('dbu:notifications-updated', fetchCount);
    return () => {
      active = false;
      window.removeEventListener('dbu:notifications-updated', fetchCount);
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
  const firstName = extractFirstName(user.fullName);

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarCard = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;
    return (
      <div className="relative flex flex-col h-full bg-gradient-to-b from-[#1f4e78] to-[#163a5a] dark:from-[#0e2036] dark:to-[#091524] backdrop-blur-xl rounded-2xl border border-[#2d6394]/60 dark:border-sky-900/50 shadow-[0_14px_36px_rgba(22,58,90,0.28)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.65)] text-white overflow-hidden">
        {/* Accent Top Highlight */}
        {!collapsed && (
          <span
            aria-hidden="true"
            className="absolute top-0 right-5 w-3 h-5 bg-gradient-to-b from-[#f97316] to-[#ea580c] rounded-b-[3px] shadow-xs"
          />
        )}

        {isMobile && (
          <div className="px-4 pt-3 pb-1 flex items-center justify-between border-b border-white/15">
            <span className="font-display text-sm font-bold text-white">
              DBU ProjectFlow
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 text-white/75 hover:text-white rounded-md hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* User Header + Collapse Button */}
        <div
          className={`pt-5 pb-4 border-b border-white/15 shrink-0 ${
            collapsed ? 'px-3 flex flex-col items-center gap-3' : 'px-5'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
            <UserAvatar
              name={user.fullName}
              src={user.avatarUrl}
              size="lg"
              tone={ROLE_AVATAR_TONE[user.role]}
            />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="font-display text-sm font-bold text-white truncate">
                  Welcome, {firstName}!
                </div>
                <div className="mt-0.5 text-xs text-sky-200/85 truncate">
                  {ROLE_SUBTITLES[user.role]}
                </div>
              </div>
            )}
          </div>
          {!isMobile && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`mt-3 w-full inline-flex items-center ${
                collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
              } py-1.5 rounded-lg text-[11px] font-medium text-sky-100/80 hover:text-white hover:bg-white/12 transition-colors`}
            >
              {!collapsed && <span>Collapse sidebar</span>}
              {collapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav
          aria-label="Portal navigation"
          className="flex-1 overflow-y-auto dark-scrollbar py-3 space-y-4"
        >
          {navGroups.map((group) => (
            <div key={group.heading}>
              {!collapsed && (
                <div className="px-6 mb-1 text-[10px] font-semibold uppercase tracking-wider text-sky-200/70">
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
                    <li key={item.to} className="relative">
                      <Link
                        to={item.to}
                        title={collapsed ? item.label : undefined}
                        className={`relative flex items-center ${
                          collapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2.5 pl-5 pr-4 py-2.5'
                        } text-[13.5px] transition-colors ${
                          active
                            ? 'bg-[#143554] dark:bg-[#163659] text-white font-semibold'
                            : 'text-white/80 hover:bg-white/10 hover:text-white font-medium'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={isMobile ? 'portal-active-bar-mob' : 'portal-active-bar-desk'}
                            transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                            className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] shadow-[0_0_12px_rgba(234,88,12,0.75)]"
                          />
                        )}
                        <span className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3.5 min-w-0'}`}>
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active
                                ? 'text-[#38bdf8]'
                                : 'text-sky-200/75'
                            }`}
                            aria-hidden="true"
                          />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!collapsed && isNotif && unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#229ae6] text-white text-[10px] font-mono-tabular font-semibold">
                            {unreadCount}
                          </span>
                        )}
                        {collapsed && isNotif && unreadCount > 0 && (
                          <span
                            className="absolute top-2 right-4 w-2 h-2 rounded-full bg-[#fb923c]"
                            aria-hidden="true"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Sign Out Footer */}
        <div className="p-3 border-t border-white/15 shrink-0">
          <button
            type="button"
            onClick={handleSignOut}
            title={collapsed ? 'Sign Out' : undefined}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'gap-3 px-3'
            } py-2 text-xs font-medium text-white/80 hover:text-rose-200 hover:bg-rose-500/20 rounded-lg transition-colors`}
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="portal-theme relative min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--text-ink)]">
      <ScrollProgressBar />
      <AmbientScene subtle />
      <CursorSpotlight />

      {/* Elevated Glass Top Navigation */}
      <header className="sticky top-0 z-30 h-[68px] bg-gradient-to-r from-[#1d8ce0] via-[#229ae6] to-[#197cc8] dark:from-[#123254] dark:via-[#194470] dark:to-[#0f2944] text-white backdrop-blur-xl border-b border-white/20 dark:border-sky-800/60 shadow-[0_4px_20px_rgba(29,140,224,0.28)] dark:shadow-[0_6px_26px_rgba(0,0,0,0.45)]">
        <div className="max-w-[1440px] h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Hamburger + Brand */}
          <div className="flex items-center gap-3 lg:w-64 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-white hover:text-white rounded-lg hover:bg-white/15"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/" className="flex items-center gap-2.5 group min-w-0">
              <BrandMark size="md" dark />
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-sky-100 transition-colors truncate">
                DBU ProjectFlow
              </span>
            </Link>
          </div>

          {/* Center: Connected [ Search | Category v ] Bar */}
          <div className="hidden md:flex flex-1 justify-center px-2">
            <GlobalSearchBar />
          </div>

          {/* Right: Profile Avatar + Quick Add (+) + Theme + Notification Bell */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {profilePath ? (
              <Link
                to={profilePath}
                className="hidden sm:inline-flex items-center gap-2.5 pr-1 hover:opacity-90 transition-opacity"
                title={user.email}
              >
                <UserAvatar
                  name={user.fullName}
                  src={user.avatarUrl}
                  size="md"
                  tone={ROLE_AVATAR_TONE[user.role]}
                />
                <span className="text-xs font-medium text-white/95 truncate max-w-[140px]">
                  {user.fullName}
                </span>
              </Link>
            ) : (
              <div
                className="hidden sm:inline-flex items-center gap-2.5 pr-1"
                title={user.email}
              >
                <UserAvatar
                  name={user.fullName}
                  src={user.avatarUrl}
                  size="md"
                  tone={ROLE_AVATAR_TONE[user.role]}
                />
                <span className="text-xs font-medium text-white/95 truncate max-w-[140px]">
                  {user.fullName}
                </span>
              </div>
            )}

            <Link
              to={quickAction.to}
              title={quickAction.title}
              aria-label={quickAction.title}
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full border border-white/40 bg-white/12 text-white hover:bg-white/25 hover:border-white transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </Link>

            <LiveClockChip onBlue className="hidden xl:inline-flex py-1.5 px-3" />

            <ThemeToggle onBlue />

            <button
              type="button"
              onClick={() => setOverlayMenuOpen(true)}
              aria-label="Open full-screen quick menu"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-[0.875rem] border border-white/55 bg-white/12 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-white/22 hover:border-white transition-all"
            >
              <Menu className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <NotificationBellPopover notificationPagePath={notificationPath} />
          </div>
        </div>
      </header>

      {/* Mobile Search Bar Row */}
      <div className="relative z-20 md:hidden bg-[#e8f4fc]/95 dark:bg-[#0e2036]/95 backdrop-blur-md border-b border-[#b9dcf5] dark:border-sky-900/60 px-4 py-2.5">
        <GlobalSearchBar />
      </div>

      {/* Main Container: Floating Sidebar Card + Spatial Main Canvas */}
      <div className="relative z-10 max-w-[1440px] w-full flex-1 mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-start gap-6 lg:gap-8">
        <aside
          className={`hidden lg:block shrink-0 sticky top-[92px] h-[calc(100vh-116px)] transition-[width] duration-200 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-64'
          }`}
        >
          {renderSidebarCard(false)}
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
                className="w-72 max-w-[84vw] h-full p-3 bg-[#0e2036]/95 shadow-2xl"
              >
                {renderSidebarCard(true)}
              </motion.div>
              <button
                type="button"
                aria-label="Close navigation backdrop"
                className="flex-1 bg-slate-950/60 backdrop-blur-xs"
                onClick={() => setMobileMenuOpen(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace Content with Fast Page Transition */}
        <main className="flex-1 min-w-0 pb-10">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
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
