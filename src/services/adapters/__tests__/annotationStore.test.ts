// @vitest-environment jsdom
import {describe,it,expect,afterEach} from 'vitest';
import {toServerMark,fromServerMark,writeExamMarks,draftAnnotations,clearExamMarks,type LocalExamMark} from '../annotationStore';
const sectionId='00000000-0000-4000-8000-000000000002';
const mark:LocalExamMark={id:1,sectionId,key:`passage:${sectionId}:1`,start:2,end:6,quote:'text',kind:'highlight',note:''};
afterEach(()=>{clearExamMarks('test-owner','test-attempt');clearExamMarks('other-owner','test-attempt');});
describe('API annotation draft mapping',()=>{
 it('round-trips stable block offsets and distinguishes note/highlight',()=>{const h=toServerMark(mark)!;expect(h.type).toBe('HIGHLIGHT');expect(h.anchor.startOffset).toBe(2);expect(fromServerMark({...h,id:'a',createdAt:'2026-12-20T00:00:00Z'},1)).toEqual(mark);const note=toServerMark({...mark,kind:'note',note:'Remember this'})!;expect(note).toMatchObject({type:'NOTE',content:'Remember this',sectionId});});
 it('rejects invalid anchor offsets and unknown keys',()=>{expect(toServerMark({...mark,end:50})).toBeUndefined();expect(toServerMark({...mark,key:'x"bad'})).toBeUndefined();});
 it('stores notes per account/attempt without leaking another user\'s draft',()=>{expect(writeExamMarks('test-owner','test-attempt',[mark])).toBe(true);expect(draftAnnotations('test-owner','test-attempt')).toHaveLength(1);expect(draftAnnotations('other-owner','test-attempt')).toEqual([]);clearExamMarks('test-owner','test-attempt');expect(draftAnnotations('test-owner','test-attempt')).toEqual([]);});
});
