import React, { useEffect, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  LoadingRows,
  Modal,
  PageHeader,
  ProgressBar,
  StatusLabel,
  UserAvatar,
} from '../../components/ui';

// ======================== ADVISORS & WORKLOAD (BR-04) ========================
export function AdminAdvisorsWorkloadPage() {
  const [advisors, setAdvisors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [formula, setFormula] = useState({ creditHoursPerSupervisedTeam: 1.5, maxCombinedCreditHours: 15 });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [staffNumber, setStaffNumber] = useState('');
  const [academicRank, setAcademicRank] = useState('Assistant Professor');
  const [specialization, setSpecialization] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [teachingCreditHours, setTeachingCreditHours] = useState('9');
  const [maxTeamCapacity, setMaxTeamCapacity] = useState('4');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [aRes, dRes] = await Promise.all([
        apiClient.get('/advisors/workload'),
        apiClient.get('/departments'),
      ]);
      setAdvisors(aRes.data.advisors);
      if (aRes.data.workloadFormulaConfig) setFormula(aRes.data.workloadFormulaConfig);
      setDepartments(dRes.data.departments);
      if (dRes.data.departments.length > 0 && !departmentId) {
        setDepartmentId(String(dRes.data.departments[0].id));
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

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/advisors', {
        fullName: fullName.trim(),
        email: email.trim(),
        staffNumber: staffNumber.trim(),
        academicRank: academicRank.trim(),
        specialization: specialization.trim(),
        departmentId: Number(departmentId),
        teachingCreditHours: Number(teachingCreditHours),
        maxTeamCapacity: Number(maxTeamCapacity),
      });
      setOpen(false);
      setFullName('');
      setEmail('');
      setStaffNumber('');
      setSpecialization('');
      setBanner({ kind: 'success', text: 'Faculty advisor added to roster.' });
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
        eyebrow="Faculty Capacity"
        title="Advisors & Credit-Hour Workload (BR-04)"
        subtitle={`Configurable workload formula: Teaching Hours + (Supervised Teams × ${formula.creditHoursPerSupervisedTeam} credits), cap ${formula.maxCombinedCreditHours} credits (configurable in Settings).`}
        action={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Faculty Advisor</span>
          </button>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Advisor &amp; Rank</th>
                <th className="py-3 px-4">Department &amp; Specialization</th>
                <th className="py-3 px-4 text-right">Teams / Cap</th>
                <th className="py-3 px-4 text-right">Teaching</th>
                <th className="py-3 px-4">Total Credits &amp; Load</th>
                <th className="py-3 px-5">Load Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {advisors.map((a) => (
                <tr
                  key={a.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={a.fullName} src={a.avatarUrl} size="sm" tone="emerald" />
                      <div>
                        <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          {a.staffNumber}
                        </div>
                        <div className="font-semibold text-[#0a2540] dark:text-white">
                          {a.fullName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {a.academicRank}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    <div className="font-semibold text-[#0a2540] dark:text-white">
                      {a.departmentName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{a.specialization}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
                    {a.activeTeamCount} / {a.maxTeamCapacity}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-700 dark:text-slate-300">
                    {a.workload.teachingCreditHours.toFixed(1)} cr
                  </td>
                  <td className="py-3.5 px-4 w-48">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-mono-tabular font-bold text-[#0a2540] dark:text-white">
                        {a.workload.totalCreditHours.toFixed(1)} cr
                      </span>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {a.workload.utilizationPercent}%
                      </span>
                    </div>
                    <ProgressBar
                      value={a.workload.utilizationPercent}
                      size="sm"
                      tone={a.workload.isOverloaded ? 'amber' : 'blue'}
                    />
                  </td>
                  <td className="py-3.5 px-5">
                    <StatusLabel status={a.workload.isOverloaded ? 'OVERLOADED' : 'ACTIVE'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title="Add Faculty Advisor" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="adv-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Full Name
              </label>
              <input
                id="adv-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="adv-staff"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Staff Number
              </label>
              <input
                id="adv-staff"
                type="text"
                required
                placeholder="FAC-1150"
                value={staffNumber}
                onChange={(e) => setStaffNumber(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="adv-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              University Email
            </label>
            <input
              id="adv-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="adv-dept"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Department
              </label>
              <select
                id="adv-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="input-field mt-1"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="adv-rank"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Academic Rank
              </label>
              <input
                id="adv-rank"
                type="text"
                required
                value={academicRank}
                onChange={(e) => setAcademicRank(e.target.value)}
                className="input-field mt-1"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="adv-spec"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Specialization
            </label>
            <input
              id="adv-spec"
              type="text"
              required
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="adv-hrs"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Teaching Credit Hours
              </label>
              <input
                id="adv-hrs"
                type="number"
                step="0.5"
                min={0}
                max={24}
                required
                value={teachingCreditHours}
                onChange={(e) => setTeachingCreditHours(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="adv-cap"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Max Team Capacity
              </label>
              <input
                id="adv-cap"
                type="number"
                min={1}
                max={10}
                required
                value={maxTeamCapacity}
                onChange={(e) => setMaxTeamCapacity(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Add Advisor'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== ADVISOR ASSIGNMENTS (BR-03) ========================
export function AdminAdvisorAssignmentsPage() {
  const [projects, setProjects] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [workloadCfg, setWorkloadCfg] = useState({
    creditHoursPerSupervisedTeam: 1.5,
    maxCombinedCreditHours: 15,
  });
  const [projectId, setProjectId] = useState('');
  const [advisorId, setAdvisorId] = useState('');
  const [notes, setNotes] = useState('');
  const [overrideWorkload, setOverrideWorkload] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const [pRes, aRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/advisors/workload'),
      ]);
      const sortedProjects = [...pRes.data.projects].sort(
        (a, b) => Number(Boolean(a.advisor)) - Number(Boolean(b.advisor))
      );
      setProjects(sortedProjects);
      setAdvisors(aRes.data.advisors);
      if (aRes.data.workloadFormulaConfig) {
        setWorkloadCfg(aRes.data.workloadFormulaConfig);
      }
      if (sortedProjects.length > 0 && !projectId) {
        setProjectId(String(sortedProjects[0].id));
      }
      if (aRes.data.advisors.length > 0 && !advisorId) {
        setAdvisorId(String(aRes.data.advisors[0].id));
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

  const selectedAdvisor = advisors.find((a) => String(a.id) === advisorId) ?? null;
  const selectedProject = projects.find((p) => String(p.id) === projectId) ?? null;
  const alreadyAssignedSameAdvisor = Boolean(
    selectedProject?.advisor?.advisorId && selectedAdvisor && selectedProject.advisor.advisorId === selectedAdvisor.id
  );
  const projectedTeams = selectedAdvisor
    ? selectedAdvisor.activeTeamCount + (alreadyAssignedSameAdvisor ? 0 : 1)
    : 0;
  const projectedCredits = selectedAdvisor
    ? Number(
        (
          selectedAdvisor.teachingCreditHours +
          projectedTeams * workloadCfg.creditHoursPerSupervisedTeam
        ).toFixed(2)
      )
    : 0;
  const projectedOverCapacity = Boolean(
    selectedAdvisor &&
      (projectedTeams > selectedAdvisor.maxTeamCapacity ||
        projectedCredits > workloadCfg.maxCombinedCreditHours)
  );

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiClient.post('/advisor-assignments', {
        projectId: Number(projectId),
        advisorId: Number(advisorId),
        notes: notes.trim() || undefined,
        overrideWorkload,
      });
      setNotes('');
      setOverrideWorkload(false);
      setBanner({
        kind: 'success',
        text: res.data.workloadWarning
          ? `Advisor assigned (${res.data.workloadWarning}). Student team and advisor notified.`
          : 'Advisor assigned successfully. Both the student team and advisor have been notified.',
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
        eyebrow="Supervision Allocation"
        title="Advisor Assignments (BR-03)"
        subtitle="Advisors are assigned solely by the department coordinator with live visibility into workload utilization."
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAssign} className="lg:col-span-5 card-surface p-6 space-y-4 self-start">
          <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
            Assign / Reassign Advisor
          </h2>
          <div>
            <label
              htmlFor="assign-proj"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Final-Year Project
            </label>
            <select
              id="assign-proj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="input-field mt-1"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} ({p.teamName}) —{' '}
                  {p.advisor ? `Current: ${p.advisor.fullName}` : 'Unassigned'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="assign-adv"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Faculty Advisor
            </label>
            <select
              id="assign-adv"
              value={advisorId}
              onChange={(e) => {
                setAdvisorId(e.target.value);
                setOverrideWorkload(false);
              }}
              className="input-field mt-1"
            >
              {advisors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName} — {a.activeTeamCount}/{a.maxTeamCapacity} teams (
                  {a.workload.totalCreditHours} cr)
                </option>
              ))}
            </select>
          </div>

          {selectedAdvisor && (
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                projectedOverCapacity
                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>BR-04 Projected Workload</span>
                <span className="font-mono-tabular">
                  {projectedTeams} / {selectedAdvisor.maxTeamCapacity} teams · {selectedAdvisor.workload.utilizationPercent}% utilization
                </span>
              </div>
              {projectedOverCapacity && (
                <label className="flex items-start gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideWorkload}
                    onChange={(e) => setOverrideWorkload(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400"
                  />
                  <span>
                    Projected assignment exceeds team or credit-hour capacity. Check to confirm Department Head override (requires rationale below).
                  </span>
                </label>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="assign-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Assignment Rationale (Optional)
            </label>
            <input
              id="assign-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Matched to cryptography specialization"
              className="input-field mt-1"
            />
          </div>

          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? 'Assigning...' : 'Confirm Advisor Assignment'}
          </button>
        </form>

        <div className="lg:col-span-7 card-surface overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-2 text-sm font-bold text-[#0a2540] dark:text-white">
            <span>Current Project-Advisor Roster</span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-mono-tabular">
              {projects.filter((p) => !p.advisor).length} unassigned
            </span>
          </div>
          {loading ? (
            <LoadingRows rows={4} />
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {p.projectCode} · {p.teamName}
                    </div>
                    <div className="text-sm font-semibold text-[#0a2540] dark:text-white truncate mt-0.5">
                      {p.title}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs">
                    {p.advisor ? (
                      <div className="font-semibold text-[#0a2540] dark:text-white">
                        {p.advisor.fullName}
                      </div>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                        Unassigned
                      </span>
                    )}
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {p.departmentCode}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ======================== EXAMINERS & CONFIDENTIAL ASSIGNMENTS (BR-06) ========================
export function AdminExaminersPage() {
  const [examiners, setExaminers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [projectId, setProjectId] = useState('');
  const [examinerId, setExaminerId] = useState('');
  const [saving, setSaving] = useState(false);

  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [staffNumber, setStaffNumber] = useState('');
  const [affiliation, setAffiliation] = useState('Debre Berhan University');
  const [specialization, setSpecialization] = useState('');
  const [isExternal, setIsExternal] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [eRes, pRes] = await Promise.all([
        apiClient.get('/examiners'),
        apiClient.get('/projects'),
      ]);
      setExaminers(eRes.data.examiners);
      setProjects(pRes.data.projects);
      const qualified = pRes.data.projects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED');
      if (qualified.length > 0 && !projectId) {
        setProjectId(String(qualified[0].id));
      }
      if (eRes.data.examiners.length > 0 && !examinerId) {
        setExaminerId(String(eRes.data.examiners[0].id));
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

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/examiners/assign', {
        projectId: Number(projectId),
        examinerId: Number(examinerId),
      });
      setBanner({
        kind: 'success',
        text: 'Examiner assigned confidentially (hidden from students per BR-06). Examiner notified.',
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateExaminer = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/examiners', {
        fullName: fullName.trim(),
        email: email.trim(),
        staffNumber: staffNumber.trim(),
        affiliation: affiliation.trim(),
        specialization: specialization.trim(),
        isExternal,
      });
      setOpen(false);
      setFullName('');
      setEmail('');
      setStaffNumber('');
      setSpecialization('');
      setBanner({ kind: 'success', text: 'Examiner registered.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const qualifiedProjects = projects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED');

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Examination Panel"
        title="Examiners & Confidential Assignments (BR-06)"
        subtitle="Examiner identities are restricted to Department Head and Examiners and redacted from student views before defense."
        action={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Register Examiner</span>
          </button>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="flex items-start gap-3 p-4 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 rounded-xl text-xs text-slate-700 dark:text-slate-300">
        <span className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        <div>
          <span className="font-semibold text-[#0a2540] dark:text-white">
            Confidentiality Safeguard (BR-06):{' '}
          </span>
          Assigning an examiner notifies only the examiner and writes an anonymized audit entry.
          Students never receive examiner identities via API or notifications.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAssign} className="lg:col-span-5 card-surface p-6 space-y-4 self-start">
          <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
            Assign Examiner to Qualified Project
          </h2>
          <div>
            <label
              htmlFor="ex-proj"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Qualified Project (BR-08)
            </label>
            <select
              id="ex-proj"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="input-field mt-1"
            >
              {qualifiedProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} ({p.teamName}) — {p.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="ex-pick"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Examiner
            </label>
            <select
              id="ex-pick"
              value={examinerId}
              onChange={(e) => setExaminerId(e.target.value)}
              className="input-field mt-1"
            >
              {examiners.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.isExternal ? 'External' : 'Internal'}) — {e.assignedProjects.length}{' '}
                  assigned
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={saving || qualifiedProjects.length === 0}
            className="btn-primary w-full"
          >
            {saving ? 'Assigning...' : 'Assign Confidential Examiner'}
          </button>
        </form>

        <div className="lg:col-span-7 card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {loading ? (
            <LoadingRows rows={3} />
          ) : (
            examiners.map((e) => (
              <div key={e.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <UserAvatar name={e.fullName} src={e.avatarUrl} size="md" tone="amber" />
                    <div>
                      <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                        {e.staffNumber} · {e.isExternal ? 'External Examiner' : 'Internal Panelist'}
                      </div>
                      <div className="text-base font-bold text-[#0a2540] dark:text-white">
                        {e.fullName}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {e.affiliation} · {e.specialization}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-mono-tabular font-semibold text-slate-700 dark:text-slate-300">
                    {e.assignedProjects.length} project(s)
                  </span>
                </div>
                {e.assignedProjects.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {e.assignedProjects.map((ap) => (
                      <div key={ap.id}>
                        <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                          {ap.projectCode}
                        </span>{' '}
                        — {ap.projectTitle}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <Modal open={open} title="Register Examiner" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreateExaminer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-ex-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Full Name
              </label>
              <input
                id="new-ex-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="new-ex-id"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Examiner ID
              </label>
              <input
                id="new-ex-id"
                type="text"
                required
                placeholder="EXM-215"
                value={staffNumber}
                onChange={(e) => setStaffNumber(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="new-ex-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Email
            </label>
            <input
              id="new-ex-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="new-ex-aff"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Institution / Affiliation
            </label>
            <input
              id="new-ex-aff"
              type="text"
              required
              value={affiliation}
              onChange={(e) => setAffiliation(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="new-ex-spec"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Specialization
            </label>
            <input
              id="new-ex-spec"
              type="text"
              required
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isExternal}
              onChange={(e) => setIsExternal(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>External / Industry Panelist</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Registering...' : 'Register Examiner'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
