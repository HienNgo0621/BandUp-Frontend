import type { PracticeSectionView, Result } from './contracts';
import type { ObjectiveSkill } from './objectivePractice';
import type { CataloguePage, CatalogueQuestionType } from './practiceCatalogue';

export type AttemptMode = 'TEST' | 'SECTION';
export type AttemptTarget = {
  id: string; skill: ObjectiveSkill; mode: 'TEST'; timeLimitMinutes?: number;
} | { id: string; skill: ObjectiveSkill; mode: 'SECTION' };

export type PracticeAnswer = { value: string } | { keys: string[] } | { key: string } | { text: string };
export type PracticeAnswerEntry = { questionId: string; answer: PracticeAnswer };
export type PracticeChoice = { key: string; text: string };
export type PracticeControl =
  | { kind: 'value' | 'key'; choices: PracticeChoice[] }
  | { kind: 'keys'; choices: PracticeChoice[]; limit: number }
  | { kind: 'text' | 'unsupported' };
export type AttemptQuestion = PracticeSectionView['groups'][number]['questions'][number] & {
  units: number;
  control: PracticeControl;
};
export type AttemptGroup = Omit<PracticeSectionView['groups'][number], 'questions'> & {
  questionType: CatalogueQuestionType;
  allowReuse: boolean;
  questions: AttemptQuestion[];
};
export type AttemptSection = Omit<PracticeSectionView, 'groups'> & {
  skill: ObjectiveSkill;
  groups: AttemptGroup[];
};

export interface AnnotationAnchor {
  startXPath: string; startOffset: number; endXPath: string; endOffset: number;
}
export type AttemptAnnotationInput = {
  sectionId: string; selectedText: string; anchor: AnnotationAnchor;
} & ({ type: 'NOTE'; content: string } | { type: 'HIGHLIGHT'; content?: never });
export type AttemptAnnotation = AttemptAnnotationInput & { id: string; createdAt: string };

interface AttemptBase {
  id: string; mode: AttemptMode; skill: ObjectiveSkill; startedAt: number;
  timeLimitMinutes: number | null; sections: AttemptSection[]; practiceTestId?:string; sectionId?:string;
}
export interface ActiveAttempt extends AttemptBase {
  status: 'IN_PROGRESS'; deadlineAt: number | null;
}
export interface QuestionResult {
  id: string; score: number; yourAnswer: PracticeAnswer | null; accepted: string[]; explanation: string | null;
}
export interface SubmittedAttempt extends AttemptBase {
  status: 'SUBMITTED'; submittedAt: number; durationSeconds: number;
  score: number; maxScore: number; band: number | null;
  questions: QuestionResult[];
  annotations: AttemptAnnotation[];
}
export type BackendAttempt = ActiveAttempt | SubmittedAttempt;
export interface AttemptHistoryItem {
  id: string; mode: AttemptMode; skill: ObjectiveSkill;
  target: { id: string; title: string; part: number | null; practiceTestTitle: string | null };
  score: number; maxScore: number; band: number | null; correct?:number; incorrect?:number; unanswered?:number; durationSeconds: number; submittedAt: number;
}
export interface PracticeAttemptRepository {
  start(target: AttemptTarget): Promise<Result<ActiveAttempt>>;
  get(id: string, signal?: AbortSignal): Promise<Result<BackendAttempt>>;
  history(query: { page: number; skill?: ObjectiveSkill; mode?: AttemptMode }, signal?: AbortSignal): Promise<Result<CataloguePage<AttemptHistoryItem>>>;
  submit(attempt: ActiveAttempt, answers: PracticeAnswerEntry[], annotations: AttemptAnnotationInput[]): Promise<Result<SubmittedAttempt>>;
  replaceAnnotations(attempt: SubmittedAttempt, annotations: AttemptAnnotationInput[]): Promise<Result<AttemptAnnotation[]>>;
}

export const practiceUuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function practiceAnswerKeys(value: string) {
  try {
    const keys: unknown = JSON.parse(value);
    return Array.isArray(keys) && keys.every(key => typeof key === 'string') ? keys as string[] : [];
  } catch { return []; }
}

export function practiceAnswerEntries(attempt: ActiveAttempt, values: ReadonlyMap<string, string>): PracticeAnswerEntry[] {
  return attempt.sections.flatMap(section => section.groups.flatMap(group => group.questions.flatMap(({ id, control }) => {
    const value = values.get(id);
    if (!value?.trim() || control.kind === 'unsupported') return [];
    let answer: PracticeAnswer;
    if (control.kind === 'text') answer = { text: value };
    else if (control.kind === 'keys') {
      const keys = [...new Set(practiceAnswerKeys(value))].filter(key => control.choices.some(choice => choice.key === key));
      if (!keys.length || keys.length > control.limit) return [];
      answer = { keys };
    } else {
      if (!('choices' in control) || !control.choices.some(choice => choice.key === value)) return [];
      answer = control.kind === 'value' ? { value } : { key: value };
    }
    return [{ questionId: id, answer }];
  })));
}

export function practiceAnswerValue(answer: PracticeAnswer | null) {
  if (!answer) return '';
  if ('keys' in answer) return JSON.stringify(answer.keys);
  if ('value' in answer) return answer.value;
  if ('key' in answer) return answer.key;
  return answer.text;
}

export function isAttemptAnnotation(value: unknown): value is AttemptAnnotationInput {
  if (!value || typeof value !== 'object') return false;
  const item = value as AttemptAnnotationInput;
  const anchor = item.anchor;
  return typeof item.sectionId === 'string' && practiceUuid.test(item.sectionId)
    && typeof item.selectedText === 'string' && Boolean(item.selectedText.trim())
    && (item.type === 'HIGHLIGHT' ? item.content === undefined : item.type === 'NOTE' && typeof item.content === 'string' && Boolean(item.content.trim()))
    && !!anchor && [anchor.startXPath, anchor.endXPath].every(path => typeof path === 'string' && path.length >= 1 && path.length <= 2000)
    && [anchor.startOffset, anchor.endOffset].every(offset => Number.isSafeInteger(offset) && offset >= 0);
}
