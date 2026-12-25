import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  FileSearch,
  FolderKanban,
  GraduationCap,
  Layers,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { apiClient } from '../../services/apiClient';
import { DBU_MEDIA } from '../../constants/media';
import { HeroSection } from '../../components/landing/HeroSection';
import { PhotoFrame } from '../../components/motion/Scene3D';
import { AcademicNetworkMap } from '../../components/shared/UnifiedDashboardShell';
import { Reveal } from '../../components/motion/Primitives';

const DEFAULT_METRICS = {
  departments: 5,
  activeTeams: 4,
  finalYearProjects: 4,
  facultyAdvisors: 3,
};

const PLATFORM_FEATURES = [
  {
    icon: Activity,
    title: 'Automated Health Tracking',
    desc: 'Monitor overdue milestones, stale supervision meeting logs, and early-warning risk scores automatically.',
  },
  {
    icon: BarChart3,
    title: 'Extensive Drill-Down Reports',
    desc: 'Filter project pipelines, faculty credit-hour workloads, and cohort summaries across all 5 departments.',
  },
  {
    icon: Layers,
    title: 'Built for School of Computing',
    desc: 'Supports Software Engineering, Computer Science, Information Science, IT, and Data Science natively.',
  },
  {
    icon: Users,
    title: 'Four Role-Based Portals',
    desc: 'Tailored workspaces for Students, Faculty Advisors, Department Coordinators, and Panel Examiners.',
  },
  {
    icon: Lock,
    title: 'Security & BR-06 Anonymity',
    desc: 'BCrypt hashing, @dbu.edu.et email verification, Google SSO restriction, and hidden pre-defense examiners.',
  },
  {
    icon: CalendarCheck,
    title: 'Conflict-Free Scheduling',
    desc: 'Detects room, supervisor, and examiner scheduling collisions before publishing final defense slots.',
  },
];

const ROLE_SPOTLIGHTS = [
  {
    role: 'Undergraduate Student',
    badge: 'Student Portal',
    quote:
      'Form a 3–4 member project group, submit versioned proposals and chapter documents, track advisor feedback, request Monday–Friday meetings, and monitor upcoming defense logistics.',
    initials: 'ST',
  },
  {
    role: 'Faculty Advisor',
    badge: 'Advisor Portal',
    quote:
      'Review assigned student proposals and documents, record weekly supervision sessions, verify external similarity reports, monitor team risk scores, and formally approve defense qualification.',
    initials: 'AD',
  },
  {
    role: 'Department Coordinator',
    badge: 'Admin Hub',
    quote:
      'Balance advisor credit-hour workloads, assign teams and confidential examiners, allocate conflict-free defense rooms, inspect analytics charts, and maintain a complete audit trail.',
    initials: 'DC',
  },
  {
    role: 'Panel Examiner',
    badge: 'Examiner Panel',
    quote:
      'Inspect authorized project dossiers confidentially, participate in scheduled defense panels, enter weighted presentation and deliverable rubric scores, and submit official evaluations.',
    initials: 'EX',
  },
];

