import {CompactSelect} from '../components/ui/CompactSelect';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Feedback } from '../components/ui/Feedback';

const TOPICS = ['General question','Feedback on an exercise','Suggest or share an exercise','Volunteer application','Report a problem'] as const;
type ContactDraft = { name:string; email:string; topic:string; message:string };
export function contactDraftText(draft: ContactDraft): string {
  const name=draft.name.trim(), email=draft.email.trim(), message=draft.message.trim();
  if(!name||!email||!message||!TOPICS.some(topic=>topic===draft.topic)||/[\r\n]/.test(name+email)||!/^\S+@[^\s@]+$/.test(email)||name.length>120||email.length>254||message.length>4000) throw new Error('Enter your name, email address, topic and message.');
  return `BandUp IELTS — contact draft (not sent)\n\nName: ${name}\nEmail: ${email}\nTopic: ${draft.topic}\n\n${message}\n`;
}
export function ContactPage({embedded=false,student=false}:{embedded?:boolean;student?:boolean}={}){
  const [draft,setDraft]=useState<ContactDraft>({name:'',email:'',topic:TOPICS[0],message:''});
  const [feedback,setFeedback]=useState<{tone:'success'|'error';message:string}|null>(null);
  function edit<K extends keyof ContactDraft>(key:K,value:ContactDraft[K]){setDraft(old=>({...old,[key]:value}));setFeedback(null);}
  function download(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setFeedback(null);
    const missing=[...(!draft.name.trim()?['Your name']:[]),...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())?['Valid email address']:[]),...(!draft.message.trim()?['Message']:[])];if(missing.length){setFeedback({tone:'error',message:'Complete: '+missing.join(', ')+'.'});return;}
    let url:string|undefined;let a:HTMLAnchorElement|undefined;
    try{const content=contactDraftText(draft);url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));a=document.createElement('a');a.href=url;a.download='bandup-contact-draft.txt';document.body.appendChild(a);a.click();setFeedback({tone:'success',message:'Download requested. Your message has not been sent.'});}
    catch(error){setFeedback({tone:'error',message:error instanceof Error?error.message:'Unable to prepare your message.'});}
    finally{a?.remove();if(url){const value=url;window.setTimeout(()=>URL.revokeObjectURL(value),1000);}}
  }
  return <section className={embedded?"contact-experience bu-embedded-contact":"public-container contact-experience"}><h1 className="sr-only">Contact</h1><div className="contact-grid">
    <form className="card contact-form" noValidate onSubmit={download}><div className="contact-card-heading"><span className="about-value-icon"><Icon name="message-circle" size={22}/></span><div><h2>Contact & feedback</h2><p>Questions, suggestions or an issue to report?</p></div></div>
      <div className="contact-fields"><Input placeholder="Enter your full name" label="Your name" autoComplete="name" required maxLength={120} value={draft.name} onChange={e=>edit('name',e.target.value)}/><Input placeholder="e.g. alex@example.com" label="Email address" type="email" autoComplete="email" required maxLength={254} value={draft.email} onChange={e=>edit('email',e.target.value)}/></div>
      <label>Topic<CompactSelect className="inp" value={draft.topic} onChange={e=>edit('topic',e.target.value)}>{TOPICS.map(topic=><option key={topic}>{topic}</option>)}</CompactSelect></label>
      <label>Message<textarea className="inp" rows={6} required maxLength={4000} value={draft.message} placeholder="Tell us what is on your mind…" onChange={e=>edit('message',e.target.value)}/></label><small className="contact-count">{draft.message.length} / 4000</small>
      <Feedback tone="info">Message delivery is not connected. You can download a copy of your message without losing your input.</Feedback>
      {feedback&&<Feedback tone={feedback.tone}>{feedback.message}</Feedback>}
      <div className="contact-actions"><Button type="submit">Download message</Button><Button variant="outline" disabled={!draft.name&&!draft.email&&!draft.message&&draft.topic===TOPICS[0]} onClick={()=>{setDraft({name:'',email:'',topic:TOPICS[0],message:''});setFeedback(null);}}>Clear form</Button></div>
    </form>{!embedded&&<aside className="contact-aside"><Card><span className="about-value-icon"><Icon name="help-circle" size={22}/></span><h3>Find a quick answer</h3><p>Browse the Help Center for guidance about your account and practice.</p><Link className="btn b4" to={student?"/workspace/student/help":"/help"}>Help Center <Icon name="arrow-right" size={16}/></Link></Card><Card><span className="about-value-icon"><Icon name="users" size={22}/></span><h3>Volunteer with us</h3><p>Interested in sharing your knowledge? Learn about the community or apply as a teacher.</p><Link className="btn b4" to={student?"/workspace/student/about":"/apply"}>{student?"Learn about volunteering":"Volunteer application"}</Link></Card></aside>}
  </div></section>;
}
