import type { ExamAnswer, ExamResult, ReadingReviewSnapshot } from '../../types/exam';
import type { ReadingReview, ReadingReviewMark } from '../domain/contracts';
import { scoreObjective } from './attemptWorkflow';

/** Build a detached, read-only review from the captured content, never mutate a grade.
 * Prefix scoring intentionally reuses the canonical scorer (including duplicate
 * multiple-answer marks), rather than maintaining a second scoring algorithm. */
export function buildReadingReview(snapshot: ReadingReviewSnapshot, answers: ExamAnswer[], saved: ExamResult, origin: ReadingReview['origin']): ReadingReview | undefined {
  const questions = snapshot.sections.flatMap(s => s.groups.flatMap(g => g.questions));
  if (!questions.length || questions.length > 500 || new Set(questions.map(q => q.id)).size !== questions.length) return undefined;
  const byId = new Map(answers.map(a => [a.questionId, a.value]));
  const ids = new Set(questions.map(q => q.id));
  if (byId.size !== answers.length || answers.some(a => !ids.has(a.questionId))) return undefined;
  const total = scoreObjective(questions, answers);
  if (!total.ok || saved.score === undefined || saved.correct === undefined || saved.incorrect === undefined || saved.unanswered === undefined ||
      saved.score !== total.value.score || saved.correct !== total.value.correct || saved.incorrect !== total.value.incorrect || saved.unanswered !== total.value.unanswered) return undefined;
  const groupsByQuestion=new Map(snapshot.sections.flatMap(s=>s.groups.flatMap(g=>g.questions.map(q=>[q.id,g] as const))));
  const marks = new Map<string, ReadingReviewMark>();
  let previous = 0, blanks = 0;
  for (let i=0;i<questions.length;i++) {
    const q = questions[i], prefix = scoreObjective(questions.slice(0,i+1), answers);
    if (!prefix.ok || prefix.value.correct === undefined || prefix.value.unanswered === undefined || typeof q.answerKey !== 'string') return undefined;
    const value = byId.get(q.id);
    const status = prefix.value.correct > previous ? 'correct' : prefix.value.unanswered > blanks ? 'unanswered' : 'incorrect';
    marks.set(q.id, {id:q.id,number:q.number,prompt:q.prompt,options:[...(q.options??(groupsByQuestion.get(q.id)?.type==='True / False / Not Given'?['True','False','Not Given']:groupsByQuestion.get(q.id)?.type==='Yes / No / Not Given'?['Yes','No','Not Given']:[]))],answer:Array.isArray(value)?value.join(', '):value??'',accepted:[...new Set([q.answerKey,...(q.acceptedAnswers??[])])],explanation:q.explanation??'',status});
    previous=prefix.value.correct; blanks=prefix.value.unanswered;
  }
  return {title:snapshot.title,origin,sections:snapshot.sections.map(s=>({id:s.id,title:s.title,content:s.content??'',contentHtml:s.contentHtml,...(s.audioRef?{audioRef:s.audioRef}:{}),...(s.audioStart===undefined?{}:{audioStart:s.audioStart}),...(s.audioEnd===undefined?{}:{audioEnd:s.audioEnd}),...(s.transcript?{transcript:s.transcript}:{}),instructions:s.instructions??'',groups:s.groups.map(g=>({id:g.id,type:g.layout==='multi'?'Multiple Choice – Multiple Answers':g.type,instruction:g.instruction??'',instructionHtml:g.instructionHtml??'',content:g.content??'',imageRef:g.imageRef,layout:g.layout,choiceBank:[...(g.choiceBank??[])],questions:g.questions.map(q=>marks.get(q.id)!)}))}))};
}
