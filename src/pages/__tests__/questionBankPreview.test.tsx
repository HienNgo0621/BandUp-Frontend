import {render,screen} from '@testing-library/react';
import {expect,it} from 'vitest';
import {QuestionBankPreview} from '../../features/question-bank/QuestionBankPreview';
import {newTest,newGroup,reindex,syncBlanks} from '../../services/domain/questionAuthoring';
it('renders blanks as numbered placeholders and provides all three true/false/not given choices without exposing answer keys',()=>{
 const test=newTest('READING');test.title='Preview example';test.sections[0].context_content='A passage.\n\nAnother paragraph.';
 const blank=syncBlanks(newGroup('FILL_IN_BLANK'),'The answer is {{blank}}.');blank.instruction='Complete the sentence';blank.questions[0].correct_answers=['secret-answer'];
 const tf=newGroup('TRUE_FALSE_NG');tf.instruction='Choose the statement';tf.questions[0].question_text='A statement';tf.questions[0].correct_answers=['False'];
 test.sections[0].question_groups=[blank,tf];const {container}=render(<QuestionBankPreview test={reindex(test)}/>);
 expect(container.textContent).not.toContain('{{blank}}');expect(container.textContent).not.toContain('secret-answer');expect(container.querySelector('.qb-preview-blank')?.textContent).toContain('1');expect(screen.getAllByRole('radio')).toHaveLength(3);expect(screen.getByRole('radio',{name:/^Not Given$/})).toBeDisabled();
});
