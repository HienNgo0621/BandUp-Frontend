import type { ReactNode } from 'react';

const statuses = [
  { key: 'correct', label: 'Correct', symbol: '✓' },
  { key: 'incorrect', label: 'Incorrect', symbol: '×' },
  { key: 'unanswered', label: 'Unanswered', symbol: '–' },
] as const;

type Counts = Partial<Record<typeof statuses[number]['key'], number>>;

export function PracticeResultSummary({ label, score, accuracy, elapsed, band, counts }: {
  label: string;
  score: ReactNode;
  accuracy: ReactNode;
  elapsed: ReactNode;
  band?: { label: string; value: ReactNode };
  counts: Counts;
}) {
  return <div className="bu-r-summary" aria-label={label}>
    <div className="bu-r-overview">
      <div><span>Score</span><strong>{score}</strong></div>
      <div><span>Accuracy</span><strong>{accuracy}</strong></div>
      <div><span>Elapsed time</span><strong>{elapsed}</strong></div>
      {band && <div><span>{band.label}</span><strong>{band.value}</strong></div>}
    </div>
    {statuses.map(({key, label, symbol}) => <section className="bu-r-stat-card" key={key} data-status={key} aria-label={`${label}: ${counts[key] ?? '—'}`}>
      <span className="bu-r-sign" aria-hidden="true">{symbol}</span><span>{label}</span><strong>{counts[key] ?? '—'}</strong><small>questions</small>
    </section>)}
  </div>;
}
