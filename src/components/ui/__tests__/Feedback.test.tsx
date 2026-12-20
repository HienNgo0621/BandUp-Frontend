import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Feedback } from '../Feedback';
describe('inline feedback', () => {
  it.each(['success', 'info', 'warning'] as const)('announces %s without relying on color', tone => {
    render(<Feedback tone={tone}>Operation message</Feedback>);
    expect(screen.getByRole('status')).toHaveClass(`feedback-${tone}`);
    expect(screen.getByRole('status')).toHaveTextContent('Operation message');
  });
  it('announces errors as alerts', () => {
    render(<Feedback tone="error">Unable to save</Feedback>);
    expect(screen.getByRole('alert')).toHaveClass('feedback-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to save');
  });
});
