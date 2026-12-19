import {StatusBadge} from '../components/ui/DesignSystem';
import {Icon} from '../components/ui/Icon';
import type {IconName} from '../types/navigation';
import {Link} from 'react-router-dom';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {Heading} from './WorkspaceViews';
import {Button} from '../components/ui/Button';

const accounts=(r:WorkspaceReads)=>r.users.managed();
const applications=(r:WorkspaceReads)=>r.applications.pendingReview();
const content=(r:WorkspaceReads)=>r.content.managed?r.content.managed():r.content.published();
const skills:{name:string;icon:IconName;tone:string}[]=[
 {name:'Reading',icon:'book-open',tone:'blue'},{name:'Listening',icon:'headphones',tone:'green'},
 {name:'Writing',icon:'pen-line',tone:'violet'},{name:'Speaking',icon:'mic',tone:'amber'}
];
const statuses:{name:string;icon:IconName;tone:string}[]=[
 {name:'active',icon:'check',tone:'green'},{name:'pending',icon:'clock',tone:'amber'},
 {name:'blocked',icon:'lock',tone:'red'},{name:'muted',icon:'bell',tone:'blue'}
];
export function AdminOverview(){
 const a=useRepositoryQuery(accounts),p=useRepositoryQuery(applications),c=useRepositoryQuery(content);
 const rows=a.state.status==='ready'?a.state.value.data:undefined,apps=p.state.status==='ready'?p.state.value.data:undefined,tests=c.state.status==='ready'?c.state.value.data:undefined;
 const metrics:{label:string;n:number|undefined;icon:IconName;tone:string;to:string}[]=[
  {label:'Students',n:rows?.filter(r=>r.role==='student').length,icon:'users',tone:'blue',to:'/workspace/admin/users'},
  {label:'Teachers',n:rows?.filter(r=>r.role==='teacher').length,icon:'user',tone:'teal',to:'/workspace/admin/teachers'},
  {label:'Pending applications',n:apps?.length,icon:'clock',tone:'amber',to:'/workspace/admin/teachers?status=pending'},
  {label:'Published tests',n:tests?.filter(t=>t.status==='Published').length,icon:'file-check',tone:'green',to:'/workspace/admin/question-bank?status=Published'}
 ];
 const total=rows?.length,counts=[...statuses,...(rows?.some(r=>r.status==='unknown')?[{name:'unknown',icon:'help-circle' as IconName,tone:'gray'}]:[])].map(s=>({...s,n:rows?.filter(r=>r.status===s.name).length}));
 const recent=tests?.filter(t=>t.status!=='Deleted').slice().sort((a,b)=>(b.updatedAt??b.createdAt??0)-(a.updatedAt??a.createdAt??0)).slice(0,5);
 return <section className="bu-admin-overview">
  <Heading intro name="Administration" text="Monitor the community and manage assessment resources."/>
  <div className="bu-admin-metrics-v9">{metrics.map(m=><Link to={m.to} key={m.label} className="card bu-admin-metric-v9" data-tone={m.tone}><span>{m.label}</span><span className="bu-admin-metric-icon"><Icon name={m.icon} size={18}/></span><strong>{m.n??'—'}</strong></Link>)}</div>
  {[a.state,p.state,c.state].some(s=>s.status==='error')&&<div role="alert" className="card">Some information is unavailable. <Button variant="outline" onClick={()=>{void a.refresh();void p.refresh();void c.refresh();}}>Retry</Button></div>}
  <div className="bu-dashboard-split">
   <section className="card bu-admin-panel"><div className="bu-panel-head"><h2>Assessment Overview</h2><Link to="/workspace/admin/question-bank">Question Bank <Icon name="arrow-right" size={15}/></Link></div>
    <div className="bu-admin-overview-tiles">{skills.map(s=>{const n=tests?.filter(t=>t.skill===s.name&&t.status!=='Deleted').length,published=tests?.filter(t=>t.skill===s.name&&t.status==='Published').length;return <Link className="bu-overview-tile" to={'/workspace/admin/question-bank?skill='+s.name} data-tone={s.tone} key={s.name}><span className="bu-tile-title"><span className="bu-tile-icon"><Icon name={s.icon} size={17}/></span>{s.name}</span><strong>{published??'—'} <small>/ {n??'—'}</small></strong></Link>;})}</div>
   </section>
   <section className="card bu-admin-panel"><div className="bu-panel-head"><h2>Account Status</h2><Link to="/workspace/admin/users">Manage users <Icon name="arrow-right" size={15}/></Link></div>
    <div className="bu-status-total"><span className="bu-status-total-icon"><Icon name="users" size={23}/></span><div><strong>{total??'—'} Accounts</strong><small>Total users</small></div></div>
    <div className="bu-account-stack" role="img" aria-label={counts.map(s=>s.name+': '+(s.n??'unavailable')).join(', ')}>{counts.map(s=><span key={s.name} data-tone={s.tone} style={{flex:total&&s.n? s.n:0}}/>)}</div>
    <div className="bu-account-status-list">{counts.map(s=><div key={s.name} data-tone={s.tone}><Icon name={s.icon} size={15}/><span>{s.name}</span><strong>{s.n??'—'}</strong><small>{total===undefined?'—':total&&s.n?Math.round(s.n/total*100)+'%':'0%'}</small></div>)}</div>
   </section>
  </div>
  <div className="bu-dashboard-split">
   <section className="card bu-admin-panel"><div className="bu-panel-head"><h2>Recent assessments</h2><Link to="/workspace/admin/question-bank">View all <Icon name="arrow-right" size={15}/></Link></div>
    {recent?.map(t=><div className="bu-mini-history-item" key={t.id}><div><h3><Link className="bu-record-link" to={'/workspace/admin/question-bank?'+(t.authoringAvailable?'preview='+encodeURIComponent(t.id):'search='+encodeURIComponent(t.id))}>{t.title}</Link></h3><p>{t.skill}</p></div><StatusBadge status={t.status}/></div>)}
    {recent?.length===0&&<p>No assessments yet.</p>}
   </section>
   <section className="card bu-admin-panel"><div className="bu-panel-head"><h2>Volunteer applications</h2><Link to="/workspace/admin/teachers?status=pending">Review queue <Icon name="arrow-right" size={15}/></Link></div>
    <p className="bu-pending-count">{apps?.length??'—'} pending</p>
    {apps?.slice().sort((a,b)=>b.submittedAt-a.submittedAt).map(app=>{const owner='ownerId' in app&&typeof app.ownerId==='string'?rows?.find(u=>u.id===app.ownerId&&u.role==='teacher'):undefined;const target=owner?'/workspace/admin/teachers?status=pending&review='+encodeURIComponent(owner.id):'/workspace/admin/teachers?status=pending';return <div className="bu-review-row" key={app.id}><span className="bu-person-avatar">{(app.first.slice(0,1)+app.last.slice(0,1)).toUpperCase()}</span><div><Link className="bu-record-link" to={target}>{app.first} {app.last}</Link><small>Teacher Applicant{app.submittedAt>86400000?' · '+new Date(app.submittedAt).toLocaleDateString('en-GB'):''}</small></div><Link to={target} className="btn b1 button-size-sm">{owner?'Review':'Review queue'}</Link></div>;})}
    {apps?.length===0&&<p>No applications awaiting review.</p>}
   </section>
  </div>
 </section>;
}
