import {describe,expect,it} from 'vitest';
import {storedVolunteerTier,volunteerTierFromGrades} from '../../domain/volunteerAchievement';
const records=(n:number,teacherId='teacher-a')=>Array.from({length:n},(_,i)=>({id:'g'+i,teacherId,submissionId:'s'+i}));
describe('Teacher achievement policy',()=>{
 it('uses the saved label only for recognized achievements',()=>{expect(storedVolunteerTier('Teacher','Gold volunteer')).toBe('Gold');expect(storedVolunteerTier('Goldfish','Teacher / Volunteer')).toBeUndefined();});
 it.each([[0,undefined],[9,undefined],[10,'Bronze'],[24,'Bronze'],[25,'Silver'],[49,'Silver'],[50,'Gold'],[99,'Gold'],[100,'Platinum']] as const)('classifies %i distinct submissions',(n,tier)=>{expect(volunteerTierFromGrades(records(n),'teacher-a')).toBe(tier);});
 it('does not count duplicate reviews or other teachers',()=>{const own=records(9);expect(volunteerTierFromGrades([...own,{...own[0],id:'revision'},...records(100,'other')],'teacher-a')).toBeUndefined();});
});
