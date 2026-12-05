import { useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import { useRepositoryMutation } from '../hooks/useRepositoryMutation';
import { failure, type AccountView, type Commit, type DomainError } from '../services/domain/contracts';
import { useDevelopmentApplications } from '../runtime/DevelopmentApplicationContext';
import { isDevelopmentApplication } from '../runtime/developmentApplications';
import { ApplicationEvidence } from '../components/auth/ApplicationEvidence';
import type { VolunteerApplication } from '../types/application';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import { Empty, Heading } from './WorkspaceViews';

const accounts = (r: WorkspaceReads) => r.users.managed();
const applications = (r: WorkspaceReads) => r.applications.pendingReview();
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
  const access = useRepositoryAccess(); const q = useRepositoryQuery(accounts);
  type Intent = { id: string; status: 'active' | 'blocked'; base: Revisioned<AccountView[]> };
  const mutation = useRepositoryMutation<Intent, AccountView>((intent, operationId) => access.repositories.users.setStatus(intent.id, intent.status,
    { expectedRevision: intent.base.revision, operationId }), (commit, intent) => q.acceptCommit({
      revision: commit.revision, data: intent.base.data.map((a) => a.id === commit.value.id ? commit.value : a),
    }));
  const rows = q.state.status === 'ready' ? q.state.value.data.filter((a) => a.role === (teachers ? 'teacher' : 'student')) : [];
  return <><Heading name={teachers ? 'Teacher Management' : 'User Management'} text="Review account status and manage access."/>
    <Feedback {...mutation} retry={() => { if (mutation.intent) void mutation.run(mutation.intent); }} reload={() => { mutation.clear(); void q.refresh(); }}/>
    {q.state.status === 'loading' ? <p role="status">Loading accounts…</p> : q.state.status === 'error' ? <Card><p role="alert">{q.state.error.message}</p>
      <Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : rows.length ? <section className="workspace-card-list">{rows.map((account) =>
      <Card key={account.id} className="account-row"><div><h2>{account.name}</h2><p>{account.email ?? account.id} · {account.status}</p>
        {account.status === 'pending' && <small>Pending accounts require application review.</small>}
        {!['active', 'blocked', 'pending'].includes(account.status) && <small>This status change is unavailable.</small>}</div>
        <Button variant="outline" disabled={mutation.pending || mutation.intent !== null || !['active', 'blocked'].includes(account.status)} onClick={() => {
          if (q.state.status === 'ready') void mutation.run({ id: account.id, status: account.status === 'blocked' ? 'active' : 'blocked', base: q.state.value });
        }}>{account.status === 'blocked' ? 'Restore access' : 'Block account'}</Button></Card>)}</section> : <Empty>There are no accounts to show.</Empty>}
  </>;
}
export function RepositoryApplications() {
  const access = useRepositoryAccess(); const q = useRepositoryQuery(applications);
  const service = useDevelopmentApplications(); const [search, setSearch] = useState('');
  const rows = q.state.status === 'ready' ? q.state.value.data.filter(a => `${a.first} ${a.last} ${a.email} ${a.qualification}`.toLowerCase().includes(search.trim().toLowerCase())) : [];
  type Draft = { reason: string; base: Revisioned<VolunteerApplication[]> };
  type Intent = Draft & { id: string; decision: 'approved' | 'rejected' };
  const [drafts, setDrafts] = useState(() => new Map<string, Draft>());
  const mutation = useRepositoryMutation<Intent, VolunteerApplication>(async (intent, operationId) => {
    if (intent.decision === 'approved' && isDevelopmentApplication(intent.id)) {
      if (!service) return failure('not-ready', 'Evidence service is unavailable.');
      try { await service.evidence(intent.id); } catch { return failure('not-ready', 'Evidence could not be read. Approval was not saved.'); }
    }
    return access.repositories.applications.decide(intent.id, intent.decision, intent.reason, { expectedRevision: intent.base.revision, operationId });
  }, (commit: Commit<VolunteerApplication>, intent) => {
      q.acceptCommit({ revision: commit.revision, data: intent.base.data.filter((a) => a.id !== commit.value.id) });
      setDrafts((all) => { const next = new Map(all); next.delete(intent.id); return next; });
    });
  return <><Heading name="Applications" text="Review Teacher / Volunteer applications and their supporting evidence."/>
    <Feedback {...mutation} retry={() => { if (mutation.intent) void mutation.run(mutation.intent); }} reload={() => { mutation.clear(); setDrafts(new Map()); void q.refresh(); }}/>
    <p>{service ? 'Review the submitted sample files before approving. Rejection requires an agreed account policy; no email is sent.' : 'Evidence verification is unavailable here. Approval requires a verified account relationship. Email delivery is unavailable in this mock.'}</p>
    {service && <div className="workspace-filter"><label>Search pending applications<input className="inp" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, email or qualification"/></label><span>{rows.length} pending</span></div>}
    {q.state.status === 'loading' ? <p role="status">Loading applications…</p> : q.state.status === 'error' ? <Card><p role="alert">{q.state.error.message}</p>
      <Button variant="outline" onClick={() => { void q.refresh(); }}>Try again</Button></Card> : rows.length ? <section className="workspace-card-list">{rows.map((item) =>
      <Card key={item.id}><span className="status-badge">{item.status}</span><h2>{item.first} {item.last}</h2><p>{item.email} · {item.qualification}</p>
        {service && isDevelopmentApplication(item.id) && <ApplicationEvidence id={item.id} applications={service}/>}
        <label>Decision reason<textarea className="inp" aria-label={`Decision reason for ${item.first} ${item.last}`} value={drafts.get(item.id)?.reason ?? ''} disabled={mutation.pending}
          onChange={(e) => { if (q.state.status === 'ready') { const base = q.state.value; const reason = e.target.value;
            setDrafts((all) => new Map(all).set(item.id, { reason, base: all.get(item.id)?.base ?? base })); } }}/></label>
        <div className="workspace-actions">{(['approved', 'rejected'] as const).map((decision) => <Button key={decision} variant={decision === 'approved' ? 'primary' : 'destructive'}
          disabled={mutation.pending || mutation.error?.code === 'conflict' || (Boolean(service) && decision === 'rejected')} onClick={() => {
            if (q.state.status === 'ready') void mutation.run({ id: item.id, decision, ...(drafts.get(item.id) ?? { reason: '', base: q.state.value }) });
          }}>{decision === 'approved' ? 'Approve' : 'Decline'}</Button>)}</div>
      </Card>)}</section> : <Empty>{search.trim() ? "No pending applications match your search." : "There are no volunteer applications awaiting review."}</Empty>}
  </>;
}
