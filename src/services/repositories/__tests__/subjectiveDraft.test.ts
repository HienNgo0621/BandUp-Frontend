import {describe,it,expect} from 'vitest';
import {readSubjectiveDraft,saveSubjectiveDraft,clearSubjectiveDraft} from '../../domain/subjectiveDraft';
import type {SubjectivePart} from '../../domain/subjectivePractice';
const item:SubjectivePart={id:'draft-test',title:'Writing',skill:'Writing',part:'Task 1',questions:[{id:'q',prompt:'Prompt'}]};
describe('Subjective draft persistence',()=>{
 it('restores only the same owner and immutable prompt, removes submitted draft',()=>{
  const data={text:{q:'My answer'},audio:{},flagged:['q'],current:0,visibility:'ONLY_ME' as const,elapsed:42};
  expect(saveSubjectiveDraft('owner-a',item,data)).toBe(true);
  expect(readSubjectiveDraft('owner-a',item)).toMatchObject(data);
  expect(readSubjectiveDraft('owner-b',item)).toBeNull();
  expect(readSubjectiveDraft('owner-a',{...item,questions:[{id:'q',prompt:'Changed prompt'}]})).toBeNull();
  clearSubjectiveDraft('owner-a',item);expect(readSubjectiveDraft('owner-a',item)).toBeNull();
 });
});
