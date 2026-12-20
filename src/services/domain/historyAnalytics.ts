import type {ReadingReview} from './contracts';
export type AnalyticsCount={total:number;correct:number;incorrect:number;unanswered:number};
export type AnalyticsRow=AnalyticsCount&{label:string};
export type HistoryAnalysis={questionTypes:AnalyticsRow[];parts:AnalyticsRow[];included:number;unavailable:number};
export function summarizeReviews(reviews:(ReadingReview|undefined)[],skill:'Reading'|'Listening'):HistoryAnalysis{
 const types=new Map<string,AnalyticsRow>(),parts=new Map<string,AnalyticsRow>();let included=0,unavailable=0;
 function add(map:Map<string,AnalyticsRow>,label:string,status:'correct'|'incorrect'|'unanswered'){const row=map.get(label)??{label,total:0,correct:0,incorrect:0,unanswered:0};row.total++;row[status]++;map.set(label,row);}
 for(const review of reviews){if(!review){unavailable++;continue;}included++;for(const section of review.sections){const match=/^(?:Passage|Part)\s+([1-4])(?=\s|:|$)/i.exec(section.title.trim());const label=match?`${skill==='Reading'?'Passage':'Part'} ${match[1]}`:section.title||'Unlabelled section';for(const group of section.groups)for(const q of group.questions){add(types,group.type,q.status);add(parts,label,q.status);}}}
 return {questionTypes:[...types.values()].sort((a,b)=>a.label.localeCompare(b.label)),parts:[...parts.values()].sort((a,b)=>a.label.localeCompare(b.label)),included,unavailable};
}
