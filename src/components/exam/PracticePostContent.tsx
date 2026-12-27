import {useEffect,useRef,useState} from 'react';
import {getLocalMedia,mediaKind,uploadLocalMedia} from '../../services/domain/questionMedia';
import type {OwnedForumPost} from '../../services/domain/contracts';
import {QuestionGroupImage} from './QuestionGroupImage';
import {PracticeRecordingAudio} from './PracticeRecordingAudio';
import {RainShadowDiagram} from './RainShadowDiagram';
import {Icon} from '../ui/Icon';
import {Button} from '../ui/Button';
const clean=(v:string)=>v.replace(/<[^>]*>/g,' ');
export function ForumImage({reference}:{reference:string}){
 const [asset,setAsset]=useState<{url:string;name:string}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{let active=true,url='';setAsset(null);setFailed(false);void getLocalMedia(reference).then(a=>{if(!active)return;if(!a||mediaKind(a.mime)!=='image'){setFailed(true);return;}url=URL.createObjectURL(a.bytes);setAsset({url,name:a.name});}).catch(()=>{if(active)setFailed(true);});return()=>{active=false;if(url)URL.revokeObjectURL(url);};},[reference]);
 return failed?<div role="status" className="bu-image-unavailable">Image unavailable on this device.</div>:asset?<a href={asset.url} target="_blank" rel="noopener noreferrer" title="Open full image"><img src={asset.url} alt={asset.name||'Forum attachment'}/></a>:<small role="status">Loading image…</small>;
}
export function ForumImages({refs,compact=false}:{refs?:string[];compact?:boolean}){
 if(!refs?.length)return null;return <div className={'bu-forum-images'+(compact?' compact':'')}>{refs.map(ref=><ForumImage key={ref} reference={ref}/>)}</div>;
}
export function ForumImagePicker({refs,change,busy,disabled,onBusy}:{refs:string[];change:(refs:string[])=>void;busy:boolean;disabled?:boolean;onBusy:(busy:boolean)=>void}){
 const [error,setError]=useState(''),[progress,setProgress]=useState(0);const live=useRef(true),working=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 async function add(files:File[]){
  if(working.current||disabled||busy)return;setError('');
  if(files.length+refs.length>4){setError('Select up to four images in total.');return;}
  if(files.some(f=>mediaKind(f.type)!=='image'||f.size<1||f.size>5*1024*1024)){setError('Choose JPG, PNG or WebP images up to 5 MB each.');return;}
  working.current=true;onBusy(true);const next=[...refs];
  try{for(const [i,file] of files.entries()){const ref=await uploadLocalMedia(file,'image',v=>{if(live.current)setProgress(Math.round((i+v/100)*100/files.length));});next.push(ref);}if(live.current)change(next);}
  catch(e){if(live.current){if(next.length>refs.length)change(next);setError(e instanceof Error?e.message:'Image could not be saved.');}}
  finally{working.current=false;if(live.current){onBusy(false);setProgress(0);}}
 }
 return <section className="bu-attachment-picker" aria-label="Post images"><div className="bu-attachment-heading"><strong>Images</strong><small>{refs.length}/4 · JPG, PNG, WebP · up to 5 MB each</small></div><div className="bu-attachment-grid">{refs.map((ref,i)=><div className="bu-attachment-thumb" key={ref}><ForumImage reference={ref}/><Button size="icon" variant="outline" aria-label={'Remove image '+(i+1)} title="Remove image" disabled={busy||disabled} onClick={()=>change(refs.filter(x=>x!==ref))}><Icon name="x" size={16}/></Button></div>)}{refs.length<4&&<label className="bu-attach-button"><Icon name="image" size={22}/><span>Add images</span><input type="file" aria-label="Add images" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||disabled} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';if(files.length)void add(files);}}/></label>}</div>{busy&&<progress aria-label="Image upload progress" max={100} value={progress}/>} {error&&<p role="alert">{error}</p>}</section>;
}
export function PracticePostContent({post,compact=false}:{post:OwnedForumPost;compact?:boolean}){
 const review=post.practiceReview;
 const checklist=post.skill==='Speaking'?['Answer each question directly and develop ideas with examples.','Listen back for pauses, clarity and pronunciation.','Check vocabulary, grammar and connected speech.']:review?.part==='Task 1'?['Identify main features and include a clear overview.','Support comparisons or process stages with relevant details.','Check organisation, grammar, vocabulary and word count.']:['Address every part of the question and state a clear position.','Develop each main idea with a relevant example or explanation.','Check cohesion, grammar, vocabulary and word count.'];

 if(compact)return <>{post.body.trim()?<p>{post.body.length>420?post.body.slice(0,420)+'…':post.body}</p>:post.skill==='Speaking'?<p className="bu-v51-speaking-summary">Speaking submission · Open post for details.</p>:null}{review?.sampleDiagram?<div className="bu-forum-diagram compact"><RainShadowDiagram/></div>:review?.imageRef?<div className="bu-forum-diagram compact"><QuestionGroupImage reference={review.imageRef}/></div>:review?.answers.find(a=>a.imageRef)?.imageRef?<div className="bu-forum-diagram compact"><QuestionGroupImage reference={review.answers.find(a=>a.imageRef)!.imageRef!}/></div>:null}<ForumImages refs={post.imageRefs} compact/></>;
 return <div className="bu-practice-post-content">{review?<><section className="bu-practice-prompt"><header><Icon name="file-text" size={18}/><strong>{review.part} · Exercise prompt</strong></header>{review.context&&<p>{clean(review.context)}</p>}{review.sampleDiagram&&<RainShadowDiagram/>}{review.imageRef&&<QuestionGroupImage reference={review.imageRef}/>}</section>{review.answers.map((answer,i)=><article className="bu-practice-response" key={answer.questionId}><header><strong>{review.answers.length===1?'Response':'Question '+(i+1)}</strong>{answer.text&&<small>{answer.text.trim().split(/\s+/).filter(Boolean).length} words</small>}</header>{answer.context&&<p>{clean(answer.context)}</p>}{answer.prompt&&<p className="bu-prompt-text">{clean(answer.prompt)}</p>}{answer.imageRef&&<QuestionGroupImage reference={answer.imageRef}/>} {answer.text&&<div className="bu-post-answer">{answer.text}</div>}{answer.audioRef&&<PracticeRecordingAudio reference={answer.audioRef} index={i}/>}</article>)}</>:<><p className="practice-post-body">{post.body}</p>{post.practiceAnswers?.map((a,i)=>a.audioRef&&<PracticeRecordingAudio key={a.questionId} reference={a.audioRef} index={i}/>)}</>}<ForumImages refs={post.imageRefs}/>{post.practiceOwner&&review&&<details className="bu-result-checklist"><summary>Self-review checklist</summary><ul>{checklist.map(t=><li key={t}>{t}</li>)}</ul><small>General guidance, not an official assessment.</small></details>}{post.practiceGrade&&<section className="bu-grade-feedback"><header><span className="bu-grade-band">{post.practiceGrade.bandScore.toFixed(1)}</span><div><strong>Teacher feedback</strong><small>{post.practiceGrade.teacherName}{post.practiceGrade.verified&&<span title="Verified teacher" aria-label="Verified teacher"> ✓</span>} · {post.apiGrade?"Teacher assessment":"Local practice band"}{post.practiceGrade.editedAt&&<> · Edited {new Date(post.practiceGrade.editedAt).toLocaleString("en-GB")}</>}</small></div></header><p>{post.practiceGrade.feedback}</p>{post.practiceGrade.rubricScores?.length===4&&<div className="bu-grade-rubrics">{rubricLabels(post.assessmentSkill??post.skill).map((label,i)=><div key={label}><small>{label}</small><strong>{post.practiceGrade!.rubricScores![i].toFixed(1)}</strong></div>)}</div>}</section>}</div>;
}
export function rubricLabels(skill?:string){return skill==='Speaking'?['Fluency & coherence','Lexical resource','Grammatical range','Pronunciation']:['Task achievement / response','Coherence & cohesion','Lexical resource','Grammatical range'];}
