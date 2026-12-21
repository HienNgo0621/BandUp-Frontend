import {isAttemptAnnotation,type AttemptAnnotationInput,type AttemptAnnotation} from '../domain/practiceAttempt';
export type LocalExamMark={id:number;key:string;sectionId:string;start:number;end:number;quote:string;kind:'highlight'|'note';note:string};
const keyPattern=/^[\w:-]+$/;
const pathFor=(key:string)=>`//span[@data-bandup-annotation-key="${key}"]/span[1]/text()[1]`;
const scope=(uid:string,attempt:string)=>`bandup:api:annotation-draft:v1:${JSON.stringify([uid,attempt])}`;
export function toServerMark(item:LocalExamMark):AttemptAnnotationInput|undefined{
 if(!keyPattern.test(item.key)||!Number.isSafeInteger(item.start)||!Number.isSafeInteger(item.end)||item.start<0||item.end<=item.start||item.quote.length!==item.end-item.start)return;
 // Each ExamText is a stable immutable source block. The path targets its single, unmarked text node; offsets are relative to that source, not to the transient <mark> elements.
 const path=pathFor(item.key),base={sectionId:item.sectionId,selectedText:item.quote,anchor:{startXPath:path,endXPath:path,startOffset:item.start,endOffset:item.end}};
 const value:AttemptAnnotationInput=item.kind==='note'?{...base,type:'NOTE',content:item.note}:{...base,type:'HIGHLIGHT'};
 return isAttemptAnnotation(value)?value:undefined;
}
export function fromServerMark(mark:AttemptAnnotation,id:number):LocalExamMark|undefined{
 const match=/^\/\/span\[@data-bandup-annotation-key="([\w:-]+)"\]\/span\[1\]\/text\(\)\[1\]$/.exec(mark.anchor.startXPath);
 if(!match||mark.anchor.startXPath!==mark.anchor.endXPath)return;
 const local:LocalExamMark={id,key:match[1],sectionId:mark.sectionId,start:mark.anchor.startOffset,end:mark.anchor.endOffset,quote:mark.selectedText,kind:mark.type==='NOTE'?'note':'highlight',note:mark.type==='NOTE'?mark.content:''};return toServerMark(local)?local:undefined;
}
export function readExamMarks(uid:string,attempt:string):LocalExamMark[]{try{const raw:unknown=JSON.parse(localStorage.getItem(scope(uid,attempt))??'[]');if(!Array.isArray(raw))return [];return raw.filter((m):m is LocalExamMark=>!!m&&typeof m==='object'&&Number.isSafeInteger(m.id)&&typeof m.key==='string'&&typeof m.sectionId==='string'&&typeof m.quote==='string'&&typeof m.note==='string'&&['highlight','note'].includes(m.kind)&&Number.isSafeInteger(m.start)&&Number.isSafeInteger(m.end)&&m.start>=0&&m.end>m.start);}catch{return [];}}
export function writeExamMarks(uid:string,attempt:string,marks:LocalExamMark[]){try{localStorage.setItem(scope(uid,attempt),JSON.stringify(marks));return true;}catch{return false;}}
export function clearExamMarks(uid:string,attempt:string){try{localStorage.removeItem(scope(uid,attempt));}catch{/* No data write to BE */}}
export function draftAnnotations(uid:string,attempt:string):AttemptAnnotationInput[]{return readExamMarks(uid,attempt).flatMap(m=>{const v=toServerMark(m);if(v)return [v];if(m.kind==='note'&&!m.note.trim())return [];throw Error('Invalid annotation. Check the notes panel before submitting.');});}
