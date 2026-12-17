import { useId } from 'react';
import { Button } from '../components/ui/Button';
import { practiceAnswerKeys, type AttemptGroup, type AttemptQuestion } from '../services/domain/practiceAttempt';

export function ApiAttemptAnswer({ question, group, values, disabled, set }: {
  question: AttemptQuestion; group: AttemptGroup; values: ReadonlyMap<string, string>;
  disabled: boolean; set: (id: string, answer: string) => void;
}) {
  const name = useId();
  const { control, id, number } = question;
  const value = values.get(id) ?? '';
  const select = (next: string) => { if (!disabled) set(id, next); };
  if (control.kind === 'unsupported') return <p role="note">This question has no supported answer control in API mode.</p>;
  if (control.kind === 'text') return <label className="bu-reading-answer-label">Answer {number}
    <input className="inp bu-reading-answer" aria-label={`Answer ${number}`} value={value} disabled={disabled} onChange={event=>select(event.target.value)}/>
  </label>;
  if (!('choices' in control)) return null;
  const multiple = control.kind === 'keys';
  const picked = multiple ? practiceAnswerKeys(value) : [value];
  const used = new Set(group.allowReuse ? [] : group.questions.filter(other=>other.id !== id).map(other=>values.get(other.id)));
  return <div className="bu-reading-options">
    {multiple && <p>Choose up to {control.limit} answers.</p>}
    {control.choices.map(({ key, text }) => {
      const checked = picked.includes(key);
      return <label key={key} className="bu-reading-option" data-selected={checked}>
        <input type={multiple ? 'checkbox' : 'radio'} name={name} checked={checked}
          disabled={disabled || (!checked && (used.has(key) || (multiple && picked.length >= control.limit)))}
          onChange={()=>{
            if (!multiple) select(key);
            else {
              const keys = checked ? picked.filter(choice=>choice !== key) : [...picked,key];
              select(keys.length ? JSON.stringify(keys) : '');
            }
          }}/><span>{text ? (control.kind === 'value' ? text : `${key}. ${text}`) : key}</span>
      </label>;
    })}
    {!disabled && <Button variant="outline" size="sm" disabled={!value} onClick={()=>select('')}>Clear answer</Button>}
  </div>;
}