const PORTAL_CARDS = [
  {
    role: 'STUDENT',
    group: 'ACADEMIC',
    badge: 'Role 01',
    title: 'Student',
    statLabel: 'Group Rule',
    statValue: '3–4',
    statSub: 'students / team',
    summary: 'Collaborate on proposals, document uploads, meetings, and milestone tracking.',
    bullets: [
      'Form or join a department team',
      'Submit proposals & documents',
      'Request supervision meetings',
      'View feedback & defense date',
    ],
    icon: GraduationCap,
  },
  {
    role: 'ADVISOR',
    group: 'ACADEMIC',
    featured: true,
    badge: 'Core Supervision',
    title: 'Advisor',
    statLabel: 'Weekly Cadence',
    statValue: 'Mon–Fri',
    statSub: 'logged sessions',
    summary: 'Guide assigned project teams from proposal review through defense clearance.',
    bullets: [
      'Review proposals & PDF drafts',
      'Log weekly supervision notes',
      'Check plagiarism reports',
      'Approve defense qualification',
    ],
    icon: UserCheck,
  },
  {
    role: 'DEPARTMENT_HEAD',
    group: 'GOVERNANCE',
    badge: 'Role 03',
    title: 'Coordinator',
    statLabel: 'Departments',
    statValue: '5',
    statSub: 'School of Computing',
    summary: 'Coordinate assignments, advisor workloads, defense rooms, and cohort reports.',
    bullets: [
      'Assign advisors within limits',
      'Assign confidential examiners',
      'Schedule conflict-free rooms',
      'Export analytics & audit logs',
    ],
    icon: Building2,
  },
  {
    role: 'EXAMINER',
    group: 'GOVERNANCE',
    badge: 'Role 04',
    title: 'Examiner',
    statLabel: 'Policy BR-06',
    statValue: '100%',
    statSub: 'anonymous pre-defense',
    summary: 'Evaluate final deliverables, presentations, and weighted defense rubric criteria.',
    bullets: [
      'Review authorized dossiers',
      'Join scheduled defense panels',
      'Record weighted rubric scores',
      'Submit official evaluations',
    ],
    icon: ClipboardCheck,
  },
];

const FAQ_ITEMS = [
  {
    q: 'Who can self-register an account on DBU ProjectFlow?',
    a: 'All four roles (Student, Advisor, Examiner, and Department Head) can self-register directly using a valid name@dbu.edu.et institutional email address — no invitation code is required.',
  },
  {
    q: 'How many students are required in a final-year project team?',
    a: 'Per business rule BR-01, every undergraduate final-year project team must contain strictly between 3 and 4 unique students from the department.',
  },
  {
    q: 'Does Google University SSO work with personal Gmail accounts?',
    a: 'No. Google Sign-In is strictly restricted on both frontend and backend to verified name@dbu.edu.et institutional accounts.',
  },
  {
    q: 'Can students see which examiners are assigned before the defense?',
    a: 'No. Under confidentiality policy BR-06, examiner identities, avatars, and assignments are stripped from student API responses prior to defense.',
  },
  {
    q: 'How is advisor workload managed when assigning teams?',
    a: 'Coordinators track combined lecture teaching credit hours plus supervision credit equivalents (BR-04) so teams are balanced fairly across advisors.',
  },
  {
    q: 'Are plagiarism checks supported using external providers?',
    a: 'Yes. The system tracks similarity scores, report references, and thresholds linked to recognized external plagiarism verification services.',
  },
  {
    q: 'Can all four user roles upload and change their profile photos?',
    a: 'Yes. Students, Advisors, Examiners, and Department Heads can upload, preview, replace, or remove JPG, PNG, or WebP photos up to 5 MB from Profile Settings.',
  },
  {
    q: 'What prevents double-booked defense rooms or examiners?',
    a: 'The Defense Scheduling Engine validates room occupancy, examiner availability, and supervisor conflicts against the live PostgreSQL database before saving a slot.',
  },
];

