import {LoadingIndicator} from '../components/ui/LoadingIndicator';
import {AdminAccountDetails} from './AdminAccountDetails';
import {CompactSelect} from '../components/ui/CompactSelect';
import {IconAction} from '../components/ui/IconAction';
import {Icon} from '../components/ui/Icon';
import {Modal} from '../components/ui/Modal';
import {StatusBadge,StatCard} from '../components/ui/DesignSystem';
import { useEffect,useState } from 'react';
import {useSearchParams} from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import { useRepositoryMutation } from '../hooks/useRepositoryMutation';
import { failure, type AccountView, type Commit, type DomainError } from '../services/domain/contracts';
import { useDevelopmentApplications } from '../runtime/DevelopmentApplicationContext';
import { isDevelopmentApplication } from '../runtime/developmentApplications';
import {validateEvidence} from '../services/auth/applicationDraft';
import { ApplicationEvidence } from '../components/auth/ApplicationEvidence';
import type { VolunteerApplication } from '../types/application';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import { Empty, Heading } from './WorkspaceViews';

const accounts = (r: WorkspaceReads) => r.users.managed();
const applications = (r: WorkspaceReads) => r.applications.pendingReview();
const allApplications=(r:WorkspaceReads)=>r.applications.managed?.()??r.applications.pendingReview();
function Feedback({ pending, saved, error, retry, reload }: {
  pending: boolean; saved: boolean; error: DomainError | null; retry: () => void; reload: () => void;
}) {
  return <>
    {pending && <p role="status">Saving your changes…</p>}
    {saved && <p role="status">Your changes have been saved.</p>}
    {error && <Card><p role="alert">{error.code === 'conflict' ? 'Your saved data has changed. Reload before trying again.' : error.message}</p>
      <div className="workspace-actions">{error.retryable && error.code !== 'conflict' && <Button disabled={pending} variant="outline" onClick={retry}>Retry save</Button>}
        <Button disabled={pending} variant="outline" onClick={reload}>Reload saved data</Button></div></Card>}
  </>;
}
export function RepositoryAccounts({ teachers }: { teachers: boolean }) {
  const [params,setParams]=useSearchParams();const [search,setSearch]=useState('');const [statusFilter,setStatusFilter]=useState(teachers&&params.get('status')==='pending'?'pending':'all'),[sort,setSort]=useState('name'),[selected,setSelected]=useState<string|null>(null),[confirm,setConfirm]=useState<AccountView|null>(null);
  const access = useRepositoryAccess(); const q = useRepositoryQuery(accounts);
  type Intent = { id: string; status: 'active' | 'blocked'; base: Revisioned<AccountView[]> };
  const mutation = useRepositoryMutation<Intent, AccountView>((intent, operationId) => access.repositories.users.setStatus(intent.id, intent.status,
    { expectedRevision: intent.base.revision, operationId }), (commit, intent) => q.acceptCommit({
      revision: commit.revision, data: intent.base.data.map((a) => a.id === commit.value.id ? commit.value : a),
    }));
  const allRows=q.state.status==='ready'?q.state.value.data.filter(a=>a.role===(teachers?'teacher':'student')):[];
  const reviewId=teachers?params.get('review'):null;
  useEffect(()=>{if(q.state.status!=='ready'||!reviewId)return;if(q.state.value.data.some(a=>a.id===reviewId&&a.role==='teacher'))setSelected(reviewId);},[reviewId,q.state.status]);
  const closeDetails=()=>{setSelected(null);if(reviewId){const next=new URLSearchParams(params);next.delete('review');setParams(next,{replace:true});}};
  const rows=allRows.filter(a=>(statusFilter==='all'||a.status===statusFilter)&&`${a.name} ${a.email??''}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>sort==='newest'?(b.createdAt??b.profile?.joinedAt??0)-(a.createdAt??a.profile?.joinedAt??0):a.name.localeCompare(b.name));
  const applyStatus=(account:AccountView)=>{if(q.state.status==='ready')void mutation.run({id:account.id,status:account.status==='blocked'?'active':'blocked',base:q.state.value});};
  return <><Heading name={teachers ? 'Teacher Management' : 'User Management'} text={teachers?"Review teacher profiles, applications, certificates and manage access.":"Review account status and manage access."}/>
    {reviewId&&q.state.status==='ready'&&!allRows.some(a=>a.id===reviewId)&&<p role="status">This teacher account is unavailable.</p>}
    <Feedback {...mutation} retry={() => { if (mutation.intent) void mutation.run(mutation.intent); }} reload={() => { mutation.clear(); void q.refresh(); }}/>
    {q.state.status==='ready'&&<div className="bu-people-stats">{[{label:teachers?'Total teachers':'Total learners',value:allRows.length,tone:'neutral'},{label:'Active',value:allRows.filter(a=>a.status==='active').length,tone:'success'},{label:'Pending',value:allRows.filter(a=>a.status==='pending').length,tone:'warning'},{label:'Blocked',value:allRows.filter(a=>a.status==='blocked').length,tone:'danger'}].map(m=><StatCard key={m.label} label={m.label} value={m.value} tone={m.tone as 'neutral'|'success'|'warning'|'danger'}/>)}</div>}
    {q.state.status==='ready'&&<div className="card bu-history-filter bu-people-filter"><label>Search accounts<input className="inp" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name or email"/></label><label>Status<CompactSelect className="inp" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All statuses</option>{[...new Set(allRows.map(a=>a.status))].sort().map(s=><option value={s} key={s}>{s}</option>)}</CompactSelect></label><label>Sort by<CompactSelect className="inp" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Name A–Z</option><option value="newest">Newest</option></CompactSelect></label></div>}
    {q.state.status === 'loading' ? <LoadingIndicator label="Loading accounts…"/> : q.state.status === 'error' ? <Card><p role="alert">{q.state.error.message}</p>
      <Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : rows.length ? <div className="card bu-account-table"><div className="bu-workspace-table-scroll"><table className="bu-workspace-table"><thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Joined</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{rows.map((account)=><tr key={account.id}><td><div className="bu-person-title"><span className="bu-person-avatar">{account.name.slice(0,2).toUpperCase()}</span><div><h2><button type="button" className="bu-record-link" onClick={()=>setSelected(account.id)}>{account.name}{account.verified&&<span title="Verified teacher" aria-label="Verified teacher"> ✓</span>}</button></h2><p>{account.email??account.id}</p></div></div>
        {account.status === 'pending' && <small>Pending accounts require application review.</small>}
        {!['active', 'blocked', 'pending'].includes(account.status) && <small>This status change is unavailable.</small>}</td><td>{account.role==='teacher'?'Teacher':'Learner'}{access.apiTransport&&account.teacherStatus&&<small>{account.teacherStatus}</small>}</td><td>{account.profile?.joinedAt||account.createdAt?new Date((account.profile?.joinedAt??account.createdAt)!).toLocaleDateString():'—'}</td><td><span className="bu-account-status" data-status={account.status}>{account.status}</span></td><td>
        <div className="bu-people-actions"><IconAction iconOnly label={teachers&&account.status==='pending'?'Review application':'View'} icon="eye" onClick={()=>setSelected(account.id)}/><IconAction iconOnly label={account.status === 'blocked' ? 'Restore access' : 'Block account'} icon={account.status==='blocked'?'shield-check':'lock'} tone={account.status==='blocked'?'success':'danger'} disabled={mutation.pending || mutation.intent !== null || !['active', 'blocked'].includes(account.status)} onClick={() => {
          if(access.runtimeEnabled)setConfirm(account);else applyStatus(account);
        }}/></div></td></tr>)}</tbody></table></div></div> : <Empty>{allRows.length?'No matching accounts.':'There are no accounts to show.'}</Empty>}
  {selected&&(access.apiTransport?<ApiAccountSummary account={allRows.find(a=>a.id===selected)} onClose={closeDetails}/>:<AdminAccountDetails key={selected} id={selected} onClose={closeDetails} onSaved={()=>void q.refresh()}/>)}
  <Modal open={!!confirm} title={confirm?.status==='blocked'?'Restore access?':'Block account?'} size="sm" onClose={()=>setConfirm(null)} footer={<><Button variant="outline" onClick={()=>setConfirm(null)}>Cancel</Button><Button variant={confirm?.status==='blocked'?'primary':'destructive'} onClick={()=>{if(confirm){const current=allRows.find(a=>a.id===confirm.id);if(current&&current.status===confirm.status)applyStatus(current);setConfirm(null);}}}>Confirm</Button></>}><p>{confirm?.status==='blocked'?'Restore access for':'Block access for'} {confirm?.name}?</p></Modal>
  </>;
}
function ApiAccountSummary({account,onClose}:{account:AccountView|undefined;onClose:()=>void}){
 return <Modal open title="Account details" size="lg" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>}>{account?<div className="bu-person-detail"><div className="bu-person-title"><span className="bu-person-avatar">{account.name.slice(0,2).toUpperCase()}</span><div><h3>{account.name}{account.verified&&<span title="Verified teacher"> ✓</span>}</h3><p>{account.role==='teacher'?'Teacher / Volunteer':'IELTS Student'}</p></div><StatusBadge status={account.status}/></div><section className="bu-account-detail-section"><h3>Account information</h3><dl><dt>Full name</dt><dd>{account.name}</dd><dt>Email</dt><dd>{account.email}</dd><dt>Joined</dt><dd>{account.createdAt?new Date(account.createdAt).toLocaleDateString('en-GB'):'—'}</dd>{account.teacherStatus&&<><dt>Application status</dt><dd>{account.teacherStatus}</dd></>}</dl></section>{account.role==='teacher'&&<p>Review certificates in the Applications tab.</p>}</div>:<p role="alert">Account unavailable.</p>}</Modal>;
}
export function RepositoryApplications() {
  const access = useRepositoryAccess(); const q = useRepositoryQuery(access.runtimeEnabled?allApplications:applications);
  const service = useDevelopmentApplications(); const [evidenceReady,setEvidenceReady]=useState<Record<string,boolean>>({}); const [search, setSearch] = useState(''),[status,setStatus]=useState('pending');
  const all=q.state.status==='ready'?q.state.value.data:[];const rows = all.filter(a => (status==='all'||a.status===status)&& `${a.first} ${a.last} ${a.email} ${a.qualification}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>b.submittedAt-a.submittedAt);
  type Draft = { reason: string; base: Revisioned<VolunteerApplication[]> };
  type Intent = Draft & { id: string; decision: 'approved' | 'rejected' };
  const [drafts, setDrafts] = useState(() => new Map<string, Draft>());
  const mutation = useRepositoryMutation<Intent, VolunteerApplication>(async (intent, operationId) => {
    if (intent.decision === 'approved' && access.runtimeEnabled && !isDevelopmentApplication(intent.id)) return failure('not-ready','No certificate file is available. Approval was not saved.');
    if (intent.decision === 'approved' && isDevelopmentApplication(intent.id)) {
      if (!service) return failure('not-ready', 'Evidence service is unavailable.');
      try { const files=await service.evidence(intent.id); if(!files.length||files.some(validateEvidence))return failure('not-ready','No valid certificate file is available.'); } catch { return failure('not-ready', 'Evidence could not be read. Approval was not saved.'); }
    }
    return access.repositories.applications.decide(intent.id, intent.decision, intent.reason, { expectedRevision: intent.base.revision, operationId });
  }, (commit: Commit<VolunteerApplication>, intent) => {
      q.acceptCommit({ revision: commit.revision, data: access.runtimeEnabled?intent.base.data.map(a=>a.id===commit.value.id?commit.value:a):intent.base.data.filter((a) => a.id !== commit.value.id) });
      setDrafts((all) => { const next = new Map(all); next.delete(intent.id); return next; });
    });
  return <><Heading name="Applications" text="Review Teacher / Volunteer applications and their supporting evidence."/>
    <Feedback {...mutation} retry={() => { if (mutation.intent) void mutation.run(mutation.intent); }} reload={() => { mutation.clear(); setDrafts(new Map()); void q.refresh(); }}/>
    <p>{service ? 'Review evidence before approving. Declined applicants remain pending and can view the reason on their application receipt. No email is sent.' : 'Evidence verification is unavailable here. Approval requires a verified account relationship. Email delivery is unavailable.'}</p>
    {access.runtimeEnabled&&<div className="bu-people-stats">{['pending','approved','rejected'].map(s=><StatCard key={s} label={s[0].toUpperCase()+s.slice(1)} value={all.filter(a=>a.status===s).length} tone={s==='pending'?'warning':s==='approved'?'success':'danger'}/>)}</div>}
    {(service||access.runtimeEnabled) && <div className="card bu-history-filter bu-people-filter"><label>Search applications<input className="inp" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, email or qualification"/></label><label>Status<CompactSelect className="inp" value={status} onChange={e=>setStatus(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All statuses</option></CompactSelect></label></div>}
    {q.state.status === 'loading' ? <LoadingIndicator label="Loading applications…"/> : q.state.status === 'error' ? <Card><p role="alert">{q.state.error.message}</p>
      <Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : rows.length ? <section className="workspace-card-list">{rows.map((item) =>
      <Card key={item.id} className="bu-application-card"><div className="bu-applicant-head"><div className="bu-person-title"><span className="bu-person-avatar">{item.first[0]}{item.last[0]}</span><div><h2>{item.first} {item.last}</h2><p>{item.email}</p></div></div><StatusBadge status={item.status}/></div><div className="bu-application-meta"><small>{item.submittedAt>86400000?'Applied '+new Date(item.submittedAt).toLocaleDateString():'Application date not recorded'}</small><p>{item.qualification}</p></div>
        {service && isDevelopmentApplication(item.id)?<ApplicationEvidence id={item.id} applications={service} onAvailable={ready=>setEvidenceReady(old=>old[item.id]===ready?old:{...old,[item.id]:ready})}/>:access.runtimeEnabled?<section className="bu-evidence-panel"><h4>Certificates & supporting evidence</h4><p className="bu-evidence-missing">No certificate file on record. This application cannot be approved without supporting evidence.</p></section>:null}
        {item.status==='pending'?<><label>Decision reason<textarea placeholder="Explain the review decision" className="inp" aria-label={`Decision reason for ${item.first} ${item.last}`} value={drafts.get(item.id)?.reason ?? ''} disabled={mutation.pending}
          onChange={(e) => { if (q.state.status === 'ready') { const base = q.state.value; const reason = e.target.value;
            setDrafts((all) => new Map(all).set(item.id, { reason, base: all.get(item.id)?.base ?? base })); } }}/></label>
        <div className="workspace-actions">{(['approved', 'rejected'] as const).map((decision) => <Button key={decision} variant={decision === 'approved' ? 'primary' : 'destructive'} leftIcon={<Icon name={decision==='approved'?'check':'x'} size={16}/>}
          disabled={mutation.pending || mutation.error?.code === 'conflict' || (decision==='approved'&&access.runtimeEnabled&&!evidenceReady[item.id]) } onClick={() => {
            if (q.state.status === 'ready') void mutation.run({ id: item.id, decision, ...(drafts.get(item.id) ?? { reason: '', base: q.state.value }) });
          }}>{decision === 'approved' ? 'Approve' : 'Decline'}</Button>)}</div></>:<div className="bu-application-decision"><b>Decision</b><p>{item.decisionReason||'No reason recorded.'}</p>{item.decidedAt&&<small>Reviewed {new Date(item.decidedAt).toLocaleDateString()}</small>}</div>}
      </Card>)}</section> : <Empty>{search.trim()||status!=='pending' ? "No applications match these filters." : "There are no volunteer applications awaiting review."}</Empty>}
  </>;
}
