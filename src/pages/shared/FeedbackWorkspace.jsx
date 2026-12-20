import React, { useEffect, useState } from 'react';
import { MessageSquare, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  formatDate,
  LoadingRows,
  Modal,
  PageHeader,
  UserAvatar,
} from '../../components/ui';

export function FeedbackWorkspace() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState('PROGRESS');
  const [content, setContent] = useState('');
  const [actionRequired, setActionRequired] = useState(false);
  const [saving, setSaving] = useState(false);

  const canCreate = user?.role !== 'STUDENT';

  const load = async () => {
    try {
      setLoading(true);
      const [fbRes, projRes] = await Promise.all([
        apiClient.get('/feedback'),
        apiClient.get('/projects'),
      ]);
      setItems(fbRes.data.feedback);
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
      await apiClient.post('/feedback', {
        projectId: Number(projectId),
        category,
        content: content.trim(),
        actionRequired,
      });
      setOpen(false);
      setContent('');
      setActionRequired(false);
      setBanner({ kind: 'success', text: 'Feedback recorded and team notified.' });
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
        eyebrow="Review History"
        title="Advisor & Review Feedback"
        subtitle="Chronological feedback record across proposals, deliverables, milestones, and defense preparation."
        action={
          canCreate && projects.length > 0 ? (
            <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Feedback</span>
            </button>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No feedback recorded"
          description="Written reviews and supervision comments will appear here once posted."
          icon={MessageSquare}
        />
      ) : (
        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-6 flex items-start gap-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
            >
              <UserAvatar name={item.authorName} src={item.authorAvatarUrl} size="md" tone="emerald" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#0a2540] dark:text-white">
                      {item.authorName}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {item.authorRole.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {item.projectCode}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-[11px] font-medium">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {item.actionRequired && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/25 font-medium">
                        Revision Requested
                      </span>
                    )}
                    <span className="font-mono-tabular">{formatDate(item.createdAt)}</span>
                  </div>
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {item.projectTitle}
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {item.content}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Submit Project Feedback"
        subtitle="Students in the team will receive an in-app notification."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="fb-project"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project
            </label>
            <select
              id="fb-project"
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
          <div>
            <label
              htmlFor="fb-category"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Category
            </label>
            <select
              id="fb-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field mt-1"
            >
              <option value="PROPOSAL">Proposal</option>
              <option value="DOCUMENT">Document</option>
              <option value="PROGRESS">Progress</option>
              <option value="DEFENSE">Defense</option>
              <option value="GENERAL">General</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="fb-content"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Feedback Comments
            </label>
            <textarea
              id="fb-content"
              rows={4}
              required
              minLength={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write detailed academic and technical feedback..."
              className="input-field mt-1"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={actionRequired}
              onChange={(e) => setActionRequired(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Flag as Revision Required</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Submitting...' : 'Post Feedback'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
