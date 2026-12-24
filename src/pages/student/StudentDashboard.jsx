import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  CalendarClock,
  FileText,
  FolderKanban,
  Lock,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  AlertBanner,
  DashboardEntityCard,
  EmptyState,
  formatDate,
  LoadingRows,
  PageHeader,
  StatusLabel,
  SummaryMetricStrip,
  UserAvatar,
} from '../../components/ui';
import { DeadlineStatusBadge } from '../../components/shared/ProjectHealthWidgets';
import { RoleHeroBanner } from '../../components/motion/Scene3D';
import { ProjectLifecycle3D } from '../../components/3d/ProjectLifecycle3D';
import { ProgressRing3D } from '../../components/3d/DataVisual3D';
import { BrandedLoader, ErrorStateCard } from '../../components/3d/StateVisuals';
import {
  MagneticButton,
  Reveal,
  ScrollStagger,
  ScrollStaggerItem,
} from '../../components/motion/Primitives';
import { DBU_MEDIA } from '../../constants/media';

function deriveStudentStageIndex(status, progress) {
  const s = status.toUpperCase();
  if (s.includes('DEFENSE') || s === 'COMPLETED') return 4;
  if (s.includes('QUALIFIED') || progress >= 85) return 3;
  if (progress >= 35 || s === 'IN_PROGRESS') return 2;
  if (s === 'ADVISOR_ASSIGNED' || s === 'PROPOSAL_APPROVED') return 1;
  return 0;
}

function formatQualificationLabel(status) {
  if (status === 'QUALIFIED') return 'Qualified';
  if (status === 'NOT_QUALIFIED') return 'Not Qualified';
  return 'Pending';
}

