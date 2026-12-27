import type { QuestionBankSet } from '../../types/question-bank';
import {isPartPracticeConfig,validatePartPractice,type PartPracticeConfig} from './partPractice';
import type { QuestionType } from '../../types/practice';
export const SKILLS = ['LISTENING','READING','WRITING','SPEAKING'] as const;
export const TYPES = ['MULTIPLE_CHOICE','FILL_IN_BLANK','TRUE_FALSE_NG','MATCHING','ESSAY','SPEAKING_PROMPT','YES_NO_NG','SHORT_ANSWER','MATCHING_INFORMATION','MATCHING_HEADINGS','MATCHING_FEATURES','MATCHING_SENTENCE_ENDINGS','SENTENCE_COMPLETION','SUMMARY_COMPLETION','NOTE_COMPLETION','FORM_COMPLETION','TABLE_COMPLETION','FLOW_CHART_COMPLETION','WORD_BANK_COMPLETION','FLOW_CHART_WORD_BANK','MULTIPLE_CHOICE_MULTI','DIAGRAM_LABEL_COMPLETION','PLAN_LABELLING','MAP_LABELLING','DIAGRAM_LABELLING','IMAGE_LABEL_MATCHING'] as const;
export const LEVELS = ['Easy','Medium','Hard'] as const;
export type AuthorSkill = typeof SKILLS[number];
export type AuthorType = typeof TYPES[number];
export type Difficulty = typeof LEVELS[number];
export interface AuthorQuestion { id:string; question_number:number; question_text:string; options:string[]; correct_answers:string[]; explanation:string; audio_timestamp:number|null; difficulty:Difficulty|''; apiExaminerAudioUrl?:string; apiTimeLimitSeconds?:number }
export interface AuthorGroup { id:string; instruction:string; question_type:AuthorType; group_content:string; questions:AuthorQuestion[]; shared_options?:string[]; image_ref?:string; apiAllowReuse?:boolean }
export interface AuthorSection { id:string; part_number:number; context_content:string; media_url:string; transcript:string; sample_answer:string; question_groups:AuthorGroup[]; apiTitle?:string }
export interface AuthorTest { id:string; title:string; source:string; skill:AuthorSkill; status:'DRAFT'|'PUBLISHED'; standalonePart?:number; partPractice?:PartPracticeConfig; coverRef?:string; sections:AuthorSection[]; apiCategory?:string; apiTopic?:string; apiBankKind?:'test'|'section'|'forum'; apiState?:'Published'|'Draft'|'Archived'|'Deleted'|'unknown'; apiVersion?:string; apiBankEditMode?:string }
export interface AuthorAudit { actorId:string; at:number; action:'create'|'update'|'publish' }
export interface AuthoringRecord { test:AuthorTest; audit:AuthorAudit[] }
export interface AuthorIssue { path:string; message:string }
export const partCount=(s:AuthorSkill)=>s==='LISTENING'?4:s==='WRITING'?2:3;
export const authorTypeLabel=(t:AuthorType)=>t==='MULTIPLE_CHOICE_MULTI'?'Multiple Choice (multiple answers)':t==='TRUE_FALSE_NG'?'True / False / Not Given':t==='YES_NO_NG'?'Yes / No / Not Given':t==='MATCHING'?'Matching (individual options)':t==='FLOW_CHART_WORD_BANK'?'Flow-chart Completion (word bank)':t==='WORD_BANK_COMPLETION'?'Summary Completion (word bank)':t==='FILL_IN_BLANK'?'Fill in the Blank':t.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const isImageType=(t:AuthorType)=>['DIAGRAM_LABEL_COMPLETION','PLAN_LABELLING','MAP_LABELLING','DIAGRAM_LABELLING','IMAGE_LABEL_MATCHING'].includes(t);
export const isMultiType=(t:AuthorType)=>t==='MULTIPLE_CHOICE_MULTI';
export const isGapType=(t:AuthorType)=>["FILL_IN_BLANK", "SENTENCE_COMPLETION", "SUMMARY_COMPLETION", "NOTE_COMPLETION", "FORM_COMPLETION", "TABLE_COMPLETION", "FLOW_CHART_COMPLETION", "WORD_BANK_COMPLETION", "FLOW_CHART_WORD_BANK", "DIAGRAM_LABEL_COMPLETION", "PLAN_LABELLING", "MAP_LABELLING", "DIAGRAM_LABELLING"].includes(t);
export const isBankType=(t:AuthorType)=>t==='WORD_BANK_COMPLETION'||t==='FLOW_CHART_WORD_BANK';
export const isSharedType=(t:AuthorType)=>isBankType(t)||isMultiType(t)||t==='IMAGE_LABEL_MATCHING'||["MATCHING_INFORMATION", "MATCHING_HEADINGS", "MATCHING_FEATURES", "MATCHING_SENTENCE_ENDINGS"].includes(t);
export const isFixedType=(t:AuthorType)=>t==='TRUE_FALSE_NG'||t==='YES_NO_NG';
export const fixedAnswers=(t:AuthorType)=>t==='YES_NO_NG'?['Yes','No','Not Given']:['True','False','Not Given'];
export const effectiveOptions=(g:AuthorGroup,q:AuthorQuestion)=>isSharedType(g.question_type)?g.shared_options??[]:q.options;
export const layoutFor=(t:AuthorType):import('../../types/practice').QuestionLayout|undefined=>isMultiType(t)?'multi':t==='MATCHING_INFORMATION'?'matrix':isSharedType(t)&&!isBankType(t)?'match':t==='FLOW_CHART_WORD_BANK'?'flow-bank':t==='WORD_BANK_COMPLETION'?'bank':t==='FLOW_CHART_COMPLETION'?'flow':t==='TABLE_COMPLETION'?'table':isGapType(t)?'inline':undefined;
export const typesFor=(s:AuthorSkill):readonly AuthorType[]=>s==='WRITING'?['ESSAY']:s==='SPEAKING'?['SPEAKING_PROMPT']:s==='LISTENING'?['MULTIPLE_CHOICE','MATCHING','MATCHING_FEATURES','SHORT_ANSWER','FILL_IN_BLANK','SENTENCE_COMPLETION','SUMMARY_COMPLETION','NOTE_COMPLETION','FORM_COMPLETION','TABLE_COMPLETION','FLOW_CHART_COMPLETION','WORD_BANK_COMPLETION','FLOW_CHART_WORD_BANK','MULTIPLE_CHOICE_MULTI','PLAN_LABELLING','MAP_LABELLING','DIAGRAM_LABELLING','IMAGE_LABEL_MATCHING']:['MULTIPLE_CHOICE','TRUE_FALSE_NG','YES_NO_NG','MATCHING','SHORT_ANSWER','MATCHING_INFORMATION','MATCHING_HEADINGS','MATCHING_FEATURES','MATCHING_SENTENCE_ENDINGS','FILL_IN_BLANK','SENTENCE_COMPLETION','SUMMARY_COMPLETION','NOTE_COMPLETION','FORM_COMPLETION','TABLE_COMPLETION','FLOW_CHART_COMPLETION','WORD_BANK_COMPLETION','FLOW_CHART_WORD_BANK','MULTIPLE_CHOICE_MULTI','DIAGRAM_LABEL_COMPLETION','IMAGE_LABEL_MATCHING'];
const uid=()=>crypto.randomUUID();
export const newQuestion=():AuthorQuestion=>({id:uid(),question_number:0,question_text:'',options:[],correct_answers:[],explanation:'',audio_timestamp:null,difficulty:''});
export const newGroup=(type:AuthorType):AuthorGroup=>({id:uid(),instruction:'',question_type:type,group_content:'',questions:isGapType(type)?[]:[newQuestion()],...(isSharedType(type)?{shared_options:[]}:{} )});
export const newTest=(skill:AuthorSkill='READING'):AuthorTest=>({id:uid(),title:'',source:'',skill,status:'DRAFT',sections:Array.from({length:partCount(skill)},(_,i)=>({id:uid(),part_number:i+1,context_content:'',media_url:'',transcript:'',sample_answer:'',question_groups:[]}))});
export function newStandalonePart(skill:AuthorSkill='READING',part=1):AuthorTest {const t=newTest(skill);if(!Number.isInteger(part)||part<1||part>partCount(skill))throw Error('Invalid part number');return {...t,standalonePart:part,sections:[t.sections[part-1]],partPractice:{enabled:true}};}
export const countQuestions=(t:AuthorTest)=>t.sections.reduce((n,s)=>n+s.question_groups.reduce((m,g)=>m+g.questions.length,0),0);
export function reindex(t:AuthorTest):AuthorTest {let n=0;return {...t,sections:t.sections.map((s,i)=>({...s,part_number:t.standalonePart??i+1,question_groups:s.question_groups.map(g=>({...g,questions:g.questions.map(q=>({...q,question_number:++n}))}))}))};}
export const normalizeBlanks=(s:string)=>s.replace(/\{\{\s*blank\s*\}\}/gi,'{{blank}}');
export const blankCount=(s:string)=>(normalizeBlanks(s).match(/\{\{blank\}\}/g)??[]).length;
// Stable question IDs and answers are retained by blank position. The UI asks before shrinking.
export function syncBlanks(g:AuthorGroup,content:string):AuthorGroup {content=normalizeBlanks(content);const n=blankCount(content);if(n>40)throw Error('A group may contain at most 40 blanks.');return {...g,group_content:content,questions:Array.from({length:n},(_,i)=>g.questions[i]??newQuestion())};}
// Deliberately limited rich-text dialect: tags without attributes only. No script, URLs,
// event handlers or inline styles are interpreted. Other markup remains literal text.
const escape=(s:string)=>s.replace(/&(?!(?:amp|lt|gt|quot|nbsp|#39);)/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const tag=/^<\/?(?:p|b|strong|i|em|u|ul|ol|li|h2|h3|h4|br)\s*\/?>$/i;
export function safeHtml(s:string):string {return s.split(/(<[^>]*>)/g).map(v=>tag.test(v)?v.toLowerCase():escape(v)).join('');}
export function plainText(s:string):string {return s.replace(/<\/?(?:p|li|h2|h3|h4|ul|ol)\s*>|<br\s*\/?>/gi,'\n').replace(/<\/?(?:b|strong|i|em|u)\s*>/gi,'').replace(/&(?:amp|lt|gt|quot|nbsp|#39);/g,x=>(({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&nbsp;':' ','&#39;':"'"} as Record<string,string>)[x]??x)).trim();}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const str=(v:unknown,max=50000):v is string=>typeof v==='string'&&v.length<=max;
const identifier=(v:unknown):v is string=>str(v,100)&&v.length>0;
const list=(v:unknown,max:number,check:(x:unknown)=>boolean):v is unknown[]=>Array.isArray(v)&&v.length<=max&&v.every(check);
const choice=<T extends string>(v:unknown,values:readonly T[]):v is T=>typeof v==='string'&&values.some(x=>x===v);
const num=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const question=(v:unknown)=>obj(v)&&exact(v,['id','question_number','question_text','options','correct_answers','explanation','audio_timestamp','difficulty'])&&identifier(v.id)&&num(v.question_number,0,500)&&Number.isInteger(v.question_number)&&str(v.question_text,10000)&&list(v.options,30,x=>str(x,2000))&&list(v.correct_answers,30,x=>str(x,2000))&&str(v.explanation)&&(v.audio_timestamp===null||num(v.audio_timestamp,0,86400))&&choice(v.difficulty,['',...LEVELS]);
const group=(v:unknown)=>obj(v)&&exact(v,['id','instruction','question_type','group_content','questions',...(v.shared_options===undefined?[]:['shared_options']),...(v.image_ref===undefined?[]:['image_ref'])])&&(v.image_ref===undefined||(str(v.image_ref,300)&&/^bandup-media:[\w-]{1,100}$/.test(v.image_ref)))&&(v.shared_options===undefined||list(v.shared_options,30,x=>str(x,2000)))&&identifier(v.id)&&str(v.instruction,10000)&&choice(v.question_type,TYPES)&&str(v.group_content)&&list(v.questions,100,question);
const section=(v:unknown)=>obj(v)&&exact(v,['id','part_number','context_content','media_url','transcript','sample_answer','question_groups'])&&identifier(v.id)&&num(v.part_number,1,4)&&Number.isInteger(v.part_number)&&str(v.context_content)&&str(v.media_url,300)&&(!v.media_url||/^bandup-media:[\w-]{1,100}$/.test(v.media_url))&&str(v.transcript)&&str(v.sample_answer)&&list(v.question_groups,40,group);
export function isAuthorTest(v:unknown):v is AuthorTest {return obj(v)&&exact(v,['id','title','source','skill','status','sections',...(v.standalonePart===undefined?[]:['standalonePart']),...(v.partPractice===undefined?[]:['partPractice']),...(v.coverRef===undefined?[]:['coverRef'])])&&(v.partPractice===undefined||isPartPracticeConfig(v.partPractice))&&(v.coverRef===undefined||typeof v.coverRef==='string'&&/^bandup-media:[\w-]{1,100}$/.test(v.coverRef))&&(v.standalonePart===undefined||(num(v.standalonePart,1,4)&&Number.isInteger(v.standalonePart)))&&identifier(v.id)&&str(v.title,300)&&str(v.source,300)&&choice(v.skill,SKILLS)&&choice(v.status,['DRAFT','PUBLISHED'])&&list(v.sections,4,section)&&JSON.stringify(v).length<=400000;}
export function isAuthoringRecord(v:unknown):v is AuthoringRecord {return obj(v)&&exact(v,['test','audit'])&&isAuthorTest(v.test)&&list(v.audit,2000,a=>obj(a)&&exact(a,['actorId','at','action'])&&identifier(a.actorId)&&num(a.at,0,Number.MAX_SAFE_INTEGER)&&choice(a.action,['create','update','publish']));}
const normalized=(s:string)=>s.trim().toLowerCase();
export function validateTest(t:AuthorTest,publish:boolean):AuthorIssue[]{
 const errors:AuthorIssue[]=[];const add=(path:string,message:string)=>errors.push({path,message});
 if(!isAuthorTest(t))return [{path:'test',message:'Invalid or oversized test data.'}];
 if(!t.title.trim())add('title','Enter a title.');
 if(publish){const issue=validatePartPractice(t);if(issue)add('Part practice',issue);}
 if(t.standalonePart!==undefined&&t.standalonePart>partCount(t.skill))add('sections','Part number is not valid for this skill.');
 if(t.sections.length!==(t.standalonePart===undefined?partCount(t.skill):1))add('sections','Incorrect number of parts.');
 const ids=new Set<string>([t.id]);let n=0;
 const unique=(id:string,p:string)=>{if(ids.has(id))add(p,'Duplicate ID.');ids.add(id);};
 t.sections.forEach((s,i)=>{const p=`Part ${t.standalonePart??i+1}`;unique(s.id,p);if(s.part_number!==(t.standalonePart??i+1))add(p,'Invalid part number.');
 if(publish&&t.skill!=='LISTENING'&&!plainText(s.context_content))add(p,'Context is required.');
 if(publish&&t.skill==='LISTENING'&&!s.media_url)add(p,'Upload an audio file.');
 if(publish&&t.skill==='WRITING'&&s.part_number===1&&!s.media_url)add(p,'Upload the Academic Task 1 chart or diagram.');
 if(publish&&!s.question_groups.length)add(p,'Add at least one question group.');
 if(t.skill!=='LISTENING'&&s.transcript)add(p,'Transcript is only available for Listening.');
 if((t.skill==='READING'||t.skill==='SPEAKING')&&s.media_url)add(p,'Media is not supported for this skill in this editor.');
 s.question_groups.forEach((g,j)=>{const gp=`${p} / Group ${j+1}`;unique(g.id,gp);if(!typesFor(t.skill).includes(g.question_type))add(gp,'Question type does not match skill.');
 if(publish&&!plainText(g.instruction))add(gp,'Enter instructions.');
 if(publish&&!g.questions.length)add(gp,'Add questions.');
 if(publish&&isImageType(g.question_type)&&!g.image_ref)add(gp,'Upload a group illustration.');
 if(g.image_ref&&!isImageType(g.question_type))add(gp,'Illustration is only supported for image labelling groups.');
 if(publish&&isMultiType(g.question_type)){const n=g.questions.length;const keys=g.questions[0]?.correct_answers.map(normalized).sort().join('\u0000');if(n<2||n>10||g.questions.some(q=>q.question_text.trim()!==g.questions[0]?.question_text.trim()||q.correct_answers.length!==n||q.correct_answers.map(normalized).sort().join('\u0000')!==keys))add(gp,'Multi-select needs 2–10 numbered marks and the same full answer set on every row.');}
 if(publish&&g.question_type==='MATCHING_HEADINGS'&&new Set(g.questions.map(q=>normalized(q.correct_answers[0]??''))).size!==g.questions.length)add(gp,'Each heading may be used once.');
 if(isGapType(g.question_type)&&blankCount(g.group_content)!==g.questions.length)add(gp,'Blank count and question count differ.');
 if(publish&&g.question_type==='TABLE_COMPLETION'){const rows=plainText(g.group_content).split(/\n/).filter(x=>x.trim());const width=rows[0]?.split('|').length??0;if(width<2||rows.some(r=>r.split('|').length!==width)||rows[0]?.includes('{{blank}}'))add(gp,'Use equal-width pipe-separated rows and a header without blanks.');}
 g.questions.forEach(q=>{const qp=`Question ${++n}`;unique(q.id,qp);if(q.question_number!==n)add(qp,'Question numbering is not continuous.');
 if(q.audio_timestamp!==null&&t.skill!=='LISTENING')add(qp,'Audio timestamp is only valid for Listening.');
 if(!publish)return;
 if(!isGapType(g.question_type)&&!q.question_text.trim())add(qp,'Enter question text.');
 const objective=g.question_type!=='ESSAY'&&g.question_type!=='SPEAKING_PROMPT';
 const answers=q.correct_answers.map(normalized);const options=effectiveOptions(g,q).map(normalized);
 if(objective&&(!answers.length||answers.some(a=>!a||a.includes('|'))||new Set(answers).size!==answers.length))add(qp,'Enter unique, nonempty accepted answers (no pipe separator).');
 if(g.question_type==='MULTIPLE_CHOICE'||g.question_type==='MATCHING'||isSharedType(g.question_type)){if(options.length<2||options.some(a=>!a)||new Set(options).size!==options.length||(isMultiType(g.question_type)?answers.length!==g.questions.length:answers.length!==1)||!answers.every(a=>options.includes(a)))add(qp,'Provide distinct options and exactly one correct option.');}
 else if(isFixedType(g.question_type)){if(answers.length!==1||!fixedAnswers(g.question_type).map(normalized).includes(answers[0]))add(qp,'Choose one of the displayed answers.');}
 else if(!objective&&(q.correct_answers.length||q.options.length))add(qp,'Subjective tasks do not have objective answer keys.');
 });});});
 if(publish&&(t.skill==='LISTENING'||t.skill==='READING')&&t.standalonePart===undefined&&n!==40)add('test','A full Listening/Reading test must contain exactly 40 questions.');
 if(publish&&t.skill==='WRITING'&&t.sections.some(s=>s.question_groups.flatMap(g=>g.questions).length!==1))add('test','Writing requires one prompt per task.');
 return errors;
}
const skillName={LISTENING:'Listening',READING:'Reading',WRITING:'Writing',SPEAKING:'Speaking'} as const;
const groupType:Record<AuthorType,QuestionType>={MULTIPLE_CHOICE:'Multiple Choice',FILL_IN_BLANK:'Note Completion',TRUE_FALSE_NG:'True / False / Not Given',MATCHING:'Matching Information',ESSAY:'Other',SPEAKING_PROMPT:'Other',YES_NO_NG:'Yes / No / Not Given',SHORT_ANSWER:'Short Answer',MATCHING_INFORMATION:'Matching Information',MATCHING_HEADINGS:'Matching Headings',MATCHING_FEATURES:'Matching Features',MATCHING_SENTENCE_ENDINGS:'Matching Sentence Endings',SENTENCE_COMPLETION:'Sentence Completion',SUMMARY_COMPLETION:'Summary Completion',NOTE_COMPLETION:'Note Completion',FORM_COMPLETION:'Form Completion',TABLE_COMPLETION:'Table Completion',FLOW_CHART_COMPLETION:'Flow-chart Completion',WORD_BANK_COMPLETION:'Summary Completion',FLOW_CHART_WORD_BANK:'Flow-chart Completion',MULTIPLE_CHOICE_MULTI:'Multiple Choice',DIAGRAM_LABEL_COMPLETION:'Diagram Label Completion',PLAN_LABELLING:'Plan Labelling',MAP_LABELLING:'Map Labelling',DIAGRAM_LABELLING:'Diagram Labelling',IMAGE_LABEL_MATCHING:'Image Label Matching'};
// Authoring is private; only question content and choices are projected into sessions.
export function toQuestionBank(t:AuthorTest,audit:AuthorAudit[],createdAt:number,updatedAt:number):QuestionBankSet {
 return {id:t.id,title:t.title.trim(),source:t.source.trim(),skill:skillName[t.skill],status:t.status==='PUBLISHED'?'Published':'Draft',questionCount:countQuestions(t),createdAt,updatedAt,authoring:{test:t,audit},...(t.status==='PUBLISHED'?{sections:t.sections.map(s=>({id:s.id,title:`${t.skill==='WRITING'?'Task':t.skill==='READING'?'Passage':'Part'} ${s.part_number}`,content:plainText(s.context_content),...(s.context_content!==plainText(s.context_content)?{contentHtml:s.context_content}:{}),groups:s.question_groups.map(g=>({id:g.id,type:groupType[g.question_type],startQuestionNumber:g.questions[0]?.question_number??1,instruction:plainText(g.instruction),...(g.instruction!==plainText(g.instruction)?{instructionHtml:g.instruction}:{}),content:plainText(normalizeBlanks(g.group_content)),...(layoutFor(g.question_type)?{layout:layoutFor(g.question_type)!}:{}),...(g.image_ref?{imageRef:g.image_ref}:{}),...(isSharedType(g.question_type)?{choiceBank:[...(g.shared_options??[])]}:{}),questions:g.questions.map(q=>({id:q.id,number:q.question_number,...(isMultiType(g.question_type)?{multiChoiceGroup:g.id}:{}),prompt:isGapType(g.question_type)?`Answer ${q.question_number}`:q.question_text,...(g.question_type==='MULTIPLE_CHOICE'||g.question_type==='MATCHING'||isSharedType(g.question_type)?{options:[...effectiveOptions(g,q)]}:{}),...(q.correct_answers.length?{answerKey:q.correct_answers[0],acceptedAnswers:q.correct_answers.slice(1)}:{}),explanation:plainText(q.explanation)}))}))}))}:{})};
}
