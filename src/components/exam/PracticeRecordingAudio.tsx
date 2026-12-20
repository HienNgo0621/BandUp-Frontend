import {remote} from '../../services/adapters/common';
import {useEffect,useState} from 'react';
import {getLocalMedia} from '../../services/domain/questionMedia';
export function PracticeRecordingAudio({reference,index}:{reference:string;index:number}){
 const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{let alive=true,objectUrl='';setFailed(false);setUrl('');const direct=remote(reference);if(direct){setUrl(direct);return;}void getLocalMedia(reference).then(media=>{if(!alive)return;if(!media){setFailed(true);return;}objectUrl=URL.createObjectURL(media.bytes);setUrl(objectUrl);}).catch(()=>{if(alive)setFailed(true);});return()=>{alive=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[reference]);
 return <section className="practice-recording-playback"><strong>Question {index+1} recording</strong>{url?<audio controls preload="metadata" src={url}/>:<p role="status">{failed?'Recording is unavailable on this device.':'Loading recording…'}</p>}</section>;
}
