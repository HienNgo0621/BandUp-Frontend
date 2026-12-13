import type { BaseEntity, Skill } from './common';
import type { PracticeQuestionSet, PracticeSection } from './practice';
export type ExamStage = 'Listening' | 'Reading' | 'Writing' | 'Speaking' | 'Completed';
export type ExamStatus = 'in_progress' | 'submitted' | 'completed' | 'abandoned';
export interface ExamAnswer { questionId: string; value: string | string[]; updatedAt: number }
export interface ExamResult { score?: number; band?: number; correct?: number; incorrect?: number; unanswered?: number; skillScores?: Partial<Record<Skill, number>> }
/** Captured at submission in the local repository; never included in an open attempt projection. */
export interface ReadingReviewSnapshot { title: string; sections: PracticeSection[]; origin?:'legacy-verified' }
export interface GradeRevision {actorId:string;at:number;reason:string;result:ExamResult;snapshot:ReadingReviewSnapshot}
export interface ExamSession extends BaseEntity { partId?:string; readingReviewSnapshot?: ReadingReviewSnapshot; gradeHistory?:GradeRevision[]; id: string; userId: string; questionSetId: string; skill: Skill | 'Mock Test'; status: ExamStatus; stage: ExamStage; startedAt: number; submittedAt?: number; remainingSeconds?: number; answers: ExamAnswer[]; flaggedQuestionIds: string[]; result?: ExamResult }
export interface ExamDefinition { id: string; title: string; questionSet: PracticeQuestionSet; durationsByStage: Partial<Record<ExamStage, number>> }
