import {useRepositoryQuery} from '../../hooks/useRepositoryQuery';
import type {WorkspaceReads} from '../../services/repositories/revisionAccess';
import {storedVolunteerTier,volunteerTierFromGrades} from '../../services/domain/volunteerAchievement';
const readGrades=(reads:WorkspaceReads)=>reads.grading.mine();
export function TeacherAchievement({teacherId,labels}:{teacherId:string;labels:(string|undefined)[]}){
 const q=useRepositoryQuery(readGrades);
 const stored=storedVolunteerTier(...labels);
 const tier=stored??(q.state.status==='ready'?volunteerTierFromGrades(q.state.value.data,teacherId):undefined);
 if(!tier)return null;
 return <small className="profile-role bu-profile-achievement" data-tier={tier.toLowerCase()} title={stored?'Recorded volunteer achievement':'Volunteer achievement based on distinct graded submissions'}>{tier} volunteer</small>;
}
