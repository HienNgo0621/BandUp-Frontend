import {RainShadowDiagram} from '../components/exam/RainShadowDiagram';
import {MockSubjectiveLibrary} from './MockSubjectivePractice';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Icon } from '../components/ui/Icon';
import { GuestAccessBanner } from '../components/public/GuestAccessBanner';
import { PracticeCard } from '../components/public/PracticeCard';
import { PracticeFilters, type PracticeFilterState } from '../components/public/PracticeFilters';
import { PageHeading } from './PublicPages';
import { useAuth } from '../hooks/useAuth';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { RepositoryReadingLibrary } from './RepositoryReadingLibrary';
import { useToast } from '../components/ui/Toast';
import { ROLE_BASE_PATH } from '../data/navigation';
import { FULL_IELTS_MOCK_TEST, LISTENING_SAMPLE_CONTEXT, PRACTICE_FILTERS, PRACTICE_SAMPLE_INSTRUCTIONS, practiceItems, type PreviewItem, type PracticeSkill } from '../data/practiceContent';

const SKILLS: PracticeSkill[] = ['Listening', 'Reading', 'Writing', 'Speaking'];

function useStartAction(skill: PracticeSkill | 'Mock Test') {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  return (title: string, exercise?: string) => {
    if (!user) {
      window.dispatchEvent(new CustomEvent('guest-lock', { detail: { title, verb: skill === 'Mock Test' ? 'start this test' : 'start this exercise' } }));
      return;
    }
    if (user.role !== 'student') {
      showToast('Practice is available in the Student workspace.', 'info');
      return;
    }
    const route = skill === 'Mock Test' ? 'mocks' : `practice/${skill.toLowerCase()}`;
    navigate(`${ROLE_BASE_PATH.student}/${route}`+((skill==='Writing'||skill==='Speaking')&&exercise?'?exercise='+encodeURIComponent(exercise):''));
  };
}

