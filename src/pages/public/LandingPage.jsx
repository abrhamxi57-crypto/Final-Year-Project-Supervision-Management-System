import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ClipboardCheck,
  Globe,
  GraduationCap,
  UserCheck,
} from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { apiClient } from '../../services/apiClient';
import { DBU_MEDIA } from '../../constants/media';
import { HeroSection } from '../../components/landing/HeroSection';
import { PhotoFrame, Spatial3DCard } from '../../components/motion/Scene3D';
import {
  HoverFillRow,
  LineReveal,
  PillButton,
  Reveal,
  ScrollCountUp,
  WordReveal,
} from '../../components/motion/Primitives';
import { ProjectLifecycle3D } from '../../components/3d/ProjectLifecycle3D';
import { BrandMark } from '../../components/ui';

const DEFAULT_METRICS = {
  departments: 5,
  activeTeams: 4,
  finalYearProjects: 4,
  facultyAdvisors: 3,
};

const ACTOR_PORTALS = [
  {
    role: 'STUDENT',
    code: 'Portal 01',
    title: 'Undergraduate Student',
    summary:
      'Form a 3–4 student team, submit proposals and deliverables, track progress milestones, and view defense schedules.',
    tags: ['Teams (3–4)', 'Proposals', 'Milestones'],
    icon: GraduationCap,
    image: DBU_MEDIA.studentTeam,
  },
  {
    role: 'ADVISOR',
    code: 'Portal 02',
    title: 'Faculty Advisor',
    summary:
      'Review proposals and documents, record weekly supervision meetings, check similarity reports, and qualify teams for defense.',
    tags: ['Weekly Logs', 'Doc Review', 'Qualification'],
    icon: UserCheck,
    image: DBU_MEDIA.advisorSession,
  },
  {
    role: 'DEPARTMENT_HEAD',
    code: 'Portal 03',
    title: 'Department Coordinator',
    summary:
      'Assign teams to faculty advisors within workload limits, schedule conflict-free defense rooms, and monitor early-warning risk.',
    tags: ['Workload Balance', 'Scheduling', 'Health Risk'],
    icon: Building2,
    image: DBU_MEDIA.campusBuilding,
  },
  {
    role: 'EXAMINER',
    code: 'Portal 04',
    title: 'Panel Examiner',
    summary:
      'Access assigned final-year project dossiers, evaluate final reports, and submit weighted defense rubric scores.',
    tags: ['Project Dossiers', 'Rubric Scoring', 'Anonymous Panel'],
    icon: ClipboardCheck,
    image: DBU_MEDIA.defensePresentation,
  },
];

const FOUR_PILL_BAND = [
  {
    label: 'Plan',
    className:
      'bg-[#e8f4fc] dark:bg-[#132945] text-[#1f4e78] dark:text-white border border-[#bfd4e8] dark:border-white/10',
  },
  {
    label: 'Build',
    className:
      'bg-gradient-to-br from-[#229ae6] to-[#1f4e78] text-white shadow-[0_14px_34px_-10px_rgba(34,154,230,0.48)]',
  },
  {
    label: 'arrow',
    className:
      'bg-[#1f4e78] dark:bg-[#0e1f34] text-[#38bdf8] border border-[#2d6394]/60 dark:border-[#29a8f0]/35',
  },
  {
    label: 'Defend',
    className:
      'bg-[#eef4fa] dark:bg-[#132945]/50 text-[#425c75] dark:text-white/55 border border-[#c8dcf0] dark:border-white/10',
  },
];

