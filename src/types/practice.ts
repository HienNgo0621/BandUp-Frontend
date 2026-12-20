import type { BaseEntity, Skill } from './common';
export type PracticeSkill = Skill | 'Mock Test';
export type QuestionType = 'Multiple Choice' | 'True / False / Not Given' | 'Yes / No / Not Given' | 'Form Completion' | 'Note Completion' | 'Sentence Completion' | 'Matching Information' | 'Matching Headings' | 'Short Answer' | 'Other' | 'Matching Features' | 'Matching Sentence Endings' | 'Summary Completion' | 'Table Completion' | 'Flow-chart Completion' | 'Diagram Label Completion' | 'Plan Labelling' | 'Map Labelling' | 'Diagram Labelling' | 'Image Label Matching';
export type QuestionLayout = 'matrix' | 'match' | 'inline' | 'bank' | 'flow' | 'flow-bank' | 'table' | 'multi';
export interface PracticeTask extends BaseEntity { id: string; title: string; skill: PracticeSkill; source?: string; questionCount?: number; durationMinutes?: number; status?: string; metadata?: Record<string, string | number | boolean | null> }
export interface PracticeQuestionSet { id: string; title: string; skill: PracticeSkill; sections: PracticeSection[] }
export interface PracticeSection { id: string; title: string; instructions?: string; content?: string; contentHtml?:string; audioRef?:string;audioStart?:number;audioEnd?:number;transcript?:string; groups: QuestionGroup[] }
export interface QuestionGroup { id: string; type: QuestionType; startQuestionNumber: number; questions: PracticeQuestion[]; instruction?: string; instructionHtml?: string; content?: string; layout?: QuestionLayout; choiceBank?: string[]; imageRef?: string }
export interface PracticeQuestion { id: string; number: number; prompt: string; options?: string[]; answerKey?: string | string[]; acceptedAnswers?: string[]; explanation?: string; multiChoiceGroup?: string }
