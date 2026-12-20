import {useEffect,useRef,useState} from 'react';
import {useBlocker,useSearchParams,useNavigate} from 'react-router-dom';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {Feedback} from '../components/ui/Feedback';
import {useRepositoryAccess} from '../contexts/RepositoryIntegrationContext';
import {useRepositoryQuery} from '../hooks/useRepositoryQuery';
import {useRepositoryMutation} from '../hooks/useRepositoryMutation';
import {useToast} from '../components/ui/Toast';
import {failure,type ForumCreateInput,type OwnedForumPost} from '../services/domain/contracts';
import type {WorkspaceReads} from '../services/repositories/revisionAccess';
import type {SubjectivePart,SubjectiveSkill,PracticeAnswer} from '../services/domain/subjectivePractice';
import type {SubmissionVisibility} from '../types/submission';
import {savePracticeRecording,mediaKind,getLocalMedia} from '../services/domain/questionMedia';
import {QuestionGroupImage} from '../components/exam/QuestionGroupImage';
import {ReadingLibraryLayout} from '../components/public/ReadingLibraryLayout';
import {PracticeSignInDialog} from '../components/public/PracticeSignInDialog';
import {useAuth} from '../hooks/useAuth';
import {ExamRoomFrame,ExamText} from '../components/exam/ExamRoomFrame';
import {RainShadowDiagram} from '../components/exam/RainShadowDiagram';
import {Icon} from '../components/ui/Icon';
import {SubjectiveSplit} from '../components/exam/SubjectiveSplit';

