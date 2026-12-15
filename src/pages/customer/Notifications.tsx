import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Bell, Package } from 'lucide-react';
import { useApp } from '@/app/AppContext';
import { Button, Card, EmptyState, Spinner } from '@/components/ui';
import { askNotificationPermission, canAskNotificationPermission, useNotifications } from '@/features/notifications/NotificationsContext';
import { formatDateTime } from '@/utils/time';
import { cn } from '@/utils/format';

export default function Notifications() {
  const { customer } = useApp();
  const { list, seenAt, markAllSeen } = useNotifications();
  const seenBefore = useRef(seenAt);
  useEffect(() => {
    if (list) markAllSeen();
  }, [list, markAllSeen]);

  return (
    <div className="space-y-4 px-4 pt-4">
      <h1 className="text-[22px] font-extrabold">الإشعارات</h1>
      {canAskNotificationPermission() && (
        <Card className="flex items-center gap-3 p-3">
          <Bell className="size-6 shrink-0 text-brand" />
          <p className="flex-1 text-[13px]">فعّل إشعارات الجهاز لتوصلك حتى لو كنت بصفحة تانية.</p>
          <Button size="sm" onClick={() => askNotificationPermission()}>
            تفعيل
          </Button>
        </Card>
      )}
      {!customer && (
        <p className="text-[13px] text-muted">
          <Link to="/account" className="font-bold text-brand-dark underline">
            سجّل دخول
          </Link>{' '}
          لتوصلك إشعارات بحالة طلباتك.
        </p>
      )}
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<Bell className="size-8" />} title="ما في إشعارات لسا" />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => {
            const fresh = n.createdAt > seenBefore.current;
            const inner = (
              <Card className={cn('flex gap-3 p-3', fresh && 'border-brand bg-brand-50/40')}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">{n.kind === 'order' ? <Package className="size-5" /> : <Bell className="size-5" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{n.title}</p>
                  {n.body && <p className="whitespace-pre-line text-[13px] text-muted">{n.body}</p>}
                  {n.imageUrl && <img src={n.imageUrl} alt="" loading="lazy" className="mt-2 max-h-48 w-full rounded-xl object-cover" />}
                  <p className="mt-1 text-[11px] text-muted">{formatDateTime(n.createdAt)}</p>
                </div>
              </Card>
            );
            return <li key={n.id}>{n.link?.startsWith('/') ? <Link to={n.link}>{inner}</Link> : n.link && /^https?:/.test(n.link) ? <a href={n.link} target="_blank" rel="noopener noreferrer">{inner}</a> : inner}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
