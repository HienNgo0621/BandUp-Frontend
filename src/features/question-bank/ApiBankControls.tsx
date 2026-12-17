import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiMediaPicker } from './ApiMediaPicker';
import { Button } from '../../components/ui/Button';
import { Feedback } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { useApiRead } from '../../hooks/useApiRead';
import type { AdminQuestionBankRepository, BankChange, BankCommand, BankKind, BankSection, BankSectionSummary, BankTest, BankTestSummary } from '../../services/domain/adminQuestionBank';
import { bankMediaUrl, bankNextStatus } from '../../services/domain/adminQuestionBank';
import { failure, type DomainError, type Result } from '../../services/domain/contracts';
import type { CataloguePage } from '../../services/domain/practiceCatalogue';
import { Field } from './EditorFields';
import type { BankFormProps } from './ApiBankForms';
import { QuestionBankCoverLayout } from './TestCover';

export type OpenBankDialog = (title: string, render: (props: BankFormProps) => ReactNode, location?:string) => void;
type Dialog = { title: string; render: (props: BankFormProps) => ReactNode; location?:string };

export function BankIssue({ error }: { error: DomainError }) {
  return <Feedback tone="error">{error.message}
    {!!error.backend?.details.length && <ul className="qb-issues">{error.backend.details.map((issue,i)=><li key={i}>
      {issue.path && <strong>{issue.path} · </strong>}{issue.message}
    </li>)}</ul>}
  </Feedback>;
}

export function useBankDialog(repository: AdminQuestionBankRepository, saved: (change: BankChange) => void, reload: () => void) {
  const [dialog,setDialog] = useState<Dialog>();
  const [error,setError] = useState<DomainError>();
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const pending = useRef(false), active = useRef(false);
  const outcomeUnknown = Boolean(error && ['request-timeout','network-failed','invalid-response','invalid-state','request-cancelled','server-error'].includes(error.code));
  const requiresReload = outcomeUnknown || error?.code === 'conflict' || error?.code === 'not-found';
  useEffect(()=>{ active.current=true; return ()=>{active.current=false;}; },[]);

  const open: OpenBankDialog = (title, render, location) => {
    if (pending.current || requiresReload) return;
    setDialog({title,render,location});
    setError(undefined);
    setNotice('');
  };
  function close() {
    if (pending.current) return;
    setDialog(undefined);
    if (requiresReload) reload();
  }
  async function submit(command: BankCommand) {
    if (pending.current || requiresReload) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const result = await repository.mutate(command);
      if (!active.current) return;
      if (!result.ok) { setError(result.error); return; }
      setDialog(undefined);
      setNotice('Question Bank changes saved.');
      saved(result.value);
    } catch {
      const result = failure('invalid-state','The change could not be verified. Reload before trying again.');
      if (active.current && !result.ok) setError(result.error);
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }
  const closeButton = <Button variant="outline" disabled={busy} onClick={close}>{requiresReload ? 'Reload from Backend' : 'Close'}</Button>;
  const body = <>
      {error && <BankIssue error={error}/>}
      {requiresReload && <p>{outcomeUnknown
        ? 'Reload to check the current Backend state before retrying. The previous change may have reached the server.'
        : 'Reload the current Backend data before making another change.'}</p>}
      {dialog?.render({ busy:busy || requiresReload, submit: command=>void submit(command) })}
  </>;
  return {
    open, close, notice, editingInline:Boolean(dialog?.location),
    inline: (location:string) => dialog?.location===location && <section className="qb-answer-list" role="region" aria-label={dialog.title}>
      <h4>{dialog.title}</h4>{body}{closeButton}
    </section>,
    element: <Modal open={Boolean(dialog && !dialog.location)} title={dialog?.title ?? ''} onClose={close} closeOnBackdrop={!busy} size="lg" className="qb-editor qb-publish-dialog"
      footer={closeButton}>
      {!dialog?.location && body}
    </Modal>,
  };
}

export function bankConfirm(open: OpenBankDialog, title: string, description: string, command: BankCommand, danger = false) {
  open(title, ({submit,busy})=><div className="qb-answer-list"><p>{description}</p>
    <div className="qb-inline"><Button variant={danger?'destructive':'primary'} busy={busy} onClick={()=>submit(command)}>Confirm</Button></div>
  </div>);
}

export function BankLifecycle({ kind, item, open }: { kind: BankKind; item: BankTest | BankSection; open: OpenBankDialog }) {
  const attached = 'practiceTestId' in item && item.practiceTestId !== null;
  const status = bankNextStatus(item.status);
  const publishing = status === 'ACTIVE';
  const statusLabel = publishing ? item.status === 'INACTIVE' ? 'Reactivate' : 'Publish' : 'Set inactive';
  return <>
    {item.deletedAt ? <Button variant="outline" onClick={()=>bankConfirm(open,'Restore item?',`Restore this ${kind} as inactive${kind==='section'?' and standalone':''}.`,{action:'restore',kind,id:item.id})}>Restore</Button> : <>
      {!attached && <Button variant="outline" disabled={publishing&&!item.publishCheck.ready} onClick={()=>bankConfirm(open,`${statusLabel} this ${kind}?`,
        item.status==='INACTIVE' ? 'Backend will regrade submitted attempts for this content. Students will see the updated results.'
          : publishing ? 'Make this content available in the Student Catalogue.'
          : 'Remove this content from the Student Catalogue while you maintain it.',
        {action:'status',kind,id:item.id,status})}>{statusLabel}</Button>}
      {!attached && item.status!=='ACTIVE' && <Button variant="outline" onClick={()=>bankConfirm(open,`Delete this ${kind}?`,
        item.status==='DRAFT' ? kind==='test' ? 'This draft will be permanently deleted. Attached sections return to the section bank.'
          : 'This draft and its groups and questions will be permanently deleted.'
          : 'This inactive item will move to trash and can be restored later.',
        {action:'delete',kind,id:item.id},true)}>Delete</Button>}
    </>}
  </>;
}

