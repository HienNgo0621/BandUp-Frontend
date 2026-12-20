import { forwardRef, useId, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingAction?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, leadingIcon, trailingAction, className = '', id, ...props },
  ref,
) {
  const generatedId = useId().replace(/:/g, '');
  const inputId = id ?? `bandup-input-${generatedId}`;
  const [nativeError,setNativeError]=useState('');
  const message=error||nativeError;
  const helperId = `${inputId}-helper`;

  return (
    <div className="input-field">
      {label ? (
        <label className="input-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <div className="input-control-wrap">
        {leadingIcon ? <span className="input-leading-icon">{leadingIcon}</span> : null}
        <input
          ref={ref}
          id={inputId}
          className={['inp', leadingIcon ? 'inp-with-icon' : '', trailingAction ? 'inp-with-action' : '', className].filter(Boolean).join(' ')}
          aria-invalid={message ? true : undefined}
          aria-describedby={helperText || message ? helperId : undefined}
          {...props}
          onInvalid={e=>{const field=e.currentTarget;setNativeError(field.validity.valueMissing?`${label??'This field'} is required.`:field.validity.typeMismatch?`Enter a valid ${label?.toLowerCase()??'value'}.`:field.validationMessage);props.onInvalid?.(e);}}
          onChange={e=>{setNativeError('');props.onChange?.(e);}}
        />
        {trailingAction ? <span className="input-trailing-action">{trailingAction}</span> : null}
      </div>
      {message ? (
        <p id={helperId} className="input-error" role="alert">
          {message}
        </p>
      ) : helperText ? (
        <p id={helperId} className="input-helper">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
