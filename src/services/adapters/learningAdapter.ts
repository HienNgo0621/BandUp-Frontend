import {failure} from '../domain/contracts';
import {parseTargets,targetKeys,type LearningTargets} from '../domain/learningTargets';
import type {HttpTransport} from '../http/httpTransport';
import {decode,obj} from './common';

export function mapTargets(v:unknown):LearningTargets {
 const x=obj(v),raw=obj(x.bands);
 const bands=Object.fromEntries(targetKeys.flatMap(key=>raw[key.toLowerCase()]==null?[]:[[key,raw[key.toLowerCase()]]]));
 const parsed=parseTargets({bands,examDate:x.examDate??''});
 if(!parsed)throw Error('Invalid targets');
 return parsed;
}
export function mapTargetsOutput(input:LearningTargets){
 const value=parseTargets(input);
 if(!value)throw Error('Invalid targets');
 return {bands:Object.fromEntries(targetKeys.map(k=>[k.toLowerCase(),value.bands[k]??null])),examDate:value.examDate||null};
}
export function learningAdapter(t:HttpTransport){
 return {
  targets:()=>t.request({path:'/users/me/learning-targets',decode:decode(mapTargets)}),
  saveTargets:(value:LearningTargets)=>{
   try{return t.request({path:'/users/me/learning-targets',method:'PUT',body:mapTargetsOutput(value),decode:decode(mapTargets)});}
   catch{return Promise.resolve(failure('validation','Enter valid target bands and exam date.'));}
  },
 };
}
