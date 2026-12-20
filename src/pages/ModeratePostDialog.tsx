import {useState} from 'react';
import type {PostModerationAction} from '../types/forum';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure,type PostModerationResult} from '../services/domain/contracts';

export interface ModerationIntent {postId:string;title:string;action:PostModerationAction;revision:number;reason?:string}
const labels={warn:'Warn author',hide:'Hide post',delete:'Delete post'};
export function ModeratePostDialog({intent,onClose,onSaved}:{intent:ModerationIntent;onClose:()=>void;onSaved:(result:PostModerationResult)=>void}){
 const {repositories}=useRepositoryAccess();
 const [reason,setReason]=useState(intent.reason??''),[attempted,setAttempted]=useState(false);
 const invalid=!reason.trim()||reason.trim().length>1000;
 const mutation=useRepositoryMutation<string,PostModerationResult>((value,operationId)=>repositories.forum.moderatePost?.(intent.postId,{action:intent.action,reason:value},{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Post moderation is unavailable.')),(commit)=>onSaved(commit.value));
 const close=()=>{if(!mutation.pending)onClose();};
 return <Modal open title={labels[intent.action]+'?'} size="sm" closeOnBackdrop={!mutation.pending} onClose={close} footer={<><Button variant="outline" disabled={mutation.pending} onClick={close}>Cancel</Button>{mutation.error?.code==='conflict'?<Button variant="outline" onClick={close}>Close and reopen</Button>:<Button variant={intent.action==='warn'?'primary':'destructive'} busy={mutation.pending} onClick={()=>{setAttempted(true);if(!invalid)void mutation.run(reason.trim());}}>{labels[intent.action]}</Button>}</>}>
  <div className="bu-moderation-confirm"><p><strong>{intent.title}</strong></p><p>{intent.action==='warn'?'The author will receive a warning. The post stays visible.':'This post will disappear from the Forum and remain in the moderation archive for 30 days. Existing grades and practice history are retained.'}</p><label>Reason <span className="bu-required">*</span><textarea className="inp" rows={4} maxLength={1000} value={reason} disabled={mutation.pending} onChange={e=>{setReason(e.target.value);setAttempted(false);mutation.clear();}} aria-invalid={attempted&&invalid} placeholder="Explain the moderation decision"/></label>{attempted&&invalid&&<p role="alert" className="bu-form-warning">Enter a reason for this action.</p>}<small>The author will receive a notification with this reason.</small>{mutation.error&&<p role="alert" className="bu-form-warning">{mutation.error.message}</p>}</div>
 </Modal>;
}
