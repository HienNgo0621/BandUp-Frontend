import { failure, type OwnedAttempt, type PracticeCatalogView, type PracticeSessionView, type Result } from '../domain/contracts';
import type { DomainSnapshot } from '../domain/schema';
import type { QuestionBankSet } from '../../types/question-bank';
import type { PracticeQuestion, PracticeSection, QuestionGroup } from '../../types/practice';
import { scoreObjective } from './attemptWorkflow';
import { attemptView } from './projections';

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const unavailable = () => failure('unsupported', 'This reading activity is not available for this practice format.');
const normalize = (s: string) => s.trim().toLowerCase();
const textTypes = new Set<QuestionGroup['type']>(['Short Answer', 'Form Completion', 'Note Completion', 'Sentence Completion']);
const fixedChoices = (type: QuestionGroup['type']) => type === 'True / False / Not Given' ? ['True', 'False', 'Not Given']
  : type === 'Yes / No / Not Given' ? ['Yes', 'No', 'Not Given'] : undefined;

// Untimed Reading only. Never project answer keys, accepted alternatives or
// explanations into the question view. Missing passages and ambiguous option
// encodings are not silently replaced with invented content.
export function readingSections(set: QuestionBankSet): Result<PracticeSection[]> {
  if (set.skill !== 'Reading' || set.status !== 'Published' || !set.sections?.length) return unavailable();
  const questions = set.sections.flatMap(s => s.groups.flatMap(g => g.questions));
  if (!questions.length || new Set(questions.map(q => q.id)).size !== questions.length ||
      (set.questionCount !== undefined && set.questionCount !== questions.length) || !scoreObjective(questions, []).ok) return unavailable();
  if (new Set(set.sections.map(s => s.id)).size !== set.sections.length) return unavailable();
  const sections: PracticeSection[] = [];
  for (const section of set.sections) {
    if (!section.content?.trim() || !section.groups.length || new Set(section.groups.map(g => g.id)).size !== section.groups.length) return unavailable();
    const groups: QuestionGroup[] = [];
    for (const group of section.groups) {
      if (!group.questions.length) return unavailable();
      const layout = group.layout;
      const shared = layout === 'matrix' || layout === 'match' || layout === 'bank' || layout === 'flow-bank' || layout === 'multi';
      const gaps = layout === 'inline' || layout === 'bank' || layout === 'flow' || layout === 'flow-bank' || layout === 'table';
      const bank = group.choiceBank;
      if (layout === 'table') { const rows=(group.content??'').split(/\n/).filter(x=>x.trim()); const width=rows[0]?.split('|').length??0; if(width<2||rows.some(x=>x.split('|').length!==width)||rows[0]?.includes('{{blank}}')) return unavailable(); }
      if (layout === 'matrix' && group.type !== 'Matching Information') return unavailable();
      if (layout === 'match' && !['Matching Headings','Matching Features','Matching Sentence Endings','Image Label Matching'].includes(group.type)) return unavailable();
      if (layout === 'table' && group.type !== 'Table Completion') return unavailable();
      if ((layout === 'flow' || layout === 'flow-bank') && group.type !== 'Flow-chart Completion') return unavailable();
      if (layout === 'bank' && group.type !== 'Summary Completion') return unavailable();
      if (layout === 'inline' && !['Note Completion','Form Completion','Sentence Completion','Summary Completion','Diagram Label Completion','Plan Labelling','Map Labelling','Diagram Labelling'].includes(group.type)) return unavailable();
      if (gaps && (group.content?.match(/\{\{blank\}\}/g)?.length ?? 0) !== group.questions.length) return unavailable();
      if (shared && (!bank || bank.length < 2 || bank.some(x=>!x.trim()) || new Set(bank.map(normalize)).size !== bank.length)) return unavailable();
      const projected: PracticeQuestion[] = [];
      for (const question of group.questions) {
        if (!question.prompt.trim() || !Number.isSafeInteger(question.number) || question.number < 1) return unavailable();
        let choices = fixedChoices(group.type);
        if(layout==='multi'&&(group.type!=='Multiple Choice'||question.multiChoiceGroup!==group.id))return unavailable();
        if (group.type === 'Multiple Choice' || (group.type === 'Matching Information' && group.instruction !== undefined && !layout)) choices = question.options;
        if (shared) { if (!bank || !question.options || JSON.stringify(question.options)!==JSON.stringify(bank)) return unavailable(); choices = bank; }
        if (!choices && !gaps && !textTypes.has(group.type)) return unavailable();
        if (choices) {
          const keys = [question.answerKey as string, ...(question.acceptedAnswers ?? [])].map(normalize).filter(Boolean);
          const available = choices.map(normalize);
          if (choices.length < 2 || available.some(s => !s) || new Set(available).size !== available.length ||
              !keys.every(k => available.includes(k))) return unavailable();
        }
        projected.push({ id: question.id, number: question.number, prompt: question.prompt,
          ...(choices ? { options: [...choices] } : {}) });
      }
      groups.push({ id: group.id, type: group.type, startQuestionNumber: group.startQuestionNumber, questions: projected, ...(group.instruction===undefined?{}:{instruction:group.instruction}), ...(group.instructionHtml===undefined?{}:{instructionHtml:group.instructionHtml}), ...(group.content===undefined?{}:{content:group.content}), ...(layout===undefined?{}:{layout}), ...(group.imageRef?{imageRef:group.imageRef}:{}), ...(shared&&bank?{choiceBank:[...bank]}:{}) });
    }
    sections.push({ id: section.id, title: section.title, content: section.content, groups,
      ...(section.instructions === undefined ? {} : { instructions: section.instructions }) });
  }
  return ok(sections);
}

