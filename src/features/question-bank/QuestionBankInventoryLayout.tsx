import type { ReactNode } from 'react';
import { Card } from '../../components/ui/Card';
import '../../styles/question-bank-inventory.css';

export function QuestionBankInventoryLayout({ actions, children }: { actions: ReactNode; children: ReactNode }) {
  return <section className="qb-inventory">
    <div className="qb-inventory-create"><h1>Question Bank</h1><div className="qb-inline">{actions}</div></div>
    {children}
  </section>;
}

export function QuestionBankTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return <Card className="qb-inventory-list"><div className="qb-inventory-scroll" tabIndex={0} role="region" aria-label={label}>
    <table><thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div></Card>;
}
