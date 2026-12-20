import React, { useEffect, useState } from 'react';
import { Download, FileUp, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  formatBytes,
  formatDate,
  LoadingRows,
  Modal,
  PageHeader,
  StatusLabel,
} from '../../components/ui';

export function DocumentsWorkspace() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [targetDocId, setTargetDocId] = useState(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('INTERIM_REPORT');
  const [docNotes, setDocNotes] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [reviewDoc, setReviewDoc] = useState(null);
  const [reviewStatus, setReviewStatus] = useState('APPROVED');
  const [reviewComment, setReviewComment] = useState('');

  const canUpload = user?.role === 'STUDENT' || user?.role === 'ADVISOR' || user?.role === 'DEPARTMENT_HEAD';
  const canReview = user?.role === 'ADVISOR' || user?.role === 'DEPARTMENT_HEAD';

  const loadData = async () => {
    try {
      setLoading(true);
      const [docsRes, projRes] = await Promise.all([
        apiClient.get('/documents'),
        apiClient.get('/projects'),
      ]);
      setDocuments(docsRes.data.documents);
      setProjects(projRes.data.projects);
      if (projRes.data.projects.length > 0 && !selectedProjectId) {
        setSelectedProjectId(String(projRes.data.projects[0].id));
      }
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setBanner({ kind: 'error', text: 'Please select a PDF, DOC, DOCX, PPT, or PPTX file.' });
      return;
    }
    if (!selectedProjectId) {
      setBanner({ kind: 'error', text: 'Please select a project.' });
      return;
    }
    setSubmitting(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('projectId', selectedProjectId);
      if (targetDocId) {
        formData.append('documentId', String(targetDocId));
      } else {
        formData.append('title', docTitle.trim());
        formData.append('category', docCategory);
      }
      if (docNotes.trim()) {
        formData.append('notes', docNotes.trim());
      }

      await apiClient.post('/documents', formData);
      setUploadOpen(false);
      setTargetDocId(null);
      setDocTitle('');
      setDocNotes('');
      setFile(null);
      setBanner({ kind: 'success', text: 'Document uploaded and version recorded securely.' });
      await loadData();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (versionId, filename) => {
    try {
      const res = await apiClient.get(`/documents/${versionId}/download`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err, 'Unable to download file.') });
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewDoc) return;
    setSubmitting(true);
    try {
      await apiClient.put(`/documents/${reviewDoc.id}/review`, {
        reviewStatus,
        feedbackContent: reviewComment.trim() || undefined,
      });
      setReviewDoc(null);
      setReviewComment('');
      setBanner({ kind: 'success', text: 'Document review status updated and team notified.' });
      await loadData();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Deliverables Repository"
        title="Project Documents"
        subtitle="Controlled repository for PDF, DOC, DOCX, PPT, and PPTX deliverables with version tracking and authenticated access."
        action={
          canUpload && projects.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setTargetDocId(null);
                setUploadOpen(true);
              }}
              className="btn-primary text-xs sm:text-sm"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Document</span>
            </button>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : documents.length === 0 ? (
        <EmptyState
          title="No project documents submitted yet"
          description="Upload proposals, specifications, interim reports, final dissertations, or defense slide decks here."
        />
      ) : (
        <div className="space-y-4">
          {documents.map((doc) => (
            <div key={doc.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                      {doc.projectCode}
                    </span>
                    <span>{doc.category.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">Latest v{doc.currentVersion}</span>
                    <StatusLabel status={doc.reviewStatus} />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-[#0a2540] dark:text-white">
                    {doc.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {doc.projectTitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        setTargetDocId(doc.id);
                        setSelectedProjectId(String(doc.projectId));
                        setDocTitle(doc.title);
                        setUploadOpen(true);
                      }}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload New Version</span>
                    </button>
                  )}
                  {canReview && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewDoc(doc);
                        setReviewStatus('APPROVED');
                        setReviewComment('');
                      }}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      Review Document
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2 pr-4">Version</th>
                      <th className="py-2 pr-4">Filename</th>
                      <th className="py-2 pr-4">Uploaded By</th>
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4 text-right">Size</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {doc.versions.map((v) => (
                      <tr
                        key={v.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                          v{v.versionNumber}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-800 dark:text-slate-200">
                          <div className="font-medium">{v.originalFilename}</div>
                          {v.notes && (
                            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {v.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                          {v.uploadedByName}
                        </td>
                        <td className="py-2.5 pr-4 font-mono-tabular text-slate-600 dark:text-slate-400">
                          {formatDate(v.uploadedAt)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono-tabular text-slate-600 dark:text-slate-400 text-right">
                          {formatBytes(v.fileSizeBytes)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDownload(v.id, v.originalFilename)}
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Download</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={uploadOpen}
        title={targetDocId ? `Upload Revision for "${docTitle}"` : 'Upload Project Document'}
        subtitle="Accepted formats: PDF, DOC, DOCX, PPT, PPTX (max 10 MB)."
        onClose={() => setUploadOpen(false)}
      >
        <form onSubmit={handleUpload} className="space-y-4">
          {!targetDocId && (
            <>
              <div>
                <label
                  htmlFor="doc-project"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Project
                </label>
                <select
                  id="doc-project"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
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
                  htmlFor="doc-title"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Document Title
                </label>
                <input
                  id="doc-title"
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Final Dissertation Chapter 1–6"
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="doc-category"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Category
                </label>
                <select
                  id="doc-category"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="input-field mt-1"
                >
                  <option value="PROPOSAL">Proposal</option>
                  <option value="SRS">Requirements Specification (SRS)</option>
                  <option value="DESIGN">Architecture &amp; Design</option>
                  <option value="INTERIM_REPORT">Interim Report</option>
                  <option value="FINAL_REPORT">Final Dissertation</option>
                  <option value="PRESENTATION">Defense Presentation Deck</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="doc-file"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Select File
            </label>
            <input
              id="doc-file"
              type="file"
              required
              accept=".pdf,.doc,.docx,.ppt,.pptx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-sm text-slate-700 dark:text-slate-300 file:mr-4 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-700 file:text-xs file:font-semibold file:bg-slate-50 dark:file:bg-slate-800 file:text-slate-800 dark:file:text-slate-200 hover:file:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="doc-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Version Notes (Optional)
            </label>
            <textarea
              id="doc-notes"
              rows={2}
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              placeholder="Summarize revisions or sections included in this upload..."
              className="input-field mt-1"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Uploading...' : 'Submit Document'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reviewDoc)}
        title={`Review: ${reviewDoc?.title ?? ''}`}
        subtitle="Set document approval status and optionally notify the team with written feedback."
        onClose={() => setReviewDoc(null)}
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="review-status"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Review Decision
            </label>
            <select
              id="review-status"
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
              className="input-field mt-1"
            >
              <option value="APPROVED">Approved</option>
              <option value="REVISION_REQUIRED">Revision Required</option>
              <option value="UNDER_REVIEW">Under Review</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="review-comment"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Reviewer Feedback
            </label>
            <textarea
              id="review-comment"
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Provide actionable comments for the team..."
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setReviewDoc(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Saving...' : 'Save Review'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
