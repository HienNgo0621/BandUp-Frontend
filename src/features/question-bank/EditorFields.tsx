import {CompactSelect} from '../../components/ui/CompactSelect';
import {useRef,useLayoutEffect,type ReactNode} from 'react';
import {safeHtml} from '../../services/domain/questionAuthoring';
import './rich-editor.css';
export function Field({name,children,required=false}:{name:string;children:ReactNode;required?:boolean}){return <label className="qb-field"><span>{name}{required&&<span className="bu-required" title="Required for publication"> *</span>}</span>{children}</label>}
// The persisted dialect is a small allowlist; browser markup and pasted HTML are never trusted.
function serialize(node:Node):string {
 if(node.nodeType===Node.TEXT_NODE)return (node.textContent??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 if(!(node instanceof HTMLElement))return '';
 const tag=node.tagName.toLowerCase();const body=Array.from(node.childNodes).map(serialize).join('');
 if(tag==='br')return '<br>';if(tag==='div')return `<p>${body}</p>`;
 if(['b','strong','i','em','u','p','h2','h3','h4','ul','ol','li'].includes(tag))return `<${tag}>${body}</${tag}>`;
 if(tag==='span'){let content=body;const style=node.style;if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)content=`<b>${content}</b>`;if(style.fontStyle==='italic')content=`<i>${content}</i>`;if(style.textDecorationLine.includes('underline')||style.textDecoration.includes('underline'))content=`<u>${content}</u>`;return content;}return body;
}
function richPlaceholder(name:string,blank:boolean){
 if(name==='Group content')return blank?'Enter group content and insert blanks where answers belong':'Enter the shared question content';
 if(name==='Group instructions')return 'Enter instructions for this question group';
 if(name==='Context content')return 'Enter the passage, task prompt or context';
 if(name==='Transcript')return 'Enter the listening transcript';
 if(name==='Explanation')return 'Explain the answer or provide examiner guidance';
 return 'Enter content here';
}
export function Rich({name,value,change,blank=false,maxLength=50000,required=false}:{name:string;value:string;change:(v:string)=>void;blank?:boolean;maxLength?:number;required?:boolean}){
 const area=useRef<HTMLDivElement>(null);const last=useRef<string|null>(null);const selection=useRef<Range|null>(null);
 const remember=()=>{const s=window.getSelection();if(s?.rangeCount&&area.current?.contains(s.anchorNode)&&area.current.contains(s.focusNode))selection.current=s.getRangeAt(0).cloneRange();};
 useLayoutEffect(()=>{const a=area.current;if(!a||last.current===value)return;a.innerHTML=safeHtml(value).replace(/\r?\n/g,'<br>');last.current=value;selection.current=null;},[value]);
 useLayoutEffect(()=>{const a=area.current;if(a){const locked=!!a.closest('fieldset:disabled');a.contentEditable=locked?'false':'true';a.setAttribute('aria-readonly',String(locked));}});
 function emit(){const a=area.current;if(!a||a.closest('fieldset:disabled'))return;const next=Array.from(a.childNodes).map(serialize).join('');if(next.length>maxLength){a.innerHTML=safeHtml(value);last.current=value;return;}last.current=next;change(next);remember();}
 function cmd(command:string,arg?:string){const a=area.current;if(!a||a.closest('fieldset:disabled'))return;a.focus();const s=window.getSelection();if(selection.current&&a.contains(selection.current.startContainer)&&a.contains(selection.current.endContainer)){s?.removeAllRanges();s?.addRange(selection.current);}document.execCommand('styleWithCSS',false,'false');document.execCommand(command,false,arg);emit();}
 return <div className="qb-rich bu-rich-live"><span className="bu-rich-label">{name}{required&&<span className="bu-required" title="Required for publication"> *</span>}</span><div className="qb-rich-tools" aria-label={`${name} formatting`} onMouseDown={e=>{if((e.target as HTMLElement).closest('button'))e.preventDefault();}}><button type="button" onClick={()=>cmd('bold')} aria-label="Bold"><b>B</b></button><button type="button" onClick={()=>cmd('italic')} aria-label="Italic"><i>I</i></button><button type="button" onClick={()=>cmd('underline')} aria-label="Underline"><u>U</u></button><label className="bu-font-size" title="Font size"><span aria-hidden="true">A↕</span><CompactSelect aria-label={`${name} font size`} defaultValue="p" onFocus={remember} onChange={e=>cmd('formatBlock',e.target.value)}><option value="p">16 px</option><option value="h4">18 px</option><option value="h3">20 px</option><option value="h2">24 px</option></CompactSelect></label>{blank&&<button type="button" onClick={()=>cmd('insertText','{{blank}}')}>+ Blank</button>}</div><div ref={area} role="textbox" aria-multiline="true" aria-label={name} aria-placeholder={richPlaceholder(name,blank)} data-placeholder={richPlaceholder(name,blank)} className="bu-rich-area" contentEditable suppressContentEditableWarning onInput={emit} onMouseUp={remember} onKeyUp={remember} onBlur={remember} onPaste={e=>{e.preventDefault();cmd('insertText',e.clipboardData.getData('text/plain'));}} onDrop={e=>e.preventDefault()}/></div>;
}
