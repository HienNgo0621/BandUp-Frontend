import {useCallback,useState} from 'react';
import {Link} from 'react-router-dom';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useAuth} from '../hooks/useAuth';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure,type ForumCommentView} from '../services/domain/contracts';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {Button} from '../components/ui/Button';
export function ForumComments({postId}:{postId:string}){
 const access=useRepositoryAccess(),{user}=useAuth();const query=useCallback((r:WorkspaceReads)=>r.forum.comments?.(postId)??Promise.resolve(failure('unsupported','Discussion replies are unavailable.')),[postId]);const q=useRepositoryQuery(query);
 const [body,setBody]=useState(''),[parent,setParent]=useState<string|null>(null);
 const mutation=useRepositoryMutation<{revision:number;body:string;parentId:string|null},ForumCommentView>((intent,operationId)=>access.repositories.forum.addComment?.(postId,{body:intent.body,parentId:intent.parentId},{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Replying is unavailable.')),()=>{setBody('');setParent(null);void q.refresh();});
 const rows=q.state.status==='ready'?q.state.value.data:[];const roots=rows.filter(r=>!r.parentId);const canWrite=(user?.role==='student'||user?.role==='teacher')&&!!access.repositories.forum.addComment;
 const render=(row:ForumCommentView,reply=false)=><article className={`ds-comment${reply?' ds-comment-reply':''}`} key={row.id}><div><strong>{row.authorName}</strong><time>{row.createdAt?new Date(row.createdAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):''}</time></div><p>{row.body}</p>{canWrite&&!reply&&<button type="button" className="ds-text-action" onClick={()=>{setParent(row.id);mutation.clear();}}>Reply</button>}</article>;
 return <section className="ds-comments"><h3>Discussion {q.state.status==='ready'?`(${rows.length})`:''}</h3>{q.state.status==='loading'?<p role="status">Loading replies…</p>:q.state.status==='error'?<p role="alert">{q.state.error.message} <Button size="sm" variant="outline" onClick={()=>void q.refresh()}>Retry</Button></p>:<>{roots.map(r=><div className="ds-comment-thread" key={r.id}>{render(r)}{rows.filter(c=>c.parentId===r.id).map(c=>render(c,true))}</div>)}{!rows.length&&<p>No replies yet.</p>}</>}
 {canWrite?<form className="ds-reply-form" onSubmit={e=>{e.preventDefault();if(q.state.status==='ready'&&body.trim()&&!mutation.pending)void mutation.run({revision:q.state.value.revision,body,parentId:parent});}}>{parent&&<div className="ds-reply-target">Replying to {rows.find(r=>r.id===parent)?.authorName??'comment'} <button type="button" className="ds-text-action" onClick={()=>setParent(null)}>Cancel reply</button></div>}<label>Your reply<textarea className="inp" rows={3} maxLength={2000} required value={body} onChange={e=>setBody(e.target.value)}/></label>{mutation.error&&<p role="alert">{mutation.error.message} <Button size="sm" variant="outline" onClick={()=>void q.refresh()}>Reload</Button></p>}<Button type="submit" size="sm" disabled={!body.trim()||mutation.pending||q.state.status!=='ready'}>{mutation.pending?'Sending…':'Post reply'}</Button></form>:!user?<p><Link to="/login">Log in</Link> to join the discussion.</p>:null}</section>;
}
