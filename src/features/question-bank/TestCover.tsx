import {useEffect,useRef,useState,type ReactNode} from 'react';
import {getLocalMedia,mediaKind,uploadLocalMedia} from '../../services/domain/questionMedia';
import {Button} from '../../components/ui/Button';
/** Local media URL is revoked on change/unmount. Never accept arbitrary remote URLs. */
export function useTestCover(reference?:string){
 const [src,setSrc]=useState('');
 useEffect(()=>{let alive=true,url='';setSrc('');if(reference)void getLocalMedia(reference).then(a=>{if(!alive||!a||mediaKind(a.mime)!=='image')return;url=URL.createObjectURL(a.bytes);setSrc(url);}).catch(()=>{});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[reference]);
 return src;
}
export function TestCover({reference,change,disabled=false,onBusy}:{reference?:string;change:(value:string)=>void;disabled?:boolean;onBusy?:(busy:boolean)=>void}){
 const src=useTestCover(reference);const [busy,setBusy]=useState(false),[error,setError]=useState('');const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function upload(file:File){setBusy(true);onBusy?.(true);setError('');try{const ref=await uploadLocalMedia(file,'image',()=>{});if(active.current)change(ref);}catch(e){if(active.current)setError(e instanceof Error?e.message:'Could not upload cover.');}finally{if(active.current){setBusy(false);onBusy?.(false);}}}
 return <QuestionBankCoverLayout image={src?<img src={src} alt="Test cover"/>:<span>{reference?'Cover unavailable':'Default skill cover'}</span>}
  hint="Optional · JPG, PNG or WebP · max 5 MB · shared with individual Parts."
  controls={<><label className="qb-file-action">{busy?'Uploading…':'Choose image'}<input aria-label="Upload cover image" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void upload(f);}}/></label>{reference&&<Button variant="outline" size="sm" disabled={disabled||busy} onClick={()=>change('')}>Remove cover</Button>}</>}
  error={error}/>;
}

export function QuestionBankCoverLayout({image,hint,controls,error}:{image:ReactNode;hint:string;controls:ReactNode;error?:string}){
 return <div className="bu-cover-editor"><div className="bu-cover-thumb">{image}</div><div><strong>Cover image</strong><small>{hint}</small>
  <div className="bu-cover-controls">{controls}</div>{error&&<p role="alert">{error}</p>}</div></div>;
}
