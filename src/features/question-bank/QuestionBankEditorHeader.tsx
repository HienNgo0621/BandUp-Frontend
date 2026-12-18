import type { ReactNode } from 'react';
import './question-bank-editor.css';

export function QuestionBankEditorHeader({ close, disabled, status, children }: {
  close: () => void; disabled?: boolean; status?: ReactNode; children: ReactNode;
}) {
  return <header className="qb-editor-header">
    <div className="qb-editor-title"><button type="button" onClick={close} disabled={disabled}>← Question Bank</button>{status}</div>
    {children}
  </header>;
}
