import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  LayoutList,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusLabel,
} from '../../components/ui';
import { addMinutesToTime } from '../../utils/domainRules';

function formatCalendarDayHeader(ymd) {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3) return ymd;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// ======================== DEFENSE SCHEDULING ENGINE ========================
export function AdminDefensesPage() {
  const [defenses, setDefenses] = useState([]);
  const [projects, setProjects] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [examiners, setExaminers] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [defaultDurationMin, setDefaultDurationMin] = useState(30);

  // Filters & view mode
  const [viewMode, setViewMode] = useState('timetable');
  const [filterDate, setFilterDate] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterRoomId, setFilterRoomId] = useState('');
  const [filterExaminerId, setFilterExaminerId] = useState('');
  const [filterAdvisorId, setFilterAdvisorId] = useState('');
  const [filterMode, setFilterMode] = useState('');

  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Create / Edit modal state
  const [open, setOpen] = useState(false);
  const [editingDefense, setEditingDefense] = useState(null);
  const [projectId, setProjectId] = useState('');
  const [defenseDate, setDefenseDate] = useState('2026-12-15');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:30');
  const [mode, setMode] = useState('IN_PERSON');
  const [roomId, setRoomId] = useState('');
  const [onlineMeetingLink, setOnlineMeetingLink] = useState('https://meet.dbu.edu.et/defense-room');
  const [selectedExaminerIds, setSelectedExaminerIds] = useState([]);
  const [editStatus, setEditStatus] = useState('SCHEDULED');
  const [notes, setNotes] = useState('');
  const [availability, setAvailability] = useState(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadScheduleAndRefs = async () => {
    try {
      setLoading(true);
      const [schedRes, pRes, rRes, eRes, advRes, deptRes] = await Promise.all([
        apiClient.get('/defenses/schedule', {
          params: {
            date: filterDate || undefined,
            departmentId: filterDeptId || undefined,
            roomId: filterRoomId || undefined,
            examinerId: filterExaminerId || undefined,
            advisorId: filterAdvisorId || undefined,
            mode: filterMode || undefined,
          },
        }),
        apiClient.get('/projects'),
        apiClient.get('/rooms'),
        apiClient.get('/examiners'),
        apiClient.get('/advisors/workload'),
        apiClient.get('/departments'),
      ]);

      setDefenses(schedRes.data.schedule);
      const dur = schedRes.data.config?.defaultDefenseDurationMinutes ?? 30;
      setDefaultDurationMin(dur);

      setProjects(pRes.data.projects);
      setRooms(rRes.data.rooms);
      setExaminers(eRes.data.examiners);
      setAdvisors(advRes.data.advisors);
      setDepartments(deptRes.data.departments);

      const qual = pRes.data.projects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED');
      if (qual.length > 0 && !projectId) {
        const unscheduled = qual.find((p) => p.status !== 'DEFENSE_SCHEDULED') ?? qual[0];
        setProjectId(String(unscheduled.id));
      }
      if (rRes.data.rooms.length > 0 && !roomId) {
        setRoomId(String(rRes.data.rooms[0].id));
      }
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScheduleAndRefs();
  }, [filterDate, filterDeptId, filterRoomId, filterExaminerId, filterAdvisorId, filterMode]);

  // Live conflict & room/examiner/supervisor availability checker
  useEffect(() => {
    if (!open || !projectId || !defenseDate || !startTime || !endTime) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setCheckingAvail(true);
        const res = await apiClient.get('/defenses/availability', {
          params: {
            projectId,
            defenseDate,
            startTime,
            endTime,
            mode,
            roomId: mode === 'IN_PERSON' ? roomId || undefined : undefined,
            onlineMeetingLink: mode === 'ONLINE' ? onlineMeetingLink : undefined,
            examinerIds: selectedExaminerIds.join(','),
            excludeDefenseId: editingDefense?.id ?? undefined,
          },
        });
        if (!cancelled) setAvailability(res.data);
      } catch {
        if (!cancelled) setAvailability(null);
      } finally {
        if (!cancelled) setCheckingAvail(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    open,
    projectId,
    defenseDate,
    startTime,
    endTime,
    mode,
    roomId,
    onlineMeetingLink,
    selectedExaminerIds,
    editingDefense,
  ]);

  const openCreateModal = () => {
    setEditingDefense(null);
    setFormError(null);
    setAvailability(null);
    setDefenseDate('2026-12-15');
    setStartTime('10:00');
    setEndTime(addMinutesToTime('10:00', defaultDurationMin));
    setMode('IN_PERSON');
    if (rooms.length > 0 && !roomId) setRoomId(String(rooms[0].id));
    setSelectedExaminerIds([]);
    setNotes('');
    setOpen(true);
  };

  const openEditModal = (d) => {
    setEditingDefense(d);
    setFormError(null);
    setAvailability(null);
    setProjectId(String(d.projectId));
    setDefenseDate(d.defenseDate);
    setStartTime(d.startTime);
    setEndTime(d.endTime);
    setMode(d.mode);
    setRoomId(d.roomId ? String(d.roomId) : rooms[0] ? String(rooms[0].id) : '');
    setOnlineMeetingLink(d.onlineMeetingLink ?? 'https://meet.dbu.edu.et/defense-room');
    setSelectedExaminerIds(d.examiners.map((e) => e.examinerId));
    setEditStatus((d.status) || 'RESCHEDULED');
    setNotes(d.notes ?? '');
    setOpen(true);
  };

  const toggleExaminer = (id) => {
    setSelectedExaminerIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveDefense = async (e) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        projectId: Number(projectId),
        defenseDate,
        startTime,
        endTime,
        mode,
        roomId: mode === 'IN_PERSON' ? Number(roomId) : null,
        onlineMeetingLink: mode === 'ONLINE' ? onlineMeetingLink.trim() : null,
        examinerIds: selectedExaminerIds,
        notes: notes.trim() || null,
        ...(editingDefense ? { status: editStatus } : {}),
      };

      if (editingDefense) {
        await apiClient.put(`/defenses/${editingDefense.id}`, payload);
        setBanner({
          kind: 'success',
          text: 'Defense schedule updated cleanly with zero conflicts. Relevant users notified.',
        });
      } else {
        await apiClient.post('/defenses', payload);
        setBanner({
          kind: 'success',
          text: 'Defense scheduled without room, examiner, or supervisor conflicts.',
        });
      }
      setOpen(false);
      await loadScheduleAndRefs();
    } catch (err) {
      const msg = extractApiError(err);
      const list = err?.response?.data?.conflicts;
      setFormError(Array.isArray(list) && list.length > 1 ? list.join(' ') : msg);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkCompleted = async (id) => {
    try {
      await apiClient.put(`/defenses/${id}/status`, { status: 'COMPLETED' });
      setBanner({ kind: 'success', text: 'Defense marked as COMPLETED.' });
      await loadScheduleAndRefs();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    }
  };

  const groupedByDate = defenses.reduce((acc, d) => {
    (acc[d.defenseDate] = acc[d.defenseDate] ?? []).push(d);
    return acc;
  }, {});
  const sortedDates = Object.keys(groupedByDate).sort();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Defense Scheduling Engine"
        title="Defense Timetable & Conflict Resolution"
        subtitle={`Validates advisor qualification (BR-08), room, examiner, and supervisor conflicts, with configurable ${defaultDurationMin}-minute default slot duration.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('timetable')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  viewMode === 'timetable'
                    ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Timetable</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Table</span>
              </button>
            </div>
            <button type="button" onClick={openCreateModal} className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Schedule Defense</span>
            </button>
          </div>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* Multi-Criteria Schedule Filter Bar */}
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
        <div>
          <label htmlFor="flt-date" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Date
          </label>
          <input
            id="flt-date"
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="input-field mt-1 py-1.5 font-mono-tabular"
          />
        </div>
        <div>
          <label htmlFor="flt-dept" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Department
          </label>
          <select
            id="flt-dept"
            value={filterDeptId}
            onChange={(e) => setFilterDeptId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="flt-room" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Room
          </label>
          <select
            id="flt-room"
            value={filterRoomId}
            onChange={(e) => setFilterRoomId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Rooms</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.roomCode}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="flt-exam" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Examiner
          </label>
          <select
            id="flt-exam"
            value={filterExaminerId}
            onChange={(e) => setFilterExaminerId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Examiners</option>
            {examiners.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="flt-adv" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Supervisor
          </label>
          <select
            id="flt-adv"
            value={filterAdvisorId}
            onChange={(e) => setFilterAdvisorId(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Supervisors</option>
            {advisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="flt-mode" className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Mode
          </label>
          <select
            id="flt-mode"
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value)}
            className="input-field mt-1 py-1.5"
          >
            <option value="">All Modes</option>
            <option value="IN_PERSON">In-Person</option>
            <option value="ONLINE">Online</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setFilterDate('');
            setFilterDeptId('');
            setFilterRoomId('');
            setFilterExaminerId('');
            setFilterAdvisorId('');
            setFilterMode('');
          }}
          className="btn-secondary py-2 text-xs justify-center"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {loading ? (
        <LoadingRows rows={4} />
      ) : defenses.length === 0 ? (
        <EmptyState
          title="No matching defenses scheduled"
          description="Adjust your timetable filters or schedule a qualified project defense."
          icon={Calendar}
        />
      ) : viewMode === 'timetable' ? (
        <div className="space-y-5">
          {sortedDates.map((dateStr) => (
            <div key={dateStr} className="card-surface overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0a2540] dark:text-white">
                    {formatCalendarDayHeader(dateStr)}
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {groupedByDate[dateStr].length} session(s)
                </span>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {groupedByDate[dateStr].map((d) => (
                  <div
                    key={d.id}
                    className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono-tabular text-xs font-bold shrink-0">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {d.startTime} – {d.endTime}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
                            {d.projectCode}
                          </span>
                          <span>· {d.teamName}</span>
                          {d.departmentCode && <span>({d.departmentCode})</span>}
                          <span>·</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {d.mode === 'IN_PERSON'
                              ? `${d.roomCode ?? 'TBA'} (${d.building ?? ''})`
                              : d.onlineMeetingLink}
                          </span>
                        </div>
                        <div className="mt-1 text-sm font-semibold text-[#0a2540] dark:text-white truncate">
                          {d.projectTitle}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                          <span>Supervisor: {d.advisorName ?? 'Unassigned'}</span>
                          <span>·</span>
                          <span>
                            Examiner(s):{' '}
                            {d.examiners.length > 0
                              ? d.examiners.map((e) => e.fullName).join(', ')
                              : 'Pending assignment'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <StatusLabel status={d.status} />
                      <button
                        type="button"
                        onClick={() => openEditModal(d)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reschedule</span>
                      </button>
                      {d.status !== 'COMPLETED' && d.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => handleMarkCompleted(d.id)}
                          className="btn-secondary px-2.5 py-1 text-xs"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Project &amp; Team</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Mode &amp; Venue</th>
                <th className="py-3 px-4">Supervisor</th>
                <th className="py-3 px-4">Assigned Examiner(s)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {defenses.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                      {d.projectCode} · {d.teamName}
                    </div>
                    <div className="font-semibold text-[#0a2540] dark:text-white mt-0.5">
                      {d.projectTitle}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono-tabular text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    <div className="font-semibold">{d.defenseDate}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {d.startTime} – {d.endTime}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    <div className="font-semibold text-[#0a2540] dark:text-white">
                      {d.mode === 'IN_PERSON' ? 'In-Person' : 'Online'}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      {d.mode === 'IN_PERSON'
                        ? `${d.roomCode ?? 'TBA'} (${d.building ?? ''})`
                        : d.onlineMeetingLink}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    {d.advisorName ?? 'Unassigned'}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">
                    {d.examiners.length > 0
                      ? d.examiners.map((e) => e.fullName).join(', ')
                      : 'Unassigned'}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusLabel status={d.status} />
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(d)}
                      className="btn-secondary px-2.5 py-1 text-xs"
                    >
                      Reschedule
                    </button>
                    {d.status === 'SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => handleMarkCompleted(d.id)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        Complete
                      </button>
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
        title={editingDefense ? `Reschedule ${editingDefense.projectCode} Defense` : 'Schedule Defense Session'}
        subtitle="Real-time conflict engine checks room availability, examiner panels, and supervisor overlap."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSaveDefense} className="space-y-4">
          {formError && <AlertBanner kind="error" message={formError} />}

          {/* Live Availability Banner */}
          {availability && (
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                availability.valid
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {availability.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Slot Verified Clear — No room, examiner, or supervisor conflicts</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      CONFLICT DETECTED ({checkingAvail ? 'checking...' : `${availability.conflicts.length} issue(s)`})
                    </span>
                  </>
                )}
              </div>
              {!availability.valid && (
                <ul className="list-disc pl-5 space-y-0.5">
                  {availability.conflicts.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              )}
              {availability.supervisor.advisorName && (
                <div className="text-[11px] opacity-90 pt-0.5">
                  Supervisor Check ({availability.supervisor.advisorName}):{' '}
                  {availability.supervisor.available
                    ? 'Available'
                    : availability.supervisor.conflictReason}
                </div>
              )}
            </div>
          )}

          <div>
            <label htmlFor="def-proj" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Project (Must be QUALIFIED per BR-08)
            </label>
            <select
              id="def-proj"
              disabled={Boolean(editingDefense)}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="input-field mt-1 disabled:opacity-60"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} ({p.teamName}) — [{p.defenseQualificationStatus}] {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="def-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Defense Date
              </label>
              <input
                id="def-date"
                type="date"
                required
                value={defenseDate}
                onChange={(e) => setDefenseDate(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="def-start" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Start Time
              </label>
              <input
                id="def-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setEndTime(addMinutesToTime(e.target.value, defaultDurationMin));
                }}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="def-end" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                End Time ({defaultDurationMin}m default)
              </label>
              <input
                id="def-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Defense Mode (BR-10)
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setMode('IN_PERSON')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'IN_PERSON'
                      ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  In-Person
                </button>
                <button
                  type="button"
                  onClick={() => setMode('ONLINE')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'ONLINE'
                      ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Online
                </button>
              </div>
            </div>

            {editingDefense && (
              <div>
                <label htmlFor="def-status" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Session Status
                </label>
                <select
                  id="def-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="RESCHEDULED">Rescheduled</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            )}
          </div>

          {mode === 'IN_PERSON' ? (
            <div>
              <label htmlFor="def-room" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Allocated Defense Room
              </label>
              <select
                id="def-room"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="input-field mt-1"
              >
                {rooms.map((r) => {
                  const roomStat = availability?.rooms.find((ar) => ar.roomId === r.id);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.roomCode} — {r.building} (Cap {r.capacity})
                      {roomStat && !roomStat.available ? ` [CONFLICT: ${roomStat.conflictReason}]` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="def-link" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Online Meeting URL
              </label>
              <input
                id="def-link"
                type="url"
                required
                value={onlineMeetingLink}
                onChange={(e) => setOnlineMeetingLink(e.target.value)}
                placeholder="https://meet.dbu.edu.et/defense-session"
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          )}

          <div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Assign Examination Panel (Confidential per BR-06)
            </div>
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 space-y-1.5 max-h-36 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/40">
              {examiners.map((ex) => {
                const stat = availability?.examiners.find((ae) => ae.examinerId === ex.id);
                const checked = selectedExaminerIds.includes(ex.id);
                return (
                  <label
                    key={ex.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800/80 cursor-pointer text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExaminer(ex.id)}
                        className="rounded border-slate-300"
                      />
                      <span className="font-semibold text-[#0a2540] dark:text-white truncate">
                        {ex.fullName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        ({ex.affiliation})
                      </span>
                    </span>
                    {stat && !stat.available && (
                      <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                        {stat.conflictReason}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="def-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Schedule Notes (Optional)
            </label>
            <input
              id="def-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Bring live prototype demo hardware 15 min prior"
              className="input-field mt-1"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving
                ? 'Saving...'
                : editingDefense
                ? 'Update Defense Schedule'
                : 'Confirm Defense Slot'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ======================== DEFENSE ROOMS PAGE ========================
export function AdminRoomsPage() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [building, setBuilding] = useState('');
  const [capacity, setCapacity] = useState('24');
  const [equipment, setEquipment] = useState('4K Projector, Audio System, Whiteboard');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/rooms');
      setRooms(res.data.rooms);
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
    try {
      await apiClient.post('/rooms', {
        roomCode: roomCode.trim(),
        building: building.trim(),
        capacity: Number(capacity),
        equipment: equipment.trim(),
      });
      setOpen(false);
      setRoomCode('');
      setBuilding('');
      setBanner({ kind: 'success', text: 'Defense room added.' });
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
        eyebrow="Campus Facilities"
        title="Defense Rooms"
        subtitle="Campus seminar rooms and auditoriums available for in-person final-year project defenses (BR-10)."
        action={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Room</span>
          </button>
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingRows rows={3} />
      ) : rooms.length === 0 ? (
        <EmptyState
          title="No defense rooms registered"
          description="Add campus rooms so department coordinators can allocate in-person defense slots."
          icon={Building2}
        />
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
                <th className="py-3 px-5">Room Code</th>
                <th className="py-3 px-4">Building</th>
                <th className="py-3 px-4 text-right">Capacity</th>
                <th className="py-3 px-5">Equipment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {rooms.map((r) => (
                <tr
                  key={r.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                    {r.roomCode}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#0a2540] dark:text-white">
                    {r.building}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-tabular text-slate-800 dark:text-slate-200">
                    {r.capacity} seats
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-600 dark:text-slate-400">
                    {r.equipment}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title="Add Defense Room" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="rm-code"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Room Code
              </label>
              <input
                id="rm-code"
                type="text"
                required
                placeholder="ENG-405"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="rm-cap"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Seating Capacity
              </label>
              <input
                id="rm-cap"
                type="number"
                min={4}
                max={300}
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="rm-bldg"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Building Name
            </label>
            <input
              id="rm-bldg"
              type="text"
              required
              placeholder="Engineering Hall"
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="rm-eq"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              AV Equipment
            </label>
            <input
              id="rm-eq"
              type="text"
              required
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Adding...' : 'Add Room'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
