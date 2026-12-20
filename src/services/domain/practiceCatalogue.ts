import type { ObjectiveSkill } from './objectivePractice';
import type { Result } from './contracts';

export const catalogueQuestionTypes = {
  TRUE_FALSE_NOT_GIVEN: 'True / False / Not Given',
  YES_NO_NOT_GIVEN: 'Yes / No / Not Given',
  MULTIPLE_CHOICE_MULTIPLE: 'Multiple choice (multiple answers)',
  MULTIPLE_CHOICE_SINGLE: 'Multiple choice (single answer)',
  MATCHING_HEADINGS: 'Matching headings',
  MATCHING_INFORMATION: 'Matching information',
  MATCHING_FEATURES: 'Matching features',
  GAP_FILLING: 'Gap filling',
  MAP_DIAGRAM: 'Map / diagram',
  OTHER: 'Other',
} as const;
export type CatalogueQuestionType = keyof typeof catalogueQuestionTypes;

export function isCatalogueQuestionType(value: unknown): value is CatalogueQuestionType {
  return typeof value === 'string' && Object.hasOwn(catalogueQuestionTypes, value);
}

export function cataloguePartLabel(skill: ObjectiveSkill, part: number) {
  return `${skill === 'Reading' ? 'Passage' : 'Part'} ${part}`;
}

export interface CatalogueQuery {
  skill: ObjectiveSkill;
  page: number;
  q?: string;
}
export interface CatalogueSectionQuery extends CatalogueQuery {
  part?: number;
  questionType?: CatalogueQuestionType;
}
export interface CataloguePage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

interface CatalogueItem {
  id: string;
  skill: ObjectiveSkill;
  title: string;
  coverUrl: string | null;
  questionCount: number;
}
interface LastCatalogueAttempt {
  id: string;
  submittedAt: string;
}
export interface CatalogueTest extends CatalogueItem {
  topic: string | null;
  source?: string|null;
  createdAt: string;
  lastAttempt: (LastCatalogueAttempt & { band: number }) | null;
}
type TestPart = Omit<CatalogueItem, 'skill'> & { part: number; questionTypes: CatalogueQuestionType[] };
export interface CatalogueTestDetail extends CatalogueTest {
  parts: TestPart[];
  timeLimit: { min: number; max: number; step: number; default: number };
}
export interface CatalogueSection extends CatalogueItem {
  part: number | null;
  test: { id: string; title: string } | null;
  questionTypes: CatalogueQuestionType[];
  lastAttempt: (LastCatalogueAttempt & { score: number; maxScore: number }) | null;
}

export interface PracticeCatalogueRepository {
  listTests(query: CatalogueQuery, signal?: AbortSignal): Promise<Result<CataloguePage<CatalogueTest>>>;
  listSections(query: CatalogueSectionQuery, signal?: AbortSignal): Promise<Result<CataloguePage<CatalogueSection>>>;
  test(id: string, signal?: AbortSignal): Promise<Result<CatalogueTestDetail>>;
  section(id: string, signal?: AbortSignal): Promise<Result<CatalogueSection>>;
}
