import React, { useEffect, useState } from 'react';
import { Calendar, CalendarClock, CheckCircle2, Clock, MapPin, Plus, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  AlertBanner,
  DashboardEntityCard,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusLabel,
  SummaryMetricStrip,
} from '../../components/ui';
import {
  MagneticButton,
  Reveal,
  ScrollStagger,
  ScrollStaggerItem,
} from '../../components/motion/Primitives';

export function MeetingsWorkspace() {
  const { user } = useAuth();
  const [meetings, setMeetings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [meetingDate, setMeetingDate] = useState('2026-11-25');
  const [startTime, setStartTime] = useState('14:00');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [locationOrLink, setLocationOrLink] = useState('Turing Commons, Room 312');
  const [attendees, setAttendees] = useState('');
  const [notes, setNotes] = useState('');
  const [followUpActions, setFollowUpActions] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedMeeting, setSelectedMeeting] = useState(null);

  const canRecord = user?.role === 'ADVISOR' || user?.role === 'DEPARTMENT_HEAD';
  const isStudent = user?.role === 'STUDENT';
  const studentProjectsWithAdvisor = projects.filter((p) => Boolean(p.advisor));

  const load = async () => {
    try {
      setLoading(true);
      const [mRes, pRes] = await Promise.all([
        apiClient.get('/meetings'),
        apiClient.get('/projects'),
      ]);
      setMeetings(mRes.data.meetings);
      setProjects(pRes.data.projects);
      if (pRes.data.projects.length > 0 && !projectId) {
        const first = pRes.data.projects[0];
        setProjectId(String(first.id));
        setAttendees(first.members.map((m) => m.fullName).join(', '));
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

  const handleProjectChange = (idStr) => {
    setProjectId(idStr);
    const proj = projects.find((p) => String(p.id) === idStr);
    if (proj) {
      setAttendees(proj.members.map((m) => m.fullName).join(', '));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiClient.post('/meetings', {
        projectId: Number(projectId),
        meetingDate,
        startTime,
        durationMinutes: Number(durationMinutes),
        locationOrLink: locationOrLink.trim(),
        attendees: attendees.trim(),
        notes: notes.trim(),
        followUpActions: isStudent
          ? followUpActions.trim() || 'Awaiting advisor confirmation.'
          : followUpActions.trim(),
        status: isStudent ? 'REQUESTED' : 'COMPLETED',
      });
      setOpen(false);
      setNotes('');
      setFollowUpActions('');
      setBanner({
        kind: res.data.warning ? 'warning' : 'success',
        text: isStudent
          ? 'Supervision meeting request sent to your assigned faculty advisor.'
          : res.data.warning
          ? `Meeting recorded. Note: ${res.data.warning}`
          : 'Supervision meeting logged and team notified.',
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleMeetingStatusUpdate = async (
    meetingId,
    nextStatus
  ) => {
    setUpdatingStatus(true);
    setBanner(null);
    try {
      await apiClient.patch(`/meetings/${meetingId}/status`, { status: nextStatus });
      setSelectedMeeting(null);
      setBanner({
        kind: 'success',
        text: `Meeting marked as ${nextStatus.toLowerCase()}. Student team notified.`,
      });
      await load();
    } catch (err) {
      setBanner({ kind: 'error', text: extractApiError(err) });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const completedCount = meetings.filter((m) => m.status.toUpperCase() === 'COMPLETED').length;
  const requestedCount = meetings.filter((m) => m.status.toUpperCase() === 'REQUESTED').length;
  const scheduledCount = meetings.filter((m) => m.status.toUpperCase() === 'SCHEDULED').length;
  const visibleMeetings = meetings.filter((m) => {
    if (statusFilter === 'ALL') return true;
    return m.status.toUpperCase() === statusFilter;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Weekly Supervision"
        title="Supervision Meetings"
        subtitle="Weekly Monday–Friday supervision logs (standard 30-minute cadence, configurable per BR-05) with attendees, notes, and follow-up actions."
        action={
          canRecord && projects.length > 0 ? (
            <MagneticButton>
              <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Record Meeting</span>
              </button>
            </MagneticButton>
          ) : isStudent && studentProjectsWithAdvisor.length > 0 ? (
            <MagneticButton>
              <button type="button" onClick={() => setOpen(true)} className="btn-primary text-xs sm:text-sm">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Request Meeting</span>
              </button>
            </MagneticButton>
          ) : null
        }
      />

      {banner && (
        <AlertBanner kind={banner.kind} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {!loading && meetings.length > 0 && (
        <Reveal>
          <SummaryMetricStrip
            items={[
              {
                label: 'Number of Meetings',
                value: meetings.length,
                suffix: 'Logged',
                icon: Users,
                tone: 'default',
                active: statusFilter === 'ALL',
                onClick: () => setStatusFilter('ALL'),
              },
              {
                label: 'Scheduled Sessions',
                value: scheduledCount,
                suffix: 'Confirmed',
                icon: CalendarClock,
                tone: 'accent',
                active: statusFilter === 'SCHEDULED',
                onClick: () => setStatusFilter((prev) => (prev === 'SCHEDULED' ? 'ALL' : 'SCHEDULED')),
              },
              {
                label: 'Meeting Requests',
                value: requestedCount,
                suffix: 'Pending',
                icon: Clock,
                tone: 'warning',
                active: statusFilter === 'REQUESTED',
                onClick: () => setStatusFilter((prev) => (prev === 'REQUESTED' ? 'ALL' : 'REQUESTED')),
              },
              {
                label: 'Completed Meetings',
                value: completedCount,
                suffix: 'Recorded',
                icon: CheckCircle2,
                tone: 'positive',
                active: statusFilter === 'COMPLETED',
                onClick: () => setStatusFilter((prev) => (prev === 'COMPLETED' ? 'ALL' : 'COMPLETED')),
              },
            ]}
          />
        </Reveal>
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : meetings.length === 0 ? (
        <EmptyState
          title="No supervision meetings logged"
          description="Weekly advisor-team supervision sessions will appear here once recorded."
          icon={Calendar}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
              {statusFilter === 'ALL'
                ? `Supervision Log — ${visibleMeetings.length} ${visibleMeetings.length === 1 ? 'Meeting' : 'Meetings'}`
                : `${statusFilter === 'COMPLETED' ? 'Completed' : 'Scheduled'} — ${visibleMeetings.length} ${visibleMeetings.length === 1 ? 'Meeting' : 'Meetings'}`}
            </h2>
            {statusFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className="text-xs font-semibold text-[#1a7cf2] hover:underline"
              >
                Show all meetings
              </button>
            )}
          </div>

          {visibleMeetings.length === 0 ? (
            <EmptyState
              title="No matching meetings"
              description="Adjust the status filter above to view other supervision sessions."
              icon={Calendar}
            />
          ) : (
            <ScrollStagger className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {visibleMeetings.map((m) => {
                const attendeeNames = m.attendees
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const isCompleted = m.status.toUpperCase() === 'COMPLETED';
                return (
                  <ScrollStaggerItem key={m.id} className="h-full">
                    <DashboardEntityCard
                      title={m.projectTitle}
                      subtitle={`${m.projectCode} · ${m.advisorName}`}
                      meta={`${m.meetingDate} · ${m.startTime} (${m.durationMinutes} min)`}
                      avatarName={m.advisorName}
                      leftStat={{
                        label: `${attendeeNames.length || 1} Attendees`,
                        tone: 'blue',
                      }}
                      rightStat={{
                        label: isCompleted ? 'Completed' : m.status,
                        tone: isCompleted ? 'emerald' : 'amber',
                      }}
                      members={attendeeNames.length > 0 ? attendeeNames : [m.advisorName]}
                      actionLabel="View Details"
                      onAction={() => setSelectedMeeting(m)}
                    />
                  </ScrollStaggerItem>
                );
              })}
            </ScrollStagger>
          )}
        </div>
      )}

      <Modal
        open={Boolean(selectedMeeting)}
        title={selectedMeeting?.projectTitle ?? 'Meeting Details'}
        subtitle={
          selectedMeeting
            ? `${selectedMeeting.projectCode} · ${selectedMeeting.meetingDate} at ${selectedMeeting.startTime} (${selectedMeeting.durationMinutes} min)`
            : undefined
        }
        onClose={() => setSelectedMeeting(null)}
      >
        {selectedMeeting && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Advisor: <strong className="text-slate-800 dark:text-slate-200">{selectedMeeting.advisorName}</strong></span>
              <StatusLabel status={selectedMeeting.status} />
            </div>

            <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Meeting Notes
              </div>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedMeeting.notes || 'No meeting notes recorded.'}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/50 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Follow-Up Actions
              </div>
              <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {selectedMeeting.followUpActions || 'No follow-up actions noted.'}
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-start gap-2">
                <Users className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>{selectedMeeting.attendees}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>{selectedMeeting.locationOrLink}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="font-mono-tabular">{selectedMeeting.durationMinutes} minutes</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {canRecord && selectedMeeting.status.toUpperCase() !== 'COMPLETED' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {selectedMeeting.status.toUpperCase() === 'REQUESTED' && (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleMeetingStatusUpdate(selectedMeeting.id, 'SCHEDULED')}
                      className="btn-secondary text-xs"
                    >
                      Confirm Schedule
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleMeetingStatusUpdate(selectedMeeting.id, 'COMPLETED')}
                    className="btn-primary text-xs"
                  >
                    Mark Completed
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleMeetingStatusUpdate(selectedMeeting.id, 'CANCELLED')}
                    className="btn-secondary text-xs text-rose-600 dark:text-rose-400"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <span />
              )}
              <button type="button" onClick={() => setSelectedMeeting(null)} className="btn-secondary text-xs">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={open}
        title={isStudent ? 'Request Supervision Meeting' : 'Record Supervision Meeting'}
        subtitle="BR-05: Monday–Friday scheduling. Standard expected duration is 30 minutes per week."
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="mtg-project"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Project Team
            </label>
            <select
              id="mtg-project"
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="input-field mt-1"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} ({p.teamName}) — {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="mtg-date"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Date (Mon–Fri)
              </label>
              <input
                id="mtg-date"
                type="date"
                required
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="mtg-time"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Start Time
              </label>
              <input
                id="mtg-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="mtg-duration"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Duration (min)
              </label>
              <input
                id="mtg-duration"
                type="number"
                min={5}
                max={180}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="input-field mt-1 font-mono-tabular"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="mtg-location"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Room or Online Meeting Link
            </label>
            <input
              id="mtg-location"
              type="text"
              required
              value={locationOrLink}
              onChange={(e) => setLocationOrLink(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="mtg-attendees"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Participants Present
            </label>
            <input
              id="mtg-attendees"
              type="text"
              required
              value={attendees}
              onChange={(e) => setAttendees(e.target.value)}
              className="input-field mt-1"
            />
          </div>
          <div>
            <label
              htmlFor="mtg-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {isStudent ? 'Meeting Topic & Request Details' : 'Discussion Notes'}
            </label>
            <textarea
              id="mtg-notes"
              rows={3}
              required
              minLength={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isStudent
                  ? 'Describe what you would like to review with your advisor...'
                  : 'Key progress reviewed, technical blockers discussed...'
              }
              className="input-field mt-1"
            />
          </div>
          {!isStudent && (
            <div>
              <label
                htmlFor="mtg-followup"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Follow-Up Actions
              </label>
              <textarea
                id="mtg-followup"
                rows={2}
                required
                minLength={3}
                value={followUpActions}
                onChange={(e) => setFollowUpActions(e.target.value)}
                placeholder="Action items expected before next weekly meeting..."
                className="input-field mt-1"
              />
            </div>
          )}
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Submitting...' : isStudent ? 'Send Meeting Request' : 'Save Meeting Log'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
