import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, ArrowUpRight, Bell, CheckCheck } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { AlertBanner, EmptyState, formatDate, LoadingRows, PageHeader } from '../../components/ui';
import {
  dispatchNotificationRefresh,
  formatRelativeTime,
  resolveNotificationEntityRoute,
} from '../../utils/navigationHelpers';

export function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get(
        `/notifications?filter=${filter}&limit=80`
      );
      setItems(res.data.notifications);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filter]);

  const markRead = async (id) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      dispatchNotificationRefresh();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const markAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      dispatchNotificationRefresh();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const archiveNotification = async (id) => {
    try {
      await apiClient.patch(`/notifications/${id}/archive`);
      setItems((prev) => prev.filter((n) => n.id !== id));
      dispatchNotificationRefresh();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Notification Center"
        title="Notifications"
        subtitle="Real-time alerts covering proposals, automated milestone deadlines, project early-warning risk, supervision meetings, defense schedules, and evaluations."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  filter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                  filter === 'unread'
                    ? 'bg-white dark:bg-slate-900 text-[#0a2540] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} className="btn-secondary text-xs">
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>
        }
      />

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <LoadingRows rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="Updates on your project milestones, risk status, documents, and defense schedule will appear here."
          icon={Bell}
        />
      ) : (
        <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
          {items.map((n) => {
            const targetRoute = user
              ? resolveNotificationEntityRoute(user.role, n.relatedEntityType)
              : '#';
            return (
              <div
                key={n.id}
                className={`px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                  n.isRead
                    ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    : 'bg-indigo-50/50 dark:bg-indigo-950/30 border-l-4 border-l-indigo-600'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span title={formatDate(n.createdAt)} className="font-mono-tabular">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {n.category.replace(/_/g, ' ')}
                    </span>
                    {!n.isRead && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-[11px] font-semibold">
                        Unread
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#0a2540] dark:text-white">{n.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {n.message}
                  </p>
                  {n.relatedEntityType && (
                    <Link
                      to={targetRoute}
                      onClick={() => {
                        if (!n.isRead) markRead(n.id);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <span>Open {n.relatedEntityType.replace(/_/g, ' ')}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Mark as read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => archiveNotification(n.id)}
                    title="Archive notification"
                    aria-label="Archive notification"
                    className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
