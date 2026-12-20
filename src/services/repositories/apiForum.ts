import { bankMediaUrl } from '../domain/adminQuestionBank';
import { failure, type ForumCommentView, type OwnedForumPost, type Principal, type Result } from '../domain/contracts';
import type { HttpTransport } from '../http/httpTransport';
import type { JsonValue } from '../../types/common';

export type ForumSkill = 'WRITING' | 'SPEAKING';
export type ForumQuery = { page: number; skill?: ForumSkill; part?: number; category?: string; mine?: boolean; sort?: 'new'|'top' };
export type ApiForumPost = OwnedForumPost & {
  apiPrivate?: true;
  permissions?: { canComment:boolean; canVote:boolean };
  answers?: { id: string; prompt: string; image: string|null; text: string|null; audio: string|null }[];
};
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const invalid = () => failure('invalid-response', 'The forum response could not be verified.');

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
  return value as Record<string, unknown>;
}
function strings(value: unknown): string {
  if (typeof value !== 'string') throw new Error();
  return value;
}
function nullableString(value: unknown) { return value===null ? null : strings(value); }
function id(value: unknown) {
  const text = strings(value);
  if (!uuid.test(text)) throw new Error();
  return text;
}
function natural(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error();
  return value;
}
function bool(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error();
  return value;
}
function timestamp(value: unknown) {
  const parsed = Date.parse(strings(value));
  if (!Number.isFinite(parsed)) throw new Error();
  return parsed;
}
function array<T>(value: unknown, decode: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error();
  return value.map(decode);
}
function media(value: unknown) {
  const url = nullableString(value);
  return url ? bankMediaUrl(url) ?? null : null;
}
function skill(value: unknown): ForumSkill {
  if (value !== 'WRITING' && value !== 'SPEAKING') throw new Error();
  return value;
}
function decode<T>(parse: (value: unknown) => T) {
  return (value: unknown): Result<T> => {
    try { return { ok:true, value:parse(value) }; } catch { return invalid(); }
  };
}
function section(value: unknown) {
  const dto = record(value);
  return { id:id(dto.id), skill:skill(dto.skill), part:natural(dto.part), title:strings(dto.title), category:nullableString(dto.category) };
}
function publicSection(value: unknown) {
  const dto = record(value);
  if (dto.status!=='ACTIVE' && dto.status!=='INACTIVE') throw new Error();
  return { ...section(dto), status: dto.status, cover:media(dto.coverImageUrl), count:natural(dto.questionCount) };
}
function sectionQuestions(value:unknown) {
  return array(value,entry=>{
    const question = record(entry);
    return { id:id(question.id), order:natural(question.questionOrder), content:strings(question.content), image:media(question.imageUrl),
      audio:media(question.examinerAudioUrl), cueCard:nullableString(question.cueCard),
      limit:question.timeLimitSeconds===null ? null : natural(question.timeLimitSeconds) };
  }).sort((a,b)=>a.order-b.order);
}
function sectionDetail(value: unknown) {
  const dto = record(value);
  return { ...publicSection(dto),
    prepSeconds:dto.prepSeconds===null ? null : natural(dto.prepSeconds),
    suggestedMinutes:dto.suggestedMinutes===null ? null : natural(dto.suggestedMinutes),
    questions:sectionQuestions(dto.questions) };
}
function author(value: unknown) {
  if (value===null) return null;
  const dto = record(value);
  return { id:id(dto.id), name:nullableString(dto.displayName), active:bool(dto.active) };
}
function post(value: unknown, viewer: Principal | null, detail: boolean): ApiForumPost | null {
  const dto = record(value);
  const owner = author(dto.author);
  if (dto.visibility!=='PUBLIC' && dto.visibility!=='PRIVATE') throw new Error();
  const privatePost = dto.visibility==='PRIVATE';
  // Private posts are shown only to their author in the general FE forum.
  if (privatePost && (!owner || viewer?.userId!==owner.id)) return null;
  const task = section(dto.section);
  const deleted = detail && bool(dto.deleted);
  const title = deleted ? 'Deleted discussion' : task.title;
  const isWriting = task.skill==='WRITING';
  const tags = [`${isWriting ? 'Task' : 'Part'} ${task.part}`, ...(task.category ? [task.category] : [])];
  const answers = detail && !deleted ? array(dto.answers, entry=>{
    const answer = record(entry);
    const question = record(answer.question);
    return { id:id(answer.id), prompt:strings(question.content), image:media(question.imageUrl),
      text:nullableString(answer.content), audio:viewer ? media(answer.audioUrl) : null };
  }) : undefined;
  const permissions = detail ? record(dto.permissions) : undefined;
  return { id:id(dto.id), ownerId:owner?.id ?? '', authorId:owner?.id ?? '', authorName:owner?.active ? owner.name ?? undefined : undefined,
    title, tags, skill:isWriting ? 'Writing' : 'Speaking', createdAt:timestamp(dto.createdAt),
    visibility:privatePost ? 'ONLY_ME' : 'PUBLIC', ...(privatePost && { apiPrivate:true }),
    body:deleted ? '' : detail ? '' : nullableString(dto.excerpt) ?? '', answers, status:deleted ? 'deleted' : 'published',
    ...(permissions && { permissions:{ canComment:bool(permissions.canComment), canVote:bool(permissions.canVote) } }),
    viewerLiked:Boolean(viewer) && bool(dto.myVote), reactionCount:natural(dto.upvotes), commentCount:natural(dto.commentCount) };
}
function comment(value: unknown, postId: string): ForumCommentView {
  const dto = record(value);
  if (id(dto.submissionId)!==postId) throw new Error();
  const deleted = bool(dto.deleted);
  const owner = deleted ? null : author(dto.author);
  return { id:id(dto.id), parentId:dto.parentId===null ? null : id(dto.parentId),
    authorName:owner?.active && owner.name ? owner.name : 'Unavailable account', body:deleted ? '[deleted]' : strings(dto.content),
    createdAt:timestamp(dto.createdAt), reactionCount:natural(dto.upvotes), viewerLiked:bool(dto.myVote) };
}
function page<T>(value: unknown, project: (value: unknown) => T) {
  const dto = record(value);
  return { items:array(dto.items,project), page:natural(dto.page), pageSize:natural(dto.pageSize), total:natural(dto.total) };
}
function parameters(query: ForumQuery, mine = false) {
  const params = new URLSearchParams({ page:String(query.page), pageSize:'12' });
  if (query.skill) params.set('skill',query.skill);
  if (!mine && query.part) params.set('part',String(query.part));
  if (!mine && query.category) params.set('category',query.category);
  if (!mine && query.sort) params.set('sort',query.sort);
  return params.toString();
}

