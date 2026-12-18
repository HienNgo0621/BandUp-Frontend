import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ReadingActivityCard } from '../components/public/ReadingActivityCard';
import { ReadingFilterOptions, ReadingLibraryFrame } from '../components/public/ReadingLibraryLayout';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Feedback } from '../components/ui/Feedback';
import { Icon } from '../components/ui/Icon';
import { Modal } from '../components/ui/Modal';
import { useRepositoryAccess } from '../contexts/RepositoryIntegrationContext';
import { useApiRead } from '../hooks/useApiRead';
import { ApiPracticeStart } from './ApiPracticeStart';
import { apiAttemptLocation } from './practiceAttemptRoutes';
import { useAuth } from '../hooks/useAuth';
import { failure, type DomainError, type Result } from '../services/domain/contracts';
import type { ObjectiveSkill } from '../services/domain/objectivePractice';
import {
  cataloguePartLabel, catalogueQuestionTypes, isCatalogueQuestionType,
  type CataloguePage, type CatalogueSection, type CatalogueTest, type CatalogueTestDetail, type PracticeCatalogueRepository,
} from '../services/domain/practiceCatalogue';

type ListKind = 'tests' | 'sections';
type DetailKind = 'test' | 'section';
type CatalogueEntry = CatalogueTest | CatalogueSection;
type Detail = CatalogueTestDetail | CatalogueSection;

function toSearch(params: URLSearchParams) {
  const query = params.toString();
  return query ? `?${query}` : '';
}

function detailLink(params: URLSearchParams, kind: DetailKind, id: string) {
  const next = new URLSearchParams(params);
  next.delete('test');
  next.delete('section');
  next.set(kind, id);
  return toSearch(next);
}

function CatalogueError({ error, retry }: { error: DomainError; retry: () => void }) {
  const messages: Partial<Record<DomainError['code'], string>> = {
    'not-found': 'This practice activity is unavailable.',
    unauthenticated: 'Your session could not be verified. Try again or sign in again.',
    forbidden: 'You do not have permission to view this practice activity.',
    'request-cancelled': 'The practice request was interrupted. Please try again.',
  };
  return <div>
    <Feedback tone="error">{messages[error.code] ?? error.message}</Feedback>
    {error.code !== 'not-found' && <Button variant="outline" onClick={retry}>Try again</Button>}
  </div>;
}

export function ApiPracticeCataloguePage({ skill }: { skill: ObjectiveSkill }) {
  const { practiceCatalogue } = useRepositoryAccess();
  const [params] = useSearchParams();
  const kind = params.has('test') ? 'test' : 'section';
  const id = params.get(kind);
  if (!practiceCatalogue) return <Feedback tone="info">Practice Catalogue is not integrated in this mode.</Feedback>;
  return <div className="public-container reading-library-page">
    {id === null ? <CatalogueList skill={skill} catalogue={practiceCatalogue}/>
      : <CatalogueDetails skill={skill} kind={kind} id={id} catalogue={practiceCatalogue}/>}
  </div>;
}

