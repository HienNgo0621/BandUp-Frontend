import {CompactSelect} from '../components/ui/CompactSelect';
import {Icon} from '../components/ui/Icon';
import {Modal} from '../components/ui/Modal';
import {ForumImages} from '../components/exam/PracticePostContent';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure,type ModerationItem,type ModerationArchiveItem} from '../services/domain/contracts';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {Heading} from './WorkspaceViews';
import {Button} from '../components/ui/Button';
import {DataTable,StatusBadge} from '../components/ui/DesignSystem';
import {ModeratePostDialog,type ModerationIntent} from './ModeratePostDialog';
import type {PostModerationAction} from '../types/forum';
const select=(r:WorkspaceReads)=>r.forum.reports?.()??Promise.resolve(failure('unsupported','Report review is unavailable.'));
const archive=(r:WorkspaceReads)=>r.forum.moderationArchive?.()??Promise.resolve(failure('unsupported','Archive is unavailable.'));
const date=(value:number)=>new Date(value).toLocaleDateString('en-GB');
export function ModerationPage(){
 const access=useRepositoryAccess(),q=useRepositoryQuery(select),arch=useRepositoryQuery(archive);
 const [tab,setTab]=useState<'reports'|'archive'>('reports'),[filter,setFilter]=useState('open'),[archiveFilter,setArchiveFilter]=useState('all'),[message,setMessage]=useState(''),[selected,setSelected]=useState<string|null>(null),[selectedArchive,setSelectedArchive]=useState<string|null>(null),[confirm,setConfirm]=useState<ModerationIntent|null>(null);
 const mutation=useRepositoryMutation<{id:string;revision:number},ModerationItem[]>((intent,operationId)=>access.repositories.forum.reviewReport?.(intent.id,'dismiss',{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Review unavailable.')),(commit)=>{q.acceptCommit({revision:commit.revision,data:commit.value});setMessage('Report reviewed.');});
 const all=q.state.status==='ready'?q.state.value.data:[],rows=all.filter(r=>filter==='all'||r.status===filter),post=all.find(r=>r.id===selected);
 const archived=arch.state.status==='ready'?arch.state.value.data.filter(r=>r.expiresAt>Date.now()):[],archiveRows=archived.filter(r=>archiveFilter==='all'||r.status===archiveFilter),archivePost=archived.find(r=>r.postId===selectedArchive);
 const start=(r:ModerationItem,action:PostModerationAction)=>{if(q.state.status!=='ready'||!r.postId||!r.title||!r.canHide)return;setSelected(null);setConfirm({postId:r.postId,title:r.title,action,revision:q.state.value.revision,reason:r.reason+(r.detail?': '+r.detail:'')});};
 const deleteHidden=(r:ModerationArchiveItem)=>{if(arch.state.status!=='ready'||r.status!=='hidden')return;setSelectedArchive(null);setConfirm({postId:r.postId,title:r.title,action:'delete',revision:arch.state.value.revision,reason:r.reason});};
 const refresh=()=>{void q.refresh();void arch.refresh();};
 return <section className="bu-moderation">
  <Heading intro name="Moderation" text="Review community reports and manage posts."/>
  <div className="bu-moderation-tabs" aria-label="Moderation views"><Button variant={tab==='reports'?'soft':'outline'} aria-pressed={tab==='reports'} onClick={()=>{setTab('reports');setMessage('');}}>Community reports</Button><Button variant={tab==='archive'?'soft':'outline'} aria-pressed={tab==='archive'} onClick={()=>{setTab('archive');setMessage('');void arch.refresh();}}>Archived posts <span className="bu-archive-count">{arch.state.status==='ready'?archived.length:'—'}</span></Button></div>
  {message&&<p role="status">{message}</p>}
  {tab==='reports'?<div className="card bu-moderation-card"><header className="ds-panel-head bu-moderation-filter"><h2>Community reports</h2><label>Status <CompactSelect className="inp" value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All reports</option></CompactSelect></label></header>
   {mutation.error&&<p role="alert">{mutation.error.message} <Button variant="outline" size="sm" onClick={()=>{mutation.clear();void q.refresh();}}>Reload</Button></p>}
   {q.state.status==='loading'?<p role="status">Loading reports…</p>:q.state.status==='error'?<p role="alert">{q.state.error.message} <Button size="sm" variant="outline" onClick={()=>void q.refresh()}>Retry</Button></p>:rows.length?
   <DataTable className="bu-moderation-table"><thead><tr><th>Reported discussion</th><th>Reason</th><th>Reported on</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}>
    <td>{r.title?<><button type="button" className="bu-record-link bu-report-title" onClick={()=>setSelected(r.id)}>{r.title}</button><button type="button" className="bu-report-open" onClick={()=>setSelected(r.id)}>View reported content <Icon name="arrow-right" size={15}/></button></>:<strong>Content unavailable</strong>}</td>
    <td>{r.reason}{r.detail&&<p className="bu-report-reason-detail">{r.detail}</p>}</td>
    <td>{r.createdAt?date(r.createdAt):'—'}</td>
    <td><span className="bu-report-status" data-status={r.status}><span aria-hidden="true"/>{r.status}</span></td>
    <td>{r.status==='open'?<div className="bu-moderation-actions"><Button variant="outline" size="sm" disabled={mutation.pending} onClick={()=>{if(q.state.status==='ready')void mutation.run({id:r.id,revision:q.state.value.revision});}}>Dismiss</Button>{r.canHide&&<Button variant="destructive" size="sm" disabled={mutation.pending} onClick={()=>start(r,'hide')}>Hide post</Button>}</div>:<span className="bu-decision-complete">—</span>}</td>
   </tr>)}</tbody></DataTable>:<p className="bu-analysis-empty">No reports match this status.</p>}
  </div>:<div className="card bu-moderation-card"><header className="ds-panel-head bu-moderation-filter"><div><h2>Archived posts</h2><small>Hidden and deleted posts are available for 30 days.</small></div><label>Status <CompactSelect className="inp" value={archiveFilter} onChange={e=>setArchiveFilter(e.target.value)}><option value="all">All archived</option><option value="hidden">Hidden</option><option value="deleted">Deleted</option></CompactSelect></label></header>
   {arch.state.status==='loading'?<p role="status">Loading archive…</p>:arch.state.status==='error'?<p role="alert">{arch.state.error.message} <Button variant="outline" size="sm" onClick={()=>void arch.refresh()}>Retry</Button></p>:archiveRows.length?
   <DataTable className="bu-moderation-table bu-archive-table"><thead><tr><th>Discussion</th><th>Reason</th><th>Archived on</th><th>Expires on</th><th>Status</th><th>Action</th></tr></thead><tbody>{archiveRows.map(r=><tr key={r.postId}><td><button type="button" className="bu-record-link bu-report-title" onClick={()=>setSelectedArchive(r.postId)}>{r.title}</button><small>{r.authorName??'BandUp member'} · {r.visibility==='PUBLIC'?'Public':'Private'}</small></td><td>{r.reason??'Removed by author or earlier review'}</td><td>{date(r.removedAt)}</td><td>{date(r.expiresAt)}</td><td><span className="bu-report-status" data-status={r.status}><span aria-hidden="true"/>{r.status}</span></td><td><div className="bu-moderation-actions"><Button variant="outline" size="sm" onClick={()=>setSelectedArchive(r.postId)}>View</Button>{r.status==='hidden'&&<Button variant="destructive" size="sm" onClick={()=>deleteHidden(r)}>Delete</Button>}</div></td></tr>)}</tbody></DataTable>:<p className="bu-analysis-empty">No archived posts match this status.</p>}
  </div>}
  <Modal open={!!selected} title="Reported discussion" size="lg" onClose={()=>setSelected(null)} footer={<><Button variant="outline" onClick={()=>setSelected(null)}>Close</Button>{post?.canHide&&post.postId&&<><Link className="btn b4" to={'/workspace/admin/forum?post='+encodeURIComponent(post.postId)}>Open in Forum</Link><Button variant="outline" onClick={()=>start(post,'warn')}>Warn author</Button><Button variant="destructive" onClick={()=>start(post,'hide')}>Hide post</Button><Button variant="destructive" onClick={()=>start(post,'delete')}>Delete post</Button></>}</>}>
   {post?.title?<div className="bu-reported-preview"><h3>{post.title}</h3><div className="bu-reported-meta"><StatusBadge status={post.status}/>{post.createdAt?date(post.createdAt):null}</div><p className="bu-reported-body">{post.body}</p><ForumImages refs={post.imageRefs}/><section><h4>Report reason</h4><p>{post.reason}</p>{post.detail&&<p>{post.detail}</p>}</section></div>:<p role="status">This discussion is no longer available for moderation preview.</p>}
  </Modal>
  <Modal open={!!selectedArchive} title="Archived discussion" size="lg" onClose={()=>setSelectedArchive(null)} footer={<><Button variant="outline" onClick={()=>setSelectedArchive(null)}>Close</Button>{archivePost?.status==='hidden'&&<Button variant="destructive" onClick={()=>deleteHidden(archivePost)}>Delete post</Button>}</>}>
   {archivePost?<div className="bu-reported-preview"><h3>{archivePost.title}</h3><div className="bu-reported-meta"><StatusBadge status={archivePost.status}/><span>Expires {date(archivePost.expiresAt)}</span></div><p className="bu-reported-body">{archivePost.body}</p><ForumImages refs={archivePost.imageRefs}/>{archivePost.reason&&<section><h4>Reason</h4><p>{archivePost.reason}</p></section>}</div>:<p role="status">This archived post is no longer available.</p>}
  </Modal>
  {confirm&&<ModeratePostDialog intent={confirm} onClose={()=>{setConfirm(null);refresh();}} onSaved={()=>{setConfirm(null);setMessage('Moderation action saved.');refresh();}}/>}
 </section>;
}