const GUIDE_CARDS = [
  {
    category: 'Team Setup',
    title: 'How to Form a 3–4 Student Team and Submit Your Proposal',
    desc: 'Step-by-step workflow for group creation, title approval, and advisor assignment.',
    image: DBU_MEDIA.studentTeam,
  },
  {
    category: 'Supervision',
    title: 'Weekly Monday–Friday Advising Logs & Early Warning Health',
    desc: 'Keep your project on track with structured meeting records and milestone deadlines.',
    image: DBU_MEDIA.advisorSession,
  },
  {
    category: 'Governance',
    title: 'Balancing Faculty Credit-Hour Workloads Across 5 Departments',
    desc: 'How coordinators allocate SE, CS, IS, IT, and DS project groups equitably.',
    image: DBU_MEDIA.campusBuilding,
  },
  {
    category: 'Defense Day',
    title: 'Confidential Panel Evaluations & Conflict-Free Room Booking',
    desc: 'Understanding BR-06 anonymity rules, similarity thresholds, and rubric weights.',
    image: DBU_MEDIA.defensePresentation,
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { scrollToElement } = useSmoothScroll();
  const prefersReducedMotion = useReducedMotion();
  const [overview, setOverview] = useState(null);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [portalFilter, setPortalFilter] = useState('ALL');
  const [openFaq, setOpenFaq] = useState(0);
  const location = useLocation();

  const whatSectionRef = useRef(null);
  const { scrollYProgress: whatScroll } = useScroll({
    target: whatSectionRef,
    offset: ['start end', 'end start'],
  });
  const tabletY = useTransform(whatScroll, [0, 1], [60, -40]);
  const tabletRotateZ = useTransform(whatScroll, [0, 1], [-8, -2]);
  const miniFloatY = useTransform(whatScroll, [0, 1], [-24, 34]);

  useEffect(() => {
    let active = true;
    apiClient
      .get('/public/overview')
      .then((res) => {
        if (active) setOverview(res.data);
      })
      .catch(() => {});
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
  const activeSpotlight = ROLE_SPOTLIGHTS[spotlightIdx];
  const visiblePortals =
    portalFilter === 'ALL'
      ? PORTAL_CARDS
      : PORTAL_CARDS.filter((p) => p.group === portalFilter);

  return (
    <div className="bg-[#f4f7fb] dark:bg-[#080d28] text-[#0f2537] dark:text-white transition-colors duration-200">
      {/* BAND 1 — 3D Isometric Hero */}
      <HeroSection metrics={metrics} />

      {/* BAND 2 — Elevated Features Band (matches 00:01 → 00:02 in 3d.mp4) */}
      <section id="features" className="relative py-16 sm:py-24 px-5 sm:px-8">
        <div className="max-w-[80rem] mx-auto">
          <Reveal>
            <div className="relative overflow-hidden rounded-[1.5rem] bg-white dark:bg-[#11173b] border border-slate-200/80 dark:border-white/8 p-8 sm:p-12 lg:p-14 shadow-[0_28px_70px_-20px_rgba(15,23,42,0.18)] dark:shadow-[0_32px_80px_-20px_rgba(0,0,0,0.65)] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Left Heading Column */}
              <div className="lg:col-span-4 space-y-5">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0f2537] dark:text-white">
                  Features
                </h2>
                <p className="text-sm text-slate-600 dark:text-[#98a8d4] leading-relaxed">
                  Take advantage of the unified supervision workflows engineered for DBU School of Computing.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToElement('portals')}
                    className="group inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-white/40 hover:border-[#ea5853] dark:hover:border-[#ea5853] px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.09em] text-[#0f2537] dark:text-white transition-all"
                  >
                    <span>View All Portals</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Right 2×3 Feature Grid */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-9">
                {PLATFORM_FEATURES.map((feat, idx) => {
                  const Icon = feat.icon;
                  return (
                    <motion.div
                      key={feat.title}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.2 }}
                      transition={{ duration: 0.45, delay: idx * 0.06 }}
                      className="space-y-2.5"
                    >
                      <span className="inline-flex w-9 h-9 rounded-lg bg-[#e8f4fc] dark:bg-sky-500/15 text-[#0b639c] dark:text-[#38bdf8] items-center justify-center">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-bold text-[#0f2537] dark:text-white">
                        {feat.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-[#8ea0cd] leading-relaxed">
                        {feat.desc}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* BAND 3 — "What is DBU ProjectFlow?" with Scroll-Linked 3D Tilted Map Tablet (00:03 → 00:04) */}
      <section
        id="process"
        ref={whatSectionRef}
        className="relative overflow-x-clip py-20 sm:py-28 px-5 sm:px-8"
      >
        <div className="max-w-[80rem] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left 3D Tilted Glowing Tablet */}
          <div className="lg:col-span-6 relative" style={{ perspective: 1200 }}>
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { y: tabletY, rotateZ: tabletRotateZ, rotateX: 16, rotateY: 14, transformStyle: 'preserve-3d' }
              }
              className="relative mx-auto max-w-[500px] rounded-[1.75rem] bg-gradient-to-br from-[#0e2a66] via-[#0b1f4f] to-[#12397a] border-2 border-[#38bdf8]/45 p-6 shadow-[0_38px_90px_-18px_rgba(37,99,235,0.45)] text-white"
            >
              <div className="flex items-center justify-between text-[10px] font-mono-tabular uppercase tracking-widest text-sky-200/80 mb-3">
                <span>DBU · Computing Network</span>
                <span>{metrics.departments} Departments</span>
              </div>
              <AcademicNetworkMap fromLabel="PROPOSAL" toLabel="DEFENSE" />
              <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                {['SE', 'CS', 'IS', 'IT', 'DS'].map((code) => (
                  <span
                    key={code}
                    className="px-2.5 py-1 rounded-full bg-white/10 border border-sky-300/30 text-sky-100"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* Floating mini accent card echoing the coral laptop in 3d.mp4 */}
            <motion.div
              style={prefersReducedMotion ? undefined : { y: miniFloatY }}
              className="hidden sm:flex items-center gap-2.5 absolute -top-4 right-4 lg:-right-4 rounded-2xl bg-gradient-to-br from-[#d49e2a] to-[#ea5853] px-4 py-3 text-white shadow-[0_18px_42px_-10px_rgba(234,88,83,0.6)]"
            >
              <FileSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
              <div className="text-[11px] font-bold leading-tight">
                <div>Originality Checked</div>
                <div className="text-[9.5px] font-normal text-white/85">External service verified</div>
              </div>
            </motion.div>
          </div>

          {/* Right Explanation Column */}
          <div className="lg:col-span-6 space-y-6">
            <Reveal>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f2537] dark:text-white">
                What is DBU ProjectFlow?
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-[#98a8d4] leading-relaxed">
                It is a centralized web platform built for Debre Berhan University&apos;s School of
                Computing to coordinate undergraduate final-year projects from team formation and
                proposal approval through weekly advising and final defense evaluation.
              </p>
            </Reveal>

            <div className="space-y-4 pt-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0b639c] dark:text-[#38bdf8]">
                DBU ProjectFlow lets you:
              </div>
              {[
                {
                  icon: FolderKanban,
                  title: 'Track Every Project in One Place.',
                  text: 'Keep proposals, document versions, similarity reports, and milestone deadlines connected with zero scattered spreadsheets.',
                },
                {
                  icon: Users,
                  title: 'Manage Teams & Advisors.',
                  text: 'Enforce 3–4 student groups (BR-01) and balance advisor supervision credit hours fairly across all five departments.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Streamline Defense & Evaluation.',
                  text: 'Require advisor qualification before scheduling conflict-free rooms while keeping pre-defense examiners anonymous (BR-06).',
                },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    initial={{ opacity: 0, x: 18 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: i * 0.08 }}
                    className="flex items-start gap-3.5"
                  >
                    <span className="mt-0.5 w-8 h-8 rounded-lg bg-[#e8f4fc] dark:bg-sky-500/15 text-[#0b639c] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-[#0f2537] dark:text-white">{item.title}</div>
                      <p className="text-xs text-slate-600 dark:text-[#8ea0cd] leading-relaxed mt-0.5">
                        {item.text}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4 — Actor Spotlight Strip (matches the Testimonials band at 00:05 in 3d.mp4) */}
      <section className="px-5 sm:px-8 pb-16">
        <div className="max-w-[80rem] mx-auto rounded-[1.5rem] bg-white dark:bg-[#11173b] border border-slate-200/80 dark:border-white/8 p-8 sm:p-10 shadow-[0_20px_50px_-18px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_60px_-20px_rgba(0,0,0,0.6)] grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-3">
            <div className="font-display text-lg font-bold text-[#0f2537] dark:text-white">
              Role Perspectives
            </div>
            <div className="text-xs text-slate-500 dark:text-[#8ea0cd] mt-1">
              Built around the 4 system actors
            </div>
          </div>

          <div className="md:col-span-9 space-y-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSpotlight.role}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28 }}
                className="space-y-4"
              >
                <p className="text-sm sm:text-base text-slate-700 dark:text-[#cfd8f2] leading-relaxed">
                  &ldquo;{activeSpotlight.quote}&rdquo;
                </p>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#3f5a5a] to-[#d49e2a] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {activeSpotlight.initials}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#0f2537] dark:text-white">
                        {activeSpotlight.role}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#8ea0cd]">
                        {activeSpotlight.badge}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Previous role"
                      onClick={() =>
                        setSpotlightIdx((i) => (i - 1 + ROLE_SPOTLIGHTS.length) % ROLE_SPOTLIGHTS.length)
                      }
                      className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 grid place-items-center hover:border-[#ea5853] transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div className="flex items-center gap-1.5 px-1">
                      {ROLE_SPOTLIGHTS.map((r, i) => (
                        <button
                          key={r.role}
                          type="button"
                          aria-label={`Show ${r.role}`}
                          onClick={() => setSpotlightIdx(i)}
                          className={`h-1.5 rounded-full transition-all ${
                            i === spotlightIdx
                              ? 'w-5 bg-[#ea5853]'
                              : 'w-1.5 bg-slate-300 dark:bg-white/25'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Next role"
                      onClick={() => setSpotlightIdx((i) => (i + 1) % ROLE_SPOTLIGHTS.length)}
                      className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 grid place-items-center hover:border-[#ea5853] transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* BAND 5 — Role Portals Showcase (matches elevated Pricing cards at 00:05 → 00:07 in 3d.mp4) */}
      <section id="portals" className="py-16 sm:py-24 px-5 sm:px-8">
        <div className="max-w-[80rem] mx-auto space-y-10">
          <div className="text-center space-y-4">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f2537] dark:text-white">
              Role Portals
            </h2>
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-200/80 dark:bg-[#11173b] border border-slate-300/70 dark:border-white/10">
              {[
                { id: 'ALL', label: 'All Portals' },
                { id: 'ACADEMIC', label: 'Academic' },
                { id: 'GOVERNANCE', label: 'Governance' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPortalFilter(tab.id)}
                  className={`px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all ${
                    portalFilter === tab.id
                      ? 'bg-[#ea5853] text-white shadow-xs'
                      : 'text-slate-600 dark:text-[#98a8d4] hover:text-[#0f2537] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 ${
              visiblePortals.length === 4 ? 'xl:grid-cols-4' : 'max-w-3xl mx-auto'
            } gap-6 items-stretch pt-2`}
          >
            {visiblePortals.map((card, idx) => {
              const Icon = card.icon;
              const isCurrent = user?.role === card.role;
              const targetTo = isCurrent ? getRoleHomePath(card.role) : '/login';

              return (
                <motion.div
                  key={card.role}
                  initial={{ opacity: 0, y: 26 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.5, delay: idx * 0.07 }}
                  className={`relative rounded-2xl p-6 flex flex-col justify-between transition-transform duration-300 hover:-translate-y-2 ${
                    card.featured
                      ? 'bg-white dark:bg-[#151d49] border-2 border-[#38bdf8] shadow-[0_24px_60px_-14px_rgba(56,189,248,0.3)] md:-mt-3 md:mb-3'
                      : 'bg-white dark:bg-[#11173b] border border-slate-200/80 dark:border-white/10 shadow-[0_18px_46px_-18px_rgba(15,23,42,0.16)] dark:shadow-[0_24px_56px_-18px_rgba(0,0,0,0.6)]'
                  }`}
                >
                  {card.featured && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[#38bdf8] text-[#080d28] text-[10px] font-bold uppercase tracking-widest">
                      {card.badge}
                    </span>
                  )}

                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-[#8ea0cd]">
                        {card.title}
                      </span>
                      <Icon className="w-4 h-4 text-[#0b639c] dark:text-[#38bdf8]" aria-hidden="true" />
                    </div>

                    <div>
                      <div className="font-display text-3xl font-bold font-mono-tabular text-[#0f2537] dark:text-white">
                        {card.statValue}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#8ea0cd]">
                        {card.statSub}
                      </div>
                    </div>

                    <Link
                      to={targetTo}
                      className="w-full inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#ea5853] to-[#e04850] hover:brightness-110 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm transition-all"
                    >
                      {isCurrent ? 'Open Portal' : 'Sign In'}
                    </Link>

                    <p className="text-xs text-slate-600 dark:text-[#98a8d4] leading-relaxed">
                      {card.summary}
                    </p>

                    <ul className="space-y-2 pt-3 border-t border-slate-100 dark:border-white/10 text-xs text-slate-700 dark:text-[#cfd8f2]">
                      {card.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#38bdf8] shrink-0" aria-hidden="true" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BAND 6 — Vivid Gradient CTA Banner (matches 00:07 → 00:08 in 3d.mp4) */}
      <section className="px-5 sm:px-8 pb-20">
        <Reveal>
          <div className="max-w-[74rem] mx-auto relative overflow-hidden rounded-[1.5rem] bg-gradient-to-r from-[#172863] via-[#1b4b9c] to-[#2e85d6] p-8 sm:p-12 text-white shadow-[0_30px_70px_-20px_rgba(37,99,235,0.5)] flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="space-y-3 max-w-xl relative z-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide">
                Ready to start your project?
              </h2>
              <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
                Self-register directly with your verified <code className="font-mono text-white">name@dbu.edu.et</code>{' '}
                institutional email or sign in using Google University SSO.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/10 hover:bg-white hover:text-[#172863] px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider transition-all"
                >
                  <span>Create Account</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-full bg-[#d49e2a] hover:bg-[#bc891e] px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white transition-all"
                >
                  <span>Sign In</span>
                </Link>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-3 relative z-10" aria-hidden="true">
              <div className="w-24 h-28 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md -rotate-6 flex flex-col items-center justify-center gap-1.5 shadow-xl">
                <GraduationCap className="w-7 h-7 text-[#f8df96]" />
                <span className="text-[10px] font-bold tracking-wider">4 ROLES</span>
              </div>
              <div className="w-24 h-28 rounded-2xl bg-[#0b1742]/55 border border-sky-200/35 backdrop-blur-md rotate-6 flex flex-col items-center justify-center gap-1.5 shadow-xl -ml-4">
                <ShieldCheck className="w-7 h-7 text-[#38bdf8]" />
                <span className="text-[10px] font-bold tracking-wider">DBU SSO</span>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* BAND 7 — Two-Column FAQ Accordion (matches 00:08 → 00:09 in 3d.mp4) */}
      <section id="faq" className="py-14 sm:py-20 px-5 sm:px-8">
        <div className="max-w-[74rem] mx-auto space-y-10">
          <div className="text-center">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f2537] dark:text-white">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="border-b border-slate-200 dark:border-white/10"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0f2537] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#0b639c] dark:text-[#38bdf8] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p className="pb-4 text-xs sm:text-[13px] text-slate-600 dark:text-[#98a8d4] leading-relaxed">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BAND 8 — Academic Guides Row (matches Blog row at 00:09 → 00:10 in 3d.mp4) */}
      <section className="py-16 sm:py-24 px-5 sm:px-8">
        <div className="max-w-[80rem] mx-auto space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f2537] dark:text-white">
              Academic Guides
            </h2>
            <Link
              to="/about"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-white/35 hover:border-[#ea5853] px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2537] dark:text-white transition-all"
            >
              <span>All Guidelines</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {GUIDE_CARDS.map((card, idx) => (
              <motion.article
                key={card.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.06 }}
                className="group rounded-xl overflow-hidden bg-white dark:bg-[#11173b] border border-slate-200/80 dark:border-white/10 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.14)] dark:shadow-lg flex flex-col"
              >
                <div className="h-36 overflow-hidden">
                  <PhotoFrame
                    src={card.image.src}
                    alt={card.image.alt}
                    className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#c6911e] dark:text-[#38bdf8]">
                      {card.category}
                    </div>
                    <h3 className="text-sm font-bold text-[#0f2537] dark:text-white leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-[#8ea0cd] leading-relaxed">
                      {card.desc}
                    </p>
                  </div>
                  <Link
                    to="/about"
                    className="text-xs font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Read More</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </Link>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
