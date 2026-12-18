import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { Input } from '../components/ui/Input';
import { Icon } from '../components/ui/Icon';
import { AccountAvatar } from '../components/account/AccountAvatar';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import { useRepositoryMutation } from '../hooks/useRepositoryMutation';
import type { AccountView } from '../services/domain/contracts';
import type { Revisioned, WorkspaceReads } from '../services/repositories/revisionAccess';
import { prepareAvatar } from '../services/profile/prepareAvatar';
import { AccountSecurityPanel } from '../components/account/AccountSecurityPanel';
import { useAuth } from '../hooks/useAuth';
import '../styles/profile.css';

const me = (reads: WorkspaceReads) => reads.users.me();
type Draft = { name: string; avatarDataUrl?: string | null; base: Revisioned<AccountView> };
const roles = { student:'Student', teacher:'Teacher / Volunteer', admin:'Administrator' } as const;
function ProfileView({ children, security }: {children:ReactNode;security:ReactNode}) {
  return <><h1 className="sr-only">My Account</h1><section className="profile-grid">
    <Card className="profile-details"><h2>Personal information</h2><p>Manage your name and profile photo.</p>{children}</Card>
    {security}
  </section></>;
}
function ProfileSummary({ avatar, name, role, email, status, photoAction }: {
  avatar:ReactNode; name:string; role:keyof typeof roles; email?:string|null; status:string; photoAction:ReactNode;
}) {
  return <div className="profile-summary profile-photo-summary">
    <div className="profile-avatar-wrap">{avatar}</div>
    <div className="profile-identity"><small className="profile-role">{roles[role]}</small><h3 className="profile-name">{name}</h3><p>{email??'Email not provided'} <span aria-hidden="true">·</span> <span className="profile-status">{status}</span></p></div>
    <div className="profile-photo-action">{photoAction}</div>
  </div>;
}
export function ApiProfilePage() {
  const { user, updateDisplayName } = useAuth();
  return user && <ApiProfileForm key={user.id} user={user} updateDisplayName={updateDisplayName}/>;
}

