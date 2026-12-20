import { failure, type Result } from '../domain/contracts';
import {
  isCatalogueQuestionType,
  type CataloguePage,
  type CatalogueQuery,
  type CatalogueSection,
  type CatalogueSectionQuery,
  type CatalogueTest,
  type CatalogueTestDetail,
  type PracticeCatalogueRepository,
} from '../domain/practiceCatalogue';
import type { HttpTransport } from '../http/httpTransport';

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const skills = { READING: 'Reading', LISTENING: 'Listening' } as const;
const apiSkills = { Reading: 'READING', Listening: 'LISTENING' } as const;

// Each decoder validates the fields consumed by the UI and projects only those fields.
function record(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}
function string(value: unknown) {
  if (typeof value !== 'string') throw new Error();
  return value;
}
function id(value: unknown) {
  const parsed = string(value);
  if (!uuid.test(parsed)) throw new Error();
  return parsed;
}
function timestamp(value: unknown) {
  const parsed = string(value);
  if (!utc.test(parsed) || !Number.isFinite(Date.parse(parsed))) throw new Error();
  return parsed;
}
function number(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error();
  return value;
}
function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const parsed = number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error();
  return parsed;
}
function nullable<T>(value: unknown, parse: (value: unknown) => T) {
  return value === null ? null : parse(value);
}
function array<T>(value: unknown, parse: (value: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error();
  return value.map(parse);
}

function coverUrl(value: unknown) {
  const raw = nullable(value, string);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
function item(dto: Record<string, unknown>) {
  return { id: id(dto.id), title: string(dto.title), coverUrl: coverUrl(dto.coverImageUrl), questionCount: integer(dto.totalQuestions) };
}
function skill(value: unknown) {
  if (value !== 'READING' && value !== 'LISTENING') throw new Error();
  return skills[value];
}
function questionTypes(value: unknown) {
  return array(value, type => {
    if (!isCatalogueQuestionType(type)) throw new Error();
    return type;
  });
}
function testSummary(dto: Record<string, unknown>, personalized: boolean): CatalogueTest {
  const attempt = nullable(dto.myLastAttempt, value => {
    const row = record(value);
    return { id: id(row.id), submittedAt: timestamp(row.submittedAt), band: number(row.band) };
  });
  return { ...item(dto), skill: skill(dto.skill), source:typeof dto.source==='string'?dto.source:null, topic: nullable(dto.topic, string), createdAt: timestamp(dto.createdAt), lastAttempt: personalized ? attempt : null };
}
function testDetail(value: unknown, personalized: boolean): CatalogueTestDetail {
  const dto = record(value);
  const time = record(dto.timeLimit);
  const timeLimit = { min: integer(time.min, 1), max: integer(time.max, 1), step: integer(time.step, 1), default: integer(time.default, 1) };
  if (timeLimit.default < timeLimit.min || timeLimit.default > timeLimit.max) throw new Error();
  return {
    ...testSummary(dto, personalized),
    parts: array(dto.sections, value => {
      const part = record(value);
      return { ...item(part), part: integer(part.part, 1, 4), questionTypes: questionTypes(part.questionTypes) };
    }),
    timeLimit,
  };
}
function section(value: unknown, personalized: boolean): CatalogueSection {
  const dto = record(value);
  const attempt = nullable(dto.myLastAttempt, value => {
    const row = record(value);
    return { id: id(row.id), submittedAt: timestamp(row.submittedAt), score: integer(row.score), maxScore: integer(row.maxScore) };
  });
  return {
    ...item(dto), skill: skill(dto.skill), part: nullable(dto.part, value => integer(value, 1, 4)),
    test: nullable(dto.practiceTest, value => { const row = record(value); return { id: id(row.id), title: string(row.title) }; }),
    questionTypes: questionTypes(dto.questionTypes), lastAttempt: personalized ? attempt : null,
  };
}
function page<T>(value: unknown, parse: (item: unknown) => T): CataloguePage<T> {
  const dto = record(value);
  const pageSize = integer(dto.pageSize, 1, 100);
  const items = array(dto.items, parse);
  const total = integer(dto.total);
  if (items.length > pageSize || items.length > total) throw new Error();
  return { items, page: integer(dto.page, 1), pageSize, total };
}
const notFound = () => failure('not-found', 'This practice activity is unavailable.');
function decode<T>(parse: (value: unknown) => T) {
  return (value: unknown): Result<T> => {
    try { return { ok: true, value: parse(value) }; }
    catch { return failure('invalid-response', 'The practice response could not be verified.'); }
  };
}

function listParams(query: CatalogueQuery) {
  const params = new URLSearchParams({ page: String(query.page), pageSize: '20', skill: apiSkills[query.skill] });
  if (query.q) params.set('q', query.q);
  return params;
}

export function createApiPracticeCatalogue(
  transport: HttpTransport,
  verifyStudent?: (signal?: AbortSignal) => Promise<Result<unknown>>,
): PracticeCatalogueRepository {
  const personalized = Boolean(verifyStudent);
  async function read<T>(path: string, parse: (value: unknown) => T, hasAttempt: (value: T) => boolean, signal?: AbortSignal) {
    if (verifyStudent) {
      // These public endpoints may silently return guest data when the access cookie expires.
      const session = await verifyStudent(signal);
      if (!session.ok) return session;
    }
    const result = await transport.request({
      path, signal, decode: decode(parse), omitCredentials: !personalized, refreshSession: personalized,
    });
    if (verifyStudent && result.ok && hasAttempt(result.value)) {
      const session = await verifyStudent(signal);
      if (!session.ok) return session;
    }
    return result;
  }
  const hasAttempt = (entry: CatalogueTest | CatalogueSection) => entry.lastAttempt !== null;
  return {
    listTests: (query, signal) => read(
      `/practice/tests?${listParams(query)}`,
      value => page(value, row => testSummary(record(row), personalized)), value => value.items.some(hasAttempt), signal,
    ),
    listSections(query: CatalogueSectionQuery, signal) {
      const params = listParams(query);
      if (query.part !== undefined) params.set('part', String(query.part));
      if (query.questionType) params.set('questionType', query.questionType);
      return read(`/practice/sections?${params}`, value => page(value, row => section(row, personalized)), value => value.items.some(hasAttempt), signal);
    },
    async test(testId, signal) {
      if (!uuid.test(testId)) return notFound();
      const result = await read(`/practice/tests/${testId}`, value => testDetail(value, personalized), hasAttempt, signal);
      return result.ok && result.value.id.toLowerCase() !== testId.toLowerCase()
        ? failure('invalid-response', 'The practice response did not match the selected test.') : result;
    },
    async section(sectionId, signal) {
      if (!uuid.test(sectionId)) return notFound();
      const result = await read(`/practice/sections/${sectionId}`, value => section(value, personalized), hasAttempt, signal);
      return result.ok && result.value.id.toLowerCase() !== sectionId.toLowerCase()
        ? failure('invalid-response', 'The practice response did not match the selected section.') : result;
    },
  };
}