function CatalogueList({ skill, catalogue }: { skill: ObjectiveSkill; catalogue: PracticeCatalogueRepository }) {
  const [params, setParams] = useSearchParams();
  const kind: ListKind = params.get('view') === 'tests' ? 'tests' : 'sections';
  const search = (params.get('q') ?? '').slice(0, 100);
  const q = search.trim();
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const partCount = skill === 'Reading' ? 3 : 4;
  const requestedPart = Number(params.get('part'));
  const part = kind === 'sections' && Number.isInteger(requestedPart) && requestedPart >= 1 && requestedPart <= partCount ? requestedPart : undefined;
  const requestedType = params.get('questionType');
  const questionType = kind === 'sections' && isCatalogueQuestionType(requestedType) ? requestedType : undefined;
  const activeFilters = kind === 'tests' || Boolean(part || questionType);
  const filtered = Boolean(q || activeFilters);
  const load = useCallback(async (signal: AbortSignal): Promise<Result<CataloguePage<CatalogueEntry>>> => {
    const result = kind === 'tests' ? await catalogue.listTests({ skill, page, q }, signal)
      : await catalogue.listSections({ skill, page, q, part, questionType }, signal);
    return result.ok && result.value.items.some(entry => entry.skill !== skill)
      ? failure('invalid-response', 'The practice response did not match the selected skill.') : result;
  }, [catalogue, kind, page, part, q, questionType, skill]);
  const { result, retry } = useApiRead(load);

  function switchList(nextKind: ListKind) {
    if (nextKind === kind) return toSearch(params);
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    if (nextKind === 'tests') next.set('view', 'tests');
    return toSearch(next);
  }
  function filterBy(key: 'q' | 'part' | 'questionType', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: key === 'q' });
  }
  function resetFilters() {
    // Match the shared library: reset facet selections, not the search phrase.
    const next = new URLSearchParams();
    if (search) next.set('q', search);
    setParams(next);
  }
  function pageLink(index: number) {
    const next = new URLSearchParams(params);
    if (index === 1) next.delete('page');
    else next.set('page', String(index));
    return toSearch(next);
  }
  return <ReadingLibraryFrame skill={skill} filters={<>
    <label className="reading-filter-search"><span className="sr-only">Search activities</span><input className="inp" type="search" placeholder="Search activities" maxLength={100} value={search} onChange={event=>filterBy('q', event.target.value)}/></label>
    <fieldset><legend>{skill === 'Reading' ? 'Passage' : 'Part'}</legend>
        <label><input type="radio" name="catalogue-part" checked={kind==='sections' && !part} onChange={()=>{
          const next=new URLSearchParams(switchList('sections'));next.delete('part');next.delete('page');setParams(next);
        }}/><span>{skill==='Reading'?'All passages':'All parts'}</span></label>
        <label><input type="radio" name="catalogue-part" checked={kind==='tests'} onChange={()=>setParams(switchList('tests'))}/><span>Full test</span></label>
        {Array.from({ length: partCount }, (_, i) => i+1).map(index => <label key={index}>
          <input type="radio" name="catalogue-part" checked={kind==='sections' && (part ?? 0) === index} onChange={()=>{
            const next=new URLSearchParams(switchList('sections'));
            if(index) next.set('part',String(index)); else next.delete('part');
            next.delete('page');
            setParams(next);
          }}/>
          <span>{index ? cataloguePartLabel(skill, index) : skill === 'Reading' ? 'All passages' : 'All parts'}</span>
        </label>)}
      </fieldset>
    <ReadingFilterOptions title="Question type" options={Object.entries(catalogueQuestionTypes).map(([value,label])=>({value,label}))}
      selected={questionType?[questionType]:[]} onChange={kind==='sections'?(value,checked)=>filterBy('questionType',checked?value:''):undefined}
      message={kind==='sections'?'Select one question type.':'Question type filtering is unavailable for full tests.'}/>
    <ReadingFilterOptions title="Source" options={[{value:'source',label:'Filter by source'}]} selected={[]}
      message="Source filtering is unavailable in API mode."/>
    {activeFilters && <Button variant="outline" size="sm" onClick={resetFilters}>Reset filters</Button>}
  </>}>
    {expanded => {
      if (!result) return <Feedback tone="info">Loading practice activities…</Feedback>;
      if (!result.ok) return <CatalogueError error={result.error} retry={retry}/>;
      const { items, page: current, pageSize, total } = result.value;
      const lastPage = Math.max(1, Math.ceil(total / pageSize));
      return <>
        <div className="reading-library-count"><span role="status">{total} {total === 1 ? 'activity' : 'activities'}</span>{!expanded && filtered && <small>Filters applied</small>}</div>
        {items.length > 0 ? <div className="reading-library-grid">{items.map(entry => <CatalogueCard
          key={entry.id} entry={entry} to={detailLink(params, kind === 'tests' ? 'test' : 'section', entry.id)}/>)}</div>
          : <div className="reading-library-empty"><Icon name="book-open" size={26}/>
            <p>{total > 0 ? 'No activities on this page.' : filtered ? 'No activities match these filters.' : `No ${skill.toLowerCase()} activities are available yet.`}</p>
          </div>}
        {(current > 1 || lastPage > 1) && <nav className="workspace-actions" aria-label="Catalogue pagination">
          {current > 1 && <Link className="btn b4" to={{ search: pageLink(Math.min(lastPage, current - 1)) }}>Previous page</Link>}
          <span>Page {current} of {lastPage}</span>
          {current < lastPage && <Link className="btn b4" to={{ search: pageLink(current + 1) }}>Next page</Link>}
        </nav>}
      </>;
    }}
  </ReadingLibraryFrame>;
}

function CatalogueCard({ entry, to }: { entry: CatalogueEntry; to: string }) {
  const { user } = useAuth();
  const [history, setHistory] = useState(false);
  const label = 'part' in entry
    ? entry.part === null ? 'Standalone section' : cataloguePartLabel(entry.skill, entry.part)
    : 'Full test';
  return <ReadingActivityCard title={entry.title} skill={entry.skill} coverUrl={entry.coverUrl} label={label}
    metadata={[`${entry.questionCount} questions`, 'part' in entry ? 'Untimed' : 'Timed']}
    questionTypes={'questionTypes' in entry ? entry.questionTypes.map(type => catalogueQuestionTypes[type]) : undefined}>
    {'part' in entry ? <ApiPracticeStart compact skill={entry.skill} id={entry.id} title={entry.title} questionCount={entry.questionCount}/>
      : <Link className="btn b1" to={{ search: to, hash: '#start-practice' }}>Start full test</Link>}
    <Link className="btn b4" aria-label={`View details for ${entry.title}`} to={{ search: to }}>View details</Link>
    {user?.role==='student' && entry.lastAttempt && <>
      <Button size="sm" variant="outline" onClick={()=>setHistory(true)}>History</Button>
      <Modal open={history} onClose={()=>setHistory(false)} title="Saved attempts and results" size="sm">
        <div className="bu-card-history-modal"><LastAttempt entry={entry}/><Link to="/workspace/student/history">Learning History</Link></div>
      </Modal>
    </>}
    {!history && <LastAttempt entry={entry}/>}
  </ReadingActivityCard>;
}