function ApiProfileForm({ user, updateDisplayName }: Pick<ReturnType<typeof useAuth>, 'updateDisplayName'> & { user: NonNullable<ReturnType<typeof useAuth>['user']> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success'|'error'; message: string }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const name = draft ?? user.name;
  const valid = Boolean(name.trim()) && name.trim().length <= 100 && name.trim() !== user.name;
  async function save() {
    if (!updateDisplayName || !valid || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setFeedback(undefined);
    try {
      const result = await updateDisplayName(name, controller.signal);
      if (controller.signal.aborted) return;
      if (result.ok) setDraft(null);
      setFeedback(result.ok ? { tone:'success', message:'Profile saved.' } : { tone:'error', message:result.error.message });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <ProfileView security={<AccountSecurityPanel api/>}>
      <form className="profile-form" onSubmit={event=>{event.preventDefault();void save();}}>
        <ProfileSummary name={user.name} role={user.role} email={user.email} status={user.status}
          avatar={<><AccountAvatar className="profile-initials" name={name} avatarUrl={user.profile?.avatarUrl}/>
            {user.profile?.avatarUrl && <button type="button" className="profile-photo-reset" aria-label="Use default avatar" title="Removing your photo is unavailable in API mode" disabled><Icon name="x" size={13}/></button>}</>}
          photoAction={<><Button size="sm" className="profile-photo-button" variant="outline" disabled>Choose photo</Button>
            <small>Photo upload unavailable</small></>}/>
        <div className="profile-fields">
          <Input label="Display name" value={name} required maxLength={100} autoComplete="name" disabled={busy || !updateDisplayName}
            onChange={event=>{setDraft(event.target.value);setFeedback(undefined);}}/>
          <Input label="Email address" value={user.email ?? ''} readOnly helperText="Email address cannot be changed here."/>
        </div>
        <Feedback tone="info">Changing your profile photo is unavailable in API mode.</Feedback>
        {feedback && <Feedback tone={feedback.tone}>{feedback.message}</Feedback>}
        <div className="profile-actions">
          <Button type="submit" busy={busy} disabled={busy || !valid || !updateDisplayName}>Save changes</Button>
          {draft!==null && <Button type="button" variant="outline" disabled={busy}
            onClick={()=>{setDraft(null);setFeedback(undefined);}}>Cancel</Button>}
        </div>
      </form>
  </ProfileView>;
}

export function ProfilePage() {
  const access=useRepositoryAccess();const q=useRepositoryQuery(me);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [preparing,setPreparing]=useState(false);const [photoError,setPhotoError]=useState('');
  const fileInput=useRef<HTMLInputElement>(null);const request=useRef(0);const active=useRef(false);const processing=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;request.current++;processing.current=false;};},[]);
  const mutation=useRepositoryMutation<Draft,AccountView>((intent,operationId)=>access.repositories.users.updateProfile({name:intent.name.trim(),...(intent.avatarDataUrl!==undefined?{avatarDataUrl:intent.avatarDataUrl}:{})},{expectedRevision:intent.base.revision,operationId}),commit=>{q.acceptCommit({revision:commit.revision,data:commit.value});setDraft(null);setPhotoError('');});
  function reload(){request.current++;processing.current=false;setPreparing(false);setPhotoError('');mutation.clear();setDraft(null);void q.refresh();}
  async function choosePhoto(file:File,base:Revisioned<AccountView>){
    if(processing.current||mutation.pending||mutation.intent!==null)return;
    const id=++request.current;processing.current=true;setPreparing(true);setPhotoError('');
    try { const photo=await prepareAvatar(file);if(active.current&&request.current===id){mutation.clear();setDraft(old=>({name:old?.name??base.data.name,base:old?.base??base,avatarDataUrl:photo}));} }
    catch(error){if(active.current&&request.current===id)setPhotoError(error instanceof Error?error.message:'Unable to prepare this photo.');}
    finally {if(active.current&&request.current===id){processing.current=false;setPreparing(false);}}
  }
  if(q.state.status!=='ready')return <><h1 className="sr-only">My Account</h1><Card>{q.state.status==='error'?<><Feedback tone="error">{q.state.error.message}</Feedback><Button variant="outline" onClick={reload}>Reload profile</Button></>:<p role="status">Loading profile…</p>}</Card></>;
  const current=q.state.value,account=current.data;
  const name=draft?.name??account.name;
  const photo=draft?.avatarDataUrl===undefined?account.profile?.avatarDataUrl:draft.avatarDataUrl;
  const conflict=!!draft&&draft.base.revision!==current.revision;
  const busy=mutation.pending;
  const locked=busy||preparing||mutation.intent!==null||conflict;
  const valid=!!name.trim();
  const changed=name.trim()!==account.name||(draft?.avatarDataUrl!==undefined&&(draft.avatarDataUrl??undefined)!==account.profile?.avatarDataUrl);
  return <ProfileView security={<AccountSecurityPanel key={account.id}/>} >
      <form className="profile-form" onSubmit={e=>{e.preventDefault();if(draft&&valid&&changed&&!locked&&!processing.current)void mutation.run(draft);}}>
        <ProfileSummary name={account.name} role={account.role} email={account.email} status={account.status}
          avatar={<><AccountAvatar className="profile-initials" name={name} photo={photo}/>
            {photo&&<button type="button" className="profile-photo-reset" aria-label="Use default avatar" title="Use default avatar" disabled={locked} onClick={()=>{mutation.clear();setPhotoError('');setDraft(old=>({name:old?.name??account.name,base:old?.base??current,avatarDataUrl:null}));}}><Icon name="x" size={13}/></button>}</>}
          photoAction={<>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profile photo file" disabled={locked} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file&&!locked)void choosePhoto(file,current);}}/>
            <Button size="sm" className="profile-photo-button" variant="outline" disabled={locked} busy={preparing} onClick={()=>fileInput.current?.click()}>Choose photo</Button>
            <small>JPG, PNG, WebP · max 5 MB</small>
          </>}/>
        {photoError&&<Feedback tone="error">{photoError}</Feedback>}
        <div className="profile-fields"><Input label="Display name" required value={name} disabled={locked} autoComplete="name" onChange={e=>{const value=e.target.value;mutation.clear();setDraft(old=>({...old,name:value,base:old?.base??current}));}}/>
        <Input label="Email address" value={account.email??''} placeholder="Not provided" readOnly helperText="Email address cannot be changed here."/></div>
        {conflict&&<Feedback tone="error">Saved information changed. Reload before editing again.</Feedback>}
        {mutation.error&&<Feedback tone="error">{mutation.error.message}</Feedback>}
        {mutation.saved&&!draft&&<Feedback tone="success">Profile saved.</Feedback>}
        <div className="profile-actions"><Button type="submit" busy={busy} disabled={!draft||!valid||!changed||locked}>Save changes</Button>{(draft||preparing||photoError)&&<Button type="button" variant="outline" disabled={busy} onClick={reload}>{conflict||mutation.error?'Reload profile':'Cancel'}</Button>}</div>
      </form>
  </ProfileView>;
}
