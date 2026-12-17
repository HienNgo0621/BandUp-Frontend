import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Feedback } from '../components/ui/Feedback';
import { GuestAccessBanner } from '../components/public/GuestAccessBanner';
import { PracticeCard } from '../components/public/PracticeCard';
import { PracticeFilters, type PracticeFilterState } from '../components/public/PracticeFilters';
import { PageHeading } from './PublicPages';
import { useAuth } from '../hooks/useAuth';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { RepositoryReadingLibrary } from './RepositoryReadingLibrary';
import { ApiPracticeCataloguePage } from './ApiPracticeCataloguePage';
import { useToast } from '../components/ui/Toast';
import { ROLE_BASE_PATH } from '../data/navigation';
import { useApiRead } from '../hooks/useApiRead';
import { failure } from '../services/domain/contracts';
import { ReadingActivityCard } from '../components/public/ReadingActivityCard';
import { RemotePracticeAudio } from '../components/exam/ListeningAudio';
import { FULL_IELTS_MOCK_TEST, LISTENING_SAMPLE_CONTEXT, PRACTICE_FILTERS, PRACTICE_SAMPLE_INSTRUCTIONS, practiceItems, type PreviewItem, type PracticeSkill } from '../data/practiceContent';

const SKILLS: PracticeSkill[] = ['Listening', 'Reading', 'Writing', 'Speaking'];
const samplePanels: Record<PracticeSkill, { main: string[]; guidance: string[] }> = {
  Listening: { main: ['Sample audio', 'Listening context', 'Sample questions'], guidance: ['What you will hear'] },
  Reading: { main: ['Reading passage'], guidance: ['Sample questions'] },
  Writing: { main: ['Task prompt', 'Sample response'], guidance: ['What the examiner looks for', 'Response guidance'] },
  Speaking: { main: ['Sample recording', 'Sample answer'], guidance: ['Useful phrases', 'Response tips'] },
};

function useStartAction(skill: PracticeSkill | 'Mock Test') {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  return (title: string, preview?: string) => {
    if (!user) {
      window.dispatchEvent(new CustomEvent('guest-lock', { detail: { title, verb: skill === 'Mock Test' ? 'start this test' : 'start this exercise' } }));
      return;
    }
    if (user.role !== 'student') {
      showToast('Practice is available in the Student workspace.', 'info');
      return;
    }
    const route = skill === 'Mock Test' ? 'mocks' : `practice/${skill.toLowerCase()}`;
    navigate(preview ?? `${ROLE_BASE_PATH.student}/${route}`);
  };
}