function LastAttempt({ entry }: { entry: CatalogueEntry }) {
  const { user } = useAuth();
  const result = entry.lastAttempt;
  if (!result) return null;
  return <small className="reading-card-history">Last submitted · {'band' in result ? `Band ${result.band}` : `${result.score}/${result.maxScore}`} · <time dateTime={result.submittedAt}>{result.submittedAt.slice(0, 10)}</time>
    {user?.role === 'student' && <> · <Link to={apiAttemptLocation(entry.skill, result.id)} state={{ title: entry.title, catalogueId: entry.id }}>View result</Link></>}
  </small>;
}

function CatalogueDetails({ skill, kind, id, catalogue }: {
  skill: ObjectiveSkill; kind: DetailKind; id: string; catalogue: PracticeCatalogueRepository;
}) {
  const [params] = useSearchParams();
  const load = useCallback(async (signal: AbortSignal): Promise<Result<Detail>> => {
    const result = kind === 'test' ? await catalogue.test(id, signal) : await catalogue.section(id, signal);
    return result.ok && result.value.skill !== skill ? failure('not-found', 'This activity is unavailable for this skill.') : result;
  }, [catalogue, id, kind, skill]);
  const { result, retry } = useApiRead(load);
  const item = result?.ok ? result.value : undefined;
  const list = new URLSearchParams(params);
  list.delete('test');
  list.delete('section');

  return <section className="reading-library reading-library-complete" aria-label="Practice details">
    <div className="reading-library-title">
      <h1>{item?.title ?? (kind === 'test' ? 'Test details' : 'Section details')}</h1>
      <Link className="btn b4" to={{ search: toSearch(list) }}>Back to catalogue</Link>
    </div>
    {!result ? <Feedback tone="info">Loading practice details…</Feedback> : !result.ok ? <CatalogueError error={result.error} retry={retry}/> : <DetailContent item={result.value} params={params}/>}
  </section>;
}

function DetailContent({ item, params }: { item: Detail; params: URLSearchParams }) {
  const test = 'parts' in item ? item : null;
  const section = 'part' in item ? item : null;
  return <>
    <Card className="sample-paper">
      {item.coverUrl && <img key={item.coverUrl} className="reading-catalogue-detail-cover" src={item.coverUrl} alt="" referrerPolicy="no-referrer" onError={event=>{ event.currentTarget.hidden = true; }}/>}
      <p>{item.skill} · {item.questionCount} questions</p>
      {test && <>
        {test.topic && <p>{test.topic}</p>}
        <p>Countdown options · {test.timeLimit.min}–{test.timeLimit.max} min · {test.timeLimit.step} min steps · Default {test.timeLimit.default} min</p>
      </>}
      {section && <>
        <p>{section.part === null ? 'Standalone section' : cataloguePartLabel(section.skill, section.part)}</p>
        {section.test && <Link to={{ search: detailLink(params, 'test', section.test.id) }}>{section.test.title}</Link>}
        {section.questionTypes.length > 0 && <ul>{section.questionTypes.map(type => <li key={type}>{catalogueQuestionTypes[type]}</li>)}</ul>}
      </>}
      <LastAttempt entry={item}/>
    </Card>
    {test && <section className="reading-library reading-library-complete" aria-label="Test sections">
      <h2>Test sections</h2>
      {test.parts.length ? <div className="reading-library-grid">{test.parts.map(part => <ReadingActivityCard key={part.id} skill={test.skill} title={part.title} coverUrl={part.coverUrl}
        label={cataloguePartLabel(test.skill, part.part)} metadata={[`${part.questionCount} questions`]}
        questionTypes={part.questionTypes.map(type => catalogueQuestionTypes[type])}>
        <Link className="btn b1" aria-label={`View details for ${part.title}`} to={{ search: detailLink(params, 'section', part.id) }}>View details</Link>
      </ReadingActivityCard>)}</div> : <p>No sections are available for this test.</p>}
    </section>}
    <ApiPracticeStart key={item.id} skill={item.skill} id={item.id} title={item.title} questionCount={item.questionCount} test={test ?? undefined}/>
  </>;
}
