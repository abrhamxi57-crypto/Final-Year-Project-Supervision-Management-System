import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  formatDate,
  LoadingRows,
  PageHeader,
} from '../../components/ui';
import { ALL_PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../../utils/domainRules';

const REPORT_TYPES = [
  { id: 'STUDENT_REPORT', label: 'Student Report' },
  { id: 'PROJECT_TEAM', label: 'Project Team Report' },
  { id: 'ADVISOR_WORKLOAD', label: 'Advisor Workload Report' },
  { id: 'PROJECT_PROGRESS', label: 'Project Progress Report' },
  { id: 'PROPOSAL_STATUS', label: 'Proposal Status Report' },
  { id: 'PLAGIARISM_REPORT', label: 'Plagiarism Report' },
  { id: 'DEFENSE_SCHEDULE', label: 'Defense Schedule Report' },
  { id: 'DEFENSE_RESULTS', label: 'Defense Results Report' },
  { id: 'PROJECT_COMPLETION', label: 'Project Completion Report' },
];

// ======================== REPORTS (9 TYPES + FILTERS + CSV) ========================
export function AdminReportsPage() {
  const [reportType, setReportType] = useState('PROJECT_PROGRESS');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [departmentId, setDepartmentId] = useState('');
  const [projectStatus, setProjectStatus] = useState('');
  const [defenseStatus, setDefenseStatus] = useState('');
  const [departments, setDepartments] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/departments')
      .then((res) => setDepartments(res.data.departments))
      .catch(() => {});
  }, []);

  const fetchReport = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.get('/reports', {
        params: {
          type: reportType,
          academicYear: academicYear || undefined,
          departmentId: departmentId || undefined,
          projectStatus: projectStatus || undefined,
          defenseStatus: defenseStatus || undefined,
        },
      });
      setRows(res.data.rows);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType, academicYear, departmentId, projectStatus, defenseStatus]);

  const downloadExport = async (format) => {
    try {
      const res = await apiClient.get('/reports/export', {
        params: {
          type: reportType,
          format,
          academicYear: academicYear || undefined,
          departmentId: departmentId || undefined,
          projectStatus: projectStatus || undefined,
          defenseStatus: defenseStatus || undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${reportType.toLowerCase()}_${academicYear || 'all'}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const formatColumnHeader = (key) =>
    key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');

  const formatCellValue = (_col, val) => {
    if (val === null || val === undefined || val === '') return '—';
    const str = String(val);
    if (str in PROJECT_STATUS_LABELS) {
      return PROJECT_STATUS_LABELS[str];
    }
    if (
      /^[A-Z]+(?:_[A-Z]+)+$/.test(str) ||
      [
        'QUALIFIED',
        'PENDING',
        'APPROVED',
        'REJECTED',
        'PASSED',
        'FAILED',
        'SCHEDULED',
        'COMPLETED',
        'ONLINE',
        'PASS',
        'FAIL',
      ].includes(str)
    ) {
      return str
        .split('_')
        .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
        .join(' ');
    }
    return str;
  };

  const isMonospaceColumn = (col) =>
    /Code|ID|Id|Date|Time|Score|Progress|Hours|Members|Teams|Similarity|Count|Version/i.test(col);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Institutional Analytics"
        title="Departmental Reports"
        subtitle="Generate and export institutional reports filtered by academic year, department, project status, or defense status."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => downloadExport('csv')}
              className="btn-secondary text-xs sm:text-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => downloadExport('pdf')}
              className="btn-primary text-xs sm:text-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export PDF</span>
            </button>
          </div>
        }
      />

      {error && <AlertBanner kind="error" message={error} />}

      <div className="card-surface p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label
            htmlFor="rep-type"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Report Type
          </label>
          <select
            id="rep-type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="rep-year"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Academic Year
          </label>
          <select
            id="rep-year"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="input-field mt-1 py-1.5 font-mono-tabular"
          >
            <option value="">All Years</option>
            <option value="2026-2027">2026-2027</option>
            <option value="2025-2026">2025-2026</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="rep-dept"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Department
          </label>
          <select
            id="rep-dept"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="rep-pstat"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Project Status
          </label>
          <select
            id="rep-pstat"
            value={projectStatus}
            onChange={(e) => setProjectStatus(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">Any Status</option>
            {ALL_PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PROJECT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="rep-dstat"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            Defense Status
          </label>
          <select
            id="rep-dstat"
            value={defenseStatus}
            onChange={(e) => setDefenseStatus(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">Any Defense Status</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No records match the selected filters"
          description="Try broadening your academic year, department, or status criteria."
        />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                {columns.map((col) => (
                  <th key={col} className="py-3 px-4 whitespace-nowrap">
                    {formatColumnHeader(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {rows.map((row, idx) => (
                <tr
                  key={idx}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={col}
                      className={`py-3 px-4 text-xs text-slate-800 dark:text-slate-200 ${
                        isMonospaceColumn(col)
                          ? 'font-mono-tabular whitespace-nowrap font-medium'
                          : ''
                      }`}
                    >
                      {formatCellValue(col, row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ======================== AUDIT TRAIL (SECTION 19) ========================
export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/audit-logs')
      .then((res) => setLogs(res.data.auditLogs))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compliance Ledger"
        title="Governance Audit Trail"
        subtitle="Immutable record of critical academic actions including proposal decisions, advisor assignments, examiner allocations, and evaluations."
      />

      {error && <AlertBanner kind="error" message={error} />}

      {loading ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Date</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-5">Change Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {logs.map((l) => (
                <tr
                  key={l.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 font-mono-tabular text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatDate(l.createdAt)}
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold text-[#0a2540] dark:text-white">
                      {l.actorName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{l.actorRole}</div>
                  </td>
                  <td className="py-3.5 px-4 font-mono-tabular text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                    {l.action}
                  </td>
                  <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    {l.entityType} #{l.entityId}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-700 dark:text-slate-300">
                    {l.previousValue && (
                      <span className="text-slate-500 dark:text-slate-400">
                        From: {l.previousValue} →{' '}
                      </span>
                    )}
                    <span>{l.newValue ?? '—'}</span>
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

// ======================== SETTINGS & STAKEHOLDER TODOS (SECTION 22) ========================
export function AdminSettingsPage() {
  const [settings, setSettings] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [departments, setDepartments] = useState([]);
  const [deptDeadlines, setDeptDeadlines] = useState({});
  const [rubric, setRubric] = useState([]);
  const [savingRubric, setSavingRubric] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [banner, setBanner] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const [res, deptRes, rubRes] = await Promise.all([
        apiClient.get('/settings'),
        apiClient.get('/departments'),
        apiClient.get('/rubric'),
      ]);
      setSettings(res.data.settings);
      const map = {};
      for (const s of res.data.settings) {
        map[s.settingKey] = s.settingValue;
      }
      setDrafts(map);
      setDepartments(deptRes.data.departments || []);
      const dMap = {};
      for (const d of deptRes.data.departments || []) {
        dMap[d.id] = d.formationDeadline || '';
      }
      setDeptDeadlines(dMap);
      setRubric(rubRes.data.criteria || []);
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDeadline = async (deptId) => {
    setBanner(null);
    try {
      await apiClient.put(`/departments/${deptId}/deadline`, {
        formationDeadline: deptDeadlines[deptId] || null,
      });
      setBanner({ kind: 'success', text: 'Department team formation deadline updated (FR-92).' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const handleSaveRubric = async () => {
    setSavingRubric(true);
    setBanner(null);
    try {
      await apiClient.put('/rubric', {
        criteria: rubric.map((c) => ({
          name: c.name,
          weightPercent: Number(c.weightPercent),
        })),
      });
      setBanner({ kind: 'success', text: 'Evaluation rubric updated (sum verified = 100%, BR-15).' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSavingRubric(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (settingKey) => {
    setSavingKey(settingKey);
    setBanner(null);
    try {
      await apiClient.put(`/settings/${settingKey}`, {
        settingValue: drafts[settingKey],
      });
      setBanner({ kind: 'success', text: `Policy setting "${settingKey}" updated and audited.` });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Runtime Configuration"
        title="Departmental Policy Settings & Stakeholder Clarification Registry"
        subtitle="Ambiguous preliminary requirements (Section 22) are modeled as configurable runtime policies rather than hardcoded assumptions."
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="space-y-6">
          <div className="card-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                  Evaluation Rubric Weights (SRS Table 4.1 / FR-99 / BR-15)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Weights must total exactly 100%. Currently:{' '}
                  <span className="font-mono-tabular font-bold">
                    {rubric.reduce((a, c) => a + Number(c.weightPercent || 0), 0).toFixed(2)}%
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={savingRubric}
                onClick={handleSaveRubric}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                {savingRubric ? 'Saving...' : 'Save Rubric'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {rubric.map((c, idx) => (
                <div key={c.id ?? c.name} className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex-1 truncate">
                    {c.name}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step="0.5"
                    value={c.weightPercent}
                    onChange={(e) =>
                      setRubric((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, weightPercent: e.target.value } : item
                        )
                      )
                    }
                    className="input-field w-20 py-1 text-xs font-mono-tabular"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
              Department Team Formation Deadlines (SRS FR-92)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {departments.map((d) => (
                <div key={d.id} className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex-1 truncate">
                    {d.name} ({d.code})
                  </span>
                  <input
                    type="date"
                    value={deptDeadlines[d.id] ?? ''}
                    onChange={(e) =>
                      setDeptDeadlines((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    className="input-field w-40 py-1 text-xs font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveDeadline(d.id)}
                    className="btn-secondary px-3 py-1 text-xs"
                  >
                    Save
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {settings.map((s) => (
            <div
              key={s.id}
              className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {s.category}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {s.settingKey}
                  </span>
                  {s.requiresStakeholderClarification && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/25 text-[11px] font-medium">
                      Requires stakeholder confirmation
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-sm font-bold text-[#0a2540] dark:text-white">
                  {s.label}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {s.notes}
                </p>
              </div>
              <div className="lg:col-span-5 flex items-center gap-2.5">
                <input
                  type="text"
                  aria-label={s.label}
                  value={drafts[s.settingKey] ?? ''}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [s.settingKey]: e.target.value }))
                  }
                  className="input-field flex-1 py-1.5 font-mono-tabular"
                />
                <button
                  type="button"
                  disabled={savingKey === s.settingKey}
                  onClick={() => handleSave(s.settingKey)}
                  className="btn-primary px-3.5 py-1.5 text-xs"
                >
                  {savingKey === s.settingKey ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ))}
        </div>
        </div>
      )}
    </div>
  );
}
