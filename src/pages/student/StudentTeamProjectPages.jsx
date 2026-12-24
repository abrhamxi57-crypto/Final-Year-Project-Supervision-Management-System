import React, { useEffect, useState } from 'react';
import { Lock, Plus, UserPlus, Users } from 'lucide-react';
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

export function StudentTeamPage() {
  const { user, refreshProfile } = useAuth();
  const [team, setTeam] = useState(null);
  const [availableStudents, setAvailableStudents] = useState([]);
  const [joinableTeams, setJoinableTeams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [teamName, setTeamName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [initialTitle, setInitialTitle] = useState('');
  const [selectedTeammates, setSelectedTeammates] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [joiningTeamId, setJoiningTeamId] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const teamRes = await apiClient.get('/teams');
      const myTeam = teamRes.data.teams[0] ?? null;
      setTeam(myTeam);

      if (!myTeam) {
        const [availRes, joinRes, deptRes] = await Promise.all([
          apiClient.get('/students/available'),
          apiClient.get('/teams/joinable'),
          apiClient.get('/departments'),
        ]);
        const myStuId = user?.studentId ?? null;
        setAvailableStudents(availRes.data.students.filter((s) => s.id !== myStuId));
        setJoinableTeams(joinRes.data.teams);
        setDepartments(deptRes.data.departments);
        if (deptRes.data.departments.length > 0 && !departmentId) {
          const ownDept = user?.departmentId
            ? deptRes.data.departments.find((d) => d.id === user.departmentId)
            : null;
          setDepartmentId(String(ownDept?.id ?? deptRes.data.departments[0].id));
        }
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleTeammate = (id) => {
    setBanner(null);
    setSelectedTeammates((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const handleFormTeam = async (e) => {
    e.preventDefault();
    const totalCount = selectedTeammates.length + (user?.studentId ? 1 : 0);
    if (totalCount < 3 || totalCount > 4) {
      setBanner({
        kind: 'error',
        text: `BR-01 violation: Final-year project teams must contain 3 to 4 students (you + ${selectedTeammates.length} selected = ${totalCount}).`,
      });
      return;
    }
    setSubmitting(true);
    setBanner(null);
    try {
      await apiClient.post('/teams', {
        name: teamName.trim(),
        academicYear: '2026-2027',
        departmentId: Number(departmentId),
        studentIds: selectedTeammates,
        initialProjectTitle: initialTitle.trim() || undefined,
      });
      await refreshProfile().catch(() => {});
      setTeamName('');
      setInitialTitle('');
      setSelectedTeammates([]);
      setBanner({ kind: 'success', text: 'Project team formed successfully.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinTeam = async (joinId) => {
    setJoiningTeamId(joinId);
    setBanner(null);
    try {
      await apiClient.post(`/teams/${joinId}/join`);
      await refreshProfile().catch(() => {});
      setBanner({ kind: 'success', text: 'Joined project team successfully.' });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setJoiningTeamId(null);
    }
  };

  if (loading) return <LoadingRows rows={4} />;
  if (error) return <AlertBanner kind="error" message={error} />;
  if (!team) {
    const totalWithSelf = selectedTeammates.length + (user?.studentId ? 1 : 0);
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Team Formation"
          title="Form or Join a Project Team"
          subtitle="Collaborate with School of Computing peers in teams of 3–4 undergraduate students (BR-01)."
        />

        {banner && (
          <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleFormTeam} className="lg:col-span-7 card-surface p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                  Form a New Project Team
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select 2 or 3 unassigned classmates to form a 3–4 student group with yourself as lead.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-mono-tabular font-semibold ${
                  totalWithSelf >= 3 && totalWithSelf <= 4
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                }`}
              >
                {totalWithSelf} / 4 students
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="stu-team-name"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Team Name
                </label>
                <input
                  id="stu-team-name"
                  type="text"
                  required
                  minLength={2}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g., Team Apex"
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="stu-team-dept"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Computing Department
                </label>
                <select
                  id="stu-team-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="input-field mt-1"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="stu-team-title"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Initial Project Title (Optional)
              </label>
              <input
                id="stu-team-title"
                type="text"
                value={initialTitle}
                onChange={(e) => setInitialTitle(e.target.value)}
                placeholder="You can also submit or refine your proposal right after forming the team"
                className="input-field mt-1"
              />
            </div>

            <div>
              <div className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                Select 2–3 Teammates ({availableStudents.length} available)
              </div>
              {availableStudents.length < 2 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400">
                  At least 2 additional unassigned students are needed to form a new 3–4 member team. You may join an open team on the right if available.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800">
                  {availableStudents.map((s) => {
                    const checked = selectedTeammates.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTeammate(s.id)}
                            className="rounded border-slate-300"
                          />
                          <span className="font-semibold text-[#0a2540] dark:text-white truncate">
                            {s.fullName}
                          </span>
                          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                            {s.studentNumber}
                          </span>
                        </div>
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">
                          {s.departmentCode}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || totalWithSelf < 3 || totalWithSelf > 4}
              className="btn-primary w-full"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Creating Team...' : 'Form Team (BR-01 Compliant)'}</span>
            </button>
          </form>

          <div className="lg:col-span-5 card-surface p-6 space-y-4 self-start">
            <div>
              <h2 className="text-base font-bold text-[#0a2540] dark:text-white">
                Join an Open Project Team
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Existing School of Computing teams with fewer than 4 members can accept a teammate.
              </p>
            </div>

            {joinableTeams.length === 0 ? (
              <EmptyState
                title="No open teams right now"
                description="All active teams currently have 4 members. Use the form on the left to start a new 3–4 member team."
                icon={Users}
              />
            ) : (
              <div className="space-y-3">
                {joinableTeams.map((jt) => (
                  <div
                    key={jt.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                          {jt.teamCode} · {jt.departmentName}
                        </div>
                        <div className="text-sm font-bold text-[#0a2540] dark:text-white">
                          {jt.name}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-mono-tabular font-semibold">
                        {jt.memberCount} / 4 seats
                      </span>
                    </div>
                    {jt.projectTitle && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {jt.projectTitle}
                      </p>
                    )}
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Members: {jt.members.map((m) => m.fullName).join(', ')}
                    </div>
                    <button
                      type="button"
                      disabled={joiningTeamId === jt.id}
                      onClick={() => handleJoinTeam(jt.id)}
                      className="btn-secondary w-full py-2 text-xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{joiningTeamId === jt.id ? 'Joining...' : 'Join Team'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Project Team"
        title={`My Team — ${team.name}`}
        subtitle={`${team.teamCode} · ${team.departmentName} · Academic Year ${team.academicYear} · ${team.memberCount} Students (BR-01 compliant)`}
      />

      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
              <th className="py-3 px-5">Student Number</th>
              <th className="py-3 px-5">Member</th>
              <th className="py-3 px-5">University Email</th>
              <th className="py-3 px-5">Team Role</th>
              <th className="py-3 px-5">Degree Program</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {team.members.map((m) => (
              <tr
                key={m.studentId}
                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="py-3.5 px-5 font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {m.studentNumber}
                </td>
                <td className="py-3.5 px-5">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar name={m.fullName} src={m.avatarUrl} size="sm" tone="blue" />
                    <span className="font-semibold text-[#0a2540] dark:text-white">
                      {m.fullName}
                    </span>
                  </div>
                </td>
                <td className="py-3.5 px-5 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                  {m.email}
                </td>
                <td className="py-3.5 px-5">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium">
                    {m.roleInTeam}
                  </span>
                </td>
                <td className="py-3.5 px-5 text-slate-600 dark:text-slate-300">
                  {m.program ?? 'Undergraduate Final-Year Project'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function StudentProjectPage() {
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/projects')
      .then((res) => setProject(res.data.projects[0] ?? null))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={4} />;
  if (error) return <AlertBanner kind="error" message={error} />;
  if (!project) {
    return (
      <EmptyState
        title="No project registered yet"
        description="Your project record will appear here once your team is formed."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Project Dossier"
        title="My Final-Year Project"
        subtitle={`${project.projectCode} · ${project.departmentName} · ${project.academicYear}`}
      />

      <div className="card-surface p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Approved / Active Title
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#0a2540] dark:text-white">
              {project.title}
            </h2>
          </div>
          <StatusLabel status={project.status} />
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Project Abstract
          </h3>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {project.abstract}
          </p>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
          <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
            <dt className="text-xs text-slate-500 dark:text-slate-400">
              Research / Engineering Domain
            </dt>
            <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white">{project.domain}</dd>
          </div>
          <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
            <dt className="text-xs text-slate-500 dark:text-slate-400">Defense Qualification</dt>
            <dd className="mt-1.5">
              <StatusLabel status={project.defenseQualificationStatus} />
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <dt className="text-slate-500 dark:text-slate-400">Completion Progress</dt>
              <dd className="font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                {project.progressPercentage}%
              </dd>
            </div>
            <ProgressBar value={project.progressPercentage} />
          </div>
        </dl>

        {project.defenseQualificationNotes && (
          <div className="rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 p-4">
            <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-300">
              Advisor Qualification Notes
            </div>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {project.defenseQualificationNotes}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function StudentAdvisorPage() {
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/projects')
      .then((res) => setProject(res.data.projects[0] ?? null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={3} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Faculty Supervision"
        title="Assigned Faculty Advisor"
        subtitle="Advisors are assigned exclusively by the department coordinator after proposal approval (BR-03)."
      />

      {project?.advisor ? (
        <div className="card-surface p-6 max-w-2xl space-y-5">
          <div className="flex items-center gap-4">
            <UserAvatar name={project.advisor.fullName} src={project.advisor.avatarUrl} size="lg" tone="emerald" />
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {project.advisor.staffNumber} · {project.advisor.academicRank}
              </div>
              <h2 className="mt-0.5 text-xl font-bold text-[#0a2540] dark:text-white">
                {project.advisor.fullName}
              </h2>
            </div>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Email</dt>
              <dd className="mt-1 font-mono-tabular font-medium text-[#0a2540] dark:text-white">
                {project.advisor.email}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Office Location</dt>
              <dd className="mt-1 font-medium text-[#0a2540] dark:text-white">
                {project.advisor.officeLocation ?? 'TBA'}
              </dd>
            </div>
            <div className="sm:col-span-2 rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
              <dt className="text-xs text-slate-500 dark:text-slate-400">
                Research Specialization
              </dt>
              <dd className="mt-1 font-medium text-[#0a2540] dark:text-white">
                {project.advisor.specialization}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <EmptyState
          title="Advisor not yet assigned"
          description="Your department head will assign a faculty advisor once your project proposal is approved (BR-03)."
        />
      )}
    </div>
  );
}

export function StudentProposalPage() {
  const [project, setProject] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [objectives, setObjectives] = useState('');
  const [methodology, setMethodology] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [pRes, prRes] = await Promise.all([
        apiClient.get('/projects'),
        apiClient.get('/proposals'),
      ]);
      setProject(pRes.data.projects[0] ?? null);
      setProposals(prRes.data.proposals);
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
    if (!project) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiClient.post('/proposals', {
        projectId: project.id,
        title: title.trim(),
        problemStatement: problemStatement.trim(),
        objectives: objectives.trim(),
        methodology: methodology.trim(),
      });
      setOpen(false);
      setTitle('');
      setProblemStatement('');
      setObjectives('');
      setMethodology('');
      setBanner({ kind: 'success', text: 'Proposal submitted for departmental review.' });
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
        eyebrow="Proposal Versioning"
        title="Project Proposal & Submission History"
        subtitle="Complete version history including rejected proposals and revised resubmissions (BR-07)."
        action={
          project ? (
            <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Submit New / Revised Proposal</span>
            </button>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={3} />
      ) : proposals.length === 0 ? (
        <EmptyState
          title="No proposals submitted yet"
          description="Submit your team's project title, problem statement, objectives, and methodology for departmental review."
        />
      ) : (
        <div className="space-y-4">
          {proposals.map((pr) => (
            <div key={pr.id} className="card-surface p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    Proposal v{pr.versionNumber}
                  </span>
                  <span>Submitted {formatDate(pr.submittedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>by {pr.submittedByName}</span>
                </div>
                <StatusLabel status={pr.status} />
              </div>

              <h3 className="text-base font-bold text-[#0a2540] dark:text-white">{pr.title}</h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Problem Statement
                  </div>
                  <p className="mt-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {pr.problemStatement}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Objectives
                  </div>
                  <p className="mt-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {pr.objectives}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Methodology
                  </div>
                  <p className="mt-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {pr.methodology}
                  </p>
                </div>
              </div>

              {pr.reviewComments && (
                <div className="rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-[#0a2540] dark:text-white">
                    Reviewer Comments:{' '}
                  </span>
                  {pr.reviewComments}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Submit Project Proposal"
        subtitle="If a previous proposal was rejected (BR-07), this submission creates a new tracked version while preserving history."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="prop-title"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Proposed Project Title
            </label>
            <input
              id="prop-title"
              type="text"
              required
              minLength={6}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="prop-problem"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Problem Statement
            </label>
            <textarea
              id="prop-problem"
              rows={3}
              required
              minLength={15}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="prop-obj"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project Objectives
            </label>
            <textarea
              id="prop-obj"
              rows={2}
              required
              minLength={10}
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="prop-meth"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Proposed Methodology
            </label>
            <textarea
              id="prop-meth"
              rows={2}
              required
              minLength={10}
              value={methodology}
              onChange={(e) => setMethodology(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Submitting...' : 'Submit Proposal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function StudentDefensePage() {
  const [defenses, setDefenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    apiClient
      .get('/defenses')
      .then((res) => setDefenses(res.data.defenses))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={3} />;
  if (error) return <AlertBanner kind="error" message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Defense Logistics"
        title="Defense Information"
        subtitle="Official defense schedule, mode, room allocation or online link. Examiner identity remains strictly hidden before defense (BR-06)."
      />

      {defenses.length === 0 ? (
        <EmptyState
          title="Defense not yet scheduled"
          description="Once your advisor marks your project Qualified for Defense (BR-08), the Department Head will allocate a defense date, time, and room or online meeting link."
        />
      ) : (
        <div className="space-y-4">
          {defenses.map((d) => (
            <div key={d.id} className="card-surface p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                    {d.projectCode}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#0a2540] dark:text-white">
                    {d.projectTitle}
                  </h2>
                </div>
                <StatusLabel status={d.status} />
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Defense Date</dt>
                  <dd className="mt-1 font-mono-tabular font-bold text-[#0a2540] dark:text-white">
                    {d.defenseDate}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Scheduled Time</dt>
                  <dd className="mt-1 font-mono-tabular font-bold text-[#0a2540] dark:text-white">
                    {d.startTime} – {d.endTime}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Defense Mode</dt>
                  <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white">
                    {d.mode === 'IN_PERSON' ? 'In-Person (On Campus)' : 'Online Video Defense'}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 p-3.5">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">
                    {d.mode === 'IN_PERSON' ? 'Allocated Room' : 'Online Meeting Link'}
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0a2540] dark:text-white break-all">
                    {d.mode === 'IN_PERSON'
                      ? `${d.roomCode ?? 'TBA'} · ${d.building ?? ''}`
                      : d.onlineMeetingLink ?? 'Link pending'}
                  </dd>
                </div>
              </dl>

              {d.notes && (
                <div className="text-sm text-slate-700 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-semibold text-[#0a2540] dark:text-white">
                    Instructions:{' '}
                  </span>
                  {d.notes}
                </div>
              )}

              <div className="flex items-start gap-2.5 p-4 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 rounded-xl text-xs text-slate-700 dark:text-slate-300">
                <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-[#0a2540] dark:text-white">
                    Examiner Identity Protected (BR-06):{' '}
                  </span>
                  {d.examinerVisibilityNotice ||
                    'Assigned examiners are confidential prior to the defense and cannot be viewed by student accounts.'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
