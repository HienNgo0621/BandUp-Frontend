import {expect,it} from 'vitest';
import {newTest,newGroup,reindex,syncBlanks,validateTest,toQuestionBank,isAuthorTest,typesFor} from '../../domain/questionAuthoring';
import {emptyRow,validateRows,rowsToTest} from '../../../features/question-bank/excelImport';
import {readingSections} from '../practiceSession';
import {scoreObjective} from '../attemptWorkflow';
it('uses one shared bank in authoring and exposes only display data in Reading',()=>{
 const t=newTest('READING');t.title='Structured reading';const g=newGroup('MATCHING_HEADINGS');g.instruction='Match the headings.';g.shared_options=['i. Gardens','ii. Trains','iii. Shops'];g.questions[0].question_text='Paragraph A';g.questions[0].correct_answers=['i. Gardens'];g.questions[0].explanation='private explanation';t.sections[0].context_content='A paragraph.';t.sections[0].question_groups=[g];const data=reindex(t);expect(isAuthorTest(data)).toBe(true);expect(validateTest(data,false)).toEqual([]);const published=toQuestionBank({...data,status:'PUBLISHED'},[],1,1);published.sections=published.sections!.slice(0,1);const r=readingSections(published);expect(r.ok).toBe(true);if(!r.ok)throw Error('Expected session');expect(r.value[0].groups[0].layout).toBe('match');expect(r.value[0].groups[0].choiceBank).toEqual(g.shared_options);expect(JSON.stringify(r.value)).not.toMatch(/answerKey|acceptedAnswers|private explanation|correct_answers|authoring/);const q=published.sections![0].groups[0].questions[0];expect(scoreObjective([q],[{questionId:q.id,value:'i. Gardens',updatedAt:1}])).toMatchObject({ok:true,value:{correct:1}});
});
it('imports shared options once and rejects conflicting choice lists',()=>{
 const first={...emptyRow(),Part:'1',Group_Instruction:'Which paragraph?',Question_Type:'MATCHING_INFORMATION',Question_Number:'1',Question_Text:'A garden',Options:'A;B;C',Correct_Answers:'A'};
 const second={...first,Question_Number:'2',Question_Text:'A train',Options:'',Correct_Answers:'B'};expect(validateRows([first,second],'READING')).toEqual([]);const t=rowsToTest([first,second],newTest('READING'));expect(t.sections[0].question_groups[0].shared_options).toEqual(['A','B','C']);expect(t.sections[0].question_groups[0].questions[1].options).toEqual([]);expect(validateRows([first,{...second,Options:'A;B;D'}],'READING').some(x=>x.column==='Options')).toBe(true);
});
it('uses the same blank parser for sentence, table, flow chart and word bank groups',()=>{
 for(const type of ['SENTENCE_COMPLETION','TABLE_COMPLETION','FLOW_CHART_WORD_BANK','WORD_BANK_COMPLETION'] as const){const g=syncBlanks(newGroup(type),'{{blank}}\n{{blank}}');expect(g.questions).toHaveLength(2);expect(syncBlanks(g,'{{blank}}\n{{blank}}\n{{blank}}').questions[0].id).toBe(g.questions[0].id);}
 expect(typesFor('READING')).toContain('MATCHING_HEADINGS');expect(typesFor('LISTENING')).not.toContain('MATCHING_HEADINGS');expect(typesFor('WRITING')).toEqual(['ESSAY']);
});
