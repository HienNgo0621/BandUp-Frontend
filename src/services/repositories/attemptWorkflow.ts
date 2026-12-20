import { failure, type FinalizedExamResult, type OwnedAttempt, type Result } from '../domain/contracts';
import type { DomainSnapshot } from '../domain/schema';
import type { ExamAnswer } from '../../types/exam';
import type { PracticeQuestion } from '../../types/practice';
import { serializeSnapshot } from '../storage/snapshotCodec';
import { isRecord } from '../storage/localStorageService';

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const invalid = () => failure('validation', 'Check your answers and try again.');
const unsupported = () => failure('unsupported', 'This practice format is not supported for automatic scoring yet.');
export const resultHistoryId = (attemptId: string) => 'attempt-result:' + attemptId;

// Existing single-skill, published Listening/Reading content only. Do not guess
// questions, stage membership, timers or scoring for full-length mock tests.
export function objectiveQuestions(snapshot: DomainSnapshot, attempt: OwnedAttempt): Result<PracticeQuestion[]> {
  if (attempt.skill !== 'Reading' && attempt.skill !== 'Listening') return unsupported();
  const set = snapshot.questionBank.find((q) => q.id === attempt.questionSetId);
  const pinned=attempt.readingReviewSnapshot;
  if (!set || set.skill !== attempt.skill || (set.status !== 'Published' && !(set.status==='Archived'&&pinned)) || !(pinned?.sections??set.sections))
    return failure('not-ready', 'The practice questions are unavailable.');
  const selected=(pinned?.sections??set.sections!).filter(s=>!attempt.partId||s.id===attempt.partId);
  if(attempt.partId&&selected.length!==1)return failure('not-ready','Part content is unavailable.');
  const questions = selected.flatMap((s) => s.groups.flatMap((g) => g.questions));
  if (!questions.length || new Set(questions.map((q) => q.id)).size !== questions.length ||
      (!attempt.partId && set.questionCount !== undefined && set.questionCount !== questions.length))
    return failure('not-ready', 'The practice questions need review before you continue.');
  return ok(questions);
}

// Patch only supplied question IDs; never delete unsupplied saved answers.
// An empty string/array represents an explicitly cleared answer.
export function mergeAnswers(attempt: OwnedAttempt, questions: PracticeQuestion[], input: unknown): Result<ExamAnswer[]> {
  const encoded = serializeSnapshot(input); if (!encoded.ok) return invalid();
  const raw: unknown = JSON.parse(encoded.value);
  if (!Array.isArray(raw)) return invalid();
  const allowed = new Set(questions.map((q) => q.id));
  const merged = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const seen = new Set<string>();
  for (const a of raw) {
    if (!isRecord(a) || typeof a.questionId !== 'string' || !allowed.has(a.questionId) || seen.has(a.questionId) ||
        typeof a.updatedAt !== 'number' || !Number.isFinite(a.updatedAt) ||
        !(typeof a.value === 'string' || (Array.isArray(a.value) && a.value.every((v) => typeof v === 'string'))) ||
        Object.keys(a).some((k) => !['questionId', 'updatedAt', 'value'].includes(k))) return invalid();
    seen.add(a.questionId);
    const next: ExamAnswer = { questionId: a.questionId, value: a.value as ExamAnswer['value'], updatedAt: a.updatedAt };
    const previous = merged.get(next.questionId);
    if (previous && next.updatedAt < previous.updatedAt) return failure('conflict', 'An answer has changed. Reload the saved attempt.', true);
    merged.set(next.questionId, { ...previous, ...next });
  }
  return ok([...merged.values()]);
}

// Prototype v10's objective-answer comparison trims and ignores case.
// Support explicit scalar keys/alternatives only. Do not infer a band or grade
// multi-answer questions, missing keys, Writing/Speaking, or ambiguous pipe keys.
export function scoreObjective(questions: PracticeQuestion[], answers: ExamAnswer[]): Result<FinalizedExamResult> {
  const byId = new Map(answers.map((a) => [a.questionId, a.value]));
  const normalize = (s: string) => s.trim().toLowerCase();
  let correct = 0, incorrect = 0, unanswered = 0;
  const used = new Map<string,Set<string>>();
  for (const q of questions) {
    if (typeof q.answerKey !== 'string' || !normalize(q.answerKey) || q.answerKey.includes('|')) return unsupported();
    const keys = [q.answerKey, ...(q.acceptedAnswers ?? [])].map(normalize).filter(Boolean);
    if (keys.some((k) => k.includes('|'))) return unsupported();
    const value = byId.get(q.id);
    if (Array.isArray(value)) {
      if (value.length === 0 || value.every((s) => !s.trim())) { unanswered++; continue; }
      return unsupported();
    }
    if (value === undefined || !normalize(value)) unanswered++;
    else if (q.multiChoiceGroup) { const chosen=normalize(value); const previous=used.get(q.multiChoiceGroup)??new Set<string>(); if(keys.includes(chosen)&&!previous.has(chosen))correct++;else incorrect++; previous.add(chosen);used.set(q.multiChoiceGroup,previous); }
    else if (keys.includes(normalize(value))) correct++;
    else incorrect++;
  }
  return ok({ score: correct, correct, incorrect, unanswered });
}
