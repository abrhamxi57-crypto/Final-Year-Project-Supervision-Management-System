import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Calendar,
  CalendarClock,
  FileText,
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
import { EmptyState, Modal } from '../../components/ui';
import {
  DeadlineStatusBadge,
  ProjectHealthCard,
} from '../../components/shared/ProjectHealthWidgets';
import {
  DashboardControlBar,
  DashboardInsightPanel,
  DashboardSectionHeader,
  DashboardTicketCard,
} from '../../components/shared/UnifiedDashboardShell';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import { Reveal } from '../../components/motion/Primitives';
import { formatRelativeTime, resolveNotificationEntityRoute } from '../../utils/navigationHelpers';
import { PROJECT_STATUS_LABELS } from '../../utils/domainRules';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[var(--surface-elevated)] border border-[var(--border-hairline)] rounded-xl shadow-lg px-3.5 py-2.5 text-xs">
      <div className="font-semibold text-[var(--text-ink)] mb-1.5">{label}</div>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#d49e2a' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--text-ink)]">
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

  const [search, setSearch] = useState('');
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
    return <BrandedLoader label="Loading department command hub..." />;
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

  const q = search.trim().toLowerCase();
  const filteredProjects = projects.filter((p) => {
    const risk = healthMap.get(p.id)?.riskLevel ?? 'LOW';
    const filterMatch =
      healthFilter === 'on_track'
        ? risk === 'LOW'
        : healthFilter === 'attention'
        ? risk === 'MEDIUM'
        : healthFilter === 'at_risk'
        ? risk === 'HIGH' || risk === 'CRITICAL'
        : true;
    const textMatch =
      !q ||
      `${p.title} ${p.projectCode} ${p.teamName} ${p.departmentCode} ${p.advisor?.fullName ?? ''}`
        .toLowerCase()
        .includes(q);
    return filterMatch && textMatch;
  });

  const onTrackPct =
    projects.length > 0 ? Math.round((healthSummary.onTrack / projects.length) * 100) : 100;

  const statusChartData = summary.statusBreakdown.map((item) => ({
    name: PROJECT_STATUS_LABELS[item.status] ?? item.status,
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
      title: 'Form Project Team',
      desc: 'Group 3–4 unassigned students (BR-01)',
    },
    {
      to: '/admin/proposals',
      icon: FileText,
      title: 'Review Proposals',
      desc: 'Approve titles with revision tracking',
    },
    {
      to: '/admin/examiners',
      icon: ShieldCheck,
      title: 'Assign Examiners',
      desc: 'Confidential panel assignments (BR-06)',
    },
    {
      to: '/admin/settings',
      icon: Settings,
      title: 'Policy Settings',
      desc: 'Thresholds & warning schedules',
    },
  ];

  const gridStroke = isDark ? 'rgba(180, 212, 212, 0.12)' : '#e6eeee';
  const tickColor = isDark ? '#9fb5b5' : '#5c7070';

  return (
    <div className="space-y-5">
      {/* Unified 2-Row Top White Control Bar */}
      <DashboardControlBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search projects, teams, advisors, or codes..."
        onSwapOrReset={() => {
          setSearch('');
          setHealthFilter('ALL');
        }}
        contextLabel="School of Computing"
        dateLabel={`${s.scheduledDefenses} SCHEDULED DEFENSES`}
        countLabel={`${s.totalStudents} STUDENTS · ${s.totalTeams} TEAMS`}
        modeTabs={[
          { id: 'ALL', label: `All (${projects.length})` },
          { id: 'on_track', label: `On Track (${healthSummary.onTrack})` },
          { id: 'attention', label: `Attention (${healthSummary.attention})` },
          { id: 'at_risk', label: `At Risk (${healthSummary.atRisk})` },
        ]}
        activeMode={healthFilter}
        onModeChange={setHealthFilter}
        secondaryPillLabel="Analytics"
        secondaryPillTo="/admin/analytics"
        ctaLabel="Schedule Defense"
        ctaTo="/admin/defenses"
      />

      {/* Section Title Row */}
      <DashboardSectionHeader
        title="Active Projects"
        count={filteredProjects.length}
        rightActions={
          <>
            <Link
              to="/admin/advisors"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#d49e2a] transition-colors shadow-xs"
            >
              Advisors ({advisors.length})
            </Link>
            <Link
              to="/admin/projects"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#d49e2a] transition-colors shadow-xs"
            >
              All Projects
            </Link>
          </>
        }
      />

      {/* Signature 68% / 32% Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 space-y-3.5">
          {filteredProjects.length === 0 ? (
            <EmptyState
              title="No matching projects"
              description="Try clearing your search or switching health filters."
            />
          ) : (
            filteredProjects.map((p) => {
              const hc = healthMap.get(p.id);
              const riskLevel = hc?.riskLevel ?? 'LOW';
              const riskTone =
                riskLevel === 'CRITICAL' || riskLevel === 'HIGH'
                  ? 'danger'
                  : riskLevel === 'MEDIUM'
                  ? 'warning'
                  : 'positive';

              return (
                <DashboardTicketCard
                  key={p.id}
                  avatarName={p.teamName}
                  badgeText={p.departmentCode || 'FYP'}
                  leftCode={p.projectCode}
                  leftSub={p.teamName}
                  middleTop={`${p.progressPercentage}% COMPLETE`}
                  middleMain={riskLevel === 'LOW' ? 'ON TRACK' : `${riskLevel} RISK`}
                  middleSub={p.status.replace(/_/g, ' ')}
                  rightCode={p.defenseQualificationStatus === 'QUALIFIED' ? 'QUALIFIED' : 'ACTIVE'}
                  rightSub={p.advisor?.fullName ?? 'Unassigned'}
                  highlightValue={`${p.progressPercentage}%`}
                  highlightTone={riskTone}
                  actionLabel="VIEW DETAILS"
                  onAction={() => {
                    if (hc) {
                      setSelectedHealth(hc);
                    } else {
                      navigate('/admin/projects');
                    }
                  }}
                  members={p.members.map((m) => m.fullName)}
                  footerRight={p.title}
                />
              );
            })
          )}
        </div>

        <div className="lg:col-span-4">
          <DashboardInsightPanel
            fromTopLabel="FROM"
            fromCode="PROP"
            middleStatus={`${s.activeProjects} ACTIVE`}
            toTopLabel="TO"
            toCode="DEFENSE"
            filterPills={[
              { id: 'ALL', label: 'All' },
              { id: 'on_track', label: 'Healthy' },
              { id: 'at_risk', label: 'At Risk' },
            ]}
            activePill={healthFilter === 'attention' ? 'at_risk' : healthFilter}
            onPillChange={setHealthFilter}
            gaugeLabel="PORTFOLIO ON TRACK"
            gaugeValue={onTrackPct}
            gaugeMinLabel={`${healthSummary.onTrack} HEALTHY`}
            gaugeMaxLabel={`${healthSummary.atRisk} AT RISK`}
            footerNote={`${s.qualifiedForDefense} qualified for defense · ${s.scheduledDefenses} defense session(s) scheduled across 5 School of Computing departments.`}
          />
        </div>
      </div>

      {/* Supporting Deadlines + Notifications + Defense Schedule */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#d49e2a]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Upcoming Deadlines
                </h3>
              </div>
              <Link
                to="/admin/milestones"
                className="text-[11px] font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline"
              >
                View all →
              </Link>
            </div>
            {deadlines.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No pending milestone deadlines across active teams.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {deadlines.slice(0, 4).map((d) => (
                  <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-ink)] truncate">
                        {d.projectCode} · {d.title}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                        Due {d.dueDate} · {d.teamName}
                      </div>
                    </div>
                    <DeadlineStatusBadge status={d.deadlineStatus} daysRemaining={d.daysRemaining} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#d49e2a]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Recent Notifications
                </h3>
              </div>
              <Link
                to="/admin/notifications"
                className="text-[11px] font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline"
              >
                Center →
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No recent alerts.</p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {notifications.slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => navigate(resolveNotificationEntityRoute('DEPARTMENT_HEAD', n.relatedEntityType))}
                    className="w-full py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 text-left hover:opacity-80"
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        n.isRead ? 'bg-slate-300 dark:bg-slate-600' : 'bg-[#d49e2a]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-ink)] truncate">
                        {n.title}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                        {formatRelativeTime(n.createdAt)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#d49e2a]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Defense Schedule
                </h3>
              </div>
              <Link
                to="/admin/defenses"
                className="text-[11px] font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline"
              >
                Timetable →
              </Link>
            </div>
            {defenses.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No defense slots booked yet.</p>
            ) : (
              <div className="space-y-2.5">
                {defenses.slice(0, 3).map((df) => (
                  <div
                    key={df.id}
                    className="rounded-2xl bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="font-mono-tabular font-bold text-[#c6911e] dark:text-[#dfb044]">
                      {df.defenseDate} · {df.startTime}–{df.endTime}
                    </div>
                    <div className="font-semibold text-[var(--text-ink)] truncate mt-0.5">
                      {df.teamName} ({df.projectCode})
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {df.mode === 'IN_PERSON' ? df.roomCode ?? 'TBA' : 'Online Session'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Reveal>

      {/* Restyled Slate-Teal & Gold Charts */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[var(--surface-elevated)] rounded-[20px] p-6 border border-[var(--border-hairline)] shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Project Lifecycle Pipeline
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Current distribution across active statuses
                </p>
              </div>
              <Link
                to="/admin/projects"
                className="text-[11px] font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline whitespace-nowrap"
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
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : '#f2f6f6' }}
                  />
                  <Bar
                    dataKey="count"
                    name="Projects"
                    fill="#3f5a5a"
                    radius={[0, 8, 8, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-[var(--surface-elevated)] rounded-[20px] p-6 border border-[var(--border-hairline)] shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Faculty Credit-Hour Workload (BR-04)
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Lecture teaching hours plus supervision credit equivalents
                </p>
              </div>
              <Link
                to="/admin/advisors"
                className="text-[11px] font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline whitespace-nowrap"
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
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : '#f2f6f6' }}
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
                    fill="#3f5a5a"
                    barSize={28}
                  />
                  <Bar
                    dataKey="Supervision"
                    name="Supervision Credits"
                    stackId="a"
                    fill="#d49e2a"
                    radius={[8, 8, 0, 0]}
                    barSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {governanceActions.map((act) => {
          const Icon = act.icon;
          return (
            <Link
              key={act.to}
              to={act.to}
              className="bg-[var(--surface-elevated)] rounded-[18px] p-4 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] hover:border-[#d49e2a] transition-all group flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[var(--surface-muted)] text-[#3f5a5a] dark:text-[#dfb044] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-ink)] truncate">{act.title}</div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">{act.desc}</div>
                </div>
              </div>
              <span className="w-8 h-8 rounded-full bg-[#3f5a5a] group-hover:bg-[#d49e2a] text-white grid place-items-center shrink-0 transition-colors">
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>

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
