import {rubricBandFromFields} from '../services/domain/overallBand';
import {OverallBandField} from '../components/exam/OverallBandField';
import {useState} from 'react';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {CompactSelect} from '../components/ui/CompactSelect';
import {rubricLabels} from '../components/exam/PracticePostContent';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure,type OwnedGrade,type GradePracticeInput} from '../services/domain/contracts';
const scores=Array.from({length:19},(_,i)=>(i/2).toFixed(1));
export function EditHistoryGrade({grade,revision,onClose,onSaved}:{grade:OwnedGrade;revision:number;onClose:()=>void;onSaved:()=>void}){
 const access=useRepositoryAccess();
 const [rubrics,setRubrics]=useState(grade.rubricScores?.length===4?grade.rubricScores.map(n=>n.toFixed(1)):['','','','']),[feedback,setFeedback]=useState(grade.feedback),[confirm,setConfirm]=useState(false);
 const band=rubricBandFromFields(rubrics);
 const labels=rubricLabels(grade.submissionSkill==='Speaking'?'Speaking':'Writing');
 const missing=[...labels.filter((_,i)=>!rubrics[i]),...(!feedback.trim()?['Feedback']:[])];
 const action=useRepositoryMutation<GradePracticeInput,OwnedGrade>((input,operationId)=>access.repositories.grading.reviseOwnGrade?.(grade.id,input,{expectedRevision:revision,operationId})??Promise.resolve(failure('unsupported','Editing feedback is unavailable.')),()=>onSaved());
 return <Modal open title="Edit grade" size="lg" onClose={()=>{if(!action.pending)onClose();}} footer={<><Button variant="outline" disabled={action.pending} onClick={confirm?()=>setConfirm(false):onClose}>{confirm?'Back':'Cancel'}</Button><Button busy={action.pending} disabled={missing.length>0||!!action.error} onClick={()=>{if(!confirm){setConfirm(true);return;}void action.run({bandScore:Number(band),rubricScores:rubrics.map(Number),feedback});}}>{confirm?'Confirm changes':'Save changes'}</Button></>}>
 <h3>{grade.submissionTitle??'Feedback record'}</h3><p>Update your assessment. The learner will receive {access.apiTransport?'an email':'a notification'}. This form does not display private submission content.</p>
 <div className="bu-rubric-form"><div className="bu-rubric-fields">{labels.map((label,i)=><label key={label}>{label}<CompactSelect className="inp" value={rubrics[i]} disabled={confirm||action.pending} onChange={e=>setRubrics(old=>old.map((v,j)=>i===j?e.target.value:v))}><option value="">Select band</option>{scores.filter(v=>!access.apiTransport||Number.isInteger(Number(v))).map(v=><option key={v}>{v}</option>)}</CompactSelect></label>)}</div><OverallBandField band={band}/><label>Feedback<textarea placeholder="Strengths, areas to improve, and a practical next step" className="inp" rows={5} value={feedback} maxLength={6000} disabled={confirm||action.pending} onChange={e=>setFeedback(e.target.value)}/></label>{missing.length>0&&<p className="bu-form-warning">Required: {missing.join(', ')}.</p>}{confirm&&<p role="status">Save the revised assessment and notify the learner?</p>}{action.error&&<p role="alert" className="bu-form-warning">{action.error.message} Close and reopen the record to refresh.</p>}</div></Modal>;
}
