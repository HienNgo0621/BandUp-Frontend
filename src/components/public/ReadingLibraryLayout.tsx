import { useId, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { ReadingActivityCard } from './ReadingActivityCard';
import { Button } from '../ui/Button';
import type { ReadingCatalogItem } from '../../services/domain/contracts';
import '../../styles/reading-library.css';

interface Filters { search: string; passage: string; types: string[]; sources: string[] }
const initial: Filters = { search: '', passage: '', types: [], sources: [] };
const unique = (values: string[]) => [...new Set(values)].sort((a,b)=>a.localeCompare(b));
export function matchesReading(item: ReadingCatalogItem, filter: Filters) {
  const types = item.questionTypes ?? [];
  const passages = item.passages ?? [];
  const query = filter.search.trim().toLowerCase();
  return `${item.title} ${item.source ?? ''} ${types.join(' ')}`.toLowerCase().includes(query)
    && (!filter.passage || passages.includes(filter.passage))
    && (!filter.types.length || filter.types.some(type=>types.includes(type)))
    && (!filter.sources.length || (item.source !== undefined && filter.sources.includes(item.source)));
}
export function ReadingLibraryLayout({ items, action, selected = false, onShowAll, continuing }: {
  items: ReadingCatalogItem[]; action: (item: ReadingCatalogItem) => ReactNode;
  selected?: boolean; onShowAll?: () => void; continuing?: (item: ReadingCatalogItem) => boolean;
}) {
  const [filter,setFilter] = useState<Filters>(initial);
  const [expanded,setExpanded] = useState(true);
  const filterId = useId();
  const types = unique(items.flatMap(i=>i.questionTypes ?? []));
  const passages = unique(items.flatMap(i=>i.passages ?? []));
  const sources = unique(items.flatMap(i=>i.source ? [i.source] : []));
  const filtered = items.filter(i=>matchesReading(i,filter));
  const active = !!filter.passage || !!filter.types.length || !!filter.sources.length;
  function toggle(key:'types'|'sources',value:string,checked:boolean) {
    setFilter(old=>({...old,[key]:checked?[...new Set([...old[key],value])]:old[key].filter(v=>v!==value)}));
  }
  return <section className="reading-library reading-library-complete" aria-label="Reading library">
    <div className="reading-library-title"><h1>Reading Practice</h1>{selected&&onShowAll&&<Button variant="outline" onClick={onShowAll}>Show all activities</Button>}</div>
    <div className="reading-library-shell" data-collapsed={!expanded}>
      <aside className="reading-filter-panel" aria-label="Reading filters">
        <div className="reading-filter-head">{expanded&&<h2><Icon name="sliders" size={16}/> Filters</h2>}<button type="button" className="reading-filter-toggle" aria-expanded={expanded} aria-controls={filterId} onClick={()=>setExpanded(v=>!v)} aria-label={expanded?'Collapse filters':'Expand filters'}><span aria-hidden="true" className={expanded?'':'reading-chevron-right'}><Icon name="chevron-left" size={18}/></span></button></div>
        <div id={filterId} hidden={!expanded} className="reading-filter-fields">
          <label className="reading-filter-search"><span className="sr-only">Find a reading activity</span><input className="inp" type="search" placeholder="Search activities" value={filter.search} onChange={e=>setFilter(v=>({...v,search:e.target.value}))}/></label>
          {passages.length>0&&<fieldset><legend>Passage</legend><>{['',...passages].map(p=><label key={p||'all'}><input type="radio" name="reading-passage" checked={filter.passage===p} onChange={()=>setFilter(v=>({...v,passage:p}))}/><span>{p||'All passages'}</span></label>)}</></fieldset>}
          <fieldset><legend>Question type</legend>{types.length?types.map(t=><label key={t}><input type="checkbox" checked={filter.types.includes(t)} onChange={e=>toggle('types',t,e.target.checked)}/><span>{t}</span></label>):<p>No question types available.</p>}</fieldset>
          <fieldset><legend>Source</legend>{sources.length?sources.map(s=><label key={s}><input type="checkbox" checked={filter.sources.includes(s)} onChange={e=>toggle('sources',s,e.target.checked)}/><span>{s}</span></label>):<p>No sources available.</p>}</fieldset>
          {active&&<Button variant="outline" size="sm" onClick={()=>setFilter(v=>({...v,passage:'',types:[],sources:[]}))}>Reset filters</Button>}
        </div>
      </aside>
      <div className="reading-library-results">
        <div className="reading-library-count"><span role="status">{filtered.length} {filtered.length===1?'activity':'activities'}</span>{!expanded&&(filter.search||active)&&<small>Filters applied</small>}</div>
        {filtered.length?<div className="reading-library-grid">{filtered.map(item=><ReadingActivityCard key={item.id} title={item.title} source={item.source} questionCount={item.questionCount} questionTypes={item.questionTypes} continuing={continuing?.(item)}>{action(item)}</ReadingActivityCard>)}</div>:<div className="reading-library-empty"><Icon name="book-open" size={26}/><p>{selected&&items.length===0?'This reading activity is unavailable. Select Show all activities.':items.length?'No matching reading activities.':'No reading activities are available yet.'}</p>{items.length>0&&<small>Try a different keyword or filter.</small>}</div>}
      </div>
    </div>
  </section>;
}
