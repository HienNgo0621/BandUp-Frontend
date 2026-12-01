import { useEffect, useRef, useState, useId, type CSSProperties, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react';
import type { PracticeSectionView } from '../services/domain/contracts';
import { Button } from '../components/ui/Button';
import '../styles/reading-room.css';

type Props = {
  sections: PracticeSectionView[];
  values: ReadonlyMap<string, string>;
  disabled: boolean;
  onChange: (questionId: string, value: string) => void;
  actions: ReactNode;
};
type MobileView = 'both' | 'passage' | 'questions';
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Presentation only: the parent still owns answers, revisions and commits. */
export function ReadingSplitPane({ sections, values, disabled, onChange, actions }: Props) {
  const uid = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>('both');
  const [width, setWidth] = useState(50);
  const [fontSize, setFontSize] = useState(16);
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const passagePane = useRef<HTMLElement>(null);
  const questionPane = useRef<HTMLElement>(null);
  const questionNodes = useRef(new Map<string, HTMLFieldSetElement>());
  const pointer = useRef<number | null>(null);
  const jump = useRef<string | null>(null);
  const section = sections.find(item => item.id === selected) ?? sections[0];
  const partIndex = sections.findIndex(item => item.id === section?.id);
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
  const style = { '--reading-left': `${width}fr`, '--reading-right': `${100 - width}fr`, '--reading-font': `${fontSize}px` } as CSSProperties;
  if (!section) return <p role="status">No reading passage is available.</p>;
  const localQuestions = section.groups.flatMap(group => group.questions);
  return <div className="bu-reading-shell" style={style}>
    <div className="bu-reading-tools">
      <div className="bu-reading-part-list" role="group" aria-label="Passages">
        {sections.map((item, index) => <button type="button" key={item.id} aria-pressed={item.id === section.id}
          className="bu-reading-chip" onClick={() => selectPart(item.id)}>Part {index + 1}</button>)}
      </div>
      <div className="bu-reading-tools-right">
        <span className="bu-reading-part-label">Part {partIndex + 1} of {sections.length}</span>
        <div className="bu-reading-font-controls" role="group" aria-label="Text size">
          <button type="button" className="bu-reading-chip" aria-label="Smaller text" disabled={fontSize <= 14} onClick={() => setFontSize(old => clamp(old - 2, 14, 22))}>A−</button>
          <button type="button" className="bu-reading-chip" aria-label="Larger text" disabled={fontSize >= 22} onClick={() => setFontSize(old => clamp(old + 2, 14, 22))}>A+</button>
        </div>
      </div>
    </div>
    <div className="bu-reading-mobile-views" role="group" aria-label="Reading view">
      {(['both', 'passage', 'questions'] as const).map(view => <button type="button" key={view} className="bu-reading-chip" aria-pressed={mobileView === view}
        onClick={() => setMobileView(view)}>{view === 'both' ? 'Both' : view === 'passage' ? 'Passage' : 'Questions'}</button>)}
    </div>
    <div className="bu-reading-body" ref={body} data-mobile-view={mobileView}>
      <section className="bu-reading-pane bu-reading-passage" ref={passagePane} id={`${uid}-passage`} aria-label="Reading passage" tabIndex={0}>
        <div className="bu-reading-pane-heading"><span>READING PASSAGE</span><span>Part {partIndex + 1}</span></div>
        <div className="bu-reading-pane-content">
          <h2>{section.title}</h2>
          {section.instructions && <p className="bu-reading-instructions">{section.instructions}</p>}
          <p className="bu-reading-text">{section.content}</p>
        </div>
      </section>
      <div className="bu-reading-divider" role="separator" aria-label="Resize reading panels" aria-orientation="vertical"
        aria-controls={`${uid}-passage ${uid}-questions`} aria-valuemin={30} aria-valuemax={70} aria-valuenow={width} tabIndex={0}
        onKeyDown={resizeWithKeyboard} onDoubleClick={() => setWidth(50)}
        onPointerDown={event => { if (event.button !== 0 || pointer.current !== null) return; event.preventDefault(); pointer.current = event.pointerId; event.currentTarget.setPointerCapture?.(event.pointerId); resizeWithPointer(event); }}
        onPointerMove={event => { if (pointer.current === event.pointerId) resizeWithPointer(event); }}
        onPointerUp={event => { if (pointer.current === event.pointerId) { pointer.current = null; if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } }}
        onPointerCancel={() => { pointer.current = null; }} onLostPointerCapture={() => { pointer.current = null; }}><span aria-hidden="true"/></div>
      <section className="bu-reading-pane bu-reading-questions" ref={questionPane} id={`${uid}-questions`} aria-label="Answer questions" tabIndex={0}>
        <div className="bu-reading-pane-heading"><span>QUESTIONS</span><span>{localQuestions.length} questions</span></div>
        <div className="bu-reading-pane-content">
          {section.groups.map(group => <section key={group.id} className="bu-reading-question-group">
            <h3>{group.type}</h3>
            {group.questions.map(question => {
              const value = values.get(question.id) ?? '';
              return <fieldset key={question.id} tabIndex={-1} data-question-active={activeQuestion === question.id} className="bu-reading-question" disabled={disabled}
                ref={node => { if (node) questionNodes.current.set(question.id, node); else questionNodes.current.delete(question.id); }} onFocus={() => setActiveQuestion(question.id)}>
                <legend>{question.number}. {question.prompt}</legend>
                {question.options ? <div className="bu-reading-options">
                  {question.options.map(option => <label key={option} className="bu-reading-option"><input type="radio" name={`${uid}-${question.id}`} checked={value === option}
                    onChange={() => onChange(question.id, option)}/><span>{option}</span></label>)}
                  <Button variant="outline" size="sm" disabled={!value} onClick={() => onChange(question.id, '')}>Clear answer</Button>
                </div> : <label className="bu-reading-answer-label">Answer {question.number}<input className="inp bu-reading-answer" value={value} onChange={event => onChange(question.id, event.target.value)}/></label>}
              </fieldset>;
            })}
          </section>)}
        </div>
      </section>
    </div>
    <footer className="bu-reading-footer">
      <div className="bu-reading-nav-title"><strong>Question navigation</strong><span>{count}/{questions.length} answered</span></div>
      <nav aria-label="Question navigation" className="bu-reading-navigation">
        {sections.map((item, index) => <div key={item.id} className="bu-reading-nav-part"><span>Part {index + 1}</span><div>
          {item.groups.flatMap(group => group.questions).map(question => <button key={question.id} type="button" className="bu-reading-number"
            data-answered={answered(question.id)} aria-current={activeQuestion === question.id ? 'step' : undefined}
            aria-label={`Go to question ${question.number}, Part ${index + 1}, ${answered(question.id) ? 'answered' : 'unanswered'}`}
            onClick={() => goToQuestion(item.id, question.id)}>{question.number}</button>)}
        </div></div>)}
      </nav>
      <div className="bu-reading-action-bar">{actions}</div>
    </footer>
  </div>;
}
