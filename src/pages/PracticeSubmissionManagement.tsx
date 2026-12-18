import {useState} from 'react';
import {Modal} from '../components/ui/Modal';
import {Button} from '../components/ui/Button';
import {Feedback} from '../components/ui/Feedback';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {failure,type OwnedForumPost,type PracticeManagementInput} from '../services/domain/contracts';
import type {SubmissionVisibility} from '../types/submission';
export function PracticeSubmissionManagement({post,revision,onClose,onSaved}:{post:OwnedForumPost;revision:number;onClose:()=>void;onSaved:()=>void}){
 const access=useRepositoryAccess(),info=post.practiceOwner;
 const [mode,setMode]=useState<'menu'|'edit'|'visibility'|'delete'>('menu');
 const [answers,setAnswers]=useState(()=>info?.editableAnswers?.map(a=>({questionId:a.questionId,text:a.text??''}))??[]);
 const [visibility,setVisibility]=useState<SubmissionVisibility>(info?.visibility??'ONLY_ME');
 const action=useRepositoryMutation<PracticeManagementInput,OwnedForumPost>((input,id)=>access.repositories.forum.managePractice?.(post.id,input,{expectedRevision:revision,operationId:id})??Promise.resolve(failure('unsupported','Submission management is unavailable.')),()=>onSaved());
 const set=(next:typeof mode)=>{action.clear();setMode(next);};
 return <Modal open title={mode==='menu'?'Manage practice submission':mode==='edit'?'Edit Writing answers':mode==='visibility'?'Change visibility':'Delete practice submission?'} size={mode==='edit'?'lg':'sm'} onClose={()=>{if(!action.pending)onClose();}} closeOnBackdrop={!action.pending} footer={<><Button variant="outline" disabled={action.pending} onClick={()=>mode==='menu'?onClose():set('menu')}>{mode==='menu'?'Close':'Cancel'}</Button>{mode==='edit'&&<Button busy={action.pending} disabled={!answers.length||answers.some(a=>!a.text.trim())} onClick={()=>void action.run({kind:'edit',answers})}>Save answers</Button>}{mode==='visibility'&&<Button busy={action.pending} disabled={visibility===info?.visibility} onClick={()=>void action.run({kind:'visibility',visibility})}>Confirm visibility</Button>}{mode==='delete'&&<Button busy={action.pending} variant="destructive" onClick={()=>void action.run({kind:'delete'})}>Delete submission</Button>}</>}>
 {mode==='menu'&&<div className="bu-forum-form"><p>{post.title}</p>{info?.editableAnswers&&<Button variant="outline" onClick={()=>set('edit')}>Edit Writing answers</Button>}<Button variant="outline" onClick={()=>set('visibility')}>Change visibility</Button><Button variant="destructive" onClick={()=>set('delete')}>Delete submission</Button></div>}
 {mode==='edit'&&<div className="bu-forum-form">{answers.map((a,i)=><label key={a.questionId}>Question {i+1}: {info?.editableAnswers?.[i].prompt}<textarea className="inp" rows={7} value={a.text} maxLength={10000} disabled={action.pending} onChange={e=>setAnswers(old=>old.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/></label>)}</div>}
 {mode==='visibility'&&<div className="bu-forum-form"><label>Who can see this submission?<select className="inp" value={visibility} disabled={action.pending} onChange={e=>setVisibility(e.target.value as SubmissionVisibility)}><option value="ONLY_ME">Only me</option><option value="TEACHER_ONLY">Teacher only</option><option value="PUBLIC">Public</option></select></label><p>{visibility==='PUBLIC'?'Anyone can see this submission.':visibility==='TEACHER_ONLY'?'You and teachers can see it.':'Only you can see it.'} This uses local mock permissions.</p></div>}
 {mode==='delete'&&<p>The linked practice submission and forum post will be hidden. Your practice history is retained. This cannot be undone here.</p>}
 {action.error&&<Feedback tone="error">{action.error.message} Close and reopen the submission if the saved data changed.</Feedback>}
 </Modal>;
}
