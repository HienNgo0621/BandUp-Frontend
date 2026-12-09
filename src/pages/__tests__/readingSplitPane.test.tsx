import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PracticeSectionView } from '../../services/domain/contracts';
import { ReadingSplitPane } from '../ReadingSplitPane';

const sections: PracticeSectionView[] = [
  { id: 'p1', title: 'First passage', content: 'First passage text.', instructions: 'Read and answer.', groups: [
    { id: 'g1', type: 'Short Answer', startQuestionNumber: 1, questions: [{ id: '__proto__', number: 1, prompt: 'First question?' }] },
  ] },
  { id: 'p2', title: 'Second passage', content: 'Second passage text.', groups: [
    { id: 'g2', type: 'True / False / Not Given', startQuestionNumber: 2, questions: [{ id: 'constructor', number: 2, prompt: 'Second question?', options: ['True', 'False', 'Not Given'] }] },
  ] },
];
const actions = <button type="button">Save answers</button>;

describe('Reading split room', () => {
  it('separates the passage from editable questions and retains accessible labels', () => {
    const onChange = vi.fn();
    render(<ReadingSplitPane sections={sections} values={new Map()} disabled={false} onChange={onChange} actions={actions}/>);
    const passage = screen.getByRole('region', { name: 'Reading passage' });
    const questions = screen.getByRole('region', { name: 'Answer questions' });
    expect(within(passage).getByText('First passage text.')).toBeInTheDocument();
    expect(within(passage).queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.change(within(questions).getByRole('textbox', { name: 'Answer 1' }), { target: { value: 'new answer' } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('__proto__', 'new answer');
    expect(screen.queryByRole('button', { name: 'Save answers' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Options'}));
    fireEvent.click(screen.getByRole('button',{name:/Go to submission page/}));
    expect(screen.getByRole('button', { name: 'Save answers' })).toBeInTheDocument();
  });
  it('jumps to the requested passage/question without losing answers held by the parent', () => {
    const values = new Map([['__proto__', 'first answer'], ['constructor', 'False']]); const onChange = vi.fn();
    render(<ReadingSplitPane sections={sections} values={values} disabled={false} onChange={onChange} actions={actions}/>);
    expect(screen.queryByRole('button', { name: 'Go to question 2, Part 2, answered' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Part 2$/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Go to question 2, Part 2, answered' }));
    expect(screen.getByText('Second passage text.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'False' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Go to question 2, Part 2, answered' })).toHaveAttribute('aria-current', 'step');
    fireEvent.click(screen.getByRole('button', { name: /^Part 1$/ }));
    expect(screen.getByRole('textbox', { name: 'Answer 1' })).toHaveValue('first answer');
    expect(onChange).not.toHaveBeenCalled();
  });
  it('uses a keyboard-operable, bounded splitter and independent text-size controls', () => {
    render(<ReadingSplitPane sections={sections} values={new Map()} disabled={false} onChange={vi.fn()} actions={actions}/>);
    const divider = screen.getByRole('separator', { name: 'Resize reading panels' });
    expect(divider).toHaveAttribute('aria-valuenow', '50');
    fireEvent.keyDown(divider, { key: 'ArrowRight' }); expect(divider).toHaveAttribute('aria-valuenow', '55');
    fireEvent.keyDown(divider, { key: 'End' }); fireEvent.keyDown(divider, { key: 'ArrowRight' }); expect(divider).toHaveAttribute('aria-valuenow', '70');
    fireEvent.keyDown(divider, { key: 'Home' }); fireEvent.keyDown(divider, { key: 'ArrowLeft' }); expect(divider).toHaveAttribute('aria-valuenow', '30');
    fireEvent.doubleClick(divider); expect(divider).toHaveAttribute('aria-valuenow', '50');
    fireEvent.click(screen.getByRole('button',{name:'Options'}));
    fireEvent.click(screen.getByRole('button',{name:/Text size/}));
    const bigger=screen.getByRole('button',{name:'Extra large'});fireEvent.click(bigger);expect(bigger).toHaveAttribute('aria-pressed','true');
    expect(document.querySelector('.exam-frame')).toHaveStyle('--exam-font: 22px');
  });
  it('marks saved and unsaved answers from the supplied projection and respects disabled editing', () => {
    const onChange = vi.fn();
    const view = render(<ReadingSplitPane sections={sections} values={new Map()} disabled={true} onChange={onChange} actions={actions}/>);
    expect(screen.getByRole('textbox', { name: 'Answer 1' })).toBeDisabled();
    expect(screen.getByText('0/2 answered')).toBeInTheDocument();
    view.rerender(<ReadingSplitPane sections={sections} values={new Map([['__proto__', 'filled']])} disabled={false} onChange={onChange} actions={actions}/>);
    expect(screen.getByText('1/2 answered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to question 1, Part 1, answered' })).toHaveAttribute('data-answered','true');
    expect(onChange).not.toHaveBeenCalled();
  });
});
