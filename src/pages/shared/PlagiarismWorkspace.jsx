import React, { useEffect, useState } from 'react';
import { FileSearch, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import { EXTERNAL_PLAGIARISM_PROVIDERS } from '../../utils/domainRules';
import {
  AlertBanner,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusLabel,
} from '../../components/ui';

export function PlagiarismWorkspace() {
  const { user } = useAuth();
  const [checks, setChecks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [maxAllowed, setMaxAllowed] = useState(20);
  const [externalScanConfigured, setExternalScanConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [documentLabel, setDocumentLabel] = useState('');
  const [checkDate, setCheckDate] = useState('2026-11-25');
  const [similarityPercent, setSimilarityPercent] = useState('12.5');
  const [reportReference, setReportReference] = useState('SIM-2026-0901');
  const [providerName, setProviderName] = useState(EXTERNAL_PLAGIARISM_PROVIDERS[0]);
  const [visibleToStudents, setVisibleToStudents] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [scanningExternal, setScanningExternal] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualFile, setManualFile] = useState(null);

  const canRecord = user?.role === 'ADVISOR' || user?.role === 'DEPARTMENT_HEAD';
  const isDeptHead = user?.role === 'DEPARTMENT_HEAD';

  const handleManualFallbackSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('projectId', String(projectId));
      formData.append('documentLabel', documentLabel.trim());
      formData.append('checkDate', checkDate);
      formData.append('similarityPercent', String(similarityPercent));
      formData.append('reportReference', reportReference.trim());
      formData.append('providerName', providerName.trim() || 'Manual Fallback (External Report)');
      formData.append('visibleToStudents', String(visibleToStudents));
      if (notes.trim()) formData.append('notes', notes.trim());
      if (manualFile) formData.append('file', manualFile);

      await apiClient.post('/plagiarism-checks/manual', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setManualOpen(false);
      setManualFile(null);
      setDocumentLabel('');
      setNotes('');
      setBanner({
        kind: 'success',
        text: 'Manual fallback plagiarism report recorded and flagged as MANUAL_FALLBACK (FR-104).',
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const load = async () => {
    try {
      setLoading(true);
      const [plagRes, projRes] = await Promise.all([
        apiClient.get('/plagiarism-checks'),
        apiClient.get('/projects'),
      ]);
      setChecks(plagRes.data.plagiarismChecks);
      setMaxAllowed(plagRes.data.thresholdConfig?.maxAllowedPercent ?? 20);
      setExternalScanConfigured(Boolean(plagRes.data.externalServiceConfig?.automatedScanConfigured));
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
      await apiClient.post('/plagiarism-checks', {
        projectId: Number(projectId),
        documentLabel: documentLabel.trim(),
        checkDate,
        similarityPercent: Number(similarityPercent),
        reportReference: reportReference.trim(),
        providerName: providerName.trim(),
        visibleToStudents,
        notes: notes.trim() || null,
      });
      setOpen(false);
      setDocumentLabel('');
      setNotes('');
      setBanner({ kind: 'success', text: 'External plagiarism check result recorded.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleRunExternalApiScan = async () => {
    if (!projectId) return;
    setScanningExternal(true);
    setBanner(null);
    try {
      await apiClient.post('/plagiarism-checks/external-scan', {
        projectId: Number(projectId),
        documentLabel: documentLabel.trim() || 'Project Deliverable',
        providerName: providerName.trim(),
        visibleToStudents,
      });
      setOpen(false);
      setDocumentLabel('');
      setNotes('');
      setBanner({ kind: 'success', text: 'Live external plagiarism scan completed and recorded.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setScanningExternal(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic Integrity"
        title="Plagiarism Checking Module"
        subtitle={`External originality verification service log (BR-09). Institutional similarity limit: ≤ ${maxAllowed}%.`}
        action={
          canRecord && projects.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {isDeptHead && (
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="btn-secondary text-xs sm:text-sm"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Manual Fallback</span>
                </button>
              )}
              <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Record External Check</span>
              </button>
            </div>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : checks.length === 0 ? (
        <EmptyState
          title="No plagiarism checks recorded"
          description="Similarity reports logged by advisors or departmental coordinators will appear here."
          icon={FileSearch}
        />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Project &amp; Document</th>
                <th className="py-3 px-4">Check Date</th>
                <th className="py-3 px-4 text-right">Similarity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Report Ref</th>
                <th className="py-3 px-5">Checked By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {checks.map((c) => {
                const overLimit = c.similarityPercent > maxAllowed;
                return (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                        {c.projectCode}
                      </div>
                      <div className="font-semibold text-[#0a2540] dark:text-white mt-0.5">
                        {c.documentLabel}
                      </div>
                      {c.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {c.checkDate}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular font-bold text-right">
                      <span
                        className={
                          overLimit
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-[#0a2540] dark:text-white'
                        }
                      >
                        {c.similarityPercent.toFixed(1)}%
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusLabel status={c.status} />
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                      <div className="font-medium">{c.reportReference}</div>
                      <div className="text-slate-500 dark:text-slate-400 font-sans flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{c.providerName}</span>
                        {c.entryMethod === 'MANUAL_FALLBACK' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            MANUAL
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-600 dark:text-slate-400">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {c.checkedByName}
                      </div>
                      <div className="text-slate-400">
                        {c.visibleToStudents ? 'Visible to team' : 'Staff only'}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        title="External Plagiarism Check"
        subtitle={
          externalScanConfigured
            ? 'Automated external webhook (PLAGIARISM_API_URL) is active, or log a verified vendor report reference below.'
            : 'Select an external originality service (Turnitin, iThenticate, Copyleaks, Ouriginal, CrossRef) and record the external report reference.'
        }
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="plag-project"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project
            </label>
            <select
              id="plag-project"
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
              htmlFor="plag-doc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Checked Document Filename / Label
            </label>
            <input
              id="plag-doc"
              type="text"
              required
              value={documentLabel}
              onChange={(e) => setDocumentLabel(e.target.value)}
              placeholder="e.g., Solis_Final_Report_v2.pdf"
              className="input-field mt-1"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="plag-date"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Check Date
              </label>
              <input
                id="plag-date"
                type="date"
                required
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="plag-pct"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Similarity Percentage (%)
              </label>
              <input
                id="plag-pct"
                type="number"
                step="0.1"
                min={0}
                max={100}
                required
                value={similarityPercent}
                onChange={(e) => setSimilarityPercent(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="plag-ref"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Report Reference ID
              </label>
              <input
                id="plag-ref"
                type="text"
                required
                value={reportReference}
                onChange={(e) => setReportReference(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="plag-provider"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                External Plagiarism Service
              </label>
              <select
                id="plag-provider"
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                className="input-field mt-1"
              >
                {EXTERNAL_PLAGIARISM_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label
              htmlFor="plag-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Notes
            </label>
            <textarea
              id="plag-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional assessment remarks..."
              className="input-field mt-1"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={visibleToStudents}
              onChange={(e) => setVisibleToStudents(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Permit student team to view this plagiarism result</span>
          </label>
          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            {externalScanConfigured && (
              <button
                type="button"
                disabled={scanningExternal || saving}
                onClick={handleRunExternalApiScan}
                className="btn-secondary"
              >
                {scanningExternal ? 'Scanning...' : 'Run Live External Scan'}
              </button>
            )}
            <button type="submit" disabled={saving || scanningExternal} className="btn-primary">
              {saving ? 'Recording...' : 'Save External Report'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={manualOpen}
        title="Manual Fallback Plagiarism Entry (FR-104)"
        subtitle="Department Head fallback when the external plagiarism API is unavailable. Records are permanently flagged as MANUAL."
        onClose={() => setManualOpen(false)}
      >
        <form onSubmit={handleManualFallbackSubmit} className="space-y-4">
          <div>
            <label htmlFor="man-proj" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Project
            </label>
            <select id="man-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)} className="input-field mt-1">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} — {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="man-doc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Document Label
              </label>
              <input id="man-doc" type="text" required value={documentLabel} onChange={(e) => setDocumentLabel(e.target.value)} className="input-field mt-1" />
            </div>
            <div>
              <label htmlFor="man-pct" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Similarity (%)
              </label>
              <input id="man-pct" type="number" step="0.1" min={0} max={100} required value={similarityPercent} onChange={(e) => setSimilarityPercent(e.target.value)} className="input-field mt-1 font-mono-tabular" />
            </div>
          </div>
          <div>
            <label htmlFor="man-file" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Attached Originality Report (Optional PDF/DOCX)
            </label>
            <input id="man-file" type="file" accept=".pdf,.doc,.docx" onChange={(e) => setManualFile(e.target.files?.[0] ?? null)} className="input-field mt-1 text-xs" />
          </div>
          <div>
            <label htmlFor="man-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Justification Notes
            </label>
            <textarea id="man-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for manual fallback entry..." className="input-field mt-1" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setManualOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Record Manual Fallback'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
