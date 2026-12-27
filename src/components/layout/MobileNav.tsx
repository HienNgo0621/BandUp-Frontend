import { BrandMark } from './BrandMark';
import {useOptionalRepositoryAccess} from '../../contexts/RepositoryIntegrationContext';
import { useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { PUBLIC_PRACTICE_ITEMS, ROLE_BASE_PATH, ROLE_LABELS, ROLE_NAVIGATION } from '../../data/navigation';
import type { AppRole } from '../../types/common';
import { Icon } from '../ui/Icon';
import { NotificationMenu } from './NotificationMenu';
import { useAuth } from '../../hooks/useAuth';

export interface MobileNavProps {
  role: AppRole;
  open: boolean;
  onClose: () => void;
}

export function MobileNav({ role, open, onClose }: MobileNavProps) {
  const { logout } = useAuth();const access=useOptionalRepositoryAccess();const nav=ROLE_NAVIGATION[role].filter(i=>!access?.apiTransport||!['Notes','Notifications','Moderation'].includes(i.label)&&!i.to.endsWith('/help-management'));
  const navigate = useNavigate();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const panel = panelRef.current;
    panel?.querySelector<HTMLButtonElement>('.modal-close')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return; }
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')).filter(el => el.getClientRects().length > 0);
      if (!items.length) { event.preventDefault(); panel.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      if (!panel.contains(document.activeElement) || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault(); (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [open]);
  if (!open) return null;

  return (
    <div className="mobile-nav-layer">
      <button type="button" tabIndex={-1} className="mobile-nav-backdrop" onClick={onClose} aria-label="Close navigation" />
      <aside ref={panelRef} role="dialog" aria-modal="true" tabIndex={-1} className="mobile-nav-panel" aria-label={`${ROLE_LABELS[role]} mobile navigation`}>
        <div className="mobile-nav-heading-row">
          <NavLink to={ROLE_BASE_PATH[role]} className="brand-lockup" onClick={onClose}>
            <BrandMark/>
            <span>BandUp IELTS</span>
          </NavLink>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close navigation">
            <Icon name="x" />
          </button>
        </div>
        <nav className="mobile-app-nav">
          {role === 'student' ? (
            <>
              {nav.slice(0, 1).map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} onClick={onClose}>
                  {item.icon ? <Icon name={item.icon} size={19} /> : null}
                  <span>{item.label}</span>
                </NavLink>
              ))}
              <p className="mobile-nav-heading">Practice</p>
              {PUBLIC_PRACTICE_ITEMS.map((item) => (
                <NavLink key={item.to} to={`${ROLE_BASE_PATH.student}${item.to}`} className="nav" onClick={onClose}>
                  {item.icon ? <Icon name={item.icon} size={19} /> : null}
                  <span>{item.label}</span>
                </NavLink>
              ))}
              {nav.slice(1).map((item) => item.label === 'Notifications' ? <NotificationMenu key={item.to} role={role} presentation="mobile" onNavigate={onClose} /> : (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav ${isActive ? 'on' : ''}`} onClick={onClose}>
                  {item.icon ? <Icon name={item.icon} size={19} /> : null}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </>
          ) : nav.map((item) => item.label === 'Notifications' ? <NotificationMenu key={item.to} role={role} presentation="mobile" onNavigate={onClose} /> : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav ${isActive ? 'on' : ''}`}
              onClick={onClose}
            >
              {item.icon ? <Icon name={item.icon} size={19} /> : null}
              <span>{item.label}</span>
            </NavLink>
          ))}
          <NavLink to={ROLE_BASE_PATH[role]+"/account"} className="nav" onClick={onClose}>My Account</NavLink>
          <NavLink to={ROLE_BASE_PATH[role]+"/help"} className="nav" onClick={onClose}>Help Center</NavLink>
        </nav>
        <button type="button" className="nav mobile-nav-signout" onClick={() => { logout(); onClose(); navigate('/'); }}><Icon name="log-out" size={19} /><span>Sign out</span></button>
      </aside>
    </div>
  );
}
