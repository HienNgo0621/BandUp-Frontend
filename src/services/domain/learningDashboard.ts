export const learningSkills=['Listening','Reading','Writing','Speaking'] as const;
export type LearningSkill=typeof learningSkills[number];
export type DashboardRecord={id:string;skill:string;date:number;duration?:number;status:'in_progress'|'completed'};
export const dayKey=(value:Date|number)=>{const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export function completedRecords(rows:readonly DashboardRecord[]){const seen=new Set<string>();return rows.filter(r=>{if(r.status!=='completed'||seen.has(r.id)||!Number.isFinite(r.date)||r.date<=0)return false;seen.add(r.id);return true;});}
export function distribution(rows:readonly DashboardRecord[]){const completed=completedRecords(rows);return learningSkills.map(skill=>({skill,count:completed.filter(r=>r.skill===skill).length}));}
export function weekDays(value:Date){const d=new Date(value.getFullYear(),value.getMonth(),value.getDate());d.setDate(d.getDate()-(d.getDay()+6)%7);return Array.from({length:7},(_,i)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+i));}
export function dayStats(rows:readonly DashboardRecord[],day:Date){const records=completedRecords(rows).filter(r=>dayKey(r.date)===dayKey(day));const durations=records.flatMap(r=>typeof r.duration==='number'&&Number.isFinite(r.duration)&&r.duration>=0?[r.duration]:[]);return {records,counts:learningSkills.map(skill=>records.filter(r=>r.skill===skill).length),duration:durations.length?durations.reduce((a,b)=>a+b,0):undefined};}
