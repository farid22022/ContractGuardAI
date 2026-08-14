'use client';

import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications
} from '@/hooks/use-activity';
import { formatDate } from '@/lib/utils';
import { Notification } from '@/types';

export function NotificationDropdown() {
  const { data: notifications = [] } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const [open, setOpen] = useState(false);
  const unread = useMemo(() => notifications.filter((item) => !item.read).length, [notifications]);

  return (
    <div className="relative">
      <button
        type="button"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-paper text-ink transition hover:border-accent hover:bg-brand-orange-soft hover:text-accent"
        onClick={() => setOpen((value) => !value)}
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-danger px-1.5 text-xs font-semibold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-[1.25rem] border border-line bg-paper shadow-premium">
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
            <h2 className="text-sm font-semibold text-ink">Notifications</h2>
            <Button
              variant="ghost"
              className="min-h-8 px-2 py-1 text-xs"
              icon={<CheckCheck className="h-4 w-4" aria-hidden />}
              onClick={() => markAll.mutate()}
              disabled={unread === 0 || markAll.isPending}
            >
              Read all
            </Button>
          </div>
          <div className="max-h-96 overflow-auto">
            {notifications.length > 0 ? (
              notifications.slice(0, 10).map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onRead={() => markRead.mutate(notification.id)}
                />
              ))
            ) : (
              <div className="px-4 py-8 text-sm text-muted">No notifications yet.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NotificationItem({ notification, onRead }: { notification: Notification; onRead: () => void }) {
  const href = hrefFor(notification);
  const content = (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">{notification.title}</span>
        {!notification.read && <StatusBadge tone="blue">NEW</StatusBadge>}
      </div>
      <p className="text-muted">{notification.message}</p>
      <span className="text-xs text-muted">{formatDate(notification.createdAt)}</span>
    </div>
  );

  return (
    <div className="border-b border-line px-4 py-3 text-sm last:border-b-0">
      {href ? (
        <Link href={href} className="block hover:text-accent" onClick={onRead}>
          {content}
        </Link>
      ) : (
        <button type="button" className="block w-full text-left" onClick={onRead}>
          {content}
        </button>
      )}
    </div>
  );
}

function hrefFor(notification: Notification) {
  if (!notification.resourceId || !notification.resourceType) {
    return null;
  }
  if (notification.resourceType === 'GitHubAnalysis') {
    return `/analyses/${notification.resourceId}`;
  }
  if (notification.resourceType === 'RepairProposal') {
    return `/repair-proposals/${notification.resourceId}`;
  }
  if (notification.resourceType === 'RepairRun') {
    return `/repair-runs/${notification.resourceId}`;
  }
  if (notification.resourceType === 'GitHubPullRequest') {
    return `/pull-requests/${notification.resourceId}`;
  }
  return null;
}
