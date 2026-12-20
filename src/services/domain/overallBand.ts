/** BandUp estimated Writing/Speaking band: four equally weighted rubric scores,
 * rounded to the nearest half band (quarter ties round up). Not a full IELTS overall score. */
export function calculateOverallBand(scores: readonly number[]): number | null {
  if (scores.length !== 4 || !scores.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 9 && Number.isInteger(n * 2))) return null;
  return Math.round(scores.reduce((sum, n) => sum + n, 0) / 2) / 2;
}
export function rubricBandFromFields(fields: readonly string[]): string {
  if (fields.length !== 4 || fields.some(v => !v.trim())) return '';
  return calculateOverallBand(fields.map(Number))?.toFixed(1) ?? '';
}
