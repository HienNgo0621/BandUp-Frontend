export function OverallBandField({band}:{band:string}) {
  return <div className="bu-overall-calculated"><span className="bu-overall-caption">Overall band <small>Calculated automatically</small></span><output aria-label="Overall band" aria-live="polite">{band || '—'}</output><small>{band?'Average of the four criteria, rounded to the nearest 0.5.':'Select all four criterion scores to calculate the band.'}</small></div>;
}