export function PracticeLibraryPage({ skill }: { skill: PracticeSkill }) {
  const access=useOptionalRepositoryAccess();
  return access?.runtimeEnabled ? (skill==='Reading'||skill==='Listening'?<RepositoryReadingLibrary key={skill} skill={skill}/>:<MockSubjectiveLibrary key={skill} skill={skill} publicView/>) : <LegacyPracticeLibrary key={skill} skill={skill}/>;
}
function LegacyPracticeLibrary({ skill }: { skill: PracticeSkill }) {
  const [filter, setFilter] = useState<PracticeFilterState>({ search: '', group: 'All', checked: {} });
  const [collapsed, setCollapsed] = useState(false);
  const start = useStartAction(skill);
  const definition = PRACTICE_FILTERS[skill];
  const access=useOptionalRepositoryAccess(), [authored,setAuthored]=useState<PreviewItem[]>([]);
  useEffect(()=>{if(!access?.runtimeEnabled||(skill!=='Writing'&&skill!=='Speaking'))return;let alive=true;void access.repositories.content.subjectiveParts?.(skill).then(result=>{if(alive&&result.ok)setAuthored(result.value.filter(p=>!practiceItems[skill].some(x=>x.id===p.id)).map(p=>({id:p.id,title:p.title,description:p.questions[0]?.prompt??'',meta:p.questions.length+' questions',tag:p.part,tags:[p.part,'Other Sources']})));}).catch(()=>{});return()=>{alive=false;};},[access,skill]);
  const items = [...practiceItems[skill],...authored].filter((item) => {
    const textMatches = `${item.title} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(filter.search.toLowerCase());
    const groupMatches = filter.group === 'All' || item.tags.includes(filter.group);
    const categoriesMatch = definition.filters.every((category) => {
      const active = filter.checked[category.label] ?? [];
      return active.length === 0 || active.some((tag) => item.tags.includes(tag));
    });
    return textMatches && groupMatches && categoriesMatch;
  });
  const intro = skill === 'Listening'
    ? 'Browse free, volunteer-made exercises. Log in to start one and save your result.'
    : skill === 'Reading'
      ? 'Browse free passages and question sets. Log in to start one and save your result.'
      : skill === 'Writing'
        ? 'Write to real exam-style prompts and receive feedback from a volunteer.'
        : 'Record your answer, then send it to a volunteer for personal feedback.';
  return <>
    <PageHeading title={`${skill} Practice`} description={intro} />
    <div className="public-container guest-practice-page"><GuestAccessBanner />
      <div className="lib-wrap" data-fc={collapsed ? '1' : '0'}><PracticeFilters definition={definition} value={filter} onChange={setFilter} onCollapseChange={setCollapsed} />
        <div className="practice-results"><p className="practice-result-count" aria-live="polite">{items.length} {items.length === 1 ? 'exercise' : 'exercises'}</p>
          {items.length ? <div className="cgrid">{items.map((item) => <PracticeCard key={item.id} skill={skill} item={item} sampleTo={`/sample/${skill.toLowerCase()}/${item.id}`} onPractice={() => start(item.title,item.id)} />)}</div> : <div className="empty"><b>No items match these filters.</b><button className="btn b4 mt-4" type="button" onClick={() => setFilter({ search: '', group: 'All', checked: {} })}>Clear all filters</button></div>}
        </div>
      </div>
    </div>
  </>;
}

export function MockTestsPage() {
  const start = useStartAction('Mock Test');
  const item: PreviewItem = { id: 'full-ielts', title: FULL_IELTS_MOCK_TEST.title, description: FULL_IELTS_MOCK_TEST.description, meta: `${FULL_IELTS_MOCK_TEST.duration} · ${FULL_IELTS_MOCK_TEST.questions}`, tag: FULL_IELTS_MOCK_TEST.tag, tags: ['Full Test'] };
  return <><PageHeading details title="Mock Tests" description="A complete Listening paper followed by a complete Reading paper, in the prescribed IELTS order."/><div className="public-container guest-practice-page"><GuestAccessBanner /><div className="mock-test-layout"><PracticeCard skill="Mock Test" item={item} onPractice={() => start(item.title,item.id)} /><Card className="mock-structure"><h2>Test structure</h2><ol>{FULL_IELTS_MOCK_TEST.sections.map((section, index) => <li key={section.name}><b>{index + 1}</b><span><strong>{section.name} · {section.duration}</strong><small>{section.structure} ({section.questions})</small></span></li>)}</ol><p>{FULL_IELTS_MOCK_TEST.note}</p></Card></div></div></>;
}

function SimulatedAudio({ item }: { item: PreviewItem }) {
  return <section className="card sample-paper" aria-label="Audio unavailable"><h2>{item.id.startsWith('s')?'Sample recording':'Sample audio'}</h2><p>Audio is not available for this preview.</p></section>;
}

export {RainShadowDiagram};

export function SamplePreviewPage() {
  const { skill: slug, sampleId } = useParams<{ skill: string; sampleId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const skill = SKILLS.find((item) => item.toLowerCase() === slug) ?? 'Listening';
  const item = practiceItems[skill].find((entry) => entry.id === sampleId);
  if (!item) return <main className="public-container guest-practice-page"><div className="empty"><b>Sample unavailable.</b><Link className="btn b4 mt-4" to={`/practice/${skill.toLowerCase()}`}>Back to {skill} Practice</Link></div></main>;
  const section = LISTENING_SAMPLE_CONTEXT.find((value) => value.id === item.id);
  const questions = item.questions ?? [];
  const start = () => {
    if (!user) { window.dispatchEvent(new CustomEvent('guest-lock', { detail: { title: item.title, verb: 'start this exercise' } })); return; }
    if (user.role !== 'student') { showToast('Practice is available in the Student workspace.', 'info'); return; }
    navigate(`${ROLE_BASE_PATH.student}/practice/${skill.toLowerCase()}`+((skill==='Writing'||skill==='Speaking')?'?exercise='+encodeURIComponent(item.id):''));
  };
  const wordCount = item.sampleAnswer?.join(' ').trim().split(/\s+/).length ?? 0;
  return <>
    <PageHeading details eyebrow={`${skill} · Sample preview`} title={item.title} description={`${item.tag} · ${item.meta}`} />
    <div className="public-container sample-page"><GuestAccessBanner /><button className="btn b4 sample-back" type="button" onClick={() => navigate(`/practice/${skill.toLowerCase()}`)}><Icon name="chevron-left" size={16} /> Back to {skill} practice</button>
      <div className="sample-notice" role="note"><Icon name="info" size={18} /><span><b>Sample preview.</b> This sample is read-only. Log in with a student account to practise.{skill === 'Listening' ? ' Audio is not available for this sample.' : skill === 'Speaking' ? ' Audio is not available for this sample.' : ''}</span></div>
      {skill === 'Listening' && section && <div className="sample-column-layout"><div className="sample-main-column"><SimulatedAudio item={item} /><Card className="sample-paper"><h2>{item.tag}: {section.context}</h2><p>{section.intro}</p><details className="sample-transcript" open><summary>Demo transcript excerpt</summary><p>{item.transcript}</p><small>Written for this prototype to match the sample questions below.</small></details></Card><SampleQuestionSection instructions={PRACTICE_SAMPLE_INSTRUCTIONS[item.id]} questions={questions} /></div><aside className="sample-side-column"><Card className="sample-guidance"><h2>What you will hear</h2><ul>{section.whatYouWillHear.map((line) => <li key={line}>{line}</li>)}</ul></Card></aside></div>}
      {skill === 'Reading' && <div className="sample-column-layout reading-sample"><div className="sample-main-column"><Card className="sample-paper"><div className="sample-paper-title"><h2>{item.title.replace(/^Passage \d+: /, '')}</h2><span className="bdg bdg-slate">Excerpt: paragraphs {item.passages?.slice(0, 2).map(([letter]) => letter).join('–')}</span></div><div className="sample-passage-text">{item.passages?.slice(0, 2).map(([letter, paragraph]) => <p key={letter}><b>{letter}</b> {paragraph}</p>)}</div></Card></div><div className="sample-side-column"><SampleQuestionSection instructions={PRACTICE_SAMPLE_INSTRUCTIONS[item.id]} questions={questions} /></div></div>}
      {skill === 'Writing' && <div className="sample-column-layout writing-sample"><div className="sample-main-column"><Card className="sample-paper"><span className="bdg bdg-blue">{item.tag}</span><h2>Task prompt</h2><p>{item.prompt}</p>{item.id === 'w1' && <RainShadowDiagram />}</Card><Card className="sample-paper"><div className="sample-paper-title"><h2>Sample response</h2><span className="bdg bdg-slate">{wordCount} words</span></div>{item.sampleAnswer?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</Card></div><aside className="sample-side-column"><Card className="sample-guidance"><h2>What the examiner looks for</h2><ul>{item.criteria?.map(([title, detail]) => <li key={title}><b>{title}</b><span>{detail}</span></li>)}</ul></Card><Card className="sample-guidance"><h2>Response guidance</h2><ul><li>Recommended: {item.meta.split(' · ')[1]}.</li><li>This sample has {wordCount} words{wordCount < (item.id === 'w1' ? 150 : 250) ? ': a condensed model. Your own response should reach the recommended length.' : '.'}</li><li>{item.id === 'w1' ? 'Start with a clear overview of the main stages or trends.' : 'State your position in the introduction and repeat it in the conclusion.'}</li></ul></Card></aside></div>}
      {skill === 'Speaking' && <div className="sample-column-layout speaking-sample"><div className="sample-main-column"><SimulatedAudio item={item} />{item.prompts?.map((prompt, index) => <Card className="sample-paper" key={prompt}><div className="sample-paper-title"><span className="bdg bdg-blue">{item.tag}</span><span>Question {index + 1} of {item.prompts?.length}</span></div><h2>{prompt}</h2><p className="sample-subheading">Sample answer</p><p>{item.sampleAnswer?.[index]}</p></Card>)}</div><aside className="sample-side-column"><Card className="sample-guidance"><h2>Useful phrases</h2><div className="sample-phrases">{item.phrases?.map((phrase) => <span className="bdg bdg-blue" key={phrase}>{phrase}</span>)}</div></Card><Card className="sample-guidance"><h2>Response tips</h2><ul>{item.tips?.map((tip) => <li key={tip}>{tip}</li>)}</ul></Card></aside></div>}
      <Card className="sample-start"><div><h2>Ready to try the real exercise?</h2><p>{user?.role === 'student' ? 'Your answers and result will be saved to your history.' : 'Log in to start this exercise and save your result.'}</p></div><div><Link className="btn b4" to={`/practice/${skill.toLowerCase()}`}>Back</Link><button className="btn b1" type="button" onClick={start}>Start</button></div></Card>
    </div>
  </>;
}

function SampleQuestionSection({ instructions, questions }: { instructions?: string; questions: PreviewItem['questions'] }) {
  if (!questions) return null;
  return <Card className="sample-paper sample-questions"><h2>Sample questions</h2><p>{instructions ?? 'Read the sample questions below.'}</p><ol className="readonly-sample-questions">{questions.map((question,index)=><li key={`${index}:${question.text}`}><strong>{question.text.replace(/____/g,'_____')}</strong>{question.options&&<ul>{question.options.map(option=><li key={option}>{option}</li>)}</ul>}</li>)}</ol></Card>;
}
