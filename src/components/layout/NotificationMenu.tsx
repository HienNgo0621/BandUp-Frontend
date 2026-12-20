import { useEffect, useRef, useState } from 'react';
import { useOptionalRepositoryAccess } from '../../contexts/RepositoryIntegrationContext';
import { useNavigate } from 'react-router-dom';
import { notificationTarget } from '../../services/domain/notificationTarget';
import { useAppData } from '../../hooks/useAppData';
import { useAuth } from '../../hooks/useAuth';
import type { AppRole } from '../../types/common';
import { Icon } from '../ui/Icon';

export function NotificationMenu(
  props: Parameters<typeof LocalNotificationMenu>[0]
) {
  const access = useOptionalRepositoryAccess();
  const [open, setOpen] = useState(false);

  if (!access?.apiTransport) {
    return <LocalNotificationMenu {...props} />;
  }

  const { presentation } = props;

  const triggerClass =
    presentation === 'header'
      ? 'app-header-icon-button notification-trigger'
      : 'nav notification-trigger';

  return (
    <div
      className={`notification-menu-wrap ${
        presentation === 'sidebar'
          ? 'sidebar-notification-wrap'
          : ''
      } ${
        presentation === 'mobile'
          ? 'mobile-notification-wrap'
          : ''
      }`}
    >
      <button
        type="button"
        className={triggerClass}
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <Icon
          name="bell"
          size={presentation === 'header' ? 20 : 19}
        />

        {presentation !== 'header' && (
          <span
            className={
              presentation === 'sidebar'
                ? 'sbl sidebar-link-label'
                : ''
            }
          >
            Notifications
          </span>
        )}
      </button>

      {open && (
        <section
          className="notification-popover card"
          aria-label="Notifications"
        >
          <div className="notification-popover-head">
            <h2>Notifications</h2>
          </div>

          <p className="notification-empty">
            Notifications are not available yet.
          </p>
        </section>
      )}
    </div>
  );
}

function LocalNotificationMenu({ role, presentation, onNavigate }: {
  role: AppRole;
  presentation: 'header' | 'sidebar' | 'mobile';
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const { notifications, markNotificationRead, markAllNotificationsRead, notificationVersion } = useAppData();
  const access = useOptionalRepositoryAccess();
  const [pending, setPending] = useState(false); const [error, setError] = useState('');
  const busy = useRef(false); const active = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const navigate = useNavigate();
  if (!user) return null;
  const visible = notifications.filter((item) => item.recipientId === user.id || item.recipientId === `all:${role}`).sort((a, b) => b.createdAt - a.createdAt);
  const unreadCount = visible.filter((item) => !item.readBy.includes(user.id)).length;
  const targetFor = (route?:string,entityId?:string)=>notificationTarget(role,route,entityId);
  async function saveRead(id?: string, route?: string,entityId?:string) {
    if (!access?.runtimeEnabled || busy.current || notificationVersion === undefined) return;
    busy.current = true; setPending(true); setError('');
    try {
      const write = { expectedRevision: notificationVersion, operationId: crypto.randomUUID() };
      const result = id === undefined ? await access.repositories.notifications.markAllRead(write) : await access.repositories.notifications.markRead(id, write);
      if (!active.current) return;
      if (!result.ok) { setError(result.error.message); return; }
      if (id !== undefined) { setOpen(false); const target = targetFor(route,entityId); if (target) { onNavigate?.(); navigate(target); } }
    } catch { if (active.current) setError('Your notification could not be saved. Please try again.'); }
    finally { busy.current = false; if (active.current) setPending(false); }
  }
  const openNotification = (id: string, route?: string,entityId?:string) => {
    if (access?.runtimeEnabled) { void saveRead(id, route,entityId); return; }
    markNotificationRead(id, user.id);
    setOpen(false);
    const target = targetFor(route,entityId);
    if (target) { onNavigate?.(); navigate(target); }
  };
  const triggerClass = presentation === 'header' ? 'app-header-icon-button notification-trigger' : 'nav notification-trigger';
  return <div className={`notification-menu-wrap ${presentation === 'sidebar' ? 'sidebar-notification-wrap' : ''} ${presentation === 'mobile' ? 'mobile-notification-wrap' : ''}`}>
    <button type="button" className={triggerClass} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <Icon name="bell" size={presentation === 'header' ? 20 : 19} />
      {presentation !== 'header' ? <span className={presentation === 'sidebar' ? 'sbl sidebar-link-label' : ''}>Notifications</span> : null}
      {unreadCount ? <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span> : null}
    </button>
    {open ? <section className="notification-popover card" aria-label="Notifications">
      <div className="notification-popover-head"><div><h2>Notifications</h2><p>{unreadCount} unread · {visible.length} total</p></div><button type="button" className="text-xs font-semibold text-blue-700 hover:underline" disabled={!unreadCount || pending} onClick={() => { if (access?.runtimeEnabled) void saveRead(); else markAllNotificationsRead(user.id, role); }}>Mark all as read</button></div>
      {error && <p role="alert">{error}</p>}
      <div className="notification-popover-list">{visible.length ? visible.map((item) => {
        const isRead = item.readBy.includes(user.id);
        return <button key={item.id} type="button" disabled={pending} className={`notification-item ${isRead ? 'is-read' : 'is-unread'}`} onClick={() => openNotification(item.id, item.relatedRoute,item.relatedEntityId)}>
          <span className="notification-status-dot" aria-label={isRead ? 'Read' : 'Unread'} />
          <span className="notification-item-copy"><span>{item.content}</span><time dateTime={new Date(item.createdAt).toISOString()}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(item.createdAt)}</time></span>
          {targetFor(item.relatedRoute,item.relatedEntityId) ? <Icon name="arrow-right" size={16} /> : null}
        </button>;
      }) : <p className="notification-empty">You are all caught up.</p>}</div>
    </section> : null}
  </div>;
}