export function createApiForum(transport: HttpTransport, principal: () => Principal | null, verify: (signal?: AbortSignal) => Promise<Result<unknown>>) {
  const canParticipate = (viewer:Principal|null) => viewer?.role==='student' || viewer?.role==='teacher';
  const root = '/forum/submissions';
  async function read<T>(path:string, decoder:(payload:unknown)=>Result<T>, signal?:AbortSignal, privateRead=false) {
    const viewer = principal();
    if (privateRead && viewer?.role!=='student') return failure('forbidden','My submissions requires a Student account.');
    if (viewer) {
      const result = await verify(signal);
      if (!result.ok) return result;
    }
    return transport.request({ path, decode:decoder, signal, omitCredentials:!viewer });
  }
  async function write<T>(path:string, method:'POST'|'PUT'|'DELETE', decoder:(payload:unknown)=>Result<T>, body?:{content:string;parentId?:string}, signal?:AbortSignal) {
    if (!canParticipate(principal())) return failure('forbidden','This action requires a Student or Teacher account.');
    const result = await verify(signal);
    if (!result.ok) return result;
    return transport.request({ path, method, ...(body && { body }), decode:decoder, signal });
  }
  const vote = decode(value=>{const dto=record(value);return { upvotes:natural(dto.upvotes), myVote:bool(dto.myVote) };});
  return {
    sections: (query:ForumQuery, signal?:AbortSignal) =>
      read(`/forum/sections?${parameters(query)}`,decode(value=>page(value,publicSection)),signal),
    section: (sectionId:string, signal?:AbortSignal) => uuid.test(sectionId)
      ? read(`/forum/sections/${sectionId}`,decode(value=>{
        const item=sectionDetail(value);
        if (item.id!==sectionId) throw new Error();
        return item;
      }),signal) : Promise.resolve(failure('not-found','Exercise unavailable.')),
    posts(query:ForumQuery, signal?:AbortSignal) {
      const viewer = principal();
      return read(`${query.mine ? '/forum/me/submissions' : root}?${parameters(query,query.mine)}`,
        decode(value=>{
          const result = page(value,item=>post(item,viewer,false));
          const items = result.items.filter(item=>item && (query.mine ? item.authorId===viewer?.userId : !item.apiPrivate));
          if (items.length!==result.items.length) throw new Error();
          return { ...result, items:items.filter((item): item is ApiForumPost=>item!==null) };
        }),signal,query.mine);
    },
    async detail(postId:string, signal?:AbortSignal) {
      const viewer = principal();
      if (!uuid.test(postId)) return failure('not-found','Discussion unavailable.');
      const result=await read(`${root}/${postId}`,decode(value=>post(value,viewer,true)),signal);
      if (!result.ok) return result;
      return result.value?.id===postId ? {ok:true as const,value:result.value} : failure('not-found','Discussion unavailable.');
    },
    comments: (postId:string, signal?:AbortSignal) => uuid.test(postId)
      ? read(`${root}/${postId}/comments`,decode(value=>array(record(value).items,item=>comment(item,postId))),signal)
      : Promise.resolve(failure('not-found','Discussion unavailable.')),
    reply(postId:string, text:string, parentId:string|null, signal?:AbortSignal) {
      const content = text.trim();
      if (!uuid.test(postId) || (parentId && !uuid.test(parentId)) || !content || content.length>5000) {
        return Promise.resolve(failure('validation','Enter a reply up to 5,000 characters.'));
      }
      return write(`${root}/${postId}/comments`,'POST',decode(value=>comment(value,postId)),{ content, ...(parentId && { parentId }) },signal);
    },
    vote: (postId:string, liked:boolean, signal?:AbortSignal) => uuid.test(postId)
      ? write(`${root}/${postId}/vote`,liked?'PUT':'DELETE',vote,undefined,signal)
      : Promise.resolve(failure('not-found','Discussion unavailable.')),
    voteComment: (commentId:string, liked:boolean, signal?:AbortSignal) => uuid.test(commentId)
      ? write(`/forum/comments/${commentId}/vote`,liked?'PUT':'DELETE',vote,undefined,signal)
      : Promise.resolve(failure('not-found','Reply unavailable.')),
  };
}

