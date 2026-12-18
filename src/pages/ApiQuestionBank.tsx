import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/DesignSystem';
import { Feedback } from '../components/ui/Feedback';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useAuth } from '../hooks/useAuth';
import { useApiRead } from '../hooks/useApiRead';
import { ApiBankDetails } from '../features/question-bank/ApiBankDetails';
import { ApiForumBank } from '../features/question-bank/ApiForumBank';
import { BankIssue, BankPagination, useBankDialog } from '../features/question-bank/ApiBankControls';
import { BankMetadataForm, bankSkillLabel } from '../features/question-bank/ApiBankForms';
import { QuestionBankEditorHeader } from '../features/question-bank/QuestionBankEditorHeader';
import { QuestionBankInventoryLayout, QuestionBankTable } from '../features/question-bank/QuestionBankInventoryLayout';
import { MockTestDraftEditor } from '../features/question-bank/MockTestDraftEditor';
import type { MockTestDraft } from '../services/domain/mockTestDraft';
import { Empty } from './WorkspaceViews';
import type { Result } from '../services/domain/contracts';
import type { CataloguePage } from '../services/domain/practiceCatalogue';
import {
  bankSkills, bankStatuses, type AdminQuestionBankRepository, type BankKind, type BankSectionSummary, type BankTestSummary,
} from '../services/domain/adminQuestionBank';

export function ApiQuestionBank() {
  const { adminQuestionBank } = useRepositoryAccess();
  const { role } = useAuth();
  const [params,setParams] = useSearchParams();
  const section = params.get('section'), test = params.get('test');
  const detailKind = section !== null ? 'section' : 'test';
  const detailId = section ?? test;
  function detail(kind: BankKind,id: string) {
    const next = new URLSearchParams(params);
    next.delete('test');
    next.delete('section');
    next.set(kind,id);
    setParams(next);
  }
  function back() {
    const next = new URLSearchParams(params);
    next.delete('test');
    next.delete('section');
    setParams(next);
  }
  if (role!=='admin' || !adminQuestionBank) return <Feedback tone="warning">Question Bank management requires an Admin account.</Feedback>;
  if (detailId !== null) return <ApiBankDetails key={`${detailKind}:${detailId}`} kind={detailKind} id={detailId}
    repository={adminQuestionBank} back={back} detail={detail}/>;
  return <BankInventory repository={adminQuestionBank} detail={detail}/>;
}

