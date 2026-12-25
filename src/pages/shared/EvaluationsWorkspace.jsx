import React, { useEffect, useState } from 'react';
import { Award, Lock, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  formatDate,
  LoadingRows,
  Modal,
  PageHeader,
  StatusLabel,
  UserAvatar,
} from '../../components/ui';

export function EvaluationsWorkspace({
  defaultOpenForm = false,
  title = 'Evaluations & Final Results',
}) {
  const { user } = useAuth();
  const [evaluations, setEvaluations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(defaultOpenForm);
  const [projectId, setProjectId] = useState('');
  const [technicalScore, setTechnicalScore] = useState('88');
  const [documentationScore, setDocumentationScore] = useState('86');
  const [presentationScore, setPresentationScore] = useState('90');
  const [recommendation, setRecommendation] = useState('PASS');
  const [comments, setComments] = useState('');
  const [rubric, setRubric] = useState([]);
  const [criteriaScores, setCriteriaScores] = useState({});
  const [saving, setSaving] = useState(false);
  const [publishingId, setPublishingId] = useState(null);

  useEffect(() => {
    setOpen(defaultOpenForm);
  }, [defaultOpenForm]);

  const canEvaluate = user?.role !== 'STUDENT';
  const isDeptHead = user?.role === 'DEPARTMENT_HEAD';
  const isStudent = user?.role === 'STUDENT';

  const load = async () => {
    try {
      setLoading(true);
      const [evRes, projRes, rubRes] = await Promise.all([
        apiClient.get('/evaluations'),
        apiClient.get('/projects'),
        apiClient.get('/rubric'),
      ]);
      setEvaluations(evRes.data.evaluations);
      setProjects(projRes.data.projects);
      const loadedRubric = rubRes.data.criteria || [];
      setRubric(loadedRubric);
      setCriteriaScores((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const init = {};
        for (const c of loadedRubric) init[c.name] = '85';
        return init;
      });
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

  const handlePublishResults = async (projId) => {
    setPublishingId(projId);
    setBanner(null);
    try {
      const res = await apiClient.post(`/projects/${projId}/publish-results`);
      setBanner({
        kind: 'success',
        text: `Final results published and locked (${res.data.finalScore ?? '—'}/100, Grade ${res.data.finalGrade ?? '—'}).`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setPublishingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const payload =
        rubric.length > 0
          ? {
              projectId: Number(projectId),
              criteriaScores: rubric.map((c) => ({
                name: c.name,
                score: Number(criteriaScores[c.name] ?? 0),
              })),
              recommendation,
              comments: comments.trim(),
            }
          : {
              projectId: Number(projectId),
              technicalScore: Number(technicalScore),
              documentationScore: Number(documentationScore),
              presentationScore: Number(presentationScore),
              recommendation,
              comments: comments.trim(),
            };
      const res = await apiClient.post('/evaluations', payload);
      setOpen(false);
      setComments('');
      setBanner({
        kind: 'success',
        text: `Evaluation submitted (Weighted Grade: ${res.data.letterGrade}). Audit log updated.`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const previewScore =
    rubric.length > 0
      ? rubric
          .reduce(
            (acc, c) =>
              acc + Number(criteriaScores[c.name] ?? 0) * (Number(c.weightPercent) / 100),
            0
          )
          .toFixed(2)
      : (
          Number(technicalScore || 0) * 0.45 +
          Number(documentationScore || 0) * 0.3 +
          Number(presentationScore || 0) * 0.25
        ).toFixed(2);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rubric Assessment"
        title={title}
        subtitle="Configurable 9-criterion SRS rubric (Table 4.1) and locked result publication (FR-99 to FR-103)."
        action={
          canEvaluate && projects.length > 0 ? (
            <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Submit Evaluation</span>
            </button>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : evaluations.length === 0 ? (
        <EmptyState
          title="No evaluations recorded yet"
          description="Advisor and examiner rubric evaluations will appear here once submitted."
          icon={Award}
        />
      ) : (
        <div className="space-y-4">
          {evaluations.map((ev) => (
            <div key={ev.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <UserAvatar name={ev.evaluatorName} src={ev.evaluatorAvatarUrl} size="md" tone="amber" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                        {ev.projectCode}
                      </span>
                      <span className="font-semibold text-[#0a2540] dark:text-white">
                        {ev.evaluatorName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {ev.evaluatorRole.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono-tabular">{formatDate(ev.submittedAt)}</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-[#0a2540] dark:text-white">
                      {ev.projectTitle}
                    </h3>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1.5">
                  {isStudent && !ev.isPublished && !ev.resultsPublished ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                      Pending Release
                    </span>
                  ) : (
                    <>
                      <div className="text-2xl font-bold font-mono-tabular text-[#0a2540] dark:text-white">
                        {ev.totalScore.toFixed(2)}
                        <span className="text-xs font-normal text-slate-400"> / 100</span>
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        {ev.letterGrade && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold font-mono-tabular">
                            {ev.letterGrade}
                          </span>
                        )}
                        <StatusLabel status={ev.recommendation} />
                      </div>
                    </>
                  )}
                  {ev.isPublished || ev.resultsPublished ? (
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>Published &amp; Locked</span>
                    </div>
                  ) : isDeptHead ? (
                    <button
                      type="button"
                      disabled={publishingId === ev.projectId}
                      onClick={() => handlePublishResults(ev.projectId)}
                      className="btn-secondary px-2.5 py-1 text-[11px]"
                    >
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {publishingId === ev.projectId ? 'Publishing...' : 'Publish & Lock'}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Technical Execution (45%)
                  </span>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0a2540] dark:text-white">
                    {ev.technicalScore} / 100
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Documentation (30%)
                  </span>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0a2540] dark:text-white">
                    {ev.documentationScore} / 100
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Defense Presentation (25%)
                  </span>
                  <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0a2540] dark:text-white">
                    {ev.presentationScore} / 100
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {ev.comments}
              </p>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Submit Rubric Evaluation"
        subtitle="Scores are weighted automatically per departmental policy."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="eval-proj"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project
            </label>
            <select
              id="eval-proj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="input-field mt-1"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} ({p.teamName}) — {p.title}
                </option>
              ))}
            </select>
          </div>
          {rubric.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-h-64 overflow-y-auto pr-1">
              {rubric.map((c) => (
                <div key={c.name}>
                  <label
                    htmlFor={`eval-crit-${c.name}`}
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate"
                  >
                    {c.name} ({c.weightPercent}%)
                  </label>
                  <input
                    id={`eval-crit-${c.name}`}
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    required
                    value={criteriaScores[c.name] ?? ''}
                    onChange={(e) =>
                      setCriteriaScores((prev) => ({ ...prev, [c.name]: e.target.value }))
                    }
                    className="input-field mt-1 py-1.5 font-mono-tabular"
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="eval-tech" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Technical (0–100)
                </label>
                <input id="eval-tech" type="number" min={0} max={100} step="0.5" required value={technicalScore} onChange={(e) => setTechnicalScore(e.target.value)} className="input-field mt-1 font-mono-tabular" />
              </div>
              <div>
                <label htmlFor="eval-doc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Documentation (0–100)
                </label>
                <input id="eval-doc" type="number" min={0} max={100} step="0.5" required value={documentationScore} onChange={(e) => setDocumentationScore(e.target.value)} className="input-field mt-1 font-mono-tabular" />
              </div>
              <div>
                <label htmlFor="eval-pres" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Presentation (0–100)
                </label>
                <input id="eval-pres" type="number" min={0} max={100} step="0.5" required value={presentationScore} onChange={(e) => setPresentationScore(e.target.value)} className="input-field mt-1 font-mono-tabular" />
              </div>
            </div>
          )}
          <div className="rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50 px-3.5 py-2 flex items-center justify-between text-xs">
            <span className="font-medium text-indigo-900 dark:text-indigo-200">
              {rubric.length > 0 ? `Weighted Rubric Total (${rubric.length} criteria)` : 'Estimated Weighted Total (45/30/25)'}
            </span>
            <span className="font-mono-tabular font-bold text-indigo-700 dark:text-indigo-300">
              {previewScore} / 100
            </span>
          </div>
          <div>
            <label
              htmlFor="eval-rec"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Recommendation
            </label>
            <select
              id="eval-rec"
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              className="input-field mt-1"
            >
              <option value="PASS">Pass</option>
              <option value="PASS_WITH_MINOR_REVISIONS">Pass with Minor Revisions</option>
              <option value="PASS_WITH_MAJOR_REVISIONS">Pass with Major Revisions</option>
              <option value="FAIL">Fail</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="eval-comments"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Evaluation Comments &amp; Justification
            </label>
            <textarea
              id="eval-comments"
              rows={4}
              required
              minLength={10}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Summarize technical merit, methodology quality, and defense Q&A performance..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Submitting...' : 'Submit Evaluation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
