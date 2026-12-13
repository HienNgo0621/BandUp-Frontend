import {StatusBadge} from '../components/ui/DesignSystem';
import { useState,useEffect,useRef } from 'react';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { newTest,type AuthorTest } from '../services/domain/questionAuthoring';
import { MockTestDraftEditor } from '../features/question-bank/MockTestDraftEditor';
import type { MockTestDraft } from '../services/domain/mockTestDraft';
import { QuestionBankEditor } from '../features/question-bank/QuestionBankEditor';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import type { WorkspaceReads } from '../services/repositories/revisionAccess';
import { failure, type ContentSummary, type Result } from '../services/domain/contracts';
import type { Revisioned } from '../services/repositories/revisionAccess';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Empty } from './WorkspaceViews';
import '../styles/question-bank-inventory.css';
import {TestLifecycleDialog} from '../features/question-bank/TestLifecycleDialog';

const readInventory=(r:WorkspaceReads):Promise<Result<Revisioned<ContentSummary[]>>>=>r.content.managed?.()??Promise.resolve(failure('unsupported','Question Bank management is unavailable.'));
export function QuestionBankInventory(){
 const q=useRepositoryQuery(readInventory);
 const access=useRepositoryAccess();
 const [editor,setEditor]=useState<{test:AuthorTest;revision:number;isNew:boolean}|null>(null);
 const [mockEditor,setMockEditor]=useState<{draft:MockTestDraft;revision:number;sets:ContentSummary[]}|null>(null);
 const [opening,setOpening]=useState(false),[openError,setOpenError]=useState('');
 const [lifecycle,setLifecycle]=useState<{row:ContentSummary;revision:number}|null>(null);const [lifeMessage,setLifeMessage]=useState('');
 const live=useRef(true);const request=useRef(0);
 useEffect(()=>{live.current=true;return()=>{live.current=false;++request.current;};},[]);
 async function openTest(id:string){const n=++request.current;setOpening(true);setOpenError('');try{const read=access.reads.content.authoring;if(!read)throw Error('Editor is unavailable.');const result=await read(id);if(!live.current||n!==request.current)return;if(!result.ok){setOpenError(result.error.message);return;}setEditor({test:result.value.data,revision:result.value.revision,isNew:false});}catch(e){if(live.current&&n===request.current)setOpenError(e instanceof Error?e.message:'Could not open the test.');}finally{if(live.current&&n===request.current)setOpening(false);}}

 const [search,setSearch]=useState(''),[skill,setSkill]=useState(''),[status,setStatus]=useState('');
 const all=q.state.status==='ready'?q.state.value.data:[];
 const skills=[...new Set(all.map(row=>row.skill))].sort(),statuses=[...new Set(all.map(row=>row.status))].sort();
 const rows=all.filter(row=>(!skill||row.skill===skill)&&(status?row.status===status:row.status!=='Deleted')&&`${row.title} ${row.source??''} ${row.id} ${row.lifecycle?.tags.join(' ')??''}`.toLowerCase().includes(search.trim().toLowerCase()));
 if(mockEditor)return <MockTestDraftEditor key={mockEditor.draft.id} initial={mockEditor.draft} revision={mockEditor.revision} sets={mockEditor.sets} onClose={()=>{setMockEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 if(editor)return <QuestionBankEditor key={editor.test.id} initial={editor.test} revision={editor.revision} isNew={editor.isNew} onClose={()=>{setEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 return <section className="qb-inventory"><div className="qb-inventory-create"><h1>Question Bank</h1><div className="qb-inline"><Button variant="outline" disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveMockDraft} onClick={()=>{if(q.state.status==='ready')setMockEditor({draft:{id:crypto.randomUUID(),title:'',components:[]},revision:q.state.value.revision,sets:all});}}>+ Create mock test</Button><Button disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveAuthoring} onClick={()=>{if(q.state.status==='ready')setEditor({test:newTest(),revision:q.state.value.revision,isNew:true});}}>+ Create test</Button></div></div>{openError&&<p role="alert">{openError}</p>}{opening&&<p role="status">Opening test…</p>}
  {q.state.status==='loading'?<p role="status">Loading question sets…</p>:q.state.status==='error'?<Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={()=>{void q.refresh();}}>Try again</Button></Card>:<>
  <Card className="qb-inventory-filters"><label>Search<input type="search" className="inp" value={search} placeholder="Search title or source" onChange={e=>setSearch(e.target.value)}/></label><label>Skill<select className="inp" value={skill} onChange={e=>setSkill(e.target.value)}><option value="">All skills</option>{skills.map(v=><option key={v}>{v}</option>)}</select></label><label>Status<select className="inp" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All active / archived</option>{statuses.map(v=><option key={v}>{v}</option>)}</select></label><span role="status">{rows.length} of {all.length} sets</span></Card>
  {rows.length?<Card className="qb-inventory-list"><div className="qb-inventory-scroll" tabIndex={0} role="region" aria-label="Question sets"><table><thead><tr><th scope="col">Title / source</th><th scope="col">Skill</th><th scope="col">Questions</th><th scope="col">Status</th><th scope="col">Practice readiness</th><th scope="col">Actions</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><strong>{row.title}</strong><small>{row.source||'Not specified'}</small><span className="bu-life-meta">Version {row.lifecycle?.version??1} · {row.attemptCount??0} attempts{row.lifecycle?.tags.length?` · ${row.lifecycle.tags.join(', ')}`:''}</span></td><td>{row.skill}</td><td>{row.questionCount??'—'}</td><td><StatusBadge status={row.status}/></td><td>{(row.skill==='Reading'||row.skill==='Listening')?(row.readingReady?'Ready':'Not available'):'Not connected'}</td><td><div className="bu-life-actions">{row.status==='Draft'&&row.mockDraft&&<Button size="sm" variant="outline" disabled={opening} onClick={()=>{if(q.state.status==='ready'&&row.mockDraft)setMockEditor({draft:row.mockDraft,revision:q.state.value.revision,sets:all});}}>Edit mock draft</Button>}{row.status!=='Deleted'&&row.authoringAvailable&&<Button size="sm" variant="outline" disabled={opening} onClick={()=>void openTest(row.id)}>{row.status==='Draft'?'Edit draft':'View'}</Button>}{access.repositories.content.lifecycle&&<Button size="sm" variant="outline" disabled={opening} onClick={()=>{if(q.state.status==='ready')setLifecycle({row,revision:q.state.value.revision});}}>{row.status==='Deleted'?'Trash actions':row.status==='Draft'?'Delete':'Edit / Delete'}</Button>}</div></td></tr>)}</tbody></table></div></Card>:<Empty>No matching question sets.</Empty>}
  <p className="qb-inventory-note">Published tests support controlled edits, versioning and safe deletion through Manage. Historical attempts stay on their original version. Media is stored on this device.</p></>}
 {lifeMessage&&<p role="status">{lifeMessage}</p>}
 {lifecycle&&<TestLifecycleDialog key={lifecycle.row.id} row={lifecycle.row} revision={lifecycle.revision} onClose={()=>setLifecycle(null)} onSaved={(out)=>{const isClone=out.id!==lifecycle.row.id;setLifecycle(null);setLifeMessage(out.message);void q.refresh();if(isClone)void openTest(out.id);}}/>}
 </section>;
}
