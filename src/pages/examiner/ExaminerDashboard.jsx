import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Calendar, ClipboardCheck, FolderKanban, Lock } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  AlertBanner,
  DashboardEntityCard,
  EmptyState,
  LoadingRows,
  PageHeader,
  SummaryMetricStrip,
} from '../../components/ui';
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

export function ExaminerDashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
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
    return (
      <div className="space-y-6">
        <PageHeader title="Examination Overview" />
        <BrandedLoader label="Loading assigned examination dossiers..." />
      </div>
    );
  }

  if (error) return <ErrorStateCard message={error} onRetry={() => window.location.reload()} />;

  const defenseByProject = new Map(defenses.map((d) => [d.projectId, d]));
  const evalByProject = new Map(evaluations.map((e) => [e.projectId, e]));
  const evalCompletionPct = projects.length > 0 ? Math.round((evaluations.length / projects.length) * 100) : 0;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Examination Overview"
        action={
          <MagneticButton>
            <Link to="/examiner/evaluate" className="btn-primary text-xs sm:text-sm">
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>Submit Evaluation</span>
            </Link>
          </MagneticButton>
        }
      />

      <RoleHeroBanner
        eyebrow="Examination Panel · Confidential Dossiers"
        userName={user?.fullName}
        title="Assigned Project Defense Panels"
        subtitle="Inspect assigned final-year project dossiers, confirm scheduled defense logistics, and submit weighted rubric scores cleanly."
        imageSrc={DBU_MEDIA.defensePresentation.src}
        imageAlt={DBU_MEDIA.defensePresentation.alt}
        imageBadge={`${projects.length} Assigned Dossiers · ${evaluations.length} Scored`}
      />

      {/* Wide Unified 3-Column Strip matching Boardash */}
      <Reveal delay={0.05}>
        <SummaryMetricStrip
          items={[
            {
              label: 'Assigned Projects',
              value: projects.length,
              suffix: 'Active Dossiers',
              icon: FolderKanban,
              tone: 'accent',
            },
            {
              label: 'Scheduled Defenses',
              value: defenses.length,
              suffix: 'Upcoming Panels',
              icon: Calendar,
            },
            {
              label: 'Evaluations Recorded',
              value: evaluations.length,
              suffix: 'Submitted Rubrics',
              icon: Award,
              tone: 'positive',
            },
          ]}
        />
      </Reveal>

      <Reveal delay={0.08}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8 card-surface flex items-center gap-3.5 px-5 py-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="w-9 h-9 rounded-full bg-[#e8f4fc] dark:bg-[#229ae6]/15 text-[#0b639c] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <span className="font-semibold text-[#0f172a] dark:text-white">
                Confidentiality Policy (BR-06):{' '}
              </span>
              <span>
                Your examiner identity and rubric notes remain protected from students prior to defense across all API responses and downloads.
              </span>
            </div>
          </div>
          <div className="lg:col-span-4 card-surface surface-3d p-5 flex items-center">
            <ProgressRing3D
              size={88}
              strokeWidth={8}
              value={evalCompletionPct}
              label="Rubric Progress"
              sublabel={`${evaluations.length} of ${projects.length} projects evaluated`}
            />
          </div>
        </div>
      </Reveal>

      {/* 3-Column Assigned Projects Card Grid */}
      <div className="space-y-4">
        <Reveal>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Assigned Examination Projects — {projects.length} Dossier{projects.length === 1 ? '' : 's'}
            </h2>
            <Link
              to="/examiner/defenses"
              className="text-xs font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline whitespace-nowrap"
            >
              View Defense Schedule →
            </Link>
          </div>
        </Reveal>

        {projects.length === 0 ? (
          <EmptyState
            title="No projects assigned yet"
            description="Projects assigned to you for defense examination will appear here."
          />
        ) : (
          <ScrollStagger className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {projects.map((p) => {
              const df = defenseByProject.get(p.id);
              const ev = evalByProject.get(p.id);
              return (
                <ScrollStaggerItem key={p.id} className="h-full">
                  <DashboardEntityCard
                    title={p.title}
                    subtitle={`${p.projectCode} · ${p.teamName} (${p.departmentCode})`}
                    meta={
                      df
                        ? `${df.defenseDate} · ${df.startTime}–${df.endTime}`
                        : 'Defense slot pending'
                    }
                    avatarName={p.teamName}
                    avatarTone="amber"
                    leftStat={{
                      label: df
                        ? df.mode === 'IN_PERSON'
                          ? df.roomCode ?? 'Campus Room'
                          : 'Online Panel'
                        : 'Dossier Ready',
                      tone: 'blue',
                    }}
                    rightStat={
                      ev
                        ? { label: `Scored ${ev.totalScore}/100`, tone: 'emerald' }
                        : { label: 'Evaluation Pending', tone: 'amber' }
                    }
                    members={p.members.map((m) => m.fullName)}
                    actionLabel={ev ? 'View Dossier' : 'Evaluate Project'}
                    actionTo={ev ? '/examiner/projects' : '/examiner/evaluate'}
                  />
                </ScrollStaggerItem>
              );
            })}
          </ScrollStagger>
        )}
      </div>
    </div>
  );
}