export type ApiForumRepository = ReturnType<typeof createApiForum>;

export const writingCategories = [
  ['LINE_GRAPH','BAR_CHART','PIE_CHART','TABLE','MIXED_GRAPH','MAP','PROCESS'],
  ['AGREE_DISAGREE','DISCUSSION','ADVANTAGES_DISADVANTAGES','CAUSES_PROBLEMS_SOLUTIONS','TWO_PART_QUESTION','POSITIVE_NEGATIVE_DEVELOPMENT'],
] as const;
export const forumStatuses = ['DRAFT','ACTIVE','INACTIVE'] as const;
type ForumStatus = typeof forumStatuses[number];
export type ForumSectionInput = { title:string; skill:ForumSkill; part:number; category:string|null; coverImageUrl:string|null };
export type ForumQuestionInput = { content:string; imageUrl?:string|null; cueCard?:string|null; examinerAudioUrl?:string|null; timeLimitSeconds?:number };

function adminSection(value:unknown) {
  const dto = record(value);
  const status = forumStatuses.find(value=>value===dto.status);
  if (!status) throw new Error();
  return {...section(dto), status, cover:media(dto.coverImageUrl), publishedAt:nullableString(dto.publishedAt)};
}
function adminDetail(value:unknown) {
  const dto = record(value), publish = record(dto.publishCheck);
  return {...adminSection(dto), questions:sectionQuestions(dto.questions), submissionCount:natural(dto.submissionCount),
    ready:bool(publish.ready), issues:array(publish.issues,issue=>strings(record(issue).message))};
}
export type AdminForumSection = ReturnType<typeof adminDetail>;

