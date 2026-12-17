import { practiceUuid, type AttemptTarget } from '../domain/practiceAttempt';
import type { ExamAnnotation } from '../../components/exam/ExamRoomFrame';

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
function openStorage(): Storage | null {
  try { return window.sessionStorage; } catch { return null; }
}
function read(key: string): unknown {
  try { return JSON.parse(openStorage()?.getItem(key) ?? 'null'); } catch { return null; }
}
function write(key: string, value: unknown) {
  try {
    const storage = openStorage();
    if (!storage) return false;
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

export type PracticeDraft = { answers: [string, string][]; marks: ExamAnnotation[]; submissionChecked: boolean };
const draftKey = (userId: string, attemptId: string) => `bandup:api:practice:draft:${JSON.stringify([userId, attemptId])}`;
const targetKey = (userId: string, target: AttemptTarget) => `bandup:api:practice:target:${JSON.stringify([userId, target.mode, target.id])}`;

function isMark(value: unknown): value is ExamAnnotation {
  if (!value || typeof value !== 'object') return false;
  const item = value as ExamAnnotation;
  return Number.isSafeInteger(item.id) && typeof item.key === 'string' && Number.isSafeInteger(item.start)
    && Number.isSafeInteger(item.end) && item.start >= 0 && item.end > item.start && typeof item.quote === 'string'
    && (item.kind === 'note' || item.kind === 'highlight') && typeof item.note === 'string';
}
export function readPracticeDraft(userId: string, attemptId: string): PracticeDraft {
  const raw = read(draftKey(userId, attemptId)) as Partial<PracticeDraft> | null;
  return {
    answers: Array.isArray(raw?.answers) ? raw.answers.filter(pair => Array.isArray(pair) && pair.length === 2
      && typeof pair[0] === 'string' && practiceUuid.test(pair[0]) && typeof pair[1] === 'string') : [],
    marks: Array.isArray(raw?.marks) ? raw.marks.filter(isMark) : [],
    submissionChecked: raw?.submissionChecked === true,
  };
}
export function writePracticeDraft(userId: string, attemptId: string, value: PracticeDraft | null) {
  return write(draftKey(userId, attemptId), value);
}

export type PracticePointer = { attemptId: string } | { pending: true };
export function readPracticePointer(userId: string, target: AttemptTarget): PracticePointer | null {
  const value = read(targetKey(userId, target));
  if (!value || typeof value !== 'object') return null;
  if ('attemptId' in value && typeof value.attemptId === 'string' && practiceUuid.test(value.attemptId)) return { attemptId: value.attemptId };
  return 'pending' in value && value.pending === true ? { pending: true } : null;
}
export function writePracticePointer(userId: string, target: AttemptTarget, value: PracticePointer | null) {
  return write(targetKey(userId, target), value);
}
