import {failure} from '../domain/contracts';
import type {HttpTransport} from '../http/httpTransport';
import {decode,id,obj,readPage,str,uuid} from './common';
export type PlacementChoice={id:string;title:string;skill:string;status:string;parentId:string|null;parentTitle:string|null;parentStatus:string|null};
function section(v:unknown):PlacementChoice{const x=obj(v),p=x.practiceTest==null?null:obj(x.practiceTest);return {id:id(x.id),title:str(x.title),skill:str(x.skill),status:str(x.status),parentId:p?id(p.id):null,parentTitle:p?str(p.title):null,parentStatus:p?str(p.status):null};}
export function placementAdapter(t:HttpTransport){
 return {
  sections:()=>readPage(t,'/admin/practice-sections?placement=ALL',section),
  tests:()=>readPage(t,'/admin/practice-tests?status=DRAFT',v=>{const x=obj(v);return{id:id(x.id),title:str(x.title),skill:str(x.skill)};}),
  move:(sectionId:string,practiceTestId:string|null)=>!uuid.test(sectionId)||practiceTestId!==null&&!uuid.test(practiceTestId)?Promise.resolve(failure('validation','Invalid section or test.')):t.request({path:'/admin/practice-sections/'+sectionId+'/placement',method:'PUT',body:{practiceTestId},decode:decode(v=>id(obj(v).id))})
 };
}
