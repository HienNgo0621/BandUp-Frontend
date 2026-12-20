import type { AuthorTest } from './questionAuthoring';
/** One media asset, referenced by each section for compatibility with the existing player. */
export function fullListeningAudio(test:AuthorTest):{reference:string;conflict:boolean}{
 if(test.skill!=='LISTENING')return {reference:'',conflict:false};
 const refs=[...new Set(test.sections.map(s=>s.media_url).filter(Boolean))];
 return {reference:refs.length===1?refs[0]:'',conflict:refs.length>1};
}
export function setFullListeningAudio(test:AuthorTest,reference:string):AuthorTest{
 if(test.skill!=='LISTENING')return test;
 const previous=fullListeningAudio(test);
 const replaced=previous.conflict||previous.reference!==reference;
 return {...test,sections:test.sections.map(s=>({...s,media_url:reference})),...(replaced&&test.partPractice?{partPractice:{enabled:test.partPractice.enabled}}:{})};
}
