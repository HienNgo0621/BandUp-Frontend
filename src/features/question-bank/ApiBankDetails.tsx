import { useCallback } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/DesignSystem';
import { Feedback } from '../../components/ui/Feedback';
import { RemotePracticeAudio } from '../../components/exam/ListeningAudio';
import { useApiRead } from '../../hooks/useApiRead';
import type { Result } from '../../services/domain/contracts';
import {
  bankMediaUrl, bankMove, type AdminQuestionBankRepository, type BankGroup, type BankKind, type BankSection, type BankTest,
} from '../../services/domain/adminQuestionBank';
import { catalogueQuestionTypes } from '../../services/domain/practiceCatalogue';
import type { JsonValue } from '../../types/common';
import { BankCover, bankConfirm, BankIssue, BankLifecycle, BankPlacementForm, useBankDialog, type OpenBankDialog } from './ApiBankControls';
import { BankGroupForm, BankMetadataForm, BankQuestionForm, bankSkillLabel } from './ApiBankForms';
import { Field } from './EditorFields';
import { QuestionBankEditorHeader } from './QuestionBankEditorHeader';
import { ApiBankEditorTools } from './ApiBankEditorTools';

export function ApiBankDetails({ kind,id,repository,back,detail }: {
  kind: BankKind; id: string; repository: AdminQuestionBankRepository;
  back: () => void; detail: (kind: BankKind,id: string) => void;
}) {
  const load = useCallback((signal:AbortSignal): Promise<Result<BankTest|BankSection>> =>
    kind === 'test' ? repository.test(id,signal) : repository.section(id,signal),[repository,kind,id]);
  const {result,retry} = useApiRead(load);
  const actions = useBankDialog(repository, change=>{ if(change.kind==='deleted') back(); else retry(); },retry);
  const item = result?.ok ? result.value : undefined;
  const {open} = actions;
  return <section className="qb-editor" aria-label="Question Bank editor">
    <QuestionBankEditorHeader close={back} status={item && <StatusBadge status={item.deletedAt ? 'Deleted' : item.status}/>}>
      <h1 className="sr-only">{item?.title ?? (kind==='test'?'Test details':'Section details')}</h1>
      {item && <>
        <div className="qb-header-fields">
          <Field name={kind==='test'?'Test title':'Section title'}><input value={item.title} readOnly/></Field>
          <Field name="Skill"><input value={bankSkillLabel(item.skill)} readOnly/></Field>
          {'topic' in item
            ? <Field name="Topic"><input value={item.topic ?? ''} readOnly/></Field>
            : <Field name="Practice test"><input value={item.practiceTest?.title ?? 'Standalone section'} readOnly/></Field>}
          <div className="qb-count"><strong>{item.totalUnits}</strong><span>question units</span></div>
        </div>
        <BankCover item={item} kind={kind} open={open}/>
        <div className="qb-header-actions">
          <ApiBankEditorTools key={item.id} item={item} repository={repository}/>
          {!item.deletedAt && item.editMode!=='NONE' && <Button variant="outline" onClick={()=>open(`Edit ${kind}`,props=><BankMetadataForm {...props} kind={kind} item={item}/>)}>Edit details</Button>}
          <BankLifecycle item={item} kind={kind} open={open}/>
        </div>
      </>}
    </QuestionBankEditorHeader>
    {actions.notice && <Feedback tone="success">{actions.notice}</Feedback>}
    {!result ? <p role="status">Loading {kind}…</p> : !result.ok ? <Card><BankIssue error={result.error}/>
      <Button variant="outline" onClick={retry}>Try again</Button>
    </Card> : <>
      {result.value.publishCheck.issues.length>0 && <Card className="qb-validation"><h2>Publication checks</h2>
        <ul className="qb-issues">{result.value.publishCheck.issues.map((issue,index)=><li key={index}>{issue.path && <strong>{issue.path} · </strong>}{issue.message}</li>)}</ul>
      </Card>}
      {'sections' in result.value ? <TestContents test={result.value} open={open} detail={detail} repository={repository}/>
        : <SectionContents section={result.value} open={open} detail={detail} repository={repository}/>}
    </>}
    {actions.element}
  </section>;
}

