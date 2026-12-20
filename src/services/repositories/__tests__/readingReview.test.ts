import { describe, expect, it } from 'vitest';
import type {ReadingReviewSnapshot} from '../../../types/exam';
import {buildReadingReview} from '../readingReview';
import {createRepositoryFixture} from '../mockFixtures';
import {createMockRepositoryAccess} from '../revisionAccess';
import {repositoryHarness} from '../../../test/repositoryHarness';
import {readingSession} from '../practiceSession';
import type {Principal} from '../../domain/contracts';
const snapshot:ReadingReviewSnapshot={title:'Captured reading',sections:[{id:'p1',title:'Passage 1',content:'Beans and carrots grow here.',groups:[{id:'g',type:'Multiple Choice',startQuestionNumber:1,layout:'multi',questions:[{id:'q1',number:1,prompt:'Choose two',options:['Beans','Carrots','Rice'],answerKey:'Beans',acceptedAnswers:['Carrots'],multiChoiceGroup:'g',explanation:'Beans and carrots.'},{id:'q2',number:2,prompt:'Choose two',options:['Beans','Carrots','Rice'],answerKey:'Beans',acceptedAnswers:['Carrots'],multiChoiceGroup:'g'},{id:'q3',number:3,prompt:'Name a crop',answerKey:'Beans'}]}]}]};
const answers=[{questionId:'q1',value:'Beans',updatedAt:1},{questionId:'q2',value:'Beans',updatedAt:1}];
describe('captured reading review',()=>{
 it('matches canonical duplicate mark scoring and preserves original content',()=>{const r=buildReadingReview(snapshot,answers,{score:1,correct:1,incorrect:1,unanswered:1},'captured');expect(r?.sections[0].groups[0].questions.map(q=>q.status)).toEqual(['correct','incorrect','unanswered']);expect(r?.sections[0].groups[0].questions[0].accepted).toEqual(['Beans','Carrots']);expect(r?.sections[0].groups[0].questions[0].explanation).toBe('Beans and carrots.');expect(r?.sections[0].content).toBe('Beans and carrots grow here.');});
 it('does not invent details for inconsistent saved scores or unknown answers',()=>{expect(buildReadingReview(snapshot,answers,{score:2,correct:2,incorrect:0,unanswered:1},'captured')).toBeUndefined();expect(buildReadingReview(snapshot,[...answers,{questionId:'foreign',value:'A',updatedAt:1}],{score:1,correct:1,incorrect:1,unanswered:1},'captured')).toBeUndefined();});
 it('keeps an unanswered zero score',()=>{expect(buildReadingReview(snapshot,[],{score:0,correct:0,incorrect:0,unanswered:3},'captured')?.sections[0].groups[0].questions.every(q=>q.status==='unanswered')).toBe(true);});
});

it('captures review atomically, hides it before submission, denies a foreign reader, and preserves old results during retake',async()=>{
 const f=createRepositoryFixture();const set=f.questionBank[0];const first=set.sections![0];first.title='Passage 1';first.content='Read the supplied text.';first.groups[0].questions[0].explanation='Original explanation.';delete f.attempts[0].remainingSeconds;
 const h=repositoryHarness(f);let principal:Principal={userId:'fixture:student:a',role:'student'};
 const access=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableAttemptWorkflows:true});const repo=access.repositories.attempts;
 const a='fixture:attempt:a';const initial=await repo.session(a);expect(initial.ok).toBe(true);expect(JSON.stringify(initial)).not.toMatch(/answerKey|acceptedAnswers|Original explanation|readingReviewSnapshot/);
 expect((await repo.saveAnswers(a,[{questionId:'fixture:question',value:'synthetic answer',updatedAt:10}],{expectedRevision:0,operationId:'review-save'})).ok).toBe(true);
 const submit=await repo.submit(a,{expectedRevision:1,operationId:'review-submit'});expect(submit.ok).toBe(true);expect(JSON.stringify(submit)).not.toContain('readingReviewSnapshot');
 const saved=h.persisted();expect(saved.attempts[0].readingReviewSnapshot?.title).toBe(set.title);expect(saved.practiceHistory.filter(x=>x.id==='attempt-result:'+a)).toHaveLength(1);
 const result=await repo.session(a);expect(result).toMatchObject({ok:true,value:{review:{origin:'captured'}}});expect(JSON.stringify(result)).toContain('Original explanation.');
 const historical=JSON.parse(JSON.stringify(saved)) as typeof saved;historical.questionBank[0].status='Archived';historical.questionBank[0].sections![0].groups[0].questions[0].explanation='Changed explanation.';
 const review=readingSession(historical,historical.attempts[0]);expect(JSON.stringify(review)).toContain('Original explanation.');expect(JSON.stringify(review)).not.toContain('Changed explanation.');
 principal={userId:'fixture:student:b',role:'student'};expect(await repo.session(a)).toMatchObject({ok:false,error:{code:'not-found'}});
 principal={userId:'fixture:student:a',role:'student'};const next=await repo.start(set.id,{expectedRevision:2,operationId:'review-retake'});expect(next.ok).toBe(true);if(!next.ok)throw Error('Retake should start');expect(next.value.value.id).not.toBe(a);expect(h.persisted().attempts.find(x=>x.id===a)).toEqual(saved.attempts[0]);
});
