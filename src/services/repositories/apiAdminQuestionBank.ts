import type { JsonValue } from '../../types/common';
import type { AdminQuestionBankRepository, BankChange, BankCommand, BankKind, BankSectionQuery } from '../domain/adminQuestionBank';
import { validateBankCommand, validateBankQuery } from '../domain/adminQuestionBankValidation';
import { failure, type Result } from '../domain/contracts';
import { practiceUuid } from '../domain/practiceAttempt';
import type { HttpRequest, HttpTransport } from '../http/httpTransport';
import { bankSectionDto, bankSectionsDto, bankTestDto, bankTestsDto, decodeBank } from './adminQuestionBankDto';

const tests = '/admin/practice-tests', sections = '/admin/practice-sections';
const groups = '/admin/question-groups', questions = '/admin/questions';
const base = (kind: BankKind) => kind === 'test' ? tests : sections;
type Method = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

function listParams(query: BankSectionQuery) {
  const params = new URLSearchParams({ page: String(query.page), pageSize: '20' });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.skill) params.set('skill', query.skill);
  if (query.status) params.set('status', query.status);
  if (query.includeDeleted) params.set('includeDeleted', 'true');
  if (query.placement && query.placement !== 'ALL') params.set('placement', query.placement);
  if (query.practiceTestId) params.set('practiceTestId', query.practiceTestId);
  return params;
}

function mutationRequest(command: BankCommand): HttpRequest<BankChange> {
  function entity(kind: BankKind, method: Method, path: string, body?: JsonValue, id?: string): HttpRequest<BankChange> {
    return {
      method, path, body, decode: decodeBank(value => {
        const change: BankChange = kind === 'test' ? { kind, data: bankTestDto(value) } : { kind, data: bankSectionDto(value) };
        if (id && change.data.id.toLowerCase() !== id.toLowerCase()) throw new Error();
        return change;
      }),
    };
  }
  switch (command.action) {
    case 'createTest': return entity('test', 'POST', tests, { ...command.input });
    case 'updateTest': return entity('test', 'PATCH', `${tests}/${command.id}`, { ...command.input }, command.id);
    case 'createSection': return entity('section', 'POST', sections, { ...command.input });
    case 'updateSection': return entity('section', 'PATCH', `${sections}/${command.id}`, { ...command.input }, command.id);
    case 'status': return entity(command.kind, 'PUT', `${base(command.kind)}/${command.id}/status`, { status: command.status }, command.id);
    case 'restore': return entity(command.kind, 'POST', `${base(command.kind)}/${command.id}/restore`, undefined, command.id);
    case 'cover': return entity(command.kind, 'PUT', `${base(command.kind)}/${command.id}/cover`, { coverImageUrl: command.coverImageUrl }, command.id);
    case 'delete': return {
      method: 'DELETE', path: `${base(command.kind)}/${command.id}`,
      decode: decodeBank(value => { if (value !== undefined) throw new Error(); return { kind: 'deleted', id: command.id }; }),
    };
    case 'placement': return entity('section', 'PUT', `${sections}/${command.id}/placement`, { practiceTestId: command.practiceTestId }, command.id);
    case 'sectionOrder': return entity('test', 'PUT', `${tests}/${command.id}/section-order`, { sectionIds: command.ids }, command.id);
    case 'groupOrder': return entity('section', 'PUT', `${sections}/${command.id}/group-order`, { groupIds: command.ids }, command.id);
    case 'questionOrder': return entity('section', 'PUT', `${groups}/${command.id}/question-order`, { questionIds: command.ids }, command.sectionId);
    case 'createGroup': return entity('section', 'POST', `${sections}/${command.id}/groups`, { ...command.input }, command.id);
    case 'updateGroup': return entity('section', 'PATCH', `${groups}/${command.id}`, { ...command.input }, command.sectionId);
    case 'deleteGroup': return entity('section', 'DELETE', `${groups}/${command.id}`, undefined, command.sectionId);
    case 'createQuestion': return entity('section', 'POST', `${groups}/${command.id}/questions`, { ...command.input }, command.sectionId);
    case 'updateQuestion': return entity('section', 'PATCH', `${questions}/${command.id}`, { ...command.input }, command.sectionId);
    case 'deleteQuestion': return entity('section', 'DELETE', `${questions}/${command.id}`, undefined, command.sectionId);
  }
}

export function createApiAdminQuestionBank(
  transport: HttpTransport,
  verifyAdmin: (signal?: AbortSignal) => Promise<Result<unknown>>,
): AdminQuestionBankRepository {
  let saving = false;
  async function request<T>(input: HttpRequest<T>): Promise<Result<T>> {
    const viewer = await verifyAdmin(input.signal);
    if (!viewer.ok) return viewer;
    const result = await transport.request(input);
    if (!result.ok) return result;
    const confirmed = await verifyAdmin(input.signal);
    return confirmed.ok ? result : input.method
      ? failure('invalid-state', 'The write reached the server. Reload to verify the outcome before trying again.')
      : confirmed;
  }
  async function list<T>(path: string, query: BankSectionQuery, read: (value: unknown) => T, signal?: AbortSignal) {
    if (!validateBankQuery(query)) return failure('validation', 'Choose valid Question Bank filters.');
    return request({ path: `${path}?${listParams(query)}`, signal, decode: decodeBank(read) });
  }
  async function get<T extends { id: string }>(path: string, id: string, read: (value: unknown) => T, signal?: AbortSignal) {
    if (!practiceUuid.test(id)) return failure('not-found', 'This Question Bank item is unavailable.');
    return request({ path: `${path}/${id}`, signal, decode: decodeBank(value => {
      const item = read(value);
      if (item.id.toLowerCase() !== id.toLowerCase()) throw new Error();
      return item;
    }) });
  }
  return {
    tests: (query, signal) => list(tests, query, bankTestsDto, signal),
    sections: (query, signal) => list(sections, query, bankSectionsDto, signal),
    test: (id, signal) => get(tests, id, bankTestDto, signal),
    section: (id, signal) => get(sections, id, bankSectionDto, signal),
    async mutate(command) {
      const invalid = validateBankCommand(command);
      if (invalid) return failure('validation', invalid);
      if (saving) return failure('not-ready', 'A Question Bank change is already being saved.');
      saving = true;
      try { return await request(mutationRequest(command)); }
      finally { saving = false; }
    },
  };
}