export function createApiAdminForum(transport:HttpTransport, authorize:(signal?:AbortSignal)=>Promise<Result<unknown>>) {
  const root='/admin/forum-sections';
  async function sent<T>(path:string, method:'GET'|'POST'|'PATCH'|'PUT'|'DELETE', decoder:(value:unknown)=>Result<T>, signal?:AbortSignal, body?:JsonValue) {
    const allowed=await authorize(signal);
    if (!allowed.ok) return allowed;
    return transport.request({path,method,decode:decoder,signal,body});
  }
  function modify(path:string,method:'POST'|'PATCH'|'PUT'|'DELETE',signal?:AbortSignal,body?:JsonValue, sectionId?:string) {
    return sent(path,method,decode(value=>{
      const row=adminDetail(value);
      if (sectionId && row.id!==sectionId) throw new Error();
      return row;
    }),signal,body);
  }
  function validSection(input:ForumSectionInput) {
    const categories:readonly string[] = writingCategories[input.part-1] ?? [];
    return Boolean(input.title.trim()) && input.title.length<=200 &&
      (input.skill==='WRITING' ? Boolean(input.category && categories.includes(input.category)) :
        input.skill==='SPEAKING' && [1,2,3].includes(input.part) && input.category===null) &&
      (input.coverImageUrl===null || Boolean(bankMediaUrl(input.coverImageUrl)));
  }
  const bad = () => Promise.resolve(failure('validation','Check the section or question details.'));
  return {
    list(query:{page:number;skill?:ForumSkill;status?:ForumStatus;q?:string},signal?:AbortSignal) {
      const params=new URLSearchParams(parameters(query));
      if (query.status) params.set('status',query.status);
      if (query.q?.trim()) params.set('q',query.q.trim());
      return sent(`${root}?${params}`,'GET',decode(value=>page(value,value=>({...adminSection(value),count:natural(record(value).questionCount)}))),signal);
    },
    get: (sectionId:string,signal?:AbortSignal) => uuid.test(sectionId)
      ? sent(`${root}/${sectionId}`,'GET',decode(value=>{
        const row=adminDetail(value);
        if (row.id!==sectionId) throw new Error();
        return row;
      }),signal) : bad(),
    save(input:ForumSectionInput, current?:AdminForumSection, signal?:AbortSignal) {
      if (!validSection(input) || (current && !uuid.test(current.id))) return bad();
      const body = {...input,title:input.title.trim()};
      if (!current) return modify(root,'POST',signal,body);
      const patch:Partial<ForumSectionInput>={};
      if (body.title!==current.title) patch.title=body.title;
      if (body.coverImageUrl!==current.cover) patch.coverImageUrl=body.coverImageUrl;
      if (body.category!==current.category) patch.category=body.category;
      if (current.status==='DRAFT' && body.part!==current.part) patch.part=body.part;
      if (current.status==='DRAFT' && !current.questions.length && body.skill!==current.skill) patch.skill=body.skill;
      return Object.keys(patch).length ? modify(`${root}/${current.id}`,'PATCH',signal,patch,current.id) : bad();
    },
    status(current:AdminForumSection, status:'ACTIVE'|'INACTIVE',signal?:AbortSignal) {
      if (!uuid.test(current.id) || (status==='ACTIVE' ? current.status==='ACTIVE' || !current.ready : current.status!=='ACTIVE')) return bad();
      return modify(`${root}/${current.id}/status`,'PUT',signal,{status},current.id);
    },
    remove(current:AdminForumSection, signal?:AbortSignal) {
      if (!uuid.test(current.id) || current.status!=='DRAFT' || current.publishedAt) return bad();
      return sent(`${root}/${current.id}`,'DELETE',value=>value===undefined ? {ok:true,value:undefined} : invalid(),signal);
    },
    saveQuestion(current:AdminForumSection,input:ForumQuestionInput,questionId:string|undefined,signal?:AbortSignal) {
      const content=input.content.trim();
      if (!uuid.test(current.id) || !content || content.length>5000 ||
        (questionId ? !current.questions.some(question=>question.id===questionId) :
          current.status!=='DRAFT' || (current.skill==='WRITING'||current.part===2) && current.questions.length>0) ||
        (input.imageUrl!==undefined && !(current.skill==='WRITING' && current.part===1)) ||
        (input.cueCard!==undefined && !(current.skill==='SPEAKING' && current.part===2)) ||
        (current.skill!=='SPEAKING' && (input.examinerAudioUrl!==undefined || input.timeLimitSeconds!==undefined)) ||
        (input.timeLimitSeconds!==undefined && (!Number.isInteger(input.timeLimitSeconds) || input.timeLimitSeconds<10 || input.timeLimitSeconds>600)) ||
        (input.cueCard && input.cueCard.length>1000) ||
        (input.imageUrl && !bankMediaUrl(input.imageUrl)) || (input.examinerAudioUrl && !bankMediaUrl(input.examinerAudioUrl))) return bad();
      const path=questionId ? `/admin/forum-questions/${questionId}` : `${root}/${current.id}/questions`;
      return modify(path,questionId?'PATCH':'POST',signal,{...input,content},current.id);
    },
    removeQuestion(current:AdminForumSection, questionId:string,signal?:AbortSignal) {
      return current.status==='DRAFT' && current.questions.some(question=>question.id===questionId)
        ? modify(`/admin/forum-questions/${questionId}`,'DELETE',signal,undefined,current.id) : bad();
    },
    order(current:AdminForumSection, questionIds:string[],signal?:AbortSignal) {
      if (!uuid.test(current.id) || current.status!=='DRAFT' || questionIds.length!==current.questions.length || new Set(questionIds).size!==questionIds.length ||
        !current.questions.every(question=>questionIds.includes(question.id))) return bad();
      return modify(`${root}/${current.id}/question-order`,'PUT',signal,{questionIds},current.id);
    },
  };
}
export type AdminForumRepository = ReturnType<typeof createApiAdminForum>;
