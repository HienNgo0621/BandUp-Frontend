import { useMemo, useState } from 'react';
import {isSharedType,type AuthorSkill,type AuthorType} from '../../services/domain/questionAuthoring';
import { Button } from '../../components/ui/Button';
import { COLUMNS, validateRows, type ImportRow } from './excelImport';

const columns = COLUMNS.filter(column=>column!=='Sample_Answer');
const sectionKey=(row:ImportRow)=>String(Number(row.Part));
const groupKey=(row:ImportRow)=>JSON.stringify([sectionKey(row),row.Group_Instruction.trim()]);
function grouped(rows:ImportRow[],key:(row:ImportRow)=>string){
 const map=new Map<string,number[]>();rows.forEach((row,i)=>{const k=key(row);map.set(k,[...(map.get(k)??[]),i]);});return map;
}
// Preserve shared content if only its carrier row was removed. Never resolve conflicting values silently.
export function removeImportRows(rows:ImportRow[],selected:Set<number>):ImportRow[]{
 const kept=rows.flatMap((row,i)=>selected.has(i)?[]:[{...row}]);
 const carry=(key:(r:ImportRow)=>string,fields:(keyof ImportRow)[])=>{
  for(const [k,indexes] of grouped(rows,key)){
   const survivors=kept.filter(r=>key(r)===k);if(!survivors.length)continue;
   for(const field of fields){const vals=[...new Set(indexes.map(i=>rows[i][field]).filter(Boolean))];if(vals.length===1&&!survivors.some(r=>r[field]))survivors[0][field]=vals[0];}
  }
 };
 carry(sectionKey,['Context_Content','Transcript','Media_URL']);
 carry(groupKey,['Group_Content']);
 // A shared answer list may also be entered only once in its group's first row.
 for(const [k,indexes] of grouped(rows,groupKey)){
  if(!indexes.every(i=>isSharedType(rows[i].Question_Type as AuthorType)&&rows[i].Question_Type===rows[indexes[0]].Question_Type))continue;
  const survivors=kept.filter(r=>groupKey(r)===k),options=[...new Set(indexes.map(i=>rows[i].Options).filter(v=>v.trim()))];
  if(survivors.length&&options.length===1&&!survivors.some(r=>r.Options.trim()))survivors[0].Options=options[0];
 }
 return kept;
}
export function ExcelPreview({ rows, skill, change, description, api=false }: {
  rows: ImportRow[];
  api?:boolean;
  skill: AuthorSkill;
  change: (rows: ImportRow[]) => void;
  description: string;
}) {
  const [onlyIssues,setOnlyIssues] = useState(false);
  const [selected,setSelected]=useState<Set<number>>(new Set());
  const [confirm,setConfirm]=useState(false);
  const issues = useMemo(()=>validateRows(rows,skill,api),[rows,skill,api]);
  const byRow = useMemo(()=>{
    const index = new Map<number, Map<string,string>>();
    for (const issue of issues) {
      const cells = index.get(issue.row) ?? new Map<string,string>();
      if (!cells.has(issue.column)) cells.set(issue.column,issue.message);
      index.set(issue.row,cells);
    }
    return index;
  },[issues]);
  const groups=useMemo(()=>[...grouped(rows,groupKey).values()],[rows]);
  const visible=rows.flatMap((_,i)=>!onlyIssues||byRow.has(i)?[i]:[]);
  const validSelected=new Set([...selected].filter(i=>i<rows.length));
  const allSelected=visible.length>0&&visible.every(i=>validSelected.has(i));
  const toggle=(indexes:number[],checked:boolean)=>{setConfirm(false);setSelected(old=>{const next=new Set(old);indexes.forEach(i=>checked?next.add(i):next.delete(i));return next;});};
  return <>
    <p>{rows.length} rows · {issues.length} cell issues. {description}</p>
    <label className="qb-issue-toggle"><input type="checkbox" checked={onlyIssues} onChange={event=>setOnlyIssues(event.target.checked)}/> Show only rows with errors</label>
    <div className="qb-excel-bulk">
      <label><input type="checkbox" checked={allSelected} disabled={!visible.length} onChange={e=>toggle(visible,e.target.checked)}/> Select all visible rows</label>
      <span role="status">{validSelected.size} selected{onlyIssues&&validSelected.size>visible.filter(i=>validSelected.has(i)).length?' (includes hidden rows)':''}</span>
      <Button variant="outline" size="sm" disabled={!validSelected.size} onClick={()=>{setSelected(new Set());setConfirm(false);}}>Clear selection</Button>
      <Button variant="destructive" size="sm" disabled={!validSelected.size} onClick={()=>setConfirm(true)}>Delete selected rows</Button>
    </div>
    {groups.length>0&&<details><summary>Select complete groups ({groups.length})</summary><div className="qb-excel-groups">{groups.map((indexes,i)=><label key={i}><input type="checkbox" checked={indexes.every(n=>validSelected.has(n))} onChange={e=>toggle(indexes,e.target.checked)}/> Section {rows[indexes[0]].Part||'—'} · {rows[indexes[0]].Group_Instruction||'Untitled group'} ({indexes.length} rows)</label>)}</div></details>}
    {confirm&&<div className="qb-excel-confirm" role="alert"><strong>Remove {validSelected.size} selected rows from the import preview?</strong><Button variant="outline" size="sm" onClick={()=>setConfirm(false)}>Cancel</Button><Button variant="destructive" size="sm" onClick={()=>{change(removeImportRows(rows,validSelected));setSelected(new Set());setConfirm(false);}}>Confirm deletion</Button></div>}
    {issues.length>0 && <ul className="qb-import-issues">
      {issues.slice(0,8).map((issue,index)=><li key={index}>Row {issue.row+1} · {issue.column}: {issue.message}</li>)}
      {issues.length>8 && <li>And {issues.length-8} more issues.</li>}
    </ul>}
    <div className="qb-import-scroll" role="region" aria-label="Editable Excel preview" tabIndex={0}>
      <table><thead><tr><th>Select</th><th>Row</th>{columns.map(column=><th key={column}>{column==='Part'?'Section':column}</th>)}</tr></thead>
        <tbody>{rows.map((row,index)=>onlyIssues && !byRow.has(index) ? null : <tr key={index} data-selected={validSelected.has(index)}>
          <td><input aria-label={'Select row '+(index+1)} type="checkbox" checked={validSelected.has(index)} onChange={e=>toggle([index],e.target.checked)}/></td><th>{index+1}</th>
          {columns.map(column=>{
            const error = byRow.get(index)?.get(column);
            return <td key={column} data-error={Boolean(error)}>
              <textarea aria-label={`Row ${index+1} ${column}`} aria-invalid={Boolean(error)} title={error} rows={2}
                value={row[column]} onChange={event=>{setConfirm(false);change(rows.map((old,i)=>i===index ? {...old,[column]:event.target.value} : old));}}/>
              {error && <small>{error}</small>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
