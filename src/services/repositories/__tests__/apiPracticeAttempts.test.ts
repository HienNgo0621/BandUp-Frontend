import { describe, expect, it, vi } from 'vitest';
import { createApiTransport } from '../../http/apiTransport';
import { createApiPracticeAttempts } from '../apiPracticeAttempts';
import { activeDto, submittedDto } from '../practiceAttemptDto';
import { practiceAnswerEntries } from '../../domain/practiceAttempt';
import { failure } from '../../domain/contracts';
import { catalogueError, catalogueJson, cataloguePage, submittedAt } from '../../../test/practiceCatalogueFixtures';
import {
  activeAttemptDto, annotationInput, attemptSectionDto, fullTestTarget, groupDto, historyItemDto, practiceAttemptId,
  practiceQuestionId, questionDto, savedAnnotationDto, sectionTarget, submittedAttemptDto,
} from '../../../test/practiceAttemptFixtures';
import { annotationInputs, reviewAnnotations } from '../../../pages/practiceAttemptAnnotations';

function setup(timeoutMs = 5000) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  const transport = createApiTransport({ baseUrl: '/api/v1', fetch, timeoutMs });
  if (!transport.ok) throw new Error(transport.error.message);
  const verify = vi.fn(async () => ({ ok: true as const, value: undefined }));
  return { fetch, verify, attempts: createApiPracticeAttempts(transport.value, verify) };
}