function BankCoverForm({ kind,item,submit,busy }: BankFormProps & {kind:BankKind;item:BankTest|BankSection}) {
  const [value,setValue] = useState(item.coverImageUrl ?? '');
  const [uploading,setUploading] = useState(false);
  const preview = bankMediaUrl(value.trim());
  function save(event:FormEvent) { event.preventDefault();if(!uploading)submit({action:'cover',kind,id:item.id,coverImageUrl:value.trim()||null}); }
  return <form onSubmit={save}>
    <fieldset className="qb-answer-list" disabled={busy}>
      <Field name="Existing Backend cover URL"><input className="inp" type="url" maxLength={2048} disabled={uploading} value={value} onChange={event=>setValue(event.target.value)}/></Field>
      <ApiMediaPicker kind="IMAGE" label="Choose image" attach={setValue} onBusy={setUploading}/>
      {preview && <img src={preview} alt="Cover preview" referrerPolicy="no-referrer" width={180}/>}
      {value && <Button type="button" variant="outline" disabled={uploading} onClick={()=>setValue('')}>Remove cover</Button>}
      <Button type="submit" busy={busy} disabled={uploading || (value.trim()||null)===item.coverImageUrl}>Save cover</Button>
    </fieldset>
  </form>;
}

export function BankCover({ item, kind, open }: { item: BankTest|BankSection; kind: BankKind; open: OpenBankDialog }) {
  const url = item.coverImageUrl && bankMediaUrl(item.coverImageUrl);
  return <QuestionBankCoverLayout image={url ? <img src={url} alt="Test cover" referrerPolicy="no-referrer"/>
    : <span>{item.coverImageUrl ? 'Cover unavailable' : 'Default skill cover'}</span>}
    hint="JPG, PNG or WebP up to 5 MB."
    controls={!item.deletedAt && <>
      <Button variant="outline" size="sm" onClick={()=>open('Manage cover', props=><BankCoverForm {...props} kind={kind} item={item}/>)}>Manage cover</Button>
    </>}/>;
}

export function BankPlacementForm({ repository, test, section, submit, busy }: BankFormProps & {
  repository: AdminQuestionBankRepository; test?: BankTest; section?: BankSection;
}) {
  const skill = test?.skill ?? section?.skill;
  const [page,setPage] = useState(1), [selected,setSelected] = useState('');
  const [q,setQ] = useState('');
  const load = useCallback(async (signal:AbortSignal): Promise<Result<CataloguePage<BankSectionSummary | BankTestSummary>>>=>{
    const query = {page,q,skill,status:'DRAFT' as const};
    return test ? await repository.sections({...query,placement:'STANDALONE'},signal) : await repository.tests(query,signal);
  },[repository,test,page,q,skill]);
  const {result,retry} = useApiRead(load);
  const current = result?.ok ? result.value : undefined;
  const items = current?.items.filter(item=>!item.deletedAt && item.id!==section?.practiceTestId) ?? [];
  function save(event:FormEvent) {
    event.preventDefault();
    if (!items.some(item=>item.id===selected)) return;
    if (test) submit({action:'placement',id:selected,practiceTestId:test.id});
    else if (section) submit({action:'placement',id:section.id,practiceTestId:selected});
  }
  return <form onSubmit={save}><fieldset className="qb-answer-list" disabled={busy}>
    <Field name={test?'Find section':'Find test'}><input className="inp" type="search" maxLength={100} value={q} onChange={event=>{setQ(event.target.value);setPage(1);setSelected('');}}/></Field>
    {!result && <p role="status">Loading eligible {test ? 'sections' : 'tests'}…</p>}
    {result && !result.ok && <><BankIssue error={result.error}/><Button variant="outline" onClick={retry}>Try again</Button></>}
    <Field name={test ? 'Standalone section' : 'Destination test'}><select className="inp" required value={selected} onChange={event=>setSelected(event.target.value)}>
      <option value="">Select an item</option>{items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
    </select></Field>
    {current && !items.length&&<p>No eligible items on this page.</p>}
    {current && <BankPagination page={current.page} total={current.total} pageSize={current.pageSize} change={next=>{setPage(next);setSelected('');}}/>}
    <Button type="submit" busy={busy} disabled={!items.some(item=>item.id===selected)}>{section?.practiceTestId?'Move section':'Attach section'}</Button>
  </fieldset></form>;
}

export function BankPagination({ page,total,pageSize,change }: { page:number;total:number;pageSize:number;change:(n:number)=>void }) {
  const lastPage = Math.max(1,Math.ceil(total/pageSize));
  return page>1 || lastPage>1 ? <nav className="qb-inline" aria-label="Question Bank pagination">
    <Button size="sm" variant="outline" disabled={page<=1} onClick={()=>change(Math.min(page-1,lastPage))}>Previous page</Button>
    <span>Page {page} of {lastPage}</span>
    <Button size="sm" variant="outline" disabled={page>=lastPage} onClick={()=>change(page+1)}>Next page</Button>
  </nav> : null;
}
