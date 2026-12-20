import type {ObjectiveSkill} from '../services/domain/objectivePractice';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PracticeSignInDialog } from '../components/public/PracticeSignInDialog';
import { useAuth } from '../hooks/useAuth';
import { useRepositoryQuery } from '../hooks/useRepositoryQuery';
import type { WorkspaceReads } from '../services/repositories/revisionAccess';
import { ReadingLibraryLayout } from '../components/public/ReadingLibraryLayout';
import { Button } from '../components/ui/Button';
import { Feedback } from '../components/ui/Feedback';
import { ReadingCatalog } from './RepositoryPracticePage';
const published = (reads: WorkspaceReads) => reads.content.published();
export function RepositoryReadingLibrary({skill='Reading'}:{skill?:ObjectiveSkill}={}) {
  const { user } = useAuth(); const navigate = useNavigate();
  return <div className="public-container reading-library-page">{user?.role==='student'?<ReadingCatalog skill={skill} selected={null} clearSelection={()=>{}} open={id=>navigate(`/workspace/student/practice/${skill.toLowerCase()}?attempt=${encodeURIComponent(id)}`)}/>:<PublicReadingCatalogue skill={skill}/>}</div>;
}
function PublicReadingCatalogue({skill}:{skill:ObjectiveSkill}) {
  const { user } = useAuth(); const q=useRepositoryQuery(published);
  const [selected,setSelected] = useState<{ id: string; title: string } | null>(null);
  const close = useCallback(()=>setSelected(null),[]);
  if(q.state.status==='loading')return <p role="status">Loading practice activities…</p>;
  if(q.state.status==='error')return <><Feedback tone="error">{q.state.error.message}</Feedback><Button variant="outline" onClick={()=>void q.refresh()}>Try again</Button></>;
  const list=q.state.value.data.filter(s=>s.skill===skill&&s.readingReady===true);
  return <><ReadingLibraryLayout skill={skill} items={list} action={set=>!user?<Button size="sm" onClick={()=>setSelected({id:set.id,title:set.title})}>Start</Button>:<span>Student accounts can start activities.</span>}/>
    {!user&&<PracticeSignInDialog title={selected?.title ?? null} destination={selected ? { pathname:`/workspace/student/practice/${skill.toLowerCase()}`, search:`?set=${encodeURIComponent(selected.id)}` } : undefined} onClose={close}/>}
  </>;
}
