import { describe,it,expect } from 'vitest';
import { newStandalonePart,newTest,newGroup,newQuestion,reindex,validateTest,toQuestionBank } from '../../domain/questionAuthoring';
import { readingSections, readingFilterMetadata } from '../practiceSession';
import { partPracticeOptions } from '../../domain/partPractice';

describe('Standalone authoring and listening segments',()=>{
  it('creates one numbered part for all four skills without requiring a full test',()=>{
    for(const skill of ['READING','LISTENING','WRITING','SPEAKING'] as const){
      const test=newStandalonePart(skill,2);
      test.title='Independent task';
      expect(test.sections).toHaveLength(1);
      expect(reindex(test).sections[0].part_number).toBe(2);
      expect(validateTest(test,false)).toEqual([]);
    }
    expect(newTest('LISTENING').sections).toHaveLength(4);
    expect(()=>newStandalonePart('WRITING',3)).toThrow();
  });
  it('publishes a single independent Listening Part with only its selected audio range',()=>{
    let t=newStandalonePart('LISTENING',3);
    t.title='Campus practice'; t.status='PUBLISHED';
    const s=t.sections[0];s.media_url='bandup-media:full-recording';
    const g=newGroup('MULTIPLE_CHOICE');g.instruction='Choose one.';g.questions=[{...newQuestion(),question_text:'What is the answer?',options:['A','B'],correct_answers:['A']}];s.question_groups=[g];
    t.partPractice={enabled:true,audioRanges:[{partId:s.id,start:120,end:200}]};
    t=reindex(t);
    expect(validateTest(t,true)).toEqual([]);
    const row=toQuestionBank(t,[],1,1);
    expect(partPracticeOptions(row)[0]).toMatchObject({partNumber:3,questionCount:1});
    const projected=readingSections(row);expect(projected.ok).toBe(true);
    if(projected.ok){expect(projected.value[0]).toMatchObject({audioStart:120,audioEnd:200});expect(readingFilterMetadata(projected.value).passages).toEqual(['Part 3']);expect(projected.value[0].groups[0].questions[0].answerKey).toBeUndefined();}
    t.partPractice!.audioRanges![0].end=119; expect(validateTest(t,true).some(issue=>issue.path==='Part practice')).toBe(true);
  });
});
