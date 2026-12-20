import {useEffect,useRef,useState} from 'react';
import {useLocation} from 'react-router-dom';

// Shared with CSS. Only filter surfaces qualify, never exam controls or modal forms.
const FILTERS='.bu-feed-filter,.reading-filter-panel,.bu-history-filter,.qb-inventory-filters,.bu-note-filter,.bu-queue-filters,.bu-feed-sort,.practice-filter-panel,.workspace-filter,.bu-moderation-filter,.bu-help-search,.help-search,.help-categories,.ds-history-tabs,.bu-note-editor,.bu-people-filter,.lib-wrap aside.fa,.bu-quality-filter,.bu-history-search-head';
function scrollHost(main:HTMLElement):HTMLElement|null{
 for(let el:HTMLElement|null=main;el&&el!==document.body&&el!==document.documentElement;el=el.parentElement){
  if(/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight+1)return el;
 }
 return null;
}
export function FilterBackToTop({mainId}:{mainId:string}){
 const {pathname,search}=useLocation();const [visible,setVisible]=useState(false);const host=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  const main=document.getElementById(mainId);if(!main){setVisible(false);return;}
  let frame=0;
  const update=()=>{host.current=scrollHost(main);const hasFilter=Array.from(main.querySelectorAll<HTMLElement>(FILTERS)).some(el=>!el.closest('[hidden],.exam-frame,.exam-options,.modal-backdrop')&&el.getClientRects().length>0);const top=host.current?.scrollTop??window.scrollY;setVisible(hasFilter&&top>160);};
  const schedule=()=>{if(frame)return;frame=window.requestAnimationFrame(()=>{frame=0;update();});};
  update();const observer=new MutationObserver(schedule);observer.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style']});
  const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):null;resize?.observe(main);if(main.firstElementChild)resize?.observe(main.firstElementChild);
  window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule);
  return()=>{observer.disconnect();resize?.disconnect();window.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);if(frame)window.cancelAnimationFrame(frame);host.current=null;};
 },[mainId,pathname,search]);
 if(!visible)return null;
 return <button type="button" className="bu-filter-back-to-top" aria-label="Back to top" title="Back to top" onClick={()=>{const behavior=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';if(host.current)host.current.scrollTo({top:0,behavior});else window.scrollTo({top:0,behavior});}}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>;
}