function canEdit(attempt: OwnedAttempt) {
  return attempt.skill === 'Reading' && attempt.status === 'in_progress' && attempt.stage === 'Reading' &&
    attempt.remainingSeconds === undefined && attempt.submittedAt === undefined && attempt.result === undefined;
}
function hasSupportedSavedAnswers(attempt: OwnedAttempt, sections: PracticeSection[]) {
  const questions = new Map(sections.flatMap(s => s.groups.flatMap(g => g.questions)).map(q => [q.id, q]));
  return attempt.answers.every(a => {
    const question = questions.get(a.questionId);
    return question && typeof a.value === 'string' && (!question.options || !a.value || question.options.includes(a.value));
  });
}
/** Metadata derived only from validated question groups and explicitly labeled passages. */
export function readingFilterMetadata(sections: PracticeSection[]) {
  const questionTypes = [...new Set(sections.flatMap(s => s.groups.map(g => g.type)))];
  const passages = [...new Set(sections.flatMap(s => {
    const match = /^Passage\s+([1-3])(?=\s|:|$)/i.exec(s.title.trim());
    return match ? [`Passage ${match[1]}`] : [];
  }))];
  const questionCount = sections.reduce((n,s)=>n+s.groups.reduce((m,g)=>m+g.questions.length,0),0);
  return { questionTypes, passages, questionCount };
}
export function readingCatalog(snapshot: DomainSnapshot, ownerId: string): PracticeCatalogView {
  const eligible = snapshot.questionBank.flatMap(set => {
    const sections = readingSections(set);
    return sections.ok ? [{ set, sections: sections.value }] : [];
  });
  const sets = eligible.map(({ set, sections }) => ({ id: set.id, title: set.title,
    ...(set.source === undefined ? {} : { source: set.source }), ...readingFilterMetadata(sections) }));
  const attempts = snapshot.attempts.flatMap(a => {
    if (a.ownerId !== ownerId || a.skill !== 'Reading') return [];
    const set = snapshot.questionBank.find(q => q.id === a.questionSetId);
    const entry = eligible.find(e => e.set.id === a.questionSetId);
    if (!set || (a.status !== 'completed' && (!entry || !canEdit(a) || !hasSupportedSavedAnswers(a, entry.sections)))) return [];
    return [{ id: a.id, questionSetId: a.questionSetId, title: set.title,
      status: a.status === 'completed' ? 'completed' as const : 'in_progress' as const,
      ...(a.status === 'completed' && a.result.score !== undefined ? { score: a.result.score } : {}) }];
  });
  return { sets, attempts };
}
export function readingSession(snapshot: DomainSnapshot, attempt: OwnedAttempt): Result<PracticeSessionView> {
  if (attempt.skill !== 'Reading') return unavailable();
  const set = snapshot.questionBank.find(q => q.id === attempt.questionSetId);
  if (!set) return failure('not-found', 'This activity is unavailable.');
  // Historical totals are the committed result, not recomputed from mutable content.
  if (attempt.status === 'completed') return ok({ title: set.title, attempt: attemptView(attempt), sections: [] });
  if (!canEdit(attempt)) return unavailable();
  const sections = readingSections(set); if (!sections.ok) return sections;
  if (!hasSupportedSavedAnswers(attempt, sections.value)) return unavailable();
  return ok({ title: set.title, attempt: attemptView(attempt), sections: sections.value });
}
