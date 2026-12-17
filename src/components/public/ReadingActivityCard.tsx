import {useTestCover} from '../../features/question-bank/TestCover';
import { useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { PRACTICE_CARD_IMAGES } from '../../data/practiceContent';
type Skill = 'Reading'|'Listening'|'Writing'|'Speaking'|'Mock Test';
const icons = { Reading:'book-open', Listening:'headphones', Writing:'pen-line', Speaking:'mic', 'Mock Test':'layers' } as const;
export function ReadingActivityCard({ title, questionCount, questionTypes, continuing, children, skill='Reading', metadata, label, coverRef, coverUrl }: { title:string; questionCount?:number; source?:string; questionTypes?:string[]; continuing?:boolean; children:ReactNode; skill?:Skill; description?:string; metadata?:string[]; label?:string; coverRef?:string; coverUrl?:string|null }) {
  const cover=useTestCover(coverRef);
  const [failedCover, setFailedCover] = useState<string>();
  const details=metadata??[questionCount===undefined?'Questions':`${questionCount} questions`,'Untimed'];
  const gradient = 'linear-gradient(120deg,rgba(17,42,30,.42),rgba(17,42,30,.12))';
  const backgroundImage = coverUrl === undefined ? `${gradient},url('${cover||PRACTICE_CARD_IMAGES[skill]}')` : gradient;
  return <article className="card reading-library-card task-card"><div className="reading-library-visual" style={{backgroundImage}}>{coverUrl&&coverUrl!==failedCover&&<img className="reading-catalogue-cover" src={coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailedCover(coverUrl)}/>}<span><Icon name={icons[skill]} size={16}/> {skill}</span>{continuing&&<span className="reading-continue-status">In progress</span>}</div><div className="reading-library-body">
    {label&&<small className="task-card-label">{label}</small>}
    <h2 title={title}>{title}</h2>
    <div className="reading-library-meta">{details.filter(Boolean).map((v,i)=><span key={i}><Icon name={i===0?'help-circle':'clock'} size={15}/>{v}</span>)}</div>
    {!!questionTypes?.length&&<div className="reading-type-tags">{questionTypes.slice(0,2).map(t=><span key={t} title={t}>{t}</span>)}{questionTypes.length>2&&<span>+{questionTypes.length-2} more</span>}</div>}
    <div className="reading-library-actions">{children}</div></div></article>;
}
