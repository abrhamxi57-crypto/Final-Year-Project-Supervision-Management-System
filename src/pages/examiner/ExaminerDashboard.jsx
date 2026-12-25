import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { EmptyState } from '../../components/ui';
import {
  DashboardControlBar,
  DashboardInsightPanel,
  DashboardSectionHeader,
  DashboardTicketCard,
} from '../../components/shared/UnifiedDashboardShell';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';

export function ExaminerDashboard() {
  const [projects, setProjects] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get('/projects'),
      apiClient.get('/defenses'),
      apiClient.get('/evaluations'),
    ])
      .then(([pRes, dRes, eRes]) => {
        if (!active) return;
        setProjects(pRes.data.projects);
        setDefenses(dRes.data.defenses);
        setEvaluations(eRes.data.evaluations);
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
    return <BrandedLoader label="Loading assigned examination dossiers..." />;
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  const defenseByProject = new Map(defenses.map((d) => [d.projectId, d]));
  const evalByProject = new Map(evaluations.map((e) => [e.projectId, e]));
  const evalCompletionPct = projects.length > 0 ? Math.round((evaluations.length / projects.length) * 100) : 0;

  const q = search.trim().toLowerCase();
  const visibleProjects = projects.filter((p) => {
    const scored = evalByProject.has(p.id);
    const filterMatch =
      activeFilter === 'ALL' ? true : activeFilter === 'SCORED' ? scored : !scored;
    const textMatch =
      !q || `${p.title} ${p.projectCode} ${p.teamName} ${p.departmentCode}`.toLowerCase().includes(q);
    return filterMatch && textMatch;
  });

  return (
    <div className="space-y-5">
      {/* Unified 2-Row Top White Control Bar */}
      <DashboardControlBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search assigned dossiers, codes, or teams..."
        onSwapOrReset={() => {
          setSearch('');
          setActiveFilter('ALL');
        }}
        contextLabel="Examiner Panel"
        dateLabel={`${defenses.length} SCHEDULED DEFENSES`}
        countLabel={`${projects.length} ASSIGNED DOSSIERS`}
        modeTabs={[
          { id: 'ALL', label: `All (${projects.length})` },
          { id: 'SCORED', label: `Evaluated (${evaluations.length})` },
          { id: 'PENDING', label: `Pending (${Math.max(0, projects.length - evaluations.length)})` },
        ]}
        activeMode={activeFilter}
        onModeChange={setActiveFilter}
        secondaryPillLabel="Defenses"
        secondaryPillTo="/examiner/defenses"
        ctaLabel="Submit Evaluation"
        ctaTo="/examiner/evaluate"
      />

      {/* Section Header */}
      <DashboardSectionHeader
        title="Examination Dossiers"
        count={visibleProjects.length}
        rightActions={
          <>
            <Link
              to="/examiner/documents"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              Documents
            </Link>
            <Link
              to="/examiner/history"
              className="rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] hover:border-[#38bdf8] transition-colors shadow-xs"
            >
              History ({evaluations.length})
            </Link>
          </>
        }
      />

      {/* Signature 68% / 32% Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 space-y-3.5">
          {visibleProjects.length === 0 ? (
            <EmptyState
              title="No projects match this filter"
              description="Projects assigned to you for defense examination will appear here."
            />
          ) : (
            visibleProjects.map((p) => {
              const df = defenseByProject.get(p.id);
              const ev = evalByProject.get(p.id);
              return (
                <DashboardTicketCard
                  key={p.id}
                  avatarName={p.teamName}
                  badgeText={p.departmentCode || 'FYP'}
                  leftCode={p.projectCode}
                  leftSub={p.teamName}
                  middleTop={df ? df.mode.replace(/_/g, ' ') : 'DOSSIER READY'}
                  middleMain={df ? `${df.startTime}–${df.endTime}` : 'SLOT PENDING'}
                  middleSub={df ? df.defenseDate : 'UNSCHEDULED'}
                  rightCode={df ? (df.roomCode ?? 'ONLINE') : 'TBA'}
                  rightSub={ev ? 'Evaluated' : 'Awaiting Score'}
                  highlightValue={ev ? `${ev.totalScore}/100` : 'PENDING'}
                  highlightTone={ev ? 'positive' : 'warning'}
                  actionLabel={ev ? 'VIEW DOSSIER' : 'EVALUATE'}
                  actionTo={ev ? '/examiner/projects' : '/examiner/evaluate'}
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
            fromCode="PANEL"
            middleStatus={`${evaluations.length} SCORED`}
            toTopLabel="TO"
            toCode="GRADED"
            filterPills={[
              { id: 'ALL', label: 'All' },
              { id: 'SCORED', label: 'Evaluated' },
              { id: 'PENDING', label: 'Pending' },
            ]}
            activePill={activeFilter}
            onPillChange={setActiveFilter}
            gaugeLabel="RUBRIC PROGRESS"
            gaugeValue={evalCompletionPct}
            gaugeMinLabel={`${evaluations.length} DONE`}
            gaugeMaxLabel={`${projects.length} TOTAL`}
            footerNote="Confidentiality Policy (BR-06): Examiner identity and notes remain protected from students prior to defense."
          />
        </div>
      </div>

      {/* BR-06 Confidentiality Bar */}
      <div className="bg-[var(--surface-elevated)] rounded-[20px] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] px-5 py-4 flex items-center gap-3.5 text-xs text-[var(--text-secondary)]">
        <span className="w-9 h-9 rounded-full bg-[var(--surface-muted)] text-[#ea5853] flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4" aria-hidden="true" />
        </span>
        <div>
          <span className="font-bold uppercase tracking-wider text-[var(--text-ink)]">
            Confidentiality Policy (BR-06):{' '}
          </span>
          <span>
            Your examiner identity and rubric notes remain protected from students prior to defense across all API responses and downloads.
          </span>
        </div>
      </div>
    </div>
  );
}
