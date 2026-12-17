import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatElapsed } from '../components/exam/ExamRoomFrame';
import { ResultLayout } from '../components/exam/ResultLayout';
import { PracticeResultSummary } from '../components/exam/PracticeResultSummary';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import type { ReadingReview, ReadingReviewMark } from '../services/domain/contracts';
import { practiceAnswerValue, type AttemptAnnotation, type AttemptQuestion, type PracticeAttemptRepository, type QuestionResult, type SubmittedAttempt } from '../services/domain/practiceAttempt';
import { ApiAttemptAnswer } from './ApiAttemptAnswer';
import { ReadingReviewPanel } from './ReadingReviewPanel';
import { annotationInputs, reviewAnnotations } from './practiceAttemptAnnotations';
import { studentPracticePath } from './practiceAttemptRoutes';

function toMark(question: AttemptQuestion, result: QuestionResult): ReadingReviewMark {
  const choices = 'choices' in question.control ? question.control.choices : [];
  const label = (key: string) => choices.find(choice=>choice.key===key)?.text || key;
  const answer = result.yourAnswer;
  const display = !answer ? '' : 'text' in answer ? answer.text : 'keys' in answer
    ? answer.keys.map(label).join(', ') : label(practiceAnswerValue(answer));
  return {
    id: result.id, number: question.number, prompt: question.prompt, options: choices.map(choice=>choice.text || choice.key),
    answer: display, accepted: result.accepted.map(label), explanation: result.explanation ?? '',
    status: result.score === question.units ? 'correct' : !answer ? 'unanswered' : 'incorrect',
    points: { score: result.score, units: question.units },
  };
}

export function ApiPracticeResult({ attempt, repository, title, catalogueId }: {
  attempt: SubmittedAttempt; repository: PracticeAttemptRepository; title?: string; catalogueId?: string;
}) {
  const [detail, setDetail] = useState(false);
  const [saved, setSaved] = useState<AttemptAnnotation[]>(attempt.annotations);
  const [marks, setMarks] = useState(()=>reviewAnnotations(attempt.annotations, attempt.sections).items);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const active = useRef(false);
  const pending = useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const name = title ?? (attempt.mode === 'TEST' ? 'Full test' : attempt.sections[0].title);
  const { review, values, answers } = useMemo(()=>{
    const results = new Map(attempt.questions.map(row=>[row.id,row]));
    const answers = new Map(attempt.sections.flatMap(section=>section.groups.flatMap(group=>group.questions.map(question=>[question.id,{group,question}] as const))));
    const values = new Map(attempt.questions.map(row=>[row.id,practiceAnswerValue(row.yourAnswer)] as const));
    const review: ReadingReview = {
      title: name, origin: 'backend-current',
      sections: attempt.sections.map(section=>({
        id: section.id, title: section.title, content: section.content ?? '', instructions: section.instructions ?? '', remoteAudioUrl: section.remoteAudioUrl,
        groups: section.groups.map(group=>({
          id: group.id, type: group.type, instruction: group.instruction ?? '', instructionHtml: '', content: group.content ?? '',
          choiceBank: [], remoteImageUrl: group.remoteImageUrl, questions: group.questions.map(question=>toMark(question, results.get(question.id)!)),
        })),
      })),
    };
    return { review, values, answers };
  },[attempt,name]);
  const baseline = reviewAnnotations(saved, attempt.sections);
  const changed = JSON.stringify(marks) !== JSON.stringify(baseline.items);
  async function saveAnnotations() {
    if (!changed || pending.current) return;
    if (marks.some(mark=>mark.kind==='note'&&!mark.note.trim())) {
      setMessage({ error: true, text: 'Add text to each note or delete the empty note before saving.' });
      return;
    }
    pending.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await repository.replaceAnnotations(attempt, [...baseline.unplaced, ...annotationInputs(marks, attempt.sections)]);
      if (!active.current) return;
      if (result.ok) {
        setSaved(result.value);
        setMarks(reviewAnnotations(result.value, attempt.sections).items);
        setMessage({ error: false, text: 'Annotations saved.' });
      } else setMessage({ error: true, text: result.error.message });
    } finally { pending.current = false; if (active.current) setBusy(false); }
  }
  const feedback = message && <Feedback tone={message.error ? 'error' : 'success'}>{message.text}</Feedback>;
  const panel = <ReadingReviewPanel review={review} skill={attempt.skill} detailMode={detail} onDetailed={()=>setDetail(true)} onSummary={()=>setDetail(false)}
    room={{
      sections: attempt.sections, values, renderAnswer: id=>{ const row=answers.get(id)!;return <ApiAttemptAnswer {...row} values={values} disabled set={()=>{}}/>; },
      annotations: { items: marks, change: setMarks, disabled: busy, hint: 'Select text to add highlights or notes. Use Save annotations to update the result.' },
      feedback: <>{feedback}{changed&&<Button busy={busy} onClick={()=>void saveAnnotations()}>Save annotations</Button>}</>, actions: null,
    }}/>;
  if (detail) return panel;
  const retake = attempt.mode === 'SECTION' ? `?section=${attempt.sections[0].id}`
    : catalogueId ? `?view=tests&test=${catalogueId}` : '?view=tests';
  const counts = { correct: 0, incorrect: 0, unanswered: 0 };
  for (const section of review.sections) {
    for (const group of section.groups) {
      for (const question of group.questions) counts[question.status] += 1;
    }
  }
  return <ResultLayout><div className="bu-reading-result">
    <h1 className="bu-r-title">Practice result: {name} <span className="bu-r-skill">{attempt.skill}</span></h1>
    <PracticeResultSummary label="Backend result" score={`${attempt.score}/${attempt.maxScore}`}
      accuracy={attempt.maxScore ? `${(attempt.score / attempt.maxScore * 100).toFixed(1)}%` : '—'}
      elapsed={formatElapsed(attempt.durationSeconds)} band={attempt.band !== null ? { label: 'Band', value: attempt.band } : undefined} counts={counts}/>
    <p className="bu-review-note">Submitted <time dateTime={new Date(attempt.submittedAt).toISOString()}>{new Date(attempt.submittedAt).toLocaleString()}</time>.
      Review shows the current published content alongside the saved Backend result.</p>
    {baseline.unplaced.length>0&&<p>{baseline.unplaced.length} saved annotations are linked to text that cannot be located in this review.</p>}
    {panel}
    <div className="bu-r-actions">
      <Link className="btn b4" to={{ pathname: studentPracticePath(attempt.skill), search: attempt.mode==='TEST'?'?view=tests':'' }}>Back to practice</Link>
      <Link className="btn b4" to="/workspace/student/history">Learning History</Link>
      <Link className="btn b4" to={{ pathname:studentPracticePath(attempt.skill), search:retake }}>Try again</Link>
    </div>
  </div></ResultLayout>;
}
