import type { ReactNode } from 'react';
import { Icon } from './Icon';

export type FeedbackTone = 'success' | 'info' | 'warning' | 'error';
const icons = { success: 'check', info: 'info', warning: 'alert-circle', error: 'alert-circle' } as const;
/** Inline operation feedback. Tone is selected by the caller, never inferred from wording. */
export function Feedback({ tone, children }: { tone: FeedbackTone; children: ReactNode }) {
  return <div className={`feedback feedback-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
    <Icon name={icons[tone]} size={18} aria-hidden="true"/><div className="feedback-content">{children}</div>
  </div>;
}
