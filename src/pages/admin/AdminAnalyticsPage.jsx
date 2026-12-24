import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, RotateCcw } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useTheme } from '../../context/ThemeContext';
import {
  AlertBanner,
  LoadingRows,
  PageHeader,
  ProgressBar,
  StatMetric,
} from '../../components/ui';
import { ALL_PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../../utils/domainRules';

function AnalyticsTooltip({
  active,
  payload,
  label,
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg px-3.5 py-2.5 text-xs">
      <div className="font-semibold text-[#0a2540] dark:text-white mb-1.5">{label}</div>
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
            <span className="font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const HEALTH_COLORS = {
  LOW: '#10b981',
  MEDIUM: '#f59e0b',
  HIGH: '#ef4444',
  CRITICAL: '#991b1b',
};

export function AdminAnalyticsPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [academicYear, setAcademicYear] = useState('');
  const [semester, setSemester] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [program, setProgram] = useState('');
  const [status, setStatus] = useState('');
  const [advisorId, setAdvisorId] = useState('');
  const [health, setHealth] = useState('');
  const [defenseStatus, setDefenseStatus] = useState('');

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get('/analytics/department', {
        params: {
          academicYear: academicYear || undefined,
          semester: semester || undefined,
          departmentId: departmentId || undefined,
          program: program || undefined,
          status: status || undefined,
          advisorId: advisorId || undefined,
          health: health || undefined,
          defenseStatus: defenseStatus || undefined,
        },
      });
      setData(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [academicYear, semester, departmentId, program, status, advisorId, health, defenseStatus]);

  const resetFilters = () => {
    setAcademicYear('');
    setSemester('');
    setDepartmentId('');
    setProgram('');
    setStatus('');
    setAdvisorId('');
    setHealth('');
    setDefenseStatus('');
  };

  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.12)' : '#f1f5f9';
  const tickColor = isDark ? '#94a3b8' : '#475569';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Department Analytics"
        title="University Final-Year Project Analytics & Performance"
        subtitle="Real-time SQL-aggregated monitoring across departments, academic programs, project health risk, supervisor capacity, and completion trends."
        action={
          <button type="button" onClick={resetFilters} className="btn-secondary text-xs">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        }
      />

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      {/* 8-Dimension Filter Bar */}
      <div className="card-surface p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="an-year" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Academic Year
          </label>
          <select
            id="an-year"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="input-field mt-1 py-1.5 font-mono-tabular"
          >
            <option value="">All Academic Years</option>
            {(data?.filterOptions.academicYears ?? ['2026-2027']).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-sem" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Semester
          </label>
          <select
            id="an-sem"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Semesters</option>
            {(data?.filterOptions.semesters ?? ['Semester 1']).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-dept" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Department
          </label>
          <select
            id="an-dept"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Departments</option>
            {(data?.filterOptions.departments ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-prog" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Degree Program
          </label>
          <select
            id="an-prog"
            value={program}
            onChange={(e) => setProgram(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Programs</option>
            {(data?.filterOptions.programs ?? []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-status" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Project Status
          </label>
          <select
            id="an-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Statuses</option>
            {ALL_PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-adv" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Supervisor
          </label>
          <select
            id="an-adv"
            value={advisorId}
            onChange={(e) => setAdvisorId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Supervisors</option>
            {(data?.filterOptions.advisors ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="an-health" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Project Health
          </label>
          <select
            id="an-health"
            value={health}
            onChange={(e) => setHealth(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Health Levels</option>
            <option value="LOW">On Track (LOW)</option>
            <option value="MEDIUM">Needs Attention (MEDIUM)</option>
            <option value="AT_RISK">At Risk (HIGH + CRITICAL)</option>
            <option value="HIGH">High Risk Only</option>
            <option value="CRITICAL">Critical Risk Only</option>
          </select>
        </div>

        <div>
          <label htmlFor="an-def" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Defense Status
          </label>
          <select
            id="an-def"
            value={defenseStatus}
            onChange={(e) => setDefenseStatus(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Defense States</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="COMPLETED">Completed</option>
            <option value="RESCHEDULED">Rescheduled</option>
            <option value="UNSCHEDULED">Not Yet Scheduled</option>
          </select>
        </div>
      </div>

      {loading && !data ? (
        <LoadingRows rows={6} />
      ) : data ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <StatMetric label="Total Projects" value={data.kpis.totalProjects} icon={BarChart3} />
            <StatMetric label="Active" value={data.kpis.activeProjects} tone="accent" />
            <StatMetric label="Completed" value={data.kpis.completedProjects} tone="positive" />
            <StatMetric label="At Risk" value={data.kpis.atRiskProjects} tone="danger" />
            <StatMetric label="Awaiting Defense" value={data.kpis.awaitingDefense} tone="warning" />
            <StatMetric label="Pending Proposals" value={data.kpis.pendingProposals} />
            <StatMetric label="Unassigned" value={data.kpis.unassignedProjects} tone="warning" />
          </div>

          {/* Primary Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-6">
              <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                Projects by Lifecycle Stage
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                Grouped counts across proposal, supervision, revision, defense, and completion stages
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.projectsByStage} margin={{ top: 4, right: 16, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 11, fill: tickColor }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar
                      dataKey="count"
                      name="Projects"
                      fill={isDark ? '#29a8f0' : '#229ae6'}
                      radius={[6, 6, 0, 0]}
                      barSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                    Early-Warning Project Health Distribution
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Real-time risk classifications across filtered projects
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#e8f4fc] dark:bg-[#229ae6]/15 text-[#0b639c] dark:text-[#38bdf8] font-mono-tabular text-xs font-semibold">
                  Avg Progress: {data.kpis.avgProgressPercent}%
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.projectHealthDistribution} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                    <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Bar dataKey="count" name="Projects" radius={[0, 6, 6, 0]} barSize={22}>
                      {data.projectHealthDistribution.map((entry) => (
                        <Cell key={entry.level} fill={HEALTH_COLORS[entry.level] ?? '#229ae6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                    Completion Rate Trend
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Average progress completion trajectory and milestone clearance rate
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-tabular text-xs font-semibold">
                  Milestones Done: {data.kpis.milestoneCompletionRate}%
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.completionTrends} margin={{ top: 6, right: 16, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: tickColor }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="avgCompletion"
                      name="Avg Completion (%)"
                      stroke={isDark ? '#38bdf8' : '#1f4e78'}
                      fill={isDark ? '#29a8f0' : '#229ae6'}
                      fillOpacity={0.2}
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card-surface p-6">
              <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                Department Comparison
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                Active, completed, and at-risk projects across DBU School of Computing departments
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentComparison} margin={{ top: 4, right: 16, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 11, fill: tickColor }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                    <Tooltip content={<AnalyticsTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: tickColor }} iconType="circle" iconSize={8} />
                    <Bar dataKey="activeProjects" name="Active" fill={isDark ? '#29a8f0' : '#229ae6'} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="completedProjects" name="Completed" fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="atRiskProjects" name="At Risk" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Supervisor Workload Table */}
          <div className="card-surface overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                Supervisor Capacity &amp; Workload Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Combined teaching load and supervised team count compared against capacity limits
              </p>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                  <th className="py-3 px-5">Supervisor</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Teams</th>
                  <th className="py-3 px-4">Capacity Utilization</th>
                  <th className="py-3 px-4 text-right">Total Credits</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {data.supervisorWorkload.map((sw) => (
                  <tr key={sw.advisorId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-5 font-semibold text-[#0a2540] dark:text-white">
                      {sw.fullName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {sw.departmentName} ({sw.departmentCode})
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-[#0a2540] dark:text-white">
                      {sw.teamsAssigned} / {sw.maxCapacity}
                    </td>
                    <td className="py-3.5 px-4 w-52">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1">
                          <ProgressBar
                            value={sw.teamCapacityPercent}
                            size="sm"
                            tone={sw.teamCapacityPercent >= 100 ? 'amber' : 'blue'}
                          />
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300 w-10 text-right">
                          {sw.teamCapacityPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-semibold text-[#0a2540] dark:text-white">
                      {sw.totalCreditHours} cr ({sw.creditUtilizationPercent}%)
                    </td>
                    <td className="py-3.5 px-5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          sw.isOverloaded
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {sw.isOverloaded ? 'Overloaded' : 'Nominal'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
