import React from 'react';
import { Link } from 'react-router-dom';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandMark } from '../ui';
import { LineReveal, PillButton } from '../motion/Primitives';

const COLUMNS = [
  {
    title: 'Portals',
    links: [
      { label: 'Student Portal', to: '/login' },
      { label: 'Advisor Portal', to: '/login' },
      { label: 'Coordinator Hub', to: '/login' },
      { label: 'Examiner Panel', to: '/login' },
    ],
  },
  {
    title: 'Workflow',
    links: [
      { label: 'Role Portals', to: '/#portals' },
      { label: 'Supervision Process', to: '/#process' },
      { label: 'Platform Overview', to: '/#studio' },
    ],
  },
  {
    title: 'Policies',
    links: [
      { label: 'Academic Guidelines', to: '/about' },
      { label: 'Governance Rules', to: '/about#governance' },
      { label: 'Portal Sign In', to: '/login' },
    ],
  },
];

export function Footer() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const target = user ? getRoleHomePath(user.role) : '/login';

  return (
    <footer className="relative overflow-hidden rounded-t-[2rem] bg-[#e6eff8] dark:bg-[#081321] text-[#0f2537] dark:text-white border-t border-[#c8dcf0] dark:border-sky-900/40 transition-colors duration-200">
      <div className="relative z-10 max-w-[88rem] mx-auto px-5 sm:px-8 pt-16 sm:pt-24 pb-10">
        {/* CTA Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-16 border-b border-[#c8dcf0] dark:border-white/10">
          <LineReveal
            as="h2"
            lines={['Ready to open your', 'project workspace?']}
            lineStagger={0.1}
            className="max-w-[18ch] font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.04] tracking-[-0.02em] text-[#0b639c] dark:text-white"
          />
          <PillButton to={target} variant={isDark ? 'light' : 'primary'} arrow="up-right">
            {user ? 'Open Role Portal' : 'Sign In to Portal'}
          </PillButton>
        </div>

        {/* Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 py-14">
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 text-lg font-display font-semibold">
              <BrandMark dark={isDark} size="md" />
              <span>DBU ProjectFlow</span>
            </Link>
            <p className="max-w-[20rem] text-sm text-slate-600 dark:text-white/55 leading-relaxed">
              Debre Berhan University · School of Computing. Unified undergraduate
              final-year project supervision portal.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title} className="space-y-4">
              <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-white/40">
                {col.title}
              </div>
              <ul className="space-y-2.5 text-sm">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="inline-block text-slate-600 hover:text-[#0f172a] dark:text-white/65 dark:hover:text-white hover:translate-x-1 transition-all duration-200"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Legal Bar */}
        <div className="pt-8 border-t border-slate-200/90 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-white/45">
          <div>© 2026 Debre Berhan University · DBU ProjectFlow</div>
          <div className="flex items-center gap-6">
            <Link
              to="/about"
              className="text-slate-600 hover:text-[#0f172a] dark:text-white/70 dark:hover:text-white hover:translate-x-0.5 transition-all duration-200"
            >
              Academic Guidelines
            </Link>
            <Link
              to="/login"
              className="text-slate-600 hover:text-[#0f172a] dark:text-white/70 dark:hover:text-white hover:translate-x-0.5 transition-all duration-200"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>

      {/* Giant Subtle Background Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 -bottom-4 z-0 text-center font-display font-bold leading-none tracking-tight text-[clamp(4.25rem,14vw,13rem)] text-[#1f4e78]/[0.055] dark:text-white/[0.045]"
      >
        PROJECTFLOW
      </div>
    </footer>
  );
}