import {readSubjectiveDraft,saveSubjectiveDraft,clearSubjectiveDraft,type DraftAudio} from '../services/domain/subjectiveDraft';
import {formatElapsed} from '../components/exam/ExamRoomFrame';
import {SubjectiveExerciseHistory} from './SubjectiveExerciseHistory';
const validSpeakingFile=(file:File)=>mediaKind(file.type)==='audio'&&file.size>0&&file.size<=3*1024*1024;
const forumList=(r:WorkspaceReads)=>r.forum.list();
const historyList=(r:WorkspaceReads)=>r.learning.history();
type Recording={file:File;durationSeconds:number;reference?:string};
function QuestionRecording({value,onChange,disabled,limit,onBusy}:{value?:Recording;onChange:(v:Recording|undefined)=>void;disabled:boolean;limit:number|null;onBusy:(busy:boolean)=>void}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[recording,setRecording]=useState(false),[waiting,setWaiting]=useState(false);
 const [seconds,setSeconds]=useState(0);
 const alive=useRef(true),recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null);
 const timeout=useRef<ReturnType<typeof setTimeout>>(),interval=useRef<ReturnType<typeof setInterval>>();
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;clearTimeout(timeout.current);clearInterval(interval.current);if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(t=>t.stop());};},[]);
 useEffect(()=>{if(!value){setUrl('');return;}const u=URL.createObjectURL(value.file);setUrl(u);return()=>URL.revokeObjectURL(u);},[value]);
 function stop(){if(recorder.current?.state==='recording')recorder.current.stop();}
 async function start(){
   setError('');setWaiting(true);onBusy(true);
   try{
     if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw new Error('Recording is not supported. Attach an audio file instead.');
     const mic=await navigator.mediaDevices.getUserMedia({audio:true});
     if(!alive.current){mic.getTracks().forEach(t=>t.stop());return;}
     stream.current=mic;
     const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
     if(!mime)throw new Error('This browser cannot record compatible audio. Attach a file instead.');
     const r=new MediaRecorder(mic,{mimeType:mime,audioBitsPerSecond:64000});recorder.current=r;
     const chunks:Blob[]=[];const began=Date.now();
     r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
     r.onerror=()=>{if(alive.current){setError('Recording failed. Try again or attach a file.');stop();}};
     r.onstop=()=>{
       clearTimeout(timeout.current);clearInterval(interval.current);mic.getTracks().forEach(t=>t.stop());stream.current=null;
       if(!alive.current)return;
       const type=r.mimeType.split(';')[0], ext=type==='audio/mp4'?'m4a':type==='audio/ogg'?'ogg':'webm';
       const file=new File(chunks,`answer.${ext}`,{type});
       if(validSpeakingFile(file))onChange({file,durationSeconds:Math.min(600,Math.max(1,Math.round((Date.now()-began)/1000)))});
       else setError('Recording is empty or over 3 MB. Record a shorter answer.');
       setRecording(false);setWaiting(false);onBusy(false);
     };
     r.start();setSeconds(0);setRecording(true);setWaiting(false);
     interval.current=setInterval(()=>setSeconds(Math.floor((Date.now()-began)/1000)),250);
     timeout.current=setTimeout(stop,Math.min(limit??600,600)*1000);
   }catch(e){stream.current?.getTracks().forEach(t=>t.stop());if(alive.current){setError(e instanceof Error?e.message:'Microphone unavailable. Attach a file instead.');setWaiting(false);onBusy(false);}}
 }
 async function attach(file:File){
   setError('');
   if(!validSpeakingFile(file)){setError('Choose WebM, Ogg, M4A or MP3 audio up to 3 MB.');return;}
   setWaiting(true);onBusy(true);
   const objectUrl=URL.createObjectURL(file),audio=new Audio();
   try{
     const duration=await new Promise<number>((resolve,reject)=>{
       const timer=setTimeout(()=>reject(new Error('Audio metadata could not be read.')),10000);
       audio.onloadedmetadata=()=>{clearTimeout(timer);resolve(audio.duration);};audio.onerror=()=>{clearTimeout(timer);reject(new Error('This audio file could not be read.'));};audio.preload='metadata';audio.src=objectUrl;
     });
     if(!Number.isFinite(duration)||duration<=0||duration>Math.min(limit??600,600))throw new Error('Audio is empty or exceeds this question’s time limit.');
     if(alive.current)onChange({file,durationSeconds:Math.min(600,Math.ceil(duration))});
   }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Invalid recording.');}
   finally{audio.removeAttribute('src');URL.revokeObjectURL(objectUrl);if(alive.current){setWaiting(false);onBusy(false);}}
 }
 return <div className="subjective-recording">
   <div className="bu-mic-stage" data-recording={recording}>
    <button type="button" className="bu-mic-button" disabled={disabled||waiting} aria-label={recording?'Stop recording':value?'Record again':'Record answer'} title={recording?'Stop recording':value?'Record again':'Record answer'} onClick={recording?stop:()=>void start()}><Icon name={recording?'stop':'mic'} size={30}/></button>
    <strong className="bu-mic-time">{formatElapsed(recording?seconds:value?.durationSeconds??0).slice(3)}</strong><span>{recording?'Recording…':waiting?'Preparing audio…':value?'Recording ready':'Select the microphone to start'}</span>
    <div className="bu-mic-bars" aria-hidden="true">{Array.from({length:15},(_,i)=><i key={i} style={{height:8+((i*13)%28)}}/>)}</div>
    <small>Maximum {Math.floor((limit??600)/60)} minutes per answer</small>
   </div>
   <div className="bu-recording-tools"><label className="subjective-file bu-attach-button"><Icon name="plus" size={17}/> Attach audio<input aria-label="Attach audio" type="file" accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg,.m4a,.mp3,.ogg,.webm" disabled={disabled||waiting||recording} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void attach(file);}}/></label>{value&&<Button variant="outline" onClick={()=>onChange(undefined)} disabled={disabled||recording||waiting} leftIcon={<Icon name="trash" size={16}/>}>Remove recording</Button>}</div>
   {error&&<Feedback tone="error">{error}</Feedback>}
   {value&&url&&<div className="bu-recording-preview"><strong>{value.file.name}</strong><audio aria-label="Preview recording" controls src={url} preload="metadata"/></div>}
 </div>;

}

