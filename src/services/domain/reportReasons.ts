export const REPORT_REASONS=['Spam or advertising','Harassment or hate speech','Inappropriate content','Misleading or off-topic content','Other'] as const;
export type ReportReason=typeof REPORT_REASONS[number];
export function validReport(reason:unknown,detail:unknown):boolean{
 return typeof reason==='string'&&REPORT_REASONS.some(r=>r===reason)&&typeof detail==='string'&&detail.length<=1000&&(reason!=='Other'||!!detail.trim());
}
