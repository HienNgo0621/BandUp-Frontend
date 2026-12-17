import { PracticeChoiceAnswers, PracticeTextAnswer } from '../components/exam/PracticeAnswerControls';
import { practiceAnswerKeys, type AttemptGroup, type AttemptQuestion } from '../services/domain/practiceAttempt';

export function ApiAttemptAnswer({ question, group, values, disabled, set }: {
  question: AttemptQuestion; group: AttemptGroup; values: ReadonlyMap<string, string>;
  disabled: boolean; set: (id: string, answer: string) => void;
}) {
  const { control, id, number } = question;
  const value = values.get(id) ?? '';
  const select = (next: string) => { if (!disabled) set(id, next); };
  if (control.kind === 'unsupported') return <p role="note">This question has no supported answer control in API mode.</p>;
  if (control.kind === 'text') return <PracticeTextAnswer number={number} value={value} disabled={disabled} change={select}/>;
  if (!('choices' in control)) return null;
  const multiple = control.kind === 'keys';
  const picked = multiple ? practiceAnswerKeys(value) : [value];
  const used = new Set(group.allowReuse ? [] : group.questions.filter(other=>other.id !== id).map(other=>values.get(other.id)));
  const choices = control.choices.map(({ key, text }) => {
    const checked = picked.includes(key);
    return { key, checked, label: text ? (control.kind === 'value' ? text : `${key}. ${text}`) : key,
      disabled: disabled || (!checked && (used.has(key) || (multiple && picked.length >= control.limit))) };
  });
  function change(key: string) {
    if (!multiple) return select(key);
    const keys = picked.includes(key) ? picked.filter(choice=>choice !== key) : [...picked,key];
    select(keys.length ? JSON.stringify(keys) : '');
  }
  return <PracticeChoiceAnswers choices={choices} select={change} clear={!disabled ? { action:()=>select(''), disabled:!value } : undefined}
    multiple={multiple} limit={multiple ? control.limit : undefined}/>;
}
