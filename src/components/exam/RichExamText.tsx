import {createElement,useMemo,type ReactNode} from 'react';
import {safeHtml} from '../../services/domain/questionAuthoring';
import {ExamText} from './ExamRoomFrame';
export function RichExamText({id,html}:{id:string;html:string}){
 const content=useMemo(()=>{const doc=new DOMParser().parseFromString(safeHtml(html).replace(/\r?\n/g,'<br>'),'text/html');let i=0;const render=(node:Node):ReactNode=>{const key=String(i++);if(node.nodeType===3)return <ExamText key={key} id={`${id}:${key}`} text={node.textContent??''}/>;if(node.nodeType!==1)return null;const tag=(node as HTMLElement).tagName.toLowerCase();const kids=Array.from(node.childNodes).map(render);if(tag==='br')return <br key={key}/>;return createElement(['p','b','strong','i','em','u','h2','h3','h4','ul','ol','li'].includes(tag)?tag:'span',{key},kids);};return Array.from(doc.body.childNodes).map(render);},[id,html]);return <>{content}</>;
}
