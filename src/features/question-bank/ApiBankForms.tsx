import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Feedback } from '../../components/ui/Feedback';
import {
  bankSkills, bankUsesSharedChoices,
  type BankCommand, type BankGroup, type BankGroupInput, type BankKind, type BankQuestion,
  type BankQuestionInput, type BankSection, type BankSectionInput, type BankSkill, type BankTest, type BankTestInput,
} from '../../services/domain/adminQuestionBank';
import { catalogueQuestionTypes, isCatalogueQuestionType, type CatalogueQuestionType } from '../../services/domain/practiceCatalogue';
import type { JsonValue } from '../../types/common';
import { Field } from './EditorFields';
import { ApiMediaPicker } from './ApiMediaPicker';

export type BankFormProps = { submit: (command: BankCommand) => void; busy: boolean };
export const bankSkillLabel = (skill: BankSkill) => skill === 'READING' ? 'Reading' : 'Listening';

function SkillField({ value, change, disabled }: { value: BankSkill; change: (skill: BankSkill) => void; disabled: boolean }) {
  return <Field name="Skill"><select className="inp" value={value} disabled={disabled} onChange={event=>change(event.target.value === 'LISTENING' ? 'LISTENING' : 'READING')}>
    {bankSkills.map(skill=><option key={skill} value={skill}>{bankSkillLabel(skill)}</option>)}
    <option disabled>Writing</option><option disabled>Speaking</option>
  </select></Field>;
}

export function BankMetadataForm({ kind, item, submit, busy }: BankFormProps & { kind: BankKind; item?: BankTest | BankSection }) {
  const test = item && 'sections' in item ? item : undefined;
  const section = item && 'groups' in item ? item : undefined;
  const [title,setTitle] = useState(item?.title ?? '');
  const [skill,setSkill] = useState<BankSkill>(item?.skill ?? 'READING');
  const [topic,setTopic] = useState(test?.topic ?? '');
  const [passage,setPassage] = useState(section?.contentText ?? '');
  const [audio,setAudio] = useState(section?.audioUrl ?? '');
  const [uploading,setUploading] = useState(false);
  const canChangeSkill = !item || item.editMode === 'FULL' && (test ? !test.sections.length : !section?.practiceTestId);

  function save(event: FormEvent) {
    event.preventDefault();
    if (uploading) return;
    const name = title.trim(), nextTopic = topic.trim() || null, contentText = passage.trim() ? passage : null, audioUrl = audio.trim() || null;
    if (kind === 'test') {
      if (!test) return submit({ action: 'createTest', input: { title: name, skill, ...(nextTopic && { topic: nextTopic }) } });
      const input: Partial<BankTestInput> = {};
      if (name !== test.title) input.title = name;
      if (canChangeSkill && skill !== test.skill) input.skill = skill;
      if (nextTopic !== test.topic) input.topic = nextTopic;
      submit({ action: 'updateTest', id: test.id, input });
    } else {
      if (!section) return submit({ action: 'createSection', input: { title: name, skill, ...(contentText && { contentText }), ...(audioUrl && { audioUrl }) } });
      const input: Partial<BankSectionInput> = {};
      if (name !== section.title) input.title = name;
      if (canChangeSkill && skill !== section.skill) input.skill = skill;
      if (contentText !== section.contentText) input.contentText = contentText;
      if (audioUrl !== section.audioUrl) input.audioUrl = audioUrl;
      submit({ action: 'updateSection', id: section.id, input });
    }
  }
  return <form onSubmit={save} className="qb-context">
    <fieldset className="qb-answer-list" disabled={busy}>
      <Field name={kind === 'test' ? 'Test title' : 'Section title'}><input className="inp" required maxLength={200} value={title} onChange={event=>setTitle(event.target.value)}/></Field>
      <SkillField value={skill} change={setSkill} disabled={!canChangeSkill || uploading}/>
      {kind === 'test' ? <>
        <Field name="Topic"><input className="inp" maxLength={100} value={topic} onChange={event=>setTopic(event.target.value)}/></Field>
        <Field name="Source"><input className="inp" disabled placeholder="Source is unavailable in API mode"/></Field>
        <Field name="Tags (comma-separated)"><input className="inp" disabled placeholder="Tags are unavailable in API mode"/></Field>
      </> : <>
        <PlainTextTools/>
        <Field name="Passage or context"><textarea className="inp" rows={8} required={skill==='READING'} maxLength={50000} value={passage} onChange={event=>setPassage(event.target.value)}/></Field>
        <Field name="Existing Backend audio URL"><input className="inp" type="url" maxLength={2048} required={skill==='LISTENING'} disabled={uploading} value={audio} onChange={event=>setAudio(event.target.value)}/></Field>
        {skill==='LISTENING' && <ApiMediaPicker kind="AUDIO" label="Upload audio" attach={setAudio} onBusy={setUploading}/>}
      </>}
      <div className="qb-inline"><Button type="submit" busy={busy} disabled={uploading}>{item ? 'Save changes' : `Create ${kind}`}</Button></div>
    </fieldset>
  </form>;
}

