import { catalogueSectionId, catalogueTestId, submittedAt } from './practiceCatalogueFixtures';

export const practiceAttemptId = '82b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const practiceQuestionId = '92b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const practiceGroupId = 'a2b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const practiceAnnotationId = 'b2b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const passage = 'Synthetic passage for Backend practice.';
export const questionDto = { id: practiceQuestionId, number: 1, units: 1, content: 'Complete the description', questionData: {} };
export const groupDto = {
  id: practiceGroupId, questionType: 'GAP_FILLING', imageUrl: null, instruction: 'Write one word.',
  content: 'Exercise instructions', sharedOptions: null, questions: [questionDto],
};
export const attemptSectionDto = {
  id: catalogueSectionId, part: 2, skill: 'READING', title: 'Synthetic passage', contentText: passage,
  audioUrl: null, groups: [groupDto],
};
export const activeAttemptDto = {
  id: practiceAttemptId, status: 'IN_PROGRESS', mode: 'SECTION', startedAt: submittedAt,
  timeLimitMinutes: null, deadlineAt: null, content: { sections: [attemptSectionDto] },
};
export const annotationInput = {
  sectionId: catalogueSectionId, type: 'NOTE' as const, selectedText: 'Synthetic', content: 'First note',
  anchor: {
    startXPath: `//*[@data-exam-anchor="passage:${catalogueSectionId}"]/text()[1]`, startOffset: 0,
    endXPath: `//*[@data-exam-anchor="passage:${catalogueSectionId}"]/text()[1]`, endOffset: 9,
  },
};
export const savedAnnotationDto = { ...annotationInput, id: practiceAnnotationId, createdAt: submittedAt };
export const submittedAttemptDto = {
  id: practiceAttemptId, status: 'SUBMITTED', mode: 'SECTION', startedAt: submittedAt, submittedAt,
  timeLimitMinutes: null, durationSeconds: 49, score: 1, maxScore: 1, band: null,
  content: { sections: [{ ...attemptSectionDto, groups: [{ ...groupDto, questions: [{
    ...questionDto, answerData: { accepted: ['river'] }, explanation: 'The passage describes a river.', yourAnswer: { text: 'river' }, score: 1,
  }] }] }] },
  annotations: [savedAnnotationDto],
};
export const historyItemDto = {
  id: practiceAttemptId, mode: 'SECTION', skill: 'READING',
  target: { id: catalogueSectionId, title: 'Synthetic passage', part: 2, practiceTestTitle: 'Synthetic test' },
  score: 1, maxScore: 1, band: null, durationSeconds: 49, submittedAt,
};
export const fullTestTarget = { id: catalogueTestId, mode: 'TEST', skill: 'Reading', timeLimitMinutes: 60 } as const;
export const sectionTarget = { id: catalogueSectionId, mode: 'SECTION', skill: 'Reading' } as const;
