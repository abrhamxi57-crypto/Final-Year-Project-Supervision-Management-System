import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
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
          <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Register Student</span>
          </button>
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
    </div>
  );
}

// ======================== TEAMS PAGE (BR-01: 3-4 STUDENTS) ========================
export function AdminTeamsPage() {
  const [teams, setTeams] = useState([]);
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [initialTitle, setInitialTitle] = useState('');
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [tRes, sRes, dRes] = await Promise.all([
        apiClient.get('/teams'),
        apiClient.get('/students'),
        apiClient.get('/departments'),
      ]);
      setTeams(tRes.data.teams);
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
      await apiClient.post('/teams', {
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
      setBanner({ kind: 'success', text: 'Project team formed and initialized.' });
      await load();
    } catch (err) {
      setFormError(extractApiError(err));
    } finally {
      setSaving(false);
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
                {t.project && <StatusLabel status={t.project.status} />}
              </div>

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