const PROCESS_ROWS = [
  {
    idx: '01',
    title: 'Team & Proposal Submission',
    desc: 'Form a verified 3–4 member group and submit project proposals with full revision tracking.',
  },
  {
    idx: '02',
    title: 'Weekly Advising & Milestones',
    desc: 'Log weekly Monday–Friday supervision sessions, upload deliverables, and monitor deadlines.',
  },
  {
    idx: '03',
    title: 'Originality & Defense Clearance',
    desc: 'Review similarity verification checks and grant formal advisor qualification for defense.',
  },
  {
    idx: '04',
    title: 'Conflict-Free Defense & Grading',
    desc: 'Coordinate rooms or online panels with anonymous pre-defense grading and weighted rubrics.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { scrollToElement } = useSmoothScroll();
  const [overview, setOverview] = useState(null);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    apiClient
      .get('/public/overview')
      .then((res) => {
        if (active) setOverview(res.data);
      })
      .catch(() => {
        // Fallback defaults if offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const timer = window.setTimeout(() => {
      scrollToElement(id);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [location.hash, scrollToElement]);

  const metrics = overview?.metrics ?? DEFAULT_METRICS;

  const statItems = [
    { label: 'School of Computing Departments', value: metrics.departments, suffix: '' },
    { label: 'Verified Student Teams', value: metrics.activeTeams, suffix: '' },
    { label: 'Tracked Final-Year Projects', value: metrics.finalYearProjects, suffix: '+' },
    { label: 'Faculty Advisors', value: metrics.facultyAdvisors, suffix: '' },
  ];

  return (
    <div>
      <HeroSection metrics={metrics} />

      {/* Studio / Platform Statement Band */}
      <section id="studio" className="py-20 sm:py-28">
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 relative min-h-[14rem] sm:min-h-[18rem] flex flex-col justify-between">
            <Globe
              aria-hidden="true"
              className="pointer-events-none absolute -left-6 top-1/2 -translate-y-1/2 w-56 h-56 sm:w-72 sm:h-72 text-[#1f4e78]/[0.07] dark:text-[#29a8f0]/[0.09] stroke-[1.1]"
            />

            <Reveal className="relative">
              <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1f4e78] dark:text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-[#229ae6]" aria-hidden="true" />
                <span>Unified Supervision</span>
              </span>
            </Reveal>

            <Reveal delay={0.12} className="relative flex items-center gap-3 pt-20">
              <Globe className="w-6 h-6 text-[#0b639c] dark:text-[#38bdf8] shrink-0" aria-hidden="true" />
              <span className="max-w-[16rem] text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Coordinating students, advisors, coordinators, and examiners across every term.
              </span>
            </Reveal>
          </div>

          <div className="lg:col-span-7 space-y-10">
            <WordReveal
              className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-medium leading-[1.32] tracking-[-0.015em] text-[#0f172a] dark:text-white"
              segments={[
                { text: 'Empowering university project teams to deliver ' },
                {
                  text: 'verified proposals, structured weekly supervision, and transparent final defenses.',
                  className: 'text-slate-400 dark:text-[#94a3b8]',
                },
              ]}
            />

            <Reveal
              delay={0.2}
              className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 dark:border-white/10 pt-6"
            >
              <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Debre Berhan University · Academic Supervision Guidelines
              </div>
              <PillButton to="/about" variant="outline" arrow="right">
                Academic Guidelines
              </PillButton>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Four-Pill Showcase Band (Plan / Build / -> / Defend) */}
      <section className="py-6 sm:py-10">
        <ul className="max-w-[88rem] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row gap-3 sm:gap-4">
          {FOUR_PILL_BAND.map((pill, idx) => (
            <motion.li
              key={pill.label}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.65, delay: idx * 0.12, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1"
            >
              <div
                className={`h-24 sm:h-40 rounded-full grid place-items-center text-2xl sm:text-4xl font-display font-medium transition-transform duration-300 hover:scale-[1.03] ${pill.className}`}
              >
                {pill.label === 'arrow' ? (
                  <ArrowRight className="w-9 h-9 sm:w-12 sm:h-12" aria-hidden="true" />
                ) : (
                  <span>{pill.label}</span>
                )}
              </div>
            </motion.li>
          ))}
        </ul>
      </section>

      {/* 4-Card Dark Role Portfolio Grid */}
      <section id="portals" className="py-16 sm:py-24">
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8 space-y-12">
          <div className="flex flex-col items-center text-center gap-4">
            <Reveal>
              <span className="inline-flex items-center gap-2 border border-slate-200 dark:border-white/15 rounded-full px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-white/75">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" aria-hidden="true" />
                <span>Role Portals</span>
              </span>
            </Reveal>
            <LineReveal
              as="h2"
              lines={['Access Your Workspace']}
              className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.02em] text-[#0f172a] dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {ACTOR_PORTALS.map((actor, idx) => {
              const Icon = actor.icon;
              const isCurrentRole = user?.role === actor.role;
              const targetTo = isCurrentRole ? getRoleHomePath(actor.role) : '/login';

              return (
                <motion.div
                  key={actor.role}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.12 }}
                  transition={{ duration: 0.7, delay: idx * 0.09, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link to={targetTo} className="group block">
                    <Spatial3DCard tiltMax={5} className="rounded-[2rem]">
                      <article className="relative min-h-[22rem] sm:min-h-[26rem] overflow-hidden rounded-[2rem] bg-white dark:bg-[#0e1f34] p-6 sm:p-8 text-[#0f2537] dark:text-white border border-[#cfe0f0] dark:border-sky-900/50 shadow-[0_20px_50px_-14px_rgba(31,78,120,0.12)] dark:shadow-[0_24px_60px_-14px_rgba(7,11,20,0.55)] transition-transform duration-300 group-hover:-translate-y-2">
                        {/* Relatable Curated Photography with Adaptive Overlay */}
                        <PhotoFrame
                          src={actor.image.src}
                          alt={actor.image.alt}
                          className="absolute inset-0 w-full h-full opacity-20 dark:opacity-35 group-hover:opacity-30 dark:group-hover:opacity-50 group-hover:scale-105 transition-all duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/90 to-white/75 dark:from-[#081321] dark:via-[#081321]/72 dark:to-[#081321]/60" />

                        {/* Top Meta & Rotating 45deg Badge */}
                        <div className="relative z-10 flex items-center justify-between gap-4">
                          <span className="text-xs font-mono-tabular uppercase tracking-wider text-[#425c75] dark:text-white/55">
                            {actor.code} — {actor.role.replace(/_/g, ' ')}
                          </span>
                          <span
                            className="w-11 h-11 rounded-full bg-[#e8f4fc] dark:bg-white/10 border border-[#bfd4e8] dark:border-white/15 text-[#1f4e78] dark:text-white grid place-items-center transition-all duration-300 group-hover:bg-gradient-to-br group-hover:from-[#229ae6] group-hover:to-[#1f4e78] group-hover:text-white group-hover:rotate-45 group-hover:scale-105"
                            aria-hidden="true"
                          >
                            <ArrowUpRight className="w-5 h-5" />
                          </span>
                        </div>

                        {/* Centered Subtle Watermark Emblem */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-15 group-hover:opacity-25 transition-opacity"
                        >
                          <div className="flex items-start gap-1">
                            <Icon className="w-16 h-16 text-[#0b639c] dark:text-[#38bdf8]" />
                            <span className="mt-1">
                              <BrandMark size="sm" />
                            </span>
                          </div>
                        </div>

                        {/* Bottom Content + TagChips */}
                        <div className="relative z-10 mt-20 sm:mt-28 space-y-4">
                          <div>
                            <h3 className="font-display text-2xl sm:text-[1.875rem] font-medium tracking-tight text-[#0f172a] dark:text-white">
                              {actor.title}
                            </h3>
                            <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-white/65 leading-relaxed">
                              {actor.summary}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1">
                            {actor.tags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center border border-slate-200/90 dark:border-white/20 bg-slate-100/80 dark:bg-white/[0.04] rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-white/90"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </article>
                    </Spatial3DCard>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Hover-Fill Process Rows + 3D Lifecycle Pipeline */}
      <section id="process" className="py-16 sm:py-24">
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8 space-y-12">
          <div className="space-y-4">
            <Reveal>
              <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1f4e78] dark:text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-[#229ae6]" aria-hidden="true" />
                <span>Supervision Process</span>
              </span>
            </Reveal>
            <LineReveal
              as="h2"
              lines={['What the system orchestrates']}
              className="max-w-[18ch] font-display text-3xl sm:text-5xl font-semibold tracking-[-0.02em] text-[#0f2537] dark:text-white"
            />
          </div>

          <ul>
            {PROCESS_ROWS.map((row, idx) => (
              <motion.li
                key={row.idx}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.55, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              >
                <HoverFillRow
                  first={idx === 0}
                  indexLabel={row.idx}
                  title={row.title}
                  description={row.desc}
                  to={user ? getRoleHomePath(user.role) : '/login'}
                />
              </motion.li>
            ))}
          </ul>

          <Reveal delay={0.1}>
            <ProjectLifecycle3D activeIndex={2} title="End-to-End Project Lifecycle" />
          </Reveal>
        </div>
      </section>

      {/* Stats Panel with Scroll-Driven Count-Up */}
      <section className="pb-20 sm:pb-28">
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2rem] bg-white dark:bg-[#0e1f34] border border-[#cfe0f0] dark:border-sky-900/50 px-6 py-12 sm:px-10 sm:py-16 lg:px-16 text-[#0f2537] dark:text-white shadow-[0_22px_50px_-14px_rgba(31,78,120,0.12)] dark:shadow-2xl">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#229ae6]/12 dark:bg-[#29a8f0]/18 blur-3xl"
              />
              <div className="relative space-y-12">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1f4e78] dark:text-white/70">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#229ae6] dark:bg-[#38bdf8]" aria-hidden="true" />
                    <span>By the numbers</span>
                  </span>
                  <LineReveal
                    as="h2"
                    lines={['Proof in structured supervision, not scattered spreadsheets.']}
                    className="max-w-[24ch] font-display text-2xl sm:text-4xl font-medium tracking-tight text-[#0f2537] dark:text-white"
                  />
                </div>

                <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
                  {statItems.map((item, idx) => (
                    <motion.li
                      key={item.label}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.55, delay: idx * 0.09, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="font-display text-5xl sm:text-6xl lg:text-[4.5rem] font-semibold tracking-tight text-[#0b639c] dark:text-white">
                        <ScrollCountUp value={item.value} suffix={item.suffix} />
                      </div>
                      <div className="mt-3 text-sm text-slate-600 dark:text-white/55">{item.label}</div>
                    </motion.li>
                  ))}
                </ul>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
