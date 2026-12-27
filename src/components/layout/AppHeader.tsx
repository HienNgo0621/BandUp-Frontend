import { BrandMark } from './BrandMark';
import {useOptionalRepositoryAccess} from '../../contexts/RepositoryIntegrationContext';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { PUBLIC_PRACTICE_ITEMS, ROLE_BASE_PATH, ROLE_LABELS, ROLE_NAVIGATION } from '../../data/navigation';
import type { AppRole } from '../../types/common';
import { Icon } from '../ui/Icon';
import { useAuth } from '../../hooks/useAuth';
import { NotificationMenu } from './NotificationMenu';
import { AccountAvatar } from '../account/AccountAvatar';

// v10 final shell (lines 1872–1891): icon/avatar header, role menu, Student without sidebar.
// Mock Tests stays in Practice per the owner decision, not the prototype's separate item.
export function AppHeader({ role, onOpenMobileNav }: { role: AppRole; onOpenMobileNav: () => void }) {
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const practiceRef = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const practiceButton = useRef<HTMLButtonElement>(null);
  const base = ROLE_BASE_PATH[role]; const { user, logout } = useAuth(); const navigate = useNavigate();
  const access=useOptionalRepositoryAccess();
  const primary = ROLE_NAVIGATION[role].filter(item => role === 'student' ? ['Home','Forum'].includes(item.label) : role === 'teacher' ? ['Home','Forum','Grading History'].includes(item.label) : ['Home','Forum','Users','Teachers','Moderation','Question Bank'].includes(item.label));
  const accountLinks = role === 'student' ? ROLE_NAVIGATION.student.filter(item => !['Home','Forum','Notifications','About','Contact'].includes(item.label)&&(!access?.apiTransport||item.label!=='Notes')) : [];
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
      if (!practiceRef.current?.contains(event.target)) setPracticeOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (accountOpen) { setAccountOpen(false); accountButton.current?.focus(); }
      else if (practiceOpen) { setPracticeOpen(false); practiceButton.current?.focus(); }
    };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key); };
  }, [accountOpen, practiceOpen]);
  const navClass = ({isActive}: {isActive:boolean}) => `tn ${isActive ? 'on' : ''}`;
  return <header className="app-header"><div className="app-header-inner">
    <button type="button" className="app-mobile-menu-button" onClick={onOpenMobileNav} aria-label="Open workspace navigation"><Icon name="menu" size={23}/></button>
    <Link to={base} className="brand-lockup app-brand" aria-label="BandUp IELTS workspace home"><BrandMark/><span className="app-brand-name">BandUp IELTS</span></Link>
    <nav className="student-desktop-nav" aria-label={`${ROLE_LABELS[role]} navigation`}>
      {role === 'student' ? <><NavLink to={base} end className={navClass}>Home</NavLink><div className="nav-dropdown-wrap" ref={practiceRef}>
        <button ref={practiceButton} type="button" className={`tn nav-dropdown-trigger ${practiceOpen ? 'on' : ''}`} aria-expanded={practiceOpen} onClick={() => {setPracticeOpen(v=>!v);setAccountOpen(false);}}>Practice <Icon name="chevron-down" size={15}/></button>
        {practiceOpen && <div className="nav-dropdown card">{PUBLIC_PRACTICE_ITEMS.map(item=><NavLink key={item.to} to={`${base}${item.to}`} className="nav-dropdown-link" onClick={()=>setPracticeOpen(false)}>{item.icon && <Icon name={item.icon} size={17}/>} {item.label}</NavLink>)}</div>}
      </div><NavLink to={`${base}/forum`} className={navClass}>Forum</NavLink><NavLink to={base+"/about"} className={navClass}>About</NavLink><NavLink to={base+"/contact"} className={navClass}>Contact</NavLink></> : primary.map(item=><NavLink key={item.to} to={item.to} end={item.end} className={navClass}>{item.label}</NavLink>)}
    </nav>
    <div className="app-header-actions">{!access?.apiTransport&&<NotificationMenu role={role} presentation="header"/>}<div className="account-menu-wrap" ref={accountRef}>
      <button ref={accountButton} className="app-user-summary account-menu-trigger" type="button" aria-label="Account menu" aria-expanded={accountOpen} onClick={()=>{setAccountOpen(v=>!v);setPracticeOpen(false);}}><AccountAvatar className="app-user-avatar" name={user?.name || 'Member'} photo={user?.profile?.avatarDataUrl??user?.profile?.avatarUrl}/><Icon name="chevron-down" size={15}/></button>
      {accountOpen && <div className="account-menu card"><div className="bu-v10-account-identity"><strong>{user?.name}</strong><small>{user?.label ?? ROLE_LABELS[role]}</small></div><nav aria-label="Account navigation">
        <NavLink to={`${base}/account`} onClick={()=>setAccountOpen(false)}><Icon name="user" size={17}/> My Account</NavLink>
        {accountLinks.map(item=><NavLink key={item.to} to={item.to} onClick={()=>setAccountOpen(false)}>{item.icon&&<Icon name={item.icon} size={17}/>} {item.label}</NavLink>)}
        <NavLink to={`${base}/help`} onClick={()=>setAccountOpen(false)}><Icon name="help-circle" size={17}/> Help Center</NavLink>
        <button type="button" className="bu-v10-signout" onClick={()=>{setAccountOpen(false);logout();navigate('/');}}><Icon name="log-out" size={17}/> Sign out</button>
      </nav></div>}
    </div></div>
  </div></header>;
}
