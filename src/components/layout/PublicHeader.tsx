import { BrandMark } from './BrandMark';
import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../../contexts/AuthContext';
import { ROLE_BASE_PATH } from '../../data/navigation';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { PUBLIC_PRACTICE_ITEMS } from '../../data/navigation';
import { Icon } from '../ui/Icon';

function getNavClass(isActive: boolean) { return `tn ${isActive ? 'on' : ''}`; }

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const mobileRef = useRef<HTMLButtonElement>(null);
  const practiceRef = useRef<HTMLButtonElement>(null);
  const practiceWrap = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const user=useContext(AuthContext)?.user;const home=user?ROLE_BASE_PATH[user.role]:'/';
  const closeMenus = () => { setMobileOpen(false); setPracticeOpen(false); };
  useEffect(() => { setMobileOpen(false); setPracticeOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!mobileOpen && !practiceOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      (mobileOpen ? mobileRef.current : practiceRef.current)?.focus();
      setMobileOpen(false); setPracticeOpen(false);
    };
    const outside = (event: MouseEvent) => { if (event.target instanceof Node && !practiceWrap.current?.contains(event.target)) setPracticeOpen(false); };
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', outside);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', outside); };
  }, [mobileOpen, practiceOpen]);
  return <header className="public-header"><div className="public-header-inner">
    <Link to={home} className="brand-lockup" onClick={closeMenus} aria-label="BandUp IELTS home"><BrandMark/><span>BandUp IELTS</span></Link>
    <nav className="public-desktop-nav" aria-label="Main navigation">
      <NavLink to={home} end className={({isActive})=>getNavClass(isActive)} onClick={closeMenus}>Home</NavLink>
      <div className="nav-dropdown-wrap" ref={practiceWrap}>
        <button type="button" ref={practiceRef} className={`tn nav-dropdown-trigger ${practiceOpen ? 'on' : ''}`} aria-expanded={practiceOpen} onClick={()=>{setPracticeOpen(v=>!v);setMobileOpen(false);}}>Practice <Icon name="chevron-down" size={15}/></button>
        {practiceOpen && <div className="nav-dropdown card">{PUBLIC_PRACTICE_ITEMS.map(item=><NavLink key={item.to} to={item.to} className="nav-dropdown-link" onClick={closeMenus}>{item.icon && <Icon name={item.icon} size={17}/>} {item.label}</NavLink>)}</div>}
      </div>
      <NavLink to="/forum" className={({isActive})=>getNavClass(isActive)} onClick={closeMenus}>Forum</NavLink>
      <NavLink to="/about" className={({isActive})=>getNavClass(isActive)} onClick={closeMenus}>About</NavLink>
      <NavLink to="/contact" className={({isActive})=>getNavClass(isActive)} onClick={closeMenus}>Contact</NavLink>
    </nav>
    <div className="public-auth-actions">{user?<Link to={home} className="btn b1" onClick={closeMenus}>My workspace</Link>:<><Link to="/login" className="tn public-login-action" onClick={closeMenus}>Log in</Link><Link to="/signup" className="btn b1" onClick={closeMenus}>Join us</Link></>}</div>
    <button type="button" ref={mobileRef} className="public-mobile-toggle" aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileOpen} onClick={()=>{setMobileOpen(v=>!v);setPracticeOpen(false);}}><Icon name={mobileOpen ? 'x' : 'menu'} size={24}/></button>
  </div>{mobileOpen && <nav className="public-mobile-nav" aria-label="Mobile navigation">
    <NavLink to={home} end className="nav" onClick={closeMenus}>Home</NavLink>
    <p className="mobile-nav-heading">Practice</p>
    {PUBLIC_PRACTICE_ITEMS.map(item=><NavLink key={item.to} to={item.to} className="nav" onClick={closeMenus}>{item.icon && <Icon name={item.icon} size={19}/>} {item.label}</NavLink>)}
    <NavLink to="/forum" className="nav" onClick={closeMenus}>Forum</NavLink>
    <NavLink to="/about" className="nav" onClick={closeMenus}>About</NavLink>
    <NavLink to="/contact" className="nav" onClick={closeMenus}>Contact</NavLink>
    <div className="public-mobile-auth">{user?<Link to={home} className="btn b1" onClick={closeMenus}>My workspace</Link>:<><Link to="/login" className="btn b4" onClick={closeMenus}>Log in</Link><Link to="/signup" className="btn b1" onClick={closeMenus}>Join us</Link></>}</div>
  </nav>}</header>;
}
