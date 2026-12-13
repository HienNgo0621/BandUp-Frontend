import type {ReactNode,TableHTMLAttributes} from 'react';
import {Card} from './Card';
export type StatTone='info'|'success'|'warning'|'neutral'|'danger';
export function StatCard({label,value,tone='info',detail}:{label:string;value:ReactNode;tone?:StatTone;detail?:ReactNode}){
 return <Card className="ds-stat" data-tone={tone}><div><span>{label}</span><span className="ds-stat-dot" aria-hidden="true"/></div><strong>{value}</strong>{detail&&<small>{detail}</small>}</Card>;
}
export function StatusBadge({status}:{status:string}){
 const key=status.trim().toLowerCase().replaceAll('_',' ');
 const tone=['published','active','completed','correct','approved','resolved'].includes(key)?'success':['draft','pending','in progress','awaiting review'].includes(key)?'warning':['blocked','deleted','incorrect','rejected'].includes(key)?'danger':'neutral';
 return <span className="ds-status" data-tone={tone}>{status.replaceAll('_',' ')}</span>;
}
export function PageHeader({title,description,action,showDescription=false,compact=true}:{title:string;description?:string;action?:ReactNode;showDescription?:boolean;compact?:boolean}){
 return <div className={`workspace-heading ds-page-header${compact?' workspace-heading-compact':''}`}><div><h1>{title}</h1>{description&&<p className={showDescription?undefined:'sr-only'}>{description}</p>}</div>{action}</div>;
}
export function DataTable({className='',children,...props}:TableHTMLAttributes<HTMLTableElement>){return <div className="ds-table-scroll"><table className={`bu-workspace-table ds-table ${className}`} {...props}>{children}</table></div>;}
