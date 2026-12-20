import { useState } from 'react';
import {Icon} from './Icon';
import { Input, type InputProps } from './Input';

/** Toggle is anchored to the actual input box, not the outer label/helper row. */
export function PasswordField(props: Omit<InputProps, 'type' | 'trailingAction'>) {
  const [visible, setVisible] = useState(false);
  const name = props.label?.trim().toLowerCase() || 'password';
  return <Input leadingIcon={<Icon name="lock" size={17}/>} {...props} type={visible ? 'text' : 'password'} trailingAction={
    <button type="button" className="password-visibility" aria-label={`${visible ? 'Hide' : 'Show'} ${name}`} disabled={props.disabled} aria-pressed={visible} onClick={() => setVisible(value => !value)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible && <path d="m3 3 18 18"/>}
      </svg>
    </button>}/>;
}
