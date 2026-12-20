import {Link} from 'react-router-dom';
import type {OwnedHistory} from '../services/domain/contracts';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {formatElapsed} from '../components/exam/ExamRoomFrame';
export function SubjectiveExerciseHistory({title,rows,onClose}:{title:string;rows:OwnedHistory[];onClose:()=>void}){
 return <Modal open title="Practice history" size="md" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>}><h3>{title}</h3>{rows.length?<div className="bu-exercise-history">{[...rows].sort((a,b)=>b.timestamp-a.timestamp).map(r=><article key={r.id}><div><strong>{new Date(r.timestamp).toLocaleString('en-GB')}</strong><small>{r.durationSeconds!==undefined?formatElapsed(r.durationSeconds):'Time unavailable'} · {r.score===undefined?'Awaiting feedback':'Band '+r.score.toFixed(1)}</small></div>{r.submissionPostId?<Link className="btn b4" to={'/workspace/student/forum?post='+encodeURIComponent(r.submissionPostId)}>View</Link>:<span>Saved</span>}</article>)}</div>:<p>No previous submissions for this exercise.</p>}</Modal>;
}
