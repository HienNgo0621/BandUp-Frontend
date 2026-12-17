import { useEffect, useRef, useState } from 'react';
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
export function ApiProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  return <><h1 className="sr-only">My Account</h1><section className="profile-grid">
    <Card className="profile-details">
      <h2>Personal information</h2>
      <div className="profile-form">
        <div className="profile-summary profile-photo-summary">
          <div className="profile-avatar-wrap"><AccountAvatar className="profile-initials" name={user.name} avatarUrl={user.profile?.avatarUrl}/></div>
          <div className="profile-identity"><small className="profile-role">{roles[user.role]}</small><h3 className="profile-name">{user.name}</h3><p>{user.email} <span aria-hidden="true">·</span> <span className="profile-status">{user.status}</span></p></div>
          <div className="profile-photo-action"><Button size="sm" className="profile-photo-button" variant="outline" disabled>Choose photo</Button></div>
        </div>
        <div className="profile-fields">
          <Input label="Display name" value={user.name} readOnly/>
          <Input label="Email address" value={user.email ?? ''} readOnly/>
        </div>
        <Feedback tone="info">Profile editing is not integrated in API mode yet.</Feedback>
        <div className="profile-actions"><Button disabled>Save changes</Button></div>
      </div>
    </Card>
    <AccountSecurityPanel api/>
  </section></>;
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
  return <><h1 className="sr-only">My Account</h1><section className="profile-grid">
    <Card className="profile-details"><h2>Personal information</h2><p>Manage your name and profile photo.</p>
      <form className="profile-form" onSubmit={e=>{e.preventDefault();if(draft&&valid&&changed&&!locked&&!processing.current)void mutation.run(draft);}}>
        <div className="profile-summary profile-photo-summary">
          <div className="profile-avatar-wrap"><AccountAvatar className="profile-initials" name={name} photo={photo}/>
            {photo&&<button type="button" className="profile-photo-reset" aria-label="Use default avatar" title="Use default avatar" disabled={locked} onClick={()=>{mutation.clear();setPhotoError('');setDraft(old=>({name:old?.name??account.name,base:old?.base??current,avatarDataUrl:null}));}}><Icon name="x" size={13}/></button>}
          </div>
          <div className="profile-identity"><small className="profile-role">{roles[account.role]}</small><h3 className="profile-name">{account.name}</h3><p>{account.email??'Email not provided'} <span aria-hidden="true">·</span> <span className="profile-status">{account.status}</span></p></div>
          <div className="profile-photo-action">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profile photo file" disabled={locked} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file&&!locked)void choosePhoto(file,current);}}/>
            <Button size="sm" className="profile-photo-button" variant="outline" disabled={locked} busy={preparing} onClick={()=>fileInput.current?.click()}>Choose photo</Button>
            <small>JPG, PNG, WebP · max 5 MB</small>
          </div>
        </div>
        {photoError&&<Feedback tone="error">{photoError}</Feedback>}
        <div className="profile-fields"><Input label="Display name" required value={name} disabled={locked} autoComplete="name" onChange={e=>{const value=e.target.value;mutation.clear();setDraft(old=>({...old,name:value,base:old?.base??current}));}}/>
        <Input label="Email address" value={account.email??''} placeholder="Not provided" readOnly helperText="Email address cannot be changed here."/></div>
        {conflict&&<Feedback tone="error">Saved information changed. Reload before editing again.</Feedback>}
        {mutation.error&&<Feedback tone="error">{mutation.error.message}</Feedback>}
        {mutation.saved&&!draft&&<Feedback tone="success">Profile saved.</Feedback>}
        <div className="profile-actions"><Button type="submit" busy={busy} disabled={!draft||!valid||!changed||locked}>Save changes</Button>{(draft||preparing||photoError)&&<Button type="button" variant="outline" disabled={busy} onClick={reload}>{conflict||mutation.error?'Reload profile':'Cancel'}</Button>}</div>
      </form></Card><AccountSecurityPanel key={account.id}/>
  </section></>;
}
