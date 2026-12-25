import React, { useEffect, useState } from 'react';
import { Check, Plus, Search, Upload, UserCheck, X } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  ProgressBar,
  StatusLabel,
  UserAvatar,
} from '../../components/ui';
import { ALL_PROJECT_STATUSES, PROJECT_STATUS_LABELS } from '../../utils/domainRules';

// ======================== STUDENTS PAGE ========================
export function AdminStudentsPage() {
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [program, setProgram] = useState('B.Sc. Computer Science');
  const [departmentId, setDepartmentId] = useState('');
  const [gpa, setGpa] = useState('3.50');
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState(
    'fullName,email,studentNumber,program,gpa\nAbebe Kebede,abebe.k@dbu.edu.et,UG-2023-0901,B.Sc. Software Engineering,3.4'
  );
  const [importing, setImporting] = useState(false);

  const handleToggleStudentStatus = async (s, nextStatus) => {
    setBanner(null);
    try {
      await apiClient.patch(`/students/${s.id}/status`, { accountStatus: nextStatus });
      setBanner({ kind: 'success', text: `${s.fullName} set to ${nextStatus}.` });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const handleToggleEligible = async (s) => {
    setBanner(null);
    const nextElig = !(s.isFinalYearEligible !== false);
    try {
      await apiClient.patch(`/students/${s.id}/status`, {
        isFinalYearEligible: nextElig,
        academicStatus: nextElig ? 'ELIGIBLE' : 'INELIGIBLE',
      });
      setBanner({
        kind: 'success',
        text: `${s.fullName} marked ${nextElig ? 'eligible' : 'ineligible'} for final-year projects.`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    setImporting(true);
    setBanner(null);
    try {
      const lines = importCsvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const hasHeader = lines[0]?.toLowerCase().includes('fullname');
      const dataLines = hasHeader ? lines.slice(1) : lines;
      const rows = dataLines.map((line) => {
        const [fn, em, num, prog, g] = line.split(',').map((c) => c?.trim() ?? '');
        return {
          fullName: fn,
          email: em,
          studentNumber: num,
          program: prog || undefined,
          gpa: Number(g || 3.0),
        };
      });
      const res = await apiClient.post('/students/import', {
        departmentId: Number(departmentId) || undefined,
        academicYear: '2026-2027',
        students: rows,
      });
      setImportOpen(false);
      setBanner({
        kind: 'success',
        text: `Bulk import complete: ${res.data.importedCount} imported, ${res.data.skippedCount} skipped.`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setImporting(false);
    }
  };

  const load = async () => {
    try {
      setLoading(true);
      const [sRes, dRes] = await Promise.all([
        apiClient.get('/students'),
        apiClient.get('/departments'),
      ]);
      setStudents(sRes.data.students);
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

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.studentNumber.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.teamName?.toLowerCase().includes(q) ?? false)
    );
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/students', {
        fullName: fullName.trim(),
        email: email.trim(),
        studentNumber: studentNumber.trim(),
        academicYear: '2026-2027',
        program: program.trim(),
        departmentId: Number(departmentId),
        gpa: Number(gpa),
      });
      setOpen(false);
      setFullName('');
      setEmail('');
      setStudentNumber('');
      setBanner({ kind: 'success', text: 'Undergraduate student registered.' });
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
        eyebrow="Student Roster"
        title="Undergraduate Students"
        subtitle="Manage final-year student roster, academic standing, and project team assignments."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setImportOpen(true)} className="btn-secondary text-xs sm:text-sm">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Bulk Import CSV</span>
            </button>
            <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Register Student</span>
            </button>
          </div>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search students"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, email, or team..."
            className="input-field pl-9"
          />
        </div>
        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
          {filtered.length} of {students.length} students
        </span>
      </div>

      {loading ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Student ID</th>
                <th className="py-3 px-4">Name &amp; Email</th>
                <th className="py-3 px-4">Department / Program</th>
                <th className="py-3 px-4 text-right">GPA</th>
                <th className="py-3 px-4">Account / Eligibility</th>
                <th className="py-3 px-5">Assigned Team</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {filtered.map((s) => (
                <tr
                  key={s.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {s.studentNumber}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={s.fullName} src={s.avatarUrl} size="sm" tone="blue" />
                      <div>
                        <div className="font-semibold text-[#0a2540] dark:text-white">
                          {s.fullName}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {s.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    <div className="font-medium text-[#0a2540] dark:text-white">
                      {s.departmentName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{s.program}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-bold text-[#0a2540] dark:text-white">
                    {s.gpa.toFixed(2)}
                  </td>
                  <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleStudentStatus(
                            s,
                            s.accountStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE'
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                          s.accountStatus === 'INACTIVE'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {s.accountStatus === 'INACTIVE' ? 'Inactive' : 'Active'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleEligible(s)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                          s.isFinalYearEligible === false
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {s.isFinalYearEligible === false ? 'Ineligible' : 'Eligible'}
                      </button>
                    </div>
                  </td>
                  <td className="py-3.5 px-5 text-xs">
                    {s.teamName ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 ring-1 ring-inset ring-indigo-700/15 dark:ring-indigo-500/30 font-medium">
                        {s.teamCode} · {s.teamName}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20 font-medium">
                        Unassigned
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={open}
        title="Register Final-Year Student"
        subtitle="Creates a student portal account with bcrypt-hashed initial credentials."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stu-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Full Name
              </label>
              <input
                id="stu-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="stu-num"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Student Number
              </label>
              <input
                id="stu-num"
                type="text"
                required
                placeholder="UG-2023-0601"
                value={studentNumber}
                onChange={(e) => setStudentNumber(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="stu-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              University Email
            </label>
            <input
              id="stu-email"
              type="email"
              required
              placeholder="student@dbu.edu.et"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="stu-dept"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Department
              </label>
              <select
                id="stu-dept"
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
                htmlFor="stu-prog"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Program
              </label>
              <input
                id="stu-prog"
                type="text"
                required
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="stu-gpa"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                GPA
              </label>
              <input
                id="stu-gpa"
                type="number"
                step="0.01"
                min={0}
                max={4}
                required
                value={gpa}
                onChange={(e) => setGpa(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Registering...' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        title="Bulk Import Students (CSV)"
        subtitle="SRS FR-78 / FR-82 / FR-83: Paste CSV rows (fullName,email,studentNumber,program,gpa). Duplicate IDs and emails are automatically skipped."
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={handleBulkImport} className="space-y-4">
          <textarea
            rows={7}
            required
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className="input-field font-mono-tabular text-xs"
          />
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setImportOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={importing} className="btn-primary">
              {importing ? 'Importing...' : 'Run Import'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== TEAMS PAGE (BR-01: 3-4 STUDENTS) ========================
export function AdminTeamsPage() {
  const [teams, setTeams] = useState([]);
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [workloadCfg, setWorkloadCfg] = useState({
    creditHoursPerSupervisedTeam: 1.5,
    maxCombinedCreditHours: 15,
  });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [initialTitle, setInitialTitle] = useState('');
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [assignTeam, setAssignTeam] = useState(null);
  const [assignAdvisorId, setAssignAdvisorId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [overrideWorkload, setOverrideWorkload] = useState(false);
  const [assignError, setAssignError] = useState(null);
  const [assigning, setAssigning] = useState(false);

  const handleTeamApproval = async (team, status) => {
    setBanner(null);
    try {
      await apiClient.post(`/teams/${team.id}/approval`, {
        status,
        comments:
          status === 'APPROVED'
            ? 'Team composition verified and approved by Department Head.'
            : 'Please revise team composition or proposal details and resubmit.',
      });
      setBanner({
        kind: 'success',
        text: `Team ${team.name} marked ${status}. Members notified.`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const load = async () => {
    try {
      setLoading(true);
      const [tRes, sRes, dRes, aRes] = await Promise.all([
        apiClient.get('/teams'),
        apiClient.get('/students'),
        apiClient.get('/departments'),
        apiClient.get('/advisors/workload'),
      ]);
      setTeams(tRes.data.teams);
      setStudents(sRes.data.students);
      setDepartments(dRes.data.departments);
      setAdvisors(aRes.data.advisors);
      if (aRes.data.workloadFormulaConfig) {
        setWorkloadCfg(aRes.data.workloadFormulaConfig);
      }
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

  const unassignedStudents = students.filter((s) => !s.teamId);

  const toggleStudent = (id) => {
    setFormError(null);
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    setFormError(null);
    if (selectedStudentIds.length < 3 || selectedStudentIds.length > 4) {
      setFormError(
        `BR-01 violation: Every final-year project team must contain 3 to 4 students (currently selected: ${selectedStudentIds.length}).`
      );
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.post('/teams', {
        name: teamName.trim(),
        academicYear: '2026-2027',
        departmentId: Number(departmentId),
        studentIds: selectedStudentIds,
        initialProjectTitle: initialTitle.trim() || undefined,
      });
      setOpen(false);
      setTeamName('');
      setInitialTitle('');
      setSelectedStudentIds([]);
      setBanner({ kind: 'success', text: 'Project team formed. Select an advisor to assign right away.' });
      await load();
      if (res.data?.team && res.data?.project && advisors.length > 0) {
        setAssignError(null);
        setAssignNotes('');
        setOverrideWorkload(false);
        setAssignAdvisorId(String(advisors[0].id));
        setAssignTeam({
          ...res.data.team,
          project: {
            ...res.data.project,
            advisor: null,
          },
        });
      }
    } catch (err) {
      setFormError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = (team) => {
    setAssignError(null);
    setAssignNotes('');
    setOverrideWorkload(false);
    const currentAdvId = team.project?.advisor?.advisorId;
    setAssignAdvisorId(String(currentAdvId ?? advisors[0]?.id ?? ''));
    setAssignTeam(team);
  };

  const selectedAssignAdvisor = advisors.find((a) => String(a.id) === assignAdvisorId) ?? null;
  const sameAdvisorAlready = Boolean(
    assignTeam?.project?.advisor?.advisorId &&
      selectedAssignAdvisor &&
      assignTeam.project.advisor.advisorId === selectedAssignAdvisor.id
  );
  const projectedTeams = selectedAssignAdvisor
    ? selectedAssignAdvisor.activeTeamCount + (sameAdvisorAlready ? 0 : 1)
    : 0;
  const projectedCredits = selectedAssignAdvisor
    ? Number(
        (
          selectedAssignAdvisor.teachingCreditHours +
          projectedTeams * workloadCfg.creditHoursPerSupervisedTeam
        ).toFixed(2)
      )
    : 0;
  const projectedOverCapacity = Boolean(
    selectedAssignAdvisor &&
      (projectedTeams > selectedAssignAdvisor.maxTeamCapacity ||
        projectedCredits > workloadCfg.maxCombinedCreditHours)
  );

  const handleAssignAdvisor = async (e) => {
    e.preventDefault();
    if (!assignTeam?.project?.id || !assignAdvisorId) return;
    setAssigning(true);
    setAssignError(null);
    try {
      const res = await apiClient.post('/advisor-assignments', {
        projectId: assignTeam.project.id,
        advisorId: Number(assignAdvisorId),
        notes: assignNotes.trim() || undefined,
        overrideWorkload,
      });
      setAssignTeam(null);
      setAssignNotes('');
      setOverrideWorkload(false);
      setBanner({
        kind: 'success',
        text: res.data.workloadWarning
          ? `Advisor assigned to ${assignTeam.name} (${res.data.workloadWarning}).`
          : `Advisor assigned to ${assignTeam.name}. Team and advisor have been notified.`,
      });
      await load();
    } catch (err) {
      setAssignError(extractApiError(err));
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Team Formation"
        title="Project Teams"
        subtitle="BR-01 enforced: Every undergraduate final-year project team must contain strictly 3–4 students."
        action={
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setOpen(true);
            }}
            className="btn-primary text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Create Project Team</span>
          </button>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : (
        <div className="space-y-4">
          {teams.map((t) => (
            <div key={t.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                      {t.teamCode}
                    </span>
                    <span>{t.departmentName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{t.memberCount} students</span>
                    <span className="font-rule-code text-[11px] text-indigo-600 dark:text-indigo-400">
                      (BR-01 valid)
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-[#0a2540] dark:text-white">
                    {t.name}
                  </h3>
                  {t.project && (
                    <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                        {t.project.projectCode}:
                      </span>{' '}
                      {t.project.title}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      t.status === 'APPROVED' || t.status === 'ACTIVE'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : t.status === 'PENDING_APPROVAL'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        : t.status === 'REJECTED'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Team: {(t.status || 'FORMING').replace(/_/g, ' ')}
                  </span>
                  {t.status === 'PENDING_APPROVAL' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTeamApproval(t, 'APPROVED')}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve Team</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeamApproval(t, 'REJECTED')}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                  {t.project && <StatusLabel status={t.project.status} />}
                  {t.project && (
                    <button
                      type="button"
                      onClick={() => openAssignModal(t)}
                      className={
                        t.project.advisor
                          ? 'btn-secondary text-xs py-1.5 px-3'
                          : 'btn-primary text-xs py-1.5 px-3.5'
                      }
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.project.advisor ? 'Change Advisor' : 'Assign Advisor'}</span>
                    </button>
                  )}
                </div>
              </div>

              {t.project && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">Advisor:</span>
                  {t.project.advisor ? (
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 font-medium">
                      <UserAvatar
                        name={t.project.advisor.fullName}
                        src={t.project.advisor.avatarUrl}
                        size="sm"
                        tone="emerald"
                      />
                      <span>{t.project.advisor.fullName}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20 font-semibold">
                      Awaiting Advisor Assignment (BR-03)
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {t.members.map((m) => (
                  <div
                    key={m.studentId}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs"
                  >
                    <UserAvatar name={m.fullName} src={m.avatarUrl} size="sm" tone="blue" />
                    <div>
                      <span className="font-semibold text-[#0a2540] dark:text-white">
                        {m.fullName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 ml-1.5 font-mono-tabular">
                        {m.studentNumber}
                      </span>
                      {m.roleInTeam === 'Team Lead' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-[#fef2f2] dark:bg-[#ea5853]/20 text-[#c93c37] dark:text-[#ff9c98] text-[10px] font-bold uppercase tracking-wider">
                          Lead
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Create Project Team (BR-01)"
        subtitle="Select strictly 3 to 4 unassigned undergraduate students to form a new project team."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          {formError && <AlertBanner kind="error" message={formError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="team-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Team Name
              </label>
              <input
                id="team-name"
                type="text"
                required
                placeholder="e.g., Team Horizon"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="input-field mt-1"
              />
            </div>
            <div>
              <label
                htmlFor="team-dept"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Department
              </label>
              <select
                id="team-dept"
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
          </div>

          <div>
            <label
              htmlFor="team-proj-title"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Preliminary Project Title (Optional)
            </label>
            <input
              id="team-proj-title"
              type="text"
              value={initialTitle}
              onChange={(e) => setInitialTitle(e.target.value)}
              placeholder="Optional working title prior to formal proposal..."
              className="input-field mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              <span>Select Unassigned Students (3–4 required)</span>
              <span className="font-mono-tabular text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Selected: {selectedStudentIds.length} / 3–4
              </span>
            </div>
            {unassignedStudents.length === 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                All registered students are already assigned to teams. Register new students first.
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
                {unassignedStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(s.id)}
                        onChange={() => toggleStudent(s.id)}
                        className="rounded border-slate-300"
                      />
                      <span className="font-medium text-[#0a2540] dark:text-white">
                        {s.fullName}
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {s.studentNumber}
                      </span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {s.departmentCode}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Creating Team...' : 'Create Team'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(assignTeam)}
        title={assignTeam ? `Assign Advisor — ${assignTeam.name}` : 'Assign Advisor'}
        subtitle="Department Head advisor allocation with live BR-04 workload visibility."
        onClose={() => setAssignTeam(null)}
      >
        <form onSubmit={handleAssignAdvisor} className="space-y-4">
          {assignError && <AlertBanner kind="error" message={assignError} />}

          {advisors.length === 0 ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              No faculty advisors are registered yet. Add an advisor under Advisors first.
            </p>
          ) : (
            <>
              <div>
                <label
                  htmlFor="team-assign-adv"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Faculty Advisor
                </label>
                <select
                  id="team-assign-adv"
                  value={assignAdvisorId}
                  onChange={(e) => {
                    setAssignAdvisorId(e.target.value);
                    setOverrideWorkload(false);
                  }}
                  className="input-field mt-1"
                >
                  {advisors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.departmentCode}) — {a.activeTeamCount}/{a.maxTeamCapacity} teams ({a.workload.totalCreditHours} cr)
                    </option>
                  ))}
                </select>
              </div>

              {selectedAssignAdvisor && (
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
                      {projectedTeams} / {selectedAssignAdvisor.maxTeamCapacity} teams · {projectedCredits} / {workloadCfg.maxCombinedCreditHours} cr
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
                        Exceeds capacity. Confirm Department Head override (requires rationale below).
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="team-assign-notes"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Assignment Rationale {projectedOverCapacity ? '(Required)' : '(Optional)'}
                </label>
                <input
                  id="team-assign-notes"
                  type="text"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="e.g., Aligned with advisor specialization"
                  className="input-field mt-1"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAssignTeam(null)} className="btn-secondary">
              Later
            </button>
            {advisors.length > 0 && (
              <button type="submit" disabled={assigning} className="btn-primary">
                {assigning ? 'Assigning...' : 'Confirm Advisor Assignment'}
              </button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== PROJECTS MANAGEMENT PAGE ========================
export function AdminProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [editing, setEditing] = useState(null);
  const [nextStatus, setNextStatus] = useState('IN_PROGRESS');
  const [nextTitle, setNextTitle] = useState('');
  const [overrideTransition, setOverrideTransition] = useState(false);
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

  const filtered = projects.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.projectCode.toLowerCase().includes(q) ||
      p.teamName.toLowerCase().includes(q)
    );
  });

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.put(`/projects/${editing.id}/status`, {
        status: nextStatus,
        title: nextTitle.trim(),
        overrideTransition,
      });
      setEditing(null);
      setBanner({ kind: 'success', text: 'Project status and title updated.' });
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
        eyebrow="Lifecycle Control"
        title="Final-Year Projects"
        subtitle="Manage project titles, enforce configurable 16-state workflow transitions, and monitor completion."
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search projects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project code, title, or team..."
            className="input-field pl-9"
          />
        </div>
        <select
          aria-label="Filter by project status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-auto min-w-[200px]"
        >
          <option value="ALL">All Statuses</option>
          {ALL_PROJECT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {PROJECT_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingRows rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matching projects" description="Adjust your search or status filter." />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Project &amp; Team</th>
                <th className="py-3 px-4">Advisor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Qualification</th>
                <th className="py-3 px-4">Progress</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {filtered.map((p) => (
                <tr
                  key={p.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {p.projectCode} · {p.teamName} ({p.departmentCode})
                    </div>
                    <div className="font-semibold text-[#0a2540] dark:text-white mt-0.5">
                      {p.title}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    {p.advisor?.fullName ?? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-medium">
                        Unassigned
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusLabel status={p.status} />
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusLabel status={p.defenseQualificationStatus} />
                  </td>
                  <td className="py-3.5 px-4 w-36">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <ProgressBar value={p.progressPercentage} size="sm" />
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#0a2540] dark:text-slate-200 w-9 text-right">
                        {p.progressPercentage}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(p);
                        setNextStatus(p.status);
                        setNextTitle(p.title);
                        setOverrideTransition(false);
                      }}
                      className="btn-secondary px-3 py-1 text-xs"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title={`Manage ${editing?.projectCode ?? ''}`}
        subtitle="Update official title or advance project status along the workflow."
        onClose={() => setEditing(null)}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label
              htmlFor="edit-proj-title"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Official Project Title
            </label>
            <input
              id="edit-proj-title"
              type="text"
              required
              minLength={5}
              value={nextTitle}
              onChange={(e) => setNextTitle(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="edit-proj-status"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Lifecycle Status
            </label>
            <select
              id="edit-proj-status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="input-field mt-1"
            >
              {ALL_PROJECT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PROJECT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideTransition}
              onChange={(e) => setOverrideTransition(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>
              Department Head administrative override (bypass strict state transition check)
            </span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Updating...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