export function StudentDashboard() {
  const { user } = useAuth();
  const [project, setProject] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [health, setHealth] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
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
    return (
      <div className="space-y-6">
        <PageHeader title="Student Overview" />
        <BrandedLoader label="Loading your project workspace..." />
      </div>
    );
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  if (!project) {
    return (
      <div className="space-y-6">
        <PageHeader title="Student Overview" />
        <EmptyState
          title="No project team assigned yet"
          description="Form a new 3–4 student project group or join an open team in your department to submit proposals and begin supervision (BR-01)."
          action={
            <Link to="/student/team" className="btn-primary text-xs">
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
  const riskStat =
    riskLevel === 'CRITICAL' || riskLevel === 'HIGH'
      ? { label: `${riskLevel} RISK`, tone: 'rose' }
      : riskLevel === 'MEDIUM'
      ? { label: 'Needs Attention', tone: 'amber' }
      : { label: 'On Track', tone: 'emerald' };

  return (
    <div className="space-y-7">
      <PageHeader
        title="Student Overview"
        action={
          <MagneticButton>
            <Link to="/student/documents" className="btn-primary text-xs sm:text-sm">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Submit Document</span>
            </Link>
          </MagneticButton>
        }
      />

      <RoleHeroBanner
        eyebrow={`Project Workspace · ${project.projectCode}`}
        userName={user?.fullName}
        title={project.title}
        subtitle={`Track supervision milestones, respond to advisor feedback, upload versioned deliverables, and prepare for your upcoming defense (${project.teamName}).`}
        imageSrc={DBU_MEDIA.studentTeam.src}
        imageAlt={DBU_MEDIA.studentTeam.alt}
        imageBadge={`${project.progressPercentage}% Progress · ${project.members.length} Members`}
      />

      {/* 3D Project Lifecycle & Progress Ring */}
      <Reveal delay={0.04}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8">
            <ProjectLifecycle3D
              activeIndex={deriveStudentStageIndex(project.status, project.progressPercentage)}
              title="Project Supervision Stages"
            />
          </div>
          <div className="xl:col-span-4 card-surface surface-3d p-5 sm:p-6 flex flex-col justify-center">
            <ProgressRing3D
              value={project.progressPercentage}
              label="Overall Completion"
              sublabel={`Status: ${project.status.replace(/_/g, ' ')} · Advisor Qualification: ${formatQualificationLabel(project.defenseQualificationStatus)}`}
            />
          </div>
        </div>
      </Reveal>

      {/* Wide Unified 3-Column Strip matching Boardash */}
      <Reveal delay={0.08}>
        <SummaryMetricStrip
          items={[
            {
              label: 'Project Completion',
              value: `${project.progressPercentage}%`,
              suffix: project.status.replace(/_/g, ' '),
              icon: Activity,
              tone: 'accent',
            },
            {
              label: 'Defense Qualification',
              value: formatQualificationLabel(project.defenseQualificationStatus),
              suffix: project.advisor ? project.advisor.fullName : 'Advisor Pending',
              icon: ShieldCheck,
              tone:
                project.defenseQualificationStatus === 'QUALIFIED'
                  ? 'positive'
                  : project.defenseQualificationStatus === 'NOT_QUALIFIED'
                  ? 'danger'
                  : 'warning',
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

      {/* Section Subheader + 3-Column Core Project Cards */}
      <div className="space-y-4">
        <Reveal>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              {project.projectCode} · {project.teamName} ({project.departmentName})
            </h2>
            <span className="text-xs font-mono-tabular text-slate-400">
              Academic Year {project.academicYear}
            </span>
          </div>
        </Reveal>

        <ScrollStagger className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* Card 1: Active Project & Team Roster */}
          <ScrollStaggerItem className="h-full">
            <DashboardEntityCard
              title={project.title}
              subtitle={project.domain}
              meta={project.advisor ? `Advisor: ${project.advisor.fullName}` : 'Advisor assignment pending'}
              icon={FolderKanban}
              leftStat={{
                label: `${project.progressPercentage}% Progress`,
                tone: 'blue',
              }}
              rightStat={{
                label: project.finalGrade ? `Final: ${project.finalScore} (${project.finalGrade})` : 'Active Project',
                tone: project.finalGrade ? 'emerald' : 'slate',
              }}
              members={project.members.map((m) => m.fullName)}
              actionLabel="View Project Dossier"
              actionTo="/student/project"
            />
          </ScrollStaggerItem>

          {/* Card 2: Project Early-Warning Health */}
          <ScrollStaggerItem className="h-full">
            <DashboardEntityCard
              title="Project Health & Status"
              subtitle={health?.summary ?? 'Monitoring active project milestones and meeting cadence.'}
              meta={`Risk Score: ${health?.riskScore ?? 0} / 100`}
              icon={ShieldAlert}
              leftStat={{
                label: `${health?.reasons.length ?? 0} Risk Factor(s)`,
                tone: 'blue',
              }}
              rightStat={riskStat}
              actionLabel="View Deadlines & Health"
              actionTo="/student/milestones"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {health?.recommendedAction ?? 'Continue weekly supervision cadence and milestone submissions.'}
              </p>
            </DashboardEntityCard>
          </ScrollStaggerItem>

          {/* Card 3: Defense Schedule (BR-06 strictly anonymous examiner) */}
          <ScrollStaggerItem className="h-full">
            <DashboardEntityCard
              title={upcomingDefense ? 'Defense Scheduled' : 'Defense Pending'}
              subtitle={
                upcomingDefense
                  ? upcomingDefense.mode === 'IN_PERSON'
                    ? `${upcomingDefense.roomCode ?? 'TBA'} · ${upcomingDefense.building ?? ''}`
                    : upcomingDefense.onlineMeetingLink ?? 'Online Video Defense'
                  : 'Awaiting advisor defense qualification clearance'
              }
              meta={
                upcomingDefense
                  ? `${upcomingDefense.defenseDate} · ${upcomingDefense.startTime}–${upcomingDefense.endTime}`
                  : 'BR-06 Confidential Panel'
              }
              icon={Calendar}
              leftStat={{
                label: upcomingDefense
                  ? upcomingDefense.mode === 'IN_PERSON'
                    ? 'In-Person Session'
                    : 'Online Session'
                  : 'Not Yet Scheduled',
                tone: 'blue',
              }}
              rightStat={{
                label: 'Examiner Confidential',
                tone: 'slate',
              }}
              actionLabel="View Defense Logistics"
              actionTo="/student/defense"
            >
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>Examiner identity protected prior to defense (BR-06).</span>
              </div>
            </DashboardEntityCard>
          </ScrollStaggerItem>
        </ScrollStagger>
      </div>

      {/* Bottom Panels: Upcoming Deadlines + Proposals + Recent Feedback */}
      <Reveal>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 card-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">
                Upcoming Deadlines
              </h2>
            </div>
            <Link
              to="/student/milestones"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              All Milestones →
            </Link>
          </div>
          {deadlines.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All scheduled milestone deadlines are complete.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deadlines.slice(0, 4).map((d) => (
                <div key={d.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                      {d.title}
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

        <div className="lg:col-span-3 card-surface p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">Latest Proposal</h2>
            </div>
            <Link
              to="/student/proposal"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              History ({proposals.length}) →
            </Link>
          </div>
          {latestProposal ? (
            <div className="rounded-xl bg-[#f5f6fa] dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono-tabular font-semibold text-slate-600 dark:text-slate-300">
                  v{latestProposal.versionNumber}
                </span>
                <StatusLabel status={latestProposal.status} />
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-white">
                {latestProposal.title}
              </div>
              {latestProposal.reviewComments && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                  {latestProposal.reviewComments}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">No proposal submitted yet.</p>
          )}
        </div>

        <div className="lg:col-span-4 card-surface p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1a7cf2]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-800 dark:text-white">Recent Feedback</h2>
            </div>
            <Link
              to="/student/feedback"
              className="text-xs font-semibold text-[#1a7cf2] dark:text-blue-400 hover:underline"
            >
              View all →
            </Link>
          </div>
          {feedback.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No advisor feedback recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {feedback.slice(0, 2).map((f) => (
                <div key={f.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5">
                  <UserAvatar name={f.authorName} src={f.authorAvatarUrl} size="sm" tone="emerald" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {f.authorName}
                      </span>
                      <span className="font-mono-tabular shrink-0">{formatDate(f.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {f.content}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </Reveal>
    </div>
  );
}
