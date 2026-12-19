import {describe,it,expect} from 'vitest';
import {practiceItems} from './practiceContent';
import {MOCK_TESTS_ENABLED} from './featureFlags';
describe('Preview content accuracy',()=>{
 it('reports the actual available preview question count and includes answerable item data',()=>{
  for(const skill of ['Reading','Listening'] as const)for(const item of practiceItems[skill]){
   expect(item.questions?.length).toBeGreaterThan(0);
   expect(item.meta).toBe(item.questions?.length+' preview questions');
   expect(skill==='Reading'?item.passages?.length:item.transcript?.trim().length).toBeGreaterThan(0);
   for(const q of item.questions??[]){expect(q.text.trim()).not.toBe('');expect(q.answer.trim()).not.toBe('');if(q.type==='choice')expect(q.options).toContain(q.answer);}
  }
 });
 it('keeps mock exam paused while retaining actual subjective prompts',()=>{
  expect(MOCK_TESTS_ENABLED).toBe(false);
  for(const item of practiceItems.Writing)expect(item.prompt?.trim()).toBeTruthy();
  for(const item of practiceItems.Speaking)expect(item.prompts?.every(q=>q.trim())&&item.prompts.length>0).toBe(true);
 });
});
