import {Outlet,useLocation} from 'react-router-dom';
import type {AppRole} from '../types/common';
import {WorkspaceShell} from '../components/layout/WorkspaceShell';
export interface AppLayoutProps{role:AppRole}
export function AppLayout({role}:AppLayoutProps){const location=useLocation();const path=location.pathname.replace(/\/+$/,''),params=new URLSearchParams(location.search);const exam=role==='student'&&((['/workspace/student/practice/reading','/workspace/student/practice/listening'].includes(path)&&Boolean(params.get('attempt')))||(['/workspace/student/practice/writing','/workspace/student/practice/speaking'].includes(path)&&Boolean(params.get('exercise'))));return exam?<div className="bu-exam-layout"><div className="bu-exam-main"><Outlet/></div></div>:<WorkspaceShell role={role}><Outlet/></WorkspaceShell>;}
