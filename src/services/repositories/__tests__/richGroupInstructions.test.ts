import {expect,it} from 'vitest';
import {newTest,newGroup,reindex,toQuestionBank,validateTest,safeHtml} from '../../domain/questionAuthoring';
import {readingSections} from '../practiceSession';
it('preserves rich group instructions without exposing answer keys',()=>{
 const t=newTest('READING');t.title='Formatted instructions';const s=t.sections[0];s.context_content='Sample passage';const g=newGroup('MULTIPLE_CHOICE');g.instruction='Choose <b>ONE</b> <i>answer</i>.';g.questions[0].question_text='Choose A';g.questions[0].options=['A','B'];g.questions[0].correct_answers=['A'];s.question_groups=[g];const set=toQuestionBank({...reindex(t),status:'PUBLISHED'},[],1,1);set.sections=set.sections!.slice(0,1);const view=readingSections(set);expect(view.ok).toBe(true);if(!view.ok)throw Error('Invalid practice data');const group=view.value[0].groups[0];expect(group.instruction).toBe('Choose ONE answer.');expect(group.instructionHtml).toBe(g.instruction);expect(JSON.stringify(view)).not.toMatch(/answerKey|correct_answers|acceptedAnswers/);expect(safeHtml('<img src=x onerror=alert(1)><b>OK</b>')).toBe('&lt;img src=x onerror=alert(1)&gt;<b>OK</b>');
 g.instruction='<b></b>';expect(validateTest(reindex(t),true).some(x=>x.message==='Enter instructions.')).toBe(true);
});
