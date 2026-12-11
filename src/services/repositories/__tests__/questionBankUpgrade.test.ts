import {expect,it} from 'vitest';
import {newTest,newGroup,reindex,syncBlanks,validateTest,isAuthorTest,toQuestionBank,typesFor} from '../../domain/questionAuthoring';
import {emptyRow,validateRows,rowsToTest} from '../../../features/question-bank/excelImport';
import {readingSections} from '../practiceSession';
import {scoreObjective} from '../attemptWorkflow';
it('imports multi-select with one mark per row, scores choices once and never leaks keys',()=>{
 const a={...emptyRow(),Part:'1',Group_Instruction:'Choose TWO.',Question_Type:'MULTIPLE_CHOICE_MULTI',Question_Number:'1',Question_Text:'Which two?',Options:'A;B;C;D',Correct_Answers:'A;B',Context_Content:'A passage.'};
 const b={...a,Question_Number:'2',Options:'',Correct_Answers:'B;A'};
 expect(validateRows([a,b],'READING')).toEqual([]);expect(validateRows([a,{...b,Correct_Answers:'A;C'}],'READING').length).toBeGreaterThan(0);
 const t=rowsToTest([a,b],newTest('READING'));t.title='Multi';const set=toQuestionBank({...t,status:'PUBLISHED'},[],1,1);set.sections=set.sections!.slice(0,1);
 const q=set.sections[0].groups[0].questions;const answers=(v:string,w:string)=>[{questionId:q[0].id,value:v,updatedAt:1},{questionId:q[1].id,value:w,updatedAt:1}];
 expect(scoreObjective(q,answers('B','A'))).toMatchObject({ok:true,value:{correct:2}});
 expect(scoreObjective(q,answers('A','A'))).toMatchObject({ok:true,value:{correct:1,incorrect:1}});
 const view=readingSections(set);expect(view.ok).toBe(true);expect(JSON.stringify(view)).not.toMatch(/answerKey|acceptedAnswers|multiChoiceGroup/);
});
it('accepts optional group images and keeps old section shape',()=>{
 const t=newTest('READING');t.title='Diagram';t.sections[0].context_content='A passage.';const g=syncBlanks(newGroup('DIAGRAM_LABEL_COMPLETION'),'1: {{blank}}');g.instruction='Label it.';g.questions[0].correct_answers=['tank'];t.sections[0].question_groups=[g];
 expect(validateTest(reindex(t),true).some(x=>x.message.includes('illustration'))).toBe(true);
 g.image_ref='bandup-media:test';expect(isAuthorTest(t)).toBe(true);expect(validateTest(reindex(t),false)).toEqual([]);
 const set=toQuestionBank({...reindex(t),status:'PUBLISHED'},[],1,1);set.sections=set.sections!.slice(0,1);expect(readingSections(set)).toMatchObject({ok:true,value:[{groups:[{imageRef:'bandup-media:test'}]}]});
 expect(typesFor('LISTENING')).toContain('MAP_LABELLING');expect(typesFor('READING')).not.toContain('MAP_LABELLING');expect(typesFor('WRITING')).toEqual(['ESSAY']);
});
