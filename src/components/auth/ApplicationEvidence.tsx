import {useEffect,useState,useRef} from 'react';
import {Button} from '../ui/Button';
import {Icon} from '../ui/Icon';
import {validateEvidence} from '../../services/auth/applicationDraft';
import type {DevelopmentApplications} from '../../runtime/developmentApplications';
type EvidenceItem={file:File;url:string};
export function ApplicationEvidence({id,applications,onAvailable}:{id:string;applications:Pick<DevelopmentApplications,'evidence'>;onAvailable?:(available:boolean)=>void}){
 const [rows,setRows]=useState<EvidenceItem[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true),[retry,setRetry]=useState(0),[expanded,setExpanded]=useState<number|null>(null);
 const report=useRef(onAvailable);report.current=onAvailable;
 useEffect(()=>{
  let live=true;const urls:string[]=[];setRows([]);setBusy(true);setError('');setExpanded(null);report.current?.(false);
  void applications.evidence(id).then(files=>{
   if(!live)return;
   if(!files.length||files.some(validateEvidence))throw Error('No valid certificate or evidence file is available.');
   const entries=files.map(file=>{const url=URL.createObjectURL(file);urls.push(url);return {file,url};});
   if(live){setRows(entries);report.current?.(true);}
  }).catch(e=>{if(live){setError(e instanceof Error?e.message:'Evidence could not be loaded.');report.current?.(false);}})
    .finally(()=>{if(live)setBusy(false);});
  return()=>{live=false;for(const url of urls)URL.revokeObjectURL(url);};
 },[id,applications,retry]);
 return <section aria-label="Supporting evidence" className="bu-evidence-panel">
  <h4>Certificates & supporting evidence {rows.length>0&&<span>({rows.length})</span>}</h4>
  {busy&&<p role="status" className="bu-evidence-missing">Loading certificate files…</p>}
  {error&&<><p role="alert" className="bu-evidence-missing">{error}</p><div><Button size="sm" variant="outline" onClick={()=>setRetry(v=>v+1)}>Retry evidence</Button></div></>}
  {rows.length>0&&<div className="bu-evidence-items">{rows.map(({file,url},i)=><article className="bu-evidence-item" key={url}>
   {file.type.startsWith('image/')?<img src={url} alt={file.name}/>:<div className="bu-evidence-placeholder"><Icon name="file-text" size={30}/></div>}
   <strong>{file.name}</strong><small>{Math.max(1,Math.ceil(file.size/1024))} KB · {file.type==='application/pdf'?'PDF':'Image'}</small>
   <div className="bu-evidence-actions"><Button size="sm" variant="outline" aria-label={'Preview '+file.name} onClick={()=>setExpanded(i===expanded?null:i)}>{i===expanded?'Close':'Preview'}</Button><a className="btn b4 button-size-sm" href={url} download={file.name}>Download</a></div>
  </article>)}</div>}
  {expanded!==null&&rows[expanded]&&<div><strong>{rows[expanded].file.name}</strong>{rows[expanded].file.type==='application/pdf'?<><iframe title={rows[expanded].file.name} className="bu-evidence-pdf" src={rows[expanded].url} sandbox=""/><p className="bu-evidence-missing">If the embedded viewer is unavailable, <a href={rows[expanded].url} target="_blank" rel="noopener noreferrer">open PDF in a new tab</a> or use Download.</p></>:<img className="bu-evidence-preview" src={rows[expanded].url} alt={rows[expanded].file.name}/>}</div>}
 </section>;
}
