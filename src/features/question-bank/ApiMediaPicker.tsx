import { useEffect, useRef, useState } from 'react';
import { Feedback } from '../../components/ui/Feedback';
import { useRepositoryAccess } from '../../contexts/RepositoryIntegrationContext';
import type { AdminMediaKind } from '../../services/repositories/apiMediaUploads';

export function ApiMediaPicker({ kind, label, attach, onBusy }: {
  kind: AdminMediaKind;
  label: string;
  attach: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { mediaUploads } = useRepositoryAccess();
  const pending = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<{ tone: 'info'|'error'; message: string }>();
  const [uploading, setUploading] = useState(false);
  useEffect(() => () => pending.current?.abort(), []);
  async function upload(file: File) {
    if (!mediaUploads || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setUploading(true);
    onBusy(true);
    setStatus(undefined);
    try {
      const result = await mediaUploads.upload(kind, file, controller.signal);
      if (controller.signal.aborted) return;
      if (result.ok) attach(result.value);
      setStatus(result.ok ? { tone:'info', message:'File uploaded. Save this form to attach it.' } : { tone:'error', message: result.error.message });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) {
        setUploading(false);
        onBusy(false);
      }
    }
  }
  return <>
    <label className="qb-file-action">{label}
      <input type="file" disabled={uploading || !mediaUploads}
        accept={kind==='IMAGE' ? 'image/jpeg,image/png,image/webp' : 'audio/mpeg,audio/mp4'}
        onChange={event=>{
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }}/>
    </label>
    {uploading && <Feedback tone="info">Uploading file…</Feedback>}
    {status && <Feedback tone={status.tone}>{status.message}</Feedback>}
  </>;
}