export function PracticeLibraryPage({ skill }: { skill: PracticeSkill }) {
  const access=useOptionalRepositoryAccess();
  if (access?.apiTransport && (skill === 'Reading' || skill === 'Listening')) return <ApiPracticeCataloguePage key={skill} skill={skill}/>;
  return access?.runtimeEnabled && (skill==='Reading'||skill==='Listening') ? <RepositoryReadingLibrary key={skill} skill={skill}/> : <LegacyPracticeLibrary key={skill} skill={skill} unavailable={Boolean(access?.apiTransport)}/>;
}
function LegacyPracticeLibrary({ skill, unavailable }: { skill: PracticeSkill; unavailable: boolean }) {
  const api = useOptionalRepositoryAccess()?.apiForum;
  const [filter, setFilter] = useState<PracticeFilterState>({ search: '', group: 'All', checked: {} });
  const [collapsed, setCollapsed] = useState(false);
  const [page,setPage] = useState(1);
  const part = filter.group==='All' ? undefined : Number(filter.group.at(-1));
  const allowedCategories = ['Line Graph','Bar Chart','Pie Chart','Table','Mixed Graph','Map','Process'];
  const checkedTypes = filter.checked['Question Type'] ?? [];
  const category = checkedTypes.length===1 && allowedCategories.includes(checkedTypes[0]) ? checkedTypes[0].toUpperCase().replaceAll(' ','_') : undefined;
  const load = useCallback((signal:AbortSignal)=>api?.sections({ page, part, category, skill:skill==='Writing'?'WRITING':'SPEAKING' },signal)
    ?? Promise.resolve(failure('unsupported','Exercises are unavailable.')),[api,skill,page,part,category]);
  const remote = useApiRead(load,unavailable && Boolean(api));
  const serverItems = remote.result?.ok ? remote.result.value.items.filter(item=>{
    if (!item.title.toLowerCase().includes(filter.search.trim().toLowerCase())) return false;
    if (!checkedTypes.length || category) return true;
    const type = item.category?.replaceAll('_',' ').toLowerCase();
    return checkedTypes.some(option=>option==='Other Types' ? !allowedCategories.some(known=>known.toLowerCase()===type) : option.toLowerCase()===type);
  }) : [];
  const start = useStartAction(skill);
  const definition = PRACTICE_FILTERS[skill];
  const items = unavailable ? [] : practiceItems[skill].filter((item) => {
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
      <div className="lib-wrap" data-fc={collapsed ? '1' : '0'}><PracticeFilters definition={definition} value={filter}
        onChange={next=>{setFilter(next);setPage(1);}} onCollapseChange={setCollapsed} />
        <div className="practice-results"><p className="practice-result-count" aria-live="polite">{unavailable
          ? remote.result?.ok ? `${remote.result.value.total} exercises in the catalogue` : '— exercises'
          : `${items.length} ${items.length === 1 ? 'exercise' : 'exercises'}`}</p>
          {unavailable && api ? <>
            {(filter.checked.Source?.length ?? 0)>0 && <Feedback tone="info">Source filtering is unavailable in API mode.</Feedback>}
            {(filter.search.trim() || (!category && checkedTypes.length>0)) && <p>Search and multiple question types filter the current page.</p>}
            {!remote.result ? <Feedback tone="info">Loading exercises…</Feedback> : !remote.result.ok
              ? <><Feedback tone="error">{remote.result.error.message}</Feedback><Button variant="outline" onClick={remote.retry}>Retry</Button></>
              : <>
                {serverItems.length>0 && <div className="cgrid">{serverItems.map(item=><ReadingActivityCard key={item.id} skill={skill} title={item.title} coverUrl={item.cover}
                  label={`${skill==='Writing'?'Task':'Part'} ${item.part}`} metadata={[`${item.count} questions`,...(item.status==='INACTIVE'?['Archived']:[])]}>
                  <Link className="btn b4" to={`/sample/${skill.toLowerCase()}/${item.id}`}>View exercise</Link>
                  <Button size="sm" onClick={()=>start(item.title,`/sample/${skill.toLowerCase()}/${item.id}`)} disabled={item.status==='INACTIVE'}>Start</Button>
                </ReadingActivityCard>)}</div>}
                {serverItems.length===0 && <div className="empty"><b>No exercises match these filters.</b>
                  <button className="btn b4 mt-4" type="button" onClick={()=>{setPage(1);setFilter({search:'',group:'All',checked:{}});}}>Clear all filters</button>
                </div>}
                <div className="qb-inline"><Button variant="outline" disabled={page===1} onClick={()=>setPage(value=>value-1)}>Previous</Button>
                  <Button variant="outline" disabled={page*remote.result.value.pageSize>=remote.result.value.total} onClick={()=>setPage(value=>value+1)}>Next</Button></div>
              </>}
            <Feedback tone="info">You can view the prompts. Submitting an answer from this practice page is unavailable in API mode.</Feedback>
          </> : unavailable ? <><Feedback tone="info">{skill} exercises and submissions are unavailable in API mode.</Feedback>
            <Button variant="outline" disabled>Start exercise</Button><Button variant="outline" onClick={()=>setFilter({search:'',group:'All',checked:{}})}>Clear all filters</Button></> : items.length ? <div className="cgrid">{items.map((item) => <PracticeCard key={item.id} skill={skill} item={item} sampleTo={`/sample/${skill.toLowerCase()}/${item.id}`} onPractice={() => start(item.title)} />)}</div> : <div className="empty"><b>No items match these filters.</b><button className="btn b4 mt-4" type="button" onClick={() => setFilter({ search: '', group: 'All', checked: {} })}>Clear all filters</button></div>}
        </div>
      </div>
    </div>
  </>;
}

export function MockTestsPage() {
  const start = useStartAction('Mock Test');
  const apiMode = Boolean(useOptionalRepositoryAccess()?.apiTransport);
  const item: PreviewItem = { id: 'full-ielts', title: FULL_IELTS_MOCK_TEST.title, description: FULL_IELTS_MOCK_TEST.description, meta: `${FULL_IELTS_MOCK_TEST.duration} · ${FULL_IELTS_MOCK_TEST.questions}`, tag: FULL_IELTS_MOCK_TEST.tag, tags: ['Full Test'] };
  return <><PageHeading details title="Mock Tests" description="A complete Listening paper followed by a complete Reading paper, in the prescribed IELTS order."/><div className="public-container guest-practice-page"><GuestAccessBanner /><div className="mock-test-layout">{apiMode
    ? <Card className="task-card"><h2>{FULL_IELTS_MOCK_TEST.title}</h2><Feedback tone="info">Combined timed mock tests are unavailable in API mode.</Feedback><Button disabled>Start test</Button></Card>
    : <PracticeCard skill="Mock Test" item={item} onPractice={() => start(item.title)} />}<Card className="mock-structure"><h2>Test structure</h2><ol>{FULL_IELTS_MOCK_TEST.sections.map((section, index) => <li key={section.name}><b>{index + 1}</b><span><strong>{section.name} · {section.duration}</strong><small>{section.structure} ({section.questions})</small></span></li>)}</ol><p>{FULL_IELTS_MOCK_TEST.note}</p></Card></div></div></>;
}

function ApiSubjectivePreview({ skill, sectionId }: { skill:'Writing'|'Speaking'; sectionId:string }) {
  const api=useOptionalRepositoryAccess()?.apiForum;
  const load=useCallback((signal:AbortSignal)=>api?.section(sectionId,signal)
    ?? Promise.resolve(failure('not-found','Exercise unavailable.')),[api,sectionId]);
  const {result,retry}=useApiRead(load);
  const item=result?.ok && result.value.skill===(skill==='Writing'?'WRITING':'SPEAKING') ? result.value : undefined;
  const back=`/practice/${skill.toLowerCase()}`;
  const panels=samplePanels[skill];
  return <>
    <PageHeading details eyebrow={skill} title={item?.title ?? 'Exercise preview'} description="Read-only exercise preview"/>
    <div className="public-container sample-page"><GuestAccessBanner/>
      <Link className="btn b4 sample-back" to={back}><Icon name="chevron-left" size={16}/> Back to {skill} practice</Link>
      {!result ? <Feedback tone="info">Loading exercise…</Feedback> : !item ? <>
        <Feedback tone="error">{result.ok ? 'Exercise unavailable for this skill.' : result.error.message}</Feedback>
        {!result.ok && result.error.retryable && <Button variant="outline" onClick={retry}>Retry</Button>}
      </> : <div className={`sample-column-layout ${skill.toLowerCase()}-sample`}>
        <div className="sample-main-column">
          {item.questions.map(question=><Card key={question.id} className="sample-paper">
            <h2>{skill==='Writing' ? 'Task prompt' : `Question ${question.order}`}</h2>
            <p>{question.content}</p>{question.cueCard && <p style={{whiteSpace:'pre-line'}}>{question.cueCard}</p>}
            {question.image && <img src={question.image} alt="Question illustration" referrerPolicy="no-referrer"/>}
            {question.audio && <RemotePracticeAudio url={question.audio}/>}
            {question.limit!==null && <p>Response time {question.limit} seconds</p>}
          </Card>)}
          <Card className="sample-paper"><h2>{skill==='Writing'?'Sample response':'Sample answer'}</h2><p>Unavailable</p></Card>
        </div>
        <aside className="sample-side-column">{panels.guidance.map(title=><Card className="sample-guidance" key={title}><h2>{title}</h2>
          {title==='Response guidance' && item.suggestedMinutes!==null ? <p>Suggested time {item.suggestedMinutes} minutes</p>
            : title==='Response tips' && item.prepSeconds!==null ? <p>Preparation time {item.prepSeconds} seconds</p> : <p>Unavailable</p>}
        </Card>)}</aside>
      </div>}
      <Card className="sample-start">
        <div><h2>Ready to try the real exercise?</h2><p>Submitting an answer from this practice page is unavailable in API mode.</p></div>
        <div><Link className="btn b4" to={back}>Back</Link><Button disabled>Start exercise</Button></div>
      </Card>
    </div>
  </>;
}

function SimulatedAudio({ item }: { item: PreviewItem }) {
  return <section className="card sample-paper" aria-label="Audio unavailable"><h2>{item.id.startsWith('s')?'Sample recording':'Sample audio'}</h2><p>Audio is not available for this preview.</p></section>;
}

function RainShadowDiagram() {
  return <svg className="rain-shadow-diagram" viewBox="0 0 320 150" role="img" aria-label="Simplified rain-shadow desert diagram"><rect width="320" height="150" rx="10" fill="#F6F8F9"/><rect y="118" width="90" height="32" fill="#9AD7E4"/><text x="8" y="138" fontSize="10" fill="#155A6A">SEA</text><path d="M90 118 L170 28 L250 118Z" fill="#94A1AD"/><rect x="250" y="118" width="70" height="32" fill="#fde68a"/><text x="256" y="138" fontSize="9" fill="#78350f">DESERT</text><path d="M30 100 Q80 90 120 70" fill="none" stroke="#ea580c" strokeWidth="2"/><text x="14" y="92" fontSize="9" fill="#36434F">1 Moist winds</text><text x="130" y="20" fontSize="9" fill="#36434F">2 Rain falls</text><text x="215" y="80" fontSize="9" fill="#36434F">3 Dry air</text></svg>;
}

export function SamplePreviewPage() {
  const { skill: slug, sampleId } = useParams<{ skill: string; sampleId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const skill = SKILLS.find((item) => item.toLowerCase() === slug) ?? 'Listening';
  const access = useOptionalRepositoryAccess();
  const apiMode = Boolean(access?.apiTransport);
  if (apiMode && access?.apiForum && sampleId && (skill==='Writing'||skill==='Speaking')) {
    return <ApiSubjectivePreview skill={skill} sectionId={sampleId}/>;
  }
  if (apiMode) return <UnavailableSamplePreview skill={skill}/>;
  const item = practiceItems[skill].find((entry) => entry.id === sampleId);
  if (!item) return <main className="public-container guest-practice-page"><div className="empty"><b>Sample unavailable.</b><Link className="btn b4 mt-4" to={`/practice/${skill.toLowerCase()}`}>Back to {skill} Practice</Link></div></main>;
  const section = LISTENING_SAMPLE_CONTEXT.find((value) => value.id === item.id);
  const questions = item.questions ?? [];
  const start = () => {
    if (!user) { window.dispatchEvent(new CustomEvent('guest-lock', { detail: { title: item.title, verb: 'start this exercise' } })); return; }
    if (user.role !== 'student') { showToast('Practice is available in the Student workspace.', 'info'); return; }
    navigate(`${ROLE_BASE_PATH.student}/practice/${skill.toLowerCase()}`);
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

function UnavailableSamplePreview({ skill }: { skill: PracticeSkill }) {
  const panels = samplePanels[skill];
  const back = `/practice/${skill.toLowerCase()}`;
  return <>
    <PageHeading details eyebrow={skill} title="Sample preview" description="Read-only exercise preview"/>
    <div className="public-container sample-page">
      <GuestAccessBanner/>
      <Link className="btn b4 sample-back" to={back}><Icon name="chevron-left" size={16}/> Back to {skill} practice</Link>
      <Feedback tone="info">Sample content is unavailable in API mode.</Feedback>
      <div className={`sample-column-layout ${skill.toLowerCase()}-sample`}>
        <div className="sample-main-column">
          {panels.main.map(title=><Card className="sample-paper" key={title}>
            <h2>{title}</h2>
            {title==='Listening context' ? <details className="sample-transcript">
              <summary>Transcript</summary><p>Transcript is unavailable.</p>
            </details> : <p>Unavailable</p>}
          </Card>)}
        </div>
        <aside className="sample-side-column">
          {panels.guidance.map(title=><Card className="sample-guidance" key={title}><h2>{title}</h2><p>Unavailable</p></Card>)}
        </aside>
      </div>
      <Card className="sample-start">
        <div><h2>Ready to try the real exercise?</h2><p>Browse the catalogue for exercises you can start.</p></div>
        <div><Link className="btn b4" to={back}>Back</Link><Button disabled>Start exercise</Button></div>
      </Card>
    </div>
  </>;
}

function SampleQuestionSection({ instructions, questions }: { instructions?: string; questions: PreviewItem['questions'] }) {
  if (!questions) return null;
  return <Card className="sample-paper sample-questions"><h2>Sample questions</h2><p>{instructions ?? 'Read the sample questions below.'}</p><ol className="readonly-sample-questions">{questions.map((question,index)=><li key={`${index}:${question.text}`}><strong>{question.text.replace(/____/g,'_____')}</strong>{question.options&&<ul>{question.options.map(option=><li key={option}>{option}</li>)}</ul>}</li>)}</ol></Card>;
}
