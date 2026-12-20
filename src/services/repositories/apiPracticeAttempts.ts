import type { JsonValue } from '../../types/common';
import { failure, type Result } from '../domain/contracts';
import {
  isAttemptAnnotation, practiceAnswerEntries, practiceAnswerValue, practiceUuid,
  type AttemptAnnotationInput, type AttemptTarget, type PracticeAttemptRepository,
} from '../domain/practiceAttempt';
import type { HttpRequest, HttpTransport } from '../http/httpTransport';
import { activeDto, annotationList, attemptDto, attemptHistoryDto, decodePracticeAttempt, submittedDto } from './practiceAttemptDto';

const root = '/practice/attempts';
const missing = () => failure('not-found', 'This practice attempt is unavailable.');
const invalid = (message: string) => failure('validation', message);

function annotationBody(annotations: AttemptAnnotationInput[], sectionIds: string[]): JsonValue[] | null {
  if (annotations.some(item => !isAttemptAnnotation(item) || !sectionIds.includes(item.sectionId))) return null;
  return annotations.map(item => ({
    sectionId: item.sectionId, type: item.type, selectedText: item.selectedText, anchor: { ...item.anchor },
    ...(item.type === 'NOTE' ? { content: item.content } : {}),
  }));
}

function startBody(target: AttemptTarget): JsonValue | null {
  if (!practiceUuid.test(target.id)) return null;
  if (target.mode === 'SECTION') return { sectionId: target.id };
  const { timeLimitMinutes: minutes } = target;
  const min = target.skill === 'Reading' ? 50 : 30;
  if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < min || minutes > min + 20 || minutes % 5 !== 0)) return null;
  return { practiceTestId: target.id, ...(minutes === undefined ? {} : { timeLimitMinutes: minutes }) };
}

export function createApiPracticeAttempts(
  transport: HttpTransport,
  verifyStudent: (signal?: AbortSignal) => Promise<Result<unknown>>,
): PracticeAttemptRepository {
  let starting = false;
  const submitting = new Set<string>();
  const savingAnnotations = new Set<string>();
  async function request<T>(input: HttpRequest<T>, confirmViewer = false): Promise<Result<T>> {
    const viewer = await verifyStudent(input.signal);
    if (!viewer.ok) return viewer;
    const result = await transport.request(input);
    if (result.ok && confirmViewer) {
      const confirmed = await verifyStudent(input.signal);
      if (!confirmed.ok) {
        // A successful write may already be committed when the subsequent session check fails.
        return input.method && input.method !== 'GET'
          ? failure('invalid-state', 'The request reached the server, but its result could not be verified.')
          : confirmed;
      }
    }
    return result;
  }
  return {
    async start(target) {
      const body = startBody(target);
      if (!body) return invalid('Select a valid practice activity and time limit.');
      if (starting) return failure('not-ready', 'A practice attempt is already opening.');
      starting = true;
      try {
        const result = await request({ path: root, method: 'POST', body, decode: decodePracticeAttempt(activeDto) }, true);
        if (result.ok && (result.value.mode !== target.mode || result.value.skill !== target.skill
          || (target.mode === 'SECTION' && result.value.sections[0].id.toLowerCase() !== target.id.toLowerCase()))) {
          return failure('invalid-response', 'The attempt did not match the selected activity.');
        }
        return result;
      } finally { starting = false; }
    },
    async get(id, signal) {
      if (!practiceUuid.test(id)) return missing();
      const result = await request({ path: `${root}/${id}`, signal, decode: decodePracticeAttempt(attemptDto) }, true);
      return result.ok && result.value.id.toLowerCase() !== id.toLowerCase()
        ? failure('invalid-response', 'The attempt did not match the requested ID.') : result;
    },
    async history(query, signal) {
      if (!Number.isSafeInteger(query.page) || query.page < 1) return invalid('Select a valid history page.');
      const params = new URLSearchParams({ page: String(query.page), pageSize: '20' });
      if (query.skill) params.set('skill', query.skill.toUpperCase());
      if (query.mode) params.set('mode', query.mode);
      return request({ path: `${root}?${params}`, signal, decode: decodePracticeAttempt(attemptHistoryDto) }, true);
    },
    async submit(attempt, answers, annotations) {
      if (!practiceUuid.test(attempt.id)) return missing();
      const values = new Map(answers.map(entry => [entry.questionId, practiceAnswerValue(entry.answer)]));
      const checked = practiceAnswerEntries(attempt, values);
      const checkedById = new Map(checked.map(entry => [entry.questionId, JSON.stringify(entry.answer)]));
      if (answers.length > 200 || values.size !== answers.length || checked.length !== answers.length
        || answers.some(entry => checkedById.get(entry.questionId) !== JSON.stringify(entry.answer))) {
        return invalid('One or more answers do not match this attempt.');
      }
      const marks = annotationBody(annotations, attempt.sections.map(section => section.id));
      if (!marks) return invalid('One or more annotations do not match this attempt.');
      if (submitting.has(attempt.id)) return failure('not-ready', 'This attempt is already being submitted.');
      submitting.add(attempt.id);
      try {
        const result = await request({
          path: `${root}/${attempt.id}/submit`, method: 'POST',
          body: { answers: checked.map(entry => ({ questionId: entry.questionId, answer: { ...entry.answer } })), annotations: marks },
          decode: decodePracticeAttempt(submittedDto),
        }, true);
        return result.ok && (result.value.id !== attempt.id || result.value.skill !== attempt.skill || result.value.mode !== attempt.mode)
          ? failure('invalid-response', 'The result did not match this attempt.') : result;
      } finally { submitting.delete(attempt.id); }
    },
    async replaceAnnotations(attempt, annotations) {
      if (!practiceUuid.test(attempt.id)) return missing();
      const marks = annotationBody(annotations, attempt.sections.map(section => section.id));
      if (!marks) return invalid('One or more annotations do not match this attempt.');
      if (savingAnnotations.has(attempt.id)) return failure('not-ready', 'Annotations are already being saved.');
      savingAnnotations.add(attempt.id);
      try {
        return await request({
          path: `${root}/${attempt.id}/annotations`, method: 'PUT', body: { annotations: marks },
          decode: decodePracticeAttempt(annotationList),
        }, true);
      } finally { savingAnnotations.delete(attempt.id); }
    },
  };
}
