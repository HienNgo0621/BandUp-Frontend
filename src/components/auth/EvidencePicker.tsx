import { useId, useState } from 'react';
import { EVIDENCE_POLICY, validateEvidence } from '../../services/auth/applicationDraft';
import { Icon } from '../ui/Icon';

export function EvidencePicker({ files, onChange, disabled = false }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const id = useId(); const [error, setError] = useState(''); const [dragging, setDragging] = useState(false);
  function add(incoming: File[]) {
    if (disabled || !incoming.length) return;
    setError('');
    const bad = incoming.find(file => validateEvidence(file));
    if (bad) { setError(`${bad.name}: ${validateEvidence(bad)}`); return; }
    const combined = [...files];
    for (const file of incoming) if (!combined.some(old => old.name === file.name && old.size === file.size && old.lastModified === file.lastModified && old.type === file.type)) combined.push(file);
    if (combined.length > EVIDENCE_POLICY.maxFiles) { setError('Choose up to 5 files in this development draft.'); return; }
    onChange(combined);
  }
  function download(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <fieldset className="application-evidence" disabled={disabled}>
    <legend>Certificate or evidence</legend>
    <label className={`evidence-dropzone${dragging ? ' is-dragging' : ''}`} htmlFor={id} onDragOver={e => { e.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); add(Array.from(e.dataTransfer.files)); }}>
      <Icon name="file-text" size={24}/><span><strong>Choose files or drag and drop</strong><small>PDF, JPG, PNG · up to 5 MB each · 5 files</small></span>
      <input id={id} type="file" multiple accept={EVIDENCE_POLICY.accept} aria-describedby={`${id}-policy`} onChange={e => { add(Array.from(e.target.files ?? [])); e.target.value = ''; }}/>
    </label>
    <p id={`${id}-policy`} className="auth-smallprint">Temporary development limits. Use sample files only.</p>
    {error && <p role="alert" className="auth-error">{error}</p>}
    {files.length > 0 && <ul className="application-evidence-list">{files.map((file,index) => <li key={`${index}-${file.name}`}><Icon name="file-text" size={18}/><span><strong>{file.name}</strong><small>{Math.max(1, Math.ceil(file.size/1024))} KB</small></span><button type="button" className="evidence-action" aria-label={`Download ${file.name}`} onClick={() => download(file)}>Download</button><button type="button" className="evidence-action evidence-remove" aria-label={`Remove ${file.name}`} onClick={() => { setError(''); onChange(files.filter((_,i) => i !== index)); }}><Icon name="x" size={18}/></button></li>)}</ul>}
  </fieldset>;
}
