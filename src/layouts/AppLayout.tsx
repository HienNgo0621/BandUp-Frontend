import {Outlet,useLocation} from 'react-router-dom';
import type {AppRole} from '../types/common';
import {WorkspaceShell} from '../components/layout/WorkspaceShell';
export interface AppLayoutProps{role:AppRole}
export function AppLayout({role}:AppLayoutProps){const location=useLocation();const exam=role==='student'&&['/workspace/student/practice/reading','/workspace/student/practice/listening'].includes(location.pathname.replace(/\/+$/,''))&&Boolean(new URLSearchParams(location.search).get('attempt'));return exam?<div className="bu-exam-layout"><div className="bu-exam-main"><Outlet/></div></div>:<WorkspaceShell role={role}><Outlet/></WorkspaceShell>;}
