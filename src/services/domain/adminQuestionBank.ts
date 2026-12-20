import type { JsonValue } from '../../types/common';
import type { Result } from './contracts';
import type { CataloguePage, CatalogueQuestionType } from './practiceCatalogue';

export const bankSkills = ['READING', 'LISTENING'] as const;
export const bankStatuses = ['DRAFT', 'ACTIVE', 'INACTIVE'] as const;
export const bankPlacements = ['ALL', 'STANDALONE', 'ATTACHED'] as const;
export const bankEditModes = ['FULL', 'CONTENT_ONLY', 'NONE'] as const;
export type BankSkill = typeof bankSkills[number];
export type BankStatus = typeof bankStatuses[number];
export type BankPlacement = typeof bankPlacements[number];
export type BankEditMode = typeof bankEditModes[number];
export type BankTargetStatus = Exclude<BankStatus, 'DRAFT'>;
export type BankKind = 'test' | 'section';

export interface BankBase {
  id: string; title: string; skill: BankSkill; status: BankStatus;
  coverImageUrl: string | null; deletedAt: string | null; createdAt: string; updatedAt: string;
}
export interface BankTestSummary extends BankBase { topic: string | null; sectionCount: number }
interface BankSectionBase extends BankBase {
  sectionOrder: number | null;
  practiceTest: { id: string; title: string; status: BankStatus } | null;
}
export interface BankSectionSummary extends BankSectionBase { groupCount: number }
interface BankDetailFields {
  totalUnits: number; editMode: BankEditMode;
  publishCheck: { ready: boolean; issues: { code: string; path: string; message: string }[] };
}
export interface BankTest extends Omit<BankTestSummary, 'sectionCount'>, BankDetailFields {
  sections: { id: string; title: string; status: BankStatus; sectionOrder: number; units: number }[];
}
export interface BankSection extends BankSectionBase, BankDetailFields {
  practiceTestId: string | null; contentText: string | null; audioUrl: string | null; groups: BankGroup[];
}
export interface BankGroup {
  id: string; groupOrder: number; questionType: CatalogueQuestionType; instruction: string;
  content: JsonValue; imageUrl: string | null; sharedOptions: JsonValue; questions: BankQuestion[];
}
export type BankJsonObject = Record<string, JsonValue>;
export interface BankQuestion {
  id: string; questionOrder: number; content: string;
  questionData: BankJsonObject; answerData: BankJsonObject; explanation: string | null;
}
export interface BankQuery {
  page: number; q?: string; skill?: BankSkill; status?: BankStatus; includeDeleted?: boolean;
}
export interface BankSectionQuery extends BankQuery { placement?: BankPlacement; practiceTestId?: string }
export type BankTestInput = { title: string; skill: BankSkill; topic?: string | null };
export type BankSectionInput = { title: string; skill: BankSkill; contentText?: string | null; audioUrl?: string | null };
export type BankGroupInput = {
  questionType: CatalogueQuestionType; instruction: string; content?: JsonValue;
  imageUrl?: string | null; sharedOptions?: JsonValue;
};
export type BankQuestionInput = Omit<BankQuestion, 'id' | 'questionOrder'>;

export type BankCommand =
  | { action: 'createTest'; input: BankTestInput }
  | { action: 'updateTest'; id: string; input: Partial<BankTestInput> }
  | { action: 'createSection'; input: BankSectionInput }
  | { action: 'updateSection'; id: string; input: Partial<BankSectionInput> }
  | { action: 'status'; kind: BankKind; id: string; status: BankTargetStatus }
  | { action: 'delete' | 'restore'; kind: BankKind; id: string }
  | { action: 'cover'; kind: BankKind; id: string; coverImageUrl: string | null }
  | { action: 'placement'; id: string; practiceTestId: string | null }
  | { action: 'sectionOrder' | 'groupOrder'; id: string; ids: string[] }
  | { action: 'questionOrder'; id: string; sectionId: string; ids: string[] }
  | { action: 'createGroup'; id: string; input: BankGroupInput }
  | { action: 'updateGroup'; id: string; sectionId: string; questionType: CatalogueQuestionType; input: Partial<BankGroupInput> }
  | { action: 'deleteGroup'; id: string; sectionId: string }
  | { action: 'createQuestion' | 'updateQuestion'; id: string; sectionId: string; input: BankQuestionInput; questionType: CatalogueQuestionType; sharedOptions: JsonValue }
  | { action: 'deleteQuestion'; id: string; sectionId: string };
export type BankChange =
  | { kind: 'test'; data: BankTest }
  | { kind: 'section'; data: BankSection }
  | { kind: 'deleted'; id: string };
export interface AdminQuestionBankRepository {
  tests(query: BankQuery, signal?: AbortSignal): Promise<Result<CataloguePage<BankTestSummary>>>;
  sections(query: BankSectionQuery, signal?: AbortSignal): Promise<Result<CataloguePage<BankSectionSummary>>>;
  test(id: string, signal?: AbortSignal): Promise<Result<BankTest>>;
  section(id: string, signal?: AbortSignal): Promise<Result<BankSection>>;
  mutate(command: BankCommand): Promise<Result<BankChange>>;
}

export function bankUsesSharedChoices(type: CatalogueQuestionType) {
  return type === 'MATCHING_HEADINGS' || type === 'MATCHING_INFORMATION' || type === 'MATCHING_FEATURES' || type === 'MAP_DIAGRAM';
}

export function bankNextStatus(status: BankStatus): BankTargetStatus {
  return status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
}

export function bankMediaUrl(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password && raw.length <= 2048 ? raw : undefined;
  } catch { return undefined; }
}

export function bankMove(ids: string[], index: number, delta: -1 | 1) {
  const ordered = [...ids];
  const to = index + delta;
  if (index >= 0 && index < ordered.length && to >= 0 && to < ordered.length) {
    [ordered[index], ordered[to]] = [ordered[to], ordered[index]];
  }
  return ordered;
}
