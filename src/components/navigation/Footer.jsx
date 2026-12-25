import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../ui';

const FOOTER_LINKS = [
  { label: 'Features', to: '/#features' },
  { label: 'Process', to: '/#process' },
  { label: 'Portals', to: '/#portals' },
  { label: 'FAQ', to: '/#faq' },
  { label: 'Guidelines', to: '/about' },
  { label: 'Register', to: '/register' },
  { label: 'Sign In', to: '/login' },
];

export function Footer() {
  return (
    <footer className="bg-white dark:bg-[#050819] border-t border-slate-200/80 dark:border-white/8 text-[#0f2537] dark:text-white transition-colors duration-200">
      <div className="max-w-[80rem] mx-auto px-5 sm:px-8 py-12 flex flex-col items-center text-center gap-6">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <BrandMark size="sm" dark />
          <span className="font-display text-sm font-bold uppercase tracking-[0.14em]">
            DBU ProjectFlow
          </span>
        </Link>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5">
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-600 hover:text-[#0f2537] dark:text-[#8ea0cd] dark:hover:text-white transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="text-[11px] text-slate-500 dark:text-[#6f80b3]">
          © 2026 Debre Berhan University · School of Computing · Final-Year Project Supervision Management System
        </div>
      </div>
    </footer>
  );
}
