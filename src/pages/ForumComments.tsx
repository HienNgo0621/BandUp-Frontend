import {useApiRead} from '../hooks/useApiRead';
import {useApiAction} from '../hooks/useApiAction';
import {useCallback,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useAuth} from '../hooks/useAuth';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure,type ForumCommentView} from '../services/domain/contracts';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {Button} from '../components/ui/Button';
const noComments:ForumCommentView[]=[];
export function ForumComments({postId,allowReply,onReply}:{postId:string;allowReply?:boolean;onReply?:()=>void}){
 const access=useRepositoryAccess(),{user}=useAuth();const query=useCallback((r:WorkspaceReads)=>r.forum.comments?.(postId)??Promise.resolve(failure('unsupported','Discussion replies are unavailable.')),[postId]);const q=useRepositoryQuery(query,!access.apiTransport);
 const [body,setBody]=useState(''),[parent,setParent]=useState<string|null>(null),[sort,setSort]=useState('relevant');const composer=useRef<HTMLTextAreaElement>(null);
 const mutation=useRepositoryMutation<{revision:number;body:string;parentId:string|null},ForumCommentView>((intent,operationId)=>access.repositories.forum.addComment?.(postId,{body:intent.body,parentId:intent.parentId},{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Replying is unavailable.')),()=>{setBody('');setParent(null);void q.refresh();});
 const like=useRepositoryMutation<{id:string;liked:boolean;revision:number},ForumCommentView>((intent,operationId)=>access.repositories.forum.likeComment?.(postId,intent.id,intent.liked,{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Comment reactions are unavailable.')),()=>{void q.refresh();});
 const api=access.apiForum;
 const load=useCallback((signal:AbortSignal)=>api?.comments(postId,signal)
   ?? Promise.resolve(failure('unsupported','Discussion replies are unavailable.')),[api,postId]);
 const remote=useApiRead(load,Boolean(access.apiTransport));
 const action=useApiAction();
 const rows=api ? remote.result?.ok ? remote.result.value : noComments : q.state.status==='ready'?q.state.value.data:noComments;
 const ready=api ? remote.result?.ok : q.state.status==='ready';
 const loading=api ? !remote.result : q.state.status==='loading';
 const error=api ? remote.result&&!remote.result.ok ? remote.result.error : undefined : q.state.status==='error' ? q.state.error : undefined;
 const refresh=()=>api ? remote.retry() : void q.refresh();
 function reply() {
   if (!ready || !body.trim() || mutation.pending || like.pending || action.pending) return;
   if (api && allowReply) void action.run(signal=>api.reply(postId,body,parent,signal),()=>{
     setBody('');setParent(null);remote.retry();onReply?.();
   });
   else if (!api && q.state.status==='ready') void mutation.run({revision:q.state.value.revision,body,parentId:parent});
 }
 function vote(row:ForumCommentView) {
   if (api) void action.run(signal=>api.voteComment(row.id,!row.viewerLiked,signal),remote.retry);
   else if(q.state.status==='ready') void like.run({id:row.id,liked:!row.viewerLiked,revision:q.state.value.revision});
 }
 const {roots,replies}=useMemo(()=>{const roots=rows.filter(r=>!r.parentId).sort((a,b)=>(sort==='relevant'?(b.reactionCount??0)-(a.reactionCount??0):0)||(sort==='oldest'?(a.createdAt??0)-(b.createdAt??0):(b.createdAt??0)-(a.createdAt??0))||a.id.localeCompare(b.id));const replies=new Map<string,ForumCommentView[]>();for(const row of rows)if(row.parentId){const list=replies.get(row.parentId)??[];list.push(row);replies.set(row.parentId,list);}return {roots,replies};},[rows,sort]);
 const authorized=(user?.role==='student'||user?.role==='teacher')&&user.status==='active';const canWrite=authorized&&(api?Boolean(allowReply):!!access.repositories.forum.addComment);const canLike=authorized&&(Boolean(api)||canWrite&&!!access.repositories.forum.likeComment);
 const render=(row:ForumCommentView,reply=false)=><article className={`bu-comment-line${reply?' bu-comment-child':''}`} key={row.id}><span className="bu-comment-avatar" aria-hidden="true">{row.authorName.trim().slice(0,2).toUpperCase()||'?'}</span><div className="bu-comment-main"><div className="bu-comment-bubble"><strong>{row.authorName}</strong><p>{row.body}</p></div><div className="bu-comment-actions"><time>{row.createdAt?new Date(row.createdAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):''}</time>{canLike&&<button type="button" aria-pressed={!!row.viewerLiked} disabled={like.pending||mutation.pending||action.pending} onClick={()=>vote(row)}>{row.viewerLiked?'Liked':'Like'}</button>}{canWrite&&!reply&&<button type="button" onClick={()=>{setParent(row.id);mutation.clear();composer.current?.focus();}}>Reply</button>}{(row.reactionCount??0)>0&&<span className="bu-comment-reaction"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21 3.2 12.3a5.5 5.5 0 0 1 7.8-7.8L12 5.6l1-1.1a5.5 5.5 0 0 1 7.8 7.8Z"/></svg>{row.reactionCount}</span>}</div></div></article>;
 return <section className="ds-comments bu-social-comments"><div className="bu-comment-heading"><h3>Discussion {ready?`(${rows.length})`:''}</h3><select className="inp" aria-label="Sort comments" value={sort} onChange={e=>setSort(e.target.value)}><option value="relevant">Most relevant</option><option value="newest">Newest</option><option value="oldest">Oldest</option></select></div>{loading?<p role="status">Loading replies…</p>:error?<p role="alert">{error.message} <Button size="sm" variant="outline" onClick={refresh}>Retry</Button></p>:<>{roots.map(r=><div className="ds-comment-thread" key={r.id}>{render(r)}{(replies.get(r.id)??[]).map(c=>render(c,true))}</div>)}{!rows.length&&<p>No replies yet.</p>}</>}{action.error&&<p role="alert">{action.error.message} <Button size="sm" variant="outline" onClick={refresh}>Refresh</Button></p>}{like.error&&<p role="alert">{like.error.message} <button type="button" onClick={()=>{like.clear();void q.refresh();}}>Refresh</button></p>}
 {canWrite?<form className="ds-reply-form bu-comment-composer" onSubmit={e=>{e.preventDefault();reply();}}>{parent&&<div className="ds-reply-target">Replying to {rows.find(r=>r.id===parent)?.authorName??'comment'} <button type="button" className="ds-text-action" onClick={()=>setParent(null)}>Cancel reply</button></div>}<div className="bu-compose-line"><span className="bu-comment-avatar" aria-hidden="true">{user?.name.trim().slice(0,2).toUpperCase()||'?'}</span><div className="bu-compose-box"><textarea ref={composer} aria-label="Your reply" className="inp" rows={2} maxLength={2000} required placeholder={`Comment as ${user?.name??'you'}`} value={body} onChange={e=>setBody(e.target.value)}/><button type="submit" aria-label="Post reply" title="Post reply" disabled={!body.trim()||mutation.pending||like.pending||action.pending||!ready}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2"/></svg></button></div></div>{mutation.error&&<p role="alert">{mutation.error.message} <Button size="sm" variant="outline" onClick={()=>void q.refresh()}>Reload</Button></p>}</form>:!user?<p><Link to="/login">Log in</Link> to join the discussion.</p>:null}</section>;
}