export function PlainTextTools() {
  return <div className="qb-rich-tools" aria-label="Text formatting" title="Rich formatting is unavailable in API mode">
    <button type="button" disabled aria-label="Bold"><b>B</b></button>
    <button type="button" disabled aria-label="Italic"><i>I</i></button>
    <button type="button" disabled aria-label="Underline"><u>U</u></button>
    <select aria-label="Text size" disabled><option>16 px</option></select>
  </div>;
}

type Choice = { key: string; text: string };
function choices(value: JsonValue | undefined, fallbackCount: number): Choice[] {
  return Array.isArray(value) && value.length
    ? value.map(item=>item && typeof item === 'object' && !Array.isArray(item)
      ? { key: typeof item.key === 'string' ? item.key : '', text: typeof item.text === 'string' ? item.text : '' }
      : { key: '', text: '' })
    : Array.from({ length: fallbackCount }, ()=>({ key: '', text: '' }));
}
function ChoiceFields({ value, change, label, min, max, allowEmptyText = false }: {
  value: Choice[]; change: (value: Choice[]) => void; label: string; min: number; max: number; allowEmptyText?: boolean;
}) {
  function update(index: number, key: keyof Choice, text: string) {
    change(value.map((choice, i)=>i === index ? { ...choice, [key]: text } : choice));
  }
  return <div className="qb-answer-list" role="group" aria-label={label}>
    {value.map((choice,index)=><div key={index} className="qb-inline">
      <Field name={`${label} ${index + 1} key`}><input className="inp" required maxLength={10} value={choice.key} onChange={event=>update(index,'key',event.target.value)}/></Field>
      <Field name={`${label} ${index + 1} text`}><input className="inp" required={!allowEmptyText} maxLength={1000} value={choice.text} onChange={event=>update(index,'text',event.target.value)}/></Field>
      <Button size="sm" variant="outline" disabled={value.length <= min} aria-label={`Remove ${label.toLowerCase()} ${index+1}`} onClick={()=>change(value.filter((_,i)=>i!==index))}>Remove</Button>
    </div>)}
    <Button size="sm" variant="outline" disabled={value.length >= max} onClick={()=>change([...value,{ key: '', text: '' }])}>Add {label.toLowerCase()}</Button>
  </div>;
}

function sharedObject(value: JsonValue | undefined) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
}

