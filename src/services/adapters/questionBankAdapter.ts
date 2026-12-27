import type {ContentSummary,Result,Principal} from '../domain/contracts';
import {failure} from '../domain/contracts';
import type {AuthorTest,AuthorSection} from '../domain/questionAuthoring';
import type {JsonValue} from '../../types/common';
import type {HttpTransport,HttpRequest} from '../http/httpTransport';
import type {ApiMediaUploads} from '../repositories/apiMediaUploads';
import {apiAuthorIssues,forumInput,forumView,groupInput,objectiveView,sectionInput,testInput} from './questionBankMapping';
import {array,bodyLimit,date,decode,id,nat,noContent,obj,ok,pool,pr12,readPage,remote,str,uuid} from './common';
import {getLocalMedia} from '../domain/questionMedia';
type Kind='test'|'section'|'forum';type Raw=Record<string,unknown>;type Dict=Record<string,JsonValue>;type Method='GET'|'POST'|'PATCH'|'PUT'|'DELETE';
const paths:Record<Kind,string>={test:'/admin/practice-tests',section:'/admin/practice-sections',forum:'/admin/forum-sections'};
const route=(kind:Kind,id?:string)=>paths[kind]+(id?`/${id}`:'');
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const records=(v:unknown)=>array(v,obj);
const rawStatus=(r:Raw):ContentSummary['status']=>r.deletedAt?'Deleted':r.status==='ACTIVE'?'Published':r.status==='INACTIVE'?'Archived':r.status==='DRAFT'?'Draft':'unknown';
const safeError=(e:unknown)=>e instanceof Error?e.message:'The operation could not be completed.';
class Stop extends Error{constructor(readonly result:Extract<Result<never>,{ok:false}>,readonly operation:string){super(result.error.message);}}
function unwrap<T>(r:Result<T>,operation:string):T{if(!r.ok)throw new Stop(r,operation);return r.value;}
const incomplete=(message:string)=>failure('invalid-state',message);
const rawId=(r:Raw)=>id(r.id);
const sortRows=(rows:unknown,field:string)=>records(rows).sort((a,b)=>nat(a[field])-nat(b[field]));
const validKind=(v:unknown):v is Kind=>v==='test'||v==='section'||v==='forum';
function rootView(kind:Kind,root:Raw,sections:Raw[]):AuthorTest{const test=kind==='forum'?forumView(root):objectiveView(root,sections,kind==='section');return{...test,apiState:rawStatus(root),apiBankKind:kind,apiBankEditMode:kind==='forum'?(root.status==='DRAFT'?'FULL':'CONTENT_ONLY'):typeof root.editMode==='string'?root.editMode:undefined,apiVersion:JSON.stringify([root.updatedAt,...sections.map(s=>s.updatedAt)])};}
export function questionBankAdapter(t:HttpTransport,uploads:ApiMediaUploads|undefined,principal:()=>Principal|null){
 const kindById=new Map<string,Kind>();const loaded=new Map<string,{root:Raw;sections:Raw[];view:AuthorTest}>();const writeGuards=new Map<string,string>();
 const admin=()=>principal()?.role==='admin';
 const denied=()=>failure('forbidden','Administrator access required.');
 const request=<T>(req:HttpRequest<T>):Promise<Result<T>>=>admin()?t.request(req):Promise.resolve(denied());
 const readRaw=(path:string)=>request({path,decode:decode(obj)});
 const change=(path:string,method:Method,body?:Dict)=>request({path,method,...(body&&{body}),decode:decode(obj)});
 async function checkedWrite(path:string,method:Method,body:Dict,operation:string){return unwrap(await change(path,method,body),operation);}
 const forget=(id:string)=>loaded.delete(id);
 async function load(kind:Kind,entityId:string):Promise<Result<{root:Raw;sections:Raw[];view:AuthorTest}>>{
  const result=await readRaw(route(kind,entityId));if(!result.ok)return result;try{const root=result.value;if(rawId(root)!==entityId)throw Error('Mismatched ID');let sections:Raw[]=[];
  if(kind==='test'){const refs=sortRows(root.sections,'sectionOrder');const all=await pool(refs,r=>readRaw(route('section',rawId(r))));if(!all.ok)return all;sections=all.value;if(sections.some((s,i)=>rawId(s)!==rawId(refs[i])||s.practiceTestId!==entityId))throw Error('Section ownership mismatch');}
  else if(kind==='section')sections=[root];return ok({root,sections,view:rootView(kind,root,sections)});}catch(e){return failure('invalid-response','Question Bank detail could not be mapped: '+safeError(e));}}
 async function managed():Promise<Result<ContentSummary[]>>{if(!admin())return denied();const result=await Promise.all(([['test','?includeDeleted=true'],['section','?placement=STANDALONE&includeDeleted=true'],['forum','']] as const).map(async([kind,query])=>{const r=await readPage(t,paths[kind]+query,obj);if(!r.ok)return r;return ok(r.value.map(raw=>({kind,raw})));}));for(const r of result)if(!r.ok)return r;
  const all=result.flatMap(r=>r.ok?r.value:[]);try{const base=all.map(({kind,raw})=>{const key=rawId(raw),status=rawStatus(raw),skill=({READING:'Reading',LISTENING:'Listening',WRITING:'Writing',SPEAKING:'Speaking'} as const)[str(raw.skill) as 'READING'];if(!skill)throw Error('Invalid skill');kindById.set(key,kind);const sectionNumbers=kind==='test'?Array.from({length:nat(raw.sectionCount)},(_,i)=>i+1):kind==='forum'?[nat(raw.part)]:typeof raw.sectionOrder==='number'?[nat(raw.sectionOrder)]:[];return{id:key,title:str(raw.title),skill,status,createdAt:date(raw.createdAt),updatedAt:date(raw.updatedAt),source:typeof raw.source==='string'?raw.source:undefined,coverRef:remote(raw.coverImageUrl),sectionNumbers,questionCount:typeof raw.questionCount==='number'?nat(raw.questionCount):undefined,authoringAvailable:status!=='Deleted',readingReady:status==='Published',apiBankKind:kind,apiBankEditMode:status==='Draft'?'FULL':status==='Archived'||kind==='forum'&&status==='Published'?'CONTENT_ONLY':'NONE'} satisfies ContentSummary;});
  // Totals for objective sets are not in list DTOs. Fetch real detail; unavailable totals remain unknown, not zero.
  const enriched=await pool(base,async row=>{if(row.apiBankKind==='forum'||row.status==='Deleted')return ok<ContentSummary>(row);const d=await readRaw(route(row.apiBankKind,row.id));if(!d.ok)return ok<ContentSummary>(row);const raw=d.value;return ok<ContentSummary>({...row,questionCount:typeof raw.totalUnits==='number'?nat(raw.totalUnits):undefined,apiBankEditMode:typeof raw.editMode==='string'?raw.editMode:row.apiBankEditMode,readingReady:raw.status==='ACTIVE'&&obj(raw.publishCheck).ready===true});},3);return enriched;
  }catch(e){return failure('invalid-response','Question Bank inventory could not be mapped: '+safeError(e));}}
 async function authoring(entityId:string):Promise<Result<AuthorTest>>{if(!admin())return denied();const k=kindById.get(entityId);if(!k)return failure('not-found','Reload Question Bank before opening this item.');const r=await load(k,entityId);if(!r.ok)return r;loaded.set(entityId,r.value);return ok(r.value.view);}
 async function media(reference:string|undefined,kind:'IMAGE'|'AUDIO',cache:Map<string,string>){if(!reference)return '';const url=remote(reference);if(url)return url;const known=cache.get(reference);if(known)return known;if(!uploads)throw Error('Media upload service unavailable.');const asset=await getLocalMedia(reference);if(!asset)throw Error('Media draft file is missing; attach it again.');const file=new File([asset.bytes],asset.name,{type:asset.mime.split(';')[0]});const uploaded=unwrap(await uploads.upload(kind,file),'MD-01 media upload');cache.set(reference,uploaded);return uploaded;}
 async function uploadAll(test:AuthorTest){const cache=new Map<string,string>();const cover=await media(test.coverRef,'IMAGE',cache);const sections:AuthorSection[]=[];for(const s of test.sections){const ref=await media(s.media_url,test.skill==='LISTENING'?'AUDIO':'IMAGE',cache);const gs:AuthorSection['question_groups']=[];for(const g of s.question_groups){const image=await media(g.image_ref,'IMAGE',cache);const qs:typeof g.questions=[];for(const q of g.questions){const audio=await media(q.apiExaminerAudioUrl,'AUDIO',cache);qs.push({...q,...(audio?{apiExaminerAudioUrl:audio}:{})});}gs.push({...g,image_ref:image||undefined,questions:qs});}sections.push({...s,media_url:ref,question_groups:gs});}return{...test,coverRef:cover||undefined,sections};}
 async function status(kind:Kind,entityId:string,target:'ACTIVE'|'INACTIVE'){return checkedWrite(`${route(kind,entityId)}/status`,'PUT',{status:target},`Set status ${target}`);}
 const getIssues=(r:Raw)=>{try{return records(obj(r.publishCheck).issues).map(x=>`${x.path??''}: ${x.message??x.code??''}`).join('; ');}catch{return '';}};
 // Keep server identifiers. Existing editors allow content changes, but never reconstruct an entire test with DELETE+POST.
 // Multi-call writes have no server transaction. Stop after first failure and report the persisted entity ID.
 // Draft-only structural edits. Plan all payloads before touching BE; resolve newly assigned IDs from returned parent details.
 async function editDraftStructure(k:Kind,base:{root:Raw;sections:Raw[];view:AuthorTest},test:AuthorTest,publish:boolean){
  const rid=test.id,original=base.view;
  if(test.apiVersion!==original.apiVersion||test.skill!==original.skill||test.standalonePart!==original.standalonePart)throw Error('The existing skill and section kind cannot change.');
  const fresh=unwrap(await load(k,rid),'Reload saved entity');
  if(!same(fresh.root,base.root)||!same(fresh.sections,base.sections))throw Error('The server version changed. Close and reopen the editor.');
  if(rawStatus(base.root)!=='Draft'||(k!=='forum'&&base.root.editMode!=='FULL'))throw Error('Structure can only change on an unlocked draft.');
  const ids=<T extends {id:string}>(rows:T[])=>rows.map(x=>x.id);
  const unique=(values:string[])=>{if(new Set(values).size!==values.length)throw Error('Duplicate editor identifiers.');};
  const sameSet=(a:string[],b:string[])=>same([...a].sort(),[...b].sort());
  const delta=(a:Dict,b:Dict,fields:string[]):Dict=>Object.fromEntries(fields.filter(f=>!same(a[f],b[f])).map(f=>[f,a[f]??null]));
  const resolved=new Map<string,string>();const serverId=(local:string)=>resolved.get(local)??local;
  type Work={label:string;run:()=>Promise<void>};const plan:Work[]=[];
  function step(label:string,path:string,method:Method,body?:Dict){if(body&&!Object.keys(body).length&&method==='PATCH')return;if(body&&!bodyLimit(body))throw Error(label+': payload exceeds 1 MB.');plan.push({label,run:async()=>{unwrap(await change(path,method,body),label);}});}
  function order(label:string,path:string,key:string,next:string[]){unique(next);plan.push({label,run:async()=>{const values=next.map(serverId);if(values.some(x=>!uuid.test(x)))throw Error('Unresolved server identifier');unwrap(await change(path,'PUT',{[key]:values}),label);}});}
  function create(label:string,path:string,body:Dict,local:string,parent:string,readChildren:(r:Raw)=>Raw[]){
   if(!bodyLimit(body))throw Error(label+': payload exceeds 1 MB.');
   plan.push({label,run:async()=>{const before=unwrap(await readRaw(parent),label+' read parent');const existing=new Set(readChildren(before).map(rawId));const after=unwrap(await change(path,'POST',body),label);if(rawId(after)!==rawId(before))throw Error(label+': mismatched parent response');const added=readChildren(after).map(rawId).filter(x=>!existing.has(x));if(added.length!==1)throw Error(label+': cannot identify the newly created child');resolved.set(local,added[0]);}});
  }
  if(!sameSet(ids(test.sections),ids(original.sections)))throw Error('Adding/removing whole sections of a saved test requires a separate placement workflow.');
  unique(ids(test.sections));
  if(k==='forum'){
   const dto=forumInput(test),previous=forumInput(original);
   step('Update task / part',route(k,rid),'PATCH',delta(dto.section,previous.section,['title','category','coverImageUrl']));
   const old=original.sections.flatMap(s=>s.question_groups.flatMap(g=>g.questions));const next=test.sections.flatMap(s=>s.question_groups.flatMap(g=>g.questions));unique(ids(next));
   const oldById=new Map(old.map((q,i)=>[q.id,previous.questions[i]]));
   for(const q of old)if(!next.some(n=>n.id===q.id))step('QB-36 delete question',`/admin/forum-questions/${q.id}`,'DELETE');
   for(const [i,q] of next.entries()){const prior=oldById.get(q.id);if(prior)step('QB-35 edit question',`/admin/forum-questions/${q.id}`,'PATCH',delta(dto.questions[i],prior,Object.keys(dto.questions[i])));else create('QB-34 add question',`${route(k,rid)}/questions`,dto.questions[i],q.id,route(k,rid),r=>records(r.questions));}
   if(!same(ids(old),ids(next)))order('QB-37 reorder questions',`${route(k,rid)}/question-order`,'questionIds',ids(next));
  }else{
   const skill=test.skill;if(skill!=='READING'&&skill!=='LISTENING')throw Error('Invalid skill');const td=testInput(test,pr12);
   if(k==='test'){const root:Dict={};if(test.title!==original.title)root.title=td.title;if(pr12&&test.source!==original.source)root.source=td.source??null;if(test.apiTopic!==original.apiTopic)root.topic=td.topic??null;step('Update test',route(k,rid),'PATCH',root);}
   if(test.coverRef!==original.coverRef)step('Update cover',`${route(k,rid)}/cover`,'PUT',{coverImageUrl:test.coverRef??null});
   const oldSection=new Map(original.sections.map((s,i)=>[s.id,{view:s,raw:base.sections[i]}]));
   const oldGroupIds=new Set(original.sections.flatMap(s=>ids(s.question_groups)));const oldQuestionIds=new Set(original.sections.flatMap(s=>s.question_groups.flatMap(g=>ids(g.questions))));
   for(const s of test.sections){const prior=oldSection.get(s.id)!;const old=prior.view,raw=prior.raw;
    if(raw.editMode!=='FULL')throw Error('Section is not structurally editable.');
    const dto=sectionInput(s,skill,pr12,k==='section'?test.title:s.apiTitle),prev=sectionInput(old,skill,pr12,k==='section'?original.title:old.apiTitle);
    step('Update section',route('section',s.id),'PATCH',delta(dto,prev,['title','contentText','audioUrl','transcript']));
    unique(ids(s.question_groups));
    const rawGroups=records(raw.groups),oldGroups=new Map(old.question_groups.map(g=>[g.id,g]));
    // A backend group with several multi-select prompts is projected as synthetic UI groups. Do not reinterpret or delete these IDs.
    if(old.question_groups.some(g=>!uuid.test(g.id))||rawGroups.length!==old.question_groups.length)throw Error('Compound multi-select groups require a dedicated structural editor. No changes were saved.');
    for(const g of old.question_groups)if(!s.question_groups.some(n=>n.id===g.id))step('QB-21 delete group',`/admin/question-groups/${g.id}`,'DELETE');
    for(const g of s.question_groups){const before=oldGroups.get(g.id),input=groupInput(g);
     if(!before){if(oldGroupIds.has(g.id))throw Error('Moving groups across sections is not supported.');create('QB-18 add group',`${route('section',s.id)}/groups`,input,g.id,route('section',s.id),r=>records(r.groups));continue;}
     const rg=rawGroups.find(x=>rawId(x)===g.id);if(!rg)throw Error('Saved group missing.');const prev=groupInput(before);if(input.questionType!==rg.questionType)throw Error('Changing the type of a saved group is not supported.');
     const gu=delta(input,prev,['instruction','content','imageUrl','sharedOptions']);
     if(gu.sharedOptions!==undefined){const oldKeys=records(obj(rg.sharedOptions).options).map(x=>x.key),newKeys=records(obj(gu.sharedOptions).options).map(x=>x.key);if(!same(oldKeys,newKeys))throw Error('Changing existing shared choice keys requires a separate draft group.');}
     const rawQuestions=sortRows(rg.questions,'questionOrder'),a=records(input.questions),b=records(prev.questions);
     const multi=input.questionType==='MULTIPLE_CHOICE_MULTIPLE';
     if(multi){if(rawQuestions.length!==1||a.length!==1||b.length!==1||!same(ids(g.questions),ids(before.questions)))throw Error('Changing multi-select mark count requires a new group.');step('Edit multi-select group',`/admin/question-groups/${g.id}`,'PATCH',gu);step('Edit multi-select question',`/admin/questions/${rawId(rawQuestions[0])}`,'PATCH',delta(a[0] as Dict,b[0] as Dict,['content','questionData','answerData','explanation']));continue;}
     if(a.length!==g.questions.length||b.length!==before.questions.length||!same(rawQuestions.map(rawId),ids(before.questions)))throw Error('Question identifiers could not be verified.');
     unique(ids(g.questions));const oldQ=new Map(before.questions.map((q,i)=>[q.id,b[i] as Dict]));
     // Existing gap markers and question counts are validated together by BE. Reject structural gap edits instead of sending an invalid intermediate state.
     if(input.questionType==='GAP_FILLING'&&!same(ids(g.questions),ids(before.questions)))throw Error('Changing the blank count of an existing group requires a new group; edit the whole group as a draft.');
     step('QB-19 edit group',`/admin/question-groups/${g.id}`,'PATCH',gu);
     for(const q of before.questions)if(!g.questions.some(n=>n.id===q.id))step('QB-24 delete question',`/admin/questions/${q.id}`,'DELETE');
     for(const [i,q] of g.questions.entries()){const old=oldQ.get(q.id);if(old)step('QB-23 edit question',`/admin/questions/${q.id}`,'PATCH',delta(a[i] as Dict,old,['content','questionData','answerData','explanation']));else{if(oldQuestionIds.has(q.id))throw Error('Moving questions across groups is not supported.');create('QB-22 add question',`/admin/question-groups/${g.id}/questions`,a[i] as Dict,q.id,route('section',s.id),r=>records(records(r.groups).find(x=>rawId(x)===g.id)?.questions));}}
     if(!same(ids(before.questions),ids(g.questions)))order('QB-20 reorder questions',`/admin/question-groups/${g.id}/question-order`,'questionIds',ids(g.questions));
    }
    if(!same(ids(old.question_groups),ids(s.question_groups)))order('QB-15 reorder groups',`${route('section',s.id)}/group-order`,'groupIds',ids(s.question_groups));
   }
   if(k==='test'&&!same(ids(original.sections),ids(test.sections)))order('QB-06 reorder sections',`${route(k,rid)}/section-order`,'sectionIds',ids(test.sections));
  }
  let label='save';try{for(const item of plan){label=item.label;await item.run();}if(publish){label='publish';await status(k,rid,'ACTIVE');}const saved=unwrap(await load(k,rid),'Read saved draft');loaded.set(rid,saved);return ok(saved.view);}catch(e){forget(rid);return incomplete(`${label} failed: ${safeError(e)}. Some requests may already be saved. Close and reopen ${rid}; inspect server state before retrying.`);}
 }

 async function editExisting(k:Kind,base:{root:Raw;sections:Raw[];view:AuthorTest},test:AuthorTest,publish:boolean){
  const structure=(x:AuthorTest)=>x.sections.map(s=>[s.id,s.question_groups.map(g=>[g.id,g.questions.map(q=>q.id)])]);if(!same(structure(test),structure(base.view)))return editDraftStructure(k,base,test,publish);
  const rid=test.id;const fresh=unwrap(await load(k,rid),'Reload saved entity');if(!same(fresh.root,base.root)||!same(fresh.sections,base.sections))throw Error('The server version changed. Close the editor and reopen before editing.');
  const original=base.view;if(test.apiVersion!==original.apiVersion||test.skill!==original.skill||test.standalonePart!==original.standalonePart||!same(test.sections.map(s=>s.id),original.sections.map(s=>s.id)))throw Error('Changing an existing test skill or section structure is not supported in this editor.');
  if(rawStatus(base.root)==='Published'&&k!=='forum')throw Error('Archive the published objective test before editing. Republish to update scores.');
  type Plan={path:string;method:'PATCH'|'PUT';body:Dict;label:string};const plan:Plan[]=[];const add=(path:string,method:'PATCH'|'PUT',body:Dict,label:string)=>{if(Object.keys(body).length)plan.push({path,method,body,label});};
  if(k==='forum'){
   const dto=forumInput(test),previous=forumInput(original);const update:Dict={};for(const key of ['title','category','coverImageUrl'])if(!same(dto.section[key],previous.section[key]))update[key]=dto.section[key];add(route(k,rid),'PATCH',update,'Update task / part');
   const old=original.sections.flatMap(s=>s.question_groups.flatMap(g=>g.questions));const next=test.sections.flatMap(s=>s.question_groups.flatMap(g=>g.questions));if(!same(old.map(q=>q.id),next.map(q=>q.id)))throw Error('Existing task question structure is locked in this editor. Create a new task for structural changes.');
   next.forEach((q,i)=>{const body:Dict={};for(const key of Object.keys(dto.questions[i]))if(!same(dto.questions[i][key],previous.questions[i][key]))body[key]=dto.questions[i][key];add(`/admin/forum-questions/${q.id}`,'PATCH',body,'Update forum question '+(i+1));});
  }else{
   const skill=test.skill;if(skill!=='READING'&&skill!=='LISTENING')throw Error('Invalid objective skill.');const td=testInput(test,pr12);const rootUpdate:Dict={};if(k==='test'&&test.title!==original.title)rootUpdate.title=td.title;if(k==='test'&&pr12&&test.source!==original.source)rootUpdate.source=td.source??null;if(k==='test'&&test.apiTopic!==original.apiTopic)rootUpdate.topic=td.topic??null;add(route(k,rid),'PATCH',rootUpdate,'Update title / source');if(test.coverRef!==original.coverRef)add(`${route(k,rid)}/cover`,'PUT',{coverImageUrl:test.coverRef??null},'Update cover');
   for(const [i,s] of test.sections.entries()){
    const old=original.sections[i],raw=base.sections[i];const dto=sectionInput(s,skill,pr12,k==='section'?test.title:s.apiTitle);const previous=sectionInput(old,skill,pr12,k==='section'?original.title:old.apiTitle);const updates:Dict={};for(const field of ['title','contentText','audioUrl','transcript'])if(!same(dto[field],previous[field]))updates[field]=dto[field]??null;add(route('section',s.id),'PATCH',updates,`Update section ${i+1}`);
    if(!same(s.question_groups.map(g=>g.id),old.question_groups.map(g=>g.id)))throw Error('Existing section group structure is locked in this editor.');
    for(const [j,g] of s.question_groups.entries()){
     const oldGroup=old.question_groups[j];if(g.question_type!==oldGroup.question_type||!same(g.questions.map(q=>q.id),oldGroup.questions.map(q=>q.id)))throw Error('Existing question structure is locked in this editor.');if(!uuid.test(g.id))throw Error('The server uses a compound group that cannot be edited safely here.');
     if(same(g,oldGroup))continue;
     const originalRaw=records(raw.groups).find(x=>rawId(x)===g.id);if(!originalRaw)throw Error('Original group not found.');const a=groupInput(g),b=groupInput(oldGroup);if(a.questionType!==originalRaw.questionType)throw Error('This question subtype cannot be saved without changing the server type.');
     const groupUpdates:Dict={};for(const field of ['instruction','content','imageUrl','sharedOptions'])if(!same(a[field],b[field]))groupUpdates[field]=a[field];
     if(groupUpdates.sharedOptions!==undefined){const existing=obj(originalRaw.sharedOptions);const incoming=obj(groupUpdates.sharedOptions);const oldKeys=records(existing.options).map(x=>x.key),newKeys=records(incoming.options).map(x=>x.key);if(!same(oldKeys,newKeys))throw Error('Changing shared choice keys requires a new draft group.');}
     add(`/admin/question-groups/${g.id}`,'PATCH',groupUpdates,`Update group ${j+1} / section ${i+1}`);
     const aq=records(a.questions),bq=records(b.questions),rawq=sortRows(originalRaw.questions,'questionOrder');if(aq.length!==rawq.length||bq.length!==rawq.length)throw Error('This grouped question format cannot be edited safely here.');
     aq.forEach((x,n)=>{const body:Dict={};for(const field of ['content','questionData','answerData','explanation'])if(!same(x[field],bq[n][field]))body[field]=x[field] as JsonValue;add(`/admin/questions/${rawId(rawq[n])}`,'PATCH',body,`Update question ${n+1} / group ${j+1}`);});
    }
   }
  }
  for(const step of plan){if(!bodyLimit(step.body))throw Error(`${step.label}: payload exceeds 1 MB.`);}let wrote=false;
  try{for(const step of plan){wrote=true;await checkedWrite(step.path,step.method,step.body,step.label);}if(publish&&rawStatus(base.root)!=='Published'){wrote=true;await status(k,rid,'ACTIVE');}const saved=unwrap(await load(k,rid),'Read saved entity');loaded.set(rid,saved);return ok(saved.view);}catch(e){forget(rid);const label=e instanceof Stop?e.operation:'save';return incomplete(`${label} failed: ${safeError(e)}. ${wrote?'One or more requests may already be saved. ':''}Close the editor, reload entity ${rid}, and check the actual server state before retrying.`);}
 }
 async function save(test:AuthorTest,publish:boolean):Promise<Result<AuthorTest>>{if(!admin())return denied();if(writeGuards.has(test.id))return incomplete(writeGuards.get(test.id)!);const issues=apiAuthorIssues(test,publish,pr12);if(issues.length)return failure('validation',issues.map(x=>x.message).join('; '));const existing=loaded.get(test.id);if(kindById.has(test.id)&&!existing)return incomplete('Reload this saved entity before editing.');
  let savedId:string|undefined;let creating=false;
  try{const data=await uploadAll(test);if(existing)return await editExisting(kindById.get(test.id)!,existing,data,publish);
   let kind:Kind;let root:Raw;
   if(data.skill==='WRITING'||data.skill==='SPEAKING'){
    kind='forum';const dto=forumInput(data);creating=true;root=unwrap(await change(paths.forum,'POST',dto.section),'Create task / part');savedId=rawId(root);kindById.set(savedId,kind);for(const question of dto.questions)await checkedWrite(`${route(kind,savedId)}/questions`,'POST',question,'Add task question');
   }else if(data.standalonePart!==undefined){kind='section';const dto={...sectionInput(data.sections[0],data.skill,pr12,data.title),skill:data.skill};if(!bodyLimit(dto))throw Error('Payload exceeds 1 MB.');creating=true;root=unwrap(await change(paths.section,'POST',dto),'Create section');savedId=rawId(root);kindById.set(savedId,kind);if(data.coverRef)await checkedWrite(`${route(kind,savedId)}/cover`,'PUT',{coverImageUrl:data.coverRef},'Attach cover');
   }else if(!pr12){kind='test';const dto=testInput(data,false);const sections=dto.sections as Dict[];if(sections.some(s=>!bodyLimit(s)))throw Error('A section exceeds the 1 MB request limit.');creating=true;root=unwrap(await change(paths.test,'POST',{title:dto.title,skill:dto.skill}),'Create draft test');savedId=rawId(root);kindById.set(savedId,kind);for(const section of sections){const sec=await checkedWrite(paths.section,'POST',{...section,skill:data.skill},'Create section');const sectionId=rawId(sec);await checkedWrite(`${route('section',sectionId)}/placement`,'PUT',{practiceTestId:savedId},`Attach section ${sectionId}`);}if(data.coverRef)await checkedWrite(`${route(kind,savedId)}/cover`,'PUT',{coverImageUrl:data.coverRef},'Attach cover');
   }else{kind='test';const body=testInput(data,pr12);if(!bodyLimit(body))throw Error('Payload exceeds 1 MB. Split this workbook.');const dry=unwrap(await change(`${paths.test}/import?dryRun=true`,'POST',body),'QB-38 validate');if(dry.valid!==true)throw Error('Server did not confirm valid import.');if(publish&&obj(dry.publishCheck).ready!==true)throw Error('Publication checks: '+getIssues(dry));creating=true;root=unwrap(await change(`${paths.test}/import`,'POST',body),'QB-38 create draft');savedId=rawId(root);kindById.set(savedId,kind);if(data.coverRef)await checkedWrite(`${route(kind,savedId)}/cover`,'PUT',{coverImageUrl:data.coverRef},'Attach cover');}
   if(!savedId||!validKind(kind))throw Error('Created entity could not be verified.');if(publish)await status(kind,savedId,'ACTIVE');const detail=unwrap(await load(kind,savedId),'Read new entity');loaded.set(savedId,detail);return ok(detail.view);
  }catch(e){const prefix=e instanceof Stop?`${e.operation}: `:'';if(creating){const knownRejected=!savedId&&e instanceof Stop&&e.result.error.status!==undefined&&e.result.error.status>=400&&e.result.error.status<500&&e.result.error.status!==429;if(!knownRejected){const msg=prefix+safeError(e)+`. ${savedId?`Draft ${savedId} may already exist.`:'Creation result is uncertain.'} Check Question Bank and reopen the saved item before retrying; duplicate creation is blocked for this editor.`;writeGuards.set(test.id,msg);return incomplete(msg);}}return e instanceof Stop?{ok:false,error:{...e.result.error,message:prefix+safeError(e)}}:failure('validation',safeError(e));}
 }
 async function lifecycle(entityId:string,action:'publish'|'archive'|'delete'|'restore'):Promise<Result<{id:string;message:string}>>{if(!admin())return denied();const k=kindById.get(entityId);if(!k)return failure('not-found','Reload Question Bank first.');try{let result:Result<unknown>;if(action==='publish'||action==='archive')result=await change(`${route(k,entityId)}/status`,'PUT',{status:action==='publish'?'ACTIVE':'INACTIVE'});else if(action==='restore'){if(k==='forum')return failure('unsupported','Forum section restore is not supported.');result=await request({path:`${route(k,entityId)}/restore`,method:'POST',decode:decode(obj)});}else result=await request({path:route(k,entityId),method:'DELETE',decode:noContent});if(!result.ok)return result;forget(entityId);return ok({id:entityId,message:action==='publish'?'Published. The server regrades eligible existing attempts when republishing.':action==='archive'?'Archived.':action==='restore'?'Restored.':'Deleted.'});}catch(e){return failure('invalid-state',safeError(e));}}
 return{managed,authoring,save,lifecycle};
}
