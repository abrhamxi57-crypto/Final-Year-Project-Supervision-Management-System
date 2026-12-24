import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  LoadingRows,
  PageHeader,
  StatusLabel,
} from '../../components/ui';

export function ExaminerProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/projects')
      .then((res) => setProjects(res.data.projects))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={3} />;
  if (error) return <AlertBanner kind="error" message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Examination Dossiers"
        title="Assigned Projects for Examination"
        subtitle="Full project abstracts, team rosters, and advisor details for projects assigned to your examination panel."
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No assigned projects"
          description="You will be notified when the department head assigns a qualified final-year project to you."
        />
      ) : (
        <div className="space-y-4">
          {projects.map((p) => (
            <div key={p.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                    {p.projectCode} · {p.teamCode} ({p.teamName}) · {p.departmentName}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#0a2540] dark:text-white">
                    {p.title}
                  </h2>
                </div>
                <StatusLabel status={p.status} />
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {p.abstract}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <div>
                  Advisor:{' '}
                  <span className="font-semibold text-[#0a2540] dark:text-white">
                    {p.advisor?.fullName ?? 'Unassigned'}
                  </span>
                  {' · '}
                  Team ({p.members.length}): {p.members.map((m) => m.fullName).join(', ')}
                </div>
                <div className="flex items-center gap-2.5">
                  <Link to="/examiner/documents" className="btn-secondary px-3 py-1.5 text-xs">
                    View Documents
                  </Link>
                  <Link to="/examiner/evaluate" className="btn-primary px-3 py-1.5 text-xs">
                    Open Evaluation Form →
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ExaminerDefensesPage() {
  const [defenses, setDefenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/defenses')
      .then((res) => setDefenses(res.data.defenses))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={3} />;
  if (error) return <AlertBanner kind="error" message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Defense Sessions"
        title="Defense Schedule Information"
        subtitle="Dates, times, room allocations, and online meeting URLs for your assigned defense panels."
      />

      {defenses.length === 0 ? (
        <EmptyState
          title="No defenses scheduled yet"
          description="Your upcoming in-person and online defense slots will appear here once scheduled by the department."
          icon={Calendar}
        />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Project</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Room / Online Link</th>
                <th className="py-3 px-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {defenses.map((d) => (
                <tr
                  key={d.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {d.projectCode} · {d.teamName}
                    </div>
                    <div className="font-semibold text-[#0a2540] dark:text-white mt-0.5">
                      {d.projectTitle}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    <div className="font-semibold">{d.defenseDate}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {d.startTime} – {d.endTime}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-800 dark:text-slate-200">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {d.mode === 'IN_PERSON' ? 'In-Person' : 'Online'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    {d.mode === 'IN_PERSON'
                      ? `${d.roomCode ?? 'TBA'} (${d.building ?? ''})`
                      : d.onlineMeetingLink ?? 'Pending'}
                  </td>
                  <td className="py-3.5 px-5">
                    <StatusLabel status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
