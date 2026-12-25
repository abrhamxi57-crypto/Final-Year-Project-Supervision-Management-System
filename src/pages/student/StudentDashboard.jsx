import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  FileText,
  FolderKanban,
  Lock,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import {
  EmptyState,
  formatDate,
  StatusLabel,
  UserAvatar,
} from '../../components/ui';
import { DeadlineStatusBadge } from '../../components/shared/ProjectHealthWidgets';
import {
  DashboardControlBar,
  DashboardInsightPanel,
  DashboardSectionHeader,
  DashboardTicketCard,
} from '../../components/shared/UnifiedDashboardShell';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import { Reveal } from '../../components/motion/Primitives';

function formatQualificationLabel(status) {
  if (status === 'QUALIFIED') return 'QUALIFIED';
  if (status === 'NOT_QUALIFIED') return 'NOT READY';
  return 'PENDING';
}

export function StudentDashboard() {
  const [project, setProject] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [health, setHealth] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [search, setSearch] = useState('');
  const [activeMode, setActiveMode] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get('/projects'),
      apiClient.get('/proposals'),
      apiClient.get('/meetings'),
      apiClient.get('/feedback'),
      apiClient.get('/defenses'),
      apiClient.get('/projects/health'),
      apiClient.get('/deadlines/upcoming?includeOverdue=true'),
    ])
      .then(([pRes, prRes, mRes, fRes, dRes, hRes, dlRes]) => {
        if (!active) return;
        setProject(pRes.data.projects[0] ?? null);
        setProposals(prRes.data.proposals);
        setMeetings(mRes.data.meetings);
        setFeedback(fRes.data.feedback);
        setDefenses(dRes.data.defenses);
        setHealth(hRes.data.assessments[0] ?? null);
        setDeadlines(dlRes.data.deadlines);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <BrandedLoader label="Loading your project workspace..." />;
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  if (!project) {
    return (
      <div className="space-y-5">
        <DashboardControlBar
          searchValue={search}
          onSearchChange={setSearch}
          onSwapOrReset={() => setSearch('')}
          contextLabel="Student Portal"
          countLabel="0 TEAMS"
          modeTabs={[{ id: 'ALL', label: 'Overview' }]}
          activeMode="ALL"
          ctaLabel="Form or Join Team"
          ctaTo="/student/team"
        />
        <EmptyState
          title="No project team assigned yet"
          description="Form a new 3–4 student project group or join an open team in your department to submit proposals and begin supervision (BR-01)."
          action={
            <Link to="/student/team" className="btn-gold-pill px-6 py-2.5 text-xs">
              Form or Join a Team
            </Link>
          }
        />
      </div>
    );
  }

  const latestProposal = proposals[0] ?? null;
  const upcomingDefense = defenses[0] ?? null;
  const riskLevel = health?.riskLevel ?? 'LOW';
  const riskTone =
    riskLevel === 'CRITICAL' || riskLevel === 'HIGH'
      ? 'danger'
      : riskLevel === 'MEDIUM'
      ? 'warning'
      : 'positive';

  const ticketItems = [
    {
      id: 'project',
      category: 'PROJECT',
      icon: FolderKanban,
      badgeText: project.departmentCode || 'FYP',
      leftCode: project.projectCode,
      leftSub: project.teamName,
      middleTop: `${project.progressPercentage}% COMPLETE`,
      middleMain: project.status.replace(/_/g, ' '),
      middleSub: `${meetings.length} MEETING${meetings.length === 1 ? '' : 'S'}`,
      rightCode: formatQualificationLabel(project.defenseQualificationStatus),
      rightSub: project.advisor ? project.advisor.fullName : 'Advisor Pending',
      highlightValue: `${project.progressPercentage}%`,
      highlightTone: 'warning',
      actionLabel: 'VIEW DETAILS',
      actionTo: '/student/project',
      members: project.members.map((m) => m.fullName),
      footerRight: project.title,
      searchText: `${project.title} ${project.projectCode} ${project.teamName} ${project.domain}`,
    },
    {
      id: 'health',
      category: 'MILESTONES',
      icon: ShieldAlert,
      badgeText: 'HEALTH',
      leftCode: `RISK ${health?.riskScore ?? 0}`,
      leftSub: `${health?.reasons?.length ?? 0} Factor(s)`,
      middleTop: 'STATUS CHECK',
      middleMain: riskLevel,
      middleSub: `${deadlines.length} DEADLINE${deadlines.length === 1 ? '' : 'S'}`,
      rightCode: 'TRACK',
      rightSub: 'Milestones',
      highlightValue: riskLevel,
      highlightTone: riskTone,
      actionLabel: 'VIEW HEALTH',
      actionTo: '/student/milestones',
      footerRight: health?.summary ?? 'Monitoring active project milestones and meeting cadence.',
      searchText: `health risk milestones deadlines ${health?.summary ?? ''}`,
    },
    {
      id: 'proposal',
      category: 'PROJECT',
      icon: FileText,
      badgeText: 'PROPOSAL',
      leftCode: latestProposal ? `V${latestProposal.versionNumber}` : 'NONE',
      leftSub: `${proposals.length} Version(s)`,
      middleTop: 'REVIEW FLOW',
      middleMain: latestProposal ? latestProposal.status.replace(/_/g, ' ') : 'NOT SUBMITTED',
      middleSub: 'TITLE CHECK',
      rightCode: 'ADVISOR',
      rightSub: latestProposal ? formatDate(latestProposal.updatedAt || latestProposal.createdAt) : 'Pending',
      highlightValue: latestProposal ? latestProposal.status.split('_')[0] : 'DRAFT',
      highlightTone: latestProposal?.status === 'APPROVED' ? 'positive' : 'warning',
      actionLabel: 'OPEN PROPOSAL',
      actionTo: '/student/proposal',
      footerRight: latestProposal?.title ?? 'No proposal submitted yet.',
      searchText: `proposal ${latestProposal?.title ?? ''} ${latestProposal?.status ?? ''}`,
    },
    {
      id: 'defense',
      category: 'DEFENSE',
      icon: Calendar,
      badgeText: 'DEFENSE',
      leftCode: upcomingDefense ? upcomingDefense.defenseDate : 'PENDING',
      leftSub: upcomingDefense ? `${upcomingDefense.startTime}–${upcomingDefense.endTime}` : 'Awaiting Slot',
      middleTop: upcomingDefense ? upcomingDefense.mode.replace(/_/g, ' ') : 'BR-06 POLICY',
      middleMain: upcomingDefense ? (upcomingDefense.roomCode ?? 'ONLINE') : 'QUALIFICATION',
      middleSub: 'EXAMINER CONFIDENTIAL',
      rightCode: 'PANEL',
      rightSub: upcomingDefense ? (upcomingDefense.building ?? 'Video Call') : 'Anonymous',
      highlightValue: upcomingDefense ? 'BOOKED' : 'TBA',
      highlightTone: upcomingDefense ? 'positive' : 'default',
      actionLabel: 'VIEW DEFENSE',
      actionTo: '/student/defense',
      footerRight: 'Examiner identity protected prior to defense (BR-06).',
      searchText: `defense schedule room online anonymous ${upcomingDefense?.defenseDate ?? ''}`,
    },
  ];

  const q = search.trim().toLowerCase();
  const visibleTickets = ticketItems.filter((item) => {
    const modeMatch = activeMode === 'ALL' || item.category === activeMode;
    const textMatch = !q || item.searchText.toLowerCase().includes(q);
    return modeMatch && textMatch;
  });

  return (
    <div className="space-y-5">
      {/* Unified 2-Row Top White Control Bar */}
      <DashboardControlBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search project, proposal, deadlines, or defense..."
        onSwapOrReset={() => {
          setSearch('');
          setActiveMode('ALL');
        }}
        contextLabel={project.departmentCode || 'DBU'}
        dateLabel={`AY ${project.academicYear}`}
        countLabel={`${project.members.length} TEAM MEMBER${project.members.length === 1 ? '' : 'S'}`}
        modeTabs={[
          { id: 'ALL', label: 'All Items' },
          { id: 'PROJECT', label: 'Project' },
          { id: 'MILESTONES', label: 'Health' },
          { id: 'DEFENSE', label: 'Defense' },
        ]}
        activeMode={activeMode}
        onModeChange={setActiveMode}
        secondaryPillLabel="My Project"
        secondaryPillTo="/student/project"
        ctaLabel="Submit Document"
        ctaTo="/student/documents"
      />

      {/* Section Title Row */}
      <DashboardSectionHeader
        title="Workspace Items"
        count={visibleTickets.length}
        rightActions={
          <>
            <Link
              to="/student/meetings"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              Meetings ({meetings.length})
            </Link>
            <Link
              to="/student/feedback"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              Feedback ({feedback.length})
            </Link>
          </>
        }
      />

      {/* Signature 68% / 32% Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 space-y-3.5">
          {visibleTickets.length === 0 ? (
            <EmptyState
              title="No matching workspace items"
              description="Clear your search filter or switch tabs to inspect your project milestones and defense status."
            />
          ) : (
            visibleTickets.map((item) => <DashboardTicketCard key={item.id} {...item} />)
          )}
        </div>

        <div className="lg:col-span-4">
          <DashboardInsightPanel
            fromTopLabel="FROM"
            fromCode="PROP"
            middleStatus={project.status.replace(/_/g, ' ')}
            toTopLabel="TO"
            toCode="DEFENSE"
            filterPills={[
              { id: 'ALL', label: 'All' },
              { id: 'MILESTONES', label: 'Health' },
              { id: 'DEFENSE', label: 'Defense' },
            ]}
            activePill={activeMode === 'PROJECT' ? 'ALL' : activeMode}
            onPillChange={(id) => setActiveMode(id)}
            gaugeLabel="PROJECT COMPLETION"
            gaugeValue={project.progressPercentage}
            gaugeMinLabel={`${meetings.length} LOGS`}
            gaugeMaxLabel={`${project.progressPercentage}%`}
            footerNote={
              project.advisor
                ? `Supervised by ${project.advisor.fullName}. Qualification: ${formatQualificationLabel(project.defenseQualificationStatus)}.`
                : 'Advisor assignment pending by Department Coordinator.'
            }
          />
        </div>
      </div>

      {/* Supporting Bottom Cards: Deadlines + Proposal + Feedback */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#ea5853]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Upcoming Deadlines
                </h3>
              </div>
              <Link
                to="/student/milestones"
                className="text-[11px] font-bold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                All Milestones →
              </Link>
            </div>
            {deadlines.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                All scheduled milestone deadlines are complete.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {deadlines.slice(0, 4).map((d) => (
                  <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-ink)] truncate">
                        {d.title}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                        Due {d.dueDate}
                      </div>
                    </div>
                    <DeadlineStatusBadge status={d.deadlineStatus} daysRemaining={d.daysRemaining} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#ea5853]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Latest Proposal
                </h3>
              </div>
              <Link
                to="/student/proposal"
                className="text-[11px] font-bold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                ({proposals.length}) →
              </Link>
            </div>
            {latestProposal ? (
              <div className="rounded-2xl bg-[var(--surface-muted)] p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-tabular font-bold text-[var(--text-ink)]">
                    v{latestProposal.versionNumber}
                  </span>
                  <StatusLabel status={latestProposal.status} />
                </div>
                <div className="text-xs font-semibold text-[var(--text-ink)]">
                  {latestProposal.title}
                </div>
                {latestProposal.reviewComments && (
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                    {latestProposal.reviewComments}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">No proposal submitted yet.</p>
            )}
          </div>

          <div className="lg:col-span-4 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#ea5853]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Recent Feedback
                </h3>
              </div>
              <Link
                to="/student/feedback"
                className="text-[11px] font-bold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                View all →
              </Link>
            </div>
            {feedback.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No advisor feedback recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {feedback.slice(0, 2).map((f) => (
                  <div key={f.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                    <UserAvatar name={f.authorName} src={f.authorAvatarUrl} size="sm" tone="emerald" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[var(--text-ink)] truncate">
                          {f.authorName}
                        </span>
                        <span className="font-mono-tabular text-[var(--text-secondary)] shrink-0">
                          {formatDate(f.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                        {f.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Examiner identities hidden prior to defense (BR-06).</span>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
