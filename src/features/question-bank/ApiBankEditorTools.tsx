import { useCallback, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Feedback } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import { RemotePracticeAudio } from '../../components/exam/ListeningAudio';
import { useApiRead } from '../../hooks/useApiRead';
import { bankMediaUrl, type AdminQuestionBankRepository, type BankSection, type BankTest } from '../../services/domain/adminQuestionBank';
import type { Result } from '../../services/domain/contracts';
import { catalogueQuestionTypes } from '../../services/domain/practiceCatalogue';
import type { JsonValue } from '../../types/common';
import { BankIssue } from './ApiBankControls';
import { downloadTemplate, parseExcel, type ImportRow } from './excelImport';
import { ExcelPreview } from './ExcelPreview';

export function ApiBankEditorTools({ item, repository }: { item: BankTest|BankSection; repository: AdminQuestionBankRepository }) {
  const [dialog, setDialog] = useState<'preview'|'excel'|'draft'|'versions'>();
  const [error, setError] = useState('');
  async function template() {
    setError('');
    try { await downloadTemplate(item.skill); }
    catch { setError('The Excel template could not be downloaded.'); }
  }
  return <>
    <Button variant="outline" onClick={()=>setDialog('excel')}>Import Excel</Button>
    <Button variant="outline" onClick={()=>void template()}>Excel template</Button>
    <Button variant="outline" onClick={()=>setDialog('preview')}>Preview</Button>
    <Button variant="outline" onClick={()=>setDialog('draft')}>Save draft</Button>
    {'sections' in item && <Button variant="outline" onClick={()=>setDialog('versions')}>Manage versions</Button>}
    {error && <Feedback tone="error">{error}</Feedback>}
    <Modal open={dialog==='excel'} title="Review Excel import" size="xl" className="qb-import-dialog" onClose={()=>setDialog(undefined)}>
      {dialog==='excel' && <ApiExcelPreview skill={item.skill} close={()=>setDialog(undefined)}/>}
    </Modal>
    <Modal open={dialog==='draft'} title="Save draft" onClose={()=>setDialog(undefined)}>
      <Feedback tone="info">Save test, section, group and question changes in their individual forms. An aggregate draft and recovery copy are unavailable in API mode.</Feedback>
      <div className="qb-inline"><Button disabled>Restore draft</Button><Button variant="outline" disabled>Discard recovery</Button></div>
    </Modal>
    <Modal open={dialog==='preview'} title="Test preview" size="xl" onClose={()=>setDialog(undefined)}>
      {dialog==='preview' && <BankPreview item={item} repository={repository}/>}
    </Modal>
    <Modal open={dialog==='versions'} title="Manage versions" onClose={()=>setDialog(undefined)}>
      <Feedback tone="info">Version history, major edits that create a new version and version purging are unavailable in API mode. Use the test status controls to manage publication.</Feedback>
      <div className="qb-inline"><Button disabled>Major edit — new version</Button><Button variant="outline" disabled>Permanently delete version</Button></div>
    </Modal>
  </>;
}

function ApiExcelPreview({ skill, close }: { skill: BankTest['skill']; close: () => void }) {
  const [rows,setRows] = useState<ImportRow[]>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function load(file:File) {
    setRows(undefined);
    setError('');
    setBusy(true);
    try { setRows(await parseExcel(file)); }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Unable to read the workbook.'); }
    finally { setBusy(false); }
  }
  return <div className="qb-import">
    <label className="qb-file-action">Choose Excel workbook<input type="file" accept=".xlsx" disabled={busy}
      onChange={event=>{
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void load(file);
      }}/></label>
    <Feedback tone="info">You can preview and validate the workbook here. Applying it to a saved draft is unavailable in API mode.</Feedback>
    {busy && <Feedback tone="info">Reading workbook…</Feedback>}
    {error && <Feedback tone="error">{error}</Feedback>}
    {rows && <ExcelPreview rows={rows} skill={skill} change={setRows} description="Edits apply only to this preview."/>}
    <div className="qb-inline"><Button variant="outline" onClick={close}>Cancel</Button><Button disabled>Import into editor</Button></div>
  </div>;
}

function BankPreview({ item, repository }: { item: BankTest|BankSection; repository: AdminQuestionBankRepository }) {
  const load = useCallback(async (signal: AbortSignal): Promise<Result<BankSection[]>>=>{
    if ('groups' in item) return { ok:true, value:[item] };
    const parts = await Promise.all(item.sections.map(section=>repository.section(section.id,signal)));
    const sections: BankSection[] = [];
    for (const part of parts) {
      if (!part.ok) return part;
      sections.push(part.value);
    }
    return { ok:true, value:sections };
  },[item,repository]);
  const { result, retry } = useApiRead(load);
  if (!result) return <p role="status">Loading preview…</p>;
  if (!result.ok) return <><BankIssue error={result.error}/><Button variant="outline" onClick={retry}>Try again</Button></>;
  return <div className="qb-preview qb-preview-v2"><h2>{item.title}</h2>
    {!result.value.length && <p>No sections to preview.</p>}
    {result.value.map(section=>{
      const audio = section.audioUrl && bankMediaUrl(section.audioUrl);
      return <section key={section.id}><h3>{section.title}</h3>
        {section.contentText && <div className="qb-preview-context">{section.contentText}</div>}
        {audio && <RemotePracticeAudio url={audio}/>}
        <div className="qb-preview-groups">{section.groups.map(group=>{
          const image = group.imageUrl && bankMediaUrl(group.imageUrl);
          return <article className="qb-preview-group" key={group.id}>
            <h4>{catalogueQuestionTypes[group.questionType]}</h4><p className="qb-preview-instruction">{group.instruction}</p>
            {typeof group.content==='string' && <p className="qb-preview-context">{group.content}</p>}
            {image && <img src={image} alt="Question group illustration" referrerPolicy="no-referrer"/>}
            <PreviewChoices source={group.sharedOptions}/>
            {group.questions.map(question=><div className="qb-preview-question" key={question.id}>
              <p><b>{question.questionOrder}.</b> {question.content}</p><PreviewChoices source={question.questionData}/>
            </div>)}
          </article>;
        })}</div>
      </section>;
    })}
  </div>;
}

function PreviewChoices({ source }: { source: JsonValue }) {
  if (!source || typeof source!=='object' || Array.isArray(source) || !Array.isArray(source.options)) return null;
  const choices: ReactNode[] = source.options.flatMap((option,index)=>
    option && typeof option==='object' && !Array.isArray(option) && typeof option.key==='string'
      ? [<span className="qb-preview-choice" key={index}>{option.key}{typeof option.text==='string' && `. ${option.text}`}</span>] : []);
  return choices.length ? <div>{choices}</div> : null;
}
