import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, Circle } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AppNotification } from '../../lib/types';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui';

interface NotificationsData {
  items: AppNotification[];
  unreadCount: number;
}

export function NotificationsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: async () => (await api.get<NotificationsData>('/notifications/my', { limit: 50 })).data,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  const markRead = useMutation({
    mutationFn: async (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: invalidate,
  });

  const markAll = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: invalidate,
  });

  const items = query.data?.items ?? [];
  const unread = query.data?.unreadCount ?? 0;

  return (
    <div className="bg-ivory">
      <section className="bg-navy-900 py-12 text-white">
        <div className="section flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-gold">{t('account.eyebrow')}</p>
            <h1 className="mt-2 font-serif text-4xl">{t('account.notifications')}</h1>
            <p className="mt-2 text-sm text-white/70">{unread > 0 ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}.` : 'You are all caught up.'}</p>
          </div>
          {unread > 0 && (
            <button type="button" className="btn-gold" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
              <CheckCheck className="h-4 w-4" /> Mark all as read
            </button>
          )}
        </div>
      </section>

      <section className="section max-w-3xl py-10">
        {query.isLoading ? (
          <PageLoader />
        ) : query.isError ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title={t('account.noNotifications')} description="Booking updates, payment receipts and special offers will appear here." />
        ) : (
          <ul className="space-y-3">
            {items.map((notification) => (
              <li
                key={notification.id}
                className={`rounded-2xl border p-5 transition ${notification.isRead ? 'border-navy-100 bg-white' : 'border-gold-200 bg-gold-50/50 shadow-card'}`}
              >
                <div className="flex items-start gap-3.5">
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${notification.isRead ? 'bg-navy-50 text-navy-400' : 'bg-gold-100 text-gold-700'}`}>
                    {notification.isRead ? <Bell className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className={`text-sm ${notification.isRead ? 'font-medium text-navy-800' : 'font-semibold text-navy-900'}`}>{notification.title}</p>
                      <span className="text-xs text-navy-400">{formatDateTime(notification.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-navy-600">{notification.message}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                      {notification.link && (
                        <Link
                          to={notification.link}
                          className="link font-medium"
                          onClick={() => {
                            if (!notification.isRead) markRead.mutate(notification.id);
                          }}
                        >
                          View details →
                        </Link>
                      )}
                      {!notification.isRead && (
                        <button type="button" className="inline-flex items-center gap-1 text-navy-400 hover:text-gold-700" onClick={() => markRead.mutate(notification.id)}>
                          <Circle className="h-2 w-2 fill-current" /> Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
