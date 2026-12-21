import {AuthContext} from '../../contexts/AuthContext';
import {fromServerMark,toServerMark,readExamMarks,writeExamMarks,type LocalExamMark} from '../../services/adapters/annotationStore';
import type {AttemptAnnotationInput,SubmittedAttempt} from '../../services/domain/practiceAttempt';
import { createContext,useContext,useState,useCallback,useRef,useEffect,type ReactNode,type CSSProperties } from 'react';
import {useOptionalRepositoryAccess} from '../../contexts/RepositoryIntegrationContext';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import '../../styles/exam-room.css';
export type ExamSkill='Reading'|'Listening'|'Writing'|'Speaking';
type Contrast='light'|'dark'|'yellow';
type Selection={key:string;start:number;end:number;quote:string};
type SelectedText=Selection&{anchor:{left:number;top:number;bottom:number}};
type Annotation=Selection&{id:number;kind:'highlight'|'note';note:string;sectionId?:string};
type AnnotationAccess={items:Annotation[];select:(selection:SelectedText)=>void};
const Annotations=createContext<AnnotationAccess|null>(null);
// All text offsets are relative to this immutable block; never mutate DOM or use HTML injection.
export function ExamText({id,text}:{id:string;text:string}) {
  const access=useContext(Annotations);const ref=useRef<HTMLSpanElement>(null);
  const marks=access?.items.filter(a=>a.key===id&&a.start>=0&&a.end<=text.length&&text.slice(a.start,a.end)===a.quote)??[];
  const points=[...new Set([0,text.length,...marks.flatMap(a=>[a.start,a.end])])].sort((a,b)=>a-b);
  function capture(){const s=window.getSelection(),el=ref.current;if(!s||s.rangeCount!==1||s.isCollapsed||!el)return;const range=s.getRangeAt(0);if(!el.contains(range.startContainer)||!el.contains(range.endContainer))return;
    const offset=(node:Node,index:number)=>{const r=document.createRange();r.selectNodeContents(el);r.setEnd(node,index);return r.toString().length;};
    const start=offset(range.startContainer,range.startOffset),end=offset(range.endContainer,range.endOffset);if(end>start&&end<=text.length&&text.slice(start,end).trim()){const rect=typeof range.getBoundingClientRect==='function'?range.getBoundingClientRect():el.getBoundingClientRect();access?.select({key:id,start,end,quote:text.slice(start,end),anchor:{left:rect.left+rect.width/2,top:rect.top,bottom:rect.bottom}});}
  }
  return <span ref={ref} data-bandup-annotation-key={id} onMouseUp={capture} onTouchEnd={capture} onKeyUp={capture}>{points.slice(0,-1).map((start,i)=>{const end=points[i+1],active=marks.filter(m=>m.start<=start&&m.end>=end);return active.length?<mark key={start} className={active.some(m=>m.kind==='note')?'exam-note-mark':'exam-highlight'}>{text.slice(start,end)}</mark>:<span key={start}>{text.slice(start,end)}</span>})}</span>;
}
export function ExamRoomFrame({title,skill,children,feedback,submissionDisabled,onSubmitRequest,mode='practice',audio,actions,confirmation,confirmationTitle,onCancelConfirmation,startedAt,deadlineAt,reviewBack,noteToken,sectionId}:{title:string;skill:ExamSkill;children:ReactNode;feedback?:ReactNode;submissionDisabled?:boolean;onSubmitRequest?:()=>void;mode?:'practice'|'mock'|'review';reviewBack?:()=>void;audio?:ReactNode;actions?:ReactNode;confirmation?:ReactNode;confirmationTitle?:string;onCancelConfirmation?:()=>void;startedAt?:number;deadlineAt?:number;noteToken?:string;sectionId?:string}) {
  const [contrast,setContrast]=useState<Contrast>('light');const [size,setSize]=useState(16);
  const [panel,setPanel]=useState<'options'|'contrast'|'size'|'submission'|null>(null);
  const confirming=Boolean(confirmation);
  const wasConfirming=useRef(false);
  useEffect(()=>{if(wasConfirming.current&&!confirming)setPanel(null);wasConfirming.current=confirming;},[confirming]);
  const close=useCallback(()=>{if(confirming)onCancelConfirmation?.();setPanel(null);},[confirming,onCancelConfirmation]);
  const access=useOptionalRepositoryAccess();const user=useContext(AuthContext)?.user;
  const apiAnnotations=Boolean(access?.apiTransport&&access.practiceAttempts&&user?.role==='student'&&noteToken&&sectionId&&(skill==='Reading'||skill==='Listening'));
  const [notesOpen,setNotesOpen]=useState(false);const [selected,setSelected]=useState<SelectedText|null>(null);const [items,setItems]=useState<Annotation[]>(()=>apiAnnotations&&mode!=='review'?readExamMarks(user!.id,noteToken!):[]);const next=useRef(items.reduce((n,a)=>Math.max(n,a.id),0));
  const itemsRef=useRef(items);const [annotationStatus,setAnnotationStatus]=useState('');const [annotationPending,setAnnotationPending]=useState(false);const [annotationReady,setAnnotationReady]=useState(mode!=='review');const submitted=useRef<SubmittedAttempt|null>(null);const untouched=useRef<AttemptAnnotationInput[]>([]);const annotationBusy=useRef(false);
  const updateItems=(fn:(old:Annotation[])=>Annotation[])=>{const updated=fn(itemsRef.current);itemsRef.current=updated;setItems(updated);if(apiAnnotations&&mode!=='review'){const list=updated.filter((a):a is LocalExamMark=>typeof a.sectionId==='string');if(!writeExamMarks(user!.id,noteToken!,list))setAnnotationStatus('Annotations could not be saved on this device. Keep this tab open and retry.');else setAnnotationStatus('');}};
  useEffect(()=>{if(!apiAnnotations||mode!=='review'||!noteToken||!access?.practiceAttempts)return;let current=true;setAnnotationReady(false);setAnnotationPending(true);setAnnotationStatus('Loading saved annotations…');submitted.current=null;untouched.current=[];
   void access.practiceAttempts.get(noteToken).then(result=>{if(!current)return;setAnnotationPending(false);if(!result.ok){setAnnotationStatus(result.error.message);return;}if(result.value.status!=='SUBMITTED'){setAnnotationStatus('Only submitted attempts support server annotations.');return;}submitted.current=result.value;const local:Annotation[]=[];for(const a of result.value.annotations){const m=fromServerMark(a,++next.current);if(m)local.push(m);else untouched.current.push(a);}itemsRef.current=local;setItems(local);setAnnotationReady(true);setAnnotationStatus(untouched.current.length?'Some annotations use another display format and will be preserved.':'');});return()=>{current=false;};},[access,apiAnnotations,mode,noteToken]);
  async function saveReviewAnnotations(){if(!apiAnnotations||mode!=='review'||!annotationReady||!submitted.current||!access?.practiceAttempts||annotationBusy.current)return;const values:AttemptAnnotationInput[]=[];for(const a of itemsRef.current){if(!a.sectionId){setAnnotationStatus('An annotation has no section.');return;}const m=toServerMark({...a,sectionId:a.sectionId});if(!m){setAnnotationStatus('Enter text for each note or remove the empty note.');return;}values.push(m);}annotationBusy.current=true;setAnnotationPending(true);try{const result=await access.practiceAttempts.replaceAnnotations(submitted.current,[...untouched.current,...values]);setAnnotationStatus(result.ok?'Annotations saved.':result.error.message);}catch{setAnnotationStatus('Unable to save annotations. Try again.');}finally{annotationBusy.current=false;setAnnotationPending(false);}}

  const add=(kind:Annotation['kind'])=>{if(!selected)return;const id=++next.current;const {key,start,end,quote}=selected;if(apiAnnotations&&mode==='review'&&(!annotationReady||annotationPending))return;updateItems(old=>[...old,{key,start,end,quote,id,kind,note:'',...(apiAnnotations&&sectionId?{sectionId}:{})}]);setSelected(null);window.getSelection()?.removeAllRanges();if(kind==='note')setNotesOpen(true);};
  const remove=(id:number)=>{if(!annotationPending)updateItems(old=>old.filter(a=>a.id!==id));};

  const [noteSaving,setNoteSaving]=useState<number|null>(null),[noteStatus,setNoteStatus]=useState(''),[savedNotes,setSavedNotes]=useState<number[]>([]);
  const noteBusy=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  async function saveNote(a:Annotation){
    if(!access?.repositories.learning.manageNote||noteBusy.current||!a.note.trim())return;
    noteBusy.current=true;setNoteSaving(a.id);setNoteStatus('');
    try{const read=await access.reads.learning.notes();if(!alive.current)return;if(!read.ok){setNoteStatus(read.error.message);return;}
     const result=await access.repositories.learning.manageNote({kind:'create',note:{type:'Other',heading:a.quote.slice(0,157)+(a.quote.length>157?'…':''),meaning:a.note,source:skill+' · '+title,reference:{kind:skill,title,quote:a.quote.slice(0,4000),...(noteToken?{token:noteToken}:{})}}},{expectedRevision:read.value.revision,operationId:crypto.randomUUID()});
     if(!alive.current)return;if(result.ok){setSavedNotes(old=>[...old,a.id]);setNoteStatus('Saved to Notes.');}else setNoteStatus(result.error.message);
    }catch{if(alive.current)setNoteStatus('Unable to save this note. Try again.');}finally{noteBusy.current=false;if(alive.current)setNoteSaving(null);}
  }

  const style={'--exam-font':`${size}px`} as CSSProperties;
  const toolbar=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!selected)return;
    const dismiss=()=>setSelected(null);
    const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!toolbar.current?.contains(event.target))dismiss();};
    const keyboard=(event:KeyboardEvent)=>{if(event.key==='Escape')dismiss();};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',keyboard);
    window.addEventListener('resize',dismiss);window.addEventListener('scroll',dismiss,true);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',keyboard);window.removeEventListener('resize',dismiss);window.removeEventListener('scroll',dismiss,true);};
  },[selected]);
  const left=selected?Math.max(8,Math.min(window.innerWidth-144,selected.anchor.left-68)):0;
  const top=selected?Math.max(8,Math.min(window.innerHeight-64,selected.anchor.top>=64?selected.anchor.top-58:selected.anchor.bottom+8)):0;
  return <Annotations.Provider value={{items,select:setSelected}}><div className={`exam-frame exam-contrast-${contrast}`} style={style}>
    <header className="exam-topbar"><div className="exam-identity"><strong>BandUp IELTS</strong><div><b>{skill} · {title}</b><small>{mode==='review'?'Answer review · Read only':mode==='practice'?(deadlineAt===undefined?'Untimed practice':'Timed practice'):'Mock test'}{mode==='practice'&&deadlineAt!==undefined?<> · <PracticeCountdown deadlineAt={deadlineAt}/></>:mode==='practice'&&startedAt!==undefined&&<> · <PracticeElapsed startedAt={startedAt}/></>}</small></div></div><div className="exam-tools">{reviewBack&&<button type="button" className="bu-review-back" onClick={reviewBack}>Back to result</button>}{audio}<button type="button" aria-label="Options" onClick={()=>setPanel('options')}><Icon name="menu" size={20}/></button><button type="button" aria-label="Notes" aria-expanded={notesOpen} onClick={()=>setNotesOpen(v=>!v)}><Icon name="pen-line" size={20}/>{items.filter(a=>a.kind==='note').length>0&&<span className="exam-note-dot"/>}</button></div></header>
    {feedback&&panel!=='submission'&&<div className="exam-feedback">{feedback}</div>}
    {selected&&panel===null&&<div ref={toolbar} className="exam-selection-tools" style={{left,top}} role="group" aria-label="Selected text actions" onMouseDown={event=>event.preventDefault()}>
      <button type="button" onClick={()=>add('note')}><Icon name="pen-line" size={15}/><span>Note</span></button>
      <button type="button" onClick={()=>add('highlight')}><svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 14 9-9 4 4-9 9H7v-4ZM3 21h18"/></svg><span>Highlight</span></button></div>}
    <div className="exam-frame-body" data-notes={notesOpen}><div className="exam-workspace">{children}</div>{notesOpen&&<aside className="exam-notes" aria-label="Notes panel"><header><strong>Notes</strong><button type="button" aria-label="Close notes" onClick={()=>setNotesOpen(false)}>×</button></header><p className="exam-notes-hint">Select text to add a note or highlight. Highlights are temporary. {apiAnnotations?(mode==='review'?'Use Save annotations to store changes on the server.':'Annotations stay on this device until submission.'):(access?.repositories.learning.manageNote?'Use Save to Notes to keep a note.':'Annotations are kept only while this room is open.')}</p>{annotationStatus&&<p role="status">{annotationStatus}</p>}{apiAnnotations&&mode==='review'&&<button type="button" disabled={!annotationReady||annotationPending} onClick={()=>void saveReviewAnnotations()}>{annotationPending?'Saving / loading…':'Save annotations'}</button>}{noteStatus&&<p role="status">{noteStatus}</p>}{!items.length&&<p>No annotations yet.</p>}{items.map(a=><article key={a.id}><small>{a.kind==='note'?'Note':'Highlight'}</small><blockquote>{a.quote}</blockquote>{a.kind==='note'&&<textarea aria-label={`Note ${a.id}`} rows={3} disabled={annotationPending||savedNotes.includes(a.id)||noteSaving===a.id} maxLength={4000} value={a.note} onChange={e=>updateItems(old=>old.map(v=>v.id===a.id?{...v,note:e.target.value}:v))}/>}{a.kind==='note'&&!apiAnnotations&&access?.repositories.learning.manageNote&&<button type="button" disabled={!a.note.trim()||noteSaving!==null||savedNotes.includes(a.id)} onClick={()=>void saveNote(a)}>{savedNotes.includes(a.id)?'Saved':noteSaving===a.id?'Saving…':'Save to Notes'}</button>}<button type="button" disabled={noteSaving===a.id} onClick={()=>remove(a.id)}>{savedNotes.includes(a.id)?'Remove annotation':'Delete '+a.kind}</button></article>)}</aside>}</div>
    <Modal open={panel!==null} title={panel==='contrast'?'Contrast':panel==='size'?'Text size':panel==='submission'?(confirming?(confirmationTitle??'Submit your practice?'):'Submission'): 'Options'} onClose={close} size="sm" className={`exam-options exam-contrast-${contrast}`}>
      {panel!==null&&panel!=='options'&&!confirming&&<button type="button" className="exam-options-back" onClick={()=>setPanel('options')}>‹ Options</button>}
      {panel==='submission'?<div className="exam-submission-content">{confirming?confirmation:<>{feedback&&<div className="exam-feedback">{feedback}</div>}{actions}</>}</div>:<div className="exam-option-list">{panel==='options'?<>{(actions||onSubmitRequest)&&<button type="button" className="exam-submit-option" disabled={!actions&&submissionDisabled} onClick={()=>{if(actions)setPanel('submission');else{close();onSubmitRequest?.();}}}>{skill==='Writing'||skill==='Speaking'?'Submit practice':'Go to submission page'} <span>›</span></button>}<button type="button" onClick={()=>setPanel('contrast')}>Contrast <span>›</span></button><button type="button" onClick={()=>setPanel('size')}>Text size <span>›</span></button></>:panel==='contrast'?([['light','Black on white'],['dark','White on black'],['yellow','Yellow on black']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={contrast===id} onClick={()=>setContrast(id)}><span>{contrast===id?'✓':' '}</span>{label}<span className={`exam-swatch exam-contrast-${id}`}>Aa</span></button>):([['Regular',16],['Large',19],['Extra large',22]] as const).map(([label,value])=><button key={value} type="button" aria-pressed={size===value} onClick={()=>setSize(value)}><span>{size===value?'✓':' '}</span>{label}</button>)}</div>}
    </Modal>
  </div></Annotations.Provider>;
}

export function elapsedSeconds(startedAt:number,now:number){return Number.isFinite(startedAt)&&startedAt>0&&Number.isFinite(now)?Math.max(0,Math.floor((now-startedAt)/1000)):0;}
export function formatElapsed(seconds:number){const n=Math.max(0,Math.floor(seconds));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');}
function PracticeElapsed({startedAt}:{startedAt:number}){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{setNow(Date.now());const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[startedAt]);
  return <time aria-label="Elapsed since attempt started" title="Elapsed time since starting this attempt, including time away">{formatElapsed(elapsedSeconds(startedAt,now))}</time>;
}

function PracticeCountdown({deadlineAt}:{deadlineAt:number}){const [now,setNow]=useState(Date.now);useEffect(()=>{setNow(Date.now());const timer=window.setInterval(()=>setNow(Date.now()),250);return()=>window.clearInterval(timer);},[deadlineAt]);return <time aria-label="Time remaining">{formatElapsed(Math.max(0,Math.ceil((deadlineAt-now)/1000)))}</time>;}
