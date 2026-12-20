import type { ApplicationReceipt } from '../../runtime/developmentApplications';
import { Icon } from '../ui/Icon';

const date = (value: number) => new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(value);
export function ApplicationStatusCard({ receipt }: { receipt: ApplicationReceipt }) {
  const approved = receipt.status === 'approved';
  const pending = receipt.status === 'pending';
  return <section className={`login-application-status is-${receipt.status}`} role="status" aria-live="polite">
    <div className="login-application-status-heading"><span className="login-status-icon"><Icon name={approved?'check':pending?'clock':'alert-circle'} size={19}/></span><div><small>APPLICATION STATUS</small><strong>{approved?'Approved':pending?'Pending review':'Not approved'}</strong></div></div>
    <p>{approved?'Your application has been approved. Select Log in above to continue.':pending?'Your application is awaiting review. You can check again later.':'Your application was not approved. Your teacher account remains pending and has not been activated.'}</p>
    <dl><div><dt>Submitted</dt><dd>{date(receipt.submittedAt)}</dd></div>{receipt.decidedAt!=null&&<div><dt>Reviewed</dt><dd>{date(receipt.decidedAt)}</dd></div>}</dl>
    {receipt.decisionReason && <div className="login-review-note"><b>Review note</b><p>{receipt.decisionReason}</p></div>}
  </section>;
}
