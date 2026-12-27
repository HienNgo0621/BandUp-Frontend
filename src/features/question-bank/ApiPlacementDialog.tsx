import {useEffect,useMemo,useState} from 'react';
import {useRepositoryAccess} from '../../contexts/RepositoryIntegrationContext';
import {placementAdapter,type PlacementChoice} from '../../services/adapters/placementAdapter';
import {Modal} from '../../components/ui/Modal';
import {Button} from '../../components/ui/Button';
import {CompactSelect} from '../../components/ui/CompactSelect';
export function ApiPlacementDialog({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}){
 const {apiTransport}=useRepositoryAccess(),service=useMemo(()=>placementAdapter(apiTransport!),[apiTransport]);
 const [sections,setSections]=useState<PlacementChoice[]>([]),[tests,setTests]=useState<{id:string;title:string;skill:string}[]>([]),[selected,setSelected]=useState(''),[target,setTarget]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(true),[saving,setSaving]=useState(false);
 useEffect(()=>{let active=true;void Promise.all([service.sections(),service.tests()]).then(([a,b])=>{if(!active)return;if(a.ok&&b.ok){setSections(a.value.filter(s=>s.status!=='ACTIVE'&&(!s.parentId||s.parentStatus==='DRAFT')));setTests(b.value);}else setError(!a.ok?a.error.message:!b.ok?b.error.message:'Unable to load sections.');setBusy(false);});return()=>{active=false;};},[service]);
 const section=sections.find(s=>s.id===selected);
 async function save(){if(!section||saving)return;setSaving(true);setError('');try{const r=await service.move(section.id,target||null);if(r.ok)onSaved();else setError(r.error.message);}finally{setSaving(false);}}
 return <Modal open title="Move or detach section" size="md" className="bu-api-placement-dialog" onClose={()=>{if(!saving)onClose();}} footer={<><Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button busy={saving} disabled={busy||!section||(section.parentId??'')===target} onClick={()=>void save()}>Save placement</Button></>}>{busy?<p role="status">Loading sections…</p>:<><p>Move an unpublished section to a draft test of the same skill, or choose Standalone to detach it.</p><label>Section<CompactSelect className="inp" value={selected} onChange={e=>{const s=sections.find(s=>s.id===e.target.value);setSelected(e.target.value);setTarget(s?.parentId??'');}}><option value="">Select section</option>{sections.map(s=><option key={s.id} value={s.id}>{s.title} · {s.parentTitle??'Standalone'}</option>)}</CompactSelect></label><label>Destination<CompactSelect className="inp" value={target} disabled={!section||saving} onChange={e=>setTarget(e.target.value)}><option value="">Standalone</option>{tests.filter(t=>t.skill===section?.skill).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</CompactSelect></label></>}{error&&<p role="alert">{error}</p>}</Modal>;
}
