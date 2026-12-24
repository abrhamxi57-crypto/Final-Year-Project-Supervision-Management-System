import React, { useId } from 'react';

export function SilkRibbonCanvas({ variant = 'hero' }) {
  const isAuth = variant === 'auth';
  const uid = useId().replace(/:/g, '');
  const gradA = `meridian-ribbon-a-${uid}`;
  const gradB = `meridian-ribbon-b-${uid}`;
  const gradC = `meridian-ribbon-c-${uid}`;
  const blurId = `meridian-blur-soft-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${
        isAuth ? 'absolute inset-x-0 top-0 h-[440px]' : 'absolute inset-0'
      }`}
    >
      <div
        className={`absolute inset-0 bg-grid-academic ${
          isAuth ? 'opacity-40 dark:opacity-20' : 'opacity-65 dark:opacity-25'
        }`}
      />

      <div
        className={`animate-ribbon-slow absolute ${
          isAuth
            ? '-top-24 -right-24 w-[760px] h-[520px] rotate-[-12deg] opacity-85 dark:opacity-45'
            : '-top-20 -right-32 w-[920px] h-[680px] lg:w-[1060px] lg:h-[760px] opacity-90 dark:opacity-50'
        }`}
      >
        <svg viewBox="0 0 1000 720" fill="none" className="w-full h-full">
          <defs>
            <linearGradient id={gradA} x1="15%" y1="5%" x2="90%" y2="85%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.18" />
              <stop offset="35%" stopColor="#4f46e5" stopOpacity="0.65" />
              <stop offset="68%" stopColor="#f97316" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#ec4899" stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id={gradB} x1="0%" y1="30%" x2="95%" y2="65%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.15" />
              <stop offset="40%" stopColor="#6366f1" stopOpacity="0.72" />
              <stop offset="75%" stopColor="#f59e0b" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id={gradC} x1="20%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.25" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.55" />
            </linearGradient>
            <filter id={blurId} x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="18" />
            </filter>
          </defs>

          <path
            d="M210,70 C390,150 470,390 670,410 C840,428 920,250 1020,180 L1040,560 C870,630 690,590 540,490 C380,382 260,180 120,120 Z"
            fill={`url(#${gradA})`}
            filter={`url(#${blurId})`}
          />

          <path
            d="M260,30 C440,120 490,340 695,380 C855,412 945,270 1030,190 L1030,450 C880,535 725,525 565,435 C405,345 315,160 175,85 Z"
            fill={`url(#${gradB})`}
          />

          <path
            d="M340,0 C510,95 570,295 765,335 C900,362 965,260 1030,210 L1030,335 C910,410 780,415 635,340 C485,262 415,110 275,25 Z"
            fill={`url(#${gradC})`}
          />
        </svg>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#f6f9fc] via-[#f6f9fc]/75 to-transparent dark:from-[#070d19] dark:via-[#070d19]/75" />
    </div>
  );
}
