import { useCallback, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/DesignSystem';
import { RemotePracticeAudio } from '../../components/exam/ListeningAudio';
import { useApiAction } from '../../hooks/useApiAction';
import { useApiRead } from '../../hooks/useApiRead';
import { bankMove } from '../../services/domain/adminQuestionBank';
import { forumStatuses, writingCategories, type AdminForumRepository, type AdminForumSection, type ForumQuestionInput, type ForumSectionInput, type ForumSkill } from '../../services/repositories/apiForum';
import { BankIssue, BankPagination } from './ApiBankControls';
import { QuestionBankInventoryLayout, QuestionBankTable } from './QuestionBankInventoryLayout';
import { QuestionBankEditorHeader } from './QuestionBankEditorHeader';
import { ApiMediaPicker } from './ApiMediaPicker';
import { Field } from './EditorFields';

const name = (skill:ForumSkill) => skill==='WRITING'?'Writing':'Speaking';
const categories = (part:number):readonly string[] => writingCategories[part-1] ?? [];

function SectionForm({ current, save, busy }: {current?:AdminForumSection;save:(value:ForumSectionInput)=>void;busy:boolean}) {
  const [title,setTitle]=useState(current?.title ?? '');
  const [skill,setSkill]=useState<ForumSkill>(current?.skill ?? 'WRITING');
  const [part,setPart]=useState(current?.part ?? 1);
  const [category,setCategory]=useState(current?.category ?? '');
  const [cover,setCover]=useState(current?.cover ?? '');
  const [uploading,setUploading]=useState(false);
  const locked=Boolean(current && current.status!=='DRAFT');
  return <form onSubmit={event=>{
    event.preventDefault();
    if (!busy && !uploading) save({title,skill,part,category:skill==='WRITING'?category:null,coverImageUrl:cover.trim()||null});
  }}>
    <fieldset className="qb-answer-list" disabled={busy}>
      <Field name="Section title"><input className="inp" value={title} required maxLength={200} onChange={event=>setTitle(event.target.value)}/></Field>
      <Field name="Skill"><select className="inp" disabled={locked||Boolean(current?.questions.length)} value={skill} onChange={event=>{
        setSkill(event.target.value==='SPEAKING'?'SPEAKING':'WRITING');setPart(1);setCategory('');
      }}><option value="WRITING">Writing</option><option value="SPEAKING">Speaking</option></select></Field>
      <Field name={skill==='WRITING'?'Task':'Part'}><select className="inp" value={part} disabled={locked} onChange={event=>{
        setPart(Number(event.target.value));setCategory('');
      }}>{(skill==='WRITING'?[1,2]:[1,2,3]).map(value=><option key={value}>{value}</option>)}</select></Field>
      {skill==='WRITING' && <Field name="Category"><select className="inp" required value={category} onChange={event=>setCategory(event.target.value)}>
        <option value="">Choose a category</option>{categories(part).map(value=><option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}
      </select></Field>}
      <Field name="Cover URL"><input className="inp" type="url" disabled={uploading} value={cover} maxLength={2048} onChange={event=>setCover(event.target.value)}/></Field>
      <ApiMediaPicker kind="IMAGE" label="Choose cover image" attach={setCover} onBusy={setUploading}/>
      <Button type="submit" busy={busy} disabled={uploading}>{current?'Save section':'Create section'}</Button>
    </fieldset>
  </form>;
}

function QuestionForm({ section, question, save, busy }: {
  section:AdminForumSection;question?:AdminForumSection['questions'][number];save:(value:ForumQuestionInput)=>void;busy:boolean;
}) {
  const [content,setContent]=useState(question?.content??'');
  const [image,setImage]=useState(question?.image??'');
  const [audio,setAudio]=useState(question?.audio??'');
  const [cue,setCue]=useState(question?.cueCard??'');
  const [limit,setLimit]=useState(question?.limit?.toString()??'');
  const [uploading,setUploading]=useState(false);
  const speaking=section.skill==='SPEAKING', chart=!speaking&&section.part===1;
  return <form onSubmit={event=>{
    event.preventDefault();
    if (!busy && !uploading) save({content,...(chart&&{imageUrl:image.trim()||null}),
      ...(speaking&&{examinerAudioUrl:audio.trim()||null}),...(speaking&&section.part===2&&{cueCard:cue.trim()||null}),
      ...(speaking&&limit&&{timeLimitSeconds:Number(limit)})});
  }}>
    <fieldset className="qb-answer-list" disabled={busy}>
      <Field name="Prompt"><textarea className="inp" rows={6} required maxLength={5000} value={content} onChange={event=>setContent(event.target.value)}/></Field>
      {chart&&<>
        <Field name="Illustration URL"><input type="url" className="inp" disabled={uploading} maxLength={2048} value={image} onChange={event=>setImage(event.target.value)}/></Field>
        <ApiMediaPicker kind="IMAGE" label="Choose illustration" attach={setImage} onBusy={setUploading}/>
      </>}
      {speaking&&<>
        {section.part===2&&<Field name="Cue card"><textarea className="inp" maxLength={1000} value={cue} onChange={event=>setCue(event.target.value)}/></Field>}
        <Field name="Time limit (seconds)"><input type="number" min={10} max={600} className="inp" value={limit} onChange={event=>setLimit(event.target.value)}/></Field>
        <Field name="Examiner audio URL"><input type="url" className="inp" disabled={uploading} maxLength={2048} value={audio} onChange={event=>setAudio(event.target.value)}/></Field>
        <ApiMediaPicker kind="AUDIO" label="Upload examiner audio" attach={setAudio} onBusy={setUploading}/>
      </>}
      <Button type="submit" busy={busy} disabled={uploading}>{question?'Save question':'Add question'}</Button>
    </fieldset>
  </form>;
}

export function ApiForumBank({ repository, navigation, createMock }: {repository:AdminForumRepository;navigation:ReactNode;createMock:ReactNode}) {
  const [selected,setSelected]=useState<string>();
  const [create,setCreate]=useState(false);
  const [filter,setFilter]=useState({q:'',page:1,skill:'',status:''});
  const action=useApiAction();
  const load=useCallback((signal:AbortSignal)=>repository.list({ page:filter.page,q:filter.q,
    skill:filter.skill==='WRITING'||filter.skill==='SPEAKING'?filter.skill:undefined,
    status:forumStatuses.find(value=>value===filter.status) },signal),[repository,filter]);
  const {result,retry}=useApiRead(load,!selected);
  function change(field:'q'|'skill'|'status',value:string) {setFilter(old=>({...old,[field]:value,page:1}));}
  if (selected) return <ForumSectionEditor key={selected} id={selected} repository={repository} back={()=>{retry();setSelected(undefined);}}/>;
  const data=result?.ok?result.value:undefined;
  return <QuestionBankInventoryLayout actions={<>{createMock}<Button onClick={()=>{action.clear();setCreate(true);}}>+ Create section</Button></>}>
    <nav className="qb-inline" aria-label="Question Bank collections">{navigation}</nav>
    <Card className="qb-inventory-filters">
      <label>Search<input className="inp" type="search" maxLength={100} value={filter.q} onChange={event=>change('q',event.target.value)}/></label>
      <label>Skill<select className="inp" value={filter.skill} onChange={event=>change('skill',event.target.value)}>
        <option value="">All skills</option><option value="WRITING">Writing</option><option value="SPEAKING">Speaking</option>
      </select></label>
      <label>Status<select className="inp" value={filter.status} onChange={event=>change('status',event.target.value)}>
        <option value="">All statuses</option>{forumStatuses.map(value=><option key={value}>{value}</option>)}
      </select></label>
    </Card>
    {!result ? <p role="status">Loading sections…</p> : !result.ok ? <Card><BankIssue error={result.error}/><Button variant="outline" onClick={retry}>Try again</Button></Card>
      : !data?.items.length ? <Card>No matching Writing or Speaking sections.</Card>
      : <><QuestionBankTable label="Writing and Speaking sections">
        {data.items.map(row=><tr key={row.id}><td><strong>{row.title}</strong><small>{row.category?.replaceAll('_',' ')}</small></td>
          <td>{name(row.skill)} {row.part}</td><td>{row.count}</td><td><StatusBadge status={row.status}/></td>
          <td title="Open the editor to see publication checks">—</td>
          <td><Button size="sm" variant="outline" onClick={()=>setSelected(row.id)} aria-label={`Open ${row.title}`}>View</Button></td></tr>)}
      </QuestionBankTable></>}
    {data && <BankPagination page={data.page} total={data.total} pageSize={data.pageSize} change={page=>setFilter(old=>({...old,page}))}/>}
    <Modal open={create} title="Create section" size="lg" closeOnBackdrop={!action.pending} onClose={()=>{if(!action.pending)setCreate(false);}}>
      {create&&<SectionForm busy={action.pending} save={value=>void action.run(signal=>repository.save(value,undefined,signal),item=>{
        setCreate(false);retry();setSelected(item.id);
      })}/>}
      {action.error&&<BankIssue error={action.error}/>}
    </Modal>
  </QuestionBankInventoryLayout>;
}

function ForumSectionEditor({ id, repository, back }: {id:string;repository:AdminForumRepository;back:()=>void}) {
  const load=useCallback((signal:AbortSignal)=>repository.get(id,signal),[repository,id]);
  const {result,retry}=useApiRead(load);
  const [updated,setUpdated]=useState<AdminForumSection>();
  const [form,setForm]=useState<'section'|'new'|{questionId:string}>();
  const action=useApiAction();
  const section=updated ?? (result?.ok?result.value:undefined);
  const draft=section?.status==='DRAFT';
  const refresh=()=>{setUpdated(undefined);action.clear();retry();};
  const saved=(value:AdminForumSection)=>{setUpdated(value);setForm(undefined);};
  const open=(value:NonNullable<typeof form>)=>{action.clear();setForm(value);};
  const questionId=typeof form==='object' ? form.questionId : undefined;
  const question=section?.questions.find(row=>row.id===questionId);
  return <section className="qb-editor" aria-label="Question Bank editor">
    <QuestionBankEditorHeader close={back} disabled={action.pending} status={section&&<StatusBadge status={section.status}/>}>
      <h1>{section?.title??'Section details'}</h1>
      {section&&<div className="qb-header-actions">
        <Button variant="outline" disabled={action.pending} onClick={()=>open('section')}>Edit section</Button>
        <Button disabled={action.pending || (section.status!=='ACTIVE'&&!section.ready)} onClick={()=>{
          const target=section.status==='ACTIVE'?'INACTIVE':'ACTIVE';
          if (window.confirm(target==='ACTIVE'?'Publish this section?':'Archive this section and close interactions?')) {
            void action.run(signal=>repository.status(section,target,signal),saved);
          }
        }}>{section.status==='ACTIVE'?'Archive':'Publish'}</Button>
        {section.status==='DRAFT'&&!section.publishedAt&&<Button variant="outline" disabled={action.pending} onClick={()=>{
          if (window.confirm('Delete this draft section and its questions?')) void action.run(signal=>repository.remove(section,signal),back);
        }}>Delete section</Button>}
      </div>}
    </QuestionBankEditorHeader>
    {!result&&!section&&<p role="status">Loading section…</p>}
    {result&&!result.ok&&!section&&<><BankIssue error={result.error}/><Button variant="outline" onClick={refresh}>Try again</Button></>}
    {section&&<>
      <div className="qb-workspace">
        <Card className="qb-context"><h2>{name(section.skill)} {section.part}</h2>
          {section.cover&&<img src={section.cover} alt="Section cover" referrerPolicy="no-referrer"/>}
          <p>{section.submissionCount} submissions</p>
          {!!section.issues.length&&<ul className="qb-issues">{section.issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul>}
        </Card>
        <Card className="qb-builder"><h2>Question builder</h2>
          {section.questions.map((row,index)=><article key={row.id} className="qb-preview-group">
            <h3>{row.order}. {row.content}</h3>
            {row.image&&<img src={row.image} alt="Question illustration" referrerPolicy="no-referrer"/>}
            {row.cueCard&&<p>{row.cueCard}</p>}
            {row.audio&&<RemotePracticeAudio url={row.audio}/>}
            <div className="qb-inline">
              <Button size="sm" variant="outline" disabled={action.pending} onClick={()=>open({questionId:row.id})}>Edit question</Button>
              {([-1,1] as const).map(delta=><Button key={delta} size="sm" variant="outline" disabled={!draft||action.pending||index+delta<0||index+delta>=section.questions.length}
                onClick={()=>void action.run(signal=>repository.order(section,bankMove(section.questions.map(item=>item.id),index,delta),signal),saved)}>
                {delta===-1?'Move up':'Move down'}</Button>)}
              <Button size="sm" variant="outline" disabled={!draft||action.pending} onClick={()=>{
                if (window.confirm('Delete this question?')) void action.run(signal=>repository.removeQuestion(section,row.id,signal),saved);
              }}>Delete question</Button>
            </div>
          </article>)}
          <Button disabled={!draft||action.pending||((section.skill==='WRITING'||section.part===2)&&section.questions.length>0)}
            onClick={()=>open('new')}>+ Add question</Button>
        </Card>
      </div>
      <Modal open={form!==undefined} title={form==='section'?'Edit section':question?'Edit question':'Add question'} size="lg"
        closeOnBackdrop={!action.pending} onClose={()=>{if(!action.pending)setForm(undefined);}}>
        {form==='section'?<SectionForm current={section} busy={action.pending} save={value=>void action.run(signal=>repository.save(value,section,signal),saved)}/>
          : form&&<QuestionForm section={section} question={question} busy={action.pending}
            save={value=>void action.run(signal=>repository.saveQuestion(section,value,question?.id,signal),saved)}/>}
        {action.error&&<BankIssue error={action.error}/>}
      </Modal>
      {action.error&&!form&&<><BankIssue error={action.error}/><Button variant="outline" onClick={refresh}>Refresh section</Button></>}
    </>}
  </section>;
}
