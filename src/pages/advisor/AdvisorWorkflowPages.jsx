import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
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
  UserAvatar,
} from '../../components/ui';

export function AdvisorTeamsPage() {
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

  if (loading) return <LoadingRows rows={4} />;
  if (error) return <AlertBanner kind="error" message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Team Supervision"
        title="My Supervised Teams & Project Details"
        subtitle="Full student roster, project abstract, progress, and qualification state for each assigned project team."
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No assigned teams"
          description="You will see team details here once assigned by the department head."
        />
      ) : (
        <div className="space-y-5">
          {projects.map((p) => (
            <div key={p.id} className="card-surface p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                      {p.projectCode}
                    </span>
                    <span>
                      {p.teamCode} ({p.teamName})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{p.departmentName}</span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-bold text-[#0a2540] dark:text-white">
                    {p.title}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <StatusLabel status={p.status} />
                  <span className="font-mono-tabular text-sm font-bold text-indigo-600 dark:text-indigo-400">
                    {p.progressPercentage}%
                  </span>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {p.abstract}
              </p>

              <div className="max-w-sm space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Completion Progress</span>
                  <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    {p.progressPercentage}%
                  </span>
                </div>
                <ProgressBar value={p.progressPercentage} size="sm" />
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                  Team Members ({p.members.length} students)
                </h3>
                <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4">Student ID</th>
                        <th className="py-2.5 px-4">Name</th>
                        <th className="py-2.5 px-4">Email</th>
                        <th className="py-2.5 px-4">Team Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {p.members.map((m) => (
                        <tr
                          key={m.studentId}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-2.5 px-4 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                            {m.studentNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              <UserAvatar name={m.fullName} src={m.avatarUrl} size="sm" tone="blue" />
                              <span className="font-semibold text-[#0a2540] dark:text-white">
                                {m.fullName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-mono-tabular text-slate-600 dark:text-slate-400">
                            {m.email}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                            {m.roleInTeam}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProposalReviewWorkspace({ title = 'Proposal Review' }) {
  const { user } = useAuth();
  const isDeptHead = user?.role === 'DEPARTMENT_HEAD';
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState(isDeptHead ? 'APPROVED' : 'UNDER_REVIEW');
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/proposals');
      setProposals(res.data.proposals);
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.put(`/proposals/${selected.id}/status`, {
        status: decision,
        reviewComments: comments.trim(),
      });
      setSelected(null);
      setComments('');
      setBanner({
        kind: 'success',
        text: `Proposal marked ${decision}. Team notified and history preserved (BR-07).`,
      });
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
        eyebrow="Proposal Governance"
        title={title}
        subtitle={
          isDeptHead
            ? 'Approve, place under review, or reject project proposals. Approval automatically seeds the 10 weighted SRS milestones (30% initial completion).'
            : 'Review assigned proposals and record structured advisor feedback (FR-15: Final approval/rejection authority belongs to the Department Head).'
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : proposals.length === 0 ? (
        <EmptyState
          title="No proposals to review"
          description="Submitted project proposals will appear here."
        />
      ) : (
        <div className="space-y-4">
          {proposals.map((pr) => (
            <div key={pr.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                      {pr.projectCode}
                    </span>
                    <span>
                      {pr.teamCode} ({pr.teamName})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">v{pr.versionNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{formatDate(pr.submittedAt)}</span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-[#0a2540] dark:text-white">
                    {pr.title}
                  </h3>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusLabel status={pr.status} />
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(pr);
                      setDecision(isDeptHead ? 'APPROVED' : 'UNDER_REVIEW');
                      setComments(pr.reviewComments ?? '');
                    }}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    {isDeptHead ? 'Evaluate Proposal' : 'Add Review Comment'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-700 dark:text-slate-300">
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Problem
                  </span>
                  <span className="leading-relaxed">{pr.problemStatement}</span>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Objectives
                  </span>
                  <span className="leading-relaxed">{pr.objectives}</span>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Methodology
                  </span>
                  <span className="leading-relaxed">{pr.methodology}</span>
                </div>
              </div>

              {pr.reviewComments && (
                <div className="rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 px-4 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-[#0a2540] dark:text-white">
                    Last Review Note:{' '}
                  </span>
                  {pr.reviewComments}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        title={`Evaluate Proposal v${selected?.versionNumber ?? ''}`}
        subtitle={selected?.title}
        onClose={() => setSelected(null)}
      >
        <form onSubmit={handleDecision} className="space-y-4">
          <div>
            <label
              htmlFor="prop-decision"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Review Decision
            </label>
            <select
              id="prop-decision"
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              className="input-field mt-1"
            >
              {isDeptHead && <option value="APPROVED">Approve Proposal (Seeds 10 Milestones)</option>}
              <option value="UNDER_REVIEW">Mark Under Review / Comment Only</option>
              {isDeptHead && (
                <option value="REJECTED">Reject Proposal (Require New Title — BR-07)</option>
              )}
            </select>
            {!isDeptHead && (
              <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                SRS FR-15: Advisors review and comment on proposals; final Approve/Reject decisions are performed exclusively by the Department Head.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="prop-rev-comments"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Review Comments
            </label>
            <textarea
              id="prop-rev-comments"
              rows={4}
              required
              minLength={5}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Explain approval rationale or specific reasons for rejection..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSelected(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Record Decision'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdvisorQualificationPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('QUALIFIED');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/projects');
      setProjects(res.data.projects);
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/defense-qualification', {
        projectId: selected.id,
        status,
        notes: notes.trim(),
      });
      setSelected(null);
      setNotes('');
      setBanner({
        kind: 'success',
        text: `Defense qualification updated to ${status.replace('_', ' ')}. Department head and team notified.`,
      });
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
        eyebrow="Readiness Gate"
        title="Defense Qualification (BR-08)"
        subtitle="Determine whether each supervised project team is QUALIFIED or NOT_QUALIFIED to proceed to defense scheduling."
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={3} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No assigned projects"
          description="Assigned teams ready for qualification review will appear here."
        />
      ) : (
        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    {p.projectCode}
                  </span>
                  <span>{p.teamName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{p.progressPercentage}% complete</span>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-[#0a2540] dark:text-white">
                  {p.title}
                </h3>
                {p.defenseQualificationNotes && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Qualification note: {p.defenseQualificationNotes}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <StatusLabel status={p.defenseQualificationStatus} />
                <button
                  type="button"
                  onClick={() => {
                    setSelected(p);
                    setStatus('QUALIFIED');
                    setNotes(p.defenseQualificationNotes ?? '');
                  }}
                  className="btn-primary px-3.5 py-2 text-xs"
                >
                  Update Qualification
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        title={`Defense Qualification: ${selected?.projectCode ?? ''}`}
        subtitle="Only QUALIFIED projects may be scheduled for defense (BR-08)."
        onClose={() => setSelected(null)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="qual-status"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Qualification Status
            </label>
            <select
              id="qual-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="input-field mt-1"
            >
              <option value="QUALIFIED">QUALIFIED — Ready for Defense Scheduling</option>
              <option value="NOT_QUALIFIED">NOT_QUALIFIED — Continue Revision</option>
              <option value="PENDING">PENDING — Awaiting Final Review</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="qual-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Advisor Justification Notes
            </label>
            <textarea
              id="qual-notes"
              rows={4}
              required
              minLength={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document readiness criteria, plagiarism clearance, or remaining revision items..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSelected(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Updating...' : 'Save Qualification'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
