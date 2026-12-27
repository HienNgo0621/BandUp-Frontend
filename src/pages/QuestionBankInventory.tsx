import {ApiPlacementDialog} from '../features/question-bank/ApiPlacementDialog';
import {LoadingIndicator} from '../components/ui/LoadingIndicator';
import {ApiBankLifecycleDialog} from '../features/question-bank/ApiBankLifecycleDialog';
import {useSearchParams} from 'react-router-dom';
import {CompactSelect} from '../components/ui/CompactSelect';
import {Icon} from '../components/ui/Icon';
import {StatusBadge} from '../components/ui/DesignSystem';
import { useState,useEffect,useRef } from 'react';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import {MOCK_TESTS_ENABLED} from '../data/featureFlags';
import { newTest,newStandalonePart,type AuthorTest } from '../services/domain/questionAuthoring';
import { MockTestDraftEditor } from '../features/question-bank/MockTestDraftEditor';
import type { MockTestDraft } from '../services/domain/mockTestDraft';
import {Modal} from '../components/ui/Modal';
import {QuestionBankPreview} from '../features/question-bank/QuestionBankPreview';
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
 const [params,setParams]=useSearchParams();
 const access=useRepositoryAccess();const [placement,setPlacement]=useState(false);
 const [preview,setPreview]=useState<AuthorTest|null>(null);
 const [editor,setEditor]=useState<{test:AuthorTest;revision:number;isNew:boolean}|null>(null);
 const [mockEditor,setMockEditor]=useState<{draft:MockTestDraft;revision:number;sets:ContentSummary[]}|null>(null);
 const [opening,setOpening]=useState(false),[openError,setOpenError]=useState('');
 const [lifecycle,setLifecycle]=useState<{row:ContentSummary;revision:number;deleteOnly?:boolean}|null>(null);const [lifeMessage,setLifeMessage]=useState('');
 const live=useRef(true);const request=useRef(0);
 useEffect(()=>{live.current=true;return()=>{live.current=false;++request.current;};},[]);
 async function openTest(id:string,viewOnly=false){const n=++request.current;setOpening(true);setOpenError('');try{const read=access.reads.content.authoring;if(!read)throw Error('Editor is unavailable.');const result=await read(id);if(!live.current||n!==request.current)return;if(!result.ok){setOpenError(result.error.message);return;}if(viewOnly)setPreview(result.value.data);else if(!result.value.data.sections.length)setOpenError('This server draft has no attached sections. Create a new complete draft or attach its sections using the API.');else setEditor({test:result.value.data,revision:result.value.revision,isNew:false});}catch(e){if(live.current&&n===request.current)setOpenError(e instanceof Error?e.message:'Could not open the test.');}finally{if(live.current&&n===request.current)setOpening(false);}}

 const [search,setSearch]=useState(params.get('search')??''),[skill,setSkill]=useState(params.get('skill')??''),[status,setStatus]=useState(params.get('status')??''),[section,setSection]=useState('');
 const all=q.state.status==='ready'?q.state.value.data.filter(row=>MOCK_TESTS_ENABLED||row.skill!=='Mock Test'):[];
 const requestedPreview=params.get('preview'),openedPreview=useRef<string|null>(null);
 useEffect(()=>{if(!requestedPreview){openedPreview.current=null;return;}if(q.state.status!=='ready'||openedPreview.current===requestedPreview)return;openedPreview.current=requestedPreview;const row=q.state.value.data.find(t=>t.id===requestedPreview&&t.status!=='Deleted'&&t.authoringAvailable&&(MOCK_TESTS_ENABLED||t.skill!=='Mock Test'));if(row)void openTest(row.id,true);else setOpenError('This test preview is unavailable.');},[requestedPreview,q.state.status]);
 const closePreview=()=>{setPreview(null);if(requestedPreview){const next=new URLSearchParams(params);next.delete('preview');setParams(next,{replace:true});}};
 async function editTest(row:ContentSummary){
  if(opening||q.state.status!=='ready')return;
  if(access.apiTransport){if(row.apiBankEditMode==='FULL'||row.apiBankEditMode==='CONTENT_ONLY')void openTest(row.id);else setOpenError('Archive a published objective assessment before editing.');return;}
  if(row.status==='Draft'){void openTest(row.id);return;}
  if(row.status!=='Published'||!access.repositories.content.lifecycle)return;
  const family=row.lifecycle?.familyId??row.id;
  const draft=all.find(r=>r.status==='Draft'&&r.lifecycle?.familyId===family&&r.authoringAvailable);
  if(draft){void openTest(draft.id);return;}
  setOpening(true);setOpenError('');
  try{const result=await access.repositories.content.lifecycle({id:row.id,kind:'clone',reason:'Edit test in a new draft version'},{expectedRevision:q.state.value.revision,operationId:crypto.randomUUID()});if(!live.current)return;if(!result.ok){setOpenError(result.error.message);return;}setLifeMessage(result.value.value.message);void q.refresh();await openTest(result.value.value.id);}catch(e){if(live.current)setOpenError(e instanceof Error?e.message:'Unable to open editor.');}finally{if(live.current)setOpening(false);}
 }
 const skills=[...new Set(all.map(row=>row.skill))].sort(),statuses=[...new Set(all.map(row=>row.status))].sort();
 const sectionOptions=[...new Set(all.filter(row=>!skill||row.skill===skill).flatMap(row=>row.sectionNumbers??[]))].sort((a,b)=>a-b);
 const rows=all.filter(row=>(!section||(section==='full'?(access.apiTransport?row.apiBankKind==='test':(row.sectionNumbers?.length??0)>1):section==='standalone'?row.apiBankKind==='section':row.sectionNumbers?.length===1&&row.sectionNumbers[0]===Number(section)))&&(!skill||row.skill===skill)&&(status?row.status===status:row.status!=='Deleted')&&`${row.title} ${row.source??''} ${row.id} ${row.lifecycle?.tags.join(' ')??''}`.toLowerCase().includes(search.trim().toLowerCase()));
 if(mockEditor)return <MockTestDraftEditor key={mockEditor.draft.id} initial={mockEditor.draft} revision={mockEditor.revision} sets={mockEditor.sets} onClose={()=>{setMockEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 if(editor)return <QuestionBankEditor key={editor.test.id} initial={editor.test} revision={editor.revision} isNew={editor.isNew} onClose={()=>{setEditor(null);void q.refresh();}} onSaved={()=>{void q.refresh();}}/>;
 return <QuestionBankInventoryLayout actions={<>{access.apiTransport&&<Button variant="outline" onClick={()=>setPlacement(true)}>Move section</Button>}{MOCK_TESTS_ENABLED&&<Button variant="outline" disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveMockDraft} onClick={()=>{if(q.state.status==='ready')setMockEditor({draft:{id:crypto.randomUUID(),title:'',components:[]},revision:q.state.value.revision,sets:all});}}>+ Create mock test</Button>}<Button variant="outline" disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveAuthoring} onClick={()=>{if(q.state.status==='ready')setEditor({test:newTest(),revision:q.state.value.revision,isNew:true});}}>+ Create test</Button><Button disabled={opening||q.state.status!=='ready'||!access.repositories.content.saveAuthoring} onClick={()=>{if(q.state.status==='ready')setEditor({test:newStandalonePart(),revision:q.state.value.revision,isNew:true});}}>+ Create section</Button></>}>{openError&&<p role="alert">{openError}</p>}{opening&&<p role="status">Opening test…</p>}
  {placement&&<ApiPlacementDialog onClose={()=>setPlacement(false)} onSaved={()=>{setPlacement(false);void q.refresh();}}/>}
  {q.state.status==='loading'?<LoadingIndicator label="Loading question sets…"/>:q.state.status==='error'?<Card><p role="alert">{q.state.error.message}</p><Button variant="outline" onClick={()=>{void q.refresh();}}>Try again</Button></Card>:<>
  <Card className="qb-inventory-filters"><label>Search<input type="search" className="inp" value={search} placeholder="Search title or source" onChange={e=>setSearch(e.target.value)}/></label><label>Skill<CompactSelect className="inp" value={skill} onChange={e=>{setSkill(e.target.value);setSection('');}}><option value="">All skills</option>{skills.map(v=><option key={v}>{v}</option>)}</CompactSelect></label><label>Section<CompactSelect className="inp" value={section} onChange={e=>setSection(e.target.value)}><option value="">All sections</option><option value="full">Full test</option>{access.apiTransport&&<option value="standalone">Standalone section</option>}{sectionOptions.map(n=><option key={n} value={n}>Section {n}</option>)}</CompactSelect></label><label>Status<CompactSelect className="inp" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All active / archived</option>{statuses.map(v=><option key={v}>{v}</option>)}</CompactSelect></label></Card>
  {rows.length?<QuestionBankTable label="Question sets" columns={['Title / source','Skill','Section','Questions','Status','Practice readiness','Actions']}>{rows.map(row=><tr key={row.id}><td>{row.authoringAvailable&&row.status!=='Deleted'?<button type="button" className="qb-title-link" disabled={opening} onClick={()=>void openTest(row.id,true)}>{row.title}</button>:<strong>{row.title}</strong>}<small>{row.source||'Not specified'}</small><span className="bu-life-meta" hidden={!!access.apiTransport}>Version {row.lifecycle?.version??1} · {row.attemptCount??0} attempts{row.lifecycle?.tags.length?` · ${row.lifecycle.tags.join(', ')}`:''}</span></td><td>{row.skill}</td><td>{access.apiTransport&&row.apiBankKind==='test'?'Full test':access.apiTransport&&row.apiBankKind==='section'?'Standalone':row.sectionNumbers?.length===1?'Section '+row.sectionNumbers[0]:row.sectionNumbers&&row.sectionNumbers.length>1?'Full test':'—'}</td><td>{row.questionCount??'—'}</td><td><StatusBadge status={row.status}/></td><td>{(row.skill==='Reading'||row.skill==='Listening')?(row.readingReady?'Ready':'Not available'):row.status==='Published'&&row.authoringAvailable?(access.apiTransport?'Ready':'Ready (local)'):row.status==='Published'?'Not available':'Not published'}{access.apiTransport&&<small className="bu-v51-edit-mode">{row.apiBankEditMode==='FULL'?'Full editing':row.apiBankEditMode==='CONTENT_ONLY'?'Content editing only':row.status==='Published'?'Archive to edit objective content':row.status==='Deleted'?'Restore first':'Editing unavailable'}</small>}</td><td><div className="bu-life-actions qb-row-actions">{row.status==='Draft'&&row.mockDraft&&<Button size="icon" variant="outline" aria-label="Edit mock draft" title="Edit mock draft" disabled={opening} onClick={()=>{if(q.state.status==='ready'&&row.mockDraft)setMockEditor({draft:row.mockDraft,revision:q.state.value.revision,sets:all});}}><Icon name="pen-line" size={16}/></Button>}{(access.apiTransport?row.apiBankEditMode==='FULL'||row.apiBankEditMode==='CONTENT_ONLY':['Draft','Published'].includes(row.status))&&row.authoringAvailable&&<Button size="icon" variant="outline" className="qb-edit-action" aria-label={row.status==='Draft'?'Edit draft':'Edit test'} title={access.apiTransport?'Edit assessment':row.status==='Draft'?'Edit draft':'Edit test (new version)'} disabled={opening} onClick={()=>void editTest(row)}><Icon name="pen-line" size={16}/></Button>}{(access.apiTransport?access.apiBankLifecycle:access.repositories.content.lifecycle)&&<Button size="icon" variant={row.status==='Deleted'?'outline':'destructive'} className="qb-delete-action" aria-label={access.apiTransport?'Manage assessment':row.status==='Deleted'?'Trash actions':'Delete'} title={access.apiTransport?'Publish, archive, delete or restore':row.status==='Deleted'?'Trash actions':'Delete test'} disabled={opening} onClick={()=>{if(q.state.status==='ready')setLifecycle({row,revision:q.state.value.revision,deleteOnly:row.status!=='Deleted'});}}><Icon name="trash" size={16}/></Button>}</div></td></tr>)}</QuestionBankTable>:<Empty>No matching question sets.</Empty>}
  <p className="qb-inventory-note">{access.apiTransport?'Published objective tests must be archived before editing. Republish applies server regrading. Versioning and cloning are not supported.':'Editing a published test opens a draft version. Publishing the replacement preserves previous attempts. Delete archives versions with attempts.'}</p></>}
 {preview&&<Modal open title="Test preview" size="xl" onClose={closePreview}><QuestionBankPreview test={preview}/></Modal>}
 {lifeMessage&&<p role="status">{lifeMessage}</p>}
 {lifecycle&&access.apiTransport&&<ApiBankLifecycleDialog key={lifecycle.row.id} row={lifecycle.row} onClose={()=>setLifecycle(null)} onSaved={message=>{setLifecycle(null);setLifeMessage(message);void q.refresh();}}/>}{lifecycle&&!access.apiTransport&&<TestLifecycleDialog key={lifecycle.row.id} row={lifecycle.row} revision={lifecycle.revision} deleteOnly={lifecycle.deleteOnly} onClose={()=>setLifecycle(null)} onSaved={(out)=>{const isClone=out.id!==lifecycle.row.id;setLifecycle(null);setLifeMessage(out.message);void q.refresh();if(isClone)void openTest(out.id);}}/>}
 </QuestionBankInventoryLayout>;
}
