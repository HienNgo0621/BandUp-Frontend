import {ListeningAudio, RemotePracticeAudio} from '../components/exam/ListeningAudio';
import {TranscriptPanel} from '../components/exam/TranscriptPanel';
import type {ObjectiveSkill} from '../services/domain/objectivePractice';
import {useCallback,useMemo,useState,type ComponentProps} from 'react';
import type {ReadingReview,ReadingReviewMark,PracticeSectionView} from '../services/domain/contracts';
import type {QuestionType} from '../types/practice';
import {Button} from '../components/ui/Button';
import {Modal} from '../components/ui/Modal';
import {ReadingSplitPane} from './ReadingSplitPane';
import {QuestionGroupImage} from '../components/exam/QuestionGroupImage';
import {safeHtml} from '../services/domain/questionAuthoring';
import '../styles/reading-review.css';
const labels={correct:'Correct',incorrect:'Incorrect',unanswered:'Unanswered'} as const;
const symbols={correct:'✓',incorrect:'×',unanswered:'–'} as const;
export function ReviewExplanation({mark,group,section,skill,close}:{mark:ReadingReviewMark|null;group?:ReadingReview['sections'][number]['groups'][number];section?:ReadingReview['sections'][number];skill?:ObjectiveSkill;close:()=>void}){
 return <Modal open={!!mark} title={mark?`Question ${mark.number} — Explanation`:'Explanation'} onClose={close} size="lg" className="bu-explanation-modal" footer={<Button variant="outline" onClick={close}>Close</Button>}>
 {mark&&<div className="bu-explanation-body"><span className="bu-r-chip" data-status={mark.status}>{symbols[mark.status]} {labels[mark.status]}</span>{group&&<small>{group.type}</small>}
 {group?.instructionHtml?<div dangerouslySetInnerHTML={{__html:safeHtml(group.instructionHtml)}}/>:group?.instruction&&<p>{group.instruction}</p>}
 {group?.content&&<p>{group.content.replace(/\{\{blank\}\}/g,'______')}</p>}{group?.imageRef&&<QuestionGroupImage reference={group.imageRef}/>}
 {group?.remoteImageUrl&&<img className="sq-illustration" src={group.remoteImageUrl} alt="Question illustration" referrerPolicy="no-referrer"/>}
 {mark.points&&<p>Score {mark.points.score}/{mark.points.units}</p>}
 {mark.prompt.trim()&&<h3>{mark.prompt}</h3>}{mark.options.length>0&&<ul className="bu-explanation-options" aria-label="Answer choices">{mark.options.map((o,i)=><li key={i} data-key={mark.accepted.includes(o)} data-picked={mark.answer===o}><span className="bu-option-letter">{String.fromCharCode(65+i)}.</span><span>{o}</span>{mark.accepted.includes(o)&&<span className="bu-option-check" aria-label="Correct answer">✓</span>}</li>)}</ul>}
 <div className="bu-r-pair"><div data-status={mark.status}><small>Your answer</small><strong>{mark.answer.trim()||'Not answered'}</strong></div><div data-status="correct"><small>Accepted answer(s)</small><strong>{mark.accepted.join(' / ')}</strong></div></div>
 <section className="bu-explanation-context"><h3>{skill==='Listening'?'Transcript and audio':'Reading passage'}{section?` · ${section.title}`:''}</h3>{skill==='Listening'&&(section?.remoteAudioUrl?<RemotePracticeAudio key={section.id} url={section.remoteAudioUrl}/>:section?.audioRef?<ListeningAudio key={section.id} reference={section.audioRef} start={section.audioStart} end={section.audioEnd}/>:<p>Original audio is not available in this saved attempt.</p>)}<div className="bu-explanation-context-copy">{skill==='Listening'?(section?.transcript?<div dangerouslySetInnerHTML={{__html:safeHtml(section.transcript)}}/>:<p>No transcript was captured for this attempt.</p>):section?.contentHtml?<div dangerouslySetInnerHTML={{__html:safeHtml(section.contentHtml)}}/>:<p>{section?.content||'No passage was captured for this attempt.'}</p>}</div></section><h3>Explanation</h3><p>{mark.explanation||'No explanation has been provided for this question.'}</p></div>}
 </Modal>;
}
const tally=(rows:ReadingReviewMark[])=>({correct:rows.filter(q=>q.status==='correct').length,incorrect:rows.filter(q=>q.status==='incorrect').length,unanswered:rows.filter(q=>q.status==='unanswered').length,total:rows.length});
const pct=(c:number,n:number)=>n?`${(c/n*100).toFixed(1)}%`:'—';
type BackendReviewRoom = Pick<ComponentProps<typeof ReadingSplitPane>, 'sections'|'values'|'renderAnswer'|'annotations'|'feedback'|'actions'>;
export function ReadingReviewPanel({review,onDetailed,detailMode,onSummary,skill='Reading',room}:{skill?:ObjectiveSkill;review:ReadingReview;onDetailed:()=>void;detailMode:boolean;onSummary:()=>void;room?:BackendReviewRoom}){
 const [tab,setTab]=useState<'type'|'section'>('type');const [filter,setFilter]=useState<'all'|ReadingReviewMark['status']>('all');const [mark,setMark]=useState<ReadingReviewMark|null>(null);const close=useCallback(()=>setMark(null),[]);
 const all=useMemo(()=>review.sections.flatMap(s=>s.groups.flatMap(g=>g.questions)),[review]);
 const group=mark?review.sections.flatMap(s=>s.groups).find(g=>g.questions.some(q=>q.id===mark.id)):undefined;
 const byType=useMemo(()=>{const map=new Map<string,ReadingReviewMark[]>();for(const s of review.sections)for(const g of s.groups)map.set(g.type,[...(map.get(g.type)??[]),...g.questions]);return [...map].map(([name,rows])=>({name,rows}));},[review]);
 const bySection=review.sections.map(s=>({name:s.title,rows:s.groups.flatMap(g=>g.questions)}));const totals=tally(all);
 const contextSection=mark?review.sections.find(s=>s.groups.some(g=>g.questions.some(q=>q.id===mark.id))):undefined;
 const modal=<ReviewExplanation mark={mark} group={group} section={contextSection} skill={skill} close={close}/>;
 if(detailMode){
  const sections:PracticeSectionView[]=review.sections.map(s=>({id:s.id,title:s.title,content:s.content,contentHtml:s.contentHtml,audioRef:s.audioRef,audioStart:s.audioStart,audioEnd:s.audioEnd,transcript:s.transcript,instructions:s.instructions,groups:s.groups.map(g=>({id:g.id,type:(g.type==='Multiple Choice – Multiple Answers'?'Multiple Choice':g.type) as QuestionType,startQuestionNumber:g.questions[0]?.number??1,instruction:g.instruction,instructionHtml:g.instructionHtml,content:g.content,layout:g.layout,choiceBank:g.choiceBank,imageRef:g.imageRef,questions:g.questions.map(q=>({id:q.id,number:q.number,prompt:q.prompt,...(q.options.length?{options:q.options}: {})}))}))}));
  const marks=new Map(all.map(q=>[q.id,q]));const values=new Map(all.map(q=>[q.id,q.answer]));
  return <div className="bu-reading-session bu-detailed-review"><ReadingSplitPane skill={skill} sections={sections} values={values} disabled onChange={()=>{}} title={review.title} actions={null} {...room} reviewMarks={marks} onExplanation={q=>setMark(q)} onReviewBack={onSummary}/>{modal}</div>;
 }
 const chip=(q:ReadingReviewMark)=><button type="button" className="bu-r-chip" data-status={q.status} key={q.id} aria-label={`Question ${q.number}, ${labels[q.status]} — explanation`} title={`${labels[q.status]} · Question ${q.number}`} onClick={()=>setMark(q)}>{q.number}<span className="sr-only"> {labels[q.status]}</span></button>;
 return <section className="bu-result-review" aria-label="Answer analysis">
 {review.origin==='legacy-verified'&&<p className="bu-review-note">This older result was reconstructed from the unchanged published test and checked against the saved totals.</p>}
 {skill==='Listening'&&<div className="bu-r-actions"><TranscriptPanel sections={review.sections}/></div>}<h2>Detailed analysis</h2><div className="bu-r-tabs" role="group" aria-label="Analysis grouping"><button type="button" aria-pressed={tab==='type'} onClick={()=>setTab('type')}>By question type</button><button type="button" aria-pressed={tab==='section'} onClick={()=>setTab('section')}>By {skill==='Listening'?'part':'passage'}</button></div>
 <div className="bu-r-table-scroll" tabIndex={0} role="region" aria-label="Detailed analysis table"><table className="bu-r-table"><thead><tr><th scope="col">{tab==='type'?'Question type':skill==='Listening'?'Part':'Passage'}</th><th scope="col">Correct</th><th scope="col">Incorrect</th><th scope="col">Unanswered</th><th scope="col">Accuracy</th><th scope="col">Questions</th></tr></thead><tbody>{(tab==='type'?byType:bySection).map(({name,rows})=>{const t=tally(rows);return <tr key={name}><th scope="row">{name}</th><td>{t.correct}</td><td>{t.incorrect}</td><td>{t.unanswered}</td><td>{pct(t.correct,t.total)}</td><td><div className="bu-r-chips">{rows.map(chip)}</div></td></tr>;})}<tr className="bu-r-total"><th scope="row">Total</th><td>{totals.correct}</td><td>{totals.incorrect}</td><td>{totals.unanswered}</td><td>{pct(totals.correct,totals.total)}</td><td>{totals.total} questions</td></tr></tbody></table></div>
 <div className="bu-r-answer-heading"><h2>Answers</h2><Button variant="outline" size="sm" onClick={onDetailed}>View detailed answers</Button><label>Show <select aria-label="Filter answers" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">All ({all.length})</option>{(Object.keys(labels) as ReadingReviewMark['status'][]).map(k=><option key={k} value={k}>{labels[k]} ({totals[k]})</option>)}</select></label></div>
 <p className="bu-r-tip">Select any question number or Explanation to see your answer, accepted answers and the explanation. Open detailed answers to review the original passage and question layout.</p>
 <div className="bu-r-answers">{all.filter(q=>filter==='all'||q.status===filter).map(q=><div className="bu-r-answer" key={q.id}>{chip(q)}<div className="bu-r-answer-text"><strong title={q.accepted.join(' / ')}>{q.accepted.join(' / ')}</strong><span data-status={q.status} className={q.status==='incorrect'?'bu-r-wrong-answer':''} title={q.answer}>{q.answer.trim()||'Not answered'}</span></div><span className="bu-r-sign" data-status={q.status} aria-label={labels[q.status]}>{symbols[q.status]}</span><button type="button" className="bu-r-link" onClick={()=>setMark(q)}>Explanation</button></div>)}</div>
 {!all.some(q=>filter==='all'||q.status===filter)&&<p role="status">No questions match this filter.</p>}{modal}</section>;
}
