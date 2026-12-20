import type {DomainSnapshot} from './schema';
import type {User} from '../../types/user';
export type TeacherProfessionalProfile={phone:string;ieltsBand:string;certificateType:string;experience:string;qualifications:string};
const limits={phone:40,ieltsBand:20,certificateType:120,experience:1000,qualifications:4000} as const;
export function parseTeacherProfessionalProfile(value:unknown):TeacherProfessionalProfile|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==5||Object.keys(limits).some(k=>typeof v[k]!=='string'))return null;
 const result=Object.fromEntries(Object.keys(limits).map(k=>[k,(v[k] as string).trim()])) as TeacherProfessionalProfile;
 if((Object.keys(limits) as (keyof TeacherProfessionalProfile)[]).some(k=>result[k].length>limits[k]))return null;
 if(result.ieltsBand&&!/^(?:[0-8](?:\.0|\.5)?|9(?:\.0)?)$/.test(result.ieltsBand))return null;
 return result;
}
export function teacherProfessionalProfile(snapshot:DomainSnapshot,user:User):TeacherProfessionalProfile{
 const d=user.profile?.details;
 const saved=parseTeacherProfessionalProfile(d?.bandupProfessionalProfile);if(saved)return saved;
 const field=(k:string)=>typeof d?.[k]==='string'?String(d[k]):'';
 const apps=snapshot.applications.filter(a=>a.ownerId===user.id);
 return {phone:field('bandupContactPhone'),ieltsBand:field('IELTS'),certificateType:field('Certificate'),experience:field('bandupProfileBio'),qualifications:apps.length===1?apps[0].qualification:''};
}
