import { useId } from 'react';
import { Button } from '../ui/Button';

export function PracticeTextAnswer({ number, value, disabled, change }: {
  number: number; value: string; disabled: boolean; change: (value: string) => void;
}) {
  return <label className="bu-reading-answer-label">Answer {number}
    <input className="inp bu-reading-answer" value={value} disabled={disabled} onChange={event=>change(event.target.value)}/>
  </label>;
}

type Choice = { key: string; label: string; checked: boolean; disabled: boolean };
export function PracticeChoiceAnswers({ choices, select, clear, multiple, limit }: {
  choices: Choice[]; select: (key: string) => void; clear?: { action: () => void; disabled: boolean }; multiple?: boolean; limit?: number;
}) {
  const name = useId();
  return <div className="bu-reading-options">
    {multiple && <p>Choose up to {limit} answers.</p>}
    {choices.map(choice => <label key={choice.key} className="bu-reading-option" data-selected={choice.checked}>
      <input type={multiple ? 'checkbox' : 'radio'} name={name} checked={choice.checked} disabled={choice.disabled}
        onChange={()=>select(choice.key)}/><span>{choice.label}</span>
    </label>)}
    {clear && <Button variant="outline" size="sm" disabled={clear.disabled} onClick={clear.action}>Clear answer</Button>}
  </div>;
}
