import {remote} from '../../services/adapters/common';
import {useEffect,useState} from 'react';
import {getLocalMedia,mediaKind} from '../../services/domain/questionMedia';
import {PartAudioPlayer} from './PartAudioPlayer';
/** Each Part mounts its own player. A shared file has a mandatory bounded range. */
export function ListeningAudio({reference,start,end}:{reference:string;start?:number;end?:number}){
 if(start!==undefined&&end!==undefined)return <PartAudioPlayer key={`${reference}:${start}:${end}`} reference={reference} range={{start,end}}/>;
 if(start!==undefined||end!==undefined)return <p role="alert">Invalid audio range.</p>;
 return <WholeAudio reference={reference}/>;
}
function WholeAudio({reference}:{reference:string}){
 const [src,setSrc]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let alive=true,url='';setSrc('');setError('');const direct=remote(reference);if(direct){setSrc(direct);return;}void getLocalMedia(reference).then(a=>{if(!alive)return;if(!a||mediaKind(a.mime)!=='audio'){setError('Audio unavailable on this device.');return;}url=URL.createObjectURL(a.bytes);setSrc(url);}).catch(()=>{if(alive)setError('Could not open recording.');});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[reference]);
 return error?<p role="alert">{error}</p>:src?<audio className="bu-listening-audio" aria-label="Part audio" controls preload="metadata" src={src} onError={()=>setError('Audio playback failed.')}/>:<p role="status">Loading audio…</p>;
}
