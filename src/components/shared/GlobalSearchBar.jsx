import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GraduationCap,
  Search,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';

const ENTITY_TYPES = [
  { id: 'ALL', label: 'Category', pillLabel: 'All' },
  { id: 'PROJECTS', label: 'Projects', pillLabel: 'Projects' },
  { id: 'STUDENTS', label: 'Students', pillLabel: 'Students' },
  { id: 'ADVISORS', label: 'Supervisors', pillLabel: 'Supervisors' },
  { id: 'TEAMS', label: 'Teams', pillLabel: 'Teams' },
  { id: 'MILESTONES', label: 'Milestones', pillLabel: 'Milestones' },
  { id: 'DOCUMENTS', label: 'Documents', pillLabel: 'Documents' },
  { id: 'DEFENSES', label: 'Defenses', pillLabel: 'Defenses' },
];

const ENTITY_ICON = {
  PROJECTS: FolderKanban,
  STUDENTS: GraduationCap,
  ADVISORS: UserCheck,
  TEAMS: Users,
  MILESTONES: Target,
  DOCUMENTS: BookOpen,
  MEETINGS: Calendar,
  DEFENSES: ShieldCheck,
};

export function GlobalSearchBar() {
  const navigate = useNavigate();
  const [resultsOpen, setResultsOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setResultsOpen(true);
      } else if (e.key === 'Escape') {
        setResultsOpen(false);
        setCategoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setResultsOpen(false);
        setCategoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!resultsOpen || trimmed.length === 0) {
      setData(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await apiClient.get('/search', {
          params: { q: trimmed, type: typeFilter, page, limit: 8 },
        });
        if (!cancelled) {
          setData(res.data);
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, typeFilter, page, resultsOpen]);

  const results = data?.results ?? [];
  const selectedCategoryLabel =
    ENTITY_TYPES.find((t) => t.id === typeFilter)?.label ?? 'Category';

  const handleSelect = (item) => {
    setResultsOpen(false);
    setCategoryOpen(false);
    navigate(item.route);
  };

  const handleKeyNav = (e) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 max-w-lg">
      {/* Connected [ 🔍 Search | Category v ] Bar matching Boardash header */}
      <div className="flex items-stretch h-10 rounded-xl overflow-visible shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="relative flex-1 flex items-center bg-white/95 dark:bg-[#0e1f34] border border-r-0 border-white/60 dark:border-sky-800/70 rounded-l-xl focus-within:border-[#1f4e78] focus-within:bg-white dark:focus-within:bg-[#091524] transition-colors">
          <Search
            className="w-4 h-4 text-slate-400 ml-3.5 shrink-0 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onFocus={() => setResultsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setResultsOpen(true);
            }}
            onKeyDown={handleKeyNav}
            aria-label="Global workspace search"
            placeholder="Search projects, students, supervisors..."
            className="w-full h-full bg-transparent! border-0! shadow-none! px-3 text-xs sm:text-[13px] text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setData(null);
              }}
              aria-label="Clear search query"
              className="p-1 mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Connected Blue Category Selector */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setCategoryOpen((v) => !v)}
            aria-expanded={categoryOpen}
            aria-haspopup="listbox"
            className="h-full px-3.5 sm:px-4 rounded-r-xl bg-[#1f4e78] hover:bg-[#163a5a] dark:bg-[#229ae6] dark:hover:bg-[#1d8ce0] border border-white/25 dark:border-sky-400/30 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
          >
            <span>{selectedCategoryLabel}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${categoryOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence>
            {categoryOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                role="listbox"
                aria-label="Search category filter"
                className="glass-panel absolute right-0 mt-1.5 w-44 rounded-xl py-1.5 z-50"
              >
                {ENTITY_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="option"
                    aria-selected={typeFilter === t.id}
                    onClick={() => {
                      setTypeFilter(t.id);
                      setPage(1);
                      setCategoryOpen(false);
                      if (query.trim().length > 0) setResultsOpen(true);
                    }}
                    className={`w-full px-3.5 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors ${
                      typeFilter === t.id
                        ? 'bg-[#e8f4fc] dark:bg-sky-950/50 text-[#0b639c] dark:text-[#38bdf8] font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>{t.id === 'ALL' ? 'All Categories' : t.label}</span>
                    {data?.groupedCounts?.[t.id] ? (
                      <span className="font-mono-tabular text-[10px] text-slate-400">
                        {data.groupedCounts[t.id]}
                      </span>
                    ) : null}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Live Search Results Popover */}
      <AnimatePresence>
        {resultsOpen && query.trim().length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="glass-panel absolute left-0 right-0 mt-2 rounded-xl overflow-hidden z-50"
          >
            <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto bg-slate-50/70 dark:bg-slate-900/50">
              {ENTITY_TYPES.map((t) => {
                const count =
                  t.id === 'ALL'
                    ? Object.values(data?.groupedCounts ?? {}).reduce((a, b) => a + b, 0)
                    : data?.groupedCounts?.[t.id] ?? 0;
                const active = typeFilter === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTypeFilter(t.id);
                      setPage(1);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#229ae6] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.pillLabel}
                    {count > 0 && (
                      <span className={`ml-1 font-mono-tabular ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && results.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Searching authorized records...
                </div>
              ) : results.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No authorized records match "{query}".
                </div>
              ) : (
                results.map((item, idx) => {
                  const Icon = ENTITY_ICON[item.entityType] ?? FolderKanban;
                  const isFocused = idx === activeIndex;
                  return (
                    <button
                      key={`${item.entityType}-${item.id}`}
                      type="button"
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full px-4 py-3 flex items-start gap-3 text-left transition-colors ${
                        isFocused
                          ? 'bg-blue-50/70 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-full bg-[#e8f4fc] dark:bg-slate-800 text-[#0b639c] dark:text-[#38bdf8] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-600 dark:text-slate-300">
                            {item.entityType}
                          </span>
                          <span className="font-mono-tabular font-semibold text-[#0b639c] dark:text-[#38bdf8]">
                            {item.codeOrIdentifier}
                          </span>
                        </div>
                        <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-800 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {data && data.pagination.totalPages > 1 && (
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono-tabular">
                  Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={data.pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-secondary px-2 py-1 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={data.pagination.page >= data.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn-secondary px-2 py-1 text-xs disabled:opacity-40"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
