import {useState,type ReactNode} from 'react';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {failure} from '../services/domain/contracts';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import {daysUntil,targetKeys,type LearningTargets} from '../services/domain/learningTargets';
import {Card} from '../components/ui/Card';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
const query=(r:WorkspaceReads)=>r.learning.targets?.()??Promise.resolve(failure('unsupported','Learning targets are unavailable.'));
const blank:LearningTargets={bands:{},examDate:''};
export function LearningTargetsCard(){const access=useRepositoryAccess(),q=useRepositoryQuery(query);const [draft,setDraft]=useState<LearningTargets|null>(null);
 const mutation=useRepositoryMutation<{data:LearningTargets;revision:number},LearningTargets>((intent,operationId)=>access.repositories.learning.saveTargets?.(intent.data,{expectedRevision:intent.revision,operationId})??Promise.resolve(failure('unsupported','Saving targets is unavailable.')),commit=>{q.acceptCommit({data:commit.value,revision:commit.revision});setDraft(null);});
 const value=q.state.status==='ready'?q.state.value.data:blank,days=daysUntil(value.examDate,new Date());
 const close=()=>{if(!mutation.pending){setDraft(null);mutation.clear();}};
 const edit=()=>{mutation.clear();setDraft(value);};
 const retry=()=>void q.refresh();
 const available=q.state.status==='ready';
 return <><LearningTargetPanels value={value} days={days} available={available}
  edit={available&&access.repositories.learning.saveTargets?edit:undefined}
  issue={q.state.status==='error'?<p role="alert">{q.state.error.message} <Button size="sm" variant="outline" onClick={retry}>Retry</Button></p>:undefined}/><Modal open={!!draft} title="Learning targets" onClose={close} closeOnBackdrop={!mutation.pending} footer={<><Button variant="outline" disabled={mutation.pending} onClick={close}>Cancel</Button><Button disabled={!draft||q.state.status!=='ready'||mutation.pending} onClick={()=>{if(draft&&q.state.status==='ready')void mutation.run({data:draft,revision:q.state.value.revision});}}>Save targets</Button></>}>{draft&&<div className="ds-target-form">{targetKeys.map(k=><label key={k}>{k}<select className="inp" value={draft.bands[k]??''} onChange={e=>{const bands={...draft.bands};if(e.target.value==='')delete bands[k];else bands[k]=Number(e.target.value);setDraft({...draft,bands});}}><option value="">Not set</option>{Array.from({length:19},(_,i)=><option key={i} value={i/2}>{(i/2).toFixed(1)}</option>)}</select></label>)}<label>Planned exam date<input className="inp" type="date" value={draft.examDate} onChange={e=>setDraft({...draft,examDate:e.target.value})}/></label>{mutation.error&&<p role="alert">{mutation.error.message} <Button size="sm" variant="outline" onClick={()=>void q.refresh()}>Reload</Button></p>}</div>}</Modal></>;
}

export function LearningTargetPanels({value=blank,days,available=false,edit,issue,unavailable=false}:{
 value?:LearningTargets;days?:number;available?:boolean;edit?:()=>void;issue?:ReactNode;unavailable?:boolean;
}){
 return <div className="ds-dashboard-grid ds-target-grid">
  <Card><header className="ds-panel-head"><h2>Target bands</h2><Button size="sm" variant="outline" disabled={!edit} onClick={edit}>Edit targets</Button></header>
   {issue??<div className="ds-target-bands">{targetKeys.map(k=><div key={k}><small>{k}</small><strong>{available?value.bands[k]?.toFixed(1)??'—':'—'}</strong></div>)}</div>}
   {unavailable&&<small>Learning targets are unavailable in API mode.</small>}
  </Card>
  <Card><header className="ds-panel-head"><h2>Exam date</h2><Button size="sm" variant="outline" disabled={!edit} onClick={edit}>Edit date</Button></header>
   <div className="ds-exam-date"><div><small>Planned test date</small><strong>{unavailable?'—':value.examDate||'Not set'}</strong></div><div><small>Time remaining</small><strong>{days===undefined?'—':days<0?'Past date':`${days} days`}</strong></div></div>
   {unavailable&&<small>Exam date is unavailable in API mode.</small>}
  </Card>
 </div>;
}
