import {describe,it,expect} from 'vitest';
import {render,within,fireEvent} from '@testing-library/react';
import {newTest,newGroup,newQuestion,reindex,syncBlanks,validateTest,toQuestionBank,type AuthorType} from '../../domain/questionAuthoring';
import {readingSections} from '../practiceSession';
import {scoreObjective} from '../attemptWorkflow';
import {ReadingSplitPane} from '../../../pages/ReadingSplitPane';
import source from '../../../test/fixtures/prototypeObjectiveContent.json';
type Group={p:number;type:string;inst?:string;qs:(string|string[])[][]};
const types:Record<string,AuthorType>={tfng:'TRUE_FALSE_NG',yn:'YES_NO_NG',mcq:'MULTIPLE_CHOICE',fill:'FILL_IN_BLANK'};
describe('Reference prototype full-length objective content',()=>{
 it.each(['READING','LISTENING'] as const)('validates 40 numbered items and renders every question for %s without exposing keys',skill=>{
  const t=newTest(skill);t.title='Prototype content QA';
  const groups=(skill==='READING'?source.reading:source.listening) as Group[];
  t.sections.forEach((s,i)=>{
   s.context_content=skill==='READING'?source.passages[i].map(p=>p.join(' ')).join('\n\n'):source.contexts[i];
   // Only a test media identifier: source HTML does not provide verified playable audio.
   s.media_url=skill==='LISTENING'?'bandup-media:audio-'+i:'';
   s.question_groups=groups.filter(g=>g.p===i).map(g=>{
    let group=newGroup(types[g.type]);group.instruction=g.inst??'Answer the questions.';
    if(g.type==='fill')group=syncBlanks(group,g.qs.map(q=>String(q[0]).replace(/_+/,'{{blank}}')).join('\n'));
    group.questions=g.qs.map((q,i)=>{
     const options=g.type==='mcq'?q[1] as string[]:[];
     const raw=g.type==='mcq'?options[String(q[2]).charCodeAt(0)-65]:String(q[1]);
     return {...(group.questions[i]??newQuestion()),question_text:String(q[0]),options,correct_answers:raw.split('|').map(a=>a.trim())};
    });return group;
   });
  });
  const test=reindex(t);expect(validateTest(test,true)).toEqual([]);
  if(skill==='LISTENING')expect(validateTest({...test,sections:test.sections.map(s=>({...s,media_url:''}))},true).filter(e=>e.message==='Upload an audio file.')).toHaveLength(4);
  const stored=toQuestionBank({...test,status:'PUBLISHED'},[],1,1),view=readingSections(stored);
  expect(view.ok).toBe(true);if(!view.ok)throw Error(view.error.message);
  const parts=view.value.map(p=>p.groups.flatMap(g=>g.questions).length);
  expect(parts).toEqual(skill==='READING'?[13,13,14]:[10,10,10,10]);
  expect(view.value.flatMap(p=>p.groups.flatMap(g=>g.questions.map(q=>q.number)))).toEqual(Array.from({length:40},(_,i)=>i+1));
  expect(JSON.stringify(view.value)).not.toMatch(/answerKey|acceptedAnswers|correct_answers/);
  const page=render(<ReadingSplitPane skill={skill==='READING'?'Reading':'Listening'} sections={view.value} values={new Map()} disabled={false} onChange={()=>{}} actions={null}/>);
  try{
   for(let i=0;i<view.value.length;i++){
    fireEvent.click(within(page.container).getByRole('button',{name:'Part '+(i+1)}));
    const pane=within(page.container).getByRole('region',{name:'Answer questions'});
    for(const q of view.value[i].groups.flatMap(g=>g.questions))expect(within(pane).getByRole('button',{name:'Flag question '+q.number})).toBeInTheDocument();
   }
  }finally{page.unmount();}
  const questions=stored.sections!.flatMap(s=>s.groups.flatMap(g=>g.questions));
  const keys=test.sections.flatMap(s=>s.question_groups.flatMap(g=>g.questions.map(q=>q.correct_answers[0])));
  expect(scoreObjective(questions,questions.map((q,i)=>({questionId:q.id,value:keys[i],updatedAt:1})))).toMatchObject({ok:true,value:{correct:40,incorrect:0,unanswered:0}});
 });
});
