import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { PRACTICE_CARD_IMAGES } from '../../data/practiceContent';
type Skill = 'Reading'|'Listening'|'Writing'|'Speaking'|'Mock Test';
const icons = { Reading:'book-open', Listening:'headphones', Writing:'pen-line', Speaking:'mic', 'Mock Test':'layers' } as const;
export function ReadingActivityCard({ title, questionCount, source, questionTypes, continuing, children, skill='Reading', description, metadata, label }: { title:string; questionCount?:number; source?:string; questionTypes?:string[]; continuing?:boolean; children:ReactNode; skill?:Skill; description?:string; metadata?:string[]; label?:string }) {
  const details=metadata??[questionCount===undefined?'Questions':`${questionCount} questions`,'Untimed'];
  return <article className="card reading-library-card task-card"><div className="reading-library-visual" style={{backgroundImage:`linear-gradient(120deg,rgba(17,42,30,.42),rgba(17,42,30,.12)),url('${PRACTICE_CARD_IMAGES[skill]}')`}}><span><Icon name={icons[skill]} size={16}/> {skill}</span></div><div className="reading-library-body">
    {continuing&&<span className="reading-continue-status">In progress</span>}{label&&<small className="task-card-label">{label}</small>}
    <h2>{title}</h2>{description&&<p className="task-card-description">{description}</p>}
    <div className="reading-library-meta">{details.filter(Boolean).map((v,i)=><span key={i}><Icon name={i===0?'help-circle':'clock'} size={15}/>{v}</span>)}</div>
    {source&&<p className="reading-library-source">{source}</p>}{!!questionTypes?.length&&<div className="reading-type-tags">{questionTypes.slice(0,2).map(t=><span key={t}>{t}</span>)}{questionTypes.length>2&&<span>+{questionTypes.length-2} more</span>}</div>}
    <div className="reading-library-actions">{children}</div></div></article>;
}
