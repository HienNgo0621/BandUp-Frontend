export type VolunteerTier='Bronze'|'Silver'|'Gold'|'Platinum';
// Provisional local policy. Change only after product approval.
export const VOLUNTEER_GRADE_THRESHOLDS={Bronze:10,Silver:25,Gold:50,Platinum:100} as const;
const tiers=['Platinum','Gold','Silver','Bronze'] as const;
export function storedVolunteerTier(...labels:(string|undefined)[]):VolunteerTier|undefined{
 return tiers.find(t=>labels.some(label=>label?.trim().toLowerCase()===`${t.toLowerCase()} volunteer`));
}
export function volunteerTierFromGrades(grades:readonly {id:string;teacherId:string;submissionId:string}[],teacherId:string):VolunteerTier|undefined{
 const count=new Set(grades.filter(g=>g.teacherId===teacherId&&g.id&&g.submissionId).map(g=>g.submissionId)).size;
 return tiers.find(t=>count>=VOLUNTEER_GRADE_THRESHOLDS[t]);
}
