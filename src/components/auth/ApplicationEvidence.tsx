import { useRef, useState } from 'react';
import { Button } from '../ui/Button';
import type { DevelopmentApplications } from '../../runtime/developmentApplications';
export function ApplicationEvidence({ id, applications }: { id: string; applications: DevelopmentApplications }) {
  const [rows, setRows] = useState<Array<{ name: string; size: number }>>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function read(index?: number) {
    if (pending.current) return; pending.current = true; setBusy(true); setError('');
    try {
      const files = await applications.evidence(id);
      if (index === undefined) setRows(files.map(f=>({name:f.name,size:f.size})));
      else {
        const file = files[index]; if (!file || file.name !== rows[index]?.name || file.size !== rows[index]?.size) throw new Error('Evidence changed. Reopen the list.');
        const url = URL.createObjectURL(file); const link = document.createElement('a'); link.href = url; link.download = file.name; link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
    } catch (err) { setRows([]); setError(err instanceof Error ? err.message : 'Evidence is unavailable.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <section aria-label="Supporting evidence" className="application-review-evidence">
    <Button size="sm" variant="outline" busy={busy} onClick={()=>void read()}>View evidence</Button>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {rows.length > 0 && <ul className="application-evidence-list">{rows.map((file,i)=><li key={i}><span><strong>{file.name}</strong><small>{Math.max(1,Math.ceil(file.size/1024))} KB</small></span><Button size="sm" variant="outline" disabled={busy} onClick={()=>void read(i)} aria-label={`Download ${file.name}`}>Download</Button></li>)}</ul>}
  </section>;
}