export function BankGroupForm({ section, group, submit, busy, initialType='GAP_FILLING' }: BankFormProps & { section: BankSection; group?: BankGroup; initialType?:CatalogueQuestionType }) {
  const shared = sharedObject(group?.sharedOptions);
  const [type,setType] = useState<CatalogueQuestionType>(group?.questionType ?? initialType);
  const [instruction,setInstruction] = useState(group?.instruction ?? '');
  const [asJson,setAsJson] = useState(group?.content != null && typeof group.content !== 'string');
  const [content,setContent] = useState(()=>typeof group?.content === 'string' ? group.content : group?.content == null ? '' : JSON.stringify(group.content,null,2));
  const [image,setImage] = useState(group?.imageUrl ?? '');
  const [uploading,setUploading] = useState(false);
  const [options,setOptions] = useState(()=>choices(shared?.options,2));
  const [allowReuse,setAllowReuse] = useState(shared?.allowReuse === true);
  const [error,setError] = useState('');
  const usesShared = bankUsesSharedChoices(type);

  function save(event: FormEvent) {
    event.preventDefault();
    if (uploading) return;
    setError('');
    let display: JsonValue = content.trim() ? content : null;
    if (asJson && content.trim()) {
      try { display = JSON.parse(content) as JsonValue; }
      catch { setError('Group display content must be valid JSON.'); return; }
    }
    const input: BankGroupInput = {
      questionType: type, instruction: instruction.trim(), content: display, imageUrl: image.trim() || null,
      sharedOptions: usesShared ? { options: options.map(option=>({ ...option, key: option.key.trim() })), allowReuse } : null,
    };
    if (!group) return submit({ action: 'createGroup', id: section.id, input });
    const patch: Partial<BankGroupInput> = {};
    for (const key of ['questionType','instruction','content','imageUrl','sharedOptions'] as const) {
      if (JSON.stringify(input[key]) !== JSON.stringify(group[key])) Object.assign(patch, { [key]: input[key] });
    }
    submit({ action: 'updateGroup', id: group.id, sectionId: section.id, questionType: type, input: patch });
  }
  return <form onSubmit={save}>
    <fieldset className="qb-answer-list" disabled={busy}>
      <Field name="Question type"><select className="inp" value={type} disabled={Boolean(group && (section.editMode !== 'FULL' || group.questions.length))} onChange={event=>{
        if (isCatalogueQuestionType(event.target.value)) setType(event.target.value);
      }}>{Object.entries(catalogueQuestionTypes).filter(([key])=>key!=='OTHER').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
      <Field name="Instructions"><textarea className="inp" required rows={3} maxLength={5000} value={instruction} onChange={event=>setInstruction(event.target.value)}/></Field>
      <Field name="Group display content"><textarea className="inp" rows={4} value={content} onChange={event=>setContent(event.target.value)}/></Field>
      <label className="qb-check-option"><input type="checkbox" checked={asJson} onChange={event=>setAsJson(event.target.checked)}/> Edit display content as JSON</label>
      <Field name="Existing Backend image URL"><input className="inp" type="url" maxLength={2048} required={type==='MAP_DIAGRAM'} disabled={uploading} value={image} onChange={event=>setImage(event.target.value)}/></Field>
      <ApiMediaPicker kind="IMAGE" label="Choose illustration" attach={setImage} onBusy={setUploading}/>
      {usesShared && <>
        <ChoiceFields value={options} change={setOptions} label="Shared choice" min={2} max={50} allowEmptyText={type==='MAP_DIAGRAM'}/>
        <label className="qb-check-option"><input type="checkbox" checked={allowReuse} onChange={event=>setAllowReuse(event.target.checked)}/> Allow reuse of shared choices</label>
      </>}
      {error&&<Feedback tone="error">{error}</Feedback>}
      <div className="qb-inline"><Button type="submit" busy={busy} disabled={uploading}>{group ? 'Save group' : 'Add group'}</Button></div>
    </fieldset>
  </form>;
}

export function BankQuestionForm({ section, group, question, submit, busy }: BankFormProps & { section: BankSection; group: BankGroup; question?: BankQuestion }) {
  const type = group.questionType;
  const multi = type === 'MULTIPLE_CHOICE_MULTIPLE', single = type === 'MULTIPLE_CHOICE_SINGLE';
  const hasOptions = multi || single, gap = type === 'GAP_FILLING';
  const truth = type === 'TRUE_FALSE_NOT_GIVEN' || type === 'YES_NO_NOT_GIVEN';
  const [content,setContent] = useState(question?.content ?? '');
  const [explanation,setExplanation] = useState(question?.explanation ?? '');
  const [options,setOptions] = useState(()=>choices(question?.questionData.options,multi ? 3 : 2));
  const [selectCount,setSelectCount] = useState(typeof question?.questionData.selectCount === 'number' ? question.questionData.selectCount : 2);
  const [answer,setAnswer] = useState(()=>String(question?.answerData.value ?? question?.answerData.key ?? ''));
  const [keys,setKeys] = useState<string[]>(()=>Array.isArray(question?.answerData.keys) ? question.answerData.keys.filter((key): key is string=>typeof key==='string') : []);
  const [accepted,setAccepted] = useState(()=>Array.isArray(question?.answerData.accepted) ? question.answerData.accepted.join('\n') : '');
  const bank = (hasOptions ? options : choices(sharedObject(group.sharedOptions)?.options,0))
    .map(option=>({...option,key:option.key.trim()}));

  function changeChoices(next: Choice[]) {
    const available = new Set(next.map(option => option.key.trim()));
    setOptions(next);
    setKeys(current => current.filter(key => available.has(key)));
    setAnswer(current => available.has(current) ? current : '');
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const input: BankQuestionInput = {
      content: content.trim(), explanation: explanation.trim() || null,
      questionData: multi ? { options: bank, selectCount } : single ? { options: bank } : {},
      answerData: multi ? { keys } : truth ? { value: answer } : gap
        ? { accepted: accepted.split(/\r?\n/).map(line=>line.trim()).filter(Boolean) } : { key: answer },
    };
    submit({ action: question ? 'updateQuestion' : 'createQuestion', id: question?.id ?? group.id, sectionId: section.id, input, questionType: type, sharedOptions: group.sharedOptions });
  }

  return <form onSubmit={save}><fieldset className="qb-answer-list" disabled={busy}>
    <Field name="Question text"><textarea className="inp" required maxLength={2000} rows={3} value={content} onChange={event=>setContent(event.target.value)}/></Field>
    {hasOptions && <ChoiceFields label="Choice" min={multi ? 3 : 2} max={10} value={options} change={changeChoices}/>}
    {multi && <>
      <Field name="Number of correct choices"><input className="inp" type="number" min={2} max={Math.min(bank.length-1,9)} required value={selectCount || ''} disabled={section.editMode==='CONTENT_ONLY'} onChange={event=>setSelectCount(Number(event.target.value))}/></Field>
      <div className="qb-answer-list" role="group" aria-label="Correct choices">
        {bank.map((option,i)=>option.key && <label key={i} className="qb-check-option"><input type="checkbox" checked={keys.includes(option.key)} onChange={event=>setKeys(current=>event.target.checked ? [...current,option.key] : current.filter(key=>key!==option.key))}/> {option.key}. {option.text}</label>)}
      </div>
    </>}
    {gap && <Field name="Accepted answers (one per line)"><textarea className="inp" required rows={4} value={accepted} onChange={event=>setAccepted(event.target.value)}/></Field>}
    {!gap && !multi && <Field name="Correct answer"><select className="inp" required value={answer} onChange={event=>setAnswer(event.target.value)}>
      <option value="">Select an answer</option>
      {truth ? (type==='TRUE_FALSE_NOT_GIVEN' ? ['TRUE','FALSE','NOT_GIVEN'] : ['YES','NO','NOT_GIVEN']).map(value=><option key={value} value={value}>{value.replaceAll('_',' ')}</option>)
        : bank.map((option,i)=>option.key && <option key={i} value={option.key}>{option.key}. {option.text}</option>)}
    </select></Field>}
    <Field name="Explanation"><textarea className="inp" rows={3} maxLength={5000} value={explanation} onChange={event=>setExplanation(event.target.value)}/></Field>
    {section.skill==='LISTENING'&&<Field name="Audio timestamp (seconds)"><input className="inp" type="number" disabled placeholder="Unavailable in API mode"/></Field>}
    <div className="qb-inline"><Button type="submit" busy={busy}>{question ? 'Save question' : 'Add question'}</Button></div>
  </fieldset></form>;
}
