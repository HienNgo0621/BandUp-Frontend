import {IconAction} from '../components/ui/IconAction';
import {StatusBadge} from '../components/ui/DesignSystem';
import { useState,useEffect,useRef } from 'react';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import {MOCK_TESTS_ENABLED} from '../data/featureFlags';
import { newTest,newStandalonePart,type AuthorTest } from '../services/domain/questionAuthoring';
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
import {QuestionBankInventoryLayout,QuestionBankTable} from '../features/question-bank/QuestionBankInventoryLayout';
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

 const [search,setSearch]=useState(''),[skill,setSkill]=useState(''),[status,setStatus]=useState(''),[section,setSection]=useState('');
 const all=q.state.status==='ready'?q.state.value.data.filter(row=>MOCK_TESTS_ENABLED||row.skill!=='Mock Test'):[];
 const skills=[...new Set(all.map(row=>row.skill))].sort(),statuses=[...new Set(all.map(row=>row.status))].sort();
 const sectionOptions=[...new Set(all.filter(row=>!skill||row.skill===skill).flatMap(row=>row.sectionNumbers??[]))].sort((a,b)=>a-b);
 const rows=all.filter(row=>(!section||(section==='full'?(row.sectionNumbers?.length??0)>1:row.sectionNumbers?.length===1&&row.sectionNumbers[0]===Number(section)))&&(!skill||row.skill===skill)&&(status?row.status===status:row.status!=='Deleted')&&`${row.title} ${row.source??''} ${row.id} ${row.lifecycle?.tags.join(' ')??''}`.toLowerCase().includes(search.trim().toLowerCase()));
 if(mockEditor)return <MockTestDraftEditor key={mockEditor.draft.id} initial={mockEditor.draft} revision={mockEditor.revision} sets={mockEditor.sets} onClose={()=>{setMockEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 if(editor)return <QuestionBankEditor key={editor.test.id} initial={editor.test} revision={editor.revision} isNew={editor.isNew} onClose={()=>{setEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 return <QuestionBankInventoryLayout actions={<>{MOCK_TESTS_ENABLED&&<Button variant="outline" disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveMockDraft} onClick={()=>{if(q.state.status==='ready')setMockEditor({draft:{id:crypto.randomUUID(),title:'',components:[]},revision:q.state.value.revision,sets:all});}}>+ Create mock test</Button>}<Button variant="outline" disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveAuthoring} onClick={()=>{if(q.state.status==='ready')setEditor({test:newTest(),revision:q.state.value.revision,isNew:true});}}>+ Create test</Button><Button disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveAuthoring} onClick={()=>{if(q.state.status==='ready')setEditor({test:newStandalonePart(),revision:q.state.value.revision,isNew:true});}}>+ Create section</Button></>}>{openError&&<p role="alert">{openError}</p>}{opening&&<p role="status">Opening test…</p>}
  {q.state.status==='loading'?<p role="status">Loading question sets…</p>:q.state.status==='error'?<Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={()=>{void q.refresh();}}>Try again</Button></Card>:<>
  <Card className="qb-inventory-filters"><label>Search<input type="search" className="inp" value={search} placeholder="Search title or source" onChange={e=>setSearch(e.target.value)}/></label><label>Skill<select className="inp" value={skill} onChange={e=>{setSkill(e.target.value);setSection('');}}><option value="">All skills</option>{skills.map(v=><option key={v}>{v}</option>)}</select></label><label>Section<select className="inp" value={section} onChange={e=>setSection(e.target.value)}><option value="">All sections</option><option value="full">Full test</option>{sectionOptions.map(n=><option key={n} value={n}>Section {n}</option>)}</select></label><label>Status<select className="inp" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All active / archived</option>{statuses.map(v=><option key={v}>{v}</option>)}</select></label><span role="status">{rows.length} of {all.length} sets</span></Card>
  {rows.length?<QuestionBankTable label="Question sets" columns={['Title / source','Skill','Section','Questions','Status','Practice readiness','Actions']}>{rows.map(row=><tr key={row.id}><td><strong>{row.title}</strong><small>{row.source||'Not specified'}</small><span className="bu-life-meta">Version {row.lifecycle?.version??1} · {row.attemptCount??0} attempts{row.lifecycle?.tags.length?` · ${row.lifecycle.tags.join(', ')}`:''}</span></td><td>{row.skill}</td><td>{row.sectionNumbers?.length===1?'Section '+row.sectionNumbers[0]:row.sectionNumbers&&row.sectionNumbers.length>1?'Full test':'—'}</td><td>{row.questionCount??'—'}</td><td><StatusBadge status={row.status}/></td><td>{(row.skill==='Reading'||row.skill==='Listening')?(row.readingReady?'Ready':'Not available'):row.status==='Published'&&row.authoringAvailable?'Ready (local)':row.status==='Published'?'Not available':'Not published'}</td><td><div className="bu-life-actions">{row.status==='Draft'&&row.mockDraft&&<IconAction icon="pen-line" tone="edit" label="Edit mock draft" disabled={opening} onClick={()=>{if(q.state.status==='ready'&&row.mockDraft)setMockEditor({draft:row.mockDraft,revision:q.state.value.revision,sets:all});}}/>}{row.status!=='Deleted'&&row.authoringAvailable&&<IconAction icon={row.status==='Draft'?'pen-line':'eye'} tone={row.status==='Draft'?'edit':'view'} label={row.status==='Draft'?'Edit draft':'View'} disabled={opening} onClick={()=>void openTest(row.id)}/>}{access.repositories.content.lifecycle&&<IconAction icon={row.status==='Draft'?'trash':'settings'} tone={row.status==='Draft'?'danger':'manage'} label={row.status==='Deleted'?'Trash actions':row.status==='Draft'?'Delete':'Edit / Delete'} disabled={opening} onClick={()=>{if(q.state.status==='ready')setLifecycle({row,revision:q.state.value.revision});}}/>}</div></td></tr>)}</QuestionBankTable>:<Empty>No matching question sets.</Empty>}
  <p className="qb-inventory-note">Published tests support controlled edits, versioning and safe deletion through Manage. Historical attempts stay on their original version. Media is stored on this device.</p></>}
 {lifeMessage&&<p role="status">{lifeMessage}</p>}
 {lifecycle&&<TestLifecycleDialog key={lifecycle.row.id} row={lifecycle.row} revision={lifecycle.revision} onClose={()=>setLifecycle(null)} onSaved={(out)=>{const isClone=out.id!==lifecycle.row.id;setLifecycle(null);setLifeMessage(out.message);void q.refresh();if(isClone)void openTest(out.id);}}/>}
 </QuestionBankInventoryLayout>;
}
