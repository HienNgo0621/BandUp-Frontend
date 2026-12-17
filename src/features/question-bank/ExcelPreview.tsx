import { useMemo, useState } from 'react';
import type { AuthorSkill } from '../../services/domain/questionAuthoring';
import { COLUMNS, validateRows, type ImportRow } from './excelImport';

const columns = COLUMNS.filter(column=>column!=='Sample_Answer');

export function ExcelPreview({ rows, skill, change, description }: {
  rows: ImportRow[];
  skill: AuthorSkill;
  change: (rows: ImportRow[]) => void;
  description: string;
}) {
  const [onlyIssues,setOnlyIssues] = useState(false);
  const issues = useMemo(()=>validateRows(rows,skill),[rows,skill]);
  const byRow = useMemo(()=>{
    const index = new Map<number, Map<string,string>>();
    for (const issue of issues) {
      const cells = index.get(issue.row) ?? new Map<string,string>();
      if (!cells.has(issue.column)) cells.set(issue.column,issue.message);
      index.set(issue.row,cells);
    }
    return index;
  },[issues]);
  return <>
    <p>{rows.length} rows · {issues.length} cell issues. {description}</p>
    <label className="qb-issue-toggle"><input type="checkbox" checked={onlyIssues} onChange={event=>setOnlyIssues(event.target.checked)}/> Show only rows with errors</label>
    {issues.length>0 && <ul className="qb-import-issues">
      {issues.slice(0,8).map((issue,index)=><li key={index}>Row {issue.row+1} · {issue.column}: {issue.message}</li>)}
      {issues.length>8 && <li>And {issues.length-8} more issues.</li>}
    </ul>}
    <div className="qb-import-scroll" role="region" aria-label="Editable Excel preview" tabIndex={0}>
      <table><thead><tr><th>Row</th>{columns.map(column=><th key={column}>{column}</th>)}</tr></thead>
        <tbody>{rows.map((row,index)=>onlyIssues && !byRow.has(index) ? null : <tr key={index}>
          <th>{index+1}</th>
          {columns.map(column=>{
            const error = byRow.get(index)?.get(column);
            return <td key={column} data-error={Boolean(error)}>
              <textarea aria-label={`Row ${index+1} ${column}`} aria-invalid={Boolean(error)} title={error} rows={2}
                value={row[column]} onChange={event=>change(rows.map((old,i)=>i===index ? {...old,[column]:event.target.value} : old))}/>
              {error && <small>{error}</small>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
