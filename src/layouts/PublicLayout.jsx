import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/navigation/Navbar';
import { Footer } from '../components/navigation/Footer';
import { AmbientScene } from '../components/3d/AmbientScene';
import { CursorSpotlight, ScrollProgressBar } from '../components/motion/Primitives';
import { PageLoader } from '../components/motion/PageLoader';

export function PublicLayout() {
  return (
    <div className="relative min-h-screen flex flex-col bg-[#f3f7fb] dark:bg-[#081321] text-[#0f2537] dark:text-[#f8fafc]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[130] focus:rounded-[0.875rem] focus:bg-[#1f4e78] focus:px-4 focus:py-2 focus:text-sm focus:text-white focus:border focus:border-[#38bdf8]"
      >
        Skip to content
      </a>
      <PageLoader />
      <ScrollProgressBar />
      <AmbientScene subtle />
      <CursorSpotlight />
      <Navbar />
      <main id="main-content" className="relative z-10 flex-1">
        <Outlet />
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
