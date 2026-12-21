import {QuestionGroupImage} from '../components/exam/QuestionGroupImage';
import {TranscriptPanel} from '../components/exam/TranscriptPanel';
import {ListeningAudio} from '../components/exam/ListeningAudio';
import type {ObjectiveSkill} from '../services/domain/objectivePractice';
import { useEffect, useRef, useState, useId, type CSSProperties, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react';
import type { PracticeSectionView, ReadingReviewMark } from '../services/domain/contracts';
import { Button } from '../components/ui/Button';
import '../styles/reading-room.css';
import { StructuredQuestionGroup } from '../components/exam/StructuredQuestionGroup';
import { safeHtml } from '../services/domain/questionAuthoring';
import { RichExamText } from '../components/exam/RichExamText';
import { ExamRoomFrame, ExamText } from '../components/exam/ExamRoomFrame';

type Props = {
  skill?:ObjectiveSkill;
  noteToken?:string;
  sections: PracticeSectionView[];
  values: ReadonlyMap<string, string>;
  disabled: boolean;
  onChange: (questionId: string, value: string) => void;
  actions: ReactNode;
  title?: string;
  feedback?: ReactNode;
  submissionDisabled?: boolean;
  onSubmitRequest?: () => void;
  startedAt?: number;
  deadlineAt?: number;
  confirmation?: ReactNode;
  confirmationTitle?:string;
  onCancelConfirmation?: () => void;
  reviewMarks?:ReadonlyMap<string,ReadingReviewMark>; onExplanation?:(mark:ReadingReviewMark)=>void; onReviewBack?:()=>void;
};
type MobileView = 'both' | 'passage' | 'questions';
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Presentation only: the parent still owns answers, revisions and commits. */
export function ReadingSplitPane({ skill='Reading', noteToken,sections, values, disabled, onChange, actions, title, feedback, submissionDisabled, onSubmitRequest, startedAt, deadlineAt, confirmation, confirmationTitle, onCancelConfirmation, reviewMarks, onExplanation, onReviewBack }: Props) {
  const uid = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>('both');
  const [width, setWidth] = useState(50);
  const [flags,setFlags]=useState<Set<string>>(()=>new Set());
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const passagePane = useRef<HTMLElement>(null);
  const questionPane = useRef<HTMLElement>(null);
  const questionNodes = useRef(new Map<string, HTMLFieldSetElement>());
  const pointer = useRef<number | null>(null);
  const jump = useRef<string | null>(null);
  const section = sections.find(item => item.id === selected) ?? sections[0];
  const partIndex = sections.findIndex(item => item.id === section?.id);
  const partNumber=(title:string,index:number)=>Number(/^(?:Passage|Part)\s+(\d+)/i.exec(title)?.[1]??index+1);
  const displayedPart=section?partNumber(section.title,partIndex):1;
  const questions = sections.flatMap(item => item.groups.flatMap(group => group.questions));
  const answered = (id: string) => Boolean(values.get(id)?.trim());
  const count = questions.filter(question => answered(question.id)).length;

  // Navigate by opaque question IDs, not CSS selectors or array positions.
  // Run after the requested passage is mounted. Preserve answers in the parent.
  useEffect(() => {
    if (passagePane.current) passagePane.current.scrollTop = 0;
    if (questionPane.current && jump.current === null) questionPane.current.scrollTop = 0;
  }, [section?.id]);
  useEffect(() => {
    if (jump.current === null) return;
    const element = questionNodes.current.get(jump.current);
    if (element) {
      jump.current = null;
      element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      element.focus({ preventScroll: true });
    }
  }, [section?.id, activeQuestion, mobileView]);
  function selectPart(id: string) {
    jump.current = null;
    setSelected(id); setActiveQuestion(null);
    setMobileView('both');
  }
  function goToQuestion(partId: string, id: string) {
    const node = questionNodes.current.get(id);
    jump.current = id; setSelected(partId); setActiveQuestion(id); setMobileView('questions');
    if (node && partId === section?.id && mobileView === 'questions') {
      jump.current = null;
      node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      node.focus({ preventScroll: true });
    }
  }
  function resizeWithPointer(event: PointerEvent<HTMLDivElement>) {
    const rect = body.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    setWidth(clamp(Math.round((event.clientX - rect.left) / rect.width * 100), 30, 70));
  }
  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    setWidth(old => event.key === 'Home' ? 30 : event.key === 'End' ? 70 : clamp(old + (event.key === 'ArrowLeft' ? -5 : 5), 30, 70));
  }
  const style = { '--reading-left': `${width}fr`, '--reading-right': `${100 - width}fr` } as CSSProperties;
  if (!section) return <p role="status">No reading passage is available.</p>;
  const localQuestions = section.groups.flatMap(group => group.questions);
  const ordered=sections.flatMap(s=>s.groups.flatMap(g=>g.questions.map(q=>({part:s.id,id:q.id}))));
  const index=ordered.findIndex(q=>q.id===activeQuestion);
  const step=(delta:number)=>{const target=ordered[index<0?0:index+delta];if(target)goToQuestion(target.part,target.id);};
  return <ExamRoomFrame key={noteToken??'room'} noteToken={noteToken} sectionId={section.id} title={title??sections[0].title} skill={skill} audio={skill==='Listening'?<div className="bu-listening-toolbar">{section.audioRef?<ListeningAudio key={section.id} reference={section.audioRef} start={section.audioStart} end={section.audioEnd}/>:<span role="alert">Audio unavailable</span>}</div>:undefined} mode={reviewMarks?'review':'practice'} reviewBack={onReviewBack} feedback={feedback} submissionDisabled={submissionDisabled} onSubmitRequest={onSubmitRequest} actions={actions} startedAt={startedAt} deadlineAt={deadlineAt} confirmation={confirmation} confirmationTitle={confirmationTitle} onCancelConfirmation={onCancelConfirmation}><div className="bu-reading-shell" data-skill={skill} style={style}>
    <div className="bu-reading-tools bu-reading-part-bar">
      <div className="exam-part-instruction"><strong>Part {displayedPart}</strong>{section.instructions && <span>{section.instructions}</span>}</div>
      <div className="bu-reading-tools-right">{skill==='Listening'&&reviewMarks&&<TranscriptPanel sections={sections}/>}
        <span className="bu-reading-part-label">{sections.length===1?(skill==='Listening'?'Individual Part':'Individual passage'):`Part ${displayedPart} of ${sections.length}`}</span>

      </div>
    </div>
    <div className="bu-reading-mobile-views" role="group" aria-label="Reading view">
      {(['both', 'passage', 'questions'] as const).map(view => <button type="button" key={view} className="bu-reading-chip" aria-pressed={mobileView === view}
        onClick={() => setMobileView(view)}>{view === 'both' ? 'Both' : view === 'passage' ? (skill==='Listening'?'Audio':'Passage') : 'Questions'}</button>)}
    </div>
    <div className="bu-reading-body" ref={body} data-mobile-view={mobileView}>
      {skill==='Reading'&&<><section className="bu-reading-pane bu-reading-passage" ref={passagePane} id={`${uid}-passage`} aria-label="Reading passage" tabIndex={0}>
        <div className="bu-reading-pane-heading"><span>READING PASSAGE</span><span>Part {displayedPart}</span></div>
        <div className="bu-reading-pane-content">
          <h2>{section.title}</h2>

          {section.instructions && <p className="bu-reading-instructions">{section.instructions}</p>}
          {section.contentHtml?<div className="bu-reading-text bu-rich-passage"><RichExamText id={`passage:${section.id}`} html={section.contentHtml}/></div>:<p className="bu-reading-text"><ExamText id={`passage:${section.id}`} text={section.content??''}/></p>}
        </div>
      </section>
      <div className="bu-reading-divider" role="separator" aria-label="Resize reading panels" aria-orientation="vertical"
        aria-controls={`${uid}-passage ${uid}-questions`} aria-valuemin={30} aria-valuemax={70} aria-valuenow={width} tabIndex={0}
        onKeyDown={resizeWithKeyboard} onDoubleClick={() => setWidth(50)}
        onPointerDown={event => { if (event.button !== 0 || pointer.current !== null) return; event.preventDefault(); pointer.current = event.pointerId; event.currentTarget.setPointerCapture?.(event.pointerId); resizeWithPointer(event); }}
        onPointerMove={event => { if (pointer.current === event.pointerId) resizeWithPointer(event); }}
        onPointerUp={event => { if (pointer.current === event.pointerId) { pointer.current = null; if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } }}
        onPointerCancel={() => { pointer.current = null; }} onLostPointerCapture={() => { pointer.current = null; }}><span aria-hidden="true"/></div></>}
      <section className="bu-reading-pane bu-reading-questions" ref={questionPane} id={`${uid}-questions`} aria-label="Answer questions" tabIndex={0}>
        <div className="bu-reading-pane-heading"><span>QUESTIONS</span><span>{localQuestions.length} questions</span></div>
        <div className="bu-reading-pane-content">
          {section.groups.map(group => group.layout ? <StructuredQuestionGroup key={group.id} group={group} values={values} disabled={disabled} onChange={onChange} reviewMarks={reviewMarks} onExplanation={onExplanation} activeId={activeQuestion} onActive={setActiveQuestion} register={(id,node)=>{if(node)questionNodes.current.set(id,node);else questionNodes.current.delete(id);}} flagged={flags} onFlag={id=>setFlags(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;})}/> : <section key={group.id} className="bu-reading-question-group">
            <h3>{group.type}</h3>{group.instructionHtml?<div className="exam-group-instruction bu-rich-instruction" dangerouslySetInnerHTML={{__html:safeHtml(group.instructionHtml)}}/>:group.instruction&&<p className="exam-group-instruction">{group.instruction}</p>}{group.content&&<p className="exam-group-instruction">{group.content.replace(/\{\{(?:blank|\s*\d+\s*)\}\}/g,'______')}</p>}{group.imageRef&&<QuestionGroupImage reference={group.imageRef}/>}
            {group.questions.map(question => {
              const value = values.get(question.id) ?? '';
              const mark=reviewMarks?.get(question.id);
              return <fieldset key={question.id} tabIndex={-1} data-question-active={activeQuestion === question.id} className="bu-reading-question" data-review-status={mark?.status} disabled={disabled&&!mark}
                ref={node => { if (node) questionNodes.current.set(question.id, node); else questionNodes.current.delete(question.id); }} onFocus={() => setActiveQuestion(question.id)}>
                <legend><span>{question.number}.</span><ExamText id={`question:${question.id}`} text={question.prompt}/></legend>
                {!mark&&<button type="button" className="exam-flag" aria-label={`Flag question ${question.number}`} aria-pressed={flags.has(question.id)} onClick={()=>setFlags(old=>{const next=new Set(old);if(next.has(question.id))next.delete(question.id);else next.add(question.id);return next;})}><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill={flags.has(question.id)?'currentColor':'none'} stroke="currentColor" strokeWidth={1.8}><path d="M6 3h12v18l-6-4-6 4z"/></svg></button>}
                {question.control?.kind==='unsupported'?<p role="status">This question type is not available in API practice.</p>:question.control?.kind==='keys'&&question.options?<div className="bu-reading-options">{question.options.map(option=>{let selected:string[]=[];try{const a=JSON.parse(value||'[]');if(Array.isArray(a))selected=a;}catch{/* invalid draft */}const checked=selected.includes(option);const limit=question.control?.kind==='keys'?question.control.limit:0;return <label key={option} className="bu-reading-option" data-selected={checked}><input type="checkbox" checked={checked} disabled={disabled||(!checked&&selected.length>=limit)} onChange={()=>{const next=checked?selected.filter(x=>x!==option):[...selected,option];onChange(question.id,next.length?JSON.stringify(next):'');}}/><span>{option}</span></label>;})}</div>:question.options ? <div className="bu-reading-options">
                  {question.options.map(option => <label key={option} className="bu-reading-option" data-selected={value===option}><input type="radio" name={`${uid}-${question.id}`} checked={value === option} disabled={disabled}
                    onChange={() => onChange(question.id, option)}/><span>{option}</span></label>)}
                  {!mark&&<Button variant="outline" size="sm" disabled={!value} onClick={() => onChange(question.id, '')}>Clear answer</Button>}
                </div> : <label className="bu-reading-answer-label">Answer {question.number}<input className="inp bu-reading-answer" value={value} disabled={disabled} onChange={event => onChange(question.id, event.target.value)}/></label>}
                {mark&&<div className="bu-review-explain"><button type="button" onClick={()=>onExplanation?.(mark)}>Explanation</button></div>}
              </fieldset>;
            })}
          </section>)}
        </div>
      </section>
    </div>
    <footer className="bu-reading-footer">
      <div className="bu-reading-nav-title"><span className="exam-nav-total">{count}/{questions.length} answered</span><div className="exam-step-arrows"><button type="button" aria-label="Previous question" disabled={index<=0} onClick={()=>step(-1)}>←</button><button type="button" aria-label="Next question" disabled={index>=ordered.length-1} onClick={()=>step(1)}>→</button></div></div>
      <nav aria-label="Question navigation" className="bu-reading-navigation">
        {sections.map((item, index) => <div key={item.id} className="bu-reading-nav-part" data-active={item.id===section.id} data-complete={item.groups.flatMap(g=>g.questions).length>0&&item.groups.flatMap(g=>g.questions).every(q=>answered(q.id))}><button type="button" className="exam-part-tab" aria-label={`Part ${partNumber(item.title,index)}`} aria-pressed={item.id===section.id} onClick={()=>selectPart(item.id)}>{item.groups.flatMap(g=>g.questions).length>0&&item.groups.flatMap(g=>g.questions).every(q=>answered(q.id))&&<span className="exam-part-done" aria-label="Completed">✓ </span>}Part {partNumber(item.title,index)}</button>{item.id!==section.id?<span className="exam-part-progress">{item.groups.flatMap(g=>g.questions).filter(q=>answered(q.id)).length} of {item.groups.flatMap(g=>g.questions).length}</span>:<div className="exam-part-numbers">
          {item.groups.flatMap(group => group.questions).map(question => <button key={question.id} type="button" className="bu-reading-number"
            data-review-status={reviewMarks?.get(question.id)?.status} data-answered={answered(question.id)} data-flagged={flags.has(question.id)} aria-current={activeQuestion === question.id ? 'step' : undefined}
            aria-label={`Go to question ${question.number}, Part ${partNumber(item.title,index)}, ${answered(question.id) ? 'answered' : 'unanswered'}`}
            onClick={() => goToQuestion(item.id, question.id)}>{question.number}</button>)}
        </div>}</div>)}
      </nav>
    </footer>
  </div></ExamRoomFrame>;
}
