import type { BaseEntity } from './common';
import type { AuthoringRecord } from '../services/domain/questionAuthoring';
import type { MockTestDefinition } from '../services/domain/mockTestDraft';
import type { PracticeSkill, QuestionType, PracticeSection, PracticeQuestion } from './practice';
export type QuestionBankStatus = 'Published' | 'Draft' | 'Archived' | 'Deleted' | 'unknown';
export interface TestLifecycle {familyId:string;version:number;parentId:string;tags:string[];events:{actorId:string;at:number;action:string;reason:string}[];deletedFrom?:QuestionBankStatus}
export interface QuestionBankSet extends BaseEntity { lifecycle?:TestLifecycle; id: string; title: string; skill: PracticeSkill; source?: string; status: QuestionBankStatus; questionCount?: number; durationMinutes?: number; sections?: PracticeSection[]; authoring?: AuthoringRecord; mockDefinition?: MockTestDefinition }
export interface QuestionBankQuestion extends PracticeQuestion { groupId: string }
export type QuestionBankQuestionType = QuestionType;
