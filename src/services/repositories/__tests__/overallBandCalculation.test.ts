import {describe,it,expect} from 'vitest';
import {calculateOverallBand,rubricBandFromFields} from '../../domain/overallBand';
import {createMockRepositoryAccess} from '../revisionAccess';
import {createRepositoryFixture} from '../mockFixtures';
import {repositoryHarness} from '../../../test/repositoryHarness';
import type {Principal} from '../../domain/contracts';

describe('Calculated estimated band',()=>{
 it('rounds the four equally weighted criteria to the nearest half band',()=>{
  expect(calculateOverallBand([7,8.5,7.5,7.5])).toBe(7.5);
  expect(calculateOverallBand([6,6.5,6.5,6])).toBe(6.5);
  expect(calculateOverallBand([6.5,7,7,6.5])).toBe(7);
  expect(calculateOverallBand([0,0,0,0])).toBe(0);
  expect(calculateOverallBand([9,9,9,9])).toBe(9);
 });
 it('does not treat missing or invalid criterion scores as zero',()=>{
  expect(rubricBandFromFields(['7','7','7',''])).toBe('');
  expect(rubricBandFromFields(['0','0','0','0'])).toBe('0.0');
  expect(calculateOverallBand([7,7,7])).toBeNull();
  expect(calculateOverallBand([7,7,7,9.5])).toBeNull();
  expect(calculateOverallBand([7,7,7,7.1])).toBeNull();
 });
 it('derives the stored score on create, Forum edit and History edit, even when the caller sends a different overall',async()=>{
  const h=repositoryHarness(createRepositoryFixture());let principal:Principal|null={userId:'fixture:student:a',role:'student'};
  const r=createMockRepositoryAccess({storage:h.storage,resolvePrincipal:()=>principal,enableMutationWorkflows:true}).repositories;
  const created=await r.forum.create!({title:'Band calculation',body:'Essay for assessment.',skill:'Writing',tags:[],visibility:'PUBLIC'},{expectedRevision:0,operationId:'overall-create'});
  if(!created.ok)throw Error(created.error.message);
  principal={userId:'fixture:teacher:a',role:'teacher'};
  const postId=created.value.value.id;
  const grade=await r.grading.gradePractice!(postId,{bandScore:9,rubricScores:[7,8.5,7.5,7.5],feedback:'First assessment.'},{expectedRevision:created.value.revision,operationId:'overall-grade'});
  if(!grade.ok)throw Error(grade.error.message);
  expect(grade.value.value.bandScore).toBe(7.5);
  const edited=await r.grading.gradePractice!(postId,{editExisting:true,bandScore:9,rubricScores:[6,6,6.5,6.5],feedback:'Revised assessment.'},{expectedRevision:grade.value.revision,operationId:'overall-edit'});
  if(!edited.ok)throw Error(edited.error.message);
  expect(edited.value.value.bandScore).toBe(6.5);
  const history=await r.grading.reviseOwnGrade!(grade.value.value.id,{bandScore:1,rubricScores:[8,8,8,8],feedback:'Final assessment.'},{expectedRevision:edited.value.revision,operationId:'overall-history-edit'});
  if(!history.ok)throw Error(history.error.message);
  expect(history.value.value.bandScore).toBe(8);
  expect(h.persisted().grading.find(g=>g.id===grade.value.value.id)?.bandScore).toBe(8);
 });
});
