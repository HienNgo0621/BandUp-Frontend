import type { JsonValue } from '../../types/common';
import { failure, type Result } from '../domain/contracts';
import { isCatalogueQuestionType, type CataloguePage } from '../domain/practiceCatalogue';
import { practiceUuid } from '../domain/practiceAttempt';
import {
  bankEditModes, bankSkills, bankStatuses,
  type BankBase, type BankGroup, type BankJsonObject, type BankSection, type BankSectionSummary, type BankTest, type BankTestSummary,
} from '../domain/adminQuestionBank';

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}
function array<T>(value: unknown, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error();
  return value.map(read);
}
function string(value: unknown) {
  if (typeof value !== 'string') throw new Error();
  return value;
}
function integer(value: unknown, min = 0) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) throw new Error();
  return value;
}
function enumeration<T extends string>(values: readonly T[], value: unknown): T {
  const match = values.find(candidate => candidate === value);
  if (!match) throw new Error();
  return match;
}
function nullable<T>(value: unknown, read: (item: unknown) => T) { return value === null ? null : read(value); }
function id(value: unknown) {
  const parsed = string(value);
  if (!practiceUuid.test(parsed)) throw new Error();
  return parsed;
}
function timestamp(value: unknown) {
  const raw = string(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(raw) || !Number.isFinite(Date.parse(raw))) throw new Error();
  return raw;
}
// Inputs here come from HTTP transport's JSON.parse boundary.
function json(value: unknown): JsonValue {
  if (value === undefined) throw new Error();
  return value as JsonValue;
}
function jsonObject(value: unknown): BankJsonObject { return object(value) as BankJsonObject; }

function base(row: Record<string, unknown>): BankBase {
  return {
    id: id(row.id), title: string(row.title), skill: enumeration(bankSkills, row.skill),
    status: enumeration(bankStatuses, row.status), coverImageUrl: nullable(row.coverImageUrl, string),
    deletedAt: nullable(row.deletedAt, timestamp), createdAt: timestamp(row.createdAt), updatedAt: timestamp(row.updatedAt),
  };
}
function detail(row: Record<string, unknown>) {
  const publishCheck = object(row.publishCheck);
  if (typeof publishCheck.ready !== 'boolean') throw new Error();
  return {
    totalUnits: integer(row.totalUnits), editMode: enumeration(bankEditModes, row.editMode),
    publishCheck: { ready: publishCheck.ready, issues: array(publishCheck.issues, value => {
      const issue = object(value);
      return { code: string(issue.code), path: string(issue.path), message: string(issue.message) };
    }) },
  };
}
function testBase(row: Record<string, unknown>) {
  return { ...base(row), topic: nullable(row.topic, string) };
}
function sectionBase(row: Record<string, unknown>) {
  return {
    ...base(row), sectionOrder: nullable(row.sectionOrder, value => integer(value, 1)),
    practiceTest: nullable(row.practiceTest, value => {
      const test = object(value);
      return { id: id(test.id), title: string(test.title), status: enumeration(bankStatuses, test.status) };
    }),
  };
}
function group(value: unknown): BankGroup {
  const row = object(value);
  if (!isCatalogueQuestionType(row.questionType)) throw new Error();
  return {
    id: id(row.id), groupOrder: integer(row.groupOrder, 1), questionType: row.questionType, instruction: string(row.instruction),
    content: json(row.content), imageUrl: nullable(row.imageUrl, string), sharedOptions: json(row.sharedOptions),
    questions: array(row.questions, value => {
      const question = object(value);
      return {
        id: id(question.id), questionOrder: integer(question.questionOrder, 1), content: string(question.content),
        questionData: jsonObject(question.questionData), answerData: jsonObject(question.answerData),
        explanation: nullable(question.explanation, string),
      };
    }).sort((a, b) => a.questionOrder - b.questionOrder),
  };
}
export function bankTestDto(value: unknown): BankTest {
  const row = object(value);
  return {
    ...testBase(row), ...detail(row),
    sections: array(row.sections, value => {
      const section = object(value);
      return {
        id: id(section.id), title: string(section.title), sectionOrder: integer(section.sectionOrder, 1),
        status: enumeration(bankStatuses, section.status), units: integer(section.units),
      };
    }).sort((a, b) => a.sectionOrder - b.sectionOrder),
  };
}
export function bankSectionDto(value: unknown): BankSection {
  const row = object(value);
  return {
    ...sectionBase(row), ...detail(row), practiceTestId: nullable(row.practiceTestId, id),
    groups: array(row.groups, group).sort((a, b) => a.groupOrder - b.groupOrder),
    contentText: nullable(row.contentText, string), audioUrl: nullable(row.audioUrl, string),
  };
}
function page<T>(value: unknown, read: (row: Record<string, unknown>) => T): CataloguePage<T> {
  const row = object(value);
  const items = array(row.items, value => read(object(value)));
  const pageSize = integer(row.pageSize, 1), total = integer(row.total);
  if (pageSize > 100 || items.length > pageSize || items.length > total) throw new Error();
  return { items, page: integer(row.page, 1), pageSize, total };
}
export function bankTestsDto(value: unknown): CataloguePage<BankTestSummary> {
  return page(value, row => ({ ...testBase(row), sectionCount: integer(row.sectionCount) }));
}
export function bankSectionsDto(value: unknown): CataloguePage<BankSectionSummary> {
  return page(value, row => ({ ...sectionBase(row), groupCount: integer(row.groupCount) }));
}
export function decodeBank<T>(read: (value: unknown) => T) {
  return (value: unknown): Result<T> => {
    try { return { ok: true, value: read(value) }; }
    catch { return failure('invalid-response', 'The Question Bank response could not be verified.'); }
  };
}
