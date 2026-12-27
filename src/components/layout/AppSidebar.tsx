import { BrandMark } from './BrandMark';
import {useOptionalRepositoryAccess} from '../../contexts/RepositoryIntegrationContext';
import { NavLink, useNavigate } from 'react-router-dom';
import { ROLE_BASE_PATH, ROLE_NAVIGATION } from '../../data/navigation';
import type { AppRole } from '../../types/common';
import { Icon } from '../ui/Icon';
import { useAuth } from '../../hooks/useAuth';
const groups:Record<'teacher'|'admin',{label:string;items:string[]}[]>= {
 admin:[
  {label:'Workspace',items:['Home']},
  {label:'People',items:['Users','Teachers']},
  {label:'Assessment',items:['Question Bank']},
  {label:'Community',items:['Forum','Moderation']},
  {label:'Updates',items:['Notifications']}
 ],
 teacher:[
  {label:'Workspace',items:['Home']},
  {label:'Community',items:['Forum']},
  {label:'Teaching',items:['Grading History']},
  {label:'Updates',items:['Notifications']}
 ]
};
export function AppSidebar({ role, collapsed, onToggle }: { role: AppRole; collapsed: boolean; onToggle: () => void }) {
 const {user,logout}=useAuth();const navigate=useNavigate();const access=useOptionalRepositoryAccess();if(role==='student')return null;
 const nav=ROLE_NAVIGATION[role].filter(i=>!access?.apiTransport||!['Notifications','Moderation'].includes(i.label)&&!i.to.endsWith('/help-management'));
 const assigned=new Set(groups[role].flatMap(g=>g.items));
 const sections=[...groups[role],{label:'Other',items:nav.filter(i=>!assigned.has(i.label)).map(i=>i.label)}].map(g=>({...g,items:g.items.filter(label=>nav.some(i=>i.label===label))})).filter(g=>g.items.length);
 const roleTitle=role==='admin'?'Administrator':'Teacher';
 
 return <aside className={`sb app-sidebar bu-sidebar-compact ${collapsed?'sbc':''}`} aria-label="Workspace sidebar">
   <div className="bu-sidebar-brand" aria-hidden="true"><BrandMark/>{!collapsed&&<strong>BandUp IELTS</strong>}</div><button type="button" className="sbt sidebar-collapse-button" onClick={onToggle} aria-expanded={!collapsed} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'}>
     <span className="sbl sidebar-menu-label">{roleTitle}</span>
     <Icon name="chevron-left" size={17} className={collapsed?'sidebar-collapse-icon is-collapsed':'sidebar-collapse-icon'}/>
   </button>
   <nav className="sidebar-nav" aria-label={`${roleTitle} navigation`}>
     {sections.map(group=><div className="bu-sidebar-group" key={group.label}>{!collapsed&&<span className="bu-sidebar-caption">{group.label}</span>}{group.items.map(label=>{
       const item=nav.find(i=>i.label===label);if(!item)return null;
       return <NavLink key={item.to} to={item.to} end={item.end} className={({isActive})=>`nav ${isActive?'on':''}`} aria-label={label} title={collapsed?label:undefined}>{item.icon&&<Icon name={item.icon} size={17}/>}<span className="sbl sidebar-link-label">{label}</span></NavLink>;
     })}</div>)}
   </nav>
   <div className="sidebar-bottom">
     {!collapsed&&<div className="bu-sidebar-user"><strong>{user?.name}</strong></div>}
     <NavLink to={`${ROLE_BASE_PATH[role]}/account`} className="nav" aria-label="My Account" title={collapsed?'My Account':undefined}><Icon name="user" size={17}/><span className="sbl sidebar-link-label">My Account</span></NavLink>
     {role==='teacher'&&<NavLink to={`${ROLE_BASE_PATH[role]}/help`} className="nav" aria-label="Help & support" title={collapsed?'Help & support':undefined}><Icon name="help-circle" size={17}/><span className="sbl sidebar-link-label">Help & support</span></NavLink>}
     <button type="button" className="nav" aria-label="Sign out" title={collapsed?'Sign out':undefined} onClick={()=>{logout();navigate('/');}}><Icon name="log-out" size={17}/><span className="sbl sidebar-link-label">Sign out</span></button>
   </div>
 </aside>;
}