function BankInventory({ repository,detail }: { repository:AdminQuestionBankRepository;detail:(kind:BankKind,id:string)=>void }) {
  const {adminForum}=useRepositoryAccess();
  const [params,setParams] = useSearchParams();
  const [mockDraft,setMockDraft] = useState<MockTestDraft>();
  const forumBank=params.get('bank')==='forum' && adminForum;
  const kind: BankKind = params.get('bank')==='sections' ? 'section' : 'test';
  const search = (params.get('q') ?? '').slice(0,100), q = search.trim();
  const skill = bankSkills.find(value=>value===params.get('skill'));
  const status = bankStatuses.find(value=>value===params.get('status'));
  const placement = params.get('placement')==='STANDALONE' ? 'STANDALONE' : params.get('placement')==='ATTACHED' ? 'ATTACHED' : undefined;
  const includeDeleted = params.get('deleted')==='true';
  const candidate = Number(params.get('page'));
  const page = Number.isSafeInteger(candidate)&&candidate>=1 ? candidate : 1;
  const load = useCallback((signal:AbortSignal):Promise<Result<CataloguePage<BankTestSummary|BankSectionSummary>>>=>{
    const query = {page,q,skill,status,includeDeleted};
    return kind==='test' ? repository.tests(query,signal) : repository.sections({...query,placement},signal);
  },[repository,kind,page,q,skill,status,includeDeleted,placement]);
  const {result,retry} = useApiRead(load,!forumBank && !mockDraft);
  const actions = useBankDialog(repository, change=>{ if(change.kind!=='deleted') detail(change.kind,change.data.id); },retry);
  const data = result?.ok ? result.value : undefined;

  function change(key:string,value:string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key,value); else next.delete(key);
    if (key!=='page') next.delete('page');
    setParams(next,{replace:key==='q'});
  }
  if (mockDraft) return <MockTestDraftEditor initial={mockDraft} revision={null} sets={[]} onClose={()=>setMockDraft(undefined)}
    unavailable="Published mock components and composite draft saving are unavailable in API mode."/>;
  if (actions.editingInline) return <section className="qb-editor" aria-label="Question Bank editor">
    <QuestionBankEditorHeader close={actions.close} status={<span className="qb-editor-status">New draft</span>}>
      <p>Create the draft to start adding sections and questions.</p>
    </QuestionBankEditorHeader>
    {actions.inline('create-test')}
  </section>;
  const navigation=<>
    <Button variant={!forumBank&&kind==='test'?'primary':'outline'} aria-pressed={!forumBank&&kind==='test'} onClick={()=>change('bank','')}>Tests</Button>
    <Button variant={!forumBank&&kind==='section'?'primary':'outline'} aria-pressed={!forumBank&&kind==='section'} onClick={()=>change('bank','sections')}>Sections</Button>
    {adminForum&&<Button variant={forumBank?'primary':'outline'} aria-pressed={Boolean(forumBank)} onClick={()=>change('bank','forum')}>Writing and Speaking sections</Button>}
  </>;
  const createMock=<Button variant="outline" onClick={()=>setMockDraft({id:crypto.randomUUID(),title:'',components:[]})}>+ Create mock test</Button>;
  if (forumBank) return <ApiForumBank repository={forumBank} navigation={navigation} createMock={createMock}/>;
  return <QuestionBankInventoryLayout actions={<>
    {createMock}
    <Button onClick={()=>actions.open(`Create ${kind}`,props=><BankMetadataForm {...props} kind={kind}/>,
      kind==='test' ? 'create-test' : undefined)}>+ Create {kind}</Button>
  </>}>
    <nav className="qb-inline" aria-label="Question Bank collections">{navigation}</nav>
    <Card className="qb-inventory-filters">
      <label>Search<input type="search" className="inp" value={search} placeholder="Search title" maxLength={100} onChange={event=>change('q',event.target.value)}/></label>
      <label>Skill<select className="inp" value={skill??''} onChange={event=>change('skill',event.target.value)}>
        <option value="">All skills</option>{bankSkills.map(value=><option key={value} value={value}>{bankSkillLabel(value)}</option>)}
      </select></label>
      <label>Status<select className="inp" value={status??''} onChange={event=>change('status',event.target.value)}>
        <option value="">All statuses</option>{bankStatuses.map(value=><option key={value}>{value}</option>)}
      </select></label>
      {data && <span role="status">{data.total} {kind==='test'?'tests':'sections'}</span>}
    </Card>
    <div className="qb-inline">
      {kind==='section'&&<label>Placement<select className="inp" value={placement??''} onChange={event=>change('placement',event.target.value)}>
        <option value="">All placements</option><option value="STANDALONE">Standalone</option><option value="ATTACHED">Attached</option>
      </select></label>}
      <label><input type="checkbox" checked={includeDeleted} onChange={event=>change('deleted',event.target.checked?'true':'')}/> Include deleted</label>
    </div>
    {!result ? <p role="status">Loading Question Bank…</p> : !result.ok ? <Card>
      <BankIssue error={result.error}/><Button variant="outline" onClick={retry}>Try again</Button>
    </Card> : <>
      {!result.value.items.length ? <Empty>No matching {kind==='test'?'tests':'sections'}.</Empty>
        : <QuestionBankTable label={kind==='test'?'Practice tests':'Practice sections'}>
          {result.value.items.map(row=><tr key={row.id}>
              <td><strong>{row.title}</strong><small>{'topic' in row ? row.topic : row.practiceTest?.title ?? 'Standalone'}</small></td>
              <td>{bankSkillLabel(row.skill)}</td><td title="Question count is unavailable in this list">—</td>
              <td><StatusBadge status={row.deletedAt?'Deleted':row.status}/></td>
              <td title="Open the editor to see publication checks">—</td>
              <td><div className="bu-life-actions"><Button size="sm" variant="outline" onClick={()=>detail(kind,row.id)} aria-label={`Open ${row.title}`}>{row.status==='DRAFT'&&!row.deletedAt?'Edit draft':'View'}</Button></div></td>
            </tr>)}
        </QuestionBankTable>}
      <BankPagination page={result.value.page} total={result.value.total} pageSize={result.value.pageSize} change={page=>change('page',page===1?'':String(page))}/>
    </>}
    <p className="qb-inventory-note">Reading and Listening content is saved through its individual forms. Excel preview is available. Applying workbooks and saving mixed-skill mock drafts are unavailable.</p>
    {actions.element}
  </QuestionBankInventoryLayout>;
}
