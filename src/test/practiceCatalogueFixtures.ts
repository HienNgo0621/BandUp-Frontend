export const catalogueTestId = '57b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const catalogueSectionId = '62b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const submittedAt = '2026-12-11T10:00:00Z';
export const attemptId = '11b59343-d1a5-4204-8e14-7a0a2bdfd1e1';
export const coverImageUrl = 'https://assets.example.test/reading.webp';

export const sectionDto = {
  id: catalogueSectionId, skill: 'READING', title: 'Synthetic passage', coverImageUrl: null,
  part: 2, practiceTest: { id: catalogueTestId, title: 'Synthetic test' },
  totalQuestions: 13, questionTypes: ['GAP_FILLING'], myLastAttempt: null,
};
export const testDto = {
  id: catalogueTestId, skill: 'READING', title: 'Synthetic test', topic: 'Science', coverImageUrl,
  createdAt: submittedAt, totalQuestions: 40, myLastAttempt: null,
};
export const testDetailDto = {
  ...testDto,
  sections: [{
    id: catalogueSectionId, title: sectionDto.title, coverImageUrl: null,
    part: 2, totalQuestions: 13, questionTypes: ['GAP_FILLING'],
  }],
  timeLimit: { min: 50, max: 70, step: 5, default: 60 },
};
export const cataloguePage = <T>(items: T[], page = 1, total = items.length) => ({ items, page, total, pageSize: 20 });
export const catalogueJson = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
export const catalogueError = (status: number, code: string) => catalogueJson({ error: { code, message: code, details: [] } }, status);
