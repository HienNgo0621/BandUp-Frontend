import type {DomainRepositories, Principal, Result, ContentSummary, Commit, OwnedHistory} from '../domain/contracts';
import type {RepositoryAccess,Revisioned} from '../repositories/revisionAccess';
import type {User} from '../../types/user';
import {accountAdapter} from './accountAdapter';
import {practiceAdapter} from './practiceAdapter';
import {forumAdapter} from './forumAdapter';
import {ok,readPage,obj,id,str,nat,remote} from './common';
export function createUiRepositoryBridge(access:RepositoryAccess,principal:()=>Principal|null,me:()=>Promise<Result<User>>,onProfile?:(u:User)=>void):RepositoryAccess{
 const t=access.apiTransport;if(!t||!access.practiceCatalogue||!access.practiceAttempts||!access.apiForum)return access;
 const account=accountAdapter(t,principal,me,onProfile),practice=practiceAdapter(access.practiceCatalogue,access.practiceAttempts,t,()=>principal()?.role==='student'?principal()?.userId:undefined),forum=forumAdapter(t,access.apiForum,principal);
 let revision=0;const read=async<T>(r:Promise<Result<T>>):Promise<Result<Revisioned<T>>>=>{const x=await r;return x.ok?ok({data:x.value,revision}):x;};
 const commit=async<T>(r:Promise<Result<T>>):Promise<Result<Commit<T>>>=>{const x=await r;return x.ok?ok({value:x.value,revision:++revision}):x;};
 const mapInventory=(v:unknown):ContentSummary=>{const x=obj(v),skill=str(x.skill).toLowerCase();if(!['reading','listening','writing','speaking'].includes(skill))throw Error();return{id:id(x.id),title:str(x.title),skill:(skill[0].toUpperCase()+skill.slice(1)) as ContentSummary['skill'],status:x.deletedAt?'Deleted':x.status==='ACTIVE'?'Published':x.status==='INACTIVE'?'Archived':'Draft',source:typeof x.source==='string'?x.source:undefined,coverRef:remote(x.coverImageUrl),questionCount:typeof x.totalQuestions==='number'?nat(x.totalQuestions):typeof x.questionCount==='number'?nat(x.questionCount):undefined,authoringAvailable:false};};
 async function managed():Promise<Result<ContentSummary[]>>{const r=await Promise.all(['/admin/practice-tests','/admin/practice-sections?placement=STANDALONE','/admin/forum-sections'].map(path=>readPage(t!,path,mapInventory)));for(const x of r)if(!x.ok)return x;return ok(r.flatMap(x=>x.ok?x.value:[]));}
 async function history():Promise<Result<OwnedHistory[]>>{const [a,b]=await Promise.all([practice.learningHistory(),forum.history()]);return !a.ok?a:!b.ok?b:ok([...a.value,...b.value]);}
 const repositories:DomainRepositories={...access.repositories,
  users:{...access.repositories.users,me:account.me,managed:account.manage,updateProfile:(input)=>commit(account.update(input)),setStatus:(uid,status)=>commit(account.status(uid,status))},
  attempts:{...access.repositories.attempts,catalog:practice.catalog,session:practice.session,get:practice.get,start:(id,opts)=>commit(practice.start(id,opts.timeLimitMinutes)),saveAnswers:(id,answers)=>commit(practice.saveAnswers(id,answers)),submit:(id,_opts,answers)=>commit(practice.submit(id,answers))},
  content:{...access.repositories.content,published:practice.published,subjectiveParts:forum.parts,managed},
  learning:{...access.repositories.learning,history},
  forum:{...access.repositories.forum,list:forum.list,get:forum.get,comments:forum.comments,create:(input,opts)=>commit(forum.create(input,opts.operationId)),managePractice:(id,input)=>commit(forum.manage(id,input)),setVisibility:(id,visibility)=>commit(forum.manage(id,{kind:'visibility',visibility})),interact:(id,input)=>commit(forum.interaction(id,input)),addComment:(id,input)=>commit(forum.reply(id,input.body,input.parentId??null)),likeComment:(post,id,liked)=>commit(forum.voteComment(post,id,liked))},
 };
 return {...access,practiceEnabled:true,runtimeEnabled:true,repositories,reads:{...access.reads,users:{...access.reads.users,me:()=>read(account.me()),managed:()=>read(account.manage())},attempts:{...access.reads.attempts,catalog:()=>read(practice.catalog()),session:id=>read(practice.session(id)),get:id=>read(practice.get(id))},content:{...access.reads.content,published:()=>read(practice.published()),managed:()=>read(managed())},learning:{...access.reads.learning,history:()=>read(history())},forum:{...access.reads.forum,list:()=>read(forum.list()),comments:id=>read(forum.comments(id))}}};
}
