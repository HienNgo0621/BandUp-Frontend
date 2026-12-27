import {forumVisibilityLabel} from '../services/domain/forumPolicy';
import {useState} from 'react';
import {Modal} from '../components/ui/Modal';
import {Button} from '../components/ui/Button';
import {Feedback} from '../components/ui/Feedback';
import {Icon} from '../components/ui/Icon';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {failure,type OwnedForumPost,type PracticeManagementInput} from '../services/domain/contracts';
import type {SubmissionVisibility} from '../types/submission';

export function AudienceOptions({visibility,change,disabled=false}:{visibility:SubmissionVisibility;change:(value:SubmissionVisibility)=>void;disabled?:boolean}){
 return <fieldset className="bu-audience-options"><legend>Who can see your post?</legend>{(['PUBLIC','PRIVATE'] as const).map(v=><label key={v}><span className="bu-audience-icon"><Icon name={v==='PUBLIC'?'globe':'lock'} size={21}/></span><span><strong>{v==='PUBLIC'?'Public':'Private'}</strong><small>{v==='PUBLIC'?'Anyone can see this post.':'Only you and administrators can see this post.'}</small></span><input type="radio" name="post-audience" checked={visibility===v} disabled={disabled} onChange={()=>change(v)}/></label>)}{!['PUBLIC','PRIVATE'].includes(visibility)&&<small>Current audience: {forumVisibilityLabel(visibility)}. This audience remains unchanged unless you select a new one.</small>}</fieldset>;
}
export function PracticeSubmissionManagement({post,revision,onClose,onSaved,mode='edit'}:{post:OwnedForumPost;revision:number;onClose:()=>void;onSaved:(deleted?:boolean)=>void;mode?:'edit'|'visibility'|'delete'}){
 const access=useRepositoryAccess(),info=post.practiceOwner;
 const [deleting,setDeleting]=useState(mode==='delete'),[answers,setAnswers]=useState(()=>info?.editableAnswers?.map(a=>({questionId:a.questionId,text:a.text??''}))??[]);
 const [title,setTitle]=useState(post.title),[tags,setTags]=useState(post.tags.join(', '));
 const [visibility,setVisibility]=useState<SubmissionVisibility>(post.visibility??'PRIVATE');
 const action=useRepositoryMutation<PracticeManagementInput,OwnedForumPost>((input,id)=>access.repositories.forum.managePractice?.(post.id,input,{expectedRevision:revision,operationId:id})??Promise.resolve(failure('unsupported','Submission editing is unavailable.')),(_result,input)=>onSaved(input.kind==='delete'));
 const save=()=>void action.run(mode==='visibility'?{kind:'visibility',visibility}:answers.length?{kind:'edit',answers,...(!access.apiTransport?{title,tags:tags.split(',').map(x=>x.trim()).filter(Boolean)}:{})}:{kind:'metadata',title,tags:tags.split(',').map(x=>x.trim()).filter(Boolean)});
 return <Modal open title={deleting?'Delete submission?':mode==='visibility'?'Edit audience':'Edit post'} size={deleting||mode==='visibility'?'sm':'lg'} className="bu-post-editor-modal" onClose={()=>{if(!action.pending)onClose();}} closeOnBackdrop={!action.pending} footer={<>{!access.apiTransport&&!deleting&&mode==='edit'&&info?.canDelete&&<Button variant="destructive" className="bu-danger-outline" size="sm" disabled={action.pending} onClick={()=>{action.clear();setDeleting(true);}}>Delete post</Button>}<Button variant="outline" disabled={action.pending} onClick={()=>deleting&&mode!=='delete'?(action.clear(),setDeleting(false)):onClose()}>Cancel</Button>{deleting?<Button variant="destructive" busy={action.pending} onClick={()=>void action.run({kind:'delete'})}>Delete submission</Button>:<Button busy={action.pending} disabled={mode==='visibility'?visibility===post.visibility:!!access.apiTransport&&!answers.length||!title.trim()||answers.some(a=>!a.text.trim())} onClick={save}>Save changes</Button>}</>}>
 {deleting?<p>The linked submission and forum post will be hidden. Your practice history is retained.</p>:mode==='visibility'?<AudienceOptions visibility={visibility} change={setVisibility} disabled={action.pending}/>:<div className="bu-forum-form">{!access.apiTransport&&<>{!title.trim()&&<p className="bu-form-warning">Title is required.</p>}<label>Title<input placeholder="Enter a title for your submission" className="inp" value={title} readOnly={!!access.apiTransport} maxLength={160} onChange={e=>setTitle(e.target.value)}/></label><label>Tags<input placeholder="e.g. writing, task 2" className="inp" value={tags} readOnly={!!access.apiTransport} maxLength={200} onChange={e=>setTags(e.target.value)}/></label></>}{answers.map((a,i)=><label key={a.questionId}>Question {i+1}: {info?.editableAnswers?.[i].prompt}<textarea placeholder="Write your response here" className="inp" rows={5} value={a.text} maxLength={10000} disabled={action.pending} onChange={e=>setAnswers(old=>old.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/></label>)}{!answers.length&&<p className="bu-support-note"><Icon name="lock" size={16}/> {post.graded?'The assessed answers and grade are retained.':'The original recording is retained.'} You can update the post title and tags.</p>}</div>}
 {action.error&&<Feedback tone="error">{action.error.message} Close and reopen the submission if the saved data changed.</Feedback>}
 </Modal>;
}
