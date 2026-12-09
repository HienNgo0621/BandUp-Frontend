import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import type { AppRole } from '../types/common';
import { AppHeader } from '../components/layout/AppHeader';
import { AppSidebar } from '../components/layout/AppSidebar';
import { MobileNav } from '../components/layout/MobileNav';

export interface AppLayoutProps { role: AppRole }

export function AppLayout({ role }: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location=useLocation();
  const exam=role==='student'&&location.pathname.replace(/\/+$/,'')==='/workspace/student/practice/reading'&&Boolean(new URLSearchParams(location.search).get('attempt'));
  if(exam)return <div className="bu-exam-layout"><main id="main" className="bu-exam-main"><Outlet/></main></div>;
  return <div className={`app-layout bu-v10-shell bu-v10-${role}`}>
    <AppHeader role={role} onOpenMobileNav={()=>setMobileNavOpen(true)}/>
    <div className="app-layout-body">
      {role !== 'student' && <AppSidebar role={role} collapsed={sidebarCollapsed} onToggle={()=>setSidebarCollapsed(v=>!v)}/>}
      <main id="main" className="app-main"><div className="app-main-inner fi"><Outlet/><footer className="app-shell-footer"><span>© 2026 BandUp IELTS Community</span><span>Learning together, one step at a time.</span></footer></div></main>
    </div>
    <MobileNav role={role} open={mobileNavOpen} onClose={()=>setMobileNavOpen(false)}/>
  </div>;
}
