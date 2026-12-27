import type { QuestionType } from '../../types/practice';
import { failure, type Result } from '../domain/contracts';
import { isCatalogueQuestionType, type CataloguePage, type CatalogueQuestionType } from '../domain/practiceCatalogue';
import {
  isAttemptAnnotation, practiceUuid,
  type ActiveAttempt, type AttemptAnnotation, type AttemptGroup, type AttemptHistoryItem, type AttemptMode, type AttemptQuestion,
  type AttemptSection, type BackendAttempt, type PracticeAnswer, type PracticeChoice, type PracticeControl,
  type QuestionResult, type SubmittedAttempt,
} from '../domain/practiceAttempt';
import type { ObjectiveSkill } from '../domain/objectivePractice';

function object(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}
function text(value: unknown) {
  if (typeof value !== 'string') throw new Error();
  return value;
}
function finite(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error();
  return value;
}
function integer(value: unknown, min = 0) {
  const parsed = finite(value);
  if (!Number.isSafeInteger(parsed) || parsed < min) throw new Error();
  return parsed;
}
function id(value: unknown) {
  const parsed = text(value);
  if (!practiceUuid.test(parsed)) throw new Error();
  return parsed;
}
function time(value: unknown) {
  const date = text(value);
  const parsed = Date.parse(date);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(date) || !Number.isFinite(parsed)) throw new Error();
  return parsed;
}
function array<T>(value: unknown, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error();
  return value.map(parse);
}
function nullable<T>(value: unknown, parse: (item: unknown) => T) { return value === null ? null : parse(value); }
function remoteMedia(value: unknown) {
  const raw = nullable(value, text);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}
function skill(value: unknown): ObjectiveSkill {
  if (value === 'READING') return 'Reading';
  if (value === 'LISTENING') return 'Listening';
  throw new Error();
}
function mode(value: unknown): AttemptMode {
  if (value === 'TEST' || value === 'SECTION') return value;
  throw new Error();
}

const groupLabels: Record<CatalogueQuestionType, QuestionType> = {
  TRUE_FALSE_NOT_GIVEN: 'True / False / Not Given',
  YES_NO_NOT_GIVEN: 'Yes / No / Not Given',
  MULTIPLE_CHOICE_SINGLE: 'Multiple Choice',
  MULTIPLE_CHOICE_MULTIPLE: 'Multiple Choice',
  MATCHING_HEADINGS: 'Matching Headings',
  MATCHING_INFORMATION: 'Matching Information',
  MATCHING_FEATURES: 'Matching Features',
  GAP_FILLING: 'Form Completion',
  MAP_DIAGRAM: 'Map Labelling',
  OTHER: 'Other',
};

