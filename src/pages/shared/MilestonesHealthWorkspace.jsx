import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  AlertBanner,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
} from '../../components/ui';
import {
  DeadlineStatusBadge,
  ProjectHealthCard,
} from '../../components/shared/ProjectHealthWidgets';
import { MILESTONE_TYPE_LABELS, MILESTONE_TYPES } from '../../utils/domainRules';

export function MilestonesHealthWorkspace() {
  const { user } = useAuth();
  const canManage = user?.role === 'DEPARTMENT_HEAD' || user?.role === 'ADVISOR';
  const isStudent = user?.role === 'STUDENT';

  const [tab, setTab] = useState('deadlines');
  const [milestones, setMilestones] = useState([]);
  const [deadlineSummary, setDeadlineSummary] = useState({
    total: 0,
    upcoming: 0,
    dueSoon: 0,
    overdue: 0,
    completed: 0,
  });
  const [warningConfig, setWarningConfig] = useState({
    warningDays: 7,
    urgentWarningDays: 3,
    finalWarningDays: 1,
  });

  const [healthCards, setHealthCards] = useState([]);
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

  const [projects, setProjects] = useState([]);
  const [deadlineStatusFilter, setDeadlineStatusFilter] = useState('ALL');
  const [riskBucketFilter, setRiskBucketFilter] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [banner, setBanner] = useState(null);

  const [openModal, setOpenModal] = useState(false);
  const [formProjectId, setFormProjectId] = useState('');
  const [formType, setFormType] = useState('METHODOLOGY');
  const [formTitle, setFormTitle] = useState('');
  const [formDueDate, setFormDueDate] = useState('2026-12-15');
  const [formWeight, setFormWeight] = useState('10');
  const [formDesc, setFormDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const [submitMilestone, setSubmitMilestone] = useState(null);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [reviewMilestone, setReviewMilestone] = useState(null);
  const [reviewStatus, setReviewStatus] = useState('COMPLETED');
  const [reviewComments, setReviewComments] = useState('');

  const loadAll = async () => {
    try {
      setLoading(true);
      const [mRes, hRes, pRes] = await Promise.all([
        apiClient.get('/milestones'),
        apiClient.get('/projects/health'),
        apiClient.get('/projects'),
      ]);
      setMilestones(mRes.data.milestones);
      setDeadlineSummary(mRes.data.summary);
      setWarningConfig(mRes.data.warningConfig);
      setHealthCards(hRes.data.assessments);
      setHealthSummary(hRes.data.summary);
      setProjects(pRes.data.projects);
      if (pRes.data.projects.length > 0 && !formProjectId) {
        setFormProjectId(String(pRes.data.projects[0].id));
      }
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleComplete = async (m) => {
    try {
      await apiClient.patch(`/milestones/${m.id}/complete`, { isCompleted: !m.isCompleted });
      setBanner({
        kind: 'success',
        text: !m.isCompleted
          ? `"${m.title}" marked completed and health recalculated.`
          : `"${m.title}" reopened for tracking.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const handleRecalculate = async () => {
    setRecalculating(true);
    setBanner(null);
    try {
      const res = await apiClient.post(
        '/projects/health/recalculate'
      );
      setBanner({
        kind: 'success',
        text: `Health sweep evaluated ${res.data.assessed} project(s) (${res.data.highOrCritical} high/critical risk).`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setRecalculating(false);
    }
  };

  const handleCreateMilestone = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/milestones', {
        projectId: Number(formProjectId),
        milestoneType: formType,
        title: formTitle.trim(),
        dueDate: formDueDate,
        weightPercent: Number(formWeight || 0),
        isCustom: formType === 'CUSTOM',
        description: formDesc.trim() || null,
      });
      setOpenModal(false);
      setFormTitle('');
      setFormDesc('');
      setBanner({ kind: 'success', text: 'Milestone deadline created and team notified.' });
      await loadAll();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    if (!submitMilestone) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.patch(`/milestones/${submitMilestone.id}/submit`, {
        submissionNotes: submissionNotes.trim() || null,
      });
      setSubmitMilestone(null);
      setSubmissionNotes('');
      setBanner({ kind: 'success', text: `Milestone "${submitMilestone.title}" submitted for advisor review.` });
      await loadAll();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleAdvisorReview = async (e) => {
    e.preventDefault();
    if (!reviewMilestone) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiClient.patch(`/milestones/${reviewMilestone.id}/review`, {
        status: reviewStatus,
        reviewComments: reviewComments.trim() || null,
      });
      setReviewMilestone(null);
      setReviewComments('');
      setBanner({
        kind: 'success',
        text: `Milestone updated to ${reviewStatus.replace('_', ' ')}. Auto-calculated progress: ${res.data.progressPercentage ?? '—'}%.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const filteredMilestones = milestones.filter(
    (m) => deadlineStatusFilter === 'ALL' || m.deadlineStatus === deadlineStatusFilter
  );

  const filteredHealth = healthCards.filter((h) => {
    if (riskBucketFilter === 'ALL') return true;
    if (riskBucketFilter === 'AT_RISK') return h.riskLevel === 'HIGH' || h.riskLevel === 'CRITICAL';
    return h.riskLevel === riskBucketFilter;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Early Warning & Deadlines"
        title="Automated Deadlines & Project Health"
        subtitle={`Tracks structured project milestones (Warning: ${warningConfig.warningDays}d · Urgent: ${warningConfig.urgentWarningDays}d · Final: ${warningConfig.finalWarningDays}d) and continuously scores project health risks.`}
        action={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={recalculating}
                onClick={handleRecalculate}
                className="btn-secondary text-xs"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${recalculating ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{recalculating ? 'Evaluating...' : 'Recalculate Health'}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpenModal(true)}
                className="btn-primary text-xs sm:text-sm"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Milestone</span>
              </button>
            </div>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70">
          <button
            type="button"
            onClick={() => setTab('deadlines')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              tab === 'deadlines'
                ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upcoming &amp; Overdue Deadlines ({deadlineSummary.total})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('health')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              tab === 'health'
                ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Project Health Assessments ({healthSummary.total})</span>
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : tab === 'deadlines' ? (
        <div className="space-y-4">
          {/* Deadline Status Filter Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { id: 'ALL', label: 'All Milestones', count: deadlineSummary.total, cls: 'text-[#0a2540] dark:text-white' },
              { id: 'UPCOMING', label: 'Upcoming', count: deadlineSummary.upcoming, cls: 'text-slate-700 dark:text-slate-300' },
              { id: 'DUE_SOON', label: 'Due Soon', count: deadlineSummary.dueSoon, cls: 'text-amber-700 dark:text-amber-300' },
              { id: 'OVERDUE', label: 'Overdue', count: deadlineSummary.overdue, cls: 'text-rose-700 dark:text-rose-300' },
              { id: 'COMPLETED', label: 'Completed', count: deadlineSummary.completed, cls: 'text-emerald-700 dark:text-emerald-300' },
            ].map((chip) => {
              const active = deadlineStatusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setDeadlineStatusFilter(chip.id)}
                  className={`card-surface p-3.5 text-left transition-all ${
                    active ? 'ring-2 ring-indigo-600 dark:ring-indigo-400' : 'hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {chip.label}
                  </div>
                  <div className={`mt-1 text-xl font-bold font-mono-tabular ${chip.cls}`}>
                    {chip.count}
                  </div>
                </button>
              );
            })}
          </div>

          {filteredMilestones.length === 0 ? (
            <EmptyState
              title="No milestones match this filter"
              description="Adjust your filter or add structured milestone deadlines for your active projects."
              icon={CalendarClock}
            />
          ) : (
            <div className="card-surface overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                    <th className="py-3 px-5">Project &amp; Team</th>
                    <th className="py-3 px-4">Milestone Deliverable</th>
                    <th className="py-3 px-4">Weight</th>
                    <th className="py-3 px-4">Workflow Status</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4">Deadline State</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                  {filteredMilestones.map((m) => (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                          {m.projectCode} · {m.teamName}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate max-w-xs">
                          {m.projectTitle}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0a2540] dark:text-white flex items-center gap-1.5">
                          <span>{m.title}</span>
                          {m.isCustom && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10px] font-semibold">
                              Custom
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {MILESTONE_TYPE_LABELS[m.milestoneType] ?? m.milestoneType}
                        </div>
                        {m.reviewComments && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                            Advisor note: {m.reviewComments}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-xs font-bold text-[#0a2540] dark:text-white whitespace-nowrap">
                        {m.weightPercent ?? 10}%
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            (m.status || (m.isCompleted ? 'COMPLETED' : 'NOT_STARTED')) === 'COMPLETED'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : m.status === 'SUBMITTED'
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                              : m.status === 'REVISION_REQUIRED'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {(m.status || (m.isCompleted ? 'COMPLETED' : 'NOT_STARTED')).replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {m.dueDate}
                      </td>
                      <td className="py-3.5 px-4">
                        <DeadlineStatusBadge
                          status={m.deadlineStatus}
                          daysRemaining={m.daysRemaining}
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewMilestone(m);
                                setReviewStatus(m.isCompleted ? 'COMPLETED' : 'COMPLETED');
                                setReviewComments(m.reviewComments || '');
                              }}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Review
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(m)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{m.isCompleted ? 'Reopen' : 'Done'}</span>
                            </button>
                          </div>
                        ) : isStudent && !m.isCompleted ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSubmitMilestone(m);
                              setSubmissionNotes(m.submissionNotes || '');
                            }}
                            className="btn-primary px-3 py-1 text-xs"
                          >
                            {m.status === 'SUBMITTED' ? 'Update Submission' : 'Submit'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Health Bucket Summary Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: 'ALL', label: 'All Projects', count: healthSummary.total, cls: 'text-[#0a2540] dark:text-white' },
              { id: 'LOW', label: 'On Track (Low)', count: healthSummary.onTrack, cls: 'text-emerald-700 dark:text-emerald-300' },
              { id: 'MEDIUM', label: 'Needs Attention', count: healthSummary.attention, cls: 'text-amber-700 dark:text-amber-300' },
              { id: 'AT_RISK', label: 'At Risk (High / Critical)', count: healthSummary.atRisk, cls: 'text-rose-700 dark:text-rose-300' },
            ].map((b) => {
              const active = riskBucketFilter === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setRiskBucketFilter(b.id)}
                  className={`card-surface p-4 text-left transition-all ${
                    active ? 'ring-2 ring-indigo-600 dark:ring-indigo-400' : ''
                  }`}
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {b.label}
                  </div>
                  <div className={`mt-1 text-2xl font-bold font-mono-tabular ${b.cls}`}>
                    {b.count}
                  </div>
                </button>
              );
            })}
          </div>

          {filteredHealth.length === 0 ? (
            <EmptyState
              title="No projects in this health category"
              description="Try selecting another risk threshold bucket above."
              icon={ShieldAlert}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredHealth.map((assessment) => (
                <ProjectHealthCard key={assessment.projectId} assessment={assessment} />
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={openModal}
        title="Schedule Project Milestone"
        subtitle="Deadlines drive automated reminder alerts and early-warning risk scoring."
        onClose={() => setOpenModal(false)}
      >
        <form onSubmit={handleCreateMilestone} className="space-y-4">
          <div>
            <label htmlFor="ms-proj" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Project
            </label>
            <select
              id="ms-proj"
              value={formProjectId}
              onChange={(e) => setFormProjectId(e.target.value)}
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
            <div>
              <label htmlFor="ms-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Milestone Stage
              </label>
              <select
                id="ms-type"
                value={formType}
                onChange={(e) => setFormType(e.target.value)}
                className="input-field mt-1"
              >
                {MILESTONE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {MILESTONE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ms-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Due Date
              </label>
              <input
                id="ms-date"
                type="date"
                required
                value={formDueDate}
                onChange={(e) => setFormDueDate(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="ms-weight" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Weight (%)
              </label>
              <input
                id="ms-weight"
                type="number"
                min={0}
                max={100}
                step="0.5"
                required
                value={formWeight}
                onChange={(e) => setFormWeight(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ms-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Milestone Title
            </label>
            <input
              id="ms-title"
              type="text"
              required
              minLength={3}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g., Methodology & Architecture Sign-Off"
              className="input-field mt-1"
            />
          </div>

          <div>
            <label htmlFor="ms-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Deliverable Notes (Optional)
            </label>
            <textarea
              id="ms-desc"
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="input-field mt-1"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Creating...' : 'Create Milestone'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(submitMilestone)}
        title={`Submit Milestone: ${submitMilestone?.title ?? ''}`}
        subtitle="SRS FR-96: Submit deliverable notes so your advisor can approve or request revisions."
        onClose={() => setSubmitMilestone(null)}
      >
        <form onSubmit={handleStudentSubmit} className="space-y-4">
          <div>
            <label htmlFor="ms-sub-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Submission Summary / Reference Link
            </label>
            <textarea
              id="ms-sub-notes"
              rows={3}
              value={submissionNotes}
              onChange={(e) => setSubmissionNotes(e.target.value)}
              placeholder="Summarize completed deliverable or reference uploaded document..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSubmitMilestone(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Submitting...' : 'Submit for Approval'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reviewMilestone)}
        title={`Review Milestone: ${reviewMilestone?.title ?? ''}`}
        subtitle="Completing a weighted milestone automatically updates project progress (SRS FR-98)."
        onClose={() => setReviewMilestone(null)}
      >
        <form onSubmit={handleAdvisorReview} className="space-y-4">
          <div>
            <label htmlFor="ms-rev-status" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Milestone Status
            </label>
            <select
              id="ms-rev-status"
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
              className="input-field mt-1"
            >
              <option value="COMPLETED">COMPLETED (Approve &amp; Add Weight to Progress)</option>
              <option value="REVISION_REQUIRED">REVISION_REQUIRED (Return to Student Team)</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
            </select>
          </div>
          <div>
            <label htmlFor="ms-rev-comments" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Advisor Feedback
            </label>
            <textarea
              id="ms-rev-comments"
              rows={3}
              value={reviewComments}
              onChange={(e) => setReviewComments(e.target.value)}
              placeholder="Notes on quality or required revisions..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setReviewMilestone(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