function TestContents({ test,open,detail,repository }: {
  test:BankTest;open:OpenBankDialog;detail:(kind:BankKind,id:string)=>void;repository:AdminQuestionBankRepository;
}) {
  const full = test.editMode==='FULL' && !test.deletedAt;
  const room = test.sections.length < (test.skill==='READING'?3:4);
  const ids = test.sections.map(section=>section.id);
  return <div className="qb-workspace">
    <fieldset className="qb-groups" style={{gridColumn:'1 / -1'}}><div className="qb-inline"><h2>Sections</h2>
      {full && room && <Button variant="outline" onClick={()=>open('Attach a section',props=><BankPlacementForm {...props} repository={repository} test={test}/>)}>Attach section</Button>}
    </div>
      {!test.sections.length&&<p>No sections attached.</p>}
      {test.sections.map((section,index)=><article className="qb-question" key={section.id}>
        <header><b>Part {section.sectionOrder} · {section.title}</b><StatusBadge status={section.status}/></header>
        <p>{section.units} question units</p>
        <div className="qb-inline">
          <Button size="sm" variant="outline" onClick={()=>detail('section',section.id)}>Open section</Button>
          {full && <>
            <OrderButtons label={section.title} index={index} length={ids.length}
              move={delta=>bankConfirm(open,'Change section order?','This will update the order of parts in the test.',{action:'sectionOrder',id:test.id,ids:bankMove(ids,index,delta)})}/>
            <Button size="sm" variant="outline" onClick={()=>bankConfirm(open,'Detach this section?','The section will return to the standalone section bank.',{action:'placement',id:section.id,practiceTestId:null})}>Detach</Button>
          </>}
        </div>
      </article>)}
    </fieldset>
  </div>;
}

function SectionContents({ section,open,detail,repository }: {
  section:BankSection;open:OpenBankDialog;detail:(kind:BankKind,id:string)=>void;repository:AdminQuestionBankRepository;
}) {
  const editable = section.editMode!=='NONE' && !section.deletedAt;
  const full = editable && section.editMode==='FULL';
  const ids = section.groups.map(group=>group.id);
  const audio = section.audioUrl && bankMediaUrl(section.audioUrl);
  const parent = section.practiceTest;
  return <div className="qb-workspace">
    <fieldset className="qb-context">
      <h2>{section.skill==='READING'?'Reading passage':'Listening context'}</h2>
      {section.contentText && <div className="qb-rich-preview">{section.contentText}</div>}
      {audio && <div className="qb-media"><RemotePracticeAudio key={audio} url={audio}/></div>}
      {section.skill==='LISTENING' && <div className="qb-media">
        <Button variant="outline" disabled={!editable} onClick={()=>open('Edit section',props=><BankMetadataForm {...props} kind="section" item={section}/>)}>Upload audio</Button>
        <details><summary>Part practice and transcript</summary>
          <Field name="Enable part practice"><input type="checkbox" disabled/></Field>
          <div className="qb-inline"><Field name="Audio start"><input type="number" disabled/></Field><Field name="Audio end"><input type="number" disabled/></Field></div>
          <Field name="Transcript"><textarea rows={2} disabled/></Field>
          <Feedback tone="info">Audio ranges and transcripts cannot be edited through the current API.</Feedback>
        </details>
      </div>}
      {parent ? <><p>Part {section.sectionOrder} of {parent.title}</p>
        <Button variant="outline" onClick={()=>detail('test',parent.id)}>Open parent test</Button></> : <p>Standalone section</p>}
      {full && <div className="qb-inline">
        <Button variant="outline" onClick={()=>open(parent?'Move section':'Attach section',props=><BankPlacementForm {...props} repository={repository} section={section}/>)}>{parent?'Move to another test':'Attach to test'}</Button>
        {parent&&<Button variant="outline" onClick={()=>bankConfirm(open,'Detach this section?','The section will return to the standalone section bank.',{action:'placement',id:section.id,practiceTestId:null})}>Detach</Button>}
      </div>}
    </fieldset>
    <fieldset className="qb-groups"><div className="qb-inline"><h2>Question groups</h2>
      {full && <Button onClick={()=>open('Add question group',props=><BankGroupForm {...props} section={section}/>)}>Add group</Button>}
    </div>
      {!section.groups.length&&<p>No question groups.</p>}
      {section.groups.map((group,index)=><GroupContents key={group.id} group={group} section={section} open={open} full={full} editable={editable}
        order={delta=>bankConfirm(open,'Change group order?','This will update the order of question groups.',{action:'groupOrder',id:section.id,ids:bankMove(ids,index,delta)})}
        index={index} length={ids.length}/>)}
    </fieldset>
  </div>;
}

