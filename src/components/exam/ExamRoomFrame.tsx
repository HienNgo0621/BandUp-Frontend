import { createContext,useContext,useState,useCallback,useRef,useEffect,type ReactNode,type CSSProperties } from 'react';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';
import '../../styles/exam-room.css';
export type ExamSkill='Reading'|'Listening'|'Writing'|'Speaking';
type Contrast='light'|'dark'|'yellow';
type Selection={key:string;start:number;end:number;quote:string};
type SelectedText=Selection&{anchor:{left:number;top:number;bottom:number}};
export type ExamAnnotation=Selection&{id:number;kind:'highlight'|'note';note:string};
export interface ExamAnnotationControls {
  items: ExamAnnotation[];
  change: (items: ExamAnnotation[]) => void;
  hint: string;
  disabled?: boolean;
}
type AnnotationAccess={items:ExamAnnotation[];select:(selection:SelectedText)=>void; stableAnchors?:boolean};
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
  return <>{access?.stableAnchors&&<span hidden aria-hidden="true" data-exam-anchor={id}>{text}</span>}<span ref={ref} onMouseUp={capture} onTouchEnd={capture} onKeyUp={capture}>{points.slice(0,-1).map((start,i)=>{const end=points[i+1],active=marks.filter(m=>m.start<=start&&m.end>=end);return active.length?<mark key={start} className={active.some(m=>m.kind==='note')?'exam-note-mark':'exam-highlight'}>{text.slice(start,end)}</mark>:<span key={start}>{text.slice(start,end)}</span>})}</span></>;
}
export function ExamRoomFrame({title,skill,children,feedback,submissionDisabled,onSubmitRequest,mode='practice',audio,actions,confirmation,confirmationTitle,onCancelConfirmation,startedAt,reviewBack,countdown,annotations}:{title:string;skill:ExamSkill;children:ReactNode;feedback?:ReactNode;submissionDisabled?:boolean;onSubmitRequest?:()=>void;mode?:'practice'|'mock'|'review';reviewBack?:()=>void;audio?:ReactNode;actions?:ReactNode;confirmation?:ReactNode;confirmationTitle?:string;onCancelConfirmation?:()=>void;startedAt?:number;countdown?:number;annotations?:ExamAnnotationControls}) {
  const [contrast,setContrast]=useState<Contrast>('light');const [size,setSize]=useState(16);
  const [panel,setPanel]=useState<'options'|'contrast'|'size'|'submission'|null>(null);
  const confirming=Boolean(confirmation);
  const wasConfirming=useRef(false);
  useEffect(()=>{if(wasConfirming.current&&!confirming)setPanel(null);wasConfirming.current=confirming;},[confirming]);
  const close=useCallback(()=>{if(confirming)onCancelConfirmation?.();setPanel(null);},[confirming,onCancelConfirmation]);
  const [notesOpen,setNotesOpen]=useState(false);const [selected,setSelected]=useState<SelectedText|null>(null);const [localItems,setLocalItems]=useState<ExamAnnotation[]>([]);const next=useRef(0);
  const items = annotations?.items ?? localItems;
  const changeItems = annotations?.change ?? setLocalItems;
  const add=(kind:ExamAnnotation['kind'])=>{if(!selected||annotations?.disabled)return;next.current=Math.max(next.current,...items.map(item=>item.id))+1;const {key,start,end,quote}=selected;changeItems([...items,{key,start,end,quote,id:next.current,kind,note:''}]);setSelected(null);window.getSelection()?.removeAllRanges();if(kind==='note')setNotesOpen(true);};
  const remove=(id:number)=>changeItems(items.filter(a=>a.id!==id));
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
  return <Annotations.Provider value={{items,select:selection=>{if(!annotations?.disabled)setSelected(selection);},stableAnchors:Boolean(annotations)}}><div className={`exam-frame exam-contrast-${contrast}`} style={style}>
    <header className="exam-topbar"><div className="exam-identity"><strong>BandUp IELTS</strong><div><b>{skill} · {title}</b><small>{mode==='review'?'Answer review · Read only':countdown!==undefined?'Timed practice':mode==='practice'?'Untimed practice':'Mock test'}{countdown!==undefined?<> · <time aria-label="Time remaining">{formatElapsed(countdown)}</time></>:mode==='practice'&&startedAt!==undefined&&<> · <PracticeElapsed startedAt={startedAt}/></>}</small></div></div><div className="exam-tools">{reviewBack&&<button type="button" className="bu-review-back" onClick={reviewBack}>Back to result</button>}{audio}<button type="button" aria-label="Options" onClick={()=>setPanel('options')}><Icon name="menu" size={20}/></button><button type="button" aria-label="Notes" aria-expanded={notesOpen} onClick={()=>setNotesOpen(v=>!v)}><Icon name="pen-line" size={20}/>{items.filter(a=>a.kind==='note').length>0&&<span className="exam-note-dot"/>}</button></div></header>
    {feedback&&panel!=='submission'&&<div className="exam-feedback">{feedback}</div>}
    {selected&&panel===null&&!annotations?.disabled&&<div ref={toolbar} className="exam-selection-tools" style={{left,top}} role="group" aria-label="Selected text actions" onMouseDown={event=>event.preventDefault()}>
      <button type="button" onClick={()=>add('note')}><Icon name="pen-line" size={15}/><span>Note</span></button>
      <button type="button" onClick={()=>add('highlight')}><svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 14 9-9 4 4-9 9H7v-4ZM3 21h18"/></svg><span>Highlight</span></button></div>}
    <div className="exam-frame-body" data-notes={notesOpen}><div className="exam-workspace">{children}</div>{notesOpen&&<aside className="exam-notes" aria-label="Notes panel"><header><strong>Notes</strong><button type="button" aria-label="Close notes" onClick={()=>setNotesOpen(false)}>×</button></header><p className="exam-notes-hint">{annotations?.hint ?? 'Select text to add a note or highlight. These annotations are kept only while this room is open.'}</p>{!items.length&&<p>No annotations yet.</p>}{items.map(a=><article key={a.id}><small>{a.kind==='note'?'Note':'Highlight'}</small><blockquote>{a.quote}</blockquote>{a.kind==='note'&&<textarea aria-label={`Note ${a.id}`} rows={3} value={a.note} disabled={annotations?.disabled} onChange={e=>changeItems(items.map(v=>v.id===a.id?{...v,note:e.target.value}:v))}/>}<button type="button" disabled={annotations?.disabled} onClick={()=>remove(a.id)}>Delete {a.kind}</button></article>)}</aside>}</div>
    <Modal open={panel!==null} title={panel==='contrast'?'Contrast':panel==='size'?'Text size':panel==='submission'?(confirming?(confirmationTitle??'Submit your practice?'):'Submission'): 'Options'} onClose={close} size="sm" className={`exam-options exam-contrast-${contrast}`}>
      {panel!==null&&panel!=='options'&&!confirming&&<button type="button" className="exam-options-back" onClick={()=>setPanel('options')}>‹ Options</button>}
      {panel==='submission'?<div className="exam-submission-content">{confirming?confirmation:<>{feedback&&<div className="exam-feedback">{feedback}</div>}{actions}</>}</div>:<div className="exam-option-list">{panel==='options'?<>{(actions||onSubmitRequest)&&<button type="button" className="exam-submit-option" disabled={!actions&&submissionDisabled} onClick={()=>{if(actions)setPanel('submission');else{close();onSubmitRequest?.();}}}>Go to submission page <span>›</span></button>}<button type="button" onClick={()=>setPanel('contrast')}>Contrast <span>›</span></button><button type="button" onClick={()=>setPanel('size')}>Text size <span>›</span></button></>:panel==='contrast'?([['light','Black on white'],['dark','White on black'],['yellow','Yellow on black']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={contrast===id} onClick={()=>setContrast(id)}><span>{contrast===id?'✓':' '}</span>{label}<span className={`exam-swatch exam-contrast-${id}`}>Aa</span></button>):([['Regular',16],['Large',19],['Extra large',22]] as const).map(([label,value])=><button key={value} type="button" aria-pressed={size===value} onClick={()=>setSize(value)}><span>{size===value?'✓':' '}</span>{label}</button>)}</div>}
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
