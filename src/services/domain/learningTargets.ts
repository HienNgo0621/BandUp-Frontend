export const targetKeys=['Overall','Listening','Reading','Writing','Speaking'] as const;
export type TargetKey=typeof targetKeys[number];
export type LearningTargets={bands:Partial<Record<TargetKey,number>>;examDate:string};
export function parseTargets(value:unknown):LearningTargets|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return;
 const v=value as Record<string,unknown>;
 if(!v.bands||typeof v.bands!=='object'||Array.isArray(v.bands)||typeof v.examDate!=='string'||Object.keys(v).some(k=>!['bands','examDate'].includes(k)))return;
 const bands:LearningTargets['bands']={};
 for(const [key,band] of Object.entries(v.bands)){if(!targetKeys.includes(key as TargetKey)||typeof band!=='number'||!Number.isFinite(band)||band<0||band>9||!Number.isInteger(band*2))return;bands[key as TargetKey]=band;}
 if(v.examDate){if(!/^\d{4}-\d{2}-\d{2}$/.test(v.examDate))return;const d=new Date(v.examDate+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v.examDate)return;}
 return {bands,examDate:v.examDate};
}
export function daysUntil(date:string,now:Date){if(!date)return undefined;const [y,m,d]=date.split('-').map(Number);return Math.round((Date.UTC(y,m-1,d)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000);}
