import {rubricBandFromFields} from '../services/domain/overallBand';
import {OverallBandField} from '../components/exam/OverallBandField';
import {CompactSelect} from '../components/ui/CompactSelect';
import {useState} from 'react';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {useToast} from '../components/ui/Toast';
import {failure,type GradePracticeInput,type OwnedForumPost,type OwnedGrade} from '../services/domain/contracts';
import {PracticePostContent,rubricLabels} from '../components/exam/PracticePostContent';
const scores=Array.from({length:19},(_,i)=>(i/2).toFixed(1));
/** Grading lives on a visible Forum submission, not in a separate queue. */
export function ForumGradingDialog({post:initialPost,revision,onClose,onSaved}:{post:OwnedForumPost;revision:number;onClose:()=>void;onSaved:()=>void}){
 const access=useRepositoryAccess(),{showToast}=useToast();const [post,setPost]=useState(initialPost),[reloadError,setReloadError]=useState(''),[reloading,setReloading]=useState(false);
 const editing=post.gradeEditable===true;const prior=editing?post.practiceGrade:undefined;const existingSkill=post.assessmentSkill??post.skill;const [assessmentSkill,setAssessmentSkill]=useState<'Writing'|'Speaking'|''>(existingSkill==='Writing'||existingSkill==='Speaking'?existingSkill:'');
 const [rubrics,setRubrics]=useState(prior?.rubricScores?.length===4?prior.rubricScores.map(n=>n.toFixed(1)):['','','','']),[feedback,setFeedback]=useState(prior?.feedback??''),[confirm,setConfirm]=useState(false);
 const band=rubricBandFromFields(rubrics);
 const action=useRepositoryMutation<{postId:string;revision:number;input:GradePracticeInput},OwnedGrade>((intent,operationId)=>access.repositories.grading.gradePractice?.(intent.postId,intent.input,{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Grading is unavailable.')),()=>{showToast(editing?'Feedback updated':'Feedback published','success');onSaved();});
 const reload=async()=>{if(reloading)return;setReloading(true);setReloadError('');try{const r=await access.repositories.forum.get(post.id);if(!r.ok){setReloadError(r.error.message);return;}if(!(r.value.reviewable||r.value.gradeEditable)){setReloadError('This submission is no longer available for grading.');return;}setPost(r.value);setConfirm(false);action.clear();}finally{setReloading(false);}};
 const valid=assessmentSkill!==''&&band!==''&&rubrics.every(Boolean)&&feedback.trim().length>0;
 const missing=[...(!assessmentSkill?['Assessment skill']:[]),...rubricLabels(assessmentSkill).filter((_,i)=>!rubrics[i]),...(!feedback.trim()?['Feedback']:[])];
 const close=()=>{if(!action.pending)onClose();};
 return <Modal open title={editing?'Edit grade':'Grade submission'} size="xl" className="bu-grade-modal" closeOnBackdrop={false} onClose={close} footer={<><Button variant="outline" disabled={action.pending} onClick={confirm?()=>setConfirm(false):close}>{confirm?'Back to assessment':'Cancel'}</Button><Button disabled={!valid||action.pending||!!action.error} busy={action.pending} onClick={()=>{if(!confirm){setConfirm(true);return;}void action.run({postId:post.id,revision,input:{...(access.apiTransport?{apiEditedAt:post.apiEditedAt}:{}),...(editing?{editExisting:true}:{}),...(assessmentSkill?{assessmentSkill}:{}),bandScore:Number(band),rubricScores:rubrics.map(Number),feedback}});}}>{confirm?'Confirm feedback':editing?'Save changes':'Publish feedback'}</Button></>}>
 <div className="bu-grading-detail"><section className="bu-grade-submission"><h3>{post.title}</h3><p className="bu-grade-author">{post.authorName} · {post.skill}</p><PracticePostContent post={post}/></section>
 <section className="bu-rubric-form"><h3>Assessment</h3>{!existingSkill&&<label>Assessment skill <CompactSelect className="inp" value={assessmentSkill} disabled={confirm||action.pending} onChange={e=>{const v=e.target.value;setAssessmentSkill(v==='Writing'||v==='Speaking'?v:'');setRubrics(['','','','']);}}><option value="">Select skill</option><option value="Writing">Writing</option><option value="Speaking">Speaking</option></CompactSelect></label>}<div className="bu-rubric-fields">{rubricLabels(assessmentSkill).map((label,i)=><label key={label}>{label}<CompactSelect className="inp" value={rubrics[i]} disabled={confirm||action.pending} onChange={e=>setRubrics(old=>old.map((v,j)=>i===j?e.target.value:v))}><option value="">Select band</option>{scores.filter(v=>!access.apiTransport||Number.isInteger(Number(v))).map(v=><option key={v}>{v}</option>)}</CompactSelect></label>)}</div>
 <OverallBandField band={band}/>
 <label>Feedback<textarea className="inp" rows={5} maxLength={6000} disabled={confirm||action.pending} value={feedback} onChange={e=>setFeedback(e.target.value)} placeholder="Strengths, areas to improve, and a practical next step"/></label>
 <small>Feedback is visible to the learner and the reviewing teacher.</small>{missing.length>0&&<p className="bu-form-warning" role="status">Required: {missing.join(', ')}.</p>}
 {action.error&&<p role="alert">{action.error.message} {access.apiTransport?<Button variant="outline" size="sm" disabled={reloading} onClick={()=>void reload()}>Reload submission and keep draft</Button>:"Close and reopen the submission to refresh its revision."}</p>}{reloadError&&<p role="alert">{reloadError}</p>}{confirm&&<div className="bu-grade-confirm" role="status"><b>Publish band {band} and feedback?</b><p>{editing?'This updates your existing review and notifies the learner.':'This records one review for this submission.'}</p></div>}</section></div></Modal>;
}
