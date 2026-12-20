import {remote} from '../../services/adapters/common';
import {useEffect,useRef,useState} from 'react';
import {getLocalMedia,mediaKind,uploadLocalMedia} from '../../services/domain/questionMedia';
import {Button} from '../../components/ui/Button';
/** Local media URL is revoked on change/unmount. Never accept arbitrary remote URLs. */
export function useTestCover(reference?:string){
 const [src,setSrc]=useState('');
 useEffect(()=>{let alive=true,url='';setSrc('');const direct=remote(reference);if(direct){setSrc(direct);return;}if(reference)void getLocalMedia(reference).then(a=>{if(!alive||!a||mediaKind(a.mime)!=='image')return;url=URL.createObjectURL(a.bytes);setSrc(url);}).catch(()=>{});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[reference]);
 return src;
}
export function TestCover({reference,change,disabled=false,onBusy}:{reference?:string;change:(value:string)=>void;disabled?:boolean;onBusy?:(busy:boolean)=>void}){
 const src=useTestCover(reference);const [busy,setBusy]=useState(false),[error,setError]=useState('');const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function upload(file:File){setBusy(true);onBusy?.(true);setError('');try{const ref=await uploadLocalMedia(file,'image',()=>{});if(active.current)change(ref);}catch(e){if(active.current)setError(e instanceof Error?e.message:'Could not upload cover.');}finally{if(active.current){setBusy(false);onBusy?.(false);}}}
 return <div className="bu-cover-editor"><div className="bu-cover-thumb">{src?<img src={src} alt="Test cover"/>:<span>{reference?'Cover unavailable':'Default skill cover'}</span>}</div><div><strong>Cover image</strong><small>Optional · JPG, PNG or WebP · max 5 MB · shared with individual Parts.</small><div className="bu-cover-controls"><label className="qb-file-action btn b4 bu-standard-button button-size-sm" aria-disabled={disabled||busy}>{busy?'Uploading…':'Choose image'}<input aria-label="Upload cover image" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void upload(f);}}/></label>{reference&&<Button variant="outline" size="sm" disabled={disabled||busy} onClick={()=>change('')}>Remove cover</Button>}</div>{error&&<p role="alert">{error}</p>}</div></div>;
}