function OrderButtons({ label,index,length,move }: { label:string;index:number;length:number;move:(delta:-1|1)=>void }) {
  return <>
    <Button size="sm" variant="outline" disabled={index<=0} aria-label={`Move ${label} up`} onClick={()=>move(-1)}>↑</Button>
    <Button size="sm" variant="outline" disabled={index>=length-1} aria-label={`Move ${label} down`} onClick={()=>move(1)}>↓</Button>
  </>;
}

function GroupContents({ group,section,open,full,editable,order,index,length }: {
  group:BankGroup;section:BankSection;open:OpenBankDialog;full:boolean;editable:boolean;order:(delta:-1|1)=>void;index:number;length:number;
}) {
  const ids = group.questions.map(question=>question.id);
  const supported = group.questionType!=='OTHER';
  const image = group.imageUrl && bankMediaUrl(group.imageUrl);
  return <article className="qb-group">
    <header><h3>Group {group.groupOrder} · {catalogueQuestionTypes[group.questionType]}</h3>
      {full && <div className="qb-inline">
        <OrderButtons label={`group ${group.groupOrder}`} index={index} length={length} move={order}/>
        <Button size="sm" variant="outline" onClick={()=>bankConfirm(open,'Delete this group?','This will permanently delete the group and all its questions.',{action:'deleteGroup',id:group.id,sectionId:section.id},true)}>Delete group</Button>
      </div>}
    </header>
    <div className="qb-rich-preview">{group.instruction}</div>
    {group.content!==null && <div className="qb-rich-preview">{typeof group.content==='string'?group.content:JSON.stringify(group.content,null,2)}</div>}
    {image && <div className="qb-media"><img src={image} alt="Question group illustration" referrerPolicy="no-referrer"/></div>}
    <BankChoices label="Shared choices" data={group.sharedOptions}/>
    {!supported && <Feedback tone="info">This question type is read-only in the API editor.</Feedback>}
    <div className="qb-inline">
      {editable && supported && <Button size="sm" variant="outline" onClick={()=>open('Edit question group',props=><BankGroupForm {...props} group={group} section={section}/>)}>Edit group</Button>}
      {full && supported && <Button size="sm" onClick={()=>open('Add a question',props=><BankQuestionForm {...props} group={group} section={section}/>)}>Add question</Button>}
    </div>
    {!group.questions.length&&<p>No questions in this group.</p>}
    {group.questions.map((question,i)=><article className="qb-question" key={question.id}>
      <header><b>Question {question.questionOrder}</b>{full&&<div className="qb-inline">
        <OrderButtons label={`question ${question.questionOrder}`} index={i} length={ids.length} move={delta=>
          bankConfirm(open,'Change question order?','This will update the order of questions in the group.',{action:'questionOrder',id:group.id,sectionId:section.id,ids:bankMove(ids,i,delta)})}/>
        <Button size="sm" variant="outline" onClick={()=>bankConfirm(open,'Delete this question?','This will permanently delete the question.',{action:'deleteQuestion',id:question.id,sectionId:section.id},true)}>Delete question</Button>
      </div>}</header>
      <p>{question.content}</p>
      <BankChoices label="Choices" data={question.questionData}/>
      <p>Answer · {Object.values(question.answerData).flat().map(value=>typeof value==='string'?value:JSON.stringify(value)).join(', ')}</p>
      {question.explanation && <p>{question.explanation}</p>}
      {editable && supported && <div className="qb-inline"><Button size="sm" variant="outline" onClick={()=>
        open('Edit question',props=><BankQuestionForm {...props} group={group} question={question} section={section}/>)}>Edit question</Button></div>}
    </article>)}
  </article>;
}

function BankChoices({ label, data }: { label: string; data: JsonValue }) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.options)) return null;
  const choices = data.options.flatMap(option => option && typeof option === 'object' && !Array.isArray(option)
    && typeof option.key === 'string' ? [{ key: option.key, text: typeof option.text === 'string' ? option.text : '' }] : []);
  if (!choices.length) return null;
  return <details>
    <summary>{label}</summary>
    <ul>{choices.map((choice, index) => <li key={index}><b>{choice.key}</b>{choice.text && ` · ${choice.text}`}</li>)}</ul>
    {typeof data.selectCount === 'number' && <p>Required selections · {data.selectCount}</p>}
    {typeof data.allowReuse === 'boolean' && <p>{data.allowReuse ? 'Choices may be reused.' : 'Each choice can be used once.'}</p>}
  </details>;
}
