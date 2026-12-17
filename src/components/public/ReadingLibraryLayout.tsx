import {matchesPartFilter,type ObjectiveSkill} from '../../services/domain/objectivePractice';
import { useId, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { ReadingActivityCard } from './ReadingActivityCard';
import { Button } from '../ui/Button';
import type { ReadingCatalogItem } from '../../services/domain/contracts';
import '../../styles/reading-library.css';

interface Filters { search: string; passage: string; types: string[]; sources: string[] }
const initial: Filters = { search: '', passage: '', types: [], sources: [] };
const unique = (values: string[]) => [...new Set(values)].sort((a,b)=>a.localeCompare(b));
export function ReadingFilterOptions({ title, options, selected, onChange, message }: {
  title:string; options:{value:string;label:string}[]; selected:readonly string[];
  onChange?:(value:string,checked:boolean)=>void; message?:string;
}) {
  return <fieldset><legend>{title}</legend>
    <div className={options.length>4 ? 'reading-filter-options-scroll' : undefined}>
    {options.map(({value,label})=><label key={value}>
      <input type="checkbox" checked={selected.includes(value)} disabled={!onChange}
        onChange={event=>onChange?.(value,event.target.checked)}/><span>{label}</span>
    </label>)}
    </div>
    {message && <p>{message}</p>}
  </fieldset>;
}
export function ReadingLibraryFrame({ skill, headingAction, filters, children }: {
  skill: ObjectiveSkill; headingAction?: ReactNode; filters: ReactNode; children: (expanded: boolean) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  const filterId = useId();
  return <section className="reading-library reading-library-complete" aria-label={`${skill} library`}>
    <div className="reading-library-title"><h1>{skill} Practice</h1>{headingAction}</div>
    <div className="reading-library-shell" data-collapsed={!expanded}>
      <aside className="reading-filter-panel" aria-label={`${skill} filters`}>
        <div className="reading-filter-head">{expanded&&<h2><Icon name="sliders" size={16}/> Filters</h2>}<button type="button" className="reading-filter-toggle" aria-expanded={expanded} aria-controls={filterId} onClick={()=>setExpanded(value=>!value)} aria-label={expanded?'Collapse filters':'Expand filters'}><span aria-hidden="true" className={expanded?'':'reading-chevron-right'}><Icon name="chevron-left" size={18}/></span></button></div>
        <div id={filterId} hidden={!expanded} className="reading-filter-fields">{filters}</div>
      </aside>
      <div className="reading-library-results">{children(expanded)}</div>
    </div>
  </section>;
}

export function matchesReading(item: ReadingCatalogItem, filter: Filters) {
  const types = item.questionTypes ?? [];
  const query = filter.search.trim().toLowerCase();
  return `${item.title} ${item.source ?? ''} ${types.join(' ')}`.toLowerCase().includes(query)
    && matchesPartFilter(item,filter.passage)
    && (!filter.types.length || filter.types.some(type=>types.includes(type)))
    && (!filter.sources.length || (item.source !== undefined && filter.sources.includes(item.source)));
}
export function ReadingLibraryLayout({ items, action, selected = false, onShowAll, continuing, skill='Reading',initialQuestionType='',initialPart='' }: {
  initialQuestionType?:string;initialPart?:string;
  skill?:ObjectiveSkill; items: ReadingCatalogItem[]; action: (item: ReadingCatalogItem) => ReactNode;
  selected?: boolean; onShowAll?: () => void; continuing?: (item: ReadingCatalogItem) => boolean;
}) {
  const [filter,setFilter] = useState<Filters>(()=>({...initial,passage:initialPart,types:initialQuestionType?[initialQuestionType]:[]}));
  const types = unique(items.flatMap(i=>i.questionTypes ?? []));
  const passages = unique(items.flatMap(i=>i.passages ?? []));
  const sources = unique(items.flatMap(i=>i.source ? [i.source] : []));
  const filtered = items.filter(i=>matchesReading(i,filter));
  const active = !!filter.passage || !!filter.types.length || !!filter.sources.length;
  function toggle(key:'types'|'sources',value:string,checked:boolean) {
    setFilter(old=>({...old,[key]:checked?[...new Set([...old[key],value])]:old[key].filter(v=>v!==value)}));
  }
  return <ReadingLibraryFrame skill={skill} headingAction={selected&&onShowAll&&<Button variant="outline" onClick={onShowAll}>Show all activities</Button>} filters={<>
          <label className="reading-filter-search"><span className="sr-only">Find a reading activity</span><input className="inp" type="search" placeholder="Search activities" value={filter.search} onChange={e=>setFilter(v=>({...v,search:e.target.value}))}/></label>
          {passages.length>0&&<fieldset><legend>{skill==='Reading'?'Passage':'Part'}</legend><>{['',...(items.some(i=>(i.passages?.length??0)>1)?['Full test']:[]),...passages].map(p=><label key={p||'all'}><input type="radio" name="reading-passage" checked={filter.passage===p} onChange={()=>setFilter(v=>({...v,passage:p}))}/><span>{p||(skill==='Reading'?'All passages':'All parts')}</span></label>)}</></fieldset>}
          <ReadingFilterOptions title="Question type" options={types.map(value=>({value,label:value}))} selected={filter.types}
            onChange={(value,checked)=>toggle('types',value,checked)} message={types.length?undefined:'No question types available.'}/>
          <ReadingFilterOptions title="Source" options={sources.map(value=>({value,label:value}))} selected={filter.sources}
            onChange={(value,checked)=>toggle('sources',value,checked)} message={sources.length?undefined:'No sources available.'}/>
          {active&&<Button variant="outline" size="sm" onClick={()=>setFilter(v=>({...v,passage:'',types:[],sources:[]}))}>Reset filters</Button>}
      </>}>
      {expanded => <>
        <div className="reading-library-count"><span role="status">{filtered.length} {filtered.length===1?'activity':'activities'}</span>{!expanded&&(filter.search||active)&&<small>Filters applied</small>}</div>
        {filtered.length?<div className="reading-library-grid">{filtered.map(item=><ReadingActivityCard key={item.id} skill={skill} coverRef={item.coverRef} title={item.title} source={item.source} questionCount={item.questionCount} questionTypes={item.questionTypes} continuing={continuing?.(item)}>{action(item)}</ReadingActivityCard>)}</div>:<div className="reading-library-empty"><Icon name="book-open" size={26}/><p>{selected&&items.length===0?'This activity is unavailable. Select Show all activities.':items.length?`No matching ${skill.toLowerCase()} activities.`:`No ${skill.toLowerCase()} activities are available yet.`}</p>{items.length>0&&<small>Try a different keyword or filter.</small>}</div>}
      </>}
  </ReadingLibraryFrame>;
}
