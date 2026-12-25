import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Check, CheckCheck, ArrowUpRight, Sparkles } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import {
  dispatchNotificationRefresh,
  formatRelativeTime,
  resolveNotificationEntityRoute,
} from '../../utils/navigationHelpers';

export function NotificationBellPopover({
  notificationPagePath,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef(null);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const res = await apiClient.get('/notifications?limit=12');
      const list = res.data.notifications ?? [];
      setItems(list);
      setUnreadCount(res.data.unreadCount ?? list.filter((n) => !n.isRead).length);
    } catch {
      // Ignore transient bell poll errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    const handler = () => loadNotifications();
    window.addEventListener('dbu:notifications-updated', handler);
    return () => window.removeEventListener('dbu:notifications-updated', handler);
  }, [user]);

  useEffect(() => {
    if (!open) return;
    loadNotifications();
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const markRead = async (n, navigateToEntity = false) => {
    if (!n.isRead) {
      try {
        await apiClient.patch(`/notifications/${n.id}/read`);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
        dispatchNotificationRefresh();
      } catch {
        // Ignore
      }
    }
    if (navigateToEntity && user) {
      setOpen(false);
      navigate(resolveNotificationEntityRoute(user.role, n.relatedEntityType));
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
      dispatchNotificationRefresh();
    } catch {
      // Ignore
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#11173b] hover:bg-[#1b2458] dark:bg-[#182252] dark:hover:bg-[#222f6b] border border-white/10 text-white shadow-[0_4px_12px_rgba(8,13,40,0.28)] transition-all"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0f172a] text-white font-mono-tabular text-[10px] font-bold">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notification Center"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="glass-panel absolute right-0 mt-2 w-[340px] sm:w-[390px] max-w-[92vw] rounded-2xl overflow-hidden z-50"
          >
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0a2540] dark:text-white">
                  Notification Center
                </span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#e8f4fc] dark:bg-sky-950 text-[#0b639c] dark:text-[#38bdf8] font-mono-tabular text-[10px] font-semibold">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && items.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading notifications...
                </div>
              ) : items.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <Sparkles className="w-5 h-5 text-slate-400 mx-auto" aria-hidden="true" />
                  <div className="text-xs font-semibold text-[#0a2540] dark:text-white">
                    You are all caught up
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Deadline alerts and workflow updates will appear here.
                  </p>
                </div>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                      n.isRead
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        : 'bg-[#e8f4fc]/55 dark:bg-sky-950/30 hover:bg-[#e8f4fc] dark:hover:bg-sky-950/45'
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        n.isRead ? 'bg-slate-300 dark:bg-slate-700' : 'bg-[#229ae6] dark:bg-[#38bdf8]'
                      }`}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => markRead(n, true)}
                      className="flex-1 min-w-0 text-left group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0a2540] dark:text-white group-hover:text-[#0b639c] dark:group-hover:text-[#38bdf8] truncate">
                          {n.title}
                        </span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {n.message}
                      </p>
                      <div className="mt-1 text-[10px] font-mono-tabular text-slate-400">
                        {formatRelativeTime(n.createdAt)} · {n.category.replace(/_/g, ' ')}
                      </div>
                    </button>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markRead(n, false)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="p-1 text-slate-400 hover:text-[#0b639c] dark:hover:text-[#38bdf8] rounded-md hover:bg-white dark:hover:bg-slate-800 shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-center">
              <Link
                to={notificationPagePath}
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                Open Full Notification Center →
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
