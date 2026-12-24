import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Accordion, Reveal, Tabs } from '../../components/motion/Primitives';

const BUSINESS_RULES = [
  {
    code: 'BR-01',
    group: 'teams',
    title: 'Team Size Constraint',
    detail:
      'Every undergraduate final-year project team must contain at least 3 and at most 4 unique students. Teams outside this range are rejected at both UI and API layers.',
  },
  {
    code: 'BR-02',
    group: 'teams',
    title: 'Undergraduate Final-Year Project Scope',
    detail:
      'The platform exclusively administers team-based Undergraduate Final-Year Projects. Individual graduate thesis tracks are out of scope.',
  },
  {
    code: 'BR-03 & BR-04',
    group: 'supervision',
    title: 'Departmental Advisor Assignment & Workload',
    detail:
      'Only the Department Head/Coordinator may assign advisors. Workload combines lecture teaching credit hours with configurable per-team supervision credit equivalents.',
  },
  {
    code: 'BR-05',
    group: 'supervision',
    title: 'Weekly Supervision Meetings',
    detail:
      'Meetings are recorded Monday through Friday with an expected 30-minute weekly cadence. Duration flexibility is configurable by departmental policy.',
  },
  {
    code: 'BR-06',
    group: 'defense',
    title: 'Examiner Confidentiality',
    detail:
      'Assigned examiners are strictly hidden from students prior to the defense. Students receive defense date, time, and room or meeting link while examiner fields are redacted server-side.',
  },
  {
    code: 'BR-07 & BR-08',
    group: 'teams',
    title: 'Proposal Resubmission & Defense Qualification',
    detail:
      'Rejected proposals remain preserved in project history while teams submit a revised title. Advisors issue explicit PENDING, QUALIFIED, or NOT_QUALIFIED decisions gating defense scheduling.',
  },
  {
    code: 'BR-09 & BR-10',
    group: 'defense',
    title: 'Plagiarism Module & Defense Modes',
    detail:
      'Originality results are logged through a pluggable interface ready for external Turnitin/iThenticate connectors. Defenses support IN_PERSON (allocated room) or ONLINE (meeting URL) modes with automated room and examiner conflict checks.',
  },
];

const RULE_TABS = [
  { id: 'all', label: 'All Rules', badge: '7' },
  { id: 'teams', label: 'Teams & Proposals' },
  { id: 'supervision', label: 'Supervision & Load' },
  { id: 'defense', label: 'Integrity & Defense' },
];

const POLICY_ACCORDION = [
  {
    id: 'plagiarism',
    meta: 'Originality & Supervision',
    title: 'Similarity thresholds, meeting strictness, and credit-hour formulas',
    content: (
      <ul className="space-y-2 list-disc pl-5">
        <li>Exact university maximum plagiarism similarity percentage threshold (provisional: ≤ 20%).</li>
        <li>Exact credit-hour equivalence formula for advisor supervision workload (provisional: 1.5 cr/team).</li>
        <li>Whether non-30-minute Monday–Friday supervision sessions issue a warning or hard block.</li>
        <li>Remediation workflow when an advisor marks a team NOT_QUALIFIED for defense.</li>
      </ul>
    ),
  },
  {
    id: 'examiners',
    meta: 'Examination Panel',
    title: 'Examiner authority, capacity caps, and post-defense visibility',
    content: (
      <ul className="space-y-2 list-disc pl-5">
        <li>Formal examiner assignment authority (Department Head vs Examination Committee).</li>
        <li>Maximum projects an examiner may evaluate within a single academic term.</li>
        <li>Whether examiner names may be disclosed to students after defense completion.</li>
      </ul>
    ),
  },
  {
    id: 'scheduling',
    meta: 'Defense & Grading',
    title: 'Defense slot duration, rubric weights, and retake policies',
    content: (
      <ul className="space-y-2 list-disc pl-5">
        <li>Standardized defense slot duration and maximum defenses per day.</li>
        <li>Official rubric criteria weights (provisional: 45% Technical / 30% Docs / 25% Presentation).</li>
        <li>Retake or deferral policy when a team fails the final defense, plus post-approval changes.</li>
        <li>Institutional standard video-conferencing platform for online defenses.</li>
      </ul>
    ),
  },
];

export function AboutPage() {
  const [filter, setFilter] = useState('all');

  const visibleRules =
    filter === 'all' ? BUSINESS_RULES : BUSINESS_RULES.filter((r) => r.group === filter);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-14">
      <Reveal>
        <div className="border-b border-slate-200/90 dark:border-slate-800 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e8f4fc] dark:bg-sky-950/60 border border-[#b9dcf5] dark:border-sky-800/60 text-xs font-medium text-[#0b639c] dark:text-sky-300">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Academic Governance Documentation · Debre Berhan University</span>
          </div>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0a2540] dark:text-white text-balance">
            About DBU ProjectFlow
          </h1>
          <p className="mt-4 text-base text-[#425466] dark:text-slate-300 leading-relaxed max-w-3xl">
            Designed for the School of Computing at Debre Berhan University, DBU ProjectFlow replaces manual
            spreadsheets and fragmented email threads with a single auditable, role-isolated system
            of record for undergraduate final-year project supervision.
          </p>
        </div>
      </Reveal>

      <section id="governance" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0a2540] dark:text-white">
              Enforced Institutional Business Rules
            </h2>
            <p className="mt-1 text-sm text-[#425466] dark:text-slate-400">
              Filter by domain area to inspect constraints validated at both the UI and API layers.
            </p>
          </div>
          <Tabs items={RULE_TABS} value={filter} onChange={setFilter} layoutId="about-rules" />
        </div>

        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
          {visibleRules.map((rule) => (
            <div key={rule.code} className="p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-4">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#e8f4fc] dark:bg-sky-950/60 text-[#0b639c] dark:text-sky-300 ring-1 ring-inset ring-[#229ae6]/25 dark:ring-sky-500/30 font-rule-code text-xs">
                  {rule.code}
                </span>
                <div className="mt-2 text-sm font-bold text-[#0a2540] dark:text-white">
                  {rule.title}
                </div>
              </div>
              <div className="md:col-span-8 text-sm text-[#425466] dark:text-slate-300 leading-relaxed">
                {rule.detail}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0a2540] dark:text-white">
              Configurable Departmental Policies
            </h2>
            <p className="mt-1 text-sm text-[#425466] dark:text-slate-400 leading-relaxed">
              Stored as runtime-configurable settings in the Department Head Settings panel rather
              than hardcoded assumptions.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/25 text-xs font-medium">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pending Stakeholder Confirmation</span>
          </span>
        </div>

        <Accordion entries={POLICY_ACCORDION} defaultOpenId="plagiarism" />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-slate-200/90 dark:border-slate-800">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-[#0a2540] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Overview</span>
        </Link>
        <Link to="/login" className="btn-primary">
          <span>Sign In to Portal</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
