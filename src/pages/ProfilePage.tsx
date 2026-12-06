import { useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { Input } from '../components/ui/Input';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import { useRepositoryMutation } from '../hooks/useRepositoryMutation';
import type { AccountView } from '../services/domain/contracts';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import { AccountSecurityPanel } from '../components/account/AccountSecurityPanel';
import '../styles/profile.css';

const me = (reads: WorkspaceReads) => reads.users.me();
type Draft = { name: string; base: Revisioned<AccountView> };
const roles = { student:'Student', teacher:'Teacher / Volunteer', admin:'Administrator' } as const;
export function ProfilePage() {
  const access=useRepositoryAccess(); const q=useRepositoryQuery(me);
  const [draft,setDraft]=useState<Draft|null>(null);
  const mutation=useRepositoryMutation<Draft,AccountView>((intent,operationId)=>access.repositories.users.updateProfile({name:intent.name.trim()},{expectedRevision:intent.base.revision,operationId}),commit=>{q.acceptCommit({revision:commit.revision,data:commit.value});setDraft(null);});
  function reload() { mutation.clear(); setDraft(null); void q.refresh(); }
  if(q.state.status!=='ready') return <><h1 className="sr-only">My Account</h1><Card>{q.state.status==='error'?<><Feedback tone="error">{q.state.error.message}</Feedback><Button variant="outline" onClick={reload}>Reload profile</Button></>:<p role="status">Loading profile…</p>}</Card></>;
  const current=q.state.value, account=current.data;
  const name=draft?.name??account.name;
  const conflict=!!draft&&draft.base.revision!==current.revision;
  const busy=mutation.pending;
  const valid=!!name.trim();
  return <><h1 className="sr-only">My Account</h1>
    <section className="profile-grid">
      <Card className="profile-details"><h2>Personal information</h2><p>Manage your display name and account details.</p><div className="profile-summary"><span className="profile-initials" aria-hidden="true">{account.name.trim().split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase()||'?'}</span><div><small className="profile-role">{roles[account.role]}</small><h3 className="profile-name">{account.name}</h3><p>{account.email??'Email not provided'} <span aria-hidden="true">·</span> <span className="profile-status">{account.status}</span></p></div></div><form className="profile-form" onSubmit={e=>{e.preventDefault();if(draft&&valid&&!conflict&&!busy&&mutation.intent===null)void mutation.run(draft);}}>
        <div className="profile-fields"><Input label="Display name" required value={name} disabled={busy||mutation.intent!==null} autoComplete="name" onChange={e=>{const value=e.target.value;mutation.clear();setDraft(old=>({name:value,base:old?.base??current}));}}/>
        <Input label="Email address" value={account.email??''} placeholder="Not provided" readOnly helperText="Email address cannot be changed here."/></div>
        {conflict&&<Feedback tone="error">Saved information changed. Reload before editing again.</Feedback>}
        {mutation.error&&<Feedback tone="error">{mutation.error.message}</Feedback>}
        {mutation.saved&&!draft&&<Feedback tone="success">Profile saved.</Feedback>}
        <div className="profile-actions"><Button type="submit" busy={busy} disabled={!draft||!valid||name.trim()===account.name||conflict||mutation.intent!==null}>Save changes</Button>
        {draft&&<Button type="button" variant="outline" disabled={busy} onClick={reload}>{conflict||mutation.error?'Reload profile':'Cancel'}</Button>}</div>
      </form></Card>
      <AccountSecurityPanel key={account.id}/>
    </section>
  </>;
}
