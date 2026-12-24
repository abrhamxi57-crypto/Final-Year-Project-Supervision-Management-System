import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  formatDate,
  LoadingRows,
  Modal,
  PageHeader,
  ProgressBar,
  StatusLabel,
} from '../../components/ui';

export function ProgressWorkspace() {
  const [records, setRecords] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [completionPercent, setCompletionPercent] = useState('80');
  const [summary, setSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [prRes, projRes] = await Promise.all([
        apiClient.get('/progress'),
        apiClient.get('/projects'),
      ]);
      setRecords(prRes.data.progressRecords);
      setProjects(projRes.data.projects);
      if (projRes.data.projects.length > 0 && !projectId) {
        setProjectId(String(projRes.data.projects[0].id));
      }
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/progress', {
        projectId: Number(projectId),
        milestoneTitle: milestoneTitle.trim(),
        completionPercent: Number(completionPercent),
        summary: summary.trim(),
        blockers: blockers.trim() || null,
      });
      setOpen(false);
      setMilestoneTitle('');
      setSummary('');
      setBlockers('');
      setBanner({ kind: 'success', text: 'Progress milestone logged and project completion updated.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Milestone Tracking"
        title="Project Progress Monitoring"
        subtitle="Milestone completion tracking across supervised final-year projects."
        action={
          projects.length > 0 ? (
            <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Log Progress Update</span>
            </button>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {!loading && projects.length > 0 && (
        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {projects.map((p) => (
            <div
              key={p.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                    {p.projectCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{p.teamName}</span>
                  <StatusLabel status={p.status} />
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#0a2540] dark:text-white truncate">
                  {p.title}
                </div>
              </div>
              <div className="w-full sm:w-60 shrink-0">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    Overall Completion
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
                    {p.progressPercentage}%
                  </span>
                </div>
                <ProgressBar value={p.progressPercentage} />
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : records.length === 0 ? (
        <EmptyState
          title="No progress milestones logged yet"
          description="Record milestone updates to maintain a structured progress timeline for defense qualification."
        />
      ) : (
        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {records.map((r) => (
            <div
              key={r.id}
              className="p-6 space-y-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    {r.projectCode}
                  </span>
                  <span>Recorded by {r.recordedByName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{formatDate(r.recordedAt)}</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 ring-1 ring-inset ring-indigo-700/15 dark:ring-indigo-500/30 font-mono-tabular font-semibold">
                  {r.completionPercent}% complete
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#0a2540] dark:text-white">
                {r.milestoneTitle}
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {r.summary}
              </p>
              {r.blockers && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 text-xs font-medium">
                  Blockers: {r.blockers}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Log Progress Milestone"
        subtitle="Updates the project completion percentage and appends to the supervision timeline."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="prog-proj"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project
            </label>
            <select
              id="prog-proj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="input-field mt-1"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} — {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="prog-title"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Milestone Title
              </label>
              <input
                id="prog-title"
                type="text"
                required
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                placeholder="e.g., Integration Testing & Chapter 4 Draft"
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="prog-pct"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Completion (%)
              </label>
              <input
                id="prog-pct"
                type="number"
                min={0}
                max={100}
                required
                value={completionPercent}
                onChange={(e) => setCompletionPercent(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="prog-summary"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Summary of Work Completed
            </label>
            <textarea
              id="prog-summary"
              rows={3}
              required
              minLength={5}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="prog-blockers"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Blockers / Risks (Optional)
            </label>
            <input
              id="prog-blockers"
              type="text"
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="None or describe open dependency..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Progress'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
