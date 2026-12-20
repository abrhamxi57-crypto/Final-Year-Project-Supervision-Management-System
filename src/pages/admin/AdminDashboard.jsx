import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  FileText,
  FolderKanban,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  AlertBanner,
  DashboardEntityCard,
  LoadingRows,
  Modal,
  PageHeader,
  SummaryMetricStrip,
} from '../../components/ui';
import {
  DeadlineStatusBadge,
  ProjectHealthCard,
} from '../../components/shared/ProjectHealthWidgets';
import { RoleHeroBanner } from '../../components/motion/Scene3D';
import { ProjectLifecycle3D } from '../../components/3d/ProjectLifecycle3D';
import { ProgressRing3D } from '../../components/3d/DataVisual3D';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import {
  MagneticButton,
  Reveal,
  ScrollStagger,
  ScrollStaggerItem,
} from '../../components/motion/Primitives';
import { DBU_MEDIA } from '../../constants/media';
import { formatRelativeTime, resolveNotificationEntityRoute } from '../../utils/navigationHelpers';
import { PROJECT_STATUS_LABELS } from '../../utils/domainRules';

function ChartTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg px-3.5 py-2.5 text-xs">
      <div className="font-semibold text-slate-800 dark:text-white mb-1.5">{label}</div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#1a7cf2' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono-tabular font-semibold text-slate-800 dark:text-white">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const isDark = theme === 'dark';
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [healthAssessments, setHealthAssessments] = useState([]);
  const [healthSummary, setHealthSummary] = useState({
    total: 0,
    onTrack: 0,
    attention: 0,
    atRisk: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  });
  const [deadlines, setDeadlines] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [defenses, setDefenses] = useState([]);

  const [healthFilter, setHealthFilter] = useState('ALL');
  const [selectedHealth, setSelectedHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get('/dashboard/summary'),
      apiClient.get('/projects'),
      apiClient.get('/advisors/workload'),
      apiClient.get('/projects/health'),
      apiClient.get('/deadlines/upcoming?includeOverdue=true'),
      apiClient.get('/notifications?limit=5'),
      apiClient.get('/defenses/schedule'),
    ])
      .then(([sumRes, projRes, advRes, healthRes, deadRes, notifRes, defRes]) => {
        if (!active) return;
        setSummary(sumRes.data);
        setProjects(projRes.data.projects);
        setAdvisors(advRes.data.advisors);
        setHealthAssessments(healthRes.data.assessments);
        setHealthSummary(healthRes.data.summary);
        setDeadlines(deadRes.data.deadlines);
        setNotifications(notifRes.data.notifications);
        setDefenses(defRes.data.schedule ?? defRes.data.defenses ?? []);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Department Overview" />
        <BrandedLoader label="Loading department command hub..." />
      </div>
    );
  }

  if (error || !summary) {
    return (
      <ErrorStateCard
        message={error || 'Unable to load dashboard.'}
        onRetry={() => window.location.reload()}
      />
    );
  }

  const s = summary.stats;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const healthMap = new Map(healthAssessments.map((h) => [h.projectId, h]));

  const filteredCards = projects.filter((p) => {
    const risk = healthMap.get(p.id)?.riskLevel ?? 'LOW';
    if (healthFilter === 'on_track') return risk === 'LOW';
    if (healthFilter === 'attention') return risk === 'MEDIUM';
    if (healthFilter === 'at_risk') return risk === 'HIGH' || risk === 'CRITICAL';
    return true;
  });

  const statusChartData = summary.statusBreakdown.map((item) => ({
    name:
      (PROJECT_STATUS_LABELS)[item.status] ??
      item.status,
    count: item.count,
  }));

  const workloadChartData = advisors.map((a) => ({
    name: a.fullName.replace(/^Dr\.\s+|^Prof\.\s+/, ''),
    Teaching: a.workload.teachingCreditHours,
    Supervision: a.workload.supervisionCreditHours,
  }));

  const governanceActions = [
    {
      to: '/admin/teams',
      icon: Users,
      accent: 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300',
      title: 'Form Project Team',
      desc: 'Group 3–4 unassigned students (BR-01)',
    },
    {
      to: '/admin/proposals',
      icon: FileText,
      accent: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300',
      title: 'Review Proposals',
      desc: 'Approve titles with revision tracking',
    },
    {
      to: '/admin/examiners',
      icon: ShieldCheck,
      accent: 'bg-blue-50 dark:bg-blue-950/60 text-[#1a7cf2] dark:text-blue-300',
      title: 'Assign Examiners',
      desc: 'Confidential panel assignments (BR-06)',
    },
    {
      to: '/admin/settings',
      icon: Settings,
      accent: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300',
      title: 'Policy Settings',
      desc: 'Thresholds & warning schedules',
    },
  ];

  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.12)' : '#f1f5f9';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  const stageCounts = [
    projects.filter((p) => p.status.includes('PROPOSAL')).length,
    projects.filter((p) => p.status === 'ADVISOR_ASSIGNED').length,
    projects.filter((p) => p.status === 'IN_PROGRESS' || p.status === 'REVISION_REQUIRED').length,
    projects.filter((p) => p.status.includes('QUALIFIED')).length,
    projects.filter((p) => p.status.includes('DEFENSE') || p.status === 'COMPLETED').length,
  ];
  const onTrackPct = projects.length > 0 ? Math.round((healthSummary.onTrack / projects.length) * 100) : 100;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Department Overview"
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <MagneticButton>
              <Link to="/admin/defenses" className="btn-primary text-xs sm:text-sm">
                <Calendar className="w-4 h-4" aria-hidden="true" />
                <span>Schedule Defense</span>
              </Link>
            </MagneticButton>
            <Link to="/admin/analytics" className="btn-secondary text-xs sm:text-sm">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>Analytics</span>
            </Link>
          </div>
        }
      />

      <RoleHeroBanner
        eyebrow="Department Command · School of Computing"
        userName={user?.fullName}
        title="Final-Year Project Portfolio & Governance Hub"
        subtitle="Monitor early-warning project health, advisor credit-hour workload limits, and conflict-free defense readiness across all active undergraduate teams."
        imageSrc={DBU_MEDIA.campusBuilding.src}
        imageAlt={DBU_MEDIA.campusBuilding.alt}
        imageBadge={`${s.activeProjects} Active Projects · ${s.totalStudents} Students`}
      />

      {/* 3D Lifecycle Pipeline & Portfolio Health Ring */}
      <Reveal delay={0.04}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8">
            <ProjectLifecycle3D
              counts={stageCounts}
              activeIndex={2}
              title="Department Project Pipeline"
            />
          </div>
          <div className="xl:col-span-4 card-surface surface-3d p-5 sm:p-6 flex flex-col justify-center">
            <ProgressRing3D
              value={onTrackPct}
              label="Portfolio On Track"
              sublabel={`${healthSummary.onTrack} of ${projects.length} active projects progressing within schedule bounds.`}
            />
          </div>
        </div>
      </Reveal>

      {/* Wide Unified Summary Strip matching Boardash Top Panel */}
      <Reveal delay={0.08}>
        <SummaryMetricStrip
          items={[
            {
              label: 'Active Projects',
              value: s.activeProjects,
              suffix: `${s.totalTeams} Teams`,
              icon: FolderKanban,
              onClick: () => setHealthFilter('ALL'),
              active: healthFilter === 'ALL',
            },
            {
              label: 'On Track',
              value: healthSummary.onTrack,
              suffix: 'Healthy',
              icon: CheckCircle2,
              tone: 'positive',
              onClick: () => setHealthFilter('on_track'),
              active: healthFilter === 'on_track',
            },
            {
              label: 'At Risk & Attention',
              value: healthSummary.atRisk + healthSummary.attention,
              suffix: `${healthSummary.atRisk} High Risk`,
              icon: AlertTriangle,
              tone: healthSummary.atRisk > 0 ? 'danger' : 'warning',
              onClick: () => setHealthFilter('at_risk'),
              active: healthFilter === 'at_risk',
            },
            {
              label: 'Scheduled Defenses',
              value: s.scheduledDefenses,
              suffix: `${s.qualifiedForDefense} Qualified`,
              icon: Calendar,
            },
          ]}
        />
      </Reveal>

      {/* Section Subheader + Interactive Filter Tabs + 3-Column Boardash Cards Grid */}
      <div className="space-y-4">
        <Reveal>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Active Projects — {filteredCards.length} Project{filteredCards.length === 1 ? '' : 's'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: 'ALL', label: `All (${projects.length})` },
                { id: 'on_track', label: `On Track (${healthSummary.onTrack})` },
                { id: 'attention', label: `Attention (${healthSummary.attention})` },
                { id: 'at_risk', label: `At Risk (${healthSummary.atRisk})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setHealthFilter(pill.id)}
                  className={`px-3 py-1 rounded-full font-medium transition-colors ${
                    healthFilter === pill.id
                      ? 'bg-[#1a7cf2] text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <ScrollStagger className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredCards.map((p) => {
            const hc = healthMap.get(p.id);
            const riskLevel = hc?.riskLevel ?? 'LOW';
            const riskStat =
              riskLevel === 'CRITICAL'
                ? { label: 'Critical Risk', tone: 'rose' }
                : riskLevel === 'HIGH'
                ? { label: 'High Risk', tone: 'rose' }
                : riskLevel === 'MEDIUM'
                ? { label: 'Needs Attention', tone: 'amber' }
                : { label: 'On Track', tone: 'emerald' };

            return (
              <ScrollStaggerItem key={p.id} className="h-full">
                <DashboardEntityCard
                  title={p.title}
                  subtitle={p.advisor?.email ?? 'Advisor Assignment Pending'}
                  meta={`${p.projectCode} · ${p.teamName} (${p.departmentCode})`}
                  avatarName={p.teamName}
                  avatarTone={
                    riskLevel === 'HIGH' || riskLevel === 'CRITICAL'
                      ? 'amber'
                      : riskLevel === 'MEDIUM'
                      ? 'indigo'
                      : 'blue'
                  }
                  leftStat={{
                    label: `${p.progressPercentage}% Complete`,
                    tone: 'blue',
                  }}
                  rightStat={riskStat}
                  members={p.members.map((m) => m.fullName)}
                  actionLabel="View Details"
                  onAction={() => {
                    if (hc) {
                      setSelectedHealth(hc);
                    } else {
                      navigate('/admin/projects');
                    }
                  }}
                />
              </ScrollStaggerItem>
            );
          })}
        </ScrollStagger>
      </div>

      {/* Upcoming Deadlines + Recent Notifications + Defense Schedule */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 card-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Upcoming Deadlines
              </h2>
            </div>
            <Link
              to="/admin/milestones"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              View all →
            </Link>
          </div>
          {deadlines.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No pending milestone deadlines across active teams.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deadlines.slice(0, 4).map((d) => (
                <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                      {d.projectCode} · {d.title}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">
                      Due {d.dueDate} · {d.teamName}
                    </div>
                  </div>
                  <DeadlineStatusBadge status={d.deadlineStatus} daysRemaining={d.daysRemaining} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 card-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Recent Notifications
              </h2>
            </div>
            <Link
              to="/admin/notifications"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              Center →
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No recent alerts.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.slice(0, 4).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigate(resolveNotificationEntityRoute('DEPARTMENT_HEAD', n.relatedEntityType))}
                  className="w-full py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 text-left hover:opacity-80"
                >
                  <span
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      n.isRead ? 'bg-slate-300 dark:bg-slate-700' : 'bg-[#1a7cf2]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                      {n.title}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-3 card-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Defense Schedule
              </h2>
            </div>
            <Link
              to="/admin/defenses"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              Timetable →
            </Link>
          </div>
          {defenses.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No defense slots booked yet.</p>
          ) : (
            <div className="space-y-2.5">
              {defenses.slice(0, 3).map((df) => (
                <div
                  key={df.id}
                  className="rounded-lg bg-[#f5f6fa] dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <div className="font-mono-tabular font-bold text-[#1a7cf2] dark:text-blue-400">
                    {df.defenseDate} · {df.startTime}–{df.endTime}
                  </div>
                  <div className="font-semibold text-slate-800 dark:text-white truncate mt-0.5">
                    {df.teamName} ({df.projectCode})
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {df.mode === 'IN_PERSON' ? df.roomCode ?? 'TBA' : 'Online Session'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </Reveal>

      {/* Analytics Charts */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card-surface p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Project Lifecycle Pipeline
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Current distribution across active statuses
              </p>
            </div>
            <Link
              to="/admin/projects"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              All Projects →
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={statusChartData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc' }}
                />
                <Bar
                  dataKey="count"
                  name="Projects"
                  fill={isDark ? '#29a8f0' : '#229ae6'}
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Faculty Credit-Hour Workload (BR-04)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Lecture teaching hours plus supervision credit equivalents
              </p>
            </div>
            <Link
              to="/admin/advisors"
              className="text-xs font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline whitespace-nowrap"
            >
              Workload Details →
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadChartData} margin={{ top: 4, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : '#f8fafc' }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px', color: tickColor }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar
                  dataKey="Teaching"
                  name="Teaching Credits"
                  stackId="a"
                  fill={isDark ? '#38bdf8' : '#1f4e78'}
                  barSize={28}
                />
                <Bar
                  dataKey="Supervision"
                  name="Supervision Credits"
                  stackId="a"
                  fill={isDark ? '#229ae6' : '#229ae6'}
                  radius={[6, 6, 0, 0]}
                  barSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        </div>
      </Reveal>

      {/* Quick Actions */}
      <ScrollStagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {governanceActions.map((act) => {
          const Icon = act.icon;
          return (
            <ScrollStaggerItem key={act.to}>
              <Link
                to={act.to}
                className="card-surface surface-3d p-4 hover:border-[#229ae6]/55 hover:bg-[#f0f7fd] dark:hover:bg-[#132945] transition-all duration-300 group flex items-center justify-between gap-3 h-full rounded-[1.25rem]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${act.accent}`}>
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0f2537] dark:text-white group-hover:text-[#0b639c] dark:group-hover:text-[#38bdf8] truncate">
                      {act.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{act.desc}</div>
                  </div>
                </div>
                <span className="w-8 h-8 rounded-full bg-[#e8f4fc] dark:bg-white/10 text-[#1f4e78] dark:text-white group-hover:bg-gradient-to-br group-hover:from-[#229ae6] group-hover:to-[#1f4e78] group-hover:text-white group-hover:rotate-45 grid place-items-center shrink-0 transition-all duration-300">
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </Link>
            </ScrollStaggerItem>
          );
        })}
      </ScrollStagger>

      {/* Project Health Details Modal */}
      <Modal
        open={Boolean(selectedHealth)}
        title={selectedHealth ? `${selectedHealth.projectCode} — Early Warning Details` : ''}
        subtitle={
          selectedHealth
            ? `${selectedHealth.teamName} · Advisor: ${selectedHealth.advisorName ?? 'Unassigned'}`
            : undefined
        }
        onClose={() => setSelectedHealth(null)}
      >
        {selectedHealth && (
          <div className="space-y-4">
            <ProjectHealthCard assessment={selectedHealth} />
            {projectMap.get(selectedHealth.projectId) && (
              <div className="flex justify-end gap-2.5 pt-2">
                <Link to="/admin/milestones" className="btn-secondary text-xs">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Deadlines &amp; Health</span>
                </Link>
                <Link to="/admin/projects" className="btn-primary text-xs">
                  <span>Manage Project</span>
                </Link>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
