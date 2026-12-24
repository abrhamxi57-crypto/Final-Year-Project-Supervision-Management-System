import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  FileText,
  FolderKanban,
  Plus,
  Users,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  AlertBanner,
  DashboardEntityCard,
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  SummaryMetricStrip,
} from '../../components/ui';
import {
  DeadlineStatusBadge,
  ProjectHealthCard,
} from '../../components/shared/ProjectHealthWidgets';
import { RoleHeroBanner } from '../../components/motion/Scene3D';
import { ProgressRing3D } from '../../components/3d/DataVisual3D';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import {
  MagneticButton,
  Reveal,
  ScrollStagger,
  ScrollStaggerItem,
} from '../../components/motion/Primitives';
import { DBU_MEDIA } from '../../constants/media';

export function AdvisorDashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [healthCards, setHealthCards] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [selectedHealth, setSelectedHealth] = useState(null);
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
    return (
      <div className="space-y-6">
        <PageHeader title="Supervision Overview" />
        <BrandedLoader label="Loading your supervision workspace..." />
      </div>
    );
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  const qualifiedCount = projects.filter((p) => p.defenseQualificationStatus === 'QUALIFIED').length;
  const readinessPct = projects.length > 0 ? Math.round((qualifiedCount / projects.length) * 100) : 0;
  const healthMap = new Map(healthCards.map((h) => [h.projectId, h]));

  return (
    <div className="space-y-7">
      <PageHeader
        title="Supervision Overview"
        action={
          <MagneticButton>
            <Link to="/advisor/meetings" className="btn-primary text-xs sm:text-sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Record Meeting</span>
            </Link>
          </MagneticButton>
        }
      />

      <RoleHeroBanner
        eyebrow="Faculty Supervision · Weekly Mentorship"
        userName={user?.fullName}
        title="Supervise Teams & Review Progress"
        subtitle="Log Monday–Friday supervision sessions, evaluate versioned chapter deliverables, check originality reports, and qualify ready teams for final defense."
        imageSrc={DBU_MEDIA.advisorSession.src}
        imageAlt={DBU_MEDIA.advisorSession.alt}
        imageBadge={`${projects.length} Assigned Teams · ${qualifiedCount} Qualified`}
      />

      {/* Wide Unified 3-Column Strip matching Boardash */}
      <Reveal delay={0.05}>
        <SummaryMetricStrip
          items={[
            {
              label: 'Assigned Teams',
              value: projects.length,
              suffix: 'Active Roster',
              icon: Users,
            },
            {
              label: 'Qualified for Defense',
              value: qualifiedCount,
              suffix: `${projects.length - qualifiedCount} Pending`,
              icon: CheckCircle2,
              tone: 'positive',
            },
            {
              label: 'Supervision Meetings',
              value: meetings.length,
              suffix: 'Weekly Logs',
              icon: Calendar,
            },
          ]}
        />
      </Reveal>

      {/* 3-Column Supervised Teams & Early Warning Cards Grid */}
      <div className="space-y-4">
        <Reveal>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Supervised Project Teams — {projects.length} Active
            </h2>
            <Link
              to="/advisor/qualification"
              className="text-xs font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline whitespace-nowrap"
            >
              Manage Qualification →
            </Link>
          </div>
        </Reveal>

        {projects.length === 0 ? (
          <EmptyState
            title="No teams currently assigned"
            description="The department head will assign final-year project teams to you after proposal approval."
            icon={FolderKanban}
          />
        ) : (
          <ScrollStagger className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {projects.map((p) => {
              const hc = healthMap.get(p.id);
              const riskLevel = hc?.riskLevel ?? 'LOW';
              const riskStat =
                riskLevel === 'CRITICAL' || riskLevel === 'HIGH'
                  ? { label: `${riskLevel} RISK`, tone: 'rose' }
                  : riskLevel === 'MEDIUM'
                  ? { label: 'Needs Attention', tone: 'amber' }
                  : { label: 'On Track', tone: 'emerald' };

              return (
                <ScrollStaggerItem key={p.id} className="h-full">
                  <DashboardEntityCard
                    title={p.title}
                    subtitle={`${p.projectCode} · ${p.teamName}`}
                    meta={`${p.departmentName} · ${p.status.replace(/_/g, ' ')}`}
                    avatarName={p.teamName}
                    avatarTone="emerald"
                    leftStat={{
                      label: `${p.progressPercentage}% Complete`,
                      tone: 'blue',
                    }}
                    rightStat={riskStat}
                    members={p.members.map((m) => m.fullName)}
                    actionLabel="View Details"
                    onAction={() => {
                      if (hc) setSelectedHealth(hc);
                    }}
                  />
                </ScrollStaggerItem>
              );
            })}
          </ScrollStagger>
        )}
      </div>

      {/* Bottom Split: Upcoming Deadlines + Proposals Overview */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 card-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Upcoming &amp; Overdue Team Deadlines
              </h2>
            </div>
            <Link
              to="/advisor/milestones"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              Manage All →
            </Link>
          </div>
          {deadlines.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All assigned team milestones are completed.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deadlines.slice(0, 5).map((d) => (
                <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                      {d.projectCode} · {d.title}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">
                      Due {d.dueDate}
                    </div>
                  </div>
                  <DeadlineStatusBadge status={d.deadlineStatus} daysRemaining={d.daysRemaining} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 card-surface p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <ProgressRing3D
              value={readinessPct}
              label="Defense Readiness"
              sublabel={`${qualifiedCount} of ${projects.length} supervised team(s) qualified · ${proposals.length} proposal(s) tracked`}
            />
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Review submitted problem statements, methodologies, and revision histories across your assigned student teams.
              </p>
            </div>
          </div>
          <Link to="/advisor/proposals" className="btn-secondary w-full justify-center text-xs">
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
