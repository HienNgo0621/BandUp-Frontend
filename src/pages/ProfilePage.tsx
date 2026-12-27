import {TeacherAchievement} from '../components/account/TeacherAchievement';
import {TeacherEvidencePanel} from '../components/account/TeacherEvidencePanel';
import {CompactSelect} from '../components/ui/CompactSelect';
import {parseTeacherProfessionalProfile,type TeacherProfessionalProfile} from '../services/domain/teacherProfessionalProfile';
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
import '../styles/profile.css';

const me = (reads: WorkspaceReads) => reads.users.me();
type Draft = { name: string; avatarDataUrl?: string | null; professionalProfile?: TeacherProfessionalProfile; base: Revisioned<AccountView> };
const roles = { student:'Student', teacher:'Teacher', admin:'Administrator' } as const;
export function ProfilePage() {
  const access=useRepositoryAccess();const q=useRepositoryQuery(me);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [preparing,setPreparing]=useState(false);const [photoError,setPhotoError]=useState('');
  const fileInput=useRef<HTMLInputElement>(null);const request=useRef(0);const active=useRef(false);const processing=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;request.current++;processing.current=false;};},[]);
  const mutation=useRepositoryMutation<Draft,AccountView>((intent,operationId)=>access.repositories.users.updateProfile({name:intent.name.trim(),...(intent.avatarDataUrl!==undefined?{avatarDataUrl:intent.avatarDataUrl}:{}),...(intent.professionalProfile?{professionalProfile:intent.professionalProfile}:{})},{expectedRevision:intent.base.revision,operationId}),commit=>{q.acceptCommit({revision:commit.revision,data:commit.value});setDraft(null);setPhotoError('');});
  function reload(){request.current++;processing.current=false;setPreparing(false);setPhotoError('');mutation.clear();setDraft(null);void q.refresh();}
  async function choosePhoto(file:File,base:Revisioned<AccountView>){
    if(processing.current||mutation.pending||mutation.intent!==null)return;
    const id=++request.current;processing.current=true;setPreparing(true);setPhotoError('');
    try { const photo=await prepareAvatar(file);if(active.current&&request.current===id){mutation.clear();setDraft(old=>({...old,name:old?.name??base.data.name,base:old?.base??base,avatarDataUrl:photo}));} }
    catch(error){if(active.current&&request.current===id)setPhotoError(error instanceof Error?error.message:'Unable to prepare this photo.');}
    finally {if(active.current&&request.current===id){processing.current=false;setPreparing(false);}}
  }
  if(q.state.status!=='ready')return <><h1 className="profile-heading">My Account</h1><Card>{q.state.status==='error'?<><Feedback tone="error">{q.state.error.message}</Feedback><Button variant="outline" onClick={reload}>Reload profile</Button></>:<p role="status">Loading profile…</p>}</Card></>;
  const current=q.state.value,account=current.data;
  const name=draft?.name??account.name;
  const photo=draft?.avatarDataUrl===undefined?account.profile?.avatarDataUrl:draft.avatarDataUrl;
  const conflict=!!draft&&draft.base.revision!==current.revision;
  const busy=mutation.pending;
  const locked=busy||preparing||mutation.intent!==null||conflict;
  const professional=draft?.professionalProfile??account.professionalProfile;
  const editProfessional=(field:keyof TeacherProfessionalProfile,value:string)=>{if(!professional||locked||account.status!=='active')return;mutation.clear();setDraft(old=>({...old,name:old?.name??account.name,base:old?.base??current,professionalProfile:{...(old?.professionalProfile??professional),[field]:value}}));};
  const valid=!!name.trim()&&(!draft?.professionalProfile||!!parseTeacherProfessionalProfile(draft.professionalProfile));
  const changed=name.trim()!==account.name||(draft?.avatarDataUrl!==undefined&&(draft.avatarDataUrl??undefined)!==account.profile?.avatarDataUrl)||(!!draft?.professionalProfile&&JSON.stringify(draft.professionalProfile)!==JSON.stringify(account.professionalProfile));
  return <><h1 className="profile-heading">My Account</h1><section className="profile-grid">
    <Card className="profile-details"><h2>Personal information</h2><p>Manage your name and profile photo.</p>
      <form className="profile-form" onSubmit={e=>{e.preventDefault();if(draft&&valid&&changed&&!locked&&!processing.current)void mutation.run(draft);}}>
        <div className="profile-summary profile-photo-summary">
          <div className="profile-avatar-wrap"><AccountAvatar className="profile-initials" name={name} photo={photo}/>
            {photo&&<button type="button" className="profile-photo-reset" aria-label="Use default avatar" title="Use default avatar" disabled={locked} onClick={()=>{mutation.clear();setPhotoError('');setDraft(old=>({...old,name:old?.name??account.name,base:old?.base??current,avatarDataUrl:null}));}}><Icon name="x" size={13}/></button>}
          </div>
          <div className="profile-identity"><div className="bu-profile-badges"><small className="profile-role">{roles[account.role]}</small>{account.role==='teacher'&&!access.apiTransport&&<TeacherAchievement teacherId={account.id} labels={[account.label,account.profile?.label]}/>}</div><h3 className="profile-name">{account.name}{account.verified&&<span title="Verified teacher" aria-label="Verified teacher"> ✓</span>}</h3><p>{account.email??'Email not provided'} <span aria-hidden="true">·</span> <span className="profile-status">{account.status}</span></p></div>
          <div className="profile-photo-action">
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Profile photo file" disabled={locked} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file&&!locked)void choosePhoto(file,current);}}/>
            <Button size="sm" className="profile-photo-button" variant="outline" disabled={locked} busy={preparing} onClick={()=>fileInput.current?.click()}>Choose photo</Button>
            <small>JPG, PNG, WebP · max 5 MB</small>
          </div>
        </div>
        {photoError&&<Feedback tone="error">{photoError}</Feedback>}
        <div className="profile-fields"><Input label="Display name" placeholder="e.g. Alex Nguyen" required error={!name.trim()?'Display name is required.':undefined} value={name} disabled={locked} autoComplete="name" onChange={e=>{const value=e.target.value;mutation.clear();setDraft(old=>({...old,name:value,base:old?.base??current}));}}/>
        <Input label="Email address" value={account.email??''} placeholder="Not provided" readOnly helperText="Email address cannot be changed here."/></div>
        {account.role==='teacher'&&professional&&<section className="profile-form profile-professional-fields" aria-label="Professional information"><h2>Professional information</h2><p>Update your current details. Your original application and approval remain unchanged.</p><div className="profile-fields"><Input label="Contact phone" placeholder="e.g. +84 912 345 678" value={professional.phone} maxLength={40} autoComplete="tel" disabled={locked||account.status!=='active'} onChange={e=>editProfessional('phone',e.target.value)}/><label>IELTS band<CompactSelect className="inp" value={professional.ieltsBand?Number(professional.ieltsBand).toFixed(1):''} disabled={locked||account.status!=='active'} onChange={e=>editProfessional('ieltsBand',e.target.value)}><option value="">Select your IELTS band</option>{Array.from({length:19},(_,i)=><option key={i} value={(i/2).toFixed(1)}>{(i/2).toFixed(1)}</option>)}</CompactSelect></label></div><Input label="Certificate type" placeholder="e.g. IELTS Academic, CELTA or TESOL" value={professional.certificateType} maxLength={120} disabled={locked||account.status!=='active'} onChange={e=>editProfessional('certificateType',e.target.value)}/><label>Teaching experience<textarea className="inp" placeholder="e.g. 3 years of teaching IELTS Writing and Speaking" rows={3} maxLength={1000} value={professional.experience} disabled={locked||account.status!=='active'} onChange={e=>editProfessional('experience',e.target.value)}/></label><label>Qualifications<textarea className="inp" placeholder="e.g. Bachelor of English Language, IELTS 8.0, CELTA" rows={4} maxLength={4000} value={professional.qualifications} disabled={locked||account.status!=='active'} onChange={e=>editProfessional('qualifications',e.target.value)}/></label></section>}
        {conflict&&<Feedback tone="error">Saved information changed. Reload before editing again.</Feedback>}
        {mutation.error&&<Feedback tone="error">{mutation.error.message}</Feedback>}
        {mutation.saved&&!draft&&<Feedback tone="success">Profile saved.</Feedback>}
        <div className="profile-actions"><Button type="submit" busy={busy} disabled={!draft||!valid||!changed||locked}>Save changes</Button>{(draft||preparing||photoError)&&<Button type="button" variant="outline" disabled={busy} onClick={reload}>{conflict||mutation.error?'Reload profile':'Cancel'}</Button>}</div>
      </form></Card>{account.role==='teacher'&&!access.apiTransport&&<TeacherEvidencePanel key={account.id} userId={account.id} owner disabled={!!draft||locked}/>}<AccountSecurityPanel key={account.id}/>
  </section></>;
}
