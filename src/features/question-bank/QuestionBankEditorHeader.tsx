import type { ReactNode } from 'react';
import {Button} from '../../components/ui/Button';
import {Icon} from '../../components/ui/Icon';
import './question-bank-editor.css';

export function QuestionBankEditorHeader({ close, disabled, status, children }: {
  close: () => void; disabled?: boolean; status?: ReactNode; children: ReactNode;
}) {
  return <header className="qb-editor-header">
    <div className="qb-editor-title"><Button variant="outline" size="sm" className="qb-back-button" onClick={close} disabled={disabled} leftIcon={<Icon name="chevron-left" size={16}/>}>Question Bank</Button>{status}</div>
    {children}
  </header>;
}
