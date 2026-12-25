import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, FileText, FolderKanban } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { EmptyState, Modal } from '../../components/ui';
import {
  DeadlineStatusBadge,
  ProjectHealthCard,
} from '../../components/shared/ProjectHealthWidgets';
import {
  DashboardControlBar,
  DashboardInsightPanel,
  DashboardSectionHeader,
  DashboardTicketCard,
} from '../../components/shared/UnifiedDashboardShell';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import { Reveal } from '../../components/motion/Primitives';

export function AdvisorDashboard() {
  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [healthCards, setHealthCards] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [selectedHealth, setSelectedHealth] = useState(null);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get('/projects'),
      apiClient.get('/proposals'),
      apiClient.get('/meetings'),
      apiClient.get('/projects/health'),
      apiClient.get('/deadlines/upcoming?includeOverdue=true'),
    ])
      .then(([pRes, prRes, mRes, hRes, dRes]) => {
        if (!active) return;
        setProjects(pRes.data.projects);
        setProposals(prRes.data.proposals);
        setMeetings(mRes.data.meetings);
        setHealthCards(hRes.data.assessments);
        setDeadlines(dRes.data.deadlines);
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
    return <BrandedLoader label="Loading your supervision workspace..." />;
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  const qualifiedCount = projects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED').length;
  const readinessPct = projects.length > 0 ? Math.round((qualifiedCount / projects.length) * 100) : 0;
  const healthMap = new Map(healthCards.map((h) => [h.projectId, h]));

  const q = search.trim().toLowerCase();
  const visibleProjects = projects.filter((p) => {
    const filterMatch =
      activeFilter === 'ALL'
        ? true
        : activeFilter === 'QUALIFIED'
        ? p.defenseQualificationStatus === 'QUALIFIED'
        : p.defenseQualificationStatus !== 'QUALIFIED';
    const textMatch =
      !q ||
      `${p.title} ${p.projectCode} ${p.teamName} ${p.departmentName}`.toLowerCase().includes(q);
    return filterMatch && textMatch;
  });

  return (
    <div className="space-y-5">
      {/* Unified 2-Row Top White Control Bar */}
      <DashboardControlBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search assigned teams, codes, or titles..."
        onSwapOrReset={() => {
          setSearch('');
          setActiveFilter('ALL');
        }}
        contextLabel="Advisor Portal"
        dateLabel={`${meetings.length} MEETING LOGS`}
        countLabel={`${projects.length} ASSIGNED TEAMS`}
        modeTabs={[
          { id: 'ALL', label: `All (${projects.length})` },
          { id: 'QUALIFIED', label: `Qualified (${qualifiedCount})` },
          { id: 'PENDING', label: `Pending (${projects.length - qualifiedCount})` },
        ]}
        activeMode={activeFilter}
        onModeChange={setActiveFilter}
        secondaryPillLabel="Proposals"
        secondaryPillTo="/advisor/proposals"
        ctaLabel="Record Meeting"
        ctaTo="/advisor/meetings"
      />

      {/* Section Header */}
      <DashboardSectionHeader
        title="Supervised Teams"
        count={visibleProjects.length}
        rightActions={
          <>
            <Link
              to="/advisor/qualification"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              Qualification
            </Link>
            <Link
              to="/advisor/teams"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              All Teams
            </Link>
          </>
        }
      />

      {/* Signature 68% / 32% Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 space-y-3.5">
          {visibleProjects.length === 0 ? (
            <EmptyState
              title="No teams match this view"
              description="Teams assigned to you by the department head will appear here for supervision and defense qualification."
              icon={FolderKanban}
            />
          ) : (
            visibleProjects.map((p) => {
              const hc = healthMap.get(p.id);
              const riskLevel = hc?.riskLevel ?? 'LOW';
              const riskTone =
                riskLevel === 'CRITICAL' || riskLevel === 'HIGH'
                  ? 'danger'
                  : riskLevel === 'MEDIUM'
                  ? 'warning'
                  : 'positive';

              return (
                <DashboardTicketCard
                  key={p.id}
                  avatarName={p.teamName}
                  badgeText={p.departmentCode || 'FYP'}
                  leftCode={p.projectCode}
                  leftSub={p.teamName}
                  middleTop={`${p.progressPercentage}% COMPLETE`}
                  middleMain={riskLevel === 'LOW' ? 'ON TRACK' : `${riskLevel} RISK`}
                  middleSub={p.status.replace(/_/g, ' ')}
                  rightCode={p.defenseQualificationStatus === 'QUALIFIED' ? 'QUALIFIED' : 'PENDING'}
                  rightSub={p.departmentName}
                  highlightValue={`${p.progressPercentage}%`}
                  highlightTone={riskTone}
                  actionLabel="VIEW DETAILS"
                  onAction={() => {
                    if (hc) setSelectedHealth(hc);
                  }}
                  members={p.members.map((m) => m.fullName)}
                  footerRight={p.title}
                />
              );
            })
          )}
        </div>

        <div className="lg:col-span-4">
          <DashboardInsightPanel
            fromTopLabel="FROM"
            fromCode="TEAMS"
            middleStatus={`${qualifiedCount} QUALIFIED`}
            toTopLabel="TO"
            toCode="DEFENSE"
            filterPills={[
              { id: 'ALL', label: 'All' },
              { id: 'QUALIFIED', label: 'Qualified' },
              { id: 'PENDING', label: 'Pending' },
            ]}
            activePill={activeFilter}
            onPillChange={setActiveFilter}
            gaugeLabel="DEFENSE READINESS"
            gaugeValue={readinessPct}
            gaugeMinLabel={`${qualifiedCount} READY`}
            gaugeMaxLabel={`${projects.length} TOTAL`}
            footerNote={`${proposals.length} proposal(s) tracked across your assigned undergraduate student teams.`}
          />
        </div>
      </div>

      {/* Bottom Split Cards */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#ea5853]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Upcoming &amp; Overdue Team Deadlines
                </h3>
              </div>
              <Link
                to="/advisor/milestones"
                className="text-[11px] font-bold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                Manage All →
              </Link>
            </div>
            {deadlines.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                All assigned team milestones are completed.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {deadlines.slice(0, 5).map((d) => (
                  <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-ink)] truncate">
                        {d.projectCode} · {d.title}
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

          <div className="lg:col-span-4 bg-[var(--surface-elevated)] rounded-[20px] p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#ea5853]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-ink)]">
                  Proposal Queue
                </h3>
              </div>
              <div className="font-display text-3xl font-bold font-mono-tabular text-[var(--text-ink)]">
                {proposals.length}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Review submitted problem statements, methodologies, and revision histories across your assigned student teams.
              </p>
            </div>
            <Link to="/advisor/proposals" className="btn-gold-pill w-full py-2.5 text-[11px]">
              Review Proposals →
            </Link>
          </div>
        </div>
      </Reveal>

      {/* Team Health Drilldown Modal */}
      <Modal
        open={Boolean(selectedHealth)}
        title={selectedHealth ? `${selectedHealth.projectCode} — Health & Action Plan` : ''}
        onClose={() => setSelectedHealth(null)}
      >
        {selectedHealth && (
          <div className="space-y-4">
            <ProjectHealthCard assessment={selectedHealth} />
            <div className="flex justify-end gap-2.5 pt-2">
              <Link to="/advisor/milestones" className="btn-secondary text-xs">
                Manage Milestones
              </Link>
              <Link to="/advisor/teams" className="btn-primary text-xs">
                Open Team Dossier
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
