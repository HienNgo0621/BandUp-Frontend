import {useCallback,useState} from 'react';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {StatusBadge} from '../components/ui/DesignSystem';
import {ApplicationEvidence} from '../components/auth/ApplicationEvidence';
import {AccountAvatar} from '../components/account/AccountAvatar';
import {TeacherEvidencePanel} from '../components/account/TeacherEvidencePanel';
import {useDevelopmentApplications} from '../runtime/DevelopmentApplicationContext';
import {isDevelopmentApplication} from '../runtime/developmentApplications';
import {validateEvidence} from '../services/auth/applicationDraft';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure} from '../services/domain/contracts';
import type {VolunteerApplication} from '../types/application';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';

export function AdminAccountDetails({id,onClose,onSaved}:{id:string;onClose:()=>void;onSaved:()=>void}){
 const access=useRepositoryAccess(),service=useDevelopmentApplications();
 const read=useCallback((r:WorkspaceReads)=>r.users.managedDetail?.(id)??Promise.resolve(failure('unsupported','Account details are unavailable.')),[id]);
 const q=useRepositoryQuery(read);
 const detail=q.state.status==='ready'?q.state.value.data:null;
 const qualification=detail?.qualification;
 const [evidenceReady,setEvidenceReady]=useState(false),[reason,setReason]=useState(''),[warning,setWarning]=useState(''),[confirm,setConfirm]=useState<'approved'|'rejected'|null>(null),[confirmRevision,setConfirmRevision]=useState<number|null>(null);
 const applicationId=qualification?.applicationId;
 const pendingReview=detail?.role==='teacher'&&detail.status==='pending'&&qualification?.applicationStatus==='pending'&&!!applicationId;
 const action=useRepositoryMutation<{id:string;decision:'approved'|'rejected';reason:string;revision:number},VolunteerApplication>(async(intent,operationId)=>{
  if(intent.decision==='approved'){
   if(!service||!isDevelopmentApplication(intent.id))return failure('not-ready','Certificate evidence is required before approval.');
   try{const files=await service.evidence(intent.id);if(!files.length||files.some(validateEvidence))return failure('not-ready','No valid certificate file is available.');}
   catch{return failure('not-ready','Certificate evidence could not be read. Approval was not saved.');}
  }
  return access.repositories.applications.decide(intent.id,intent.decision,intent.reason,{expectedRevision:intent.revision,operationId});
 },()=>{setConfirm(null);setReason('');setWarning('');void q.refresh();onSaved();});
 const request=(decision:'approved'|'rejected')=>{setWarning('');if(decision==='rejected'&&!reason.trim()){setWarning('Enter the reason for declining this application.');return;}if(decision==='approved'&&!evidenceReady){setWarning('Review the uploaded certificate before approving.');return;}if(q.state.status==='ready'){setConfirmRevision(q.state.value.revision);setConfirm(decision);}};
 const value=detail?.editable;
 return <Modal open title="Account details" size="lg" onClose={()=>{if(!action.pending)onClose();}} footer={<><Button variant="outline" disabled={action.pending} onClick={confirm?()=>setConfirm(null):onClose}>{confirm?'Back':'Close'}</Button>{pendingReview&&(confirm?<Button variant={confirm==='rejected'?'destructive':'primary'} busy={action.pending} onClick={()=>{if(applicationId&&confirmRevision!==null&&q.state.status==='ready')void action.run({id:applicationId,decision:confirm,reason:reason.trim(),revision:confirmRevision});}}>Confirm {confirm==='approved'?'approval':'decline'}</Button>:<><Button variant="destructive" disabled={action.pending} onClick={()=>request('rejected')}>Decline</Button><Button disabled={action.pending} onClick={()=>request('approved')}>Approve</Button></>)}</>}>
 {q.state.status==='loading'&&<p role="status">Loading profile…</p>}
 {q.state.status==='error'&&<p role="alert">{q.state.error.message} <Button variant="outline" size="sm" onClick={()=>void q.refresh()}>Retry</Button></p>}
 {detail&&value&&<div className="bu-person-detail">
 <div className="bu-person-title"><AccountAvatar className="bu-person-avatar" name={detail.name} photo={detail.profile?.avatarDataUrl}/><div><h3>{detail.name}</h3><p>{detail.role==='teacher'?'Teacher / Volunteer':'IELTS Student'}</p></div><StatusBadge status={detail.status}/></div>
 <section className="bu-account-detail-section"><h3>Account information</h3><dl><dt>Full name</dt><dd>{detail.name}</dd>{detail.email&&<><dt>Email</dt><dd>{detail.email}</dd></>}{(detail.profile?.joinedAt??detail.createdAt??0)>86400000&&<><dt>Joined</dt><dd>{new Date((detail.profile?.joinedAt??detail.createdAt)!).toLocaleDateString('en-GB')}</dd></>}</dl></section>
 {detail.role==='student'&&(detail.learningTargets?.examDate||Object.keys(detail.learningTargets?.bands??{}).length>0)&&<section className="bu-account-detail-section"><h3>IELTS learning targets</h3><dl>{detail.learningTargets?.bands.Overall!==undefined&&<><dt>Target band</dt><dd>{detail.learningTargets.bands.Overall}</dd></>}{detail.learningTargets?.examDate&&<><dt>Exam date</dt><dd>{detail.learningTargets.examDate}</dd></>}{Object.entries(detail.learningTargets?.bands??{}).filter(([k])=>k!=='Overall').map(([k,v])=><div key={k} style={{display:'contents'}}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
 {detail.role==='teacher'&&applicationId&&<section className="bu-account-detail-section"><h3>Qualification & application</h3><p>Original application record.</p><dl>{value.phone?.trim()&&<><dt>Contact phone</dt><dd>{value.phone}</dd></>}{qualification?.ielts?.trim()&&<><dt>IELTS band</dt><dd>{qualification.ielts}</dd></>}{qualification?.certificate?.trim()&&<><dt>Certificate type</dt><dd>{qualification.certificate}</dd></>}{value.bio?.trim()&&<><dt>Teaching experience</dt><dd>{value.bio}</dd></>}{qualification?.description?.trim()&&<><dt>Qualifications submitted</dt><dd>{qualification.description}</dd></>}{qualification?.applicationStatus&&<><dt>Application status</dt><dd><StatusBadge status={qualification.applicationStatus}/></dd></>}{qualification?.submittedAt&&qualification.submittedAt>86400000?<><dt>Applied on</dt><dd>{new Date(qualification.submittedAt).toLocaleDateString('en-GB')}</dd></>:null}{qualification?.decisionReason&&<><dt>Review reason</dt><dd>{qualification.decisionReason}</dd></>}</dl>
 {applicationId&&service&&isDevelopmentApplication(applicationId)?<ApplicationEvidence id={applicationId} applications={service} onAvailable={setEvidenceReady}/>:<p className="bu-evidence-missing">No certificate file on record. Qualification text is not a verified certificate.</p>}
 {pendingReview&&<div className="bu-review-application"><h3>Application decision</h3><label>Decision reason (required when declining)<textarea className="inp" rows={3} maxLength={2000} value={reason} disabled={!!confirm||action.pending} onChange={e=>{setReason(e.target.value);setWarning('');}} placeholder="Explain the review decision"/></label>{!evidenceReady&&<p className="bu-form-warning">Approval requires an available certificate file.</p>}{warning&&<p role="alert" className="bu-form-warning">{warning}</p>}{confirm&&<p role="status" className="bu-form-warning">{confirm==='approved'?'Approve this teacher and activate their account?':'Decline this application? The account will remain Pending and the applicant can read the reason.'}</p>}</div>}
 </section>}
 {detail.role==='teacher'&&detail.professionalProfile&&<section className="bu-account-detail-section"><h3>Current professional information</h3><p>Self-reported details; not a new approval or certificate verification.</p><dl>{([['Contact phone',detail.professionalProfile.phone],['IELTS band',detail.professionalProfile.ieltsBand],['Certificate type',detail.professionalProfile.certificateType],['Teaching experience',detail.professionalProfile.experience],['Qualifications',detail.professionalProfile.qualifications]] as const).map(([label,value])=><div key={label} style={{display:'contents'}}><dt>{label}</dt><dd>{value||'Not provided'}</dd></div>)}</dl></section>}
 {detail.role==='teacher'&&<TeacherEvidencePanel key={detail.id} userId={detail.id}/>}
 <section className="bu-account-detail-section"><h3>Account activity</h3><dl><dt>{detail.role==='student'?'Practice attempts':'Grades given'}</dt><dd>{detail.role==='student'?detail.activity.attempts:detail.activity.grades}</dd>{detail.role==='student'&&<><dt>Submissions</dt><dd>{detail.activity.submissions}</dd></>}<dt>Forum posts</dt><dd>{detail.activity.posts}</dd></dl></section>
 </div>}
 {action.error&&<p role="alert" className="bu-form-warning">{action.error.message} <Button variant="outline" size="sm" onClick={()=>{action.clear();setConfirm(null);void q.refresh();}}>Reload application</Button></p>}
 {action.saved&&<p role="status">Application decision saved.</p>}
 </Modal>;
}