describe('API practice attempt adapter', () => {
  it('starts a section with its UUID and no timing fields', async () => {
    const { fetch, attempts } = setup();
    fetch.mockResolvedValueOnce(catalogueJson(activeAttemptDto, 201));
    expect(await attempts.start(sectionTarget)).toMatchObject({ ok: true, value: { id: practiceAttemptId, deadlineAt: null, mode: 'SECTION' } });
    expect(fetch.mock.calls[0]).toEqual(['/api/v1/practice/attempts', expect.objectContaining({
      method: 'POST', credentials: 'include', body: JSON.stringify({ sectionId: sectionTarget.id }),
    })]);
  });

  it('starts a Full Test once, uses the Backend deadline and rejects invalid durations', async () => {
    const { fetch, attempts } = setup();
    const deadlineAt = '2026-12-11T11:00:00Z';
    let respond!: (value: Response) => void;
    fetch.mockReturnValueOnce(new Promise(resolve=>{respond=resolve;}));
    expect(await attempts.start({ ...fullTestTarget, timeLimitMinutes: 53 })).toMatchObject({ ok: false, error: { code: 'validation' } });
    const first = attempts.start(fullTestTarget);
    expect(await attempts.start(fullTestTarget)).toMatchObject({ ok: false, error: { code: 'not-ready' } });
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
    respond(catalogueJson({ ...activeAttemptDto, mode: 'TEST', timeLimitMinutes: 60, deadlineAt }, 201));
    expect(await first).toMatchObject({ ok: true, value: { deadlineAt: Date.parse(deadlineAt), startedAt: Date.parse(submittedAt) } });
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ practiceTestId: fullTestTarget.id, timeLimitMinutes: 60 });
  });

  it.each([
    ['TRUE_FALSE_NOT_GIVEN', {}, null, 'NOT_GIVEN', { value: 'NOT_GIVEN' }],
    ['YES_NO_NOT_GIVEN', {}, null, 'YES', { value: 'YES' }],
    ['MULTIPLE_CHOICE_SINGLE', { options: [{ key:'A',text:'One' },{ key:'B',text:'Two' }] }, null, 'A', { key: 'A' }],
    ['MULTIPLE_CHOICE_MULTIPLE', { selectCount: 2, options: [{ key:'A',text:'One' },{ key:'B',text:'Two' },{ key:'C',text:'Three' }] }, null, '["A","C"]', { keys: ['A','C'] }],
    ['MATCHING_HEADINGS', {}, { options: [{ key:'i',text:'One' },{ key:'ii',text:'Two' }], allowReuse:false }, 'ii', { key: 'ii' }],
    ['MATCHING_INFORMATION', {}, { options: [{ key:'i',text:'One' },{ key:'ii',text:'Two' }], allowReuse:true }, 'ii', { key: 'ii' }],
    ['MATCHING_FEATURES', {}, { options: [{ key:'i',text:'One' },{ key:'ii',text:'Two' }], allowReuse:true }, 'ii', { key: 'ii' }],
    ['MAP_DIAGRAM', {}, { options: [{ key:'i',text:'One' },{ key:'ii',text:'Two' }], allowReuse:true }, 'ii', { key: 'ii' }],
    ['GAP_FILLING', {}, null, 'river', { text: 'river' }],
  ])('projects %s answer metadata without exposing the answer key', (questionType, questionData, sharedOptions, value, answer) => {
    const attempt = activeDto({ ...activeAttemptDto, content: { sections: [{ ...attemptSectionDto, groups: [{
      ...groupDto, questionType, sharedOptions, imageUrl: 'https://images.example.test/diagram.png',
      questions: [{ ...questionDto, questionData, answerData: 'PRIVATE', explanation: 'PRIVATE' }],
    }] }] } });
    expect(JSON.stringify(attempt)).not.toContain('PRIVATE');
    expect(attempt.sections[0].groups[0].remoteImageUrl).toBe('https://images.example.test/diagram.png');
    expect(practiceAnswerEntries(attempt, new Map([[practiceQuestionId, String(value)]]))).toEqual([{ questionId: practiceQuestionId, answer }]);
  });

  it('guards Student access and never dispatches the mutation if verification fails', async () => {
    const { fetch } = setup();
    const transport = createApiTransport({ baseUrl: '/api/v1', fetch });
    if (!transport.ok) throw new Error();
    const attempts = createApiPracticeAttempts(transport.value, async()=>failure('forbidden','Student access required.'));
    expect(await attempts.start(sectionTarget)).toMatchObject({ ok:false,error:{code:'forbidden'} });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('submits Backend keys and annotations once and consumes the server grade', async () => {
    const { fetch, attempts } = setup();
    let respond!: (value: Response) => void;
    fetch.mockReturnValueOnce(new Promise(resolve=>{respond=resolve;}));
    const attempt = activeDto(activeAttemptDto);
    const answer = { questionId: practiceQuestionId, answer: { text: 'river' } };
    expect(await attempts.submit(attempt,[answer,answer],[])).toMatchObject({ ok:false,error:{code:'validation'} });
    const pending = attempts.submit(attempt,[answer],[annotationInput]);
    expect(await attempts.submit(attempt,[answer],[])).toMatchObject({ ok:false,error:{code:'not-ready'} });
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
    respond(catalogueJson(submittedAttemptDto));
    expect(await pending).toMatchObject({ ok:true, value:{
      status:'SUBMITTED', score:1, maxScore:1, questions:[{accepted:['river'],score:1}],
    } });
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ answers:[answer], annotations:[annotationInput] });
  });

  it('surfaces an ambiguous timeout without replaying the submit write', async () => {
    vi.useFakeTimers();
    try {
      const { fetch, attempts } = setup(100);
      fetch.mockReturnValueOnce(new Promise(()=>{}));
      const result = attempts.submit(activeDto(activeAttemptDto),[],[]);
      await vi.advanceTimersByTimeAsync(100);
      expect(await result).toMatchObject({ ok:false,error:{code:'request-timeout'} });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('loads paginated history, handles already-submitted conflicts and replaces annotations', async () => {
    const { fetch, attempts } = setup();
    fetch.mockResolvedValueOnce(catalogueJson(cataloguePage([historyItemDto],2,21)))
      .mockResolvedValueOnce(catalogueError(409,'ATTEMPT_SUBMITTED'))
      .mockResolvedValueOnce(catalogueJson({ annotations:[savedAnnotationDto] }));
    expect(await attempts.history({ page:2,skill:'Reading',mode:'SECTION' })).toMatchObject({
      ok:true,value:{ total:21,items:[{target:{title:'Synthetic passage'}}] },
    });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/practice/attempts?page=2&pageSize=20&skill=READING&mode=SECTION');
    expect(await attempts.submit(activeDto(activeAttemptDto),[],[])).toMatchObject({ ok:false,error:{status:409} });
    expect(await attempts.replaceAnnotations(submittedDto(submittedAttemptDto),[annotationInput])).toMatchObject({ ok:true,value:[{content:'First note'}] });
    const [url, options] = fetch.mock.calls[2];
    expect(url).toBe(`/api/v1/practice/attempts/${practiceAttemptId}/annotations`);
    expect(options.method).toBe('PUT');
    expect(JSON.parse(String(options.body))).toEqual({annotations:[annotationInput]});
  });

  it('round-trips a note anchor and retains annotations whose old text moved', () => {
    const attempt = submittedDto(submittedAttemptDto);
    const normalized = reviewAnnotations(attempt.annotations, attempt.sections);
    expect(annotationInputs(normalized.items, attempt.sections)).toEqual([annotationInput]);
    expect(reviewAnnotations(attempt.annotations,[{...attempt.sections[0],content:'Edited passage'}]).unplaced).toEqual([annotationInput]);
  });
});
