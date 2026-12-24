import React from 'react';

export function AmbientScene({ subtle = false }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {/* Subtle perspective grid */}
      <div
        className={`absolute inset-0 bg-grid-academic ${
          subtle ? 'opacity-35 dark:opacity-45' : 'opacity-45 dark:opacity-55'
        }`}
      />

      {/* Ambient radial lighting orbs */}
      <div
        className="absolute -top-40 -left-32 w-[540px] h-[540px] rounded-full blur-3xl bg-[#229ae6]/[0.09] dark:bg-[#229ae6]/[0.12]"
      />
      <div
        className="absolute top-16 -right-40 w-[480px] h-[480px] rounded-full blur-3xl bg-[#1f4e78]/[0.07] dark:bg-[#1a6fb3]/[0.11]"
      />
      <div
        className="hidden lg:block absolute -bottom-48 left-1/3 w-[520px] h-[520px] rounded-full blur-3xl bg-[#0e8ac9]/[0.05] dark:bg-[#38bdf8]/[0.07]"
      />

      {/* Restrained geometric wireframe ring in top-right empty space */}
      <svg
        viewBox="0 0 320 320"
        fill="none"
        className="hidden xl:block absolute top-24 right-8 w-64 h-64 opacity-25 dark:opacity-20"
      >
        <circle
          cx="160"
          cy="160"
          r="118"
          stroke="currentColor"
          strokeDasharray="4 8"
          className="text-[#229ae6]"
        />
        <ellipse
          cx="160"
          cy="160"
          rx="142"
          ry="48"
          transform="rotate(-24 160 160)"
          stroke="currentColor"
          className="text-[#38bdf8]/75"
        />
        <ellipse
          cx="160"
          cy="160"
          rx="132"
          ry="44"
          transform="rotate(28 160 160)"
          stroke="currentColor"
          className="text-[#1f4e78]/65 dark:text-[#29a8f0]/65"
        />
      </svg>
    </div>
  );
}