function choices(value: unknown, textOptional = false): PracticeChoice[] {
  const entries = array(value, option => {
    const dto = object(option);
    const key = text(dto.key);
    if (!key || key.length > 10) throw new Error();
    return { key, text: textOptional && dto.text === undefined ? '' : text(dto.text) };
  });
  if (entries.length < 2 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error();
  return entries;
}
function optionControl(type: CatalogueQuestionType, data: unknown, shared: PracticeChoice[]): PracticeControl {
  switch (type) {
    case 'TRUE_FALSE_NOT_GIVEN':
      return { kind: 'value', choices: [{ key: 'TRUE', text: 'True' }, { key: 'FALSE', text: 'False' }, { key: 'NOT_GIVEN', text: 'Not Given' }] };
    case 'YES_NO_NOT_GIVEN':
      return { kind: 'value', choices: [{ key: 'YES', text: 'Yes' }, { key: 'NO', text: 'No' }, { key: 'NOT_GIVEN', text: 'Not Given' }] };
    case 'MULTIPLE_CHOICE_SINGLE': return { kind: 'key', choices: choices(object(data).options) };
    case 'MULTIPLE_CHOICE_MULTIPLE': {
      const dto = object(data);
      const options = choices(dto.options);
      const limit = integer(dto.selectCount, 2);
      if (limit >= options.length) throw new Error();
      return { kind: 'keys', choices: options, limit };
    }
    case 'GAP_FILLING': return { kind: 'text' };
    case 'OTHER': {
      // questionData is free JSON. Only trust an explicit display mode, not answerData (which is private before submission).
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { kind: 'unsupported' };
      const dto = object(data);
      try {
        if (dto.mode === 'TEXT') return { kind: 'text' };
        if (dto.mode === 'SINGLE_KEY') return { kind: 'key', choices: choices(dto.options) };
        if (dto.mode === 'MULTI_KEY') {
          const options = choices(dto.options), limit = integer(dto.selectCount, 2);
          if (limit > options.length || limit > 20) return { kind: 'unsupported' };
          return { kind: 'keys', choices: options, limit };
        }
      } catch { /* Invalid or missing display metadata: do not guess grading mode. */ }
      return { kind: 'unsupported' };
    }
    default: return { kind: 'key', choices: shared };
  }
}
function displayGroupContent(value: unknown) {
  if (typeof value === 'string') return value;
  if(value&&typeof value==='object'&&!Array.isArray(value)&&'text' in value&&typeof value.text==='string')return value.text;
  return Array.isArray(value) && value.every(row => typeof row === 'string') ? value.join('\n') : undefined;
}
function studentAnswer(value: unknown): PracticeAnswer {
  const dto = object(value);
  if (typeof dto.value === 'string') return { value: dto.value };
  if (typeof dto.key === 'string') return { key: dto.key };
  if (typeof dto.text === 'string') return { text: dto.text };
  return { keys: array(dto.keys, text) };
}
function acceptedAnswers(value: unknown) {
  const dto = object(value);
  if ('accepted' in dto) return array(dto.accepted, text);
  const answer = studentAnswer(dto);
  return 'keys' in answer ? answer.keys : Object.values(answer);
}

function content(value: unknown, reviewed: boolean) {
  const results: QuestionResult[] = [];
  const questionIds = new Set<string>(), groupIds = new Set<string>(), sectionIds = new Set<string>();
  const unique = (value: unknown, seen: Set<string>) => {
    const key = id(value);
    if (seen.has(key)) throw new Error();
    seen.add(key);
    return key;
  };
  const sections = array(object(value).sections, (value): AttemptSection => {
    const section = object(value);
    return {
      id: unique(section.id, sectionIds), skill: skill(section.skill), title: text(section.title),
      partNumber: nullable(section.part, value => integer(value, 1)) ?? undefined,
      content: nullable(section.contentText, text) ?? undefined, remoteAudioUrl: remoteMedia(section.audioUrl), transcript:reviewed&&typeof section.transcript==='string'?section.transcript:undefined,
      groups: array(section.groups, (value): AttemptGroup => {
        const group = object(value);
        const questionType = group.questionType;
        if (!isCatalogueQuestionType(questionType)) throw new Error();
        const shared = questionType.startsWith('MATCHING_') || questionType === 'MAP_DIAGRAM' ? object(group.sharedOptions) : null;
        if (shared && typeof shared.allowReuse !== 'boolean') throw new Error();
        const options = shared ? choices(shared.options, questionType === 'MAP_DIAGRAM') : [];
        const questions = array(group.questions, (value): AttemptQuestion => {
          const question = object(value);
          const item = {
            id: unique(question.id, questionIds), number: integer(question.number, 1), units: integer(question.units, 1),
            prompt: text(question.content), control: optionControl(questionType, question.questionData, options),
          };
          if (reviewed) {
            const score = integer(question.score);
            if (score > item.units) throw new Error();
            results.push({
              id: item.id, score, explanation: nullable(question.explanation, text),
              yourAnswer: nullable(question.yourAnswer, studentAnswer), accepted: acceptedAnswers(question.answerData),
            });
          }
          return item;
        });
        return {
          id: unique(group.id, groupIds), questionType, type: groupLabels[questionType],
          startQuestionNumber: questions[0]?.number ?? 1, instruction: text(group.instruction),
          content: displayGroupContent(group.content), ...gapPresentation(group.content,questionType), remoteImageUrl: remoteMedia(group.imageUrl),
          allowReuse: shared?.allowReuse !== false, questions,
        };
      }),
    };
  });
  if (!sections.length || sections.some(section => section.skill !== sections[0].skill)) throw new Error();
  return { sections, results, questionCount: questionIds.size, skill: sections[0].skill };
}

function annotation(value: unknown): AttemptAnnotation {
  const dto = object(value);
  const source = object(dto.anchor);
  const base = {
    id: id(dto.id), createdAt: text(dto.createdAt), sectionId: id(dto.sectionId), selectedText: text(dto.selectedText),
    anchor: { startXPath: text(source.startXPath), endXPath: text(source.endXPath), startOffset: integer(source.startOffset), endOffset: integer(source.endOffset) },
  };
  time(base.createdAt);
  const item = dto.type === 'NOTE' ? { ...base, type: 'NOTE' as const, content: text(dto.content) }
    : { ...base, type: 'HIGHLIGHT' as const };
  if ((dto.type !== 'NOTE' && (dto.type !== 'HIGHLIGHT' || dto.content !== null)) || !isAttemptAnnotation(item)) throw new Error();
  return item;
}
export function annotationList(value: unknown) { return array(object(value).annotations, annotation); }

export function attemptDto(value: unknown): BackendAttempt {
  const dto = object(value);
  if (dto.status !== 'IN_PROGRESS' && dto.status !== 'SUBMITTED') throw new Error();
  const reviewed = dto.status === 'SUBMITTED';
  const { sections, results, skill, questionCount } = content(dto.content, reviewed);
  const base = {
    id: id(dto.id), mode: mode(dto.mode), skill, sections, startedAt: time(dto.startedAt),
    timeLimitMinutes: nullable(dto.timeLimitMinutes, value => integer(value, 1)), practiceTestId:typeof dto.practiceTestId==='string'?id(dto.practiceTestId):undefined, sectionId:typeof dto.sectionId==='string'?id(dto.sectionId):undefined,
  };
  if ((base.mode === 'SECTION' && (sections.length !== 1 || base.timeLimitMinutes !== null))
      || (base.mode === 'TEST' && base.timeLimitMinutes === null)) throw new Error();
  if (!reviewed) {
    const deadlineAt = nullable(dto.deadlineAt, time);
    if (!questionCount || questionCount > 200 || (base.mode === 'TEST' ? deadlineAt === null || deadlineAt <= base.startedAt : deadlineAt !== null)) throw new Error();
    return { ...base, status: 'IN_PROGRESS', deadlineAt };
  }
  return {
    ...base, status: 'SUBMITTED', submittedAt: time(dto.submittedAt), durationSeconds: integer(dto.durationSeconds),
    score: integer(dto.score), maxScore: integer(dto.maxScore), band: nullable(dto.band, finite), questions: results,
    annotations: array(dto.annotations, annotation),
  };
}

export function activeDto(value: unknown): ActiveAttempt {
  const attempt = attemptDto(value);
  if (attempt.status !== 'IN_PROGRESS') throw new Error();
  return attempt;
}
export function submittedDto(value: unknown): SubmittedAttempt {
  const attempt = attemptDto(value);
  if (attempt.status !== 'SUBMITTED') throw new Error();
  return attempt;
}
export function attemptHistoryDto(value: unknown): CataloguePage<AttemptHistoryItem> {
  const dto = object(value);
  const items = array(dto.items, value => {
    const row = object(value), target = object(row.target);
    return {
      id: id(row.id), mode: mode(row.mode), skill: skill(row.skill),
      target: { id: id(target.id), title: text(target.title), part: nullable(target.part, value => integer(value, 1)), practiceTestTitle: nullable(target.practiceTestTitle, text) },
      score: integer(row.score), maxScore: integer(row.maxScore), band: nullable(row.band, finite),
      durationSeconds: integer(row.durationSeconds), submittedAt: time(row.submittedAt),
      ...(row.correct!==undefined&&row.incorrect!==undefined&&row.unanswered!==undefined?{correct:integer(row.correct),incorrect:integer(row.incorrect),unanswered:integer(row.unanswered)}:{}),
    };
  });
  const pageSize = integer(dto.pageSize, 1), total = integer(dto.total);
  if (pageSize > 100 || items.length > pageSize || items.length > total) throw new Error();
  return { items, page: integer(dto.page, 1), pageSize, total };
}
export function decodePracticeAttempt<T>(parse: (value: unknown) => T) {
  return (value: unknown): Result<T> => {
    try { return { ok: true, value: parse(value) }; }
    catch { return failure('invalid-response', 'The attempt response could not be verified.'); }
  };
}

function gapPresentation(value:unknown,type:CatalogueQuestionType):{layout?:'table'|'flow';type?:QuestionType}{if(type!=='GAP_FILLING'||!value||typeof value!=='object'||Array.isArray(value))return {};const meta=(value as Record<string,unknown>).bandupUi;if(!meta||typeof meta!=='object'||Array.isArray(meta))return {};const m=meta as Record<string,unknown>;if(m.version!==1)return {};switch(m.type){case 'TABLE_COMPLETION':return {layout:'table',type:'Table Completion'};case 'FLOW_CHART_COMPLETION':return {layout:'flow',type:'Flow-chart Completion'};case 'SUMMARY_COMPLETION':return {type:'Summary Completion'};case 'NOTE_COMPLETION':return {type:'Note Completion'};case 'SENTENCE_COMPLETION':return {type:'Sentence Completion'};case 'SHORT_ANSWER':return {type:'Short Answer'};case 'DIAGRAM_LABEL_COMPLETION':return {type:'Diagram Label Completion'};case 'PLAN_LABELLING':return {type:'Plan Labelling'};case 'MAP_LABELLING':return {type:'Map Labelling'};case 'DIAGRAM_LABELLING':return {type:'Diagram Labelling'};default:return {};}}