export function MockSubjectiveLibrary({skill,publicView=false}:{skill:SubjectiveSkill;publicView?:boolean}){
 const access=useRepositoryAccess(),[params,setParams]=useSearchParams(),{user}=useAuth(),navigate=useNavigate();
 const [parts,setParts]=useState<SubjectivePart[]|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [signin,setSignin]=useState<{id:string;title:string}|null>(null),[historyItem,setHistoryItem]=useState<{id:string;title:string}|null>(null);const history=useRepositoryQuery(historyList);
 useEffect(()=>{let alive=true;setParts(null);setError('');const load=async()=>{try{const result=await access.repositories.content.subjectiveParts?.(skill);if(!alive)return;if(result?.ok)setParts(result.value);else setError(result?.error.message??'Practice is unavailable.');}catch{if(alive)setError('Could not load exercises.');}};void load();return()=>{alive=false;};},[access,skill,retry]);
 const id=publicView?null:params.get('exercise'),item=parts?.find(p=>p.id===id);
 if(error)return <><Feedback tone="error">{error}</Feedback><Button onClick={()=>setRetry(x=>x+1)}>Retry</Button></>;
 if(!parts)return <p role="status">Loading exercises…</p>;
 if(item&&user?.role==='student')return <MockSubjectiveSession key={user.id+':'+item.id} item={item} owner={user.id} onBack={()=>setParams({})}/>;
 const catalog=parts.map(p=>({id:p.id,title:p.title,source:p.source,coverRef:p.coverRef,questionTypes:p.questionTypes,questionCount:p.questions.length,passages:[p.part]}));
 const layout=<>{id&&<Feedback tone="warning">This exercise is no longer available. <Button variant="outline" onClick={()=>setParams({})}>Back to practice</Button></Feedback>}<ReadingLibraryLayout skill={skill} items={catalog} continuing={p=>!!user&&!!parts.find(item=>item.id===p.id&&readSubjectiveDraft(user.id,item))} action={p=><><Button size="sm" disabled={!!user&&user.role!=='student'} onClick={()=>{if(!user)setSignin({id:p.id,title:p.title});else if(publicView)navigate('/workspace/student/practice/'+skill.toLowerCase()+'?exercise='+encodeURIComponent(p.id));else setParams({exercise:p.id});}}>{user&&parts.some(item=>item.id===p.id&&readSubjectiveDraft(user.id,item))?'Continue':'Start'}</Button>{!publicView&&user?.role==='student'&&history.state.status==='ready'&&history.state.value.data.some(r=>r.exerciseId===p.id)&&<Button size="sm" variant="outline" title="Practice history" aria-label={'Practice history for '+p.title} onClick={()=>setHistoryItem(p)}>History</Button>}</>}/>
 {historyItem&&history.state.status==='ready'&&<SubjectiveExerciseHistory title={historyItem.title} rows={history.state.value.data.filter(r=>r.exerciseId===historyItem.id)} onClose={()=>setHistoryItem(null)}/>}<PracticeSignInDialog title={signin?.title??null} destination={signin?{pathname:'/workspace/student/practice/'+skill.toLowerCase(),search:'?exercise='+encodeURIComponent(signin.id)}:undefined} onClose={()=>setSignin(null)}/></>;
 return publicView?<div className="public-container reading-library-page">{layout}</div>:layout;
}
function MockSubjectiveSession({item,owner,onBack}:{item:SubjectivePart;owner:string;onBack:()=>void}){
 const [draft]=useState(()=>readSubjectiveDraft(owner,item));
 const [text,setText]=useState<Record<string,string>>(()=>draft?.text??{}),[recordings,setRecordings]=useState<Record<string,Recording|undefined>>({}),[busyQuestion,setBusyQuestion]=useState<string|null>(null);
 const [audioRefs,setAudioRefs]=useState<Record<string,DraftAudio>>(()=>draft?.audio??{}),[restoring,setRestoring]=useState(Boolean(draft&&Object.keys(draft.audio).length)),[savingAudio,setSavingAudio]=useState(false),[draftError,setDraftError]=useState(''),[audioError,setAudioError]=useState(''),[savedDraft,setSavedDraft]=useState(!!draft);
 const [current,setCurrent]=useState(draft?.current??0),[flagged,setFlagged]=useState<string[]>(draft?.flagged??[]);
 const [visibility,setVisibility]=useState<SubmissionVisibility>(draft?.visibility==='PUBLIC'?'PUBLIC':'PRIVATE'),[confirm,setConfirm]=useState(false),[posted,setPosted]=useState<OwnedForumPost|null>(null);
 const savedAudio=useRef(new Map<File,string>()),alive=useRef(true),allowLeave=useRef(false);
 const [leaveConfirm,setLeaveConfirm]=useState(false);
 const navigate=useNavigate();
 const started=useRef(Date.now()-(draft?.elapsed??0)*1000),access=useRepositoryAccess(),q=useRepositoryQuery(forumList),{showToast}=useToast();
 const secondsElapsed=()=>Math.min(86400,Math.max(0,Math.floor((Date.now()-started.current)/1000)));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(!draft||!Object.keys(draft.audio).length)return;let active=true;void (async()=>{const restored:Record<string,Recording>={},valid:Record<string,DraftAudio>={};for(const [id,a] of Object.entries(draft.audio)){try{const m=await getLocalMedia(a.reference);if(m&&mediaKind(m.mime)==='audio'&&m.bytes.size){const file=new File([m.bytes],m.name,{type:m.mime});restored[id]={file,durationSeconds:a.seconds,reference:a.reference};valid[id]=a;savedAudio.current.set(file,a.reference);}}catch{}}
 if(active){setRecordings(restored);setAudioRefs(valid);setRestoring(false);if(Object.keys(valid).length!==Object.keys(draft.audio).length)setAudioError('Some recordings are unavailable. Record those answers again.');}})();return()=>{active=false;};},[draft]);
 const saveDraft=()=>{if(restoring||posted)return false;const has=Object.values(text).some(v=>v.trim())||Object.keys(audioRefs).length>0||flagged.length>0;if(!has){clearSubjectiveDraft(owner,item);setSavedDraft(false);return true;}
 const ok=saveSubjectiveDraft(owner,item,{text,audio:audioRefs,flagged,current,visibility,elapsed:secondsElapsed()});setSavedDraft(ok);setDraftError(ok?'':'Local draft could not be saved. Keep this tab open until submission.');return ok;};
 useEffect(()=>{saveDraft();},[text,audioRefs,flagged,current,visibility,restoring,posted]);
 async function setRecording(id:string,value:Recording|undefined){
   setRecordings(old=>({...old,[id]:value}));setAudioRefs(old=>{const next={...old};delete next[id];return next;});setAudioError('');
   if(!value)return;setSavingAudio(true);
   try{const reference=await savePracticeRecording(value.file,value.durationSeconds);savedAudio.current.set(value.file,reference);if(alive.current)setAudioRefs(old=>({...old,[id]:{reference,seconds:value.durationSeconds}}));}
   catch{if(alive.current)setAudioError('Recording is ready but could not be saved as a draft. Submit before closing this page.');}
   finally{if(alive.current)setSavingAudio(false);}
 }

 const action=useRepositoryMutation<{revision:number},OwnedForumPost>(async({revision},operationId)=>{
   const answers:PracticeAnswer[]=[];
   for(const question of item.questions){
     if(item.skill==='Writing')answers.push({questionId:question.id,text:text[question.id]});
     else{const r=recordings[question.id];if(!r)return failure('validation','Record each answer first.');let reference=r.reference??savedAudio.current.get(r.file);if(!reference){reference=await savePracticeRecording(r.file,r.durationSeconds);savedAudio.current.set(r.file,reference);}answers.push({questionId:question.id,audioRef:reference,seconds:r.durationSeconds});}
   }
   const input:ForumCreateInput={title:item.title.slice(0,160),body:'Practice submission',skill:item.skill,tags:[item.part],visibility,practice:{partId:item.id,durationSeconds:secondsElapsed(),answers}};
   return access.repositories.forum.create?.(input,{expectedRevision:revision,operationId})??failure('unsupported','Practice submission unavailable.');
 },commit=>{allowLeave.current=true;setPosted(commit.value);clearSubjectiveDraft(owner,item);setConfirm(false);showToast('Practice submitted','success');navigate('/workspace/student/forum?post='+encodeURIComponent(commit.value.id),{replace:true});});
 const total=item.questions.length,answered=item.questions.filter(x=>item.skill==='Writing'?!!text[x.id]?.trim():!!recordings[x.id]).length;
 const dirty=Object.values(text).some(v=>v.trim())||Object.values(recordings).some(Boolean)||!!busyQuestion||savingAudio||restoring;
 const blocker=useBlocker(()=>!allowLeave.current&&!posted&&(!!dirty||action.pending));
 const requestBack=()=>{if(dirty){setLeaveConfirm(true);}else {allowLeave.current=true;onBack();}};
 const cancelLeave=()=>{setLeaveConfirm(false);blocker.reset?.();};
 const confirmLeave=()=>{saveDraft();allowLeave.current=true;setLeaveConfirm(false);if(blocker.state==='blocked')blocker.proceed?.();else onBack();};
 useEffect(()=>{if(!dirty||posted||savedDraft&&!busyQuestion&&!savingAudio&&!audioError)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,posted,savedDraft,busyQuestion,savingAudio,audioError]);
 if(posted)return <p role="status">Opening your submission…</p>;
 const question=item.questions[current],writing=item.skill==='Writing';
 const isAnswered=(id:string)=>writing?!!text[id]?.trim():!!recordings[id];
 const wordCount=(text[question.id]??'').trim().split(/\s+/).filter(Boolean).length;
 const submitDisabled=answered!==total||!!busyQuestion||savingAudio||restoring||action.pending||q.state.status!=='ready';
 const requestSubmit=()=>{if(!submitDisabled){action.clear();setConfirm(true);}};
 const navDisabled=!!busyQuestion||savingAudio||restoring||action.pending;
 return <div className="bu-reading-session subjective-exam"><ExamRoomFrame noteToken={item.id} title={item.title} skill={item.skill} startedAt={started.current} submissionDisabled={submitDisabled} onSubmitRequest={requestSubmit}>
 <section className="subjective-room">
 <div className="subjective-partbar bu-reading-tools bu-reading-part-bar"><div className="exam-part-instruction"><strong>{item.part}</strong><span>{writing?`You should spend about ${item.part==='Task 1'?20:40} minutes on this task. Write at least ${item.part==='Task 1'?150:250} words.`:'Answer each question and record your response.'}</span></div><div className="bu-exam-status"><span>{writing?'Individual task':'Individual part'}</span>{savingAudio||restoring?<small role="status">Preparing draft…</small>:savedDraft?<small className="bu-draft-saved"><Icon name="check" size={14}/> Draft saved</small>:null}<button className="btn b4" type="button" disabled={navDisabled} onClick={requestBack}>Back</button></div></div>
 <SubjectiveSplit left={<section className="subjective-pane bu-reading-pane" aria-label={writing?'Task prompt':'Speaking prompt'}><header className="bu-reading-pane-heading"><strong>{writing?'Task prompt':'Speaking prompt'}</strong><span>Question {current+1} of {total}</span></header><div className="subjective-pane-body">
 {item.context&&<p className="subjective-cue"><ExamText id={item.id+':context'} text={item.context.replace(/<[^>]*>/g,' ')}/></p>}
 {item.id==='w1'&&<RainShadowDiagram/>}{item.imageRef&&<QuestionGroupImage reference={item.imageRef}/>}
 {question.context&&<p className="subjective-cue"><ExamText id={question.id+':context'} text={question.context.replace(/<[^>]*>/g,' ')}/></p>}{question.imageRef&&<QuestionGroupImage reference={question.imageRef}/>}
 <h2><ExamText id={question.id+':prompt'} text={question.prompt.replace(/<[^>]*>/g,' ')}/></h2>

 </div></section>} right={<section className="subjective-pane bu-reading-pane" aria-label="Answer"><header className="bu-reading-pane-heading"><strong>{writing?'Your response':'Your recording'}</strong><button type="button" className="exam-flag bu-flag-button" aria-label={flagged.includes(question.id)?'Flagged':'Flag for review'} title="Flag for review" aria-pressed={flagged.includes(question.id)} onClick={()=>setFlagged(old=>old.includes(question.id)?old.filter(x=>x!==question.id):[...old,question.id])}><Icon name="bookmark" size={15} fill={flagged.includes(question.id)?'currentColor':'none'}/></button></header><div className="subjective-pane-body subjective-answer">
 {writing?<label><span className="sr-only">Your response</span><textarea placeholder="Write your response here…" className="inp subjective-essay" maxLength={10000} value={text[question.id]??''} disabled={action.pending} onChange={e=>setText(old=>({...old,[question.id]:e.target.value}))}/><small className="bu-word-count" aria-live="polite">Words: <strong>{wordCount}</strong> / {item.part==='Task 1'?150:250}+</small></label>:<QuestionRecording key={question.id} value={recordings[question.id]} onChange={v=>void setRecording(question.id,v)} disabled={savingAudio||restoring||action.pending||!!busyQuestion&&busyQuestion!==question.id} limit={600} onBusy={busy=>setBusyQuestion(busy?question.id:null)}/>}
 </div></section>}/>
 <footer className="subjective-bottom bu-reading-footer"><div className="subjective-question-nav bu-reading-nav-part" data-active="true" role="group" aria-label="Question navigation"><span className="exam-part-tab">{item.part}</span>{item.questions.map((qn,i)=><button key={qn.id} type="button" disabled={navDisabled} className="bu-reading-number" data-answered={isAnswered(qn.id)} data-flagged={flagged.includes(qn.id)} aria-current={i===current?'step':undefined} aria-label={'Question '+(i+1)+(isAnswered(qn.id)?', answered':'')+(flagged.includes(qn.id)?', flagged':'')} onClick={()=>setCurrent(i)}>{i+1}</button>)}</div><div className="subjective-actions exam-step-arrows"><span className="exam-nav-total">{answered}/{total} answered</span><Button size="sm" variant="outline" disabled={navDisabled||current===0} aria-label="Previous" title="Previous question" onClick={()=>setCurrent(i=>i-1)}><Icon name="arrow-right" className="bu-arrow-left" size={18}/></Button><Button size="sm" variant="outline" disabled={navDisabled||(current===total-1&&submitDisabled)} aria-label={current===total-1?"Submit":"Next"} title={current===total-1?"Submit practice":"Next question"} onClick={()=>current===total-1?requestSubmit():setCurrent(i=>i+1)}><Icon name="arrow-right" size={18}/></Button></div></footer>
 {(draftError||audioError)&&<Feedback tone="warning">{draftError||audioError}</Feedback>}{q.state.status==='error'&&<Feedback tone="error">{q.state.error.message} <Button variant="outline" onClick={()=>void q.refresh()}>Retry</Button></Feedback>}
 </section></ExamRoomFrame>
 <Modal open={confirm} title="Submit practice?" size="sm" className="bu-subjective-submit" onClose={()=>{if(!action.pending)setConfirm(false);}} closeOnBackdrop={!action.pending} footer={<><Button variant="outline" disabled={action.pending} onClick={()=>setConfirm(false)}>Cancel</Button><Button busy={action.pending} disabled={q.state.status!=='ready'} onClick={()=>{if(q.state.status==='ready')void action.run({revision:q.state.value.revision});}}>Submit practice</Button></>}><p>You are submitting {answered} of {total} answers. Choose who may view your submission.</p><fieldset className="bu-submit-visibility"><legend>Visibility</legend>{([{value:'PRIVATE',label:'Private',help:'Only you and administrators can see this submission.'},{value:'PUBLIC',label:'Public',help:'Visible on the community Forum.'}] as const).map(option=><label key={option.value} data-selected={visibility===option.value}><input type="radio" name="submission-visibility" value={option.value} checked={visibility===option.value} disabled={action.pending} onChange={()=>setVisibility(option.value as SubmissionVisibility)}/><span><strong>{option.label}</strong><small>{option.help}</small></span></label>)}</fieldset><small className="bu-submit-local">Saved in this browser only.</small>{action.error&&<Feedback tone="error">{action.error.message} Your responses are retained. <Button variant="outline" onClick={()=>void q.refresh()}>Refresh</Button></Feedback>}</Modal>
 <Modal open={leaveConfirm||blocker.state==='blocked'} title="Leave practice?" onClose={cancelLeave} footer={<><Button variant="outline" onClick={cancelLeave}>Keep practising</Button><Button variant="destructive" disabled={action.pending||!!busyQuestion||savingAudio||restoring} onClick={confirmLeave}>Leave practice</Button></>}><p>{savedDraft&&!audioError?'Your local draft is saved. You can continue from the practice catalogue.':'Any answers or recordings that could not be saved locally will be lost.'}</p></Modal></div>;
}
